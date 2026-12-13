// 63 Bespoke Multi-Tone Enameled Collector Medals across 7 Silhouettes & 10 Jewel Tiers

const MEDAL_PALETTES = [
  // 0 未解锁 (Draft Gunmetal Blueprint)
  { rim: ['#475569', '#334155', '#1e293b'], well: ['#1e293b', '#0b101b'], ink: ['#64748b', '#475569'], hi: ['#94a3b8', '#475569'], glow: '#475569' },
  // 1 青铁 (Gunmetal + Deep Cobalt Enamel)
  { rim: ['#94a3b8', '#475569', '#1e293b'], well: ['#1e3a5f', '#0b1526'], ink: ['#cbd5e1', '#93c5fd'], hi: ['#60a5fa', '#2563eb'], glow: '#60a5fa' },
  // 2 精钢 (Titanium + Jade-Teal Enamel)
  { rim: ['#e2e8f0', '#94a3b8', '#334155'], well: ['#134e4a', '#061a1c'], ink: ['#f1f5f9', '#99f6e4'], hi: ['#2dd4bf', '#0d9488'], glow: '#2dd4bf' },
  // 3 青铜 (Burnished Bronze + Mahogany Enamel)
  { rim: ['#fdba74', '#c26d38', '#6b2f0e'], well: ['#5c280b', '#1c0a03'], ink: ['#ffedd5', '#fb923c'], hi: ['#fde047', '#ea580c'], glow: '#fb923c' },
  // 4 白银 (Mirror Silver + Royal Sapphire Enamel)
  { rim: ['#ffffff', '#cbd5e1', '#64748b'], well: ['#1d4ed8', '#0f172a'], ink: ['#ffffff', '#bae6fd'], hi: ['#38bdf8', '#818cf8'], glow: '#38bdf8' },
  // 5 黄金 (24K Gold + Crimson-Amber Enamel)
  { rim: ['#fef9c3', '#f59e0b', '#92400e'], well: ['#5c1d0c', '#1c0703'], ink: ['#fef08a', '#fbbf24'], hi: ['#fb7185', '#f59e0b'], glow: '#f59e0b' },
  // 6 铂金 (Glacial Platinum + Electric Cyan Enamel)
  { rim: ['#ecfeff', '#22d3ee', '#0e7490'], well: ['#0c4a6e', '#041422'], ink: ['#ecfeff', '#67e8f9'], hi: ['#a5f3fc', '#38bdf8'], glow: '#22d3ee' },
  // 7 翡翠 (Imperial Jade + Gold-Inlaid Emerald)
  { rim: ['#d1fae5', '#10b981', '#065f46'], well: ['#065f46', '#022018'], ink: ['#a7f3d0', '#34d399'], hi: ['#fde047', '#f59e0b'], glow: '#10b981' },
  // 8 紫晶 (Royal Amethyst + Rose-Gold Orchid)
  { rim: ['#fae8ff', '#a855f7', '#581c87'], well: ['#4c1d95', '#160529'], ink: ['#f5d0fe', '#c084fc'], hi: ['#f9a8d4', '#f472b6'], glow: '#a855f7' },
  // 9 星钻 (Star-Diamond Prism + Astral Indigo)
  { rim: ['#ffffff', '#38bdf8', '#a855f7', '#e0f2fe'], well: ['#1e1b4b', '#05081a'], ink: ['#ffffff', '#7dd3fc'], hi: ['#f472b6', '#fde047'], glow: '#38bdf8' },
  // 10 传奇 (Mythic Aurora Corona + Cosmic Nebula)
  { rim: ['#fef08a', '#fb7185', '#c084fc', '#38bdf8', '#4ade80'], well: ['#3b0764', '#0f172a', '#064e3b'], ink: ['#fef9c3', '#f9a8d4', '#67e8f9'], hi: ['#fde047', '#4ade80'], glow: '#f472b6' },
];

const CAT_RIBBONS = {
  output: ['#34d399', '#059669', '#064e3b'],
  throughput: ['#38bdf8', '#0284c7', '#0c4a6e'],
  rhythm: ['#fbbf24', '#ea580c', '#7c2d12'],
  tools: ['#818cf8', '#4f46e5', '#312e81'],
  agents: ['#e879f9', '#9333ea', '#4c1d95'],
  milestones: ['#fb7185', '#e11d48', '#881337'],
  craft: ['#f472b6', '#22d3ee', '#7c3aed'],
};

const stops = (cols) => {
  const n = Math.max(1, cols.length - 1);
  return cols.map((c, i) => `<stop offset="${Math.round((i / n) * 100)}%" stop-color="${c}"/>`).join('');
};

export function renderMedalDefsSprite() {
  const tierDefs = MEDAL_PALETTES.map(
    (p, lv) =>
      `<linearGradient id="mr-${lv}" gradientUnits="userSpaceOnUse" x1="14" y1="16" x2="98" y2="104">${stops(p.rim)}</linearGradient>` +
      `<linearGradient id="mrb-${lv}" gradientUnits="userSpaceOnUse" x1="96" y1="20" x2="16" y2="98">${stops([...p.rim].reverse())}</linearGradient>` +
      `<radialGradient id="mw-${lv}" gradientUnits="userSpaceOnUse" cx="52" cy="46" r="38">${stops(p.well)}</radialGradient>` +
      `<linearGradient id="me-${lv}" gradientUnits="userSpaceOnUse" x1="34" y1="36" x2="78" y2="82">${stops(p.ink)}</linearGradient>` +
      `<linearGradient id="mh-${lv}" gradientUnits="userSpaceOnUse" x1="34" y1="82" x2="78" y2="36">${stops(p.hi)}</linearGradient>`
  ).join('');
  const ribDefs = Object.entries(CAT_RIBBONS)
    .map(([k, cols]) => `<linearGradient id="rb-${k}" gradientUnits="userSpaceOnUse" x1="35" y1="3" x2="77" y2="23">${stops(cols)}</linearGradient>`)
    .join('');

  return `<svg width="0" height="0" style="position:absolute;width:0;height:0;overflow:hidden" aria-hidden="true"><defs>${tierDefs}${ribDefs}<linearGradient id="m-gloss" gradientUnits="userSpaceOnUse" x1="20" y1="18" x2="82" y2="90"><stop offset="0%" stop-color="rgba(255,255,255,0.48)"/><stop offset="38%" stop-color="rgba(255,255,255,0.12)"/><stop offset="56%" stop-color="rgba(255,255,255,0)"/><stop offset="100%" stop-color="rgba(255,255,255,0.06)"/></linearGradient><linearGradient id="m-bevel" gradientUnits="userSpaceOnUse" x1="56" y1="18" x2="56" y2="102"><stop offset="0%" stop-color="rgba(255,255,255,0.58)"/><stop offset="48%" stop-color="rgba(255,255,255,0.04)"/><stop offset="100%" stop-color="rgba(0,0,0,0.55)"/></linearGradient><radialGradient id="m-well-vignette" gradientUnits="userSpaceOnUse" cx="56" cy="60" r="31"><stop offset="58%" stop-color="rgba(0,0,0,0)"/><stop offset="100%" stop-color="rgba(0,0,0,0.46)"/></radialGradient></defs></svg>`;
}

// Compact SVG primitive builders (centered in 112x120 medal canvas, center=(56,60))
const P = (d, s = '', sw = 2, f = 'none', fo = '') =>
  `<path d="${d}" fill="${f}"${fo ? ` fill-opacity="${fo}"` : ''}${s ? ` stroke="${s}" stroke-width="${sw}"` : ''}/>`;
const L = (x1, y1, x2, y2, s, sw = 1.9) => `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${s}" stroke-width="${sw}"/>`;
const C = (cx, cy, r, f = 'none', s = '', sw = 1.8, fo = '') =>
  `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${f}"${fo ? ` fill-opacity="${fo}"` : ''}${s ? ` stroke="${s}" stroke-width="${sw}"` : ''}/>`;
const R = (x, y, w, h, rx, f = 'none', s = '', sw = 1.8, fo = '') =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}" fill="${f}"${fo ? ` fill-opacity="${fo}"` : ''}${s ? ` stroke="${s}" stroke-width="${sw}"` : ''}/>`;
const G = (pts, f = 'none', s = '', sw = 1.9, fo = '') =>
  `<polygon points="${pts}" fill="${f}"${fo ? ` fill-opacity="${fo}"` : ''}${s ? ` stroke="${s}" stroke-width="${sw}"` : ''}/>`;

// Dial guilloche ticks & engraved inner bezel marks
function renderDialWatermark(shape, rim, lv) {
  if (lv === 0) return C(56, 60, 22, 'none', '#475569', 0.8, '') + L(42, 60, 70, 60, 'rgba(148,163,184,0.16)', 0.7);
  let marks = '';
  if (shape === 'laurel' || shape === 'prism' || shape === 'crest') {
    for (let i = 0; i < 12; i++) {
      const a = (i * Math.PI) / 6;
      const r1 = i % 3 === 0 ? 22.5 : 24;
      marks += L((56 + Math.cos(a) * r1).toFixed(1), (60 + Math.sin(a) * r1).toFixed(1), (56 + Math.cos(a) * 26.8).toFixed(1), (60 + Math.sin(a) * 26.8).toFixed(1), rim, i % 3 === 0 ? 1.2 : 0.75);
    }
  } else {
    marks = C(56, 60, 22.5, 'none', rim, 0.7) + P('M56 39 L74 60 L56 81 L38 60 Z', rim, 0.65);
  }
  return `<g opacity="0.24">${marks}${C(56, 60, 15.5, 'none', rim, 0.6)}</g>`;
}

function renderFrameLayers(shape, category, lv) {
  const rim = `url(#mr-${lv})`;
  const rimRev = `url(#mrb-${lv})`;
  const well = `url(#mw-${lv})`;
  const hi = `url(#mh-${lv})`;
  const rib = lv === 0 ? '#1e293b' : `url(#rb-${category})`;
  const gemCol = CAT_RIBBONS[category]?.[0] || '#10b981';

  // Sculpted swallowtail jacquard ribbon + metallic clasp bar + faceted jewel rivet + Lv.10 Sovereign Crown
  const crown = lv >= 10
    ? `<g>` +
      G('43,19 46,8.5 51.5,14 56,5.5 60.5,14 66,8.5 69,19', rim, 'rgba(255,255,255,0.65)', 0.85) +
      C(56, 5.5, 1.9, hi, '#fff', 0.6) + C(46, 8.5, 1.4, hi) + C(66, 8.5, 1.4, hi) +
      `</g>`
    : '';

  const ribbon = `<g opacity="${lv === 0 ? 0.52 : 1}">` +
    P('M36 3 H76 L70.5 21.5 L56 17.5 L41.5 21.5 Z', 'rgba(255,255,255,0.26)', 0.9, rib) +
    P('M50 3 H62 V19 L56 17.5 L50 19 Z', '', 0, 'rgba(255,255,255,0.24)') +
    P('M36 3 L41.5 21.5 L46 19.5 L41.5 3 Z', '', 0, 'rgba(0,0,0,0.28)') +
    P('M76 3 L70.5 21.5 L66 19.5 L70.5 3 Z', '', 0, 'rgba(0,0,0,0.28)') +
    R(38.5, 17.5, 35, 5.8, 2.8, rim, 'rgba(255,255,255,0.45)', 0.9) +
    G('56,17.8 59.2,20.4 56,23 52.8,20.4', lv === 0 ? '#475569' : gemCol, '#fff', 0.65) +
    C(56, 25.8, 4.4, 'none', rim, 2.3) +
    crown +
    `</g>`;

  // Tier-progressive celestial rays & heraldic jewel sparks (Zero idle CPU infinite loops)
  let aura = '';
  if (lv >= 9) {
    aura = `<g stroke="${rim}" stroke-width="1.8" opacity="0.92" stroke-linecap="round">` +
      L(56, 10, 56, 17, rim, 1.9) + L(56, 100, 56, 105.5, rim, 1.8) +
      L(5, 60, 14, 60, rim, 1.9) + L(98, 60, 107, 60, rim, 1.9) +
      L(13, 25, 22, 34, rim, 1.65) + L(99, 25, 90, 34, rim, 1.65) +
      L(13, 94, 22, 85, rim, 1.65) + L(99, 94, 90, 85, rim, 1.65) +
      `</g>` +
      G('17,37 19.2,40.5 23,41.2 19.2,42.4 17,46 14.8,42.4 11,41.2 14.8,40.5', hi, '#fff', 0.4) +
      G('95,37 97.2,40.5 101,41.2 97.2,42.4 95,46 92.8,42.4 89,41.2 92.8,40.5', hi, '#fff', 0.4);
  } else if (lv >= 7) {
    aura = `<g stroke="${rim}" stroke-width="1.5" opacity="0.78" stroke-linecap="round">` +
      L(11, 35, 19.5, 42, rim, 1.6) + L(101, 35, 92.5, 42, rim, 1.6) +
      L(11, 85, 19.5, 78, rim, 1.6) + L(101, 85, 92.5, 78, rim, 1.6) +
      `</g>` +
      G('19,27 20.8,30.2 24,30.8 20.8,31.8 19,35 17.2,31.8 14,30.8 17.2,30.2', hi) +
      G('93,27 94.8,30.2 98,30.8 94.8,31.8 93,35 91.2,31.8 88,30.8 91.2,30.2', hi);
  }

  // Sculpted laurel wreath fronds (Lv.5+) or forged heraldic side brackets (Lv.3-4)
  let wings = '';
  if (lv >= 5) {
    const wSw = lv >= 8 ? 2.1 : 1.7;
    wings = `<g fill="none" stroke="${rim}" stroke-width="${wSw}" stroke-linecap="round" opacity="${lv >= 8 ? 0.96 : 0.86}">` +
      P('M17 79 C7.5 65 8.5 45 20.5 33.5', rim, wSw) +
      P('M15 73 C10 70 9 67 11 64 M12.5 64 C7.5 61 7 57 9.5 54 M12 54 C8 51 8 47 11 44 M15 44 C12 41 13 38 16 36', rim, 1.45) +
      P('M95 79 C104.5 65 103.5 45 91.5 33.5', rim, wSw) +
      P('M97 73 C102 70 103 67 101 64 M99.5 64 C104.5 61 105 57 102.5 54 M100 54 C104 51 104 47 101 44 M97 44 C100 41 99 38 96 36', rim, 1.45) +
      `</g>` +
      (lv >= 7 ? C(10.5, 59, 1.5, hi) + C(101.5, 59, 1.5, hi) : '');
  } else if (lv >= 3) {
    wings = `<g stroke="${rim}" stroke-width="1.6" opacity="0.62" fill="none" stroke-linecap="round">` +
      P('M16 69 L12 60 L16 51 M96 69 L100 60 L96 51', rim, 1.6) + `</g>`;
  }

  let outerPath = '';
  let midPath = '';
  let wellPath = '';
  let glossPath = '';
  let bolts = '';

  switch (shape) {
    case 'shield':
      outerPath = 'M56 23 L90 31 V57 C90 78 73 92 56 100 C39 92 22 78 22 57 V31 Z';
      midPath = 'M56 27 L85.5 34 V57 C85.5 75 70.5 87.5 56 95 C41.5 87.5 26.5 75 26.5 57 V34 Z';
      wellPath = 'M56 30.5 L82 36.8 V57 C82 72.5 68.5 84 56 91 C43.5 84 30 72.5 30 57 V36.8 Z';
      glossPath = 'M56 25 L87 32 V51 C70 45 42 56 25 65 V32 Z';
      bolts = C(29, 34, 1.5, hi) + C(83, 34, 1.5, hi) + C(56, 95, 1.6, hi);
      break;
    case 'hex':
      outerPath = 'M56 22 L91 41 V79 L56 98 L21 79 V41 Z';
      midPath = 'M56 26.5 L87 43.5 V76.5 L56 93.5 L25 76.5 V43.5 Z';
      wellPath = 'M56 30.5 L83 45.5 V74.5 L56 89.5 L29 74.5 V45.5 Z';
      glossPath = 'M56 24 L88 42 V56 C68 48 42 58 24 67 V42 Z';
      bolts = C(56, 26, 1.4, hi) + C(87, 43, 1.4, hi) + C(87, 77, 1.4, hi) + C(56, 94, 1.4, hi) + C(25, 77, 1.4, hi) + C(25, 43, 1.4, hi);
      break;
    case 'diamond':
      outerPath = 'M56 19 L96 60 L56 101 L16 60 Z';
      midPath = 'M56 24.5 L90.5 60 L56 95.5 L21.5 60 Z';
      wellPath = 'M56 29.5 L85.5 60 L56 90.5 L26.5 60 Z';
      glossPath = 'M56 21 L93 59 L56 56 L22 59 Z';
      bolts = G('56,22 58.2,25 56,28 53.8,25', hi) + G('56,92 58.2,95 56,98 53.8,95', hi);
      break;
    case 'octagon':
      outerPath = 'M40 22 H72 L94 44 V76 L72 98 H40 L18 76 V44 Z';
      midPath = 'M41.5 26.5 H70.5 L89.5 45.5 V74.5 L70.5 93.5 H41.5 L22.5 74.5 V45.5 Z';
      wellPath = 'M43 30.5 H69 L85.5 47 V73 L69 89.5 H43 L26.5 73 V47 Z';
      glossPath = 'M41 24 H71 L91 44 V56 C70 49 41 58 21 65 V44 Z';
      bolts = C(41, 25, 1.3, hi) + C(71, 25, 1.3, hi) + C(41, 95, 1.3, hi) + C(71, 95, 1.3, hi);
      break;
    case 'crest':
      outerPath = 'M56 20 L65 25.5 L76 23.5 L80 33.5 L91 37 L90 48 L98 57.5 L91 67 L93 78 L82 83 L80 94 L69 94 L60 101 L50 94.5 L39 97 L34 87 L23 85 L24 74 L16 64.5 L23 55 L20 44 L30 39 L32 28 L43 28 Z';
      midPath = 'M56 27 A33 33 0 1 1 55.9 27 Z';
      wellPath = 'M56 31.5 A28.5 28.5 0 1 1 55.9 31.5 Z';
      glossPath = 'M56 31.5 A28.5 28.5 0 0 1 84 54 C66 49 41 59 29 70 A28.5 28.5 0 0 1 56 31.5 Z';
      bolts = C(56, 26, 1.8, hi) + C(56, 94, 1.8, hi) + C(22, 60, 1.8, hi) + C(90, 60, 1.8, hi);
      break;
    case 'prism':
      // Celestial 8-point astrolabe compass seal for Craft / Easter-Egg medals
      outerPath = 'M56 18 L66 30 L82 26 L80 42 L95 52 L84 63 L92 78 L76 80 L74 96 L59 88 L47 98 L41 83 L25 85 L29 69 L16 59 L28 49 L22 33 L38 34 L44 20 Z';
      midPath = 'M56 27.5 L79 37 L88.5 60 L79 83 L56 92.5 L33 83 L23.5 60 L33 37 Z';
      wellPath = 'M56 31.5 A28.5 28.5 0 1 1 55.9 31.5 Z';
      glossPath = 'M56 31.5 A28.5 28.5 0 0 1 84 54 C66 49 41 59 29 70 A28.5 28.5 0 0 1 56 31.5 Z';
      bolts = G('56,21 59,26 56,30 53,26', hi) + G('56,90 59,94 56,99 53,94', hi) + G('18,60 23,57 27,60 23,63', hi) + G('94,60 89,57 85,60 89,63', hi);
      break;
    case 'laurel':
    default:
      outerPath = 'M56 22 A38 38 0 1 1 55.9 22 Z';
      midPath = 'M56 26.5 A33.5 33.5 0 1 1 55.9 26.5 Z';
      wellPath = 'M56 31 A29 29 0 1 1 55.9 31 Z';
      glossPath = 'M56 24 A36 36 0 0 1 89 51 C69 45 41 56 23 68 A36 36 0 0 1 56 24 Z';
      bolts = C(56, 25, 1.5, hi) + C(56, 95, 1.5, hi);
      break;
  }

  const bevel = lv ? `<path d="${outerPath}" fill="#020617" transform="translate(0 3)" opacity=".85"/>
    <path d="${outerPath}" stroke="${rimRev}" stroke-width="2.5" transform="translate(0 1.7)" fill="none"/>` : '';
  return `${ribbon}${aura}${wings}${bevel}` +
    P(outerPath, 'rgba(0,0,0,0.52)', 2.2, rim) +
    P(outerPath, 'rgba(255,255,255,0.44)', 1.0, 'none') +
    P(outerPath, 'url(#m-bevel)', 1.1, 'none') +
    P(midPath, rimRev, 1.4, 'none') +
    P(midPath, 'rgba(0,0,0,0.48)', 0.9, 'none') +
    P(wellPath, 'rgba(0,0,0,0.72)', 1.7, well) +
    P(wellPath, 'none', 0, 'url(#m-well-vignette)') +
    P(wellPath, rim, 1.1, 'none') +
    renderDialWatermark(shape, rim, lv) +
    (lv>=5?`<path d="${wellPath}" stroke="${hi}" stroke-width=".8" fill="none" stroke-dasharray="1.6 4.2" transform="translate(3.36 3.6) scale(.94)" opacity=".6"/>`:'') +
    (lv >= 2 ? `<g opacity="${lv >= 5 ? 0.95 : 0.68}">${bolts}</g>` : '') +
    `<path d="${glossPath}" fill="url(#m-gloss)" pointer-events="none"/>`;
}

// Crisp 5+5 faceted rank pips along bottom of medallion
function renderRankPips(lv, maxLv = 10) {
  const dots = [];
  const half = Math.ceil(maxLv / 2);
  const gap = maxLv > 5 ? 7.8 : 9;
  const midGap = maxLv > 5 ? 6 : 0;
  const totalW = (maxLv - 1) * gap + midGap;
  const startX = 56 - totalW / 2;
  for (let i = 0; i < maxLv; i++) {
    const cx = startX + i * gap + (i >= half ? midGap : 0);
    const filled = i < lv;
    const fill = filled ? `url(#mr-${lv})` : '#1e293b';
    const stroke = filled ? 'rgba(255,255,255,0.65)' : '#334155';
    dots.push(`<polygon points="${cx},106.2 ${cx + 2.6},109.8 ${cx},113.4 ${cx - 2.6},109.8" fill="${fill}" stroke="${stroke}" stroke-width="0.8"/>`);
  }
  return `<g>${dots.join('')}</g>`;
}

// 63 Unique Dual-Tone Relief Centerpiece Artworks (centered at (56, 60), span ~38..74 x 42..78)
const EMBLEM_ART = {
  // === 1. Creative Engineering (output) ===
  out_total: (c, h) =>
    P('M40 50 C46 47 51 48 56 52 C61 48 66 47 72 50 V71 C66 68 61 69 56 72 C51 69 46 68 40 71 Z', c, 2, c, '0.24') +
    L(56, 52, 56, 72, c, 1.8) + L(44, 55, 52, 56, h, 1.4) + L(44, 60, 52, 61, h, 1.4) +
    P('M58 49 L68 39 L71 42 L61 52 L57 53 Z', h, 1, h, '0.95') + C(71, 41, 1.6, '#fff'),
  eng_prompts: (c, h) =>
    P('M39 45 H73 V65 H54 L45 73 V65 H39 Z', c, 2, c, '0.22') +
    P('M46 51 L51 55 L46 59', h, 2.2) + L(54, 59, 64, 59, h, 2.2) +
    G('67,40 68.5,43.5 72,44 68.5,45.5 67,49 65.5,45.5 62,44 65.5,43.5', h),
  eng_prompt_chars: (c, h) =>
    G('56,40 67,56 60,72 52,72 45,56', c, 2, c, '0.24') +
    L(56, 40, 56, 56, c, 1.8) + C(56, 57, 2.8, h, '#fff', 0.8) +
    P('M46 75 H66', h, 2.2) + G('41,47 44,49 42,52', h) + G('71,47 68,49 70,52', h),
  eng_unique_files: (c, h) =>
    P('M40 46 H51 L54 49 H72 V72 H40 Z', c, 2, c, '0.22') +
    P('M49 56 L45.5 60 L49 64 M63 56 L66.5 60 L63 64 M58 54 L54 66', h, 2),
  eng_main_convs: (c, h) =>
    L(43, 41, 43, 76, c, 2.5) + C(43, 41, 2.5, h) +
    P('M43 44 H71 L65 52.5 L71 61 H43 Z', c, 2, c, '0.28') +
    G('55,47 56.8,51 61,51.5 57.8,54 58.8,58 55,55.8 51.2,58 52.2,54 49,51.5 53.2,51', h),
  eng_epic_convs: (c, h) =>
    P('M43 46 V74 H69 V46 L64 46 V50 H59 V46 H53 V50 H48 V46 Z', c, 2, c, '0.24') +
    P('M52 74 V64 A4 4 0 0 1 60 64 V74', h, 1.8, h, '0.45') +
    L(56, 39, 56, 46, h, 2) + G('56,39 63,42 56,45', h),
  eng_mega_convs: (c, h) =>
    P('M37 64 L42 51 H70 L75 64 L56 72 Z', c, 2, c, '0.28') +
    P('M47 51 V44 H65 V51', c, 1.9, h, '0.25') + L(56, 39, 56, 44, h, 2.2) +
    C(47, 58, 2, h) + C(56, 58, 2, h) + C(65, 58, 2, h) + L(48, 75, 64, 75, h, 1.8),
  eng_new_files: (c, h) =>
    P('M43 42 H60 L68 50 V74 H43 Z', c, 2, c, '0.24') + P('M60 42 V50 H68', c, 1.8) +
    L(55.5, 55, 55.5, 67, h, 2.5) + L(49.5, 61, 61.5, 61, h, 2.5) +
    G('68,39 69.5,42 72.5,42.5 69.5,43.5 68,46.5 66.5,43.5 63.5,42.5 66.5,42', h),
  eng_conv_files: (c, h) =>
    R(40, 49, 18, 22, 2.5, c, c, 1.8, '0.2') + P('M46 49 V43 H66 V64 H58', c, 1.9) +
    L(45, 56, 53, 56, h, 1.8) + L(45, 62, 53, 62, h, 1.8) +
    P('M58 68 L73 51 L75 53 L60 72 L56 73 Z', h, 1, h, '0.95'),

  // === 2. Compute Throughput (throughput) ===
  tp_fresh_total: (c, h) =>
    C(56, 60, 15, c, c, 1.8, '0.15') + C(56, 60, 5.2, h, '#fff', 0.8) +
    '<ellipse cx="56" cy="60" rx="16" ry="6.2" transform="rotate(30 56 60)" fill="none" stroke="' + c + '" stroke-width="1.8"/>' +
    '<ellipse cx="56" cy="60" rx="16" ry="6.2" transform="rotate(-30 56 60)" fill="none" stroke="' + h + '" stroke-width="1.8"/>',
  tp_calls: (c, h) =>
    C(56, 60, 5, h, c, 2) + L(56, 42, 56, 55, c, 1.8) + L(43, 69, 52, 63, c, 1.8) + L(69, 69, 60, 63, c, 1.8) +
    C(56, 42, 3.2, c) + C(43, 69, 3.2, c) + C(69, 69, 3.2, c) +
    P('M44 47 A16 16 0 0 1 68 47', h, 1.5) + P('M40 42 A22 22 0 0 1 72 42', h, 1.2),
  tp_active_weeks: (c, h) =>
    R(40, 46, 32, 26, 4, c, c, 2, '0.2') + L(40, 54, 72, 54, c, 1.8) +
    L(48, 42, 48, 48, h, 2.2) + L(64, 42, 64, 48, h, 2.2) +
    P('M46 63 C49 58 53 58 56 63 C59 68 63 68 66 63', h, 2.2),
  tp_active_months: (c, h) =>
    L(56, 74, 56, 52, c, 2.3) + L(47, 74, 65, 74, c, 2.2) +
    P('M56 60 C46 60 41 54 42 46 C50 46 56 52 56 60 Z', c, 1.9, c, '0.32') +
    P('M56 55 C66 55 71 49 70 42 C62 42 56 48 56 55 Z', h, 1.9, h, '0.45') +
    C(56, 44, 2.6, h),
  tp_peak_week: (c, h) =>
    R(41, 61, 6, 13, 1.5, c, c, 1.2, '0.5') + R(50, 53, 6, 21, 1.5, c, c, 1.2, '0.75') +
    R(59, 44, 6, 30, 1.5, h, h, 1.2, '0.95') + L(38, 75, 74, 75, c, 2) +
    P('M42 54 L53 46 L64 39', h, 2) + G('65,38 61,38.5 64.5,42', h),
  tp_focus_days: (c, h) =>
    C(56, 60, 15, c, c, 1.9, '0.14') + C(56, 60, 9, 'none', h, 1.9) + C(56, 60, 3.6, h) +
    L(56, 40, 56, 47, c, 1.9) + L(56, 73, 56, 80, c, 1.9) + L(36, 60, 43, 60, c, 1.9) + L(69, 60, 76, 60, c, 1.9),
  tp_cache_saved: (c, h) =>
    G('56,40 70,50 65,71 47,71 42,50', c, 2, c, '0.26') +
    G('56,46 64,53 61,66 51,66 48,53', h, 1.6, h, '0.32') +
    G('58,47 50,59 55,59 53,69 63,56 57,56', h, '#fff', 0.7),
  tp_big_input: (c, h) =>
    P('M38 60 C44 48 68 48 74 60 C68 72 44 72 38 60 Z', c, 2.1, c, '0.22') +
    C(56, 60, 7, 'none', h, 2) + C(56, 60, 3, h) + C(58, 58, 1.1, '#fff'),
  tp_checkpoints: (c, h) =>
    G('56,41 72,51 56,61 40,51', c, 1.9, c, '0.32') +
    P('M40 59 L56 69 L72 59', h, 2) + P('M40 66 L56 76 L72 66', c, 2) +
    G('56,47 61,51 56,55 51,51', h, '#fff', 0.6),

  // === 3. Rhythm & Flow (rhythm) ===
  str_longest: (c, h) =>
    P('M56 39 C63 48 70 53 70 63 C70 72 64 78 56 78 C48 78 42 72 42 63 C42 55 48 50 50 45 C52 49 54 50 56 39 Z', c, 2.1, c, '0.32') +
    P('M56 54 C60 58 61 64 59 70 C56 73 52 70 52 64 C52 60 54 57 56 54 Z', h, 1, h, '0.95') +
    C(66, 46, 1.6, h) + C(44, 49, 1.4, h),
  flow_total: (c, h) =>
    P('M44 43 H68 L56 59 L68 75 H44 L56 59 Z', c, 2.1, c, '0.24') +
    L(41, 43, 71, 43, h, 2.4) + L(41, 75, 71, 75, h, 2.4) +
    P('M49 47 H63 L56 56 Z', h, 0, h, '0.75') + P('M48 72 L56 64 L64 72 Z', h, 0, h, '0.95'),
  flow_longest: (c, h) =>
    P('M38 60 C42 49 48 49 52 60 C56 71 62 71 66 60 C68 54 71 54 74 60', c, 2.4) +
    P('M38 66 C44 58 50 62 56 54 C62 46 68 58 74 52', h, 1.5) +
    C(45, 52, 2.4, h) + C(59, 68, 2.4, h),
  act_days: (c, h) =>
    R(40, 45, 32, 28, 3.5, c, c, 2, '0.22') + L(40, 53, 72, 53, c, 1.8) +
    L(48, 40, 48, 47, h, 2.3) + L(64, 40, 64, 47, h, 2.3) +
    G('56,57 58.3,61.8 63.5,62.4 59.6,66 60.8,71 56,68.4 51.2,71 52.4,66 48.5,62.4 53.7,61.8', h),
  hr_midnight: (c, h) =>
    P('M61 42 C51 43 43 51 44 61 C45 70 53 76 63 75 C56 72 52 65 53 57 C54 49 57 44 61 42 Z', c, 1.8, c, '0.9') +
    G('66,47 67.5,51 71.5,51.5 67.5,53 66,57 64.5,53 60.5,51.5 64.5,51', h) +
    C(71, 61, 1.6, h) + C(62, 64, 1.4, '#fff'),
  hr_morning: (c, h) =>
    L(38, 67, 74, 67, c, 2.2) + P('M45 67 A11 11 0 0 1 67 67 Z', h, 1.8, h, '0.82') +
    L(56, 43, 56, 50, h, 2) + L(43, 49, 47, 53, h, 1.9) + L(69, 49, 65, 53, h, 1.9) +
    P('M43 44 Q47 41 50 45 Q53 41 57 44', c, 1.6),
  hr_afternoon: (c, h) =>
    C(56, 60, 8, h, c, 2, '0.88') + C(56, 60, 12.5, 'none', c, 1.1) +
    L(56, 42, 56, 47, h, 2.2) + L(56, 73, 56, 78, h, 2.2) + L(38, 60, 43, 60, h, 2.2) + L(69, 60, 74, 60, h, 2.2) +
    L(43, 47, 47, 51, c, 2) + L(69, 73, 65, 69, c, 2) + L(69, 47, 65, 51, c, 2) + L(43, 73, 47, 69, c, 2),
  hr_evening: (c, h) =>
    P('M40 66 L46 54 H66 L72 66 L56 72 Z', c, 2, c, '0.26') + L(56, 42, 56, 54, h, 2) +
    P('M56 43 L68 51 H56 Z', h, 1, h, '0.88') + C(44, 46, 2.2, h) + L(38, 74, 74, 74, c, 1.7),
  act_weekend: (c, h) =>
    R(38, 49, 36, 22, 9, c, c, 2, '0.26') +
    L(45, 60, 51, 60, h, 2.2) + L(48, 57, 48, 63, h, 2.2) +
    C(63, 57, 2, h) + C(67, 62, 2, h) + G('57,41 54,47 58,47 55,53', h),

  // === 4. Tool Mastery (tools) ===
  tl_total: (c, h) =>
    C(50, 56, 7.5, c, c, 2.2, '0.26') + C(50, 56, 2.8, h) +
    L(50, 45, 50, 48.5, c, 2.2) + L(50, 63.5, 50, 67, c, 2.2) + L(39, 56, 42.5, 56, c, 2.2) + L(57.5, 56, 61, 56, c, 2.2) +
    C(64, 66, 5.5, h, h, 2, '0.32') + L(64, 58, 64, 60.5, h, 2) + L(64, 71.5, 64, 74, h, 2) + L(56, 66, 58.5, 66, h, 2) + L(69.5, 66, 72, 66, h, 2),
  tl_cmd: (c, h) =>
    R(38, 45, 36, 28, 4, c, c, 2, '0.24') + L(38, 52, 74, 52, c, 1.5) +
    C(43, 48.5, 1.3, h) + C(47.5, 48.5, 1.3, c) +
    P('M44 58 L50 62.5 L44 67', h, 2.3) + L(54, 67, 64, 67, h, 2.3),
  tl_write: (c, h) =>
    P('M40 70 L61 44 L67 49 L46 75 L39 76 Z', c, 2, c, '0.28') +
    L(56, 50, 62, 55, h, 2) + L(50, 75, 72, 75, h, 2.3) + G('65,40 69,43 66,46', h),
  tl_read: (c, h) =>
    C(52, 56, 10.5, c, c, 2.3, '0.2') + C(52, 56, 4, h) +
    L(60, 64, 71, 75, h, 3.2) + P('M46 53 L49 56 L46 59 M58 53 L55 56 L58 59', '#fff', 1.3),
  tl_web: (c, h) =>
    C(56, 60, 14.5, c, c, 2, '0.18') +
    '<ellipse cx="56" cy="60" rx="6.8" ry="14.5" fill="none" stroke="' + c + '" stroke-width="1.6"/>' +
    L(41.5, 60, 70.5, 60, c, 1.6) + L(44, 53, 68, 53, h, 1.4) + C(67, 47, 2.6, h, '#fff', 0.7),
  tl_browser: (c, h) =>
    R(38, 45, 32, 23, 3.5, c, c, 2, '0.2') + L(38, 52, 70, 52, c, 1.6) +
    C(42.5, 48.5, 1.2, h) + C(46.5, 48.5, 1.2, h) +
    G('57,56 72,64 64,66.5 61,74', h, '#fff', 0.8),
  tl_mcp: (c, h) =>
    L(49, 43, 49, 51, h, 2.5) + L(63, 43, 63, 51, h, 2.5) +
    P('M43 51 H69 V59 C69 65 63 69 56 69 C49 69 43 65 43 59 Z', c, 2, c, '0.32') +
    L(56, 69, 56, 77, c, 2.6) + C(56, 59, 3, h),
  tl_tasks: (c, h) =>
    C(56, 60, 14, c, c, 2, '0.18') +
    '<circle cx="56" cy="60" r="10" fill="none" stroke="' + h + '" stroke-width="1.8" stroke-dasharray="9 5"/>' +
    P('M56 53 V60 L62 63', h, 2.2) + C(56, 60, 2, '#fff'),
  tl_conv_peak: (c, h) =>
    G('54,40 43,58 52,58 49,76 67,54 57,54', h, c, 1.8, '0.92') +
    L(66, 44, 72, 49, c, 2) + L(68, 62, 74, 67, c, 2) + L(40, 47, 45, 50, c, 2),

  // === 5. Agent Collaboration (agents) ===
  ai_think_chars: (c, h) =>
    C(56, 44, 3, h) + C(42, 54, 2.6, c) + C(70, 54, 2.6, c) + C(46, 71, 2.6, c) + C(66, 71, 2.6, c) +
    C(56, 59, 4.5, h, '#fff', 0.9) +
    L(56, 47, 56, 54.5, c, 1.8) + L(44.5, 55, 51.5, 58, c, 1.8) + L(67.5, 55, 60.5, 58, c, 1.8) +
    L(47.5, 69, 53, 63, c, 1.8) + L(64.5, 69, 59, 63, c, 1.8) + L(44, 52, 53, 45, h, 1.4) + L(68, 52, 59, 45, h, 1.4),
  ai_think_calls: (c, h) =>
    P('M56 42 C47 42 42 48 42 55 C42 60 46 63 48 66 V70 H64 V66 C66 63 70 60 70 55 C70 48 65 42 56 42 Z', c, 2, c, '0.24') +
    L(50, 75, 62, 75, h, 2.3) + G('56,48 59,55 56,62 53,55', h, '#fff', 0.7),
  ag_subagents: (c, h) =>
    G('56,41 62,51 50,51', h, c, 1.6, '0.95') +
    G('44,60 50,70 38,70', c, 1.9, c, '0.28') + G('68,60 74,70 62,70', c, 1.9, c, '0.28') +
    P('M56 51 V56 M44 60 L56 56 L68 60', h, 1.9),
  ag_swarm_peak: (c, h) =>
    G('56,42 63,46 63,54 56,58 49,54 49,46', h, '#fff', 0.8, '0.95') +
    G('44,58 50,61.5 50,68.5 44,72 38,68.5 38,61.5', c, 1.8, c, '0.32') +
    G('68,58 74,61.5 74,68.5 68,72 62,68.5 62,61.5', c, 1.8, c, '0.32') +
    G('56,62 62,65.5 62,72.5 56,76 50,72.5 50,65.5', c, 1.8, c, '0.32'),
  ag_messages: (c, h) =>
    C(44, 60, 4, h, c, 1.5) + C(68, 60, 4, h, c, 1.5) +
    P('M47 52 C52 47 60 47 65 52', c, 2.1) + P('M65 68 C60 73 52 73 47 68', h, 2.1) +
    G('64,49 68,53 62,54', c) + G('48,71 44,67 50,66', h),
  pl_plans: (c, h) =>
    C(56, 44, 3, h, c, 1.8) + L(54.5, 47, 45, 74, c, 2.3) + L(57.5, 47, 67, 74, c, 2.3) +
    P('M44 62 Q56 69 68 62', h, 2) + L(42, 74, 70, 74, c, 1.4),
  mm_media: (c, h) =>
    C(56, 60, 14.5, c, c, 2, '0.2') + C(56, 60, 5.2, h, '#fff', 0.9) +
    L(56, 45.5, 60, 56, h, 1.7) + L(70, 56, 59, 63, c, 1.7) + L(63, 73, 53, 64, h, 1.7) + L(42, 63, 52, 56, c, 1.7),
  mm_imggen: (c, h) =>
    R(40, 46, 32, 26, 3.5, c, c, 2, '0.22') + C(48, 54, 2.8, h) +
    P('M41 69 L51 58 L58 64 L64 57 L71 68 Z', h, 1.5, h, '0.42') +
    G('67,40 68.5,43 71.5,43.5 68.5,45 67,48 65.5,45 62.5,43.5 65.5,43', h),
  ag_workflows: (c, h) =>
    R(39, 44, 11, 8, 2, c, c, 1.8, '0.3') + R(62, 44, 11, 8, 2, c, c, 1.8, '0.3') +
    R(50.5, 66, 11, 8, 2, h, '#fff', 0.8) +
    P('M44.5 52 V59 H67.5 V52 M56 59 V66', h, 2),

  // === 6. Legendary Milestones (milestones) ===
  pk_day_fresh: (c, h) =>
    G('38,72 51,47 58,60 64,51 74,72', c, c, 2, '0.28') + G('51,47 55,54 47,54', '#fff', '', 0, '0.85') +
    G('64,40 65.5,43.5 69,44 65.5,45.5 64,49 62.5,45.5 59,44 62.5,43.5', h),
  pk_day_output: (c, h) =>
    P('M42 71 C44 55 54 44 70 42 C66 53 60 62 47 67 Z', h, 1.8, h, '0.36') +
    L(40, 73, 62, 50, c, 2.2) + P('M45 73 Q56 70 69 74', c, 2),
  pk_day_calls: (c, h) =>
    L(41, 73, 69, 43, c, 2.5) + L(71, 73, 43, 43, c, 2.5) +
    G('57,41 48,57 55,57 53,73 65,55 57,55', h, '#fff', 0.8),
  pk_10m_days: (c, h) =>
    P('M40 68 C45 53 56 46 70 46 C64 52 62 56 68 59 C60 63 55 68 48 72 Z', c, 2, c, '0.28') +
    L(43, 67, 60, 52, h, 2) + C(63, 50, 3.2, h, '#fff', 0.8),
  pk_heavy_convs: (c, h) =>
    G('56,41 69,48 67,69 56,76 45,69 43,48', c, 2, c, '0.28') +
    P('M47 55 H65 L62 61 H50 Z', h, 1, h, '0.92') + L(56, 41, 56, 51, h, 2) + L(49, 68, 63, 68, c, 1.8),
  pk_50m_days: (c, h) =>
    G('56,39 60.5,54.5 76,59 60.5,63.5 56,79 51.5,63.5 36,59 51.5,54.5', c, 2, c, '0.3') +
    C(56, 59, 5, h, '#fff', 0.9) + C(56, 59, 11, 'none', h, 1.2),
  pk_conv_fresh: (c, h) =>
    P('M56 39 C62 46 64 56 61 65 H51 C48 56 50 46 56 39 Z', c, 2, c, '0.3') +
    P('M50 58 L43 66 H51 M62 58 L69 66 H61', c, 1.9, c, '0.4') +
    C(56, 52, 2.8, h) + G('52,67 56,77 60,67', h),
  cv_marathon: (c, h) =>
    P('M56 60 C56 56 61 56 61 60 C61 66 51 67 50 60 C49 50 64 48 67 57 C71 68 56 75 46 68 C38 62 41 47 53 44 C64 42 73 51 71 63', c, 2.2) +
    C(56, 60, 2.6, h),
  pk_1m_out_days: (c, h) =>
    G('40,68 43,49 51,57 56,43 61,57 69,49 72,68', c, 2, c, '0.3') +
    L(40, 72, 72, 72, h, 2.4) + C(43, 47, 2.1, h) + C(56, 41, 2.6, h, '#fff', 0.7) + C(69, 47, 2.1, h),

  // === 7. Geek Craft & Easter Eggs (craft) ===
  fun_autonomy: (c, h) =>
    P('M42 54 H66 V66 A10 10 0 0 1 42 66 Z', c, 2, c, '0.28') +
    P('M66 57 H70 A4 4 0 0 1 70 65 H66', c, 2) + L(39, 75, 71, 75, h, 2.2) +
    P('M49 48 C49 44 52 44 52 40 M56 48 C56 44 59 44 59 40', h, 1.8) +
    C(54, 63, 3.2, h),
  fun_leverage: (c, h) =>
    G('50,74 56,64 62,74', c, 1.8, c, '0.45') + L(42, 74, 70, 74, c, 2) +
    L(40, 67, 72, 55, h, 2.6) + R(39, 57, 8, 7, 2, c, c, 1.6, '0.35') +
    G('66,41 74,46 74,54 66,59 58,54 58,46', h, '#fff', 0.7, '0.88'),
  fun_parallel: (c, h) =>
    C(56, 60, 4.2, h, '#fff', 0.8) +
    L(56, 41, 56, 54, h, 2) + L(56, 66, 56, 79, h, 2) +
    L(39, 50, 51, 57, c, 2) + L(73, 70, 61, 63, c, 2) +
    L(73, 50, 61, 57, c, 2) + L(39, 70, 51, 63, c, 2) +
    C(56, 41, 2.2, c) + C(56, 79, 2.2, c) + C(39, 50, 2, h) + C(73, 50, 2, h) + C(39, 70, 2, h) + C(73, 70, 2, h),
  fun_24h_clock: (c, h) =>
    C(56, 60, 14.5, c, c, 1.9, '0.16') + C(56, 60, 10.5, 'none', h, 1.5) +
    P('M56 49 V60 L64 64', h, 2.2) + C(56, 60, 2.5, h) +
    C(56, 42, 1.8, '#fff') + C(74, 60, 1.8, h) + C(56, 78, 1.8, '#fff') + C(38, 60, 1.8, h),
  fun_polyglot: (c, h) =>
    R(40, 67, 32, 7, 2, c, c, 1.8, '0.35') + R(44, 58, 24, 7, 2, c, c, 1.8, '0.5') + R(48, 49, 16, 7, 2, h, h, 1.6, '0.75') +
    G('56,39 60,44 56,48 52,44', h, '#fff', 0.7),
  fun_finops: (c, h) =>
    C(56, 60, 14, c, c, 2.1, '0.26') + C(56, 60, 10.5, 'none', h, 1.3) +
    P('M60 53 C53 51 51 56 56 59 C61 62 59 68 52 66 M56 49 V71', h, 2.1) +
    G('69,43 71,47 75,47 71,49 71,53 68,49 64,47 68,47', h),
  fun_bug_slayer: (c, h) =>
    '<ellipse cx="56" cy="61" rx="7.5" ry="9" fill="' + c + '" fill-opacity="0.28" stroke="' + c + '" stroke-width="2"/>' +
    C(56, 50, 3.8, c) +
    L(45, 56, 49, 58, c, 1.8) + L(44, 62, 48.5, 62, c, 1.8) + L(45, 68, 49, 66, c, 1.8) +
    L(67, 56, 63, 58, c, 1.8) + L(68, 62, 63.5, 62, c, 1.8) + L(67, 68, 63, 66, c, 1.8) +
    P('M49 61 L54 66 L64 54', h, 2.6),
  fun_million_ctx: (c, h) =>
    G('56,40 73,50 39,50', h, c, 1.8, '0.45') + L(40, 74, 72, 74, c, 2.2) +
    L(44, 51, 44, 73, c, 2.4) + L(52, 51, 52, 73, c, 2.4) + L(60, 51, 60, 73, c, 2.4) + L(68, 51, 68, 73, c, 2.4) +
    C(56, 45.5, 2.2, '#fff'),
  fun_arsenal: (c, h) =>
    L(56, 40, 56, 76, h, 2.4) + P('M48 47 V54 C48 58 64 58 64 54 V47', c, 2.1) +
    G('56,39 59,45 53,45', h) + L(43, 69, 69, 47, c, 1.8) + L(69, 69, 43, 47, c, 1.8) +
    C(56, 61, 3.2, h, '#fff', 0.8),
};

export function renderMedalSvg(badge, size = 78) {
  const lv = Math.max(0, Math.min(10, Number(badge?.level || 0)));
  const frame = renderFrameLayers(badge?.shape || 'laurel', badge?.category || 'output', lv);
  const ink = `url(#me-${lv})`;
  const hi = `url(#mh-${lv})`;
  const artFn = EMBLEM_ART[badge?.id] || EMBLEM_ART.out_total;
  const shadowArt = lv > 0 ? `<g transform="translate(0,1.4)" stroke-linecap="round" stroke-linejoin="round" opacity="0.34">${artFn('#020617', '#020617')}</g>` : '';
  const art = `${shadowArt}<g stroke-linecap="round" stroke-linejoin="round" opacity="${lv === 0 ? 0.46 : 1}">${artFn(ink, hi)}</g>`;
  const pips = renderRankPips(lv, Number(badge?.maxLevel || 10));

  return `<svg width="${size}" height="${Math.round(size * 1.07)}" viewBox="0 0 112 120" class="medal-svg lv-tier-${lv}" role="img" aria-label="${badge?.title || '勋章'}">${frame}${art}${pips}</svg>`;
}
