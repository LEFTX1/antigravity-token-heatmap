// Editorial Collector Poster Studio Renderer
// 1080x1920 Portrait Almanac (9:16) & 1920x1080 Widescreen Exhibition Spread (16:9)
// Dual Themes: 'dark' (Obsidian Aurora) & 'light' (Ivory Gallery Print)
import { interpolatePalette } from '../utils/color_scale.js';
import { getShowcaseMedals } from '../utils/format.js';
import { getModelBrandSpec, GEMINI_SPARK_D, CLAUDE_BURST_D } from './icons.js';

const FONT = '"Microsoft YaHei", "PingFang SC", system-ui, sans-serif';
const MONO = '"Cascadia Mono", Consolas, "Microsoft YaHei", monospace';

function fmtNum(n) {
  const v = Number(n || 0);
  if (v >= 1_000_000_000) return `${(v / 1_000_000_000).toFixed(2)}B`;
  if (v >= 1_000_000) return `${(v / 1_000_000).toFixed(2)}M`;
  if (v >= 1_000) return `${(v / 1_000).toFixed(1)}k`;
  return String(v);
}

function roundRect(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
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

function drawCardBox(ctx, x, y, w, h, r, pal, accentTop = null, borderOverride = null) {
  ctx.save();
  if (pal.isLight) {
    ctx.shadowColor = 'rgba(15, 23, 42, 0.06)';
    ctx.shadowBlur = 18;
    ctx.shadowOffsetY = 6;
  } else {
    ctx.shadowColor = 'rgba(0, 0, 0, 0.36)';
    ctx.shadowBlur = 22;
    ctx.shadowOffsetY = 8;
  }
  roundRect(ctx, x, y, w, h, r);
  ctx.fillStyle = pal.card;
  ctx.fill();
  ctx.restore();

  roundRect(ctx, x, y, w, h, r);
  ctx.strokeStyle = borderOverride || pal.cardBorder;
  ctx.lineWidth = 1.25;
  ctx.stroke();

  // Specular top bevel hairline
  ctx.save();
  roundRect(ctx, x, y, w, h, r);
  ctx.clip();
  if (accentTop) {
    const g = ctx.createLinearGradient(x, y, x + w, y);
    g.addColorStop(0, accentTop);
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x, y, w, 3.2);
  } else {
    ctx.fillStyle = pal.isLight ? 'rgba(255,255,255,0.85)' : 'rgba(255,255,255,0.06)';
    ctx.fillRect(x, y, w, 1.2);
  }
  ctx.restore();
}

function getPalette(theme) {
  if (theme === 'gold') {
    return {
      isLight: false,
      bg0: '#070609',
      bg1: '#141008',
      glowA: 'rgba(251, 191, 36, 0.18)',
      glowB: 'rgba(245, 158, 11, 0.13)',
      glowC: 'rgba(217, 119, 6, 0.12)',
      dotGrid: 'rgba(251, 191, 36, 0.085)',
      card: 'rgba(20, 17, 13, 0.90)',
      cardSub: 'rgba(13, 11, 8, 0.94)',
      cardBorder: 'rgba(245, 158, 11, 0.34)',
      fg: '#fefce8',
      fgSub: '#e7e5e4',
      fgMuted: '#a8a29e',
      accent: '#fbbf24',
      accentSoft: 'rgba(251, 191, 36, 0.15)',
      heroGrad: ['#ffffff', '#fde047', '#f59e0b'],
      gold: '#fde047',
      sky: '#fcd34d',
      purple: '#fb923c',
      orange: '#f97316',
      pink: '#f59e0b',
      mythicText: '#fde047',
      mythicBorder: 'rgba(251, 191, 36, 0.65)',
      ramp: ['#1c1917', '#451a03', '#92400e', '#d97706', '#f59e0b', '#fef08a'],
      peakStroke: '#fef9c3',
      radarTrack: 'rgba(251, 191, 36, 0.16)',
    };
  }
  if (theme === 'light') {
    return {
      isLight: true,
      bg0: '#faf8f3',
      bg1: '#eee9dd',
      glowA: 'rgba(16, 185, 129, 0.14)',
      glowB: 'rgba(56, 189, 248, 0.11)',
      glowC: 'rgba(245, 158, 11, 0.09)',
      dotGrid: 'rgba(15, 23, 42, 0.075)',
      card: 'rgba(255, 255, 255, 0.94)',
      cardSub: '#f4f1e8',
      cardBorder: '#dcd6c6',
      fg: '#0f172a',
      fgSub: '#334155',
      fgMuted: '#64748b',
      accent: '#059669',
      accentSoft: 'rgba(5, 150, 105, 0.12)',
      heroGrad: ['#064e3b', '#059669', '#0284c7'],
      gold: '#b45309',
      sky: '#0284c7',
      purple: '#7c3aed',
      orange: '#ea580c',
      pink: '#db2777',
      mythicText: '#9333ea',
      mythicBorder: 'rgba(147, 51, 234, 0.45)',
      ramp: ['#e5e0d3', '#bae6fd', '#6ee7b7', '#10b981', '#047857', '#022c22'],
      peakStroke: '#059669',
      radarTrack: 'rgba(15, 23, 42, 0.10)',
    };
  }
  return {
    isLight: false,
    bg0: '#060a12',
    bg1: '#0c1322',
    glowA: 'rgba(61, 224, 102, 0.17)',
    glowB: 'rgba(56, 189, 248, 0.14)',
    glowC: 'rgba(168, 85, 247, 0.12)',
    dotGrid: 'rgba(148, 163, 184, 0.09)',
    card: 'rgba(14, 21, 35, 0.88)',
    cardSub: 'rgba(10, 15, 26, 0.92)',
    cardBorder: 'rgba(51, 65, 85, 0.65)',
    fg: '#f8fafc',
    fgSub: '#cbd5e1',
    fgMuted: '#8193ab',
    accent: '#3de066',
    accentSoft: 'rgba(61, 224, 102, 0.14)',
    heroGrad: ['#ffffff', '#6ee7b7', '#38bdf8'],
    gold: '#fbbf24',
    sky: '#38bdf8',
    purple: '#c084fc',
    orange: '#fb923c',
    pink: '#f472b6',
    mythicText: '#e879f9',
    mythicBorder: 'rgba(168, 85, 247, 0.58)',
    ramp: ['#151e2e', '#123e4d', '#0d7368', '#15a866', '#3de066', '#c6f648'],
    peakStroke: '#ecfccb',
    radarTrack: 'rgba(148, 163, 184, 0.15)',
  };
}

function drawAtmosphericCanvas(ctx, W, H, pal) {
  const bg = ctx.createLinearGradient(0, 0, W * 0.45, H);
  bg.addColorStop(0, pal.bg0);
  bg.addColorStop(1, pal.bg1);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // Tri-point editorial aurora light clouds
  const clouds = [
    [W * 0.84, H * 0.14, Math.max(W, H) * 0.42, pal.glowA],
    [W * 0.14, H * 0.48, Math.max(W, H) * 0.36, pal.glowB],
    [W * 0.78, H * 0.84, Math.max(W, H) * 0.38, pal.glowC],
  ];
  clouds.forEach(([cx, cy, r, col]) => {
    const g = ctx.createRadialGradient(cx, cy, 16, cx, cy, r);
    g.addColorStop(0, col);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
  });

  // Fine architectural dot matrix texture (cleaner & more luxurious than wireframe grid)
  ctx.fillStyle = pal.dotGrid;
  const step = 36;
  for (let x = step; x < W; x += step) {
    for (let y = step; y < H; y += step) {
      ctx.fillRect(x, y, 1.4, 1.4);
    }
  }
}

function drawEditorialTicketFrame(ctx, W, H, margin, notchY, pal) {
  // Top prismatic hairline bar clipped to frame
  ctx.save();
  roundRect(ctx, margin, margin, W - margin * 2, H - margin * 2, 26);
  ctx.clip();
  const topBar = ctx.createLinearGradient(margin, margin, W - margin, margin);
  topBar.addColorStop(0, '#38bdf8');
  topBar.addColorStop(0.45, '#3de066');
  topBar.addColorStop(0.78, '#a855f7');
  topBar.addColorStop(1, '#f472b6');
  ctx.fillStyle = topBar;
  ctx.fillRect(margin, margin, W - margin * 2, 4.5);
  ctx.restore();

  roundRect(ctx, margin, margin, W - margin * 2, H - margin * 2, 26);
  ctx.strokeStyle = pal.cardBorder;
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // Registration corner micro-ticks
  ctx.strokeStyle = pal.accent;
  ctx.globalAlpha = 0.45;
  ctx.lineWidth = 1.5;
  const tk = 10;
  [
    [margin + 18, margin + 18, 1, 1],
    [W - margin - 18, margin + 18, -1, 1],
    [margin + 18, H - margin - 18, 1, -1],
    [W - margin - 18, H - margin - 18, -1, -1],
  ].forEach(([cx, cy, dx, dy]) => {
    ctx.beginPath();
    ctx.moveTo(cx, cy + dy * tk);
    ctx.lineTo(cx, cy);
    ctx.lineTo(cx + dx * tk, cy);
    ctx.stroke();
  });
  ctx.globalAlpha = 1;

  // Ticket stub dashed tear-line + side semicircular cutouts
  if (notchY > 0) {
    ctx.save();
    ctx.setLineDash([7, 7]);
    ctx.strokeStyle = pal.cardBorder;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(margin + 24, notchY);
    ctx.lineTo(W - margin - 24, notchY);
    ctx.stroke();
    ctx.restore();

    const nr = 14;
    [margin, W - margin].forEach((nx) => {
      ctx.beginPath();
      ctx.arc(nx, notchY, nr, 0, Math.PI * 2);
      ctx.fillStyle = pal.bg0;
      ctx.fill();
      ctx.strokeStyle = pal.cardBorder;
      ctx.lineWidth = 1.5;
      ctx.stroke();
    });
  }
}

function drawBrandPrism(ctx, x, y, sz) {
  const g = ctx.createLinearGradient(x, y, x + sz, y + sz);
  g.addColorStop(0, '#38bdf8');
  g.addColorStop(0.55, '#3de066');
  g.addColorStop(1, '#e2f946');
  roundRect(ctx, x, y, sz, sz, sz * 0.28);
  ctx.fillStyle = 'rgba(61, 224, 102, 0.14)';
  ctx.fill();
  ctx.strokeStyle = g;
  ctx.lineWidth = 1.8;
  ctx.stroke();

  const pad = sz * 0.22;
  const gap = sz * 0.1;
  const cell = (sz - pad * 2 - gap) / 2;
  const cols = ['#0e8f6b', '#3de066', '#38bdf8', '#e2f946'];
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

// 24-Hour Polar Telemetry Sunburst Clock
function drawRadialChronotype(ctx, hourlyCalls, cx, cy, outerR, pal) {
  const innerR = outerR * 0.46;
  const maxBar = Math.max(1, ...hourlyCalls);
  const peakHr = hourlyCalls.indexOf(Math.max(...hourlyCalls));

  // Soft radial backing aura
  const aura = ctx.createRadialGradient(cx, cy, innerR * 0.4, cx, cy, outerR * 1.12);
  aura.addColorStop(0, pal.isLight ? 'rgba(5,150,105,0.09)' : 'rgba(61,224,102,0.12)');
  aura.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = aura;
  ctx.beginPath();
  ctx.arc(cx, cy, outerR * 1.12, 0, Math.PI * 2);
  ctx.fill();

  // Concentric reference rings
  [0.46, 0.74, 1.0].forEach((f, idx) => {
    ctx.beginPath();
    ctx.arc(cx, cy, outerR * f, 0, Math.PI * 2);
    ctx.strokeStyle = pal.radarTrack;
    ctx.lineWidth = idx === 2 ? 1.2 : 1;
    if (idx === 1) ctx.setLineDash([3, 4]);
    ctx.stroke();
    ctx.setLineDash([]);
  });

  // 24 radial energy spokes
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
    ctx.strokeStyle = ratio > 0 ? interpolatePalette(0.14 + 0.86 * ratio, pal.isLight).bg : pal.ramp[0];
    ctx.lineWidth = Math.max(4.8, outerR * 0.056);
    ctx.lineCap = 'round';
    ctx.stroke();
    ctx.restore();

    if (h === peakHr) {
      ctx.beginPath();
      ctx.arc(x2, y2, 4.6, 0, Math.PI * 2);
      ctx.fillStyle = pal.gold;
      ctx.fill();
      ctx.strokeStyle = pal.isLight ? '#ffffff' : '#060a12';
      ctx.lineWidth = 1.6;
      ctx.stroke();
    }
  }

  // Cardinal dial labels
  ctx.fillStyle = pal.fgMuted;
  ctx.font = `bold 12px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  [
    [0, '00'],
    [6, '06'],
    [12, '12'],
    [18, '18'],
  ].forEach(([hr, lbl]) => {
    const a = (hr / 24) * Math.PI * 2 - Math.PI / 2;
    const lr = outerR + 16;
    ctx.fillText(lbl, cx + Math.cos(a) * lr, cy + Math.sin(a) * lr);
  });

  // Center telemetry readout
  ctx.fillStyle = pal.fgMuted;
  ctx.font = `bold 11.5px ${FONT}`;
  ctx.fillText('峰值时刻', cx, cy - 13);
  ctx.fillStyle = pal.fg;
  ctx.font = `bold 23px ${FONT}`;
  ctx.fillText(`${String(peakHr).padStart(2, '0')}:00`, cx, cy + 12);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
}

// 6-Axis Geek Capability Radar drawn directly onto Canvas2D
function drawCanvasHexRadar(ctx, radarStats, cx, cy, r, pal) {
  const axes = Array.isArray(radarStats) && radarStats.length === 6 ? radarStats : [];
  if (!axes.length) return;
  const shortMap = {
    code: ['代码', '#10b981'],
    think: ['推演', '#c084fc'],
    cmd: ['终端', '#818cf8'],
    scout: ['侦察', '#2dd4bf'],
    swarm: ['集群', '#38bdf8'],
    endurance: ['耐力', '#fb923c'],
  };

  // Concentric hex webs
  [0.34, 0.67, 1.0].forEach((f, idx) => {
    const pts = [];
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3 - Math.PI / 2;
      pts.push([cx + Math.cos(a) * r * f, cy + Math.sin(a) * r * f]);
    }
    drawPolygon(ctx, pts);
    ctx.strokeStyle = pal.radarTrack;
    ctx.lineWidth = idx === 2 ? 1.3 : 1;
    ctx.stroke();
  });

  // Radial spokes
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3 - Math.PI / 2;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
    ctx.strokeStyle = pal.radarTrack;
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  // Data polygon
  const dataPts = axes.map((ax, i) => {
    const a = (i * Math.PI) / 3 - Math.PI / 2;
    const sc = Math.max(0.14, Math.min(1, Number(ax.score || 0) / 100));
    return [cx + Math.cos(a) * r * sc, cy + Math.sin(a) * r * sc];
  });

  const fillGrad = ctx.createRadialGradient(cx, cy, 4, cx, cy, r);
  fillGrad.addColorStop(0, pal.isLight ? 'rgba(2, 132, 199, 0.20)' : 'rgba(56, 189, 248, 0.28)');
  fillGrad.addColorStop(1, pal.isLight ? 'rgba(5, 150, 105, 0.34)' : 'rgba(61, 224, 102, 0.36)');

  ctx.save();
  ctx.shadowColor = pal.accent;
  ctx.shadowBlur = pal.isLight ? 8 : 16;
  drawPolygon(ctx, dataPts);
  ctx.fillStyle = fillGrad;
  ctx.fill();
  ctx.strokeStyle = pal.accent;
  ctx.lineWidth = 2.4;
  ctx.stroke();
  ctx.restore();

  // Vertices + crisp labeled axis pills
  axes.forEach((ax, i) => {
    const a = (i * Math.PI) / 3 - Math.PI / 2;
    const [vx, vy] = dataPts[i];
    const [shortLbl, col] = shortMap[ax.key] || [ax.label?.slice(0, 2) || '', pal.accent];

    // Vertex dot
    ctx.beginPath();
    ctx.arc(vx, vy, 6.5, 0, Math.PI * 2);
    ctx.fillStyle = col;
    ctx.globalAlpha = 0.26;
    ctx.fill();
    ctx.globalAlpha = 1;

    ctx.beginPath();
    ctx.arc(vx, vy, 3.8, 0, Math.PI * 2);
    ctx.fillStyle = col;
    ctx.fill();
    ctx.strokeStyle = pal.isLight ? '#ffffff' : '#060a12';
    ctx.lineWidth = 1.6;
    ctx.stroke();

    // Axis pill
    const lr = r + (i === 0 || i === 3 ? 28 : 42);
    const lx = cx + Math.cos(a) * lr;
    const ly = cy + Math.sin(a) * lr;
    const pillTxt = `${shortLbl} ${ax.score}`;
    ctx.font = `bold 12px ${FONT}`;
    const pw = ctx.measureText(pillTxt).width + 18;
    const ph = 24;

    roundRect(ctx, lx - pw / 2, ly - ph / 2, pw, ph, 12);
    ctx.fillStyle = pal.cardSub;
    ctx.fill();
    ctx.strokeStyle = col;
    ctx.globalAlpha = 0.55;
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.globalAlpha = 1;

    ctx.fillStyle = pal.fg;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(pillTxt, lx, ly + 0.5);
  });
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
}

// Physical Metallic Vector Medal drawn directly onto Canvas2D (with bespoke icons for all active badges)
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
  // Radiant halo for Lv.5+ high-tier collector medals
  if (lv >= 5) {
    const auraCol = lv >= 10 ? '#f472b6' : lv === 9 ? '#38bdf8' : lv === 8 ? '#a855f7' : lv === 7 ? '#10b981' : lv === 6 ? '#22d3ee' : '#f59e0b';
    const aura = ctx.createRadialGradient(cx, cy, r * 0.25, cx, cy, r * 1.5);
    aura.addColorStop(0, auraCol);
    aura.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.globalAlpha = pal?.isLight ? 0.22 : 0.34;
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(cx, cy, r * 1.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  }

  // Celestial spikes for Lv.7+ and side laurel wings for Lv.5+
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

  // Top swallowtail suspension ribbon + clasp bar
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

  // Outer silhouette by badge.shape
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

  // Inner enamel well + guilloche dial ring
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

  // Bespoke crisp dual-tone vector emblem per active badge ID
  ctx.strokeStyle = ink;
  ctx.fillStyle = ink;
  ctx.lineWidth = Math.max(2.3, r * 0.072);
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

  // 5+5 rank pips underneath medal
  const maxLv = Math.max(1, Number(badge?.maxLevel || 10));
  const pGap = maxLv > 5 ? r * 0.19 : r * 0.28;
  const midGap = maxLv > 5 ? r * 0.14 : 0;
  const half = Math.ceil(maxLv / 2);
  const totalW = (maxLv - 1) * pGap + midGap;
  const px0 = cx - totalW / 2;
  const pipR = maxLv > 5 ? 2 : 2.5;
  for (let i = 0; i < maxLv; i++) {
    const px = px0 + i * pGap + (i >= half ? midGap : 0);
    ctx.beginPath();
    ctx.arc(px, cy + r * 1.18, pipR, 0, Math.PI * 2);
    ctx.fillStyle = i < lv ? rimGrad : 'rgba(148,163,184,0.22)';
    ctx.fill();
  }
  ctx.restore();
}

function drawHeatmapConstellation(ctx, weeks, monthLabels, scale, pal, x, y, maxW, maxH, alignCenter = true) {
  const cols = weeks.length;
  const gap = cols > 30 ? 4 : cols > 18 ? 5 : 7;
  const labelW = 24;
  const sqByW = Math.floor((maxW - labelW - (cols - 1) * gap) / cols);
  const sqByH = Math.floor((maxH - 54 - 6 * gap) / 7);
  const sq = Math.max(9, Math.min(36, sqByW, sqByH));

  const gridW = labelW + cols * sq + (cols - 1) * gap;
  const startX = alignCenter ? x + Math.round((maxW - gridW) / 2) : x;
  const gridLeft = startX + labelW;
  const gridTop = y + 22;

  // Month labels
  ctx.fillStyle = pal.fgMuted;
  ctx.font = `bold 12px ${FONT}`;
  weeks.forEach((_, wi) => {
    if (monthLabels[wi]) {
      ctx.fillText(monthLabels[wi], gridLeft + wi * (sq + gap), gridTop - 7);
    }
  });

  // DOW labels
  ['', '一', '', '三', '', '五', ''].forEach((lbl, ri) => {
    if (!lbl) return;
    ctx.fillStyle = pal.fgMuted;
    ctx.font = `11.5px ${FONT}`;
    ctx.fillText(lbl, startX, gridTop + ri * (sq + gap) + sq * 0.65);
  });

  // Gem squares
  const rad = Math.max(3, Math.round(sq * 0.22));
  weeks.forEach((col, wi) => {
    col.forEach((cell, ri) => {
      if (cell.isFuture) return;
      const sx = gridLeft + wi * (sq + gap);
      const sy = gridTop + ri * (sq + gap);
      const val = cell.info ? Number(cell.info.fresh || 0) : 0;
      const colSpec = val > 0 ? scale.colorFor(val, pal.isLight) : null;

      if (!colSpec) {
        roundRect(ctx, sx, sy, sq, sq, rad);
        ctx.fillStyle = pal.ramp[0];
        ctx.fill();
      } else if (colSpec.t >= 0.88) {
        ctx.save();
        ctx.shadowColor = colSpec.bg;
        ctx.shadowBlur = 12;
        roundRect(ctx, sx, sy, sq, sq, rad);
        ctx.fillStyle = colSpec.bg;
        ctx.fill();
        ctx.restore();
        roundRect(ctx, sx, sy, sq, sq, rad);
        ctx.strokeStyle = pal.peakStroke;
        ctx.lineWidth = 1.4;
        ctx.stroke();
      } else {
        roundRect(ctx, sx, sy, sq, sq, rad);
        ctx.fillStyle = colSpec.bg;
        ctx.fill();
      }
    });
  });

  // Continuous spectrum legend
  const legendY = gridTop + 7 * (sq + gap) + 12;
  const barW = Math.min(280, Math.max(150, gridW - 70));
  const totalLegW = 42 + barW;
  const lx = startX + Math.round((gridW - totalLegW) / 2);

  roundRect(ctx, lx, legendY, 12, 12, 3);
  ctx.fillStyle = pal.ramp[0];
  ctx.fill();
  ctx.fillStyle = pal.fgMuted;
  ctx.font = `11px ${FONT}`;
  ctx.fillText('0', lx + 16, legendY + 10);

  const bx = lx + 40;
  const specGrad = ctx.createLinearGradient(bx, 0, bx + barW, 0);
  [0, 0.22, 0.44, 0.66, 0.85, 1.0].forEach((stopPos) => {
    specGrad.addColorStop(stopPos, interpolatePalette(stopPos, pal.isLight).bg);
  });
  roundRect(ctx, bx, legendY + 1, barW, 10, 5);
  ctx.fillStyle = specGrad;
  ctx.fill();

  const ticks = Array.isArray(scale.ticks) ? scale.ticks : [];
  ctx.font = `10px ${FONT}`;
  ticks.forEach((tk, idx) => {
    const tx = bx + (idx / Math.max(1, ticks.length - 1)) * barW;
    if (idx > 0 && idx < ticks.length - 1) {
      ctx.fillStyle = pal.isLight ? 'rgba(255,255,255,0.75)' : 'rgba(6,10,18,0.72)';
      ctx.fillRect(tx - 0.75, legendY + 1, 1.5, 10);
    }
    ctx.fillStyle = pal.fgMuted;
    ctx.textAlign = idx === 0 ? 'left' : idx === ticks.length - 1 ? 'right' : 'center';
    ctx.fillText(tk.label, tx, legendY + 23);
  });
  ctx.textAlign = 'left';
}

// Draw Top Models Fleet (Official Logos + Gradient Share Bars) + Language DNA Ribbon
function drawArsenalCard(ctx, data, pal, x, y, w, h) {
  drawCardBox(ctx, x, y, w, h, 18, pal, pal.sky);

  const models = Array.isArray(data.models) ? data.models : [];
  const langs = Array.isArray(data.languages) ? data.languages : [];
  const bottomReserve = langs.length ? 76 : 22;
  const availH = h - 56 - bottomReserve;
  const maxRows = Math.max(4, Math.min(7, Math.floor(availH / 36)));
  const topM = [...models].sort((a, b) => Number(b.fresh || 0) - Number(a.fresh || 0)).slice(0, maxRows);
  const maxFresh = Math.max(1, Number(topM[0]?.fresh || 1));

  ctx.fillStyle = pal.fg;
  ctx.font = `bold 18px ${FONT}`;
  ctx.fillText('主力模型舰队', x + 22, y + 34);

  ctx.fillStyle = pal.fgMuted;
  ctx.font = `bold 12px ${FONT}`;
  const mCntTxt = `${models.length} 款实战模型`;
  ctx.fillText(mCntTxt, x + w - 22 - ctx.measureText(mCntTxt).width, y + 33);

  const rowStartY = y + 58;
  const rowStep = topM.length > 1 ? Math.min(40, Math.floor(availH / topM.length)) : 36;
  topM.forEach((m, idx) => {
    const ry = rowStartY + idx * rowStep;
    const brand = getModelBrandSpec(m.model);
    drawCanvasModelBadge(ctx, m.model, x + 22, ry + 8, 26, pal);

    const nameX = x + 58;
    const nameW = 148;
    const barX = nameX + nameW + 10;
    const pctW = 50;
    const barMaxW = Math.max(66, w - (barX - x) - pctW - 24);

    ctx.fillStyle = pal.fgSub;
    ctx.font = `bold 12.5px ${FONT}`;
    drawClampedText(ctx, m.displayName || m.model, nameX, ry + 13, nameW, 'left');

    // Track
    roundRect(ctx, barX, ry + 3, barMaxW, 10, 5);
    ctx.fillStyle = pal.isLight ? 'rgba(15,23,42,0.07)' : 'rgba(255,255,255,0.07)';
    ctx.fill();

    // Perceptual power-scaled bar
    const ratio = Math.max(0.08, Math.pow(Number(m.fresh || 0) / maxFresh, 0.52));
    const fillW = Math.max(12, Math.round(barMaxW * ratio));
    const g = ctx.createLinearGradient(barX, 0, barX + fillW, 0);
    g.addColorStop(0, brand.grad[0]);
    g.addColorStop(1, brand.grad[1]);
    roundRect(ctx, barX, ry + 3, fillW, 10, 5);
    ctx.fillStyle = g;
    ctx.fill();

    ctx.fillStyle = brand.color;
    ctx.font = `bold 13px ${FONT}`;
    ctx.textAlign = 'right';
    ctx.fillText(`${m.sharePct}%`, x + w - 22, ry + 13);
    ctx.textAlign = 'left';
  });

  // Language DNA Rainbow Ribbon at bottom of Arsenal card
  if (langs.length) {
    const divY = y + h - 68;
    ctx.strokeStyle = pal.cardBorder;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x + 22, divY);
    ctx.lineTo(x + w - 22, divY);
    ctx.stroke();

    const barY = divY + 14;
    const barW = w - 44;
    ctx.save();
    roundRect(ctx, x + 22, barY, barW, 9, 4.5);
    ctx.clip();
    let cx = x + 22;
    langs.forEach((l) => {
      const sw = Math.max(4, (Number(l.pct || 0) / 100) * barW);
      ctx.fillStyle = l.color || '#64748b';
      ctx.fillRect(cx, barY, sw + 0.5, 9);
      cx += sw;
    });
    ctx.restore();

    // Top language dots below bar
    let lx = x + 22;
    const maxLx = x + w - 22;
    ctx.font = `bold 11.5px ${FONT}`;
    langs.slice(0, 5).forEach((l) => {
      const txt = `${l.name} ${l.pct}%`;
      const tw = 14 + ctx.measureText(txt).width + 14;
      if (lx + tw > maxLx + 10) return;
      ctx.beginPath();
      ctx.arc(lx + 4, barY + 25, 4, 0, Math.PI * 2);
      ctx.fillStyle = l.color || '#64748b';
      ctx.fill();
      ctx.fillStyle = pal.fgSub;
      ctx.fillText(txt, lx + 13, barY + 29);
      lx += tw;
    });
  }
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
  const hintTxt = '发此图给 Antigravity 即可安装同款';

  roundRect(ctx, x, y, w, h, 11);
  ctx.fillStyle = pal.cardSub;
  ctx.fill();
  ctx.strokeStyle = pal.cardBorder;
  ctx.lineWidth = 1.25;
  ctx.stroke();

  ctx.save();
  roundRect(ctx, x, y, w, h, 11);
  ctx.clip();
  ctx.fillStyle = pal.accent;
  ctx.fillRect(x, y, 4, h);
  ctx.restore();

  const cy = y + h / 2;
  ctx.font = `bold 12px ${FONT}`;
  const badgeW = ctx.measureText(badgeTxt).width + 20;
  const pillX = x + 14;
  const pillH = 24;
  roundRect(ctx, pillX, cy - pillH / 2, badgeW, pillH, 12);
  ctx.fillStyle = pal.accentSoft;
  ctx.fill();
  ctx.strokeStyle = pal.accent;
  ctx.lineWidth = 1;
  ctx.stroke();

  ctx.fillStyle = pal.accent;
  ctx.textBaseline = 'middle';
  ctx.fillText(badgeTxt, pillX + 10, cy + 0.5);

  ctx.font = `12px ${FONT}`;
  const hintW = ctx.measureText(hintTxt).width;
  const cmdX = pillX + badgeW + 12;

  let cmdFontPx = 14.5;
  ctx.font = `bold ${cmdFontPx}px ${MONO}`;
  let cmdW = ctx.measureText(cmdTxt).width;
  const maxWithHint = w - (cmdX - x) - hintW - 26;
  const showHint = cmdW <= maxWithHint;
  const maxCmdW = showHint ? maxWithHint : w - (cmdX - x) - 16;

  while (cmdW > maxCmdW && cmdFontPx > 10.5) {
    cmdFontPx -= 0.5;
    ctx.font = `bold ${cmdFontPx}px ${MONO}`;
    cmdW = ctx.measureText(cmdTxt).width;
  }

  ctx.fillStyle = pal.fg;
  ctx.fillText(cmdTxt, cmdX, cy + 0.5);

  if (showHint) {
    ctx.fillStyle = pal.fgMuted;
    ctx.font = `12px ${FONT}`;
    ctx.textAlign = 'right';
    ctx.fillText(hintTxt, x + w - 14, cy + 0.5);
    ctx.textAlign = 'left';
  }
  ctx.textBaseline = 'alphabetic';
}

// =========================================================================
// Layout 1: Portrait Gallery Almanac (1080 x 1920)
// =========================================================================
function renderPortraitPoster(ctx, data, weeks, monthLabels, scale, pal, pinnedBadges = []) {
  const W = 1080;
  const H = 1920;
  const s = data.summary || {};
  const t = data.tools || {};
  const lev = data.leverage || {};
  const api = data.apiEstimate || {};
  const peak = data.peakDay || {};
  const chrono = data.chronotype || {};
  const radar = Array.isArray(data.radarStats) ? data.radarStats : [];
  const radarAvg = radar.length
    ? Math.round(radar.reduce((acc, ax) => acc + Number(ax.score || 0), 0) / radar.length)
    : 0;
  const badges = Array.isArray(data.achievements) ? data.achievements : [];
  const totalStars = badges.reduce((sum, b) => sum + Number(b.level || 0), 0);

  drawAtmosphericCanvas(ctx, W, H, pal);
  drawEditorialTicketFrame(ctx, W, H, 36, 1712, pal);

  const L = 72;
  const RW = W - L * 2; // 936px

  // ── Band 1: Masthead ────────────────────────────────────────────────────
  drawBrandPrism(ctx, L, 72, 28);
  ctx.fillStyle = pal.accent;
  ctx.font = `bold 15px ${FONT}`;
  ctx.fillText('ANTIGRAVITY  //  AI ENGINEERING ALMANAC', L + 38, 92);

  const winDays = Number(data.windowDays || 0);
  const winTag = winDays === 7 ? '近 7 天 · ' : winDays === 30 ? '近 30 天 · ' : '';
  const dateTag = `${winTag}${data.firstDate} → ${data.lastDate} · ${s.activeDays || 0} 天活跃`;
  ctx.font = `bold 13.5px ${FONT}`;
  const dtW = ctx.measureText(dateTag).width + 26;
  roundRect(ctx, W - L - dtW, 69, dtW, 32, 16);
  ctx.fillStyle = pal.cardSub;
  ctx.fill();
  ctx.strokeStyle = pal.cardBorder;
  ctx.lineWidth = 1.2;
  ctx.stroke();
  ctx.fillStyle = pal.fgSub;
  ctx.fillText(dateTag, W - L - dtW + 13, 90);

  ctx.fillStyle = pal.fg;
  ctx.font = `bold 44px ${FONT}`;
  ctx.fillText('我的 AI 编程能量年鉴', L, 156);

  // Persona & Streak pills side-by-side
  const personaTxt = `${(chrono.title || 'AI 极客开发者').replace(/^[^\u4e00-\u9fa5A-Za-z0-9]+/, '')}`;
  ctx.font = `bold 15.5px ${FONT}`;
  const pW = ctx.measureText(personaTxt).width + 34;
  roundRect(ctx, L, 176, pW, 34, 17);
  ctx.fillStyle = pal.accentSoft;
  ctx.fill();
  ctx.strokeStyle = pal.accent;
  ctx.lineWidth = 1.2;
  ctx.stroke();
  ctx.fillStyle = pal.accent;
  ctx.beginPath();
  ctx.arc(L + 15, 193, 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillText(personaTxt, L + 26, 198.5);

  const streakTxt = `最长连击 ${s.longestStreak || 0} 天 · 当前 ${s.currentStreak || 0} 天`;
  const stW = ctx.measureText(streakTxt).width + 28;
  roundRect(ctx, L + pW + 12, 176, stW, 34, 17);
  ctx.fillStyle = pal.isLight ? 'rgba(234, 88, 12, 0.10)' : 'rgba(251, 146, 60, 0.14)';
  ctx.fill();
  ctx.strokeStyle = pal.orange;
  ctx.lineWidth = 1.1;
  ctx.stroke();
  ctx.fillStyle = pal.orange;
  ctx.fillText(streakTxt, L + pW + 26, 198.5);

  // ── Band 2: Hero Output + 24H Polar Sunburst Clock ──────────────────────
  drawRadialChronotype(ctx, chrono.hourlyCalls || new Array(24).fill(0), 838, 372, 118, pal);

  ctx.fillStyle = pal.accent;
  ctx.beginPath();
  ctx.arc(L + 5, 263, 4.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = pal.fgMuted;
  ctx.font = `bold 14.5px ${FONT}`;
  ctx.fillText('累计生成 OUTPUT TOKENS', L + 18, 268);

  const heroVal = fmtNum(s.totalOutput);
  const heroGrad = ctx.createLinearGradient(L, 282, L + 440, 400);
  heroGrad.addColorStop(0, pal.heroGrad[0]);
  heroGrad.addColorStop(0.55, pal.heroGrad[1]);
  heroGrad.addColorStop(1, pal.heroGrad[2]);
  ctx.fillStyle = heroGrad;
  ctx.font = `bold 112px ${FONT}`;
  ctx.fillText(heroVal, L - 4, 382);

  ctx.fillStyle = pal.fg;
  ctx.font = `bold 25px ${FONT}`;
  ctx.fillText(`缓存命中 ${s.cacheHitRate || 0}% · 省 ${fmtNum(s.totalCache)} 重算`, L, 434);

  ctx.fillStyle = pal.fgSub;
  ctx.font = `18.5px ${FONT}`;
  ctx.fillText(`落盘写入 ${(t.writes || 0).toLocaleString()} 次 · 编辑一次命中率 ${lev.editHitRate ?? 100}%`, L, 470);

  const topRule0 = (data.promptPhrases?.rules || [])[0];
  const autoMax = data.autonomy?.maxMin || 0;
  const subParts = [`主对话 ${s.mainConvs || 0} 场 · 子代理 ${s.subConvs || 0} 个`];
  if (autoMax > 0) subParts.push(`最长活跃续航 ${autoMax}m`);
  if (topRule0?.label) {
    subParts.push(`#1 指令词「${topRule0.label}」×${topRule0.count} · 均 ${topRule0.avgMin}m · ${topRule0.avgTools}工具`);
  }
  ctx.fillStyle = pal.fgMuted;
  ctx.font = `bold 14px ${FONT}`;
  ctx.fillText(subParts.join(' · '), L, 504);

  // ── Band 3: 4-Column Tactile Core KPI Strip ─────────────────────────────
  const corePills = [
    ['历史总吞吐量', fmtNum(s.totalProcessed), `日均净耗 ${fmtNum(s.avgDailyFresh)}`, pal.sky],
    ['人机字数杠杆', `1 : ${lev.charRatio || 0}`, `累计 ${fmtNum(lev.userPrompts || 0)} 次提问`, pal.accent],
    ['单次最长心流', `${lev.longestFlowHours || 0}h`, `累计心流 ${lev.totalFlowHours || 0}h`, pal.purple],
    ['API 等效省费', `$${fmtNum(Math.round(api.savedUsd || 0))}`, `按同级 API 省 ${Math.round(api.savedPct || 0)}%`, pal.gold],
  ];
  const cpGap = 14;
  const cpW = (RW - cpGap * 3) / 4;
  corePills.forEach(([lbl, val, sub, col], idx) => {
    const px = L + idx * (cpW + cpGap);
    const py = 532;
    drawCardBox(ctx, px, py, cpW, 96, 15, pal, col);

    ctx.fillStyle = pal.fgMuted;
    ctx.font = `bold 12.5px ${FONT}`;
    ctx.fillText(lbl, px + 16, py + 27);

    ctx.fillStyle = idx === 1 ? pal.accent : pal.fg;
    ctx.font = `bold 28px ${FONT}`;
    ctx.fillText(val, px + 16, py + 62);

    ctx.fillStyle = pal.fgMuted;
    ctx.font = `12px ${FONT}`;
    drawClampedText(ctx, sub, px + 16, py + 84, cpW - 30);
  });

  // ── Band 4: Bento Visual Core (Heatmap + Six-Axis Geek Radar!) ──────────
  const b4Y = 648;
  const b4H = 398;
  const sideBySide = weeks.length <= 18 && radar.length === 6;

  if (sideBySide) {
    const hmW = 524;
    const radX = L + hmW + 16;
    const radW = RW - hmW - 16; // 396px

    // Left: Heatmap Constellation
    drawCardBox(ctx, L, b4Y, hmW, b4H, 18, pal, pal.accent);
    ctx.fillStyle = pal.fg;
    ctx.font = `bold 18.5px ${FONT}`;
    ctx.fillText(`能量热力轨迹 (${weeks.length} 周)`, L + 22, b4Y + 35);

    if (peak.date) {
      const pkTxt = `巅峰 ${peak.date.slice(5)} · ${fmtNum(peak.fresh)}`;
      ctx.fillStyle = pal.accent;
      ctx.font = `bold 12.5px ${FONT}`;
      ctx.fillText(pkTxt, L + hmW - 22 - ctx.measureText(pkTxt).width, b4Y + 34);
    }
    drawHeatmapConstellation(ctx, weeks, monthLabels, scale, pal, L + 20, b4Y + 54, hmW - 40, b4H - 70, true);

    // Right: 6-Axis Geek Capability Radar
    drawCardBox(ctx, radX, b4Y, radW, b4H, 18, pal, pal.purple);
    ctx.fillStyle = pal.fg;
    ctx.font = `bold 18.5px ${FONT}`;
    ctx.fillText('六维能力雷达', radX + 22, b4Y + 35);

    const avgPill = `综合 ${radarAvg}`;
    ctx.font = `bold 13px ${FONT}`;
    const apW = ctx.measureText(avgPill).width + 20;
    roundRect(ctx, radX + radW - 22 - apW, b4Y + 17, apW, 25, 12.5);
    ctx.fillStyle = pal.accentSoft;
    ctx.fill();
    ctx.fillStyle = pal.accent;
    ctx.fillText(avgPill, radX + radW - 22 - apW + 10, b4Y + 34);

    drawCanvasHexRadar(ctx, radar, radX + radW / 2, b4Y + 226, 114, pal);
  } else {
    drawCardBox(ctx, L, b4Y, RW, b4H, 18, pal, pal.accent);
    ctx.fillStyle = pal.fg;
    ctx.font = `bold 19px ${FONT}`;
    ctx.fillText(`每日能量脉冲轨迹 (${weeks.length} 周全景)`, L + 24, b4Y + 36);
    if (peak.date) {
      const pkTxt = `巅峰单日 ${peak.date.slice(5)} · 净消耗 ${fmtNum(peak.fresh)}`;
      ctx.fillStyle = pal.accent;
      ctx.font = `bold 13.5px ${FONT}`;
      ctx.fillText(pkTxt, L + RW - 24 - ctx.measureText(pkTxt).width, b4Y + 35);
    }
    drawHeatmapConstellation(ctx, weeks, monthLabels, scale, pal, L + 24, b4Y + 56, RW - 48, b4H - 72, true);
  }

  // ── Band 5: AI Model Arsenal & Language DNA + Deep Engineering 2x2 ──────
  const b5Y = 1066;
  const b5H = 276;
  const arsW = 516;
  const engX = L + arsW + 16;
  const engW = RW - arsW - 16; // 404px

  drawArsenalCard(ctx, data, pal, L, b5Y, arsW, b5H);

  drawCardBox(ctx, engX, b5Y, engW, b5H, 18, pal, pal.orange);
  ctx.fillStyle = pal.fg;
  ctx.font = `bold 18px ${FONT}`;
  ctx.fillText('硬核研发战果', engX + 22, b5Y + 34);

  const scoutTotal = Number(t.webSearches || 0) + Number(t.browserOps || 0);
  const subTiles = [
    ['深度推演', `${Math.round((s.thinkingChars || 0) / 10000).toLocaleString()} 万字`, `${fmtNum(s.thinkingCalls || 0)} 次慢思考`, pal.purple],
    ['工具协同', `${(t.total || 0).toLocaleString()} 次`, `终端 ${t.total ? Math.round((t.commands / t.total) * 100) : 0}%`, pal.sky],
    ['编辑命中', `${lev.editHitRate ?? 100}%`, `${(t.writes || 0).toLocaleString()} 次落盘修改`, pal.accent],
    ['联网侦察', `${scoutTotal.toLocaleString()} 次`, `检索+浏览器实操`, pal.orange],
  ];
  const stGap = 12;
  const stTileW = (engW - 44 - stGap) / 2;
  const stTileH = 98;
  subTiles.forEach(([lbl, val, sub, col], idx) => {
    const sx = engX + 22 + (idx % 2) * (stTileW + stGap);
    const sy = b5Y + 54 + Math.floor(idx / 2) * (stTileH + stGap);
    roundRect(ctx, sx, sy, stTileW, stTileH, 12);
    ctx.fillStyle = pal.cardSub;
    ctx.fill();
    ctx.strokeStyle = pal.cardBorder;
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.arc(sx + 16, sy + 21, 3.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = pal.fgMuted;
    ctx.font = `bold 12px ${FONT}`;
    ctx.fillText(lbl, sx + 26, sy + 25);

    ctx.fillStyle = pal.fg;
    ctx.font = `bold 23px ${FONT}`;
    drawClampedText(ctx, val, sx + 14, sy + 59, stTileW - 24);

    ctx.fillStyle = pal.fgMuted;
    ctx.font = `11.5px ${FONT}`;
    drawClampedText(ctx, sub, sx + 14, sy + 82, stTileW - 24);
  });

  // ── Band 6: Collector's Medal Vault (Top 3 Physical Vector Medals) ──────
  const b6Y = 1362;
  const b6H = 326;
  drawCardBox(ctx, L, b6Y, RW, b6H, 18, pal, pal.gold);

  ctx.fillStyle = pal.fg;
  ctx.font = `bold 19px ${FONT}`;
  ctx.fillText('荣耀勋章陈列室', L + 24, b6Y + 36);

  ctx.fillStyle = pal.gold;
  ctx.font = `bold 15px ${FONT}`;
  const starR = `★ ${totalStars} / ${badges.length * 10} · 解锁 ${badges.filter((b) => b.unlocked).length}/${badges.length} 枚`;
  ctx.fillText(starR, L + RW - 24 - ctx.measureText(starR).width, b6Y + 36);

  const top3 = getShowcaseMedals(badges, pinnedBadges, 3);
  const mGap = 16;
  const mW = (RW - 48 - mGap * 2) / 3;
  top3.forEach((b, idx) => {
    const mx = L + 24 + idx * (mW + mGap);
    const mTop = b6Y + 56;
    const mH = 246;
    roundRect(ctx, mx, mTop, mW, mH, 14);
    ctx.fillStyle = pal.cardSub;
    ctx.fill();
    ctx.strokeStyle = Number(b.level) >= 8 ? pal.mythicBorder : pal.cardBorder;
    ctx.lineWidth = Number(b.level) >= 8 ? 1.5 : 1.1;
    ctx.stroke();

    drawCanvasMedal(ctx, b, mx + mW / 2, mTop + 76, 46, pal);

    ctx.fillStyle = pal.fg;
    ctx.font = `bold 18px ${FONT}`;
    drawClampedText(ctx, b.title, mx + mW / 2, mTop + 168, mW - 24, 'center');

    const tierBadgeTxt = `Lv.${b.level} ${b.tier} · ${b.cur}${b.unit}`;
    ctx.fillStyle = Number(b.level) >= 8 ? pal.mythicText : pal.accent;
    ctx.font = `bold 13px ${FONT}`;
    drawClampedText(ctx, tierBadgeTxt, mx + mW / 2, mTop + 196, mW - 24, 'center');

    ctx.fillStyle = pal.fgMuted;
    ctx.font = `12px ${FONT}`;
    drawClampedText(ctx, b.desc, mx + mW / 2, mTop + 224, mW - 28, 'center');
  });

  // ── Band 7: Collector's Ticket Stub Footer ──────────────────────────────
  ctx.fillStyle = pal.fg;
  ctx.font = `bold 17.5px ${FONT}`;
  ctx.fillText('ANTIGRAVITY  ·  VERIFIED LOCAL ARCHIVE', L, 1746);

  ctx.fillStyle = pal.fgSub;
  ctx.font = `14px ${FONT}`;
  ctx.fillText(
    `源码落盘 ${(t.writes || 0).toLocaleString()} 次 · 编辑命中 ${lev.editHitRate ?? 100}% · 六维综合 ${radarAvg} 分`,
    L,
    1773
  );

  ctx.fillStyle = pal.fgMuted;
  ctx.font = `12.5px ${FONT}`;
  ctx.fillText('100% 本地历史会话日志实测生成 · 隐私安全零云端上传', L, 1796);

  drawTicketBarcode(ctx, Number(s.totalOutput || 0) + Number(s.totalCalls || 0), W - L - 190, 1730, 190, 44, pal);
  ctx.fillStyle = pal.fgMuted;
  ctx.font = `bold 11.5px ${MONO}`;
  ctx.textAlign = 'right';
  ctx.fillText(`SIG-${String(s.totalCalls || 0).padStart(6, '0')} · ${data.lastDate || ''}`, W - L, 1794);
  ctx.textAlign = 'left';

  drawInstallBanner(ctx, data, L, 1814, RW, 44, pal);
}

// =========================================================================
// Layout 2: Widescreen Exhibition Spread (1920 x 1080)
// =========================================================================
function renderLandscapePoster(ctx, data, weeks, monthLabels, scale, pal, pinnedBadges = []) {
  const W = 1920;
  const H = 1080;
  const s = data.summary || {};
  const t = data.tools || {};
  const lev = data.leverage || {};
  const api = data.apiEstimate || {};
  const peak = data.peakDay || {};
  const chrono = data.chronotype || {};
  const radar = Array.isArray(data.radarStats) ? data.radarStats : [];
  const radarAvg = radar.length
    ? Math.round(radar.reduce((acc, ax) => acc + Number(ax.score || 0), 0) / radar.length)
    : 0;
  const badges = Array.isArray(data.achievements) ? data.achievements : [];
  const totalStars = badges.reduce((sum, b) => sum + Number(b.level || 0), 0);

  drawAtmosphericCanvas(ctx, W, H, pal);
  drawEditorialTicketFrame(ctx, W, H, 36, 0, pal);

  // Vertical spine divider
  const splitX = 762;
  ctx.strokeStyle = pal.cardBorder;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(splitX, 68);
  ctx.lineTo(splitX, H - 68);
  ctx.stroke();

  // ── LEFT NARRATIVE SPINE (x = 72..730, w = 658) ─────────────────────────
  const L = 72;
  const LW = 658;

  drawBrandPrism(ctx, L, 72, 26);
  ctx.fillStyle = pal.accent;
  ctx.font = `bold 14.5px ${FONT}`;
  ctx.fillText('ANTIGRAVITY  //  AI ENGINEERING ALMANAC', L + 36, 90);

  const winDays = Number(data.windowDays || 0);
  const winTag = winDays === 7 ? '近 7 天 · ' : winDays === 30 ? '近 30 天 · ' : '';
  ctx.fillStyle = pal.fgMuted;
  ctx.font = `13.5px ${FONT}`;
  ctx.fillText(`${winTag}${data.firstDate} → ${data.lastDate} · 并肩作战 ${s.activeDays || 0} 天 · 当前连击 ${s.currentStreak || 0} 天`, L, 122);

  ctx.fillStyle = pal.fgMuted;
  ctx.font = `bold 13.5px ${FONT}`;
  ctx.fillText('累计生成 OUTPUT TOKENS', L, 168);

  const heroGrad = ctx.createLinearGradient(L, 180, L + 480, 290);
  heroGrad.addColorStop(0, pal.heroGrad[0]);
  heroGrad.addColorStop(0.55, pal.heroGrad[1]);
  heroGrad.addColorStop(1, pal.heroGrad[2]);
  ctx.fillStyle = heroGrad;
  ctx.font = `bold 100px ${FONT}`;
  ctx.fillText(fmtNum(s.totalOutput), L - 4, 272);

  ctx.fillStyle = pal.fg;
  ctx.font = `bold 23px ${FONT}`;
  ctx.fillText(`缓存命中 ${s.cacheHitRate || 0}% · 省 ${fmtNum(s.totalCache)} 重算`, L, 318);

  ctx.fillStyle = pal.fgSub;
  ctx.font = `16px ${FONT}`;
  ctx.fillText(`落盘写入 ${(t.writes || 0).toLocaleString()} 次 · 编辑一次命中率 ${lev.editHitRate ?? 100}%`, L, 348);

  // 2x2 Key Metrics Grid inside Left Spine
  const leftStats = [
    ['历史总吞吐量', fmtNum(s.totalProcessed), `日均净耗 ${fmtNum(s.avgDailyFresh)}`, pal.sky],
    ['人机字数杠杆', `1 : ${lev.charRatio || 0}`, `累计 ${fmtNum(lev.userPrompts || 0)} 次提问`, pal.accent],
    ['AI 深度推演', `${Math.round((s.thinkingChars || 0) / 10000).toLocaleString()} 万字`, `${fmtNum(s.thinkingCalls || 0)} 次慢思考`, pal.purple],
    ['全自动工具协同', `${(t.total || 0).toLocaleString()} 次`, `终端 ${(t.commands || 0).toLocaleString()} · 改写 ${(t.writes || 0).toLocaleString()}`, pal.orange],
  ];
  const lsGap = 14;
  const lsW = (LW - lsGap) / 2;
  const lsH = 104;
  leftStats.forEach(([lbl, val, sub, col], idx) => {
    const sx = L + (idx % 2) * (lsW + lsGap);
    const sy = 376 + Math.floor(idx / 2) * (lsH + 14);
    drawCardBox(ctx, sx, sy, lsW, lsH, 14, pal, col);

    ctx.fillStyle = pal.fgMuted;
    ctx.font = `bold 12.5px ${FONT}`;
    ctx.fillText(lbl, sx + 16, sy + 27);

    ctx.fillStyle = idx === 1 ? pal.accent : pal.fg;
    ctx.font = `bold 27px ${FONT}`;
    ctx.fillText(val, sx + 16, sy + 62);

    ctx.fillStyle = pal.fgMuted;
    ctx.font = `12px ${FONT}`;
    drawClampedText(ctx, sub, sx + 16, sy + 88, lsW - 28);
  });

  // Left Bottom: Dual-Dial Card (24H Polar Sunburst + Six-Axis Geek Radar!)
  const dialY = 616;
  const dialH = 390;
  drawCardBox(ctx, L, dialY, LW, dialH, 18, pal, pal.purple);

  const personaTxt = (chrono.title || 'AI 极客').replace(/^[^\u4e00-\u9fa5A-Za-z0-9]+/, '');
  ctx.fillStyle = pal.fg;
  ctx.font = `bold 17.5px ${FONT}`;
  ctx.fillText(`作息指纹 · ${personaTxt}`, L + 22, dialY + 34);

  const avgTxt = `六维综合 ${radarAvg} 分`;
  ctx.fillStyle = pal.accent;
  ctx.font = `bold 14px ${FONT}`;
  ctx.fillText(avgTxt, L + LW - 22 - ctx.measureText(avgTxt).width, dialY + 34);

  drawRadialChronotype(ctx, chrono.hourlyCalls || new Array(24).fill(0), L + 168, dialY + 216, 104, pal);
  drawCanvasHexRadar(ctx, radar, L + LW - 178, dialY + 216, 98, pal);

  // ── RIGHT VISUAL STAGE (x = 796..1848, w = 1052) ────────────────────────
  const RX = 796;
  const RW = W - RX - 72; // 1052px

  // Top Band: Heatmap + Model Fleet & Language DNA (side-by-side when compact!)
  const topH = 398;
  if (weeks.length <= 20) {
    const hmW = 548;
    const arX = RX + hmW + 16;
    const arW = RW - hmW - 16; // 488px

    drawCardBox(ctx, RX, 72, hmW, topH, 18, pal, pal.accent);
    ctx.fillStyle = pal.fg;
    ctx.font = `bold 18.5px ${FONT}`;
    ctx.fillText(`每日能量热力轨迹 (${weeks.length} 周)`, RX + 22, 108);
    if (peak.date) {
      const pkT = `巅峰 ${peak.date.slice(5)} · ${fmtNum(peak.fresh)}`;
      ctx.fillStyle = pal.accent;
      ctx.font = `bold 13px ${FONT}`;
      ctx.fillText(pkT, RX + hmW - 22 - ctx.measureText(pkT).width, 107);
    }
    drawHeatmapConstellation(ctx, weeks, monthLabels, scale, pal, RX + 20, 128, hmW - 40, topH - 72, true);

    drawArsenalCard(ctx, data, pal, arX, 72, arW, topH);
  } else {
    drawCardBox(ctx, RX, 72, RW, topH, 18, pal, pal.accent);
    ctx.fillStyle = pal.fg;
    ctx.font = `bold 19px ${FONT}`;
    ctx.fillText(`每日 Token 能量轨迹 (${weeks.length} 周全景)`, RX + 24, 110);
    const hmInfoR = `主对话 ${s.mainConvs || 0} 场 · 子代理 ${s.subConvs || 0} 个 · 峰值 ${peak.date ? peak.date.slice(5) : '—'}`;
    ctx.fillStyle = pal.fgMuted;
    ctx.font = `13.5px ${FONT}`;
    ctx.fillText(hmInfoR, RX + RW - 24 - ctx.measureText(hmInfoR).width, 109);
    drawHeatmapConstellation(ctx, weeks, monthLabels, scale, pal, RX + 24, 130, RW - 48, topH - 74, true);
  }

  // Middle Band: Top 4 Physical Collector Medals
  const midY = 492;
  const midH = 382;
  drawCardBox(ctx, RX, midY, RW, midH, 18, pal, pal.gold);

  ctx.fillStyle = pal.fg;
  ctx.font = `bold 19.5px ${FONT}`;
  ctx.fillText('荣耀勋章殿堂 · TOP 4 收藏徽章', RX + 24, midY + 38);

  ctx.fillStyle = pal.gold;
  ctx.font = `bold 15.5px ${FONT}`;
  const starR = `★ ${totalStars} / ${badges.length * 10} · 解锁 ${badges.filter((b) => b.unlocked).length}/${badges.length} 枚`;
  ctx.fillText(starR, RX + RW - 24 - ctx.measureText(starR).width, midY + 38);

  const top4 = getShowcaseMedals(badges, pinnedBadges, 4);
  const mGap = 16;
  const mW = (RW - 48 - mGap * 3) / 4;
  top4.forEach((b, idx) => {
    const mx = RX + 24 + idx * (mW + mGap);
    const mTop = midY + 60;
    const mH = 294;
    roundRect(ctx, mx, mTop, mW, mH, 14);
    ctx.fillStyle = pal.cardSub;
    ctx.fill();
    ctx.strokeStyle = Number(b.level) >= 8 ? pal.mythicBorder : pal.cardBorder;
    ctx.lineWidth = Number(b.level) >= 8 ? 1.5 : 1.1;
    ctx.stroke();

    drawCanvasMedal(ctx, b, mx + mW / 2, mTop + 86, 50, pal);

    ctx.fillStyle = pal.fg;
    ctx.font = `bold 18px ${FONT}`;
    drawClampedText(ctx, b.title, mx + mW / 2, mTop + 188, mW - 22, 'center');

    ctx.fillStyle = Number(b.level) >= 8 ? pal.mythicText : pal.accent;
    ctx.font = `bold 13.5px ${FONT}`;
    drawClampedText(ctx, `Lv.${b.level} ${b.tier} · ${b.cur}${b.unit}`, mx + mW / 2, mTop + 218, mW - 22, 'center');

    ctx.fillStyle = pal.fgMuted;
    ctx.font = `12px ${FONT}`;
    drawClampedText(ctx, b.desc, mx + mW / 2, mTop + 248, mW - 24, 'center');
  });

  // Bottom Collector Telemetry + Barcode Stamp + Install Command Banner
  const footY = 884;
  const pills = [
    ['最长心流', `${lev.longestFlowHours || 0}h`, pal.sky],
    ['编辑命中', `${lev.editHitRate ?? 100}%`, pal.purple],
    ['API 等效省费', `$${fmtNum(Math.round(api.savedUsd || 0))} (-${Math.round(api.savedPct || 0)}%)`, pal.gold],
  ];
  let px = RX;
  pills.forEach(([k, v, col]) => {
    const txt = `${k} ${v}`;
    ctx.font = `bold 13px ${FONT}`;
    const pw = ctx.measureText(txt).width + 30;
    roundRect(ctx, px, footY, pw, 32, 16);
    ctx.fillStyle = pal.card;
    ctx.fill();
    ctx.strokeStyle = pal.cardBorder;
    ctx.lineWidth = 1.1;
    ctx.stroke();
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.arc(px + 13, footY + 16, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = pal.fg;
    ctx.fillText(txt, px + 23, footY + 21);
    px += pw + 12;
  });

  ctx.fillStyle = pal.fg;
  ctx.font = `bold 15.5px ${FONT}`;
  ctx.fillText('ANTIGRAVITY  ·  VERIFIED LOCAL ENGINEERING TELEMETRY', RX, 940);
  ctx.fillStyle = pal.fgMuted;
  ctx.font = `12.5px ${FONT}`;
  ctx.fillText(
    `100% 本地对话日志实测生成 · 累计交互 ${(s.totalCalls || 0).toLocaleString()} 次 · 联网侦察 ${((t.webSearches || 0) + (t.browserOps || 0)).toLocaleString()} 次`,
    RX,
    962
  );

  drawTicketBarcode(ctx, Number(s.totalOutput || 0) + Number(s.totalCalls || 0), RX + RW - 200, 888, 200, 44, pal);
  ctx.fillStyle = pal.fgMuted;
  ctx.font = `bold 11.5px ${MONO}`;
  ctx.textAlign = 'right';
  ctx.fillText(`ARCHIVE-${String(s.totalCalls || 0).padStart(6, '0')} · ${data.lastDate || ''}`, RX + RW, 954);
  ctx.textAlign = 'left';

  drawInstallBanner(ctx, data, RX, 978, RW, 42, pal);
}

export function renderEditorialPoster(data, weeks, monthLabels, scale, layout = 'portrait', theme = 'dark', pinnedBadges = []) {
  const pal = getPalette(theme);
  const canvas = document.createElement('canvas');
  if (layout === 'landscape') {
    canvas.width = 1920;
    canvas.height = 1080;
    const ctx = canvas.getContext('2d');
    if (!ctx) return '';
    renderLandscapePoster(ctx, data, weeks, monthLabels, scale, pal, pinnedBadges);
  } else {
    canvas.width = 1080;
    canvas.height = 1920;
    const ctx = canvas.getContext('2d');
    if (!ctx) return '';
    renderPortraitPoster(ctx, data, weeks, monthLabels, scale, pal, pinnedBadges);
  }
  return canvas.toDataURL('image/png');
}
