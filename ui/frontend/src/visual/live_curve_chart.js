// Birth-to-Now Session Token Curve, Surge Attribution, Zoom/Pan, Replay & Sparkline Engine
import { escapeHtml, fmtNum } from '../utils/format.js';
import { getModelBrandSpec } from './icons.js';

const _CS = new Map();
let plotObserver;
let _cid = 0;
const p2 = (n) => String(n).padStart(2, '0');
const f1 = (n) => Number(n || 0).toFixed(1);

export function fmtClockTime(sec) {
  const ts = Number(sec || 0);
  if (!ts) return '—';
  const d = new Date(ts * 1000);
  return `${p2(d.getHours())}:${p2(d.getMinutes())}:${p2(d.getSeconds())}`;
}

export function fmtBirthDateTime(sec) {
  const ts = Number(sec || 0);
  if (!ts) return '—';
  const d = new Date(ts * 1000);
  return `${p2(d.getMonth() + 1)}-${p2(d.getDate())} ${p2(d.getHours())}:${p2(d.getMinutes())}`;
}

export function fmtElapsedShort(sec) {
  const s = Math.max(0, Math.round(Number(sec || 0)));
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m${s % 60 ? `${s % 60}s` : ''}`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h${m % 60 ? `${m % 60}m` : ''}`;
  const d = Math.floor(h / 24);
  return `${d}d${h % 24 ? `${h % 24}h` : ''}`;
}

export function fmtRelAge(sec, now = Date.now() / 1000) {
  const ts = Number(sec || 0);
  if (!ts) return '—';
  const df = Math.max(0, Math.round(Number(now || Date.now() / 1000) - ts));
  if (df < 8) return '刚刚';
  if (df < 60) return `${df}秒前`;
  if (df < 3600) return `${Math.floor(df / 60)}m前`;
  if (df < 86400) return `${Math.floor(df / 3600)}h前`;
  return `${Math.floor(df / 86400)}d前`;
}

function smoothD(pts) {
  if (!pts.length) return '';
  let d = `M ${f1(pts[0].x)} ${f1(pts[0].y)}`;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i], mx = f1((a.x + b.x) / 2);
    d += ` C ${mx} ${f1(a.y)}, ${mx} ${f1(b.y)}, ${f1(b.x)} ${f1(b.y)}`;
  }
  return d;
}

export function renderSparklineSvg(points = [], color = '#3de066', live = false) {
  const vals = Array.isArray(points) && points.length >= 2 ? points : [0, 0];
  const W = 64, H = 22, px = 2.5, py = 2.5, uw = W - px * 2, uh = H - py * 2;
  const maxV = Math.max(10, ...vals.map((v) => Number(v || 0)));
  const cs = vals.map((v, i) => ({
    x: px + (i / Math.max(1, vals.length - 1)) * uw,
    y: py + uh - (Math.max(0, Number(v || 0)) / maxV) * uh,
  }));
  const ld = smoothD(cs), by = f1(py + uh), last = cs[cs.length - 1], gid = `sp${++_cid}`;
  return `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" class="live-spark-svg" aria-hidden="true"><defs><linearGradient id="${gid}" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="${color}" stop-opacity=".29"/><stop offset="100%" stop-color="${color}" stop-opacity=".015"/></linearGradient></defs><line x1="${px}" y1="${by}" x2="${W - px}" y2="${by}" stroke="var(--border)" stroke-width=".8" stroke-dasharray="2 2"/><path d="${ld} L ${f1(last.x)} ${by} L ${f1(cs[0].x)} ${by} Z" fill="url(#${gid})"/><path d="${ld}" fill="none" stroke="${color}" stroke-width="1.5" stroke-linecap="round"/><circle cx="${f1(cs[0].x)}" cy="${f1(cs[0].y)}" r="1.4" fill="var(--fg-muted)"/>${live ? `<circle class="kin-sonar" cx="${f1(last.x)}" cy="${f1(last.y)}" r="3.5" fill="${color}" opacity=".45"/>` : ''}<circle cx="${f1(last.x)}" cy="${f1(last.y)}" r="2" fill="${color}"/></svg>`;
}

const mainVal = (pt, lens, cm, sub) =>
  lens === 'ctx' ? Number(pt.ctx || 0) :
  lens === 'step' ? Number(pt.in || 0) + Number(pt.out || 0) :
  lens === 'rate' ? Number(pt.r || 0) :
  cm === 'co' ? Number(pt.co || 0) :
  cm === 'ct' ? Number(pt.ct || 0) :
  sub ? Number(pt.cf || 0) : Number(pt.mf ?? pt.cf ?? 0);

export function formatScrubHudHtml(pt, birthTs, lens, cm, sub, pmap = {}) {
  if (!pt) return '<span class="muted">移到曲线上查看任意时刻与触发 Prompt</span>';
  const elap = fmtElapsedShort(Math.max(0, Number(pt.t || 0) - Number(birthTs || 0)));
  const br = getModelBrandSpec(pt.m || '');
  const ti = pmap?.[String(pt.tid ?? 0)];
  const tag = pt.k === 'B' ? '诞生初始线' : pt.k === 'L' ? '实时推演中' : pt.surge ? `急升 · ${pt.sWhy || '峰值'}${pt.sMult ? ` ${pt.sMult}×` : ''}` : pt.ckpt ? `压缩${pt.rec ? ` -${fmtNum(pt.rec)}` : ''}` : pt.miss ? '缓存失效' : `#${pt.s}`;
  const mv = lens === 'ctx' ? `上下文 <b>${fmtNum(pt.ctx)}</b>` : lens === 'step' ? `单步 <b>+${fmtNum((pt.in || 0) + (pt.out || 0))}</b>` : lens === 'rate' ? `燃速 <b>${fmtNum(pt.r)}/m</b> · <b>$${Number(pt.cu || 0).toFixed(2)}</b>` : cm === 'co' ? `输出 <b>${fmtNum(pt.co)}</b>` : cm === 'ct' ? `总吞吐 <b>${fmtNum(pt.ct)}</b>` : `净耗 <b>${fmtNum(sub ? pt.cf : pt.mf)}</b>`;
  const pl = ti?.p ? `<div class="hud-prompt-line ${pt.surge ? 'is-surge' : ''}"><span class="hp-tag">${pt.surge ? '🔥 触发指令' : `第${pt.tid || 1}轮`}</span><span class="hp-text">「${escapeHtml(ti.p)}」</span><span class="hp-stat">${fmtNum(ti.f)} (${ti.pct}% · ${ti.s}步)</span></div>` : '';
  return `<div class="hud-top-line"><span class="hud-badge" style="--hb:${pt.surge ? '#fb7185' : pt.ckpt ? '#a855f7' : br.color}">${escapeHtml(tag)}</span><span class="hud-time">${fmtClockTime(pt.t)} <em>(+${elap})</em></span><span class="hud-val">${mv}</span><span class="hud-sub">入 ${fmtNum(pt.in)} · 缓 ${fmtNum(pt.ca)} · 出 ${fmtNum(pt.out)}</span></div>${pl}`;
}

export function renderSessionCurveSvg(curve, opts = {}) {
  const allPts = Array.isArray(curve?.points) ? curve.points : [];
  if (!allPts.length) return { chartId: '', html: '<div class="empty-mini">暂无步进记录</div>', hudHtml: '', zoomInfo: null };

  const id = opts.chartId || `lc${++_cid}`;
  const lens = ['ctx', 'step', 'rate'].includes(opts.lens) ? opts.lens : 'cum';
  const axisMode = opts.axisMode === 'time' ? 'time' : 'seq';
  const cm = ['co', 'ct'].includes(opts.cumMetric) ? opts.cumMetric : 'cf';
  const sub = opts.includeSubagents !== false;
  const live = opts.isRunning === true || curve.runState === 'running';
  const rawPmap = curve.promptsMap || {};
  const pmap = opts.maskPrivate
    ? Object.fromEntries(Object.entries(rawPmap).map(([k, v]) => [k, { ...v, p: `保密指令 #${k}` }]))
    : rawPmap;

  const zr = Array.isArray(opts.zoomRange) && opts.zoomRange.length === 2 ? opts.zoomRange : [0, 1];
  const zLo = Math.max(0, Math.min(0.96, Number(zr[0] || 0)));
  const zHi = Math.min(1, Math.max(zLo + 0.04, Number(zr[1] ?? 1)));
  const zoomed = zLo > 0.005 || zHi < 0.995;

  const birthTs = Number(curve.birthTs || allPts[0].t || 0);
  const lastTs = Number(curve.lastTs || allPts[allPts.length - 1].t || birthTs);
  const spanTs = Math.max(1, lastTs - birthTs);

  // Carry absolute mass through zoom slices. A context reset is not a
  // refund, and samples with no cumulative reading keep the last value.
  let mass=0;
  const wp = allPts.map((pt, i) => {
    mass=Math.max(mass,Number(pt.cf??pt.mf)||0);
    return {pt,mass,
      pos: axisMode === 'time' ? Math.max(0, Math.min(1, (Number(pt.t || birthTs) - birthTs) / spanTs)) : i / Math.max(1, allPts.length - 1),
    };
  });

  let v0 = 0, v1 = wp.length - 1;
  if (zoomed) {
    const ins = wp.map((x, i) => (x.pos >= zLo && x.pos <= zHi ? i : -1)).filter((x) => x >= 0);
    if (ins.length >= 2) { v0 = Math.max(0, ins[0] - 1); v1 = Math.min(wp.length - 1, ins[ins.length - 1] + 1); }
    else {
      const mid = (zLo + zHi) / 2;
      let bi = 0, bd = 1e9;
      wp.forEach((x, i) => { const d = Math.abs(x.pos - mid); if (d < bd) { bd = d; bi = i; } });
      v0 = Math.max(0, bi - 2); v1 = Math.min(wp.length - 1, bi + 2);
    }
  }
  let vis = wp.slice(v0, v1 + 1);
  const rf = opts.replayFrac != null ? Math.max(0.04, Math.min(1, Number(opts.replayFrac))) : 1;
  if (rf < 0.999 && vis.length > 2) vis = vis.slice(0, Math.max(2, Math.round(vis.length * rf)));

  const pts = vis.map((x) => x.pt);
  const main=id==='live-main-curve';
  const narrow = main ? (opts.plotWidth||window.innerWidth)<490 : window.innerWidth<600;
  const W = main ? Math.max(240, opts.plotWidth||Math.min(900,window.innerWidth-120)) : narrow?326:window.innerWidth<=1140?516:640;
  const H = main ? (opts.plotHeight||170) : narrow?184:opts.compact?176:220;
  const padL = narrow?43:54, padR = 16, padT = main?20:18, padB = 22, cw = W - padL - padR, ch = H - padT - padB, baseY = padT + ch;
  const w0 = zoomed ? zLo : 0, wSpan = Math.max(1e-4, (zoomed ? zHi : 1) - w0);

  const vals = pts.map((p) => mainVal(p, lens, cm, sub));
  let yMin = 0;
  if (zoomed && lens === 'cum' && vals.length > 1) {
    const lo = Math.min(...vals), hi = Math.max(...vals);
    if (hi > lo && lo > 0) yMin = Math.max(0, lo - (hi - lo) * 0.12);
  }
  const rawCMax = Number(curve.ctxMax || 0);
  const cMax = 512_000;
  let yMax = Math.max(yMin + 1, ...vals);
  yMax = lens === 'ctx' && !zoomed
    ? (yMax >= cMax * 0.35 ? Math.max(yMax * 1.07, cMax * 1.05) : Math.max(yMax * 1.22, Number(curve.ctxBirth || 0) * 1.5, cMax * 0.42))
    : Math.max(yMin + 1, yMax + (yMax - yMin) * 0.1);
  void rawCMax;

  const mapY = (v) => baseY - Math.max(0, Math.min(1, (v - yMin) / Math.max(1e-9, yMax - yMin))) * ch;
  const coords = vis.map((it, i) => {
    const x = padL + (vis.length > 1 ? Math.max(0, Math.min(1, (it.pos - w0) / wSpan)) * cw : cw / 2);
    const pt = it.pt;
    const uMax = Math.max(0.01, Number(pts[pts.length - 1]?.cu || 0.01));
    return {
      x, y: mapY(vals[i]), pt, mass:it.mass,
      mY: lens === 'cum' && cm === 'cf' && sub && curve.hasSubagents ? mapY(Number(pt.mf ?? pt.cf ?? 0)) : 0,
      uY: lens === 'rate' ? baseY - Math.max(0, Math.min(1, Number(pt.cu || 0) / uMax)) * ch : 0,
    };
  });

  const cSvg = (cx, cy, r, fill, extra = '') => `<circle cx="${f1(cx)}" cy="${f1(cy)}" r="${r}" fill="${fill}" ${extra}/>`;
  const lSvg = (x1, y1, x2, y2, st, sw, sd, op = 1) => `<line x1="${f1(x1)}" y1="${f1(y1)}" x2="${f1(x2)}" y2="${f1(y2)}" stroke="${st}" stroke-width="${sw}" stroke-dasharray="${sd}" opacity="${op}"/>`;

  const grid = [0, 0.33, 0.66, 1].map((f) => {
    const y = baseY - f * ch, rv = yMin + (yMax - yMin) * f;
    const lb = rv === 0 ? '0' : lens === 'rate' ? `${fmtNum(Math.round(rv))}/m` : fmtNum(Math.round(rv));
    return `${lSvg(padL, y, W - padR, y, f === 0 ? 'var(--fg-muted)' : 'var(--border)', f === 0 ? 1.1 : .85, f === 0 ? '4 3' : '3 4', f === 0 ? .65 : .6)}<text x="${padL - 6}" y="${f1(y + 3)}" text-anchor="end" fill="var(--fg-muted)" font-size="11.8" font-weight="600">${lb}</text>`;
  }).join('');

  const birthLine = main&&(!zoomed||W<395) ? '' : !zoomed || v0 === 0
    ? `${lSvg(padL, padT, padL, baseY, 'var(--accent)', 1.1, '3 3', .55)}<text x="${padL + 6}" y="${padT + 10}" fill="var(--accent)" font-size="10" font-weight="800">初始线 0 · 诞生 ${fmtBirthDateTime(birthTs)}</text>`
    : `<text x="${padL + 6}" y="${padT + 10}" fill="var(--blue)" font-size="10" font-weight="700">放大 #${pts[0].s} → #${pts[pts.length - 1].s}</text>`;

  let ref = '';
  if (lens === 'ctx') {
    const cb = Number(curve.ctxBirth || 0);
    if (cb > yMin && cb < yMax) {
      const by = mapY(cb);
      ref += `${lSvg(padL, by, W - padR, by, '#38bdf8', 1, '5 3', .72)}<text x="${W - padR - 4}" y="${f1(by - 4)}" text-anchor="end" fill="#38bdf8" font-size="10" font-weight="700">首轮基线 ${fmtNum(cb)}</text>`;
    }
    if (cMax > yMin && cMax <= yMax * 1.05) {
      const cy = Math.max(padT + 2, mapY(cMax)), wy = mapY(cMax * 0.8);
      ref += `<rect x="${padL}" y="${f1(cy)}" width="${cw}" height="${f1(Math.max(0, wy - cy))}" fill="#fb923c" opacity=".06"/>${lSvg(padL, cy, W - padR, cy, '#fb923c', 1.1, '4 3', .84)}<text x="${W - padR - (main?47:14)}" y="${f1(Math.max(padT + 10, cy - 5))}" text-anchor="end" fill="#fb923c" font-size="10" font-weight="800">上限 512k</text>`;
    }
  }

  let spot = '';
  const fTid = Number(opts.focusTurnId || 0);
  if (fTid > 0) {
    const mc = coords.filter((c) => Number(c.pt.tid || 0) === fTid);
    if (mc.length) {
      const sx0 = Math.max(padL, mc[0].x - 6), sx1 = Math.min(W - padR, mc[mc.length - 1].x + 6);
      spot = `<rect x="${f1(sx0)}" y="${padT}" width="${f1(Math.max(8, sx1 - sx0))}" height="${ch}" fill="#fb7185" opacity=".12" rx="3"/>`;
    }
  }

  const ckpts = coords.filter((c) => c.pt.ckpt).slice(0, 12).map((c) => `${lSvg(c.x, padT + 4, c.x, baseY, '#a855f7', 1, '2.5 2.5', .65)}${cSvg(c.x, c.y, 3.2, '#a855f7', 'stroke="var(--surface)" stroke-width="1.2"')}`).join('');

  const acc = lens === 'ctx' ? '#38bdf8' : lens === 'rate' ? '#fbbf24' : '#3de066';
  const gid = `cg-${id}`;
  let ser = '';
  if (lens === 'step') {
    const bw = Math.max(2, Math.min(12, (cw / Math.max(12, coords.length)) * 0.72));
    ser = coords.filter((c) => c.pt.k !== 'B').map((c) => {
      const iv = Number(c.pt.in || 0), ov = Number(c.pt.out || 0), th = Math.max(1.5, ((iv + ov) / Math.max(1, yMax)) * ch), oh = (ov / Math.max(1, iv + ov)) * th, bx = f1(c.x - bw / 2);
      return `<rect x="${bx}" y="${f1(baseY - th)}" width="${f1(bw)}" height="${f1(th - oh)}" rx="1" fill="#38bdf8" opacity=".88"/><rect x="${bx}" y="${f1(baseY - oh)}" width="${f1(bw)}" height="${f1(oh)}" rx="1" fill="#3de066" opacity=".95"/>`;
    }).join('');
  } else {
    const ld = smoothD(coords), ad = `${ld} L ${f1(coords[coords.length - 1].x)} ${baseY} L ${f1(coords[0].x)} ${baseY} Z`;
    const depthCoords = coords.map((c) => ({ x: c.x + 3.5, y: Math.min(baseY, c.y + 6.5) }));
    const ldDepth = smoothD(depthCoords);
    let ov = '';
    if (lens === 'cum' && cm === 'cf' && sub && curve.hasSubagents) ov = `<path d="${smoothD(coords.map((c) => ({ x: c.x, y: c.mY })))}" fill="none" stroke="#2dd4bf" stroke-width="1.4" stroke-dasharray="4 3" opacity=".82"/>`;
    else if (lens === 'rate') ov = `<path d="${smoothD(coords.map((c) => ({ x: c.x, y: c.uY })))}" fill="none" stroke="#3de066" stroke-width="1.5" stroke-dasharray="4 3" opacity=".82"/>`;
    // 3D holographic extruded ribbon: depth shadow ridge + volumetric vertical curtain + wide outer laser aura + crisp ridge + specular top glint
    ser = `<path d="${ldDepth}" fill="none" stroke="${acc}" stroke-width="3.2" opacity=".16" stroke-linecap="round"/><path d="${ad}" fill="url(#${gid})"/>${ov}<path d="${ld}" fill="none" stroke="${acc}" stroke-width="7" opacity=".15" stroke-linecap="round"/><path d="${ld}" fill="none" class="orbit-trace" stroke="${acc}" stroke-width="2.4" stroke-linecap="round"/><path d="${ld}" fill="none" stroke="#ecfdf5" stroke-width=".85" opacity=".58" stroke-linecap="round"/>`;
  }

  let cmp = '';
  const cc = opts.compareCurve;
  if (cc?.points?.length >= 2 && (lens === 'cum' || lens === 'ctx') && !zoomed) {
    const cMax2 = Math.max(yMax, ...cc.points.map((p) => mainVal(p, lens, cm, sub)));
    cmp = `<path d="${smoothD(cc.points.map((p, i) => ({ x: padL + (i / Math.max(1, cc.points.length - 1)) * cw, y: baseY - Math.max(0, Math.min(1, mainVal(p, lens, cm, sub) / Math.max(1, cMax2))) * ch })))}" fill="none" stroke="#f472b6" stroke-width="1.6" stroke-dasharray="5 3" opacity=".86"/>`;
  }

  const surges = coords.filter((c) => c.pt.surge).map((c) => {
    const ti = pmap[String(c.pt.tid ?? 0)] || {};
    const tip = `🔥 ${c.pt.sWhy || '急升'}${c.pt.sMult ? ` (${c.pt.sMult}×)` : ''} · ${ti.p ? `指令：「${ti.p}」` : '峰值'} · 本轮 ${fmtNum(ti.f || c.pt.in + c.pt.out)} (${ti.pct || 0}%)`;
    const cx = f1(c.x), cy = f1(c.y);
    return `<g class="surge-pin ag-svg-tip-target" data-tip="${escapeHtml(tip)}" data-tip-color="#fb7185">${lSvg(c.x, c.y + 5, c.x, baseY, '#fb7185', 1.2, '2 3', .32)}<ellipse cx="${cx}" cy="${f1(baseY)}" rx="5.5" ry="1.8" fill="#fb7185" opacity=".32"/>${lSvg(c.x, c.y, c.x, Math.max(padT + 8, c.y - 16), '#fb7185', 1.1, '2 2', .82)}${cSvg(c.x, c.y, 7.5, '#fb7185', 'class="kin-sonar" opacity=".34"')}<polygon points="${cx},${f1(c.y - 6)} ${f1(c.x + 5.5)},${cy} ${cx},${f1(c.y + 6)} ${f1(c.x - 5.5)},${cy}" fill="#fb7185" stroke="#ffe4e6" stroke-width="1.1"/><polygon points="${cx},${f1(c.y - 6)} ${f1(c.x - 5.5)},${cy} ${cx},${f1(c.y + 1)}" fill="#fff1f2" opacity=".42"/>${cSvg(c.x, c.y, 12, 'transparent')}</g>`;
  }).join('');

  const p0 = coords[0], pN = coords[coords.length - 1], seenX = new Set();
  const ticks = narrow ? [0, Math.floor((coords.length-1)/2), coords.length-1] : [0, Math.floor((coords.length - 1) * 0.33), Math.floor((coords.length - 1) * 0.66), coords.length - 1];
  const xLbls = (main&&W<365?[0,coords.length-1]:ticks).map((idx, k) => {
    const c = coords[idx];
    if (!c) return '';
    const xk = Math.round(c.x / 30);
    if (seenX.has(xk)) return '';
    seenX.add(xk);
    const lb = idx === 0 && (!zoomed || v0 === 0) ? `诞生 ${fmtClockTime(c.pt.t).slice(0, 5)}` : idx === coords.length - 1 && !zoomed && live ? 'LIVE' : `#${c.pt.s} ${fmtClockTime(c.pt.t).slice(0, 5)}`;
    const anc = k === 0 ? 'start' : idx === coords.length - 1 ? 'end' : 'middle';
    const col = idx === coords.length - 1 && !zoomed && live ? 'var(--accent)' : 'var(--fg-muted)';
    return `<text x="${f1(c.x)}" y="${H - 6}" text-anchor="${anc}" fill="${col}" font-size="11.8" font-weight="${idx === coords.length - 1 && live ? 800 : 600}">${lb}</text>`;
  }).join('');

  // Keep the peak single-step increase in each horizontal bin.
  let activity='';
  if(main&&lens==='cum'&&coords.length>1){
    const bins=Math.max(1,Math.min(coords.length-1,Math.floor(cw/4)));
    const heights=Array(bins).fill(0);
    const hot=new Set();
    for(let i=1;i<coords.length;i++){
      const bin=Math.max(0,Math.min(bins-1,Math.floor((coords[i].x-padL)*bins/cw)));
      heights[bin]=Math.max(heights[bin],vals[i]-vals[i-1]);
      if(coords[i].pt.surge)hot.add(bin);
    }
    const peak=Math.max(1,...heights);
    activity='<g class="step-peaks" aria-hidden="true">'+heights.map((v,i)=>{
      if(!v)return '';
      const x=padL+(i+.5)*cw/bins,h=1+Math.sqrt(v/peak)*Math.min(28,ch*.24);
      return lSvg(x,baseY,x,baseY-h,hot.has(i)?'#fc998d':acc,Math.min(2.2,cw/bins*.66),'none',hot.has(i)?.84:.41);
    }).join('')+'</g>';
  }
  const flight=id==='live-main-curve'?`<g class="lc-craft" transform="translate(${pN.x} ${pN.y})" aria-hidden="true">
    <g transform="translate(-6 -14) rotate(-12)">
      <g class="lc-exhaust"><path fill="${acc}" opacity=".48" d="M-10-3L-54 0L-10 4Z"/><path fill="#aefcff" d="M-12-2L-37 0L-12 2Z"/></g>
      <path d="M-13-9L4-3L12-2L20 0L6 4L-14 10L-9 2L-14 0L-9-2Z" stroke="#052042" stroke-width="1.4" fill="#d4f6ff"/>
      <path fill="#4598db" d="M-13-9L4-3L-8-4ZM-14 10L7 3L-7 4Z"/>
      <path fill="#0d3d72" d="M-10 2L8 1L17 0L4 4L-10 5Z"/>
      <path fill="#33eaff" d="M-2-2Q3-6 10-1L2 0Z"/>
      <path fill="#ffd372" d="M-10-1L-16-3V3L-10 1Z"/>
    </g></g>`:'';

  _CS.set(id, { coords, birthTs, lens, cm, sub, pmap, W, padL, padR, padT, cw, ch, baseY, zLo, zHi, zoomed });
  if(main)_CS.get(id).measure=(plotWidth,plotHeight)=>renderSessionCurveSvg(curve,{...opts,plotWidth,plotHeight});
  if (_CS.size > 24) _CS.delete(_CS.keys().next().value);

  return {
    chartId: id,
    html: `<svg width="100%" viewBox="0 0 ${W} ${H}" class="live-curve-svg ${zoomed ? 'is-zoomed' : ''}" data-curve-id="${id}" role="img" aria-label="Token 消耗曲线"><defs><linearGradient id="${gid}" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="${acc}" stop-opacity=".29"/><stop offset="100%" stop-color="${acc}" stop-opacity=".015"/></linearGradient></defs><rect x="${padL}" y="${padT}" width="${cw}" height="${ch}" rx="6" fill="${acc}" opacity=".025"/>${grid}${spot}${birthLine}${ref}${ckpts}<g class="curve-reveal">${cmp}${ser}${activity}${cSvg(p0.x, p0.y, 3.4, 'var(--surface)', 'stroke="var(--accent)" stroke-width="1.8"')}${live && !zoomed ? cSvg(pN.x, pN.y, 7, acc, 'class="kin-sonar" opacity=".36"') : ''}${cSvg(pN.x,pN.y,7,acc,'opacity=".14"')}${cSvg(pN.x, pN.y, 4, acc, 'stroke="var(--surface)" stroke-width="1.6"')}${surges}</g>${flight}${xLbls}<rect class="lc-brush-box" x="0" y="${padT}" width="0" height="${ch}" fill="rgba(56,189,248,.16)" stroke="#38bdf8" stroke-width="1" opacity="0"/>${lSvg(0, padT, 0, baseY, 'var(--fg-muted)', 1, '3 3', 0).replace('<line ', '<line class="lc-crosshair" ')}${cSvg(0, 0, 4.5, acc, 'class="lc-focus-dot" stroke="var(--surface)" stroke-width="1.8" opacity="0"')}<rect class="lc-hit-layer" x="${padL}" y="${padT}" width="${cw}" height="${ch}" fill="transparent"/></svg>`,
    hudHtml: formatScrubHudHtml(pN.pt, birthTs, lens, cm, sub, pmap),
    zoomInfo: { isZoomed: zoomed, zLo, zHi, startStep: Number(pts[0]?.s || 0), endStep: Number(pts[pts.length - 1]?.s || 0), pct: Math.round((zHi - zLo) * 100) },
  };
}

export function bindCurveInteractions(scopeEl, { onZoomChange } = {}) {
  if (!scopeEl) return;
  scopeEl.querySelectorAll('svg[data-curve-id]').forEach((svg) => {
    const plot=svg.closest('.curve-window');
    if(!plot){bindOne(svg);return}
    // Fit in CSS pixels. Keep pointer positions and labels aligned at any aspect ratio.
    plotObserver?.disconnect();
    let width=0,height=0;
    function fit(){
      const w=plot.clientWidth,h=plot.clientHeight;
      if(!w||!h||!plot.isConnected||svg.hasAttribute('data-flying')||(width===w&&height===h))return;
      const model=_CS.get(svg.dataset.curveId);
      if(!model?.measure)return;
      width=w;height=h;
      plot.innerHTML=model.measure(w,h).html;
      svg=plot.querySelector('svg');
      bindOne(svg);
    }
    fit();
    plotObserver=new ResizeObserver(fit);plotObserver.observe(plot);
  });
  function bindOne(svg){
    const id = svg.getAttribute('data-curve-id');
    const m = _CS.get(id);
    if (!m?.coords?.length) return;
    const hit = svg.querySelector('.lc-hit-layer'), xh = svg.querySelector('.lc-crosshair'), dot = svg.querySelector('.lc-focus-dot'), br = svg.querySelector('.lc-brush-box');
    const hud = svg.closest('.curve-card, .modal-curve-box')?.querySelector(`[data-curve-hud="${id}"]`);
    if (!hit || !xh || !dot) return;

    const toSvgX = (cx) => {
      const r = svg.getBoundingClientRect();
      return r.width ? Math.max(m.padL, Math.min(m.W - m.padR, ((cx - r.left) / r.width) * m.W)) : m.padL;
    };
    const nearest = (sx) => m.coords.reduce((best, c) => (Math.abs(c.x - sx) < Math.abs(best.x - sx) ? c : best), m.coords[0]);
    const craft=svg.querySelector('.lc-craft');
    const tip=m.coords.at(-1);
    if(craft)steer(craft,tip.x,tip.y,tip.pt,tip.mass,!m.zoomed);
    const showAt = (sx) => {
      if(svg.hasAttribute('data-flying'))return;
      const o = nearest(sx);
      if(craft)cursor=m.coords.indexOf(o);
      steer(craft,o.x,o.y,o.pt,o.mass);
      xh.setAttribute('x1', f1(o.x)); xh.setAttribute('x2', f1(o.x)); xh.setAttribute('opacity', '.85');
      dot.setAttribute('cx', f1(o.x)); dot.setAttribute('cy', f1(o.y)); dot.setAttribute('opacity', '1');
      if (hud) hud.innerHTML = formatScrubHudHtml(o.pt, m.birthTs, m.lens, m.cm, m.sub, m.pmap);
    };

    // The circular dial and the plot share the same sampled step, tooltip
    // and craft. The open gap at the bottom separates start from finish.
    const dial=svg.closest('.live-stage')?.querySelector('.orbit-window');
    let cursor=m.coords.length-1;
    if(dial&&craft){
      const moveTo=(i)=>{
        cursor=Math.max(0,Math.min(m.coords.length-1,i));
        showAt(m.coords[cursor].x);
      };
      const seekOrbit=e=>{
        const r=dial.getBoundingClientRect();
        const a=Math.atan2(e.clientY-r.top-r.height*.51,e.clientX-r.left-r.width*.5);
        const fraction=Math.max(0,Math.min(1,((a<Math.PI*.5?a+2*Math.PI:a)/Math.PI-.63)/1.74));
        const pick=nearest(m.padL+fraction*m.cw);
        moveTo(m.coords.indexOf(pick));
      };
      dial.onpointerdown=e=>{
        if(e.button||svg.hasAttribute('data-flying'))return;
        dial.setPointerCapture(e.pointerId);seekOrbit(e);
      };
      dial.onpointermove=e=>{if(dial.hasPointerCapture(e.pointerId))seekOrbit(e)};
      dial.onkeydown=e=>{
        if(svg.hasAttribute('data-flying'))return;
        const next={Home:0,End:m.coords.length-1,ArrowRight:cursor+1,ArrowUp:cursor+1,ArrowLeft:cursor-1,ArrowDown:cursor-1}[e.key];
        if(next!==undefined){e.preventDefault();moveTo(next)}
      };
    }
    let drag = null;
    hit.addEventListener('pointerdown', (e) => {
      if (!onZoomChange || e.button !== 0) return;
      const sx = toSvgX(e.clientX);
      drag = { mode: m.zoomed && !e.shiftKey ? 'pan' : 'brush', sx, cx: sx, lo: m.zLo, hi: m.zHi, moved: false };
      hit.setPointerCapture?.(e.pointerId);
    });
    hit.addEventListener('pointermove', (e) => {
      const sx = toSvgX(e.clientX);
      if (drag) {
        drag.cx = sx;
        if (Math.abs(sx - drag.sx) > 4) drag.moved = true;
        if (drag.mode === 'brush' && br && drag.moved) {
          br.setAttribute('x', f1(Math.min(drag.sx, sx)));
          br.setAttribute('width', f1(Math.abs(sx - drag.sx)));
          br.setAttribute('opacity', '1');
        }
      }
      showAt(sx);
    });
    const endDrag = (e) => {
      if (!drag) return;
      const st = drag; drag = null;
      if (br) br.setAttribute('opacity', '0');
      hit.releasePointerCapture?.(e.pointerId);
      if (!st.moved || !onZoomChange) return;
      const span = st.hi - st.lo;
      if (st.mode === 'brush') {
        const a = Math.max(0, Math.min(1, (Math.min(st.sx, st.cx) - m.padL) / m.cw));
        const b = Math.max(0, Math.min(1, (Math.max(st.sx, st.cx) - m.padL) / m.cw));
        if (b - a >= 0.03) onZoomChange([st.lo + a * span, st.lo + b * span], m);
      } else {
        let lo = st.lo - ((st.cx - st.sx) / m.cw) * span, hi = lo + span;
        if (lo < 0) { hi -= lo; lo = 0; }
        if (hi > 1) { lo -= hi - 1; hi = 1; }
        onZoomChange([Math.max(0, lo), Math.min(1, hi)], m);
      }
    };
    hit.addEventListener('pointerup', endDrag);
    hit.addEventListener('pointercancel', endDrag);
    hit.addEventListener('wheel', (e) => {
      // Never hijack normal page scroll unless holding Ctrl/Cmd or chart is already zoomed (#82)
      if (!onZoomChange || !(e.ctrlKey || e.metaKey || m.zoomed)) return;
      e.preventDefault();
      const piv = Math.max(0, Math.min(1, (toSvgX(e.clientX) - m.padL) / m.cw));
      const span = m.zHi - m.zLo, next = Math.max(0.04, Math.min(1, span * (e.deltaY < 0 ? 0.72 : 1.38)));
      if (next >= 0.995) { onZoomChange([0, 1], m); return; }
      let lo = m.zLo + piv * span - piv * next, hi = lo + next;
      if (lo < 0) { hi -= lo; lo = 0; }
      if (hi > 1) { lo -= hi - 1; hi = 1; }
      onZoomChange([Math.max(0, lo), Math.min(1, hi)], m);
    }, { passive: false });
    hit.addEventListener('dblclick', () => onZoomChange?.([0, 1], m));
    svg.addEventListener('pointerleave', () => {
      if(svg.hasAttribute('data-flying'))return;
      cursor=m.coords.length-1;const end=m.coords[m.coords.length-1];steer(craft,end.x,end.y,end.pt,end.mass);
      xh.setAttribute('opacity', '0'); dot.setAttribute('opacity', '0');
      if (hud) hud.innerHTML = formatScrubHudHtml(m.coords[m.coords.length - 1].pt, m.birthTs, m.lens, m.cm, m.sub, m.pmap);
    });
  }
}

function steer(el,x,y,pt,mass,live=false){
  if(!el)return;
  el.setAttribute('transform','translate('+x+' '+y+')');
  const stage=el.closest('.live-stage'),dial=stage?.querySelector('[data-live-holo]');
  if(!dial)return;
  const m=_CS.get('live-main-curve');
  const pos=Math.min(1,Math.max(0,(x-m.padL)/m.cw)).toFixed(4);
  const counter=stage.querySelector('.orbit-counter');
  if(counter&&counter.textContent!=='#'+pt.s)counter.textContent='#'+pt.s;
  const ring=dial.parentElement;
  ring.setAttribute('aria-valuenow',String(Math.round(100*pos)));
  const tokens=Math.round(mass);
  ring.setAttribute('aria-valuetext','第 '+pt.s+' 步，累计 '+fmtNum(tokens)+' Token');
  dial.dataset.surge=pt.surge?'1':'0';
  if(dial.dataset.position===pos&&dial.dataset.tokens===String(tokens)&&!live)return;
  dial.dataset.position=pos;
  dial.dataset.tokens=String(tokens);
  dial.dispatchEvent(new CustomEvent('orbit-seek',{detail:{tokens,live}}));
}

// Invert the same horizontal cubic used by smoothD, keeping the ship and
// scrub readout attached to the moving clip edge even on a steep climb.
export function flyCurve(svg,animation){
  const m=_CS.get(svg.dataset.curveId),craft=svg.querySelector('.lc-craft');
  if(!m||!craft)return;
  const hud=svg.closest('.curve-card')?.querySelector('[data-curve-hud]');
  const total=svg.closest('.live-stage')?.querySelector('[data-num-key="live-fresh"]');
  const pts=m.coords;
  svg.setAttribute('data-flying','');
  let j=0,prev=-1,lastPaint=-Infinity;
  const frame=()=>{
    if(!svg.isConnected||['idle','finished'].includes(animation.playState)){
      svg.removeAttribute('data-flying');return;
    }
    if(document.hidden){requestAnimationFrame(frame);return}
    const now=performance.now();
    if(now-lastPaint<16){requestAnimationFrame(frame);return}
    lastPaint=now;
    const progress=animation.effect.getComputedTiming().progress||0;
    const x=Math.min(pts[pts.length-1].x,Math.max(pts[0].x,progress*m.W));
    while(j+1<pts.length&&pts[j+1].x<=x)j++;
    const a=pts[j],b=pts[j+1]||a;
    const f=Math.max(0,Math.min(1,(x-a.x)/Math.max(.0001,b.x-a.x)));
    let t=f;
    for(let k=0;k<3;k++)t-=(t*(1.5+t*(t-1.5))-f)/(1.5-3*t+3*t*t);
    // Match the cubic path's easing, not elapsed playback time.
    const mix=t*t*(3-2*t);
    const mass=a.mass+(b.mass-a.mass)*mix;
    steer(craft,x,a.y+(b.y-a.y)*mix,a.pt,mass);
    if(hud&&prev!==j){
      prev=j;hud.innerHTML=formatScrubHudHtml(a.pt,m.birthTs,m.lens,m.cm,m.sub,m.pmap);
    }
    const readout=fmtNum(Math.round(mass));
    if(total&&total.textContent!==readout)total.textContent=readout;
    if(m.lens==='cum'){
      const value=hud?.querySelector('.hud-val b');
      if(value&&value.textContent!==readout)value.textContent=readout;
    }
    requestAnimationFrame(frame);
  };
  frame();
}
