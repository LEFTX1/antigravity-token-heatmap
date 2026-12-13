// Vector Data Visualization Modules: Tri-Rings & Hexagon Radar

let _chartUid = 0;

export function renderTriRingsSvg(todayRing = {}, size = 116) {
  const fPct = Math.min(1, Number(todayRing.freshPct || 0) / 100);
  const cPct = Math.min(1, Number(todayRing.callsPct || 0) / 100);
  const sPct = todayRing.streakActive ? 1 : 0;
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
      const fillLen = Math.max(0, circ * rg.pct);
      const theta=Math.PI*2*rg.pct;
      const endX=60+rg.r*Math.sin(theta),endY=60-rg.r*Math.cos(theta);
      return `
        <circle cx="60" cy="60" r="${rg.r}" fill="none" stroke="var(--border)" stroke-width="7.5" opacity="0.45"/>
        <g opacity="${fillLen>0?1:0}">
        <circle cx="60" cy="60" r="${rg.r}" fill="none" stroke="url(#${rg.id})" stroke-width="7.5" stroke-linecap="round"
          stroke-dasharray="${fillLen.toFixed(1)} ${circ.toFixed(1)}" transform="rotate(-90 60 60)"/>
        <circle cx="${endX}" cy="${endY}" r="2.4" fill="#f4fffe" stroke="${rg.c2}" stroke-width="1.1"/></g>`;
    })
    .join('');

  return `<svg width="${size}" height="${size}" viewBox="0 0 120 120" class="tri-rings-svg" role="img" aria-label="今日三色闭环">
    <defs>${defs}</defs>
    <circle cx="60" cy="60" r="56" stroke="var(--fg-muted)" stroke-dasharray=".84 6.49" stroke-width="2.6" fill="none" opacity=".45"/>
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
        <g transform="translate(${lx.toFixed(1)}, ${ly.toFixed(1)})" class="radar-axis-badge ${actCls}" data-radar-key="${ax.key}" tabindex="0" role="button" aria-label="查看${ax.label}详情">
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
    <circle cx="${cx}" cy="${cy}" r="${maxR+3}" stroke="var(--fg-muted)" stroke-width="2.5" fill="none" stroke-dasharray=".8 6.635" opacity=".28"/>
    ${grids}
    ${baseline100Ring}
    ${spokes}
    <g class="kin-radar-sweep" style="transform-origin:${cx}px ${cy}px">
      <path d="M${cx},${cy} L${cx},${cy - maxR} A${maxR},${maxR} 0 0,1 ${cx + Math.round(maxR * 0.72)},${cy - Math.round(maxR * 0.69)} Z" fill="url(#${beamId})"/>
    </g>
    <polygon class="radar-poly" points="${polyPts}" fill="url(#${fillId})" stroke="var(--accent)" stroke-width="2" stroke-linejoin="round"/>
    <circle cx="${cx}" cy="${cy}" r="2" fill="var(--accent)" pointer-events="none"/>
    ${nodesAndLabels}
  </svg>`;
}
