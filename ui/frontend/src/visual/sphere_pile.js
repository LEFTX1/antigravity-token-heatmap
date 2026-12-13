// Celestial Color Mapping, Observatory Legend Summary & 4K Poster Cosmic Universe Backdrop
import { getCelestialForRank } from './celestial_catalog.js';

const GOLD_RAMPS = ['#f59e0b', '#d97706', '#eab308', '#ea580c', '#ca8a04', '#b45309', '#fbbf24'];

function hexToRgb(hex) {
  const h = String(hex || '').replace('#', '');
  if (h.length !== 6) return [120, 140, 165];
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}

function mixRgb(a, b, t) {
  const k = Math.max(0, Math.min(1, t));
  return [
    Math.round(a[0] + (b[0] - a[0]) * k),
    Math.round(a[1] + (b[1] - a[1]) * k),
    Math.round(a[2] + (b[2] - a[2]) * k),
  ];
}

function rgbStr(c, a = 1) {
  return a >= 0.999 ? `rgb(${c[0]},${c[1]},${c[2]})` : `rgba(${c[0]},${c[1]},${c[2]},${a.toFixed(3)})`;
}

function hashStr(str) {
  let h = 2166136261 >>> 0;
  const s = String(str || '');
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function makeRng(seed) {
  let s = (seed || 0x9e3779b9) >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function randGaussian(rng) {
  const u1 = Math.max(1e-6, rng());
  const u2 = rng();
  return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
}

const STRICT_MODEL_BUCKETS = [
  { key: 'hydrogen', label: 'Hydrogen / Pro', dark: '#38bdf8', light: '#0284c7' },
  { key: 'orchestrator', label: 'Orchestrator', dark: '#2dd4bf', light: '#0d9488' },
  { key: 'neon', label: 'Neon', dark: '#c084fc', light: '#7c3aed' },
  { key: 'claude', label: 'Claude / Flash', dark: '#fb923c', light: '#d97706' },
  { key: 'other', label: '其他模型', dark: '#64748b', light: '#475569' },
];

const STRICT_LIFECYCLE_BUCKETS = [
  { key: 'active', label: '现存', dark: '#34d399', light: '#059669' },
  { key: 'archived', label: '归档', dark: '#64748b', light: '#475569' },
  { key: 'deleted', label: '已删', dark: '#f43f5e', light: '#e11d48' },
];

const STRICT_COSMIC_BUCKETS = [
  { key: 'star', label: '超巨星 / 恒星', dark: '#fb923c', light: '#d97706' },
  { key: 'giant', label: '气态 / 冰巨星', dark: '#38bdf8', light: '#0284c7' },
  { key: 'world', label: '岩质行星 / 卫星', dark: '#34d399', light: '#059669' },
  { key: 'dust', label: '系外天体 / 小行星', dark: '#a78bfa', light: '#7c3aed' },
];

function classifySphereModelBucket(modelId = '') {
  const id = String(modelId || '').toLowerCase();
  if (id.includes('orchestrator') || id.includes('argon')) return 'orchestrator';
  if (id.includes('neon')) return 'neon';
  if (id.includes('hydrogen') || id.includes('worker') || id.includes('gemini-3-pro') || id.includes('gemini-2.5-pro')) return 'hydrogen';
  if (id.includes('claude') || id.includes('opus') || id.includes('sonnet') || id.includes('flash')) return 'claude';
  return 'other';
}

export function resolveSphereColor(conv, rankIdx, theme = 'dark', colorMode = 'cosmic') {
  if (theme === 'gold') {
    return GOLD_RAMPS[rankIdx % GOLD_RAMPS.length];
  }
  const isLight = theme === 'light';
  if (colorMode === 'cosmic') {
    const cel = conv?.celestial || getCelestialForRank(conv?.rank || rankIdx + 1);
    return cel.col || (isLight ? '#0284c7' : '#38bdf8');
  }
  if (colorMode === 'lifecycle') {
    const lc = conv?.lifecycle === 'archived' ? 'archived' : conv?.lifecycle === 'deleted' ? 'deleted' : 'active';
    const b = STRICT_LIFECYCLE_BUCKETS.find((x) => x.key === lc) || STRICT_LIFECYCLE_BUCKETS[0];
    return isLight ? b.light : b.dark;
  }
  const mk = classifySphereModelBucket(conv?.topModel || '');
  const mb = STRICT_MODEL_BUCKETS.find((x) => x.key === mk) || STRICT_MODEL_BUCKETS[STRICT_MODEL_BUCKETS.length - 1];
  return isLight ? mb.light : mb.dark;
}

export function summarizeSphereLegend(items = [], theme = 'dark', colorMode = 'cosmic') {
  const isLight = theme === 'light';
  if (colorMode === 'cosmic') {
    const counts = { star: 0, giant: 0, world: 0, dust: 0 };
    for (let i = 0; i < items.length; i++) {
      const k = items[i]?.celestial?.kind || getCelestialForRank(items[i]?.rank || i + 1).kind;
      if (k === 'star') counts.star++;
      else if (k === 'gas' || k === 'ringed') counts.giant++;
      else if (k === 'earth' || k === 'rocky' || k === 'moon' || k === 'ice') counts.world++;
      else counts.dust++;
    }
    return STRICT_COSMIC_BUCKETS.map((b) => ({
      key: b.key,
      label: b.label,
      color: isLight ? b.light : b.dark,
      count: counts[b.key] || 0,
      dashed: false,
    })).filter((b) => b.count > 0);
  }
  if (colorMode === 'lifecycle') {
    const counts = { active: 0, archived: 0, deleted: 0 };
    for (const it of items) {
      const k = it?.lifecycle === 'archived' ? 'archived' : it?.lifecycle === 'deleted' ? 'deleted' : 'active';
      counts[k] += 1;
    }
    return STRICT_LIFECYCLE_BUCKETS.map((b) => ({
      key: b.key,
      label: b.label,
      color: isLight ? b.light : b.dark,
      count: counts[b.key] || 0,
      dashed: b.key === 'deleted',
    }));
  }
  const counts = {};
  for (const it of items) {
    const k = classifySphereModelBucket(it?.topModel || '');
    counts[k] = (counts[k] || 0) + 1;
  }
  return STRICT_MODEL_BUCKETS.map((b) => ({
    key: b.key,
    label: b.label,
    color: isLight ? b.light : b.dark,
    count: counts[b.key] || 0,
    dashed: false,
  })).filter((b) => b.count > 0);
}

const _dustSpriteCache = new Map();

function renderCelestialPlanetToCtx(ctx, cx, cy, r, baseHex, pal, lifecycle = 'active') {
  const isLight = Boolean(pal.isLight);
  const isGold = pal.theme === 'gold';

  let base = hexToRgb(baseHex);
  if (lifecycle === 'archived') {
    base = mixRgb(base, isLight ? [148, 163, 184] : [30, 41, 59], isLight ? 0.14 : 0.22);
  } else if (lifecycle === 'deleted') {
    base = mixRgb(base, isLight ? [120, 130, 148] : [45, 58, 82], 0.28);
  }

  const haloR = r * 1.52;
  const halo = ctx.createRadialGradient(cx, cy, r * 0.55, cx, cy, haloR);
  if (isLight) {
    halo.addColorStop(0, rgbStr(base, 0.20));
    halo.addColorStop(0.55, rgbStr(base, 0.07));
    halo.addColorStop(1, rgbStr(base, 0));
  } else {
    halo.addColorStop(0, rgbStr(mixRgb(base, [255, 255, 255], 0.15), 0.28));
    halo.addColorStop(0.52, rgbStr(base, 0.10));
    halo.addColorStop(1, rgbStr(base, 0));
  }
  ctx.beginPath();
  ctx.arc(cx, cy, haloR, 0, Math.PI * 2);
  ctx.fillStyle = halo;
  ctx.fill();

  const litColor = isLight
    ? mixRgb(base, [255, 255, 255], 0.48)
    : mixRgb(base, [255, 255, 255], isGold ? 0.50 : 0.42);
  const midColor = isLight ? mixRgb(base, [255, 255, 255], 0.08) : base;
  const shadowColor = isLight
    ? mixRgb(base, [15, 23, 42], 0.36)
    : mixRgb(base, [5, 10, 22], 0.64);
  const limbBounce = isLight
    ? mixRgb(base, [226, 232, 240], 0.24)
    : mixRgb(base, [186, 230, 253], 0.16);

  const grad = ctx.createRadialGradient(
    cx - r * 0.34,
    cy - r * 0.34,
    r * 0.08,
    cx + r * 0.06,
    cy + r * 0.06,
    r * 1.06
  );
  grad.addColorStop(0, rgbStr(litColor, 1));
  grad.addColorStop(0.46, rgbStr(midColor, 1));
  grad.addColorStop(0.84, rgbStr(shadowColor, 1));
  grad.addColorStop(1, rgbStr(limbBounce, 0.96));

  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fillStyle = grad;
  ctx.fill();

  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.clip();

  const veil = ctx.createRadialGradient(cx - r * 0.42, cy - r * 0.46, 0, cx - r * 0.25, cy - r * 0.25, r * 0.95);
  veil.addColorStop(0, isLight ? 'rgba(255,255,255,0.34)' : 'rgba(255,255,255,0.22)');
  veil.addColorStop(0.55, 'rgba(255,255,255,0.04)');
  veil.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = veil;
  ctx.fillRect(cx - r, cy - r, r * 2, r * 2);

  if (r >= 22) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(-0.28);
    const band = ctx.createLinearGradient(0, -r * 0.38, 0, r * 0.42);
    band.addColorStop(0, 'rgba(255,255,255,0)');
    band.addColorStop(0.45, isLight ? 'rgba(255,255,255,0.12)' : 'rgba(255,255,255,0.08)');
    band.addColorStop(0.75, 'rgba(0,0,0,0.08)');
    band.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = band;
    ctx.fillRect(-r * 1.1, -r * 0.42, r * 2.2, r * 0.86);
    ctx.restore();
  }
  ctx.restore();

  ctx.beginPath();
  ctx.arc(cx, cy, r - 0.65, Math.PI * 0.88, Math.PI * 1.82);
  ctx.strokeStyle = isLight ? 'rgba(255,255,255,0.58)' : rgbStr(mixRgb(base, [255, 255, 255], 0.68), 0.55);
  ctx.lineWidth = Math.max(0.85, Math.min(1.6, r * 0.045));
  ctx.lineCap = 'round';
  ctx.stroke();

  if (lifecycle === 'deleted') {
    ctx.save();
    ctx.setLineDash([Math.max(2.5, r * 0.22), Math.max(2, r * 0.16)]);
    ctx.beginPath();
    ctx.arc(cx, cy, r - 1.2, 0, Math.PI * 2);
    ctx.strokeStyle = isLight ? 'rgba(225,29,72,0.55)' : 'rgba(251,113,133,0.68)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.restore();
  }
}

function getDustSprite(baseHex, pal, lifecycle = 'active') {
  const isLight = Boolean(pal.isLight);
  const key = `${isLight ? 'L' : 'D'}:${baseHex}:${lifecycle}`;
  const hit = _dustSpriteCache.get(key);
  if (hit) return hit;
  if (typeof document === 'undefined') return null;

  const size = 28;
  const half = size * 0.5;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const g = c.getContext('2d');
  if (!g) return null;

  let base = hexToRgb(baseHex);
  if (lifecycle === 'archived') {
    base = mixRgb(base, isLight ? [100, 116, 139] : [148, 163, 184], 0.25);
  }

  const grad = g.createRadialGradient(half, half, 0, half, half, half);
  if (isLight) {
    grad.addColorStop(0, rgbStr(mixRgb(base, [15, 23, 42], 0.15), 0.92));
    grad.addColorStop(0.28, rgbStr(base, 0.58));
    grad.addColorStop(0.62, rgbStr(base, 0.14));
    grad.addColorStop(1, rgbStr(base, 0));
  } else {
    grad.addColorStop(0, rgbStr(mixRgb(base, [255, 255, 255], 0.72), 0.96));
    grad.addColorStop(0.26, rgbStr(mixRgb(base, [255, 255, 255], 0.18), 0.62));
    grad.addColorStop(0.60, rgbStr(base, 0.16));
    grad.addColorStop(1, rgbStr(base, 0));
  }
  g.fillStyle = grad;
  g.beginPath();
  g.arc(half, half, half, 0, Math.PI * 2);
  g.fill();

  const entry = { canvas: c, half };
  if (_dustSpriteCache.size >= 120) {
    const oldest = _dustSpriteCache.keys().next().value;
    if (oldest !== undefined) _dustSpriteCache.delete(oldest);
  }
  _dustSpriteCache.set(key, entry);
  return entry;
}

function drawTiltedRingHalf(ctx, cx, cy, rx, ry, tilt, isFront, colorHex, pal, isSovereign) {
  const isLight = Boolean(pal.isLight);
  const rgb = hexToRgb(colorHex);
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(tilt);

  ctx.beginPath();
  ctx.ellipse(0, 0, rx, ry, 0, isFront ? 0 : Math.PI, isFront ? Math.PI : Math.PI * 2);

  if (isSovereign) {
    const ringCol = isLight
      ? mixRgb(rgb, [202, 138, 4], 0.45)
      : mixRgb(rgb, [254, 240, 138], 0.65);
    ctx.strokeStyle = rgbStr(ringCol, isFront ? 0.72 : 0.30);
    ctx.lineWidth = isFront ? 2.4 : 1.5;
    ctx.stroke();

    ctx.beginPath();
    ctx.ellipse(0, 0, rx * 0.89, ry * 0.88, 0, isFront ? 0 : Math.PI, isFront ? Math.PI : Math.PI * 2);
    ctx.strokeStyle = isLight ? 'rgba(15,23,42,0.16)' : 'rgba(255,255,255,0.24)';
    ctx.lineWidth = 0.85;
    ctx.stroke();

    if (isFront) {
      const mx = Math.cos(0.68) * rx;
      const my = Math.sin(0.68) * ry;
      ctx.beginPath();
      ctx.arc(mx, my, 2.8, 0, Math.PI * 2);
      ctx.fillStyle = isLight ? '#d97706' : '#fef08a';
      ctx.fill();
    }
  } else {
    ctx.strokeStyle = rgbStr(mixRgb(rgb, isLight ? [15, 23, 42] : [255, 255, 255], 0.35), isFront ? 0.40 : 0.16);
    ctx.lineWidth = isFront ? 1.25 : 0.9;
    ctx.stroke();
  }
  ctx.restore();
}

export function drawCosmicUniverseBackdrop(ctx, W, H, pal, items = [], focalX = W * 0.5, focalY = H * 0.35) {
  const isLight = Boolean(pal.isLight);
  const isGold = pal.theme === 'gold';
  const theme = pal.theme || (isLight ? 'light' : 'dark');
  const list = Array.isArray(items) ? items : [];
  const seed = hashStr(`universe:${W}x${H}:${list.length}:${list[0]?.id || ''}:${theme}`);
  const rng = makeRng(seed);
  const isLandscape = W >= H;

  ctx.save();

  const voidGrad = ctx.createRadialGradient(
    focalX,
    focalY,
    Math.min(W, H) * 0.04,
    W * 0.5,
    H * 0.5,
    Math.hypot(W, H) * 0.68
  );
  if (isLight) {
    voidGrad.addColorStop(0, '#fcfaf4');
    voidGrad.addColorStop(0.55, '#f2eee4');
    voidGrad.addColorStop(1, '#e6e0d2');
  } else if (isGold) {
    voidGrad.addColorStop(0, '#1c1509');
    voidGrad.addColorStop(0.45, '#0e0b06');
    voidGrad.addColorStop(1, '#050403');
  } else {
    voidGrad.addColorStop(0, '#0f1c36');
    voidGrad.addColorStop(0.44, '#081021');
    voidGrad.addColorStop(0.82, '#050914');
    voidGrad.addColorStop(1, '#03050c');
  }
  ctx.fillStyle = voidGrad;
  ctx.fillRect(0, 0, W, H);

  const nebulaBlobs = isLight
    ? [
        [W * 0.16, H * 0.18, Math.max(W, H) * 0.42, 'rgba(2, 132, 199, 0.09)'],
        [W * 0.82, H * 0.24, Math.max(W, H) * 0.44, 'rgba(13, 148, 136, 0.085)'],
        [W * 0.52, H * 0.58, Math.max(W, H) * 0.46, 'rgba(124, 58, 237, 0.065)'],
        [W * 0.22, H * 0.84, Math.max(W, H) * 0.38, 'rgba(217, 119, 6, 0.07)'],
      ]
    : isGold
      ? [
          [W * 0.80, H * 0.16, Math.max(W, H) * 0.48, 'rgba(251, 191, 36, 0.20)'],
          [W * 0.18, H * 0.46, Math.max(W, H) * 0.44, 'rgba(217, 119, 6, 0.16)'],
          [W * 0.62, H * 0.66, Math.max(W, H) * 0.46, 'rgba(245, 158, 11, 0.14)'],
          [W * 0.84, H * 0.88, Math.max(W, H) * 0.40, 'rgba(253, 224, 71, 0.12)'],
        ]
      : [
          [W * 0.82, H * 0.14, Math.max(W, H) * 0.48, 'rgba(56, 189, 248, 0.20)'],
          [W * 0.16, H * 0.34, Math.max(W, H) * 0.44, 'rgba(45, 212, 191, 0.16)'],
          [W * 0.56, H * 0.56, Math.max(W, H) * 0.48, 'rgba(168, 85, 247, 0.15)'],
          [W * 0.22, H * 0.86, Math.max(W, H) * 0.42, 'rgba(61, 224, 102, 0.13)'],
          [W * 0.88, H * 0.78, Math.max(W, H) * 0.38, 'rgba(56, 189, 248, 0.14)'],
        ];

  for (let i = 0; i < nebulaBlobs.length; i++) {
    const [bx, by, br, col] = nebulaBlobs[i];
    const g = ctx.createRadialGradient(bx, by, 10, bx, by, br);
    g.addColorStop(0, col);
    g.addColorStop(0.55, col.replace(/[\d.]+\)$/, '0.03)'));
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
  }

  const riverPoint = (t) => {
    if (isLandscape) {
      const rx = W * (0.02 + t * 0.96);
      const ry = H * (0.76 - t * 0.52) + Math.sin(t * Math.PI * 1.85) * H * 0.11;
      return [rx, ry];
    }
    const rx = W * (0.16 + t * 0.68) + Math.sin(t * Math.PI * 2.1) * W * 0.18;
    const ry = H * (0.03 + t * 0.94);
    return [rx, ry];
  };

  ctx.save();
  ctx.beginPath();
  for (let i = 0; i <= 32; i++) {
    const [rx, ry] = riverPoint(i / 32);
    if (i === 0) ctx.moveTo(rx, ry);
    else ctx.lineTo(rx, ry);
  }
  const ribGrad = ctx.createLinearGradient(0, H, W, 0);
  if (isLight) {
    ribGrad.addColorStop(0, 'rgba(2,132,199,0.015)');
    ribGrad.addColorStop(0.32, 'rgba(13,148,136,0.055)');
    ribGrad.addColorStop(0.62, 'rgba(124,58,237,0.048)');
    ribGrad.addColorStop(1, 'rgba(2,132,199,0.015)');
  } else if (isGold) {
    ribGrad.addColorStop(0, 'rgba(245,158,11,0.02)');
    ribGrad.addColorStop(0.45, 'rgba(251,191,36,0.095)');
    ribGrad.addColorStop(0.75, 'rgba(234,88,12,0.065)');
    ribGrad.addColorStop(1, 'rgba(253,224,71,0.02)');
  } else {
    ribGrad.addColorStop(0, 'rgba(45,212,191,0.025)');
    ribGrad.addColorStop(0.30, 'rgba(56,189,248,0.095)');
    ribGrad.addColorStop(0.60, 'rgba(192,132,252,0.088)');
    ribGrad.addColorStop(0.84, 'rgba(61,224,102,0.065)');
    ribGrad.addColorStop(1, 'rgba(56,189,248,0.02)');
  }
  ctx.strokeStyle = ribGrad;
  ctx.lineWidth = Math.min(W, H) * 0.30;
  ctx.lineCap = 'round';
  ctx.stroke();

  ctx.lineWidth = Math.min(W, H) * 0.11;
  ctx.strokeStyle = isLight
    ? 'rgba(255,255,255,0.22)'
    : isGold
      ? 'rgba(254,240,138,0.055)'
      : 'rgba(186,230,253,0.055)';
  ctx.stroke();
  ctx.restore();

  ctx.save();
  const baseUnit = Math.min(W, H);
  const orbitSpecs = [
    { rx: baseUnit * 0.30, ry: baseUnit * 0.17, tilt: -0.22, dash: [] },
    { rx: baseUnit * 0.54, ry: baseUnit * 0.31, tilt: -0.22, dash: [5, 10] },
    { rx: baseUnit * 0.82, ry: baseUnit * 0.48, tilt: -0.22, dash: [] },
    { rx: baseUnit * 1.15, ry: baseUnit * 0.68, tilt: -0.22, dash: [3, 12] },
  ];
  ctx.strokeStyle = isLight
    ? 'rgba(15, 23, 42, 0.065)'
    : isGold
      ? 'rgba(251, 191, 36, 0.10)'
      : 'rgba(148, 163, 184, 0.095)';
  ctx.lineWidth = 1.1;
  for (let i = 0; i < orbitSpecs.length; i++) {
    const os = orbitSpecs[i];
    ctx.setLineDash(os.dash);
    ctx.beginPath();
    ctx.ellipse(focalX, focalY, os.rx, os.ry, os.tilt, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.setLineDash([]);
  ctx.strokeStyle = isLight
    ? 'rgba(15, 23, 42, 0.04)'
    : isGold
      ? 'rgba(251, 191, 36, 0.055)'
      : 'rgba(148, 163, 184, 0.05)';
  ctx.beginPath();
  ctx.moveTo(0, focalY);
  ctx.lineTo(W, focalY);
  ctx.moveTo(focalX, 0);
  ctx.lineTo(focalX, H);
  ctx.stroke();
  ctx.restore();

  const ambientPlanets = isLandscape
    ? [
        { x: W * 0.89, y: H * 0.13, r: 78, col: isGold ? '#f59e0b' : '#38bdf8', ring: true, tilt: -0.32, a: isLight ? 0.18 : 0.24 },
        { x: W * 0.07, y: H * 0.78, r: 64, col: isGold ? '#fbbf24' : '#c084fc', ring: true, tilt: 0.28, a: isLight ? 0.15 : 0.20 },
        { x: W * 0.34, y: H * 0.09, r: 30, col: isGold ? '#d97706' : '#2dd4bf', ring: false, tilt: 0, a: isLight ? 0.16 : 0.22 },
        { x: W * 0.94, y: H * 0.72, r: 44, col: isGold ? '#eab308' : '#3de066', ring: false, tilt: 0, a: isLight ? 0.14 : 0.18 },
        { x: W * 0.56, y: H * 0.93, r: 36, col: isGold ? '#fb923c' : '#38bdf8', ring: false, tilt: 0, a: isLight ? 0.14 : 0.18 },
      ]
    : [
        { x: W * 0.86, y: H * 0.10, r: 72, col: isGold ? '#f59e0b' : '#38bdf8', ring: true, tilt: -0.28, a: isLight ? 0.18 : 0.24 },
        { x: W * 0.12, y: H * 0.44, r: 54, col: isGold ? '#fbbf24' : '#c084fc', ring: true, tilt: 0.24, a: isLight ? 0.15 : 0.20 },
        { x: W * 0.88, y: H * 0.76, r: 60, col: isGold ? '#d97706' : '#2dd4bf', ring: true, tilt: -0.22, a: isLight ? 0.15 : 0.20 },
        { x: W * 0.18, y: H * 0.91, r: 34, col: isGold ? '#eab308' : '#3de066', ring: false, tilt: 0, a: isLight ? 0.14 : 0.18 },
      ];

  for (let i = 0; i < ambientPlanets.length; i++) {
    const ap = ambientPlanets[i];
    ctx.save();
    ctx.globalAlpha = ap.a;
    if (ap.ring) {
      drawTiltedRingHalf(ctx, ap.x, ap.y, ap.r * 1.56, ap.r * 0.36, ap.tilt, false, ap.col, pal, true);
    }
    renderCelestialPlanetToCtx(ctx, ap.x, ap.y, ap.r, ap.col, pal, 'active');
    if (ap.ring) {
      drawTiltedRingHalf(ctx, ap.x, ap.y, ap.r * 1.56, ap.r * 0.36, ap.tilt, true, ap.col, pal, true);
    }
    ctx.restore();
  }

  const starCount = Math.max(260, Math.min(460, list.length + 140));
  const brightStars = [];
  const riverSpread = Math.min(W, H) * 0.22;

  for (let i = 0; i < starCount; i++) {
    const inRiver = i < starCount * 0.68;
    let sx;
    let sy;
    if (inRiver) {
      const t = (i * 0.61803398875 + 0.07) % 1;
      const [rx, ry] = riverPoint(t);
      const gOff = randGaussian(rng) * riverSpread;
      if (isLandscape) {
        sx = rx + randGaussian(rng) * W * 0.04;
        sy = ry + gOff;
      } else {
        sx = rx + gOff;
        sy = ry + randGaussian(rng) * H * 0.03;
      }
    } else {
      sx = rng() * W;
      sy = rng() * H;
    }
    if (sx < 8 || sx > W - 8 || sy < 8 || sy > H - 8) continue;

    const srcItem = list.length ? list[i % list.length] : null;
    const colHex = srcItem
      ? resolveSphereColor(srcItem, i, theme, 'model')
      : isGold
        ? '#fbbf24'
        : ['#38bdf8', '#2dd4bf', '#c084fc', '#3de066'][i % 4];
    const isGuideStar = i < 28;
    const rStar = isGuideStar ? 2.6 + rng() * 2.2 : 1.1 + rng() * 1.9;
    const sprite = getDustSprite(colHex, pal, 'active');
    const alpha = isGuideStar
      ? isLight ? 0.62 : 0.86
      : inRiver
        ? isLight ? 0.34 + rng() * 0.24 : 0.42 + rng() * 0.36
        : isLight ? 0.22 + rng() * 0.18 : 0.26 + rng() * 0.30;

    ctx.save();
    ctx.globalAlpha = alpha;
    if (sprite) {
      const dim = rStar * (isGuideStar ? 5.6 : 4.2);
      ctx.drawImage(sprite.canvas, sx - dim * 0.5, sy - dim * 0.5, dim, dim);
    } else {
      ctx.beginPath();
      ctx.arc(sx, sy, rStar, 0, Math.PI * 2);
      ctx.fillStyle = colHex;
      ctx.fill();
    }
    if (isGuideStar && i < 12) {
      const fl = rStar * 3.8;
      ctx.strokeStyle = isLight ? 'rgba(15,23,42,0.22)' : 'rgba(255,255,255,0.48)';
      ctx.lineWidth = 0.85;
      ctx.beginPath();
      ctx.moveTo(sx - fl, sy);
      ctx.lineTo(sx + fl, sy);
      ctx.moveTo(sx, sy - fl);
      ctx.lineTo(sx, sy + fl);
      ctx.stroke();
    }
    ctx.restore();

    if (isGuideStar) {
      brightStars.push({ x: sx, y: sy });
    }
  }

  if (brightStars.length >= 2) {
    ctx.save();
    ctx.strokeStyle = isLight
      ? 'rgba(15, 23, 42, 0.065)'
      : isGold
        ? 'rgba(253, 224, 71, 0.095)'
        : 'rgba(186, 230, 253, 0.09)';
    ctx.lineWidth = 0.9;
    const maxLink = Math.min(W, H) * 0.28;
    for (let i = 0; i < brightStars.length; i++) {
      let bestJ = -1;
      let bestD = maxLink;
      for (let j = i + 1; j < brightStars.length; j++) {
        const d = Math.hypot(brightStars[i].x - brightStars[j].x, brightStars[i].y - brightStars[j].y);
        if (d < bestD && d > 55) {
          bestD = d;
          bestJ = j;
        }
      }
      if (bestJ >= 0) {
        ctx.beginPath();
        ctx.moveTo(brightStars[i].x, brightStars[i].y);
        ctx.lineTo(brightStars[bestJ].x, brightStars[bestJ].y);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  ctx.restore();
}
