// Editorial Collector Poster Studio Renderer
// 1080x1920 Portrait Chronicle (9:16) & 1920x1080 Widescreen Spread (16:9)
// Print Editions: 'dark' (Obsidian Aurora), 'light' (Ivory Archival Print), 'gold' (Sovereign Black-Gold)
import { interpolatePalette } from '../utils/color_scale.js';
import { getShowcaseMedals, resolveHallRank } from '../utils/format.js';
import { getModelBrandSpec, GEMINI_SPARK_D, CLAUDE_BURST_D } from './icons.js';
import {
  collectBattleSpheres,
  buildSpherePileLayout,
  drawSpherePileStage,
  drawMiniOrbBullet,
  resolveSphereColor,
} from './sphere_pile.js';

const FONT = '"Microsoft YaHei", "PingFang SC", system-ui, sans-serif';
const MONO = '"Cascadia Mono", Consolas, "Microsoft YaHei", monospace';
const POSTER_EXCLUDE_BADGES = ['tp_cache_saved', 'fun_finops'];
const POSTER_SCALE = 2;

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
  let hi = raw.length;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    if (ctx.measureText(raw.slice(0, mid) + '…').width <= maxW) lo = mid;
    else hi = mid - 1;
  }
  ctx.fillText(raw.slice(0, Math.max(1, lo)) + '…', x, y);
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
      card: 'rgba(18, 14, 9, 0.91)',
      cardSub: 'rgba(11, 9, 6, 0.95)',
      cardBorder: 'rgba(245, 158, 11, 0.32)',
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
      card: 'rgba(255, 253, 249, 0.96)',
      cardSub: '#f3eee2',
      cardBorder: '#dbd2bf',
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
    card: 'rgba(13, 20, 35, 0.90)',
    cardSub: 'rgba(9, 14, 25, 0.94)',
    cardBorder: 'rgba(71, 85, 105, 0.52)',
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

function drawAtmosphericCanvas(ctx, W, H, pal, focalX, focalY) {
  const bg = ctx.createLinearGradient(0, 0, W * 0.45, H);
  bg.addColorStop(0, pal.bg0);
  bg.addColorStop(1, pal.bg1);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  [
    [W * 0.84, H * 0.14, Math.max(W, H) * 0.44, pal.glowA],
    [W * 0.14, H * 0.48, Math.max(W, H) * 0.38, pal.glowB],
    [W * 0.78, H * 0.84, Math.max(W, H) * 0.40, pal.glowC],
  ].forEach(([cx, cy, r, col]) => {
    const g = ctx.createRadialGradient(cx, cy, 16, cx, cy, r);
    g.addColorStop(0, col);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
  });

  ctx.save();
  ctx.strokeStyle = pal.ringLine;
  ctx.lineWidth = 1;
  [180, 310, 460].forEach((rr, idx) => {
    ctx.beginPath();
    ctx.setLineDash(idx === 1 ? [4, 8] : []);
    ctx.arc(focalX, focalY, rr, 0, Math.PI * 2);
    ctx.stroke();
  });
  ctx.restore();

  ctx.fillStyle = pal.dotGrid;
  const step = 36;
  for (let x = step; x < W; x += step) {
    for (let y = step; y < H; y += step) {
      ctx.fillRect(x, y, 1.4, 1.4);
    }
  }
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
  const innerR = outerR * 0.46;
  const maxBar = Math.max(1, ...hourlyCalls);
  const peakHr = hourlyCalls.indexOf(Math.max(...hourlyCalls));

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
    const ratio = (hourlyCalls[h] || 0) / maxBar;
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

  ctx.fillStyle = pal.fgMuted;
  ctx.font = `bold 13.5px ${FONT}`;
  ctx.fillText('峰值时刻', cx, cy - 14);
  ctx.fillStyle = pal.fg;
  ctx.font = `bold 26px ${FONT}`;
  ctx.fillText(`${String(peakHr).padStart(2, '0')}:00`, cx, cy + 13);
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
  if (!axes.length) return;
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

    const lr = r + (i === 0 || i === 3 ? 28 : 46);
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
  const gap = cols > 30 ? 3.5 : cols > 18 ? 4.5 : 6;
  const labelW = 24;
  const sqByW = Math.floor((maxW - labelW - (cols - 1) * gap) / cols);
  const sqByH = Math.floor((maxH - 54 - 6 * gap) / 7);
  const sq = Math.max(8, Math.min(34, sqByW, sqByH));

  const gridW = labelW + cols * sq + (cols - 1) * gap;
  const startX = x + Math.round((maxW - gridW) / 2);
  const gridLeft = startX + labelW;
  const gridTop = y + 22;

  ctx.fillStyle = pal.fgMuted;
  ctx.font = `bold 14px ${FONT}`;
  weeks.forEach((_, wi) => {
    if (monthLabels[wi]) {
      ctx.fillText(monthLabels[wi], gridLeft + wi * (sq + gap), gridTop - 7);
    }
  });

  ['', '一', '', '三', '', '五', ''].forEach((lbl, ri) => {
    if (!lbl) return;
    ctx.fillStyle = pal.fgMuted;
    ctx.font = `bold 13.5px ${FONT}`;
    ctx.fillText(lbl, startX, gridTop + ri * (sq + gap) + sq * 0.68);
  });

  const rad = Math.max(2.5, Math.round(sq * 0.24));
  weeks.forEach((col, wi) => {
    col.forEach((cell, ri) => {
      if (cell.isFuture) return;
      const sx = gridLeft + wi * (sq + gap);
      const sy = gridTop + ri * (sq + gap);
      const val = cell.info ? Number(cell.info.fresh || 0) : 0;
      const isPeak = peakDate && cell.key === peakDate && val > 0;
      const ratio = val > 0 ? scale.ratioFor(val) : 0;
      const colSpec = val > 0 ? themeColorForRatio(ratio, pal) : null;

      if (!colSpec) {
        roundRect(ctx, sx, sy, sq, sq, rad);
        ctx.fillStyle = pal.ramp0;
        ctx.fill();
      } else if (isPeak || colSpec.t >= 0.88) {
        ctx.save();
        ctx.shadowColor = isPeak ? pal.gold : colSpec.bg;
        ctx.shadowBlur = isPeak ? 12 : 9;
        roundRect(ctx, sx, sy, sq, sq, rad);
        ctx.fillStyle = colSpec.bg;
        ctx.fill();
        ctx.restore();
        roundRect(ctx, sx, sy, sq, sq, rad);
        ctx.strokeStyle = isPeak ? pal.gold : pal.peakStroke;
        ctx.lineWidth = isPeak ? 2 : 1.3;
        ctx.stroke();
      } else {
        roundRect(ctx, sx, sy, sq, sq, rad);
        ctx.fillStyle = colSpec.bg;
        ctx.fill();
      }
    });
  });

  // Clean, readable 2-end spectrum legend (no ant-sized 10px numbers)
  const legendY = gridTop + 7 * (sq + gap) + 12;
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

  const heroVal = fmtNum(s.totalOutput);
  ctx.font = `bold 86px ${FONT}`;
  const hvW = ctx.measureText(heroVal).width;
  const heroGrad = ctx.createLinearGradient(ix, y + 24, ix + Math.min(iw, hvW + 40), y + 114);
  heroGrad.addColorStop(0, pal.heroGrad[0]);
  heroGrad.addColorStop(0.52, pal.heroGrad[1]);
  heroGrad.addColorStop(1, pal.heroGrad[2]);

  ctx.save();
  if (!pal.isLight) {
    ctx.shadowColor = rgba(pal.accent, 0.30);
    ctx.shadowBlur = 24;
  }
  ctx.fillStyle = heroGrad;
  ctx.fillText(heroVal, ix - 3, y + 102);
  ctx.restore();

  if (hvW + 160 < iw) {
    const ux = ix + hvW + 15;
    const uMaxW = iw - hvW - 17;
    ctx.fillStyle = pal.fgMuted;
    ctx.font = `bold 14.5px ${MONO}`;
    drawClampedText(ctx, `OUTPUT · 日均 ${fmtNum(Math.round((s.totalOutput || 0) / Math.max(1, s.activeDays || 1)))}`, ux, y + 51, uMaxW);
    ctx.fillStyle = pal.fg;
    ctx.font = `bold 16px ${FONT}`;
    drawClampedText(ctx, `总吞吐 ${fmtNum(s.totalProcessed)} · 净耗 ${fmtNum(s.totalFresh)}`, ux, y + 78, uMaxW);
    ctx.fillStyle = pal.sky;
    ctx.font = `bold 15.5px ${FONT}`;
    drawClampedText(ctx, `${(s.totalCalls || 0).toLocaleString()} 轮交互 · 缓存 ${s.cacheHitRate || 0}%`, ux, y + 102, uMaxW);
  }

  const outWan = Math.round(Number(lev.outChars || 0) / 10000);
  const books = Number(s.threeBodyBooks || 0);
  const dy = Number(s.devYears || 0);
  const impactPills = [[
    outWan >= 1
      ? `共著 ${outWan.toLocaleString()} 万字${books >= 0.5 ? ` · ${books} 部《三体》` : ''}`
      : `共著 ${Number(lev.outChars || 0).toLocaleString()} 字 · ${s.a4Pages || 0} 页`,
    pal.accent,
  ]];
  if (dy >= 0.2) impactPills.push([`独抵 ${dy} 年人工作业`, pal.gold]);
  if (savedUsd >= 1) impactPills.push([`缓存省 $${savedUsd.toLocaleString()}`, pal.sky]);
  else if (Number(s.paperHeightMeters || 0) >= 0.1) impactPills.push([`A4 叠高 ${s.paperHeightMeters}m`, pal.sky]);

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

// 2.5D / 3D Packed Sphere Mound Card (ALL Active + Archived + Deleted Conversations!)
function drawBattlegroundsCard(ctx, data, pal, x, y, w, h, maskPrivate = false, annualMode = false) {
  drawCardBox(ctx, x, y, w, h, 18, pal, pal.orange);
  const s = data.summary || {};
  const compact = w < 445;
  const { items: spheresList, counts } = collectBattleSpheres(data);
  const theme = pal.theme || (pal.isLight ? 'light' : 'dark');

  const titleTxt = maskPrivate
    ? (annualMode ? '年度算力球堆' : '全战局算力球堆')
    : (annualMode ? '年度代表战局' : '高耗代表战局');
  const hdrMetrics = `${fmtNum(s.totalFresh || 0)} · ${counts.total || spheresList.length} 球`;
  drawSectionHeader(ctx, x, y, w, '04', titleTxt, hdrMetrics, maskPrivate ? pal.accent : pal.fgMuted, pal);

  const innerX = x + 18;
  const innerW = w - 36;
  const contentTop = y + 52;
  const contentH = h - 64;

  if (!spheresList.length) {
    ctx.fillStyle = pal.fgMuted;
    ctx.font = `bold 16px ${FONT}`;
    ctx.fillText('暂无作战记录', innerX, contentTop + 32);
    return;
  }

  const isWideShort = w >= 480 && h < 275;
  const topShow = spheresList.slice(0, 4);
  const topDomains = (data.workDomains || data.projectDomains || [])
    .filter((d) => Number(d.pct || 0) > 0 && d.key !== 'general_dev')
    .slice(0, 4);

  const lifecycleTxt = isWideShort
    ? `全计 ${counts.total} 场 · 存${counts.active} / 归${counts.archived} / 删${counts.deleted}`
    : `全计 ${counts.total} 场 · 现存 ${counts.active} · 归档 ${counts.archived} · 已删 ${counts.deleted}`;

  if (isWideShort) {
    // Editorial Split: Left 57% 2.5D/3D Sphere Mound | Right 43% Top-4 Flagship Legend + Lifecycle Badge
    const stageW = Math.round(innerW * 0.56);
    const stageH = contentH;
    const layout = buildSpherePileLayout(spheresList, stageW, stageH, {
      padX: 7,
      padTop: 6,
      padBottom: 8,
      maxRadius: Math.min(36, stageH * 0.27),
    });
    drawSpherePileStage(ctx, layout, pal, innerX, contentTop, { showLabels: true });

    const legX = innerX + stageW + 14;
    const legW = innerW - stageW - 14;
    const footH = 26;
    const rowsH = stageH - footH - 4;
    const legendRows = maskPrivate && topDomains.length
      ? topDomains.map((d, idx) => ({
          rank: idx + 1,
          label: d.label,
          valTxt: `${fmtNum(d.fresh)} · ${d.pct}%`,
          color: d.color || resolveSphereColor({}, idx, theme),
          lifecycle: 'active',
        }))
      : topShow.map((c, idx) => ({
          rank: idx + 1,
          label: maskPrivate ? `核心战役 #${idx + 1}` : c.title,
          valTxt: `${fmtNum(c.fresh)} · ${c.pct}%`,
          color: resolveSphereColor(c, idx, theme),
          lifecycle: c.lifecycle,
        }));

    const rowStep = Math.min(36, Math.floor(rowsH / Math.max(1, legendRows.length)));
    legendRows.forEach((row, idx) => {
      const ry = contentTop + 4 + idx * rowStep;
      const midY = ry + rowStep * 0.44;
      if (idx === 0) {
        roundRect(ctx, legX - 6, ry - 2, legW + 10, Math.max(30, rowStep - 3), 9);
        ctx.fillStyle = rgba(row.color.startsWith('#') ? row.color : '#fb923c', pal.isLight ? 0.08 : 0.12);
        ctx.fill();
      }
      drawMiniOrbBullet(ctx, legX + 7, midY, 6.5, row.color, pal, row.lifecycle);

      ctx.font = `bold 13.5px ${FONT}`;
      const valW = ctx.measureText(row.valTxt).width + 8;
      ctx.fillStyle = idx === 0 ? row.color : pal.fgSub;
      ctx.textAlign = 'right';
      ctx.fillText(row.valTxt, legX + legW, midY + 4.5);
      ctx.textAlign = 'left';

      ctx.fillStyle = pal.fg;
      ctx.font = `bold 14.5px ${FONT}`;
      drawClampedText(ctx, `${row.label}`, legX + 19, midY + 4.5, Math.max(54, legW - valW - 22));
    });

    // Bottom lifecycle summary bar
    const fy = contentTop + stageH - 22;
    roundRect(ctx, legX - 4, fy, legW + 8, 22, 8);
    ctx.fillStyle = pal.cardSub;
    ctx.fill();
    ctx.strokeStyle = pal.hairline;
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = pal.fgMuted;
    ctx.font = `bold 12.5px ${FONT}`;
    drawClampedText(ctx, lifecycleTxt, legX + 6, fy + 15.5, legW - 4);
  } else {
    // Tall Box: Full-Width 2.5D/3D Sphere Mound on Top + Crisp Legend & Lifecycle Footer Below
    const footerH = compact ? 76 : 82;
    const stageH = Math.max(110, contentH - footerH - 8);
    const layout = buildSpherePileLayout(spheresList, innerW, stageH, {
      padX: 8,
      padTop: 7,
      padBottom: 9,
      maxRadius: Math.min(40, stageH * 0.27),
    });
    drawSpherePileStage(ctx, layout, pal, innerX, contentTop, { showLabels: true });

    const legTop = contentTop + stageH + 10;
    const legendRows = maskPrivate && topDomains.length
      ? topDomains.map((d, idx) => ({
          label: d.label,
          valTxt: `${fmtNum(d.fresh)} ${d.pct}%`,
          color: d.color || resolveSphereColor({}, idx, theme),
          lifecycle: 'active',
        }))
      : topShow.map((c, idx) => ({
          label: maskPrivate ? `核心战役 #${idx + 1}` : c.title,
          valTxt: `${fmtNum(c.fresh)}`,
          color: resolveSphereColor(c, idx, theme),
          lifecycle: c.lifecycle,
        }));

    // 2x2 grid when roomy, else compact 2-row list
    const cols = innerW >= 340 ? 2 : 1;
    const showCnt = cols === 2 ? Math.min(4, legendRows.length) : Math.min(2, legendRows.length);
    const colGap = 12;
    const colW = cols === 2 ? (innerW - colGap) / 2 : innerW;

    for (let idx = 0; idx < showCnt; idx++) {
      const row = legendRows[idx];
      const cIdx = cols === 2 ? idx % 2 : 0;
      const rIdx = cols === 2 ? Math.floor(idx / 2) : idx;
      const rx = innerX + cIdx * (colW + colGap);
      const ry = legTop + rIdx * 26;
      drawMiniOrbBullet(ctx, rx + 7, ry + 8, 6, row.color, pal, row.lifecycle);

      ctx.font = `bold 13.5px ${FONT}`;
      const valW = ctx.measureText(row.valTxt).width + 6;
      ctx.fillStyle = idx === 0 ? row.color : pal.fgSub;
      ctx.textAlign = 'right';
      ctx.fillText(row.valTxt, rx + colW, ry + 12.5);
      ctx.textAlign = 'left';

      ctx.fillStyle = pal.fg;
      ctx.font = `bold 14px ${FONT}`;
      drawClampedText(ctx, row.label, rx + 18, ry + 12.5, Math.max(46, colW - valW - 20));
    }

    // Lifecycle count pill at bottom
    const pillY = y + h - 28;
    ctx.fillStyle = pal.fgMuted;
    ctx.font = `bold 13px ${FONT}`;
    drawClampedText(ctx, `${lifecycleTxt} · 球径 = Token 规模`, innerX, pillY + 13, innerW);
  }
}

// Card: Model Fleet & Language DNA (With Model Token + Turns + Share% + Language Count)
function drawArsenalCard(ctx, data, pal, x, y, w, h, annualMode = false) {
  drawCardBox(ctx, x, y, w, h, 18, pal, pal.sky);
  const s = data.summary || {};
  const models = Array.isArray(data.models) ? data.models : [];
  const langs = Array.isArray(data.languages) ? data.languages : [];
  const compact = w < 450;
  const hasLangs = langs.length > 0;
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

  topM.forEach((m, idx) => {
    const ry = rowStartY + idx * rowStep;
    const brand = getModelBrandSpec(m.model);
    drawCanvasModelBadge(ctx, m.model, innerX, ry + 18, 32, pal);

    const txtX = innerX + 42;
    const barW = innerW - 42;
    const compactRow = barW < 390;
    const pctTxt = `${m.sharePct}%`;
    const statTxt = `${fmtNum(m.fresh || 0)} · ${fmtTurns(m.calls || 0, compactRow)}`;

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
    const mTitle = m.displayName || m.model;
    ctx.fillStyle = pal.fg;
    ctx.font = `bold 17px ${FONT}`;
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

    const barY = divY + 12;
    ctx.save();
    roundRect(ctx, innerX, barY, innerW, 10, 5);
    ctx.clip();
    let cx = innerX;
    langs.forEach((l) => {
      const sw = Math.max(5, (Number(l.pct || 0) / 100) * innerW);
      ctx.fillStyle = l.color || '#64748b';
      ctx.fillRect(cx, barY, sw + 0.5, 10);
      cx += sw;
    });
    ctx.restore();

    let lx = innerX;
    const langTag = `${s.distinctLangs || langs.length}语言`;
    ctx.font = `bold 13.5px ${FONT}`;
    const ltW = ctx.measureText(langTag).width + 10;
    ctx.font = `bold 15px ${FONT}`;
    langs.slice(0, 4).forEach((l) => {
      const txt = `${l.name} ${l.pct}%`;
      const tw = 13 + ctx.measureText(txt).width + 12;
      if (lx + tw > innerX + innerW - ltW) return;
      ctx.beginPath();
      ctx.arc(lx + 4.5, barY + 27, 4.5, 0, Math.PI * 2);
      ctx.fillStyle = l.color || '#64748b';
      ctx.fill();
      ctx.fillStyle = pal.fgSub;
      ctx.fillText(txt, lx + 13, barY + 32);
      lx += tw;
    });
    ctx.fillStyle = pal.fgMuted;
    ctx.font = `bold 13.5px ${FONT}`;
    ctx.textAlign = 'right';
    ctx.fillText(langTag, innerX + innerW, barY + 32);
    ctx.textAlign = 'left';
  }
}

// Reimagined Card 05: Human-AI Soul Chemistry Theater + 3 Fun Milestone Stamps
function resolveAiPersonaRoast(ai = {}) {
  const bold = Number(ai.boldPct || 0);
  const tbl = Number(ai.tablePct || 0);
  const code = Number(ai.codePct || 0);
  const apol = Number(ai.apologyPct || 0);
  if (apol >= 4.0) return { title: '丝滑滑跪致歉大师', tag: `道歉 ${apol}%` };
  if (apol <= 1.2 && bold >= 42) return { title: '死不认错的加粗狂魔', tag: `仅道歉 ${apol}%` };
  if (code >= 28) return { title: '一言不合就甩源码', tag: `贴码 ${code}%` };
  if (tbl >= 18) return { title: '万物皆可画表控', tag: `画表 ${tbl}%` };
  if (bold >= 45) return { title: '重度重点标粗星人', tag: `加粗 ${bold}%` };
  return { title: '沉稳硬核全栈搭档', tag: `道歉 ${apol}%` };
}

function drawDialogueAndHighlightsCard(ctx, data, pal, x, y, w, h, maskPrivate = false, annualMode = false) {
  drawCardBox(ctx, x, y, w, h, 18, pal, pal.purple);
  const s = data.summary || {};
  const pp = data.promptPhrases || {};
  const rules = [...(Array.isArray(pp.rules) ? pp.rules : [])]
    .filter((r) => (!maskPrivate || !r.isCustom))
    .sort((a, b) => Number(b.count || 0) - Number(a.count || 0))
    .slice(0, 3);
  const ai = data.aiPhrases || {};
  const peak = data.peakDay || {};
  const lev = data.leverage || {};
  const ch = data.contextHealth || {};
  const roast = resolveAiPersonaRoast(ai);

  drawSectionHeader(
    ctx, x, y, w, '05', annualMode ? '年度人机默契剧场' : '人机默契剧场',
    pp.totalPrompts ? `${pp.totalPrompts.toLocaleString()} 指令 · 缓存 ${s.cacheHitRate || 0}%` : '',
    pal.fgMuted, pal
  );

  const ix = x + 18;
  const iw = w - 36;
  const topY = y + 52;
  const compact = w < 440;
  const isPanoramic = w >= 760;

  if (isPanoramic) {
    // Wide Portrait Full-Width Showcase: Left 62% Dual Chat-Bubble Theater | Right 38% 3 Milestone Stamp Pedestals
    const bodyH = h - 66;
    const gap = 12;
    const theaterTotalW = Math.round(iw * 0.62);
    const stampsAreaX = ix + theaterTotalW + gap;
    const stampsAreaW = iw - theaterTotalW - gap;
    const leftW = Math.round((theaterTotalW - gap) * 0.49);
    const rightW = theaterTotalW - gap - leftW;
    const rightX = ix + leftW + gap;

    // Left Bubble: 我常说 Top 3
    roundRect(ctx, ix, topY, leftW, bodyH, 14);
    ctx.fillStyle = pal.cardSub;
    ctx.fill();
    ctx.strokeStyle = rgba(pal.accent, pal.isLight ? 0.34 : 0.36);
    ctx.lineWidth = 1.2;
    ctx.stroke();

    drawPill(ctx, ix + 12, topY + 11, '我常说 TOP 3', pal.accent, pal.accentSoft, rgba(pal.accent, 0.4), pal.accent, 24, 13, 8);
    const maxPhraseCnt = Math.max(1, Number(rules[0]?.count || 1));
    rules.slice(0, 3).forEach((r, idx) => {
      const ry = topY + 46 + idx * 42;
      const col = idx === 0 ? pal.accent : idx === 1 ? pal.sky : pal.purple;
      const cleanLbl = String(r.label || '').replace(/\*+$/, '').trim();
      const cntStr = `×${r.count}`;
      ctx.font = `bold 14.5px ${MONO}`;
      const cntW = ctx.measureText(cntStr).width + 8;
      ctx.fillStyle = col;
      ctx.textAlign = 'right';
      ctx.fillText(cntStr, ix + leftW - 12, ry + 12);
      ctx.textAlign = 'left';

      ctx.fillStyle = pal.fg;
      ctx.font = `bold 15.5px ${FONT}`;
      drawClampedText(ctx, `「${cleanLbl}」`, ix + 12, ry + 12, Math.max(60, leftW - cntW - 26));
      const ratio = Math.max(0.14, Number(r.count || 0) / maxPhraseCnt);
      drawGradBar(ctx, ix + 12, ry + 22, leftW - 24, 6.5, ratio, col, rgba(col.startsWith('#') ? col : '#38bdf8', 0.45), pal);
    });

    // Right Bubble: AI 人设 + 4-Color DNA
    roundRect(ctx, rightX, topY, rightW, bodyH, 14);
    ctx.fillStyle = pal.cardSub;
    ctx.fill();
    ctx.strokeStyle = rgba(pal.purple, pal.isLight ? 0.32 : 0.38);
    ctx.lineWidth = 1.2;
    ctx.stroke();

    drawPill(ctx, rightX + 12, topY + 11, 'AI 人设诊断', pal.purple, rgba(pal.purple, pal.isLight ? 0.10 : 0.16), rgba(pal.purple, 0.42), pal.purple, 24, 13, 8);
    ctx.fillStyle = pal.orange;
    ctx.font = `bold 13.5px ${FONT}`;
    ctx.textAlign = 'right';
    drawClampedText(ctx, roast.tag, rightX + rightW - 12, topY + 27, rightW - 126, 'right');
    ctx.textAlign = 'left';

    ctx.fillStyle = pal.fg;
    ctx.font = `bold 21px ${FONT}`;
    drawClampedText(ctx, `“${roast.title}”`, rightX + 12, topY + 68, rightW - 24);

    const dnaVals = [
      { k: '加粗', v: Number(ai.boldPct || 0), c: pal.accent },
      { k: '画表', v: Number(ai.tablePct || 0), c: pal.sky },
      { k: '代码', v: Number(ai.codePct || 0), c: pal.purple },
      { k: '道歉', v: Number(ai.apologyPct || 0), c: pal.orange },
    ];
    const dnaSum = Math.max(1, dnaVals.reduce((a, b) => a + b.v, 0));
    const barY = topY + 88;
    const barW = rightW - 24;
    ctx.save();
    roundRect(ctx, rightX + 12, barY, barW, 10, 5);
    ctx.fillStyle = pal.barTrack;
    ctx.fill();
    ctx.clip();
    let bx = rightX + 12;
    dnaVals.forEach((d) => {
      if (d.v <= 0) return;
      const sw = Math.max(5, (d.v / dnaSum) * barW);
      ctx.fillStyle = d.c;
      ctx.fillRect(bx, barY, sw + 0.5, 10);
      bx += sw;
    });
    ctx.restore();

    const colW = (rightW - 28) / 2;
    dnaVals.forEach((d, idx) => {
      const cx0 = rightX + 12 + (idx % 2) * (colW + 4);
      const cy0 = barY + 32 + Math.floor(idx / 2) * 28;
      ctx.beginPath();
      ctx.arc(cx0 + 4.5, cy0 - 4.5, 4.2, 0, Math.PI * 2);
      ctx.fillStyle = d.c;
      ctx.fill();
      ctx.fillStyle = pal.fgSub;
      ctx.font = `bold 14.5px ${FONT}`;
      drawClampedText(ctx, `${d.k} ${d.v}%`, cx0 + 14, cy0, colW - 16);
    });

    // Right Column: 3 Stacked Crisp Milestone Stamp Pedestals
    const books = Number(s.threeBodyBooks || 0);
    const paperM = Number(s.paperHeightMeters || 0);
    const physVal = books >= 0.5 ? `${books}部《三体》` : paperM >= 0.2 ? `${paperM}m 纸塔` : `${(s.subConvs || 0).toLocaleString()} 子代理`;
    const stamps = [
      { lbl: '巅峰爆肝日', val: peak.date ? fmtNum(peak.fresh || 0) : '积累中', sub: peak.date ? `${peak.date.slice(5)} · ${(peak.calls || 0).toLocaleString()}轮` : '持续攀升', col: pal.gold },
      { lbl: '产出物化', val: physVal, sub: `${s.domainCount || 0}领域 · ${s.distinctLangs || 0}语言`, col: pal.sky },
      { lbl: '硬核精准度', val: `${lev.editHitRate ?? 100}%`, sub: `峰窗 ${fmtNum(ch.maxCtx || 0)} · 缓存 ${s.cacheHitRate || 0}%`, col: pal.purple },
    ];
    const rowGap = 8;
    const rowH = (bodyH - rowGap * 2) / 3;
    stamps.forEach((st, idx) => {
      const sy = topY + idx * (rowH + rowGap);
      roundRect(ctx, stampsAreaX, sy, stampsAreaW, rowH, 11);
      ctx.fillStyle = pal.cardSub;
      ctx.fill();
      ctx.strokeStyle = rgba(st.col.startsWith('#') ? st.col : '#38bdf8', pal.isLight ? 0.30 : 0.36);
      ctx.lineWidth = 1.1;
      ctx.stroke();

      ctx.fillStyle = pal.fgMuted;
      ctx.font = `bold 13px ${FONT}`;
      ctx.fillText(st.lbl, stampsAreaX + 12, sy + 20);

      ctx.fillStyle = pal.fgSub;
      ctx.font = `bold 12.5px ${FONT}`;
      ctx.textAlign = 'right';
      drawClampedText(ctx, st.sub, stampsAreaX + stampsAreaW - 12, sy + 20, stampsAreaW - 104, 'right');
      ctx.textAlign = 'left';

      ctx.fillStyle = st.col;
      ctx.font = `bold 21px ${FONT}`;
      drawClampedText(ctx, st.val, stampsAreaX + 12, sy + rowH - 11, stampsAreaW - 24);
    });
    return;
  }

  // Band A: Mini "Me vs AI" Dual Dialogue Theater
  const theaterH = h >= 290 ? 158 : 104;
  const gap = 10;
  const leftW = Math.round((iw - gap) * (compact ? 0.50 : 0.49));
  const rightW = iw - gap - leftW;
  const rightX = ix + leftW + gap;

  // Left Bubble: User's Spoken Catchphrases ("我常说")
  roundRect(ctx, ix, topY, leftW, theaterH, 13);
  ctx.fillStyle = pal.cardSub;
  ctx.fill();
  ctx.strokeStyle = rgba(pal.accent, pal.isLight ? 0.34 : 0.36);
  ctx.lineWidth = 1.15;
  ctx.stroke();

  // Bubble Header
  drawPill(ctx, ix + 10, topY + 9, '我常说', pal.accent, pal.accentSoft, rgba(pal.accent, 0.4), pal.accent, 22, 12.5, 8);
  const maxPhraseCnt = Math.max(1, Number(rules[0]?.count || 1));
  const showRules = rules.slice(0, theaterH >= 135 ? 3 : 2);
  const ruleStep = theaterH >= 135 ? 38 : 31;
  showRules.forEach((r, idx) => {
    const ry = topY + 42 + idx * ruleStep;
    const col = idx === 0 ? pal.accent : idx === 1 ? pal.sky : pal.purple;
    const cleanLbl = String(r.label || '').replace(/\*+$/, '').trim();
    const cntStr = `×${r.count}`;
    ctx.font = `bold 13.5px ${MONO}`;
    const cntW = ctx.measureText(cntStr).width + 6;
    ctx.fillStyle = col;
    ctx.textAlign = 'right';
    ctx.fillText(cntStr, ix + leftW - 10, ry + 11);
    ctx.textAlign = 'left';

    ctx.fillStyle = pal.fg;
    ctx.font = `bold 14.5px ${FONT}`;
    drawClampedText(ctx, `「${cleanLbl}」`, ix + 10, ry + 11, Math.max(50, leftW - cntW - 22));

    const ratio = Math.max(0.14, Number(r.count || 0) / maxPhraseCnt);
    drawGradBar(ctx, ix + 10, ry + 19, leftW - 20, 5.5, ratio, col, rgba(col.startsWith('#') ? col : '#38bdf8', 0.45), pal);
  });

  // Right Bubble: AI Personality Diagnosis ("AI 性格画像")
  roundRect(ctx, rightX, topY, rightW, theaterH, 13);
  ctx.fillStyle = pal.cardSub;
  ctx.fill();
  ctx.strokeStyle = rgba(pal.purple, pal.isLight ? 0.32 : 0.38);
  ctx.lineWidth = 1.15;
  ctx.stroke();

  drawPill(ctx, rightX + 10, topY + 9, 'AI 人设', pal.purple, rgba(pal.purple, pal.isLight ? 0.10 : 0.16), rgba(pal.purple, 0.42), pal.purple, 22, 12.5, 8);
  ctx.fillStyle = pal.orange;
  ctx.font = `bold 12.5px ${FONT}`;
  ctx.textAlign = 'right';
  drawClampedText(ctx, roast.tag, rightX + rightW - 10, topY + 24, rightW - 96, 'right');
  ctx.textAlign = 'left';

  // Witty Persona Headline
  ctx.fillStyle = pal.fg;
  ctx.font = `bold ${compact ? 16 : 18}px ${FONT}`;
  drawClampedText(ctx, `“${roast.title}”`, rightX + 10, topY + (theaterH >= 135 ? 60 : 54), rightW - 20);

  // 4-Way AI Style DNA Proportion Bar
  const dnaVals = [
    { k: '加粗', v: Number(ai.boldPct || 0), c: pal.accent },
    { k: '画表', v: Number(ai.tablePct || 0), c: pal.sky },
    { k: '代码', v: Number(ai.codePct || 0), c: pal.purple },
    { k: '道歉', v: Number(ai.apologyPct || 0), c: pal.orange },
  ];
  const dnaSum = Math.max(1, dnaVals.reduce((a, b) => a + b.v, 0));
  const barY = topY + (theaterH >= 135 ? 76 : 66);
  const barW = rightW - 20;
  ctx.save();
  roundRect(ctx, rightX + 10, barY, barW, 8, 4);
  ctx.fillStyle = pal.barTrack;
  ctx.fill();
  ctx.clip();
  let bx = rightX + 10;
  dnaVals.forEach((d) => {
    if (d.v <= 0) return;
    const sw = Math.max(4, (d.v / dnaSum) * barW);
    ctx.fillStyle = d.c;
    ctx.fillRect(bx, barY, sw + 0.5, 8);
    bx += sw;
  });
  ctx.restore();

  // Compact DNA stat badges (2x2 on tall, single compact line on short)
  if (theaterH >= 135) {
    const colW = (rightW - 24) / 2;
    dnaVals.forEach((d, idx) => {
      const cx0 = rightX + 10 + (idx % 2) * (colW + 4);
      const cy0 = barY + 26 + Math.floor(idx / 2) * 24;
      ctx.beginPath();
      ctx.arc(cx0 + 4, cy0 - 4, 3.8, 0, Math.PI * 2);
      ctx.fillStyle = d.c;
      ctx.fill();
      ctx.fillStyle = pal.fgSub;
      ctx.font = `bold 13.5px ${FONT}`;
      drawClampedText(ctx, `${d.k} ${d.v}%`, cx0 + 12, cy0, colW - 14);
    });
  } else {
    ctx.fillStyle = pal.fgSub;
    ctx.font = `bold 13px ${FONT}`;
    drawClampedText(ctx, `粗 ${ai.boldPct || 0}% · 表 ${ai.tablePct || 0}% · 码 ${ai.codePct || 0}%`, rightX + 10, barY + 25, barW);
  }

  // Band B: 3 Side-by-Side Fun Milestone Stamp Pedestals
  const stampTop = topY + theaterH + 10;
  const stampH = Math.max(60, y + h - stampTop - 12);
  const books = Number(s.threeBodyBooks || 0);
  const paperM = Number(s.paperHeightMeters || 0);
  const physVal = books >= 0.5
    ? `${books}部《三体》`
    : paperM >= 0.2
      ? `${paperM}m 纸塔`
      : `${(s.subConvs || 0).toLocaleString()} 子代理`;
  const physSub = `${s.domainCount || 0}领域 · ${s.distinctLangs || 0}语言`;

  const stamps = [
    {
      lbl: '巅峰爆肝日',
      val: peak.date ? fmtNum(peak.fresh || 0) : '积累中',
      sub: peak.date ? `${peak.date.slice(5)} · ${(peak.calls || 0).toLocaleString()}轮` : '持续攀升',
      col: pal.gold,
    },
    {
      lbl: '产出物化',
      val: physVal,
      sub: physSub,
      col: pal.sky,
    },
    {
      lbl: '硬核精准度',
      val: `${lev.editHitRate ?? 100}%`,
      sub: `峰窗 ${fmtNum(ch.maxCtx || 0)}`,
      col: pal.purple,
    },
  ];

  const stGap = 9;
  const stW = (iw - stGap * 2) / 3;
  stamps.forEach((st, idx) => {
    const sx = ix + idx * (stW + stGap);
    roundRect(ctx, sx, stampTop, stW, stampH, 11);
    ctx.fillStyle = pal.cardSub;
    ctx.fill();
    ctx.strokeStyle = rgba(st.col.startsWith('#') ? st.col : '#38bdf8', pal.isLight ? 0.30 : 0.36);
    ctx.lineWidth = 1.1;
    ctx.stroke();

    ctx.fillStyle = pal.fgMuted;
    ctx.font = `bold 12.5px ${FONT}`;
    drawClampedText(ctx, st.lbl, sx + 10, stampTop + 19, stW - 18);

    ctx.fillStyle = st.col;
    ctx.font = `bold ${compact ? 17 : 19.5}px ${FONT}`;
    drawClampedText(ctx, st.val, sx + 10, stampTop + Math.min(44, stampH * 0.62), stW - 18);

    ctx.fillStyle = pal.fgSub;
    ctx.font = `bold 12.5px ${FONT}`;
    drawClampedText(ctx, st.sub, sx + 10, stampTop + stampH - 9, stW - 18);
  });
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

  const count = 3;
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
    drawWrappedText(ctx, b.desc, tx, mTop + topPad + 103, tw, 20, 2, 'left');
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

function drawMasthead(ctx, data, pal, L, W, y, isPortrait, maskPrivate, annualMode = false) {
  const s = data.summary || {};
  const chrono = data.chronotype || {};
  const badges = Array.isArray(data.achievements) ? data.achievements : [];
  const totalStars = badges.reduce((sum, b) => sum + Number(b.level || 0), 0);
  const rank = resolveHallRank(totalStars, Math.max(1, badges.length * 10));
  const personaTxt = (chrono.title || 'AI 极客开发者').replace(/^[^\u4e00-\u9fa5A-Za-z0-9]+/, '');
  const winDays = Number(data.windowDays || 0);
  const yr = String(data.lastDate || '').slice(0, 4) || String(new Date().getFullYear());
  const mainTitle = annualMode
    ? (winDays === 7 ? '近 7 天 AI 年度战报' : winDays === 30 ? '近 30 天 AI 年度战报' : `${yr} AI 协同年度报告`)
    : (winDays === 7 ? '近 7 天 AI 编程战绩' : winDays === 30 ? '近 30 天 AI 编程战绩' : 'AI 编程战绩档案');
  const winTag = winDays === 7 ? '近 7 天 · ' : winDays === 30 ? '近 30 天 · ' : '';
  const dateTag = `${winTag}${data.firstDate || ''} → ${data.lastDate || ''} · ${s.activeDays || 0} 天`;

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
    px += drawPill(ctx, px, py, `连击 ${s.currentStreak || 0}/${s.longestStreak || 0} 天`, pal.orange, pal.cardSub, pal.cardBorder, pal.orange, 32, 14.5) + 10;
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
      [`连击 ${s.currentStreak || 0}/${s.longestStreak || 0} 天`, pal.orange, pal.cardSub, pal.cardBorder, pal.orange],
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
// Layout 1: Portrait Chronicle (1080 x 1920)
// =========================================================================
function renderPortraitPoster(ctx, data, weeks, monthLabels, scale, pal, pinnedBadges = [], maskPrivate = true, annualMode = false) {
  const W = 1080;
  const H = 1920;
  const s = data.summary || {};
  const t = data.tools || {};
  const chrono = data.chronotype || {};
  const radar = Array.isArray(data.radarStats) ? data.radarStats : [];
  const radarAvg = radar.length
    ? Math.round(radar.reduce((acc, ax) => acc + Number(ax.score || 0), 0) / radar.length)
    : 0;

  drawAtmosphericCanvas(ctx, W, H, pal, 840, 320);
  drawEditorialTicketFrame(ctx, W, H, 28, 1726, pal);

  const L = 62;
  const RW = W - L * 2; // 956px

  drawMasthead(ctx, data, pal, L, W, 52, true, maskPrivate, annualMode);

  ctx.strokeStyle = pal.hairline;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(L, 192);
  ctx.lineTo(W - L, 192);
  ctx.stroke();

  // Band 2: Hero Output + 24H Sunburst Dial
  drawHeroStage(ctx, data, pal, L, 204, 622, 198, annualMode);
  drawRadialChronotype(ctx, chrono.hourlyCalls || new Array(24).fill(0), 872, 304, 92, pal, chrono.desc || '');

  // Band 3: 2x2 Big Personal Record Cards
  drawPersonalRecordTiles(ctx, data, pal, L, 418, RW, 224);

  if (weeks.length <= 18 && radar.length === 6) {
    const hmW = 516;
    const radX = L + hmW + 16;
    const radW = RW - hmW - 16; // 424px

    drawHeatmapCard(ctx, data, weeks, monthLabels, scale, pal, L, 656, hmW, 258, annualMode);

    drawCardBox(ctx, radX, 656, radW, 258, 18, pal, pal.purple);
    drawSectionHeader(ctx, radX, 656, radW, '◈', '六维能力雷达', `综合 ${radarAvg} 分`, pal.accent, pal);
    drawCanvasHexRadar(ctx, radar, radX + radW / 2, 656 + 158, 76, pal);

    const arsW = 446;
    const bgW = RW - arsW - 16; // 494px -> crisp wide-short 3D Sphere Mound + Legend!
    drawArsenalCard(ctx, data, pal, L, 928, arsW, 258, annualMode);
    drawBattlegroundsCard(ctx, data, pal, L + arsW + 16, 928, bgW, 258, maskPrivate, annualMode);

    drawDialogueAndHighlightsCard(ctx, data, pal, L, 1200, RW, 244, maskPrivate, annualMode);
  } else {
    drawHeatmapCard(ctx, data, weeks, monthLabels, scale, pal, L, 656, RW, 212, annualMode);

    const radW = 398;
    const bgW = RW - radW - 16;
    drawCardBox(ctx, L, 882, radW, 266, 18, pal, pal.purple);
    drawSectionHeader(ctx, L, 882, radW, '◈', '六维能力雷达', `综合 ${radarAvg} 分`, pal.accent, pal);
    drawCanvasHexRadar(ctx, radar, L + radW / 2, 882 + 160, 74, pal);

    drawBattlegroundsCard(ctx, data, pal, L + radW + 16, 882, bgW, 266, maskPrivate, annualMode);

    const arsW = 496;
    const diaW = RW - arsW - 16;
    drawArsenalCard(ctx, data, pal, L, 1162, arsW, 282, annualMode);
    drawDialogueAndHighlightsCard(ctx, data, pal, L + arsW + 16, 1162, diaW, 282, maskPrivate, annualMode);
  }

  // Honor Medal Vault (3 spacious horizontal pedestals)
  drawMedalVaultCard(ctx, data, pal, L, 1458, RW, 252, pinnedBadges, annualMode);

  // Ticket Stub Footer
  ctx.fillStyle = pal.fg;
  ctx.font = `bold 17px ${MONO}`;
  ctx.fillText('ANTIGRAVITY  ·  VERIFIED LOCAL ARCHIVE', L, 1762);

  ctx.fillStyle = pal.fgSub;
  ctx.font = `15.5px ${FONT}`;
  ctx.fillText(
    `100% 本地日志实测生成 · 零云端上传 · 交互 ${(s.totalCalls || 0).toLocaleString()} 轮 · 源码落盘 ${(t.writes || 0).toLocaleString()} 次 · 六维 ${radarAvg} 分`,
    L,
    1790
  );

  drawTicketBarcode(ctx, Number(s.totalOutput || 0) + Number(s.totalCalls || 0), W - L - 190, 1742, 190, 40, pal);
  ctx.fillStyle = pal.fgMuted;
  ctx.font = `bold 13px ${MONO}`;
  ctx.textAlign = 'right';
  ctx.fillText(`SIG-${String(s.totalCalls || 0).padStart(6, '0')} · ${data.lastDate || ''}`, W - L, 1800);
  ctx.textAlign = 'left';

  drawInstallBanner(ctx, data, L, 1818, RW, 46, pal);
}

// =========================================================================
// Layout 2: Widescreen Spread (1920 x 1080)
// =========================================================================
function renderLandscapePoster(ctx, data, weeks, monthLabels, scale, pal, pinnedBadges = [], maskPrivate = true, annualMode = false) {
  const W = 1920;
  const H = 1080;
  const s = data.summary || {};
  const t = data.tools || {};
  const chrono = data.chronotype || {};
  const radar = Array.isArray(data.radarStats) ? data.radarStats : [];
  const radarAvg = radar.length
    ? Math.round(radar.reduce((acc, ax) => acc + Number(ax.score || 0), 0) / radar.length)
    : 0;

  drawAtmosphericCanvas(ctx, W, H, pal, 340, 260);
  drawEditorialTicketFrame(ctx, W, H, 28, 0, pal);

  const L = 58;
  drawMasthead(ctx, data, pal, L, W, 52, false, maskPrivate, annualMode);

  // Left Narrative Spine (x = 58..690, LW = 632)
  const LW = 632;
  const spineX = L + LW + 20;
  ctx.strokeStyle = pal.hairline;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(spineX, 130);
  ctx.lineTo(spineX, 942);
  ctx.stroke();

  drawHeroStage(ctx, data, pal, L, 130, LW, 196, annualMode);
  drawPersonalRecordTiles(ctx, data, pal, L, 338, LW, 254);

  const dialY = 608;
  const dialH = 334;
  drawCardBox(ctx, L, dialY, LW, dialH, 18, pal, pal.purple);
  drawSectionHeader(ctx, L, dialY, LW, '◈', '作息节律 × 六维战力', `综合 ${radarAvg} 分`, pal.accent, pal);

  ctx.strokeStyle = pal.hairline;
  ctx.beginPath();
  ctx.moveTo(L + LW * 0.47, dialY + 62);
  ctx.lineTo(L + LW * 0.47, dialY + dialH - 22);
  ctx.stroke();

  drawRadialChronotype(ctx, chrono.hourlyCalls || new Array(24).fill(0), L + 146, dialY + 184, 84, pal, chrono.desc || '');
  drawCanvasHexRadar(ctx, radar, L + LW - 158, dialY + 190, 84, pal);

  // Right Stage (x = 730..1862, RW = 1132)
  const RX = spineX + 20;
  const RW = W - L - RX;

  if (weeks.length <= 18) {
    const cols = weeks.length;
    const gap = cols > 12 ? 5 : 6;
    const sqIdeal = cols <= 6 ? 32 : 25;
    const gridW = 24 + cols * sqIdeal + (cols - 1) * gap;
    const hmW = Math.max(410, Math.min(520, gridW + 52));
    const arsW = RW - hmW - 18;

    drawHeatmapCard(ctx, data, weeks, monthLabels, scale, pal, RX, 130, hmW, 332, annualMode);
    drawArsenalCard(ctx, data, pal, RX + hmW + 18, 130, arsW, 332, annualMode);

    const midY = 478;
    const midH = 240;
    const halfW = (RW - 18) / 2;
    drawBattlegroundsCard(ctx, data, pal, RX, midY, halfW, midH, maskPrivate, annualMode);
    drawDialogueAndHighlightsCard(ctx, data, pal, RX + halfW + 18, midY, halfW, midH, maskPrivate, annualMode);

    drawMedalVaultCard(ctx, data, pal, RX, 734, RW, 208, pinnedBadges, annualMode);
  } else {
    drawHeatmapCard(ctx, data, weeks, monthLabels, scale, pal, RX, 130, RW, 240, annualMode);

    const midY = 386;
    const midH = 332;
    const w3 = Math.floor((RW - 32) / 3);
    drawArsenalCard(ctx, data, pal, RX, midY, w3, midH, annualMode);
    drawBattlegroundsCard(ctx, data, pal, RX + w3 + 16, midY, w3, midH, maskPrivate, annualMode);
    drawDialogueAndHighlightsCard(ctx, data, pal, RX + (w3 + 16) * 2, midY, RW - (w3 + 16) * 2, midH, maskPrivate, annualMode);

    drawMedalVaultCard(ctx, data, pal, RX, 734, RW, 208, pinnedBadges, annualMode);
  }

  // Full-Width Collector Ticket Footer
  ctx.strokeStyle = pal.hairline;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(L, 954);
  ctx.lineTo(W - L, 954);
  ctx.stroke();

  ctx.fillStyle = pal.fg;
  ctx.font = `bold 16px ${MONO}`;
  ctx.fillText('ANTIGRAVITY  ·  VERIFIED LOCAL ARCHIVE', L, 986);
  ctx.fillStyle = pal.fgSub;
  ctx.font = `14.5px ${FONT}`;
  drawClampedText(
    ctx,
    `100% 本地日志实测 · 零云端上传 · 累计 ${(s.totalCalls || 0).toLocaleString()} 轮交互 · 源码落盘 ${(t.writes || 0).toLocaleString()} 次 · 六维 ${radarAvg} 分`,
    L,
    1014,
    660
  );

  drawInstallBanner(ctx, data, L + 680, 970, 860, 44, pal);

  drawTicketBarcode(ctx, Number(s.totalOutput || 0) + Number(s.totalCalls || 0), W - L - 220, 968, 220, 32, pal);
  ctx.fillStyle = pal.fgMuted;
  ctx.font = `bold 13px ${MONO}`;
  ctx.textAlign = 'right';
  ctx.fillText(`ARCHIVE-${String(s.totalCalls || 0).padStart(6, '0')} · ${data.lastDate || ''}`, W - L, 1018);
  ctx.textAlign = 'left';
}

export function renderEditorialPoster(data, weeks, monthLabels, scale, layout = 'portrait', theme = 'dark', pinnedBadges = [], opts = {}) {
  const pal = getPalette(theme);
  const maskPrivate = Boolean(opts?.maskPrivate);
  const annualMode = Boolean(opts?.annualMode);
  const canvas = document.createElement('canvas');
  const isLand = layout === 'landscape';
  canvas.width = (isLand ? 1920 : 1080) * POSTER_SCALE;
  canvas.height = (isLand ? 1080 : 1920) * POSTER_SCALE;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';
  ctx.scale(POSTER_SCALE, POSTER_SCALE);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  if (isLand) {
    renderLandscapePoster(ctx, data, weeks, monthLabels, scale, pal, pinnedBadges, maskPrivate, annualMode);
  } else {
    renderPortraitPoster(ctx, data, weeks, monthLabels, scale, pal, pinnedBadges, maskPrivate, annualMode);
  }
  return canvas.toDataURL('image/png');
}
