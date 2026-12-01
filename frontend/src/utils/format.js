const PREF_LS_KEY = 'agy_token_heatmap_granularity_v1';
const PREF_THEME_LS_KEY = 'agy_token_heatmap_theme_v1';
const PREF_PINNED_BADGES_KEY = 'agy_token_heatmap_pinned_badges_v1';
const PREF_COLLAPSED_KEY = 'agy_token_heatmap_collapsed_v1';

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

export function getShowcaseMedals(badges, pinnedIds = [], count = 3) {
  const list = Array.isArray(badges) ? badges : [];
  if (!list.length) return [];
  const byId = new Map(list.map((b) => [b.id, b]));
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

export function fmtNum(n) {
  const v = Number(n || 0);
  if (v >= 1_000_000_000) return `${(v / 1_000_000_000).toFixed(2)}B`;
  if (v >= 1_000_000) return `${(v / 1_000_000).toFixed(2)}M`;
  if (v >= 1_000) return `${(v / 1_000).toFixed(1)}k`;
  return String(v);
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
