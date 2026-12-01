"""Core telemetry aggregator assembling full cockpit payloads and on-demand session anatomy."""

from __future__ import annotations

import glob
import json
import os
import re
from datetime import datetime, timedelta
from typing import Any

from . import constants
from .achievements import build_achievements
from .constants import (
    ARCHETYPE_DEFS,
    CACHE_VERSION,
    DEFAULT_AI_PHRASE_RULES,
    DEFAULT_PHRASE_RULES,
    EXT_LANG_MAP,
    MODEL_PRICING_PER_M,
    DEFAULT_PRICING_PER_M,
    READ_TOOLS,
    TOOL_LABELS,
    WRITE_TOOLS,
)
from .metadata import (
    calc_model_usd,
    canonical_model,
    chronotype_label,
    classify_conv_archetype,
    clean_ai_reply_text,
    compile_user_wildcard,
    compute_streaks,
    find_root_parent,
    load_conv_meta,
    load_plugin_repo,
    pct_delta,
    project_op_counts,
    resolve_conv_title,
    resolve_conv_workspace,
)
from .parser import parse_line_dt, parse_transcript
from .live_sessions import collect_live_sessions, get_single_session_curve
from .storage import _MEM_CACHE, get_data_dir, load_disk_cache, load_ui_prefs, save_disk_cache

_CONV_ID_RE = re.compile(r"^[A-Za-z0-9_-]{6,64}$")


def _scan_transcripts() -> tuple[list[tuple[str, str, os.stat_result]], int, float]:
    """Scan APP_DATA_ROOTS for deduplicated transcript.jsonl files and file stat fingerprints."""
    candidates: list[tuple[str, str]] = []
    for root in constants.APP_DATA_ROOTS:
        pattern = os.path.join(root, "brain", "*", ".system_generated", "logs", "transcript.jsonl")
        for fp in glob.glob(pattern):
            cid = os.path.basename(os.path.dirname(os.path.dirname(os.path.dirname(fp))))
            candidates.append((cid, fp))

    uniq_stat: list[tuple[str, str, os.stat_result]] = []
    seen_cids: set[str] = set()
    sum_size = 0
    max_mtime = 0.0
    for cid, fp in candidates:
        if cid in seen_cids:
            continue
        seen_cids.add(cid)
        try:
            st = os.stat(fp)
            uniq_stat.append((cid, fp, st))
            sum_size += st.st_size
            if st.st_mtime > max_mtime:
                max_mtime = st.st_mtime
        except OSError:
            continue
    return uniq_stat, sum_size, max_mtime


def _accumulate_conv_models(
    models_dict: dict[str, list[int]],
    models_agg: dict[str, dict[str, Any]] | None = None,
) -> tuple[int, int, int, int, float, float, dict[str, int], dict[str, int], dict[str, str]]:
    """Canonicalize per-model counters and optionally fold into fleet-wide models_agg."""
    conv_in = conv_ca = conv_out = conv_fresh = 0
    conv_wo_usd = conv_act_usd = 0.0
    cm_fresh: dict[str, int] = {}
    cm_calls: dict[str, int] = {}
    cm_names: dict[str, str] = {}

    for model_id, (c, inp, ca, out) in models_dict.items():
        canon_id, disp_name, effort = canonical_model(model_id)
        conv_fresh += inp + out
        conv_out += out
        conv_in += inp
        conv_ca += ca
        wo_u, act_u, _ = calc_model_usd(canon_id, inp, ca, out)
        conv_wo_usd += wo_u
        conv_act_usd += act_u
        cm_fresh[canon_id] = cm_fresh.get(canon_id, 0) + inp + out
        cm_calls[canon_id] = cm_calls.get(canon_id, 0) + c
        cm_names[canon_id] = disp_name

        if models_agg is not None:
            m = models_agg.get(canon_id)
            if not m:
                m = {
                    "model": canon_id,
                    "displayName": disp_name,
                    "calls": 0,
                    "input": 0,
                    "cache": 0,
                    "output": 0,
                    "fresh": 0,
                    "total": 0,
                    "efforts": {},
                    "isOrchestrator": canon_id == "orchestrator-neon",
                    "isLegacyUnknown": False,
                }
                models_agg[canon_id] = m
            m["calls"] += c
            m["input"] += inp
            m["cache"] += ca
            m["output"] += out
            m["fresh"] += inp + out
            m["total"] += inp + ca + out
            if effort:
                m["efforts"][effort] = m["efforts"].get(effort, 0) + c

    return conv_in, conv_ca, conv_out, conv_fresh, conv_wo_usd, conv_act_usd, cm_fresh, cm_calls, cm_names


def _build_conv_detail_payload(
    cid: str,
    parsed: dict[str, Any],
    conv_title: str,
    ws_key: str,
    parent_children_cnt: int,
    conv_in: int,
    conv_ca: int,
    conv_out: int,
    conv_fresh: int,
    conv_wo_usd: float,
    conv_act_usd: float,
    conv_model_fresh: dict[str, int],
    conv_model_calls: dict[str, int],
    conv_model_names: dict[str, str],
    extra_calls: int = 0,
    sub_convs_cnt: int = 0,
    sub_fresh: int = 0,
) -> tuple[dict[str, Any], dict[str, Any]]:
    """Build lightweight summary row and detailed inspection payload for one main conversation."""
    c_calls = int(parsed.get("conv_calls") or 0) + int(extra_calls or 0)
    c_ckpts = int(parsed.get("checkpoints") or 0)
    c_errs = int(parsed.get("error_events") or 0)
    c_tools = parsed.get("tools") or {}
    c_exts = parsed.get("file_exts") or {}
    c_max_ctx = int(parsed.get("max_ctx") or 0)
    c_flow_min = round(int(parsed.get("total_flow_sec") or 0) / 60)
    c_saved_usd = round(max(0.0, conv_wo_usd - conv_act_usd), 2)
    c_est_usd = round(conv_act_usd, 2)
    top_cm = max(conv_model_fresh.items(), key=lambda kv: kv[1])[0] if conv_model_fresh else "orchestrator-neon"
    arch_k = classify_conv_archetype(conv_title, c_tools, c_exts, c_errs, c_calls, parent_children_cnt)
    arch_lbl, arch_col, _ = ARCHETYPE_DEFS[arch_k]
    c_prompt_t = conv_in + conv_ca

    row = {
        "id": cid,
        "title": conv_title,
        "workspace": ws_key,
        "calls": c_calls,
        "fresh": conv_fresh,
        "output": conv_out,
        "topModel": top_cm,
        "maxCtx": c_max_ctx,
        "checkpoints": c_ckpts,
        "archetype": arch_k,
        "archetypeLabel": arch_lbl,
        "archetypeColor": arch_col,
        "estUsd": c_est_usd,
        "savedUsd": c_saved_usd,
        "flowMin": c_flow_min,
        "subConvsCount": int(sub_convs_cnt or 0),
        "subFresh": int(sub_fresh or 0),
    }
    detail = {
        "id": cid,
        "title": conv_title,
        "workspace": ws_key,
        "firstDate": parsed.get("first_day") or "",
        "lastDate": parsed.get("last_day") or "",
        "calls": c_calls,
        "input": conv_in,
        "cache": conv_ca,
        "output": conv_out,
        "fresh": conv_fresh,
        "total": conv_in + conv_ca + conv_out,
        "cacheHitRate": round((conv_ca / c_prompt_t) * 100, 1) if c_prompt_t > 0 else 0.0,
        "maxCtx": c_max_ctx,
        "checkpoints": c_ckpts,
        "flowMin": c_flow_min,
        "userPrompts": int(parsed.get("user_prompts") or 0),
        "toolsTotal": sum(int(v) for v in c_tools.values()),
        "errorEvents": c_errs,
        "filesCount": len(parsed.get("unique_files") or []),
        "subConvsCount": int(sub_convs_cnt or 0),
        "subFresh": int(sub_fresh or 0),
        "archetype": arch_k,
        "archetypeLabel": arch_lbl,
        "archetypeColor": arch_col,
        "topModel": top_cm,
        "estUsd": c_est_usd,
        "savedUsd": c_saved_usd,
        "models": [
            {
                "model": mid,
                "displayName": conv_model_names.get(mid, mid),
                "fresh": mfr,
                "calls": conv_model_calls.get(mid, 0),
                "sharePct": round((mfr / max(1, conv_fresh)) * 100, 1),
            }
            for mid, mfr in sorted(conv_model_fresh.items(), key=lambda kv: -kv[1])[:5]
        ],
        "topTools": [
            {"name": k, "label": lbl, "count": cnt}
            for k, (lbl, cnt) in sorted(
                {
                    "cmd": ("终端命令执行", int(c_tools.get("run_command", 0))),
                    "write": ("代码编写改写", sum(int(c_tools.get(k, 0)) for k in WRITE_TOOLS)),
                    "read": ("源码阅读检视", sum(int(c_tools.get(k, 0)) for k in READ_TOOLS)),
                    "scout": (
                        "联网与浏览器",
                        int(c_tools.get("search_web", 0))
                        + int(c_tools.get("read_url_content", 0))
                        + int(c_tools.get("webview_browser", 0))
                        + sum(int(v) for k, v in c_tools.items() if str(k).startswith("browser_")),
                    ),
                    "multi": (
                        "多代理与调度",
                        int(c_tools.get("invoke_subagent", 0))
                        + int(c_tools.get("send_message", 0))
                        + int(c_tools.get("run_workflow", 0))
                        + int(c_tools.get("schedule", 0)),
                    ),
                    "mcp": (
                        "MCP 外部插件",
                        int(c_tools.get("call_mcp_tool", 0))
                        + int(c_tools.get("list_resources", 0))
                        + int(c_tools.get("read_resource", 0)),
                    ),
                }.items(),
                key=lambda kv: -kv[1][1],
            )
            if cnt > 0
        ],
    }
    return row, detail


def _build_radar_stats(
    write_cnt: int,
    read_cnt: int,
    think_chars: int,
    think_calls: int,
    cmd_cnt: int,
    web_cnt: int,
    browser_cnt: int,
    sub_count: int,
    agent_msgs: int,
    longest_streak: int,
    max_conv_calls: int,
) -> list[dict[str, Any]]:
    def _norm(val: float, bench: float) -> int:
        return min(99, max(12, round((max(0.0, val) / max(1.0, bench)) ** 0.52 * 100)))

    code_val = write_cnt + read_cnt
    think_wan = round(think_chars / 10000)
    scout_val = web_cnt + browser_cnt
    swarm_val = sub_count * 12 + agent_msgs
    endur_val = longest_streak * 220 + max_conv_calls

    return [
        {
            "key": "code",
            "label": "代码铸造",
            "score": _norm(code_val, 36000),
            "raw": code_val,
            "desc": "源码编辑写入与工程阅读检视的综合编码强度",
            "detail": f"改写 {write_cnt:,} + 阅读 {read_cnt:,} = {code_val:,} 次",
            "formula": "round((代码读写总数 / 36,000)^0.52 × 100)，上限 99",
        },
        {
            "key": "think",
            "label": "深度推演",
            "score": _norm(think_wan, 3200),
            "raw": think_wan,
            "desc": "驱动 AI 进行长链深度思考与架构推演的总字量",
            "detail": f"深度思考 {think_wan:,} 万字（共触发 {think_calls:,} 次）",
            "formula": "round((深度思考万字数 / 3,200)^0.52 × 100)，上限 99",
        },
        {
            "key": "cmd",
            "label": "终端执行",
            "score": _norm(cmd_cnt, 45000),
            "raw": cmd_cnt,
            "desc": "命令行编译、测试、脚本与自动化运维驱动强度",
            "detail": f"累计执行终端命令 {cmd_cnt:,} 次",
            "formula": "round((终端命令次数 / 45,000)^0.52 × 100)，上限 99",
        },
        {
            "key": "scout",
            "label": "情报侦察",
            "score": _norm(scout_val, 6500),
            "raw": scout_val,
            "desc": "实时联网检索、资料核验与内置浏览器真机实操",
            "detail": f"网页检索 {web_cnt:,} + 浏览器实操 {browser_cnt:,} = {scout_val:,} 次",
            "formula": "round((检索+浏览器操作 / 6,500)^0.52 × 100)，上限 99",
        },
        {
            "key": "swarm",
            "label": "集群统帅",
            "score": _norm(swarm_val, 2200),
            "raw": sub_count,
            "desc": "多代理并发派发与跨代理消息协同指挥能力",
            "detail": f"子代理 {sub_count}×12 + 调度消息 {agent_msgs:,} = {swarm_val:,} 点",
            "formula": "round(((子代理×12 + 调度消息) / 2,200)^0.52 × 100)，上限 99",
        },
        {
            "key": "endurance",
            "label": "持久耐力",
            "score": _norm(endur_val, 15000),
            "raw": longest_streak,
            "desc": "连续作战毅力与单场超长深度交互马拉松实力",
            "detail": f"最长连击 {longest_streak}天×220 + 单场最高 {max_conv_calls:,}轮 = {endur_val:,} 点",
            "formula": "round(((最长连击×220 + 单场最高轮) / 15,000)^0.52 × 100)，上限 99",
        },
    ]


def _build_autonomy_and_phrases(
    run_durations_agg: list[float],
    prompt_eff_agg: dict[str, list[Any]],
    multi_tool_steps_agg: int,
    max_parallel_tools_agg: int,
    prompt_events_all: list[list[Any]],
    custom_pats: list[str],
) -> tuple[dict[str, Any], dict[str, Any]]:
    run_sorted = sorted(run_durations_agg)
    run_n = len(run_sorted)
    run_safe = max(1, run_n)
    b_auto = [
        ("lt1m", "<1m", sum(1 for x in run_sorted if x < 1.0)),
        ("b1_5m", "1–5m", sum(1 for x in run_sorted if 1.0 <= x < 5.0)),
        ("b5_15m", "5–15m", sum(1 for x in run_sorted if 5.0 <= x < 15.0)),
        ("gte15m", "≥15m", sum(1 for x in run_sorted if x >= 15.0)),
    ]
    sh_c, sh_m, sh_t = prompt_eff_agg["short"]
    dt_c, dt_m, dt_t = prompt_eff_agg["detailed"]
    autonomy_out = {
        "totalRuns": run_n,
        "p50Min": round(run_sorted[run_n // 2], 1) if run_n else 0.0,
        "p90Min": round(run_sorted[min(run_n - 1, int(run_n * 0.9))], 1) if run_n else 0.0,
        "avgMin": round(sum(run_sorted) / run_n, 1) if run_n else 0.0,
        "maxMin": round(run_sorted[-1], 1) if run_n else 0.0,
        "longRunsCount": b_auto[2][2] + b_auto[3][2],
        "deepRunsCount": b_auto[3][2],
        "multiToolSteps": multi_tool_steps_agg,
        "maxParallelTools": max_parallel_tools_agg,
        "buckets": [
            {"key": k, "label": lbl, "count": cnt, "pct": round((cnt / run_safe) * 100, 1)}
            for k, lbl, cnt in b_auto
        ],
        "promptComparison": {
            "short": {
                "count": int(sh_c),
                "avgMin": round(sh_m / max(1, sh_c), 1) if sh_c else 0.0,
                "avgTools": round(sh_t / max(1, sh_c), 1) if sh_c else 0.0,
            },
            "detailed": {
                "count": int(dt_c),
                "avgMin": round(dt_m / max(1, dt_c), 1) if dt_c else 0.0,
                "avgTools": round(dt_t / max(1, dt_c), 1) if dt_c else 0.0,
            },
        },
    }

    total_pe = len(prompt_events_all)
    pe_safe = max(1, total_pe)
    rule_specs: list[tuple[str, str, str, re.Pattern[str], bool]] = [
        (rk, rlbl, rpat, rx, False) for rk, rlbl, rpat, rx in DEFAULT_PHRASE_RULES
    ]
    for ci, cpat in enumerate(custom_pats):
        crx = compile_user_wildcard(cpat)
        if crx is not None:
            rule_specs.append((f"custom_{ci}", cpat, cpat, crx, True))

    rule_rows: list[dict[str, Any]] = []
    for rk, rlbl, rpat, rx, is_c in rule_specs:
        cnt = 0
        s_min = 0.0
        s_tools = 0
        for head, mr, tc in prompt_events_all:
            if rx.search(head):
                cnt += 1
                s_min += float(mr or 0.0)
                s_tools += int(tc or 0)
        if cnt > 0 or is_c:
            rule_rows.append(
                {
                    "key": rk,
                    "label": rlbl,
                    "pattern": rpat,
                    "count": cnt,
                    "pct": round((cnt / pe_safe) * 100, 1),
                    "avgMin": round(s_min / max(1, cnt), 1) if cnt else 0.0,
                    "avgTools": round(s_tools / max(1, cnt), 1) if cnt else 0.0,
                    "isCustom": is_c,
                }
            )
    rule_rows.sort(key=lambda r: (-r["count"], 0 if r["isCustom"] else 1))

    prompt_phrases_out = {
        "totalPrompts": total_pe,
        "rules": rule_rows[:18],
    }
    return autonomy_out, prompt_phrases_out


def _scan_custom_ai_phrases(
    file_entries: list[tuple[str, os.stat_result]],
    custom_ai_pats: tuple[str, ...],
    cutoff_str: str,
) -> dict[str, list[int]]:
    """On-demand streaming scan of custom AI reply wildcards, memoized by file fingerprints."""
    if not custom_ai_pats or not file_entries:
        return {}
    compiled: list[tuple[str, re.Pattern[str]]] = []
    for pat in custom_ai_pats:
        rx = compile_user_wildcard(pat)
        if rx is not None:
            compiled.append((pat, rx))
    if not compiled:
        return {}

    fp_sig = (
        custom_ai_pats,
        cutoff_str,
        len(file_entries),
        sum(st.st_size for _, st in file_entries),
        max((st.st_mtime for _, st in file_entries), default=0.0),
    )
    scan_cache = _MEM_CACHE.setdefault("custom_ai_scan", {})
    if fp_sig in scan_cache:
        return scan_cache[fp_sig]

    hits: dict[str, list[int]] = {pat: [0, 0] for pat, _ in compiled}
    for fp, st in file_entries:
        try:
            with open(fp, "r", encoding="utf-8", errors="ignore") as f:
                for line in f:
                    if '"PLANNER_RESPONSE"' not in line:
                        continue
                    try:
                        d = json.loads(line)
                    except Exception:
                        continue
                    if d.get("source") != "MODEL" or d.get("type") != "PLANNER_RESPONSE":
                        continue
                    if cutoff_str and d.get("created_at"):
                        dt_cut = parse_line_dt(d, st.st_mtime)
                        if dt_cut.strftime("%Y-%m-%d") < cutoff_str:
                            continue
                    reply_txt = str(d.get("content") or "").strip()
                    if not reply_txt or reply_txt.startswith("Task completed and findings reported"):
                        continue
                    cleaned = clean_ai_reply_text(reply_txt)
                    if not cleaned:
                        continue
                    for pat, rx in compiled:
                        m = rx.findall(cleaned)
                        if m:
                            hits[pat][0] += 1
                            hits[pat][1] += len(m)
        except OSError:
            continue

    if len(scan_cache) >= 8:
        scan_cache.pop(next(iter(scan_cache)))
    scan_cache[fp_sig] = hits
    return hits


def _build_ai_phrases(
    ai_stats_agg: list[int],
    ai_rules_agg: dict[str, list[int]],
    custom_ai_pats: tuple[str, ...],
    custom_hits: dict[str, list[int]],
) -> dict[str, Any]:
    """Assemble Gemini reply style DNA metrics and sorted bilingual wildcard rules."""
    ai_replies = int(ai_stats_agg[0])
    ai_chars = int(ai_stats_agg[1])
    ai_bold = int(ai_stats_agg[2])
    ai_table = int(ai_stats_agg[3])
    ai_code = int(ai_stats_agg[4])
    safe_r = max(1, ai_replies)

    rule_rows: list[dict[str, Any]] = []
    for rk, rlbl, rpat, _ in DEFAULT_AI_PHRASE_RULES:
        rh, occ = ai_rules_agg.get(rk, (0, 0))
        if rh > 0:
            rule_rows.append(
                {
                    "key": rk,
                    "label": rlbl,
                    "pattern": rpat,
                    "replyCount": int(rh),
                    "pct": round((int(rh) / safe_r) * 100, 1) if ai_replies else 0.0,
                    "occCount": int(occ),
                    "isCustom": False,
                }
            )

    for ci, pat in enumerate(custom_ai_pats):
        rh, occ = custom_hits.get(pat, (0, 0))
        rule_rows.append(
            {
                "key": f"custom_ai_{ci}",
                "label": pat,
                "pattern": pat,
                "replyCount": int(rh),
                "pct": round((int(rh) / safe_r) * 100, 1) if ai_replies else 0.0,
                "occCount": int(occ),
                "isCustom": True,
            }
        )

    rule_rows.sort(key=lambda r: (-r["replyCount"], -r["occCount"], 0 if r["isCustom"] else 1))
    ap_hits = int(ai_rules_agg.get("ai_apology", (0, 0))[0])
    return {
        "totalReplies": ai_replies,
        "avgChars": round(ai_chars / safe_r) if ai_replies else 0,
        "boldPct": round((ai_bold / safe_r) * 100, 1) if ai_replies else 0.0,
        "tablePct": round((ai_table / safe_r) * 100, 1) if ai_replies else 0.0,
        "codePct": round((ai_code / safe_r) * 100, 1) if ai_replies else 0.0,
        "apologyPct": round((ap_hits / safe_r) * 100, 1) if ai_replies else 0.0,
        "rules": rule_rows[:24],
    }


def collect_heatmap_data(data_dir: str | None = None, window_days: int = 0, _with_live: bool = True) -> dict[str, Any]:
    """Aggregate local transcripts and metadata into the full cockpit JSON telemetry payload."""
    data_dir = get_data_dir(data_dir)
    wdays = int(window_days or 0)
    if wdays not in (7, 30):
        wdays = 0
    cutoff_str = (datetime.now().date() - timedelta(days=wdays - 1)).strftime("%Y-%m-%d") if wdays > 0 else ""

    uniq_stat, sum_size, max_mtime = _scan_transcripts()
    today_now_str = datetime.now().strftime("%Y-%m-%d")
    ui_prefs = load_ui_prefs(data_dir)
    custom_phrases = tuple(ui_prefs.get("customPhrases") or ())
    custom_ai_phrases = tuple(ui_prefs.get("customAiPhrases") or ())

    prefs_path = os.path.join(data_dir, "prefs.json")
    try:
        prefs_mtime = os.stat(prefs_path).st_mtime
    except OSError:
        prefs_mtime = 0.0

    sig = (
        data_dir,
        today_now_str,
        wdays,
        len(uniq_stat),
        sum_size,
        max_mtime,
        prefs_mtime,
        custom_phrases,
        custom_ai_phrases,
    )
    results_cache = _MEM_CACHE.setdefault("results", {})
    if sig in results_cache:
        cached_res = results_cache[sig]
        if _with_live:
            return {**cached_res, "liveSessions": collect_live_sessions(data_dir=data_dir)}
        return cached_res

    titles, child_cids, conv_workspaces, parent_map, max_nesting = load_conv_meta()
    disk_cache = _MEM_CACHE.get("disk")
    if disk_cache is None:
        disk_cache = load_disk_cache(data_dir)
        _MEM_CACHE["disk"] = disk_cache

    details_mem = _MEM_CACHE.setdefault("all_details", {})
    cache_dirty = False
    daily_agg: dict[str, dict[str, Any]] = {}
    daily_ops_agg: dict[str, list[int]] = {}
    hourly_calls = [0] * 24
    hourly_fresh = [0] * 24
    punchcard_agg = [[0] * 24 for _ in range(7)]
    weekly_models_agg: dict[str, dict[str, int]] = {}
    models_agg: dict[str, dict[str, Any]] = {}
    tools_agg: dict[str, int] = {}
    mcp_servers_agg: dict[str, int] = {}
    mcp_tools_agg: dict[str, int] = {}
    cmd_bins_agg: dict[str, int] = {}
    file_rw_agg: dict[str, list[Any]] = {}
    ext_agg: dict[str, int] = {}
    unique_files_agg: set[str] = set()
    workspaces_agg: dict[str, dict[str, Any]] = {}
    conv_rows: list[dict[str, Any]] = []
    conv_detail_raw: dict[str, dict[str, Any]] = {}
    conv_peak_ctxs: list[int] = []
    error_cats_agg = {"api_net": 0, "edit_match": 0, "file_missing": 0, "state_arg": 0}
    parent_children_agg: dict[str, int] = {}
    sub_rollup: dict[str, dict[str, Any]] = {}
    main_entries: list[tuple[Any, ...]] = []
    ws_stats: dict[str, list[int]] = {}
    prompt_events_all: list[list[Any]] = []
    run_durations_agg: list[float] = []
    prompt_eff_agg: dict[str, list[Any]] = {"short": [0, 0.0, 0], "detailed": [0, 0.0, 0]}
    ai_stats_agg = [0, 0, 0, 0, 0]
    ai_rules_agg: dict[str, list[int]] = {}
    ai_scan_entries: list[tuple[str, os.stat_result]] = []
    multi_tool_steps_agg = 0
    max_parallel_tools_agg = 0

    total_thinking_calls = total_thinking_chars = total_user_prompts = total_user_chars = 0
    total_error_events = total_checkpoints = longest_flow_sec = total_flow_sec = 0
    max_single_out = max_single_in = max_conv_calls = max_conv_tools = max_conv_files = 0
    weekend_calls = total_media_events = main_conv_count = sub_conv_count = 0
    champions: dict[str, tuple[float, str, str]] = {}

    def _bump_champ(key: str, val: float, cid_v: str, title_v: str) -> None:
        if val > champions.get(key, (-1.0, "", ""))[0]:
            champions[key] = (val, cid_v, title_v)

    for cid, fp, st in uniq_stat:
        cached = disk_cache.get(fp)
        if cached and cached.get("mtime") == st.st_mtime and cached.get("size") == st.st_size and cached.get("v9") == CACHE_VERSION:
            parsed = cached
        else:
            parsed = parse_transcript(fp)
            if not parsed:
                continue
            disk_cache[fp] = parsed
            cache_dirty = True

        if not parsed.get("daily"):
            continue

        if cutoff_str:
            last_d = parsed.get("last_day") or ""
            if not last_d or last_d < cutoff_str:
                continue
            if (parsed.get("first_day") or "") < cutoff_str:
                parsed = parse_transcript(fp, cutoff_day=cutoff_str)
                if not parsed or not parsed.get("daily"):
                    continue

        is_child = cid in child_cids
        if is_child:
            sub_conv_count += 1
            p_cid = parent_map.get(cid)
            if p_cid:
                parent_children_agg[p_cid] = parent_children_agg.get(p_cid, 0) + 1
        else:
            main_conv_count += 1

        conv_title = resolve_conv_title(cid, parsed, is_child, titles)
        ws_name = conv_workspaces.get(cid) or ""

        total_thinking_calls += int(parsed.get("thinking_calls") or 0)
        total_thinking_chars += int(parsed.get("thinking_chars") or 0)
        total_user_prompts += int(parsed.get("user_prompts") or 0)
        total_user_chars += int(parsed.get("user_chars") or 0)
        total_error_events += int(parsed.get("error_events") or 0)
        total_checkpoints += int(parsed.get("checkpoints") or 0)
        c_flow_s = int(parsed.get("longest_flow_sec") or 0)
        c_calls_n = int(parsed.get("conv_calls") or 0)
        c_tools_n = sum(int(v) for v in (parsed.get("tools") or {}).values())
        c_files_n = len(parsed.get("unique_files") or [])
        c_sin_n = int(parsed.get("max_single_in") or 0)
        c_ctx_n = int(parsed.get("max_ctx") or 0)
        c_auto_max = max((float(x) for x in (parsed.get("run_durations") or ())), default=0.0)
        c_par_max = int(parsed.get("max_parallel_tools") or 0)
        longest_flow_sec = max(longest_flow_sec, c_flow_s)
        total_flow_sec += int(parsed.get("total_flow_sec") or 0)
        max_single_out = max(max_single_out, int(parsed.get("max_single_out") or 0))
        max_single_in = max(max_single_in, c_sin_n)
        max_conv_calls = max(max_conv_calls, c_calls_n)
        max_conv_tools = max(max_conv_tools, c_tools_n)
        max_conv_files = max(max_conv_files, c_files_n)
        weekend_calls += int(parsed.get("weekend_calls") or 0)
        total_media_events += int(parsed.get("media_events") or 0)

        p_cid_ref = (find_root_parent(cid, parent_map, child_cids) or cid) if is_child else cid
        p_title_ref = titles.get(p_cid_ref) or conv_title
        _bump_champ("flow_longest", c_flow_s, p_cid_ref, p_title_ref)
        _bump_champ("cv_marathon", c_calls_n, p_cid_ref, p_title_ref)
        _bump_champ("tl_conv_peak", c_tools_n, p_cid_ref, p_title_ref)
        _bump_champ("eng_conv_files", c_files_n, p_cid_ref, p_title_ref)
        _bump_champ("tp_big_input", c_sin_n, p_cid_ref, p_title_ref)
        _bump_champ("fun_million_ctx", c_ctx_n, p_cid_ref, p_title_ref)
        if not is_child:
            _bump_champ("fun_autonomy", c_auto_max, cid, conv_title)
            _bump_champ("fun_parallel", c_par_max, cid, conv_title)

        for ek, ev in (parsed.get("error_cats") or {}).items():
            error_cats_agg[ek] = error_cats_agg.get(ek, 0) + int(ev)
        for dk, op_row in (parsed.get("daily_ops") or {}).items():
            agg_op = daily_ops_agg.setdefault(dk, [0, 0])
            agg_op[0] += int(op_row[0])
            agg_op[1] += int(op_row[1])
        for t_name, t_cnt in (parsed.get("tools") or {}).items():
            tools_agg[t_name] = tools_agg.get(t_name, 0) + int(t_cnt)
        for srv_n, sc in (parsed.get("mcp_servers") or {}).items():
            mcp_servers_agg[srv_n] = mcp_servers_agg.get(srv_n, 0) + int(sc)
        for mt_k, mc in (parsed.get("mcp_tools") or {}).items():
            mcp_tools_agg[mt_k] = mcp_tools_agg.get(mt_k, 0) + int(mc)
        ai_scan_entries.append((fp, st))
        st_ai = parsed.get("ai_stats") or []
        if len(st_ai) >= 5:
            for idx_a in range(5):
                ai_stats_agg[idx_a] += int(st_ai[idx_a] or 0)
        for ark, av in (parsed.get("ai_rules") or {}).items():
            row_a = ai_rules_agg.setdefault(ark, [0, 0])
            row_a[0] += int(av[0] or 0)
            row_a[1] += int(av[1] or 0)
        for cbin, cc in (parsed.get("cmd_bins") or {}).items():
            cmd_bins_agg[cbin] = cmd_bins_agg.get(cbin, 0) + int(cc)
        for ext_k, ext_cnt in (parsed.get("file_exts") or {}).items():
            ext_agg[ext_k] = ext_agg.get(ext_k, 0) + int(ext_cnt)

        for fpath_k, frw in (parsed.get("file_rw") or {}).items():
            cur_f = file_rw_agg.get(fpath_k)
            if not cur_f:
                file_rw_agg[fpath_k] = [
                    int(frw[0]),
                    int(frw[1]),
                    frw[2],
                    frw[3],
                    frw[4],
                    frw[5] if len(frw) > 5 else fpath_k,
                ]
            else:
                cur_f[0] += int(frw[0])
                cur_f[1] += int(frw[1])
                if not cur_f[2] and frw[2]:
                    cur_f[2] = frw[2]

        unique_files_agg.update(parsed.get("unique_files") or ())
        for h in range(24):
            hourly_calls[h] += parsed["hourly"][h]
            hourly_fresh[h] += parsed["hourly_fresh"][h]

        pc = parsed.get("punchcard") or []
        if pc and len(pc) == 7 and isinstance(pc[0], list) and len(pc[0]) == 24:
            for wd in range(7):
                for hr in range(24):
                    punchcard_agg[wd][hr] += int(pc[wd][hr])
        else:
            for item in pc:
                if isinstance(item, list) and len(item) == 3:
                    w0, h0, c0 = int(item[0]), int(item[1]), int(item[2])
                    if 0 <= w0 < 7 and 0 <= h0 < 24:
                        punchcard_agg[w0][h0] += c0

        for wk_k, wm_dict in (parsed.get("weekly_models") or {}).items():
            wk_agg = weekly_models_agg.setdefault(wk_k, {})
            for mid, fr in wm_dict.items():
                canon_id, _, _ = canonical_model(mid)
                wk_agg[canon_id] = wk_agg.get(canon_id, 0) + int(fr)

        conv_in, conv_ca, conv_out, conv_fresh, conv_wo_usd, conv_act_usd, cm_fresh, cm_calls, cm_names = _accumulate_conv_models(
            parsed["models"], models_agg
        )
        c_max_ctx = int(parsed.get("max_ctx") or 0)
        if c_max_ctx > 0:
            conv_peak_ctxs.append(c_max_ctx)

        if is_child:
            root_cid = find_root_parent(cid, parent_map, child_cids)
            if root_cid and conv_fresh > 0:
                sr = sub_rollup.setdefault(
                    root_cid,
                    {
                        "count": 0, "calls": 0, "in": 0, "ca": 0, "out": 0,
                        "fresh": 0, "wo_usd": 0.0, "act_usd": 0.0,
                        "cm_fresh": {}, "cm_calls": {}, "cm_names": {},
                    },
                )
                sr["count"] += 1
                sr["calls"] += int(parsed.get("conv_calls") or 0)
                sr["in"] += conv_in
                sr["ca"] += conv_ca
                sr["out"] += conv_out
                sr["fresh"] += conv_fresh
                sr["wo_usd"] += conv_wo_usd
                sr["act_usd"] += conv_act_usd
                for k_m, v_fr in cm_fresh.items():
                    sr["cm_fresh"][k_m] = sr["cm_fresh"].get(k_m, 0) + v_fr
                for k_m, v_c in cm_calls.items():
                    sr["cm_calls"][k_m] = sr["cm_calls"].get(k_m, 0) + v_c
                sr["cm_names"].update(cm_names)
        else:
            p_evs = parsed.get("prompt_events") or []
            if p_evs:
                prompt_events_all.extend(p_evs)
            if ws_name and ws_name.lower() not in constants.CONTAINER_SKIP_DIRS and ws_name.lower() not in constants.GENERIC_DIRS:
                p_cnts = project_op_counts(parsed)
                ws_ops = p_cnts.get(ws_name, 0)
                dom_o = max(p_cnts.values()) if p_cnts else 0
                st_ws = ws_stats.setdefault(ws_name, [0, 0])
                st_ws[0] += 1
                if ws_ops == 0 or dom_o > ws_ops * 3:
                    st_ws[1] += 1
            main_entries.append(
                (
                    cid, parsed, conv_title, ws_name,
                    conv_in, conv_ca, conv_out, conv_fresh,
                    conv_wo_usd, conv_act_usd, cm_fresh, cm_calls, cm_names,
                )
            )

        for day_k, (c, inp, ca, out) in parsed["daily"].items():
            day = daily_agg.setdefault(
                day_k,
                {"date": day_k, "calls": 0, "input": 0, "cache": 0, "output": 0, "fresh": 0, "total": 0, "convIds": set(), "topConvs": []},
            )
            day["calls"] += c
            day["input"] += inp
            day["cache"] += ca
            day["output"] += out
            day["fresh"] += inp + out
            day["total"] += inp + ca + out
            if not is_child:
                day["convIds"].add(cid)
                day["topConvs"].append({"id": cid, "title": conv_title, "calls": c, "fresh": inp + out, "output": out})

    umbrella_dirs = {w for w, (tot, ext) in ws_stats.items() if tot >= 8 and (ext / max(1, tot)) >= 0.4}

    for (
        cid, parsed, conv_title, ws_name,
        conv_in, conv_ca, conv_out, conv_fresh,
        conv_wo_usd, conv_act_usd, cm_fresh, cm_calls, cm_names,
    ) in main_entries:
        ws_key = resolve_conv_workspace(ws_name, parsed, umbrella_dirs)
        r_durs = parsed.get("run_durations") or []
        if r_durs:
            run_durations_agg.extend(float(x) for x in r_durs)
        pe_cur = parsed.get("prompt_eff") or {}
        for pk in ("short", "detailed"):
            pv = pe_cur.get(pk) or [0, 0.0, 0]
            prompt_eff_agg[pk][0] += int(pv[0])
            prompt_eff_agg[pk][1] += float(pv[1])
            prompt_eff_agg[pk][2] += int(pv[2])
        multi_tool_steps_agg += int(parsed.get("multi_tool_steps") or 0)
        max_parallel_tools_agg = max(max_parallel_tools_agg, int(parsed.get("max_parallel_tools") or 0))

        sr = sub_rollup.get(cid)
        m_in = conv_in + (sr["in"] if sr else 0)
        m_ca = conv_ca + (sr["ca"] if sr else 0)
        m_out = conv_out + (sr["out"] if sr else 0)
        m_fresh = conv_fresh + (sr["fresh"] if sr else 0)
        m_wo_usd = conv_wo_usd + (sr["wo_usd"] if sr else 0.0)
        m_act_usd = conv_act_usd + (sr["act_usd"] if sr else 0.0)
        extra_calls = sr["calls"] if sr else 0
        sub_cnt = sr["count"] if sr else 0
        sub_fr = sr["fresh"] if sr else 0
        if sr:
            for k_m, v_fr in sr["cm_fresh"].items():
                cm_fresh[k_m] = cm_fresh.get(k_m, 0) + v_fr
            for k_m, v_c in sr["cm_calls"].items():
                cm_calls[k_m] = cm_calls.get(k_m, 0) + v_c
            cm_names.update(sr["cm_names"])

        if m_fresh > 0:
            c_calls = int(parsed.get("conv_calls") or 0) + extra_calls
            conv_row, conv_det = _build_conv_detail_payload(
                cid, parsed, conv_title, ws_key, parent_children_agg.get(cid, 0),
                m_in, m_ca, m_out, m_fresh, m_wo_usd, m_act_usd,
                cm_fresh, cm_calls, cm_names,
                extra_calls=extra_calls, sub_convs_cnt=sub_cnt, sub_fresh=sub_fr,
            )
            conv_rows.append(conv_row)
            conv_detail_raw[cid] = conv_det
            if not cutoff_str or (parsed.get("first_day") or "") >= cutoff_str:
                details_mem[cid] = conv_det
            wrow = workspaces_agg.setdefault(ws_key, {"name": ws_key, "convs": 0, "calls": 0, "fresh": 0, "output": 0})
            wrow["convs"] += 1
            wrow["calls"] += c_calls
            wrow["fresh"] += m_fresh
            wrow["output"] += m_out

    if cache_dirty:
        save_disk_cache(data_dir, disk_cache)

    days_out: dict[str, dict[str, Any]] = {}
    total_calls = total_input = total_cache = total_output = total_fresh = total_all = 0
    peak_day: dict[str, Any] | None = None
    for day_k, d in daily_agg.items():
        row = {
            "date": day_k,
            "calls": d["calls"],
            "input": d["input"],
            "cache": d["cache"],
            "output": d["output"],
            "fresh": d["fresh"],
            "total": d["total"],
            "convs": len(d["convIds"]),
            "topConvs": sorted(d["topConvs"], key=lambda x: -x["fresh"])[:5],
        }
        days_out[day_k] = row
        total_calls += d["calls"]
        total_input += d["input"]
        total_cache += d["cache"]
        total_output += d["output"]
        total_fresh += d["fresh"]
        total_all += d["total"]
        if peak_day is None or row["fresh"] > peak_day["fresh"]:
            peak_day = row

    today_str = datetime.now().strftime("%Y-%m-%d")
    active_keys = sorted(days_out.keys())
    cur_streak, longest_streak = compute_streaks(active_keys, today_str)
    chrono_icon, chrono_title, chrono_desc, peak_hr = chronotype_label(hourly_calls)

    models_list = sorted(models_agg.values(), key=lambda x: -x["fresh"])
    for m in models_list:
        prompt_t = m["input"] + m["cache"]
        m["cacheHitRate"] = round((m["cache"] / prompt_t) * 100, 1) if prompt_t > 0 else 0.0
        m["sharePct"] = round((m["fresh"] / total_fresh) * 100, 1) if total_fresh > 0 else 0.0
        eff = sorted(m.get("efforts", {}).items(), key=lambda kv: -kv[1])
        m["effortSummary"] = " · ".join(f"{k} {v:,}次" for k, v in eff) if eff else ""
        m["effortBrief"] = f"{len(eff)}档思考" if len(eff) > 1 else (eff[0][0] if len(eff) == 1 else "")

    cmd_cnt = tools_agg.get("run_command", 0)
    read_cnt = sum(tools_agg.get(k, 0) for k in READ_TOOLS)
    write_cnt = sum(tools_agg.get(k, 0) for k in WRITE_TOOLS)
    web_cnt = tools_agg.get("search_web", 0) + tools_agg.get("read_url_content", 0)
    browser_cnt = tools_agg.get("webview_browser", 0) + sum(v for k, v in tools_agg.items() if k.startswith("browser_"))
    total_tool_calls = sum(tools_agg.values())
    tools_summary = {"total": total_tool_calls, "commands": cmd_cnt, "reads": read_cnt, "writes": write_cnt, "webSearches": web_cnt, "browserOps": browser_cnt}

    prompt_total = total_input + total_cache
    cache_hit_rate = round((total_cache / prompt_total) * 100, 1) if prompt_total > 0 else 0.0
    out_chars_est = int(total_output * 0.75)
    est_code_lines = round(total_output / 9)
    a4_pages = round(out_chars_est / 800)
    avg_daily_fresh = round(total_fresh / max(1, len(active_keys)))
    avg_daily_calls = round(total_calls / max(1, len(active_keys)))
    edit_ops = tools_agg.get("edit_file", 0) + tools_agg.get("replace_file_content", 0) + tools_agg.get("multi_replace_file_content", 0)
    new_file_writes = tools_agg.get("write_file", 0) + tools_agg.get("write_to_file", 0)
    mcp_calls = tools_agg.get("call_mcp_tool", 0) + tools_agg.get("list_resources", 0) + tools_agg.get("read_resource", 0)
    task_ops = tools_agg.get("manage_task", 0) + tools_agg.get("schedule", 0)
    workflow_ops = tools_agg.get("run_workflow", 0) + tools_agg.get("schedule", 0)
    agent_msgs = tools_agg.get("invoke_subagent", 0) + tools_agg.get("send_message", 0) + tools_agg.get("manage_subagents", 0) + tools_agg.get("run_workflow", 0)
    plan_ops = tools_agg.get("enter_plan_mode", 0) + tools_agg.get("exit_plan_mode", 0) + tools_agg.get("update_steps", 0) + tools_agg.get("update_focus", 0)
    img_gen_cnt = tools_agg.get("generate_image", 0)

    summary = {
        "activeDays": len(active_keys),
        "currentStreak": cur_streak,
        "longestStreak": longest_streak,
        "totalCalls": total_calls,
        "mainConvs": main_conv_count,
        "subConvs": sub_conv_count,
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
        "threeBodyBooks": round(out_chars_est / 880000, 1),
        "estCodeLines": est_code_lines,
        "a4Pages": a4_pages,
        "paperHeightMeters": round(a4_pages / 10000, 2),
        "devYears": round(est_code_lines / (150 * 365), 1),
        "uniqueFilesCount": len(unique_files_agg),
        "editOps": edit_ops,
        "newFileWrites": new_file_writes,
    }

    today_row = days_out.get(today_str) or {}
    today_fresh = int(today_row.get("fresh") or 0)
    today_calls = int(today_row.get("calls") or 0)
    today_ring = {
        "date": today_str,
        "fresh": today_fresh,
        "calls": today_calls,
        "freshPct": min(999, round((today_fresh / max(1, avg_daily_fresh)) * 100)),
        "callsPct": min(999, round((today_calls / max(1, avg_daily_calls)) * 100)),
        "streakActive": today_str in days_out,
    }
    radar_stats = _build_radar_stats(
        write_cnt, read_cnt, total_thinking_chars, total_thinking_calls,
        cmd_cnt, web_cnt, browser_cnt, sub_conv_count, agent_msgs,
        longest_streak, max_conv_calls,
    )

    lang_map: dict[str, dict[str, Any]] = {}
    for ext_k, cnt in ext_agg.items():
        if ext_k in EXT_LANG_MAP:
            lname, lcol = EXT_LANG_MAP[ext_k]
            row_l = lang_map.setdefault(lname, {"name": lname, "color": lcol, "count": 0})
            row_l["count"] += cnt
    lang_sorted = sorted(lang_map.values(), key=lambda x: -x["count"])
    tot_lang = max(1, sum(x["count"] for x in lang_sorted))
    languages_out = [{**x, "pct": round((x["count"] / tot_lang) * 100, 1)} for x in lang_sorted[:7]]
    if len(lang_sorted) > 7:
        other_cnt = sum(x["count"] for x in lang_sorted[7:])
        languages_out.append({"name": "其他", "color": "#64748b", "count": other_cnt, "pct": round((other_cnt / tot_lang) * 100, 1)})

    workspaces_out = sorted(workspaces_agg.values(), key=lambda x: -x["fresh"])[:8]
    top_convs_out = sorted(conv_rows, key=lambda x: -x["fresh"])[:20]

    top_parents = []
    for p_cid, child_cnt in sorted(parent_children_agg.items(), key=lambda kv: -kv[1])[:5]:
        p_match = next((r for r in conv_rows if r["id"] == p_cid), None)
        top_parents.append({
            "id": p_cid,
            "title": p_match["title"] if p_match else (titles.get(p_cid) or f"任务 {p_cid[:6]}"),
            "children": child_cnt,
            "fresh": p_match["fresh"] if p_match else 0,
        })
    swarm_stats = {
        "parents": len(parent_children_agg),
        "subs": sub_conv_count,
        "maxChildren": max(parent_children_agg.values()) if parent_children_agg else 0,
        "maxDepth": max(1, max_nesting) if sub_conv_count else 0,
        "topParents": top_parents,
    }

    weekly_models_out = []
    for wk_k in sorted(weekly_models_agg.keys())[-12:]:
        wm = weekly_models_agg[wk_k]
        segs = [{"model": mid, "fresh": fr} for mid, fr in sorted(wm.items(), key=lambda kv: -kv[1])]
        try:
            wk_lbl = datetime.strptime(wk_k + "-1", "%G-W%V-%u").strftime("%m/%d")
        except Exception:
            wk_lbl = wk_k[-3:]
        weekly_models_out.append({"week": wk_lbl, "iso": wk_k, "totalFresh": sum(wm.values()), "segments": segs})

    finops_by_model = []
    tot_wo = tot_act = 0.0
    for m in models_list:
        r_in, r_ca, r_out = MODEL_PRICING_PER_M.get(m["model"], DEFAULT_PRICING_PER_M)
        wo_u, act_u, sav_u = calc_model_usd(m["model"], m["input"], m["cache"], m["output"])
        tot_wo += wo_u
        tot_act += act_u
        finops_by_model.append({
            "model": m["model"], "displayName": m["displayName"],
            "withoutCacheUsd": round(wo_u, 1), "actualUsd": round(act_u, 1), "savedUsd": round(sav_u, 1),
            "savedPct": round((sav_u / max(0.01, wo_u)) * 100, 1) if wo_u > 0 else 0.0,
            "rates": {"in": r_in, "cache": r_ca, "out": r_out},
        })
    finops_by_model.sort(key=lambda x: (-x["actualUsd"], -x["withoutCacheUsd"]))
    for fm in finops_by_model:
        fm["sharePct"] = round((fm["actualUsd"] / max(0.1, tot_act)) * 100, 1)
    tot_saved = max(0.0, tot_wo - tot_act)
    avg_daily_usd = round(tot_act / max(1, len(active_keys)), 1)
    finops_out = {
        "totalWithoutCacheUsd": round(tot_wo, 1), "totalActualUsd": round(tot_act, 1),
        "totalSavedUsd": round(tot_saved, 1), "savedPct": round((tot_saved / max(0.1, tot_wo)) * 100, 1),
        "avgDailyUsd": avg_daily_usd, "proj30dUsd": round(avg_daily_usd * 30, 1), "byModel": finops_by_model[:8],
    }
    api_estimate = {
        "withoutCacheUsd": finops_out["totalWithoutCacheUsd"],
        "actualUsd": finops_out["totalActualUsd"],
        "savedUsd": finops_out["totalSavedUsd"],
        "savedPct": finops_out["savedPct"],
    }

    arch_map = {k: {"key": k, "label": v[0], "color": v[1], "rule": v[2], "convs": 0, "calls": 0, "fresh": 0} for k, v in ARCHETYPE_DEFS.items()}
    for r in conv_rows:
        ar = arch_map.get(r.get("archetype") or "feature_build")
        if ar:
            ar["convs"] += 1
            ar["calls"] += r["calls"]
            ar["fresh"] += r["fresh"]
    arch_fresh_tot = max(1, sum(x["fresh"] for x in arch_map.values()))
    archetypes_out = [{**x, "pct": round((x["fresh"] / arch_fresh_tot) * 100, 1)} for x in sorted(arch_map.values(), key=lambda a: -a["fresh"])]

    ctx_sorted = sorted(conv_peak_ctxs)
    ctx_n = max(1, len(ctx_sorted))
    b_counts = [
        ("lt64k", "<64K", sum(1 for v in ctx_sorted if v < 64_000)),
        ("b64_200k", "64K–200K", sum(1 for v in ctx_sorted if 64_000 <= v < 200_000)),
        ("b200_500k", "200K–500K", sum(1 for v in ctx_sorted if 200_000 <= v < 500_000)),
        ("gte500k", "500K+", sum(1 for v in ctx_sorted if v >= 500_000)),
    ]
    err_meta = [("api_net", "上游 API / 流中断"), ("edit_match", "代码定位未命中"), ("state_arg", "状态与参数校验"), ("file_missing", "路径缺失 / 未找到")]
    err_sum = max(1, sum(error_cats_agg.values()))
    context_health_out = {
        "maxCtx": ctx_sorted[-1] if ctx_sorted else 0,
        "avgPeakCtx": round(sum(ctx_sorted) / ctx_n) if ctx_sorted else 0,
        "p90PeakCtx": ctx_sorted[min(len(ctx_sorted) - 1, int(len(ctx_sorted) * 0.9))] if ctx_sorted else 0,
        "totalCheckpoints": total_checkpoints,
        "heavyConvsCount": b_counts[3][2],
        "totalNodes": len(ctx_sorted),
        "buckets": [{"key": k, "label": lbl, "count": cnt, "pct": round((cnt / ctx_n) * 100, 1)} for k, lbl, cnt in b_counts],
        "errorTotal": sum(error_cats_agg.values()),
        "errorCats": [{"key": k, "label": lbl, "count": error_cats_agg.get(k, 0), "pct": round((error_cats_agg.get(k, 0) / err_sum) * 100, 1)} for k, lbl in err_meta],
        "topConvs": [
            {"id": r["id"], "title": r["title"], "workspace": r["workspace"], "maxCtx": r["maxCtx"], "checkpoints": r["checkpoints"], "fresh": r["fresh"], "calls": r["calls"], "topModel": r["topModel"]}
            for r in sorted(conv_rows, key=lambda x: (-x.get("maxCtx", 0), -x["fresh"]))[:5]
            if r.get("maxCtx", 0) > 0
        ],
    }

    anchor_dt = datetime.strptime(active_keys[-1] if active_keys else today_str, "%Y-%m-%d").date()
    c7_fresh = c7_out = c7_calls = c7_tools = c7_think = c7_days = 0
    p7_fresh = p7_out = p7_calls = p7_tools = p7_think = p7_days = 0
    for i in range(7):
        dk_c = (anchor_dt - timedelta(days=i)).strftime("%Y-%m-%d")
        if dk_c in days_out:
            c7_days += 1
            c7_fresh += days_out[dk_c]["fresh"]
            c7_out += days_out[dk_c]["output"]
            c7_calls += days_out[dk_c]["calls"]
        if dk_c in daily_ops_agg:
            c7_tools += daily_ops_agg[dk_c][0]
            c7_think += daily_ops_agg[dk_c][1]

        dk_p = (anchor_dt - timedelta(days=7 + i)).strftime("%Y-%m-%d")
        if dk_p in days_out:
            p7_days += 1
            p7_fresh += days_out[dk_p]["fresh"]
            p7_out += days_out[dk_p]["output"]
            p7_calls += days_out[dk_p]["calls"]
        if dk_p in daily_ops_agg:
            p7_tools += daily_ops_agg[dk_p][0]
            p7_think += daily_ops_agg[dk_p][1]

    momentum_out = {
        "cur7Fresh": c7_fresh, "prev7Fresh": p7_fresh, "freshDeltaPct": pct_delta(c7_fresh, p7_fresh),
        "cur7Output": c7_out, "prev7Output": p7_out, "outputDeltaPct": pct_delta(c7_out, p7_out),
        "cur7Calls": c7_calls, "prev7Calls": p7_calls, "callsDeltaPct": pct_delta(c7_calls, p7_calls),
        "cur7Tools": c7_tools, "prev7Tools": p7_tools, "toolsDeltaPct": pct_delta(c7_tools, p7_tools),
        "cur7Thinking": c7_think, "prev7Thinking": p7_think, "thinkingDeltaPct": pct_delta(c7_think, p7_think),
        "cur7ActiveDays": c7_days, "prev7ActiveDays": p7_days,
    }

    action_specs = [
        ("cmd", "终端命令行执行", "编译、测试、脚本与系统自动化执行", "#38bdf8", cmd_cnt),
        ("write", "源码编写与重构", "新建源码文档、精准局部改写与批量编辑", "#3de066", write_cnt),
        ("read", "源码阅读与检视", "代码文件读取、大纲扫描与上下文检视", "#2dd4bf", read_cnt),
        ("scout", "联网检索与浏览器实操", "实时网页搜索、文档读取与内置浏览器操控", "#818cf8", web_cnt + browser_cnt),
        ("multi", "多代理协作与定时调度", "派发子代理并发、跨代理通信与工作流编排", "#f472b6", agent_msgs + tools_agg.get("schedule", 0)),
        ("mcp", "MCP 外部插件生态", "调用外部 MCP Server 工具与资源扩展", "#c084fc", mcp_calls),
        ("media", "AI 图像生成创作", "驱动图像生成与编辑创作工具", "#fbbf24", img_gen_cnt),
    ]
    action_tot = max(1, sum(x[4] for x in action_specs))
    action_breakdown_out = [
        {"key": k, "label": lbl, "desc": desc, "color": col, "count": cnt, "pct": round((cnt / action_tot) * 100, 1)}
        for k, lbl, desc, col, cnt in sorted(action_specs, key=lambda r: -r[4])
        if cnt > 0
    ]
    tot_t_safe = max(1, total_tool_calls)
    tool_breakdown_out = [{"name": nm, "label": TOOL_LABELS.get(nm, nm), "count": cnt, "pct": round((cnt / tot_t_safe) * 100, 1)} for nm, cnt in sorted(tools_agg.items(), key=lambda kv: -kv[1])[:10]]
    tot_mcp_safe = max(1, sum(mcp_servers_agg.values()))
    mcp_eco_out = [
        {
            "server": srv_n,
            "calls": sc,
            "pct": round((sc / tot_mcp_safe) * 100, 1),
            "topTools": [{"name": k.split("/", 1)[1], "calls": v} for k, v in sorted(mcp_tools_agg.items(), key=lambda kv: -kv[1]) if k.startswith(srv_n + "/")][:3],
        }
        for srv_n, sc in sorted(mcp_servers_agg.items(), key=lambda kv: -kv[1])[:10]
    ]
    tot_cmd_safe = max(1, sum(cmd_bins_agg.values()))
    shell_stack_out = [{"cmd": k, "calls": v, "pct": round((v / tot_cmd_safe) * 100, 1)} for k, v in sorted(cmd_bins_agg.items(), key=lambda kv: -kv[1])[:10]]

    hot_files_out = []
    for fpath_k, frw in sorted(file_rw_agg.items(), key=lambda kv: -(kv[1][0] + kv[1][1]))[:12]:
        r_c, w_c, ext_v, bn, folder_ctx, sample_p = frw
        lname, lcol = EXT_LANG_MAP.get(ext_v, (ext_v.lstrip(".").upper() or "File", "#64748b"))
        hot_files_out.append({"name": bn, "folder": folder_ctx, "ext": ext_v, "lang": lname, "color": lcol, "reads": r_c, "writes": w_c, "total": r_c + w_c, "samplePath": sample_p})

    tot_proj_fresh = max(1, sum(w["fresh"] for w in workspaces_agg.values()))
    projects_out = [{**w, "pct": round((w["fresh"] / tot_proj_fresh) * 100, 1)} for w in sorted(workspaces_agg.values(), key=lambda x: -x["fresh"])[:8]]

    # Anchor lifetime career metrics (streak, today rings, 7D momentum & achievements) even inside 7D/30D windows
    full_data = collect_heatmap_data(data_dir=data_dir, window_days=0, _with_live=False) if wdays > 0 else None
    if full_data:
        full_s = full_data["summary"]
        cur_streak = full_s["currentStreak"]
        longest_streak = full_s["longestStreak"]
        summary["currentStreak"] = cur_streak
        summary["longestStreak"] = longest_streak
        today_ring = full_data["todayRing"]
        momentum_out = full_data["momentum"]
        c7_fresh = momentum_out["cur7Fresh"]
        p7_fresh = momentum_out["prev7Fresh"]
        c7_out = momentum_out["cur7Output"]
        c7_days = momentum_out["cur7ActiveDays"]

    fd = momentum_out["freshDeltaPct"]
    if fd is None:
        mom_metric = f"{c7_days} 天/周"
        mom_body = f"近 7 天累计净耗 {round(c7_fresh / 1e6, 1)}M Tokens、生成 {round(c7_out / 1e6, 1)}M 输出；当前连续 {cur_streak} 天，距历史纪录 {longest_streak} 天仅差 {max(0, longest_streak - cur_streak)} 天。"
        mom_tone = "green"
    else:
        sign = "+" if fd >= 0 else ""
        mom_metric = f"{sign}{fd}%"
        gap_d = max(0, longest_streak - cur_streak)
        gap_txt = "已追平历史最长连击！" if gap_d == 0 and cur_streak > 0 else f"距 {longest_streak} 天纪录差 {gap_d} 天"
        mom_body = f"近 7 日算力较前 7 日 {sign}{fd}%（{round(c7_fresh / 1e6, 1)}M vs {round(p7_fresh / 1e6, 1)}M），当前连击 {cur_streak} 天（{gap_txt}）。"
        mom_tone = "green" if fd >= 0 else "amber"

    top_tool_row = tool_breakdown_out[0] if tool_breakdown_out else {"label": "工具", "pct": 0}
    top2_share = round(sum(m["sharePct"] for m in models_list[:2]), 1)
    top_m_name = models_list[0]["displayName"] if models_list else "AI"
    local_tool_errs = max(0, sum(error_cats_agg.values()) - error_cats_agg.get("api_net", 0))
    edit_match_errs = error_cats_agg.get("edit_match", 0)
    edit_hit_rate = round((max(0, edit_ops - edit_match_errs) / max(1, edit_ops)) * 100, 1) if edit_ops > 0 else 100.0
    tool_clean_rate = round((max(0, total_tool_calls - local_tool_errs) / max(1, total_tool_calls)) * 100, 1) if total_tool_calls > 0 else 100.0

    insights_out = [
        {"id": "momentum", "tag": "节律动量", "tone": mom_tone, "title": "7 日算力趋势与连击状态", "metric": mom_metric, "body": mom_body},
        {"id": "context", "tag": "上下文健康", "tone": "sky", "title": "大窗吞吐与自动压缩负荷", "metric": f"{total_checkpoints} 次压缩", "body": f"单场上下文峰值达 {round(context_health_out['maxCtx'] / 1000):,}K Tokens（P90 {round(context_health_out['p90PeakCtx'] / 1000):,}K），共有 {context_health_out['heavyConvsCount']} 场迈入 500K+ 重型工程。"},
        {"id": "autonomy", "tag": "代理效能", "tone": "purple", "title": "工具自动化与精准命中", "metric": f"命中 {edit_hit_rate}%", "body": f"{top_tool_row['label']} 占比 {top_tool_row['pct']}% 位居第一；局部代码编辑一次命中率 {edit_hit_rate}%，本地工具无报错通过率 {tool_clean_rate}%。"},
        {"id": "finops", "tag": "API 参照", "tone": "gold", "title": "同级 API 缓存减负测算", "metric": f"省 ${finops_out['totalSavedUsd']:,.0f}", "body": f"按公开 API 单价加权折算，Prompt 缓存命中省下 {finops_out['savedPct']}%（日均等效 ${finops_out['avgDailyUsd']}）；{top_m_name} 等前两款主力占 {top2_share}% 算力。"},
    ]

    autonomy_out, prompt_phrases_out = _build_autonomy_and_phrases(
        run_durations_agg,
        prompt_eff_agg,
        multi_tool_steps_agg,
        max_parallel_tools_agg,
        prompt_events_all,
        list(custom_pats := (ui_prefs.get("customPhrases") or [])),
    )
    custom_ai_hits = _scan_custom_ai_phrases(ai_scan_entries, custom_ai_phrases, cutoff_str)
    ai_phrases_out = _build_ai_phrases(ai_stats_agg, ai_rules_agg, custom_ai_phrases, custom_ai_hits)

    detail_ids = {r["id"] for r in sorted(conv_rows, key=lambda x: -x["fresh"])[:25]}
    detail_ids.update(r["id"] for r in sorted(conv_rows, key=lambda x: -x["calls"])[:8])
    detail_ids.update(r["id"] for r in sorted(conv_rows, key=lambda x: -x.get("maxCtx", 0))[:6])
    detail_ids.update(r["id"] for r in sorted(conv_rows, key=lambda x: -x.get("flowMin", 0))[:5])
    detail_ids.update(r["id"] for r in sorted(conv_rows, key=lambda x: -x.get("estUsd", 0))[:5])
    for day_ref in (peak_day, days_out.get(today_str)):
        if day_ref:
            detail_ids.update(tc["id"] for tc in (day_ref.get("topConvs") or []) if tc.get("id"))

    conv_details_out = {cid: conv_detail_raw[cid] for cid in detail_ids if cid in conv_detail_raw}
    conv_index_out = [
        {
            "id": r["id"], "title": r["title"], "workspace": r["workspace"],
            "calls": r["calls"], "fresh": r["fresh"], "topModel": r["topModel"], "maxCtx": r["maxCtx"],
            "firstDate": conv_detail_raw[r["id"]]["firstDate"], "lastDate": conv_detail_raw[r["id"]]["lastDate"],
        }
        for r in sorted(conv_rows, key=lambda x: -x["fresh"])
        if r["id"] in conv_detail_raw
    ]

    leverage_stats = {
        "userPrompts": total_user_prompts, "userChars": total_user_chars, "outChars": out_chars_est,
        "charRatio": round(out_chars_est / max(1, total_user_chars), 1) if total_user_chars > 0 else 0.0,
        "toolsPerPrompt": round(total_tool_calls / max(1, total_user_prompts), 1) if total_user_prompts > 0 else 0.0,
        "errorRecoveries": total_error_events, "localToolErrors": local_tool_errs,
        "editHitRate": edit_hit_rate, "toolCleanRate": tool_clean_rate,
        "longestFlowHours": round(longest_flow_sec / 3600, 1), "totalFlowHours": round(total_flow_sec / 3600, 1),
    }
    max_conv_fresh_r = max(conv_rows, key=lambda r: r["fresh"], default=None)
    max_day_out_r = max(days_out.values(), key=lambda r: r["output"], default=None)
    max_day_calls_r = max(days_out.values(), key=lambda r: r["calls"], default=None)
    max_week_kv = max(weekly_models_agg.items(), key=lambda kv: sum(kv[1].values()), default=None)
    top_swarm_p = top_parents[0] if top_parents else None
    proofs: dict[str, dict[str, Any]] = {}
    for pk, (pval, pcid, ptitle) in champions.items():
        if pval > 0 and pcid:
            proofs[pk] = {"convId": pcid, "convTitle": ptitle[:48]}
    if max_conv_fresh_r and max_conv_fresh_r.get("fresh", 0) > 0:
        proofs["pk_conv_fresh"] = {"convId": max_conv_fresh_r["id"], "convTitle": str(max_conv_fresh_r["title"])[:48]}
    if top_swarm_p and top_swarm_p.get("children", 0) > 0:
        proofs["ag_swarm_peak"] = {"convId": top_swarm_p.get("id", ""), "convTitle": str(top_swarm_p["title"])[:48]}
    if peak_day and peak_day.get("date"):
        proofs["pk_day_fresh"] = {"date": peak_day["date"], "text": f"{peak_day['date']} 创下 {round(peak_day['fresh']/1e6, 1)}M 纪录"}
    if max_day_out_r and max_day_out_r.get("output", 0) > 0:
        proofs["pk_day_output"] = {"date": max_day_out_r["date"], "text": f"{max_day_out_r['date']} 产出 {round(max_day_out_r['output']/1e6, 2)}M"}
    if max_day_calls_r and max_day_calls_r.get("calls", 0) > 0:
        proofs["pk_day_calls"] = {"date": max_day_calls_r["date"], "text": f"{max_day_calls_r['date']} 单日 {max_day_calls_r['calls']:,} 轮"}
    if max_week_kv:
        proofs["tp_peak_week"] = {"text": f"{max_week_kv[0]} 净消耗 {round(sum(max_week_kv[1].values())/1e6, 1)}M"}
    lit_hours = [h for h, cnt in enumerate(hourly_calls) if cnt > 0]
    dark_hours = [f"{h:02d}" for h, cnt in enumerate(hourly_calls) if cnt == 0]
    proofs["fun_24h_clock"] = {
        "lit": lit_hours,
        "text": "24 时辰全点亮！" if not dark_hours else f"待点亮时段：{', '.join(dark_hours[:6])}{'…' if len(dark_hours) > 6 else ''} 点",
    }
    lang_names = [x["name"] for x in lang_sorted[:6]]
    if lang_names:
        proofs["fun_polyglot"] = {"text": f"主力栈：{' · '.join(lang_names)}"}
    proofs["fun_arsenal"] = {"text": f"模型 {len(models_agg)} · MCP {len(mcp_servers_agg)} · CLI {len(cmd_bins_agg)}"}

    extra_stats = {
        "userPrompts": total_user_prompts, "userCharsK": round(total_user_chars / 1000, 1),
        "uniqueFiles": len(unique_files_agg),
        "epicConvs": sum(1 for r in conv_rows if r["calls"] >= 300),
        "megaConvs": sum(1 for r in conv_rows if r["calls"] >= 1000),
        "newFileWrites": new_file_writes, "editOps": edit_ops,
        "maxConvFiles": max_conv_files, "maxConvTools": max_conv_tools,
        "activeWeeks": len(weekly_models_agg),
        "activeMonths": len({dk[:7] for dk in days_out}),
        "maxWeekFreshM": round(max((sum(wm.values()) for wm in weekly_models_agg.values()), default=0) / 1_000_000, 1),
        "daysOver500Calls": sum(1 for r in days_out.values() if r["calls"] >= 500),
        "checkpoints": total_checkpoints,
        "heavyConvs": context_health_out["heavyConvsCount"],
        "maxSingleInK": round(max_single_in / 1000, 1),
        "errorRecoveries": total_error_events,
        "totalFlowHours": round(total_flow_sec / 3600, 1), "longestFlowHours": round(longest_flow_sec / 3600, 1),
        "maxSwarmChildren": swarm_stats["maxChildren"],
        "maxConvFreshM": round((max_conv_fresh_r["fresh"] if max_conv_fresh_r else 0) / 1_000_000, 1),
        "maxConvCalls": max_conv_calls,
        "maxDayOutM": round((max_day_out_r["output"] if max_day_out_r else 0) / 1_000_000, 2),
        "maxDayCalls": max_day_calls_r["calls"] if max_day_calls_r else 0,
        "weekendCalls": weekend_calls,
        "mediaEvents": total_media_events + img_gen_cnt, "imgGenCnt": img_gen_cnt,
        "mcpCalls": mcp_calls, "taskOps": task_ops, "workflowOps": workflow_ops,
        "daysOver10M": sum(1 for r in days_out.values() if r["fresh"] >= 10_000_000),
        "daysOver50M": sum(1 for r in days_out.values() if r["fresh"] >= 50_000_000),
        "daysOver1MOut": sum(1 for r in days_out.values() if r["output"] >= 1_000_000),
        "agentMsgs": agent_msgs, "planOps": plan_ops,
        "autonomyMaxMin": autonomy_out["maxMin"],
        "charRatio": leverage_stats["charRatio"],
        "maxParallelTools": max_parallel_tools_agg,
        "activeHours": len(lit_hours),
        "distinctLangs": len(lang_map),
        "savedUsd": round(finops_out["totalSavedUsd"]),
        "maxCtxK": round(context_health_out["maxCtx"] / 1000, 1),
        "distinctArsenal": len(models_agg) + len(mcp_servers_agg) + len(cmd_bins_agg),
        "proofs": proofs,
    }
    achievements = full_data["achievements"] if full_data else build_achievements(summary, peak_day, tools_summary, hourly_calls, extra_stats)

    result = {
        "windowDays": wdays,
        "today": today_str,
        "firstDate": active_keys[0] if active_keys else today_str,
        "lastDate": active_keys[-1] if active_keys else today_str,
        "prefs": ui_prefs,
        "pluginRepo": load_plugin_repo(),
        "summary": summary,
        "tools": tools_summary,
        "achievements": achievements,
        "peakDay": peak_day,
        "chronotype": {
            "icon": chrono_icon, "title": chrono_title, "desc": chrono_desc,
            "peakHr": peak_hr, "hourlyCalls": hourly_calls, "hourlyFresh": hourly_fresh,
        },
        "models": models_list,
        "days": days_out,
        "todayRing": today_ring,
        "radarStats": radar_stats,
        "leverage": leverage_stats,
        "apiEstimate": api_estimate,
        "punchcard": punchcard_agg,
        "weeklyModels": weekly_models_out,
        "languages": languages_out,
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
        "toolBreakdown": tool_breakdown_out,
        "actionBreakdown": action_breakdown_out,
        "mcpEcosystem": mcp_eco_out,
        "shellStack": shell_stack_out,
        "hotFiles": hot_files_out,
        "projects": projects_out,
        "insights": insights_out,
        "convIndex": conv_index_out,
        "convDetails": conv_details_out,
    }
    if len(results_cache) >= 4:
        results_cache.pop(next(iter(results_cache)))
    results_cache[sig] = result
    if _with_live:
        return {**result, "liveSessions": collect_live_sessions(data_dir=data_dir)}
    return result


def get_single_session_detail(data_dir: str | None = None, conv_id: str = "") -> dict[str, Any] | None:
    """Load full session anatomy for one validated conversation ID on demand."""
    cid = str(conv_id or "").strip()
    if not cid or not _CONV_ID_RE.fullmatch(cid):
        return None
    details_mem = _MEM_CACHE.get("all_details") or {}
    if cid in details_mem:
        cached_det = details_mem[cid]
        curve = get_single_session_curve(cid)
        return {**cached_det, "curve": curve} if curve else cached_det

    data_dir = get_data_dir(data_dir)
    fp = ""
    for root in constants.APP_DATA_ROOTS:
        cand = os.path.join(root, "brain", cid, ".system_generated", "logs", "transcript.jsonl")
        if os.path.isfile(cand):
            fp = cand
            break
    if not fp:
        return None

    disk_cache = _MEM_CACHE.get("disk")
    if disk_cache is None:
        disk_cache = load_disk_cache(data_dir)
        _MEM_CACHE["disk"] = disk_cache

    try:
        st = os.stat(fp)
    except OSError:
        return None
    cached = disk_cache.get(fp)
    if cached and cached.get("mtime") == st.st_mtime and cached.get("size") == st.st_size and cached.get("v9") == CACHE_VERSION:
        parsed = cached
    else:
        parsed = parse_transcript(fp)
        if not parsed:
            return None
        disk_cache[fp] = parsed
        save_disk_cache(data_dir, disk_cache)

    titles, child_cids, conv_workspaces, parent_map, _ = load_conv_meta()
    is_child = cid in child_cids
    conv_title = resolve_conv_title(cid, parsed, is_child, titles)
    ws_key = resolve_conv_workspace(conv_workspaces.get(cid) or "", parsed)
    child_cnt = sum(1 for p in parent_map.values() if p == cid)
    c_in, c_ca, c_out, c_fr, c_wo, c_act, cm_fr, cm_c, cm_nm = _accumulate_conv_models(parsed.get("models") or {})

    _, detail = _build_conv_detail_payload(
        cid, parsed, conv_title, ws_key, child_cnt,
        c_in, c_ca, c_out, c_fr, c_wo, c_act, cm_fr, cm_c, cm_nm,
    )
    _MEM_CACHE.setdefault("all_details", {})[cid] = detail
    curve = get_single_session_curve(cid)
    return {**detail, "curve": curve} if curve else detail
