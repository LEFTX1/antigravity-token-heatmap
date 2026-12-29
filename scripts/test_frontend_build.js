'use strict';

const assert = require('assert');
const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..');
const BUILD_SCRIPT = path.join(ROOT, 'ui', 'frontend', 'scripts', 'build.mjs');
const UI_HTML = path.join(ROOT, 'ui', 'app.html');
const ACH_RS = path.join(ROOT, 'rust', 'src', 'achievements.rs');

// 1. Run esbuild bundle and verify single-file HTML integrity
execFileSync(process.execPath, [BUILD_SCRIPT], { cwd: ROOT, stdio: 'pipe' });
assert(fs.existsSync(UI_HTML), 'ui/app.html must exist after build');

const html = fs.readFileSync(UI_HTML, 'utf8');
const bytes = Buffer.byteLength(html, 'utf8');
assert(bytes > 30_000 && bytes < 1_500_000, `Unexpected ui/app.html size: ${bytes} bytes (target < 1.5MB)`);
assert(html.includes('<!doctype html>') || html.includes('<!DOCTYPE html>'), 'Missing doctype');
assert(html.includes('Content-Security-Policy'), 'Missing CSP meta tag');
assert(html.includes('<style>') && html.includes('</style>'), 'Missing inline style block');
assert(html.includes('<script>') && html.includes('</script>'), 'Missing inline script block');

// 2. Ensure forbidden privacy-leaking identifiers are absent
for (const forbidden of ['topRuns', 'topExact']) {
  assert(!html.includes(forbidden), `Forbidden identifier found in ui/app.html: ${forbidden}`);
}

// 2b. Verify no dead nav/scroll-spy IDs or undefined fmtUpdErr calls remain
const mainSrc = fs.readFileSync(path.join(ROOT, 'ui', 'frontend', 'src', 'main.js'), 'utf8');
const modalSrc = fs.readFileSync(path.join(ROOT, 'ui', 'frontend', 'src', 'components', 'session_modal.js'), 'utf8');
const obsSrc = fs.readFileSync(path.join(ROOT, 'ui', 'frontend', 'src', 'visual', 'observatory.js'), 'utf8');
assert(mainSrc.includes('function fmtUpdErr('), 'main.js must define fmtUpdErr');
assert(!mainSrc.includes("'save_ui_prefs_ext'") && !mainSrc.includes('"save_ui_prefs_ext"'), 'main.js must call save_ui_prefs (not nonexistent save_ui_prefs_ext)');
assert(!mainSrc.includes("'sec-rhythm'"), 'main.js must not reference dead sec-rhythm');
assert(!modalSrc.includes("'sec-rhythm'") && !modalSrc.includes("'sec-live'"), 'session_modal.js must not link to dead sections');
assert(!obsSrc.includes('#sec-live'), 'observatory.js must not scroll to missing #sec-live');
assert(fs.readFileSync(path.join(ROOT, 'ui', 'frontend', 'src', 'components', 'kpi_pulse.js'), 'utf8').includes('data-kpi-drill'), 'KPI drill-downs missing');
const iconsSrc = fs.readFileSync(path.join(ROOT, 'ui', 'frontend', 'src', 'visual', 'icons.js'), 'utf8');
assert(iconsSrc.includes("id.includes('helium')") && iconsSrc.includes("id.includes('carbon')"), 'icons.js must define brand specs for helium and carbon');

// 3. Ensure all 63 Rust achievement IDs are covered in frontend medals / bundle
const achSrc = fs.readFileSync(ACH_RS, 'utf8');
const idMatches = [...achSrc.matchAll(/\(\s*"([a-z0-9_]+)"\s*,\s*"(?:output|throughput|rhythm|tools|agents|milestones|craft)"/g)];
const badgeIds = [...new Set(idMatches.map((m) => m[1]))];
assert.strictEqual(badgeIds.length, 63, `Expected 63 badge IDs in src/achievements.rs, got ${badgeIds.length}`);

const medalsJsPath = path.join(ROOT, 'ui', 'frontend', 'src', 'visual', 'medal_art.js');
const medalsSrc = fs.readFileSync(medalsJsPath, 'utf8');
for (const bid of badgeIds) {
  assert(
    medalsSrc.includes(bid) || html.includes(bid),
    `Missing badge icon/art coverage for ${bid}`
  );
}

// 4. Smoke-test markdown changelog renderer in isolated VM if present
const updJsPath = path.join(ROOT, 'ui', 'frontend', 'src', 'components', 'update_modal.js');
if (fs.existsSync(updJsPath)) {
  const updSrc = fs.readFileSync(updJsPath, 'utf8');
  const fnMatch = updSrc.match(/function\s+renderChangelogMarkdown\s*\([\s\S]*?\n\}/);
  if (fnMatch) {
    const ctx = {
      esc: (s) =>
        String(s ?? '')
          .replace(/&/g, '&amp;')
          .replace(/</g, '&lt;')
          .replace(/>/g, '&gt;')
          .replace(/"/g, '&quot;'),
    };
    vm.createContext(ctx);
    vm.runInContext(fnMatch[0], ctx);
    const rendered = ctx.renderChangelogMarkdown('### Added\n- **Bold** `code` <script>x</script>');
    assert(rendered.includes('Bold') && rendered.includes('<code>code</code>'), 'Markdown renderer output mismatch');
    assert(!rendered.includes('<script>'), 'Markdown renderer failed to escape script tag');
  }
}

console.log(`FRONTEND_BUILD_TESTS_OK bytes=${bytes} badges=${badgeIds.length}`);
