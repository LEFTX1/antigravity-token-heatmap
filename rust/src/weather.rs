use crate::live_state::now_epoch;
use crate::proxy::build_external_agent;
use crate::storage::{atomic_write_json, get_data_dir, load_ui_prefs, save_weather_location};
use serde_json::{json, Value};
use std::fs;
use std::path::Path;
use std::time::Duration;

const WEATHER_CACHE_FILE: &str = "weather_cache_v1.json";
const WEATHER_TTL_SEC: f64 = 15.0 * 60.0;

/// Map every WMO 4677 weather code (0..99) to a Chinese label and canonical rendering effect.
pub fn classify_wmo(code: i64) -> (&'static str, &'static str) {
    match code {
        0 => ("晴", "clear"),
        1 => ("大部晴朗", "few_clouds"),
        2 => ("多云", "partly_cloudy"),
        3 => ("阴", "overcast"),
        45 => ("雾", "fog"),
        48 => ("冻雾", "rime_fog"),
        51 => ("毛毛雨", "drizzle"),
        53 => ("中毛毛雨", "drizzle"),
        55 => ("浓毛毛雨", "drizzle_heavy"),
        56 | 57 => ("冻毛毛雨", "freezing_drizzle"),
        61 => ("小雨", "rain_light"),
        63 => ("中雨", "rain_mod"),
        65 => ("大雨", "rain_heavy"),
        66 | 67 => ("冻雨", "freezing_rain"),
        71 => ("小雪", "snow_light"),
        73 => ("中雪", "snow_mod"),
        75 => ("大雪", "snow_heavy"),
        77 => ("冰粒", "ice_pellets"),
        80 => ("阵雨", "shower_light"),
        81 => ("中阵雨", "shower_mod"),
        82 => ("暴雨", "shower_heavy"),
        85 => ("阵雪", "snow_light"),
        86 => ("大阵雪", "snow_heavy"),
        95 => ("雷阵雨", "thunder"),
        96 | 99 => ("雷暴冰雹", "thunder_hail"),
        _ => ("多云", "partly_cloudy"),
    }
}

/// Build smart progressive search candidates for Chinese/English addresses
/// (e.g. "广东省深圳市南山区" -> ["广东省深圳市南山区", "深圳市南山区", "南山区", "深圳"]).
pub fn build_geo_candidates(raw: &str) -> Vec<String> {
    let clean: String = raw
        .trim()
        .replace(['，', ',', '·', '/', '\\'], " ")
        .split_whitespace()
        .collect::<Vec<_>>()
        .join(" ");
    if clean.is_empty() {
        return Vec::new();
    }
    let mut out: Vec<String> = Vec::new();
    let mut push = |s: &str| {
        let t = s.trim();
        if !t.is_empty() && !out.iter().any(|x| x == t) {
            out.push(t.to_string());
        }
    };
    push(&clean);

    // Split by spaces if user entered "广东 深圳 南山" or "Tokyo Japan"
    let tokens: Vec<&str> = clean.split(' ').filter(|s| !s.is_empty()).collect();
    if tokens.len() >= 2 {
        push(tokens[tokens.len() - 1]);
        push(tokens[tokens.len() - 2]);
        push(tokens[0]);
    }

    // Parse Chinese administrative suffixes: 省 / 自治区 / 市 / 州 / 区 / 县
    let no_space = clean.replace(' ', "");
    let mut segs: Vec<String> = Vec::new();
    let mut cur = String::new();
    for ch in no_space.chars() {
        cur.push(ch);
        if matches!(ch, '省' | '市' | '区' | '县' | '州' | '镇' | '乡') {
            segs.push(cur.clone());
            cur.clear();
        }
    }
    if !cur.is_empty() {
        segs.push(cur);
    }
    if segs.len() >= 2 {
        // Prefer city-level (second-to-last or the one ending in 市) and district-level
        for seg in segs.iter().rev() {
            let trimmed = seg.trim_end_matches(['省', '市', '区', '县', '州']);
            if trimmed.chars().count() >= 2 {
                push(seg);
                push(trimmed);
            }
        }
    } else {
        let stripped = no_space.trim_end_matches(['省', '市', '区', '县', '州']);
        if stripped.chars().count() >= 2 {
            push(stripped);
        }
    }
    out
}

fn geocode_query_once(agent: &ureq::Agent, q: &str) -> Result<Vec<Value>, String> {
    let encoded: String = url::form_urlencoded::byte_serialize(q.as_bytes()).collect();
    let endpoint = format!(
        "https://geocoding-api.open-meteo.com/v1/search?name={encoded}&count=6&language=zh&format=json"
    );
    let resp = agent
        .get(&endpoint)
        .call()
        .map_err(|e| format!("地理编码请求失败: {e}"))?;
    let raw_body = resp
        .into_string()
        .map_err(|e| format!("地理编码读取失败: {e}"))?;
    let body: Value = serde_json::from_str(&raw_body)
        .map_err(|e| format!("地理编码解析失败: {e}"))?;
    let list = body
        .get("results")
        .and_then(|v| v.as_array())
        .cloned()
        .unwrap_or_default();
    Ok(list)
}

fn normalize_geo_item(item: &Value, raw_query: &str) -> Option<Value> {
    let lat = item.get("latitude").and_then(|v| v.as_f64())?;
    let lon = item.get("longitude").and_then(|v| v.as_f64())?;
    let name = item.get("name").and_then(|v| v.as_str()).unwrap_or("").trim();
    if name.is_empty() {
        return None;
    }
    let admin = item.get("admin1").and_then(|v| v.as_str()).unwrap_or("").trim();
    let country = item.get("country").and_then(|v| v.as_str()).unwrap_or("").trim();
    let tz = item.get("timezone").and_then(|v| v.as_str()).unwrap_or("auto").trim();
    let pop = item.get("population").and_then(|v| v.as_u64()).unwrap_or(0);
    Some(json!({
        "query": raw_query.trim(),
        "name": name,
        "admin": admin,
        "country": country,
        "lat": (lat * 10000.0).round() / 10000.0,
        "lon": (lon * 10000.0).round() / 10000.0,
        "timezone": tz,
        "population": pop,
    }))
}

fn score_geo_match(item: &Value, raw_query: &str) -> i64 {
    let q = raw_query.trim().to_lowercase();
    let name = item.get("name").and_then(|v| v.as_str()).unwrap_or("").to_lowercase();
    let admin = item
        .get("admin")
        .or_else(|| item.get("admin1"))
        .and_then(|v| v.as_str())
        .unwrap_or("")
        .to_lowercase();
    let country = item.get("country").and_then(|v| v.as_str()).unwrap_or("").to_lowercase();
    let pop = item.get("population").and_then(|v| v.as_u64()).unwrap_or(0) as i64;
    let mut score: i64 = (pop / 200_000).min(80);
    if !name.is_empty() && (q == name || q.contains(&name)) {
        score += 120;
    }
    if !admin.is_empty() {
        let admin_short = admin.trim_end_matches(['省', '市']);
        if !admin_short.is_empty() && q.contains(admin_short) {
            score += 90;
        }
    }
    if !country.is_empty() && q.contains(&country) {
        score += 40;
    }
    score
}

pub fn rank_and_dedup_geo(mut items: Vec<Value>, raw_query: &str) -> Vec<Value> {
    items.sort_by(|a, b| {
        let sa = score_geo_match(a, raw_query);
        let sb = score_geo_match(b, raw_query);
        let pa = a.get("population").and_then(|v| v.as_u64()).unwrap_or(0);
        let pb = b.get("population").and_then(|v| v.as_u64()).unwrap_or(0);
        sb.cmp(&sa).then_with(|| pb.cmp(&pa))
    });
    let mut out: Vec<Value> = Vec::new();
    for norm in items {
        let n_name = norm["name"].as_str().unwrap_or("").trim().to_lowercase();
        let n_admin = norm["admin"].as_str().unwrap_or("").trim().to_lowercase();
        let n_country = norm["country"].as_str().unwrap_or("").trim().to_lowercase();
        let n_lat = norm["lat"].as_f64().unwrap_or(0.0);
        let n_lon = norm["lon"].as_f64().unwrap_or(0.0);
        let dup = out.iter().any(|e| {
            let same_label = e["name"].as_str().unwrap_or("").trim().to_lowercase() == n_name
                && e["admin"].as_str().unwrap_or("").trim().to_lowercase() == n_admin
                && e["country"].as_str().unwrap_or("").trim().to_lowercase() == n_country;
            let dlat = (e["lat"].as_f64().unwrap_or(0.0) - n_lat).abs();
            let dlon = (e["lon"].as_f64().unwrap_or(0.0) - n_lon).abs();
            same_label || (dlat < 0.08 && dlon < 0.08)
        });
        if !dup {
            out.push(norm);
            if out.len() >= 5 {
                break;
            }
        }
    }
    out
}

pub fn resolve_location_candidates(raw_query: &str) -> Result<Vec<Value>, String> {
    let candidates = build_geo_candidates(raw_query);
    if candidates.is_empty() {
        return Err("请输入城市或地区名称".to_string());
    }
    let agent = build_external_agent(Duration::from_secs(7));
    let mut collected: Vec<Value> = Vec::new();
    let mut last_err: Option<String> = None;

    for q in candidates.iter().take(4) {
        match geocode_query_once(&agent, q) {
            Ok(rows) if !rows.is_empty() => {
                for r in &rows {
                    if let Some(norm) = normalize_geo_item(r, raw_query) {
                        collected.push(norm);
                    }
                }
                if rank_and_dedup_geo(collected.clone(), raw_query).len() >= 3 {
                    break;
                }
            }
            Ok(_) => {}
            Err(e) => {
                last_err = Some(e);
            }
        }
    }

    if collected.is_empty() {
        return Err(last_err.unwrap_or_else(|| format!("未找到匹配地区「{}」", raw_query.trim())));
    }
    Ok(rank_and_dedup_geo(collected, raw_query))
}

fn cache_key_for(lat: f64, lon: f64) -> String {
    format!("{:.2},{:.2}", lat, lon)
}

fn read_weather_cache(data_dir: Option<&Path>, key: &str) -> Option<Value> {
    let p = get_data_dir(data_dir).join(WEATHER_CACHE_FILE);
    let raw = fs::read_to_string(&p).ok()?;
    let val: Value = serde_json::from_str(&raw).ok()?;
    if val.get("cacheKey").and_then(|v| v.as_str()) == Some(key) {
        Some(val)
    } else {
        None
    }
}

fn fetch_open_meteo(loc: &Value) -> Result<Value, String> {
    let lat = loc.get("lat").and_then(|v| v.as_f64()).ok_or("缺少纬度")?;
    let lon = loc.get("lon").and_then(|v| v.as_f64()).ok_or("缺少经度")?;
    let agent = build_external_agent(Duration::from_secs(7));
    let endpoint = format!(
        "https://api.open-meteo.com/v1/forecast?latitude={lat:.4}&longitude={lon:.4}&current=temperature_2m,apparent_temperature,relative_humidity_2m,is_day,precipitation,rain,showers,snowfall,weather_code,cloud_cover,wind_speed_10m,wind_direction_10m&daily=sunrise,sunset&timezone=auto&forecast_days=1"
    );
    let resp = agent
        .get(&endpoint)
        .call()
        .map_err(|e| format!("天气请求失败: {e}"))?;
    let raw_body = resp
        .into_string()
        .map_err(|e| format!("天气数据读取失败: {e}"))?;
    let body: Value = serde_json::from_str(&raw_body)
        .map_err(|e| format!("天气数据解析失败: {e}"))?;
    let cur = body.get("current").ok_or("天气接口缺少 current 字段")?;
    let code = cur.get("weather_code").and_then(|v| v.as_i64()).unwrap_or(0);
    let (kind, effect) = classify_wmo(code);
    let daily = body.get("daily");
    let sunrise = daily
        .and_then(|d| d.get("sunrise"))
        .and_then(|a| a.as_array())
        .and_then(|a| a.first())
        .and_then(|v| v.as_str())
        .unwrap_or("");
    let sunset = daily
        .and_then(|d| d.get("sunset"))
        .and_then(|a| a.as_array())
        .and_then(|a| a.first())
        .and_then(|v| v.as_str())
        .unwrap_or("");

    let mut clean_loc = loc.clone();
    if let Some(tz) = body.get("timezone").and_then(|v| v.as_str()) {
        if let Some(obj) = clean_loc.as_object_mut() {
            obj.insert("timezone".into(), json!(tz));
        }
    }

    let now = now_epoch();
    Ok(json!({
        "ok": true,
        "mode": "live",
        "source": "open-meteo",
        "cached": false,
        "stale": false,
        "cacheKey": cache_key_for(lat, lon),
        "fetchedAt": now as i64,
        "location": clean_loc,
        "current": {
            "time": cur.get("time").and_then(|v| v.as_str()).unwrap_or(""),
            "utcOffsetSec": body.get("utc_offset_seconds").and_then(|v| v.as_i64()).unwrap_or(28800),
            "tempC": cur.get("temperature_2m").and_then(|v| v.as_f64()).unwrap_or(0.0),
            "apparentC": cur.get("apparent_temperature").and_then(|v| v.as_f64()).unwrap_or(0.0),
            "humidity": cur.get("relative_humidity_2m").and_then(|v| v.as_f64()).unwrap_or(50.0),
            "isDay": cur.get("is_day").and_then(|v| v.as_i64()).unwrap_or(1) != 0,
            "cloudCover": cur.get("cloud_cover").and_then(|v| v.as_f64()).unwrap_or(0.0),
            "windKmh": cur.get("wind_speed_10m").and_then(|v| v.as_f64()).unwrap_or(0.0),
            "windDir": cur.get("wind_direction_10m").and_then(|v| v.as_f64()).unwrap_or(0.0),
            "precipMm": cur.get("precipitation").and_then(|v| v.as_f64()).unwrap_or(0.0),
            "rainMm": cur.get("rain").and_then(|v| v.as_f64()).unwrap_or(0.0),
            "showersMm": cur.get("showers").and_then(|v| v.as_f64()).unwrap_or(0.0),
            "snowCm": cur.get("snowfall").and_then(|v| v.as_f64()).unwrap_or(0.0),
            "wmoCode": code,
            "kind": kind,
            "effect": effect,
            "sunrise": sunrise,
            "sunset": sunset,
        }
    }))
}

pub fn handle_world_weather(
    data_dir: Option<&Path>,
    query: Option<&str>,
    explicit_loc: Option<&Value>,
    save: bool,
    force: bool,
    clear: bool,
) -> Value {
    if clear {
        save_weather_location(data_dir, None);
        return json!({
            "ok": true,
            "mode": "simulated",
            "location": null,
            "candidates": [],
        });
    }

    let prefs_now = load_ui_prefs(data_dir);
    let offline_locked = prefs_now
        .get("offlineLock")
        .and_then(|v| v.as_bool())
        .unwrap_or(false);

    let mut candidates: Vec<Value> = Vec::new();
    let target_loc: Option<Value> = if let Some(loc) = explicit_loc.filter(|v| v.get("lat").is_some() && v.get("lon").is_some()) {
        if save {
            save_weather_location(data_dir, Some(loc));
        }
        Some(loc.clone())
    } else if let Some(q) = query.map(|s| s.trim()).filter(|s| !s.is_empty()) {
        let local_hits = crate::places::search_local_places(q, false);
        if !local_hits.is_empty() {
            candidates = local_hits;
            let picked = candidates.first().cloned();
            if save && candidates.len() == 1 {
                if let Some(ref p) = picked {
                    save_weather_location(data_dir, Some(p));
                }
            }
            picked
        } else if offline_locked {
            return json!({
                "ok": false,
                "mode": "offline",
                "error_code": "OFFLINE_LOCKED",
                "error": "已开启纯离线锁，已阻断外部地理编码请求（仅支持内置中国城市离线库）。",
                "candidates": crate::places::search_local_places(q, true),
            });
        } else {
            match resolve_location_candidates(q) {
                Ok(list) => {
                    candidates = list;
                    let picked = candidates.first().cloned();
                    if save {
                        if let Some(ref p) = picked {
                            save_weather_location(data_dir, Some(p));
                        }
                    }
                    picked
                }
                Err(err) => {
                    return json!({
                        "ok": false,
                        "mode": "error",
                        "error_code": "NETWORK_OFFLINE",
                        "error": err,
                        "candidates": [],
                    });
                }
            }
        }
    } else {
        prefs_now
            .get("weatherLocation")
            .filter(|v| v.is_object() && v.get("lat").is_some() && v.get("lon").is_some())
            .cloned()
    };

    let Some(loc) = target_loc else {
        return json!({
            "ok": true,
            "mode": "simulated",
            "location": null,
            "candidates": [],
        });
    };

    let lat = loc.get("lat").and_then(|v| v.as_f64()).unwrap_or(0.0);
    let lon = loc.get("lon").and_then(|v| v.as_f64()).unwrap_or(0.0);
    let key = cache_key_for(lat, lon);
    let now = now_epoch();

    if !force || offline_locked {
        if let Some(mut cached) = read_weather_cache(data_dir, &key) {
            let fetched = cached.get("fetchedAt").and_then(|v| v.as_f64()).unwrap_or(0.0);
            if offline_locked || now - fetched < WEATHER_TTL_SEC {
                if let Some(obj) = cached.as_object_mut() {
                    obj.insert("cached".into(), json!(true));
                    obj.insert("offlineLocked".into(), json!(offline_locked));
                    obj.insert("location".into(), loc.clone());
                    obj.insert("candidates".into(), json!(candidates));
                }
                return cached;
            }
        }
    }

    if offline_locked {
        return json!({
            "ok": false,
            "mode": "offline",
            "error_code": "OFFLINE_LOCKED",
            "error": "已开启纯离线锁，已跳过外部天气联网拉取（使用本地模拟天气）。",
            "location": loc,
            "candidates": candidates,
        });
    }

    match fetch_open_meteo(&loc) {
        Ok(mut fresh) => {
            let p = get_data_dir(data_dir).join(WEATHER_CACHE_FILE);
            atomic_write_json(&p, &fresh, false);
            if let Some(obj) = fresh.as_object_mut() {
                obj.insert("candidates".into(), json!(candidates));
            }
            fresh
        }
        Err(err) => {
            if let Some(mut stale) = read_weather_cache(data_dir, &key) {
                if let Some(obj) = stale.as_object_mut() {
                    obj.insert("cached".into(), json!(true));
                    obj.insert("stale".into(), json!(true));
                    obj.insert("error".into(), json!(err));
                    obj.insert("location".into(), loc);
                    obj.insert("candidates".into(), json!(candidates));
                }
                return stale;
            }
            json!({
                "ok": false,
                "mode": "fallback",
                "error": err,
                "location": loc,
                "candidates": candidates,
            })
        }
    }
}
