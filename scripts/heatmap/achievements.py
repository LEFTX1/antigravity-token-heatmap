"""54-medal 10-tier collector achievement computation."""

from __future__ import annotations

from typing import Any

from .constants import TIER_NAMES


def _tiered_badge(
    bid: str,
    category: str,
    cat_name: str,
    shape: str,
    title: str,
    desc: str,
    cur: float,
    tiers: list[float],
    unit: str,
) -> dict[str, Any]:
    level = 0
    for th in tiers:
        if cur >= th:
            level += 1
        else:
            break
    target = tiers[level] if level < len(tiers) else tiers[-1]
    pct = 100 if level >= len(tiers) else min(99, max(0, round((cur / max(1e-9, target)) * 100)))
    return {
        "id": bid,
        "category": category,
        "categoryName": cat_name,
        "shape": shape,
        "title": title,
        "desc": desc,
        "cur": cur,
        "target": target,
        "tiers": tiers,
        "tierNames": TIER_NAMES[1:],
        "unit": unit,
        "level": level,
        "maxLevel": len(tiers),
        "tier": TIER_NAMES[level],
        "unlocked": level >= 1,
        "pct": pct,
    }


def build_achievements(
    summary: dict[str, Any],
    peak_day: dict[str, Any] | None,
    tools_summary: dict[str, Any],
    hourly_calls: list[int],
    extra: dict[str, Any],
) -> list[dict[str, Any]]:
    """Evaluate all 54 10-tier medals across 6 engineering categories."""
    late_calls = sum(hourly_calls[0:6])
    morning_calls = sum(hourly_calls[6:12])
    afternoon_calls = sum(hourly_calls[12:19])
    evening_calls = sum(hourly_calls[19:24])
    peak_fresh_m = round((peak_day["fresh"] if peak_day else 0) / 1_000_000, 1)

    specs = [
        # 1. Creative Engineering (shield)
        ("out_total", "output", "创作工程", "shield", "著作等身", "累计生成输出 Output Tokens (M)", round(summary["totalOutput"] / 1_000_000, 1), [5, 15, 35, 75, 150, 300, 600, 1100, 2000, 3500], "M"),
        ("eng_prompts", "output", "创作工程", "shield", "提问大师", "亲手发起的需求与指令总数", extra["userPrompts"], [150, 500, 1200, 2500, 5000, 10000, 20000, 38000, 70000, 120000], "次"),
        ("eng_prompt_chars", "output", "创作工程", "shield", "需求雕刻师", "亲手敲下的需求总字数 (k字)", extra["userCharsK"], [20, 80, 200, 500, 1100, 2200, 4500, 8500, 15000, 25000], "k字"),
        ("eng_unique_files", "output", "创作工程", "shield", "工程拓荒者", "实战读写触达的独立工程文件数", extra["uniqueFiles"], [60, 180, 450, 1000, 2200, 4500, 8500, 15000, 26000, 45000], "个"),
        ("eng_main_convs", "output", "创作工程", "shield", "百战项目官", "发起并推进的独立主任务总数", summary["mainConvs"], [15, 45, 100, 220, 450, 850, 1500, 2600, 4200, 7000], "场"),
        ("eng_epic_convs", "output", "创作工程", "shield", "史诗工程匠", "深度打磨 ≥ 300 轮大工程数", extra["epicConvs"], [3, 8, 18, 35, 65, 115, 190, 300, 460, 700], "场"),
        ("eng_mega_convs", "output", "创作工程", "shield", "千轮巨舰长", "单场打磨 ≥ 1,000 轮超级工程数", extra["megaConvs"], [3, 7, 14, 24, 38, 60, 92, 140, 210, 320], "场"),
        ("eng_new_files", "output", "创作工程", "shield", "创世代码手", "从零新建落盘的源码与文档次数", extra["newFileWrites"], [120, 400, 1000, 2400, 5500, 12000, 24000, 45000, 80000, 140000], "次"),
        ("eng_conv_files", "output", "创作工程", "shield", "大仓手术刀", "单场工程触达独立文件数峰值", extra["maxConvFiles"], [60, 160, 320, 580, 950, 1450, 2100, 3000, 4200, 6000], "个"),

        # 2. Compute Throughput (hex)
        ("tp_fresh_total", "throughput", "算力实战", "hex", "算力引擎", "累计全新净消耗算力 (M)", round(summary["totalFresh"] / 1_000_000, 1), [30, 100, 260, 600, 1300, 2600, 5000, 9500, 17000, 30000], "M"),
        ("tp_calls", "throughput", "算力实战", "hex", "对话万象", "累计模型总交互轮数 (k)", round(summary["totalCalls"] / 1000, 1), [3, 10, 25, 55, 110, 210, 380, 650, 1100, 1800], "k"),
        ("tp_active_weeks", "throughput", "算力实战", "hex", "周更长征", "历史活跃跨越独立自然周数", extra["activeWeeks"], [2, 5, 10, 18, 30, 48, 72, 104, 150, 208], "周"),
        ("tp_active_months", "throughput", "算力实战", "hex", "月度常青树", "历史活跃跨越独立自然月数", extra["activeMonths"], [3, 6, 10, 15, 22, 30, 40, 52, 68, 84], "月"),
        ("tp_peak_week", "throughput", "算力实战", "hex", "单周爆发王", "单自然周最高净消耗纪录 (M)", extra["maxWeekFreshM"], [20, 50, 100, 180, 300, 480, 720, 1050, 1500, 2200], "M"),
        ("tp_focus_days", "throughput", "算力实战", "hex", "五百轮战日", "单日深度交互 ≥ 500 轮天数", extra["daysOver500Calls"], [3, 8, 18, 35, 65, 110, 180, 280, 420, 600], "天"),
        ("tp_hyper_days", "throughput", "算力实战", "hex", "千轮烈焰日", "单日高燃交互 ≥ 1,000 轮天数", extra["daysOver1000Calls"], [5, 12, 25, 45, 80, 130, 200, 300, 450, 650], "天"),
        ("tp_cache_saved", "throughput", "算力实战", "hex", "缓存架构师", "Prompt 前缀缓存累计免重算 (B)", round(summary["totalCache"] / 1_000_000_000, 2), [0.3, 1.0, 2.5, 5.5, 12, 24, 48, 90, 160, 280], "B"),
        ("tp_big_input", "throughput", "算力实战", "hex", "万卷视野", "单次吞入超长新上下文峰值 (k)", extra["maxSingleInK"], [80, 160, 300, 500, 780, 1150, 1600, 2200, 3000, 4000], "k"),

        # 3. Rhythm & Flow (laurel)
        ("str_longest", "rhythm", "毅力心流", "laurel", "铁军连击", "历史最长连续活跃天数", summary["longestStreak"], [5, 10, 20, 35, 60, 100, 160, 240, 365, 550], "天"),
        ("flow_total", "rhythm", "毅力心流", "laurel", "深度心流者", "累计连续编码心流总时长 (h)", extra["totalFlowHours"], [15, 50, 140, 320, 680, 1300, 2400, 4200, 7000, 11000], "h"),
        ("flow_longest", "rhythm", "毅力心流", "laurel", "不眠马拉松", "单次最长不间断心流时长 (h)", extra["longestFlowHours"], [2, 4, 7, 11, 16, 22, 29, 36, 44, 56], "h"),
        ("act_days", "rhythm", "毅力心流", "laurel", "日积月累", "历史累计活跃总天数", summary["activeDays"], [7, 18, 40, 80, 150, 260, 420, 650, 950, 1400], "天"),
        ("hr_midnight", "rhythm", "毅力心流", "laurel", "凌晨守护者", "00:00–05:59 深夜专注交互", late_calls, [600, 2000, 5500, 13000, 28000, 55000, 105000, 190000, 320000, 500000], "次"),
        ("hr_morning", "rhythm", "毅力心流", "laurel", "晨曦早起鸟", "06:00–11:59 晨间专注交互", morning_calls, [1000, 3500, 9000, 20000, 42000, 85000, 160000, 280000, 460000, 720000], "次"),
        ("hr_afternoon", "rhythm", "毅力心流", "laurel", "午后全速机", "12:00–18:59 午后持续实战交互", afternoon_calls, [1500, 5000, 13000, 30000, 65000, 130000, 240000, 420000, 700000, 1100000], "次"),
        ("hr_evening", "rhythm", "毅力心流", "laurel", "暮色攻坚者", "19:00–23:59 黄金夜战专注交互", evening_calls, [1500, 5000, 13000, 30000, 65000, 130000, 240000, 420000, 700000, 1100000], "次"),
        ("act_weekend", "rhythm", "毅力心流", "laurel", "周末极客", "周六周日累计高燃交互", extra["weekendCalls"], [1000, 3500, 9000, 22000, 48000, 95000, 180000, 320000, 540000, 850000], "次"),

        # 4. Tool Mastery (diamond)
        ("tl_total", "tools", "工具掌控", "diamond", "自动化交响乐", "全工具自动化调用总数", tools_summary["total"], [3000, 10000, 28000, 65000, 140000, 280000, 520000, 920000, 1500000, 2400000], "次"),
        ("tl_cmd", "tools", "工具掌控", "diamond", "终端指挥官", "驱动执行终端命令次数", tools_summary["commands"], [1500, 5000, 14000, 32000, 70000, 140000, 260000, 460000, 780000, 1250000], "次"),
        ("tl_write", "tools", "工具掌控", "diamond", "代码铸剑师", "精准局部代码编辑与微雕改写", extra["editOps"], [300, 1100, 3000, 7500, 16000, 34000, 68000, 130000, 230000, 380000], "次"),
        ("tl_read", "tools", "工具掌控", "diamond", "代码透视眼", "工程源码阅读与检视数", tools_summary["reads"], [1000, 3500, 9500, 22000, 48000, 95000, 180000, 320000, 540000, 880000], "次"),
        ("tl_web", "tools", "工具掌控", "diamond", "全网情报官", "实时网页搜索与抓取数", tools_summary["webSearches"], [300, 1000, 2800, 6500, 14000, 28000, 55000, 100000, 175000, 280000], "次"),
        ("tl_browser", "tools", "工具掌控", "diamond", "浏览器驯兽师", "驱动内置浏览器真机实操数", tools_summary["browserOps"], [150, 500, 1400, 3500, 7500, 15000, 30000, 55000, 95000, 160000], "次"),
        ("tl_mcp", "tools", "工具掌控", "diamond", "生态拓展师", "调用 MCP 外部插件与资源次数", extra["mcpCalls"], [100, 300, 800, 1800, 3800, 7500, 14000, 25000, 42000, 70000], "次"),
        ("tl_tasks", "tools", "工具掌控", "diamond", "异步总控师", "后台任务管控与定时调度次数", extra["taskOps"], [250, 800, 2200, 5200, 11500, 23000, 44000, 80000, 140000, 230000], "次"),
        ("tl_conv_peak", "tools", "工具掌控", "diamond", "单场工具风暴", "单场对话最高工具连发纪录", extra["maxConvTools"], [350, 900, 2000, 3800, 6500, 10500, 16000, 24000, 35000, 50000], "次"),

        # 5. Agent Collaboration (octagon)
        ("ai_think_chars", "agents", "智能协同", "octagon", "超级大脑共振", "AI 深度推演思考总万字数", round(summary["thinkingChars"] / 10000), [150, 450, 1100, 2400, 4800, 9000, 16000, 28000, 48000, 78000], "万字"),
        ("ai_think_calls", "agents", "智能协同", "octagon", "千思百虑", "触发大模型深度思考总次数", summary["thinkingCalls"], [1500, 5000, 13000, 30000, 65000, 130000, 240000, 420000, 700000, 1100000], "次"),
        ("ag_subagents", "agents", "智能协同", "octagon", "多代理统帅", "派出独立子代理总数", summary["subConvs"], [10, 30, 75, 160, 320, 600, 1050, 1800, 3000, 4800], "个"),
        ("ag_swarm_peak", "agents", "智能协同", "octagon", "蜂群指挥官", "单任务最高并行派生子代理数", extra["maxSwarmChildren"], [2, 5, 10, 18, 28, 42, 60, 85, 115, 160], "个"),
        ("ag_messages", "agents", "智能协同", "octagon", "集群通信官", "代理调度与跨代理消息协同数", extra["agentMsgs"], [60, 200, 550, 1300, 2800, 5800, 11000, 20000, 35000, 58000], "次"),
        ("pl_plans", "agents", "智能协同", "octagon", "蓝图架构师", "规划模式与步骤清单拆解次数", extra["planOps"], [100, 350, 950, 2200, 4800, 9500, 18000, 32000, 55000, 90000], "次"),
        ("mm_media", "agents", "智能协同", "octagon", "全能跨模态", "识图审阅与多模态素材交互数", extra["mediaEvents"], [300, 1000, 2800, 6500, 14000, 28000, 55000, 100000, 175000, 290000], "次"),
        ("mm_imggen", "agents", "智能协同", "octagon", "视觉造物主", "驱动 AI 图像生成创作张数", extra["imgGenCnt"], [50, 150, 400, 900, 1900, 3800, 7200, 13000, 22000, 36000], "张"),
        ("ag_workflows", "agents", "智能协同", "octagon", "编排炼金师", "自动化工作流与定时巡检次数", extra["workflowOps"], [150, 450, 1100, 2500, 5500, 11000, 20000, 36000, 62000, 100000], "次"),

        # 6. Legendary Milestones (crest)
        ("pk_day_fresh", "milestones", "巅峰传奇", "crest", "单日狂飙", "单日净消耗巅峰纪录 (M)", peak_fresh_m, [8, 18, 32, 50, 75, 110, 155, 210, 280, 380], "M"),
        ("pk_day_output", "milestones", "巅峰传奇", "crest", "日产雄文", "单日生成输出峰值纪录 (M)", extra["maxDayOutM"], [1.5, 3.5, 6.5, 11, 17, 25, 35, 48, 65, 88], "M"),
        ("pk_day_calls", "milestones", "巅峰传奇", "crest", "千战传奇", "单日模型交互轮数巅峰纪录", extra["maxDayCalls"], [300, 700, 1300, 2200, 3500, 5200, 7500, 10500, 14500, 20000], "次"),
        ("pk_10m_days", "milestones", "巅峰传奇", "crest", "千万俱乐部", "单日净消耗 ≥ 10M 高燃天数", extra["daysOver10M"], [3, 8, 18, 35, 65, 110, 180, 280, 420, 600], "天"),
        ("pk_30m_days", "milestones", "巅峰传奇", "crest", "三千万核爆日", "单日净消耗 ≥ 30M 核级爆肝天数", extra["daysOver30M"], [3, 7, 15, 28, 48, 78, 120, 180, 260, 380], "天"),
        ("pk_50m_days", "milestones", "巅峰传奇", "crest", "五千万神迹日", "单日净消耗 ≥ 50M 传说级爆肝天数", extra["daysOver50M"], [1, 3, 6, 12, 22, 36, 56, 85, 125, 180], "天"),
        ("pk_conv_fresh", "milestones", "巅峰传奇", "crest", "巨兽工程纪录", "单场史诗对话净消耗巅峰 (M)", extra["maxConvFreshM"], [8, 20, 40, 70, 115, 175, 255, 360, 500, 700], "M"),
        ("cv_marathon", "milestones", "巅峰传奇", "crest", "深水马拉松", "单场最长深度交互轮数", extra["maxConvCalls"], [200, 500, 1100, 2200, 4000, 6800, 10500, 16000, 24000, 36000], "次"),
        ("pk_1m_out_days", "milestones", "巅峰传奇", "crest", "百万笔锋", "单日生成输出 ≥ 1M 高产天数", extra["daysOver1MOut"], [3, 8, 18, 35, 65, 110, 180, 280, 420, 600], "天"),
    ]
    return [_tiered_badge(*sp) for sp in specs]
