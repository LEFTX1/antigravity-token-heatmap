use crate::constants::TIER_NAMES;
use crate::metadata::round_dp;
use serde_json::{json, Map, Value};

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

fn tiered_badge(
    bid: &str,
    category: &str,
    cat_name: &str,
    shape: &str,
    kind: &str,
    title: &str,
    desc: &str,
    lore: &str,
    cur: f64,
    tiers: &[f64],
    unit: &str,
    proof: Option<&Value>,
) -> Value {
    let mut level = 0usize;
    for &th in tiers {
        if cur >= th {
            level += 1;
        } else {
            break;
        }
    }
    let target = if level < tiers.len() {
        tiers[level]
    } else {
        *tiers.last().unwrap_or(&0.0)
    };
    let pct = if level >= tiers.len() {
        100
    } else {
        ((cur / target.max(1e-9)) * 100.0).round().clamp(0.0, 99.0) as i64
    };
    let cur_val = if cur.fract() == 0.0 {
        json!(cur as i64)
    } else {
        json!(cur)
    };
    let target_val = if target.fract() == 0.0 {
        json!(target as i64)
    } else {
        json!(target)
    };
    let tiers_json: Vec<Value> = tiers
        .iter()
        .map(|&t| if t.fract() == 0.0 { json!(t as i64) } else { json!(t) })
        .collect();

    let mut obj = Map::new();
    obj.insert("id".into(), json!(bid));
    obj.insert("category".into(), json!(category));
    obj.insert("categoryName".into(), json!(cat_name));
    obj.insert("shape".into(), json!(shape));
    obj.insert("kind".into(), json!(kind));
    obj.insert("title".into(), json!(title));
    obj.insert("desc".into(), json!(desc));
    obj.insert("lore".into(), json!(lore));
    obj.insert("cur".into(), cur_val);
    obj.insert("target".into(), target_val);
    obj.insert("tiers".into(), Value::Array(tiers_json));
    obj.insert("tierNames".into(), json!(&TIER_NAMES[1..]));
    obj.insert("unit".into(), json!(unit));
    obj.insert("level".into(), json!(level));
    obj.insert("maxLevel".into(), json!(tiers.len()));
    obj.insert("tier".into(), json!(TIER_NAMES[level]));
    obj.insert("unlocked".into(), json!(level >= 1));
    obj.insert("pct".into(), json!(pct));
    if let Some(p) = proof {
        if !p.is_null() {
            obj.insert("proof".into(), p.clone());
        }
    }
    Value::Object(obj)
}

pub fn build_achievements(
    summary: &Value,
    peak_day: Option<&Value>,
    tools_summary: &Value,
    hourly_calls: &[i64],
    extra: &Value,
) -> Vec<Value> {
    let late_calls: i64 = hourly_calls.iter().take(6).sum();
    let morning_calls: i64 = hourly_calls.iter().skip(6).take(6).sum();
    let afternoon_calls: i64 = hourly_calls.iter().skip(12).take(7).sum();
    let evening_calls: i64 = hourly_calls.iter().skip(19).take(5).sum();
    let peak_fresh_m = round_dp(v_f64(peak_day, "fresh") / 1_000_000.0, 1);
    let proofs = extra.get("proofs").and_then(|v| v.as_object());

    let s = Some(summary);
    let t = Some(tools_summary);
    let e = Some(extra);

    let specs: Vec<(&str, &str, &str, &str, &str, &str, &str, &str, f64, Vec<f64>, &str)> = vec![
        // 1. Creative Engineering (shield)
        ("out_total", "output", "创作工程", "shield", "grind", "著作等身", "累计生成输出 Output Tokens (M)",
         "字字珠玑汇成星海，你的仓库里已藏着好几套《三体》",
         round_dp(v_f64(s, "totalOutput") / 1_000_000.0, 1), vec![1., 4., 10., 22., 42., 75., 130., 220., 360., 600.], "M"),
        ("eng_prompts", "output", "创作工程", "shield", "grind", "灵魂发问者", "亲手发起的需求与指令总数",
         "好问题自带一半答案，每一次回车都在撬动工程齿轮",
         v_f64(e, "userPrompts"), vec![30., 120., 350., 800., 1600., 3000., 5500., 9500., 16000., 26000.], "次"),
        ("eng_prompt_chars", "output", "创作工程", "shield", "grind", "需求雕刻师", "亲手敲下的需求总字数 (k字)",
         "把模糊灵感凿成清晰 Spec，机械键盘已被敲出包浆",
         v_f64(e, "userCharsK"), vec![5., 20., 55., 120., 240., 450., 800., 1400., 2400., 4000.], "k字"),
        ("eng_unique_files", "output", "创作工程", "shield", "grind", "工程拓荒者", "实战读写触达的独立工程文件数",
         "穿行于万千源码目录之间，没有哪块暗角逃得过视野",
         v_f64(e, "uniqueFiles"), vec![25., 90., 240., 600., 1300., 2600., 5000., 9000., 15000., 24000.], "个"),
        ("eng_main_convs", "output", "创作工程", "shield", "grind", "百战指挥官", "发起并推进的独立主任务总数",
         "每场对话都是一次战役，从零立项直到上线验收",
         v_i64(s, "mainConvs") as f64, vec![5., 18., 45., 95., 180., 320., 550., 900., 1450., 2200.], "场"),
        ("eng_epic_convs", "output", "创作工程", "shield", "grind", "长征史诗匠", "深度打磨 ≥ 300 轮大工程数",
         "不屑于三言两语的快餐，真功夫都在三百回合后精雕",
         v_f64(e, "epicConvs"), vec![1., 3., 7., 14., 24., 38., 58., 85., 125., 180.], "场"),
        ("eng_mega_convs", "output", "创作工程", "shield", "peak", "千轮巨舰长", "单场打磨 ≥ 1,000 轮超级工程数",
         "一场对话跑完别人一季的工作量，工程级航空母舰",
         v_f64(e, "megaConvs"), vec![1., 2., 4., 7., 11., 17., 25., 36., 52., 75.], "场"),
        ("eng_new_files", "output", "创作工程", "shield", "grind", "创世代码手", "从零新建落盘的源码与文档次数",
         "无中生有是造物主的特权，新文件落下便是新世界",
         v_f64(e, "newFileWrites"), vec![25., 100., 300., 750., 1600., 3200., 6000., 10500., 18000., 30000.], "次"),
        ("eng_conv_files", "output", "创作工程", "shield", "peak", "大仓手术刀", "单场工程触达独立文件数峰值",
         "牵一发而动全身的大型重构，在数百文件间游刃穿针",
         v_f64(e, "maxConvFiles"), vec![20., 55., 120., 220., 360., 540., 760., 1050., 1450., 2000.], "个"),

        // 2. Compute Throughput (hex)
        ("tp_fresh_total", "throughput", "算力实战", "hex", "grind", "聚变反应堆", "累计全新净消耗算力 (M)",
         "硅基核聚变持续点火，把海量 Token 炼成真实生产力",
         round_dp(v_f64(s, "totalFresh") / 1_000_000.0, 1), vec![10., 35., 90., 200., 420., 800., 1500., 2700., 4800., 8000.], "M"),
        ("tp_calls", "throughput", "算力实战", "hex", "grind", "对话万象塔", "累计模型总交互轮数 (k)",
         "数万次思维往复共振，人与模型默契成同一套外脑",
         round_dp(v_f64(s, "totalCalls") / 1000.0, 1), vec![1., 3.5, 9., 20., 40., 75., 130., 220., 360., 580.], "k"),
        ("tp_active_weeks", "throughput", "算力实战", "hex", "grind", "周更永动机", "历史活跃跨越独立自然周数",
         "周复一周从不掉链子，技术复利在时间轴上悄悄爆发",
         v_f64(e, "activeWeeks"), vec![1., 2., 4., 7., 11., 16., 24., 34., 48., 65.], "周"),
        ("tp_active_months", "throughput", "算力实战", "hex", "grind", "岁月初长青", "历史活跃跨越独立自然月数",
         "风口来来去去，唯有月月坚守工作台的极客笑到最后",
         v_f64(e, "activeMonths"), vec![1., 2., 3., 5., 7., 10., 14., 18., 24., 32.], "月"),
        ("tp_peak_week", "throughput", "算力实战", "hex", "peak", "单周涡轮王", "单自然周最高净消耗纪录 (M)",
         "那一周仿佛开启了超频模式，效率曲线直接拉成直角",
         v_f64(e, "maxWeekFreshM"), vec![8., 25., 55., 100., 165., 250., 360., 500., 700., 950.], "M"),
        ("tp_focus_days", "throughput", "算力实战", "hex", "grind", "高燃攻坚日", "单日深度交互 ≥ 500 轮天数",
         "五百回合只是热身，键盘发烫的硬核战斗日",
         v_f64(e, "daysOver500Calls"), vec![1., 3., 7., 14., 24., 38., 58., 85., 125., 180.], "天"),
        ("tp_cache_saved", "throughput", "算力实战", "hex", "grind", "缓存炼金师", "Prompt 前缀缓存累计免重算 (B)",
         "上下文复用的极致艺术，几十亿 Token 在缓存瞬间重生",
         round_dp(v_f64(s, "totalCache") / 1_000_000_000.0, 2), vec![0.1, 0.4, 1.0, 2.5, 5.5, 11., 20., 35., 60., 100.], "B"),
        ("tp_big_input", "throughput", "算力实战", "hex", "peak", "万卷破壁眼", "单次吞入超长新上下文峰值 (k)",
         "一口气喂进整本代码圣经，依然对答如流毫厘不差",
         v_f64(e, "maxSingleInK"), vec![32., 80., 150., 250., 380., 500., 650., 820., 1000., 1250.], "k"),
        ("tp_checkpoints", "throughput", "算力实战", "hex", "grind", "记忆折叠者", "上下文自动压缩归档通关次数",
         "把撑爆的记忆折进时空胶囊，跨越百轮不迷失主线",
         v_f64(e, "checkpoints"), vec![10., 28., 60., 110., 180., 280., 420., 620., 900., 1300.], "次"),

        // 3. Rhythm & Flow (laurel)
        ("str_longest", "rhythm", "毅力心流", "laurel", "peak", "铁军连击刃", "历史最长连续活跃天数",
         "绿格子从不断档，日复一日的专注铸成最强护城河",
         v_i64(s, "longestStreak") as f64, vec![3., 7., 14., 21., 35., 55., 85., 125., 180., 260.], "天"),
        ("flow_total", "rhythm", "毅力心流", "laurel", "grind", "心流修行者", "累计连续编码心流总时长 (h)",
         "沉浸在代码与思维的静水深流里，时间只是背景音",
         v_f64(e, "totalFlowHours"), vec![8., 25., 65., 140., 280., 520., 900., 1500., 2400., 3600.], "h"),
        ("flow_longest", "rhythm", "毅力心流", "laurel", "peak", "不眠马拉松", "单次最长不间断心流时长 (h)",
         "从星辰未起写到日落西山，二十余小时连轴心流封神",
         v_f64(e, "longestFlowHours"), vec![1.5, 3., 5., 8., 11., 15., 19., 24., 30., 38.], "h"),
        ("act_days", "rhythm", "毅力心流", "laurel", "grind", "日积月累碑", "历史累计活跃总天数",
         "每一次打卡都算数，把日常敲击叠成自己的编年史",
         v_i64(s, "activeDays") as f64, vec![3., 10., 22., 42., 75., 120., 180., 260., 365., 520.], "天"),
        ("hr_midnight", "rhythm", "毅力心流", "laurel", "grind", "午夜炼丹师", "00:00–05:59 深夜修仙专注交互",
         "世界已经熟睡，只有屏幕微光和月亮陪你炼出终版代码",
         late_calls as f64, vec![200., 800., 2200., 5500., 12000., 24000., 45000., 80000., 135000., 220000.], "次"),
        ("hr_morning", "rhythm", "毅力心流", "laurel", "grind", "晨曦早起鸟", "06:00–11:59 晨间专注交互",
         "第一缕阳光照亮控制台，神清气爽抢占全天最高效时段",
         morning_calls as f64, vec![250., 900., 2500., 6000., 13000., 26000., 50000., 90000., 150000., 240000.], "次"),
        ("hr_afternoon", "rhythm", "毅力心流", "laurel", "grind", "白昼全速机", "12:00–18:59 午后持续实战交互",
         "告别午后犯困魔咒，靠代码热浪把进度条推到顶格",
         afternoon_calls as f64, vec![300., 1100., 3000., 7500., 16000., 32000., 60000., 105000., 175000., 280000.], "次"),
        ("hr_evening", "rhythm", "毅力心流", "laurel", "grind", "霓虹夜航船", "19:00–23:59 黄金夜战专注交互",
         "华灯初上才是主战场，在万籁俱寂前把灵感打包落盘",
         evening_calls as f64, vec![300., 1100., 3000., 7500., 16000., 32000., 60000., 105000., 175000., 280000.], "次"),
        ("act_weekend", "rhythm", "毅力心流", "laurel", "grind", "周末极客魂", "周六周日累计高燃交互",
         "别人周末躺平追剧，你却在偷偷点亮新技能树",
         v_f64(e, "weekendCalls"), vec![250., 900., 2500., 6000., 13000., 26000., 50000., 90000., 150000., 240000.], "次"),

        // 4. Tool Mastery (diamond)
        ("tl_total", "tools", "工具掌控", "diamond", "grind", "自动化交响", "全工具自动化调用总数",
         "读、写、跑、搜、测无缝演奏，指尖轻点便是整支乐团",
         v_i64(t, "total") as f64, vec![500., 2000., 6000., 15000., 32000., 65000., 120000., 210000., 350000., 560000.], "次"),
        ("tl_cmd", "tools", "工具掌控", "diamond", "grind", "终端指挥官", "驱动执行终端命令次数",
         "万物皆可 Shell 一行流，黑框闪烁之处即真理所在",
         v_i64(t, "commands") as f64, vec![250., 900., 2600., 6500., 14000., 28000., 52000., 92000., 155000., 250000.], "次"),
        ("tl_write", "tools", "工具掌控", "diamond", "grind", "代码铸剑师", "精准局部代码编辑与微雕改写",
         "不盲目重写整份文件，每次 Diff 都直击要害精准落刀",
         v_f64(e, "editOps"), vec![100., 350., 900., 2200., 4800., 9500., 18000., 32000., 55000., 90000.], "次"),
        ("tl_read", "tools", "工具掌控", "diamond", "grind", "源码透视眼", "工程源码阅读与检视数",
         "先侦察后动手的硬核素养，千行调用链在眼前纤毫毕现",
         v_i64(t, "reads") as f64, vec![200., 750., 2200., 5500., 12000., 25000., 48000., 85000., 145000., 240000.], "次"),
        ("tl_web", "tools", "工具掌控", "diamond", "grind", "全网情报官", "实时网页搜索与抓取数",
         "拒绝幻觉拍脑袋，最新文档、Issue 与一手情报即时入库",
         v_i64(t, "webSearches") as f64, vec![50., 200., 550., 1300., 2800., 5500., 10500., 19000., 33000., 55000.], "次"),
        ("tl_browser", "tools", "工具掌控", "diamond", "grind", "浏览器驯兽师", "驱动内置浏览器真机实操数",
         "点击、滚动、验图一条龙，真正长了眼睛和手脚的测试员",
         v_i64(t, "browserOps") as f64, vec![25., 90., 250., 600., 1300., 2600., 5000., 9000., 16000., 28000.], "次"),
        ("tl_mcp", "tools", "工具掌控", "diamond", "grind", "插件造物主", "调用 MCP 外部插件与资源次数",
         "打通外部服务与本地面板任督二脉，万物皆可 MCP 化",
         v_f64(e, "mcpCalls"), vec![15., 45., 110., 250., 550., 1100., 2200., 4200., 7500., 13000.], "次"),
        ("tl_tasks", "tools", "工具掌控", "diamond", "grind", "异步总控台", "后台任务管控与定时调度次数",
         "后台并行不卡顿，异步任务列队井然有序任你差遣",
         v_f64(e, "taskOps"), vec![40., 150., 420., 1000., 2200., 4500., 8500., 15000., 26000., 45000.], "次"),
        ("tl_conv_peak", "tools", "工具掌控", "diamond", "peak", "单场工具风暴", "单场对话最高工具连发纪录",
         "一场对话呼出数千次工具链暴走，宛如钢铁洪流倾泻",
         v_f64(e, "maxConvTools"), vec![120., 320., 750., 1500., 2800., 4800., 7500., 11000., 16000., 23000.], "次"),

        // 5. Agent Collaboration (octagon)
        ("ai_think_chars", "agents", "智能协同", "octagon", "grind", "深思共振炉", "AI 深度推演思考总万字数",
         "上千万字的幕后推理链条，让每个架构决策都有底气",
         (v_f64(s, "thinkingChars") / 10000.0).round(), vec![30., 100., 260., 600., 1200., 2200., 4000., 7000., 12000., 20000.], "万字"),
        ("ai_think_calls", "agents", "智能协同", "octagon", "grind", "千思百虑镜", "触发大模型深度思考总次数",
         "三思而后行，高阶思考算力只用来攻克最硬的骨头",
         v_i64(s, "thinkingCalls") as f64, vec![250., 900., 2500., 6000., 13000., 25000., 45000., 80000., 135000., 220000.], "次"),
        ("ag_subagents", "agents", "智能协同", "octagon", "grind", "分身统帅令", "派出独立子代理总数",
         "一个人就是一支军队，分身各自领命出征分头突破",
         v_i64(s, "subConvs") as f64, vec![3., 10., 24., 50., 90., 160., 280., 480., 800., 1300.], "个"),
        ("ag_swarm_peak", "agents", "智能协同", "octagon", "peak", "蜂群矩阵王", "单任务最高并行派生子代理数",
         "单场战役同时撒出数十个子代理并行，蜂群火力全开",
         v_f64(e, "maxSwarmChildren"), vec![1., 3., 6., 10., 15., 21., 28., 36., 48., 64.], "个"),
        ("ag_messages", "agents", "智能协同", "octagon", "grind", "星网通信官", "代理调度与跨代理消息协同数",
         "在复杂多代理网络里充当调度神经中枢，消息零丢包",
         v_f64(e, "agentMsgs"), vec![15., 50., 120., 280., 600., 1200., 2400., 4500., 8000., 14000.], "次"),
        ("pl_plans", "agents", "智能协同", "octagon", "grind", "星图规划师", "规划模式与步骤清单拆解次数",
         "谋定而后动，先把整幅工程蓝图画在沙盘上再落子",
         v_f64(e, "planOps"), vec![25., 90., 240., 600., 1300., 2600., 5000., 9000., 15000., 25000.], "次"),
        ("mm_media", "agents", "智能协同", "octagon", "grind", "全能跨模态", "识图审阅与多模态素材交互数",
         "截图、视频、界面原型一并喂给 AI 审阅，所见即所得",
         v_f64(e, "mediaEvents"), vec![50., 180., 500., 1200., 2600., 5200., 10000., 18000., 32000., 55000.], "次"),
        ("mm_imggen", "agents", "智能协同", "octagon", "grind", "画境造物主", "驱动 AI 图像生成创作张数",
         "既能写代码也能挥毫作画，创意资产直接长在工程里",
         v_f64(e, "imgGenCnt"), vec![5., 18., 45., 100., 200., 380., 680., 1150., 1900., 3000.], "张"),
        ("ag_workflows", "agents", "智能协同", "octagon", "grind", "编排炼金师", "自动化工作流与定时巡检次数",
         "把重复流水线炼成自动化咒语，连睡梦中都在巡检",
         v_f64(e, "workflowOps"), vec![10., 35., 90., 200., 420., 850., 1600., 2900., 5000., 8500.], "次"),

        // 6. Legendary Milestones (crest)
        ("pk_day_fresh", "milestones", "巅峰传奇", "crest", "peak", "单日超新星", "单日净消耗算力巅峰纪录 (M)",
         "那一日能量条烧穿大气层，载入热力图的耀眼超新星",
         peak_fresh_m, vec![5., 12., 22., 35., 52., 72., 95., 125., 160., 210.], "M"),
        ("pk_day_output", "milestones", "巅峰传奇", "crest", "peak", "日产千万言", "单日生成输出峰值纪录 (M)",
         "一天之内产出数百万 Token 的真知灼见与可运行源码",
         v_f64(e, "maxDayOutM"), vec![0.8, 1.8, 3.2, 5.2, 8.0, 11.5, 16., 22., 30., 40.], "M"),
        ("pk_day_calls", "milestones", "巅峰传奇", "crest", "peak", "千战修罗场", "单日模型交互轮数巅峰纪录",
         "单日与 AI 过招数千回合，酣畅淋漓的技术大会战",
         v_f64(e, "maxDayCalls"), vec![180., 450., 900., 1600., 2500., 3600., 5000., 6800., 9000., 12000.], "次"),
        ("pk_10m_days", "milestones", "巅峰传奇", "crest", "grind", "千万核爆历", "单日净消耗 ≥ 10M 高燃天数",
         "千万级日消耗只是日常巡航，高燃战绩页页精彩",
         v_f64(e, "daysOver10M"), vec![1., 3., 7., 14., 24., 38., 56., 80., 115., 160.], "天"),
        ("pk_heavy_convs", "milestones", "巅峰传奇", "crest", "grind", "重甲泰坦群", "迈入 500K+ 上下文重型工程数",
         "专啃大型系统级硬核工程，五十万上下文只是起步门槛",
         v_f64(e, "heavyConvs"), vec![1., 3., 7., 13., 22., 34., 50., 72., 100., 140.], "场"),
        ("pk_50m_days", "milestones", "巅峰传奇", "crest", "peak", "五千万神迹", "单日净消耗 ≥ 50M 传说级爆肝天数",
         "单日五千万净算力消耗的疯狂丰碑，足以写入极客传说",
         v_f64(e, "daysOver50M"), vec![1., 2., 4., 7., 11., 16., 23., 32., 45., 64.], "天"),
        ("pk_conv_fresh", "milestones", "巅峰传奇", "crest", "peak", "利维坦巨兽", "单场史诗对话净消耗巅峰 (M)",
         "吞吐数千万算力的单场巨无霸战局，一己之力顶十项目",
         v_f64(e, "maxConvFreshM"), vec![5., 14., 28., 48., 75., 110., 155., 215., 290., 380.], "M"),
        ("cv_marathon", "milestones", "巅峰传奇", "crest", "peak", "深渊马拉松", "单场最长深度交互轮数纪录",
         "在一个上下文宇宙里死磕到底，数千回合仍不言弃",
         v_f64(e, "maxConvCalls"), vec![150., 400., 900., 1800., 3000., 4500., 6500., 9000., 12500., 17500.], "次"),
        ("pk_1m_out_days", "milestones", "巅峰传奇", "crest", "grind", "百万文豪日", "单日生成输出 ≥ 1M 高产天数",
         "笔锋所至日产百万字代码与构想，灵感如泉涌不绝",
         v_f64(e, "daysOver1MOut"), vec![1., 3., 7., 14., 24., 38., 56., 80., 115., 160.], "天"),

        // 7. Geek Craft & Easter Eggs (prism)
        ("fun_autonomy", "craft", "极客奇勋", "prism", "craft", "甩手大掌柜", "单指令纯活跃自主续航纪录 (分)",
         "一句「继续」，咖啡续了八杯，代码自己长成森林",
         v_f64(e, "autonomyMaxMin"), vec![10., 25., 50., 90., 150., 230., 330., 450., 600., 800.], "分"),
        ("fun_leverage", "craft", "极客奇勋", "prism", "craft", "四两拨千斤", "人机字数杠杆（每敲 1 字撬动产出）",
         "惜字如金却能呼风唤雨，用最少指令敲出最大产出",
         v_f64(e, "charRatio"), vec![15., 30., 50., 75., 100., 130., 165., 210., 270., 350.], "倍"),
        ("fun_parallel", "craft", "极客奇勋", "prism", "craft", "千手观音阵", "单步最高并行工具齐发数",
         "一念之间数十般兵器齐出鞘，把单线程等待踩在脚下",
         v_f64(e, "maxParallelTools"), vec![2., 4., 6., 9., 12., 16., 20., 25., 32., 40.], "个"),
        ("fun_24h_clock", "craft", "极客奇勋", "prism", "craft", "二十四时辰", "全天 24 个整点小时点亮覆盖数",
         "点亮一天 24 个整点的全部星宿，地球不停编码不打烊",
         v_f64(e, "activeHours"), vec![4., 7., 10., 13., 16., 18., 20., 22., 23., 24.], "时"),
        ("fun_polyglot", "craft", "极客奇勋", "prism", "craft", "巴别塔魔导", "实战读写触达的不同编程语言种数",
         "Python 到 C# 再到前端流派全通吃，跨越边界全栈通才",
         v_f64(e, "distinctLangs"), vec![2., 4., 6., 8., 10., 13., 16., 19., 22., 25.], "种"),
        ("fun_finops", "craft", "极客奇勋", "prism", "craft", "算力省钱王", "靠前缀缓存省下的等效 API 账单 ($)",
         "表面算力狂飙，背后靠高缓存命中率把账单砍到骨折",
         v_f64(e, "savedUsd"), vec![50., 200., 600., 1500., 3200., 6500., 12000., 22000., 38000., 65000.], "$"),
        ("fun_bug_slayer", "craft", "极客奇勋", "prism", "craft", "铁血除虫师", "遭遇报错后坚持自愈推进次数",
         "满屏红字吓不倒真极客，每次报错都是通往绿灯的台阶",
         v_f64(e, "errorRecoveries"), vec![20., 75., 200., 450., 900., 1600., 2800., 4600., 7500., 12000.], "次"),
        ("fun_million_ctx", "craft", "极客奇勋", "prism", "craft", "百万记忆宫", "单场对话峰值上下文窗口纪录 (k)",
         "单窗吞下百万级上下文记忆，把整座仓库装进思考宫殿",
         v_f64(e, "maxCtxK"), vec![64., 150., 260., 400., 560., 750., 950., 1150., 1400., 1750.], "k"),
        ("fun_arsenal", "craft", "极客奇勋", "prism", "craft", "全能军火库", "驾驭的模型 + MCP + CLI 兵器种数",
         "模型、命令行、MCP 插件全图鉴收集控的终极藏品库",
         v_f64(e, "distinctArsenal"), vec![5., 12., 22., 35., 50., 68., 88., 110., 135., 165.], "件"),
    ];

    specs
        .into_iter()
        .map(|(bid, cat, cat_name, shape, kind, title, desc, lore, cur, tiers, unit)| {
            let prf = proofs.and_then(|m| m.get(bid));
            tiered_badge(
                bid, cat, cat_name, shape, kind, title, desc, lore, cur, &tiers, unit, prf,
            )
        })
        .collect()
}
