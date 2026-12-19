// Rich Multi-Layer, Multi-Color Illustrated SVG Artworks & Brand-Faithful Emblems
// Designed for instant visual comprehension & tactile aesthetic craft in both Dark and Light themes.

let _artUid = 0;
const uid = (p) => `${p}-${++_artUid}`;
const lg = (id, stops, x2 = 1, y2 = 1) =>
  `<linearGradient id="${id}" x1="0" y1="0" x2="${x2}" y2="${y2}">${stops
    .map(([o, c]) => `<stop offset="${o}" stop-color="${c}"/>`)
    .join('')}</linearGradient>`;

/**
 * 1. Illustrated Mechanical Fulcrum Lever (1 : N Human-to-AI Output Leverage)
 */
export function renderLeverageArt(size = 44) {
  const g1 = uid('lev-beam');
  const g2 = uid('lev-cube');
  const g3 = uid('lev-base');
  return `<svg width="${size}" height="${size}" viewBox="0 0 48 48" class="art-svg" aria-hidden="true">
    <defs>${lg(g1, [['0%', '#38bdf8'], ['55%', '#34d399'], ['100%', '#a3e635']], 1, 0)}${lg(g2, [['0%', '#6ee7b7'], ['55%', '#10b981'], ['100%', '#0284c7']])}${lg(g3, [['0%', '#94a3b8'], ['100%', '#334155']], 0, 1)}</defs>
    <!-- Soft ambient glow -->
    <circle cx="33" cy="18" r="12" fill="#10b981" opacity="0.14"/>
    <!-- Metallic fulcrum pyramid base -->
    <polygon points="18,41 25,30 32,41" fill="url(#${g3})" stroke="rgba(255,255,255,0.22)" stroke-width="1" stroke-linejoin="round"/>
    <rect x="13" y="40" width="24" height="3.2" rx="1.6" fill="#475569"/>
    <!-- Animated tilted lever assembly -->
    <g class="kin-seesaw" style="transform-origin:25px 30px">
      <!-- Glowing lever bar -->
      <line x1="8" y1="34" x2="41" y2="23" stroke="url(#${g1})" stroke-width="3.6" stroke-linecap="round"/>
      <!-- Left: single human spark keycap -->
      <rect x="6" y="23.5" width="9" height="8" rx="2.5" fill="#38bdf8" fill-opacity="0.22" stroke="#38bdf8" stroke-width="1.5"/>
      <text x="10.5" y="29.6" text-anchor="middle" fill="#38bdf8" font-size="7" font-weight="900" font-family="system-ui">1</text>
      <!-- Right: towering AI crystalline prism payload -->
      <polygon points="34,7 43,12 43,21 34,26 25,21 25,12" fill="url(#${g2})" stroke="rgba(255,255,255,0.45)" stroke-width="1.1" stroke-linejoin="round"/>
      <polyline points="25,12 34,17 43,12" fill="none" stroke="rgba(255,255,255,0.55)" stroke-width="1.1"/>
      <line x1="34" y1="17" x2="34" y2="26" stroke="rgba(255,255,255,0.45)" stroke-width="1.1"/>
      <!-- Radiant energy star -->
      <path class="kin-twinkle" d="M39 5 L40 8 L43 9 L40 10 L39 13 L38 10 L35 9 L38 8 Z" fill="#fef08a"/>
    </g>
    <circle cx="25" cy="30" r="2.4" fill="#f8fafc" stroke="#0f172a" stroke-width="1.1"/>
  </svg>`;
}

/**
 * 2. Illustrated Luminous Glass Hourglass (Longest Continuous Coding Flow)
 */
export function renderFlowHourglassArt(size = 44) {
  const gCap = uid('fl-cap');
  const gSand = uid('fl-sand');
  const gGlass = uid('fl-glass');
  return `<svg width="${size}" height="${size}" viewBox="0 0 48 48" class="art-svg" aria-hidden="true">
    <defs>${lg(gCap, [['0%', '#38bdf8'], ['50%', '#818cf8'], ['100%', '#0284c7']], 1, 0)}${lg(gSand, [['0%', '#67e8f9'], ['100%', '#2563eb']], 0, 1)}${lg(gGlass, [['0%', 'rgba(125,211,252,0.28)'], ['100%', 'rgba(56,189,248,0.06)']])}</defs>
    <circle cx="24" cy="24" r="16" fill="#38bdf8" opacity="0.12"/>
    <!-- Glass vessel -->
    <path d="M14 9 H34 V14 C34 19 28 22 26 24 C28 26 34 29 34 34 V39 H14 V34 C14 29 20 26 22 24 C20 22 14 19 14 14 Z"
      fill="url(#${gGlass})" stroke="#38bdf8" stroke-width="1.6" stroke-linejoin="round"/>
    <!-- Top glowing sand -->
    <path d="M17.5 15 H30.5 C30 18.5 26.5 21 24 22.5 C21.5 21 18 18.5 17.5 15 Z" fill="url(#${gSand})" opacity="0.88"/>
    <!-- Falling neon stream -->
    <line class="kin-sand" x1="24" y1="23" x2="24" y2="34" stroke="#67e8f9" stroke-width="1.8" stroke-dasharray="2.5 2.5" stroke-linecap="round"/>
    <!-- Bottom accumulated flow pool -->
    <path d="M16.5 37.5 C19 32.5 22 31 24 31 C26 31 29 32.5 31.5 37.5 Z" fill="url(#${gSand})"/>
    <!-- Glass specular highlight -->
    <path d="M17 12 V15 C17 17.5 19 19.5 21 21" fill="none" stroke="rgba(255,255,255,0.55)" stroke-width="1.3" stroke-linecap="round"/>
    <!-- Top & bottom metallic caps -->
    <rect x="11" y="6" width="26" height="4" rx="2" fill="url(#${gCap})"/>
    <rect x="11" y="38" width="26" height="4" rx="2" fill="url(#${gCap})"/>
  </svg>`;
}

/**
 * 3. Illustrated Bug-Slayer & Auto-Heal Shield (Errors Self-Healed / Debugged)
 */
export function renderDebugHealArt(size = 44) {
  const gShield = uid('db-sh');
  const gCheck = uid('db-chk');
  const gBug = uid('db-bug');
  return `<svg width="${size}" height="${size}" viewBox="0 0 48 48" class="art-svg" aria-hidden="true">
    <defs>${lg(gShield, [['0%', '#c084fc'], ['100%', '#6366f1']])}${lg(gBug, [['0%', '#fb7185'], ['100%', '#e11d48']])}${lg(gCheck, [['0%', '#6ee7b7'], ['100%', '#10b981']])}</defs>
    <circle cx="24" cy="24" r="16" fill="#a855f7" opacity="0.13"/>
    <!-- Main armored shield -->
    <path d="M24 6 L39 12 V24 C39 33.5 32.5 39.5 24 43 C15.5 39.5 9 33.5 9 24 V12 Z"
      fill="url(#${gShield})" fill-opacity="0.18" stroke="url(#${gShield})" stroke-width="1.8" stroke-linejoin="round"/>
    <!-- Captured Glitch Bug inside -->
    <g opacity="0.88">
      <ellipse cx="22" cy="24.5" rx="6" ry="7.2" fill="url(#${gBug})"/>
      <circle cx="22" cy="16.5" r="3.2" fill="#f43f5e"/>
      <path d="M16 21 L12.5 19 M15.5 25 H12 M16.5 29 L13 31 M28 21 L31.5 19 M28.5 25 H32 M27.5 29 L31 31"
        stroke="#fb7185" stroke-width="1.5" stroke-linecap="round"/>
      <line x1="22" y1="18" x2="22" y2="31" stroke="rgba(255,255,255,0.45)" stroke-width="1.1"/>
    </g>
    <!-- Green Auto-Heal Verified Stamp overlapping bottom-right -->
    <circle cx="33" cy="33" r="8.5" fill="url(#${gCheck})" stroke="var(--surface)" stroke-width="2"/>
    <polyline points="29,33 32,36 37.5,30" fill="none" stroke="#ffffff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>
    <!-- Repair sparkle -->
    <path class="kin-twinkle" d="M37 8 L38 10.5 L40.5 11.5 L38 12.5 L37 15 L36 12.5 L33.5 11.5 L36 10.5 Z" fill="#e9d5ff"/>
  </svg>`;
}

/**
 * 4. Illustrated API Bill Receipt + Gold Dollar Coin + Green "省" Seal (Cache API Cost Saved)
 * Replaces the cryptic empty yellow circle with an unmistakable Receipt/Bill + Coin illustration!
 */
export function renderSavingsBillArt(size = 44) {
  const gPaper = uid('bl-p');
  const gCoin = uid('bl-c');
  const gSeal = uid('bl-s');
  return `<svg width="${size}" height="${size}" viewBox="0 0 48 48" class="art-svg" aria-hidden="true">
    <defs>${lg(gPaper, [['0%', '#f8fafc'], ['100%', '#cbd5e1']])}${lg(gCoin, [['0%', '#fef08a'], ['52%', '#f59e0b'], ['100%', '#b45309']])}${lg(gSeal, [['0%', '#34d399'], ['100%', '#059669']])}</defs>
    <circle cx="24" cy="24" r="17" fill="#f59e0b" opacity="0.13"/>
    <!-- Thermal Receipt / Bill Ticket with serrated zig-zag bottom edge -->
    <path d="M9 7 C9 5.5 10.2 4.5 11.6 4.5 H29.4 C30.8 4.5 32 5.5 32 7 V39 L28.2 35.8 L24.5 39 L20.7 35.8 L17 39 L13.2 35.8 L9 39 Z"
      fill="url(#${gPaper})" stroke="#94a3b8" stroke-width="1.2" stroke-linejoin="round"/>
    <!-- Receipt header & ledger lines -->
    <rect x="13" y="9.5" width="10" height="2.4" rx="1.2" fill="#0f172a" opacity="0.72"/>
    <line x1="13" y1="16" x2="27.5" y2="16" stroke="#64748b" stroke-width="1.6" stroke-linecap="round"/>
    <line x1="13" y1="21" x2="24" y2="21" stroke="#64748b" stroke-width="1.6" stroke-linecap="round"/>
    <line x1="13" y1="26" x2="22" y2="26" stroke="#94a3b8" stroke-width="1.5" stroke-dasharray="2 2" stroke-linecap="round"/>
    <line x1="13" y1="31" x2="21" y2="31" stroke="#10b981" stroke-width="2" stroke-linecap="round"/>
    <!-- Glowing 3D Gold Dollar Coin on top-right -->
    <g class="kin-float">
      <circle cx="34.5" cy="14" r="9.5" fill="url(#${gCoin})" stroke="#fef9c3" stroke-width="1.3"/>
      <circle cx="34.5" cy="14" r="6.8" fill="none" stroke="rgba(120,53,15,0.4)" stroke-width="1"/>
      <text x="34.5" y="17.8" text-anchor="middle" fill="#451a03" font-size="11.5" font-weight="900" font-family="system-ui,sans-serif">$</text>
    </g>
    <!-- Emerald "省" Artistic Stamp Badge at bottom-right -->
    <g transform="rotate(-8 34 34)">
      <rect x="24.5" y="27.5" width="18" height="13" rx="4.5" fill="url(#${gSeal})" stroke="var(--surface)" stroke-width="1.6"/>
      <text x="33.5" y="37" text-anchor="middle" fill="#ffffff" font-size="9" font-weight="900" font-family="Microsoft YaHei,system-ui,sans-serif">省</text>
    </g>
  </svg>`;
}

/**
 * Rich 22x22 Colored Illustrated Icons for the 3 Today Ring Legend Rows
 */
export function renderRingRowArt(kind = 'fresh', size = 22) {
  const g = uid(`rr-${kind}`);
  if (kind === 'fresh') {
    return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" class="art-svg" aria-hidden="true">
      <defs>${lg(g, [['0%', '#6ee7b7'], ['100%', '#059669']])}</defs>
      <polygon points="12,2.5 20.5,7.2 20.5,16.8 12,21.5 3.5,16.8 3.5,7.2" fill="url(#${g})" fill-opacity="0.22" stroke="url(#${g})" stroke-width="1.6" stroke-linejoin="round"/>
      <polyline points="3.5,7.2 12,12 20.5,7.2" fill="none" stroke="url(#${g})" stroke-width="1.4"/>
      <line x1="12" y1="12" x2="12" y2="21.5" stroke="url(#${g})" stroke-width="1.4"/>
    </svg>`;
  }
  if (kind === 'calls') {
    return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" class="art-svg" aria-hidden="true">
      <defs>${lg(g, [['0%', '#7dd3fc'], ['100%', '#0284c7']])}</defs>
      <polygon class="kin-bolt" points="13.5,2 4.5,13.5 11.5,13.5 10,22 19.5,10.5 12.5,10.5" fill="url(#${g})" stroke="#e0f2fe" stroke-width="0.8" stroke-linejoin="round"/>
    </svg>`;
  }
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" class="art-svg" aria-hidden="true">
    <defs>${lg(g, [['0%', '#f472b6'], ['100%', '#fb923c']], 0, 1)}</defs>
    <path class="kin-fire" d="M12.5 2.5 C15 6.5 18.5 8.5 18.5 13.5 A6.5 6.5 0 1 1 5.5 13.5 C5.5 10.5 7.5 8 9 6.2 C9.5 8.2 11 9.2 12 9.2 C12 6.5 11.8 4.5 12.5 2.5 Z" fill="url(#${g})"/>
    <path d="M12 12 C13.5 13.8 14.2 15.8 13.2 17.8 C12 18.8 10.2 17.8 10.2 15.8 C10.2 14.2 11.2 13 12 12 Z" fill="#fef08a"/>
  </svg>`;
}

/**
 * 8 Rich Multi-Color Illustrated 30x30 KPI Medallions (paired with artistic gradient Chinese wordmarks!)
 */
export function renderKpiArt(kind = 'output', size = 30) {
  const g1 = uid(`ka-${kind}`);
  const g2 = uid(`kb-${kind}`);
  const kpiStops = {
    output: ['#6ee7b7', '#059669'],
    throughput: ['#67e8f9', '#0891b2'],
    input: ['#7dd3fc', '#2563eb'],
    brain: ['#f0abfc', '#7c3aed'],
    code: ['#fde047', '#d97706'],
    terminal: ['#a5b4fc', '#4f46e5'],
    orbit: ['#5eead4', '#0d9488'],
    fire: ['#fb7185', '#f97316', '#f59e0b'],
    peak: ['#f472b6', '#db2777'],
  }[kind] || ['#6ee7b7', '#059669'];
  const kStops = kpiStops.length === 3 ? [['0%', kpiStops[0]], ['55%', kpiStops[1]], ['100%', kpiStops[2]]] : [['0%', kpiStops[0]], ['100%', kpiStops[1]]];
  const arts = {
    output: `
      <defs>${lg(g1, kStops)}${lg(g2, [['0%', '#a7f3d0'], ['100%', '#34d399']])}</defs>
      <g class="kin-float">
        <polygon points="18,7 27,12 27,23 18,28 9,23 9,12" fill="url(#${g1})" fill-opacity="0.28" stroke="url(#${g2})" stroke-width="1.6" stroke-linejoin="round"/>
        <polygon points="18,7 27,12 18,17 9,12" fill="url(#${g2})" fill-opacity="0.72"/>
        <line x1="18" y1="17" x2="18" y2="28" stroke="url(#${g2})" stroke-width="1.6"/>
      </g>`,
    throughput: `
      <defs>${lg(g1, kStops)}</defs>
      <g class="kin-pulse">
        <path d="M9 12.5 V23.5 C9 25.8 13 27.5 18 27.5 C23 27.5 27 25.8 27 23.5 V12.5 Z" fill="url(#${g1})" fill-opacity="0.28" stroke="url(#${g1})" stroke-width="1.6"/>
        <ellipse cx="18" cy="12.5" rx="9" ry="3.8" fill="url(#${g1})" fill-opacity="0.7" stroke="#bae6fd" stroke-width="1.2"/>
        <path d="M9 18 C9 20.3 13 22 18 22 C23 22 27 20.3 27 18" fill="none" stroke="#bae6fd" stroke-width="1.4"/>
      </g>`,
    input: `
      <defs>${lg(g1, kStops)}</defs>
      <path d="M8 19.5 V25 C8 26.4 9.1 27.5 10.5 27.5 H25.5 C26.9 27.5 28 26.4 28 25 V19.5" fill="url(#${g1})" fill-opacity="0.22" stroke="url(#${g1})" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>
      <g class="kin-float">
        <line x1="18" y1="7.5" x2="18" y2="20" stroke="#bae6fd" stroke-width="2.2" stroke-linecap="round"/>
        <polyline points="12.8,15.2 18,20.4 23.2,15.2" fill="none" stroke="url(#${g1})" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>
      </g>`,
    brain: `
      <defs>${lg(g1, kStops)}</defs>
      <g class="kin-pulse">
        <path d="M17.5 9 C13 9 10 12 10 15.8 C10 17.8 11 19.3 12 20.2 C11.5 23 13.8 26.5 17.5 26.5 V9 Z" fill="url(#${g1})" fill-opacity="0.55" stroke="#f5d0fe" stroke-width="1.2"/>
        <path d="M18.5 9 C23 9 26 12 26 15.8 C26 17.8 25 19.3 24 20.2 C24.5 23 22.2 26.5 18.5 26.5 V9 Z" fill="url(#${g1})" fill-opacity="0.32" stroke="url(#${g1})" stroke-width="1.3"/>
        <circle class="kin-twinkle" cx="14.5" cy="15.5" r="1.6" fill="#fef08a"/>
        <circle class="kin-twinkle" cx="21.5" cy="19" r="1.6" fill="#67e8f9"/>
      </g>`,
    code: `
      <defs>${lg(g1, kStops)}</defs>
      <polyline class="kin-code-l" points="14,12 8,18 14,24" fill="none" stroke="url(#${g1})" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>
      <polyline class="kin-code-r" points="22,12 28,18 22,24" fill="none" stroke="url(#${g1})" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>
      <line x1="20" y1="10" x2="16" y2="26" stroke="#fef08a" stroke-width="2.2" stroke-linecap="round"/>`,
    terminal: `
      <defs>${lg(g1, kStops)}</defs>
      <rect x="7" y="9" width="22" height="18" rx="3.5" fill="#1e1b4b" fill-opacity="0.65" stroke="url(#${g1})" stroke-width="1.5"/>
      <circle cx="10.5" cy="12.2" r="1.1" fill="#fb7185"/><circle cx="13.8" cy="12.2" r="1.1" fill="#fbbf24"/><circle cx="17.1" cy="12.2" r="1.1" fill="#34d399"/>
      <polyline points="10.5,17.5 14,20.2 10.5,22.8" fill="none" stroke="#34d399" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
      <line class="kin-cursor" x1="16.5" y1="22.8" x2="22.5" y2="22.8" stroke="#c7d2fe" stroke-width="2" stroke-linecap="round"/>`,
    orbit: `
      <defs>${lg(g1, kStops)}</defs>
      <g class="kin-spin" style="transform-origin:18px 18px">
        <ellipse cx="18" cy="18" rx="11" ry="4.8" transform="rotate(30 18 18)" fill="none" stroke="url(#${g1})" stroke-width="1.6"/>
        <ellipse cx="18" cy="18" rx="11" ry="4.8" transform="rotate(-30 18 18)" fill="none" stroke="#99f6e4" stroke-width="1.4" opacity="0.8"/>
      </g>
      <circle cx="18" cy="18" r="3.4" fill="url(#${g1})"/>`,
    fire: `
      <defs>${lg(g1, kStops, 0, 1)}</defs>
      <g class="kin-fire" style="transform-origin:18px 26px">
        <path d="M18.5 7.5 C21.5 12 25.5 14.5 25.5 20 A7.5 7.5 0 1 1 10.5 20 C10.5 16.5 12.8 13.8 14.5 11.8 C15 14 16.6 15.2 17.8 15.2 C17.8 12 17.8 9.8 18.5 7.5 Z" fill="url(#${g1})"/>
        <path d="M18 18 C19.8 20 20.5 22.5 19.3 24.8 C18 25.8 16 24.8 16 22.5 C16 20.5 17 19.2 18 18 Z" fill="#fef08a"/>
      </g>`,
    peak: `
      <defs>${lg(g1, kStops)}</defs>
      <polygon points="7,26.5 15.5,12 21,20.5 24.5,15.5 29.5,26.5" fill="url(#${g1})" fill-opacity="0.72" stroke="#fbcfe8" stroke-width="1.2" stroke-linejoin="round"/>
      <polygon points="15.5,12 18.2,16.5 15.5,15.2 12.8,16.5" fill="#ffffff"/>
      <path class="kin-twinkle" d="M24 7 L25 9.5 L27.5 10.5 L25 11.5 L24 14 L23 11.5 L20.5 10.5 L23 9.5 Z" fill="#fef08a"/>`,
  };
  return `<svg width="${size}" height="${size}" viewBox="0 0 36 36" class="kpi-art-svg" aria-hidden="true">${arts[kind] || arts.output}<rect x="1.5" y="1.5" width="33" height="33" rx="10" fill="url(#${g1})" fill-opacity="0.16" stroke="url(#${g1})" stroke-width="1.3"/></svg>`;
}

/**
 * Brand-Faithful Multi-Tone Language DNA Mini Icons (Python dual-tone, JS amber-black, HTML5 shield, etc.)
 */
export function renderRichLangIcon(name = '', color = '#64748b', size = 20) {
  const n = String(name || '').toLowerCase();
  if (n === 'python') {
    return `<svg width="${size}" height="${size}" viewBox="0 0 20 20" class="lang-badge-svg" aria-hidden="true">
      <rect x="1" y="1" width="18" height="18" rx="5.5" fill="#3776ab" fill-opacity="0.18" stroke="#3776ab" stroke-width="1.2"/>
      <path d="M9.8 4.2 C7.4 4.2 7.5 5.3 7.5 5.3 V6.8 H10.2 V7.4 H6.4 C6.4 7.4 4.6 7.2 4.6 10 C4.6 12.8 6.2 12.7 6.2 12.7 H7.1 V11.2 C7.1 11.2 7 9.6 8.7 9.6 H11.3 C11.3 9.6 12.8 9.6 12.8 8.1 V5.7 C12.8 5.7 13 4.2 9.8 4.2 Z" fill="#3b82f6"/>
      <path d="M10.2 15.8 C12.6 15.8 12.5 14.7 12.5 14.7 V13.2 H9.8 V12.6 H13.6 C13.6 12.6 15.4 12.8 15.4 10 C15.4 7.2 13.8 7.3 13.8 7.3 H12.9 V8.8 C12.9 8.8 13 10.4 11.3 10.4 H8.7 C8.7 10.4 7.2 10.4 7.2 11.9 V14.3 C7.2 14.3 7 15.8 10.2 15.8 Z" fill="#fbbf24"/>
      <circle cx="8.7" cy="5.7" r="0.7" fill="#fff"/><circle cx="11.3" cy="14.3" r="0.7" fill="#fff"/>
    </svg>`;
  }
  if (n === 'javascript') {
    return `<svg width="${size}" height="${size}" viewBox="0 0 20 20" class="lang-badge-svg" aria-hidden="true">
      <rect x="1" y="1" width="18" height="18" rx="4.5" fill="#facc15" stroke="#ca8a04" stroke-width="1"/>
      <text x="11.2" y="15.2" text-anchor="middle" fill="#0f172a" font-size="9.2" font-weight="900" font-family="system-ui,sans-serif">JS</text>
    </svg>`;
  }
  if (n === 'typescript') {
    return `<svg width="${size}" height="${size}" viewBox="0 0 20 20" class="lang-badge-svg" aria-hidden="true">
      <rect x="1" y="1" width="18" height="18" rx="4.5" fill="#2563eb" stroke="#1d4ed8" stroke-width="1"/>
      <text x="11" y="15.2" text-anchor="middle" fill="#ffffff" font-size="9.2" font-weight="900" font-family="system-ui,sans-serif">TS</text>
    </svg>`;
  }
  if (n === 'html') {
    return `<svg width="${size}" height="${size}" viewBox="0 0 20 20" class="lang-badge-svg" aria-hidden="true">
      <path d="M3 2.5 H17 L15.7 15.5 L10 17.5 L4.3 15.5 Z" fill="#ea580c" stroke="#fb923c" stroke-width="0.9" stroke-linejoin="round"/>
      <text x="10" y="13.2" text-anchor="middle" fill="#ffffff" font-size="8.8" font-weight="900" font-family="system-ui">5</text>
    </svg>`;
  }
  if (n === 'c#') {
    return `<svg width="${size}" height="${size}" viewBox="0 0 20 20" class="lang-badge-svg" aria-hidden="true">
      <polygon points="10,1.4 17.5,5.7 17.5,14.3 10,18.6 2.5,14.3 2.5,5.7" fill="#16a34a" fill-opacity="0.22" stroke="#22c55e" stroke-width="1.3" stroke-linejoin="round"/>
      <text x="10" y="13" text-anchor="middle" fill="#22c55e" font-size="8" font-weight="900" font-family="system-ui">C#</text>
    </svg>`;
  }
  if (n === 'rust') {
    return `<svg width="${size}" height="${size}" viewBox="0 0 20 20" class="lang-badge-svg" aria-hidden="true">
      <rect x="1" y="1" width="18" height="18" rx="5.5" fill="#f97316" fill-opacity="0.18" stroke="#f97316" stroke-width="1.2"/>
      <circle cx="10" cy="10" r="5.9" fill="none" stroke="#f97316" stroke-width="1.45" stroke-dasharray="2.1 1.45"/>
      <circle cx="10" cy="10" r="4.3" fill="#ea580c" fill-opacity="0.22" stroke="#fdba74" stroke-width="0.65"/>
      <text x="10" y="13.0" text-anchor="middle" fill="#fb923c" font-size="8.6" font-weight="900" font-family="Georgia,serif">R</text>
    </svg>`;
  }
  if (n === 'kotlin') {
    return `<svg width="${size}" height="${size}" viewBox="0 0 20 20" class="lang-badge-svg" aria-hidden="true">
      <rect x="1" y="1" width="18" height="18" rx="5.5" fill="#a855f7" fill-opacity="0.18" stroke="#a855f7" stroke-width="1.2"/>
      <polygon points="4.8,4.8 15.2,4.8 10,10 15.2,15.2 4.8,15.2" fill="#a855f7" fill-opacity="0.88"/>
      <polygon points="4.8,4.8 10.6,4.8 4.8,10.6" fill="#38bdf8"/>
      <polygon points="10,10 15.2,4.8 15.2,5.2 10.2,10.2 15.2,15.2 4.8,15.2" fill="#fb923c" fill-opacity="0.45"/>
    </svg>`;
  }
  if (n === '其他' || n === 'other') {
    return `<svg width="${size}" height="${size}" viewBox="0 0 20 20" class="lang-badge-svg" aria-hidden="true">
      <rect x="1" y="1" width="18" height="18" rx="5.5" fill="#64748b" fill-opacity="0.18" stroke="#64748b" stroke-width="1.2"/>
      <circle cx="6.2" cy="10" r="1.4" fill="#94a3b8"/><circle cx="10" cy="10" r="1.4" fill="#94a3b8"/><circle cx="13.8" cy="10" r="1.4" fill="#94a3b8"/>
    </svg>`;
  }
  const monoMap = {
    css: '#',
    json: '{}',
    markdown: 'MD',
    rust: 'Rs',
    go: 'Go',
    shell: '$_',
    powershell: 'PS',
    sql: 'DB',
    yaml: 'YM',
    toml: 'TM',
    lua: 'Lu',
    vue: 'V',
    svelte: 'Sv',
    svg: 'SV',
    dart: 'Da',
    swift: 'Sw',
    'react jsx': 'JX',
    c: 'C',
    'c++': 'C+',
    java: 'Jv',
  };
  const tag = monoMap[n] || (name.slice(0, 2).toUpperCase() || '·');
  return `<svg width="${size}" height="${size}" viewBox="0 0 20 20" class="lang-badge-svg" aria-hidden="true">
    <rect x="1" y="1" width="18" height="18" rx="5.5" fill="${color}" fill-opacity="0.18" stroke="${color}" stroke-width="1.25"/>
    <text x="10" y="13.1" text-anchor="middle" fill="${color}" font-size="7.8" font-weight="900" font-family="system-ui,monospace">${tag}</text>
  </svg>`;
}

/**
 * Handcrafted Language Representative Mascots / Animals for the Proportional Habitat Window
 * Each language renders an unmistakable character/creature silhouette scaled proportionally by share %.
 */
export function getLangMascotMeta(name = '') {
  const n = String(name || '').toLowerCase().trim();
  const table = {
    python: { kind: 'python', species: '蓝金蟒', short: 'Python', color: '#3b82f6' },
    javascript: { kind: 'js', species: '闪电犀牛', short: 'JS', color: '#facc15' },
    typescript: { kind: 'ts', species: '架构海狸', short: 'TS', color: '#3b82f6' },
    html: { kind: 'html', species: '烈焰火隼', short: 'HTML', color: '#f97316' },
    'c#': { kind: 'csharp', species: '翡翠兜虫', short: 'C#', color: '#22c55e' },
    kotlin: { kind: 'kotlin', species: 'Kodee 机', short: 'Kotlin', color: '#a855f7' },
    markdown: { kind: 'markdown', species: '羽笔猫头鹰', short: 'MD', color: '#38bdf8' },
    json: { kind: 'json', species: '括号变色龙', short: 'JSON', color: '#10b981' },
    rust: { kind: 'rust', species: 'Ferris 螃蟹', short: 'Rust', color: '#f97316' },
    css: { kind: 'css', species: '棱镜彩蝶', short: 'CSS', color: '#8b5cf6' },
    powershell: { kind: 'shell', species: '终端蓝鲸', short: 'PS', color: '#06b6d4' },
    shell: { kind: 'shell', species: '终端蓝鲸', short: 'Shell', color: '#06b6d4' },
    bash: { kind: 'shell', species: '终端蓝鲸', short: 'Bash', color: '#06b6d4' },
    lua: { kind: 'lua', species: '星月玉兔', short: 'Lua', color: '#6366f1' },
    go: { kind: 'go', species: 'Gopher 鼠', short: 'Go', color: '#22d3ee' },
    java: { kind: 'java', species: '咖啡橘猫', short: 'Java', color: '#f59e0b' },
    c: { kind: 'cpp', species: '极速钢鲨', short: 'C', color: '#60a5fa' },
    'c++': { kind: 'cpp', species: '极速钢鲨', short: 'C++', color: '#60a5fa' },
    sql: { kind: 'sql', species: '数据蓝象', short: 'SQL', color: '#38bdf8' },
    ruby: { kind: 'ruby', species: '宝石赤狐', short: 'Ruby', color: '#f43f5e' },
    swift: { kind: 'swift', species: '烈橙雨燕', short: 'Swift', color: '#fb923c' },
    vue: { kind: 'jelly', species: '青翠水母', short: 'Vue', color: '#34d399' },
    'react jsx': { kind: 'jelly', species: '量子水母', short: 'JSX', color: '#38bdf8' },
    svelte: { kind: 'jelly', species: '焰色水母', short: 'Svelte', color: '#fb923c' },
    yaml: { kind: 'crane', species: '折纸千鹤', short: 'YAML', color: '#ec4899' },
    toml: { kind: 'crane', species: '折纸千鹤', short: 'TOML', color: '#94a3b8' },
    xml: { kind: 'crane', species: '折纸千鹤', short: 'XML', color: '#f59e0b' },
    svg: { kind: 'css', species: '矢量彩蝶', short: 'SVG', color: '#f59e0b' },
    dart: { kind: 'swift', species: '疾风蜂鸟', short: 'Dart', color: '#38bdf8' },
    '其他': { kind: 'other', species: '星尘精灵', short: '其他', color: '#94a3b8' },
    other: { kind: 'other', species: '星尘精灵', short: '其他', color: '#94a3b8' },
  };
  return table[n] || { kind: 'spirit', species: '代码精灵', short: name.slice(0, 6) || 'Code', color: '#64748b' };
}

export function renderLangMascotSvg(name = '', color = '#64748b', size = 56) {
  const meta = getLangMascotMeta(name);
  const c = color || meta.color || '#64748b';
  const g1 = uid(`lm1-${meta.kind}`);
  const g2 = uid(`lm2-${meta.kind}`);
  let body = '';

  switch (meta.kind) {
    case 'python':
      // Coiled Blue & Golden-Yellow Python Serpent with cute sparkling eyes & forked tongue
      body = `<defs>${lg(g1, [['0%', '#60a5fa'], ['100%', '#1d4ed8']])}${lg(g2, [['0%', '#fde047'], ['100%', '#eab308']])}</defs>
        <ellipse cx="32" cy="54" rx="22" ry="7.5" fill="url(#${g2})" stroke="#a16207" stroke-width="1.3"/>
        <ellipse cx="32" cy="46.5" rx="18" ry="7.5" fill="url(#${g1})" stroke="#1e3a8a" stroke-width="1.3"/>
        <path d="M18 44 C13 38 15 28 24 26 H40 C48 26 51 35 45 41" fill="none" stroke="url(#${g2})" stroke-width="9.5" stroke-linecap="round"/>
        <path d="M22 36 C19 25 23 14 35 14 C44 14 48 19 48 24 C48 29 43 32 35 32 H26" fill="url(#${g1})" stroke="#1e3a8a" stroke-width="1.4" stroke-linejoin="round"/>
        <path d="M47 26 L53 27.5 L51 29.8 M53 27.5 L55.5 25.6" fill="none" stroke="#fb7185" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>
        <path d="M23 30 Q31 26 39 28 Q44 29 47 25 Q46 32 26 32Z" fill="#bdefff" opacity=".8"/>
        <path d="M24 20 Q29 13 39 16 M16 50 Q22 45 32 48 M15 55 Q24 59 35 58" fill="none" stroke="#fffde8" stroke-width="1.5" stroke-linecap="round" opacity=".7"/>
        <path d="M24 37 Q29 41 38 38 L35 43 Q30 46 25 42Z" fill="#103387" opacity=".56"/>
        <circle cx="38.5" cy="20.5" r="3.4" fill="#ffffff"/>
        <circle cx="39.6" cy="20.5" r="1.8" fill="#0f172a"/>
        <circle cx="40.3" cy="19.7" r="0.7" fill="#ffffff"/>
        <circle cx="29" cy="20.5" r="1.4" fill="#fde047" opacity="0.85"/>
        <circle cx="23" cy="45" r="1.7" fill="#fde047" opacity="0.7"/>
        <circle cx="33" cy="48" r="1.7" fill="#fde047" opacity="0.7"/>
        <circle cx="42" cy="45.5" r="1.7" fill="#fde047" opacity="0.7"/>`;
      break;

    case 'js':
      // O'Reilly Iconic JavaScript Golden-Amber Electric Rhino
      body = `<defs>${lg(g1, [['0%', '#fef08a'], ['55%', '#facc15'], ['100%', '#ca8a04']])}${lg(g2, [['0%', '#fde047'], ['100%', '#a16207']])}</defs>
        <path d="M14 52 L14 40 C14 28 21 22 33 22 C41 22 47 26 49 32 L54 27 C55 34 53 39 49 41 L48 52 H41 V45 H27 V52 H14 Z" fill="url(#${g1})" stroke="#854d0e" stroke-width="1.5" stroke-linejoin="round"/>
        <path d="M48 31 L58 21 L54 34 Z" fill="#fffbeb" stroke="#ca8a04" stroke-width="1.3" stroke-linejoin="round"/>
        <path d="M20 28 C25 25 32 25 38 28" fill="none" stroke="#854d0e" stroke-width="1.4" opacity="0.45" stroke-linecap="round"/>
        <ellipse cx="22" cy="22" rx="3.2" ry="4.6" transform="rotate(-18 22 22)" fill="url(#${g2})" stroke="#854d0e" stroke-width="1.2"/>
        <path d="M16 43Q31 49 48 38L47 44H26V51H16Z" fill="#924617" opacity=".36"/>
        <path d="M17 34Q23 20 36 24M46 37L51 36" stroke="#fff4bb" stroke-linecap="round" stroke-width="2" fill="none"/>
        <circle cx="43.5" cy="31.5" r="2.7" fill="#0f172a"/>
        <circle cx="44.3" cy="30.7" r="0.9" fill="#ffffff"/>
        <polygon points="30,27 25.5,35 29.5,35 28,41.5 34,33 30,33" fill="#0f172a" opacity="0.82"/>
        <path d="M13 38 C9 37 8 41 11 43" fill="none" stroke="#a16207" stroke-width="2" stroke-linecap="round"/>`;
      break;

    case 'html':
      // Fiery Orange HTML5 Shield-Winged Flame Falcon
      body = `<defs>${lg(g1, [['0%', '#fdba74'], ['48%', '#f97316'], ['100%', '#c2410c']])}${lg(g2, [['0%', '#fef08a'], ['100%', '#ea580c']])}</defs>
        <path d="M32 14 C20 15 10 23 8 34 C14 33 19 36 22 41 L32 54 L42 41 C45 36 50 33 56 34 C54 23 44 15 32 14 Z" fill="url(#${g1})" stroke="#9a3412" stroke-width="1.4" stroke-linejoin="round"/>
        <path d="M32 10 L36 16 L32 14 L28 16 Z" fill="#fef08a"/>
        <path d="M10 31Q14 19 28 17L21 23L17 29Z M54 31Q50 19 36 17L43 23L47 29Z" fill="#ffe09b" opacity=".64"/>
        <path d="M12 33L22 29L18 34L24 33L22 39Z M52 33L42 29L46 34L40 33L42 39Z" fill="#ad3517"/>
        <ellipse cx="32" cy="31" rx="11" ry="13" fill="url(#${g2})" stroke="#c2410c" stroke-width="1.2"/>
        <circle cx="27.5" cy="27" r="2.7" fill="#ffffff"/><circle cx="28" cy="27" r="1.4" fill="#0f172a"/>
        <circle cx="36.5" cy="27" r="2.7" fill="#ffffff"/><circle cx="36" cy="27" r="1.4" fill="#0f172a"/>
        <polygon points="29,31 35,31 32,36.5" fill="#fbbf24" stroke="#9a3412" stroke-width="1.1" stroke-linejoin="round"/>
        <path d="M27 48 L25 55 M37 48 L39 55" stroke="#fbbf24" stroke-width="2.2" stroke-linecap="round"/>`;
      break;

    case 'csharp':
      // Emerald Armored Horned Stag Beetle (sharp geometric C# exoskeleton)
      body = `<defs>${lg(g1, [['0%', '#86efac'], ['50%', '#22c55e'], ['100%', '#15803d']])}${lg(g2, [['0%', '#4ade80'], ['100%', '#14532d']])}</defs>
        <path d="M24 19 C20 10 24 7 28 14 M40 19 C44 10 40 7 36 14" fill="none" stroke="#4ade80" stroke-width="3.2" stroke-linecap="round"/>
        <path d="M18 32 L10 28 M17 40 L9 41 M20 47 L13 52 M46 32 L54 28 M47 40 L55 41 M44 47 L51 52" stroke="#22c55e" stroke-width="2.2" stroke-linecap="round"/>
        <ellipse cx="32" cy="25" rx="11" ry="8" fill="url(#${g2})" stroke="#14532d" stroke-width="1.3"/>
        <ellipse cx="32" cy="40" rx="14.5" ry="14.5" fill="url(#${g1})" stroke="#14532d" stroke-width="1.4"/>
        <path d="M20 40Q21 31 29 30L27 34Q23 34 20 40ZM44 40Q43 31 35 30L37 34Q41 34 44 40Z" fill="#c5ffac" opacity=".72"/>
        <line x1="32" y1="27" x2="32" y2="54" stroke="#14532d" stroke-width="1.4"/>
        <circle cx="27.5" cy="23.5" r="2.2" fill="#ecfdf5"/><circle cx="27.5" cy="23.5" r="1.1" fill="#0f172a"/>
        <circle cx="36.5" cy="23.5" r="2.2" fill="#ecfdf5"/><circle cx="36.5" cy="23.5" r="1.1" fill="#0f172a"/>
        <text x="32" y="44" text-anchor="middle" fill="#052e16" font-size="11.5" font-weight="900" font-family="system-ui">C#</text>`;
      break;

    case 'kotlin':
      // JetBrains Iconic Purple-Pink Kodee Angular Bot Mascot!
      body = `<defs>${lg(g1, [['0%', '#f472b6'], ['52%', '#a855f7'], ['100%', '#6366f1']])}${lg(g2, [['0%', '#38bdf8'], ['100%', '#818cf8']])}</defs>
        <line x1="25" y1="15" x2="21" y2="8" stroke="#c084fc" stroke-width="2.2" stroke-linecap="round"/>
        <circle cx="20.5" cy="7.5" r="2.5" fill="#38bdf8"/>
        <line x1="39" y1="15" x2="43" y2="8" stroke="#f472b6" stroke-width="2.2" stroke-linecap="round"/>
        <circle cx="43.5" cy="7.5" r="2.5" fill="#f472b6"/>
        <path d="M16 17 L48 17 L42 32 L49 51 L15 51 L22 32 Z" fill="url(#${g1})" stroke="#4c1d95" stroke-width="1.5" stroke-linejoin="round"/>
        <rect x="20" y="22" width="24" height="12" rx="6" fill="#0f172a"/>
        <circle cx="27" cy="28" r="2.8" fill="#38bdf8"/>
        <circle cx="37" cy="28" r="2.8" fill="#38bdf8"/>
        <path d="M29 39 Q32 42 35 39" fill="none" stroke="#ffffff" stroke-width="1.9" stroke-linecap="round"/>
        <rect x="21" y="51" width="6" height="5" rx="2.5" fill="#7c3aed"/>
        <rect x="37" y="51" width="6" height="5" rx="2.5" fill="#7c3aed"/>`;
      break;

    case 'markdown':
      // Scholarly Sky-Blue Quill Owl with M↓ chest emblem
      body = `<defs>${lg(g1, [['0%', '#7dd3fc'], ['55%', '#0ea5e9'], ['100%', '#0369a1']])}${lg(g2, [['0%', '#e0f2fe'], ['100%', '#bae6fd']])}</defs>
        <path d="M18 17 L24 22 L40 22 L46 17 L48 34 C48 47 41 54 32 54 C23 54 16 47 16 34 Z" fill="url(#${g1})" stroke="#075985" stroke-width="1.4" stroke-linejoin="round"/>
        <ellipse cx="32" cy="43" rx="10" ry="9" fill="url(#${g2})"/>
        <circle cx="25.5" cy="28.5" r="5.5" fill="#ffffff" stroke="#0369a1" stroke-width="1.2"/>
        <circle cx="38.5" cy="28.5" r="5.5" fill="#ffffff" stroke="#0369a1" stroke-width="1.2"/>
        <circle cx="26" cy="28.5" r="2.5" fill="#0f172a"/><circle cx="26.9" cy="27.6" r="0.9" fill="#ffffff"/>
        <circle cx="38" cy="28.5" r="2.5" fill="#0f172a"/><circle cx="38.9" cy="27.6" r="0.9" fill="#ffffff"/>
        <polygon points="29.5,33 34.5,33 32,37" fill="#fbbf24" stroke="#b45309" stroke-width="0.9"/>
        <path d="M47 43 L56 26 C53 29 48 32 45 38 Z" fill="#fef08a" stroke="#d97706" stroke-width="1.1"/>
        <text x="32" y="46.5" text-anchor="middle" fill="#0369a1" font-size="8.2" font-weight="900" font-family="system-ui">M↓</text>`;
      break;

    case 'json':
      // Emerald Curly-Bracket Chameleon with spiral tail
      body = `<defs>${lg(g1, [['0%', '#6ee7b7'], ['55%', '#10b981'], ['100%', '#047857']])}</defs>
        <path d="M22 46 C12 48 9 39 14 35 C18 32 23 36 20 40 C18 42 15 41 16 38" fill="none" stroke="#34d399" stroke-width="4.2" stroke-linecap="round"/>
        <path d="M22 44 C20 31 28 20 41 21 C49 21 54 27 54 34 C54 41 47 45 38 45 H22 Z" fill="url(#${g1})" stroke="#065f46" stroke-width="1.4"/>
        <path d="M27 45 L25 53 M38 45 L40 53" stroke="#059669" stroke-width="3.2" stroke-linecap="round"/>
        <circle cx="46" cy="29.5" r="4.8" fill="#ecfdf5" stroke="#065f46" stroke-width="1.3"/>
        <circle cx="47" cy="29.5" r="2.3" fill="#0f172a"/><circle cx="47.8" cy="28.6" r="0.8" fill="#ffffff"/>
        <text x="33.5" y="38.5" text-anchor="middle" fill="#022c22" font-size="12.5" font-weight="900" font-family="monospace">{}</text>`;
      break;

    case 'rust':
      // Rust Official Beloved Ferris the Orange Smiling Crab!
      body = `<defs>${lg(g1, [['0%', '#fdba74'], ['50%', '#f97316'], ['100%', '#c2410c']])}</defs>
        <path d="M16 29 C9 23 8 15 15 13 C14 18 16 20 20 19 C22 23 20 27 16 29 Z" fill="url(#${g1})" stroke="#9a3412" stroke-width="1.3" stroke-linejoin="round"/>
        <path d="M48 29 C55 23 56 15 49 13 C50 18 48 20 44 19 C42 23 44 27 48 29 Z" fill="url(#${g1})" stroke="#9a3412" stroke-width="1.3" stroke-linejoin="round"/>
        <path d="M17 41 L9 44 M19 46 L12 52 M47 41 L55 44 M45 46 L52 52" stroke="#ea580c" stroke-width="3" stroke-linecap="round"/>
        <path d="M15 38 C15 26 22 21 32 21 C42 21 49 26 49 38 C49 46 42 50 32 50 C22 50 15 46 15 38 Z" fill="url(#${g1})" stroke="#9a3412" stroke-width="1.4"/>
        <circle cx="25.5" cy="30" r="3.6" fill="#0f172a"/><circle cx="26.5" cy="29" r="1.2" fill="#ffffff"/>
        <circle cx="38.5" cy="30" r="3.6" fill="#0f172a"/><circle cx="39.5" cy="29" r="1.2" fill="#ffffff"/>
        <path d="M27 40 Q32 45 37 40" fill="none" stroke="#431407" stroke-width="2" stroke-linecap="round"/>
        <circle cx="21" cy="36.5" r="2.1" fill="#fb7185" opacity="0.55"/>
        <circle cx="43" cy="36.5" r="2.1" fill="#fb7185" opacity="0.55"/>`;
      break;

    case 'css':
      // Violet-Indigo Prism Butterfly (styling / beauty)
      body = `<defs>${lg(g1, [['0%', '#c4b5fd'], ['50%', '#8b5cf6'], ['100%', '#4f46e5']])}${lg(g2, [['0%', '#f472b6'], ['100%', '#7c3aed']])}</defs>
        <path d="M32 30 C23 13 9 14 11 28 C12 36 22 38 30 35 Z" fill="url(#${g1})" stroke="#4c1d95" stroke-width="1.3"/>
        <path d="M32 30 C41 13 55 14 53 28 C52 36 42 38 34 35 Z" fill="url(#${g1})" stroke="#4c1d95" stroke-width="1.3"/>
        <path d="M30 35 C20 38 14 48 21 53 C27 55 31 47 32 40 Z" fill="url(#${g2})" stroke="#4c1d95" stroke-width="1.2"/>
        <path d="M34 35 C44 38 50 48 43 53 C37 55 33 47 32 40 Z" fill="url(#${g2})" stroke="#4c1d95" stroke-width="1.2"/>
        <ellipse cx="32" cy="34" rx="2.8" ry="13" fill="#1e1b4b"/>
        <path d="M30 22 C27 16 24 14 22 15 M34 22 C37 16 40 14 42 15" fill="none" stroke="#c4b5fd" stroke-width="1.5" stroke-linecap="round"/>
        <circle cx="20" cy="26" r="2.8" fill="#fef08a" opacity="0.75"/>
        <circle cx="44" cy="26" r="2.8" fill="#fef08a" opacity="0.75"/>`;
      break;

    case 'shell':
      // Cyan Terminal Whale with >_ cheek mark & water spout
      body = `<defs>${lg(g1, [['0%', '#67e8f9'], ['55%', '#06b6d4'], ['100%', '#0369a1']])}</defs>
        <path d="M32 18 C32 12 27 9 24 12 M32 18 C32 12 37 9 40 12" fill="none" stroke="#67e8f9" stroke-width="2" stroke-linecap="round"/>
        <path d="M12 39 C12 25 22 20 35 20 C47 20 53 27 53 38 C53 46 46 50 34 50 H18 C14 50 12 46 12 39 Z" fill="url(#${g1})" stroke="#155e75" stroke-width="1.4"/>
        <path d="M13 38 L5 31 L8 40 L5 47 Z" fill="#0891b2" stroke="#155e75" stroke-width="1.2" stroke-linejoin="round"/>
        <path d="M22 44 C31 44 43 44 50 40 C48 47 42 50 32 50 H20 Z" fill="#cffafe" opacity="0.85"/>
        <circle cx="43.5" cy="33" r="2.7" fill="#0f172a"/><circle cx="44.3" cy="32.1" r="0.9" fill="#ffffff"/>
        <text x="27" y="37" text-anchor="middle" fill="#083344" font-size="9.5" font-weight="900" font-family="monospace">&gt;_</text>`;
      break;

    case 'lua':
      // Indigo Crescent-Moon Rabbit (Lua = Moon!)
      body = `<defs>${lg(g1, [['0%', '#a5b4fc'], ['55%', '#6366f1'], ['100%', '#312e81']])}</defs>
        <path d="M46 13 A14 14 0 1 0 53 33 A11 11 0 1 1 46 13 Z" fill="#fde047" opacity="0.92"/>
        <ellipse cx="26" cy="20" rx="3.4" ry="10.5" transform="rotate(-12 26 20)" fill="#e0e7ff" stroke="#4338ca" stroke-width="1.3"/>
        <ellipse cx="36" cy="20" rx="3.4" ry="10.5" transform="rotate(10 36 20)" fill="#e0e7ff" stroke="#4338ca" stroke-width="1.3"/>
        <circle cx="31" cy="38" r="14" fill="url(#${g1})" stroke="#312e81" stroke-width="1.4"/>
        <circle cx="26.5" cy="36" r="2.4" fill="#ffffff"/><circle cx="27" cy="36" r="1.2" fill="#0f172a"/>
        <circle cx="35.5" cy="36" r="2.4" fill="#ffffff"/><circle cx="35" cy="36" r="1.2" fill="#0f172a"/>
        <circle cx="31" cy="40.5" r="1.7" fill="#f472b6"/>
        <circle cx="14" cy="23" r="1.5" fill="#fde047"/>`;
      break;

    case 'ts':
      // Cobalt-Blue Architect Beaver with safety blueprint goggles
      body = `<defs>${lg(g1, [['0%', '#60a5fa'], ['55%', '#2563eb'], ['100%', '#1e3a8a']])}</defs>
        <ellipse cx="51" cy="46" rx="8" ry="4.5" transform="rotate(-15 51 46)" fill="#1d4ed8" stroke="#1e3a8a" stroke-width="1.3"/>
        <circle cx="21" cy="22" r="4.5" fill="url(#${g1})" stroke="#1e3a8a" stroke-width="1.3"/>
        <circle cx="43" cy="22" r="4.5" fill="url(#${g1})" stroke="#1e3a8a" stroke-width="1.3"/>
        <ellipse cx="32" cy="37" rx="16" ry="16" fill="url(#${g1})" stroke="#1e3a8a" stroke-width="1.4"/>
        <ellipse cx="32" cy="43" rx="9" ry="7" fill="#dbeafe"/>
        <rect x="28.5" y="45" width="3.2" height="5" rx="1" fill="#ffffff" stroke="#1e3a8a" stroke-width="0.9"/>
        <rect x="32.3" y="45" width="3.2" height="5" rx="1" fill="#ffffff" stroke="#1e3a8a" stroke-width="0.9"/>
        <circle cx="26.5" cy="33.5" r="3.4" fill="#ffffff" stroke="#0f172a" stroke-width="1.2"/><circle cx="26.5" cy="33.5" r="1.6" fill="#0f172a"/>
        <circle cx="37.5" cy="33.5" r="3.4" fill="#ffffff" stroke="#0f172a" stroke-width="1.2"/><circle cx="37.5" cy="33.5" r="1.6" fill="#0f172a"/>
        <ellipse cx="32" cy="40.5" rx="3.2" ry="2.2" fill="#0f172a"/>`;
      break;

    case 'go':
      // Go Official Wide-Eyed Cyan Gopher!
      body = `<defs>${lg(g1, [['0%', '#67e8f9'], ['55%', '#22d3ee'], ['100%', '#0284c7']])}</defs>
        <circle cx="19" cy="21" r="5" fill="url(#${g1})" stroke="#0e7490" stroke-width="1.3"/>
        <circle cx="45" cy="21" r="5" fill="url(#${g1})" stroke="#0e7490" stroke-width="1.3"/>
        <rect x="17" y="16" width="30" height="37" rx="15" fill="url(#${g1})" stroke="#0e7490" stroke-width="1.4"/>
        <circle cx="25.5" cy="28" r="5.6" fill="#ffffff" stroke="#0e7490" stroke-width="1.1"/>
        <circle cx="38.5" cy="28" r="5.6" fill="#ffffff" stroke="#0e7490" stroke-width="1.1"/>
        <circle cx="27" cy="28" r="2.4" fill="#0f172a"/><circle cx="37" cy="28" r="2.4" fill="#0f172a"/>
        <ellipse cx="32" cy="36.5" rx="5.5" ry="3.5" fill="#fef3c7" stroke="#b45309" stroke-width="1"/>
        <ellipse cx="32" cy="35" rx="2.8" ry="1.8" fill="#0f172a"/>
        <rect x="29.5" y="39" width="5" height="4.5" rx="1.2" fill="#ffffff" stroke="#64748b" stroke-width="0.9"/>`;
      break;

    case 'java':
      // Steaming Coffee Mug + Amber Cat
      body = `<defs>${lg(g1, [['0%', '#fde68a'], ['55%', '#f59e0b'], ['100%', '#b45309']])}</defs>
        <path d="M26 11 C24 14 28 16 26 19 M34 10 C32 13 36 15 34 18" fill="none" stroke="#94a3b8" stroke-width="1.8" stroke-linecap="round"/>
        <path d="M21 26 L23 19 L29 24 H35 L41 19 L43 26 V32 H21 Z" fill="url(#${g1})" stroke="#92400e" stroke-width="1.2" stroke-linejoin="round"/>
        <circle cx="27.5" cy="27" r="1.7" fill="#0f172a"/><circle cx="36.5" cy="27" r="1.7" fill="#0f172a"/>
        <rect x="17" y="31" width="28" height="22" rx="5" fill="#e2e8f0" stroke="#64748b" stroke-width="1.4"/>
        <path d="M45 35 H49 C52 35 53 38 53 41 C53 44 52 47 49 47 H45" fill="none" stroke="#64748b" stroke-width="2.6"/>
        <text x="31" y="45.5" text-anchor="middle" fill="#b45309" font-size="9" font-weight="900" font-family="system-ui">JAVA</text>`;
      break;

    case 'cpp':
      // Sleek Steel-Blue Speed Shark
      body = `<defs>${lg(g1, [['0%', '#93c5fd'], ['55%', '#3b82f6'], ['100%', '#1e40af']])}</defs>
        <path d="M28 24 L35 12 L40 24 Z" fill="url(#${g1})" stroke="#1e3a8a" stroke-width="1.2" stroke-linejoin="round"/>
        <path d="M12 36 C16 25 28 21 43 24 C50 26 55 31 56 36 C51 43 38 46 22 44 L11 49 L14 39 L8 31 Z" fill="url(#${g1})" stroke="#1e3a8a" stroke-width="1.4" stroke-linejoin="round"/>
        <circle cx="45" cy="31" r="2.4" fill="#ffffff"/><circle cx="45.6" cy="31" r="1.2" fill="#0f172a"/>
        <path d="M35 32 V37 M38.5 32.5 V37" stroke="#1e3a8a" stroke-width="1.3" stroke-linecap="round"/>`;
      break;

    case 'sql':
      // Cobalt PostgreSQL-inspired Friendly Elephant
      body = `<defs>${lg(g1, [['0%', '#7dd3fc'], ['55%', '#0284c7'], ['100%', '#1e3a8a']])}</defs>
        <ellipse cx="19" cy="31" rx="9" ry="12" fill="url(#${g1})" stroke="#1e3a8a" stroke-width="1.3"/>
        <ellipse cx="45" cy="31" rx="9" ry="12" fill="url(#${g1})" stroke="#1e3a8a" stroke-width="1.3"/>
        <circle cx="32" cy="32" r="13.5" fill="url(#${g1})" stroke="#1e3a8a" stroke-width="1.4"/>
        <path d="M32 37 C32 45 35 51 41 51 C43 51 44 49 43 47" fill="none" stroke="#38bdf8" stroke-width="5.5" stroke-linecap="round"/>
        <circle cx="27" cy="29" r="2.2" fill="#ffffff"/><circle cx="27" cy="29" r="1.1" fill="#0f172a"/>
        <circle cx="37" cy="29" r="2.2" fill="#ffffff"/><circle cx="37" cy="29" r="1.1" fill="#0f172a"/>`;
      break;

    case 'ruby':
      // Crimson Gem Fox
      body = `<defs>${lg(g1, [['0%', '#fda4af'], ['50%', '#f43f5e'], ['100%', '#be123c']])}</defs>
        <polygon points="16,14 27,24 18,32" fill="url(#${g1})" stroke="#881337" stroke-width="1.3" stroke-linejoin="round"/>
        <polygon points="48,14 37,24 46,32" fill="url(#${g1})" stroke="#881337" stroke-width="1.3" stroke-linejoin="round"/>
        <polygon points="15,28 32,20 49,28 43,45 32,53 21,45" fill="url(#${g1})" stroke="#881337" stroke-width="1.4" stroke-linejoin="round"/>
        <polygon points="21,41 32,53 43,41 32,45" fill="#fff1f2"/>
        <circle cx="25.5" cy="34" r="2.4" fill="#0f172a"/><circle cx="38.5" cy="34" r="2.4" fill="#0f172a"/>
        <polygon points="29.5,43 34.5,43 32,46.5" fill="#0f172a"/>`;
      break;

    case 'swift':
      // Blazing Orange Swift Bird
      body = `<defs>${lg(g1, [['0%', '#fdba74'], ['50%', '#fb923c'], ['100%', '#dc2626']])}</defs>
        <path d="M12 44 C26 42 38 35 48 16 C43 29 45 39 54 44 C41 49 24 51 12 44 Z" fill="url(#${g1})" stroke="#9a3412" stroke-width="1.4" stroke-linejoin="round"/>
        <path d="M18 22 C27 29 36 31 44 26" fill="none" stroke="#fef08a" stroke-width="2.4" stroke-linecap="round"/>
        <circle cx="43.5" cy="35" r="2" fill="#ffffff"/>`;
      break;

    case 'jelly':
      // Quantum Glowing Jellyfish (React/Vue/Svelte)
      body = `<defs>${lg(g1, [['0%', '#a5f3fc'], ['55%', c], ['100%', '#1d4ed8']])}</defs>
        <path d="M16 34 C16 19 23 14 32 14 C41 14 48 19 48 34 Z" fill="url(#${g1})" stroke="rgba(255,255,255,0.4)" stroke-width="1.3"/>
        <path d="M22 35 C20 42 24 47 21 53 M29 35 C28 43 31 48 29 54 M36 35 C37 43 34 48 37 54 M43 35 C44 42 40 47 43 53" fill="none" stroke="${c}" stroke-width="2.2" stroke-linecap="round"/>
        <circle cx="26.5" cy="25" r="2.3" fill="#0f172a"/><circle cx="37.5" cy="25" r="2.3" fill="#0f172a"/>`;
      break;

    case 'crane':
      // Crisp Origami Paper Crane (YAML/TOML/XML)
      body = `<defs>${lg(g1, [['0%', '#f9a8d4'], ['100%', c]])}</defs>
        <polygon points="10,36 28,28 32,46" fill="url(#${g1})" stroke="rgba(15,23,42,0.35)" stroke-width="1.2" stroke-linejoin="round"/>
        <polygon points="28,28 52,20 38,40" fill="${c}" stroke="rgba(15,23,42,0.35)" stroke-width="1.2" stroke-linejoin="round"/>
        <polygon points="28,28 32,46 42,42" fill="#ffffff" fill-opacity="0.72" stroke="rgba(15,23,42,0.3)" stroke-width="1.1"/>`;
      break;

    case 'other':
      // Stardust Fireflies Cluster ("其他")
      body = `<defs>${lg(g1, [['0%', '#cbd5e1'], ['100%', '#64748b']])}</defs>
        <circle cx="22" cy="36" r="9" fill="url(#${g1})" opacity="0.88"/>
        <circle cx="40" cy="39" r="7.5" fill="#94a3b8" opacity="0.88"/>
        <circle cx="33" cy="24" r="6.5" fill="#38bdf8" opacity="0.78"/>
        <circle cx="20" cy="35" r="1.4" fill="#0f172a"/><circle cx="24.5" cy="35" r="1.4" fill="#0f172a"/>
        <circle cx="38.5" cy="38.5" r="1.3" fill="#0f172a"/><circle cx="42.5" cy="38.5" r="1.3" fill="#0f172a"/>
        <path d="M47 18 L48.5 21 L51.5 22 L48.5 23 L47 26 L45.5 23 L42.5 22 L45.5 21 Z" fill="#fef08a"/>`;
      break;

    default:
      // Generic Friendly Code Spirit
      body = `<defs>${lg(g1, [['0%', '#e2e8f0'], ['45%', c], ['100%', '#1e293b']])}</defs>
        <circle cx="32" cy="35" r="16" fill="url(#${g1})" stroke="rgba(255,255,255,0.28)" stroke-width="1.3"/>
        <circle cx="26.5" cy="33" r="2.6" fill="#ffffff"/><circle cx="26.8" cy="33" r="1.3" fill="#0f172a"/>
        <circle cx="37.5" cy="33" r="2.6" fill="#ffffff"/><circle cx="37.2" cy="33" r="1.3" fill="#0f172a"/>
        <path d="M28 41 Q32 44.5 36 41" fill="none" stroke="#ffffff" stroke-width="1.8" stroke-linecap="round"/>`;
      break;
  }

  if(meta.kind==='python'){
    body+=`<path d="M21 16L18 5L25 10L30 2L34 10L42 6L39 15Q30 11 21 16Z" fill="#ffda61" stroke="#aa5a13" stroke-width="1"/>
      <path d="M21 14Q30 10 39 13" fill="none" stroke="#fff1b2" stroke-width="1.7"/>
      <path d="M30 6L32.7 9L30 11L27.5 9Z" fill="#ed595e"/>
      <path d="M12 53Q13 48 19 48M16 55Q18 51 22 52M40 52Q43 50 46 52" fill="none" stroke="#fffbed" stroke-linecap="round" stroke-width="1.25"/>
      <path d="M17 34Q14 27 23 21M44 35Q48 36 46 41" stroke="#ffeb9e" fill="none" stroke-width="2" stroke-linecap="round"/>`;
  }
  if(meta.kind==='js')body+=`<path d="M27 21Q19 13 20 11Q30 10 31 22M30 20Q31 11 39 11L37 22" stroke="#ad6110" stroke-width="1.4" fill="#fcae15"/>
    <path d="M48 32Q56 24 60 16Q61 26 55 34L48 35Z" fill="#fff8da" stroke="#a56519" stroke-width="1.3"/>
    <path d="M14 48H22V53H14ZM40 48H48V53H40Z" fill="#76411d"/><ellipse cx="40" cy="35.5" rx="2.7" ry="1.3" fill="#fa8f51"/>`;
  if(meta.kind==='html')body+=`<path d="M23 40Q32 49 41 40L36 52L32 49L28 52Z" fill="#ffcc56"/><path d="M25 23Q30 17 37 22L32 25Z" fill="#fff0ac"/>`;
  if(meta.kind==='css')body+=`<path d="M28 31Q21 21 14 24M36 31Q43 21 50 24M30 38L23 47M34 38L41 47" fill="none" stroke="#f7cafa" stroke-width="1.4" class="flutter"/>`;
  if(meta.kind==='markdown')body+=`<path d="M18 28Q8 36 14 45L19 38M46 29Q53 31 51 41L45 37" fill="#57d0ff" stroke="#0c6099"/>`;
  return `<svg width="${size}" height="${size}" viewBox="0 0 64 64" class="lang-mascot-svg"  aria-hidden="true">${body}</svg>`;
}

/**
 * 7 Bespoke Multi-Color Illustrated Category Emblems for Achievement Hall
 */
export const MEDAL_CAT_META = {
  all:        { label: '全部',     color: '#10b981', desc: '查看全部 63 枚成就勋章与待解锁挑战' },
  output:     { label: '创作工程', color: '#10b981', desc: '代码产出、需求输入、文件开拓与主任务工程' },
  throughput: { label: '算力实战', color: '#0ea5e9', desc: '净消耗算力、交互轮次、周更爆发与上下文压缩' },
  rhythm:     { label: '毅力心流', color: '#f97316', desc: '连击耐力、心流时长、累计活跃与全时段坚守' },
  tools:      { label: '工具掌控', color: '#6366f1', desc: '终端命令、文件读写、联网情报与浏览器自动化' },
  agents:     { label: '智能协同', color: '#a855f7', desc: '深度思考、多代理蜂群、规划蓝图与跨模态协作' },
  milestones: { label: '巅峰传奇', color: '#f59e0b', desc: '单日/单场算力与高产纪录丰碑' },
  craft:      { label: '极客奇勋', color: '#f472b6', desc: '趣味技艺、24时辰全制霸、全图鉴与奇趣彩蛋' },
  locked:     { label: '待解锁',   color: '#64748b', desc: '仅查看尚未解锁的进阶挑战勋章' },
};

export function renderMedalCatArt(cat = 'all', size = 18) {
  const g1 = uid(`mc-${cat}`);
  const g2 = uid(`mc2-${cat}`);
  const shapes = {
    all: `
      <rect x="2.2" y="2.2" width="6.8" height="6.8" rx="2" fill="#10b981"/>
      <rect x="11" y="2.2" width="6.8" height="6.8" rx="2" fill="#38bdf8"/>
      <rect x="2.2" y="11" width="6.8" height="6.8" rx="2" fill="#f59e0b"/>
      <rect x="11" y="11" width="6.8" height="6.8" rx="2" fill="#a855f7"/>`,
    output: `<defs>${lg(g1, [['0%', '#6ee7b7'], ['100%', '#059669']])}</defs><rect x="2.5" y="2" width="15" height="16" rx="3.2" fill="url(#${g1})" fill-opacity="0.22" stroke="url(#${g1})" stroke-width="1.4"/><polyline points="8.2,7.2 5.6,10 8.2,12.8" fill="none" stroke="#10b981" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/><polyline points="11.8,7.2 14.4,10 11.8,12.8" fill="none" stroke="#34d399" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/><line x1="10.8" y1="6.4" x2="9.2" y2="13.6" stroke="#fde047" stroke-width="1.4" stroke-linecap="round"/>`,
    throughput: `<defs>${lg(g1, [['0%', '#7dd3fc'], ['100%', '#2563eb']])}</defs><polygon points="10,1.4 17.6,5.7 17.6,14.3 10,18.6 2.4,14.3 2.4,5.7" fill="url(#${g1})" fill-opacity="0.2" stroke="url(#${g1})" stroke-width="1.35" stroke-linejoin="round"/><polygon points="11.2,4.2 6.4,10.6 9.8,10.6 8.8,15.8 13.8,9.4 10.4,9.4" fill="url(#${g1})"/>`,
    rhythm: `<defs>${lg(g1, [['0%', '#fb7185'], ['55%', '#f97316'], ['100%', '#f59e0b']], 0, 1)}</defs><path d="M10.4 1.8 C12.8 5.2 16 7.4 16 11.8 A6 6 0 1 1 4 11.8 C4 9 5.8 6.8 7.2 5.2 C7.6 7 9 8 10 8 C10 5.4 9.8 3.6 10.4 1.8 Z" fill="url(#${g1})"/><path d="M10 10.2 C11.4 11.8 12 13.6 11.1 15.4 C10 16.2 8.4 15.4 8.4 13.6 C8.4 12 9.2 11 10 10.2 Z" fill="#fef08a"/>`,
    tools: `<defs>${lg(g1, [['0%', '#a5b4fc'], ['100%', '#4f46e5']])}</defs><rect x="1.8" y="3.2" width="16.4" height="13.6" rx="3.2" fill="#312e81" fill-opacity="0.72" stroke="url(#${g1})" stroke-width="1.4"/><circle cx="4.8" cy="5.8" r="0.9" fill="#fb7185"/><circle cx="7.4" cy="5.8" r="0.9" fill="#fbbf24"/><circle cx="10" cy="5.8" r="0.9" fill="#34d399"/><polyline points="5.2,9.8 8.2,12 5.2,14.2" fill="none" stroke="#34d399" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/><line x1="10.2" y1="14.2" x2="14.8" y2="14.2" stroke="#c7d2fe" stroke-width="1.7" stroke-linecap="round"/>`,
    agents: `<defs>${lg(g1, [['0%', '#e879f9'], ['100%', '#7c3aed']])}${lg(g2, [['0%', '#5eead4'], ['100%', '#0284c7']])}</defs><line x1="10" y1="10" x2="10" y2="3.8" stroke="#c084fc" stroke-width="1.5"/><line x1="10" y1="10" x2="4.4" y2="14.8" stroke="#5eead4" stroke-width="1.5"/><line x1="10" y1="10" x2="15.6" y2="14.8" stroke="#5eead4" stroke-width="1.5"/><circle cx="10" cy="3.8" r="2.4" fill="url(#${g1})"/><circle cx="4.4" cy="14.8" r="2.4" fill="url(#${g2})"/><circle cx="15.6" cy="14.8" r="2.4" fill="url(#${g2})"/><circle cx="10" cy="10" r="3.1" fill="url(#${g1})" stroke="#ffffff" stroke-width="1"/>`,
    milestones: `<defs>${lg(g1, [['0%', '#fef08a'], ['55%', '#f59e0b'], ['100%', '#ea580c']])}</defs><path d="M2.6 14.5 L4.2 6.4 L8 10.2 L10 4.4 L12 10.2 L15.8 6.4 L17.4 14.5 Z" fill="url(#${g1})" stroke="#fde68a" stroke-width="0.9" stroke-linejoin="round"/><rect x="3" y="15.2" width="14" height="2.4" rx="1.2" fill="#f59e0b"/><circle cx="10" cy="11.8" r="1.5" fill="#f43f5e"/>`,
    craft: `<defs>${lg(g1, [['0%', '#f472b6'], ['50%', '#38bdf8'], ['100%', '#a855f7']])}</defs><polygon points="10,1.5 12.6,7.4 18.5,10 12.6,12.6 10,18.5 7.4,12.6 1.5,10 7.4,7.4" fill="url(#${g1})" stroke="#fdf4ff" stroke-width="0.9" stroke-linejoin="round"/><circle cx="10" cy="10" r="2.3" fill="#fef08a"/>`,
    locked: `<defs>${lg(g1, [['0%', '#cbd5e1'], ['100%', '#64748b']])}</defs><path d="M6.8 9 V6.8 A3.2 3.2 0 0 1 13.2 6.8 V9" fill="none" stroke="url(#${g1})" stroke-width="1.6" stroke-linecap="round"/><rect x="4.5" y="9" width="11" height="8.2" rx="2.5" fill="#64748b" fill-opacity="0.22" stroke="url(#${g1})" stroke-width="1.4"/><circle cx="10" cy="13.1" r="1.4" fill="#94a3b8"/>`,
  };
  return `<svg width="${size}" height="${size}" viewBox="0 0 20 20" class="cat-art-svg" aria-hidden="true">${shapes[cat] || shapes.all}</svg>`;
}
