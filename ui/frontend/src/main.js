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
  setUnitStyle,
  formatDateKey,
  parseLocalDate,
} from './utils/format.js';
import { setHeatmapPalette } from './utils/color_scale.js';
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
import { uiIcon } from './visual/icons.js';
import { renderMedalDefsSprite } from './visual/medal_art.js';
import { RADAR_AXIS_META, renderSharedChartDefs } from './visual/charts.js';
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
  buildMarkdownReport,
  buildDailyCsv,
  buildSanitizedJson,
  renderExportCenterModal,
  renderSettingsModal,
  renderShortcutsModal,
  renderPerfHud,
  buildDemoDataset,
} from './components/export_center.js';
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
import { bindCurveInteractions } from './visual/live_curve_chart.js';
import { setSceneHostSurface, setSceneModalBlocked } from './visual/scene.js';
import {
  initStageResizers,
  setStageHeightsListener,
  hydrateStageHeights,
  applyStageHeightPreset,
} from './utils/stage_resize.js';
import {
  createInitialState,
  getVisibleNavItems,
  writeLocalIntradayOpen,
  writeLocalHeatmapMetric,
  writeLocalPalette,
} from './state/store.js';
import {
  syncModalFocusTrap,
  handleModalTabTrap,
  bindHeatmapRovingTabindex,
} from './utils/a11y.js';

const APP_VERSION = '3.6.0';
const DEFAULT_REPO_URL = 'https://github.com/LEFTX1/antigravity-token-heatmap';
const app = new App({ name: 'Token Heatmap', version: APP_VERSION }, {});
const state = createInitialState();
state.appRef = app;
state.lastBootDate = formatDateKey(new Date());

const REDACT_MODULES = ['sec-heatmap', 'sec-eng-convs', 'sec-insights-brief', 'sec-insights-finops'];
const COMPACT_HIDE_MODS = ['sec-world-tree', 'sec-insights-brief', 'sec-lang-dna', 'sec-eng-convs', 'sec-medals'];

let _playedPileDropSeq = 0;
let _battlePileCtrl = null;
let _medalResizeObs = null;
let _stageSaveTimer = null;

function fmtUpdErr(err) {
  const raw = String(err?.message || err || '未知网络或权限错误');
  if (/OFFLINE_LOCKED/i.test(raw)) return '已开启纯离线锁，可在「设置」中关闭后再检查更新';
  if (/timeout|timed out|abort/i.test(raw)) return '请求超时，请检查本地网络或代理设置后重试';
  if (/403|rate limit/i.test(raw)) return '触发 GitHub 接口频率限制，请稍后重试';
  return raw.slice(0, 240);
}

function syncExtPrefsToRuntime() {
  document.body.dataset.hudDodge = state.hudDodge ? '1' : '0';
  setUnitStyle(state.unitStyle === 'zh' ? 'zh' : 'intl');
  setHeatmapPalette(state.hmPalette || 'aurora');
}

function persistExtPrefs(patch = {}) {
  const payload = { ...patch };
  app.callServerTool({ name: 'save_ui_prefs_ext', arguments: payload }).catch(() => {});
}

setStageHeightsListener((map) => {
  clearTimeout(_stageSaveTimer);
  _stageSaveTimer = setTimeout(() => {
    persistExtPrefs({ stage_heights: map });
  }, 450);
});

function detectUpgradedMedals(data) {
  const list = Array.isArray(data?.achievements) ? data.achievements : [];
  if (!list.length) return;
  const prev = state.lastMedalLevels || {};
  const hadPrev = Object.keys(prev).length > 0;
  const upgraded = [];
  const nextMap = {};
  for (const b of list) {
    const lv = Number(b.level || 0);
    nextMap[b.id] = lv;
    if (hadPrev && lv > Number(prev[b.id] || 0)) upgraded.push(b.id);
  }
  state.lastMedalLevels = nextMap;
  if (upgraded.length) {
    state.newlyUpgradedBadges = [...new Set([...(state.newlyUpgradedBadges || []), ...upgraded])];
    showToast(`恭喜！${upgraded.length} 枚勋章晋升至新等级`);
  }
}

function hydratePrefsFromData(data) {
  const p = data?.prefs || {};
  if (!state.prefsDirty) {
    if (p.saved && Number.isFinite(Number(p.granularity))) {
      const g = Math.max(0, Math.min(100, Math.round(Number(p.granularity))));
      state.granularity = g;
      writeLocalGranularity(g);
    } else {
      const ls = readLocalGranularity();
      state.granularity = ls !== null ? ls : 50;
    }
  }
  if (!state.themeDirty) {
    const srvMode = p.themeMode;
    if (p.saved && (srvMode === 'dark' || srvMode === 'light' || srvMode === 'auto')) {
      state.themeMode = srvMode;
      writeLocalTheme(srvMode);
    } else {
      state.themeMode = readLocalTheme() || 'auto';
    }
  }
  if (!state.collapseDirty && p.saved && Array.isArray(p.collapsedSections)) {
    state.collapsedSections = [...p.collapsedSections];
    writeLocalCollapsedSections(state.collapsedSections);
  }
  if (!state.pinnedDirty && p.saved && Array.isArray(p.pinnedBadges)) {
    state.pinnedBadges = [...p.pinnedBadges];
    writePinnedBadges(state.pinnedBadges);
  }
  if (p.saved) {
    if (typeof p.offlineLock === 'boolean') state.offlineLock = p.offlineLock;
    if (typeof p.privacyAll === 'boolean') {
      state.privacyAll = p.privacyAll;
      state.maskedModules = p.privacyAll ? new Set(REDACT_MODULES) : new Set();
    }
    if (typeof p.hudDodge === 'boolean') state.hudDodge = p.hudDodge;
    if (p.viewPreset === 'compact' || p.viewPreset === 'full') state.viewPreset = p.viewPreset;
    if (['aurora', 'ocean', 'amber', 'viridis'].includes(p.hmPalette)) {
      state.hmPalette = p.hmPalette;
      writeLocalPalette(p.hmPalette);
    }
    if (p.currency === 'USD' || p.currency === 'CNY') state.currency = p.currency;
    if (Number(p.cnyRate) > 0) state.cnyRate = Number(p.cnyRate);
    if (p.unitStyle === 'intl' || p.unitStyle === 'zh') state.unitStyle = p.unitStyle;
    if (typeof p.tickerFun === 'boolean') state.tickerFun = p.tickerFun;
    if (typeof p.starLabels === 'boolean') state.starLabels = p.starLabels;
    if (p.starredConvs && typeof p.starredConvs === 'object') state.starredConvs = { ...p.starredConvs };
    if (p.stageHeights && typeof p.stageHeights === 'object') hydrateStageHeights(p.stageHeights);
  }
  syncExtPrefsToRuntime();
  syncThemeToDom(false);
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
    if (lbl) lbl.textContent = `${cnt}`;
  }
}

function applyPrivacyAll(nextVal) {
  state.privacyAll = Boolean(nextVal);
  state.maskedModules = state.privacyAll ? new Set(REDACT_MODULES) : new Set();
  state.sessionRevealed = !state.privacyAll;
  state.badgeRevealed = !state.privacyAll;
  state.cmdkRevealed = !state.privacyAll;
  persistExtPrefs({ privacy_all: state.privacyAll });
  if (state.data) render();
  showToast(state.privacyAll ? '已开启全站防录屏脱敏' : '已解除全站脱敏');
}

function applyViewPreset(nextPreset) {
  const preset = nextPreset === 'compact' ? 'compact' : 'full';
  state.viewPreset = preset;
  if (preset === 'compact') {
    persistCollapsedSections(COMPACT_HIDE_MODS);
    showToast('已切换为极简查数视图（仅展开 KPI / 热力图 / 雷达）');
  } else {
    persistCollapsedSections([]);
    showToast('已切换为全景沉浸视图');
  }
  persistExtPrefs({ view_preset: preset });
  if (state.data) render();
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
      btn.setAttribute('title', nextCol ? '展开此模块' : '收起此模块');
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
    btn.setAttribute('title', isCol ? '展开此模块' : '收起此模块');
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
  if (shouldRender && effective !== prevTheme && state.data) render();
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
  if (ctx.theme === 'dark' || ctx.theme === 'light') state.hostTheme = ctx.theme;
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
    pillsWrap.scrollTo({ left: Math.max(0, targetLeft), behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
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
  window.scrollTo({ top, behavior: prefersReducedMotion() ? 'instant' : 'smooth' });
}

function updateButtonState() {
  const upd = state.updateInfo;
  const hasNew = Boolean(upd?.has_update && !upd?.restart_required);
  const restartReq = Boolean(upd?.restart_required);
  const updCur = upd?.current_version || APP_VERSION;
  const updLatest = upd?.latest_version || updCur;
  const updBtnCls = hasNew
    ? 'nav-act-btn upd-btn has-new'
    : restartReq
      ? 'nav-act-btn upd-btn has-restart'
      : 'nav-act-btn upd-btn';
  const updTip = hasNew
    ? `发现新版本 v${updLatest}（当前 v${updCur}）· 点击查看`
    : restartReq
      ? `已更新至 v${updLatest} · 请重载插件生效`
      : `检查更新 · 当前 v${updCur}`;
  const updInner = hasNew
    ? `${uiIcon('update', 13)}<span class="new-badge">NEW</span>`
    : restartReq
      ? uiIcon('check', 13)
      : uiIcon('update', 13);
  return { updBtnCls, updTip, updInner };
}

function syncUpdateButton() {
  const button = document.getElementById('btn-update');
  if (!button) return;
  const { updBtnCls, updTip, updInner } = updateButtonState();
  if (button.className !== updBtnCls) {
    button.className = updBtnCls;
    button.innerHTML = updInner;
  }
  button.dataset.tip = updTip;
  button.setAttribute('aria-label', updTip);
}

function renderCockpitNav(data) {
  const navItems = getVisibleNavItems(data);
  const cur = state.activeSection || 'kpi-bar';
  const collapsedCnt = (state.collapsedSections || []).length;
  const s = data?.summary || {};
  const win = Number(state.windowDays || 0);
  const { updBtnCls, updTip, updInner } = updateButtonState();
  const themeLbl = state.themeMode === 'dark' ? '夜间' : state.themeMode === 'light' ? '日间' : '跟随宿主';
  const themeIco = state.themeMode === 'dark' ? uiIcon('moon', 13) : state.themeMode === 'light' ? uiIcon('sun', 13) : uiIcon('contrast', 13);

  return `
    <nav class="cockpit-nav" aria-label="驾驶舱快速导航">
      <div class="cockpit-nav-left">
        <div class="cockpit-pills" data-seg-id="cockpit-nav" role="tablist" aria-label="板块导航">
          ${navItems
            .map(
              ([id, lbl]) =>
                `<button type="button" class="cockpit-nav-btn ${cur === id ? 'active' : ''}" role="tab" aria-selected="${cur === id ? 'true' : 'false'}" data-nav-sec="${id}">${escapeHtml(lbl)}</button>`
            )
            .join('')}
        </div>
        <span class="nav-scroll-summary" id="nav-scroll-summary" hidden>${fmtNum(s.totalFresh || 0)} 净耗 · ${s.currentStreak || 0}天连击</span>
      </div>
      <div class="cockpit-actions">
        <div class="win-pill" data-seg-id="win-days" role="group" aria-label="全局时间窗口">
          ${[[0, '全'], [30, '30d'], [7, '7d']].map(([wd, wl]) => `<button type="button" class="win-btn ${win === wd ? 'active' : ''}" data-win-days="${wd}" title="切换统计窗口：${wd === 0 ? '全部历史' : `近 ${wd} 天`}">${wl}</button>`).join('')}
        </div>
        <span class="nav-act-div" aria-hidden="true"></span>
        <button type="button" class="nav-act-btn expand-all-btn" id="btn-expand-all" style="${collapsedCnt ? '' : 'display:none'}" title="一键展开所有已收起模块">${uiIcon('layers', 12)}<span>${collapsedCnt}</span></button>
        <button type="button" class="nav-act-btn" id="btn-open-cmdk" title="全历史战局快搜 (Ctrl+K)">${uiIcon('search', 13)}</button>
        <button type="button" class="nav-act-btn ${state.viewPreset === 'compact' ? 'is-active' : ''}" id="btn-toggle-preset" title="切换 极简查数 / 全景沉浸 视图">${state.viewPreset === 'compact' ? '全景' : '极简'}</button>
        <button type="button" class="nav-act-btn" id="btn-theme-cycle" title="主题：${themeLbl}（点击切换 夜间 / 自动 / 日间，快捷键 T）">${themeIco}</button>
        <button type="button" class="nav-act-btn ${state.privacyAll ? 'is-active' : ''}" id="btn-privacy-all" title="全站防录屏脱敏 (P)">${uiIcon(state.privacyAll ? 'eyeOff' : 'eye', 13)}</button>
        <button type="button" class="nav-act-btn" id="btn-open-export" title="导出与分享中心 (海报 / 3D HTML / MD / CSV / JSON)">${uiIcon('download', 13)}</button>
        <button type="button" class="nav-act-btn" id="btn-open-settings" title="设置与数据体检">${uiIcon('cpu', 13)}</button>
        <button type="button" class="nav-act-btn" id="btn-open-shortcuts" title="快捷键速查 (?)">?</button>
        <button type="button" class="${updBtnCls}" id="btn-update" title="${escapeHtml(updTip)}">${updInner}</button>
        <button type="button" class="nav-act-btn is-primary ${state.busy ? 'is-busy' : ''}" id="btn-refresh" title="刷新统计 (R)" ${state.busy ? 'disabled' : ''}>${uiIcon('refresh', 13)}</button>
      </div>
    </nav>
  `;
}

let _bootPlayed = false;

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
  const isSparse = (s.activeDays || 0) < 3 && !state.demoMode;
  const demoBanner = state.demoMode
    ? `<div class="demo-banner"><span>当前为 <strong>内置示例体验模式</strong>（非你的真实本地日志）</span><button type="button" class="btn sm primary" id="btn-exit-demo">退出示例，回到真实数据</button></div>`
    : isSparse
      ? `<div class="demo-banner"><span>检测到本地活跃天数较少（${s.activeDays || 0} 天），可先体验高密度示例视图</span><button type="button" class="btn sm subtle" id="btn-enter-demo">载入示例数据</button></div>`
      : '';

  root.innerHTML = `
    ${renderSharedChartDefs()}
    ${renderMedalDefsSprite()}
    <div class="shell">
      <header class="topbar">
        <div class="brand-lockup">
          ${uiIcon('brand', 34, 'app-brand-mark')}
          <div class="brand-text">
            <div class="title-row">
              <h1>Token 热力图<span class="title-wall-badge">战绩墙</span></h1>
              <span class="streak-pill" title="当前连续活跃">${uiIcon('fire', 12)} <span data-num-key="hdr-streak" data-num-val="${Number(s.currentStreak || 0)}" data-num-fmt="int">${s.currentStreak || 0}</span> 天连击</span>
            </div>
            <div class="header-chips">
              <span class="hdr-chip" title="累计活跃天数">${uiIcon('calendar', 11)} <span data-num-key="hdr-days" data-num-val="${Number(s.activeDays || 0)}" data-num-fmt="int">${s.activeDays || 0}</span> 天活跃</span>
              <span class="hdr-chip" title="主对话（含现存/归档/已删） + 子代理">${uiIcon('chat', 11)} <span data-num-key="hdr-main" data-num-val="${Number(s.mainConvs || 0)}" data-num-fmt="int">${s.mainConvs || 0}</span> 主 · <span data-num-key="hdr-sub" data-num-val="${Number(s.subConvs || 0)}" data-num-fmt="int">${s.subConvs || 0}</span> 子</span>
              <span class="hdr-chip" title="总交互次数">${uiIcon('bolt', 11)} <span data-num-key="hdr-calls" data-num-val="${Number(s.totalCalls || 0)}" data-num-fmt="fmtNum">${fmtNum(s.totalCalls)}</span> 次交互</span>
            </div>
          </div>
        </div>
      </header>

      ${renderCockpitNav(data)}
      <main class="shell-main">
        ${demoBanner}
        ${state.errorMsg ? `<div class="banner-err">${escapeHtml(state.errorMsg)}</div>` : ''}

        ${renderKpiSection(data, { state, effectiveTheme: effTheme })}
        ${renderPulseRadarSection(data, { state })}

        <div id="sec-heatmap-wrap">${renderHeatmapSection(data, { state })}</div>
        <div id="sec-world-tree-wrap">${renderWorldTreeSection(data, { state })}</div>
        <div id="sec-insights-wrap">${renderInsightsFinopsSection(data, state, { fmtNum, escapeHtml })}</div>
        ${renderLangDnaRibbon(data, { state })}
        <div class="battle-live-cluster" id="sec-engineering">
          <div id="sec-eng-convs-wrap">${renderBattlegroundsCard(data, { state, effectiveTheme: effTheme })}</div>
        </div>
        <div id="sec-medals-wrap">${renderAchievementsSection(data, { state })}</div>
      </main>
    </div>
    ${renderPerfHud(state, data)}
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
  _toastTimer = setTimeout(() => el.classList.remove('is-open'), 2600);
}

let posterPreview;
function renderModals() {
  posterPreview?.dispose();
  posterPreview = null;
  const modalRoot = document.getElementById('modal-root');
  if (!modalRoot) return;
  const data = state.data;
  if (!data) {
    if (modalRoot.innerHTML) modalRoot.innerHTML = '';
    setSceneModalBlocked(false);
    syncModalFocusTrap(modalRoot);
    return;
  }

  const anyModalOpen = Boolean(
    state.posterCanvas ||
    state.selectedBadgeId ||
    state.storiesOpen ||
    state.selectedConvId ||
    state.cmdkOpen ||
    state.editingConvId !== null ||
    state.updateModalOpen ||
    state.exportOpen ||
    state.settingsOpen ||
    state.shortcutsOpen
  );
  if (!anyModalOpen) {
    if (modalRoot.innerHTML) modalRoot.innerHTML = '';
    setSceneModalBlocked(false);
    syncModalFocusTrap(modalRoot);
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
  const avgConvFresh = Number(data.summary?.mainConvs || 0) > 0
    ? Number(data.summary?.totalFresh || 0) / Number(data.summary.mainConvs)
    : 0;
  const isStarred = Boolean(selConv && state.starredConvs?.[selConv.id]);

  modalRoot.innerHTML = `
    ${renderPosterModal({ state })}
    ${renderBadgeModal(data, { state })}
    ${state.storiesOpen ? renderStoriesModal(data, state, fmtNum, escapeHtml) : ''}
    ${selConv ? renderSessionModal(selConv, { fmtNum, escapeHtml, modalCurveLens: state.modalCurveLens, modalCurveZoom: state.modalCurveZoom, revealed: state.sessionRevealed, avgConvFresh, isStarred }) : ''}
    ${state.cmdkOpen ? renderCommandPaletteModal(data, state.cmdkQuery, state.cmdkIdx, { fmtNum, escapeHtml, revealed: state.cmdkRevealed }) : ''}
    ${renderConvTagModal(data, state.editingConvId, { escapeHtml, revealed: state.sessionRevealed })}
    ${renderUpdateModal(state, { appVersion: APP_VERSION, defaultRepoUrl: DEFAULT_REPO_URL, escapeHtml })}
    ${renderExportCenterModal(data, state)}
    ${renderSettingsModal(data, state)}
    ${renderShortcutsModal(state)}
  `;

  bindModalEvents(data);
  setSceneModalBlocked(Boolean(modalRoot.querySelector('.modal-backdrop')));
  syncModalFocusTrap(modalRoot);
  upgradeNativeTooltips(modalRoot);
  syncModalTransitions(modalRoot);
  syncAllIndicators(modalRoot);
  hideSmartTooltip(true);
}

async function openConvDetail(data, cid, { revealed = true } = {}) {
  if (!cid) return;
  state.sessionRevealed = Boolean(revealed) && !state.privacyAll;
  state.modalCurveZoom = [0, 1];
  const isLiveRunning = Boolean(
    (data.liveSessions?.sessions || []).some((s) => s.id === cid && s.runState !== 'idle')
  );
  if (data.convDetails?.[cid]?.curve && !isLiveRunning) {
    state.selectedConvId = cid;
    state.loadingConvId = null;
    renderModals();
    return;
  }
  state.selectedConvId = cid;
  state.loadingConvId = cid;
  renderModals();
  try {
    const t0 = performance.now();
    const res = await app.callServerTool({ name: 'get_session_detail', arguments: { conv_id: cid } });
    state.lastRpcMs = Math.round(performance.now() - t0);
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
    rerenderSection('sec-insights-wrap', renderInsightsFinopsSection(d, state, { fmtNum, escapeHtml }), d, bindInsightsEvents),
  'sec-insights-finops': (d) =>
    rerenderSection('sec-insights-wrap', renderInsightsFinopsSection(d, state, { fmtNum, escapeHtml }), d, bindInsightsEvents),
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
      bindArsenalSearchLinks(next);
      upgradeNativeTooltips(next);
    } else {
      dock.remove();
    }
  },
  'sec-eng-convs': (d) =>
    rerenderSection('sec-eng-convs-wrap', renderBattlegroundsCard(d, { state, effectiveTheme: resolveEffectiveTheme() }), d, (wrap, dd) => {
      bindBattlegroundsEvents(wrap, dd, { playDrop: false });
    }),
};

let motionObserver;
const tracked = new Set();
const inView = new Set();
function trackAnimationVisibility() {
  if (!motionObserver) {
    motionObserver = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          const node = entry.target;
          if (!tracked.has(node)) continue;
          const seen = entry.isIntersecting && entry.intersectionRatio > 0;
          if (seen) inView.add(node);
          else inView.delete(node);
          node.classList.toggle('motion-asleep', !seen);
          node.classList.toggle('motion-awake', seen);
        }
        syncPanelTimers();
      },
      { threshold: [0, 0.001] }
    );
    document.addEventListener('visibilitychange', syncPanelTimers);
  }
  for (const el of tracked) {
    if (!el.isConnected) {
      motionObserver.unobserve(el);
      tracked.delete(el);
      inView.delete(el);
    }
  }
  for (const el of document.querySelectorAll('#sec-insights,#sec-medals,#kpi-bar')) {
    if (tracked.has(el)) continue;
    tracked.add(el);
    motionObserver.observe(el);
  }
  syncPanelTimers();
}

function syncPanelTimers() {
  const shown = (id) => !document.hidden && inView.has(document.getElementById(id));
  if (shown('kpi-bar') && !document.getElementById('kpi-bar').classList.contains('is-collapsed') && !prefersReducedMotion()) {
    startKpiTicker();
  } else {
    clearInterval(tickerTimer);
    tickerTimer = null;
  }
}

function rerenderSection(id, html, data, bindExtra) {
  const wrap = document.getElementById(id);
  if (!wrap) return;
  wrap.innerHTML = html;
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

function bindArsenalSearchLinks(scope) {
  if (!scope) return;
  scope.querySelectorAll('[data-search-query]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const q = btn.getAttribute('data-search-query') || '';
      if (!state.data) return;
      state.cmdkOpen = true;
      state.cmdkQuery = q;
      state.cmdkIdx = 0;
      state.cmdkRevealed = !state.privacyAll;
      renderModals();
      setTimeout(() => document.getElementById('cmdk-input')?.focus(), 20);
    });
  });
}

function bindInsightsEvents(wrap, dd) {
  if (!wrap) return;
  bindConvClicks(wrap, dd);
  bindCashCannonStage(wrap, dd, { state, effectiveTheme: resolveEffectiveTheme() });
  wrap.querySelector('[data-toggle-currency]')?.addEventListener('click', () => {
    state.currency = state.currency === 'CNY' ? 'USD' : 'CNY';
    persistExtPrefs({ currency: state.currency });
    _MOD_RENDERERS['sec-insights-finops'](dd);
    renderKpiRefresh(dd);
  });
  wrap.querySelector('[data-toggle-vault-split]')?.addEventListener('click', () => {
    state.vaultSplitMode = !state.vaultSplitMode;
    _MOD_RENDERERS['sec-insights-finops'](dd);
  });
}

function renderKpiRefresh(dd) {
  const pulse = document.querySelector('#pulse-radar-grid');
  if (pulse && dd) {
    pulse.outerHTML = renderPulseRadarSection(dd, { state });
    bindPulseRadarEvents(document, dd);
  }
}

function selectDayPartial(data, dayKey) {
  state.selectedDate = dayKey || null;
  if (state.selectedDate) state.intradayScope = 'day';
  state.intradayHour = null;
  state.intradayPhase = null;
  rerenderHeatmap(data);
}

function stepSelectedDay(data, delta) {
  const keys = Object.keys(data?.days || {}).sort();
  if (!keys.length) return;
  const curIdx = state.selectedDate ? keys.indexOf(state.selectedDate) : keys.length - 1;
  const nextIdx = Math.max(0, Math.min(keys.length - 1, curIdx + delta));
  selectDayPartial(data, keys[nextIdx]);
}

function bindHeatmapEvents(scope, data) {
  if (!scope) return;
  bindHeatmapRovingTabindex(scope);
  scope.querySelector('[data-close-day]')?.addEventListener('click', () => selectDayPartial(data, null));
  scope.querySelector('[data-clear-compare]')?.addEventListener('click', () => {
    state.compareRange = null;
    rerenderHeatmap(data);
  });
  scope.querySelectorAll('[data-hm-pal]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const pal = btn.getAttribute('data-hm-pal') || 'aurora';
      if (pal === state.hmPalette) return;
      state.hmPalette = pal;
      writeLocalPalette(pal);
      setHeatmapPalette(pal);
      persistExtPrefs({ hm_palette: pal });
      rerenderHeatmap(data);
    });
  });
  scope.querySelector('[data-toggle-wdwe]')?.addEventListener('click', () => {
    state.intradayCompareWdWe = !state.intradayCompareWdWe;
    rerenderHeatmap(data);
  });
  scope.querySelector('[data-xlink-wt]')?.addEventListener('click', (e) => {
    const dk = e.currentTarget.getAttribute('data-xlink-wt');
    if (dk) window.dispatchEvent(new CustomEvent('th-wt-seek-date', { detail: { date: dk } }));
  });
  scope.querySelector('[data-xlink-star]')?.addEventListener('click', (e) => {
    const dk = e.currentTarget.getAttribute('data-xlink-star');
    const topC = data.days?.[dk]?.topConvs?.[0];
    if (topC?.id) {
      state.liveSelectedId = topC.id;
      _battlePileCtrl?.setSelectedId?.(topC.id, { pulse: true });
      jumpToSection('sec-engineering');
      showToast(`已在星海定位 ${dk} 当日主力对话`);
    } else {
      jumpToSection('sec-engineering');
    }
  });
  scope.querySelectorAll('[data-day]').forEach((el) => {
    el.addEventListener('click', (e) => {
      const key = el.dataset.day;
      if (e.shiftKey && el.matches('.sq') && key) {
        const anchor = state.selectedDate || (state.compareRange?.[0] ?? key);
        state.compareRange = [anchor, key];
        rerenderHeatmap(data);
        return;
      }
      selectDayPartial(data, el.matches('.sq') && state.selectedDate === key ? null : key);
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
      phaseBtns.forEach((b) => b.classList.toggle('is-active', hasPhase && Number(b.getAttribute('data-id-phase')) === pIdx));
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
    panel.querySelector('.intraday-grid')?.addEventListener('pointerleave', () => syncHourFocus(state.intradayHour ?? defaultHr));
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
  scope.querySelector('#heatmap-granularity')?.addEventListener('input', (e) => {
    const val = Number(e.target.value);
    state.granularity = val;
    applyLiveGranularityDom(data, state.heatmapMetric || 'fresh', val);
  });
  scope.querySelector('#heatmap-granularity')?.addEventListener('change', (e) => persistGranularity(Number(e.target.value)));
  scope.querySelector('#btn-gran-reset')?.addEventListener('click', () => {
    const s = scope.querySelector('#heatmap-granularity');
    if (s) s.value = '50';
    applyLiveGranularityDom(data, state.heatmapMetric || 'fresh', 50);
    persistGranularity(50);
  });
  bindConvClicks(scope.querySelector('.day-strip'), data);
}

const rerenderHeatmap = (d) => _MOD_RENDERERS['sec-heatmap'](d);
const rerenderArsenal = (d) => _MOD_RENDERERS['sec-arsenal'](d);
const rerenderEngineering = (d) => _MOD_RENDERERS['sec-eng-convs'](d);

async function applyConvDomainTag(data, convId, nextTag) {
  const idxPool = Array.isArray(data?.convIndex) && data.convIndex.length ? data.convIndex : Object.values(data?.convDetails || {});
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
    await app.callServerTool({ name: 'save_ui_prefs', arguments: { conv_tags: patchMap } });
    await refresh(state.windowDays);
    showToast(rawTxt ? '已更新本场对话领域，实作版图已同步' : '已恢复本场对话自动归类');
  } catch {
    showToast('保存领域标签失败');
  }
}

function bindBattlegroundsEvents(wrap, data, { playDrop = false } = {}) {
  if (!wrap || !data) return;
  _battlePileCtrl = bindBattlePileCanvas(wrap, data, {
    state,
    effectiveTheme: resolveEffectiveTheme(),
    selectedId: state.liveSelectedId || data?.liveSessions?.selectedId || '',
    colorMode: state.pileColorMode === 'lifecycle' ? 'lifecycle' : state.pileColorMode === 'model' ? 'model' : 'cosmic',
    onSelectConv: (cid) => {
      state.liveSelectedId = cid;
      _battlePileCtrl?.setSelectedId?.(cid || '', { pulse: false });
    },
    onOpenConv: (cid, rev) => openConvDetail(data, cid, { revealed: rev }),
    playDrop,
    onDropPlayed: () => { _playedPileDropSeq = state.pileDropSeq; },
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
          b.classList.toggle('active', b === btn);
          b.setAttribute('aria-selected', b === btn ? 'true' : 'false');
        });
        syncSlidingIndicator(sw);
      }
      _battlePileCtrl?.setColorMode?.(mode);
    });
  });
  wrap.querySelectorAll('[data-pile-filter]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const f = btn.getAttribute('data-pile-filter') || 'all';
      if (f === state.pileFilter) return;
      state.pileFilter = f;
      _MOD_RENDERERS['sec-eng-convs'](data);
    });
  });
  wrap.querySelector('[data-toggle-star-labels]')?.addEventListener('click', () => {
    state.starLabels = !state.starLabels;
    persistExtPrefs({ star_labels: state.starLabels });
    _MOD_RENDERERS['sec-eng-convs'](data);
  });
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
    if (measured > 0 && measured !== state.medalCols) state.medalCols = measured;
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
    });
  });
  scope.querySelectorAll('[data-badge-id]').forEach((el) => {
    el.addEventListener('click', () => {
      const bid = el.getAttribute('data-badge-id');
      state.selectedBadgeId = bid;
      state.newlyUpgradedBadges = (state.newlyUpgradedBadges || []).filter((x) => x !== bid);
      state.badgeRevealed = !state.privacyAll;
      renderModals();
    });
  });
}

function stepBadgeModal(data, delta) {
  if (!state.selectedBadgeId || !data?.achievements?.length) return;
  const all = getFilteredSortedMedals(data.achievements, state.pinnedBadges);
  const catFiltered = state.medalCategory && state.medalCategory !== 'all'
    ? all.filter((x) => x.category === state.medalCategory)
    : all;
  const pool = catFiltered.some((x) => x.id === state.selectedBadgeId) ? catFiltered : all;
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
      dock.classList.toggle('is-collapsed', nextCol);
      btn.setAttribute('aria-expanded', nextCol ? 'false' : 'true');
      const act = btn.querySelector('.ars-dock-act');
      if (act?.firstChild?.nodeType === 3) act.firstChild.nodeValue = nextCol ? '展开' : '收起';
      const zooStage = dock.closest('#sec-lang-dna')?.querySelector('.lang-zoo-stage');
      if (zooStage && !Number(zooStage.dataset.customHeight || 0)) zooStage.dispatchEvent(new CustomEvent('stage-resized'));
      hideSmartTooltip(true);
    });
  });
}

async function openPoster(data) {
  state.posterEdition ??= Math.min(window.innerWidth, window.innerHeight) < 600 ? 'phone' : 'detail';
  try {
    state.posterCanvas = await generatePosterCanvas(data, { state });
    state.storiesOpen = false;
    state.exportOpen = false;
    renderModals();
  } catch (e) {
    state.errorMsg = `生成海报失败：${e?.message || e}`;
    render();
  }
}

function bindPulseRadarEvents(scope, data) {
  const triSvg = scope.querySelector('[data-tri-svg]');
  const cVal = triSvg?.querySelector('[data-tri-center-val]');
  const cLbl = triSvg?.querySelector('[data-tri-center-lbl]');
  const defVal = cVal?.textContent || '';
  const defLbl = cLbl?.textContent || '';
  scope.querySelectorAll('[data-tri-hover]').forEach((row) => {
    row.addEventListener('pointerenter', () => {
      if (cVal) cVal.textContent = row.getAttribute('data-tri-val') || defVal;
      if (cLbl) cLbl.textContent = row.getAttribute('data-tri-lbl') || defLbl;
    });
    row.addEventListener('pointerleave', () => {
      if (cVal) cVal.textContent = defVal;
      if (cLbl) cLbl.textContent = defLbl;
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
  scope.querySelectorAll('[data-radar-key]').forEach((el) => {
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
}

function bindEvents(data) {
  initStageResizers(document.getElementById('app') || document);
  bindArsenalDockToggle(document);
  bindArsenalSearchLinks(document);
  bindHeatmapEvents(document.getElementById('sec-heatmap-wrap'), data);
  bindEyeEvents(document.getElementById('app'), data);
  bindMedalEvents(document.getElementById('sec-medals-wrap'), data);
  bindPulseRadarEvents(document, data);
  bindInsightsEvents(document.getElementById('sec-insights-wrap'), data);

  document.getElementById('btn-refresh')?.addEventListener('click', () => refresh(state.windowDays, { manual: true }));
  document.getElementById('btn-open-cmdk')?.addEventListener('click', () => {
    state.cmdkOpen = true;
    state.cmdkQuery = '';
    state.cmdkIdx = 0;
    state.cmdkRevealed = !state.privacyAll;
    renderModals();
    setTimeout(() => document.getElementById('cmdk-input')?.focus(), 20);
  });
  document.getElementById('btn-toggle-preset')?.addEventListener('click', () =>
    applyViewPreset(state.viewPreset === 'compact' ? 'full' : 'compact')
  );
  document.getElementById('btn-privacy-all')?.addEventListener('click', () => applyPrivacyAll(!state.privacyAll));
  document.getElementById('btn-open-export')?.addEventListener('click', () => {
    state.exportOpen = true;
    state.flipError = '';
    renderModals();
  });
  document.getElementById('btn-open-settings')?.addEventListener('click', async () => {
    state.settingsOpen = true;
    renderModals();
    try {
      const res = await app.callServerTool({ name: 'manage_cache', arguments: { action: 'diagnostics' } });
      if (res?.structuredContent?.ok) {
        state.diagInfo = res.structuredContent;
        if (state.settingsOpen) renderModals();
      }
    } catch {}
  });
  document.getElementById('btn-open-shortcuts')?.addEventListener('click', () => {
    state.shortcutsOpen = true;
    renderModals();
  });
  document.getElementById('btn-update')?.addEventListener('click', () => {
    state.updateModalOpen = true;
    state.updateErr = '';
    renderModals();
    if (!state.updateInfo || !state.updateInfo.ok) checkPluginUpdate(true, false);
  });
  document.getElementById('btn-enter-demo')?.addEventListener('click', () => {
    state._realDataBackup = state.data;
    state.demoMode = true;
    state.data = buildDemoDataset();
    render();
  });
  document.getElementById('btn-exit-demo')?.addEventListener('click', () => {
    state.demoMode = false;
    state.data = state._realDataBackup || null;
    state._realDataBackup = null;
    if (!state.data) refresh(0);
    else render();
  });
  document.querySelector('[data-close-perf]')?.addEventListener('click', () => {
    state.perfOpen = false;
    render();
  });
  document.querySelectorAll('[data-win-days]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const wd = Number(btn.getAttribute('data-win-days') || 0);
      if (wd === Number(state.windowDays || 0)) return;
      refresh(wd, { manual: true });
    });
  });
  document.getElementById('btn-theme-cycle')?.addEventListener('click', () => {
    const order = ['dark', 'auto', 'light'];
    persistThemeMode(order[(order.indexOf(state.themeMode) + 1) % 3]);
  });
  document.querySelectorAll('[data-theme-set]').forEach((el) => {
    el.addEventListener('click', () => {
      const m = el.getAttribute('data-theme-set');
      if (m === 'dark' || m === 'light' || m === 'auto') persistThemeMode(m);
    });
  });
  document.querySelectorAll('[data-kpi-drill]').forEach((el) => {
    el.addEventListener('click', () => {
      const target = el.getAttribute('data-kpi-drill') || '';
      if (target.startsWith('hm:')) {
        const m = normalizeHeatmapMetric(target.slice(3));
        state.heatmapMetric = m;
        writeLocalHeatmapMetric(m);
        rerenderHeatmap(data);
        jumpToSection('sec-heatmap');
      } else if (target.startsWith('sec:')) {
        jumpToSection(target.slice(4));
      } else if (target.startsWith('dock:')) {
        if (state.arsenalDockCollapsed) {
          state.arsenalDockCollapsed = false;
          _MOD_RENDERERS['sec-arsenal'](data);
        }
        jumpToSection('sec-lang-dna');
      } else if (target) {
        jumpToSection(target);
      }
    });
  });

  trackAnimationVisibility();
  bindWorldTreeCanvas(document.getElementById('sec-world-tree-wrap'), data, { state, effectiveTheme: resolveEffectiveTheme(), app });
  bindBattlegroundsEvents(document.getElementById('sec-eng-convs-wrap'), data, { playDrop: state.pileDropSeq !== _playedPileDropSeq });
  bindLanguageZoo(document);
  document.querySelectorAll('.zoo-critter[data-language]').forEach((el) => {
    if (el.classList.contains('is-other')) return;
    el.addEventListener('click', () => {
      const lang = el.getAttribute('data-language') || '';
      state.selectedZooLang = state.selectedZooLang === lang ? '' : lang;
      replaceLangRibbon();
    });
  });
  document.querySelector('[data-close-zoo-lang]')?.addEventListener('click', () => {
    state.selectedZooLang = '';
    replaceLangRibbon();
  });

  const replaceLangRibbon = () => {
    const oldSec = document.querySelector('[data-mod-id="sec-lang-dna"]');
    if (!oldSec || !oldSec.isConnected || !state.data) { render(); return; }
    const tpl = document.createElement('template');
    tpl.innerHTML = renderLangDnaRibbon(state.data, { state }).trim();
    const nextSec = tpl.content.firstElementChild;
    if (!nextSec) return;
    oldSec.replaceWith(nextSec);
    upgradeNativeTooltips(nextSec);
    initCollapsibleModules(nextSec);
    initStageResizers(nextSec);
    bindArsenalDockToggle(nextSec);
    bindArsenalSearchLinks(nextSec);
    bindLangRibbonToggle(nextSec);
    nextSec.querySelectorAll('.zoo-critter[data-language]').forEach((el) => {
      if (el.classList.contains('is-other')) return;
      el.addEventListener('click', () => {
        const lang = el.getAttribute('data-language') || '';
        state.selectedZooLang = state.selectedZooLang === lang ? '' : lang;
        replaceLangRibbon();
      });
    });
    nextSec.querySelector('[data-close-zoo-lang]')?.addEventListener('click', () => {
      state.selectedZooLang = '';
      replaceLangRibbon();
    });
    bindLanguageZoo(document);
  };

  const bindLangRibbonToggle = (scope) => {
    (scope || document).querySelectorAll('[data-toggle-all-langs]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const opening = !state.langRibbonExpanded;
        hideSmartTooltip(true);
        if (!opening) {
          const drawer = document.querySelector('[data-mod-id="sec-lang-dna"] .lang-all-drawer');
          state.langRibbonExpanded = false;
          if (drawer) { animateDrawerReveal(drawer, false, replaceLangRibbon); return; }
        } else {
          state.langRibbonExpanded = true;
        }
        replaceLangRibbon();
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
    btn.addEventListener('click', () => jumpToSection(btn.getAttribute('data-nav-sec')));
  });
}

async function saveOrCopyExport(filename, content, ext) {
  try {
    const res = await app.callServerTool({
      name: 'save_text_export',
      arguments: { filename, content },
    });
    if (res?.structuredContent?.filePath) {
      state.flipResult = res.structuredContent;
      showToast(`已导出 ${ext.toUpperCase()} 至 reports 目录`);
      renderModals();
      return;
    }
  } catch {}
  try {
    await navigator.clipboard.writeText(content);
    showToast(`已复制 ${ext.toUpperCase()} 内容到剪贴板`);
  } catch {
    showToast('导出失败，请检查权限');
  }
}

function bindModalEvents(data) {
  const closeBy = (id, fn) => closeModalWithMotion(id, () => { fn(); renderModals(); });

  // Export Center
  document.getElementById('btn-export-close')?.addEventListener('click', () => closeBy('export-backdrop', () => { state.exportOpen = false; }));
  document.getElementById('export-backdrop')?.addEventListener('click', (e) => { if (e.target?.id === 'export-backdrop') closeBy('export-backdrop', () => { state.exportOpen = false; }); });
  document.getElementById('exp-poster-title')?.addEventListener('input', (e) => { state.posterCustomTitle = e.target.value; });
  document.getElementById('exp-poster-author')?.addEventListener('input', (e) => { state.posterCustomAuthor = e.target.value; });
  document.getElementById('btn-exp-poster')?.addEventListener('click', () => openPoster(data));
  document.getElementById('btn-exp-flip-priv')?.addEventListener('click', () => launchFlipbook(false));
  document.getElementById('btn-exp-flip-share')?.addEventListener('click', () => launchFlipbook(true));
  document.getElementById('btn-exp-md')?.addEventListener('click', () => saveOrCopyExport(`token-report-${formatDateKey(new Date())}.md`, buildMarkdownReport(data, state), 'md'));
  document.getElementById('btn-exp-csv')?.addEventListener('click', () => saveOrCopyExport(`token-daily-${formatDateKey(new Date())}.csv`, buildDailyCsv(data), 'csv'));
  document.getElementById('btn-exp-json')?.addEventListener('click', () => saveOrCopyExport(`token-snapshot-${formatDateKey(new Date())}.json`, buildSanitizedJson(data), 'json'));
  document.getElementById('btn-exp-open-dir')?.addEventListener('click', () => app.callServerTool({ name: 'manage_cache', arguments: { action: 'open_reports' } }).catch(() => {}));

  // Settings & Diagnostics
  document.getElementById('btn-settings-close')?.addEventListener('click', () => closeBy('settings-backdrop', () => { state.settingsOpen = false; }));
  document.getElementById('settings-backdrop')?.addEventListener('click', (e) => { if (e.target?.id === 'settings-backdrop') closeBy('settings-backdrop', () => { state.settingsOpen = false; }); });
  document.getElementById('set-offline-lock')?.addEventListener('change', (e) => {
    state.offlineLock = Boolean(e.target.checked);
    persistExtPrefs({ offline_lock: state.offlineLock });
    showToast(state.offlineLock ? '已开启纯离线锁（阻断全部外网请求）' : '已解除纯离线锁');
  });
  document.getElementById('set-hud-dodge')?.addEventListener('change', (e) => {
    state.hudDodge = Boolean(e.target.checked);
    document.body.dataset.hudDodge = state.hudDodge ? '1' : '0';
    persistExtPrefs({ hud_dodge: state.hudDodge });
  });
  document.getElementById('set-privacy-all')?.addEventListener('change', (e) => applyPrivacyAll(e.target.checked));
  document.getElementById('set-ticker-fun')?.addEventListener('change', (e) => {
    state.tickerFun = Boolean(e.target.checked);
    persistExtPrefs({ ticker_fun: state.tickerFun });
  });
  document.getElementById('set-star-labels')?.addEventListener('change', (e) => {
    state.starLabels = Boolean(e.target.checked);
    persistExtPrefs({ star_labels: state.starLabels });
    _MOD_RENDERERS['sec-eng-convs'](data);
  });
  document.querySelectorAll('[data-set-theme]').forEach((b) => b.addEventListener('click', () => {
    const m = b.getAttribute('data-set-theme');
    if (m === 'dark' || m === 'light' || m === 'auto') persistThemeMode(m);
  }));
  document.querySelectorAll('[data-set-unit]').forEach((b) => b.addEventListener('click', () => {
    state.unitStyle = b.getAttribute('data-set-unit') === 'zh' ? 'zh' : 'intl';
    setUnitStyle(state.unitStyle);
    persistExtPrefs({ unit_style: state.unitStyle });
    render();
  }));
  document.querySelectorAll('[data-set-cur]').forEach((b) => b.addEventListener('click', () => {
    state.currency = b.getAttribute('data-set-cur') === 'CNY' ? 'CNY' : 'USD';
    persistExtPrefs({ currency: state.currency });
    render();
  }));
  document.querySelectorAll('[data-set-pal]').forEach((b) => b.addEventListener('click', () => {
    const pal = b.getAttribute('data-set-pal') || 'aurora';
    state.hmPalette = pal;
    writeLocalPalette(pal);
    setHeatmapPalette(pal);
    persistExtPrefs({ hm_palette: pal });
    render();
  }));
  document.querySelectorAll('[data-set-preset]').forEach((b) => b.addEventListener('click', () => {
    const p = b.getAttribute('data-set-preset') || 'full';
    applyStageHeightPreset(p === 'compact' ? 'compact' : 'standard');
    applyViewPreset(p);
  }));
  document.getElementById('btn-set-rebuild')?.addEventListener('click', async () => {
    showToast('正在清理并重建本地缓存…');
    try {
      await app.callServerTool({ name: 'manage_cache', arguments: { action: 'rebuild' } });
      await refresh(state.windowDays, { manual: true });
      state.diagInfo = null;
      showToast('缓存已重建完成');
    } catch (e) {
      showToast(`重建失败：${e?.message || e}`);
    }
  });
  document.getElementById('btn-set-reset-prefs')?.addEventListener('click', async () => {
    try {
      await app.callServerTool({ name: 'manage_cache', arguments: { action: 'reset_prefs' } });
      localStorage.clear();
      Object.assign(state, { prefsDirty: false, themeDirty: false, collapseDirty: false, pinnedDirty: false, offlineLock: false, hudDodge: true, privacyAll: false, tickerFun: false, starLabels: false, unitStyle: 'intl', currency: 'USD', hmPalette: 'aurora', viewPreset: 'full', collapsedSections: [] });
      syncExtPrefsToRuntime();
      applyStageHeightPreset('standard');
      await refresh(0);
      showToast('已重置全部 UI 偏好');
    } catch {}
  });

  // Shortcuts
  document.getElementById('btn-shortcuts-close')?.addEventListener('click', () => closeBy('shortcuts-backdrop', () => { state.shortcutsOpen = false; }));
  document.getElementById('shortcuts-backdrop')?.addEventListener('click', (e) => { if (e.target?.id === 'shortcuts-backdrop') closeBy('shortcuts-backdrop', () => { state.shortcutsOpen = false; }); });

  // Badge modal
  document.getElementById('btn-badge-close')?.addEventListener('click', () => closeBy('badge-backdrop', () => { state.selectedBadgeId = null; }));
  document.getElementById('badge-backdrop')?.addEventListener('click', (e) => { if (e.target?.id === 'badge-backdrop') closeBy('badge-backdrop', () => { state.selectedBadgeId = null; }); });
  document.querySelectorAll('[data-badge-step]').forEach((el) => el.addEventListener('click', () => stepBadgeModal(data, Number(el.getAttribute('data-badge-step') || 0))));
  document.querySelectorAll('[data-pin-badge]').forEach((el) => el.addEventListener('click', () => {
    const bid = el.getAttribute('data-pin-badge');
    if (!bid) return;
    const cur = [...(state.pinnedBadges || [])];
    const idx = cur.indexOf(bid);
    if (idx >= 0) { cur.splice(idx, 1); showToast('已取消置顶'); }
    else { if (cur.length >= 3) cur.shift(); cur.push(bid); showToast('已置顶到荣耀陈列台'); }
    persistPinnedBadges(cur);
    rerenderMedals(data);
    renderModals();
  }));
  document.querySelectorAll('[data-badge-conv]').forEach((el) => el.addEventListener('click', () => {
    const cid = el.getAttribute('data-badge-conv');
    if (!cid) return;
    state.selectedBadgeId = null;
    openConvDetail(data, cid, { revealed: Boolean(state.badgeRevealed) });
  }));
  document.querySelectorAll('[data-badge-date]').forEach((el) => el.addEventListener('click', () => {
    const dk = el.getAttribute('data-badge-date');
    if (!dk) return;
    state.selectedBadgeId = null;
    renderModals();
    selectDayPartial(data, dk);
    jumpToSection('sec-heatmap');
  }));

  document.querySelectorAll('#modal-root [data-eye-mod]').forEach((btn) => btn.addEventListener('click', (e) => {
    e.stopPropagation();
    const modId = btn.getAttribute('data-eye-mod');
    if (modId === 'modal-session') state.sessionRevealed = !state.sessionRevealed;
    else if (modId === 'modal-badge') state.badgeRevealed = !state.badgeRevealed;
    else if (modId === 'modal-cmdk') state.cmdkRevealed = !state.cmdkRevealed;
    renderModals();
  }));

  // Conv tag modal
  document.querySelectorAll('#modal-root [data-edit-conv-dom]').forEach((btn) => btn.addEventListener('click', (e) => {
    e.stopPropagation();
    state.editingConvId = btn.getAttribute('data-edit-conv-dom');
    renderModals();
  }));
  document.getElementById('btn-conv-tag-close')?.addEventListener('click', () => closeBy('conv-tag-backdrop', () => { state.editingConvId = null; }));
  document.getElementById('conv-tag-backdrop')?.addEventListener('click', (e) => { if (e.target?.id === 'conv-tag-backdrop') closeBy('conv-tag-backdrop', () => { state.editingConvId = null; }); });
  document.querySelectorAll('[data-set-conv-dom]').forEach((el) => el.addEventListener('click', () => applyConvDomainTag(data, state.editingConvId, el.getAttribute('data-set-conv-dom') || '')));
  document.getElementById('btn-conv-tag-save')?.addEventListener('click', () => applyConvDomainTag(data, state.editingConvId, document.getElementById('conv-tag-custom')?.value || ''));
  document.getElementById('btn-conv-tag-reset')?.addEventListener('click', () => applyConvDomainTag(data, state.editingConvId, ''));

  // Poster preview
  if (state.posterCanvas) {
    posterPreview = bindPosterPreview(state, data, app, generatePosterCanvas, () =>
      closeModalWithMotion('poster-backdrop', () => {
        state.posterCanvas = null;
        renderModals();
        document.getElementById('btn-open-export')?.focus({ preventScroll: true });
      })
    );
  }

  // Flipbook Stories
  document.getElementById('btn-story-close')?.addEventListener('click', () => closeBy('story-backdrop', () => { state.storiesOpen = false; }));
  document.getElementById('story-backdrop')?.addEventListener('click', (e) => { if (e.target?.id === 'story-backdrop') closeBy('story-backdrop', () => { state.storiesOpen = false; }); });
  document.querySelectorAll('[data-flip-annual]').forEach((el) => el.addEventListener('click', () => { state.flipAnnual = el.getAttribute('data-flip-annual') === '1'; renderModals(); }));
  document.getElementById('btn-flip-open')?.addEventListener('click', () => launchFlipbook(false));
  document.getElementById('btn-flip-share')?.addEventListener('click', () => launchFlipbook(true));
  document.getElementById('btn-story-to-poster')?.addEventListener('click', () => openPoster(data));

  // Session modal (#49, #92)
  document.getElementById('btn-session-close')?.addEventListener('click', () => closeBy('session-backdrop', () => { state.selectedConvId = null; }));
  document.getElementById('session-backdrop')?.addEventListener('click', (e) => { if (e.target?.id === 'session-backdrop') closeBy('session-backdrop', () => { state.selectedConvId = null; }); });
  document.querySelectorAll('[data-star-conv]').forEach((btn) => btn.addEventListener('click', () => {
    const cid = btn.getAttribute('data-star-conv');
    if (!cid) return;
    const next = { ...(state.starredConvs || {}) };
    if (next[cid]) { delete next[cid]; showToast('已取消星标'); }
    else { next[cid] = true; showToast('已设为星标战役（星海金色轨道环）'); }
    state.starredConvs = next;
    persistExtPrefs({ starred_convs: next });
    renderModals();
    _MOD_RENDERERS['sec-eng-convs'](data);
  }));
  document.querySelectorAll('[data-copy-session-md]').forEach((btn) => btn.addEventListener('click', async () => {
    const cid = btn.getAttribute('data-copy-session-md');
    const c = data.convDetails?.[cid];
    if (!c) return;
    const txt = `### ${state.sessionRevealed ? c.title : '保密历史战局'}\n- 日期：${c.firstDate || ''} → ${c.lastDate || ''}\n- 净耗：${fmtNum(c.fresh)}（输出 ${fmtNum(c.output)}）\n- 轮次：${c.calls || 0} 轮 · 峰值窗 ${fmtNum(c.maxCtx || 0)}\n- 工具：${c.toolsTotal || 0} 次 · 等效 $${c.estUsd || 0}`;
    try { await navigator.clipboard.writeText(txt); flashButtonStatus(btn, { iconHtml: uiIcon('check', 12) }); showToast('已复制单场复盘 Markdown'); } catch {}
  }));
  document.querySelectorAll('[data-session-step]').forEach((btn) => btn.addEventListener('click', () => {
    const delta = Number(btn.getAttribute('data-session-step') || 0);
    const pool = getFilteredCmdkConvs(data, '');
    const idx = pool.findIndex((x) => x.id === state.selectedConvId);
    if (idx >= 0 && pool.length > 1) {
      const next = pool[(idx + delta + pool.length) % pool.length];
      openConvDetail(data, next.id, { revealed: Boolean(state.sessionRevealed) });
    }
  }));
  document.querySelectorAll('[data-modal-clens]').forEach((btn) => btn.addEventListener('click', () => {
    state.modalCurveLens = btn.getAttribute('data-modal-clens') || 'cum';
    renderModals();
  }));
  bindCurveInteractions(document.getElementById('session-backdrop'), {
    onZoomChange: (nextRange) => { state.modalCurveZoom = nextRange; renderModals(); },
  });

  // Update modal
  document.getElementById('btn-upd-close')?.addEventListener('click', () => closeBy('update-backdrop', () => { state.updateModalOpen = false; }));
  document.getElementById('update-backdrop')?.addEventListener('click', (e) => { if (e.target?.id === 'update-backdrop') closeBy('update-backdrop', () => { state.updateModalOpen = false; }); });
  document.getElementById('btn-upd-recheck')?.addEventListener('click', () => checkPluginUpdate(true, false));
  document.getElementById('btn-upd-apply')?.addEventListener('click', () => applyPluginUpdateNow());
  document.getElementById('btn-upd-copy')?.addEventListener('click', async (e) => {
    const btn = e.currentTarget;
    const cmd = resolveInstallCommand(state.updateInfo, DEFAULT_REPO_URL);
    try { await navigator.clipboard.writeText(cmd); flashButtonStatus(btn, { iconHtml: uiIcon('check', 12) }); showToast('已复制更新命令到剪贴板'); }
    catch { state.updateErr = `请手动复制命令：${cmd}`; renderModals(); }
  });
  const openExternalUrl = async (url, copyToast = '已复制链接') => {
    if (!url) return;
    try { if (typeof app.openLink === 'function' && app.getHostCapabilities?.()?.openLinks) { await app.openLink({ url }); return; } } catch {}
    try { await navigator.clipboard.writeText(url); showToast(copyToast); } catch { showToast(url); }
  };
  document.getElementById('btn-upd-repo')?.addEventListener('click', () => openExternalUrl(state.updateInfo?.release_url || state.updateInfo?.repo_url || DEFAULT_REPO_URL, '已复制 GitHub 仓库链接'));
  document.querySelectorAll('[data-upd-link]').forEach((el) => el.addEventListener('click', (e) => { e.preventDefault(); openExternalUrl(el.getAttribute('data-upd-link'), '已复制更新日志链接'); }));

  // CmdK palette
  document.getElementById('btn-cmdk-close')?.addEventListener('click', () => closeBy('cmdk-backdrop', () => { state.cmdkOpen = false; }));
  document.getElementById('cmdk-backdrop')?.addEventListener('click', (e) => { if (e.target?.id === 'cmdk-backdrop') closeBy('cmdk-backdrop', () => { state.cmdkOpen = false; }); });
  const bindCmdkResultClicks = () => {
    document.querySelectorAll('[data-cmdk-conv]').forEach((el) => el.addEventListener('click', () => {
      const cid = el.getAttribute('data-cmdk-conv');
      if (cid) { state.cmdkOpen = false; openConvDetail(data, cid, { revealed: Boolean(state.cmdkRevealed) }); }
    }));
    document.querySelectorAll('[data-cmdk-sec]').forEach((el) => el.addEventListener('click', () => {
      const secId = el.getAttribute('data-cmdk-sec');
      state.cmdkOpen = false;
      renderModals();
      if (secId) jumpToSection(secId);
    }));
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
      resBox.innerHTML = renderCmdkResultRows(items, 0, state.cmdkQuery, { fmtNum, escapeHtml, revealed: Boolean(state.cmdkRevealed) });
      bindCmdkResultClicks();
    }
  });
}

async function launchFlipbook(sharePublic) {
  const data = state.data;
  if (!data || state.flipBusy) return;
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
    if (res?.isError || !res?.structuredContent?.filePath) state.flipError = res?.content?.[0]?.text || '生成翻页 HTML 失败';
    else { state.flipResult = res.structuredContent; showToast(sharePublic ? '已生成物理脱敏分享版 HTML' : '已生成 3D 互动翻页战报'); }
  } catch (e) {
    if (state.data === data) state.flipError = String(e?.message || e);
  } finally {
    if (state.data === data) { state.flipBusy = false; renderModals(); }
  }
}

async function refresh(winDays = state.windowDays, { manual = false } = {}) {
  if (state.busy) return;
  const initial = state.data;
  const targetWin = Number(winDays || 0);
  const winChanged = targetWin !== Number(state.windowDays || 0);
  state.windowDays = targetWin;
  if (winChanged) {
    state.selectedDate = null;
    state.compareRange = null;
    state.selectedHour = null;
    state.rangeMode = 'auto';
  }
  state.busy = true;
  const refBtn = document.getElementById('btn-refresh');
  if (refBtn) { refBtn.disabled = true; refBtn.classList.add('is-busy'); }
  else if (!state.data) render();
  let ok = false;
  try {
    const t0 = performance.now();
    const res = await app.callServerTool({ name: 'get_heatmap_data', arguments: { window_days: targetWin } });
    state.lastRpcMs = Math.round(performance.now() - t0);
    if (state.data !== initial) return;
    if (res?.structuredContent?.days) {
      resetSnapshotState(res.structuredContent, false);
      state.data = res.structuredContent;
      detectUpgradedMedals(state.data);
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
      if (nextBtn) flashButtonStatus(nextBtn, { iconHtml: uiIcon('check', 13), duration: 1200 });
    }
  }
}

function resetSnapshotState(next, external) {
  if (!state.data) return;
  hideSmartTooltip(true);
  Object.assign(state, {
    liveSelectedId: next.liveSessions?.selectedId || '',
    selectedConvId: null,
    loadingConvId: null,
    editingConvId: null,
    selectedBadgeId: null,
    posterCanvas: null,
    storiesOpen: false,
    exportOpen: false,
    flipBusy: false,
    flipError: '',
    flipResult: null,
    cmdkOpen: false,
    cmdkQuery: '',
    cmdkIdx: 0,
    modalCurveZoom: [0, 1],
  });
  if (external) {
    clearTimeout(prefsSaveTimer);
    Object.assign(state, { selectedDate: null, compareRange: null, selectedHour: null, intradayHour: null, intradayPhase: null, rangeMode: 'auto', wtProgress: 1, langRibbonExpanded: false });
    if (next.prefs?.saved) Object.assign(state, { prefsDirty: false, themeDirty: false, collapseDirty: false, pinnedDirty: false });
  }
}

app.ontoolinput = () => render();
app.ontoolresult = (r) => {
  if (r?.structuredContent?.days) {
    resetSnapshotState(r.structuredContent, true);
    state.data = r.structuredContent;
    detectUpgradedMedals(state.data);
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
  if (tickerTimer || prefersReducedMotion()) return;
  tickerTimer = setInterval(() => {
    const kpiBar = document.getElementById('kpi-bar');
    if (
      !state.data || !kpiBar || state.posterCanvas || state.selectedBadgeId ||
      state.storiesOpen || state.exportOpen || state.settingsOpen || document.hidden ||
      kpiBar.classList.contains('is-collapsed') || prefersReducedMotion()
    ) return;
    const kr = kpiBar.getBoundingClientRect();
    if (kr.bottom < 0 || kr.top > window.innerHeight) return;
    state.kpiStep += 1;
    const defs = buildKpiDefs(state.data, { funMode: Boolean(state.tickerFun) });
    document.querySelectorAll('.kpi-cell[data-kpi-idx]').forEach((cell) => {
      const idx = Number(cell.getAttribute('data-kpi-idx'));
      const item = defs[idx];
      if (!item || item.slideCount <= 1) return;
      const slideIdx = getKpiSlideIdx(idx, item.slideCount, state.kpiStep);
      setTimeout(() => { if (cell.isConnected) transitionKpiCell(cell, item.slideAt(slideIdx)); }, idx * 90);
    });
  }, 3600);
}

async function checkPluginUpdate(force = false, silent = false) {
  if (state.updateChecking) return;
  if (state.offlineLock && !silent) {
    state.updateErr = '已开启纯离线锁，可在「设置」中关闭后再检查更新';
    renderModals();
    return;
  }
  state.updateChecking = true;
  if (!silent) { state.updateErr = ''; renderModals(); }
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
    if (state.updateModalOpen) renderModals();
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
    if (res?.isError || !sc?.ok) state.updateErr = sc?.error || res?.content?.[0]?.text || '更新失败，请使用下方命令手动升级';
    else {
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
    if (handleModalTabTrap(e)) return;

    const tag = document.activeElement?.tagName;
    const isTyping = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || document.activeElement?.isContentEditable;
    const modalOpen = Boolean(
      state.selectedConvId || state.cmdkOpen || state.selectedBadgeId || state.posterCanvas ||
      state.storiesOpen || state.updateModalOpen || state.exportOpen || state.settingsOpen ||
      state.shortcutsOpen || state.editingConvId !== null
    );

    if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'd') {
      e.preventDefault();
      state.perfOpen = !state.perfOpen;
      render();
      return;
    }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      if (!state.data) return;
      if (state.cmdkOpen) closeModalWithMotion('cmdk-backdrop', () => { state.cmdkOpen = false; renderModals(); });
      else {
        state.cmdkOpen = true;
        state.cmdkQuery = '';
        state.cmdkIdx = 0;
        state.cmdkRevealed = !state.privacyAll;
        renderModals();
        setTimeout(() => document.getElementById('cmdk-input')?.focus(), 20);
      }
      return;
    }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'c' && state.posterCanvas) {
      if (!(window.getSelection?.()?.toString?.() || '')) {
        e.preventDefault();
        posterPreview?.copy();
        return;
      }
    }
    if (e.key === 'Escape' && modalOpen) {
      if (state.editingConvId !== null) {
        closeModalWithMotion('conv-tag-backdrop', () => { state.editingConvId = null; renderModals(); });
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
        state.exportOpen = false;
        state.settingsOpen = false;
        state.shortcutsOpen = false;
        renderModals();
      });
      return;
    }

    if (state.cmdkOpen && (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'Enter')) {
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
      return;
    }

    if (state.selectedBadgeId && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) {
      e.preventDefault();
      stepBadgeModal(state.data, e.key === 'ArrowRight' ? 1 : -1);
      return;
    }

    if ((e.key === 'ArrowRight' || e.key === 'ArrowLeft') && !modalOpen) {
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

    // Single-key shortcuts when not typing in an input or inside a modal (#45)
    if (!isTyping && !modalOpen && !e.ctrlKey && !e.metaKey && !e.altKey && state.data) {
      const k = e.key.toLowerCase();
      if (k === 'r') { e.preventDefault(); refresh(state.windowDays, { manual: true }); }
      else if (k === 't') {
        e.preventDefault();
        const order = ['dark', 'auto', 'light'];
        persistThemeMode(order[(order.indexOf(state.themeMode) + 1) % 3]);
      } else if (k === 'p') { e.preventDefault(); applyPrivacyAll(!state.privacyAll); }
      else if (e.key === '?') { e.preventDefault(); state.shortcutsOpen = !state.shortcutsOpen; renderModals(); }
      else if (e.key === '[') { e.preventDefault(); stepSelectedDay(state.data, -1); }
      else if (e.key === ']') { e.preventDefault(); stepSelectedDay(state.data, 1); }
      else if (/^[1-9]$/.test(k)) {
        const items = getVisibleNavItems(state.data);
        const pick = items[Number(k) - 1];
        if (pick) { e.preventDefault(); jumpToSection(pick[0]); }
      }
    }
  });

  // Midnight day-rollover check (#26)
  setInterval(() => {
    if (document.hidden || !state.data || state.demoMode) return;
    const nowDk = formatDateKey(new Date());
    if (nowDk !== state.lastBootDate) {
      state.lastBootDate = nowDk;
      refresh(state.windowDays);
    }
  }, 60_000);

  syncExtPrefsToRuntime();
  syncThemeToDom(false);
  initSmartTooltips();
  render();
  await app.connect();
  const hostCaps = app.getHostCapabilities?.() || {};
  setSceneHostSurface(hostCaps.message || hostCaps.updateModelContext ? 'pane' : 'global');
  applyTheme(app.getHostContext());
  if (!state.data) await refresh();
  setTimeout(() => {
    if (!state.offlineLock) checkPluginUpdate(false, true).catch(() => {});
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
        const sumPill = document.getElementById('nav-scroll-summary');
        const kpiEl = document.getElementById('kpi-bar');
        if (sumPill && kpiEl) {
          sumPill.hidden = kpiEl.getBoundingClientRect().bottom > 56;
        }
        if (_navLockId && performance.now() < _navLockUntil) {
          const lockedEl = document.getElementById(_navLockId);
          const navH = (document.querySelector('.cockpit-nav')?.getBoundingClientRect().height || 48) + 28;
          if (lockedEl) {
            const top = lockedEl.getBoundingClientRect().top;
            const atBottom = window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 4;
            if (Math.abs(top - navH) <= 24 || atBottom) clearNavScrollLock();
          }
          return;
        }
        clearNavScrollLock();
        const ids = getVisibleNavItems(state.data).map(([id]) => id);
        const atPageBottom = window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 6;
        let activeId = ids[0];
        if (atPageBottom && window.scrollY > 40) activeId = ids[ids.length - 1];
        else {
          for (const id of ids) {
            const el = document.getElementById(id);
            if (el && el.getBoundingClientRect().top <= 140) activeId = id;
          }
        }
        if (state.activeSection !== activeId) setActiveNavPill(activeId, { scrollPill: true });
      });
    },
    { passive: true }
  );
}

boot().catch((err) => {
  state.errorMsg = String(err?.message || err);
  render();
});
