// 2.5D / 3D Gravity-Settled Sphere Mound Engine (Shared by 4K Poster & Interactive Dashboard)
// Represents EVERY conversation (active + archived + deleted) as a studio-lit 3D orb
// whose volume scales with token consumption, packed via Brazil-nut gravity physics.

const FONT = '"Microsoft YaHei", "PingFang SC", system-ui, sans-serif';
const MONO = '"Cascadia Mono", Consolas, "Microsoft YaHei", monospace';

const LIGHT_DOMAIN_MAP = {
  '#fb923c': '#e05d19',
  '#3de066': '#0b8f5a',
  '#38bdf8': '#0b78b8',
  '#a855f7': '#7c3aed',
  '#c084fc': '#7c3aed',
  '#f472b6': '#c8266d',
  '#fbbf24': '#c97b08',
  '#818cf8': '#4f46e5',
  '#2dd4bf': '#0d8a7e',
  '#34d399': '#0b8f5a',
  '#64748b': '#475569',
};

const GOLD_RAMPS = ['#f59e0b', '#d97706', '#eab308', '#ea580c', '#ca8a04', '#b45309', '#fbbf24'];
const FALLBACK_DARK = ['#34d399', '#fb923c', '#38bdf8', '#c084fc', '#f472b6', '#fbbf24', '#2dd4bf', '#818cf8'];
const FALLBACK_LIGHT = ['#0b8f5a', '#e05d19', '#0b78b8', '#7c3aed', '#c8266d', '#c97b08', '#0d8a7e', '#4f46e5'];

function fmtCompactNum(n) {
  const v = Number(n || 0);
  if (v >= 1_000_000_000) return `${(v / 1_000_000_000).toFixed(1)}B`;
  if (v >= 100_000_000) return `${Math.round(v / 1_000_000)}M`;
  if (v >= 1_000_000) return `${(v / 1_000_000).toFixed(1)}M`;
  if (v >= 1_000) return `${(v / 1_000).toFixed(0)}k`;
  return String(Math.round(v));
}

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

export function resolveSphereColor(conv, rankIdx, theme = 'dark') {
  if (theme === 'gold') {
    return GOLD_RAMPS[rankIdx % GOLD_RAMPS.length];
  }
  const raw = String(conv?.workDomainColor || '').trim().toLowerCase();
  const isLight = theme === 'light';
  if (raw && raw.startsWith('#') && raw.length === 7) {
    if (isLight) return LIGHT_DOMAIN_MAP[raw] || raw;
    return raw;
  }
  const pool = isLight ? FALLBACK_LIGHT : FALLBACK_DARK;
  return pool[rankIdx % pool.length];
}

export function collectBattleSpheres(data) {
  const s = data?.summary || {};
  const totalFresh = Math.max(1, Number(s.totalFresh || 0));
  const rawPool =
    Array.isArray(data?.convIndex) && data.convIndex.length
      ? data.convIndex
      : Array.isArray(data?.topConvs)
        ? data.topConvs
        : [];

  const list = rawPool
    .filter((c) => Number(c?.fresh || 0) > 0)
    .map((c) => ({
      id: String(c.id || ''),
      title: String(c.title || '未命名对话'),
      fresh: Number(c.fresh || 0),
      calls: Number(c.calls || 0),
      lifecycle: String(c.lifecycle || 'active'),
      workDomainKey: String(c.workDomainKey || ''),
      workDomainLabel: String(c.workDomainLabel || ''),
      workDomainColor: String(c.workDomainColor || ''),
      topModel: String(c.topModel || ''),
      lastDate: String(c.lastDate || c.firstDate || ''),
    }))
    .sort((a, b) => b.fresh - a.fresh || b.calls - a.calls);

  let active = 0;
  let archived = 0;
  let deleted = 0;
  list.forEach((it, idx) => {
    it.rank = idx + 1;
    it.pct = Math.round((it.fresh / totalFresh) * 1000) / 10;
    if (it.lifecycle === 'archived') archived++;
    else if (it.lifecycle === 'deleted') deleted++;
    else active++;
  });

  // Prefer summary counts if present (exact parity with backend mainConvs)
  const counts = {
    total: Number(s.mainConvs || list.length || 0),
    rendered: list.length,
    active: s.activeConvs != null ? Number(s.activeConvs) : active,
    archived: s.archivedConvs != null ? Number(s.archivedConvs) : archived,
    deleted: s.deletedConvs != null ? Number(s.deletedConvs) : deleted,
  };
  return { items: list, counts, totalFresh };
}

/**
 * Deterministic 2.5D Brazil-Nut Gravity Mound Packing.
 * Splits tail orbs subtly across back (layer 0) and front/core (layer 1) planes
 * so the pile has genuine 3D thickness, sculptural dome silhouette, and hero legibility.
 */
export function buildSpherePileLayout(items, boxW, boxH, opts = {}) {
  const n = items.length;
  if (!n || boxW < 40 || boxH < 40) {
    return { spheres: [], floorY: boxH - 6, boxW, boxH };
  }

  const padX = opts.padX ?? 8;
  const padTop = opts.padTop ?? 8;
  const padBottom = opts.padBottom ?? 9;
  const floorY = boxH - padBottom;
  const usableW = Math.max(24, boxW - padX * 2);
  const usableH = Math.max(24, floorY - padTop);
  const cx = boxW * 0.5;

  // 1. Power-law perceptual radius curve with optical floor
  const maxFresh = Math.max(1, items[0].fresh);
  const minFresh = Math.max(1, items[n - 1].fresh);
  const gamma = opts.gamma ?? 0.45;
  const rMaxCap = Math.min(usableH * 0.30, usableW * 0.148, opts.maxRadius ?? 42);
  const rMinCap = Math.max(2.35, Math.min(4.8, usableH * 0.028));

  const rawR = items.map((it) => {
    const ratio = it.fresh / maxFresh;
    // Emphasize top giants while keeping tail clearly visible as gleaming marbles
    return Math.pow(Math.max(ratio, minFresh / maxFresh), gamma);
  });

  // Initial mapping into [rMinCap, rMaxCap]
  const rawMin = Math.min(...rawR);
  const rawSpan = Math.max(1e-6, 1 - rawMin);
  let radii = rawR.map((rv) => {
    const u = (rv - rawMin) / rawSpan;
    return rMinCap + Math.pow(u, 1.08) * (rMaxCap - rMinCap);
  });

  // Area calibration so both small sets (25 convs) & massive sets (304+ convs) fill mound naturally
  const targetFill = n > 180 ? 0.64 : n > 80 ? 0.58 : 0.50;
  const targetArea = usableW * usableH * targetFill;
  const curArea = radii.reduce((acc, r) => acc + Math.PI * r * r, 0);
  if (curArea > 0) {
    let k = Math.sqrt(targetArea / curArea);
    k = Math.max(0.68, Math.min(1.42, k));
    radii = radii.map((r) => Math.max(rMinCap, Math.min(rMaxCap, r * k)));
  }

  // Ensure #1 is visually distinguished as the flagship centerpiece when count > 3
  if (n >= 4 && radii[0] < radii[1] * 1.12) {
    radii[0] = Math.min(rMaxCap * 1.06, radii[1] * 1.16);
  }

  const seed = hashStr(items.slice(0, 8).map((x) => x.id || x.title).join('|') + `:${n}`);
  const rng = makeRng(seed);

  // 2. Partition into 2.5D back-depth layer (layer=0, ~32% of smaller orbs) & core/front (layer=1)
  const nodes = items.map((it, idx) => {
    const r = radii[idx];
    const isHero = idx < Math.min(6, n);
    // Keep giants & most medium orbs in front layer; nestle a subset of small orbs into back depth for 3D fullness
    const isBack = !isHero && idx >= Math.max(18, Math.floor(n * 0.22)) && (idx % 3 === 1);
    const layer = isBack ? 0 : 1;

    // Initial mound drop position: Brazil-nut bias places giants near central upper-mid ridge
    let x;
    let y;
    if (idx === 0) {
      x = cx - usableW * 0.03;
      y = floorY - usableH * 0.52;
    } else if (isHero) {
      const side = idx % 2 === 1 ? 1 : -1;
      const tier = Math.ceil(idx / 2);
      x = cx + side * (r * 1.35 + tier * usableW * 0.095) + (rng() - 0.5) * 10;
      y = floorY - usableH * (0.48 - tier * 0.06) + (rng() - 0.5) * 10;
    } else {
      const spread = (rng() - 0.5) * 2; // -1..1
      // Triangular distribution favors central mound silhouette
      const moundX = spread * (0.48 + 0.44 * rng()) * (usableW * 0.48);
      x = cx + moundX;
      const hFrac = isBack ? 0.22 + rng() * 0.56 : 0.10 + rng() * 0.62;
      y = floorY - r - hFrac * usableH * (1 - Math.min(0.65, Math.abs(moundX) / (usableW * 0.55)));
    }

    return {
      item: it,
      rank: it.rank,
      r,
      x,
      y,
      layer,
      z: layer === 0 ? 0.24 + rng() * 0.16 : isHero ? 0.88 - idx * 0.025 : 0.55 + (r / rMaxCap) * 0.26,
      isHero,
      tilt: (rng() - 0.5) * 0.18,
    };
  });

  // 3. Fast deterministic iterative gravity + mound relaxation per layer
  const relaxLayer = (layerNodes, overlapFactor, iters) => {
    const m = layerNodes.length;
    if (!m) return;
    const baseGravity = 0.52;
    for (let step = 0; step < iters; step++) {
      const cool = 1 - step / (iters * 1.15);
      // Gravity + central mound containment + subtle Brazil-nut lift for giant orbs
      for (let i = 0; i < m; i++) {
        const a = layerNodes[i];
        const dxC = cx - a.x;
        // Stronger horizontal cohesion higher up -> smooth dome silhouette!
        const heightNorm = Math.max(0, Math.min(1, (floorY - a.y) / usableH));
        const centerPull = (0.012 + heightNorm * 0.026) * cool;
        a.x += dxC * centerPull;
        // Downward gravity; heroes float slightly higher on top of the granular bed
        const grav = a.isHero ? baseGravity * 0.46 : baseGravity * (0.85 + 0.35 * (1 - a.r / rMaxCap));
        a.y += grav * (0.65 + 0.55 * cool);
      }

      // Pairwise collision separation (O(m^2), ~300 nodes * 60 iters ≈ 2ms!)
      for (let i = 0; i < m; i++) {
        const a = layerNodes[i];
        for (let j = i + 1; j < m; j++) {
          const b = layerNodes[j];
          let dx = b.x - a.x;
          let dy = b.y - a.y;
          const minD = (a.r + b.r) * overlapFactor;
          const d2 = dx * dx + dy * dy;
          if (d2 < minD * minD) {
            const d = Math.sqrt(d2) || 0.001;
            const overlap = (minD - d) * 0.56;
            const nx = dx / d;
            const ny = dy / d;
            // Heavier (larger) orbs resist displacement more -> giants anchor the mound!
            const wA = b.r * b.r;
            const wB = a.r * a.r;
            const wSum = wA + wB || 1;
            a.x -= nx * overlap * (wA / wSum) * 2;
            a.y -= ny * overlap * (wA / wSum) * 2;
            b.x += nx * overlap * (wB / wSum) * 2;
            b.y += ny * overlap * (wB / wSum) * 2;
          }
        }
      }

      // Dish floor + wall bounds (subtle curved bowl bottom makes mound feel sculptural)
      for (let i = 0; i < m; i++) {
        const a = layerNodes[i];
        const minX = padX + a.r;
        const maxX = boxW - padX - a.r;
        if (a.x < minX) a.x = minX;
        else if (a.x > maxX) a.x = maxX;

        const normX = (a.x - cx) / Math.max(1, usableW * 0.5);
        const dishLift = Math.min(7, usableH * 0.04) * normX * normX;
        const localFloor = floorY - dishLift - a.r - (a.layer === 0 ? 5 : 0);
        if (a.y > localFloor) a.y = localFloor;
        const minY = padTop + a.r;
        if (a.y < minY) a.y = minY;
      }
    }
  };

  const frontNodes = nodes.filter((nd) => nd.layer === 1);
  const backNodes = nodes.filter((nd) => nd.layer === 0);
  relaxLayer(frontNodes, 0.965, 68);
  relaxLayer(backNodes, 0.92, 42);

  // Pull back layer gently behind the core silhouette so back spheres peek naturally through gaps & upper rim
  if (backNodes.length && frontNodes.length) {
    let minFrontY = floorY;
    for (const f of frontNodes) minFrontY = Math.min(minFrontY, f.y - f.r);
    const backCeiling = Math.max(padTop + 4, minFrontY - 3);
    for (const b of backNodes) {
      b.y = Math.max(backCeiling + b.r, Math.min(floorY - b.r - 4, b.y - 3));
    }
  }

  // Painter's order: back layer first (top-to-bottom), then front layer (small-to-hero + top-to-bottom)
  const ordered = [...backNodes, ...frontNodes].sort((a, b) => {
    if (a.layer !== b.layer) return a.layer - b.layer;
    if (a.isHero !== b.isHero) return a.isHero ? 1 : -1;
    return a.y - b.y || a.r - b.r;
  });

  return { spheres: ordered, floorY, boxW, boxH };
}

/**
 * Draws a single studio-lit 3D sphere using a 5-stage PBR-like Canvas 2D shader.
 */
function drawStudioOrb(ctx, x, y, r, baseHex, pal, opts = {}) {
  const {
    lifecycle = 'active',
    isBack = false,
    isHovered = false,
    rank = 999,
    fresh = 0,
    showLabel = true,
  } = opts;
  const isLight = Boolean(pal.isLight);
  const isGold = pal.theme === 'gold';

  let base = hexToRgb(baseHex);
  if (isBack) {
    // Atmospheric depth recess for rear-layer spheres
    const fogTarget = isLight ? [195, 186, 170] : [10, 15, 28];
    base = mixRgb(base, fogTarget, isLight ? 0.30 : 0.42);
  } else if (lifecycle === 'archived') {
    // Subtle satin archival patina (still rich & vibrant, slightly calmer chroma)
    const archTarget = isLight ? [168, 158, 142] : [30, 41, 59];
    base = mixRgb(base, archTarget, 0.14);
  } else if (lifecycle === 'deleted') {
    // Translucent smoked-glass ghost tone
    const delTarget = isLight ? [130, 140, 155] : [45, 58, 82];
    base = mixRgb(base, delTarget, 0.24);
  }

  const orbAlpha = isBack ? (isLight ? 0.86 : 0.78) : lifecycle === 'deleted' ? 0.84 : 1;

  ctx.save();
  // 1. Contact Drop Shadow / Ambient Occlusion
  if (r >= 3.2 && !isBack) {
    const shX = x + r * 0.14;
    const shY = y + r * 0.24;
    const shR = r * 1.08;
    const shGrad = ctx.createRadialGradient(shX, shY, r * 0.15, shX, shY, shR);
    shGrad.addColorStop(0, isLight ? 'rgba(28, 25, 23, 0.24)' : 'rgba(0, 0, 0, 0.52)');
    shGrad.addColorStop(0.7, isLight ? 'rgba(28, 25, 23, 0.08)' : 'rgba(0, 0, 0, 0.18)');
    shGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = shGrad;
    ctx.beginPath();
    ctx.arc(shX, shY, shR, 0, Math.PI * 2);
    ctx.fill();
  }

  // Hover Halo Ring (Interactive Mode)
  if (isHovered) {
    ctx.beginPath();
    ctx.arc(x, y, r + 3.5, 0, Math.PI * 2);
    ctx.strokeStyle = isLight ? 'rgba(15, 23, 42, 0.65)' : 'rgba(255, 255, 255, 0.88)';
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  // 2. Main 3D Spherical Diffuse + Subsurface + Fresnel Bounce Gradient
  const lx = x - r * 0.34;
  const ly = y - r * 0.36;
  const grad = ctx.createRadialGradient(lx, ly, Math.max(0.5, r * 0.06), x, y, r);

  const highlightRgb = isGold
    ? mixRgb(base, [255, 252, 224], 0.72)
    : mixRgb(base, [255, 255, 255], isBack ? 0.30 : 0.56);
  const midRgb = base;
  const deepRgb = mixRgb(base, isLight ? [26, 22, 20] : [5, 8, 16], isLight ? 0.38 : 0.54);
  const bounceRgb = mixRgb(base, isLight ? [255, 250, 240] : [200, 230, 255], isBack ? 0.08 : 0.24);
  const rimEdgeRgb = mixRgb(base, isLight ? [15, 23, 42] : [2, 5, 12], 0.58);

  grad.addColorStop(0.0, rgbStr(highlightRgb, orbAlpha));
  grad.addColorStop(0.32, rgbStr(midRgb, orbAlpha));
  grad.addColorStop(0.76, rgbStr(deepRgb, orbAlpha));
  grad.addColorStop(0.93, rgbStr(bounceRgb, orbAlpha));
  grad.addColorStop(1.0, rgbStr(rimEdgeRgb, orbAlpha));

  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = grad;
  ctx.fill();

  // Subtle etched ring for deleted ghost orbs (r >= 6)
  if (lifecycle === 'deleted' && !isBack && r >= 6) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(x, y, r - 0.8, 0, Math.PI * 2);
    ctx.setLineDash([2.5, 2.5]);
    ctx.strokeStyle = isLight ? 'rgba(255,255,255,0.55)' : 'rgba(226,232,240,0.42)';
    ctx.lineWidth = 0.9;
    ctx.stroke();
    ctx.restore();
  }

  // 3. Glossy Specular Catchlight Pill (Upper-Left)
  if (r >= 4.2) {
    ctx.save();
    ctx.translate(x - r * 0.32, y - r * 0.34);
    ctx.rotate(-0.62);
    const sx = r * 0.27;
    const sy = r * 0.145;
    const specA = isBack ? 0.24 : lifecycle === 'archived' ? 0.48 : lifecycle === 'deleted' ? 0.38 : 0.68;
    const spGrad = ctx.createRadialGradient(0, 0, 0.2, 0, 0, sx);
    spGrad.addColorStop(0, `rgba(255,255,255,${specA.toFixed(2)})`);
    spGrad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = spGrad;
    ctx.beginPath();
    ctx.ellipse(0, 0, sx, sy, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // 4. Bottom-Right Subtle Reflected Floor Bounce Arc
  if (r >= 9.5 && !isBack) {
    ctx.beginPath();
    ctx.arc(x, y, r * 0.84, 0.22 * Math.PI, 0.56 * Math.PI);
    ctx.strokeStyle = isGold ? 'rgba(254, 240, 138, 0.42)' : 'rgba(255, 255, 255, 0.28)';
    ctx.lineWidth = Math.max(1, r * 0.055);
    ctx.lineCap = 'round';
    ctx.stroke();
  }

  // 5. Crisp Hero Token Engraving on Giant Orbs
  if (showLabel && !isBack && r >= 18.5 && rank <= 6) {
    const tokTxt = fmtCompactNum(fresh);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = 'rgba(0, 0, 0, 0.58)';
    ctx.shadowBlur = 4;
    ctx.shadowOffsetY = 1;

    if (r >= 26.5) {
      const rankPx = Math.max(9.5, Math.min(11.5, Math.round(r * 0.31)));
      const valPx = Math.max(11.5, Math.min(15.5, Math.round(r * 0.42)));
      ctx.fillStyle = 'rgba(255, 255, 255, 0.88)';
      ctx.font = `bold ${rankPx}px ${MONO}`;
      ctx.fillText(`#${rank}`, x, y - valPx * 0.42);
      ctx.fillStyle = '#ffffff';
      ctx.font = `bold ${valPx}px ${FONT}`;
      ctx.fillText(tokTxt, x, y + rankPx * 0.52);
    } else {
      const valPx = Math.max(9.5, Math.min(12, Math.round(r * 0.48)));
      ctx.fillStyle = '#ffffff';
      ctx.font = `bold ${valPx}px ${FONT}`;
      ctx.fillText(tokTxt, x, y + 0.5);
    }
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
  }
  ctx.restore();
}

/**
 * Draws a tiny 3D glossy bullet orb (used in flagship legend rows to visually link to the mound).
 */
export function drawMiniOrbBullet(ctx, cx, cy, r, hexCol, pal, lifecycle = 'active') {
  drawStudioOrb(ctx, cx, cy, r, hexCol, pal, {
    lifecycle,
    isBack: false,
    showLabel: false,
  });
}

/**
 * Renders the full 2.5D / 3D Packed Sphere Mound onto any Canvas 2D context at (x, y, w, h).
 */
export function drawSpherePileStage(ctx, layout, pal, x, y, opts = {}) {
  const { spheres, floorY, boxW, boxH } = layout;
  const isLight = Boolean(pal.isLight);
  const hoverId = opts.hoverId || '';
  const showLabels = opts.showLabels !== false;
  const theme = pal.theme || (isLight ? 'light' : 'dark');

  ctx.save();
  ctx.translate(x, y);

  // Subtle recessed showcase stage backdrop & horizon glow
  if (opts.drawStagePlate !== false) {
    const r = 12;
    ctx.beginPath();
    ctx.moveTo(r, 0);
    ctx.arcTo(boxW, 0, boxW, boxH, r);
    ctx.arcTo(boxW, boxH, 0, boxH, r);
    ctx.arcTo(0, boxH, 0, 0, r);
    ctx.arcTo(0, 0, boxW, 0, r);
    ctx.closePath();

    const plateGrad = ctx.createLinearGradient(0, 0, 0, boxH);
    if (isLight) {
      plateGrad.addColorStop(0, 'rgba(235, 228, 214, 0.34)');
      plateGrad.addColorStop(0.75, 'rgba(226, 217, 200, 0.52)');
      plateGrad.addColorStop(1, 'rgba(214, 202, 182, 0.64)');
    } else if (theme === 'gold') {
      plateGrad.addColorStop(0, 'rgba(24, 18, 10, 0.56)');
      plateGrad.addColorStop(1, 'rgba(10, 8, 5, 0.84)');
    } else {
      plateGrad.addColorStop(0, 'rgba(15, 23, 42, 0.42)');
      plateGrad.addColorStop(1, 'rgba(5, 9, 18, 0.72)');
    }
    ctx.fillStyle = plateGrad;
    ctx.fill();
    ctx.strokeStyle = pal.hairline || (isLight ? 'rgba(15,23,42,0.08)' : 'rgba(148,163,184,0.14)');
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.clip();
  }

  // Elliptical ground contact shadow beneath the entire 3D mound
  const baseShadow = ctx.createRadialGradient(
    boxW * 0.5,
    floorY + 2,
    boxW * 0.08,
    boxW * 0.5,
    floorY + 2,
    boxW * 0.48
  );
  baseShadow.addColorStop(0, isLight ? 'rgba(40, 32, 22, 0.20)' : 'rgba(0, 0, 0, 0.54)');
  baseShadow.addColorStop(0.65, isLight ? 'rgba(40, 32, 22, 0.08)' : 'rgba(0, 0, 0, 0.20)');
  baseShadow.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.save();
  ctx.translate(boxW * 0.5, floorY + 1);
  ctx.scale(1, 0.19);
  ctx.fillStyle = baseShadow;
  ctx.beginPath();
  ctx.arc(0, 0, boxW * 0.48, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Draw all 3D spheres in painter's order (hovered sphere lifted last so ring never clips)
  let hoveredNode = null;
  for (let i = 0; i < spheres.length; i++) {
    const nd = spheres[i];
    if (hoverId && nd.item.id === hoverId) {
      hoveredNode = nd;
      continue;
    }
    const col = resolveSphereColor(nd.item, nd.rank - 1, theme);
    drawStudioOrb(ctx, nd.x, nd.y, nd.r, col, pal, {
      lifecycle: nd.item.lifecycle,
      isBack: nd.layer === 0,
      isHovered: false,
      rank: nd.rank,
      fresh: nd.item.fresh,
      showLabel: showLabels,
    });
  }

  if (hoveredNode) {
    const col = resolveSphereColor(hoveredNode.item, hoveredNode.rank - 1, theme);
    drawStudioOrb(ctx, hoveredNode.x, hoveredNode.y, hoveredNode.r * 1.12, col, pal, {
      lifecycle: hoveredNode.item.lifecycle,
      isBack: false,
      isHovered: true,
      rank: hoveredNode.rank,
      fresh: hoveredNode.item.fresh,
      showLabel: showLabels,
    });
  }

  ctx.restore();
}

/**
 * Hit-tests a pointer position (px, py) in local canvas CSS pixels against the packed spheres.
 * Checks front-most (last-drawn) spheres first for accurate 2.5D picking.
 */
export function hitTestSpherePile(layout, px, py) {
  const { spheres } = layout || {};
  if (!Array.isArray(spheres) || !spheres.length) return null;
  // Pass 1: exact radius hit in reverse painter order
  for (let i = spheres.length - 1; i >= 0; i--) {
    const nd = spheres[i];
    const dx = px - nd.x;
    const dy = py - nd.y;
    const hitR = Math.max(nd.r + 1.5, 5.5);
    if (dx * dx + dy * dy <= hitR * hitR) {
      return nd;
    }
  }
  return null;
}
