# Changelog

All notable changes to `antigravity-token-heatmap` are documented in this file.

## [3.6.0] - 2026-12-10

### Added & Changed
- **2.5D/3D 交互式圆球堆积与 4K 战绩海报升级**:
  - 新增 `sphere_pile.js` 物理堆积视觉模块与全分辨率 4K 收藏海报渲染，支持按工作领域展示对话能量分布与全历史对话覆盖。
- **全生命周期留存（活跃 / 归档 / 已删除对话完整统计）**:
  - Rust 后端新增 `classify_conv_lifecycle` 与 `transcript_cache_v11.bin` 磁盘缓存留存机制，已归档及彻底删除的历史对话仍保留在总 Token 与圆球堆积统计中。
- **丝滑弹簧微交互与排版升级**:
  - 全面升级 `motion.js` 弹簧物理动效、Tooltip 跟随、KPI 脉动及暗色/浅色视觉质感。

### Fixed & Refactored
- **插件 Logo 修复**: 恢复根目录 `assets/logo.svg` 并对齐 `plugin.json` 官方路径规范。
- **架构精简与零警告构建**: 清理 `domains.rs` / `metadata.rs` / `parser.rs` 中约 500 行旧版非类型化冗余函数，测试全面直连生产类型化路径；移除更新器与安装脚本中对私有 `RefreshMcpServers` RPC 的依赖，实现 0 编译警告。

## [3.5.1] - 2026-12-02

### Added & Changed
- **63 枚 10 阶收藏级勋章与陈列台升级**:
  - 扩充至 7 大维度 63 枚 10 阶勋章，补充每枚勋章的 `lore` 文案、`grind` / `peak` 属性标识、24 小时点亮网格与可点击直达战局/日期取证（`proof`）。
  - 支持在前端荣耀陈列台置顶最多 3 枚勋章（`pinnedBadges`）及记住各模块展开/折叠状态（`collapsedSections`），通过 `save_ui_prefs` 跨更新持久保存。

### Fixed
- **更新弹窗 Markdown 渲染与完整日志展示**:
  - 将更新日志容器由 `<pre>` 升级为结构化 Markdown 渲染器（分区徽标、嵌套列表、加粗、`<code>` 软换行与安全外链），优化 `extract_changelog_section` 按行完整边界提取并在手动「检查更新」时刷新缓存。
  - 移除 `frontend/scripts/build.mjs` 中会误删 `'\n'` 的后处理正则，修复打包产物将更新日志按单字符竖排拆行的问题。

## [3.5.0] - 2026-12-01

### Added
- **实时会话生命曲线驾驶舱（Live Cockpit）**:
  - 新增 `scripts/heatmap/{live_state,session_curve,curve_analytics,live_sessions}.py` 与前端 `live_cockpit.js` / `live_curve_chart.js`，支持运行中对话实时监控、7 维排序、诞生 0 点至当前生命周期曲线、缩放平移、拐点 Prompt 归因与多场叠加对比。
- **GitHub 版本检测、极光 `NEW` 新版徽标与自动热重载**:
  - 顶栏操作区新增轻量「检查更新」按钮；打开看板时基于 6 小时缓存静默检测 GitHub 仓库新版本（绝不阻塞首屏统计与对话加载）。
  - 存在新版本时，顶栏按钮自动升格为带渐变呼吸光晕的极光翡翠-青色 `NEW` 徽标，点击弹窗支持查看版本对比、更新摘要、`一键更新`（严格保留 `data/` 与 `node_modules/`）、`复制更新命令`与跳转 GitHub。
  - `apply_plugin_update` 与 `install.ps1` / `install.sh` 更新完成后自动触发 `RefreshMcpServers` 热重载，并通过 `applied_by_pid` / `BOOT_VERSION` 校验消除旧进程工具未注册与重载状态误报。
- **Modular Updater**: Added `scripts/heatmap/updater.py` (`check_plugin_update`, `apply_plugin_update`, `schedule_mcp_server_refresh`) and `frontend/src/components/update_modal.js`.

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
