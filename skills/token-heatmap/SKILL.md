---
name: token-heatmap
description: 打开并展示「Token 热力图与战绩墙」MCP App 面板。当用户想查看 GitHub 风格 Token 贡献热力图、连续打卡天数、单指令纯活跃自主续航、我的高频指令词与 Gemini 回复高频词及风格 DNA（爱加粗/画表/贴代码/道歉率）与自定义通配符频次、API 等效参考与缓存节省、上下文窗口健康、热点源码、全历史按需单场透视、导出 Markdown 战报或生成纪念海报时使用。（100% 本地只读解析 `~/.gemini/antigravity` 对话日志，零云端上传）
---

# Token 热力图与战绩墙 (Antigravity Token Heatmap Cockpit)

调用 `open_token_heatmap` 打开可视化 Token 贡献热力图与 AI 工程研发战绩驾驶舱面板：
- **纯本地零上传**：仅只读解析 `~/.gemini/antigravity` / `antigravity-ide` / `antigravity-cli` 中的本地 `transcript.jsonl` 与会话元数据，并将紧凑缓存存于 `data/`。
- **核心能力**：年度热力图与全周期/30天/7天全局时间窗、单指令纯活跃自主续航与人机双向高频通配符词频（我的指令 / Gemini 回复风格 DNA + 自定义 `*` 通配符）、子代理算力归集、7 日环比动量、今日闭环三环与六维能力雷达、上下文窗口深度与极限重窗榜、API 等效算力参考、CLI/MCP 工具武器库、高频热点源码 Top 8、54 枚 10 阶成就殿堂、`Ctrl+K` 战局快搜与按需单场透视弹窗、6 页战绩 Stories 年鉴、9:16/16:9 暗夜/雅白/黑金高清海报导出及系统剪贴板一键复制。
