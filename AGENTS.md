# Antigravity Token Heatmap — Developer & Agent Guidelines

## Architecture & Directory Map
- `src/` — Pure Rust MCP server & local telemetry engine (`constants`, `storage`, `metadata`, `parser`, `domains`, `achievements`, `curve_analytics`, `live_state`, `session_curve`, `live_sessions`, `aggregator`, `flipbook_html`, `proxy`, `updater`, `mcp_stdio`, `main`, `tests`).
- `src/assets/` — Static CSS/JS templates embedded into `bin/token-heatmap.exe` via `include_str!` for standalone 3D flipbook HTML reports.
- `bin/token-heatmap.exe` — Prebuilt native release binary referenced by `mcp_config.json` (`--data_dir=${PLUGIN_DATA}`). Zero Python runtime dependency.
- `frontend/` — Modular UI source (`frontend/src/*.js`, `frontend/styles/*.css`) bundled via `node frontend/scripts/build.mjs` (Node + `esbuild`) into single-file `ui/app.html` (`< 450 KB`).
- `data/` — Runtime user state (`transcript_cache_v9.json`, `prefs.json`, `update_check.json`, `reports/`). Never commit or overwrite during updates.
- `tests/test_frontend_build.js` — Node verification harness checking `ui/app.html` build, all 63 achievement IDs, forbidden privacy fields, and markdown escaping.

## Strict Safety & Privacy Contracts
1. **Zero Cloud Telemetry**: Read `~/.gemini/antigravity*` transcripts and SQLite summaries locally in read-only mode; never upload user transcripts or paths.
2. **Conversation ID Validation**: All on-demand session lookups MUST enforce `^[A-Za-z0-9_-]{6,64}$`.
3. **No Raw Prompt / Run Leaks**: Never expose `topRuns` or `topExact` in aggregated telemetry payloads or `ui/app.html`.
4. **Physical Privacy Erasure**: `export_annual_html(share_public=true)` MUST physically erase all private conversation titles, workspace paths, and custom user wildcard phrases from the generated HTML.

## Line Endings & Formatting
- Source files (`.rs`, `.js`, `.mjs`, `.css`, `.html`, `.json`, `.md`, `.sh`) use UTF-8 LF (`\n`).
- Windows PowerShell scripts (`.ps1`) use CRLF (`\r\n`).

## Verification Before Handoff
1. Run `cargo test` (zero warnings, all unit & integration tests passing).
2. Run `cargo build --release` and copy `target/release/token-heatmap.exe` -> `bin/token-heatmap.exe`.
3. Run `node frontend/scripts/build.mjs` and `node tests/test_frontend_build.js`.
4. Reload MCP server `token-heatmap_heatmap` via `plugin-handoff-reload` and verify `open_token_heatmap`.
