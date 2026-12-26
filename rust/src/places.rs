use serde_json::{json, Value};
use std::collections::{HashMap, HashSet};
use std::sync::OnceLock;

const PLACES_TXT: &str = include_str!("assets/cn_places.txt");

#[derive(Clone)]
struct PlaceNode {
    id: String,
    parent: String,
    name: String,
    py: String,
    lat: f64,
    lon: f64,
}

struct PlaceIndex {
    entries: Vec<PlaceNode>,
    by_code: HashMap<String, usize>,
    by_name: HashMap<String, Vec<usize>>,
}

fn is_municipality(id: &str) -> bool {
    matches!(id, "110000" | "120000" | "310000" | "500000" | "810000" | "820000")
}

fn usable(node: &PlaceNode) -> bool {
    node.parent != "100000" || is_municipality(&node.id)
}

fn normalize_query(raw: &str) -> String {
    let mut s = raw.trim().to_lowercase();
    s = s.replace('ü', "v");
    let mut out = String::with_capacity(s.len());
    for ch in s.chars() {
        if matches!(
            ch,
            ' ' | '\t' | '\n' | '\r' | '，' | ',' | '·' | '/' | '.' | '\'' | '’' | '_' | '-'
        ) {
            continue;
        }
        out.push(ch);
    }
    out.strip_prefix("中国").unwrap_or(&out).to_string()
}

fn aliases_for(id: &str) -> &'static [&'static str] {
    match id {
        "110000" => &["帝都", "京", "peking"],
        "310000" => &["魔都", "沪"],
        "500000" => &["山城", "渝"],
        "440300" => &["鹏城"],
        "440100" => &["羊城"],
        "510100" => &["蓉城"],
        "530100" => &["春城"],
        "810000" => &["hongkong"],
        "820000" => &["macao", "macau"],
        "650100" => &["urumqi"],
        "530000" => &["滇"],
        "420000" => &["鄂"],
        "430000" => &["湘"],
        "440000" => &["粤"],
        "510000" => &["川", "蜀"],
        "330000" => &["浙"],
        "350000" => &["闽"],
        "450000" => &["桂"],
        "320000" => &["苏"],
        "370000" => &["鲁"],
        "410000" => &["豫"],
        "340000" => &["皖"],
        "130000" => &["冀"],
        "360000" => &["赣"],
        "610000" => &["陕"],
        _ => &[],
    }
}

fn place_index() -> &'static PlaceIndex {
    static IDX: OnceLock<PlaceIndex> = OnceLock::new();
    IDX.get_or_init(|| {
        let mut entries = Vec::with_capacity(3400);
        let mut by_code = HashMap::with_capacity(3400);
        let mut by_name: HashMap<String, Vec<usize>> = HashMap::with_capacity(14000);

        for line in PLACES_TXT.lines() {
            let line = line.trim();
            if line.is_empty() {
                continue;
            }
            let parts: Vec<&str> = line.split('|').collect();
            if parts.len() < 7 {
                continue;
            }
            let id = parts[0].to_string();
            let parent = parts[1].to_string();
            let name = parts[2].to_string();
            let n: usize = parts[3].parse().unwrap_or(name.chars().count());
            let py = parts[4].to_lowercase();
            let lat = parts[5].parse::<f64>().unwrap_or(0.0) / 10000.0;
            let lon = parts[6].parse::<f64>().unwrap_or(0.0) / 10000.0;
            let short: String = name.chars().take(n).collect();
            let short_len = short.chars().count();
            let name_len = name.chars().count();

            let idx = entries.len();
            by_code.insert(id.clone(), idx);

            let mut keys: HashSet<String> = HashSet::new();
            keys.insert(name.clone());
            keys.insert(short.clone());
            keys.insert(py.clone());
            keys.insert(id.clone());
            for al in aliases_for(&id) {
                keys.insert((*al).to_string());
            }
            if name.ends_with("自治州") {
                keys.insert(format!("{short}州"));
            }
            if name.ends_with("新区") && name_len > 3 {
                let trimmed: String = name.chars().take(name_len - 2).collect();
                keys.insert(trimmed);
                keys.insert(py.strip_suffix("xin").unwrap_or(&py).to_string());
            }
            let last_ch = name.chars().last();
            let suffix = match last_ch {
                Some('市') => Some("shi"),
                Some('区') => Some("qu"),
                Some('县') => Some("xian"),
                Some('省') => Some("sheng"),
                _ => None,
            };
            if let Some(suf) = suffix {
                if name_len == short_len + 1 {
                    keys.insert(format!("{py}{suf}"));
                }
            }
            for k in keys {
                by_name.entry(k).or_default().push(idx);
            }
            entries.push(PlaceNode {
                id,
                parent,
                name,
                py,
                lat,
                lon,
            });
        }
        PlaceIndex {
            entries,
            by_code,
            by_name,
        }
    })
}

fn is_under(idx: &PlaceIndex, node_i: usize, parent_i: Option<usize>) -> bool {
    let Some(pi) = parent_i else {
        return true;
    };
    let pid = &idx.entries[pi].id;
    let node_parent = &idx.entries[node_i].parent;
    if node_parent == pid {
        return true;
    }
    if let Some(&gp_i) = idx.by_code.get(node_parent) {
        return &idx.entries[gp_i].parent == pid;
    }
    false
}

fn near_roman(a: &str, b: &str) -> bool {
    let ab: Vec<char> = a.chars().collect();
    let bb: Vec<char> = b.chars().collect();
    if ab.len().abs_diff(bb.len()) > 1 {
        return false;
    }
    if ab.len() > bb.len() {
        return near_roman(b, a);
    }
    let mut i = 0usize;
    while i < ab.len() && ab[i] == bb[i] {
        i += 1;
    }
    if i == ab.len() {
        return true;
    }
    if ab.len() == bb.len() && i + 1 < ab.len() && ab[i] == bb[i + 1] && ab[i + 1] == bb[i] {
        return ab[i + 2..] == bb[i + 2..];
    }
    let skip = usize::from(ab.len() == bb.len());
    ab[i + skip..] == bb[i + 1..]
}

fn as_location_json(idx: &PlaceIndex, node_i: usize) -> Value {
    let node = &idx.entries[node_i];
    let p_opt = idx.by_code.get(&node.parent).map(|&i| &idx.entries[i]);
    let prov_opt = p_opt.and_then(|p| idx.by_code.get(&p.parent).map(|&i| &idx.entries[i]));
    let mut admin_parts = Vec::new();
    let mut query_parts = Vec::new();
    if let Some(pr) = prov_opt {
        admin_parts.push(pr.name.as_str());
        query_parts.push(pr.name.as_str());
    }
    if let Some(p) = p_opt {
        admin_parts.push(p.name.as_str());
        query_parts.push(p.name.as_str());
    }
    query_parts.push(node.name.as_str());
    let tz = if node.id.starts_with("81") {
        "Asia/Hong_Kong"
    } else if node.id.starts_with("82") {
        "Asia/Macau"
    } else {
        "Asia/Shanghai"
    };
    json!({
        "query": query_parts.join(""),
        "admin": admin_parts.join(" · "),
        "name": node.name,
        "lat": node.lat,
        "lon": node.lon,
        "country": "中国",
        "timezone": tz,
    })
}

fn visit(
    idx: &PlaceIndex,
    text: &str,
    parent_i: Option<usize>,
    depth: usize,
    partial: bool,
    hits: &mut HashMap<usize, i32>,
) {
    if depth > 2 || text.is_empty() {
        return;
    }
    let record = |hits: &mut HashMap<usize, i32>, ni: usize, score: i32| {
        if !usable(&idx.entries[ni]) {
            return;
        }
        let e = hits.entry(ni).or_insert(0);
        if score > *e {
            *e = score;
        }
    };
    if let Some(list) = idx.by_name.get(text) {
        for &ni in list {
            if is_under(idx, ni, parent_i) {
                let s = 100 + i32::from(idx.entries[ni].name == text);
                record(hits, ni, s);
            }
        }
    }
    for (byte_pos, _) in text.char_indices().skip(1) {
        let prefix = &text[..byte_pos];
        let rest = &text[byte_pos..];
        if let Some(parents) = idx.by_name.get(prefix) {
            for &pi in parents {
                if is_under(idx, pi, parent_i) {
                    visit(idx, rest, Some(pi), depth + 1, partial, hits);
                }
            }
        }
    }
    if !partial {
        return;
    }
    if parent_i.is_none() && text.len() < 2 && text.is_ascii() {
        return;
    }
    for (ni, node) in idx.entries.iter().enumerate() {
        if (node.name.starts_with(text) || node.py.starts_with(text)) && is_under(idx, ni, parent_i)
        {
            let sc = if node.id.ends_with("00") { 30 } else { 20 };
            record(hits, ni, sc);
        }
    }
}

pub fn search_local_places(raw: &str, partial: bool) -> Vec<Value> {
    let term = normalize_query(raw);
    if term.is_empty() || term.chars().count() > 48 {
        return Vec::new();
    }
    let idx = place_index();
    let mut hits: HashMap<usize, i32> = HashMap::new();
    visit(idx, &term, None, 0, partial, &mut hits);
    if partial {
        if let Some(parents) = idx.by_name.get(&term) {
            for &pi in parents {
                if !usable(&idx.entries[pi]) {
                    let pid = &idx.entries[pi].id;
                    for (ni, node) in idx.entries.iter().enumerate() {
                        if &node.parent == pid && usable(node) {
                            let e = hits.entry(ni).or_insert(0);
                            if 10 > *e {
                                *e = 10;
                            }
                        }
                    }
                }
            }
        }
        if hits.is_empty() && term.chars().count() >= 5 && term.bytes().all(|b| b.is_ascii_lowercase())
        {
            for (ni, node) in idx.entries.iter().enumerate() {
                if usable(node) && near_roman(&term, &node.py) {
                    let sc = if node.id.ends_with("00") { 8 } else { 4 };
                    let e = hits.entry(ni).or_insert(0);
                    if sc > *e {
                        *e = sc;
                    }
                }
            }
        }
    }
    let mut ranked: Vec<(usize, i32)> = hits.into_iter().collect();
    ranked.sort_by(|a, b| b.1.cmp(&a.1).then_with(|| idx.entries[a.0].id.cmp(&idx.entries[b.0].id)));
    let limit = if partial { 7 } else { 32 };
    ranked
        .into_iter()
        .take(limit)
        .map(|(ni, _)| as_location_json(idx, ni))
        .collect()
}

pub fn is_unusable_province_label(raw: &str) -> bool {
    let term = normalize_query(raw);
    let idx = place_index();
    idx.by_name
        .get(&term)
        .is_some_and(|list| list.iter().any(|&i| !usable(&idx.entries[i])))
}

pub fn has_known_admin_prefix(raw: &str) -> bool {
    let term = normalize_query(raw);
    let chars: Vec<(usize, char)> = term.char_indices().collect();
    let idx = place_index();
    for k in 2..chars.len() {
        let prefix = &term[..chars[k].0];
        if idx.by_name.get(prefix).is_some_and(|list| {
            list.iter().any(|&i| {
                idx.entries[i].parent == "100000" || idx.entries[i].id.ends_with("00")
            })
        }) {
            return true;
        }
    }
    false
}
