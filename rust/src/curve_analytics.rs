use crate::metadata::round_dp;
use serde_json::{json, Map, Value};
use std::collections::{BTreeSet, HashMap, HashSet};

#[derive(Clone, Debug)]
pub struct CurveEvent {
    pub s: i64,
    pub t: f64,
    pub in_t: i64,
    pub ca_t: i64,
    pub out_t: i64,
    pub ctx: i64,
    pub usd: f64,
    pub m: String,
    pub tid: i64,
    pub ckpt: bool,
    pub rec: i64,
    pub miss: bool,
    pub msw: bool,
    pub act: String,
    pub note: String,
}

#[derive(Clone, Debug)]
pub struct CurveTurn {
    pub t: f64,
    pub start_step: i64,
    pub end_step: i64,
    pub prompt: String,
    pub fresh: i64,
    pub out: i64,
    pub usd: f64,
    pub steps: i64,
    pub active_sec: f64,
    pub last_t: f64,
}

pub fn compute_trailing_rate(events: &[CurveEvent], now_ts: f64) -> (i64, i64) {
    if events.is_empty() {
        return (0, 0);
    }
    let tot_fresh: i64 = events.iter().map(|e| e.in_t + e.out_t).sum();
    let mut total_active_sec = 0.0f64;
    for i in 1..events.len() {
        let gap = events[i].t - events[i - 1].t;
        if gap > 0.0 && gap <= 360.0 {
            total_active_sec += gap;
        }
    }
    let avg_rate = tot_fresh as f64 / (total_active_sec / 60.0).max(0.25);

    let last_t = events.last().unwrap().t;
    let mut burst_idx = events.len() - 1;
    while burst_idx > 0 {
        let gap = events[burst_idx].t - events[burst_idx - 1].t;
        let span = last_t - events[burst_idx - 1].t;
        if gap <= 360.0 && (span <= 300.0 || (events.len() - burst_idx) < 4) {
            burst_idx -= 1;
        } else {
            break;
        }
    }
    let burst_events = &events[burst_idx..];
    let burst_fresh: i64 = burst_events.iter().map(|e| e.in_t + e.out_t).sum();
    let burst_span_sec = (last_t - burst_events[0].t).max(15.0);
    let burst_rate = burst_fresh as f64 / (burst_span_sec / 60.0);
    let live_rate = if (now_ts - last_t) <= 900.0 {
        burst_rate
    } else {
        0.0
    };
    (live_rate.round() as i64, avg_rate.round() as i64)
}

pub fn compute_compaction_eta(
    events: &[CurveEvent],
    ctx_current: i64,
    ctx_max: i64,
    now_ts: f64,
) -> Option<f64> {
    if events.is_empty() || ctx_current <= 0 || ctx_max <= ctx_current {
        return None;
    }
    if (now_ts - events.last().unwrap().t) > 600.0 {
        return None;
    }
    let tail_start = events.len().saturating_sub(6);
    let tail = &events[tail_start..];
    if tail.len() < 2 {
        return None;
    }
    let mut start_idx = 0usize;
    for i in 1..tail.len() {
        if tail[i].ckpt || (tail[i].ctx as f64) < (tail[i - 1].ctx as f64) * 0.65 {
            start_idx = i;
        }
    }
    let seg = &tail[start_idx..];
    if seg.len() < 2 {
        return None;
    }
    let d_ctx = seg.last().unwrap().ctx - seg[0].ctx;
    let dt_min = ((seg.last().unwrap().t - seg[0].t) / 60.0).max(0.25);
    let growth_per_min = d_ctx as f64 / dt_min;
    if growth_per_min < 800.0 {
        return None;
    }
    let eta = round_dp((ctx_max - ctx_current) as f64 / growth_per_min, 1);
    if (0.1..=240.0).contains(&eta) {
        Some(eta)
    } else {
        None
    }
}

fn pt_i64(pt: &Value, key: &str) -> i64 {
    pt.get(key)
        .and_then(|v| v.as_i64().or_else(|| v.as_f64().map(|f| f as i64)))
        .unwrap_or(0)
}

fn pt_f64(pt: &Value, key: &str) -> f64 {
    pt.get(key)
        .and_then(|v| v.as_f64().or_else(|| v.as_i64().map(|i| i as f64)))
        .unwrap_or(0.0)
}

fn median_f64(vals: &[f64]) -> f64 {
    if vals.is_empty() {
        return 0.0;
    }
    let mut s = vals.to_vec();
    s.sort_by(|a, b| a.partial_cmp(b).unwrap_or(std::cmp::Ordering::Equal));
    let n = s.len();
    if n % 2 == 1 {
        s[n / 2]
    } else {
        (s[n / 2 - 1] + s[n / 2]) / 2.0
    }
}

pub fn annotate_surges_and_turns(
    full_pts: &mut [Value],
    turns: &HashMap<i64, CurveTurn>,
    total_main_fresh: i64,
) -> (Vec<Value>, Map<String, Value>) {
    let model_indices: Vec<usize> = full_pts
        .iter()
        .enumerate()
        .filter(|(_, p)| p.get("k").and_then(|v| v.as_str()) == Some("M"))
        .map(|(i, _)| i)
        .collect();
    if model_indices.is_empty() {
        return (Vec::new(), Map::new());
    }

    let step_vals: Vec<f64> = model_indices
        .iter()
        .map(|&i| (pt_i64(&full_pts[i], "in") + pt_i64(&full_pts[i], "out")) as f64)
        .collect();
    let med_step = median_f64(&step_vals);
    let mean_step = step_vals.iter().sum::<f64>() / step_vals.len().max(1) as f64;
    let std_step = if step_vals.len() > 1 {
        let var = step_vals
            .iter()
            .map(|x| {
                let d = *x - mean_step;
                d * d
            })
            .sum::<f64>()
            / step_vals.len() as f64;
        var.sqrt()
    } else {
        0.0
    };

    let mut scored: Vec<(f64, usize, &'static str)> = Vec::new();
    for (pos, &idx) in model_indices.iter().enumerate() {
        let pt = &full_pts[idx];
        let sf = (pt_i64(pt, "in") + pt_i64(pt, "out")) as f64;
        if sf < 8000.0 {
            continue;
        }
        let is_spike = sf >= (med_step * 2.5).max(18_000.0)
            && (sf >= mean_step + 1.35 * std_step || sf / (total_main_fresh.max(1) as f64) >= 0.08);
        let is_miss = pt.get("miss").and_then(|v| v.as_bool()).unwrap_or(false);
        let prev_sf = if pos > 0 {
            let p = &full_pts[model_indices[pos - 1]];
            (pt_i64(p, "in") + pt_i64(p, "out")) as f64
        } else {
            0.0
        };
        let climb2 = sf + prev_sf;
        let is_steep = is_spike
            || is_miss
            || (climb2 >= (med_step * 5.0).max(45_000.0) && sf >= med_step * 2.1);
        if is_steep {
            let reason = if is_miss {
                "缓存失效重算"
            } else if is_spike {
                "单步陡增"
            } else {
                "连续急爬"
            };
            scored.push((sf, idx, reason));
        }
    }

    scored.sort_by(|a, b| b.0.partial_cmp(&a.0).unwrap_or(std::cmp::Ordering::Equal));
    let mut chosen_idxs: Vec<usize> = Vec::new();
    let min_sep = (full_pts.len() / 22).max(3);
    for &(sf_val, idx, reason) in &scored {
        if chosen_idxs.iter().any(|&ci| idx.abs_diff(ci) < min_sep) {
            continue;
        }
        chosen_idxs.push(idx);
        if let Some(obj) = full_pts[idx].as_object_mut() {
            obj.insert("surge".into(), json!(true));
            obj.insert("sWhy".into(), json!(reason));
            let mult = if med_step > 0.0 {
                round_dp(sf_val / med_step.max(1.0), 1)
            } else {
                1.0
            };
            obj.insert("sMult".into(), json!(mult));
        }
        if chosen_idxs.len() >= 3 {
            break;
        }
    }

    let mut turn_rows: Vec<Value> = Vec::new();
    let mut prompts_map = Map::new();
    let safe_tot = total_main_fresh.max(1) as f64;
    for (&tid, tr) in turns {
        if tid <= 0 && tr.prompt.is_empty() {
            continue;
        }
        if tr.fresh <= 0 {
            continue;
        }
        let active_span_min = (tr.active_sec / 60.0).max(0.2);
        let rate = (tr.fresh as f64 / active_span_min).round() as i64;
        let share = round_dp((tr.fresh as f64 / safe_tot) * 100.0, 1);
        let prompt_txt = if tr.prompt.is_empty() {
            format!("第 {tid} 轮指令")
        } else {
            tr.prompt.clone()
        };
        turn_rows.push(json!({
            "id": tid,
            "prompt": prompt_txt,
            "t": round_dp(tr.t, 2),
            "startStep": tr.start_step,
            "endStep": tr.end_step,
            "steps": tr.steps,
            "fresh": tr.fresh,
            "out": tr.out,
            "usd": round_dp(tr.usd, 2),
            "sharePct": share,
            "ratePerMin": rate,
        }));
        prompts_map.insert(
            tid.to_string(),
            json!({
                "p": prompt_txt,
                "f": tr.fresh,
                "s": tr.steps,
                "pct": share,
                "r": rate,
            }),
        );
    }

    if let Some(tr0) = turns.get(&0) {
        if !prompts_map.contains_key("0") {
            let prompt0 = if tr0.prompt.is_empty() {
                "对话初始化启动"
            } else {
                tr0.prompt.as_str()
            };
            prompts_map.insert(
                "0".to_string(),
                json!({
                    "p": prompt0,
                    "f": tr0.fresh,
                    "s": tr0.steps,
                    "pct": round_dp((tr0.fresh as f64 / safe_tot) * 100.0, 1),
                    "r": 0,
                }),
            );
        }
    }

    turn_rows.sort_by(|a, b| {
        let fa = pt_i64(a, "fresh");
        let fb = pt_i64(b, "fresh");
        fb.cmp(&fa)
            .then_with(|| pt_i64(b, "ratePerMin").cmp(&pt_i64(a, "ratePerMin")))
    });

    for top_t in turn_rows.iter().take(4) {
        if chosen_idxs.len() >= 5 {
            break;
        }
        let top_tid = pt_i64(top_t, "id");
        let cand_idxs: Vec<usize> = model_indices
            .iter()
            .copied()
            .filter(|&i| pt_i64(&full_pts[i], "tid") == top_tid)
            .collect();
        let mut best_opt: Option<(usize, i64)> = None;
        for &i in &cand_idxs {
            let v = pt_i64(&full_pts[i], "in") + pt_i64(&full_pts[i], "out");
            if best_opt.is_none_or(|(_, bv)| v > bv) {
                best_opt = Some((i, v));
            }
        }
        let Some((best_i, _)) = best_opt else {
            continue;
        };
        if chosen_idxs.iter().any(|&ci| best_i.abs_diff(ci) < min_sep) {
            continue;
        }
        let sf_val = (pt_i64(&full_pts[best_i], "in") + pt_i64(&full_pts[best_i], "out")) as f64;
        let top_share = pt_f64(top_t, "sharePct");
        if top_share >= 4.0 || sf_val >= (med_step * 1.6).max(12_000.0) {
            chosen_idxs.push(best_i);
            if let Some(obj) = full_pts[best_i].as_object_mut() {
                obj.insert("surge".into(), json!(true));
                obj.insert("sWhy".into(), json!(format!("高耗指令峰值 ({top_share}%)")));
                let mult = if med_step > 0.0 {
                    round_dp(sf_val / med_step.max(1.0), 1)
                } else {
                    1.0
                };
                obj.insert("sMult".into(), json!(mult));
            }
        }
    }

    for &(sf_val, idx, reason) in &scored {
        if chosen_idxs.len() >= 5 {
            break;
        }
        if chosen_idxs.iter().any(|&ci| idx.abs_diff(ci) < min_sep) {
            continue;
        }
        chosen_idxs.push(idx);
        if let Some(obj) = full_pts[idx].as_object_mut() {
            obj.insert("surge".into(), json!(true));
            obj.insert("sWhy".into(), json!(reason));
            let mult = if med_step > 0.0 {
                round_dp(sf_val / med_step.max(1.0), 1)
            } else {
                1.0
            };
            obj.insert("sMult".into(), json!(mult));
        }
    }

    turn_rows.truncate(5);
    (turn_rows, prompts_map)
}

fn lttb_segment_indices(segment: &[Value], target_count: usize, value_key: &str) -> Vec<usize> {
    let n = segment.len();
    if target_count <= 2 || n <= target_count {
        return (0..n).collect();
    }
    let mut sampled = Vec::with_capacity(target_count);
    sampled.push(0usize);
    let every = (n - 2) as f64 / (target_count - 2) as f64;
    let mut a = 0usize;
    for i in 0..(target_count - 2) {
        let avg_range_start = ((i + 1) as f64 * every) as usize + 1;
        let avg_range_end = (((i + 2) as f64 * every) as usize + 1).min(n);
        let avg_len = (avg_range_end.saturating_sub(avg_range_start)).max(1);
        let avg_x = (avg_range_start..avg_range_end).sum::<usize>() as f64 / avg_len as f64;
        let avg_y = (avg_range_start..avg_range_end)
            .map(|k| pt_f64(&segment[k], value_key))
            .sum::<f64>()
            / avg_len as f64;

        let range_offs = (i as f64 * every) as usize + 1;
        let range_to = (((i + 1) as f64 * every) as usize + 1).min(n - 1);
        let point_ax = a as f64;
        let point_ay = pt_f64(&segment[a], value_key);
        let mut max_area = -1.0f64;
        let mut next_a = range_offs;
        let hi = range_to.max(range_offs + 1).min(n);
        for j in range_offs..hi {
            let jy = pt_f64(&segment[j], value_key);
            let area = ((point_ax - avg_x) * (jy - point_ay) - (point_ax - j as f64) * (avg_y - point_ay)).abs();
            if area > max_area {
                max_area = area;
                next_a = j;
            }
        }
        sampled.push(next_a);
        a = next_a;
    }
    sampled.push(n - 1);
    sampled
}

pub fn downsample_curve_points(points: &[Value], max_points: usize) -> Vec<Value> {
    let n = points.len();
    if n <= max_points {
        return points.to_vec();
    }
    let tail_keep = n.min(12);
    let tail_start = n - tail_keep;
    let mut pinned: BTreeSet<usize> = BTreeSet::new();
    pinned.insert(0);
    pinned.insert(1.min(n - 1));
    for idx in tail_start..n {
        pinned.insert(idx);
    }
    for (idx, pt) in points.iter().enumerate() {
        let is_ckpt = pt.get("ckpt").and_then(|v| v.as_bool()).unwrap_or(false);
        let is_surge = pt.get("surge").and_then(|v| v.as_bool()).unwrap_or(false);
        let is_msw = pt.get("msw").and_then(|v| v.as_bool()).unwrap_or(false);
        let is_miss = pt.get("miss").and_then(|v| v.as_bool()).unwrap_or(false);
        let k = pt.get("k").and_then(|v| v.as_str()).unwrap_or("");
        if is_ckpt || is_surge || is_msw || is_miss || matches!(k, "B" | "L") {
            pinned.insert(idx);
            if is_ckpt && idx > 0 {
                pinned.insert(idx - 1);
            }
        }
    }

    let mut bulk: Vec<usize> = (2..tail_start).filter(|i| !pinned.contains(i)).collect();
    bulk.sort_by(|&a, &b| {
        let sa = pt_i64(&points[a], "in") + pt_i64(&points[a], "out");
        let sb = pt_i64(&points[b], "in") + pt_i64(&points[b], "out");
        sb.cmp(&sa)
    });
    for idx in bulk.into_iter().take(4) {
        pinned.insert(idx);
    }

    let sorted_pins: Vec<usize> = pinned.iter().copied().collect();
    if sorted_pins.len() >= max_points {
        return sorted_pins
            .into_iter()
            .take(max_points)
            .map(|i| points[i].clone())
            .collect();
    }

    let budget_extra = max_points - sorted_pins.len();
    let mut intervals = Vec::new();
    let mut total_gap = 0usize;
    for w in sorted_pins.windows(2) {
        let (a, b) = (w[0], w[1]);
        if b - a > 1 {
            intervals.push((a, b));
            total_gap += b - a - 1;
        }
    }
    if total_gap == 0 {
        return sorted_pins.into_iter().map(|i| points[i].clone()).collect();
    }

    let mut chosen: HashSet<usize> = sorted_pins.iter().copied().collect();
    for (a, b) in intervals {
        let seg_len = b - a - 1;
        let alloc = (budget_extra as f64 * (seg_len as f64 / total_gap as f64)).round() as usize;
        if alloc == 0 {
            continue;
        }
        let sub = &points[a..=b];
        if sub.len() <= alloc + 2 {
            for j in (a + 1)..b {
                chosen.insert(j);
            }
        } else {
            let kept = lttb_segment_indices(sub, alloc + 2, "ctx");
            for local_i in kept {
                chosen.insert(a + local_i);
            }
        }
    }
    let mut final_idxs: Vec<usize> = chosen.into_iter().collect();
    final_idxs.sort();
    final_idxs.into_iter().map(|i| points[i].clone()).collect()
}

pub fn extract_sparkline(
    events: &[CurveEvent],
    child_events_lists: &[&[CurveEvent]],
    live_ctx: i64,
    ctx_max: i64,
    n_pts: usize,
) -> (Vec<i64>, Vec<i64>) {
    if events.is_empty() && live_ctx <= 0 {
        return (vec![0, 0], vec![0, 0]);
    }

    let mut sub_pts: Vec<(f64, i64)> = Vec::new();
    for cr in child_events_lists {
        for ev in *cr {
            sub_pts.push((ev.t, ev.in_t + ev.out_t));
        }
    }
    sub_pts.sort_by(|a, b| a.0.partial_cmp(&b.0).unwrap_or(std::cmp::Ordering::Equal));

    let mut sub_idx = 0usize;
    let mut sub_cum = 0i64;
    let mut main_cum = 0i64;
    let mut raw_series: Vec<(f64, f64)> = Vec::with_capacity(events.len() + 1);
    for ev in events {
        main_cum += ev.in_t + ev.out_t;
        while sub_idx < sub_pts.len() && sub_pts[sub_idx].0 <= ev.t {
            sub_cum += sub_pts[sub_idx].1;
            sub_idx += 1;
        }
        raw_series.push(((main_cum + sub_cum) as f64, ev.ctx as f64));
    }
    while sub_idx < sub_pts.len() {
        sub_cum += sub_pts[sub_idx].1;
        sub_idx += 1;
    }
    if let Some(last) = raw_series.last_mut() {
        last.0 = (main_cum + sub_cum) as f64;
    }

    if live_ctx > 0 {
        let last_ctx = raw_series.last().map(|x| x.1).unwrap_or(0.0);
        let last_cum = raw_series.last().map(|x| x.0).unwrap_or(0.0);
        if raw_series.is_empty() || (live_ctx as f64 - last_ctx).abs() > 0.5 {
            raw_series.push((last_cum + ((live_ctx as f64) - last_ctx).max(0.0), live_ctx as f64));
        }
    }

    let slots = n_pts.saturating_sub(1).max(1);
    let picked: Vec<(f64, f64)> = if raw_series.len() <= slots {
        raw_series
    } else {
        (0..slots)
            .map(|i| {
                let idx = ((i as f64 * (raw_series.len() - 1) as f64)
                    / slots.saturating_sub(1).max(1) as f64)
                    .round() as usize;
                raw_series[idx.min(raw_series.len() - 1)]
            })
            .collect()
    };

    let mut cum_vals = Vec::with_capacity(picked.len() + 1);
    let mut ctx_vals = Vec::with_capacity(picked.len() + 1);
    cum_vals.push(0.0);
    ctx_vals.push(0.0);
    for (c_v, x_v) in picked {
        cum_vals.push(c_v);
        ctx_vals.push(x_v);
    }

    let max_cum = cum_vals.iter().copied().fold(1.0f64, f64::max);
    let max_ctx = ctx_vals
        .iter()
        .copied()
        .fold((ctx_max as f64).max(1.0), f64::max);

    let spark_cum = cum_vals
        .into_iter()
        .map(|v| ((v / max_cum) * 100.0).round().clamp(0.0, 100.0) as i64)
        .collect();
    let spark_ctx = ctx_vals
        .into_iter()
        .map(|v| ((v / max_ctx) * 100.0).round().clamp(0.0, 100.0) as i64)
        .collect();
    (spark_cum, spark_ctx)
}
