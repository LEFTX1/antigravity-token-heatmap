import {
  App,
  applyDocumentTheme,
  applyHostFonts,
  applyHostStyleVariables,
} from './mcp_bridge.js';
import { renderMedalDefsSprite, renderMedalSvg } from './medal_art.js';
import { renderEditorialPoster } from './poster_renderer.js';
import { buildContinuousScale, getSpectrumCss } from './color_scale.js';
import {
  uiIcon,
  renderChronoEmblem,
  renderModelLogo,
  getModelBrandSpec,
  renderMiniRingSvg,
  renderKpiWaveSvg,
  renderGammaCurveSvg,
  renderTierGemSvg,
} from './icons.js';
import {
  renderTriRingsSvg,
  renderHexRadarSvg,
  renderWeeklyModelsSvg,
  renderRecentTrendSvg,
  RADAR_AXIS_META,
} from './charts.js';
import {
  renderLeverageArt,
  renderFlowHourglassArt,
  renderDebugHealArt,
  renderSavingsBillArt,
  renderRingRowArt,
  renderKpiArt,
  renderRichLangIcon,
  renderMedalCatArt,
  MEDAL_CAT_META,
} from './illustrations.js';
import { initSmartTooltips, upgradeNativeTooltips, hideSmartTooltip } from './tooltip.js';
import { renderStoriesModal } from './stories_modal.js';
import { renderInsightsFinopsSection, renderArsenalSection, renderAutonomySection } from './insights_module.js';
import {
  renderSessionModal,
  renderCommandPaletteModal,
  getFilteredCmdkConvs,
  buildMarkdownReport,
} from './session_modal.js';

const app = new App({ name: 'Token Heatmap', version: '2.0.0' }, {});
const PREF_LS_KEY = 'agy_token_heatmap_granularity_v1';

function readLocalGranularity() {
  try {
    const raw = window.localStorage?.getItem(PREF_LS_KEY);
    if (raw !== null && raw !== '') {
      const n = Number(raw);
      if (Number.isFinite(n)) return Math.max(0, Math.min(100, Math.round(n)));
    }
  } catch {}
  return null;
}

function writeLocalGranularity(val) {
  try {
    window.localStorage?.setItem(PREF_LS_KEY, String(Math.max(0, Math.min(100, Math.round(val)))));
  } catch {}
}

const PREF_THEME_LS_KEY = 'agy_token_heatmap_theme_v1';

function readLocalTheme() {
  try {
    const raw = window.localStorage.getItem(PREF_THEME_LS_KEY);
    if (raw === 'dark' || raw === 'light' || raw === 'auto') return raw;
  } catch {}
  return null;
}

function writeLocalTheme(mode) {
  try {
    window.localStorage.setItem(PREF_THEME_LS_KEY, mode);
  } catch {}
}

function hydratePrefsFromData(data) {
  if (!state.prefsDirty) {
    if (data?.prefs?.saved && Number.isFinite(Number(data.prefs.granularity))) {
      const g = Math.max(0, Math.min(100, Math.round(Number(data.prefs.granularity))));
      state.granularity = g;
      writeLocalGranularity(g);
    } else {
      const ls = readLocalGranularity();
      state.granularity = ls !== null ? ls : 50;
    }
  }
  if (!state.themeDirty) {
    const srvMode = data?.prefs?.themeMode;
    if (data?.prefs?.saved && (srvMode === 'dark' || srvMode === 'light' || srvMode === 'auto')) {
      state.themeMode = srvMode;
      writeLocalTheme(srvMode);
    } else {
      const lsTheme = readLocalTheme();
      state.themeMode = lsTheme || 'auto';
    }
    syncThemeToDom(false);
  }
}

const state = {
  data: null,
  selectedDate: null,
  rangeMode: 'auto',
  heatmapMetric: 'fresh',
  granularity: readLocalGranularity() ?? 50,
  prefsDirty: false,
  themeMode: readLocalTheme() || 'auto',
  themeDirty: false,
  hostTheme: 'dark',
  engTab: 'convs',
  epicSort: 'fresh',
  trendTab: 'weekly',
  finopsTab: 'finops',
  arsenalTab: 'actions',
  projTab: 'files',
  autonomyTab: 'runs',
  selectedConvId: null,
  loadingConvId: null,
  windowDays: 0,
  cmdkOpen: false,
  cmdkQuery: '',
  cmdkIdx: 0,
  activeSection: 'sec-overview',
  toastMsg: '',
  storiesOpen: false,
  storySlide: 0,
  badgeCat: 'all',
  badgeSort: 'default',
  selectedBadgeId: null,
  hourlyMetric: 'calls',
  selectedHour: null,
  modelSort: 'fresh',
  busy: false,
  errorMsg: '',
  posterUrl: '',
  posterLayout: 'portrait',
  posterTheme: 'dark',
  posterStatus: '',
  posterError: '',
  kpiStep: 0,
};

function resolveEffectiveTheme() {
  if (state.themeMode === 'dark' || state.themeMode === 'light') return state.themeMode;
  return state.hostTheme || document.documentElement.dataset.theme || 'dark';
}

function syncThemeToDom(shouldRender = false) {
  const effective = resolveEffectiveTheme();
  const prevTheme = document.documentElement.dataset.theme;
  applyDocumentTheme(effective);
  document.documentElement.dataset.theme = effective;
  if (shouldRender && effective !== prevTheme && state.data) {
    render();
  }
}

function persistThemeMode(mode) {
  const m = mode === 'dark' || mode === 'light' ? mode : 'auto';
  state.themeMode = m;
  state.themeDirty = true;
  writeLocalTheme(m);
  syncThemeToDom(false);
  app.callServerTool({ name: 'save_ui_prefs', arguments: { theme_mode: m } }).catch(() => {});
  if (state.data) render();
}

function applyTheme(ctx) {
  if (!ctx) return;
  if (ctx.theme === 'dark' || ctx.theme === 'light') {
    state.hostTheme = ctx.theme;
  }
  if (ctx.styles?.variables) applyHostStyleVariables(ctx.styles.variables);
  if (ctx.styles?.css?.fonts) applyHostFonts(ctx.styles.css.fonts);
  syncThemeToDom(true);
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function fmtNum(n) {
  const v = Number(n || 0);
  if (v >= 1_000_000_000) return `${(v / 1_000_000_000).toFixed(2)}B`;
  if (v >= 1_000_000) return `${(v / 1_000_000).toFixed(2)}M`;
  if (v >= 1_000) return `${(v / 1_000).toFixed(1)}k`;
  return String(v);
}

function fmtCompact(n) {
  const v = Number(n || 0);
  if (v >= 1_000_000) {
    const m = v / 1_000_000;
    return Number.isInteger(m) ? `${m}M` : `${m.toFixed(1)}M`;
  }
  if (v >= 1_000) return `${Math.round(v / 1_000)}k`;
  return String(v);
}

function parseLocalDate(yyyyMmDd) {
  const [y, m, d] = yyyyMmDd.split('-').map(Number);
  return new Date(y, m - 1, d);
}

function formatDateKey(dt) {
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const d = String(dt.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

let prefsSaveTimer = null;
function persistGranularity(gVal) {
  const g = Math.max(0, Math.min(100, Math.round(gVal)));
  state.granularity = g;
  state.prefsDirty = true;
  writeLocalGranularity(g);
  clearTimeout(prefsSaveTimer);
  prefsSaveTimer = setTimeout(() => {
    app.callServerTool({ name: 'save_ui_prefs', arguments: { granularity: g } }).catch(() => {});
  }, 180);
}

function applyLiveGranularityDom(data, metric, gVal) {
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

/**
 * Build uniform Sunday..Saturday week columns.
 * 'auto' starts from the Sunday of firstDate's month (capped at 53 weeks),
 * avoiding dead empty months while scaling smoothly as history grows.
 */
function buildWeekMatrix(data, mode = state.rangeMode || 'auto') {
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

function computeMonthLabels(weeks) {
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

function buildDayStripInnerHtml(data, selectedKey) {
  const daysMap = data.days || {};
  const selectedDay = daysMap[selectedKey] || null;
  const dayWeekdays = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
  const selWeekday = selectedKey ? dayWeekdays[parseLocalDate(selectedKey).getDay()] : '';
  const peakDate = data.peakDay && data.peakDay.date;
  const maxConvFresh =
    selectedDay && selectedDay.topConvs && selectedDay.topConvs.length
      ? Math.max(1, ...selectedDay.topConvs.map((tc) => Number(tc.fresh || 0)))
      : 1;

  if (!selectedDay) {
    return `<div class="day-strip-top"><span class="muted">${escapeHtml(selectedKey)} ${selWeekday} · 0</span></div>`;
  }
  return `
    <div class="day-strip-top">
      <div class="day-strip-date">
        <strong>${escapeHtml(selectedDay.date)}</strong>
        <span class="sec-chip">${selWeekday}</span>
        <span class="ic-num" title="交互次数">${uiIcon('bolt', 11)} ${selectedDay.calls.toLocaleString()} 次</span>
        <span class="ic-num" title="对话数">${uiIcon('chat', 11)} ${selectedDay.convs} 场</span>
      </div>
      <div class="day-jump-btns">
        ${peakDate && selectedKey !== peakDate ? `<button type="button" class="mini-jump icon-only" data-day="${escapeHtml(peakDate)}" title="跳到巅峰日">${uiIcon('peak', 12)}</button>` : ''}
        ${data.lastDate && selectedKey !== data.lastDate ? `<button type="button" class="mini-jump icon-only" data-day="${escapeHtml(data.lastDate)}" title="跳到今日">${uiIcon('calendar', 12)}</button>` : ''}
      </div>
    </div>
    <div class="day-strip-pills">
      <span class="stat-pill accent" title="净耗 Token">${uiIcon('bolt', 11)} ${fmtNum(selectedDay.fresh)} <em class="pill-k">净耗</em></span>
      <span class="stat-pill" title="生成输出">${uiIcon('output', 11)} ${fmtNum(selectedDay.output)} <em class="pill-k">输出</em></span>
      <span class="stat-pill" title="总吞吐">${uiIcon('throughput', 11)} ${fmtNum(selectedDay.total)} <em class="pill-k">吞吐</em></span>
      <span class="stat-pill" title="缓存复用">${uiIcon('cache', 11)} ${fmtNum(selectedDay.cache)} <em class="pill-k">缓存</em></span>
    </div>
    ${
      selectedDay.topConvs && selectedDay.topConvs.length
        ? `<div class="day-convs">
            ${selectedDay.topConvs
              .map((tc, idx) => {
                const pct = Math.max(6, Math.round((Number(tc.fresh || 0) / maxConvFresh) * 100));
                const canInspect = Boolean(tc.id && data.convDetails?.[tc.id]);
                return `<div class="day-conv-item ${canInspect ? 'is-clickable' : ''}" ${
                  canInspect ? `data-conv-id="${escapeHtml(tc.id)}" tabindex="0" role="button" data-tip="点击透视本场对话模型与上下文明细" data-tip-color="#38bdf8"` : ''
                }>
                  <div class="day-conv-row">
                    <span class="day-conv-name"><span class="idx">#${idx + 1}</span> ${escapeHtml(tc.title)}</span>
                    <span class="day-conv-val"><span class="ic-num">${uiIcon('output', 10)} ${fmtNum(tc.fresh)}</span> <span class="ic-num">${uiIcon('bolt', 10)} ${tc.calls} 轮</span></span>
                  </div>
                  <div class="day-conv-track"><div class="day-conv-fill" style="width:${pct}%"></div></div>
                </div>`;
              })
              .join('')}
          </div>`
        : ''
    }`;
}

function renderHeatmapSection(data) {
  const daysMap = data.days || {};
  const metric = state.heatmapMetric || 'fresh';
  const isLight = document.documentElement.dataset.theme === 'light';
  const scale = buildContinuousScale(daysMap, metric, state.granularity);
  const mode = state.rangeMode || 'auto';
  const { weeks, targetWeeks, autoWeeks } = buildWeekMatrix(data, mode);
  const selectedKey = state.selectedDate || (data.peakDay && data.peakDay.date) || data.lastDate;
  const selectedDay = daysMap[selectedKey] || null;
  const isCompact = targetWeeks <= 18;
  const isDense = targetWeeks > 30;
  const monthLabels = computeMonthLabels(weeks);

  const gridTemplate = isCompact
    ? `24px repeat(${targetWeeks}, minmax(0, ${targetWeeks <= 11 ? '38px' : '28px'}))`
    : `28px repeat(${targetWeeks}, minmax(0, 1fr))`;

  const rangeOptions = [
    ['auto', `${autoWeeks}W`],
    ['3m', '3M'],
    ['6m', '6M'],
    ['1y', '1Y'],
  ];
  const metricOptions = [
    ['fresh', 'bolt', '净耗', '按每日净耗 Token 着色'],
    ['output', 'output', '输出', '按每日生成输出着色'],
    ['calls', 'chat', '轮次', '按每日交互轮次着色'],
  ];

  const dayWeekdays = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
  const dowTotals = [0, 0, 0, 0, 0, 0, 0];
  Object.values(daysMap).forEach((d) => {
    dowTotals[parseLocalDate(d.date).getDay()] += Number(d[metric] || 0);
  });
  const topDow = dowTotals.indexOf(Math.max(...dowTotals));
  const selWeekday = selectedKey ? dayWeekdays[parseLocalDate(selectedKey).getDay()] : '';
  const peakDate = data.peakDay && data.peakDay.date;

  const matrixHtml = `
    <div class="heatmap-left">
      <div class="matrix-shell ${isCompact ? 'is-compact' : ''}">
        <div class="matrix-header ${isCompact ? 'is-compact' : ''}" style="grid-template-columns: ${gridTemplate};">
          <div></div>
          ${monthLabels.map((lbl) => `<div class="month-lbl">${escapeHtml(lbl)}</div>`).join('')}
        </div>

        <div class="matrix-body ${isCompact ? 'is-compact' : ''}" style="grid-template-columns: ${gridTemplate};">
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
                    const tip = c.info
                      ? `${c.key} · 净耗 ${fmtNum(c.info.fresh)} · 输出 ${fmtNum(c.info.output)} · ${c.info.calls}次`
                      : `${c.key} · 无记录`;
                    const inlineStyle = colSpec
                      ? `background:${colSpec.bg};border-color:${colSpec.border};color:${colSpec.fg};${colSpec.glow ? `--sq-glow:${colSpec.glow};` : ''}`
                      : '';
                    return `<button type="button" class="sq ${colSpec ? 'active-sq' : 'lv0'} ${selCls} ${isDense ? 'dense' : ''}" data-day="${c.key}" ${
                      val > 0 ? `data-val="${val}"` : ''
                    } ${inlineStyle ? `style="${inlineStyle}"` : ''} data-tip="${escapeHtml(tip)}" data-tip-color="#3de066" data-tip-hint="点击查看当日明细" aria-label="${escapeHtml(tip)}">${
                      !isDense && val > 0 ? `<span class="sq-num">${c.dayNum}</span>` : ''
                    }</button>`;
                  })
                  .join('')}
              </div>`
            )
            .join('')}
        </div>
      </div>

      <div class="legend-panel">
        <div class="legend-scale-row">
          <div class="legend-zero" data-tip="无活跃记录 · 净耗 0">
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
        </div>
      </div>
    </div>
  `;

  const dayHtml = `
    <div class="day-strip ${isCompact ? 'is-side' : ''}">
      ${buildDayStripInnerHtml(data, selectedKey)}
    </div>
  `;

  return `
    <section class="surface" id="sec-heatmap">
      <div class="section-head">
        <div class="sec-title-line">
          <h2 class="section-title">${uiIcon('calendar', 16)} <span>能量热力图</span></h2>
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
          <div class="range-switch" role="tablist" aria-label="热力指标">
            ${metricOptions
              .map(
                ([mid, ico, shortLbl, tip]) =>
                  `<button type="button" class="range-btn icon-tab ${metric === mid ? 'active' : ''}" data-hm-metric="${mid}" title="${escapeHtml(tip)}">${uiIcon(ico, 11)} <span>${shortLbl}</span></button>`
              )
              .join('')}
          </div>
          <div class="range-switch" role="tablist" aria-label="时间跨度">
            ${rangeOptions
              .map(
                ([id, lbl]) =>
                  `<button type="button" class="range-btn ${mode === id ? 'active' : ''}" data-range="${id}">${escapeHtml(lbl)}</button>`
              )
              .join('')}
          </div>
        </div>
      </div>

      <div class="heatmap-split ${isCompact ? 'is-compact' : ''}">
        ${matrixHtml}
        ${dayHtml}
      </div>
    </section>
  `;
}

function eqSlide(prefix, highlight, tail = '') {
  return `<span class="kpi-eq">${escapeHtml(prefix)}</span> <span class="kpi-hl">${escapeHtml(highlight)}</span>${
    tail ? ` <span class="kpi-tail">${escapeHtml(tail)}</span>` : ''
  }`;
}

function buildKpiDefs(data) {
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
  const personaShort = String(data.chronotype?.title || 'AI 极客').replace(/^[^\u4e00-\u9fa5A-Za-z0-9]+/, '');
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
        eqSlide('近7日产', `${fmtNum(mom.cur7Output || 0)}`, `环比 ${mom.outputDeltaPct >= 0 ? '+' : ''}${mom.outputDeltaPct ?? 0}%`),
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
        eqSlide('近7日思', `${Number(mom.cur7Thinking || 0).toLocaleString()} 次`, `环比 ${mom.thinkingDeltaPct >= 0 ? '+' : ''}${mom.thinkingDeltaPct ?? 0}%`),
        eqSlide('单对话均', `${Math.round(thinkingWan / mainConvs).toLocaleString()} 万字`, `${Math.round(thinkingCalls / mainConvs)} 次/场`),
        eqSlide('日均推演', `${Math.round(thinkingWan / activeDays).toLocaleString()} 万字`, `${Math.round(thinkingCalls / activeDays)} 次/天`),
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
        eqSlide('源码阅读', `${(t.reads || 0).toLocaleString()} 次`, `读写比 1:${((t.reads || 0) / Math.max(1, t.writes || 1)).toFixed(1)}`),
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
        eqSlide('代理协同', `${(data.swarm?.parents || 0)} 场主帅`, `单场峰 ${data.swarm?.maxChildren || 0} 子`),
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

function getKpiSlideIdx(kpiIdx, len) {
  return (state.kpiStep + kpiIdx) % Math.max(1, len);
}

function transitionKpiCell(cell, slideHtml) {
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

function renderKpiSection(data) {
  const kpis = buildKpiDefs(data);
  const mom = data.momentum || {};
  const deltaMap = {
    output: mom.outputDeltaPct,
    throughput: mom.freshDeltaPct,
    brain: mom.thinkingDeltaPct,
    terminal: mom.toolsDeltaPct,
    fire: mom.callsDeltaPct,
  };
  const isLight = resolveEffectiveTheme() === 'light';
  return `
    <section class="kpi-bar" id="kpi-bar">
      ${kpis
        .map((item, idx) => {
          const slideIdx = getKpiSlideIdx(idx, item.slides.length);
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

const CAT_ICON_MAP = {
  all: 'grid',
  output: 'output',
  throughput: 'throughput',
  rhythm: 'fire',
  tools: 'terminal',
  agents: 'brain',
  milestones: 'crown',
};

function renderAchievementsSection(data) {
  const badges = Array.isArray(data.achievements) ? data.achievements : [];
  if (!badges.length) return '';

  const unlockedCnt = badges.filter((b) => b.unlocked).length;
  const lockedCnt = badges.length - unlockedCnt;
  const totalStars = badges.reduce((sum, b) => sum + Number(b.level || 0), 0);
  const maxStars = badges.length * 10;
  const tierCounts = Array(11).fill(0);
  badges.forEach((b) => {
    const lv = Math.max(0, Math.min(10, Number(b.level || 0)));
    tierCounts[lv] += 1;
  });

  const catCounts = { all: badges.length, locked: lockedCnt };
  badges.forEach((b) => {
    catCounts[b.category] = (catCounts[b.category] || 0) + 1;
  });

  const catIds = ['all', 'output', 'throughput', 'rhythm', 'tools', 'agents', 'milestones'];
  if (lockedCnt > 0) catIds.push('locked');
  const cats = catIds.map((cid) => {
    const meta = MEDAL_CAT_META[cid] || { label: cid, color: '#10b981', desc: '' };
    return [cid, meta.label, catCounts[cid] || 0, meta.color, meta.desc];
  });

  const activeCat = state.badgeCat || 'all';
  const sortMode = state.badgeSort || 'default';
  let visible =
    activeCat === 'all'
      ? [...badges]
      : activeCat === 'locked'
        ? badges.filter((b) => !b.unlocked)
        : badges.filter((b) => b.category === activeCat);
  if (sortMode === 'level') {
    visible.sort((a, b) => Number(b.level || 0) - Number(a.level || 0) || Number(b.pct || 0) - Number(a.pct || 0));
  } else if (sortMode === 'near') {
    visible.sort((a, b) => {
      const aMax = Number(a.level || 0) >= Number(a.maxLevel || 10) ? -1 : Number(a.pct || 0);
      const bMax = Number(b.level || 0) >= Number(b.maxLevel || 10) ? -1 : Number(b.pct || 0);
      return bMax - aMax || Number(b.level || 0) - Number(a.level || 0);
    });
  }

  const tierSummaryPills = [
    [10, '传奇'],
    [9, '星钻'],
    [8, '紫晶'],
    [7, '翡翠'],
    [6, '铂金'],
    [5, '黄金'],
    [4, '白银'],
    [3, '青铜'],
    [2, '精钢'],
    [1, '青铁'],
  ]
    .filter(([lv]) => tierCounts[lv] > 0)
    .map(([lv, nm]) => `<span class="tier-pill lv-${lv}" title="Lv.${lv} ${nm} · ${tierCounts[lv]} 枚">${renderTierGemSvg(lv, 11)} ${tierCounts[lv]}</span>`)
    .join('');

  return `
    <section class="surface" id="sec-medals">
      <div class="section-head">
        <div class="medal-title-row">
          <h2 class="section-title">${uiIcon('crown', 17)} <span>成就殿堂</span></h2>
          <span class="star-total-pill" title="总星级">★ ${totalStars}/${maxStars}</span>
          <span class="sec-chip" title="已解锁">${unlockedCnt}/${badges.length} 已解锁</span>
        </div>
        <div class="tier-summary">${tierSummaryPills}</div>
      </div>

      <div class="medal-toolbar">
        <div class="cat-tabs" role="tablist" aria-label="勋章分类筛选">
          ${cats
            .map(
              ([cid, lbl, cnt, col, tip]) =>
                `<button type="button" class="cat-tab ${activeCat === cid ? 'active' : ''}" style="--cat-c:${col}" data-badge-cat="${cid}" data-tip-title="${escapeHtml(lbl)}" data-tip-badge="${cnt} 枚" data-tip-desc="${escapeHtml(tip)}" data-tip-color="${col}">${renderMedalCatArt(cid, 16)}<span class="cat-tab-lbl">${escapeHtml(lbl)}</span><span class="cat-tab-cnt">${cnt}</span></button>`
            )
            .join('')}
        </div>
        <div class="range-switch" role="tablist" aria-label="勋章排序">
          ${[
            ['default', 'grid', '分类', '按所属分类排列'],
            ['near', 'target', '快升级', '按距离下一阶进度排序'],
            ['level', 'sortLevel', '阶位', '按当前最高阶位排序'],
          ]
            .map(
              ([sid, ico, shortLbl, tip]) =>
                `<button type="button" class="range-btn icon-tab ${sortMode === sid ? 'active' : ''}" data-badge-sort="${sid}" title="${escapeHtml(tip)}">${uiIcon(ico, 11)} <span>${shortLbl}</span></button>`
            )
            .join('')}
        </div>
      </div>

      <div class="medal-grid">
        ${visible
          .map((b) => {
            const lv = Number(b.level || 0);
            const maxLv = Number(b.maxLevel || 10);
            const pct = Number(b.pct ?? 0);
            const catMeta = MEDAL_CAT_META[b.category] || { label: b.categoryName || '', color: '#64748b' };
            const cleanUnit = b.unit === '次' ? '次' : b.unit === '个' ? '个' : b.unit === '天' ? '天' : b.unit || '';
            const ratioTxt = lv >= maxLv ? `${b.cur}${cleanUnit} · MAX` : `${b.cur}/${b.target}${cleanUnit}`;
            const tierTipColors = { 5: '#f59e0b', 6: '#22d3ee', 7: '#10b981', 8: '#a855f7', 9: '#38bdf8', 10: '#f472b6' };
            const tipAccent = lv === 0 ? '#64748b' : (tierTipColors[lv] || catMeta.color);
            const tierLabelHtml = lv === 0 ? '未解锁' : `${renderTierGemSvg(lv, 10)} Lv.${lv}`;
            const tipState = lv === 0 ? `未解锁 · 进度 ${ratioTxt}` : `Lv.${lv} ${b.tier} · 进度 ${ratioTxt}`;
            return `<button type="button" class="medal-card lv-tier-${lv} ${lv === 0 ? 'is-locked' : ''}" data-badge-id="${escapeHtml(b.id)}" data-tip="${escapeHtml(b.title)} · ${escapeHtml(tipState)} · 分类 ${escapeHtml(b.categoryName || catMeta.label)} · ${escapeHtml(b.desc)}" data-tip-color="${tipAccent}" data-tip-hint="点击查看 10 阶晋升阶梯">
              <div class="medal-card-top">
                <span class="medal-cat-pill" style="--cc:${catMeta.color}">${renderMedalCatArt(b.category, 13)}<span>${escapeHtml(b.categoryName || catMeta.label)}</span></span>
                <span class="tier-pill lv-${lv}">${tierLabelHtml}</span>
              </div>
              <div class="medal-emblem-wrap ${lv >= 7 ? 'is-epic' : ''}">
                ${renderMedalSvg(b, 74)}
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
    </section>
  `;
}

function renderBadgeModal(data) {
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

  return `
    <div class="modal-backdrop" id="badge-backdrop">
      <div class="modal-dialog badge-dialog" role="dialog" aria-modal="true" aria-label="勋章晋升详情">
        <div class="modal-head">
          <div class="modal-head-left">
            <div class="modal-title">${renderMedalCatArt(b.category, 20)} ${escapeHtml(b.title)} · <span class="tier-pill lv-${lv}">${lv === 0 ? '未解锁' : `Lv.${lv} ${escapeHtml(b.tier)}`}</span></div>
            <div class="modal-sub">${escapeHtml(b.desc)}</div>
          </div>
          <button type="button" class="btn ghost icon-btn" id="btn-badge-close" title="关闭">${uiIcon('close', 14)}</button>
        </div>

        <div class="badge-inspect-body">
          <div class="badge-hero">
            ${renderMedalSvg(b, 132)}
            <div class="badge-cur-score"><strong>${escapeHtml(String(b.cur))} ${escapeHtml(b.unit)}</strong></div>
            <div class="badge-next-hint">${
              lv >= maxLv
                ? 'MAX · 传奇满级'
                : lv === 0
                  ? `→ ${escapeHtml(tNames[0] || '青铁')} · 差 ${escapeHtml(String(Math.max(0, Number((b.target - b.cur).toFixed(2)))))} ${escapeHtml(b.unit)} (已完成 ${b.pct}%)`
                  : `→ ${escapeHtml(tNames[lv] || '')} · 差 ${escapeHtml(String(Math.max(0, Number((b.target - b.cur).toFixed(2)))))} ${escapeHtml(b.unit)}`
            }</div>
          </div>

          <div class="tier-ladder">
            ${tiers
              .map((th, idx) => {
                const stepLv = idx + 1;
                const reached = lv >= stepLv;
                const isNext = !reached && lv + 1 === stepLv;
                const rowPct = reached ? 100 : Math.min(99, Math.max(0, Math.round((Number(b.cur || 0) / Math.max(1e-9, th)) * 100)));
                return `<div class="tier-rung ${reached ? 'reached' : isNext ? 'next' : ''}">
                  <div class="tier-rung-head">
                    <span class="tier-pill lv-${stepLv}">Lv.${stepLv} ${escapeHtml(tNames[idx] || '')}</span>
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

function buildHourlyFocusHtml(focusHr, peakHr, hourlyCalls, hourlyFresh) {
  return `
    <span class="hf-left">${uiIcon('clock', 12)} <strong>${String(focusHr).padStart(2, '0')}:00</strong>${
      focusHr === peakHr ? `<span class="sec-chip accent">${uiIcon('peak', 10)} 峰值</span>` : ''
    }</span>
    <span class="hf-metrics">
      <span class="ic-num" title="交互次数">${uiIcon('bolt', 11)} ${Number(hourlyCalls[focusHr] || 0).toLocaleString()} 次</span>
      <span class="ic-num" title="净耗 Token">${uiIcon('output', 11)} ${fmtNum(hourlyFresh[focusHr] || 0)} 净耗</span>
    </span>`;
}

function renderHourlySection(data) {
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

  // Weekly 7-day Rhythm Breakdown (Mon=0..Sun=6) to visually balance the 24H panel beside Top Models
  const wdNames = ['周一', '周二', '周三', '周四', '周五', '周六', '周日'];
  const wdTotals = [0, 0, 0, 0, 0, 0, 0];
  const pc = Array.isArray(data.punchcard) ? data.punchcard : [];
  for (let d = 0; d < 7; d++) {
    const row = pc[d];
    if (Array.isArray(row)) {
      wdTotals[d] = row.reduce((a, b) => a + Number(b || 0), 0);
    }
  }
  const wdSum = wdTotals.reduce((a, b) => a + b, 0);
  if (wdSum === 0) {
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

function renderModelsSection(data) {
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

function generatePosterDataUrl(data) {
  const scale = buildContinuousScale(data.days || {}, 'fresh', state.granularity);
  const { weeks } = buildWeekMatrix(data, state.rangeMode || 'auto');
  const monthLabels = computeMonthLabels(weeks);
  return renderEditorialPoster(
    data,
    weeks,
    monthLabels,
    scale,
    state.posterLayout || 'portrait',
    state.posterTheme || 'dark'
  );
}

function renderPosterModal() {
  if (!state.posterUrl) return '';
  const layout = state.posterLayout || 'portrait';
  const theme = state.posterTheme || 'dark';
  const sizeBadge = layout === 'landscape' ? '16:9 · 1920×1080' : '9:16 · 1080×1920';

  return `
    <div class="modal-backdrop" id="poster-backdrop">
      <div class="modal-dialog poster-dialog" role="dialog" aria-modal="true" aria-label="纪念海报工作室">
        <div class="modal-head">
          <div class="modal-title">${uiIcon('poster', 16)} <span>纪念海报</span> <span class="poster-dim-pill">${sizeBadge}</span></div>
          <button type="button" class="btn ghost icon-btn" id="btn-modal-close" title="关闭">${uiIcon('close', 14)}</button>
        </div>

        <div class="poster-controls-bar">
          <div class="range-switch" role="tablist" aria-label="海报版式">
            <button type="button" class="range-btn icon-tab ${layout === 'portrait' ? 'active' : ''}" data-poster-layout="portrait">${uiIcon('portrait', 12)} <span>竖屏</span></button>
            <button type="button" class="range-btn icon-tab ${layout === 'landscape' ? 'active' : ''}" data-poster-layout="landscape">${uiIcon('landscape', 12)} <span>横屏</span></button>
          </div>
          <div class="range-switch" role="tablist" aria-label="海报风格">
            <button type="button" class="range-btn icon-tab ${theme === 'dark' ? 'active' : ''}" data-poster-theme="dark">${uiIcon('moon', 12)} <span>暗夜</span></button>
            <button type="button" class="range-btn icon-tab ${theme === 'light' ? 'active' : ''}" data-poster-theme="light">${uiIcon('sun', 12)} <span>雅白</span></button>
            <button type="button" class="range-btn icon-tab ${theme === 'gold' ? 'active' : ''}" data-poster-theme="gold">${uiIcon('crown', 12)} <span>黑金</span></button>
          </div>
        </div>

        ${state.posterStatus ? `<div class="notice-ok">${escapeHtml(state.posterStatus)}</div>` : ''}
        ${state.posterError ? `<div class="banner-err">${escapeHtml(state.posterError)}</div>` : ''}

        <div class="poster-stage ${theme === 'light' ? 'is-light' : ''}">
          <img src="${state.posterUrl}" alt="Antigravity AI 编程能量年鉴海报" class="poster-img is-${layout}" />
        </div>

        <div class="modal-actions">
          <span class="poster-kbd-hint">快捷键 <code>Ctrl+C</code> 一键复制</span>
          <div class="modal-action-btns">
            <button type="button" class="btn primary icon-btn" id="btn-poster-copy" data-tip="将高清海报 PNG 写入系统剪贴板，可直接 Ctrl+V 粘贴到微信/飞书/文档">${uiIcon(state.posterCopied ? 'check' : 'copy', 14)} <span>${state.posterCopied ? '已复制图片' : '复制图片'}</span></button>
            <button type="button" class="btn subtle icon-btn" id="btn-poster-save-local">${uiIcon('save', 14)} <span>保存到图片目录</span></button>
            <button type="button" class="btn ghost icon-btn" id="btn-poster-download">${uiIcon('download', 14)} <span>下载 PNG</span></button>
          </div>
        </div>
      </div>
    </div>
  `;
}

function buildRadarInspectorHtml(radar, activeKey) {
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

function renderPulseRadarSection(data) {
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

function renderLangDnaRibbon(data) {
  const langs = Array.isArray(data.languages) ? data.languages : [];
  if (!langs.length) return '';
  return `
    <section class="surface lang-ribbon" aria-label="代码语言占比">
      <div class="lang-ribbon-top">
        <span class="lang-ribbon-ico" title="代码语言 DNA 分布">${uiIcon('code', 15)}</span>
        <div class="lang-ribbon-chips">
          ${langs
            .slice(0, 8)
            .map(
              (l) =>
                `<span class="lang-badge-chip" data-tip-color="${escapeHtml(l.color || '#64748b')}" title="${escapeHtml(l.name)} · 占比 ${l.pct}% · 读写 ${l.count.toLocaleString()} 次">${renderRichLangIcon(l.name, l.color || '#64748b', 20)}<span class="lang-dot-pct">${l.pct}%</span></span>`
            )
            .join('')}
        </div>
      </div>
      <div class="lang-dna-bar ribbon-bar">
        ${langs
          .map(
            (l) =>
              `<span class="lang-seg" style="width:${Math.max(1.5, Number(l.pct || 0))}%;background:${escapeHtml(l.color || '#64748b')}" data-tip-color="${escapeHtml(l.color || '#64748b')}" title="${escapeHtml(l.name)} · 占比 ${l.pct}% · 读写 ${l.count.toLocaleString()} 次"></span>`
          )
          .join('')}
      </div>
    </section>
  `;
}

function renderEngineeringInner(data) {
  const topConvs = Array.isArray(data.topConvs) ? data.topConvs : [];
  const sw = data.swarm || {};
  const weekly = Array.isArray(data.weeklyModels) ? data.weeklyModels : [];
  const activeEngTab = state.engTab === 'swarm' ? 'swarm' : 'convs';
  const epicSort = ['calls', 'maxCtx'].includes(state.epicSort) ? state.epicSort : 'fresh';

  let engBodyHtml = '';
  if (activeEngTab === 'swarm') {
    const parents = Array.isArray(sw.topParents) ? sw.topParents : [];
    const maxCh = Math.max(1, ...parents.map((p) => Number(p.children || 0)));
    engBodyHtml = `
      <div class="swarm-stats-row">
        <div class="swarm-stat" title="主指挥任务数"><div class="swarm-stat-n">${uiIcon('crown', 13)} ${sw.parents || 0}</div><div class="swarm-stat-l">主指挥任务</div></div>
        <div class="swarm-stat" title="派生子代理总数"><div class="swarm-stat-n">${uiIcon('tree', 13)} ${sw.subs || 0}</div><div class="swarm-stat-l">派生子代理</div></div>
        <div class="swarm-stat" title="单任务最高子代理峰值"><div class="swarm-stat-n">${uiIcon('peak', 13)} ${sw.maxChildren || 0}</div><div class="swarm-stat-l">单场峰值</div></div>
        <div class="swarm-stat" title="最大子代理嵌套深度"><div class="swarm-stat-n">${uiIcon('layers', 13)} L${sw.maxDepth || 0}</div><div class="swarm-stat-l">最大深度</div></div>
      </div>
      <div class="eng-list">
        ${parents
          .slice(0, 4)
          .map((p) => {
            const pct = Math.max(8, Math.round((Number(p.children || 0) / maxCh) * 100));
            return `
              <div class="eng-row" title="${escapeHtml(p.title)}">
                <span class="lev-icon" style="width:26px;height:26px">${uiIcon('tree', 13)}</span>
                <div class="eng-row-main">
                  <div class="eng-top">
                    <span class="eng-title">${escapeHtml(p.title)}</span>
                    <span class="eng-metric">${uiIcon('tree', 11)} ${p.children}</span>
                  </div>
                  <div class="eng-bar-bg"><div class="eng-bar-fill" style="width:${pct}%;background:#38bdf8"></div></div>
                </div>
              </div>`;
          })
          .join('')}
      </div>`;
  } else {
    const sortedConvs = [...topConvs].sort((a, b) => Number(b[epicSort] || 0) - Number(a[epicSort] || 0));
    const maxMetric = Math.max(1, ...sortedConvs.map((c) => Number(c[epicSort] || 0)));
    engBodyHtml = `
      <div class="epic-sort-bar">
        <span class="epic-sort-lbl">排序维度</span>
        <div class="epic-sort-pills">
          <button type="button" class="mini-jump ${epicSort === 'fresh' ? 'active' : ''}" data-epic-sort="fresh">净耗</button>
          <button type="button" class="mini-jump ${epicSort === 'calls' ? 'active' : ''}" data-epic-sort="calls">轮次</button>
          <button type="button" class="mini-jump ${epicSort === 'maxCtx' ? 'active' : ''}" data-epic-sort="maxCtx">上下文</button>
        </div>
      </div>
      <div class="eng-list">${sortedConvs
      .slice(0, 5)
      .map((c) => {
        const pct = Math.max(4, Math.round((Number(c[epicSort] || 0) / maxMetric) * 100));
        const canInspect = Boolean(c.id && data.convDetails?.[c.id]);
        const brandCol = getModelBrandSpec(c.topModel).color || '#3de066';
        return `
          <div class="eng-row ${canInspect ? 'is-clickable' : ''}" ${
            canInspect ? `data-conv-id="${escapeHtml(c.id)}" tabindex="0" role="button"` : ''
          } data-tip="${escapeHtml(c.title)} · ${escapeHtml(c.workspace || '默认工作区')} · 净耗 ${fmtNum(c.fresh)} · ${(c.calls || 0).toLocaleString()} 轮 · 峰值窗 ${fmtNum(c.maxCtx || 0)}" data-tip-color="${escapeHtml(brandCol)}" data-tip-hint="${canInspect ? '点击打开单场对话透视详情' : ''}">
            ${renderModelLogo(c.topModel, 28, true)}
            <div class="eng-row-main">
              <div class="eng-top">
                <span class="eng-title">${escapeHtml(c.title)}</span>
                <span class="eng-metrics-pair">
                  <span class="eng-metric">${uiIcon('output', 11)} ${fmtNum(c.fresh)}</span>
                  <span class="ic-num">${uiIcon('bolt', 10)} ${(c.calls || 0).toLocaleString()} 轮</span>
                  ${epicSort === 'maxCtx' && c.maxCtx ? `<span class="ic-num sky">${fmtNum(c.maxCtx)}</span>` : ''}
                </span>
              </div>
              <div class="eng-bar-bg"><div class="eng-bar-fill" style="width:${pct}%;background:${escapeHtml(brandCol)}"></div></div>
            </div>
          </div>`;
      })
      .join('')}</div>`;
  }

  // Visual model logo legend for weekly chart (zero text model names!)
  const weeklySeen = [];
  for (const wk of weekly) {
    for (const seg of wk.segments || []) {
      const br = getModelBrandSpec(seg.model);
      if (!weeklySeen.some((x) => x.key === br.key)) {
        weeklySeen.push({ key: br.key, model: seg.model, color: br.color });
      }
    }
  }

  return `
      <section class="surface">
        <div class="section-head">
          <div class="sec-title-line">
            <h2 class="section-title">${uiIcon(activeEngTab === 'swarm' ? 'tree' : 'swords', 16)} <span>${activeEngTab === 'swarm' ? '子代理集群' : '史诗战局'}</span></h2>
          </div>
          <div class="range-switch" role="tablist" aria-label="战局维度">
            <button type="button" class="range-btn icon-tab ${activeEngTab === 'convs' ? 'active' : ''}" data-eng-tab="convs" title="史诗级对话">${uiIcon('swords', 11)} <span>战局</span></button>
            <button type="button" class="range-btn icon-tab ${activeEngTab === 'swarm' ? 'active' : ''}" data-eng-tab="swarm" title="子代理集群">${uiIcon('tree', 11)} <span>集群</span></button>
          </div>
        </div>
        ${engBodyHtml}
      </section>

      <section class="surface">
        <div class="section-head">
          <div class="sec-title-line">
            <h2 class="section-title">${uiIcon(state.trendTab === 'curve' ? 'trend' : 'bars', 16)} <span>${state.trendTab === 'curve' ? '近 14 天走势' : '周算力演进'}</span></h2>
          </div>
          <div class="range-switch" role="tablist" aria-label="趋势视图">
            <button type="button" class="range-btn icon-tab ${state.trendTab !== 'curve' ? 'active' : ''}" data-trend-tab="weekly" title="周模型算力演进">${uiIcon('bars', 11)} <span>周趋</span></button>
            <button type="button" class="range-btn icon-tab ${state.trendTab === 'curve' ? 'active' : ''}" data-trend-tab="curve" title="近 14 天算力走势曲线">${uiIcon('trend', 11)} <span>14天</span></button>
          </div>
        </div>
        ${
          state.trendTab === 'curve'
            ? renderRecentTrendSvg(data.days || {}, data.lastDate || data.today || '', fmtNum)
            : `
              ${renderWeeklyModelsSvg(weekly, fmtNum)}
              <div class="weekly-logo-legend">
                ${weeklySeen
                  .slice(0, 7)
                  .map(
                    (m) =>
                      `<span class="weekly-logo-item" title="${escapeHtml(m.model)}">${renderModelLogo(m.model, 24, true)}</span>`
                  )
                  .join('')}
              </div>`
        }
      </section>
  `;
}

function renderEngineeringSection(data) {
  return `
    ${renderLangDnaRibbon(data)}
    <div class="eng-split" id="sec-engineering">
      ${renderEngineeringInner(data)}
    </div>
  `;
}

function renderCockpitNav() {
  const navItems = [
    ['kpi-bar', '总览'],
    ['sec-heatmap', '热力图'],
    ['sec-insights', '洞察参照'],
    ['sec-arsenal', '武器库'],
    ['sec-engineering', '史诗战局'],
    ['sec-autonomy', '自主续航'],
    ['sec-medals', '成就殿堂'],
    ['sec-rhythm', '作息模型'],
  ];
  const winOpts = [
    [0, '全周期'],
    [30, '30天'],
    [7, '7天'],
  ];
  const cur = state.activeSection || 'kpi-bar';
  const curWin = Number(state.windowDays || 0);
  return `
    <nav class="cockpit-nav" aria-label="驾驶舱快速导航">
      <div class="cockpit-pills">
        ${navItems
          .map(
            ([id, lbl]) =>
              `<button type="button" class="cockpit-nav-btn ${cur === id ? 'active' : ''}" data-nav-sec="${id}">${escapeHtml(lbl)}</button>`
          )
          .join('')}
      </div>
      <div class="cockpit-utils">
        <div class="range-switch win-switch" role="tablist" aria-label="全局统计时间窗">
          ${winOpts
            .map(
              ([wd, lbl]) =>
                `<button type="button" class="range-btn ${curWin === wd ? 'active' : ''}" data-win-days="${wd}">${escapeHtml(lbl)}</button>`
            )
            .join('')}
        </div>
        <button type="button" class="cockpit-util-btn" id="btn-open-cmdk" title="搜索任意对话、日期或工作区 (Ctrl+K)">${uiIcon('search', 12)} <span>搜战局</span> <kbd>⌘K</kbd></button>
        <button type="button" class="cockpit-util-btn" id="btn-export-md" title="一键复制或导出 Markdown 研发战绩周报">${uiIcon('exportMd', 12)} <span>导出战报</span></button>
      </div>
    </nav>
  `;
}

function render() {
  const root = document.getElementById('app');
  if (!root) return;

  const data = state.data;
  if (!data) {
    root.innerHTML = `<div class="shell"><div class="empty">正在汇总历史对话日志…</div></div>`;
    return;
  }

  const s = data.summary || {};
  const effTheme = resolveEffectiveTheme();

  root.innerHTML = `
    ${renderMedalDefsSprite()}
    <div class="shell">
      <header class="topbar">
        <div class="brand-lockup">
          ${uiIcon('brand', 36, 'app-brand-mark')}
          <div>
            <div class="title-row">
              <h1>Token 战绩墙</h1>
              <span class="streak-pill" title="当前连续活跃">${uiIcon('fire', 12)} ${s.currentStreak || 0}天连击</span>
            </div>
            <div class="header-chips">
              <span class="hdr-chip" title="累计活跃天数">${uiIcon('calendar', 11)} ${s.activeDays || 0}天活跃</span>
              <span class="hdr-chip" title="主对话 + 子代理">${uiIcon('chat', 11)} ${s.mainConvs || 0}主+${s.subConvs || 0}子</span>
              <span class="hdr-chip" title="总交互次数">${uiIcon('bolt', 11)} ${fmtNum(s.totalCalls)}次交互</span>
            </div>
          </div>
        </div>
        <div class="actions">
          <button type="button" class="btn subtle icon-btn" id="btn-open-stories" title="战绩回顾 Stories">${uiIcon('play', 13)}</button>
          <div class="theme-pill" role="group" aria-label="明暗主题切换">
            <button type="button" class="theme-btn ${effTheme === 'dark' ? 'active' : ''}" data-theme-set="dark" title="夜间模式">${uiIcon('moon', 13)}</button>
            <button type="button" class="theme-btn ${effTheme === 'light' ? 'active' : ''}" data-theme-set="light" title="日间模式">${uiIcon('sun', 13)}</button>
          </div>
          <button class="btn primary icon-btn" id="btn-export-png" title="生成纪念海报">${uiIcon('poster', 14)}</button>
          <button class="btn ghost icon-btn" id="btn-refresh" title="刷新统计" ${state.busy ? 'disabled' : ''}>${uiIcon('refresh', 14)}</button>
        </div>
      </header>

      ${renderCockpitNav()}
      ${state.errorMsg ? `<div class="banner-err">${escapeHtml(state.errorMsg)}</div>` : ''}

      ${renderKpiSection(data)}
      ${renderPulseRadarSection(data)}

      ${renderHeatmapSection(data)}
      <div id="sec-insights-wrap">${renderInsightsFinopsSection(data, state, { fmtNum, escapeHtml })}</div>
      <div id="sec-arsenal-wrap">${renderArsenalSection(data, state, { fmtNum, escapeHtml })}</div>
      ${renderEngineeringSection(data)}
      <div id="sec-autonomy-wrap">${renderAutonomySection(data, state, { fmtNum, escapeHtml })}</div>
      ${renderAchievementsSection(data)}

      <div class="split-2" id="sec-rhythm">
        ${renderHourlySection(data)}
        ${renderModelsSection(data)}
      </div>
    </div>
    <div id="ag-toast" class="ag-toast" role="status" aria-live="polite"></div>
  `;

  bindEvents(data);
  upgradeNativeTooltips(root);
  renderModals();
}

let _toastTimer = null;
function showToast(msg) {
  const el = document.getElementById('ag-toast');
  if (!el || !msg) return;
  el.textContent = msg;
  el.classList.add('is-open');
  clearTimeout(_toastTimer);
  _toastTimer = setTimeout(() => {
    el.classList.remove('is-open');
  }, 2600);
}

function renderModals() {
  const modalRoot = document.getElementById('modal-root');
  if (!modalRoot) return;
  const data = state.data;
  if (!data) {
    modalRoot.innerHTML = '';
    return;
  }

  let selConv = null;
  if (state.selectedConvId) {
    selConv = data.convDetails?.[state.selectedConvId] || null;
    if (!selConv) {
      const idxHit = (data.convIndex || []).find((x) => x.id === state.selectedConvId);
      if (state.loadingConvId === state.selectedConvId) {
        selConv = { id: state.selectedConvId, loading: true, title: idxHit?.title || '加载中…', workspace: idxHit?.workspace || '' };
      }
    }
  }

  modalRoot.innerHTML = `
    ${renderPosterModal()}
    ${renderBadgeModal(data)}
    ${state.storiesOpen ? renderStoriesModal(data, state.storySlide, fmtNum, escapeHtml) : ''}
    ${selConv ? renderSessionModal(selConv, { fmtNum, escapeHtml }) : ''}
    ${state.cmdkOpen ? renderCommandPaletteModal(data, state.cmdkQuery, state.cmdkIdx, { fmtNum, escapeHtml }) : ''}
  `;

  bindModalEvents(data);
  upgradeNativeTooltips(modalRoot);
  hideSmartTooltip(true);
}

async function openConvDetail(data, cid) {
  if (!cid) return;
  if (data.convDetails?.[cid]) {
    state.selectedConvId = cid;
    state.loadingConvId = null;
    renderModals();
    return;
  }
  state.selectedConvId = cid;
  state.loadingConvId = cid;
  renderModals();
  try {
    const res = await app.callServerTool({ name: 'get_session_detail', arguments: { conv_id: cid } });
    if (res?.structuredContent?.id) {
      data.convDetails = data.convDetails || {};
      data.convDetails[cid] = res.structuredContent;
    } else {
      showToast('未获取到该对话的详细文件日志');
      state.selectedConvId = null;
    }
  } catch {
    showToast('加载对话明细失败，请稍后重试');
    state.selectedConvId = null;
  } finally {
    state.loadingConvId = null;
    renderModals();
  }
}

function bindConvClicks(scope, data) {
  if (!scope) return;
  scope.querySelectorAll('[data-conv-id]').forEach((el) => {
    const open = () => {
      const cid = el.getAttribute('data-conv-id');
      if (cid) openConvDetail(data, cid);
    };
    el.addEventListener('click', open);
    el.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        open();
      }
    });
  });
}

function rerenderInsights(data) {
  const wrap = document.getElementById('sec-insights-wrap');
  if (!wrap) return;
  wrap.innerHTML = renderInsightsFinopsSection(data, state, { fmtNum, escapeHtml });
  wrap.querySelectorAll('[data-finops-tab]').forEach((el) => {
    el.addEventListener('click', () => {
      state.finopsTab = el.getAttribute('data-finops-tab') || 'finops';
      rerenderInsights(data);
    });
  });
  bindConvClicks(wrap, data);
  upgradeNativeTooltips(wrap);
  hideSmartTooltip(true);
}

function rerenderArsenal(data) {
  const wrap = document.getElementById('sec-arsenal-wrap');
  if (!wrap) return;
  wrap.innerHTML = renderArsenalSection(data, state, { fmtNum, escapeHtml });
  wrap.querySelectorAll('[data-arsenal-tab]').forEach((el) => {
    el.addEventListener('click', () => {
      state.arsenalTab = el.getAttribute('data-arsenal-tab') || 'actions';
      rerenderArsenal(data);
    });
  });
  wrap.querySelectorAll('[data-proj-tab]').forEach((el) => {
    el.addEventListener('click', () => {
      state.projTab = el.getAttribute('data-proj-tab') || 'files';
      rerenderArsenal(data);
    });
  });
  upgradeNativeTooltips(wrap);
  hideSmartTooltip(true);
}

function rerenderEngineering(data) {
  const wrap = document.getElementById('sec-engineering');
  if (!wrap) return;
  wrap.innerHTML = renderEngineeringInner(data);
  bindEngineeringEvents(wrap, data);
  upgradeNativeTooltips(wrap);
  hideSmartTooltip(true);
}

async function updateCustomPhrases(data, nextList) {
  const clean = [];
  const seen = new Set();
  for (const raw of nextList || []) {
    const s = String(raw || '').trim();
    if (!s || s.length > 24) continue;
    const low = s.toLowerCase();
    if (seen.has(low)) continue;
    seen.add(low);
    clean.push(s);
    if (clean.length >= 12) break;
  }
  try {
    await app.callServerTool({ name: 'save_ui_prefs', arguments: { custom_phrases: clean } });
    await refresh(state.windowDays);
  } catch {
    showToast('保存自定义通配符失败');
  }
}

function rerenderAutonomy(data) {
  const wrap = document.getElementById('sec-autonomy-wrap');
  if (!wrap) return;
  wrap.innerHTML = renderAutonomySection(data, state, { fmtNum, escapeHtml });
  bindAutonomyEvents(wrap, data);
  upgradeNativeTooltips(wrap);
  hideSmartTooltip(true);
}

function bindAutonomyEvents(scope, data) {
  if (!scope) return;
  scope.querySelectorAll('[data-auto-tab]').forEach((el) => {
    el.addEventListener('click', () => {
      state.autonomyTab = el.getAttribute('data-auto-tab') === 'phrases' ? 'phrases' : 'runs';
      rerenderAutonomy(data);
    });
  });
  const submitCustom = () => {
    const inp = scope.querySelector('#custom-phrase-input');
    const val = String(inp?.value || '').trim();
    if (!val) return;
    const cur = Array.isArray(data?.prefs?.customPhrases) ? data.prefs.customPhrases : [];
    if (cur.some((x) => x.toLowerCase() === val.toLowerCase())) {
      showToast('该通配符规则已存在');
      return;
    }
    updateCustomPhrases(data, [...cur, val]);
  };
  scope.querySelector('#btn-add-phrase')?.addEventListener('click', submitCustom);
  scope.querySelector('#custom-phrase-input')?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      submitCustom();
    }
  });
  scope.querySelectorAll('[data-del-phrase]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const targetPat = btn.getAttribute('data-del-phrase') || '';
      const cur = Array.isArray(data?.prefs?.customPhrases) ? data.prefs.customPhrases : [];
      updateCustomPhrases(
        data,
        cur.filter((x) => x !== targetPat)
      );
    });
  });
  bindConvClicks(scope, data);
}

function bindEngineeringEvents(scope, data) {
  if (!scope) return;
  scope.querySelectorAll('[data-eng-tab]').forEach((el) => {
    el.addEventListener('click', () => {
      state.engTab = el.getAttribute('data-eng-tab') || 'convs';
      rerenderEngineering(data);
    });
  });
  scope.querySelectorAll('[data-trend-tab]').forEach((el) => {
    el.addEventListener('click', () => {
      state.trendTab = el.getAttribute('data-trend-tab') || 'weekly';
      rerenderEngineering(data);
    });
  });
  scope.querySelectorAll('[data-epic-sort]').forEach((el) => {
    el.addEventListener('click', () => {
      state.epicSort = el.getAttribute('data-epic-sort') || 'fresh';
      rerenderEngineering(data);
    });
  });
  bindConvClicks(scope, data);
}

function selectDayPartial(data, dayKey) {
  if (!dayKey) return;
  state.selectedDate = dayKey;
  document.querySelectorAll('.sq[data-day]').forEach((sq) => {
    sq.classList.toggle('selected', sq.getAttribute('data-day') === dayKey);
  });
  const dayStrip = document.querySelector('.day-strip');
  if (dayStrip) {
    dayStrip.innerHTML = buildDayStripInnerHtml(data, dayKey);
    dayStrip.querySelectorAll('.day-jump-btns [data-day]').forEach((btn) => {
      btn.addEventListener('click', () => selectDayPartial(data, btn.getAttribute('data-day')));
    });
    bindConvClicks(dayStrip, data);
    upgradeNativeTooltips(dayStrip);
  }
  hideSmartTooltip(true);
}

function selectHourPartial(data, hr) {
  const chrono = data.chronotype || {};
  const metric = state.hourlyMetric || 'calls';
  const hourlyCalls = Array.isArray(chrono.hourlyCalls) ? chrono.hourlyCalls : new Array(24).fill(0);
  const hourlyFresh = Array.isArray(chrono.hourlyFresh) ? chrono.hourlyFresh : new Array(24).fill(0);
  const hourly = metric === 'fresh' ? hourlyFresh : hourlyCalls;
  const peakHr = hourly.indexOf(Math.max(...hourly));

  state.selectedHour = state.selectedHour === hr ? null : hr;
  const focusHr = state.selectedHour !== null && state.selectedHour !== undefined ? state.selectedHour : peakHr;

  document.querySelectorAll('.hr-col[data-hour]').forEach((col) => {
    col.classList.toggle('active', Number(col.getAttribute('data-hour')) === focusHr);
  });
  const focusBar = document.getElementById('hourly-focus-bar');
  if (focusBar) {
    focusBar.innerHTML = buildHourlyFocusHtml(focusHr, peakHr, hourlyCalls, hourlyFresh);
    upgradeNativeTooltips(focusBar);
  }
  hideSmartTooltip(true);
}

function bindEvents(data) {
  document.querySelectorAll('[data-day]').forEach((el) => {
    el.addEventListener('click', () => {
      selectDayPartial(data, el.getAttribute('data-day'));
    });
  });

  document.querySelectorAll('[data-range]').forEach((el) => {
    el.addEventListener('click', () => {
      state.rangeMode = el.getAttribute('data-range') || 'auto';
      render();
    });
  });

  document.querySelectorAll('[data-hm-metric]').forEach((el) => {
    el.addEventListener('click', () => {
      state.heatmapMetric = el.getAttribute('data-hm-metric') || 'fresh';
      render();
    });
  });

  document.querySelectorAll('[data-badge-sort]').forEach((el) => {
    el.addEventListener('click', () => {
      state.badgeSort = el.getAttribute('data-badge-sort') || 'default';
      render();
    });
  });

  document.querySelectorAll('[data-hourly-metric]').forEach((el) => {
    el.addEventListener('click', () => {
      state.hourlyMetric = el.getAttribute('data-hourly-metric') || 'calls';
      render();
    });
  });

  document.querySelectorAll('[data-hour]').forEach((el) => {
    el.addEventListener('click', () => {
      selectHourPartial(data, Number(el.getAttribute('data-hour')));
    });
  });

  document.querySelectorAll('[data-model-sort]').forEach((el) => {
    el.addEventListener('click', () => {
      state.modelSort = el.getAttribute('data-model-sort') || 'fresh';
      render();
    });
  });

  document.querySelectorAll('[data-badge-cat]').forEach((el) => {
    el.addEventListener('click', () => {
      state.badgeCat = el.getAttribute('data-badge-cat') || 'all';
      render();
    });
  });

  document.querySelectorAll('[data-badge-id]').forEach((el) => {
    el.addEventListener('click', () => {
      state.selectedBadgeId = el.getAttribute('data-badge-id');
      renderModals();
    });
  });

  document.getElementById('btn-refresh')?.addEventListener('click', () => refresh());

  document.getElementById('btn-export-png')?.addEventListener('click', () => {
    try {
      state.posterUrl = generatePosterDataUrl(data);
      state.posterStatus = '';
      state.posterError = '';
      state.posterCopied = false;
      renderModals();
    } catch (e) {
      state.errorMsg = `生成海报失败：${e?.message || e}`;
      render();
    }
  });

  const granSlider = document.getElementById('heatmap-granularity');
  granSlider?.addEventListener('input', (e) => {
    const val = Number(e.target.value);
    state.granularity = val;
    applyLiveGranularityDom(data, state.heatmapMetric || 'fresh', val);
  });
  granSlider?.addEventListener('change', (e) => {
    persistGranularity(Number(e.target.value));
  });
  document.getElementById('btn-gran-reset')?.addEventListener('click', () => {
    const s = document.getElementById('heatmap-granularity');
    if (s) s.value = '50';
    applyLiveGranularityDom(data, state.heatmapMetric || 'fresh', 50);
    persistGranularity(50);
  });

  document.querySelectorAll('[data-theme-set]').forEach((el) => {
    el.addEventListener('click', () => {
      const m = el.getAttribute('data-theme-set');
      if (m === 'dark' || m === 'light') persistThemeMode(m);
    });
  });

  document.querySelectorAll('[data-finops-tab]').forEach((el) => {
    el.addEventListener('click', () => {
      state.finopsTab = el.getAttribute('data-finops-tab') || 'finops';
      rerenderInsights(data);
    });
  });

  bindConvClicks(document.getElementById('sec-insights-wrap'), data);

  document.querySelectorAll('[data-arsenal-tab]').forEach((el) => {
    el.addEventListener('click', () => {
      state.arsenalTab = el.getAttribute('data-arsenal-tab') || 'actions';
      rerenderArsenal(data);
    });
  });

  document.querySelectorAll('[data-proj-tab]').forEach((el) => {
    el.addEventListener('click', () => {
      state.projTab = el.getAttribute('data-proj-tab') || 'files';
      rerenderArsenal(data);
    });
  });

  bindEngineeringEvents(document.getElementById('sec-engineering'), data);
  bindAutonomyEvents(document.getElementById('sec-autonomy-wrap'), data);
  bindConvClicks(document.querySelector('.day-strip'), data);

  document.querySelectorAll('[data-win-days]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const wd = Number(btn.getAttribute('data-win-days') || 0);
      if (wd !== Number(state.windowDays || 0)) {
        refresh(wd);
      }
    });
  });

  document.querySelectorAll('[data-nav-sec]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-nav-sec');
      state.activeSection = id;
      document.querySelectorAll('[data-nav-sec]').forEach((b) => b.classList.toggle('active', b === btn));
      const target = document.getElementById(id);
      if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  });

  document.getElementById('btn-open-cmdk')?.addEventListener('click', () => {
    state.cmdkOpen = true;
    state.cmdkQuery = '';
    state.cmdkIdx = 0;
    renderModals();
    setTimeout(() => document.getElementById('cmdk-input')?.focus(), 20);
  });

  document.getElementById('btn-export-md')?.addEventListener('click', async () => {
    const md = buildMarkdownReport(data, fmtNum);
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(md);
        showToast('已复制 Markdown 战绩报告到剪贴板！');
        return;
      }
    } catch {}
    try {
      const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.download = `antigravity-report-${data.today || 'summary'}.md`;
      a.href = url;
      a.click();
      URL.revokeObjectURL(url);
      showToast('已导出 Markdown 战绩报告 (.md)！');
    } catch {
      showToast('报告生成完成，请重试复制');
    }
  });

  const updateRadarInspector = (key) => {
    state.activeRadarKey = key;
    const panel = document.getElementById('radar-inspector');
    if (panel) {
      const meta = RADAR_AXIS_META[key] || { color: 'var(--accent)' };
      panel.style.setProperty('--ri-c', meta.color);
      panel.innerHTML = buildRadarInspectorHtml(data.radarStats || [], key);
    }
    document.querySelectorAll('[data-radar-key]').forEach((node) => {
      node.classList.toggle('is-active', node.getAttribute('data-radar-key') === key);
    });
  };
  document.querySelectorAll('[data-radar-key]').forEach((el) => {
    const k = el.getAttribute('data-radar-key');
    if (!k) return;
    el.addEventListener('mouseenter', () => updateRadarInspector(k));
    el.addEventListener('click', () => updateRadarInspector(k));
    el.addEventListener('focus', () => updateRadarInspector(k));
  });
  const avgChip = document.getElementById('radar-avg-chip');
  avgChip?.addEventListener('mouseenter', () => updateRadarInspector('__avg__'));
  avgChip?.addEventListener('click', () => updateRadarInspector('__avg__'));
  avgChip?.addEventListener('focus', () => updateRadarInspector('__avg__'));

  document.getElementById('btn-open-stories')?.addEventListener('click', () => {
    state.storiesOpen = true;
    state.storySlide = 0;
    renderModals();
  });
}

function bindModalEvents(data) {
  document.getElementById('btn-badge-close')?.addEventListener('click', () => {
    state.selectedBadgeId = null;
    renderModals();
  });

  document.getElementById('badge-backdrop')?.addEventListener('click', (e) => {
    if (e.target && e.target.id === 'badge-backdrop') {
      state.selectedBadgeId = null;
      renderModals();
    }
  });

  document.querySelectorAll('[data-poster-layout]').forEach((el) => {
    el.addEventListener('click', () => {
      state.posterLayout = el.getAttribute('data-poster-layout') || 'portrait';
      state.posterStatus = '';
      state.posterError = '';
      state.posterUrl = generatePosterDataUrl(data);
      renderModals();
    });
  });

  document.querySelectorAll('[data-poster-theme]').forEach((el) => {
    el.addEventListener('click', () => {
      state.posterTheme = el.getAttribute('data-poster-theme') || 'dark';
      state.posterStatus = '';
      state.posterError = '';
      state.posterUrl = generatePosterDataUrl(data);
      renderModals();
    });
  });

  document.getElementById('btn-modal-close')?.addEventListener('click', () => {
    state.posterUrl = '';
    renderModals();
  });

  document.getElementById('poster-backdrop')?.addEventListener('click', (e) => {
    if (e.target && e.target.id === 'poster-backdrop') {
      state.posterUrl = '';
      renderModals();
    }
  });

  document.getElementById('btn-poster-copy')?.addEventListener('click', () => copyPosterImage());

  document.getElementById('btn-poster-save-local')?.addEventListener('click', async () => {
    state.posterStatus = '';
    state.posterError = '';
    renderModals();
    try {
      const res = await app.callServerTool({
        name: 'save_poster_png',
        arguments: { data_url: state.posterUrl },
      });
      if (res?.isError) {
        state.posterError = res.content?.[0]?.text || '保存失败';
      } else {
        const p = res?.structuredContent?.savedPath || '';
        state.posterStatus = p ? `已保存到本地：${p}` : (res.content?.[0]?.text || '已保存');
      }
    } catch (e) {
      state.posterError = `保存失败：${e?.message || e}`;
    }
    renderModals();
  });

  document.getElementById('btn-poster-download')?.addEventListener('click', async () => {
    const fname = `antigravity-poster-${state.posterLayout || 'portrait'}-${data.today || 'keepsake'}.png`;
    try {
      const caps = app.getHostCapabilities?.();
      if (caps?.downloadFile && state.posterUrl.includes(',')) {
        const b64 = state.posterUrl.split(',', 2)[1];
        const res = await app.downloadFile({
          contents: [{ type: 'resource', resource: { uri: `file:///${fname}`, mimeType: 'image/png', blob: b64 } }],
        });
        if (!res?.isError) {
          state.posterStatus = `已调用宿主另存 PNG：${fname}`;
          state.posterError = '';
          renderModals();
          return;
        }
      }
      const a = document.createElement('a');
      a.download = fname;
      a.href = state.posterUrl;
      a.click();
      state.posterStatus = '已触发 PNG 下载（如无反应可点「保存到图片目录」）。';
      state.posterError = '';
    } catch (e) {
      state.posterError = String(e?.message || e);
    }
    renderModals();
  });

  document.getElementById('btn-story-close')?.addEventListener('click', () => {
    state.storiesOpen = false;
    renderModals();
  });

  document.getElementById('story-backdrop')?.addEventListener('click', (e) => {
    if (e.target && e.target.id === 'story-backdrop') {
      state.storiesOpen = false;
      renderModals();
    }
  });

  document.getElementById('btn-story-prev')?.addEventListener('click', () => {
    state.storySlide = Math.max(0, state.storySlide - 1);
    renderModals();
  });

  document.getElementById('btn-story-next')?.addEventListener('click', () => {
    state.storySlide = Math.min(5, state.storySlide + 1);
    renderModals();
  });

  document.querySelectorAll('[data-story-jump]').forEach((el) => {
    el.addEventListener('click', () => {
      state.storySlide = Number(el.getAttribute('data-story-jump') || 0);
      renderModals();
    });
  });

  document.getElementById('btn-story-to-poster')?.addEventListener('click', () => {
    state.storiesOpen = false;
    state.posterStatus = '';
    state.posterError = '';
    state.posterUrl = generatePosterDataUrl(data);
    renderModals();
  });

  document.getElementById('btn-session-close')?.addEventListener('click', () => {
    state.selectedConvId = null;
    renderModals();
  });

  document.getElementById('session-backdrop')?.addEventListener('click', (e) => {
    if (e.target && e.target.id === 'session-backdrop') {
      state.selectedConvId = null;
      renderModals();
    }
  });

  document.getElementById('btn-cmdk-close')?.addEventListener('click', () => {
    state.cmdkOpen = false;
    renderModals();
  });

  document.getElementById('cmdk-backdrop')?.addEventListener('click', (e) => {
    if (e.target && e.target.id === 'cmdk-backdrop') {
      state.cmdkOpen = false;
      renderModals();
    }
  });

  const bindCmdkResultClicks = () => {
    document.querySelectorAll('[data-cmdk-conv]').forEach((el) => {
      el.addEventListener('click', () => {
        const cid = el.getAttribute('data-cmdk-conv');
        if (cid) {
          state.cmdkOpen = false;
          openConvDetail(data, cid);
        }
      });
    });
    document.querySelectorAll('[data-cmdk-sec]').forEach((el) => {
      el.addEventListener('click', () => {
        const secId = el.getAttribute('data-cmdk-sec');
        state.cmdkOpen = false;
        renderModals();
        const target = secId ? document.getElementById(secId) : null;
        if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    });
  };
  bindCmdkResultClicks();

  document.getElementById('cmdk-input')?.addEventListener('input', (e) => {
    state.cmdkQuery = e.target.value || '';
    state.cmdkIdx = 0;
    const jumps = document.querySelector('.cmdk-jumps');
    if (jumps) jumps.style.display = state.cmdkQuery.trim() ? 'none' : '';
    const items = getFilteredCmdkConvs(data, state.cmdkQuery);
    const resBox = document.getElementById('cmdk-results');
    if (resBox) {
      resBox.innerHTML = items.length
        ? items
            .map(
              (c, idx) => `<button type="button" class="cmdk-item ${idx === 0 ? 'is-active' : ''}" data-cmdk-conv="${escapeHtml(c.id)}">
                ${renderModelLogo(c.topModel, 24, true)}
                <div class="cmdk-item-main">
                  <div class="cmdk-item-title">${escapeHtml(c.title)}</div>
                  <div class="cmdk-item-meta">
                    <span>${escapeHtml(c.workspace || '默认工作区')}</span>
                    <span>· ${escapeHtml(c.lastDate || c.firstDate || '')}</span>
                    <span>· 峰值窗 ${fmtNum(c.maxCtx || 0)}</span>
                  </div>
                </div>
                <div class="cmdk-item-right">
                  <strong>${fmtNum(c.fresh)}</strong>
                  <span>${Number(c.calls || 0).toLocaleString()} 轮</span>
                </div>
              </button>`
            )
            .join('')
        : `<div class="empty-mini">未找到匹配「${escapeHtml(state.cmdkQuery)}」的历史战局</div>`;
      bindCmdkResultClicks();
    }
  });
}

async function refresh(winDays = state.windowDays) {
  if (state.busy) return;
  const targetWin = Number(winDays || 0);
  const winChanged = targetWin !== Number(state.windowDays || 0);
  state.windowDays = targetWin;
  if (winChanged) {
    state.selectedDate = null;
    state.selectedHour = null;
    state.rangeMode = 'auto';
  }
  state.busy = true;
  render();
  try {
    const res = await app.callServerTool({ name: 'get_heatmap_data', arguments: { window_days: targetWin } });
    if (res?.structuredContent) {
      state.data = res.structuredContent;
      state.windowDays = Number(res.structuredContent.windowDays ?? targetWin);
      hydratePrefsFromData(state.data);
      state.errorMsg = '';
    }
  } catch (err) {
    state.errorMsg = String(err?.message || err);
  } finally {
    state.busy = false;
    render();
  }
}

app.ontoolinput = () => render();
app.ontoolresult = (r) => {
  if (r?.structuredContent?.days) {
    state.data = r.structuredContent;
    state.windowDays = Number(r.structuredContent.windowDays || 0);
    hydratePrefsFromData(state.data);
    state.errorMsg = '';
    render();
  }
};
app.onhostcontextchanged = (ctx) => applyTheme(ctx);

let tickerTimer = null;

function startKpiTicker() {
  if (tickerTimer) return;
  tickerTimer = setInterval(() => {
    if (!state.data || state.posterUrl || state.selectedBadgeId || state.storiesOpen || document.hidden) return;
    state.kpiStep += 1;
    const defs = buildKpiDefs(state.data);
    document.querySelectorAll('.kpi-cell[data-kpi-idx]').forEach((cell) => {
      const idx = Number(cell.getAttribute('data-kpi-idx'));
      const item = defs[idx];
      if (!item || item.slides.length <= 1) return;
      const slideIdx = getKpiSlideIdx(idx, item.slides.length);
      setTimeout(() => {
        if (!cell.isConnected) return;
        transitionKpiCell(cell, item.slides[slideIdx]);
      }, idx * 90);
    });
  }, 3600);
}

let _copyResetTimer = null;

async function copyPosterImage() {
  if (!state.posterUrl) return;
  state.posterStatus = '正在复制高清海报到剪贴板…';
  state.posterError = '';
  state.posterCopied = false;
  renderModals();

  // Tier 1: Native Browser Clipboard API (fast path when iframe allows clipboard-write)
  try {
    if (navigator.clipboard && typeof window.ClipboardItem !== 'undefined') {
      const resp = await fetch(state.posterUrl);
      const blob = await resp.blob();
      await navigator.clipboard.write([new window.ClipboardItem({ 'image/png': blob })]);
      state.posterCopied = true;
      state.posterStatus = '已复制高清海报到剪贴板，可直接 Ctrl+V 粘贴发送！';
      state.posterError = '';
      renderModals();
      clearTimeout(_copyResetTimer);
      _copyResetTimer = setTimeout(() => {
        state.posterCopied = false;
        if (state.posterUrl) renderModals();
      }, 2400);
      return;
    }
  } catch {
    // Fall through to native host MCP clipboard writer (works inside sandboxed iframes!)
  }

  // Tier 2: Local MCP Server Native System Clipboard Writer
  try {
    const res = await app.callServerTool({
      name: 'copy_poster_clipboard',
      arguments: { data_url: state.posterUrl },
    });
    if (res?.isError) {
      state.posterStatus = '';
      state.posterError = res.content?.[0]?.text || '复制图片失败，请尝试「保存到图片目录」';
    } else {
      state.posterCopied = true;
      state.posterStatus = res?.content?.[0]?.text || '已复制高清海报到系统剪贴板，可直接 Ctrl+V 粘贴！';
      state.posterError = '';
      clearTimeout(_copyResetTimer);
      _copyResetTimer = setTimeout(() => {
        state.posterCopied = false;
        if (state.posterUrl) renderModals();
      }, 2400);
    }
  } catch (e) {
    state.posterStatus = '';
    state.posterError = `复制失败：${e?.message || e}`;
  }
  renderModals();
}

async function boot() {
  window.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      if (state.data) {
        state.cmdkOpen = !state.cmdkOpen;
        state.cmdkQuery = '';
        state.cmdkIdx = 0;
        renderModals();
        if (state.cmdkOpen) setTimeout(() => document.getElementById('cmdk-input')?.focus(), 20);
      }
      return;
    }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'c' && state.posterUrl) {
      const sel = window.getSelection?.()?.toString?.() || '';
      if (!sel) {
        e.preventDefault();
        copyPosterImage();
        return;
      }
    }
    if (e.key === 'Escape' && (state.selectedConvId || state.cmdkOpen || state.selectedBadgeId || state.posterUrl || state.storiesOpen)) {
      state.selectedConvId = null;
      state.cmdkOpen = false;
      state.selectedBadgeId = null;
      state.posterUrl = '';
      state.storiesOpen = false;
      renderModals();
    } else if (state.cmdkOpen && (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'Enter')) {
      const items = getFilteredCmdkConvs(state.data, state.cmdkQuery);
      if (!items.length) return;
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        state.cmdkIdx = (state.cmdkIdx + 1) % items.length;
        document.querySelectorAll('.cmdk-item').forEach((n, i) => n.classList.toggle('is-active', i === state.cmdkIdx));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        state.cmdkIdx = (state.cmdkIdx - 1 + items.length) % items.length;
        document.querySelectorAll('.cmdk-item').forEach((n, i) => n.classList.toggle('is-active', i === state.cmdkIdx));
      } else if (e.key === 'Enter') {
        const picked = items[state.cmdkIdx] || items[0];
        if (picked) {
          e.preventDefault();
          state.cmdkOpen = false;
          openConvDetail(state.data, picked.id);
        }
      }
    } else if (state.storiesOpen && e.key === 'ArrowRight') {
      state.storySlide = Math.min(5, state.storySlide + 1);
      renderModals();
    } else if (state.storiesOpen && e.key === 'ArrowLeft') {
      state.storySlide = Math.max(0, state.storySlide - 1);
      renderModals();
    }
  });
  syncThemeToDom(false);
  initSmartTooltips();
  render();
  startKpiTicker();
  await app.connect();
  applyTheme(app.getHostContext());
  if (!state.data) {
    await refresh();
  }
  let _scrollRaf = 0;
  window.addEventListener(
    'scroll',
    () => {
      if (_scrollRaf || !state.data) return;
      _scrollRaf = requestAnimationFrame(() => {
        _scrollRaf = 0;
        const ids = ['kpi-bar', 'sec-heatmap', 'sec-insights', 'sec-arsenal', 'sec-engineering', 'sec-autonomy', 'sec-medals', 'sec-rhythm'];
        let activeId = ids[0];
        for (const id of ids) {
          const el = document.getElementById(id);
          if (el && el.getBoundingClientRect().top <= 140) activeId = id;
        }
        if (state.activeSection !== activeId) {
          state.activeSection = activeId;
          document.querySelectorAll('[data-nav-sec]').forEach((b) => {
            b.classList.toggle('active', b.getAttribute('data-nav-sec') === activeId);
          });
        }
      });
    },
    { passive: true }
  );
}

boot().catch((err) => {
  state.errorMsg = String(err?.message || err);
  render();
});
