"""Streaming JSONL parser for Antigravity session transcripts."""

from __future__ import annotations

import hashlib
import json
import os
from datetime import datetime
from typing import Any

from .constants import CACHE_VERSION, DEFAULT_AI_PHRASE_RULES, FILE_TOOLS, READ_TOOLS
from .metadata import (
    classify_error_kind,
    clean_ai_reply_text,
    clean_user_prompt_body,
    clean_user_prompt_snippet,
    extract_file_info,
    normalize_cmd_bin,
)


def parse_line_dt(d: dict[str, Any], mtime_float: float) -> datetime:
    """Parse ISO created_at timestamp into local timezone with file mtime fallback."""
    ts_s = d.get("created_at") or ""
    if ts_s:
        try:
            return datetime.fromisoformat(ts_s.replace("Z", "+00:00")).astimezone()
        except Exception:
            pass
    return datetime.fromtimestamp(mtime_float).astimezone()


def parse_transcript(path: str, cutoff_day: str = "") -> dict[str, Any] | None:
    """Parse one transcript.jsonl into compact cached v9 metrics (autonomy, tools, models, prompts, AI replies)."""
    try:
        st = os.stat(path)
    except OSError:
        return None

    daily: dict[str, list[int]] = {}
    daily_ops: dict[str, list[int]] = {}
    hourly = [0] * 24
    hourly_fresh = [0] * 24
    punchcard = [[0] * 24 for _ in range(7)]
    weekly_models: dict[str, dict[str, int]] = {}
    models: dict[str, list[int]] = {}
    tools: dict[str, int] = {}
    mcp_servers: dict[str, int] = {}
    mcp_tools: dict[str, int] = {}
    cmd_bins: dict[str, int] = {}
    file_exts: dict[str, int] = {}
    file_rw: dict[str, list[Any]] = {}
    unique_files: set[str] = set()
    error_cats = {"api_net": 0, "edit_match": 0, "file_missing": 0, "state_arg": 0}
    thinking_calls = 0
    thinking_chars = 0
    user_prompts = 0
    user_chars = 0
    first_prompt = ""
    error_events = 0
    checkpoints = 0
    max_ctx = 0
    max_single_out = 0
    max_single_in = 0
    conv_calls = 0
    weekend_calls = 0
    media_events = 0
    epochs: list[float] = []
    run_durations: list[float] = []
    prompt_eff = {"short": [0, 0.0, 0], "detailed": [0, 0.0, 0]}
    prompt_events: list[list[Any]] = []
    multi_tool_steps = 0
    max_parallel_tools = 0
    ai_reply_cnt = 0
    ai_reply_chars = 0
    ai_bold_cnt = 0
    ai_table_cnt = 0
    ai_code_cnt = 0
    ai_rules: dict[str, list[int]] = {}

    _run_u_dt: datetime | None = None
    _run_prev_dt: datetime | None = None
    _run_active_sec = 0.0
    _run_steps = 0
    _run_len = 0
    _run_head = ""
    _run_tools = 0

    def _flush_run() -> None:
        nonlocal _run_u_dt, _run_prev_dt, _run_active_sec, _run_steps, _run_tools, _run_len, _run_head
        active_min = _run_active_sec / 60.0
        mins_r = round(active_min, 1)
        if _run_head and len(prompt_events) < 150:
            prompt_events.append([_run_head[:80], mins_r, _run_tools])
        if _run_u_dt and _run_steps > 0 and active_min >= 0.05:
            run_durations.append(mins_r)
            if _run_len > 0:
                if _run_len < 30:
                    prompt_eff["short"][0] += 1
                    prompt_eff["short"][1] += active_min
                    prompt_eff["short"][2] += _run_tools
                elif _run_len >= 100:
                    prompt_eff["detailed"][0] += 1
                    prompt_eff["detailed"][1] += active_min
                    prompt_eff["detailed"][2] += _run_tools
        _run_u_dt = None
        _run_prev_dt = None
        _run_active_sec = 0.0
        _run_steps = 0
        _run_tools = 0
        _run_len = 0
        _run_head = ""

    try:
        with open(path, "r", encoding="utf-8", errors="ignore") as f:
            last_model = ""
            for line in f:
                if (
                    '"input_tokens"' not in line
                    and '"output_tokens"' not in line
                    and '"tool_calls"' not in line
                    and '"media"' not in line
                    and '"USER_INPUT"' not in line
                    and '"USER_EXPLICIT"' not in line
                    and '"PLANNER_RESPONSE"' not in line
                    and '"error"' not in line
                    and '"CHECKPOINT"' not in line
                ):
                    continue
                try:
                    d = json.loads(line)
                except Exception:
                    continue

                if cutoff_day:
                    if d.get("model"):
                        last_model = d["model"]
                    dt_cut = parse_line_dt(d, st.st_mtime) if d.get("created_at") else None
                    if dt_cut and dt_cut.strftime("%Y-%m-%d") < cutoff_day:
                        if (d.get("source") == "USER_EXPLICIT" or d.get("type") == "USER_INPUT") and not first_prompt:
                            txt0 = str(d.get("content") or "").strip()
                            if txt0:
                                first_prompt = clean_user_prompt_snippet(txt0)
                        continue

                if d.get("type") == "CHECKPOINT":
                    checkpoints += 1

                if d.get("error") or d.get("status") == "ERROR":
                    error_events += 1
                    ek = classify_error_kind(d.get("error"))
                    error_cats[ek] = error_cats.get(ek, 0) + 1

                src = d.get("source")
                typ = d.get("type")
                if src == "USER_EXPLICIT" or typ == "USER_INPUT":
                    txt = str(d.get("content") or "").strip()
                    body = clean_user_prompt_body(txt)
                    if body:
                        _flush_run()
                        user_prompts += 1
                        user_chars += len(body)
                        snip = clean_user_prompt_snippet(txt)
                        if not first_prompt and snip:
                            first_prompt = snip
                        u_dt = parse_line_dt(d, st.st_mtime) if d.get("created_at") else None
                        _run_u_dt = u_dt
                        _run_prev_dt = u_dt
                        _run_active_sec = 0.0
                        _run_steps = 0
                        _run_len = len(body)
                        _run_head = body[:160]

                if src == "MODEL" and typ == "PLANNER_RESPONSE":
                    reply_txt = str(d.get("content") or "").strip()
                    if reply_txt and not reply_txt.startswith("Task completed and findings reported"):
                        ai_reply_cnt += 1
                        ai_reply_chars += len(reply_txt)
                        if "**" in reply_txt:
                            ai_bold_cnt += 1
                        if "\n|" in reply_txt or "| ---" in reply_txt or "|---" in reply_txt:
                            ai_table_cnt += 1
                        if "```" in reply_txt:
                            ai_code_cnt += 1
                        cleaned_ai = clean_ai_reply_text(reply_txt)
                        if cleaned_ai:
                            for rk, _, _, rx in DEFAULT_AI_PHRASE_RULES:
                                matches = rx.findall(cleaned_ai)
                                if matches:
                                    row_r = ai_rules.setdefault(rk, [0, 0])
                                    row_r[0] += 1
                                    row_r[1] += len(matches)

                tcs = d.get("tool_calls") or []
                th = d.get("thinking")
                in_t = int(d.get("input_tokens") or 0)
                ca_t = int(d.get("cache_read_tokens") or 0)
                ou_t = int(d.get("output_tokens") or 0)

                need_dt = bool((isinstance(tcs, list) and tcs) or th or in_t or ca_t or ou_t)
                dt = parse_line_dt(d, st.st_mtime) if need_dt else None
                day_k = dt.strftime("%Y-%m-%d") if dt else ""

                if src == "MODEL" and dt and _run_u_dt:
                    if _run_prev_dt:
                        step_gap = (dt - _run_prev_dt).total_seconds()
                        if 0 < step_gap <= 360.0:
                            _run_active_sec += step_gap
                    _run_prev_dt = dt
                    _run_steps += 1

                if isinstance(tcs, list) and tcs:
                    valid_tcs = [
                        tc for tc in tcs if isinstance(tc, dict) and (tc.get("name") or (tc.get("tool") or {}).get("name"))
                    ]
                    tc_count = len(valid_tcs)
                    if tc_count > 1:
                        multi_tool_steps += 1
                    if tc_count > max_parallel_tools:
                        max_parallel_tools = tc_count
                    if _run_head:
                        _run_tools += tc_count
                    for tc in valid_tcs:
                        nm = tc.get("name") or (tc.get("tool") or {}).get("name") or ""
                        if not nm:
                            continue
                        tools[nm] = tools.get(nm, 0) + 1
                        tc_args = tc.get("args")
                        if nm in FILE_TOOLS:
                            fpath, ext, bn, is_scratch, folder_ctx = extract_file_info(tc_args)
                            if fpath:
                                unique_files.add(fpath)
                            if ext:
                                file_exts[ext] = file_exts.get(ext, 0) + 1
                            if fpath and bn and not is_scratch:
                                frw = file_rw.get(fpath)
                                if not frw:
                                    frw = [0, 0, ext, bn, folder_ctx]
                                    file_rw[fpath] = frw
                                if nm in READ_TOOLS:
                                    frw[0] += 1
                                else:
                                    frw[1] += 1
                                if not frw[2] and ext:
                                    frw[2] = ext
                        elif nm == "call_mcp_tool" and isinstance(tc_args, dict):
                            srv_n = str(tc_args.get("ServerName") or "").strip().strip('"').strip("'")
                            t_n = str(tc_args.get("ToolName") or "").strip().strip('"').strip("'")
                            if srv_n:
                                mcp_servers[srv_n] = mcp_servers.get(srv_n, 0) + 1
                                if t_n:
                                    mt_k = f"{srv_n}/{t_n}"
                                    mcp_tools[mt_k] = mcp_tools.get(mt_k, 0) + 1
                        elif nm == "run_command" and isinstance(tc_args, dict):
                            cbin = normalize_cmd_bin(tc_args.get("CommandLine") or "")
                            if cbin:
                                cmd_bins[cbin] = cmd_bins.get(cbin, 0) + 1
                    if tc_count and day_k:
                        op_row = daily_ops.setdefault(day_k, [0, 0])
                        op_row[0] += tc_count

                if th:
                    thinking_calls += 1
                    thinking_chars += len(str(th))
                    if day_k:
                        op_row = daily_ops.setdefault(day_k, [0, 0])
                        op_row[1] += 1

                med = d.get("media")
                if isinstance(med, list):
                    media_events += len(med)

                if not (in_t or ca_t or ou_t):
                    continue

                conv_calls += 1
                ctx_sz = in_t + ca_t
                if ctx_sz > max_ctx:
                    max_ctx = ctx_sz
                if ou_t > max_single_out:
                    max_single_out = ou_t
                if in_t > max_single_in:
                    max_single_in = in_t

                model = d.get("model") or last_model or "unknown"
                if d.get("model"):
                    last_model = d["model"]

                m_row = models.setdefault(model, [0, 0, 0, 0])
                m_row[0] += 1
                m_row[1] += in_t
                m_row[2] += ca_t
                m_row[3] += ou_t

                assert dt is not None
                epochs.append(dt.timestamp())
                d_row = daily.setdefault(day_k, [0, 0, 0, 0])
                d_row[0] += 1
                d_row[1] += in_t
                d_row[2] += ca_t
                d_row[3] += ou_t

                wd = dt.weekday()
                hr = dt.hour
                hourly[hr] += 1
                hourly_fresh[hr] += in_t + ou_t
                punchcard[wd][hr] += 1
                if wd >= 5:
                    weekend_calls += 1

                iso_y, iso_w, _ = dt.isocalendar()
                wk_k = f"{iso_y}-W{iso_w:02d}"
                wm = weekly_models.setdefault(wk_k, {})
                wm[model] = wm.get(model, 0) + in_t + ou_t
    except Exception:
        return None
    _flush_run()

    longest_flow_sec = 0.0
    total_flow_sec = 0.0
    if len(epochs) >= 2:
        epochs.sort()
        cur_flow = 0.0
        for i in range(1, len(epochs)):
            gap = epochs[i] - epochs[i - 1]
            if 0 <= gap <= 1500:
                cur_flow += gap
                total_flow_sec += gap
                if cur_flow > longest_flow_sec:
                    longest_flow_sec = cur_flow
            else:
                cur_flow = 0.0

    day_keys = sorted(daily.keys())
    punchcard_sparse = [
        [wd, hr, punchcard[wd][hr]]
        for wd in range(7)
        for hr in range(24)
        if punchcard[wd][hr] > 0
    ]
    return {
        "v9": CACHE_VERSION,
        "mtime": st.st_mtime,
        "size": st.st_size,
        "daily": daily,
        "daily_ops": daily_ops,
        "first_day": day_keys[0] if day_keys else "",
        "last_day": day_keys[-1] if day_keys else "",
        "first_prompt": first_prompt,
        "run_durations": run_durations,
        "prompt_eff": prompt_eff,
        "prompt_events": prompt_events,
        "ai_stats": [ai_reply_cnt, ai_reply_chars, ai_bold_cnt, ai_table_cnt, ai_code_cnt],
        "ai_rules": ai_rules,
        "multi_tool_steps": multi_tool_steps,
        "max_parallel_tools": max_parallel_tools,
        "hourly": hourly,
        "hourly_fresh": hourly_fresh,
        "punchcard": punchcard_sparse,
        "weekly_models": weekly_models,
        "models": models,
        "tools": tools,
        "mcp_servers": mcp_servers,
        "mcp_tools": mcp_tools,
        "cmd_bins": cmd_bins,
        "file_exts": file_exts,
        "file_rw": file_rw,
        "unique_files": sorted(hashlib.md5(p.encode("utf-8", "ignore")).hexdigest()[:12] for p in unique_files),
        "thinking_calls": thinking_calls,
        "thinking_chars": thinking_chars,
        "user_prompts": user_prompts,
        "user_chars": user_chars,
        "error_events": error_events,
        "error_cats": error_cats,
        "checkpoints": checkpoints,
        "max_ctx": max_ctx,
        "longest_flow_sec": round(longest_flow_sec),
        "total_flow_sec": round(total_flow_sec),
        "max_single_out": max_single_out,
        "max_single_in": max_single_in,
        "conv_calls": conv_calls,
        "weekend_calls": weekend_calls,
        "media_events": media_events,
    }
