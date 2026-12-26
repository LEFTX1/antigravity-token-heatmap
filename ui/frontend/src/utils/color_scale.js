// Continuous perceptual multi-stop heatmap color engine with segmented scale & granularity control

const PALETTES = {
  aurora: {
    dark: [
      [0.00, [15, 46, 58]], [0.22, [13, 92, 99]], [0.44, [14, 143, 107]],
      [0.66, [31, 199, 101]], [0.85, [110, 232, 62]], [1.00, [226, 249, 70]],
    ],
    light: [
      [0.00, [207, 250, 254]], [0.22, [110, 231, 183]], [0.45, [16, 185, 129]],
      [0.68, [4, 120, 87]], [0.86, [6, 78, 59]], [1.00, [2, 44, 34]],
    ],
  },
  ocean: {
    dark: [
      [0.00, [15, 32, 68]], [0.24, [18, 66, 128]], [0.48, [14, 116, 184]],
      [0.72, [56, 189, 248]], [0.88, [125, 211, 252]], [1.00, [224, 242, 254]],
    ],
    light: [
      [0.00, [219, 234, 254]], [0.25, [147, 197, 253]], [0.50, [59, 130, 246]],
      [0.75, [29, 78, 216]], [1.00, [23, 37, 84]],
    ],
  },
  amber: {
    dark: [
      [0.00, [56, 28, 18]], [0.25, [118, 46, 18]], [0.50, [194, 88, 14]],
      [0.75, [245, 158, 11]], [0.90, [252, 211, 77]], [1.00, [254, 249, 195]],
    ],
    light: [
      [0.00, [254, 243, 199]], [0.25, [252, 211, 77]], [0.50, [245, 158, 11]],
      [0.75, [194, 65, 12]], [1.00, [124, 45, 18]],
    ],
  },
  viridis: {
    dark: [
      [0.00, [68, 1, 84]], [0.25, [59, 82, 139]], [0.50, [33, 145, 140]],
      [0.75, [94, 201, 98]], [1.00, [253, 231, 37]],
    ],
    light: [
      [0.00, [240, 249, 33]], [0.25, [94, 201, 98]], [0.50, [33, 145, 140]],
      [0.75, [59, 82, 139]], [1.00, [68, 1, 84]],
    ],
  },
};

let _activePalette = 'aurora';
export function setHeatmapPalette(name) {
  _activePalette = PALETTES[name] ? name : 'aurora';
}
export function getHeatmapPalette() {
  return _activePalette;
}
function getStops(isLight) {
  const p = PALETTES[_activePalette] || PALETTES.aurora;
  return isLight ? p.light : p.dark;
}

function clamp01(x) {
  return x < 0 ? 0 : x > 1 ? 1 : x;
}

function mixChannel(a, b, f) {
  return Math.round(a + (b - a) * f);
}

function sampleStops(t, stops) {
  const u = clamp01(t);
  for (let i = 0; i < stops.length - 1; i++) {
    const [t0, c0] = stops[i];
    const [t1, c1] = stops[i + 1];
    if (u <= t1 || i === stops.length - 2) {
      const f = t1 > t0 ? (u - t0) / (t1 - t0) : 0;
      const r = mixChannel(c0[0], c1[0], f);
      const g = mixChannel(c0[1], c1[1], f);
      const b = mixChannel(c0[2], c1[2], f);
      return [r, g, b];
    }
  }
  return stops[stops.length - 1][1];
}

function relLuminance(r, g, b) {
  const lin = [r, g, b].map((c) => {
    const v = c / 255;
    return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2];
}

export function fmtScaleCompact(n) {
  const v = Number(n || 0);
  if (v <= 0) return '0';
  if (v >= 1_000_000_000) return `${(v / 1_000_000_000).toFixed(1)}B`;
  if (v >= 10_000_000) return `${Math.round(v / 1_000_000)}M`;
  if (v >= 1_000_000) {
    const m = v / 1_000_000;
    return `${Number(m.toFixed(1))}M`;
  }
  if (v >= 10_000) return `${Math.round(v / 1_000)}k`;
  if (v >= 1_000) return `${Number((v / 1_000).toFixed(1))}k`;
  return String(Math.round(v));
}

export function interpolatePalette(t, isLight = false) {
  const stops = getStops(isLight);
  const u = clamp01(t);
  const [r, g, b] = sampleStops(u, stops);
  const bg = `rgb(${r},${g},${b})`;
  const [br, bgG, bb] = isLight
    ? [Math.max(0, r - 28), Math.max(0, g - 28), Math.max(0, b - 24)]
    : [Math.min(255, r + 26), Math.min(255, g + 26), Math.min(255, b + 24)];
  const border = `rgb(${br},${bgG},${bb})`;
  const lum = relLuminance(r, g, b);
  const fg = lum > 0.34 ? '#042316' : '#ecfdf5';
  const glow = !isLight && u >= 0.80
    ? `0 0 ${Math.round(4 + (u - 0.80) * 48)}px rgba(${r},${g},${b},${(0.24 + (u - 0.80) * 1.4).toFixed(2)})`
    : '';
  return { t: u, r, g, b, bg, border, fg, glow };
}

export function getSpectrumCss(isLight = false) {
  const stops = getStops(isLight);
  const parts = stops.map(([pos, [r, g, b]]) => `rgb(${r},${g},${b}) ${Math.round(pos * 100)}%`);
  return `linear-gradient(90deg, ${parts.join(', ')})`;
}

/**
 * Build a continuous calibrated scale controlled smoothly by a 0..100 slider.
 * granularity = 0   -> low/mid contrast expanded (gamma ~0.30, rich dark/mid separation)
 * granularity = 50  -> balanced perceptual curve across entire range up to true peak (gamma ~0.50)
 * granularity = 100 -> high-output focus (gamma ~1.25 + headroom, separates top heavy days)
 */
export function buildContinuousScale(daysMap, metric = 'fresh', granularity = 50) {
  const gVal = Math.max(0, Math.min(100, Number(granularity ?? 50)));
  const vals = Object.values(daysMap || {})
    .map((d) => Number(d?.[metric] || 0))
    .filter((v) => v > 0)
    .sort((a, b) => a - b);

  const dataMin = vals.length ? vals[0] : (metric === 'calls' ? 10 : 100_000);
  const dataMax = vals.length ? vals[vals.length - 1] : (metric === 'calls' ? 1_500 : 25_000_000);

  // Anchor slightly below true minimum non-zero day so smallest active day differs clearly from 0
  const floorVal = Math.max(0, dataMin * 0.5);
  // Slider offset u in [-1, 1] adjusts power curve & ceiling headroom simultaneously
  const u = (gVal - 50) / 50;
  // Gamma smoothly spans [0.30 .. 0.50 .. 1.25] so everyday active days shine without being crushed by peak spikes
  const gamma = u < 0 ? 0.50 + u * 0.20 : 0.50 + u * 0.75;
  // Ceiling stays >= dataMax on >= 50 so peak days never collapse together; slight tightness down to 0.86*dataMax at 0
  const ceiling = Math.max(floorVal + 1, u < 0 ? dataMax * (1 + u * 0.14) : dataMax * (1 + u * 0.16));

  function ratioFor(val) {
    if (!val || val <= 0) return 0;
    const norm = clamp01((val - floorVal) / Math.max(1e-9, ceiling - floorVal));
    // Map active days into [0.04, 1.0] before power curve so tiniest active day stays distinctly visible
    return clamp01(0.03 + 0.97 * Math.pow(norm, gamma));
  }

  function valueForRatio(t) {
    const lin = clamp01((t - 0.03) / 0.97);
    const inv = Math.pow(lin, 1 / Math.max(0.05, gamma));
    return floorVal + inv * (ceiling - floorVal);
  }

  const tickPositions = [0.03, 0.25, 0.50, 0.75, 1.0];
  const ticks = tickPositions.map((pos) => {
    const v = pos <= 0.04 ? floorVal : valueForRatio(pos);
    return {
      pos,
      val: v,
      label: fmtScaleCompact(v),
    };
  });

  const modeLabel = gVal <= 30 ? '低区细辨' : gVal >= 70 ? '巅峰分层' : '全谱均衡';

  return {
    metric,
    granularity: gVal,
    gamma: Number(gamma.toFixed(2)),
    floorVal,
    dataMin,
    dataMax,
    ceiling,
    ticks,
    modeLabel,
    ratioFor,
    colorFor(val, isLight = false) {
      if (!val || val <= 0) return null;
      return interpolatePalette(ratioFor(val), isLight);
    },
  };
}
