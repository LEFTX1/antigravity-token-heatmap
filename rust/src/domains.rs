use crate::constants::ext_lang;
use crate::metadata::{normalize_win_or_unix_path, round_dp};
use crate::parser::FileRwRow;
use crate::storage::{mem_cache, mtime_f64, CachedManifestSignals};
use ahash::{AHashMap, AHashSet};
use memchr::memmem;
use regex::Regex;
use serde_json::{json, Value};
use std::collections::{HashMap, HashSet};
use std::fs::{self, File};
use std::io::Read;
use std::path::{Path, PathBuf};
use std::sync::OnceLock;

#[inline]
fn is_ascii_word(b: u8) -> bool {
    b.is_ascii_alphanumeric() || b == b'_'
}

/// Zero-allocation exact replacement for `Regex::new(&format!(r"\b{}\b", lib))` on ASCII keywords.
#[inline]
fn ascii_word_contains(haystack: &str, needle: &str) -> bool {
    let hb = haystack.as_bytes();
    let nb = needle.as_bytes();
    if nb.is_empty() || nb.len() > hb.len() {
        return false;
    }
    let mut start = 0usize;
    while let Some(rel) = memmem::find(&hb[start..], nb) {
        let pos = start + rel;
        let left_ok = pos == 0 || !is_ascii_word(hb[pos - 1]);
        let right_idx = pos + nb.len();
        let right_ok = right_idx == hb.len() || !is_ascii_word(hb[right_idx]);
        if left_ok && right_ok {
            return true;
        }
        start = pos + 1;
    }
    false
}

#[inline]
fn cached_is_dir(parent: &Path) -> bool {
    let key = parent.to_string_lossy();
    if let Ok(g) = mem_cache().lock() {
        if let Some(&v) = g.dir_exists.get(key.as_ref()) {
            return v;
        }
    }
    let exists = parent.is_dir();
    if let Ok(mut g) = mem_cache().lock() {
        if g.dir_exists.len() >= 4096 {
            g.dir_exists.clear();
        }
        g.dir_exists.insert(key.into_owned(), exists);
    }
    exists
}

pub const CONV_DOMAIN_DEFS: &[(&str, &str, &str, &str)] = &[
    ("ai_agent", "AI 与智能体开发", "#3de066", "LLM 应用、MCP 服务、IDE 插件与多代理工作流开发"),
    ("web_ui", "Web 前端与交互设计", "#f472b6", "React/Vue/HTML/CSS 前端界面、浏览器扩展与视觉可视化"),
    ("backend_api", "后端架构与数据工程", "#38bdf8", "API 服务、数据库架构、Go/Java/Python 服务端与数据分析"),
    ("app_client", "移动与桌面客户端", "#a855f7", "Android/iOS/Flutter 移动应用与 Electron/.NET 桌面程序"),
    ("sys_game", "底层系统与游戏开发", "#f59e0b", "C/C++/Rust 底层、逆向协议分析与 Unity/Unreal/Lua 游戏工程"),
    ("auto_script", "自动化脚本与运维", "#2dd4bf", "CLI 工具链、爬虫抓取、E2E 测试、系统排错与环境运维"),
    ("media_create", "音视频与视觉创作", "#fb923c", "FFmpeg 音视频剪辑、TTS 配音、图像处理与 AI 生图工作流"),
    ("research_doc", "联网调研与知识文档", "#818cf8", "联网检索分析、技术/商业研究、Markdown/PDF 文档与纯对话问答"),
    ("general_dev", "通用代码研发与调试", "#64748b", "弱领域信号或多栈混编任务（置信门槛安全兜底）"),
];

pub fn domain_def(key: &str) -> (&'static str, &'static str, &'static str) {
    for (k, lbl, col, desc) in CONV_DOMAIN_DEFS {
        if *k == key {
            return (lbl, col, desc);
        }
    }
    ("通用代码研发与调试", "#64748b", "弱领域信号或多栈混编任务（置信门槛安全兜底）")
}

fn is_skip_subdir(name_low: &str) -> bool {
    matches!(
        name_low,
        ".git"
            | "node_modules"
            | "__pycache__"
            | ".venv"
            | "venv"
            | "env"
            | "bin"
            | "obj"
            | "dist"
            | "build"
            | "target"
            | ".gradle"
            | ".idea"
            | ".vs"
            | "out"
    )
}

fn is_code_ext(ext: &str) -> bool {
    matches!(
        ext,
        ".py"
            | ".js"
            | ".mjs"
            | ".cjs"
            | ".jsx"
            | ".ts"
            | ".tsx"
            | ".vue"
            | ".svelte"
            | ".html"
            | ".htm"
            | ".css"
            | ".scss"
            | ".kt"
            | ".kts"
            | ".java"
            | ".go"
            | ".rs"
            | ".cs"
            | ".cpp"
            | ".c"
            | ".h"
            | ".lua"
            | ".swift"
            | ".dart"
            | ".sql"
            | ".ps1"
            | ".sh"
    )
}

fn is_ui_ext(ext: &str) -> bool {
    matches!(
        ext,
        ".html" | ".htm" | ".css" | ".scss" | ".jsx" | ".tsx" | ".vue" | ".svelte"
    )
}

fn is_doc_or_img_ext(ext: &str) -> bool {
    matches!(
        ext,
        ".md"
            | ".txt"
            | ".pdf"
            | ".docx"
            | ".csv"
            | ".xlsx"
            | ".png"
            | ".jpg"
            | ".jpeg"
            | ".webp"
            | ".gif"
            | ".bmp"
            | ".svg"
    )
}

fn matches_agent_word(text: &str) -> bool {
    static AGENT_RE: OnceLock<Regex> = OnceLock::new();
    let re = AGENT_RE.get_or_init(|| Regex::new(r"(?i)\bagent(?:$|[：\s:_-])").unwrap());
    for m in re.find_iter(text) {
        let before = &text[..m.start()];
        let before_low = before.to_ascii_lowercase();
        if before_low.ends_with("user-") {
            continue;
        }
        if let Some(last_ch) = before.chars().next_back() {
            if last_ch.is_whitespace() {
                let without_ws = &before[..before.len() - last_ch.len_utf8()];
                if without_ws.to_ascii_lowercase().ends_with("user") {
                    continue;
                }
            }
        }
        return true;
    }
    false
}

fn match_kw_rule(dom: &str, text: &str) -> bool {
    static RE_AI: OnceLock<Regex> = OnceLock::new();
    static RE_WEB: OnceLock<Regex> = OnceLock::new();
    static RE_BACK: OnceLock<Regex> = OnceLock::new();
    static RE_APP: OnceLock<Regex> = OnceLock::new();
    static RE_SYS: OnceLock<Regex> = OnceLock::new();
    static RE_AUTO: OnceLock<Regex> = OnceLock::new();
    static RE_MEDIA: OnceLock<Regex> = OnceLock::new();
    static RE_RES: OnceLock<Regex> = OnceLock::new();

    match dom {
        "ai_agent" => {
            let re = RE_AI.get_or_init(|| {
                Regex::new(r"(?i)(?:\bmcp\b|\bllm\b|\brag\b|\blangchain\b|\bopenai\b|\banthropic\b|antigravity\s*插件|智能体|大模型|子代理|quota-matrix|token-heatmap|conversation-monitor|conversation-renamer)").unwrap()
            });
            re.is_match(text) || matches_agent_word(text)
        }
        "web_ui" => RE_WEB
            .get_or_init(|| {
                Regex::new(r"(?i)(?:\breact\b|\bvue\b|\bnextjs\b|\btailwind\b|browser\s*extension|tampermonkey|浏览器扩展|油猴|前端|网页优化|界面美化|海报设计|排版|字体优化|landing\s*page)").unwrap()
            })
            .is_match(text),
        "backend_api" => RE_BACK
            .get_or_init(|| {
                Regex::new(r"(?i)(?:\bfastapi\b|\bdjango\b|\bflask\b|spring\s*boot|\bpostgres(?:ql)?\b|\bsqlite\b|\bredis\b|\bgraphql\b|\bgrpc\b|microservice|backend\s*api|后端|接口|数据库|交易所|\bbinance\b|\bokx\b|行情|监控.*连接)").unwrap()
            })
            .is_match(text),
        "app_client" => RE_APP
            .get_or_init(|| {
                Regex::new(r"(?i)(?:\bandroid\b|\bflutter\b|\belectron\b|\btauri\b|\bwpf\b|\bwinui\b|\bapk\b|移动端|桌面端|桌面工具|文件解锁|手环|compose)").unwrap()
            })
            .is_match(text),
        "sys_game" => RE_SYS
            .get_or_init(|| {
                Regex::new(r"(?i)(?:\bunity\b|\bunreal\b|\bgodot\b|\bshader\b|\bbepinex\b|\bghidra\b|\bfrida\b|reverse\s*engineer|\brea\b\s*分析|游戏引擎|游戏|模组|\bmod\b|\bmods\b|联机补丁|线上联机|刷图|反编译|逆向|加密.*分析|固件|驱动)").unwrap()
            })
            .is_match(text),
        "auto_script" => RE_AUTO
            .get_or_init(|| {
                Regex::new(r"(?i)(?:\bplaywright\b|\bselenium\b|\bscrapy\b|\bcrawler\b|\bscraper\b|singlefile|爬虫|数据抓取|页面抓取|解析下载|自动下载|自动上传|自动化|推送|清理|patcher|连接问题|故障排除|权限|部署|安装|发布\s*v\d|telegram|clash)").unwrap()
            })
            .is_match(text),
        "media_create" => RE_MEDIA
            .get_or_init(|| {
                Regex::new(r"(?i)(?:\bffmpeg\b|\bffprobe\b|\bwhisper\b|\bvoicebox\b|capcut|jianying|resolve|视频剪辑|自动剪辑|视频压缩|视频生成|音频|配音|拼豆|pixel\s*art|生图|台词)").unwrap()
            })
            .is_match(text),
        "research_doc" => RE_RES
            .get_or_init(|| {
                Regex::new(r"(?i)(?:盈利分析|财报|分析报告|时间表|回忆|攻略|复盘分析|深度.*分析|pdf\s*生成|限制问题|怎么把|介绍一下|是什么|值得买|推荐)").unwrap()
            })
            .is_match(text),
        _ => false,
    }
}

const KW_DOMAINS: &[(&str, i64)] = &[
    ("ai_agent", 48),
    ("web_ui", 46),
    ("backend_api", 44),
    ("app_client", 48),
    ("sys_game", 48),
    ("auto_script", 44),
    ("media_create", 50),
    ("research_doc", 42),
];

fn cmd_map(bin_low: &str) -> Option<(&'static str, i64, &'static str)> {
    Some(match bin_low {
        "ffmpeg" => ("media_create", 58, "FFmpeg"),
        "ffprobe" => ("media_create", 50, "FFprobe"),
        "adb" => ("app_client", 54, "ADB"),
        "playwright" => ("auto_script", 50, "Playwright"),
        "docker" => ("auto_script", 34, "Docker"),
        "curl" => ("auto_script", 24, "cURL"),
        "pytest" => ("backend_api", 16, "Pytest"),
        "go" => ("backend_api", 32, "Go"),
        "cargo" => ("sys_game", 18, "Cargo"),
        "git" => ("auto_script", 14, "Git"),
        _ => return None,
    })
}

fn match_mcp_map(srv_n: &str) -> Option<(&'static str, i64, &'static str)> {
    static MCP_RULES: OnceLock<Vec<(Regex, &'static str, i64, &'static str)>> = OnceLock::new();
    let rules = MCP_RULES.get_or_init(|| {
        vec![
            (Regex::new(r"(?i)(?:capcut|jianying|resolve|davinci)").unwrap(), "media_create", 68, "剪辑工作流 MCP"),
            (Regex::new(r"(?i)(?:chrome-devtools|puppeteer|playwright)").unwrap(), "web_ui", 42, "DevTools 调试"),
            (Regex::new(r"(?i)^android").unwrap(), "app_client", 62, "Android MCP"),
            (Regex::new(r"(?i)(?:netlify|vercel|cloudflare)").unwrap(), "web_ui", 40, "Web 云部署"),
            (Regex::new(r"(?i)^okx|clawby").unwrap(), "backend_api", 50, "链上数据 MCP"),
            (Regex::new(r"(?i)^rea$|reverse").unwrap(), "sys_game", 58, "逆向分析引擎"),
            (Regex::new(r"(?i)(?:quota-matrix|token-heatmap|conversation-)").unwrap(), "ai_agent", 56, "Agent 插件 MCP"),
        ]
    });
    for (pat, dom, pts, tag) in rules {
        if pat.is_match(srv_n) {
            return Some((*dom, *pts, *tag));
        }
    }
    None
}

fn is_global_skill_or_meta_path(path_str: &str) -> bool {
    let norm_slash = path_str.replace('\\', "/").to_lowercase();
    norm_slash.contains("/.gemini/")
        || norm_slash.contains("/.agents/skills/")
        || norm_slash.contains("/.claude/skills/")
        || norm_slash.contains("/.system_generated/")
}

fn is_generic_parent(bn: &str) -> bool {
    matches!(
        bn,
        "users" | "administrator" | "desktop" | "documents" | "downloads" | "temp" | "tmp" | "work" | "plugins"
    )
}

fn common_path_strs(paths: &[PathBuf]) -> PathBuf {
    if paths.is_empty() {
        return PathBuf::new();
    }
    let mut comps_list: Vec<Vec<std::path::Component<'_>>> = Vec::with_capacity(paths.len());
    for p in paths {
        comps_list.push(p.components().collect());
    }
    let min_len = comps_list.iter().map(|c| c.len()).min().unwrap_or(0);
    let mut out = PathBuf::new();
    for i in 0..min_len {
        let first = comps_list[0][i];
        let eq = comps_list.iter().all(|c| {
            if cfg!(windows) {
                c[i].as_os_str()
                    .to_string_lossy()
                    .eq_ignore_ascii_case(&first.as_os_str().to_string_lossy())
            } else {
                c[i] == first
            }
        });
        if eq {
            out.push(first.as_os_str());
        } else {
            break;
        }
    }
    out
}

fn tight_touched_dir_typed(file_rw: &AHashMap<String, FileRwRow>) -> (String, AHashSet<String>) {
    let mut write_dirs: AHashMap<String, i64> = AHashMap::new();
    let mut read_dirs: AHashMap<String, i64> = AHashMap::new();
    let mut written_dirs_exact: AHashSet<String> = AHashSet::new();

    for (fk, frw) in file_rw {
        let raw_p = if !frw.sample_path.is_empty() {
            frw.sample_path.as_str()
        } else {
            fk.as_str()
        };
        if raw_p.is_empty() || (!raw_p.contains(':') && !raw_p.starts_with('/')) {
            continue;
        }
        let norm = normalize_win_or_unix_path(raw_p);
        let ext = if !frw.ext.is_empty() {
            frw.ext.to_ascii_lowercase()
        } else {
            Path::new(&norm)
                .extension()
                .and_then(|e| e.to_str())
                .map(|e| format!(".{}", e.to_ascii_lowercase()))
                .unwrap_or_default()
        };
        if !is_code_ext(&ext)
            && !matches!(
                ext.as_str(),
                ".json" | ".toml" | ".yaml" | ".yml" | ".xml" | ".csproj"
            )
        {
            continue;
        }
        let Some(parent) = Path::new(&norm).parent() else {
            continue;
        };
        if !cached_is_dir(parent) {
            continue;
        }
        let d_str = parent.to_string_lossy().to_string();
        if frw.writes > 0 {
            *write_dirs.entry(d_str.clone()).or_insert(0) += frw.writes;
            written_dirs_exact.insert(d_str);
        } else if !is_global_skill_or_meta_path(&norm) {
            *read_dirs.entry(d_str).or_insert(0) += 1;
        }
    }

    let cand_dirs = if write_dirs.is_empty() {
        &read_dirs
    } else {
        &write_dirs
    };
    if cand_dirs.is_empty() {
        return (String::new(), written_dirs_exact);
    }

    let dom_d = cand_dirs
        .iter()
        .max_by_key(|kv| *kv.1)
        .map(|(k, _)| k.clone())
        .unwrap_or_default();

    let dirs_list: Vec<PathBuf> = cand_dirs.keys().map(PathBuf::from).collect();
    let common_pb = common_path_strs(&dirs_list);
    let common = if common_pb.as_os_str().is_empty() {
        dom_d.clone()
    } else {
        common_pb.to_string_lossy().to_string()
    };

    let bn = common
        .replace('\\', "/")
        .rsplit('/')
        .next()
        .unwrap_or("")
        .to_lowercase();
    if common.len() <= 4 || is_generic_parent(&bn) {
        if let Some(p1_pb) = Path::new(&dom_d).parent() {
            let p1 = p1_pb.to_string_lossy().to_string();
            let p1_bn = p1
                .replace('\\', "/")
                .rsplit('/')
                .next()
                .unwrap_or("")
                .to_lowercase();
            if !p1.is_empty() && p1 != common && !is_generic_parent(&p1_bn) {
                return (p1, written_dirs_exact);
            }
        }
        return (dom_d, written_dirs_exact);
    }
    (common, written_dirs_exact)
}

fn tight_touched_dir(file_rw: &HashMap<String, Value>) -> (String, HashSet<String>) {
    let mut write_dirs: HashMap<String, i64> = HashMap::new();
    let mut read_dirs: HashMap<String, i64> = HashMap::new();
    let mut written_dirs_exact: HashSet<String> = HashSet::new();

    for (fk, frw) in file_rw {
        let Some(arr) = frw.as_array() else {
            continue;
        };
        let raw_p = arr
            .get(5)
            .and_then(|v| v.as_str())
            .filter(|s| !s.is_empty())
            .unwrap_or(fk.as_str());
        if raw_p.is_empty() || (!raw_p.contains(':') && !raw_p.starts_with('/')) {
            continue;
        }
        let norm = normalize_win_or_unix_path(raw_p);
        let ext = arr
            .get(2)
            .and_then(|v| v.as_str())
            .filter(|s| !s.is_empty())
            .map(|s| s.to_lowercase())
            .unwrap_or_else(|| {
                Path::new(&norm)
                    .extension()
                    .and_then(|e| e.to_str())
                    .map(|e| format!(".{}", e.to_lowercase()))
                    .unwrap_or_default()
            });
        if !is_code_ext(&ext) && !matches!(ext.as_str(), ".json" | ".toml" | ".yaml" | ".yml" | ".xml" | ".csproj") {
            continue;
        }
        let Some(parent) = Path::new(&norm).parent() else {
            continue;
        };
        if !cached_is_dir(parent) {
            continue;
        }
        let d_str = parent.to_string_lossy().to_string();
        let w_cnt = arr.get(1).and_then(|v| v.as_i64()).unwrap_or(0);
        if w_cnt > 0 {
            *write_dirs.entry(d_str.clone()).or_insert(0) += w_cnt;
            written_dirs_exact.insert(d_str);
        } else if !is_global_skill_or_meta_path(&norm) {
            *read_dirs.entry(d_str).or_insert(0) += 1;
        }
    }

    let cand_dirs = if write_dirs.is_empty() {
        &read_dirs
    } else {
        &write_dirs
    };
    if cand_dirs.is_empty() {
        return (String::new(), written_dirs_exact);
    }

    let dom_d = cand_dirs
        .iter()
        .max_by_key(|kv| *kv.1)
        .map(|(k, _)| k.clone())
        .unwrap_or_default();

    let dirs_list: Vec<PathBuf> = cand_dirs.keys().map(PathBuf::from).collect();
    let common_pb = common_path_strs(&dirs_list);
    let common = if common_pb.as_os_str().is_empty() {
        dom_d.clone()
    } else {
        common_pb.to_string_lossy().to_string()
    };

    let bn = common
        .replace('\\', "/")
        .rsplit('/')
        .next()
        .unwrap_or("")
        .to_lowercase();
    if common.len() <= 4 || is_generic_parent(&bn) {
        if let Some(p1_pb) = Path::new(&dom_d).parent() {
            let p1 = p1_pb.to_string_lossy().to_string();
            let p1_bn = p1
                .replace('\\', "/")
                .rsplit('/')
                .next()
                .unwrap_or("")
                .to_lowercase();
            if !p1.is_empty() && p1 != common && !is_generic_parent(&p1_bn) {
                return (p1, written_dirs_exact);
            }
        }
        return (dom_d, written_dirs_exact);
    }
    (common, written_dirs_exact)
}

fn read_head(path: &Path, limit: usize) -> String {
    let Ok(mut f) = File::open(path) else {
        return String::new();
    };
    let mut buf = vec![0u8; limit];
    let n = f.read(&mut buf).unwrap_or(0);
    String::from_utf8_lossy(&buf[..n]).to_string()
}

fn scan_dir_manifests_for_conv(
    root_dir: &str,
    touched_exts: &HashSet<String>,
    touched_basenames: &HashSet<String>,
    exts_counts: &HashMap<String, i64>,
) -> (HashMap<&'static str, i64>, Vec<String>) {
    if root_dir.is_empty() {
        return (HashMap::new(), Vec::new());
    }
    let root_path = Path::new(root_dir);
    let Ok(st) = fs::metadata(root_path) else {
        return (HashMap::new(), Vec::new());
    };
    if !st.is_dir() {
        return (HashMap::new(), Vec::new());
    }
    let dir_mt = mtime_f64(&st);

    let cached_facts = if let Ok(g) = mem_cache().lock() {
        g.dir_mf_v2
            .get(root_path)
            .filter(|c| (c.dir_mtime - dir_mt).abs() < 1e-9)
            .map(|c| c.facts.clone())
    } else {
        None
    };

    let facts = if let Some(f) = cached_facts {
        f
    } else {
        let mut facts = Vec::new();
        let mut scan_dirs = vec![root_path.to_path_buf()];
        if let Ok(rd) = fs::read_dir(root_path) {
            for entry in rd.flatten() {
                if entry.file_type().is_ok_and(|t| t.is_dir()) {
                    let name = entry.file_name().to_string_lossy().to_string();
                    let name_low = name.to_lowercase();
                    if !is_skip_subdir(&name_low) && !name.starts_with('.') {
                        scan_dirs.push(entry.path());
                        if scan_dirs.len() >= 8 {
                            break;
                        }
                    }
                }
            }
        }

        for dp in &scan_dirs {
            let w = if dp == root_path { 1.0f64 } else { 0.72f64 };
            let r_pts = |pts: i64| -> i64 { ((pts as f64) * w).round() as i64 };

            // Single read_dir syscall per directory replaces ~18 individual stat/.is_file() syscalls!
            let mut files_low: AHashMap<String, PathBuf> = AHashMap::new();
            let mut has_claude_plugin_dir = false;
            let mut has_app_dir = false;
            if let Ok(rd) = fs::read_dir(dp) {
                for entry in rd.flatten() {
                    let fname = entry.file_name().to_string_lossy().to_lowercase();
                    let Ok(ft) = entry.file_type() else {
                        continue;
                    };
                    if ft.is_dir() {
                        if fname == ".claude-plugin" {
                            has_claude_plugin_dir = true;
                        } else if fname == "app" {
                            has_app_dir = true;
                        }
                    } else if ft.is_file() {
                        files_low.insert(fname, entry.path());
                    }
                }
            }

            if files_low.contains_key("plugin.json")
                || files_low.contains_key("mcp_config.json")
                || files_low.contains_key("skill.md")
                || (has_claude_plugin_dir && dp.join(".claude-plugin/plugin.json").is_file())
            {
                facts.push(("plug", "ai_agent", r_pts(74), "Plugin/MCP"));
            }

            if let Some(mf_p) = files_low.get("manifest.json") {
                if let Ok(Value::Object(mj)) = serde_json::from_str::<Value>(&read_head(mf_p, 6144)) {
                    if mj.contains_key("manifest_version") || mj.contains_key("content_scripts") {
                        facts.push(("js", "web_ui", r_pts(78), "Browser Extension"));
                    }
                }
            }

            if let Some(pkg_p) = files_low.get("package.json") {
                let pkg = serde_json::from_str::<Value>(&read_head(pkg_p, 10240)).unwrap_or(Value::Null);
                let mut deps = AHashSet::new();
                if let Some(obj) = pkg.as_object() {
                    for dk in ["dependencies", "devDependencies"] {
                        if let Some(Value::Object(sub)) = obj.get(dk) {
                            for k in sub.keys() {
                                deps.insert(k.to_lowercase());
                            }
                        }
                    }
                }
                let js_specs = [
                    ("@modelcontextprotocol", "ai_agent", 76, "MCP SDK"),
                    ("openai", "ai_agent", 70, "OpenAI SDK"),
                    ("langchain", "ai_agent", 70, "LangChain"),
                    ("electron", "app_client", 78, "Electron"),
                    ("tauri", "app_client", 78, "Tauri"),
                    ("react-native", "app_client", 78, "React Native"),
                    ("playwright", "auto_script", 68, "Playwright"),
                    ("react", "web_ui", 74, "React"),
                    ("vue", "web_ui", 74, "Vue"),
                    ("next", "web_ui", 74, "Next.js"),
                    ("svelte", "web_ui", 74, "Svelte"),
                    ("three", "web_ui", 64, "Three.js"),
                    ("vite", "web_ui", 44, "Vite"),
                    ("express", "backend_api", 68, "Express"),
                    ("@nestjs", "backend_api", 74, "NestJS"),
                    ("hono", "backend_api", 68, "Hono"),
                ];
                for (kw, dom, pts, tag) in js_specs {
                    if deps.iter().any(|d| {
                        d == kw
                            || (d.len() > kw.len()
                                && d.starts_with(kw)
                                && matches!(d.as_bytes()[kw.len()], b'/' | b'-'))
                    }) {
                        facts.push(("js", dom, r_pts(pts), tag));
                    }
                }
            }

            for pymf in ["pyproject.toml", "requirements.txt"] {
                let Some(fp) = files_low.get(pymf) else {
                    continue;
                };
                let low = read_head(fp, 8192).to_lowercase();
                let py_specs = [
                    ("fastmcp", "ai_agent", 76, "FastMCP"),
                    ("openai", "ai_agent", 68, "OpenAI"),
                    ("langchain", "ai_agent", 70, "LangChain"),
                    ("torch", "ai_agent", 66, "PyTorch"),
                    ("opencv", "media_create", 68, "OpenCV"),
                    ("moviepy", "media_create", 72, "MoviePy"),
                    ("whisper", "media_create", 68, "Whisper"),
                    ("pillow", "media_create", 40, "Pillow"),
                    ("playwright", "auto_script", 66, "Playwright"),
                    ("scrapling", "auto_script", 70, "Scrapling"),
                    ("scrapy", "auto_script", 70, "Scrapy"),
                    ("fastapi", "backend_api", 74, "FastAPI"),
                    ("django", "backend_api", 74, "Django"),
                    ("flask", "backend_api", 68, "Flask"),
                    ("sqlalchemy", "backend_api", 64, "SQLAlchemy"),
                    ("ccxt", "backend_api", 68, "CCXT"),
                ];
                for (lib, dom, pts, tag) in py_specs {
                    if ascii_word_contains(&low, lib) {
                        facts.push(("py", dom, r_pts(pts), tag));
                    }
                }
            }

            if let Some(pom) = files_low.get("pom.xml") {
                let p_low = read_head(pom, 6144).to_lowercase();
                if p_low.contains("spring") {
                    facts.push(("jvm", "backend_api", r_pts(82), "Spring/Java"));
                } else {
                    facts.push(("jvm", "backend_api", r_pts(62), "Java"));
                }
            }

            let mut gradle_paths: Vec<PathBuf> = Vec::new();
            for gr in ["build.gradle", "build.gradle.kts"] {
                if let Some(gp) = files_low.get(gr) {
                    gradle_paths.push(gp.clone());
                }
            }
            if has_app_dir {
                for gr in ["app/build.gradle", "app/build.gradle.kts"] {
                    let gp = dp.join(gr);
                    if gp.is_file() {
                        gradle_paths.push(gp);
                    }
                }
            }
            for gp in gradle_paths {
                let gl = read_head(&gp, 6144).to_lowercase();
                if gl.contains("com.android") || gl.contains("androidx") {
                    facts.push(("mob", "app_client", r_pts(82), "Android"));
                } else if gl.contains("springframework") || gl.contains("io.ktor") {
                    facts.push(("jvm", "backend_api", r_pts(80), "Spring/Ktor"));
                }
            }
            if files_low.contains_key("pubspec.yaml") {
                facts.push(("mob", "app_client", r_pts(82), "Flutter"));
            }
            if files_low.contains_key("go.mod") {
                facts.push(("go", "backend_api", r_pts(76), "Go"));
            }
            if let Some(cargo_p) = files_low.get("cargo.toml") {
                let rl = read_head(cargo_p, 6144).to_lowercase();
                if rl.contains("tauri") || rl.contains("egui") {
                    facts.push(("rs", "app_client", r_pts(76), "Rust GUI"));
                } else if rl.contains("axum") || rl.contains("actix-web") {
                    facts.push(("rs", "backend_api", r_pts(76), "Rust API"));
                } else {
                    facts.push(("rs", "sys_game", r_pts(62), "Rust"));
                }
            }
            if files_low.contains_key("cmakelists.txt") || files_low.contains_key("platformio.ini") {
                facts.push(("cpp", "sys_game", r_pts(76), "C/C++"));
            }
            for (fl, fpath) in &files_low {
                if fl.ends_with(".uproject") {
                    facts.push(("cs", "sys_game", r_pts(84), "Unreal"));
                    break;
                }
                if fl.ends_with(".csproj") {
                    let cl = read_head(fpath, 6144).to_lowercase();
                    if ["unityengine", "bepinex", "melonloader", "godot", "assembly-csharp", "0harmony", "monomod"]
                        .iter()
                        .any(|k| cl.contains(k))
                    {
                        facts.push(("cs", "sys_game", r_pts(80), ".NET Game/Mod"));
                    } else if cl.contains("microsoft.net.sdk.web") || cl.contains("aspnetcore") {
                        facts.push(("cs", "backend_api", r_pts(76), "ASP.NET"));
                    } else {
                        facts.push(("cs", "app_client", r_pts(72), ".NET Desktop"));
                    }
                    break;
                }
            }
        }

        if let Ok(mut g) = mem_cache().lock() {
            if g.dir_mf_v2.len() >= 512 {
                g.dir_mf_v2.clear();
            }
            g.dir_mf_v2.insert(
                root_path.to_path_buf(),
                CachedManifestSignals {
                    dir_mtime: dir_mt,
                    facts: facts.clone(),
                },
            );
            g.dir_mf_dirty = true;
        }
        facts
    };

    let has_js = touched_exts.iter().any(|e| {
        matches!(
            e.as_str(),
            ".js" | ".mjs" | ".cjs" | ".jsx" | ".ts" | ".tsx" | ".vue" | ".svelte" | ".html" | ".css" | ".json"
        )
    });
    let has_py = touched_exts.contains(".py");
    let has_jvm = touched_exts.iter().any(|e| matches!(e.as_str(), ".java" | ".kt" | ".kts"));
    let has_mob = touched_exts
        .iter()
        .any(|e| matches!(e.as_str(), ".kt" | ".kts" | ".dart" | ".swift" | ".xml"));
    let has_go = touched_exts.contains(".go");
    let has_rs = touched_exts.contains(".rs");
    let has_cpp = touched_exts
        .iter()
        .any(|e| matches!(e.as_str(), ".c" | ".cpp" | ".h" | ".hpp"));
    let has_cs = touched_exts
        .iter()
        .any(|e| matches!(e.as_str(), ".cs" | ".csproj" | ".lua"));
    let has_plug_file = touched_basenames
        .iter()
        .any(|b| matches!(b.as_str(), "plugin.json" | "mcp_config.json" | "skill.md"));

    let tot_code_ops: i64 = exts_counts
        .iter()
        .filter(|(k, _)| is_code_ext(k))
        .map(|(_, v)| *v)
        .sum::<i64>()
        .max(1);
    let js_sum: i64 = [".js", ".mjs", ".cjs", ".jsx", ".ts", ".tsx", ".vue", ".svelte", ".html", ".css", ".scss"]
        .iter()
        .map(|k| *exts_counts.get(*k).unwrap_or(&0))
        .sum();
    let py_sum = *exts_counts.get(".py").unwrap_or(&0);
    let cs_sum = *exts_counts.get(".cs").unwrap_or(&0) + *exts_counts.get(".lua").unwrap_or(&0);
    let js_share = js_sum as f64 / tot_code_ops as f64;
    let py_share = py_sum as f64 / tot_code_ops as f64;
    let cs_share = cs_sum as f64 / tot_code_ops as f64;

    let mut scores: HashMap<&'static str, i64> = HashMap::new();
    let mut tags: Vec<String> = Vec::new();
    for (kind, dom, pts, tag) in facts {
        let is_allowed = match kind {
            "plug" => has_plug_file || has_py || has_js,
            "js" => has_js,
            "py" => has_py,
            "jvm" => has_jvm,
            "mob" => has_mob,
            "go" => has_go,
            "rs" => has_rs,
            "cpp" => has_cpp,
            "cs" => has_cs,
            _ => false,
        };
        if !is_allowed {
            continue;
        }
        let mult = match kind {
            "js" => if js_share >= 0.25 { 1.0 } else { 0.40 },
            "py" => if py_share >= 0.25 { 1.0 } else { 0.45 },
            "cs" => if cs_share >= 0.25 { 1.0 } else { 0.50 },
            _ => 1.0,
        };
        let adj = ((pts as f64) * mult).round() as i64;
        *scores.entry(dom).or_insert(0) += adj.max(12);
        if mult >= 0.5 && !tags.iter().any(|t| t == tag) {
            tags.push(tag.to_string());
        }
    }
    tags.truncate(4);
    (scores, tags)
}

fn read_i64_map(v: Option<&Value>) -> HashMap<String, i64> {
    let mut out = HashMap::new();
    if let Some(Value::Object(obj)) = v {
        for (k, val) in obj {
            if let Some(n) = val.as_i64().or_else(|| val.as_f64().map(|f| f as i64)) {
                out.insert(k.clone(), n);
            }
        }
    }
    out
}

pub struct ConvEvidenceTyped<'a> {
    pub exts: &'a AHashMap<String, i64>,
    pub write_exts: &'a AHashMap<String, i64>,
    pub mcps: &'a AHashMap<String, i64>,
    pub cmds: &'a AHashMap<String, i64>,
    pub tools: &'a AHashMap<String, i64>,
    pub file_rw: &'a AHashMap<String, FileRwRow>,
    pub first_prompt: &'a str,
    pub calls: i64,
}

pub fn classify_conversation_domain_typed(
    title: &str,
    ev: &ConvEvidenceTyped<'_>,
    manual_tag: &str,
) -> Value {
    let manual_clean = manual_tag.trim();
    let exts_std: HashMap<String, i64> = ev.exts.iter().map(|(k, &v)| (k.clone(), v)).collect();
    let touched_exts: HashSet<String> = ev
        .exts
        .iter()
        .filter(|(_, &v)| v > 0)
        .map(|(k, _)| k.to_lowercase())
        .collect();
    let touched_names: HashSet<String> = ev
        .file_rw
        .values()
        .filter(|r| !r.basename.is_empty())
        .map(|r| r.basename.to_lowercase())
        .collect();

    let (mut tight_dir, written_dirs) = tight_touched_dir_typed(ev.file_rw);
    if is_global_skill_or_meta_path(&tight_dir) && written_dirs.is_empty() {
        tight_dir.clear();
    }

    let has_kt_dom: i64 = [".kt", ".kts", ".dart", ".swift"]
        .iter()
        .map(|k| *ev.exts.get(*k).unwrap_or(&0))
        .sum::<i64>();
    let (mut mf_scores, mut mf_tags) =
        scan_dir_manifests_for_conv(&tight_dir, &touched_exts, &touched_names, &exts_std);
    if mf_scores.contains_key("ai_agent")
        && has_kt_dom >= 10
        && !mf_tags.iter().any(|t| t.contains("MCP") && t != "Plugin/MCP")
    {
        let cur = *mf_scores.get("ai_agent").unwrap_or(&0);
        mf_scores.insert("ai_agent", (cur - 50).max(0));
        mf_tags.retain(|t| t != "Plugin/MCP");
    }

    let mut scores: HashMap<&'static str, i64> = mf_scores.clone();
    let mut tech_weights: HashMap<String, f64> =
        mf_tags.iter().map(|t| (t.clone(), 500.0)).collect();
    for (ext_k, &cnt) in ev.exts {
        if cnt > 0 {
            if let Some((ln, _)) = ext_lang(ext_k) {
                if !matches!(ln, "JSON" | "Markdown" | "SVG") {
                    *tech_weights.entry(ln.to_string()).or_insert(0.0) += cnt as f64;
                }
            }
        }
    }

    fn add_score(scores: &mut HashMap<&'static str, i64>, dom: &'static str, pts: i64) {
        *scores.entry(dom).or_insert(0) += pts;
    }

    let w_code: i64 = ev
        .write_exts
        .iter()
        .filter(|(k, _)| is_code_ext(k))
        .map(|(_, v)| *v)
        .sum();
    let t_code: i64 = ev
        .exts
        .iter()
        .filter(|(k, _)| is_code_ext(k))
        .map(|(_, v)| *v)
        .sum();
    let t_ui: i64 = ev
        .exts
        .iter()
        .filter(|(k, _)| is_ui_ext(k))
        .map(|(_, v)| *v)
        .sum();
    let w_ui: i64 = ev
        .write_exts
        .iter()
        .filter(|(k, _)| is_ui_ext(k))
        .map(|(_, v)| *v)
        .sum();
    let t_doc_img: i64 = ev
        .exts
        .iter()
        .filter(|(k, _)| is_doc_or_img_ext(k))
        .map(|(_, v)| *v)
        .sum();

    let web_c = *ev.tools.get("search_web").unwrap_or(&0)
        + *ev.tools.get("read_url_content").unwrap_or(&0);
    let read_c: i64 = ["read_file", "view_file", "view_file_outline"]
        .iter()
        .map(|k| *ev.tools.get(*k).unwrap_or(&0))
        .sum();
    let write_c: i64 = [
        "edit_file",
        "write_file",
        "write_to_file",
        "replace_file_content",
        "multi_replace_file_content",
    ]
    .iter()
    .map(|k| *ev.tools.get(*k).unwrap_or(&0))
    .sum();
    let cmd_c = *ev.tools.get("run_command").unwrap_or(&0);
    let mcp_c = *ev.tools.get("call_mcp_tool").unwrap_or(&0);
    let sub_c = *ev.tools.get("invoke_subagent").unwrap_or(&0);
    let img_c = *ev.tools.get("generate_image").unwrap_or(&0);
    let browser_c = *ev.tools.get("webview_browser").unwrap_or(&0)
        + ev.tools
            .iter()
            .filter(|(k, _)| k.starts_with("browser_"))
            .map(|(_, v)| *v)
            .sum::<i64>();
    let tot_t: i64 = ev.tools.values().copied().sum::<i64>().max(1);

    if write_c == 0 && t_code <= 2 && img_c == 0 {
        if web_c >= 1 || read_c >= 2 || ev.calls <= 8 {
            add_score(&mut scores, "research_doc", 64);
        }
    } else if (web_c >= 5 && (web_c as f64 / tot_t as f64) >= 0.12 && write_c <= 5)
        || (t_doc_img >= 6 && w_code <= 4 && mf_scores.is_empty())
    {
        add_score(&mut scores, "research_doc", 56);
    }

    let ui_fw_c = *ev.exts.get(".tsx").unwrap_or(&0)
        + *ev.exts.get(".jsx").unwrap_or(&0)
        + *ev.exts.get(".vue").unwrap_or(&0)
        + *ev.exts.get(".svelte").unwrap_or(&0);
    if ui_fw_c >= 4 {
        add_score(&mut scores, "web_ui", 56);
    } else if (w_ui >= 2 || t_ui >= 8) && (t_ui as f64 / t_code.max(1) as f64) >= 0.20 {
        add_score(&mut scores, "web_ui", 46);
    }
    if browser_c >= 5 && w_ui >= 1 {
        add_score(&mut scores, "web_ui", 28);
    }

    let kt_c = *ev.exts.get(".kt").unwrap_or(&0)
        + *ev.exts.get(".kts").unwrap_or(&0)
        + *ev.exts.get(".dart").unwrap_or(&0)
        + *ev.exts.get(".swift").unwrap_or(&0);
    if kt_c >= 5 && !mf_scores.contains_key("backend_api") {
        add_score(&mut scores, "app_client", 60);
    }
    if *ev.exts.get(".cs").unwrap_or(&0) >= 6
        && !mf_scores.contains_key("sys_game")
        && !mf_scores.contains_key("backend_api")
    {
        add_score(&mut scores, "app_client", 46);
    }

    if *ev.exts.get(".lua").unwrap_or(&0) >= 4
        || (*ev.exts.get(".c").unwrap_or(&0)
            + *ev.exts.get(".cpp").unwrap_or(&0)
            + *ev.exts.get(".h").unwrap_or(&0))
            >= 6
    {
        add_score(&mut scores, "sys_game", 58);
    }

    if (*ev.exts.get(".go").unwrap_or(&0)
        + *ev.exts.get(".java").unwrap_or(&0)
        + *ev.exts.get(".sql").unwrap_or(&0)
        + *ev.exts.get(".proto").unwrap_or(&0))
        >= 5
    {
        add_score(&mut scores, "backend_api", 54);
    }

    let tot_cmds: i64 = ev.cmds.values().copied().sum::<i64>().max(1);
    for (cbin, &cnt) in ev.cmds {
        if cnt <= 0 {
            continue;
        }
        if let Some((dom, base_pts, pub_tag)) = cmd_map(&cbin.to_lowercase()) {
            let share = cnt as f64 / tot_cmds as f64;
            let pts = if cnt >= 3 || share >= 0.08 {
                base_pts
            } else {
                (base_pts / 3).max(12)
            };
            add_score(&mut scores, dom, pts + (cnt / 10).min(14));
            *tech_weights.entry(pub_tag.to_string()).or_insert(0.0) += cnt as f64 * 2.5;
        }
    }

    if cmd_c >= 6
        && (cmd_c as f64 / tot_t as f64) >= 0.45
        && w_code <= 8
        && !scores.contains_key("media_create")
    {
        add_score(&mut scores, "auto_script", 44);
    }

    for (srv_n, &cnt) in ev.mcps {
        if cnt <= 0 {
            continue;
        }
        if let Some((dom, pts, pub_tag)) = match_mcp_map(srv_n) {
            add_score(&mut scores, dom, pts + (cnt * 2).min(15));
            *tech_weights.entry(pub_tag.to_string()).or_insert(0.0) += cnt as f64 * 6.0;
        }
    }
    if (mcp_c >= 6 && (mcp_c as f64 / tot_t as f64) >= 0.12)
        || (sub_c >= 5 && w_code >= 12 && mcp_c >= 2)
    {
        add_score(&mut scores, "ai_agent", 42);
    }
    if img_c >= 1 {
        add_score(&mut scores, "media_create", 52);
    }

    let fp_head: String = ev.first_prompt.chars().take(120).collect();
    for &(dom, base_pts) in KW_DOMAINS {
        if !title.is_empty() && match_kw_rule(dom, title) {
            add_score(&mut scores, dom, base_pts);
        } else if !fp_head.is_empty() && match_kw_rule(dom, &fp_head) {
            add_score(&mut scores, dom, (base_pts / 2).max(22));
        }
    }

    let mut tech_vec: Vec<(String, f64)> = tech_weights.into_iter().collect();
    tech_vec.sort_by(|a, b| {
        b.1.partial_cmp(&a.1)
            .unwrap_or(std::cmp::Ordering::Equal)
            .then_with(|| a.0.cmp(&b.0))
    });
    let tech_tags: Vec<String> = tech_vec.into_iter().take(3).map(|(k, _)| k).collect();

    if !manual_clean.is_empty() {
        if CONV_DOMAIN_DEFS.iter().any(|(k, _, _, _)| *k == manual_clean) {
            let (lbl, col, _) = domain_def(manual_clean);
            return json!({
                "workDomainKey": manual_clean,
                "workDomainLabel": lbl,
                "workDomainColor": col,
                "workTechTags": tech_tags,
                "workConfidence": "high",
                "workConfidenceNote": "人工核准归类",
                "isManualDomain": true,
            });
        }
        let cols = ["#38bdf8", "#3de066", "#a855f7", "#f59e0b", "#f472b6", "#2dd4bf"];
        let col_idx: usize = manual_clean.chars().map(|c| c as usize).sum::<usize>() % cols.len();
        return json!({
            "workDomainKey": format!("custom:{manual_clean}"),
            "workDomainLabel": manual_clean,
            "workDomainColor": cols[col_idx],
            "workTechTags": tech_tags,
            "workConfidence": "high",
            "workConfidenceNote": "自定义领域",
            "isManualDomain": true,
        });
    }

    let mut ranked: Vec<(&'static str, i64)> = scores.into_iter().collect();
    ranked.sort_by(|a, b| b.1.cmp(&a.1).then_with(|| a.0.cmp(b.0)));
    let (mut best_key, best_score) = ranked.first().copied().unwrap_or(("general_dev", 0));
    let second_score = ranked.get(1).map(|x| x.1).unwrap_or(0);
    let margin = best_score - second_score;
    let has_mf = mf_scores.get(best_key).is_some_and(|&v| v >= 35);

    let (conf, note);
    if has_mf && best_score >= 58 {
        conf = "high";
        note = "清单依赖确认";
    } else if best_score >= 62 && margin >= 14 {
        conf = "high";
        note = "强对话信号确认";
    } else if best_score >= 40 && margin >= 6 {
        conf = "medium";
        note = "对话行为匹配";
    } else if write_c == 0 && ev.calls <= 15 {
        best_key = "research_doc";
        conf = "medium";
        note = "问答检索对话";
    } else {
        best_key = "general_dev";
        conf = "low";
        note = "通用混合开发";
    }

    let (lbl, col, _) = domain_def(best_key);
    json!({
        "workDomainKey": best_key,
        "workDomainLabel": lbl,
        "workDomainColor": col,
        "workTechTags": tech_tags,
        "workConfidence": conf,
        "workConfidenceNote": note,
        "isManualDomain": false,
    })
}

pub fn classify_conversation_domain(title: &str, ev: &Value, manual_tag: &str) -> Value {
    let manual_clean = manual_tag.trim();
    let exts = read_i64_map(ev.get("exts"));
    let write_exts = read_i64_map(ev.get("write_exts"));
    let mcps = read_i64_map(ev.get("mcps"));
    let cmds = read_i64_map(ev.get("cmds"));
    let tools = read_i64_map(ev.get("tools"));
    let mut file_rw: HashMap<String, Value> = HashMap::new();
    if let Some(Value::Object(obj)) = ev.get("file_rw") {
        for (k, v) in obj {
            file_rw.insert(k.clone(), v.clone());
        }
    }
    let first_prompt = ev.get("first_prompt").and_then(|v| v.as_str()).unwrap_or("");
    let calls = ev.get("calls").and_then(|v| v.as_i64()).unwrap_or(0);

    let touched_exts: HashSet<String> = exts
        .iter()
        .filter(|(_, &v)| v > 0)
        .map(|(k, _)| k.to_lowercase())
        .collect();
    let touched_names: HashSet<String> = file_rw
        .values()
        .filter_map(|v| v.as_array())
        .filter_map(|a| a.get(3).and_then(|s| s.as_str()))
        .map(|s| s.to_lowercase())
        .collect();

    let (mut tight_dir, written_dirs) = tight_touched_dir(&file_rw);
    if is_global_skill_or_meta_path(&tight_dir) && written_dirs.is_empty() {
        tight_dir.clear();
    }

    let has_kt_dom: i64 = [".kt", ".kts", ".dart", ".swift"]
        .iter()
        .map(|k| *exts.get(*k).unwrap_or(&0))
        .sum::<i64>();
    let (mf_scores_raw, mut mf_tags) =
        scan_dir_manifests_for_conv(&tight_dir, &touched_exts, &touched_names, &exts);
    let mut mf_scores = mf_scores_raw;
    if mf_scores.contains_key("ai_agent")
        && has_kt_dom >= 10
        && !mf_tags.iter().any(|t| t.contains("MCP") && t != "Plugin/MCP")
    {
        let cur = *mf_scores.get("ai_agent").unwrap_or(&0);
        mf_scores.insert("ai_agent", (cur - 50).max(0));
        mf_tags.retain(|t| t != "Plugin/MCP");
    }

    let mut scores: HashMap<&'static str, i64> = mf_scores.clone();
    let mut tech_weights: HashMap<String, f64> = mf_tags
        .iter()
        .map(|t| (t.clone(), 500.0))
        .collect();
    for (ext_k, &cnt) in &exts {
        if cnt > 0 {
            if let Some((ln, _)) = ext_lang(ext_k) {
                if !matches!(ln, "JSON" | "Markdown" | "SVG") {
                    *tech_weights.entry(ln.to_string()).or_insert(0.0) += cnt as f64;
                }
            }
        }
    }

    fn add_score(scores: &mut HashMap<&'static str, i64>, dom: &'static str, pts: i64) {
        *scores.entry(dom).or_insert(0) += pts;
    }

    let w_code: i64 = write_exts
        .iter()
        .filter(|(k, _)| is_code_ext(k))
        .map(|(_, v)| *v)
        .sum();
    let t_code: i64 = exts
        .iter()
        .filter(|(k, _)| is_code_ext(k))
        .map(|(_, v)| *v)
        .sum();
    let t_ui: i64 = exts
        .iter()
        .filter(|(k, _)| is_ui_ext(k))
        .map(|(_, v)| *v)
        .sum();
    let w_ui: i64 = write_exts
        .iter()
        .filter(|(k, _)| is_ui_ext(k))
        .map(|(_, v)| *v)
        .sum();
    let t_doc_img: i64 = exts
        .iter()
        .filter(|(k, _)| is_doc_or_img_ext(k))
        .map(|(_, v)| *v)
        .sum();

    let web_c = *tools.get("search_web").unwrap_or(&0) + *tools.get("read_url_content").unwrap_or(&0);
    let read_c: i64 = ["read_file", "view_file", "view_file_outline"]
        .iter()
        .map(|k| *tools.get(*k).unwrap_or(&0))
        .sum();
    let write_c: i64 = [
        "edit_file",
        "write_file",
        "write_to_file",
        "replace_file_content",
        "multi_replace_file_content",
    ]
    .iter()
    .map(|k| *tools.get(*k).unwrap_or(&0))
    .sum();
    let cmd_c = *tools.get("run_command").unwrap_or(&0);
    let mcp_c = *tools.get("call_mcp_tool").unwrap_or(&0);
    let sub_c = *tools.get("invoke_subagent").unwrap_or(&0);
    let img_c = *tools.get("generate_image").unwrap_or(&0);
    let browser_c = *tools.get("webview_browser").unwrap_or(&0)
        + tools
            .iter()
            .filter(|(k, _)| k.starts_with("browser_"))
            .map(|(_, v)| *v)
            .sum::<i64>();
    let tot_t: i64 = tools.values().copied().sum::<i64>().max(1);

    if write_c == 0 && t_code <= 2 && img_c == 0 {
        if web_c >= 1 || read_c >= 2 || calls <= 8 {
            add_score(&mut scores, "research_doc", 64);
        }
    } else if (web_c >= 5 && (web_c as f64 / tot_t as f64) >= 0.12 && write_c <= 5)
        || (t_doc_img >= 6 && w_code <= 4 && mf_scores.is_empty())
    {
        add_score(&mut scores, "research_doc", 56);
    }

    let ui_fw_c = *exts.get(".tsx").unwrap_or(&0)
        + *exts.get(".jsx").unwrap_or(&0)
        + *exts.get(".vue").unwrap_or(&0)
        + *exts.get(".svelte").unwrap_or(&0);
    if ui_fw_c >= 4 {
        add_score(&mut scores, "web_ui", 56);
    } else if (w_ui >= 2 || t_ui >= 8) && (t_ui as f64 / t_code.max(1) as f64) >= 0.20 {
        add_score(&mut scores, "web_ui", 46);
    }
    if browser_c >= 5 && w_ui >= 1 {
        add_score(&mut scores, "web_ui", 28);
    }

    let kt_c = *exts.get(".kt").unwrap_or(&0)
        + *exts.get(".kts").unwrap_or(&0)
        + *exts.get(".dart").unwrap_or(&0)
        + *exts.get(".swift").unwrap_or(&0);
    if kt_c >= 5 && !mf_scores.contains_key("backend_api") {
        add_score(&mut scores, "app_client", 60);
    }
    if *exts.get(".cs").unwrap_or(&0) >= 6
        && !mf_scores.contains_key("sys_game")
        && !mf_scores.contains_key("backend_api")
    {
        add_score(&mut scores, "app_client", 46);
    }

    if *exts.get(".lua").unwrap_or(&0) >= 4
        || (*exts.get(".c").unwrap_or(&0) + *exts.get(".cpp").unwrap_or(&0) + *exts.get(".h").unwrap_or(&0)) >= 6
    {
        add_score(&mut scores, "sys_game", 58);
    }

    if (*exts.get(".go").unwrap_or(&0)
        + *exts.get(".java").unwrap_or(&0)
        + *exts.get(".sql").unwrap_or(&0)
        + *exts.get(".proto").unwrap_or(&0))
        >= 5
    {
        add_score(&mut scores, "backend_api", 54);
    }

    let tot_cmds: i64 = cmds.values().copied().sum::<i64>().max(1);
    for (cbin, &cnt) in &cmds {
        if cnt <= 0 {
            continue;
        }
        if let Some((dom, base_pts, pub_tag)) = cmd_map(&cbin.to_lowercase()) {
            let share = cnt as f64 / tot_cmds as f64;
            let pts = if cnt >= 3 || share >= 0.08 {
                base_pts
            } else {
                (base_pts / 3).max(12)
            };
            add_score(&mut scores, dom, pts + (cnt / 10).min(14));
            *tech_weights.entry(pub_tag.to_string()).or_insert(0.0) += cnt as f64 * 2.5;
        }
    }

    if cmd_c >= 6 && (cmd_c as f64 / tot_t as f64) >= 0.45 && w_code <= 8 && !scores.contains_key("media_create") {
        add_score(&mut scores, "auto_script", 44);
    }

    for (srv_n, &cnt) in &mcps {
        if cnt <= 0 {
            continue;
        }
        if let Some((dom, pts, pub_tag)) = match_mcp_map(srv_n) {
            add_score(&mut scores, dom, pts + (cnt * 2).min(15));
            *tech_weights.entry(pub_tag.to_string()).or_insert(0.0) += cnt as f64 * 6.0;
        }
    }
    if (mcp_c >= 6 && (mcp_c as f64 / tot_t as f64) >= 0.12)
        || (sub_c >= 5 && w_code >= 12 && mcp_c >= 2)
    {
        add_score(&mut scores, "ai_agent", 42);
    }
    if img_c >= 1 {
        add_score(&mut scores, "media_create", 52);
    }

    let fp_head: String = first_prompt.chars().take(120).collect();
    for &(dom, base_pts) in KW_DOMAINS {
        if !title.is_empty() && match_kw_rule(dom, title) {
            add_score(&mut scores, dom, base_pts);
        } else if !fp_head.is_empty() && match_kw_rule(dom, &fp_head) {
            add_score(&mut scores, dom, (base_pts / 2).max(22));
        }
    }

    let mut tech_vec: Vec<(String, f64)> = tech_weights.into_iter().collect();
    tech_vec.sort_by(|a, b| {
        b.1.partial_cmp(&a.1)
            .unwrap_or(std::cmp::Ordering::Equal)
            .then_with(|| a.0.cmp(&b.0))
    });
    let tech_tags: Vec<String> = tech_vec.into_iter().take(3).map(|(k, _)| k).collect();

    if !manual_clean.is_empty() {
        if CONV_DOMAIN_DEFS.iter().any(|(k, _, _, _)| *k == manual_clean) {
            let (lbl, col, _) = domain_def(manual_clean);
            return json!({
                "workDomainKey": manual_clean,
                "workDomainLabel": lbl,
                "workDomainColor": col,
                "workTechTags": tech_tags,
                "workConfidence": "high",
                "workConfidenceNote": "人工核准归类",
                "isManualDomain": true,
            });
        }
        let cols = ["#38bdf8", "#3de066", "#a855f7", "#f59e0b", "#f472b6", "#2dd4bf"];
        let col_idx: usize = manual_clean.chars().map(|c| c as usize).sum::<usize>() % cols.len();
        return json!({
            "workDomainKey": format!("custom:{manual_clean}"),
            "workDomainLabel": manual_clean,
            "workDomainColor": cols[col_idx],
            "workTechTags": tech_tags,
            "workConfidence": "high",
            "workConfidenceNote": "自定义领域",
            "isManualDomain": true,
        });
    }

    let mut ranked: Vec<(&'static str, i64)> = scores.into_iter().collect();
    ranked.sort_by(|a, b| b.1.cmp(&a.1).then_with(|| a.0.cmp(b.0)));
    let (mut best_key, best_score) = ranked.first().copied().unwrap_or(("general_dev", 0));
    let second_score = ranked.get(1).map(|x| x.1).unwrap_or(0);
    let margin = best_score - second_score;
    let has_mf = mf_scores.get(best_key).is_some_and(|&v| v >= 35);

    let (conf, note);
    if has_mf && best_score >= 58 {
        conf = "high";
        note = "清单依赖确认";
    } else if best_score >= 62 && margin >= 14 {
        conf = "high";
        note = "强对话信号确认";
    } else if best_score >= 40 && margin >= 6 {
        conf = "medium";
        note = "对话行为匹配";
    } else if write_c == 0 && calls <= 15 {
        best_key = "research_doc";
        conf = "medium";
        note = "问答检索对话";
    } else {
        best_key = "general_dev";
        conf = "low";
        note = "通用混合开发";
    }

    let (lbl, col, _) = domain_def(best_key);
    json!({
        "workDomainKey": best_key,
        "workDomainLabel": lbl,
        "workDomainColor": col,
        "workTechTags": tech_tags,
        "workConfidence": conf,
        "workConfidenceNote": note,
        "isManualDomain": false,
    })
}

pub fn aggregate_conversation_domains(conv_rows: &[Value]) -> Vec<Value> {
    struct DomBucket {
        key: String,
        label: String,
        color: String,
        convs: i64,
        calls: i64,
        fresh: i64,
        output: i64,
        high_conf_count: i64,
        tag_weights: HashMap<String, f64>,
    }

    let def_gen = domain_def("general_dev");
    let mut buckets: HashMap<String, DomBucket> = HashMap::new();

    for c in conv_rows {
        let dk = c
            .get("workDomainKey")
            .and_then(|v| v.as_str())
            .filter(|s| !s.is_empty())
            .unwrap_or("general_dev")
            .to_string();
        let bkt = buckets.entry(dk.clone()).or_insert_with(|| DomBucket {
            key: dk,
            label: c
                .get("workDomainLabel")
                .and_then(|v| v.as_str())
                .filter(|s| !s.is_empty())
                .unwrap_or(def_gen.0)
                .to_string(),
            color: c
                .get("workDomainColor")
                .and_then(|v| v.as_str())
                .filter(|s| !s.is_empty())
                .unwrap_or(def_gen.1)
                .to_string(),
            convs: 0,
            calls: 0,
            fresh: 0,
            output: 0,
            high_conf_count: 0,
            tag_weights: HashMap::new(),
        });
        bkt.convs += 1;
        bkt.calls += c.get("calls").and_then(|v| v.as_i64()).unwrap_or(0);
        let c_fresh = c.get("fresh").and_then(|v| v.as_i64()).unwrap_or(0);
        bkt.fresh += c_fresh;
        bkt.output += c.get("output").and_then(|v| v.as_i64()).unwrap_or(0);
        if c.get("workConfidence").and_then(|v| v.as_str()) == Some("high") {
            bkt.high_conf_count += 1;
        }
        if let Some(Value::Array(tags)) = c.get("workTechTags") {
            for (idx_t, tv) in tags.iter().enumerate() {
                if let Some(tname) = tv.as_str() {
                    let wt = ((3 - idx_t as i64).max(1) as f64)
                        * ((c_fresh.max(1) as f64) / 1e6).max(0.2);
                    *bkt.tag_weights.entry(tname.to_string()).or_insert(0.0) += wt;
                }
            }
        }
    }

    let tot_fresh: i64 = buckets.values().map(|b| b.fresh).sum::<i64>().max(1);
    let mut vals: Vec<DomBucket> = buckets.into_values().collect();
    vals.sort_by(|a, b| b.fresh.cmp(&a.fresh).then_with(|| b.convs.cmp(&a.convs)));

    vals.into_iter()
        .map(|b| {
            let mut tw: Vec<(String, f64)> = b.tag_weights.into_iter().collect();
            tw.sort_by(|x, y| {
                y.1.partial_cmp(&x.1)
                    .unwrap_or(std::cmp::Ordering::Equal)
                    .then_with(|| x.0.cmp(&y.0))
            });
            let top_tags: Vec<String> = tw.into_iter().take(3).map(|(k, _)| k).collect();
            let top_summary = top_tags.join(" · ");
            let pct = round_dp((b.fresh as f64 / tot_fresh as f64) * 100.0, 1);
            json!({
                "key": b.key,
                "label": b.label,
                "color": b.color,
                "convs": b.convs,
                "calls": b.calls,
                "fresh": b.fresh,
                "output": b.output,
                "highConfCount": b.high_conf_count,
                "techTags": top_tags,
                "topTechSummary": top_summary,
                "pct": pct,
            })
        })
        .collect()
}
