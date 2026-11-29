const PREF_LS_KEY = 'agy_token_heatmap_granularity_v1';
const PREF_THEME_LS_KEY = 'agy_token_heatmap_theme_v1';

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
