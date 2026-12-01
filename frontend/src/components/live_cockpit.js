// Real-Time Conversation Monitor, Multi-Dimensional Ranking & Interactive Birth-to-Now Curve Cockpit
import { escapeHtml, fmtNum } from '../utils/format.js';
import { uiIcon, renderModelLogo, getModelBrandSpec } from '../visual/icons.js';
import { fmtBirthDateTime, fmtElapsedShort, fmtRelAge, renderSessionCurveSvg, renderSparklineSvg } from '../visual/live_curve_chart.js';

const SORTS = [
  ['fresh', 'output', '净消耗', '新输入+输出净耗排序'],
  ['rate', 'fire', '燃速', '实时燃烧速率(Tokens/分)'],
  ['ctx', 'activity', '窗水位', '上下文填充比例(%)'],
  ['surge', 'peak', '爆发', '单轮指令最高爆发峰值'],
  ['usd', 'dollar', '等效$', '等效API价值($)'],
  ['calls', 'bolt', '轮次', '模型交互步数'],
  ['recent', 'clock', '最新', '最近活跃时间'],
];
const LENSES = [
  ['cum', 'trend', '累计', '诞生0点起累计消耗'],
  ['ctx', 'activity', '水位', '上下文与压缩锯齿'],
  ['step', 'bars', '脉冲', '单步输入+输出柱'],
  ['rate', 'fire', '燃速', '燃速与累计费用'],
];

const stMeta = (rs, bg) =>
  rs === 'running' ? { cls: 'is-running', lbl: bg ? '运行+后台' : '正在运行', col: '#3de066' } :
  rs === 'cancelling' ? { cls: 'is-warn', lbl: '中止中', col: '#fbbf24' } :
  rs === 'waiting' ? { cls: 'is-warn', lbl: '待确认', col: '#38bdf8' } :
  bg ? { cls: 'is-bg', lbl: '后台任务', col: '#38bdf8' } :
  { cls: 'is-idle', lbl: '已归档', col: '#64748b' };

const sortMetricTxt = (s, sb) =>
  sb === 'rate' ? `${fmtNum(s.burnRatePerMin || 0)}/m` :
  sb === 'ctx' ? `${s.ctxPct || 0}% · ${fmtNum(s.ctxCurrent || 0)}` :
  sb === 'surge' ? `🔥 ${fmtNum(s.maxSurge || 0)}` :
  sb === 'usd' ? `$${Number(s.estUsd || 0).toFixed(2)}` :
  sb === 'calls' ? `${Number(s.calls || 0).toLocaleString()} 轮` :
  sb === 'recent' ? fmtRelAge(s.lastTs) : fmtNum(s.fresh || 0);

export function renderLiveInner(data, state) {
  const live = data?.liveSessions || {};
  const counts = live.counts || { running: 0, bgTasks: 0, today: 0, total: 0 };
  const sessions = Array.isArray(live.sessions) ? live.sessions : [];
  const reqScope = state.liveScope || live.requestedScope || 'running';
  const effScope = live.effectiveScope || reqScope;
  const sortBy = state.liveSortBy || live.sortBy || 'fresh';
  const sortDir = state.liveSortDir || live.sortDir || 'desc';
  const incSub = state.liveIncludeSubagents !== false;
  const pinRun = state.livePinRunning !== false;
  const query = state.liveQuery || '';
  const now = Number(live.serverTime || Date.now() / 1000);

  const selId = state.liveSelectedId && sessions.some((s) => s.id === state.liveSelectedId) ? state.liveSelectedId : live.selectedId || sessions[0]?.id || '';
  const selRow = sessions.find((s) => s.id === selId) || null;
  const curve = state.liveZoomCurve?.id === selId ? state.liveZoomCurve : live.selectedCurve?.id === selId ? live.selectedCurve : state.liveCurveCache?.[selId] || null;
  const cmpId = state.liveCompareId && state.liveCompareId !== selId ? state.liveCompareId : '';
  const cmpCurve = cmpId ? state.liveCurveCache?.[cmpId] || null : null;
  const cmpRow = cmpId ? sessions.find((s) => s.id === cmpId) || null : null;
  const runCnt = Number(counts.running || 0);
  const pollOn = state.livePollEnabled !== false;

  const listHtml = sessions.length ? sessions.map((s) => {
    const isSel = s.id === selId, isCmp = s.id === cmpId, st = stMeta(s.runState, s.hasBgTask), br = getModelBrandSpec(s.topModel);
    const spCol = s.runState === 'running' ? '#3de066' : sortBy === 'ctx' ? '#38bdf8' : sortBy === 'surge' ? '#fb7185' : br.color;
    const fill = Math.max(2, Math.min(100, Number(s.ctxPct || 0)));
    const tip = `${s.title} · 净耗 ${fmtNum(s.fresh)} · 燃速 ${fmtNum(s.burnRatePerMin || 0)}/m · 爆发 ${fmtNum(s.maxSurge || 0)} · 水位 ${s.ctxPct}%`;
    return `<div class="live-row ${isSel ? 'is-selected' : ''} ${isCmp ? 'is-compare' : ''} ${st.cls}" data-live-select="${escapeHtml(s.id)}" tabindex="0" role="button" data-tip="${escapeHtml(tip)}" data-tip-color="${st.col}">
      <span class="live-dot ${st.cls}" title="${st.lbl}"></span>${renderModelLogo(s.topModel, 24, true)}
      <div class="live-row-main">
        <div class="live-row-top"><span class="live-row-title">${escapeHtml(s.title)}</span><strong class="live-row-val ${sortBy === 'ctx' ? 'sky' : sortBy === 'rate' ? 'amber' : sortBy === 'surge' ? 'rose' : 'accent'}">${escapeHtml(sortMetricTxt(s, sortBy))}</strong></div>
        <div class="live-row-meta"><span class="live-row-ws">${escapeHtml(s.workspace || '默认工作区')}</span><span>· ${fmtRelAge(s.lastTs, now)}</span>${s.subConvsCount > 0 ? `<span class="live-sub-tag">+${s.subConvsCount}子</span>` : ''}</div>
        <div class="live-ctx-mini"><span class="live-ctx-fill ${fill >= 80 ? 'is-hot' : fill >= 60 ? 'is-warm' : ''}" style="width:${fill}%"></span></div>
      </div>
      <div class="live-row-right">${renderSparklineSvg(sortBy === 'ctx' ? s.sparkCtx : s.sparkCum, spCol, s.runState === 'running')}${!isSel ? `<button type="button" class="live-cmp-btn ${isCmp ? 'active' : ''}" data-live-compare="${escapeHtml(s.id)}" title="${isCmp ? '取消叠加对比' : '与当前曲线叠加对比'}">⚖</button>` : ''}</div>
    </div>`;
  }).join('') : `<div class="empty-mini">${query ? `未找到匹配「${escapeHtml(query)}」的对话` : '当前范围暂无对话记录'}</div>`;

  let stageHtml = '<div class="empty-mini">点击左侧任意对话，查看从诞生之初开始的实时 Token 消耗曲线</div>';
  if (curve) {
    const lens = state.liveLens || 'cum', axisMode = state.liveAxisMode || 'seq', cm = state.liveCumMetric || 'cf';
    const isRun = curve.runState === 'running' || selRow?.runState === 'running';
    const st = stMeta(curve.runState || selRow?.runState || 'idle', curve.hasBgTask || selRow?.hasBgTask);
    const cr = renderSessionCurveSvg(curve, { chartId: 'live-main-curve', lens, axisMode, cumMetric: cm, includeSubagents: incSub, isRunning: isRun, zoomRange: state.liveZoomRange, focusTurnId: state.liveFocusTurnId || 0, replayFrac: state.liveReplayFrac, compareCurve: cmpCurve });
    const zi = cr.zoomInfo || { isZoomed: false, zLo: 0, zHi: 1, pct: 100 };
    const topP = Array.isArray(curve.topPrompts) ? curve.topPrompts.slice(0, 4) : [];
    const grps = Array.isArray(curve.tokenGroups) ? curve.tokenGroups.slice(0, 4) : [];
    const kpis = [
      ['累计净消耗', 'accent', fmtNum(incSub ? curve.totalFresh : curve.mainFresh), curve.hasSubagents ? `主 ${fmtNum(curve.mainFresh)} + 子 ${fmtNum(curve.subFresh)}` : `缓存命中 ${curve.cacheHitRate || 0}%`],
      ['活跃燃速', 'amber', `${fmtNum(curve.liveRatePerMin || curve.avgRatePerMin || 0)}<small>/m</small>`, `均 ${fmtNum(curve.avgRatePerMin || 0)}/m · 峰 ${fmtNum(curve.peakRatePerMin || 0)}/m`],
      ['上下文水位', 'sky', `${fmtNum(curve.ctxCurrent || 0)} <small>${curve.ctxPct || 0}%</small>`, `初始 ${fmtNum(curve.ctxBirth || 0)} · ${curve.ctxExpansion || 1}× 膨胀`],
      ['等效费用', '', `$${Number(curve.estUsd ?? selRow?.estUsd ?? 0).toFixed(2)}`, `省 $${Number(curve.savedUsd || 0).toFixed(1)} · ${curve.checkpoints || 0}压`],
    ];

    stageHtml = `
      <div class="live-stage-head">
        <div class="live-stage-title-wrap">
          <div class="live-stage-badges">
            <span class="live-status-pill ${st.cls}"><i class="live-dot ${st.cls}"></i>${st.lbl}</span>
            <span class="sec-chip">${uiIcon('folder', 11)} ${escapeHtml(curve.workspace || selRow?.workspace || '默认工作区')}</span>
            <span class="sec-chip">诞生 ${fmtBirthDateTime(curve.birthTs)} · +${fmtElapsedShort(curve.elapsedSec)}</span>
            ${curve.etaCompactionMin ? `<span class="sec-chip amber" title="按当前增长速度推算距满窗压缩时间">⏳ ~${curve.etaCompactionMin}m 压缩</span>` : ''}
            ${cmpRow ? `<span class="sec-chip cmp">⚖ 对比: ${escapeHtml(cmpRow.title.slice(0, 12))} <button type="button" class="cmp-clear-btn" data-live-compare="${escapeHtml(cmpId)}">×</button></span>` : ''}
          </div>
          <h3 class="live-stage-title">${escapeHtml(curve.title || selRow?.title || curve.id)}</h3>
        </div>
        ${curve.id ? `<button type="button" class="mini-jump live-detail-btn" data-conv-id="${escapeHtml(curve.id)}" title="打开单场完整解剖">${uiIcon('activity', 12)} <span>解剖</span></button>` : ''}
      </div>
      <div class="live-kpi-row">${kpis.map(([k, cls, v, sub]) => `<div class="live-kpi"><div class="lk-k">${k}</div><div class="lk-v ${cls}">${v}</div><div class="lk-sub">${sub}</div></div>`).join('')}</div>
      <div class="curve-toolbar">
        <div class="range-switch" role="tablist">${LENSES.map(([id, ico, lbl, tip]) => `<button type="button" class="range-btn icon-tab ${lens === id ? 'active' : ''}" data-live-lens="${id}" title="${escapeHtml(tip)}">${uiIcon(ico, 11)} <span>${lbl}</span></button>`).join('')}</div>
        <div class="curve-right-ctrls">
          ${lens === 'cum' ? `<div class="range-switch">${[['cf', '净耗'], ['co', '输出'], ['ct', '吞吐']].map(([m, l]) => `<button type="button" class="range-btn ${cm === m ? 'active' : ''}" data-live-cmetric="${m}">${l}</button>`).join('')}</div>` : ''}
          <div class="range-switch"><button type="button" class="range-btn ${axisMode === 'seq' ? 'active' : ''}" data-live-axis="seq">序列</button><button type="button" class="range-btn ${axisMode === 'time' ? 'active' : ''}" data-live-axis="time">时间</button></div>
          <div class="zoom-pill-grp">
            <button type="button" class="mini-jump icon-only" id="btn-curve-zoom-in" title="放大 (也可滚轮/框选)">+</button>
            <button type="button" class="mini-jump icon-only" id="btn-curve-zoom-out" title="缩小" ${!zi.isZoomed ? 'disabled' : ''}>−</button>
            ${zi.isZoomed ? `<button type="button" class="mini-jump active" id="btn-curve-zoom-reset" title="重置全量视图">${zi.pct}% ↺</button>` : ''}
            <button type="button" class="mini-jump icon-tab ${state.liveReplayActive ? 'active' : ''}" id="btn-curve-replay" title="从诞生 0 点重放消耗增长">${uiIcon('play', 10)} <span>回放</span></button>
          </div>
        </div>
      </div>
      <div class="curve-card">
        <div class="curve-hud" data-curve-hud="${cr.chartId}">${cr.hudHtml}</div>
        ${cr.html}
        <div class="zoom-minimap"><div class="zm-track"><div class="zm-win" style="left:${(zi.zLo * 100).toFixed(1)}%;width:${Math.max(4, (zi.zHi - zi.zLo) * 100).toFixed(1)}%"></div></div><span class="zm-hint">${zi.isZoomed ? `#${zi.startStep}–#${zi.endStep} · 拖拽平移/双击重置` : '滚轮或框选放大 · 悬停◆看触发指令'}</span></div>
        <div class="curve-legend"><span><i class="cl-dot origin"></i>诞生初始线(0)</span><span><i class="cl-dot surge"></i>急升拐点◆</span>${lens === 'ctx' && curve.ctxBirth ? `<span><i class="cl-dot sky"></i>首轮(${fmtNum(curve.ctxBirth)})</span>` : ''}${curve.checkpoints ? `<span><i class="cl-dot purple"></i>压缩(${curve.checkpoints})</span>` : ''}${lens === 'cum' && incSub && curve.hasSubagents ? '<span><i class="cl-dot teal"></i>虚=主/实=+子</span>' : ''}${cmpRow ? '<span><i class="cl-dot cmp"></i>粉虚=对比</span>' : ''}${isRun ? '<span><i class="cl-dot live"></i>实时</span>' : ''}</div>
      </div>
      ${topP.length ? `<div class="surge-prompts-box"><div class="spb-head"><span>🔥 高耗 Prompt 定位（点击放大该段）</span>${state.liveFocusTurnId ? '<button type="button" class="mini-jump" id="btn-clear-turn-focus">取消</button>' : ''}</div><div class="spb-list">${topP.map((tp, i) => `<button type="button" class="spb-chip ${Number(state.liveFocusTurnId || 0) === Number(tp.id) ? 'active' : ''}" data-focus-turn="${tp.id}" data-turn-s0="${tp.startStep}" data-turn-s1="${tp.endStep}" data-tip="${escapeHtml(`第${tp.id}轮：${tp.prompt} · ${fmtNum(tp.fresh)} (${tp.sharePct}% · ${tp.steps}步 · ${fmtNum(tp.ratePerMin)}/m)`)}" data-tip-color="#fb7185"><span class="spb-rank">#${i + 1}</span><span class="spb-txt">${escapeHtml(tp.prompt)}</span><strong class="spb-val">${fmtNum(tp.fresh)}</strong><small>${tp.sharePct}%</small></button>`).join('')}</div></div>` : ''}
      ${grps.length ? `<div class="live-ctx-groups"><span class="lcg-lbl">实时窗构成</span>${grps.map((g) => `<span class="sec-chip">${escapeHtml(g.name)} <b>${fmtNum(g.tokens)}</b></span>`).join('')}</div>` : ''}`;
  }

  return `
    <div class="section-head">
      <div class="sec-title-line">
        <h2 class="section-title">${uiIcon('activity', 16)} <span>实时对话与 Token 曲线</span></h2>
        <span class="live-count-pill ${runCnt > 0 ? 'is-active' : ''}" title="${live.connected ? '已实时连接 Antigravity Language Server' : '本地日志回退模式'}"><i class="live-dot ${runCnt > 0 ? 'is-running' : 'is-idle'}"></i>${runCnt > 0 ? `${runCnt} 场运行中` : '空闲待命'}</span>
        ${counts.bgTasks > 0 ? `<span class="sec-chip">${counts.bgTasks} 后台任务</span>` : ''}
      </div>
      <div class="head-controls">
        <button type="button" class="mini-jump ${pollOn ? 'active' : ''}" id="btn-live-poll" title="开关 3 秒自动实时同步"><span class="poll-dot ${pollOn ? 'on' : ''}"></span><span>${pollOn ? 'LIVE 3s' : '已暂停'}</span></button>
        <button type="button" class="mini-jump icon-only" id="btn-live-sync" title="立即同步">${uiIcon('refresh', 12)}</button>
        <div class="range-switch" role="tablist">${[['running', `运行中(${runCnt})`], ['today', `今日(${counts.today || 0})`], ['recent', '近期'], ['all', `全部(${counts.total || 0})`]].map(([sid, lbl]) => `<button type="button" class="range-btn ${reqScope === sid ? 'active' : ''}" data-live-scope="${sid}">${escapeHtml(lbl)}</button>`).join('')}</div>
      </div>
    </div>
    <div class="live-toolbar">
      <div class="live-sort-group"><span class="live-tool-lbl">排序</span><div class="live-sort-pills">${SORTS.map(([sk, ico, lbl, tip]) => `<button type="button" class="mini-jump icon-tab ${sortBy === sk ? 'active' : ''}" data-live-sort="${sk}" title="${escapeHtml(tip)}">${uiIcon(ico, 11)} <span>${lbl}</span></button>`).join('')}</div><button type="button" class="mini-jump" id="btn-live-dir" title="切换降序/升序">${sortDir === 'asc' ? '↑ 升序' : '↓ 降序'}</button></div>
      <div class="live-filter-group"><button type="button" class="mini-jump ${incSub ? 'active' : ''}" id="btn-live-sub" title="归集派生子代理 Token">+子代理</button>${effScope !== 'running' ? `<button type="button" class="mini-jump ${pinRun ? 'active' : ''}" id="btn-live-pin" title="将运行中对话置顶">运行置顶</button>` : ''}<input type="text" id="live-filter-input" class="live-filter-input" value="${escapeHtml(query)}" placeholder="筛标题/工作区…" autocomplete="off" /></div>
    </div>
    ${reqScope === 'running' && runCnt === 0 && sessions.length > 0 ? '<div class="live-hint-strip">当前暂无运行中对话，已智能展示近期活跃曲线（启动新对话将自动聚焦）</div>' : ''}
    <div class="live-split"><div class="live-queue">${listHtml}</div><div class="live-stage">${stageHtml}</div></div>`;
}

export function renderLiveSection(data, state) {
  return `<section class="surface live-cockpit" id="sec-live">${renderLiveInner(data, state)}</section>`;
}
