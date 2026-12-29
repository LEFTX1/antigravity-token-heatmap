use crate::constants::default_app_data_roots;
use crate::curve_analytics::{compute_trailing_rate, extract_sparkline, CurveEvent};
use crate::live_state::{
    fetch_live_runtime_index_with_roots, normalize_max_context_tokens, now_epoch,
};
use crate::metadata::{
    calc_model_usd, canonical_model, find_root_parent, load_conv_meta_with_roots,
    resolve_conv_title, resolve_conv_workspace_typed, round_dp,
};
use crate::parser::{parse_transcript_typed, ParsedTranscript};
use crate::session_curve::{
    build_session_curve_with_roots, find_transcript_path_with_roots, parse_raw_curve_file,
    RawCurveFile,
};
use crate::storage::{get_data_dir, load_disk_cache, mem_cache, mtime_f64, DiskCacheMap};
use chrono::{Local, NaiveDate, TimeZone};
use serde_json::{json, Map, Value};
use std::collections::{HashMap, HashSet};
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::Arc;
use std::time::{Duration, Instant};

pub fn discover_transcripts(roots: &[PathBuf]) -> HashMap<String, (PathBuf, f64, u64)> {
    let use_ttl = roots == default_app_data_roots().as_slice();
    let now_m = Instant::now();
    if use_ttl {
        if let Ok(g) = mem_cache().lock() {
            if let Some((ts, cached)) = g.discover_cache.get(roots) {
                if now_m.duration_since(*ts) < Duration::from_secs_f64(4.0) {
                    return cached.clone();
                }
            }
            if let Some((ts, list, _, _)) = g.scan_agg_cache.get(roots) {
                if now_m.duration_since(*ts) < Duration::from_secs_f64(4.0) {
                    let mut found = HashMap::with_capacity(list.len());
                    for (cid, fp, mt, sz) in list {
                        found.insert(cid.clone(), (fp.clone(), *mt, *sz));
                    }
                    return found;
                }
            }
        }
    }

    let mut found = HashMap::new();
    for root in roots {
        let brain_dir = root.join("brain");
        let Ok(rd) = fs::read_dir(&brain_dir) else {
            continue;
        };
        for entry in rd.flatten() {
            let cid = entry.file_name().to_string_lossy().to_string();
            if cid.is_empty() || found.contains_key(&cid) {
                continue;
            }
            if !entry.file_type().is_ok_and(|t| t.is_dir()) {
                continue;
            }
            let fp = entry
                .path()
                .join(".system_generated")
                .join("logs")
                .join("transcript.jsonl");
            if let Ok(st) = fs::metadata(&fp) {
                if st.is_file() {
                    found.insert(cid, (fp, mtime_f64(&st), st.len()));
                }
            }
        }
    }

    if use_ttl {
        if let Ok(mut g) = mem_cache().lock() {
            if g.discover_cache.len() >= 4 {
                g.discover_cache.clear();
            }
            g.discover_cache
                .insert(roots.to_vec(), (now_m, found.clone()));
        }
    }
    found
}

pub fn build_children_map(
    parent_map: &HashMap<String, String>,
    child_cids: &HashSet<String>,
) -> HashMap<String, Vec<String>> {
    let mut children_by_root: HashMap<String, Vec<String>> = HashMap::new();
    for cid in child_cids {
        let root_cid = find_root_parent(cid, parent_map, child_cids);
        if !root_cid.is_empty() && root_cid != *cid {
            children_by_root
                .entry(root_cid)
                .or_default()
                .push(cid.clone());
        }
    }
    children_by_root
}

fn extract_models_from_parsed(parsed: &ParsedTranscript) -> (i64, i64, i64, f64, HashMap<String, i64>) {
    let mut m_in = 0i64;
    let mut m_ca = 0i64;
    let mut m_out = 0i64;
    let mut m_usd = 0.0f64;
    let mut cm_fresh: HashMap<String, i64> = HashMap::new();
    for (mid, arr) in &parsed.models {
        let inp = arr[1];
        let ca = arr[2];
        let out = arr[3];
        let (canon_id, _, _) = canonical_model(mid);
        m_in += inp;
        m_ca += ca;
        m_out += out;
        let (_, act_u, _) = calc_model_usd(&canon_id, inp, ca, out);
        m_usd += act_u;
        *cm_fresh.entry(canon_id).or_insert(0) += inp + out;
    }
    (m_in, m_ca, m_out, m_usd, cm_fresh)
}

#[allow(clippy::too_many_arguments)]
fn row_from_raw_curve(
    cid: &str,
    raw_main: &RawCurveFile,
    st_mtime: f64,
    titles: &HashMap<String, String>,
    conv_workspaces: &HashMap<String, String>,
    child_ids: &[String],
    paths_map: &HashMap<String, (PathBuf, f64, u64)>,
    rt_info: Option<&Value>,
    live_snap: Option<&Value>,
    include_subagents: bool,
    now: f64,
) -> Value {
    let main_in = raw_main.cum_in;
    let main_ca = raw_main.cum_ca;
    let main_out = raw_main.cum_out;
    let main_fresh = main_in + main_out;
    let main_usd = raw_main.cum_usd;
    let calls = raw_main.calls;
    let last_model = if raw_main.last_model.is_empty() {
        "orchestrator-neon".to_string()
    } else {
        raw_main.last_model.clone()
    };

    let mut child_raws: Vec<RawCurveFile> = Vec::new();
    let mut sub_in = 0i64;
    let mut sub_ca = 0i64;
    let mut sub_out = 0i64;
    let mut sub_calls = 0i64;
    let mut sub_cnt = 0i64;
    let mut sub_usd = 0.0f64;

    let ch_fps: Vec<&Path> = child_ids
        .iter()
        .filter_map(|ch_id| paths_map.get(ch_id).map(|(fp, _, _)| fp.as_path()))
        .collect();
    let parsed_children: Vec<RawCurveFile> = if ch_fps.len() >= 3 {
        let n_threads = std::thread::available_parallelism()
            .map(|n| n.get())
            .unwrap_or(6)
            .min(ch_fps.len())
            .min(8);
        let next_i = std::sync::atomic::AtomicUsize::new(0);
        let out_mu = std::sync::Mutex::new(Vec::with_capacity(ch_fps.len()));
        std::thread::scope(|s| {
            for _ in 0..n_threads {
                s.spawn(|| {
                    let mut local = Vec::new();
                    loop {
                        let j = next_i.fetch_add(1, std::sync::atomic::Ordering::Relaxed);
                        if j >= ch_fps.len() {
                            break;
                        }
                        if let Some(ch_raw) = parse_raw_curve_file(ch_fps[j]) {
                            local.push(ch_raw);
                        }
                    }
                    if !local.is_empty() {
                        if let Ok(mut g) = out_mu.lock() {
                            g.extend(local);
                        }
                    }
                });
            }
        });
        out_mu.into_inner().unwrap_or_default()
    } else {
        ch_fps
            .iter()
            .filter_map(|fp| parse_raw_curve_file(fp))
            .collect()
    };

    for ch_raw in parsed_children {
        if ch_raw.calls == 0 && ch_raw.events.is_empty() {
            continue;
        }
        sub_cnt += 1;
        sub_calls += ch_raw.calls;
        sub_in += ch_raw.cum_in;
        sub_ca += ch_raw.cum_ca;
        sub_out += ch_raw.cum_out;
        sub_usd += ch_raw.cum_usd;
        child_raws.push(ch_raw);
    }

    let sub_fresh = sub_in + sub_out;
    let eff_in = main_in + if include_subagents { sub_in } else { 0 };
    let eff_ca = main_ca + if include_subagents { sub_ca } else { 0 };
    let eff_out = main_out + if include_subagents { sub_out } else { 0 };
    let mut eff_fresh = main_fresh + if include_subagents { sub_fresh } else { 0 };
    let eff_usd = main_usd + if include_subagents { sub_usd } else { 0.0 };
    let tot_calls = calls + if include_subagents { sub_calls } else { 0 };

    let latest_disk_ctx = raw_main.events.last().map(|e| e.ctx).unwrap_or(0);
    let mut peak_ctx = raw_main.peak_ctx;
    let mut ctx_birth = raw_main.ctx_birth;
    let live_ctx = live_snap
        .and_then(|s| s.get("ctxUsed"))
        .and_then(|v| v.as_i64())
        .unwrap_or(0);
    let ctx_cur = if live_ctx > 0 { live_ctx } else { latest_disk_ctx };
    if live_ctx > latest_disk_ctx && live_ctx > 0 {
        eff_fresh += (live_ctx - latest_disk_ctx).max(0);
        if ctx_birth <= 0 {
            ctx_birth = live_ctx;
        }
    }
    peak_ctx = peak_ctx.max(ctx_cur);
    let live_max = live_snap
        .and_then(|s| s.get("ctxMax"))
        .and_then(|v| v.as_i64())
        .unwrap_or(0);
    let ctx_max = normalize_max_context_tokens(live_max, &last_model, peak_ctx);

    let (live_rate, avg_rate) = compute_trailing_rate(&raw_main.events, now);
    let run_state = rt_info
        .and_then(|r| r.get("runState"))
        .and_then(|v| v.as_str())
        .unwrap_or("idle");
    let burn_rate = if run_state != "idle" && live_rate > 0 {
        live_rate
    } else if live_rate != 0 {
        live_rate
    } else {
        avg_rate
    };

    let max_turn_fresh = raw_main
        .turns
        .values()
        .map(|t| t.fresh)
        .max()
        .unwrap_or(0);
    let max_step_fresh = raw_main
        .events
        .iter()
        .map(|e| e.in_t + e.out_t)
        .max()
        .unwrap_or(0);
    let max_surge = max_turn_fresh.max(max_step_fresh);

    let birth_ts = if raw_main.birth_ts > 0.0 {
        raw_main.birth_ts
    } else {
        rt_info
            .and_then(|r| r.get("createdTs"))
            .and_then(|v| v.as_f64())
            .filter(|&x| x > 0.0)
            .unwrap_or(now)
    };
    let last_ts = raw_main
        .last_ts
        .max(
            rt_info
                .and_then(|r| r.get("lastModifiedTs"))
                .and_then(|v| v.as_f64())
                .unwrap_or(0.0),
        )
        .max(st_mtime);

    let child_refs: Vec<&[CurveEvent]> = if include_subagents {
        child_raws.iter().map(|c| c.events.as_slice()).collect()
    } else {
        Vec::new()
    };
    let (spark_cum, spark_ctx) =
        extract_sparkline(&raw_main.events, &child_refs, live_ctx, ctx_max, 24);

    let title_raw = rt_info
        .and_then(|r| r.get("title"))
        .and_then(|v| v.as_str())
        .filter(|s| !s.is_empty())
        .map(|s| s.to_string())
        .unwrap_or_else(|| resolve_conv_title(cid, &raw_main.first_prompt, false, titles));
    let ws_name = rt_info
        .and_then(|r| r.get("workspace"))
        .and_then(|v| v.as_str())
        .filter(|s| !s.is_empty())
        .or_else(|| conv_workspaces.get(cid).map(|s| s.as_str()).filter(|s| !s.is_empty()))
        .unwrap_or("通用探索与临时会话");

    let bg_summary = rt_info
        .and_then(|r| r.get("bgTasks"))
        .and_then(|v| v.as_array())
        .and_then(|a| a.first())
        .and_then(|t| t.get("summary"))
        .and_then(|v| v.as_str())
        .unwrap_or("");

    json!({
        "id": cid,
        "title": title_raw,
        "workspace": ws_name,
        "runState": run_state,
        "hasBgTask": rt_info.and_then(|r| r.get("hasBgTask")).and_then(|v| v.as_bool()).unwrap_or(false),
        "bgTaskSummary": bg_summary,
        "activeChild": rt_info.and_then(|r| r.get("activeChild")).and_then(|v| v.as_bool()).unwrap_or(false),
        "topModel": last_model,
        "birthTs": round_dp(birth_ts, 2),
        "lastTs": round_dp(last_ts, 2),
        "activeSec": raw_main.active_sec.round() as i64,
        "calls": tot_calls,
        "userPrompts": raw_main.user_prompts,
        "checkpoints": raw_main.checkpoints,
        "fresh": eff_fresh,
        "mainFresh": main_fresh,
        "subFresh": sub_fresh,
        "subConvsCount": sub_cnt,
        "input": eff_in,
        "cache": eff_ca,
        "output": eff_out,
        "total": eff_in + eff_ca + eff_out,
        "estUsd": round_dp(eff_usd, 2),
        "burnRatePerMin": burn_rate,
        "liveRatePerMin": live_rate,
        "avgRatePerMin": avg_rate,
        "maxSurge": max_surge,
        "ctxCurrent": ctx_cur,
        "ctxMax": ctx_max,
        "ctxPct": if ctx_cur > 0 { round_dp((ctx_cur as f64 / ctx_max.max(1) as f64) * 100.0, 1) } else { 0.0 },
        "ctxPeak": peak_ctx,
        "ctxBirth": ctx_birth,
        "sparkCum": spark_cum,
        "sparkCtx": spark_ctx,
        "lastActivity": if raw_main.last_activity.is_empty() { "work" } else { raw_main.last_activity.as_str() },
        "lastToolName": raw_main.last_tool,
        "recentActs": raw_main.recent_acts,
        "recentErrorStreak": raw_main.recent_error_streak,
        "totalErrors": raw_main.total_errors,
        "recentCompacted": raw_main.recent_compacted,
        "recentHeavyInput": raw_main.recent_heavy_input,
        "_needsSpark": false,
    })
}

#[allow(clippy::too_many_arguments)]
fn quick_row_from_disk_cache(
    cid: &str,
    fp: &Path,
    st_mtime: f64,
    st_size: u64,
    cached: Option<&Arc<ParsedTranscript>>,
    titles: &HashMap<String, String>,
    conv_workspaces: &HashMap<String, String>,
    child_ids: &[String],
    disk_cache: &DiskCacheMap,
    paths_map: &HashMap<String, (PathBuf, f64, u64)>,
    rt_info: Option<&Value>,
    live_snap: Option<&Value>,
    include_subagents: bool,
    now: f64,
) -> Option<Value> {
    let parsed: &ParsedTranscript = match cached {
        Some(c) if c.matches_stat(st_mtime, st_size) => c.as_ref(),
        _ => {
            if let Some(raw_curve) = parse_raw_curve_file(fp) {
                if raw_curve.calls == 0 && live_snap.is_none() {
                    return None;
                }
                return Some(row_from_raw_curve(
                    cid,
                    &raw_curve,
                    st_mtime,
                    titles,
                    conv_workspaces,
                    child_ids,
                    paths_map,
                    rt_info,
                    live_snap,
                    include_subagents,
                    now,
                ));
            }
            return None;
        }
    };

    let (main_in, main_ca, main_out, main_usd, cm_fresh) = extract_models_from_parsed(parsed);
    let mut sub_in = 0i64;
    let mut sub_ca = 0i64;
    let mut sub_out = 0i64;
    let mut sub_calls = 0i64;
    let mut sub_cnt = 0i64;
    let mut sub_usd = 0.0f64;

    for ch_id in child_ids {
        let Some((ch_fp, ch_mtime, ch_size)) = paths_map.get(ch_id) else {
            continue;
        };
        let fp_key = ch_fp.to_string_lossy();
        let ch_parsed_owned: ParsedTranscript;
        let ch_parsed: Option<&ParsedTranscript> = match disk_cache.get(fp_key.as_ref()) {
            Some(c) if c.matches_stat(*ch_mtime, *ch_size) => Some(c.as_ref()),
            _ => {
                if let Some(p) = parse_transcript_typed(ch_fp, "") {
                    ch_parsed_owned = p;
                    Some(&ch_parsed_owned)
                } else {
                    None
                }
            }
        };
        let Some(cp) = ch_parsed else {
            continue;
        };
        if cp.models.is_empty() {
            continue;
        }
        sub_cnt += 1;
        sub_calls += cp.conv_calls;
        let (ci, cca, co, cusd, _) = extract_models_from_parsed(cp);
        sub_in += ci;
        sub_ca += cca;
        sub_out += co;
        sub_usd += cusd;
    }

    let main_fresh = main_in + main_out;
    let sub_fresh = sub_in + sub_out;
    if main_fresh == 0 && sub_fresh == 0 && live_snap.is_none() {
        return None;
    }

    let eff_in = main_in + if include_subagents { sub_in } else { 0 };
    let eff_ca = main_ca + if include_subagents { sub_ca } else { 0 };
    let eff_out = main_out + if include_subagents { sub_out } else { 0 };
    let eff_fresh = main_fresh + if include_subagents { sub_fresh } else { 0 };
    let eff_usd = main_usd + if include_subagents { sub_usd } else { 0.0 };
    let calls = parsed.conv_calls + if include_subagents { sub_calls } else { 0 };
    let top_model = cm_fresh
        .iter()
        .max_by(|a, b| a.1.cmp(b.1).then_with(|| a.0.cmp(b.0)))
        .map(|(k, _)| k.clone())
        .unwrap_or_else(|| "orchestrator-neon".to_string());

    let fp_snip = parsed.first_prompt.as_str();
    let raw_title = rt_info
        .and_then(|r| r.get("title"))
        .and_then(|v| v.as_str())
        .filter(|s| !s.is_empty())
        .map(|s| s.to_string())
        .unwrap_or_else(|| resolve_conv_title(cid, fp_snip, false, titles));

    let ws_name = rt_info
        .and_then(|r| r.get("workspace"))
        .and_then(|v| v.as_str())
        .filter(|s| !s.is_empty())
        .map(|s| s.to_string())
        .unwrap_or_else(|| {
            let w_raw = conv_workspaces.get(cid).map(|s| s.as_str()).unwrap_or("");
            resolve_conv_workspace_typed(w_raw, &parsed.file_rw, None)
        });

    let active_sec = parsed.total_flow_sec as f64;
    let avg_rate = if eff_fresh > 0 {
        (eff_fresh as f64 / (active_sec / 60.0).max(0.25)).round() as i64
    } else {
        0
    };
    let peak_ctx = parsed.max_ctx;
    let snap_ctx = live_snap
        .and_then(|s| s.get("ctxUsed"))
        .and_then(|v| v.as_i64())
        .unwrap_or(0);
    let ctx_cur = if snap_ctx > 0 { snap_ctx } else { peak_ctx };
    let snap_max = live_snap
        .and_then(|s| s.get("ctxMax"))
        .and_then(|v| v.as_i64())
        .unwrap_or(0);
    let ctx_max = normalize_max_context_tokens(snap_max, &top_model, peak_ctx.max(ctx_cur));
    let max_step_fresh = parsed.max_single_in + parsed.max_single_out;
    let last_ts = rt_info
        .and_then(|r| r.get("lastModifiedTs"))
        .and_then(|v| v.as_f64())
        .unwrap_or(0.0)
        .max(st_mtime);
    let mut birth_ts = rt_info
        .and_then(|r| r.get("createdTs"))
        .and_then(|v| v.as_f64())
        .unwrap_or(0.0);
    if birth_ts <= 0.0 {
        let fd = parsed.first_day.as_str();
        if let Ok(nd) = NaiveDate::parse_from_str(fd, "%Y-%m-%d") {
            if let Some(dt) = nd
                .and_hms_opt(0, 0, 0)
                .and_then(|ndt| Local.from_local_datetime(&ndt).single())
            {
                birth_ts = dt.timestamp() as f64;
            }
        }
        if birth_ts <= 0.0 {
            birth_ts = last_ts;
        }
    }
    let run_state = rt_info
        .and_then(|r| r.get("runState"))
        .and_then(|v| v.as_str())
        .unwrap_or("idle");
    let bg_summary = rt_info
        .and_then(|r| r.get("bgTasks"))
        .and_then(|v| v.as_array())
        .and_then(|a| a.first())
        .and_then(|t| t.get("summary"))
        .and_then(|v| v.as_str())
        .unwrap_or("");

    Some(json!({
        "id": cid,
        "title": raw_title,
        "workspace": ws_name,
        "runState": run_state,
        "hasBgTask": rt_info.and_then(|r| r.get("hasBgTask")).and_then(|v| v.as_bool()).unwrap_or(false),
        "bgTaskSummary": bg_summary,
        "activeChild": rt_info.and_then(|r| r.get("activeChild")).and_then(|v| v.as_bool()).unwrap_or(false),
        "topModel": top_model,
        "birthTs": round_dp(birth_ts, 2),
        "lastTs": round_dp(last_ts, 2),
        "activeSec": active_sec.round() as i64,
        "calls": calls,
        "userPrompts": parsed.user_prompts,
        "checkpoints": parsed.checkpoints,
        "fresh": eff_fresh,
        "mainFresh": main_fresh,
        "subFresh": sub_fresh,
        "subConvsCount": sub_cnt,
        "input": eff_in,
        "cache": eff_ca,
        "output": eff_out,
        "total": eff_in + eff_ca + eff_out,
        "estUsd": round_dp(eff_usd, 2),
        "burnRatePerMin": avg_rate,
        "liveRatePerMin": 0,
        "avgRatePerMin": avg_rate,
        "maxSurge": max_step_fresh,
        "ctxCurrent": ctx_cur,
        "ctxMax": ctx_max,
        "ctxPct": if ctx_cur > 0 { round_dp((ctx_cur as f64 / ctx_max.max(1) as f64) * 100.0, 1) } else { 0.0 },
        "ctxPeak": peak_ctx,
        "ctxBirth": 0,
        "sparkCum": [],
        "sparkCtx": [],
        "lastActivity": "work",
        "lastToolName": "",
        "recentActs": [],
        "recentErrorStreak": 0,
        "totalErrors": parsed.error_events,
        "recentCompacted": false,
        "recentHeavyInput": false,
        "_needsSpark": true,
        "_hasLiveCtx": snap_ctx > 0,
    }))
}

fn row_i64(r: &Value, k: &str) -> i64 {
    r.get(k)
        .and_then(|v| v.as_i64().or_else(|| v.as_f64().map(|f| f as i64)))
        .unwrap_or(0)
}

fn row_f64(r: &Value, k: &str) -> f64 {
    r.get(k)
        .and_then(|v| v.as_f64().or_else(|| v.as_i64().map(|i| i as f64)))
        .unwrap_or(0.0)
}

fn compare_rows(sort_by: &str, a: &Value, b: &Value) -> std::cmp::Ordering {
    match sort_by {
        "rate" => row_i64(a, "burnRatePerMin")
            .cmp(&row_i64(b, "burnRatePerMin"))
            .then_with(|| row_i64(a, "fresh").cmp(&row_i64(b, "fresh"))),
        "ctx" => row_f64(a, "ctxPct")
            .partial_cmp(&row_f64(b, "ctxPct"))
            .unwrap_or(std::cmp::Ordering::Equal)
            .then_with(|| row_i64(a, "ctxCurrent").cmp(&row_i64(b, "ctxCurrent"))),
        "surge" => row_i64(a, "maxSurge")
            .cmp(&row_i64(b, "maxSurge"))
            .then_with(|| row_i64(a, "burnRatePerMin").cmp(&row_i64(b, "burnRatePerMin"))),
        "usd" => row_f64(a, "estUsd")
            .partial_cmp(&row_f64(b, "estUsd"))
            .unwrap_or(std::cmp::Ordering::Equal)
            .then_with(|| row_i64(a, "fresh").cmp(&row_i64(b, "fresh"))),
        "calls" => row_i64(a, "calls")
            .cmp(&row_i64(b, "calls"))
            .then_with(|| row_i64(a, "fresh").cmp(&row_i64(b, "fresh"))),
        "recent" => row_f64(a, "lastTs")
            .partial_cmp(&row_f64(b, "lastTs"))
            .unwrap_or(std::cmp::Ordering::Equal)
            .then_with(|| row_i64(a, "fresh").cmp(&row_i64(b, "fresh"))),
        _ => row_i64(a, "fresh")
            .cmp(&row_i64(b, "fresh"))
            .then_with(|| row_i64(a, "total").cmp(&row_i64(b, "total"))),
    }
}

#[allow(clippy::too_many_arguments)]
pub fn collect_live_sessions_with_roots(
    roots: &[PathBuf],
    data_dir: Option<&Path>,
    scope: &str,
    sort_by: &str,
    sort_dir: &str,
    include_subagents: bool,
    selected_id: &str,
    query: &str,
    pin_running: bool,
    limit: usize,
    mock_rt_bundle: Option<&Value>,
) -> Value {
    collect_live_sessions_filtered(
        roots,
        data_dir,
        scope,
        sort_by,
        sort_dir,
        include_subagents,
        selected_id,
        query,
        pin_running,
        false,
        limit,
        mock_rt_bundle,
    )
}

#[allow(clippy::too_many_arguments)]
pub fn collect_live_sessions_filtered(
    roots: &[PathBuf],
    data_dir: Option<&Path>,
    scope: &str,
    sort_by: &str,
    sort_dir: &str,
    include_subagents: bool,
    selected_id: &str,
    query: &str,
    pin_running: bool,
    exclude_archived: bool,
    limit: usize,
    mock_rt_bundle: Option<&Value>,
) -> Value {
    let use_ttl = mock_rt_bundle.is_none() && roots == default_app_data_roots().as_slice();
    let dd = get_data_dir(data_dir);
    let ls_key = format!(
        "{:?}|{:?}|{}|{}|{}|{}|{}|{}|{}|{}|{}",
        dd, roots, scope, sort_by, sort_dir, include_subagents, selected_id, query, pin_running, exclude_archived, limit
    );
    let now_m = Instant::now();
    if use_ttl {
        if let Ok(g) = mem_cache().lock() {
            if let Some((ts, hit)) = g.live_sessions_ttl.get(&ls_key) {
                if now_m.duration_since(*ts) < Duration::from_secs(2) {
                    return hit.clone();
                }
            }
        }
    }

    let now = now_epoch();
    let disk_cache: Arc<DiskCacheMap> = {
        let existing = mem_cache()
            .lock()
            .ok()
            .and_then(|g| g.disk_by_dir.get(&dd).cloned());
        match existing {
            Some(d) => d,
            None => {
                let loaded = Arc::new(load_disk_cache(Some(&dd)));
                if let Ok(mut g) = mem_cache().lock() {
                    g.disk_by_dir.insert(dd.clone(), Arc::clone(&loaded));
                }
                loaded
            }
        }
    };

    let meta = load_conv_meta_with_roots(roots);
    let children_by_root = build_children_map(&meta.parent_map, &meta.children);
    let paths_map = discover_transcripts(roots);

    let extra_probe: Vec<String> = if selected_id.is_empty() {
        Vec::new()
    } else {
        vec![selected_id.to_string()]
    };
    let rt_bundle = match mock_rt_bundle {
        Some(v) => v.clone(),
        None => fetch_live_runtime_index_with_roots(roots, 12, &extra_probe),
    };
    let rt_map = rt_bundle.get("runtimeMap").and_then(|v| v.as_object());
    let live_snaps = rt_bundle.get("liveSnapshots").and_then(|v| v.as_object());

    let today_start = Local::now()
        .date_naive()
        .and_hms_opt(0, 0, 0)
        .and_then(|ndt| Local.from_local_datetime(&ndt).single())
        .map(|dt| dt.timestamp() as f64)
        .unwrap_or(0.0);

    let eff_scope = if matches!(scope, "running" | "today" | "recent" | "all") {
        scope
    } else {
        "running"
    };

    let mut all_main_ids: HashSet<String> = paths_map
        .keys()
        .filter(|cid| !meta.children.contains(*cid))
        .cloned()
        .collect();
    if let Some(rt) = rt_map {
        for (cid, info) in rt {
            if info.get("runState").and_then(|v| v.as_str()) != Some("idle") {
                all_main_ids.insert(cid.clone());
            }
        }
    }

    let mut active_ids = HashSet::new();
    let mut running_cnt = 0i64;
    let mut bg_cnt = 0i64;
    for cid in &all_main_ids {
        if let Some(rt_info) = rt_map.and_then(|m| m.get(cid)) {
            if rt_info.get("runState").and_then(|v| v.as_str()) != Some("idle") {
                running_cnt += 1;
                active_ids.insert(cid.clone());
            }
            if rt_info.get("hasBgTask").and_then(|v| v.as_bool()).unwrap_or(false) {
                bg_cnt += 1;
            }
        }
    }

    let q_clean = query.trim().to_lowercase();
    let iter_ids: Vec<String> = all_main_ids.iter().cloned().collect();
    let mut today_cnt: i64 = 0;

    let mut rows_all: Vec<Value> = Vec::new();
    for cid in &iter_ids {
        let rt_info = rt_map.and_then(|m| m.get(cid));
        let live_snap = live_snaps.and_then(|m| m.get(cid));
        let run_state = rt_info
            .and_then(|r| r.get("runState"))
            .and_then(|v| v.as_str())
            .unwrap_or("idle");
        let is_active = run_state != "idle";
        let entry = paths_map.get(cid);
        let ch_ids = children_by_root.get(cid).map(|v| v.as_slice()).unwrap_or(&[]);

        let row_opt = if is_active {
            let mut r_opt = entry.and_then(|(fp, st_mtime, _)| {
                parse_raw_curve_file(fp).map(|raw_main| {
                    row_from_raw_curve(
                        cid,
                        &raw_main,
                        *st_mtime,
                        &meta.titles,
                        &meta.workspaces,
                        ch_ids,
                        &paths_map,
                        rt_info,
                        live_snap,
                        include_subagents,
                        now,
                    )
                })
            });
            if r_opt.is_none() {
                if let Some(rt) = rt_info {
                    let live_ctx = live_snap
                        .and_then(|s| s.get("ctxUsed"))
                        .and_then(|v| v.as_i64())
                        .unwrap_or(0);
                    let ctx_max_raw = live_snap
                        .and_then(|s| s.get("ctxMax"))
                        .and_then(|v| v.as_i64())
                        .unwrap_or(0);
                    let ctx_max = normalize_max_context_tokens(ctx_max_raw, "orchestrator-neon", live_ctx);
                    let birth_t = rt
                        .get("createdTs")
                        .and_then(|v| v.as_f64())
                        .filter(|&x| x > 0.0)
                        .unwrap_or(now);
                    let last_t = rt
                        .get("lastModifiedTs")
                        .and_then(|v| v.as_f64())
                        .filter(|&x| x > 0.0)
                        .unwrap_or(now)
                        .max(birth_t);
                    let title_rt = rt
                        .get("title")
                        .and_then(|v| v.as_str())
                        .filter(|s| !s.is_empty())
                        .map(|s| s.to_string())
                        .unwrap_or_else(|| format!("对话 {}", &cid[..cid.len().min(8)]));
                    let ws_rt = rt
                        .get("workspace")
                        .and_then(|v| v.as_str())
                        .filter(|s| !s.is_empty())
                        .unwrap_or("实时会话");
                    let bg_summary = rt
                        .get("bgTasks")
                        .and_then(|v| v.as_array())
                        .and_then(|a| a.first())
                        .and_then(|t| t.get("summary"))
                        .and_then(|v| v.as_str())
                        .unwrap_or("");
                    r_opt = Some(json!({
                        "id": cid,
                        "title": title_rt,
                        "workspace": ws_rt,
                        "runState": run_state,
                        "hasBgTask": rt.get("hasBgTask").and_then(|v| v.as_bool()).unwrap_or(false),
                        "bgTaskSummary": bg_summary,
                        "activeChild": rt.get("activeChild").and_then(|v| v.as_bool()).unwrap_or(false),
                        "topModel": "orchestrator-neon",
                        "birthTs": round_dp(birth_t, 2),
                        "lastTs": round_dp(last_t, 2),
                        "activeSec": (last_t - birth_t).max(0.0).round() as i64,
                        "calls": rt.get("stepCount").and_then(|v| v.as_i64()).unwrap_or(0),
                        "userPrompts": 1,
                        "checkpoints": 0,
                        "fresh": live_ctx,
                        "mainFresh": live_ctx,
                        "subFresh": 0,
                        "subConvsCount": ch_ids.len(),
                        "input": live_ctx,
                        "cache": 0,
                        "output": 0,
                        "total": live_ctx,
                        "estUsd": 0.0,
                        "burnRatePerMin": 0,
                        "liveRatePerMin": 0,
                        "avgRatePerMin": 0,
                        "maxSurge": live_ctx,
                        "ctxCurrent": live_ctx,
                        "ctxMax": ctx_max,
                        "ctxPct": if live_ctx > 0 { round_dp((live_ctx as f64 / ctx_max.max(1) as f64) * 100.0, 1) } else { 0.0 },
                        "ctxPeak": live_ctx,
                        "ctxBirth": live_ctx,
                        "sparkCum": if live_ctx > 0 { json!([0, 100]) } else { json!([0, 0]) },
                        "sparkCtx": if live_ctx > 0 {
                            json!([0, (((live_ctx as f64 / ctx_max.max(1) as f64) * 100.0).round() as i64).min(100)])
                        } else {
                            json!([0, 0])
                        },
                        "lastActivity": "think",
                        "lastToolName": "",
                        "recentActs": ["think"],
                        "recentErrorStreak": 0,
                        "totalErrors": 0,
                        "recentCompacted": false,
                        "recentHeavyInput": live_ctx >= 25_000,
                        "_needsSpark": false,
                    }));
                }
            }
            r_opt
        } else {
            let Some((fp, st_mtime, st_size)) = entry else {
                continue;
            };
            let fp_key = fp.to_string_lossy().to_string();
            quick_row_from_disk_cache(
                cid,
                fp,
                *st_mtime,
                *st_size,
                disk_cache.get(&fp_key),
                &meta.titles,
                &meta.workspaces,
                ch_ids,
                &disk_cache,
                &paths_map,
                rt_info,
                live_snap,
                include_subagents,
                now,
            )
        };

        let Some(mut row) = row_opt else {
            continue;
        };
        let lc = if meta.archived.contains(cid) {
            "archived"
        } else if meta.has_conv_dir && !meta.live_pbs.contains(cid) && !is_active {
            "deleted"
        } else {
            "active"
        };
        if let Some(obj) = row.as_object_mut() {
            obj.insert("lifecycle".into(), json!(lc));
        }
        if row_f64(&row, "lastTs") >= today_start || is_active {
            today_cnt += 1;
        }
        rows_all.push(row);
    }

    let archived_cnt = rows_all
        .iter()
        .filter(|r| r.get("lifecycle").and_then(|v| v.as_str()) == Some("archived"))
        .count();

    let mut effective_view_scope = eff_scope;
    if eff_scope == "running" && running_cnt == 0 {
        effective_view_scope = "recent";
    }

    let mut filtered: Vec<Value> = match effective_view_scope {
        "running" => rows_all
            .iter()
            .filter(|r| r.get("runState").and_then(|v| v.as_str()) != Some("idle"))
            .cloned()
            .collect(),
        "today" => rows_all
            .iter()
            .filter(|r| {
                row_f64(r, "lastTs") >= today_start
                    || r.get("runState").and_then(|v| v.as_str()) != Some("idle")
            })
            .cloned()
            .collect(),
        _ => rows_all.clone(),
    };

    if exclude_archived {
        filtered.retain(|r| {
            let is_run = r.get("runState").and_then(|v| v.as_str()) != Some("idle");
            let lc = r.get("lifecycle").and_then(|v| v.as_str()).unwrap_or("active");
            is_run || lc == "active"
        });
    }

    if !q_clean.is_empty() {
        filtered.retain(|r| {
            let hay = format!(
                "{} {} {} {}",
                r.get("title").and_then(|v| v.as_str()).unwrap_or(""),
                r.get("workspace").and_then(|v| v.as_str()).unwrap_or(""),
                r.get("topModel").and_then(|v| v.as_str()).unwrap_or(""),
                r.get("id").and_then(|v| v.as_str()).unwrap_or("")
            )
            .to_lowercase();
            hay.contains(&q_clean)
        });
    }

    let reverse = sort_dir != "asc";
    let mut ordered: Vec<Value> = if pin_running && effective_view_scope != "running" {
        let mut active_part: Vec<Value> = filtered
            .iter()
            .filter(|r| r.get("runState").and_then(|v| v.as_str()) != Some("idle"))
            .cloned()
            .collect();
        let mut idle_part: Vec<Value> = filtered
            .iter()
            .filter(|r| r.get("runState").and_then(|v| v.as_str()) == Some("idle"))
            .cloned()
            .collect();
        active_part.sort_by(|a, b| {
            let ord = compare_rows(sort_by, a, b);
            if reverse { ord.reverse() } else { ord }
        });
        idle_part.sort_by(|a, b| {
            let ord = compare_rows(sort_by, a, b);
            if reverse { ord.reverse() } else { ord }
        });
        active_part.extend(idle_part);
        active_part
    } else {
        filtered.sort_by(|a, b| {
            let ord = compare_rows(sort_by, a, b);
            if reverse { ord.reverse() } else { ord }
        });
        filtered
    };

    let max_items = if effective_view_scope == "running" {
        ordered.len()
    } else {
        limit.clamp(1, 100)
    };
    let mut visible: Vec<Value> = ordered.iter().take(max_items).cloned().collect();

    // Parallel sparkline, surge & TRUE tail context extraction across CPU cores (skips heavy subagent JSONL re-reads
    // for 64x22px queue previews while replacing stale historical peak_ctx with actual last-step context!).
    let mut spark_jobs: Vec<(usize, String, PathBuf, i64, i64, i64, bool)> = Vec::new();
    for (idx, r) in visible.iter_mut().enumerate() {
        let needs = r
            .as_object_mut()
            .and_then(|o| o.remove("_needsSpark"))
            .and_then(|v| v.as_bool())
            .unwrap_or(false);
        let has_live_ctx = r
            .as_object_mut()
            .and_then(|o| o.remove("_hasLiveCtx"))
            .and_then(|v| v.as_bool())
            .unwrap_or(false);
        if !needs {
            continue;
        }
        let cid = r.get("id").and_then(|v| v.as_str()).unwrap_or("").to_string();
        let Some((fp, st_mtime, st_size)) = paths_map.get(&cid) else {
            continue;
        };
        let ctx_cur = row_i64(r, "ctxCurrent");
        let ctx_max = row_i64(r, "ctxMax");
        let fallback_surge = row_i64(r, "maxSurge");
        let sc_key = format!(
            "v3|{cid}|{st_mtime}|{st_size}|{ctx_cur}|{ctx_max}|{has_live_ctx}"
        );
        let hit_patch = if let Ok(g) = mem_cache().lock() {
            g.spark_cache.get(&sc_key).cloned()
        } else {
            None
        };
        if let Some(Value::Object(patch)) = hit_patch {
            if let Some(obj) = r.as_object_mut() {
                for (pk, pv) in patch {
                    obj.insert(pk, pv);
                }
            }
            continue;
        }
        spark_jobs.push((idx, sc_key, fp.clone(), ctx_cur, ctx_max, fallback_surge, has_live_ctx));
    }

    if !spark_jobs.is_empty() {
        let compute_patch = |fp: &Path, ctx_cur: i64, ctx_max: i64, fallback_surge: i64, has_live_ctx: bool| -> Option<Map<String, Value>> {
            let raw_m = parse_raw_curve_file(fp)?;
            let empty_ch: [&[CurveEvent]; 0] = [];
            let latest_disk_ctx = raw_m.events.last().map(|e| e.ctx).unwrap_or(0);
            let real_ctx_cur = if has_live_ctx && ctx_cur > 0 {
                ctx_cur
            } else if latest_disk_ctx > 0 {
                latest_disk_ctx
            } else {
                ctx_cur
            };
            let live_override = if has_live_ctx { ctx_cur } else { 0 };
            let (sp_c, sp_x) = extract_sparkline(&raw_m.events, &empty_ch, live_override, ctx_max, 24);
            let (live_r, avg_r) = compute_trailing_rate(&raw_m.events, now);
            let m_surge = raw_m
                .turns
                .values()
                .map(|t| t.fresh)
                .max()
                .unwrap_or(fallback_surge);
            let real_ctx_pct = if real_ctx_cur > 0 {
                round_dp((real_ctx_cur as f64 / ctx_max.max(1) as f64) * 100.0, 1)
            } else {
                0.0
            };
            let mut patch = Map::new();
            patch.insert("ctxCurrent".into(), json!(real_ctx_cur));
            patch.insert("ctxPct".into(), json!(real_ctx_pct));
            patch.insert("sparkCum".into(), json!(sp_c));
            patch.insert("sparkCtx".into(), json!(sp_x));
            patch.insert("liveRatePerMin".into(), json!(live_r));
            patch.insert("avgRatePerMin".into(), json!(avg_r));
            patch.insert(
                "burnRatePerMin".into(),
                json!(if live_r != 0 { live_r } else { avg_r }),
            );
            patch.insert("maxSurge".into(), json!(m_surge));
            patch.insert(
                "lastActivity".into(),
                json!(if raw_m.last_activity.is_empty() { "work" } else { raw_m.last_activity.as_str() }),
            );
            patch.insert("lastToolName".into(), json!(raw_m.last_tool));
            patch.insert("recentActs".into(), json!(raw_m.recent_acts));
            patch.insert("recentErrorStreak".into(), json!(raw_m.recent_error_streak));
            patch.insert("totalErrors".into(), json!(raw_m.total_errors));
            patch.insert("recentCompacted".into(), json!(raw_m.recent_compacted));
            patch.insert("recentHeavyInput".into(), json!(raw_m.recent_heavy_input));
            if raw_m.birth_ts > 0.0 {
                patch.insert("birthTs".into(), json!(round_dp(raw_m.birth_ts, 2)));
            }
            if raw_m.ctx_birth > 0 {
                patch.insert("ctxBirth".into(), json!(raw_m.ctx_birth));
            }
            Some(patch)
        };

        let computed: Vec<(usize, String, Map<String, Value>)> = if spark_jobs.len() == 1 {
            let (idx, ref sc_key, ref fp, ctx_cur, ctx_max, fb, hlc) = spark_jobs[0];
            compute_patch(fp, ctx_cur, ctx_max, fb, hlc)
                .map(|p| vec![(idx, sc_key.clone(), p)])
                .unwrap_or_default()
        } else {
            let n_threads = std::thread::available_parallelism()
                .map(|n| n.get())
                .unwrap_or(8)
                .min(spark_jobs.len())
                .min(10);
            let next_i = std::sync::atomic::AtomicUsize::new(0);
            let out_mu = std::sync::Mutex::new(Vec::with_capacity(spark_jobs.len()));
            std::thread::scope(|s| {
                for _ in 0..n_threads {
                    s.spawn(|| {
                        let mut local = Vec::new();
                        loop {
                            let j = next_i.fetch_add(1, std::sync::atomic::Ordering::Relaxed);
                            if j >= spark_jobs.len() {
                                break;
                            }
                            let (idx, ref sc_key, ref fp, ctx_cur, ctx_max, fb, hlc) = spark_jobs[j];
                            if let Some(patch) = compute_patch(fp, ctx_cur, ctx_max, fb, hlc) {
                                local.push((idx, sc_key.clone(), patch));
                            }
                        }
                        if !local.is_empty() {
                            if let Ok(mut g) = out_mu.lock() {
                                g.extend(local);
                            }
                        }
                    });
                }
            });
            out_mu.into_inner().unwrap_or_default()
        };

        if !computed.is_empty() {
            if let Ok(mut g) = mem_cache().lock() {
                for (idx, sc_key, patch) in computed {
                    if let Some(obj) = visible.get_mut(idx).and_then(|v| v.as_object_mut()) {
                        for (pk, pv) in &patch {
                            obj.insert(pk.clone(), pv.clone());
                        }
                    }
                    if g.spark_cache.len() >= 400 && !g.spark_lru.is_empty() {
                        let old_k = g.spark_lru.remove(0);
                        g.spark_cache.remove(&old_k);
                    }
                    g.spark_lru.push(sc_key.clone());
                    g.spark_cache.insert(sc_key, Value::Object(patch));
                }
            }
        }
    }

    for r in &mut ordered {
        if let Some(o) = r.as_object_mut() {
            o.remove("_needsSpark");
            o.remove("_hasLiveCtx");
        }
    }

    let target_id = if !selected_id.is_empty()
        && visible
            .iter()
            .any(|r| r.get("id").and_then(|v| v.as_str()) == Some(selected_id))
    {
        selected_id.to_string()
    } else if let Some(first_id) = visible
        .first()
        .and_then(|r| r.get("id").and_then(|v| v.as_str()))
    {
        first_id.to_string()
    } else {
        selected_id.to_string()
    };

    let mut selected_curve = Value::Null;
    if !target_id.is_empty() {
        let rt_sel = rt_map.and_then(|m| m.get(&target_id));
        let ch_list = children_by_root
            .get(&target_id)
            .map(|v| v.as_slice())
            .unwrap_or(&[]);
        if let Some(mut curve) = build_session_curve_with_roots(
            roots,
            &target_id,
            ch_list,
            include_subagents,
            live_snaps.and_then(|m| m.get(&target_id)),
            rt_sel
                .and_then(|r| r.get("createdTs"))
                .and_then(|v| v.as_f64())
                .unwrap_or(0.0),
            Some(now),
            None,
            None,
        ) {
            if let Some(sel_row) = visible
                .iter()
                .find(|r| r.get("id").and_then(|v| v.as_str()) == Some(target_id.as_str()))
            {
                if let Some(co) = curve.as_object_mut() {
                    for k in [
                        "title",
                        "workspace",
                        "runState",
                        "hasBgTask",
                        "bgTaskSummary",
                        "topModel",
                        "estUsd",
                    ] {
                        if let Some(v) = sel_row.get(k) {
                            co.insert(k.to_string(), v.clone());
                        }
                    }
                }
            }
            selected_curve = curve;
        }
    }

    let total_count = rows_all.len();
    let out = json!({
        "connected": rt_bundle.get("connected").and_then(|v| v.as_bool()).unwrap_or(false),
        "serverTime": round_dp(now, 2),
        "requestedScope": eff_scope,
        "effectiveScope": effective_view_scope,
        "sortBy": sort_by,
        "sortDir": if sort_dir == "asc" { "asc" } else { "desc" },
        "includeSubagents": include_subagents,
        "pinRunning": pin_running,
        "excludeArchived": exclude_archived,
        "counts": {
            "running": running_cnt,
            "bgTasks": bg_cnt,
            "today": today_cnt,
            "archived": archived_cnt,
            "total": total_count,
            "filtered": ordered.len(),
        },
        "selectedId": target_id,
        "sessions": visible,
        "selectedCurve": selected_curve,
    });

    if use_ttl {
        if let Ok(mut g) = mem_cache().lock() {
            if g.live_sessions_ttl.len() >= 12 {
                g.live_sessions_ttl.clear();
            }
            g.live_sessions_ttl.insert(ls_key, (now_m, out.clone()));
        }
    }
    out
}

pub fn get_single_session_curve_with_roots(
    roots: &[PathBuf],
    conv_id: &str,
    include_subagents: bool,
    start_step: Option<i64>,
    end_step: Option<i64>,
) -> Option<Value> {
    let fp = find_transcript_path_with_roots(conv_id, roots);
    let meta = load_conv_meta_with_roots(roots);
    let children_by_root = build_children_map(&meta.parent_map, &meta.children);

    // Hit shared 2.5s runtime index cache first; ONLY pay for an extra LS snapshot probe if
    // the conversation is actually running or absent on disk! Keeps idle/historical curve clicks <0.5ms.
    let base_rt = fetch_live_runtime_index_with_roots(roots, 12, &[]);
    let is_live_conv = base_rt
        .get("runtimeMap")
        .and_then(|m| m.get(conv_id))
        .and_then(|r| r.get("runState"))
        .and_then(|v| v.as_str())
        .unwrap_or("idle")
        != "idle"
        || fp.is_none();
    let has_base_snap = base_rt
        .get("liveSnapshots")
        .and_then(|m| m.get(conv_id))
        .is_some();
    let rt_bundle = if is_live_conv && !has_base_snap {
        let extra = vec![conv_id.to_string()];
        fetch_live_runtime_index_with_roots(roots, 4, &extra)
    } else {
        base_rt
    };
    let rt_info = rt_bundle.get("runtimeMap").and_then(|m| m.get(conv_id));
    let live_snap = if is_live_conv {
        rt_bundle.get("liveSnapshots").and_then(|m| m.get(conv_id))
    } else {
        None
    };
    if fp.is_none() && live_snap.is_none() {
        return None;
    }

    let ch_list = children_by_root
        .get(conv_id)
        .map(|v| v.as_slice())
        .unwrap_or(&[]);
    let mut curve = build_session_curve_with_roots(
        roots,
        conv_id,
        ch_list,
        include_subagents,
        live_snap,
        rt_info
            .and_then(|r| r.get("createdTs"))
            .and_then(|v| v.as_f64())
            .unwrap_or(0.0),
        None,
        start_step,
        end_step,
    )?;

    let need_fp_title = meta.titles.get(conv_id).map(|s| s.is_empty()).unwrap_or(true)
        && rt_info
            .and_then(|r| r.get("title"))
            .and_then(|v| v.as_str())
            .map(|s| s.is_empty())
            .unwrap_or(true);
    let raw_main = if need_fp_title {
        fp.as_deref().and_then(parse_raw_curve_file)
    } else {
        None
    };
    let fp_str = raw_main
        .as_ref()
        .map(|r| r.first_prompt.as_str())
        .unwrap_or("");
    let title = rt_info
        .and_then(|r| r.get("title"))
        .and_then(|v| v.as_str())
        .filter(|s| !s.is_empty())
        .map(|s| s.to_string())
        .unwrap_or_else(|| resolve_conv_title(conv_id, fp_str, meta.children.contains(conv_id), &meta.titles));
    let ws = rt_info
        .and_then(|r| r.get("workspace"))
        .and_then(|v| v.as_str())
        .filter(|s| !s.is_empty())
        .or_else(|| meta.workspaces.get(conv_id).map(|s| s.as_str()).filter(|s| !s.is_empty()))
        .unwrap_or("默认工作区");
    let run_state = rt_info
        .and_then(|r| r.get("runState"))
        .and_then(|v| v.as_str())
        .unwrap_or("idle");
    let has_bg = rt_info
        .and_then(|r| r.get("hasBgTask"))
        .and_then(|v| v.as_bool())
        .unwrap_or(false);
    let curve_last_model = curve
        .get("points")
        .and_then(|v| v.as_array())
        .and_then(|pts| {
            pts.iter().rev().find_map(|p| {
                p.get("m")
                    .and_then(|v| v.as_str())
                    .filter(|s| !s.is_empty())
            })
        })
        .map(String::from);
    let top_model = curve_last_model
        .or_else(|| {
            raw_main
                .as_ref()
                .map(|r| r.last_model.as_str())
                .filter(|s| !s.is_empty())
                .map(String::from)
        })
        .unwrap_or_else(|| "orchestrator-neon".to_string());

    if let Some(obj) = curve.as_object_mut() {
        obj.insert("title".into(), json!(title));
        obj.insert("workspace".into(), json!(ws));
        obj.insert("runState".into(), json!(run_state));
        obj.insert("hasBgTask".into(), json!(has_bg));
        obj.insert("topModel".into(), json!(top_model));
    }
    Some(curve)
}
