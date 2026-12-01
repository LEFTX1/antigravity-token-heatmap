"""Curve analytics: burn velocity, compaction ETA, steep-climb surge attribution, and LTTB sampling."""

from __future__ import annotations

import statistics
from typing import Any


def compute_trailing_rate(events: list[dict[str, Any]], now_ts: float) -> tuple[float, float]:
    """Return (live_burst_rate_per_min, active_avg_rate_per_min) excluding idle gaps > 360s."""
    if not events:
        return 0.0, 0.0
    tot_fresh = sum(e["in"] + e["out"] for e in events)
    total_active_sec = 0.0
    for i in range(1, len(events)):
        gap = events[i]["t"] - events[i - 1]["t"]
        if 0 < gap <= 360.0:
            total_active_sec += gap
    avg_rate = tot_fresh / max(0.25, total_active_sec / 60.0)

    last_t = events[-1]["t"]
    burst_idx = len(events) - 1
    while burst_idx > 0:
        gap = events[burst_idx]["t"] - events[burst_idx - 1]["t"]
        span = last_t - events[burst_idx - 1]["t"]
        if gap <= 360.0 and (span <= 300.0 or (len(events) - burst_idx) < 4):
            burst_idx -= 1
        else:
            break
    burst_events = events[burst_idx:]
    burst_fresh = sum(e["in"] + e["out"] for e in burst_events)
    burst_span_sec = max(15.0, last_t - burst_events[0]["t"])
    burst_rate = burst_fresh / (burst_span_sec / 60.0)
    live_rate = burst_rate if (now_ts - last_t) <= 900.0 else 0.0
    return round(live_rate), round(avg_rate)


def compute_compaction_eta(
    events: list[dict[str, Any]],
    ctx_current: int,
    ctx_max: int,
    now_ts: float,
) -> float | None:
    """Estimate active minutes until context hits ctx_max based on trailing context growth velocity."""
    if not events or ctx_current <= 0 or ctx_max <= ctx_current:
        return None
    if (now_ts - events[-1]["t"]) > 600.0:
        return None
    tail = events[-min(6, len(events)) :]
    if len(tail) < 2:
        return None
    # Skip across checkpoint drops inside trailing slice
    start_idx = 0
    for i in range(1, len(tail)):
        if tail[i].get("ckpt") or tail[i]["ctx"] < tail[i - 1]["ctx"] * 0.65:
            start_idx = i
    seg = tail[start_idx:]
    if len(seg) < 2:
        return None
    d_ctx = seg[-1]["ctx"] - seg[0]["ctx"]
    dt_min = max(0.25, (seg[-1]["t"] - seg[0]["t"]) / 60.0)
    growth_per_min = d_ctx / dt_min
    if growth_per_min < 800:
        return None
    eta = round((ctx_max - ctx_current) / growth_per_min, 1)
    return eta if 0.1 <= eta <= 240.0 else None


def annotate_surges_and_turns(
    full_pts: list[dict[str, Any]],
    turns: dict[int, dict[str, Any]],
    total_main_fresh: int,
) -> tuple[list[dict[str, Any]], dict[str, dict[str, Any]]]:
    """Detect steep-climb inflection points and link them causally to user prompt episodes."""
    model_indices = [i for i, p in enumerate(full_pts) if p.get("k") == "M"]
    if not model_indices:
        return [], {}

    step_vals = [full_pts[i]["in"] + full_pts[i]["out"] for i in model_indices]
    med_step = statistics.median(step_vals) if step_vals else 0.0
    mean_step = statistics.mean(step_vals) if step_vals else 0.0
    std_step = statistics.pstdev(step_vals) if len(step_vals) > 1 else 0.0

    # Score each model step by jump intensity (step fresh + rolling 3-step acceleration + cache-miss penalty)
    scored: list[tuple[float, int, str]] = []
    for pos, idx in enumerate(model_indices):
        pt = full_pts[idx]
        sf = pt["in"] + pt["out"]
        if sf < 8000:
            continue
        is_spike = sf >= max(18_000.0, med_step * 2.5) and (sf >= mean_step + 1.35 * std_step or sf / max(1, total_main_fresh) >= 0.08)
        is_miss = bool(pt.get("miss"))
        # Also detect steep 2-step climb impulse
        prev_sf = (full_pts[model_indices[pos - 1]]["in"] + full_pts[model_indices[pos - 1]]["out"]) if pos > 0 else 0
        climb2 = sf + prev_sf
        is_steep = is_spike or is_miss or (climb2 >= max(45_000.0, med_step * 5.0) and sf >= med_step * 2.1)
        if is_steep:
            reason = "缓存失效重算" if is_miss else ("单步陡增" if is_spike else "连续急爬")
            scored.append((float(sf), idx, reason))

    # Pick up to 3 single-step spikes + up to 2 highest-burn prompt episode peaks
    scored.sort(key=lambda x: -x[0])
    chosen_idxs: list[int] = []
    min_sep = max(3, len(full_pts) // 22)
    for sf_val, idx, reason in scored:
        if any(abs(idx - ci) < min_sep for ci in chosen_idxs):
            continue
        chosen_idxs.append(idx)
        pt = full_pts[idx]
        pt["surge"] = True
        pt["sWhy"] = reason
        pt["sMult"] = round(sf_val / max(1.0, med_step), 1) if med_step > 0 else 1.0
        if len(chosen_idxs) >= 3:
            break

    # Build top prompts list + compact lookup map keyed by turn id
    turn_rows: list[dict[str, Any]] = []
    prompts_map: dict[str, dict[str, Any]] = {}
    safe_tot = max(1, total_main_fresh)
    for tid, tr in turns.items():
        if tid <= 0 and not tr.get("prompt"):
            continue
        tf = int(tr.get("fresh") or 0)
        if tf <= 0:
            continue
        active_span_min = max(0.2, float(tr.get("active_sec") or 0.0) / 60.0)
        rate = round(tf / active_span_min)
        share = round((tf / safe_tot) * 100, 1)
        prompt_txt = tr.get("prompt") or f"第 {tid} 轮指令"
        row = {
            "id": tid,
            "prompt": prompt_txt,
            "t": round(float(tr.get("t") or 0.0), 2),
            "startStep": int(tr.get("start_step") or 0),
            "endStep": int(tr.get("end_step") or tr.get("start_step") or 0),
            "steps": int(tr.get("steps") or 0),
            "fresh": tf,
            "out": int(tr.get("out") or 0),
            "usd": round(float(tr.get("usd") or 0.0), 2),
            "sharePct": share,
            "ratePerMin": rate,
        }
        turn_rows.append(row)
        prompts_map[str(tid)] = {
            "p": prompt_txt,
            "f": tf,
            "s": int(tr.get("steps") or 0),
            "pct": share,
            "r": rate,
        }

    # Ensure each surge point has an attributed prompt even if turn_id == 0
    if 0 in turns and str(0) not in prompts_map:
        tr0 = turns[0]
        tf0 = int(tr0.get("fresh") or 0)
        prompts_map["0"] = {
            "p": tr0.get("prompt") or "对话初始化启动",
            "f": tf0,
            "s": int(tr0.get("steps") or 0),
            "pct": round((tf0 / safe_tot) * 100, 1),
            "r": 0,
        }

    turn_rows.sort(key=lambda x: (-x["fresh"], -x["ratePerMin"]))
    # Mark peak climb inflection for top cumulative-burn prompts so sustained steep ramps are also pinned
    for top_t in turn_rows[:4]:
        if len(chosen_idxs) >= 5:
            break
        cand_idxs = [i for i in model_indices if full_pts[i].get("tid") == top_t["id"]]
        if not cand_idxs:
            continue
        best_i = max(cand_idxs, key=lambda i: full_pts[i]["in"] + full_pts[i]["out"])
        if any(abs(best_i - ci) < min_sep for ci in chosen_idxs):
            continue
        pt = full_pts[best_i]
        sf_val = pt["in"] + pt["out"]
        if top_t["sharePct"] >= 4.0 or sf_val >= max(12_000.0, med_step * 1.6):
            chosen_idxs.append(best_i)
            pt["surge"] = True
            pt["sWhy"] = f"高耗指令峰值 ({top_t['sharePct']}%)"
            pt["sMult"] = round(sf_val / max(1.0, med_step), 1) if med_step > 0 else 1.0

    # Fill up to 5 with remaining steep spikes if slots remain
    for sf_val, idx, reason in scored:
        if len(chosen_idxs) >= 5:
            break
        if any(abs(idx - ci) < min_sep for ci in chosen_idxs):
            continue
        chosen_idxs.append(idx)
        pt = full_pts[idx]
        pt["surge"] = True
        pt["sWhy"] = reason
        pt["sMult"] = round(sf_val / max(1.0, med_step), 1) if med_step > 0 else 1.0

    return turn_rows[:5], prompts_map


def _lttb_segment(segment: list[dict[str, Any]], target_count: int, value_key: str) -> list[dict[str, Any]]:
    """Largest-Triangle-Three-Buckets downsampling preserving visual curve geometry."""
    n = len(segment)
    if target_count <= 2 or n <= target_count:
        return segment
    sampled = [segment[0]]
    every = (n - 2) / (target_count - 2)
    a = 0
    for i in range(target_count - 2):
        avg_range_start = int((i + 1) * every) + 1
        avg_range_end = min(n, int((i + 2) * every) + 1)
        avg_len = max(1, avg_range_end - avg_range_start)
        avg_x = sum(range(avg_range_start, avg_range_end)) / avg_len
        avg_y = sum(float(segment[k].get(value_key, 0)) for k in range(avg_range_start, avg_range_end)) / avg_len

        range_offs = int(i * every) + 1
        range_to = min(n - 1, int((i + 1) * every) + 1)
        point_ax = float(a)
        point_ay = float(segment[a].get(value_key, 0))
        max_area = -1.0
        next_a = range_offs
        for j in range(range_offs, max(range_offs + 1, range_to)):
            area = abs(
                (point_ax - avg_x) * (float(segment[j].get(value_key, 0)) - point_ay)
                - (point_ax - j) * (avg_y - point_ay)
            )
            if area > max_area:
                max_area = area
                next_a = j
        sampled.append(segment[next_a])
        a = next_a
    sampled.append(segment[-1])
    return sampled


def downsample_curve_points(points: list[dict[str, Any]], max_points: int = 180) -> list[dict[str, Any]]:
    """Compress curve points while pinning birth, step-1 baseline, surges, checkpoints, switches, and live tail."""
    n = len(points)
    if n <= max_points:
        return points

    tail_keep = min(12, n)
    tail_start = n - tail_keep
    pinned: set[int] = {0, min(1, n - 1)}
    for idx in range(tail_start, n):
        pinned.add(idx)
    for idx, pt in enumerate(points):
        if pt.get("ckpt") or pt.get("surge") or pt.get("msw") or pt.get("miss") or pt.get("k") in ("B", "L"):
            pinned.add(idx)
            if pt.get("ckpt") and idx > 0:
                pinned.add(idx - 1)

    bulk_candidates = [i for i in range(2, tail_start) if i not in pinned]
    for idx in sorted(bulk_candidates, key=lambda i: -(points[i]["in"] + points[i]["out"]))[:4]:
        pinned.add(idx)

    sorted_pins = sorted(pinned)
    if len(sorted_pins) >= max_points:
        return [points[i] for i in sorted_pins[:max_points]]

    budget_extra = max_points - len(sorted_pins)
    intervals: list[tuple[int, int]] = []
    total_gap = 0
    for k in range(len(sorted_pins) - 1):
        a, b = sorted_pins[k], sorted_pins[k + 1]
        if b - a > 1:
            intervals.append((a, b))
            total_gap += (b - a - 1)

    if total_gap == 0:
        return [points[i] for i in sorted_pins]

    chosen: set[int] = set(sorted_pins)
    for a, b in intervals:
        seg_len = b - a - 1
        alloc = max(0, round(budget_extra * (seg_len / total_gap)))
        if alloc <= 0:
            continue
        sub = points[a : b + 1]
        if len(sub) <= alloc + 2:
            for j in range(a + 1, b):
                chosen.add(j)
        else:
            kept = _lttb_segment(sub, alloc + 2, "ctx")
            kept_ids = {id(x) for x in kept}
            for j in range(a + 1, b):
                if id(points[j]) in kept_ids:
                    chosen.add(j)

    return [points[i] for i in sorted(chosen)]


def extract_sparkline(
    raw_main: dict[str, Any] | None,
    child_raws: list[dict[str, Any]] | None = None,
    live_ctx: int = 0,
    ctx_max: int = 512_000,
    n_pts: int = 24,
) -> tuple[list[int], list[int]]:
    """Build compact 0-anchored 24-point mini sparklines for cumulative burn and context pressure."""
    events = (raw_main or {}).get("events") or []
    if not events and live_ctx <= 0:
        return [0, 0], [0, 0]

    cum_vals: list[float] = [0.0]
    ctx_vals: list[float] = [0.0]

    sub_pts: list[tuple[float, int]] = []
    if child_raws:
        for cr in child_raws:
            for ev in cr.get("events") or []:
                sub_pts.append((ev["t"], ev["in"] + ev["out"]))
        sub_pts.sort(key=lambda x: x[0])

    sub_idx = 0
    sub_cum = 0
    main_cum = 0
    raw_series: list[tuple[float, float]] = []
    for ev in events:
        main_cum += ev["in"] + ev["out"]
        while sub_idx < len(sub_pts) and sub_pts[sub_idx][0] <= ev["t"]:
            sub_cum += sub_pts[sub_idx][1]
            sub_idx += 1
        raw_series.append((float(main_cum + sub_cum), float(ev["ctx"])))
    while sub_idx < len(sub_pts):
        sub_cum += sub_pts[sub_idx][1]
        sub_idx += 1
    if raw_series:
        raw_series[-1] = (float(main_cum + sub_cum), raw_series[-1][1])

    if live_ctx > 0:
        last_ctx = raw_series[-1][1] if raw_series else 0.0
        last_cum = raw_series[-1][0] if raw_series else 0.0
        if not raw_series or live_ctx != last_ctx:
            raw_series.append((last_cum + max(0.0, live_ctx - last_ctx), float(live_ctx)))

    slots = max(1, n_pts - 1)
    if len(raw_series) <= slots:
        picked = raw_series
    else:
        picked = [
            raw_series[min(len(raw_series) - 1, round(i * (len(raw_series) - 1) / max(1, slots - 1)))]
            for i in range(slots)
        ]

    for c_v, x_v in picked:
        cum_vals.append(c_v)
        ctx_vals.append(x_v)

    max_cum = max(1.0, max(cum_vals))
    max_ctx = max(1.0, float(ctx_max), max(ctx_vals))
    spark_cum = [min(100, max(0, round((v / max_cum) * 100))) for v in cum_vals]
    spark_ctx = [min(100, max(0, round((v / max_ctx) * 100))) for v in ctx_vals]
    return spark_cum, spark_ctx
