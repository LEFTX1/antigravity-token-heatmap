use crate::aggregator::fmt_comma;
use crate::metadata::{pct_delta, round_dp};
use chrono::{Duration as ChronoDuration, NaiveDate};
use serde_json::{json, Map, Value};
use std::collections::{BTreeMap, HashMap};

fn v_i64(v: Option<&Value>) -> i64 {
    v.and_then(|x| x.as_i64().or_else(|| x.as_f64().map(|f| f as i64)))
        .unwrap_or(0)
}

fn v_f64(v: Option<&Value>) -> f64 {
    v.and_then(|x| x.as_f64().or_else(|| x.as_i64().map(|i| i as f64)))
        .unwrap_or(0.0)
}

#[allow(clippy::too_many_arguments)]
pub fn build_radar_stats(
    write_cnt: i64,
    read_cnt: i64,
    think_chars: i64,
    think_calls: i64,
    cmd_cnt: i64,
    web_cnt: i64,
    browser_cnt: i64,
    sub_count: i64,
    agent_msgs: i64,
    longest_streak: i64,
    max_conv_calls: i64,
) -> Vec<Value> {
    let norm = |val: f64, bench: f64| -> i64 {
        if val <= 0.0 {
            return 10;
        }
        let ratio = (val / bench.max(1.0)).powf(0.56) * 100.0;
        (ratio.round() as i64).max(10)
    };
    let code_val = write_cnt + read_cnt;
    let think_wan = (think_chars as f64 / 10000.0).round() as i64;
    let scout_val = web_cnt + browser_cnt;
    let swarm_val = sub_count * 12 + agent_msgs;
    let endur_val = longest_streak * 220 + max_conv_calls;

    vec![
        json!({
            "key": "code",
            "label": "代码铸造",
            "score": norm(code_val as f64, 60000.0),
            "raw": code_val,
            "desc": "源码编辑写入与工程阅读检视的综合编码强度",
            "detail": format!("改写 {} + 阅读 {} = {} 次", fmt_comma(write_cnt), fmt_comma(read_cnt), fmt_comma(code_val)),
            "formula": "round((代码读写总数 / 60,000)^0.56 × 100)，满格基准 100 · 无上限",
        }),
        json!({
            "key": "think",
            "label": "深度推演",
            "score": norm(think_wan as f64, 4800.0),
            "raw": think_wan,
            "desc": "驱动 AI 进行长链深度思考与架构推演的总字量",
            "detail": format!("深度思考 {} 万字（共触发 {} 次）", fmt_comma(think_wan), fmt_comma(think_calls)),
            "formula": "round((深度思考万字数 / 4,800)^0.56 × 100)，满格基准 100 · 无上限",
        }),
        json!({
            "key": "cmd",
            "label": "终端执行",
            "score": norm(cmd_cnt as f64, 65000.0),
            "raw": cmd_cnt,
            "desc": "命令行编译、测试、脚本与自动化运维驱动强度",
            "detail": format!("累计执行终端命令 {} 次", fmt_comma(cmd_cnt)),
            "formula": "round((终端命令次数 / 65,000)^0.56 × 100)，满格基准 100 · 无上限",
        }),
        json!({
            "key": "scout",
            "label": "情报侦察",
            "score": norm(scout_val as f64, 10000.0),
            "raw": scout_val,
            "desc": "实时联网检索、资料核验与内置浏览器真机实操",
            "detail": format!("网页检索 {} + 浏览器实操 {} = {} 次", fmt_comma(web_cnt), fmt_comma(browser_cnt), fmt_comma(scout_val)),
            "formula": "round((检索+浏览器操作 / 10,000)^0.56 × 100)，满格基准 100 · 无上限",
        }),
        json!({
            "key": "swarm",
            "label": "集群统帅",
            "score": norm(swarm_val as f64, 4500.0),
            "raw": sub_count,
            "desc": "多代理并发派发与跨代理消息协同指挥能力",
            "detail": format!("子代理 {}×12 + 调度消息 {} = {} 点", sub_count, fmt_comma(agent_msgs), fmt_comma(swarm_val)),
            "formula": "round(((子代理×12 + 调度消息) / 4,500)^0.56 × 100)，满格基准 100 · 无上限",
        }),
        json!({
            "key": "endurance",
            "label": "持久耐力",
            "score": norm(endur_val as f64, 22000.0),
            "raw": longest_streak,
            "desc": "连续作战毅力与单场超长深度交互马拉松实力",
            "detail": format!("最长连击 {}天×220 + 单场最高 {}轮 = {} 点", longest_streak, fmt_comma(max_conv_calls), fmt_comma(endur_val)),
            "formula": "round(((最长连击×220 + 单场最高轮) / 22,000)^0.56 × 100)，满格基准 100 · 无上限",
        }),
    ]
}

/// Build accurate 7-day momentum deltas (including processed, input, writes, scout) + real 7-day sparkline arrays.
pub fn build_momentum_payload(
    anchor_dt: NaiveDate,
    days_out: &Map<String, Value>,
    daily_ops_agg: &ahash::AHashMap<String, [i64; 2]>,
    daily_ext_ops: &ahash::AHashMap<String, [i64; 2]>,
) -> Value {
    let (mut c7_in, mut c7_out, mut c7_fresh, mut c7_proc, mut c7_calls, mut c7_tools, mut c7_think, mut c7_writes, mut c7_scout, mut c7_days) =
        (0i64, 0i64, 0i64, 0i64, 0i64, 0i64, 0i64, 0i64, 0i64, 0i64);
    let (mut p7_in, mut p7_out, mut p7_fresh, mut p7_proc, mut p7_calls, mut p7_tools, mut p7_think, mut p7_writes, mut p7_scout, mut p7_days) =
        (0i64, 0i64, 0i64, 0i64, 0i64, 0i64, 0i64, 0i64, 0i64, 0i64);

    let mut sp_in = [0i64; 7];
    let mut sp_out = [0i64; 7];
    let mut sp_fresh = [0i64; 7];
    let mut sp_proc = [0i64; 7];
    let mut sp_calls = [0i64; 7];
    let mut sp_tools = [0i64; 7];
    let mut sp_think = [0i64; 7];
    let mut sp_writes = [0i64; 7];
    let mut sp_scout = [0i64; 7];
    let mut sp_labels: Vec<String> = Vec::with_capacity(7);

    for i in 0..7i64 {
        let day_offset = 6 - i;
        let d_cur = anchor_dt - ChronoDuration::days(day_offset);
        let dk_c = d_cur.format("%Y-%m-%d").to_string();
        sp_labels.push(d_cur.format("%m-%d").to_string());
        if let Some(row) = days_out.get(&dk_c) {
            c7_days += 1;
            let ri = v_i64(row.get("input"));
            let ro = v_i64(row.get("output"));
            let rf = v_i64(row.get("fresh"));
            let rt = v_i64(row.get("total"));
            let rc = v_i64(row.get("calls"));
            c7_in += ri;
            c7_out += ro;
            c7_fresh += rf;
            c7_proc += rt;
            c7_calls += rc;
            sp_in[i as usize] = ri;
            sp_out[i as usize] = ro;
            sp_fresh[i as usize] = rf;
            sp_proc[i as usize] = rt;
            sp_calls[i as usize] = rc;
        }
        if let Some(op) = daily_ops_agg.get(&dk_c) {
            c7_tools += op[0];
            c7_think += op[1];
            sp_tools[i as usize] = op[0];
            sp_think[i as usize] = op[1];
        }
        if let Some(eo) = daily_ext_ops.get(&dk_c) {
            c7_writes += eo[0];
            c7_scout += eo[1];
            sp_writes[i as usize] = eo[0];
            sp_scout[i as usize] = eo[1];
        }

        let dk_p = (anchor_dt - ChronoDuration::days(7 + i))
            .format("%Y-%m-%d")
            .to_string();
        if let Some(row) = days_out.get(&dk_p) {
            p7_days += 1;
            p7_in += v_i64(row.get("input"));
            p7_out += v_i64(row.get("output"));
            p7_fresh += v_i64(row.get("fresh"));
            p7_proc += v_i64(row.get("total"));
            p7_calls += v_i64(row.get("calls"));
        }
        if let Some(op) = daily_ops_agg.get(&dk_p) {
            p7_tools += op[0];
            p7_think += op[1];
        }
        if let Some(eo) = daily_ext_ops.get(&dk_p) {
            p7_writes += eo[0];
            p7_scout += eo[1];
        }
    }

    json!({
        "cur7Input": c7_in, "prev7Input": p7_in, "inputDeltaPct": pct_delta(c7_in, p7_in),
        "cur7Fresh": c7_fresh, "prev7Fresh": p7_fresh, "freshDeltaPct": pct_delta(c7_fresh, p7_fresh),
        "cur7Processed": c7_proc, "prev7Processed": p7_proc, "processedDeltaPct": pct_delta(c7_proc, p7_proc),
        "cur7Output": c7_out, "prev7Output": p7_out, "outputDeltaPct": pct_delta(c7_out, p7_out),
        "cur7Calls": c7_calls, "prev7Calls": p7_calls, "callsDeltaPct": pct_delta(c7_calls, p7_calls),
        "cur7Tools": c7_tools, "prev7Tools": p7_tools, "toolsDeltaPct": pct_delta(c7_tools, p7_tools),
        "cur7Thinking": c7_think, "prev7Thinking": p7_think, "thinkingDeltaPct": pct_delta(c7_think, p7_think),
        "cur7Writes": c7_writes, "prev7Writes": p7_writes, "writesDeltaPct": pct_delta(c7_writes, p7_writes),
        "cur7Scout": c7_scout, "prev7Scout": p7_scout, "scoutDeltaPct": pct_delta(c7_scout, p7_scout),
        "cur7ActiveDays": c7_days, "prev7ActiveDays": p7_days,
        "sparklines": {
            "labels": sp_labels,
            "input": sp_in,
            "output": sp_out,
            "fresh": sp_fresh,
            "processed": sp_proc,
            "thinking": sp_think,
            "writes": sp_writes,
            "tools": sp_tools,
            "scout": sp_scout,
            "calls": sp_calls,
        }
    })
}

/// Natural calendar month rollup & MoM comparison (#87).
pub fn build_monthly_comparison(days_out: &Map<String, Value>) -> Value {
    let mut by_month: BTreeMap<String, (i64, i64, i64, i64, i64, i64)> = BTreeMap::new();
    for (dk, row) in days_out {
        if dk.len() < 7 {
            continue;
        }
        let mk = dk[..7].to_string();
        let e = by_month.entry(mk).or_insert((0, 0, 0, 0, 0, 0));
        e.0 += 1; // active days
        e.1 += v_i64(row.get("input"));
        e.2 += v_i64(row.get("output"));
        e.3 += v_i64(row.get("fresh"));
        e.4 += v_i64(row.get("total"));
        e.5 += v_i64(row.get("calls"));
    }
    let months: Vec<Value> = by_month
        .iter()
        .map(|(mk, &(days, inp, out, fresh, total, calls))| {
            let ca = (total - fresh).max(0);
            let hit = if inp + ca > 0 {
                round_dp((ca as f64 / (inp + ca) as f64) * 100.0, 1)
            } else {
                0.0
            };
            json!({
                "month": mk,
                "activeDays": days,
                "input": inp,
                "output": out,
                "fresh": fresh,
                "total": total,
                "calls": calls,
                "cacheHitRate": hit,
            })
        })
        .collect();
    let cur = months.last().cloned();
    let prev = if months.len() >= 2 {
        months.get(months.len() - 2).cloned()
    } else {
        None
    };
    let (fresh_mom, out_mom, calls_mom) = match (&cur, &prev) {
        (Some(c), Some(p)) => (
            pct_delta(v_i64(c.get("fresh")), v_i64(p.get("fresh"))),
            pct_delta(v_i64(c.get("output")), v_i64(p.get("output"))),
            pct_delta(v_i64(c.get("calls")), v_i64(p.get("calls"))),
        ),
        _ => (None, None, None),
    };
    json!({
        "months": months,
        "current": cur,
        "previous": prev,
        "freshDeltaPct": fresh_mom,
        "outputDeltaPct": out_mom,
        "callsDeltaPct": calls_mom,
    })
}

/// Actionable local Token & engineering efficiency audit (#91).
#[allow(clippy::too_many_arguments)]
pub fn build_efficiency_audit(
    cache_hit_rate: f64,
    max_ctx: i64,
    heavy_500k_convs: i64,
    total_checkpoints: i64,
    edit_hit_rate: f64,
    tool_clean_rate: f64,
    err_sum_raw: i64,
    api_net_errs: i64,
    longest_auto_min: f64,
    top_heavy_title: &str,
) -> Value {
    let mut tips: Vec<Value> = Vec::new();
    let mut score: f64 = 100.0;

    if cache_hit_rate >= 88.0 {
        tips.push(json!({
            "tone": "good",
            "title": "Prompt 缓存复用极佳",
            "detail": format!("当前缓存命中率 {cache_hit_rate}%，上下文复用效率处于优秀区间，持续沿用当前对话节奏即可。"),
        }));
    } else if cache_hit_rate >= 70.0 {
        score -= 6.0;
        tips.push(json!({
            "tone": "info",
            "title": "缓存命中率仍有提升空间",
            "detail": format!("当前缓存命中率 {cache_hit_rate}%；减少同一对话内频繁切换大文件或跨任务混聊，可进一步省费。"),
        }));
    } else {
        score -= 16.0;
        tips.push(json!({
            "tone": "warn",
            "title": "缓存命中偏低，注意冷启动开销",
            "detail": format!("当前命中率仅 {cache_hit_rate}%，建议将同一主题的连续修改保持在同一场对话中，避免反复重喂上下文。"),
        }));
    }

    if heavy_500k_convs > 0 {
        score -= (heavy_500k_convs.min(6) as f64) * 2.0;
        let hint_name = if top_heavy_title.is_empty() {
            "超长战局".to_string()
        } else {
            format!("「{}」", top_heavy_title.chars().take(18).collect::<String>())
        };
        tips.push(json!({
            "tone": "warn",
            "title": format!("检测到 {heavy_500k_convs} 场 500K+ 重型窗口"),
            "detail": format!("峰值上下文达 {}K（如 {hint_name}），已完成 {total_checkpoints} 次自动压缩；阶段性收尾后使用 /compact 或另开新窗可显著提速。", (max_ctx / 1000).max(1)),
        }));
    } else {
        tips.push(json!({
            "tone": "good",
            "title": "上下文水位健康轻盈",
            "detail": format!("单场峰值 {}K，未触发 500K+ 重窗压力，响应与成本控制稳健。", (max_ctx / 1000).max(1)),
        }));
    }

    if edit_hit_rate >= 92.0 {
        tips.push(json!({
            "tone": "good",
            "title": "代码精准编辑命中稳定",
            "detail": format!("局部编辑一次定位成功率 {edit_hit_rate}%，减少重复改写浪费的 Token 极少。"),
        }));
    } else {
        score -= 8.0;
        tips.push(json!({
            "tone": "info",
            "title": "部分局部替换出现重定位",
            "detail": format!("当前编辑命中率 {edit_hit_rate}%；大改动前先读取完整行段再替换，可减少无效往返。"),
        }));
    }

    let local_errs = (err_sum_raw - api_net_errs).max(0);
    if tool_clean_rate < 90.0 && local_errs > 20 {
        score -= 8.0;
        tips.push(json!({
            "tone": "info",
            "title": "终端/工具报错重试偏多",
            "detail": format!("工具无报错率 {tool_clean_rate}%（本地异常 {local_errs} 次）；可将常用命令规则沉淀进项目规则以降低试错轮次。"),
        }));
    }

    if longest_auto_min >= 60.0 {
        tips.push(json!({
            "tone": "info",
            "title": format!("具备超长自主跑批习惯（峰值 {:.0} 分钟）", longest_auto_min),
            "detail": "后台无人值守长任务已与人工交互心流拆分统计，方便准确评估个人专注时长。",
        }));
    }

    let health_score = score.round().clamp(40.0, 100.0) as i64;
    let grade = if health_score >= 92 {
        "S"
    } else if health_score >= 84 {
        "A"
    } else if health_score >= 72 {
        "B"
    } else {
        "C"
    };

    json!({
        "score": health_score,
        "grade": grade,
        "tips": tips,
    })
}

#[derive(Default)]
pub struct ProjectLedgerAcc {
    pub convs: i64,
    pub calls: i64,
    pub fresh: i64,
    pub input: i64,
    pub cache: i64,
    pub output: i64,
    pub writes: i64,
    pub est_usd: f64,
    pub model_fresh: HashMap<String, i64>,
}

pub fn finalize_project_ledger(acc: HashMap<String, ProjectLedgerAcc>) -> (Vec<Value>, Vec<Value>) {
    let mut rows: Vec<(String, ProjectLedgerAcc)> = acc.into_iter().collect();
    rows.sort_by(|a, b| b.1.fresh.cmp(&a.1.fresh).then_with(|| a.0.cmp(&b.0)));
    let tot_fresh: i64 = rows.iter().map(|r| r.1.fresh).sum::<i64>().max(1);

    let workspaces_out: Vec<Value> = rows
        .iter()
        .take(8)
        .map(|(nm, p)| {
            json!({
                "name": nm,
                "convs": p.convs,
                "calls": p.calls,
                "fresh": p.fresh,
                "output": p.output,
            })
        })
        .collect();

    let projects_out: Vec<Value> = rows
        .iter()
        .take(12)
        .map(|(nm, p)| {
            let prompt_tot = p.input + p.cache;
            let hit = if prompt_tot > 0 {
                round_dp((p.cache as f64 / prompt_tot as f64) * 100.0, 1)
            } else {
                0.0
            };
            let top_model = p
                .model_fresh
                .iter()
                .max_by(|a, b| a.1.cmp(b.1))
                .map(|(k, _)| k.clone())
                .unwrap_or_default();
            json!({
                "name": nm,
                "convs": p.convs,
                "calls": p.calls,
                "fresh": p.fresh,
                "input": p.input,
                "cache": p.cache,
                "output": p.output,
                "writes": p.writes,
                "estUsd": round_dp(p.est_usd, 1),
                "cacheHitRate": hit,
                "topModel": top_model,
                "pct": round_dp((p.fresh as f64 / tot_fresh as f64) * 100.0, 1),
            })
        })
        .collect();
    let _ = v_f64(None);
    (workspaces_out, projects_out)
}
