"""Synthetic unit tests for heatmap.updater (semver check, caching, safe zip extraction)."""

from __future__ import annotations

import json
import zipfile
from pathlib import Path

import pytest
from heatmap import updater


def test_semver_comparison() -> None:
    assert updater.is_newer_version("3.5.1", "3.5.0")
    assert updater.is_newer_version("v4.0.0", "3.9.9")
    assert updater.is_newer_version("3.5.0", "3.5.0-beta.1")
    assert not updater.is_newer_version("3.5.0", "3.5.0")
    assert not updater.is_newer_version("3.4.9", "3.5.0")


def test_check_update_caches_and_reads_notes(tmp_path: Path) -> None:
    plugin_dir = tmp_path / "plugin"
    data_dir = tmp_path / "data"
    plugin_dir.mkdir(parents=True)
    data_dir.mkdir(parents=True)
    (plugin_dir / "plugin.json").write_text(
        json.dumps(
            {
                "name": "token-heatmap",
                "version": "3.5.0",
                "repository": "https://github.com/LEFTX1/antigravity-token-heatmap",
            }
        ),
        encoding="utf-8",
    )

    calls: list[str] = []

    def fake_fetch(url: str, _timeout: float) -> str:
        calls.append(url)
        if "plugin.json" in url:
            return json.dumps({"name": "token-heatmap", "version": "3.6.0"})
        if "CHANGELOG.md" in url:
            return "## [3.6.0] - 2026-12-05\n- New aurora update dialog\n"
        raise FileNotFoundError(url)

    r1 = updater.check_plugin_update(
        str(data_dir), plugin_root=str(plugin_dir), fetch_text=fake_fetch
    )
    assert r1["ok"] is True
    assert r1["has_update"] is True
    assert r1["latest_version"] == "3.6.0"
    assert "New aurora update dialog" in r1["release_notes"]
    assert len(calls) == 2

    r2 = updater.check_plugin_update(
        str(data_dir), plugin_root=str(plugin_dir), fetch_text=fake_fetch
    )
    assert r2["from_cache"] is True
    assert len(calls) == 2


def test_apply_zip_update_preserves_data_and_node_modules(tmp_path: Path) -> None:
    plugin_dir = tmp_path / "plugin"
    data_dir = plugin_dir / "data"
    nm_dir = plugin_dir / "frontend" / "node_modules" / "esbuild"
    for d in (data_dir, nm_dir, plugin_dir / "scripts", plugin_dir / "ui"):
        d.mkdir(parents=True, exist_ok=True)
    (plugin_dir / "plugin.json").write_text('{"name":"token-heatmap","version":"3.5.0"}', encoding="utf-8")
    (data_dir / "prefs.json").write_text(
        '{"themeMode":"light","collapsedSections":["kpi-bar","sec-pulse"],"pinnedBadges":["pk_day_fresh"]}',
        encoding="utf-8",
    )
    (nm_dir / "marker.txt").write_text("keep-me", encoding="utf-8")

    def fake_download(_url: str, dest_zip: str, _timeout: float) -> None:
        with zipfile.ZipFile(dest_zip, "w") as zf:
            zf.writestr("hm-main/plugin.json", '{"name":"token-heatmap","version":"3.6.0"}')
            zf.writestr("hm-main/CHANGELOG.md", "## [3.6.0]\n- Built cleanly\n")
            zf.writestr("hm-main/scripts/mcp_server.py", "# v3.6.0\n")
            zf.writestr("hm-main/ui/app.html", "<html>v3.6.0</html>")

    res = updater.apply_plugin_update(
        str(data_dir),
        plugin_root=str(plugin_dir),
        download_file=fake_download,
        refresh_fn=lambda name, _d: name == updater.MCP_SERVER_NAME,
    )
    assert res["ok"] is True
    assert res["auto_reloaded"] is True
    assert res["updated_version"] == "3.6.0"
    assert (data_dir / "prefs.json").read_text(encoding="utf-8") == (
        '{"themeMode":"light","collapsedSections":["kpi-bar","sec-pulse"],"pinnedBadges":["pk_day_fresh"]}'
    )
    assert (nm_dir / "marker.txt").read_text(encoding="utf-8") == "keep-me"

    after = updater.check_plugin_update(str(data_dir), plugin_root=str(plugin_dir))
    assert after["restart_required"] is True

    # Simulated restarted MCP process (different PID) clears restart_required
    cache_path = data_dir / updater.UPDATE_CACHE_FILENAME
    cached = json.loads(cache_path.read_text(encoding="utf-8"))
    cached["applied_by_pid"] = cached.get("applied_by_pid", 0) + 99999
    cache_path.write_text(json.dumps(cached), encoding="utf-8")

    restarted = updater.check_plugin_update(str(data_dir), plugin_root=str(plugin_dir))
    assert restarted["restart_required"] is False

    # Older server boot version vs newer manifest on disk flags restart_required
    stale = updater.check_plugin_update(str(data_dir), plugin_root=str(plugin_dir), boot_version="3.5.0")
    assert stale["restart_required"] is True
    assert stale["current_version"] == "3.5.0"
    assert stale["pending_restart_version"] == "3.6.0"

    bad_zip = tmp_path / "bad.zip"
    with zipfile.ZipFile(bad_zip, "w") as zf:
        zf.writestr("../escape.txt", "bad")
    with pytest.raises(ValueError):
        updater._safe_extract_zip(str(bad_zip), str(tmp_path / "ext"))


def test_extract_changelog_preserves_full_bullets_and_force_refreshes(tmp_path: Path) -> None:
    long_changelog = "\n".join(
        [
            "## [3.5.0] - 2026-12-01",
            "",
            "### Added",
            "- **实时会话生命曲线驾驶舱 (Live Cockpit) **:",
            "  - 新增 `scripts/heatmap/{live_state,session_curve,curve_analytics,live_sessions}.py` 与前端 `live_cockpit.js`。",
            "- **第二条较长特性**：" + ("详情内容" * 70),
            "- **第三条完整特性**：`apply_plugin_update` 自动触发热重载。",
        ]
    )
    notes = updater.extract_changelog_section(long_changelog, "3.5.0")
    assert "### Added" in notes
    assert "第三条完整特性" in notes
    assert notes.endswith("热重载。")

    plugin_dir = tmp_path / "plugin_force"
    data_dir = tmp_path / "data_force"
    plugin_dir.mkdir(parents=True)
    data_dir.mkdir(parents=True)
    (plugin_dir / "plugin.json").write_text(
        json.dumps({"name": "token-heatmap", "version": "3.5.0"}),
        encoding="utf-8",
    )
    # Seed legacy cache lacking changelog_v=2 with truncated notes
    (data_dir / updater.UPDATE_CACHE_FILENAME).write_text(
        json.dumps(
            {
                "ok": True,
                "current_version": "3.5.0",
                "latest_version": "3.5.0",
                "has_update": False,
                "checked_at_ms": 9_999_999_999_999,
                "release_notes": "### Added\n- truncated...",
            }
        ),
        encoding="utf-8",
    )

    def fake_fetch(url: str, _timeout: float) -> str:
        if "plugin.json" in url:
            return json.dumps({"name": "token-heatmap", "version": "3.5.0"})
        if "CHANGELOG.md" in url:
            return long_changelog
        raise FileNotFoundError(url)

    refreshed = updater.check_plugin_update(
        str(data_dir), force=True, plugin_root=str(plugin_dir), fetch_text=fake_fetch
    )
    assert refreshed["changelog_v"] == 2
    assert "第三条完整特性" in refreshed["release_notes"]
