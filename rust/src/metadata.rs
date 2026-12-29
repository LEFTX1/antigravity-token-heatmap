use crate::constants::{
    archetype_def, container_skip_dirs, generic_dirs, is_read_tool, is_write_tool, known_bins,
    model_labels, model_pricing_per_m, skip_shell_noise, ARCHETYPE_DEFS, EFFORT_SUFFIXES,
    PS_CMDLET_PREFIXES,
};
use crate::parser::FileRwRow;
use crate::storage::{mem_cache, mtime_f64, plugin_root};
use ahash::AHashMap;
use chrono::{Duration, Local, NaiveDate, TimeZone};
use memchr::memmem;
use regex::Regex;
use rusqlite::{Connection, OpenFlags};
use serde_json::Value;
use std::collections::{HashMap, HashSet};
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::{Mutex, OnceLock};

#[derive(Clone, Default)]
pub struct ConvMeta {
    pub titles: HashMap<String, String>,
    pub children: HashSet<String>,
    pub workspaces: HashMap<String, String>,
    pub ws_paths: HashMap<String, String>,
    pub parent_map: HashMap<String, String>,
    pub max_nesting: i64,
    pub archived: HashSet<String>,
    pub live_pbs: HashSet<String>,
    pub has_conv_dir: bool,
}

fn wrapper_tag_re() -> &'static Regex {
    static RE: OnceLock<Regex> = OnceLock::new();
    RE.get_or_init(|| {
        Regex::new(r"(?s)<(?:ADDITIONAL_METADATA|CONTEXT_SUMMARY|USER_SETTINGS_CHANGE|SYSTEM_MESSAGE|EPHEMERAL_MESSAGE|ATTACHMENT)[^>]*>.*?</(?:ADDITIONAL_METADATA|CONTEXT_SUMMARY|USER_SETTINGS_CHANGE|SYSTEM_MESSAGE|EPHEMERAL_MESSAGE|ATTACHMENT)>").unwrap()
    })
}

pub fn canonical_model(model_id: &str) -> (String, String, Option<String>) {
    let low_id = model_id.trim().to_ascii_lowercase();
    let labels = model_labels();
    match low_id.as_str() {
        "" | "unknown" | "gemini-pro-orchestrator-neon" | "orchestrator-neon" => {
            return (
                "orchestrator-neon".to_string(),
                labels
                    .get("orchestrator-neon")
                    .copied()
                    .unwrap_or("Orchestrator (Neon)")
                    .to_string(),
                None,
            );
        }
        "gemini-pro-orchestrator" | "gemini-pro-orchestrator-carbon" | "orchestrator-carbon" => {
            return (
                "orchestrator-carbon".to_string(),
                labels
                    .get("orchestrator-carbon")
                    .copied()
                    .unwrap_or("Orchestrator (Carbon)")
                    .to_string(),
                None,
            );
        }
        "gemini-pro-orchestrator-helium" | "orchestrator-helium" => {
            return (
                "orchestrator-helium".to_string(),
                labels
                    .get("orchestrator-helium")
                    .copied()
                    .unwrap_or("Orchestrator (Helium)")
                    .to_string(),
                None,
            );
        }
        _ => {}
    }
    let mut effort: Option<String> = None;
    let mut base_id = low_id.clone();
    for (suf, lbl) in EFFORT_SUFFIXES {
        if low_id.ends_with(suf) {
            base_id = low_id[..low_id.len() - suf.len()].to_string();
            effort = Some((*lbl).to_string());
            break;
        }
    }
    if base_id == "gemini-4-helium" {
        base_id = "gemini-helium".to_string();
    }
    let label = if let Some(l) = labels.get(base_id.as_str()).or_else(|| labels.get(low_id.as_str())) {
        (*l).to_string()
    } else if let Some(rest) = base_id.strip_prefix("model_placeholder_") {
        format!("Preview {}", rest.to_ascii_uppercase())
    } else {
        let normalized = base_id.replace("-4-6", "-4.6").replace("-5-5", "-5.5");
        normalized
            .split('-')
            .filter(|p| !p.is_empty())
            .map(|p| {
                let mut chs = p.chars();
                match chs.next() {
                    Some(c) if c.is_ascii_digit() => p.to_string(),
                    Some(c) => {
                        let up: String = c.to_uppercase().collect();
                        format!("{up}{}", chs.as_str())
                    }
                    None => String::new(),
                }
            })
            .collect::<Vec<_>>()
            .join(" ")
    };
    (base_id, label, effort)
}

pub fn calc_model_usd(canon_id: &str, inp: i64, ca: i64, out: i64) -> (f64, f64, f64) {
    let (r_in, r_ca, r_out) = model_pricing_per_m(canon_id);
    let wo = ((inp + ca) as f64 * r_in + out as f64 * r_out) / 1_000_000.0;
    let act = (inp as f64 * r_in + ca as f64 * r_ca + out as f64 * r_out) / 1_000_000.0;
    (wo, act, (wo - act).max(0.0))
}

pub fn strip_prefixes(title: &str) -> String {
    if title.is_empty() {
        return String::new();
    }
    static RE_LEAD: OnceLock<Regex> = OnceLock::new();
    static RE_TRAIL: OnceLock<Regex> = OnceLock::new();
    let lead = RE_LEAD.get_or_init(|| {
        Regex::new(r"^(?:(?:🟢|🟡|🔵)\s*|\[?[🟠🔴]\s*\d+(?:\.\d+)?[kM]\]?\s*)+").unwrap()
    });
    let trail = RE_TRAIL.get_or_init(|| {
        Regex::new(r"(?:\s*\[?[🟠🔴]\s*\d+(?:\.\d+)?[kM]\]?)+$").unwrap()
    });
    let s1 = lead.replace_all(title, "");
    let s2 = trail.replace_all(&s1, "");
    s2.trim().to_string()
}

pub fn normalize_win_or_unix_path(raw: &str) -> String {
    if raw.is_empty() {
        return String::new();
    }
    let sep = if cfg!(windows) { '\\' } else { '/' };
    let replaced = raw.replace(['/', '\\'], &sep.to_string());
    let parts: Vec<&str> = replaced.split(sep).filter(|s| !s.is_empty() && *s != ".").collect();
    let mut joined = parts.join(&sep.to_string());
    if replaced.starts_with(sep) && !joined.starts_with(sep) {
        joined.insert(0, sep);
    }
    joined
}

pub fn parse_workspace_path(raw_ws: &str) -> String {
    if raw_ws.is_empty() {
        return String::new();
    }
    let mut uri = String::new();
    match serde_json::from_str::<Value>(raw_ws) {
        Ok(Value::Array(arr)) => {
            if let Some(s) = arr.first().and_then(|v| v.as_str()) {
                uri = s.to_string();
            }
        }
        Ok(_) => return String::new(),
        Err(_) => {
            uri = raw_ws.to_string();
        }
    }
    if uri.is_empty() {
        return String::new();
    }
    let mut p = percent_decode_str(&uri);
    if let Some(rest) = p.strip_prefix("file:///") {
        p = rest.to_string();
    } else if let Some(rest) = p.strip_prefix("file://") {
        p = rest.to_string();
    }
    p = p.trim_end_matches(['/', '\\']).to_string();
    if p.is_empty() {
        String::new()
    } else {
        normalize_win_or_unix_path(&p)
    }
}

pub fn percent_decode_str(input: &str) -> String {
    let bytes = input.as_bytes();
    let mut out = Vec::with_capacity(bytes.len());
    let mut i = 0;
    while i < bytes.len() {
        if bytes[i] == b'%' && i + 2 < bytes.len() {
            if let (Some(h), Some(l)) = (
                (bytes[i + 1] as char).to_digit(16),
                (bytes[i + 2] as char).to_digit(16),
            ) {
                out.push(((h << 4) | l) as u8);
                i += 3;
                continue;
            }
        }
        out.push(bytes[i]);
        i += 1;
    }
    String::from_utf8_lossy(&out).to_string()
}

fn basename_for_workspace(full_p: &str) -> String {
    if full_p.is_empty() {
        return String::new();
    }
    let bn = full_p
        .replace('\\', "/")
        .rsplit('/')
        .next()
        .unwrap_or("")
        .to_string();
    // Match Python os.path.basename("C:\\") == "" for bare Windows drive roots.
    if bn.len() == 2 && bn.as_bytes()[0].is_ascii_alphabetic() && bn.as_bytes()[1] == b':' {
        return String::new();
    }
    bn
}

pub fn parse_workspace_name(raw_ws: &str) -> String {
    let full_p = parse_workspace_path(raw_ws);
    basename_for_workspace(&full_p)
}

fn parse_pbtxt_fast(bytes: &[u8]) -> (bool, Option<String>) {
    let is_arch =
        memmem::find(bytes, b"archived:true").is_some() || memmem::find(bytes, b"archived: true").is_some();
    let title = memmem::find(bytes, b"title:\"").and_then(|pos| {
        let start = pos + 7;
        let rest = bytes.get(start..)?;
        let mut i = 0usize;
        while i < rest.len() {
            if rest[i] == b'\\' {
                i += 2;
                continue;
            }
            if rest[i] == b'"' {
                let raw = String::from_utf8_lossy(&rest[..i]);
                let clean = strip_prefixes(&raw);
                return if clean.is_empty() { None } else { Some(clean) };
            }
            i += 1;
        }
        None
    });
    (is_arch, title)
}

pub fn load_conv_meta_with_roots(roots: &[PathBuf]) -> ConvMeta {
    let mut sig_parts = Vec::with_capacity(roots.len());
    for root in roots {
        let db = root.join("conversation_summaries.db");
        let wal = root.join("conversation_summaries.db-wal");
        let annot = root.join("annotations");
        let convs = root.join("conversations");
        let db_mt = fs::metadata(&db).map(|m| mtime_f64(&m)).unwrap_or(0.0);
        let (wal_mt, wal_sz) = fs::metadata(&wal)
            .map(|m| (mtime_f64(&m), m.len()))
            .unwrap_or((0.0, 0));
        let an_mt = fs::metadata(&annot).map(|m| mtime_f64(&m)).unwrap_or(0.0);
        let cv_mt = fs::metadata(&convs).map(|m| mtime_f64(&m)).unwrap_or(0.0);
        sig_parts.push((db_mt, wal_mt, wal_sz, an_mt, cv_mt));
    }

    if let Ok(guard) = mem_cache().lock() {
        if let Some((cached_sig, cached_val)) = guard.meta_by_roots.get(roots) {
            if *cached_sig == sig_parts {
                return cached_val.clone();
            }
        }
    }

    let prev_annot: HashMap<PathBuf, (f64, u64, bool, Option<String>)> = mem_cache()
        .lock()
        .map(|g| g.annot_file_cache.clone())
        .unwrap_or_default();

    let mut meta = ConvMeta::default();
    let mut all_updated_annot: Vec<(PathBuf, (f64, u64, bool, Option<String>))> = Vec::new();

    for root in roots {
        let db_path = root.join("conversation_summaries.db");
        let convs_dir = root.join("conversations");
        let annot_dir = root.join("annotations");

        // Run SQLite summary scan, conversations dir scan, and multi-threaded annotations scan concurrently!
        let (db_res, conv_res, annot_res) = std::thread::scope(|s| {
            let db_h = s.spawn(|| {
                let mut titles: HashMap<String, String> = HashMap::new();
                let mut children: HashSet<String> = HashSet::new();
                let mut parent_map: HashMap<String, String> = HashMap::new();
                let mut workspaces: HashMap<String, String> = HashMap::new();
                let mut ws_paths: HashMap<String, String> = HashMap::new();
                let mut max_nesting = 0i64;
                if db_path.is_file() {
                    if let Ok(conn) = Connection::open_with_flags(&db_path, OpenFlags::SQLITE_OPEN_READ_ONLY) {
                        let _ = conn.busy_timeout(std::time::Duration::from_millis(1500));
                        if let Ok(mut stmt) = conn.prepare(
                            "SELECT conversation_id, title, parent_conversation_id, workspace_uris, nesting_depth FROM conversation_summaries",
                        ) {
                            if let Ok(rows) = stmt.query_map([], |r| {
                                let cid: Option<String> = r.get(0)?;
                                let title: Option<String> = r.get(1)?;
                                let parent: Option<String> = r.get(2)?;
                                let ws_raw: Option<String> = r.get(3)?;
                                let nest: Option<i64> = r.get(4)?;
                                Ok((cid, title, parent, ws_raw, nest))
                            }) {
                                for row in rows.flatten() {
                                    let Some(cid) = row.0.filter(|s| !s.is_empty()) else {
                                        continue;
                                    };
                                    if let Some(parent) = row.2.filter(|s| !s.is_empty()) {
                                        children.insert(cid.clone());
                                        parent_map.entry(cid.clone()).or_insert(parent);
                                    }
                                    if let Some(n) = row.4 {
                                        if n > max_nesting {
                                            max_nesting = n;
                                        }
                                    }
                                    if let Some(ws_raw) = row.3.filter(|s| !s.is_empty()) {
                                        if !workspaces.contains_key(&cid) {
                                            let ws_full = parse_workspace_path(&ws_raw);
                                            let ws_name = basename_for_workspace(&ws_full);
                                            if !ws_name.is_empty() {
                                                workspaces.insert(cid.clone(), ws_name);
                                            }
                                            if !ws_full.is_empty() {
                                                ws_paths.insert(cid.clone(), ws_full);
                                            }
                                        }
                                    }
                                    if let Some(t) = row.1.filter(|s| !s.is_empty()) {
                                        titles.entry(cid).or_insert_with(|| strip_prefixes(&t));
                                    }
                                }
                            }
                        }
                    }
                }
                (titles, children, parent_map, workspaces, ws_paths, max_nesting)
            });

            let conv_h = s.spawn(|| {
                let mut has_conv_dir = false;
                let mut live_pbs: HashSet<String> = HashSet::new();
                if convs_dir.is_dir() {
                    if let Ok(rd) = fs::read_dir(&convs_dir) {
                        for entry in rd.flatten() {
                            if let Some(stem) = entry.path().file_stem().and_then(|st| st.to_str()) {
                                if !stem.is_empty() {
                                    has_conv_dir = true;
                                    live_pbs.insert(stem.to_string());
                                }
                            }
                        }
                    }
                }
                (has_conv_dir, live_pbs)
            });

            let annot_h = s.spawn(|| {
                let mut archived: HashSet<String> = HashSet::new();
                let mut annot_titles: HashMap<String, String> = HashMap::new();
                let mut updated: Vec<(PathBuf, (f64, u64, bool, Option<String>))> = Vec::new();
                if !annot_dir.is_dir() {
                    return (archived, annot_titles, updated);
                }
                let mut misses: Vec<(String, PathBuf, f64, u64)> = Vec::new();
                if let Ok(rd) = fs::read_dir(&annot_dir) {
                    for entry in rd.flatten() {
                        let fn_str = entry.file_name().to_string_lossy().to_string();
                        let Some(cid) = fn_str.strip_suffix(".pbtxt") else {
                            continue;
                        };
                        let path = entry.path();
                        let (mt, sz) = entry
                            .metadata()
                            .or_else(|_| fs::metadata(&path))
                            .map(|m| (mtime_f64(&m), m.len()))
                            .unwrap_or((0.0, 0));
                        if let Some((c_mt, c_sz, c_arch, c_title)) = prev_annot.get(&path) {
                            if (*c_mt - mt).abs() < 1e-3 && *c_sz == sz && sz > 0 {
                                if *c_arch {
                                    archived.insert(cid.to_string());
                                }
                                if let Some(t) = c_title {
                                    annot_titles.entry(cid.to_string()).or_insert_with(|| t.clone());
                                }
                                continue;
                            }
                        }
                        misses.push((cid.to_string(), path, mt, sz));
                    }
                }
                if misses.len() <= 16 {
                    for (cid, path, mt, sz) in misses {
                        if let Ok(bytes) = fs::read(&path) {
                            let (is_arch, parsed_title) = parse_pbtxt_fast(&bytes);
                            if is_arch {
                                archived.insert(cid.clone());
                            }
                            if let Some(ref clean_t) = parsed_title {
                                annot_titles.entry(cid).or_insert_with(|| clean_t.clone());
                            }
                            updated.push((path, (mt, sz, is_arch, parsed_title)));
                        }
                    }
                } else {
                    let n_threads = std::thread::available_parallelism()
                        .map(|n| n.get())
                        .unwrap_or(6)
                        .min(8)
                        .min(misses.len());
                    let next_i = AtomicUsize::new(0);
                    let out_mu: Mutex<Vec<(String, PathBuf, f64, u64, bool, Option<String>)>> =
                        Mutex::new(Vec::with_capacity(misses.len()));
                    std::thread::scope(|ascp| {
                        for _ in 0..n_threads {
                            ascp.spawn(|| {
                                let mut local = Vec::new();
                                loop {
                                    let j = next_i.fetch_add(1, Ordering::Relaxed);
                                    if j >= misses.len() {
                                        break;
                                    }
                                    let (ref cid, ref path, mt, sz) = misses[j];
                                    if let Ok(bytes) = fs::read(path) {
                                        let (is_arch, parsed_title) = parse_pbtxt_fast(&bytes);
                                        local.push((cid.clone(), path.clone(), mt, sz, is_arch, parsed_title));
                                    }
                                }
                                if !local.is_empty() {
                                    if let Ok(mut g) = out_mu.lock() {
                                        g.extend(local);
                                    }
                                }
                            });
                        }
                    });
                    for (cid, path, mt, sz, is_arch, parsed_title) in out_mu.into_inner().unwrap_or_default() {
                        if is_arch {
                            archived.insert(cid.clone());
                        }
                        if let Some(ref clean_t) = parsed_title {
                            annot_titles.entry(cid).or_insert_with(|| clean_t.clone());
                        }
                        updated.push((path, (mt, sz, is_arch, parsed_title)));
                    }
                }
                (archived, annot_titles, updated)
            });

            (
                db_h.join().unwrap_or_default(),
                conv_h.join().unwrap_or_default(),
                annot_h.join().unwrap_or_default(),
            )
        });

        let (titles, children, parent_map, workspaces, ws_paths, max_nesting) = db_res;
        for (cid, t) in titles {
            meta.titles.entry(cid).or_insert(t);
        }
        for cid in children {
            meta.children.insert(cid);
        }
        for (cid, p) in parent_map {
            meta.parent_map.entry(cid).or_insert(p);
        }
        for (cid, ws) in workspaces {
            meta.workspaces.entry(cid).or_insert(ws);
        }
        for (cid, wp) in ws_paths {
            meta.ws_paths.entry(cid).or_insert(wp);
        }
        if max_nesting > meta.max_nesting {
            meta.max_nesting = max_nesting;
        }
        let (has_conv_dir, live_pbs) = conv_res;
        if has_conv_dir {
            meta.has_conv_dir = true;
        }
        meta.live_pbs.extend(live_pbs);

        let (archived, annot_titles, updated) = annot_res;
        meta.archived.extend(archived);
        for (cid, t) in annot_titles {
            meta.titles.entry(cid).or_insert(t);
        }
        all_updated_annot.extend(updated);
    }

    if let Ok(mut guard) = mem_cache().lock() {
        if !all_updated_annot.is_empty() {
            if guard.annot_file_cache.len() + all_updated_annot.len() > 4096 {
                guard.annot_file_cache.clear();
            }
            for (p, v) in all_updated_annot {
                guard.annot_file_cache.insert(p, v);
            }
        }
        if guard.meta_by_roots.len() >= 8 {
            guard.meta_by_roots.clear();
        }
        guard
            .meta_by_roots
            .insert(roots.to_vec(), (sig_parts, meta.clone()));
    }
    meta
}

fn split_cmd_segments(s: &str) -> Vec<&str> {
    let mut out = Vec::new();
    let bytes = s.as_bytes();
    let mut start = 0usize;
    let mut in_single = false;
    let mut in_double = false;
    let mut i = 0usize;
    while i < bytes.len() {
        let b = bytes[i];
        if in_double {
            if b == b'\\' && i + 1 < bytes.len() {
                i += 2;
                continue;
            }
            if b == b'"' {
                in_double = false;
            }
        } else if in_single {
            if b == b'\'' {
                in_single = false;
            }
        } else {
            match b {
                b'"' => in_double = true,
                b'\'' => in_single = true,
                b';' | b'\n' => {
                    let seg = s[start..i].trim();
                    if !seg.is_empty() {
                        out.push(seg);
                    }
                    start = i + 1;
                }
                b'&' if i + 1 < bytes.len() && bytes[i + 1] == b'&' => {
                    let seg = s[start..i].trim();
                    if !seg.is_empty() {
                        out.push(seg);
                    }
                    i += 2;
                    start = i;
                    continue;
                }
                _ => {}
            }
        }
        i += 1;
    }
    let tail = s[start..].trim();
    if !tail.is_empty() {
        out.push(tail);
    }
    out
}

fn extract_first_cmd_token(s: &str) -> String {
    let trimmed = s.trim_start();
    if trimmed.is_empty() {
        return String::new();
    }
    let bytes = trimmed.as_bytes();
    if bytes[0] == b'"' || bytes[0] == b'\'' {
        let quote = bytes[0];
        let mut out = String::new();
        let mut i = 1usize;
        while i < bytes.len() {
            let b = bytes[i];
            if quote == b'"' && b == b'\\' && i + 1 < bytes.len() && bytes[i + 1] == b'"' {
                out.push('"');
                i += 2;
                continue;
            }
            if b == quote {
                break;
            }
            if let Some(ch) = trimmed[i..].chars().next() {
                out.push(ch);
                i += ch.len_utf8();
            } else {
                break;
            }
        }
        return out
            .trim()
            .trim_matches(&['"', '\'', '&', '|', '(', ')'][..])
            .to_lowercase();
    }
    trimmed
        .split(|c: char| c.is_whitespace() || matches!(c, ';' | '|' | '<' | '>'))
        .next()
        .map(|t| t.trim_matches(&['"', '\'', '&', '|', '(', ')'][..]).to_lowercase())
        .unwrap_or_default()
}

pub fn normalize_cmd_bin(cmd_line: &str) -> String {
    static RE_LEAD_ESC: OnceLock<Regex> = OnceLock::new();
    static RE_PY_START: OnceLock<Regex> = OnceLock::new();
    static RE_CD: OnceLock<Regex> = OnceLock::new();
    static RE_ENV: OnceLock<Regex> = OnceLock::new();
    static RE_VALID_BIN: OnceLock<Regex> = OnceLock::new();

    let lead_esc = RE_LEAD_ESC.get_or_init(|| Regex::new(r#"^["'\s]*(?:\\+[ntr])+"#).unwrap());
    let py_start = RE_PY_START.get_or_init(|| Regex::new(r#"^(?:import|from|with\s+open)\s+[a-z_"']"#).unwrap());
    let cd_re = RE_CD.get_or_init(|| Regex::new(r"^(?:cd|set-location|pushd|push-location)\b").unwrap());
    let env_re = RE_ENV.get_or_init(|| Regex::new(r"^\$env:").unwrap());
    let valid_bin = RE_VALID_BIN.get_or_init(|| Regex::new(r"^[a-z0-9][a-z0-9._-]{1,18}$").unwrap());

    let raw = cmd_line.trim();
    if raw.is_empty() {
        return String::new();
    }
    // Only unwrap outer quotes when the whole string is a valid JSON-encoded string literal.
    let unquoted = if raw.starts_with('"') && raw.ends_with('"') && raw.len() >= 2 {
        serde_json::from_str::<String>(raw).unwrap_or_else(|_| raw.to_string())
    } else {
        raw.to_string()
    };
    let s = lead_esc.replace(unquoted.trim(), "").trim().to_string();
    let low = s.to_lowercase();
    if s.contains("@'") && (low.contains("| python") || low.contains("python.exe")) {
        return "python".to_string();
    }
    let low_40: String = low.chars().take(40).collect();
    if (py_start.is_match(&low) || low_40.contains("import "))
        && (low.contains("python") || low_40.contains("import "))
    {
        return "python".to_string();
    }

    let parts = split_cmd_segments(&s);
    let mut chosen = parts.first().copied().unwrap_or(s.as_str());
    for p in &parts {
        let p_low = p.to_lowercase();
        let pl = lead_esc.replace(&p_low, "").trim().to_string();
        if pl.starts_with("$erroractionpreference")
            || pl.starts_with("[console]::")
            || pl.starts_with("chcp")
            || cd_re.is_match(&pl)
            || env_re.is_match(&pl)
        {
            continue;
        }
        chosen = p;
        break;
    }

    let chosen_clean = lead_esc.replace(chosen, "").trim().to_string();
    let chosen_eff = chosen_clean
        .strip_prefix("& ")
        .or_else(|| chosen_clean.strip_prefix("&\t"))
        .map(|x| x.trim())
        .unwrap_or(chosen_clean.as_str());
    let first_tok = extract_first_cmd_token(chosen_eff);

    if first_tok.is_empty()
        || first_tok.starts_with('$')
        || matches!(first_tok.as_str(), "@" | "@'" | "{" | "}" | "#" | "&")
    {
        if low.contains("cargo ") || low.contains("cargo.exe") {
            return "cargo".to_string();
        }
        if low.contains("rustc ") || low.contains("rustc.exe") {
            return "rustc".to_string();
        }
        if low.contains("rustup ") || low.contains("rustup.exe") {
            return "rustup".to_string();
        }
        if low.contains("python") {
            return "python".to_string();
        }
        if low.contains("node") || matches!(first_tok.as_str(), "const" | "let" | "async") {
            return "node".to_string();
        }
        return String::new();
    }

    if matches!(first_tok.as_str(), "const" | "let" | "await" | "import")
        && (low.contains("require(")
            || low.contains("playwright")
            || low.contains("node")
            || low.contains("fs."))
    {
        return "node".to_string();
    }

    let fwd = first_tok.replace('\\', "/");
    let mut base = fwd.rsplit('/').next().unwrap_or("").to_string();
    if base.ends_with(".ps1") {
        return "powershell".to_string();
    }
    if base.ends_with(".py") {
        return "python".to_string();
    }
    if [
        ".dll", ".so", ".dylib", ".txt", ".json", ".md", ".log", ".yaml", ".yml", ".toml",
        ".xml", ".html", ".css", ".png", ".jpg", ".jpeg", ".pdf", ".zip", ".tar", ".gz",
        ".pdb", ".lib", ".obj", ".class", ".jar",
    ]
    .iter()
    .any(|ext| base.ends_with(ext))
    {
        return String::new();
    }
    for ext in [".exe", ".cmd", ".bat", ".com"] {
        if let Some(stripped) = base.strip_suffix(ext) {
            base = stripped.to_string();
            break;
        }
    }

    if PS_CMDLET_PREFIXES.iter().any(|pfx| base.starts_with(pfx))
        || matches!(base.as_str(), "powershell" | "pwsh" | "foreach" | "function")
    {
        return "powershell".to_string();
    }
    if matches!(base.as_str(), "python3" | "py") || base.starts_with("python3.") {
        return "python".to_string();
    }
    if skip_shell_noise().contains(base.as_str()) {
        return String::new();
    }
    if known_bins().contains(base.as_str()) || valid_bin.is_match(&base) {
        return base;
    }
    String::new()
}

pub fn classify_error_kind_str(raw: &str) -> &'static str {
    if raw.is_empty() {
        return "state_arg";
    }
    let s = raw.to_ascii_lowercase();
    if [
        "api error",
        "stream",
        "eof",
        "timeout",
        "request failed",
        "interrupted",
        "network",
        "status 5",
        "status 429",
        "no summary returned",
        "fetch document",
    ]
    .iter()
    .any(|k| s.contains(k))
    {
        return "api_net";
    }
    if [
        "target content",
        "not found in the file",
        "target not found",
        "replace",
    ]
    .iter()
    .any(|k| s.contains(k))
    {
        return "edit_match";
    }
    if [
        "file does not exist",
        "cannot find path",
        "no such file",
        "enoent",
    ]
    .iter()
    .any(|k| s.contains(k))
    {
        return "file_missing";
    }
    "state_arg"
}

#[inline]
fn is_ymd_ascii(s: &str) -> bool {
    let b = s.as_bytes();
    b.len() == 10
        && b[4] == b'-'
        && b[7] == b'-'
        && b[0].is_ascii_digit()
        && b[1].is_ascii_digit()
        && b[2].is_ascii_digit()
        && b[3].is_ascii_digit()
        && b[5].is_ascii_digit()
        && b[6].is_ascii_digit()
        && b[8].is_ascii_digit()
        && b[9].is_ascii_digit()
}

pub fn short_project_file(fwd_path: &str) -> (String, String, bool, String) {
    let parts: Vec<&str> = fwd_path.split('/').filter(|x| !x.is_empty()).collect();
    let bn = parts.last().copied().unwrap_or("").to_string();
    let low = fwd_path.to_lowercase();
    let is_scratch = low.contains("/.gemini/antigravity/brain/");

    let mut proj_root = String::new();
    if !is_scratch {
        if let Some(pos) = low.find("/plugins/") {
            let byte_after = pos + "/plugins/".len();
            if byte_after <= fwd_path.len() && fwd_path.is_char_boundary(byte_after) {
                let seg = fwd_path[byte_after..].split('/').next().unwrap_or("");
                if !seg.is_empty() {
                    proj_root = seg.to_string();
                }
            }
        } else if let Some(pos) = low.find("/scratch/") {
            let byte_after = pos + "/scratch/".len();
            if byte_after <= fwd_path.len() && fwd_path.is_char_boundary(byte_after) {
                let seg = fwd_path[byte_after..].split('/').next().unwrap_or("");
                if !seg.is_empty() && !seg.contains('.') {
                    proj_root = seg.to_string();
                }
            }
        } else if parts.len() > 1 {
            let cskip = container_skip_dirs();
            let gdirs = generic_dirs();
            for p in &parts[..parts.len() - 1] {
                let pl = p.to_lowercase();
                if !p.contains(':')
                    && !p.starts_with('.')
                    && !cskip.contains(pl.as_str())
                    && !gdirs.contains(pl.as_str())
                    && !is_ymd_ascii(p)
                {
                    proj_root = (*p).to_string();
                    break;
                }
            }
        }
    }

    let mut folder_ctx = proj_root.clone();
    if folder_ctx.is_empty() && parts.len() >= 2 {
        let gdirs = generic_dirs();
        for p in parts[..parts.len() - 1].iter().rev() {
            let pl = p.to_lowercase();
            if p.contains(':') || pl == "administrator" || pl == "users" {
                continue;
            }
            if !gdirs.contains(pl.as_str()) {
                folder_ctx = (*p).to_string();
                break;
            }
        }
        if folder_ctx.is_empty() {
            folder_ctx = parts[parts.len() - 2].to_string();
        }
    }
    (folder_ctx, bn, is_scratch, proj_root)
}

pub fn extract_file_info_str(raw_p: &str) -> (String, String, String, bool, String) {
    let p = raw_p.trim().trim_matches(&['"', '\'', ' '][..]).trim();
    if p.is_empty() {
        return (String::new(), String::new(), String::new(), false, String::new());
    }
    let mut fwd = String::with_capacity(p.len());
    let mut prev_slash = false;
    for ch in p.chars() {
        if ch == '\\' || ch == '/' {
            if !prev_slash {
                fwd.push('/');
                prev_slash = true;
            }
        } else {
            fwd.push(ch);
            prev_slash = false;
        }
    }
    let fwd_trim = fwd.trim();
    let low = fwd_trim.to_lowercase();
    if low.contains("/browser_sandbox/")
        || low.contains("/.system_generated/")
        || low.contains("/appdata/local/temp/")
    {
        return (String::new(), String::new(), String::new(), false, String::new());
    }
    let ext = Path::new(&low)
        .extension()
        .and_then(|e| e.to_str())
        .map(|e| format!(".{e}"))
        .filter(|e| e.len() > 1 && e.len() <= 8)
        .unwrap_or_default();
    let (folder_ctx, bn, is_scratch, proj_root) = short_project_file(fwd_trim);
    let eff_folder = if proj_root.is_empty() {
        folder_ctx
    } else {
        proj_root
    };
    (low, ext, bn, is_scratch, eff_folder)
}

pub fn clean_user_prompt_body(raw_txt: &str) -> String {
    let mut txt = raw_txt.trim().to_string();
    if txt.is_empty() {
        return String::new();
    }
    static RE_REQ: OnceLock<Regex> = OnceLock::new();
    static RE_TAG_STRIP: OnceLock<Regex> = OnceLock::new();
    static RE_ATTACH: OnceLock<Regex> = OnceLock::new();
    static RE_WS: OnceLock<Regex> = OnceLock::new();

    let re_req = RE_REQ.get_or_init(|| Regex::new(r"(?s)<USER_REQUEST>\s*(.*?)\s*</USER_REQUEST>").unwrap());
    let re_tag_strip = RE_TAG_STRIP.get_or_init(|| Regex::new(r"</?USER_REQUEST>").unwrap());
    let re_attach = RE_ATTACH.get_or_init(|| Regex::new(r"\[Attachment:[^\]]*\]").unwrap());
    let re_ws = RE_WS.get_or_init(|| Regex::new(r"\s+").unwrap());

    if let Some(caps) = re_req.captures(&txt) {
        if let Some(m) = caps.get(1) {
            txt = m.as_str().trim().to_string();
        }
    }
    txt = wrapper_tag_re().replace_all(&txt, "").to_string();
    txt = re_tag_strip.replace_all(&txt, "").to_string();
    txt = re_attach.replace_all(&txt, "").to_string();
    re_ws.replace_all(&txt, " ").trim().to_string()
}

pub fn clean_user_prompt_snippet(raw_txt: &str) -> String {
    let txt = clean_user_prompt_body(raw_txt);
    let low = txt.to_lowercase();
    if txt.is_empty()
        || matches!(low.as_str(), "new" | "hi" | "hello" | "test" | "继续" | "1" | "ok")
        || txt.chars().count() <= 2
    {
        return String::new();
    }
    let chs: Vec<char> = txt.chars().collect();
    if chs.len() > 42 {
        let head: String = chs[..42].iter().collect();
        format!("{}…", head.trim_end())
    } else {
        txt
    }
}

pub fn clean_ai_reply_text(raw_txt: &str) -> String {
    let mut txt = raw_txt.trim().to_string();
    if txt.is_empty() {
        return String::new();
    }
    static RE_CODE_BLOCK: OnceLock<Regex> = OnceLock::new();
    static RE_INLINE_CODE: OnceLock<Regex> = OnceLock::new();
    static RE_MD_LINK: OnceLock<Regex> = OnceLock::new();
    static RE_URL: OnceLock<Regex> = OnceLock::new();
    static RE_PATH: OnceLock<Regex> = OnceLock::new();
    static RE_WS: OnceLock<Regex> = OnceLock::new();

    let cb = RE_CODE_BLOCK.get_or_init(|| Regex::new(r"(?s)```[\s\S]*?```").unwrap());
    let ic = RE_INLINE_CODE.get_or_init(|| Regex::new(r"`[^`\n]+`").unwrap());
    let ml = RE_MD_LINK.get_or_init(|| Regex::new(r"\[([^\]]+)\]\([^)]+\)").unwrap());
    let url_re = RE_URL.get_or_init(|| Regex::new(r"https?://\S+|file:///\S+").unwrap());
    let path_re = RE_PATH.get_or_init(|| {
        Regex::new(r"[A-Za-z]:\\[^\s]+|/(?:[A-Za-z0-9._-]+/){2,}[A-Za-z0-9._-]*").unwrap()
    });
    let ws = RE_WS.get_or_init(|| Regex::new(r"\s+").unwrap());

    txt = cb.replace_all(&txt, " ").to_string();
    txt = ic.replace_all(&txt, " ").to_string();
    txt = ml.replace_all(&txt, "$1").to_string();
    txt = url_re.replace_all(&txt, " ").to_string();
    txt = path_re.replace_all(&txt, " ").to_string();
    ws.replace_all(&txt, " ").trim().to_string()
}

pub fn compile_user_wildcard(pat: &str) -> Option<Regex> {
    let s = pat.trim();
    if s.is_empty() {
        return None;
    }
    let mut rx = String::from("(?i)");
    for ch in s.chars() {
        match ch {
            '*' => rx.push_str(".*?"),
            '?' | '？' => rx.push('.'),
            other => rx.push_str(&regex::escape(&other.to_string())),
        }
    }
    Regex::new(&rx).ok()
}

pub fn project_op_counts_typed(file_rw: &AHashMap<String, FileRwRow>) -> AHashMap<String, i64> {
    let gdirs = generic_dirs();
    let cskip = container_skip_dirs();
    let mut p_cnts = AHashMap::new();
    for frw in file_rw.values() {
        let pdir = frw.folder_ctx.as_str();
        if pdir.is_empty() || pdir.starts_with("new-chat-") || pdir.contains(':') {
            continue;
        }
        let pl = pdir.to_lowercase();
        if !gdirs.contains(pl.as_str()) && !cskip.contains(pl.as_str()) {
            *p_cnts.entry(pdir.to_string()).or_insert(0) += frw.reads + frw.writes;
        }
    }
    p_cnts
}

pub fn resolve_conv_workspace_typed(
    ws_name: &str,
    file_rw: &AHashMap<String, FileRwRow>,
    umbrella_dirs: Option<&HashSet<String>>,
) -> String {
    let p_cnts = project_op_counts_typed(file_rw);
    let (dom_proj, dom_ops) = p_cnts
        .iter()
        .max_by(|a, b| a.1.cmp(b.1).then_with(|| a.0.cmp(b.0)))
        .map(|(k, v)| (k.clone(), *v))
        .unwrap_or_default();
    let ws_touched_ops = if ws_name.is_empty() {
        0
    } else {
        *p_cnts.get(ws_name).unwrap_or(&0)
    };
    let is_umbrella = umbrella_dirs.is_some_and(|u| u.contains(ws_name));
    let wsl = ws_name.to_lowercase();
    if !ws_name.is_empty()
        && !container_skip_dirs().contains(wsl.as_str())
        && !generic_dirs().contains(wsl.as_str())
    {
        if !dom_proj.is_empty() && dom_proj != ws_name && dom_ops >= (ws_touched_ops * 5).max(15) {
            return dom_proj;
        }
        if is_umbrella && ws_touched_ops < 10 && dom_ops >= 3 {
            return dom_proj;
        }
        if is_umbrella && ws_touched_ops == 0 {
            return "通用探索与日常任务".to_string();
        }
        return ws_name.to_string();
    }
    if !dom_proj.is_empty() {
        return dom_proj;
    }
    "通用探索与临时会话".to_string()
}

pub fn resolve_conv_title(
    cid: &str,
    first_prompt: &str,
    is_child: bool,
    titles: &HashMap<String, String>,
) -> String {
    let raw_db_title = titles.get(cid).map(|s| s.trim()).unwrap_or("");
    let low = raw_db_title.to_lowercase();
    let is_generic = raw_db_title.is_empty()
        || matches!(low.as_str(), "新的对话" | "new conversation" | "untitled");
    let fp_snip = first_prompt.trim();
    if is_generic && !fp_snip.is_empty() {
        return fp_snip.to_string();
    }
    if !raw_db_title.is_empty() {
        return raw_db_title.to_string();
    }
    if is_child {
        format!("子代理 {}", &cid[..cid.len().min(6)])
    } else {
        format!("对话 {}", &cid[..cid.len().min(8)])
    }
}

pub fn find_root_parent(
    cid: &str,
    parent_map: &HashMap<String, String>,
    child_cids: &HashSet<String>,
) -> String {
    let mut cur = cid.to_string();
    let mut seen = HashSet::new();
    for _ in 0..10 {
        if !seen.insert(cur.clone()) {
            break;
        }
        let Some(p) = parent_map.get(&cur) else {
            break;
        };
        cur = p.clone();
        if !child_cids.contains(&cur) {
            return cur;
        }
    }
    if cur != cid && !child_cids.contains(&cur) {
        cur
    } else {
        parent_map.get(cid).cloned().unwrap_or_default()
    }
}

pub fn classify_conv_archetype_typed(
    title: &str,
    tools: &AHashMap<String, i64>,
    file_exts: &AHashMap<String, i64>,
    errors: i64,
    calls: i64,
    children: i64,
) -> String {
    let t_std: HashMap<String, i64> = tools.iter().map(|(k, &v)| (k.clone(), v)).collect();
    let e_std: HashMap<String, i64> = file_exts.iter().map(|(k, &v)| (k.clone(), v)).collect();
    classify_conv_archetype(title, &t_std, &e_std, errors, calls, children)
}

pub fn classify_conv_archetype(
    title: &str,
    tools: &HashMap<String, i64>,
    file_exts: &HashMap<String, i64>,
    errors: i64,
    calls: i64,
    children: i64,
) -> String {
    let t = title.to_lowercase();
    let tot_tools: i64 = tools.values().copied().sum::<i64>().max(1);
    let cmd_c = *tools.get("run_command").unwrap_or(&0);
    let read_c: i64 = tools
        .iter()
        .filter(|(k, _)| is_read_tool(k))
        .map(|(_, v)| *v)
        .sum();
    let write_c: i64 = tools
        .iter()
        .filter(|(k, _)| is_write_tool(k))
        .map(|(_, v)| *v)
        .sum();
    let rw_c = (read_c + write_c).max(1);
    let web_c = *tools.get("search_web").unwrap_or(&0) + *tools.get("read_url_content").unwrap_or(&0);
    let browser_c = *tools.get("webview_browser").unwrap_or(&0)
        + tools
            .iter()
            .filter(|(k, _)| k.starts_with("browser_"))
            .map(|(_, v)| *v)
            .sum::<i64>();
    let sub_c = *tools.get("invoke_subagent").unwrap_or(&0);
    let swarm_c = sub_c
        + *tools.get("send_message").unwrap_or(&0)
        + *tools.get("run_workflow").unwrap_or(&0);
    let mcp_c = *tools.get("call_mcp_tool").unwrap_or(&0) + *tools.get("schedule").unwrap_or(&0);
    let imggen_c = *tools.get("generate_image").unwrap_or(&0);

    let markup_c: i64 = [".html", ".htm", ".css", ".scss", ".jsx", ".tsx", ".svg"]
        .iter()
        .map(|k| *file_exts.get(*k).unwrap_or(&0))
        .sum();
    let js_c: i64 = [".js", ".mjs", ".ts"]
        .iter()
        .map(|k| *file_exts.get(*k).unwrap_or(&0))
        .sum();
    let ui_ext_c = markup_c
        + if markup_c >= 2
            || ["ui", "前端", "海报", "热力图", "页面", "网页", "插件"]
                .iter()
                .any(|k| t.contains(k))
        {
            js_c
        } else {
            0
        };

    let mut scores: HashMap<&'static str, i64> = ARCHETYPE_DEFS
        .iter()
        .map(|(k, _, _, _)| (*k, 0))
        .collect();

    if children >= 4 {
        *scores.get_mut("swarm_arch").unwrap() += 45 + (children * 3).min(30);
    }
    if sub_c >= 5 {
        *scores.get_mut("swarm_arch").unwrap() += 30;
    }
    if (swarm_c as f64 / tot_tools as f64) >= 0.08 && swarm_c >= 4 {
        *scores.get_mut("swarm_arch").unwrap() += 35;
    }
    if ["集群", "swarm", "多代理", "编排"].iter().any(|k| t.contains(k)) {
        *scores.get_mut("swarm_arch").unwrap() += 45;
    }

    if imggen_c >= 1 {
        *scores.get_mut("ui_visual").unwrap() += 45;
    }
    if browser_c >= 6 {
        *scores.get_mut("ui_visual").unwrap() += 30;
    }
    if ui_ext_c >= 6 && (ui_ext_c as f64 / rw_c as f64) >= 0.22 {
        *scores.get_mut("ui_visual").unwrap() += 45;
    }
    if ui_ext_c >= 150 {
        *scores.get_mut("ui_visual").unwrap() += 20;
    }
    if [
        "ui", "海报", "热力图", "前端", "样式", "视觉", "界面", "css", "拼豆", "pindou", "美化",
        "勋章", "html", "页面", "网页", "主题", "动画",
    ]
    .iter()
    .any(|k| t.contains(k))
    {
        *scores.get_mut("ui_visual").unwrap() += 35;
    }

    if calls >= 10 && (errors as f64 / calls.max(1) as f64) >= 0.045 {
        *scores.get_mut("debug_fix").unwrap() += 45;
    }
    if errors >= 45 {
        *scores.get_mut("debug_fix").unwrap() += 25;
    }
    if [
        "fix", "bug", "卡住", "报错", "修复", "排查", "失败", "调试", "debug", "异常", "崩溃",
    ]
    .iter()
    .any(|k| t.contains(k))
    {
        *scores.get_mut("debug_fix").unwrap() += 45;
    }

    if web_c >= 8 && (web_c as f64 / tot_tools as f64) >= 0.10 {
        *scores.get_mut("research").unwrap() += 40;
    }
    if web_c >= 80 {
        *scores.get_mut("research").unwrap() += 20;
    }
    if (read_c as f64) > (write_c as f64) * 2.2 && read_c >= 12 {
        *scores.get_mut("research").unwrap() += 35;
    }
    if [
        "分析", "研究", "调研", "阅读", "查找", "探索", "推荐", "对比", "攻略", "review", "了解",
    ]
    .iter()
    .any(|k| t.contains(k))
    {
        *scores.get_mut("research").unwrap() += 35;
    }

    if (cmd_c as f64 / tot_tools as f64) >= 0.50 {
        *scores.get_mut("ops_auto").unwrap() += 40;
    }
    if cmd_c >= 400 && (cmd_c as f64) >= (rw_c as f64) * 1.2 {
        *scores.get_mut("ops_auto").unwrap() += 25;
    }
    if mcp_c >= 5 {
        *scores.get_mut("ops_auto").unwrap() += 25;
    }
    if [
        "自动", "脚本", "监控", "额度", "配置", "部署", "cli", "同步", "清理", "下载", "上传",
        "安装", "推送", "github", "git", "计划任务",
    ]
    .iter()
    .any(|k| t.contains(k))
    {
        *scores.get_mut("ops_auto").unwrap() += 35;
    }

    if write_c >= 10 {
        *scores.get_mut("feature_build").unwrap() += 20;
    }
    if (write_c as f64 / rw_c as f64) >= 0.35 && write_c >= 5 {
        *scores.get_mut("feature_build").unwrap() += 25;
    }
    if (cmd_c as f64 / tot_tools as f64) < 0.50 && write_c >= 5 {
        *scores.get_mut("feature_build").unwrap() += 15;
    }
    if [
        "实现", "新增", "开发", "功能", "模块", "制作", "生成", "编写", "设计", "构建", "重构",
        "优化", "插件", "mod", "联机",
    ]
    .iter()
    .any(|k| t.contains(k))
    {
        *scores.get_mut("feature_build").unwrap() += 25;
    }

    let max_score = scores.values().copied().max().unwrap_or(0);
    if max_score < 15 {
        return "feature_build".to_string();
    }
    let priority = [
        "ui_visual",
        "debug_fix",
        "swarm_arch",
        "ops_auto",
        "research",
        "feature_build",
    ];
    let mut best_k = "feature_build";
    let mut best_pair = (-1_i64, -99_isize);
    for (idx, k) in priority.iter().enumerate() {
        let pair = (*scores.get(k).unwrap_or(&0), -(idx as isize));
        if pair > best_pair {
            best_pair = pair;
            best_k = k;
        }
    }
    let _ = archetype_def(best_k);
    best_k.to_string()
}

pub fn load_plugin_repo() -> String {
    static REPO: OnceLock<String> = OnceLock::new();
    REPO.get_or_init(|| {
        let pj = plugin_root().join("plugin.json");
        if let Ok(raw) = fs::read_to_string(pj) {
            if let Ok(Value::Object(meta)) = serde_json::from_str::<Value>(&raw) {
                if let Some(repo) = meta.get("repository") {
                    if let Some(s) = repo.as_str() {
                        return s.trim().to_string();
                    }
                    if let Some(url) = repo.get("url").and_then(|v| v.as_str()) {
                        return url.trim().to_string();
                    }
                }
            }
        }
        String::new()
    })
    .clone()
}

pub fn compute_streaks(active_day_keys: &[String], today_str: &str) -> (i64, i64) {
    if active_day_keys.is_empty() {
        return (0, 0);
    }
    let mut dates: Vec<NaiveDate> = active_day_keys
        .iter()
        .filter_map(|s| NaiveDate::parse_from_str(s, "%Y-%m-%d").ok())
        .collect();
    dates.sort();
    dates.dedup();
    if dates.is_empty() {
        return (0, 0);
    }
    let mut longest = 1i64;
    let mut cur = 1i64;
    for i in 1..dates.len() {
        if (dates[i] - dates[i - 1]).num_days() == 1 {
            cur += 1;
            if cur > longest {
                longest = cur;
            }
        } else {
            cur = 1;
        }
    }

    let Ok(today_d) = NaiveDate::parse_from_str(today_str, "%Y-%m-%d") else {
        return (0, longest);
    };
    let day_set: HashSet<NaiveDate> = dates.into_iter().collect();
    let mut current_streak = 0i64;
    let mut cursor = if day_set.contains(&today_d) {
        today_d
    } else {
        today_d - Duration::days(1)
    };
    while day_set.contains(&cursor) {
        current_streak += 1;
        cursor -= Duration::days(1);
    }
    (current_streak, longest)
}

pub fn round_dp(x: f64, digits: i32) -> f64 {
    if !x.is_finite() {
        return x;
    }
    let r = if digits <= 0 {
        let scale = 10f64.powi(-digits);
        (x / scale).round_ties_even() * scale
    } else {
        // Exact decimal round-half-to-even via std Dragon4 formatting, matching Python round(x, digits).
        format!("{x:.prec$}", prec = digits as usize)
            .parse::<f64>()
            .unwrap_or(x)
    };
    if r == 0.0 {
        0.0
    } else {
        r
    }
}

pub fn chronotype_label(hourly_calls: &[i64]) -> (&'static str, &'static str, String, usize) {
    let total: i64 = hourly_calls.iter().sum();
    if total == 0 {
        return ("owl", "蓄力观察", "0%".to_string(), 0);
    }
    let mut peak_hr = 0usize;
    let mut peak_val = i64::MIN;
    for (h, &v) in hourly_calls.iter().enumerate().take(24) {
        if v > peak_val {
            peak_val = v;
            peak_hr = h;
        }
    }
    let late_night: i64 = hourly_calls.iter().take(6).sum();
    let evening: i64 = hourly_calls.iter().skip(19).take(5).sum();
    let morning: i64 = hourly_calls.iter().skip(6).take(6).sum();
    let afternoon: i64 = hourly_calls.iter().skip(12).take(7).sum();

    let late_pct = round_dp((late_night as f64 / total as f64) * 100.0, 1);
    if peak_hr < 6 || late_pct >= 28.0 {
        return (
            "owl",
            "凌晨战神",
            format!("00–05 占比 {late_pct}% · 峰值 {peak_hr:02}:00"),
            peak_hr,
        );
    }
    if evening >= morning.max(afternoon).max(late_night) {
        return (
            "moon",
            "夜航架构师",
            format!("19–24 黄金时段 · 峰值 {peak_hr:02}:00"),
            peak_hr,
        );
    }
    if morning >= afternoon.max(evening).max(late_night) {
        return (
            "sun",
            "晨曦开发者",
            format!("06–11 黄金时段 · 峰值 {peak_hr:02}:00"),
            peak_hr,
        );
    }
    (
        "bolt",
        "午后全速极客",
        format!("12–18 黄金时段 · 峰值 {peak_hr:02}:00"),
        peak_hr,
    )
}

pub fn pct_delta(cur: i64, prev: i64) -> Option<i64> {
    if prev <= 0 {
        return None;
    }
    let val = (((cur - prev) as f64 / prev as f64) * 100.0).round() as i64;
    Some(val.clamp(-99, 999))
}

/// Detect if the system timezone has a fixed UTC offset (no DST, e.g., UTC+8 / UTC+9 / UTC).
/// Returns `Some(offset_secs)` when Jan 1 and Jul 1 offsets match; `None` if DST applies.
#[inline]
pub fn fixed_local_offset_secs() -> Option<i64> {
    static FIXED_OFF: OnceLock<Option<i64>> = OnceLock::new();
    *FIXED_OFF.get_or_init(|| {
        let jan = Local.with_ymd_and_hms(2026, 1, 15, 12, 0, 0).single()?;
        let jul = Local.with_ymd_and_hms(2026, 7, 15, 12, 0, 0).single()?;
        let o1 = jan.offset().local_minus_utc() as i64;
        let o2 = jul.offset().local_minus_utc() as i64;
        if o1 == o2 {
            Some(o1)
        } else {
            None
        }
    })
}

/// Howard Hinnant's civil-to-days since 1970-01-01 (O(1) branchless-friendly exact Gregorian).
#[inline]
fn days_from_civil(y: i64, m: u32, d: u32) -> i64 {
    let y = y - if m <= 2 { 1 } else { 0 };
    let era = if y >= 0 { y } else { y - 399 } / 400;
    let yoe = (y - era * 400) as u64;
    let mp = if m > 2 { m - 3 } else { m + 9 } as u64;
    let doy = (153 * mp + 2) / 5 + d as u64 - 1;
    let doe = yoe * 365 + yoe / 4 - yoe / 100 + doy;
    era * 146_097 + doe as i64 - 719_468
}

/// Howard Hinnant's days-since-1970-01-01 to `(year, month 1..=12, day 1..=31)`.
#[inline]
pub fn civil_from_days(z: i64) -> (i32, u8, u8) {
    let z = z + 719_468;
    let era = if z >= 0 { z } else { z - 146_096 } / 146_097;
    let doe = (z - era * 146_097) as u64;
    let yoe = (doe - doe / 1460 + doe / 36524 - doe / 146_096) / 365;
    let y = yoe as i64 + era * 400;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let d = doy - (153 * mp + 2) / 5 + 1;
    let m = if mp < 10 { mp + 3 } else { mp - 9 };
    let yr = y + if m <= 2 { 1 } else { 0 };
    (yr as i32, m as u8, d as u8)
}

#[inline]
fn parse_2d(b: &[u8], i: usize) -> Option<u32> {
    let d0 = b[i].wrapping_sub(b'0');
    let d1 = b[i + 1].wrapping_sub(b'0');
    if d0 < 10 && d1 < 10 {
        Some((d0 as u32) * 10 + d1 as u32)
    } else {
        None
    }
}

#[inline]
fn parse_4d(b: &[u8], i: usize) -> Option<i64> {
    let hi = parse_2d(b, i)? as i64;
    let lo = parse_2d(b, i + 2)? as i64;
    Some(hi * 100 + lo)
}

/// Zero-allocation RFC3339/ISO-8601 parser returning `(utc_secs, nanos)`.
#[inline]
pub fn parse_iso_utc_parts(raw: &str) -> Option<(i64, u32)> {
    let b = raw.trim().as_bytes();
    if b.len() < 19 {
        return None;
    }
    if b[4] != b'-' || b[7] != b'-' || (b[10] != b'T' && b[10] != b't' && b[10] != b' ')
        || b[13] != b':' || b[16] != b':'
    {
        return None;
    }
    let year = parse_4d(b, 0)?;
    let month = parse_2d(b, 5)?;
    let day = parse_2d(b, 8)?;
    let hour = parse_2d(b, 11)?;
    let min = parse_2d(b, 14)?;
    let sec = parse_2d(b, 17)?;
    if !(1..=12).contains(&month) || !(1..=31).contains(&day) || hour > 23 || min > 59 || sec > 60 {
        return None;
    }
    let mut idx = 19usize;
    let mut nanos: u32 = 0;
    if idx < b.len() && b[idx] == b'.' {
        idx += 1;
        let mut mul: u32 = 100_000_000;
        let mut digits = 0usize;
        while idx < b.len() && b[idx].is_ascii_digit() {
            if mul > 0 {
                nanos += (b[idx] - b'0') as u32 * mul;
                mul /= 10;
            }
            idx += 1;
            digits += 1;
        }
        if digits == 0 {
            return None;
        }
    }
    let base_secs = days_from_civil(year, month, day) * 86_400
        + (hour as i64) * 3600
        + (min as i64) * 60
        + (sec.min(59) as i64);

    if idx == b.len() {
        // Naive local timestamp
        if let Some(off) = fixed_local_offset_secs() {
            return Some((base_secs - off, nanos));
        }
        let nd = NaiveDate::from_ymd_opt(year as i32, month, day)?;
        let ndt = nd.and_hms_nano_opt(hour, min, sec.min(59), nanos)?;
        let dt = Local.from_local_datetime(&ndt).single()?;
        return Some((dt.timestamp(), dt.timestamp_subsec_nanos()));
    }

    match b[idx] {
        b'Z' | b'z' if idx + 1 == b.len() => Some((base_secs, nanos)),
        b'+' | b'-' => {
            let sign: i64 = if b[idx] == b'+' { 1 } else { -1 };
            idx += 1;
            let (oh, om) = if idx + 5 == b.len() && b[idx + 2] == b':' {
                (parse_2d(b, idx)?, parse_2d(b, idx + 3)?)
            } else if idx + 4 == b.len() {
                (parse_2d(b, idx)?, parse_2d(b, idx + 2)?)
            } else {
                return None;
            };
            if oh > 23 || om > 59 {
                return None;
            }
            let tz_off = sign * ((oh as i64) * 3600 + (om as i64) * 60);
            Some((base_secs - tz_off, nanos))
        }
        _ => None,
    }
}

#[derive(Clone, Copy, Debug)]
pub struct FastLocalTime {
    pub epoch: f64,
    pub year: i32,
    pub month: u8,
    pub day: u8,
    pub weekday: u8, // 0 = Mon .. 6 = Sun
    pub hour: u8,    // 0..23
}

impl FastLocalTime {
    #[inline]
    pub fn ymd_bytes(&self) -> [u8; 10] {
        let y = self.year.clamp(0, 9999) as u32;
        [
            b'0' + ((y / 1000) % 10) as u8,
            b'0' + ((y / 100) % 10) as u8,
            b'0' + ((y / 10) % 10) as u8,
            b'0' + (y % 10) as u8,
            b'-',
            b'0' + (self.month / 10),
            b'0' + (self.month % 10),
            b'-',
            b'0' + (self.day / 10),
            b'0' + (self.day % 10),
        ]
    }
}

#[inline]
pub fn fast_local_from_utc(utc_secs: i64, nanos: u32) -> FastLocalTime {
    let epoch = utc_secs as f64 + (nanos as f64) * 1e-9;
    if let Some(off) = fixed_local_offset_secs() {
        let loc = utc_secs + off;
        let days = loc.div_euclid(86_400);
        let sod = loc.rem_euclid(86_400);
        let (year, month, day) = civil_from_days(days);
        // 1970-01-01 was Thursday (index 3 in Mon=0..Sun=6)
        let weekday = (days + 3).rem_euclid(7) as u8;
        let hour = (sod / 3600) as u8;
        return FastLocalTime {
            epoch,
            year,
            month,
            day,
            weekday,
            hour,
        };
    }
    let dt = Local
        .timestamp_opt(utc_secs, nanos)
        .single()
        .unwrap_or_else(Local::now);
    use chrono::{Datelike, Timelike};
    FastLocalTime {
        epoch,
        year: dt.year(),
        month: dt.month() as u8,
        day: dt.day() as u8,
        weekday: dt.weekday().num_days_from_monday() as u8,
        hour: dt.hour() as u8,
    }
}

#[inline]
pub fn parse_iso_fast_local(ts_s: &str, fallback_mtime: f64) -> FastLocalTime {
    if !ts_s.is_empty() {
        if let Some((secs, nanos)) = parse_iso_utc_parts(ts_s) {
            return fast_local_from_utc(secs, nanos);
        }
    }
    let secs = fallback_mtime.floor() as i64;
    let nanos = ((fallback_mtime - fallback_mtime.floor()) * 1e9)
        .round()
        .clamp(0.0, 999_999_999.0) as u32;
    fast_local_from_utc(secs, nanos)
}

#[inline]
pub fn iso_week_from_ymd(year: i32, month: u8, day: u8) -> (i32, u8) {
    use chrono::Datelike;
    if let Some(nd) = NaiveDate::from_ymd_opt(year, month as u32, day as u32) {
        let iso = nd.iso_week();
        return (iso.year(), iso.week() as u8);
    }
    (year, 1)
}

pub fn parse_iso_epoch(raw: Option<&str>) -> f64 {
    let Some(s) = raw else {
        return 0.0;
    };
    if let Some((secs, nanos)) = parse_iso_utc_parts(s) {
        return secs as f64 + (nanos as f64) * 1e-9;
    }
    0.0
}
