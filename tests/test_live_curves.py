from __future__ import annotations

import json
import os
from datetime import datetime, timedelta, timezone

import pytest

from heatmap import constants, live_sessions, session_curve, storage


def _iso(base_dt: datetime, offset_sec: int) -> str:
    return (base_dt + timedelta(seconds=offset_sec)).isoformat()


def _write_jsonl(path: str, rows: list[dict], mtime: float | None = None) -> None:
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w", encoding="utf-8", newline="\n") as f:
        for row in rows:
            f.write(json.dumps(row, ensure_ascii=False) + "\n")
    if mtime is not None:
        os.utime(path, (mtime, mtime))


def _reset_env(monkeypatch: pytest.MonkeyPatch, app_root: str) -> None:
    monkeypatch.setattr(constants, "APP_DATA_ROOTS", [app_root])
    monkeypatch.delenv("ANTIGRAVITY_LS_ADDRESS", raising=False)
    monkeypatch.delenv("ANTIGRAVITY_CSRF_TOKEN", raising=False)
    storage._MEM_CACHE.clear()


def test_birth_anchor_checkpoint_reclaim_and_surge_attribution(tmp_path, monkeypatch):
    app_root = tmp_path / "antigravity"
    _reset_env(monkeypatch, str(app_root))

    now_dt = datetime.now(timezone.utc)
    base_dt = now_dt - timedelta(minutes=25)
    fp = app_root / "brain" / "conv_main_001" / ".system_generated" / "logs" / "transcript.jsonl"

    rows = [
        {
            "type": "USER_INPUT",
            "source": "USER_EXPLICIT",
            "step_index": 0,
            "created_at": _iso(base_dt, 0),
            "content": "重构认证模块基础结构",
        },
        {
            "type": "PLANNER_RESPONSE",
            "model": "gemini-3-pro",
            "step_index": 1,
            "created_at": _iso(base_dt, 15),
            "input_tokens": 10_000,
            "cache_read_tokens": 0,
            "output_tokens": 1_000,
        },
        {
            "type": "PLANNER_RESPONSE",
            "model": "gemini-3-pro",
            "step_index": 2,
            "created_at": _iso(base_dt, 45),
            "input_tokens": 2_000,
            "cache_read_tokens": 11_000,
            "output_tokens": 700,
        },
        {
            "type": "PLANNER_RESPONSE",
            "model": "gemini-3-pro",
            "step_index": 3,
            "created_at": _iso(base_dt, 75),
            "input_tokens": 2_200,
            "cache_read_tokens": 13_000,
            "output_tokens": 800,
        },
        {
            "type": "USER_INPUT",
            "source": "USER_EXPLICIT",
            "step_index": 4,
            "created_at": _iso(base_dt, 110),
            "content": "全量扫描仓库 500 个文件并生成架构审计报告",
        },
        {
            "type": "PLANNER_RESPONSE",
            "model": "gemini-3-pro",
            "step_index": 5,
            "created_at": _iso(base_dt, 140),
            "input_tokens": 82_000,
            "cache_read_tokens": 18_000,
            "output_tokens": 6_500,
        },
        {
            "type": "PLANNER_RESPONSE",
            "model": "gemini-3-pro",
            "step_index": 6,
            "created_at": _iso(base_dt, 180),
            "input_tokens": 60_000,
            "cache_read_tokens": 80_000,
            "output_tokens": 5_000,
        },
        {
            "type": "CHECKPOINT",
            "step_index": 7,
            "created_at": _iso(base_dt, 200),
        },
        {
            "type": "PLANNER_RESPONSE",
            "model": "gemini-3-pro",
            "step_index": 8,
            "created_at": _iso(base_dt, 220),
            "input_tokens": 4_000,
            "cache_read_tokens": 16_000,
            "output_tokens": 600,
        },
    ]
    _write_jsonl(str(fp), rows)

    curve = session_curve.build_session_curve("conv_main_001", now_ts=now_dt.timestamp())
    assert curve is not None
    assert curve["ctxBirth"] == 10_000
    assert curve["checkpoints"] == 1
    assert curve["calls"] == 6

    pts = curve["points"]
    assert pts[0]["k"] == "B"
    assert pts[0]["s"] == 0
    assert pts[0]["cf"] == 0
    assert pts[0]["ctx"] == 0

    ckpt_pts = [p for p in pts if p.get("ckpt")]
    assert len(ckpt_pts) == 1
    assert ckpt_pts[0]["rec"] == 120_000

    surge_pts = [p for p in pts if p.get("surge")]
    assert len(surge_pts) >= 1
    prompts_map = curve["promptsMap"]
    attributed = [prompts_map.get(str(p["tid"]), {}).get("p", "") for p in surge_pts]
    assert any("全量扫描仓库 500 个文件" in p for p in attributed)
    assert curve["topPrompts"][0]["prompt"].startswith("全量扫描仓库 500 个文件")


def test_incremental_tail_parse_zoom_slice_and_validation(tmp_path, monkeypatch):
    app_root = tmp_path / "antigravity"
    _reset_env(monkeypatch, str(app_root))

    assert session_curve.find_transcript_path("../etc/passwd") == ""
    assert session_curve.build_session_curve("bad/id") is None

    now_dt = datetime.now(timezone.utc)
    base_dt = now_dt - timedelta(minutes=15)
    fp = app_root / "brain" / "conv_inc_002" / ".system_generated" / "logs" / "transcript.jsonl"

    initial_rows = [
        {"type": "USER_INPUT", "source": "USER_EXPLICIT", "step_index": 0, "created_at": _iso(base_dt, 0), "content": "第一步初始化"},
        {"type": "PLANNER_RESPONSE", "model": "gemini-3-flash", "step_index": 1, "created_at": _iso(base_dt, 20), "input_tokens": 5_000, "cache_read_tokens": 0, "output_tokens": 400},
        {"type": "PLANNER_RESPONSE", "model": "gemini-3-flash", "step_index": 2, "created_at": _iso(base_dt, 50), "input_tokens": 3_000, "cache_read_tokens": 5_000, "output_tokens": 500},
        {"type": "PLANNER_RESPONSE", "model": "gemini-3-flash", "step_index": 3, "created_at": _iso(base_dt, 80), "input_tokens": 4_000, "cache_read_tokens": 8_000, "output_tokens": 600},
        {"type": "PLANNER_RESPONSE", "model": "gemini-3-flash", "step_index": 4, "created_at": _iso(base_dt, 110), "input_tokens": 3_500, "cache_read_tokens": 11_000, "output_tokens": 450},
    ]
    _write_jsonl(str(fp), initial_rows)

    c1 = session_curve.build_session_curve("conv_inc_002", now_ts=now_dt.timestamp())
    assert c1 is not None
    assert c1["totalRawPoints"] == 5
    assert c1["totalFresh"] == 5400 + 3500 + 4600 + 3950

    with open(fp, "a", encoding="utf-8", newline="\n") as f:
        f.write(json.dumps({"type": "USER_INPUT", "source": "USER_EXPLICIT", "step_index": 5, "created_at": _iso(base_dt, 140), "content": "追加性能剖析"}, ensure_ascii=False) + "\n")
        f.write(json.dumps({"type": "PLANNER_RESPONSE", "model": "gemini-3-flash", "step_index": 6, "created_at": _iso(base_dt, 170), "input_tokens": 12_000, "cache_read_tokens": 12_000, "output_tokens": 1_200}) + "\n")

    c2 = session_curve.build_session_curve("conv_inc_002", now_ts=now_dt.timestamp())
    assert c2 is not None
    assert c2["totalRawPoints"] == 6
    assert c2["totalFresh"] == c1["totalFresh"] + 13_200
    assert any("追加性能剖析" in tp["prompt"] for tp in c2["topPrompts"])

    zoomed = session_curve.build_session_curve("conv_inc_002", start_step=2, end_step=4, now_ts=now_dt.timestamp())
    assert zoomed is not None
    assert zoomed["isZoomSlice"] is True
    assert len(zoomed["points"]) < c2["totalRawPoints"]


def test_subagent_rollup_cache_miss_and_live_tip(tmp_path, monkeypatch):
    app_root = tmp_path / "antigravity"
    _reset_env(monkeypatch, str(app_root))

    now_dt = datetime.now(timezone.utc)
    base_dt = now_dt - timedelta(minutes=8)

    fp_main = app_root / "brain" / "conv_parent_003" / ".system_generated" / "logs" / "transcript.jsonl"
    fp_child = app_root / "brain" / "conv_child_003" / ".system_generated" / "logs" / "transcript.jsonl"

    _write_jsonl(str(fp_main), [
        {"type": "USER_INPUT", "source": "USER_EXPLICIT", "step_index": 0, "created_at": _iso(base_dt, 0), "content": "启动子代理并发分析"},
        {"type": "PLANNER_RESPONSE", "model": "claude-opus-4-6-thinking", "step_index": 1, "created_at": _iso(base_dt, 20), "input_tokens": 8_000, "cache_read_tokens": 0, "output_tokens": 500},
        {"type": "PLANNER_RESPONSE", "model": "claude-opus-4-6-thinking", "step_index": 2, "created_at": _iso(base_dt, 60), "input_tokens": 32_000, "cache_read_tokens": 0, "output_tokens": 1_500},
    ])
    _write_jsonl(str(fp_child), [
        {"type": "PLANNER_RESPONSE", "model": "gemini-3-flash", "step_index": 1, "created_at": _iso(base_dt, 35), "input_tokens": 14_000, "cache_read_tokens": 0, "output_tokens": 1_000},
    ])

    live_snap = {"ctxUsed": 185_000, "ctxMax": 200_000, "ctxStepIndex": 4}
    with_sub = session_curve.build_session_curve(
        "conv_parent_003",
        child_ids=["conv_child_003"],
        include_subagents=True,
        live_snapshot=live_snap,
        now_ts=now_dt.timestamp(),
    )
    assert with_sub is not None
    assert with_sub["hasSubagents"] is True
    assert with_sub["subFresh"] == 15_000
    assert with_sub["totalFresh"] == with_sub["mainFresh"] + 15_000
    assert with_sub["ctxCurrent"] == 185_000
    assert with_sub["ctxMax"] == 200_000
    assert any(p.get("k") == "L" and p.get("ctx") == 185_000 for p in with_sub["points"])
    assert any(p.get("miss") for p in with_sub["points"])

    without_sub = session_curve.build_session_curve(
        "conv_parent_003",
        child_ids=["conv_child_003"],
        include_subagents=False,
        live_snapshot=live_snap,
        now_ts=now_dt.timestamp(),
    )
    assert without_sub is not None
    assert without_sub["subFresh"] == 0
    assert without_sub["totalFresh"] == without_sub["mainFresh"]


def test_collect_live_sessions_sorting_scopes_and_sparklines(tmp_path, monkeypatch):
    app_root = tmp_path / "antigravity"
    data_dir = tmp_path / "plugin_data"
    _reset_env(monkeypatch, str(app_root))

    now_dt = datetime.now(timezone.utc)
    base_a = now_dt - timedelta(minutes=10)
    base_b = now_dt - timedelta(minutes=25)
    base_old = now_dt - timedelta(days=2)

    fp_a = str(app_root / "brain" / "conv_run_a" / ".system_generated" / "logs" / "transcript.jsonl")
    _write_jsonl(fp_a, [
        {"type": "USER_INPUT", "source": "USER_EXPLICIT", "step_index": 0, "created_at": _iso(base_a, 0), "content": "低耗高燃速任务"},
        {"type": "PLANNER_RESPONSE", "model": "gemini-3-flash", "step_index": 1, "created_at": _iso(base_a, 540), "input_tokens": 10_000, "cache_read_tokens": 0, "output_tokens": 1_000},
        {"type": "PLANNER_RESPONSE", "model": "gemini-3-flash", "step_index": 2, "created_at": _iso(base_a, 555), "input_tokens": 25_000, "cache_read_tokens": 10_000, "output_tokens": 2_000},
        {"type": "PLANNER_RESPONSE", "model": "gemini-3-flash", "step_index": 3, "created_at": _iso(base_a, 570), "input_tokens": 12_000, "cache_read_tokens": 35_000, "output_tokens": 1_000},
    ], mtime=(base_a + timedelta(seconds=570)).timestamp())

    fp_b = str(app_root / "brain" / "conv_run_b" / ".system_generated" / "logs" / "transcript.jsonl")
    _write_jsonl(fp_b, [
        {"type": "USER_INPUT", "source": "USER_EXPLICIT", "step_index": 0, "created_at": _iso(base_b, 0), "content": "高成本大规模审计任务"},
        {"type": "PLANNER_RESPONSE", "model": "claude-opus-4-6-thinking", "step_index": 1, "created_at": _iso(base_b, 10), "input_tokens": 150_000, "cache_read_tokens": 0, "output_tokens": 10_000},
        {"type": "PLANNER_RESPONSE", "model": "claude-opus-4-6-thinking", "step_index": 2, "created_at": _iso(base_b, 310), "input_tokens": 140_000, "cache_read_tokens": 150_000, "output_tokens": 8_000},
    ], mtime=(base_b + timedelta(seconds=310)).timestamp())

    fp_old = str(app_root / "brain" / "conv_idle_old" / ".system_generated" / "logs" / "transcript.jsonl")
    _write_jsonl(fp_old, [
        {"type": "USER_INPUT", "source": "USER_EXPLICIT", "step_index": 0, "created_at": _iso(base_old, 0), "content": "历史归档对话"},
        {"type": "PLANNER_RESPONSE", "model": "gemini-3-pro", "step_index": 1, "created_at": _iso(base_old, 30), "input_tokens": 4_000, "cache_read_tokens": 0, "output_tokens": 200},
    ], mtime=(base_old + timedelta(seconds=30)).timestamp())

    fake_rt = {
        "connected": True,
        "runtimeMap": {
            "conv_run_a": {"runState": "running", "title": "高燃速任务 A", "workspace": "ws-alpha", "hasBgTask": True, "bgTasks": [{"summary": "npm test"}], "createdTs": base_a.timestamp(), "lastModifiedTs": now_dt.timestamp()},
            "conv_run_b": {"runState": "running", "title": "高消耗任务 B", "workspace": "ws-beta", "hasBgTask": False, "createdTs": base_b.timestamp(), "lastModifiedTs": (base_b + timedelta(seconds=310)).timestamp()},
        },
        "liveSnapshots": {
            "conv_run_a": {"ctxUsed": 180_000, "ctxMax": 200_000, "ctxStepIndex": 4, "tokenGroups": [{"name": "chat", "tokens": 120_000}]},
            "conv_run_b": {"ctxUsed": 290_000, "ctxMax": 512_000, "ctxStepIndex": 2},
        },
    }
    monkeypatch.setattr(live_sessions, "fetch_live_runtime_index", lambda **kwargs: fake_rt)

    res_fresh = live_sessions.collect_live_sessions(data_dir=str(data_dir), scope="running", sort_by="fresh", sort_dir="desc")
    assert res_fresh["connected"] is True
    assert res_fresh["counts"]["running"] == 2
    assert len(res_fresh["sessions"]) == 2
    assert res_fresh["sessions"][0]["id"] == "conv_run_b"
    assert res_fresh["selectedCurve"]["points"][0]["k"] == "B"
    sp_c = res_fresh["sessions"][0]["sparkCum"]
    sp_x = res_fresh["sessions"][0]["sparkCtx"]
    assert 2 <= len(sp_c) <= 24
    assert len(sp_x) == len(sp_c)
    assert sp_c[0] == 0 and sp_c[-1] == 100
    assert sp_x[0] == 0

    for sort_key, expected_first in [
        ("rate", "conv_run_a"),
        ("ctx", "conv_run_a"),
        ("surge", "conv_run_b"),
        ("usd", "conv_run_b"),
        ("calls", "conv_run_a"),
        ("recent", "conv_run_a"),
    ]:
        r = live_sessions.collect_live_sessions(data_dir=str(data_dir), scope="running", sort_by=sort_key, sort_dir="desc")
        assert r["sessions"][0]["id"] == expected_first, f"sort_by={sort_key}"

    r_asc = live_sessions.collect_live_sessions(data_dir=str(data_dir), scope="running", sort_by="fresh", sort_dir="asc")
    assert r_asc["sessions"][0]["id"] == "conv_run_a"

    r_all = live_sessions.collect_live_sessions(data_dir=str(data_dir), scope="all", sort_by="fresh", pin_running=True)
    assert len(r_all["sessions"]) == 3
    assert r_all["sessions"][-1]["id"] == "conv_idle_old"

    r_q = live_sessions.collect_live_sessions(data_dir=str(data_dir), scope="all", query="ws-beta")
    assert [s["id"] for s in r_q["sessions"]] == ["conv_run_b"]


def test_downsample_and_sparkline_preserve_landmarks():
    from heatmap.curve_analytics import downsample_curve_points, extract_sparkline

    pts = [
        {"s": 0, "t": 1000.0, "k": "B", "in": 0, "out": 0, "ctx": 0, "cf": 0},
    ]
    cf = 0
    for s in range(1, 260):
        cf += 2000
        pts.append({
            "s": s,
            "t": 1000.0 + s * 5,
            "k": "M",
            "in": 1800,
            "out": 200,
            "ctx": min(200_000, s * 1000),
            "cf": cf,
            "surge": s == 77,
            "ckpt": s == 140,
            "msw": s == 190,
        })
    pts.append({"s": 260, "t": 2500.0, "k": "L", "in": 500, "out": 0, "ctx": 150_000, "cf": cf + 500})

    sampled = downsample_curve_points(pts, max_points=60)
    assert len(sampled) <= 64
    steps_kept = {p["s"] for p in sampled}
    assert {0, 1, 77, 139, 140, 190, 260}.issubset(steps_kept)

    raw_stub = {
        "events": [
            {"t": 1000.0 + i * 5, "in": 1500, "out": 200, "ctx": 5000 + i * 2000}
            for i in range(40)
        ]
    }
    sp_c, sp_x = extract_sparkline(raw_stub, ctx_max=200_000, n_pts=24)
    assert len(sp_c) == 24 and len(sp_x) == 24
    assert sp_c[0] == 0 and sp_c[-1] == 100
