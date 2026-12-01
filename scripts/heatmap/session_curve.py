"""Incremental birth-anchored token curve extractor with prompt turn attribution and zoom windowing."""

from __future__ import annotations

import json
import os
import re
import time
from typing import Any

from . import constants
from .curve_analytics import (
    annotate_surges_and_turns,
    compute_compaction_eta,
    compute_trailing_rate,
    downsample_curve_points,
)
from .live_state import infer_max_context_tokens, parse_iso_epoch
from .metadata import (
    calc_model_usd,
    canonical_model,
    clean_user_prompt_body,
    clean_user_prompt_snippet,
)
from .storage import _MEM_CACHE

_CONV_ID_RE = re.compile(r"^[A-Za-z0-9_-]{6,64}$")
_MAX_RAW_CACHE_FILES = 64


def find_transcript_path(conv_id: str) -> str:
    """Resolve validated transcript.jsonl path across APP_DATA_ROOTS."""
    cid = str(conv_id or "").strip()
    if not cid or not _CONV_ID_RE.fullmatch(cid):
        return ""
    for root in constants.APP_DATA_ROOTS:
        cand = os.path.join(root, "brain", cid, ".system_generated", "logs", "transcript.jsonl")
        if os.path.isfile(cand):
            return cand
    return ""


def _parse_iso_fast(ts_s: str, fallback: float) -> float:
    if not ts_s:
        return fallback
    val = parse_iso_epoch(ts_s)
    return val if val > 0 else fallback


def _parse_raw_curve_file(fp: str) -> dict[str, Any] | None:
    """Incrementally parse transcript.jsonl into ordered step events and causal prompt turns."""
    try:
        st = os.stat(fp)
    except OSError:
        return None

    cache: dict[str, dict[str, Any]] = _MEM_CACHE.setdefault("raw_curve_files", {})
    entry = cache.get(fp)

    if entry and entry["size"] == st.st_size and entry["mtime"] == st.st_mtime and "turns" in entry:
        return entry

    if not entry or st.st_size < entry["offset"] or "turns" not in entry:
        entry = {
            "path": fp,
            "offset": 0,
            "size": 0,
            "mtime": 0.0,
            "birth_ts": 0.0,
            "first_prompt": "",
            "last_model": "orchestrator-neon",
            "last_model_raw": "",
            "prev_step_model": "",
            "last_step_idx": -1,
            "last_ts": 0.0,
            "last_model_ts": 0.0,
            "prev_active_dt": 0.0,
            "active_sec": 0.0,
            "cum_in": 0,
            "cum_ca": 0,
            "cum_out": 0,
            "cum_usd": 0.0,
            "cum_wo_usd": 0.0,
            "peak_ctx": 0,
            "ctx_birth": 0,
            "prev_ctx": 0,
            "checkpoints": 0,
            "user_prompts": 0,
            "cur_turn_id": 0,
            "calls": 0,
            "pending_ckpt": False,
            "pending_ckpt_ctx": 0,
            "pending_prompt": "",
            "turns": {},
            "events": [],
        }

    start_off = entry["offset"]
    try:
        with open(fp, "rb") as f:
            if start_off > 0:
                f.seek(start_off)
            chunk = f.read()
    except OSError:
        return None

    if chunk:
        last_nl = chunk.rfind(b"\n")
        if last_nl >= 0:
            complete_bytes = chunk[: last_nl + 1]
            consumed = last_nl + 1
        else:
            try:
                json.loads(chunk.decode("utf-8", errors="ignore"))
                complete_bytes = chunk
                consumed = len(chunk)
            except Exception:
                complete_bytes = b""
                consumed = 0

        if consumed > 0:
            text = complete_bytes.decode("utf-8", errors="ignore")
            turns: dict[int, dict[str, Any]] = entry["turns"]
            for line in text.splitlines():
                line = line.strip()
                if not line:
                    continue
                try:
                    d = json.loads(line)
                except Exception:
                    continue
                if not isinstance(d, dict):
                    continue

                ev_ts = _parse_iso_fast(d.get("created_at") or "", st.st_mtime)
                if entry["birth_ts"] <= 0 and ev_ts > 0:
                    entry["birth_ts"] = ev_ts
                if ev_ts > entry["last_ts"]:
                    entry["last_ts"] = ev_ts

                raw_step = d.get("step_index")
                step_idx = int(raw_step) if isinstance(raw_step, (int, float)) else (entry["last_step_idx"] + 1)
                if step_idx > entry["last_step_idx"]:
                    entry["last_step_idx"] = step_idx

                if d.get("model"):
                    entry["last_model_raw"] = str(d["model"])
                    canon_m, _, _ = canonical_model(entry["last_model_raw"])
                    entry["last_model"] = canon_m

                typ = d.get("type") or ""
                src = d.get("source") or ""

                if typ == "CHECKPOINT":
                    entry["checkpoints"] += 1
                    entry["pending_ckpt"] = True
                    entry["pending_ckpt_ctx"] = entry["prev_ctx"]
                    continue

                if src == "USER_EXPLICIT" or typ == "USER_INPUT":
                    txt = str(d.get("content") or "").strip()
                    body = clean_user_prompt_body(txt)
                    snip = clean_user_prompt_snippet(txt)
                    if body:
                        entry["user_prompts"] += 1
                        entry["prev_active_dt"] = ev_ts
                        tid = entry["user_prompts"]
                        entry["cur_turn_id"] = tid
                        turns[tid] = {
                            "id": tid,
                            "t": ev_ts,
                            "start_step": step_idx,
                            "end_step": step_idx,
                            "prompt": body[:120],
                            "fresh": 0,
                            "out": 0,
                            "usd": 0.0,
                            "steps": 0,
                            "active_sec": 0.0,
                            "last_t": ev_ts,
                        }
                    if snip and not entry["first_prompt"]:
                        entry["first_prompt"] = snip
                    if snip:
                        entry["pending_prompt"] = snip[:32]
                    continue

                in_t = int(d.get("input_tokens") or 0)
                ca_t = int(d.get("cache_read_tokens") or 0)
                ou_t = int(d.get("output_tokens") or 0)
                if not (in_t or ca_t or ou_t):
                    continue

                step_gap = 0.0
                if entry["prev_active_dt"] > 0:
                    gap = ev_ts - entry["prev_active_dt"]
                    if 0 < gap <= 360.0:
                        entry["active_sec"] += gap
                        step_gap = gap
                elif entry["last_model_ts"] > 0:
                    gap = ev_ts - entry["last_model_ts"]
                    if 0 < gap <= 360.0:
                        entry["active_sec"] += gap
                        step_gap = gap
                entry["prev_active_dt"] = ev_ts
                entry["last_model_ts"] = ev_ts

                canon_id, _, _ = canonical_model(d.get("model") or entry["last_model_raw"])
                is_model_switch = bool(entry["prev_step_model"] and entry["prev_step_model"] != canon_id)
                entry["prev_step_model"] = canon_id
                entry["last_model"] = canon_id

                wo_u, act_u, _ = calc_model_usd(canon_id, in_t, ca_t, ou_t)
                entry["calls"] += 1
                entry["cum_in"] += in_t
                entry["cum_ca"] += ca_t
                entry["cum_out"] += ou_t
                entry["cum_usd"] += act_u
                entry["cum_wo_usd"] += wo_u

                ctx_sz = in_t + ca_t
                if entry["calls"] == 1 and ctx_sz > 0:
                    entry["ctx_birth"] = ctx_sz
                if ctx_sz > entry["peak_ctx"]:
                    entry["peak_ctx"] = ctx_sz

                reclaimed = 0
                if entry["pending_ckpt"] and entry["pending_ckpt_ctx"] > ctx_sz:
                    reclaimed = entry["pending_ckpt_ctx"] - ctx_sz
                entry["prev_ctx"] = ctx_sz

                is_cache_miss = bool(entry["calls"] > 1 and ca_t == 0 and in_t >= 25_000)

                cur_tid = entry["cur_turn_id"]
                if cur_tid not in turns:
                    turns[cur_tid] = {
                        "id": cur_tid,
                        "t": ev_ts,
                        "start_step": step_idx,
                        "end_step": step_idx,
                        "prompt": entry["first_prompt"] or "对话初始化启动",
                        "fresh": 0,
                        "out": 0,
                        "usd": 0.0,
                        "steps": 0,
                        "active_sec": 0.0,
                        "last_t": ev_ts,
                    }
                tr = turns[cur_tid]
                tr["fresh"] += in_t + ou_t
                tr["out"] += ou_t
                tr["usd"] += act_u
                tr["steps"] += 1
                tr["end_step"] = step_idx
                if step_gap > 0:
                    tr["active_sec"] += step_gap
                tr["last_t"] = ev_ts

                note = ""
                if entry["pending_ckpt"]:
                    note = "压缩重建"
                elif is_cache_miss:
                    note = "缓存失效重算"
                elif is_model_switch:
                    note = f"切换至 {canon_id}"
                elif entry["pending_prompt"]:
                    note = entry["pending_prompt"]

                entry["events"].append(
                    {
                        "s": step_idx,
                        "t": ev_ts,
                        "in": in_t,
                        "ca": ca_t,
                        "out": ou_t,
                        "ctx": ctx_sz,
                        "usd": act_u,
                        "m": canon_id,
                        "tid": cur_tid,
                        "ckpt": bool(entry["pending_ckpt"]),
                        "rec": reclaimed,
                        "miss": is_cache_miss,
                        "msw": is_model_switch,
                        "note": note,
                    }
                )
                entry["pending_ckpt"] = False
                entry["pending_ckpt_ctx"] = 0
                entry["pending_prompt"] = ""

            entry["offset"] = start_off + consumed

    entry["size"] = st.st_size
    entry["mtime"] = st.st_mtime

    if fp not in cache and len(cache) >= _MAX_RAW_CACHE_FILES:
        cache.pop(next(iter(cache)))
    cache[fp] = entry
    return entry


def build_session_curve(
    conv_id: str,
    child_ids: list[str] | None = None,
    include_subagents: bool = True,
    live_snapshot: dict[str, Any] | None = None,
    created_ts_hint: float = 0.0,
    now_ts: float | None = None,
    start_step: int | None = None,
    end_step: int | None = None,
) -> dict[str, Any] | None:
    """Assemble full birth-to-now (or zoomed step window) token curve with causal surge attribution."""
    now = now_ts if now_ts is not None else time.time()
    fp = find_transcript_path(conv_id)
    raw_main = _parse_raw_curve_file(fp) if fp else None
    if not raw_main and not (live_snapshot and live_snapshot.get("ctxUsed")):
        return None

    events = list((raw_main or {}).get("events") or [])
    turns = dict((raw_main or {}).get("turns") or {})
    sub_events: list[dict[str, Any]] = []
    if include_subagents and child_ids:
        for ch_id in child_ids:
            ch_fp = find_transcript_path(ch_id)
            ch_raw = _parse_raw_curve_file(ch_fp) if ch_fp else None
            if ch_raw and ch_raw.get("events"):
                sub_events.extend(ch_raw["events"])
        sub_events.sort(key=lambda e: e["t"])

    birth_ts = (raw_main or {}).get("birth_ts") or 0.0
    if birth_ts <= 0:
        birth_ts = created_ts_hint or (events[0]["t"] - 1.0 if events else now)

    last_model = (raw_main or {}).get("last_model") or "orchestrator-neon"
    first_model = events[0]["m"] if events else last_model

    full_pts: list[dict[str, Any]] = [
        {
            "s": 0,
            "t": round(birth_ts, 2),
            "k": "B",
            "in": 0,
            "ca": 0,
            "out": 0,
            "ctx": 0,
            "cf": 0,
            "mf": 0,
            "co": 0,
            "ct": 0,
            "cu": 0.0,
            "mu": 0.0,
            "r": 0,
            "m": first_model,
            "tid": 0,
            "ckpt": False,
            "rec": 0,
            "miss": False,
            "msw": False,
            "note": "对话诞生 · 初始线",
        }
    ]

    main_fresh = main_out = main_tot = 0
    main_usd = 0.0
    sub_fresh = sub_out = sub_tot = 0
    sub_usd = 0.0
    sub_idx = 0

    for idx_m, ev in enumerate(events):
        ev_t = ev["t"]
        while sub_idx < len(sub_events) and sub_events[sub_idx]["t"] <= ev_t:
            se = sub_events[sub_idx]
            sub_fresh += se["in"] + se["out"]
            sub_out += se["out"]
            sub_tot += se["in"] + se["ca"] + se["out"]
            sub_usd += se["usd"]
            sub_idx += 1

        main_fresh += ev["in"] + ev["out"]
        main_out += ev["out"]
        main_tot += ev["in"] + ev["ca"] + ev["out"]
        main_usd += ev["usd"]

        w_start = max(0, idx_m - 2)
        w_evs = events[w_start : idx_m + 1]
        w_fresh = sum(x["in"] + x["out"] for x in w_evs)
        w_span = max(15.0, ev_t - w_evs[0]["t"])
        step_rate = round(w_fresh / (w_span / 60.0))

        full_pts.append(
            {
                "s": ev["s"],
                "t": round(ev_t, 2),
                "k": "M",
                "in": ev["in"],
                "ca": ev["ca"],
                "out": ev["out"],
                "ctx": ev["ctx"],
                "cf": main_fresh + sub_fresh,
                "mf": main_fresh,
                "co": main_out + sub_out,
                "ct": main_tot + sub_tot,
                "cu": round(main_usd + sub_usd, 3),
                "mu": round(main_usd, 3),
                "r": step_rate,
                "m": ev["m"],
                "tid": ev.get("tid", 0),
                "ckpt": ev["ckpt"],
                "rec": ev.get("rec", 0),
                "miss": ev.get("miss", False),
                "msw": ev.get("msw", False),
                "note": ev["note"],
            }
        )

    if sub_idx < len(sub_events):
        tail_sub = sub_events[sub_idx:]
        for se in tail_sub:
            sub_fresh += se["in"] + se["out"]
            sub_out += se["out"]
            sub_tot += se["in"] + se["ca"] + se["out"]
            sub_usd += se["usd"]
        last_ev_ctx = full_pts[-1]["ctx"]
        full_pts.append(
            {
                "s": full_pts[-1]["s"] + 1,
                "t": round(tail_sub[-1]["t"], 2),
                "k": "S",
                "in": sum(x["in"] for x in tail_sub),
                "ca": 0,
                "out": sum(x["out"] for x in tail_sub),
                "ctx": last_ev_ctx,
                "cf": main_fresh + sub_fresh,
                "mf": main_fresh,
                "co": main_out + sub_out,
                "ct": main_tot + sub_tot,
                "cu": round(main_usd + sub_usd, 3),
                "mu": round(main_usd, 3),
                "r": full_pts[-1]["r"],
                "m": last_model,
                "tid": full_pts[-1]["tid"],
                "ckpt": False,
                "rec": 0,
                "miss": False,
                "msw": False,
                "note": f"子代理归集 ({len(tail_sub)} 步)",
            }
        )

    live_rate, avg_rate = compute_trailing_rate(events, now)
    latest_ctx = events[-1]["ctx"] if events else 0
    peak_ctx = (raw_main or {}).get("peak_ctx") or 0
    ctx_birth = (raw_main or {}).get("ctx_birth") or 0

    live_ctx = int((live_snapshot or {}).get("ctxUsed") or 0)
    live_max = int((live_snapshot or {}).get("ctxMax") or 0)
    live_step = int((live_snapshot or {}).get("ctxStepIndex") or (live_snapshot or {}).get("stepCount") or 0)
    last_disk_step = (raw_main or {}).get("last_step_idx", -1)

    has_live_tip = bool(live_ctx > 0 and (not events or live_step > last_disk_step or live_ctx > latest_ctx + 64))
    if has_live_tip:
        delta_in = max(0, live_ctx - latest_ctx)
        if ctx_birth <= 0:
            ctx_birth = live_ctx
        if live_ctx > peak_ctx:
            peak_ctx = live_ctx
        latest_ctx = live_ctx
        full_pts.append(
            {
                "s": max(live_step, full_pts[-1]["s"] + 1),
                "t": round(now, 2),
                "k": "L",
                "in": delta_in,
                "ca": min(live_ctx, full_pts[-1]["ctx"]),
                "out": 0,
                "ctx": live_ctx,
                "cf": main_fresh + sub_fresh + delta_in,
                "mf": main_fresh + delta_in,
                "co": main_out + sub_out,
                "ct": main_tot + sub_tot + live_ctx,
                "cu": round(main_usd + sub_usd, 3),
                "mu": round(main_usd, 3),
                "r": live_rate or avg_rate,
                "m": last_model,
                "tid": (raw_main or {}).get("cur_turn_id", 0),
                "ckpt": False,
                "rec": 0,
                "miss": False,
                "msw": False,
                "note": "实时推演中",
            }
        )

    top_prompts, prompts_map = annotate_surges_and_turns(full_pts, turns, main_fresh)

    # Optional microscope step-range slicing for deep zoom on huge sessions
    sliced = full_pts
    is_zoom_slice = False
    if start_step is not None or end_step is not None:
        s_lo = int(start_step) if start_step is not None else -1
        s_hi = int(end_step) if end_step is not None else 10**9
        idx_hits = [i for i, p in enumerate(full_pts) if s_lo <= int(p.get("s", 0)) <= s_hi]
        if idx_hits:
            i0 = max(0, idx_hits[0] - 1)
            i1 = min(len(full_pts), idx_hits[-1] + 2)
            sliced = full_pts[i0:i1]
            is_zoom_slice = len(sliced) < len(full_pts)

    ctx_max = live_max or infer_max_context_tokens(last_model, peak_ctx)
    compressed = downsample_curve_points(sliced, max_points=180)

    # Keep only turn prompt entries referenced by compressed points or top_prompts
    used_tids = {str(p.get("tid", 0)) for p in compressed} | {str(tp["id"]) for tp in top_prompts}
    trimmed_prompts = {k: v for k, v in prompts_map.items() if k in used_tids}

    peak_rate = max((p["r"] for p in full_pts), default=0)
    last_ts = full_pts[-1]["t"] if full_pts else birth_ts
    cum_in = int((raw_main or {}).get("cum_in") or 0)
    cum_ca = int((raw_main or {}).get("cum_ca") or 0)
    cum_usd = float((raw_main or {}).get("cum_usd") or 0.0)
    cum_wo_usd = float((raw_main or {}).get("cum_wo_usd") or 0.0)
    prompt_tot = cum_in + cum_ca
    cache_hit = round((cum_ca / prompt_tot) * 100, 1) if prompt_tot > 0 else 0.0

    return {
        "id": conv_id,
        "birthTs": round(birth_ts, 2),
        "lastTs": round(last_ts, 2),
        "elapsedSec": round(max(0.0, last_ts - birth_ts)),
        "activeSec": round((raw_main or {}).get("active_sec") or 0.0),
        "totalRawPoints": len(full_pts),
        "downsampled": len(compressed) < len(sliced),
        "isZoomSlice": is_zoom_slice,
        "hasSubagents": sub_fresh > 0,
        "subFresh": sub_fresh,
        "mainFresh": main_fresh,
        "totalFresh": main_fresh + sub_fresh,
        "cacheHitRate": cache_hit,
        "savedUsd": round(max(0.0, cum_wo_usd - cum_usd), 2),
        "ctxBirth": ctx_birth,
        "ctxCurrent": latest_ctx,
        "ctxPeak": peak_ctx,
        "ctxMax": ctx_max,
        "ctxPct": round((latest_ctx / max(1, ctx_max)) * 100, 1) if latest_ctx > 0 else 0.0,
        "ctxExpansion": round(latest_ctx / ctx_birth, 1) if ctx_birth > 0 and latest_ctx > 0 else 1.0,
        "etaCompactionMin": compute_compaction_eta(events, latest_ctx, ctx_max, now),
        "liveRatePerMin": live_rate,
        "avgRatePerMin": avg_rate,
        "peakRatePerMin": peak_rate,
        "checkpoints": int((raw_main or {}).get("checkpoints") or 0),
        "calls": int((raw_main or {}).get("calls") or 0),
        "tokenGroups": (live_snapshot or {}).get("tokenGroups") or [],
        "topPrompts": top_prompts,
        "promptsMap": trimmed_prompts,
        "points": compressed,
    }
