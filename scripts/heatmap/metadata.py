"""Normalization, metadata resolution, prompt cleaning, and archetype helpers."""

from __future__ import annotations

import json
import os
import re
import sqlite3
from datetime import datetime, timedelta
from urllib.parse import unquote

from . import constants
from .constants import (
    ARCHETYPE_DEFS,
    CONTAINER_SKIP_DIRS,
    DEFAULT_PRICING_PER_M,
    EFFORT_SUFFIXES,
    GENERIC_DIRS,
    KNOWN_BINS,
    MODEL_LABELS,
    MODEL_PRICING_PER_M,
    PLUGIN_ROOT,
    PS_CMDLET_PREFIXES,
    READ_TOOLS,
    SKIP_SHELL_NOISE,
    WRITE_TOOLS,
)
from .storage import _MEM_CACHE

_WRAPPER_TAG_RE = re.compile(
    r"<(?:ADDITIONAL_METADATA|CONTEXT_SUMMARY|USER_SETTINGS_CHANGE|SYSTEM_MESSAGE|EPHEMERAL_MESSAGE|ATTACHMENT)[^>]*>"
    r".*?</(?:ADDITIONAL_METADATA|CONTEXT_SUMMARY|USER_SETTINGS_CHANGE|SYSTEM_MESSAGE|EPHEMERAL_MESSAGE|ATTACHMENT)>",
    flags=re.S,
)


def canonical_model(model_id: str) -> tuple[str, str, str | None]:
    """Normalize thinking-effort variants into base model family while tracking effort tier."""
    if not model_id or model_id in ("unknown", "gemini-pro-orchestrator-neon", "orchestrator-neon"):
        return "orchestrator-neon", MODEL_LABELS["orchestrator-neon"], None
    low_id = model_id.strip().lower()
    effort = None
    base_id = low_id
    for suf, lbl in EFFORT_SUFFIXES:
        if low_id.endswith(suf):
            base_id = low_id[: -len(suf)]
            effort = lbl
            break
    label = MODEL_LABELS.get(base_id) or MODEL_LABELS.get(low_id)
    if not label:
        if base_id.startswith("model_placeholder_"):
            code = base_id[len("model_placeholder_") :].upper()
            label = f"Preview {code}"
        else:
            parts = base_id.replace("-4-6", "-4.6").replace("-5-5", "-5.5").split("-")
            label = " ".join(p.capitalize() if not p[0].isdigit() else p for p in parts)
    return base_id, label, effort


def calc_model_usd(canon_id: str, inp: int, ca: int, out: int) -> tuple[float, float, float]:
    """Return (without_cache_usd, actual_usd, saved_usd) using public API tier benchmarks."""
    r_in, r_ca, r_out = MODEL_PRICING_PER_M.get(canon_id, DEFAULT_PRICING_PER_M)
    wo = ((inp + ca) * r_in + out * r_out) / 1_000_000.0
    act = (inp * r_in + ca * r_ca + out * r_out) / 1_000_000.0
    return wo, act, max(0.0, wo - act)


def strip_prefixes(title: str) -> str:
    """Remove conversation monitor status glyphs and context-size badges from titles."""
    if not title:
        return ""
    s = re.sub(r"^(?:(?:🟢|🟡|🔵)\s*|\[?[🟠🔴]\s*\d+(?:\.\d+)?[kM]\]?\s*)+", "", title)
    s = re.sub(r"(?:\s*\[?[🟠🔴]\s*\d+(?:\.\d+)?[kM]\]?)+$", "", s)
    return s.strip()


def parse_workspace_name(raw_ws: str) -> str:
    """Extract clean folder basename from serialized file:// workspace URI."""
    if not raw_ws:
        return ""
    uri = ""
    try:
        arr = json.loads(raw_ws)
        if isinstance(arr, list) and arr:
            uri = str(arr[0] or "")
    except Exception:
        uri = str(raw_ws or "")
    if not uri:
        return ""
    p = unquote(uri)
    if p.startswith("file:///"):
        p = p[8:]
    elif p.startswith("file://"):
        p = p[7:]
    p = p.rstrip("/\\")
    return os.path.basename(p.replace("\\", "/")) or ""


def load_conv_meta() -> tuple[dict[str, str], set[str], dict[str, str], dict[str, str], int]:
    """Load conversation titles, parent-child links, and workspace names (mtime-memoized)."""
    sig_parts: list[tuple[float, float]] = []
    for root in constants.APP_DATA_ROOTS:
        db = os.path.join(root, "conversation_summaries.db")
        annot_dir = os.path.join(root, "annotations")
        try:
            db_mt = os.stat(db).st_mtime
        except OSError:
            db_mt = 0.0
        try:
            an_mt = os.stat(annot_dir).st_mtime
        except OSError:
            an_mt = 0.0
        sig_parts.append((db_mt, an_mt))
    meta_sig = tuple(sig_parts)
    if _MEM_CACHE.get("meta_sig") == meta_sig and _MEM_CACHE.get("meta_val") is not None:
        return _MEM_CACHE["meta_val"]

    titles: dict[str, str] = {}
    children: set[str] = set()
    workspaces: dict[str, str] = {}
    parent_map: dict[str, str] = {}
    max_nesting = 0
    for root in constants.APP_DATA_ROOTS:
        db = os.path.join(root, "conversation_summaries.db")
        if os.path.exists(db):
            try:
                conn = sqlite3.connect(f"file:{db}?mode=ro", uri=True, timeout=1.5)
                for cid, title, parent, ws_raw, nest in conn.execute(
                    "SELECT conversation_id, title, parent_conversation_id, workspace_uris, nesting_depth "
                    "FROM conversation_summaries"
                ):
                    if not cid:
                        continue
                    if parent:
                        children.add(cid)
                        parent_map.setdefault(cid, parent)
                    if nest and int(nest) > max_nesting:
                        max_nesting = int(nest)
                    if ws_raw and cid not in workspaces:
                        ws_name = parse_workspace_name(ws_raw)
                        if ws_name:
                            workspaces[cid] = ws_name
                    if title and cid not in titles:
                        titles[cid] = strip_prefixes(title)
                conn.close()
            except Exception:
                pass
        annot_dir = os.path.join(root, "annotations")
        if os.path.isdir(annot_dir):
            try:
                for fn in os.listdir(annot_dir):
                    if not fn.endswith(".pbtxt"):
                        continue
                    cid = fn[:-6]
                    if cid in titles:
                        continue
                    try:
                        with open(os.path.join(annot_dir, fn), "r", encoding="utf-8", errors="ignore") as f:
                            txt = f.read()
                        m = re.search(r'title:"((?:\\.|[^"\\])*)"', txt)
                        if m:
                            t = strip_prefixes(m.group(1))
                            if t:
                                titles[cid] = t
                    except Exception:
                        pass
            except OSError:
                pass
    meta_val = (titles, children, workspaces, parent_map, max_nesting)
    _MEM_CACHE["meta_sig"] = meta_sig
    _MEM_CACHE["meta_val"] = meta_val
    return meta_val


def normalize_cmd_bin(cmd_line: str) -> str:
    """Identify primary shell/CLI runtime binary after stripping PowerShell preamble boilerplate."""
    s = str(cmd_line or "").strip()
    if not s:
        return ""
    s = re.sub(r'^["\'\s]*(?:\\+[ntr])+', "", s).strip()
    low = s.lower()
    if "@'" in s and ("| python" in low or "python.exe" in low):
        return "python"
    if re.match(r"^(?:import|from|with\s+open)\s+[a-z_\"']", low) or "import " in low[:40]:
        if "python" in low or "import " in low[:40]:
            return "python"

    parts = [p.strip() for p in s.split(";") if p.strip()]
    chosen = parts[0] if parts else s
    for p in parts:
        pl = re.sub(r'^["\'\s]*(?:\\+[ntr])+', "", p.lower()).strip()
        if (
            pl.startswith("$erroractionpreference")
            or pl.startswith("[console]::")
            or pl.startswith("chcp")
            or re.match(r"^(?:cd|set-location|pushd|push-location)\b", pl)
            or re.match(r"^\$env:", pl)
        ):
            continue
        chosen = p
        break

    chosen = re.sub(r'^["\'\s]*(?:\\+[ntr])+', "", chosen).strip()
    toks = chosen.split()
    first_tok = toks[0].strip("\"'&|()").lower() if toks else ""
    if not first_tok or first_tok.startswith("$") or first_tok in ("@", "@'", "{", "}", "#", "&"):
        if "python" in low:
            return "python"
        if "node" in low or first_tok in ("const", "let", "async"):
            return "node"
        return ""
    if first_tok in ("const", "let", "await", "import") and any(
        k in low for k in ("require(", "playwright", "node", "fs.")
    ):
        return "node"

    base = os.path.basename(first_tok.replace("\\", "/"))
    for ext in (".exe", ".cmd", ".bat"):
        if base.endswith(ext):
            base = base[: -len(ext)]
            break
    if base.startswith(PS_CMDLET_PREFIXES) or base in ("powershell", "pwsh", "foreach", "function"):
        return "powershell"
    if base in ("python3", "py") or base.startswith("python3."):
        return "python"
    if base in SKIP_SHELL_NOISE:
        return ""
    if base in KNOWN_BINS or re.match(r"^[a-z0-9][a-z0-9._-]{1,18}$", base):
        return base
    return ""


def classify_error_kind(err_val) -> str:
    """Categorize tool/step failures into 4 honest root-cause buckets."""
    s = str(err_val or "").lower()
    if not s:
        return "state_arg"
    if any(
        k in s
        for k in (
            "api error", "stream", "eof", "timeout", "request failed", "interrupted",
            "network", "status 5", "status 429", "no summary returned", "fetch document",
        )
    ):
        return "api_net"
    if any(k in s for k in ("target content", "not found in the file", "target not found", "replace")):
        return "edit_match"
    if any(k in s for k in ("file does not exist", "cannot find path", "no such file", "enoent")):
        return "file_missing"
    return "state_arg"


def short_project_file(fwd_path: str) -> tuple[str, str, bool, str]:
    """Return (display_folder, basename, is_scratch, proj_root) preserving case."""
    parts = [x for x in fwd_path.split("/") if x]
    bn = parts[-1] if parts else ""
    low = fwd_path.lower()
    is_scratch = "/.gemini/antigravity/brain/" in low

    proj_root = ""
    if not is_scratch:
        if "/plugins/" in low:
            idx_pos = low.index("/plugins/") + len("/plugins/")
            seg = fwd_path[idx_pos:].split("/")[0]
            if seg:
                proj_root = seg
        elif "/scratch/" in low:
            idx_pos = low.index("/scratch/") + len("/scratch/")
            seg = fwd_path[idx_pos:].split("/")[0]
            if seg and "." not in seg:
                proj_root = seg
        else:
            clean_parts = [
                p for p in parts[:-1]
                if ":" not in p
                and not p.startswith(".")
                and p.lower() not in CONTAINER_SKIP_DIRS
                and p.lower() not in GENERIC_DIRS
                and not re.match(r"^\d{4}-\d{2}-\d{2}$", p)
            ]
            if clean_parts:
                proj_root = clean_parts[0]

    folder_ctx = proj_root
    if not folder_ctx and len(parts) >= 2:
        for p in reversed(parts[:-1]):
            pl = p.lower()
            if ":" in p or pl in ("administrator", "users"):
                continue
            if pl not in GENERIC_DIRS:
                folder_ctx = p
                break
        if not folder_ctx:
            folder_ctx = parts[-2]
    return folder_ctx, bn, is_scratch, proj_root


def extract_file_info(tc_args) -> tuple[str, str, str, bool, str]:
    """Extract normalized path, extension, basename, scratch flag, and project folder."""
    if not isinstance(tc_args, dict):
        return "", "", "", False, ""
    raw_p = (
        tc_args.get("Path")
        or tc_args.get("TargetFile")
        or tc_args.get("AbsolutePath")
        or tc_args.get("path")
        or ""
    )
    p = str(raw_p).strip().strip('"').strip("'").strip()
    if not p:
        return "", "", "", False, ""
    fwd = re.sub(r"[\\/]+", "/", p).strip()
    low = fwd.lower()
    if "/browser_sandbox/" in low or "/.system_generated/" in low or "/appdata/local/temp/" in low:
        return "", "", "", False, ""
    _, ext = os.path.splitext(low)
    folder_ctx, bn, is_scratch, proj_root = short_project_file(fwd)
    return low, (ext if 1 < len(ext) <= 8 else ""), bn, is_scratch, proj_root or folder_ctx


def clean_user_prompt_body(raw_txt: str) -> str:
    """Strip Antigravity system/context XML wrappers and return normalized user prompt text."""
    txt = str(raw_txt or "").strip()
    if not txt:
        return ""
    m = re.search(r"<USER_REQUEST>\s*(.*?)\s*</USER_REQUEST>", txt, flags=re.S)
    if m:
        txt = m.group(1).strip()
    txt = _WRAPPER_TAG_RE.sub("", txt)
    txt = re.sub(r"</?USER_REQUEST>", "", txt)
    txt = re.sub(r"\[Attachment:[^\]]*\]", "", txt)
    return re.sub(r"\s+", " ", txt).strip()


def clean_user_prompt_snippet(raw_txt: str) -> str:
    """Extract concise non-trivial prompt headline suitable as fallback session title."""
    txt = clean_user_prompt_body(raw_txt)
    low = txt.lower()
    if not txt or low in ("new", "hi", "hello", "test", "继续", "1", "ok") or len(txt) <= 2:
        return ""
    return txt[:42].rstrip() + ("…" if len(txt) > 42 else "")


_AI_CODE_BLOCK_RE = re.compile(r"```[\s\S]*?```", re.S)
_AI_INLINE_CODE_RE = re.compile(r"`[^`\n]+`")
_AI_MD_LINK_RE = re.compile(r"\[([^\]]+)\]\([^)]+\)")
_AI_URL_RE = re.compile(r"https?://\S+|file:///\S+")
_AI_PATH_RE = re.compile(r"[A-Za-z]:\\[^\s]+|/(?:[A-Za-z0-9._-]+/){2,}[A-Za-z0-9._-]*")


def clean_ai_reply_text(raw_txt: str) -> str:
    """Strip code blocks, inline code, URLs, and paths so AI phrase stats count natural prose only."""
    txt = str(raw_txt or "").strip()
    if not txt:
        return ""
    txt = _AI_CODE_BLOCK_RE.sub(" ", txt)
    txt = _AI_INLINE_CODE_RE.sub(" ", txt)
    txt = _AI_MD_LINK_RE.sub(r"\1", txt)
    txt = _AI_URL_RE.sub(" ", txt)
    txt = _AI_PATH_RE.sub(" ", txt)
    return re.sub(r"\s+", " ", txt).strip()


def compile_user_wildcard(pat: str) -> re.Pattern[str] | None:
    """Compile user-supplied glob pattern (* / ?) into a case-insensitive regex."""
    s = str(pat or "").strip()
    if not s:
        return None
    parts = []
    for ch in s:
        if ch == "*":
            parts.append(".*?")
        elif ch in ("?", "？"):
            parts.append(".")
        else:
            parts.append(re.escape(ch))
    try:
        return re.compile("".join(parts), re.I)
    except Exception:
        return None


def project_op_counts(parsed: dict) -> dict[str, int]:
    """Tally file read+write operations grouped by clean project root directory."""
    p_cnts: dict[str, int] = {}
    for frw in (parsed.get("file_rw") or {}).values():
        pdir = frw[4] if len(frw) > 4 else ""
        if (
            pdir
            and pdir.lower() not in GENERIC_DIRS
            and pdir.lower() not in CONTAINER_SKIP_DIRS
            and not pdir.startswith("new-chat-")
            and ":" not in pdir
        ):
            p_cnts[pdir] = p_cnts.get(pdir, 0) + int(frw[0]) + int(frw[1])
    return p_cnts


def resolve_conv_workspace(ws_name: str, parsed: dict, umbrella_dirs: set[str] | None = None) -> str:
    """Resolve effective project name using dominant touched codebase ops and generic umbrella detection."""
    p_cnts = project_op_counts(parsed)
    dom_proj, dom_ops = max(p_cnts.items(), key=lambda kv: kv[1]) if p_cnts else ("", 0)
    ws_touched_ops = p_cnts.get(ws_name, 0) if ws_name else 0
    is_umbrella = bool(umbrella_dirs and ws_name in umbrella_dirs)
    if ws_name and ws_name.lower() not in CONTAINER_SKIP_DIRS and ws_name.lower() not in GENERIC_DIRS:
        if dom_proj and dom_proj != ws_name and dom_ops >= max(15, ws_touched_ops * 5):
            return dom_proj
        if is_umbrella and ws_touched_ops < 10 and dom_ops >= 3:
            return dom_proj
        if is_umbrella and ws_touched_ops == 0:
            return "通用探索与日常任务"
        return ws_name
    if dom_proj:
        return dom_proj
    return "通用探索与临时会话"


def resolve_conv_title(cid: str, parsed: dict, is_child: bool, titles: dict[str, str]) -> str:
    """Return user-readable conversation title with first-prompt fallback for generic names."""
    raw_db_title = (titles.get(cid) or "").strip()
    is_generic = (not raw_db_title) or raw_db_title.lower() in ("新的对话", "new conversation", "untitled")
    fp_snip = (parsed.get("first_prompt") or "").strip()
    if is_generic and fp_snip:
        return fp_snip
    if raw_db_title:
        return raw_db_title
    return f"子代理 {cid[:6]}" if is_child else f"对话 {cid[:8]}"


def find_root_parent(cid: str, parent_map: dict[str, str], child_cids: set[str]) -> str:
    """Walk parent_map (up to 10 hops) to attribute subagent activity to its root main conversation."""
    cur = cid
    seen: set[str] = set()
    for _ in range(10):
        if cur in seen:
            break
        seen.add(cur)
        p = parent_map.get(cur)
        if not p:
            break
        cur = p
        if cur not in child_cids:
            return cur
    return cur if cur != cid and cur not in child_cids else (parent_map.get(cid) or "")


def classify_conv_archetype(
    title: str,
    tools: dict,
    file_exts: dict,
    errors: int,
    calls: int,
    children: int,
) -> str:
    """Calibrated multi-signal archetype classification across build, ops, research, debug, UI & swarm."""
    t = (title or "").lower()
    tot_tools = max(1, sum(int(v) for v in (tools or {}).values()))
    cmd_c = int((tools or {}).get("run_command", 0))
    read_c = sum(int((tools or {}).get(k, 0)) for k in READ_TOOLS)
    write_c = sum(int((tools or {}).get(k, 0)) for k in WRITE_TOOLS)
    rw_c = max(1, read_c + write_c)
    web_c = int((tools or {}).get("search_web", 0)) + int((tools or {}).get("read_url_content", 0))
    browser_c = int((tools or {}).get("webview_browser", 0)) + sum(
        int(v) for k, v in (tools or {}).items() if str(k).startswith("browser_")
    )
    sub_c = int((tools or {}).get("invoke_subagent", 0))
    swarm_c = sub_c + int((tools or {}).get("send_message", 0)) + int((tools or {}).get("run_workflow", 0))
    mcp_c = int((tools or {}).get("call_mcp_tool", 0)) + int((tools or {}).get("schedule", 0))
    imggen_c = int((tools or {}).get("generate_image", 0))
    markup_c = sum(
        int((file_exts or {}).get(k, 0))
        for k in (".html", ".htm", ".css", ".scss", ".jsx", ".tsx", ".svg")
    )
    js_c = sum(int((file_exts or {}).get(k, 0)) for k in (".js", ".mjs", ".ts"))
    ui_ext_c = markup_c + (
        js_c if markup_c >= 2 or any(k in t for k in ("ui", "前端", "海报", "热力图", "页面", "网页", "插件")) else 0
    )

    scores = {k: 0 for k in ARCHETYPE_DEFS}

    if children >= 4:
        scores["swarm_arch"] += 45 + min(30, children * 3)
    if sub_c >= 5:
        scores["swarm_arch"] += 30
    if swarm_c / tot_tools >= 0.08 and swarm_c >= 4:
        scores["swarm_arch"] += 35
    if any(k in t for k in ("集群", "swarm", "多代理", "编排")):
        scores["swarm_arch"] += 45

    if imggen_c >= 1:
        scores["ui_visual"] += 45
    if browser_c >= 6:
        scores["ui_visual"] += 30
    if ui_ext_c >= 6 and ui_ext_c / rw_c >= 0.22:
        scores["ui_visual"] += 45
    if ui_ext_c >= 150:
        scores["ui_visual"] += 20
    if any(
        k in t
        for k in (
            "ui", "海报", "热力图", "前端", "样式", "视觉", "界面",
            "css", "拼豆", "pindou", "美化", "勋章", "html", "页面", "网页", "主题", "动画",
        )
    ):
        scores["ui_visual"] += 35

    if calls >= 10 and errors / max(1, calls) >= 0.045:
        scores["debug_fix"] += 45
    if errors >= 45:
        scores["debug_fix"] += 25
    if any(k in t for k in ("fix", "bug", "卡住", "报错", "修复", "排查", "失败", "调试", "debug", "异常", "崩溃")):
        scores["debug_fix"] += 45

    if web_c >= 8 and web_c / tot_tools >= 0.10:
        scores["research"] += 40
    if web_c >= 80:
        scores["research"] += 20
    if read_c > write_c * 2.2 and read_c >= 12:
        scores["research"] += 35
    if any(k in t for k in ("分析", "研究", "调研", "阅读", "查找", "探索", "推荐", "对比", "攻略", "review", "了解")):
        scores["research"] += 35

    if cmd_c / tot_tools >= 0.50:
        scores["ops_auto"] += 40
    if cmd_c >= 400 and cmd_c >= rw_c * 1.2:
        scores["ops_auto"] += 25
    if mcp_c >= 5:
        scores["ops_auto"] += 25
    if any(
        k in t
        for k in (
            "自动", "脚本", "监控", "额度", "配置", "部署", "cli", "同步",
            "清理", "下载", "上传", "安装", "推送", "github", "git", "计划任务",
        )
    ):
        scores["ops_auto"] += 35

    if write_c >= 10:
        scores["feature_build"] += 20
    if write_c / rw_c >= 0.35 and write_c >= 5:
        scores["feature_build"] += 25
    if cmd_c / tot_tools < 0.50 and write_c >= 5:
        scores["feature_build"] += 15
    if any(
        k in t
        for k in ("实现", "新增", "开发", "功能", "模块", "制作", "生成", "编写", "设计", "构建", "重构", "优化", "插件", "mod", "联机")
    ):
        scores["feature_build"] += 25

    if max(scores.values()) < 15:
        return "feature_build"
    priority = ("ui_visual", "debug_fix", "swarm_arch", "ops_auto", "research", "feature_build")
    return max(priority, key=lambda k: (scores[k], -priority.index(k)))


def load_plugin_repo() -> str:
    """Read repository URL from plugin.json when present."""
    pj = os.path.join(PLUGIN_ROOT, "plugin.json")
    try:
        with open(pj, "r", encoding="utf-8") as f:
            meta = json.load(f)
        repo = meta.get("repository")
        if isinstance(repo, str):
            return repo.strip()
        if isinstance(repo, dict):
            return str(repo.get("url") or "").strip()
    except Exception:
        pass
    return ""


def compute_streaks(active_day_keys: list[str], today_str: str) -> tuple[int, int]:
    """Compute (current_streak, longest_streak) in calendar days."""
    if not active_day_keys:
        return 0, 0
    day_dates = sorted({datetime.strptime(d, "%Y-%m-%d").date() for d in active_day_keys})
    longest = 1
    cur = 1
    for i in range(1, len(day_dates)):
        if (day_dates[i] - day_dates[i - 1]).days == 1:
            cur += 1
            if cur > longest:
                longest = cur
        else:
            cur = 1

    today_d = datetime.strptime(today_str, "%Y-%m-%d").date()
    day_set = set(day_dates)
    current_streak = 0
    cursor = today_d if today_d in day_set else (today_d - timedelta(days=1))
    while cursor in day_set:
        current_streak += 1
        cursor -= timedelta(days=1)

    return current_streak, longest


def chronotype_label(hourly_calls: list[int]) -> tuple[str, str, str, int]:
    """Determine coding chronotype badge from 24-hour call distribution."""
    total = sum(hourly_calls)
    if total == 0:
        return "owl", "蓄力观察", "0%", 0
    peak_hr = max(range(24), key=lambda h: hourly_calls[h])
    late_night = sum(hourly_calls[0:6])
    evening = sum(hourly_calls[19:24])
    morning = sum(hourly_calls[6:12])
    afternoon = sum(hourly_calls[12:19])

    late_pct = round((late_night / total) * 100, 1)
    if peak_hr in range(0, 6) or late_pct >= 28:
        return "owl", "凌晨战神", f"00–05 占比 {late_pct}% · 峰值 {peak_hr:02d}:00", peak_hr
    if evening >= max(morning, afternoon, late_night):
        return "moon", "夜航架构师", f"19–24 黄金时段 · 峰值 {peak_hr:02d}:00", peak_hr
    if morning >= max(afternoon, evening, late_night):
        return "sun", "晨曦开发者", f"06–11 黄金时段 · 峰值 {peak_hr:02d}:00", peak_hr
    return "bolt", "午后全速极客", f"12–18 黄金时段 · 峰值 {peak_hr:02d}:00", peak_hr


def pct_delta(cur: int, prev: int) -> int | None:
    """Clamped percentage delta between current and baseline windows."""
    if prev <= 0:
        return None
    val = round(((cur - prev) / prev) * 100)
    return max(-99, min(999, val))
