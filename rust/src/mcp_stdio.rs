use crate::aggregator::{
    collect_heatmap_data, fmt_comma, get_single_session_detail,
};
use crate::constants::{default_app_data_roots, home_dir};
use crate::flipbook_html::save_and_open_flipbook;
use crate::live_sessions::{
    collect_live_sessions_filtered, get_single_session_curve_with_roots,
};
use crate::storage::{get_data_dir, mtime_f64, plugin_root, save_ui_prefs, val_to_i64};
use crate::updater::{apply_plugin_update, boot_version, check_plugin_update};
use crate::weather::handle_world_weather;
use base64::Engine;
use chrono::Local;
use serde_json::{json, Value};
use std::collections::HashMap;
use std::env;
use std::fs;
use std::io::{self, BufRead, Write};
use std::path::{Path, PathBuf};
use std::process::Command;

const PROTOCOL_VERSION: &str = "2025-11-25";

struct ServerCtx {
    data_dir: PathBuf,
    ui_html_path: PathBuf,
    app_uri: String,
    server_version: String,
}

impl ServerCtx {
    fn new(data_dir: Option<&Path>) -> Self {
        let dd = get_data_dir(data_dir);
        let ui_html_path = plugin_root().join("ui").join("app.html");
        let ui_rev = fs::metadata(&ui_html_path)
            .map(|m| mtime_f64(&m) as i64)
            .unwrap_or(1);
        let app_uri = format!("ui://token-heatmap/app-v{ui_rev}.html");
        let server_version = boot_version().to_string();
        Self {
            data_dir: dd,
            ui_html_path,
            app_uri,
            server_version,
        }
    }

    fn stamp_version(&self, mut data: Value) -> Value {
        if !self.server_version.is_empty() {
            if let Some(o) = data.as_object_mut() {
                o.insert("server_version".into(), json!(self.server_version));
            }
        }
        data
    }
}

fn fmt_summary(data: &Value) -> String {
    let s = data.get("summary");
    let t = data.get("tools");
    let lev = data.get("leverage");
    let peak = data.get("peakDay");
    let chrono = data.get("chronotype");

    let gi = |obj: Option<&Value>, k: &str| -> i64 {
        obj.and_then(|o| o.get(k))
            .and_then(|v| v.as_i64().or_else(|| v.as_f64().map(|f| f as i64)))
            .unwrap_or(0)
    };
    let gf = |obj: Option<&Value>, k: &str, d: f64| -> f64 {
        obj.and_then(|o| o.get(k))
            .and_then(|v| v.as_f64().or_else(|| v.as_i64().map(|i| i as f64)))
            .unwrap_or(d)
    };

    let peak_txt = if let Some(pk) = peak.filter(|v| v.is_object()) {
        let dt = pk.get("date").and_then(|v| v.as_str()).unwrap_or("");
        let fr = gi(Some(pk), "fresh");
        format!("{dt} ({} 新消耗)", fmt_comma(fr))
    } else {
        "暂无".to_string()
    };
    let chrono_title = chrono
        .and_then(|c| c.get("title"))
        .and_then(|v| v.as_str())
        .unwrap_or("");

    format!(
        "Token 战绩墙：累计活跃 {} 天（当前连击 {} 天 / 最长 {} 天），共 {} 次交互；生成输出 {} Tokens，总吞吐 {} Tokens（缓存命中 {}% · 源码写入 {} 次 · 编辑命中 {}%）。最肝一天：{}；作息类型：{}。",
        gi(s, "activeDays"),
        gi(s, "currentStreak"),
        gi(s, "longestStreak"),
        fmt_comma(gi(s, "totalCalls")),
        fmt_comma(gi(s, "totalOutput")),
        fmt_comma(gi(s, "totalProcessed")),
        gf(s, "cacheHitRate", 0.0),
        fmt_comma(gi(t, "writes")),
        gf(lev, "editHitRate", 100.0),
        peak_txt,
        chrono_title
    )
}

fn tool_ok(text: String, structured: Value) -> Value {
    json!({
        "content": [{"type": "text", "text": text}],
        "structuredContent": structured,
        "isError": false,
    })
}

fn tool_err(text: String, structured: Option<Value>) -> Value {
    let mut out = json!({
        "content": [{"type": "text", "text": text}],
        "isError": true,
    });
    if let Some(sc) = structured {
        out.as_object_mut().unwrap().insert("structuredContent".into(), sc);
    }
    out
}

fn tools_list(ctx: &ServerCtx) -> Value {
    let pane_meta = json!({
        "ui": {"resourceUri": ctx.app_uri},
        "com.google.antigravity/ui": {
            "entrypoints": [
                {"type": "aux_pane", "title": "Token 热力图"},
                {"type": "global", "title": "Token 热力图"},
            ]
        },
    });
    let app_only = json!({"ui": {"visibility": ["app"]}});

    json!({
        "tools": [
            {
                "name": "open_token_heatmap",
                "title": "打开 Token 热力图与战绩墙",
                "description": "展示 GitHub 风格历史 Token 贡献热力图、连续打卡成就、24 小时作息指纹及纪念战报导出。",
                "inputSchema": {"type": "object", "properties": {}, "additionalProperties": false},
                "_meta": pane_meta,
            },
            {
                "name": "get_heatmap_data",
                "title": "获取热力图最新统计数据",
                "description": "供前端刷新热力图与时间窗筛选统计。",
                "inputSchema": {
                    "type": "object",
                    "properties": {
                        "window_days": {"type": "integer", "default": 0}
                    }
                },
                "_meta": app_only,
            },
            {
                "name": "get_session_detail",
                "title": "按需加载单场对话完整解剖数据",
                "description": "供前端 Command-K 或榜单按需查询任意历史对话详细构成。",
                "inputSchema": {
                    "type": "object",
                    "properties": {
                        "conv_id": {"type": "string"}
                    },
                    "required": ["conv_id"]
                },
                "_meta": app_only,
            },
            {
                "name": "get_live_sessions",
                "title": "实时获取运行中对话与 Token 生命曲线",
                "description": "供前端实时轮询运行中对话列表、多维排序及选中对话的诞生至当前 Token 消耗曲线。",
                "inputSchema": {
                    "type": "object",
                    "properties": {
                        "scope": {"type": "string", "default": "running"},
                        "sort_by": {"type": "string", "default": "fresh"},
                        "sort_dir": {"type": "string", "default": "desc"},
                        "include_subagents": {"type": "boolean", "default": true},
                        "selected_id": {"type": "string", "default": ""},
                        "query": {"type": "string", "default": ""},
                        "pin_running": {"type": "boolean", "default": true},
                        "exclude_archived": {"type": "boolean", "default": false}
                    }
                },
                "_meta": app_only,
            },
            {
                "name": "get_session_curve",
                "title": "按需加载单场对话完整诞生曲线",
                "description": "供前端实时绘制任意对话从诞生之初开始的 Token 消耗曲线与上下文水位曲线（支持步进窗口放大）。",
                "inputSchema": {
                    "type": "object",
                    "properties": {
                        "conv_id": {"type": "string"},
                        "include_subagents": {"type": "boolean", "default": true},
                        "start_step": {"type": ["integer", "null"], "default": null},
                        "end_step": {"type": ["integer", "null"], "default": null}
                    },
                    "required": ["conv_id"]
                },
                "_meta": app_only,
            },
            {
                "name": "save_ui_prefs",
                "title": "保存热力图视觉、主题、模块折叠与自定义词偏好",
                "description": "持久化前端滑块颗粒度、夜间/日间主题、模块收起展开状态、置顶勋章及自定义常用指令通配符，跨会话及更新永久记忆。",
                "inputSchema": {
                    "type": "object",
                    "properties": {
                        "granularity": {"type": ["integer", "null"]},
                        "theme_mode": {"type": ["string", "null"]},
                        "custom_phrases": {"type": ["array", "null"], "items": {"type": "string"}},
                        "custom_ai_phrases": {"type": ["array", "null"], "items": {"type": "string"}},
                        "collapsed_sections": {"type": ["array", "null"], "items": {"type": "string"}},
                        "pinned_badges": {"type": ["array", "null"], "items": {"type": "string"}},
                        "project_tags": {"type": ["object", "null"], "additionalProperties": {"type": "string"}},
                        "conv_tags": {"type": ["object", "null"], "additionalProperties": {"type": "string"}}
                    }
                },
                "_meta": app_only,
            },
            {
                "name": "save_poster_png",
                "title": "保存纪念海报 PNG 到系统图片文件夹",
                "description": "将前端绘制的高清战绩纪念海报保存至用户图片文件夹。",
                "inputSchema": {
                    "type": "object",
                    "properties": {
                        "data_url": {"type": "string"}
                    },
                    "required": ["data_url"]
                },
                "_meta": app_only,
            },
            {
                "name": "copy_poster_clipboard",
                "title": "复制纪念海报 PNG 到系统剪贴板",
                "description": "将前端绘制的高清战绩纪念海报直接写入系统剪贴板，支持微信/QQ/飞书等直接粘贴。",
                "inputSchema": {
                    "type": "object",
                    "properties": {
                        "data_url": {"type": "string"}
                    },
                    "required": ["data_url"]
                },
                "_meta": app_only,
            },
            {
                "name": "export_annual_html",
                "title": "生成并打开 3D 翻页互动战报 HTML",
                "description": "生成包含 3D 立体翻页动画、物理拖动折页、峰值揭晓与人设印章的单文件 HTML 互动战报；share_public=True 时从源码中物理擦除全部对话标题、文件夹与自定义敏感词。",
                "inputSchema": {
                    "type": "object",
                    "properties": {
                        "window_days": {"type": "integer", "default": 0},
                        "share_public": {"type": "boolean", "default": false},
                        "annual_mode": {"type": "boolean", "default": false},
                        "open_browser": {"type": "boolean", "default": true}
                    }
                }
            },
            {
                "name": "check_plugin_update",
                "title": "检查插件版本更新",
                "description": "检查 GitHub 仓库是否存在新版本，用于界面展示 NEW 徽标与更新摘要。",
                "inputSchema": {
                    "type": "object",
                    "properties": {
                        "force": {"type": "boolean", "default": false}
                    }
                },
                "_meta": app_only,
            },
            {
                "name": "apply_plugin_update",
                "title": "一键安装插件更新",
                "description": "从 GitHub 拉取最新版本并安全更新本地插件文件（严格保留 data/ 缓存与偏好）。",
                "inputSchema": {"type": "object", "properties": {}, "additionalProperties": false},
                "_meta": app_only,
            },
            {
                "name": "get_world_weather",
                "title": "同步指定地区的真实实时天气",
                "description": "解析用户配置的城市/地区并从 Open-Meteo 获取实时天气（温度、云量、风速、日出日落、WMO 天气码），用于算力世界树全天候实景渲染。",
                "inputSchema": {
                    "type": "object",
                    "properties": {
                        "query": {"type": ["string", "null"]},
                        "location": {"type": ["object", "null"]},
                        "save": {"type": "boolean", "default": true},
                        "force": {"type": "boolean", "default": false},
                        "clear": {"type": "boolean", "default": false}
                    }
                },
                "_meta": app_only,
            }
        ]
    })
}

fn decode_png_data_url(data_url: &str) -> Result<Vec<u8>, String> {
    const PREFIX: &str = "data:image/png;base64,";
    let Some(b64_part) = data_url.strip_prefix(PREFIX) else {
        return Err("无效的 PNG 图片数据".to_string());
    };
    if b64_part.len() > 24 * 1024 * 1024 {
        return Err("图片体积超出限制".to_string());
    }
    base64::engine::general_purpose::STANDARD
        .decode(b64_part.trim())
        .map_err(|e| format!("无效的 PNG Base64 数据：{e}"))
}

fn handle_save_poster_png(data_url: &str) -> Value {
    let raw = match decode_png_data_url(data_url) {
        Ok(b) => b,
        Err(msg) => return tool_err(msg, None),
    };
    let pics_dir = home_dir().join("Pictures").join("Antigravity-Heatmaps");
    if let Err(e) = fs::create_dir_all(&pics_dir) {
        return tool_err(format!("创建图片目录失败：{e}"), None);
    }
    let fname = format!(
        "antigravity-heatmap-{}.png",
        Local::now().format("%Y%m%d-%H%M%S")
    );
    let out_path = pics_dir.join(fname);
    if let Err(e) = fs::write(&out_path, &raw) {
        return tool_err(format!("保存图片失败：{e}"), None);
    }
    let out_s = out_path.to_string_lossy().to_string();
    tool_ok(
        format!("已保存到：{out_s}"),
        json!({"savedPath": out_s, "bytes": raw.len()}),
    )
}

fn handle_copy_poster_clipboard(data_url: &str) -> Value {
    let raw = match decode_png_data_url(data_url) {
        Ok(b) => b,
        Err(msg) => return tool_err(msg, None),
    };
    let tmp_path = env::temp_dir().join(format!(
        "agy_poster_{}_{}.png",
        std::process::id(),
        Local::now().timestamp_millis()
    ));
    if let Err(e) = fs::write(&tmp_path, &raw) {
        return tool_err(format!("写入临时文件失败：{e}"), None);
    }

    let res = copy_png_file_to_clipboard(&tmp_path);
    let _ = fs::remove_file(&tmp_path);
    match res {
        Ok(()) => tool_ok(
            "已复制高清海报到系统剪贴板，可直接 Ctrl+V 粘贴".to_string(),
            json!({"copied": true, "bytes": raw.len()}),
        ),
        Err(msg) => tool_err(msg, None),
    }
}

fn copy_png_file_to_clipboard(tmp_path: &Path) -> Result<(), String> {
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x0800_0000;
        let ps_script = concat!(
            "Add-Type -AssemblyName System.Windows.Forms, System.Drawing; ",
            "$bytes = [System.IO.File]::ReadAllBytes($env:AGY_CLIP_PNG); ",
            "$ms = New-Object System.IO.MemoryStream(,$bytes); ",
            "$img = [System.Drawing.Image]::FromStream($ms); ",
            "$bmp = New-Object System.Drawing.Bitmap($img); ",
            "[System.Windows.Forms.Clipboard]::SetImage($bmp); ",
            "$img.Dispose(); $ms.Dispose();"
        );
        let out = Command::new("powershell")
            .args(["-NoProfile", "-STA", "-Command", ps_script])
            .env("AGY_CLIP_PNG", tmp_path)
            .creation_flags(CREATE_NO_WINDOW)
            .output()
            .map_err(|e| format!("复制失败：{e}"))?;
        if !out.status.success() {
            let err_s = String::from_utf8_lossy(&out.stderr);
            let out_s = String::from_utf8_lossy(&out.stdout);
            let msg = if !err_s.trim().is_empty() {
                err_s.trim().to_string()
            } else if !out_s.trim().is_empty() {
                out_s.trim().to_string()
            } else {
                "Clipboard failed".to_string()
            };
            return Err(format!("写入剪贴板失败：{msg}"));
        }
        Ok(())
    }
    #[cfg(target_os = "macos")]
    {
        let safe_p = tmp_path.to_string_lossy().replace('"', "\\\"");
        let out = Command::new("osascript")
            .args([
                "-e",
                &format!(
                    "set the clipboard to (read (POSIX file \"{safe_p}\") as «class PNGf»)"
                ),
            ])
            .output()
            .map_err(|e| format!("复制失败：{e}"))?;
        if !out.status.success() {
            return Err(format!(
                "写入 macOS 剪贴板失败：{}",
                String::from_utf8_lossy(&out.stderr).trim()
            ));
        }
        Ok(())
    }
    #[cfg(all(not(windows), not(target_os = "macos")))]
    {
        if let Ok(file) = fs::File::open(tmp_path) {
            if let Ok(out) = Command::new("wl-copy")
                .args(["--type", "image/png"])
                .stdin(file)
                .output()
            {
                if out.status.success() {
                    return Ok(());
                }
                return Err("写入 Wayland 剪贴板失败，请使用「保存到图片目录」".to_string());
            }
        }
        if let Ok(out) = Command::new("xclip")
            .args([
                "-selection",
                "clipboard",
                "-t",
                "image/png",
                "-i",
                &tmp_path.to_string_lossy(),
            ])
            .output()
        {
            if out.status.success() {
                return Ok(());
            }
            return Err("写入 X11 剪贴板失败，请使用「保存到图片目录」".to_string());
        }
        Err("当前系统请使用浏览器快捷键或下载保存".to_string())
    }
}

fn opt_str_vec(args: &Value, key: &str) -> Option<Vec<String>> {
    args.get(key).and_then(|v| {
        if v.is_null() {
            None
        } else {
            v.as_array().map(|a| {
                a.iter()
                    .filter_map(|x| x.as_str().map(String::from))
                    .collect()
            })
        }
    })
}

fn opt_str_map(args: &Value, key: &str) -> Option<HashMap<String, String>> {
    args.get(key).and_then(|v| {
        if v.is_null() {
            None
        } else {
            v.as_object().map(|o| {
                o.iter()
                    .filter_map(|(k, val)| val.as_str().map(|s| (k.clone(), s.to_string())))
                    .collect()
            })
        }
    })
}

fn handle_tool_call(ctx: &ServerCtx, name: &str, args: &Value) -> Value {
    match name {
        "open_token_heatmap" => {
            let data = ctx.stamp_version(collect_heatmap_data(Some(&ctx.data_dir), 0, true));
            tool_ok(fmt_summary(&data), data)
        }
        "get_heatmap_data" => {
            let wdays = args
                .get("window_days")
                .and_then(val_to_i64)
                .unwrap_or(0);
            let data = ctx.stamp_version(collect_heatmap_data(Some(&ctx.data_dir), wdays, true));
            tool_ok(fmt_summary(&data), data)
        }
        "get_session_detail" => {
            let cid = args.get("conv_id").and_then(|v| v.as_str()).unwrap_or("");
            match get_single_session_detail(Some(&ctx.data_dir), cid) {
                Some(det) => {
                    let title = det.get("title").and_then(|v| v.as_str()).unwrap_or(cid);
                    tool_ok(format!("已加载：{title}"), det)
                }
                None => tool_err("未找到对应对话明细".to_string(), None),
            }
        }
        "get_live_sessions" => {
            let scope = args.get("scope").and_then(|v| v.as_str()).unwrap_or("recent");
            let sort_by = args.get("sort_by").and_then(|v| v.as_str()).unwrap_or("recent");
            let sort_dir = args.get("sort_dir").and_then(|v| v.as_str()).unwrap_or("desc");
            let include_subagents = args
                .get("include_subagents")
                .and_then(|v| v.as_bool())
                .unwrap_or(true);
            let selected_id = args.get("selected_id").and_then(|v| v.as_str()).unwrap_or("");
            let query = args.get("query").and_then(|v| v.as_str()).unwrap_or("");
            let pin_running = args
                .get("pin_running")
                .and_then(|v| v.as_bool())
                .unwrap_or(true);
            let exclude_archived = args
                .get("exclude_archived")
                .and_then(|v| v.as_bool())
                .unwrap_or(false);
            let limit = args
                .get("limit")
                .and_then(val_to_i64)
                .map(|n| n.clamp(1, 100) as usize)
                .unwrap_or(16);
            let roots = default_app_data_roots();
            let payload = collect_live_sessions_filtered(
                &roots,
                Some(&ctx.data_dir),
                scope,
                sort_by,
                sort_dir,
                include_subagents,
                selected_id,
                query,
                pin_running,
                exclude_archived,
                limit,
                None,
            );
            let cnt = payload
                .get("counts")
                .and_then(|c| c.get("running"))
                .and_then(|v| v.as_i64())
                .unwrap_or(0);
            tool_ok(format!("实时会话：运行中 {cnt} 场"), payload)
        }
        "get_session_curve" => {
            let cid = args.get("conv_id").and_then(|v| v.as_str()).unwrap_or("");
            let include_subagents = args
                .get("include_subagents")
                .and_then(|v| v.as_bool())
                .unwrap_or(true);
            let start_step = args.get("start_step").and_then(val_to_i64);
            let end_step = args.get("end_step").and_then(val_to_i64);
            let roots = default_app_data_roots();
            match get_single_session_curve_with_roots(
                &roots,
                cid,
                include_subagents,
                start_step,
                end_step,
            ) {
                Some(curve) => {
                    let title = curve.get("title").and_then(|v| v.as_str()).unwrap_or(cid);
                    tool_ok(format!("已加载曲线：{title}"), curve)
                }
                None => tool_err("未找到对应对话曲线".to_string(), None),
            }
        }
        "save_ui_prefs" => {
            let granularity = args.get("granularity").and_then(val_to_i64);
            let theme_mode = args.get("theme_mode").and_then(|v| v.as_str());
            let custom_phrases = opt_str_vec(args, "custom_phrases");
            let custom_ai_phrases = opt_str_vec(args, "custom_ai_phrases");
            let collapsed_sections = opt_str_vec(args, "collapsed_sections");
            let pinned_badges = opt_str_vec(args, "pinned_badges");
            let project_tags = opt_str_map(args, "project_tags");
            let conv_tags = opt_str_map(args, "conv_tags");
            let prefs = save_ui_prefs(
                Some(&ctx.data_dir),
                granularity,
                theme_mode,
                custom_phrases.as_deref(),
                custom_ai_phrases.as_deref(),
                collapsed_sections.as_deref(),
                pinned_badges.as_deref(),
                project_tags.as_ref(),
                conv_tags.as_ref(),
            );
            let g = prefs.get("granularity").and_then(|v| v.as_i64()).unwrap_or(50);
            let tm = prefs
                .get("themeMode")
                .and_then(|v| v.as_str())
                .unwrap_or("auto");
            tool_ok(format!("已保存偏好：granularity={g} theme={tm}"), prefs)
        }
        "save_poster_png" => {
            let data_url = args.get("data_url").and_then(|v| v.as_str()).unwrap_or("");
            handle_save_poster_png(data_url)
        }
        "copy_poster_clipboard" => {
            let data_url = args.get("data_url").and_then(|v| v.as_str()).unwrap_or("");
            handle_copy_poster_clipboard(data_url)
        }
        "export_annual_html" => {
            let wdays = args
                .get("window_days")
                .and_then(val_to_i64)
                .unwrap_or(0);
            let share_public = args
                .get("share_public")
                .and_then(|v| v.as_bool())
                .unwrap_or(false);
            let annual_mode = args
                .get("annual_mode")
                .and_then(|v| v.as_bool())
                .unwrap_or(false);
            let open_browser = args
                .get("open_browser")
                .and_then(|v| v.as_bool())
                .unwrap_or(true);
            let data = collect_heatmap_data(Some(&ctx.data_dir), wdays, false);
            let res = save_and_open_flipbook(
                &data,
                Some(&ctx.data_dir),
                share_public,
                annual_mode,
                open_browser,
                None,
            );
            let kind = if share_public {
                "物理脱敏可分享版 HTML"
            } else {
                "3D 翻页互动战报 HTML"
            };
            let fp = res.get("filePath").and_then(|v| v.as_str()).unwrap_or("");
            tool_ok(format!("已生成{kind}：{fp}"), res)
        }
        "check_plugin_update" => {
            let force = args.get("force").and_then(|v| v.as_bool()).unwrap_or(false);
            let info = check_plugin_update(Some(&ctx.data_dir), force);
            let has_upd = info
                .get("has_update")
                .and_then(|v| v.as_bool())
                .unwrap_or(false);
            let cur_v = info
                .get("current_version")
                .and_then(|v| v.as_str())
                .unwrap_or("");
            let lat_v = info
                .get("latest_version")
                .and_then(|v| v.as_str())
                .unwrap_or("");
            let txt = if has_upd {
                format!("发现新版 v{lat_v}（当前 v{cur_v}）")
            } else {
                format!("当前版本 v{cur_v}")
            };
            tool_ok(txt, info)
        }
        "apply_plugin_update" => {
            let res = apply_plugin_update(Some(&ctx.data_dir));
            let ok = res.get("ok").and_then(|v| v.as_bool()).unwrap_or(false);
            let txt = res
                .get("message")
                .and_then(|v| v.as_str())
                .filter(|s| !s.is_empty())
                .or_else(|| res.get("error").and_then(|v| v.as_str()).filter(|s| !s.is_empty()))
                .unwrap_or("")
                .to_string();
            if ok {
                tool_ok(txt, res)
            } else {
                tool_err(txt, Some(res))
            }
        }
        "get_world_weather" => {
            let query = args.get("query").and_then(|v| v.as_str());
            let explicit_loc = args.get("location").filter(|v| v.is_object());
            let save = args.get("save").and_then(|v| v.as_bool()).unwrap_or(true);
            let force = args.get("force").and_then(|v| v.as_bool()).unwrap_or(false);
            let clear = args.get("clear").and_then(|v| v.as_bool()).unwrap_or(false);
            let res = handle_world_weather(Some(&ctx.data_dir), query, explicit_loc, save, force, clear);
            let city = res
                .get("location")
                .and_then(|l| l.get("name"))
                .and_then(|v| v.as_str())
                .unwrap_or("本地模拟");
            let kind = res
                .get("current")
                .and_then(|c| c.get("kind"))
                .and_then(|v| v.as_str())
                .unwrap_or("模拟");
            tool_ok(format!("天气同步：{city} · {kind}"), res)
        }
        _ => tool_err(format!("Unknown tool: {name}"), None),
    }
}

fn dispatch_request(ctx: &ServerCtx, msg: &Value) -> Option<Value> {
    let method = msg.get("method").and_then(|v| v.as_str()).unwrap_or("");
    let id = msg.get("id").cloned();

    if id.is_none() {
        return None;
    }
    let id_val = id.unwrap();
    let params = msg.get("params").cloned().unwrap_or_else(|| json!({}));

    let resp = match method {
        "initialize" => {
            let req_proto = params
                .get("protocolVersion")
                .and_then(|v| v.as_str())
                .unwrap_or(PROTOCOL_VERSION);
            let ver = if req_proto.is_empty() {
                PROTOCOL_VERSION
            } else {
                req_proto
            };
            json!({
                "jsonrpc": "2.0",
                "id": id_val,
                "result": {
                    "protocolVersion": ver,
                    "capabilities": {
                        "tools": {"listChanged": false},
                        "resources": {"subscribe": false, "listChanged": false},
                    },
                    "serverInfo": {
                        "name": "token-heatmap",
                        "version": if ctx.server_version.is_empty() { "3.5.1" } else { ctx.server_version.as_str() },
                    }
                }
            })
        }
        "ping" => json!({"jsonrpc": "2.0", "id": id_val, "result": {}}),
        "tools/list" => json!({"jsonrpc": "2.0", "id": id_val, "result": tools_list(ctx)}),
        "tools/call" => {
            let name = params.get("name").and_then(|v| v.as_str()).unwrap_or("");
            let args = params
                .get("arguments")
                .cloned()
                .unwrap_or_else(|| json!({}));
            let res = handle_tool_call(ctx, name, &args);
            json!({"jsonrpc": "2.0", "id": id_val, "result": res})
        }
        "resources/list" => json!({
            "jsonrpc": "2.0",
            "id": id_val,
            "result": {
                "resources": [{
                    "uri": ctx.app_uri,
                    "name": "Token 热力图与战绩墙",
                    "description": "GitHub 风格年度 Token 贡献热力图、连续打卡成就、24 小时作息指纹与可导出纪念海报。",
                    "mimeType": "text/html;profile=mcp-app",
                    "_meta": {"ui": {"prefersBorder": false}},
                }]
            }
        }),
        "resources/templates/list" => json!({
            "jsonrpc": "2.0",
            "id": id_val,
            "result": {"resourceTemplates": []}
        }),
        "resources/read" => {
            let uri = params.get("uri").and_then(|v| v.as_str()).unwrap_or("");
            if uri == ctx.app_uri || uri.starts_with("ui://token-heatmap/app") {
                match fs::read_to_string(&ctx.ui_html_path) {
                    Ok(html) => json!({
                        "jsonrpc": "2.0",
                        "id": id_val,
                        "result": {
                            "contents": [{
                                "uri": uri,
                                "mimeType": "text/html;profile=mcp-app",
                                "text": html,
                                "_meta": {"ui": {"prefersBorder": false}},
                            }]
                        }
                    }),
                    Err(e) => json!({
                        "jsonrpc": "2.0",
                        "id": id_val,
                        "error": {"code": -32603, "message": format!("Failed to read UI bundle: {e}")}
                    }),
                }
            } else {
                json!({
                    "jsonrpc": "2.0",
                    "id": id_val,
                    "error": {"code": -32602, "message": format!("Unknown resource URI: {uri}")}
                })
            }
        }
        _ => json!({
            "jsonrpc": "2.0",
            "id": id_val,
            "error": {"code": -32601, "message": format!("Method not found: {method}")}
        }),
    };
    Some(resp)
}

pub fn run_mcp_stdio(data_dir: Option<&Path>) {
    let ctx = ServerCtx::new(data_dir);
    let stdin = io::stdin();
    let stdout = io::stdout();
    let mut out = io::BufWriter::new(stdout.lock());

    for line_res in stdin.lock().lines() {
        let Ok(line) = line_res else {
            break;
        };
        let trimmed = line.trim();
        if trimmed.is_empty() {
            continue;
        }
        let Ok(msg) = serde_json::from_str::<Value>(trimmed) else {
            continue;
        };
        if let Some(resp) = dispatch_request(&ctx, &msg) {
            if let Ok(s) = serde_json::to_string(&resp) {
                let _ = writeln!(out, "{s}");
                let _ = out.flush();
            }
        }
    }
}
