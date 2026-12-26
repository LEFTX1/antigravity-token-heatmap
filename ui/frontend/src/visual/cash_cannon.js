import { scene, whenVisible, bitmap, releaseCanvas, glow, random, tau, clamp } from './scene.js';

const reserveAmount=new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',minimumFractionDigits:2});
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
  { id: 'carpet', level: 2, label: '首摞入柜', short: '入柜', minUsd: 100, previewUsd: 480, fillAt: 0.12, face: 10, icon: '💸', color: '#34d399' },
  { id: 'bricks', level: 3, label: '分格封存', short: '封存', minUsd: 1000, previewUsd: 2800, fillAt: 0.25, face: 100, icon: '🧱', color: '#2dd4bf' },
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
  const noteFace = 1;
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
  const face = 1;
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

// Each full sheet represents one denomination. The remainder stays in the
// balance, so moving the slider never creates a fictitious partial bill.
const perStack=100;
const easeBill=x=>{x=clamp(x,0,1);return x*x*(3-2*x)};
// Time is independent of frame rate. No event array proportional to the balance.
function cashPlan(total){
  const n=Math.floor(total+1e-6),steps=[[0,0]];
  const add=(to,seconds)=>{
    const [start,t]=steps.at(-1);
    if(to>start)steps.push([to,t+seconds]);
  };
  add(Math.min(6,n),Math.min(n,6)*.445);
  const intro=Math.min(100,n);
  if(intro>6)add(intro,Math.min(3.9,Math.sqrt(intro-6)*.405));
  if(n>100){
    const tail=Math.min(52,Math.floor((n-100)*.4));
    const mid=n-tail;
    add(Math.min(mid,200),.45+Math.min(100,mid-100)*.012);
    add(Math.min(mid,1000),.22+Math.min(800,mid-200)*.0033);
    const dur=clamp(6+5*Math.log10(Math.max(1,(mid-1000)/100)),6,23);
    if(mid>1000)for(let j=1;j<=32;j++){
      const f=j/32;
      add(1000+(mid-1000)*(.08*f+.92*easeBill(f)),dur/32);
    }
    add(n,tail*.052);
  }
  function map(x,from){
    let i=1;
    while(i<steps.length&&steps[i][from]<x)i++;
    if(i===steps.length)return steps.at(-1)[1-from];
    const a=steps[i-1],b=steps[i];
    return a[1-from]+(b[1-from]-a[1-from])*clamp((x-a[from])/(b[from]-a[from]),0,1);
  }
  const first=map(100,0),pause=n>100?1.32:0;
  const at=t=>map(t-clamp(t-first,0,pause),1);
  const time=index=>map(index,0)+(index>100?pause:0);
  return {face:1,n,at,time,first,pause,duration:steps.at(-1)[1]+pause+.54};
}
// One unit is the long edge of a note. Build outward from the central spire.
// The aperture widens ahead of each new tier, continuously in both directions.
function geometry(w,h,plan){
  const small=w<510;
  const rows=small?[[7,12,15,12,7],[6,9,12,9,6],[8,6,10,6,8],[4,7,8,7,4],[5,6,7,6,5],[3,4,5,4,3],[2,3,2]]:
    [[7,9,13,16,13,9,7],[9,6,10,13,10,6,9],[4,7,6,9,6,7,4],[3,4,5,7,5,4,3],[2,3,4,3,2]];
  const slots=[];
  rows.forEach((row,r)=>row.forEach((weight,i)=>{
    const k=i-(row.length-1)/2;
    slots.push({x:k*1.089,z:r*.615+.072*Math.abs(k),a:-.049*k+.035*Math.sin(3*r+k),weight,r,k,height:0});
  }));
  // A sealed pack is a single instance with paper-edge shading. Only the
  // exposed stack and the incoming stream need individual sheet geometry.
  const unit=100*Math.max(1,Math.ceil(plan.n/180000));
  const size=Math.ceil(plan.n/unit);
  const packs=[];
  for(let i=0;i<size;i++){
    let slot,best=Infinity;
    for(const s of slots){
      const rank=(s.height+.44+.05*Math.abs(s.k)+s.r*.118)/s.weight;
      if(rank<best){slot=s;best=rank}
    }
    packs.push({...slot,a:slot.a+.025*Math.sin(i*8.72),id:i});
    slot.height++;
  }
  const keys=[1,3,6,10,17,28,48,73,105,140,175,210,260,340,480,620,780,980,1250,1500,1800].filter(x=>x<size);
  keys.push(size);
  let lastKey='',frames;
  function frame(v,cam){
    const yaw=.092+cam.yaw,pitch=clamp((small?.59:.465)+cam.pitch,.215,1.05);
    const cy=Math.cos(yaw),sy=Math.sin(yaw),cp=Math.cos(pitch),sp=Math.sin(pitch);
    const key=yaw+'/'+pitch;
    if(lastKey!==key){
      frames=keys.map((limit,idx)=>{
        const tops=new Map();
        for(let i=0;i<limit;i++)tops.set(packs[i].x+'/'+packs[i].z,packs[i]);
        const high=Math.max(1,...[...tops.values()].map(s=>s.height+1));
        const level=Math.min(.184,(small?4.35:clamp(5.52*h/w,1.85,3.2))/high);
        const center=Math.max(0,...[...tops.values()].map(p=>p.z))*.5;
        let left=-.55,right=.55,top=.35,bot=-.22;
        for(const s of tops.values())for(const dx of [-.56,.56])for(const dz of [-.32,.32])for(const y of [0,(s.height+1)*level]){
          const x=s.x+dx,z=s.z+dz-center,Z=x*sy+z*cy,q=1-(Z*cp+y*sp)/13;
          const X=(x*cy-z*sy)/q,Y=(y*cp-Z*sp)/q;
          left=Math.min(left,X);right=Math.max(right,X);
          top=Math.max(top,Y);bot=Math.min(bot,Y);
        }
        const large=easeBill((limit-4)/60);
        const head=small?.257:.275-large*.142+Math.min(.09,Math.abs(cam.yaw)*.13);
        const area=h*(.934-head);
        const scale=Math.min(.937*w/(right-left),area/(top-bot),h*.775);
        const slack=Math.max(0,area-scale*(top-bot));
        const at=idx===0?0:idx===1?1:keys[idx-1]-.38;
        return {at,level,center,scale,ox:w*.5-scale*(right+left)*.5,oy:h*(.934+head)*.5+scale*(top+bot)*.5+slack*.153};
      });
      lastKey=key;
    }
    let i=1;
    while(i<frames.length&&v>frames[i].at)i++;
    const b=frames[i]||frames.at(-1),a=frames[i-1]||b;
    const f=a===b?0:easeBill((v-a.at)/(b.at-a.at));
    const view={yaw,pitch,cp,sp,cy,sy};
    for(const k of ['level','center','scale','ox','oy'])view[k]=a[k]+(b[k]-a[k])*f;
    view.project=(x,y,z)=>{
      const Z=x*sy+(z-view.center)*cy,s=view.scale/(1-(Z*cp+y*sp)/13);
      return {x:view.ox+s*(x*cy-(z-view.center)*sy),y:view.oy-s*(y*cp-Z*sp),s};
    };
    return view;
  }
  const cameraTime=(count,play)=>{
    if(unit>100)return count/unit;
    if(count>unit||(!play&&count===unit))return count/unit;
    return play&&unit===100?clamp((play.t-plan.first-.26)/.85,0,1):0;
  };
  return {unit,packs,frame,cameraTime};
}


function ink(c,x,y,u,v,...colors){
  const g=c.createLinearGradient(x,y,u,v);
  colors.forEach((a,i)=>g.addColorStop(i/(colors.length-1),a));return g;
}
// Engrave in vector coordinates before mip generation. The 2.25x plate
// stays below WebGL 2's guaranteed 2048 texture-size limit.
function certificate(face){
  const c=bitmap(2025,882);
  c.scale(2.25,2.25);
  const forest='#073e37',deep='#032f2c',green='#14715c',cream='#fff5c9',gold='#e4b658';
  const foil=ink(c,0,24,0,365,'#9b6520','#fff2a5','#bc7c1d','#ffe596','#a7721a','#fff2ae');
  const box=(x,y,w,h,col)=>{c.fillStyle=col;c.fillRect(x,y,w,h)};
  const ring=(x,y,rx,ry,col,stroke=0)=>{
    c.beginPath();c.ellipse(x,y,rx,ry,0,0,tau);
    if(stroke){c.strokeStyle=col;c.lineWidth=stroke;c.stroke()}
    else{c.fillStyle=col;c.fill()}
  };
  const type=(v,x,y,size,col,stroke=0)=>{
    c.font='bold '+size+'px Georgia,serif';
    if(stroke){c.strokeStyle=col;c.lineWidth=stroke;c.strokeText(v,x,y)}
    else {c.fillStyle=col;c.fillText(v,x,y)}
  };
  // Nested spirographs give the printing small-scale linework with a
  // distinct silhouette even after minification.
  function lace(x,y,rx,ry,n,depth,col,weight,turns=6){
    c.strokeStyle=col;c.lineWidth=weight;
    for(let i=0;i<turns;i++){
      const phase=tau*i/turns;
      c.beginPath();
      for(let j=0;j<=n*14;j++){
        const a=j*tau/(n*14),k=1+depth*Math.sin(n*a+phase);
        c.lineTo(x+rx*k*Math.cos(a),y+ry*k*Math.sin(a));
      }
      c.closePath();c.stroke();
    }
  }
  c.textAlign='center';c.textBaseline='middle';c.lineJoin='round';
  box(0,0,900,392,ink(c,0,0,890,390,'#e6e3b8','#fff8de','#cae2c7','#fff9de','#d4d8a8'));
  for(const [d,col,stroke] of [[9,deep,3],[15,forest,5],[25,green,10],[31,gold,2],[37,forest,3],[43,forest,1]]){
    c.lineWidth=stroke;c.strokeStyle=col;c.strokeRect(d,d,900-2*d,392-2*d);
  }
  for(let i=0;i<2;i++){
    const y=i?367:25,x=i?875:25;
    for(let j=34;j<870;j+=12)ring(j,y,4,2.4,cream,.9);
    for(let j=34;j<361;j+=12)ring(x,j,2.4,4,cream,.9);
  }
  c.save();c.beginPath();c.rect(40,40,820,312);c.clip();
  for(let i=0;i<94;i++){
    c.beginPath();
    for(let x=40;x<=860;x+=2)c.lineTo(x,18+i*3.94+Math.sin(x*.047+i*.256)*25+Math.cos(x*.026-i*.18)*16);
    c.strokeStyle=i%3?'#1474596b':'#0864579e';c.lineWidth=.9;c.stroke();
  }
  c.restore();
  for(const side of [-1,1]){
    const x=450+side*337,mid=450+side*219;
    for(const y of [100,292]){
      ring(x,y,80,63,deep);
      lace(x,y,75,59,24,.092,forest,2.1);
      lace(x,y,66,53,24,.115,'#cde8ba',1.04);
      ring(x,y,54,45,foil,2);
      type(String(face),x,y+4,87,cream);
    }
    for(let i=0;i<6;i++){
      const r=64+i*4;
      ring(mid,196,r,r,green,.85);
    }
    lace(mid,196,64,64,18,.24,forest,1.3,9);
    ring(mid,196,44,44,deep);
    ring(mid,196,40,40,foil,2);
    type('✦',mid,201,57,cream);
    for(const y of [78,314]){
      c.save();c.translate(mid,y);c.scale(side,1);
      for(let k=0;k<7;k++){
        c.save();c.translate(k*11-51,Math.sin(k*.5)*9);
        c.rotate(-.94+k*.23);ring(0,0,12,3.4,green);c.restore();
      }
      c.restore();
    }
    const band=450+side*143;
    box(band-6,40,12,312,foil);
    for(let y=48;y<350;y+=12)box(band-4,y,8,2,'#55351199');
  }
  ring(450,196,158,151,deep);
  lace(450,196,151,143,40,.065,forest,2.3);
  lace(450,196,143,136,40,.062,'#a6caaa',1.1);
  ring(450,196,130,124,foil,4);
  ring(450,196,122,116,green,2);
  lace(450,196,94,92,27,.26,'#5ab39899',1.2,10);
  ring(450,196,79,78,deep);
  ring(450,196,78,77,'#f5d0779e',1.7);
  const label='$'+face;
  type(label,451,205,135,deep,12);
  type(label,450,201,135,foil,4);
  type(label,450,200,135,cream);
  for(const y of [53,339]){
    box(322,y-13,256,26,forest);
    c.strokeStyle=foil;c.lineWidth=1.7;c.strokeRect(322,y-13,256,26);
    type(y===53?'T O K E N   R E S E R V E':'S P E C I M E N',450,y+1,16,cream);
  }
  for(const x of [104,796]){
    box(x-52,185,104,22,'#fff7d5e0');
    type('A 6381027',x,197,17,deep);
  }
  return c.canvas;
}
function chamber(w,h,canvas){
  const c=bitmap(canvas.width,canvas.height);
  c.scale(canvas.width/w,canvas.height/h);
  const rng=random(67);
  const floor=h*.55;
  c.fillStyle=ink(c,0,0,0,h,'#060c13','#101b23','#151417','#211f1a','#070f17');
  c.fillRect(0,0,w,h);
  // Tall brass ribs and pools of warm light behind the piles.
  for(let i=-14;i<=14;i++){
    const x=w*.5+i*w/25,dx=w/25,y=floor;
    c.fillStyle=ink(c,x,0,x+dx,0,'#070f16','#252829','#172126','#080f17');
    c.fillRect(x,0,dx+.5,y);
    c.fillStyle=ink(c,x,0,x,y,'#3f3930','#af8350','#ffd997');
    c.fillRect(x,0,1.2,y);
    if(i%3===0||i%3===2){
      c.fillStyle=ink(c,x,h*.08,x,y,'#ffdb8e00','#d8893280','#ffe4a6');
      c.fillRect(x+3,0,1.7,y);
      c.save();c.translate(x+3,y);c.scale(1,3.5);
      glow(c,0,0,w*.081,'#ffad4e',.44);c.restore();
    }
  }
  for(let i=-3;i<=3;i++){
    const x=w*(.5+i*.165);
    c.save();c.translate(x,floor);c.scale(1,1.65);
    glow(c,0,0,w*.21,'#ffa32c',.21);c.restore();
  }
  c.fillStyle=ink(c,0,0,0,floor,'#050a11ff','#060d16c9','#15130f33','#41221205');
  c.fillRect(0,0,w,floor);
  c.fillStyle=ink(c,0,floor,0,h,'#322719','#1b1f20','#0a151b','#0a1013');
  c.fillRect(0,floor,w,h-floor);
  for(let i=0;i<74;i++){
    const x=rng()*w,b=2+rng()*w*.032;
    c.fillStyle=ink(c,x,floor,x,h,'#ffc16721','#ff9f3210','#ffc16700');
    c.fillRect(x,floor,b,h-floor);
  }
  c.fillStyle=ink(c,0,floor-2,0,floor+4,'#1a1c21','#fed398','#9c652b','#151515');
  c.fillRect(0,floor-2,w,6);
  for(let i=-2;i<=2;i++){
    const x=w*(.5+i*.199);
    c.save();c.translate(x,floor-1);c.scale(1,.036);
    glow(c,0,0,w*.22,'#ffb033',.86);c.restore();
    glow(c,x,floor-1,w*.09,'#f89835',.48);
  }
  c.save();c.translate(w*.5,h*.766);c.scale(1,h/w*.383);
  for(let j=0;j<2;j++){
    const r=w*(.583-j*.016);
    c.beginPath();c.ellipse(0,j?-14:0,r,r,0,0,tau);
    c.fillStyle=ink(c,0,-r,0,r,'#345250','#182d30','#0a151b');c.fill();
    c.lineWidth=j?3:5;c.strokeStyle=ink(c,-r,0,r,0,'#523520','#fdd08a','#5f4926','#ffe4ac','#574127','#ffd589','#78552b');c.stroke();
  }
  for(const r of [.365,.46,.487,.538,.55]){
    c.strokeStyle='#ffc97a65';c.lineWidth=1.5;c.beginPath();c.arc(0,0,w*r,0,tau);c.stroke();
  }
  for(let i=0;i<180;i++){
    c.rotate(tau/180);c.fillStyle=i%5?'#f5c88863':'#fce9ac';
    c.fillRect(w*.487,0,w*(i%5?.006:.023),1.35);
  }
  c.restore();
  const shade=c.createRadialGradient(w*.5,h*.56,w*.16,w*.5,h*.49,w*.65);
  shade.addColorStop(0,'#00131700');shade.addColorStop(1,'#010810ce');
  c.fillStyle=shade;c.fillRect(0,0,w,h);
  for(let i=0;i<130;i++){
    const x=rng()*w,y=rng()*floor;
    glow(c,x,y,1+3*rng(),'#ffc570',.08+.6*rng());
  }
  return c.canvas;
}

function shadow(c,g,y,k=1){
  c.save();c.translate(g.x,y);c.rotate(g.turn);c.scale(g.s,g.s*.31);
  c.globalAlpha=k;
  const r=c.createRadialGradient(0,0,.21,0,0,.74);
  r.addColorStop(0,'#00100fff');r.addColorStop(1,'#00090000');c.fillStyle=r;c.fillRect(-.77,-.77,1.54,1.54);c.restore();
}
// Use the same projected corners for the face, front edge, short edge and
// gold band. Stacks build vertically even when a note lies at an angle.
function sheaf(c,g,paper,notes,bound=0,seed=0){
  if(!notes)return;
  const s=g.s,d=g.depth*s/2,b=g.b*notes/perStack,dx=g.slant*s*.5;
  const top=g.y-b;
  const rng=random(42+seed*153);
  c.save();c.translate(g.x,top);c.rotate(g.turn);c.transform(1,0,Math.tan(g.turn),1,0,0);
  const x=-s*.5+dx;
  c.fillStyle=ink(c,x,d,x+s,d,'#728e6c','#f9f2bb','#98ba89','#e4dd9b','#75966a');
  c.fillRect(x,d-.6,s,b+1);
  const side=dx<0?x+s:x;
  c.beginPath();c.moveTo(side,d);c.lineTo(side-2*dx,-d);c.lineTo(side-2*dx,b-d);c.lineTo(side,b+d);c.closePath();
  c.fillStyle=ink(c,0,-d,0,b+d,'#446a58','#b5c589','#51745a');c.fill();
  const edges=Math.min(notes,Math.max(1,Math.ceil(b)));
  for(let i=0;i<edges;i++){
    const yy=i*b/edges;
    c.lineWidth=Math.min(.85,b/edges*.58);
    c.strokeStyle=i%3===2?'#092f23bb':'#34553e9e';
    c.beginPath();c.moveTo(x-rng()*1.7,d+yy);c.lineTo(x+s+rng()*1.4,d+yy);c.stroke();
    c.strokeStyle='#0e3028ad';c.beginPath();c.moveTo(side,d+yy);c.lineTo(side-2*dx,yy-d);c.stroke();
    c.fillStyle='#fff7c39c';c.fillRect(x+rng()*s*.4,d+yy+.6,s*.39,.45);
  }
  c.fillStyle='#001d1a82';c.fillRect(x,d+b-1.6,s,1.6);
  const band=s*.166;
  if(bound>0){
    c.fillStyle='#221a0c7a';c.fillRect(dx-band*.5-1,d,band+3,b*bound);
    c.fillStyle=ink(c,0,d,0,d+b,'#ffee99','#cc871c','#efc454','#95601a');c.fillRect(dx-band*.5,d,band,b*bound);
  }
  c.transform(1,0,dx/d,1,0,0);c.drawImage(paper,-s*.5,-d,s,d*2+.6);
  if(bound>0){
    c.save();c.beginPath();c.rect(-band*.5-3,-d,band+6,2*d*bound+1);c.clip();
    c.fillStyle='#05211c70';c.fillRect(-band*.5-2,-d,band+5,d*2);
    c.fillStyle=ink(c,-band*.5,0,band*.5,0,'#aa641d','#ffd75f','#fff2b6','#e9b446','#ffdf75','#a96916');
    c.fillRect(-band*.5,-d,band,d*2+.6);
    for(const dir of [-1,1]){c.fillStyle='#9b4b11';c.fillRect(band*.425*dir,-d,1,d*2)}
    c.beginPath();c.arc(0,0,band*.35,0,tau);c.fillStyle='#95401d';c.fill();c.strokeStyle='#fff0a2';c.lineWidth=1.6;c.stroke();
    c.fillStyle='#ffed9e';c.textAlign='center';c.textBaseline='middle';c.font='bold '+band*.48+'px Georgia';c.fillText('✦',0,0);
    c.restore();
  }
  c.restore();
}
function dropSheet(c,base,g,p,index){
  const u=1-p,sgn=index%2?1:-1;
  const s=g.s;const flutter=Math.sin(p*Math.PI);
  const y=g.y-g.b/perStack-(Math.min(.356*base.h,Math.max(.16*base.h,g.y-.235*base.h))*u**1.4+s*.058*flutter);
  const x=g.x+sgn*s*(.248*u+.045*flutter);
  shadow(c,g,g.y,.11+p*.32);
  c.save();c.globalAlpha=Math.min(1,p*6);c.translate(x,y);
  c.rotate(g.turn+sgn*(.26*u-.047*flutter));c.scale(1+.17*u,1+.15*u);
  c.transform(1,0,g.slant/g.depth*(1-u*.64)+Math.tan(g.turn),1,0,0);
  const height=g.depth*s*(1+u*.39);
  const slices=46,step=s/slices;
  for(let i=0;i<slices;i++){
    const v=i/slices;
    const curl=flutter*s*.057*Math.sin(v*5+u*4+index);
    c.drawImage(base.note,base.note.width*v,0,base.note.width/slices,base.note.height,
      -s/2+v*s,-height/2+curl,step+.63,height);
  }
  c.restore();
}
function cashFrame(c,base,amount,motion,reduce){
  const {geom,plan,w,h}=base;
  const {unit,packs}=geom;
  const count=Math.min(plan.n,Math.floor(amount+.000001));
  const view=geom.frame(geom.cameraTime(count,motion),{yaw:0,pitch:0});
  const full=Math.floor(count/unit),rest=count%unit;
  c.drawImage(base.table,0,0,w,h);
  const all=[];
  for(let j=0;j<full+Number(!!rest);j++){
    const p=packs[j],g=view.project(p.x,view.level*p.height,p.z);
    g.depth=.436*view.sp;g.b=view.level*view.cp*g.s;g.slant=-.05;g.turn=p.a*.4;
    all.push({g,p});
  }
  all.sort((a,b)=>a.p.r-b.p.r||a.p.height-b.p.height);
  for(const {g,p} of all){
    const j=p.id;
    if(!p.height)shadow(c,g,g.y+g.s*.04);
    sheaf(c,g,base.note,j===full?Math.ceil(rest*100/unit):100,j===full?0:1,j);
  }
  if(motion&&!reduce&&count<plan.n){
    const p=packs[full],g=view.project(p.x,view.level*(p.height+rest/unit),p.z);
    g.depth=.436*view.sp;g.b=view.level*view.cp*g.s;g.slant=-.05;g.turn=p.a*.4;
    const flight=clamp(1-(plan.time(count+1)-motion.t)/.39,0,1);
    if(flight>0)dropSheet(c,base,g,flight,count);
  }
}


const paperVertex=`#version 300 es
precision highp float;
layout(location=0) in vec4 mesh;
layout(location=1) in vec4 origin; // anchor, yaw
layout(location=2) in vec4 travel; // seed, contact progress, strap, thickness
uniform vec4 camera; // yaw, pitch, scale, depth centre
uniform vec4 frame; // width, height, centre, ground
uniform float shadow;
out vec2 uv;
out vec3 N;
out vec4 data;
out float light;
out float appear;
vec2 rotate2(vec2 v,float a){float c=cos(a),s=sin(a);return mat2(c,s,-s,c)*v;}
vec3 shape(vec2 p){
  float seed=travel.x,t=travel.y,u=1.-t;
  vec2 q=rotate2(p,origin.w);
  if(t>=1.)return vec3(origin.x+q.x,origin.y,origin.z+q.y);
  float side=sign(sin(seed));
  float contact=clamp(t*1.17+.123*p.x*side+.21*p.y,0.,1.);
  float lag=1.-contact;
  float lift=(1.-contact*contact)*(.54+.073*sin(seed))*clamp(190./camera.z,1.,3.2);
  float curl=.105*sin(4.7*p.x+seed+3.6*t)*sin(2.68*lag+.04)*lag
            +.24*p.y*lag*cos(seed+6.*t)+.18*p.x*side*lag;
  float bounce=sin(3.14159265*clamp((t-.81)/.19,0.,1.))*.019*(.6+p.x*p.x);
  q=rotate2(p,origin.w+u*(side*.35+sin(t*4.+seed)*.18));
  q+=origin.xz+u*vec2(.245*side+.084*sin(seed+t*3.2),.096*cos(seed));
  return vec3(q.x,origin.y+max(0.,lift+curl+bounce),q.y);
}
void main(){
  appear=smoothstep(0.,.18,travel.y);
  uv=mesh.xy/vec2(1.,.436)+.5;
  vec3 p=shape(mesh.xy);
  vec3 dx=shape(mesh.xy+vec2(.002,0.))-p;
  vec3 dz=shape(mesh.xy+vec2(0.,.002))-p;
  N=normalize(cross(dz,dx));
  if(mesh.w==1.)N=normalize(dz)*sign(mesh.y);
  if(mesh.w==2.)N=normalize(dx)*sign(mesh.x);
  if(mesh.w==0.&&mesh.z<0.)N=-N;
  p.y+=travel.w*(.5+mesh.z*.4999);
  data=vec4(mesh.w,mesh.z*.5+.5,travel.z,travel.x);
  light=.78+.16*sin(p.x*3.3+.46*p.y)+.055*cos(p.z*3.)+.04*sin(travel.x)+.16*min(p.y,1.4);
  if(shadow>0.){
    p.xz+=vec2(.17,.09)*p.y;
    p.y=0.;
  }
  p.xz=rotate2(p.xz-vec2(0.,camera.w),camera.x);
  vec2 yz=rotate2(p.yz,camera.y);
  float q=1.-yz.y/13.;
  gl_Position=vec4(p.x*camera.z*2./frame.x+(2.*frame.z/frame.x-1.)*q,(1.-2.*frame.w/frame.y)*q+yz.x*camera.z*2./frame.y,-yz.y*.13,q);
}`;
const paperFragment=`#version 300 es
precision highp float;
in vec2 uv;
in vec3 N;
in vec4 data;
in float light;
in float appear;
uniform sampler2D paper;
uniform float shadow;
uniform vec4 camera;
out vec4 color;
void main(){
  if(shadow>0.){color=vec4(0.,.008,.012,.16);return;}
  vec3 n=normalize(N);
  float lambert=max(0.,dot(n,normalize(vec3(-.55,.91,.51))));
  vec3 pigment=texture(paper,vec2(n.y<-.1?1.-uv.x:uv.x,uv.y)).rgb;
  vec3 albedo=pigment*(.55+.64*lambert);
  float f=data.y;
  bool edge=data.x>.1;
  // Screen-space coverage for the strap, foil rules, wax seal and paper
  // laminations. Keep derivatives outside divergent fragment branches.
  float du=max(fwidth(uv.x)*.59,.0001);
  float dv=max(fwidth(uv.y)*.59,.0001);
  float df=fwidth(f);
  float a=abs(uv.x-.5+.046*sin(data.w));
  vec2 star=vec2(a,abs(uv.y-.5)*.436);
  float seal=length(star),ds=max(.0001,.59*fwidth(seal));
  float diamond=sqrt(star.x)+sqrt(star.y);
  float dd=max(.0001,.59*fwidth(diamond));
  if(edge){
    float u=(data.x>1.5?uv.y:uv.x);
    float ripple=.028*sin(18.*u+data.w)+.017*sin(u*39.+f*11.);
    float rows=6.2831853*(100.*f+ripple);
    float hair=cos(rows)*(1.-smoothstep(.18,.55,100.*df));
    float grain=cos(rows*.25+data.w)*(1.-smoothstep(.18,.52,25.*df));
    float broad=sin(37.7*f+.54*sin(6.*u)+data.w)*(1.-smoothstep(.2,.56,6.*df));
    float fibres=.70+.15*hair+.075*grain+.072*broad+.071*sin(9.*u+data.w);
    pigment=mix(vec3(.19,.33,.26),vec3(.99,.975,.78),fibres);
    albedo=pigment*(.48+.81*lambert)*light;
  }
  if(a<.086+du&&uv.y<data.z+dv&&data.z>.001){
    float gloss=pow(max(0.,cos(uv.x*44.+uv.y*3.+.38*f+camera.x*4.+data.w*.4)),4.);
    vec3 gold=mix(vec3(.69,.33,.045),vec3(1.,.88,.46),.41+.55*lambert);
    if(edge)gold=vec3(1.,.61,.15)*(.9+.19*cos(uv.x*69.))*light;
    float line=smoothstep(.079-du,.079+du,a)+1.-smoothstep(.004-du,.004+du,abs(a-.064));
    vec3 band=gold*(1.-.56*min(1.,line))+gloss*vec3(.27,.29,.19);
    if(!edge&&seal<.059+ds){
      float foil=max(smoothstep(.051-ds,.051+ds,seal),1.-smoothstep(.205-dd,.205+dd,diamond));
      vec3 wax=mix(vec3(.51,.069,.025),vec3(1.,.915,.53),foil);
      band=mix(wax,band,smoothstep(.059-ds,.059+ds,seal));
    }
    float opacity=(1.-smoothstep(.086-du,.086+du,a))*(data.z>=1.?1.:1.-smoothstep(data.z-dv,data.z+dv,uv.y));
    albedo=mix(albedo,band,opacity);
  }
  if(edge&&data.z<0.){
    // Sample the edge as one continuous surface across the physical sheets.
    // Average out subpixel seams to avoid a diagonal beat pattern in motion.
    float layer=f-1.-data.z;
    float thin=1.-smoothstep(.19,.58,df);
    float line=cos(6.2831853*layer)*thin;
    float grain=cos(1.5707963*layer+.25*sin(18.*uv.x))*(1.-smoothstep(.75,1.97,df));
    float v=.71-.24*line+.09*grain+.05*sin(.44*layer+uv.x*1.7)+.075*sin(9.*uv.x);
    albedo=mix(vec3(.24,.33,.24),vec3(.98,.963,.82),v)*(.5+.8*lambert)*light;
  }else if(edge){
    albedo*=.39+.61*smoothstep(-.03,.19,f);
    albedo+=vec3(.29,.226,.125)*smoothstep(.87,1.,f);
  }

  float flare=max(data.z-1.,0.);
  albedo+=flare*vec3(.37,.226,.079)*(a<.086?1.8:.62);
  color=vec4(albedo,appear);
}`;


// A closed mesh per bill. Settled notes use a flat mesh. In flight the
// same six faces are tessellated so their edges follow the paper curl.
function noteMesh(nx,nz){
  const out=[];
  const quad=(a,b,c,d)=>out.push(...a,...b,...c,...a,...c,...d);
  const pt=(i,j,f,e)=>[i/nx-.5,(j/nz-.5)*.436,f,e];
  for(const f of [-1,1]){
    for(let i=0;i<nx;i++)for(let j=0;j<nz;j++){
      quad(pt(i,j,f,0),pt(i+1,j,f,0),pt(i+1,j+1,f,0),pt(i,j+1,f,0));
    }
    const j=f===1?nz:0;
    for(let i=0;i<nx;i++)quad(pt(i,j,1,1),pt(i+1,j,1,1),pt(i+1,j,-1,1),pt(i,j,-1,1));
    const i=f===1?nx:0;
    for(let k=0;k<nz;k++)quad(pt(i,k,1,2),pt(i,k+1,1,2),pt(i,k+1,-1,2),pt(i,k,-1,2));
  }
  return new Float32Array(out);
}
function makeCash3D(canvas,note,plan){
  const surface=document.createElement('canvas');
  surface.width=canvas.width;surface.height=canvas.height;
  const gl=surface.getContext('webgl2',{alpha:true,antialias:true,preserveDrawingBuffer:false});
  if(!gl)return null;
  const pr=gl.createProgram();
  for(const [kind,src] of [[gl.VERTEX_SHADER,paperVertex],[gl.FRAGMENT_SHADER,paperFragment]]){
    const sh=gl.createShader(kind);gl.shaderSource(sh,src);gl.compileShader(sh);
    if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(sh));
    gl.attachShader(pr,sh);gl.deleteShader(sh);
  }
  gl.linkProgram(pr);if(!gl.getProgramParameter(pr,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(pr));
  gl.useProgram(pr);
  const uniforms=Object.fromEntries(['camera','frame','shadow'].map(k=>[k,gl.getUniformLocation(pr,k)]));
  const texture=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,texture);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,note);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
  const aniso=gl.getExtension('EXT_texture_filter_anisotropic');
  if(aniso)gl.texParameterf(gl.TEXTURE_2D,aniso.TEXTURE_MAX_ANISOTROPY_EXT,
    Math.min(8,gl.getParameter(aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
  for(const ax of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,ax,gl.CLAMP_TO_EDGE);
  const mesh=(nx,nz)=>{
    const b=gl.createBuffer(),data=noteMesh(nx,nz);
    gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.bufferData(gl.ARRAY_BUFFER,data,gl.STATIC_DRAW);
    return {b,n:data.length/4};
  };
  const flat=mesh(1,1),bend=mesh(40,9),inst=gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER,inst);
  gl.bufferData(gl.ARRAY_BUFFER,(2048)*32,gl.DYNAMIC_DRAW);
  for(let i=1;i<=2;i++){
    gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,4,gl.FLOAT,false,32,(i-1)*16);gl.vertexAttribDivisor(i,1);
  }
  gl.enableVertexAttribArray(0);
  const data=new Float32Array((2048)*8);
  let offset=0;
  function batch(m){
    if(!offset)return;
    gl.bindBuffer(gl.ARRAY_BUFFER,inst);
    gl.bufferSubData(gl.ARRAY_BUFFER,0,data,0,offset);
    gl.bindBuffer(gl.ARRAY_BUFFER,m.b);
    gl.vertexAttribPointer(0,4,gl.FLOAT,false,16,0);
    gl.drawArraysInstanced(gl.TRIANGLES,0,m.n,offset/8);offset=0;
  }
  function put(x,y,z,angle,seed,t,band,level){
    const a=offset;data[a]=x;data[a+1]=y;data[a+2]=z;data[a+3]=angle;
    data[a+4]=seed;data[a+5]=t;data[a+6]=band;data[a+7]=level;offset+=8;
  }
  let previous='';
  const draw=(c,base,amount,motion,reduce,cam)=>{
    const key=motion||cam.wave||amount>=150000?'':[amount,cam.yaw,cam.pitch].join('/');
    if(key&&key===previous){c.drawImage(base.bg,0,0,base.w,base.h);return}
    previous=key;
    const {w,h,geom}=base;
    const {unit,packs}=geom;
    const count=clamp(Math.floor(amount+.000001),0,plan.n);
    const full=Math.floor(count/unit),loose=count%unit;
    const play=motion&&!reduce;
    const view=geom.frame(geom.cameraTime(play?motion.v:count,play?motion:null),cam);
    const {level,scale}=view;
    const ripple=reduce?null:cam.wave;
    const crest=p=>{
      if(!ripple)return 0;
      const g=view.project(p.x,level*(p.height+1),p.z);
      const delay=Math.hypot(g.x/w-ripple.x,(g.y/h-ripple.y)*.53)*.92;
      return Math.sin(Math.PI*clamp((ripple.t-delay)/.46,0,1))**2;
    };
    const jump=Math.min(.19,h*.052/scale);
    gl.viewport(0,0,surface.width,surface.height);
    gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    gl.uniform4f(uniforms.camera,view.yaw,view.pitch,scale,view.center);
    gl.uniform4f(uniforms.frame,w,h,view.ox,view.oy);
    gl.uniform1f(uniforms.shadow,1);
    gl.disable(gl.DEPTH_TEST);gl.enable(gl.BLEND);gl.blendFuncSeparate(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA,gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
    for(let j=0;j<full+Number(!!loose);j++){
      const p=packs[j];
      if(p.height)continue;
      const g=view.project(p.x,0,p.z);
      g.turn=(p.a+view.yaw)*view.sp;
      shadow(c,g,g.y+g.s*.065,.84);
      put(p.x,level,p.z,p.a,1,1,0,0);
    }
    batch(flat);gl.disable(gl.BLEND);gl.enable(gl.DEPTH_TEST);gl.uniform1f(uniforms.shadow,0);
    for(let j=0;j<full;j++){
      const p=packs[j],start=(j+1)*unit;
      const age=play&&j>=full-18?motion.t-plan.time(start):1;
      const strap=play?easeBill(age/.155):1;
      const bounce=age<.25?.018*Math.sin(age*12.57):0;
      const lift=crest(p);
      put(p.x,p.height*level+bounce+lift*jump,p.z,p.a,17+j*2.4,1,strap+lift,level);
    }
    if(loose){
      const p=packs[full];
      const top=level*p.height+crest(p)*jump;
      if(unit===100&&scale>145){
        for(let i=0;i<loose;i++){
          const seed=(full*unit+i)*2.4;
          // A negative strap parameter identifies the layer of a loose sheet.
          put(p.x+.0006*Math.cos(seed),top+i*level/unit,p.z+.0004*Math.sin(seed),p.a+.001*Math.sin(seed*3),seed,1,-1-i,level/unit);
        }
      }else put(p.x,top,p.z,p.a,17+full*2.4,1,0,level*loose/unit);
    }
    batch(flat);
    if(play){
      // Every dollar has a landing time. Thin the visible stream down to
      // resolvable sheets when more than 1000 notes land per second.
      const end=Math.floor(plan.at(motion.t+.39)+1e-6);
      for(let j=count;j<end;){
        const k=Math.floor(j/unit),p=packs[k],first=k*unit;
        const last=Math.min(end,first+unit);
        // Pick stable indices for the lifetime of each pack. At high speed
        // the moving edge is sampled, but the landed height uses every bill.
        const period=plan.time(Math.min(plan.n,first+unit))-plan.time(first+1);
        const gap=k===0?1:Math.max(1,Math.ceil(.39*unit/(3.5*Math.max(.01,period))));
        for(let i=first+Math.ceil((j-first)/gap)*gap;i<last;i+=gap){
          const dt=plan.time(i+1)-motion.t;
          const span=i<6?.39:i<100?.084:.39;
          if(dt>span)continue;
          const t=clamp(1-dt/span,0,1);
          put(p.x,level*(p.height+(i%unit)/unit)+crest(p)*jump,p.z,p.a,(i%731)*2.4+1,t,0,Math.max(.0018,level/unit));
        }
        j=last;
      }
      gl.enable(gl.BLEND);
      batch(bend);gl.disable(gl.BLEND);
    }
    c.drawImage(surface,0,0,w,h);
    if(ripple){
      // Glints follow the world-space seals, including after a camera drag.
      const seen=new Set();
      for(let j=full-1;j>=0;j--){
        const p=packs[j],cell=p.r*12+p.k;
        if(seen.has(cell))continue;
        seen.add(cell);
        const f=crest(p);
        if(f<.03)continue;
        const g=view.project(p.x,(p.height+1)*level+f*jump,p.z);
        glow(c,g.x,g.y,Math.min(84,g.s*.5),'#ffb329',f*.67);
        c.save();c.translate(g.x,g.y);c.scale(1,.065);
        glow(c,0,0,Math.min(75,g.s*.47),'#fff9cb',f);
        c.restore();
        for(let k=0;k<4;k++){
          const a=k*2.4+p.id;
          glow(c,g.x+Math.cos(a)*g.s*.22,g.y-f*(.14+.066*k)*g.s,2+k,'#ffe28d',f);
        }
      }
    }
    if(key)base.bg.getContext('2d').drawImage(c.canvas,0,0);
    if(play){
      for(let j=full-1;j>=Math.max(full-9,0);j--){
        const age=motion.t-plan.time((j+1)*unit);
        if(age>.5)break;
        const p=packs[j],g=view.project(p.x,(p.height+1)*level,p.z);
        const f=clamp(age*2,0,1),burst=Math.sin(Math.sqrt(f)*Math.PI);
        const major=(j+1)%10===0||!j;
        glow(c,g.x,g.y,g.s*.57,'#ffb427',burst*(major?.64:.28));
        for(let k=0;k<(major?20:6);k++){
          const a=k*2.4+j;
          glow(c,g.x+Math.cos(a)*g.s*(.04+f*.51),g.y+Math.sin(a)*g.s*.28*f-f*.25*g.s,2+k%4,'#ffe69a',burst);
        }
        if(major){
          c.save();c.translate(g.x,g.y);c.scale(1,.035);
          glow(c,0,0,g.s*1.12,'#fff8c2',burst);c.restore();
        }
      }
    }
  };


  return {draw,ok:()=>!gl.isContextLost(),free(){
    for(const b of [inst,bend.b,flat.b])gl.deleteBuffer(b);
    gl.deleteTexture(texture);gl.deleteProgram(pr);surface.width=surface.height=1;
    gl.getExtension('WEBGL_lose_context')?.loseContext();
  }};
}

function drawSprite(c, img, x, y, size, a, tilt = 1, skew = 0) {
  const sn = (Math.sin(a) * size) / img.width;
  const cs = (Math.cos(a) * size) / img.width;
  c.setTransform(cs, sn, -sn * tilt + cs * skew, cs * tilt + sn * skew, x, y);
  c.drawImage(img, -img.width / 2, -img.height / 2);
}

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

function composeVault(w,h,canvas,plan){
  const bg=bitmap(canvas.width,canvas.height),rng=random(321);
  const scale=Math.min(1.5,Math.sqrt((w*h)/300000)),sprites=treasureSprites();
  const table=chamber(w,h,canvas),note=certificate(plan.face),geom=geometry(w,h,plan);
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
    w,h,bg: bg.canvas,
    table,note,geom,plan,staticCount:-1,breakout, sprites, cracks:null,
  };
}

// ── Interactive Cash Vault Stage Binding ────────────────────────────────────
let welcomed=false;
export function bindCashCannonStage(scope, data) {
  const stage = scope?.querySelector('[data-cash-vault]');
  if (!stage) return;
  const sec = stage.closest('section') || stage.parentElement;
  whenVisible(stage, () => initCashCannonStage(stage, sec, data), sec || stage);
}

function initCashCannonStage(stage, sec, data) {
  const canvas = stage.querySelector('canvas');
  if (!canvas) return;
  const c = canvas.getContext('2d', { alpha: false });


  const realTotal = ledger(data.finops).total;
  const plan=cashPlan(realTotal);
  const resetCam=stage.querySelector('[data-cash-view]');
  const cam={yaw:0,pitch:0,wave:null};let drag=null,stack3d;
  const dropGPU=()=>{stack3d?.free();stack3d=null};

  let progress = 1; // 0..1 across [0 .. realTotal]
  let activeTotal = realTotal;
  let replaying = false;
  let scrubbing = false;
  let replayElapsed = 0;
  let motion=null,rate=1,entry=!welcomed&&plan.n>0;
  const REPLAY_DURATION=plan.duration;
  // UI elements inside the vault card
  const billPill = stage.querySelector('[data-vault-breakdown]');

  const replayBtn = stage.querySelector('[data-vault-replay]');
  const resetBtn = sec?.querySelector('[data-vault-reset]');
  const scrubber = sec?.querySelector('[data-vault-scrubber]');
  const milestoneBtns = [...(sec?.querySelectorAll('[data-vault-milestone]') || [])];


  const progressToUsd=p=>clamp(p,0,1)*realTotal;
  const usdToProgress=u=>realTotal>0?clamp(u/realTotal,0,1):1;
  const resumeAt=()=>{
    replayElapsed=plan.time(Math.min(plan.n,activeTotal));
  };
  const syncHud = (vm) => {
    const isHistory = progress < 1 && realTotal >= 1;
    const balance=stage.querySelector('[data-vault-value]');
    balance.textContent=reserveAmount.format(vm.total);
    balance.style.setProperty('--digits',String(Math.max(10,balance.textContent.length)));
    if (billPill) {
      const count=Math.floor((vm.total+.000001)/plan.face);
      billPill.textContent=count.toLocaleString('en-US')+' 张';
    }
    if (resetBtn) resetBtn.hidden = !isHistory && !replaying && !motion;
    if (replayBtn) {
  
      replayBtn.classList.toggle('is-active', replaying);
    }
    if (replayBtn)replayBtn.textContent=replaying?'Ⅱ 暂停':motion||progress<1?'▶ 继续叠钞':'▶ 逐张叠钞';
    if (scrubber && !scrubbing) {
      const sv = Math.round(progress * 1000);
      scrubber.value = String(sv);
      scrubber.style.setProperty('--vault-scrub-pct', `${(progress * 100).toFixed(1)}%`);
    }

    milestoneBtns.forEach((btn) => {
      const mUsd = Number(btn.getAttribute('data-vault-milestone') || 0);
      const active = vm.tier.minUsd === mUsd && vm.total >= 1;
      btn.classList.toggle('is-current', active);
    });
  };

  let t = 0;
  let climaxClock = 0; // 0..10s cinematic cycle when fill >= 1.0
  let cachedMetrics, hudAge=0;
  let base = null;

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
    releaseCanvas(base.table);releaseCanvas(base.note);
    releaseCanvas(base.bg);
    base = null;
  };
  const evictVault = () => {

    freePile();dropGPU();
    bursts.length = 0;
    releaseAllVaultCaches();
  };
  const { on, redraw, activate } = scene(canvas, (w, h, dt, reduce) => {
    if (!reduce) t += dt;
    if(entry&&!welcomed){
      const bounds=canvas.getBoundingClientRect();
      if(reduce||Math.min(innerHeight,bounds.bottom)-Math.max(0,bounds.top)>Math.min(h*.53,innerHeight*.52)){
        welcomed=true;entry=false;
        if(!reduce&&!replaying&&progress===1){
          const start=Math.floor(plan.at(Math.max(0,plan.duration-4.7)));
          activeTotal=start*plan.face;progress=usdToProgress(activeTotal);
          resumeAt();replaying=true;
        }
      }
    }
    if(cam.wave){
      cam.wave.t+=dt;
      if(cam.wave.t>1.57||reduce)cam.wave=null;
    }
    if (replaying) {
      replayElapsed=Math.min(REPLAY_DURATION,replayElapsed+dt*rate);
      const v=plan.at(replayElapsed);
      const tail=clamp((replayElapsed-REPLAY_DURATION+.54)/.54,0,1);
      activeTotal=Math.max(activeTotal,Math.floor(v+.000001)+(realTotal-plan.n)*tail);
      motion=reduce?null:{v,t:replayElapsed};
      if(replayElapsed>=REPLAY_DURATION){
        activeTotal=realTotal;replaying=false;motion=null;
        if(!reduce&&plan.n>=100&&stack3d?.ok())cam.wave={x:.5,y:.62,t:0};
      }
      progress=usdToProgress(activeTotal);
    }
    if(!cachedMetrics||cachedMetrics.total!==activeTotal)cachedMetrics=vaultMetrics(activeTotal);
    const vm=cachedMetrics;
    const hudKey = `${vm.tierBadge}:${vm.fillPct}:${Math.round(vm.total*100)}:${Math.round(progress * 100)}:${replaying}`;
    hudAge+=dt;
    if (hudKey !== lastHudKey && (!lastHudKey||!replaying||hudAge>=.016)) {
      hudAge=0;
      lastHudKey = hudKey;
      syncHud(vm);
    }

    if(!base||base.w!==w||base.h!==h||base.bg.width!==canvas.width||base.bg.height!==canvas.height){
      freePile();dropGPU();base=composeVault(w,h,canvas,plan);
      try{stack3d=makeCash3D(canvas,base.note,plan)}catch(e){console.warn(e)}
      canvas.dataset.renderer=stack3d?'webgl2':'2d';
      resetCam.hidden=!stack3d;
    }
    if(vm.isOverflow && base.face!==vm.noteFace){
      base.face=vm.noteFace;
      base.primaryBills=banknotes(vm.noteFace);

    }
    if(vm.isOverflow&&!base.cracks)base.cracks=buildCrackWeb(w,h);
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
    if(stack3d?.ok()){
      c.drawImage(base.table,0,0,w,h);
      stack3d.draw(c,base,vm.total,motion,reduce,cam);
    }else cashFrame(c,base,vm.total,motion,reduce);
    if(vm.total<1){cam.wave=null;return replaying}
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
    if(!entry&&!replaying&&!scrubbing&&!cam.wave&&!bursts.length&&vm.fill<.78)return false;
    return replaying || scrubbing || cam.wave || bursts.length > 0 || (vm.isOverflow && climaxClock >= 3.2 && climaxClock < 8.4) ? true : 'ambient';
  }, evictVault, 60, 30, evictVault);


  if(resetCam)on(resetCam,'click',()=>{cam.yaw=cam.pitch=0;activate();redraw()});
  const speedBtn=stage.querySelector('[data-note-speed]');
  if(speedBtn)on(speedBtn,'click',()=>{
    rate=rate===1?.5:rate===.5?.25:rate===.25?2:1;
    speedBtn.textContent=rate+'×';
    if(!replaying&&progress===1)replayBtn?.click();
  });

  // Initial HUD sync
  syncHud(vaultMetrics(activeTotal));

  on(canvas,'pointerdown',e=>{
    if(e.button!==0)return;
    canvas.setPointerCapture(e.pointerId);drag={x:e.clientX,y:e.clientY,...cam,move:false};
  });
  on(canvas,'pointermove',e=>{
    if(!drag||!stack3d)return;
    const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
    if(Math.hypot(dx,dy)>4)drag.move=true;
    if(!drag.move)return;
    cam.yaw=clamp(drag.yaw-dx*.005,-.94,.94);
    cam.pitch=clamp(drag.pitch+dy*.003,-.29,.33);
    activate();redraw();
  });
  on(canvas,'pointercancel',()=>{drag=null});
  on(canvas,'pointerup',e=>{
    if(!drag)return;
    const moved=drag.move;drag=null;
    if(moved)return;
    const nx = e.offsetX / Math.max(1, canvas.clientWidth);
    const ny = e.offsetY / Math.max(1, canvas.clientHeight);
    if(!cachedMetrics||cachedMetrics.total!==activeTotal)cachedMetrics=vaultMetrics(activeTotal);
    const vm=cachedMetrics;
    if (vm.total >= 1 && !window.matchMedia('(prefers-reduced-motion: reduce)').matches){
      if(stack3d?.ok())cam.wave={x:nx,y:ny,t:0};
      else spawnBurst(nx,ny,vm);
    }
    if (vm.isOverflow && (climaxClock < 3.2 || climaxClock > 7.8)) {
      climaxClock = 4.65;
    }
    activate();
    redraw();
  });

  // A deliberate seek or button press always wins over the first reveal.
  const claim=()=>{welcomed=true;entry=false;cam.wave=null};
  on(sec,'pointerdown',claim,{capture:true});
  on(sec,'keydown',claim,{capture:true});
  if (scrubber) {
    const applyScrub = () => {
      claim();
      motion=null;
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
      claim();
      if (realTotal < 1) return;
      if (replaying) {
        replaying = false;
      } else {
        replaying = true;
        if (progress >= 1 && !motion) {
          progress = 0;
          activeTotal = 0;
          bursts.length = 0;
        }
        if(!motion)resumeAt();
      }
      lastHudKey = '';
      activate();
      redraw();
    });
  }

  if (resetBtn) {
    on(resetBtn, 'click', () => {
      replaying = false;
      scrubbing = false;motion=null;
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
      motion=null;
      const target = Math.min(realTotal, mUsd >= VAULT_CAPACITY_USD ? realTotal : mUsd * 1.15);
      progress = usdToProgress(target);
      activeTotal = progressToUsd(progress);
      lastHudKey = '';
      activate();
      redraw();
    });
  });
}
