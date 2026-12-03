<div align="center">

<img src="assets/logo.svg" width="84" height="84" alt="Antigravity Token Heatmap Logo" />

# Antigravity Token Heatmap Cockpit (`token-heatmap`)

**Local-First AI Engineering Telemetry, Live Session Curves, Contribution Heatmap, Autonomy Analytics, API Benchmark & Collectible Almanac for Google Antigravity and Gemini CLI**

**面向 Google Antigravity 与 Gemini CLI 的本地 AI 研发战绩驾驶舱：实时会话生命曲线、GitHub 风格 Token 贡献热力图、单指令自主续航榜、上下文体检、API 等效算力参考与 63 枚 10 阶收藏勋章**

[![Antigravity Plugin](https://img.shields.io/badge/Google_Antigravity-Plugin-3de066?style=flat-square&logo=google&logoColor=white)](https://github.com/LEFTX1/antigravity-token-heatmap)
[![Gemini CLI Extension](https://img.shields.io/badge/Gemini_CLI-Extension-38bdf8?style=flat-square)](https://github.com/LEFTX1/antigravity-token-heatmap)
[![MCP App](https://img.shields.io/badge/MCP-App_%26_Server-a855f7?style=flat-square)](https://modelcontextprotocol.io)
[![CI](https://github.com/LEFTX1/antigravity-token-heatmap/actions/workflows/ci.yml/badge.svg)](https://github.com/LEFTX1/antigravity-token-heatmap/actions/workflows/ci.yml)
[![Privacy](https://img.shields.io/badge/Privacy-100%25_Local_Read--Only-10b981?style=flat-square)](#privacy--security)
[![License: MIT](https://img.shields.io/badge/License-MIT-fbbf24?style=flat-square)](LICENSE)

</div>

---

## Visual Preview · 实机视觉一览

<p align="center">
  <img src="docs/preview-cockpit.png" alt="Token Heatmap Cockpit Top Overview" width="100%" />
</p>

<table>
  <tr>
    <td align="center" width="50%">
      <img src="docs/preview-live-curves.png" alt="Live Session Birth-to-Now Curves Cockpit" width="100%" /><br />
      <sub><strong>⚡ 实时会话生命曲线驾驶舱（v3.5 新增）</strong><br />运行中对话实时监控 · 诞生 0 点至当前走势 · 高耗 Prompt 拐点定位</sub>
    </td>
    <td align="center" width="50%">
      <img src="docs/preview-autonomy.png" alt="Single-Prompt Active Autonomy & Bilingual Wildcard Command Frequency" width="100%" /><br />
      <sub><strong>🧭 单指令纯活跃续航 &amp; 高频指令通配符榜</strong><br />剥离 &gt;6m 空洞的纯活跃耗时 · <code>*</code> 通配符词频与提示词深度对比</sub>
    </td>
  </tr>
  <tr>
    <td align="center" width="50%">
      <img src="docs/preview-finops.png" alt="AI Engineering Insights and API Equivalent Cache Savings" width="100%" /><br />
      <sub><strong>💎 上下文深度体检 &amp; API 等效省费参照</strong><br />极限上下文战局解剖 · 公开 API 阶梯折算与缓存省费对照</sub>
    </td>
    <td align="center" width="50%">
      <img src="docs/preview-medals.png" alt="63x10-Tier Collector Medal Hall" width="100%" /><br />
      <sub><strong>🏆 63 枚 10 阶收藏勋章殿堂（v3.5 升级）</strong><br />殿堂段位进度 · 荣耀 3 槽置顶陈列台 · 破纪录战局一键直达</sub>
    </td>
  </tr>
</table>

<details>
<summary>More Screenshots · 点击展开更多模块预览（Gemini 回复高频词 / 工具武器库 / 黑金年鉴海报）</summary>
<br/>
<table>
  <tr>
    <td align="center" width="50%">
      <img src="docs/preview-ai-phrases.png" alt="Gemini Reply Frequent Words, Formatting DNA and Custom Wildcards" width="100%" /><br />
      <sub><strong>💬 Gemini 回复高频词 &amp; 排版 DNA</strong></sub>
    </td>
    <td align="center" width="50%">
      <img src="docs/preview-arsenal.png" alt="Toolchain Arsenal and Hot Source Files" width="100%" /><br />
      <sub><strong>🛠️ AI 工具武器库 &amp; 热点工程文件榜</strong></sub>
    </td>
  </tr>
  <tr>
    <td align="center" colspan="2">
      <img src="docs/preview-poster-gold.png" alt="Obsidian Gold Collector Poster" width="420" /><br />
      <sub><strong>🖼️ 黑金收藏级年鉴海报（支持 9:16 竖版 / 16:9 横版 &amp; 剪贴板直复制）</strong></sub>
    </td>
  </tr>
</table>
</details>

---

## One-Command Installation · 一句话让 AI 自动安装

### Option 0（推荐）：直接发一句话给 AI 自动安装 · One-Prompt AI Install

> 打开 **Google Antigravity**（或 Claude Code / Gemini CLI / Cursor）对话框，**直接把下面这句话发给 AI**，无需手动敲任何终端命令，AI 会自动帮你拉取插件、安装依赖并打开战绩驾驶舱：

```text
请帮我安装 Google Antigravity 插件 https://github.com/LEFTX1/antigravity-token-heatmap ，装完后重载插件并帮我打开「Token 热力图与战绩墙」面板。
```

**English Prompt:**

```text
Please install the Google Antigravity plugin from https://github.com/LEFTX1/antigravity-token-heatmap, reload it, and open my Token Heatmap cockpit.
```

### Option 1: Antigravity CLI (`agy`)

```bash
agy plugin install https://github.com/LEFTX1/antigravity-token-heatmap
```

### Option 2: Windows PowerShell (No `agy` CLI needed · 自动配置依赖)

```powershell
irm https://raw.githubusercontent.com/LEFTX1/antigravity-token-heatmap/main/install.ps1 | iex
```

### Option 3: macOS / Linux (`curl`)

```bash
curl -fsSL https://raw.githubusercontent.com/LEFTX1/antigravity-token-heatmap/main/install.sh | bash
```

### Option 4: Google Gemini CLI Extension

```bash
gemini extensions install https://github.com/LEFTX1/antigravity-token-heatmap
```

> **Requirement / 运行要求**：Python 3.10+ (`mcp>=1.2.0`). The installer scripts automatically check and install `mcp`, and the MCP server also auto-bootstraps `mcp` if missing on first launch.

---

## Why This Plugin? · 核心模块全景

Built by synthesizing telemetry best practices from `ccusage`, `tokscale`, `CodexBar`, `agentlytics`, Cursor Conversation Insights, WakaTime, Linear Insights, and Apple Fitness / Oura biotelemetry into a compact, zero-dependency **MCP App** running inside Antigravity.

| Module · 模块 | Highlights · 核心亮点 |
| :--- | :--- |
| **Live Session Curves Cockpit (v3.5)** | Real-time conversation monitor (`3s` live sync), 7-dimension ranking, interactive birth-to-now cumulative & context-waterline SVG curves, zoom/replay, surge prompt attribution, and multi-session overlay comparison. |
| **Sticky Nav, Update Check & Command Palette** | Section jump pills, passive scroll-spy highlight, global **`全周期 / 30天 / 7天`** window filter, silent GitHub update check with `NEW` badge & 1-click hot-reload, `Ctrl+K` / `⌘K` Command Palette, and Markdown report export. |
| **8 KPI Tiles + 7D Rolling Momentum** | Live `↗/↘` 7-day delta pills, micro wave charts, and grounded engineering breakdowns (output per turn, Read/Write ratio, code writes, edit hit rate, unique files touched). |
| **Today Activity Rings & 6-Axis Radar** | Tri-ring daily goals (Fresh Tokens / Turns / Streak), Human-AI leverage ratio, flow endurance, code edit first-pass hit rate, API-equivalent cache savings benchmark, and hoverable 6-axis radar with live exact math formulas. |
| **Energy Contribution Heatmap** | Interactive square grid (`Auto` / `3M` / `6M` / `1Y`, auto-compact 4W/6W layout in 7D/30D views), metric switcher (`净耗` / `输出` / `轮次`), live gamma slider (`γ`) persisted across sessions, and clickable per-day drill-down strip. |
| **Single-Prompt Autonomy & Bi-Directional Wildcards** | Left tracks pure active agent execution (`>6m` idle gaps stripped), P50/P90/Avg/Max runtime, 4 duration buckets, and `<30字` vs `≥100字` spec depth; Right switches between **My Commands** and **Gemini Replies** (plus formatting DNA: bold/table/code/apology rates) with custom `*` rules. |
| **Context Health, Archetypes & Subagent Rollup** | Calibrated multi-signal archetype distribution, subagent token rollup into parent sessions & projects, max/P90 context peaks, `CHECKPOINT` counts, and honest error attribution. |
| **API Benchmark & 7D Momentum** | Tiered public API equivalent benchmark (`$saved` by Prompt Cache hits without negative double-counting, strictly sorted) alongside a 7-day vs previous-7-day velocity comparison table. |
| **Engineering Actions, MCP & Projects** | Semantic action distribution, MCP plugin stats, normalized CLI runtimes, **path-deduplicated Hot Project Files**, and generic umbrella-aware Project Allocation rankings (with subagent spend rolled up). |
| **63×10-Tier Collector Medal Hall (v3.5)** | 63 bespoke vector medals across 7 categories with lore, 24h clock grid, clickable proof jump links, 3-slot Glory Pedestal pinning (`pinnedBadges`), and 10-tier progression ladder modals. |
| **Lazy All-History Session Inspector (`Ctrl+K`)** | Lightweight full-history `convIndex` + path-validated `get_session_detail` RPC lets you search & inspect **100% of historical conversations** with minimal initial payload. |
| **6-Slide Stories & 3-Theme Posters** | Window-aware Spotify-Wrapped-style recap (`←/→` keys) + 1080×1920 Portrait & 1920×1080 Landscape PNG studio in **Obsidian Aurora**, **Ivory Gallery**, and **Obsidian Gold** with `Ctrl+C` clipboard copy. |

---

## Usage · 使用方式

After installation, reload MCP servers (or restart Antigravity) and simply ask:

- `"打开我的 Token 热力图与战绩墙"` / `"Open my Token Heatmap"`
- `"查看我的实时会话生命曲线、高频指令通配符与 API 等效缓存节省"`
- `"生成一张黑金风格的 AI 编程能量年鉴海报"`

---

## Architecture · 架构说明

```text
~/.gemini/config/plugins/token-heatmap/
├── plugin.json                # Antigravity native plugin manifest
├── gemini-extension.json      # Gemini CLI extension manifest
├── mcp_config.json            # MCP stdio launcher (${PLUGIN_ROOT}, ${PLUGIN_DATA})
├── pyproject.toml / AGENTS.md # Package configuration, lint/test config & repo contract
├── .github/workflows/ci.yml   # Automated CI: py_compile, frontend build, bundle diff & pytest
├── install.ps1 / install.sh   # 1-command cross-platform installers
├── assets/logo.svg            # Crisp square SVG plugin icon
├── skills/token-heatmap/SKILL.md
├── frontend/                  # Zero-dependency modular UI source
│   ├── scripts/build.mjs      # Bundles src/main.js + minifies styles/*.css into ../ui/app.html
│   ├── styles/                # tokens.css, layout.css, modules.css, modals.css
│   └── src/
│       ├── main.js            # Central state store, lifecycle & DOM orchestration
│       ├── bridge/            # mcp_bridge.js JSON-RPC postMessage host adapter
│       ├── utils/             # format.js, color_scale.js, tooltip.js
│       ├── visual/            # icons.js, illustrations.js, charts.js, live_curve_chart.js, medal_art.js, poster_renderer.js
│       └── components/        # kpi_pulse.js, heatmap_grid.js, live_cockpit.js, insights.js, engineering.js, session_modal.js, stories_modal.js, update_modal.js
├── scripts/
│   ├── heatmap/               # constants, storage, metadata, parser, achievements, aggregator, live_sessions, session_curve, updater
│   └── mcp_server.py          # FastMCP App server (heatmap, live curves, session detail, PNG/clipboard, updater)
├── tests/                     # Synthetic-fixture pytest unit, integration & build tests
└── ui/app.html                # Prebuilt single-file MCP App UI (dark + light themes)
```

---

## Privacy & Security · 隐私与安全声明

- **100% Local Read-Only**: Only reads local session transcripts (`~/.gemini/antigravity*/brain/*/.system_generated/logs/transcript.jsonl` and local metadata DB).
- **Zero Telemetry / Zero Cloud Upload**: No external network requests are ever made by the analytics backend or UI (no external fonts, CDNs, or analytics beacons).
- **Isolated Local Cache**: Derived numeric caches and UI preferences live strictly inside your local plugin data directory (`--data_dir=${PLUGIN_DATA}`).

---

## Keywords & Discovery Tags

`google-antigravity` · `antigravity-plugin` · `antigravity-cli` · `antigravity-skills` · `gemini-cli` · `gemini-cli-extension` · `mcp` · `mcp-app` · `mcp-server` · `token-usage` · `token-heatmap` · `ai-coding-analytics` · `finops` · `ccusage` · `developer-wrapped`

## Sponsor · 赞赏支持

If this plugin makes your AI coding stats more insightful or enjoyable, feel free to buy the author a coffee!  
如果这个插件帮到了你，欢迎请作者喝杯咖啡，感谢支持开源持续迭代 ☕

<table>
  <tr>
    <td align="center">
      <img src="docs/sponsor-wechat.png" width="220" alt="微信赞赏码 WeChat Pay" /><br/>
      <b>微信支付 · WeChat Pay</b>
    </td>
    <td align="center">
      <img src="docs/sponsor-alipay.jpg" width="220" alt="支付宝收款码 Alipay" /><br/>
      <b>支付宝 · Alipay</b>
    </td>
  </tr>
</table>

---

## ⭐ Star History

[![Star History Chart](https://api.star-history.com/svg?repos=LEFTX1/antigravity-token-heatmap&type=Date)](https://www.star-history.com/#LEFTX1/antigravity-token-heatmap&Date)

---

## License

[MIT License](LICENSE) © 2026 [LEFTX1](https://github.com/LEFTX1)
