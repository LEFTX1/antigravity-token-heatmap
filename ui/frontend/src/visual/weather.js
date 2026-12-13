// Full-spectrum Weather Simulation & Live Location Weather Renderer (WMO 0..99)
// Supports both offline civil-time seasonal simulation and real-time city weather synced via Rust MCP tool.
const climate = [
  ['晴', '晴', '多云', '多云', '春雨', '春雨', '薄雾', '花雨'],
  ['晴', '晴', '晴', '多云', '多云', '阵雨', '阵雨', '晴'],
  ['晴', '晴', '晴', '多云', '秋雨', '落叶', '落叶', '薄雾'],
  ['晴', '晴', '多云', '阴', '小雪', '小雪', '薄雾', '晴'],
];
const south = /^(Australia\/|Pacific\/(Auckland|Fiji|Apia|Chatham)|America\/(Sao_Paulo|Argentina|Santiago|Montevideo|Lima)|Africa\/(Johannesburg|Windhoek|Harare))/;
const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
const mix = (a, b, u) => a + (b - a) * u;
const smooth = (x) => {
  x = Math.min(1, Math.max(0, x));
  return x * x * (3 - 2 * x);
};

const SIM_EFFECT = {
  晴: 'clear',
  多云: 'partly_cloudy',
  阴: 'overcast',
  薄雾: 'fog',
  春雨: 'rain_light',
  秋雨: 'rain_mod',
  阵雨: 'shower_mod',
  小雪: 'snow_light',
  花雨: 'petals',
  落叶: 'leaves',
};

function parseClockHour(isoStr, fallback) {
  if (!isoStr || typeof isoStr !== 'string') return fallback;
  const m = isoStr.match(/T(\d{2}):(\d{2})/);
  if (!m) return fallback;
  return Number(m[1]) + Number(m[2]) / 60;
}

function forecast(d, shift) {
  const m = (d.getMonth() + shift) % 12;
  const index = Math.floor(((m + 10) % 12) / 3);
  let seed = (d.getFullYear() * 372 + m * 31 + d.getDate()) * 8 + Math.floor(d.getHours() / 3);
  seed = Math.imul(seed ^ (seed >>> 16), 0x45d9f3b);
  seed = Math.imul(seed ^ (seed >>> 16), 0x45d9f3b);
  const kind = climate[index][(seed ^ (seed >>> 16)) & 7];
  const cover = ({ 晴: 0, 花雨: 0.09, 落叶: 0.18, 多云: 0.45, 薄雾: 0.61, 阴: 0.86 })[kind] ?? 0.81;
  return { season: '春夏秋冬'[index], kind, effect: SIM_EFFECT[kind] || 'clear', cover };
}

export function climateAt(d, region = zone, live = null) {
  if (live && live.mode === 'live' && live.current && live.location) {
    const cur = live.current;
    const loc = live.location;
    const offsetSec = Number.isFinite(Number(cur.utcOffsetSec)) ? Number(cur.utcOffsetSec) : -d.getTimezoneOffset() * 60;
    const localMs = d.getTime() + offsetSec * 1000;
    const ld = new Date(localMs);
    const hh = ld.getUTCHours(), mm = ld.getUTCMinutes(), ss = ld.getUTCSeconds();
    const clock = hh + mm / 60 + ss / 3600;
    const shift = Number(loc.lat || 0) < 0 ? 6 : 0;
    const monthIdx = (ld.getUTCMonth() + shift) % 12;
    const seasonIdx = Math.floor(((monthIdx + 10) % 12) / 3);
    const seasonChar = '春夏秋冬'[seasonIdx];

    const rise = parseClockHour(cur.sunrise, 6.2);
    const set = parseClockHour(cur.sunset, 18.0);
    const dayLen = Math.max(4, Math.min(20, set - rise));
    const noon = (rise + set) * 0.5;
    const phase = (clock - rise) / dayLen;
    const night = phase < 0 || phase > 1;
    const u = night ? ((clock - set + 24) % 24) / Math.max(4, 24 - dayLen) : phase;
    const cycle = Math.cos((Math.PI / 6) * (monthIdx - 5 + (ld.getUTCDate() - 21) / 30));
    const alt = Math.sin(Math.PI * Math.max(0, Math.min(1, u))) * (night ? 0.68 : 0.96 + 0.3 * cycle);
    const az = (1 - 2 * Math.max(0, Math.min(1, u))) * 1.2;
    const dir = [-Math.sin(az) * Math.cos(alt), Math.sin(alt), -Math.cos(az) * Math.cos(alt)];
    const elevation = night ? -alt : alt;
    const day = smooth((elevation + 0.16) / 0.44);
    const dusk = 1 - smooth(Math.abs(elevation) / 0.28);

    const eff = String(cur.effect || 'clear');
    const isStorm = eff === 'thunder' || eff === 'thunder_hail' || eff === 'shower_heavy' || eff === 'rain_heavy';
    const baseCover = Math.max(0, Math.min(1, Number(cur.cloudCover ?? 0) / 100));
    const cover = isStorm ? Math.max(0.88, baseCover) : eff === 'fog' || eff === 'rime_fog' ? Math.max(0.7, baseCover) : baseCover;
    const windKmh = Math.max(0, Number(cur.windKmh || 0));
    const windDir = Number(cur.windDir || 45);
    const tempC = Number(cur.tempC ?? 0);
    const hhStr = String(hh).padStart(2, '0');
    const mmStr = String(mm).padStart(2, '0');
    const period = dusk > 0.45 ? (clock < noon ? '晨' : '暮') : night ? '夜' : '日';
    const cityLabel = String(loc.name || loc.query || '已定位');
    const tempTxt = Number.isFinite(tempC) ? `${Math.round(tempC)}°C` : '';
    const label = `${cityLabel} · ${hhStr}:${mmStr}`;
    const kind = `${cur.kind || '晴'}${tempTxt ? ' ' + tempTxt : ''}`;
    const horizon = skyPalette({ day, dusk, cover, storm: isStorm })[2].map((c) => c / 255);
    return {
      day,
      dusk,
      dir,
      night,
      label,
      cover,
      horizon,
      season: seasonIdx,
      seasonChar,
      period,
      kind,
      rawKind: cur.kind || '晴',
      effect: eff,
      storm: isStorm,
      windKmh,
      windDir,
      tempC,
      isLive: true,
      events: [[eff, 1]],
    };
  }

  const shift = south.test(region) ? 6 : 0;
  const clock = d.getHours() + d.getMinutes() / 60 + d.getSeconds() / 3600;
  const cycle = Math.cos((Math.PI / 6) * (d.getMonth() + shift - 5 + (d.getDate() - 21) / 30));
  const length = 12 + 2.35 * cycle;
  const phase = (clock - 12) / length + 0.5;
  const night = phase < 0 || phase > 1;
  const u = night ? ((clock - 12 - length / 2 + 24) % 24) / (24 - length) : phase;
  const alt = Math.sin(Math.PI * u) * (night ? 0.68 : 1.01 + 0.32 * cycle);
  const az = (1 - 2 * u) * 1.2;
  const dir = [-Math.sin(az) * Math.cos(alt), Math.sin(alt), -Math.cos(az) * Math.cos(alt)];
  const elevation = night ? -alt : alt;
  const day = smooth((elevation + 0.17) / 0.46);
  const dusk = 1 - smooth(Math.abs(elevation) / 0.29);
  const now = forecast(d, shift);
  const last = forecast(new Date(+d - 10800000), shift);
  const q = smooth((clock % 3) * 10);
  const cover = mix(last.cover, now.cover, q);
  const period = dusk > 0.45 ? (clock < 12 ? '晨' : '暮') : night ? '夜' : '日';
  const label = d.toTimeString().slice(0, 5) + ' · ' + now.season + period;
  const horizon = skyPalette({ day, dusk, cover, storm: false })[2].map((c) => c / 255);
  return {
    day,
    dusk,
    dir,
    night,
    label,
    cover,
    horizon,
    season: '春夏秋冬'.indexOf(now.season),
    kind: q < 0.5 ? last.kind : now.kind,
    effect: q < 0.5 ? last.effect : now.effect,
    storm: false,
    windKmh: 12,
    windDir: 45,
    isLive: false,
    events: [
      [last.effect, 1 - q],
      [now.effect, q],
    ],
  };
}

export function skyPalette({ day, dusk, cover, storm = false }) {
  const night = [
    [3, 7, 20],
    [12, 25, 56],
    [49, 65, 99],
  ];
  const sun = [
    [34, 111, 203],
    [107, 184, 241],
    [212, 234, 248],
  ];
  const gold = [
    [46, 54, 107],
    [200, 122, 134],
    [255, 188, 122],
  ];
  const dim = storm ? 0.56 : 1;
  return night.map((v, i) =>
    v.map((n, j) => {
      const base = mix(mix(n, sun[i][j], day), gold[i][j], dusk * (storm ? 0.35 : 1));
      const grey = [109, 125, 148][j] * (0.1 + 0.9 * day) + (13 + 15 * day) * i;
      return Math.round(mix(base, grey * dim, cover * (storm ? 0.84 : 0.72)));
    })
  );
}

// Draw the disc in the same camera space as the skyline, only above its horizon.
export function disc(c, w, h, yaw, pitch, weather) {
  const {
    dir: [x, y, z],
    night,
    cover,
  } = weather;
  const sa = Math.sin(yaw), ca = Math.cos(yaw), sp = Math.sin(pitch), cp = Math.cos(pitch);
  const axis = -sa * x - ca * z, depth = axis * cp - y * sp;
  if (depth < 0.035) return;
  const px = w * 0.5 + (h * 1.02 * (ca * x - sa * z)) / depth;
  const py = h * (0.5 - (1.02 * (cp * y + sp * axis)) / depth);
  const r = h * (night ? 0.023 : 0.03);
  if (px < -8 * r || px > w + 8 * r || py < -8 * r || py > h + 8 * r) return;
  c.save();
  c.beginPath();
  c.rect(0, 0, w, Math.max(0, h * (0.5 - (1.02 * sp) / cp)));
  c.clip();
  c.globalAlpha *= smooth(y / 0.04) * (1 - smooth(cover));
  const g = c.createRadialGradient(px, py, 0, px, py, 8 * r);
  const rgb = night ? '158,214,255' : '255,214,137';
  for (const [s, a] of [
    [0, 0.92],
    [0.16, 0.65],
    [0.42, 0.24],
    [1, 0],
  ]) {
    g.addColorStop(s, 'rgba(' + rgb + ',' + a + ')');
  }
  c.fillStyle = g;
  c.fillRect(px - r * 8, py - r * 8, 16 * r, 16 * r);
  c.fillStyle = night ? '#e4f7ff' : '#fffde7';
  c.beginPath();
  c.arc(px, py, r, 0, Math.PI * 2);
  c.fill();
  c.restore();
}

// Deterministic forked lightning bolt generator
function drawLightning(c, w, h, t, strength) {
  const slot = Math.floor(t / 5.4);
  const phase = (t % 5.4) / 5.4;
  // Trigger brief double-flicker flash on ~60% of slots
  const hash = Math.sin(slot * 127.1 + 31.7) * 43758.5453;
  const frac = hash - Math.floor(hash);
  if (frac < 0.35) return;
  let flash = 0;
  if (phase < 0.032) flash = 1 - phase / 0.032;
  else if (phase > 0.048 && phase < 0.088) flash = 0.72 * (1 - (phase - 0.048) / 0.04);
  if (flash <= 0.02) return;

  // Brief atmospheric sky illumination
  c.save();
  c.fillStyle = `rgba(218,236,255,${(flash * 0.28 * strength).toFixed(3)})`;
  c.fillRect(0, 0, w, h);

  // Forked bolt geometry seeded by slot
  const bx0 = w * (0.14 + ((slot * 0.37 + frac) % 0.72));
  let x = bx0, y = 0;
  const segs = 11;
  const pts = [[x, y]];
  for (let i = 1; i <= segs; i++) {
    const s = Math.sin(slot * 19.3 + i * 7.7) * 28;
    x += s;
    y = (i / segs) * h * 0.64;
    pts.push([x, y]);
  }
  // Outer glow + bright core
  c.lineCap = 'round';
  c.lineJoin = 'round';
  c.strokeStyle = `rgba(147,210,255,${(flash * 0.55 * strength).toFixed(3)})`;
  c.lineWidth = 6;
  c.beginPath();
  pts.forEach(([px, py], i) => (i ? c.lineTo(px, py) : c.moveTo(px, py)));
  c.stroke();

  c.strokeStyle = `rgba(248,252,255,${(flash * 0.96 * strength).toFixed(3)})`;
  c.lineWidth = 1.9;
  c.stroke();

  // Secondary fork branch
  const bi = 4;
  let fx = pts[bi][0], fy = pts[bi][1];
  c.lineWidth = 1.2;
  c.beginPath();
  c.moveTo(fx, fy);
  for (let k = 1; k <= 4; k++) {
    fx += (frac > 0.65 ? 1 : -1) * (14 + k * 5);
    fy += h * 0.045;
    c.lineTo(fx, fy);
  }
  c.stroke();
  c.restore();
}

export function precipitation(c, w, h, t, weather, alt, flat) {
  const strength = 1 - smooth((alt - 1450) / 2150);
  const { canvas } = c;
  const activeEvents = (weather.events || []).filter(([, a]) => a > 0.01);
  const hasVisibleEffect =
    flat ||
    activeEvents.some(([eff]) => eff !== 'clear' || (weather.day > 0.48 && weather.cover < 0.22));
  if (!strength || !hasVisibleEffect) {
    if (canvas.width) canvas.width = 0;
    return;
  }
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
  c.clearRect(0, 0, w, h);
  if (flat) {
    c.fillStyle = 'rgba(5,15,53,' + (0.38 * (1 - weather.day) * strength) + ')';
    c.fillRect(0, 0, w, h);
  }

  const windFactor = Math.min(2.6, Math.max(0.45, Number(weather.windKmh || 12) / 14));
  const windSign = Math.cos(((Number(weather.windDir || 45) - 90) * Math.PI) / 180) >= 0 ? -1 : 1;

  for (const [rawKind, weight] of activeEvents) {
    if (!weight) continue;
    const eff = SIM_EFFECT[rawKind] || rawKind;
    c.save();
    c.globalAlpha = strength * weight;

    // 1. Clear sunny sunbeams (subtle atmospheric god-rays in daytime)
    if (eff === 'clear') {
      if (weather.day > 0.48 && weather.cover < 0.25 && alt < 1800) {
        const g = c.createLinearGradient(w * 0.15, 0, w * 0.55, h * 0.85);
        g.addColorStop(0, 'rgba(255,248,214,0.09)');
        g.addColorStop(0.55, 'rgba(255,244,200,0.03)');
        g.addColorStop(1, 'rgba(255,244,200,0)');
        c.fillStyle = g;
        for (let i = 0; i < 3; i++) {
          const sx = w * (0.12 + i * 0.24) + Math.sin(t * 0.18 + i) * 18;
          c.beginPath();
          c.moveTo(sx, 0);
          c.lineTo(sx + w * 0.09, 0);
          c.lineTo(sx + w * 0.26, h);
          c.lineTo(sx + w * 0.10, h);
          c.closePath();
          c.fill();
        }
      }
      c.restore();
      continue;
    }

    // 2. Clouds / Overcast soft drifting atmospheric wisps
    if (eff === 'few_clouds' || eff === 'partly_cloudy' || eff === 'overcast') {
      const count = eff === 'overcast' ? 9 : eff === 'partly_cloudy' ? 5 : 3;
      const baseA = (eff === 'overcast' ? 0.11 : eff === 'partly_cloudy' ? 0.065 : 0.04) * (0.35 + 0.65 * weather.day);
      for (let i = 0; i < count; i++) {
        const speed = (0.008 + (i % 3) * 0.004) * windFactor;
        const cx = (((i * 0.29 + t * speed * windSign + 10) % 1.35) - 0.175) * w;
        const cy = h * (0.10 + (i % 4) * 0.085);
        const rx = w * (0.14 + (i % 3) * 0.07);
        const ry = h * (0.042 + (i % 2) * 0.02);
        const cg = c.createRadialGradient(cx, cy, 4, cx, cy, rx);
        const col = weather.day > 0.35 ? '228,240,252' : '96,120,158';
        cg.addColorStop(0, `rgba(${col},${baseA.toFixed(3)})`);
        cg.addColorStop(1, `rgba(${col},0)`);
        c.fillStyle = cg;
        c.beginPath();
        c.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
        c.fill();
      }
      c.restore();
      continue;
    }

    // 3. Fog & Freezing Fog (drifting horizontal mist strata + frost glints for rime_fog)
    if (eff === 'fog' || eff === 'rime_fog') {
      const layers = 5;
      const col = eff === 'rime_fog' ? '210,235,255' : weather.day > 0.35 ? '216,228,240' : '116,138,168';
      for (let i = 0; i < layers; i++) {
        const drift = Math.sin(t * (0.14 + i * 0.05) + i * 1.9) * w * 0.12;
        const y0 = h * (0.36 + i * 0.13);
        const bandH = h * (0.28 + (i % 2) * 0.12);
        const fg = c.createLinearGradient(0, y0 - bandH * 0.5, 0, y0 + bandH * 0.5);
        const a = (0.12 + (i / layers) * 0.13) * (0.45 + 0.55 * weather.day);
        fg.addColorStop(0, `rgba(${col},0)`);
        fg.addColorStop(0.5, `rgba(${col},${a.toFixed(3)})`);
        fg.addColorStop(1, `rgba(${col},0)`);
        c.fillStyle = fg;
        c.fillRect(-w * 0.1 + drift, y0 - bandH * 0.5, w * 1.2, bandH);
      }
      if (eff === 'rime_fog') {
        c.fillStyle = '#e0f7ff';
        for (let i = 0; i < 42; i++) {
          const x = ((i * 0.713 + t * 0.015 * windSign + 5) % 1) * w;
          const y = ((i * 0.419 + Math.sin(t * 0.5 + i) * 0.03 + 2) % 1) * h;
          c.globalAlpha = strength * weight * (0.25 + 0.5 * Math.abs(Math.sin(t * 2.2 + i * 3)));
          c.fillRect(x, y, 1.8, 1.8);
        }
      }
      c.restore();
      continue;
    }

    // 4. Rain, Drizzle, Showers, Freezing Rain & Thunderstorms
    const isThunder = eff === 'thunder' || eff === 'thunder_hail';
    const isRain =
      isThunder ||
      eff.startsWith('rain_') ||
      eff.startsWith('shower_') ||
      eff.startsWith('drizzle') ||
      eff === 'freezing_drizzle' ||
      eff === 'freezing_rain';
    if (isRain) {
      // Storm darkening / mist veil
      if (isThunder || eff === 'rain_heavy' || eff === 'shower_heavy') {
        c.fillStyle = `rgba(8,18,36,${(isThunder ? 0.22 : 0.12) * strength * weight})`;
        c.fillRect(0, 0, w, h);
      }
      if (isThunder) drawLightning(c, w, h, t, strength * weight);

      const isDrizzle = eff.startsWith('drizzle') || eff === 'freezing_drizzle';
      const isHeavy = isThunder || eff === 'rain_heavy' || eff === 'shower_heavy';
      const isMod = eff === 'rain_mod' || eff === 'shower_mod' || eff === 'freezing_rain' || eff === 'drizzle_heavy';
      const count = isHeavy ? 230 : isMod ? 145 : isDrizzle ? 110 : 88;
      const spd = isHeavy ? 1.18 : isMod ? 0.92 : isDrizzle ? 0.52 : 0.76;
      const lenBase = isHeavy ? 15 : isMod ? 11.5 : isDrizzle ? 6 : 9;
      const slant = windSign * (0.14 + 0.14 * windFactor) * (eff.startsWith('shower') ? 1 + 0.25 * Math.sin(t * 1.4) : 1);
      c.strokeStyle = eff === 'freezing_rain' || eff === 'freezing_drizzle' ? '#d8f4ff' : '#bfeaff';

      for (let j = 0; j < 3; j++) {
        c.globalAlpha = strength * weight * (isDrizzle ? 0.18 : isHeavy ? 0.30 : 0.24) * (1 + j * 0.35);
        c.lineWidth = isDrizzle ? 0.8 : 0.95 + j * 0.32;
        c.beginPath();
        const k = 1 + j * 0.45;
        for (let i = j; i < count; i += 3) {
          const y = ((i * 0.32811 + t * k * spd) % 1) * (h + 36) - 18;
          const x = ((i * 0.75488 + 4 + (y * slant) / Math.max(1, w)) % 1) * (w + 30) - 15;
          c.moveTo(x, y);
          c.lineTo(x + slant * lenBase * k, y + lenBase * k);
        }
        c.stroke();
      }

      // Ground splash ripples at street/city altitude
      if (alt < 120 && !isDrizzle) {
        const splashes = isHeavy ? 24 : isMod ? 14 : 8;
        c.strokeStyle = 'rgba(206,238,255,0.42)';
        c.lineWidth = 0.9;
        for (let i = 0; i < splashes; i++) {
          const p = (t * 2.4 + i * 0.37) % 1;
          const sx = ((i * 0.61803 + Math.floor(t * 2.4 + i * 0.37) * 0.23) % 1) * w;
          const sy = h * (0.81 + ((i * 0.29) % 0.15));
          c.globalAlpha = strength * weight * (1 - p) * 0.45;
          c.beginPath();
          c.ellipse(sx, sy, 2 + p * 8, 0.8 + p * 2.2, 0, 0, Math.PI * 2);
          c.stroke();
        }
      }

      // Hailstones for thunder_hail (WMO 96/99)
      if (eff === 'thunder_hail') {
        c.fillStyle = '#eefaff';
        c.globalAlpha = strength * weight * 0.88;
        for (let i = 0; i < 42; i++) {
          const y = ((i * 0.271 + t * 1.45) % 1) * (h + 24) - 12;
          const x = ((i * 0.819 + 4 + (y * slant * 0.7) / Math.max(1, w)) % 1) * w;
          const r = 2 + (i % 3) * 0.95;
          c.beginPath();
          c.arc(x, y, r, 0, Math.PI * 2);
          c.fill();
        }
      }

      // Freezing rain icy glint flecks
      if (eff === 'freezing_rain') {
        c.fillStyle = '#e8faff';
        c.globalAlpha = strength * weight * 0.72;
        for (let i = 0; i < 28; i++) {
          const y = ((i * 0.417 + t * 0.78) % 1) * h;
          const x = ((i * 0.631 + 4 + (y * slant) / Math.max(1, w)) % 1) * w;
          c.fillRect(x, y, 2.2, 2.2);
        }
      }
      c.restore();
      continue;
    }

    // 5. Snow (Light / Moderate / Heavy Blizzard) & Ice Pellets
    const isSnow = eff.startsWith('snow_') || eff === 'ice_pellets';
    if (isSnow) {
      const isPellets = eff === 'ice_pellets';
      const isHeavy = eff === 'snow_heavy';
      const isMod = eff === 'snow_mod';
      const n = isPellets ? 95 : isHeavy ? 210 : isMod ? 135 : 85;
      const spd = isPellets ? 0.56 : isHeavy ? 0.16 : isMod ? 0.115 : 0.085;
      c.fillStyle = isPellets ? '#e2f4ff' : '#f4fbff';

      for (let j = 0; j < 3; j++) {
        c.globalAlpha = strength * weight * (isPellets ? 0.58 : 0.42) * (1 + j * 0.28);
        c.beginPath();
        const k = 1 + j * 0.46;
        for (let i = j; i < n; i += 3) {
          const phase = i * 2.39996;
          const y = ((i * 0.32811 + t * k * spd) % 1) * (h + 32) - 16;
          const driftX = isPellets
            ? (y * windSign * 0.18 * windFactor) / Math.max(1, w)
            : (t * 0.032 * windFactor * windSign * k) + (Math.sin(phase + t * (1.1 + j * 0.25)) * 28) / Math.max(1, w);
          const x = ((i * 0.75488 + 6 + driftX) % 1) * (w + 18) - 9;
          const rad = isPellets ? 1.3 + j * 0.55 : (1.05 + (i % 3) * 0.38) * k;
          c.moveTo(x + rad, y);
          c.arc(x, y, rad, 0, Math.PI * 2);
        }
        c.fill();
      }
      c.restore();
      continue;
    }

    // 6. Seasonal Poetic Petals & Autumn Leaves (offline simulation)
    const isLeaves = eff === 'leaves';
    c.fillStyle = isLeaves ? '#ffb245' : '#ffccde';
    const n = 36;
    for (let j = 0; j < 3; j++) {
      c.globalAlpha = strength * weight * 0.48 * (1 + j * 0.32);
      c.beginPath();
      const k = 1 + j * 0.42;
      for (let i = j; i < n; i += 3) {
        const phase = i * 2.39996;
        const y = ((i * 0.32811 + t * k * 0.088) % 1) * (h + 32) - 16;
        const x = ((i * 0.75488 + 2 + t * 0.038 * k + (Math.sin(phase + t) * 30) / Math.max(1, w)) % 1) * (w + 14) - 7;
        c.moveTo(x, y);
        c.ellipse(x, y, k * 2.8, k * 0.92, phase + t * 1.4, 0, Math.PI * 2);
      }
      c.fill();
    }
    c.restore();
  }
}
