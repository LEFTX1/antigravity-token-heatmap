// Cache the fixed lab geometry at native canvas resolution.
import { scene, bitmap, releaseCanvas, random, tau, clamp } from './scene.js';

function hexToRgb(hex) {
  const h = String(hex || '#38bdf8').replace('#', '').trim();
  const full = h.length === 3 ? h.split('').map((c) => c + c).join('') : h;
  const n = parseInt(full, 16);
  if (!Number.isFinite(n)) return [56, 189, 248];
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function bindElementHoloStage(sec) {
  const stage = sec?.querySelector?.('.elem-showcase-stage');
  const canvas = stage?.querySelector?.('[data-elem-holo]');
  const scroller = stage?.querySelector?.('[data-elem-scroll="1"]');
  if (!stage || !canvas) return null;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const rng = random(77419);
  const motes = Array.from({ length: 28 }, () => ({
    x: rng(),
    u: rng(),
    sp: 0.14 + rng() * 0.24,
    r: 0.9 + rng() * 1.4,
    ph: rng() * tau,
  }));

  let activeKey = '';
  let hoverColIdx = -1;
  let t = 0;

  let colsMeta = [], measuredW = 0, measuredH = 0, measureUntil = 0, layoutEpoch = 0;
  let staticLayer = null, staticKey = '';
  let peakOverlay = null; // cached geometry of peak column for cheap per-frame scan ring

  const measureCols = () => {
    const sr = stage.getBoundingClientRect();
    if (!sr.width) return;
    const nodes = [...stage.querySelectorAll('.elem-day-col')];
    colsMeta = nodes.map((el, idx) => {
      const r = el.getBoundingClientRect();
      const padEl = el.querySelector('.elem-pedestal-pad');
      const totEl = el.querySelector('.elem-tot-val');
      const pr = padEl ? padEl.getBoundingClientRect() : r;
      const totBot = totEl ? totEl.getBoundingClientRect().bottom - sr.top : 24;
      const frac = clamp(Number(el.getAttribute('data-col-frac') || 0), 0.04, 1);
      const col = el.getAttribute('data-col-color') || '#38bdf8';
      const isPeak = el.classList.contains('is-peak');
      const isToday = el.classList.contains('is-today');
      const items = [...el.querySelectorAll('[data-elem-key]')].map((it) => {
        const ir = it.getBoundingClientRect();
        return {
          key: it.getAttribute('data-elem-key') || '',
          cy: ir.top - sr.top + ir.height * 0.5,
          col: it.getAttribute('data-tip-color') || col,
        };
      });
      return {
        idx,
        cx: r.left - sr.left + r.width * 0.5,
        w: r.width,
        baseY: pr.top - sr.top + pr.height * 0.5,
        totBot,
        frac,
        rgb: hexToRgb(col),
        isPeak,
        isToday,
        items,
      };
    });
    layoutEpoch++;
  };

  const bakeStaticLab = (w, h, isLight) => {
    const bw = canvas.width || Math.max(1, Math.round(w));
    const bh = canvas.height || Math.max(1, Math.round(h));
    if (!staticLayer || staticLayer.canvas.width !== bw || staticLayer.canvas.height !== bh) {
      releaseCanvas(staticLayer);
      staticLayer = bitmap(bw, bh);
    }
    const b = staticLayer;
    b.setTransform(bw / Math.max(1, w), 0, 0, bh / Math.max(1, h), 0, 0);
    b.clearRect(0, 0, w, h);

    const deckY = colsMeta.length ? colsMeta[0].baseY - 12 : h - 46;
    const floorY = colsMeta.length ? colsMeta[0].baseY + 2 : h - 32;
    const maxChamberH = Math.max(82, floorY - 38);
    peakOverlay = null;

    // 1. Atmospheric Lab Lighting Dome
    const dome = b.createRadialGradient(w * 0.5, floorY, 10, w * 0.5, deckY * 0.7, Math.max(w, h) * 0.72);
    if (isLight) {
      dome.addColorStop(0, 'rgba(14,165,233,0.10)');
      dome.addColorStop(0.65, 'rgba(56,189,248,0.03)');
      dome.addColorStop(1, 'rgba(255,255,255,0)');
    } else {
      dome.addColorStop(0, 'rgba(45,212,191,0.12)');
      dome.addColorStop(0.55, 'rgba(14,38,72,0.22)');
      dome.addColorStop(1, 'rgba(4,9,20,0)');
    }
    b.fillStyle = dome;
    b.fillRect(0, 0, w, h);

    // 2. 3D Perspective Lab Floor
    const flg = b.createLinearGradient(0, deckY, 0, h);
    flg.addColorStop(0, isLight ? 'rgba(148,163,184,0.10)' : 'rgba(14,32,58,0.42)');
    flg.addColorStop(0.5, isLight ? 'rgba(148,163,184,0.20)' : 'rgba(7,16,32,0.82)');
    flg.addColorStop(1, isLight ? 'rgba(148,163,184,0.28)' : 'rgba(4,9,19,0.96)');
    b.fillStyle = flg;
    b.fillRect(0, deckY, w, h - deckY);

    const hLine = b.createLinearGradient(0, deckY, w, deckY);
    hLine.addColorStop(0, 'rgba(56,189,248,0)');
    hLine.addColorStop(0.2, isLight ? 'rgba(14,165,233,0.24)' : 'rgba(56,189,248,0.32)');
    hLine.addColorStop(0.5, isLight ? 'rgba(16,185,129,0.30)' : 'rgba(72,220,176,0.42)');
    hLine.addColorStop(0.8, isLight ? 'rgba(14,165,233,0.24)' : 'rgba(56,189,248,0.32)');
    hLine.addColorStop(1, 'rgba(56,189,248,0)');
    b.fillStyle = hLine;
    b.fillRect(0, deckY, w, 1.3);

    b.lineWidth = 0.8;
    for (let i = 1; i <= 4; i++) {
      const u = i / 4;
      const y = deckY + u * u * (h - deckY);
      b.strokeStyle = isLight ? `rgba(15,23,42,${(0.05 * u).toFixed(3)})` : `rgba(56,189,248,${(0.11 * u).toFixed(3)})`;
      b.beginPath();
      b.moveTo(0, y);
      b.lineTo(w, y);
      b.stroke();
    }
    const vx = w * 0.5;
    b.strokeStyle = isLight ? 'rgba(15,23,42,0.045)' : 'rgba(56,189,248,0.065)';
    b.beginPath();
    for (let i = -8; i <= 8; i++) {
      b.moveTo(vx + i * w * 0.06, deckY);
      b.lineTo(vx + i * w * 0.145, h);
    }
    b.stroke();

    if (!colsMeta.length) return;

    const ridgePts = [];
    const focusPts = [];

    for (let i = 0; i < colsMeta.length; i++) {
      const col = colsMeta[i];
      if (col.cx < -60 || col.cx > w + 60) continue;

      const matchItem = activeKey ? col.items.find((it) => it.key === activeKey) : null;
      const dimmed = Boolean(activeKey && !matchItem);
      const rgb = matchItem ? hexToRgb(matchItem.col) : col.rgb;
      const [R, G, B] = rgb;
      const rgba = (a) => `rgba(${R},${G},${B},${a.toFixed(3)})`;
      const isHov = i === hoverColIdx;
      const maxSafeH = Math.max(30, floorY - (col.totBot + (col.isPeak ? 12 : 6)));
      const chamberH = Math.min(maxSafeH, Math.max(32, (0.20 + 0.80 * col.frac) * maxChamberH));
      const topY = floorY - chamberH;
      const rx = clamp(col.w * 0.37, 18, 34);
      const ry = clamp(rx * 0.23, 4.2, 7.6);
      const alphaScale = dimmed ? 0.22 : isHov || col.isPeak || matchItem ? 1.15 : 0.85;

      ridgePts.push({ x: col.cx, y: topY, rgb, isPeak: col.isPeak });
      if (matchItem) focusPts.push({ x: col.cx, y: matchItem.cy, rgb });
      if (col.isPeak && !dimmed) peakOverlay = { cx: col.cx, topY, chamberH, rx, ry, R, G, B };

      const cylG = b.createLinearGradient(col.cx - rx, topY, col.cx + rx, topY);
      cylG.addColorStop(0, rgba(0.16 * alphaScale));
      cylG.addColorStop(0.22, rgba(0.05 * alphaScale));
      cylG.addColorStop(0.5, rgba(0.02 * alphaScale));
      cylG.addColorStop(0.78, rgba(0.06 * alphaScale));
      cylG.addColorStop(1, rgba(0.18 * alphaScale));

      const vertFade = b.createLinearGradient(0, topY, 0, floorY);
      vertFade.addColorStop(0, rgba((col.isPeak || matchItem ? 0.14 : 0.07) * alphaScale));
      vertFade.addColorStop(0.65, rgba(0.06 * alphaScale));
      vertFade.addColorStop(1, rgba(0.24 * alphaScale));

      b.fillStyle = vertFade;
      b.fillRect(col.cx - rx, topY, rx * 2, chamberH);
      b.fillStyle = cylG;
      b.fillRect(col.cx - rx, topY, rx * 2, chamberH);

      const edgeGrad = b.createLinearGradient(0, topY, 0, floorY);
      edgeGrad.addColorStop(0, rgba(0.04 * alphaScale));
      edgeGrad.addColorStop(0.35, rgba(0.26 * alphaScale));
      edgeGrad.addColorStop(1, rgba(0.45 * alphaScale));
      b.strokeStyle = edgeGrad;
      b.lineWidth = col.isPeak || isHov || matchItem ? 1.2 : 0.85;
      b.beginPath();
      b.moveTo(col.cx - rx, topY);
      b.lineTo(col.cx - rx, floorY);
      b.moveTo(col.cx + rx, topY);
      b.lineTo(col.cx + rx, floorY);
      b.stroke();

      b.strokeStyle = rgba((col.isPeak || matchItem ? 0.56 : 0.24) * alphaScale);
      b.lineWidth = col.isPeak || matchItem ? 1.25 : 0.85;
      b.beginPath();
      b.ellipse(col.cx, topY, rx, ry * 0.78, 0, 0, tau);
      b.stroke();

      const pool = b.createRadialGradient(col.cx, floorY + 2, 2, col.cx, floorY + 2, rx * 1.42);
      pool.addColorStop(0, rgba((col.isPeak || isHov || matchItem ? 0.48 : 0.28) * alphaScale));
      pool.addColorStop(1, rgba(0));
      b.fillStyle = pool;
      b.beginPath();
      b.ellipse(col.cx, floorY + 2, rx * 1.42, ry * 1.5, 0, 0, tau);
      b.fill();

      const skirtH = 5.5;
      b.fillStyle = isLight ? 'rgba(15,23,42,0.18)' : 'rgba(6,15,30,0.86)';
      b.beginPath();
      b.ellipse(col.cx, floorY + skirtH, rx * 1.04, ry, 0, 0, Math.PI);
      b.lineTo(col.cx - rx * 1.04, floorY);
      b.ellipse(col.cx, floorY, rx * 1.04, ry, 0, Math.PI, 0, true);
      b.closePath();
      b.fill();

      b.fillStyle = rgba(0.18 * alphaScale);
      b.strokeStyle = rgba((col.isPeak || isHov || matchItem ? 0.92 : 0.56) * alphaScale);
      b.lineWidth = col.isPeak || isHov || matchItem ? 1.5 : 1.05;
      b.beginPath();
      b.ellipse(col.cx, floorY, rx * 1.04, ry, 0, 0, tau);
      b.fill();
      b.stroke();

      b.strokeStyle = `rgba(236,253,245,${(0.45 * alphaScale).toFixed(2)})`;
      b.lineWidth = 0.8;
      b.beginPath();
      b.ellipse(col.cx, floorY, rx * 0.62, ry * 0.58, 0, 0, tau);
      b.stroke();
    }

    const ribbon = focusPts.length >= 2 ? focusPts : ridgePts;
    if (ribbon.length >= 2) {
      const [R, G, B] = focusPts.length >= 2 ? focusPts[0].rgb : [72, 220, 176];
      b.save();
      b.beginPath();
      b.moveTo(ribbon[0].x, ribbon[0].y);
      for (let i = 1; i < ribbon.length; i++) {
        const prev = ribbon[i - 1], cur = ribbon[i];
        const mx = (prev.x + cur.x) * 0.5;
        b.bezierCurveTo(mx, prev.y, mx, cur.y, cur.x, cur.y);
      }
      b.strokeStyle = `rgba(${R},${G},${B},${focusPts.length >= 2 ? 0.28 : 0.14})`;
      b.lineWidth = focusPts.length >= 2 ? 6.5 : 4.5;
      b.stroke();
      b.strokeStyle = `rgba(${R},${G},${B},${focusPts.length >= 2 ? 0.88 : 0.42})`;
      b.lineWidth = focusPts.length >= 2 ? 1.8 : 1.2;
      b.stroke();
      if (focusPts.length >= 2) {
        b.fillStyle = `rgb(${R},${G},${B})`;
        for (const pt of focusPts) {
          b.beginPath();
          b.arc(pt.x, pt.y, 3.2, 0, tau);
          b.fill();
        }
      }
      b.restore();
    }
  };

  const evict = () => {
    staticLayer = releaseCanvas(staticLayer);
    staticKey = '';
  };

  const s = scene(
    canvas,
    (w, h, dt, reduce) => {
      if (!reduce) t += dt;
      if (measuredW !== w || measuredH !== h || performance.now() <= measureUntil) {
        measureCols();
        measuredW = w;
        measuredH = h;
      }
      const isLight = document.documentElement.dataset.theme === 'light';
      const key = `${w}:${h}:${canvas.width}:${canvas.height}:${isLight ? 1 : 0}:${activeKey}:${hoverColIdx}:${layoutEpoch}`;
      if (key !== staticKey || !staticLayer) {
        bakeStaticLab(w, h, isLight);
        staticKey = key;
      }

      ctx.clearRect(0, 0, w, h);
      ctx.drawImage(staticLayer.canvas, 0, 0, w, h);

      const floorY = colsMeta.length ? colsMeta[0].baseY + 2 : h - 32;
      const maxChamberH = Math.max(82, floorY - 38);

      if (peakOverlay) {
        const pk = peakOverlay;
        const pulse = reduce ? 0.5 : 0.5 + 0.5 * Math.sin(t * 2.4);
        const scanY = pk.topY + (reduce ? 0.35 : (t * 0.28) % 1) * pk.chamberH;
        ctx.strokeStyle = `rgba(${pk.R},${pk.G},${pk.B},${(0.22 + 0.25 * pulse).toFixed(3)})`;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.ellipse(pk.cx, scanY, pk.rx * 0.96, pk.ry * 0.72, 0, 0, tau);
        ctx.stroke();

        ctx.strokeStyle = `rgba(134,239,172,${(0.55 + 0.35 * pulse).toFixed(2)})`;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.ellipse(pk.cx, pk.topY - 4, pk.rx * 0.72, pk.ry * 0.62, 0, 0, tau);
        ctx.stroke();
      }

      if (!reduce) {
        for (let i = 0; i < motes.length; i++) {
          const m = motes[i];
          const prog = (m.u + t * m.sp) % 1;
          const mx = m.x * w + Math.sin(t * 1.1 + m.ph) * 6;
          const my = floorY - prog * maxChamberH;
          const ma = Math.sin(prog * Math.PI) * (isLight ? 0.38 : 0.58);
          ctx.fillStyle = `rgba(147,235,255,${ma.toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(mx, my, m.r, 0, tau);
          ctx.fill();
        }
      }

      return !reduce && 'ambient';
    },
    evict,
    30,
    20,
    evict
  );

  if (scroller) {
    s.on(scroller, 'scroll', () => { measuredW = 0; s.redraw(); }, { passive: true });
  }
  const refresh = () => { measuredW = 0; measureUntil = performance.now() + 270; s.redraw(); };
  s.on(stage, 'transitionend', refresh);
  s.on(document.fonts, 'loadingdone', refresh);
  stage.querySelectorAll('.elem-day-col').forEach((colEl, idx) => {
    s.on(colEl, 'pointerenter', () => {
      measureUntil = performance.now() + 270;
      hoverColIdx = idx;
      s.redraw();
    });
    s.on(colEl, 'pointerleave', () => {
      if (hoverColIdx === idx) {
        measureUntil = performance.now() + 270;
        hoverColIdx = -1;
        s.redraw();
      }
    });
  });

  return {
    setFocus(key) {
      measureUntil = performance.now() + 270;
      activeKey = key || '';
      s.redraw();
    },
    redraw: refresh,
  };
}
