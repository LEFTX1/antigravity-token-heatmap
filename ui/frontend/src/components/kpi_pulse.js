import { addTickerStories } from './ticker_stories.js';
import {
  uiIcon,
  renderChronoEmblem,
  renderKpiWaveSvg,
} from '../visual/icons.js';
import { renderTriRingsSvg, renderHexRadarSvg, RADAR_AXIS_META } from '../visual/charts.js';
import {
  renderLeverageArt,
  renderFlowHourglassArt,
  renderDebugHealArt,
  renderSavingsBillArt,
  renderRingRowArt,
  renderKpiArt,
} from '../visual/illustrations.js';
import { readWeek } from '../visual/week_score.js';
import { escapeHtml, fmtNum } from '../utils/format.js';

function eqSlide(prefix, highlight, tail = '') {
  return `<span class="kpi-eq">${escapeHtml(prefix)}</span> <span class="kpi-hl">${escapeHtml(highlight)}</span>${
    tail ? ` <span class="kpi-tail">${escapeHtml(tail)}</span>` : ''
  }`;
}

/** 近 7 日 vs 前 7 日输入环比（fresh = 输入 + 输出，与后端 pct_delta 口径一致）。 */
function calcInputDeltaPct(mom = {}) {
  const cur = Number(mom.cur7Fresh || 0) - Number(mom.cur7Output || 0);
  const prev = Number(mom.prev7Fresh || 0) - Number(mom.prev7Output || 0);
  if (!(prev > 0)) return null;
  return Math.max(-99, Math.min(999, Math.round(((cur - prev) / prev) * 100)));
}

export function buildKpiDefs(data, { funMode = false } = {}) {
  const s = data.summary || {};
  const t = data.tools || {};
  const lev = data.leverage || {};
  const peak = data.peakDay || {};
  const mom = data.momentum || {};
  const totalOut = Number(s.totalOutput || 0);
  const totalIn = Number(s.totalInput || 0);
  const totalAll = Number(s.totalProcessed || 0);
  const ch = data.contextHealth || {};
  const cur7In = Math.max(0, Number(mom.cur7Fresh || 0) - Number(mom.cur7Output || 0));
  const inputDeltaPct = calcInputDeltaPct(mom);
  const thinkingChars = Number(s.thinkingChars || 0);
  const thinkingCalls = Number(s.thinkingCalls || 0);
  const thinkingWan = Math.round(thinkingChars / 10000);
  const avgThinkingChars = thinkingCalls ? Math.round(thinkingChars / thinkingCalls) : 0;
  const activeDays = Math.max(1, Number(s.activeDays || 1));
  const totalCalls = Number(s.totalCalls || 0);
  const mainConvs = Math.max(1, Number(s.mainConvs || 1));
  const subConvs = Number(s.subConvs || 0);
  const rwTotal = Number(t.reads || 0) + Number(t.writes || 0);
  const scoutTotal = Number(t.webSearches || 0) + Number(t.browserOps || 0);
  const avgCallsPerDay = Math.round(totalCalls / activeDays);
  const toolsPerConv = Math.round(Number(t.total || 0) / mainConvs);
  const peakMult = s.avgDailyFresh && peak.fresh ? (peak.fresh / s.avgDailyFresh).toFixed(1) : '1.0';
  const streakWeeks = (Number(s.longestStreak || 0) / 7).toFixed(1);
  const personaShort = String(data.chronotype?.title || 'AI 极客').replace(
    /^[^\u4e00-\u9fa5A-Za-z0-9]+/,
    ''
  );
  const unlockedCnt = (data.achievements || []).filter((b) => b.unlocked).length;
  const totalBadges = (data.achievements || []).length;
  const editHitRate = lev.editHitRate ?? 100;
  const uniqueFiles = Number(s.uniqueFilesCount || 0);
  const topLang = (data.languages || [])[0] || { name: '暂无', pct: 0 };

  return addTickerStories([
    {
      icon: 'input',
      color: 'var(--blue)',
      label: '累计输入',
      valHtml: `<span class="kpi-num" data-num-key="kpi-in" data-num-val="${totalIn}" data-num-fmt="fmtNum">${fmtNum(totalIn)}</span><span class="kpi-val-desc">输入 Token</span>`,
      slides: [
        eqSlide('日均输入', `${fmtNum(Math.round(totalIn / activeDays))}`, 'Input/天'),
        eqSlide('单轮均入', `${Math.round(totalIn / Math.max(1,totalCalls)).toLocaleString()}`, 'Tokens/轮'),
        eqSlide(
          '近7日入',
          `${fmtNum(cur7In)}`,
          `环比 ${inputDeltaPct === null ? '—' : `${inputDeltaPct >= 0 ? '+' : ''}${inputDeltaPct}%`}`
        ),
        eqSlide('单对话均', `${fmtNum(Math.round(totalIn / mainConvs))}`, 'Input/场'),
        eqSlide('入出比率', `${(totalIn / Math.max(1, totalOut)).toFixed(1)} : 1`, '输入/输出'),
        eqSlide('峰值单日', `${fmtNum(peak.input || 0)}`, peak.date ? peak.date.slice(5) : ''),
      ],
    },
    {
      icon: 'output',
      color: 'var(--accent)',
      label: '累计输出',
      accent: true,
      valHtml: `<span class="kpi-num" data-num-key="kpi-out" data-num-val="${totalOut}" data-num-fmt="fmtNum">${fmtNum(totalOut)}</span><span class="kpi-val-desc">输出 Token</span>`,
      slides: [
        eqSlide('日均生成', `${fmtNum(Math.round(totalOut / activeDays))}`, 'Output/天'),
        eqSlide('单轮均出', `${Math.round(totalOut / Math.max(1,totalCalls)).toLocaleString()}`, 'Tokens/轮'),
        eqSlide(
          '近7日产',
          `${fmtNum(mom.cur7Output || 0)}`,
          `环比 ${mom.outputDeltaPct >= 0 ? '+' : ''}${mom.outputDeltaPct ?? 0}%`
        ),
        eqSlide('单对话均', `${fmtNum(Math.round(totalOut / mainConvs))}`, 'Output/场'),
        eqSlide('净消耗共', `${fmtNum(s.totalFresh)}`, '新输入+输出'),
        eqSlide('峰值单日', `${fmtNum(peak.output || 0)}`, peak.date ? peak.date.slice(5) : ''),
      ],
    },
    {
      icon: 'throughput',
      color: '#38bdf8',
      label: '总吞吐',
      valHtml: `<span class="kpi-num" data-num-key="kpi-tp" data-num-val="${totalAll}" data-num-fmt="fmtNum">${fmtNum(totalAll)}</span><span class="kpi-val-desc">总吞吐量</span>`,
      slides: [
        eqSlide('缓存命中', `${s.cacheHitRate || 0}%`, `省 ${fmtNum(s.totalCache)}`),
        eqSlide('日均吞吐', `${fmtNum(Math.round(totalAll / activeDays))}`, '含缓存复用'),
        eqSlide('单对话均', `${fmtNum(Math.round(totalAll / mainConvs))}`, '总吞吐'),
        eqSlide('峰值窗长', `${fmtNum(ch.maxCtx || 0)}`, `P90 ${fmtNum(ch.p90PeakCtx || 0)}`),
        ...(peak.date
          ? [
              eqSlide('巅峰单日', peak.date.slice(5), `净耗 ${fmtNum(peak.fresh)}`),
              eqSlide('巅峰达日均', `${peakMult} 倍`, `${(peak.calls || 0).toLocaleString()} 轮`),
            ]
          : []),
      ],
    },
    {
      icon: 'brain',
      color: '#c084fc',
      label: '深度推演',
      valHtml: `<span class="kpi-num" data-num-key="kpi-brain" data-num-val="${thinkingChars}" data-num-fmt="fmtNum">${fmtNum(thinkingChars)}</span><span class="kpi-val-desc">字深度思考</span>`,
      slides: [
        eqSlide('深思触发', `${thinkingCalls.toLocaleString()} 次`, `均 ${avgThinkingChars} 字`),
        eqSlide('深思占比', `${Math.round((thinkingCalls / Math.max(1,totalCalls)) * 100)}%`, '总轮次中'),
        eqSlide(
          '近7日思',
          `${Number(mom.cur7Thinking || 0).toLocaleString()} 次`,
          `环比 ${mom.thinkingDeltaPct >= 0 ? '+' : ''}${mom.thinkingDeltaPct ?? 0}%`
        ),
        eqSlide(
          '单对话均',
          `${Math.round(thinkingWan / mainConvs).toLocaleString()} 万字`,
          `${Math.round(thinkingCalls / mainConvs)} 次/场`
        ),
        eqSlide(
          '日均推演',
          `${Math.round(thinkingWan / activeDays).toLocaleString()} 万字`,
          `${Math.round(thinkingCalls / activeDays)} 次/天`
        ),
      ],
    },
    {
      icon: 'code',
      color: '#fbbf24',
      label: '工程落盘',
      valHtml: `<span class="kpi-num" data-num-key="kpi-writes" data-num-val="${Number(t.writes || 0)}" data-num-fmt="int">${(t.writes || 0).toLocaleString()}</span><span class="kpi-val-desc">次代码写入</span>`,
      slides: [
        eqSlide('局部精修', `${(s.editOps || 0).toLocaleString()} 次`, `新建 ${(s.newFileWrites || 0).toLocaleString()} 次`),
        eqSlide('编辑命中', `${editHitRate}%`, '一次定位成功'),
        eqSlide('触达文件', `${uniqueFiles.toLocaleString()} 个`, '独立工程路径'),
        eqSlide(
          '源码阅读',
          `${(t.reads || 0).toLocaleString()} 次`,
          `读写比 ${((t.reads || 0) / Math.max(1, t.writes || 1)).toFixed(1)}:1`
        ),
        eqSlide('主力语言', `${topLang.name}`, `占比 ${topLang.pct}%`),
      ],
    },
    {
      icon: 'terminal',
      color: '#818cf8',
      label: '工具协同',
      valHtml: `<span class="kpi-num" data-num-key="kpi-tools" data-num-val="${Number(t.total || 0)}" data-num-fmt="int">${(t.total || 0).toLocaleString()}</span><span class="kpi-val-desc">次工具调用</span>`,
      slides: [
        eqSlide('终端命令', `${(t.commands || 0).toLocaleString()} 次`, `占比 ${t.total ? Math.round((t.commands / t.total) * 100) : 0}%`),
        eqSlide('文件读写', `${rwTotal.toLocaleString()} 次`, `${(t.writes || 0).toLocaleString()}改/${(t.reads || 0).toLocaleString()}读`),
        eqSlide('单对话均', `${toolsPerConv.toLocaleString()} 次`, '自动调用'),
        eqSlide('工具干净率', `${lev.toolCleanRate ?? 100}%`, '无报错完成'),
        eqSlide('日均执行', `${Math.round(Number(t.total || 0) / activeDays).toLocaleString()} 次`, `${lev.toolsPerPrompt || 0} 工具/问`),
      ],
    },
    {
      icon: 'orbit',
      color: '#2dd4bf',
      label: '侦察代理',
      valHtml: `<span class="kpi-num" data-num-key="kpi-scout" data-num-val="${scoutTotal}" data-num-fmt="int">${scoutTotal.toLocaleString()}</span><span class="kpi-val-desc">次联网侦察</span>`,
      slides: [
        eqSlide('派生子代理', `${subConvs} 个`, '并发协作'),
        eqSlide('联网检索', `${(t.webSearches || 0).toLocaleString()} 次`, `浏览 ${(t.browserOps || 0).toLocaleString()} 次`),
        eqSlide('主任务共', `${s.mainConvs || 0} 场`, `${(Number(s.mainConvs||0) + subConvs).toLocaleString()} 节点`),
        eqSlide('代理协同', `${data.swarm?.parents || 0} 场主帅`, `单场峰 ${data.swarm?.maxChildren || 0} 子`),
        eqSlide('日均侦察', `${Math.round(scoutTotal / activeDays)} 次`, '联网核验'),
      ],
    },
    {
      icon: 'fire',
      color: '#fb923c',
      label: '活跃连击',
      valHtml: `<span class="kpi-num" data-num-key="kpi-smax" data-num-val="${Number(s.longestStreak || 0)}" data-num-fmt="int">${s.longestStreak || 0}</span><span class="kpi-unit">天</span><span class="kpi-sep">/</span><span class="kpi-num" data-num-key="kpi-scur" data-num-val="${Number(s.currentStreak || 0)}" data-num-fmt="int">${s.currentStreak || 0}</span><span class="kpi-unit">天</span><span class="kpi-val-desc">最长/当前</span>`,
      slides: [
        eqSlide('累计活跃', `${s.activeDays || 0} 天`, `日均 ${fmtNum(s.avgDailyFresh)}`),
        eqSlide('连续作战', `${streakWeeks} 周`, '最长连击'),
        eqSlide('总交互共', `${totalCalls.toLocaleString()} 轮`, `日均 ${avgCallsPerDay} 轮`),
        eqSlide('作息人格', `${personaShort}`),
        eqSlide('勋章进度', `${unlockedCnt}/${totalBadges} 枚`, '点击可查详情'),
      ],
    },
  ], data, fmtNum, eqSlide, funMode);
}

export function getKpiSlideIdx(kpiIdx, len, kpiStep = 0) {
  return (kpiStep + kpiIdx) % Math.max(1, len);
}

export function transitionKpiCell(cell, slideHtml) {
  const stage = cell.querySelector('.kpi-ticker-stage');
  if (!stage) return;
  // Generation counter eliminates race condition with overlapping timers (#27)
  const gen = Number(stage.dataset.tickerGen || 0) + 1;
  stage.dataset.tickerGen = String(gen);

  stage.querySelectorAll('.kpi-ticker-line.is-exit').forEach((n) => n.remove());
  const prev = stage.querySelector('.kpi-ticker-line.is-active');
  if (prev) {
    prev.classList.remove('is-active');
    prev.classList.add('is-exit');
    prev.addEventListener('transitionend', () => prev.remove(), { once: true });
    setTimeout(() => { if (prev.isConnected) prev.remove(); }, 320);
  }

  const next = document.createElement('div');
  next.className = 'kpi-ticker-line is-enter';
  next.innerHTML = slideHtml;
  stage.appendChild(next);
  void next.offsetWidth;
  if (Number(stage.dataset.tickerGen) !== gen) { next.remove(); return; }
  next.classList.remove('is-enter');
  next.classList.add('is-active');
}

const KPI_ART_META = {
  output: { title: '输出', desc: '历史所有对话中 AI 生成的代码与文本总 Output Tokens', w1: '#10b981', w2: '#0ea5e9', dark1: '#6ee7b7', dark2: '#38bdf8' },
  throughput: { title: '吞吐', desc: '全周期处理总量（含新输入 + Prompt 缓存复用 + 生成输出），并轮播巅峰单日纪录', w1: '#0ea5e9', w2: '#14b8a6', dark1: '#7dd3fc', dark2: '#5eead4' },
  input: { title: '输入', desc: '历史所有对话中发送给模型的新输入 Tokens（不含 Prompt 缓存复用部分）', w1: '#0284c7', w2: '#6366f1', dark1: '#7dd3fc', dark2: '#818cf8' },
  brain: { title: '深思', desc: '驱动大模型执行长链推理与架构推演累计产出的思考字数', w1: '#9333ea', w2: '#ec4899', dark1: '#e879f9', dark2: '#f472b6' },
  code: { title: '落盘', desc: '实际调用代码写入/编辑工具修改与新建落盘的累计操作次数（非估算行数）', w1: '#d97706', w2: '#ea580c', dark1: '#fde047', dark2: '#fb923c' },
  terminal: { title: '工具', desc: 'AI 自主执行终端命令、文件读写与代码搜索的端到端工具总调用', w1: '#4f46e5', w2: '#0ea5e9', dark1: '#a5b4fc', dark2: '#38bdf8' },
  orbit: { title: '侦察', desc: '实时联网搜索与内置浏览器真机页面操作累计次数', w1: '#0d9488', w2: '#0284c7', dark1: '#5eead4', dark2: '#38bdf8' },
  fire: { title: '连击', desc: '历史最长连续活跃天数 / 当前保持中的连续活跃天数', w1: '#ea580c', w2: '#e11d48', dark1: '#fdba74', dark2: '#fb7185' },
  peak: { title: '巅峰', desc: '单日全新净消耗 Token 最高的巅峰爆肝纪录日', w1: '#db2777', w2: '#f59e0b', dark1: '#f9a8d4', dark2: '#fde047' },
};

const KPI_DRILL_MAP = {
  input: 'hm:input',
  output: 'hm:output',
  throughput: 'hm:total',
  brain: 'sec:sec-heatmap',
  code: 'sec:sec-lang-dna',
  terminal: 'dock:tools',
  orbit: 'dock:scout',
  fire: 'sec:sec-heatmap',
};

export function renderKpiSection(data, { state, effectiveTheme }) {
  const kpis = buildKpiDefs(data, { funMode: Boolean(state.tickerFun) });
  const mom = data.momentum || {};
  const sp = mom.sparklines || {};
  const curS = Number(data.summary?.currentStreak || 0);
  const maxS = Number(data.summary?.longestStreak || 0);
  // Accurate metric-matched 7-day deltas (#11, #12, #13) — NO fake streak delta!
  const deltaMap = {
    input: mom.inputDeltaPct ?? calcInputDeltaPct(mom),
    output: mom.outputDeltaPct,
    throughput: mom.processedDeltaPct ?? mom.freshDeltaPct,
    brain: mom.thinkingDeltaPct,
    code: mom.writesDeltaPct,
    terminal: mom.toolsDeltaPct,
    orbit: mom.scoutDeltaPct,
  };
  const sparkMap = {
    input: sp.input,
    output: sp.output,
    throughput: sp.processed,
    brain: sp.thinking,
    code: sp.writes,
    terminal: sp.tools,
    orbit: sp.scout,
    fire: sp.calls,
  };
  const isLight = effectiveTheme === 'light';
  return `<section class="kpi-bar" id="kpi-bar" data-mod-id="kpi-bar" data-mod-title="核心战力总览 (8 项)"><div class="kpi-mod-head"><div class="sec-title-line"><span class="section-title">${uiIcon('sparkles', 15)} <span>核心战力总览</span></span><span class="sec-chip">输入 ${fmtNum(data.summary?.totalInput)}</span><span class="sec-chip accent">输出 ${fmtNum(data.summary?.totalOutput)}</span><span class="sec-chip">吞吐 ${fmtNum(data.summary?.totalProcessed)}</span><span class="sec-chip">${curS}天连击</span></div></div>${kpis.map((item, idx) => { const slideIdx = getKpiSlideIdx(idx, item.slideCount, state.kpiStep); const am = KPI_ART_META[item.icon] || KPI_ART_META.output; const c1 = isLight ? am.w1 : am.dark1; const c2 = isLight ? am.w2 : am.dark2; const dVal = deltaMap[item.icon]; const deltaHtml = item.icon === 'fire' ? (curS >= maxS && curS > 0 ? `<span class="kpi-delta up" title="当前已追平或刷新历史最长连击纪录">★ 破纪录</span>` : `<span class="kpi-delta flat" title="距历史最长 ${maxS} 天还差 ${Math.max(0, maxS - curS)} 天">差 ${Math.max(0, maxS - curS)} 天</span>`) : dVal !== null && dVal !== undefined ? `<span class="kpi-delta ${dVal >= 0 ? 'up' : 'down'}" title="近 7 天较前 7 天真实环比">${dVal >= 0 ? '↗' : '↘'} ${dVal >= 0 ? '+' : ''}${dVal}%</span>` : ''; const drill = KPI_DRILL_MAP[item.icon] || ''; return `<button type="button" class="kpi-cell is-drillable" style="--kpi-ink:${c1}" data-kpi-idx="${idx}" data-kpi-drill="${drill}" data-tip-title="${escapeHtml(item.label)}" data-tip-desc="${escapeHtml(am.desc)}" data-tip-color="${c1}" data-tip-hint="点击直达关联板块"><div class="kpi-head kpi-art-head"><div class="kpi-art-lockup">${renderKpiArt(item.icon, 26)}<span class="kpi-art-word" style="--w1:${c1};--w2:${c2}">${am.title}</span></div><div class="kpi-head-right">${deltaHtml}${renderKpiWaveSvg(item.color, idx, sparkMap[item.icon], sp.labels)}</div></div><div class="kpi-val ${item.accent ? 'accent' : ''}">${item.valHtml}</div><div class="kpi-ticker-stage"><div class="kpi-ticker-line is-active">${item.slideAt(slideIdx)}</div></div></button>`; }).join('')}</section>`;
}

export function buildRadarInspectorHtml(radar, activeKey) {
  const list = Array.isArray(radar) ? radar : [];
  if (!list.length) return '';
  if (activeKey === '__avg__') {
    const sum = list.reduce((a, x) => a + Number(x.score || 0), 0);
    const avg = Math.round(sum / list.length);
    const overTag = avg > 100 ? '超限突破' : '基准 100 · 无上限';
    return `
      <div class="ri-head">
        <span class="ri-title"><i class="ri-dot" style="background:${avg > 100 ? '#fbbf24' : 'var(--accent)'}"></i><strong>六维综合评定</strong></span>
        <span class="ri-score" style="color:${avg > 100 ? '#fbbf24' : 'var(--accent)'}">${avg} <small>${overTag}</small></span>
      </div>
      <div class="ri-desc">汇总代码、推演、终端、侦察、集群与耐力六项表现。</div>`;
  }
  const ax = list.find((x) => x.key === activeKey) || [...list].sort((a, b) => Number(b.score || 0) - Number(a.score || 0))[0];
  const meta = RADAR_AXIS_META[ax.key] || { color: 'var(--accent)' };
  const sc = Number(ax.score || 0);
  const scoreCol = sc > 100 ? '#fbbf24' : meta.color;
  return `
    <div class="ri-head">
      <span class="ri-title"><i class="ri-dot" style="background:${scoreCol}"></i><strong>${escapeHtml(ax.label || '')}</strong></span>
      <span class="ri-score" style="color:${scoreCol}">${sc} <small>${sc > 100 ? '超限突破' : '基准 100 · 无上限'}</small></span>
    </div>
    <div class="ri-desc">${escapeHtml(ax.desc || '')}</div>
    <div class="ri-detail"><span>实测</span><strong>${escapeHtml(ax.detail || String(ax.raw || 0))}</strong></div>`;
}

export function renderPulseRadarSection(data, { state }) {
  const s = data.summary || {};
  const tr = data.todayRing || {};
  const lev = data.leverage || {};
  const api = data.apiEstimate || {};
  const radar = Array.isArray(data.radarStats) ? data.radarStats : [];
  const avgScore = radar.length
    ? Math.round(radar.reduce((acc, ax) => acc + Number(ax.score || 0), 0) / radar.length)
    : 0;
  const freshPctRaw = Number(tr.freshPct || 0);
  const callsPctRaw = Number(tr.callsPct || 0);
  const freshFill = Math.max(4, Math.min(100, freshPctRaw));
  const callsFill = Math.max(4, Math.min(100, callsPctRaw));
  const streakFill = Math.max(8, Math.min(100, Math.round((Number(s.currentStreak || 0) / Math.max(1, Number(s.longestStreak || 1))) * 100)));
  const freshBadge = freshPctRaw > 100 ? `${(freshPctRaw / 100).toFixed(1)}×` : `${freshPctRaw}%`;
  const callsBadge = callsPctRaw > 100 ? `${(callsPctRaw / 100).toFixed(1)}×` : `${callsPctRaw}%`;
  const humanFlowH = Number(lev.humanFlowHours || 0);
  const flowVal = humanFlowH > 0 ? humanFlowH : Number(lev.longestFlowHours || 0);
  const flowTip = humanFlowH > 0
    ? `人工往返连续心流峰值 ${humanFlowH} 小时 · 含后台自主跑批峰值 ${lev.longestFlowHours || 0} 小时 · 单指令最长自主 ${lev.longestAutoMin || 0} 分钟 · 累计心流 ${lev.totalFlowHours || 0} 小时`
    : `最长连续心流 ${lev.longestFlowHours || 0} 小时，累计心流 ${lev.totalFlowHours || 0} 小时`;
  const savedDisplay = state.currency === 'CNY'
    ? `¥${fmtNum(Math.round(Number(api.savedUsd || 0) * Number(state.cnyRate || 7.25)))}`
    : `$${fmtNum(Math.round(api.savedUsd || 0))}`;

  return `
    <div class="pulse-grid">
      <section class="surface" data-mod-id="sec-pulse">
        <div class="section-head">
          <div class="sec-title-line">
            <h2 class="section-title">${uiIcon('target', 16)} <span>今日闭环</span></h2>
            <span class="sec-chip">${escapeHtml((tr.date || data.today || '').slice(5))}</span>
          </div>
          <span class="sec-chip ${tr.streakActive ? 'accent' : ''}">${uiIcon('fire', 11)} ${s.currentStreak || 0}天连击</span>
        </div>

        <div class="tri-rings-row">
          ${renderTriRingsSvg(tr, 108, { currentStreak: s.currentStreak, longestStreak: s.longestStreak })}
          <div class="tri-legend">
            <div class="tri-row-rich" data-tri-hover="fresh" data-tri-val="${freshPctRaw}%" data-tri-lbl="净耗${freshPctRaw > 100 ? ` ${(freshPctRaw/100).toFixed(1)}×` : ''}" title="今日净耗算力 vs 历史日均 (${freshPctRaw}%)">
              ${renderRingRowArt('fresh', 18)}
              <span class="tri-name">净耗</span>
              <div class="tri-mid-track"><div class="tri-mid-fill" style="width:${freshFill}%;background:linear-gradient(90deg,#3de066,#10b981)"></div></div>
              <span class="tri-val"><span data-num-key="tri-fresh" data-num-val="${Number(tr.fresh || 0)}" data-num-fmt="fmtNum">${fmtNum(tr.fresh || 0)}</span><span class="tri-pct" style="color:#10b981">${freshBadge}</span></span>
            </div>
            <div class="tri-row-rich" data-tri-hover="calls" data-tri-val="${callsPctRaw}%" data-tri-lbl="轮次${callsPctRaw > 100 ? ` ${(callsPctRaw/100).toFixed(1)}×` : ''}" title="今日交互轮次 vs 历史日均 (${callsPctRaw}%)">
              ${renderRingRowArt('calls', 18)}
              <span class="tri-name">轮次</span>
              <div class="tri-mid-track"><div class="tri-mid-fill" style="width:${callsFill}%;background:linear-gradient(90deg,#38bdf8,#0284c7)"></div></div>
              <span class="tri-val"><span data-num-key="tri-calls" data-num-val="${Number(tr.calls || 0)}" data-num-fmt="int">${(tr.calls || 0).toLocaleString()}</span><span class="tri-pct" style="color:#0ea5e9">${callsBadge}</span></span>
            </div>
            <div class="tri-row-rich" data-tri-hover="streak" data-tri-val="${streakFill}%" data-tri-lbl="连击" title="当前连击 / 历史峰值 ${s.longestStreak || 0} 天">
              ${renderRingRowArt('streak', 18)}
              <span class="tri-name">连击</span>
              <div class="tri-mid-track"><div class="tri-mid-fill" style="width:${streakFill}%;background:linear-gradient(90deg,#f472b6,#fb923c)"></div></div>
              <span class="tri-val">${s.currentStreak || 0}天<span class="tri-pct" style="color:#ec4899">/${s.longestStreak || 0}天</span></span>
            </div>
          </div>
        </div>

        <div class="lev-grid">
          <div class="lev-tile-rich" data-tip-color="#10b981" title="人机字数产出杠杆：每输入 1 字撬动 ${lev.charRatio || 0} 字 AI 产出（共 ${(lev.userPrompts || 0).toLocaleString()} 次提问）">
            <div class="lev-art-box">${renderLeverageArt(38)}</div>
            <div class="lev-body">
              <div class="lev-top-line">
                <span class="lev-tag-word" style="--t1:#10b981;--t2:#0ea5e9">人机杠杆</span>
                <span class="lev-sub-pill">${fmtNum(lev.userPrompts || 0)} 问</span>
              </div>
              <div class="lev-hero-num" data-num-key="lev-ratio" data-num-val="${Number(lev.charRatio || 0)}" data-num-fmt="ratio">1 : ${lev.charRatio || 0}</div>
            </div>
          </div>
          <div class="lev-tile-rich" data-tip-color="#0ea5e9" title="${escapeHtml(flowTip)}">
            <div class="lev-art-box">${renderFlowHourglassArt(38)}</div>
            <div class="lev-body">
              <div class="lev-top-line">
                <span class="lev-tag-word" style="--t1:#0284c7;--t2:#6366f1">${humanFlowH > 0 ? '人工心流' : '最长心流'}</span>
                <span class="lev-sub-pill">${lev.longestAutoMin ? `自主${Math.round(lev.longestAutoMin)}m` : `累计${lev.totalFlowHours || 0}h`}</span>
              </div>
              <div class="lev-hero-num"><span data-num-key="lev-flow" data-num-val="${flowVal}" data-num-fmt="float1">${flowVal}</span><small>h</small></div>
            </div>
          </div>
          <div class="lev-tile-rich" data-tip-color="#9333ea" title="局部代码替换一次命中率 ${lev.editHitRate ?? 100}% · 本地工具无报错完成率 ${lev.toolCleanRate ?? 100}%（平均每问 ${lev.toolsPerPrompt || 0} 工具）">
            <div class="lev-art-box">${renderDebugHealArt(38)}</div>
            <div class="lev-body">
              <div class="lev-top-line">
                <span class="lev-tag-word" style="--t1:#9333ea;--t2:#ec4899">编辑命中</span>
                <span class="lev-sub-pill">${lev.toolsPerPrompt || 0} 工具/问</span>
              </div>
              <div class="lev-hero-num"><span data-num-key="lev-hit" data-num-val="${Number(lev.editHitRate ?? 100)}" data-num-fmt="int">${lev.editHitRate ?? 100}</span><small>%</small></div>
            </div>
          </div>
          <div class="lev-tile-rich" data-tip-color="#f59e0b" title="按同级公开 API 定价折算，Prompt 缓存命中省下约 $${(api.savedUsd || 0).toLocaleString()} 工作量（减负 ${api.savedPct || 0}%）">
            <div class="lev-art-box">${renderSavingsBillArt(38)}</div>
            <div class="lev-body">
              <div class="lev-top-line">
                <span class="lev-tag-word" style="--t1:#d97706;--t2:#10b981">API 等效省费</span>
                <span class="lev-sub-pill save">省 ${Math.round(api.savedPct || 0)}%</span>
              </div>
              <div class="lev-hero-num">${savedDisplay}</div>
            </div>
          </div>
        </div>
      </section>

      <section class="surface radar-card" data-mod-id="sec-radar">
        <div class="section-head">
          <div class="sec-title-line">
            <h2 class="section-title">${uiIcon('orbit', 16)} <span>六维雷达</span></h2>
            <span class="sec-chip accent radar-avg-btn" id="radar-avg-chip" tabindex="0" role="button" title="六项能力算术均分（基准 100 · 无上限）">均分 <span data-num-key="radar-avg" data-num-val="${avgScore}" data-num-fmt="int">${avgScore}</span></span>
          </div>
        </div>
        <div class="hex-radar-wrap">
          ${renderHexRadarSvg(radar, 218, state.activeRadarKey || (radar.length ? [...radar].sort((a, b) => Number(b.score || 0) - Number(a.score || 0))[0].key : ''))}
        </div>
        <div class="radar-inspector" id="radar-inspector" style="--ri-c:${(RADAR_AXIS_META[state.activeRadarKey] || RADAR_AXIS_META[[...radar].sort((a, b) => Number(b.score || 0) - Number(a.score || 0))[0]?.key] || { color: 'var(--accent)' }).color}">
          ${buildRadarInspectorHtml(radar, state.activeRadarKey || '')}
        </div>
      </section>
    </div>
  `;
}

export function buildHourlyFocusHtml(focusHr, peakHr, hourlyCalls, hourlyFresh) {
  return `
    <span class="hf-left">${uiIcon('clock', 12)} <strong>${String(focusHr).padStart(2, '0')}:00</strong>${
      focusHr === peakHr ? `<span class="sec-chip accent">${uiIcon('peak', 10)} 峰值</span>` : ''
    }</span>
    <span class="hf-metrics">
      <span class="ic-num" title="交互次数">${uiIcon('bolt', 11)} ${Number(hourlyCalls[focusHr] || 0).toLocaleString()} 次</span>
      <span class="ic-num" title="净耗 Token">${uiIcon('output', 11)} ${fmtNum(hourlyFresh[focusHr] || 0)} 净耗</span>
    </span>`;
}

export function renderHourlySection(data, { state }) {
  const chrono = data.chronotype || {};
  const {baseCalls:hourlyCalls,baseFresh:hourlyFresh,wdTotals}=readWeek(data);
  const hourly = hourlyCalls;
  const totalVal = Math.max(1, hourly.reduce((a, b) => a + Number(b || 0), 0));
  const peakHr = hourly.indexOf(Math.max(...hourly));
  const focusHr = state.selectedHour !== null && state.selectedHour !== undefined ? state.selectedHour : peakHr;

  const pctRange = (from, to) => {
    let s = 0;
    for (let h = from; h < to; h++) s += Number(hourly[h] || 0);
    return Number(((s / totalVal) * 100).toFixed(1));
  };
  const peakInRange = (from, to) => {
    let best = from, bestV = -1;
    for (let h = from; h < to; h++) {
      const v = Number(hourly[h] || 0);
      if (v > bestV) { bestV = v; best = h; }
    }
    return best;
  };

  const periods = [
    { key: 'dawn', ico: 'moon', lbl: '凌晨', range: '00–05', pct: pctRange(0, 6), col: '#a3e635', peak: peakInRange(0, 6) },
    { key: 'morn', ico: 'sunrise', lbl: '上午', range: '06–11', pct: pctRange(6, 12), col: '#fbbf24', peak: peakInRange(6, 12) },
    { key: 'aft', ico: 'sun', lbl: '下午', range: '12–18', pct: pctRange(12, 19), col: '#38bdf8', peak: peakInRange(12, 19) },
    { key: 'eve', ico: 'evening', lbl: '夜晚', range: '19–24', pct: pctRange(19, 24), col: '#c084fc', peak: peakInRange(19, 24) },
  ];

  const wdTotalSafe = Math.max(1, wdTotals.reduce((a, b) => a + b, 0));
  const workPct = Math.round((wdTotals.slice(0, 5).reduce((a, b) => a + b, 0) / wdTotalSafe) * 100);
  const endPct = wdTotals.some(Boolean) ? Math.max(0, 100 - workPct) : 0;

  return `<section class="surface hourly-surface rhythm-3d-card" data-mod-id="sec-hourly">
    <div class="section-head">
      <div class="chrono-head-row" title="${escapeHtml(chrono.desc || '')}">
        ${renderChronoEmblem(chrono.icon || 'owl', 32)}
        <div class="sec-title-line">
          <h2 class="section-title">${escapeHtml(chrono.title || '24H 作息')}</h2>
          <span class="sec-chip accent">${hourly.some(Boolean) ? String(peakHr).padStart(2, '0')+':00 峰值' : '暂无小时数据'}</span>
        </div>
      </div>
    </div>
    <div class="hourly-focus-bar" id="hourly-focus-bar">${buildHourlyFocusHtml(focusHr, peakHr, hourlyCalls, hourlyFresh)}</div>
    <div class="rhythm-24h-stage">
      <canvas class="rhythm-24h-canvas" data-rhythm-24h="1" tabindex="0" aria-label="24 小时昼夜天穹 3D 能量均衡器，悬停或拖动实时看数据，点击锁定"></canvas>
    </div>
    <div class="period-chips rhythm-phases">${periods.map((p, idx) => `<button type="button" class="period-chip phase-pod" data-phase-idx="${idx}" style="--ph-col:${p.col}" title="悬停或点击高亮整个${p.lbl}时段 (${p.range})"><span class="phase-top"><span class="phase-ico">${uiIcon(p.ico, 12)}</span><em>${p.lbl}</em><small class="phase-rng">${p.range}</small><strong>${p.pct.toFixed(1)}%</strong></span><span class="phase-bar"><i style="width:${Math.max(4, Math.min(100, p.pct))}%"></i></span></button>`).join('')}</div>
    <div class="weekday-rhythm rhythm-week-deck">
      <div class="wd-head">
        <span class="wd-title">${uiIcon('calendar', 12)} <span>每周作息节奏</span><small class="rhythm-wd-hint" data-rhythm-wd-chip="1">点击任意星期柱，切换上方 24H 分布</small></span>
        <span class="wd-split"><span class="wd-pill">工作日 ${workPct}%</span><span class="wd-pill wknd">周末 ${endPct}%</span></span>
      </div>
      <div class="rhythm-week-stage">
        <canvas class="rhythm-week-canvas" data-rhythm-week="1" aria-label="周一至周日 3D 能量柱，点击联动筛选上方 24H 分布"></canvas>
      </div>
    </div>
  </section>`;
}
