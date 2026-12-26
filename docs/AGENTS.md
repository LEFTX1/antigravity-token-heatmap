# Antigravity Token Heatmap — Developer & Agent Guidelines

## Architecture & Directory Map
- `rust/src/` — Pure Rust MCP server & local telemetry engine (`constants`, `storage`, `metadata`, `parser`, `domains`, `achievements`, `agg_metrics`, `places`, `curve_analytics`, `live_state`, `session_curve`, `live_sessions`, `aggregator`, `flipbook_html`, `proxy`, `weather`, `updater`, `mcp_stdio`, `main`, `tests`).
- `rust/src/assets/` — Static assets embedded into `bin/token-heatmap.exe` via `include_str!` (3D flipbook HTML templates plus lossless lazy-served `fig_mesh.b64`, `relief.b64`, and offline Chinese admin index `cn_places.txt`).
- `bin/token-heatmap.exe` — Prebuilt native release binary referenced by `mcp_config.json` (`--data_dir=${PLUGIN_DATA}`). Zero Python runtime dependency.
- `ui/frontend/` — Modular UI source (`src/main.js`, `src/state/store.js`, `src/utils/a11y.js`, `src/bridge/lazy_assets.js`, `src/components/insights_lab.js`, `src/components/export_center.js`, etc., and `styles/*.css`) bundled via `node ui/frontend/scripts/build.mjs` (Node + `esbuild`) into single-file CSP-hardened `ui/app.html` (`~1.05 MB`, down from `2.4 MB`).
- `data/` — Runtime user state (`transcript_cache_v11.bin`, `dir_manifests_v1.json`, `language_growth_v1.json`, `prefs.json`, `update_check.json`, `reports/`). Never commit or overwrite during updates.
- `scripts/test_frontend_build.js` — Node verification harness checking `ui/app.html` build, CSP header, bundle size cap (`< 1.5 MB`), zero dead nav/scroll-spy IDs, `fmtUpdErr` presence, all 63 achievement IDs, forbidden privacy fields (`topRuns`/`topExact`), and markdown escaping.

## App-Only MCP Tools
- `open_token_heatmap`, `export_annual_html` (public tools)
- `get_heatmap_data`, `get_session_detail`, `get_live_sessions`, `get_world_weather`, `search_local_places`, `get_visual_assets`, `save_ui_prefs`, `save_ui_prefs_ext`, `save_text_export`, `manage_cache` (`diagnostics` | `rebuild` | `reset_prefs` | `open_reports`), `check_plugin_update`, `apply_plugin_update`.

## Strict Safety & Privacy Contracts
1. **Zero Cloud Telemetry**: Read `~/.gemini/antigravity*` transcripts and SQLite summaries locally in read-only mode; never upload user transcripts or paths. Supports `offlineLock` to block even optional update checks and Open-Meteo weather queries.
2. **Conversation ID Validation**: All on-demand session lookups MUST enforce `^[A-Za-z0-9_-]{6,64}$`.
3. **No Raw Prompt / Run Leaks**: Never expose `topRuns` or `topExact` in aggregated telemetry payloads or `ui/app.html`.
4. **Physical Privacy Erasure**: `export_annual_html(share_public=true)` MUST physically erase all private conversation titles, workspace paths, and custom user wildcard phrases from the generated HTML.

## Line Endings & Formatting
- Source files (`.rs`, `.js`, `.mjs`, `.css`, `.html`, `.json`, `.md`, `.sh`) use UTF-8 LF (`\n`).
- Windows PowerShell scripts (`.ps1`) use CRLF (`\r\n`).

## Verification Before Handoff
1. Run `cargo test --manifest-path rust/Cargo.toml` (zero warnings, all tests passing).
2. Run `cargo build --release --manifest-path rust/Cargo.toml` and copy `rust/target/release/token-heatmap.exe` -> `bin/token-heatmap.exe` (use `fdel replace --no-kill` if locked).
3. Run `node scripts/test_frontend_build.js`.
4. Reload MCP server `token-heatmap_heatmap` and verify `open_token_heatmap`.
