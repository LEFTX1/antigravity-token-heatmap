"""Integration tests using isolated synthetic fixtures for aggregation, rollups, and prefs."""

from __future__ import annotations

import json
import sqlite3
from pathlib import Path

from heatmap import aggregator, constants, storage


def _write_transcript(path: Path, lines: list[dict]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text("\n".join(json.dumps(row, ensure_ascii=False) for row in lines), encoding="utf-8")


def test_collect_heatmap_data_rollup_and_schema(tmp_path: Path, monkeypatch) -> None:
    app_root = tmp_path / "antigravity"
    data_dir = tmp_path / "plugin_data"
    data_dir.mkdir(parents=True, exist_ok=True)

    parent_id = "11111111-1111-1111-1111-111111111111"
    child_id = "22222222-2222-2222-2222-222222222222"

    _write_transcript(
        app_root / "brain" / parent_id / ".system_generated" / "logs" / "transcript.jsonl",
        [
            {
                "source": "USER_EXPLICIT",
                "content": "继续优化这个项目模块",
                "created_at": "2026-11-28T09:00:00+08:00",
            },
            {
                "source": "MODEL",
                "model": "gemini-3.1-pro-high",
                "created_at": "2026-11-28T09:03:00+08:00",
                "input_tokens": 2000,
                "cache_read_tokens": 18000,
                "output_tokens": 900,
                "thinking": "Analyzing architecture carefully...",
                "tool_calls": [{"name": "write_to_file", "args": {"TargetFile": "demo/app.py"}}],
            },
            {
                "source": "MODEL",
                "type": "PLANNER_RESPONSE",
                "model": "gemini-4-hydrogen-high",
                "created_at": "2026-11-28T09:04:00+08:00",
                "content": "**完美搞定**！直接验证核心重构已完成。",
            },
        ],
    )
    _write_transcript(
        app_root / "brain" / child_id / ".system_generated" / "logs" / "transcript.jsonl",
        [
            {
                "source": "USER_EXPLICIT",
                "content": "检查单测覆盖情况",
                "created_at": "2026-11-28T09:05:00+08:00",
            },
            {
                "source": "MODEL",
                "model": "gemini-3-flash",
                "created_at": "2026-11-28T09:06:00+08:00",
                "input_tokens": 500,
                "cache_read_tokens": 2500,
                "output_tokens": 400,
                "tool_calls": [{"name": "run_command", "args": {"CommandLine": "pytest"}}],
            },
        ],
    )

    app_root.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(str(app_root / "conversation_summaries.db"))
    conn.execute(
        "CREATE TABLE conversation_summaries ("
        "conversation_id TEXT, title TEXT, parent_conversation_id TEXT, "
        "workspace_uris TEXT, nesting_depth INTEGER)"
    )
    conn.execute(
        "INSERT INTO conversation_summaries VALUES (?, ?, ?, ?, ?)",
        (parent_id, "🟢 核心重构会话", "", '["file:///D:/work/demo-repo"]', 0),
    )
    conn.execute(
        "INSERT INTO conversation_summaries VALUES (?, ?, ?, ?, ?)",
        (child_id, "测试子代理", parent_id, '["file:///D:/work/demo-repo"]', 1),
    )
    conn.commit()
    conn.close()

    monkeypatch.setattr(constants, "APP_DATA_ROOTS", [str(app_root)])
    storage._MEM_CACHE.clear()
    try:
        storage.save_ui_prefs(
            str(data_dir),
            granularity=65,
            theme_mode="dark",
            custom_phrases=["重构*"],
            custom_ai_phrases=["完美*"],
        )

        payload = aggregator.collect_heatmap_data(data_dir=str(data_dir), window_days=0)

        assert payload["summary"]["mainConvs"] == 1
        assert payload["summary"]["subConvs"] == 1
        assert payload["summary"]["totalCalls"] == 2
        assert payload["summary"]["totalFresh"] == (2000 + 900 + 500 + 400)
        assert "topRuns" not in payload["autonomy"]
        assert "topExact" not in payload["promptPhrases"]
        assert payload["prefs"]["customPhrases"] == ["重构*"]
        assert payload["prefs"]["customAiPhrases"] == ["完美*"]
        assert any(r["isCustom"] and r["pattern"] == "重构*" for r in payload["promptPhrases"]["rules"])
        assert payload["aiPhrases"]["totalReplies"] == 1
        assert payload["aiPhrases"]["boldPct"] == 100.0
        assert any(
            r["isCustom"] and r["pattern"] == "完美*" and r["replyCount"] == 1
            for r in payload["aiPhrases"]["rules"]
        )

        top_conv = payload["topConvs"][0]
        assert top_conv["id"] == parent_id
        assert top_conv["subConvsCount"] == 1
        assert top_conv["subFresh"] == 900
        assert top_conv["fresh"] == 3800

        win7 = aggregator.collect_heatmap_data(data_dir=str(data_dir), window_days=7)
        assert win7["windowDays"] == 7

        detail = aggregator.get_single_session_detail(data_dir=str(data_dir), conv_id=parent_id)
        assert detail is not None and detail["id"] == parent_id
        assert aggregator.get_single_session_detail(data_dir=str(data_dir), conv_id="../bad") is None

        achs = payload["achievements"]
        assert len(achs) == 63
        assert len({a["id"] for a in achs}) == 63
        assert {a["category"] for a in achs} == {"output", "throughput", "rhythm", "tools", "agents", "milestones", "craft"}
        for a in achs:
            assert len(a["tiers"]) == 10
            assert a["tiers"] == sorted(a["tiers"]) and len(set(a["tiers"])) == 10
            assert a["kind"] in ("grind", "peak", "craft")
            assert a["lore"]
        by_id = {a["id"]: a for a in achs}
        assert by_id["pk_day_fresh"]["proof"]["date"] == "2026-11-28"
        assert by_id["fun_24h_clock"]["cur"] == 1
        assert by_id["fun_polyglot"]["cur"] >= 1

        # Independent module collapse state & pinned showcase medals persist across cache eviction & reloads
        saved = storage.save_ui_prefs(
            str(data_dir),
            collapsed_sections=["kpi-bar", "sec-pulse", "invalid/path", "kpi-bar", "sec-medals"],
            pinned_badges=["pk_day_fresh", "bad id!", "fun_24h_clock", "fun_polyglot", "out_total"],
        )
        assert saved["collapsedSections"] == ["kpi-bar", "sec-pulse", "sec-medals"]
        assert saved["pinnedBadges"] == ["pk_day_fresh", "fun_24h_clock", "fun_polyglot"]
        assert saved["customPhrases"] == ["重构*"]

        # Unrelated save must preserve collapsedSections and pinnedBadges
        storage.save_ui_prefs(str(data_dir), granularity=72)
        storage._MEM_CACHE.clear()
        reloaded = aggregator.collect_heatmap_data(data_dir=str(data_dir), window_days=0)
        assert reloaded["prefs"]["granularity"] == 72
        assert reloaded["prefs"]["collapsedSections"] == ["kpi-bar", "sec-pulse", "sec-medals"]
        assert reloaded["prefs"]["pinnedBadges"] == ["pk_day_fresh", "fun_24h_clock", "fun_polyglot"]
    finally:
        storage._MEM_CACHE.clear()
