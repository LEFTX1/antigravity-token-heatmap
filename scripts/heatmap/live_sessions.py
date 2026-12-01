"""Real-time running conversation index, multi-dimensional ranking, and sparkline telemetry."""

from __future__ import annotations

import glob
import os
import time
from datetime import datetime
from typing import Any

from . import constants
from .curve_analytics import compute_trailing_rate, extract_sparkline
from .live_state import fetch_live_runtime_index, infer_max_context_tokens
from .metadata import (
    calc_model_usd,
    canonical_model,
    find_root_parent,
    load_conv_meta,
    resolve_conv_title,
    resolve_conv_workspace,
)
from .parser import parse_transcript
from .session_curve import (
    _parse_raw_curve_file,
    build_session_curve,
    find_transcript_path,
)
from .storage import _MEM_CACHE, get_data_dir, load_disk_cache


def _discover_transcripts() -> dict[str, tuple[str, os.stat_result]]:
    """Discover deduplicated {conv_id: (path, stat)} across APP_DATA_ROOTS."""
    found: dict[str, tuple[str, os.stat_result]] = {}
    for root in constants.APP_DATA_ROOTS:
        pattern = os.path.join(root, "brain", "*", ".system_generated", "logs", "transcript.jsonl")
        for fp in glob.glob(pattern):
            cid = os.path.basename(os.path.dirname(os.path.dirname(os.path.dirname(fp))))
            if cid in found:
                continue
            try:
                found[cid] = (fp, os.stat(fp))
            except OSError:
                continue
    return found


def _build_children_map(parent_map: dict[str, str], child_cids: set[str]) -> dict[str, list[str]]:
    children_by_root: dict[str, list[str]] = {}
    for cid in child_cids:
        root_cid = find_root_parent(cid, parent_map, child_cids)
        if root_cid and root_cid != cid:
            children_by_root.setdefault(root_cid, []).append(cid)
    return children_by_root


def _quick_row_from_disk_cache(
    cid: str,
    fp: str,
    st: os.stat_result,
    cached: dict[str, Any] | None,
    titles: dict[str, str],
    conv_workspaces: dict[str, str],
    child_ids: list[str],
    disk_cache: dict[str, Any],
    paths_map: dict[str, tuple[str, os.stat_result]],
    rt_info: dict[str, Any] | None,
    live_snap: dict[str, Any] | None,
    include_subagents: bool,
    now: float,
) -> dict[str, Any] | None:
    """Build lightweight row metrics from disk cache without re-parsing large untouched transcripts."""
    parsed = cached
    if not parsed or parsed.get("mtime") != st.st_mtime or parsed.get("size") != st.st_size or parsed.get("v9") != constants.CACHE_VERSION:
        # Use incremental curve parser for active/changed files, or standard parser for cache compatibility
        raw_curve = _parse_raw_curve_file(fp)
        if not raw_curve:
            return None
        return _row_from_raw_curve(
            cid, raw_curve, st, titles, conv_workspaces, child_ids, paths_map,
            rt_info, live_snap, include_subagents, now,
        )

    models_dict = parsed.get("models") or {}
    main_in = main_ca = main_out = 0
    main_usd = 0.0
    cm_fresh: dict[str, int] = {}
    for mid, (c, inp, ca, out) in models_dict.items():
        canon_id, _, _ = canonical_model(mid)
        main_in += inp
        main_ca += ca
        main_out += out
        _, act_u, _ = calc_model_usd(canon_id, inp, ca, out)
        main_usd += act_u
        cm_fresh[canon_id] = cm_fresh.get(canon_id, 0) + inp + out

    sub_in = sub_ca = sub_out = sub_calls = sub_cnt = 0
    sub_usd = 0.0
    for ch_id in child_ids:
        ch_entry = paths_map.get(ch_id)
        if not ch_entry:
            continue
        ch_fp, ch_st = ch_entry
        ch_cached = disk_cache.get(ch_fp)
        if not ch_cached or ch_cached.get("mtime") != ch_st.st_mtime or ch_cached.get("size") != ch_st.st_size:
            ch_cached = parse_transcript(ch_fp)
        if not ch_cached or not ch_cached.get("models"):
            continue
        sub_cnt += 1
        sub_calls += int(ch_cached.get("conv_calls") or 0)
        for mid, (_, inp, ca, out) in (ch_cached.get("models") or {}).items():
            canon_id, _, _ = canonical_model(mid)
            sub_in += inp
            sub_ca += ca
            sub_out += out
            _, act_u, _ = calc_model_usd(canon_id, inp, ca, out)
            sub_usd += act_u

    main_fresh = main_in + main_out
    sub_fresh = sub_in + sub_out
    if main_fresh == 0 and sub_fresh == 0 and not live_snap:
        return None

    eff_in = main_in + (sub_in if include_subagents else 0)
    eff_ca = main_ca + (sub_ca if include_subagents else 0)
    eff_out = main_out + (sub_out if include_subagents else 0)
    eff_fresh = main_fresh + (sub_fresh if include_subagents else 0)
    eff_usd = main_usd + (sub_usd if include_subagents else 0.0)
    calls = int(parsed.get("conv_calls") or 0) + (sub_calls if include_subagents else 0)
    top_model = max(cm_fresh.items(), key=lambda kv: kv[1])[0] if cm_fresh else "orchestrator-neon"

    raw_title = (rt_info or {}).get("title") or resolve_conv_title(cid, parsed, False, titles)
    ws_name = (rt_info or {}).get("workspace") or resolve_conv_workspace(conv_workspaces.get(cid) or "", parsed)
    active_sec = float(parsed.get("total_flow_sec") or 0.0)
    avg_rate = round(eff_fresh / max(0.25, active_sec / 60.0)) if eff_fresh > 0 else 0
    peak_ctx = int(parsed.get("max_ctx") or 0)
    ctx_cur = int((live_snap or {}).get("ctxUsed") or 0) or peak_ctx
    ctx_max = int((live_snap or {}).get("ctxMax") or 0) or infer_max_context_tokens(top_model, max(peak_ctx, ctx_cur))
    max_step_fresh = int(parsed.get("max_single_in") or 0) + int(parsed.get("max_single_out") or 0)
    last_ts = max(float((rt_info or {}).get("lastModifiedTs") or 0.0), float(st.st_mtime))
    birth_ts = float((rt_info or {}).get("createdTs") or 0.0)
    if birth_ts <= 0:
        fd = parsed.get("first_day") or ""
        if fd:
            try:
                birth_ts = datetime.strptime(fd, "%Y-%m-%d").timestamp()
            except Exception:
                birth_ts = last_ts

    run_state = (rt_info or {}).get("runState") or "idle"
    return {
        "id": cid,
        "title": raw_title,
        "workspace": ws_name,
        "runState": run_state,
        "hasBgTask": bool((rt_info or {}).get("hasBgTask")),
        "bgTaskSummary": ((rt_info or {}).get("bgTasks") or [{}])[0].get("summary", "") if (rt_info or {}).get("bgTasks") else "",
        "activeChild": bool((rt_info or {}).get("activeChild")),
        "topModel": top_model,
        "birthTs": round(birth_ts, 2),
        "lastTs": round(last_ts, 2),
        "activeSec": round(active_sec),
        "calls": calls,
        "userPrompts": int(parsed.get("user_prompts") or 0),
        "checkpoints": int(parsed.get("checkpoints") or 0),
        "fresh": eff_fresh,
        "mainFresh": main_fresh,
        "subFresh": sub_fresh,
        "subConvsCount": sub_cnt,
        "input": eff_in,
        "cache": eff_ca,
        "output": eff_out,
        "total": eff_in + eff_ca + eff_out,
        "estUsd": round(eff_usd, 2),
        "burnRatePerMin": avg_rate,
        "liveRatePerMin": 0,
        "avgRatePerMin": avg_rate,
        "maxSurge": max_step_fresh,
        "ctxCurrent": ctx_cur,
        "ctxMax": ctx_max,
        "ctxPct": round((ctx_cur / max(1, ctx_max)) * 100, 1) if ctx_cur > 0 else 0.0,
        "ctxPeak": peak_ctx,
        "ctxBirth": 0,
        "sparkCum": [],
        "sparkCtx": [],
        "_needsSpark": True,
    }


def _row_from_raw_curve(
    cid: str,
    raw_main: dict[str, Any],
    st: os.stat_result | None,
    titles: dict[str, str],
    conv_workspaces: dict[str, str],
    child_ids: list[str],
    paths_map: dict[str, tuple[str, os.stat_result]],
    rt_info: dict[str, Any] | None,
    live_snap: dict[str, Any] | None,
    include_subagents: bool,
    now: float,
) -> dict[str, Any]:
    """Build full live-precision row metrics + 24-pt sparklines using incremental tail parser."""
    events = raw_main.get("events") or []
    main_in = int(raw_main.get("cum_in") or 0)
    main_ca = int(raw_main.get("cum_ca") or 0)
    main_out = int(raw_main.get("cum_out") or 0)
    main_fresh = main_in + main_out
    main_usd = float(raw_main.get("cum_usd") or 0.0)
    calls = int(raw_main.get("calls") or 0)
    last_model = raw_main.get("last_model") or "orchestrator-neon"

    child_raws: list[dict[str, Any]] = []
    sub_in = sub_ca = sub_out = sub_calls = sub_cnt = 0
    sub_usd = 0.0
    for ch_id in child_ids:
        ch_entry = paths_map.get(ch_id)
        if not ch_entry:
            continue
        ch_raw = _parse_raw_curve_file(ch_entry[0])
        if not ch_raw or not (ch_raw.get("calls") or ch_raw.get("events")):
            continue
        child_raws.append(ch_raw)
        sub_cnt += 1
        sub_calls += int(ch_raw.get("calls") or 0)
        sub_in += int(ch_raw.get("cum_in") or 0)
        sub_ca += int(ch_raw.get("cum_ca") or 0)
        sub_out += int(ch_raw.get("cum_out") or 0)
        sub_usd += float(ch_raw.get("cum_usd") or 0.0)

    sub_fresh = sub_in + sub_out
    eff_in = main_in + (sub_in if include_subagents else 0)
    eff_ca = main_ca + (sub_ca if include_subagents else 0)
    eff_out = main_out + (sub_out if include_subagents else 0)
    eff_fresh = main_fresh + (sub_fresh if include_subagents else 0)
    eff_usd = main_usd + (sub_usd if include_subagents else 0.0)
    tot_calls = calls + (sub_calls if include_subagents else 0)

    latest_disk_ctx = events[-1]["ctx"] if events else 0
    peak_ctx = int(raw_main.get("peak_ctx") or 0)
    ctx_birth = int(raw_main.get("ctx_birth") or 0)
    live_ctx = int((live_snap or {}).get("ctxUsed") or 0)
    ctx_cur = live_ctx if live_ctx > 0 else latest_disk_ctx
    if live_ctx > latest_disk_ctx and live_ctx > 0:
        eff_fresh += max(0, live_ctx - latest_disk_ctx)
        if ctx_birth <= 0:
            ctx_birth = live_ctx
    peak_ctx = max(peak_ctx, ctx_cur)
    ctx_max = int((live_snap or {}).get("ctxMax") or 0) or infer_max_context_tokens(last_model, peak_ctx)

    live_rate, avg_rate = compute_trailing_rate(events, now)
    run_state = (rt_info or {}).get("runState") or "idle"
    burn_rate = live_rate if (run_state != "idle" and live_rate > 0) else (live_rate or avg_rate)
    turns_dict = raw_main.get("turns") or {}
    max_turn_fresh = max((int(t.get("fresh") or 0) for t in turns_dict.values()), default=0)
    max_step_fresh = max((e["in"] + e["out"] for e in events), default=0)
    max_surge = max(max_turn_fresh, max_step_fresh)

    birth_ts = float(raw_main.get("birth_ts") or 0.0) or float((rt_info or {}).get("createdTs") or 0.0) or now
    last_ts = max(
        float(raw_main.get("last_ts") or 0.0),
        float((rt_info or {}).get("lastModifiedTs") or 0.0),
        float(st.st_mtime) if st else 0.0,
    )

    spark_cum, spark_ctx = extract_sparkline(
        raw_main,
        child_raws if include_subagents else None,
        live_ctx=live_ctx,
        ctx_max=ctx_max,
    )

    title_raw = (rt_info or {}).get("title") or resolve_conv_title(cid, raw_main, False, titles)
    ws_name = (rt_info or {}).get("workspace") or conv_workspaces.get(cid) or "通用探索与临时会话"
    return {
        "id": cid,
        "title": title_raw,
        "workspace": ws_name,
        "runState": run_state,
        "hasBgTask": bool((rt_info or {}).get("hasBgTask")),
        "bgTaskSummary": ((rt_info or {}).get("bgTasks") or [{}])[0].get("summary", "") if (rt_info or {}).get("bgTasks") else "",
        "activeChild": bool((rt_info or {}).get("activeChild")),
        "topModel": last_model,
        "birthTs": round(birth_ts, 2),
        "lastTs": round(last_ts, 2),
        "activeSec": round(float(raw_main.get("active_sec") or 0.0)),
        "calls": tot_calls,
        "userPrompts": int(raw_main.get("user_prompts") or 0),
        "checkpoints": int(raw_main.get("checkpoints") or 0),
        "fresh": eff_fresh,
        "mainFresh": main_fresh,
        "subFresh": sub_fresh,
        "subConvsCount": sub_cnt,
        "input": eff_in,
        "cache": eff_ca,
        "output": eff_out,
        "total": eff_in + eff_ca + eff_out,
        "estUsd": round(eff_usd, 2),
        "burnRatePerMin": burn_rate,
        "liveRatePerMin": live_rate,
        "avgRatePerMin": avg_rate,
        "maxSurge": max_surge,
        "ctxCurrent": ctx_cur,
        "ctxMax": ctx_max,
        "ctxPct": round((ctx_cur / max(1, ctx_max)) * 100, 1) if ctx_cur > 0 else 0.0,
        "ctxPeak": peak_ctx,
        "ctxBirth": ctx_birth,
        "sparkCum": spark_cum,
        "sparkCtx": spark_ctx,
        "_needsSpark": False,
    }


def _sort_key_fn(sort_by: str):
    if sort_by == "rate":
        return lambda r: (r.get("burnRatePerMin", 0), r.get("fresh", 0))
    if sort_by == "ctx":
        return lambda r: (r.get("ctxPct", 0.0), r.get("ctxCurrent", 0))
    if sort_by == "surge":
        return lambda r: (r.get("maxSurge", 0), r.get("burnRatePerMin", 0))
    if sort_by == "usd":
        return lambda r: (r.get("estUsd", 0.0), r.get("fresh", 0))
    if sort_by == "calls":
        return lambda r: (r.get("calls", 0), r.get("fresh", 0))
    if sort_by == "recent":
        return lambda r: (r.get("lastTs", 0.0), r.get("fresh", 0))
    return lambda r: (r.get("fresh", 0), r.get("total", 0))


def collect_live_sessions(
    data_dir: str | None = None,
    scope: str = "running",
    sort_by: str = "fresh",
    sort_dir: str = "desc",
    include_subagents: bool = True,
    selected_id: str = "",
    query: str = "",
    pin_running: bool = True,
    limit: int = 40,
) -> dict[str, Any]:
    """Assemble live running conversations, multi-dimensional ranking, sparklines, and selected curve."""
    now = time.time()
    dd = get_data_dir(data_dir)
    disk_cache = _MEM_CACHE.get("disk")
    if disk_cache is None:
        disk_cache = load_disk_cache(dd)
        _MEM_CACHE["disk"] = disk_cache

    titles, child_cids, conv_workspaces, parent_map, _ = load_conv_meta()
    children_by_root = _build_children_map(parent_map, child_cids)
    paths_map = _discover_transcripts()

    extra_probe = [selected_id] if selected_id else None
    rt_bundle = fetch_live_runtime_index(max_live_probe=12, extra_probe_ids=extra_probe)
    rt_map = rt_bundle["runtimeMap"]
    live_snaps = rt_bundle["liveSnapshots"]

    today_start = datetime.now().replace(hour=0, minute=0, second=0, microsecond=0).timestamp()
    all_main_ids = set(paths_map.keys()) - child_cids
    for cid, rt in rt_map.items():
        if rt.get("runState") != "idle":
            all_main_ids.add(cid)

    rows_all: list[dict[str, Any]] = []
    running_cnt = 0
    bg_cnt = 0
    today_cnt = 0

    for cid in all_main_ids:
        rt_info = rt_map.get(cid)
        live_snap = live_snaps.get(cid)
        run_state = (rt_info or {}).get("runState") or "idle"
        is_active = run_state != "idle"
        if is_active:
            running_cnt += 1
        if (rt_info or {}).get("hasBgTask"):
            bg_cnt += 1

        entry = paths_map.get(cid)
        ch_ids = children_by_root.get(cid, [])

        if is_active:
            if entry:
                raw_main = _parse_raw_curve_file(entry[0])
                if raw_main:
                    row = _row_from_raw_curve(
                        cid, raw_main, entry[1], titles, conv_workspaces, ch_ids, paths_map,
                        rt_info, live_snap, include_subagents, now,
                    )
                else:
                    row = None
            else:
                row = None

            if not row and rt_info:
                live_ctx = int((live_snap or {}).get("ctxUsed") or 0)
                ctx_max = int((live_snap or {}).get("ctxMax") or 0) or 512_000
                birth_t = float(rt_info.get("createdTs") or now)
                last_t = max(birth_t, float(rt_info.get("lastModifiedTs") or now))
                row = {
                    "id": cid,
                    "title": rt_info.get("title") or f"对话 {cid[:8]}",
                    "workspace": rt_info.get("workspace") or "实时会话",
                    "runState": run_state,
                    "hasBgTask": bool(rt_info.get("hasBgTask")),
                    "bgTaskSummary": (rt_info.get("bgTasks") or [{}])[0].get("summary", "") if rt_info.get("bgTasks") else "",
                    "activeChild": bool(rt_info.get("activeChild")),
                    "topModel": "orchestrator-neon",
                    "birthTs": round(birth_t, 2),
                    "lastTs": round(last_t, 2),
                    "activeSec": round(max(0.0, last_t - birth_t)),
                    "calls": int(rt_info.get("stepCount") or 0),
                    "userPrompts": 1,
                    "checkpoints": 0,
                    "fresh": live_ctx,
                    "mainFresh": live_ctx,
                    "subFresh": 0,
                    "subConvsCount": len(ch_ids),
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
                    "ctxPct": round((live_ctx / max(1, ctx_max)) * 100, 1) if live_ctx > 0 else 0.0,
                    "ctxPeak": live_ctx,
                    "ctxBirth": live_ctx,
                    "sparkCum": [0, 100] if live_ctx > 0 else [0, 0],
                    "sparkCtx": [0, min(100, round((live_ctx / max(1, ctx_max)) * 100))] if live_ctx > 0 else [0, 0],
                    "_needsSpark": False,
                }
        else:
            if not entry:
                continue
            fp, st = entry
            row = _quick_row_from_disk_cache(
                cid, fp, st, disk_cache.get(fp), titles, conv_workspaces, ch_ids,
                disk_cache, paths_map, rt_info, live_snap, include_subagents, now,
            )

        if not row:
            continue
        if row["lastTs"] >= today_start or is_active:
            today_cnt += 1
        rows_all.append(row)

    # Filter by requested scope & query
    eff_scope = scope if scope in ("running", "today", "recent", "all") else "running"
    # Auto-fallback display list if scope=='running' and 0 are currently running
    effective_view_scope = eff_scope
    if eff_scope == "running" and running_cnt == 0:
        effective_view_scope = "recent"

    if effective_view_scope == "running":
        filtered = [r for r in rows_all if r["runState"] != "idle"]
    elif effective_view_scope == "today":
        filtered = [r for r in rows_all if r["lastTs"] >= today_start or r["runState"] != "idle"]
    else:
        filtered = list(rows_all)

    q = str(query or "").strip().lower()
    if q:
        filtered = [
            r for r in filtered
            if q in f"{r['title']} {r['workspace']} {r['topModel']} {r['id']}".lower()
        ]

    # Sort with optional pin-running-first + directional primary metric
    key_fn = _sort_key_fn(sort_by)
    reverse = sort_dir != "asc"

    if pin_running and effective_view_scope != "running":
        active_part = [r for r in filtered if r["runState"] != "idle"]
        idle_part = [r for r in filtered if r["runState"] == "idle"]
        active_part.sort(key=key_fn, reverse=reverse)
        idle_part.sort(key=key_fn, reverse=reverse)
        ordered = active_part + idle_part
    else:
        filtered.sort(key=key_fn, reverse=reverse)
        ordered = filtered

    max_items = len(ordered) if effective_view_scope == "running" else max(1, min(100, int(limit or 40)))
    visible = ordered[:max_items]

    # Hydrate crisp 24-pt sparklines & exact burn rate ONLY for visible rows that came from disk cache
    spark_cache: dict[tuple[Any, ...], dict[str, Any]] = _MEM_CACHE.setdefault("spark_cache", {})
    for r in visible:
        if r.pop("_needsSpark", False):
            cid = r["id"]
            entry = paths_map.get(cid)
            if entry:
                st_m = entry[1]
                sc_key = (cid, st_m.st_mtime, st_m.st_size, bool(include_subagents), r["ctxCurrent"], r["ctxMax"])
                sc_hit = spark_cache.get(sc_key)
                if sc_hit:
                    r.update(sc_hit)
                    continue
                raw_m = _parse_raw_curve_file(entry[0])
                if raw_m:
                    ch_raws = []
                    if include_subagents:
                        for ch_id in children_by_root.get(cid, []):
                            ce = paths_map.get(ch_id)
                            if ce:
                                cr = _parse_raw_curve_file(ce[0])
                                if cr:
                                    ch_raws.append(cr)
                    sp_c, sp_x = extract_sparkline(raw_m, ch_raws, live_ctx=r["ctxCurrent"], ctx_max=r["ctxMax"])
                    live_r, avg_r = compute_trailing_rate(raw_m.get("events") or [], now)
                    t_vals = raw_m.get("turns") or {}
                    m_surge = max((int(t.get("fresh") or 0) for t in t_vals.values()), default=r.get("maxSurge", 0))
                    patch = {
                        "sparkCum": sp_c,
                        "sparkCtx": sp_x,
                        "liveRatePerMin": live_r,
                        "avgRatePerMin": avg_r,
                        "burnRatePerMin": live_r or avg_r,
                        "maxSurge": m_surge,
                    }
                    if raw_m.get("birth_ts"):
                        patch["birthTs"] = round(float(raw_m["birth_ts"]), 2)
                    if raw_m.get("ctx_birth"):
                        patch["ctxBirth"] = int(raw_m["ctx_birth"])
                    r.update(patch)
                    if len(spark_cache) >= 400:
                        spark_cache.pop(next(iter(spark_cache)))
                    spark_cache[sc_key] = patch

    for r in ordered:
        r.pop("_needsSpark", None)

    target_id = selected_id if any(r["id"] == selected_id for r in visible) else (visible[0]["id"] if visible else selected_id)
    selected_curve = None
    if target_id:
        rt_sel = rt_map.get(target_id)
        selected_curve = build_session_curve(
            target_id,
            child_ids=children_by_root.get(target_id, []),
            include_subagents=include_subagents,
            live_snapshot=live_snaps.get(target_id),
            created_ts_hint=float((rt_sel or {}).get("createdTs") or 0.0),
            now_ts=now,
        )
        if selected_curve:
            sel_row = next((r for r in visible if r["id"] == target_id), None)
            if sel_row:
                selected_curve["title"] = sel_row["title"]
                selected_curve["workspace"] = sel_row["workspace"]
                selected_curve["runState"] = sel_row["runState"]
                selected_curve["hasBgTask"] = sel_row["hasBgTask"]
                selected_curve["bgTaskSummary"] = sel_row["bgTaskSummary"]
                selected_curve["topModel"] = sel_row["topModel"]
                selected_curve["estUsd"] = sel_row["estUsd"]

    return {
        "connected": rt_bundle["connected"],
        "serverTime": round(now, 2),
        "requestedScope": eff_scope,
        "effectiveScope": effective_view_scope,
        "sortBy": sort_by,
        "sortDir": "asc" if sort_dir == "asc" else "desc",
        "includeSubagents": bool(include_subagents),
        "pinRunning": bool(pin_running),
        "counts": {
            "running": running_cnt,
            "bgTasks": bg_cnt,
            "today": today_cnt,
            "total": len(rows_all),
            "filtered": len(ordered),
        },
        "selectedId": target_id,
        "sessions": visible,
        "selectedCurve": selected_curve,
    }


def get_single_session_curve(
    conv_id: str,
    include_subagents: bool = True,
    start_step: int | None = None,
    end_step: int | None = None,
) -> dict[str, Any] | None:
    """Return full birth-to-now (or step-windowed) token curve for any validated conversation ID."""
    fp = find_transcript_path(conv_id)
    _, child_cids, conv_workspaces, parent_map, _ = load_conv_meta()
    children_by_root = _build_children_map(parent_map, child_cids)
    rt_bundle = fetch_live_runtime_index(max_live_probe=4, extra_probe_ids=[conv_id])
    rt_info = rt_bundle["runtimeMap"].get(conv_id)
    live_snap = rt_bundle["liveSnapshots"].get(conv_id)
    if not fp and not live_snap:
        return None
    curve = build_session_curve(
        conv_id,
        child_ids=children_by_root.get(conv_id, []),
        include_subagents=include_subagents,
        live_snapshot=live_snap,
        created_ts_hint=float((rt_info or {}).get("createdTs") or 0.0),
        start_step=start_step,
        end_step=end_step,
    )
    if not curve:
        return None
    titles, _, _, _, _ = load_conv_meta()
    raw_main = _parse_raw_curve_file(fp) if fp else {}
    curve["title"] = (rt_info or {}).get("title") or resolve_conv_title(conv_id, raw_main or {}, conv_id in child_cids, titles)
    curve["workspace"] = (rt_info or {}).get("workspace") or conv_workspaces.get(conv_id) or "默认工作区"
    curve["runState"] = (rt_info or {}).get("runState") or "idle"
    curve["hasBgTask"] = bool((rt_info or {}).get("hasBgTask"))
    curve["topModel"] = (raw_main or {}).get("last_model") or "orchestrator-neon"
    return curve
