// 3D Circadian Sky Observatory (24H) & 3D Isometric Weekly Crystal Monoliths
// Cross-linked interactive equalizer:
// - Hovering 24H bars smoothly updates inline readout bar + floating cap tag (no blocking popups)
// - Hovering/clicking 4 phase pods highlights the entire phase band (00-05, 06-11, 12-18, 19-23)
// - Clicking any Weekly Monolith cross-filters the 24H skyline to that weekday via data.punchcard[d][h]
//   with silky spring-interpolated bar morphing!
import { scene, random, tau, clamp, bitmap, releaseCanvas } from './scene.js';
import { bindWeekPlayer } from './week_player.js';
import { readWeek } from './week_score.js';
import { fmtNum } from '../utils/format.js';

const WD_NAMES = ['周一', '周二', '周三', '周四', '周五', '周六', '周日'];
const PHASES = [
  { key: 'dawn', lbl: '凌晨', lo: 0, hi: 5, col: '#a3e635' },
  { key: 'morn', lbl: '上午', lo: 6, hi: 11, col: '#fbbf24' },
  { key: 'aft', lbl: '下午', lo: 12, hi: 18, col: '#38bdf8' },
  { key: 'eve', lbl: '夜晚', lo: 19, hi: 23, col: '#c084fc' },
];

function drawPrism3D(ctx, x, baseY, bw, bh, dx, dy, colors, { active = false, hover = false, dim = false, isLight = false, floorY = baseY } = {}) {
  const topY = baseY - bh;
  const { frontTop, frontBot, sideTop, sideBot, cap, glow } = colors;
  ctx.save();
  if (dim) ctx.globalAlpha = isLight ? 0.30 : 0.24;

  // Floor reflection
  const refH = Math.min(22, bh * 0.30);
  const rg = ctx.createLinearGradient(x, floorY, x, floorY + refH);
  rg.addColorStop(0, glow.replace('ALPHA', isLight ? '0.18' : active || hover ? '0.42' : '0.22'));
  rg.addColorStop(1, glow.replace('ALPHA', '0'));
  ctx.fillStyle = rg;
  ctx.beginPath();
  ctx.moveTo(x, floorY);
  ctx.lineTo(x + bw, floorY);
  ctx.lineTo(x + bw + dx * 0.7, floorY + refH);
  ctx.lineTo(x + dx * 0.7, floorY + refH);
  ctx.closePath();
  ctx.fill();

  // Base halo
  ctx.fillStyle = glow.replace('ALPHA', active ? '0.44' : hover ? '0.32' : '0.14');
  ctx.beginPath();
  ctx.ellipse(x + bw * 0.5 + dx * 0.35, baseY + 1, bw * 0.64, Math.max(2, dy * 0.5), 0, 0, tau);
  ctx.fill();

  // Right depth face
  const sg = ctx.createLinearGradient(0, topY, 0, baseY);
  sg.addColorStop(0, sideTop);
  sg.addColorStop(1, sideBot);
  ctx.fillStyle = sg;
  ctx.beginPath();
  ctx.moveTo(x + bw, topY);
  ctx.lineTo(x + bw + dx, topY - dy);
  ctx.lineTo(x + bw + dx, baseY - dy);
  ctx.lineTo(x + bw, baseY);
  ctx.closePath();
  ctx.fill();

  // Front lit face
  const fg = ctx.createLinearGradient(x, topY, x + bw, baseY);
  fg.addColorStop(0, frontTop);
  fg.addColorStop(1, frontBot);
  ctx.fillStyle = fg;
  ctx.fillRect(x, topY, bw, bh);

  // Specular bevel highlight
  ctx.fillStyle = isLight ? 'rgba(255,255,255,0.45)' : 'rgba(255,255,255,0.28)';
  ctx.fillRect(x + 1, topY + 1, Math.max(1.2, bw * 0.14), Math.max(0, bh - 2));

  // Top beveled cap
  ctx.fillStyle = cap;
  ctx.beginPath();
  ctx.moveTo(x, topY);
  ctx.lineTo(x + dx, topY - dy);
  ctx.lineTo(x + bw + dx, topY - dy);
  ctx.lineTo(x + bw, topY);
  ctx.closePath();
  ctx.fill();

  if (active || hover) {
    ctx.strokeStyle = active ? '#ecfdf5' : 'rgba(226,248,255,0.82)';
    ctx.lineWidth = active ? 1.35 : 1;
    ctx.beginPath();
    ctx.moveTo(x, baseY);
    ctx.lineTo(x, topY);
    ctx.lineTo(x + dx, topY - dy);
    ctx.lineTo(x + bw + dx, topY - dy);
    ctx.lineTo(x + bw, topY);
    ctx.lineTo(x, topY);
    ctx.stroke();
  }
  ctx.restore();
}

function hourPalette(ratio, isPeak, isLight, accentTint = null) {
  if (accentTint === 'wknd' && ratio > 0.025) {
    return {
      frontTop: isPeak ? '#fde047' : '#fdba74',
      frontBot: '#c2410c',
      sideTop: '#fb923c',
      sideBot: '#7c2d12',
      cap: '#fef3c7',
      glow: 'rgba(251,146,60,ALPHA)',
    };
  }
  if (isPeak || ratio >= 0.85) {
    return {
      frontTop: '#e9ff58',
      frontBot: '#22c55e',
      sideTop: '#9be82c',
      sideBot: '#15803d',
      cap: '#f7ffb0',
      glow: 'rgba(186,255,74,ALPHA)',
    };
  }
  if (ratio >= 0.58) {
    return {
      frontTop: '#67f586',
      frontBot: '#10b981',
      sideTop: '#2dd471',
      sideBot: '#047857',
      cap: '#bbf7d0',
      glow: 'rgba(61,224,102,ALPHA)',
    };
  }
  if (ratio >= 0.30) {
    return {
      frontTop: '#34d399',
      frontBot: '#0f766e',
      sideTop: '#14b8a6',
      sideBot: '#115e59',
      cap: '#99f6e4',
      glow: 'rgba(45,212,191,ALPHA)',
    };
  }
  if (ratio > 0.04) {
    return {
      frontTop: isLight ? '#38bdf8' : '#1d9b94',
      frontBot: isLight ? '#0369a1' : '#0f3b4c',
      sideTop: isLight ? '#0284c7' : '#136b70',
      sideBot: isLight ? '#0c4a6e' : '#092434',
      cap: isLight ? '#bae6fd' : '#5eead4',
      glow: 'rgba(56,189,248,ALPHA)',
    };
  }
  return {
    frontTop: isLight ? '#94a3b8' : '#1e334a',
    frontBot: isLight ? '#64748b' : '#0f1c2e',
    sideTop: isLight ? '#64748b' : '#152538',
    sideBot: isLight ? '#475569' : '#09121e',
    cap: isLight ? '#cbd5e1' : '#334e6e',
    glow: 'rgba(100,116,139,ALPHA)',
  };
}

export function bindRhythmStages(scope, data, { state, onSelectHour } = {}) {
  if (!scope || !data) return null;
  const {wdMatrix,wdTotals,hasPunch,baseCalls,baseFresh}=readWeek(data);
  const wdSum = Math.max(1, wdTotals.reduce((a, b) => a + b, 0));
  const wdMax = Math.max(1, ...wdTotals);
  const topWd = wdTotals.indexOf(wdMax);

  // Shared cross-filter & hover state across 24H, 4 phases, and 7D monoliths
  let selectedWd = -1; // -1 = all 7 days, 0..6 = Mon..Sun
  let musicWd=-1,musicHr=-1;
  const viewDay=()=>musicWd>=0?musicWd:selectedWd;
  let hoverWd = -1;
  let hoverHr = -1;
  let pinnedHr = state?.selectedHour !== null && state?.selectedHour !== undefined ? Number(state.selectedHour) : -1;
  let hoverPhase = -1; // 0..3
  let pinnedPhase = -1; // 0..3

  const activeCalls = () => (viewDay() >= 0 && hasPunch ? wdMatrix[viewDay()] : baseCalls);
  const activeTotal = () => Math.max(1, activeCalls().reduce((a, b) => a + b, 0));
  const activePeak = () => {
    const arr = activeCalls();
    let best = 0;
    for (let i = 1; i < 24; i++) if (arr[i] > arr[best]) best = i;
    return best;
  };

  // Inline focus bar updater (instant hover feedback, ZERO blocking popups!)
  const focusBar = scope.querySelector('#hourly-focus-bar');
  const phaseBtns = [...scope.querySelectorAll('[data-phase-idx]')];
  const wdHintEl = scope.querySelector('[data-rhythm-wd-chip]');

  const updateInlineReadout = () => {
    const calls = activeCalls();
    const sum = activeTotal();
    const peak = activePeak();
    const wdTag = musicWd>=0 ? '<span class="sec-chip accent">♫ '+WD_NAMES[musicWd]+'</span>' :
      selectedWd >= 0
        ? `<button type="button" class="rhythm-filter-chip" data-clear-wd="1" title="点击恢复全周 7 天数据">仅看 ${WD_NAMES[selectedWd]} ×</button>`
        : '';

    if (wdHintEl) {
      wdHintEl.textContent = musicWd>=0 ? '正在演奏 '+WD_NAMES[musicWd]+' · 点击星期柱可查看其他日期' : selectedWd >= 0 ? `正在查看 ${WD_NAMES[selectedWd]} 24H 分布 · 再次点击恢复全周` : '点击任意星期柱，切换上方 24H 分布';
    }

    // Update phase pod percentages dynamically when filtered by weekday!
    phaseBtns.forEach((btn, idx) => {
      const ph = PHASES[idx];
      let phSum = 0;
      for (let h = ph.lo; h <= ph.hi; h++) phSum += calls[h] || 0;
      const pct = ((phSum / sum) * 100).toFixed(1);
      const stEl = btn.querySelector('strong');
      const barEl = btn.querySelector('.phase-bar i');
      if (stEl) stEl.textContent = `${pct}%`;
      if (barEl) barEl.style.width = `${Math.max(4, Math.min(100, Number(pct)))}%`;
      const activePhase = hoverPhase >= 0 ? hoverPhase : pinnedPhase;
      btn.classList.toggle('is-active', activePhase === idx);
    });

    if (!focusBar) return;

    const activePhase = hoverPhase >= 0 ? hoverPhase : pinnedPhase;
    if (hoverHr < 0 && activePhase >= 0) {
      const ph = PHASES[activePhase];
      let phCalls = 0;
      let phFresh = 0;
      for (let h = ph.lo; h <= ph.hi; h++) {
        phCalls += calls[h] || 0;
        if (viewDay() < 0) phFresh += baseFresh[h] || 0;
      }
      const pct = ((phCalls / sum) * 100).toFixed(1);
      focusBar.innerHTML = `
        <span class="hf-left"><strong style="color:${ph.col}">${ph.lbl} ${String(ph.lo).padStart(2, '0')}:00–${String(ph.hi + 1).padStart(2, '0')}:00</strong><span class="sec-chip">${pct}%</span>${wdTag}</span>
        <span class="hf-metrics">
          <span class="ic-num">⚡ ${phCalls.toLocaleString()} 次</span>
          ${viewDay() < 0 && phFresh > 0 ? `<span class="ic-num">◈ ${fmtNum(phFresh)} 净耗</span>` : ''}
        </span>`;
      return;
    }

    const hr = hoverHr >= 0 ? hoverHr : musicHr>=0 ? musicHr : pinnedHr >= 0 ? pinnedHr : peak;
    const cnt = calls[hr] || 0;
    const pct = ((cnt / sum) * 100).toFixed(1);
    const isPeak = hr === peak && cnt > 0;
    const isPinned = hoverHr < 0 && pinnedHr === hr;
    const freshTxt = viewDay() < 0 ? `<span class="ic-num">◈ ${fmtNum(baseFresh[hr] || 0)} 净耗</span>` : '';
    focusBar.innerHTML = `
      <span class="hf-left"><strong>${String(hr).padStart(2, '0')}:00–${String((hr + 1) % 24).padStart(2, '0')}:00</strong>${
        isPeak ? '<span class="sec-chip accent">峰值</span>' : `<span class="sec-chip">${pct}%</span>`
      }${isPinned ? '<button type="button" class="rhythm-filter-chip" data-clear-hr="1" title="取消锁定">已锁定 ×</button>' : ''}${wdTag}</span>
      <span class="hf-metrics">
        <span class="ic-num">⚡ ${cnt.toLocaleString()} 次</span>
        ${freshTxt}
      </span>`;
  };

  // Delegate clicks on inline reset chips inside #hourly-focus-bar
  if (focusBar) {
    focusBar.addEventListener('click', (e) => {
      if (e.target.closest('[data-clear-wd]')) {
        selectedWd = -1;
        updateInlineReadout();
        triggerMorph();
      } else if (e.target.closest('[data-clear-hr]')) {
        pinnedHr = -1;
        if (state) state.selectedHour = null;
        updateInlineReadout();
        ctrl24?.activate?.();
        ctrl24?.redraw?.();
      }
    });
  }

  let ctrl24 = null;
  let ctrlW = null;
  const triggerMorph = () => {
    ctrl24?.activate?.();
    ctrl24?.redraw?.();
    ctrlW?.activate?.();
    ctrlW?.redraw?.();
  };

  const player=bindWeekPlayer(scope,wdMatrix,wdTotals,(day,hour)=>{
    const changed=musicWd!==day;
    musicWd=day;musicHr=hour;
    updateInlineReadout();
    ctrl24?.redraw();
    if(changed)ctrlW?.redraw();
  });
  // ── 1. 24H Circadian 3D Equalizer ─────────────────────────────────────────
  const c24 = scope.querySelector('[data-rhythm-24h]');
  if (c24) {
    const ctx = c24.getContext('2d');
    const rng = random(24031);
    const stars = Array.from({ length: 36 }, () => ({
      x: rng(),
      y: 0.05 + rng() * 0.4,
      r: 0.7 + rng() * 1.2,
      ph: rng() * tau,
      sp: 0.9 + rng() * 1.6,
    }));
    const sparks = Array.from({ length: 12 }, () => ({
      u: rng(),
      ox: (rng() - 0.5) * 16,
      sp: 0.25 + rng() * 0.35,
      r: 1.1 + rng() * 1.3,
    }));

    // Smoothly spring-interpolated bar height ratios [0..1] for morphing when switching weekdays!
    const initMax = Math.max(1, ...baseCalls);
    const dispRatio = baseCalls.map((v) => v / initMax);
    let t = 0;
    let geom24 = { padL: 16, slotW: 20, baseY: 140 };
    let isDragging24 = false;

    const hitHour = (e) => {
      const r = c24.getBoundingClientRect();
      const idx = Math.floor((e.clientX - r.left - geom24.padL) / Math.max(1, geom24.slotW));
      return idx >= 0 && idx < 24 ? idx : -1;
    };

    let layer, layerKey='';
    const freeColumns = () => {
      layer = releaseCanvas(layer);
      layerKey = '';
    };
    const s24 = scene(
      c24,
      (w, h, dt, reduce) => {
        if (!reduce) t += dt;
        const isLight = document.documentElement.dataset.theme === 'light';
        const calls = activeCalls();
        const maxV = Math.max(1, ...calls);
        const peak = activePeak();
        const focusHr = hoverHr >= 0 ? hoverHr : musicHr>=0 ? musicHr : pinnedHr >= 0 ? pinnedHr : peak;
        const activePhase = hoverPhase >= 0 ? hoverPhase : pinnedPhase;
        const sum = activeTotal();

        // Smooth morph interpolation
        let morphing = false;
        const k = reduce ? 1 : Math.min(1, dt * 11.5);
        for (let hr = 0; hr < 24; hr++) {
          const target = (calls[hr] || 0) / maxV;
          const diff = target - dispRatio[hr];
          if (Math.abs(diff) > 0.002) {
            dispRatio[hr] += diff * k;
            morphing = true;
          } else {
            dispRatio[hr] = target;
          }
        }

        const padL = Math.max(12, Math.round(w * 0.024));
        const padR = padL + 8;
        const innerW = Math.max(48, w - padL - padR);
        const slotW = innerW / 24;
        const baseY = h - 26;
        const maxBarH = Math.max(40, baseY - 42);
        geom24 = { padL, slotW, baseY };

        // Bake circadian sky, floor, moon/sun, spotlight & static columns into one cached layer.
        const bw = clamp(slotW * 0.64, 5, 25);
        const dx = clamp(bw * 0.34, 3, 7);
        const dy = clamp(dx * 0.58, 2, 4.5);
        const tint = viewDay() >= 5 ? 'wknd' : null;
        const deckTop = baseY - 12;

        const key=[w,h,c24.width,c24.height,viewDay(),isLight,focusHr,peak,hoverHr,activePhase,morphing?1:0].join('/');
        if(!layer||layer.canvas.width!==c24.width||layer.canvas.height!==c24.height){
          freeColumns();
          layer=bitmap(c24.width,c24.height);
          layer.setTransform(c24.width/w,0,0,c24.height/h,0,0);
          layerKey='';
        }
        if(key!==layerKey){
          layer.clearRect(0,0,w,h);
          const sky = layer.createLinearGradient(0, 0, w, 0);
          if (isLight) {
            sky.addColorStop(0.0, '#dce7f9');
            sky.addColorStop(0.24, '#e6e8fb');
            sky.addColorStop(0.32, '#fde7d3');
            sky.addColorStop(0.52, '#dcf2ff');
            sky.addColorStop(0.75, '#fde4cf');
            sky.addColorStop(0.88, '#dce5f7');
            sky.addColorStop(1.0, '#d6e0f5');
          } else {
            sky.addColorStop(0.0, '#071124');
            sky.addColorStop(0.22, '#0c1b36');
            sky.addColorStop(0.31, '#261b2f');
            sky.addColorStop(0.52, '#0d2945');
            sky.addColorStop(0.74, '#2a1c2e');
            sky.addColorStop(0.87, '#0b1830');
            sky.addColorStop(1.0, '#071124');
          }
          layer.fillStyle = sky;
          layer.fillRect(0, 0, w, baseY + 4);

          const vFade = layer.createLinearGradient(0, 0, 0, h);
          vFade.addColorStop(0, isLight ? 'rgba(255,255,255,0.08)' : 'rgba(2,6,18,0.30)');
          vFade.addColorStop(0.72, 'rgba(0,0,0,0)');
          vFade.addColorStop(1, isLight ? 'rgba(203,213,225,0.38)' : 'rgba(3,9,20,0.92)');
          layer.fillStyle = vFade;
          layer.fillRect(0, 0, w, h);

          const moonX = padL + (2.5 / 24) * innerW, moonY = 26 - Math.sin((2.5 / 24) * Math.PI) * 12;
          const sunX = padL + (12.5 / 24) * innerW, sunY = 26 - Math.sin((12.5 / 24) * Math.PI) * 12;
          layer.fillStyle = isLight ? '#4f46e5' : '#e0e7ff';
          layer.beginPath();
          layer.arc(moonX, moonY, 4.4, 0, tau);
          layer.fill();
          layer.fillStyle = isLight ? '#e2e8fa' : '#0b1932';
          layer.beginPath();
          layer.arc(moonX + 2.1, moonY - 1.2, 3.8, 0, tau);
          layer.fill();
          const sg2 = layer.createRadialGradient(sunX, sunY, 1, sunX, sunY, 14);
          sg2.addColorStop(0, 'rgba(253,224,71,0.56)');
          sg2.addColorStop(1, 'rgba(253,224,71,0)');
          layer.fillStyle = sg2;
          layer.beginPath();
          layer.arc(sunX, sunY, 14, 0, tau);
          layer.fill();
          layer.fillStyle = '#fde047';
          layer.beginPath();
          layer.arc(sunX, sunY, 4.2, 0, tau);
          layer.fill();

          if (activePhase >= 0 && hoverHr < 0) {
            const ph = PHASES[activePhase];
            const x0 = padL + ph.lo * slotW;
            const x1 = padL + (ph.hi + 1) * slotW;
            const curtain = layer.createLinearGradient(0, 10, 0, baseY);
            curtain.addColorStop(0, `${ph.col}08`);
            curtain.addColorStop(1, `${ph.col}26`);
            layer.fillStyle = curtain;
            layer.fillRect(x0, 10, x1 - x0, baseY - 10);
          }

          layer.fillStyle = isLight ? 'rgba(148,163,184,0.12)' : 'rgba(12,24,44,0.68)';
          layer.fillRect(0, deckTop, w, h - deckTop);
          layer.strokeStyle = isLight ? 'rgba(15,23,42,0.09)' : 'rgba(56,189,248,0.15)';
          layer.lineWidth = 1;
          layer.beginPath();
          layer.moveTo(0, deckTop);
          layer.lineTo(w, deckTop);
          layer.stroke();

          if (hoverHr >= 0 || activePhase < 0) {
            const spotCx = padL + (focusHr + 0.5) * slotW + 2;
            const beam = layer.createLinearGradient(spotCx, 10, spotCx, baseY);
            const isSpotPeak = focusHr === peak;
            beam.addColorStop(0, isSpotPeak ? 'rgba(217,249,157,0.02)' : 'rgba(56,189,248,0.02)');
            beam.addColorStop(0.55, isSpotPeak ? 'rgba(163,230,53,0.12)' : 'rgba(56,189,248,0.10)');
            beam.addColorStop(1, isSpotPeak ? 'rgba(61,224,102,0.22)' : 'rgba(56,189,248,0.18)');
            layer.fillStyle = beam;
            layer.beginPath();
            layer.moveTo(spotCx - slotW * 0.24, 12);
            layer.lineTo(spotCx + slotW * 0.24, 12);
            layer.lineTo(spotCx + slotW * 0.88, baseY + 2);
            layer.lineTo(spotCx - slotW * 0.88, baseY + 2);
            layer.closePath();
            layer.fill();
          }

          if(!morphing){
            for(let hr=0;hr<24;hr++){
              if(hr===focusHr||hr===peak)continue;
              const ratio=dispRatio[hr],inPhase=activePhase>=0&&hr>=PHASES[activePhase].lo&&hr<=PHASES[activePhase].hi;
              const bh=Math.max(4,(ratio>.005?.08+.92*ratio:.03)*maxBarH);
              const bx=padL+hr*slotW+(slotW-bw-dx*.5)*.5;
              drawPrism3D(layer,bx,baseY,bw,bh,dx,dy,hourPalette(ratio,false,isLight,tint),{
                active:inPhase&&hoverHr<0,dim:hoverHr<0&&activePhase>=0&&!inPhase,isLight
              });
            }
          }
          layerKey=key;
        }
        ctx.clearRect(0, 0, w, h);
        ctx.drawImage(layer.canvas,0,0,w,h);

        if (!isLight) {
          for (const s of stars) {
            const sx = s.x * w, sy = s.y * baseY;
            const hrIdx = Math.floor((sx - padL) / Math.max(1, slotW));
            if (hrIdx >= 0 && hrIdx < 24) {
              const rH = dispRatio[hrIdx] || 0;
              const topY = baseY - Math.max(4, (rH > 0.005 ? 0.08 + 0.92 * rH : 0.03) * maxBarH) - dy - 4;
              if (sy >= topY) continue;
            }
            const hrF = s.x * 24;
            const nightMask = hrF < 6.5 ? 1 - Math.max(0, (hrF - 4.5) / 2) : hrF > 18 ? Math.min(1, (hrF - 18) / 2.5) : 0.1;
            const tw = reduce ? 0.7 : 0.4 + 0.6 * Math.sin(t * s.sp + s.ph);
            ctx.fillStyle = `rgba(219,234,254,${(nightMask * tw * 0.72).toFixed(3)})`;
            ctx.beginPath();
            ctx.arc(sx, sy, s.r, 0, tau);
            ctx.fill();
          }
        }
        for (let hr = 0; hr < 24; hr++) {
          const cnt = calls[hr] || 0;
          const ratio = dispRatio[hr];
          const isAct = hr === focusHr && (hoverHr >= 0 || activePhase < 0);
          const isHov = hr === hoverHr;
          const inPhase = activePhase >= 0 && hr >= PHASES[activePhase].lo && hr <= PHASES[activePhase].hi;
          const isDim = hoverHr < 0 && activePhase >= 0 && !inPhase;
          const lift = isHov ? 4.5 : isAct ? 2 : 0;
          const breath = !reduce && (isAct || hr === peak) ? Math.sin(t * 2.2 + hr) * 1.2 : 0;
          const bh = Math.max(4, (ratio > 0.005 ? 0.08 + 0.92 * ratio : 0.03) * maxBarH + lift + breath);
          const bx = padL + hr * slotW + (slotW - bw - dx * 0.5) * 0.5;
          const topCx = bx + bw * 0.5 + dx * 0.5;
          if(morphing||hr===focusHr||hr===peak)
            drawPrism3D(ctx,bx,baseY,bw,bh,dx,dy,hourPalette(ratio, hr===peak, isLight, tint), {
            active: isAct || (inPhase && hoverHr < 0),
            hover: isHov,
            dim: isDim,
            isLight,
            floorY: baseY,
          });

          // Peak floating halo + rising sparks
          if (hr === peak && cnt > 0 && !isDim) {
            const ringY = baseY - bh - 9 + (reduce ? 0 : Math.sin(t * 2.4) * 2);
            ctx.strokeStyle = tint === 'wknd' ? 'rgba(253,186,116,0.88)' : isLight ? 'rgba(22,163,74,0.85)' : 'rgba(217,249,157,0.88)';
            ctx.lineWidth = 1.3;
            ctx.beginPath();
            ctx.ellipse(topCx, ringY, bw * 0.52, 2.8, 0, 0, tau);
            ctx.stroke();

            if (!reduce) {
              for (let i = 0; i < sparks.length; i++) {
                const sp = sparks[i];
                const prog = (sp.u + t * sp.sp) % 1;
                const sy = baseY - bh * (0.25 + prog * 0.9) - 5;
                const sx = topCx + sp.ox * (0.4 + 0.6 * prog);
                ctx.fillStyle = tint === 'wknd' ? `rgba(253,186,116,${((1 - prog) * 0.7).toFixed(2)})` : `rgba(217,249,157,${((1 - prog) * 0.7).toFixed(2)})`;
                ctx.beginPath();
                ctx.arc(sx, sy, sp.r * (1 - prog * 0.4), 0, tau);
                ctx.fill();
              }
            }
          }

          // Floating compact readout pill directly above hovered bar (never blocks neighbors!)
          if (isHov) {
            const pctStr = `${((cnt / sum) * 100).toFixed(1)}%`;
            const valStr = `${cnt.toLocaleString()}次 · ${pctStr}`;
            ctx.font = '800 10px Consolas, system-ui, sans-serif';
            const tw = ctx.measureText(valStr).width + 14;
            const px = clamp(topCx, padL + tw * 0.5, w - padR - tw * 0.5);
            const py = Math.max(18, baseY - bh - dy - 16);
            ctx.fillStyle = isLight ? 'rgba(15,23,42,0.88)' : 'rgba(4,16,28,0.92)';
            ctx.strokeStyle = isLight ? 'rgba(16,185,129,0.65)' : 'rgba(163,230,53,0.7)';
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.roundRect(px - tw * 0.5, py - 9.5, tw, 19, 9.5);
            ctx.fill();
            ctx.stroke();
            ctx.fillStyle = '#f8fafc';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(valStr, px, py);
          }

          // Hour tick labels
          if (hr % 3 === 0 || isAct || isHov) {
            const lbl = String(hr).padStart(2, '0');
            const lx = bx + bw * 0.5 + dx * 0.25;
            if (isAct || isHov) {
              ctx.fillStyle = isAct
                ? isLight ? 'rgba(22,163,74,0.16)' : 'rgba(61,224,102,0.22)'
                : isLight ? 'rgba(14,165,233,0.14)' : 'rgba(56,189,248,0.20)';
              ctx.beginPath();
              ctx.roundRect(lx - 11, baseY + 5.5, 22, 14, 6);
              ctx.fill();
            }
            ctx.font = `${isAct || isHov ? '800' : '600'} 10px Consolas, system-ui, sans-serif`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillStyle = isAct
              ? isLight ? '#15803d' : '#b7ff7a'
              : isHov
                ? isLight ? '#0369a1' : '#7dd3fc'
                : isLight ? '#475569' : '#7d93ad';
            ctx.fillText(lbl, lx, baseY + 12.5);
          }
        }

        if (reduce) return false;
        return morphing ? true : 'ambient';
      },
      freeColumns,
      60,
      20,
      freeColumns
    );

    ctrl24 = { redraw: s24.redraw, activate: s24.activate };
    s24.on(c24, 'pointerdown', (e) => {
      player?.detach();
      isDragging24 = true;
      const hr = hitHour(e);
      if (hr >= 0) {
        hoverHr = hr;
        pinnedHr = pinnedHr === hr ? -1 : hr;
        pinnedPhase = -1;
        if (state) state.selectedHour = pinnedHr >= 0 ? pinnedHr : null;
        updateInlineReadout();
        s24.activate();
        s24.redraw();
      }
    });
    s24.on(c24, 'pointermove', (e) => {
      const hr = hitHour(e);
      if (hr !== hoverHr) {
        hoverHr = hr;
        c24.style.cursor = hr >= 0 ? 'pointer' : 'default';
        if (isDragging24 && hr >= 0) {
          pinnedHr = hr;
          if (state) state.selectedHour = hr;
        }
        updateInlineReadout();
        s24.activate();
        s24.redraw();
      }
    });
    s24.on(window, 'pointerup', () => {
      isDragging24 = false;
    });
    s24.on(c24, 'pointerleave', () => {
      isDragging24 = false;
      if (hoverHr !== -1) {
        hoverHr = -1;
        updateInlineReadout();
        s24.redraw();
      }
    });
    s24.on(c24, 'keydown', (e) => {
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        e.preventDefault();
        player?.detach();
        const base = pinnedHr >= 0 ? pinnedHr : activePeak();
        pinnedHr = (base + (e.key === 'ArrowRight' ? 1 : 23)) % 24;
        pinnedPhase = -1;
        if (state) state.selectedHour = pinnedHr;
        updateInlineReadout();
        s24.activate();
        s24.redraw();
      }
    });
  }

  // ── 2. Weekly 3D Isometric Crystal Monoliths (Click to cross-filter 24H!) ──
  const cW = scope.querySelector('[data-rhythm-week]');
  if (cW) {
    const ctx = cW.getContext('2d');
    let tW = 0;
    let geomW = { padL: 16, slotW: 60 };

    const hitWd = (e) => {
      const r = cW.getBoundingClientRect();
      const idx = Math.floor((e.clientX - r.left - geomW.padL) / Math.max(1, geomW.slotW));
      return idx >= 0 && idx < 7 ? idx : -1;
    };

    let weekLayer, weekKey;
    const freeWeek = () => {
      weekLayer = releaseCanvas(weekLayer);
      weekKey = null;
    };
    const sW = scene(
      cW,
      (w, h, dt, reduce) => {
        if (!reduce) tW += dt;
        const isLight = document.documentElement.dataset.theme === 'light';
        const padL = Math.max(14, Math.round(w * 0.03));
        const padR = padL + 10;
        const innerW = Math.max(80, w - padL - padR);
        const slotW = innerW / 7;
        const baseY = h - 26;
        const maxBarH = Math.max(34, baseY - 41);
        geomW = { padL, slotW };

        ctx.clearRect(0, 0, w, h);

        const bw = clamp(slotW * 0.44, 18, 52);
        const dx = clamp(bw * 0.28, 6, 12);
        const dy = clamp(dx * 0.56, 3.5, 7);

        const day = viewDay();
        const moving = day >= 0 ? day : topWd;
        const key = [w, h, cW.width, cW.height, day, hoverWd, isLight].join('/');
        if (key !== weekKey) {
          if (!weekLayer || weekLayer.canvas.width !== cW.width || weekLayer.canvas.height !== cW.height) {
            freeWeek();
            weekLayer = bitmap(cW.width, cW.height);
          }
          const bg = weekLayer;
          bg.setTransform(cW.width/w, 0, 0, cW.height/h, 0, 0);
          bg.clearRect(0, 0, w, h);
          const floorTop = baseY - 16;
          const flg = bg.createLinearGradient(0, floorTop, 0, h);
          flg.addColorStop(0, isLight ? 'rgba(148,163,184,0.08)' : 'rgba(15,31,56,0.26)');
          flg.addColorStop(1, isLight ? 'rgba(148,163,184,0.20)' : 'rgba(4,10,22,0.88)');
          bg.fillStyle = flg;
          bg.fillRect(0, floorTop, w, h - floorTop);
  
          bg.strokeStyle = isLight ? 'rgba(15,23,42,0.08)' : 'rgba(148,163,184,0.13)';
          bg.lineWidth = 1;
          bg.beginPath();
          bg.moveTo(0, floorTop);
          bg.lineTo(w, floorTop);
          bg.stroke();
  
          for (let i = 0; i < 7; i++) if (i !== moving) column(bg, i);
          weekKey = key;
        }
        ctx.drawImage(weekLayer.canvas, 0, 0, w, h);
        if (moving >= 0) column(ctx, moving);

        function column(ctx, i) {
          const val = Number(wdTotals[i] || 0);
          const share = Math.round((val / wdSum) * 100);
          const ratio = val / wdMax;
          const isPeak = i === topWd && val > 0;
          const isWknd = i >= 5;
          const isSel = i === day;
          const isHov = i === hoverWd;
          const isDim = day >= 0 && !isSel && !isHov;
          const breath = !reduce && (isSel || (day < 0 && isPeak)) ? Math.sin(tW * 2.1) * 1.5 : 0;
          const bh = Math.max(10, (0.18 + 0.82 * ratio) * maxBarH + (isSel ? 5 : isHov ? 3.5 : 0) + breath);
          const bx = padL + i * slotW + (slotW - bw - dx * 0.5) * 0.5;
          const cx = bx + bw * 0.5 + dx * 0.45;

          const pal = isPeak
            ? { frontTop: '#86efac', frontBot: '#059669', sideTop: '#34d399', sideBot: '#065f46', cap: '#d9f99d', glow: 'rgba(61,224,102,ALPHA)' }
            : isWknd
              ? { frontTop: '#fdba74', frontBot: '#c2410c', sideTop: '#fb923c', sideBot: '#7c2d12', cap: '#ffedd5', glow: 'rgba(251,146,60,ALPHA)' }
              : { frontTop: '#7dd3fc', frontBot: '#0284c7', sideTop: '#38bdf8', sideBot: '#075985', cap: '#e0f2fe', glow: 'rgba(56,189,248,ALPHA)' };

          ctx.strokeStyle = pal.glow.replace('ALPHA', isSel ? '0.85' : isPeak || isHov ? '0.58' : '0.22');
          ctx.lineWidth = isSel ? 1.8 : isPeak || isHov ? 1.3 : 0.9;
          ctx.beginPath();
          ctx.ellipse(cx, baseY + 1, bw * 0.72, Math.max(3.5, dy * 0.68), 0, 0, tau);
          ctx.stroke();

          drawPrism3D(ctx, bx, baseY, bw, bh, dx, dy, pal, {
            active: isSel || (day < 0 && isPeak),
            hover: isHov,
            dim: isDim,
            isLight,
            floorY: baseY,
          });

          if (isSel || (day < 0 && isPeak)) {
            const ry = baseY - bh - dy - 7 + (reduce ? 0 : Math.sin(tW * 2.5) * 1.8);
            ctx.strokeStyle = isSel ? '#fde047' : isLight ? 'rgba(22,163,74,0.8)' : 'rgba(167,243,208,0.85)';
            ctx.lineWidth = 1.3;
            ctx.beginPath();
            ctx.ellipse(cx, ry, bw * 0.44, 3, 0, 0, tau);
            ctx.stroke();
          }

          // Top percentage or inline call count on hover/selection
          const topTxt = (isHov || isSel) && slotW>=75 ? `${share}% · ${val >= 1000 ? (val / 1000).toFixed(1) + 'k' : val}` : `${share}%`;
          ctx.font = `${isSel || isPeak || isHov ? '800' : '700'} 10.5px Consolas, system-ui, sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'bottom';
          ctx.fillStyle = isDim
            ? isLight ? '#94a3b8' : '#475569'
            : isSel
              ? isLight ? '#b45309' : '#fef08a'
              : isPeak
                ? isLight ? '#15803d' : '#86efac'
                : isWknd
                  ? isLight ? '#c2410c' : '#fdba74'
                  : isLight ? '#0369a1' : '#93c5fd';
          ctx.fillText(topTxt, cx, baseY - bh - dy - (isSel || isPeak ? 12 : 4),slotW-2);

          // Day label pill
          if (isSel) {
            ctx.fillStyle = isLight ? 'rgba(245,158,11,0.16)' : 'rgba(250,204,21,0.18)';
            ctx.beginPath();
            ctx.roundRect(cx - 18, baseY + 6, 36, 16, 7);
            ctx.fill();
          }
          ctx.font = `${isSel || isPeak || isHov ? '800' : '600'} 11px system-ui, sans-serif`;
          ctx.textBaseline = 'middle';
          ctx.fillStyle = isSel
            ? isLight ? '#b45309' : '#fef08a'
            : isPeak || isHov
              ? isLight ? '#0f172a' : '#f1f5f9'
              : isLight ? '#64748b' : '#8fa3bc';
          ctx.fillText(WD_NAMES[i], cx, baseY + 14);
        }

        return !reduce && 'ambient';
      },
      freeWeek,
      30,
      20,
      freeWeek
    );

    ctrlW = { redraw: sW.redraw, activate: sW.activate };
    sW.on(cW, 'pointermove', (e) => {
      const idx = hitWd(e);
      if (idx !== hoverWd) {
        hoverWd = idx;
        cW.style.cursor = idx >= 0 && hasPunch ? 'pointer' : 'default';
        sW.activate();
        sW.redraw();
      }
    });
    sW.on(cW, 'pointerleave', () => {
      if (hoverWd !== -1) {
        hoverWd = -1;
        sW.redraw();
      }
    });
    sW.on(cW, 'click', (e) => {
      if (!hasPunch) return;
      const idx = hitWd(e);
      if (idx >= 0) {
        player?.detach();
        selectedWd = selectedWd === idx ? -1 : idx;
        pinnedPhase = -1;
        updateInlineReadout();
        triggerMorph();
      }
    });
  }

  // ── 3. Interactive Phase Pods (Hover highlights whole 6h band; Click pins band!) ─
  phaseBtns.forEach((btn, idx) => {
    btn.addEventListener('pointerenter', () => {
      hoverPhase = idx;
      updateInlineReadout();
      ctrl24?.activate?.();
      ctrl24?.redraw?.();
    });
    btn.addEventListener('pointerleave', () => {
      if (hoverPhase === idx) {
        hoverPhase = -1;
        updateInlineReadout();
        ctrl24?.redraw?.();
      }
    });
    btn.addEventListener('click', () => {
      player?.detach();
      pinnedPhase = pinnedPhase === idx ? -1 : idx;
      pinnedHr = -1;
      if (state) state.selectedHour = null;
      updateInlineReadout();
      ctrl24?.activate?.();
      ctrl24?.redraw?.();
    });
  });

  updateInlineReadout();

  return {
    dispose(){player?.dispose()},
    syncFocus() {
      pinnedHr = state?.selectedHour !== null && state?.selectedHour !== undefined ? Number(state.selectedHour) : -1;
      updateInlineReadout();
      ctrl24?.redraw?.();
    },
  };
}
