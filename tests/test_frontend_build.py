"""Build integrity checks ensuring frontend CSS/JS bundle cleanly with zero dead markers."""

from __future__ import annotations

import shutil
import subprocess
from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parents[1]
FRONTEND_DIR = ROOT / "frontend"
UI_HTML = ROOT / "ui" / "app.html"
sys.path.insert(0, str(ROOT / "scripts"))
from heatmap.achievements import build_achievements  # noqa: E402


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

    # Every backend achievement ID must have dedicated vector artwork in the bundle
    sample = build_achievements(
        {"totalOutput": 0, "totalFresh": 0, "totalCalls": 0, "totalCache": 0, "mainConvs": 0, "subConvs": 0, "longestStreak": 0, "activeDays": 0, "thinkingChars": 0, "thinkingCalls": 0},
        None,
        {"total": 0, "commands": 0, "reads": 0, "webSearches": 0, "browserOps": 0},
        [0] * 24,
        {},
    )
    assert len(sample) == 63
    for b in sample:
        assert b["id"] in html, f"Missing artwork/reference for medal id: {b['id']}"

    for forbidden in ("topRuns", "topExact", "data-auto-tab", "autonomyTab", "exact-cloud", '<pre class="upd-notes">', "split(``)", "join(``)"):
        assert forbidden not in html, f"Forbidden legacy marker leaked into bundle: {forbidden}"
    assert "upd-md-list" in html
    assert "upd-md-h" in html

    # Smoke-test BOTH source module AND the actual bundled script in ui/app.html
    smoke_js = (
        "import fs from 'node:fs';"
        "import vm from 'node:vm';"
        "import { renderReleaseNotesHtml } from './src/components/update_modal.js';"
        "const esc = (s) => String(s ?? '').replace(/[&<>\"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','\"':'&quot;',\"'\":'&#39;'}[c]));"
        "const md = '### Added\\n- **Live Cockpit **:\\n  - 新增 `scripts/heatmap/{live_state,session_curve,curve_analytics,live_sessions}.py` 与 <script>alert(1)</script> [ci](.github/workflows/ci.yml)';"
        "const out = renderReleaseNotesHtml(md, { escapeHtml: esc, repoUrl: 'https://github.com/LEFTX1/antigravity-token-heatmap' });"
        "if (!out.includes('is-added') || !out.includes('<strong>Live Cockpit</strong>') || !out.includes('<ul class=\"upd-md-list\">') || !out.includes('<code>scripts/<wbr>') || out.includes('<script>') || !out.includes('data-upd-link=\"https://github.com/LEFTX1/antigravity-token-heatmap/blob/main/.github/workflows/ci.yml\"')) { throw new Error('Bad markdown HTML: ' + out); }"
        "const builtHtml = fs.readFileSync('../ui/app.html', 'utf8');"
        "const m = builtHtml.match(/<script>([\\s\\S]*)<\\/script>/);"
        "if (!m) throw new Error('Missing <script> in ui/app.html');"
        "let modalHtml = '';"
        "const elStub = () => ({ addEventListener(){}, removeEventListener(){}, querySelectorAll: () => [], classList: { toggle(){}, add(){}, remove(){}, contains: () => false }, style: {}, set innerHTML(v) { modalHtml = String(v); }, get innerHTML() { return modalHtml; }, getBoundingClientRect: () => ({ height: 100 }), focus(){} });"
        "const modalNode = elStub();"
        "const appNode = { innerHTML: '', addEventListener(){}, querySelectorAll: () => [] };"
        "const docStub = { documentElement: { setAttribute(){}, style: {}, getBoundingClientRect: () => ({ height: 100 }) }, body: {}, hidden: false, getElementById: (id) => id === 'modal-root' ? modalNode : (id === 'app' ? appNode : null), querySelectorAll: () => [], querySelector: () => null, createElement: () => elStub(), addEventListener(){} };"
        "const sandbox = { window: null, document: docStub, navigator: { platform: 'Win32' }, localStorage: { getItem: () => null, setItem(){} }, requestAnimationFrame: () => 0, setTimeout: () => 0, clearTimeout(){}, setInterval: () => 0, clearInterval(){}, ResizeObserver: class { observe(){} disconnect(){} }, matchMedia: () => ({ matches: false, addEventListener(){} }), URL, Blob, console, Promise, Error, RegExp, Date, Math, JSON, Number, String, Array, Object, Map, Set };"
        "sandbox.window = sandbox; sandbox.parent = { postMessage(){} };"
        "const postMsgHooks = []; sandbox.window.addEventListener = (ev, fn) => { if (ev === 'message') postMsgHooks.push(fn); };"
        "let bootCtx = vm.createContext(sandbox);"
        "const fnMatch = m[1].match(/function ([A-Za-z0-9_$]+)\\([A-Za-z0-9_$]+,\\{appVersion:/);"
        "if (!fnMatch) throw new Error('Missing compiled renderUpdateModal in ui/app.html');"
        "const hooked = m[1].replace(/\\}\\)\\(\\);?\\s*$/, `;globalThis.__RENDER_UPD__=${fnMatch[1]};})();`);"
        "if (hooked === m[1]) throw new Error('Failed to hook compiled IIFE');"
        "vm.runInContext(hooked, bootCtx);"
        "const initPayload = { ok: true, current_version: '3.5.0', latest_version: '3.5.0', has_update: false, release_notes: md, commands: { windows: 'irm x | iex' } };"
        "const bundledModalHtml = bootCtx.__RENDER_UPD__({ updateModalOpen: true, updateInfo: initPayload }, { appVersion: '3.5.0', defaultRepoUrl: 'https://github.com/LEFTX1/antigravity-token-heatmap', escapeHtml: esc });"
        "if (!bundledModalHtml.includes('<div class=\"upd-notes\">') || !bundledModalHtml.includes('is-added') || !bundledModalHtml.includes('<strong>Live Cockpit</strong>') || !bundledModalHtml.includes('<ul class=\"upd-md-list\">') || !bundledModalHtml.includes('<code>scripts/<wbr>') || bundledModalHtml.includes('<p class=\"upd-md-p\">#</p>')) { throw new Error('Bundled script rendered broken changelog: ' + bundledModalHtml); }"
    )
    md_proc = subprocess.run(
        [node_bin, "--input-type=module", "-e", smoke_js],
        cwd=str(FRONTEND_DIR),
        capture_output=True,
        text=True,
        encoding="utf-8",
        check=False,
    )
    assert md_proc.returncode == 0, f"markdown renderer smoke failed: {md_proc.stderr or md_proc.stdout}"
