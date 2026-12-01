"""Antigravity Language Server live trajectory, background task, and context-window state adapter."""

from __future__ import annotations

import json
import os
import re
import sqlite3
import struct
import time
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime
from typing import Any

from . import constants
from .metadata import parse_workspace_name, strip_prefixes

_LS_CACHE: dict[str, Any] = {"roots": (), "addr": None, "csrf": None, "ts": 0.0}

RUNNING_TRAJ_STATUSES = frozenset({"CASCADE_RUN_STATUS_RUNNING"})
CANCELLING_TRAJ_STATUSES = frozenset({"CASCADE_RUN_STATUS_CANCELLING"})
WAITING_TRAJ_STATUSES = frozenset({"CASCADE_RUN_STATUS_WAITING_FOR_USER"})
ACTIVE_TRAJ_STATUSES = RUNNING_TRAJ_STATUSES | CANCELLING_TRAJ_STATUSES | WAITING_TRAJ_STATUSES


def parse_iso_epoch(raw: str | None) -> float:
    """Parse RFC 3339 / SQLite ISO timestamp (nanosecond-safe) to Unix seconds."""
    if not raw:
        return 0.0
    s = str(raw).strip()
    if not s:
        return 0.0
    try:
        norm = s.replace("Z", "+00:00").replace(" ", "T", 1)
        norm = re.sub(r"\.(\d{6})\d+", r".\1", norm)
        return datetime.fromisoformat(norm).timestamp()
    except Exception:
        return 0.0


def infer_max_context_tokens(canon_model: str, peak_ctx: int = 0) -> int:
    """Infer context window ceiling from model family when LS live limit is absent."""
    low = str(canon_model or "").lower()
    if "claude" in low:
        base = 200_000
    else:
        base = 512_000
    if peak_ctx > base:
        if peak_ctx <= 1_000_000:
            return 1_000_000
        return 2_000_000
    return base


def _build_headers(csrf: str, content_type: str = "application/json") -> dict[str, str]:
    return {
        "Content-Type": content_type,
        "Connect-Protocol-Version": "1",
        "x-antigravity-csrf-token": csrf,
        "x-codeium-csrf-token": csrf,
    }


def _probe_health(addr: str, timeout: float = 0.35) -> bool:
    try:
        req = urllib.request.Request(f"http://{addr}/healthz", method="GET")
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            return resp.status == 200
    except Exception:
        return False


def find_language_server_info(force_refresh: bool = False) -> tuple[str | None, str | None]:
    """Locate active Antigravity Language Server address and CSRF token scoped to APP_DATA_ROOTS."""
    roots_sig = tuple(constants.APP_DATA_ROOTS)
    env_addr = os.environ.get("ANTIGRAVITY_LS_ADDRESS")
    env_csrf = os.environ.get("ANTIGRAVITY_CSRF_TOKEN")
    if env_addr and env_csrf:
        return env_addr.replace("localhost:", "127.0.0.1:"), env_csrf

    now = time.monotonic()
    if (
        not force_refresh
        and _LS_CACHE["roots"] == roots_sig
        and _LS_CACHE["addr"]
        and _LS_CACHE["csrf"]
        and (now - _LS_CACHE["ts"] < 25.0)
    ):
        return _LS_CACHE["addr"], _LS_CACHE["csrf"]

    candidates: list[tuple[float, str]] = []
    for root in constants.APP_DATA_ROOTS:
        ddir = os.path.join(root, "daemon")
        if not os.path.isdir(ddir):
            continue
        try:
            for name in os.listdir(ddir):
                if not name.endswith(".json"):
                    continue
                fp = os.path.join(ddir, name)
                try:
                    candidates.append((os.path.getmtime(fp), fp))
                except OSError:
                    continue
        except OSError:
            continue

    candidates.sort(reverse=True)
    for _, fp in candidates[:8]:
        try:
            with open(fp, "r", encoding="utf-8") as f:
                info = json.load(f)
            port = info.get("httpPort")
            csrf = info.get("csrfToken")
            if not port or not csrf:
                continue
            addr = f"127.0.0.1:{port}"
            if _probe_health(addr):
                _LS_CACHE.update({"roots": roots_sig, "addr": addr, "csrf": csrf, "ts": now})
                return addr, csrf
        except Exception:
            continue

    _LS_CACHE.update({"roots": roots_sig, "addr": None, "csrf": None, "ts": now})
    return None, None


def _rpc_ls(
    method: str,
    payload: dict[str, Any] | None,
    addr: str,
    csrf: str,
    timeout: float = 1.6,
) -> dict[str, Any] | None:
    url = f"http://{addr}/exa.language_server_pb.LanguageServerService/{method}"
    body = json.dumps(payload or {}, ensure_ascii=False).encode("utf-8")
    try:
        req = urllib.request.Request(url, data=body, headers=_build_headers(csrf))
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            raw = resp.read().decode("utf-8", errors="ignore")
            data = json.loads(raw) if raw else {}
            return data if isinstance(data, dict) else {}
    except Exception:
        return None


def _stream_agent_state_snapshot(
    cid: str,
    addr: str,
    csrf: str,
    timeout: float = 1.2,
) -> dict[str, Any]:
    """Fetch initial AgentStateUpdate frame (with live contextWindowUsage) in ~10ms."""
    if not cid:
        return {}
    url = f"http://{addr}/exa.language_server_pb.LanguageServerService/StreamAgentStateUpdates"
    payload = {
        "conversationId": cid,
        "initialStepsPageBounds": {"startIndex": 0, "endIndexExclusive": 0},
        "initialGeneratorMetadatasPageBounds": {"startIndex": 0, "endIndexExclusive": 0},
        "initialExecutorMetadatasPageBounds": {"startIndex": 0, "endIndexExclusive": 0},
        "disableRehydration": True,
    }
    raw_json = json.dumps(payload, ensure_ascii=False).encode("utf-8")
    frame = struct.pack(">BI", 0, len(raw_json)) + raw_json
    try:
        req = urllib.request.Request(
            url,
            data=frame,
            headers=_build_headers(csrf, content_type="application/connect+json"),
        )
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            hdr = resp.read(5)
            if len(hdr) != 5:
                return {}
            flags, length = struct.unpack(">BI", hdr)
            if flags != 0 or length <= 0:
                return {}
            body = resp.read(length).decode("utf-8", errors="ignore")
            obj = json.loads(body)
            upd = obj.get("update")
            return upd if isinstance(upd, dict) else {}
    except Exception:
        return {}


def _load_db_runtime_rows() -> dict[str, dict[str, Any]]:
    """Read live status and timestamps from local conversation_summaries.db across APP_DATA_ROOTS."""
    rows: dict[str, dict[str, Any]] = {}
    for root in constants.APP_DATA_ROOTS:
        db = os.path.join(root, "conversation_summaries.db")
        if not os.path.exists(db):
            continue
        try:
            conn = sqlite3.connect(f"file:{db}?mode=ro", uri=True, timeout=1.0)
            cols = {r[1] for r in conn.execute("PRAGMA table_info(conversation_summaries)")}
            sel_cols = ["conversation_id", "title", "parent_conversation_id", "workspace_uris"]
            for opt in ("status", "not_fully_idle", "step_count", "last_modified_time", "last_user_input_time"):
                if opt in cols:
                    sel_cols.append(opt)
            for row in conn.execute(f"SELECT {', '.join(sel_cols)} FROM conversation_summaries"):
                rec = dict(zip(sel_cols, row))
                cid = rec.get("conversation_id") or ""
                if not cid or cid in rows:
                    continue
                rows[cid] = {
                    "title": strip_prefixes(rec.get("title") or ""),
                    "parentId": rec.get("parent_conversation_id") or "",
                    "workspace": parse_workspace_name(rec.get("workspace_uris") or ""),
                    "status": rec.get("status") or "",
                    "notFullyIdle": bool(rec.get("not_fully_idle")),
                    "stepCount": int(rec.get("step_count") or 0),
                    "lastModifiedTs": parse_iso_epoch(rec.get("last_modified_time")),
                    "lastUserInputTs": parse_iso_epoch(rec.get("last_user_input_time")),
                }
            conn.close()
        except Exception:
            continue
    return rows


def _normalize_run_state(status: str, has_bg: bool = False) -> str:
    st = str(status or "")
    if st in RUNNING_TRAJ_STATUSES:
        return "running"
    if st in CANCELLING_TRAJ_STATUSES:
        return "cancelling"
    if st in WAITING_TRAJ_STATUSES:
        return "waiting"
    if has_bg:
        return "running"
    return "idle"


def fetch_live_runtime_index(max_live_probe: int = 12, extra_probe_ids: list[str] | None = None) -> dict[str, Any]:
    """Fetch authoritative live running status, background tasks, and live context-window usage."""
    now = time.time()
    db_rows = _load_db_runtime_rows()
    addr, csrf = find_language_server_info()
    connected = False
    trajs: dict[str, dict[str, Any]] = {}
    bg_tasks: dict[str, list[dict[str, Any]]] = {}

    if addr and csrf:
        traj_resp = _rpc_ls("GetAllCascadeTrajectories", {}, addr, csrf, timeout=1.6)
        if traj_resp is not None:
            connected = True
            raw_sum = traj_resp.get("trajectorySummaries") or {}
            if isinstance(raw_sum, dict):
                trajs = {k: v for k, v in raw_sum.items() if k and isinstance(v, dict)}
            bg_resp = _rpc_ls("ListBackgroundTasks", {}, addr, csrf, timeout=1.0)
            if bg_resp:
                for entry in bg_resp.get("tasks") or []:
                    if not isinstance(entry, dict):
                        continue
                    cid = entry.get("conversationId") or ""
                    task = entry.get("task") or {}
                    if not cid or not isinstance(task, dict):
                        continue
                    bg_tasks.setdefault(cid, []).append(
                        {
                            "taskId": task.get("taskId") or "",
                            "toolName": task.get("toolName") or "",
                            "summary": task.get("toolSummary") or task.get("toolName") or "后台任务",
                            "isDaemon": bool(task.get("isDaemon", False)),
                        }
                    )

    runtime_map: dict[str, dict[str, Any]] = {}
    active_child_roots: set[str] = set()

    if connected:
        for cid, t in trajs.items():
            meta = t.get("trajectoryMetadata") or {}
            parent_id = meta.get("parentConversationId") or (db_rows.get(cid) or {}).get("parentId") or ""
            root_id = meta.get("rootConversationId") or ""
            is_child = bool(parent_id or (root_id and root_id != cid))
            status = t.get("status") or "CASCADE_RUN_STATUS_IDLE"
            if is_child and status in ACTIVE_TRAJ_STATUSES:
                target_root = root_id or parent_id
                if target_root:
                    active_child_roots.add(target_root)
                continue
            if is_child:
                continue

            tasks = bg_tasks.get(cid) or []
            run_state = _normalize_run_state(status, has_bg=bool(tasks))
            ann = t.get("annotations") or {}
            db_info = db_rows.get(cid) or {}
            raw_title = strip_prefixes(ann.get("title") or t.get("summary") or db_info.get("title") or "")
            created_ts = parse_iso_epoch(meta.get("createdAt") or t.get("createdTime"))
            mod_ts = parse_iso_epoch(t.get("lastModifiedTime")) or db_info.get("lastModifiedTs") or 0.0
            runtime_map[cid] = {
                "id": cid,
                "title": raw_title,
                "workspace": db_info.get("workspace") or "",
                "runState": run_state,
                "rawStatus": status,
                "hasBgTask": bool(tasks),
                "bgTasks": tasks,
                "activeChild": False,
                "stepCount": int(t.get("stepCount") or 0),
                "createdTs": created_ts,
                "lastModifiedTs": mod_ts,
                "lastUserInputTs": parse_iso_epoch(t.get("lastUserInputTime")) or db_info.get("lastUserInputTs") or 0.0,
            }

        for root_cid in active_child_roots:
            if root_cid in runtime_map:
                runtime_map[root_cid]["activeChild"] = True
                if runtime_map[root_cid]["runState"] == "idle":
                    runtime_map[root_cid]["runState"] = "running"
    else:
        for cid, db_info in db_rows.items():
            if db_info.get("parentId"):
                continue
            mod_ts = float(db_info.get("lastModifiedTs") or 0.0)
            raw_status = db_info.get("status") or ""
            is_recent_live = (now - mod_ts) <= 300.0 if mod_ts > 0 else False
            run_state = "idle"
            if is_recent_live and (raw_status in ACTIVE_TRAJ_STATUSES or db_info.get("notFullyIdle")):
                run_state = _normalize_run_state(raw_status or "CASCADE_RUN_STATUS_RUNNING")
            runtime_map[cid] = {
                "id": cid,
                "title": db_info.get("title") or "",
                "workspace": db_info.get("workspace") or "",
                "runState": run_state,
                "rawStatus": raw_status,
                "hasBgTask": False,
                "bgTasks": [],
                "activeChild": False,
                "stepCount": int(db_info.get("stepCount") or 0),
                "createdTs": 0.0,
                "lastModifiedTs": mod_ts,
                "lastUserInputTs": float(db_info.get("lastUserInputTs") or 0.0),
            }

    live_snapshots: dict[str, dict[str, Any]] = {}
    if connected and addr and csrf:
        probe_ids = [
            cid for cid, info in runtime_map.items() if info["runState"] != "idle"
        ][: max(0, int(max_live_probe))]
        if extra_probe_ids:
            for eid in extra_probe_ids:
                if eid and eid not in probe_ids and len(probe_ids) < max_live_probe + 2:
                    probe_ids.append(eid)

        if probe_ids:
            with ThreadPoolExecutor(max_workers=min(6, len(probe_ids))) as pool:
                results = list(pool.map(lambda c: (c, _stream_agent_state_snapshot(c, addr, csrf)), probe_ids))
            for cid, upd in results:
                if not upd:
                    continue
                ctx_usage = upd.get("contextWindowUsage") or {}
                steps_len = int(((upd.get("mainTrajectoryUpdate") or {}).get("stepsUpdate") or {}).get("totalLength") or 0)
                live_status = upd.get("status") or ""
                exec_status = upd.get("executorLoopStatus") or ""
                if cid in runtime_map:
                    if live_status in RUNNING_TRAJ_STATUSES or exec_status in RUNNING_TRAJ_STATUSES:
                        runtime_map[cid]["runState"] = "running"
                    elif live_status in CANCELLING_TRAJ_STATUSES:
                        runtime_map[cid]["runState"] = "cancelling"
                    if steps_len > 0:
                        runtime_map[cid]["stepCount"] = max(runtime_map[cid]["stepCount"], steps_len)
                groups = []
                for g in ctx_usage.get("tokenGroups") or []:
                    if isinstance(g, dict) and int(g.get("numTokens") or 0) > 0:
                        groups.append({"name": g.get("name") or "", "tokens": int(g.get("numTokens") or 0)})
                live_snapshots[cid] = {
                    "status": live_status,
                    "executorStatus": exec_status,
                    "stepCount": steps_len,
                    "ctxUsed": int(ctx_usage.get("estimatedTokensUsed") or 0),
                    "ctxMax": int(ctx_usage.get("maxContextTokens") or 0),
                    "ctxStepIndex": int(ctx_usage.get("lastStepIndex") or 0),
                    "tokenGroups": groups,
                }

    return {
        "connected": connected,
        "runtimeMap": runtime_map,
        "dbRows": db_rows,
        "liveSnapshots": live_snapshots,
    }
