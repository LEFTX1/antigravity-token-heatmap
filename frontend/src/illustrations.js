// Rich Multi-Layer, Multi-Color Illustrated SVG Artworks & Brand-Faithful Emblems
// Designed for instant visual comprehension & tactile aesthetic craft in both Dark and Light themes.

let _artUid = 0;
const uid = (p) => `${p}-${++_artUid}`;

/**
 * 1. Illustrated Mechanical Fulcrum Lever (1 : N Human-to-AI Output Leverage)
 */
export function renderLeverageArt(size = 44) {
  const g1 = uid('lev-beam');
  const g2 = uid('lev-cube');
  const g3 = uid('lev-base');
  return `<svg width="${size}" height="${size}" viewBox="0 0 48 48" class="art-svg" aria-hidden="true">
    <defs>
      <linearGradient id="${g1}" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0%" stop-color="#38bdf8"/><stop offset="55%" stop-color="#34d399"/><stop offset="100%" stop-color="#a3e635"/>
      </linearGradient>
      <linearGradient id="${g2}" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#6ee7b7"/><stop offset="55%" stop-color="#10b981"/><stop offset="100%" stop-color="#0284c7"/>
      </linearGradient>
      <linearGradient id="${g3}" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#94a3b8"/><stop offset="100%" stop-color="#334155"/>
      </linearGradient>
    </defs>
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
    <defs>
      <linearGradient id="${gCap}" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0%" stop-color="#38bdf8"/><stop offset="50%" stop-color="#818cf8"/><stop offset="100%" stop-color="#0284c7"/>
      </linearGradient>
      <linearGradient id="${gSand}" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#67e8f9"/><stop offset="100%" stop-color="#2563eb"/>
      </linearGradient>
      <linearGradient id="${gGlass}" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="rgba(125,211,252,0.28)"/><stop offset="100%" stop-color="rgba(56,189,248,0.06)"/>
      </linearGradient>
    </defs>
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
    <defs>
      <linearGradient id="${gShield}" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#c084fc"/><stop offset="100%" stop-color="#6366f1"/>
      </linearGradient>
      <linearGradient id="${gBug}" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#fb7185"/><stop offset="100%" stop-color="#e11d48"/>
      </linearGradient>
      <linearGradient id="${gCheck}" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#6ee7b7"/><stop offset="100%" stop-color="#10b981"/>
      </linearGradient>
    </defs>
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
    <defs>
      <linearGradient id="${gPaper}" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#f8fafc"/><stop offset="100%" stop-color="#cbd5e1"/>
      </linearGradient>
      <linearGradient id="${gCoin}" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#fef08a"/><stop offset="52%" stop-color="#f59e0b"/><stop offset="100%" stop-color="#b45309"/>
      </linearGradient>
      <linearGradient id="${gSeal}" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#34d399"/><stop offset="100%" stop-color="#059669"/>
      </linearGradient>
    </defs>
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
      <defs><linearGradient id="${g}" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#6ee7b7"/><stop offset="100%" stop-color="#059669"/></linearGradient></defs>
      <polygon points="12,2.5 20.5,7.2 20.5,16.8 12,21.5 3.5,16.8 3.5,7.2" fill="url(#${g})" fill-opacity="0.22" stroke="url(#${g})" stroke-width="1.6" stroke-linejoin="round"/>
      <polyline points="3.5,7.2 12,12 20.5,7.2" fill="none" stroke="url(#${g})" stroke-width="1.4"/>
      <line x1="12" y1="12" x2="12" y2="21.5" stroke="url(#${g})" stroke-width="1.4"/>
    </svg>`;
  }
  if (kind === 'calls') {
    return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" class="art-svg" aria-hidden="true">
      <defs><linearGradient id="${g}" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#7dd3fc"/><stop offset="100%" stop-color="#0284c7"/></linearGradient></defs>
      <polygon class="kin-bolt" points="13.5,2 4.5,13.5 11.5,13.5 10,22 19.5,10.5 12.5,10.5" fill="url(#${g})" stroke="#e0f2fe" stroke-width="0.8" stroke-linejoin="round"/>
    </svg>`;
  }
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" class="art-svg" aria-hidden="true">
    <defs><linearGradient id="${g}" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#f472b6"/><stop offset="100%" stop-color="#fb923c"/></linearGradient></defs>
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
  const arts = {
    output: `
      <defs>
        <linearGradient id="${g1}" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#6ee7b7"/><stop offset="100%" stop-color="#059669"/></linearGradient>
        <linearGradient id="${g2}" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#a7f3d0"/><stop offset="100%" stop-color="#34d399"/></linearGradient>
      </defs>
      <rect x="1.5" y="1.5" width="33" height="33" rx="10" fill="url(#${g1})" fill-opacity="0.16" stroke="url(#${g1})" stroke-width="1.3"/>
      <g class="kin-float">
        <polygon points="18,7 27,12 27,23 18,28 9,23 9,12" fill="url(#${g1})" fill-opacity="0.28" stroke="url(#${g2})" stroke-width="1.6" stroke-linejoin="round"/>
        <polygon points="18,7 27,12 18,17 9,12" fill="url(#${g2})" fill-opacity="0.72"/>
        <line x1="18" y1="17" x2="18" y2="28" stroke="url(#${g2})" stroke-width="1.6"/>
      </g>`,
    throughput: `
      <defs>
        <linearGradient id="${g1}" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#7dd3fc"/><stop offset="100%" stop-color="#2563eb"/></linearGradient>
      </defs>
      <rect x="1.5" y="1.5" width="33" height="33" rx="10" fill="url(#${g1})" fill-opacity="0.16" stroke="url(#${g1})" stroke-width="1.3"/>
      <g class="kin-pulse">
        <path d="M9 12.5 V23.5 C9 25.8 13 27.5 18 27.5 C23 27.5 27 25.8 27 23.5 V12.5 Z" fill="url(#${g1})" fill-opacity="0.28" stroke="url(#${g1})" stroke-width="1.6"/>
        <ellipse cx="18" cy="12.5" rx="9" ry="3.8" fill="url(#${g1})" fill-opacity="0.7" stroke="#bae6fd" stroke-width="1.2"/>
        <path d="M9 18 C9 20.3 13 22 18 22 C23 22 27 20.3 27 18" fill="none" stroke="#bae6fd" stroke-width="1.4"/>
      </g>`,
    brain: `
      <defs>
        <linearGradient id="${g1}" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#f0abfc"/><stop offset="100%" stop-color="#7c3aed"/></linearGradient>
      </defs>
      <rect x="1.5" y="1.5" width="33" height="33" rx="10" fill="url(#${g1})" fill-opacity="0.16" stroke="url(#${g1})" stroke-width="1.3"/>
      <g class="kin-pulse">
        <path d="M17.5 9 C13 9 10 12 10 15.8 C10 17.8 11 19.3 12 20.2 C11.5 23 13.8 26.5 17.5 26.5 V9 Z" fill="url(#${g1})" fill-opacity="0.55" stroke="#f5d0fe" stroke-width="1.2"/>
        <path d="M18.5 9 C23 9 26 12 26 15.8 C26 17.8 25 19.3 24 20.2 C24.5 23 22.2 26.5 18.5 26.5 V9 Z" fill="url(#${g1})" fill-opacity="0.32" stroke="url(#${g1})" stroke-width="1.3"/>
        <circle class="kin-twinkle" cx="14.5" cy="15.5" r="1.6" fill="#fef08a"/>
        <circle class="kin-twinkle" cx="21.5" cy="19" r="1.6" fill="#67e8f9"/>
      </g>`,
    code: `
      <defs>
        <linearGradient id="${g1}" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#fde047"/><stop offset="100%" stop-color="#d97706"/></linearGradient>
      </defs>
      <rect x="1.5" y="1.5" width="33" height="33" rx="10" fill="url(#${g1})" fill-opacity="0.16" stroke="url(#${g1})" stroke-width="1.3"/>
      <polyline class="kin-code-l" points="14,12 8,18 14,24" fill="none" stroke="url(#${g1})" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>
      <polyline class="kin-code-r" points="22,12 28,18 22,24" fill="none" stroke="url(#${g1})" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>
      <line x1="20" y1="10" x2="16" y2="26" stroke="#fef08a" stroke-width="2.2" stroke-linecap="round"/>`,
    terminal: `
      <defs>
        <linearGradient id="${g1}" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#a5b4fc"/><stop offset="100%" stop-color="#4f46e5"/></linearGradient>
      </defs>
      <rect x="1.5" y="1.5" width="33" height="33" rx="10" fill="url(#${g1})" fill-opacity="0.16" stroke="url(#${g1})" stroke-width="1.3"/>
      <rect x="7" y="9" width="22" height="18" rx="3.5" fill="#1e1b4b" fill-opacity="0.65" stroke="url(#${g1})" stroke-width="1.5"/>
      <circle cx="10.5" cy="12.2" r="1.1" fill="#fb7185"/><circle cx="13.8" cy="12.2" r="1.1" fill="#fbbf24"/><circle cx="17.1" cy="12.2" r="1.1" fill="#34d399"/>
      <polyline points="10.5,17.5 14,20.2 10.5,22.8" fill="none" stroke="#34d399" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
      <line class="kin-cursor" x1="16.5" y1="22.8" x2="22.5" y2="22.8" stroke="#c7d2fe" stroke-width="2" stroke-linecap="round"/>`,
    orbit: `
      <defs>
        <linearGradient id="${g1}" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#5eead4"/><stop offset="100%" stop-color="#0d9488"/></linearGradient>
      </defs>
      <rect x="1.5" y="1.5" width="33" height="33" rx="10" fill="url(#${g1})" fill-opacity="0.16" stroke="url(#${g1})" stroke-width="1.3"/>
      <g class="kin-spin" style="transform-origin:18px 18px">
        <ellipse cx="18" cy="18" rx="11" ry="4.8" transform="rotate(30 18 18)" fill="none" stroke="url(#${g1})" stroke-width="1.6"/>
        <ellipse cx="18" cy="18" rx="11" ry="4.8" transform="rotate(-30 18 18)" fill="none" stroke="#99f6e4" stroke-width="1.4" opacity="0.8"/>
      </g>
      <circle cx="18" cy="18" r="3.4" fill="url(#${g1})"/>`,
    fire: `
      <defs>
        <linearGradient id="${g1}" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#fb7185"/><stop offset="55%" stop-color="#f97316"/><stop offset="100%" stop-color="#f59e0b"/></linearGradient>
      </defs>
      <rect x="1.5" y="1.5" width="33" height="33" rx="10" fill="url(#${g1})" fill-opacity="0.16" stroke="url(#${g1})" stroke-width="1.3"/>
      <g class="kin-fire" style="transform-origin:18px 26px">
        <path d="M18.5 7.5 C21.5 12 25.5 14.5 25.5 20 A7.5 7.5 0 1 1 10.5 20 C10.5 16.5 12.8 13.8 14.5 11.8 C15 14 16.6 15.2 17.8 15.2 C17.8 12 17.8 9.8 18.5 7.5 Z" fill="url(#${g1})"/>
        <path d="M18 18 C19.8 20 20.5 22.5 19.3 24.8 C18 25.8 16 24.8 16 22.5 C16 20.5 17 19.2 18 18 Z" fill="#fef08a"/>
      </g>`,
    peak: `
      <defs>
        <linearGradient id="${g1}" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#f472b6"/><stop offset="100%" stop-color="#db2777"/></linearGradient>
      </defs>
      <rect x="1.5" y="1.5" width="33" height="33" rx="10" fill="url(#${g1})" fill-opacity="0.16" stroke="url(#${g1})" stroke-width="1.3"/>
      <polygon points="7,26.5 15.5,12 21,20.5 24.5,15.5 29.5,26.5" fill="url(#${g1})" fill-opacity="0.72" stroke="#fbcfe8" stroke-width="1.2" stroke-linejoin="round"/>
      <polygon points="15.5,12 18.2,16.5 15.5,15.2 12.8,16.5" fill="#ffffff"/>
      <path class="kin-twinkle" d="M24 7 L25 9.5 L27.5 10.5 L25 11.5 L24 14 L23 11.5 L20.5 10.5 L23 9.5 Z" fill="#fef08a"/>`,
  };
  return `<svg width="${size}" height="${size}" viewBox="0 0 36 36" class="kpi-art-svg" aria-hidden="true">${arts[kind] || arts.output}</svg>`;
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
 * 7 Bespoke Multi-Color Illustrated Category Emblems for Achievement Hall
 */
export const MEDAL_CAT_META = {
  all:        { label: '全部',     color: '#10b981', desc: '查看全部成就勋章与待解锁挑战' },
  output:     { label: '创作工程', color: '#10b981', desc: '代码产出、需求输入、文件开拓与主任务工程' },
  throughput: { label: '算力实战', color: '#0ea5e9', desc: '净消耗算力、交互轮次、周更爆发与排错实战' },
  rhythm:     { label: '毅力心流', color: '#f97316', desc: '连击耐力、心流时长、累计活跃与深夜/周末坚守' },
  tools:      { label: '工具掌控', color: '#6366f1', desc: '终端命令、文件读写、联网情报与浏览器自动化' },
  agents:     { label: '智能协同', color: '#a855f7', desc: '深度思考、多代理蜂群、规划蓝图与跨模态协作' },
  milestones: { label: '巅峰传奇', color: '#f59e0b', desc: '单日/单场算力与高产纪录丰碑' },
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
    output: `
      <defs><linearGradient id="${g1}" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#6ee7b7"/><stop offset="100%" stop-color="#059669"/></linearGradient></defs>
      <rect x="2.5" y="2" width="15" height="16" rx="3.2" fill="url(#${g1})" fill-opacity="0.22" stroke="url(#${g1})" stroke-width="1.4"/>
      <polyline points="8.2,7.2 5.6,10 8.2,12.8" fill="none" stroke="#10b981" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/>
      <polyline points="11.8,7.2 14.4,10 11.8,12.8" fill="none" stroke="#34d399" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/>
      <line x1="10.8" y1="6.4" x2="9.2" y2="13.6" stroke="#fde047" stroke-width="1.4" stroke-linecap="round"/>`,
    throughput: `
      <defs><linearGradient id="${g1}" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#7dd3fc"/><stop offset="100%" stop-color="#2563eb"/></linearGradient></defs>
      <polygon points="10,1.4 17.6,5.7 17.6,14.3 10,18.6 2.4,14.3 2.4,5.7" fill="url(#${g1})" fill-opacity="0.2" stroke="url(#${g1})" stroke-width="1.35" stroke-linejoin="round"/>
      <polygon points="11.2,4.2 6.4,10.6 9.8,10.6 8.8,15.8 13.8,9.4 10.4,9.4" fill="url(#${g1})"/>`,
    rhythm: `
      <defs><linearGradient id="${g1}" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#fb7185"/><stop offset="55%" stop-color="#f97316"/><stop offset="100%" stop-color="#f59e0b"/></linearGradient></defs>
      <path d="M10.4 1.8 C12.8 5.2 16 7.4 16 11.8 A6 6 0 1 1 4 11.8 C4 9 5.8 6.8 7.2 5.2 C7.6 7 9 8 10 8 C10 5.4 9.8 3.6 10.4 1.8 Z" fill="url(#${g1})"/>
      <path d="M10 10.2 C11.4 11.8 12 13.6 11.1 15.4 C10 16.2 8.4 15.4 8.4 13.6 C8.4 12 9.2 11 10 10.2 Z" fill="#fef08a"/>`,
    tools: `
      <defs><linearGradient id="${g1}" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#a5b4fc"/><stop offset="100%" stop-color="#4f46e5"/></linearGradient></defs>
      <rect x="1.8" y="3.2" width="16.4" height="13.6" rx="3.2" fill="#312e81" fill-opacity="0.72" stroke="url(#${g1})" stroke-width="1.4"/>
      <circle cx="4.8" cy="5.8" r="0.9" fill="#fb7185"/><circle cx="7.4" cy="5.8" r="0.9" fill="#fbbf24"/><circle cx="10" cy="5.8" r="0.9" fill="#34d399"/>
      <polyline points="5.2,9.8 8.2,12 5.2,14.2" fill="none" stroke="#34d399" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/>
      <line x1="10.2" y1="14.2" x2="14.8" y2="14.2" stroke="#c7d2fe" stroke-width="1.7" stroke-linecap="round"/>`,
    agents: `
      <defs>
        <linearGradient id="${g1}" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#e879f9"/><stop offset="100%" stop-color="#7c3aed"/></linearGradient>
        <linearGradient id="${g2}" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#5eead4"/><stop offset="100%" stop-color="#0284c7"/></linearGradient>
      </defs>
      <line x1="10" y1="10" x2="10" y2="3.8" stroke="#c084fc" stroke-width="1.5"/>
      <line x1="10" y1="10" x2="4.4" y2="14.8" stroke="#5eead4" stroke-width="1.5"/>
      <line x1="10" y1="10" x2="15.6" y2="14.8" stroke="#5eead4" stroke-width="1.5"/>
      <circle cx="10" cy="3.8" r="2.4" fill="url(#${g1})"/>
      <circle cx="4.4" cy="14.8" r="2.4" fill="url(#${g2})"/>
      <circle cx="15.6" cy="14.8" r="2.4" fill="url(#${g2})"/>
      <circle cx="10" cy="10" r="3.1" fill="url(#${g1})" stroke="#ffffff" stroke-width="1"/>`,
    milestones: `
      <defs><linearGradient id="${g1}" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#fef08a"/><stop offset="55%" stop-color="#f59e0b"/><stop offset="100%" stop-color="#ea580c"/></linearGradient></defs>
      <path d="M2.6 14.5 L4.2 6.4 L8 10.2 L10 4.4 L12 10.2 L15.8 6.4 L17.4 14.5 Z" fill="url(#${g1})" stroke="#fde68a" stroke-width="0.9" stroke-linejoin="round"/>
      <rect x="3" y="15.2" width="14" height="2.4" rx="1.2" fill="#f59e0b"/>
      <circle cx="10" cy="11.8" r="1.5" fill="#f43f5e"/>`,
    locked: `
      <defs><linearGradient id="${g1}" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#cbd5e1"/><stop offset="100%" stop-color="#64748b"/></linearGradient></defs>
      <path d="M6.8 9 V6.8 A3.2 3.2 0 0 1 13.2 6.8 V9" fill="none" stroke="url(#${g1})" stroke-width="1.6" stroke-linecap="round"/>
      <rect x="4.5" y="9" width="11" height="8.2" rx="2.5" fill="#64748b" fill-opacity="0.22" stroke="url(#${g1})" stroke-width="1.4"/>
      <circle cx="10" cy="13.1" r="1.4" fill="#94a3b8"/>`,
  };
  return `<svg width="${size}" height="${size}" viewBox="0 0 20 20" class="cat-art-svg" aria-hidden="true">${shapes[cat] || shapes.all}</svg>`;
}
