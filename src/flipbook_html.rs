use crate::constants::home_dir;
use crate::metadata::round_dp;
use crate::storage::get_data_dir;
use chrono::Local;
use serde_json::{json, Map, Value};
use std::collections::BTreeMap;
use std::fs;
use std::path::{Path, PathBuf};
use std::process::Command;

const FLIPBOOK_CSS: &str = include_str!("assets/flipbook.css");
const FLIPBOOK_PREFIX_JS: &str = include_str!("assets/flipbook_prefix.js");
const FLIPBOOK_SUFFIX_JS: &str = include_str!("assets/flipbook_suffix.js");

fn v_i64(obj: Option<&Value>, key: &str) -> i64 {
    obj.and_then(|o| o.get(key))
        .and_then(|v| v.as_i64().or_else(|| v.as_f64().map(|f| f as i64)))
        .unwrap_or(0)
}

fn v_f64(obj: Option<&Value>, key: &str) -> f64 {
    obj.and_then(|o| o.get(key))
        .and_then(|v| v.as_f64().or_else(|| v.as_i64().map(|i| i as f64)))
        .unwrap_or(0.0)
}

fn v_str<'a>(obj: Option<&'a Value>, key: &str, default_val: &'a str) -> &'a str {
    obj.and_then(|o| o.get(key))
        .and_then(|v| v.as_str())
        .filter(|s| !s.is_empty())
        .unwrap_or(default_val)
}

pub fn compute_persona(data: &Value) -> Value {
    let summary = data.get("summary");
    let chrono = data.get("chronotype");
    let autonomy = data.get("autonomy");
    let leverage = data.get("leverage");
    let swarm = data.get("swarm");

    let hourly: Vec<i64> = chrono
        .and_then(|c| c.get("hourlyCalls"))
        .and_then(|v| v.as_array())
        .map(|a| {
            a.iter()
                .map(|x| x.as_i64().or_else(|| x.as_f64().map(|f| f as i64)).unwrap_or(0))
                .collect()
        })
        .unwrap_or_else(|| vec![0; 24]);

    let tot_h: i64 = hourly.iter().sum::<i64>().max(1);
    let night_calls: i64 = hourly.iter().take(6).sum();
    let night_pct = night_calls as f64 / tot_h as f64;
    let max_children = v_i64(swarm, "maxChildren");
    let max_min = v_f64(autonomy, "maxMin");
    let langs_cnt = v_i64(summary, "distinctLangs").max(
        data.get("languages")
            .and_then(|v| v.as_array())
            .map(|a| a.len() as i64)
            .unwrap_or(0),
    );
    let char_ratio = v_f64(leverage, "charRatio");

    if night_pct >= 0.35 {
        return json!({
            "title": "凌晨炼金架构师",
            "keyword": "不眠",
            "rarity": format!("00–05 点算力占比 {}%", round_dp(night_pct * 100.0, 1)),
            "quote": "当多数人已合上电脑，你与 AI 的代码交响才刚刚进入高潮。",
            "accent": "#3de066",
        });
    }
    if max_children >= 8 {
        return json!({
            "title": "千手集群大统帅",
            "keyword": "阵列",
            "rarity": format!("单场并发派发 {max_children} 个子代理"),
            "quote": "相比单兵突击，你更擅长在复杂战场编排并行协作矩阵。",
            "accent": "#38bdf8",
        });
    }
    if max_min >= 180.0 {
        return json!({
            "title": "极限心流深潜者",
            "keyword": "深潜",
            "rarity": format!("单令连续自主推进 {:.0} 分钟", max_min),
            "quote": "一句清晰指令即可托付整晚长征，真正的人机信任阈值已拉满。",
            "accent": "#c084fc",
        });
    }
    if langs_cnt >= 12 {
        return json!({
            "title": "巴别塔全栈旅人",
            "keyword": "通感",
            "rarity": format!("实战跨越 {langs_cnt} 种编程语言"),
            "quote": "不被单一语言与技术栈设限，问题指向哪里，边界就延伸到哪里。",
            "accent": "#f59e0b",
        });
    }
    if char_ratio >= 80.0 {
        return json!({
            "title": "百倍杠杆锻造师",
            "keyword": "撬动",
            "rarity": format!("人机字数杠杆 1 : {char_ratio}"),
            "quote": "言简意赅的一行提示词，在你手里变成成千上万行精密逻辑。",
            "accent": "#2dd4bf",
        });
    }
    let edit_hit = leverage
        .and_then(|l| l.get("editHitRate"))
        .and_then(|v| v.as_f64().or_else(|| v.as_i64().map(|i| i as f64)))
        .unwrap_or(100.0);
    json!({
        "title": "精密秩序构建师",
        "keyword": "秩序",
        "rarity": format!("编辑一次命中率 {edit_hit}%"),
        "quote": "稳健、精准、步步落盘，在高频迭代中守住工程质量底线。",
        "accent": "#3de066",
    })
}

fn sanitize_conv_entry(
    idx: isize,
    raw_title: &str,
    meta: Option<&Value>,
    share_public: bool,
    fallback_prefix: &str,
) -> Value {
    let masked = if idx >= 0 {
        format!("{fallback_prefix} #{}", idx + 1)
    } else {
        fallback_prefix.to_string()
    };
    let date = meta
        .and_then(|m| {
            m.get("firstDate")
                .or_else(|| m.get("date"))
                .and_then(|v| v.as_str())
        })
        .unwrap_or("");
    let dom_label = v_str(meta, "workDomainLabel", "通用研发与调试");
    let dom_color = v_str(meta, "workDomainColor", "#3de066");
    let mut obj = Map::new();
    obj.insert("maskedTitle".into(), json!(masked));
    obj.insert("calls".into(), json!(v_i64(meta, "calls")));
    obj.insert("fresh".into(), json!(v_i64(meta, "fresh")));
    obj.insert("output".into(), json!(v_i64(meta, "output")));
    obj.insert("date".into(), json!(date));
    obj.insert("domainLabel".into(), json!(dom_label));
    obj.insert("domainColor".into(), json!(dom_color));
    if !share_public && !raw_title.is_empty() {
        obj.insert("secretTitle".into(), json!(raw_title));
    }
    Value::Object(obj)
}

pub fn sanitize_report_payload(raw_data: &Value, share_public: bool, annual_mode: bool) -> Value {
    let summary = raw_data.get("summary");
    let tools = raw_data.get("tools");
    let finops = raw_data.get("finops").or_else(|| raw_data.get("apiEstimate"));
    let chrono = raw_data.get("chronotype");
    let leverage = raw_data.get("leverage");
    let autonomy = raw_data.get("autonomy");
    let ch = raw_data.get("contextHealth");
    let swarm = raw_data.get("swarm");
    let peak = raw_data.get("peakDay");
    let pp = raw_data.get("promptPhrases");
    let ai = raw_data.get("aiPhrases");

    let hourly: Vec<i64> = chrono
        .and_then(|c| c.get("hourlyCalls"))
        .and_then(|v| v.as_array())
        .map(|a| {
            a.iter()
                .map(|x| x.as_i64().or_else(|| x.as_f64().map(|f| f as i64)).unwrap_or(0))
                .collect()
        })
        .unwrap_or_else(|| vec![0; 24]);
    let hourly_fresh: Vec<i64> = chrono
        .and_then(|c| c.get("hourlyFresh"))
        .and_then(|v| v.as_array())
        .map(|a| {
            a.iter()
                .map(|x| x.as_i64().or_else(|| x.as_f64().map(|f| f as i64)).unwrap_or(0))
                .collect()
        })
        .unwrap_or_else(|| vec![0; 24]);
    let night_calls: i64 = hourly.iter().take(6).sum();
    let night_fresh: i64 = hourly_fresh.iter().take(6).sum();
    let tot_h = hourly.iter().sum::<i64>().max(1);

    let days_map = raw_data.get("days").and_then(|v| v.as_object());
    let mut monthly_agg: BTreeMap<String, (i64, i64, i64, i64)> = BTreeMap::new();
    let mut sorted_days: Vec<String> = Vec::new();
    if let Some(dm) = days_map {
        for (dk, _) in dm {
            sorted_days.push(dk.clone());
        }
        sorted_days.sort();
        for dk in &sorted_days {
            if dk.len() < 7 {
                continue;
            }
            let ym = dk[..7].to_string();
            let row = dm.get(dk);
            let calls = v_i64(row, "calls");
            let fresh = v_i64(row, "fresh");
            let output = v_i64(row, "output");
            let ent = monthly_agg.entry(ym).or_insert((0, 0, 0, 0));
            ent.0 += calls;
            ent.1 += fresh;
            ent.2 += output;
            if calls > 0 {
                ent.3 += 1;
            }
        }
    }
    let all_months: Vec<(String, (i64, i64, i64, i64))> = monthly_agg.into_iter().collect();
    let m_start = all_months.len().saturating_sub(12);
    let monthly_list: Vec<Value> = all_months[m_start..]
        .iter()
        .map(|(ym, (c, f, o, d))| {
            json!({
                "month": ym,
                "calls": c,
                "fresh": f,
                "output": o,
                "days": d,
            })
        })
        .collect();

    let conv_index = raw_data.get("convIndex").and_then(|v| v.as_array());
    let earliest_conv = conv_index.and_then(|arr| {
        arr.iter().min_by(|a, b| {
            let da = v_str(Some(a), "firstDate", "9999-99-99");
            let db = v_str(Some(b), "firstDate", "9999-99-99");
            da.cmp(db).then_with(|| v_i64(Some(b), "fresh").cmp(&v_i64(Some(a), "fresh")))
        })
    });
    let fallback_first = json!({
        "firstDate": v_str(Some(raw_data), "firstDate", ""),
        "calls": 0,
        "fresh": 0,
    });
    let first_meta = earliest_conv.unwrap_or(&fallback_first);
    let first_battle = sanitize_conv_entry(
        -1,
        first_meta.get("title").and_then(|v| v.as_str()).unwrap_or(""),
        Some(first_meta),
        share_public,
        "初次并肩战局",
    );

    let mut top_convs: Vec<Value> = raw_data
        .get("topConvs")
        .and_then(|v| v.as_array())
        .cloned()
        .unwrap_or_default();
    top_convs.sort_by(|a, b| v_i64(Some(b), "fresh").cmp(&v_i64(Some(a), "fresh")));
    let top_battles: Vec<Value> = top_convs
        .iter()
        .take(5)
        .enumerate()
        .map(|(i, c)| {
            sanitize_conv_entry(
                i as isize,
                c.get("title").and_then(|v| v.as_str()).unwrap_or(""),
                Some(c),
                share_public,
                "保密高燃战役",
            )
        })
        .collect();

    let peak_convs: Vec<Value> = peak
        .and_then(|p| p.get("topConvs"))
        .and_then(|v| v.as_array())
        .map(|arr| {
            arr.iter()
                .take(3)
                .enumerate()
                .map(|(i, c)| {
                    sanitize_conv_entry(
                        i as isize,
                        c.get("title").and_then(|v| v.as_str()).unwrap_or(""),
                        Some(c),
                        share_public,
                        "巅峰日保密战役",
                    )
                })
                .collect()
        })
        .unwrap_or_default();

    let mut rules_sorted: Vec<Value> = pp
        .and_then(|p| p.get("rules"))
        .and_then(|v| v.as_array())
        .cloned()
        .unwrap_or_default();
    rules_sorted.sort_by(|a, b| v_i64(Some(b), "count").cmp(&v_i64(Some(a), "count")));
    let mut rules_clean = Vec::new();
    for (i, r) in rules_sorted.iter().enumerate() {
        let is_c = r.get("isCustom").and_then(|v| v.as_bool()).unwrap_or(false);
        if is_c && share_public {
            continue;
        }
        let lbl = r.get("label").and_then(|v| v.as_str()).unwrap_or("");
        let masked_lbl = if is_c {
            format!("个人高频暗号 #{}", i + 1)
        } else {
            lbl.to_string()
        };
        rules_clean.push(json!({
            "label": lbl,
            "maskedLabel": masked_lbl,
            "count": v_i64(Some(r), "count"),
            "avgTools": v_f64(Some(r), "avgTools"),
            "avgMin": v_f64(Some(r), "avgMin"),
            "isCustom": is_c,
        }));
        if rules_clean.len() >= 5 {
            break;
        }
    }

    let badges = raw_data
        .get("achievements")
        .and_then(|v| v.as_array())
        .cloned()
        .unwrap_or_default();
    let mut unlocked: Vec<Value> = badges
        .iter()
        .filter(|b| b.get("unlocked").and_then(|v| v.as_bool()).unwrap_or(false))
        .cloned()
        .collect();
    let total_stars: i64 = badges.iter().map(|b| v_i64(Some(b), "level")).sum();
    let max_stars = (badges.len() as i64 * 10).max(1);
    unlocked.sort_by(|a, b| {
        v_i64(Some(b), "level")
            .cmp(&v_i64(Some(a), "level"))
            .then_with(|| {
                v_f64(Some(b), "pct")
                    .partial_cmp(&v_f64(Some(a), "pct"))
                    .unwrap_or(std::cmp::Ordering::Equal)
            })
    });
    let top_badges: Vec<Value> = unlocked
        .iter()
        .take(3)
        .map(|b| {
            json!({
                "id": b.get("id").cloned().unwrap_or(Value::Null),
                "title": b.get("title").cloned().unwrap_or(Value::Null),
                "level": v_i64(Some(b), "level"),
                "tier": b.get("tier").cloned().unwrap_or(Value::Null),
                "cur": b.get("cur").cloned().unwrap_or(Value::Null),
                "unit": b.get("unit").cloned().unwrap_or(Value::Null),
                "desc": b.get("desc").cloned().unwrap_or(Value::Null),
            })
        })
        .collect();

    let top_parent = swarm
        .and_then(|s| s.get("topParents"))
        .and_then(|v| v.as_array())
        .and_then(|a| a.first());
    let mut swarm_obj = Map::new();
    swarm_obj.insert("parents".into(), json!(v_i64(swarm, "parents")));
    swarm_obj.insert("subs".into(), json!(v_i64(swarm, "subs")));
    swarm_obj.insert("maxChildren".into(), json!(v_i64(swarm, "maxChildren")));
    swarm_obj.insert("topTitleMasked".into(), json!("集群总控旗舰战局"));
    if !share_public {
        if let Some(t) = top_parent
            .and_then(|p| p.get("title"))
            .and_then(|v| v.as_str())
            .filter(|s| !s.is_empty())
        {
            swarm_obj.insert("secretTopTitle".into(), json!(t));
        }
    }

    let hm_start = sorted_days.len().saturating_sub(112);
    let heatmap_cells: Vec<Value> = sorted_days[hm_start..]
        .iter()
        .map(|dk| {
            let row = days_map.and_then(|m| m.get(dk));
            json!({
                "d": dk,
                "f": v_i64(row, "fresh"),
                "c": v_i64(row, "calls"),
            })
        })
        .collect();

    let night_pct = round_dp((night_calls as f64 / tot_h as f64) * 100.0, 1);
    let top_dom_key = raw_data
        .get("workDomains")
        .or_else(|| raw_data.get("projectDomains"))
        .and_then(|v| v.as_array())
        .and_then(|a| a.first())
        .and_then(|d| d.get("key"))
        .and_then(|v| v.as_str())
        .unwrap_or("");
    let rec_theme = if matches!(top_dom_key, "media_create" | "frontend_ui") {
        "aurora"
    } else if night_pct >= 30.0 {
        "cyber"
    } else if v_i64(summary, "longestStreak") >= 14 || v_f64(leverage, "totalFlowHours") >= 80.0 {
        "atelier"
    } else {
        "minimal"
    };

    let models_clean: Vec<Value> = raw_data
        .get("models")
        .and_then(|v| v.as_array())
        .map(|arr| {
            arr.iter()
                .take(6)
                .map(|m| {
                    let mod_id = m.get("model").cloned().unwrap_or(Value::Null);
                    let disp = m
                        .get("displayName")
                        .filter(|v| !v.is_null() && v.as_str().is_some_and(|s| !s.is_empty()))
                        .cloned()
                        .unwrap_or_else(|| mod_id.clone());
                    json!({
                        "model": mod_id,
                        "displayName": disp,
                        "calls": v_i64(Some(m), "calls"),
                        "fresh": v_i64(Some(m), "fresh"),
                        "output": v_i64(Some(m), "output"),
                        "sharePct": v_f64(Some(m), "sharePct"),
                        "cacheHitRate": v_f64(Some(m), "cacheHitRate"),
                    })
                })
                .collect()
        })
        .unwrap_or_default();

    let langs_clean: Vec<Value> = raw_data
        .get("languages")
        .and_then(|v| v.as_array())
        .map(|arr| {
            arr.iter()
                .take(13)
                .map(|l| {
                    json!({
                        "name": l.get("name").cloned().unwrap_or(Value::Null),
                        "pct": v_f64(Some(l), "pct"),
                        "count": v_i64(Some(l), "count"),
                        "color": v_str(Some(l), "color", "#38bdf8"),
                    })
                })
                .collect()
        })
        .unwrap_or_default();

    let domains_clean: Vec<Value> = raw_data
        .get("workDomains")
        .or_else(|| raw_data.get("projectDomains"))
        .and_then(|v| v.as_array())
        .map(|arr| {
            arr.iter()
                .take(7)
                .filter(|d| v_f64(Some(d), "pct") > 0.0)
                .map(|d| {
                    let tags: Vec<Value> = d
                        .get("techTags")
                        .and_then(|v| v.as_array())
                        .map(|t| t.iter().take(4).cloned().collect())
                        .unwrap_or_default();
                    json!({
                        "key": d.get("key").cloned().unwrap_or(Value::Null),
                        "label": d.get("label").cloned().unwrap_or(Value::Null),
                        "color": v_str(Some(d), "color", "#3de066"),
                        "convs": v_i64(Some(d), "convs"),
                        "calls": v_i64(Some(d), "calls"),
                        "fresh": v_i64(Some(d), "fresh"),
                        "output": v_i64(Some(d), "output"),
                        "pct": v_f64(Some(d), "pct"),
                        "techTags": tags,
                    })
                })
                .collect()
        })
        .unwrap_or_default();

    let radar_clean: Vec<Value> = raw_data
        .get("radarStats")
        .and_then(|v| v.as_array())
        .map(|arr| {
            arr.iter()
                .take(6)
                .map(|r| {
                    json!({
                        "key": r.get("key").cloned().unwrap_or(Value::Null),
                        "label": r.get("label").cloned().unwrap_or(Value::Null),
                        "score": v_i64(Some(r), "score"),
                        "detail": r.get("detail").and_then(|v| v.as_str()).unwrap_or(""),
                        "formula": r.get("formula").and_then(|v| v.as_str()).unwrap_or(""),
                    })
                })
                .collect()
        })
        .unwrap_or_default();

    let saved_usd_val = finops
        .and_then(|f| f.get("totalSavedUsd").or_else(|| f.get("savedUsd")))
        .and_then(|v| v.as_f64().or_else(|| v.as_i64().map(|i| i as f64)))
        .unwrap_or(0.0);
    let actual_usd_val = finops
        .and_then(|f| f.get("totalActualUsd").or_else(|| f.get("actualUsd")))
        .and_then(|v| v.as_f64().or_else(|| v.as_i64().map(|i| i as f64)))
        .unwrap_or(0.0);

    json!({
        "sharePublic": share_public,
        "annualMode": annual_mode,
        "styleHint": {
            "defaultScene": "cinema",
            "defaultTheme": rec_theme,
        },
        "windowDays": v_i64(Some(raw_data), "windowDays"),
        "firstDate": raw_data.get("firstDate").and_then(|v| v.as_str()).unwrap_or(""),
        "lastDate": raw_data.get("lastDate").and_then(|v| v.as_str()).unwrap_or(""),
        "pluginRepo": v_str(Some(raw_data), "pluginRepo", "https://github.com/LEFTX1/antigravity-token-heatmap"),
        "summary": {
            "activeDays": v_i64(summary, "activeDays"),
            "currentStreak": v_i64(summary, "currentStreak"),
            "longestStreak": v_i64(summary, "longestStreak"),
            "totalCalls": v_i64(summary, "totalCalls"),
            "mainConvs": v_i64(summary, "mainConvs"),
            "subConvs": v_i64(summary, "subConvs"),
            "totalOutput": v_i64(summary, "totalOutput"),
            "totalFresh": v_i64(summary, "totalFresh"),
            "totalProcessed": v_i64(summary, "totalProcessed"),
            "cacheHitRate": v_f64(summary, "cacheHitRate"),
            "avgDailyFresh": v_i64(summary, "avgDailyFresh"),
            "avgDailyCalls": v_i64(summary, "avgDailyCalls"),
            "thinkingCalls": v_i64(summary, "thinkingCalls"),
            "thinkingChars": v_i64(summary, "thinkingChars"),
            "threeBodyBooks": v_f64(summary, "threeBodyBooks"),
            "devYears": v_f64(summary, "devYears"),
            "paperHeightMeters": v_f64(summary, "paperHeightMeters"),
            "estCodeLines": v_i64(summary, "estCodeLines"),
            "a4Pages": v_i64(summary, "a4Pages"),
            "uniqueFilesCount": v_i64(summary, "uniqueFilesCount"),
            "newFileWrites": v_i64(summary, "newFileWrites"),
            "domainCount": v_i64(summary, "domainCount"),
            "distinctLangs": v_i64(summary, "distinctLangs"),
        },
        "tools": {
            "total": v_i64(tools, "total"),
            "writes": v_i64(tools, "writes"),
            "reads": v_i64(tools, "reads"),
            "commands": v_i64(tools, "commands"),
            "webSearches": v_i64(tools, "webSearches"),
        },
        "finops": {
            "savedUsd": round_dp(saved_usd_val, 1),
            "savedPct": round_dp(v_f64(finops, "savedPct"), 1),
            "actualUsd": round_dp(actual_usd_val, 1),
        },
        "chronotype": {
            "icon": v_str(chrono, "icon", "owl"),
            "title": v_str(chrono, "title", "AI 极客"),
            "desc": chrono.and_then(|c| c.get("desc")).and_then(|v| v.as_str()).unwrap_or(""),
            "peakHr": v_i64(chrono, "peakHr"),
            "hourlyCalls": hourly,
            "hourlyFresh": hourly_fresh,
            "nightPct": night_pct,
            "nightCalls": night_calls,
            "nightFresh": night_fresh,
        },
        "leverage": {
            "userPrompts": v_i64(leverage, "userPrompts"),
            "outChars": v_i64(leverage, "outChars"),
            "charRatio": v_f64(leverage, "charRatio"),
            "toolsPerPrompt": v_f64(leverage, "toolsPerPrompt"),
            "editHitRate": leverage.and_then(|l| l.get("editHitRate")).and_then(|v| v.as_f64().or_else(|| v.as_i64().map(|i| i as f64))).unwrap_or(100.0),
            "longestFlowHours": v_f64(leverage, "longestFlowHours"),
            "totalFlowHours": v_f64(leverage, "totalFlowHours"),
        },
        "autonomy": {
            "maxMin": v_f64(autonomy, "maxMin"),
            "longRunsCount": v_i64(autonomy, "longRunsCount"),
            "p90Min": v_f64(autonomy, "p90Min"),
            "maxParallelTools": autonomy.and_then(|a| a.get("maxParallelTools")).and_then(|v| v.as_i64()).unwrap_or(1),
        },
        "contextHealth": {
            "maxCtx": v_i64(ch, "maxCtx"),
            "totalCheckpoints": v_i64(ch, "totalCheckpoints"),
        },
        "peakDay": {
            "date": peak.and_then(|p| p.get("date")).and_then(|v| v.as_str()).unwrap_or(""),
            "fresh": v_i64(peak, "fresh"),
            "output": v_i64(peak, "output"),
            "calls": v_i64(peak, "calls"),
            "convs": v_i64(peak, "convs"),
            "topConvs": peak_convs,
        },
        "models": models_clean,
        "languages": langs_clean,
        "workDomains": domains_clean,
        "radarStats": radar_clean,
        "achievements": {
            "unlockedCount": unlocked.len(),
            "totalCount": badges.len(),
            "totalStars": total_stars,
            "maxStars": max_stars,
            "topBadges": top_badges,
        },
        "prompts": {
            "totalPrompts": v_i64(pp, "totalPrompts"),
            "rules": rules_clean,
        },
        "aiStyle": {
            "totalReplies": v_i64(ai, "totalReplies"),
            "avgChars": v_i64(ai, "avgChars"),
            "boldPct": v_f64(ai, "boldPct"),
            "tablePct": v_f64(ai, "tablePct"),
            "codePct": v_f64(ai, "codePct"),
            "apologyPct": v_f64(ai, "apologyPct"),
        },
        "monthly": monthly_list,
        "heatmapCells": heatmap_cells,
        "firstBattle": first_battle,
        "topBattles": top_battles,
        "swarm": Value::Object(swarm_obj),
        "persona": compute_persona(raw_data),
    })
}

pub fn build_flipbook_html(raw_data: &Value, share_public: bool, annual_mode: bool) -> String {
    let payload = sanitize_report_payload(raw_data, share_public, annual_mode);
    let safe_json = serde_json::to_string(&payload)
        .unwrap_or_else(|_| "{}".to_string())
        .replace("</", "<\\/");
    let title_txt = if annual_mode {
        "2026 AI 协同年度报告 · 2D 动效互动剧场"
    } else {
        "Antigravity AI 编程互动回忆书"
    };
    let eye_ctrl = if share_public {
        r#"<span class="hud-btn safe-lock" title="所有文件、目录与对话原名均已从源代码中物理抹除，可安心转发">🔒 物理脱敏安全分享版</span>"#
    } else {
        r#"<button type="button" class="hud-btn" id="btn-eye" title="切换显隐真实对话与词条（默认隐私脱敏）">🙈 脱敏隐私态</button>"#
    };
    let js = format!("{FLIPBOOK_PREFIX_JS}{safe_json}{FLIPBOOK_SUFFIX_JS}");
    let favicon = r#"data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%20128%20128%22%20width%3D%22128%22%20height%3D%22128%22%3E%3Crect%20x%3D%2212%22%20y%3D%2212%22%20width%3D%22104%22%20height%3D%22104%22%20rx%3D%2224%22%20fill%3D%22%230D1117%22%2F%3E%3Crect%20x%3D%2216%22%20y%3D%2216%22%20width%3D%2296%22%20height%3D%2296%22%20rx%3D%2220%22%20fill%3D%22none%22%20stroke%3D%22%2330363D%22%20stroke-width%3D%222%22%2F%3E%3Crect%20x%3D%2228%22%20y%3D%2232%22%20width%3D%2214%22%20height%3D%2214%22%20rx%3D%223%22%20fill%3D%22%23161B22%22%2F%3E%3Crect%20x%3D%2247%22%20y%3D%2232%22%20width%3D%2214%22%20height%3D%2214%22%20rx%3D%223%22%20fill%3D%22%230E4429%22%2F%3E%3Crect%20x%3D%2266%22%20y%3D%2232%22%20width%3D%2214%22%20height%3D%2214%22%20rx%3D%223%22%20fill%3D%22%23006D32%22%2F%3E%3Crect%20x%3D%2285%22%20y%3D%2232%22%20width%3D%2214%22%20height%3D%2214%22%20rx%3D%223%22%20fill%3D%22%2326A641%22%2F%3E%3Crect%20x%3D%2228%22%20y%3D%2251%22%20width%3D%2214%22%20height%3D%2214%22%20rx%3D%223%22%20fill%3D%22%23006D32%22%2F%3E%3Crect%20x%3D%2247%22%20y%3D%2251%22%20width%3D%2214%22%20height%3D%2214%22%20rx%3D%223%22%20fill%3D%22%2326A641%22%2F%3E%3Crect%20x%3D%2266%22%20y%3D%2251%22%20width%3D%2214%22%20height%3D%2214%22%20rx%3D%223%22%20fill%3D%22%2339D353%22%2F%3E%3Crect%20x%3D%2285%22%20y%3D%2251%22%20width%3D%2214%22%20height%3D%2214%22%20rx%3D%223%22%20fill%3D%22%230E4429%22%2F%3E%3Crect%20x%3D%2228%22%20y%3D%2270%22%20width%3D%2214%22%20height%3D%2214%22%20rx%3D%223%22%20fill%3D%22%2339D353%22%2F%3E%3Crect%20x%3D%2247%22%20y%3D%2270%22%20width%3D%2214%22%20height%3D%2214%22%20rx%3D%223%22%20fill%3D%22%2339D353%22%2F%3E%3Crect%20x%3D%2266%22%20y%3D%2270%22%20width%3D%2214%22%20height%3D%2214%22%20rx%3D%223%22%20fill%3D%22%2326A641%22%2F%3E%3Crect%20x%3D%2285%22%20y%3D%2270%22%20width%3D%2214%22%20height%3D%2214%22%20rx%3D%223%22%20fill%3D%22%2339D353%22%2F%3E%3Crect%20x%3D%2228%22%20y%3D%2289%22%20width%3D%2271%22%20height%3D%228%22%20rx%3D%224%22%20fill%3D%22%2321262D%22%2F%3E%3Crect%20x%3D%2228%22%20y%3D%2289%22%20width%3D%2252%22%20height%3D%228%22%20rx%3D%224%22%20fill%3D%22%2339D353%22%2F%3E%3C%2Fsvg%3E"#;

    format!(
        r#"<!doctype html><html lang="zh-CN" data-theme="cyber"><head><meta charset="utf-8" /><meta name="viewport" content="width=device-width,initial-scale=1" /><title>{title_txt}</title><link rel="icon" type="image/svg+xml" href="{favicon}" /><style>{FLIPBOOK_CSS}</style></head><body><canvas id="bg-canvas"></canvas><canvas id="fx-canvas"></canvas><div class="ambient-glow" id="ambient-glow"></div><header class="hud-top" id="hud-top"><div class="hud-brand"><span class="hud-dot"></span><span>ANTIGRAVITY CHRONICLE</span></div><div class="chapter-spine" id="chapter-spine" aria-label="章节书签"></div><div class="hud-controls"><div class="seg-bar" id="scene-switcher" aria-label="空间形态"></div><div class="seg-bar" id="theme-switcher" aria-label="审美风格宇宙"></div><div class="hud-actions"><button type="button" class="hud-btn" id="btn-tour" title="自动分幕演出播放">▶ 自动漫游</button><button type="button" class="hud-btn" id="btn-annual" title="可选切换年度报告标题">📅 年报</button><button type="button" class="hud-btn" id="btn-sound" title="开关拟真交互音效">🔊 音效开</button>{eye_ctrl}</div></div></header><main class="stage-wrap" id="stage-wrap"><section class="cinema-stage" id="cinema-stage"><canvas id="stage2d"></canvas><div class="stage2d-art" id="stage2d-art"></div><div class="cin-overlay"><aside class="cin-rail" id="cin-rail"></aside></div><div class="cin-orbit-hint">左右滑动或按键翻页 · 微移 3D 倾斜 · 点击模块内部数据交互</div></section><div class="spatial-viewport" id="spatial-viewport" style="display:none"></div><div class="book-shell entered" id="book-shell" style="display:none"><div class="book-glare" id="book-glare"></div><div class="underlay-shade" id="underlay-shade"></div><div id="book-spread"><section class="page-half left" id="page-left"></section><section class="page-half right" id="page-right"></section></div><div class="book-spine"></div><div class="turn-leaf" id="turn-leaf" style="display:none"><div class="turn-face front" id="turn-front"></div><div class="turn-face back" id="turn-back"></div><div class="turn-shade" id="turn-shade"></div><div class="turn-glint" id="turn-glint"></div></div></div></main><footer class="nav-bottom"><button type="button" class="nav-btn" id="btn-prev" aria-label="上一幕">‹</button><div class="nav-meta" id="nav-meta">1 / 10</div><button type="button" class="nav-btn" id="btn-next" aria-label="下一幕">›</button></footer><div class="toast" id="toast"></div><script>{js}</script></body></html>"#
    )
}

fn open_file_in_browser(url_str: &str) -> bool {
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x0800_0000;
        Command::new("cmd")
            .args(["/c", "start", "", url_str])
            .creation_flags(CREATE_NO_WINDOW)
            .spawn()
            .is_ok()
    }
    #[cfg(target_os = "macos")]
    {
        Command::new("open").arg(url_str).spawn().is_ok()
    }
    #[cfg(all(not(windows), not(target_os = "macos")))]
    {
        Command::new("xdg-open").arg(url_str).spawn().is_ok()
    }
}

pub fn save_and_open_flipbook(
    raw_data: &Value,
    data_dir: Option<&Path>,
    share_public: bool,
    annual_mode: bool,
    open_browser: bool,
    out_dir: Option<&Path>,
) -> Value {
    let html = build_flipbook_html(raw_data, share_public, annual_mode);
    let ts = Local::now().format("%Y%m%d-%H%M%S").to_string();
    let dest_dir: PathBuf = if let Some(d) = out_dir {
        d.to_path_buf()
    } else if share_public {
        home_dir().join("Pictures").join("Antigravity-Heatmaps")
    } else {
        get_data_dir(data_dir).join("reports")
    };
    let _ = fs::create_dir_all(&dest_dir);
    let kind_tag = if share_public { "share-safe" } else { "chronicle" };
    let fname = format!("antigravity-{kind_tag}-{ts}.html");
    let out_path = dest_dir.join(fname);
    let _ = fs::write(&out_path, html.as_bytes());

    let abs_path = fs::canonicalize(&out_path).unwrap_or_else(|_| out_path.clone());
    let file_url = url::Url::from_file_path(&abs_path)
        .map(|u| u.to_string())
        .unwrap_or_else(|_| {
            let norm = out_path.to_string_lossy().replace('\\', "/");
            if norm.starts_with('/') {
                format!("file://{norm}")
            } else {
                format!("file:///{norm}")
            }
        });
    let opened = if open_browser {
        open_file_in_browser(&file_url)
    } else {
        false
    };
    json!({
        "filePath": out_path.to_string_lossy(),
        "fileUrl": file_url,
        "bytes": html.len(),
        "sharePublic": share_public,
        "annualMode": annual_mode,
        "openedBrowser": opened,
    })
}
