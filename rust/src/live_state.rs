use crate::constants::default_app_data_roots;
use crate::metadata::{parse_iso_epoch, parse_workspace_name, strip_prefixes};
use crate::storage::{mem_cache, mtime_f64, val_to_i64};
use rusqlite::{Connection, OpenFlags};
use serde_json::{json, Map, Value};
use std::collections::{HashMap, HashSet};
use std::env;
use std::fs;
use std::io::Read;
use std::path::PathBuf;
use std::sync::{Mutex, OnceLock};
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};

#[derive(Clone)]
struct LsCacheEntry {
    roots: Vec<PathBuf>,
    addr: Option<String>,
    csrf: Option<String>,
    ts: Instant,
}

fn ls_cache() -> &'static Mutex<Option<LsCacheEntry>> {
    static LOCK: OnceLock<Mutex<Option<LsCacheEntry>>> = OnceLock::new();
    LOCK.get_or_init(|| Mutex::new(None))
}

fn is_running_status(s: &str) -> bool {
    s == "CASCADE_RUN_STATUS_RUNNING"
}

fn is_cancelling_status(s: &str) -> bool {
    s == "CASCADE_RUN_STATUS_CANCELLING"
}

fn is_waiting_status(s: &str) -> bool {
    s == "CASCADE_RUN_STATUS_WAITING_FOR_USER"
}

fn is_active_status(s: &str) -> bool {
    is_running_status(s) || is_cancelling_status(s) || is_waiting_status(s)
}

pub const UNIFIED_CONTEXT_CEILING: i64 = 512_000;

pub fn infer_max_context_tokens(_canon_model: &str, _peak_ctx: i64) -> i64 {
    UNIFIED_CONTEXT_CEILING
}

pub fn normalize_max_context_tokens(reported_max: i64, canon_model: &str, peak_ctx: i64) -> i64 {
    if reported_max > 0 {
        reported_max.min(UNIFIED_CONTEXT_CEILING)
    } else {
        infer_max_context_tokens(canon_model, peak_ctx)
    }
}

#[cfg(windows)]
fn pid_alive(pid: u32) -> bool {
    if pid == 0 {
        return false;
    }
    #[link(name = "kernel32")]
    extern "system" {
        fn OpenProcess(dwDesiredAccess: u32, bInheritHandle: i32, dwProcessId: u32) -> isize;
        fn GetExitCodeProcess(hProcess: isize, lpExitCode: *mut u32) -> i32;
        fn CloseHandle(hObject: isize) -> i32;
        fn GetLastError() -> u32;
    }
    const PROCESS_QUERY_LIMITED_INFORMATION: u32 = 0x1000;
    const ERROR_ACCESS_DENIED: u32 = 5;
    const STILL_ACTIVE: u32 = 259;
    unsafe {
        let handle = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, 0, pid);
        if handle == 0 {
            return GetLastError() == ERROR_ACCESS_DENIED;
        }
        let mut exit_code: u32 = 0;
        let ok = GetExitCodeProcess(handle, &mut exit_code);
        CloseHandle(handle);
        ok != 0 && exit_code == STILL_ACTIVE
    }
}

#[cfg(unix)]
fn pid_alive(pid: u32) -> bool {
    if pid == 0 || pid > i32::MAX as u32 {
        return false;
    }
    extern "C" {
        fn kill(pid: i32, sig: i32) -> i32;
    }
    let rc = unsafe { kill(pid as i32, 0) };
    rc == 0 || std::io::Error::last_os_error().raw_os_error() == Some(1)
}

#[cfg(not(any(windows, unix)))]
fn pid_alive(pid: u32) -> bool {
    pid > 0
}

fn shared_ls_agent() -> &'static ureq::Agent {
    static AGENT: OnceLock<ureq::Agent> = OnceLock::new();
    AGENT.get_or_init(|| {
        ureq::AgentBuilder::new()
            .timeout_connect(Duration::from_millis(300))
            .timeout_read(Duration::from_secs(3))
            .timeout_write(Duration::from_secs(2))
            .build()
    })
}

fn probe_health(addr: &str, timeout: Duration) -> bool {
    matches!(
        shared_ls_agent()
            .get(&format!("http://{addr}/healthz"))
            .timeout(timeout)
            .call(),
        Ok(resp) if resp.status() == 200
    )
}

pub fn find_language_server_info(
    roots: &[PathBuf],
    force_refresh: bool,
) -> (Option<String>, Option<String>) {
    if let (Ok(env_addr), Ok(env_csrf)) = (
        env::var("ANTIGRAVITY_LS_ADDRESS"),
        env::var("ANTIGRAVITY_CSRF_TOKEN"),
    ) {
        let addr_c = env_addr.trim().replace("localhost:", "127.0.0.1:");
        let csrf_c = env_csrf.trim().to_string();
        if !addr_c.is_empty() && !csrf_c.is_empty() {
            return (Some(addr_c), Some(csrf_c));
        }
    }

    let now = Instant::now();
    if !force_refresh {
        if let Ok(g) = ls_cache().lock() {
            if let Some(c) = g.as_ref() {
                if c.roots == roots
                    && c.addr.is_some()
                    && c.csrf.is_some()
                    && now.duration_since(c.ts) < Duration::from_secs(25)
                {
                    return (c.addr.clone(), c.csrf.clone());
                }
            }
        }
    }

    let mut candidates: Vec<(f64, PathBuf)> = Vec::new();
    for root in roots {
        let ddir = root.join("daemon");
        if !ddir.is_dir() {
            continue;
        }
        if let Ok(rd) = fs::read_dir(&ddir) {
            for entry in rd.flatten() {
                let name = entry.file_name().to_string_lossy().to_string();
                if !name.ends_with(".json") {
                    continue;
                }
                let p = entry.path();
                if let Ok(st) = fs::metadata(&p) {
                    candidates.push((mtime_f64(&st), p));
                }
            }
        }
    }

    candidates.sort_by(|a, b| b.0.partial_cmp(&a.0).unwrap_or(std::cmp::Ordering::Equal));
    for (_, fp) in candidates.into_iter().take(8) {
        let Ok(raw) = fs::read_to_string(&fp) else {
            continue;
        };
        let Ok(info) = serde_json::from_str::<Value>(&raw) else {
            continue;
        };
        if let Some(pid) = info.get("pid").and_then(|v| v.as_u64()) {
            if !pid_alive(pid as u32) {
                continue;
            }
        }
        let port = info
            .get("httpPort")
            .and_then(|v| v.as_u64().or_else(|| v.as_str().and_then(|s| s.parse().ok())));
        let csrf = info.get("csrfToken").and_then(|v| v.as_str()).unwrap_or("");
        let (Some(port), false) = (port, csrf.is_empty()) else {
            continue;
        };
        let addr = format!("127.0.0.1:{port}");
        if probe_health(&addr, Duration::from_millis(350)) {
            if let Ok(mut g) = ls_cache().lock() {
                *g = Some(LsCacheEntry {
                    roots: roots.to_vec(),
                    addr: Some(addr.clone()),
                    csrf: Some(csrf.to_string()),
                    ts: now,
                });
            }
            return (Some(addr), Some(csrf.to_string()));
        }
    }

    if let Ok(mut g) = ls_cache().lock() {
        *g = Some(LsCacheEntry {
            roots: roots.to_vec(),
            addr: None,
            csrf: None,
            ts: now,
        });
    }
    (None, None)
}

fn rpc_ls(method: &str, payload: Value, addr: &str, csrf: &str, timeout: Duration) -> Option<Value> {
    let url = format!("http://{addr}/exa.language_server_pb.LanguageServerService/{method}");
    let body_str = serde_json::to_string(&payload).unwrap_or_else(|_| "{}".to_string());
    let resp = shared_ls_agent()
        .post(&url)
        .timeout(timeout)
        .set("Content-Type", "application/json")
        .set("Connect-Protocol-Version", "1")
        .set("x-antigravity-csrf-token", csrf)
        .set("x-codeium-csrf-token", csrf)
        .send_string(&body_str)
        .ok()?;
    let text = resp.into_string().ok()?;
    if text.trim().is_empty() {
        return Some(json!({}));
    }
    match serde_json::from_str::<Value>(&text).ok()? {
        Value::Object(map) => Some(Value::Object(map)),
        _ => Some(json!({})),
    }
}

fn stream_agent_state_snapshot(cid: &str, addr: &str, csrf: &str, timeout: Duration) -> Value {
    if cid.is_empty() {
        return json!({});
    }
    let url = format!(
        "http://{addr}/exa.language_server_pb.LanguageServerService/StreamAgentStateUpdates"
    );
    let payload = json!({
        "conversationId": cid,
        "initialStepsPageBounds": {"startIndex": 0, "endIndexExclusive": 0},
        "initialGeneratorMetadatasPageBounds": {"startIndex": 0, "endIndexExclusive": 0},
        "initialExecutorMetadatasPageBounds": {"startIndex": 0, "endIndexExclusive": 0},
        "disableRehydration": true,
    });
    let Ok(raw_json) = serde_json::to_vec(&payload) else {
        return json!({});
    };
    let len_u32 = raw_json.len() as u32;
    let mut frame = Vec::with_capacity(5 + raw_json.len());
    frame.push(0u8);
    frame.extend_from_slice(&len_u32.to_be_bytes());
    frame.extend_from_slice(&raw_json);

    let Ok(resp) = shared_ls_agent()
        .post(&url)
        .timeout(timeout)
        .set("Content-Type", "application/connect+json")
        .set("Connect-Protocol-Version", "1")
        .set("x-antigravity-csrf-token", csrf)
        .set("x-codeium-csrf-token", csrf)
        .send_bytes(&frame)
    else {
        return json!({});
    };

    let mut reader = resp.into_reader();
    let mut hdr = [0u8; 5];
    if reader.read_exact(&mut hdr).is_err() {
        return json!({});
    }
    let flags = hdr[0];
    let length = u32::from_be_bytes([hdr[1], hdr[2], hdr[3], hdr[4]]) as usize;
    if flags != 0 || length == 0 || length > 16 * 1024 * 1024 {
        return json!({});
    }
    let mut body = vec![0u8; length];
    if reader.read_exact(&mut body).is_err() {
        return json!({});
    }
    let Ok(obj) = serde_json::from_slice::<Value>(&body) else {
        return json!({});
    };
    if let Some(upd) = obj.get("update").filter(|u| u.is_object()) {
        upd.clone()
    } else {
        json!({})
    }
}

fn load_db_runtime_rows(roots: &[PathBuf]) -> HashMap<String, Value> {
    let mut rows = HashMap::new();
    for root in roots {
        let db = root.join("conversation_summaries.db");
        if !db.is_file() {
            continue;
        }
        let Ok(conn) = Connection::open_with_flags(&db, OpenFlags::SQLITE_OPEN_READ_ONLY) else {
            continue;
        };
        let _ = conn.busy_timeout(Duration::from_millis(1000));
        let mut cols = HashSet::new();
        if let Ok(mut pragma) = conn.prepare("PRAGMA table_info(conversation_summaries)") {
            if let Ok(col_rows) = pragma.query_map([], |r| r.get::<_, String>(1)) {
                for c in col_rows.flatten() {
                    cols.insert(c);
                }
            }
        }
        let mut sel_cols = vec![
            "conversation_id",
            "title",
            "parent_conversation_id",
            "workspace_uris",
        ];
        for opt in [
            "status",
            "not_fully_idle",
            "step_count",
            "last_modified_time",
            "last_user_input_time",
        ] {
            if cols.contains(opt) {
                sel_cols.push(opt);
            }
        }
        let sql = format!("SELECT {} FROM conversation_summaries", sel_cols.join(", "));
        let Ok(mut stmt) = conn.prepare(&sql) else {
            continue;
        };
        let Ok(qrows) = stmt.query_map([], |r| {
            let mut rec: HashMap<String, Value> = HashMap::new();
            for (idx, col_name) in sel_cols.iter().enumerate() {
                let val = match r.get_ref(idx)? {
                    rusqlite::types::ValueRef::Null => Value::Null,
                    rusqlite::types::ValueRef::Integer(i) => json!(i),
                    rusqlite::types::ValueRef::Real(f) => json!(f),
                    rusqlite::types::ValueRef::Text(t) => json!(String::from_utf8_lossy(t).to_string()),
                    rusqlite::types::ValueRef::Blob(_) => Value::Null,
                };
                rec.insert((*col_name).to_string(), val);
            }
            Ok(rec)
        }) else {
            continue;
        };

        for rec in qrows.flatten() {
            let cid = rec
                .get("conversation_id")
                .and_then(|v| v.as_str())
                .unwrap_or("")
                .to_string();
            if cid.is_empty() || rows.contains_key(&cid) {
                continue;
            }
            let title_raw = rec.get("title").and_then(|v| v.as_str()).unwrap_or("");
            let parent_id = rec
                .get("parent_conversation_id")
                .and_then(|v| v.as_str())
                .unwrap_or("");
            let ws_raw = rec.get("workspace_uris").and_then(|v| v.as_str()).unwrap_or("");
            let status = rec.get("status").and_then(|v| v.as_str()).unwrap_or("");
            let not_fully_idle = rec
                .get("not_fully_idle")
                .map(|v| match v {
                    Value::Bool(b) => *b,
                    Value::Number(n) => n.as_i64().is_some_and(|x| x != 0),
                    _ => false,
                })
                .unwrap_or(false);
            let step_count = rec
                .get("step_count")
                .and_then(|v| v.as_i64().or_else(|| v.as_f64().map(|f| f as i64)))
                .unwrap_or(0);
            let last_mod = rec.get("last_modified_time").and_then(|v| v.as_str());
            let last_ui = rec.get("last_user_input_time").and_then(|v| v.as_str());

            rows.insert(
                cid,
                json!({
                    "title": strip_prefixes(title_raw),
                    "parentId": parent_id,
                    "workspace": parse_workspace_name(ws_raw),
                    "status": status,
                    "notFullyIdle": not_fully_idle,
                    "stepCount": step_count,
                    "lastModifiedTs": parse_iso_epoch(last_mod),
                    "lastUserInputTs": parse_iso_epoch(last_ui),
                }),
            );
        }
    }
    rows
}

fn normalize_run_state(status: &str, has_bg: bool) -> &'static str {
    if is_running_status(status) {
        return "running";
    }
    if is_cancelling_status(status) {
        return "cancelling";
    }
    if is_waiting_status(status) {
        return "waiting";
    }
    if has_bg {
        return "running";
    }
    "idle"
}

pub fn now_epoch() -> f64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_secs_f64())
        .unwrap_or(0.0)
}

pub fn fetch_live_runtime_index_with_roots(
    roots: &[PathBuf],
    max_live_probe: usize,
    extra_probe_ids: &[String],
) -> Value {
    let use_ttl = roots == default_app_data_roots().as_slice();
    let rt_key = format!(
        "{:?}|{}|{:?}",
        roots, max_live_probe, extra_probe_ids
    );
    let now_m = Instant::now();
    if use_ttl {
        if let Ok(g) = mem_cache().lock() {
            if let Some((ts, cached)) = g.runtime_index_cache.get(&rt_key) {
                if now_m.duration_since(*ts) < Duration::from_secs_f64(2.5) {
                    return cached.clone();
                }
            }
        }
    }

    let now = now_epoch();
    let (addr, csrf) = find_language_server_info(roots, false);
    let mut connected = false;
    let mut trajs: Map<String, Value> = Map::new();
    let mut bg_tasks: HashMap<String, Vec<Value>> = HashMap::new();

    // Run local SQLite DB read + GetAllCascadeTrajectories + ListBackgroundTasks concurrently!
    let (db_rows, traj_opt, bg_opt) = std::thread::scope(|s| {
        let db_h = s.spawn(|| load_db_runtime_rows(roots));
        let (traj_h, bg_h) = if let (Some(addr_s), Some(csrf_s)) = (addr.as_deref(), csrf.as_deref()) {
            (
                Some(s.spawn(move || {
                    rpc_ls(
                        "GetAllCascadeTrajectories",
                        json!({}),
                        addr_s,
                        csrf_s,
                        Duration::from_millis(1600),
                    )
                })),
                Some(s.spawn(move || {
                    rpc_ls(
                        "ListBackgroundTasks",
                        json!({}),
                        addr_s,
                        csrf_s,
                        Duration::from_millis(1000),
                    )
                })),
            )
        } else {
            (None, None)
        };
        let db = db_h.join().unwrap_or_default();
        let tr = traj_h.and_then(|h| h.join().ok()).flatten();
        let bg = bg_h.and_then(|h| h.join().ok()).flatten();
        (db, tr, bg)
    });

    if let Some(traj_resp) = traj_opt {
        connected = true;
        if let Some(Value::Object(raw_sum)) = traj_resp.get("trajectorySummaries") {
            for (k, v) in raw_sum {
                if !k.is_empty() && v.is_object() {
                    trajs.insert(k.clone(), v.clone());
                }
            }
        }
        if let Some(bg_resp) = bg_opt {
            if let Some(Value::Array(tasks)) = bg_resp.get("tasks") {
                for entry in tasks {
                    let cid = entry
                        .get("conversationId")
                        .and_then(|v| v.as_str())
                        .unwrap_or("");
                    let Some(task) = entry.get("task").filter(|t| t.is_object()) else {
                        continue;
                    };
                    if cid.is_empty() {
                        continue;
                    }
                    let task_id = task.get("taskId").and_then(|v| v.as_str()).unwrap_or("");
                    let tool_name = task.get("toolName").and_then(|v| v.as_str()).unwrap_or("");
                    let summary = task
                        .get("toolSummary")
                        .and_then(|v| v.as_str())
                        .filter(|s| !s.is_empty())
                        .unwrap_or(if tool_name.is_empty() { "后台任务" } else { tool_name });
                    let is_daemon = task
                        .get("isDaemon")
                        .and_then(|v| v.as_bool())
                        .unwrap_or(false);
                    bg_tasks.entry(cid.to_string()).or_default().push(json!({
                        "taskId": task_id,
                        "toolName": tool_name,
                        "summary": summary,
                        "isDaemon": is_daemon,
                    }));
                }
            }
        }
    }

    let mut runtime_map: Map<String, Value> = Map::new();
    let mut active_child_roots: HashSet<String> = HashSet::new();

    if connected {
        for (cid, t) in &trajs {
            let meta = t.get("trajectoryMetadata");
            let parent_id = meta
                .and_then(|m| m.get("parentConversationId"))
                .and_then(|v| v.as_str())
                .filter(|s| !s.is_empty())
                .or_else(|| {
                    db_rows
                        .get(cid)
                        .and_then(|d| d.get("parentId"))
                        .and_then(|v| v.as_str())
                        .filter(|s| !s.is_empty())
                })
                .unwrap_or("");
            let root_id = meta
                .and_then(|m| m.get("rootConversationId"))
                .and_then(|v| v.as_str())
                .unwrap_or("");
            let is_child = !parent_id.is_empty() || (!root_id.is_empty() && root_id != cid);
            let status = t
                .get("status")
                .and_then(|v| v.as_str())
                .filter(|s| !s.is_empty())
                .unwrap_or("CASCADE_RUN_STATUS_IDLE");
            if is_child && is_active_status(status) {
                let target_root = if !root_id.is_empty() {
                    root_id
                } else {
                    parent_id
                };
                if !target_root.is_empty() {
                    active_child_roots.insert(target_root.to_string());
                }
                continue;
            }
            if is_child {
                continue;
            }

            let tasks = bg_tasks.get(cid).cloned().unwrap_or_default();
            let run_state = normalize_run_state(status, !tasks.is_empty());
            let ann = t.get("annotations");
            let db_info = db_rows.get(cid);
            let raw_title_src = ann
                .and_then(|a| a.get("title"))
                .and_then(|v| v.as_str())
                .filter(|s| !s.is_empty())
                .or_else(|| t.get("summary").and_then(|v| v.as_str()).filter(|s| !s.is_empty()))
                .or_else(|| {
                    db_info
                        .and_then(|d| d.get("title"))
                        .and_then(|v| v.as_str())
                        .filter(|s| !s.is_empty())
                })
                .unwrap_or("");
            let created_ts = parse_iso_epoch(
                meta.and_then(|m| m.get("createdAt"))
                    .and_then(|v| v.as_str())
                    .filter(|s| !s.is_empty())
                    .or_else(|| {
                        t.get("createdTime")
                            .and_then(|v| v.as_str())
                            .filter(|s| !s.is_empty())
                    }),
            );
            let mut mod_ts = parse_iso_epoch(t.get("lastModifiedTime").and_then(|v| v.as_str()));
            if mod_ts <= 0.0 {
                mod_ts = db_info
                    .and_then(|d| d.get("lastModifiedTs"))
                    .and_then(|v| v.as_f64())
                    .unwrap_or(0.0);
            }
            let mut last_ui_ts = parse_iso_epoch(t.get("lastUserInputTime").and_then(|v| v.as_str()));
            if last_ui_ts <= 0.0 {
                last_ui_ts = db_info
                    .and_then(|d| d.get("lastUserInputTs"))
                    .and_then(|v| v.as_f64())
                    .unwrap_or(0.0);
            }
            let ws = db_info
                .and_then(|d| d.get("workspace"))
                .and_then(|v| v.as_str())
                .unwrap_or("");
            let step_count = t
                .get("stepCount")
                .and_then(|v| v.as_i64().or_else(|| v.as_f64().map(|f| f as i64)))
                .unwrap_or(0);

            runtime_map.insert(
                cid.clone(),
                json!({
                    "id": cid,
                    "title": strip_prefixes(raw_title_src),
                    "workspace": ws,
                    "runState": run_state,
                    "rawStatus": status,
                    "hasBgTask": !tasks.is_empty(),
                    "bgTasks": tasks,
                    "activeChild": false,
                    "stepCount": step_count,
                    "createdTs": created_ts,
                    "lastModifiedTs": mod_ts,
                    "lastUserInputTs": last_ui_ts,
                }),
            );
        }

        for root_cid in active_child_roots {
            if let Some(Value::Object(obj)) = runtime_map.get_mut(&root_cid) {
                obj.insert("activeChild".into(), json!(true));
                if obj.get("runState").and_then(|v| v.as_str()) == Some("idle") {
                    obj.insert("runState".into(), json!("running"));
                }
            }
        }
    } else {
        for (cid, db_info) in &db_rows {
            let parent_id = db_info.get("parentId").and_then(|v| v.as_str()).unwrap_or("");
            if !parent_id.is_empty() {
                continue;
            }
            let mod_ts = db_info
                .get("lastModifiedTs")
                .and_then(|v| v.as_f64())
                .unwrap_or(0.0);
            let raw_status = db_info.get("status").and_then(|v| v.as_str()).unwrap_or("");
            let not_fully_idle = db_info
                .get("notFullyIdle")
                .and_then(|v| v.as_bool())
                .unwrap_or(false);
            let is_recent_live = mod_ts > 0.0 && (now - mod_ts) <= 300.0;
            let run_state = if is_recent_live && (is_active_status(raw_status) || not_fully_idle) {
                normalize_run_state(
                    if raw_status.is_empty() {
                        "CASCADE_RUN_STATUS_RUNNING"
                    } else {
                        raw_status
                    },
                    false,
                )
            } else {
                "idle"
            };
            runtime_map.insert(
                cid.clone(),
                json!({
                    "id": cid,
                    "title": db_info.get("title").and_then(|v| v.as_str()).unwrap_or(""),
                    "workspace": db_info.get("workspace").and_then(|v| v.as_str()).unwrap_or(""),
                    "runState": run_state,
                    "rawStatus": raw_status,
                    "hasBgTask": false,
                    "bgTasks": [],
                    "activeChild": false,
                    "stepCount": db_info.get("stepCount").and_then(|v| v.as_i64()).unwrap_or(0),
                    "createdTs": 0.0,
                    "lastModifiedTs": mod_ts,
                    "lastUserInputTs": db_info.get("lastUserInputTs").and_then(|v| v.as_f64()).unwrap_or(0.0),
                }),
            );
        }
    }

    let mut live_snapshots: Map<String, Value> = Map::new();
    if connected {
        if let (Some(addr_s), Some(csrf_s)) = (addr.as_deref(), csrf.as_deref()) {
            let mut probe_ids: Vec<String> = runtime_map
                .iter()
                .filter(|(_, info)| {
                    info.get("runState").and_then(|v| v.as_str()) != Some("idle")
                })
                .map(|(cid, _)| cid.clone())
                .take(max_live_probe)
                .collect();
            for eid in extra_probe_ids {
                if !eid.is_empty()
                    && !probe_ids.contains(eid)
                    && probe_ids.len() < max_live_probe + 2
                {
                    probe_ids.push(eid.clone());
                }
            }
            if !probe_ids.is_empty() {
                let results: Vec<(String, Value)> = std::thread::scope(|s| {
                    let mut handles = Vec::with_capacity(probe_ids.len());
                    for cid in &probe_ids {
                        let cid_c = cid.clone();
                        handles.push(s.spawn(move || {
                            let upd = stream_agent_state_snapshot(
                                &cid_c,
                                addr_s,
                                csrf_s,
                                Duration::from_millis(1200),
                            );
                            (cid_c, upd)
                        }));
                    }
                    handles
                        .into_iter()
                        .filter_map(|h| h.join().ok())
                        .collect()
                });

                for (cid, upd) in results {
                    if !upd.is_object() || upd.as_object().is_none_or(|m| m.is_empty()) {
                        continue;
                    }
                    let ctx_usage = upd.get("contextWindowUsage");
                    let steps_len = upd
                        .get("mainTrajectoryUpdate")
                        .and_then(|m| m.get("stepsUpdate"))
                        .and_then(|s| s.get("totalLength"))
                        .and_then(val_to_i64)
                        .unwrap_or(0);
                    let live_status = upd.get("status").and_then(|v| v.as_str()).unwrap_or("");
                    let exec_status = upd
                        .get("executorLoopStatus")
                        .and_then(|v| v.as_str())
                        .unwrap_or("");
                    if let Some(Value::Object(rt_obj)) = runtime_map.get_mut(&cid) {
                        if is_running_status(live_status) || is_running_status(exec_status) {
                            rt_obj.insert("runState".into(), json!("running"));
                        } else if is_cancelling_status(live_status) {
                            rt_obj.insert("runState".into(), json!("cancelling"));
                        }
                        if steps_len > 0 {
                            let prev_sc = rt_obj.get("stepCount").and_then(val_to_i64).unwrap_or(0);
                            rt_obj.insert("stepCount".into(), json!(prev_sc.max(steps_len)));
                        }
                    }
                    let mut groups = Vec::new();
                    if let Some(Value::Array(arr)) =
                        ctx_usage.and_then(|c| c.get("tokenGroups"))
                    {
                        for g in arr {
                            let nt = g.get("numTokens").and_then(val_to_i64).unwrap_or(0);
                            if g.is_object() && nt > 0 {
                                let gn = g.get("name").and_then(|v| v.as_str()).unwrap_or("");
                                groups.push(json!({"name": gn, "tokens": nt}));
                            }
                        }
                    }
                    let ctx_used = ctx_usage
                        .and_then(|c| c.get("estimatedTokensUsed"))
                        .and_then(val_to_i64)
                        .unwrap_or(0);
                    let ctx_max_raw = ctx_usage
                        .and_then(|c| c.get("maxContextTokens"))
                        .and_then(val_to_i64)
                        .unwrap_or(0);
                    let ctx_max = if ctx_max_raw > 0 {
                        ctx_max_raw.min(UNIFIED_CONTEXT_CEILING)
                    } else {
                        0
                    };
                    let ctx_step = ctx_usage
                        .and_then(|c| c.get("lastStepIndex"))
                        .and_then(val_to_i64)
                        .unwrap_or(0);
                    live_snapshots.insert(
                        cid,
                        json!({
                            "status": live_status,
                            "executorStatus": exec_status,
                            "stepCount": steps_len,
                            "ctxUsed": ctx_used,
                            "ctxMax": ctx_max,
                            "ctxStepIndex": ctx_step,
                            "tokenGroups": groups,
                        }),
                    );
                }
            }
        }
    }

    let out = json!({
        "connected": connected,
        "runtimeMap": Value::Object(runtime_map),
        "dbRows": db_rows,
        "liveSnapshots": Value::Object(live_snapshots),
    });
    if use_ttl {
        if let Ok(mut g) = mem_cache().lock() {
            if g.runtime_index_cache.len() >= 8 {
                g.runtime_index_cache.clear();
            }
            g.runtime_index_cache.insert(rt_key, (now_m, out.clone()));
        }
    }
    out
}
