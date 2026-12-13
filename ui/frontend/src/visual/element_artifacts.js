// 3D Physical Element Specimen SVG Renderer for AI Model Compute Evolution
// Maps each Antigravity / Claude / Gemini model to a bespoke 3D-shaded physical element artifact
// (Liquid Hydrogen Cryo-Core, Neon Gas-Discharge Tube, Argon Arc Ampoule, Quantum Orchestrator Prism,
// Faceted Carbon Diamond, Flash Lightning Cell, Opus Molten Solar Core, Sonnet Copper Crystal, etc.)
// Pure static vector SVG with zero idle animations (0% idle CPU); CSS handles silky hover lift.

let _elUid = 0;

export function getModelElementSpec(modelId = '', displayName = '') {
  const s = `${String(modelId || '')} ${String(displayName || '')}`.toLowerCase();
  if (s.includes('orchestrator')) {
    return {
      key: 'orchestrator',
      symbol: 'AG',
      atomicNo: '⌘',
      elementZh: '量子指挥棱晶',
      shortLabel: 'Orchestrator',
      color: '#2dd4bf',
      glow: 'rgba(45, 212, 191, 0.36)',
    };
  }
  if (s.includes('hydrogen') || s.includes('worker')) {
    return {
      key: 'hydrogen',
      symbol: 'H',
      atomicNo: '1',
      elementZh: '液态氢晶球',
      shortLabel: 'Hydrogen',
      color: '#38bdf8',
      glow: 'rgba(56, 189, 248, 0.38)',
    };
  }
  if (s.includes('argon')) {
    return {
      key: 'argon',
      symbol: 'Ar',
      atomicNo: '18',
      elementZh: '氩弧离子安瓿',
      shortLabel: 'Argon',
      color: '#10b981',
      glow: 'rgba(16, 185, 129, 0.36)',
    };
  }
  if (s.includes('neon')) {
    return {
      key: 'neon',
      symbol: 'Ne',
      atomicNo: '10',
      elementZh: '霓虹氖气光管',
      shortLabel: 'Neon',
      color: '#e879f9',
      glow: 'rgba(232, 121, 249, 0.40)',
    };
  }
  if (s.includes('carbon')) {
    return {
      key: 'carbon',
      symbol: 'C',
      atomicNo: '6',
      elementZh: '曜石黑金刚石',
      shortLabel: 'Carbon',
      color: '#94a3b8',
      glow: 'rgba(148, 163, 184, 0.34)',
    };
  }
  if (s.includes('helium')) {
    return {
      key: 'helium',
      symbol: 'He',
      atomicNo: '2',
      elementZh: '太阳金氦浮球',
      shortLabel: 'Helium',
      color: '#fde047',
      glow: 'rgba(253, 224, 71, 0.36)',
    };
  }
  if (s.includes('flash')) {
    return {
      key: 'flash',
      symbol: '⚡',
      atomicNo: 'Fl',
      elementZh: '高压闪电晶芯',
      shortLabel: 'Flash',
      color: '#fbbf24',
      glow: 'rgba(251, 191, 36, 0.40)',
    };
  }
  if (s.includes('opus')) {
    return {
      key: 'opus',
      symbol: '☀',
      atomicNo: 'Au',
      elementZh: '熔金日冕星晶',
      shortLabel: 'Opus',
      color: '#f59e0b',
      glow: 'rgba(245, 158, 11, 0.40)',
    };
  }
  if (s.includes('sonnet') || s.includes('claude')) {
    return {
      key: 'sonnet',
      symbol: '✦',
      atomicNo: 'Cu',
      elementZh: '玫瑰铜晶双锥',
      shortLabel: 'Sonnet',
      color: '#fb923c',
      glow: 'rgba(251, 146, 60, 0.38)',
    };
  }
  return {
    key: 'pro',
    symbol: '✦',
    atomicNo: 'Pr',
    elementZh: '双子蓝晶棱核',
    shortLabel: displayName || 'Gemini',
    color: '#60a5fa',
    glow: 'rgba(96, 165, 250, 0.36)',
  };
}

/**
 * Renders a 64x64 viewBox 3D-shaded physical element specimen SVG scaled cleanly to `size` px.
 */
export function renderElementArtifactSvg(modelId, size = 48, { displayName = '', showBadge = true } = {}) {
  const spec = getModelElementSpec(modelId, displayName);
  const sz = Math.max(18, Math.round(Number(size || 48)));
  _elUid += 1;
  const u = `ea${_elUid}`;
  let body = '';

  switch (spec.key) {
    case 'hydrogen':
      // 3D Liquid Hydrogen Cryo-Core: icy translucent liquid plasma globe + dual electron orbital rings + rising cryo bubbles
      body = `
        <defs>
          <radialGradient id="${u}-g" cx="34%" cy="28%" r="68%">
            <stop offset="0%" stop-color="#e0f2fe"/>
            <stop offset="28%" stop-color="#38bdf8"/>
            <stop offset="72%" stop-color="#0284c7"/>
            <stop offset="100%" stop-color="#082f49"/>
          </radialGradient>
          <radialGradient id="${u}-core" cx="46%" cy="46%" r="52%">
            <stop offset="0%" stop-color="#ffffff" stop-opacity="0.95"/>
            <stop offset="42%" stop-color="#7dd3fc" stop-opacity="0.65"/>
            <stop offset="100%" stop-color="#0284c7" stop-opacity="0"/>
          </radialGradient>
          <linearGradient id="${u}-ring" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stop-color="#e0f2fe" stop-opacity="0.92"/>
            <stop offset="50%" stop-color="#38bdf8" stop-opacity="0.65"/>
            <stop offset="100%" stop-color="#bae6fd" stop-opacity="0.92"/>
          </linearGradient>
        </defs>
        <ellipse cx="32" cy="58" rx="18" ry="3.4" fill="#0284c7" opacity="0.28"/>
        <ellipse cx="32" cy="31" rx="26" ry="9.5" transform="rotate(-24 32 31)" fill="none" stroke="url(#${u}-ring)" stroke-width="1.8" opacity="0.45"/>
        <circle cx="32" cy="31" r="19.5" fill="url(#${u}-g)"/>
        <circle cx="32" cy="31" r="12.5" fill="url(#${u}-core)"/>
        <circle cx="26" cy="24" r="2.2" fill="#e0f2fe" opacity="0.72"/>
        <circle cx="37" cy="26" r="1.4" fill="#e0f2fe" opacity="0.58"/>
        <circle cx="29" cy="37" r="1.6" fill="#bae6fd" opacity="0.52"/>
        <path d="M18 24 A16.5 16.5 0 0 1 38 14.8" fill="none" stroke="#ffffff" stroke-width="2.2" stroke-linecap="round" opacity="0.62"/>
        <path d="M9.2 40.6 A26 9.5 -24 0 0 54.8 21.4" fill="none" stroke="url(#${u}-ring)" stroke-width="2.1" stroke-linecap="round"/>
        <circle cx="51.2" cy="24.5" r="2.6" fill="#e0f2fe"/>
        <circle cx="32" cy="31" r="19.5" fill="none" stroke="#bae6fd" stroke-width="0.9" opacity="0.45"/>`;
      break;

    case 'neon':
      // 3D Neon Gas-Discharge Plasma Tube: tilted borosilicate glass ampoule + silver caps + blazing magenta neon filament
      body = `
        <defs>
          <linearGradient id="${u}-glass" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stop-color="#fdf4ff" stop-opacity="0.48"/>
            <stop offset="22%" stop-color="#f0abfc" stop-opacity="0.26"/>
            <stop offset="55%" stop-color="#701a75" stop-opacity="0.34"/>
            <stop offset="86%" stop-color="#e879f9" stop-opacity="0.32"/>
            <stop offset="100%" stop-color="#ffffff" stop-opacity="0.45"/>
          </linearGradient>
          <linearGradient id="${u}-plasma" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#fdf4ff"/>
            <stop offset="30%" stop-color="#f472b6"/>
            <stop offset="70%" stop-color="#d946ef"/>
            <stop offset="100%" stop-color="#a855f7"/>
          </linearGradient>
          <linearGradient id="${u}-cap" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stop-color="#64748b"/>
            <stop offset="32%" stop-color="#f1f5f9"/>
            <stop offset="68%" stop-color="#94a3b8"/>
            <stop offset="100%" stop-color="#334155"/>
          </linearGradient>
          <radialGradient id="${u}-aura" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stop-color="#e879f9" stop-opacity="0.62"/>
            <stop offset="60%" stop-color="#c026d3" stop-opacity="0.18"/>
            <stop offset="100%" stop-color="#c026d3" stop-opacity="0"/>
          </radialGradient>
        </defs>
        <ellipse cx="32" cy="58.5" rx="19" ry="3.3" fill="#d946ef" opacity="0.32"/>
        <circle cx="32" cy="31" r="24" fill="url(#${u}-aura)"/>
        <g transform="rotate(-26 32 31)">
          <rect x="21" y="10" width="22" height="42" rx="11" fill="#2e1065" opacity="0.55"/>
          <rect x="25.5" y="15" width="13" height="32" rx="6.5" fill="url(#${u}-plasma)"/>
          <path d="M32 16 C28.5 23 35.5 29 32 36 C29.5 41 33.5 44 32 47" fill="none" stroke="#ffffff" stroke-width="2.6" stroke-linecap="round" opacity="0.94"/>
          <rect x="21" y="10" width="22" height="42" rx="11" fill="url(#${u}-glass)" stroke="#f5d0fe" stroke-width="1.15" stroke-opacity="0.65"/>
          <line x1="25" y1="15" x2="25" y2="45" stroke="#ffffff" stroke-width="2" stroke-linecap="round" opacity="0.58"/>
          <rect x="23" y="6.5" width="18" height="7" rx="3" fill="url(#${u}-cap)" stroke="#e2e8f0" stroke-width="0.7"/>
          <rect x="23" y="48.5" width="18" height="7" rx="3" fill="url(#${u}-cap)" stroke="#e2e8f0" stroke-width="0.7"/>
        </g>`;
      break;

    case 'argon':
      // 3D Argon Arc Ion Ampoule: faceted emerald laboratory vial + electric cyan-white plasma arc + cathode base
      body = `
        <defs>
          <linearGradient id="${u}-vial" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stop-color="#a7f3d0"/>
            <stop offset="35%" stop-color="#10b981"/>
            <stop offset="78%" stop-color="#047857"/>
            <stop offset="100%" stop-color="#064e3b"/>
          </linearGradient>
          <radialGradient id="${u}-glow" cx="50%" cy="54%" r="48%">
            <stop offset="0%" stop-color="#ecfdf5" stop-opacity="0.92"/>
            <stop offset="45%" stop-color="#34d399" stop-opacity="0.45"/>
            <stop offset="100%" stop-color="#059669" stop-opacity="0"/>
          </radialGradient>
          <linearGradient id="${u}-metal" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stop-color="#334155"/>
            <stop offset="40%" stop-color="#cbd5e1"/>
            <stop offset="100%" stop-color="#1e293b"/>
          </linearGradient>
        </defs>
        <ellipse cx="32" cy="58.5" rx="18" ry="3.3" fill="#10b981" opacity="0.30"/>
        <path d="M25 11 L39 11 L39 19 L49 34 L45 51 L19 51 L15 34 L25 19 Z" fill="url(#${u}-vial)" stroke="#a7f3d0" stroke-width="1.15" stroke-opacity="0.65"/>
        <path d="M25 19 L15 34 L32 39 L49 34 L39 19 Z" fill="#6ee7b7" opacity="0.22"/>
        <circle cx="32" cy="36" r="14" fill="url(#${u}-glow)"/>
        <polyline points="32,19 28,31 35,34 30,46" fill="none" stroke="#ffffff" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"/>
        <rect x="23" y="7.5" width="18" height="5.5" rx="2.4" fill="url(#${u}-metal)"/>
        <rect x="19" y="50" width="26" height="5" rx="2.5" fill="url(#${u}-metal)"/>
        <path d="M22 25 L19 34 L21.5 45" fill="none" stroke="#ffffff" stroke-width="2" stroke-linecap="round" opacity="0.55"/>`;
      break;

    case 'orchestrator':
      // 3D Quantum Orchestrator Prism: floating holographic cyan-teal crystal octahedron + orbiting gyroscope ring
      body = `
        <defs>
          <linearGradient id="${u}-fl" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stop-color="#ccfbf1"/>
            <stop offset="55%" stop-color="#2dd4bf"/>
            <stop offset="100%" stop-color="#0f766e"/>
          </linearGradient>
          <linearGradient id="${u}-fr" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stop-color="#5eead4"/>
            <stop offset="55%" stop-color="#0d9488"/>
            <stop offset="100%" stop-color="#134e4a"/>
          </linearGradient>
          <linearGradient id="${u}-fb" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#14b8a6"/>
            <stop offset="100%" stop-color="#042f2e"/>
          </linearGradient>
          <radialGradient id="${u}-star" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stop-color="#ffffff"/>
            <stop offset="50%" stop-color="#99f6e4" stop-opacity="0.72"/>
            <stop offset="100%" stop-color="#2dd4bf" stop-opacity="0"/>
          </radialGradient>
        </defs>
        <ellipse cx="32" cy="58.5" rx="17" ry="3.2" fill="#2dd4bf" opacity="0.30"/>
        <ellipse cx="32" cy="31" rx="25.5" ry="8.5" transform="rotate(18 32 31)" fill="none" stroke="#99f6e4" stroke-width="1.6" opacity="0.38"/>
        <polygon points="32,7 13,31 32,37" fill="url(#${u}-fl)"/>
        <polygon points="32,7 51,31 32,37" fill="url(#${u}-fr)"/>
        <polygon points="13,31 32,37 32,55" fill="url(#${u}-fr)"/>
        <polygon points="51,31 32,37 32,55" fill="url(#${u}-fb)"/>
        <circle cx="32" cy="31" r="10" fill="url(#${u}-star)"/>
        <polygon points="32,7 51,31 32,55 13,31" fill="none" stroke="#ccfbf1" stroke-width="1.15" stroke-opacity="0.72"/>
        <line x1="32" y1="7" x2="32" y2="55" stroke="#ffffff" stroke-width="1" opacity="0.45"/>
        <path d="M8.5 23.2 A25.5 8.5 18 0 0 55.5 38.8" fill="none" stroke="#99f6e4" stroke-width="2" stroke-linecap="round" opacity="0.88"/>`;
      break;

    case 'carbon':
      // 3D Faceted Carbon Diamond: precision-cut obsidian/graphite gemstone with platinum specular facets
      body = `
        <defs>
          <linearGradient id="${u}-top" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stop-color="#f8fafc"/>
            <stop offset="45%" stop-color="#94a3b8"/>
            <stop offset="100%" stop-color="#475569"/>
          </linearGradient>
          <linearGradient id="${u}-left" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stop-color="#cbd5e1"/>
            <stop offset="100%" stop-color="#334155"/>
          </linearGradient>
          <linearGradient id="${u}-right" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stop-color="#64748b"/>
            <stop offset="100%" stop-color="#0f172a"/>
          </linearGradient>
        </defs>
        <ellipse cx="32" cy="58.5" rx="16" ry="3" fill="#475569" opacity="0.34"/>
        <polygon points="20,12 44,12 54,26 32,54 10,26" fill="url(#${u}-right)"/>
        <polygon points="20,12 44,12 39,26 25,26" fill="url(#${u}-top)"/>
        <polygon points="20,12 25,26 10,26" fill="url(#${u}-left)"/>
        <polygon points="44,12 54,26 39,26" fill="#64748b"/>
        <polygon points="10,26 25,26 32,54" fill="#475569"/>
        <polygon points="25,26 39,26 32,54" fill="#94a3b8" opacity="0.82"/>
        <polygon points="20,12 44,12 54,26 32,54 10,26" fill="none" stroke="#e2e8f0" stroke-width="1.2" stroke-opacity="0.72"/>
        <polyline points="10,26 54,26" stroke="#ffffff" stroke-width="0.95" opacity="0.55"/>`;
      break;

    case 'flash':
      // 3D Flash High-Voltage Lightning Cell: transparent amber energy core with blazing golden arc bolt
      body = `
        <defs>
          <linearGradient id="${u}-cyl" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stop-color="#fef3c7" stop-opacity="0.65"/>
            <stop offset="35%" stop-color="#fbbf24" stop-opacity="0.88"/>
            <stop offset="78%" stop-color="#b45309" stop-opacity="0.92"/>
            <stop offset="100%" stop-color="#fde68a" stop-opacity="0.68"/>
          </linearGradient>
          <linearGradient id="${u}-cap" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stop-color="#78350f"/>
            <stop offset="36%" stop-color="#fef08a"/>
            <stop offset="70%" stop-color="#d97706"/>
            <stop offset="100%" stop-color="#451a03"/>
          </linearGradient>
        </defs>
        <ellipse cx="32" cy="58.5" rx="17" ry="3.2" fill="#f59e0b" opacity="0.32"/>
        <rect x="17" y="13" width="30" height="38" rx="9" fill="url(#${u}-cyl)" stroke="#fef08a" stroke-width="1.2" stroke-opacity="0.72"/>
        <rect x="20" y="7.5" width="24" height="7" rx="3.2" fill="url(#${u}-cap)"/>
        <rect x="20" y="49.5" width="24" height="6.5" rx="3" fill="url(#${u}-cap)"/>
        <polygon points="35,17 24,33 32,33 29,47 41,29 33,29" fill="#ffffff" stroke="#fef08a" stroke-width="0.8"/>
        <line x1="21.5" y1="17" x2="21.5" y2="46" stroke="#ffffff" stroke-width="2" stroke-linecap="round" opacity="0.52"/>`;
      break;

    case 'opus':
      // 3D Claude Opus Molten Solar Core: sculpted golden-amber sun sphere + radiant 3D corona flares
      body = `
        <defs>
          <radialGradient id="${u}-sun" cx="35%" cy="30%" r="68%">
            <stop offset="0%" stop-color="#fef9c3"/>
            <stop offset="35%" stop-color="#fbbf24"/>
            <stop offset="75%" stop-color="#d97706"/>
            <stop offset="100%" stop-color="#7c2d12"/>
          </radialGradient>
        </defs>
        <ellipse cx="32" cy="58.5" rx="18" ry="3.2" fill="#ea580c" opacity="0.30"/>
        <g fill="#fbbf24" opacity="0.82">
          <polygon points="32,4 35.2,14 28.8,14"/>
          <polygon points="32,58 35.2,48 28.8,48"/>
          <polygon points="5,31 15,27.8 15,34.2"/>
          <polygon points="59,31 49,27.8 49,34.2"/>
          <polygon points="13,12 22,17.5 18,21.5"/>
          <polygon points="51,50 42,44.5 46,40.5"/>
          <polygon points="51,12 46,21.5 42,17.5"/>
          <polygon points="13,50 18,40.5 22,44.5"/>
        </g>
        <circle cx="32" cy="31" r="16.5" fill="url(#${u}-sun)" stroke="#fef08a" stroke-width="1.2" stroke-opacity="0.72"/>
        <path d="M21 25 A13.5 13.5 0 0 1 36 17.5" fill="none" stroke="#ffffff" stroke-width="2" stroke-linecap="round" opacity="0.68"/>`;
      break;

    case 'sonnet':
      // 3D Claude Sonnet Copper Ember Bipyramid: warm coral-amber sculpted double-pyramid jewel
      body = `
        <defs>
          <linearGradient id="${u}-s1" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stop-color="#ffedd5"/>
            <stop offset="50%" stop-color="#fb923c"/>
            <stop offset="100%" stop-color="#c2410c"/>
          </linearGradient>
          <linearGradient id="${u}-s2" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stop-color="#fdba74"/>
            <stop offset="55%" stop-color="#ea580c"/>
            <stop offset="100%" stop-color="#7c2d12"/>
          </linearGradient>
        </defs>
        <ellipse cx="32" cy="58.5" rx="16" ry="3" fill="#ea580c" opacity="0.30"/>
        <polygon points="32,7 14,31 32,36" fill="url(#${u}-s1)"/>
        <polygon points="32,7 50,31 32,36" fill="url(#${u}-s2)"/>
        <polygon points="14,31 32,36 32,55" fill="url(#${u}-s2)"/>
        <polygon points="50,31 32,36 32,55" fill="#9a3412"/>
        <polygon points="32,7 50,31 32,55 14,31" fill="none" stroke="#fed7aa" stroke-width="1.2" stroke-opacity="0.78"/>
        <circle cx="32" cy="30" r="5" fill="#fff7ed" opacity="0.72"/>`;
      break;

    case 'helium':
      // 3D Solar Helium Floating Orb
      body = `
        <defs>
          <radialGradient id="${u}-he" cx="34%" cy="28%" r="68%">
            <stop offset="0%" stop-color="#fefce8"/>
            <stop offset="35%" stop-color="#fde047"/>
            <stop offset="76%" stop-color="#ca8a04"/>
            <stop offset="100%" stop-color="#713f12"/>
          </radialGradient>
        </defs>
        <ellipse cx="32" cy="58" rx="16" ry="3" fill="#eab308" opacity="0.28"/>
        <circle cx="32" cy="30" r="19" fill="url(#${u}-he)" stroke="#fef08a" stroke-width="1.1" stroke-opacity="0.68"/>
        <path d="M19 23 A15 15 0 0 1 37 15" fill="none" stroke="#ffffff" stroke-width="2.2" stroke-linecap="round" opacity="0.68"/>`;
      break;

    default:
      // 3D Sapphire Star Prism (Gemini Pro / fallback)
      body = `
        <defs>
          <linearGradient id="${u}-p1" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stop-color="#dbeafe"/>
            <stop offset="50%" stop-color="#60a5fa"/>
            <stop offset="100%" stop-color="#1d4ed8"/>
          </linearGradient>
          <linearGradient id="${u}-p2" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stop-color="#93c5fd"/>
            <stop offset="55%" stop-color="#2563eb"/>
            <stop offset="100%" stop-color="#1e3a8a"/>
          </linearGradient>
        </defs>
        <ellipse cx="32" cy="58.5" rx="16" ry="3" fill="#2563eb" opacity="0.28"/>
        <polygon points="32,8 48,18 48,42 32,54 16,42 16,18" fill="url(#${u}-p2)"/>
        <polygon points="32,8 48,18 32,31 16,18" fill="url(#${u}-p1)"/>
        <polygon points="32,8 48,18 48,42 32,54 16,42 16,18" fill="none" stroke="#bfdbfe" stroke-width="1.2" stroke-opacity="0.74"/>
        <path d="M32 22 L34.2 28.8 L41 31 L34.2 33.2 L32 40 L29.8 33.2 L23 31 L29.8 28.8 Z" fill="#ffffff" opacity="0.88"/>`;
      break;
  }

  // A shared shallow glass plinth gives all items a common light direction.
  const foot = sz < 30 ? '' : `<g>
    <ellipse cx="32" cy="58.8" rx="19" ry="4" fill="#020710" opacity=".46"/>
    <path d="M13 56q0 4 19 4t19-4v2q0 4-19 4t-19-4z" fill="${spec.color}" opacity=".35"/>
    <ellipse cx="32" cy="56" rx="19" ry="3.8" fill="${spec.color}" fill-opacity=".1" stroke="${spec.color}" stroke-width=".74"/>
    <path d="M17 58q6 2 15 2" fill="none" stroke="#ecffff" opacity=".74"/>
  </g>`;
  // Optional tiny periodic-table element stamp badge on larger specimens (>= 36px)
  const badgeHtml = showBadge && sz >= 36
    ? `<g transform="translate(43, 44)">
         <rect x="0" y="0" width="18" height="14" rx="4.5" fill="rgba(7,12,24,0.82)" stroke="${spec.color}" stroke-width="1.15"/>
         <text x="9" y="10.2" text-anchor="middle" fill="#f8fafc" font-size="8.6" font-weight="800" font-family="Consolas, system-ui, sans-serif">${spec.symbol}</text>
       </g>`
    : '';

  return `<svg class="elem-artifact-svg" viewBox="0 0 64 64" width="${sz}" height="${sz}" aria-hidden="true" style="--elem-glow:${spec.glow}">${foot}${body}${badgeHtml}</svg>`;
}
