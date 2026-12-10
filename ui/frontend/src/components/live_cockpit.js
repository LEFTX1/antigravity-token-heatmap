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

export function renderLiveInner(data, state) {
  const live = data?.liveSessions || {};
  const counts = live.counts || { running: 0, bgTasks: 0, today: 0, total: 0 };
  const sessions = Array.isArray(live.sessions) ? live.sessions : [];
  const reqScope = state.liveScope === 'recent' ? 'recent' : 'running';
  const now = Number(live.serverTime || Date.now() / 1000);

  const selId = state.liveSelectedId && sessions.some((s) => s.id === state.liveSelectedId) ? state.liveSelectedId : live.selectedId || sessions[0]?.id || '';
  const selRow = sessions.find((s) => s.id === selId) || null;
  const curve = state.liveZoomCurve?.id === selId ? state.liveZoomCurve : live.selectedCurve?.id === selId ? live.selectedCurve : state.liveCurveCache?.[selId] || null;
  const cmpId = state.liveCompareId && state.liveCompareId !== selId ? state.liveCompareId : '';
  const cmpCurve = cmpId ? state.liveCurveCache?.[cmpId] || null : null;
  const cmpRow = cmpId ? sessions.find((s) => s.id === cmpId) || null : null;
  const runCnt = Number(counts.running || 0);
  const pollOn = state.livePollEnabled !== false;
  const revealed = isModuleRevealed(state, 'sec-live');

  const shownSessions = sessions.slice(0, 8);
  const listHtml = shownSessions.length ? shownSessions.map((s, idx) => {
    const isSel = s.id === selId, isCmp = s.id === cmpId, st = stMeta(s.runState, s.hasBgTask), br = getModelBrandSpec(s.topModel);
    const spCol = s.runState === 'running' ? '#3de066' : br.color;
    const fill = Math.max(2, Math.min(100, Number(s.ctxPct || 0)));
    const sTitle = revealed ? s.title : `保密对话 #${idx + 1}`;
    const sWs = revealed ? (s.workspace || '默认工作区') : '保密工作区';
    const tip = `${sTitle} · 净耗 ${fmtNum(s.fresh)} · 水位 ${s.ctxPct}%`;
    return `<div class="live-row ${isSel ? 'is-selected' : ''} ${isCmp ? 'is-compare' : ''} ${st.cls}" data-live-select="${escapeHtml(s.id)}" tabindex="0" role="button" data-tip="${escapeHtml(tip)}" data-tip-color="${st.col}">
      <span class="live-dot ${st.cls}" title="${st.lbl}"></span>${renderModelLogo(s.topModel, 24, true)}
      <div class="live-row-main">
        <div class="live-row-top"><span class="live-row-title">${escapeHtml(sTitle)}</span><strong class="live-row-val accent">${escapeHtml(fmtNum(s.fresh || 0))}</strong></div>
        <div class="live-row-meta"><span class="live-row-ws">${escapeHtml(sWs)}</span><span>· ${fmtRelAge(s.lastTs, now)}</span>${s.subConvsCount > 0 ? `<span class="live-sub-tag">+${s.subConvsCount}</span>` : ''}</div>
        <div class="live-ctx-mini"><span class="live-ctx-fill ${fill >= 80 ? 'is-hot' : fill >= 60 ? 'is-warm' : ''}" style="width:${fill}%"></span></div>
      </div>
      <div class="live-row-right">${renderSparklineSvg(s.sparkCum, spCol, s.runState === 'running')}</div>
    </div>`;
  }).join('') : `<div class="empty-mini">暂无对话记录</div>`;

  let stageHtml = '<div class="empty-mini">点击左侧任意对话，查看实时 Token 消耗曲线</div>';
  if (curve) {
    const lens = state.liveLens === 'ctx' ? 'ctx' : 'cum';
    const isRun = curve.runState === 'running' || selRow?.runState === 'running';
    const st = stMeta(curve.runState || selRow?.runState || 'idle', curve.hasBgTask || selRow?.hasBgTask);
    const cr = renderSessionCurveSvg(curve, { chartId: 'live-main-curve', lens, axisMode: 'seq', cumMetric: 'cf', includeSubagents: true, isRunning: isRun, zoomRange: state.liveZoomRange, focusTurnId: state.liveFocusTurnId || 0, replayFrac: state.liveReplayFrac, compareCurve: cmpCurve, maskPrivate: !revealed });
    const zi = cr.zoomInfo || { isZoomed: false, zLo: 0, zHi: 1, pct: 100 };
    const topP = Array.isArray(curve.topPrompts) ? curve.topPrompts.slice(0, 3) : [];
    const selIdx = Math.max(0, shownSessions.findIndex((x) => x.id === selId));
    const stageWs = revealed ? (curve.workspace || selRow?.workspace || '默认工作区') : '保密工作区';
    const stageTitle = revealed ? (curve.title || selRow?.title || curve.id) : `保密对话 #${selIdx + 1}`;
    const kpis = [
      ['累计净消耗', 'accent', `<span data-num-key="live-fresh" data-num-val="${Number(curve.totalFresh || 0)}" data-num-fmt="fmtNum">${fmtNum(curve.totalFresh)}</span>`, `缓存命中 ${curve.cacheHitRate || 0}%`],
      ['活跃燃速', 'amber', `<span data-num-key="live-rate" data-num-val="${Number(curve.liveRatePerMin || curve.avgRatePerMin || 0)}" data-num-fmt="fmtNum">${fmtNum(curve.liveRatePerMin || curve.avgRatePerMin || 0)}</span><small>/m</small>`, `峰 ${fmtNum(curve.peakRatePerMin || 0)}/m`],
      ['上下文水位', 'sky', `<span data-num-key="live-ctx" data-num-val="${Number(curve.ctxCurrent || 0)}" data-num-fmt="fmtNum">${fmtNum(curve.ctxCurrent || 0)}</span> <small>${curve.ctxPct || 0}%</small>`, `${curve.ctxExpansion || 1}× 膨胀`],
      ['等效费用', '', `<span data-num-key="live-usd" data-num-val="${Number(curve.estUsd ?? selRow?.estUsd ?? 0)}" data-num-fmt="usd2">$${Number(curve.estUsd ?? selRow?.estUsd ?? 0).toFixed(2)}</span>`, `省 $${Number(curve.savedUsd || 0).toFixed(1)}`],
    ];

    stageHtml = `
      <div class="live-stage-head">
        <div class="live-stage-title-wrap">
          <div class="live-stage-badges">
            <span class="live-status-pill ${st.cls}"><i class="live-dot ${st.cls}"></i>${st.lbl}</span>
            <span class="sec-chip">${uiIcon('folder', 11)} ${escapeHtml(stageWs)}</span>
            <span class="sec-chip">${fmtBirthDateTime(curve.birthTs)} · +${fmtElapsedShort(curve.elapsedSec)}</span>
          </div>
          <h3 class="live-stage-title">${escapeHtml(stageTitle)}</h3>
        </div>
        ${curve.id ? `<button type="button" class="mini-jump live-detail-btn" data-conv-id="${escapeHtml(curve.id)}" title="打开单场完整解剖">${uiIcon('activity', 12)} <span>解剖</span></button>` : ''}
      </div>
      <div class="live-kpi-row">${kpis.map(([k, cls, v, sub]) => `<div class="live-kpi"><div class="lk-k">${k}</div><div class="lk-v ${cls}">${v}</div><div class="lk-sub">${sub}</div></div>`).join('')}</div>
      <div class="curve-toolbar">
        <div class="range-switch" data-seg-id="live-lens" role="tablist">${LENSES.map(([id, ico, lbl]) => `<button type="button" class="range-btn icon-tab ${lens === id ? 'active' : ''}" role="tab" aria-selected="${lens === id ? 'true' : 'false'}" data-live-lens="${id}">${uiIcon(ico, 11)} <span>${lbl}</span></button>`).join('')}</div>
        <div class="zoom-pill-grp">
          ${zi.isZoomed ? `<button type="button" class="mini-jump active" id="btn-curve-zoom-reset">${zi.pct}% ↺</button>` : ''}
          <button type="button" class="mini-jump icon-tab ${state.liveReplayActive ? 'active' : ''}" id="btn-curve-replay" title="从诞生 0 点重放消耗增长">${uiIcon('play', 10)} <span>回放</span></button>
        </div>
      </div>
      <div class="curve-card">
        <div class="curve-hud" data-curve-hud="${cr.chartId}">${cr.hudHtml}</div>
        ${cr.html}
      </div>
      ${topP.length ? `<div class="surge-prompts-box"><div class="spb-head"><span>🔥 高耗 Prompt 定位</span>${state.liveFocusTurnId ? '<button type="button" class="mini-jump" id="btn-clear-turn-focus">取消</button>' : ''}</div><div class="spb-list">${topP.map((tp, i) => `<button type="button" class="spb-chip ${Number(state.liveFocusTurnId || 0) === Number(tp.id) ? 'active' : ''}" data-focus-turn="${tp.id}" data-turn-s0="${tp.startStep}" data-turn-s1="${tp.endStep}"><span class="spb-rank">#${i + 1}</span><span class="spb-txt">${escapeHtml(revealed ? tp.prompt : `高耗指令 #${i + 1}`)}</span><strong class="spb-val">${fmtNum(tp.fresh)}</strong></button>`).join('')}</div></div>` : ''}`;
  }

  return `
    <div class="section-head">
      <div class="sec-title-line">
        <h2 class="section-title">${uiIcon('activity', 16)} <span>实时对话与 Token 曲线</span></h2>
        ${renderEyeBtn('sec-live', revealed, '实时标题、工作区与指令')}
        <span class="live-count-pill ${runCnt > 0 ? 'is-active' : ''}" title="${live.connected ? '已实时连接 Antigravity Language Server' : '本地日志回退模式'}"><i class="live-dot ${runCnt > 0 ? 'is-running' : 'is-idle'}"></i>${runCnt > 0 ? `${runCnt} 场运行中` : '空闲待命'}</span>
      </div>
      <div class="head-controls">
        <button type="button" class="mini-jump ${pollOn ? 'active' : ''}" id="btn-live-poll" title="开关 3 秒自动同步"><span class="poll-dot ${pollOn ? 'on' : ''}"></span><span>LIVE</span></button>
        <div class="range-switch" data-seg-id="live-scope" role="tablist">${[['running', `运行(${runCnt})`], ['recent', '近期']].map(([sid, lbl]) => `<button type="button" class="range-btn ${reqScope === sid ? 'active' : ''}" role="tab" aria-selected="${reqScope === sid ? 'true' : 'false'}" data-live-scope="${sid}">${escapeHtml(lbl)}</button>`).join('')}</div>
      </div>
    </div>
    <div class="live-split"><div class="live-queue">${listHtml}</div><div class="live-stage">${stageHtml}</div></div>`;
}

export function renderLiveSection(data, state) {
  return `<section class="surface live-cockpit" id="sec-live" data-mod-id="sec-live">${renderLiveInner(data, state)}</section>`;
}
