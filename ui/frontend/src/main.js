import { bindPosterPreview } from './visual/poster_preview.js';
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
  readPinnedBadges,
  writePinnedBadges,
  readLocalCollapsedSections,
  writeLocalCollapsedSections,
  isModuleRevealed,
  escapeHtml,
  fmtNum,
} from './utils/format.js';
import { initSmartTooltips, upgradeNativeTooltips, hideSmartTooltip } from './utils/tooltip.js';
import {
  prefersReducedMotion,
  suppressTransitionsOnce,
  syncSlidingIndicator,
  syncAllIndicators,
  animateKpiNumbers,
  playBootEntrance,
  animateModuleCollapse,
  animateDrawerReveal,
  syncModalTransitions,
  closeModalWithMotion,
  flashButtonStatus,
} from './utils/motion.js';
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
} from './components/kpi_pulse.js';
import {
  applyLiveGranularityDom,
  computeMedalCols,
  normalizeHeatmapMetric,
  renderHeatmapSection,
  renderAchievementsSection,
  renderBadgeModal,
  getFilteredSortedMedals,
} from './components/heatmap_grid.js';
import {
  renderLangDnaRibbon,
  bindLanguageZoo,
  renderBattlegroundsCard,
  bindBattlePileCanvas,
  generatePosterCanvas,
  renderPosterModal,
} from './components/engineering.js';
import {
  renderInsightsFinopsSection,
  renderArsenalDockHtml,
} from './components/insights.js';
import {
  renderWorldTreeSection,
  bindWorldTreeCanvas,
} from './visual/world_tree.js';
import { bindCashCannonStage } from './visual/cash_cannon.js';
import {
  renderSessionModal,
  renderCommandPaletteModal,
  renderCmdkResultRows,
  renderConvTagModal,
  getFilteredCmdkConvs,
} from './components/session_modal.js';
import { renderStoriesModal } from './components/stories_modal.js';
import { renderUpdateModal, resolveInstallCommand } from './components/update_modal.js';
import { renderLiveSection, renderLiveInner, renderLiveStageHtml } from './components/live_cockpit.js';
import { bindCurveInteractions, flyCurve } from './visual/live_curve_chart.js';
import { setSceneHostSurface, setSceneModalBlocked } from './visual/scene.js';
import { initStageResizers } from './utils/stage_resize.js';

const APP_VERSION = '3.5.1';
const DEFAULT_REPO_URL = 'https://github.com/LEFTX1/antigravity-token-heatmap';
const app = new App({ name: 'Token Heatmap', version: APP_VERSION }, {});

const HM_METRIC_LS_KEY = 'ag-token-heatmap:hm-metric';
const HM_INTRADAY_LS_KEY = 'ag-token-heatmap:hm-intraday';
const ARS_DOCK_LS_KEY = 'ag-token-heatmap:arsenal-dock-collapsed';
function readLocalIntradayOpen() {
  try {
    return localStorage.getItem(HM_INTRADAY_LS_KEY) === '1';
  } catch {
    return false;
  }
}
function writeLocalIntradayOpen(v) {
  try {
    localStorage.setItem(HM_INTRADAY_LS_KEY, v ? '1' : '0');
  } catch {}
}
function readLocalArsenalDockCollapsed() {
  try {
    return localStorage.getItem(ARS_DOCK_LS_KEY) === '1';
  } catch {
    return false;
  }
}
function writeLocalArsenalDockCollapsed(v) {
  try {
    localStorage.setItem(ARS_DOCK_LS_KEY, v ? '1' : '0');
  } catch {}
}
function readLocalHeatmapMetric() {
  try {
    return normalizeHeatmapMetric(localStorage.getItem(HM_METRIC_LS_KEY));
  } catch {
    return 'fresh';
  }
}
function writeLocalHeatmapMetric(m) {
  try {
    localStorage.setItem(HM_METRIC_LS_KEY, m);
  } catch {
    /* storage unavailable */
  }
}

const state = {
  data: null,
  selectedDate: null,
  rangeMode: 'auto',
  heatmapMetric: readLocalHeatmapMetric(),
  granularity: readLocalGranularity() ?? 50,
  prefsDirty: false,
  themeMode: readLocalTheme() || 'auto',
  themeDirty: false,
  hostTheme: 'dark',
  selectedConvId: null,
  loadingConvId: null,
  windowDays: 0,
  cmdkOpen: false,
  cmdkQuery: '',
  cmdkIdx: 0,
  activeSection: 'kpi-bar',
  toastMsg: '',
  storiesOpen: false,
  langRibbonExpanded: false,
  arsenalDockCollapsed: readLocalArsenalDockCollapsed(),
  flipAnnual: false,
  flipBusy: false,
  flipResult: null,
  flipError: '',
  medalsExpanded: false,
  medalCategory: 'all',
  medalPage: 1,
  medalCols: 0,
  pinnedBadges: readPinnedBadges(),
  pinnedDirty: false,
  collapsedSections: readLocalCollapsedSections(),
  collapseDirty: false,
  selectedBadgeId: null,
  selectedHour: null,
  intradayOpen: readLocalIntradayOpen(),
  intradayScope: 'day',
  intradayHour: null,
  intradayPhase: null,
  maskedModules: new Set(),
  sessionRevealed: true,
  badgeRevealed: true,
  cmdkRevealed: true,
  editingConvId: null,
  busy: false,
  errorMsg: '',
  posterCanvas: null,
  posterLayout: 'portrait',
  posterTheme: 'dark',
  posterPrivacy: true,
  posterEdition: null,
  posterAnnual: false,
  activeRadarKey: '',
  kpiStep: 0,
  updateModalOpen: false,
  updateChecking: false,
  updateApplying: false,
  updateInfo: null,
  updateNotice: '',
  updateErr: '',
  liveScope: 'recent',
  liveSort: 'recent',
  livePage: 0,
  liveExcludeArchived: false,
  pileColorMode: 'cosmic',
  wtProgress: 1,
  wtSpeed: 1,
  liveWeather: null,
  cashFiredUsd: 0,
  liveSelectedId: '',
  liveCurveLoadingId: '',
  liveCompareId: '',
  liveLens: 'cum',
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
  pileDropSeq: 1,
};
let _playedPileDropSeq = 0;
let _battlePileCtrl = null;
let _medalResizeObs = null;
let _lastLiveFingerprint = '';

function buildLiveFingerprint(payload, selectedId) {
  if (!payload || !Array.isArray(payload.sessions)) return '';
  const c = payload.counts || {};
  const rowsSig = payload.sessions
    .slice(0, 12)
    .map((s) => `${s.id}:${s.runState || ''}:${s.fresh || 0}:${s.ctxCurrent || 0}`)
    .join(',');
  const sc = payload.selectedCurve;
  const scSig = sc ? `${sc.id}:${sc.totalFresh || 0}:${sc.ctxCurrent || 0}:${sc.lastTs || 0}` : '';
  return `${payload.connected ? 1 : 0}|${c.running || 0}|${c.total || 0}|${selectedId || ''}|${rowsSig}|${scSig}`;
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
  if (!state.collapseDirty && data?.prefs?.saved && Array.isArray(data.prefs.collapsedSections)) {
    state.collapsedSections = [...data.prefs.collapsedSections];
    writeLocalCollapsedSections(state.collapsedSections);
  }
  if (!state.pinnedDirty && data?.prefs?.saved && Array.isArray(data.prefs.pinnedBadges)) {
    state.pinnedBadges = [...data.prefs.pinnedBadges];
    writePinnedBadges(state.pinnedBadges);
  }
}

function persistCollapsedSections(nextList) {
  const clean = Array.from(new Set((nextList || []).filter((x) => typeof x === 'string' && x))).slice(0, 32);
  state.collapsedSections = clean;
  state.collapseDirty = true;
  writeLocalCollapsedSections(clean);
  if (state.data?.prefs) state.data.prefs.collapsedSections = [...clean];
  app.callServerTool({ name: 'save_ui_prefs', arguments: { collapsed_sections: clean } }).catch(() => {});
}

function persistPinnedBadges(nextList) {
  const clean = Array.from(new Set((nextList || []).filter((x) => typeof x === 'string' && x))).slice(0, 3);
  state.pinnedBadges = clean;
  state.pinnedDirty = true;
  writePinnedBadges(clean);
  if (state.data?.prefs) state.data.prefs.pinnedBadges = [...clean];
  app.callServerTool({ name: 'save_ui_prefs', arguments: { pinned_badges: clean } }).catch(() => {});
}

function updateExpandAllBtn() {
  const btn = document.getElementById('btn-expand-all');
  const cnt = (state.collapsedSections || []).length;
  if (btn) {
    btn.style.display = cnt > 0 ? '' : 'none';
    const lbl = btn.querySelector('span');
    if (lbl) lbl.textContent = `展开全部(${cnt})`;
    const utils = btn.closest('.cockpit-utils');
    if (utils) utils.style.display = cnt > 0 ? '' : 'none';
  }
}

function initCollapsibleModules(scope) {
  if (!scope) return;
  const collapsed = new Set(state.collapsedSections || []);
  const nodes = scope.matches?.('[data-mod-id]')
    ? [scope, ...scope.querySelectorAll('[data-mod-id]')]
    : [...scope.querySelectorAll('[data-mod-id]')];
  nodes.forEach((sec) => {
    const id = sec.getAttribute('data-mod-id');
    if (!id) return;
    const isCol = collapsed.has(id);
    sec.classList.toggle('is-collapsed', isCol);

    const head =
      sec.querySelector(':scope > .section-head') ||
      sec.querySelector(':scope > .lang-ribbon-top') ||
      sec.querySelector(':scope > .kpi-mod-head');
    if (!head) return;

    let btn = head.querySelector(':scope > .mod-toggle-btn');
    const applyCol = (nextCol) => {
      const curSet = new Set(state.collapsedSections || []);
      if (nextCol) curSet.add(id);
      else curSet.delete(id);
      btn.setAttribute('aria-expanded', nextCol ? 'false' : 'true');
      btn.setAttribute('title', nextCol ? '展开此模块（记忆状态，更新与重载不丢失）' : '收起此模块（记忆状态，更新与重载不丢失）');
      if (nextCol) sec.setAttribute('title', '点击展开此模块');
      else sec.removeAttribute('title');
      persistCollapsedSections([...curSet]);
      updateExpandAllBtn();
      hideSmartTooltip(true);
      animateModuleCollapse(sec, nextCol, () => {
        if (!nextCol) syncAllIndicators(sec, { immediate: true });
        syncPanelTimers();
      });
    };
    if (!btn) {
      btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'mod-toggle-btn';
      btn.innerHTML = `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="6 9 12 15 18 9"/></svg>`;
      head.appendChild(btn);
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        applyCol(!new Set(state.collapsedSections || []).has(id));
      });
    }
    if (!sec.dataset.modBound) {
      sec.dataset.modBound = '1';
      sec.addEventListener('click', (e) => {
        if (!sec.classList.contains('is-collapsed') || e.target.closest('.mod-toggle-btn')) return;
        applyCol(false);
      });
    }
    btn.setAttribute('aria-expanded', isCol ? 'false' : 'true');
    btn.setAttribute('title', isCol ? '展开此模块（记忆状态，更新与重载不丢失）' : '收起此模块（记忆状态，更新与重载不丢失）');
    if (isCol) sec.setAttribute('title', '点击展开此模块');
    else sec.removeAttribute('title');
  });
  updateExpandAllBtn();
}

function resolveEffectiveTheme() {
  if (state.themeMode === 'dark' || state.themeMode === 'light') return state.themeMode;
  return state.hostTheme || document.documentElement.dataset.theme || 'dark';
}

function syncThemeToDom(shouldRender = false) {
  const effective = resolveEffectiveTheme();
  const prevTheme = document.documentElement.dataset.theme;
  if (effective !== prevTheme) {
    suppressTransitionsOnce(() => {
      applyDocumentTheme(effective);
      document.documentElement.dataset.theme = effective;
    });
  } else {
    applyDocumentTheme(effective);
    document.documentElement.dataset.theme = effective;
  }
  if (shouldRender && effective !== prevTheme && state.data) {
    render();
  }
}

function persistThemeMode(mode) {
  const m = mode === 'dark' || mode === 'light' ? mode : 'auto';
  if (state.themeMode === m && resolveEffectiveTheme() === m) return;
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

let _navLockId = '';
let _navLockUntil = 0;

function clearNavScrollLock() {
  _navLockId = '';
  _navLockUntil = 0;
}

function centerNavPill(pillsWrap, btn) {
  if (!pillsWrap || !btn || pillsWrap.scrollWidth <= pillsWrap.clientWidth + 4) return;
  const pr = pillsWrap.getBoundingClientRect();
  const br = btn.getBoundingClientRect();
  if (br.left < pr.left + 8 || br.right > pr.right - 8) {
    const targetLeft = pillsWrap.scrollLeft + (br.left - pr.left) - (pr.width - br.width) / 2;
    pillsWrap.scrollTo({
      left: Math.max(0, targetLeft),
      behavior: prefersReducedMotion() ? 'auto' : 'smooth',
    });
  }
}

function setActiveNavPill(activeId, { scrollPill = false } = {}) {
  state.activeSection = activeId;
  let activeBtn = null;
  document.querySelectorAll('[data-nav-sec]').forEach((b) => {
    const isAct = b.getAttribute('data-nav-sec') === activeId;
    b.classList.toggle('active', isAct);
    b.setAttribute('aria-selected', isAct ? 'true' : 'false');
    if (isAct) activeBtn = b;
  });
  const pillsWrap = document.querySelector('.cockpit-pills[data-seg-id]');
  if (pillsWrap) {
    if (scrollPill && activeBtn) centerNavPill(pillsWrap, activeBtn);
    syncSlidingIndicator(pillsWrap);
  }
}

let cancelNavHint;
function hintCollapsedButtons(target, waitForScroll) {
  cancelNavHint?.();
  const buttons = target.querySelectorAll('.mod-toggle-btn[aria-expanded="false"]');
  if (!buttons.length) return;
  let timer;
  const clear = () => {
    clearTimeout(timer);
    document.removeEventListener('scrollend', show);
    buttons.forEach(btn => btn.classList.remove('nav-hint'));
    cancelNavHint = null;
  };
  const show = () => {
    clearTimeout(timer);
    document.removeEventListener('scrollend', show);
    buttons.forEach(btn => {
      if (btn.isConnected && btn.getAttribute('aria-expanded') === 'false') btn.classList.add('nav-hint');
    });
    timer = setTimeout(clear, 1400);
  };
  cancelNavHint = clear;
  if (waitForScroll) {
    document.addEventListener('scrollend', show, { once: true });
    timer = setTimeout(show, 900);
  } else show();
}

function jumpToSection(id) {
  if (!id) return;
  const target = document.getElementById(id);
  if (!target) return;
  _navLockId = id;
  _navLockUntil = performance.now() + 950;
  setActiveNavPill(id, { scrollPill: true });
  hideSmartTooltip(true);
  const navEl = document.querySelector('.cockpit-nav');
  const navOffset = (navEl ? navEl.getBoundingClientRect().height : 46) + 18;
  const targetY = Math.max(0, Math.round(target.getBoundingClientRect().top + window.scrollY - navOffset));
  const top = Math.min(targetY, Math.max(0, document.documentElement.scrollHeight - window.innerHeight));
  const smooth = !prefersReducedMotion() && Math.abs(window.scrollY - top) > 1;
  hintCollapsedButtons(target, smooth);
  window.scrollTo({ top, behavior: smooth ? 'smooth' : 'instant' });
}

function renderCockpitNav() {
  const navItems = [
    ['kpi-bar', '总览'],
    ['sec-heatmap', '热力图'],
    ['sec-world-tree', '世界树'],
    ['sec-insights', '等效金库'],
    ...(state.data?.languages?.length || state.data?.actionBreakdown?.length || state.data?.workDomains?.length ? [['sec-lang-dna', '语言动物园']] : []),
    ['sec-engineering', '星海×曲线'],
    ...(state.data?.achievements?.length ? [['sec-medals', '成就殿堂']] : []),
  ];
  const cur = state.activeSection || 'kpi-bar';
  const collapsedCnt = (state.collapsedSections || []).length;
  return `
    <nav class="cockpit-nav" aria-label="驾驶舱快速导航">
      <div class="cockpit-pills" data-seg-id="cockpit-nav" role="tablist" aria-label="板块导航">
        ${navItems
          .map(
            ([id, lbl]) =>
              `<button type="button" class="cockpit-nav-btn ${cur === id ? 'active' : ''}" role="tab" aria-selected="${cur === id ? 'true' : 'false'}" data-nav-sec="${id}">${escapeHtml(lbl)}</button>`
          )
          .join('')}
      </div>
      <div class="cockpit-utils" style="${collapsedCnt ? '' : 'display:none'}">
        <button type="button" class="cockpit-util-btn expand-all-btn" id="btn-expand-all" style="${collapsedCnt ? '' : 'display:none'}" title="一键展开所有已收起模块">${uiIcon('layers', 12)} <span>展开全部(${collapsedCnt})</span></button>
      </div>
    </nav>
  `;
}

let _bootPlayed = false;

function updateButtonState(){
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

  return {updBtnCls,updTip,updInner};
}
function syncUpdateButton(){
  const button=document.getElementById('btn-update');
  if(!button)return;
  const {updBtnCls,updTip,updInner}=updateButtonState();
  if(button.className!==updBtnCls){
    button.className=updBtnCls;
    button.innerHTML=updInner;
  }
  button.dataset.tip=updTip;
  button.setAttribute('aria-label',updTip);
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
  const {updBtnCls,updTip,updInner}=updateButtonState();
  root.innerHTML = `
    ${renderMedalDefsSprite()}
    <div class="shell">
      <header class="topbar">
        <div class="brand-lockup">
          ${uiIcon('brand', 36, 'app-brand-mark')}
          <div>
            <div class="title-row">
              <h1>Token 战绩墙</h1>
              <span class="streak-pill" title="当前连续活跃">${uiIcon('fire', 12)} <span data-num-key="hdr-streak" data-num-val="${Number(s.currentStreak || 0)}" data-num-fmt="int">${s.currentStreak || 0}</span>天连击</span>
            </div>
            <div class="header-chips">
              <span class="hdr-chip" title="累计活跃天数">${uiIcon('calendar', 11)} <span data-num-key="hdr-days" data-num-val="${Number(s.activeDays || 0)}" data-num-fmt="int">${s.activeDays || 0}</span>天活跃</span>
              <span class="hdr-chip" title="主对话（含现存/归档/已删） + 子代理">${uiIcon('chat', 11)} <span data-num-key="hdr-main" data-num-val="${Number(s.mainConvs || 0)}" data-num-fmt="int">${s.mainConvs || 0}</span>主+<span data-num-key="hdr-sub" data-num-val="${Number(s.subConvs || 0)}" data-num-fmt="int">${s.subConvs || 0}</span>子</span>
              <span class="hdr-chip" title="总交互次数">${uiIcon('bolt', 11)} <span data-num-key="hdr-calls" data-num-val="${Number(s.totalCalls || 0)}" data-num-fmt="fmtNum">${fmtNum(s.totalCalls)}</span>次交互</span>
            </div>
          </div>
        </div>
        <div class="actions">
          <button type="button" class="btn subtle icon-btn" id="btn-open-stories" title="3D 动态翻页战报 HTML">${uiIcon('play', 13)}</button>
          <div class="theme-pill" data-seg-id="theme-pill" role="group" aria-label="明暗主题切换">
            <button type="button" class="theme-btn ${effTheme === 'dark' ? 'active' : ''}" aria-pressed="${effTheme === 'dark' ? 'true' : 'false'}" data-theme-set="dark" title="夜间模式">${uiIcon('moon', 13)}</button>
            <button type="button" class="theme-btn ${effTheme === 'light' ? 'active' : ''}" aria-pressed="${effTheme === 'light' ? 'true' : 'false'}" data-theme-set="light" title="日间模式">${uiIcon('sun', 13)}</button>
          </div>
          <button type="button" class="${updBtnCls}" id="btn-update" title="${escapeHtml(updTip)}">${updInner}</button>
          <button class="btn primary icon-btn" id="btn-export-png" title="生成纪念海报">${uiIcon('poster', 14)}</button>
          <button class="btn ghost icon-btn ${state.busy ? 'is-busy' : ''}" id="btn-refresh" title="刷新统计" ${state.busy ? 'disabled' : ''}>${uiIcon('refresh', 14)}</button>
        </div>
      </header>

      ${renderCockpitNav()}
      <main class="shell-main">
        ${state.errorMsg ? `<div class="banner-err">${escapeHtml(state.errorMsg)}</div>` : ''}

        ${renderKpiSection(data, { state, effectiveTheme: effTheme })}
        ${renderPulseRadarSection(data, { state })}

        <div id="sec-heatmap-wrap">${renderHeatmapSection(data, { state })}</div>
        <div id="sec-world-tree-wrap">${renderWorldTreeSection(data, { state })}</div>
        <div id="sec-insights-wrap">${renderInsightsFinopsSection(data, state, { fmtNum, escapeHtml })}</div>
        ${renderLangDnaRibbon(data, { state })}
        <div class="battle-live-cluster" id="sec-engineering">
          <div id="sec-eng-convs-wrap">${renderBattlegroundsCard(data, { state, effectiveTheme: effTheme })}</div>
          ${renderLiveSection(data, state)}
        </div>
        <div id="sec-medals-wrap">${renderAchievementsSection(data, { state })}</div>
      </main>
    </div>
    <div id="ag-toast" class="ag-toast" role="status" aria-live="polite"></div>
  `;

  bindEvents(data);
  initCollapsibleModules(root);
  upgradeNativeTooltips(root);
  syncAllIndicators(root);
  const isFirstBoot = !_bootPlayed;
  if (isFirstBoot) {
    _bootPlayed = true;
    playBootEntrance(root);
    animateKpiNumbers(root, { fromZeroOnBoot: true });
  } else {
    animateKpiNumbers(root);
  }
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

let posterPreview;
function renderModals() {
  posterPreview?.dispose();
  posterPreview = null;
  const modalRoot = document.getElementById('modal-root');
  if (!modalRoot) return;
  const data = state.data;
  if (!data) {
    modalRoot.innerHTML = '';
    setSceneModalBlocked(false);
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
    ${state.storiesOpen ? renderStoriesModal(data, state, fmtNum, escapeHtml) : ''}
    ${selConv ? renderSessionModal(selConv, { fmtNum, escapeHtml, modalCurveLens: state.modalCurveLens, modalCurveZoom: state.modalCurveZoom, revealed: state.sessionRevealed }) : ''}
    ${state.cmdkOpen ? renderCommandPaletteModal(data, state.cmdkQuery, state.cmdkIdx, { fmtNum, escapeHtml, revealed: state.cmdkRevealed }) : ''}
    ${renderConvTagModal(data, state.editingConvId, { escapeHtml, revealed: state.sessionRevealed })}
    ${renderUpdateModal(state, { appVersion: APP_VERSION, defaultRepoUrl: DEFAULT_REPO_URL, escapeHtml })}
  `;

  bindModalEvents(data);
  setSceneModalBlocked(Boolean(modalRoot.querySelector('.modal-backdrop')));
  upgradeNativeTooltips(modalRoot);
  syncModalTransitions(modalRoot);
  syncAllIndicators(modalRoot);
  hideSmartTooltip(true);
}

async function openConvDetail(data, cid, { revealed = true } = {}) {
  if (!cid) return;
  state.sessionRevealed = Boolean(revealed);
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
    if (state.data !== data || state.selectedConvId !== cid) return;
    if (res?.structuredContent?.id === cid) {
      data.convDetails = data.convDetails || {};
      data.convDetails[cid] = res.structuredContent;
    } else {
      showToast('未获取到该对话的详细文件日志');
      state.selectedConvId = null;
    }
  } catch {
    if (state.data !== data || state.selectedConvId !== cid) return;
    showToast('加载对话明细失败，请稍后重试');
    state.selectedConvId = null;
  } finally {
    if (state.data === data && state.loadingConvId === cid) {
      state.loadingConvId = null;
      renderModals();
    }
  }
}

function bindConvClicks(scope, data) {
  if (!scope) return;
  scope.querySelectorAll('[data-conv-id]').forEach((el) => {
    const open = () => {
      const cid = el.getAttribute('data-conv-id');
      if (!cid) return;
      const modId = el.closest('[data-mod-id]')?.getAttribute('data-mod-id') || '';
      openConvDetail(data, cid, { revealed: isModuleRevealed(state, modId) });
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

const _MOD_RENDERERS = {
  'sec-heatmap': (d) => rerenderSection('sec-heatmap-wrap', renderHeatmapSection(d, { state }), d, bindHeatmapEvents),
  'sec-insights-brief': (d) =>
    rerenderSection('sec-insights-wrap', renderInsightsFinopsSection(d, state, { fmtNum, escapeHtml }), d, (wrap, dd) => {
      bindConvClicks(wrap, dd);
      bindCashCannonStage(wrap, dd, { state, effectiveTheme: resolveEffectiveTheme() });
    }),
  'sec-insights-finops': (d) =>
    rerenderSection('sec-insights-wrap', renderInsightsFinopsSection(d, state, { fmtNum, escapeHtml }), d, (wrap, dd) => {
      bindConvClicks(wrap, dd);
      bindCashCannonStage(wrap, dd, { state, effectiveTheme: resolveEffectiveTheme() });
    }),
  'sec-arsenal': (d) => {
    const dock = document.getElementById('zoo-arsenal-dock');
    if (!dock) return;
    const tpl = document.createElement('template');
    tpl.innerHTML = renderArsenalDockHtml(d, {
      fmtNum,
      escapeHtml,
      collapsed: Boolean(state.arsenalDockCollapsed),
    }).trim();
    const next = tpl.content.firstElementChild;
    if (next) {
      dock.replaceWith(next);
      bindArsenalDockToggle(next);
      upgradeNativeTooltips(next);
    } else {
      dock.remove();
    }
  },
  'sec-eng-convs': (d) =>
    rerenderSection('sec-eng-convs-wrap', renderBattlegroundsCard(d, { state, effectiveTheme: resolveEffectiveTheme() }), d, (wrap, dd) => {
      bindBattlegroundsEvents(wrap, dd, { playDrop: false });
    }),
  'sec-live': (d) => d && rerenderSection('sec-live', renderLiveInner(d, state), d, bindLiveEvents),
};

// Start periodic work only for modules in the viewport. Keep existing
// observers across partial renders so a poll cannot restart its own timer.
let motionObserver;
const tracked=new Set(),inView=new Set();
function trackAnimationVisibility(){
  if(!motionObserver){
    motionObserver=new IntersectionObserver(entries=>{
      for(const entry of entries){
        const node=entry.target;
        if(!tracked.has(node))continue;
        const seen=entry.isIntersecting&&entry.intersectionRatio>0;
        if(seen)inView.add(node);else inView.delete(node);
        node.classList.toggle('motion-asleep',!seen);
        node.classList.toggle('motion-awake',seen);
      }
      syncPanelTimers();
    },{threshold:[0,.001]});
    document.addEventListener('visibilitychange',syncPanelTimers);
  }
  for(const el of tracked)if(!el.isConnected){
    motionObserver.unobserve(el);tracked.delete(el);inView.delete(el);
  }
  for(const el of document.querySelectorAll('#sec-live,#sec-medals,#kpi-bar')){
    if(tracked.has(el))continue;
    tracked.add(el);motionObserver.observe(el);
  }
  syncPanelTimers();
}
function syncPanelTimers(){
  const shown=id=>!document.hidden&&inView.has(document.getElementById(id));
  if(shown('kpi-bar')&&!document.getElementById('kpi-bar').classList.contains('is-collapsed'))startKpiTicker();
  else{clearInterval(tickerTimer);tickerTimer=null}
  if(shown('sec-live')&&!document.getElementById('sec-live').classList.contains('is-collapsed')&&state.livePollEnabled!==false)startLivePoller();
  else{clearInterval(_livePollTimer);_livePollTimer=null}
}
function rerenderSection(id, html, data, bindExtra) {
  const wrap = document.getElementById(id);
  if (!wrap) return;
  const prevQueue = id==='sec-live' && wrap.querySelector('.live-queue');
  const prevScroll = prevQueue?.scrollTop;
  const prevFirst = prevQueue?.firstElementChild?.dataset.liveSelect;
  wrap.innerHTML = html;
  if (prevScroll) {
    const queue = wrap.querySelector('.live-queue');
    if (queue && queue.firstElementChild?.dataset.liveSelect===prevFirst) queue.scrollTop=prevScroll;
  }
  initStageResizers(wrap);
  if (bindExtra) bindExtra(wrap, data);
  trackAnimationVisibility();
  bindEyeEvents(wrap, data);
  initCollapsibleModules(wrap);
  upgradeNativeTooltips(wrap);
  syncAllIndicators(wrap);
  animateKpiNumbers(wrap);
  hideSmartTooltip(true);
}

function bindEyeEvents(scope, data) {
  if (!scope) return;
  scope.querySelectorAll('[data-eye-mod]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const modId = btn.getAttribute('data-eye-mod');
      if (!modId) return;
      if (state.maskedModules.has(modId)) state.maskedModules.delete(modId);
      else state.maskedModules.add(modId);
      _MOD_RENDERERS[modId]?.(data);
    });
  });
}

function selectDayPartial(data, dayKey) {
  state.selectedDate = dayKey || null;
  if (state.selectedDate) state.intradayScope = 'day';
  state.intradayHour = null;
  state.intradayPhase = null;
  rerenderHeatmap(data);
}

function bindHeatmapEvents(scope, data) {
  if (!scope) return;
  scope.querySelector('[data-close-day]')?.addEventListener('click',()=>selectDayPartial(data,null));
  scope.querySelectorAll('[data-day]').forEach((el) => {
    el.addEventListener('click', () => {
      const key=el.dataset.day;
      selectDayPartial(data, el.matches('.sq') && state.selectedDate===key ? null : key);
    });
  });
  scope.querySelectorAll('[data-toggle-intraday]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      state.intradayOpen = !state.intradayOpen;
      writeLocalIntradayOpen(state.intradayOpen);
      if (state.intradayOpen) {
        state.intradayScope = state.selectedDate ? 'day' : 'all';
        state.intradayHour = null;
        state.intradayPhase = null;
      }
      rerenderHeatmap(data);
    });
  });
  scope.querySelectorAll('[data-intraday-scope]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const next = btn.getAttribute('data-intraday-scope') === 'all' ? 'all' : 'day';
      if (next === state.intradayScope) return;
      state.intradayScope = next;
      state.intradayHour = null;
      state.intradayPhase = null;
      rerenderHeatmap(data);
    });
  });

  const panel = scope.querySelector('[data-intraday-panel]');
  if (panel) {
    const readoutEl = panel.querySelector('[data-intraday-readout]');
    const cols = [...panel.querySelectorAll('[data-id-hour]')];
    const phaseBtns = [...panel.querySelectorAll('[data-id-phase]')];
    const defaultHr = Number(panel.getAttribute('data-default-hr') || 0);
    const phaseRanges = [[0, 5], [6, 11], [12, 18], [19, 23]];

    const showReadoutForCol = (col) => {
      if (!col || !readoutEl) return;
      const h = Number(col.getAttribute('data-id-hour') || 0);
      const valStr = col.getAttribute('data-val-str') || '0';
      const metricLbl = col.getAttribute('data-metric-lbl') || '综合';
      const callsStr = col.getAttribute('data-calls-str') || '0';
      const isPk = col.classList.contains('is-peak');
      const hrSpan = `${String(h).padStart(2, '0')}:00–${String((h + 1) % 24).padStart(2, '0')}:00`;
      readoutEl.innerHTML = `<span class="idr-time">${hrSpan}</span>${isPk ? '<span class="idr-pk">峰值</span>' : ''}<span class="idr-val">${escapeHtml(valStr)} <small>${escapeHtml(metricLbl)}</small></span><span class="idr-calls">${escapeHtml(callsStr)} 次</span>`;
    };

    const syncHourFocus = (hr) => {
      cols.forEach((c) => c.classList.toggle('is-focus', Number(c.getAttribute('data-id-hour')) === hr));
      showReadoutForCol(cols.find((c) => Number(c.getAttribute('data-id-hour')) === hr) || cols[0]);
    };

    const applyPhaseHighlight = (pIdx) => {
      const hasPhase = pIdx !== null && pIdx !== undefined && pIdx >= 0 && pIdx < 4;
      const [lo, hi] = hasPhase ? phaseRanges[pIdx] : [-1, -1];
      cols.forEach((c) => {
        const h = Number(c.getAttribute('data-id-hour'));
        c.classList.toggle('is-phase-hi', hasPhase && h >= lo && h <= hi);
      });
      phaseBtns.forEach((b) => {
        const bi = Number(b.getAttribute('data-id-phase'));
        b.classList.toggle('is-active', hasPhase && bi === pIdx);
      });
    };

    cols.forEach((col) => {
      col.addEventListener('pointerenter', () => showReadoutForCol(col));
      col.addEventListener('focus', () => showReadoutForCol(col));
      col.addEventListener('click', () => {
        const h = Number(col.getAttribute('data-id-hour'));
        state.intradayHour = state.intradayHour === h ? null : h;
        syncHourFocus(state.intradayHour ?? defaultHr);
      });
    });

    const grid = panel.querySelector('.intraday-grid');
    grid?.addEventListener('pointerleave', () => {
      syncHourFocus(state.intradayHour ?? defaultHr);
    });

    phaseBtns.forEach((btn) => {
      const pIdx = Number(btn.getAttribute('data-id-phase'));
      btn.addEventListener('pointerenter', () => applyPhaseHighlight(pIdx));
      btn.addEventListener('pointerleave', () => applyPhaseHighlight(state.intradayPhase));
      btn.addEventListener('click', () => {
        if (state.intradayPhase === pIdx) {
          state.intradayPhase = null;
          state.intradayHour = null;
          applyPhaseHighlight(null);
          syncHourFocus(defaultHr);
          return;
        }
        state.intradayPhase = pIdx;
        const pk = Number(btn.getAttribute('data-phase-peak'));
        state.intradayHour = Number.isFinite(pk) ? pk : defaultHr;
        applyPhaseHighlight(pIdx);
        syncHourFocus(state.intradayHour);
      });
    });
  }

  scope.querySelectorAll('[data-hm-metric]').forEach((el) => {
    el.addEventListener('click', () => {
      const m = normalizeHeatmapMetric(el.getAttribute('data-hm-metric'));
      if (m === state.heatmapMetric) return;
      state.heatmapMetric = m;
      writeLocalHeatmapMetric(m);
      rerenderHeatmap(data);
    });
  });
  scope.querySelectorAll('[data-range]').forEach((el) => {
    el.addEventListener('click', () => {
      const nextRange = el.getAttribute('data-range') || 'auto';
      if (nextRange === state.rangeMode) return;
      state.rangeMode = nextRange;
      rerenderHeatmap(data);
    });
  });
  const granSlider = scope.querySelector('#heatmap-granularity');
  granSlider?.addEventListener('input', (e) => {
    const val = Number(e.target.value);
    state.granularity = val;
    applyLiveGranularityDom(data, state.heatmapMetric || 'fresh', val);
  });
  granSlider?.addEventListener('change', (e) => persistGranularity(Number(e.target.value)));
  scope.querySelector('#btn-gran-reset')?.addEventListener('click', () => {
    const s = scope.querySelector('#heatmap-granularity');
    if (s) s.value = '50';
    applyLiveGranularityDom(data, state.heatmapMetric || 'fresh', 50);
    persistGranularity(50);
  });
  bindConvClicks(scope.querySelector('.day-strip'), data);
}

const rerenderHeatmap = (d) => _MOD_RENDERERS['sec-heatmap'](d);
const rerenderInsights = (d) => _MOD_RENDERERS['sec-insights-finops'](d);
const rerenderArsenal = (d) => _MOD_RENDERERS['sec-arsenal'](d);
const rerenderEngineering = (d) => _MOD_RENDERERS['sec-eng-convs'](d);

async function applyConvDomainTag(data, convId, nextTag) {
  const idxPool = Array.isArray(data?.convIndex) && data.convIndex.length
    ? data.convIndex
    : Object.values(data?.convDetails || {});
  const rawTxt = String(nextTag || '').trim();
  const patchMap = {};
  if (rawTxt.startsWith('{')) {
    try {
      const parsed = JSON.parse(rawTxt);
      for (const [k, v] of Object.entries(parsed || {})) {
        const ks = String(k).trim();
        const m = /^保密对话\s*#?(\d+)$/.exec(ks);
        let realId = m ? idxPool[Number(m[1]) - 1]?.id : '';
        if (!realId) {
          const hit = idxPool.find((c) => c.id === ks || c.id?.startsWith(ks) || c.title === ks);
          realId = hit?.id || (ks.length >= 12 ? ks : '');
        }
        if (realId) patchMap[realId] = String(v || '').trim().slice(0, 20);
      }
    } catch {
      showToast('JSON 格式有误，请检查括号与引号');
      return;
    }
  } else if (convId) {
    patchMap[convId] = rawTxt.slice(0, 20);
  }
  if (!Object.keys(patchMap).length) return;
  state.editingConvId = null;
  renderModals();

  try {
    const initial = state.data;
    const oldDetails = initial?.convDetails || {};
    await app.callServerTool({ name: 'save_ui_prefs', arguments: { conv_tags: patchMap } });
    if (state.data !== initial) return;
    const freshRes = await app.callServerTool({
      name: 'get_heatmap_data',
      arguments: { window_days: Number(state.windowDays || 0) },
    });
    if (state.data === initial && freshRes?.structuredContent?.days) {
      state.data = freshRes.structuredContent;
      const sid = state.selectedConvId;
      if (sid && oldDetails[sid]?.curve) {
        const meta = state.data.convDetails?.[sid] || state.data.convIndex?.find((x) => x.id === sid);
        if (!state.data.convDetails?.[sid]?.curve) {
          state.data.convDetails = state.data.convDetails || {};
          state.data.convDetails[sid] = { ...oldDetails[sid], ...(meta || {}) };
        }
      }
      hydratePrefsFromData(state.data);
      rerenderArsenal(state.data);
      rerenderEngineering(state.data);
      renderModals();
      showToast(rawTxt ? '已更新本场对话领域，实作版图与海报已同步' : '已恢复本场对话自动归类');
      return;
    }
  } catch {}

  const applyLocal = (obj) => {
    if (!obj || !Object.prototype.hasOwnProperty.call(patchMap, obj.id)) return;
    const val = patchMap[obj.id];
    const cat = (data.domainCatalog || []).find((c) => c.key === val);
    if (cat) {
      obj.workDomainKey = cat.key; obj.workDomainLabel = cat.label; obj.workDomainColor = cat.color;
      obj.workConfidence = 'high'; obj.workConfidenceNote = '人工核准归类'; obj.isManualDomain = true;
    } else if (val) {
      obj.workDomainKey = `custom:${val}`; obj.workDomainLabel = val; obj.workDomainColor = '#38bdf8';
      obj.workConfidence = 'high'; obj.workConfidenceNote = '自定义归类'; obj.isManualDomain = true;
    }
  };
  Object.values(data?.convDetails || {}).forEach(applyLocal);
  (data?.convIndex || []).forEach(applyLocal);
  (data?.topConvs || []).forEach(applyLocal);
  rerenderArsenal(data);
  rerenderEngineering(data);
  renderModals();
  showToast(rawTxt ? '已更新对话领域标签' : '已恢复自动识别');
}

let replayAnimation;
function stopCurveReplay() {
  replayAnimation?.cancel();
  replayAnimation=null;
  state.liveReplayActive=false;
  state.liveReplayFrac=null;
}
function toggleCurveReplay(data) {
  if(state.liveReplayActive){
    stopCurveReplay();rerenderLiveStageOnly(data);return;
  }
  state.liveReplayActive=true;
  rerenderLiveStageOnly(data);
  const graph=document.querySelector('#sec-live .live-curve-svg');
  if(!graph){stopCurveReplay();return}
  // Keep the full axes and one SVG in memory. Clip just the series as it grows.
  const group=graph.querySelector('.curve-reveal')||graph;
  const animation=group.animate([{clipPath:'inset(0 100% 0 0)'},{clipPath:'inset(0 0% 0 0)'}],
    {duration:5600,easing:'linear'});
  replayAnimation=animation;
  flyCurve(graph,animation);
  animation.onfinish=()=>{
    if(replayAnimation!==animation)return;
    stopCurveReplay();rerenderLiveStageOnly(state.data||data);
  };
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
    rerenderLiveStageOnly(data);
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
  const posFor = (idx) => idx / Math.max(1, pts.length - 1);
  const loF = Math.max(0, posFor(i0));
  const hiF = Math.min(1, Math.max(loF + 0.06, posFor(i1)));
  state.liveZoomRange = [loF, hiF];
  rerenderLiveStageOnly(data);
}

async function fetchSingleCurve(data, cid, extra = {}) {
  if (!cid) return null;
  try {
    const res = await app.callServerTool({
      name: 'get_session_curve',
      arguments: {
        conv_id: cid,
        include_subagents: true,
        ...extra,
      },
    });
    const curve = res?.structuredContent;
    if (state.data === data && curve?.id === cid) {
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
  state.liveBusy = true;
  try {
    const scope = state.liveScope === 'running' ? 'running' : 'recent';
    const sortBy = state.liveSort === 'fresh' ? 'fresh' : 'recent';
    const res = await app.callServerTool({
      name: 'get_live_sessions',
      arguments: {
        scope,
        sort_by: sortBy,
        sort_dir: 'desc',
        include_subagents: true,
        selected_id: state.liveSelectedId || '',
        pin_running: sortBy !== 'fresh',
        exclude_archived: Boolean(state.liveExcludeArchived),
      },
    });
    if (state.data !== data) return;
    const livePayload = res?.structuredContent;
    if (livePayload && Array.isArray(livePayload.sessions)) {
      data.liveSessions = livePayload;
      if (livePayload.selectedCurve?.id) {
        state.liveCurveCache = state.liveCurveCache || {};
        state.liveCurveCache[livePayload.selectedCurve.id] = livePayload.selectedCurve;
        if (!state.liveSelectedId) {
          state.liveSelectedId = livePayload.selectedCurve.id;
        }
      }
      const nextFp = buildLiveFingerprint(livePayload, state.liveSelectedId);
      const changed = nextFp !== _lastLiveFingerprint;
      _lastLiveFingerprint = nextFp;
      if (changed && (!silent || (!state.liveReplayActive && !state.cmdkOpen && !state.posterCanvas && !state.storiesOpen))) {
        rerenderLive(data);
        if (_battlePileCtrl && livePayload.sessions.some(s=>!_battlePileCtrl.has(s.id))) {
          _MOD_RENDERERS['sec-eng-convs'](data);
        }
        syncBattleLinkedHighlight(state.liveSelectedId, { pulse: false });
      }
    }
  } catch (err) {
    if (state.data === data && !silent) showToast(`实时刷新失败：${err?.message || err}`);
  } finally {
    state.liveBusy = false;
  }
}

const rerenderLive = (d) => _MOD_RENDERERS['sec-live'](d);

function rerenderLiveStageOnly(data) {
  if(replayAnimation)stopCurveReplay();
  const sec = document.getElementById('sec-live');
  const stage = sec?.querySelector('.live-stage');
  if (!sec || !stage) {
    rerenderLive(data);
    return;
  }
  const selId = state.liveSelectedId || data?.liveSessions?.selectedId || '';
  const cmpId = state.liveCompareId && state.liveCompareId !== selId ? state.liveCompareId : '';
  sec.querySelectorAll('.live-row[data-live-select]').forEach((row) => {
    const rid = row.getAttribute('data-live-select');
    row.classList.toggle('is-selected', Boolean(selId && rid === selId));
    row.classList.toggle('is-compare', Boolean(cmpId && rid === cmpId));
  });
  stage.innerHTML = renderLiveStageHtml(data, state);
  bindLiveStageEvents(stage, data);
  upgradeNativeTooltips(stage);
  syncAllIndicators(stage);
  hideSmartTooltip(true);
}

function syncBattleLinkedHighlight(cid, { pulse = false } = {}) {
  _battlePileCtrl?.setSelectedId?.(cid || '', { pulse });
}

async function selectLinkedConversation(data, cid, { source = 'live' } = {}) {
  if (!data || !cid) return;
  stopCurveReplay();
  state.liveSelectedId = cid;
  state.liveZoomRange = [0, 1];
  state.liveZoomCurve = null;
  state.liveFocusTurnId = 0;
  if (state.liveCompareId === cid) state.liveCompareId = '';

  syncBattleLinkedHighlight(cid, { pulse: source === 'live' });

  const hasCached = Boolean(state.liveCurveCache?.[cid] || data.liveSessions?.selectedCurve?.id === cid);
  if (!hasCached) {
    state.liveCurveLoadingId = cid;
  }
  rerenderLiveStageOnly(data);


  if (!hasCached) {
    await fetchSingleCurve(data, cid);
    if (state.data !== data) return;
    if (state.liveCurveLoadingId === cid) state.liveCurveLoadingId = '';
    if (state.liveSelectedId === cid) {
      rerenderLiveStageOnly(data);
    }
  }
}

function bindBattlegroundsEvents(wrap, data, { playDrop = false } = {}) {
  if (!wrap || !data) return;
  _battlePileCtrl = bindBattlePileCanvas(wrap, data, {
    state,
    effectiveTheme: resolveEffectiveTheme(),
    selectedId: state.liveSelectedId || data?.liveSessions?.selectedId || '',
    colorMode: state.pileColorMode === 'lifecycle' ? 'lifecycle' : state.pileColorMode === 'model' ? 'model' : 'cosmic',
    onSelectConv: (cid) => selectLinkedConversation(data, cid, { source: 'battle' }),
    onOpenConv: (cid, rev) => openConvDetail(data, cid, { revealed: rev }),
    playDrop,
    onDropPlayed: () => {
      _playedPileDropSeq = state.pileDropSeq;
    },
  });
  wrap.querySelectorAll('[data-pile-color]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const rawMode = btn.getAttribute('data-pile-color');
      const mode = rawMode === 'lifecycle' ? 'lifecycle' : rawMode === 'model' ? 'model' : 'cosmic';
      if (mode === (state.pileColorMode || 'cosmic')) return;
      state.pileColorMode = mode;
      const sw = btn.closest('[data-seg-id]');
      if (sw) {
        sw.querySelectorAll('[data-pile-color]').forEach((b) => {
          const isAct = b === btn;
          b.classList.toggle('active', isAct);
          b.setAttribute('aria-selected', isAct ? 'true' : 'false');
        });
        syncSlidingIndicator(sw);
      }
      _battlePileCtrl?.setColorMode?.(mode);
    });
  });
}

function bindLiveStageEvents(stage, data) {
  if (!stage) return;
  stage.querySelectorAll('[data-live-lens]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const nextLens = btn.getAttribute('data-live-lens') === 'ctx' ? 'ctx' : 'cum';
      if (nextLens === state.liveLens) return;
      stopCurveReplay();
      state.liveLens = nextLens;
      rerenderLiveStageOnly(data);
    });
  });

  const locate=stage.querySelector('[data-locate-planet]');
  locate?.addEventListener('click',()=>{
    syncBattleLinkedHighlight(locate.dataset.locatePlanet,{pulse:true});
    document.querySelector('[data-battle-pile]')?.scrollIntoView({block:'center',behavior:prefersReducedMotion()?'instant':'smooth'});
  });
  const stepZoom = (factor) => {
    stopCurveReplay();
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
    rerenderLiveStageOnly(data);
  };

  stage.querySelector('#btn-curve-zoom-in')?.addEventListener('click', () => stepZoom(0.65));
  stage.querySelector('#btn-curve-zoom-out')?.addEventListener('click', () => stepZoom(1.5));
  stage.querySelector('#btn-curve-zoom-reset')?.addEventListener('click', () => {
    state.liveZoomRange = [0, 1];
    state.liveFocusTurnId = 0;
    rerenderLiveStageOnly(data);
  });
  stage.querySelector('#btn-curve-replay')?.addEventListener('click', () => toggleCurveReplay(data));
  stage.querySelector('#btn-clear-turn-focus')?.addEventListener('click', () => {
    state.liveFocusTurnId = 0;
    state.liveZoomRange = [0, 1];
    rerenderLiveStageOnly(data);
  });

  stage.querySelectorAll('[data-focus-turn]').forEach((btn) => {
    btn.addEventListener('click', () => {
      focusPromptTurnZoom(
        data,
        btn.getAttribute('data-focus-turn'),
        btn.getAttribute('data-turn-s0'),
        btn.getAttribute('data-turn-s1')
      );
    });
  });

  bindCurveInteractions(stage, {
    onZoomChange: (nextRange) => {
      stopCurveReplay();
      state.liveZoomRange = nextRange;
      if (nextRange[0] <= 0.005 && nextRange[1] >= 0.995) {
        state.liveFocusTurnId = 0;
      }
      rerenderLiveStageOnly(data);
    },
  });
  bindConvClicks(stage, data);
}

function bindLiveEvents(scope, data) {
  if (!scope) return;
  scope.querySelectorAll('[data-live-select]').forEach((el) => {
    const pick = () => {
      const cid = el.getAttribute('data-live-select');
      if (cid) selectLinkedConversation(data, cid, { source: 'live' });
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
      rerenderLiveStageOnly(data);
      if (state.liveCompareId && !state.liveCurveCache?.[state.liveCompareId]) {
        await fetchSingleCurve(data, state.liveCompareId);
        if (state.data !== data) return;
        rerenderLiveStageOnly(data);
      }
    });
  });

  scope.querySelectorAll('[data-live-sort]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const nextSort = btn.getAttribute('data-live-sort') === 'fresh' ? 'fresh' : 'recent';
      if (nextSort === state.liveSort) return;
      state.liveSort = nextSort;
      state.livePage = 0;
      const sw = btn.closest('[data-seg-id]');
      if (sw) {
        sw.querySelectorAll('[data-live-sort]').forEach((b) => {
          const isAct = b === btn;
          b.classList.toggle('active', isAct);
          b.setAttribute('aria-selected', isAct ? 'true' : 'false');
        });
        syncSlidingIndicator(sw);
      }
      rerenderLive(data);
      syncLiveSessions({ silent: true });
    });
  });

  scope.querySelectorAll('[data-live-scope]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const nextScope = btn.getAttribute('data-live-scope') === 'running' ? 'running' : 'recent';
      if (nextScope === state.liveScope) return;
      stopCurveReplay();
      state.liveScope = nextScope;
      state.livePage = 0;
      state.liveZoomRange = [0, 1];
      state.liveFocusTurnId = 0;
      const sw = btn.closest('[data-seg-id]');
      if (sw) {
        sw.querySelectorAll('[data-live-scope]').forEach((b) => {
          const isAct = b === btn;
          b.classList.toggle('active', isAct);
          b.setAttribute('aria-selected', isAct ? 'true' : 'false');
        });
        syncSlidingIndicator(sw);
      }
      rerenderLive(data);
      syncLiveSessions();
    });
  });

  scope.querySelector('#btn-live-poll')?.addEventListener('click', () => {
    state.livePollEnabled = !(state.livePollEnabled !== false);
    rerenderLive(data);
    if (state.livePollEnabled) syncLiveSessions({ silent: true });
  });

  scope.querySelector('#btn-live-no-arch')?.addEventListener('click', () => {
    state.liveExcludeArchived = !state.liveExcludeArchived;
    state.livePage = 0;
    rerenderLive(data);
    syncLiveSessions({ silent: true });
  });

  scope.querySelectorAll('[data-live-page]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const nextPage = Math.max(0, Number(btn.getAttribute('data-live-page') || 0));
      if (nextPage === Number(state.livePage || 0)) return;
      state.livePage = nextPage;
      rerenderLive(data);
    });
  });

  bindLiveStageEvents(scope.querySelector('.live-stage') || scope, data);
}

function rerenderMedals(data) {
  const wrap = document.getElementById('sec-medals-wrap');
  if (!wrap) return;
  wrap.innerHTML = renderAchievementsSection(data, { state });
  bindMedalEvents(wrap, data);
  initCollapsibleModules(wrap);
  upgradeNativeTooltips(wrap);
  hideSmartTooltip(true);
}

function bindMedalEvents(scope, data) {
  if (!scope) return;
  _medalResizeObs?.disconnect();
  _medalResizeObs = null;
  const sec = scope.querySelector('#sec-medals') || document.getElementById('sec-medals');
  if (sec && state.medalsExpanded && typeof ResizeObserver !== 'undefined') {
    const measured = computeMedalCols(sec.clientWidth);
    if (measured > 0 && measured !== state.medalCols) {
      state.medalCols = measured;
    }
    _medalResizeObs = new ResizeObserver((entries) => {
      const w = entries[0]?.contentRect?.width || sec.clientWidth;
      const nextCols = computeMedalCols(w);
      if (state.medalsExpanded && nextCols !== state.medalCols) {
        state.medalCols = nextCols;
        rerenderMedals(data);
      }
    });
    _medalResizeObs.observe(sec);
  }
  const toggleExpand = () => {
    state.medalsExpanded = !state.medalsExpanded;
    if (state.medalsExpanded) {
      const host = document.getElementById('sec-medals') || document.querySelector('.shell-main');
      state.medalCols = computeMedalCols(host?.clientWidth || window.innerWidth);
    } else {
      state.medalPage = 1;
    }
    rerenderMedals(data);
  };
  scope.querySelector('#btn-medals-expand')?.addEventListener('click', toggleExpand);
  scope.querySelector('#btn-medals-expand-foot')?.addEventListener('click', toggleExpand);
  scope.querySelectorAll('[data-medal-cat]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const cat = btn.getAttribute('data-medal-cat') || 'all';
      if (cat === (state.medalCategory || 'all')) return;
      state.medalCategory = cat;
      state.medalPage = 1;
      rerenderMedals(data);
    });
  });
  scope.querySelectorAll('[data-medal-page]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const nextPage = Math.max(1, Number(btn.getAttribute('data-medal-page') || 1));
      if (nextPage === Number(state.medalPage || 1)) return;
      state.medalPage = nextPage;
      rerenderMedals(data);
      const tabs = document.querySelector('#sec-medals .medal-cat-tabs');
      if (tabs) {
        const top = tabs.getBoundingClientRect().top;
        if (top < 64) tabs.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }
    });
  });
  scope.querySelectorAll('[data-badge-id]').forEach((el) => {
    el.addEventListener('click', () => {
      state.selectedBadgeId = el.getAttribute('data-badge-id');
      state.badgeRevealed = true;
      renderModals();
    });
  });
}

function stepBadgeModal(data, delta) {
  if (!state.selectedBadgeId || !data?.achievements?.length) return;
  const list = getFilteredSortedMedals(data.achievements, state.pinnedBadges);
  const pool = list.some((x) => x.id === state.selectedBadgeId) ? list : data.achievements;
  const idx = pool.findIndex((x) => x.id === state.selectedBadgeId);
  if (idx < 0 || !pool.length) return;
  state.selectedBadgeId = pool[(idx + delta + pool.length) % pool.length].id;
  renderModals();
}

function bindArsenalDockToggle(scope) {
  (scope || document).querySelectorAll('[data-toggle-arsenal-dock]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const dock = btn.closest('.zoo-arsenal-dock');
      if (!dock) return;
      const nextCol = !dock.classList.contains('is-collapsed');
      state.arsenalDockCollapsed = nextCol;
      writeLocalArsenalDockCollapsed(nextCol);
      dock.classList.toggle('is-collapsed', nextCol);
      btn.setAttribute('aria-expanded', nextCol ? 'false' : 'true');
      btn.setAttribute('title', nextCol ? '展开工具动作、实作领域与 MCP/CLI 详情' : '收起工具动作、实作领域与 MCP/CLI 详情');
      const act = btn.querySelector('.ars-dock-act');
      if (act && act.firstChild && act.firstChild.nodeType === 3) {
        act.firstChild.nodeValue = nextCol ? '展开' : '收起';
      }
      const zooStage = dock.closest('#sec-lang-dna')?.querySelector('.lang-zoo-stage');
      if (zooStage && !Number(zooStage.dataset.customHeight || 0)) {
        zooStage.dispatchEvent(new CustomEvent('stage-resized'));
      }
      hideSmartTooltip(true);
    });
  });
}

async function openPoster(data) {
  state.posterEdition??=Math.min(window.innerWidth,window.innerHeight)<600?'phone':'detail';
  try {
    state.posterCanvas = await generatePosterCanvas(data, { state });
    state.storiesOpen = false;
    renderModals();
  } catch (e) {
    state.errorMsg = `生成海报失败：${e?.message || e}`;
    render();
  }
}

function bindEvents(data) {
  initStageResizers(document.getElementById('app') || document);
  bindArsenalDockToggle(document);
  bindHeatmapEvents(document.getElementById('sec-heatmap-wrap'), data);
  bindEyeEvents(document.getElementById('app'), data);
  bindMedalEvents(document.getElementById('sec-medals-wrap'), data);
  document.getElementById('btn-refresh')?.addEventListener('click', () => refresh(state.windowDays, { manual: true }));
  document.getElementById('btn-update')?.addEventListener('click', () => {
    state.updateModalOpen = true;
    state.updateErr = '';
    renderModals();
    if (!state.updateInfo || !state.updateInfo.ok) {
      checkPluginUpdate(true, false);
    }
  });
  document.getElementById('btn-export-png')?.addEventListener('click', () => openPoster(data));

  document.querySelectorAll('[data-theme-set]').forEach((el) => {
    el.addEventListener('click', () => {
      const m = el.getAttribute('data-theme-set');
      if (m === 'dark' || m === 'light') persistThemeMode(m);
    });
  });

  trackAnimationVisibility();
  const effTheme = resolveEffectiveTheme();
  bindWorldTreeCanvas(document.getElementById('sec-world-tree-wrap'), data, { state, effectiveTheme: effTheme, app });
  bindConvClicks(document.getElementById('sec-insights-wrap'), data);
  bindCashCannonStage(document.getElementById('sec-insights-wrap'), data, { state, effectiveTheme: effTheme });
  const engConvsEl = document.getElementById('sec-eng-convs-wrap');
  const shouldDropPile = state.pileDropSeq !== _playedPileDropSeq;
  bindBattlegroundsEvents(engConvsEl, data, { playDrop: shouldDropPile });
  bindLiveEvents(document.getElementById('sec-live'), data);
  bindLanguageZoo(document);
  if (data?.liveSessions) {
    _lastLiveFingerprint = buildLiveFingerprint(data.liveSessions, state.liveSelectedId || data.liveSessions.selectedId || '');
  }

  const bindLangRibbonToggle = (scope) => {
    (scope || document).querySelectorAll('[data-toggle-all-langs]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const opening = !state.langRibbonExpanded;
        hideSmartTooltip(true);
        const oldSec = document.querySelector('[data-mod-id="sec-lang-dna"]');
        const replaceRibbon = () => {
          if (!oldSec || !oldSec.isConnected || !state.data) {
            render();
            return;
          }
          const tpl = document.createElement('template');
          tpl.innerHTML = renderLangDnaRibbon(state.data, { state }).trim();
          const nextSec = tpl.content.firstElementChild;
          if (nextSec) {
            oldSec.replaceWith(nextSec);
            upgradeNativeTooltips(nextSec);
            initCollapsibleModules(nextSec);
            initStageResizers(nextSec);
            bindArsenalDockToggle(nextSec);
            bindLangRibbonToggle(nextSec);
            bindLanguageZoo(document);
            if (opening) {
              const drawer = nextSec.querySelector('.lang-all-drawer');
              if (drawer) animateDrawerReveal(drawer, true);
            }
          }
        };
        if (!opening && oldSec) {
          const drawer = oldSec.querySelector('.lang-all-drawer');
          state.langRibbonExpanded = false;
          if (drawer) {
            animateDrawerReveal(drawer, false, replaceRibbon);
            return;
          }
        } else {
          state.langRibbonExpanded = true;
        }
        replaceRibbon();
      });
    });
  };
  bindLangRibbonToggle(document);

  document.getElementById('btn-expand-all')?.addEventListener('click', () => {
    persistCollapsedSections([]);
    initCollapsibleModules(document.getElementById('app'));
    syncAllIndicators(document.getElementById('app'), { immediate: true });
    showToast('已展开全部模块');
  });

  document.querySelectorAll('[data-nav-sec]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-nav-sec');
      if (!id) return;
      jumpToSection(id);
    });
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
    state.flipError = '';
    renderModals();
  });
}

function bindModalEvents(data) {
  const closeBadge = () =>
    closeModalWithMotion('badge-backdrop', () => {
      state.selectedBadgeId = null;
      renderModals();
    });
  document.getElementById('btn-badge-close')?.addEventListener('click', closeBadge);
  document.getElementById('badge-backdrop')?.addEventListener('click', (e) => {
    if (e.target && e.target.id === 'badge-backdrop') closeBadge();
  });
  document.querySelectorAll('[data-badge-step]').forEach((el) => {
    el.addEventListener('click', () => stepBadgeModal(data, Number(el.getAttribute('data-badge-step') || 0)));
  });
  document.querySelectorAll('[data-pin-badge]').forEach((el) => {
    el.addEventListener('click', () => {
      const bid = el.getAttribute('data-pin-badge');
      if (!bid) return;
      const cur = Array.isArray(state.pinnedBadges) ? [...state.pinnedBadges] : [];
      const idx = cur.indexOf(bid);
      if (idx >= 0) {
        cur.splice(idx, 1);
        showToast('已从荣耀陈列台取消置顶');
      } else {
        if (cur.length >= 3) cur.shift();
        cur.push(bid);
        const title = data.achievements?.find((x) => x.id === bid)?.title || '该勋章';
        showToast(`已置顶「${title}」到荣耀陈列台`);
      }
      persistPinnedBadges(cur);
      rerenderMedals(data);
      renderModals();
    });
  });
  document.querySelectorAll('[data-badge-conv]').forEach((el) => {
    el.addEventListener('click', () => {
      const cid = el.getAttribute('data-badge-conv');
      if (!cid) return;
      state.selectedBadgeId = null;
      openConvDetail(data, cid, { revealed: Boolean(state.badgeRevealed) });
    });
  });
  document.querySelectorAll('#modal-root [data-eye-mod]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const modId = btn.getAttribute('data-eye-mod');
      if (modId === 'modal-session') state.sessionRevealed = !state.sessionRevealed;
      else if (modId === 'modal-badge') state.badgeRevealed = !state.badgeRevealed;
      else if (modId === 'modal-cmdk') state.cmdkRevealed = !state.cmdkRevealed;
      renderModals();
    });
  });
  document.querySelectorAll('#modal-root [data-edit-conv-dom]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const cid = btn.getAttribute('data-edit-conv-dom');
      if (!cid) return;
      state.editingConvId = cid;
      renderModals();
    });
  });
  const closeConvTag = () =>
    closeModalWithMotion('conv-tag-backdrop', () => {
      state.editingConvId = null;
      renderModals();
    });
  document.getElementById('btn-conv-tag-close')?.addEventListener('click', closeConvTag);
  document.getElementById('conv-tag-backdrop')?.addEventListener('click', (e) => {
    if (e.target && e.target.id === 'conv-tag-backdrop') closeConvTag();
  });
  document.querySelectorAll('[data-set-conv-dom]').forEach((el) => {
    el.addEventListener('click', () => applyConvDomainTag(data, state.editingConvId, el.getAttribute('data-set-conv-dom') || ''));
  });
  document.getElementById('btn-conv-tag-save')?.addEventListener('click', () => {
    const val = document.getElementById('conv-tag-custom')?.value || '';
    applyConvDomainTag(data, state.editingConvId, val);
  });
  document.getElementById('btn-conv-tag-reset')?.addEventListener('click', () => applyConvDomainTag(data, state.editingConvId, ''));
  document.getElementById('btn-conv-batch-copy')?.addEventListener('click', async (e) => {
    const btn = e.currentTarget;
    const idxPool = (Array.isArray(data.convIndex) && data.convIndex.length ? data.convIndex : Object.values(data.convDetails || {})).slice(0, 15);
    const rev = Boolean(state.sessionRevealed);
    const summary = idxPool.map((c, i) => ({
      name: rev ? c.title : `保密对话 #${i + 1}`,
      tech: c.workTechTags || [],
      cur: c.workDomainLabel || '通用代码研发与调试',
    }));
    const text = `请根据以下单场对话技术与工具指纹，用简短中文实作领域名归类，只输出一行 JSON（键为原 name，值为领域名）：\n${JSON.stringify(summary)}`;
    try {
      await navigator.clipboard.writeText(text);
      flashButtonStatus(btn, { iconHtml: uiIcon('check', 12), label: '已复制指纹' });
      showToast('已复制脱敏对话指纹，发给 AI 后将返回 JSON 粘贴到输入框即可批量生效');
    } catch {
      showToast('复制失败，请检查剪贴板权限');
    }
  });
  document.querySelectorAll('[data-badge-date]').forEach((el) => {
    el.addEventListener('click', () => {
      const dk = el.getAttribute('data-badge-date');
      if (!dk) return;
      state.selectedBadgeId = null;
      renderModals();
      selectDayPartial(data, dk);
      jumpToSection('sec-heatmap');
    });
  });

  if (state.posterCanvas) {
    posterPreview = bindPosterPreview(state, data, app, generatePosterCanvas, () =>
      closeModalWithMotion('poster-backdrop', () => {
        state.posterCanvas = null;
        renderModals();
        document.getElementById('btn-export-png')?.focus({preventScroll:true});
      }));
  }

  const launchFlipbook = async (sharePublic) => {
    if (state.flipBusy) return;
    state.flipBusy = true;
    state.flipError = '';
    renderModals();
    try {
      const res = await app.callServerTool({
        name: 'export_annual_html',
        arguments: {
          window_days: Number(state.windowDays || 0),
          share_public: Boolean(sharePublic),
          annual_mode: Boolean(state.flipAnnual),
          open_browser: true,
        },
      });
      if (state.data !== data) return;
      if (res?.isError || !res?.structuredContent?.filePath) {
        state.flipError = res?.content?.[0]?.text || '生成翻页 HTML 失败';
      } else {
        state.flipResult = res.structuredContent;
        showToast(sharePublic ? '已生成物理脱敏分享版 HTML 并在浏览器打开' : '已生成 3D 互动翻页战报并在浏览器打开');
      }
    } catch (e) {
      if (state.data === data) state.flipError = String(e?.message || e);
    } finally {
      if (state.data === data) {state.flipBusy = false;renderModals()}
    }
  };
  const closeStories = () =>
    closeModalWithMotion('story-backdrop', () => {
      state.storiesOpen = false;
      renderModals();
    });
  document.getElementById('btn-story-close')?.addEventListener('click', closeStories);
  document.getElementById('story-backdrop')?.addEventListener('click', (e) => {
    if (e.target && e.target.id === 'story-backdrop') closeStories();
  });
  document.querySelectorAll('[data-flip-annual]').forEach((el) => {
    el.addEventListener('click', () => {
      state.flipAnnual = el.getAttribute('data-flip-annual') === '1';
      renderModals();
    });
  });
  document.getElementById('btn-flip-open')?.addEventListener('click', () => launchFlipbook(false));
  document.getElementById('btn-flip-share')?.addEventListener('click', () => launchFlipbook(true));
  document.getElementById('btn-story-to-poster')?.addEventListener('click', () => openPoster(data));

  const closeSession = () =>
    closeModalWithMotion('session-backdrop', () => {
      state.selectedConvId = null;
      renderModals();
    });
  document.getElementById('btn-session-close')?.addEventListener('click', closeSession);
  document.getElementById('session-backdrop')?.addEventListener('click', (e) => {
    if (e.target && e.target.id === 'session-backdrop') closeSession();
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

  const closeCmdk = () =>
    closeModalWithMotion('cmdk-backdrop', () => {
      state.cmdkOpen = false;
      renderModals();
    });
  document.getElementById('btn-cmdk-close')?.addEventListener('click', closeCmdk);
  document.getElementById('cmdk-backdrop')?.addEventListener('click', (e) => {
    if (e.target && e.target.id === 'cmdk-backdrop') closeCmdk();
  });
  const closeUpdate = () =>
    closeModalWithMotion('update-backdrop', () => {
      state.updateModalOpen = false;
      renderModals();
    });
  document.getElementById('btn-upd-close')?.addEventListener('click', closeUpdate);
  document.getElementById('update-backdrop')?.addEventListener('click', (e) => {
    if (e.target && e.target.id === 'update-backdrop') closeUpdate();
  });
  document.getElementById('btn-upd-recheck')?.addEventListener('click', () => checkPluginUpdate(true, false));
  document.getElementById('btn-upd-apply')?.addEventListener('click', () => applyPluginUpdateNow());
  document.getElementById('btn-upd-copy')?.addEventListener('click', async (e) => {
    const btn = e.currentTarget;
    const cmd = resolveInstallCommand(state.updateInfo, DEFAULT_REPO_URL);
    try {
      await navigator.clipboard.writeText(cmd);
      flashButtonStatus(btn, { iconHtml: uiIcon('check', 12) });
      showToast('已复制更新命令到剪贴板');
    } catch {
      state.updateErr = `请手动复制命令：${cmd}`;
      renderModals();
    }
  });
  const openExternalUrl = async (url, copyToast = '已复制链接') => {
    if (!url) return;
    try {
      if (typeof app.openLink === 'function' && app.getHostCapabilities?.()?.openLinks) {
        await app.openLink({ url });
        return;
      }
    } catch {}
    try {
      await navigator.clipboard.writeText(url);
      showToast(copyToast);
    } catch {
      showToast(url);
    }
  };
  document.getElementById('btn-upd-repo')?.addEventListener('click', () => {
    const url = state.updateInfo?.release_url || state.updateInfo?.repo_url || DEFAULT_REPO_URL;
    openExternalUrl(url, '已复制 GitHub 仓库链接');
  });
  document.querySelectorAll('[data-upd-link]').forEach((el) => {
    el.addEventListener('click', (e) => {
      e.preventDefault();
      const url = el.getAttribute('data-upd-link');
      openExternalUrl(url, '已复制更新日志链接');
    });
  });

  const bindCmdkResultClicks = () => {
    document.querySelectorAll('[data-cmdk-conv]').forEach((el) => {
      el.addEventListener('click', () => {
        const cid = el.getAttribute('data-cmdk-conv');
        if (cid) {
          state.cmdkOpen = false;
          openConvDetail(data, cid, { revealed: Boolean(state.cmdkRevealed) });
        }
      });
    });
    document.querySelectorAll('[data-cmdk-sec]').forEach((el) => {
      el.addEventListener('click', () => {
        const secId = el.getAttribute('data-cmdk-sec');
        state.cmdkOpen = false;
        renderModals();
        if (secId) jumpToSection(secId);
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
      resBox.innerHTML = renderCmdkResultRows(items, 0, state.cmdkQuery, {
        fmtNum,
        escapeHtml,
        revealed: Boolean(state.cmdkRevealed),
      });
      bindCmdkResultClicks();
    }
  });
}

async function refresh(winDays = state.windowDays, { manual = false } = {}) {
  if (state.busy) return;
  const initial = state.data;
  const targetWin = Number(winDays || 0);
  const winChanged = targetWin !== Number(state.windowDays || 0);
  state.windowDays = targetWin;
  if (winChanged) {
    state.selectedDate = null;
    state.selectedHour = null;
    state.rangeMode = 'auto';
  }
  state.busy = true;
  const refBtn = document.getElementById('btn-refresh');
  if (refBtn) {
    refBtn.disabled = true;
    refBtn.classList.add('is-busy');
  } else if (!state.data) {
    render();
  }
  let ok = false;
  try {
    const res = await app.callServerTool({ name: 'get_heatmap_data', arguments: { window_days: targetWin } });
    if (state.data !== initial) return;
    if (res?.structuredContent?.days) {
      resetSnapshotState(res.structuredContent, false);
      state.data = res.structuredContent;
      if (state.data.server_version && state.data.server_version !== APP_VERSION && !state.updateInfo) {
        state.updateInfo = { ok: true, current_version: state.data.server_version, latest_version: APP_VERSION, has_update: false, restart_required: true, pending_restart_version: APP_VERSION };
      }
      state.windowDays = Number(res.structuredContent.windowDays ?? targetWin);
      hydratePrefsFromData(state.data);
      state.errorMsg = '';
      state.pileDropSeq += 1;
      ok = true;
    }
  } catch (err) {
    if (state.data === initial) state.errorMsg = String(err?.message || err);
  } finally {
    state.busy = false;
    render();
    if (manual && ok) {
      const nextBtn = document.getElementById('btn-refresh');
      if (nextBtn) flashButtonStatus(nextBtn, { iconHtml: uiIcon('check', 14), duration: 1200 });
    }
  }
}

// The host can reuse a view for unrelated data with identical ids and totals.
function resetSnapshotState(next, external) {
  if (!state.data) return;
  stopCurveReplay();
  hideSmartTooltip(true);
  _lastLiveFingerprint = '';
  Object.assign(state, {
    liveSelectedId:next.liveSessions?.selectedId || '', liveCurveCache:{}, liveCurveLoadingId:'',
    liveCompareId:'', livePage:0, liveZoomRange:[0,1], liveZoomCurve:null, liveFocusTurnId:0,
    selectedConvId:null, loadingConvId:null, editingConvId:null, selectedBadgeId:null,
    posterCanvas:null, storiesOpen:false, flipBusy:false, flipError:'', flipResult:null,
    cmdkOpen:false, cmdkQuery:'', cmdkIdx:0, toastMsg:'', modalCurveZoom:[0,1],
  });
  if (external) {
    clearTimeout(prefsSaveTimer);
    Object.assign(state,{selectedDate:null,selectedHour:null,intradayHour:null,intradayPhase:null,rangeMode:'auto',wtProgress:1,langRibbonExpanded:false});
    if (next.prefs?.saved) {
      Object.assign(state,{prefsDirty:false,themeDirty:false,collapseDirty:false,pinnedDirty:false});
    }
  }
}

app.ontoolinput = () => render();
app.ontoolresult = (r) => {
  if (r?.structuredContent?.days) {
    resetSnapshotState(r.structuredContent, true);
    state.data = r.structuredContent;
    if (state.data.server_version && state.data.server_version !== APP_VERSION && !state.updateInfo) {
      state.updateInfo = { ok: true, current_version: state.data.server_version, latest_version: APP_VERSION, has_update: false, restart_required: true, pending_restart_version: APP_VERSION };
    }
    state.windowDays = Number(r.structuredContent.windowDays || 0);
    hydratePrefsFromData(state.data);
    state.errorMsg = '';
    state.pileDropSeq += 1;
    render();
  }
};
app.onhostcontextchanged = (ctx) => applyTheme(ctx);

let tickerTimer = null;
function startKpiTicker() {
  if (tickerTimer) return;
  tickerTimer = setInterval(() => {
    const kpiBar = document.getElementById('kpi-bar');
    if (
      !state.data ||
      !kpiBar ||
      state.posterCanvas ||
      state.selectedBadgeId ||
      state.storiesOpen ||
      document.hidden ||
      kpiBar.classList.contains('is-collapsed')
    )
      return;
    const kr = kpiBar.getBoundingClientRect();
    if (kr.bottom < 0 || kr.top > window.innerHeight) return;
    state.kpiStep += 1;
    const defs = buildKpiDefs(state.data);
    document.querySelectorAll('.kpi-cell[data-kpi-idx]').forEach((cell) => {
      const idx = Number(cell.getAttribute('data-kpi-idx'));
      const item = defs[idx];
      if (!item || item.slideCount <= 1) return;
      const slideIdx = getKpiSlideIdx(idx, item.slideCount, state.kpiStep);
      setTimeout(() => {
        if (!cell.isConnected) return;
        transitionKpiCell(cell, item.slideAt(slideIdx));
      }, idx * 90);
    });
  }, 3600);
}

let _livePollTimer = null;
function startLivePoller() {
  if (_livePollTimer) return;
  _livePollTimer = setInterval(() => {
    if (!state.data || state.livePollEnabled === false || state.liveBusy || state.liveReplayActive || document.hidden) return;
    if (state.posterCanvas || state.selectedBadgeId || state.storiesOpen || state.cmdkOpen || state.updateModalOpen) return;
    const panel=document.getElementById('sec-live');
    if(!panel||!inView.has(panel)||panel.classList.contains('is-collapsed'))return;
    syncLiveSessions({ silent: true });
  }, 8000);
}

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
    syncUpdateButton();
    if(state.updateModalOpen)renderModals();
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
    syncUpdateButton();
    renderModals();
  }
}

async function boot() {
  window.addEventListener('keydown', (e) => {
    if ((e.key === 'ArrowRight' || e.key === 'ArrowLeft') && !state.selectedBadgeId && !state.cmdkOpen) {
      const tab = document.activeElement?.closest?.('[role="tab"]');
      const list = tab?.closest?.('[role="tablist"]');
      if (tab && list) {
        const tabs = [...list.querySelectorAll('[role="tab"]:not(:disabled)')];
        const idx = tabs.indexOf(tab);
        if (idx >= 0 && tabs.length > 1) {
          e.preventDefault();
          const next = tabs[(idx + (e.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length];
          next.focus();
          next.click();
          return;
        }
      }
    }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      if (state.data) {
        if (state.cmdkOpen) {
          closeModalWithMotion('cmdk-backdrop', () => {
            state.cmdkOpen = false;
            renderModals();
          });
        } else {
          state.cmdkOpen = true;
          state.cmdkQuery = '';
          state.cmdkIdx = 0;
          state.cmdkRevealed = true;
          renderModals();
          setTimeout(() => document.getElementById('cmdk-input')?.focus(), 20);
        }
      }
      return;
    }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'c' && state.posterCanvas) {
      const sel = window.getSelection?.()?.toString?.() || '';
      if (!sel) {
        e.preventDefault();
        posterPreview?.copy();
        return;
      }
    }
  const modalOpen = Boolean(
    state.selectedConvId ||
      state.cmdkOpen ||
      state.selectedBadgeId ||
      state.posterCanvas ||
      state.storiesOpen ||
      state.updateModalOpen ||
      state.editingConvId !== null
  );
  if (e.key === 'Escape' && modalOpen) {
      if (state.editingConvId !== null) {
        closeModalWithMotion('conv-tag-backdrop', () => {
          state.editingConvId = null;
          renderModals();
        });
        return;
      }
      const topBackdrop = document.querySelector('#modal-root .modal-backdrop:last-of-type');
      closeModalWithMotion(topBackdrop?.id || '', () => {
        state.selectedConvId = null;
        state.cmdkOpen = false;
        state.selectedBadgeId = null;
        state.posterCanvas = null;
        state.storiesOpen = false;
        state.updateModalOpen = false;
        renderModals();
      });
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
          openConvDetail(state.data, picked.id, { revealed: Boolean(state.cmdkRevealed) });
        }
      }
    } else if (state.selectedBadgeId && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) {
      e.preventDefault();
      stepBadgeModal(state.data, e.key === 'ArrowRight' ? 1 : -1);
    }
  });

  syncThemeToDom(false);
  initSmartTooltips();
  render();
  await app.connect();
  const hostCaps = app.getHostCapabilities?.() || {};
  setSceneHostSurface(hostCaps.message || hostCaps.updateModelContext ? 'pane' : 'global');
  applyTheme(app.getHostContext());
  if (!state.data) {
    await refresh();
  }
  setTimeout(() => {
    checkPluginUpdate(false, true).catch(() => {});
  }, 450);
  let _scrollRaf = 0;
  window.addEventListener('wheel', clearNavScrollLock, { passive: true });
  window.addEventListener('touchstart', clearNavScrollLock, { passive: true });
  window.addEventListener(
    'scroll',
    () => {
      if (_scrollRaf || !state.data) return;
      _scrollRaf = requestAnimationFrame(() => {
        _scrollRaf = 0;
        if (_navLockId && performance.now() < _navLockUntil) {
          const lockedEl = document.getElementById(_navLockId);
          const navH = (document.querySelector('.cockpit-nav')?.getBoundingClientRect().height || 48) + 28;
          if (lockedEl) {
            const top = lockedEl.getBoundingClientRect().top;
            const atBottom = window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 4;
            if (Math.abs(top - navH) <= 24 || atBottom) {
              clearNavScrollLock();
            }
          }
          return;
        }
        clearNavScrollLock();
        const ids = ['kpi-bar', 'sec-heatmap', 'sec-world-tree', 'sec-insights', 'sec-lang-dna', 'sec-engineering', 'sec-eng-trends-wrap', 'sec-medals', 'sec-rhythm'];
        const atPageBottom = window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 6;
        let activeId = ids[0];
        if (atPageBottom && window.scrollY > 40) {
          activeId = ids[ids.length - 1];
        } else {
          for (const id of ids) {
            const el = document.getElementById(id);
            if (el && el.getBoundingClientRect().top <= 140) activeId = id;
          }
        }
        if (state.activeSection !== activeId) {
          setActiveNavPill(activeId, { scrollPill: true });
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
