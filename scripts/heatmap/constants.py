"""Static configuration constants, pricing benchmarks, language maps, and phrase rules."""

from __future__ import annotations

import os
import re

SCRIPT_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PLUGIN_ROOT = os.path.dirname(SCRIPT_DIR)

APP_DATA_ROOTS = [
    os.path.join(os.path.expanduser("~"), ".gemini", "antigravity"),
    os.path.join(os.path.expanduser("~"), ".gemini", "antigravity-ide"),
    os.path.join(os.path.expanduser("~"), ".gemini", "antigravity-cli"),
]

CACHE_VERSION = 9
CACHE_FILENAME = f"transcript_cache_v{CACHE_VERSION}.json"

MODEL_LABELS = {
    "gemini-4-hydrogen": "Gemini 4 Hydrogen",
    "gemini-4-neon": "Gemini 4 Neon",
    "gemini-4-argon": "Gemini 4 Argon",
    "gemini-3.8-flash": "Gemini 3.8 Flash",
    "gemini-flash-worker-agy": "Gemini Flash Worker",
    "orchestrator-neon": "Orchestrator (Neon)",
    "claude-opus-5-5": "Claude Opus 5.5",
    "claude-sonnet-5-5": "Claude Sonnet 5.5",
    "claude-sonnet-4-6": "Claude Sonnet 4.6",
}

EFFORT_SUFFIXES = [
    ("-tiered-high", "Tiered"),
    ("-tiered-medium", "Tiered"),
    ("-tiered-low", "Tiered"),
    ("-tiered", "Tiered"),
    ("-xhigh", "XHigh"),
    ("-high", "High"),
    ("-medium", "Medium"),
    ("-low", "Low"),
]

READ_TOOLS = {"read_file", "view_file", "view_file_outline"}
WRITE_TOOLS = {
    "edit_file",
    "write_file",
    "write_to_file",
    "replace_file_content",
    "multi_replace_file_content",
}
FILE_TOOLS = READ_TOOLS | WRITE_TOOLS

KNOWN_BINS = {
    "python", "powershell", "pwsh", "node", "npm", "npx", "git", "curl", "rg",
    "ffprobe", "ffmpeg", "dotnet", "cargo", "go", "pip", "uv", "esbuild",
    "playwright", "adb", "sqlite3", "gh", "docker", "baw", "grep", "csc", "codex", "pytest",
}

SKIP_SHELL_NOISE = {
    "cd", "set-location", "pushd", "popd", "ls", "dir", "pwd", "echo",
    "write-host", "write-output", "clear", "cls", "start-sleep", "foreach", "function",
}

PS_CMDLET_PREFIXES = (
    "get-", "set-", "new-", "remove-", "add-", "clear-", "copy-", "move-",
    "rename-", "start-", "stop-", "restart-", "test-", "invoke-", "select-",
    "where-", "foreach-", "sort-", "group-", "measure-", "format-", "out-",
    "write-", "read-", "import-", "export-", "convert-", "compare-", "join-",
    "split-", "push-", "pop-", "enter-", "exit-", "resolve-", "wait-", "enable-", "disable-",
)

MODEL_PRICING_PER_M: dict[str, tuple[float, float, float]] = {
    "claude-opus-5-5": (15.0, 1.50, 75.0),
    "claude-sonnet-5-5": (3.0, 0.30, 15.0),
    "claude-sonnet-4-6": (3.0, 0.30, 15.0),
    "gemini-4-hydrogen": (1.25, 0.31, 10.0),
    "gemini-4-neon": (1.25, 0.31, 10.0),
    "orchestrator-neon": (2.00, 0.25, 10.0),
    "gemini-4-argon": (0.30, 0.075, 2.50),
    "gemini-3.8-flash": (0.30, 0.075, 2.50),
    "gemini-flash-worker-agy": (0.30, 0.075, 2.50),
}
DEFAULT_PRICING_PER_M: tuple[float, float, float] = (1.50, 0.20, 8.00)

GENERIC_DIRS = {
    "src", "source", "app", "lib", "dist", "build", "static", "scripts", "ui",
    "monitor", "web", "utils", "client", "server", "core", "verify", "obs_hud",
    "assets", "docs", "skills", "rules", "hooks",
}

CONTAINER_SKIP_DIRS = {
    "users", "administrator", "documents", "desktop", "downloads", "outputs",
    "files-pasted-by-the-user-agent", "codex", "scratch", "plugins", "antigravity",
    "antigravity-ide", "antigravity-cli", ".gemini", ".system_generated", "config",
    "appdata", "local", "temp", "builtin", "obs",
}

TOOL_LABELS = {
    "run_command": "终端命令",
    "read_file": "源码阅读",
    "edit_file": "精准编辑",
    "write_file": "文件写入",
    "manage_task": "后台任务",
    "search_web": "联网检索",
    "view_file": "代码检视",
    "view_file_outline": "结构大纲",
    "webview_browser": "浏览器操控",
    "update_focus": "状态聚焦",
    "update_steps": "步骤清单",
    "write_to_file": "新建落盘",
    "replace_file_content": "段落替换",
    "multi_replace_file_content": "批量重构",
    "send_message": "跨代理通信",
    "exit_plan_mode": "方案定稿",
    "enter_plan_mode": "进入规划",
    "schedule": "定时调度",
    "invoke_subagent": "派发子代理",
    "manage_subagents": "代理管控",
    "call_mcp_tool": "MCP 插件",
    "generate_image": "AI 生图",
    "ask_question": "需求澄清",
    "search_marketplace": "插件检索",
    "read_url_content": "网页精读",
}

ARCHETYPE_DEFS = {
    "swarm_arch": ("集群编排", "#2dd4bf", "高比例多代理协同与跨子代理任务调度"),
    "ui_visual": ("视觉与前端", "#f472b6", "前端界面、样式精雕、海报/矢量图或浏览器视觉调试"),
    "debug_fix": ("攻坚排错", "#fb923c", "高报错自愈密度、故障定位与缺陷修复"),
    "research": ("调研侦察", "#38bdf8", "联网检索、资料核验与大比例源码研读分析"),
    "ops_auto": ("脚本运维", "#818cf8", "命令行驱动占比高、自动化脚本、定时调度或 MCP 运维"),
    "feature_build": ("功能构筑", "#3de066", "新功能源码编写、核心模块迭代与工程落地"),
}

EXT_LANG_MAP = {
    ".py": ("Python", "#3572A5"),
    ".js": ("JavaScript", "#f7df1e"),
    ".mjs": ("JavaScript", "#f7df1e"),
    ".cjs": ("JavaScript", "#f7df1e"),
    ".jsx": ("React JSX", "#61dafb"),
    ".ts": ("TypeScript", "#3178c6"),
    ".tsx": ("TypeScript", "#3178c6"),
    ".html": ("HTML", "#e34c26"),
    ".htm": ("HTML", "#e34c26"),
    ".css": ("CSS", "#a855f7"),
    ".scss": ("CSS", "#a855f7"),
    ".json": ("JSON", "#10b981"),
    ".md": ("Markdown", "#38bdf8"),
    ".ps1": ("PowerShell", "#22d3ee"),
    ".sh": ("Shell", "#22d3ee"),
    ".bat": ("Shell", "#22d3ee"),
    ".cmd": ("Shell", "#22d3ee"),
    ".cs": ("C#", "#178600"),
    ".cpp": ("C++", "#f34b7d"),
    ".c": ("C", "#64748b"),
    ".h": ("C/C++", "#f34b7d"),
    ".rs": ("Rust", "#dea584"),
    ".go": ("Go", "#00ADD8"),
    ".java": ("Java", "#b07219"),
    ".sql": ("SQL", "#e38c00"),
    ".yaml": ("YAML", "#cb171e"),
    ".yml": ("YAML", "#cb171e"),
    ".toml": ("TOML", "#9c4221"),
    ".svg": ("SVG", "#ffb13b"),
}

TIER_NAMES = [
    "未解锁", "青铁", "精钢", "青铜", "白银", "黄金", "铂金", "翡翠", "紫晶", "星钻", "传奇",
]

DEFAULT_PHRASE_RULES: list[tuple[str, str, str, re.Pattern[str]]] = [
    ("why", "怎么 / 为什么*", "怎么 / 为什么 / 咋 / why", re.compile(r"(怎么|为什么|咋|什么情况|不对|不行|莫名其妙|\bwhy\b|\bhow come\b)", re.I)),
    ("direct", "直接 / 全部*", "直接 / 全修 / 全部 / 一键 / 自动", re.compile(r"(直接|全修|全部|一键|自动)")),
    ("continue", "继续*", "继续 / 接着 / 往下 / continue", re.compile(r"(继续|接着|往下|\bcontinue\b|\bgo on\b|\bproceed\b)", re.I)),
    ("check", "检查 / 看看*", "看看 / 检查 / 确认 / 验证 / 测试", re.compile(r"(看看|看一下|检查|查一下|确认|验证|测试|\bcheck\b|\bverify\b|\btest\b|\binspect\b)", re.I)),
    ("create", "新增 / 生成*", "新增 / 加一个 / 写一个 / 生成 / add", re.compile(r"(新增|加一个|写一个|做一个|生成|加上|设计一个|\badd\b|\bcreate\b|\bgenerate\b|\bimplement\b)", re.I)),
    ("fix", "修复 / 排错*", "修复 / 修一下 / 报错 / 卡住 / fix", re.compile(r"(修复|修一下|报错|卡住|解决|排错|\bfix\b|\bdebug\b|\bbug\b)", re.I)),
    ("help", "帮我*", "帮我 / 帮忙 / help me", re.compile(r"(帮我|帮忙|麻烦帮|\bhelp me\b)", re.I)),
    ("deploy", "部署 / 发布*", "部署 / 推送 / 发布 / 上传 / 提交", re.compile(r"(部署|推送|发布|上传|提交|安装|\bdeploy\b|\bpush\b|\brelease\b|\bcommit\b)", re.I)),
    ("analyze", "分析 / 调研*", "分析 / 研究 / 调研 / 排查 / 对比", re.compile(r"(分析|研究|调研|排查|对比|评估|深挖|\banaly[sz]e\b|\bresearch\b|\baudit\b)", re.I)),
    ("optimize", "优化 / 美化*", "优化 / 美化 / 改进 / 完善 / optimize", re.compile(r"(优化|美化|改进|完善|打磨|重构|\boptimi[sz]e\b|\bimprove\b|\bpolish\b|\brefactor\b)", re.I)),
    ("modify", "修改 / 调整*", "改一下 / 修改 / 改成 / 换成 / 调整", re.compile(r"(改一下|修改|改成|换成|调整|替换|删掉|去掉|\bmodify\b|\breplace\b|\bremove\b)", re.I)),
]

DEFAULT_AI_PHRASE_RULES: list[tuple[str, str, str, re.Pattern[str]]] = [
    ("ai_direct", "直接 / 自动*", "直接 / 一键 / 自动 / directly", re.compile(r"(直接|一键|自动|\bdirectly\b|\bautomatically\b)", re.I)),
    ("ai_verify", "验证 / 检查 / 确认*", "验证 / 测试 / 检查 / 核验 / 确认 / verify", re.compile(r"(验证|测试|检查|核验|确认|排查|\bverif(?:y|ied)\b|\bcheck\b|\bconfirm\b)", re.I)),
    ("ai_action", "正在 / 让我 / 先看*", "正在 / 让我 / 我来 / 先看 / 先检查 / let me", re.compile(r"(正在|让我|我来|先检查|先看|先帮|\blet me\b|\bi'll\b|\bchecking\b)", re.I)),
    ("ai_core", "核心 / 关键 / 本质*", "核心 / 关键 / 本质 / 根本 / core / key", re.compile(r"(核心|关键|本质|根本|\bcore\b|\bkey\b)", re.I)),
    ("ai_complete", "完全 / 彻底*", "完全 / 彻底 / completely", re.compile(r"(完全|彻底|\bcompletely\b|\bthoroughly\b)", re.I)),
    ("ai_plan", "方案 / 架构 / 思路*", "方案 / 架构 / 思路 / 策略 / approach", re.compile(r"(方案|架构|思路|策略|机制|\bapproach\b|\barchitecture\b)", re.I)),
    ("ai_suggest", "建议 / 推荐*", "建议 / 推荐 / 可以考虑 / 不妨 / suggest", re.compile(r"(建议|推荐|可以考虑|不妨|\brecommend\b|\bsuggest\b)", re.I)),
    ("ai_done", "已完成 / 已修复*", "已完成 / 已修复 / 已更新 / 已重构 / 已解决 / done", re.compile(r"(已完成|已经完成|全部完成|已修复|修复了|已更新|已修改|已同步|已重构|已解决|已就绪|搞定|\bcompleted\b|\bfixed\b|\bresolved\b)", re.I)),
    ("ai_caution", "注意 / 风险 / 避坑*", "注意 / 留意 / 务必 / 风险 / 隐患 / 陷阱 / 避坑", re.compile(r"(注意|留意|务必|风险|隐患|陷阱|避坑|\bcaveat\b|\bwarning\b)", re.I)),
    ("ai_next", "接下来 / 下一步*", "接下来 / 下面 / 下一步 / 随后 / next", re.compile(r"(接下来|下面|下一步|随后|\bnext step\b)", re.I)),
    ("ai_emphasis", "非常 / 极其 / 特别*", "非常 / 极其 / 特别 / extremely", re.compile(r"(非常|极其|特别|\bextremely\b|\bvery\b)", re.I)),
    ("ai_summary", "总结 / 综上 / 结论*", "总结 / 汇总 / 结论 / 综上 / 简单来说 / summary", re.compile(r"(总结|汇总|结论|综上|简单来说|一句话|\bsummary\b|\bin short\b)", re.I)),
    ("ai_praise", "完美 / 太棒了 / 清晰*", "完美 / 太棒了 / 很好 / 非常棒 / 清晰 / 丝滑 / awesome", re.compile(r"(完美|太棒了|很好|非常棒|清晰|干净利落|丝滑|\bawesome\b|\bperfect\b|\bgreat\b)", re.I)),
    ("ai_ack", "好的 / 没问题 / 明白*", "好的 / 没问题 / 明白 / 收到 / 当然 / sure", re.compile(r"(好的|没问题|明白|收到|当然|\bsure\b|\bgot it\b)", re.I)),
    ("ai_agree", "确实 / 没错 / 准确*", "确实 / 没错 / 说得对 / 一针见血 / 完全正确 / spot on", re.compile(r"(确实|没错|说得对|一针见血|非常准确|完全正确|\bgood catch\b|\bspot on\b|\bexactly\b)", re.I)),
    ("ai_apology", "抱歉 / 不好意思*", "抱歉 / 对不起 / 不好意思 / 失误 / sorry", re.compile(r"(抱歉|对不起|不好意思|我的失误|\bsorry\b|\bapologi[sz]e\b|\bmy bad\b)", re.I)),
]
