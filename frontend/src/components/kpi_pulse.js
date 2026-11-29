import {
  uiIcon,
  renderChronoEmblem,
  renderModelLogo,
  getModelBrandSpec,
  renderMiniRingSvg,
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
import { escapeHtml, fmtNum, parseLocalDate } from '../utils/format.js';

function eqSlide(prefix, highlight, tail = '') {
  return `<span class="kpi-eq">${escapeHtml(prefix)}</span> <span class="kpi-hl">${escapeHtml(highlight)}</span>${
    tail ? ` <span class="kpi-tail">${escapeHtml(tail)}</span>` : ''
  }`;
}

export function buildKpiDefs(data) {
  const s = data.summary || {};
  const t = data.tools || {};
  const lev = data.leverage || {};
  const peak = data.peakDay || {};
  const mom = data.momentum || {};
  const ch = data.contextHealth || {};
  const totalOut = Number(s.totalOutput || 0);
  const thinkingChars = Number(s.thinkingChars || 0);
  const thinkingCalls = Number(s.thinkingCalls || 0);
  const thinkingWan = Math.round(thinkingChars / 10000);
  const avgThinkingChars = thinkingCalls ? Math.round(thinkingChars / thinkingCalls) : 0;
  const activeDays = Math.max(1, Number(s.activeDays || 1));
  const totalCalls = Math.max(1, Number(s.totalCalls || 0));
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
  const topLang = (data.languages || [])[0] || { name: 'Python', pct: 0 };

  return [
    {
      icon: 'output',
      color: 'var(--accent)',
      label: '累计输出',
      accent: true,
      valHtml: `${fmtNum(totalOut)}<span class="kpi-val-desc">输出 Token</span>`,
      slides: [
        eqSlide('日均生成', `${fmtNum(Math.round(totalOut / activeDays))}`, 'Output/天'),
        eqSlide('单轮均出', `${Math.round(totalOut / totalCalls).toLocaleString()}`, 'Tokens/轮'),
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
      color: 'var(--blue)',
      label: '总吞吐',
      valHtml: `${fmtNum(s.totalProcessed)}<span class="kpi-val-desc">总吞吐量</span>`,
      slides: [
        eqSlide('缓存命中', `${s.cacheHitRate || 0}%`, `省 ${fmtNum(s.totalCache)}`),
        eqSlide('新输入共', `${fmtNum(s.totalInput)}`, `日均 ${fmtNum(s.avgDailyFresh)}`),
        eqSlide('读写比率', `${(Number(s.totalInput || 0) / Math.max(1, totalOut)).toFixed(1)} : 1`, '输入/输出'),
        eqSlide('单对话均', `${fmtNum(Math.round(Number(s.totalProcessed || 0) / mainConvs))}`, '总吞吐'),
        eqSlide('峰值窗长', `${fmtNum(ch.maxCtx || 0)}`, `P90 ${fmtNum(ch.p90PeakCtx || 0)}`),
        eqSlide('免重算量', `${fmtNum(s.totalCache)}`, '前缀缓存'),
      ],
    },
    {
      icon: 'brain',
      color: '#c084fc',
      label: '深度推演',
      valHtml: `${thinkingWan.toLocaleString()}<span class="kpi-unit">万</span><span class="kpi-val-desc">字深度思考</span>`,
      slides: [
        eqSlide('深思触发', `${thinkingCalls.toLocaleString()} 次`, `均 ${avgThinkingChars} 字`),
        eqSlide('深思占比', `${Math.round((thinkingCalls / totalCalls) * 100)}%`, '总轮次中'),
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
      valHtml: `${(t.writes || 0).toLocaleString()}<span class="kpi-val-desc">次代码写入</span>`,
      slides: [
        eqSlide('局部精修', `${(s.editOps || 0).toLocaleString()} 次`, `新建 ${(s.newFileWrites || 0).toLocaleString()} 次`),
        eqSlide('编辑命中', `${editHitRate}%`, '一次定位成功'),
        eqSlide('触达文件', `${uniqueFiles.toLocaleString()} 个`, '独立工程路径'),
        eqSlide(
          '源码阅读',
          `${(t.reads || 0).toLocaleString()} 次`,
          `读写比 1:${((t.reads || 0) / Math.max(1, t.writes || 1)).toFixed(1)}`
        ),
        eqSlide('主力语言', `${topLang.name}`, `占比 ${topLang.pct}%`),
      ],
    },
    {
      icon: 'terminal',
      color: '#818cf8',
      label: '工具协同',
      valHtml: `${(t.total || 0).toLocaleString()}<span class="kpi-val-desc">次工具调用</span>`,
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
      valHtml: `${scoutTotal.toLocaleString()}<span class="kpi-val-desc">次联网侦察</span>`,
      slides: [
        eqSlide('派生子代理', `${subConvs} 个`, '并发协作'),
        eqSlide('联网检索', `${(t.webSearches || 0).toLocaleString()} 次`, `浏览 ${(t.browserOps || 0).toLocaleString()} 次`),
        eqSlide('主任务共', `${mainConvs} 场`, `${(mainConvs + subConvs).toLocaleString()} 节点`),
        eqSlide('代理协同', `${data.swarm?.parents || 0} 场主帅`, `单场峰 ${data.swarm?.maxChildren || 0} 子`),
        eqSlide('日均侦察', `${Math.round(scoutTotal / activeDays)} 次`, '联网核验'),
      ],
    },
    {
      icon: 'fire',
      color: '#fb923c',
      label: '活跃连击',
      valHtml: `${s.longestStreak || 0}<span class="kpi-unit">天</span><span class="kpi-sep">/</span>${s.currentStreak || 0}<span class="kpi-unit">天</span><span class="kpi-val-desc">最长/当前</span>`,
      slides: [
        eqSlide('累计活跃', `${s.activeDays || 0} 天`, `日均 ${fmtNum(s.avgDailyFresh)}`),
        eqSlide('连续作战', `${streakWeeks} 周`, '最长连击'),
        eqSlide('总交互共', `${totalCalls.toLocaleString()} 轮`, `日均 ${avgCallsPerDay} 轮`),
        eqSlide('作息人格', `${personaShort}`),
        eqSlide('勋章进度', `${unlockedCnt}/${totalBadges} 枚`, '点击可查详情'),
      ],
    },
    {
      icon: 'peak',
      color: '#f472b6',
      label: '巅峰单日',
      valHtml: `${peak.date ? escapeHtml(peak.date.slice(5)) : '—'}<span class="kpi-val-desc">最高算力日</span>`,
      slides: peak.date
        ? [
            eqSlide('达日均', `${peakMult} 倍`, fmtNum(peak.fresh)),
            eqSlide('当日交互', `${peak.calls.toLocaleString()} 轮`, `${peak.convs || 0} 场对话`),
            eqSlide('当日输出', `${fmtNum(peak.output)}`, `省 ${fmtNum(peak.cache)}`),
            eqSlide('占历史净耗', `${s.totalFresh ? ((peak.fresh / s.totalFresh) * 100).toFixed(1) : '0'}%`),
            eqSlide('当日净输入', `${fmtNum(peak.input)}`),
          ]
        : [eqSlide('等待首日', '')],
    },
  ];
}

export function getKpiSlideIdx(kpiIdx, len, kpiStep = 0) {
  return (kpiStep + kpiIdx) % Math.max(1, len);
}

export function transitionKpiCell(cell, slideHtml) {
  const stage = cell.querySelector('.kpi-ticker-stage');
  if (!stage) return;

  stage.querySelectorAll('.kpi-ticker-line.is-exit').forEach((n) => n.remove());
  const prev = stage.querySelector('.kpi-ticker-line.is-active');
  if (prev) {
    prev.classList.remove('is-active');
    prev.classList.add('is-exit');
    setTimeout(() => prev.remove(), 520);
  }

  const next = document.createElement('div');
  next.className = 'kpi-ticker-line is-enter';
  next.innerHTML = slideHtml;
  stage.appendChild(next);
  void next.offsetWidth;
  next.classList.remove('is-enter');
  next.classList.add('is-active');
}

const KPI_ART_META = {
  output: { title: '输出', desc: '历史所有对话中 AI 生成的代码与文本总 Output Tokens', w1: '#10b981', w2: '#0ea5e9', dark1: '#6ee7b7', dark2: '#38bdf8' },
  throughput: { title: '吞吐', desc: '全周期处理总量（含新输入 + Prompt 缓存复用 + 生成输出）', w1: '#0284c7', w2: '#6366f1', dark1: '#7dd3fc', dark2: '#818cf8' },
  brain: { title: '深思', desc: '驱动大模型执行长链推理与架构推演累计产出的思考字数', w1: '#9333ea', w2: '#ec4899', dark1: '#e879f9', dark2: '#f472b6' },
  code: { title: '落盘', desc: '实际调用代码写入/编辑工具修改与新建落盘的累计操作次数（非估算行数）', w1: '#d97706', w2: '#ea580c', dark1: '#fde047', dark2: '#fb923c' },
  terminal: { title: '工具', desc: 'AI 自主执行终端命令、文件读写与代码搜索的端到端工具总调用', w1: '#4f46e5', w2: '#0ea5e9', dark1: '#a5b4fc', dark2: '#38bdf8' },
  orbit: { title: '侦察', desc: '实时联网搜索与内置浏览器真机页面操作累计次数', w1: '#0d9488', w2: '#0284c7', dark1: '#5eead4', dark2: '#38bdf8' },
  fire: { title: '连击', desc: '历史最长连续活跃天数 / 当前保持中的连续活跃天数', w1: '#ea580c', w2: '#e11d48', dark1: '#fdba74', dark2: '#fb7185' },
  peak: { title: '巅峰', desc: '单日全新净消耗 Token 最高的巅峰爆肝纪录日', w1: '#db2777', w2: '#f59e0b', dark1: '#f9a8d4', dark2: '#fde047' },
};

export function renderKpiSection(data, { state, effectiveTheme }) {
  const kpis = buildKpiDefs(data);
  const mom = data.momentum || {};
  const deltaMap = {
    output: mom.outputDeltaPct,
    throughput: mom.freshDeltaPct,
    brain: mom.thinkingDeltaPct,
    terminal: mom.toolsDeltaPct,
    fire: mom.callsDeltaPct,
  };
  const isLight = effectiveTheme === 'light';
  return `
    <section class="kpi-bar" id="kpi-bar">
      ${kpis
        .map((item, idx) => {
          const slideIdx = getKpiSlideIdx(idx, item.slides.length, state.kpiStep);
          const am = KPI_ART_META[item.icon] || KPI_ART_META.output;
          const c1 = isLight ? am.w1 : am.dark1;
          const c2 = isLight ? am.w2 : am.dark2;
          const dVal = deltaMap[item.icon];
          const deltaHtml =
            dVal !== null && dVal !== undefined
              ? `<span class="kpi-delta ${dVal >= 0 ? 'up' : 'down'}" title="近 7 天较前 7 天环比">${dVal >= 0 ? '↗' : '↘'} ${dVal >= 0 ? '+' : ''}${dVal}%</span>`
              : '';
          return `<div class="kpi-cell" data-kpi-idx="${idx}" data-tip-title="${escapeHtml(item.label)}" data-tip-desc="${escapeHtml(am.desc)}" data-tip-color="${c1}">
            <div class="kpi-head kpi-art-head">
              <div class="kpi-art-lockup">
                ${renderKpiArt(item.icon, 28)}
                <span class="kpi-art-word" style="--w1:${c1};--w2:${c2}">${am.title}</span>
              </div>
              <div class="kpi-head-right">
                ${deltaHtml}
                ${renderKpiWaveSvg(item.color, idx)}
              </div>
            </div>
            <div class="kpi-val ${item.accent ? 'accent' : ''}">${item.valHtml}</div>
            <div class="kpi-ticker-stage">
              <div class="kpi-ticker-line is-active">${item.slides[slideIdx]}</div>
            </div>
          </div>`;
        })
        .join('')}
    </section>
  `;
}

export function buildRadarInspectorHtml(radar, activeKey) {
  const list = Array.isArray(radar) ? radar : [];
  if (!list.length) return '';
  if (activeKey === '__avg__') {
    const sum = list.reduce((a, x) => a + Number(x.score || 0), 0);
    const avg = Math.round(sum / list.length);
    const expr = list.map((x) => x.score).join(' + ');
    return `
      <div class="ri-head">
        <span class="ri-title"><i class="ri-dot" style="background:var(--accent)"></i><strong>六维综合评定</strong></span>
        <span class="ri-score" style="color:var(--accent)">${avg} <small>/ 100</small></span>
      </div>
      <div class="ri-desc">基于代码、推演、终端、侦察、集群与耐力 6 项实战维度等权综合计算（悬停任意顶点查看分项详情）</div>
      <div class="ri-formula"><span>公式</span><code>round((${expr}) / 6) = ${avg}</code></div>`;
  }
  const ax = list.find((x) => x.key === activeKey) || [...list].sort((a, b) => Number(b.score || 0) - Number(a.score || 0))[0];
  const meta = RADAR_AXIS_META[ax.key] || { color: 'var(--accent)' };
  return `
    <div class="ri-head">
      <span class="ri-title"><i class="ri-dot" style="background:${meta.color}"></i><strong>${escapeHtml(ax.label || '')}</strong></span>
      <span class="ri-score" style="color:${meta.color}">${ax.score} <small>/ 100</small></span>
    </div>
    <div class="ri-desc">${escapeHtml(ax.desc || '')}</div>
    <div class="ri-detail"><span>实测</span><strong>${escapeHtml(ax.detail || String(ax.raw || 0))}</strong></div>
    <div class="ri-formula"><span>公式</span><code>${escapeHtml(ax.formula || '')}</code></div>`;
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
  const freshFill = Math.max(4, Math.min(100, Number(tr.freshPct || 0)));
  const callsFill = Math.max(4, Math.min(100, Number(tr.callsPct || 0)));
  const streakFill = Math.max(8, Math.min(100, Math.round((Number(s.currentStreak || 0) / Math.max(1, Number(s.longestStreak || 1))) * 100)));

  return `
    <div class="pulse-grid">
      <section class="surface">
        <div class="section-head">
          <div class="sec-title-line">
            <h2 class="section-title">${uiIcon('target', 16)} <span>今日闭环</span></h2>
            <span class="sec-chip">${escapeHtml((tr.date || data.today || '').slice(5))}</span>
          </div>
          <span class="sec-chip ${tr.streakActive ? 'accent' : ''}">${uiIcon('fire', 11)} ${s.currentStreak || 0}天连击</span>
        </div>

        <div class="tri-rings-row">
          ${renderTriRingsSvg(tr, 114)}
          <div class="tri-legend">
            <div class="tri-row-rich" title="今日净耗算力 vs 历史日均 (${tr.freshPct || 0}%)">
              ${renderRingRowArt('fresh', 20)}
              <span class="tri-name">净耗</span>
              <div class="tri-mid-track"><div class="tri-mid-fill" style="width:${freshFill}%;background:linear-gradient(90deg,#3de066,#10b981)"></div></div>
              <span class="tri-val">${fmtNum(tr.fresh || 0)}<span class="tri-pct" style="color:#10b981">${tr.freshPct || 0}%</span></span>
            </div>
            <div class="tri-row-rich" title="今日交互轮次 vs 历史日均 (${tr.callsPct || 0}%)">
              ${renderRingRowArt('calls', 20)}
              <span class="tri-name">轮次</span>
              <div class="tri-mid-track"><div class="tri-mid-fill" style="width:${callsFill}%;background:linear-gradient(90deg,#38bdf8,#0284c7)"></div></div>
              <span class="tri-val">${(tr.calls || 0).toLocaleString()}<span class="tri-pct" style="color:#0ea5e9">${tr.callsPct || 0}%</span></span>
            </div>
            <div class="tri-row-rich" title="当前连击 / 历史峰值 ${s.longestStreak || 0} 天">
              ${renderRingRowArt('streak', 20)}
              <span class="tri-name">连击</span>
              <div class="tri-mid-track"><div class="tri-mid-fill" style="width:${streakFill}%;background:linear-gradient(90deg,#f472b6,#fb923c)"></div></div>
              <span class="tri-val">${s.currentStreak || 0}天<span class="tri-pct" style="color:#ec4899">/${s.longestStreak || 0}天</span></span>
            </div>
          </div>
        </div>

        <div class="lev-grid">
          <div class="lev-tile-rich" data-tip-color="#10b981" title="人机字数产出杠杆：每输入 1 字撬动 ${lev.charRatio || 0} 字 AI 产出（共 ${(lev.userPrompts || 0).toLocaleString()} 次提问）">
            <div class="lev-art-box">${renderLeverageArt(44)}</div>
            <div class="lev-body">
              <div class="lev-top-line">
                <span class="lev-tag-word" style="--t1:#10b981;--t2:#0ea5e9">人机杠杆</span>
                <span class="lev-sub-pill">${fmtNum(lev.userPrompts || 0)} 问</span>
              </div>
              <div class="lev-hero-num">1 : ${lev.charRatio || 0}</div>
            </div>
          </div>
          <div class="lev-tile-rich" data-tip-color="#0ea5e9" title="最长连续心流：单次最长不间断心流 ${lev.longestFlowHours || 0} 小时，历史累计心流 ${lev.totalFlowHours || 0} 小时">
            <div class="lev-art-box">${renderFlowHourglassArt(44)}</div>
            <div class="lev-body">
              <div class="lev-top-line">
                <span class="lev-tag-word" style="--t1:#0284c7;--t2:#6366f1">最长心流</span>
                <span class="lev-sub-pill">累计 ${lev.totalFlowHours || 0}h</span>
              </div>
              <div class="lev-hero-num">${lev.longestFlowHours || 0}<small>h</small></div>
            </div>
          </div>
          <div class="lev-tile-rich" data-tip-color="#9333ea" title="局部代码替换一次命中率 ${lev.editHitRate ?? 100}% · 本地工具无报错完成率 ${lev.toolCleanRate ?? 100}%（平均每问 ${lev.toolsPerPrompt || 0} 工具）">
            <div class="lev-art-box">${renderDebugHealArt(44)}</div>
            <div class="lev-body">
              <div class="lev-top-line">
                <span class="lev-tag-word" style="--t1:#9333ea;--t2:#ec4899">编辑命中</span>
                <span class="lev-sub-pill">${lev.toolsPerPrompt || 0} 工具/问</span>
              </div>
              <div class="lev-hero-num">${lev.editHitRate ?? 100}<small>%</small></div>
            </div>
          </div>
          <div class="lev-tile-rich" data-tip-color="#f59e0b" title="按同级公开 API 定价折算，Prompt 缓存命中省下约 $${(api.savedUsd || 0).toLocaleString()} 工作量（减负 ${api.savedPct || 0}%）">
            <div class="lev-art-box">${renderSavingsBillArt(44)}</div>
            <div class="lev-body">
              <div class="lev-top-line">
                <span class="lev-tag-word" style="--t1:#d97706;--t2:#10b981">API 等效省费</span>
                <span class="lev-sub-pill save">省 ${Math.round(api.savedPct || 0)}%</span>
              </div>
              <div class="lev-hero-num">$${fmtNum(Math.round(api.savedUsd || 0))}</div>
            </div>
          </div>
        </div>
      </section>

      <section class="surface radar-card">
        <div class="section-head">
          <div class="sec-title-line">
            <h2 class="section-title">${uiIcon('orbit', 16)} <span>六维雷达</span></h2>
            <span class="sec-chip accent radar-avg-btn" id="radar-avg-chip" tabindex="0" role="button" title="查看综合分公式">${avgScore}</span>
          </div>
          <span class="sec-chip" title="悬停雷达顶点查看计算公式">悬停看公式</span>
        </div>
        <div class="hex-radar-wrap">
          ${renderHexRadarSvg(radar, 240, state.activeRadarKey || (radar.length ? [...radar].sort((a, b) => Number(b.score || 0) - Number(a.score || 0))[0].key : ''))}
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
  const metric = state.hourlyMetric || 'calls';
  const hourlyCalls = Array.isArray(chrono.hourlyCalls) ? chrono.hourlyCalls : new Array(24).fill(0);
  const hourlyFresh = Array.isArray(chrono.hourlyFresh) ? chrono.hourlyFresh : new Array(24).fill(0);
  const hourly = metric === 'fresh' ? hourlyFresh : hourlyCalls;
  const maxVal = Math.max(1, ...hourly);
  const totalVal = Math.max(1, hourly.reduce((a, b) => a + Number(b || 0), 0));
  const peakHr = hourly.indexOf(Math.max(...hourly));
  const focusHr = state.selectedHour !== null && state.selectedHour !== undefined ? state.selectedHour : peakHr;

  const pctRange = (from, to) => {
    let s = 0;
    for (let h = from; h < to; h++) s += Number(hourly[h] || 0);
    return ((s / totalVal) * 100).toFixed(1);
  };

  const wdNames = ['周一', '周二', '周三', '周四', '周五', '周六', '周日'];
  const wdTotals = [0, 0, 0, 0, 0, 0, 0];
  const pc = Array.isArray(data.punchcard) ? data.punchcard : [];
  for (let d = 0; d < 7; d++) {
    const row = pc[d];
    if (Array.isArray(row)) {
      wdTotals[d] = row.reduce((a, b) => a + Number(b || 0), 0);
    }
  }
  if (wdTotals.reduce((a, b) => a + b, 0) === 0) {
    Object.values(data.days || {}).forEach((d) => {
      const idx = (parseLocalDate(d.date).getDay() + 6) % 7;
      wdTotals[idx] += Number(d.calls || 0);
    });
  }
  const wdTotalSafe = Math.max(1, wdTotals.reduce((a, b) => a + b, 0));
  const wdMax = Math.max(1, ...wdTotals);
  const topWd = wdTotals.indexOf(wdMax);
  const workPct = Math.round((wdTotals.slice(0, 5).reduce((a, b) => a + b, 0) / wdTotalSafe) * 100);
  const endPct = Math.max(0, 100 - workPct);

  return `
    <section class="surface hourly-surface">
      <div class="section-head">
        <div class="chrono-head-row" title="${escapeHtml(chrono.desc || '')}">
          ${renderChronoEmblem(chrono.icon || 'owl', 32)}
          <div>
            <h2 class="section-title">${escapeHtml(chrono.title || '24H 作息')}</h2>
          </div>
        </div>
        <div class="range-switch" role="tablist" aria-label="作息指标">
          <button type="button" class="range-btn icon-tab ${metric === 'calls' ? 'active' : ''}" data-hourly-metric="calls">${uiIcon('bolt', 11)} <span>轮次</span></button>
          <button type="button" class="range-btn icon-tab ${metric === 'fresh' ? 'active' : ''}" data-hourly-metric="fresh">${uiIcon('output', 11)} <span>净耗</span></button>
        </div>
      </div>

      <div class="hourly-focus-bar" id="hourly-focus-bar">
        ${buildHourlyFocusHtml(focusHr, peakHr, hourlyCalls, hourlyFresh)}
      </div>

      <div class="hourly-chart">
        ${hourly
          .map((cnt, hr) => {
            const hPct = cnt > 0 ? Math.max(6, Math.round((cnt / maxVal) * 100)) : 3;
            const ratio = cnt / maxVal;
            const cls = ratio >= 0.85 ? 'lv5' : ratio >= 0.6 ? 'lv4' : ratio >= 0.35 ? 'lv3' : ratio > 0 ? 'lv2' : 'lv0';
            const actCls = hr === focusHr ? 'active' : '';
            return `<button type="button" class="hr-col ${actCls}" data-hour="${hr}" title="${String(hr).padStart(2, '0')}:00 · ${hourlyCalls[hr].toLocaleString()}次 · ${fmtNum(hourlyFresh[hr])}">
              <div class="hr-bar-wrap"><div class="hr-bar ${cls}" style="height:${hPct}%"></div></div>
              <div class="hr-lbl">${hr % 3 === 0 ? String(hr).padStart(2, '0') : ''}</div>
            </button>`;
          })
          .join('')}
      </div>

      <div class="period-chips">
        <span class="period-chip" title="凌晨 00–05">${uiIcon('moon', 12)} <em>凌晨</em><strong>${pctRange(0, 6)}%</strong></span>
        <span class="period-chip" title="上午 06–11">${uiIcon('sunrise', 12)} <em>上午</em><strong>${pctRange(6, 12)}%</strong></span>
        <span class="period-chip" title="下午 12–18">${uiIcon('sun', 12)} <em>下午</em><strong>${pctRange(12, 19)}%</strong></span>
        <span class="period-chip" title="夜晚 19–24">${uiIcon('evening', 12)} <em>夜晚</em><strong>${pctRange(19, 24)}%</strong></span>
      </div>

      <div class="weekday-rhythm">
        <div class="wd-head">
          <span class="wd-title">${uiIcon('calendar', 12)} <span>每周作息节奏</span></span>
          <span class="wd-split">
            <span class="wd-pill">工作日 ${workPct}%</span>
            <span class="wd-pill wknd">周末 ${endPct}%</span>
          </span>
        </div>
        <div class="wd-bars">
          ${wdTotals
            .map((v, i) => {
              const hPct = v > 0 ? Math.max(12, Math.round((v / wdMax) * 100)) : 8;
              const share = Math.round((v / wdTotalSafe) * 100);
              const isPeak = i === topWd && v > 0;
              const isWknd = i >= 5;
              return `<div class="wd-col ${isPeak ? 'is-peak' : ''} ${isWknd ? 'is-wknd' : ''}" data-tip="${wdNames[i]} · 交互 ${v.toLocaleString()} 次 · 占比 ${share}%" data-tip-color="${isPeak ? '#3de066' : isWknd ? '#fb923c' : '#38bdf8'}">
                <span class="wd-val">${share}%</span>
                <div class="wd-track"><div class="wd-fill" style="height:${hPct}%"></div></div>
                <span class="wd-lbl">${wdNames[i]}</span>
              </div>`;
            })
            .join('')}
        </div>
      </div>
    </section>
  `;
}

export function renderModelsSection(data, { state }) {
  const models = Array.isArray(data.models) ? data.models : [];
  if (!models.length) return '';
  const sortKey = state.modelSort || 'fresh';
  const sorted = [...models].sort((a, b) => Number(b[sortKey] || 0) - Number(a[sortKey] || 0));
  const maxVal = Math.max(1, Number(sorted[0][sortKey] || 1));
  const topList = sorted.slice(0, 10);
  const restList = sorted.slice(10);
  const restCalls = restList.reduce((acc, m) => acc + Number(m.calls || 0), 0);

  return `
    <section class="surface">
      <div class="section-head">
        <div class="sec-title-line">
          <h2 class="section-title">${uiIcon('orbit', 17)} <span>主力模型</span></h2>
          <span class="sec-chip">${models.length}</span>
        </div>
        <div class="range-switch" role="tablist" aria-label="模型排序">
          <button type="button" class="range-btn icon-tab ${sortKey === 'fresh' ? 'active' : ''}" data-model-sort="fresh" title="按净耗排序">${uiIcon('output', 11)} <span>净耗</span></button>
          <button type="button" class="range-btn icon-tab ${sortKey === 'calls' ? 'active' : ''}" data-model-sort="calls" title="按调用次数排序">${uiIcon('bolt', 11)} <span>调用</span></button>
        </div>
      </div>
      <div class="model-list visual-models">
        ${topList
          .map((m) => {
            const val = Number(m[sortKey] || 0);
            const barW = Math.max(5, Math.round(Math.pow(val / maxVal, 0.52) * 100));
            const brand = getModelBrandSpec(m.model);
            const cachePct = Number(m.cacheHitRate || 0);
            const cacheColor = cachePct >= 90 ? '#3de066' : cachePct >= 70 ? '#38bdf8' : '#fb923c';
            const fullTip = `${m.displayName || m.model} · 占比 ${m.sharePct}% · 缓存 ${cachePct}% · 调用 ${(m.calls || 0).toLocaleString()} · 输出 ${fmtNum(m.output)}`;
            return `<div class="model-row-vis" data-tip="${escapeHtml(fullTip)}" data-tip-color="${brand.color}">
              <div class="model-logo-cell">
                ${renderModelLogo(m.model, 28, true)}
              </div>
              <span class="model-vis-name">${escapeHtml(m.displayName || m.model)}</span>
              <div class="model-bar-cell">
                <div class="model-vis-track">
                  <div class="model-vis-fill" style="width:${barW}%;background:linear-gradient(90deg, ${brand.grad[0]}, ${brand.grad[1]})"></div>
                </div>
              </div>
              <strong class="model-share-num" style="color:${brand.color}">${m.sharePct}%</strong>
              <div class="model-gauges">
                <span class="ring-metric" title="缓存命中率 ${cachePct}%">
                  ${renderMiniRingSvg(cachePct, cacheColor, 18)}
                  <span>${Math.round(cachePct)}%</span>
                </span>
                <span class="ic-num" title="调用次数 ${(m.calls || 0).toLocaleString()}">${uiIcon('bolt', 11)} ${fmtNum(m.calls)}</span>
                <span class="ic-num" title="生成输出 ${fmtNum(m.output)}">${uiIcon('output', 11)} ${fmtNum(m.output)}</span>
              </div>
            </div>`;
          })
          .join('')}
      </div>
      ${
        restList.length
          ? `<div class="models-more">+${restList.length} · ${uiIcon('bolt', 11)} ${restCalls.toLocaleString()}</div>`
          : ''
      }
    </section>
  `;
}
