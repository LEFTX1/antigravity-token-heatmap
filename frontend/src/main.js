import {
  App,
  applyDocumentTheme,
  applyHostFonts,
  applyHostStyleVariables,
} from './bridge/mcp_bridge.js';
import {
  readLocalGranularity,
  writeLocalGranularity,
  readLocalTheme,
  writeLocalTheme,
  escapeHtml,
  fmtNum,
} from './utils/format.js';
import { initSmartTooltips, upgradeNativeTooltips, hideSmartTooltip } from './utils/tooltip.js';
import { uiIcon, renderModelLogo } from './visual/icons.js';
import { renderMedalDefsSprite } from './visual/medal_art.js';
import { RADAR_AXIS_META } from './visual/charts.js';
import {
  buildKpiDefs,
  getKpiSlideIdx,
  transitionKpiCell,
  renderKpiSection,
  buildRadarInspectorHtml,
  renderPulseRadarSection,
  buildHourlyFocusHtml,
  renderHourlySection,
  renderModelsSection,
} from './components/kpi_pulse.js';
import {
  applyLiveGranularityDom,
  buildDayStripInnerHtml,
  renderHeatmapSection,
  renderAchievementsSection,
  renderBadgeModal,
} from './components/heatmap_grid.js';
import {
  renderEngineeringInner,
  renderEngineeringSection,
  generatePosterDataUrl,
  renderPosterModal,
} from './components/engineering.js';
import {
  renderInsightsFinopsSection,
  renderArsenalSection,
  renderAutonomySection,
} from './components/insights.js';
import {
  renderSessionModal,
  renderCommandPaletteModal,
  getFilteredCmdkConvs,
  buildMarkdownReport,
} from './components/session_modal.js';
import { renderStoriesModal } from './components/stories_modal.js';
import { renderUpdateModal, resolveInstallCommand } from './components/update_modal.js';
import { renderLiveSection, renderLiveInner } from './components/live_cockpit.js';
import { bindCurveInteractions } from './visual/live_curve_chart.js';

const APP_VERSION = '3.5.0';
const DEFAULT_REPO_URL = 'https://github.com/LEFTX1/antigravity-token-heatmap';
const app = new App({ name: 'Token Heatmap', version: APP_VERSION }, {});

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
  phraseSide: 'user',
  selectedConvId: null,
  loadingConvId: null,
  windowDays: 0,
  cmdkOpen: false,
  cmdkQuery: '',
  cmdkIdx: 0,
  activeSection: 'kpi-bar',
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
  posterCopied: false,
  activeRadarKey: '',
  kpiStep: 0,
  updateModalOpen: false,
  updateChecking: false,
  updateApplying: false,
  updateInfo: null,
  updateNotice: '',
  updateErr: '',
  liveScope: 'running',
  liveSortBy: 'fresh',
  liveSortDir: 'desc',
  liveIncludeSubagents: true,
  livePinRunning: true,
  liveQuery: '',
  liveSelectedId: '',
  liveCompareId: '',
  liveLens: 'cum',
  liveAxisMode: 'seq',
  liveCumMetric: 'cf',
  livePollEnabled: true,
  liveBusy: false,
  liveZoomRange: [0, 1],
  liveZoomCurve: null,
  liveFocusTurnId: 0,
  liveReplayFrac: null,
  liveReplayActive: false,
  liveCurveCache: {},
  modalCurveLens: 'cum',
  modalCurveZoom: [0, 1],
};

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

function renderCockpitNav() {
  const navItems = [
    ['kpi-bar', '总览'],
    ['sec-live', '实时曲线'],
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
  const upd = state.updateInfo;
  const hasNew = Boolean(upd?.has_update && !upd?.restart_required);
  const restartReq = Boolean(upd?.restart_required);
  const updCur = upd?.current_version || APP_VERSION;
  const updLatest = upd?.latest_version || updCur;
  const updBtnCls = hasNew
    ? 'btn subtle icon-btn upd-btn has-new'
    : restartReq
      ? 'btn subtle icon-btn upd-btn has-restart'
      : 'btn subtle icon-btn upd-btn';
  const updTip = hasNew
    ? `发现新版本 v${updLatest}（当前 v${updCur}）· 点击查看`
    : restartReq
      ? `已更新至 v${updLatest} · 请重载插件或重启客户端生效`
      : `检查更新 · 当前 v${updCur}`;
  const updInner = hasNew
    ? `${uiIcon('update', 13)}<span class="new-badge">NEW</span>`
    : restartReq
      ? uiIcon('check', 14)
      : uiIcon('update', 14);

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
          <button type="button" class="${updBtnCls}" id="btn-update" title="${escapeHtml(updTip)}">${updInner}</button>
          <button class="btn primary icon-btn" id="btn-export-png" title="生成纪念海报">${uiIcon('poster', 14)}</button>
          <button class="btn ghost icon-btn" id="btn-refresh" title="刷新统计" ${state.busy ? 'disabled' : ''}>${uiIcon('refresh', 14)}</button>
        </div>
      </header>

      ${renderCockpitNav()}
      ${state.errorMsg ? `<div class="banner-err">${escapeHtml(state.errorMsg)}</div>` : ''}

      ${renderKpiSection(data, { state, effectiveTheme: effTheme })}
      ${renderLiveSection(data, state)}
      ${renderPulseRadarSection(data, { state })}

      ${renderHeatmapSection(data, { state })}
      <div id="sec-insights-wrap">${renderInsightsFinopsSection(data, state, { fmtNum, escapeHtml })}</div>
      <div id="sec-arsenal-wrap">${renderArsenalSection(data, state, { fmtNum, escapeHtml })}</div>
      ${renderEngineeringSection(data, { state })}
      <div id="sec-autonomy-wrap">${renderAutonomySection(data, state, { fmtNum, escapeHtml })}</div>
      ${renderAchievementsSection(data, { state })}

      <div class="split-2" id="sec-rhythm">
        ${renderHourlySection(data, { state })}
        ${renderModelsSection(data, { state })}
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
        selConv = {
          id: state.selectedConvId,
          loading: true,
          title: idxHit?.title || '加载中…',
          workspace: idxHit?.workspace || '',
        };
      }
    }
  }

  modalRoot.innerHTML = `
    ${renderPosterModal({ state })}
    ${renderBadgeModal(data, { state })}
    ${state.storiesOpen ? renderStoriesModal(data, state.storySlide, fmtNum, escapeHtml) : ''}
    ${selConv ? renderSessionModal(selConv, { fmtNum, escapeHtml, modalCurveLens: state.modalCurveLens, modalCurveZoom: state.modalCurveZoom }) : ''}
    ${state.cmdkOpen ? renderCommandPaletteModal(data, state.cmdkQuery, state.cmdkIdx, { fmtNum, escapeHtml }) : ''}
    ${renderUpdateModal(state, { appVersion: APP_VERSION, defaultRepoUrl: DEFAULT_REPO_URL, escapeHtml })}
  `;

  bindModalEvents(data);
  upgradeNativeTooltips(modalRoot);
  hideSmartTooltip(true);
}

async function openConvDetail(data, cid) {
  if (!cid) return;
  state.modalCurveZoom = [0, 1];
  const isLiveRunning = Boolean(
    (data.liveSessions?.sessions || []).some((s) => s.id === cid && s.runState !== 'idle')
  );
  if (data.convDetails?.[cid] && data.convDetails[cid].curve && !isLiveRunning) {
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
  wrap.innerHTML = renderEngineeringInner(data, { state });
  bindEngineeringEvents(wrap, data);
  upgradeNativeTooltips(wrap);
  hideSmartTooltip(true);
}

let _replayTimer = null;
function stopCurveReplay() {
  if (_replayTimer) {
    clearInterval(_replayTimer);
    _replayTimer = null;
  }
  state.liveReplayActive = false;
  state.liveReplayFrac = null;
}

function toggleCurveReplay(data) {
  if (state.liveReplayActive) {
    stopCurveReplay();
    rerenderLive(data);
    return;
  }
  state.liveReplayActive = true;
  state.liveReplayFrac = 0.04;
  rerenderLive(data);
  const tStart = performance.now();
  const durMs = 3000;
  _replayTimer = setInterval(() => {
    const prog = Math.min(1, (performance.now() - tStart) / durMs);
    state.liveReplayFrac = 0.04 + prog * 0.96;
    if (prog >= 1) {
      stopCurveReplay();
    }
    rerenderLive(data);
  }, 45);
}

function getActiveLiveCurve(data) {
  const live = data?.liveSessions || {};
  const cid = state.liveSelectedId || live.selectedId || '';
  if (state.liveZoomCurve && state.liveZoomCurve.id === cid) return state.liveZoomCurve;
  if (live.selectedCurve && live.selectedCurve.id === cid) return live.selectedCurve;
  return state.liveCurveCache?.[cid] || null;
}

function focusPromptTurnZoom(data, turnId, startStep, endStep) {
  const tid = Number(turnId || 0);
  if (!tid || state.liveFocusTurnId === tid) {
    state.liveFocusTurnId = 0;
    state.liveZoomRange = [0, 1];
    rerenderLive(data);
    return;
  }
  const curve = getActiveLiveCurve(data);
  const pts = Array.isArray(curve?.points) ? curve.points : [];
  if (!pts.length) return;
  state.liveFocusTurnId = tid;
  const birthTs = Number(curve.birthTs || pts[0].t || 0);
  const lastTs = Number(curve.lastTs || pts[pts.length - 1].t || birthTs);
  const spanTs = Math.max(1, lastTs - birthTs);

  let loI = pts.findIndex((p) => Number(p.tid || 0) === tid || Number(p.s || 0) >= Number(startStep || 0));
  let hiI = -1;
  for (let i = pts.length - 1; i >= 0; i--) {
    if (Number(pts[i].tid || 0) === tid || Number(pts[i].s || 0) <= Number(endStep || 0)) {
      hiI = i;
      break;
    }
  }
  if (loI < 0) loI = 0;
  if (hiI < loI) hiI = Math.min(pts.length - 1, loI + 2);
  const padI = Math.max(1, Math.round(pts.length * 0.025));
  const i0 = Math.max(0, loI - padI);
  const i1 = Math.min(pts.length - 1, hiI + padI);
  const posFor = (idx) =>
    state.liveAxisMode === 'time'
      ? Math.max(0, Math.min(1, (Number(pts[idx].t || birthTs) - birthTs) / spanTs))
      : idx / Math.max(1, pts.length - 1);
  const loF = Math.max(0, posFor(i0));
  const hiF = Math.min(1, Math.max(loF + 0.06, posFor(i1)));
  state.liveZoomRange = [loF, hiF];
  rerenderLive(data);
}

let _liveFilterTimer = null;
async function fetchSingleCurve(data, cid, extra = {}) {
  if (!cid) return null;
  try {
    const res = await app.callServerTool({
      name: 'get_session_curve',
      arguments: {
        conv_id: cid,
        include_subagents: state.liveIncludeSubagents !== false,
        ...extra,
      },
    });
    const curve = res?.structuredContent;
    if (curve?.id) {
      state.liveCurveCache = state.liveCurveCache || {};
      state.liveCurveCache[curve.id] = curve;
      return curve;
    }
  } catch {}
  return null;
}

async function syncLiveSessions({ silent = false } = {}) {
  const data = state.data;
  if (!data || state.liveBusy) return;
  if (silent && document.activeElement?.id === 'live-filter-input') return;
  state.liveBusy = true;
  try {
    const res = await app.callServerTool({
      name: 'get_live_sessions',
      arguments: {
        scope: state.liveScope || 'running',
        sort_by: state.liveSortBy || 'fresh',
        sort_dir: state.liveSortDir || 'desc',
        include_subagents: state.liveIncludeSubagents !== false,
        selected_id: state.liveSelectedId || '',
        query: state.liveQuery || '',
        pin_running: state.livePinRunning !== false,
      },
    });
    const livePayload = res?.structuredContent;
    if (livePayload && Array.isArray(livePayload.sessions)) {
      data.liveSessions = livePayload;
      if (livePayload.selectedCurve?.id) {
        state.liveCurveCache = state.liveCurveCache || {};
        state.liveCurveCache[livePayload.selectedCurve.id] = livePayload.selectedCurve;
        if (!state.liveSelectedId || !livePayload.sessions.some((s) => s.id === state.liveSelectedId)) {
          state.liveSelectedId = livePayload.selectedCurve.id;
        }
      }
      if (!silent || (!state.liveReplayActive && !state.cmdkOpen && !state.posterUrl && !state.storiesOpen)) {
        rerenderLive(data);
      }
    }
  } catch (err) {
    if (!silent) showToast(`实时刷新失败：${err?.message || err}`);
  } finally {
    state.liveBusy = false;
  }
}

function rerenderLive(data) {
  const wrap = document.getElementById('sec-live');
  if (!wrap || !data) return;
  const wasFilterFocused = document.activeElement?.id === 'live-filter-input';
  const selPos = wasFilterFocused ? document.activeElement.selectionStart : null;
  wrap.innerHTML = renderLiveInner(data, state);
  bindLiveEvents(wrap, data);
  upgradeNativeTooltips(wrap);
  hideSmartTooltip(true);
  if (wasFilterFocused) {
    const inp = document.getElementById('live-filter-input');
    if (inp) {
      inp.focus();
      if (selPos !== null) inp.setSelectionRange(selPos, selPos);
    }
  }
}

function bindLiveEvents(scope, data) {
  if (!scope) return;
  scope.querySelectorAll('[data-live-select]').forEach((el) => {
    const pick = async () => {
      const cid = el.getAttribute('data-live-select');
      if (!cid) return;
      stopCurveReplay();
      state.liveSelectedId = cid;
      state.liveZoomRange = [0, 1];
      state.liveZoomCurve = null;
      state.liveFocusTurnId = 0;
      if (state.liveCompareId === cid) state.liveCompareId = '';
      rerenderLive(data);
      if (!state.liveCurveCache?.[cid] || data.liveSessions?.selectedCurve?.id !== cid) {
        await fetchSingleCurve(data, cid);
        rerenderLive(data);
      }
    };
    el.addEventListener('click', (e) => {
      if (e.target.closest('[data-live-compare]')) return;
      pick();
    });
    el.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        pick();
      }
    });
  });

  scope.querySelectorAll('[data-live-compare]').forEach((btn) => {
    btn.addEventListener('click', async (e) => {
      e.stopPropagation();
      const cid = btn.getAttribute('data-live-compare') || '';
      if (!cid) return;
      state.liveCompareId = state.liveCompareId === cid ? '' : cid;
      rerenderLive(data);
      if (state.liveCompareId && !state.liveCurveCache?.[state.liveCompareId]) {
        await fetchSingleCurve(data, state.liveCompareId);
        rerenderLive(data);
      }
    });
  });

  scope.querySelectorAll('[data-live-scope]').forEach((btn) => {
    btn.addEventListener('click', () => {
      stopCurveReplay();
      state.liveScope = btn.getAttribute('data-live-scope') || 'running';
      state.liveZoomRange = [0, 1];
      state.liveFocusTurnId = 0;
      syncLiveSessions();
    });
  });

  scope.querySelectorAll('[data-live-sort]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.liveSortBy = btn.getAttribute('data-live-sort') || 'fresh';
      syncLiveSessions();
    });
  });

  scope.querySelector('#btn-live-dir')?.addEventListener('click', () => {
    state.liveSortDir = state.liveSortDir === 'asc' ? 'desc' : 'asc';
    syncLiveSessions();
  });

  scope.querySelector('#btn-live-sub')?.addEventListener('click', () => {
    state.liveIncludeSubagents = !(state.liveIncludeSubagents !== false);
    state.liveCurveCache = {};
    syncLiveSessions();
  });

  scope.querySelector('#btn-live-pin')?.addEventListener('click', () => {
    state.livePinRunning = !(state.livePinRunning !== false);
    syncLiveSessions();
  });

  scope.querySelector('#btn-live-poll')?.addEventListener('click', () => {
    state.livePollEnabled = !(state.livePollEnabled !== false);
    rerenderLive(data);
    if (state.livePollEnabled) syncLiveSessions({ silent: true });
  });

  scope.querySelector('#btn-live-sync')?.addEventListener('click', () => {
    syncLiveSessions();
  });

  scope.querySelector('#live-filter-input')?.addEventListener('input', (e) => {
    state.liveQuery = e.target.value || '';
    clearTimeout(_liveFilterTimer);
    _liveFilterTimer = setTimeout(() => syncLiveSessions({ silent: false }), 160);
  });

  scope.querySelectorAll('[data-live-lens]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.liveLens = btn.getAttribute('data-live-lens') || 'cum';
      rerenderLive(data);
    });
  });

  scope.querySelectorAll('[data-live-cmetric]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.liveCumMetric = btn.getAttribute('data-live-cmetric') || 'cf';
      rerenderLive(data);
    });
  });

  scope.querySelectorAll('[data-live-axis]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.liveAxisMode = btn.getAttribute('data-live-axis') || 'seq';
      state.liveZoomRange = [0, 1];
      rerenderLive(data);
    });
  });

  const stepZoom = (factor) => {
    const [lo, hi] = Array.isArray(state.liveZoomRange) ? state.liveZoomRange : [0, 1];
    const span = hi - lo;
    const nextSpan = Math.max(0.05, Math.min(1, span * factor));
    if (nextSpan >= 0.995) {
      state.liveZoomRange = [0, 1];
      state.liveFocusTurnId = 0;
    } else {
      const mid = (lo + hi) / 2;
      let nLo = mid - nextSpan / 2;
      let nHi = mid + nextSpan / 2;
      if (nLo < 0) {
        nHi -= nLo;
        nLo = 0;
      }
      if (nHi > 1) {
        nLo -= nHi - 1;
        nHi = 1;
      }
      state.liveZoomRange = [Math.max(0, nLo), Math.min(1, nHi)];
    }
    rerenderLive(data);
  };

  scope.querySelector('#btn-curve-zoom-in')?.addEventListener('click', () => stepZoom(0.65));
  scope.querySelector('#btn-curve-zoom-out')?.addEventListener('click', () => stepZoom(1.5));
  scope.querySelector('#btn-curve-zoom-reset')?.addEventListener('click', () => {
    state.liveZoomRange = [0, 1];
    state.liveFocusTurnId = 0;
    rerenderLive(data);
  });
  scope.querySelector('#btn-curve-replay')?.addEventListener('click', () => toggleCurveReplay(data));
  scope.querySelector('#btn-clear-turn-focus')?.addEventListener('click', () => {
    state.liveFocusTurnId = 0;
    state.liveZoomRange = [0, 1];
    rerenderLive(data);
  });

  scope.querySelectorAll('[data-focus-turn]').forEach((btn) => {
    btn.addEventListener('click', () => {
      focusPromptTurnZoom(
        data,
        btn.getAttribute('data-focus-turn'),
        btn.getAttribute('data-turn-s0'),
        btn.getAttribute('data-turn-s1')
      );
    });
  });

  bindCurveInteractions(scope, {
    onZoomChange: (nextRange) => {
      stopCurveReplay();
      state.liveZoomRange = nextRange;
      if (nextRange[0] <= 0.005 && nextRange[1] >= 0.995) {
        state.liveFocusTurnId = 0;
      }
      rerenderLive(data);
    },
  });
  bindConvClicks(scope, data);
}

async function savePhrasePref(argKey, nextList) {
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
    await app.callServerTool({ name: 'save_ui_prefs', arguments: { [argKey]: clean } });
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
  scope.querySelectorAll('[data-phrase-side]').forEach((el) => {
    el.addEventListener('click', () => {
      state.phraseSide = el.getAttribute('data-phrase-side') === 'ai' ? 'ai' : 'user';
      rerenderAutonomy(data);
    });
  });

  const bindRuleInput = (inputSel, btnSel, delAttr, prefField, toolArg) => {
    const submit = () => {
      const inp = scope.querySelector(inputSel);
      const val = String(inp?.value || '').trim();
      if (!val) return;
      const cur = Array.isArray(data?.prefs?.[prefField]) ? data.prefs[prefField] : [];
      if (cur.some((x) => x.toLowerCase() === val.toLowerCase())) {
        showToast('该通配符规则已存在');
        return;
      }
      savePhrasePref(toolArg, [...cur, val]);
    };
    scope.querySelector(btnSel)?.addEventListener('click', submit);
    scope.querySelector(inputSel)?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        submit();
      }
    });
    scope.querySelectorAll(`[${delAttr}]`).forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const targetPat = btn.getAttribute(delAttr) || '';
        const cur = Array.isArray(data?.prefs?.[prefField]) ? data.prefs[prefField] : [];
        savePhrasePref(toolArg, cur.filter((x) => x !== targetPat));
      });
    });
  };

  bindRuleInput('#custom-phrase-input', '#btn-add-phrase', 'data-del-phrase', 'customPhrases', 'custom_phrases');
  bindRuleInput('#custom-ai-phrase-input', '#btn-add-ai-phrase', 'data-del-ai-phrase', 'customAiPhrases', 'custom_ai_phrases');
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
    el.addEventListener('click', () => selectDayPartial(data, el.getAttribute('data-day')));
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
    el.addEventListener('click', () => selectHourPartial(data, Number(el.getAttribute('data-hour'))));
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
  document.getElementById('btn-update')?.addEventListener('click', () => {
    state.updateModalOpen = true;
    state.updateErr = '';
    renderModals();
    if (!state.updateInfo || !state.updateInfo.ok) {
      checkPluginUpdate(true, false);
    }
  });
  document.getElementById('btn-export-png')?.addEventListener('click', () => {
    try {
      state.posterUrl = generatePosterDataUrl(data, { state });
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
  granSlider?.addEventListener('change', (e) => persistGranularity(Number(e.target.value)));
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
  bindLiveEvents(document.getElementById('sec-live'), data);
  bindConvClicks(document.querySelector('.day-strip'), data);

  document.querySelectorAll('[data-win-days]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const wd = Number(btn.getAttribute('data-win-days') || 0);
      if (wd !== Number(state.windowDays || 0)) refresh(wd);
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
      state.posterUrl = generatePosterDataUrl(data, { state });
      renderModals();
    });
  });
  document.querySelectorAll('[data-poster-theme]').forEach((el) => {
    el.addEventListener('click', () => {
      state.posterTheme = el.getAttribute('data-poster-theme') || 'dark';
      state.posterStatus = '';
      state.posterError = '';
      state.posterUrl = generatePosterDataUrl(data, { state });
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
    state.posterUrl = generatePosterDataUrl(data, { state });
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
  document.querySelectorAll('[data-modal-clens]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.modalCurveLens = btn.getAttribute('data-modal-clens') || 'cum';
      renderModals();
    });
  });
  bindCurveInteractions(document.getElementById('session-backdrop'), {
    onZoomChange: (nextRange) => {
      state.modalCurveZoom = nextRange;
      renderModals();
    },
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
  document.getElementById('btn-upd-close')?.addEventListener('click', () => {
    state.updateModalOpen = false;
    renderModals();
  });
  document.getElementById('update-backdrop')?.addEventListener('click', (e) => {
    if (e.target && e.target.id === 'update-backdrop') {
      state.updateModalOpen = false;
      renderModals();
    }
  });
  document.getElementById('btn-upd-recheck')?.addEventListener('click', () => checkPluginUpdate(true, false));
  document.getElementById('btn-upd-apply')?.addEventListener('click', () => applyPluginUpdateNow());
  document.getElementById('btn-upd-copy')?.addEventListener('click', async () => {
    const cmd = resolveInstallCommand(state.updateInfo, DEFAULT_REPO_URL);
    try {
      await navigator.clipboard.writeText(cmd);
      showToast('已复制更新命令到剪贴板');
    } catch {
      state.updateErr = `请手动复制命令：${cmd}`;
      renderModals();
    }
  });
  document.getElementById('btn-upd-repo')?.addEventListener('click', async () => {
    const url = state.updateInfo?.release_url || state.updateInfo?.repo_url || DEFAULT_REPO_URL;
    try {
      if (typeof app.openLink === 'function' && app.getHostCapabilities?.()?.openLinks) {
        await app.openLink({ url });
        return;
      }
    } catch {}
    try {
      await navigator.clipboard.writeText(url);
      showToast('已复制 GitHub 仓库链接');
    } catch {
      showToast(url);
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
      if (state.data.server_version && state.data.server_version !== APP_VERSION && !state.updateInfo) {
        state.updateInfo = { ok: true, current_version: state.data.server_version, latest_version: APP_VERSION, has_update: false, restart_required: true, pending_restart_version: APP_VERSION };
      }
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
    if (state.data.server_version && state.data.server_version !== APP_VERSION && !state.updateInfo) {
      state.updateInfo = { ok: true, current_version: state.data.server_version, latest_version: APP_VERSION, has_update: false, restart_required: true, pending_restart_version: APP_VERSION };
    }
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
      const slideIdx = getKpiSlideIdx(idx, item.slides.length, state.kpiStep);
      setTimeout(() => {
        if (!cell.isConnected) return;
        transitionKpiCell(cell, item.slides[slideIdx]);
      }, idx * 90);
    });
  }, 3600);
}

let _livePollTimer = null;
function startLivePoller() {
  if (_livePollTimer) return;
  _livePollTimer = setInterval(() => {
    if (!state.data || state.livePollEnabled === false || state.liveBusy || state.liveReplayActive || document.hidden) return;
    if (state.posterUrl || state.selectedBadgeId || state.storiesOpen || state.cmdkOpen || state.updateModalOpen) return;
    syncLiveSessions({ silent: true });
  }, 3000);
}

let _copyResetTimer = null;
async function copyPosterImage() {
  if (!state.posterUrl) return;
  state.posterStatus = '正在复制高清海报到剪贴板…';
  state.posterError = '';
  state.posterCopied = false;
  renderModals();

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
  } catch {}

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

const fmtUpdErr = (err) => {
  const s = String(err?.message || err || '');
  return /not found on mcp server|permission_denied|unknown tool/i.test(s)
    ? '后台 MCP 服务仍为旧版本，请在 Customizations 中重载插件或重启客户端后重试。'
    : s;
};

async function checkPluginUpdate(force = false, silent = false) {
  if (state.updateChecking) return;
  state.updateChecking = true;
  if (!silent) {
    state.updateErr = '';
    renderModals();
  }
  try {
    const res = await app.callServerTool({ name: 'check_plugin_update', arguments: { force: Boolean(force) } });
    const sc = res?.structuredContent;
    if (sc && sc.current_version) {
      state.updateInfo = sc;
      state.updateErr = !silent && sc.ok === false ? sc.error || '检查更新失败' : '';
    }
  } catch (err) {
    if (!silent) state.updateErr = fmtUpdErr(err);
  } finally {
    state.updateChecking = false;
    const anyModal = Boolean(
      state.selectedConvId ||
        state.cmdkOpen ||
        state.selectedBadgeId ||
        state.posterUrl ||
        state.storiesOpen ||
        state.updateModalOpen
    );
    if (!anyModal && state.data) render();
    else renderModals();
  }
}

async function applyPluginUpdateNow() {
  if (state.updateApplying) return;
  state.updateApplying = true;
  state.updateErr = '';
  state.updateNotice = '';
  renderModals();
  try {
    const res = await app.callServerTool({ name: 'apply_plugin_update', arguments: {} });
    const sc = res?.structuredContent;
    if (res?.isError || !sc?.ok) {
      state.updateErr = sc?.error || res?.content?.[0]?.text || '更新失败，请使用下方命令手动升级';
    } else {
      state.updateInfo = { ...(state.updateInfo || {}), ...sc, has_update: false, restart_required: true };
      state.updateNotice = sc.message || `已更新至 v${sc.updated_version || ''}，请重载插件或重启客户端生效。`;
      showToast(sc.auto_reloaded ? '已更新并自动重载 MCP，请重开面板' : '更新包已写入，请重载插件生效');
    }
  } catch (err) {
    state.updateErr = fmtUpdErr(err);
  } finally {
    state.updateApplying = false;
    renderModals();
  }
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
  const modalOpen = Boolean(
    state.selectedConvId ||
      state.cmdkOpen ||
      state.selectedBadgeId ||
      state.posterUrl ||
      state.storiesOpen ||
      state.updateModalOpen
  );
  if (e.key === 'Escape' && modalOpen) {
      state.selectedConvId = null;
      state.cmdkOpen = false;
      state.selectedBadgeId = null;
      state.posterUrl = '';
      state.storiesOpen = false;
      state.updateModalOpen = false;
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
  startLivePoller();
  await app.connect();
  applyTheme(app.getHostContext());
  if (!state.data) {
    await refresh();
  }
  setTimeout(() => {
    checkPluginUpdate(false, true).catch(() => {});
  }, 450);
  let _scrollRaf = 0;
  window.addEventListener(
    'scroll',
    () => {
      if (_scrollRaf || !state.data) return;
      _scrollRaf = requestAnimationFrame(() => {
        _scrollRaf = 0;
        const ids = ['kpi-bar', 'sec-live', 'sec-heatmap', 'sec-insights', 'sec-arsenal', 'sec-engineering', 'sec-autonomy', 'sec-medals', 'sec-rhythm'];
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
