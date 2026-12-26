// Centralized cockpit state, preferences persistence, and canonical navigation schema (#22, #23, #99)
import {
  readLocalGranularity,
  readLocalTheme,
  readPinnedBadges,
  readLocalCollapsedSections,
} from '../utils/format.js';
import { normalizeHeatmapMetric } from '../components/heatmap_grid.js';

const HM_METRIC_LS_KEY = 'ag-token-heatmap:hm-metric';
const HM_INTRADAY_LS_KEY = 'ag-token-heatmap:hm-intraday';
const HM_PALETTE_LS_KEY = 'ag-token-heatmap:hm-palette';

export function readLocalIntradayOpen() {
  try { return localStorage.getItem(HM_INTRADAY_LS_KEY) === '1'; } catch { return false; }
}
export function writeLocalIntradayOpen(v) {
  try { localStorage.setItem(HM_INTRADAY_LS_KEY, v ? '1' : '0'); } catch {}
}
export function readLocalHeatmapMetric() {
  try { return normalizeHeatmapMetric(localStorage.getItem(HM_METRIC_LS_KEY)); } catch { return 'fresh'; }
}
export function writeLocalHeatmapMetric(m) {
  try { localStorage.setItem(HM_METRIC_LS_KEY, m); } catch {}
}
export function readLocalPalette() {
  try {
    const v = localStorage.getItem(HM_PALETTE_LS_KEY);
    return ['aurora', 'ocean', 'amber', 'viridis'].includes(v) ? v : 'aurora';
  } catch { return 'aurora'; }
}
export function writeLocalPalette(v) {
  try { localStorage.setItem(HM_PALETTE_LS_KEY, v); } catch {}
}

/** Single source of truth for cockpit nav pills, scroll spy, Ctrl+K jumps, and 1–9 hotkeys (#22, #23, #45) */
export function getVisibleNavItems(data) {
  const items = [
    ['kpi-bar', '总览'],
    ['sec-heatmap', '热力图'],
    ['sec-world-tree', '世界树'],
    ['sec-insights', '等效金库'],
  ];
  if (data?.languages?.length || data?.actionBreakdown?.length || data?.workDomains?.length) {
    items.push(['sec-lang-dna', '语言动物园']);
  }
  items.push(['sec-engineering', '对话星海']);
  if (data?.achievements?.length) {
    items.push(['sec-medals', '成就殿堂']);
  }
  return items;
}

export function createInitialState() {
  return {
    data: null,
    selectedDate: null,
    compareRange: null, // [startDate, endDate] for Shift+click range summary (#48)
    rangeMode: 'auto',
    heatmapMetric: readLocalHeatmapMetric(),
    hmPalette: readLocalPalette(),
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
    exportOpen: false,
    settingsOpen: false,
    shortcutsOpen: false,
    perfOpen: false,
    langRibbonExpanded: false,
    selectedZooLang: '',
    arsenalDockCollapsed: true,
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
    lastMedalLevels: {},
    newlyUpgradedBadges: [],
    collapsedSections: readLocalCollapsedSections(),
    collapseDirty: false,
    selectedBadgeId: null,
    selectedHour: null,
    intradayOpen: readLocalIntradayOpen(),
    intradayScope: 'day',
    intradayCompareWdWe: false, // workday vs weekend overlay (#53)
    intradayHour: null,
    intradayPhase: null,
    maskedModules: new Set(),
    privacyAll: false,
    hudDodge: true,
    viewPreset: 'full',
    currency: 'USD',
    cnyRate: 7.25,
    unitStyle: 'intl',
    tickerFun: false,
    starLabels: false,
    offlineLock: false,
    vaultSplitMode: false,
    pileFilter: 'all', // all | heavy | subagents | starred
    starredConvs: {},
    trendsMode: 'day12',
    insightTab: 'projects', // projects | autonomy | context | phrases | files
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
    posterCustomTitle: '',
    posterCustomAuthor: '',
    posterWindowLabel: '',
    activeRadarKey: '',
    radarHoverRing: '',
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
    liveCurveExpanded: false,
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
    diagInfo: null,
    demoMode: false,
    lastBootDate: '',
    lastRpcMs: 0,
  };
}
