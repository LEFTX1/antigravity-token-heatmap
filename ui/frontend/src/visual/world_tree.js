import {arboretum} from './arboretum.js';
import {ensureFigMesh} from '../bridge/lazy_assets.js';
import {scene,whenVisible,releaseCanvas} from './scene.js';
import {weatherRequest,searchLocalPlacesAsync} from './weather_query.js';
import {climateAt,precipitation} from './weather.js';
import {EARTH_LIMB_START,atmosphere,starsVisible,warmClouds,warmEarth,releaseAtmosphereCaches} from './atmosphere.js';
import { escapeHtml, fmtNum } from '../utils/format.js';
import { uiIcon } from './icons.js';

import {tokensToMeters,formatAltitude,LY,AU,UNIVERSE,pace,unpace,tokensAtHeight} from './growth.js';
export {tokensToMeters,formatAltitude} from './growth.js';

export const WORLD_TREE_MILESTONES = [
  { id: 'cat', label: '小猫', short: '小猫', meters: .32, stageTitle: '与小猫齐高', icon: '🐈' },
  { id: 'dog', label: '小狗', short: '小狗', meters: .62, stageTitle: '越过小狗头顶', icon: '🐕' },
  { id: 'pedestrian', label: '街景行人', short: '行人', meters: 1.75, stageTitle: '嫩芽初萌 · 并肩行人', icon: '🌱' },
  { id: 'house', label: '二层洋房', short: '房屋', meters: 9.2, stageTitle: '绿荫成盖 · 越过屋脊', icon: '🏠' },
  { id: 'skyline', label: '摩天大楼', short: '大楼', meters: 220, stageTitle: '参天巨木 · 俯瞰摩天楼群', icon: '🏙' },
  { id: 'burj', label: '哈利法塔', short: '巨塔', meters: 828, stageTitle: '擎天之柱 · 凌驾世界最高塔', icon: '🗼' },
  {id:'mist',label:'穿云',short:'穿云',meters:1800,icon:'☁'},
  { id: 'clouds', label: '云端珠峰', short: '航线', meters: 10800, stageTitle: '刺破云海 · 与民航珠峰比肩', icon: '☁' },
  { id:'air',label:'高层大气',short:'高层大气',meters:80000,icon:'🌎' },
  { id: 'iss', label: '空间站轨道', short: '近地太空', meters: 408000, stageTitle: '冲出大气 · 极光与空间站环绕', icon: '🛰' },
  {id:'earth',label:'地球直径',short:'地球',meters:12742000,icon:'🌎'},
  { id: 'cosmos', label: '月球与星海', short: '深空宇宙', meters: 450000000, stageTitle: '世界之树 · 扎根蔚蓝深入宇宙', icon: '🌌' },
  {id:'solar',label:'恒星系',short:'恒星系',meters:AU,icon:'☀'},
  {id:'stars',label:'星际空间',short:'星际',meters:LY,icon:'✧'},
  {id:'galaxy',label:'星系直径',short:'星系',meters:1e5*LY,icon:'✺'},
  {id:'cluster',label:'星系团',short:'星系团',meters:1e8*LY,icon:'✦'},
  {id:'universe',label:'可观测宇宙',short:'宇宙',meters:UNIVERSE,icon:'◉'},
  {id:'multiverse',label:'幻想尺度',short:'多宇宙',meters:2*UNIVERSE,icon:'◎'},
];

export function resolveAltitudeStage(meters) {
  const m = Number(meters || 0);
  if(!m)return {title:'等待第一次生长',badge:'种子',color:'#86efac'};
  if(m<1.5)return {title:m>=.62?'已长过小狗':m>=.32?'已长过小猫':'双叶初生',badge:'树苗',color:'#a3e635'};
  if (m < 3.5) return { title: m>=1.75?'与行人并肩 · 向屋檐生长':'向行人肩头生长', badge: '行人尺度', color: '#4ade80' };
  if (m < 28) return { title: '街区与屋顶', badge: '社区尺度', color: '#34d399' };
  if (m < 220) return { title: '穿行楼宇之间', badge: '城市尺度', color: '#2dd4bf' };
  if (m < 1800) return { title: '俯瞰城市天际线', badge: '摩天尺度', color: '#38bdf8' };
  if(m<10800)return {title:'穿过层云 · 云海之上',badge:'云端',color:'#9dd8fe'};
  if(m<EARTH_LIMB_START)return {title:'云海与航线',badge:'高空',color:'#a4daff'};
  if(m<35000)return {title:'俯瞰云海',badge:'平流层',color:'#a4daff'};
  if (m < 100000) return {title:'晨昏线上的地球弧光',badge:'高层大气',color:'#87dbff'};
  if (m < 2500000) return {title:'俯瞰地球 · 近地轨道',badge:'近地轨道',color:'#b5abff'};
  if (m < 450000000) return { title: '扎根蔚蓝 · 枝桠伸向地月系', badge: '行星际', color: '#c084fc' };
  if(m<AU)return {title:'越过月轨 · 地月同框',badge:'深空宇宙',color:'#f9a8d4'};
  if(m<LY)return {title:'行星沿枝桠公转',badge:'恒星系',color:'#fcd783'};
  if(m<1e5*LY)return {title:'群星在枝间点亮',badge:'星际空间',color:'#a5eaff'};
  if(m<1e8*LY)return {title:'旋臂横贯树冠',badge:'星系',color:'#c4adff'};
  if(m<UNIVERSE)return {title:'星系沿引力丝汇聚',badge:'星系团',color:'#70f3ef'};
  if(m<2*UNIVERSE)return {title:'宇宙网在枝间展开',badge:'可观测宇宙',color:'#99d9ff'};
  return {title:'星海之间 · 多重宇宙',badge:'多宇宙',color:'#ffc1e2'};
}

export function buildWorldTreeSeries(data) {
  const rawDays = data?.days;
  const rows = [];
  if (Array.isArray(rawDays)) {
    for (const d of rawDays) {
      if (!d || !d.date) continue;
      const fresh = Number(d.fresh ?? ((Number(d.input || 0) + Number(d.output || 0)) || 0));
      rows.push({ date: String(d.date), dayFresh: Math.max(0, fresh), calls: Number(d.calls || 0) });
    }
  } else if (rawDays && typeof rawDays === 'object') {
    for (const [dk, d] of Object.entries(rawDays)) {
      if (!dk || !d) continue;
      const fresh = Number(d.fresh ?? ((Number(d.input || 0) + Number(d.output || 0)) || 0));
      rows.push({ date: String(dk), dayFresh: Math.max(0, fresh), calls: Number(d.calls || 0) });
    }
  }
  rows.sort((a, b) => a.date.localeCompare(b.date));

  const activeRows = rows.filter((r) => r.dayFresh > 0 || r.calls > 0);
  const src = activeRows.length ? activeRows : rows;
  const series = [];
  let cumFresh = 0;
  let cumCalls = 0;
  for (let i = 0; i < src.length; i++) {
    cumFresh += src[i].dayFresh;
    cumCalls += src[i].calls;
    series.push({
      dayIdx: i + 1,
      date: src[i].date,
      dayFresh: src[i].dayFresh,
      cumFresh,
      cumCalls,
      meters: tokensToMeters(cumFresh),
    });
  }

  // Fallback if empty
  if (!series.length) {
    const fallbackTot = Math.max(0, Number(data?.summary?.totalFresh || 0));
    series.push({
      dayIdx: 1,
      date: data?.today || 'Day 1',
      dayFresh: fallbackTot,
      cumFresh: fallbackTot,
      cumCalls: Number(data?.summary?.totalCalls || 0),
      meters: tokensToMeters(fallbackTot),
    });
  }
  return series;
}

// Seeded PRNG for deterministic sky stars, city buildings, and tree branches
function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function smoothstep(edge0, edge1, x) {
  const t = clamp((x - edge0) / Math.max(1e-6, edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

const CITY_BLOCKS = (() => {
  const rng = mulberry32(884812);
  // Deterministic buildings placed on left & right of tree center (xNorm in 0..1, avoiding center 0.42..0.58)
  const blocks = [];
  const leftSlots = [0.03, 0.09, 0.15, 0.21, 0.28, 0.34, 0.39];
  const rightSlots = [0.61, 0.67, 0.74, 0.80, 0.86, 0.92, 0.96];
  const allSlots = [...leftSlots, ...rightSlots];
  for (let i = 0; i < allSlots.length; i++) {
    const xNorm = allSlots[i];
    const distCenter = Math.abs(xNorm - 0.5);
    // Heights from 26m residential up to 310m glass office towers
    const heightM = 28 + Math.pow(rng(), 1.35) * (distCenter > 0.25 ? 290 : 185);
    const widthM = 12 + rng() * 18;
    const style = i % 3; // 0: glass curtain, 1: tiered tower, 2: residential windows
    blocks.push({
      xNorm,
      heightM,
      widthM,
      style,
      hue: style === 0 ? '#1e3a5f' : style === 1 ? '#1e293b' : '#293548',
      litSeed: Math.floor(rng() * 10000),
      hasSpire: heightM > 140 && rng() > 0.4,
    });
  }
  return blocks;
})();

const CLOUD_PUFFS = (() => {
  const rng = mulberry32(35001);
  return Array.from({ length: 16 }, (_, i) => ({
    xNorm: (i / 15) * 1.1 - 0.05 + (rng() - 0.5) * 0.06,
    altM: 1800 + rng() * 4400,
    wRatio: 0.10 + rng() * 0.14,
    hRatio: 0.035 + rng() * 0.04,
    alpha: 0.34 + rng() * 0.42,
    drift: 0.004 + rng() * 0.008,
  }));
})();

function drawPark(ctx, W, H, groundY, camTopM, isLight) {
  const logTop = Math.log10(Math.max(1, camTopM));
    ctx.save();
    // Lush park grass strip + sidewalk cobblestone curb
    const grassG = ctx.createLinearGradient(0, groundY - 4, 0, H);
    if (isLight) {
      grassG.addColorStop(0, '#34a853');
      grassG.addColorStop(0.25, '#2d7a46');
      grassG.addColorStop(0.55, '#475569');
      grassG.addColorStop(1, '#334155');
    } else {
      grassG.addColorStop(0, '#14532d');
      grassG.addColorStop(0.28, '#0b2e1d');
      grassG.addColorStop(0.55, '#1e293b');
      grassG.addColorStop(1, '#0f172a');
    }
    ctx.fillStyle = grassG;
    ctx.fillRect(0, groundY, W, H - groundY);

    // Horizon grass highlight rim
    ctx.fillStyle = isLight ? 'rgba(134,239,172,0.55)' : 'rgba(52,211,153,0.32)';
    ctx.fillRect(0, groundY, W, 2);

    // Sidewalk paving dashes at street scale
    const streetVis = 1 - smoothstep(1.6, 2.7, logTop);
    if (streetVis > 0.02) {
      ctx.fillStyle = isLight ? `rgba(226,232,240,${0.7 * streetVis})` : `rgba(148,163,184,${0.22 * streetVis})`;
      ctx.fillRect(0, groundY + 12, W, 14);
      ctx.strokeStyle = isLight ? `rgba(148,163,184,${0.45 * streetVis})` : `rgba(148,163,184,${0.18 * streetVis})`;
      ctx.lineWidth = 1;
      for (let x = 0; x < W; x += 36) {
        ctx.beginPath();
        ctx.moveTo(x, groundY + 12);
        ctx.lineTo(x - 6, groundY + 26);
        ctx.stroke();
      }
    }
    ctx.restore();
}

// ---------- Real-Scale Landmarks Renderer ----------
function drawLandmarks(ctx, W, H, groundY, skySpanPx, camTopM, isLight, timeSec) {
  const mToPx = (m) => (m / Math.max(0.5, camTopM)) * skySpanPx;
  const labels = [];
  const pushLabel = (x, y, text, sub, alpha, align = 'left') => {
    if (alpha < 0.18 || y < 44 || y > groundY - 4) return;
    labels.push({ x, y, text, sub, alpha, align });
  };

  // --- 2. Cumulus Cloud Deck (1,800m - 6,200m) ---
  const cloudVis = smoothstep(550, 2200, camTopM) * (1 - smoothstep(42000, 180000, camTopM));
  if (cloudVis > 0.02) {
    ctx.save();
    for (const cl of CLOUD_PUFFS) {
      const cy = groundY - mToPx(cl.altM);
      if (cy < -30 || cy > groundY - 8) continue;
      const driftX = ((cl.xNorm + timeSec * cl.drift * 0.12) % 1.18) - 0.09;
      const cx = driftX * W;
      const rw = cl.wRatio * W;
      const rh = Math.max(18, cl.hRatio * H * 1.65);
      ctx.globalAlpha = cl.alpha * cloudVis;
      const cg = ctx.createLinearGradient(cx, cy - rh, cx, cy + rh * 0.6);
      cg.addColorStop(0, isLight ? 'rgba(255,255,255,0.96)' : 'rgba(226,232,240,0.74)');
      cg.addColorStop(0.65, isLight ? 'rgba(226,232,240,0.75)' : 'rgba(148,163,184,0.36)');
      cg.addColorStop(1, isLight ? 'rgba(203,213,225,0.28)' : 'rgba(71,85,105,0.12)');
      ctx.fillStyle = cg;
      ctx.beginPath();
      ctx.arc(cx - rw * 0.24, cy + rh * 0.08, rh * 0.56, 0, Math.PI * 2);
      ctx.arc(cx - rw * 0.06, cy - rh * 0.12, rh * 0.72, 0, Math.PI * 2);
      ctx.arc(cx + rw * 0.14, cy - rh * 0.04, rh * 0.64, 0, Math.PI * 2);
      ctx.arc(cx + rw * 0.30, cy + rh * 0.12, rh * 0.48, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    const clY = groundY - mToPx(3400);
    if (clY > 56 && clY < groundY - 36) {
      pushLabel(W * 0.84, clY - 12, '积云层', '3.4 km', cloudVis * 0.9, 'center');
    }
  }

  // --- 4. City Skyline Buildings (28m - 310m) ---
  const cityVis = smoothstep(22, 68, camTopM) * (1 - smoothstep(1400, 4200, camTopM));
  if (cityVis > 0.02) {
    ctx.save();
    for (const b of CITY_BLOCKS) {
      const bh = mToPx(b.heightM);
      if (bh < 3 || bh > H * 1.9) continue;
      const bw = Math.max(10, Math.min(72, mToPx(b.widthM)));
      const bx = b.xNorm * W - bw / 2;
      const by = groundY - bh;
      const localA = cityVis * smoothstep(3, 12, bh);
      ctx.globalAlpha = localA;

      const bg = ctx.createLinearGradient(bx, by, bx + bw, groundY);
      if (isLight) {
        bg.addColorStop(0, '#94a3b8');
        bg.addColorStop(1, '#64748b');
      } else {
        bg.addColorStop(0, b.hue);
        bg.addColorStop(1, '#0f172a');
      }
      ctx.fillStyle = bg;
      ctx.fillRect(bx, by, bw, bh);
      ctx.strokeStyle = isLight ? 'rgba(255,255,255,0.45)' : 'rgba(148,163,184,0.26)';
      ctx.lineWidth = 1;
      ctx.strokeRect(bx, by, bw, bh);

      // Rooftop spire + red aviation warning light
      if (b.hasSpire && bh > 26) {
        const spH = Math.min(28, bh * 0.16);
        ctx.strokeStyle = isLight ? '#475569' : '#94a3b8';
        ctx.beginPath();
        ctx.moveTo(bx + bw / 2, by);
        ctx.lineTo(bx + bw / 2, by - spH);
        ctx.stroke();
        ctx.fillStyle = '#f87171';
        ctx.beginPath();
        ctx.arc(bx + bw / 2, by - spH, 1.8, 0, Math.PI * 2);
        ctx.fill();
      }

      // Illuminated windows grid
      if (bw >= 14 && bh >= 22) {
        const cols = Math.max(2, Math.min(6, Math.floor((bw - 4) / 6)));
        const rows = Math.max(3, Math.min(24, Math.floor((bh - 6) / 7)));
        const cellW = (bw - 6) / cols;
        const cellH = (bh - 8) / rows;
        for (let r = 0; r < rows; r++) {
          for (let c = 0; c < cols; c++) {
            const hsh = ((b.litSeed + r * 31 + c * 17) * 2654435761) >>> 24;
            if (hsh < 110) continue;
            ctx.fillStyle = isLight
              ? 'rgba(224,242,254,0.65)'
              : hsh > 210
                ? 'rgba(253,224,71,0.72)'
                : 'rgba(125,211,252,0.52)';
            ctx.fillRect(bx + 3 + c * cellW + 1, by + 4 + r * cellH + 1, Math.max(2, cellW - 2.2), Math.max(2, cellH - 2.6));
          }
        }
      }
    }
    ctx.restore();
    const skyRefY = groundY - mToPx(135);
    if (skyRefY > 48 && skyRefY < groundY - 24) {
      pushLabel(W * 0.21, skyRefY - 6, '摩天写字楼', '135m', cityVis, 'center');
    }
  }

  // --- 5. Iconic Supertall Towers: Oriental Pearl (468m) & Burj Khalifa (828m) ---
  const pearlH = mToPx(468);
  const pearlVis = smoothstep(14, 42, pearlH) * (1 - smoothstep(H * 1.15, H * 2.2, pearlH));
  if (pearlVis > 0.02) {
    const px = W * 0.27;
    ctx.save();
    ctx.globalAlpha = pearlVis;
    ctx.strokeStyle = isLight ? '#64748b' : '#94a3b8';
    ctx.lineWidth = Math.max(1.5, pearlH * 0.016);
    // Tripod legs & central column
    ctx.beginPath();
    ctx.moveTo(px - pearlH * 0.08, groundY);
    ctx.lineTo(px, groundY - pearlH * 0.30);
    ctx.lineTo(px + pearlH * 0.08, groundY);
    ctx.moveTo(px, groundY);
    ctx.lineTo(px, groundY - pearlH);
    ctx.stroke();
    // Three signature luminous spheres
    const drawSphere = (cy, r, col) => {
      const g = ctx.createRadialGradient(px - r * 0.3, cy - r * 0.3, r * 0.1, px, cy, r);
      g.addColorStop(0, '#fdf2f8');
      g.addColorStop(0.55, col);
      g.addColorStop(1, '#581c87');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(px, cy, Math.max(2.5, r), 0, Math.PI * 2);
      ctx.fill();
    };
    drawSphere(groundY - pearlH * 0.26, pearlH * 0.052, '#ec4899');
    drawSphere(groundY - pearlH * 0.62, pearlH * 0.040, '#f472b6');
    drawSphere(groundY - pearlH * 0.78, pearlH * 0.022, '#38bdf8');
    ctx.restore();
    pushLabel(px, groundY - pearlH - 6, '东方明珠', '468m', pearlVis, 'center');
  }

  const burjH = mToPx(828);
  const burjVis = smoothstep(16, 48, burjH) * (1 - smoothstep(H * 1.25, H * 2.3, burjH));
  if (burjVis > 0.02) {
    const bx = W * 0.76;
    ctx.save();
    ctx.globalAlpha = burjVis;
    const tiers = [
      [0.0, 0.24, 0.056],
      [0.24, 0.44, 0.042],
      [0.44, 0.64, 0.028],
      [0.64, 0.82, 0.016],
      [0.82, 1.0, 0.005],
    ];
    for (const [f0, f1, wF] of tiers) {
      const y0 = groundY - burjH * f1;
      const y1 = groundY - burjH * f0;
      const tw = Math.max(2, burjH * wF);
      const tg = ctx.createLinearGradient(bx - tw, y0, bx + tw, y0);
      tg.addColorStop(0, isLight ? '#cbd5e1' : '#334155');
      tg.addColorStop(0.5, isLight ? '#f8fafc' : '#94a3b8');
      tg.addColorStop(1, isLight ? '#64748b' : '#1e293b');
      ctx.fillStyle = tg;
      ctx.fillRect(bx - tw / 2, y0, tw, y1 - y0);
    }
    ctx.fillStyle = '#38bdf8';
    ctx.beginPath();
    ctx.arc(bx, groundY - burjH, 2.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    pushLabel(bx, groundY - burjH - 6, '哈利法塔', '828m', burjVis, 'center');
  }

  // --- 6. Cozy Two-Story Suburban House (9.2m) & Streetlamp (4.8m) ---
  const houseH = mToPx(9.2);
  const houseVis = smoothstep(9, 28, houseH) * (1 - smoothstep(H * 1.1, H * 2.2, houseH));
  if (houseVis > 0.02) {
    const hx = W * 0.72;
    const hw = houseH * 1.38;
    const bodyH = houseH * 0.66;
    const roofH = houseH * 0.34;
    const bx = hx - hw / 2;
    const by = groundY - bodyH;
    ctx.save();
    ctx.globalAlpha = houseVis;

    // House walls
    ctx.fillStyle = isLight ? '#f1f5f9' : '#334155';
    ctx.fillRect(bx, by, hw, bodyH);
    ctx.strokeStyle = isLight ? '#cbd5e1' : '#475569';
    ctx.lineWidth = 1.2;
    ctx.strokeRect(bx, by, hw, bodyH);

    // Chimney
    ctx.fillStyle = isLight ? '#94a3b8' : '#475569';
    ctx.fillRect(bx + hw * 0.72, groundY - houseH * 0.96, hw * 0.12, roofH * 0.75);

    // Warm pitched roof
    ctx.fillStyle = isLight ? '#dc6843' : '#9a3412';
    ctx.beginPath();
    ctx.moveTo(bx - hw * 0.08, by + 2);
    ctx.lineTo(hx, groundY - houseH);
    ctx.lineTo(bx + hw * 1.08, by + 2);
    ctx.closePath();
    ctx.fill();

    // Glowing windows & wooden door
    const winCol = isLight ? '#bae6fd' : '#fde047';
    ctx.fillStyle = winCol;
    const wW = hw * 0.18;
    const wH = bodyH * 0.24;
    ctx.fillRect(bx + hw * 0.14, by + bodyH * 0.16, wW, wH);
    ctx.fillRect(bx + hw * 0.68, by + bodyH * 0.16, wW, wH);
    ctx.fillRect(bx + hw * 0.14, by + bodyH * 0.56, wW, wH);
    // Door
    ctx.fillStyle = isLight ? '#92400e' : '#78350f';
    ctx.fillRect(bx + hw * 0.44, groundY - bodyH * 0.42, hw * 0.16, bodyH * 0.42);
    ctx.restore();
    pushLabel(hx, groundY - houseH - 6, '二层洋房', '9.2m', houseVis, 'center');
  }

  // Streetlamp (4.8m)
  const lampH = mToPx(4.8);
  const lampVis = smoothstep(10, 26, lampH) * (1 - smoothstep(H * 1.25, H * 2.1, lampH));
  if (lampVis > 0.02) {
    const lx = W * 0.24;
    ctx.save();
    ctx.globalAlpha = lampVis;
    ctx.strokeStyle = isLight ? '#475569' : '#94a3b8';
    ctx.lineWidth = Math.max(1.6, lampH * 0.035);
    ctx.beginPath();
    ctx.moveTo(lx, groundY);
    ctx.lineTo(lx, groundY - lampH);
    ctx.quadraticCurveTo(lx, groundY - lampH * 1.04, lx + lampH * 0.18, groundY - lampH * 0.96);
    ctx.stroke();
    // Warm light cone in dark mode
    if (!isLight) {
      const cone = ctx.createRadialGradient(lx + lampH * 0.18, groundY - lampH * 0.94, 2, lx + lampH * 0.18, groundY - lampH * 0.4, lampH * 0.72);
      cone.addColorStop(0, 'rgba(253,224,71,0.52)');
      cone.addColorStop(1, 'rgba(253,224,71,0)');
      ctx.fillStyle = cone;
      ctx.beginPath();
      ctx.moveTo(lx + lampH * 0.18, groundY - lampH * 0.94);
      ctx.lineTo(lx - lampH * 0.15, groundY);
      ctx.lineTo(lx + lampH * 0.52, groundY);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.arc(lx + lampH * 0.18, groundY - lampH * 0.94, Math.max(2, lampH * 0.04), 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    if (houseVis < 0.5) pushLabel(lx + 6, groundY - lampH - 6, '街道路灯', '4.8m', lampVis, 'center');
  }

  // --- 7. Pedestrian (1.75m) + Park Bench (0.9m) ---
  const pedH = mToPx(1.75);
  const pedVis = smoothstep(8, 22, pedH) * (1 - smoothstep(H * 0.95, H * 1.6, pedH));
  if (pedVis > 0.02) {
    const px = W * .5 + Math.min(W*.32,mToPx(1.48));
    ctx.save();
    ctx.globalAlpha = pedVis;
    const headR = Math.max(1.8, pedH * 0.11);
    const bodyCol = isLight ? '#0f172a' : '#e2e8f0';
    const coatCol = isLight ? '#0284c7' : '#38bdf8';
    // Soft ground shadow
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ctx.beginPath();
    ctx.ellipse(px, groundY + 1, pedH * 0.22, Math.max(1.5, pedH * 0.045), 0, 0, Math.PI * 2);
    ctx.fill();
    // Legs
    ctx.strokeStyle = bodyCol;
    ctx.lineWidth = Math.max(1.4, pedH * 0.075);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(px - pedH * 0.04, groundY - pedH * 0.42);
    ctx.lineTo(px - pedH * 0.10, groundY - 1);
    ctx.moveTo(px + pedH * 0.04, groundY - pedH * 0.42);
    ctx.lineTo(px + pedH * 0.10, groundY - 1);
    ctx.stroke();
    // Torso jacket
    ctx.fillStyle = coatCol;
    ctx.beginPath();
    ctx.roundRect(px - pedH * 0.11, groundY - pedH * 0.78, pedH * 0.22, pedH * 0.39, Math.max(2, pedH * 0.06));
    ctx.fill();
    // Head
    ctx.fillStyle = '#fde68a';
    ctx.beginPath();
    ctx.arc(px, groundY - pedH + headR, headR, 0, Math.PI * 2);
    ctx.fill();
    // Looking up gesture arm pointing toward the growing tree
    ctx.strokeStyle = coatCol;
    ctx.lineWidth = Math.max(1.3, pedH * 0.06);
    ctx.beginPath();
    ctx.moveTo(px + pedH * 0.09, groundY - pedH * 0.70);
    ctx.lineTo(px + pedH * 0.22, groundY - pedH * 0.84);
    ctx.stroke();
    ctx.restore();
    pushLabel(px, groundY - pedH - 8, '行人', '1.75m', pedVis, 'center');
  }

  // Canvas compatibility mode uses the same metres-to-pixels scale.
  if (camTopM<12) {
    for(const dog of [false,true]){
      const size=mToPx(dog?.62:.32);
      const x=W*.5+(dog?1:-1)*Math.min(W*.14,mToPx(dog?.67:.56));
      ctx.save();
      ctx.translate(x,groundY);ctx.scale((dog?-1:1)*size,size);
      const oval=(x,y,w,h,col)=>{
        ctx.fillStyle=col;ctx.beginPath();ctx.ellipse(x,y,w,h,0,0,Math.PI*2);ctx.fill();
      };
      const fur=dog?'#ffc783':'#f39139';
      ctx.globalAlpha=1-smoothstep(8,12,camTopM);
      ctx.strokeStyle=fur;ctx.lineWidth=.1;ctx.lineCap='round';
      ctx.beginPath();ctx.moveTo(-.09,-.12);ctx.quadraticCurveTo(-.39,-.13,-.42,-.4);ctx.stroke();
      oval(0,-.29,.25,.29,fur);oval(.056,-.25,.147,.23,'#fff0d3');
      if(!dog)for(const s of [-1,1]){
        ctx.fillStyle=fur;ctx.beginPath();ctx.moveTo(s*.27,-1);ctx.lineTo(s*.25,-.69);ctx.lineTo(0,-.73);ctx.fill();
      }
      oval(.04,dog?-.742:-.68,.29,.258,fur);
      if(dog)oval(-.21,-.66,.116,.195,'#884329');
      for(const s of [-1,1]){
        oval(.093+.11*s,-.717,.034,.042,'#291c32');
        oval(.117*s,-.045,.084,.045,'#fff2dc');
      }
      oval(.126,-.609,.054,.034,'#3f2433');
      ctx.restore();
    }
  }
  // Draw clean non-overlapping landmark pills
  ctx.save();
  ctx.font = '600 10.5px "Segoe UI", system-ui, sans-serif';
  const placed = [];
  for (const lb of labels) {
    const txt = `${lb.text} · ${lb.sub}`;
    const tw = ctx.measureText(txt).width + 14;
    const th = 18;
    const x = clamp(lb.align === 'center' ? lb.x - tw / 2 : lb.x, 12, W - tw - 12);
    const y = clamp(lb.y - th / 2, 46, groundY - th - 6);
    if (placed.some((p) => Math.abs(p.x - x) < (p.w + tw) * 0.5 && Math.abs(p.y - y) < 20)) continue;
    placed.push({ x, y, w: tw });

    ctx.globalAlpha = lb.alpha * 0.92;
    ctx.fillStyle = isLight && camTopM < 4000 ? 'rgba(255,255,255,0.82)' : 'rgba(8,14,26,0.74)';
    ctx.strokeStyle = isLight && camTopM < 4000 ? 'rgba(15,23,42,0.14)' : 'rgba(148,163,184,0.28)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(x, y, tw, th, 9);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = isLight && camTopM < 4000 ? '#0f172a' : '#e2e8f0';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(txt, x + 7, y + th / 2 + 0.5);
  }
  ctx.restore();
}

// Layered organic scalloped botanical foliage cloud (replaces bubbly circles with rich Painterly Ghibli-style tree crown!)
function drawOrganicCanopyLobe(ctx, cx, cy, rx, ry, seed, fillStyle) {
  const rng = mulberry32(seed);
  const bumps = 9;
  ctx.fillStyle = fillStyle;
  ctx.beginPath();
  for (let i = 0; i <= bumps * 2; i++) {
    const a = (i / (bumps * 2)) * Math.PI * 2;
    const isPeak = i % 2 === 0;
    const jitter = 0.88 + rng() * 0.24;
    const rMul = (isPeak ? 1.06 : 0.84) * jitter;
    const px = cx + Math.cos(a) * rx * rMul;
    const py = cy + Math.sin(a) * ry * rMul;
    if (i === 0) ctx.moveTo(px, py);
    else {
      const prevA = ((i - 1) / (bumps * 2)) * Math.PI * 2;
      const midA = (prevA + a) * 0.5;
      const cMul = (isPeak ? 1.04 : 0.94) * jitter;
      ctx.quadraticCurveTo(cx + Math.cos(midA) * rx * cMul, cy + Math.sin(midA) * ry * cMul, px, py);
    }
  }
  ctx.closePath();
  ctx.fill();
}

// ---------- Procedural Yggdrasil World Tree Renderer ----------
function drawWorldTree(ctx, W, H, groundY, treePx, treeMeters, isLight, timeSec) {
  const cx = W * 0.5;
  const logH = Math.log10(Math.max(0.25, treeMeters));
  const maturity = clamp((logH + 0.5) / 8.8, 0, 1);
  const spaceGlow = smoothstep(4.2, 6.2, logH);
  const effectiveH = Math.max(20, Math.min(groundY - 26, treePx));
  const crownY = groundY - effectiveH;
  const trunkBaseW = clamp(effectiveH * lerp(0.055, 0.115, Math.pow(maturity, 0.7)), 3.5, 40);
  const sway = Math.sin(timeSec * 1.1) * lerp(1.2, 3.4, 1 - spaceGlow);

  ctx.save();

  // Soft atmospheric halo behind canopy in stratosphere / outer space
  if (spaceGlow > 0.04 || maturity > 0.4) {
    const auraR = effectiveH * lerp(0.46, 0.74, spaceGlow);
    const auraG = ctx.createRadialGradient(cx, crownY + effectiveH * 0.28, 6, cx, crownY + effectiveH * 0.28, auraR);
    auraG.addColorStop(0, spaceGlow > 0.3 ? `rgba(52,211,153,${0.26 * spaceGlow + 0.06})` : 'rgba(52,211,153,0.10)');
    auraG.addColorStop(0.55, spaceGlow > 0.3 ? `rgba(99,102,241,${0.18 * spaceGlow})` : 'rgba(56,189,248,0.05)');
    auraG.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = auraG;
    ctx.beginPath();
    ctx.arc(cx, crownY + effectiveH * 0.28, auraR, 0, Math.PI * 2);
    ctx.fill();
  }

  // Sculpted buttress roots anchoring into soil / Planet Earth
  const rootSpan = trunkBaseW * lerp(1.6, 1.9, maturity);
  ctx.fillStyle = spaceGlow > 0.5 ? '#352238' : '#3e2723';
  ctx.beginPath();
  ctx.moveTo(cx - trunkBaseW * 0.55, groundY - effectiveH * 0.07);
  ctx.quadraticCurveTo(cx - trunkBaseW * 0.95, groundY - 1, cx - rootSpan, groundY + 4);
  ctx.lineTo(cx + rootSpan, groundY + 4);
  ctx.quadraticCurveTo(cx + trunkBaseW * 0.95, groundY - 1, cx + trunkBaseW * 0.55, groundY - effectiveH * 0.07);
  ctx.closePath();
  ctx.fill();

  // Recursive seeded branching skeleton (deterministic, zero jitter)
  const rng = mulberry32(10952026);
  const maxDepth = Math.max(2, Math.min(4, Math.floor(2 + maturity * 3.8)));
  const leafAnchors = [];

  const drawBranch = (x, y, len, angle, width, depth) => {
    const ex = x + Math.sin(angle) * len + sway * (depth * 0.14);
    const ey = y - Math.cos(angle) * len;
    const mx = (x + ex) * 0.5 + (rng() - 0.5) * len * 0.11;
    const my = (y + ey) * 0.5;

    const barkG = ctx.createLinearGradient(x - width, y, x + width, y);
    barkG.addColorStop(0, '#261714');
    barkG.addColorStop(0.42, spaceGlow > 0.5 ? '#614256' : '#704b3e');
    barkG.addColorStop(1, '#3b241e');
    ctx.strokeStyle = barkG;
    ctx.lineWidth = Math.max(1.2, width);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(mx, my, ex, ey);
    ctx.stroke();

    // Luminous emerald-cyan Token energy vein running up trunk & primary limbs
    if (width >= 2.2) {
      ctx.strokeStyle = spaceGlow > 0.45
        ? `rgba(110,231,183,${0.56 + 0.18 * Math.sin(timeSec * 2.2 + depth)})`
        : 'rgba(52,211,153,0.38)';
      ctx.lineWidth = Math.max(0.8, width * 0.16);
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(mx, my, ex, ey);
      ctx.stroke();
    }

    if (depth >= maxDepth - 1) {
      leafAnchors.push({ x: ex, y: ey, r: Math.max(8, len * lerp(0.54, 0.78, maturity)), depth, seed: Math.floor(rng() * 99999) });
    }
    if (depth >= maxDepth) return;

    const kids = depth === 0 ? 3 : 2;
    for (let k = 0; k < kids; k++) {
      const spread = depth === 0 ? lerp(0.50, 0.68, maturity) : lerp(0.42, 0.58, maturity);
      const frac = kids === 3 ? (k - 1) * spread : (k === 0 ? -1 : 1) * spread * 0.84;
      const nextAngle = angle + frac + (rng() - 0.5) * 0.15;
      const nextLen = len * (depth === 0 && k === 1 ? 0.76 : 0.66 + rng() * 0.10);
      drawBranch(ex, ey, nextLen, nextAngle, width * 0.62, depth + 1);
    }
  };

  const mainTrunkLen = effectiveH * lerp(0.43, 0.37, maturity);
  drawBranch(cx, groundY + 1, mainTrunkLen, 0, trunkBaseW, 0);

  // Cohesive architectural crown mass anchors (broad majestic Yggdrasil silhouette)
  const coreClusters = [
    { x: cx, y: crownY + effectiveH * 0.25, rx: effectiveH * lerp(0.28, 0.37, maturity), ry: effectiveH * lerp(0.18, 0.24, maturity), seed: 101 },
    { x: cx - effectiveH * 0.24, y: crownY + effectiveH * 0.35, rx: effectiveH * lerp(0.19, 0.27, maturity), ry: effectiveH * lerp(0.14, 0.19, maturity), seed: 202 },
    { x: cx + effectiveH * 0.24, y: crownY + effectiveH * 0.34, rx: effectiveH * lerp(0.19, 0.27, maturity), ry: effectiveH * lerp(0.14, 0.19, maturity), seed: 303 },
    { x: cx - effectiveH * 0.13, y: crownY + effectiveH * 0.17, rx: effectiveH * lerp(0.16, 0.22, maturity), ry: effectiveH * lerp(0.12, 0.16, maturity), seed: 404 },
    { x: cx + effectiveH * 0.13, y: crownY + effectiveH * 0.18, rx: effectiveH * lerp(0.16, 0.22, maturity), ry: effectiveH * lerp(0.12, 0.16, maturity), seed: 505 },
  ];

  // Pass 1: Deep lush forest underside shadow canopy (gives rich volume & grounds the crown)
  const darkCol = spaceGlow > 0.45 ? '#064e3b' : (isLight ? '#14532d' : '#053b2c');
  for (const cl of coreClusters) {
    drawOrganicCanopyLobe(ctx, cl.x, cl.y + cl.ry * 0.16, cl.rx * 1.04, cl.ry * 0.96, cl.seed, darkCol);
  }
  for (const lf of leafAnchors) {
    drawOrganicCanopyLobe(ctx, lf.x, lf.y + lf.r * 0.12, lf.r * 1.15, lf.r * 0.85, lf.seed, darkCol);
  }

  // Pass 2: Rich emerald / jade midtone botanical foliage tufts
  const midCol = spaceGlow > 0.45 ? '#0d9488' : (isLight ? '#16a34a' : '#059669');
  for (const cl of coreClusters) {
    drawOrganicCanopyLobe(ctx, cl.x, cl.y, cl.rx * 0.96, cl.ry * 0.88, cl.seed + 17, midCol);
  }
  for (const lf of leafAnchors) {
    drawOrganicCanopyLobe(ctx, lf.x, lf.y - lf.r * 0.04, lf.r * 1.02, lf.r * 0.76, lf.seed + 31, midCol);
  }

  // Pass 3: Sunlit / starlit upper rim foliage crown tufts
  const hiCol = spaceGlow > 0.45 ? '#34d399' : (isLight ? '#4ade80' : '#22c55e');
  for (const cl of coreClusters) {
    drawOrganicCanopyLobe(ctx, cl.x - cl.rx * 0.06, cl.y - cl.ry * 0.18, cl.rx * 0.72, cl.ry * 0.62, cl.seed + 43, hiCol);
  }
  for (let i = 0; i < leafAnchors.length; i += 2) {
    const lf = leafAnchors[i];
    drawOrganicCanopyLobe(ctx, lf.x - lf.r * 0.08, lf.y - lf.r * 0.18, lf.r * 0.68, lf.r * 0.50, lf.seed + 59, hiCol);
  }

  // Pass 4: Luminous token fruit blossoms & drifting cosmic stardust pollen
  const blossomRng = mulberry32(424242);
  const blossomCnt = Math.round(lerp(10, 58, maturity));
  for (let i = 0; i < blossomCnt; i++) {
    const cl = coreClusters[i % coreClusters.length];
    const a = blossomRng() * Math.PI * 2;
    const d = Math.sqrt(blossomRng());
    const bx = cl.x + Math.cos(a) * cl.rx * 0.84 * d;
    const by = cl.y + Math.sin(a) * cl.ry * 0.82 * d - cl.ry * 0.08;
    const br = 1.4 + blossomRng() * lerp(2.0, 3.2, maturity);
    ctx.fillStyle = spaceGlow > 0.4
      ? (i % 3 === 0 ? '#fef08a' : i % 3 === 1 ? '#f472b6' : '#67e8f9')
      : (i % 3 === 0 ? '#fef08a' : '#bbf7d0');
    ctx.globalAlpha = 0.72 + 0.25 * Math.sin(timeSec * 2 + i);
    ctx.beginPath();
    ctx.arc(bx, by, br, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  if(W<520){ctx.restore();return}
  // Crown apex dashed guide line + elevation badge
  const apexY = Math.max(26, crownY + effectiveH * 0.06);
  ctx.setLineDash([4, 4]);
  ctx.strokeStyle = spaceGlow > 0.4 ? 'rgba(110,231,183,0.52)' : isLight ? 'rgba(15,118,110,0.42)' : 'rgba(52,211,153,0.45)';
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.moveTo(cx + effectiveH * 0.22, apexY);
  ctx.lineTo(W - 14, apexY);
  ctx.stroke();
  ctx.setLineDash([]);

  const apexTxt = `▲ 树冠 ${formatAltitude(treeMeters)}`;
  ctx.font = '700 11px "Segoe UI", system-ui, sans-serif';
  const tw = ctx.measureText(apexTxt).width + 16;
  const pillX = Math.max(cx + 28, W - tw - 14);
  const pillY = Math.max(12, apexY - 22);
  ctx.fillStyle = isLight && spaceGlow < 0.35 ? 'rgba(15,118,110,0.92)' : 'rgba(6,78,59,0.88)';
  ctx.strokeStyle = 'rgba(52,211,153,0.68)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(pillX, pillY, tw, 20, 10);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#ecfdf5';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(apexTxt, pillX + 8, pillY + 10.5);

  ctx.restore();
}

// ---------- Section Markup ----------
export function renderWorldTreeSection(data, ctx = {}) {
  const series = buildWorldTreeSeries(data);
  const first = series[0];
  const last = series[series.length - 1];
  const st = resolveAltitudeStage(last.meters);
  const maxM = last.meters;

  const pillsHtml = WORLD_TREE_MILESTONES.filter(m=>m.meters<=maxM).map(m=>
    `<button type="button" class="wt-ms-pill is-reached" data-wt-ms="${m.id}" title="回看已达到的高度 · ${escapeHtml(m.label)} ${formatAltitude(m.meters)}"><span>${m.icon}</span><span>${escapeHtml(m.short)}</span></button>`
  ).join('');
  // Compute next milestone ETA based on recent 7-day average (#56)
  const nextMs = WORLD_TREE_MILESTONES.find((m) => m.meters > maxM) || null;
  let etaChip = '';
  if (nextMs) {
    const needTok = Math.max(0, tokensAtHeight(nextMs.meters) - last.cumFresh);
    const avg7 = Math.max(1, Number(data?.momentum?.cur7Fresh || 0) / 7 || Number(data?.summary?.avgDailyFresh || 1));
    const etaDays = needTok > 0 ? Math.ceil(needTok / avg7) : 0;
    if (needTok > 0 && etaDays < 9999) {
      etaChip = `<span class="sec-chip wt-eta-chip" title="按近 7 日日均净耗估算距下一高度里程碑「${escapeHtml(nextMs.label)}」">下一站 ${nextMs.icon}${escapeHtml(nextMs.short)} · 差 ${fmtNum(needTok)} (~${etaDays}天)</span>`;
    }
  }

  return `
    <section class="surface world-tree-sec" id="sec-world-tree" data-mod-id="sec-world-tree">
      <div class="section-head">
        <div class="sec-title-line">
          <h2 class="section-title">${uiIcon('worldTree', 17)} <span>算力世界树</span></h2>
          <span class="sec-chip accent" data-wt-stage-chip="1">${escapeHtml(st.badge)} · ${formatAltitude(last.meters)}</span>
          <span class="sec-chip" title="从 Antigravity 第一天 (${escapeHtml(first.date)}) 到今日 (${escapeHtml(last.date)}) 的累计净耗成长历程">${escapeHtml(first.date)} → ${escapeHtml(last.date)} · ${series.length} 天</span>
          ${etaChip}
        </div>
        <div class="head-controls wt-head-actions">
          <button type="button" class="btn primary wt-play-btn" data-wt-play="1" title="从 Antigravity 第一天演出成长全过程">${uiIcon('play', 12)} <span>演出成长</span></button>
          <button type="button" class="btn subtle wt-speed-btn" data-wt-speed="1" title="切换演出倍速">1×</button>
        </div>
      </div>

      <div class="world-tree-stage" data-wt-stage="1">
        <canvas aria-hidden="true" class="wt-atmosphere"></canvas>
        <canvas class="world-tree-canvas" tabindex="0" data-wt-canvas="1" aria-label="Antigravity 算力世界树成长动态画布：随累计 Token 从行人街景长至摩天大楼、云端与深空宇宙"></canvas>
        <canvas class="wt-weather" aria-hidden="true"></canvas>
        <button type="button" class="wt-local" data-wt-loc-btn="1" title="点击配置所在地区 · 实时同步当地天气"></button>
        <div class="wt-loc-pop" data-wt-loc-pop="1" hidden>
          <div class="wt-loc-head"><strong>地区与实时天气</strong><button type="button" class="wt-loc-close" data-wt-loc-close="1" aria-label="关闭">×</button></div>
          <form class="wt-loc-form" data-wt-loc-form="1">
            <input type="text" class="wt-loc-input" data-wt-loc-input="1" aria-label="城市或区县" autocomplete="off" placeholder="如 云南昆明、五华区、kunming" maxlength="48" />
            <button type="submit" class="wt-loc-go" data-wt-loc-go="1">同步</button>
          </form>
          <div class="wt-loc-meta" data-wt-loc-meta="1">未配置地区（当前为本地季节模拟）</div>
          <div class="wt-loc-cands" data-wt-loc-cands="1" aria-label="地区候选" hidden></div>
          <div class="wt-loc-foot">
            <button type="button" class="wt-loc-act" data-wt-loc-refresh="1">刷新实况</button>
            <button type="button" class="wt-loc-act" data-wt-loc-sim="1">恢复本地模拟</button>
          </div>
        </div>
        <div class="wt-dock">
          <button data-view="auto">环游</button><button data-view="street">街角</button><button data-view="crown">树冠</button><button data-view="reset">复位</button>
        </div>
        <div class="wt-help">拖动环绕 · 点击后滚轮缩放 · 右键平移 · WASD 飞行 · Q/E 升降</div>
        <div class="wt-hud-overlay" data-wt-hud="1">
          <div class="wt-hud-day" data-wt-hud-day="1">第 ${last.dayIdx} / ${series.length} 天 · ${escapeHtml(last.date)}</div>
          <div class="wt-hud-height" data-wt-hud-height="1">${formatAltitude(last.meters)}</div>
          <div class="wt-scale"></div><div class="wt-hud-title" data-wt-hud-title="1">${escapeHtml(st.title)}</div>
          <div class="wt-hud-meta" data-wt-hud-meta="1">累计净耗 <b>${fmtNum(last.cumFresh)}</b> · ${last.cumCalls.toLocaleString()} 次交互</div>
        </div>
      </div>

      <div class="wt-controls-bar">
        <div class="wt-scrubber-row">
          <span class="wt-scrub-end">${escapeHtml(first.date)}</span>
          <input type="range" class="wt-scrubber" data-wt-scrub="1" min="0" max="1000" value="1000" aria-label="世界树成长时间轴" />
          <span class="wt-scrub-end">${escapeHtml(last.date)}</span>
        </div>
        <div class="wt-ms-row">
          ${pillsHtml?'<span class="wt-ms-lbl">已达高度</span>':''}
          <div class="wt-ms-pills">${pillsHtml}</div>
          <button type="button" class="wt-today-btn" data-wt-today="1" style="display:none">回到今日</button>
        </div>
      </div>
    </section>
  `;
}

// ---------- Interactive Playback & Canvas Binding ----------
const _wtCleanup = new WeakMap();

export function bindWorldTreeCanvas(scope, data, { state, effectiveTheme, app } = {}, ready=false) {
  const root = scope || document;
  const sec = root.querySelector?.('#sec-world-tree') || (root.id === 'sec-world-tree' ? root : null);
  if (!sec) return;
  const prevClean = _wtCleanup.get(sec);
  if (prevClean) {
    prevClean();
    _wtCleanup.delete(sec);
  }

  let canvas = sec.querySelector('[data-wt-canvas="1"]');
  const stage = sec.querySelector('[data-wt-stage="1"]');
  if (!canvas || !stage) return;

  if(!ready){
    const init=()=>{
      _wtCleanup.delete(sec);
      ensureFigMesh(app).finally(()=>{
        if(sec.isConnected)bindWorldTreeCanvas(scope,data,{state,effectiveTheme,app},true);
      });
    };
    _wtCleanup.set(sec,whenVisible(stage,init,sec));
    return;
  }
  const series = buildWorldTreeSeries(data);
  const isLight = effectiveTheme === 'light';
  let engine;
  try { engine=arboretum(canvas,isLight); } catch(error){console.warn(error)}
  if(!engine && canvas.dataset.gl){
    const fresh=canvas.cloneNode(false);
    canvas.replaceWith(fresh);canvas=fresh;delete canvas.dataset.gl;
  }
  const fx=sec.querySelector('.wt-weather').getContext('2d'),clockBadge=sec.querySelector('.wt-local');
  const locPop=sec.querySelector('[data-wt-loc-pop="1"]'),locForm=sec.querySelector('[data-wt-loc-form="1"]');
  const locInput=sec.querySelector('[data-wt-loc-input="1"]'),locMeta=sec.querySelector('[data-wt-loc-meta="1"]');
  const locCands=sec.querySelector('[data-wt-loc-cands="1"]'),locGo=sec.querySelector('[data-wt-loc-go="1"]');
  const locRefresh=sec.querySelector('[data-wt-loc-refresh="1"]'),locSim=sec.querySelector('[data-wt-loc-sim="1"]');
  const locClose=sec.querySelector('[data-wt-loc-close="1"]');
  let weather,stamp,caption,liveWeather=state?.liveWeather||null,weatherTimer=0,locBusy=false;
  const savedLoc=data?.prefs?.weatherLocation||null;
  if(savedLoc?.name&&locInput&&!locInput.value)locInput.value=savedLoc.query||savedLoc.name;
  const background=sec.querySelector('.wt-atmosphere');
  const sky=background.getContext('2d',{alpha:false});
  const ctx=engine?null:canvas.getContext('2d');
  sec.classList.toggle('wt-flat',!engine);
  // Persistent state across partial updates
  let progress = typeof state?.wtProgress === 'number' ? clamp(state.wtProgress, 0, 1) : 1;
  let playing = false;
  let speed = Number(state?.wtSpeed || 1);
  let animClock = 0;

  const playBtn = sec.querySelector('[data-wt-play="1"]');
  const speedBtn = sec.querySelector('[data-wt-speed="1"]');
  const scrubEl = sec.querySelector('[data-wt-scrub="1"]');
  const todayBtn = sec.querySelector('[data-wt-today="1"]');
  const hudDay = sec.querySelector('[data-wt-hud-day="1"]');
  const hudHeight = sec.querySelector('[data-wt-hud-height="1"]');
  const hudTitle = sec.querySelector('[data-wt-hud-title="1"]');
  const hudMeta = sec.querySelector('[data-wt-hud-meta="1"]');
  const stageChip = sec.querySelector('[data-wt-stage-chip="1"]');

  // Store the real fractional day for refreshes. Allocate slider travel and
  // playback time by the same landmarks, including within the very first day.
  const last=series.at(-1);
  const seed=Math.min(600,Math.floor(last.cumFresh*.02),series[0].cumFresh);
  const startLog=pace(tokensToMeters(seed)),endLog=pace(last.meters);
  const duration=Math.max(5,endLog-startLog);
  let elapsed=0;
  function atHeight(meters){
    const l=Math.min(last.cumFresh,Math.max(seed,tokensAtHeight(meters)));
    let i=0,j=series.length-1;
    while(i<j){const mid=(i+j)>>1;if(series[mid].cumFresh<l)i=mid+1;else j=mid}
    const prev=series[i-1]?.cumFresh||0;
    return (i+clamp((l-prev)/Math.max(1,series[i].cumFresh-prev),0,1))/series.length;
  }
  function sampleAtProgress(p){
    if(p>=1)return last;
    const f=p*series.length,i=Math.max(0,Math.ceil(f)-1),u=f-i;
    const a=series[i-1],b=series[i];
    const fresh=Math.round(lerp(a?.cumFresh||0,b.cumFresh,u));
    const cumFresh=Math.min(last.cumFresh,Math.max(seed,fresh));
    const cumCalls=Math.max(cumFresh>0&&b.cumCalls?1:0,Math.round(lerp(a?.cumCalls||0,b.cumCalls,u)));
    return {dayIdx:i+1,date:b.date,cumFresh,cumCalls,meters:tokensToMeters(cumFresh),interpolated:u<.99999};
  }
  function playbackAt(p){
    if(p<=0)return 0;
    if(p>=1||endLog<=startLog)return 1;
    return clamp((pace(sampleAtProgress(p).meters)-startLog)/(endLog-startLog),0,1);
  }
  function dayAt(t){
    if(t<=0||t>=1)return clamp(t,0,1);
    return atHeight(unpace(lerp(startLog,endLog,t)));
  }
  const replaceText=(node,text)=>{if(node.textContent!==text)node.textContent=text};
  const milestones=[...sec.querySelectorAll('[data-wt-ms]')];
  const syncUi = (sample,activeMeters) => {
    const st=resolveAltitudeStage(activeMeters);
    replaceText(hudDay,`第 ${sample.dayIdx} / ${series.length} 天 · ${sample.date}${sample.interpolated?' · 回放插值':''}`);
    replaceText(hudHeight,formatAltitude(activeMeters));
    if(hudTitle.textContent!==st.title){hudTitle.textContent=st.title;hudTitle.style.color=st.color}
    replaceText(hudMeta,`累计净耗 ${fmtNum(sample.cumFresh)} · ${sample.cumCalls.toLocaleString()} 次交互`);
    replaceText(stageChip,`${st.badge} · ${formatAltitude(activeMeters)}`);
    const knob=playing?elapsed:playbackAt(progress);
    scrubEl.value=String(Math.round(knob*+scrubEl.max));
    scrubEl.setAttribute('aria-valuetext',sample.date+' · '+formatAltitude(activeMeters));
    todayBtn.style.display=progress<1?'':'none';
    playBtn.disabled=last.cumFresh<=seed;
    scrubEl.disabled=last.cumFresh<=seed;
    const playState=playing?'play':progress<.99?'resume':'start';
    if (playBtn && playBtn.dataset.playing!==playState) {
      playBtn.dataset.playing=playState;
      playBtn.innerHTML = playing
        ? `${uiIcon('pause', 12)} <span>暂停演出</span>`
        : `${uiIcon('play', 12)} <span>${progress < 0.99 ? '继续成长' : '演出成长'}</span>`;
    }
    if (speedBtn) replaceText(speedBtn,`${speed}×`);

    const current=WORLD_TREE_MILESTONES.filter(m=>activeMeters>=m.meters).at(-1);
    milestones.forEach(b=>b.classList.toggle('is-current',b.dataset.wtMs===current?.id));
  };

  let zoomStart=0;
  const cam={optics:1,yaw:.09,pitch:.31,dist:90,x:0,y:24,z:0};
  let mode='auto',drag=null,signature='',zoomTarget=null,zoomDistance=null;
  const keys=new Set();
  const scale=sec.querySelector('.wt-scale');
  const viewBtns=[...sec.querySelectorAll('[data-view]')];
  let hudTimer=0,lastHeight=1,skyTimer=0;
  let skyStamp,skyPitch,skyYaw,skyHeight,skyMode,skyEffect;
  const render=(w,h,dt,reduce)=>{
    if(playing){
      elapsed=Math.min(1,elapsed+dt*speed/duration);
      progress=state.wtProgress=dayAt(elapsed);
      if(elapsed>=1)playing=false;
    }
    if(!reduce)animClock+=dt;
    const sample=sampleAtProgress(progress);
    // Keep WebGL coordinates well conditioned even for light-year distances.
    const H=lastHeight=Math.min(sample.meters,1e9);
    const log=Math.log10(Math.max(1,H));
    if(playing&&engine&&H>2&&H<800&&last.meters>800)engine.warmClouds();
    if(!engine&&playing&&H>420&&H<11200&&last.meters>11200)warmEarth(performance.now()+1.2);
    if(!engine&&H<115&&last.meters>850)warmClouds(performance.now()+1.4);
    const high=smoothstep(2.1,3.5,log);
    const deep=smoothstep(5.5,8.1,log);
    hudTimer+=dt;
    const key=[playing?0:progress,playing,speed,mode].join('/');
    if(key!==signature||playing&&hudTimer>.084){
      signature=key;hudTimer=0;syncUi(sample,sample.meters);
      replaceText(scale,
        sample.meters>=2*UNIVERSE?'幻想尺度 · 以可观测宇宙为参照'
        :!engine?'兼容视图'
        :mode==='street'?(H<200?'街角近景 · 行人 1.75 m':'地面仰望 · 真实比例')
        :H<5?'猫 32 cm · 狗 62 cm · 人 1.75 m'
        :H<28?'行人 1.75 m · 飞鸟与街区风筝'
        :H<180?'低空飞鸟 · 彩绘风筝 & 热气球'
        :H<950?'热气球 · 观光飞艇 & 摩天楼群'
        :H<2800?'穿入积云层 1.8 km · 飞艇之上'
        :H<EARTH_LIMB_START?'民航双航线 · 云海之上'
        :H<18000?'高层云海 · 地球弧光'
        :H<90000?'地球弧光 · 火箭入轨弧'
        :H<600000?'极光幕帘 · 空间站 408 km · 卫星链'
        :H<3e7?'太空望远镜 · 俯瞰蔚蓝地球'
        :''
      );
      viewBtns.forEach(b=>b.setAttribute('aria-pressed',String(mode===b.dataset.view)));
    }
    const treeSize=H*(1-.18*smoothstep(90,650,H));
    const rootScale=H>4e6?lerp(1,.65,smoothstep(4e6,1e8,H)):1;
    const rootR=.16*treeSize*rootScale;
    if(mode==='auto'||mode==='reset'){
      cam.y=H*(.475-.023*high+.035*deep)+.68;cam.x=cam.z=0;
      cam.pitch=.16+.31*smoothstep(1,2,log)-.32*high-.07*smoothstep(4,4.9,log)
        -.203*smoothstep(2,2.55,log)*(1-smoothstep(2.7,3.55,log));
      cam.dist=(H*(1.48+.13*high+.19*deep)+.43)*Math.max(1,h/w*.94);
      // As the base disappears below the clouds, frame the exposed crown.
      const cloudView=smoothstep(2400,6000,H)*(1-smoothstep(7600,15200,H));
      cam.y+=.062*H*cloudView;
      cam.dist*=1-.127*cloudView;
      const pullBack=smoothstep(1.75,3.65,H);
      const groupDistance=Math.max(2.62,3.92*h/w);
      cam.dist=lerp(groupDistance,Math.max(groupDistance,cam.dist),pullBack);
      cam.y=lerp(1.56,cam.y,pullBack);
      cam.x=.43*(1-smoothstep(.92,1.87,w/h))*(1-pullBack);
      if(H<3.65)cam.yaw=.09*pullBack;
      cam.pitch=lerp(.105,cam.pitch,pullBack);
      if(!reduce&&mode==='auto')cam.yaw+=dt*.065*smoothstep(3.6,8,H);
    }else if(mode==='street'){
      const horizDist=Math.max(clamp(H*1.6+2,3,36),rootR*1.5+12);
      const ridgeClear=950*smoothstep(1500,8800,horizDist)*(1-smoothstep(9400,11000,horizDist));
      const eyeH=Math.max(1.75,ridgeClear,H>40000?H*.008:0);
      const lookY=Math.min(Math.max(1,H*.42+.68),eyeH+horizDist*.4);
      cam.pitch=-Math.atan2(lookY-eyeH,horizDist);
      cam.dist=horizDist/Math.cos(cam.pitch);
      cam.y=eyeH-Math.sin(cam.pitch)*cam.dist;
    }else if(mode==='crown'){
      cam.dist=Math.max(.65,H*1.02);cam.y=.7+H*.71;
    }
    // Dolly first, then increase focal length outside the crown. A fixed
    // near-eye envelope keeps scroll zoom from crossing the trunk.
    if(zoomTarget!==null){
      if(reduce || Math.abs(Math.log(zoomTarget/zoomDistance))<.0008)zoomDistance=zoomTarget;
      else zoomDistance*=Math.exp(Math.log(zoomTarget/zoomDistance)*(1-Math.exp(-dt*15)));
      const safe=Math.min(zoomStart,Math.max(.24,treeSize*.64));
      cam.dist=Math.max(safe,zoomDistance);
      cam.optics=cam.dist/zoomDistance;
    }
    if(keys.size){
      const n=(a,b)=>Number(keys.has(a))-Number(keys.has(b));
      const f=n('w','s'),r=n('d','a'),v=dt*Math.max(3,cam.dist*.62);
      cam.x+=v*(r*Math.cos(cam.yaw)-f*Math.sin(cam.yaw));
      cam.z-=v*(r*Math.sin(cam.yaw)+f*Math.cos(cam.yaw));
      cam.y+=v*n('e','q');
    }
    cam.y=Math.max(.96-Math.sin(cam.pitch)*cam.dist,cam.y);

    // Project the 3D root into the atmospheric backdrop using the same camera basis.
    const cp=Math.cos(cam.pitch),sp=Math.sin(cam.pitch),sa=Math.sin(cam.yaw),ca=Math.cos(cam.yaw);
    const axis=sa*cam.x+ca*cam.z;
    const z=Math.max(.01,cam.dist+cp*axis+sp*(cam.y-.68));
    const rootX=clamp(w*.5+h*1.02*(sa*cam.z-ca*cam.x)/z,-w,2*w);
    const rootY=clamp(h*(.5+1.02*((cam.y-.68)*cp-sp*axis)/z),-h,2*h);
    const eyeY=cam.y+cam.dist*Math.sin(cam.pitch);
    const groundSky=mode==='street'
      ?eyeY<2500
      :mode==='manual'&&eyeY<180&&cam.dist<Math.max(200,rootR*3);
    const gy=h*(.88-.114*high-.04*deep);
    const secNow=Math.floor(Date.now()/1000);
    if(stamp!==secNow){weather=climateAt(new Date(),undefined,liveWeather);stamp=secNow}
    const altitude=groundSky?Math.max(0,eyeY):sample.meters;
    cam.earthMix=engine && !groundSky ?
      smoothstep(2100,4200,eyeY)*(1-smoothstep(4e8,1e9,H)) : 0;
    const label=weather.isLive
      ? `📍 ${weather.label} · ${weather.kind}${altitude>=3600?' (实况)':''}`
      : `📍 ${weather.label}${altitude<3600?' · '+weather.kind+' (模拟)':' · 地面时间'}`;
    if(label!==caption){caption=label;clockBadge.textContent=label}
    if(altitude<3600)precipitation(fx,w,h,animClock,weather,altitude,!engine);
    else if(fx.canvas.width>1||fx.canvas.height>1)releaseCanvas(fx.canvas);
    const yawKey=cam.yaw, heightKey=altitude<850?0:altitude;
    const showStars=starsVisible(altitude,engine?cam.pitch:0,weather);
    // Use the foreground resolution for subpixel star cores; leave daylight at its original cost.
    const bw=showStars?canvas.width:w;
    const bh=showStars?canvas.height:h;
    const resized=background.width!==bw||background.height!==bh;
    if(resized){background.width=bw;background.height=bh;sky.setTransform(bw/w,0,0,bh/h,0,0)}
    skyTimer+=dt;
    if(zoomTarget!==zoomDistance||showStars||resized||skyStamp!==stamp||skyPitch!==cam.pitch||skyYaw!==yawKey||skyHeight!==heightKey||
       skyMode!==mode||skyEffect!==weather.effect||skyTimer>=(H>=4&&H<3e7?1/30:.066)){
      skyStamp=stamp;skyPitch=cam.pitch;skyYaw=yawKey;skyHeight=heightKey;
      skyMode=mode;skyEffect=weather.effect;skyTimer=0;
      sky.save();
      if(cam.optics!==1){
        sky.translate(w/2,h/2);sky.scale(cam.optics,cam.optics);sky.translate(-w/2,-h/2);
      }
      atmosphere(sky,w,h,altitude,engine?rootX:w/2,engine?rootY:gy,cam.yaw,animClock,weather,!engine,cam.pitch,cam.earthMix,H);
      sky.restore();
    }
    if(engine)engine.draw(cam,animClock,H,Math.log10(Math.max(1,sample.meters)),weather);
    else if (ctx) {
      ctx.clearRect(0,0,w,h);
      const top=Math.max(2.12,3.85*h/w,H*1.21);
      if(H<1800){
        drawLandmarks(ctx,w,h,gy,h*.82,top,isLight,animClock);
        drawPark(ctx,w,h,gy,top,isLight);
        if(H>1100){
          ctx.save();ctx.globalCompositeOperation='destination-out';
          ctx.fillStyle='rgba(0,0,0,'+smoothstep(1100,1800,H)+')';ctx.fillRect(0,0,w,h);ctx.restore();
        }
      }
      if(H>0&&H<1.5){
        const sprout=1-smoothstep(.42,1.5,H);
        ctx.save();ctx.globalAlpha=sprout;ctx.translate(w/2,gy);
        const stem=h*.82*H/top*.81;
        ctx.fillStyle='#74c442';ctx.fillRect(-2,-stem,4,stem);
        for(const dir of [-1,1]){
          ctx.beginPath();ctx.ellipse(dir*stem*.18,-stem*(dir>0?1.09:.81),stem*.22,stem*.089,dir*-.6,0,Math.PI*2);
          ctx.fillStyle=dir>0?'#bcf955':'#5aca68';ctx.fill();
        }
        ctx.restore();
      }
      if(H>.42){
        const size=Math.min(w*.59,h*(.82-.18*smoothstep(2,10,H)-.07*deep)*H/top);
        ctx.save();ctx.globalAlpha=smoothstep(.42,1.5,H);
        drawWorldTree(ctx,w,h,gy,size,H,isLight,animClock);ctx.restore();
      }
    }
    return playing||keys.size>0||zoomDistance!==zoomTarget||(!reduce&&(showStars?'stars':'ambient'));
  };
  const evictWT=()=>{
    releaseCanvas(background);
    releaseCanvas(fx.canvas);
    releaseAtmosphereCaches();
    engine?.evict();
    skyStamp=undefined;
  };
  const {on,redraw,stop}=scene(canvas,render,()=>{clearInterval(weatherTimer);evictWT();engine?.dispose()},60,30,evictWT);
  _wtCleanup.set(sec,stop);
  on(canvas,'webglcontextlost',e=>e.preventDefault());
  on(canvas,'webglcontextrestored',()=>bindWorldTreeCanvas(scope,data,{state,effectiveTheme,app}));

  const syncLocMeta = (errMsg = '') => {
    if (!locMeta) return;
    if (errMsg) {
      locMeta.textContent = errMsg;
      locMeta.classList.add('is-err');
      return;
    }
    locMeta.classList.remove('is-err');
    if (liveWeather?.mode === 'live' && liveWeather.current && liveWeather.location) {
      const c = liveWeather.current, l = liveWeather.location;
      const place = [l.name, l.admin && l.admin !== l.name ? l.admin : '', l.country].filter(Boolean).join(' · ');
      const rise = String(c.sunrise || '').slice(-5), set = String(c.sunset || '').slice(-5);
      const fetchedMs = liveWeather.fetchedAt ? Math.round(liveWeather.fetchedAt * 1000) : 0;
      const ageMin = fetchedMs ? Math.max(0, Math.round((Date.now() - fetchedMs) / 60000)) : 0;
      const freshTag = liveWeather.stale ? ' (离线缓存)' : liveWeather.cached ? ` (缓存 ${ageMin}分钟前)` : ' (刚更新)';
      const offTag = state?.offlineLock ? ' · 纯离线锁' : '';
      locMeta.textContent = `${place} · ${c.kind} ${Math.round(c.tempC)}°C (体感 ${Math.round(c.apparentC)}°C) · 湿度 ${Math.round(c.humidity)}% · 风 ${Math.round(c.windKmh)}km/h · Open-Meteo${rise && set ? ` · 日出 ${rise}/日落 ${set}` : ''}${freshTag}${offTag}`;
      if (locSim) locSim.hidden = false;
      if (locRefresh) locRefresh.hidden = false;
    } else {
      locMeta.textContent = '本地模拟 · 国内地区可用拼音，选中后同步天气';
      if (locSim) locSim.hidden = true;
      if (locRefresh) locRefresh.hidden = true;
    }
  };

  const renderCandidates = (list = []) => {
    if (!locCands) return;
    if (!Array.isArray(list) || list.length === 0) {
      locCands.hidden = true;
      locCands.replaceChildren();
      return;
    }
    locCands.hidden = false;
    locCands.innerHTML = list.map((it, idx) => {
      const lbl = [it.name, it.admin && it.admin !== it.name ? it.admin : '', it.country].filter(Boolean).join(' · ');
      return `<button type="button" class="wt-cand-btn" data-cand-idx="${idx}">${escapeHtml(lbl)}</button>`;
    }).join('');
    locCands.querySelectorAll('[data-cand-idx]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const picked = list[Number(btn.dataset.candIdx)];
        if (picked) syncWeather({ location: picked, save: true, force: true });
      });
    });
  };

  let suggestTimer;
  function dismissSuggestions(){
    clearTimeout(suggestTimer);
    renderCandidates([]);
  }
  on(locInput,'input',e=>{
    dismissSuggestions();
    syncLocMeta();
    if(e.isComposing||!locInput.value.trim())return;
    suggestTimer=setTimeout(async ()=>{
      if(!sec.isConnected||locPop.hidden||locBusy)return;
      const r=await searchLocalPlacesAsync(app,locInput.value,true);
      if(sec.isConnected&&!locPop.hidden&&!locBusy)renderCandidates(r.matches);
    },120);
  });
  on(locInput,'keydown',e=>{
    if(e.isComposing)return;
    if(e.key==='ArrowDown'&&!locCands.hidden){e.preventDefault();locCands.querySelector('button')?.focus()}
    if(e.key==='Escape'){dismissSuggestions();locPop.hidden=true;clockBadge.focus()}
  });
  async function syncWeather(args = {}) {
    if (!app?.callServerTool || locBusy) return;
    clearTimeout(suggestTimer);
    locBusy = true;
    if(locInput)locInput.readOnly=true;
    if (locGo) { locGo.disabled = true; locGo.textContent = '同步中…'; }
    try {
      if(args.query||args.location||args.clear)dismissSuggestions();
      const res = await weatherRequest(params=>app.callServerTool({name:'get_world_weather',arguments:params}),args,()=>sec.isConnected,app);
      if(!sec.isConnected)return;
      const sc = res?.structuredContent;
      if (!sc || sc.ok === false) {
        if(sc?.candidates?.length)renderCandidates(sc.candidates);
        syncLocMeta(sc?.error || res?.content?.[0]?.text || '同步天气失败，请稍后重试');
        if(sc?.candidates?.length)locMeta.classList.remove('is-err');
        if (sc?.location && sc?.mode === 'fallback') {
          if (state) state.liveWeather = null;
          liveWeather = null;
        }
      } else if (sc.mode === 'simulated') {
        liveWeather = null;
        if (state) state.liveWeather = null;
        if (data?.prefs) data.prefs.weatherLocation = null;
        if (locInput) locInput.value = '';
        renderCandidates([]);
        syncLocMeta();
      } else if (sc.mode === 'live') {
        liveWeather = sc;
        if (state) state.liveWeather = sc;
        if (data?.prefs) data.prefs.weatherLocation = sc.location;
        if (locInput && sc.location?.name) locInput.value = sc.location.query || sc.location.name;
        renderCandidates(args.location ? [] : sc.candidates);
        syncLocMeta();
      }
      stamp = 0;
      skyStamp = undefined;
      redraw();
      try { window.dispatchEvent(new CustomEvent('th-weather-updated')); } catch {}
    } catch (e) {
      syncLocMeta(`同步失败：${e?.message || e}`);
    } finally {
      locBusy = false;
      if(locInput)locInput.readOnly=false;
      if (locGo) { locGo.disabled = false; locGo.textContent = '同步'; }
    }
  }

  syncLocMeta();
  if (locPop) {
    for (const ev of ['pointerdown', 'wheel', 'keydown', 'click']) {
      on(locPop, ev, (e) => e.stopPropagation());
    }
    on(clockBadge, 'click', (e) => {
      e.stopPropagation();
      locPop.hidden = !locPop.hidden;
      if (!locPop.hidden) {
        syncLocMeta();
        locInput?.focus({ preventScroll: true });
      }
    });
    on(locClose, 'click', () => { locPop.hidden = true; });
    on(locForm, 'submit', (e) => {
      e.preventDefault();
      const q = (locInput?.value || '').trim();
      if (!q) return syncLocMeta('请输入城市或地区名称');
      syncWeather({ query: q, save: true, force: true });
    });
    on(locRefresh, 'click', () => syncWeather({ force: true, save: false }));
    on(locSim, 'click', () => syncWeather({ clear: true }));
    on(stage, 'pointerdown', () => { if (!locPop.hidden) locPop.hidden = true; });
  }
  if (savedLoc && !liveWeather && app?.callServerTool) {
    syncWeather({ save: false, force: false });
  }
  weatherTimer = setInterval(() => {
    if (!document.hidden && (liveWeather?.mode === 'live' || data?.prefs?.weatherLocation)) {
      syncWeather({ save: false, force: false });
    }
  }, 15 * 60 * 1000);
  function reset(next='auto'){
    mode=next;
    zoomTarget=zoomDistance=null;
    cam.optics=1;
    Object.assign(cam,{yaw:.09,pitch:.31,x:0,z:0});
    if(next==='street') cam.yaw=.16;
    if(next==='crown') Object.assign(cam,{pitch:.68,yaw:1.03});
    redraw();
  }
  viewBtns.forEach(b=>on(b,'click',()=>reset(b.dataset.view)));
  on(canvas,'contextmenu',e=>e.preventDefault());
  on(canvas,'pointerdown',e=>{
    if(!engine)return;
    canvas.focus({preventScroll:true});canvas.setPointerCapture(e.pointerId);
    drag={x:e.clientX,y:e.clientY,pan:e.button===2||e.shiftKey};
  });
  on(canvas,'pointermove',e=>{
    if(!drag)return;
    const x=e.clientX-drag.x,y=e.clientY-drag.y;
    drag.x=e.clientX;drag.y=e.clientY;
    mode='manual';
    if(drag.pan){
      const u=cam.dist/(canvas.clientHeight*cam.optics);
      cam.x-=Math.cos(cam.yaw)*x*u;cam.z+=Math.sin(cam.yaw)*x*u;cam.y+=y*u;
    }else{
      cam.yaw-=x*.007;cam.pitch=clamp(cam.pitch+y*.006,-1.34,1.5);
    }
    redraw();
  });
  on(canvas,'lostpointercapture',()=>{drag=null});
  on(canvas,'wheel',e=>{
    if(!engine||e.ctrlKey||document.activeElement!==canvas)return;
    e.preventDefault();mode='manual';
    if(zoomTarget===null)zoomStart=zoomDistance=zoomTarget=cam.dist;
    const wheel=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?canvas.clientHeight:1);
    const minDist=Math.max(.24,Math.min(zoomStart,lastHeight*.52)/2.15);
    zoomTarget=clamp(zoomTarget*Math.exp(clamp(wheel*.0013,-.55,.55)),minDist,Math.max(245,lastHeight*6));
    redraw();
  },{passive:false});
  on(canvas,'keydown',e=>{
    if(!engine||e.ctrlKey||e.metaKey||e.altKey)return;
    const k=e.key.toLowerCase();
    if(k==='escape')reset();
    if(/^[wasdqe]$/.test(k)){mode='manual';keys.add(k);e.preventDefault();redraw()}
  });
  on(canvas,'keyup',e=>keys.delete(e.key.toLowerCase()));
  on(canvas,'blur',()=>keys.clear());
  on(playBtn,'click',()=>{
    playing=!playing;
    if(playing){
      if(progress>=.999)progress=0;
      elapsed=playbackAt(progress);reset();
    }
    redraw();
  });
  on(speedBtn,'click',()=>{speed=state.wtSpeed=speed===1?2:speed===2?4:1;redraw()});
  function seek(p){
    progress=state.wtProgress=clamp(p,0,1);playing=false;reset();
  }
  scrubEl.max='10000';
  scrubEl.title='沿成长阶段拖动 · 日期和累计用量随树高同步';
  on(scrubEl,'input',()=>seek(dayAt(+scrubEl.value/+scrubEl.max)));
  on(todayBtn,'click',()=>seek(1));
  milestones.forEach(b=>on(b,'click',()=>{
    const m=WORLD_TREE_MILESTONES.find(it=>it.id===b.dataset.wtMs);
    if(m&&m.meters<=last.meters)seek(atHeight(m.meters));
  }));
  const onSeekDate = (ev) => {
    const dk = String(ev?.detail?.date || '');
    if (!dk) return;
    const idx = series.findIndex((it) => it.date === dk);
    if (idx >= 0) {
      seek((idx + 1) / series.length);
      sec.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  };
  on(window, 'th-wt-seek-date', onSeekDate);
}
