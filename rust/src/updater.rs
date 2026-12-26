use crate::live_state::now_epoch;
use crate::proxy::build_external_agent;
use crate::storage::{atomic_write_json, get_data_dir, plugin_root};
use regex::Regex;
use serde_json::{json, Value};
use std::collections::HashSet;
use std::env;
use std::fs::{self, File};
use std::io;
use std::path::{Component, Path, PathBuf};
use std::process::Command;
use std::sync::OnceLock;
use std::time::Duration;
use zip::ZipArchive;

pub const DEFAULT_REPO_SLUG: &str = "LEFTX1/antigravity-token-heatmap";
pub const DEFAULT_BRANCH: &str = "main";
pub const MCP_SERVER_NAME: &str = "token-heatmap_heatmap";
pub const UPDATE_CACHE_FILENAME: &str = "update_check.json";
const CACHE_TTL_SEC: f64 = 6.0 * 3600.0;

const MANAGED_TOP_FILES: &[&str] = &[
    "plugin.json",
    "gemini-extension.json",
    "mcp_config.json",
    "README.md",
    "LICENSE",
];

const MANAGED_DIRS: &[&str] = &[
    "assets",
    "bin",
    "docs",
    "rust",
    "scripts",
    "skills",
    "ui",
];

const STALE_PRUNE_EXTS: &[&str] = &[
    ".py", ".js", ".mjs", ".css", ".html", ".md", ".svg", ".json", ".rs",
];

pub fn boot_version() -> &'static str {
    env!("CARGO_PKG_VERSION")
}

pub fn parse_semver(ver: Option<&str>) -> ((u64, u64, u64), u8, String) {
    static SEMVER_RE: OnceLock<Regex> = OnceLock::new();
    let re = SEMVER_RE.get_or_init(|| Regex::new(r"^\s*v?(\d+)(?:\.(\d+))?(?:\.(\d+))?(.*)$").unwrap());
    let raw = ver.unwrap_or("").trim();
    let Some(caps) = re.captures(raw) else {
        return ((0, 0, 0), 0, raw.to_string());
    };
    let major = caps.get(1).and_then(|m| m.as_str().parse().ok()).unwrap_or(0);
    let minor = caps.get(2).and_then(|m| m.as_str().parse().ok()).unwrap_or(0);
    let patch = caps.get(3).and_then(|m| m.as_str().parse().ok()).unwrap_or(0);
    let tail = caps.get(4).map(|m| m.as_str().trim()).unwrap_or("");
    if let Some(pre) = tail.strip_prefix('-') {
        ((major, minor, patch), 0, pre.to_string())
    } else {
        ((major, minor, patch), 1, tail.to_string())
    }
}

pub fn is_newer_version(remote_ver: Option<&str>, local_ver: Option<&str>) -> bool {
    let Some(rv) = remote_ver.filter(|s| !s.trim().is_empty()) else {
        return false;
    };
    parse_semver(Some(rv)) > parse_semver(local_ver)
}

pub fn extract_github_slug(repo_field: Option<&Value>, homepage: &str, fallback: &str) -> String {
    static SLUG_RE: OnceLock<Regex> = OnceLock::new();
    let re = SLUG_RE.get_or_init(|| {
        Regex::new(r"github\.com[:/]([A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+?)(?:\.git|/.*)?$").unwrap()
    });
    let mut candidates = Vec::new();
    if let Some(rf) = repo_field {
        if let Some(u) = rf.get("url").and_then(|v| v.as_str()) {
            candidates.push(u.to_string());
        } else if let Some(s) = rf.as_str() {
            candidates.push(s.to_string());
        }
    }
    if !homepage.is_empty() {
        candidates.push(homepage.to_string());
    }
    for item in candidates {
        if let Some(caps) = re.captures(item.trim()) {
            if let Some(m) = caps.get(1) {
                let mut slug = m.as_str().trim_end_matches('/').to_string();
                if let Some(s) = slug.strip_suffix(".git") {
                    slug = s.to_string();
                }
                return slug;
            }
        }
    }
    fallback.to_string()
}

pub fn read_local_manifest(root: &Path) -> Value {
    let path = root.join("plugin.json");
    if let Ok(raw) = fs::read_to_string(&path) {
        let clean = raw.strip_prefix('\u{feff}').unwrap_or(&raw);
        if let Ok(v @ Value::Object(_)) = serde_json::from_str::<Value>(clean) {
            return v;
        }
    }
    json!({})
}

pub fn extract_changelog_section(changelog_text: &str, target_version: &str) -> String {
    if changelog_text.is_empty() {
        return String::new();
    }
    static HEAD_RE: OnceLock<Regex> = OnceLock::new();
    let re = HEAD_RE.get_or_init(|| Regex::new(r"^##\s+\[?v?([^\]\s]+)\]?").unwrap());

    let mut blocks: Vec<(String, Vec<String>)> = Vec::new();
    let mut cur_ver = String::new();
    let mut cur_lines: Vec<String> = Vec::new();
    for line in changelog_text.lines() {
        if let Some(caps) = re.captures(line.trim()) {
            if !cur_ver.is_empty() || !cur_lines.is_empty() {
                blocks.push((cur_ver, cur_lines));
            }
            cur_ver = caps.get(1).map(|m| m.as_str().to_string()).unwrap_or_default();
            cur_lines = Vec::new();
        } else if !cur_ver.is_empty() {
            cur_lines.push(line.to_string());
        }
    }
    if !cur_ver.is_empty() || !cur_lines.is_empty() {
        blocks.push((cur_ver, cur_lines));
    }

    let tv_clean = target_version.trim_start_matches('v');
    let mut picked: Vec<String> = Vec::new();
    for (ver, body) in &blocks {
        if !tv_clean.is_empty() && ver.trim_start_matches('v') == tv_clean {
            picked = body.clone();
            break;
        }
    }
    if picked.is_empty() {
        if let Some((_, body)) = blocks.first() {
            picked = body.clone();
        }
    }

    let mut trimmed: Vec<String> = Vec::new();
    let mut prev_blank = true;
    for raw in picked {
        let ln = raw.trim_end().to_string();
        if ln.trim().is_empty() {
            if !prev_blank {
                trimmed.push(String::new());
            }
            prev_blank = true;
        } else {
            trimmed.push(ln);
            prev_blank = false;
        }
    }
    while trimmed.last().is_some_and(|s| s.is_empty()) {
        trimmed.pop();
    }

    let max_lines = 40usize;
    let max_chars = 2400usize;
    let mut out_lines: Vec<String> = Vec::new();
    let mut total_chars = 0usize;
    let mut truncated = false;
    for ln in trimmed {
        if out_lines.len() >= max_lines {
            truncated = true;
            break;
        }
        let ln_chars = ln.chars().count();
        let add_len = ln_chars + usize::from(!out_lines.is_empty());
        if total_chars + add_len > max_chars {
            if out_lines.is_empty() {
                let head: String = ln.chars().take(max_chars.saturating_sub(1)).collect();
                out_lines.push(format!("{}…", head.trim_end()));
            }
            truncated = true;
            break;
        }
        out_lines.push(ln);
        total_chars += add_len;
    }

    if truncated && !out_lines.is_empty() && !out_lines.last().unwrap().ends_with('…') {
        out_lines.push("- …".to_string());
    }
    out_lines.join("\n").trim_end().to_string()
}

fn default_fetch_text(url: &str, timeout_sec: f64) -> Result<String, String> {
    let agent = build_external_agent(Duration::from_secs_f64(timeout_sec.max(1.0)));
    let resp = agent
        .get(url)
        .set("User-Agent", "Antigravity-Token-Heatmap-Updater/1.0")
        .set("Cache-Control", "no-cache")
        .set("Pragma", "no-cache")
        .call()
        .map_err(|e| e.to_string())?;
    let text = resp.into_string().map_err(|e| e.to_string())?;
    Ok(text.strip_prefix('\u{feff}').unwrap_or(&text).to_string())
}

fn default_download_file(url: &str, dest_path: &Path, timeout_sec: f64) -> Result<(), String> {
    let agent = build_external_agent(Duration::from_secs_f64(timeout_sec.max(2.0)));
    let resp = agent
        .get(url)
        .set("User-Agent", "Antigravity-Token-Heatmap-Updater/1.0")
        .call()
        .map_err(|e| e.to_string())?;
    let mut reader = resp.into_reader();
    let mut out = File::create(dest_path).map_err(|e| e.to_string())?;
    io::copy(&mut reader, &mut out).map_err(|e| e.to_string())?;
    Ok(())
}

fn commands_for_slug(slug: &str) -> Value {
    json!({
        "windows": format!("irm https://raw.githubusercontent.com/{slug}/{DEFAULT_BRANCH}/scripts/install.ps1 | iex"),
        "unix": format!("curl -fsSL https://raw.githubusercontent.com/{slug}/{DEFAULT_BRANCH}/scripts/install.sh | bash"),
        "agy": format!("agy plugin install https://github.com/{slug}"),
    })
}

fn read_cache(data_dir: &Path) -> Value {
    let path = data_dir.join(UPDATE_CACHE_FILENAME);
    if let Ok(raw) = fs::read_to_string(&path) {
        if let Ok(v @ Value::Object(_)) = serde_json::from_str::<Value>(&raw) {
            return v;
        }
    }
    json!({})
}

fn write_cache(data_dir: &Path, payload: &Value) {
    let path = data_dir.join(UPDATE_CACHE_FILENAME);
    atomic_write_json(&path, payload, true);
}

pub fn sha256_hex(data: &[u8]) -> String {
    const K: [u32; 64] = [
        0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
        0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
        0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
        0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
        0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
        0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
        0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
        0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
    ];
    let mut h: [u32; 8] = [
        0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a,
        0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
    ];
    let mut msg = Vec::with_capacity(data.len() + 72);
    msg.extend_from_slice(data);
    let bit_len = (data.len() as u64).wrapping_mul(8);
    msg.push(0x80);
    while (msg.len() % 64) != 56 {
        msg.push(0);
    }
    msg.extend_from_slice(&bit_len.to_be_bytes());
    for chunk in msg.chunks_exact(64) {
        let mut w = [0u32; 64];
        for i in 0..16 {
            let b = i * 4;
            w[i] = u32::from_be_bytes([chunk[b], chunk[b + 1], chunk[b + 2], chunk[b + 3]]);
        }
        for i in 16..64 {
            let s0 = w[i - 15].rotate_right(7) ^ w[i - 15].rotate_right(18) ^ (w[i - 15] >> 3);
            let s1 = w[i - 2].rotate_right(17) ^ w[i - 2].rotate_right(19) ^ (w[i - 2] >> 10);
            w[i] = w[i - 16].wrapping_add(s0).wrapping_add(w[i - 7]).wrapping_add(s1);
        }
        let [mut a, mut b, mut c, mut d, mut e, mut f, mut g, mut hh] = h;
        for i in 0..64 {
            let s1 = e.rotate_right(6) ^ e.rotate_right(11) ^ e.rotate_right(25);
            let ch = (e & f) ^ ((!e) & g);
            let temp1 = hh.wrapping_add(s1).wrapping_add(ch).wrapping_add(K[i]).wrapping_add(w[i]);
            let s0 = a.rotate_right(2) ^ a.rotate_right(13) ^ a.rotate_right(22);
            let maj = (a & b) ^ (a & c) ^ (b & c);
            let temp2 = s0.wrapping_add(maj);
            hh = g;
            g = f;
            f = e;
            e = d.wrapping_add(temp1);
            d = c;
            c = b;
            b = a;
            a = temp1.wrapping_add(temp2);
        }
        for (slot, delta) in h.iter_mut().zip([a, b, c, d, e, f, g, hh]) {
            *slot = slot.wrapping_add(delta);
        }
    }
    let mut out = String::with_capacity(64);
    for word in h {
        use std::fmt::Write;
        let _ = write!(&mut out, "{word:08x}");
    }
    out
}

pub fn check_plugin_update(data_dir: Option<&Path>, force: bool) -> Value {
    let prefs = crate::storage::load_ui_prefs(data_dir);
    if prefs.get("offlineLock").and_then(|v| v.as_bool()).unwrap_or(false) {
        let root = plugin_root();
        let manifest = read_local_manifest(&root);
        let local_ver = manifest
            .get("version")
            .and_then(|v| v.as_str())
            .unwrap_or("0.0.0")
            .trim()
            .to_string();
        return json!({
            "ok": false,
            "error_code": "OFFLINE_LOCKED",
            "current_version": local_ver,
            "latest_version": local_ver,
            "has_update": false,
            "error": "已开启纯离线锁，已阻断 GitHub 版本检测请求。",
        });
    }
    check_plugin_update_with(
        data_dir,
        force,
        5.0,
        &plugin_root(),
        None,
        default_fetch_text,
    )
}

pub fn check_plugin_update_with<F>(
    data_dir: Option<&Path>,
    force: bool,
    timeout_sec: f64,
    root: &Path,
    boot_ver_override: Option<&str>,
    mut fetch_text: F,
) -> Value
where
    F: FnMut(&str, f64) -> Result<String, String>,
{
    let resolved_data = get_data_dir(data_dir);
    let manifest = read_local_manifest(root);
    let local_ver = manifest
        .get("version")
        .and_then(|v| v.as_str())
        .unwrap_or("0.0.0")
        .trim()
        .to_string();
    let default_root = plugin_root();
    let effective_boot: Option<String> = match boot_ver_override {
        Some(b) => Some(b.to_string()),
        None => {
            let same = fs::canonicalize(root).ok() == fs::canonicalize(&default_root).ok();
            if same && !boot_version().is_empty() {
                Some(boot_version().to_string())
            } else {
                None
            }
        }
    };
    let homepage = manifest
        .get("homepage")
        .and_then(|v| v.as_str())
        .unwrap_or("");
    let slug = extract_github_slug(manifest.get("repository"), homepage, DEFAULT_REPO_SLUG);
    let repo_url = format!("https://github.com/{slug}");
    let release_url = format!("{repo_url}/releases");
    let is_git = root.join(".git").is_dir();
    let install_mode = if is_git { "git" } else { "zip" };
    let cmds = commands_for_slug(&slug);

    let cached = read_cache(&resolved_data);
    let now = now_epoch();
    let cur_pid = std::process::id() as u64;
    let applied_pid = cached
        .get("applied_by_pid")
        .and_then(|v| v.as_u64())
        .unwrap_or(0);
    let mut pending_ver = cached
        .get("pending_restart_version")
        .and_then(|v| v.as_str())
        .unwrap_or("")
        .trim()
        .to_string();
    if !pending_ver.is_empty() {
        if applied_pid != 0 && applied_pid != cur_pid {
            pending_ver.clear();
        } else if applied_pid == 0 && !is_newer_version(Some(&pending_ver), Some(&local_ver)) {
            pending_ver.clear();
        }
    }
    if let Some(ref eb) = effective_boot {
        if !eb.is_empty() && !local_ver.is_empty() && eb != &local_ver {
            pending_ver = local_ver.clone();
        }
    }

    let cached_at = cached
        .get("checked_at_ms")
        .and_then(|v| v.as_f64())
        .unwrap_or(0.0)
        / 1000.0;
    let cached_ok = cached.get("ok").and_then(|v| v.as_bool()).unwrap_or(false);
    let cached_cur = cached
        .get("current_version")
        .and_then(|v| v.as_str())
        .unwrap_or("");
    let cached_notes = cached
        .get("release_notes")
        .and_then(|v| v.as_str())
        .unwrap_or("");
    let cached_clv = cached
        .get("changelog_v")
        .and_then(|v| v.as_i64())
        .unwrap_or(0);
    let boot_differs = effective_boot
        .as_deref()
        .is_some_and(|eb| !eb.is_empty() && eb != local_ver);

    if !force
        && cached_ok
        && cached_cur == local_ver
        && cached_at > 0.0
        && (now - cached_at) < CACHE_TTL_SEC
        && (cached_notes.is_empty() || cached_clv == 2)
        && !boot_differs
    {
        let mut out = cached.clone();
        if let Some(o) = out.as_object_mut() {
            o.insert("from_cache".into(), json!(true));
            o.insert("install_mode".into(), json!(install_mode));
            o.insert("commands".into(), cmds);
            if pending_ver.is_empty()
                && o.get("restart_required")
                    .and_then(|v| v.as_bool())
                    .unwrap_or(false)
            {
                o.insert("restart_required".into(), json!(false));
                o.insert("pending_restart_version".into(), json!(""));
                o.remove("applied_by_pid");
                write_cache(&resolved_data, &out);
            }
        }
        return out;
    }

    if !pending_ver.is_empty() && !force {
        let cur_disp = effective_boot
            .filter(|s| !s.is_empty())
            .unwrap_or(local_ver);
        return json!({
            "ok": true,
            "current_version": cur_disp,
            "latest_version": pending_ver,
            "has_update": false,
            "restart_required": true,
            "pending_restart_version": pending_ver,
            "checked_at_ms": cached.get("checked_at_ms").and_then(|v| v.as_i64()).unwrap_or((now * 1000.0) as i64),
            "repo_url": repo_url,
            "release_url": release_url,
            "release_notes": cached_notes,
            "install_mode": install_mode,
            "commands": cmds,
            "from_cache": true,
            "error": "",
        });
    }

    let bust = if force {
        format!("?t={}", (now / 60.0) as i64)
    } else {
        String::new()
    };
    let remote_manifest_url =
        format!("https://raw.githubusercontent.com/{slug}/{DEFAULT_BRANCH}/plugin.json{bust}");

    let res = (|| -> Result<Value, String> {
        let raw_json = fetch_text(&remote_manifest_url, timeout_sec)?;
        let remote_manifest: Value = serde_json::from_str(&raw_json).map_err(|e| e.to_string())?;
        let remote_ver = remote_manifest
            .get("version")
            .and_then(|v| v.as_str())
            .map(|s| s.trim().to_string())
            .filter(|s| !s.is_empty())
            .ok_or_else(|| "远端 plugin.json 缺少 version 字段".to_string())?;

        let effective_local =
            if !pending_ver.is_empty() && is_newer_version(Some(&pending_ver), Some(&local_ver)) {
                pending_ver.as_str()
            } else {
                local_ver.as_str()
            };
        let has_update = is_newer_version(Some(&remote_ver), Some(effective_local));

        let mut notes = if cached.get("latest_version").and_then(|v| v.as_str()) == Some(&remote_ver)
        {
            cached_notes.to_string()
        } else {
            String::new()
        };
        if has_update || force || notes.is_empty() || cached_clv != 2 {
            for rel in ["docs/CHANGELOG.md", "CHANGELOG.md"] {
                let cl_url = format!(
                    "https://raw.githubusercontent.com/{slug}/{DEFAULT_BRANCH}/{rel}{bust}"
                );
                if let Ok(ch_raw) = fetch_text(&cl_url, timeout_sec) {
                    let parsed = extract_changelog_section(&ch_raw, &remote_ver);
                    if !parsed.is_empty() {
                        notes = parsed;
                        break;
                    }
                }
            }
        }

        let payload = json!({
            "ok": true,
            "current_version": local_ver,
            "latest_version": remote_ver,
            "has_update": has_update,
            "restart_required": !pending_ver.is_empty() && !has_update,
            "pending_restart_version": if !has_update { pending_ver.as_str() } else { "" },
            "applied_by_pid": if !pending_ver.is_empty() && !has_update && applied_pid == cur_pid { cur_pid } else { 0 },
            "checked_at_ms": (now * 1000.0) as i64,
            "repo_url": repo_url,
            "release_url": release_url,
            "release_notes": notes,
            "changelog_v": 2,
            "install_mode": install_mode,
            "commands": cmds,
            "from_cache": false,
            "error": "",
        });
        write_cache(&resolved_data, &payload);
        Ok(payload)
    })();

    match res {
        Ok(val) => val,
        Err(exc) => {
            let fallback_latest = cached
                .get("latest_version")
                .and_then(|v| v.as_str())
                .filter(|s| !s.is_empty())
                .unwrap_or(&local_ver);
            let fallback_has = cached
                .get("has_update")
                .and_then(|v| v.as_bool())
                .unwrap_or(false)
                && cached_cur == local_ver
                && pending_ver.is_empty();
            json!({
                "ok": false,
                "current_version": local_ver,
                "latest_version": if !pending_ver.is_empty() { pending_ver.as_str() } else { fallback_latest },
                "has_update": fallback_has,
                "restart_required": !pending_ver.is_empty(),
                "pending_restart_version": pending_ver,
                "checked_at_ms": cached.get("checked_at_ms").and_then(|v| v.as_i64()).unwrap_or((now * 1000.0) as i64),
                "repo_url": repo_url,
                "release_url": release_url,
                "release_notes": cached_notes,
                "install_mode": install_mode,
                "commands": cmds,
                "from_cache": false,
                "error": format!("检查更新失败：{exc}"),
            })
        }
    }
}

pub fn safe_extract_zip(zip_path: &Path, dest_dir: &Path) -> Result<PathBuf, String> {
    let f = File::open(zip_path).map_err(|e| format!("open zip: {e}"))?;
    let mut archive = ZipArchive::new(f).map_err(|e| format!("invalid zip: {e}"))?;
    fs::create_dir_all(dest_dir).map_err(|e| format!("mkdir extract: {e}"))?;

    for i in 0..archive.len() {
        let mut member = archive.by_index(i).map_err(|e| format!("zip item: {e}"))?;
        let name = member.name().to_string();
        let rel = PathBuf::from(&name);
        for comp in rel.components() {
            match comp {
                Component::ParentDir | Component::RootDir | Component::Prefix(_) => {
                    return Err(format!("不安全的压缩包路径: {name}"));
                }
                _ => {}
            }
        }
        let target = dest_dir.join(&rel);
        if member.is_dir() {
            fs::create_dir_all(&target).map_err(|e| format!("mkdir zip dir: {e}"))?;
        } else {
            if let Some(par) = target.parent() {
                fs::create_dir_all(par).map_err(|e| format!("mkdir zip file parent: {e}"))?;
            }
            let mut out = File::create(&target).map_err(|e| format!("create file: {e}"))?;
            io::copy(&mut member, &mut out).map_err(|e| format!("extract file: {e}"))?;
        }
    }

    if let Ok(rd) = fs::read_dir(dest_dir) {
        for entry in rd.flatten() {
            let sub = entry.path();
            if sub.is_dir() && sub.join("plugin.json").is_file() {
                return Ok(sub);
            }
        }
    }
    Err("更新包缺少 plugin.json".to_string())
}

fn atomic_copy_file(src: &Path, dst: &Path) -> Result<(), String> {
    if let Some(par) = dst.parent() {
        fs::create_dir_all(par).map_err(|e| format!("mkdir {}: {e}", par.display()))?;
    }
    let tmp = dst.with_extension(format!("upd.{}", std::process::id()));
    fs::copy(src, &tmp).map_err(|e| format!("copy to {}: {e}", tmp.display()))?;
    if fs::rename(&tmp, dst).is_ok() {
        return Ok(());
    }
    if dst.exists() {
        let old = dst.with_extension("old");
        let _ = fs::remove_file(&old);
        let _ = fs::rename(dst, &old);
    }
    fs::rename(&tmp, dst).map_err(|e| {
        let _ = fs::remove_file(&tmp);
        format!("rename to {}: {e}", dst.display())
    })
}

fn sync_dir_tree(src_dir: &Path, dst_dir: &Path) -> Result<(), String> {
    if !src_dir.is_dir() {
        return Ok(());
    }
    fs::create_dir_all(dst_dir).map_err(|e| format!("mkdir {}: {e}", dst_dir.display()))?;
    let mut src_names = HashSet::new();
    for entry in fs::read_dir(src_dir).map_err(|e| e.to_string())?.flatten() {
        let name = entry.file_name();
        let name_str = name.to_string_lossy().to_string();
        if matches!(
            name_str.as_str(),
            "data" | ".git" | "target" | "__pycache__" | "node_modules" | ".pytest_cache"
        ) {
            continue;
        }
        let s_p = entry.path();
        if s_p.is_file() && name_str.ends_with(".pyc") {
            continue;
        }
        src_names.insert(name_str);
        let d_p = dst_dir.join(&name);
        if s_p.is_dir() {
            sync_dir_tree(&s_p, &d_p)?;
        } else if s_p.is_file() {
            atomic_copy_file(&s_p, &d_p)?;
        }
    }

    if let Ok(rd) = fs::read_dir(dst_dir) {
        for entry in rd.flatten() {
            let name = entry.file_name().to_string_lossy().to_string();
            if src_names.contains(&name)
                || matches!(name.as_str(), "__pycache__" | "node_modules" | ".pytest_cache")
            {
                continue;
            }
            let p = entry.path();
            if p.is_file() {
                if let Some(ext) = p.extension().and_then(|e| e.to_str()) {
                    let dot_ext = format!(".{}", ext.to_ascii_lowercase());
                    if STALE_PRUNE_EXTS.contains(&dot_ext.as_str()) {
                        let _ = fs::remove_file(&p);
                    }
                }
            }
        }
    }
    Ok(())
}

fn sync_managed_tree(src_root: &Path, dst_root: &Path) -> Result<(), String> {
    for rel_file in MANAGED_TOP_FILES {
        let sf = src_root.join(rel_file);
        if sf.is_file() {
            atomic_copy_file(&sf, &dst_root.join(rel_file))?;
        }
    }
    for dname in MANAGED_DIRS {
        let sd = src_root.join(dname);
        if sd.is_dir() {
            sync_dir_tree(&sd, &dst_root.join(dname))?;
        }
    }
    Ok(())
}

fn rebuild_native_binary_if_possible(root: &Path) -> Result<bool, String> {
    let manifest_path = root.join("rust").join("Cargo.toml");
    if !manifest_path.is_file() {
        return Ok(false);
    }
    let mut check_cargo = Command::new("cargo");
    check_cargo.arg("--version");
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        check_cargo.creation_flags(0x0800_0000);
    }
    if !check_cargo.output().map(|o| o.status.success()).unwrap_or(false) {
        return Ok(false);
    }
    let mut build_cmd = Command::new("cargo");
    build_cmd
        .args(["build", "--release", "--manifest-path"])
        .arg(&manifest_path)
        .current_dir(root);
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        build_cmd.creation_flags(0x0800_0000);
    }
    let out = build_cmd.output().map_err(|e| format!("cargo build 执行失败: {e}"))?;
    if !out.status.success() {
        let stderr = String::from_utf8_lossy(&out.stderr);
        return Err(format!("cargo build 失败: {}", stderr.trim()));
    }
    let exe_name = if cfg!(windows) {
        "token-heatmap.exe"
    } else {
        "token-heatmap"
    };
    let built = root.join("rust").join("target").join("release").join(exe_name);
    if !built.is_file() {
        return Err(format!("未找到编译产物: {}", built.display()));
    }
    let dst = root.join("bin").join(exe_name);
    atomic_copy_file(&built, &dst)?;
    Ok(true)
}

pub fn apply_plugin_update(data_dir: Option<&Path>) -> Value {
    let prefs = crate::storage::load_ui_prefs(data_dir);
    if prefs.get("offlineLock").and_then(|v| v.as_bool()).unwrap_or(false) {
        let root = plugin_root();
        let manifest = read_local_manifest(&root);
        let local_ver = manifest
            .get("version")
            .and_then(|v| v.as_str())
            .unwrap_or("0.0.0")
            .trim()
            .to_string();
        return json!({
            "ok": false,
            "error_code": "OFFLINE_LOCKED",
            "current_version": local_ver,
            "error": "已开启纯离线锁，已阻断远程更新下载。",
        });
    }
    let root = plugin_root();
    apply_plugin_update_with(
        data_dir,
        25.0,
        &root,
        false,
        default_download_file,
        default_fetch_text,
        |_, _| false,
    )
}

#[allow(clippy::too_many_arguments)]
pub fn apply_plugin_update_with<D, F, R>(
    data_dir: Option<&Path>,
    timeout_sec: f64,
    root: &Path,
    auto_refresh: bool,
    mut download_file: D,
    mut fetch_text: F,
    mut refresh_fn: R,
) -> Value
where
    D: FnMut(&str, &Path, f64) -> Result<(), String>,
    F: FnMut(&str, f64) -> Result<String, String>,
    R: FnMut(&str, &Path) -> bool,
{
    let resolved_data = get_data_dir(data_dir);
    let manifest = read_local_manifest(root);
    let prev_ver = manifest
        .get("version")
        .and_then(|v| v.as_str())
        .unwrap_or("0.0.0")
        .trim()
        .to_string();
    let homepage = manifest
        .get("homepage")
        .and_then(|v| v.as_str())
        .unwrap_or("");
    let slug = extract_github_slug(manifest.get("repository"), homepage, DEFAULT_REPO_SLUG);
    let repo_url = format!("https://github.com/{slug}");
    let cmds = commands_for_slug(&slug);

    let is_git = root.join(".git").is_dir();
    let git_available = is_git && {
        let mut ver_cmd = Command::new("git");
        ver_cmd.arg("--version");
        #[cfg(windows)]
        {
            use std::os::windows::process::CommandExt;
            ver_cmd.creation_flags(0x0800_0000);
        }
        ver_cmd.output().map(|o| o.status.success()).unwrap_or(false)
    };
    if git_available {
        let mut st_cmd = Command::new("git");
        st_cmd.args([
            "-C",
            &root.to_string_lossy(),
            "status",
            "--porcelain",
            "--untracked-files=no",
        ]);
        #[cfg(windows)]
        {
            use std::os::windows::process::CommandExt;
            st_cmd.creation_flags(0x0800_0000);
        }
        match st_cmd.output() {
            Ok(st_out) => {
                if st_out.status.success()
                    && !String::from_utf8_lossy(&st_out.stdout).trim().is_empty()
                {
                    return json!({
                        "ok": false,
                        "needs_manual": true,
                        "current_version": prev_ver,
                        "repo_url": repo_url,
                        "commands": cmds,
                        "error": "检测到本地 Git 仓库存在未提交改动，请先提交或使用 git pull 手动同步。",
                    });
                }
            }
            Err(e) => {
                return json!({
                    "ok": false,
                    "needs_manual": true,
                    "current_version": prev_ver,
                    "repo_url": repo_url,
                    "commands": cmds,
                    "error": format!("Git 状态检测失败：{e}"),
                });
            }
        }
        let mut pull_cmd = Command::new("git");
        pull_cmd.args([
            "-C",
            &root.to_string_lossy(),
            "pull",
            "--ff-only",
            "origin",
            DEFAULT_BRANCH,
        ]);
        #[cfg(windows)]
        {
            use std::os::windows::process::CommandExt;
            pull_cmd.creation_flags(0x0800_0000);
        }
        match pull_cmd.output() {
            Ok(p_out) if p_out.status.success() => {}
            Ok(p_out) => {
                let err_s = String::from_utf8_lossy(&p_out.stderr);
                let out_s = String::from_utf8_lossy(&p_out.stdout);
                let err = if !err_s.trim().is_empty() {
                    err_s.trim()
                } else if !out_s.trim().is_empty() {
                    out_s.trim()
                } else {
                    "git pull 失败"
                };
                return json!({
                    "ok": false,
                    "needs_manual": true,
                    "current_version": prev_ver,
                    "repo_url": repo_url,
                    "commands": cmds,
                    "error": format!("Git 拉取更新失败：{err}"),
                });
            }
            Err(e) => {
                return json!({
                    "ok": false,
                    "needs_manual": true,
                    "current_version": prev_ver,
                    "repo_url": repo_url,
                    "commands": cmds,
                    "error": format!("Git 拉取更新失败：{e}"),
                });
            }
        }
    } else {
        let stage_dir = env::temp_dir().join(format!(
            "hm_upd_{}_{}",
            std::process::id(),
            (now_epoch() * 1000.0) as u64
        ));
        let _ = fs::remove_dir_all(&stage_dir);
        let apply_res = (|| -> Result<String, String> {
            fs::create_dir_all(&stage_dir).map_err(|e| e.to_string())?;
            let zip_url = format!("{repo_url}/archive/refs/heads/{DEFAULT_BRANCH}.zip");
            let zip_path = stage_dir.join("plugin.zip");
            download_file(&zip_url, &zip_path, timeout_sec)?;
            let zip_bytes = fs::read(&zip_path).map_err(|e| format!("读取更新包失败: {e}"))?;
            let digest = sha256_hex(&zip_bytes);
            // Verify optional companion SHA-256 checksum if published (#93)
            let sha_url = format!("https://raw.githubusercontent.com/{slug}/{DEFAULT_BRANCH}/plugin.zip.sha256");
            if let Ok(expected_raw) = fetch_text(&sha_url, 3.0) {
                let expected = expected_raw.split_whitespace().next().unwrap_or("").to_ascii_lowercase();
                if expected.len() == 64 && expected.bytes().all(|b| b.is_ascii_hexdigit()) && expected != digest {
                    return Err(format!("更新包 SHA-256 校验失败（期望 {expected}，实得 {digest}）"));
                }
            }
            let extracted = safe_extract_zip(&zip_path, &stage_dir.join("src"))?;
            // Backup managed tree before overwriting so we can roll back on failure (#93)
            let backup_dir = stage_dir.join("backup");
            fs::create_dir_all(&backup_dir).map_err(|e| e.to_string())?;
            let _ = sync_managed_tree(root, &backup_dir);
            if let Err(err) = sync_managed_tree(&extracted, root) {
                let _ = sync_managed_tree(&backup_dir, root);
                return Err(format!("{err}（已自动回滚原版本）"));
            }
            Ok(digest)
        })();
        let _ = fs::remove_dir_all(&stage_dir);
        let zip_sha256 = match apply_res {
            Ok(d) => d,
            Err(exc) => {
                return json!({
                    "ok": false,
                    "needs_manual": true,
                    "current_version": prev_ver,
                    "repo_url": repo_url,
                    "commands": cmds,
                    "error": format!("写入更新失败：{exc}"),
                });
            }
        };
        let _ = zip_sha256;
    }

    if let Err(build_err) = rebuild_native_binary_if_possible(root) {
        return json!({
            "ok": false,
            "needs_manual": true,
            "current_version": prev_ver,
            "repo_url": repo_url,
            "commands": cmds,
            "error": format!("更新文件已同步，但本地编译二进制失败：{build_err}"),
        });
    }

    let new_manifest = read_local_manifest(root);
    let new_ver = new_manifest
        .get("version")
        .and_then(|v| v.as_str())
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty())
        .unwrap_or_else(|| prev_ver.clone());

    let local_cl = ["docs/CHANGELOG.md", "CHANGELOG.md"]
        .into_iter()
        .map(|rel| root.join(rel))
        .find(|p| p.is_file());
    let notes = if let Some(cl_path) = local_cl {
        fs::read_to_string(&cl_path)
            .map(|t| extract_changelog_section(&t, &new_ver))
            .unwrap_or_default()
    } else {
        ["docs/CHANGELOG.md", "CHANGELOG.md"]
            .into_iter()
            .find_map(|rel| {
                let cl_url = format!("https://raw.githubusercontent.com/{slug}/{DEFAULT_BRANCH}/{rel}");
                fetch_text(&cl_url, 5.0)
                    .ok()
                    .map(|t| extract_changelog_section(&t, &new_ver))
                    .filter(|s| !s.is_empty())
            })
            .unwrap_or_default()
    };

    let now_ms = (now_epoch() * 1000.0) as i64;
    let cur_pid = std::process::id() as u64;
    let auto_reloaded = if auto_refresh {
        refresh_fn(MCP_SERVER_NAME, &resolved_data)
    } else {
        false
    };

    let cache_payload = json!({
        "ok": true,
        "current_version": new_ver,
        "latest_version": new_ver,
        "has_update": false,
        "restart_required": true,
        "pending_restart_version": new_ver,
        "applied_by_pid": cur_pid,
        "checked_at_ms": now_ms,
        "repo_url": repo_url,
        "release_url": format!("{repo_url}/releases"),
        "release_notes": notes,
        "changelog_v": 2,
        "install_mode": if is_git { "git" } else { "zip" },
        "commands": cmds,
        "error": "",
    });
    write_cache(&resolved_data, &cache_payload);

    let msg = if auto_reloaded {
        format!("已更新至 v{new_ver}（本地缓存与偏好已保留），已自动触发后台 MCP 服务重载；请关闭并重开本面板使用新版。")
    } else {
        format!("已更新至 v{new_ver}（本地缓存与偏好已保留），请在 Customizations 中重载插件或重启客户端生效。")
    };

    json!({
        "ok": true,
        "previous_version": prev_ver,
        "updated_version": new_ver,
        "current_version": new_ver,
        "latest_version": new_ver,
        "has_update": false,
        "restart_required": true,
        "pending_restart_version": new_ver,
        "auto_reloaded": auto_reloaded,
        "repo_url": repo_url,
        "release_url": format!("{repo_url}/releases"),
        "release_notes": notes,
        "commands": cmds,
        "message": msg,
        "error": "",
    })
}
