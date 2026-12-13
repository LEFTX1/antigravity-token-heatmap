import { scene, bitmap, releaseCanvas, glow, random, tau, clamp } from './scene.js';

const money = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});
export const usd = (n) => money.format(n);

export const VAULT_CAPACITY_USD = 150000;

export const VAULT_MILESTONES = [
  { id: 'mint', level: 1, label: '初鸣试印', short: '试印', minUsd: 1, previewUsd: 36, fillAt: 0.04, face: 1, icon: '💵', color: '#4ade80' },
  { id: 'carpet', level: 2, label: '钞雨铺地', short: '铺地', minUsd: 100, previewUsd: 480, fillAt: 0.12, face: 10, icon: '💸', color: '#34d399' },
  { id: 'bricks', level: 3, label: '扎捆成丘', short: '钞砖', minUsd: 1000, previewUsd: 2800, fillAt: 0.25, face: 100, icon: '🧱', color: '#2dd4bf' },
  { id: 'bullion', level: 4, label: '熔金入库', short: '金条', minUsd: 5000, previewUsd: 12500, fillAt: 0.40, face: 100, icon: '🪙', color: '#facc15' },
  { id: 'fortress', level: 5, label: '金砖筑城', short: '筑城', minUsd: 20000, previewUsd: 42000, fillAt: 0.59, face: 1000, icon: '🏛', color: '#fbbf24' },
  { id: 'critical', level: 6, label: '临界溢舱', short: '临界', minUsd: 60000, previewUsd: 105000, fillAt: 0.80, face: 1000, icon: '💎', color: '#38bdf8' },
  { id: 'overflow', level: 7, label: '满舱破壁', short: '爆库', minUsd: VAULT_CAPACITY_USD, previewUsd: VAULT_CAPACITY_USD, fillAt: 1.0, face: 10000, icon: '💥', color: '#f59e0b' },
];

// Piecewise log-elastic USD -> room fill ratio [0..1]
const FILL_ANCHORS = [
  [0, 0.0],
  [1, 0.04],
  [100, 0.12],
  [1000, 0.25],
  [5000, 0.40],
  [20000, 0.59],
  [60000, 0.80],
  [VAULT_CAPACITY_USD, 1.0],
];

export function usdToFill(totalUsd) {
  const v = Math.max(0, Number(totalUsd) || 0);
  if (v <= 0) return 0;
  if (v >= VAULT_CAPACITY_USD) return 1;
  if (v <= 1) return 0.04 * v;
  for (let i = 2; i < FILL_ANCHORS.length; i++) {
    const [u0, f0] = FILL_ANCHORS[i - 1];
    const [u1, f1] = FILL_ANCHORS[i];
    if (v <= u1) {
      const lo = Math.max(1, u0);
      const t = (Math.log(v) - Math.log(lo)) / Math.max(1e-6, Math.log(u1) - Math.log(lo));
      return f0 + (f1 - f0) * Math.max(0, Math.min(1, t));
    }
  }
  return 1;
}

export function fillToUsd(fill) {
  const f = Math.max(0, Math.min(1, Number(fill) || 0));
  if (f <= 0) return 0;
  if (f >= 1) return VAULT_CAPACITY_USD;
  for (let i = 1; i < FILL_ANCHORS.length; i++) {
    const [u0, f0] = FILL_ANCHORS[i - 1];
    const [u1, f1] = FILL_ANCHORS[i];
    if (f <= f1) {
      if (u0 === 0) return (f / Math.max(1e-6, f1)) * u1;
      const t = (f - f0) / Math.max(1e-6, f1 - f0);
      return Math.exp(Math.log(u0) + (Math.log(u1) - Math.log(u0)) * t);
    }
  }
  return VAULT_CAPACITY_USD;
}

export function decomposeWealth(totalUsd) {
  const totalCents = Math.max(0, Math.round((Number(totalUsd) || 0) * 100));
  const total = totalCents / 100;
  if (totalCents < 100) {
    return {
      total,
      diamonds: 0,
      goldBars: 0,
      cashBricks: 0,
      billFace: 1,
      billCount: 0,
      remainder: total,
      summaryText: totalCents > 0 ? `零钞 ${usd(total)}（满 $1 铸币）` : '待开启 · 满 $1 铸造首张',
    };
  }

  let rem = totalCents;
  let diamonds = 0;
  let goldBars = 0;
  let cashBricks = 0;

  // Star Diamonds ($25,000 each) unlock at Lv.6 ($60,000+)
  if (total >= 60000) {
    const budget = Math.floor(rem * 0.45);
    diamonds = Math.floor(budget / 2500000);
    rem -= diamonds * 2500000;
  }
  // 24K Gold Bars ($5,000 each) unlock at Lv.4 ($5,000+)
  if (total >= 5000) {
    const share = total >= 60000 ? 0.68 : total >= 20000 ? 0.65 : 0.58;
    const budget = Math.floor(rem * share);
    goldBars = Math.floor(budget / 500000);
    rem -= goldBars * 500000;
  }
  // Banded Cash Bricks ($1,000 each = 10x $100) unlock at Lv.3 ($1,000+)
  if (total >= 1000) {
    const share = total >= 5000 ? 0.86 : 0.72;
    const budget = Math.floor(rem * share);
    cashBricks = Math.floor(budget / 100000);
    rem -= cashBricks * 100000;
  }

  const billFace = total >= 150000 ? 1000 : total >= 20000 ? 100 : total >= 1000 ? 100 : total >= 100 ? 10 : 1;
  const billUnit = billFace * 100;
  let billCount = Math.floor(rem / billUnit);
  let tailCents = rem % billUnit;

  // Keep remainder tidy when billFace is 100/1000 and billCount is 0
  let displayFace = billFace;
  if (billCount === 0 && tailCents >= 1000 && billFace >= 100) {
    displayFace = 10;
    billCount = Math.floor(tailCents / 1000);
    tailCents = tailCents % 1000;
  }

  const parts = [];
  if (diamonds > 0) parts.push(`${diamonds.toLocaleString('en-US')} 颗星钻`);
  if (goldBars > 0) parts.push(`${goldBars.toLocaleString('en-US')} 根金条`);
  if (cashBricks > 0) parts.push(`${cashBricks.toLocaleString('en-US')} 捆钞砖`);
  if (billCount > 0) parts.push(`${billCount.toLocaleString('en-US')} 张 $${displayFace >= 1000 ? displayFace / 1000 + 'K' : displayFace}`);
  const remainder = tailCents / 100;
  if (remainder > 0.005) parts.push(usd(remainder));

  return {
    total,
    diamonds,
    goldBars,
    cashBricks,
    billFace: displayFace,
    billCount,
    remainder,
    summaryText: parts.join(' · ') || usd(total),
  };
}

export function vaultMetrics(totalUsd) {
  const total = Math.max(0, Number(totalUsd) || 0);
  const fill = usdToFill(total);
  const fillPct = Math.round(fill * 100);
  const vaultsFull = Math.floor(total / VAULT_CAPACITY_USD);
  const overflowRatio = vaultsFull >= 1 ? (total % VAULT_CAPACITY_USD) / VAULT_CAPACITY_USD : 0;

  let tier = {
    id: 'empty',
    level: 0,
    label: '空舱待铸',
    short: '空舱',
    minUsd: 0,
    fillAt: 0,
    face: 1,
    icon: '🔒',
    color: '#64748b',
  };
  for (const m of VAULT_MILESTONES) {
    if (total >= m.minUsd) tier = m;
  }
  const nextTier = VAULT_MILESTONES.find((m) => total < m.minUsd) || null;
  const isOverflow = total >= VAULT_CAPACITY_USD;
  const tierBadge =
    vaultsFull >= 2
      ? `Lv.8 无限金库 ×${vaultsFull}`
      : isOverflow
        ? `Lv.7 ${tier.label} · MAX`
        : tier.level > 0
          ? `Lv.${tier.level} ${tier.label}`
          : tier.label;

  const wealth = decomposeWealth(total);
  const noteFace =
    total >= VAULT_CAPACITY_USD
      ? 10000
      : total >= 20000
        ? 1000
        : total >= 1000
          ? 100
          : total >= 100
            ? 10
            : 1;

  return {
    total,
    fill,
    fillPct,
    tier,
    nextTier,
    tierBadge,
    isOverflow,
    vaultsFull,
    overflowPct: Math.round(overflowRatio * 100),
    noteFace,
    wealth,
  };
}

export function ledger(finops) {
  finops ??= {};
  const cents = (x) => (Number.isFinite(+x) ? Math.max(0, Math.round(+x * 100)) : 0);
  const net = cents(finops.totalActualUsd);
  const discount = cents(finops.totalSavedUsd);
  const total = finops.totalWithoutCacheUsd == null ? net + discount : cents(finops.totalWithoutCacheUsd);
  const face = total < 1000 ? 1 : total < 100000 ? 10 : total < 2000000 ? 100 : total < 15000000 ? 1000 : 10000;
  const unit = face * 100;
  return {
    total: total / 100,
    actual: net / 100,
    saved: discount / 100,
    face,
    count: Math.floor(total / unit),
    remainder: (total % unit) / 100,
    metrics: vaultMetrics(total / 100),
  };
}

// ── Procedural Pre-baked 3D Treasure Sprites ────────────────────────────────
const NOTE_PALETTES = {
  1: {
    bg: ['#86d9b3', '#eefbe0', '#96dfc3', '#52bd9f'],
    border: '#14624c',
    seal: '#115d49',
    foil: '#f6d972',
    ink: '#ffe88e',
    tag: '1 USD',
    label: '$1',
  },
  10: {
    bg: ['#7bd2af', '#e8f9cd', '#8adbc4', '#46b59b'],
    border: '#12634e',
    seal: '#116350',
    foil: '#ffe37d',
    ink: '#ffdf7b',
    tag: '10 USD',
    label: '$10',
  },
  100: {
    bg: ['#5dc4b8', '#e6fcf5', '#74d1cf', '#2f8f97'],
    border: '#0d4e58',
    seal: '#0c4855',
    foil: '#ffcf54',
    ink: '#ffe88c',
    tag: '100 USD',
    label: '$100',
  },
  1000: {
    bg: ['#9a8ce0', '#f3eeff', '#c4a7f5', '#6859b8'],
    border: '#3b2574',
    seal: '#2f1c66',
    foil: '#ffe27a',
    ink: '#fff0ad',
    tag: 'PLATINUM',
    label: '$1K',
  },
  10000: {
    bg: ['#282c36', '#4a4130', '#1f232c', '#101319'],
    border: '#eab308',
    seal: '#18140d',
    foil: '#fde047',
    ink: '#fef08a',
    tag: 'SOVEREIGN',
    label: '$10K',
  },
};

function drawNoteFlat(face) {
  const pal = NOTE_PALETTES[face] || NOTE_PALETTES[10];
  const c = bitmap(360, 156);
  const g = c.createLinearGradient(0, 0, 360, 156);
  pal.bg.forEach((col, i) => g.addColorStop(i / 3, col));
  c.fillStyle = g;
  c.fillRect(0, 0, 360, 156);

  c.strokeStyle = pal.border;
  c.lineWidth = 4;
  c.strokeRect(9, 9, 342, 138);
  c.lineWidth = 1.4;
  c.strokeRect(15, 15, 330, 126);

  // Guilloche security lines
  c.strokeStyle = face === 10000 ? 'rgba(250,204,21,0.22)' : 'rgba(40,127,105,0.28)';
  for (let i = 0; i < 36; i++) {
    c.beginPath();
    c.ellipse(180, 78, 132, 24, Math.sin(i * 0.16) * 0.36, 0, tau);
    c.stroke();
  }

  // Center medallion
  c.fillStyle = pal.seal;
  c.beginPath();
  c.ellipse(180, 78, 66, 55, 0, 0, tau);
  c.fill();
  if (face >= 100) {
    c.strokeStyle = pal.foil;
    c.lineWidth = 2.4;
    c.stroke();
  }

  c.textAlign = 'center';
  c.textBaseline = 'middle';
  const cornerText = face >= 1000 ? `${face / 1000}K` : String(face);
  c.fillStyle = face === 10000 ? '#fde047' : pal.seal;
  c.font = 'bold 34px Georgia';
  c.fillText(cornerText, 48, 38);
  c.fillText(cornerText, 312, 118);
  c.font = 'bold 14px monospace';
  c.fillText('TOKEN', 304, 34);
  c.fillText(pal.tag, 60, 122);

  // Embossed edge seals
  for (const edge of [24, 336]) {
    c.strokeStyle = pal.border;
    c.lineWidth = 1.7;
    for (const r of [11, 15, 18]) {
      c.beginPath();
      c.arc(edge, 78, r, 0, tau);
      c.stroke();
    }
    c.fillStyle = pal.border;
    c.fillRect(edge - 3, 74, 6, 8);
  }

  // Metallic security strip
  c.fillStyle = pal.foil;
  c.fillRect(252, 11, 7, 134);
  if (face >= 1000) {
    c.fillStyle = 'rgba(255,255,255,0.55)';
    c.fillRect(254, 11, 2, 134);
  }

  // Subtle folded paper corner
  c.fillStyle = face === 10000 ? '#fef08a' : '#ecfff3';
  c.beginPath();
  c.moveTo(328, 0);
  c.lineTo(360, 31);
  c.lineTo(328, 31);
  c.fill();
  c.fillStyle = 'rgba(2,24,30,0.34)';
  c.beginPath();
  c.moveTo(328, 31);
  c.lineTo(328, 3);
  c.lineTo(319, 36);
  c.lineTo(355, 31);
  c.fill();

  c.fillStyle = pal.ink;
  c.font = face >= 1000 ? 'bold 50px Georgia' : face >= 100 ? 'bold 54px Georgia' : 'bold 66px Georgia';
  c.fillText(pal.label, 180, 80);
  return c.canvas;
}

const noteLib = new Map();
function releaseNoteFace(paper) {
  if (!paper) return;
  for (const img of paper) releaseCanvas(img);
  if (paper.small) for (const img of paper.small) releaseCanvas(img);
  releaseCanvas(paper.flat);
}
function releaseAllVaultCaches() {
  for (const paper of noteLib.values()) releaseNoteFace(paper);
  noteLib.clear();
  if (cachedSprites) {
    releaseCanvas(cachedSprites.brick);
    releaseCanvas(cachedSprites.goldBar);
    releaseCanvas(cachedSprites.diamond);
    for (const img of cachedSprites.coins) releaseCanvas(img);
    cachedSprites = null;
  }
}
function banknotes(face) {
  if (noteLib.has(face)) {
    // Promote the current primary before selecting its companion palette.
    const hit = noteLib.get(face);
    noteLib.delete(face);
    noteLib.set(face, hit);
    return hit;
  }
  if (noteLib.size >= 2) {
    const oldest = noteLib.keys().next().value;
    releaseNoteFace(noteLib.get(oldest));
    noteLib.delete(oldest);
  }
  const source = drawNoteFlat(face);
  const paper = Array.from({ length: 6 }, (_, k) => {
    const c = bitmap(180, 98);
    const phase = (k / 6) * tau;
    for (let i = 0; i < 36; i++) {
      const x = i / 36;
      const angle = x * 5.4 + phase;
      const dy = Math.sin(angle) * 8;
      c.drawImage(source, i * 10, 0, 10, 156, 4 + x * 172, 12 + dy, 5.1, 74);
      c.fillStyle = `rgba(0,22,26,${0.12 + 0.14 * Math.cos(angle)})`;
      c.fillRect(4 + x * 172, 12 + dy, 5.1, 74);
    }
    return c.canvas;
  });
  paper.small = paper.map((img) => {
    const ctx = bitmap(90, 50);
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, 0, 0, 90, 50);
    return ctx.canvas;
  });
  paper.flat = source;
  noteLib.set(face, paper);
  return paper;
}

let cachedSprites = null;
function treasureSprites() {
  if (cachedSprites) return cachedSprites;

  // 1. 3D Banded Cash Brick ($1,000 stack)
  const brick = bitmap(150, 96);
  {
    const c = brick;
    // Drop shadow
    c.fillStyle = 'rgba(0,12,16,0.42)';
    c.beginPath();
    c.ellipse(75, 81, 64, 12, 0, 0, tau);
    c.fill();
    // Stacked paper sides (bottom block)
    const sideL = c.createLinearGradient(12, 46, 138, 76);
    sideL.addColorStop(0, '#c8e6c9');
    sideL.addColorStop(0.5, '#9ec9ab');
    sideL.addColorStop(1, '#689d7e');
    c.fillStyle = sideL;
    c.beginPath();
    c.moveTo(12, 44);
    c.lineTo(138, 44);
    c.lineTo(134, 76);
    c.lineTo(16, 76);
    c.closePath();
    c.fill();
    // Fine page striations
    c.strokeStyle = 'rgba(13,68,54,0.34)';
    c.lineWidth = 1;
    for (let y = 49; y <= 73; y += 4.5) {
      c.beginPath();
      c.moveTo(14, y);
      c.lineTo(136, y);
      c.stroke();
    }
    // Top crisp bill face
    const topG = c.createLinearGradient(12, 16, 138, 46);
    topG.addColorStop(0, '#8fe2bd');
    topG.addColorStop(0.5, '#e8fce4');
    topG.addColorStop(1, '#4db698');
    c.fillStyle = topG;
    c.beginPath();
    c.moveTo(22, 16);
    c.lineTo(128, 16);
    c.lineTo(138, 44);
    c.lineTo(12, 44);
    c.closePath();
    c.fill();
    c.strokeStyle = '#13614d';
    c.lineWidth = 1.8;
    c.stroke();
    // Kraft currency strap wrapping top + front
    const strapTop = c.createLinearGradient(58, 16, 92, 44);
    strapTop.addColorStop(0, '#f59e0b');
    strapTop.addColorStop(0.5, '#fef08a');
    strapTop.addColorStop(1, '#d97706');
    c.fillStyle = strapTop;
    c.beginPath();
    c.moveTo(60, 16);
    c.lineTo(90, 16);
    c.lineTo(92, 44);
    c.lineTo(58, 44);
    c.closePath();
    c.fill();
    c.fillStyle = '#b45309';
    c.fillRect(58, 44, 34, 32);
    c.fillStyle = '#f59e0b';
    c.fillRect(60, 44, 30, 32);
    c.fillStyle = '#451a03';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.font = 'bold 12px Consolas, monospace';
    c.fillText('$1K', 75, 31);
    c.fillStyle = '#fef3c7';
    c.font = 'bold 10px Consolas, monospace';
    c.fillText('10×100', 75, 60);
  }

  // 2. 3D 24K Cast Gold Bullion Bar ($5,000 ingot)
  const goldBar = bitmap(160, 92);
  {
    const c = goldBar;
    c.fillStyle = 'rgba(18,10,0,0.44)';
    c.beginPath();
    c.ellipse(80, 78, 68, 11, 0, 0, tau);
    c.fill();

    // Front trapezoid bevel
    const frontG = c.createLinearGradient(12, 48, 148, 76);
    frontG.addColorStop(0, '#92400e');
    frontG.addColorStop(0.35, '#d97706');
    frontG.addColorStop(0.75, '#b45309');
    frontG.addColorStop(1, '#78350f');
    c.fillStyle = frontG;
    c.beginPath();
    c.moveTo(12, 74);
    c.lineTo(148, 74);
    c.lineTo(136, 46);
    c.lineTo(24, 46);
    c.closePath();
    c.fill();

    // Left bevel
    c.fillStyle = '#a16207';
    c.beginPath();
    c.moveTo(12, 74);
    c.lineTo(24, 46);
    c.lineTo(36, 20);
    c.lineTo(26, 48);
    c.closePath();
    c.fill();

    // Right bright rim bevel
    const rightG = c.createLinearGradient(124, 20, 148, 74);
    rightG.addColorStop(0, '#fde047');
    rightG.addColorStop(1, '#92400e');
    c.fillStyle = rightG;
    c.beginPath();
    c.moveTo(124, 20);
    c.lineTo(136, 46);
    c.lineTo(148, 74);
    c.lineTo(134, 46);
    c.closePath();
    c.fill();

    // Brushed metallic top face
    const topG = c.createLinearGradient(24, 18, 136, 48);
    topG.addColorStop(0, '#fef9c3');
    topG.addColorStop(0.28, '#fde047');
    topG.addColorStop(0.55, '#f59e0b');
    topG.addColorStop(0.82, '#fef08a');
    topG.addColorStop(1, '#d97706');
    c.fillStyle = topG;
    c.beginPath();
    c.moveTo(36, 20);
    c.lineTo(124, 20);
    c.lineTo(136, 46);
    c.lineTo(24, 46);
    c.closePath();
    c.fill();

    // Specular ridge
    c.strokeStyle = 'rgba(255,253,230,0.85)';
    c.lineWidth = 1.6;
    c.beginPath();
    c.moveTo(36, 20);
    c.lineTo(124, 20);
    c.lineTo(136, 46);
    c.stroke();

    // Stamped bullion mark
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.font = '900 13px Georgia, serif';
    c.fillStyle = 'rgba(120,53,15,0.72)';
    c.fillText('999.9 GOLD', 80, 34);
    c.fillStyle = 'rgba(254,249,195,0.68)';
    c.font = 'bold 10px Consolas, monospace';
    c.fillText('$5,000', 80, 61);
  }

  // 3. 3D Faceted Star Diamond ($25,000 prism)
  const diamond = bitmap(108, 108);
  {
    const c = diamond;
    const cx = 54, cy = 54;
    glow(c, cx, cy, 46, '#38bdf8', 0.42);
    // Crown & pavilion facets
    const facets = [
      [[cx, 12], [cx + 26, 36], [cx, 38], '#e0f2fe'],
      [[cx, 12], [cx, 38], [cx - 26, 36], '#bae6fd'],
      [[cx - 26, 36], [cx - 38, 48], [cx - 16, 48], '#7dd3fc'],
      [[cx + 26, 36], [cx + 16, 48], [cx + 38, 48], '#c4b5fd'],
      [[cx - 26, 36], [cx, 38], [cx - 16, 48], '#f8fafc'],
      [[cx + 26, 36], [cx + 16, 48], [cx, 38], '#a5f3fc'],
      [[cx - 16, 48], [cx + 16, 48], [cx, 38], '#ffffff'],
      // Lower pavilion
      [[cx - 38, 48], [cx - 16, 48], [cx, 96], '#0284c7'],
      [[cx - 16, 48], [cx + 16, 48], [cx, 96], '#38bdf8'],
      [[cx + 16, 48], [cx + 38, 48], [cx, 96], '#6366f1'],
    ];
    for (const [p1, p2, p3, col] of facets) {
      c.fillStyle = col;
      c.beginPath();
      c.moveTo(p1[0], p1[1]);
      c.lineTo(p2[0], p2[1]);
      c.lineTo(p3[0], p3[1]);
      c.closePath();
      c.fill();
      c.strokeStyle = 'rgba(255,255,255,0.45)';
      c.lineWidth = 0.8;
      c.stroke();
    }
    // Star glint
    c.strokeStyle = '#ffffff';
    c.lineWidth = 1.6;
    c.beginPath();
    c.moveTo(cx - 14, 34);
    c.lineTo(cx + 14, 34);
    c.moveTo(cx, 20);
    c.lineTo(cx, 48);
    c.stroke();
  }

  // 4. 8-frame spinning 3D Gold Coin sprites
  const coins = Array.from({ length: 8 }, (_, k) => {
    const c = bitmap(64, 64);
    const angle = (k / 8) * Math.PI;
    const rx = Math.max(4, Math.abs(Math.cos(angle)) * 24);
    const thickness = Math.sin(angle) * 5;
    c.save();
    c.translate(32, 32);
    // Rim edge
    c.fillStyle = '#b45309';
    c.beginPath();
    c.ellipse(thickness * 0.7, 0, rx, 24, 0, 0, tau);
    c.fill();
    // Face
    const cg = c.createLinearGradient(-rx, -24, rx, 24);
    cg.addColorStop(0, '#fef9c3');
    cg.addColorStop(0.4, '#facc15');
    cg.addColorStop(0.8, '#d97706');
    cg.addColorStop(1, '#fef08a');
    c.fillStyle = cg;
    c.beginPath();
    c.ellipse(0, 0, rx, 24, 0, 0, tau);
    c.fill();
    c.strokeStyle = '#92400e';
    c.lineWidth = 1.6;
    c.stroke();
    if (rx > 9) {
      c.save();
      c.scale(rx / 24, 1);
      c.strokeStyle = 'rgba(255,251,200,0.7)';
      c.lineWidth = 1.4;
      c.beginPath();
      c.arc(0, 0, 18, 0, tau);
      c.stroke();
      c.fillStyle = '#92400e';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.font = '900 22px Georgia';
      c.fillText('$', 1, 2);
      c.fillStyle = '#fef9c3';
      c.fillText('$', 0, 0);
      c.restore();
    }
    c.restore();
    return c.canvas;
  });

  cachedSprites = {
    brick: brick.canvas,
    goldBar: goldBar.canvas,
    diamond: diamond.canvas,
    coins,
  };
  return cachedSprites;
}

// ── Vault Chamber Architecture (Cached per canvas size) ─────────────────────
function chamber(w, h) {
  const c = bitmap(w, h);
  const rng = random(815);
  c.fillStyle = '#04111c';
  c.fillRect(0, 0, w, h);

  // Perspective vault chamber sidewalls & ceiling ribs
  const wallG = c.createLinearGradient(0, 0, w, 0);
  wallG.addColorStop(0, '#020b12');
  wallG.addColorStop(0.14, '#07202c');
  wallG.addColorStop(0.5, '#051926');
  wallG.addColorStop(0.86, '#07202c');
  wallG.addColorStop(1, '#020b12');
  c.fillStyle = wallG;
  c.fillRect(0, 0, w, h);

  const x = w * 0.5;
  const y = h * 0.45;
  glow(c, x, y, h * 0.85, '#0a786e', 0.82);

  // Subtle architectural vault corner seams & ceiling beams
  c.save();
  c.strokeStyle = 'rgba(110,231,183,0.08)';
  c.lineWidth = 1.2;
  c.beginPath();
  c.moveTo(0, 0);
  c.lineTo(w * 0.14, h * 0.14);
  c.lineTo(w * 0.86, h * 0.14);
  c.lineTo(w, 0);
  c.moveTo(w * 0.14, h * 0.14);
  c.lineTo(w * 0.14, h * 0.9);
  c.moveTo(w * 0.86, h * 0.14);
  c.lineTo(w * 0.86, h * 0.9);
  c.stroke();
  c.restore();

  // Central mechanical bank vault door
  c.save();
  c.translate(x, y);
  const rim = c.createLinearGradient(-h * 0.32, -h * 0.4, h * 0.32, h * 0.4);
  ['#122731', '#60a69c', '#123339', '#03171f', '#3d8279', '#102b38'].forEach((v, i) => rim.addColorStop(i / 5, v));
  c.lineWidth = h * 0.047;
  c.strokeStyle = rim;
  c.beginPath();
  c.arc(0, 0, h * 0.415, 0, tau);
  c.stroke();
  for (let k = 0; k < 12; k++) {
    c.rotate(tau / 12);
    c.fillStyle = '#02111c';
    c.beginPath();
    c.arc(0, h * 0.415, h * 0.014, 0, tau);
    c.fill();
    c.fillStyle = rim;
    c.beginPath();
    c.arc(-0.7, h * 0.415 - 1, h * 0.011, 0, tau);
    c.fill();
    c.fillStyle = '#b1f5cd9c';
    c.fillRect(-1, h * 0.406, 2, h * 0.006);
  }
  for (let i = 0; i < 66; i++) {
    c.rotate(tau / 66);
    const r = h * (0.14 + rng() * 0.29);
    c.fillStyle = i % 5 ? '#37cabb13' : '#ffdf8744';
    c.fillRect(-0.6, r, 1.3, h * rng() * 0.84);
  }
  for (let j = 0; j < 5; j++) {
    c.beginPath();
    c.arc(0, 0, h * (0.29 + j * 0.026), 0, tau);
    c.lineWidth = j === 2 ? 6 : 1;
    c.strokeStyle = j % 2 ? '#90ffed66' : '#0f484d';
    c.stroke();
  }
  for (let i = 0; i < 80; i++) {
    c.rotate(tau / 80);
    c.fillStyle = i % 4 ? '#99ffef5a' : '#ffeab2a0';
    c.fillRect(-1, h * 0.36, i % 4 ? 1 : 3, h * (i % 4 ? 0.014 : 0.032));
  }
  c.restore();

  glow(c, x, y, h * 0.35, '#ffe699', 0.46);
  for (let i = 0; i < 120; i++) glow(c, w * rng(), h * rng(), 1 + rng() * 2.8, '#ffe796', 0.82);

  // Subtle etched glass fill-height gauge along right vault edge
  c.save();
  c.font = '700 9px Consolas, monospace';
  c.textAlign = 'right';
  c.textBaseline = 'middle';
  for (const pct of [25, 50, 75, 100]) {
    const gy = h * (0.98 - (pct / 100) * 0.91);
    c.strokeStyle = pct === 100 ? 'rgba(251,191,36,0.45)' : 'rgba(148,242,226,0.22)';
    c.lineWidth = pct === 100 ? 1.4 : 1;
    c.beginPath();
    c.moveTo(w - 18, gy);
    c.lineTo(w - 5, gy);
    c.stroke();
    c.fillStyle = pct === 100 ? 'rgba(253,224,71,0.68)' : 'rgba(148,242,226,0.38)';
    c.fillText(`${pct}%`, w - 21, gy);
  }
  c.restore();

  const shade = c.createLinearGradient(0, h * 0.68, 0, h);
  shade.addColorStop(0, '#02111c00');
  shade.addColorStop(1, '#02111c');
  c.fillStyle = shade;
  c.fillRect(0, 0, w, h);
  return c.canvas;
}

function medallion(c, w, h, intensity = 1) {
  const x = w / 2;
  const y = h * 0.45;
  const r = Math.min(w, h) * 0.165;
  c.save();
  c.translate(x, y);
  c.globalCompositeOperation = 'lighter';
  glow(c, 0, 0, r * (2.1 + 0.45 * (intensity - 1)), '#f99921', Math.min(0.95, 0.72 * intensity));
  glow(c, 0, 0, r * 1.45, '#ffd058', Math.min(0.95, 0.69 * intensity));
  c.globalCompositeOperation = 'source-over';
  const gold = c.createLinearGradient(-r, -r, r, r);
  ['#a74d07', '#fff8bc', '#f7c344', '#8c3e09', '#ffcf52', '#fffac3', '#a45108'].forEach((v, i) => gold.addColorStop(i / 6, v));
  c.save();
  c.transform(0.97, 0, -0.08, 1, 0, 0);
  c.fillStyle = '#9f4e16';
  c.beginPath();
  c.arc(r * 0.092, r * 0.045, r, 0, tau);
  c.fill();
  for (let i = 0; i < 32; i++) {
    const a = i * 0.081 - 1.17;
    c.strokeStyle = i % 2 ? '#ffcd64' : '#dc7126';
    c.lineWidth = r * 0.027;
    c.beginPath();
    c.moveTo(r * 0.98 * Math.cos(a), r * 0.98 * Math.sin(a));
    c.lineTo(r * (Math.cos(a) + 0.09), r * (Math.sin(a) + 0.04));
    c.stroke();
  }
  c.fillStyle = gold;
  c.beginPath();
  c.arc(0, 0, r, 0, tau);
  c.fill();
  c.fillStyle = '#924310';
  c.beginPath();
  c.arc(0, 0, r * 0.91, 0, tau);
  c.fill();
  c.strokeStyle = gold;
  c.lineWidth = r * 0.07;
  c.setLineDash([r * 0.029, r * 0.046]);
  c.beginPath();
  c.arc(0, 0, r * 0.85, 0, tau);
  c.stroke();
  c.setLineDash([]);
  const g = c.createRadialGradient(-r * 0.29, -r * 0.3, 2, 0, 0, r);
  g.addColorStop(0, '#ffdf70');
  g.addColorStop(0.72, '#dc8118');
  g.addColorStop(1, '#914109');
  c.fillStyle = g;
  c.beginPath();
  c.arc(0, 0, r * 0.774, 0, tau);
  c.fill();
  c.lineWidth = r * 0.028;
  c.stroke();
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.font = `900 ${r * 1.32}px Georgia`;
  c.fillStyle = '#8a3b0b';
  c.fillText('$', 1, r * 0.13);
  c.fillStyle = '#fff3a2';
  c.fillText('$', 0, r * 0.06);
  c.strokeStyle = '#fff8beaf';
  c.lineWidth = 1.5;
  c.beginPath();
  c.arc(0, 0, r * 0.71, 3.21, 4.79);
  c.stroke();
  c.restore();
  c.restore();
}

function drawSprite(c, img, x, y, size, a, tilt = 1, skew = 0) {
  const sn = (Math.sin(a) * size) / img.width;
  const cs = (Math.cos(a) * size) / img.width;
  c.setTransform(cs, sn, -sn * tilt + cs * skew, cs * tilt + sn * skew, x, y);
  c.drawImage(img, -img.width / 2, -img.height / 2);
}

// Compute the packed pile contour height fraction [0..1.08] at normalized horizontal position u in [0..1]
function pileHeightAt(u, fill) {
  if (fill <= 0.02) return 0;
  const edge = Math.abs(u - 0.5) * 2; // 0 at center, 1 at side walls
  // Mid stages bank higher on the walls so the central vault medallion shines through;
  // past 72% fill the valley rapidly closes until 100% fills floor-to-ceiling edge-to-edge!
  const valleyWeight = Math.max(0, 1 - Math.max(0, (fill - 0.68) / 0.30));
  const bankBoost = (0.14 * edge * edge + 0.026 * Math.cos(u * 19)) * valleyWeight * Math.min(1, fill * 2.4);
  const centerBase = fill >= 0.99 ? 1.07 : fill * 0.93 + Math.max(0, fill - 0.78) * 0.65;
  return Math.min(1.08, Math.max(0.03, centerBase - 0.09 * valleyWeight * (1 - edge * edge) + bankBoost));
}

// Procedural glass fracture network for Lv.7 MAX OVERFLOW climax
function buildCrackWeb(w, h) {
  const rng = random(909);
  const cx = w * 0.54;
  const cy = h * 0.47;
  const rays = [];
  const mainCount = 11;
  for (let i = 0; i < mainCount; i++) {
    const baseA = (i / mainCount) * tau + (rng() - 0.5) * 0.25;
    const len = Math.max(w, h) * (0.42 + rng() * 0.34);
    const pts = [[cx, cy]];
    let px = cx;
    let py = cy;
    let a = baseA;
    const segs = 7;
    for (let s = 1; s <= segs; s++) {
      const step = len / segs;
      a += (rng() - 0.5) * 0.34;
      px += Math.cos(a) * step;
      py += Math.sin(a) * step;
      pts.push([px, py]);
      if (s >= 2 && s <= 5 && rng() > 0.38) {
        // Fork branch
        const ba = a + (rng() > 0.5 ? 1 : -1) * (0.35 + rng() * 0.45);
        const blen = step * (0.9 + rng() * 1.1);
        const bmid = [px + Math.cos(ba) * blen * 0.55, py + Math.sin(ba) * blen * 0.55];
        const bend = [bmid[0] + Math.cos(ba + (rng() - 0.5) * 0.4) * blen * 0.5, bmid[1] + Math.sin(ba + (rng() - 0.5) * 0.4) * blen * 0.5];
        rays.push({ pts: [[px, py], bmid, bend], startAt: s / segs, weight: 0.7 });
      }
    }
    rays.push({ pts, startAt: 0, weight: 1.25 });
  }
  return { cx, cy, rays };
}

function drawCracks(c, web, progress, alpha) {
  if (progress <= 0 || alpha <= 0) return;
  c.save();
  c.lineCap = 'round';
  c.lineJoin = 'round';
  // Volumetric golden burst from epicenter
  c.globalCompositeOperation = 'lighter';
  glow(c, web.cx, web.cy, 90 + progress * 240, '#fde047', 0.45 * progress * alpha);
  glow(c, web.cx, web.cy, 42 + progress * 90, '#ffffff', 0.42 * progress * alpha);

  // Concentric stress rings near impact point
  for (const r of [24, 54, 96]) {
    if (progress < r / 140) continue;
    c.strokeStyle = `rgba(254,249,195,${0.48 * alpha})`;
    c.lineWidth = 1.1;
    c.beginPath();
    c.arc(web.cx, web.cy, r, 0, tau);
    c.stroke();
  }

  for (const ray of web.rays) {
    const localP = (progress - ray.startAt * 0.55) / Math.max(0.2, 1 - ray.startAt * 0.55);
    if (localP <= 0) continue;
    const clamped = Math.min(1, localP);
    const totalSegs = ray.pts.length - 1;
    const drawSegs = clamped * totalSegs;

    const tracePath = () => {
      c.beginPath();
      c.moveTo(ray.pts[0][0], ray.pts[0][1]);
      for (let i = 0; i < totalSegs; i++) {
        if (drawSegs <= i) break;
        const frac = Math.min(1, drawSegs - i);
        const [x0, y0] = ray.pts[i];
        const [x1, y1] = ray.pts[i + 1];
        c.lineTo(x0 + (x1 - x0) * frac, y0 + (y1 - y0) * frac);
      }
    };

    // Molten golden refraction glow behind fracture
    tracePath();
    c.strokeStyle = `rgba(251,191,36,${0.62 * alpha})`;
    c.lineWidth = ray.weight * 4.2;
    c.stroke();

    // Crisp bright glass fracture core
    tracePath();
    c.strokeStyle = `rgba(255,255,255,${0.92 * alpha})`;
    c.lineWidth = ray.weight * 1.45;
    c.stroke();
  }
  c.restore();
}

// Compose cached backdrop + packed physical treasure pile + parallax rain sheets for a given wealth state
function composeVault(w, h, vm, chamberCanvas) {
  const bg = bitmap(w, h);
  bg.drawImage(chamberCanvas, 0, 0);

  const { total, fill, noteFace, isOverflow } = vm;
  const rng = random(321 + Math.round(fill * 97));
  const scale = Math.min(1.5, Math.sqrt((w * h) / 300000));
  const sprites = treasureSprites();

  // Select bill palette mix appropriate for tier
  const primaryBills = banknotes(noteFace);
  const secondaryFace = noteFace === 10000 ? 1000 : noteFace === 1000 ? 100 : noteFace === 100 ? 10 : noteFace;
  const secondaryBills = banknotes(secondaryFace);

  // Medallion behind rising pile (extra radiant when approaching/at full capacity)
  if (total >= 1) {
    medallion(bg, w, h, 1 + fill * 0.55 + (isOverflow ? 0.45 : 0));
  }

  // Vignette over chamber before piling so treasure pops in foreground
  const mask = bg.createRadialGradient(w * 0.5, h * 0.45, h * 0.18, w * 0.5, h * 0.45, h * 0.85);
  mask.addColorStop(0, '#01192700');
  mask.addColorStop(1, '#041121b2');
  bg.fillStyle = mask;
  bg.fillRect(0, 0, w, h);

  const glints = [];

  if (total >= 1 && fill > 0.02) {
    // 1. Dense Banknote Foundation filling truly from 0% up to 100% of chamber height!
    const billCount = Math.round(
      total < 10
        ? Math.min(8, total)
        : Math.min(1650, 26 + Math.pow(fill, 1.38) * 1620)
    );

    for (let i = 0; i < billCount; i++) {
      const z = (i + 0.5) / Math.max(1, billCount); // 0 back/deep -> 1 front/surface
      const u = rng();
      const x = u * w;
      const hFrac = pileHeightAt(u, fill);
      // Fill vertically across the whole occupied band (dense near bottom, cresting to hFrac)
      const depthBias = fill > 0.82 ? Math.pow(rng(), 0.72) : rng() * (0.64 + 0.36 * z);
      const y = h * (1.03 - hFrac * depthBias);
      bg.globalAlpha = 0.56 + 0.44 * z;
      const usePrimary = z > 0.32 || rng() > 0.45;
      const bank = usePrimary ? primaryBills : secondaryBills;
      drawSprite(
        bg,
        bank.small[i % bank.small.length],
        x,
        y,
        (36 + z * 58) * scale,
        (rng() - 0.5) * 1.45,
        0.42 + 0.46 * rng()
      );
    }

    // 2. 3D Banded Cash Bricks (Lv.3+, $1,000+)
    if (total >= 1000) {
      const brickT = Math.min(1, Math.max(0, (fill - 0.20) / 0.75));
      const brickCount = Math.round(6 + brickT * 92);
      for (let i = 0; i < brickCount; i++) {
        const z = (i + 0.5) / brickCount;
        const u = 0.04 + rng() * 0.92;
        const hFrac = pileHeightAt(u, fill);
        const y = h * (1.01 - hFrac * (0.12 + 0.84 * rng()) * (0.62 + 0.38 * z));
        bg.globalAlpha = 0.76 + 0.24 * z;
        drawSprite(
          bg,
          sprites.brick,
          u * w,
          y,
          (48 + z * 42) * scale,
          (rng() - 0.5) * 0.48,
          0.86 + 0.14 * rng()
        );
      }
    }

    // 3. 3D 24K Cast Gold Bullion Bars (Lv.4+, $5,000+)
    if (total >= 5000) {
      const goldT = Math.min(1, Math.max(0, (fill - 0.35) / 0.65));
      const barCount = Math.round(5 + goldT * 88);
      for (let i = 0; i < barCount; i++) {
        const z = (i + 0.5) / barCount;
        const u = 0.04 + rng() * 0.92;
        const hFrac = pileHeightAt(u, fill);
        const y = h * (1.01 - hFrac * (0.14 + 0.84 * rng()) * (0.65 + 0.35 * z));
        bg.globalAlpha = 0.84 + 0.16 * z;
        const sz = (50 + z * 46) * scale;
        drawSprite(bg, sprites.goldBar, u * w, y, sz, (rng() - 0.5) * 0.56, 0.88 + 0.12 * rng());
        if (z > 0.65 && glints.length < 28) {
          glints.push({ x: u * w, y: y - sz * 0.12, phase: rng() * tau, color: '#fef9c3', size: 6 + rng() * 7 });
        }
      }
    }

    // 4. 3D Faceted Star Diamonds (Lv.6+, $60,000+)
    if (total >= 60000) {
      const diaT = Math.min(1, Math.max(0, (fill - 0.74) / 0.26));
      const diaCount = Math.round(7 + diaT * 36);
      for (let i = 0; i < diaCount; i++) {
        const z = (i + 0.5) / diaCount;
        const u = 0.05 + rng() * 0.9;
        const hFrac = pileHeightAt(u, fill);
        const y = h * (1.0 - hFrac * (0.28 + 0.70 * rng()));
        bg.globalAlpha = 0.9 + 0.1 * z;
        const sz = (30 + z * 34) * scale;
        drawSprite(bg, sprites.diamond, u * w, y, sz, (rng() - 0.5) * 0.9, 0.95);
        glints.push({ x: u * w, y: y - sz * 0.15, phase: rng() * tau, color: '#e0f2fe', size: 9 + rng() * 9 });
      }
    }

    // 5. Armored Observation Glass Squeeze Layer (fill >= 0.48 -> flattened bills pressed directly onto glass!)
    if (fill >= 0.48) {
      const pressT = Math.min(1, (fill - 0.48) / 0.52);
      const pressCount = Math.round(4 + pressT * 30);
      for (let i = 0; i < pressCount; i++) {
        const u = rng();
        const hFrac = pileHeightAt(u, fill);
        // Concentrate pressed bills near bottom & side glass edges first, covering full glass at 100%!
        const yMin = Math.max(0.03, 1.0 - hFrac * 0.96);
        const y = h * (yMin + rng() * (1.02 - yMin));
        const bank = i % 3 === 0 ? secondaryBills : primaryBills;
        bg.globalAlpha = 0.78 + 0.20 * pressT;
        drawSprite(bg, bank.flat, u * w, y, (82 + rng() * 54) * scale, (rng() - 0.5) * 1.15, 0.98);
      }

      // Subtle diagonal armored glass specular sheen proving the treasure is behind/pressed against thick glass
      bg.resetTransform();
      bg.globalAlpha = 1;
      const glassG = bg.createLinearGradient(0, 0, w * 0.7, h);
      glassG.addColorStop(0, `rgba(210,248,255,${0.04 + pressT * 0.06})`);
      glassG.addColorStop(0.28, 'rgba(210,248,255,0)');
      glassG.addColorStop(0.52, `rgba(255,248,220,${0.03 + pressT * 0.05})`);
      glassG.addColorStop(0.68, 'rgba(255,255,255,0)');
      glassG.addColorStop(1, `rgba(10,30,42,${0.12 + pressT * 0.14})`);
      bg.fillStyle = glassG;
      bg.fillRect(0, 0, w, h);
    }
  }

  bg.resetTransform();
  bg.globalAlpha = 1;

  // Zero-VRAM background rain particles drawn directly from cached small bill sprites (saves ~6 MB offscreen layers)
  const bgRainCount = total < 1 ? 0 : Math.min(52, Math.round(12 + fill * 40));
  const bgRain = Array.from({ length: bgRainCount }, (_, i) => {
    const depth = i & 1;
    return {
      x: rng(),
      y: rng(),
      depth,
      speed: 0.08 + depth * 0.07 + rng() * 0.04,
      size: scale * (16 + depth * 10 + rng() * 17),
      angle: (rng() - 0.5) * 2.6,
      spin: (rng() - 0.5) * 0.5,
      tilt: 0.28 + rng() * 0.68,
      alpha: (0.28 + 0.52 * rng()) * (0.55 + depth * 0.22) * (isOverflow ? 0.52 : 1),
      usePrimary: i % 3 !== 0,
      frame: i % 6,
      phase: rng() * tau,
    };
  });

  // Foreground animated hero particles (bills + spinning coins + diamonds)
  const liveCount = total < 1 ? 0 : Math.min(54, Math.max(total < 10 ? Math.floor(total) : 12, Math.round(14 + fill * 40)));
  const notes = Array.from({ length: liveCount }, (_, i) => {
    const z = (i + 0.5) / Math.max(1, liveCount);
    const kind =
      total >= 60000 && i % 9 === 0
        ? 'diamond'
        : total >= 5000 && i % 4 === 0
          ? 'coin'
          : 'bill';
    return {
      kind,
      z,
      phase: tau * rng(),
      x: rng(),
      y: rng(),
      speed: 0.075 + rng() * 0.085 + 0.09 * z,
      size: (kind === 'coin' ? 18 + z * 24 : kind === 'diamond' ? 22 + z * 26 : 34 + z * z * 94) * scale,
      spin: rng() * 1.85 - 0.925,
      angle: i * 2.399963,
      rate: 0.86 + rng() * 0.95,
      usePrimary: i % 3 !== 0,
    };
  });

  // Pre-seeded radial breakout projectiles for Lv.7 MAX OVERFLOW climax
  const breakout = Array.from({ length: 54 }, (_, i) => {
    const ang = (i / 54) * tau + (rng() - 0.5) * 0.28;
    const kind =
      i % 7 === 0
        ? 'bar'
        : i % 5 === 0
          ? 'diamond'
          : i % 3 === 0
            ? 'coin'
            : i % 6 === 1
              ? 'shard'
              : 'bill';
    return {
      kind,
      ang,
      speed: 0.42 + rng() * 0.88,
      delay: rng() * 0.28,
      spin: (rng() - 0.5) * 6.5,
      size: (kind === 'bar' ? 56 : kind === 'bill' ? 68 : kind === 'diamond' ? 38 : kind === 'coin' ? 28 : 22) * scale,
      phase: rng() * tau,
    };
  });

  return {
    bg: bg.canvas,
    bgRain,
    notes,
    glints,
    breakout,
    primaryBills,
    secondaryBills,
    sprites,
    cracks: isOverflow ? buildCrackWeb(w, h) : null,
    fillKey: `${vm.tier.level}:${Math.round(fill * 28)}:${isOverflow ? 1 : 0}`,
  };
}

// ── Interactive Cash Vault Stage Binding ────────────────────────────────────
export function bindCashCannonStage(scope, data) {
  const stage = scope?.querySelector('[data-cash-vault]');
  if (!stage) return;
  const canvas = stage.querySelector('canvas');
  const c = canvas.getContext('2d', { alpha: false });

  const realTotal = ledger(data.finops).total;
  const realFill = Math.max(0.04, usdToFill(realTotal));
  const reachedMilestones = VAULT_MILESTONES.filter((m) => realTotal >= m.minUsd);
  let progress = 1; // 0..1 across [0 .. realTotal]
  let activeTotal = realTotal;
  let replaying = false;
  let scrubbing = false;
  let replayElapsed = 0;
  const REPLAY_DURATION = 5.6;

  // UI elements inside the vault card
  const sec = stage.closest('section') || stage.parentElement;
  const tierEl = stage.querySelector('[data-vault-tier]');
  const fillBarEl = stage.querySelector('[data-vault-fillbar]');
  const billPill = stage.querySelector('[data-vault-breakdown]');
  const replayBanner = stage.querySelector('[data-vault-replay-banner]');
  const replayBtn = stage.querySelector('[data-vault-replay]');
  const resetBtn = sec?.querySelector('[data-vault-reset]');
  const scrubber = sec?.querySelector('[data-vault-scrubber]');
  const milestoneBtns = [...(sec?.querySelectorAll('[data-vault-milestone]') || [])];
  const railStatus = sec?.querySelector('[data-vault-rail-label]');

  const progressToUsd = (p) => {
    const clamped = Math.max(0, Math.min(1, p));
    if (clamped >= 0.998) return realTotal;
    if (clamped <= 0.002) return 0;
    return Math.min(realTotal, fillToUsd(clamped * realFill));
  };

  const usdToProgress = (u) => {
    if (realTotal <= 0) return 1;
    if (u >= realTotal) return 1;
    if (u <= 0) return 0;
    return Math.max(0, Math.min(1, usdToFill(u) / Math.max(0.001, realFill)));
  };

  const syncHud = (vm) => {
    const isHistory = progress < 0.995 && realTotal >= 1;
    if (tierEl) {
      tierEl.textContent = `${vm.tierBadge} · 填舱 ${vm.fillPct}%`;
      tierEl.style.setProperty('--tier-col', vm.tier.color);
      tierEl.classList.toggle('is-overflow', vm.isOverflow);
      tierEl.classList.toggle('is-critical', vm.fill >= 0.78 && !vm.isOverflow);
    }
    if (fillBarEl) {
      fillBarEl.style.width = `${Math.max(vm.total > 0 ? 3 : 0, vm.fillPct)}%`;
      fillBarEl.style.background = vm.isOverflow
        ? 'linear-gradient(90deg,#f59e0b,#fde047,#fffbeb)'
        : vm.fill >= 0.78
          ? 'linear-gradient(90deg,#38bdf8,#fbbf24)'
          : `linear-gradient(90deg,#10b981,${vm.tier.color})`;
    }
    if (billPill) {
      const prefix = vm.vaultsFull >= 2 ? `已塞满 ${vm.vaultsFull} 座金库 (+${vm.overflowPct}%) · ` : '';
      billPill.textContent = `${prefix}${vm.wealth.summaryText}`;
    }
    if (replayBanner) {
      replayBanner.hidden = !replaying && !isHistory;
      if (replaying) {
        replayBanner.textContent = `堆金演出 · ${usd(vm.total)}`;
      } else if (isHistory) {
        replayBanner.textContent = `历史刻度 · ${usd(vm.total)}`;
      }
    }
    if (resetBtn) resetBtn.hidden = !isHistory && !replaying;
    if (replayBtn) {
      if(replayBtn.classList.contains('is-active')!==replaying)replayBtn.textContent = replaying ? '⏹ 暂停演出' : '▶ 演出堆金';
      replayBtn.classList.toggle('is-active', replaying);
    }
    if (scrubber && !scrubbing) {
      const sv = Math.round(progress * 1000);
      scrubber.value = String(sv);
      scrubber.style.setProperty('--vault-scrub-pct', `${(progress * 100).toFixed(1)}%`);
    }
    if (railStatus) {
      if (vm.vaultsFull >= 2) {
        railStatus.textContent = `满舱 ×${vm.vaultsFull} · 第 ${vm.vaultsFull + 1} 座 ${vm.overflowPct}%`;
      } else if (vm.isOverflow) {
        railStatus.textContent = '100% 满舱 · 破壁金潮演出中（点击画布立即引爆）';
      } else if (isHistory || replaying) {
        railStatus.textContent = `当前刻度 ${usd(vm.total)} / 实有 ${usd(realTotal)}`;
      } else if (reachedMilestones.length > 0) {
        railStatus.textContent = `已解锁 ${reachedMilestones.length} 阶形态 · 继续积累探索更高阶`;
      } else {
        railStatus.textContent = '累计满 $1 开启第一阶形态';
      }
    }
    milestoneBtns.forEach((btn) => {
      const mUsd = Number(btn.getAttribute('data-vault-milestone') || 0);
      const active = vm.tier.minUsd === mUsd && vm.total >= 1;
      btn.classList.toggle('is-current', active);
    });
  };

  let t = 0;
  let climaxClock = 0; // 0..10s cinematic cycle when fill >= 1.0
  let chamberCache = null, cachedMetrics, hudAge=0;
  let base = null;
  let px = 0;
  let py = 0;
  const bursts = []; // interactive click bursts

  const spawnBurst = (nx, ny, vm) => {
    const sprites = treasureSprites();
    const bills = banknotes(vm.noteFace);
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * tau + (Math.random() - 0.5) * 0.4;
      const sp = 0.25 + Math.random() * 0.55;
      const kind =
        vm.total >= 60000 && i % 5 === 0
          ? 'diamond'
          : vm.total >= 5000 && i % 3 === 0
            ? 'coin'
            : 'bill';
      bursts.push({
        x: nx,
        y: ny,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 0.28,
        life: 0,
        maxLife: 1.05 + Math.random() * 0.55,
        spin: (Math.random() - 0.5) * 8,
        angle: Math.random() * tau,
        kind,
        img: kind === 'coin' ? sprites.coins[i % 8] : kind === 'diamond' ? sprites.diamond : bills.small[i % bills.small.length],
        size: kind === 'bill' ? 42 + Math.random() * 28 : 24 + Math.random() * 16,
      });
    }
  };

  let lastHudKey = '';
  const freePile = () => {
    if (!base) return;
    releaseCanvas(base.bg);
    base = null;
  };
  const evictVault = () => {
    chamberCache = releaseCanvas(chamberCache);
    freePile();
    bursts.length = 0;
    releaseAllVaultCaches();
  };
  const { on, redraw, activate } = scene(canvas, (w, h, dt, reduce) => {
    if (!reduce) t += dt;
    if (replaying) {
        replayElapsed += dt;
        const p = Math.min(1, replayElapsed / REPLAY_DURATION);
        // Smooth ease-in-out from 2% -> 100% of user's real achieved fill
        const eased = 0.02 + 0.98 * (p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2);
        progress = p >= 1 ? 1 : eased;
        activeTotal = progressToUsd(progress);
        if (p >= 1) {
          replaying = false;
          activeTotal = realTotal;
          progress = 1;
          if (realTotal >= VAULT_CAPACITY_USD) climaxClock = 3.2;
        }
    }

    if(!cachedMetrics||cachedMetrics.total!==activeTotal)cachedMetrics=vaultMetrics(activeTotal);
    const vm=cachedMetrics;
    const hudKey = `${vm.tierBadge}:${vm.fillPct}:${Math.round(vm.total)}:${Math.round(progress * 100)}:${replaying}`;
    hudAge+=dt;
    if (hudKey !== lastHudKey && (!replaying||hudAge>=.06)) {
      hudAge=0;
      lastHudKey = hudKey;
      syncHud(vm);
    }

    // Coarser bucket during active scrubbing/replay for buttery 60fps, fine bucket when settled
    const bucketRes = replaying || scrubbing ? 18 : 28;
    const wantedKey = `${vm.tier.level}:${Math.round(vm.fill * bucketRes)}:${vm.isOverflow ? 1 : 0}`;
    if (!base || base.bg.width !== w || base.bg.height !== h || base.fillKey !== wantedKey) {
      if (!chamberCache || chamberCache.width !== w || chamberCache.height !== h) {
        releaseCanvas(chamberCache);
        chamberCache = chamber(w, h);
      }
      freePile();
      base = composeVault(w, h, vm, chamberCache);
      base.fillKey = wantedKey;
    }
    // Release intermediate chamber backdrop once settled so only base.bg stays resident (~2.4 MB saved)
    if (!replaying && !scrubbing && chamberCache) {
      chamberCache = releaseCanvas(chamberCache);
    }

    if (vm.isOverflow && !reduce) {
      climaxClock = (climaxClock + dt) % 10.0;
    } else if (!vm.isOverflow) {
      climaxClock = 0;
    }

    // Camera micro-tremor during critical pressure & breakout impact
    let shakeX = 0;
    let shakeY = 0;
    if (!reduce && vm.fill >= 0.80) {
      let amp = vm.isOverflow ? 1.4 : (vm.fill - 0.80) * 3.5;
      if (vm.isOverflow) {
        if (climaxClock >= 3.2 && climaxClock < 5.0) amp = 1.6 + ((climaxClock - 3.2) / 1.8) * 3.6;
        else if (climaxClock >= 5.0 && climaxClock < 5.65) amp = (1 - (climaxClock - 5.0) / 0.65) * 9.5;
        else if (climaxClock >= 7.9) amp = 0.6;
      }
      shakeX = Math.sin(t * 53.7) * amp;
      shakeY = Math.cos(t * 47.3) * amp;
    }

    const dx = canvas.width / w;
    const dy = canvas.height / h;
    c.setTransform(dx, 0, 0, dy, shakeX * dx, shakeY * dy);
    c.drawImage(base.bg, 0, 0);

    if (vm.total < 1) {
      c.fillStyle = '#e6fff5';
      c.textAlign = 'center';
      c.font = 'bold 16px system-ui, sans-serif';
      c.fillText(realTotal >= 1 ? '拖动下方进度条，重温金库从 $0 开始的堆金历程' : '累计满 $1 后生成第一张钞票', w / 2, h / 2);
      return replaying ? true : false;
    }

    // 1. Lightweight parallax background bill rain (zero offscreen layer VRAM)
    if (base.bgRain.length) {
      for (let i = 0; i < base.bgRain.length; i++) {
        const p = base.bgRain[i];
        const rx = ((p.x + Math.sin(t * 0.7 + p.phase) * 0.025 + 1) % 1) * canvas.width + shakeX * dx;
        const ry = (((p.y + t * p.speed) % 1.24) - 0.12) * canvas.height + shakeY * dy;
        const bank = p.usePrimary ? base.primaryBills : base.secondaryBills;
        const img = bank.small[(p.frame + Math.floor(t * 2.5)) % bank.small.length];
        c.globalAlpha = p.alpha;
        drawSprite(c, img, rx, ry, p.size * dx, p.angle + t * p.spin, p.tilt);
      }
      c.globalAlpha = 1;
      c.setTransform(dx, 0, 0, dy, shakeX * dx, shakeY * dy);
    }

    // 2. Twinkling glints on piled gold ingots & star diamonds
    if (base.glints.length) {
      c.save();
      c.globalCompositeOperation = 'lighter';
      for (const g of base.glints) {
        const pulse = Math.pow(Math.max(0, Math.sin(t * 2.8 + g.phase)), 5);
        if (pulse < 0.08) continue;
        const r = g.size * (0.6 + pulse * 0.9);
        c.strokeStyle = g.color;
        c.globalAlpha = pulse * 0.85;
        c.lineWidth = 1.4;
        c.beginPath();
        c.moveTo(g.x - r, g.y);
        c.lineTo(g.x + r, g.y);
        c.moveTo(g.x, g.y - r);
        c.lineTo(g.x, g.y + r);
        c.stroke();
      }
      c.restore();
    }

    // 3. Foreground drifting bills, spinning 3D coins & sparkling diamonds
    const notes = base.notes;
    const isSparse = vm.total < 10;
    for (let i = 0; i < notes.length; i++) {
      const p = notes[i];
      const { phase, z } = p;
      const wave = Math.sin(phase + t * p.rate);
      let x = 0.5 + (p.x - 0.5) * 0.96 + 0.06 * wave + px * z * 0.13;
      let y = ((p.y + t * p.speed) % 1) * 1.54 - 0.27 + py * z * 0.08;
      if (isSparse) {
        x = 0.5 + Math.cos(p.angle + t * 0.22) * 0.27;
        y = 0.47 + Math.sin(p.angle + t * 0.22) * 0.23;
      }
      const size = isSparse ? Math.min(w * 0.26, h * 0.36) : p.size;
      if (y * h < -0.6 * size || y * h > h + 0.6 * size) continue;
      const dist = Math.hypot(((x - 0.5) * w) / Math.max(1, h), y - 0.45);
      c.globalAlpha = (0.78 + 0.22 * z) * (vm.fill > 0.65 ? 0.95 : 0.14 + 0.86 * Math.min(1, dist * 3.2));

      if (p.kind === 'coin') {
        const frame = Math.abs(Math.floor(t * 7 + i)) % 8;
        drawSprite(c, base.sprites.coins[frame], x * canvas.width + shakeX * dx, y * canvas.height + shakeY * dy, size * dx, p.spin * 0.3, 1);
      } else if (p.kind === 'diamond') {
        drawSprite(c, base.sprites.diamond, x * canvas.width + shakeX * dx, y * canvas.height + shakeY * dy, size * dx, p.spin + t * 0.7, 1);
      } else {
        const pitch = (isSparse ? 0.74 : 0.14) + (isSparse ? 0.26 : 0.86) * Math.abs(Math.cos(phase + t * p.rate * 0.84));
        const bank = p.usePrimary ? base.primaryBills : base.secondaryBills;
        const arr = size * dx < 97 ? bank.small : bank;
        const img = arr[Math.abs(i + Math.round(4 + 4 * wave)) % arr.length];
        drawSprite(
          c,
          img,
          x * canvas.width + shakeX * dx,
          y * canvas.height + shakeY * dy,
          size * dx,
          p.spin + 0.44 * wave,
          pitch,
          0.12 * wave
        );
      }
    }
    c.globalAlpha = 1;
    c.setTransform(dx, 0, 0, dy, shakeX * dx, shakeY * dy);

    // 4. High-pressure amber/gold chamber perimeter pulse (Lv.6+ >= 78%)
    if (vm.fill >= 0.78) {
      const pulse = 0.5 + 0.5 * Math.sin(t * (vm.isOverflow ? 6.2 : 3.2));
      const pStrength = vm.isOverflow ? 0.42 + 0.28 * pulse : ((vm.fill - 0.78) / 0.22) * (0.22 + 0.14 * pulse);
      const borderG = c.createRadialGradient(w * 0.5, h * 0.5, Math.min(w, h) * 0.34, w * 0.5, h * 0.5, Math.max(w, h) * 0.68);
      borderG.addColorStop(0, 'rgba(245,158,11,0)');
      borderG.addColorStop(1, `rgba(245,158,11,${pStrength.toFixed(3)})`);
      c.fillStyle = borderG;
      c.fillRect(0, 0, w, h);
    }

    // 5. Lv.7 MAX OVERFLOW 4-Beat Climax Choreography (100% Room-Full Breakout!)
    if (vm.isOverflow && base.cracks) {
      if (reduce) {
        drawCracks(c, base.cracks, 0.88, 0.85);
      } else {
        if (climaxClock >= 3.2 && climaxClock < 5.0) {
          const p = (climaxClock - 3.2) / 1.8;
          drawCracks(c, base.cracks, Math.pow(p, 0.75), 1);
        } else if (climaxClock >= 5.0 && climaxClock < 7.9) {
          const bp = (climaxClock - 5.0) / 2.9;
          drawCracks(c, base.cracks, 1, Math.max(0, 1 - bp * 1.4));

          c.save();
          c.globalCompositeOperation = 'lighter';
          if (bp < 0.24) {
            const flash = Math.sin((bp / 0.24) * Math.PI) * 0.55;
            c.fillStyle = `rgba(254,243,199,${flash.toFixed(3)})`;
            c.fillRect(0, 0, w, h);
          }
          const ringR = 24 + bp * Math.max(w, h) * 0.92;
          c.strokeStyle = `rgba(253,224,71,${Math.max(0, (1 - bp) * 0.85).toFixed(3)})`;
          c.lineWidth = Math.max(1.5, (1 - bp) * 18);
          c.beginPath();
          c.arc(base.cracks.cx, base.cracks.cy, ringR, 0, tau);
          c.stroke();
          c.restore();

          for (let i = 0; i < base.breakout.length; i++) {
            const pr = base.breakout[i];
            const lp = (bp - pr.delay) / Math.max(0.15, 1 - pr.delay);
            if (lp <= 0 || lp >= 1) continue;
            const travel = Math.pow(lp, 0.78) * pr.speed * Math.max(w, h) * 0.85;
            const pxOut = base.cracks.cx + Math.cos(pr.ang) * travel;
            const pyOut = base.cracks.cy + Math.sin(pr.ang) * travel + lp * lp * h * 0.16;
            const zoomScale = 0.35 + lp * 2.15;
            const alpha = lp < 0.12 ? lp / 0.12 : Math.max(0, 1 - Math.pow((lp - 0.12) / 0.88, 2.2));
            c.globalAlpha = alpha;
            const drawSz = pr.size * zoomScale * dx;
            const rx = pxOut * dx;
            const ry = pyOut * dy;
            if (pr.kind === 'shard') {
              c.save();
              c.setTransform(dx, 0, 0, dy, 0, 0);
              c.translate(pxOut, pyOut);
              c.rotate(pr.phase + lp * pr.spin);
              c.fillStyle = 'rgba(224,248,255,0.78)';
              c.strokeStyle = 'rgba(255,255,255,0.95)';
              c.lineWidth = 1;
              const s = pr.size * zoomScale * 0.45;
              c.beginPath();
              c.moveTo(-s, -s * 0.4);
              c.lineTo(s * 0.8, -s * 0.7);
              c.lineTo(s * 0.4, s * 0.9);
              c.closePath();
              c.fill();
              c.stroke();
              c.restore();
            } else if (pr.kind === 'bar') {
              drawSprite(c, base.sprites.goldBar, rx, ry, drawSz, pr.phase + lp * pr.spin, 0.92);
            } else if (pr.kind === 'diamond') {
              drawSprite(c, base.sprites.diamond, rx, ry, drawSz, pr.phase + lp * pr.spin, 1);
            } else if (pr.kind === 'coin') {
              const cf = Math.abs(Math.floor(lp * 18 + i)) % 8;
              drawSprite(c, base.sprites.coins[cf], rx, ry, drawSz, pr.phase + lp * pr.spin * 0.4, 1);
            } else {
              const bf = Math.abs(i + Math.floor(lp * 14)) % base.primaryBills.length;
              drawSprite(c, base.primaryBills[bf], rx, ry, drawSz, pr.phase + lp * pr.spin, 0.55 + 0.45 * Math.abs(Math.cos(lp * 8 + pr.phase)));
            }
          }
          c.globalAlpha = 1;
          c.setTransform(dx, 0, 0, dy, shakeX * dx, shakeY * dy);
        } else if (climaxClock >= 7.9) {
          const hp = (climaxClock - 7.9) / 2.1;
          const scanY = hp * h;
          c.save();
          c.globalCompositeOperation = 'lighter';
          const beam = c.createLinearGradient(0, scanY - 42, 0, scanY + 12);
          beam.addColorStop(0, 'rgba(52,211,153,0)');
          beam.addColorStop(0.75, 'rgba(52,211,153,0.42)');
          beam.addColorStop(1, 'rgba(254,240,138,0.85)');
          c.fillStyle = beam;
          c.fillRect(0, Math.max(0, scanY - 42), w, 54);
          c.fillStyle = '#fef9c3';
          c.fillRect(0, scanY, w, 2);
          c.restore();
        }
      }
    }

    // 6. Interactive click-burst particles
    for (let i = bursts.length - 1; i >= 0; i--) {
      const b = bursts[i];
      if (!reduce) {
        b.life += dt;
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        b.vy += 0.72 * dt;
        b.angle += b.spin * dt;
      }
      if (b.life >= b.maxLife) {
        bursts.splice(i, 1);
        continue;
      }
      const alpha = Math.max(0, 1 - b.life / b.maxLife);
      if (b.img && b.img.width > 1) {
        c.globalAlpha = alpha;
        drawSprite(c, b.img, b.x * canvas.width, b.y * canvas.height, b.size * dx, b.angle, 0.78);
      }
    }

    c.globalAlpha = 1;
    c.setTransform(dx, 0, 0, dy, 0, 0);
    if (reduce) return replaying;
    return replaying || scrubbing || bursts.length > 0 || (vm.isOverflow && climaxClock >= 3.2 && climaxClock < 8.4) ? true : 'ambient';
  }, evictVault, 60, 30, evictVault);

  // Initial HUD sync
  syncHud(vaultMetrics(activeTotal));

  on(canvas, 'pointermove', (e) => {
    px = e.offsetX / Math.max(1, canvas.clientWidth) - 0.5;
    py = e.offsetY / Math.max(1, canvas.clientHeight) - 0.5;
  });
  on(canvas, 'pointerleave', () => {
    px = py = 0;
  });
  on(canvas, 'pointerdown', (e) => {
    const nx = e.offsetX / Math.max(1, canvas.clientWidth);
    const ny = e.offsetY / Math.max(1, canvas.clientHeight);
    if(!cachedMetrics||cachedMetrics.total!==activeTotal)cachedMetrics=vaultMetrics(activeTotal);
    const vm=cachedMetrics;
    if (vm.total >= 1) spawnBurst(nx, ny, vm);
    if (vm.isOverflow && (climaxClock < 3.2 || climaxClock > 7.8)) {
      climaxClock = 4.65;
    }
    activate();
    redraw();
  });

  if (scrubber) {
    const applyScrub = () => {
      const raw = Number(scrubber.value || 0);
      progress = Math.max(0, Math.min(1, raw / 1000));
      activeTotal = progressToUsd(progress);
      scrubber.style.setProperty('--vault-scrub-pct', `${(progress * 100).toFixed(1)}%`);
      replaying = false;
      lastHudKey = '';
      activate();
      redraw();
    };
    on(scrubber, 'pointerdown', () => {
      scrubbing = true;
      replaying = false;
    });
    on(scrubber, 'input', applyScrub);
    on(scrubber, 'change', () => {
      scrubbing = false;
      applyScrub();
    });
    on(window, 'pointerup', () => {
      if (scrubbing) {
        scrubbing = false;
        redraw();
      }
    });
  }

  if (replayBtn) {
    on(replayBtn, 'click', () => {
      if (realTotal < 1) return;
      if (replaying) {
        replaying = false;
      } else {
        replaying = true;
        // If already near end, restart from $1; if paused mid-way, resume smoothly from current progress!
        if (progress >= 0.96 || progress <= 0.02) {
          replayElapsed = 0;
          progress = 0.02;
          activeTotal = Math.min(realTotal, Math.max(1, progressToUsd(0.02)));
        } else {
          const u=clamp((progress-.02)/.98,0,1);
          replayElapsed = (u<.5?Math.sqrt(.5*u):1-Math.sqrt(.5*(1-u)))*REPLAY_DURATION;
        }
      }
      lastHudKey = '';
      activate();
      redraw();
    });
  }

  if (resetBtn) {
    on(resetBtn, 'click', () => {
      replaying = false;
      scrubbing = false;
      progress = 1;
      activeTotal = realTotal;
      lastHudKey = '';
      activate();
      redraw();
    });
  }

  milestoneBtns.forEach((btn) => {
    on(btn, 'click', () => {
      const mUsd = Number(btn.getAttribute('data-vault-milestone') || 0);
      if (mUsd > realTotal) return; // never allow jumping past real earned level
      replaying = false;
      const target = Math.min(realTotal, mUsd >= VAULT_CAPACITY_USD ? realTotal : mUsd * 1.15);
      progress = usdToProgress(target);
      activeTotal = progressToUsd(progress);
      lastHudKey = '';
      activate();
      redraw();
    });
  });
}
