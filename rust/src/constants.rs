use regex::Regex;
use std::collections::{HashMap, HashSet};
use std::path::PathBuf;
use std::sync::OnceLock;

pub const CACHE_VERSION: i64 = 11;
pub const CACHE_FILENAME: &str = "transcript_cache_v11.json";

pub fn home_dir() -> PathBuf {
    if let Ok(h) = std::env::var("USERPROFILE") {
        if !h.trim().is_empty() {
            return PathBuf::from(h);
        }
    }
    if let Ok(h) = std::env::var("HOME") {
        if !h.trim().is_empty() {
            return PathBuf::from(h);
        }
    }
    PathBuf::from(".")
}

pub fn default_app_data_roots() -> Vec<PathBuf> {
    if let Ok(raw) = std::env::var("TOKEN_HEATMAP_APP_ROOTS") {
        let mut out = Vec::new();
        let sep = if cfg!(windows) { ';' } else { ':' };
        for part in raw.split(sep) {
            let trimmed = part.trim();
            if !trimmed.is_empty() {
                out.push(PathBuf::from(trimmed));
            }
        }
        if !out.is_empty() {
            return out;
        }
    }
    let home = home_dir();
    vec![
        home.join(".gemini").join("antigravity"),
        home.join(".gemini").join("antigravity-ide"),
        home.join(".gemini").join("antigravity-cli"),
    ]
}

pub fn model_labels() -> &'static HashMap<&'static str, &'static str> {
    static MAP: OnceLock<HashMap<&'static str, &'static str>> = OnceLock::new();
    MAP.get_or_init(|| {
        HashMap::from([
            ("gemini-4-hydrogen", "Gemini 4 Hydrogen"),
            ("gemini-4-neon", "Gemini 4 Neon"),
            ("gemini-4-argon", "Gemini 4 Argon"),
            ("gemini-4-carbon", "Gemini 4 Carbon"),
            ("gemini-helium", "Gemini Helium"),
            ("gemini-4-helium", "Gemini Helium"),
            ("gemini-3.8-flash", "Gemini 3.8 Flash"),
            ("gemini-2.5-pro", "Gemini 2.5 Pro"),
            ("gemini-2.5-flash", "Gemini 2.5 Flash"),
            ("gemini-flash-worker-agy", "Gemini Flash Worker"),
            ("orchestrator-neon", "Orchestrator (Neon)"),
            ("orchestrator-carbon", "Orchestrator (Carbon)"),
            ("orchestrator-helium", "Orchestrator (Helium)"),
            ("claude-opus-5-5", "Claude Opus 5.5"),
            ("claude-opus-4-6", "Claude Opus 4.6"),
            ("claude-opus-4-5", "Claude Opus 4.5"),
            ("claude-sonnet-5-5", "Claude Sonnet 5.5"),
            ("claude-sonnet-4-6", "Claude Sonnet 4.6"),
            ("claude-haiku-4-5", "Claude Haiku 4.5"),
        ])
    })
}

pub const EFFORT_SUFFIXES: &[(&str, &str)] = &[
    ("-tiered-xhigh", "Tiered"),
    ("-tiered-high", "Tiered"),
    ("-tiered-medium", "Tiered"),
    ("-tiered-low", "Tiered"),
    ("-tiered-minimal", "Tiered"),
    ("-tiered", "Tiered"),
    ("-xhigh", "XHigh"),
    ("-high", "High"),
    ("-medium", "Medium"),
    ("-low", "Low"),
    ("-minimal", "Minimal"),
];

pub fn read_tools() -> &'static HashSet<&'static str> {
    static SET: OnceLock<HashSet<&'static str>> = OnceLock::new();
    SET.get_or_init(|| HashSet::from(["read_file", "view_file", "view_file_outline"]))
}

pub fn write_tools() -> &'static HashSet<&'static str> {
    static SET: OnceLock<HashSet<&'static str>> = OnceLock::new();
    SET.get_or_init(|| {
        HashSet::from([
            "edit_file",
            "write_file",
            "write_to_file",
            "replace_file_content",
            "multi_replace_file_content",
        ])
    })
}

pub fn is_read_tool(name: &str) -> bool {
    read_tools().contains(name)
}

pub fn is_write_tool(name: &str) -> bool {
    write_tools().contains(name)
}

pub fn is_file_tool(name: &str) -> bool {
    is_read_tool(name) || is_write_tool(name)
}

pub fn known_bins() -> &'static HashSet<&'static str> {
    static SET: OnceLock<HashSet<&'static str>> = OnceLock::new();
    SET.get_or_init(|| {
        HashSet::from([
            "python", "powershell", "pwsh", "node", "npm", "npx", "git", "curl", "rg",
            "ffprobe", "ffmpeg", "dotnet", "cargo", "rustc", "rustup", "go", "pip", "uv", "esbuild",
            "playwright", "adb", "sqlite3", "gh", "docker", "baw", "grep", "csc", "codex",
            "pytest",
        ])
    })
}

pub fn skip_shell_noise() -> &'static HashSet<&'static str> {
    static SET: OnceLock<HashSet<&'static str>> = OnceLock::new();
    SET.get_or_init(|| {
        HashSet::from([
            "cd", "set-location", "pushd", "popd", "ls", "dir", "pwd", "echo",
            "write-host", "write-output", "clear", "cls", "start-sleep", "foreach",
            "function", "if", "else", "elif", "fi", "then", "try", "catch", "finally",
            "for", "while", "do", "done", "until", "switch", "case", "esac", "param",
            "return", "exit", "break", "continue", "local", "export", "set", "unset",
            "source", "true", "false", "null", "program",
        ])
    })
}

pub const PS_CMDLET_PREFIXES: &[&str] = &[
    "get-", "set-", "new-", "remove-", "add-", "clear-", "copy-", "move-",
    "rename-", "start-", "stop-", "restart-", "test-", "invoke-", "select-",
    "where-", "foreach-", "sort-", "group-", "measure-", "format-", "out-",
    "write-", "read-", "import-", "export-", "convert-", "compare-", "join-",
    "split-", "push-", "pop-", "enter-", "exit-", "resolve-", "wait-", "enable-",
    "disable-",
];

pub const DEFAULT_PRICING_PER_M: (f64, f64, f64) = (1.50, 0.20, 8.00);

pub fn model_pricing_per_m(canon_id: &str) -> (f64, f64, f64) {
    match canon_id {
        "claude-opus-5-5" | "claude-opus-4-6" | "claude-opus-4-5" => (15.0, 1.50, 75.0),
        "claude-sonnet-5-5" | "claude-sonnet-4-6" => (3.0, 0.30, 15.0),
        "claude-haiku-4-5" => (0.80, 0.08, 4.00),
        "gemini-4-hydrogen" | "gemini-4-neon" | "gemini-4-carbon" | "gemini-helium" | "gemini-4-helium" | "gemini-2.5-pro" => (1.25, 0.31, 10.0),
        "orchestrator-neon" | "orchestrator-carbon" | "orchestrator-helium" => (2.00, 0.25, 10.0),
        "gemini-4-argon" | "gemini-3.8-flash" | "gemini-2.5-flash" | "gemini-flash-worker-agy" => (0.30, 0.075, 2.50),
        id if id.contains("opus") => (15.0, 1.50, 75.0),
        id if id.contains("sonnet") => (3.0, 0.30, 15.0),
        id if id.contains("haiku") => (0.80, 0.08, 4.00),
        id if id.contains("flash-lite") => (0.10, 0.025, 0.40),
        id if id.contains("flash") || id.contains("argon") => (0.30, 0.075, 2.50),
        id if id.contains("orchestrator") => (2.00, 0.25, 10.0),
        id if id.contains("gemini") || id.contains("neon") || id.contains("carbon") || id.contains("helium") || id.contains("hydrogen") => (1.25, 0.31, 10.0),
        _ => DEFAULT_PRICING_PER_M,
    }
}

pub fn generic_dirs() -> &'static HashSet<&'static str> {
    static SET: OnceLock<HashSet<&'static str>> = OnceLock::new();
    SET.get_or_init(|| {
        HashSet::from([
            "src", "source", "app", "lib", "dist", "build", "static", "scripts", "ui",
            "monitor", "web", "utils", "client", "server", "core", "verify", "obs_hud",
            "assets", "docs", "skills", "rules", "hooks",
        ])
    })
}

pub fn container_skip_dirs() -> &'static HashSet<&'static str> {
    static SET: OnceLock<HashSet<&'static str>> = OnceLock::new();
    SET.get_or_init(|| {
        HashSet::from([
            "users", "administrator", "documents", "desktop", "downloads", "outputs",
            "files-pasted-by-the-user-agent", "codex", "scratch", "plugins", "antigravity",
            "antigravity-ide", "antigravity-cli", ".gemini", ".system_generated", "config",
            "appdata", "local", "temp", "builtin", "obs",
        ])
    })
}

pub fn tool_label(name: &str) -> &str {
    match name {
        "run_command" => "终端命令",
        "read_file" => "源码阅读",
        "edit_file" => "精准编辑",
        "write_file" => "文件写入",
        "manage_task" => "后台任务",
        "search_web" => "联网检索",
        "view_file" => "代码检视",
        "view_file_outline" => "结构大纲",
        "webview_browser" => "浏览器操控",
        "update_focus" => "状态聚焦",
        "update_steps" => "步骤清单",
        "write_to_file" => "新建落盘",
        "replace_file_content" => "段落替换",
        "multi_replace_file_content" => "批量重构",
        "send_message" => "跨代理通信",
        "exit_plan_mode" => "方案定稿",
        "enter_plan_mode" => "进入规划",
        "schedule" => "定时调度",
        "invoke_subagent" => "派发子代理",
        "manage_subagents" => "代理管控",
        "call_mcp_tool" => "MCP 插件",
        "generate_image" => "AI 生图",
        "ask_question" | "ask_user_question" => "需求澄清",
        "search_marketplace" => "插件检索",
        "read_url_content" => "网页精读",
        "run_workflow" => "工作流编排",
        "swarm" => "蜂群协作",
        "post_message" => "蜂群发帖",
        "read_board" => "读取留言板",
        "swarm_wait" => "蜂群候命",
        "define_subagent" => "定义子代理",
        "list_resources" => "MCP 资源清单",
        "read_resource" => "MCP 资源读取",
        "list_plugin_accounts" => "插件账号查询",
        _ => name,
    }
}

pub const ARCHETYPE_DEFS: &[(&str, &str, &str, &str)] = &[
    ("swarm_arch", "集群编排", "#2dd4bf", "高比例多代理协同与跨子代理任务调度"),
    ("ui_visual", "视觉与前端", "#f472b6", "前端界面、样式精雕、海报/矢量图或浏览器视觉调试"),
    ("debug_fix", "攻坚排错", "#fb923c", "高报错自愈密度、故障定位与缺陷修复"),
    ("research", "调研侦察", "#38bdf8", "联网检索、资料核验与大比例源码研读分析"),
    ("ops_auto", "脚本运维", "#818cf8", "命令行驱动占比高、自动化脚本、定时调度或 MCP 运维"),
    ("feature_build", "功能构筑", "#3de066", "新功能源码编写、核心模块迭代与工程落地"),
];

pub fn archetype_def(key: &str) -> (&'static str, &'static str, &'static str) {
    for (k, lbl, col, rule) in ARCHETYPE_DEFS {
        if *k == key {
            return (lbl, col, rule);
        }
    }
    ("功能构筑", "#3de066", "新功能源码编写、核心模块迭代与工程落地")
}

pub fn ext_lang(ext: &str) -> Option<(&'static str, &'static str)> {
    Some(match ext {
        ".py" => ("Python", "#3572A5"),
        ".js" | ".mjs" | ".cjs" => ("JavaScript", "#f7df1e"),
        ".jsx" => ("React JSX", "#61dafb"),
        ".ts" | ".tsx" => ("TypeScript", "#3178c6"),
        ".kt" | ".kts" => ("Kotlin", "#A97BFF"),
        ".lua" => ("Lua", "#000080"),
        ".dart" => ("Dart", "#00B4AB"),
        ".swift" => ("Swift", "#F05138"),
        ".vue" => ("Vue", "#41B883"),
        ".svelte" => ("Svelte", "#FF3E00"),
        ".html" | ".htm" => ("HTML", "#e34c26"),
        ".css" | ".scss" => ("CSS", "#a855f7"),
        ".json" => ("JSON", "#10b981"),
        ".md" => ("Markdown", "#38bdf8"),
        ".ps1" => ("PowerShell", "#22d3ee"),
        ".sh" | ".bat" | ".cmd" => ("Shell", "#22d3ee"),
        ".cs" => ("C#", "#178600"),
        ".cpp" => ("C++", "#f34b7d"),
        ".c" => ("C", "#64748b"),
        ".h" => ("C/C++", "#f34b7d"),
        ".rs" => ("Rust", "#f97316"),
        ".go" => ("Go", "#00ADD8"),
        ".java" => ("Java", "#b07219"),
        ".sql" => ("SQL", "#e38c00"),
        ".yaml" | ".yml" => ("YAML", "#cb171e"),
        ".toml" => ("TOML", "#9c4221"),
        ".svg" => ("SVG", "#ffb13b"),
        _ => return None,
    })
}

pub const TIER_NAMES: &[&str] = &[
    "未解锁", "青铁", "精钢", "青铜", "白银", "黄金", "铂金", "翡翠", "紫晶", "星钻", "传奇",
];

pub struct PhraseRule {
    pub key: &'static str,
    pub label: &'static str,
    pub pattern: &'static str,
    pub regex: Regex,
}

pub fn default_phrase_rules() -> &'static [PhraseRule] {
    static RULES: OnceLock<Vec<PhraseRule>> = OnceLock::new();
    RULES.get_or_init(|| {
        vec![
            PhraseRule {
                key: "why",
                label: "怎么 / 为什么*",
                pattern: "怎么 / 为什么 / 咋 / why",
                regex: Regex::new(r"(?i)(怎么|为什么|咋|什么情况|不对|不行|莫名其妙|\bwhy\b|\bhow come\b)").unwrap(),
            },
            PhraseRule {
                key: "direct",
                label: "直接 / 全部*",
                pattern: "直接 / 全修 / 全部 / 一键 / 自动",
                regex: Regex::new(r"(直接|全修|全部|一键|自动)").unwrap(),
            },
            PhraseRule {
                key: "continue",
                label: "继续*",
                pattern: "继续 / 接着 / 往下 / continue",
                regex: Regex::new(r"(?i)(继续|接着|往下|\bcontinue\b|\bgo on\b|\bproceed\b)").unwrap(),
            },
            PhraseRule {
                key: "check",
                label: "检查 / 看看*",
                pattern: "看看 / 检查 / 确认 / 验证 / 测试",
                regex: Regex::new(r"(?i)(看看|看一下|检查|查一下|确认|验证|测试|\bcheck\b|\bverify\b|\btest\b|\binspect\b)").unwrap(),
            },
            PhraseRule {
                key: "create",
                label: "新增 / 生成*",
                pattern: "新增 / 加一个 / 写一个 / 生成 / add",
                regex: Regex::new(r"(?i)(新增|加一个|写一个|做一个|生成|加上|设计一个|\badd\b|\bcreate\b|\bgenerate\b|\bimplement\b)").unwrap(),
            },
            PhraseRule {
                key: "fix",
                label: "修复 / 排错*",
                pattern: "修复 / 修一下 / 报错 / 卡住 / fix",
                regex: Regex::new(r"(?i)(修复|修一下|报错|卡住|解决|排错|\bfix\b|\bdebug\b|\bbug\b)").unwrap(),
            },
            PhraseRule {
                key: "help",
                label: "帮我*",
                pattern: "帮我 / 帮忙 / help me",
                regex: Regex::new(r"(?i)(帮我|帮忙|麻烦帮|\bhelp me\b)").unwrap(),
            },
            PhraseRule {
                key: "deploy",
                label: "部署 / 发布*",
                pattern: "部署 / 推送 / 发布 / 上传 / 提交",
                regex: Regex::new(r"(?i)(部署|推送|发布|上传|提交|安装|\bdeploy\b|\bpush\b|\brelease\b|\bcommit\b)").unwrap(),
            },
            PhraseRule {
                key: "analyze",
                label: "分析 / 调研*",
                pattern: "分析 / 研究 / 调研 / 排查 / 对比",
                regex: Regex::new(r"(?i)(分析|研究|调研|排查|对比|评估|深挖|\banaly[sz]e\b|\bresearch\b|\baudit\b)").unwrap(),
            },
            PhraseRule {
                key: "optimize",
                label: "优化 / 美化*",
                pattern: "优化 / 美化 / 改进 / 完善 / optimize",
                regex: Regex::new(r"(?i)(优化|美化|改进|完善|打磨|重构|\boptimi[sz]e\b|\bimprove\b|\bpolish\b|\brefactor\b)").unwrap(),
            },
            PhraseRule {
                key: "modify",
                label: "修改 / 调整*",
                pattern: "改一下 / 修改 / 改成 / 换成 / 调整",
                regex: Regex::new(r"(?i)(改一下|修改|改成|换成|调整|替换|删掉|去掉|\bmodify\b|\breplace\b|\bremove\b)").unwrap(),
            },
        ]
    })
}

pub fn default_ai_phrase_rules() -> &'static [PhraseRule] {
    static RULES: OnceLock<Vec<PhraseRule>> = OnceLock::new();
    RULES.get_or_init(|| {
        vec![
            PhraseRule {
                key: "ai_direct",
                label: "直接 / 自动*",
                pattern: "直接 / 一键 / 自动 / directly",
                regex: Regex::new(r"(?i)(直接|一键|自动|\bdirectly\b|\bautomatically\b)").unwrap(),
            },
            PhraseRule {
                key: "ai_verify",
                label: "验证 / 检查 / 确认*",
                pattern: "验证 / 测试 / 检查 / 核验 / 确认 / verify",
                regex: Regex::new(r"(?i)(验证|测试|检查|核验|确认|排查|\bverif(?:y|ied)\b|\bcheck\b|\bconfirm\b)").unwrap(),
            },
            PhraseRule {
                key: "ai_action",
                label: "正在 / 让我 / 先看*",
                pattern: "正在 / 让我 / 我来 / 先看 / 先检查 / let me",
                regex: Regex::new(r"(?i)(正在|让我|我来|先检查|先看|先帮|\blet me\b|\bi'll\b|\bchecking\b)").unwrap(),
            },
            PhraseRule {
                key: "ai_core",
                label: "核心 / 关键 / 本质*",
                pattern: "核心 / 关键 / 本质 / 根本 / core / key",
                regex: Regex::new(r"(?i)(核心|关键|本质|根本|\bcore\b|\bkey\b)").unwrap(),
            },
            PhraseRule {
                key: "ai_complete",
                label: "完全 / 彻底*",
                pattern: "完全 / 彻底 / completely",
                regex: Regex::new(r"(?i)(完全|彻底|\bcompletely\b|\bthoroughly\b)").unwrap(),
            },
            PhraseRule {
                key: "ai_plan",
                label: "方案 / 架构 / 思路*",
                pattern: "方案 / 架构 / 思路 / 策略 / approach",
                regex: Regex::new(r"(?i)(方案|架构|思路|策略|机制|\bapproach\b|\barchitecture\b)").unwrap(),
            },
            PhraseRule {
                key: "ai_suggest",
                label: "建议 / 推荐*",
                pattern: "建议 / 推荐 / 可以考虑 / 不妨 / suggest",
                regex: Regex::new(r"(?i)(建议|推荐|可以考虑|不妨|\brecommend\b|\bsuggest\b)").unwrap(),
            },
            PhraseRule {
                key: "ai_done",
                label: "已完成 / 已修复*",
                pattern: "已完成 / 已修复 / 已更新 / 已重构 / 已解决 / done",
                regex: Regex::new(r"(?i)(已完成|已经完成|全部完成|已修复|修复了|已更新|已修改|已同步|已重构|已解决|已就绪|搞定|\bcompleted\b|\bfixed\b|\bresolved\b)").unwrap(),
            },
            PhraseRule {
                key: "ai_caution",
                label: "注意 / 风险 / 避坑*",
                pattern: "注意 / 留意 / 务必 / 风险 / 隐患 / 陷阱 / 避坑",
                regex: Regex::new(r"(?i)(注意|留意|务必|风险|隐患|陷阱|避坑|\bcaveat\b|\bwarning\b)").unwrap(),
            },
            PhraseRule {
                key: "ai_next",
                label: "接下来 / 下一步*",
                pattern: "接下来 / 下面 / 下一步 / 随后 / next",
                regex: Regex::new(r"(?i)(接下来|下面|下一步|随后|\bnext step\b)").unwrap(),
            },
            PhraseRule {
                key: "ai_emphasis",
                label: "非常 / 极其 / 特别*",
                pattern: "非常 / 极其 / 特别 / extremely",
                regex: Regex::new(r"(?i)(非常|极其|特别|\bextremely\b|\bvery\b)").unwrap(),
            },
            PhraseRule {
                key: "ai_summary",
                label: "总结 / 综上 / 结论*",
                pattern: "总结 / 汇总 / 结论 / 综上 / 简单来说 / summary",
                regex: Regex::new(r"(?i)(总结|汇总|结论|综上|简单来说|一句话|\bsummary\b|\bin short\b)").unwrap(),
            },
            PhraseRule {
                key: "ai_praise",
                label: "完美 / 太棒了 / 清晰*",
                pattern: "完美 / 太棒了 / 很好 / 非常棒 / 清晰 / 丝滑 / awesome",
                regex: Regex::new(r"(?i)(完美|太棒了|很好|非常棒|清晰|干净利落|丝滑|\bawesome\b|\bperfect\b|\bgreat\b)").unwrap(),
            },
            PhraseRule {
                key: "ai_ack",
                label: "好的 / 没问题 / 明白*",
                pattern: "好的 / 没问题 / 明白 / 收到 / 当然 / sure",
                regex: Regex::new(r"(?i)(好的|没问题|明白|收到|当然|\bsure\b|\bgot it\b)").unwrap(),
            },
            PhraseRule {
                key: "ai_agree",
                label: "确实 / 没错 / 准确*",
                pattern: "确实 / 没错 / 说得对 / 一针见血 / 完全正确 / spot on",
                regex: Regex::new(r"(?i)(确实|没错|说得对|一针见血|非常准确|完全正确|\bgood catch\b|\bspot on\b|\bexactly\b)").unwrap(),
            },
            PhraseRule {
                key: "ai_apology",
                label: "抱歉 / 不好意思*",
                pattern: "抱歉 / 对不起 / 不好意思 / 失误 / sorry",
                regex: Regex::new(r"(?i)(抱歉|对不起|不好意思|我的失误|\bsorry\b|\bapologi[sz]e\b|\bmy bad\b)").unwrap(),
            },
        ]
    })
}
