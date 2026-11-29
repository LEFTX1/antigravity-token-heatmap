"""Unit tests for transcript parsing, pure-active autonomy runtime, and wildcard matching."""

from __future__ import annotations

import json
from pathlib import Path

from heatmap.constants import CACHE_VERSION
from heatmap.metadata import clean_user_prompt_body, compile_user_wildcard
from heatmap.parser import parse_transcript


def test_clean_user_prompt_body_strips_xml_wrappers() -> None:
    raw = (
        "<ADDITIONAL_METADATA>ignored</ADDITIONAL_METADATA>\n"
        "<USER_REQUEST>  继续优化一下前端模块  </USER_REQUEST>"
    )
    assert clean_user_prompt_body(raw) == "继续优化一下前端模块"


def test_compile_user_wildcard_supports_star_and_escapes_regex() -> None:
    prefix_rx = compile_user_wildcard("重来*")
    mid_rx = compile_user_wildcard("重来*测试")
    suffix_rx = compile_user_wildcard("*重构")
    contains_rx = compile_user_wildcard("fix.py")
    assert prefix_rx is not None and prefix_rx.search("重来一遍吧")
    assert prefix_rx.search("请重来一次")
    assert mid_rx is not None and mid_rx.search("重来一遍测试")
    assert mid_rx.search("重来") is None
    assert suffix_rx is not None and suffix_rx.search("请帮我做一次彻底重构")
    assert contains_rx is not None and contains_rx.search("please review fix.py now")
    assert contains_rx.search("fixXpy") is None


def test_parse_transcript_excludes_sleep_gaps_and_legacy_top_runs(tmp_path: Path) -> None:
    log_path = tmp_path / "transcript.jsonl"
    rows = [
        {
            "source": "USER_EXPLICIT",
            "content": "继续完成核心模块重构并验证",
            "created_at": "2026-11-28T10:00:00+08:00",
        },
        {
            "source": "MODEL",
            "model": "claude-sonnet-4-6",
            "created_at": "2026-11-28T10:02:00+08:00",
            "input_tokens": 1200,
            "cache_read_tokens": 8000,
            "output_tokens": 450,
            "tool_calls": [
                {"name": "view_file", "args": {"AbsolutePath": "src/main.py"}},
                {"name": "replace_file_content", "args": {"TargetFile": "src/main.py"}},
            ],
        },
        {
            # 12-minute gap exceeds ACTIVE_STEP_MAX_SEC (360s) and must not inflate pure-active time.
            "source": "MODEL",
            "model": "claude-sonnet-4-6",
            "created_at": "2026-11-28T10:14:00+08:00",
            "input_tokens": 600,
            "cache_read_tokens": 9000,
            "output_tokens": 300,
            "tool_calls": [
                {"name": "run_command", "args": {"CommandLine": "pytest -v"}},
            ],
        },
    ]
    log_path.write_text("\n".join(json.dumps(r, ensure_ascii=False) for r in rows), encoding="utf-8")

    parsed = parse_transcript(str(log_path))
    assert parsed is not None
    assert parsed["v8"] == CACHE_VERSION
    assert "top_runs" not in parsed
    assert parsed["run_durations"] == [2.0]
    assert parsed["max_parallel_tools"] == 2
    assert parsed["multi_tool_steps"] == 1
    assert parsed["prompt_events"] == [["继续完成核心模块重构并验证", 2.0, 3]]
    assert len(parsed["unique_files"]) == 1 and len(parsed["unique_files"][0]) == 12
    assert parsed["file_rw"]["src/main.py"][:2] == [1, 1]
