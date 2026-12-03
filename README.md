<div align="center">

<img src="assets/logo.svg" width="84" height="84" alt="Antigravity Token Heatmap Logo" />

# Antigravity Token Heatmap Cockpit (`token-heatmap`)

**Local-First AI Engineering Telemetry, Contribution Heatmap, Autonomy Run Analytics, API Benchmark & Collectible Almanac for Google Antigravity and Gemini CLI**

**面向 Google Antigravity 与 Gemini CLI 的本地 AI 研发战绩驾驶舱：GitHub 风格 Token 贡献热力图、单指令自主续航榜、上下文体检、API 等效算力参考与高清年鉴海报**

[![Antigravity Plugin](https://img.shields.io/badge/Google_Antigravity-Plugin-3de066?style=flat-square&logo=google&logoColor=white)](https://github.com/LEFTX1/antigravity-token-heatmap)
[![Gemini CLI Extension](https://img.shields.io/badge/Gemini_CLI-Extension-38bdf8?style=flat-square)](https://github.com/LEFTX1/antigravity-token-heatmap)
[![MCP App](https://img.shields.io/badge/MCP-App_%26_Server-a855f7?style=flat-square)](https://modelcontextprotocol.io)
[![CI](https://github.com/LEFTX1/antigravity-token-heatmap/actions/workflows/ci.yml/badge.svg)](https://github.com/LEFTX1/antigravity-token-heatmap/actions/workflows/ci.yml)
[![Privacy](https://img.shields.io/badge/Privacy-100%25_Local_Read--Only-10b981?style=flat-square)](#privacy--security)
[![License: MIT](https://img.shields.io/badge/License-MIT-fbbf24?style=flat-square)](LICENSE)

</div>

---

## One-Command Installation · 一行命令极速安装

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

## Visual Preview · 实机视觉一览

<p align="center">
  <img src="docs/preview-cockpit.png" alt="Token Heatmap Cockpit Top Overview" width="100%" />
</p>

<details>
<summary>More Screenshots · 点击展开更多模块预览（单指令自主续航 / Gemini 回复高频词 / API 等效账单 / 工具武器库 / 黑金年鉴海报）</summary>
<br/>
<p align="center">
  <img src="docs/preview-autonomy.png" alt="Single-Prompt Active Autonomy & Bilingual Wildcard Command Frequency" width="100%" />
</p>
<p align="center">
  <img src="docs/preview-ai-phrases.png" alt="Gemini Reply Frequent Words, Formatting DNA and Custom Wildcards" width="100%" />
</p>
<p align="center">
  <img src="docs/preview-finops.png" alt="AI Engineering Insights and API Equivalent Cache Savings" width="100%" />
</p>
<p align="center">
  <img src="docs/preview-arsenal.png" alt="Toolchain Arsenal and Hot Source Files" width="100%" />
</p>
<p align="center">
  <img src="docs/preview-poster-gold.png" alt="Obsidian Gold Collector Poster" width="420" />
</p>
</details>

---

## Why This Plugin? · 核心模块全景

Built by synthesizing telemetry best practices from `ccusage`, `tokscale`, `CodexBar`, `agentlytics`, Cursor Conversation Insights, WakaTime, Linear Insights, and Apple Fitness / Oura biotelemetry into a compact (~340 KB), zero-dependency **MCP App** running inside Antigravity.

| Module · 模块 | Highlights · 核心亮点 |
| :--- | :--- |
| **Sticky Nav & Time-Window Switcher** | Section jump pills, passive scroll-spy highlight, global **`全周期 / 30天 / 7天`** window filter (preserving lifetime streaks, achievements & momentum), `Ctrl+K` / `⌘K` Command Palette, and 1-click Markdown report export (`导出战报`). |
| **8 KPI Tiles + 7D Rolling Momentum** | Live `↗/↘` 7-day delta pills, micro wave charts, and grounded engineering breakdowns (output per turn, Read/Write ratio, code writes, edit hit rate, unique files touched). |
| **Today Activity Rings & 6-Axis Radar** | Tri-ring daily goals (Fresh Tokens / Turns / Streak), Human-AI leverage ratio, flow endurance, code edit first-pass hit rate, API-equivalent cache savings benchmark, and hoverable 6-axis radar with live exact math formulas. |
| **Energy Contribution Heatmap** | Interactive square grid (`Auto` / `3M` / `6M` / `1Y`, auto-compact 4W/6W layout in 7D/30D views), metric switcher (`净耗` / `输出` / `轮次`), live gamma slider (`γ`) persisted across sessions, and clickable per-day drill-down strip. |
| **Single-Prompt Autonomy & Bi-Directional Wildcards** | Unified side-by-side telemetry: Left tracks pure active agent execution (`>6m` idle/approval gaps stripped), P50/P90/Avg/Max runtime, 4 duration buckets, and `<30字` vs `≥100字` XML-cleaned spec depth; Right switches between **My Commands** (`怎么/为什么*`, `直接/全部*`, `继续*`) and **Gemini Replies** (`直接/自动*`, `验证/检查*`, `正在/让我*`, plus formatting DNA: bold/table/code/apology rates), with custom `*` rules persisted in `prefs.json`. |
| **Context Health, Archetypes & Subagent Rollup** | Calibrated multi-signal archetype distribution, subagent token rollup into parent sessions & projects, max/P90 context peaks, `CHECKPOINT` counts, and honest error attribution. |
| **API Benchmark & 7D Momentum** | Tiered public API equivalent benchmark (`$saved` by Prompt Cache hits without negative double-counting, strictly sorted) alongside a 7-day vs previous-7-day velocity comparison table. |
| **Engineering Actions, MCP & Projects** | Semantic action distribution, MCP plugin stats, normalized CLI runtimes, **path-deduplicated Hot Project Files**, and generic umbrella-aware dominant-ratio Project Allocation rankings (with subagent spend rolled up). |
| **54×10-Tier Collector Medal Hall** | 54 bespoke vector medals across 6 categories with visible acquisition criteria, filterable by category or `未解锁` status, and full 10-tier progression ladder modals. |
| **Lazy All-History Session Inspector (`Ctrl+K`)** | Lightweight full-history `convIndex` + path-validated `get_session_detail` RPC lets you search & inspect **100% of historical conversations** (Input/Cache/Output, subagent rollup badge, models, tools) with minimal initial payload. |
| **Chronotype, Weekly Rhythm & Fleet** | 24-hour chronotype analysis (`凌晨战神` / `夜航架构师` / etc.), Mon–Sun weekday vs weekend rhythm bars, Top-10 model fleet with readable names + cache hit rings, and weekly stacked evolution / 14-day smooth trend curves. |
| **6-Slide Stories & 3-Theme Posters** | Window-aware Spotify-Wrapped-style recap (`←/→` keys) + 1080×1920 Portrait & 1920×1080 Landscape PNG studio in **Obsidian Aurora**, **Ivory Gallery**, and **Obsidian Gold**, supporting `Ctrl+C` native clipboard copy & catching top catchphrases. |

---

## Usage · 使用方式

After installation, reload MCP servers (or restart Antigravity) and simply ask:

- `"打开我的 Token 热力图与战绩墙"` / `"Open my Token Heatmap"`
- `"查看我的单指令自主续航、高频指令通配符词频与 API 等效缓存节省"`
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
│   ├── scripts/build.mjs      # Bundles src/main.js + minifies styles/*.css into ../ui/app.html (~342 KB)
│   ├── styles/                # tokens.css, layout.css, modules.css, modals.css
│   └── src/
│       ├── main.js            # Central state store, lifecycle & DOM orchestration
│       ├── bridge/            # mcp_bridge.js JSON-RPC postMessage host adapter
│       ├── utils/             # format.js, color_scale.js, tooltip.js
│       ├── visual/            # icons.js, illustrations.js, charts.js, medal_art.js, poster_renderer.js
│       └── components/        # kpi_pulse.js, heatmap_grid.js, insights.js, engineering.js, session_modal.js, stories_modal.js
├── scripts/
│   ├── heatmap/               # constants, storage, metadata, parser, achievements, aggregator
│   └── mcp_server.py          # FastMCP App server (get_heatmap_data, get_session_detail, PNG/clipboard)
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
