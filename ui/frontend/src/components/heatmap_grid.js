import { buildContinuousScale, getSpectrumCss, interpolatePalette } from '../utils/color_scale.js';
import { escapeHtml, fmtNum, parseLocalDate, formatDateKey, getShowcaseMedals, resolveHallRank, isModuleRevealed } from '../utils/format.js';
import { uiIcon, renderEyeBtn, renderGammaCurveSvg, renderTierGemSvg } from '../visual/icons.js';
import { renderMedalSvg } from '../visual/medal_art.js';
import { renderMedalCatArt, MEDAL_CAT_META } from '../visual/illustrations.js';

/** 热力图指标维度：综合 = 输入 + 输出（净耗），吞吐 = 输入 + 缓存复用 + 输出。 */
export const HEATMAP_METRICS = [
  { id: 'fresh', label: '综合', desc: '输入 + 输出（净耗）' },
  { id: 'input', label: '输入', desc: '新输入 Token（不含缓存复用）' },
  { id: 'output', label: '输出', desc: '生成输出 Token' },
  { id: 'total', label: '吞吐', desc: '输入 + 缓存复用 + 输出' },
];

export function normalizeHeatmapMetric(m) {
  return HEATMAP_METRICS.some((x) => x.id === m) ? m : 'fresh';
}

export function applyLiveGranularityDom(data, metric, gVal) {
  const isLight = document.documentElement.dataset.theme === 'light';
  const scale = buildContinuousScale(data.days || {}, metric, gVal);
  document.querySelectorAll('.sq[data-val]').forEach((el) => {
    const val = Number(el.getAttribute('data-val') || 0);
    if (val > 0) {
      const c = scale.colorFor(val, isLight);
      el.style.background = c.bg;
      el.style.borderColor = c.border;
      el.style.color = c.fg;
      el.style.boxShadow = c.glow || '';
    }
  });
  document.querySelectorAll('.legend-tick-lbl[data-tick-idx]').forEach((el) => {
    const idx = Number(el.getAttribute('data-tick-idx'));
    if (scale.ticks[idx]) el.textContent = scale.ticks[idx].label;
  });
  const badge = document.getElementById('gran-mode-badge');
  if (badge) badge.innerHTML = `${renderGammaCurveSvg(scale.gamma)}<span>γ${scale.gamma}</span>`;
  const resetBtn = document.getElementById('btn-gran-reset');
  if (resetBtn) resetBtn.style.display = scale.granularity !== 50 ? '' : 'none';
}

export function buildWeekMatrix(data, mode = 'auto') {
  const daysMap = data.days || {};
  const todayDt = parseLocalDate(data.today || formatDateKey(new Date()));
  const firstDt = parseLocalDate(data.firstDate || data.today || formatDateKey(new Date()));

  const endDt = new Date(todayDt);
  endDt.setDate(endDt.getDate() + (6 - endDt.getDay()));

  const firstMonthStart = new Date(firstDt.getFullYear(), firstDt.getMonth(), 1);
  const autoStartDt = new Date(firstMonthStart);
  autoStartDt.setDate(autoStartDt.getDate() - autoStartDt.getDay());
  const rawAutoWeeks = Math.max(4, Math.round((endDt - autoStartDt) / 86400000 + 1) / 7);
  const wdays = Number(data.windowDays || 0);
  const autoWeeks = wdays === 7 ? 4 : wdays === 30 ? 6 : Math.min(53, Math.round(rawAutoWeeks));

  let targetWeeks = autoWeeks;
  if (mode === '3m') targetWeeks = 13;
  else if (mode === '6m') targetWeeks = 26;
  else if (mode === '1y') targetWeeks = 53;

  const startDt = new Date(endDt);
  startDt.setDate(startDt.getDate() - (targetWeeks * 7 - 1));

  const weeks = [];
  const cursor = new Date(startDt);
  for (let w = 0; w < targetWeeks; w++) {
    const col = [];
    for (let r = 0; r < 7; r++) {
      const key = formatDateKey(cursor);
      const isFuture = cursor > todayDt;
      col.push({
        key,
        dayNum: cursor.getDate(),
        month: cursor.getMonth(),
        isFuture,
        info: daysMap[key] || null,
      });
      cursor.setDate(cursor.getDate() + 1);
    }
    weeks.push(col);
  }
  return { weeks, targetWeeks, autoWeeks };
}

export function computeMonthLabels(weeks) {
  return weeks.map((col, idx) => {
    const firstOfMonth = col.find((c) => !c.isFuture && c.dayNum === 1);
    if (firstOfMonth) return `${firstOfMonth.month + 1}月`;
    if (idx === 0) {
      const nextHasFirst = weeks[1]?.some((c) => !c.isFuture && c.dayNum === 1);
      if (nextHasFirst) return '';
      const ref = col.find((c) => !c.isFuture);
      return ref ? `${ref.month + 1}月` : '';
    }
    return '';
  });
}

export function buildDayStripInnerHtml(data, selectedKey, revealed = false, metric = 'fresh', intradayOpen = false) {
  const activeMetric = normalizeHeatmapMetric(metric);
  const pillCls = (id) => `stat-pill${activeMetric === id ? ' accent' : ''}`;
  const daysMap = data.days || {};
  const intradayBtn = `<button type="button" class="mini-jump ${intradayOpen ? 'is-active' : ''}" data-toggle-intraday="1" title="切换查看当日 24 小时日内热力分布">${uiIcon('clock', 11)} ${intradayOpen ? '收起日内' : '日内 24H'}</button>`;
  const close = '<button type="button" class="mini-jump" data-close-day>收起详情 ↑</button>';
  const selectedDay = daysMap[selectedKey] || null;
  const dayWeekdays = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
  const selWeekday = selectedKey ? dayWeekdays[parseLocalDate(selectedKey).getDay()] : '';
  const peakDate = data.peakDay && data.peakDay.date;
  const maxConvFresh =
    selectedDay && selectedDay.topConvs && selectedDay.topConvs.length
      ? Math.max(1, ...selectedDay.topConvs.map((tc) => Number(tc.fresh || 0)))
      : 1;

  if (!selectedDay) {
    return `<div class="day-strip-top"><span class="muted">${escapeHtml(selectedKey)} ${selWeekday} · 0</span><div class="day-jump-btns">${intradayBtn}${close}</div></div>`;
  }
  return `<div class="day-strip-top"><div class="day-strip-date"><strong>${escapeHtml(selectedDay.date)}</strong><span class="sec-chip">${selWeekday}</span><span class="ic-num" title="交互次数">${uiIcon('bolt', 11)} ${Number(selectedDay.calls||0).toLocaleString()} 次</span><span class="ic-num" title="对话数">${uiIcon('chat', 11)} ${selectedDay.convs??0} 场</span></div><div class="day-jump-btns">${intradayBtn}${close}${peakDate && selectedKey !== peakDate ? `<button type="button" class="mini-jump icon-only" data-day="${escapeHtml(peakDate)}" title="跳到巅峰日">${uiIcon('peak', 12)}</button>` : ''}${data.lastDate && selectedKey !== data.lastDate ? `<button type="button" class="mini-jump icon-only" data-day="${escapeHtml(data.lastDate)}" title="跳到今日">${uiIcon('calendar', 12)}</button>` : ''}</div></div><div class="day-strip-pills"><span class="${pillCls('fresh')}" title="综合 = 输入 + 输出">${uiIcon('bolt', 11)} ${fmtNum(selectedDay.fresh)} <em class="pill-k">综合</em></span><span class="${pillCls('input')}" title="新输入（不含缓存复用）">${uiIcon('download', 11)} ${fmtNum(selectedDay.input)} <em class="pill-k">输入</em></span><span class="${pillCls('output')}" title="生成输出">${uiIcon('output', 11)} ${fmtNum(selectedDay.output)} <em class="pill-k">输出</em></span><span class="${pillCls('total')}" title="吞吐 = 输入 + 缓存复用 + 输出">${uiIcon('throughput', 11)} ${fmtNum(selectedDay.total)} <em class="pill-k">吞吐</em></span><span class="stat-pill" title="缓存复用">${uiIcon('cache', 11)} ${fmtNum(selectedDay.cache)} <em class="pill-k">缓存</em></span></div>${selectedDay.topConvs && selectedDay.topConvs.length ? `<div class="day-convs">${selectedDay.topConvs.slice(0, 4).map((tc, idx) => { const pct = Math.max(6, Math.round((Number(tc.fresh || 0) / maxConvFresh) * 100)); const canInspect = Boolean(tc.id && data.convDetails?.[tc.id]); const dispTitle = revealed ? tc.title : `保密对话 #${idx + 1}`; return `<div class="day-conv-item ${canInspect ? 'is-clickable' : ''}" ${canInspect ? `data-conv-id="${escapeHtml(tc.id)}" tabindex="0" role="button" data-tip="点击透视本场对话模型与上下文明细" data-tip-color="#38bdf8"` : ''}><div class="day-conv-row"><span class="day-conv-name"><span class="idx">#${idx + 1}</span> ${escapeHtml(dispTitle)}</span><span class="day-conv-val"><span class="ic-num">${uiIcon('output', 10)} ${fmtNum(tc.fresh)}</span> <span class="ic-num">${uiIcon('bolt', 10)} ${tc.calls} 轮</span></span></div><div class="day-conv-track"><div class="day-conv-fill" style="width:${pct}%"></div></div></div>`; }).join('')}</div>` : ''}`;
}

function normalizeHourly24(arr) {
  return Array.from({ length: 24 }, (_, i) => Math.max(0, Number(arr?.[i] || 0)));
}

function pickHourlySeries(src, metric) {
  if (!src) return new Array(24).fill(0);
  const key = metric === 'input'
    ? 'hourlyInput'
    : metric === 'output'
      ? 'hourlyOutput'
      : metric === 'total'
        ? 'hourlyTotal'
        : 'hourlyFresh';
  if (Array.isArray(src[key]) && src[key].length === 24) return normalizeHourly24(src[key]);
  if (Array.isArray(src.hourlyFresh) && src.hourlyFresh.length === 24) return normalizeHourly24(src.hourlyFresh);
  return new Array(24).fill(0);
}

function renderIntradayHeatmapHtml(data, { state, metric, isLight }) {
  const metricObj = HEATMAP_METRICS.find((x) => x.id === metric) || HEATMAP_METRICS[0];
  const metricLabel = metricObj.label;
  const chrono = data.chronotype || {};
  const selectedKey = state.selectedDate || null;
  const selectedDay = selectedKey ? (data.days?.[selectedKey] || null) : null;
  const hasSelectedDay = Boolean(selectedKey);
  const hasDayHourly = Boolean(
    selectedDay && Array.isArray(selectedDay.hourlyCalls) && selectedDay.hourlyCalls.length === 24
  );
  const wantDay = hasSelectedDay && state.intradayScope !== 'all';
  const usingDay = wantDay && hasDayHourly;
  const staleBackendFallback = wantDay && Boolean(selectedDay) && !hasDayHourly;

  const src = usingDay ? selectedDay : (wantDay && !selectedDay ? null : chrono);
  const calls = src ? normalizeHourly24(src.hourlyCalls) : new Array(24).fill(0);
  const fresh = src ? normalizeHourly24(src.hourlyFresh) : new Array(24).fill(0);
  const vals = src ? pickHourlySeries(src, metric) : new Array(24).fill(0);

  const hasValSignal = vals.some((v) => v > 0);
  const series = hasValSignal ? vals : calls;
  const maxVal = Math.max(1, ...series);
  const totalVal = series.reduce((a, b) => a + b, 0);
  const callsTotal = calls.reduce((a, b) => a + b, 0);

  let peakHr = -1;
  let peakV = -1;
  for (let h = 0; h < 24; h++) {
    const score = series[h] > 0 ? series[h] : calls[h];
    if (score > peakV && (series[h] > 0 || calls[h] > 0)) {
      peakV = score;
      peakHr = h;
    }
  }
  const defaultHr = peakHr >= 0 ? peakHr : 0;
  const focusHr = state.intradayHour !== null && state.intradayHour !== undefined ? state.intradayHour : defaultHr;
  const activeHours = series.filter((v, h) => v > 0 || calls[h] > 0).length;

  const dayWeekdays = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
  const selWeekday = selectedKey ? dayWeekdays[parseLocalDate(selectedKey).getDay()] : '';

  let titleHtml = '';
  if (usingDay) {
    titleHtml = `<strong>${escapeHtml(selectedKey)}</strong><span class="sec-chip">${selWeekday}</span><span class="id-sub">当日 24H</span>`;
  } else if (wantDay && !selectedDay) {
    titleHtml = `<strong>${escapeHtml(selectedKey)}</strong><span class="sec-chip">${selWeekday}</span><span class="id-sub">当日无活跃记录</span>`;
  } else {
    titleHtml = `<strong>${escapeHtml(chrono.title || '24H 昼夜节律')}</strong><span class="id-sub">全周期汇总</span>`;
  }

  const pctDenom = Math.max(1, totalVal || callsTotal);
  const calcPeriod = (from, to) => {
    let s = 0;
    let best = from;
    let bestV = -1;
    for (let h = from; h < to; h++) {
      const v = totalVal > 0 ? series[h] : calls[h];
      s += v;
      if (v > bestV) {
        bestV = v;
        best = h;
      }
    }
    return {
      pct: (totalVal || callsTotal) > 0 ? Number(((s / pctDenom) * 100).toFixed(1)) : 0,
      peak: best,
    };
  };

  const periods = [
    { idx: 0, ico: 'moon', lbl: '凌晨', range: '00–05', col: '#a3e635', ...calcPeriod(0, 6) },
    { idx: 1, ico: 'sunrise', lbl: '上午', range: '06–11', col: '#fbbf24', ...calcPeriod(6, 12) },
    { idx: 2, ico: 'sun', lbl: '下午', range: '12–18', col: '#38bdf8', ...calcPeriod(12, 19) },
    { idx: 3, ico: 'evening', lbl: '夜晚', range: '19–23', col: '#c084fc', ...calcPeriod(19, 24) },
  ];

  const colsHtml = Array.from({ length: 24 }, (_, h) => {
    const val = series[h];
    const metricVal = vals[h];
    const cVal = calls[h];
    const isZero = val <= 0 && cVal <= 0;
    const norm = isZero ? 0 : Math.pow(val / maxVal, 0.62);
    const ratio = isZero ? 0 : 0.08 + 0.92 * norm;
    const barPct = isZero ? 0 : Math.max(8, Math.round((0.10 + 0.90 * Math.pow(val / maxVal, 0.72)) * 100));
    const pal = isZero ? null : interpolatePalette(ratio, isLight);
    const palTop = isZero ? null : interpolatePalette(Math.min(1, ratio + 0.14), isLight);
    const isPeak = h === peakHr;
    const isFocus = h === focusHr;
    const hrStart = String(h).padStart(2, '0');
    const hrEnd = String((h + 1) % 24).padStart(2, '0');
    const valStr = fmtNum(metricVal);
    const callsStr = Number(cVal).toLocaleString();
    const showTick = h % 3 === 0 || isPeak || isFocus;

    const cellStyle = pal
      ? `background:${pal.bg};border-color:${pal.border};${pal.glow ? `box-shadow:${pal.glow};` : ''}`
      : '';
    const fillStyle = pal
      ? `height:${barPct}%;background:linear-gradient(180deg, ${palTop.bg}, ${pal.bg});${isPeak && pal.glow ? `box-shadow:${pal.glow};` : ''}`
      : '';
    const tip = isZero
      ? `${hrStart}:00–${hrEnd}:00 · 无记录`
      : `${hrStart}:00–${hrEnd}:00 · ${metricLabel} ${valStr} · 净耗 ${fmtNum(fresh[h])} · ${callsStr} 次${isPeak ? ' · ★ 峰值时段' : ''}`;

    return `<button type="button" class="id-col${isPeak ? ' is-peak' : ''}${isFocus ? ' is-focus' : ''}${isZero ? ' is-zero' : ''}${h > 0 && h % 6 === 0 ? ' is-q-start' : ''}" data-id-hour="${h}" data-val-str="${escapeHtml(valStr)}" data-metric-lbl="${escapeHtml(metricLabel)}" data-calls-str="${escapeHtml(callsStr)}" data-tip="${escapeHtml(tip)}" data-tip-color="${pal ? escapeHtml(pal.bg) : '#3de066'}" aria-label="${escapeHtml(tip)}">
      <span class="id-bar-track"><span class="id-bar-fill" style="${fillStyle}">${isPeak ? '<i class="id-peak-gem" aria-hidden="true"></i>' : ''}</span></span>
      <span class="id-heat-cell" style="${cellStyle}"></span>
      <span class="id-hr-lbl${showTick ? ' is-tick' : ''}">${showTick ? hrStart : ''}</span>
    </button>`;
  }).join('');

  const fStart = String(focusHr).padStart(2, '0');
  const fEnd = String((focusHr + 1) % 24).padStart(2, '0');
  const scopeSwitchHtml = hasSelectedDay
    ? `<div class="id-scope-switch" role="tablist" aria-label="日内视图范围">
        <button type="button" class="id-scope-btn ${state.intradayScope !== 'all' ? 'active' : ''}" role="tab" aria-selected="${state.intradayScope !== 'all' ? 'true' : 'false'}" data-intraday-scope="day">当日</button>
        <button type="button" class="id-scope-btn ${state.intradayScope === 'all' ? 'active' : ''}" role="tab" aria-selected="${state.intradayScope === 'all' ? 'true' : 'false'}" data-intraday-scope="all">全周期</button>
      </div>`
    : '';
  // Optional Workday vs Weekend 24H punchcard overlay (#53)
  let wdWeHtml = '';
  if (state.intradayCompareWdWe && Array.isArray(data.punchcard) && data.punchcard.length) {
    const wd = new Array(24).fill(0);
    const we = new Array(24).fill(0);
    for (const [d, h, cnt] of data.punchcard) {
      if (h >= 0 && h < 24) {
        if (d >= 5) we[h] += Number(cnt || 0);
        else wd[h] += Number(cnt || 0);
      }
    }
    const mx = Math.max(1, ...wd, ...we);
    const poly = (arr) => arr.map((v, h) => `${(12 + h * 19.5).toFixed(1)},${(52 - (v / mx) * 44).toFixed(1)}`).join(' ');
    wdWeHtml = `<div class="id-wdwe-box"><div class="id-wdwe-head"><span>工作日 vs 周末 24H 叠影对比</span><span><i style="background:#38bdf8"></i>工作日 <i style="background:#fb923c"></i>周末</span></div><svg viewBox="0 0 472 60" class="id-wdwe-svg" role="img" aria-label="工作日与周末24小时对比折线"><polyline points="${poly(wd)}" fill="none" stroke="#38bdf8" stroke-width="2" stroke-linejoin="round"/><polyline points="${poly(we)}" fill="none" stroke="#fb923c" stroke-width="2" stroke-dasharray="4 2" stroke-linejoin="round"/></svg></div>`;
  }

  return `<div class="intraday-panel" data-intraday-panel="1" data-default-hr="${defaultHr}">
    <div class="intraday-head">
      <div class="intraday-title-wrap">
        <span class="id-badge-ico">${uiIcon('clock', 12)}</span>
        <div class="id-title-line">${titleHtml}</div>
        ${peakHr >= 0 ? `<span class="sec-chip accent">${uiIcon('peak', 10)} 峰值 ${String(peakHr).padStart(2, '0')}:00</span>` : ''}
        <span class="sec-chip">${activeHours}/24h</span>
        ${staleBackendFallback ? '<span class="sec-chip" title="重新加载插件会话后即可读取单日 24 小时统计">重开面板可看单日 · 暂示全周期</span>' : ''}
        ${!hasSelectedDay ? '<span class="id-hint">点选上方日历格子可看单日 24H</span>' : ''}
      </div>
      <div class="intraday-right">
        <button type="button" class="mini-jump ${state.intradayCompareWdWe ? 'is-active' : ''}" data-toggle-wdwe="1" title="叠影对比工作日与周末的 24 小时活跃曲线">工/休对比</button>
        ${scopeSwitchHtml}
        <div class="intraday-readout" data-intraday-readout="1">
          <span class="idr-time">${fStart}:00–${fEnd}:00</span>
          ${focusHr === peakHr ? '<span class="idr-pk">峰值</span>' : ''}
          <span class="idr-val">${escapeHtml(fmtNum(vals[focusHr]))} <small>${escapeHtml(metricLabel)}</small></span>
          <span class="idr-calls">${Number(calls[focusHr] || 0).toLocaleString()} 次</span>
        </div>
      </div>
    </div>
    <div class="intraday-grid" role="group" aria-label="24小时日内能量热力分布">${colsHtml}</div>
    ${wdWeHtml}
    <div class="intraday-periods">
      ${periods
        .map(
          (p) => `<button type="button" class="id-period-pill${state.intradayPhase === p.idx ? ' is-active' : ''}" data-id-phase="${p.idx}" data-phase-peak="${p.peak}" style="--ph-col:${p.col}" title="悬停高亮 ${p.lbl} (${p.range})，点击锁定峰值 ${String(p.peak).padStart(2, '0')}:00">
            <span class="idp-top"><span class="idp-ico">${uiIcon(p.ico, 11)}</span><span class="idp-lbl">${p.lbl}</span><small class="idp-rng">${p.range}</small><strong>${p.pct.toFixed(1)}%</strong></span>
            <span class="idp-bar"><i style="width:${p.pct > 0 ? Math.max(4, Math.min(100, p.pct)) : 0}%"></i></span>
          </button>`
        )
        .join('')}
    </div>
  </div>`;
}

export function renderHeatmapSection(data, { state }) {
  const daysMap = data.days || {};
  const metric = normalizeHeatmapMetric(state.heatmapMetric);
  const metricLabel = HEATMAP_METRICS.find((x) => x.id === metric).label;
  const isLight = document.documentElement.dataset.theme === 'light';
  const compareBanner = (() => {
    const cr = state.compareRange;
    if (!Array.isArray(cr) || cr.length !== 2) return '';
    const [a, b] = cr[0] <= cr[1] ? cr : [cr[1], cr[0]];
    let cnt = 0, fr = 0, out = 0, calls = 0;
    for (const [k, d] of Object.entries(daysMap)) {
      if (k >= a && k <= b && d) {
        cnt += 1;
        fr += Number(d.fresh || 0);
        out += Number(d.output || 0);
        calls += Number(d.calls || 0);
      }
    }
    return `<div class="hm-compare-bar"><span>区间对比 <b>${escapeHtml(a)} → ${escapeHtml(b)}</b> · ${cnt} 天 · 净耗 <b>${fmtNum(fr)}</b> · 日均 <b>${fmtNum(Math.round(fr / Math.max(1, cnt)))}</b> · 输出 <b>${fmtNum(out)}</b> · ${calls.toLocaleString()} 轮</span><button type="button" class="mini-jump" data-clear-compare="1">清除对比</button></div>`;
  })();
  const scale = buildContinuousScale(daysMap, metric, state.granularity);
  const mode = state.rangeMode || 'auto';
  const { weeks, targetWeeks, autoWeeks } = buildWeekMatrix(data, mode);
  const selectedKey = state.selectedDate;
  const monthLabels = computeMonthLabels(weeks);
  const monthTotals = {};
  for (const [dk, d] of Object.entries(daysMap)) {
    const mk = String(dk).slice(0, 7);
    if (!monthTotals[mk]) monthTotals[mk] = { fresh: 0, days: 0, calls: 0 };
    monthTotals[mk].fresh += Number(d?.[metric] || 0);
    monthTotals[mk].days += 1;
    monthTotals[mk].calls += Number(d?.calls || 0);
  }
  const monthMetaAt = weeks.map((col) => {
    const ref = col.find((c) => !c.isFuture && c.dayNum === 1) || col.find((c) => !c.isFuture);
    return ref ? monthTotals[ref.key.slice(0, 7)] || null : null;
  });
  const streakLen = Number(data.summary?.currentStreak || 0);
  const todayStr = String(data.today || '');
  const streakDates = new Set();
  if (streakLen > 0 && todayStr) {
    const tDt = parseLocalDate(todayStr);
    for (let i = 0; i < streakLen; i++) {
      const dd = new Date(tDt);
      dd.setDate(dd.getDate() - i);
      const dk = formatDateKey(dd);
      if (daysMap[dk]) streakDates.add(dk);
    }
  }
  const metricOptions = HEATMAP_METRICS.map((x) => [x.id, x.label, x.desc]);
  const rangeOptions = [
    ['auto', `${autoWeeks}W`],
    ...(autoWeeks !== 13 ? [['3m', '3M']] : []),
    ['6m', '半年'],
    ['1y', '全年'],
  ];

  const dayWeekdays = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
  const dowTotals = [0, 0, 0, 0, 0, 0, 0];
  Object.entries(daysMap).forEach(([key,d]) => {
    dowTotals[parseLocalDate(d.date||key).getDay()] += Number(d[metric] || 0);
  });
  const topDow = dowTotals.indexOf(Math.max(...dowTotals));

  const matrixHtml = `
    <div class="heatmap-left">
      <div class="matrix-shell" style="--weeks:${targetWeeks}">
        <div class="matrix-header">
          <div></div>
          ${monthLabels.map((lbl, mi) => {
            const mt = monthMetaAt[mi];
            const mTip = lbl && mt ? `${lbl} · ${metricLabel} ${fmtNum(mt.fresh)} · 活跃 ${mt.days} 天 · ${mt.calls.toLocaleString()} 轮` : '';
            return `<div class="month-lbl"${mTip ? ` data-tip="${escapeHtml(mTip)}"` : ''}>${escapeHtml(lbl)}</div>`;
          }).join('')}
        </div>

        <div class="matrix-body">
          <div class="dow-col">
            <span></span><span>一</span><span></span><span>三</span><span></span><span>五</span><span></span>
          </div>
          ${weeks
            .map(
              (col) => `<div class="week-col">
                ${col
                  .map((c) => {
                    if (c.isFuture) return `<div class="sq future"></div>`;
                    const val = c.info ? Number(c.info[metric] || 0) : 0;
                    const colSpec = val > 0 ? scale.colorFor(val, isLight) : null;
                    const selCls = c.key === selectedKey ? 'selected' : '';
                    const isTodaySq = c.key === todayStr;
                    const isStreakSq = streakDates.has(c.key);
                    const inCmp = Array.isArray(state.compareRange) && state.compareRange.length === 2 &&
                      c.key >= (state.compareRange[0] <= state.compareRange[1] ? state.compareRange[0] : state.compareRange[1]) &&
                      c.key <= (state.compareRange[0] <= state.compareRange[1] ? state.compareRange[1] : state.compareRange[0]);
                    const tip = c.info
                      ? `${c.key}${isTodaySq ? ' (今日)' : ''} · 综合 ${fmtNum(c.info.fresh)} · 输入 ${fmtNum(c.info.input)} · 输出 ${fmtNum(c.info.output)} · 吞吐 ${fmtNum(c.info.total)} · ${c.info.calls}次`
                      : `${c.key} · 无记录`;
                    const inlineStyle = colSpec
                      ? `background:${colSpec.bg};border-color:${colSpec.border};color:${colSpec.fg};${colSpec.glow ? `--sq-glow:${colSpec.glow};` : ''}`
                      : '';
                    return `<button type="button" class="sq ${colSpec ? 'active-sq' : 'lv0'} ${selCls}${isTodaySq ? ' is-today' : ''}${isStreakSq ? ' is-streak' : ''}${inCmp ? ' is-in-compare' : ''}" aria-expanded="${Boolean(selCls)}" data-day="${c.key}" ${
                      val > 0 ? `data-val="${val}"` : ''
                    } ${inlineStyle ? `style="${inlineStyle}"` : ''} data-tip="${escapeHtml(tip)}" data-tip-color="#3de066" data-tip-hint="点击查看明细 · Shift+点击区间对比" aria-label="${escapeHtml(tip)}">${
                      val > 0 ? `<span class="sq-num">${c.dayNum}</span>` : ''
                    }${isTodaySq ? '<i class="sq-today-dot" aria-hidden="true"></i>' : ''}</button>`;
                  })
                  .join('')}
              </div>`
            )
            .join('')}
        </div>
      </div>

      <div class="legend-panel">
        <div class="legend-scale-row">
          <div class="legend-zero" data-tip="无活跃记录 · ${metricLabel} 0">
            <span class="legend-box lv0"></span>
            <span class="legend-label">0</span>
          </div>
          <div class="legend-spectrum-wrap">
            <div class="legend-spectrum-bar" style="background: ${getSpectrumCss(isLight)};">
              <span class="spec-tick" style="left:25%"></span>
              <span class="spec-tick" style="left:50%"></span>
              <span class="spec-tick" style="left:75%"></span>
            </div>
            <div class="legend-tick-labels">
              ${scale.ticks
                .map((tk, i) => `<span class="legend-tick-lbl" data-tick-idx="${i}">${escapeHtml(tk.label)}</span>`)
                .join('')}
            </div>
          </div>
        </div>
        <div class="granularity-row">
          <span class="gran-ico" title="细分低区">${uiIcon('dim', 13)}</span>
          <input type="range" id="heatmap-granularity" class="gran-slider" min="0" max="100" step="1" value="${scale.granularity}" aria-label="热力图色阶颗粒度调节" />
          <span class="gran-ico" title="拉开巅峰">${uiIcon('bright', 13)}</span>
          <span class="gran-badge" id="gran-mode-badge" title="${escapeHtml(scale.modeLabel)} · γ=${scale.gamma}">${renderGammaCurveSvg(scale.gamma)}<span>γ${scale.gamma}</span></span>
          <button type="button" class="mini-jump icon-only" id="btn-gran-reset" title="重置" style="${scale.granularity !== 50 ? '' : 'display:none'}">${uiIcon('undo', 12)}</button>
          <div class="hm-pal-dots" role="group" aria-label="热力图配色方案">
            ${[['aurora', '极光绿', '#15a866'], ['ocean', '冰海蓝', '#0284c7'], ['amber', '熔岩琥珀', '#f59e0b'], ['viridis', 'Viridis 色盲友好', '#21918c']].map(([pk, pl, pc]) => `<button type="button" class="hm-pal-dot${(state.hmPalette || 'aurora') === pk ? ' active' : ''}" data-hm-pal="${pk}" style="--pc:${pc}" title="色阶：${pl}" aria-label="${pl}"></button>`).join('')}
          </div>
        </div>
      </div>
    </div>
  `;

  const revealed = isModuleRevealed(state, 'sec-heatmap');
  const intradayOpen = Boolean(state.intradayOpen);
  const intradayHtml = intradayOpen ? renderIntradayHeatmapHtml(data, { state, metric, isLight }) : '';
  const dayHtml = !selectedKey ? '' : `
    <div class="day-strip">
      ${buildDayStripInnerHtml(data, selectedKey, revealed, metric, intradayOpen)}
      <div class="day-xlink-row">
        <button type="button" class="mini-jump" data-xlink-wt="${escapeHtml(selectedKey)}">${uiIcon('worldTree', 11)} 世界树定格至 ${escapeHtml(selectedKey.slice(5))}</button>
        <button type="button" class="mini-jump" data-xlink-star="${escapeHtml(selectedKey)}">${uiIcon('orbit', 11)} 在星海高亮当日</button>
      </div>
    </div>
  `;

  return `
    <section class="surface" id="sec-heatmap" data-mod-id="sec-heatmap">
      <div class="section-head">
        <div class="sec-title-line">
          <h2 class="section-title">${uiIcon('calendar', 16)} <span>能量热力图</span></h2>
          ${renderEyeBtn('sec-heatmap', revealed, '当日对话标题')}
          <div class="sec-badges">
            <span class="sec-chip">${escapeHtml(data.firstDate.slice(5))} → ${escapeHtml(data.lastDate.slice(5))}</span>
            ${
              Number(data.windowDays || 0) > 0
                ? `<span class="sec-chip">${Number(data.windowDays) === 7 ? '近 7 天窗' : '近 30 天窗'}</span>`
                : ''
            }
            <span class="sec-chip accent">${uiIcon('star', 11)} ${dayWeekdays[topDow]}</span>
          </div>
        </div>
        <div class="head-controls">
          <button type="button" class="hm-intraday-btn ${intradayOpen ? 'active' : ''}" data-toggle-intraday="1" aria-pressed="${intradayOpen ? 'true' : 'false'}" title="切换日内 24 小时热力分布（支持点选单日或全周期）">${uiIcon('clock', 12)}<span>日内热力</span></button>
          <div class="range-switch" data-seg-id="hm-metric" role="tablist" aria-label="热力图指标维度">
            ${metricOptions
              .map(
                ([id, lbl, desc]) =>
                  `<button type="button" class="range-btn ${metric === id ? 'active' : ''}" role="tab" aria-selected="${metric === id ? 'true' : 'false'}" data-hm-metric="${id}" title="${escapeHtml(`${lbl}：${desc}`)}">${escapeHtml(lbl)}</button>`
              )
              .join('')}
          </div>
          <div class="range-switch" data-seg-id="hm-range" role="tablist" aria-label="时间跨度">
            ${rangeOptions
              .map(
                ([id, lbl]) =>
                  `<button type="button" class="range-btn ${mode === id ? 'active' : ''}" role="tab" aria-selected="${mode === id ? 'true' : 'false'}" data-range="${id}">${escapeHtml(lbl)}</button>`
              )
              .join('')}
          </div>
        </div>
      </div>

      <div class="heatmap-split">
        ${compareBanner}
        ${matrixHtml}
        ${intradayHtml}
        ${dayHtml}
      </div>
    </section>
  `;
}

const KIND_META = {
  grind: ['长程积累', '#34d399'],
  peak: ['巅峰纪录', '#f59e0b'],
  craft: ['奇趣技艺', '#f472b6'],
};

export { getShowcaseMedals, resolveHallRank };

export function getFilteredSortedMedals(badges, pinnedIds = []) {
  const pinnedSet = new Set(Array.isArray(pinnedIds) ? pinnedIds : []);
  return [...(Array.isArray(badges) ? badges : [])].sort(
    (a, b) =>
      (pinnedSet.has(b.id) ? 1 : 0) - (pinnedSet.has(a.id) ? 1 : 0) ||
      Number(b.level || 0) - Number(a.level || 0) ||
      Number(b.pct || 0) - Number(a.pct || 0)
  );
}

function fmtDelta(b) {
  const d = Math.max(0, Number(b.target || 0) - Number(b.cur || 0));
  return Number.isInteger(d) ? String(d) : String(Number(d.toFixed(2)));
}

export function computeMedalCols(containerWidth) {
  const w = Number(containerWidth || 0);
  if (w <= 0) return 5;
  const gap = w <= 640 ? 9 : 11;
  const minCard = w <= 640 ? 154 : 175;
  const inner = Math.max(200, w - 32);
  return Math.max(2, Math.min(6, Math.floor((inner + gap) / (minCard + gap))));
}

export function renderAchievementsSection(data, { state }) {
  const badges = Array.isArray(data.achievements) ? data.achievements : [];
  if (!badges.length) return '';

  const unlockedCnt = badges.filter((b) => b.unlocked).length;
  const totalStars = badges.reduce((sum, b) => sum + Number(b.level || 0), 0);
  const maxStars = badges.length * 10;
  const rank = resolveHallRank(totalStars, maxStars);
  const pinnedIds = Array.isArray(state.pinnedBadges) ? state.pinnedBadges : [];
  const pinnedSet = new Set(pinnedIds);
  const showcase = getShowcaseMedals(badges, pinnedIds, 6);
  const sprints = [...badges]
    .filter((b) => Number(b.level || 0) < Number(b.maxLevel || 10) && Number(b.pct || 0) >= 80)
    .sort((a, b) => Number(b.pct || 0) - Number(a.pct || 0) || Number(b.level || 0) - Number(a.level || 0))
    .slice(0, 2);

  const expanded = Boolean(state.medalsExpanded);
  const activeCat = state.medalCategory || 'all';
  const ordered = getFilteredSortedMedals(badges, pinnedIds);
  const filtered = activeCat === 'all' ? ordered : ordered.filter((b) => b.category === activeCat);
  const cols = Number(state.medalCols || 0) > 0
    ? Number(state.medalCols)
    : computeMedalCols(
        typeof document !== 'undefined'
          ? (document.getElementById('sec-medals')?.clientWidth ||
             document.querySelector('.shell-main')?.clientWidth ||
             (typeof window !== 'undefined' ? window.innerWidth : 960))
          : 960
      );
  const perPage = cols * 2;
  const totalFiltered = filtered.length;
  const totalPages = Math.max(1, Math.ceil(totalFiltered / perPage));
  const page = Math.min(totalPages, Math.max(1, Number(state.medalPage || 1)));
  const startIdx = (page - 1) * perPage;
  const pageItems = filtered.slice(startIdx, startIdx + perPage);
  const endIdx = startIdx + pageItems.length;

  const catKeys = ['all', ...Object.keys(MEDAL_CAT_META).filter((k) => badges.some((b) => b.category === k))];
  const catFilterHtml = expanded
    ? `<div class="medal-cat-tabs" role="tablist" aria-label="勋章分类筛选">${catKeys
        .map((k) => {
          const cnt = k === 'all' ? badges.length : badges.filter((b) => b.category === k).length;
          const lbl = k === 'all' ? '全部' : (MEDAL_CAT_META[k]?.label || k);
          const isAct = activeCat === k;
          return `<button type="button" class="medal-cat-tab ${isAct ? 'active' : ''}" role="tab" aria-selected="${isAct ? 'true' : 'false'}" data-medal-cat="${escapeHtml(k)}">${escapeHtml(lbl)} <small>${cnt}</small></button>`;
        })
        .join('')}</div>`
    : '';

  const pagerHtml =
    expanded && totalPages > 1
      ? `<nav class="medal-pager" aria-label="勋章分页">
          <span class="medal-page-info">第 ${startIdx + 1}–${endIdx} / ${totalFiltered} 枚</span>
          <div class="medal-page-nums">
            <button type="button" class="medal-pg-btn" data-medal-page="${page - 1}" ${page <= 1 ? 'disabled' : ''} title="上一页">${uiIcon('chevL', 12)}</button>
            ${Array.from({ length: totalPages }, (_, i) => {
              const p = i + 1;
              return `<button type="button" class="medal-pg-btn ${p === page ? 'active' : ''}" data-medal-page="${p}" ${p === page ? 'aria-current="page"' : ''}>${p}</button>`;
            }).join('')}
            <button type="button" class="medal-pg-btn" data-medal-page="${page + 1}" ${page >= totalPages ? 'disabled' : ''} title="下一页">${uiIcon('chevR', 12)}</button>
          </div>
        </nav>`
      : expanded
        ? `<span class="medal-page-info">共 ${totalFiltered} 枚</span>`
        : '';

  const gridHtml = expanded
    ? `${catFilterHtml}<div class="medal-grid" style="--medal-cols:${cols}">
        ${pageItems
          .map((b) => {
            const lv = Number(b.level || 0);
            const maxLv = Number(b.maxLevel || 10);
            const pct = Number(b.pct ?? 0);
            const catMeta = MEDAL_CAT_META[b.category] || { label: b.categoryName || '', color: '#64748b' };
            const cleanUnit = b.unit || '';
            const ratioTxt = lv >= maxLv ? `${b.cur}${cleanUnit} · MAX` : `${b.cur}/${b.target}${cleanUnit} · ${pct}%`;
            const tierTipColors = { 5: '#f59e0b', 6: '#22d3ee', 7: '#10b981', 8: '#a855f7', 9: '#38bdf8', 10: '#f472b6' };
            const tipAccent = lv === 0 ? '#64748b' : (tierTipColors[lv] || catMeta.color);
            const tierLabelHtml = lv === 0 ? '未解锁' : `${renderTierGemSvg(lv, 10)} Lv.${lv}`;
            const tipState = lv === 0 ? `未解锁 · 进度 ${ratioTxt}` : `Lv.${lv} ${b.tier} · 进度 ${ratioTxt}`;
            const isSprint = lv < maxLv && pct >= 85;
            const isPinned = pinnedSet.has(b.id);
            const isJustUp = Array.isArray(state.newlyUpgradedBadges) && state.newlyUpgradedBadges.includes(b.id);
            return `<button type="button" class="medal-card lv-tier-${lv} ${lv === 0 ? 'is-locked' : ''} ${isSprint ? 'is-sprint' : ''}${isJustUp ? ' is-upgraded' : ''}" data-badge-id="${escapeHtml(b.id)}" data-tip-title="${escapeHtml(b.title)}" data-tip-badge="${escapeHtml(tipState)}" data-tip-desc="${escapeHtml(b.lore ? `${b.desc} — 「${b.lore}」` : b.desc)}" data-tip-color="${tipAccent}" data-tip-hint="点击检视 10 阶阶梯与破纪录实证">
              <div class="medal-card-top">
                <span class="medal-cat-pill" style="--cc:${catMeta.color}">${renderMedalCatArt(b.category, 13)}<span>${escapeHtml(b.categoryName || catMeta.label)}</span></span>
                <span class="tier-pill lv-${lv}">${tierLabelHtml}</span>
              </div>
              ${isSprint ? '<span class="medal-sprint-tag">冲刺</span>' : isPinned ? '<span class="medal-pin-dot" title="已置顶荣耀陈列台">★</span>' : ''}
              <div class="medal-emblem-wrap ${lv >= 7 ? 'is-epic' : ''}">
                ${renderMedalSvg(b, 84)}
              </div>
              <div class="medal-name">${escapeHtml(b.title)}</div>
              <div class="medal-desc">${escapeHtml(b.desc)}</div>
              <div class="medal-foot">
                <div class="medal-bar-track"><div class="medal-bar-fill lv-${lv}" style="width:${pct}%"></div></div>
                <div class="medal-ratio">${escapeHtml(ratioTxt)}</div>
              </div>
            </button>`;
          })
          .join('')}
      </div>
      <div class="medal-foot-bar">${pagerHtml}<button type="button" class="btn subtle medal-more-btn" id="btn-medals-expand-foot">收起为紧凑陈列栏 ▴</button></div>`
    : '';

  return `
    <section class="surface ${expanded ? 'is-medals-open' : 'is-medals-compact'}" id="sec-medals" data-mod-id="sec-medals">
      <div class="section-head">
        <div class="medal-title-row">
          <h2 class="section-title">${uiIcon('crown', 17)} <span>成就殿堂</span></h2>
          <span class="star-total-pill" title="总星级">★ ${totalStars}/${maxStars}</span>
          <span class="sec-chip" title="已解锁">${unlockedCnt}/${badges.length} 已解锁</span>
        </div>
        <div class="head-controls">
          <button type="button" class="btn subtle medal-toggle-pill" id="btn-medals-expand" aria-expanded="${expanded ? 'true' : 'false'}">${expanded ? '收起图鉴 ▴' : `展开全部 ${badges.length} 枚 ▾`}</button>
        </div>
      </div>

      <div class="medal-compact-bar">
        <div class="hall-rank-card is-compact" style="--rk-c:${rank.color}">
          <div class="hall-rank-top">
            <span class="hall-rank-badge">${uiIcon('sparkles', 12)} 殿堂段位</span>
            <span class="hall-rank-pct">${rank.pct}% 收集</span>
          </div>
          <div class="hall-rank-title">${escapeHtml(rank.title)}</div>
          <div class="hall-rank-bar"><div class="hall-rank-fill" style="width:${rank.pct}%"></div></div>
          <div class="hall-rank-sub">${
            rank.nextTitle
              ? `再点亮 <b>${rank.needStars} ★</b> 晋升「${escapeHtml(rank.nextTitle)}」`
              : '已登顶最高殿堂段位，所有星辰为你加冕'
          }</div>
          ${
            sprints.length
              ? `<div class="hall-sprint-row"><span class="sprint-lbl">临门</span>${sprints
                  .map(
                    (s) =>
                      `<button type="button" class="sprint-chip" data-badge-id="${escapeHtml(s.id)}" data-tip="还差 ${escapeHtml(fmtDelta(s))}${escapeHtml(s.unit)} 晋级下一阶"><span>${escapeHtml(s.title)}</span><b>${s.pct}%</b></button>`
                  )
                  .join('')}</div>`
              : ''
          }
        </div>

        <div class="hall-pedestal-card is-compact">
          <div class="pedestal-head">
            <span class="pedestal-title">${uiIcon('star', 12)} 荣耀陈列柜 · TOP 6</span>
            <span class="pedestal-hint">${pinnedIds.length ? `已置顶 ${pinnedIds.length}/3 · 点开可检视` : '点击任意勋章检视与置顶'}</span>
          </div>
          <div class="pedestal-strip-6">
            ${showcase
              .map((b, idx) => {
                const lv = Number(b.level || 0);
                const isPinned = pinnedSet.has(b.id);
                return `<button type="button" class="pedestal-slot is-compact lv-tier-${lv}" data-badge-id="${escapeHtml(b.id)}" data-tip="${escapeHtml(b.title)} · Lv.${lv} ${escapeHtml(b.tier)} · ${escapeHtml(b.lore || b.desc)}">
                  <span class="pedestal-rank">${isPinned ? '★' : `#${idx + 1}`}</span>
                  ${renderMedalSvg(b, 54)}
                  <span class="pedestal-name">${escapeHtml(b.title)}</span>
                  <span class="tier-pill lv-${lv}">${lv === 0 ? '未解锁' : `Lv.${lv}`}</span>
                </button>`;
              })
              .join('')}
          </div>
        </div>
      </div>

      ${gridHtml}
    </section>
  `;
}

function renderBadgeProofHtml(b, data, revealed = false) {
  const proof = b.proof;
  if (b.id === 'fun_24h_clock') {
    const hrs = Array.isArray(data.chronotype?.hourlyCalls) ? data.chronotype.hourlyCalls : [];
    const cells = Array.from({ length: 24 }, (_, h) => {
      const cnt = Number(hrs[h] || 0);
      return `<span class="clock-hr-cell ${cnt > 0 ? 'lit' : ''}" data-tip="${String(h).padStart(2, '0')}:00 · ${cnt > 0 ? `${cnt.toLocaleString()} 次交互` : '尚未点亮'}">${String(h).padStart(2, '0')}</span>`;
    }).join('');
    return `<div class="badge-proof-box">
      <div class="bp-head">${uiIcon('clock', 12)} <span>24 时辰星盘点亮图</span></div>
      <div class="clock-24-grid">${cells}</div>
    </div>`;
  }
  if (!proof) return '';
  if (proof.convId) {
    const convLabel = revealed ? (proof.convTitle || proof.convId) : '破纪录保密战局';
    return `<div class="badge-proof-wrap">
      <button type="button" class="badge-proof-btn" data-badge-conv="${escapeHtml(proof.convId)}" data-tip="点击直接打开该场破纪录对话的深度解剖">
        <span class="bp-tag">${uiIcon('search', 11)} 破纪录战局</span>
        <span class="bp-val">${escapeHtml(convLabel)}</span>
        <span class="bp-go">→</span>
      </button>
      ${renderEyeBtn('modal-badge', revealed, '破纪录战局标题')}
    </div>`;
  }
  if (proof.date) {
    return `<button type="button" class="badge-proof-btn" data-badge-date="${escapeHtml(proof.date)}" data-tip="点击定位至热力图该日战绩">
      <span class="bp-tag">${uiIcon('calendar', 11)} 巅峰档案</span>
      <span class="bp-val">${escapeHtml(proof.text || proof.date)}</span>
      <span class="bp-go">→</span>
    </button>`;
  }
  if (proof.text) {
    return `<div class="badge-proof-box"><div class="bp-text">${uiIcon('check', 12)} <span>${escapeHtml(proof.text)}</span></div></div>`;
  }
  return '';
}

export function renderBadgeModal(data, { state }) {
  if (!state.selectedBadgeId) return '';
  const badges = Array.isArray(data.achievements) ? data.achievements : [];
  const b = badges.find((x) => x.id === state.selectedBadgeId);
  if (!b) return '';
  const lv = Number(b.level || 0);
  const maxLv = Number(b.maxLevel || 10);
  const tiers = Array.isArray(b.tiers) ? b.tiers : [];
  const tNames = Array.isArray(b.tierNames)
    ? b.tierNames
    : ['青铁', '精钢', '青铜', '白银', '黄金', '铂金', '翡翠', '紫晶', '星钻', '传奇'];
  const [kindLbl, kindCol] = KIND_META[b.kind] || ['进阶成就', '#10b981'];
  const isPinned = Array.isArray(state.pinnedBadges) && state.pinnedBadges.includes(b.id);

  return `
    <div class="modal-backdrop" id="badge-backdrop">
      <div class="modal-dialog badge-dialog" role="dialog" aria-modal="true" aria-label="勋章晋升详情">
        <div class="modal-head">
          <div class="modal-head-left">
            <div class="modal-title">${renderMedalCatArt(b.category, 20)} ${escapeHtml(b.title)} <span class="tier-pill lv-${lv}">${lv === 0 ? '未解锁' : `${renderTierGemSvg(lv, 11)} Lv.${lv} ${escapeHtml(b.tier)}`}</span> <span class="badge-kind-pill" style="--kc:${kindCol}">${escapeHtml(kindLbl)}</span></div>
            <div class="modal-sub">${escapeHtml(b.desc)}</div>
          </div>
          <div class="badge-nav-btns">
            <button type="button" class="btn subtle icon-btn" data-badge-step="-1" title="上一枚 (←)">${uiIcon('chevL', 13)}</button>
            <button type="button" class="btn subtle icon-btn" data-badge-step="1" title="下一枚 (→)">${uiIcon('chevR', 13)}</button>
            <button type="button" class="btn ghost icon-btn" id="btn-badge-close" title="关闭">${uiIcon('close', 14)}</button>
          </div>
        </div>

        <div class="badge-inspect-body">
          <div class="badge-hero lv-tier-${lv}">
            ${renderMedalSvg(b, 146)}
            <div class="badge-cur-score"><strong>${escapeHtml(String(b.cur))} ${escapeHtml(b.unit)}</strong></div>
            <div class="badge-next-hint">${
              lv >= maxLv
                ? 'MAX · 传奇满级'
                : lv === 0
                  ? `→ ${escapeHtml(tNames[0] || '青铁')} · 差 ${escapeHtml(fmtDelta(b))} ${escapeHtml(b.unit)} (已完成 ${b.pct}%)`
                  : `→ ${escapeHtml(tNames[lv] || '')} · 差 ${escapeHtml(fmtDelta(b))} ${escapeHtml(b.unit)} (${b.pct}%)`
            }</div>
            ${b.lore ? `<div class="badge-lore-box">“${escapeHtml(b.lore)}”</div>` : ''}
            ${renderBadgeProofHtml(b, data, Boolean(state.badgeRevealed))}
            <button type="button" class="badge-pin-btn ${isPinned ? 'is-pinned' : ''}" data-pin-badge="${escapeHtml(b.id)}">
              ${uiIcon('star', 12)} <span>${isPinned ? '已置顶陈列台 · 点击取消' : '设为荣耀陈列台代表'}</span>
            </button>
          </div>

          <div class="tier-ladder">
            ${tiers
              .map((th, idx) => {
                const stepLv = idx + 1;
                const reached = lv >= stepLv;
                const isNext = !reached && lv + 1 === stepLv;
                const rowPct = reached
                  ? 100
                  : Math.min(99, Math.max(0, Math.round((Number(b.cur || 0) / Math.max(1e-9, th)) * 100)));
                return `<div class="tier-rung ${reached ? 'reached' : isNext ? 'next' : ''}">
                  <div class="tier-rung-head">
                    <span class="tier-pill lv-${stepLv}">${renderTierGemSvg(stepLv, 10)} Lv.${stepLv} ${escapeHtml(tNames[idx] || '')}</span>
                    <span class="tier-target">${escapeHtml(String(th))}${escapeHtml(b.unit)} ${reached ? '✓' : isNext ? `${rowPct}%` : ''}</span>
                  </div>
                  <div class="medal-bar-track"><div class="medal-bar-fill lv-${reached ? stepLv : 0}" style="width:${rowPct}%"></div></div>
                </div>`;
              })
              .join('')}
          </div>
        </div>
      </div>
    </div>
  `;
}
