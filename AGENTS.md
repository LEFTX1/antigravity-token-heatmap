# Repository Engineering Contract (`AGENTS.md`)

This file defines mandatory structural, style, and verification standards for every future change to `antigravity-token-heatmap`.

## 1. Directory Architecture

```text
├── scripts/
│   ├── mcp_server.py            # FastMCP server exposing MCP App + tool RPCs only
│   └── heatmap/                 # Modular analytics package (no monolithic scripts)
│       ├── __init__.py          # Public API re-exports
│       ├── __main__.py          # CLI entry (`python -m heatmap --brief`)
│       ├── constants.py         # Static configuration, pricing tiers, badge & wildcard specs
│       ├── storage.py           # Local cache I/O (`transcript_cache_v8.json`) & UI prefs
│       ├── metadata.py          # Workspace, project, archetype, and SQLite metadata loaders
│       ├── parser.py            # Transcript JSONL parser & pure-active autonomy metrics
│       ├── achievements.py      # 54-badge 10-tier evaluation logic
│       ├── aggregator.py        # Multi-window rollup, subagent merge, session detail RPC
│       └── updater.py           # GitHub version check cache & safe zip/git self-updater
├── frontend/
│   ├── scripts/build.mjs        # esbuild JS bundle + CSS minifier (~50 lines, zero inline styles)
│   ├── styles/                  # Extracted stylesheets loaded in strict cascade order:
│   │   ├── tokens.css           # Design tokens, custom properties, resets, keyframes
│   │   ├── layout.css           # Shell, sticky cockpit nav, cards, buttons, tooltips
│   │   ├── modules.css          # Dashboard sections (KPI, heatmap, medals, radar, autonomy)
│   │   └── modals.css           # Badge, poster, stories, session, update & Ctrl+K modals
│   └── src/
│       ├── main.js              # Entry point, central state store, lifecycle & event binding
│       ├── bridge/mcp_bridge.js # Sandbox-safe JSON-RPC bridge over postMessage
│       ├── utils/               # Pure helpers (`format.js`, `color_scale.js`, `tooltip.js`)
│       ├── visual/              # Vector/Canvas visuals (`icons`, `illustrations`, `charts`, `medal_art`, `poster_renderer`)
│       └── components/          # UI renderers (`kpi_pulse`, `heatmap_grid`, `insights`, `engineering`, `session_modal`, `stories_modal`, `update_modal`)
├── ui/app.html                  # Prebuilt single-file MCP App bundle (< 400 KB)
└── tests/                       # Synthetic-fixture pytest suite (never depends on real ~/.gemini)
```

## 2. Hard Rules for Future Changes

- **Python (`scripts/heatmap/`)**:
  - Keep modules single-responsibility and under ~450 lines per file (split cleanly if growing).
  - Never reintroduce hardcoded user paths, deprecated fields (`topRuns`, `topExact`), or unvalidated file paths (`conv_id` must match `^[A-Za-z0-9_-]{6,64}$`).
  - Use explicit imports (`from . import constants`) rather than circular globals.
- **Frontend (`frontend/`)**:
  - **Never** embed raw CSS inside JS/MJS build scripts; place all styles cleanly in `frontend/styles/{tokens,layout,modules,modals}.css`.
  - Keep `frontend/scripts/build.mjs` strict: treat any CSS transform warning as a build failure.
  - Place new domain UI components under `frontend/src/components/`, reusable visual SVG/Canvas modules under `frontend/src/visual/`, and pure helpers under `frontend/src/utils/`.
  - Keep `ui/app.html` single-file, zero-CDN, zero-external-network, and `< 400 KB`.
  - Prune dead CSS classes, unused JS helpers, and stale tests in the same commit that removes a feature.
- **Line Endings & Encoding**:
  - Enforce UTF-8 and LF (`\n`) for source files (per `.editorconfig` / `.gitattributes`); `.ps1` remains CRLF.
- **Mandatory Pre-Release Verification**:
  1. `python -m py_compile scripts/mcp_server.py scripts/heatmap/*.py`
  2. `npm run build --prefix frontend` (must succeed with `0` warnings and rebuild `ui/app.html`)
  3. `pytest -v` (all unit and build tests must pass with `0` failures and `0` skips)
  4. Re-run UI verification in Playwright for DOM layout, dark/light themes, and sidebar overflow (`440px`) when UI or data schema changes.
