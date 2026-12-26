const PREF_LS_KEY = 'agy_token_heatmap_granularity_v1';
const PREF_THEME_LS_KEY = 'agy_token_heatmap_theme_v1';
const PREF_PINNED_BADGES_KEY = 'agy_token_heatmap_pinned_badges_v1';
const PREF_COLLAPSED_KEY = 'agy_token_heatmap_collapsed_v1';

/** 判断模块当前是否已解除隐私脱敏（默认解除脱敏返回 true，点击隐私眼睛可临时遮挡）。 */
export function isModuleRevealed(state, modId) {
  return !Boolean(state?.maskedModules?.has?.(modId));
}

export function readLocalCollapsedSections() {
  try {
    const raw = window.localStorage?.getItem(PREF_COLLAPSED_KEY);
    if (raw) {
      const arr = JSON.parse(raw);
      if (Array.isArray(arr)) return arr.filter((x) => typeof x === 'string' && x).slice(0, 32);
    }
  } catch {}
  return [];
}

export function writeLocalCollapsedSections(ids) {
  try {
    const clean = Array.isArray(ids) ? ids.filter((x) => typeof x === 'string' && x).slice(0, 32) : [];
    window.localStorage?.setItem(PREF_COLLAPSED_KEY, JSON.stringify(clean));
  } catch {}
}

export function readPinnedBadges() {
  try {
    const raw = window.localStorage?.getItem(PREF_PINNED_BADGES_KEY);
    if (raw) {
      const arr = JSON.parse(raw);
      if (Array.isArray(arr)) return arr.filter((x) => typeof x === 'string' && x).slice(0, 3);
    }
  } catch {}
  return [];
}

export function writePinnedBadges(ids) {
  try {
    const clean = Array.isArray(ids) ? ids.filter((x) => typeof x === 'string' && x).slice(0, 3) : [];
    window.localStorage?.setItem(PREF_PINNED_BADGES_KEY, JSON.stringify(clean));
  } catch {}
}

const HALL_RANKS = [
  [0, '初出茅庐 · 启航学徒', '#94a3b8'],
  [12, '星火初燃 · 编码骑士', '#60a5fa'],
  [25, '全栈领航 · 工程统帅', '#34d399'],
  [42, '星穹铸造 · 苍穹架构师', '#f59e0b'],
  [58, '传说破壁 · 算力宗师', '#22d3ee'],
  [74, '神话降临 · 矩阵主宰', '#c084fc'],
  [90, '永恒殿堂 · 奇点之主', '#f472b6'],
];

export function resolveHallRank(totalStars, maxStars) {
  const safeMax = Math.max(1, Number(maxStars || 1));
  const pct = Math.min(100, Math.round((Number(totalStars || 0) / safeMax) * 1000) / 10);
  let idx = 0;
  for (let i = 0; i < HALL_RANKS.length; i++) {
    if (pct >= HALL_RANKS[i][0]) idx = i;
  }
  const cur = HALL_RANKS[idx];
  const nxt = HALL_RANKS[idx + 1] || null;
  const needStars = nxt ? Math.max(1, Math.ceil((nxt[0] / 100) * safeMax) - Number(totalStars || 0)) : 0;
  return { title: cur[1], color: cur[2], pct, nextTitle: nxt ? nxt[1] : '', needStars };
}

export function getShowcaseMedals(badges, pinnedIds = [], count = 3, excludeIds = null) {
  const list = Array.isArray(badges) ? badges : [];
  if (!list.length) return [];
  const byId = new Map(list.map((b) => [b.id, b]));
  const excluded = excludeIds ? new Set(excludeIds) : null;
  const picked = [];
  const used = new Set();
  for (const id of pinnedIds || []) {
    const m = byId.get(id);
    if (m && !used.has(m.id)) {
      picked.push(m);
      used.add(m.id);
      if (picked.length >= count) return picked;
    }
  }
  const sorted = [...list].sort(
    (a, b) => Number(b.level || 0) - Number(a.level || 0) || Number(b.pct || 0) - Number(a.pct || 0)
  );
  for (const m of sorted) {
    if (!used.has(m.id) && (!excluded || !excluded.has(m.id))) {
      picked.push(m);
      used.add(m.id);
      if (picked.length >= count) return picked;
    }
  }
  for (const m of sorted) {
    if (!used.has(m.id)) {
      picked.push(m);
      used.add(m.id);
      if (picked.length >= count) break;
    }
  }
  return picked;
}

export function readLocalGranularity() {
  try {
    const raw = window.localStorage?.getItem(PREF_LS_KEY);
    if (raw !== null && raw !== '') {
      const n = Number(raw);
      if (Number.isFinite(n)) return Math.max(0, Math.min(100, Math.round(n)));
    }
  } catch {}
  return null;
}

export function writeLocalGranularity(val) {
  try {
    window.localStorage?.setItem(
      PREF_LS_KEY,
      String(Math.max(0, Math.min(100, Math.round(val))))
    );
  } catch {}
}

export function readLocalTheme() {
  try {
    const raw = window.localStorage?.getItem(PREF_THEME_LS_KEY);
    if (raw === 'dark' || raw === 'light' || raw === 'auto') return raw;
  } catch {}
  return null;
}

export function writeLocalTheme(mode) {
  try {
    window.localStorage?.setItem(PREF_THEME_LS_KEY, mode);
  } catch {}
}

export function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

let _unitStyle = 'intl';
export function setUnitStyle(style) {
  _unitStyle = style === 'zh' ? 'zh' : 'intl';
}
export function getUnitStyle() {
  return _unitStyle;
}

export function fmtNum(n, styleOverride) {
  const v = Number(n || 0);
  const st = styleOverride || _unitStyle;
  if (st === 'zh') {
    if (Math.abs(v) >= 100_000_000) return `${(v / 100_000_000).toFixed(2)}亿`;
    if (Math.abs(v) >= 10_000) return `${(v / 10_000).toFixed(v >= 1_000_000 ? 1 : 2)}万`;
    return Math.round(v).toLocaleString();
  }
  if (v >= 1_000_000_000) return `${(v / 1_000_000_000).toFixed(2)}B`;
  if (v >= 1_000_000) return `${(v / 1_000_000).toFixed(2)}M`;
  if (v >= 1_000) return `${(v / 1_000).toFixed(1)}k`;
  return String(v);
}

export function fmtMoney(usdVal, currency = 'USD', rate = 7.25) {
  const v = Math.max(0, Number(usdVal || 0));
  if (currency === 'CNY') {
    const cny = v * (Number(rate) || 7.25);
    return `¥${cny >= 1000 ? fmtNum(Math.round(cny)) : cny.toFixed(cny >= 10 ? 0 : 2)}`;
  }
  return `$${v >= 1000 ? fmtNum(Math.round(v)) : v.toFixed(v >= 10 ? 0 : 2)}`;
}

export function parseLocalDate(yyyyMmDd) {
  const [y, m, d] = yyyyMmDd.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function formatDateKey(dt) {
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const d = String(dt.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}
