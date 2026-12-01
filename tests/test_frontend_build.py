"""Build integrity checks ensuring frontend CSS/JS bundle cleanly with zero dead markers."""

from __future__ import annotations

import shutil
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
FRONTEND_DIR = ROOT / "frontend"
UI_HTML = ROOT / "ui" / "app.html"


def test_frontend_bundle_builds_and_stays_clean() -> None:
    node_bin = shutil.which("node")
    assert node_bin is not None, "Node.js is required to run frontend/scripts/build.mjs"

    proc = subprocess.run(
        [node_bin, str(FRONTEND_DIR / "scripts" / "build.mjs")],
        cwd=str(FRONTEND_DIR),
        capture_output=True,
        text=True,
        encoding="utf-8",
        check=False,
    )
    assert proc.returncode == 0, f"build failed: {proc.stderr or proc.stdout}"
    assert UI_HTML.is_file()

    html = UI_HTML.read_text(encoding="utf-8")
    size = len(html.encode("utf-8"))
    assert 100_000 < size < 400_000, f"Unexpected bundle size: {size}"
    assert "<!doctype html>" in html.lower()
    assert '<div id="app"></div>' in html
    assert "agy plugin install" in html
    assert "btn-update" in html
    assert "new-badge" in html
    assert "check_plugin_update" in html
    assert "apply_plugin_update" in html

    for forbidden in ("topRuns", "topExact", "data-auto-tab", "autonomyTab", "exact-cloud"):
        assert forbidden not in html, f"Forbidden legacy marker leaked into bundle: {forbidden}"
