import {planet} from '../visual/observatory.js';
// Real-Time Conversation Monitor, Multi-Dimensional Ranking & Interactive Birth-to-Now Curve Cockpit
import { escapeHtml, fmtNum, isModuleRevealed } from '../utils/format.js';
import { uiIcon, renderEyeBtn, renderModelLogo, getModelBrandSpec } from '../visual/icons.js';
import { fmtBirthDateTime, fmtElapsedShort, fmtRelAge, renderSessionCurveSvg, renderSparklineSvg } from '../visual/live_curve_chart.js';

const LENSES = [
  ['cum', 'trend', '累计走势'],
  ['ctx', 'activity', '窗水位'],
];

const stMeta = (rs, bg) =>
  rs === 'running' ? { cls: 'is-running', lbl: bg ? '运行+后台' : '正在运行', col: '#3de066' } :
  rs === 'cancelling' ? { cls: 'is-warn', lbl: '中止中', col: '#fbbf24' } :
  rs === 'waiting' ? { cls: 'is-warn', lbl: '待确认', col: '#38bdf8' } :
  bg ? { cls: 'is-bg', lbl: '后台任务', col: '#38bdf8' } :
  { cls: 'is-idle', lbl: '近期活跃', col: '#64748b' };

const UNIFIED_CTX_CEILING = 512_000;
const LIVE_PAGE_SIZE = 6;

function normCtxPct(ctxCur, fallbackPct = 0) {
  const cur = Number(ctxCur || 0);
  if (cur > 0) return Math.round((cur / UNIFIED_CTX_CEILING) * 1000) / 10;
  return Number(fallbackPct || 0);
}

// Bespoke 3D graphical micro-gauges for the 4 telemetry KPI pods
function renderKpiRing3D(pct = 0) {
  const p = Math.max(0, Math.min(100, Number(pct || 0)));
  const r = 14, circ = 2 * Math.PI * r, off = circ * (1 - p / 100);
  return `<svg class="lk-gauge" viewBox="0 0 40 40" width="38" height="38" aria-hidden="true">
    <ellipse cx="20" cy="35" rx="13" ry="2.6" fill="#3de066" opacity=".18"/>
    <circle cx="20" cy="19" r="${r}" fill="none" stroke="rgba(148,163,184,.16)" stroke-width="4.2"/>
    <circle cx="20" cy="19" r="${r}" fill="none" stroke="#3de066" stroke-width="5.5" opacity=".16" stroke-dasharray="${circ.toFixed(1)}" stroke-dashoffset="${off.toFixed(1)}" transform="rotate(-90 20 19)" stroke-linecap="round"/>
    <circle cx="20" cy="19" r="${r}" fill="none" stroke="#3de066" stroke-width="3.2" stroke-dasharray="${circ.toFixed(1)}" stroke-dashoffset="${off.toFixed(1)}" transform="rotate(-90 20 19)" stroke-linecap="round"/>
    <circle cx="20" cy="19" r="5" fill="#3de066" opacity=".24"/>
    <circle cx="20" cy="19" r="2.4" fill="#a7f3d0"/>
  </svg>`;
}

function renderKpiTach3D(cur = 0, peak = 1) {
  const ratio = Math.max(0.06, Math.min(1, Number(cur || 0) / Math.max(1, Number(peak || 1))));
  const ang = -Math.PI + ratio * Math.PI;
  const nx = 20 + Math.cos(ang) * 11.5, ny = 25 + Math.sin(ang) * 11.5;
  const arcLen = Math.PI * 14, off = arcLen * (1 - ratio);
  return `<svg class="lk-gauge" viewBox="0 0 40 36" width="38" height="34" aria-hidden="true">
    <ellipse cx="20" cy="32" rx="14" ry="2.4" fill="#fbbf24" opacity=".18"/>
    <path d="M 6 25 A 14 14 0 0 1 34 25" fill="none" stroke="rgba(148,163,184,.18)" stroke-width="4" stroke-linecap="round"/>
    <path d="M 6 25 A 14 14 0 0 1 34 25" fill="none" stroke="#fbbf24" stroke-width="6" opacity=".18" stroke-dasharray="${arcLen.toFixed(1)}" stroke-dashoffset="${off.toFixed(1)}" stroke-linecap="round"/>
    <path d="M 6 25 A 14 14 0 0 1 34 25" fill="none" stroke="#fbbf24" stroke-width="3" stroke-dasharray="${arcLen.toFixed(1)}" stroke-dashoffset="${off.toFixed(1)}" stroke-linecap="round"/>
    <line x1="20" y1="25" x2="${nx.toFixed(1)}" y2="${ny.toFixed(1)}" stroke="#fef3c7" stroke-width="2" stroke-linecap="round"/>
    <circle cx="20" cy="25" r="3.2" fill="#fbbf24" stroke="#081426" stroke-width="1.2"/>
  </svg>`;
}

function renderKpiTank3D(pct = 0) {
  const p = Math.max(4, Math.min(100, Number(pct || 0)));
  const col = p >= 82 ? '#fb7185' : p >= 62 ? '#fbbf24' : '#38bdf8';
  const topY = 7, botY = 31, maxH = botY - topY, fh = Math.max(3, (p / 100) * maxH), ly = botY - fh;
  return `<svg class="lk-gauge" viewBox="0 0 36 40" width="34" height="38" aria-hidden="true">
    <ellipse cx="18" cy="35.5" rx="12" ry="2.6" fill="${col}" opacity=".22"/>
    <path d="M 8 7 L 8 31 A 10 3.6 0 0 0 28 31 L 28 7 Z" fill="rgba(15,31,56,.52)" stroke="rgba(148,163,184,.28)" stroke-width="1"/>
    <path d="M 8.6 ${ly.toFixed(1)} L 8.6 31 A 9.4 3.3 0 0 0 27.4 31 L 27.4 ${ly.toFixed(1)} Z" fill="${col}" opacity=".68"/>
    <ellipse cx="18" cy="${ly.toFixed(1)}" rx="9.4" ry="3.2" fill="${col}" stroke="#e0f2fe" stroke-width=".85" opacity=".95"/>
    <ellipse cx="18" cy="7" rx="10" ry="3.5" fill="rgba(226,232,240,.08)" stroke="rgba(186,230,253,.42)" stroke-width=".9"/>
    <line x1="11.5" y1="10" x2="11.5" y2="29" stroke="#ffffff" stroke-width="1.3" stroke-linecap="round" opacity=".32"/>
    <line x1="25.5" y1="11.8" x2="29.5" y2="11.8" stroke="#fb923c" stroke-width="1.2" opacity=".8"/>
  </svg>`;
}

function renderKpiVault3D(estUsd = 0, savedUsd = 0) {
  const est = Math.max(0, Number(estUsd || 0)), sav = Math.max(0, Number(savedUsd || 0));
  const saveFrac = est + sav > 0 ? sav / (est + sav) : 0.85;
  const stacks = Math.max(2, Math.min(5, Math.round(2 + saveFrac * 3)));
  const discs = Array.from({ length: stacks }, (_, i) => {
    const y = 30 - i * 4.6;
    const isTop = i === stacks - 1;
    return `<ellipse cx="19" cy="${y + 1.5}" rx="11" ry="3.4" fill="#059669" opacity=".72"/><ellipse cx="19" cy="${y}" rx="11" ry="3.4" fill="${isTop ? '#6ee7b7' : '#34d399'}" stroke="#d1fae5" stroke-width=".65"/>`;
  }).join('');
  return `<svg class="lk-gauge" viewBox="0 0 38 38" width="36" height="36" aria-hidden="true">
    <ellipse cx="19" cy="34" rx="13" ry="2.6" fill="#34d399" opacity=".2"/>
    ${discs}
  </svg>`;
}

function resolveLiveViewState(data, state) {
  const live = data?.liveSessions || {};
  const counts = live.counts || { running: 0, bgTasks: 0, today: 0, total: 0 };
  const rawSessions = Array.isArray(live.sessions) ? live.sessions : [];
  const reqScope = state.liveScope === 'running' ? 'running' : 'recent';
  const sortBy = state.liveSort === 'fresh' ? 'fresh' : 'recent';
  const excludeArchived = Boolean(state.liveExcludeArchived);
  const now = Number(live.serverTime || Date.now() / 1000);
  const lcById = new Map(
    (Array.isArray(data?.convIndex) ? data.convIndex : []).map((c) => [c.id, c.lifecycle || 'active'])
  );

  let sessions = reqScope === 'running'
    ? rawSessions.filter((s) => s.runState && s.runState !== 'idle')
    : [...rawSessions];

  if (excludeArchived) {
    sessions = sessions.filter((s) => {
      const isRun = Boolean(s.runState && s.runState !== 'idle');
      const lc = s.lifecycle || lcById.get(s.id) || 'active';
      return isRun || lc === 'active';
    });
  }

  if (sortBy === 'fresh') {
    sessions.sort((a, b) => Number(b.fresh || 0) - Number(a.fresh || 0) || Number(b.lastTs || 0) - Number(a.lastTs || 0));
  } else {
    sessions.sort((a, b) => {
      const aRun = a.runState && a.runState !== 'idle' ? 1 : 0;
      const bRun = b.runState && b.runState !== 'idle' ? 1 : 0;
      if (aRun !== bRun) return bRun - aRun;
      return Number(b.lastTs || 0) - Number(a.lastTs || 0) || Number(b.fresh || 0) - Number(a.fresh || 0);
    });
  }

  const selId = state.liveSelectedId || live.selectedId || sessions[0]?.id || '';
  const allConvPool = Array.isArray(data?.convIndex) && data.convIndex.length ? data.convIndex : (Array.isArray(data?.topConvs) ? data.topConvs : []);
  const selRow = sessions.find((s) => s.id === selId) || allConvPool.find((c) => c.id === selId) || null;
  const linkedFromBattle = Boolean(selId && !sessions.some((s) => s.id === selId));
  const curve = state.liveZoomCurve?.id === selId
    ? state.liveZoomCurve
    : live.selectedCurve?.id === selId
      ? live.selectedCurve
      : state.liveCurveCache?.[selId] || null;
  const isLoadingCurve = Boolean(selId && !curve && state.liveCurveLoadingId === selId);
  const cmpId = state.liveCompareId && state.liveCompareId !== selId ? state.liveCompareId : '';
  const cmpCurve = cmpId ? state.liveCurveCache?.[cmpId] || null : null;
  const runCnt = Number(counts.running || 0);
  const pollOn = state.livePollEnabled !== false;
  const revealed = isModuleRevealed(state, 'sec-live');
  const totalPages = Math.max(1, Math.ceil(sessions.length / LIVE_PAGE_SIZE));
  const pageIdx = Math.max(0, Math.min(totalPages - 1, Number(state.livePage || 0)));
  const pageStart = pageIdx * LIVE_PAGE_SIZE;
  const shownSessions = sessions.slice(pageStart, pageStart + LIVE_PAGE_SIZE);

  return {
    live,
    counts,
    sessions,
    shownSessions,
    lcById,
    reqScope,
    sortBy,
    excludeArchived,
    pageIdx,
    pageStart,
    totalPages,
    now,
    selId,
    selRow,
    linkedFromBattle,
    curve,
    isLoadingCurve,
    cmpId,
    cmpCurve,
    runCnt,
    pollOn,
    revealed,
  };
}

export function renderLiveStageHtml(data, state, pre = null) {
  const { sessions, selId, selRow, linkedFromBattle, curve, isLoadingCurve, cmpCurve, revealed } = pre || resolveLiveViewState(data, state);
  let stageHtml = isLoadingCurve
    ? `<div class="empty-mini">正在加载「${escapeHtml(revealed ? (selRow?.title || selId.slice(0, 8)) : '所选战局')}」的诞生至当前 Token 曲线…</div>`
    : selId && selRow
      ? `<div class="empty-mini">「${escapeHtml(revealed ? (selRow.title || selId.slice(0, 8)) : '所选战局')}」暂无逐轮实时轨迹（可能为早期已删对话），可双击上方行星查看历史汇总</div>`
      : '<div class="empty-mini">点击左侧任意对话或上方行星，查看实时 Token 消耗曲线</div>';
  if (curve) {
    const lens = state.liveLens === 'ctx' ? 'ctx' : 'cum';
    const isRun = curve.runState === 'running' || selRow?.runState === 'running';
    const st = stMeta(curve.runState || selRow?.runState || 'idle', curve.hasBgTask || selRow?.hasBgTask);
    const cr = renderSessionCurveSvg(curve, { chartId: 'live-main-curve', lens, axisMode: 'seq', cumMetric: 'cf', includeSubagents: true, isRunning: isRun, compact: true, zoomRange: state.liveZoomRange, focusTurnId: state.liveFocusTurnId || 0, replayFrac: state.liveReplayFrac, compareCurve: cmpCurve, maskPrivate: !revealed });
    const zi = cr.zoomInfo || { isZoomed: false, zLo: 0, zHi: 1, pct: 100 };
    const topP = Array.isArray(curve.topPrompts) ? curve.topPrompts.slice(0, 3) : [];
    const selIdx = Math.max(0, sessions.findIndex((x) => x.id === selId));
    const stageWs = revealed ? (curve.workspace || selRow?.workspace || '默认工作区') : '保密工作区';
    const stageTitle = revealed ? (curve.title || selRow?.title || curve.id) : `保密对话 #${selIdx + 1}`;
    const stageCtxPct = normCtxPct(curve.ctxCurrent, curve.ctxPct);
    const estUsdVal = Number(curve.estUsd ?? selRow?.estUsd ?? 0);
    const savedUsdVal = Number(curve.savedUsd || 0);
    const rateVal = Number(curve.liveRatePerMin || curve.avgRatePerMin || 0);
    const peakRateVal = Number(curve.peakRatePerMin || 0);
    const kpis = [
      ['累计净消耗', 'accent', '#3de066', `<span data-num-key="live-fresh" data-num-val="${Number(curve.totalFresh || 0)}" data-num-fmt="fmtNum">${fmtNum(curve.totalFresh)}</span>`, `缓存命中 ${curve.cacheHitRate || 0}%`, renderKpiRing3D(curve.cacheHitRate || 0)],
      ['活跃燃速', 'amber', '#fbbf24', `<span data-num-key="live-rate" data-num-val="${rateVal}" data-num-fmt="fmtNum">${fmtNum(rateVal)}</span><small>/m</small>`, `峰 ${fmtNum(peakRateVal)}/m`, renderKpiTach3D(rateVal, peakRateVal)],
      ['上下文水位 (512k)', 'sky', stageCtxPct >= 82 ? '#fb7185' : stageCtxPct >= 62 ? '#fbbf24' : '#38bdf8', `<span data-num-key="live-ctx" data-num-val="${Number(curve.ctxCurrent || 0)}" data-num-fmt="fmtNum">${fmtNum(curve.ctxCurrent || 0)}</span> <small>${stageCtxPct}%</small>`, `${curve.ctxExpansion || 1}× 膨胀`, renderKpiTank3D(stageCtxPct)],
      ['等效费用', '', '#34d399', `<span data-num-key="live-usd" data-num-val="${estUsdVal}" data-num-fmt="usd2">$${estUsdVal.toFixed(2)}</span>`, `省 $${savedUsdVal.toFixed(1)}`, renderKpiVault3D(estUsdVal, savedUsdVal)],
    ];

    stageHtml = `
      <div class="live-stage-head">
        <div class="live-stage-title-wrap">
          <div class="live-stage-badges">
            ${curve.id?`<button type="button" class="sec-chip planet-chip" data-locate-planet="${escapeHtml(curve.id)}" title="返回星图并定位这颗行星">↑ ${planet(curve.id).name}</button>`:''}
            <span class="live-status-pill ${st.cls}"><i class="live-dot ${st.cls}"></i>${st.lbl}</span>
            ${linkedFromBattle ? '<span class="sec-chip accent">⇄ 星图联动</span>' : ''}
            <span class="sec-chip">${uiIcon('folder', 11)} ${escapeHtml(stageWs)}</span>
            <span class="sec-chip">${fmtBirthDateTime(curve.birthTs)} · +${fmtElapsedShort(curve.elapsedSec)}</span>
          </div>
          <h3 class="live-stage-title">${escapeHtml(stageTitle)}</h3>
        </div>
        ${curve.id ? `<button type="button" class="mini-jump live-detail-btn" data-conv-id="${escapeHtml(curve.id)}" title="打开单场完整解剖">${uiIcon('activity', 12)} <span>解剖</span></button>` : ''}
      </div>
      <div class="live-kpi-row">${kpis.map(([k, cls, glowCol, v, sub, gauge]) => `<div class="live-kpi is-pod3d" style="--lk-col:${glowCol}"><div class="lk-body"><div class="lk-k">${k}</div><div class="lk-v ${cls}">${v}</div><div class="lk-sub">${sub}</div></div><div class="lk-vis">${gauge}</div></div>`).join('')}</div>
      <div class="curve-card is-holo3d">
        <canvas class="live-holo-canvas" data-live-holo="1" data-lens="${lens}" data-live-run="${isRun ? '1' : '0'}" aria-hidden="true"></canvas>
        <div class="curve-toolbar is-inline-bar">
          <div class="range-switch" data-seg-id="live-lens" role="tablist">${LENSES.map(([id, ico, lbl]) => `<button type="button" class="range-btn icon-tab ${lens === id ? 'active' : ''}" role="tab" aria-selected="${lens === id ? 'true' : 'false'}" data-live-lens="${id}">${uiIcon(ico, 11)} <span>${lbl}</span></button>`).join('')}</div>
          <div class="zoom-pill-grp">
            <button type="button" class="mini-jump" id="btn-curve-zoom-in" aria-label="放大曲线" ${zi.pct<=5?'disabled':''}>＋</button>
            <button type="button" class="mini-jump" id="btn-curve-zoom-out" aria-label="缩小曲线" ${!zi.isZoomed?'disabled':''}>－</button>
            ${zi.isZoomed ? `<button type="button" class="mini-jump active" id="btn-curve-zoom-reset">${zi.pct}% ↺</button>` : ''}
            <button type="button" class="mini-jump icon-tab ${state.liveReplayActive ? 'active' : ''}" id="btn-curve-replay" title="从诞生 0 点重放消耗增长">${uiIcon('play', 10)} <span>${state.liveReplayActive?'停止':'回放'}</span></button>
          </div>
        </div>
        <div class="curve-hud" data-curve-hud="${cr.chartId}">${cr.hudHtml}</div>
        ${cr.html}
      </div>
      ${topP.length ? `<div class="surge-prompts-box is-compact"><div class="spb-list is-3col">${topP.map((tp, i) => `<button type="button" class="spb-chip ${Number(state.liveFocusTurnId || 0) === Number(tp.id) ? 'active' : ''}" data-focus-turn="${tp.id}" data-turn-s0="${tp.startStep}" data-turn-s1="${tp.endStep}" title="🔥 高耗 Prompt #${i + 1} · 点击聚焦曲线"><span class="spb-rank">#${i + 1}</span><span class="spb-txt">${escapeHtml(revealed ? tp.prompt : `高耗指令 #${i + 1}`)}</span><strong class="spb-val">${fmtNum(tp.fresh)}</strong></button>`).join('')}</div>${state.liveFocusTurnId ? '<button type="button" class="mini-jump" id="btn-clear-turn-focus">取消</button>' : ''}</div>` : ''}`;
  }
  return stageHtml;
}

export function renderLiveInner(data, state) {
  const view = resolveLiveViewState(data, state);
  const {
    live,
    sessions,
    shownSessions,
    lcById,
    reqScope,
    sortBy,
    excludeArchived,
    pageIdx,
    pageStart,
    totalPages,
    now,
    selId,
    cmpId,
    curve,
    runCnt,
    pollOn,
    revealed,
  } = view;

  const listHtml = shownSessions.length ? shownSessions.map((s, idx) => {
    const absIdx = pageStart + idx;
    const isSel = s.id === selId, isCmp = s.id === cmpId, st = stMeta(s.runState, s.hasBgTask), br = getModelBrandSpec(s.topModel);
    const isActive = Boolean(s.runState && s.runState !== 'idle');
    const spCol = s.runState === 'running' ? '#3de066' : br.color;
    const cachedCurve = (s.id === selId && curve) ? curve : state.liveCurveCache?.[s.id];
    const effCtxCur = cachedCurve && cachedCurve.ctxCurrent != null ? cachedCurve.ctxCurrent : s.ctxCurrent;
    const pctVal = normCtxPct(effCtxCur, s.ctxPct);
    const fill = Math.max(2, Math.min(100, pctVal));
    const sTitle = revealed ? s.title : `保密对话 #${absIdx + 1}`;
    const sWs = revealed ? (s.workspace || '默认工作区') : '保密工作区';
    const lc = s.lifecycle || lcById.get(s.id) || 'active';
    const statusBadge = isActive
      ? `<span class="live-run-tag ${st.cls}">${st.lbl}</span>`
      : lc === 'archived'
        ? '<span class="eng-life-tag is-arch">归档</span>'
        : lc === 'deleted'
          ? '<span class="eng-life-tag is-del">已删</span>'
          : '';
    const rankTag = sortBy === 'fresh' ? `<span class="live-rank-tag">#${absIdx + 1}</span>` : '';
    const rowAria = `${sTitle} · 净耗 ${fmtNum(s.fresh)} · 512k 水位 ${pctVal}%`;
    return `<div class="live-row is-pod-row ${isSel ? 'is-selected' : ''} ${isCmp ? 'is-compare' : ''} ${st.cls}" style="--row-col:${spCol}" data-live-select="${escapeHtml(s.id)}" tabindex="0" role="button" aria-label="${escapeHtml(rowAria)}">
      <span class="live-dot ${st.cls}"></span>${renderModelLogo(s.topModel, 24, true)}
      <div class="live-row-main">
        <div class="live-row-top"><span class="live-row-title">${rankTag}${statusBadge}${escapeHtml(sTitle)}</span><strong class="live-row-val accent">${escapeHtml(fmtNum(s.fresh || 0))}</strong></div>
        <div class="live-row-meta"><span class="live-row-ws">${escapeHtml(sWs)}</span><span>· ${fmtRelAge(s.lastTs, now)}</span><span class="live-ctx-pct-tag">${pctVal}%</span>${s.subConvsCount > 0 ? `<span class="live-sub-tag">+${s.subConvsCount}</span>` : ''}</div>
        <div class="live-ctx-mini"><span class="live-ctx-fill ${fill >= 80 ? 'is-hot' : fill >= 60 ? 'is-warm' : ''}" style="width:${fill}%"></span></div>
      </div>
      <div class="live-row-right">${renderSparklineSvg(s.sparkCum, spCol, s.runState === 'running')}</div>
    </div>`;
  }).join('') : `<div class="empty-mini">${reqScope === 'running' ? '当前暂无运行中的对话，可切回「近期」查看' : excludeArchived ? '当前未归档列表为空，可取消「排除归档」查看全部' : '暂无对话记录'}</div>`;

  const pagerHtml = totalPages > 1
    ? `<div class="live-pager" role="navigation" aria-label="对话列表分页">
        <button type="button" class="live-page-btn" data-live-page="${Math.max(0, pageIdx - 1)}" ${pageIdx <= 0 ? 'disabled' : ''}>${uiIcon('chevL', 12)}<span>上一页</span></button>
        <span class="live-page-info"><strong>${pageIdx + 1}</strong> / ${totalPages} · 共 ${sessions.length} 场</span>
        <button type="button" class="live-page-btn" data-live-page="${Math.min(totalPages - 1, pageIdx + 1)}" ${pageIdx >= totalPages - 1 ? 'disabled' : ''}><span>下一页</span>${uiIcon('chevR', 12)}</button>
      </div>`
    : '';

  const stageHtml = renderLiveStageHtml(data, state, view);

  return `
    <div class="section-head">
      <div class="sec-title-line">
        <h2 class="section-title">${uiIcon('activity', 16)} <span>实时对话与 Token 曲线</span></h2>
        ${renderEyeBtn('sec-live', revealed, '实时标题、工作区与指令')}
        <span class="live-count-pill ${runCnt > 0 ? 'is-active' : ''}" title="${live.connected ? '已实时连接 Antigravity Language Server' : '本地日志回退模式'}"><i class="live-dot ${runCnt > 0 ? 'is-running' : 'is-idle'}"></i>${runCnt > 0 ? `${runCnt} 场运行中` : '空闲待命'}</span>
      </div>
      <div class="head-controls">
        <button type="button" class="mini-jump ${pollOn ? 'active' : ''}" id="btn-live-poll" title="开关 8 秒自动同步"><span class="poll-dot ${pollOn ? 'on' : ''}"></span><span>LIVE</span></button>
        <button type="button" class="mini-jump ${excludeArchived ? 'active' : ''}" id="btn-live-no-arch" aria-pressed="${excludeArchived ? 'true' : 'false'}" title="${excludeArchived ? '当前已隐藏归档对话，点击恢复显示' : '点击排除所有已归档对话，仅看现存活跃对话'}"><span>排除归档</span></button>
        <div class="range-switch" data-seg-id="live-sort" role="tablist" aria-label="排序方式">${[['recent', '按近期'], ['fresh', '按 Token']].map(([sk, lbl]) => `<button type="button" class="range-btn ${sortBy === sk ? 'active' : ''}" role="tab" aria-selected="${sortBy === sk ? 'true' : 'false'}" data-live-sort="${sk}">${escapeHtml(lbl)}</button>`).join('')}</div>
        <div class="range-switch" data-seg-id="live-scope" role="tablist" aria-label="范围筛选">${[['recent', '近期'], ['running', `仅运行(${runCnt})`]].map(([sid, lbl]) => `<button type="button" class="range-btn ${reqScope === sid ? 'active' : ''}" role="tab" aria-selected="${reqScope === sid ? 'true' : 'false'}" data-live-scope="${sid}">${escapeHtml(lbl)}</button>`).join('')}</div>
      </div>
    </div>
    <div class="live-split${shownSessions.length < 5 ? ' is-short' : ''}"><div class="live-queue-wrap"><div class="live-queue">${listHtml}</div>${pagerHtml}</div><div class="live-stage">${stageHtml}</div></div>`;
}

export function renderLiveSection(data, state) {
  return `<section class="surface live-cockpit battle-deck-bottom" id="sec-live" data-mod-id="sec-live">${renderLiveInner(data, state)}</section>`;
}
