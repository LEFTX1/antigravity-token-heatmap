use crate::achievements::build_achievements;
use crate::agg_metrics::{
    build_efficiency_audit, build_momentum_payload, build_monthly_comparison, build_radar_stats,
    finalize_project_ledger, ProjectLedgerAcc,
};
use crate::constants::{
    archetype_def, container_skip_dirs, default_app_data_roots, default_phrase_rules, ext_lang,
    generic_dirs, is_read_tool, is_write_tool, model_pricing_per_m, tool_label, ARCHETYPE_DEFS,
};
use crate::domains::{
    aggregate_conversation_domains, classify_conversation_domain_typed, ConvEvidenceTyped,
    CONV_DOMAIN_DEFS,
};
use crate::live_sessions::{
    collect_live_sessions_with_roots, get_single_session_curve_with_roots,
};
use crate::live_state::fetch_live_runtime_index_with_roots;
use crate::metadata::{
    calc_model_usd, canonical_model, chronotype_label, classify_conv_archetype_typed,
    clean_ai_reply_text, compile_user_wildcard, compute_streaks, find_root_parent,
    load_conv_meta_with_roots, load_plugin_repo, parse_iso_fast_local,
    project_op_counts_typed, resolve_conv_title, resolve_conv_workspace_typed, round_dp, ConvMeta,
};
use crate::parser::{parse_transcript_typed, FileRwRow, ParsedTranscript};
use crate::session_curve::conv_id_re;
use crate::storage::{
    flush_manifest_cache, get_data_dir, hydrate_manifest_cache, load_disk_cache, load_ui_prefs,
    mem_cache, mtime_f64, save_disk_cache, DiskCacheMap,
};
use ahash::{AHashMap, AHashSet};
use chrono::{Duration as ChronoDuration, Local, NaiveDate, Weekday};
use memchr::memmem;
use serde_json::{json, Map, Value};
use std::collections::{BTreeMap, HashMap, HashSet};
use std::fs::{self, File};
use std::io::{BufRead, BufReader};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

pub fn fmt_comma(n: i64) -> String {
    let neg = n < 0;
    let s = n.unsigned_abs().to_string();
    let mut out = String::with_capacity(s.len() + s.len() / 3 + 1);
    for (i, ch) in s.chars().rev().enumerate() {
        if i > 0 && i % 3 == 0 {
            out.push(',');
        }
        out.push(ch);
    }
    if neg {
        out.push('-');
    }
    out.chars().rev().collect()
}

fn v_i64(v: Option<&Value>) -> i64 {
    v.and_then(|x| x.as_i64().or_else(|| x.as_f64().map(|f| f as i64)))
        .unwrap_or(0)
}

fn v_f64(v: Option<&Value>) -> f64 {
    v.and_then(|x| x.as_f64().or_else(|| x.as_i64().map(|i| i as f64)))
        .unwrap_or(0.0)
}

fn scan_transcripts(roots: &[PathBuf]) -> (Vec<(String, PathBuf, f64, u64)>, u64, f64) {
    let use_ttl = roots == default_app_data_roots().as_slice();
    let now_m = Instant::now();
    if use_ttl {
        if let Ok(g) = mem_cache().lock() {
            if let Some((ts, list, sz, mt)) = g.scan_agg_cache.get(roots) {
                if now_m.duration_since(*ts) < Duration::from_secs_f64(4.0) {
                    return (list.clone(), *sz, *mt);
                }
            }
            if let Some((ts, map)) = g.discover_cache.get(roots) {
                if now_m.duration_since(*ts) < Duration::from_secs_f64(4.0) {
                    let mut uniq_stat = Vec::with_capacity(map.len());
                    let mut sum_size = 0u64;
                    let mut max_mtime = 0.0f64;
                    for (cid, (fp, mt, sz)) in map {
                        uniq_stat.push((cid.clone(), fp.clone(), *mt, *sz));
                        sum_size = sum_size.saturating_add(*sz);
                        if *mt > max_mtime {
                            max_mtime = *mt;
                        }
                    }
                    return (uniq_stat, sum_size, max_mtime);
                }
            }
        }
    }

    let mut uniq_stat = Vec::new();
    let mut seen_cids = HashSet::new();
    let mut sum_size = 0u64;
    let mut max_mtime = 0.0f64;

    for root in roots {
        let brain_dir = root.join("brain");
        let Ok(rd) = fs::read_dir(&brain_dir) else {
            continue;
        };
        for entry in rd.flatten() {
            let cid = entry.file_name().to_string_lossy().to_string();
            if cid.is_empty() || seen_cids.contains(&cid) {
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
                    let mt = mtime_f64(&st);
                    let sz = st.len();
                    seen_cids.insert(cid.clone());
                    uniq_stat.push((cid, fp, mt, sz));
                    sum_size = sum_size.saturating_add(sz);
                    if mt > max_mtime {
                        max_mtime = mt;
                    }
                }
            }
        }
    }

    if use_ttl {
        if let Ok(mut g) = mem_cache().lock() {
            if g.scan_agg_cache.len() >= 4 {
                g.scan_agg_cache.clear();
            }
            g.scan_agg_cache.insert(
                roots.to_vec(),
                (now_m, uniq_stat.clone(), sum_size, max_mtime),
            );
        }
    }
    (uniq_stat, sum_size, max_mtime)
}

#[derive(Clone)]
struct ModelAggRow {
    model: String,
    display_name: String,
    calls: i64,
    input: i64,
    cache: i64,
    output: i64,
    fresh: i64,
    total: i64,
    efforts: HashMap<String, i64>,
    is_orchestrator: bool,
}

#[allow(clippy::type_complexity)]
fn accumulate_conv_models(
    models_dict: &AHashMap<String, [i64; 4]>,
    mut models_agg: Option<&mut AHashMap<String, ModelAggRow>>,
) -> (
    i64,
    i64,
    i64,
    i64,
    f64,
    f64,
    HashMap<String, i64>,
    HashMap<String, i64>,
    HashMap<String, String>,
) {
    let mut conv_in = 0i64;
    let mut conv_ca = 0i64;
    let mut conv_out = 0i64;
    let mut conv_fresh = 0i64;
    let mut conv_wo_usd = 0.0f64;
    let mut conv_act_usd = 0.0f64;
    let mut cm_fresh = HashMap::new();
    let mut cm_calls = HashMap::new();
    let mut cm_names = HashMap::new();

    for (model_id, arr) in models_dict {
        let c = arr[0];
        let inp = arr[1];
        let ca = arr[2];
        let out = arr[3];
        let (canon_id, disp_name, effort) = canonical_model(model_id);
        conv_fresh += inp + out;
        conv_out += out;
        conv_in += inp;
        conv_ca += ca;
        let (wo_u, act_u, _) = calc_model_usd(&canon_id, inp, ca, out);
        conv_wo_usd += wo_u;
        conv_act_usd += act_u;
        *cm_fresh.entry(canon_id.clone()).or_insert(0) += inp + out;
        *cm_calls.entry(canon_id.clone()).or_insert(0) += c;
        cm_names.insert(canon_id.clone(), disp_name.clone());

        if let Some(agg) = models_agg.as_deref_mut() {
            let m = agg.entry(canon_id.clone()).or_insert_with(|| ModelAggRow {
                model: canon_id.clone(),
                display_name: disp_name.clone(),
                calls: 0,
                input: 0,
                cache: 0,
                output: 0,
                fresh: 0,
                total: 0,
                efforts: HashMap::new(),
                is_orchestrator: canon_id.starts_with("orchestrator-"),
            });
            m.calls += c;
            m.input += inp;
            m.cache += ca;
            m.output += out;
            m.fresh += inp + out;
            m.total += inp + ca + out;
            if let Some(ef) = effort {
                *m.efforts.entry(ef).or_insert(0) += c;
            }
        }
    }

    (
        conv_in,
        conv_ca,
        conv_out,
        conv_fresh,
        conv_wo_usd,
        conv_act_usd,
        cm_fresh,
        cm_calls,
        cm_names,
    )
}

#[derive(Default)]
struct SubRollup {
    count: i64,
    calls: i64,
    errors: i64,
    in_t: i64,
    ca_t: i64,
    out_t: i64,
    fresh: i64,
    wo_usd: f64,
    act_usd: f64,
    cm_fresh: HashMap<String, i64>,
    cm_calls: HashMap<String, i64>,
    cm_names: HashMap<String, String>,
    exts: AHashMap<String, i64>,
    write_exts: AHashMap<String, i64>,
    mcps: AHashMap<String, i64>,
    cmds: AHashMap<String, i64>,
    tools: AHashMap<String, i64>,
    file_rw: AHashMap<String, FileRwRow>,
}

fn classify_conv_domain_from_parsed(
    title: &str,
    parsed: &ParsedTranscript,
    sr: Option<&SubRollup>,
    manual_tag: &str,
) -> Value {
    let mut write_exts: AHashMap<String, i64> = AHashMap::new();
    for frw in parsed.file_rw.values() {
        if frw.writes > 0 && !frw.ext.is_empty() {
            *write_exts.entry(frw.ext.to_ascii_lowercase()).or_insert(0) += frw.writes;
        }
    }
    if let Some(s) = sr {
        let mut exts = parsed.file_exts.clone();
        for (k, &v) in &s.exts {
            *exts.entry(k.clone()).or_insert(0) += v;
        }
        for (k, &v) in &s.write_exts {
            *write_exts.entry(k.clone()).or_insert(0) += v;
        }
        let mut mcps = parsed.mcp_servers.clone();
        for (k, &v) in &s.mcps {
            *mcps.entry(k.clone()).or_insert(0) += v;
        }
        let mut cmds = parsed.cmd_bins.clone();
        for (k, &v) in &s.cmds {
            *cmds.entry(k.clone()).or_insert(0) += v;
        }
        let mut tools = parsed.tools.clone();
        for (k, &v) in &s.tools {
            *tools.entry(k.clone()).or_insert(0) += v;
        }
        let mut file_rw = parsed.file_rw.clone();
        for (fk, frw) in &s.file_rw {
            file_rw.entry(fk.clone()).or_insert_with(|| frw.clone());
        }
        let ev = ConvEvidenceTyped {
            exts: &exts,
            write_exts: &write_exts,
            mcps: &mcps,
            cmds: &cmds,
            tools: &tools,
            file_rw: &file_rw,
            first_prompt: &parsed.first_prompt,
            calls: parsed.conv_calls + s.calls,
        };
        classify_conversation_domain_typed(title, &ev, manual_tag)
    } else {
        let ev = ConvEvidenceTyped {
            exts: &parsed.file_exts,
            write_exts: &write_exts,
            mcps: &parsed.mcp_servers,
            cmds: &parsed.cmd_bins,
            tools: &parsed.tools,
            file_rw: &parsed.file_rw,
            first_prompt: &parsed.first_prompt,
            calls: parsed.conv_calls,
        };
        classify_conversation_domain_typed(title, &ev, manual_tag)
    }
}

fn classify_conv_lifecycle(cid: &str, on_disk: bool, meta: &ConvMeta) -> &'static str {
    if meta.archived.contains(cid) {
        "archived"
    } else if !on_disk || (meta.has_conv_dir && !meta.live_pbs.contains(cid)) {
        "deleted"
    } else {
        "active"
    }
}

fn extract_cached_cid_for_roots(path_key: &str, roots: &[PathBuf]) -> Option<String> {
    let norm_key = path_key.replace('\\', "/");
    let norm_low = if cfg!(windows) {
        norm_key.to_ascii_lowercase()
    } else {
        norm_key.clone()
    };
    for root in roots {
        let mut prefix = root.to_string_lossy().replace('\\', "/");
        if !prefix.ends_with('/') {
            prefix.push('/');
        }
        prefix.push_str("brain/");
        let prefix_cmp = if cfg!(windows) {
            prefix.to_ascii_lowercase()
        } else {
            prefix.clone()
        };
        if norm_low.starts_with(&prefix_cmp) {
            let rest = &norm_key[prefix.len()..];
            if let Some((cid, tail)) = rest.split_once('/') {
                if !cid.is_empty() && tail.ends_with("transcript.jsonl") {
                    return Some(cid.to_string());
                }
            }
        }
    }
    None
}

#[allow(clippy::too_many_arguments)]
fn build_conv_detail_payload(
    cid: &str,
    parsed: &ParsedTranscript,
    conv_title: &str,
    ws_key: &str,
    lifecycle: &str,
    parent_children_cnt: i64,
    conv_in: i64,
    conv_ca: i64,
    conv_out: i64,
    conv_fresh: i64,
    conv_wo_usd: f64,
    conv_act_usd: f64,
    conv_model_fresh: &HashMap<String, i64>,
    conv_model_calls: &HashMap<String, i64>,
    conv_model_names: &HashMap<String, String>,
    extra_calls: i64,
    sub_convs_cnt: i64,
    sub_fresh: i64,
    dom_meta: &Value,
) -> (Value, Value) {
    let c_calls = parsed.conv_calls + extra_calls;
    let c_ckpts = parsed.checkpoints;
    let c_errs = parsed.error_events;
    let c_tools = &parsed.tools;
    let c_exts = &parsed.file_exts;
    let c_max_ctx = parsed.max_ctx;
    let c_flow_min = (parsed.total_flow_sec as f64 / 60.0).round() as i64;
    let c_saved_usd = round_dp((conv_wo_usd - conv_act_usd).max(0.0), 2);
    let c_est_usd = round_dp(conv_act_usd, 2);
    let top_cm = conv_model_fresh
        .iter()
        .max_by(|a, b| a.1.cmp(b.1).then_with(|| a.0.cmp(b.0)))
        .map(|(k, _)| k.clone())
        .unwrap_or_else(|| "orchestrator-neon".to_string());
    let arch_k = classify_conv_archetype_typed(
        conv_title,
        c_tools,
        c_exts,
        c_errs,
        c_calls,
        parent_children_cnt,
    );
    let (arch_lbl, arch_col, _) = archetype_def(&arch_k);
    let c_prompt_t = conv_in + conv_ca;

    let mut row = Map::new();
    row.insert("id".into(), json!(cid));
    row.insert("title".into(), json!(conv_title));
    row.insert("workspace".into(), json!(ws_key));
    row.insert("lifecycle".into(), json!(lifecycle));
    row.insert("calls".into(), json!(c_calls));
    row.insert("fresh".into(), json!(conv_fresh));
    row.insert("output".into(), json!(conv_out));
    row.insert("topModel".into(), json!(top_cm));
    row.insert("maxCtx".into(), json!(c_max_ctx));
    row.insert("checkpoints".into(), json!(c_ckpts));
    row.insert("archetype".into(), json!(arch_k));
    row.insert("archetypeLabel".into(), json!(arch_lbl));
    row.insert("archetypeColor".into(), json!(arch_col));
    if let Some(dm) = dom_meta.as_object() {
        for (k, v) in dm {
            row.insert(k.clone(), v.clone());
        }
    }
    row.insert("estUsd".into(), json!(c_est_usd));
    row.insert("savedUsd".into(), json!(c_saved_usd));
    row.insert("flowMin".into(), json!(c_flow_min));
    row.insert("subConvsCount".into(), json!(sub_convs_cnt));
    row.insert("subFresh".into(), json!(sub_fresh));

    let mut cm_list: Vec<(&String, &i64)> = conv_model_fresh.iter().collect();
    cm_list.sort_by(|a, b| b.1.cmp(a.1).then_with(|| a.0.cmp(b.0)));
    let models_arr: Vec<Value> = cm_list
        .into_iter()
        .take(5)
        .map(|(mid, &mfr)| {
            json!({
                "model": mid,
                "displayName": conv_model_names.get(mid).map(|s| s.as_str()).unwrap_or(mid.as_str()),
                "fresh": mfr,
                "calls": *conv_model_calls.get(mid).unwrap_or(&0),
                "sharePct": round_dp((mfr as f64 / conv_fresh.max(1) as f64) * 100.0, 1),
            })
        })
        .collect();

    let cmd_cnt = *c_tools.get("run_command").unwrap_or(&0);
    let write_cnt: i64 = c_tools
        .iter()
        .filter(|(k, _)| is_write_tool(k))
        .map(|(_, v)| *v)
        .sum();
    let read_cnt: i64 = c_tools
        .iter()
        .filter(|(k, _)| is_read_tool(k))
        .map(|(_, v)| *v)
        .sum();
    let scout_cnt = *c_tools.get("search_web").unwrap_or(&0)
        + *c_tools.get("read_url_content").unwrap_or(&0)
        + *c_tools.get("webview_browser").unwrap_or(&0)
        + c_tools
            .iter()
            .filter(|(k, _)| k.starts_with("browser_"))
            .map(|(_, v)| *v)
            .sum::<i64>();
    let multi_cnt = *c_tools.get("invoke_subagent").unwrap_or(&0)
        + *c_tools.get("send_message").unwrap_or(&0)
        + *c_tools.get("run_workflow").unwrap_or(&0)
        + *c_tools.get("schedule").unwrap_or(&0);
    let mcp_cnt = *c_tools.get("call_mcp_tool").unwrap_or(&0)
        + *c_tools.get("list_resources").unwrap_or(&0)
        + *c_tools.get("read_resource").unwrap_or(&0);

    let mut top_tools_raw = vec![
        ("cmd", "终端命令执行", cmd_cnt),
        ("write", "代码编写改写", write_cnt),
        ("read", "源码阅读检视", read_cnt),
        ("scout", "联网与浏览器", scout_cnt),
        ("multi", "多代理与调度", multi_cnt),
        ("mcp", "MCP 外部插件", mcp_cnt),
    ];
    top_tools_raw.sort_by(|a, b| b.2.cmp(&a.2));
    let top_tools: Vec<Value> = top_tools_raw
        .into_iter()
        .filter(|(_, _, cnt)| *cnt > 0)
        .map(|(k, lbl, cnt)| json!({"name": k, "label": lbl, "count": cnt}))
        .collect();

    let mut detail = Map::new();
    detail.insert("id".into(), json!(cid));
    detail.insert("title".into(), json!(conv_title));
    detail.insert("workspace".into(), json!(ws_key));
    detail.insert("lifecycle".into(), json!(lifecycle));
    detail.insert("firstDate".into(), json!(parsed.first_day));
    detail.insert("lastDate".into(), json!(parsed.last_day));
    detail.insert("calls".into(), json!(c_calls));
    detail.insert("input".into(), json!(conv_in));
    detail.insert("cache".into(), json!(conv_ca));
    detail.insert("output".into(), json!(conv_out));
    detail.insert("fresh".into(), json!(conv_fresh));
    detail.insert("total".into(), json!(conv_in + conv_ca + conv_out));
    detail.insert(
        "cacheHitRate".into(),
        json!(if c_prompt_t > 0 {
            round_dp((conv_ca as f64 / c_prompt_t as f64) * 100.0, 1)
        } else {
            0.0
        }),
    );
    detail.insert("maxCtx".into(), json!(c_max_ctx));
    detail.insert("checkpoints".into(), json!(c_ckpts));
    detail.insert("flowMin".into(), json!(c_flow_min));
    detail.insert("userPrompts".into(), json!(parsed.user_prompts));
    detail.insert("toolsTotal".into(), json!(c_tools.values().copied().sum::<i64>()));
    detail.insert("errorEvents".into(), json!(c_errs));
    detail.insert("filesCount".into(), json!(parsed.unique_files.len()));
    detail.insert("subConvsCount".into(), json!(sub_convs_cnt));
    detail.insert("subFresh".into(), json!(sub_fresh));
    detail.insert("archetype".into(), json!(arch_k));
    detail.insert("archetypeLabel".into(), json!(arch_lbl));
    detail.insert("archetypeColor".into(), json!(arch_col));
    if let Some(dm) = dom_meta.as_object() {
        for (k, v) in dm {
            detail.insert(k.clone(), v.clone());
        }
    }
    detail.insert("topModel".into(), json!(top_cm));
    detail.insert("estUsd".into(), json!(c_est_usd));
    detail.insert("savedUsd".into(), json!(c_saved_usd));
    detail.insert("models".into(), Value::Array(models_arr));
    detail.insert("topTools".into(), Value::Array(top_tools));

    (Value::Object(row), Value::Object(detail))
}

// Radar builder moved to crate::agg_metrics::build_radar_stats (#64)

fn build_autonomy_and_phrases(
    run_durations_agg: &[f64],
    pe_short: (i64, f64, i64),
    pe_detailed: (i64, f64, i64),
    multi_tool_steps_agg: i64,
    max_parallel_tools_agg: i64,
    prompt_events_all: &[(String, f64, i64)],
    custom_pats: &[String],
) -> (Value, Value) {
    let mut run_sorted = run_durations_agg.to_vec();
    run_sorted.sort_by(|a, b| a.partial_cmp(b).unwrap_or(std::cmp::Ordering::Equal));
    let run_n = run_sorted.len();
    let run_safe = run_n.max(1) as f64;

    let b0 = run_sorted.iter().filter(|&&x| x < 1.0).count();
    let b1 = run_sorted.iter().filter(|&&x| (1.0..5.0).contains(&x)).count();
    let b2 = run_sorted.iter().filter(|&&x| (5.0..15.0).contains(&x)).count();
    let b3 = run_sorted.iter().filter(|&&x| x >= 15.0).count();

    let b_auto = [
        ("lt1m", "<1m", b0),
        ("b1_5m", "1–5m", b1),
        ("b5_15m", "5–15m", b2),
        ("gte15m", "≥15m", b3),
    ];

    let (sh_c, sh_m, sh_t) = pe_short;
    let (dt_c, dt_m, dt_t) = pe_detailed;
    let p50 = if run_n > 0 { round_dp(run_sorted[run_n / 2], 1) } else { 0.0 };
    let p90 = if run_n > 0 {
        let idx = ((run_n as f64) * 0.9) as usize;
        round_dp(run_sorted[idx.min(run_n - 1)], 1)
    } else {
        0.0
    };
    let avg_m = if run_n > 0 {
        round_dp(run_sorted.iter().sum::<f64>() / run_n as f64, 1)
    } else {
        0.0
    };
    let max_m = run_sorted.last().map(|&x| round_dp(x, 1)).unwrap_or(0.0);

    let buckets_json: Vec<Value> = b_auto
        .iter()
        .map(|(k, lbl, cnt)| {
            json!({
                "key": k,
                "label": lbl,
                "count": cnt,
                "pct": round_dp((*cnt as f64 / run_safe) * 100.0, 1),
            })
        })
        .collect();

    let autonomy_out = json!({
        "totalRuns": run_n,
        "p50Min": p50,
        "p90Min": p90,
        "avgMin": avg_m,
        "maxMin": max_m,
        "longRunsCount": b2 + b3,
        "deepRunsCount": b3,
        "multiToolSteps": multi_tool_steps_agg,
        "maxParallelTools": max_parallel_tools_agg,
        "buckets": buckets_json,
        "promptComparison": {
            "short": {
                "count": sh_c,
                "avgMin": if sh_c > 0 { round_dp(sh_m / sh_c as f64, 1) } else { 0.0 },
                "avgTools": if sh_c > 0 { round_dp(sh_t as f64 / sh_c as f64, 1) } else { 0.0 },
            },
            "detailed": {
                "count": dt_c,
                "avgMin": if dt_c > 0 { round_dp(dt_m / dt_c as f64, 1) } else { 0.0 },
                "avgTools": if dt_c > 0 { round_dp(dt_t as f64 / dt_c as f64, 1) } else { 0.0 },
            },
        },
    });

    let default_rules = default_phrase_rules();
    let total_pe = prompt_events_all.len();
    let pe_safe = total_pe.max(1) as f64;
    let mut rule_rows: Vec<(i64, bool, Value)> = Vec::new();

    if total_pe >= 500 && default_rules.len() > 1 {
        let n_threads = std::thread::available_parallelism()
            .map(|n| n.get())
            .unwrap_or(8)
            .min(default_rules.len());
        let next_r = AtomicUsize::new(0);
        let out_mu: Mutex<Vec<(i64, bool, Value)>> = Mutex::new(Vec::with_capacity(default_rules.len()));
        std::thread::scope(|s| {
            for _ in 0..n_threads {
                s.spawn(|| {
                    let mut local = Vec::new();
                    loop {
                        let ri = next_r.fetch_add(1, Ordering::Relaxed);
                        if ri >= default_rules.len() {
                            break;
                        }
                        let rule = &default_rules[ri];
                        let mut cnt = 0i64;
                        let mut s_min = 0.0f64;
                        let mut s_tools = 0i64;
                        for (head, mr, tc) in prompt_events_all {
                            if rule.regex.is_match(head) {
                                cnt += 1;
                                s_min += *mr;
                                s_tools += *tc;
                            }
                        }
                        if cnt > 0 {
                            local.push((
                                cnt,
                                false,
                                json!({
                                    "key": rule.key,
                                    "label": rule.label,
                                    "pattern": rule.pattern,
                                    "count": cnt,
                                    "pct": round_dp((cnt as f64 / pe_safe) * 100.0, 1),
                                    "avgMin": round_dp(s_min / cnt.max(1) as f64, 1),
                                    "avgTools": round_dp(s_tools as f64 / cnt.max(1) as f64, 1),
                                    "isCustom": false,
                                }),
                            ));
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
        rule_rows = out_mu.into_inner().unwrap_or_default();
    } else {
        for rule in default_rules {
            let mut cnt = 0i64;
            let mut s_min = 0.0f64;
            let mut s_tools = 0i64;
            for (head, mr, tc) in prompt_events_all {
                if rule.regex.is_match(head) {
                    cnt += 1;
                    s_min += *mr;
                    s_tools += *tc;
                }
            }
            if cnt > 0 {
                rule_rows.push((
                    cnt,
                    false,
                    json!({
                        "key": rule.key,
                        "label": rule.label,
                        "pattern": rule.pattern,
                        "count": cnt,
                        "pct": round_dp((cnt as f64 / pe_safe) * 100.0, 1),
                        "avgMin": round_dp(s_min / cnt.max(1) as f64, 1),
                        "avgTools": round_dp(s_tools as f64 / cnt.max(1) as f64, 1),
                        "isCustom": false,
                    }),
                ));
            }
        }
    }

    for (ci, cpat) in custom_pats.iter().enumerate() {
        let Some(crx) = compile_user_wildcard(cpat) else {
            continue;
        };
        let mut cnt = 0i64;
        let mut s_min = 0.0f64;
        let mut s_tools = 0i64;
        for (head, mr, tc) in prompt_events_all {
            if crx.is_match(head) {
                cnt += 1;
                s_min += *mr;
                s_tools += *tc;
            }
        }
        rule_rows.push((
            cnt,
            true,
            json!({
                "key": format!("custom_{ci}"),
                "label": cpat,
                "pattern": cpat,
                "count": cnt,
                "pct": round_dp((cnt as f64 / pe_safe) * 100.0, 1),
                "avgMin": if cnt > 0 { round_dp(s_min / cnt as f64, 1) } else { 0.0 },
                "avgTools": if cnt > 0 { round_dp(s_tools as f64 / cnt as f64, 1) } else { 0.0 },
                "isCustom": true,
            }),
        ));
    }

    rule_rows.sort_by(|a, b| {
        b.0.cmp(&a.0)
            .then_with(|| (if a.1 { 0 } else { 1 }).cmp(&(if b.1 { 0 } else { 1 })))
    });
    let rules_json: Vec<Value> = rule_rows.into_iter().take(18).map(|(_, _, v)| v).collect();

    let prompt_phrases_out = json!({
        "totalPrompts": total_pe,
        "rules": rules_json,
    });
    (autonomy_out, prompt_phrases_out)
}

fn scan_custom_ai_phrases(
    file_entries: &[(PathBuf, f64, u64)],
    custom_ai_pats: &[String],
    cutoff_str: &str,
) -> HashMap<String, [i64; 2]> {
    if custom_ai_pats.is_empty() || file_entries.is_empty() {
        return HashMap::new();
    }
    let mut compiled = Vec::new();
    for pat in custom_ai_pats {
        if let Some(rx) = compile_user_wildcard(pat) {
            compiled.push((pat.clone(), rx));
        }
    }
    if compiled.is_empty() {
        return HashMap::new();
    }

    let sum_sz: u64 = file_entries.iter().map(|(_, _, sz)| *sz).sum();
    let max_mt: f64 = file_entries.iter().map(|(_, mt, _)| *mt).fold(0.0, f64::max);
    let fp_sig = format!(
        "{:?}|{}|{}|{}|{}",
        custom_ai_pats,
        cutoff_str,
        file_entries.len(),
        sum_sz,
        max_mt
    );

    if let Ok(g) = mem_cache().lock() {
        if let Some(hit) = g.custom_ai_scan.get(&fp_sig) {
            return hit.clone();
        }
    }

    let planner_finder = memmem::Finder::new(b"\"PLANNER_RESPONSE\"");
    let cutoff_bytes = cutoff_str.as_bytes();
    let n_threads = std::thread::available_parallelism()
        .map(|n| n.get())
        .unwrap_or(8)
        .min(file_entries.len().max(1));
    let next_idx = AtomicUsize::new(0);
    let merged_hits: Mutex<HashMap<String, [i64; 2]>> = Mutex::new(
        compiled
            .iter()
            .map(|(pat, _)| (pat.clone(), [0, 0]))
            .collect(),
    );

    std::thread::scope(|s| {
        for _ in 0..n_threads {
            s.spawn(|| {
                let mut local_hits: Vec<[i64; 2]> = vec![[0, 0]; compiled.len()];
                let mut raw_buf = Vec::with_capacity(8192);
                loop {
                    let i = next_idx.fetch_add(1, Ordering::Relaxed);
                    if i >= file_entries.len() {
                        break;
                    }
                    let (ref fp, st_mtime, _) = file_entries[i];
                    let Ok(file) = File::open(fp) else {
                        continue;
                    };
                    let mut reader = BufReader::with_capacity(64 * 1024, file);
                    loop {
                        raw_buf.clear();
                        let Ok(n) = reader.read_until(b'\n', &mut raw_buf) else {
                            break;
                        };
                        if n == 0 {
                            break;
                        }
                        if planner_finder.find(&raw_buf).is_none() {
                            continue;
                        }
                        let line = String::from_utf8_lossy(&raw_buf);
                        let Ok(d) = serde_json::from_str::<Value>(&line) else {
                            continue;
                        };
                        if d.get("source").and_then(|v| v.as_str()) != Some("MODEL")
                            || d.get("type").and_then(|v| v.as_str()) != Some("PLANNER_RESPONSE")
                        {
                            continue;
                        }
                        if !cutoff_bytes.is_empty() {
                            if let Some(cs) =
                                d.get("created_at").and_then(|v| v.as_str()).filter(|s| !s.is_empty())
                            {
                                let ft = parse_iso_fast_local(cs, st_mtime);
                                if ft.ymd_bytes().as_slice() < cutoff_bytes {
                                    continue;
                                }
                            }
                        }
                        let reply_txt =
                            d.get("content").and_then(|v| v.as_str()).unwrap_or("").trim();
                        if reply_txt.is_empty()
                            || reply_txt.starts_with("Task completed and findings reported")
                        {
                            continue;
                        }
                        let cleaned = clean_ai_reply_text(reply_txt);
                        if cleaned.is_empty() {
                            continue;
                        }
                        for (idx_p, (_, rx)) in compiled.iter().enumerate() {
                            let m_cnt = rx.find_iter(&cleaned).count() as i64;
                            if m_cnt > 0 {
                                local_hits[idx_p][0] += 1;
                                local_hits[idx_p][1] += m_cnt;
                            }
                        }
                    }
                }
                if let Ok(mut g) = merged_hits.lock() {
                    for (idx_p, (pat, _)) in compiled.iter().enumerate() {
                        if let Some(slot) = g.get_mut(pat) {
                            slot[0] += local_hits[idx_p][0];
                            slot[1] += local_hits[idx_p][1];
                        }
                    }
                }
            });
        }
    });
    let hits = merged_hits.into_inner().unwrap_or_default();

    if let Ok(mut g) = mem_cache().lock() {
        if g.custom_ai_scan.len() >= 8 && !g.custom_ai_lru.is_empty() {
            let old = g.custom_ai_lru.remove(0);
            g.custom_ai_scan.remove(&old);
        }
        g.custom_ai_lru.push(fp_sig.clone());
        g.custom_ai_scan.insert(fp_sig, hits.clone());
    }
    hits
}

fn build_ai_phrases(
    ai_stats_agg: &[i64; 5],
    ai_rules_agg: &HashMap<String, [i64; 2]>,
    custom_ai_pats: &[String],
    custom_hits: &HashMap<String, [i64; 2]>,
) -> Value {
    let ai_replies = ai_stats_agg[0];
    let ai_chars = ai_stats_agg[1];
    let ai_bold = ai_stats_agg[2];
    let ai_table = ai_stats_agg[3];
    let ai_code = ai_stats_agg[4];
    let safe_r = ai_replies.max(1) as f64;

    let mut rule_rows: Vec<(i64, i64, bool, Value)> = Vec::new();
    for rule in crate::constants::default_ai_phrase_rules() {
        let [rh, occ] = ai_rules_agg.get(rule.key).copied().unwrap_or([0, 0]);
        if rh > 0 {
            rule_rows.push((
                rh,
                occ,
                false,
                json!({
                    "key": rule.key,
                    "label": rule.label,
                    "pattern": rule.pattern,
                    "replyCount": rh,
                    "pct": if ai_replies > 0 { round_dp((rh as f64 / safe_r) * 100.0, 1) } else { 0.0 },
                    "occCount": occ,
                    "isCustom": false,
                }),
            ));
        }
    }

    for (ci, pat) in custom_ai_pats.iter().enumerate() {
        let [rh, occ] = custom_hits.get(pat).copied().unwrap_or([0, 0]);
        rule_rows.push((
            rh,
            occ,
            true,
            json!({
                "key": format!("custom_ai_{ci}"),
                "label": pat,
                "pattern": pat,
                "replyCount": rh,
                "pct": if ai_replies > 0 { round_dp((rh as f64 / safe_r) * 100.0, 1) } else { 0.0 },
                "occCount": occ,
                "isCustom": true,
            }),
        ));
    }

    rule_rows.sort_by(|a, b| {
        b.0.cmp(&a.0)
            .then_with(|| b.1.cmp(&a.1))
            .then_with(|| (if a.2 { 0 } else { 1 }).cmp(&(if b.2 { 0 } else { 1 })))
    });
    let rules_json: Vec<Value> = rule_rows.into_iter().take(24).map(|(_, _, _, v)| v).collect();
    let ap_hits = ai_rules_agg.get("ai_apology").map(|x| x[0]).unwrap_or(0);

    json!({
        "totalReplies": ai_replies,
        "avgChars": if ai_replies > 0 { (ai_chars as f64 / safe_r).round() as i64 } else { 0 },
        "boldPct": if ai_replies > 0 { round_dp((ai_bold as f64 / safe_r) * 100.0, 1) } else { 0.0 },
        "tablePct": if ai_replies > 0 { round_dp((ai_table as f64 / safe_r) * 100.0, 1) } else { 0.0 },
        "codePct": if ai_replies > 0 { round_dp((ai_code as f64 / safe_r) * 100.0, 1) } else { 0.0 },
        "apologyPct": if ai_replies > 0 { round_dp((ap_hits as f64 / safe_r) * 100.0, 1) } else { 0.0 },
        "rules": rules_json,
    })
}

fn read_str_vec(v: Option<&Value>) -> Vec<String> {
    v.and_then(|x| x.as_array())
        .map(|a| a.iter().filter_map(|i| i.as_str().map(String::from)).collect())
        .unwrap_or_default()
}

fn read_str_map(v: Option<&Value>) -> HashMap<String, String> {
    let mut m = HashMap::new();
    if let Some(Value::Object(obj)) = v {
        for (k, val) in obj {
            if let Some(s) = val.as_str() {
                m.insert(k.clone(), s.to_string());
            }
        }
    }
    m
}

pub fn collect_heatmap_data(data_dir: Option<&Path>, window_days: i64, with_live: bool) -> Value {
    let roots = default_app_data_roots();
    collect_heatmap_data_with_roots(&roots, data_dir, window_days, with_live)
}

pub fn collect_heatmap_data_with_roots(
    roots: &[PathBuf],
    data_dir: Option<&Path>,
    window_days: i64,
    with_live: bool,
) -> Value {
    let dd = get_data_dir(data_dir);
    let wdays = if window_days == 7 || window_days == 30 {
        window_days
    } else {
        0
    };
    let today_date = Local::now().date_naive();
    let cutoff_str = if wdays > 0 {
        (today_date - ChronoDuration::days(wdays - 1))
            .format("%Y-%m-%d")
            .to_string()
    } else {
        String::new()
    };

    let (uniq_stat, sum_size, max_mtime) = scan_transcripts(roots);
    let today_now_str = today_date.format("%Y-%m-%d").to_string();
    let ui_prefs = load_ui_prefs(Some(&dd));
    let custom_phrases = read_str_vec(ui_prefs.get("customPhrases"));
    let custom_ai_phrases = read_str_vec(ui_prefs.get("customAiPhrases"));
    let conv_tags_map = read_str_map(ui_prefs.get("convTags"));
    let proj_tags_map = read_str_map(ui_prefs.get("projectTags"));

    let mut pt_sig: Vec<(&String, &String)> = proj_tags_map.iter().collect();
    pt_sig.sort();
    let mut ct_sig: Vec<(&String, &String)> = conv_tags_map.iter().collect();
    ct_sig.sort();

    let prefs_mtime = fs::metadata(dd.join("prefs.json"))
        .map(|m| mtime_f64(&m))
        .unwrap_or(0.0);
    let meta_mtime_sum: f64 = roots
        .iter()
        .map(|r| {
            fs::metadata(r.join("annotations"))
                .map(|m| mtime_f64(&m))
                .unwrap_or(0.0)
                + fs::metadata(r.join("conversations"))
                    .map(|m| mtime_f64(&m))
                    .unwrap_or(0.0)
        })
        .sum();

    let tz_offset_min = Local::now().offset().local_minus_utc() / 60;
    let sig = format!(
        "{:?}|{:?}|{}|{}|{}|{}|{}|{}|{}|{}|{:?}|{:?}|{:?}|{:?}",
        dd,
        roots,
        today_now_str,
        tz_offset_min,
        wdays,
        uniq_stat.len(),
        sum_size,
        max_mtime,
        prefs_mtime,
        meta_mtime_sum,
        custom_phrases,
        custom_ai_phrases,
        pt_sig,
        ct_sig
    );

    if let Ok(g) = mem_cache().lock() {
        if let Some(cached_res) = g.results.get(&sig).cloned() {
            drop(g);
            if with_live {
                let mut out = cached_res;
                let live = collect_live_sessions_with_roots(
                    roots,
                    Some(&dd),
                    "recent",
                    "recent",
                    "desc",
                    true,
                    "",
                    "",
                    true,
                    16,
                    None,
                );
                if let Some(o) = out.as_object_mut() {
                    o.insert("liveSessions".into(), live);
                }
                return out;
            }
            return cached_res;
        }
    }

    let prof = std::env::var_os("TH_PROFILE").is_some();
    let t0 = Instant::now();
    // Run metadata (SQLite + parallel annotations), disk cache load, manifest hydrate,
    // and live runtime RPC pre-warm concurrently to collapse cold-start waterfall!
    let (meta, mut disk_cache_arc) = std::thread::scope(|s| {
        let meta_h = s.spawn(|| load_conv_meta_with_roots(roots));
        let live_h = if with_live {
            Some(s.spawn(|| {
                let _ = fetch_live_runtime_index_with_roots(roots, 8, &[]);
            }))
        } else {
            None
        };
        hydrate_manifest_cache(&dd);
        let cache_arc: Arc<DiskCacheMap> = {
            let hit = mem_cache()
                .lock()
                .ok()
                .and_then(|g| g.disk_by_dir.get(&dd).cloned());
            match hit {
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
        let meta = meta_h.join().unwrap_or_default();
        if let Some(lh) = live_h {
            let _ = lh.join();
        }
        (meta, cache_arc)
    });
    let t_meta = t0.elapsed();
    let t_cache = t_meta;

    // Phase 1: Check cache hits & parallel-parse all missing/stale transcripts across CPU cores!
    let mut parsed_entries: Vec<Option<Arc<ParsedTranscript>>> = vec![None; uniq_stat.len()];
    let mut misses: Vec<(usize, String, &Path, u64)> = Vec::new();
    for (idx, (_, fp, st_mtime, st_size)) in uniq_stat.iter().enumerate() {
        let fp_key = fp.to_string_lossy();
        if let Some(hit) = disk_cache_arc.get(fp_key.as_ref()) {
            if hit.matches_stat(*st_mtime, *st_size)
                && hit.language_growth.is_some()
                && (!hit.daily_models.is_empty() || hit.daily.is_empty())
                && (!hit.daily_hourly.is_empty() || hit.daily.is_empty())
            {
                parsed_entries[idx] = Some(Arc::clone(hit));
                continue;
            }
        }
        misses.push((idx, fp_key.into_owned(), fp.as_path(), *st_size));
    }

    let mut cache_dirty = false;
    if !misses.is_empty() {
        // LPT scheduling: parse largest transcripts first so no single giant file trails at the end
        misses.sort_by(|a, b| b.3.cmp(&a.3));
        let fresh_results: Vec<(usize, String, Arc<ParsedTranscript>)> = if misses.len() == 1 {
            let (idx, key, fp, _) = misses.pop().unwrap();
            if let Some(p) = parse_transcript_typed(fp, "") {
                vec![(idx, key, Arc::new(p))]
            } else {
                Vec::new()
            }
        } else {
            let n_threads = std::thread::available_parallelism()
                .map(|n| n.get())
                .unwrap_or(8)
                .min(misses.len());
            let next_i = AtomicUsize::new(0);
            let out_mu: Mutex<Vec<(usize, String, Arc<ParsedTranscript>)>> =
                Mutex::new(Vec::with_capacity(misses.len()));
            std::thread::scope(|s| {
                for _ in 0..n_threads {
                    s.spawn(|| {
                        let mut local = Vec::new();
                        loop {
                            let j = next_i.fetch_add(1, Ordering::Relaxed);
                            if j >= misses.len() {
                                break;
                            }
                            let (idx, ref key, fp, _) = misses[j];
                            if let Some(p) = parse_transcript_typed(fp, "") {
                                local.push((idx, key.clone(), Arc::new(p)));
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

        if !fresh_results.is_empty() {
            let mut next_cache: DiskCacheMap = (*disk_cache_arc).clone();
            for (idx, key, arc_p) in fresh_results {
                parsed_entries[idx] = Some(Arc::clone(&arc_p));
                next_cache.insert(key, arc_p);
            }
            disk_cache_arc = Arc::new(next_cache);
            cache_dirty = true;
        }
    }

    // Phase 1b: If window cutoff is active, parallel-reparse straddling transcripts
    if !cutoff_str.is_empty() {
        let mut straddlers: Vec<(usize, &Path, u64)> = Vec::new();
        for (idx, (_, fp, _, st_size)) in uniq_stat.iter().enumerate() {
            if let Some(ref p) = parsed_entries[idx] {
                if p.daily.is_empty() {
                    continue;
                }
                if p.last_day.is_empty() || p.last_day.as_str() < cutoff_str.as_str() {
                    parsed_entries[idx] = None;
                    continue;
                }
                if p.first_day.as_str() < cutoff_str.as_str() {
                    straddlers.push((idx, fp.as_path(), *st_size));
                }
            }
        }
        if !straddlers.is_empty() {
            straddlers.sort_by(|a, b| b.2.cmp(&a.2));
            let n_threads = std::thread::available_parallelism()
                .map(|n| n.get())
                .unwrap_or(8)
                .min(straddlers.len());
            let next_i = AtomicUsize::new(0);
            let out_mu: Mutex<Vec<(usize, Option<Arc<ParsedTranscript>>)>> =
                Mutex::new(Vec::with_capacity(straddlers.len()));
            std::thread::scope(|s| {
                for _ in 0..n_threads {
                    s.spawn(|| {
                        let mut local = Vec::new();
                        loop {
                            let j = next_i.fetch_add(1, Ordering::Relaxed);
                            if j >= straddlers.len() {
                                break;
                            }
                            let (idx, fp, _) = straddlers[j];
                            let p2 = parse_transcript_typed(fp, &cutoff_str)
                                .filter(|p| !p.daily.is_empty())
                                .map(Arc::new);
                            local.push((idx, p2));
                        }
                        if let Ok(mut g) = out_mu.lock() {
                            g.extend(local);
                        }
                    });
                }
            });
            for (idx, p2) in out_mu.into_inner().unwrap_or_default() {
                parsed_entries[idx] = p2;
            }
        }
    }

    struct DayAgg {
        calls: i64,
        input: i64,
        cache: i64,
        output: i64,
        fresh: i64,
        total: i64,
        hourly: [[i64; 4]; 24],
        conv_ids: AHashSet<String>,
        top_convs: Vec<Value>,
    }
    let mut daily_agg: BTreeMap<String, DayAgg> = BTreeMap::new();
    let mut daily_ops_agg: AHashMap<String, [i64; 2]> = AHashMap::new();
    let mut daily_ext_ops_agg: AHashMap<String, [i64; 2]> = AHashMap::new();
    let mut has_exact_ext_ops = false;
    let mut total_cache_creation = 0i64;
    let mut hourly_calls = [0i64; 24];
    let mut hourly_fresh = [0i64; 24];
    let mut hourly_input = [0i64; 24];
    let mut hourly_output = [0i64; 24];
    let mut hourly_total = [0i64; 24];
    let mut punchcard_agg = [[0i64; 24]; 7];
    let mut weekly_models_agg: BTreeMap<String, HashMap<String, i64>> = BTreeMap::new();
    let mut daily_models_agg: BTreeMap<String, HashMap<String, i64>> = BTreeMap::new();
    let mut models_agg: AHashMap<String, ModelAggRow> = AHashMap::new();
    let mut tools_agg: AHashMap<String, i64> = AHashMap::new();
    let mut mcp_servers_agg: AHashMap<String, i64> = AHashMap::new();
    let mut mcp_tools_agg: AHashMap<String, i64> = AHashMap::new();
    let mut cmd_bins_agg: AHashMap<String, i64> = AHashMap::new();
    // [reads, writes, ext, bn, folder_ctx, sample_p]
    let mut file_rw_agg: AHashMap<String, (i64, i64, String, String, String, String)> = AHashMap::new();
    let mut ext_agg: AHashMap<String, i64> = AHashMap::new();
    let mut growth = HashMap::<&str, [i64; 3]>::new();
    let mut unique_files_agg: AHashSet<String> = AHashSet::new();
    let mut project_ledger_acc: HashMap<String, ProjectLedgerAcc> = HashMap::new();
    let mut workspaces_agg: AHashMap<String, (i64, i64, i64, i64)> = AHashMap::new();
    let mut conv_rows: Vec<Value> = Vec::new();
    let mut conv_detail_raw: HashMap<String, Value> = HashMap::new();
    let mut conv_peak_ctxs: Vec<i64> = Vec::new();
    let mut error_cats_agg: HashMap<String, i64> = HashMap::from([
        ("api_net".to_string(), 0),
        ("edit_match".to_string(), 0),
        ("file_missing".to_string(), 0),
        ("state_arg".to_string(), 0),
    ]);
    let mut parent_children_agg: AHashMap<String, i64> = AHashMap::new();
    let mut sub_rollup: AHashMap<String, SubRollup> = AHashMap::new();

    struct MainEntry {
        cid: String,
        lifecycle: &'static str,
        parsed: Arc<ParsedTranscript>,
        conv_title: String,
        ws_name: String,
        conv_in: i64,
        conv_ca: i64,
        conv_out: i64,
        conv_fresh: i64,
        conv_wo_usd: f64,
        conv_act_usd: f64,
        cm_fresh: HashMap<String, i64>,
        cm_calls: HashMap<String, i64>,
        cm_names: HashMap<String, String>,
    }
    let mut main_entries: Vec<MainEntry> = Vec::new();
    let mut ws_stats: AHashMap<String, [i64; 2]> = AHashMap::new();
    let mut prompt_events_all: Vec<(String, f64, i64)> = Vec::new();
    let mut run_durations_agg: Vec<f64> = Vec::new();
    let mut pe_short_agg = (0i64, 0.0f64, 0i64);
    let mut pe_det_agg = (0i64, 0.0f64, 0i64);
    let mut ai_stats_agg = [0i64; 5];
    let mut ai_rules_agg: HashMap<String, [i64; 2]> = HashMap::new();
    let mut ai_scan_entries: Vec<(PathBuf, f64, u64)> = Vec::new();
    let mut multi_tool_steps_agg = 0i64;
    let mut max_parallel_tools_agg = 0i64;

    let mut total_thinking_calls = 0i64;
    let mut total_thinking_chars = 0i64;
    let mut total_user_prompts = 0i64;
    let mut total_user_chars = 0i64;
    let mut total_error_events = 0i64;
    let mut total_checkpoints = 0i64;
    let mut longest_flow_sec = 0i64;
    let mut total_flow_sec = 0i64;
    let mut human_flow_sec_max = 0i64;
    let mut max_single_out = 0i64;
    let mut max_single_in = 0i64;
    let mut max_conv_calls = 0i64;
    let mut max_conv_tools = 0i64;
    let mut max_conv_files = 0i64;
    let mut weekend_calls = 0i64;
    let mut total_media_events = 0i64;
    let mut main_conv_count = 0i64;
    let mut sub_conv_count = 0i64;
    let mut active_conv_count = 0i64;
    let mut archived_conv_count = 0i64;
    let mut deleted_conv_count = 0i64;
    let mut champions: HashMap<&'static str, (f64, String, String)> = HashMap::new();

    let mut bump_champ = |key: &'static str, val: f64, cid_v: &str, title_v: &str| {
        let cur = champions.get(key).map(|x| x.0).unwrap_or(-1.0);
        if val > cur {
            champions.insert(key, (val, cid_v.to_string(), title_v.to_string()));
        }
    };

    // Merge on-disk brain transcripts + cached-only hard-deleted transcripts preserved in disk_cache_arc
    let mut on_disk_cids: HashSet<String> = HashSet::with_capacity(uniq_stat.len());
    let mut agg_items: Vec<(String, Option<(PathBuf, f64, u64)>, Arc<ParsedTranscript>, bool)> =
        Vec::with_capacity(uniq_stat.len() + 16);
    for (idx, (cid, fp, st_mtime, st_size)) in uniq_stat.iter().enumerate() {
        on_disk_cids.insert(cid.clone());
        if let Some(parsed_arc) = parsed_entries[idx].take() {
            agg_items.push((cid.clone(), Some((fp.clone(), *st_mtime, *st_size)), parsed_arc, true));
        }
    }
    for (cache_key, parsed_arc) in disk_cache_arc.iter() {
        let Some(cid) = extract_cached_cid_for_roots(cache_key, roots) else {
            continue;
        };
        if on_disk_cids.contains(&cid) || parsed_arc.daily.is_empty() {
            continue;
        }
        if !cutoff_str.is_empty()
            && (parsed_arc.last_day.is_empty()
                || parsed_arc.last_day.as_str() < cutoff_str.as_str()
                || parsed_arc.first_day.as_str() < cutoff_str.as_str())
        {
            continue;
        }
        on_disk_cids.insert(cid.clone());
        agg_items.push((cid, None, Arc::clone(parsed_arc), false));
    }

    for (cid, file_stat_opt, parsed_arc, on_disk) in agg_items {
        let parsed = parsed_arc.as_ref();
        if parsed.daily.is_empty() {
            continue;
        }

        let is_child = meta.children.contains(&cid);
        let lifecycle = classify_conv_lifecycle(&cid, on_disk, &meta);
        if is_child {
            sub_conv_count += 1;
            if let Some(p_cid) = meta.parent_map.get(&cid) {
                *parent_children_agg.entry(p_cid.clone()).or_insert(0) += 1;
            }
        } else {
            main_conv_count += 1;
            match lifecycle {
                "archived" => archived_conv_count += 1,
                "deleted" => deleted_conv_count += 1,
                _ => active_conv_count += 1,
            }
        }

        let conv_title = resolve_conv_title(&cid, &parsed.first_prompt, is_child, &meta.titles);
        let ws_name = meta.workspaces.get(&cid).cloned().unwrap_or_default();

        total_thinking_calls += parsed.thinking_calls;
        total_thinking_chars += parsed.thinking_chars;
        total_user_prompts += parsed.user_prompts;
        total_user_chars += parsed.user_chars;
        total_error_events += parsed.error_events;
        total_checkpoints += parsed.checkpoints;

        let c_flow_s = parsed.longest_flow_sec;
        let c_calls_n = parsed.conv_calls;
        let c_tools_n: i64 = parsed.tools.values().copied().sum();
        let c_files_n = parsed.unique_files.len() as i64;
        let c_sin_n = parsed.max_single_in;
        let c_ctx_n = parsed.max_ctx;
        let c_auto_max = parsed
            .run_durations
            .iter()
            .copied()
            .fold(0.0f64, f64::max);
        let c_par_max = parsed.max_parallel_tools;

        longest_flow_sec = longest_flow_sec.max(c_flow_s);
        total_flow_sec += parsed.total_flow_sec;
        human_flow_sec_max = human_flow_sec_max.max(parsed.human_flow_sec);
        total_cache_creation += parsed.cache_creation_tokens;
        max_single_out = max_single_out.max(parsed.max_single_out);
        max_single_in = max_single_in.max(c_sin_n);
        max_conv_calls = max_conv_calls.max(c_calls_n);
        max_conv_tools = max_conv_tools.max(c_tools_n);
        max_conv_files = max_conv_files.max(c_files_n);
        weekend_calls += parsed.weekend_calls;
        total_media_events += parsed.media_events;

        let p_cid_ref = if is_child {
            let root = find_root_parent(&cid, &meta.parent_map, &meta.children);
            if root.is_empty() {
                cid.clone()
            } else {
                root
            }
        } else {
            cid.clone()
        };
        let p_title_ref = meta
            .titles
            .get(&p_cid_ref)
            .filter(|s| !s.is_empty())
            .cloned()
            .unwrap_or_else(|| conv_title.clone());
        bump_champ("flow_longest", c_flow_s as f64, &p_cid_ref, &p_title_ref);
        bump_champ("cv_marathon", c_calls_n as f64, &p_cid_ref, &p_title_ref);
        bump_champ("tl_conv_peak", c_tools_n as f64, &p_cid_ref, &p_title_ref);
        bump_champ("eng_conv_files", c_files_n as f64, &p_cid_ref, &p_title_ref);
        bump_champ("tp_big_input", c_sin_n as f64, &p_cid_ref, &p_title_ref);
        bump_champ("fun_million_ctx", c_ctx_n as f64, &p_cid_ref, &p_title_ref);
        if !is_child {
            bump_champ("fun_autonomy", c_auto_max, &cid, &conv_title);
            bump_champ("fun_parallel", c_par_max as f64, &cid, &conv_title);
        }

        *error_cats_agg.get_mut("api_net").unwrap() += parsed.error_cats.api_net;
        *error_cats_agg.get_mut("edit_match").unwrap() += parsed.error_cats.edit_match;
        *error_cats_agg.get_mut("file_missing").unwrap() += parsed.error_cats.file_missing;
        *error_cats_agg.get_mut("state_arg").unwrap() += parsed.error_cats.state_arg;

        for (dk, op_v) in &parsed.daily_ops {
            let row = daily_ops_agg.entry(dk.clone()).or_insert([0, 0]);
            row[0] += op_v[0];
            row[1] += op_v[1];
        }
        if !parsed.daily_ext_ops.is_empty() {
            has_exact_ext_ops = true;
            for (dk, eo_v) in &parsed.daily_ext_ops {
                let row = daily_ext_ops_agg.entry(dk.clone()).or_insert([0, 0]);
                row[0] += eo_v[0];
                row[1] += eo_v[1];
            }
        }
        for (tn, &tc) in &parsed.tools {
            *tools_agg.entry(tn.clone()).or_insert(0) += tc;
        }
        for (srv, &sc) in &parsed.mcp_servers {
            *mcp_servers_agg.entry(srv.clone()).or_insert(0) += sc;
        }
        for (mt, &mc) in &parsed.mcp_tools {
            *mcp_tools_agg.entry(mt.clone()).or_insert(0) += mc;
        }
        if let Some((fp, st_mtime, st_size)) = file_stat_opt {
            ai_scan_entries.push((fp, st_mtime, st_size));
        }
        for idx_a in 0..5 {
            ai_stats_agg[idx_a] += parsed.ai_stats[idx_a];
        }
        for (ark, av) in &parsed.ai_rules {
            let row_a = ai_rules_agg.entry(ark.clone()).or_insert([0, 0]);
            row_a[0] += av[0];
            row_a[1] += av[1];
        }
        for (cbin, &cc) in &parsed.cmd_bins {
            *cmd_bins_agg.entry(cbin.clone()).or_insert(0) += cc;
        }
        for (ext_k, &ext_cnt) in &parsed.file_exts {
            *ext_agg.entry(ext_k.clone()).or_insert(0) += ext_cnt;
        }

        if let Some(feed) = &parsed.language_growth {
            for (ext, counters) in feed {
                if let Some((name, _)) = ext_lang(ext) {
                    let g = growth.entry(name).or_default();
                    for i in 0..3 { g[i] += counters[i]; }
                }
            }
        }
        for (fpath_k, frw) in &parsed.file_rw {
            // Old cache-only conversations can have writes but no per-step usage.
            if parsed.language_growth.is_none() && frw.writes > 0 {
                if let Some((name, _)) = ext_lang(&frw.ext) {
                    let g = growth.entry(name).or_default();
                    g[1] += frw.writes;
                    g[2] += frw.writes;
                }
            }
            let sp_v = if frw.sample_path.is_empty() {
                fpath_k.as_str()
            } else {
                frw.sample_path.as_str()
            };
            if let Some(e) = file_rw_agg.get_mut(fpath_k.as_str()) {
                e.0 += frw.reads;
                e.1 += frw.writes;
                if e.2.is_empty() && !frw.ext.is_empty() {
                    e.2 = frw.ext.clone();
                }
            } else {
                file_rw_agg.insert(
                    fpath_k.clone(),
                    (
                        frw.reads,
                        frw.writes,
                        frw.ext.clone(),
                        frw.basename.clone(),
                        frw.folder_ctx.clone(),
                        sp_v.to_string(),
                    ),
                );
            }
        }

        for h in &parsed.unique_files {
            if !unique_files_agg.contains(h.as_str()) {
                unique_files_agg.insert(h.clone());
            }
        }

        for h in 0..24 {
            hourly_calls[h] += parsed.hourly[h];
            hourly_fresh[h] += parsed.hourly_fresh[h];
        }

        for item in &parsed.punchcard {
            let w0 = item[0] as usize;
            let h0 = item[1] as usize;
            if w0 < 7 && h0 < 24 {
                punchcard_agg[w0][h0] += item[2];
            }
        }

        for (wk_k, wm_dict) in &parsed.weekly_models {
            let wk_agg = weekly_models_agg.entry(wk_k.clone()).or_default();
            for (mid, &fr) in wm_dict {
                let (canon_id, _, _) = canonical_model(mid);
                *wk_agg.entry(canon_id).or_insert(0) += fr;
            }
        }

        if !parsed.daily_models.is_empty() {
            for (dk, dm_dict) in &parsed.daily_models {
                let d_agg = daily_models_agg.entry(dk.clone()).or_default();
                for (mid, &fr) in dm_dict {
                    if fr > 0 {
                        let (canon_id, _, _) = canonical_model(mid);
                        *d_agg.entry(canon_id).or_insert(0) += fr;
                    }
                }
            }
        } else if !parsed.daily.is_empty() && !parsed.models.is_empty() {
            // Lossless fallback for deleted transcripts preserved only in v1 binary cache
            let mut m_shares: Vec<(String, i64)> = parsed
                .models
                .iter()
                .map(|(mid, arr)| (canonical_model(mid).0, arr[1] + arr[3]))
                .filter(|(_, fr)| *fr > 0)
                .collect();
            let tot_m: i64 = m_shares.iter().map(|(_, fr)| *fr).sum();
            if tot_m > 0 {
                m_shares.sort_by(|a, b| b.1.cmp(&a.1));
                for (dk, d_arr) in &parsed.daily {
                    let day_fr = d_arr[1] + d_arr[3];
                    if day_fr <= 0 {
                        continue;
                    }
                    let d_agg = daily_models_agg.entry(dk.clone()).or_default();
                    let mut rem = day_fr;
                    for (idx, (cid_m, m_fr)) in m_shares.iter().enumerate() {
                        let part = if idx + 1 == m_shares.len() {
                            rem
                        } else {
                            ((day_fr as f64) * (*m_fr as f64 / tot_m as f64)).round() as i64
                        };
                        if part > 0 {
                            *d_agg.entry(cid_m.clone()).or_insert(0) += part;
                            rem -= part;
                        }
                    }
                }
            }
        }

        let (
            conv_in,
            conv_ca,
            conv_out,
            conv_fresh,
            conv_wo_usd,
            conv_act_usd,
            cm_fresh,
            cm_calls,
            cm_names,
        ) = accumulate_conv_models(&parsed.models, Some(&mut models_agg));
        if c_ctx_n > 0 {
            conv_peak_ctxs.push(c_ctx_n);
        }

        if is_child {
            let root_cid = find_root_parent(&cid, &meta.parent_map, &meta.children);
            if !root_cid.is_empty() && conv_fresh > 0 {
                let sr = sub_rollup.entry(root_cid).or_default();
                sr.count += 1;
                sr.calls += c_calls_n;
                sr.errors += parsed.error_events;
                sr.in_t += conv_in;
                sr.ca_t += conv_ca;
                sr.out_t += conv_out;
                sr.fresh += conv_fresh;
                sr.wo_usd += conv_wo_usd;
                sr.act_usd += conv_act_usd;
                for (km, vfr) in cm_fresh {
                    *sr.cm_fresh.entry(km).or_insert(0) += vfr;
                }
                for (km, vc) in cm_calls {
                    *sr.cm_calls.entry(km).or_insert(0) += vc;
                }
                for (km, nm) in cm_names {
                    sr.cm_names.insert(km, nm);
                }
                for (ke, &ve) in &parsed.file_exts {
                    *sr.exts.entry(ke.clone()).or_insert(0) += ve;
                }
                for (fk, frw) in &parsed.file_rw {
                    sr.file_rw.entry(fk.clone()).or_insert_with(|| frw.clone());
                    if frw.writes > 0 && !frw.ext.is_empty() {
                        *sr.write_exts.entry(frw.ext.to_ascii_lowercase()).or_insert(0) += frw.writes;
                    }
                }
                for (kmc, &vmc) in &parsed.mcp_servers {
                    *sr.mcps.entry(kmc.clone()).or_insert(0) += vmc;
                }
                for (kcb, &vcb) in &parsed.cmd_bins {
                    *sr.cmds.entry(kcb.clone()).or_insert(0) += vcb;
                }
                for (ktl, &vtl) in &parsed.tools {
                    *sr.tools.entry(ktl.clone()).or_insert(0) += vtl;
                }
            }
        } else {
            for (head, mr, tc) in &parsed.prompt_events {
                prompt_events_all.push((head.clone(), *mr, *tc));
            }
            let wsl = ws_name.to_lowercase();
            if !ws_name.is_empty()
                && !container_skip_dirs().contains(wsl.as_str())
                && !generic_dirs().contains(wsl.as_str())
            {
                let p_cnts = project_op_counts_typed(&parsed.file_rw);
                let ws_ops = *p_cnts.get(&ws_name).unwrap_or(&0);
                let dom_o = p_cnts.values().copied().max().unwrap_or(0);
                let st_ws = ws_stats.entry(ws_name.clone()).or_insert([0, 0]);
                st_ws[0] += 1;
                if ws_ops == 0 || dom_o > ws_ops * 3 {
                    st_ws[1] += 1;
                }
            }
            for (day_k, arr) in &parsed.daily {
                let c = arr[0];
                let inp = arr[1];
                let ca = arr[2];
                let out = arr[3];
                let day = daily_agg.entry(day_k.clone()).or_insert_with(|| DayAgg {
                    calls: 0,
                    input: 0,
                    cache: 0,
                    output: 0,
                    fresh: 0,
                    total: 0,
                    hourly: [[0i64; 4]; 24],
                    conv_ids: AHashSet::new(),
                    top_convs: Vec::new(),
                });
                day.calls += c;
                day.input += inp;
                day.cache += ca;
                day.output += out;
                day.fresh += inp + out;
                day.total += inp + ca + out;
                day.conv_ids.insert(cid.clone());
                day.top_convs.push(json!({
                    "id": cid,
                    "title": conv_title,
                    "calls": c,
                    "fresh": inp + out,
                    "output": out,
                }));
            }
            for (day_k, hrs) in &parsed.daily_hourly {
                if let Some(day) = daily_agg.get_mut(day_k) {
                    for h in 0..24 {
                        day.hourly[h][0] += hrs[h][0];
                        day.hourly[h][1] += hrs[h][1];
                        day.hourly[h][2] += hrs[h][2];
                        day.hourly[h][3] += hrs[h][3];
                    }
                }
            }
            main_entries.push(MainEntry {
                cid: cid.clone(),
                lifecycle,
                parsed: parsed_arc,
                conv_title,
                ws_name,
                conv_in,
                conv_ca,
                conv_out,
                conv_fresh,
                conv_wo_usd,
                conv_act_usd,
                cm_fresh,
                cm_calls,
                cm_names,
            });
            continue;
        }

        for (day_k, arr) in &parsed.daily {
            let c = arr[0];
            let inp = arr[1];
            let ca = arr[2];
            let out = arr[3];
            let day = daily_agg.entry(day_k.clone()).or_insert_with(|| DayAgg {
                calls: 0,
                input: 0,
                cache: 0,
                output: 0,
                fresh: 0,
                total: 0,
                hourly: [[0i64; 4]; 24],
                conv_ids: AHashSet::new(),
                top_convs: Vec::new(),
            });
            day.calls += c;
            day.input += inp;
            day.cache += ca;
            day.output += out;
            day.fresh += inp + out;
            day.total += inp + ca + out;
        }
        for (day_k, hrs) in &parsed.daily_hourly {
            if let Some(day) = daily_agg.get_mut(day_k) {
                for h in 0..24 {
                    day.hourly[h][0] += hrs[h][0];
                    day.hourly[h][1] += hrs[h][1];
                    day.hourly[h][2] += hrs[h][2];
                    day.hourly[h][3] += hrs[h][3];
                }
            }
        }
    }

    let umbrella_dirs: HashSet<String> = ws_stats
        .into_iter()
        .filter(|(_, [tot, ext])| *tot >= 8 && (*ext as f64 / (*tot).max(1) as f64) >= 0.4)
        .map(|(w, _)| w)
        .collect();

    let t_before_main = t0.elapsed();
    let mut new_details_for_cache: HashMap<String, Value> = HashMap::new();

    // First accumulate cheap scalar stats and collect work items for parallel domain+detail classification
    struct MainWork {
        idx: usize,
        cid: String,
        lifecycle: &'static str,
        parsed: Arc<ParsedTranscript>,
        conv_title: String,
        ws_name: String,
        m_in: i64,
        m_ca: i64,
        m_out: i64,
        m_fresh: i64,
        m_wo_usd: f64,
        m_act_usd: f64,
        extra_calls: i64,
        sub_cnt: i64,
        sub_fr: i64,
        cm_fresh: HashMap<String, i64>,
        cm_calls: HashMap<String, i64>,
        cm_names: HashMap<String, String>,
    }
    let mut work_items: Vec<MainWork> = Vec::with_capacity(main_entries.len());
    for mut me in main_entries {
        run_durations_agg.extend_from_slice(&me.parsed.run_durations);
        pe_short_agg.0 += me.parsed.prompt_eff.short.0;
        pe_short_agg.1 += me.parsed.prompt_eff.short.1;
        pe_short_agg.2 += me.parsed.prompt_eff.short.2;
        pe_det_agg.0 += me.parsed.prompt_eff.detailed.0;
        pe_det_agg.1 += me.parsed.prompt_eff.detailed.1;
        pe_det_agg.2 += me.parsed.prompt_eff.detailed.2;
        multi_tool_steps_agg += me.parsed.multi_tool_steps;
        max_parallel_tools_agg = max_parallel_tools_agg.max(me.parsed.max_parallel_tools);

        let sr = sub_rollup.get(&me.cid);
        let m_in = me.conv_in + sr.map(|s| s.in_t).unwrap_or(0);
        let m_ca = me.conv_ca + sr.map(|s| s.ca_t).unwrap_or(0);
        let m_out = me.conv_out + sr.map(|s| s.out_t).unwrap_or(0);
        let m_fresh = me.conv_fresh + sr.map(|s| s.fresh).unwrap_or(0);
        let m_wo_usd = me.conv_wo_usd + sr.map(|s| s.wo_usd).unwrap_or(0.0);
        let m_act_usd = me.conv_act_usd + sr.map(|s| s.act_usd).unwrap_or(0.0);
        let extra_calls = sr.map(|s| s.calls).unwrap_or(0);
        let sub_cnt = sr.map(|s| s.count).unwrap_or(0);
        let sub_fr = sr.map(|s| s.fresh).unwrap_or(0);
        if let Some(s) = sr {
            for (km, &vfr) in &s.cm_fresh {
                *me.cm_fresh.entry(km.clone()).or_insert(0) += vfr;
            }
            for (km, &vc) in &s.cm_calls {
                *me.cm_calls.entry(km.clone()).or_insert(0) += vc;
            }
            for (km, nm) in &s.cm_names {
                me.cm_names.insert(km.clone(), nm.clone());
            }
        }

        if m_fresh > 0 {
            let idx = work_items.len();
            work_items.push(MainWork {
                idx,
                cid: me.cid,
                lifecycle: me.lifecycle,
                parsed: me.parsed,
                conv_title: me.conv_title,
                ws_name: me.ws_name,
                m_in,
                m_ca,
                m_out,
                m_fresh,
                m_wo_usd,
                m_act_usd,
                extra_calls,
                sub_cnt,
                sub_fr,
                cm_fresh: me.cm_fresh,
                cm_calls: me.cm_calls,
                cm_names: me.cm_names,
            });
        }
    }

    struct MainOut {
        idx: usize,
        cid: String,
        ws_key: String,
        c_calls: i64,
        m_in: i64,
        m_ca: i64,
        m_fresh: i64,
        m_out: i64,
        m_writes: i64,
        m_act_usd: f64,
        top_model: String,
        cache_eligible: bool,
        conv_row: Value,
        conv_det: Value,
    }

    let process_one = |w: &MainWork| -> MainOut {
        let ws_key = resolve_conv_workspace_typed(&w.ws_name, &w.parsed.file_rw, Some(&umbrella_dirs));
        let sr = sub_rollup.get(&w.cid);
        let c_calls = w.parsed.conv_calls + w.extra_calls;
        let manual_tag = conv_tags_map.get(&w.cid).map(|s| s.as_str()).unwrap_or("");
        let dom_meta =
            classify_conv_domain_from_parsed(&w.conv_title, &w.parsed, sr, manual_tag);
        let (conv_row, conv_det) = build_conv_detail_payload(
            &w.cid,
            &w.parsed,
            &w.conv_title,
            &ws_key,
            w.lifecycle,
            *parent_children_agg.get(&w.cid).unwrap_or(&0),
            w.m_in,
            w.m_ca,
            w.m_out,
            w.m_fresh,
            w.m_wo_usd,
            w.m_act_usd,
            &w.cm_fresh,
            &w.cm_calls,
            &w.cm_names,
            w.extra_calls,
            w.sub_cnt,
            w.sub_fr,
            &dom_meta,
        );
        let cache_eligible = cutoff_str.is_empty() || w.parsed.first_day.as_str() >= cutoff_str.as_str();
        let m_writes: i64 = w.parsed.tools.iter().filter(|(k, _)| is_write_tool(k)).map(|(_, v)| *v).sum();
        let top_model = w.cm_fresh.iter().max_by(|a, b| a.1.cmp(b.1)).map(|(k, _)| k.clone()).unwrap_or_default();
        MainOut {
            idx: w.idx,
            cid: w.cid.clone(),
            ws_key,
            c_calls,
            m_in: w.m_in,
            m_ca: w.m_ca,
            m_fresh: w.m_fresh,
            m_out: w.m_out,
            m_writes,
            m_act_usd: w.m_act_usd,
            top_model,
            cache_eligible,
            conv_row,
            conv_det,
        }
    };

    let mut main_outs: Vec<MainOut> = if work_items.len() >= 16 {
        let n_threads = std::thread::available_parallelism()
            .map(|n| n.get())
            .unwrap_or(8)
            .min(work_items.len());
        let next_w = AtomicUsize::new(0);
        let out_mu: Mutex<Vec<MainOut>> = Mutex::new(Vec::with_capacity(work_items.len()));
        std::thread::scope(|s| {
            for _ in 0..n_threads {
                s.spawn(|| {
                    let mut local = Vec::new();
                    loop {
                        let i = next_w.fetch_add(1, Ordering::Relaxed);
                        if i >= work_items.len() {
                            break;
                        }
                        local.push(process_one(&work_items[i]));
                    }
                    if !local.is_empty() {
                        if let Ok(mut g) = out_mu.lock() {
                            g.extend(local);
                        }
                    }
                });
            }
        });
        let mut v = out_mu.into_inner().unwrap_or_default();
        v.sort_by_key(|o| o.idx);
        v
    } else {
        work_items.iter().map(process_one).collect()
    };

    for mo in main_outs.drain(..) {
        conv_rows.push(mo.conv_row);
        if mo.cache_eligible {
            new_details_for_cache.insert(mo.cid.clone(), mo.conv_det.clone());
        }
        conv_detail_raw.insert(mo.cid, mo.conv_det);
        let wrow = workspaces_agg.entry(mo.ws_key.clone()).or_insert((0, 0, 0, 0));
        wrow.0 += 1;
        wrow.1 += mo.c_calls;
        wrow.2 += mo.m_fresh;
        wrow.3 += mo.m_out;
        let pl = project_ledger_acc.entry(mo.ws_key).or_default();
        pl.convs += 1;
        pl.calls += mo.c_calls;
        pl.fresh += mo.m_fresh;
        pl.input += mo.m_in;
        pl.cache += mo.m_ca;
        pl.output += mo.m_out;
        pl.writes += mo.m_writes;
        pl.est_usd += mo.m_act_usd;
        if !mo.top_model.is_empty() {
            *pl.model_fresh.entry(mo.top_model).or_insert(0) += mo.m_fresh;
        }
    }

    let t_after_main = t0.elapsed();
    flush_manifest_cache(&dd);
    if let Ok(mut g) = mem_cache().lock() {
        if cache_dirty {
            g.disk_by_dir.insert(dd.clone(), Arc::clone(&disk_cache_arc));
        }
        let dm = g.all_details.entry(dd.clone()).or_default();
        for (k, v) in new_details_for_cache {
            dm.insert(k, v);
        }
    }
    if cache_dirty {
        #[cfg(test)]
        save_disk_cache(Some(&dd), &disk_cache_arc);
        #[cfg(not(test))]
        {
            let dd_bg = dd.clone();
            let cache_bg = Arc::clone(&disk_cache_arc);
            let _ = std::thread::Builder::new()
                .name("th-cache-save".to_string())
                .spawn(move || save_disk_cache(Some(&dd_bg), &cache_bg));
        }
    }
    if prof {
        eprintln!(
            "TH_PROFILE meta={:.1}ms disk_cache={:.1}ms loop1+parse={:.1}ms main_dom={:.1}ms save_tot={:.1}ms",
            t_meta.as_secs_f64() * 1000.0,
            (t_cache - t_meta).as_secs_f64() * 1000.0,
            (t_before_main - t_cache).as_secs_f64() * 1000.0,
            (t_after_main - t_before_main).as_secs_f64() * 1000.0,
            t0.elapsed().as_secs_f64() * 1000.0,
        );
    }

    let mut days_out: Map<String, Value> = Map::new();
    let mut total_calls = 0i64;
    let mut total_input = 0i64;
    let mut total_cache = 0i64;
    let mut total_output = 0i64;
    let mut total_fresh = 0i64;
    let mut total_all = 0i64;
    let mut peak_day: Option<Value> = None;

    for (day_k, mut d) in daily_agg {
        d.top_convs
            .sort_by(|a, b| v_i64(b.get("fresh")).cmp(&v_i64(a.get("fresh"))));
        d.top_convs.truncate(5);
        let mut h_calls = [0i64; 24];
        let mut h_input = [0i64; 24];
        let mut h_output = [0i64; 24];
        let mut h_fresh = [0i64; 24];
        let mut h_total = [0i64; 24];
        for h in 0..24 {
            let hc = d.hourly[h][0];
            let hi = d.hourly[h][1];
            let hca = d.hourly[h][2];
            let ho = d.hourly[h][3];
            let hf = hi + ho;
            let ht = hi + hca + ho;
            h_calls[h] = hc;
            h_input[h] = hi;
            h_output[h] = ho;
            h_fresh[h] = hf;
            h_total[h] = ht;
            hourly_input[h] += hi;
            hourly_output[h] += ho;
            hourly_total[h] += ht;
        }
        let row = json!({
            "date": day_k,
            "calls": d.calls,
            "input": d.input,
            "cache": d.cache,
            "output": d.output,
            "fresh": d.fresh,
            "total": d.total,
            "convs": d.conv_ids.len(),
            "topConvs": d.top_convs,
            "hourlyCalls": h_calls,
            "hourlyFresh": h_fresh,
            "hourlyInput": h_input,
            "hourlyOutput": h_output,
            "hourlyTotal": h_total,
        });
        total_calls += d.calls;
        total_input += d.input;
        total_cache += d.cache;
        total_output += d.output;
        total_fresh += d.fresh;
        total_all += d.total;
        if peak_day
            .as_ref()
            .is_none_or(|pk| d.fresh > v_i64(pk.get("fresh")))
        {
            peak_day = Some(row.clone());
        }
        days_out.insert(day_k, row);
    }

    let today_str = today_now_str;
    let mut active_keys: Vec<String> = days_out.keys().cloned().collect();
    active_keys.sort();
    let (mut cur_streak, mut longest_streak) = compute_streaks(&active_keys, &today_str);
    let (chrono_icon, chrono_title, chrono_desc, peak_hr) = chronotype_label(&hourly_calls);

    let mut models_vec: Vec<ModelAggRow> = models_agg.into_values().collect();
    models_vec.sort_by(|a, b| b.fresh.cmp(&a.fresh).then_with(|| a.model.cmp(&b.model)));
    let models_list: Vec<Value> = models_vec
        .iter()
        .map(|m| {
            let prompt_t = m.input + m.cache;
            let cache_hit = if prompt_t > 0 {
                round_dp((m.cache as f64 / prompt_t as f64) * 100.0, 1)
            } else {
                0.0
            };
            let share_pct = if total_fresh > 0 {
                round_dp((m.fresh as f64 / total_fresh as f64) * 100.0, 1)
            } else {
                0.0
            };
            let mut eff: Vec<(&String, &i64)> = m.efforts.iter().collect();
            eff.sort_by(|a, b| b.1.cmp(a.1).then_with(|| a.0.cmp(b.0)));
            let effort_summary = eff
                .iter()
                .map(|(k, v)| format!("{k} {}次", fmt_comma(**v)))
                .collect::<Vec<_>>()
                .join(" · ");
            let effort_brief = if eff.len() > 1 {
                format!("{}档思考", eff.len())
            } else if eff.len() == 1 {
                eff[0].0.clone()
            } else {
                String::new()
            };
            json!({
                "model": m.model,
                "displayName": m.display_name,
                "calls": m.calls,
                "input": m.input,
                "cache": m.cache,
                "output": m.output,
                "fresh": m.fresh,
                "total": m.total,
                "efforts": m.efforts,
                "isOrchestrator": m.is_orchestrator,
                "isLegacyUnknown": false,
                "cacheHitRate": cache_hit,
                "sharePct": share_pct,
                "effortSummary": effort_summary,
                "effortBrief": effort_brief,
            })
        })
        .collect();

    let cmd_cnt = *tools_agg.get("run_command").unwrap_or(&0);
    let read_cnt: i64 = tools_agg
        .iter()
        .filter(|(k, _)| is_read_tool(k))
        .map(|(_, v)| *v)
        .sum();
    let write_cnt: i64 = tools_agg
        .iter()
        .filter(|(k, _)| is_write_tool(k))
        .map(|(_, v)| *v)
        .sum();
    let web_cnt = *tools_agg.get("search_web").unwrap_or(&0)
        + *tools_agg.get("read_url_content").unwrap_or(&0);
    let browser_cnt = *tools_agg.get("webview_browser").unwrap_or(&0)
        + tools_agg
            .iter()
            .filter(|(k, _)| k.starts_with("browser_"))
            .map(|(_, v)| *v)
            .sum::<i64>();
    let total_tool_calls: i64 = tools_agg.values().copied().sum();
    let tools_summary = json!({
        "total": total_tool_calls,
        "commands": cmd_cnt,
        "reads": read_cnt,
        "writes": write_cnt,
        "webSearches": web_cnt,
        "browserOps": browser_cnt,
    });

    let prompt_total = total_input + total_cache;
    let cache_hit_rate = if prompt_total > 0 {
        round_dp((total_cache as f64 / prompt_total as f64) * 100.0, 1)
    } else {
        0.0
    };
    let out_chars_est = if ai_stats_agg[1] > 0 {
        ai_stats_agg[1]
    } else {
        (total_output as f64 * 0.75) as i64
    };
    let est_code_lines = (total_output as f64 / 9.0).round() as i64;
    let a4_pages = (out_chars_est as f64 / 500.0).round() as i64;
    let avg_daily_fresh = (total_fresh as f64 / active_keys.len().max(1) as f64).round() as i64;
    let avg_daily_calls = (total_calls as f64 / active_keys.len().max(1) as f64).round() as i64;

    let edit_ops = *tools_agg.get("edit_file").unwrap_or(&0)
        + *tools_agg.get("replace_file_content").unwrap_or(&0)
        + *tools_agg.get("multi_replace_file_content").unwrap_or(&0);
    let new_file_writes = *tools_agg.get("write_file").unwrap_or(&0)
        + *tools_agg.get("write_to_file").unwrap_or(&0);
    let mcp_calls = *tools_agg.get("call_mcp_tool").unwrap_or(&0)
        + *tools_agg.get("list_resources").unwrap_or(&0)
        + *tools_agg.get("read_resource").unwrap_or(&0);
    let task_ops =
        *tools_agg.get("manage_task").unwrap_or(&0) + *tools_agg.get("schedule").unwrap_or(&0);
    let workflow_ops =
        *tools_agg.get("run_workflow").unwrap_or(&0) + *tools_agg.get("schedule").unwrap_or(&0);
    let agent_msgs = *tools_agg.get("invoke_subagent").unwrap_or(&0)
        + *tools_agg.get("send_message").unwrap_or(&0)
        + *tools_agg.get("manage_subagents").unwrap_or(&0)
        + *tools_agg.get("run_workflow").unwrap_or(&0);
    let plan_ops = *tools_agg.get("enter_plan_mode").unwrap_or(&0)
        + *tools_agg.get("exit_plan_mode").unwrap_or(&0)
        + *tools_agg.get("update_steps").unwrap_or(&0)
        + *tools_agg.get("update_focus").unwrap_or(&0);
    let img_gen_cnt = *tools_agg.get("generate_image").unwrap_or(&0);

    let mut language_growth = Value::Object(growth.into_iter().map(|(name, [tokens, writes, missing])|
        (name.to_string(), json!({"tokens":tokens, "writes":writes, "unmetered":missing}))
    ).collect());
    let mut lang_map: HashMap<&'static str, (&'static str, i64)> = HashMap::new();
    for (ext_k, &cnt) in &ext_agg {
        if let Some((lname, lcol)) = ext_lang(ext_k) {
            lang_map
                .entry(lname)
                .and_modify(|e| e.1 += cnt)
                .or_insert((lcol, cnt));
        }
    }
    let mut lang_sorted: Vec<(&'static str, &'static str, i64)> = lang_map
        .iter()
        .map(|(&nm, &(col, cnt))| (nm, col, cnt))
        .collect();
    lang_sorted.sort_by(|a, b| b.2.cmp(&a.2).then_with(|| a.0.cmp(b.0)));
    let tot_lang: i64 = lang_sorted.iter().map(|x| x.2).sum::<i64>().max(1);
    let all_languages_out: Vec<Value> = lang_sorted
        .iter()
        .map(|(nm, col, cnt)| {
            json!({
                "name": nm,
                "color": col,
                "count": cnt,
                "pct": round_dp((*cnt as f64 / tot_lang as f64) * 100.0, 1),
            })
        })
        .collect();
    const TOP_LANG_VISIBLE: usize = 12;
    let mut languages_out: Vec<Value> = all_languages_out
        .iter()
        .take(TOP_LANG_VISIBLE)
        .cloned()
        .collect();
    if lang_sorted.len() > TOP_LANG_VISIBLE {
        let other_cnt: i64 = lang_sorted[TOP_LANG_VISIBLE..].iter().map(|x| x.2).sum();
        let other_breakdown: Vec<Value> = all_languages_out[TOP_LANG_VISIBLE..]
            .iter()
            .cloned()
            .collect();
        languages_out.push(json!({
            "name": "其他",
            "color": "#64748b",
            "count": other_cnt,
            "pct": round_dp((other_cnt as f64 / tot_lang as f64) * 100.0, 1),
            "otherCount": lang_sorted.len() - TOP_LANG_VISIBLE,
            "breakdown": other_breakdown,
        }));
    }

    let work_domains_out = aggregate_conversation_domains(&conv_rows);
    let project_count = workspaces_agg
        .keys()
        .filter(|k| !k.starts_with("通用探索"))
        .count();
    let domain_count = work_domains_out
        .iter()
        .filter(|d| d.get("key").and_then(|v| v.as_str()) != Some("general_dev"))
        .count();
    let distinct_langs = lang_map.len();

    let mut summary = json!({
        "activeDays": active_keys.len(),
        "currentStreak": cur_streak,
        "longestStreak": longest_streak,
        "totalCalls": total_calls,
        "mainConvs": main_conv_count,
        "subConvs": sub_conv_count,
        "activeConvs": active_conv_count,
        "archivedConvs": archived_conv_count,
        "deletedConvs": deleted_conv_count,
        "totalInput": total_input,
        "totalCache": total_cache,
        "totalOutput": total_output,
        "totalFresh": total_fresh,
        "totalProcessed": total_all,
        "cacheHitRate": cache_hit_rate,
        "avgDailyFresh": avg_daily_fresh,
        "avgDailyCalls": avg_daily_calls,
        "thinkingCalls": total_thinking_calls,
        "thinkingChars": total_thinking_chars,
        "threeBodyBooks": round_dp(out_chars_est as f64 / 880_000.0, 1),
        "estCodeLines": est_code_lines,
        "a4Pages": a4_pages,
        "paperHeightMeters": round_dp(a4_pages as f64 / 10_000.0, 2),
        "devYears": round_dp(est_code_lines as f64 / (150.0 * 365.0), 1),
        "uniqueFilesCount": unique_files_agg.len(),
        "editOps": edit_ops,
        "newFileWrites": new_file_writes,
        "projectCount": project_count,
        "domainCount": domain_count,
        "distinctLangs": distinct_langs,
    });

    let today_row = days_out.get(&today_str);
    let today_fresh = v_i64(today_row.and_then(|r| r.get("fresh")));
    let today_calls = v_i64(today_row.and_then(|r| r.get("calls")));
    let mut today_ring = json!({
        "date": today_str,
        "fresh": today_fresh,
        "calls": today_calls,
        "freshPct": (((today_fresh as f64 / avg_daily_fresh.max(1) as f64) * 100.0).round() as i64).min(999),
        "callsPct": (((today_calls as f64 / avg_daily_calls.max(1) as f64) * 100.0).round() as i64).min(999),
        "streakActive": days_out.contains_key(&today_str),
    });

    let radar_stats = build_radar_stats(
        write_cnt,
        read_cnt,
        total_thinking_chars,
        total_thinking_calls,
        cmd_cnt,
        web_cnt,
        browser_cnt,
        sub_conv_count,
        agent_msgs,
        longest_streak,
        max_conv_calls,
    );

    let (workspaces_out, projects_out) = finalize_project_ledger(project_ledger_acc);

    let mut top_convs_sorted = conv_rows.clone();
    top_convs_sorted.sort_by(|a, b| v_i64(b.get("fresh")).cmp(&v_i64(a.get("fresh"))));
    let top_convs_out: Vec<Value> = top_convs_sorted.iter().take(20).cloned().collect();

    let mut pc_sorted: Vec<(&String, &i64)> = parent_children_agg.iter().collect();
    pc_sorted.sort_by(|a, b| b.1.cmp(a.1).then_with(|| a.0.cmp(b.0)));
    let top_parents: Vec<Value> = pc_sorted
        .iter()
        .take(5)
        .map(|(p_cid, &child_cnt)| {
            let p_match = conv_rows
                .iter()
                .find(|r| r.get("id").and_then(|v| v.as_str()) == Some(p_cid.as_str()));
            let title = p_match
                .and_then(|r| r.get("title").and_then(|v| v.as_str()))
                .map(String::from)
                .or_else(|| meta.titles.get(*p_cid).cloned())
                .unwrap_or_else(|| format!("任务 {}", &p_cid[..p_cid.len().min(6)]));
            let fresh = p_match.map(|r| v_i64(r.get("fresh"))).unwrap_or(0);
            json!({
                "id": p_cid,
                "title": title,
                "children": child_cnt,
                "fresh": fresh,
            })
        })
        .collect();
    let max_swarm_children = parent_children_agg.values().copied().max().unwrap_or(0);
    let swarm_stats = json!({
        "parents": parent_children_agg.len(),
        "subs": sub_conv_count,
        "maxChildren": max_swarm_children,
        "maxDepth": if sub_conv_count > 0 { meta.max_nesting.max(1) } else { 0 },
        "topParents": top_parents,
    });

    let all_days_m: Vec<(&String, &HashMap<String, i64>)> = daily_models_agg.iter().collect();
    let dm_start = all_days_m.len().saturating_sub(45);
    let daily_models_out: Vec<Value> = all_days_m[dm_start..]
        .iter()
        .map(|(day_k, dm)| {
            let mut segs: Vec<(&String, &i64)> = dm.iter().filter(|(_, &fr)| fr > 0).collect();
            segs.sort_by(|a, b| b.1.cmp(a.1).then_with(|| a.0.cmp(b.0)));
            let segs_json: Vec<Value> = segs
                .into_iter()
                .map(|(mid, &fr)| json!({"model": mid, "fresh": fr}))
                .collect();
            let day_lbl = if day_k.len() >= 10 {
                day_k[5..10].replace('-', "/")
            } else {
                (*day_k).clone()
            };
            let tot_fr: i64 = dm.values().copied().filter(|&v| v > 0).sum();
            json!({
                "date": day_k,
                "label": day_lbl,
                "totalFresh": tot_fr,
                "segments": segs_json,
            })
        })
        .collect();

    let all_weeks: Vec<(&String, &HashMap<String, i64>)> = weekly_models_agg.iter().collect();
    let wk_start = all_weeks.len().saturating_sub(12);
    let weekly_models_out: Vec<Value> = all_weeks[wk_start..]
        .iter()
        .map(|(wk_k, wm)| {
            let mut segs: Vec<(&String, &i64)> = wm.iter().collect();
            segs.sort_by(|a, b| b.1.cmp(a.1).then_with(|| a.0.cmp(b.0)));
            let segs_json: Vec<Value> = segs
                .into_iter()
                .map(|(mid, &fr)| json!({"model": mid, "fresh": fr}))
                .collect();
            let wk_lbl = parse_iso_week_label(wk_k);
            let tot_fr: i64 = wm.values().copied().sum();
            json!({
                "week": wk_lbl,
                "iso": wk_k,
                "totalFresh": tot_fr,
                "segments": segs_json,
            })
        })
        .collect();

    let mut finops_by_model: Vec<(f64, f64, Value)> = Vec::new();
    let mut tot_wo = 0.0f64;
    let mut tot_act = 0.0f64;
    for m in &models_vec {
        let (r_in, r_ca, r_out) = model_pricing_per_m(&m.model);
        let (wo_u, act_u, sav_u) = calc_model_usd(&m.model, m.input, m.cache, m.output);
        tot_wo += wo_u;
        tot_act += act_u;
        let wo_r = round_dp(wo_u, 1);
        let act_r = round_dp(act_u, 1);
        let sav_r = round_dp(sav_u, 1);
        finops_by_model.push((
            act_r,
            wo_r,
            json!({
                "model": m.model,
                "displayName": m.display_name,
                "withoutCacheUsd": wo_r,
                "actualUsd": act_r,
                "savedUsd": sav_r,
                "savedPct": if wo_u > 0.0 { round_dp((sav_u / wo_u.max(0.01)) * 100.0, 1) } else { 0.0 },
                "rates": {"in": r_in, "cache": r_ca, "out": r_out},
            }),
        ));
    }
    finops_by_model.sort_by(|a, b| {
        b.0.partial_cmp(&a.0)
            .unwrap_or(std::cmp::Ordering::Equal)
            .then_with(|| b.1.partial_cmp(&a.1).unwrap_or(std::cmp::Ordering::Equal))
    });
    let finops_models_out: Vec<Value> = finops_by_model
        .into_iter()
        .take(8)
        .map(|(act_r, _, mut v)| {
            if let Some(o) = v.as_object_mut() {
                o.insert(
                    "sharePct".into(),
                    json!(round_dp((act_r / tot_act.max(0.1)) * 100.0, 1)),
                );
            }
            v
        })
        .collect();
    let tot_saved = (tot_wo - tot_act).max(0.0);
    let avg_daily_usd = round_dp(tot_act / active_keys.len().max(1) as f64, 1);
    let finops_out = json!({
        "totalWithoutCacheUsd": round_dp(tot_wo, 1),
        "totalActualUsd": round_dp(tot_act, 1),
        "totalSavedUsd": round_dp(tot_saved, 1),
        "savedPct": round_dp((tot_saved / tot_wo.max(0.1)) * 100.0, 1),
        "avgDailyUsd": avg_daily_usd,
        "proj30dUsd": round_dp(avg_daily_usd * 30.0, 1),
        "byModel": finops_models_out,
    });
    let api_estimate = json!({
        "withoutCacheUsd": finops_out["totalWithoutCacheUsd"],
        "actualUsd": finops_out["totalActualUsd"],
        "savedUsd": finops_out["totalSavedUsd"],
        "savedPct": finops_out["savedPct"],
    });

    let mut arch_counts: HashMap<&'static str, (i64, i64, i64)> = ARCHETYPE_DEFS
        .iter()
        .map(|(k, _, _, _)| (*k, (0, 0, 0)))
        .collect();
    for r in &conv_rows {
        let ak = r
            .get("archetype")
            .and_then(|v| v.as_str())
            .unwrap_or("feature_build");
        if let Some(slot) = arch_counts.get_mut(ak) {
            slot.0 += 1;
            slot.1 += v_i64(r.get("calls"));
            slot.2 += v_i64(r.get("fresh"));
        }
    }
    let arch_fresh_tot: i64 = arch_counts.values().map(|x| x.2).sum::<i64>().max(1);
    let mut arch_vec: Vec<(&'static str, &'static str, &'static str, &'static str, i64, i64, i64)> =
        ARCHETYPE_DEFS
            .iter()
            .map(|&(k, lbl, col, rule)| {
                let (c, ca, fr) = *arch_counts.get(k).unwrap_or(&(0, 0, 0));
                (k, lbl, col, rule, c, ca, fr)
            })
            .collect();
    arch_vec.sort_by(|a, b| b.6.cmp(&a.6));
    let archetypes_out: Vec<Value> = arch_vec
        .into_iter()
        .map(|(k, lbl, col, rule, convs, calls, fresh)| {
            json!({
                "key": k,
                "label": lbl,
                "color": col,
                "rule": rule,
                "convs": convs,
                "calls": calls,
                "fresh": fresh,
                "pct": round_dp((fresh as f64 / arch_fresh_tot as f64) * 100.0, 1),
            })
        })
        .collect();

    conv_peak_ctxs.sort();
    let ctx_n = conv_peak_ctxs.len().max(1);
    let cb0 = conv_peak_ctxs.iter().filter(|&&v| v < 64_000).count();
    let cb1 = conv_peak_ctxs
        .iter()
        .filter(|&&v| (64_000..200_000).contains(&v))
        .count();
    let cb2 = conv_peak_ctxs
        .iter()
        .filter(|&&v| (200_000..500_000).contains(&v))
        .count();
    let cb3 = conv_peak_ctxs.iter().filter(|&&v| v >= 500_000).count();
    let err_meta = [
        ("api_net", "上游 API / 流中断"),
        ("edit_match", "代码定位未命中"),
        ("state_arg", "状态与参数校验"),
        ("file_missing", "路径缺失 / 未找到"),
    ];
    let err_sum_raw: i64 = error_cats_agg.values().copied().sum();
    let err_sum = err_sum_raw.max(1);
    let mut ctx_top_rows = conv_rows.clone();
    ctx_top_rows.sort_by(|a, b| {
        v_i64(b.get("maxCtx"))
            .cmp(&v_i64(a.get("maxCtx")))
            .then_with(|| v_i64(b.get("fresh")).cmp(&v_i64(a.get("fresh"))))
    });
    let ctx_top_convs: Vec<Value> = ctx_top_rows
        .into_iter()
        .filter(|r| v_i64(r.get("maxCtx")) > 0)
        .take(5)
        .map(|r| {
            json!({
                "id": r["id"],
                "title": r["title"],
                "workspace": r["workspace"],
                "maxCtx": r["maxCtx"],
                "checkpoints": r["checkpoints"],
                "fresh": r["fresh"],
                "calls": r["calls"],
                "topModel": r["topModel"],
            })
        })
        .collect();

    let max_ctx_val = conv_peak_ctxs.last().copied().unwrap_or(0);
    let avg_peak_ctx = if !conv_peak_ctxs.is_empty() {
        (conv_peak_ctxs.iter().sum::<i64>() as f64 / ctx_n as f64).round() as i64
    } else {
        0
    };
    let p90_peak_ctx = if !conv_peak_ctxs.is_empty() {
        let idx = ((conv_peak_ctxs.len() as f64) * 0.9) as usize;
        conv_peak_ctxs[idx.min(conv_peak_ctxs.len() - 1)]
    } else {
        0
    };
    let context_health_out = json!({
        "maxCtx": max_ctx_val,
        "avgPeakCtx": avg_peak_ctx,
        "p90PeakCtx": p90_peak_ctx,
        "totalCheckpoints": total_checkpoints,
        "heavyConvsCount": cb3,
        "totalNodes": conv_peak_ctxs.len(),
        "buckets": [
            {"key": "lt64k", "label": "<64K", "count": cb0, "pct": round_dp((cb0 as f64 / ctx_n as f64) * 100.0, 1)},
            {"key": "b64_200k", "label": "64K–200K", "count": cb1, "pct": round_dp((cb1 as f64 / ctx_n as f64) * 100.0, 1)},
            {"key": "b200_500k", "label": "200K–500K", "count": cb2, "pct": round_dp((cb2 as f64 / ctx_n as f64) * 100.0, 1)},
            {"key": "gte500k", "label": "500K+", "count": cb3, "pct": round_dp((cb3 as f64 / ctx_n as f64) * 100.0, 1)},
        ],
        "errorTotal": err_sum_raw,
        "errorCats": err_meta.iter().map(|(k, lbl)| {
            let cnt = *error_cats_agg.get(*k).unwrap_or(&0);
            json!({
                "key": k,
                "label": lbl,
                "count": cnt,
                "pct": round_dp((cnt as f64 / err_sum as f64) * 100.0, 1),
            })
        }).collect::<Vec<_>>(),
        "topConvs": ctx_top_convs,
    });

    let anchor_str = active_keys.last().cloned().unwrap_or_else(|| today_str.clone());
    let anchor_dt =
        NaiveDate::parse_from_str(&anchor_str, "%Y-%m-%d").unwrap_or(today_date);
    if !has_exact_ext_ops && total_tool_calls > 0 {
        let wr_ratio = write_cnt as f64 / total_tool_calls as f64;
        let sc_ratio = (web_cnt + browser_cnt) as f64 / total_tool_calls as f64;
        for (dk, op) in &daily_ops_agg {
            let t_day = op[0] as f64;
            daily_ext_ops_agg.insert(
                dk.clone(),
                [(t_day * wr_ratio).round() as i64, (t_day * sc_ratio).round() as i64],
            );
        }
    }
    let mut momentum_out = build_momentum_payload(anchor_dt, &days_out, &daily_ops_agg, &daily_ext_ops_agg);
    let monthly_comparison_out = build_monthly_comparison(&days_out);

    let mut action_specs = vec![
        ("cmd", "终端命令行执行", "编译、测试、脚本与系统自动化执行", "#38bdf8", cmd_cnt),
        ("write", "源码编写与重构", "新建源码文档、精准局部改写与批量编辑", "#3de066", write_cnt),
        ("read", "源码阅读与检视", "代码文件读取、大纲扫描与上下文检视", "#2dd4bf", read_cnt),
        ("scout", "联网检索与浏览器实操", "实时网页搜索、文档读取与内置浏览器操控", "#818cf8", web_cnt + browser_cnt),
        ("multi", "多代理协作与定时调度", "派发子代理并发、跨代理通信与工作流编排", "#f472b6", agent_msgs + *tools_agg.get("schedule").unwrap_or(&0)),
        ("mcp", "MCP 外部插件生态", "调用外部 MCP Server 工具与资源扩展", "#c084fc", mcp_calls),
        ("media", "AI 图像生成创作", "驱动图像生成与编辑创作工具", "#fbbf24", img_gen_cnt),
    ];
    let action_tot: i64 = action_specs.iter().map(|x| x.4).sum::<i64>().max(1);
    action_specs.sort_by(|a, b| b.4.cmp(&a.4));
    let action_breakdown_out: Vec<Value> = action_specs
        .into_iter()
        .filter(|x| x.4 > 0)
        .map(|(k, lbl, desc, col, cnt)| {
            json!({
                "key": k,
                "label": lbl,
                "desc": desc,
                "color": col,
                "count": cnt,
                "pct": round_dp((cnt as f64 / action_tot as f64) * 100.0, 1),
            })
        })
        .collect();

    let tot_t_safe = total_tool_calls.max(1);
    let mut tb_vec: Vec<(&String, &i64)> = tools_agg.iter().collect();
    tb_vec.sort_by(|a, b| b.1.cmp(a.1).then_with(|| a.0.cmp(b.0)));
    let tool_breakdown_out: Vec<Value> = tb_vec
        .into_iter()
        .take(10)
        .map(|(nm, &cnt)| {
            json!({
                "name": nm,
                "label": tool_label(nm),
                "count": cnt,
                "pct": round_dp((cnt as f64 / tot_t_safe as f64) * 100.0, 1),
            })
        })
        .collect();

    let tot_mcp_safe: i64 = mcp_servers_agg.values().copied().sum::<i64>().max(1);
    let mut mcp_vec: Vec<(&String, &i64)> = mcp_servers_agg.iter().collect();
    mcp_vec.sort_by(|a, b| b.1.cmp(a.1).then_with(|| a.0.cmp(b.0)));
    let mcp_eco_out: Vec<Value> = mcp_vec
        .into_iter()
        .take(10)
        .map(|(srv_n, &sc)| {
            let pfx = format!("{srv_n}/");
            let mut tt: Vec<(&String, &i64)> = mcp_tools_agg
                .iter()
                .filter(|(k, _)| k.starts_with(&pfx))
                .collect();
            tt.sort_by(|a, b| b.1.cmp(a.1).then_with(|| a.0.cmp(b.0)));
            let top_tools: Vec<Value> = tt
                .into_iter()
                .take(3)
                .map(|(k, &v)| json!({"name": &k[pfx.len()..], "calls": v}))
                .collect();
            json!({
                "server": srv_n,
                "calls": sc,
                "pct": round_dp((sc as f64 / tot_mcp_safe as f64) * 100.0, 1),
                "topTools": top_tools,
            })
        })
        .collect();

    let tot_cmd_safe: i64 = cmd_bins_agg.values().copied().sum::<i64>().max(1);
    let mut cmd_vec: Vec<(&String, &i64)> = cmd_bins_agg.iter().collect();
    cmd_vec.sort_by(|a, b| b.1.cmp(a.1).then_with(|| a.0.cmp(b.0)));
    let shell_stack_out: Vec<Value> = cmd_vec
        .into_iter()
        .take(10)
        .map(|(k, &v)| {
            json!({
                "cmd": k,
                "calls": v,
                "pct": round_dp((v as f64 / tot_cmd_safe as f64) * 100.0, 1),
            })
        })
        .collect();

    let mut hf_vec: Vec<(&String, &(i64, i64, String, String, String, String))> =
        file_rw_agg.iter().collect();
    hf_vec.sort_by(|a, b| (b.1 .0 + b.1 .1).cmp(&(a.1 .0 + a.1 .1)).then_with(|| a.0.cmp(b.0)));
    let hot_files_out: Vec<Value> = hf_vec
        .into_iter()
        .take(12)
        .map(|(_, (r_c, w_c, ext_v, bn, folder_ctx, sample_p))| {
            let (lname, lcol) = ext_lang(ext_v)
                .map(|(l, c)| (l.to_string(), c))
                .unwrap_or_else(|| {
                    let s = ext_v.trim_start_matches('.').to_uppercase();
                    (if s.is_empty() { "File".to_string() } else { s }, "#64748b")
                });
            json!({
                "name": bn,
                "folder": folder_ctx,
                "ext": ext_v,
                "lang": lname,
                "color": lcol,
                "reads": r_c,
                "writes": w_c,
                "total": r_c + w_c,
                "samplePath": sample_p,
            })
        })
        .collect();

    let mut c7_fresh = v_i64(momentum_out.get("cur7Fresh"));
    let mut p7_fresh = v_i64(momentum_out.get("prev7Fresh"));
    let mut c7_out = v_i64(momentum_out.get("cur7Output"));
    let mut c7_days = v_i64(momentum_out.get("cur7ActiveDays"));
    let full_data = if wdays > 0 {
        Some(collect_heatmap_data_with_roots(roots, Some(&dd), 0, false))
    } else {
        None
    };
    if let Some(ref fd_val) = full_data {
        // Animals keep their lifetime size when switching the heatmap time window.
        if let Some(all) = fd_val.get("languageGrowth") { language_growth = all.clone(); }
        cur_streak = v_i64(fd_val.get("summary").and_then(|s| s.get("currentStreak")));
        longest_streak = v_i64(fd_val.get("summary").and_then(|s| s.get("longestStreak")));
        if let Some(so) = summary.as_object_mut() {
            so.insert("currentStreak".into(), json!(cur_streak));
            so.insert("longestStreak".into(), json!(longest_streak));
        }
        if let Some(tr) = fd_val.get("todayRing") {
            today_ring = tr.clone();
        }
        if let Some(mo) = fd_val.get("momentum") {
            momentum_out = mo.clone();
            c7_fresh = v_i64(mo.get("cur7Fresh"));
            p7_fresh = v_i64(mo.get("prev7Fresh"));
            c7_out = v_i64(mo.get("cur7Output"));
            c7_days = v_i64(mo.get("cur7ActiveDays"));
        }
    }

    let fd_opt = momentum_out.get("freshDeltaPct").and_then(|v| v.as_i64());
    let (mom_metric, mom_body, mom_tone) = match fd_opt {
        None => (
            format!("{c7_days} 天/周"),
            format!(
                "近 7 天累计净耗 {}M Tokens、生成 {}M 输出；当前连续 {} 天，距历史纪录 {} 天仅差 {} 天。",
                round_dp(c7_fresh as f64 / 1e6, 1),
                round_dp(c7_out as f64 / 1e6, 1),
                cur_streak,
                longest_streak,
                (longest_streak - cur_streak).max(0)
            ),
            "green",
        ),
        Some(fd) => {
            let sign = if fd >= 0 { "+" } else { "" };
            let gap_d = (longest_streak - cur_streak).max(0);
            let gap_txt = if gap_d == 0 && cur_streak > 0 {
                "已追平历史最长连击！".to_string()
            } else {
                format!("距 {longest_streak} 天纪录差 {gap_d} 天")
            };
            (
                format!("{sign}{fd}%"),
                format!(
                    "近 7 日算力较前 7 日 {sign}{fd}%（{}M vs {}M），当前连击 {cur_streak} 天（{gap_txt}）。",
                    round_dp(c7_fresh as f64 / 1e6, 1),
                    round_dp(p7_fresh as f64 / 1e6, 1)
                ),
                if fd >= 0 { "green" } else { "amber" },
            )
        }
    };

    let top_tool_lbl = tool_breakdown_out
        .first()
        .and_then(|x| x.get("label"))
        .and_then(|v| v.as_str())
        .unwrap_or("工具");
    let top_tool_pct = tool_breakdown_out
        .first()
        .map(|x| v_f64(x.get("pct")))
        .unwrap_or(0.0);
    let top2_share = round_dp(
        models_list
            .iter()
            .take(2)
            .map(|m| v_f64(m.get("sharePct")))
            .sum::<f64>(),
        1,
    );
    let top_m_name = models_list
        .first()
        .and_then(|m| m.get("displayName"))
        .and_then(|v| v.as_str())
        .unwrap_or("AI");
    let local_tool_errs = (err_sum_raw - *error_cats_agg.get("api_net").unwrap_or(&0)).max(0);
    let edit_match_errs = *error_cats_agg.get("edit_match").unwrap_or(&0);
    let edit_hit_rate = if edit_ops > 0 {
        round_dp(
            ((edit_ops - edit_match_errs).max(0) as f64 / edit_ops.max(1) as f64) * 100.0,
            1,
        )
    } else {
        100.0
    };
    let tool_clean_rate = if total_tool_calls > 0 {
        round_dp(
            ((total_tool_calls - local_tool_errs).max(0) as f64 / total_tool_calls.max(1) as f64)
                * 100.0,
            1,
        )
    } else {
        100.0
    };

    let saved_usd_disp = v_f64(finops_out.get("totalSavedUsd")).round() as i64;
    let insights_out = vec![
        json!({
            "id": "momentum",
            "tag": "节律动量",
            "tone": mom_tone,
            "title": "7 日算力趋势与连击状态",
            "metric": mom_metric,
            "body": mom_body,
        }),
        json!({
            "id": "context",
            "tag": "上下文健康",
            "tone": "sky",
            "title": "大窗吞吐与自动压缩负荷",
            "metric": format!("{total_checkpoints} 次压缩"),
            "body": format!(
                "单场上下文峰值达 {}K Tokens（P90 {}K），共有 {} 场迈入 500K+ 重型工程。",
                fmt_comma((max_ctx_val as f64 / 1000.0).round() as i64),
                fmt_comma((p90_peak_ctx as f64 / 1000.0).round() as i64),
                cb3
            ),
        }),
        json!({
            "id": "autonomy",
            "tag": "代理效能",
            "tone": "purple",
            "title": "工具自动化与精准命中",
            "metric": format!("命中 {edit_hit_rate}%"),
            "body": format!(
                "{top_tool_lbl} 占比 {top_tool_pct}% 位居第一；局部代码编辑一次命中率 {edit_hit_rate}%，本地工具无报错通过率 {tool_clean_rate}%。"
            ),
        }),
        json!({
            "id": "finops",
            "tag": "API 参照",
            "tone": "gold",
            "title": "同级 API 缓存减负测算",
            "metric": format!("省 ${}", fmt_comma(saved_usd_disp)),
            "body": format!(
                "按公开 API 单价加权折算，Prompt 缓存命中省下 {}%（日均等效 ${}）；{top_m_name} 等前两款主力占 {top2_share}% 算力。",
                v_f64(finops_out.get("savedPct")),
                v_f64(finops_out.get("avgDailyUsd"))
            ),
        }),
    ];

    let (autonomy_out, prompt_phrases_out) = build_autonomy_and_phrases(
        &run_durations_agg,
        pe_short_agg,
        pe_det_agg,
        multi_tool_steps_agg,
        max_parallel_tools_agg,
        &prompt_events_all,
        &custom_phrases,
    );
    let custom_ai_hits = scan_custom_ai_phrases(&ai_scan_entries, &custom_ai_phrases, &cutoff_str);
    let ai_phrases_out = build_ai_phrases(
        &ai_stats_agg,
        &ai_rules_agg,
        &custom_ai_phrases,
        &custom_ai_hits,
    );

    let mut detail_ids: HashSet<String> = HashSet::new();
    for r in top_convs_sorted.iter().take(25) {
        if let Some(id) = r.get("id").and_then(|v| v.as_str()) {
            detail_ids.insert(id.to_string());
        }
    }
    let mut by_calls = conv_rows.clone();
    by_calls.sort_by(|a, b| v_i64(b.get("calls")).cmp(&v_i64(a.get("calls"))));
    for r in by_calls.iter().take(8) {
        if let Some(id) = r.get("id").and_then(|v| v.as_str()) {
            detail_ids.insert(id.to_string());
        }
    }
    let mut by_ctx = conv_rows.clone();
    by_ctx.sort_by(|a, b| v_i64(b.get("maxCtx")).cmp(&v_i64(a.get("maxCtx"))));
    for r in by_ctx.iter().take(6) {
        if let Some(id) = r.get("id").and_then(|v| v.as_str()) {
            detail_ids.insert(id.to_string());
        }
    }
    let mut by_flow = conv_rows.clone();
    by_flow.sort_by(|a, b| v_i64(b.get("flowMin")).cmp(&v_i64(a.get("flowMin"))));
    for r in by_flow.iter().take(5) {
        if let Some(id) = r.get("id").and_then(|v| v.as_str()) {
            detail_ids.insert(id.to_string());
        }
    }
    let mut by_usd = conv_rows.clone();
    by_usd.sort_by(|a, b| {
        v_f64(b.get("estUsd"))
            .partial_cmp(&v_f64(a.get("estUsd")))
            .unwrap_or(std::cmp::Ordering::Equal)
    });
    for r in by_usd.iter().take(5) {
        if let Some(id) = r.get("id").and_then(|v| v.as_str()) {
            detail_ids.insert(id.to_string());
        }
    }
    for day_ref in [peak_day.as_ref(), days_out.get(&today_str)]
        .into_iter()
        .flatten()
    {
        if let Some(Value::Array(tcs)) = day_ref.get("topConvs") {
            for tc in tcs {
                if let Some(id) = tc.get("id").and_then(|v| v.as_str()).filter(|s| !s.is_empty()) {
                    detail_ids.insert(id.to_string());
                }
            }
        }
    }

    let mut conv_details_out = Map::new();
    for cid in &detail_ids {
        if let Some(det) = conv_detail_raw.get(cid) {
            conv_details_out.insert(cid.clone(), det.clone());
        }
    }

    let conv_index_out: Vec<Value> = top_convs_sorted
        .iter()
        .filter_map(|r| {
            let cid = r.get("id").and_then(|v| v.as_str())?;
            let det = conv_detail_raw.get(cid)?;
            let subs = r.get("subConvsCount").and_then(|v| v.as_i64()).unwrap_or(0);
            let mut obj = serde_json::Map::new();
            obj.insert("id".into(), json!(cid));
            obj.insert("title".into(), r["title"].clone());
            obj.insert("workspace".into(), r["workspace"].clone());
            obj.insert("lifecycle".into(), json!(r.get("lifecycle").and_then(|v| v.as_str()).unwrap_or("active")));
            obj.insert("calls".into(), r["calls"].clone());
            obj.insert("fresh".into(), r["fresh"].clone());
            obj.insert("topModel".into(), r["topModel"].clone());
            obj.insert("maxCtx".into(), r["maxCtx"].clone());
            if subs > 0 {
                obj.insert("subConvsCount".into(), json!(subs));
            }
            obj.insert("workDomainKey".into(), json!(r.get("workDomainKey").and_then(|v| v.as_str()).unwrap_or("")));
            obj.insert("workDomainLabel".into(), json!(r.get("workDomainLabel").and_then(|v| v.as_str()).unwrap_or("")));
            obj.insert("workDomainColor".into(), json!(r.get("workDomainColor").and_then(|v| v.as_str()).unwrap_or("")));
            obj.insert("firstDate".into(), json!(det.get("firstDate").and_then(|v| v.as_str()).unwrap_or("")));
            obj.insert("lastDate".into(), json!(det.get("lastDate").and_then(|v| v.as_str()).unwrap_or("")));
            Some(Value::Object(obj))
        })
        .collect();

    let char_ratio = if total_user_chars > 0 {
        round_dp(out_chars_est as f64 / total_user_chars.max(1) as f64, 1)
    } else {
        0.0
    };
    let tools_per_prompt = if total_user_prompts > 0 {
        round_dp(total_tool_calls as f64 / total_user_prompts.max(1) as f64, 1)
    } else {
        0.0
    };
    let longest_auto_min = run_durations_agg
        .iter()
        .copied()
        .fold(0.0f64, f64::max);
    let top_heavy_title = ctx_top_convs
        .first()
        .and_then(|c| c.get("title"))
        .and_then(|v| v.as_str())
        .unwrap_or("");
    let efficiency_audit_out = build_efficiency_audit(
        cache_hit_rate,
        max_ctx_val,
        cb3 as i64,
        total_checkpoints,
        edit_hit_rate,
        tool_clean_rate,
        err_sum_raw,
        *error_cats_agg.get("api_net").unwrap_or(&0),
        longest_auto_min,
        top_heavy_title,
    );
    let leverage_stats = json!({
        "userPrompts": total_user_prompts,
        "userChars": total_user_chars,
        "outChars": out_chars_est,
        "outCharsMeasured": ai_stats_agg[1] > 0,
        "charRatio": char_ratio,
        "toolsPerPrompt": tools_per_prompt,
        "errorRecoveries": total_error_events,
        "localToolErrors": local_tool_errs,
        "editHitRate": edit_hit_rate,
        "toolCleanRate": tool_clean_rate,
        "cacheCreationTokens": total_cache_creation,
        "longestFlowHours": round_dp(longest_flow_sec as f64 / 3600.0, 1),
        "humanFlowHours": round_dp(human_flow_sec_max as f64 / 3600.0, 1),
        "longestAutoMin": round_dp(longest_auto_min, 1),
        "totalFlowHours": round_dp(total_flow_sec as f64 / 3600.0, 1),
    });

    let max_conv_fresh_r = top_convs_sorted.first();
    let mut max_day_out_r: Option<&Value> = None;
    let mut max_day_out_v = i64::MIN;
    let mut max_day_calls_r: Option<&Value> = None;
    let mut max_day_calls_v = i64::MIN;
    for r in days_out.values() {
        let ov = v_i64(r.get("output"));
        if max_day_out_r.is_none() || ov > max_day_out_v {
            max_day_out_v = ov;
            max_day_out_r = Some(r);
        }
        let cv = v_i64(r.get("calls"));
        if max_day_calls_r.is_none() || cv > max_day_calls_v {
            max_day_calls_v = cv;
            max_day_calls_r = Some(r);
        }
    }
    let mut max_week_kv: Option<(&String, &HashMap<String, i64>)> = None;
    let mut max_week_v = i64::MIN;
    for (wk, wm) in &weekly_models_agg {
        let s: i64 = wm.values().copied().sum();
        if max_week_kv.is_none() || s > max_week_v {
            max_week_v = s;
            max_week_kv = Some((wk, wm));
        }
    }

    let mut proofs = Map::new();
    for (pk, (pval, pcid, ptitle)) in &champions {
        if *pval > 0.0 && !pcid.is_empty() {
            let t48: String = ptitle.chars().take(48).collect();
            proofs.insert((*pk).to_string(), json!({"convId": pcid, "convTitle": t48}));
        }
    }
    if let Some(r) = max_conv_fresh_r {
        if v_i64(r.get("fresh")) > 0 {
            let t48: String = r
                .get("title")
                .and_then(|v| v.as_str())
                .unwrap_or("")
                .chars()
                .take(48)
                .collect();
            proofs.insert("pk_conv_fresh".into(), json!({"convId": r["id"], "convTitle": t48}));
        }
    }
    if let Some(tp) = top_parents.first() {
        if v_i64(tp.get("children")) > 0 {
            let t48: String = tp
                .get("title")
                .and_then(|v| v.as_str())
                .unwrap_or("")
                .chars()
                .take(48)
                .collect();
            proofs.insert(
                "ag_swarm_peak".into(),
                json!({"convId": tp.get("id").and_then(|v| v.as_str()).unwrap_or(""), "convTitle": t48}),
            );
        }
    }
    if let Some(pk) = peak_day.as_ref() {
        if let Some(d) = pk.get("date").and_then(|v| v.as_str()).filter(|s| !s.is_empty()) {
            proofs.insert(
                "pk_day_fresh".into(),
                json!({"date": d, "text": format!("{d} 创下 {}M 纪录", round_dp(v_f64(pk.get("fresh")) / 1e6, 1))}),
            );
        }
    }
    if let Some(r) = max_day_out_r {
        if v_i64(r.get("output")) > 0 {
            let d = r.get("date").and_then(|v| v.as_str()).unwrap_or("");
            proofs.insert(
                "pk_day_output".into(),
                json!({"date": d, "text": format!("{d} 产出 {}M", round_dp(v_f64(r.get("output")) / 1e6, 2))}),
            );
        }
    }
    if let Some(r) = max_day_calls_r {
        let c = v_i64(r.get("calls"));
        if c > 0 {
            let d = r.get("date").and_then(|v| v.as_str()).unwrap_or("");
            proofs.insert(
                "pk_day_calls".into(),
                json!({"date": d, "text": format!("{d} 单日 {} 轮", fmt_comma(c))}),
            );
        }
    }
    if let Some((wk, wm)) = max_week_kv {
        let tot_w: i64 = wm.values().copied().sum();
        proofs.insert(
            "tp_peak_week".into(),
            json!({"text": format!("{wk} 净消耗 {}M", round_dp(tot_w as f64 / 1e6, 1))}),
        );
    }
    let lit_hours: Vec<usize> = hourly_calls
        .iter()
        .enumerate()
        .filter(|(_, &cnt)| cnt > 0)
        .map(|(h, _)| h)
        .collect();
    let dark_hours: Vec<String> = hourly_calls
        .iter()
        .enumerate()
        .filter(|(_, &cnt)| cnt == 0)
        .map(|(h, _)| format!("{h:02}"))
        .collect();
    let clock_txt = if dark_hours.is_empty() {
        "24 时辰全点亮！".to_string()
    } else {
        let head = dark_hours.iter().take(6).cloned().collect::<Vec<_>>().join(", ");
        let ell = if dark_hours.len() > 6 { "…" } else { "" };
        format!("待点亮时段：{head}{ell} 点")
    };
    proofs.insert("fun_24h_clock".into(), json!({"lit": lit_hours, "text": clock_txt}));
    let lang_names: Vec<&str> = lang_sorted.iter().take(6).map(|x| x.0).collect();
    if !lang_names.is_empty() {
        proofs.insert(
            "fun_polyglot".into(),
            json!({"text": format!("主力栈：{}", lang_names.join(" · "))}),
        );
    }
    proofs.insert(
        "fun_arsenal".into(),
        json!({"text": format!("模型 {} · MCP {} · CLI {}", models_vec.len(), mcp_servers_agg.len(), cmd_bins_agg.len())}),
    );

    let active_months: HashSet<&str> = days_out
        .keys()
        .filter_map(|dk| dk.get(..7))
        .collect();
    let max_week_fresh = weekly_models_agg
        .values()
        .map(|wm| wm.values().copied().sum::<i64>())
        .max()
        .unwrap_or(0);
    let extra_stats = json!({
        "userPrompts": total_user_prompts,
        "userCharsK": round_dp(total_user_chars as f64 / 1000.0, 1),
        "uniqueFiles": unique_files_agg.len(),
        "epicConvs": conv_rows.iter().filter(|r| v_i64(r.get("calls")) >= 300).count(),
        "megaConvs": conv_rows.iter().filter(|r| v_i64(r.get("calls")) >= 1000).count(),
        "newFileWrites": new_file_writes,
        "editOps": edit_ops,
        "maxConvFiles": max_conv_files,
        "maxConvTools": max_conv_tools,
        "activeWeeks": weekly_models_agg.len(),
        "activeMonths": active_months.len(),
        "maxWeekFreshM": round_dp(max_week_fresh as f64 / 1_000_000.0, 1),
        "daysOver500Calls": days_out.values().filter(|r| v_i64(r.get("calls")) >= 500).count(),
        "checkpoints": total_checkpoints,
        "heavyConvs": cb3,
        "maxSingleInK": round_dp(max_single_in as f64 / 1000.0, 1),
        "errorRecoveries": total_error_events,
        "totalFlowHours": round_dp(total_flow_sec as f64 / 3600.0, 1),
        "longestFlowHours": round_dp(longest_flow_sec as f64 / 3600.0, 1),
        "maxSwarmChildren": max_swarm_children,
        "maxConvFreshM": round_dp(max_conv_fresh_r.map(|r| v_f64(r.get("fresh"))).unwrap_or(0.0) / 1_000_000.0, 1),
        "maxConvCalls": max_conv_calls,
        "maxDayOutM": round_dp(max_day_out_r.map(|r| v_f64(r.get("output"))).unwrap_or(0.0) / 1_000_000.0, 2),
        "maxDayCalls": max_day_calls_r.map(|r| v_i64(r.get("calls"))).unwrap_or(0),
        "weekendCalls": weekend_calls,
        "mediaEvents": total_media_events + img_gen_cnt,
        "imgGenCnt": img_gen_cnt,
        "mcpCalls": mcp_calls,
        "taskOps": task_ops,
        "workflowOps": workflow_ops,
        "daysOver10M": days_out.values().filter(|r| v_i64(r.get("fresh")) >= 10_000_000).count(),
        "daysOver50M": days_out.values().filter(|r| v_i64(r.get("fresh")) >= 50_000_000).count(),
        "daysOver1MOut": days_out.values().filter(|r| v_i64(r.get("output")) >= 1_000_000).count(),
        "agentMsgs": agent_msgs,
        "planOps": plan_ops,
        "autonomyMaxMin": v_f64(autonomy_out.get("maxMin")),
        "charRatio": char_ratio,
        "maxParallelTools": max_parallel_tools_agg,
        "activeHours": lit_hours.len(),
        "distinctLangs": distinct_langs,
        "savedUsd": v_f64(finops_out.get("totalSavedUsd")).round() as i64,
        "maxCtxK": round_dp(max_ctx_val as f64 / 1000.0, 1),
        "distinctArsenal": models_vec.len() + mcp_servers_agg.len() + cmd_bins_agg.len(),
        "proofs": Value::Object(proofs),
    });

    let achievements = if let Some(ref fd_val) = full_data {
        fd_val
            .get("achievements")
            .cloned()
            .unwrap_or_else(|| json!([]))
    } else {
        Value::Array(build_achievements(
            &summary,
            peak_day.as_ref(),
            &tools_summary,
            &hourly_calls,
            &extra_stats,
        ))
    };

    let domain_catalog: Vec<Value> = CONV_DOMAIN_DEFS
        .iter()
        .map(|(k, lbl, col, desc)| json!({"key": k, "label": lbl, "color": col, "desc": desc}))
        .collect();

    let first_date = active_keys
        .first()
        .cloned()
        .unwrap_or_else(|| today_str.clone());
    let last_date = active_keys
        .last()
        .cloned()
        .unwrap_or_else(|| today_str.clone());

    let parse_ms = round_dp(t0.elapsed().as_secs_f64() * 1000.0, 1);
    if let Ok(mut g) = mem_cache().lock() {
        g.last_parse_ms = parse_ms;
        g.last_tz_offset_min = tz_offset_min;
    }
    let diagnostics_out = json!({
        "roots": roots.iter().map(|r| r.to_string_lossy().to_string()).collect::<Vec<_>>(),
        "dataDir": dd.to_string_lossy().to_string(),
        "cacheBytes": crate::storage::cache_file_bytes(Some(&dd)),
        "indexedFiles": uniq_stat.len(),
        "lastParseMs": parse_ms,
        "tzOffsetMin": tz_offset_min,
        "offlineLock": ui_prefs.get("offlineLock").cloned().unwrap_or(json!(false)),
        "hasExactExtOps": has_exact_ext_ops,
        "cacheVersion": crate::constants::CACHE_VERSION,
        "binVersion": 4,
    });
    let result = json!({
        "windowDays": wdays,
        "today": today_str,
        "tzOffsetMin": tz_offset_min,
        "firstDate": first_date,
        "lastDate": last_date,
        "prefs": ui_prefs,
        "pluginRepo": load_plugin_repo(),
        "summary": summary,
        "tools": tools_summary,
        "achievements": achievements,
        "peakDay": peak_day.unwrap_or(Value::Null),
        "chronotype": {
            "icon": chrono_icon,
            "title": chrono_title,
            "desc": chrono_desc,
            "peakHr": peak_hr,
            "hourlyCalls": hourly_calls,
            "hourlyFresh": hourly_fresh,
            "hourlyInput": hourly_input,
            "hourlyOutput": hourly_output,
            "hourlyTotal": hourly_total,
        },
        "models": models_list,
        "days": Value::Object(days_out),
        "todayRing": today_ring,
        "radarStats": radar_stats,
        "leverage": leverage_stats,
        "apiEstimate": api_estimate,
        "punchcard": punchcard_agg,
        "weeklyModels": weekly_models_out,
        "dailyModels": daily_models_out,
        "languages": languages_out,
        "allLanguages": all_languages_out,
        "languageGrowth": language_growth,
        "workspaces": workspaces_out,
        "topConvs": top_convs_out,
        "swarm": swarm_stats,
        "finops": finops_out,
        "archetypes": archetypes_out,
        "contextHealth": context_health_out,
        "autonomy": autonomy_out,
        "promptPhrases": prompt_phrases_out,
        "aiPhrases": ai_phrases_out,
        "momentum": momentum_out,
        "monthlyComparison": monthly_comparison_out,
        "efficiencyAudit": efficiency_audit_out,
        "diagnostics": diagnostics_out,
        "toolBreakdown": tool_breakdown_out,
        "actionBreakdown": action_breakdown_out,
        "mcpEcosystem": mcp_eco_out,
        "shellStack": shell_stack_out,
        "hotFiles": hot_files_out,
        "projects": projects_out,
        "workDomains": work_domains_out,
        "projectDomains": work_domains_out,
        "domainCatalog": domain_catalog,
        "insights": insights_out,
        "convIndex": conv_index_out,
        "convDetails": Value::Object(conv_details_out),
    });

    if let Ok(mut g) = mem_cache().lock() {
        if g.results.len() >= 4 && !g.results_lru.is_empty() {
            let old = g.results_lru.remove(0);
            g.results.remove(&old);
        }
        g.results_lru.push(sig.clone());
        g.results.insert(sig, result.clone());
    }

    if with_live {
        let mut out = result;
        let live = collect_live_sessions_with_roots(
            roots,
            Some(&dd),
            "recent",
            "recent",
            "desc",
            true,
            "",
            "",
            true,
            16,
            None,
        );
        if let Some(o) = out.as_object_mut() {
            o.insert("liveSessions".into(), live);
        }
        return out;
    }
    result
}

fn parse_iso_week_label(wk_k: &str) -> String {
    if let Some((y_s, w_s)) = wk_k.split_once("-W") {
        if let (Ok(y), Ok(w)) = (y_s.parse::<i32>(), w_s.parse::<u32>()) {
            if let Some(nd) = NaiveDate::from_isoywd_opt(y, w, Weekday::Mon) {
                return nd.format("%m/%d").to_string();
            }
        }
    }
    let chs: Vec<char> = wk_k.chars().collect();
    chs[chs.len().saturating_sub(3)..].iter().collect()
}

pub fn get_single_session_detail(data_dir: Option<&Path>, conv_id: &str) -> Option<Value> {
    let roots = default_app_data_roots();
    get_single_session_detail_with_roots(&roots, data_dir, conv_id)
}

pub fn get_single_session_detail_with_roots(
    roots: &[PathBuf],
    data_dir: Option<&Path>,
    conv_id: &str,
) -> Option<Value> {
    let cid = conv_id.trim();
    if cid.is_empty() || !conv_id_re().is_match(cid) {
        return None;
    }
    let dd = get_data_dir(data_dir);
    let mem_hit = mem_cache()
        .lock()
        .ok()
        .and_then(|g| g.all_details.get(&dd).and_then(|m| m.get(cid)).cloned());
    if let Some(mut cached_det) = mem_hit {
        if let Some(curve) = get_single_session_curve_with_roots(roots, cid, true, None, None) {
            if let Some(o) = cached_det.as_object_mut() {
                o.insert("curve".into(), curve);
            }
        }
        return Some(cached_det);
    }

    let mut fp_opt = None;
    for root in roots {
        let cand = root
            .join("brain")
            .join(cid)
            .join(".system_generated")
            .join("logs")
            .join("transcript.jsonl");
        if cand.is_file() {
            fp_opt = Some(cand);
            break;
        }
    }
    let fp = fp_opt?;
    let st = fs::metadata(&fp).ok()?;
    let st_mtime = mtime_f64(&st);
    let st_size = st.len();

    let disk_cache_arc: Arc<DiskCacheMap> = {
        let hit = mem_cache()
            .lock()
            .ok()
            .and_then(|g| g.disk_by_dir.get(&dd).cloned());
        match hit {
            Some(d) => d,
            None => Arc::new(load_disk_cache(Some(&dd))),
        }
    };

    let fp_key = fp.to_string_lossy().to_string();
    let parsed: Arc<ParsedTranscript> = match disk_cache_arc.get(&fp_key) {
        Some(c) if c.matches_stat(st_mtime, st_size) => Arc::clone(c),
        _ => {
            let p = Arc::new(parse_transcript_typed(&fp, "")?);
            let mut next_cache = (*disk_cache_arc).clone();
            next_cache.insert(fp_key, Arc::clone(&p));
            let should_flush = mem_cache().lock().ok().map(|mut g| {
                g.disk_by_dir.insert(dd.clone(), Arc::new(next_cache.clone()));
                g.last_disk_flush.map(|t| t.elapsed() >= Duration::from_secs(10)).unwrap_or(true)
            }).unwrap_or(false);
            if should_flush {
                save_disk_cache(Some(&dd), &next_cache);
            }
            p
        }
    };

    let meta = load_conv_meta_with_roots(roots);
    let is_child = meta.children.contains(cid);
    let conv_title = resolve_conv_title(cid, &parsed.first_prompt, is_child, &meta.titles);
    let ws_raw = meta.workspaces.get(cid).map(|s| s.as_str()).unwrap_or("");
    let ws_key = resolve_conv_workspace_typed(ws_raw, &parsed.file_rw, None);
    let (mut c_in, mut c_ca, mut c_out, mut c_fr, mut c_wo, mut c_act, mut cm_fr, mut cm_c, mut cm_nm) =
        accumulate_conv_models(&parsed.models, None);

    // Roll up descendant subagent transcripts in the cold single-session path so counts/tokens match the main view.
    let mut extra_calls = 0i64;
    let mut sub_cnt = 0i64;
    let mut sub_fresh = 0i64;
    let mut cache_dirty = false;
    let mut working_cache: Option<DiskCacheMap> = None;
    if !is_child {
        let mut child_ids: Vec<String> = Vec::new();
        for ch_cid in meta.parent_map.keys() {
            let mut cur = ch_cid.as_str();
            let mut root_id = "";
            for _ in 0..8 {
                if let Some(p) = meta.parent_map.get(cur) {
                    if p == cur {
                        break;
                    }
                    cur = p.as_str();
                    root_id = cur;
                } else {
                    break;
                }
            }
            if root_id == cid && ch_cid != cid {
                child_ids.push(ch_cid.clone());
            }
        }
        for ch_cid in child_ids {
            let mut ch_fp_opt = None;
            for root in roots {
                let cand = root
                    .join("brain")
                    .join(&ch_cid)
                    .join(".system_generated")
                    .join("logs")
                    .join("transcript.jsonl");
                if cand.is_file() {
                    ch_fp_opt = Some(cand);
                    break;
                }
            }
            let Some(ch_fp) = ch_fp_opt else {
                continue;
            };
            let Ok(ch_st) = fs::metadata(&ch_fp) else {
                continue;
            };
            let ch_mtime = mtime_f64(&ch_st);
            let ch_size = ch_st.len();
            let ch_key = ch_fp.to_string_lossy().to_string();
            let ch_parsed_opt: Option<Arc<ParsedTranscript>> = {
                let cache_ref = working_cache.as_ref().unwrap_or(disk_cache_arc.as_ref());
                match cache_ref.get(&ch_key) {
                    Some(c) if c.matches_stat(ch_mtime, ch_size) => Some(Arc::clone(c)),
                    _ => parse_transcript_typed(&ch_fp, "").map(|p| {
                        let arc_p = Arc::new(p);
                        let wc = working_cache.get_or_insert_with(|| (*disk_cache_arc).clone());
                        wc.insert(ch_key.clone(), Arc::clone(&arc_p));
                        cache_dirty = true;
                        arc_p
                    }),
                }
            };
            let Some(ch_parsed) = ch_parsed_opt else {
                continue;
            };
            let (si, sca, so, sfr, swo, sact, scm_fr, scm_c, scm_nm) =
                accumulate_conv_models(&ch_parsed.models, None);
            if sfr <= 0 && ch_parsed.conv_calls <= 0 {
                continue;
            }
            sub_cnt += 1;
            extra_calls += ch_parsed.conv_calls;
            sub_fresh += sfr;
            c_in += si;
            c_ca += sca;
            c_out += so;
            c_fr += sfr;
            c_wo += swo;
            c_act += sact;
            for (km, vfr) in scm_fr {
                *cm_fr.entry(km).or_insert(0) += vfr;
            }
            for (km, vc) in scm_c {
                *cm_c.entry(km).or_insert(0) += vc;
            }
            for (km, nm) in scm_nm {
                cm_nm.insert(km, nm);
            }
        }
    }
    if cache_dirty {
        if let Some(next_cache) = working_cache {
            let should_flush = mem_cache().lock().ok().map(|mut g| {
                g.disk_by_dir.insert(dd.clone(), Arc::new(next_cache.clone()));
                g.last_disk_flush.map(|t| t.elapsed() >= Duration::from_secs(10)).unwrap_or(true)
            }).unwrap_or(false);
            if should_flush {
                save_disk_cache(Some(&dd), &next_cache);
            }
        }
    }

    let ui_prefs_s = load_ui_prefs(Some(&dd));
    let conv_tags_s = read_str_map(ui_prefs_s.get("convTags"));
    let manual_tag = conv_tags_s.get(cid).map(|s| s.as_str()).unwrap_or("");
    let dom_meta = classify_conv_domain_from_parsed(&conv_title, &parsed, None, manual_tag);
    let lifecycle_s = classify_conv_lifecycle(cid, true, &meta);
    let (_, mut detail) = build_conv_detail_payload(
        cid,
        &parsed,
        &conv_title,
        &ws_key,
        lifecycle_s,
        sub_cnt,
        c_in,
        c_ca,
        c_out,
        c_fr,
        c_wo,
        c_act,
        &cm_fr,
        &cm_c,
        &cm_nm,
        extra_calls,
        sub_cnt,
        sub_fresh,
        &dom_meta,
    );

    if let Ok(mut g) = mem_cache().lock() {
        g.all_details
            .entry(dd)
            .or_default()
            .insert(cid.to_string(), detail.clone());
    }
    if let Some(curve) = get_single_session_curve_with_roots(roots, cid, true, None, None) {
        if let Some(o) = detail.as_object_mut() {
            o.insert("curve".into(), curve);
        }
    }
    Some(detail)
}
