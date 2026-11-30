# Changelog

All notable changes to `antigravity-token-heatmap` are documented in this file.

## [3.4.1] - 2026-11-30

### Added
- **Shareable Poster Install Command Banner**: Added a high-contrast monospace install bar (`agy plugin install https://github.com/LEFTX1/antigravity-token-heatmap` + prompt hint) across both `9:16` Portrait and `16:9` Landscape collector posters (`dark`, `light`, `gold`), allowing recipients to pass shared poster images directly to Antigravity for instant plugin installation.
- **Automated CI Workflow**: Enabled [`.github/workflows/ci.yml`](.github/workflows/ci.yml) running `py_compile`, frontend build verification, `ui/app.html` freshness diff check, and `pytest`.

## [3.4.0] - 2026-11-29

### Added
- **Gemini Reply Frequent Words & Style DNA (`aiPhrases`, `v9` cache)**:
  - Parses `PLANNER_RESPONSE` replies in local transcripts, strips fenced code blocks, inline code, URLs, and file paths via `clean_ai_reply_text()`, and tracks 16 curated bilingual AI expression rules (`直接 / 自动*`, `验证 / 检查 / 确认*`, `正在 / 让我 / 先看*`, `核心 / 关键 / 本质*`, `已完成 / 已修复*`, `抱歉 / 不好意思*`, etc.).
  - Computes Gemini formatting DNA metrics: total replies, average character length, bold (`**`), Markdown table, fenced code block, and apology percentages.
  - Supports custom AI reply `*` wildcard rules persisted via `prefs.json` (`customAiPhrases`) with memoized on-demand streaming scans.
  - Added right-column switcher (`我的指令` / `Gemini 回复`) in `#sec-autonomy` with Style DNA chips, violet-sky bars, and Markdown report integration.

## [3.3.0] - 2026-11-29

### Changed
- **Backend Modularization**: Split monolithic `scripts/heatmap_stats.py` into focused package modules under `scripts/heatmap/` (`constants`, `storage`, `metadata`, `parser`, `achievements`, `aggregator`, `__init__`, `__main__`).
- **Frontend Modularization & CSS Extraction**:
  - Extracted inline CSS out of build scripting into structured `frontend/styles/{tokens,layout,modules,modals}.css`, merged duplicate rules, and purged unused legacy classes.
  - Replaced `frontend/build_heatmap.mjs` with slim `frontend/scripts/build.mjs` enforcing zero CSS transform warnings.
  - Organized `frontend/src/` into `bridge/`, `utils/`, `visual/`, `components/`, and `main.js`.
- **Streamlined Autonomy & Wildcard UX (`#sec-autonomy`)**:
  - Unified `#sec-autonomy` into a direct side-by-side layout (left: pure-active single-prompt runtime metrics, 4-bucket distribution, `<30` vs `>=100` char prompt efficiency, diagnostic takeaway; right: custom `*` rules + bilingual built-in wildcard frequency list with inline add/delete controls).
  - Updated `stories_modal.js`, `poster_renderer.js`, and Markdown export to highlight the top wildcard command rule.
- **Repository Governance & CI**: Added `.editorconfig`, `.gitattributes`, `pyproject.toml`, `AGENTS.md`, `CONTRIBUTING.md`, GitHub Actions CI template (`docs/ci.example.yml`), and synthetic-fixture `pytest` suite (`tests/`).

### Removed
- Removed repetitive `最长纯活跃无人值守攻坚 Top 5` (`topRuns`) list and noisy `高频纯短句口头禅` (`topExact`) phrase pills from both backend (`v8` cache) and UI.
- Removed dead JS/CSS code (`fmtCompact`, unused CSS selectors) and `docs/preview-phrases.png`.

## [3.2.0] - 2026-11-27

### Added
- Bilingual wildcard prompt frequency tracker with user-defined `*` rules persisted in `prefs.json`.
- Subagent token rollup into parent conversations/projects and calibrated multi-signal session archetypes.
- Global `全周期 / 30天 / 7天` time-window filter preserving lifetime streaks, badges, and 7-day momentum deltas.

## [3.1.0] - 2026-11-26

### Added
- Sticky cockpit nav with passive scroll-spy, `Ctrl+K` Command Palette with lazy full-history inspection (`get_session_detail`), and 1-click Markdown report export.
- Factual context depth audit, API cache savings benchmark, error decomposition, and 7D rolling momentum comparison.

## [3.0.0] - 2026-11-25

### Added
- 54×10-tier collector medal hall, 6-slide Stories recap, 3-theme (Aurora/Ivory/Obsidian Gold) PNG poster studio with clipboard copy, and initial Antigravity MCP App server.
