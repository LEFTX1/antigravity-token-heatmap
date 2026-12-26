use crate::constants::{default_app_data_roots, CACHE_FILENAME, CACHE_VERSION};
use crate::metadata::ConvMeta;
use crate::parser::{decode_cache_bin, encode_cache_bin, ParsedTranscript};
use crate::session_curve::RawCurveFile;
use ahash::AHashMap;
use regex::Regex;
use serde_json::{json, Value};
use std::collections::{HashMap, HashSet};
use std::env;
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex, OnceLock};
use std::time::Instant;

const CACHE_BIN_FILENAME: &str = "transcript_cache_v11.bin";

pub fn val_to_i64(v: &Value) -> Option<i64> {
    v.as_i64()
        .or_else(|| v.as_f64().map(|f| f as i64))
        .or_else(|| v.as_str().and_then(|s| s.trim().parse::<i64>().ok()))
}

pub fn is_unexpanded_data_dir(s: &str) -> bool {
    let t = s.trim();
    t.is_empty() || t == "${PLUGIN_DATA}" || t == "$PLUGIN_DATA" || t == "%PLUGIN_DATA%"
}

pub type DiskCacheMap = AHashMap<String, Arc<ParsedTranscript>>;

#[derive(Clone)]
pub struct CachedManifestSignals {
    pub dir_mtime: f64,
    pub facts: Vec<(&'static str, &'static str, i64, &'static str)>,
}

#[derive(Default)]
pub struct MemCache {
    pub disk_by_dir: HashMap<PathBuf, Arc<DiskCacheMap>>,
    pub meta_by_roots: HashMap<Vec<PathBuf>, (Vec<(f64, f64, u64, f64, f64)>, ConvMeta)>,
    pub annot_file_cache: HashMap<PathBuf, (f64, u64, bool, Option<String>)>,
    pub dir_mf_v2: HashMap<PathBuf, CachedManifestSignals>,
    pub dir_mf_loaded_dirs: HashSet<PathBuf>,
    pub dir_mf_dirty: bool,
    pub dir_exists: AHashMap<String, (Instant, bool)>,
    pub last_disk_flush: Option<Instant>,
    pub last_parse_ms: f64,
    pub last_tz_offset_min: i32,
    pub raw_curve_files: HashMap<PathBuf, RawCurveFile>,
    pub raw_curve_lru: Vec<PathBuf>,
    pub spark_cache: HashMap<String, Value>,
    pub spark_lru: Vec<String>,
    pub curve_result_cache: HashMap<String, Value>,
    pub curve_result_lru: Vec<String>,
    pub custom_ai_scan: HashMap<String, HashMap<String, [i64; 2]>>,
    pub custom_ai_lru: Vec<String>,
    pub results: HashMap<String, Value>,
    pub results_lru: Vec<String>,
    pub all_details: HashMap<PathBuf, HashMap<String, Value>>,
    pub discover_cache: HashMap<Vec<PathBuf>, (Instant, HashMap<String, (PathBuf, f64, u64)>)>,
    pub scan_agg_cache: HashMap<Vec<PathBuf>, (Instant, Vec<(String, PathBuf, f64, u64)>, u64, f64)>,
    pub runtime_index_cache: HashMap<String, (Instant, Value)>,
    pub live_sessions_ttl: HashMap<String, (Instant, Value)>,
}

pub fn mem_cache() -> &'static Mutex<MemCache> {
    static MEM: OnceLock<Mutex<MemCache>> = OnceLock::new();
    MEM.get_or_init(|| Mutex::new(MemCache::default()))
}

#[cfg(test)]
pub fn clear_mem_cache() {
    if let Ok(mut g) = mem_cache().lock() {
        *g = MemCache::default();
    }
}

pub fn plugin_root() -> PathBuf {
    if let Ok(p) = env::var("PLUGIN_ROOT") {
        let trimmed = p.trim();
        if !trimmed.is_empty() {
            return PathBuf::from(trimmed);
        }
    }
    if let Ok(exe) = env::current_exe() {
        if let Some(parent) = exe.parent() {
            if parent.file_name().and_then(|s| s.to_str()) == Some("bin") {
                if let Some(root) = parent.parent() {
                    if root.join("plugin.json").is_file() || root.join("ui").is_dir() {
                        return root.to_path_buf();
                    }
                }
            }
            if parent.join("plugin.json").is_file() || parent.join("ui").is_dir() {
                return parent.to_path_buf();
            }
        }
    }
    env::current_dir().unwrap_or_else(|_| PathBuf::from("."))
}

pub fn get_data_dir(explicit_dir: Option<&Path>) -> PathBuf {
    let resolved = if let Some(d) = explicit_dir {
        let s = d.to_string_lossy();
        if !is_unexpanded_data_dir(&s) {
            d.to_path_buf()
        } else {
            default_data_dir()
        }
    } else {
        default_data_dir()
    };
    let _ = fs::create_dir_all(&resolved);
    resolved
}

fn default_data_dir() -> PathBuf {
    if let Ok(pd) = env::var("PLUGIN_DATA") {
        let trimmed = pd.trim();
        if !is_unexpanded_data_dir(trimmed) {
            return PathBuf::from(trimmed);
        }
    }
    for root in default_app_data_roots() {
        let candidate = root.join("plugin_data").join("token-heatmap");
        if candidate.is_dir() {
            return candidate;
        }
    }
    plugin_root().join("data")
}

// Keep the existing cache readable by earlier plugin versions. The auxiliary
// index stores only extension counters under a hash, never paths or file text.
const GROWTH_FILE: &str = "language_growth_v1.json";
fn growth_key(path: &str, item: &ParsedTranscript) -> String {
    use std::hash::{Hash, Hasher};
    let mut h = std::collections::hash_map::DefaultHasher::new();
    (path, item.size, item.mtime.to_bits()).hash(&mut h);
    format!("{:016x}", h.finish())
}

pub fn load_disk_cache(data_dir: Option<&Path>) -> DiskCacheMap {
    let mut cache = load_transcript_cache(data_dir);
    let path = get_data_dir(data_dir).join(GROWTH_FILE);
    type Index = HashMap<String, AHashMap<String, [i64; 3]>>;
    if let Some(mut index) = fs::read(path).ok().and_then(|b| serde_json::from_slice::<Index>(&b).ok()) {
        for (path, item) in &mut cache {
            if let Some(row) = index.remove(&growth_key(path, item)) {
                Arc::make_mut(item).language_growth = Some(row);
            }
        }
    }
    cache
}

fn load_transcript_cache(data_dir: Option<&Path>) -> DiskCacheMap {
    let dd = get_data_dir(data_dir);
    let bin_path = dd.join(CACHE_BIN_FILENAME);
    let json_path = dd.join(CACHE_FILENAME);

    let bin_mt = fs::metadata(&bin_path).ok().map(|m| mtime_f64(&m));
    let json_mt = fs::metadata(&json_path).ok().map(|m| mtime_f64(&m));

    // Fast path: binary cache exists and is at least as fresh as legacy JSON cache
    let use_bin = match (bin_mt, json_mt) {
        (Some(bm), Some(jm)) => bm + 0.5 >= jm,
        (Some(_), None) => true,
        _ => false,
    };
    if use_bin {
        if let Ok(bytes) = fs::read(&bin_path) {
            if let Some(map) = decode_cache_bin(&bytes) {
                return map;
            }
        }
    }

    // Seamless fallback / one-time migration from legacy transcript_cache_v9.json
    if json_path.is_file() {
        if let Ok(raw) = fs::read(&json_path) {
            if let Ok(parsed_map) = serde_json::from_slice::<AHashMap<String, ParsedTranscript>>(&raw) {
                let out: DiskCacheMap = parsed_map
                    .into_iter()
                    .map(|(k, v)| (k, Arc::new(v)))
                    .collect();
                save_disk_cache_bin_only(&dd, &out);
                return out;
            }
        }
    }
    AHashMap::new()
}

fn save_disk_cache_bin_only(dd: &Path, cache: &DiskCacheMap) {
    let bin_path = dd.join(CACHE_BIN_FILENAME);
    let tmp_path = dd.join(format!("{}.{}.tmp", CACHE_BIN_FILENAME, std::process::id()));
    let encoded = encode_cache_bin(cache);
    if fs::write(&tmp_path, &encoded).is_ok() {
        if fs::rename(&tmp_path, &bin_path).is_err() {
            let _ = fs::remove_file(&bin_path);
            let _ = fs::rename(&tmp_path, &bin_path);
        }
    } else {
        let _ = fs::remove_file(&tmp_path);
    }
}

fn intern_static(s: &str) -> Option<&'static str> {
    Some(match s {
        // kinds
        "plug" => "plug",
        "js" => "js",
        "py" => "py",
        "jvm" => "jvm",
        "mob" => "mob",
        "go" => "go",
        "rs" => "rs",
        "cpp" => "cpp",
        "cs" => "cs",
        // domains
        "ai_agent" => "ai_agent",
        "web_ui" => "web_ui",
        "backend_api" => "backend_api",
        "app_client" => "app_client",
        "sys_game" => "sys_game",
        "auto_script" => "auto_script",
        "media_create" => "media_create",
        "research_doc" => "research_doc",
        "general_dev" => "general_dev",
        // tags
        "Plugin/MCP" => "Plugin/MCP",
        "Browser Extension" => "Browser Extension",
        "MCP SDK" => "MCP SDK",
        "OpenAI SDK" => "OpenAI SDK",
        "LangChain" => "LangChain",
        "Electron" => "Electron",
        "Tauri" => "Tauri",
        "React Native" => "React Native",
        "Playwright" => "Playwright",
        "React" => "React",
        "Vue" => "Vue",
        "Next.js" => "Next.js",
        "Svelte" => "Svelte",
        "Three.js" => "Three.js",
        "Vite" => "Vite",
        "Express" => "Express",
        "NestJS" => "NestJS",
        "Hono" => "Hono",
        "FastMCP" => "FastMCP",
        "OpenAI" => "OpenAI",
        "PyTorch" => "PyTorch",
        "OpenCV" => "OpenCV",
        "MoviePy" => "MoviePy",
        "Whisper" => "Whisper",
        "Pillow" => "Pillow",
        "Scrapling" => "Scrapling",
        "Scrapy" => "Scrapy",
        "FastAPI" => "FastAPI",
        "Django" => "Django",
        "Flask" => "Flask",
        "SQLAlchemy" => "SQLAlchemy",
        "CCXT" => "CCXT",
        "Spring/Java" => "Spring/Java",
        "Java" => "Java",
        "Android" => "Android",
        "Spring/Ktor" => "Spring/Ktor",
        "Flutter" => "Flutter",
        "Go" => "Go",
        "Rust GUI" => "Rust GUI",
        "Rust API" => "Rust API",
        "Rust" => "Rust",
        "C/C++" => "C/C++",
        "Unreal" => "Unreal",
        ".NET Game/Mod" => ".NET Game/Mod",
        "ASP.NET" => "ASP.NET",
        ".NET Desktop" => ".NET Desktop",
        _ => return None,
    })
}

pub fn hydrate_manifest_cache(dd: &Path) {
    {
        let Ok(mut g) = mem_cache().lock() else {
            return;
        };
        if !g.dir_mf_loaded_dirs.insert(dd.to_path_buf()) {
            return;
        }
    }
    let path = dd.join("dir_manifests_v1.json");
    let Ok(raw) = fs::read(&path) else {
        return;
    };
    let Ok(Value::Object(map)) = serde_json::from_slice::<Value>(&raw) else {
        return;
    };
    let Ok(mut g) = mem_cache().lock() else {
        return;
    };
    for (dir_str, val) in map {
        let Some(mt) = val.get("mt").and_then(|v| v.as_f64()) else {
            continue;
        };
        let mut facts = Vec::new();
        if let Some(arr) = val.get("f").and_then(|v| v.as_array()) {
            for item in arr {
                if let Some(a) = item.as_array() {
                    if a.len() == 4 {
                        if let (Some(k), Some(d), Some(pts), Some(t)) = (
                            a[0].as_str().and_then(intern_static),
                            a[1].as_str().and_then(intern_static),
                            a[2].as_i64(),
                            a[3].as_str().and_then(intern_static),
                        ) {
                            facts.push((k, d, pts, t));
                        }
                    }
                }
            }
        }
        g.dir_mf_v2
            .entry(PathBuf::from(dir_str))
            .or_insert(CachedManifestSignals {
                dir_mtime: mt,
                facts,
            });
    }
}

pub fn flush_manifest_cache(dd: &Path) {
    let snapshot: Option<Vec<(String, f64, Vec<(&'static str, &'static str, i64, &'static str)>)>> =
        mem_cache().lock().ok().and_then(|mut g| {
            if !g.dir_mf_dirty {
                return None;
            }
            g.dir_mf_dirty = false;
            Some(
                g.dir_mf_v2
                    .iter()
                    .map(|(p, c)| (p.to_string_lossy().into_owned(), c.dir_mtime, c.facts.clone()))
                    .collect(),
            )
        });
    let Some(items) = snapshot else {
        return;
    };
    let mut obj = serde_json::Map::with_capacity(items.len());
    for (p, mt, facts) in items {
        let f_arr: Vec<Value> = facts
            .into_iter()
            .map(|(k, d, pts, t)| json!([k, d, pts, t]))
            .collect();
        obj.insert(p, json!({ "mt": mt, "f": f_arr }));
    }
    atomic_write_json(&dd.join("dir_manifests_v1.json"), &Value::Object(obj), false);
}

pub fn save_disk_cache(data_dir: Option<&Path>, cache: &DiskCacheMap) {
    let dd = get_data_dir(data_dir);
    save_disk_cache_bin_only(&dd, cache);
    let index: serde_json::Map<String, Value> = cache.iter().filter_map(|(path, item)| {
        let growth = item.language_growth.as_ref()?;
        Some((growth_key(path, item), json!(growth)))
    }).collect();
    atomic_write_json(&dd.join(GROWTH_FILE), &Value::Object(index), false);
    for old_v in 1..CACHE_VERSION {
        for ext in ["json", "bin"] {
            let old_p = dd.join(format!("transcript_cache_v{old_v}.{ext}"));
            if old_p.exists() {
                let _ = fs::remove_file(old_p);
            }
        }
    }
    if let Ok(mut g) = mem_cache().lock() {
        g.last_disk_flush = Some(Instant::now());
    }
}

pub fn atomic_write_json(path: &Path, val: &Value, pretty: bool) {
    if let Some(par) = path.parent() {
        let _ = fs::create_dir_all(par);
    }
    let tmp = path.with_extension(format!("json.{}.tmp", std::process::id()));
    let content = if pretty {
        serde_json::to_string_pretty(val)
    } else {
        serde_json::to_string(val)
    };
    if let Ok(text) = content {
        if fs::write(&tmp, text).is_ok() {
            if fs::rename(&tmp, path).is_err() {
                let _ = fs::remove_file(path);
                let _ = fs::rename(&tmp, path);
            }
        } else {
            let _ = fs::remove_file(&tmp);
        }
    }
}

pub fn normalize_custom_phrases(items: &[String]) -> Vec<String> {
    let mut out = Vec::new();
    let mut seen = HashSet::new();
    for raw in items {
        let s = raw.trim();
        if s.is_empty() || s.chars().count() > 24 {
            continue;
        }
        let low = s.to_lowercase();
        if !seen.insert(low) {
            continue;
        }
        out.push(s.to_string());
        if out.len() >= 12 {
            break;
        }
    }
    out
}

pub fn normalize_custom_phrases_val(items: Option<&Value>) -> Vec<String> {
    let Some(Value::Array(arr)) = items else {
        return Vec::new();
    };
    let strings: Vec<String> = arr
        .iter()
        .filter_map(|v| match v {
            Value::String(s) => Some(s.clone()),
            Value::Null => None,
            other => Some(other.to_string()),
        })
        .collect();
    normalize_custom_phrases(&strings)
}

fn id_token_re() -> &'static Regex {
    static RE: OnceLock<Regex> = OnceLock::new();
    RE.get_or_init(|| Regex::new(r"^[A-Za-z0-9_-]{1,48}$").unwrap())
}

pub fn normalize_id_list(items: &[String], max_items: usize) -> Vec<String> {
    let mut out = Vec::new();
    let mut seen = HashSet::new();
    let re = id_token_re();
    for raw in items {
        let s = raw.trim();
        if s.is_empty() || !re.is_match(s) || !seen.insert(s.to_string()) {
            continue;
        }
        out.push(s.to_string());
        if out.len() >= max_items {
            break;
        }
    }
    out
}

pub fn normalize_id_list_val(items: Option<&Value>, max_items: usize) -> Vec<String> {
    let Some(Value::Array(arr)) = items else {
        return Vec::new();
    };
    let strings: Vec<String> = arr
        .iter()
        .filter_map(|v| match v {
            Value::String(s) => Some(s.clone()),
            _ => None,
        })
        .collect();
    normalize_id_list(&strings, max_items)
}

pub fn normalize_project_tags(items: &HashMap<String, String>, max_items: usize) -> HashMap<String, String> {
    let mut out = HashMap::new();
    let mut keys: Vec<&String> = items.keys().collect();
    keys.sort();
    for rk in keys {
        let k: String = rk.trim().chars().take(80).collect();
        let v: String = items.get(rk).map(|s| s.trim().chars().take(32).collect()).unwrap_or_default();
        if k.is_empty() || v.is_empty() {
            continue;
        }
        out.insert(k, v);
        if out.len() >= max_items {
            break;
        }
    }
    out
}

pub fn normalize_project_tags_val(items: Option<&Value>, max_items: usize) -> HashMap<String, String> {
    let Some(Value::Object(obj)) = items else {
        return HashMap::new();
    };
    let mut raw_map = HashMap::new();
    for (k, v) in obj {
        if let Some(sv) = v.as_str() {
            raw_map.insert(k.clone(), sv.to_string());
        } else if !v.is_null() {
            raw_map.insert(k.clone(), v.to_string());
        }
    }
    normalize_project_tags(&raw_map, max_items)
}

pub fn load_ui_prefs(data_dir: Option<&Path>) -> Value {
    let dd = get_data_dir(data_dir);
    let p = dd.join("prefs.json");
    if let Ok(raw_s) = fs::read_to_string(&p) {
        if let Ok(Value::Object(raw)) = serde_json::from_str::<Value>(&raw_s) {
            let g = raw
                .get("granularity")
                .and_then(val_to_i64)
                .unwrap_or(50)
                .clamp(0, 100);
            let tm_raw = raw.get("themeMode").and_then(|v| v.as_str()).unwrap_or("auto");
            let tm = match tm_raw {
                "auto" | "dark" | "light" => tm_raw,
                _ => "auto",
            };
            let cp = normalize_custom_phrases_val(raw.get("customPhrases"));
            let ca = normalize_custom_phrases_val(raw.get("customAiPhrases"));
            let cs = normalize_id_list_val(raw.get("collapsedSections"), 32);
            let pb = normalize_id_list_val(raw.get("pinnedBadges"), 3);
            let pt = normalize_project_tags_val(raw.get("projectTags"), 120);
            let ct = normalize_project_tags_val(raw.get("convTags"), 120);
            let wl = normalize_weather_location_val(raw.get("weatherLocation"));
            let offline_lock = raw.get("offlineLock").and_then(|v| v.as_bool()).unwrap_or(false);
            let privacy_all = raw.get("privacyAll").and_then(|v| v.as_bool()).unwrap_or(false);
            let hud_dodge = raw.get("hudDodge").and_then(|v| v.as_bool()).unwrap_or(true);
            let view_preset = match raw.get("viewPreset").and_then(|v| v.as_str()).unwrap_or("full") {
                "compact" | "full" => raw.get("viewPreset").and_then(|v| v.as_str()).unwrap_or("full"),
                _ => "full",
            };
            let hm_palette = match raw.get("hmPalette").and_then(|v| v.as_str()).unwrap_or("aurora") {
                "aurora" | "ocean" | "amber" | "viridis" => raw.get("hmPalette").and_then(|v| v.as_str()).unwrap_or("aurora"),
                _ => "aurora",
            };
            let currency = match raw.get("currency").and_then(|v| v.as_str()).unwrap_or("USD") {
                "USD" | "CNY" => raw.get("currency").and_then(|v| v.as_str()).unwrap_or("USD"),
                _ => "USD",
            };
            let cny_rate = raw.get("cnyRate").and_then(|v| v.as_f64()).filter(|x| x.is_finite() && *x > 1.0 && *x < 20.0).unwrap_or(7.25);
            let unit_style = match raw.get("unitStyle").and_then(|v| v.as_str()).unwrap_or("intl") {
                "intl" | "zh" => raw.get("unitStyle").and_then(|v| v.as_str()).unwrap_or("intl"),
                _ => "intl",
            };
            let ticker_fun = raw.get("tickerFun").and_then(|v| v.as_bool()).unwrap_or(false);
            let star_labels = raw.get("starLabels").and_then(|v| v.as_bool()).unwrap_or(false);
            let stage_heights = raw.get("stageHeights").filter(|v| v.is_object()).cloned().unwrap_or_else(|| json!({}));
            let starred_convs = normalize_project_tags_val(raw.get("starredConvs"), 200);
            let tz_offset_min = raw.get("tzOffsetMin").and_then(val_to_i64);
            return json!({
                "granularity": g,
                "themeMode": tm,
                "customPhrases": cp,
                "customAiPhrases": ca,
                "collapsedSections": cs,
                "pinnedBadges": pb,
                "projectTags": pt,
                "convTags": ct,
                "weatherLocation": wl,
                "offlineLock": offline_lock,
                "privacyAll": privacy_all,
                "hudDodge": hud_dodge,
                "viewPreset": view_preset,
                "hmPalette": hm_palette,
                "currency": currency,
                "cnyRate": cny_rate,
                "unitStyle": unit_style,
                "tickerFun": ticker_fun,
                "starLabels": star_labels,
                "stageHeights": stage_heights,
                "starredConvs": starred_convs,
                "tzOffsetMin": tz_offset_min,
                "saved": true,
            });
        }
    }
    json!({
        "granularity": 50,
        "themeMode": "auto",
        "customPhrases": [],
        "customAiPhrases": [],
        "collapsedSections": [],
        "pinnedBadges": [],
        "projectTags": {},
        "convTags": {},
        "weatherLocation": null,
        "offlineLock": false,
        "privacyAll": false,
        "hudDodge": true,
        "viewPreset": "full",
        "hmPalette": "aurora",
        "currency": "USD",
        "cnyRate": 7.25,
        "unitStyle": "intl",
        "tickerFun": false,
        "starLabels": false,
        "stageHeights": {},
        "starredConvs": {},
        "tzOffsetMin": null,
        "saved": false,
    })
}

fn normalize_weather_location_val(v: Option<&Value>) -> Value {
    let Some(Value::Object(obj)) = v else {
        return Value::Null;
    };
    let Some(lat) = obj.get("lat").and_then(|x| x.as_f64()).filter(|x| x.is_finite() && (-90.0..=90.0).contains(x)) else {
        return Value::Null;
    };
    let Some(lon) = obj.get("lon").and_then(|x| x.as_f64()).filter(|x| x.is_finite() && (-180.0..=180.0).contains(x)) else {
        return Value::Null;
    };
    let clean_s = |k: &str, max: usize| -> String {
        obj.get(k)
            .and_then(|x| x.as_str())
            .unwrap_or("")
            .trim()
            .chars()
            .take(max)
            .collect()
    };
    let name = clean_s("name", 48);
    if name.is_empty() {
        return Value::Null;
    }
    json!({
        "query": clean_s("query", 64),
        "name": name,
        "admin": clean_s("admin", 48),
        "country": clean_s("country", 48),
        "lat": (lat * 10000.0).round() / 10000.0,
        "lon": (lon * 10000.0).round() / 10000.0,
        "timezone": clean_s("timezone", 48),
    })
}

pub fn save_weather_location(data_dir: Option<&Path>, loc: Option<&Value>) -> Value {
    let mut cur = load_ui_prefs(data_dir);
    let norm = normalize_weather_location_val(loc);
    if let Some(obj) = cur.as_object_mut() {
        obj.insert("weatherLocation".into(), norm.clone());
        obj.insert("saved".into(), json!(true));
    }
    let persist = build_persist_prefs_obj(cur.as_object().unwrap());
    let p = get_data_dir(data_dir).join("prefs.json");
    atomic_write_json(&p, &persist, false);
    if let Ok(mut g) = mem_cache().lock() {
        g.results.clear();
        g.results_lru.clear();
    }
    cur
}

fn merge_tag_map(existing: Option<&Value>, patch: &HashMap<String, String>) -> HashMap<String, String> {
    let mut merged = HashMap::new();
    if let Some(Value::Object(obj)) = existing {
        for (k, v) in obj {
            if let Some(sv) = v.as_str() {
                merged.insert(k.clone(), sv.to_string());
            }
        }
    }
    for (rk, rv) in patch {
        let k: String = rk.trim().chars().take(80).collect();
        if k.is_empty() {
            continue;
        }
        let v: String = rv.trim().chars().take(32).collect();
        if !v.is_empty() {
            merged.insert(k, v);
        } else {
            merged.remove(&k);
        }
    }
    normalize_project_tags(&merged, 120)
}

#[allow(clippy::too_many_arguments)]
pub fn save_ui_prefs(
    data_dir: Option<&Path>,
    granularity: Option<i64>,
    theme_mode: Option<&str>,
    custom_phrases: Option<&[String]>,
    custom_ai_phrases: Option<&[String]>,
    collapsed_sections: Option<&[String]>,
    pinned_badges: Option<&[String]>,
    project_tags: Option<&HashMap<String, String>>,
    conv_tags: Option<&HashMap<String, String>>,
) -> Value {
    let mut cur = load_ui_prefs(data_dir);
    let obj = cur.as_object_mut().unwrap();
    if let Some(g) = granularity {
        obj.insert("granularity".into(), json!(g.clamp(0, 100)));
    }
    if let Some(tm) = theme_mode {
        if matches!(tm, "auto" | "dark" | "light") {
            obj.insert("themeMode".into(), json!(tm));
        }
    }
    if let Some(cp) = custom_phrases {
        obj.insert("customPhrases".into(), json!(normalize_custom_phrases(cp)));
    }
    if let Some(ca) = custom_ai_phrases {
        obj.insert("customAiPhrases".into(), json!(normalize_custom_phrases(ca)));
    }
    if let Some(cs) = collapsed_sections {
        obj.insert("collapsedSections".into(), json!(normalize_id_list(cs, 32)));
    }
    if let Some(pb) = pinned_badges {
        obj.insert("pinnedBadges".into(), json!(normalize_id_list(pb, 3)));
    }
    if let Some(pt) = project_tags {
        let m = merge_tag_map(obj.get("projectTags"), pt);
        obj.insert("projectTags".into(), json!(m));
    }
    if let Some(ct) = conv_tags {
        let m = merge_tag_map(obj.get("convTags"), ct);
        obj.insert("convTags".into(), json!(m));
    }
    obj.insert("saved".into(), json!(true));

    let persist = build_persist_prefs_obj(obj);
    let p = get_data_dir(data_dir).join("prefs.json");
    atomic_write_json(&p, &persist, false);

    if let Ok(mut g) = mem_cache().lock() {
        g.results.clear();
        g.results_lru.clear();
        g.all_details.clear();
        g.live_sessions_ttl.clear();
    }
    cur
}

fn build_persist_prefs_obj(obj: &serde_json::Map<String, Value>) -> Value {
    json!({
        "granularity": obj.get("granularity").cloned().unwrap_or(json!(50)),
        "themeMode": obj.get("themeMode").cloned().unwrap_or(json!("auto")),
        "customPhrases": obj.get("customPhrases").cloned().unwrap_or(json!([])),
        "customAiPhrases": obj.get("customAiPhrases").cloned().unwrap_or(json!([])),
        "collapsedSections": obj.get("collapsedSections").cloned().unwrap_or(json!([])),
        "pinnedBadges": obj.get("pinnedBadges").cloned().unwrap_or(json!([])),
        "projectTags": obj.get("projectTags").cloned().unwrap_or(json!({})),
        "convTags": obj.get("convTags").cloned().unwrap_or(json!({})),
        "weatherLocation": obj.get("weatherLocation").cloned().unwrap_or(Value::Null),
        "offlineLock": obj.get("offlineLock").cloned().unwrap_or(json!(false)),
        "privacyAll": obj.get("privacyAll").cloned().unwrap_or(json!(false)),
        "hudDodge": obj.get("hudDodge").cloned().unwrap_or(json!(true)),
        "viewPreset": obj.get("viewPreset").cloned().unwrap_or(json!("full")),
        "hmPalette": obj.get("hmPalette").cloned().unwrap_or(json!("aurora")),
        "currency": obj.get("currency").cloned().unwrap_or(json!("USD")),
        "cnyRate": obj.get("cnyRate").cloned().unwrap_or(json!(7.25)),
        "unitStyle": obj.get("unitStyle").cloned().unwrap_or(json!("intl")),
        "tickerFun": obj.get("tickerFun").cloned().unwrap_or(json!(false)),
        "starLabels": obj.get("starLabels").cloned().unwrap_or(json!(false)),
        "stageHeights": obj.get("stageHeights").cloned().unwrap_or(json!({})),
        "starredConvs": obj.get("starredConvs").cloned().unwrap_or(json!({})),
        "tzOffsetMin": obj.get("tzOffsetMin").cloned().unwrap_or(Value::Null),
    })
}

pub fn save_ui_prefs_ext(data_dir: Option<&Path>, args: &Value) -> Value {
    let mut cur = load_ui_prefs(data_dir);
    let obj = cur.as_object_mut().unwrap();
    if let Some(v) = args.get("offline_lock").and_then(|x| x.as_bool()) {
        obj.insert("offlineLock".into(), json!(v));
    }
    if let Some(v) = args.get("privacy_all").and_then(|x| x.as_bool()) {
        obj.insert("privacyAll".into(), json!(v));
    }
    if let Some(v) = args.get("hud_dodge").and_then(|x| x.as_bool()) {
        obj.insert("hudDodge".into(), json!(v));
    }
    if let Some(v) = args.get("view_preset").and_then(|x| x.as_str()) {
        if matches!(v, "compact" | "full") {
            obj.insert("viewPreset".into(), json!(v));
        }
    }
    if let Some(v) = args.get("hm_palette").and_then(|x| x.as_str()) {
        if matches!(v, "aurora" | "ocean" | "amber" | "viridis") {
            obj.insert("hmPalette".into(), json!(v));
        }
    }
    if let Some(v) = args.get("currency").and_then(|x| x.as_str()) {
        if matches!(v, "USD" | "CNY") {
            obj.insert("currency".into(), json!(v));
        }
    }
    if let Some(v) = args.get("cny_rate").and_then(|x| x.as_f64()) {
        if v.is_finite() && v > 1.0 && v < 20.0 {
            obj.insert("cnyRate".into(), json!((v * 100.0).round() / 100.0));
        }
    }
    if let Some(v) = args.get("unit_style").and_then(|x| x.as_str()) {
        if matches!(v, "intl" | "zh") {
            obj.insert("unitStyle".into(), json!(v));
        }
    }
    if let Some(v) = args.get("ticker_fun").and_then(|x| x.as_bool()) {
        obj.insert("tickerFun".into(), json!(v));
    }
    if let Some(v) = args.get("star_labels").and_then(|x| x.as_bool()) {
        obj.insert("starLabels".into(), json!(v));
    }
    if let Some(Value::Object(sh)) = args.get("stage_heights") {
        let mut clean = serde_json::Map::new();
        for (k, v) in sh {
            if let Some(n) = val_to_i64(v) {
                if (120..=1200).contains(&n) {
                    clean.insert(k.chars().take(32).collect(), json!(n));
                }
            }
        }
        obj.insert("stageHeights".into(), Value::Object(clean));
    }
    if let Some(Value::Object(sc)) = args.get("starred_convs") {
        let mut patch = HashMap::new();
        for (k, v) in sc {
            if let Some(s) = v.as_str() {
                patch.insert(k.clone(), s.to_string());
            } else if v.is_null() {
                patch.insert(k.clone(), String::new());
            }
        }
        let m = merge_tag_map(obj.get("starredConvs"), &patch);
        obj.insert("starredConvs".into(), json!(m));
    }
    obj.insert("saved".into(), json!(true));
    let persist = build_persist_prefs_obj(obj);
    let p = get_data_dir(data_dir).join("prefs.json");
    atomic_write_json(&p, &persist, false);
    if let Ok(mut g) = mem_cache().lock() {
        g.results.clear();
        g.results_lru.clear();
    }
    cur
}

pub fn reset_ui_prefs(data_dir: Option<&Path>) -> Value {
    let p = get_data_dir(data_dir).join("prefs.json");
    let _ = fs::remove_file(&p);
    if let Ok(mut g) = mem_cache().lock() {
        g.results.clear();
        g.results_lru.clear();
        g.all_details.clear();
    }
    load_ui_prefs(data_dir)
}

pub fn invalidate_and_rebuild_cache(data_dir: Option<&Path>) -> bool {
    let dd = get_data_dir(data_dir);
    let _ = fs::remove_file(dd.join(CACHE_BIN_FILENAME));
    let _ = fs::remove_file(dd.join(CACHE_FILENAME));
    let _ = fs::remove_file(dd.join(GROWTH_FILE));
    if let Ok(mut g) = mem_cache().lock() {
        g.disk_by_dir.remove(&dd);
        g.results.clear();
        g.results_lru.clear();
        g.all_details.clear();
        g.discover_cache.clear();
        g.scan_agg_cache.clear();
        g.live_sessions_ttl.clear();
    }
    true
}

pub fn cache_file_bytes(data_dir: Option<&Path>) -> u64 {
    let dd = get_data_dir(data_dir);
    fs::metadata(dd.join(CACHE_BIN_FILENAME))
        .map(|m| m.len())
        .unwrap_or(0)
}

pub fn mtime_f64(meta: &fs::Metadata) -> f64 {
    meta.modified()
        .ok()
        .and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok())
        .map(|d| d.as_secs_f64())
        .unwrap_or(0.0)
}
