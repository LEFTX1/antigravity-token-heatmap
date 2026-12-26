// Editorial Collector Poster Studio Renderer
// 1080x1920 Portrait Chronicle (9:16) & 1920x1080 Widescreen Spread (16:9)
// Print Editions: 'dark' (Obsidian Aurora), 'light' (Ivory Archival Print), 'gold' (Sovereign Black-Gold)
import { interpolatePalette } from '../utils/color_scale.js';
import { getShowcaseMedals, resolveHallRank } from '../utils/format.js';
import { getModelBrandSpec, GEMINI_SPARK_D, CLAUDE_BURST_D } from './icons.js';
import { drawCosmicUniverseBackdrop } from './sphere_pile.js';
import { worlds, space, disk } from './observatory.js';
import { glow, random, tau } from './scene.js';
import { surface } from './planet_art.js';
import { tokensToMeters, formatAltitude, resolveAltitudeStage, WORLD_TREE_MILESTONES } from './world_tree.js';
import { vaultMetrics } from './cash_cannon.js';
import { LY, AU, UNIVERSE } from './growth.js';
import { getModelElementSpec } from './element_artifacts.js';

const FONT = '"Microsoft YaHei", "PingFang SC", system-ui, sans-serif';
const MONO = '"Cascadia Mono", Consolas, "Microsoft YaHei", monospace';
const POSTER_EXCLUDE_BADGES = ['tp_cache_saved', 'fun_finops'];
const POSTER_SCALE = 2.5;

function fmtNum(n) {
  const v = Number(n || 0);
  if (v >= 1_000_000_000) return `${(v / 1_000_000_000).toFixed(2)}B`;
  if (v >= 1_000_000) return `${(v / 1_000_000).toFixed(2)}M`;
  if (v >= 1_000) return `${(v / 1_000).toFixed(1)}k`;
  return String(v);
}

function fmtTurns(n, compact = false) {
  const v = Math.round(Number(n || 0));
  if (compact && v >= 1_000) return `${(v / 1_000).toFixed(1).replace(/\.0$/, '')}k轮`;
  return `${v.toLocaleString()}轮`;
}

function drawGradBar(ctx, x, y, w, h, ratio, c0, c1, pal) {
  roundRect(ctx, x, y, w, h, h / 2);
  ctx.fillStyle = pal.barTrack;
  ctx.fill();
  const fw = Math.max(14, Math.round(w * Math.max(0.08, Math.min(1, ratio))));
  const g = ctx.createLinearGradient(x, 0, x + fw, 0);
  g.addColorStop(0, c0);
  g.addColorStop(1, c1);
  roundRect(ctx, x, y, fw, h, h / 2);
  ctx.fillStyle = g;
  ctx.fill();
}

function roundRect(ctx, x, y, w, h, r) {
  const rr = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

function drawPolygon(ctx, pts) {
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
  ctx.closePath();
}

function hexToRgb(hex) {
  const h = String(hex || '').replace('#', '');
  if (h.length !== 6) return [148, 163, 184];
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}

function rgba(hex, a) {
  const [r, g, b] = hexToRgb(hex);
  return `rgba(${r}, ${g}, ${b}, ${a})`;
}

function sampleGoldHeatmap(t) {
  const stops = [
    [0.0, [68, 43, 11]],
    [0.25, [128, 69, 10]],
    [0.5, [186, 107, 10]],
    [0.75, [240, 165, 22]],
    [1.0, [254, 240, 138]],
  ];
  const u = Math.max(0, Math.min(1, Number(t || 0)));
  for (let i = 0; i < stops.length - 1; i++) {
    const [t0, c0] = stops[i];
    const [t1, c1] = stops[i + 1];
    if (u <= t1 || i === stops.length - 2) {
      const f = t1 > t0 ? (u - t0) / (t1 - t0) : 0;
      const r = Math.round(c0[0] + (c1[0] - c0[0]) * f);
      const g = Math.round(c0[1] + (c1[1] - c0[1]) * f);
      const b = Math.round(c0[2] + (c1[2] - c0[2]) * f);
      return { bg: `rgb(${r},${g},${b})`, t: u };
    }
  }
  return { bg: 'rgb(254,240,138)', t: u };
}

function themeColorForRatio(t, pal) {
  if (pal.theme === 'gold') return sampleGoldHeatmap(t);
  return interpolatePalette(t, pal.isLight);
}

function drawClampedText(ctx, text, x, y, maxW, align = 'left') {
  const raw = String(text ?? '');
  ctx.textAlign = align;
  if (ctx.measureText(raw).width <= maxW) {
    ctx.fillText(raw, x, y);
    ctx.textAlign = 'left';
    return;
  }
  let lo = 0;
  const chars = Array.from(raw);
  let hi = chars.length;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    if (ctx.measureText(chars.slice(0, mid).join('') + '…').width <= maxW) lo = mid;
    else hi = mid - 1;
  }
  ctx.fillText(chars.slice(0, lo).join('') + '…', x, y);
  ctx.textAlign = 'left';
}

function wrapLines(ctx, text, maxW, maxLines = 2) {
  const s = String(text ?? '').trim();
  if (!s) return [];
  const lines = [];
  let cur = '';
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (ctx.measureText(cur + ch).width <= maxW) {
      cur += ch;
    } else {
      if (lines.length === maxLines - 1) {
        let tail = cur + s.slice(i);
        while (tail.length > 1 && ctx.measureText(tail + '…').width > maxW) {
          tail = tail.slice(0, -1);
        }
        lines.push(tail + '…');
        return lines;
      }
      lines.push(cur);
      cur = ch;
    }
  }
  if (cur) lines.push(cur);
  return lines;
}

function drawWrappedText(ctx, text, x, y, maxW, lineH, maxLines = 2, align = 'left') {
  const lines = wrapLines(ctx, text, maxW, maxLines);
  ctx.textAlign = align;
  lines.forEach((ln, idx) => ctx.fillText(ln, x, y + idx * lineH));
  ctx.textAlign = 'left';
  return lines.length;
}

function getPalette(theme) {
  if (theme === 'gold') {
    return {
      theme: 'gold',
      isLight: false,
      bg0: '#070609',
      bg1: '#141008',
      glowA: 'rgba(251, 191, 36, 0.19)',
      glowB: 'rgba(217, 119, 6, 0.13)',
      glowC: 'rgba(245, 158, 11, 0.11)',
      dotGrid: 'rgba(251, 191, 36, 0.085)',
      ringLine: 'rgba(251, 191, 36, 0.08)',
      card: 'rgba(15, 11, 7, 0.72)',
      cardSub: 'rgba(10, 8, 5, 0.78)',
      cardBorder: 'rgba(251, 191, 36, 0.36)',
      hairline: 'rgba(245, 158, 11, 0.22)',
      fg: '#fefce8',
      fgSub: '#e7e5e4',
      fgMuted: '#b8b0a6',
      accent: '#fbbf24',
      accentSoft: 'rgba(251, 191, 36, 0.15)',
      heroGrad: ['#ffffff', '#fde047', '#f59e0b'],
      topGrad: ['#fef08a', '#fbbf24', '#d97706', '#78350f'],
      gold: '#fde047',
      sky: '#fcd34d',
      purple: '#fb923c',
      orange: '#f97316',
      pink: '#f59e0b',
      mythicText: '#fde047',
      mythicBorder: 'rgba(251, 191, 36, 0.65)',
      ramp0: '#1c1813',
      peakStroke: '#fef9c3',
      radarTrack: 'rgba(251, 191, 36, 0.16)',
      barTrack: 'rgba(251, 191, 36, 0.11)',
    };
  }
  if (theme === 'light') {
    return {
      theme: 'light',
      isLight: true,
      bg0: '#f7f3ea',
      bg1: '#eae3d3',
      glowA: 'rgba(4, 120, 87, 0.10)',
      glowB: 'rgba(3, 105, 161, 0.08)',
      glowC: 'rgba(180, 83, 9, 0.08)',
      dotGrid: 'rgba(28, 25, 23, 0.06)',
      ringLine: 'rgba(15, 23, 42, 0.05)',
      card: 'rgba(255, 253, 249, 0.80)',
      cardSub: 'rgba(245, 240, 230, 0.84)',
      cardBorder: 'rgba(176, 165, 144, 0.56)',
      hairline: 'rgba(15, 23, 42, 0.11)',
      fg: '#0f172a',
      fgSub: '#334155',
      fgMuted: '#526075',
      accent: '#047857',
      accentSoft: 'rgba(4, 120, 87, 0.11)',
      heroGrad: ['#064e3b', '#047857', '#0369a1'],
      topGrad: ['#047857', '#0d9488', '#0284c7', '#b45309'],
      gold: '#b45309',
      sky: '#0369a1',
      purple: '#6d28d9',
      orange: '#c2410c',
      pink: '#be185d',
      mythicText: '#7c3aed',
      mythicBorder: 'rgba(124, 58, 237, 0.42)',
      ramp0: '#e6dfd0',
      peakStroke: '#b45309',
      radarTrack: 'rgba(15, 23, 42, 0.11)',
      barTrack: 'rgba(15, 23, 42, 0.08)',
    };
  }
  return {
    theme: 'dark',
    isLight: false,
    bg0: '#050811',
    bg1: '#0b1222',
    glowA: 'rgba(61, 224, 102, 0.16)',
    glowB: 'rgba(56, 189, 248, 0.14)',
    glowC: 'rgba(168, 85, 247, 0.12)',
    dotGrid: 'rgba(148, 163, 184, 0.08)',
    ringLine: 'rgba(148, 163, 184, 0.065)',
    card: 'rgba(10, 17, 32, 0.71)',
    cardSub: 'rgba(7, 12, 23, 0.76)',
    cardBorder: 'rgba(100, 124, 158, 0.44)',
    hairline: 'rgba(148, 163, 184, 0.17)',
    fg: '#f8fafc',
    fgSub: '#cbd5e1',
    fgMuted: '#94a3b8',
    accent: '#3de066',
    accentSoft: 'rgba(61, 224, 102, 0.14)',
    heroGrad: ['#ffffff', '#6ee7b7', '#38bdf8'],
    topGrad: ['#38bdf8', '#3de066', '#a855f7', '#f472b6'],
    gold: '#fbbf24',
    sky: '#38bdf8',
    purple: '#c084fc',
    orange: '#fb923c',
    pink: '#f472b6',
    mythicText: '#e879f9',
    mythicBorder: 'rgba(168, 85, 247, 0.56)',
    ramp0: '#151e2e',
    peakStroke: '#fef08a',
    radarTrack: 'rgba(148, 163, 184, 0.16)',
    barTrack: 'rgba(255, 255, 255, 0.08)',
  };
}

function drawAtmosphericCanvas(ctx, W, H, pal, focalX, focalY, spheresList = []) {
  drawCosmicUniverseBackdrop(ctx, W, H, pal, spheresList, focalX, focalY);
}

function drawEditorialTicketFrame(ctx, W, H, margin, notchY, pal) {
  ctx.save();
  roundRect(ctx, margin, margin, W - margin * 2, H - margin * 2, 24);
  ctx.clip();
  const topBar = ctx.createLinearGradient(margin, margin, W - margin, margin);
  pal.topGrad.forEach((col, i) => topBar.addColorStop(i / Math.max(1, pal.topGrad.length - 1), col));
  ctx.fillStyle = topBar;
  ctx.fillRect(margin, margin, W - margin * 2, 4.5);
  ctx.restore();

  roundRect(ctx, margin, margin, W - margin * 2, H - margin * 2, 24);
  ctx.strokeStyle = pal.cardBorder;
  ctx.lineWidth = 1.4;
  ctx.stroke();

  ctx.strokeStyle = pal.accent;
  ctx.globalAlpha = 0.5;
  ctx.lineWidth = 1.5;
  const tk = 10;
  [
    [margin + 16, margin + 16, 1, 1],
    [W - margin - 16, margin + 16, -1, 1],
    [margin + 16, H - margin - 16, 1, -1],
    [W - margin - 16, H - margin - 16, -1, -1],
  ].forEach(([cx, cy, dx, dy]) => {
    ctx.beginPath();
    ctx.moveTo(cx, cy + dy * tk);
    ctx.lineTo(cx, cy);
    ctx.lineTo(cx + dx * tk, cy);
    ctx.stroke();
  });
  ctx.globalAlpha = 1;

  if (notchY > 0) {
    ctx.save();
    ctx.setLineDash([7, 7]);
    ctx.strokeStyle = pal.cardBorder;
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(margin + 22, notchY);
    ctx.lineTo(W - margin - 22, notchY);
    ctx.stroke();
    ctx.restore();

    [margin, W - margin].forEach((nx) => {
      ctx.beginPath();
      ctx.arc(nx, notchY, 13, 0, Math.PI * 2);
      ctx.fillStyle = pal.bg0;
      ctx.fill();
      ctx.strokeStyle = pal.cardBorder;
      ctx.lineWidth = 1.4;
      ctx.stroke();
    });
  }
}

function drawCardBox(ctx, x, y, w, h, r, pal, accentTop = null, borderOverride = null) {
  ctx.save();
  if (pal.isLight) {
    ctx.shadowColor = 'rgba(28, 25, 23, 0.065)';
    ctx.shadowBlur = 16;
    ctx.shadowOffsetY = 5;
  } else {
    ctx.shadowColor = 'rgba(0, 0, 0, 0.36)';
    ctx.shadowBlur = 20;
    ctx.shadowOffsetY = 7;
  }
  roundRect(ctx, x, y, w, h, r);
  ctx.fillStyle = pal.card;
  ctx.fill();
  ctx.restore();

  roundRect(ctx, x, y, w, h, r);
  ctx.strokeStyle = borderOverride || pal.cardBorder;
  ctx.lineWidth = 1.25;
  ctx.stroke();

  // Frosted observatory glass top specular sheen
  ctx.save();
  roundRect(ctx, x + 1, y + 1, w - 2, h - 2, Math.max(2, r - 1));
  ctx.clip();
  const sheen = ctx.createLinearGradient(x, y, x, y + Math.min(72, h * 0.32));
  sheen.addColorStop(0, pal.isLight ? 'rgba(255,255,255,0.52)' : 'rgba(255,255,255,0.065)');
  sheen.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = sheen;
  ctx.fillRect(x, y, w, Math.min(72, h * 0.32));
  ctx.restore();

  ctx.save();
  roundRect(ctx, x, y, w, h, r);
  ctx.clip();
  if (accentTop) {
    const g = ctx.createLinearGradient(x, y, x + w, y);
    g.addColorStop(0, accentTop);
    g.addColorStop(0.7, rgba(accentTop.startsWith('#') ? accentTop : '#38bdf8', 0.25));
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x, y, w, 3.2);
  } else {
    ctx.fillStyle = pal.isLight ? 'rgba(255,255,255,0.9)' : 'rgba(255,255,255,0.06)';
    ctx.fillRect(x, y, w, 1.2);
  }
  ctx.restore();
}

function drawPill(ctx, x, y, txt, fgCol, bgCol, borderCol, dotCol = null, h = 32, fontPx = 14.5, padX = 12) {
  ctx.font = `bold ${fontPx}px ${FONT}`;
  const dotSpace = dotCol ? 12 : 0;
  const pw = Math.ceil(ctx.measureText(txt).width + padX * 2 + dotSpace);
  roundRect(ctx, x, y, pw, h, h / 2);
  ctx.fillStyle = bgCol;
  ctx.fill();
  if (borderCol) {
    ctx.strokeStyle = borderCol;
    ctx.lineWidth = 1.1;
    ctx.stroke();
  }
  if (dotCol) {
    ctx.beginPath();
    ctx.arc(x + padX + 1, y + h / 2, 3.8, 0, Math.PI * 2);
    ctx.fillStyle = dotCol;
    ctx.fill();
  }
  ctx.fillStyle = fgCol;
  ctx.textBaseline = 'middle';
  ctx.fillText(txt, x + padX + dotSpace, y + h / 2 + 0.5);
  ctx.textBaseline = 'alphabetic';
  return pw;
}

function drawSectionHeader(ctx, x, y, w, numTag, title, rightTxt, rightCol, pal, padX = 20) {
  const cy = y + 29;
  ctx.font = `bold 14px ${MONO}`;
  const tagW = ctx.measureText(numTag).width + 15;
  roundRect(ctx, x + padX, cy - 13, tagW, 26, 7);
  ctx.fillStyle = pal.accentSoft;
  ctx.fill();
  ctx.fillStyle = pal.accent;
  ctx.textBaseline = 'middle';
  ctx.fillText(numTag, x + padX + 7.5, cy + 0.5);

  const titleX = x + padX + tagW + 10;
  let rightSpace = 0;
  if (rightTxt) {
    ctx.font = `bold 16px ${FONT}`;
    rightSpace = Math.min(w * 0.48, ctx.measureText(rightTxt).width + 16);
    ctx.fillStyle = rightCol || pal.fgMuted;
    ctx.textAlign = 'right';
    drawClampedText(ctx, rightTxt, x + w - padX, cy + 0.5, rightSpace, 'right');
    ctx.textAlign = 'left';
  }
  ctx.fillStyle = pal.fg;
  ctx.font = `bold 22.5px ${FONT}`;
  drawClampedText(ctx, title, titleX, cy + 0.5, w - padX * 2 - tagW - 14 - rightSpace, 'left');
  ctx.textBaseline = 'alphabetic';
}

function drawBrandPrism(ctx, x, y, sz, pal) {
  const cols = pal.theme === 'gold'
    ? ['#fbbf24', '#fde047', '#f59e0b', '#fef08a']
    : pal.isLight
      ? ['#047857', '#0d9488', '#0369a1', '#b45309']
      : ['#0e8f6b', '#3de066', '#38bdf8', '#e2f946'];
  const g = ctx.createLinearGradient(x, y, x + sz, y + sz);
  g.addColorStop(0, cols[2]);
  g.addColorStop(0.55, cols[1]);
  g.addColorStop(1, cols[3]);
  roundRect(ctx, x, y, sz, sz, sz * 0.28);
  ctx.fillStyle = pal.accentSoft;
  ctx.fill();
  ctx.strokeStyle = g;
  ctx.lineWidth = 1.7;
  ctx.stroke();

  const pad = sz * 0.22;
  const gap = sz * 0.1;
  const cell = (sz - pad * 2 - gap) / 2;
  for (let i = 0; i < 4; i++) {
    const cx = x + pad + (i % 2) * (cell + gap);
    const cy = y + pad + Math.floor(i / 2) * (cell + gap);
    roundRect(ctx, cx, cy, cell, cell, cell * 0.28);
    ctx.fillStyle = cols[i];
    ctx.fill();
  }
}

function drawCanvasModelBadge(ctx, modelId, x, cy, sz, pal) {
  const spec = getModelBrandSpec(modelId);
  const r = sz * 0.26;
  const g = ctx.createLinearGradient(x, cy - sz / 2, x + sz, cy + sz / 2);
  g.addColorStop(0, spec.grad[0]);
  g.addColorStop(1, spec.grad[1]);

  ctx.save();
  roundRect(ctx, x, cy - sz / 2, sz, sz, r);
  ctx.fillStyle = pal.isLight ? 'rgba(15, 23, 42, 0.05)' : 'rgba(255, 255, 255, 0.06)';
  ctx.fill();
  ctx.strokeStyle = g;
  ctx.lineWidth = 1.5;
  ctx.stroke();

  const cx = x + sz / 2;
  ctx.strokeStyle = g;
  ctx.fillStyle = g;
  if (spec.family === 'agy') {
    const sc = sz / 36;
    ctx.save();
    ctx.translate(x, cy - sz / 2);
    ctx.scale(sc, sc);
    ctx.beginPath();
    ctx.moveTo(9.5, 26.5);
    ctx.bezierCurveTo(12.5, 14, 15.2, 8.5, 18, 8.5);
    ctx.bezierCurveTo(20.8, 8.5, 23.5, 14, 26.5, 26.5);
    ctx.lineWidth = 2.6;
    ctx.lineCap = 'round';
    ctx.stroke();
    ctx.translate(13.2, 14.5);
    ctx.scale(0.4, 0.4);
    ctx.fill(new Path2D(GEMINI_SPARK_D));
    ctx.restore();
  } else if (spec.family && spec.family.startsWith('gemini')) {
    const sc = (sz * 0.64) / 24;
    ctx.save();
    ctx.translate(cx - 12 * sc, cy - 12 * sc);
    ctx.scale(sc, sc);
    ctx.fill(new Path2D(GEMINI_SPARK_D));
    ctx.restore();
  } else if (spec.family && spec.family.startsWith('claude')) {
    const sc = (sz * 0.66) / 256;
    ctx.save();
    ctx.translate(cx - 128 * sc, cy - 128.5 * sc);
    ctx.scale(sc, sc);
    ctx.fill(new Path2D(CLAUDE_BURST_D));
    ctx.restore();
  } else {
    const rr = sz * 0.25;
    roundRect(ctx, cx - rr, cy - rr, rr * 2, rr * 2, 2.5);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx, cy, rr * 0.35, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

// 24-Hour Polar Sunburst Clock (High-Contrast Readable Typography)
function drawRadialChronotype(ctx, hourlyCalls, cx, cy, outerR, pal, chronoDesc = '') {
  const safeCalls = Array.isArray(hourlyCalls) && hourlyCalls.length === 24 ? hourlyCalls : new Array(24).fill(0);
  const small=outerR<60;
  const innerR = small?outerR*.68:outerR*.46;
  const rawMax = Math.max(0, ...safeCalls);
  const maxBar = Math.max(1, rawMax);
  const peakHr = rawMax > 0 ? safeCalls.indexOf(rawMax) : -1;

  const aura = ctx.createRadialGradient(cx, cy, innerR * 0.4, cx, cy, outerR * 1.16);
  aura.addColorStop(0, pal.accentSoft);
  aura.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = aura;
  ctx.beginPath();
  ctx.arc(cx, cy, outerR * 1.16, 0, Math.PI * 2);
  ctx.fill();

  [0.46, 0.74, 1.0].forEach((f, idx) => {
    ctx.beginPath();
    ctx.arc(cx, cy, outerR * f, 0, Math.PI * 2);
    ctx.strokeStyle = pal.radarTrack;
    ctx.lineWidth = idx === 2 ? 1.3 : 1;
    if (idx === 1) ctx.setLineDash([3, 4]);
    ctx.stroke();
    ctx.setLineDash([]);
  });

  for (let h = 0; h < 24; h++) {
    const angle = (h / 24) * Math.PI * 2 - Math.PI / 2;
    const ratio = (safeCalls[h] || 0) / maxBar;
    const len = innerR + (outerR - innerR) * (0.12 + 0.88 * ratio);
    const x1 = cx + Math.cos(angle) * innerR;
    const y1 = cy + Math.sin(angle) * innerR;
    const x2 = cx + Math.cos(angle) * len;
    const y2 = cy + Math.sin(angle) * len;

    ctx.save();
    if (h === peakHr) {
      ctx.shadowColor = pal.gold;
      ctx.shadowBlur = 12;
    }
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.strokeStyle = ratio > 0 ? themeColorForRatio(0.14 + 0.86 * ratio, pal).bg : pal.ramp0;
    ctx.lineWidth = Math.max(4.8, outerR * 0.06);
    ctx.lineCap = 'round';
    ctx.stroke();
    ctx.restore();

    if (h === peakHr) {
      ctx.beginPath();
      ctx.arc(x2, y2, 4.8, 0, Math.PI * 2);
      ctx.fillStyle = pal.gold;
      ctx.fill();
      ctx.strokeStyle = pal.isLight ? '#ffffff' : '#060a12';
      ctx.lineWidth = 1.6;
      ctx.stroke();
    }
  }

  ctx.fillStyle = pal.fgMuted;
  ctx.font = `bold 15px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  [
    [0, '00'],
    [6, '06'],
    [12, '12'],
    [18, '18'],
  ].forEach(([hr, lbl]) => {
    const a = (hr / 24) * Math.PI * 2 - Math.PI / 2;
    const lr = outerR + 18;
    ctx.fillText(lbl, cx + Math.cos(a) * lr, cy + Math.sin(a) * lr);
  });

  if(small){
    ctx.beginPath();ctx.arc(cx,cy,innerR-2,0,tau);
    ctx.fillStyle=pal.isLight?'#fffffc':'#0c1829';ctx.fill();
  }
  ctx.fillStyle = pal.fgSub;
  ctx.font='bold 14px '+FONT;
  ctx.fillText(small?'峰值':'峰值时刻',cx,cy-(small?10:14));
  ctx.fillStyle = pal.fg;
  ctx.font='bold '+(small?20:26)+'px '+FONT;
  ctx.fillText(peakHr >= 0 ? `${String(peakHr).padStart(2, '0')}:00` : '--:--', cx, cy + 13);
  if (chronoDesc) {
    ctx.fillStyle = pal.fgSub;
    ctx.font = `bold 14.5px ${FONT}`;
    ctx.fillText(chronoDesc.split('·')[0].trim(), cx, cy + outerR + 38);
  }
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
}

// 6-Axis Capability Radar (Large Readable Axis Pills)
function drawCanvasHexRadar(ctx, radarStats, cx, cy, r, pal) {
  const axes = Array.isArray(radarStats) && radarStats.length === 6 ? radarStats : [];
  if (!axes.length) return emptyPanel(ctx,cx-100,cy-54,200,60,pal,'暂无六维数据');
  const shortMap = pal.theme === 'gold'
    ? {
        code: ['代码', '#fde047'],
        think: ['推演', '#fbbf24'],
        cmd: ['终端', '#f59e0b'],
        scout: ['侦察', '#fcd34d'],
        swarm: ['集群', '#fb923c'],
        endurance: ['耐力', '#f97316'],
      }
    : pal.isLight
      ? {
          code: ['代码', '#047857'],
          think: ['推演', '#6d28d9'],
          cmd: ['终端', '#4338ca'],
          scout: ['侦察', '#0369a1'],
          swarm: ['集群', '#0d9488'],
          endurance: ['耐力', '#c2410c'],
        }
      : {
          code: ['代码', '#3de066'],
          think: ['推演', '#c084fc'],
          cmd: ['终端', '#818cf8'],
          scout: ['侦察', '#2dd4bf'],
          swarm: ['集群', '#38bdf8'],
          endurance: ['耐力', '#fb923c'],
        };

  const maxScore = Math.max(100, ...axes.map((ax) => Number(ax.score || 0)));
  const hasOverdrive = maxScore > 100;

  [0.34, 0.67, 1.0].forEach((f, idx) => {
    const pts = [];
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3 - Math.PI / 2;
      pts.push([cx + Math.cos(a) * r * f, cy + Math.sin(a) * r * f]);
    }
    drawPolygon(ctx, pts);
    ctx.strokeStyle = pal.radarTrack;
    ctx.lineWidth = idx === 2 ? 1.4 : 1;
    ctx.stroke();
  });

  if (hasOverdrive) {
    const basePts = [];
    const baseFrac = 100 / maxScore;
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3 - Math.PI / 2;
      basePts.push([cx + Math.cos(a) * r * baseFrac, cy + Math.sin(a) * r * baseFrac]);
    }
    ctx.save();
    ctx.setLineDash([4, 4]);
    drawPolygon(ctx, basePts);
    ctx.strokeStyle = pal.gold;
    ctx.globalAlpha = 0.72;
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.restore();
  }

  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3 - Math.PI / 2;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
    ctx.strokeStyle = pal.radarTrack;
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  const dataPts = axes.map((ax, i) => {
    const a = (i * Math.PI) / 3 - Math.PI / 2;
    const sc = Math.max(0.14, Math.min(1, Number(ax.score || 0) / maxScore));
    return [cx + Math.cos(a) * r * sc, cy + Math.sin(a) * r * sc];
  });

  const fillGrad = ctx.createRadialGradient(cx, cy, 4, cx, cy, r);
  fillGrad.addColorStop(0, rgba(hasOverdrive ? pal.gold : pal.sky, pal.isLight ? 0.18 : 0.26));
  fillGrad.addColorStop(1, rgba(pal.accent, pal.isLight ? 0.30 : 0.36));

  ctx.save();
  ctx.shadowColor = hasOverdrive ? pal.gold : pal.accent;
  ctx.shadowBlur = pal.isLight ? 6 : 14;
  drawPolygon(ctx, dataPts);
  ctx.fillStyle = fillGrad;
  ctx.fill();
  ctx.strokeStyle = hasOverdrive ? pal.gold : pal.accent;
  ctx.lineWidth = 2.6;
  ctx.stroke();
  ctx.restore();

  axes.forEach((ax, i) => {
    const a = (i * Math.PI) / 3 - Math.PI / 2;
    const [vx, vy] = dataPts[i];
    const [shortLbl, rawCol] = shortMap[ax.key] || [ax.label?.slice(0, 2) || '', pal.accent];
    const isOver = Number(ax.score || 0) > 100;
    const col = isOver ? pal.gold : rawCol;

    ctx.beginPath();
    ctx.arc(vx, vy, isOver ? 7.5 : 6.5, 0, Math.PI * 2);
    ctx.fillStyle = col;
    ctx.globalAlpha = isOver ? 0.32 : 0.25;
    ctx.fill();
    ctx.globalAlpha = 1;

    ctx.beginPath();
    ctx.arc(vx, vy, isOver ? 4.3 : 3.8, 0, Math.PI * 2);
    ctx.fillStyle = col;
    ctx.fill();
    ctx.strokeStyle = pal.isLight ? '#ffffff' : '#060a12';
    ctx.lineWidth = 1.6;
    ctx.stroke();

    const lr = r + (i === 0 || i === 3 ? 20 : 46);
    const lx = cx + Math.cos(a) * lr;
    const ly = cy + Math.sin(a) * lr;
    const pillTxt = `${shortLbl} ${ax.score}`;
    ctx.font = `bold 16px ${FONT}`;
    const pw = ctx.measureText(pillTxt).width + 20;
    const ph = 30;

    roundRect(ctx, lx - pw / 2, ly - ph / 2, pw, ph, 15);
    ctx.fillStyle = pal.cardSub;
    ctx.fill();
    ctx.strokeStyle = col;
    ctx.globalAlpha = isOver ? 0.9 : 0.68;
    ctx.lineWidth = isOver ? 1.7 : 1.3;
    ctx.stroke();
    ctx.globalAlpha = 1;

    ctx.fillStyle = isOver ? pal.gold : pal.fg;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(pillTxt, lx, ly + 0.5);
  });
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
}

// Physical Metallic Vector Medal drawn directly onto Canvas2D
function drawCanvasMedal(ctx, badge, cx, cy, r, pal) {
  const lv = Math.max(0, Math.min(10, Number(badge?.level || 0)));
  const rimStops = [
    ['#475569', '#1e293b'],
    ['#94a3b8', '#475569', '#1e293b'],
    ['#e2e8f0', '#94a3b8', '#334155'],
    ['#fdba74', '#c26d38', '#6b2f0e'],
    ['#ffffff', '#cbd5e1', '#64748b'],
    ['#fef9c3', '#f59e0b', '#92400e'],
    ['#ecfeff', '#22d3ee', '#0e7490'],
    ['#d1fae5', '#10b981', '#065f46'],
    ['#fae8ff', '#a855f7', '#581c87'],
    ['#ffffff', '#38bdf8', '#a855f7'],
    ['#fef08a', '#fb7185', '#c084fc', '#38bdf8', '#4ade80'],
  ][lv] || ['#475569', '#1e293b'];

  const wellStops = [
    ['#1e293b', '#0b101b'],
    ['#1e3a5f', '#0b1526'],
    ['#134e4a', '#061a1c'],
    ['#5c280b', '#1c0a03'],
    ['#1d4ed8', '#0f172a'],
    ['#5c1d0c', '#1c0703'],
    ['#0c4a6e', '#041422'],
    ['#065f46', '#022018'],
    ['#4c1d95', '#160529'],
    ['#1e1b4b', '#05081a'],
    ['#3b0764', '#064e3b'],
  ][lv] || ['#1e293b', '#0b101b'];

  const inkColors = [
    '#64748b', '#93c5fd', '#99f6e4', '#fed7aa', '#ffffff',
    '#fef08a', '#67e8f9', '#a7f3d0', '#f5d0fe', '#bae6fd', '#fef9c3',
  ];
  const hiColors = [
    '#94a3b8', '#60a5fa', '#2dd4bf', '#fde047', '#38bdf8',
    '#fb7185', '#a5f3fc', '#fde047', '#f472b6', '#f472b6', '#4ade80',
  ];
  const ink = inkColors[lv] || '#94a3b8';
  const hi = hiColors[lv] || '#94a3b8';

  const rimGrad = ctx.createLinearGradient(cx - r, cy - r, cx + r, cy + r);
  const stopDenom = Math.max(1, rimStops.length - 1);
  rimStops.forEach((col, i) => rimGrad.addColorStop(i / stopDenom, col));

  ctx.save();
  if (lv >= 5) {
    const auraCol = lv >= 10 ? '#f472b6' : lv === 9 ? '#38bdf8' : lv === 8 ? '#a855f7' : lv === 7 ? '#10b981' : lv === 6 ? '#22d3ee' : '#f59e0b';
    const aura = ctx.createRadialGradient(cx, cy, r * 0.25, cx, cy, r * 1.5);
    aura.addColorStop(0, auraCol);
    aura.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.globalAlpha = pal?.isLight ? 0.18 : 0.34;
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(cx, cy, r * 1.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  }

  if (lv >= 7) {
    ctx.strokeStyle = rimGrad;
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    const rays = lv >= 9 ? 8 : 4;
    for (let i = 0; i < rays; i++) {
      const a = (i * Math.PI * 2) / rays + (rays === 4 ? Math.PI / 4 : 0);
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * r * 1.04, cy + Math.sin(a) * r * 1.04);
      ctx.lineTo(cx + Math.cos(a) * r * 1.24, cy + Math.sin(a) * r * 1.24);
      ctx.stroke();
    }
  }
  if (lv >= 5) {
    ctx.strokeStyle = rimGrad;
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    [-1, 1].forEach((dir) => {
      ctx.beginPath();
      ctx.arc(cx, cy + r * 0.05, r * 1.13, dir < 0 ? Math.PI * 0.72 : -Math.PI * 0.14, dir < 0 ? Math.PI * 1.14 : Math.PI * 0.28);
      ctx.stroke();
    });
  }

  drawPolygon(ctx, [
    [cx - r * 0.36, cy - r * 1.24],
    [cx + r * 0.36, cy - r * 1.24],
    [cx + r * 0.26, cy - r * 0.8],
    [cx, cy - r * 0.9],
    [cx - r * 0.26, cy - r * 0.8],
  ]);
  const ribColors = {
    output: '#10b981',
    throughput: '#0ea5e9',
    rhythm: '#f97316',
    tools: '#6366f1',
    agents: '#a855f7',
    milestones: '#f59e0b',
    craft: '#f472b6',
  };
  ctx.fillStyle = ribColors[badge?.category] || '#10b981';
  ctx.fill();
  roundRect(ctx, cx - r * 0.32, cy - r * 0.86, r * 0.64, r * 0.14, 3);
  ctx.fillStyle = rimGrad;
  ctx.fill();

  const shape = badge?.shape || 'laurel';
  ctx.beginPath();
  if (shape === 'hex' || shape === 'octagon') {
    const sides = shape === 'hex' ? 6 : 8;
    const rot = shape === 'hex' ? -Math.PI / 2 : Math.PI / 8;
    for (let i = 0; i < sides; i++) {
      const a = (i * Math.PI * 2) / sides + rot;
      const px = cx + Math.cos(a) * r;
      const py = cy + Math.sin(a) * r;
      i === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py);
    }
    ctx.closePath();
  } else if (shape === 'diamond') {
    drawPolygon(ctx, [[cx, cy - r], [cx + r, cy], [cx, cy + r], [cx - r, cy]]);
  } else if (shape === 'crest' || shape === 'prism') {
    const ptsN = shape === 'prism' ? 16 : 20;
    const innerMul = shape === 'prism' ? 0.82 : 0.88;
    for (let i = 0; i < ptsN; i++) {
      const a = (i * Math.PI * 2) / ptsN - Math.PI / 2;
      const rad = i % 2 === 0 ? r * 1.06 : r * innerMul;
      const px = cx + Math.cos(a) * rad;
      const py = cy + Math.sin(a) * rad;
      i === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py);
    }
    ctx.closePath();
  } else if (shape === 'shield') {
    ctx.moveTo(cx, cy - r * 0.96);
    ctx.lineTo(cx + r * 0.88, cy - r * 0.72);
    ctx.lineTo(cx + r * 0.88, cy - r * 0.05);
    ctx.quadraticCurveTo(cx + r * 0.78, cy + r * 0.65, cx, cy + r * 0.98);
    ctx.quadraticCurveTo(cx - r * 0.78, cy + r * 0.65, cx - r * 0.88, cy - r * 0.05);
    ctx.lineTo(cx - r * 0.88, cy - r * 0.72);
    ctx.closePath();
  } else {
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
  }
  ctx.fillStyle = rimGrad;
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 1.4;
  ctx.stroke();

  const wellGrad = ctx.createRadialGradient(cx, cy - r * 0.15, 2, cx, cy, r * 0.78);
  wellGrad.addColorStop(0, wellStops[0]);
  wellGrad.addColorStop(1, wellStops[1]);
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.74, 0, Math.PI * 2);
  ctx.fillStyle = wellGrad;
  ctx.fill();
  ctx.strokeStyle = rimGrad;
  ctx.lineWidth = 1.8;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.61, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(255,255,255,0.16)';
  ctx.lineWidth = 1;
  ctx.stroke();

  ctx.strokeStyle = ink;
  ctx.fillStyle = ink;
  ctx.lineWidth = Math.max(2.2, r * 0.072);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const er = r * 0.43;
  const id = badge?.id || '';
  const px = (x) => cx + er * x;
  const py = (y) => cy + er * y;
  const ln = (x1, y1, x2, y2, col) => {
    if (col) ctx.strokeStyle = col;
    ctx.beginPath();
    ctx.moveTo(px(x1), py(y1));
    ctx.lineTo(px(x2), py(y2));
    ctx.stroke();
  };
  const circ = (x, y, rad, col, fill = true) => {
    ctx.beginPath();
    ctx.arc(px(x), py(y), er * rad, 0, Math.PI * 2);
    if (fill) {
      if (col) ctx.fillStyle = col;
      ctx.fill();
    } else {
      if (col) ctx.strokeStyle = col;
      ctx.stroke();
    }
  };
  const poly = (pts, col, close = false) => {
    if (col) ctx.strokeStyle = col;
    ctx.beginPath();
    pts.forEach(([x, y], i) => (i ? ctx.lineTo(px(x), py(y)) : ctx.moveTo(px(x), py(y))));
    if (close) ctx.closePath();
    ctx.stroke();
  };

  if (['eng_unique_files', 'eng_conv_files', 'eng_new_files', 'tl_write', 'tl_read'].includes(id)) {
    roundRect(ctx, px(-0.68), py(-0.82), er * 1.36, er * 1.64, er * 0.22);
    ctx.stroke();
    poly([[-0.22, -0.24], [-0.44, 0], [-0.22, 0.24]], hi);
    poly([[0.22, -0.24], [0.44, 0], [0.22, 0.24]], hi);
  } else if (id === 'flow_longest' || id === 'flow_total') {
    ctx.beginPath();
    ctx.moveTo(px(-0.85), py(0.1));
    ctx.bezierCurveTo(px(-0.45), py(-0.85), px(-0.1), py(0.85), px(0.25), py(-0.45));
    ctx.bezierCurveTo(px(0.5), py(-0.9), px(0.7), py(0.35), px(0.88), py(-0.1));
    ctx.stroke();
    circ(-0.35, -0.35, 0.14, hi);
  } else if (id === 'cv_marathon') {
    ctx.beginPath();
    for (let t = 0; t <= 42; t++) {
      const a = t * 0.34;
      const sr = (t / 42) * 0.92;
      t ? ctx.lineTo(px(Math.cos(a) * sr), py(Math.sin(a) * sr)) : ctx.moveTo(px(Math.cos(a) * sr), py(Math.sin(a) * sr));
    }
    ctx.stroke();
    circ(0, 0, 0.16, hi);
  } else if (id === 'fun_24h_clock') {
    circ(0, 0, 0.82, ink, false);
    poly([[0, -0.52], [0, 0], [0.42, 0.24]], hi);
    circ(0, 0, 0.14, hi);
  } else if (id === 'fun_autonomy') {
    roundRect(ctx, px(-0.58), py(-0.28), er * 1.1, er * 0.95, er * 0.2);
    ctx.stroke();
    ctx.strokeStyle = hi;
    ctx.beginPath();
    ctx.arc(px(0.54), py(0.16), er * 0.26, -Math.PI * 0.5, Math.PI * 0.5);
    ctx.stroke();
    ln(-0.2, -0.52, -0.1, -0.82, hi);
    ln(0.16, -0.52, 0.26, -0.82, hi);
  } else if (id === 'fun_parallel') {
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3 - Math.PI / 2;
      ln(Math.cos(a) * 0.26, Math.sin(a) * 0.26, Math.cos(a) * 0.86, Math.sin(a) * 0.86, i % 2 ? ink : hi);
    }
    circ(0, 0, 0.24, hi);
  } else if (id === 'fun_polyglot') {
    [[1.5, 0.42], [1.12, 0.02], [0.74, -0.38]].forEach(([w, yOff], idx) => {
      ctx.strokeStyle = idx === 2 ? hi : ink;
      roundRect(ctx, px(-w / 2), py(yOff), er * w, er * 0.32, 3);
      ctx.stroke();
    });
  } else if (id === 'fun_million_ctx') {
    poly([[0, -0.84], [0.85, -0.32], [-0.85, -0.32]], ink, true);
    [-0.55, -0.18, 0.18, 0.55].forEach((xo) => ln(xo, -0.28, xo, 0.68));
    ln(-0.82, 0.72, 0.82, 0.72, hi);
  } else if (['fun_leverage', 'fun_finops', 'fun_bug_slayer', 'fun_arsenal'].includes(id)) {
    circ(0, 0, 0.78, ink, false);
    ctx.fillStyle = hi;
    ctx.font = `900 ${Math.round(er * 0.9)}px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(id === 'fun_finops' ? '$' : id === 'fun_leverage' ? '×' : id === 'fun_bug_slayer' ? '✓' : '⚔', cx, cy + 1);
  } else if (['pk_conv_fresh', 'pk_day_fresh', 'pk_day_output'].includes(id)) {
    poly([[-0.88, 0.58], [-0.22, -0.68], [0.22, 0.12], [0.52, -0.38], [0.88, 0.58]], ink);
    circ(0.52, -0.7, 0.14, hi);
  } else if (['pk_1m_out_days', 'pk_10m_days', 'pk_heavy_convs', 'pk_50m_days', 'pk_day_calls', 'eng_mega_convs'].includes(id)) {
    poly([[-0.82, 0.55], [-0.7, -0.42], [-0.26, 0.08], [0, -0.68], [0.26, 0.08], [0.7, -0.42], [0.82, 0.55]], ink, true);
    circ(0, -0.74, 0.12, hi);
  } else if (['str_longest', 'hr_midnight', 'tp_hyper_days'].includes(id)) {
    ctx.beginPath();
    ctx.moveTo(cx, py(-0.88));
    ctx.bezierCurveTo(px(0.72), py(-0.2), px(0.72), py(0.76), cx, py(0.82));
    ctx.bezierCurveTo(px(-0.72), py(0.76), px(-0.72), py(-0.2), cx, py(-0.88));
    ctx.stroke();
  } else if (['tl_cmd', 'tl_total', 'tl_conv_peak', 'tl_tasks'].includes(id)) {
    roundRect(ctx, px(-0.84), py(-0.64), er * 1.68, er * 1.28, er * 0.2);
    ctx.stroke();
    poly([[-0.42, -0.22], [-0.12, 0.02], [-0.42, 0.26]], hi);
    ln(0.06, 0.26, 0.46, 0.26, hi);
  } else if (['tp_big_input', 'tp_cache_saved', 'tp_checkpoints'].includes(id)) {
    ctx.beginPath();
    ctx.moveTo(px(-0.85), cy);
    ctx.quadraticCurveTo(cx, py(-0.78), px(0.85), cy);
    ctx.quadraticCurveTo(cx, py(0.78), px(-0.85), cy);
    ctx.stroke();
    circ(0, 0, 0.28, hi);
  } else if (['ag_subagents', 'ag_swarm_peak', 'ag_messages', 'ag_workflows'].includes(id)) {
    poly([[0, -0.68], [-0.66, 0.56], [0.66, 0.56]], ink, true);
    [[0, -0.68, hi], [-0.66, 0.56, ink], [0.66, 0.56, ink]].forEach(([nx, ny, c]) => circ(nx, ny, 0.22, c));
  } else {
    drawPolygon(ctx, [
      [cx, py(-0.85)], [px(0.28), py(-0.28)], [px(0.85), cy], [px(0.28), py(0.28)],
      [cx, py(0.85)], [px(-0.28), py(0.28)], [px(-0.85), cy], [px(-0.28), py(-0.28)],
    ]);
    ctx.fill();
  }

  const maxLv = Math.max(1, Number(badge?.maxLevel || 10));
  const pGap = maxLv > 5 ? r * 0.19 : r * 0.28;
  const midGap = maxLv > 5 ? r * 0.14 : 0;
  const half = Math.ceil(maxLv / 2);
  const totalW = (maxLv - 1) * pGap + midGap;
  const px0 = cx - totalW / 2;
  const pipR = maxLv > 5 ? 2 : 2.4;
  for (let i = 0; i < maxLv; i++) {
    const pipX = px0 + i * pGap + (i >= half ? midGap : 0);
    ctx.beginPath();
    ctx.arc(pipX, cy + r * 1.18, pipR, 0, Math.PI * 2);
    ctx.fillStyle = i < lv ? rimGrad : 'rgba(148,163,184,0.22)';
    ctx.fill();
  }
  ctx.restore();
}

// Heatmap Constellation (Larger Labels & Clean 2-End Spectrum Legend)
function drawHeatmapConstellation(ctx, weeks, monthLabels, scale, pal, x, y, maxW, maxH, peakDate = '') {
  const cols = Math.max(1, weeks.length);
  const gap = cols > 30 ? Math.min(2,(maxW-24)/cols*.25) : 4;
  const labelW = 24;
  const cw = (maxW-labelW-(cols-1)*gap)/cols;
  const ch = (maxH-54-6*gap)/7;
  const gridW = maxW, startX = x;
  const gridLeft = startX + labelW;
  const gridTop = y + 22;

  ctx.fillStyle = pal.fgMuted;
  ctx.font = `bold 14px ${FONT}`;
  weeks.forEach((_, wi) => {
    if (monthLabels[wi]) {
      ctx.fillText(monthLabels[wi], Math.min(x+maxW-ctx.measureText(monthLabels[wi]).width,gridLeft + wi * (cw + gap)), gridTop - 7);
    }
  });

  ['', '一', '', '三', '', '五', ''].forEach((lbl, ri) => {
    if (!lbl) return;
    ctx.fillStyle = pal.fgMuted;
    ctx.font = `bold 13.5px ${FONT}`;
    ctx.fillText(lbl, startX, gridTop + ri * (ch + gap) + ch * 0.74);
  });

  const rad = Math.max(2.5, Math.min(cw,ch) * 0.23);
  weeks.forEach((col, wi) => {
    col.forEach((cell, ri) => {
      if (cell.isFuture) return;
      const sx = gridLeft + wi * (cw + gap);
      const sy = gridTop + ri * (ch + gap);
      const val = cell.info ? Number(cell.info.fresh || 0) : 0;
      const isPeak = peakDate && cell.key === peakDate && val > 0;
      const ratio = val > 0 ? scale.ratioFor(val) : 0;
      const colSpec = val > 0 ? themeColorForRatio(ratio, pal) : null;

      roundRect(ctx,sx,sy,cw,ch,rad);
      ctx.fillStyle=colSpec?.bg || pal.ramp0;
      ctx.fill();
      if (isPeak) {ctx.lineWidth=2;ctx.strokeStyle=pal.gold;ctx.stroke();}
      if (colSpec && cw>=18 && ch>=12) {
        ctx.fillStyle=colSpec.fg || '#261900';
        ctx.font='bold '+Math.min(13,ch*.8)+'px '+FONT;
        ctx.textAlign='center';ctx.textBaseline='middle';
        ctx.fillText(String(Number(cell.key.slice(-2))),sx+cw/2,sy+ch/2);
        ctx.textAlign='left';ctx.textBaseline='alphabetic';
      }
    });
  });

  // Clean, readable 2-end spectrum legend (no ant-sized 10px numbers)
  const legendY = y + maxH - 18;
  const barW = Math.min(230, Math.max(120, gridW - 104));
  const peakLbl = `峰值 ${fmtNum(scale.dataMax || 0)}`;
  ctx.font = `bold 13.5px ${FONT}`;
  const peakLblW = ctx.measureText(peakLbl).width;
  const totalLegW = 36 + barW + 10 + peakLblW;
  const lx = startX + Math.round((gridW - totalLegW) / 2);

  roundRect(ctx, lx, legendY, 12, 12, 3);
  ctx.fillStyle = pal.ramp0;
  ctx.fill();
  ctx.fillStyle = pal.fgMuted;
  ctx.fillText('0', lx + 16, legendY + 11);

  const bx = lx + 34;
  const specGrad = ctx.createLinearGradient(bx, 0, bx + barW, 0);
  [0, 0.22, 0.44, 0.66, 0.85, 1.0].forEach((stopPos) => {
    specGrad.addColorStop(stopPos, themeColorForRatio(stopPos, pal).bg);
  });
  roundRect(ctx, bx, legendY + 1, barW, 10, 5);
  ctx.fillStyle = specGrad;
  ctx.fill();

  ctx.fillStyle = pal.fgSub;
  ctx.fillText(peakLbl, bx + barW + 10, legendY + 11);
}

// Band: High-Density Hero + Multi-Scale Token / Turns / Equivalence Impact
function drawHeroStage(ctx, data, pal, x, y, w, h, annualMode = false) {
  const s = data.summary || {};
  const lev = data.leverage || {};
  const fin = data.finops || data.apiEstimate || {};
  const savedUsd = Math.round(Number(fin.totalSavedUsd ?? fin.savedUsd ?? 0));
  const yr = String(data.lastDate || '').slice(0, 4) || String(new Date().getFullYear());

  ctx.fillStyle = pal.accent;
  roundRect(ctx, x, y + 4, 5, h - 10, 2.5);
  ctx.fill();

  const ix = x + 18;
  const iw = w - 18;

  ctx.fillStyle = pal.accent;
  ctx.font = `bold 14.5px ${MONO}`;
  ctx.fillText(annualMode ? `01 // ANNUAL SCALE · ${yr} 年度协同总结` : '01 // CREATIVE SCALE · 累计 AI 协同规模', ix, y + 16);

  const heroVal = fmtNum(s.totalFresh || s.totalOutput);
  ctx.font = `bold 78px ${FONT}`;
  const fontSize = Math.min(78,78*(iw-252)/Math.max(1,ctx.measureText(heroVal).width));
  ctx.font = `bold ${fontSize}px ${FONT}`;
  const hvW = ctx.measureText(heroVal).width;
  const heroGrad = ctx.createLinearGradient(ix, y + 24, ix + Math.min(iw, hvW + 40), y + 114);
  heroGrad.addColorStop(0, pal.heroGrad[0]);
  heroGrad.addColorStop(0.52, pal.heroGrad[1]);
  heroGrad.addColorStop(1, pal.heroGrad[2]);

  // Subtle luminous gallery spotlight behind hero numeral
  if (!pal.isLight) {
    const spot = ctx.createRadialGradient(ix + Math.min(iw * 0.4, hvW * 0.48), y + 70, 8, ix + Math.min(iw * 0.4, hvW * 0.48), y + 70, 170);
    spot.addColorStop(0, rgba(pal.accent, 0.16));
    spot.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = spot;
    ctx.fillRect(ix - 20, y + 8, Math.min(iw + 20, hvW + 140), 120);
  }

  ctx.save();
  if (!pal.isLight) {
    ctx.shadowColor = rgba(pal.accent, 0.34);
    ctx.shadowBlur = 26;
  }
  ctx.fillStyle = heroGrad;
  ctx.fillText(heroVal, ix - 3, y + 102);
  ctx.restore();

  if (hvW + 160 < iw) {
    const ux = ix + hvW + 16;
    const uMaxW = iw - hvW - 18;
    ctx.fillStyle = pal.fgMuted;
    ctx.font = `bold 14px ${MONO}`;
    drawClampedText(ctx, `输入 ${fmtNum(s.totalInput || 0)} / 输出 ${fmtNum(s.totalOutput || 0)}`, ux, y + 51, uMaxW);
    ctx.fillStyle = pal.fg;
    ctx.font = `bold 16px ${FONT}`;
    drawClampedText(ctx, `总吞吐 ${fmtNum(s.totalProcessed)}`, ux, y + 78, uMaxW);
    ctx.fillStyle = pal.sky;
    ctx.font = `bold 15.5px ${FONT}`;
    drawClampedText(ctx, `${(s.totalCalls || 0).toLocaleString()} 轮 · 命中 ${s.cacheHitRate || 0}%`, ux, y + 102, uMaxW);
  }

  const treeMeters = tokensToMeters(s.totalFresh || s.totalOutput || 0);
  const treeSt = resolveAltitudeStage(treeMeters);
  const outWan = Math.round(Number(lev.outChars || 0) / 10000);
  const books = Number(s.threeBodyBooks || 0);
  const impactPills = [
    [`世界树 ${formatAltitude(treeMeters)} · ${treeSt.badge}`, pal.accent],
    [
      outWan >= 1
        ? `共著 ${outWan.toLocaleString()} 万字${books >= 0.5 ? ` · ${books} 部《三体》` : ''}`
        : `共著 ${Number(lev.outChars || 0).toLocaleString()} 字`,
      pal.gold,
    ],
  ];
  if (savedUsd >= 1) impactPills.push([`缓存省 $${savedUsd.toLocaleString()}`, pal.sky]);
  else if (Number(s.devYears || 0) >= 0.2) impactPills.push([`独抵 ${s.devYears} 年人工作业`, pal.sky]);

  let px = ix;
  const py = y + 121;
  impactPills.forEach(([txt, col]) => {
    ctx.font = `bold 14.5px ${FONT}`;
    if (px + ctx.measureText(txt).width + 32 <= ix + iw + 2) {
      px += drawPill(ctx, px, py, txt, col, rgba(col, pal.isLight ? 0.10 : 0.14), rgba(col, 0.42), col, 30, 14.5, 10) + 8;
    }
  });

  const trackTxt = s.domainCount ? `${s.mainConvs || 0} 场战役 (${s.domainCount} 领域)` : `${s.mainConvs || 0} 场战役`;
  const campaignLine = `历战 ${s.activeDays || 0} 天 · ${trackTxt} · ${s.subConvs || 0} 子代理 · 触达 ${(s.uniqueFilesCount || 0).toLocaleString()} 文件`;
  ctx.fillStyle = pal.fgSub;
  ctx.font = `bold 16.5px ${FONT}`;
  drawClampedText(ctx, campaignLine, ix, y + h - 8, iw);
}

// 4 Annual Milestone Trophy Tiles (Value + Token/Turns Context + Achievement Tag)
function drawPersonalRecordTiles(ctx, data, pal, x, y, w, h) {
  const s = data.summary || {};
  const t = data.tools || {};
  const lev = data.leverage || {};
  const auto = data.autonomy || {};
  const ch = data.contextHealth || {};
  const fin = data.finops || data.apiEstimate || {};
  const savedUsd = Math.round(Number(fin.totalSavedUsd ?? fin.savedUsd ?? 0));
  const savedPct = Math.round(Number(fin.savedPct || 0));
  const cmdPct = t.total ? Math.round((Number(t.commands || 0) / Number(t.total || 1)) * 100) : 0;
  const thinkWan = Math.round(Number(s.thinkingChars || 0) / 10000);
  const avgFlowDay = (Number(lev.totalFlowHours || 0) / Math.max(1, Number(s.activeDays || 1))).toFixed(1);

  const tiles = [
    [
      '人机协同杠杆',
      `1 : ${lev.charRatio || 0}`,
      `${(lev.userPrompts || 0).toLocaleString()} 指令撬动 ${(s.totalCalls || 0).toLocaleString()} 轮`,
      `均 ${lev.toolsPerPrompt || 0} 工具/问`,
      pal.accent,
      true,
    ],
    [
      auto.maxMin ? '最长单令续航' : '最长连续心流',
      auto.maxMin ? (auto.maxMin >= 90 ? `${auto.maxMin}m (${(auto.maxMin / 60).toFixed(1)}h)` : `${auto.maxMin}m`) : `${lev.longestFlowHours || 0}h`,
      `≥5m 深潜 ${(auto.longRunsCount || 0).toLocaleString()} 次 · 心流 ${lev.totalFlowHours || 0}h`,
      `日均 ${avgFlowDay}h 心流`,
      pal.purple,
      false,
    ],
    [
      '总算力与深思',
      fmtNum(s.totalProcessed || s.totalFresh || 0),
      `净耗 ${fmtNum(s.totalFresh || 0)} · 深思 ${thinkWan.toLocaleString()}万字`,
      savedUsd >= 1 ? `省 $${savedUsd.toLocaleString()} (-${savedPct}%)` : `缓存 ${s.cacheHitRate || 0}%`,
      pal.sky,
      false,
    ],
    [
      '工具狂飙与落盘',
      `${(t.total || 0).toLocaleString()} 次`,
      `写入 ${(t.writes || 0).toLocaleString()} · 新建 ${(s.newFileWrites || 0).toLocaleString()} · 峰窗 ${fmtNum(ch.maxCtx || 0)}`,
      `命中 ${lev.editHitRate ?? 100}% · 终端 ${cmdPct}%`,
      pal.orange,
      false,
    ],
  ];

  const cols = 2;
  const rows = 2;
  const gapX = 14;
  const gapY = 14;
  const tw = (w - gapX) / cols;
  const th = (h - gapY) / rows;

  tiles.forEach(([lbl, val, sub, tag, col, isHighlight], idx) => {
    const r = Math.floor(idx / cols);
    const c = idx % cols;
    const tx = x + c * (tw + gapX);
    const ty = y + r * (th + gapY);
    drawCardBox(ctx, tx, ty, tw, th, 16, pal, col);

    ctx.fillStyle = pal.fgMuted;
    ctx.font = `bold 17px ${FONT}`;
    ctx.fillText(lbl, tx + 16, ty + 30);

    ctx.font = `bold 13px ${FONT}`;
    const pillW = ctx.measureText(tag).width + 20;
    if (pillW < tw * 0.54) {
      drawPill(ctx, tx + tw - 14 - pillW, ty + 12, tag, col, rgba(col, pal.isLight ? 0.10 : 0.14), rgba(col, 0.35), null, 24, 13, 10);
    }

    ctx.fillStyle = isHighlight ? pal.accent : pal.fg;
    let valPx = 38;
    ctx.font = `bold ${valPx}px ${FONT}`;
    while (valPx > 26 && ctx.measureText(val).width > tw - 30) {
      valPx -= 2;
      ctx.font = `bold ${valPx}px ${FONT}`;
    }
    drawClampedText(ctx, val, tx + 16, ty + 74, tw - 30);

    ctx.fillStyle = pal.fgSub;
    ctx.font = `bold 14.5px ${FONT}`;
    drawClampedText(ctx, sub, tx + 16, ty + th - 12, tw - 30);
  });
}

// Heatmap Card Wrapper (Peak Token + Turns & Cumulative Token + Turns)
function drawHeatmapCard(ctx, data, weeks, monthLabels, scale, pal, x, y, w, h, annualMode = false) {
  const s = data.summary || {};
  const peak = data.peakDay || {};
  const mom = data.momentum || {};
  drawCardBox(ctx, x, y, w, h, 18, pal, pal.accent);

  const narrowHm = w < 460;
  const rightTxt = peak.date
    ? narrowHm
      ? `${weeks.length}周 · 巅峰 ${peak.date.slice(5)} ${fmtNum(peak.fresh || peak.output || 0)}`
      : `巅峰 ${peak.date.slice(5)} · ${fmtNum(peak.fresh || peak.output || 0)} · ${fmtTurns(peak.calls || 0, false)}`
    : `${s.activeDays || 0} 天活跃`;
  const hmTitle = narrowHm ? '能量热力' : `${annualMode ? '年度' : '能量'}热力 (${weeks.length}周)`;
  drawSectionHeader(ctx, x, y, w, '02', hmTitle, rightTxt, pal.accent, pal);

  const footerH = 34;
  drawHeatmapConstellation(ctx, weeks, monthLabels, scale, pal, x + 16, y + 50, w - 32, h - 50 - footerH - 4, peak.date || '');

  const fy = y + h - 14;
  const outDelta = mom.outputDeltaPct;
  let rightMetaW = 0;
  if (outDelta !== null && outDelta !== undefined) {
    const rTxt = `近7日 ${outDelta >= 0 ? '↗ +' : '↘ '}${outDelta}%`;
    ctx.font = `bold 15.5px ${FONT}`;
    rightMetaW = ctx.measureText(rTxt).width + 14;
    ctx.fillStyle = outDelta >= 0 ? pal.accent : pal.orange;
    ctx.textAlign = 'right';
    ctx.fillText(rTxt, x + w - 20, fy);
    ctx.textAlign = 'left';
  }
  ctx.fillStyle = pal.fgSub;
  ctx.font = `bold 15.5px ${FONT}`;
  const leftMeta = `${fmtNum(s.totalFresh || 0)} · ${fmtTurns(s.totalCalls || 0, w < 500)} · 连击 ${s.currentStreak || 0} 天`;
  drawClampedText(ctx, leftMeta, x + 20, fy, Math.max(80, w - 40 - rightMetaW));
}

// Reuse the same identity, artwork and rank as the live constellation.
function drawBattlegroundsCard(ctx, data, pal, x, y, w, h, maskPrivate = false, annualMode = false, tag = '04') {
  const stars = data.posterStars;
  drawCardBox(ctx,x,y,w,h,18,pal,pal.orange);
  drawSectionHeader(ctx,x,y,w,tag,annualMode?'年度对话星系':'对话星系',stars.length.toLocaleString()+' 颗星体',pal.gold,pal);
  if (!stars.length) return emptyPanel(ctx,x,y,w,h,pal,'暂无对话记录');
  const left = x+18, top = y+52, sw = Math.floor((w-36)*.60), sh = h-68;
  const cx = left+sw*.5, cy = top+sh*.5;
  ctx.save();
  roundRect(ctx,left,top,sw,sh,12);
  ctx.clip();
  ctx.drawImage(space(sw,sh,true),left,top,sw,sh);
  glow(ctx,cx,cy,sw*.27,'#e57037',.24);
  const point = (angle,dist) => [cx+Math.cos(angle)*dist*sw*.47,cy+Math.sin(angle)*dist*sh*.39-Math.cos(angle)*dist*sh*.13];
  for (const d of [.38,.61,.82,1]) {
    ctx.beginPath();
    for(let k=0;k<=96;k++)ctx.lineTo(...point(k*tau/96,d));
    ctx.strokeStyle='#88beea42';ctx.lineWidth=.85;ctx.stroke();
  }
  const slots=[[3.49,.58],[.33,.61],[2.3,.82],[5.34,.82],[.99,.82],[4.29,.82],[2.99,.88]];
  const leadFresh = Math.max(1, Number(stars[0]?.fresh || 0));
  const big = stars.slice(0,slots.length).filter(p=>p.fresh>0 && p.fresh>=leadFresh*.058);
  const step=Math.max(1,Math.ceil((stars.length-big.length)/2400));
  for(let i=big.length;i<stars.length;i+=step){
    const p=stars[i], rng=random(p.seed);
    const [px,py]=point(rng()*tau,.25+Math.sqrt(rng())*.85);
    const r=.35+1.35*rng()**2;
    ctx.globalAlpha=(.3+rng()*.67)*Math.min(1,Math.sqrt(550/stars.length));
    ctx.fillStyle=['#a4eeff','#ffce85','#bed4ff','#ff9872','#dda4ff','#fffad4'][p.type];
    ctx.beginPath();ctx.arc(px,py,r,0,tau);ctx.fill();
  }
  ctx.globalAlpha=1;
  glow(ctx,cx,cy,sh*.22,'#ff9f40',.8);
  glow(ctx,cx,cy,sh*.105,'#ffce63');
  ctx.fillStyle='#fff7ce';ctx.beginPath();ctx.arc(cx,cy,sh*.045,0,tau);ctx.fill();
  big.forEach((p,i)=>{
    const [px,py]=point(...slots[i]);
    const r=Math.max(4,Math.min(sw*.078,sh*.15)*(.32+.68*Math.sqrt(Math.max(0,p.fresh)/leadFresh))*(p.type===4?.8:1));
    glow(ctx,px,py,r*1.44,'#729cff',.44);
    disk(ctx,surface(p,Math.max(24,Math.ceil(4*r))),p,px,py,r);
  });
  ctx.restore();
  const lx=left+sw+15,lw=x+w-18-lx;
  const n=Math.min(stars.length,5,Math.max(1,Math.floor(sh/(maskPrivate?34:48))));
  const rh=sh/n;
  stars.slice(0,n).forEach((p,i)=>{
    const mid=top+rh*(i+.5);
    const accent=i===0?pal.gold:pal.sky;
    if(i===0){
      roundRect(ctx,lx,top,lw,rh-2,10);ctx.fillStyle=pal.accentSoft;ctx.fill();
    }else{
      ctx.fillStyle=pal.hairline;ctx.fillRect(lx+6,top+i*rh,lw-12,1);
    }
    ctx.fillStyle=accent;ctx.font='bold 14px '+MONO;
    ctx.fillText('0'+(i+1),lx+9,mid+5);
    const amount=fmtNum(p.fresh);
    ctx.font='bold 16px '+MONO;
    ctx.fillText(amount,lx+lw-8-ctx.measureText(amount).width,mid+5);
    const avail=lw-55-ctx.measureText(amount).width;
    ctx.font='bold 16px '+FONT;ctx.fillStyle=pal.fg;
    const line2=(!maskPrivate||rh>=45);
    drawClampedText(ctx,line2?p.name:p.name.split(' · ')[0],lx+36,mid+(line2?-3:5),avail);
    if(line2){
      ctx.font='14px '+FONT;ctx.fillStyle=pal.fgSub;
      drawClampedText(ctx,maskPrivate?p.kind:(p.title||p.kind),lx+36,mid+15,avail);
    }
  });
}

function emptyPanel(ctx,x,y,w,h,pal,text){
  ctx.save();ctx.font='bold 17px '+FONT;ctx.textAlign='center';ctx.fillStyle=pal.fgMuted;
  ctx.fillText(text,x+w/2,y+(h+48)/2);ctx.restore();
}

function drawArsenalCard(ctx, data, pal, x, y, w, h, annualMode = false) {
  drawCardBox(ctx, x, y, w, h, 18, pal, pal.sky);
  const s = data.summary || {};
  const models = Array.isArray(data.models) ? data.models : [];
  const leader = data.posterLeader;
  const compact = w < 450;
  const hasLangs = !!leader;
  const bottomReserve = hasLangs ? 68 : 16;
  const availH = h - 58 - bottomReserve;
  const maxRows = Math.max(2, Math.min(4, Math.floor(availH / 40)));
  const topM = [...models].sort((a, b) => Number(b.fresh || 0) - Number(a.fresh || 0)).slice(0, maxRows);
  const maxFresh = Math.max(1, Number(topM[0]?.fresh || 1));

  drawSectionHeader(
    ctx, x, y, w, '03', annualMode ? '年度模型舰队' : '主力模型舰队',
    `${models.length}款 · ${fmtNum(s.totalFresh || 0)} · ${fmtTurns(s.totalCalls || 0, compact)}`,
    pal.fgMuted, pal
  );

  const innerX = x + 20;
  const innerW = w - 40;
  const rowStartY = y + 60;
  const rowStep = topM.length > 1 ? Math.min(52, Math.max(40, Math.floor(availH / topM.length))) : 48;

  if (!topM.length) emptyPanel(ctx,x,y,w,h-bottomReserve,pal,'暂无模型记录');
  const total=Number(s.totalFresh)||models.reduce((a,m)=>a+Number(m.fresh||0),0);
  topM.forEach((m, idx) => {
    const ry = rowStartY + idx * rowStep;
    const brand = getModelBrandSpec(m.model);
    const elSpec = getModelElementSpec(m.model, m.displayName || m.model);
    drawCanvasModelBadge(ctx, m.model, innerX, ry + 18, 32, pal);
    // Element atomic stamp micro-badge on bottom-right corner of model emblem
    if (elSpec?.symbol) {
      roundRect(ctx, innerX + 18, ry + 22, 16, 12, 4);
      ctx.fillStyle = pal.isLight ? '#0f172a' : '#050b16';
      ctx.fill();
      ctx.strokeStyle = elSpec.color || brand.color;
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = '#f8fafc';
      ctx.font = `bold 8.5px ${MONO}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(elSpec.symbol, innerX + 26, ry + 28.5);
      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';
    }

    const txtX = innerX + 42;
    const barW = innerW - 42;
    const compactRow = barW < 390;
    const pctTxt = `${m.sharePct ?? (total ? +(100*(m.fresh||0)/total).toFixed(1) : 0)}%`;
    const statTxt = compactRow ? fmtNum(m.fresh) : `${fmtNum(m.fresh || 0)} · ${fmtTurns(m.calls || 0, compactRow)}`;

    ctx.font = `bold 17px ${FONT}`;
    const pctW = ctx.measureText(pctTxt).width;
    ctx.font = `bold 14.5px ${FONT}`;
    const statW = ctx.measureText(statTxt).width;

    ctx.textAlign = 'right';
    ctx.fillStyle = pal.theme === 'gold' ? pal.gold : brand.color;
    ctx.font = `bold 17px ${FONT}`;
    ctx.fillText(pctTxt, innerX + innerW, ry + 15);
    ctx.fillStyle = pal.fgSub;
    ctx.font = `bold 14.5px ${FONT}`;
    ctx.fillText(statTxt, innerX + innerW - pctW - 8, ry + 15);
    ctx.textAlign = 'left';

    const nameMaxW = Math.max(76, barW - pctW - statW - 18);
    const mTitle = m.displayName || m.model || '未知模型';
    ctx.fillStyle = pal.fg;
    ctx.font = `bold 17px ${FONT}`;
    if(ctx.measureText(mTitle).width>nameMaxW)ctx.font='bold 15px '+FONT;
    const mW = ctx.measureText(mTitle).width;
    drawClampedText(ctx, mTitle, txtX, ry + 15, nameMaxW);
    if (idx === 0 && mW + 56 <= nameMaxW) {
      drawPill(ctx, txtX + mW + 8, ry - 3, '主力', pal.gold, rgba(pal.gold, 0.14), rgba(pal.gold, 0.4), null, 21, 12.5, 8);
    }

    const ratio = Math.pow(Number(m.fresh || 0) / maxFresh, 0.52);
    const c0 = pal.theme === 'gold' ? (idx === 0 ? '#fde047' : '#f59e0b') : brand.grad[0];
    const c1 = pal.theme === 'gold' ? '#92400e' : brand.grad[1];
    drawGradBar(ctx, txtX, ry + 25, barW, 8.5, ratio, c0, c1, pal);
  });

  if (hasLangs) {
    const divY = y + h - 64;
    ctx.strokeStyle = pal.hairline;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(innerX, divY);
    ctx.lineTo(x + w - 20, divY);
    ctx.stroke();

    ctx.drawImage(leader.img,innerX,divY+2,53,53);
    posterText(ctx,'主力语言  '+leader.name+' · '+leader.species,innerX+63,divY+23,innerW-65,19,pal.fg);
    posterText(ctx,'读写 '+leader.pct+'%'+(leader.multiple===null?'':'  ·  初始体型 ×'+leader.multiple.toFixed(1)),innerX+63,divY+46,innerW-64,17,pal.accent);
  }
}

// Full 10-Epoch World Tree Poster Diorama: accurately depicts EVERY growth stage from 0m seed
// through Cat/Dog/Pedestrian -> House -> Skyscrapers/Bridge/Burj -> Cloud Sea & Jet ->
// Upper Atmosphere & ISS -> Full Earth & Moon -> Solar System -> Spiral Galaxy ->
// Galaxy Cluster -> Cosmic Web -> Multiverse Bubbles!
function drawMiniWorldTreeDiorama(ctx, x, y, w, h, rawMeters, pal) {
  const treeMeters = Math.max(0, Number(rawMeters || 0));
  const inClouds = usePeakComparison(treeMeters);
  const inLeo = treeMeters >= 80000 && treeMeters < 2500000;
  const inEarthMoon = treeMeters >= 2500000 && treeMeters < AU;
  const inSolar = treeMeters >= AU && treeMeters < LY;
  const inGalaxy = treeMeters >= LY && treeMeters < 1e8 * LY;
  const inCluster = treeMeters >= 1e8 * LY && treeMeters < UNIVERSE;
  const inWeb = treeMeters >= UNIVERSE && treeMeters < 2 * UNIVERSE;
  const inMulti = treeMeters >= 2 * UNIVERSE;
  const inSpace = treeMeters >= 80000;

  ctx.save();
  roundRect(ctx, x, y, w, h, 13);
  ctx.clip();

  // 1. Epoch-accurate Atmospheric / Deep-Space Sky Backdrop
  const sky = ctx.createLinearGradient(x, y, x, y + h);
  if (inMulti || inWeb || inCluster || inGalaxy || inSolar) {
    sky.addColorStop(0, '#02040d');
    sky.addColorStop(0.55, inGalaxy ? '#09112b' : '#050a1b');
    sky.addColorStop(1, inSolar ? '#151029' : '#070f24');
  } else if (inSpace) {
    sky.addColorStop(0, '#030714');
    sky.addColorStop(0.55, '#0a1836');
    sky.addColorStop(1, '#143868');
  } else if (inClouds) {
    sky.addColorStop(0, pal.isLight ? '#1d4ed8' : '#061533');
    sky.addColorStop(0.5, pal.isLight ? '#60a5fa' : '#1b4780');
    sky.addColorStop(1, pal.isLight ? '#e0f2fe' : '#6388b8');
  } else if (pal.isLight) {
    sky.addColorStop(0, '#bae6fd');
    sky.addColorStop(0.65, '#e0f2fe');
    sky.addColorStop(1, '#fef3c7');
  } else {
    sky.addColorStop(0, '#0a1428');
    sky.addColorStop(0.58, '#172d54');
    sky.addColorStop(1, '#312e54');
  }
  ctx.fillStyle = sky;
  ctx.fillRect(x, y, w, h);

  // Stars in upper sky (always in space/clouds/dark)
  if (inSpace || inClouds || !pal.isLight) {
    const sRng = random(9182);
    const starN = inSpace ? 56 : 28;
    for (let i = 0; i < starN; i++) {
      const sx = x + sRng() * w;
      const sy = y + sRng() * h * (inSpace ? 0.92 : 0.68);
      ctx.fillStyle = i % 6 === 0 ? '#fde68a' : i % 5 === 0 ? '#c4b5fd' : '#e0f2fe';
      ctx.globalAlpha = 0.22 + sRng() * 0.65;
      ctx.beginPath();
      ctx.arc(sx, sy, 0.7 + sRng() * 1.1, 0, tau);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  let gY = y + h * 0.82, cx = x + w * 0.5, treeH = h*.72;

  // Helper for miniature spiral galaxy used in Galaxy / Cluster / Multiverse epochs
  const drawMiniSpiral = (gx, gy, gr, tilt, rotA, tintA = '#7aa4ff', tintB = '#ff9bc4') => {
    ctx.save();
    ctx.translate(gx, gy);
    ctx.rotate(rotA);
    ctx.scale(1, tilt);
    const halo = ctx.createRadialGradient(0, 0, 1, 0, 0, gr);
    halo.addColorStop(0, '#fff7d6');
    halo.addColorStop(0.25, tintA + 'cc');
    halo.addColorStop(0.65, tintB + '44');
    halo.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(0, 0, gr, 0, tau);
    ctx.fill();
    for (let arm = 0; arm < 2; arm++) {
      ctx.strokeStyle = arm ? tintB + '99' : tintA + 'bb';
      ctx.lineWidth = Math.max(1.1, gr * 0.08);
      ctx.beginPath();
      for (let k = 0; k <= 24; k++) {
        const u = k / 24;
        const a = arm * Math.PI + u * 4.2;
        const rr = u * gr * 0.88;
        k === 0 ? ctx.moveTo(Math.cos(a) * rr, Math.sin(a) * rr) : ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
      }
      ctx.stroke();
    }
    ctx.restore();
  };

  // 2. Epoch-Specific Environmental Landmarks
  if (inMulti) {
    // Multiverse iridescent cosmos bubbles with miniature galaxies inside
    const mRng = random(4041);
    const cols = ['#7dd3fc', '#f472b6', '#c084fc', '#fbbf24', '#34d399'];
    for (let i = 0; i < 9; i++) {
      const bx = i === 0 ? cx : x + w * (0.12 + mRng() * 0.76);
      const by = i === 0 ? gY - h * 0.02 : y + h * (0.16 + mRng() * 0.66);
      const br = i === 0 ? Math.min(w, h) * 0.24 : Math.min(w, h) * (0.075 + mRng() * 0.11);
      const col = cols[i % cols.length];
      const bg = ctx.createRadialGradient(bx, by, 1, bx, by, br);
      bg.addColorStop(0, col + '18');
      bg.addColorStop(0.75, col + '36');
      bg.addColorStop(0.96, col + 'bb');
      bg.addColorStop(1, '#ffffff');
      ctx.fillStyle = bg;
      ctx.beginPath();
      ctx.arc(bx, by, br, 0, tau);
      ctx.fill();
      drawMiniSpiral(bx, by, br * 0.72, 0.45, i * 1.1, col, '#fde68a');
    }
  } else if (inWeb) {
    // Observable Universe Cosmic Web gravity filaments
    const wRng = random(6119);
    const nodes = Array.from({ length: 24 }, () => [x + wRng() * w, y + wRng() * h]);
    nodes.push([cx, gY]);
    ctx.save();
    for (let i = 0; i < nodes.length; i++) {
      for (let j = i + 1; j < nodes.length; j++) {
        const dist = Math.hypot(nodes[i][0] - nodes[j][0], nodes[i][1] - nodes[j][1]);
        if (dist < Math.min(w, h) * 0.42) {
          ctx.strokeStyle = i % 3 === 0 ? 'rgba(253,224,138,0.34)' : 'rgba(96,165,250,0.42)';
          ctx.lineWidth = 1.1;
          ctx.beginPath();
          ctx.moveTo(nodes[i][0], nodes[i][1]);
          ctx.lineTo(nodes[j][0], nodes[j][1]);
          ctx.stroke();
        }
      }
    }
    for (const [nx, ny] of nodes) {
      glow(ctx, nx, ny, 9, '#60a5fa', 0.65);
      ctx.fillStyle = '#e0f2fe';
      ctx.beginPath();
      ctx.arc(nx, ny, 1.8, 0, tau);
      ctx.fill();
    }
    ctx.restore();
    drawMiniSpiral(cx, gY, Math.min(w, h) * 0.24, 0.36, -0.15);
  } else if (inCluster) {
    // Galaxy supercluster field
    glow(ctx, x + w * 0.24, y + h * 0.56, h * 0.45, '#1d4ed8', 0.25);
    glow(ctx, x + w * 0.78, y + h * 0.28, h * 0.4, '#9333ea', 0.24);
    const cRng = random(5173);
    for (let i = 0; i < 12; i++) {
      drawMiniSpiral(x + w * (0.1 + cRng() * 0.8), y + h * (0.14 + cRng() * 0.64), 8 + cRng() * 14, 0.35 + cRng() * 0.35, cRng() * 3);
    }
    drawMiniSpiral(cx, gY, Math.min(w * 0.38, h * 0.34), 0.32, -0.18);
  } else if (inGalaxy) {
    // Interstellar Nebula + Spiral Galaxy swirling beneath roots + companion galaxies
    glow(ctx, x + w * 0.22, y + h * 0.58, h * 0.52, '#0284c7', 0.30);
    glow(ctx, x + w * 0.78, y + h * 0.28, h * 0.46, '#be185d', 0.28);
    drawMiniSpiral(x + w * 0.80, y + h * 0.26, Math.min(w, h) * 0.16, 0.46, 0.45, '#93c5fd', '#f472b6');
    drawMiniSpiral(x + w * 0.19, y + h * 0.36, Math.min(w, h) * 0.11, 0.52, -0.55, '#fbbf24', '#7dd3fc');
    drawMiniSpiral(cx, gY, Math.min(w * 0.46, h * 0.42), 0.30, -0.14);
  } else if (inSolar) {
    // Solar System: radiant Sun at roots + tilted elliptical orbits + 6 planets & ringed Saturn
    glow(ctx, cx, gY, h * 0.34, '#ff7627', 0.65);
    glow(ctx, cx, gY, h * 0.14, '#fde047', 0.92);
    const pCols = ['#cbd5e1', '#fb923c', '#38bdf8', '#ef4444', '#f59e0b', '#fde68a'];
    for (let i = 0; i < 6; i++) {
      const rx = w * (0.14 + i * 0.068), ry = rx * 0.22;
      ctx.save();
      ctx.translate(cx, gY);
      ctx.rotate(-0.10);
      ctx.strokeStyle = 'rgba(186,230,253,0.34)';
      ctx.lineWidth = 0.85;
      ctx.beginPath();
      ctx.ellipse(0, 0, rx, ry, 0, 0, tau);
      ctx.stroke();
      const ang = i * 2.15 + 0.5;
      const px = Math.cos(ang) * rx, py = Math.sin(ang) * ry;
      const pr = i === 4 ? 5.6 : i === 5 ? 4.8 : 2.6 + (i % 3) * 0.7;
      ctx.fillStyle = pCols[i];
      ctx.beginPath();
      ctx.arc(px, py, pr, 0, tau);
      ctx.fill();
      if (i === 5) {
        ctx.strokeStyle = 'rgba(254,240,138,0.85)';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.ellipse(px, py, pr * 2.0, pr * 0.45, -0.28, 0, tau);
        ctx.stroke();
      }
      ctx.restore();
    }
  } else if (inEarthMoon) {
    // Complete Earth sphere + cratered Moon + orbital arc
    const er = Math.min(w * 0.26, h * 0.30);
    const ey = gY + er * 0.58;
    glow(ctx, cx, ey, er * 1.45, '#38bdf8', 0.48);
    const eg = ctx.createRadialGradient(cx - er * 0.32, ey - er * 0.32, 2, cx, ey, er);
    eg.addColorStop(0, '#7dd3fc');
    eg.addColorStop(0.45, '#0284c7');
    eg.addColorStop(0.85, '#1e3a8a');
    eg.addColorStop(1, '#09152e');
    ctx.fillStyle = eg;
    ctx.beginPath();
    ctx.arc(cx, ey, er, 0, tau);
    ctx.fill();
    // Continents & cloud swirl hint on Earth
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, ey, er, 0, tau);
    ctx.clip();
    ctx.fillStyle = 'rgba(52,211,153,0.45)';
    ctx.beginPath();
    ctx.ellipse(cx - er * 0.24, ey - er * 0.16, er * 0.36, er * 0.22, -0.4, 0, tau);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.45)';
    ctx.beginPath();
    ctx.ellipse(cx + er * 0.18, ey - er * 0.30, er * 0.48, er * 0.10, 0.25, 0, tau);
    ctx.fill();
    ctx.restore();
    ctx.strokeStyle = '#bae6fd';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.arc(cx, ey, er, 0, tau);
    ctx.stroke();

    // Lunar orbit arc & Moon orb
    ctx.strokeStyle = 'rgba(186,230,253,0.30)';
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.ellipse(cx, ey, w * 0.40, h * 0.12, -0.22, 0, tau);
    ctx.stroke();
    const mx = x + w * 0.81, my = y + h * 0.28;
    const mg = ctx.createRadialGradient(mx - 4, my - 4, 1, mx, my, 12);
    mg.addColorStop(0, '#f8fafc');
    mg.addColorStop(1, '#64748b');
    ctx.fillStyle = mg;
    ctx.beginPath();
    ctx.arc(mx, my, 10.5, 0, tau);
    ctx.fill();
  } else if (inLeo) {
    // Curved glowing blue Earth limb + Golden Orbital Sunrise Flare + International Space Station (ISS)
    const er = Math.max(w * 0.72, 160);
    const eGlow = ctx.createRadialGradient(cx, gY + er, er - 4, cx, gY + er, er + 22);
    eGlow.addColorStop(0, 'rgba(125,211,252,0.78)');
    eGlow.addColorStop(0.45, 'rgba(37,99,235,0.34)');
    eGlow.addColorStop(1, 'rgba(37,99,235,0)');
    ctx.fillStyle = eGlow;
    ctx.beginPath();
    ctx.arc(cx, gY + er, er + 22, 0, tau);
    ctx.fill();

    const earthG = ctx.createLinearGradient(cx, gY, cx, y + h);
    earthG.addColorStop(0, '#38bdf8');
    earthG.addColorStop(0.5, '#1d4ed8');
    earthG.addColorStop(1, '#09152e');
    ctx.fillStyle = earthG;
    ctx.beginPath();
    ctx.arc(cx, gY + er, er, 0, tau);
    ctx.fill();
    // Orbital sunrise flare on left limb
    glow(ctx, x + w * 0.22, gY + 6, 26, '#fb923c', 0.65);
    glow(ctx, x + w * 0.22, gY + 6, 10, '#fef9c3', 0.95);
    // Miniature ISS silhouette with golden solar arrays on upper right
    const ix = x + w * 0.79, iy = y + h * 0.32;
    ctx.save();
    ctx.translate(ix, iy);
    ctx.rotate(-0.26);
    ctx.fillStyle = '#e2f1ff';
    ctx.fillRect(-20, -1, 40, 2);
    ctx.fillRect(-3, -6, 6, 12);
    ctx.fillStyle = '#d98234';
    for (const ux of [-19, -12, 9, 16]) {
      ctx.fillRect(ux, -12, 4, 10);
      ctx.fillRect(ux, 2, 4, 10);
    }
    ctx.restore();
  } else if (inClouds) {
    ({cx,gY,treeH}=mountainProfile(ctx,x,y,w,h,treeMeters,pal));
  } else if (treeMeters >= 28) {
    // City Skyline, Skyscrapers, Spire Tower (Burj/Pearl), River & Cable Bridge
    ctx.fillStyle = pal.isLight ? 'rgba(100,116,139,0.32)' : 'rgba(15,23,42,0.78)';
    const bars = [0.06, 0.14, 0.22, 0.70, 0.79, 0.88];
    const hs = [0.22, 0.34, 0.18, 0.28, 0.44, 0.22];
    bars.forEach((bxF, idx) => {
      const bh = h * hs[idx];
      ctx.fillRect(x + w * bxF, gY - bh, w * 0.065, bh);
      if (idx === 4 && treeMeters >= 220) {
        // Needle spire silhouette
        ctx.fillRect(x + w * (bxF + 0.028), gY - bh - h * 0.14, 2, h * 0.14);
      }
      ctx.save();
      ctx.fillStyle = pal.isLight ? '#ffffffaa' : '#ffdb88bb';
      for (let j = 0; j < bh - 7; j += 6) {
        if ((idx + j) % 5) ctx.fillRect(x + w * bxF + 3, gY - bh + 4 + j, 2.2, 2.2);
        if ((idx * 3 + j) % 7) ctx.fillRect(x + w * (bxF + 0.041), gY - bh + 4 + j, 2.2, 2.2);
      }
      ctx.restore();
    });
    const fill = ctx.createLinearGradient(x, gY, x, y + h);
    fill.addColorStop(0, pal.isLight ? '#8fe2ed' : '#215679');
    fill.addColorStop(1, pal.isLight ? '#40a0c0' : '#07182d');
    ctx.fillStyle = fill;
    ctx.fillRect(x, gY - 1, w, y + h - gY + 2);
    for (let i = 0; i < 12; i++) {
      ctx.fillStyle = i % 2 ? '#83edff68' : '#ffd08185';
      ctx.fillRect(x + w * (0.058 + 0.08 * i), gY + 2, 2, 3 + ((i * 11) % 18));
    }
    ctx.fillStyle = pal.isLight ? '#24867a' : '#0e4947';
    ctx.beginPath();
    ctx.ellipse(cx, gY + h * 0.138, w * 0.32, h * 0.168, 0, 0, tau);
    ctx.fill();
    ctx.strokeStyle = '#ffdb9e';
    ctx.lineWidth = 1.25;
    for (const u of [0.083, 0.24]) {
      ctx.beginPath();
      ctx.moveTo(x + w * u, gY + h * 0.05);
      ctx.lineTo(x + w * u, gY - h * 0.092);
      ctx.stroke();
      for (let k = -3; k <= 3; k++) {
        ctx.beginPath();
        ctx.moveTo(x + w * u, gY - h * 0.077);
        ctx.lineTo(x + w * (u + k * 0.023), gY + h * 0.03);
        ctx.stroke();
      }
    }
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(x, gY + h * 0.03);
    ctx.lineTo(x + w * 0.33, gY + h * 0.03);
    ctx.stroke();
  } else if (treeMeters >= 1.5) {
    // Street / House / Pedestrian Neighborhood Scale (1.5m .. 28m)
    // Park lawn + sidewalk
    ctx.fillStyle = pal.isLight ? '#22c55e' : '#0f472b';
    ctx.fillRect(x, gY, w, y + h - gY);
    ctx.fillStyle = pal.isLight ? '#cbd5e1' : '#253549';
    ctx.fillRect(x, gY + h * 0.08, w, h * 0.09);
    // Charming 2-story gabled house on right
    const hx = x + w * 0.70, hw = w * 0.22, hh = h * (treeMeters >= 9.2 ? 0.24 : 0.34);
    ctx.fillStyle = pal.isLight ? '#e2e8f0' : '#273c58';
    ctx.fillRect(hx, gY - hh, hw, hh);
    ctx.fillStyle = pal.isLight ? '#c2410c' : '#7c3a2d';
    drawPolygon(ctx, [[hx - 4, gY - hh], [hx + hw * 0.5, gY - hh - hh * 0.36], [hx + hw + 4, gY - hh]]);
    ctx.fill();
    ctx.fillStyle = '#fde68a';
    ctx.fillRect(hx + hw * 0.2, gY - hh * 0.72, hw * 0.22, hh * 0.22);
    ctx.fillRect(hx + hw * 0.58, gY - hh * 0.72, hw * 0.22, hh * 0.22);
    // Glowing streetlamp on left
    const lx = x + w * 0.20, lh = h * 0.28;
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(lx, gY);
    ctx.lineTo(lx, gY - lh);
    ctx.stroke();
    glow(ctx, lx, gY - lh, 14, '#fde68a', 0.65);
    ctx.fillStyle = '#fef9c3';
    ctx.beginPath();
    ctx.arc(lx, gY - lh, 2.8, 0, tau);
    ctx.fill();
  } else {
    // Seed / Sprout Park Lawn with Cat (32cm), Dog (62cm) & Pedestrian (1.75m)
    ctx.fillStyle = pal.isLight ? '#22c55e' : '#0f472b';
    ctx.fillRect(x, gY, w, y + h - gY);
    // Cute Cat on left
    const catX = x + w * 0.34;
    ctx.fillStyle = '#ea8a3c';
    ctx.beginPath();
    ctx.ellipse(catX, gY - 5, 5.5, 4.2, 0, 0, tau);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(catX + 3, gY - 10, 3.6, 0, tau);
    ctx.fill();
    // Cute Dog on right
    const dogX = x + w * 0.65;
    ctx.fillStyle = '#d99a5b';
    ctx.beginPath();
    ctx.ellipse(dogX, gY - 7, 7.5, 5.5, 0, 0, tau);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(dogX - 4, gY - 14, 4.6, 0, tau);
    ctx.fill();
    // Pedestrian silhouette standing at far right
    const manX = x + w * 0.80;
    ctx.fillStyle = '#d98b24';
    roundRect(ctx, manX - 5, gY - 29, 10, 18, 4);
    ctx.fill();
    ctx.fillStyle = '#fcd5b5';
    ctx.beginPath();
    ctx.arc(manX, gY - 34, 5, 0, tau);
    ctx.fill();
    ctx.fillStyle = '#334155';
    ctx.fillRect(manX - 4, gY - 11, 3, 11);
    ctx.fillRect(manX + 1, gY - 11, 3, 11);
  }

  // 3. Radiant Procedural Yggdrasil World Tree Silhouette (Seed / Sprout / Mature Tree)

  const crownY = gY - treeH;
  const aura = ctx.createRadialGradient(cx, crownY + treeH * 0.3, 4, cx, crownY + treeH * 0.3, treeH * 0.62);
  aura.addColorStop(0, pal.theme === 'gold' ? 'rgba(251,191,36,0.34)' : 'rgba(52,211,153,0.32)');
  aura.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = aura;
  ctx.beginPath();
  ctx.arc(cx, crownY + treeH * 0.3, treeH * 0.62, 0, Math.PI * 2);
  ctx.fill();

  ctx.save();
  ctx.translate(cx, gY);
  const unit = Math.min(treeH, w * 0.94) * (treeMeters < 1.5 ? 0.54 : 1);
  ctx.scale(inClouds?Math.min(w*.48,unit):unit, inClouds ? treeH/1.07 : unit);
  function facet(color, ...pts) {
    drawPolygon(ctx, pts);
    ctx.fillStyle = color;
    ctx.fill();
  }
  const bark = ['#492431', '#95502b', '#e8a159'];
  if (treeMeters >= 1.5) {
    for (const d of [-1, 1]) {
      facet(bark[1], [-0.02, -0.28], [0.22 * d, -0.47], [0.32 * d, -0.62], [0.18 * d, -0.45], [0.01, -0.4]);
      facet(bark[2], [0, -0.32], [0.25 * d, -0.51], [0.14 * d, -0.41]);
      for (const r of [0.1, 0.17, 0.25]) {
        facet(bark[1], [0, -0.25], [d * r, 0.055 - r * 0.16], [d * r * 0.4, 0.03]);
        facet(bark[2], [0, -0.19], [d * r, 0.055 - r * 0.16], [d * r * 0.75, -0.04]);
      }
    }
    facet(bark[0], [-0.092, 0.035], [-0.027, -0.29], [-0.05, -0.62], [0.026, -0.64], [0.047, -0.27], [0.075, 0.03]);
    facet(bark[1], [-0.077, 0.03], [-0.03, -0.29], [-0.05, -0.62], [0.01, -0.46], [0.018, -0.26]);
    facet(bark[2], [-0.07, 0.01], [-0.03, -0.29], [-0.038, -0.49], [-0.012, -0.27]);
  }
  const leaves =
    pal.theme === 'gold'
      ? ['#843806', '#b3540d', '#ee850f', '#ffc740', '#ffdf74', '#fff0ae', '#fff9dc']
      : ['#044654', '#017b70', '#06ac88', '#45d988', '#adf56e', '#dbff89', '#ecffbb'];
  const rng = random(2468);
  const lobe = (px, py, r, tone) => {
    const points = Array.from({ length: 7 }, (_, i) => {
      const a = (tau * i) / 7 - 0.12;
      return [px + r * Math.cos(a), py + r * (0.67 + 0.22 * rng()) * Math.sin(a)];
    });
    for (let i = 0; i < 7; i++) {
      facet(leaves[tone + [1, 0, 0, 1, 3, 4, 2][i]], [px - r * 0.13, py - r * 0.17], points[i], points[(i + 1) % 7]);
    }
  };
  if (treeMeters < 1.5) {
    ctx.fillStyle = '#ba7136';
    ctx.beginPath();
    ctx.ellipse(0, 0, 0.14, 0.046, 0, 0, tau);
    ctx.fill();
    if (treeMeters > 0) {
      ctx.strokeStyle = '#88d559';
      ctx.lineWidth = 0.038;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(-0.046, -0.32, 0, -0.56);
      ctx.stroke();
      for (const s of [-1, 1]) {
        ctx.fillStyle = s < 0 ? '#59c977' : '#baf256';
        ctx.beginPath();
        ctx.ellipse(s * 0.151, s < 0 ? -0.47 : -0.61, 0.194, 0.067, s * -0.51, 0, tau);
        ctx.fill();
      }
    } else {
      // Dormant glowing seed
      ctx.fillStyle = '#86efac';
      ctx.beginPath();
      ctx.ellipse(0, -0.05, 0.075, 0.055, -0.2, 0, tau);
      ctx.fill();
    }
  } else {
    for (const [row, count] of [4, 5, 4, 3, 2].entries()) {
      for (let j = 0; j < count; j++) {
        const t = j - (count - 1) / 2;
        lobe(t * 0.16 + 0.032 * Math.sin(row * 1.7), -0.496 - row * 0.114 + 0.056 * rng(), 0.139 + 0.063 * rng(), Math.floor(row / 2));
      }
    }
    for (let i = 0; i < 22; i++) {
      ctx.fillStyle = i % 3 ? '#fff9a6' : '#e1ffff';
      ctx.beginPath();
      ctx.arc((rng() - 0.5) * 0.63, -0.46 - rng() * 0.44, 0.004 + rng() * 0.007, 0, tau);
      ctx.fill();
    }
  }
  ctx.restore();
  ctx.restore();

  roundRect(ctx, x, y, w, h, 13);
  ctx.strokeStyle = rgba(pal.accent, pal.isLight ? 0.34 : 0.40);
  ctx.lineWidth = 1.2;
  ctx.stroke();
}

const EVEREST = 8849;
const usePeakComparison = meters => meters >= 1800 && meters < 80000;

// A shared baseline and a linear vertical scale make the altitude readable from the art.
function mountainProfile(ctx,x,y,w,h,meters,pal) {
  const floor = y+h-9, left = x+w*.27, peak = x+w*.73;
  const unit = Math.max(1,h-34)/Math.max(meters,EVEREST);
  const treeH = unit*meters, mountainH = unit*EVEREST;
  const summit = floor-mountainH;
  const gold = pal.theme==='gold';
  const sky=ctx.createLinearGradient(0,y,0,floor);
  const colors=gold?['#100d16','#352135','#b75b30','#ffc868']:['#06122a','#102c55','#387da3','#b8f6f1'];
  colors.forEach((c,i)=>sky.addColorStop([0,.52,.86,1][i],c));
  ctx.fillStyle=sky;
  ctx.fillRect(x,y,w,h);
  const rng=random(931);
  for(let i=0;i<95;i++) {
    ctx.fillStyle=rgba('#ffffff',.13+.64*rng());
    ctx.beginPath();ctx.arc(x+rng()*w,y+rng()*h*.83,.35+rng()*.94,0,tau);ctx.fill();
  }
  glow(ctx,x+.52*w,floor-9,78,gold?'#ffe08c':'#fff6bc',.64);
  // Distant ridges and a faceted snow line. The peak and tree share the same zero.
  for(let band=0;band<3;band++) {
    ctx.beginPath();ctx.moveTo(x,floor);
    for(let k=0;k<=32;k++)ctx.lineTo(x+w*k/32,floor-(3-band)*(3+rng()*6));
    ctx.lineTo(x+w,floor);ctx.closePath();
    ctx.fillStyle=rgba(gold?'#573045':'#154364',.24+band*.16);ctx.fill();
  }
  function ridge(color,...points){
    drawPolygon(ctx,points.map(([u,v])=>[peak+w*.26*u,floor-mountainH*v]));
    ctx.fillStyle=color;ctx.fill();
  }
  ridge('#416481',[-1.12,0],[-.57,.45],[-.44,.46],[0,1],[.42,.52],[.54,.52],[1.12,0]);
  ridge('#183351',[0,1],[.42,.52],[.54,.52],[1.12,0],[-.23,0],[.09,.52],[-.06,.59]);
  ridge('#98b8cd',[-.88,0],[-.37,.49],[0,1],[-.19,.47],[-.51,.14],[-.39,.36]);
  ridge('#f2fcff',[-.48,.46],[0,1],[.27,.69],[.09,.72],[.16,.58],[-.05,.78],[-.22,.5],[-.2,.63]);
  ridge('#6e97b8',[.29,.33],[.42,.52],[.54,.52],[.8,.26],[.49,.44]);
  ctx.fillStyle=gold?'#251626':'#0a2033';
  ctx.fillRect(x,floor,w,h);
  const guide=gold?'#ffdc86':'#b8fff2';
  ctx.save();ctx.lineWidth=1.3;ctx.strokeStyle=guide;ctx.setLineDash([4,4]);
  ctx.beginPath();ctx.moveTo(x+19,floor-treeH);ctx.lineTo(left,floor-treeH);
  ctx.moveTo(peak,summit);ctx.lineTo(x+w-18,summit);ctx.stroke();
  ctx.setLineDash([]);ctx.beginPath();ctx.moveTo(x+19,floor-treeH);ctx.lineTo(x+19,floor);
  for(let i=0;i<=10;i++){
    const ty=floor-i*treeH/10;
    ctx.moveTo(x+19,ty);ctx.lineTo(x+(i%5===0?31:25),ty);
  }
  ctx.stroke();
  ctx.font='bold 16px '+FONT;
  ctx.fillStyle='#fff';ctx.shadowColor='#041328';ctx.shadowBlur=5;
  drawClampedText(ctx,'珠峰',peak,summit-6,w*.42,'center');
  ctx.restore();
  return {cx:left,gY:floor,treeH};
}

function drawDialogueAndHighlightsCard(ctx, data, pal, x, y, w, h, maskPrivate = false, annualMode = false, tag = '05') {
  drawCardBox(ctx, x, y, w, h, 18, pal, pal.purple);
  const s = data.summary || {};
  const peak = data.peakDay || {};
  const lev = data.leverage || {};
  const ch = data.contextHealth || {};
  const fin = data.finops || data.apiEstimate || {};
  const savedUsd = Math.round(Number(fin.totalSavedUsd ?? fin.savedUsd ?? 0));
  const treeMeters = tokensToMeters(s.totalFresh || s.totalOutput || 0);
  const treeStage = resolveAltitudeStage(treeMeters);

  drawSectionHeader(
    ctx, x, y, w, tag, annualMode ? '年度世界树 × 里程碑' : '算力世界树 × 里程碑',
    treeStage.badge,
    pal.accent, pal
  );

  const ix = x + 18;
  const iw = w - 36;
  const topY = y + 52;
  const bodyH = h - 66;
  const compact = w < 440;

  const books = Number(s.threeBodyBooks || 0);
  const paperM = Number(s.paperHeightMeters || 0);
  const physVal = books >= 0.5 ? `${books}部《三体》` : paperM >= 0.2 ? `${paperM}m 纸塔` : `${(s.subConvs || 0).toLocaleString()} 子代理`;
  const vaultGross = Number(
    fin.totalWithoutCacheUsd ?? ((Number(fin.totalActualUsd || 0) + Number(fin.totalSavedUsd || 0)) || 0)
  );
  const vm = vaultMetrics(vaultGross);
  const vaultVal =
    vaultGross >= 1
      ? vm.vaultsFull >= 2
        ? `满舱 ×${vm.vaultsFull} · ${vm.tier.short}`
        : `${vm.tier.label} · ${vm.fillPct}%`
      : physVal;
  const fmtUsdShort = (v) =>
    v >= 1_000_000 ? `$${(v / 1_000_000).toFixed(2)}M` : v >= 10_000 ? `$${(v / 1_000).toFixed(1)}k` : `$${Math.round(v).toLocaleString()}`;
  const vaultSub =
    vaultGross >= 1
      ? savedUsd >= 1
        ? `估 ${fmtUsdShort(vaultGross)} · 省 ${fmtUsdShort(savedUsd)}`
        : `估 ${fmtUsdShort(vaultGross)} · ${physVal}`
      : `峰窗 ${fmtNum(ch.maxCtx || 0)}`;

  const stamps = [
    { lbl: '世界树海拔', val: formatAltitude(treeMeters), sub: usePeakComparison(treeMeters)?'珠峰 ×'+(treeMeters/EVEREST).toFixed(2):fmtNum(s.totalFresh)+' Token', col: pal.accent },
    { lbl: '单日峰值', val: peak.date ? fmtNum(peak.fresh || 0) : '积累中', sub: peak.date ? `${peak.date.slice(5)} · ${(peak.calls || 0).toLocaleString()}轮` : '持续攀升', col: pal.gold },
    { lbl: vaultGross >= 1 ? '等效金库' : '算力物化', val: vaultVal, sub: vaultSub, col: vm.isOverflow ? pal.gold : pal.sky, fillRatio: vaultGross >= 1 ? vm.fill : null },
  ];

  // Side-by-side when wide enough, else diorama on top + 3 clean stamps below
  if (w >= 460) {
    const gap = 12;
    const dioW = Math.round(iw * (w >= 760 ? 0.50 : 0.45));
    const stX = ix + dioW + gap;
    const stW = iw - dioW - gap;
    drawMiniWorldTreeDiorama(ctx, ix, topY, dioW, bodyH, treeMeters, pal);

    const rowGap = 8;
    const rowH = (bodyH - rowGap * 2) / 3;
    stamps.forEach((st, idx) => {
      const sy = topY + idx * (rowH + rowGap);
      const colHex = st.col.startsWith('#') ? st.col : '#38bdf8';
      roundRect(ctx, stX, sy, stW, rowH, 11);
      ctx.fillStyle = pal.cardSub;
      ctx.fill();
      ctx.strokeStyle = rgba(colHex, pal.isLight ? 0.30 : 0.36);
      ctx.lineWidth = 1.1;
      ctx.stroke();

      ctx.fillStyle = pal.fgMuted;
      ctx.font = `bold 12.5px ${FONT}`;
      ctx.fillText(st.lbl, stX + 12, sy + 20);

      ctx.fillStyle = pal.fgSub;
      ctx.font = `bold 12px ${FONT}`;
      ctx.textAlign = 'right';
      drawClampedText(ctx, st.sub, stX + stW - 12, sy + 20, Math.max(60, stW - 102), 'right');
      ctx.textAlign = 'left';

      let vPx = compact ? 18 : 21;
      ctx.font = `bold ${vPx}px ${FONT}`;
      while (vPx > 14 && ctx.measureText(st.val).width > stW - 24) {
        vPx -= 1;
        ctx.font = `bold ${vPx}px ${FONT}`;
      }
      ctx.fillStyle = st.col;
      drawClampedText(ctx, st.val, stX + 12, sy + rowH - (st.fillRatio != null ? 15 : 11), stW - 24);
      if (st.fillRatio != null) {
        drawGradBar(ctx, stX + 12, sy + rowH - 7, stW - 24, 3.5, st.fillRatio, pal.accent, st.fillRatio >= 1 ? pal.gold : pal.sky, pal);
      }
    });
  } else {
    const stampH = Math.max(68, Math.round(bodyH * 0.38));
    const dioH = Math.max(92, bodyH - stampH - 10);
    drawMiniWorldTreeDiorama(ctx, ix, topY, iw, dioH, treeMeters, pal);

    const stampTop = topY + dioH + 10;
    const stGap = 8;
    const stW = (iw - stGap * 2) / 3;
    stamps.forEach((st, idx) => {
      const sx = ix + idx * (stW + stGap);
      const colHex = st.col.startsWith('#') ? st.col : '#38bdf8';
      roundRect(ctx, sx, stampTop, stW, stampH, 10);
      ctx.fillStyle = pal.cardSub;
      ctx.fill();
      ctx.strokeStyle = rgba(colHex, pal.isLight ? 0.30 : 0.36);
      ctx.lineWidth = 1.1;
      ctx.stroke();

      ctx.fillStyle = pal.fgMuted;
      ctx.font = `bold 12px ${FONT}`;
      drawClampedText(ctx, st.lbl, sx + 8, stampTop + Math.round(stampH * 0.28), stW - 16);

      let vPx = 16.5;
      ctx.font = `bold ${vPx}px ${FONT}`;
      while (vPx > 12 && ctx.measureText(st.val).width > stW - 16) {
        vPx -= 1;
        ctx.font = `bold ${vPx}px ${FONT}`;
      }
      ctx.fillStyle = st.col;
      drawClampedText(ctx, st.val, sx + 8, stampTop + Math.round(stampH * 0.62), stW - 16);

      ctx.fillStyle = pal.fgSub;
      ctx.font = `bold 11px ${FONT}`;
      drawClampedText(ctx, st.sub, sx + 8, stampTop + Math.round(stampH * 0.88), stW - 16);
    });
  }
}

// Card: Honor Medal Vault (Always 3 Spacious Horizontal Collector Pedestals — Big Readable Text!)
function drawMedalVaultCard(ctx, data, pal, x, y, w, h, pinnedBadges, annualMode = false) {
  const badges = Array.isArray(data.achievements) ? data.achievements : [];
  const totalStars = badges.reduce((sum, b) => sum + Number(b.level || 0), 0);
  const maxStars = Math.max(1, badges.length * 10);
  const unlockedCnt = badges.filter((b) => b.unlocked).length;
  const rank = resolveHallRank(totalStars, maxStars);

  drawCardBox(ctx, x, y, w, h, 18, pal, pal.gold);
  const fullTag = badges.length > 0 && unlockedCnt >= badges.length ? ' · 全满贯' : '';
  const starRight = `${rank.title} · ★ ${totalStars}/${maxStars} · ${unlockedCnt}/${badges.length} 枚${fullTag}`;
  drawSectionHeader(ctx, x, y, w, '06', annualMode ? '年度荣誉殿堂 · TOP 3' : '荣耀勋章殿堂 · TOP 3', starRight, pal.gold, pal);

  if (!badges.length) return emptyPanel(ctx,x,y,w,h,pal,'暂无勋章记录');
  const count = Math.min(badges.length,3);
  const showcase = getShowcaseMedals(badges, pinnedBadges, count, POSTER_EXCLUDE_BADGES);
  const pinnedSet = new Set(Array.isArray(pinnedBadges) ? pinnedBadges : []);
  const mGap = 14;
  const mW = (w - 40 - mGap * (count - 1)) / count;
  const mTop = y + 54;
  const mH = h - 70;

  showcase.forEach((b, idx) => {
    const mx = x + 20 + idx * (mW + mGap);
    const lv = Number(b.level || 0);
    const isPinned = pinnedSet.has(b.id);
    const tierCol = lv >= 8 ? pal.mythicText : lv >= 5 ? pal.gold : pal.accent;

    roundRect(ctx, mx, mTop, mW, mH, 14);
    ctx.fillStyle = pal.cardSub;
    ctx.fill();
    ctx.strokeStyle = lv >= 8 ? pal.mythicBorder : pal.cardBorder;
    ctx.lineWidth = lv >= 8 ? 1.5 : 1.1;
    ctx.stroke();

    ctx.save();
    roundRect(ctx, mx, mTop, mW, mH, 14);
    ctx.clip();
    const glow = ctx.createRadialGradient(mx + 56, mTop + mH / 2, 4, mx + 56, mTop + mH / 2, 100);
    glow.addColorStop(0, rgba(tierCol.startsWith('#') ? tierCol : '#fbbf24', pal.isLight ? 0.12 : 0.20));
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(mx, mTop, mW, mH);
    ctx.restore();

    const medalR = Math.min(44, Math.max(36, Math.floor(mH * 0.27)));
    const mcx = mx + medalR + 18;
    const mcy = mTop + mH / 2 + 2;
    drawCanvasMedal(ctx, b, mcx, mcy, medalR, pal);

    const tx = mcx + medalR + 14;
    const tw = mx + mW - tx - 14;
    const rkTxt = isPinned ? '★ 置顶' : `#${idx + 1}`;
    const topPad = Math.max(14, Math.round((mH - 122) / 2));

    drawPill(ctx, tx, mTop + topPad, rkTxt, tierCol, pal.card, pal.cardBorder, null, 24, 12.5, 10);

    ctx.fillStyle = pal.fg;
    ctx.font = `bold 21px ${FONT}`;
    drawClampedText(ctx, b.title, tx, mTop + topPad + 50, tw);

    ctx.fillStyle = tierCol;
    ctx.font = `bold 16px ${FONT}`;
    drawClampedText(ctx, `Lv.${b.level} ${b.tier} · ${b.cur}${b.unit}`, tx, mTop + topPad + 76, tw);

    ctx.fillStyle = pal.fgSub;
    ctx.font = `15px ${FONT}`;
    drawWrappedText(ctx, b.desc || '', tx, mTop + topPad + 103, tw, 20, mH<150 ? 1 : 2, 'left');
  });
}

function drawTicketBarcode(ctx, seedVal, x, y, w, h, pal) {
  let v = Math.abs(Math.floor(seedVal || 42184));
  ctx.fillStyle = pal.fgMuted;
  let cx = x;
  while (cx < x + w - 4) {
    v = (v * 1103515245 + 12345) & 0x7fffffff;
    const bw = ((v >> 16) % 4) + 1.5;
    const gap = ((v >> 20) % 3) + 2;
    ctx.globalAlpha = (v >> 12) % 3 === 0 ? 0.78 : 0.32;
    ctx.fillRect(cx, y, bw, h);
    cx += bw + gap;
  }
  ctx.globalAlpha = 1;
}

function drawInstallBanner(ctx, data, x, y, w, h, pal) {
  const rawRepo = String(data?.pluginRepo || 'https://github.com/LEFTX1/antigravity-token-heatmap')
    .trim()
    .replace(/\.git$/, '')
    .replace(/\/+$/, '');
  const cmdTxt = `agy plugin install ${rawRepo}`;
  const badgeTxt = '安装同款';
  const hintTxt = '发此图给 Antigravity 即可安装';

  roundRect(ctx, x, y, w, h, 11);
  ctx.fillStyle = pal.cardSub;
  ctx.fill();
  ctx.strokeStyle = pal.cardBorder;
  ctx.lineWidth = 1.2;
  ctx.stroke();

  ctx.save();
  roundRect(ctx, x, y, w, h, 11);
  ctx.clip();
  ctx.fillStyle = pal.accent;
  ctx.fillRect(x, y, 4, h);
  ctx.restore();

  const cy = y + h / 2;
  ctx.font = `bold 13.5px ${FONT}`;
  const badgeW = ctx.measureText(badgeTxt).width + 20;
  const pillX = x + 12;
  const pillH = 26;
  roundRect(ctx, pillX, cy - pillH / 2, badgeW, pillH, 13);
  ctx.fillStyle = pal.accentSoft;
  ctx.fill();
  ctx.strokeStyle = pal.accent;
  ctx.lineWidth = 1;
  ctx.stroke();

  ctx.fillStyle = pal.accent;
  ctx.textBaseline = 'middle';
  ctx.fillText(badgeTxt, pillX + 10, cy + 0.5);

  ctx.font = `13px ${FONT}`;
  const hintW = ctx.measureText(hintTxt).width;
  const cmdX = pillX + badgeW + 10;

  let cmdFontPx = 14.5;
  ctx.font = `bold ${cmdFontPx}px ${MONO}`;
  let cmdW = ctx.measureText(cmdTxt).width;
  const maxWithHint = w - (cmdX - x) - hintW - 22;
  const showHint = cmdW <= maxWithHint;
  const maxCmdW = showHint ? maxWithHint : w - (cmdX - x) - 14;

  while (cmdW > maxCmdW && cmdFontPx > 10.5) {
    cmdFontPx -= 0.5;
    ctx.font = `bold ${cmdFontPx}px ${MONO}`;
    cmdW = ctx.measureText(cmdTxt).width;
  }

  ctx.fillStyle = pal.fg;
  drawClampedText(ctx, cmdTxt, cmdX, cy + 0.5, maxCmdW);

  if (showHint) {
    ctx.fillStyle = pal.fgMuted;
    ctx.font = `13px ${FONT}`;
    ctx.textAlign = 'right';
    ctx.fillText(hintTxt, x + w - 12, cy + 0.5);
    ctx.textAlign = 'left';
  }
  ctx.textBaseline = 'alphabetic';
}

function drawMasthead(ctx, data, pal, L, W, y, isPortrait, maskPrivate, annualMode = false, opts = {}) {
  const customTitle = String(opts?.customTitle || '').trim();
  const customAuthor = String(opts?.customAuthor || '').trim();
  const s = data.summary || {};
  const chrono = data.chronotype || {};
  const badges = Array.isArray(data.achievements) ? data.achievements : [];
  const totalStars = badges.reduce((sum, b) => sum + Number(b.level || 0), 0);
  const rank = resolveHallRank(totalStars, Math.max(1, badges.length * 10));
  const personaTxt = (chrono.title || 'AI 极客开发者').replace(/^[^\u4e00-\u9fa5A-Za-z0-9]+/, '');
  const winDays = Number(data.windowDays || 0);
  const yr = String(data.lastDate || '').slice(0, 4) || String(new Date().getFullYear());
  const mainTitle = customTitle || (annualMode
    ? (winDays === 7 ? '近 7 天 AI 年度战报' : winDays === 30 ? '近 30 天 AI 年度战报' : `${yr} AI 协同年度报告`)
    : (winDays === 7 ? '近 7 天 AI 编程战绩' : winDays === 30 ? '近 30 天 AI 编程战绩' : 'AI 编程战绩档案'));
  const winTag = winDays === 7 ? '近 7 天 · ' : winDays === 30 ? '近 30 天 · ' : '';
  const dateTag = `${customAuthor ? `${customAuthor} · ` : ''}${winTag}${data.firstDate || ''} → ${data.lastDate || ''} · ${s.activeDays || 0} 天`;

  drawBrandPrism(ctx, L, y, 30, pal);
  ctx.fillStyle = pal.accent;
  ctx.font = `bold 15px ${MONO}`;
  ctx.fillText(
    annualMode ? `${yr} ANNUAL EDITION  //  YEAR IN CODE` : 'ANTIGRAVITY  //  AI CODING CHRONICLE',
    L + 40,
    y + 21
  );

  if (isPortrait) {
    ctx.font = `bold 14.5px ${FONT}`;
    const dtW = ctx.measureText(dateTag).width + 24;
    drawPill(ctx, W - L - dtW, y - 1, dateTag, pal.fgSub, pal.cardSub, pal.cardBorder, null, 32, 14.5);

    ctx.fillStyle = pal.fg;
    ctx.font = `bold 42px ${FONT}`;
    ctx.fillText(mainTitle, L, y + 76);

    let px = L;
    const py = y + 96;
    px += drawPill(ctx, px, py, rank.title, pal.gold, pal.cardSub, pal.cardBorder, pal.gold, 32, 14.5) + 10;
    px += drawPill(ctx, px, py, `${personaTxt} ${String(chrono.peakHr ?? 0).padStart(2, '0')}:00`, pal.accent, pal.accentSoft, pal.accent, pal.accent, 32, 14.5) + 10;
    px += drawPill(ctx, px, py, `连击 ${s.currentStreak || 0}/${Math.max(s.longestStreak||0,s.currentStreak||0)} 天`, pal.orange, pal.cardSub, pal.cardBorder, pal.orange, 32, 14.5) + 10;
    if (maskPrivate && px + 106 <= W - L) {
      drawPill(ctx, px, py, '已脱敏', pal.fgSub, pal.cardSub, pal.cardBorder, pal.accent, 32, 14.5);
    }
  } else {
    ctx.fillStyle = pal.fg;
    ctx.font = `bold 28px ${FONT}`;
    ctx.fillText(mainTitle, L + 40, y + 52);

    const pills = [
      [rank.title, pal.gold, pal.cardSub, pal.cardBorder, pal.gold],
      [`${personaTxt} ${String(chrono.peakHr ?? 0).padStart(2, '0')}:00`, pal.accent, pal.accentSoft, pal.accent, pal.accent],
      [`连击 ${s.currentStreak || 0}/${Math.max(s.longestStreak||0,s.currentStreak||0)} 天`, pal.orange, pal.cardSub, pal.cardBorder, pal.orange],
      [dateTag, pal.fgSub, pal.cardSub, pal.cardBorder, null],
    ];
    if (maskPrivate) pills.push(['已脱敏', pal.fgSub, pal.cardSub, pal.cardBorder, pal.accent]);

    ctx.font = `bold 14.5px ${FONT}`;
    const widths = pills.map(([txt, , , , dot]) => Math.ceil(ctx.measureText(txt).width + 24 + (dot ? 12 : 0)));
    const totalW = widths.reduce((a, b) => a + b, 0) + (pills.length - 1) * 9;
    let px = W - L - totalW;
    pills.forEach(([txt, fg, bg, bd, dot]) => {
      px += drawPill(ctx, px, y + 10, txt, fg, bg, bd, dot, 34, 14.5) + 9;
    });

    ctx.strokeStyle = pal.hairline;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(L, y + 64);
    ctx.lineTo(W - L, y + 64);
    ctx.stroke();
  }
}

// =========================================================================
// Dynamic Poster Sizing (Balanced Widescreen & Portrait — Zero Dead Voids)
// =========================================================================
function computePosterMetrics(data, weeks, layout = 'portrait') {
  const radar = Array.isArray(data.radarStats) ? data.radarStats : [];
  if (layout === 'landscape') {
    const W = 1920;
    const L = 58;
    const LW = 632;
    const spineX = L + LW + 20;
    const RX = spineX + 20;
    const RW = W - L - RX;
    if (weeks.length <= 18) {
      const bgW = Math.round(RW * 0.57);
      const diaW = RW - bgW - 18;
      const extraH = 48;
      return { W, H: 1080 + extraH, extraH, bgW, diaW, isLongWeeks: false };
    }
    const bgH = 282;
    const bodyBottom = 628 + bgH + 14 + 204;
    const extraH = Math.max(0, bodyBottom - 942);
    return { W, H: 1080 + extraH, extraH, bgH, isLongWeeks: true };
  }

  const W = 1080;
  const L = 62;
  const RW = W - L * 2;
  const bgH = 348;
  const isCompactWeeks = weeks.length <= 18 && radar.length === 6;
  const bgY = isCompactWeeks ? 1208 : 1174;
  const medalY = isCompactWeeks ? bgY + bgH + 14 : bgY + bgH + 14 + 244 + 14;
  const notchY = medalY + 252 + 16;
  const H = notchY + 194;
  return { W, H, bgH, isCompactWeeks };
}

export function getPosterDimensions(data,weeks,layout='portrait',edition='detail'){
  if(edition==='phone'){
    const [logicalW,logicalH]=layout==='landscape'?[960,540]:[540,960];
    return {width:logicalW*4,height:logicalH*4,logicalW,logicalH};
  }
  const m = computePosterMetrics(data, weeks, layout === 'landscape' ? 'landscape' : 'portrait');
  return {
    width: m.W * POSTER_SCALE,
    height: m.H * POSTER_SCALE,
    logicalW: m.W,
    logicalH: m.H,
  };
}

// =========================================================================
// Layout 1: Portrait Chronicle (1080 x Dynamic Height)
// =========================================================================
function renderPortraitPoster(ctx, data, weeks, monthLabels, scale, pal, pinnedBadges = [], maskPrivate = true, annualMode = false, metrics = null, opts = {}) {
  const m = metrics || computePosterMetrics(data, weeks, 'portrait');
  const W = m.W;
  const H = m.H;
  const bgH = m.bgH;
  const s = data.summary || {};
  const t = data.tools || {};
  const chrono = data.chronotype || {};
  const radar = Array.isArray(data.radarStats) ? data.radarStats : [];
  const radarAvg = radar.length
    ? Math.round(radar.reduce((acc, ax) => acc + Number(ax.score || 0), 0) / radar.length)
    : 0;

  const L = 62;
  const RW = W - L * 2; // 956px

  let medalY;
  if (m.isCompactWeeks) {
    const bgY = 1208;
    medalY = bgY + bgH + 14;
  } else {
    const bgY = 1174;
    const diaY = bgY + bgH + 14;
    medalY = diaY + 244 + 14;
  }
  const notchY = medalY + 252 + 16;

  const bgSpheres = data.posterStars;
  drawAtmosphericCanvas(ctx, W, H, pal, 840, 320, bgSpheres);
  drawEditorialTicketFrame(ctx, W, H, 28, notchY, pal);

  drawMasthead(ctx, data, pal, L, W, 52, true, maskPrivate, annualMode, opts);

  ctx.strokeStyle = pal.hairline;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(L, 192);
  ctx.lineTo(W - L, 192);
  ctx.stroke();

  // Band 2: Hero Output + 24H Sunburst Dial (clean vertical clearance above Personal Record Tiles)
  drawHeroStage(ctx, data, pal, L, 204, 622, 198, annualMode);
  drawRadialChronotype(ctx, chrono.hourlyCalls || new Array(24).fill(0), 872, 290, 81, pal, chrono.desc || '');

  // Band 3: 2x2 Big Personal Record Cards
  drawPersonalRecordTiles(ctx, data, pal, L, 418, RW, 224);

  if (m.isCompactWeeks) {
    const hmW = 516;
    const radX = L + hmW + 16;
    const radW = RW - hmW - 16; // 424px

    drawHeatmapCard(ctx, data, weeks, monthLabels, scale, pal, L, 656, hmW, 258, annualMode);

    drawCardBox(ctx, radX, 656, radW, 258, 18, pal, pal.purple);
    drawSectionHeader(ctx, radX, 656, radW, '◈', '六维能力雷达', `综合 ${radarAvg} 分`, pal.accent, pal);
    drawCanvasHexRadar(ctx, radar, radX + radW / 2, 656 + 153, 58, pal);

    const arsW = 446;
    const diaW = RW - arsW - 16;
    drawArsenalCard(ctx, data, pal, L, 928, arsW, 266, annualMode);
    drawDialogueAndHighlightsCard(ctx, data, pal, L + arsW + 16, 928, diaW, 266, maskPrivate, annualMode, '04');

    // Full-Width Dynamic 2.5D Sphere Showcase Band
    drawBattlegroundsCard(ctx, data, pal, L, 1208, RW, bgH, maskPrivate, annualMode, '05');
  } else {
    drawHeatmapCard(ctx, data, weeks, monthLabels, scale, pal, L, 656, RW, 212, annualMode);

    const radW = 398;
    const arsW = RW - radW - 16;
    drawCardBox(ctx, L, 882, radW, 278, 18, pal, pal.purple);
    drawSectionHeader(ctx, L, 882, radW, '◈', '六维能力雷达', `综合 ${radarAvg} 分`, pal.accent, pal);
    drawCanvasHexRadar(ctx, radar, L + radW / 2, 882 + 164, 63, pal);

    drawArsenalCard(ctx, data, pal, L + radW + 16, 882, arsW, 278, annualMode);

    // Full-Width Dynamic 2.5D Sphere Showcase Band
    const bgY = 1174;
    drawBattlegroundsCard(ctx, data, pal, L, bgY, RW, bgH, maskPrivate, annualMode);

    drawDialogueAndHighlightsCard(ctx, data, pal, L, bgY + bgH + 14, RW, 244, maskPrivate, annualMode);
  }

  // Honor Medal Vault (3 spacious horizontal pedestals)
  drawMedalVaultCard(ctx, data, pal, L, medalY, RW, 252, pinnedBadges, annualMode);

  // Clean Editorial Archival Colophon Footer (Zero clunky boilerplate Chinese prose!)
  const yrFoot = String(data.lastDate || '').slice(0, 4) || String(new Date().getFullYear());
  drawBrandPrism(ctx, L, notchY + 20, 34, pal);
  ctx.fillStyle = pal.fg;
  ctx.font = `bold 17px ${MONO}`;
  ctx.fillText(`ANTIGRAVITY  //  EDITION ${yrFoot}`, L + 46, notchY + 35);

  ctx.fillStyle = pal.fgMuted;
  ctx.font = `bold 13.5px ${MONO}`;
  ctx.fillText(
    `COSMIC CHRONICLE  ·  ${data.firstDate || ''} — ${data.lastDate || ''}  ·  LOCAL ARCHIVE`,
    L + 46,
    notchY + 57
  );

  drawTicketBarcode(ctx, Number(s.totalOutput || 0) + Number(s.totalCalls || 0), W - L - 190, notchY + 16, 190, 38, pal);
  ctx.fillStyle = pal.fgMuted;
  ctx.font = `bold 13px ${MONO}`;
  ctx.textAlign = 'right';
  ctx.fillText(`NO.${String(s.totalCalls || 0).padStart(6, '0')} · ${data.lastDate || ''}`, W - L, notchY + 72);
  ctx.textAlign = 'left';

  drawInstallBanner(ctx, data, L, notchY + 90, RW, 46, pal);
}

// =========================================================================
// Layout 2: Widescreen Spread (1920 x Dynamic Height)
// =========================================================================
function renderLandscapePoster(ctx, data, weeks, monthLabels, scale, pal, pinnedBadges = [], maskPrivate = true, annualMode = false, metrics = null, opts = {}) {
  const m = metrics || computePosterMetrics(data, weeks, 'landscape');
  const W = m.W;
  const H = m.H;
  const extraH = m.extraH || 0;
  const s = data.summary || {};
  const t = data.tools || {};
  const chrono = data.chronotype || {};
  const radar = Array.isArray(data.radarStats) ? data.radarStats : [];
  const radarAvg = radar.length
    ? Math.round(radar.reduce((acc, ax) => acc + Number(ax.score || 0), 0) / radar.length)
    : 0;

  const bgSpheres = data.posterStars;
  drawAtmosphericCanvas(ctx, W, H, pal, 1080, 520, bgSpheres);
  drawEditorialTicketFrame(ctx, W, H, 28, 0, pal);

  const L = 58;
  drawMasthead(ctx, data, pal, L, W, 52, false, maskPrivate, annualMode, opts);

  // Left Narrative Spine (x = 58..690, LW = 632)
  const LW = 632;
  const spineX = L + LW + 20;
  const bodyBottom = 942 + extraH;
  ctx.strokeStyle = pal.hairline;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(spineX, 130);
  ctx.lineTo(spineX, bodyBottom);
  ctx.stroke();

  drawHeroStage(ctx, data, pal, L, 130, LW, 196, annualMode);
  const tilesH = 254 + Math.round(extraH * 0.22);
  drawPersonalRecordTiles(ctx, data, pal, L, 338, LW, tilesH);

  const dialY = 338 + tilesH + 16;
  const dialH = bodyBottom - dialY;
  drawCardBox(ctx, L, dialY, LW, dialH, 18, pal, pal.purple);
  drawSectionHeader(ctx, L, dialY, LW, '◈', '作息节律 × 六维战力', `综合 ${radarAvg} 分`, pal.accent, pal);

  const showDialRibbon = dialH >= 384;
  const ribbonH = showDialRibbon ? 54 : 0;
  const ribbonY = dialY + dialH - ribbonH - 12;
  const dialZoneTop = dialY + 52;
  const dialZoneBot = showDialRibbon ? ribbonY - 10 : dialY + dialH - 14;
  const dialZoneH = Math.max(200, dialZoneBot - dialZoneTop);

  ctx.strokeStyle = pal.hairline;
  ctx.beginPath();
  ctx.moveTo(L + LW * 0.47, dialZoneTop + 8);
  ctx.lineTo(L + LW * 0.47, dialZoneBot - 6);
  ctx.stroke();

  const dialR = Math.min(90, Math.max(78, Math.round(78 + Math.max(0, dialZoneH - 254) * 0.14)));
  const dialCy = dialZoneTop + dialZoneH * 0.465;
  drawRadialChronotype(ctx, chrono.hourlyCalls || new Array(24).fill(0), L + 146, dialCy, dialR, pal, chrono.desc || '');
  drawCanvasHexRadar(ctx, radar, L + LW - 158, dialCy + 2, Math.min(74,dialR), pal);

  // Bottom Telemetry Summary Ribbon inside 作息节律 × 六维战力 when expanded (Zero dead void!)
  if (showDialRibbon) {
    const axisLabels = { code: '代码', think: '推演', cmd: '终端', scout: '侦察', swarm: '集群', endurance: '耐力' };
    const sortedAxes = [...radar].sort((a, b) => Number(b.score || 0) - Number(a.score || 0));
    const topAx = sortedAxes[0];
    const topAxTxt = topAx ? `${axisLabels[topAx.key] || topAx.label || '核心'} ${topAx.score} 分` : `综合 ${radarAvg} 分`;
    const avgDayCalls = Math.round(Number(s.totalCalls || 0) / Math.max(1, Number(s.activeDays || 1)));
    const personaShort = (chrono.title || '极客节律').replace(/^[^\u4e00-\u9fa5A-Za-z0-9]+/, '').slice(0, 8);
    const chips = [
      { lbl: '黄金节律', val: `${String(chrono.peakHr ?? 0).padStart(2, '0')}:00 · ${personaShort}`, col: pal.accent },
      { lbl: '最强战力', val: topAxTxt, col: pal.purple },
      { lbl: '日均节奏', val: `${avgDayCalls.toLocaleString()} 轮/天 · ${s.activeDays || 0}天`, col: pal.sky },
    ];
    const rx0 = L + 16;
    const rw0 = LW - 32;
    const cGap = 10;
    const cW = (rw0 - cGap * 2) / 3;
    chips.forEach((chItem, idx) => {
      const cx0 = rx0 + idx * (cW + cGap);
      const colHex = chItem.col.startsWith('#') ? chItem.col : '#38bdf8';
      roundRect(ctx, cx0, ribbonY, cW, ribbonH, 10);
      ctx.fillStyle = pal.cardSub;
      ctx.fill();
      ctx.strokeStyle = rgba(colHex, pal.isLight ? 0.26 : 0.34);
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.fillStyle = pal.fgMuted;
      ctx.font = `bold 12px ${FONT}`;
      drawClampedText(ctx, chItem.lbl, cx0 + 10, ribbonY + 19, cW - 18);

      ctx.fillStyle = chItem.col;
      ctx.font = `bold 14.5px ${FONT}`;
      drawClampedText(ctx, chItem.val, cx0 + 10, ribbonY + 41, cW - 18);
    });
  }

  // Right Stage (x = 730..1862, RW = 1132)
  const RX = spineX + 20;
  const RW = W - L - RX;

  if (!m.isLongWeeks) {
    const cols = weeks.length;
    const gap = cols > 12 ? 5 : 6;
    const sqIdeal = cols <= 6 ? 32 : 25;
    const gridW = 24 + cols * sqIdeal + (cols - 1) * gap;
    const hmW = Math.max(410, Math.min(520, gridW + 52));
    const arsW = RW - hmW - 18;

    drawHeatmapCard(ctx, data, weeks, monthLabels, scale, pal, RX, 130, hmW, 328, annualMode);
    drawArsenalCard(ctx, data, pal, RX + hmW + 18, 130, arsW, 328, annualMode);

    const midY = 474;
    const midH = 244 + extraH;
    const bgW = m.bgW || Math.round(RW * 0.57);
    const diaW = m.diaW || RW - bgW - 18;
    drawBattlegroundsCard(ctx, data, pal, RX, midY, bgW, midH, maskPrivate, annualMode);
    drawDialogueAndHighlightsCard(ctx, data, pal, RX + bgW + 18, midY, diaW, midH, maskPrivate, annualMode);

    drawMedalVaultCard(ctx, data, pal, RX, midY + midH + 16, RW, 208, pinnedBadges, annualMode);
  } else {
    drawHeatmapCard(ctx, data, weeks, monthLabels, scale, pal, RX, 130, RW, 224, annualMode);

    const r2Y = 368;
    const r2H = 246;
    const arsW = Math.round((RW - 18) * 0.50);
    const diaW = RW - arsW - 18;
    drawArsenalCard(ctx, data, pal, RX, r2Y, arsW, r2H, annualMode);
    drawDialogueAndHighlightsCard(ctx, data, pal, RX + arsW + 18, r2Y, diaW, r2H, maskPrivate, annualMode, '04');

    const bgY = 628;
    const bgH = m.bgH || 240;
    drawBattlegroundsCard(ctx, data, pal, RX, bgY, RW, bgH, maskPrivate, annualMode, '05');

    drawMedalVaultCard(ctx, data, pal, RX, bgY + bgH + 14, RW, 204, pinnedBadges, annualMode);
  }

  // Full-Width Clean Editorial Collector Colophon Footer
  const footLineY = 954 + extraH;
  ctx.strokeStyle = pal.hairline;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(L, footLineY);
  ctx.lineTo(W - L, footLineY);
  ctx.stroke();

  const yrLand = String(data.lastDate || '').slice(0, 4) || String(new Date().getFullYear());
  drawBrandPrism(ctx, L, footLineY + 18, 34, pal);
  ctx.fillStyle = pal.fg;
  ctx.font = `bold 16.5px ${MONO}`;
  ctx.fillText(`ANTIGRAVITY  //  EDITION ${yrLand}`, L + 46, footLineY + 33);
  ctx.fillStyle = pal.fgMuted;
  ctx.font = `bold 13px ${MONO}`;
  drawClampedText(
    ctx,
    `COSMIC CHRONICLE  ·  ${data.firstDate || ''} — ${data.lastDate || ''}  ·  LOCAL ARCHIVE`,
    L + 46,
    footLineY + 55,
    600
  );

  drawInstallBanner(ctx, data, L + 680, footLineY + 16, 860, 44, pal);

  drawTicketBarcode(ctx, Number(s.totalOutput || 0) + Number(s.totalCalls || 0), W - L - 220, footLineY + 14, 220, 32, pal);
  ctx.fillStyle = pal.fgMuted;
  ctx.font = `bold 13px ${MONO}`;
  ctx.textAlign = 'right';
  ctx.fillText(`NO.${String(s.totalCalls || 0).padStart(6, '0')} · ${data.lastDate || ''}`, W - L, footLineY + 64);
  ctx.textAlign = 'left';
}

function posterText(ctx,value,x,y,width,px,color,align='left') {
  ctx.font='bold '+px+'px '+FONT;
  const measured=ctx.measureText(value).width;
  if(measured>width)ctx.font='bold '+Math.max(15,px*width/measured-.2)+'px '+FONT;
  ctx.fillStyle=color;
  drawClampedText(ctx,value,x,y,width,align);
}

function phoneCalendar(ctx,weeks,months,scale,pal,x,y,w,h) {
  drawCardBox(ctx,x,y,w,h,15,pal,pal.accent);
  const cols=Math.max(1,weeks.length), gap=cols>35?Math.min(1.8,(w-50)/cols*.25):3;
  const left=x+36,top=y+67, cw=(w-50+gap)/cols-gap, ch=(h-100-6*gap)/7;
  const peak=weeks.flat().reduce((best,d)=>!d.isFuture&&d.info?.fresh>(best?.info?.fresh||0)?d:best,null);
  const ink=(...args)=>posterText(ctx,...args);
  ink('能量热力图',x+15,y+30,143,23,pal.fg);
  ink(peak?'峰值 '+peak.key.slice(5)+' · '+fmtNum(peak.info.fresh):'暂无活跃记录',x+w-14,y+30,w-163,19,pal.gold,'right');
  let end=-Infinity;
  for(let i=0;i<weeks.length;i++){
    const xx=left+i*(cw+gap);
    const label=months[i];
    if(label){
      const px=Math.min(x+w-47,xx);
      if(px>end){ink(label,px,top-9,41,16,pal.fgSub);end=px+36;}
    }
    weeks[i].forEach((d,j)=>{
      const yy=top+j*(ch+gap);
      if(i===0 && j%2===0)ink('日一二三四五六'[j],x+18,yy+ch*.5+5,18,16,pal.fgSub,'center');
      if(d.isFuture)return;
      const val=d.info?.fresh||0;
      const spec=val>0?themeColorForRatio(scale.ratioFor(val),pal):null;
      roundRect(ctx,xx,yy,cw,ch,Math.min(cw*.24,4));
      ctx.fillStyle=spec?.bg||pal.ramp0;ctx.fill();
      if(d===peak){ctx.lineWidth=1.8;ctx.strokeStyle=pal.peakStroke;ctx.stroke();}
      if(spec && cw>=19 && ch>=14){
        const fg=spec.fg||(spec.t>.55?'#231800':'#fff7ce');
        ink(String(d.dayNum),xx+cw*.5,yy+ch*.5+5.5,cw-1,Math.min(17,ch*.88),fg,'center');
      }
    });
  }
  ink(cols+' 周 · 每格 1 天',x+14,y+h-11,188,16,pal.fgSub);
  const bar=x+w-132;
  ink('少',bar-8,y+h-11,18,16,pal.fgSub,'right');
  for(let i=0;i<7;i++){
    roundRect(ctx,bar+i*14,y+h-22,11,11,2.8);
    ctx.fillStyle=i?themeColorForRatio((i-1)/5,pal).bg:pal.ramp0;ctx.fill();
  }
  ink('多',x+w-13,y+h-11,18,16,pal.fgSub,'right');
}

function collectorPhone(ctx,data,pal,land,annual,{W,H},weeks,months,scale,pinned,opts={}){
  const customTitle=String(opts?.customTitle||'').trim();
  const customAuthor=String(opts?.customAuthor||'').trim();
  const s=data.summary||{},tools=data.tools||{},chrono=data.chronotype||{};
  const badges=data.achievements||[], won=badges.filter(b=>b.unlocked);
  const stars=badges.reduce((n,b)=>n+Number(b.level||0),0);
  const rank=resolveHallRank(stars,10*badges.length);
  const text=(...a)=>posterText(ctx,...a);
  const count=n=>Number(n||0).toLocaleString('zh-CN');
  const x=30,w=land?466:480;
  drawAtmosphericCanvas(ctx,W,H,pal,land?730:406,170,data.posterStars);
  // Reuse the planet's actual ID and palette from the conversation map.
  const planets=data.posterStars;
  const ring=planets.find(p=>p.type===4);
  for(const [p,u,v,r] of [[ring||planets[0],.925,.08,94],[planets[1],.04,.7,89],[planets[2],.96,.97,83]]){
    if(!p)continue;
    ctx.save();ctx.globalAlpha=pal.isLight?.09:.16;
    const tex=surface(p,384);
    disk(ctx,tex,p,W*u,H*v,r);
    tex.width=tex.height=1;ctx.restore();
  }
  drawEditorialTicketFrame(ctx,W,H,12,land?0:845,pal);
  drawBrandPrism(ctx,x,31,23,pal);
  ctx.font='bold 17px '+MONO;
  ctx.fillStyle=pal.accent;ctx.fillText('ANTIGRAVITY  //  '+(annual?'YEAR':'CODE'),x+31,48,w-278);
  const date=[data.firstDate,data.lastDate].filter(Boolean).join(' → ');
  text(date,x+w,48,w-230,17,pal.fgSub,'right');
  text(customTitle||(annual?'AI 协同年度报告':'AI 编程战绩档案'),x,92,w-149,38,pal.fg);
  if(customAuthor)text('by '+customAuthor,x,144,w-175,15,pal.fgMuted);
  const n=drawPill(ctx,x,105,rank.title,pal.gold,pal.cardSub,pal.cardBorder,pal.gold,30,17,10);
  drawPill(ctx,x+n+9,105,'连击 '+(s.currentStreak||0)+' 天',pal.orange,pal.cardSub,pal.cardBorder,pal.orange,30,17,10);
  drawRadialChronotype(ctx,chrono.hourlyCalls||[],x+w-76,157,54,pal);
  ctx.fillStyle=pal.accent;roundRect(ctx,x,152,4,79,2);ctx.fill();
  text('01  //  净耗 Token',x+14,169,195,18,pal.accent);
  const ink=ctx.createLinearGradient(x+14,181,x+190,236);
  pal.heroGrad.forEach((c,i)=>ink.addColorStop(i/(pal.heroGrad.length-1),c));
  ctx.save();ctx.shadowColor=rgba(pal.accent,.36);ctx.shadowBlur=22;
  text(fmtNum(s.totalFresh),x+11,227,177,61,ink);ctx.restore();
  text(count(s.totalCalls)+' 轮',x+201,192,w-362,22,pal.sky);
  text('活跃 '+(s.activeDays||0)+' 天',x+201,223,w-356,20,pal.fg);
  phoneCalendar(ctx,weeks,months,scale,pal,x,249,w,land?261:245);
  const rx=land?512:x,rw=land?418:w,ry=land?32:508;
  const thoughts=Number(s.thinkingChars||0);
  const stats=[
    ['输入',fmtNum(s.totalInput)],['输出',fmtNum(s.totalOutput)],
    ['总吞吐',fmtNum(s.totalProcessed)],['缓存命中',(s.cacheHitRate??0)+'%'],
    ['深思字数',thoughts>=1e4?Math.round(thoughts/1e4)+'万':count(thoughts)],
    ['代码写入',count(tools.writes)],['工具调用',count(tools.total)],
    ['联网侦察',count(Number(tools.webSearches||0)+Number(tools.browserOps||0))]
  ];
  const sh=land?155:137;
  drawCardBox(ctx,rx,ry,rw,sh,16,pal,pal.sky);
  ctx.fillStyle=pal.hairline;ctx.fillRect(rx+18,ry+sh*.5,rw-36,1);
  stats.forEach(([label,val],i)=>{
    const cx=rx+(i%4+.5)*rw*.25,top=ry+(i>>2)*sh*.5;
    text(label,cx,top+sh*.197,rw/4-5,18,pal.fgSub,'center');
    text(val,cx,top+sh*.404,rw/4-6,land?22:23,pal.fg,'center');
  });
  const y=ry+sh+14,h=land?180:167;
  const m=tokensToMeters(s.totalFresh||0);
  const a=data.posterLeader,peak=usePeakComparison(m);
  const ref=WORLD_TREE_MILESTONES.filter(f=>f.meters<=m&&f.id!=='multiverse').pop()||WORLD_TREE_MILESTONES[0];
  const cmp=m?(peak?'珠峰':ref.label)+'的 '+Number((m/(peak?EVEREST:ref.meters)).toPrecision(3))+' 倍':'等待第一次生长';
  const mid=rx+rw*.5;
  drawCardBox(ctx,rx,y,rw,h,16,pal,pal.purple);
  const half=rw*.5;
  drawMiniWorldTreeDiorama(ctx,rx+9,y+8,half-10,h-63,m,pal);
  text('世界树 '+formatAltitude(m),rx+half*.5,y+h-30,half-10,21,pal.accent,'center');
  text(cmp,rx+half*.5,y+h-10,half-10,17,pal.fgSub,'center');
  if(a){
    const size=h*.54,cx=mid+half*.5;
    glow(ctx,cx,y+size*.63,size*.74,a.color,.26);
    ctx.drawImage(a.img,cx-size/2,y+2,size,size);
    text(a.name+' · '+a.species,cx,y+h-53,half-10,21,pal.fg,'center');
    text('读写占比 '+a.pct+'%',cx,y+h-30,half-10,20,pal.accent,'center');
    text(a.multiple===null?'体型暂无记录':'初始体型 ×'+a.multiple.toFixed(1),cx,y+h-10,half-14,17,pal.fgSub,'center');
  }else text('暂无语言记录',mid+half*.5,y+h*.54,half-16,19,pal.fgMuted,'center');
  const by=land?451:896,bx=rx+30;
  const best=getShowcaseMedals(won,pinned,3,POSTER_EXCLUDE_BADGES);
  best.forEach((b,i)=>drawCanvasMedal(ctx,b,bx+61*i,by,27,pal));
  if(!best.length)drawBrandPrism(ctx,rx,by-17,34,pal);
  text('勋章 '+won.length+'/'+badges.length+'  ·  ★ '+stars,rx+rw,by-8,rw-195,21,pal.gold,'right');
  text((data.models?.length||0)+' 款模型  ·  '+count(planets.length)+' 颗星球',rx+rw,by+21,rw-195,18,pal.fgSub,'right');
}

export function renderEditorialPoster(data, weeks, monthLabels, scale, layout = 'portrait', theme = 'dark', pinnedBadges = [], opts = {}) {
  data = {...data,posterStars:worlds(data)};
  const pal = getPalette(theme);
  const maskPrivate = Boolean(opts?.maskPrivate);
  const annualMode = Boolean(opts?.annualMode);
  const canvas = document.createElement('canvas');
  const isLand = layout === 'landscape';
  const phone=opts.edition!=='detail', density=phone?4:POSTER_SCALE;
  const metrics = phone?(isLand?{W:960,H:540}:{W:540,H:960}):computePosterMetrics(data, weeks, isLand ? 'landscape' : 'portrait');
  canvas.width = metrics.W * density;
  canvas.height = metrics.H * density;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('无法创建高清画布');
  ctx.scale(density,density);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  if(phone){
    collectorPhone(ctx,data,pal,isLand,annualMode,metrics,weeks,monthLabels,scale,pinnedBadges,opts);
  }else if (isLand) {
    renderLandscapePoster(ctx, data, weeks, monthLabels, scale, pal, pinnedBadges, maskPrivate, annualMode, metrics, opts);
  } else {
    renderPortraitPoster(ctx, data, weeks, monthLabels, scale, pal, pinnedBadges, maskPrivate, annualMode, metrics, opts);
  }
  return canvas;
}
