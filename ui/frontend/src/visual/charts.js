// Vector Data Visualization Modules: Tri-Rings, Hexagon Radar, Weekly Model Stream, Recent Trend Curve
import { getModelBrandSpec } from './icons.js';

let _chartUid = 0;

export function renderTriRingsSvg(todayRing = {}, size = 116) {
  const fPct = Math.min(1, Number(todayRing.freshPct || 0) / 100);
  const cPct = Math.min(1, Number(todayRing.callsPct || 0) / 100);
  const sPct = todayRing.streakActive ? 1 : 0.15;
  const uidPrefix = ++_chartUid;

  const rings = [
    { r: 48, pct: fPct, c1: '#3de066', c2: '#10b981', id: `rg-${uidPrefix}-f` },
    { r: 37, pct: cPct, c1: '#38bdf8', c2: '#0ea5e9', id: `rg-${uidPrefix}-c` },
    { r: 26, pct: sPct, c1: '#f472b6', c2: '#fb923c', id: `rg-${uidPrefix}-s` },
  ];

  const defs = rings
    .map(
      (rg) =>
        `<linearGradient id="${rg.id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="${rg.c1}"/><stop offset="100%" stop-color="${rg.c2}"/></linearGradient>`
    )
    .join('');

  const arcs = rings
    .map((rg) => {
      const circ = 2 * Math.PI * rg.r;
      const fillLen = Math.max(2, circ * rg.pct);
      return `
        <circle cx="60" cy="60" r="${rg.r}" fill="none" stroke="var(--border)" stroke-width="7.5" opacity="0.45"/>
        <circle cx="60" cy="60" r="${rg.r}" fill="none" stroke="url(#${rg.id})" stroke-width="7.5" stroke-linecap="round"
          stroke-dasharray="${fillLen.toFixed(1)} ${circ.toFixed(1)}" transform="rotate(-90 60 60)"/>`;
    })
    .join('');

  return `<svg width="${size}" height="${size}" viewBox="0 0 120 120" class="tri-rings-svg" role="img" aria-label="今日三色闭环">
    <defs>${defs}</defs>
    ${arcs}
    <text x="60" y="56" text-anchor="middle" fill="var(--fg)" font-size="14" font-weight="900">${todayRing.freshPct || 0}%</text>
    ${
      todayRing.streakActive
        ? `<g transform="translate(60, 69)">
            <circle class="kin-sonar" cx="-12" cy="-2" r="3.6" fill="#3de066" opacity="0.38"/>
            <circle cx="-12" cy="-2" r="2.2" fill="#3de066"/>
            <text x="4" y="1" text-anchor="middle" fill="var(--fg-muted)" font-size="8.5" font-weight="700">今日</text>
          </g>`
        : `<text x="60" y="70" text-anchor="middle" fill="var(--fg-muted)" font-size="8.5" font-weight="700">今日</text>`
    }
  </svg>`;
}

export const RADAR_AXIS_META = {
  code: { short: '代码', color: '#34d399', ico: '<polyline points="-4,-2.8 -6.8,0 -4,2.8"/><polyline points="4,-2.8 6.8,0 4,2.8"/><line x1="1.3" y1="-4" x2="-1.3" y2="4"/>' },
  think: { short: '推演', color: '#c084fc', ico: '<path d="M-1,-4.5a2.7,2.7 0 0 0-2.7,3.1A2.5,2.5 0 0 0-5,1c0,1.1.7,2,1.8,2.4A2.5,2.5 0 0 0-1,5V-4.5zM1,-4.5a2.7,2.7 0 0 1 2.7,3.1A2.5,2.5 0 0 1 5,1c0,1.1-.7,2-1.8,2.4A2.5,2.5 0 0 1 1,5V-4.5z"/>' },
  cmd: { short: '终端', color: '#818cf8', ico: '<rect x="-5.8" y="-4" width="11.6" height="8" rx="1.8"/><polyline points="-3.1,-1.3 -0.8,0.5 -3.1,2.2"/><line x1="0.5" y1="2.2" x2="3.4" y2="2.2"/>' },
  scout: { short: '侦察', color: '#38bdf8', ico: '<circle cx="0" cy="0" r="1.4" fill="currentColor"/><ellipse cx="0" cy="0" rx="5.8" ry="2.5" transform="rotate(28)"/><ellipse cx="0" cy="0" rx="5.8" ry="2.5" transform="rotate(-28)"/>' },
  swarm: { short: '集群', color: '#2dd4bf', ico: '<circle cx="0" cy="-4" r="1.6"/><circle cx="-4" cy="3.8" r="1.6"/><circle cx="4" cy="3.8" r="1.6"/><path d="M0,-2.4V0.5M0,0.5H-4V2.2M0,0.5H4V2.2"/>' },
  endurance: { short: '耐力', color: '#fb923c', ico: '<path d="M0,-5.4c.9,2.1 3.1,3.1 3.1,5.8a3.1,3.1 0 1 1-6.2,0c0-1.3.7-2.5 1.5-3.3.2,1 .9,1.5 1.6,1.5 0-1.3-.4-2.7 0-4z" fill="currentColor" fill-opacity="0.25"/>' },
};

export function renderHexRadarSvg(radarStats = [], size = 248, activeKey = '') {
  const axes = Array.isArray(radarStats) && radarStats.length === 6
    ? radarStats
    : [
        { key: 'code', label: '代码', score: 60 },
        { key: 'think', label: '推演', score: 60 },
        { key: 'cmd', label: '终端', score: 60 },
        { key: 'scout', label: '侦察', score: 50 },
        { key: 'swarm', label: '集群', score: 55 },
        { key: 'endurance', label: '耐力', score: 65 },
      ];

  const cx = 165;
  const cy = 114;
  const maxR = 68;
  const maxScore = Math.max(100, ...axes.map((ax) => Number(ax.score || 0)));
  const hasOverdrive = maxScore > 100;

  const ptAt = (idx, frac) => {
    const a = (idx / 6) * Math.PI * 2 - Math.PI / 2;
    return [cx + Math.cos(a) * maxR * frac, cy + Math.sin(a) * maxR * frac];
  };

  const grids = [0.33, 0.66, 1.0]
    .map((f) => {
      const pts = axes.map((_, i) => ptAt(i, f).map((v) => v.toFixed(1)).join(',')).join(' ');
      return `<polygon points="${pts}" fill="none" stroke="var(--border)" stroke-width="${f === 1 ? 1.25 : 0.9}" opacity="${f === 1 ? 0.9 : 0.6}"/>`;
    })
    .join('');

  const baseline100Ring = hasOverdrive
    ? `<polygon points="${axes.map((_, i) => ptAt(i, 100 / maxScore).map((v) => v.toFixed(1)).join(',')).join(' ')}" fill="none" stroke="#fbbf24" stroke-width="1.15" stroke-dasharray="3.5 3" opacity="0.72"/>`
    : '';

  const spokes = axes
    .map((_, i) => {
      const [x2, y2] = ptAt(i, 1);
      return `<line x1="${cx}" y1="${cy}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="var(--border)" stroke-width="0.9" opacity="0.7"/>`;
    })
    .join('');

  const polyPts = axes
    .map((ax, i) => ptAt(i, Math.max(0.1, Number(ax.score || 0) / maxScore)).map((v) => v.toFixed(1)).join(','))
    .join(' ');

  const nodesAndLabels = axes
    .map((ax, i) => {
      const sc = Number(ax.score || 0);
      const isOver = sc > 100;
      const [nx, ny] = ptAt(i, Math.max(0.1, sc / maxScore));
      const [lx, ly] = ptAt(i, 1.38);
      const meta = RADAR_AXIS_META[ax.key] || RADAR_AXIS_META.code;
      const actCls = ax.key === activeKey ? 'is-active' : '';
      const badgeCol = isOver ? '#fbbf24' : meta.color;
      const pw = sc >= 100 ? 78 : 72;
      const halfW = pw / 2;
      return `
        <g class="radar-node-g ${actCls}" data-radar-key="${ax.key}" tabindex="0" role="button" aria-label="${ax.label} ${sc}分">
          <circle cx="${nx.toFixed(1)}" cy="${ny.toFixed(1)}" r="15" fill="transparent"/>
          <circle class="kin-sonar" cx="${nx.toFixed(1)}" cy="${ny.toFixed(1)}" r="${isOver ? 7.5 : 6.5}" fill="${badgeCol}" opacity="${isOver ? 0.34 : 0.26}"/>
          <circle class="radar-dot" cx="${nx.toFixed(1)}" cy="${ny.toFixed(1)}" r="${isOver ? 4.5 : 4}" fill="${badgeCol}" stroke="var(--surface)" stroke-width="1.6"/>
        </g>
        <g transform="translate(${lx.toFixed(1)}, ${ly.toFixed(1)})" class="radar-axis-badge ${actCls}" data-radar-key="${ax.key}" tabindex="0" role="button" aria-label="查看${ax.label}计算公式">
          <rect class="radar-pill-bg" x="${(-halfW).toFixed(1)}" y="-12.5" width="${pw}" height="25" rx="9" fill="var(--surface-sub)" stroke="${badgeCol}" stroke-opacity="${isOver ? 0.78 : 0.48}" stroke-width="${isOver ? 1.4 : 1.15}"/>
          <g transform="translate(${(-halfW + 13).toFixed(1)}, 0)" fill="none" stroke="${badgeCol}" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round">${meta.ico}</g>
          <text x="-2" y="3.5" text-anchor="middle" fill="var(--fg-muted)" font-size="10" font-weight="700" font-family="Microsoft YaHei,system-ui,sans-serif">${meta.short}</text>
          <text x="${(halfW - 14).toFixed(1)}" y="3.8" text-anchor="middle" fill="${badgeCol}" font-size="10.8" font-weight="900" font-family="system-ui,sans-serif">${sc}</text>
        </g>`;
    })
    .join('');

  const uidPrefix = ++_chartUid;
  const fillId = `hex-radar-fill-${uidPrefix}`;
  const beamId = `radar-beam-grad-${uidPrefix}`;

  return `<svg width="${size + 62}" height="${size - 20}" viewBox="0 0 330 228" class="hex-radar-svg" role="img" aria-label="六维能力雷达图">
    <defs>
      <radialGradient id="${fillId}" cx="50%" cy="50%" r="55%">
        <stop offset="0%" stop-color="${hasOverdrive ? '#fbbf24' : '#38bdf8'}" stop-opacity="0.42"/>
        <stop offset="100%" stop-color="#3de066" stop-opacity="0.16"/>
      </radialGradient>
      <linearGradient id="${beamId}" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#3de066" stop-opacity="0.34"/>
        <stop offset="100%" stop-color="#38bdf8" stop-opacity="0"/>
      </linearGradient>
    </defs>
    ${grids}
    ${baseline100Ring}
    ${spokes}
    <g class="kin-radar-sweep" style="transform-origin:${cx}px ${cy}px">
      <path d="M${cx},${cy} L${cx},${cy - maxR} A${maxR},${maxR} 0 0,1 ${cx + Math.round(maxR * 0.72)},${cy - Math.round(maxR * 0.69)} Z" fill="url(#${beamId})"/>
    </g>
    <polygon class="radar-poly" points="${polyPts}" fill="url(#${fillId})" stroke="var(--accent)" stroke-width="2" stroke-linejoin="round"/>
    ${nodesAndLabels}
  </svg>`;
}

export function renderWeeklyModelsSvg(weeklyModels = [], fmtNumFn) {
  const weeks = Array.isArray(weeklyModels) ? weeklyModels : [];
  if (!weeks.length) return '<div class="muted">暂无周趋势数据</div>';

  const maxW = Math.max(1, ...weeks.map((w) => Number(w.totalFresh || 0)));
  const n = weeks.length;
  const W = 460;
  const H = 192;
  const padL = 10;
  const padR = 10;
  const padT = 22;
  const padB = 24;
  const chartW = W - padL - padR;
  const chartH = H - padT - padB;
  const slotW = chartW / Math.max(1, n);
  const barW = Math.min(30, Math.max(12, slotW * 0.56));

  const gridLines = [0.33, 0.66, 1.0]
    .map((f) => {
      const y = (padT + chartH * (1 - f)).toFixed(1);
      return `<line x1="${padL}" y1="${y}" x2="${W - padR}" y2="${y}" stroke="var(--border)" stroke-width="0.9" stroke-dasharray="3 4" opacity="0.65"/>`;
    })
    .join('');

  const bars = weeks
    .map((w, idx) => {
      const cx = padL + idx * slotW + slotW / 2;
      const bx = cx - barW / 2;
      let yCursor = padT + chartH;
      const segRects = (w.segments || [])
        .map((seg) => {
          const fr = Number(seg.fresh || 0);
          const sh = (fr / maxW) * chartH;
          if (sh < 1) return '';
          yCursor -= sh;
          const brand = getModelBrandSpec(seg.model);
          const pct = Math.round((fr / Math.max(1, Number(w.totalFresh || 1))) * 100);
          return `<rect class="ag-svg-tip-target" x="${bx.toFixed(1)}" y="${yCursor.toFixed(1)}" width="${barW.toFixed(1)}" height="${Math.max(1.5, sh - 0.8).toFixed(1)}" rx="3" fill="${brand.color}" opacity="0.92" data-tip="${w.week} · 占比 ${pct}% · 模型 ${seg.model} · 净耗 ${fmtNumFn(fr)}" data-tip-color="${brand.color}"/>`;
        })
        .join('');

      const totalH = (Number(w.totalFresh || 0) / maxW) * chartH;
      const topY = Math.max(13, padT + chartH - totalH - 6);
      const isPeak = Number(w.totalFresh || 0) >= maxW;
      return `
        ${segRects}
        <text x="${cx.toFixed(1)}" y="${topY.toFixed(1)}" text-anchor="middle" fill="${isPeak ? 'var(--fg)' : 'var(--fg-muted)'}" font-size="9" font-weight="${isPeak ? 800 : 600}">${fmtNumFn(w.totalFresh)}</text>
        <text x="${cx.toFixed(1)}" y="${H - 6}" text-anchor="middle" fill="var(--fg-muted)" font-size="9.5" font-weight="600">${w.week}</text>`;
    })
    .join('');

  return `<svg width="100%" viewBox="0 0 ${W} ${H}" class="weekly-models-svg" role="img" aria-label="周模型算力演进">
    ${gridLines}
    <line x1="${padL}" y1="${padT + chartH}" x2="${W - padR}" y2="${padT + chartH}" stroke="var(--border)" stroke-width="1"/>
    ${bars}
  </svg>`;
}

export function renderRecentTrendSvg(daysMap = {}, lastDateStr = '', fmtNumFn) {
  const keys = Object.keys(daysMap || {}).sort();
  if (!keys.length) return '<div class="muted">暂无近期趋势</div>';

  const endStr = lastDateStr || keys[keys.length - 1];
  const [ey, em, ed] = endStr.split('-').map(Number);
  const endDt = new Date(ey, (em || 1) - 1, ed || 1);
  const series = [];
  for (let i = 13; i >= 0; i--) {
    const dt = new Date(endDt);
    dt.setDate(dt.getDate() - i);
    const y = dt.getFullYear();
    const m = String(dt.getMonth() + 1).padStart(2, '0');
    const d = String(dt.getDate()).padStart(2, '0');
    const k = `${y}-${m}-${d}`;
    const info = daysMap[k] || null;
    series.push({
      key: k,
      label: `${m}/${d}`,
      fresh: Number(info?.fresh || 0),
      calls: Number(info?.calls || 0),
    });
  }

  const maxV = Math.max(1, ...series.map((p) => p.fresh));
  const peakIdx = series.reduce((best, p, i) => (p.fresh > series[best].fresh ? i : best), 0);
  const W = 460;
  const H = 224;
  const padL = 16;
  const padR = 16;
  const padT = 28;
  const padB = 26;
  const chartW = W - padL - padR;
  const chartH = H - padT - padB;

  const coords = series.map((p, i) => ({
    ...p,
    x: padL + (i / Math.max(1, series.length - 1)) * chartW,
    y: padT + chartH - (p.fresh / maxV) * chartH,
  }));

  // Smooth monotone cubic Bezier path
  let lineD = `M ${coords[0].x.toFixed(1)} ${coords[0].y.toFixed(1)}`;
  for (let i = 1; i < coords.length; i++) {
    const p0 = coords[i - 1];
    const p1 = coords[i];
    const midX = ((p0.x + p1.x) / 2).toFixed(1);
    lineD += ` C ${midX} ${p0.y.toFixed(1)}, ${midX} ${p1.y.toFixed(1)}, ${p1.x.toFixed(1)} ${p1.y.toFixed(1)}`;
  }
  const baseY = (padT + chartH).toFixed(1);
  const areaD = `${lineD} L ${coords[coords.length - 1].x.toFixed(1)} ${baseY} L ${coords[0].x.toFixed(1)} ${baseY} Z`;

  const gridLines = [0.33, 0.66, 1.0]
    .map((f) => {
      const y = (padT + chartH * (1 - f)).toFixed(1);
      return `<line x1="${padL}" y1="${y}" x2="${W - padR}" y2="${y}" stroke="var(--border)" stroke-width="0.9" stroke-dasharray="3 4" opacity="0.65"/>`;
    })
    .join('');

  const dots = coords
    .map((pt, i) => {
      const isPeak = i === peakIdx && pt.fresh > 0;
      const showLbl = i === 0 || i === 4 || i === 9 || i === coords.length - 1;
      return `
        ${isPeak ? `<circle class="kin-sonar" cx="${pt.x.toFixed(1)}" cy="${pt.y.toFixed(1)}" r="7" fill="#3de066" opacity="0.32"/>` : ''}
        <circle cx="${pt.x.toFixed(1)}" cy="${pt.y.toFixed(1)}" r="${isPeak ? 4.2 : pt.fresh > 0 ? 2.8 : 1.8}" fill="${isPeak ? '#3de066' : pt.fresh > 0 ? '#38bdf8' : 'var(--border)'}" stroke="var(--surface)" stroke-width="1.3"/>
        <circle class="ag-svg-tip-target" cx="${pt.x.toFixed(1)}" cy="${pt.y.toFixed(1)}" r="11" fill="transparent" data-tip="${pt.key}${isPeak ? ' · 14日巅峰' : ''} · 净耗 ${fmtNumFn(pt.fresh)} · 交互 ${pt.calls.toLocaleString()} 次" data-tip-color="${isPeak ? '#3de066' : '#38bdf8'}"/>
        ${
          isPeak
            ? `<text x="${Math.min(W - 36, Math.max(36, pt.x)).toFixed(1)}" y="${Math.max(14, pt.y - 10).toFixed(1)}" text-anchor="middle" fill="var(--accent)" font-size="10" font-weight="800">${fmtNumFn(pt.fresh)}</text>`
            : ''
        }
        ${
          showLbl
            ? `<text x="${pt.x.toFixed(1)}" y="${H - 7}" text-anchor="${i === 0 ? 'start' : i === coords.length - 1 ? 'end' : 'middle'}" fill="var(--fg-muted)" font-size="9.5" font-weight="600">${pt.label}</text>`
            : ''
        }`;
    })
    .join('');

  return `<svg width="100%" viewBox="0 0 ${W} ${H}" class="trend-curve-svg" role="img" aria-label="近 14 天算力走势">
    <defs>
      <linearGradient id="trend-stroke" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0%" stop-color="#38bdf8"/>
        <stop offset="65%" stop-color="#3de066"/>
        <stop offset="100%" stop-color="#a3e635"/>
      </linearGradient>
      <linearGradient id="trend-fill" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#3de066" stop-opacity="0.34"/>
        <stop offset="100%" stop-color="#38bdf8" stop-opacity="0.02"/>
      </linearGradient>
    </defs>
    ${gridLines}
    <line x1="${padL}" y1="${baseY}" x2="${W - padR}" y2="${baseY}" stroke="var(--border)" stroke-width="1"/>
    <path d="${areaD}" fill="url(#trend-fill)"/>
    <path d="${lineD}" fill="none" stroke="url(#trend-stroke)" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>
    ${dots}
  </svg>`;
}
