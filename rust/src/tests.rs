use crate::aggregator::{collect_heatmap_data_with_roots, get_single_session_detail_with_roots};
use crate::curve_analytics::{downsample_curve_points, extract_sparkline, CurveEvent};
use crate::domains::{classify_conversation_domain_typed, ConvEvidenceTyped};
use crate::flipbook_html::{build_flipbook_html, sanitize_report_payload, save_and_open_flipbook};
use crate::live_sessions::collect_live_sessions_with_roots;
use crate::metadata::{
    clean_ai_reply_text, clean_user_prompt_body, compile_user_wildcard, normalize_cmd_bin,
    strip_prefixes,
};
use crate::parser::{parse_transcript_typed, FileRwRow};
use crate::session_curve::{build_session_curve_with_roots, find_transcript_path_with_roots};
use crate::storage::{load_ui_prefs, save_ui_prefs};
use crate::updater::{
    apply_plugin_update_with, check_plugin_update_with, extract_changelog_section,
    extract_github_slug, is_newer_version, parse_semver, safe_extract_zip, UPDATE_CACHE_FILENAME,
};
use chrono::{Duration, Utc};
use rusqlite::Connection;
use serde_json::{json, Value};
use std::collections::{HashMap, HashSet};
use std::fs::{self, File};
use std::io::Write;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU64, Ordering};
use zip::write::SimpleFileOptions;

fn make_temp_dir(tag: &str) -> PathBuf {
    static SEQ: AtomicU64 = AtomicU64::new(1);
    let n = SEQ.fetch_add(1, Ordering::Relaxed);
    let dir = std::env::temp_dir().join(format!("hm_rs_test_{tag}_{}_{n}", std::process::id()));
    let _ = fs::remove_dir_all(&dir);
    fs::create_dir_all(&dir).unwrap();
    dir
}

fn write_jsonl(path: &Path, rows: &[Value]) {
    if let Some(p) = path.parent() {
        fs::create_dir_all(p).unwrap();
    }
    let mut f = File::create(path).unwrap();
    for r in rows {
        writeln!(f, "{}", serde_json::to_string(r).unwrap()).unwrap();
    }
}

fn write_jsonl_mtime(path: &Path, rows: &[Value], mtime_secs: Option<i64>) {
    write_jsonl(path, rows);
    if let Some(secs) = mtime_secs {
        if let Ok(f) = fs::OpenOptions::new().write(true).open(path) {
            let st = std::time::UNIX_EPOCH + std::time::Duration::from_secs(secs.max(0) as u64);
            let _ = f.set_modified(st);
        }
    }
}

fn iso_at(base: chrono::DateTime<Utc>, offset_sec: i64) -> String {
    (base + Duration::seconds(offset_sec)).to_rfc3339()
}

// ---------- 1. Parser, metadata & phrases tests ----------

#[test]
fn test_prompt_and_ai_reply_cleaning() {
    let wrapped = "<ADDITIONAL_METADATA>secret</ADDITIONAL_METADATA>\n<USER_REQUEST>\n  帮我修复 [Attachment: a.png] 登录问题  \n</USER_REQUEST>";
    assert_eq!(clean_user_prompt_body(wrapped), "帮我修复 登录问题");

    let ai_reply = "好的，我先排查核心逻辑。\n```python\nprint('直接修复')\n```\n请查看 [代码文档](file:///C:/repo/app.py) 和 https://example.com 。";
    let cleaned = clean_ai_reply_text(ai_reply);
    assert!(cleaned.contains("核心逻辑"));
    assert!(cleaned.contains("代码文档"));
    assert!(!cleaned.contains("print"));
    assert!(!cleaned.contains("https://"));
    assert!(!cleaned.contains("C:\\repo"));

    assert_eq!(strip_prefixes("🟢 [🟠 120k] 核心功能优化"), "核心功能优化");
    assert_eq!(normalize_cmd_bin("cd /d C:\\proj; $env:FOO='1'; python3 -m pytest"), "python");
    assert_eq!(normalize_cmd_bin("Get-ChildItem -Recurse"), "powershell");
    assert_eq!(
        normalize_cmd_bin(r#""$env:PATH = \"$env:USERPROFILE\\.cargo\\bin;$env:PATH\"; Set-Location \"C:\\proj\"; cargo build --release""#),
        "cargo"
    );
    assert_eq!(
        normalize_cmd_bin(r#"$env:RUSTFLAGS = "-C target-cpu=native"; cargo test --quiet"#),
        "cargo"
    );
    assert_eq!(normalize_cmd_bin("rustc --version"), "rustc");

    let rx = compile_user_wildcard("帮我*修复?").unwrap();
    assert!(rx.is_match("帮我把这个问题修复了"));
    assert!(!rx.is_match("直接重启"));
}

#[test]
fn test_parse_transcript_autonomy_tools_and_ai_stats() {
    let tmp = make_temp_dir("parse");
    let tr = tmp.join("transcript.jsonl");
    write_jsonl(
        &tr,
        &[
            json!({
                "source": "USER_EXPLICIT",
                "content": "<USER_REQUEST>继续完成核心模块重构并验证</USER_REQUEST>",
                "created_at": "2026-12-01T10:00:00+08:00"
            }),
            json!({
                "source": "MODEL",
                "type": "PLANNER_RESPONSE",
                "model": "gemini-4-hydrogen-high",
                "created_at": "2026-12-01T10:01:00+08:00",
                "input_tokens": 1200,
                "cache_read_tokens": 4800,
                "output_tokens": 350,
                "thinking": "思考链路内容",
                "tool_calls": [
                    {"name": "read_file", "args": {"Path": "C:/proj/src/main.py"}},
                    {"name": "edit_file", "args": {"Path": "C:/proj/src/main.py"}}
                ]
            }),
            json!({
                "source": "MODEL",
                "type": "PLANNER_RESPONSE",
                "model": "gemini-4-hydrogen-high",
                "created_at": "2026-12-01T10:02:00+08:00",
                "input_tokens": 800,
                "cache_read_tokens": 5200,
                "output_tokens": 450,
                "content": "**已完成**重构并验证通过：\n| 项 | 状态 |\n| --- | --- |\n| 单测 | 直接通过 |\n```bash\npytest\n```",
                "tool_calls": [{"name": "run_command", "args": {"CommandLine": "pytest -q"}}]
            }),
        ],
    );

    let parsed = serde_json::to_value(parse_transcript_typed(&tr, "").unwrap()).unwrap();
    assert!(parsed.get("top_runs").is_none());
    assert_eq!(parsed["run_durations"], json!([2.0]));
    assert_eq!(parsed["max_parallel_tools"], json!(2));
    assert_eq!(parsed["multi_tool_steps"], json!(1));
    assert_eq!(parsed["prompt_events"], json!([["继续完成核心模块重构并验证", 2.0, 3]]));
    assert_eq!(parsed["ai_stats"][0], json!(1));
    assert_eq!(parsed["ai_stats"][2], json!(1));
    assert_eq!(parsed["ai_stats"][3], json!(1));
    assert_eq!(parsed["ai_stats"][4], json!(1));
    assert_eq!(parsed["ai_rules"]["ai_direct"], json!([1, 1]));
    assert_eq!(parsed["ai_rules"]["ai_done"], json!([1, 1]));
    assert_eq!(parsed["ai_rules"]["ai_verify"], json!([1, 1]));
    let ufs = parsed["unique_files"].as_array().unwrap();
    assert_eq!(ufs.len(), 1);
    assert_eq!(ufs[0].as_str().unwrap().len(), 12);
    let frw = parsed["file_rw"]["c:/proj/src/main.py"].as_array().unwrap();
    assert_eq!(frw[0], json!(1));
    assert_eq!(frw[1], json!(1));
    let _ = fs::remove_dir_all(&tmp);
}

// ---------- 2. Aggregator & prefs tests ----------

#[test]
fn test_collect_heatmap_data_and_session_detail_and_prefs() {
    let tmp = make_temp_dir("agg");
    let app_root = tmp.join("antigravity");
    let data_dir = tmp.join("plugin_data");
    let cid = "11111111-1111-1111-1111-111111111111";
    let child_cid = "22222222-2222-2222-2222-222222222222";

    let tr_main = app_root.join("brain").join(cid).join(".system_generated/logs/transcript.jsonl");
    write_jsonl(
        &tr_main,
        &[
            json!({"source": "USER_EXPLICIT", "content": "帮我分析核心模块并直接修复", "created_at": "2026-12-01T09:00:00+08:00"}),
            json!({
                "source": "MODEL", "type": "PLANNER_RESPONSE", "model": "gemini-4-hydrogen-high",
                "created_at": "2026-12-01T09:03:00+08:00",
                "input_tokens": 2000, "cache_read_tokens": 8000, "output_tokens": 1000,
                "content": "已完成排查，采用特制火星协议验证。",
                "tool_calls": [{"name": "edit_file", "args": {"Path": "C:/repo/demo/core.py"}}]
            }),
        ],
    );

    let tr_child = app_root.join("brain").join(child_cid).join(".system_generated/logs/transcript.jsonl");
    write_jsonl(
        &tr_child,
        &[json!({
            "source": "MODEL", "type": "PLANNER_RESPONSE", "model": "gemini-3.8-flash",
            "created_at": "2026-12-01T09:04:00+08:00",
            "input_tokens": 500, "cache_read_tokens": 1500, "output_tokens": 300
        })],
    );

    let conn = Connection::open(app_root.join("conversation_summaries.db")).unwrap();
    conn.execute(
        "CREATE TABLE conversation_summaries (conversation_id TEXT, title TEXT, parent_conversation_id TEXT, workspace_uris TEXT, nesting_depth INTEGER)",
        [],
    )
    .unwrap();
    conn.execute(
        "INSERT INTO conversation_summaries VALUES (?1, ?2, ?3, ?4, ?5)",
        (cid, "🟢 主对话测试", "", r#"["file:///C:/repo/demo"]"#, 0i64),
    )
    .unwrap();
    conn.execute(
        "INSERT INTO conversation_summaries VALUES (?1, ?2, ?3, ?4, ?5)",
        (child_cid, "子代理", cid, r#"["file:///C:/repo/demo"]"#, 1i64),
    )
    .unwrap();
    drop(conn);

    let saved = save_ui_prefs(
        Some(&data_dir),
        Some(65),
        Some("dark"),
        Some(&["分析*修复".to_string()]),
        Some(&["火星协议".to_string()]),
        Some(&["sec_finops".to_string()]),
        Some(&["out_total".to_string(), "bad id!".to_string()]),
        None,
        None,
    );
    assert_eq!(saved["granularity"], json!(65));
    assert_eq!(saved["themeMode"], json!("dark"));
    assert_eq!(saved["pinnedBadges"], json!(["out_total"]));
    let loaded = load_ui_prefs(Some(&data_dir));
    assert_eq!(loaded["customAiPhrases"], json!(["火星协议"]));

    let roots = vec![app_root.clone()];
    let payload = collect_heatmap_data_with_roots(&roots, Some(&data_dir), 0, false);
    assert_eq!(payload["summary"]["mainConvs"], json!(1));
    assert_eq!(payload["summary"]["subConvs"], json!(1));
    assert_eq!(payload["summary"]["totalFresh"], json!(3800));
    assert_eq!(payload["achievements"].as_array().unwrap().len(), 63);
    assert!(payload["autonomy"].get("topRuns").is_none());
    assert!(payload["promptPhrases"].get("topExact").is_none());

    let custom_u = payload["promptPhrases"]["rules"]
        .as_array()
        .unwrap()
        .iter()
        .find(|r| r["pattern"] == "分析*修复")
        .unwrap();
    assert_eq!(custom_u["count"], json!(1));

    let custom_ai = payload["aiPhrases"]["rules"]
        .as_array()
        .unwrap()
        .iter()
        .find(|r| r["pattern"] == "火星协议")
        .unwrap();
    assert_eq!(custom_ai["replyCount"], json!(1));

    let det = get_single_session_detail_with_roots(&roots, Some(&data_dir), cid).unwrap();
    assert_eq!(det["title"], json!("主对话测试"));
    assert_eq!(det["subConvsCount"], json!(1));
    assert!(get_single_session_detail_with_roots(&roots, Some(&data_dir), "../escape").is_none());

    let _ = fs::remove_dir_all(&tmp);
}

// ---------- 3. Domain classification & umbrella isolation tests ----------

#[test]
fn test_domain_classification_and_umbrella_isolation() {
    use ahash::AHashMap;

    fn mk_map(pairs: &[(&str, i64)]) -> AHashMap<String, i64> {
        pairs.iter().map(|(k, v)| ((*k).to_string(), *v)).collect()
    }
    fn mk_frw(rows: &[(String, i64, i64, &str, &str, &str)]) -> AHashMap<String, FileRwRow> {
        rows.iter()
            .map(|(k, r, w, ext, bn, dir)| {
                (
                    k.clone(),
                    FileRwRow {
                        reads: *r,
                        writes: *w,
                        ext: (*ext).into(),
                        basename: (*bn).into(),
                        folder_ctx: (*dir).into(),
                        sample_path: k.clone(),
                    },
                )
            })
            .collect()
    }

    let tmp = make_temp_dir("dom");

    let web_dir = tmp.join("web_app");
    fs::create_dir_all(&web_dir).unwrap();
    fs::write(web_dir.join("package.json"), r#"{"dependencies": {"react": "^19.0.0"}}"#).unwrap();
    let tsx = web_dir.join("App.tsx");
    fs::write(&tsx, "export default function App(){}").unwrap();
    let (exts, wexts, mcps, cmds, tools, frw) = (
        mk_map(&[(".tsx", 8), (".css", 4)]),
        mk_map(&[(".tsx", 5), (".css", 2)]),
        mk_map(&[]),
        mk_map(&[]),
        mk_map(&[("edit_file", 7)]),
        mk_frw(&[(tsx.to_string_lossy().to_string(), 2, 5, ".tsx", "App.tsx", "web_app")]),
    );
    let cls_web = classify_conversation_domain_typed(
        "优化仪表盘前端组件",
        &ConvEvidenceTyped { exts: &exts, write_exts: &wexts, mcps: &mcps, cmds: &cmds, tools: &tools, file_rw: &frw, first_prompt: "", calls: 20 },
        "",
    );
    assert_eq!(cls_web["workDomainKey"], json!("web_ui"));
    assert_eq!(cls_web["workConfidence"], json!("high"));

    let mob_dir = tmp.join("android_app");
    fs::create_dir_all(&mob_dir).unwrap();
    fs::write(mob_dir.join("build.gradle.kts"), "plugins { id(\"com.android.application\") }").unwrap();
    let kt = mob_dir.join("MainActivity.kt");
    fs::write(&kt, "class MainActivity").unwrap();
    let (exts, wexts, mcps, cmds, tools, frw) = (
        mk_map(&[(".kt", 15), (".xml", 4)]),
        mk_map(&[(".kt", 12)]),
        mk_map(&[("android-cli", 4)]),
        mk_map(&[("adb", 5)]),
        mk_map(&[("edit_file", 12), ("run_command", 5)]),
        mk_frw(&[(kt.to_string_lossy().to_string(), 3, 12, ".kt", "MainActivity.kt", "android_app")]),
    );
    let cls_mob = classify_conversation_domain_typed(
        "重构 Android 手环同步页面",
        &ConvEvidenceTyped { exts: &exts, write_exts: &wexts, mcps: &mcps, cmds: &cmds, tools: &tools, file_rw: &frw, first_prompt: "", calls: 60 },
        "",
    );
    assert_eq!(cls_mob["workDomainKey"], json!("app_client"));
    let mob_tags: Vec<&str> = cls_mob["workTechTags"]
        .as_array()
        .unwrap()
        .iter()
        .filter_map(|v| v.as_str())
        .collect();
    assert!(mob_tags.contains(&"Android") && mob_tags.contains(&"Kotlin"));

    let (exts, wexts, mcps, cmds, tools, frw) = (
        mk_map(&[]),
        mk_map(&[]),
        mk_map(&[]),
        mk_map(&[]),
        mk_map(&[("search_web", 8), ("read_url_content", 5)]),
        mk_frw(&[]),
    );
    let cls_res = classify_conversation_domain_typed(
        "行业财报对比分析",
        &ConvEvidenceTyped { exts: &exts, write_exts: &wexts, mcps: &mcps, cmds: &cmds, tools: &tools, file_rw: &frw, first_prompt: "", calls: 10 },
        "",
    );
    assert_eq!(cls_res["workDomainKey"], json!("research_doc"));

    let (exts, wexts, mcps, cmds, tools, frw) = (
        mk_map(&[(".json", 3), (".py", 2)]),
        mk_map(&[(".py", 1)]),
        mk_map(&[]),
        mk_map(&[]),
        mk_map(&[("write_to_file", 1)]),
        mk_frw(&[]),
    );
    let cls_ambig = classify_conversation_domain_typed(
        "杂项文件调整",
        &ConvEvidenceTyped { exts: &exts, write_exts: &wexts, mcps: &mcps, cmds: &cmds, tools: &tools, file_rw: &frw, first_prompt: "", calls: 3 },
        "",
    );
    assert_eq!(cls_ambig["workDomainKey"], json!("general_dev"));
    assert_eq!(cls_ambig["workConfidence"], json!("low"));

    // Umbrella folder isolation
    let umbrella = tmp.join("temp");
    fs::create_dir_all(&umbrella).unwrap();
    fs::write(umbrella.join("package.json"), r#"{"dependencies": {"react": "^19.0.0"}}"#).unwrap();
    let vid_dir = umbrella.join("clip_render");
    fs::create_dir_all(&vid_dir).unwrap();
    let py_file = vid_dir.join("render_video.py");
    fs::write(&py_file, "# ffmpeg wrapper\n").unwrap();
    let (exts, wexts, mcps, cmds, tools, frw) = (
        mk_map(&[(".py", 12), (".mp4", 4)]),
        mk_map(&[(".py", 8)]),
        mk_map(&[("capcut-mcp", 3)]),
        mk_map(&[("ffmpeg", 6)]),
        mk_map(&[("run_command", 6), ("write_to_file", 8)]),
        mk_frw(&[(py_file.to_string_lossy().to_string(), 4, 8, "", "", "")]),
    );
    let cls_vid = classify_conversation_domain_typed(
        "短视频混剪自动导出",
        &ConvEvidenceTyped { exts: &exts, write_exts: &wexts, mcps: &mcps, cmds: &cmds, tools: &tools, file_rw: &frw, first_prompt: "", calls: 20 },
        "",
    );
    assert_eq!(cls_vid["workDomainKey"], json!("media_create"));

    let (exts, wexts, mcps, cmds, tools, frw) = (
        mk_map(&[(".md", 2)]),
        mk_map(&[(".md", 1)]),
        mk_map(&[]),
        mk_map(&[]),
        mk_map(&[("search_web", 10)]),
        mk_frw(&[(umbrella.join("notes.md").to_string_lossy().to_string(), 1, 1, "", "", "")]),
    );
    let cls_fin = classify_conversation_domain_typed(
        "Sandisk 财报与估值追踪",
        &ConvEvidenceTyped { exts: &exts, write_exts: &wexts, mcps: &mcps, cmds: &cmds, tools: &tools, file_rw: &frw, first_prompt: "", calls: 12 },
        "",
    );
    assert_eq!(cls_fin["workDomainKey"], json!("research_doc"));

    let _ = fs::remove_dir_all(&tmp);
}

#[test]
fn test_manual_conv_tag_override_and_aggregator_rollup() {
    let tmp = make_temp_dir("dom_rollup");
    let app_root = tmp.join("antigravity");
    let data_dir = tmp.join("plugin_data");
    fs::create_dir_all(&data_dir).unwrap();
    let cid1 = "33333333-3333-3333-3333-333333333333";
    let cid2 = "44444444-4444-4444-4444-444444444444";

    write_jsonl(
        &app_root.join("brain").join(cid1).join(".system_generated/logs/transcript.jsonl"),
        &[
            json!({"source": "USER_EXPLICIT", "content": "运行脚本处理数据", "created_at": "2026-12-01T10:00:00+08:00"}),
            json!({
                "source": "MODEL", "model": "gemini-4-hydrogen", "created_at": "2026-12-01T10:02:00+08:00",
                "input_tokens": 3000, "cache_read_tokens": 9000, "output_tokens": 1200,
                "tool_calls": [{"name": "write_to_file", "args": {"TargetFile": "temp-misc/app.py"}}]
            }),
        ],
    );
    write_jsonl(
        &app_root.join("brain").join(cid2).join(".system_generated/logs/transcript.jsonl"),
        &[
            json!({"source": "USER_EXPLICIT", "content": "分析财报与行业趋势", "created_at": "2026-12-01T11:00:00+08:00"}),
            json!({
                "source": "MODEL", "model": "gemini-4-hydrogen", "created_at": "2026-12-01T11:02:00+08:00",
                "input_tokens": 2000, "cache_read_tokens": 6000, "output_tokens": 800,
                "tool_calls": [
                    {"name": "search_web", "args": {"query": "semiconductor earnings"}},
                    {"name": "search_web", "args": {"query": "revenue forecast"}}
                ]
            }),
        ],
    );

    let conn = Connection::open(app_root.join("conversation_summaries.db")).unwrap();
    conn.execute(
        "CREATE TABLE conversation_summaries (conversation_id TEXT, title TEXT, parent_conversation_id TEXT, workspace_uris TEXT, nesting_depth INTEGER)",
        [],
    )
    .unwrap();
    conn.execute(
        "INSERT INTO conversation_summaries VALUES (?1, ?2, ?3, ?4, ?5)",
        (cid1, "匿名战局一", "", r#"["file:///D:/work/temp-misc"]"#, 0i64),
    )
    .unwrap();
    conn.execute(
        "INSERT INTO conversation_summaries VALUES (?1, ?2, ?3, ?4, ?5)",
        (cid2, "匿名战局二", "", r#"["file:///D:/work/temp-misc"]"#, 0i64),
    )
    .unwrap();
    drop(conn);

    let mut tags = HashMap::new();
    tags.insert(cid1.to_string(), "能源数字孪生".to_string());
    save_ui_prefs(Some(&data_dir), None, None, None, None, None, None, None, Some(&tags));
    let prefs = load_ui_prefs(Some(&data_dir));
    assert_eq!(prefs["convTags"][cid1], json!("能源数字孪生"));

    let roots = vec![app_root.clone()];
    let payload = collect_heatmap_data_with_roots(&roots, Some(&data_dir), 0, false);
    assert_eq!(payload["summary"]["mainConvs"], json!(2));
    assert_eq!(payload["summary"]["domainCount"], json!(2));
    assert!(payload["projects"][0].get("domainKey").is_none());

    assert_eq!(payload["convDetails"][cid1]["workDomainLabel"], json!("能源数字孪生"));
    assert_eq!(payload["convDetails"][cid1]["isManualDomain"], json!(true));
    assert_eq!(payload["convDetails"][cid2]["workDomainKey"], json!("research_doc"));

    let single = get_single_session_detail_with_roots(&roots, Some(&data_dir), cid1).unwrap();
    assert_eq!(single["workDomainLabel"], json!("能源数字孪生"));

    let mut clear_tags = HashMap::new();
    clear_tags.insert(cid1.to_string(), "".to_string());
    save_ui_prefs(Some(&data_dir), None, None, None, None, None, None, None, Some(&clear_tags));
    let payload2 = collect_heatmap_data_with_roots(&roots, Some(&data_dir), 0, false);
    assert_eq!(payload2["convDetails"][cid1]["isManualDomain"], json!(false));
    assert_eq!(payload2["convDetails"][cid1]["workDomainKey"], json!("general_dev"));
    assert_eq!(payload2["convDetails"][cid1]["workConfidence"], json!("low"));

    let _ = fs::remove_dir_all(&tmp);
}

// ---------- 4. Live curves, incremental parse, subagent rollup, sorting, LTTB ----------

#[test]
fn test_session_curve_checkpoint_and_surge_attribution() {
    let tmp = make_temp_dir("curve_surge");
    let app_root = tmp.join("antigravity");
    let now_dt = Utc::now();
    let base_dt = now_dt - Duration::minutes(10);
    let fp = app_root.join("brain/conv_main_001/.system_generated/logs/transcript.jsonl");
    write_jsonl(
        &fp,
        &[
            json!({"type": "USER_INPUT", "source": "USER_EXPLICIT", "step_index": 0, "created_at": iso_at(base_dt, 0), "content": "先检查项目配置"}),
            json!({"type": "PLANNER_RESPONSE", "model": "gemini-3-pro", "step_index": 1, "created_at": iso_at(base_dt, 20), "input_tokens": 10_000, "cache_read_tokens": 0, "output_tokens": 500}),
            json!({"type": "PLANNER_RESPONSE", "model": "gemini-3-pro", "step_index": 2, "created_at": iso_at(base_dt, 50), "input_tokens": 3_000, "cache_read_tokens": 10_000, "output_tokens": 400}),
            json!({"type": "PLANNER_RESPONSE", "model": "gemini-3-pro", "step_index": 3, "created_at": iso_at(base_dt, 80), "input_tokens": 4_000, "cache_read_tokens": 13_000, "output_tokens": 500}),
            json!({"type": "USER_INPUT", "source": "USER_EXPLICIT", "step_index": 4, "created_at": iso_at(base_dt, 110), "content": "全量扫描仓库 500 个文件并生成架构审计报告"}),
            json!({"type": "PLANNER_RESPONSE", "model": "gemini-3-pro", "step_index": 5, "created_at": iso_at(base_dt, 140), "input_tokens": 85_000, "cache_read_tokens": 17_000, "output_tokens": 4_000}),
            json!({"type": "PLANNER_RESPONSE", "model": "gemini-3-pro", "step_index": 6, "created_at": iso_at(base_dt, 175), "input_tokens": 40_000, "cache_read_tokens": 100_000, "output_tokens": 2_000}),
            json!({"type": "CHECKPOINT", "step_index": 7, "created_at": iso_at(base_dt, 200)}),
            json!({"type": "PLANNER_RESPONSE", "model": "gemini-3-pro", "step_index": 8, "created_at": iso_at(base_dt, 220), "input_tokens": 4_000, "cache_read_tokens": 16_000, "output_tokens": 600}),
        ],
    );

    let roots = vec![app_root];
    let curve = build_session_curve_with_roots(
        &roots,
        "conv_main_001",
        &[],
        true,
        None,
        0.0,
        Some(now_dt.timestamp() as f64),
        None,
        None,
    )
    .unwrap();
    assert_eq!(curve["ctxBirth"], json!(10_000));
    assert_eq!(curve["checkpoints"], json!(1));
    assert_eq!(curve["calls"], json!(6));

    let pts = curve["points"].as_array().unwrap();
    assert_eq!(pts[0]["k"], json!("B"));
    assert_eq!(pts[0]["s"], json!(0));
    assert_eq!(pts[0]["cf"], json!(0));

    let ckpt_pts: Vec<&Value> = pts.iter().filter(|p| p["ckpt"].as_bool().unwrap_or(false)).collect();
    assert_eq!(ckpt_pts.len(), 1);
    assert_eq!(ckpt_pts[0]["rec"], json!(120_000));

    let surge_pts: Vec<&Value> = pts.iter().filter(|p| p["surge"].as_bool().unwrap_or(false)).collect();
    assert!(!surge_pts.is_empty());
    let pmap = curve["promptsMap"].as_object().unwrap();
    assert!(surge_pts.iter().any(|p| {
        let tid = p["tid"].as_i64().unwrap_or(0).to_string();
        pmap.get(&tid)
            .and_then(|v| v["p"].as_str())
            .is_some_and(|s| s.contains("全量扫描仓库 500 个文件"))
    }));
    assert!(curve["topPrompts"][0]["prompt"]
        .as_str()
        .unwrap()
        .starts_with("全量扫描仓库 500 个文件"));
    let _ = fs::remove_dir_all(&tmp);
}

#[test]
fn test_incremental_tail_parse_zoom_slice_and_validation() {
    let tmp = make_temp_dir("curve_inc");
    let app_root = tmp.join("antigravity");
    let roots = vec![app_root.clone()];

    assert!(find_transcript_path_with_roots("../etc/passwd", &roots).is_none());
    assert!(build_session_curve_with_roots(&roots, "bad/id", &[], true, None, 0.0, None, None, None).is_none());

    let now_dt = Utc::now();
    let base_dt = now_dt - Duration::minutes(15);
    let fp = app_root.join("brain/conv_inc_002/.system_generated/logs/transcript.jsonl");
    write_jsonl(
        &fp,
        &[
            json!({"type": "USER_INPUT", "source": "USER_EXPLICIT", "step_index": 0, "created_at": iso_at(base_dt, 0), "content": "第一步初始化"}),
            json!({"type": "PLANNER_RESPONSE", "model": "gemini-3-flash", "step_index": 1, "created_at": iso_at(base_dt, 20), "input_tokens": 5_000, "cache_read_tokens": 0, "output_tokens": 400}),
            json!({"type": "PLANNER_RESPONSE", "model": "gemini-3-flash", "step_index": 2, "created_at": iso_at(base_dt, 50), "input_tokens": 3_000, "cache_read_tokens": 5_000, "output_tokens": 500}),
            json!({"type": "PLANNER_RESPONSE", "model": "gemini-3-flash", "step_index": 3, "created_at": iso_at(base_dt, 80), "input_tokens": 4_000, "cache_read_tokens": 8_000, "output_tokens": 600}),
            json!({"type": "PLANNER_RESPONSE", "model": "gemini-3-flash", "step_index": 4, "created_at": iso_at(base_dt, 110), "input_tokens": 3_500, "cache_read_tokens": 11_000, "output_tokens": 450}),
        ],
    );

    let c1 = build_session_curve_with_roots(&roots, "conv_inc_002", &[], true, None, 0.0, Some(now_dt.timestamp() as f64), None, None).unwrap();
    assert_eq!(c1["totalRawPoints"], json!(5));
    assert_eq!(c1["totalFresh"], json!(5400 + 3500 + 4600 + 3950));

    {
        let mut f = fs::OpenOptions::new().append(true).open(&fp).unwrap();
        writeln!(f, "{}", json!({"type": "USER_INPUT", "source": "USER_EXPLICIT", "step_index": 5, "created_at": iso_at(base_dt, 140), "content": "追加性能剖析"})).unwrap();
        writeln!(f, "{}", json!({"type": "PLANNER_RESPONSE", "model": "gemini-3-flash", "step_index": 6, "created_at": iso_at(base_dt, 170), "input_tokens": 12_000, "cache_read_tokens": 12_000, "output_tokens": 1_200})).unwrap();
    }

    let c2 = build_session_curve_with_roots(&roots, "conv_inc_002", &[], true, None, 0.0, Some(now_dt.timestamp() as f64), None, None).unwrap();
    assert_eq!(c2["totalRawPoints"], json!(6));
    assert_eq!(c2["totalFresh"], json!(c1["totalFresh"].as_i64().unwrap() + 13_200));

    let zoomed = build_session_curve_with_roots(&roots, "conv_inc_002", &[], true, None, 0.0, Some(now_dt.timestamp() as f64), Some(2), Some(4)).unwrap();
    assert_eq!(zoomed["isZoomSlice"], json!(true));
    assert!(zoomed["points"].as_array().unwrap().len() < c2["totalRawPoints"].as_u64().unwrap() as usize);

    let _ = fs::remove_dir_all(&tmp);
}

#[test]
fn test_subagent_rollup_cache_miss_live_tip_and_sorting() {
    let tmp = make_temp_dir("live_sort");
    let app_root = tmp.join("antigravity");
    let data_dir = tmp.join("plugin_data");
    let roots = vec![app_root.clone()];
    let now_dt = Utc::now();
    let base_dt = now_dt - Duration::minutes(8);

    write_jsonl(
        &app_root.join("brain/conv_parent_003/.system_generated/logs/transcript.jsonl"),
        &[
            json!({"type": "USER_INPUT", "source": "USER_EXPLICIT", "step_index": 0, "created_at": iso_at(base_dt, 0), "content": "启动子代理并发分析"}),
            json!({"type": "PLANNER_RESPONSE", "model": "claude-opus-4-6-thinking", "step_index": 1, "created_at": iso_at(base_dt, 20), "input_tokens": 8_000, "cache_read_tokens": 0, "output_tokens": 500}),
            json!({"type": "PLANNER_RESPONSE", "model": "claude-opus-4-6-thinking", "step_index": 2, "created_at": iso_at(base_dt, 60), "input_tokens": 32_000, "cache_read_tokens": 0, "output_tokens": 1_500}),
        ],
    );
    write_jsonl(
        &app_root.join("brain/conv_child_003/.system_generated/logs/transcript.jsonl"),
        &[json!({"type": "PLANNER_RESPONSE", "model": "gemini-3-flash", "step_index": 1, "created_at": iso_at(base_dt, 35), "input_tokens": 14_000, "cache_read_tokens": 0, "output_tokens": 1_000})],
    );

    let live_snap = json!({"ctxUsed": 185_000, "ctxMax": 200_000, "ctxStepIndex": 4});
    let with_sub = build_session_curve_with_roots(
        &roots,
        "conv_parent_003",
        &["conv_child_003".to_string()],
        true,
        Some(&live_snap),
        0.0,
        Some(now_dt.timestamp() as f64),
        None,
        None,
    )
    .unwrap();
    assert_eq!(with_sub["hasSubagents"], json!(true));
    assert_eq!(with_sub["subFresh"], json!(15_000));
    assert_eq!(with_sub["ctxCurrent"], json!(185_000));
    assert!(with_sub["points"].as_array().unwrap().iter().any(|p| p["k"] == "L" && p["ctx"] == 185_000));
    assert!(with_sub["points"].as_array().unwrap().iter().any(|p| p["miss"].as_bool().unwrap_or(false)));

    let without_sub = build_session_curve_with_roots(
        &roots,
        "conv_parent_003",
        &["conv_child_003".to_string()],
        false,
        Some(&live_snap),
        0.0,
        Some(now_dt.timestamp() as f64),
        None,
        None,
    )
    .unwrap();
    assert_eq!(without_sub["subFresh"], json!(0));

    // Sorting & live sessions
    let base_a = now_dt - Duration::minutes(10);
    let base_b = now_dt - Duration::minutes(25);
    let base_old = now_dt - Duration::days(2);
    write_jsonl_mtime(
        &app_root.join("brain/conv_run_a/.system_generated/logs/transcript.jsonl"),
        &[
            json!({"type": "USER_INPUT", "source": "USER_EXPLICIT", "step_index": 0, "created_at": iso_at(base_a, 0), "content": "低耗高燃速任务"}),
            json!({"type": "PLANNER_RESPONSE", "model": "gemini-3-flash", "step_index": 1, "created_at": iso_at(base_a, 540), "input_tokens": 10_000, "cache_read_tokens": 0, "output_tokens": 1_000}),
            json!({"type": "PLANNER_RESPONSE", "model": "gemini-3-flash", "step_index": 2, "created_at": iso_at(base_a, 555), "input_tokens": 25_000, "cache_read_tokens": 10_000, "output_tokens": 2_000}),
            json!({"type": "PLANNER_RESPONSE", "model": "gemini-3-flash", "step_index": 3, "created_at": iso_at(base_a, 570), "input_tokens": 12_000, "cache_read_tokens": 35_000, "output_tokens": 1_000}),
        ],
        Some((base_a + Duration::seconds(570)).timestamp()),
    );
    write_jsonl_mtime(
        &app_root.join("brain/conv_run_b/.system_generated/logs/transcript.jsonl"),
        &[
            json!({"type": "USER_INPUT", "source": "USER_EXPLICIT", "step_index": 0, "created_at": iso_at(base_b, 0), "content": "高成本大规模审计任务"}),
            json!({"type": "PLANNER_RESPONSE", "model": "claude-opus-4-6-thinking", "step_index": 1, "created_at": iso_at(base_b, 10), "input_tokens": 150_000, "cache_read_tokens": 0, "output_tokens": 10_000}),
            json!({"type": "PLANNER_RESPONSE", "model": "claude-opus-4-6-thinking", "step_index": 2, "created_at": iso_at(base_b, 310), "input_tokens": 140_000, "cache_read_tokens": 150_000, "output_tokens": 8_000}),
        ],
        Some((base_b + Duration::seconds(310)).timestamp()),
    );
    write_jsonl_mtime(
        &app_root.join("brain/conv_idle_old/.system_generated/logs/transcript.jsonl"),
        &[
            json!({"type": "USER_INPUT", "source": "USER_EXPLICIT", "step_index": 0, "created_at": iso_at(base_old, 0), "content": "历史归档对话"}),
            json!({"type": "PLANNER_RESPONSE", "model": "gemini-3-pro", "step_index": 1, "created_at": iso_at(base_old, 30), "input_tokens": 4_000, "cache_read_tokens": 0, "output_tokens": 200}),
        ],
        Some((base_old + Duration::seconds(30)).timestamp()),
    );

    let fake_rt = json!({
        "connected": true,
        "runtimeMap": {
            "conv_run_a": {"runState": "running", "title": "高燃速任务 A", "workspace": "ws-alpha", "hasBgTask": true, "bgTasks": [{"summary": "npm test"}], "createdTs": base_a.timestamp() as f64, "lastModifiedTs": now_dt.timestamp() as f64},
            "conv_run_b": {"runState": "running", "title": "高消耗任务 B", "workspace": "ws-beta", "hasBgTask": false, "createdTs": base_b.timestamp() as f64, "lastModifiedTs": (base_b + Duration::seconds(310)).timestamp() as f64},
        },
        "liveSnapshots": {
            "conv_run_a": {"ctxUsed": 180_000, "ctxMax": 200_000, "ctxStepIndex": 4, "tokenGroups": [{"name": "chat", "tokens": 120_000}]},
            "conv_run_b": {"ctxUsed": 290_000, "ctxMax": 512_000, "ctxStepIndex": 2},
        },
    });

    let res_fresh = collect_live_sessions_with_roots(&roots, Some(&data_dir), "running", "fresh", "desc", true, "", "", true, 40, Some(&fake_rt));
    assert_eq!(res_fresh["connected"], json!(true));
    assert_eq!(res_fresh["counts"]["running"], json!(2));
    assert_eq!(res_fresh["sessions"][0]["id"], json!("conv_run_b"));

    for (sort_k, expected) in [
        ("rate", "conv_run_a"),
        ("ctx", "conv_run_a"),
        ("surge", "conv_run_b"),
        ("usd", "conv_run_b"),
        ("calls", "conv_run_a"),
        ("recent", "conv_run_a"),
    ] {
        let r = collect_live_sessions_with_roots(&roots, Some(&data_dir), "running", sort_k, "desc", true, "", "", true, 40, Some(&fake_rt));
        assert_eq!(r["sessions"][0]["id"], json!(expected), "sort_by={sort_k}");
    }

    let r_q = collect_live_sessions_with_roots(&roots, Some(&data_dir), "all", "fresh", "desc", true, "", "ws-beta", true, 40, Some(&fake_rt));
    assert_eq!(r_q["sessions"].as_array().unwrap().len(), 1);
    assert_eq!(r_q["sessions"][0]["id"], json!("conv_run_b"));

    let _ = fs::remove_dir_all(&tmp);
}

#[test]
fn test_downsample_and_sparkline_preserve_landmarks() {
    let mut pts = vec![json!({"s": 0, "t": 1000.0, "k": "B", "in": 0, "out": 0, "ctx": 0, "cf": 0})];
    let mut cf = 0i64;
    for s in 1..260i64 {
        cf += 2000;
        pts.push(json!({
            "s": s, "t": 1000.0 + (s as f64) * 5.0, "k": "M",
            "in": 1800, "out": 200, "ctx": (s * 1000).min(200_000), "cf": cf,
            "surge": s == 77, "ckpt": s == 140, "msw": s == 190
        }));
    }
    pts.push(json!({"s": 260, "t": 2500.0, "k": "L", "in": 500, "out": 0, "ctx": 150_000, "cf": cf + 500}));

    let sampled = downsample_curve_points(&pts, 60);
    assert!(sampled.len() <= 64);
    let kept: HashSet<i64> = sampled.iter().filter_map(|p| p["s"].as_i64()).collect();
    for landmark in [0, 1, 77, 139, 140, 190, 260] {
        assert!(kept.contains(&landmark), "missing landmark {landmark}");
    }

    let evs: Vec<CurveEvent> = (0..40)
        .map(|i| CurveEvent {
            s: i,
            t: 1000.0 + (i as f64) * 5.0,
            in_t: 1500,
            ca_t: 0,
            out_t: 200,
            ctx: 5000 + i * 2000,
            usd: 0.0,
            m: String::new(),
            tid: 0,
            ckpt: false,
            rec: 0,
            miss: false,
            msw: false,
            act: String::new(),
            note: String::new(),
        })
        .collect();
    let (sp_c, sp_x) = extract_sparkline(&evs, &[], 0, 200_000, 24);
    assert_eq!(sp_c.len(), 24);
    assert_eq!(sp_x.len(), 24);
    assert_eq!(sp_c[0], 0);
    assert_eq!(*sp_c.last().unwrap(), 100);
}

// ---------- 5. Flipbook HTML & privacy erasure tests ----------

#[test]
fn test_flipbook_privacy_erasure_and_export() {
    let tmp = make_temp_dir("flipbook");
    let raw_data = json!({
        "windowDays": 0,
        "firstDate": "2026-01-05",
        "lastDate": "2026-12-01",
        "summary": {"activeDays": 45, "currentStreak": 8, "longestStreak": 15, "totalCalls": 9800, "mainConvs": 80, "subConvs": 24, "totalOutput": 12_500_000, "totalFresh": 68_000_000, "totalProcessed": 340_000_000, "cacheHitRate": 86.4, "avgDailyFresh": 1_510_000, "avgDailyCalls": 218, "thinkingCalls": 1200, "thinkingChars": 4_500_000, "threeBodyBooks": 10.6, "devYears": 2.5, "paperHeightMeters": 1.17, "estCodeLines": 1_388_888, "a4Pages": 11_718, "uniqueFilesCount": 520, "newFileWrites": 310, "domainCount": 4, "distinctLangs": 8},
        "tools": {"total": 4200, "writes": 1100, "reads": 1500, "commands": 1200, "webSearches": 400},
        "finops": {"totalSavedUsd": 420.5, "savedPct": 72.1, "totalActualUsd": 162.8},
        "chronotype": {"icon": "owl", "title": "凌晨战神", "desc": "00–05 占比 42%", "peakHr": 2, "hourlyCalls": [400,500,700,600,450,350,100,80,90,120,140,160,200,220,240,210,190,180,170,220,260,300,320,350], "hourlyFresh": vec![0; 24]},
        "leverage": {"userPrompts": 1200, "outChars": 9_375_000, "charRatio": 92.5, "toolsPerPrompt": 3.5, "editHitRate": 95.2, "longestFlowHours": 6.5, "totalFlowHours": 112.0},
        "autonomy": {"maxMin": 195.0, "longRunsCount": 32, "p90Min": 22.5, "maxParallelTools": 11},
        "contextHealth": {"maxCtx": 820_000, "totalCheckpoints": 44},
        "peakDay": {"date": "2026-10-18", "fresh": 18_500_000, "output": 2_400_000, "calls": 920, "convs": 6, "topConvs": [{"id": "c1", "title": "SECRET_PROJECT_ALPHA 内部重构", "calls": 400, "fresh": 12_000_000}]},
        "models": [{"model": "gemini-4-hydrogen", "displayName": "Gemini 4 Hydrogen", "calls": 7000, "fresh": 50_000_000, "output": 9_000_000, "sharePct": 73.5, "cacheHitRate": 88.2}],
        "languages": [{"name": "Rust", "pct": 48.0, "count": 480, "color": "#dea584"}],
        "workDomains": [{"key": "ai_agent", "label": "AI 与智能体开发", "color": "#3de066", "convs": 35, "calls": 4200, "fresh": 30_000_000, "output": 5_000_000, "pct": 44.1, "techTags": ["Rust", "MCP"]}],
        "radarStats": [{"key": "code", "label": "代码铸造", "score": 88, "detail": "d", "formula": "f"}],
        "achievements": [{"id": "out_total", "title": "著作等身", "level": 4, "tier": "白银", "cur": 12.5, "unit": "M", "desc": "desc", "unlocked": true, "pct": 56}],
        "promptPhrases": {"totalPrompts": 1200, "rules": [
            {"label": "继续*", "count": 300, "avgTools": 4.2, "avgMin": 3.5, "isCustom": false},
            {"label": "SECRET_CUSTOM_KEYWORD_999", "count": 120, "avgTools": 3.0, "avgMin": 2.0, "isCustom": true}
        ]},
        "aiPhrases": {"totalReplies": 1500, "avgChars": 480, "boldPct": 68.0, "tablePct": 22.0, "codePct": 54.0, "apologyPct": 2.1},
        "days": {"2026-01-05": {"calls": 120, "fresh": 1_200_000, "output": 200_000}, "2026-10-18": {"calls": 920, "fresh": 18_500_000, "output": 2_400_000}},
        "convIndex": [{"id": "c0", "title": "SECRET_FIRST_CHAT_NAME", "firstDate": "2026-01-05", "calls": 60, "fresh": 900_000}],
        "topConvs": [{"id": "c1", "title": "SECRET_PROJECT_ALPHA 内部重构", "calls": 400, "fresh": 12_000_000, "output": 1_800_000}],
        "swarm": {"parents": 8, "subs": 24, "maxChildren": 9, "topParents": [{"id": "c1", "title": "SECRET_SWARM_LEADER"}]},
    });

    let pub_payload = sanitize_report_payload(&raw_data, true, true);
    let pub_html = build_flipbook_html(&raw_data, true, true);
    assert_eq!(pub_payload["sharePublic"], json!(true));
    assert!(!pub_html.contains("SECRET_PROJECT_ALPHA"));
    assert!(!pub_html.contains("SECRET_FIRST_CHAT_NAME"));
    assert!(!pub_html.contains("SECRET_CUSTOM_KEYWORD_999"));
    assert!(!pub_html.contains("SECRET_SWARM_LEADER"));
    assert!(pub_html.contains("物理脱敏安全分享版"));
    assert!(pub_html.contains("Cinema2D"));

    let priv_html = build_flipbook_html(&raw_data, false, false);
    assert!(priv_html.contains("SECRET_PROJECT_ALPHA"));
    assert!(priv_html.contains("id=\"btn-eye\""));

    let res = save_and_open_flipbook(&raw_data, Some(&tmp), true, false, false, Some(&tmp));
    let out_p = PathBuf::from(res["filePath"].as_str().unwrap());
    assert!(out_p.is_file());
    assert!(res["bytes"].as_u64().unwrap() > 100_000);
    assert_eq!(res["openedBrowser"], json!(false));

    let _ = fs::remove_dir_all(&tmp);
}

// ---------- 6. Updater tests ----------

#[test]
fn test_updater_semver_slug_changelog_cache_and_zip_apply() {
    assert!(is_newer_version(Some("3.6.0"), Some("3.5.1")));
    assert!(!is_newer_version(Some("3.5.1"), Some("3.5.1")));
    assert!(parse_semver(Some("3.6.0")) > parse_semver(Some("3.6.0-beta.1")));
    assert_eq!(
        extract_github_slug(Some(&json!({"url": "https://github.com/LEFTX1/antigravity-token-heatmap.git"})), "", "fallback/repo"),
        "LEFTX1/antigravity-token-heatmap"
    );

    let tmp = make_temp_dir("upd");
    let plugin_dir = tmp.join("plugin");
    let data_dir = tmp.join("data");
    fs::create_dir_all(plugin_dir.join("ui")).unwrap();
    fs::create_dir_all(&data_dir).unwrap();
    fs::write(plugin_dir.join("plugin.json"), r#"{"name": "token-heatmap", "version": "3.5.0"}"#).unwrap();
    fs::write(plugin_dir.join("ui/stale.js"), "old").unwrap();
    fs::write(data_dir.join("prefs.json"), r#"{"themeMode":"dark"}"#).unwrap();

    // Build mock zip with v3.6.0
    let mock_zip = tmp.join("release.zip");
    {
        let f = File::create(&mock_zip).unwrap();
        let mut zw = zip::ZipWriter::new(f);
        let opt = SimpleFileOptions::default();
        zw.start_file("antigravity-token-heatmap-main/plugin.json", opt).unwrap();
        zw.write_all(br#"{"name": "token-heatmap", "version": "3.6.0"}"#).unwrap();
        zw.start_file("antigravity-token-heatmap-main/CHANGELOG.md", opt).unwrap();
        zw.write_all("## [3.6.0]\n\n### Added\n- Pure Rust binary\n".as_bytes()).unwrap();
        zw.start_file("antigravity-token-heatmap-main/ui/app.html", opt).unwrap();
        zw.write_all(b"<html>new</html>").unwrap();
        zw.finish().unwrap();
    }

    let mut refreshed = false;
    let res = apply_plugin_update_with(
        Some(&data_dir),
        10.0,
        &plugin_dir,
        true,
        |_url, dst, _t| {
            fs::copy(&mock_zip, dst).map(|_| ()).map_err(|e| e.to_string())
        },
        |_url, _t| Err("no net".to_string()),
        |_srv, _dd| {
            refreshed = true;
            true
        },
    );
    assert_eq!(res["ok"], json!(true));
    assert_eq!(res["updated_version"], json!("3.6.0"));
    assert_eq!(res["auto_reloaded"], json!(true));
    assert!(refreshed);
    assert!(!plugin_dir.join("ui/stale.js").exists());
    assert!(plugin_dir.join("ui/app.html").is_file());
    assert_eq!(fs::read_to_string(data_dir.join("prefs.json")).unwrap(), r#"{"themeMode":"dark"}"#);

    // Simulating restart: change applied_by_pid in cache -> restart_required clears
    let cache_path = data_dir.join(UPDATE_CACHE_FILENAME);
    let mut cached: Value = serde_json::from_str(&fs::read_to_string(&cache_path).unwrap()).unwrap();
    let old_pid = cached["applied_by_pid"].as_u64().unwrap_or(0);
    cached["applied_by_pid"] = json!(old_pid + 99999);
    fs::write(&cache_path, serde_json::to_string(&cached).unwrap()).unwrap();

    let restarted = check_plugin_update_with(Some(&data_dir), false, 5.0, &plugin_dir, None, |_, _| Err("no net".into()));
    assert_eq!(restarted["restart_required"], json!(false));

    // Older boot version vs newer disk manifest flags restart_required
    let stale = check_plugin_update_with(Some(&data_dir), false, 5.0, &plugin_dir, Some("3.5.0"), |_, _| Err("no net".into()));
    assert_eq!(stale["restart_required"], json!(true));
    assert_eq!(stale["current_version"], json!("3.5.0"));
    assert_eq!(stale["pending_restart_version"], json!("3.6.0"));

    // Zip path traversal guard
    let bad_zip = tmp.join("bad.zip");
    {
        let f = File::create(&bad_zip).unwrap();
        let mut zw = zip::ZipWriter::new(f);
        zw.start_file("../escape.txt", SimpleFileOptions::default()).unwrap();
        zw.write_all(b"bad").unwrap();
        zw.finish().unwrap();
    }
    assert!(safe_extract_zip(&bad_zip, &tmp.join("ext")).is_err());

    // Changelog full preservation & force refresh
    let long_cl = format!(
        "## [3.5.0] - 2026-12-01\n\n### Added\n- **实时会话生命曲线驾驶舱**：\n- **第二条较长特性**：{}\n- **第三条完整特性**：`apply_plugin_update` 自动触发热重载。",
        "详情内容".repeat(70)
    );
    let notes = extract_changelog_section(&long_cl, "3.5.0");
    assert!(notes.contains("### Added"));
    assert!(notes.contains("第三条完整特性"));
    assert!(notes.ends_with("热重载。"));

    let _ = fs::remove_dir_all(&tmp);
}

#[test]
fn test_md5_rfc1321_and_proxy_parser() {
    use crate::parser::md5_hex12;
    use crate::proxy::parse_win_proxy_server;
    assert_eq!(md5_hex12(b""), "d41d8cd98f00");
    assert_eq!(md5_hex12(b"abc"), "900150983cd2");
    assert_eq!(
        md5_hex12(b"message digest"),
        "f96b697d7cb7"
    );
    assert_eq!(
        parse_win_proxy_server("127.0.0.1:7890").as_deref(),
        Some("http://127.0.0.1:7890")
    );
    assert_eq!(
        parse_win_proxy_server("http=127.0.0.1:8080;https=127.0.0.1:8443").as_deref(),
        Some("http://127.0.0.1:8443")
    );
    assert_eq!(
        parse_win_proxy_server("socks5h://127.0.0.1:7890").as_deref(),
        Some("socks5://127.0.0.1:7890")
    );
}

#[test]
fn test_python_parity_regressions() {
    use crate::metadata::{extract_file_info_str, parse_workspace_name, parse_workspace_path, round_dp};
    use crate::storage::{clear_mem_cache, is_unexpanded_data_dir, val_to_i64};

    // #4 normalize_cmd_bin: quoted paths with spaces, shell keywords, non-exe files
    assert_eq!(normalize_cmd_bin(r#"& 'C:\Program Files\WinRAR\Rar.exe' a out.rar src"#), "rar");
    assert_eq!(normalize_cmd_bin(r#""C:\Program Files\Git\bin\git.exe" status "foo""#), "git");
    assert_eq!(normalize_cmd_bin("if (Test-Path foo) { Write-Host ok }"), "");
    assert_eq!(normalize_cmd_bin("try { Invoke-Something } catch {}"), "");
    assert_eq!(normalize_cmd_bin(r#".\scripts\build_native.ps1"#), "powershell");
    assert_eq!(normalize_cmd_bin("Mono.Cecil.dll"), "");

    // #5 round_dp exact Python round-half-to-even decimal parity
    assert_eq!(round_dp(57.0 / 60.0, 1), 0.9);
    assert_eq!(round_dp(9.0 / 60.0, 1), 0.1);
    assert_eq!(round_dp(15.0 / 60.0, 1), 0.2);
    assert_eq!(round_dp(21.0 / 60.0, 1), 0.3);
    assert_eq!(round_dp(45.0 / 60.0, 1), 0.8);
    assert_eq!(round_dp(897.0 / 60.0, 1), 14.9);

    // #9 falsy/empty string fallbacks & parse_workspace_path
    assert_eq!(parse_workspace_path("null"), "");
    assert_eq!(parse_workspace_path("{}"), "");
    assert_eq!(parse_workspace_name("file:///C:/"), "");
    let (low, ext, bn, _, _) = extract_file_info_str("C:/repo/app.rs");
    assert_eq!(low, "c:/repo/app.rs");
    assert_eq!(ext, ".rs");
    assert_eq!(bn, "app.rs");

    // #10 unexpanded ${PLUGIN_DATA} & lenient val_to_i64
    assert!(is_unexpanded_data_dir("${PLUGIN_DATA}"));
    assert!(is_unexpanded_data_dir(""));
    assert!(!is_unexpanded_data_dir("C:/data"));
    assert_eq!(val_to_i64(&json!(50.0)), Some(50));
    assert_eq!(val_to_i64(&json!("12345")), Some(12345));

    // #6 cold get_single_session_detail rolls up subagent tokens & calls + #2 live_sessions counts invariant across scopes
    clear_mem_cache();
    let tmp = make_temp_dir("parity_cold_sub_and_counts");
    let app_root = tmp.join("antigravity");
    let data_dir = tmp.join("plugin_data");
    let now_dt = Utc::now();
    let old_dt = now_dt - Duration::days(3);
    let cid_today = "aaaa0000-1111-2222-3333-444444444444";
    let cid_child = "bbbb0000-1111-2222-3333-444444444444";
    let cid_old = "cccc0000-1111-2222-3333-444444444444";

    write_jsonl_mtime(
        &app_root.join("brain").join(cid_today).join(".system_generated/logs/transcript.jsonl"),
        &[
            json!({"type": "USER_INPUT", "source": "USER_EXPLICIT", "step_index": 0, "created_at": iso_at(now_dt - Duration::minutes(5), 0), "content": "今日任务"}),
            json!({"type": "PLANNER_RESPONSE", "model": "gemini-4-hydrogen", "step_index": 1, "created_at": iso_at(now_dt - Duration::minutes(4), 0), "input_tokens": 1000, "cache_read_tokens": 2000, "output_tokens": 500}),
        ],
        Some((now_dt - Duration::minutes(4)).timestamp()),
    );
    write_jsonl_mtime(
        &app_root.join("brain").join(cid_child).join(".system_generated/logs/transcript.jsonl"),
        &[
            json!({"type": "PLANNER_RESPONSE", "model": "gemini-3.8-flash", "step_index": 1, "created_at": iso_at(now_dt - Duration::minutes(3), 0), "input_tokens": 400, "cache_read_tokens": 0, "output_tokens": 100}),
        ],
        Some((now_dt - Duration::minutes(3)).timestamp()),
    );
    write_jsonl_mtime(
        &app_root.join("brain").join(cid_old).join(".system_generated/logs/transcript.jsonl"),
        &[
            json!({"type": "USER_INPUT", "source": "USER_EXPLICIT", "step_index": 0, "created_at": iso_at(old_dt, 0), "content": "历史任务"}),
            json!({"type": "PLANNER_RESPONSE", "model": "gemini-4-hydrogen", "step_index": 1, "created_at": iso_at(old_dt, 30), "input_tokens": 2000, "cache_read_tokens": 0, "output_tokens": 300}),
        ],
        Some((old_dt + Duration::seconds(30)).timestamp()),
    );

    let conn = Connection::open(app_root.join("conversation_summaries.db")).unwrap();
    conn.execute(
        "CREATE TABLE conversation_summaries (conversation_id TEXT, title TEXT, parent_conversation_id TEXT, workspace_uris TEXT, nesting_depth INTEGER)",
        [],
    ).unwrap();
    conn.execute("INSERT INTO conversation_summaries VALUES (?1, ?2, ?3, ?4, ?5)", (cid_today, "今日主对话", "", r#"["file:///C:/repo/demo"]"#, 0i64)).unwrap();
    conn.execute("INSERT INTO conversation_summaries VALUES (?1, ?2, ?3, ?4, ?5)", (cid_child, "子代理", cid_today, r#"["file:///C:/repo/demo"]"#, 1i64)).unwrap();
    conn.execute("INSERT INTO conversation_summaries VALUES (?1, ?2, ?3, ?4, ?5)", (cid_old, "历史主对话", "", r#"["file:///C:/repo/demo"]"#, 0i64)).unwrap();
    drop(conn);

    // Cold detail call (before collect_heatmap_data) must include child tokens (1500 + 500 = 2000) and calls (1 + 1 = 2)!
    let roots = vec![app_root.clone()];
    let cold_det = get_single_session_detail_with_roots(&roots, Some(&data_dir), cid_today).unwrap();
    assert_eq!(cold_det["subConvsCount"], json!(1));
    assert_eq!(cold_det["subFresh"], json!(500));
    assert_eq!(cold_det["fresh"], json!(2000));
    assert_eq!(cold_det["calls"], json!(2));

    // live_sessions counts.total & counts.today must be identical across running/today/recent/all!
    let fake_rt = json!({
        "connected": true,
        "runtimeMap": {
            cid_today: {"runState": "running", "title": "今日主对话", "workspace": "demo", "hasBgTask": false, "bgTasks": [], "createdTs": (now_dt - Duration::minutes(5)).timestamp() as f64, "lastModifiedTs": now_dt.timestamp() as f64},
        },
        "liveSnapshots": {
            cid_today: {"ctxUsed": 4000, "ctxMax": 512_000, "ctxStepIndex": 0, "stepCount": 3},
        },
    });
    let r_run = collect_live_sessions_with_roots(&roots, Some(&data_dir), "running", "fresh", "desc", true, "", "", true, 40, Some(&fake_rt));
    let r_today = collect_live_sessions_with_roots(&roots, Some(&data_dir), "today", "fresh", "desc", true, "", "", true, 40, Some(&fake_rt));
    let r_all = collect_live_sessions_with_roots(&roots, Some(&data_dir), "all", "fresh", "desc", true, "", "", true, 40, Some(&fake_rt));
    assert_eq!(r_run["counts"]["total"], json!(2));
    assert_eq!(r_today["counts"]["total"], json!(2));
    assert_eq!(r_all["counts"]["total"], json!(2));
    assert_eq!(r_run["counts"]["today"], json!(1));
    assert_eq!(r_today["counts"]["today"], json!(1));
    assert_eq!(r_all["counts"]["today"], json!(1));
    // #9 ctxStepIndex: 0 falls back to stepCount: 3 for live tip
    assert!(r_run["selectedCurve"]["points"].as_array().unwrap().iter().any(|p| p["k"] == "L" && p["s"] == 3));

    let _ = fs::remove_dir_all(&tmp);
}

#[test]
fn test_lifecycle_active_archived_and_hard_deleted_retention() {
    crate::storage::clear_mem_cache();
    let tmp = make_temp_dir("lifecycle_archived_deleted");
    let app_root = tmp.join("antigravity");
    let data_dir = tmp.join("plugin_data");
    let now_dt = Utc::now();

    let cid_act = "11110000-1111-2222-3333-444444444444";
    let cid_arch = "22220000-1111-2222-3333-444444444444";
    let cid_soft_del = "33330000-1111-2222-3333-444444444444";
    let cid_hard_del = "44440000-1111-2222-3333-444444444444";

    for (cid, tok, label) in [
        (cid_act, 10_000i64, "活跃对话"),
        (cid_arch, 25_000i64, "归档对话"),
        (cid_soft_del, 15_000i64, "列表已删对话"),
        (cid_hard_del, 40_000i64, "彻底删除缓存保留对话"),
    ] {
        write_jsonl_mtime(
            &app_root.join("brain").join(cid).join(".system_generated/logs/transcript.jsonl"),
            &[
                json!({"type": "USER_INPUT", "source": "USER_EXPLICIT", "step_index": 0, "created_at": iso_at(now_dt - Duration::minutes(10), 0), "content": label}),
                json!({"type": "PLANNER_RESPONSE", "model": "gemini-4-hydrogen", "step_index": 1, "created_at": iso_at(now_dt - Duration::minutes(9), 0), "input_tokens": tok, "cache_read_tokens": 0, "output_tokens": 1000}),
            ],
            Some((now_dt - Duration::minutes(9)).timestamp()),
        );
    }

    fs::create_dir_all(app_root.join("conversations")).unwrap();
    fs::write(app_root.join("conversations").join(format!("{cid_act}.pb")), b"pb").unwrap();
    fs::write(app_root.join("conversations").join(format!("{cid_hard_del}.pb")), b"pb").unwrap();

    fs::create_dir_all(app_root.join("annotations")).unwrap();
    fs::write(
        app_root.join("annotations").join(format!("{cid_arch}.pbtxt")),
        "title:\"归档对话\"  archived:true\n",
    )
    .unwrap();

    let roots = vec![app_root.clone()];
    // First pass indexes all 4 and persists transcript_cache_v11.bin
    let r1 = collect_heatmap_data_with_roots(&roots, Some(&data_dir), 0, false);
    assert_eq!(r1["summary"]["mainConvs"], json!(4));
    assert_eq!(r1["summary"]["activeConvs"], json!(2));
    assert_eq!(r1["summary"]["archivedConvs"], json!(1));
    assert_eq!(r1["summary"]["deletedConvs"], json!(1));

    // Now hard-delete cid_hard_del from BOTH conversations/ and brain/!
    let _ = fs::remove_file(app_root.join("conversations").join(format!("{cid_hard_del}.pb")));
    let _ = fs::remove_dir_all(app_root.join("brain").join(cid_hard_del));
    crate::storage::clear_mem_cache();

    // Second pass must STILL retain cid_hard_del from disk cache and mark it deleted!
    let r2 = collect_heatmap_data_with_roots(&roots, Some(&data_dir), 0, false);
    assert_eq!(r2["summary"]["mainConvs"], json!(4));
    assert_eq!(r2["summary"]["activeConvs"], json!(1));
    assert_eq!(r2["summary"]["archivedConvs"], json!(1));
    assert_eq!(r2["summary"]["deletedConvs"], json!(2));
    let idx = r2["convIndex"].as_array().unwrap();
    assert_eq!(idx.len(), 4);
    let hard_row = idx.iter().find(|v| v["id"] == cid_hard_del).expect("hard-deleted conv retained");
    assert_eq!(hard_row["lifecycle"], json!("deleted"));
    assert_eq!(hard_row["fresh"], json!(41_000));

    let _ = fs::remove_dir_all(&tmp);
}

#[test]
fn language_growth_keeps_only_writing_shares_and_survives_cache_reload() {
    let tmp = make_temp_dir("language_growth");
    let root = tmp.join("antigravity");
    let dd = tmp.join("plugin_data");
    fs::create_dir_all(&dd).unwrap();
    let tr = root.join("brain/11111111-1111-1111-1111-111111111111/.system_generated/logs/transcript.jsonl");
    let step = |out: i64, calls: Value| json!({
        "source": "MODEL", "type": "PLANNER_RESPONSE", "model": "gemini-4-hydrogen-high",
        "created_at": "2026-12-01T09:03:00+08:00", "input_tokens": 2000, "output_tokens": out, "tool_calls": calls
    });
    write_jsonl(&tr, &[
        step(300, json!([
            {"name":"edit_file","args":{"Path":"C:/repo/core.py"}},
            {"name":"read_file","args":{"Path":"C:/repo/index.html"}},
            {"name":"write_to_file","args":{"TargetFile":"C:/repo/app.js"}}
        ])),
        step(1100, json!([{"name":"replace_file_content","args":{"TargetFile":"C:/repo/core.py"}}])),
        step(0, json!([{"name":"write_file","args":{"Path":"C:/repo/more.mjs"}}])),
        step(8000, json!([{"name":"view_file","args":{"AbsolutePath":"C:/repo/index.html"}}])),
    ]);
    let scan = || collect_heatmap_data_with_roots(std::slice::from_ref(&root), Some(&dd), 0, false);
    let first = scan();
    let g = &first["languageGrowth"];
    assert_eq!(g["Python"], json!({"tokens":1200,"writes":2,"unmetered":0}));
    assert_eq!(g["JavaScript"], json!({"tokens":100,"writes":2,"unmetered":1}));
    assert!(g.get("HTML").is_none());
    let disk = crate::storage::load_disk_cache(Some(&dd));
    assert!(disk.values().any(|row| row.language_growth.is_some()));
    let text = fs::read_to_string(dd.join("language_growth_v1.json")).unwrap();
    assert!(!text.contains("repo") && !text.contains("core.py"));
    crate::storage::clear_mem_cache();
    assert_eq!(&scan()["languageGrowth"], g);
    fs::remove_file(dd.join("language_growth_v1.json")).unwrap();
    crate::storage::clear_mem_cache();
    assert_eq!(&scan()["languageGrowth"], g);
    let _ = fs::remove_dir_all(&tmp);
}

#[test]
fn test_weather_wmo_geo_and_prefs_persistence() {
    use crate::storage::save_weather_location;
    use crate::weather::{build_geo_candidates, classify_wmo, rank_and_dedup_geo};

    assert_eq!(classify_wmo(0), ("晴", "clear"));
    assert_eq!(classify_wmo(48), ("冻雾", "rime_fog"));
    assert_eq!(classify_wmo(63), ("中雨", "rain_mod"));
    assert_eq!(classify_wmo(75), ("大雪", "snow_heavy"));
    assert_eq!(classify_wmo(99), ("雷暴冰雹", "thunder_hail"));

    let cands = build_geo_candidates("广东省深圳市南山区");
    assert!(cands.iter().any(|s| s == "深圳" || s == "深圳市"));
    assert!(cands.iter().any(|s| s == "南山" || s == "南山区"));

    // Duplicate same-label towns in Yunnan must collapse into one while Shanghai Municipality ranks #1
    let ranked = rank_and_dedup_geo(
        vec![
            json!({"name":"上海","admin":"云南","country":"中国","lat":25.1,"lon":101.2,"population":2000}),
            json!({"name":"上海","admin":"云南","country":"中国","lat":24.3,"lon":102.8,"population":9000}),
            json!({"name":"上海","admin":"上海市","country":"中国","lat":31.22,"lon":121.46,"population":24870000}),
            json!({"name":"上海","admin":"浙江","country":"中国","lat":29.5,"lon":120.1,"population":5000}),
        ],
        "上海",
    );
    assert_eq!(ranked.len(), 3);
    assert_eq!(ranked[0]["admin"], json!("上海市"));
    let yunnan = ranked.iter().find(|r| r["admin"] == json!("云南")).unwrap();
    assert_eq!(yunnan["population"], json!(9000));

    let tmp = make_temp_dir("weather_prefs");
    let dd = tmp.join("data");
    fs::create_dir_all(&dd).unwrap();
    let loc = json!({
        "query": "上海",
        "name": "上海",
        "admin": "上海市",
        "country": "中国",
        "lat": 31.2222,
        "lon": 121.4581,
        "timezone": "Asia/Shanghai"
    });
    let saved = save_weather_location(Some(&dd), Some(&loc));
    assert_eq!(saved["weatherLocation"]["name"], json!("上海"));
    // Updating another pref must preserve weatherLocation
    let saved2 = save_ui_prefs(Some(&dd), Some(42), None, None, None, None, None, None, None);
    assert_eq!(saved2["granularity"], json!(42));
    assert_eq!(saved2["weatherLocation"]["name"], json!("上海"));
    // Clearing restores null
    let cleared = save_weather_location(Some(&dd), None);
    assert!(cleared["weatherLocation"].is_null());
    let _ = fs::remove_dir_all(&tmp);
}

#[test]
fn test_daily_hourly_binary_cache_roundtrip() {
    use crate::parser::{decode_cache_bin, encode_cache_bin, ParsedTranscript};
    use ahash::AHashMap;
    use std::sync::Arc;

    let mut parsed = ParsedTranscript::default();
    let mut hrs = [[0i64; 4]; 24];
    hrs[3] = [12, 1000, 4000, 500];
    hrs[21] = [5, 300, 800, 120];
    parsed.daily_hourly.insert("2026-12-14".to_string(), hrs);

    let mut map = AHashMap::new();
    map.insert("conv_a".to_string(), Arc::new(parsed));

    let encoded = encode_cache_bin(&map);
    let decoded = decode_cache_bin(&encoded).expect("decode_cache_bin must succeed");
    let got = decoded.get("conv_a").unwrap();
    let got_day = got.daily_hourly.get("2026-12-14").unwrap();
    assert_eq!(got_day[3], [12, 1000, 4000, 500]);
    assert_eq!(got_day[21], [5, 300, 800, 120]);
    assert_eq!(got_day[10], [0, 0, 0, 0]);
}

#[test]
fn test_live_worker_activity_classification() {
    let tmp = make_temp_dir("worker_act");
    let root = tmp.join("antigravity");
    let cid = "conv_worker_test_01";
    let tr = root
        .join("brain")
        .join(cid)
        .join(".system_generated")
        .join("logs")
        .join("transcript.jsonl");
    let base = Utc::now() - Duration::minutes(4);
    write_jsonl(
        &tr,
        &[
            json!({
                "source": "USER_EXPLICIT",
                "content": "<USER_REQUEST>Build pixel factory</USER_REQUEST>",
                "created_at": iso_at(base, 0)
            }),
            json!({
                "source": "MODEL",
                "model": "gemini-4-neon",
                "created_at": iso_at(base, 10),
                "step_index": 1,
                "input_tokens": 30_000,
                "cache_read_tokens": 0,
                "output_tokens": 200,
                "thinking": "Analyzing architecture"
            }),
            json!({
                "source": "MODEL",
                "model": "gemini-4-neon",
                "created_at": iso_at(base, 25),
                "step_index": 2,
                "input_tokens": 2000,
                "cache_read_tokens": 28000,
                "output_tokens": 500,
                "tool_calls": [{"name": "read_file", "args": {"Path": "src/main.rs"}}]
            }),
            json!({
                "source": "MODEL",
                "model": "gemini-4-neon",
                "created_at": iso_at(base, 45),
                "step_index": 3,
                "input_tokens": 2500,
                "cache_read_tokens": 30000,
                "output_tokens": 900,
                "tool_calls": [{"name": "edit_file", "args": {"Path": "src/main.rs"}}]
            }),
            json!({
                "type": "CHECKPOINT",
                "created_at": iso_at(base, 55),
                "step_index": 4
            }),
            json!({
                "source": "MODEL",
                "model": "gemini-4-neon",
                "created_at": iso_at(base, 70),
                "step_index": 5,
                "input_tokens": 1200,
                "cache_read_tokens": 9000,
                "output_tokens": 600,
                "tool_calls": [{"name": "invoke_subagent", "args": {"Role": "Helper"}}]
            }),
        ],
    );

    let curve = build_session_curve_with_roots(
        std::slice::from_ref(&root),
        cid,
        &[],
        true,
        None,
        0.0,
        None,
        None,
        None,
    )
    .expect("curve should build");
    let pts = curve["points"].as_array().expect("points array");
    let acts: Vec<&str> = pts
        .iter()
        .filter_map(|p| p.get("act").and_then(|v| v.as_str()))
        .collect();
    assert!(acts.contains(&"truck"), "expected truck act in {acts:?}");
    assert!(acts.contains(&"read"), "expected read act in {acts:?}");
    assert!(acts.contains(&"code"), "expected code act in {acts:?}");
    assert!(acts.contains(&"compact"), "expected compact act in {acts:?}");

    let dd = tmp.join("data");
    fs::create_dir_all(&dd).unwrap();
    let mock_rt = json!({"connected": false, "runtimeMap": {}, "liveSnapshots": {}});
    let live = collect_live_sessions_with_roots(
        std::slice::from_ref(&root),
        Some(&dd),
        "recent",
        "recent",
        "desc",
        true,
        cid,
        "",
        true,
        16,
        Some(&mock_rt),
    );
    let sess = live["sessions"].as_array().unwrap();
    assert_eq!(sess.len(), 1);
    let row = &sess[0];
    assert_eq!(row["lastActivity"], json!("compact"));
    assert_eq!(row["recentCompacted"], json!(true));
    assert!(row["recentActs"].as_array().unwrap().len() >= 4);
    let _ = fs::remove_dir_all(&tmp);
}

#[test]
fn test_new_models_places_sha256_and_offline_lock() {
    use crate::constants::{model_labels, model_pricing_per_m};
    use crate::places::search_local_places;
    use crate::storage::save_ui_prefs_ext;
    use crate::updater::sha256_hex;
    use crate::weather::handle_world_weather;
    use crate::agg_metrics::{build_efficiency_audit, build_momentum_payload, build_monthly_comparison};
    use chrono::NaiveDate;

    // 1. New models & family pricing fallback (#63)
    assert_eq!(model_labels().get("gemini-4-carbon").copied(), Some("Gemini 4 Carbon"));
    assert_eq!(model_labels().get("orchestrator-carbon").copied(), Some("Orchestrator (Carbon)"));
    assert_eq!(model_pricing_per_m("claude-opus-9-9"), (15.0, 1.50, 75.0));
    assert_eq!(model_pricing_per_m("gemini-5-flash-lite"), (0.10, 0.025, 0.40));

    // 2. Offline Chinese places search moved to Rust (#34)
    let sh = search_local_places("上海", false);
    assert!(!sh.is_empty());
    assert_eq!(sh[0]["name"], json!("上海市"));
    let ns = search_local_places("深圳南山", false);
    assert!(!ns.is_empty());
    assert_eq!(ns[0]["name"], json!("南山区"));
    let py = search_local_places("chengdu", true);
    assert!(!py.is_empty());

    // 3. SHA-256 standard test vector (#93)
    assert_eq!(
        sha256_hex(b"abc"),
        "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"
    );

    // 4. Momentum deltas + sparklines + monthly comparison + efficiency audit (#12, #13, #14, #87, #91)
    let mut days = serde_json::Map::new();
    days.insert("2026-11-28".into(), json!({"input": 100, "output": 20, "fresh": 120, "total": 1000, "calls": 5}));
    days.insert("2026-12-10".into(), json!({"input": 100, "output": 20, "fresh": 120, "total": 1000, "calls": 5}));
    days.insert("2026-12-18".into(), json!({"input": 200, "output": 40, "fresh": 240, "total": 2500, "calls": 10}));
    let mut dops = ahash::AHashMap::new();
    dops.insert("2026-12-10".to_string(), [10, 2]);
    dops.insert("2026-12-18".to_string(), [20, 4]);
    let mut eops = ahash::AHashMap::new();
    eops.insert("2026-12-10".to_string(), [4, 2]);
    eops.insert("2026-12-18".to_string(), [8, 6]);
    let mom = build_momentum_payload(NaiveDate::from_ymd_opt(2026, 12, 18).unwrap(), &days, &dops, &eops);
    assert_eq!(mom["processedDeltaPct"], json!(150));
    assert_eq!(mom["writesDeltaPct"], json!(100));
    assert_eq!(mom["scoutDeltaPct"], json!(200));
    assert_eq!(mom["sparklines"]["processed"].as_array().unwrap().len(), 7);
    let mc = build_monthly_comparison(&days);
    assert_eq!(mc["months"].as_array().unwrap().len(), 2);
    let audit = build_efficiency_audit(93.0, 620_000, 2, 12, 96.0, 95.0, 10, 2, 90.0, "Big Session");
    assert!(audit["score"].as_i64().unwrap() >= 70);
    assert!(!audit["tips"].as_array().unwrap().is_empty());

    // 5. Extended prefs & offline lock (#94)
    let tmp = std::env::temp_dir().join(format!("th_ext_prefs_{}", std::process::id()));
    let _ = fs::remove_dir_all(&tmp);
    fs::create_dir_all(&tmp).unwrap();
    let prefs = save_ui_prefs_ext(Some(&tmp), &json!({
        "offline_lock": true,
        "currency": "CNY",
        "hm_palette": "viridis",
        "starred_convs": {"conv123456": "milestone"},
    }));
    assert_eq!(prefs["offlineLock"], json!(true));
    assert_eq!(prefs["currency"], json!("CNY"));
    assert_eq!(prefs["hmPalette"], json!("viridis"));
    assert_eq!(prefs["starredConvs"]["conv123456"], json!("milestone"));
    let w = handle_world_weather(Some(&tmp), Some("AtlantisNonExistentCityXYZ"), None, false, true, false);
    assert_eq!(w["error_code"], json!("OFFLINE_LOCKED"));
    let _ = fs::remove_dir_all(&tmp);
}

#[test]
fn test_helium_and_orchestrator_canonicalization_and_curve_top_model() {
    use crate::constants::{model_pricing_per_m, tool_label};
    use crate::live_sessions::get_single_session_curve_with_roots;
    use crate::metadata::canonical_model;

    // Gemini Helium variants (including tiered-xhigh & minimal) collapse cleanly into gemini-helium
    assert_eq!(
        canonical_model("gemini-helium-high"),
        ("gemini-helium".into(), "Gemini Helium".into(), Some("High".into()))
    );
    assert_eq!(
        canonical_model("gemini-helium-xhigh"),
        ("gemini-helium".into(), "Gemini Helium".into(), Some("XHigh".into()))
    );
    assert_eq!(
        canonical_model("gemini-helium-minimal"),
        ("gemini-helium".into(), "Gemini Helium".into(), Some("Minimal".into()))
    );
    assert_eq!(
        canonical_model("gemini-helium-tiered-xhigh"),
        ("gemini-helium".into(), "Gemini Helium".into(), Some("Tiered".into()))
    );
    assert_eq!(
        canonical_model("gemini-4-helium-high"),
        ("gemini-helium".into(), "Gemini Helium".into(), Some("High".into()))
    );
    assert_eq!(model_pricing_per_m("gemini-helium"), (1.25, 0.31, 10.0));

    // Orchestrator aliases (Carbon, Helium, Neon) with whitespace/casing normalization
    assert_eq!(
        canonical_model("gemini-pro-orchestrator"),
        ("orchestrator-carbon".into(), "Orchestrator (Carbon)".into(), None)
    );
    assert_eq!(
        canonical_model("  GEMINI-PRO-ORCHESTRATOR-HELIUM  "),
        ("orchestrator-helium".into(), "Orchestrator (Helium)".into(), None)
    );
    assert_eq!(
        canonical_model("  Gemini-Pro-Orchestrator-Neon "),
        ("orchestrator-neon".into(), "Orchestrator (Neon)".into(), None)
    );
    assert_eq!(model_pricing_per_m("orchestrator-helium"), (2.00, 0.25, 10.0));

    // Swarm & recent tool labels
    assert_eq!(tool_label("post_message"), "蜂群发帖");
    assert_eq!(tool_label("read_board"), "读取留言板");
    assert_eq!(tool_label("swarm_wait"), "蜂群候命");
    assert_eq!(tool_label("ask_user_question"), "需求澄清");

    // Aggregator merges gemini-helium-tiered-xhigh into gemini-helium and marks orchestrator-carbon as isOrchestrator
    let tmp = make_temp_dir("helium_agg");
    let app_root = tmp.join("antigravity");
    let data_dir = tmp.join("plugin_data");
    fs::create_dir_all(&data_dir).unwrap();
    let cid = "77777777-7777-7777-7777-777777777777";
    let now_dt = Utc::now();
    write_jsonl(
        &app_root.join("brain").join(cid).join(".system_generated/logs/transcript.jsonl"),
        &[
            json!({"type": "USER_INPUT", "source": "USER_EXPLICIT", "step_index": 0, "created_at": iso_at(now_dt, -90), "content": "测试 Helium 归并"}),
            json!({"type": "PLANNER_RESPONSE", "source": "MODEL", "model": "gemini-helium-tiered-xhigh", "step_index": 1, "created_at": iso_at(now_dt, -60), "input_tokens": 1000, "cache_read_tokens": 5000, "output_tokens": 400}),
            json!({"type": "PLANNER_RESPONSE", "source": "MODEL", "model": "gemini-helium-minimal", "step_index": 2, "created_at": iso_at(now_dt, -40), "input_tokens": 800, "cache_read_tokens": 5500, "output_tokens": 300}),
            json!({"type": "PLANNER_RESPONSE", "source": "MODEL", "model": "gemini-pro-orchestrator", "step_index": 3, "created_at": iso_at(now_dt, -20), "input_tokens": 600, "cache_read_tokens": 6000, "output_tokens": 200}),
        ],
    );
    let conn = Connection::open(app_root.join("conversation_summaries.db")).unwrap();
    conn.execute(
        "CREATE TABLE conversation_summaries (conversation_id TEXT, title TEXT, parent_conversation_id TEXT, workspace_uris TEXT, nesting_depth INTEGER)",
        [],
    )
    .unwrap();
    conn.execute(
        "INSERT INTO conversation_summaries VALUES (?1, ?2, ?3, ?4, ?5)",
        (cid, "Helium 归并验证", "", r#"["file:///E:/temp"]"#, 0i64),
    )
    .unwrap();
    drop(conn);

    let roots = vec![app_root];
    let payload = collect_heatmap_data_with_roots(&roots, Some(&data_dir), 0, false);
    let models = payload["models"].as_array().unwrap();
    assert!(
        !models.iter().any(|m| m["model"] == json!("gemini-helium-tiered")),
        "gemini-helium-tiered must not split off as a separate model"
    );
    let he = models.iter().find(|m| m["model"] == json!("gemini-helium")).unwrap();
    assert_eq!(he["displayName"], json!("Gemini Helium"));
    assert_eq!(he["calls"], json!(2));
    let oc = models.iter().find(|m| m["model"] == json!("orchestrator-carbon")).unwrap();
    assert_eq!(oc["isOrchestrator"], json!(true));

    // get_single_session_curve_with_roots must derive actual topModel from curve points even when title exists
    let curve = get_single_session_curve_with_roots(&roots, cid, true, None, None).unwrap();
    assert_eq!(curve["title"], json!("Helium 归并验证"));
    assert_eq!(curve["topModel"], json!("orchestrator-carbon"));

    let _ = fs::remove_dir_all(&tmp);
}
