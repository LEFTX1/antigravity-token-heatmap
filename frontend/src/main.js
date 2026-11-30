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

const app = new App({ name: 'Token Heatmap', version: '3.4.1' }, {});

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

      ${renderKpiSection(data, { state, effectiveTheme: effTheme })}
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
  wrap.innerHTML = renderEngineeringInner(data, { state });
  bindEngineeringEvents(wrap, data);
  upgradeNativeTooltips(wrap);
  hideSmartTooltip(true);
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
      const slideIdx = getKpiSlideIdx(idx, item.slides.length, state.kpiStep);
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
