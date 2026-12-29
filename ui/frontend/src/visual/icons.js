// Vector Telemetry Iconography & Bespoke AI Model Brand Logos

const svgWrap = (inner, size = 16, cls = 'ui-ico', vb = '0 0 24 24', fill = 'none') =>
  `<svg class="${cls}" width="${size}" height="${size}" viewBox="${vb}" fill="${fill}" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${inner}</svg>`;

export function uiIcon(name, size = 15, cls = 'ui-ico') {
  if (name === 'brand') {
    _mlUid += 1;
    const bgId = `ag-b-${_mlUid}`;
    return svgWrap(
      `<defs><linearGradient id="${bgId}" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#38bdf8"/><stop offset="55%" stop-color="#3de066"/><stop offset="100%" stop-color="#e2f946"/></linearGradient></defs><rect x="2" y="2" width="20" height="20" rx="6" fill="url(#${bgId})" fill-opacity="0.16" stroke="url(#${bgId})" stroke-width="1.6"/><rect class="ag-cell c1" x="6" y="6" width="5" height="5" rx="1.4" fill="#0e8f6b" stroke="none"/><rect class="ag-cell c2" x="13" y="6" width="5" height="5" rx="1.4" fill="#3de066" stroke="none"/><rect class="ag-cell c3" x="6" y="13" width="5" height="5" rx="1.4" fill="#38bdf8" stroke="none"/><rect class="ag-cell c4" x="13" y="13" width="5" height="5" rx="1.4" fill="#e2f946" stroke="none"/>`,
      size,
      cls
    );
  }
  const paths = {
    fire: `<path class="kin-fire" d="M12 2.5c1.2 3.2 4.5 4.8 4.5 9a4.5 4.5 0 1 1-9 0c0-2 1-3.8 2.2-5 .3 1.5 1.3 2.3 2.3 2.3 0-2-.5-4.3 0-6.3z" fill="currentColor" fill-opacity="0.24"/>`,
    calendar: `<rect x="3" y="4" width="18" height="17" rx="2.5"/><path d="M8 2v4M16 2v4M3 9.5h18"/>`,
    chat: `<path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/>`,
    bolt: `<polygon class="kin-bolt" points="13 2 4 14 11.5 14 10.5 22 20 10 12.5 10 13 2" fill="currentColor" fill-opacity="0.24"/>`,
    poster: `<rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="8.5" cy="8.5" r="1.5" fill="currentColor"/><path d="M21 15l-5-5-7 7"/>`,
    refresh: `<path d="M21 12a9 9 0 1 1-2.64-6.36"/><polyline points="21 3 21 9 15 9"/>`,
    close: `<line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>`,
    save: `<path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/><polyline points="17 21 17 13 7 13 7 21"/><polyline points="7 3 7 8 15 8"/>`,
    copy: `<rect x="9" y="9" width="13" height="13" rx="2.5"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>`,
    check: `<polyline points="20 6 9 17 4 12"/>`,
    download: `<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/>`,
    output: `<g class="kin-float"><path d="M12 2l8 4.5v11L12 22l-8-4.5v-11L12 2z"/><path d="M12 22V11M20 6.5l-8 4.5-8-4.5"/></g>`,
    throughput: `<g class="kin-pulse"><ellipse cx="12" cy="5" rx="8" ry="3"/><path d="M4 5v7c0 1.66 3.58 3 8 3s8-1.34 8-3V5"/><path d="M4 12v7c0 1.66 3.58 3 8 3s8-1.34 8-3v-7"/></g>`,
    brain: `<g class="kin-pulse"><path d="M9.5 3a3.5 3.5 0 0 0-3.4 4.3A3.5 3.5 0 0 0 4 10.5c0 1.3.7 2.4 1.7 3A3.5 3.5 0 0 0 9 18.5c1.2 0 2.3-.6 3-1.5.7.9 1.8 1.5 3 1.5a3.5 3.5 0 0 0 3.3-5c1-.6 1.7-1.7 1.7-3a3.5 3.5 0 0 0-2.1-3.2A3.5 3.5 0 0 0 14.5 3c-1.1 0-2 .5-2.5 1.3A3.2 3.2 0 0 0 9.5 3z"/><path d="M12 4.5v12.5"/></g>`,
    code: `<polyline class="kin-code-l" points="8 6 2 12 8 18"/><polyline class="kin-code-r" points="16 6 22 12 16 18"/><line x1="14" y1="4" x2="10" y2="20"/>`,
    terminal: `<rect x="2" y="4" width="20" height="16" rx="2.5"/><polyline points="6 9 10 12 6 15"/><line class="kin-cursor" x1="12" y1="15" x2="17" y2="15"/>`,
    orbit: `<circle cx="12" cy="12" r="2.4" fill="currentColor"/><g class="kin-spin"><ellipse cx="12" cy="12" rx="9" ry="4" transform="rotate(28 12 12)"/><ellipse cx="12" cy="12" rx="9" ry="4" transform="rotate(-28 12 12)"/></g>`,
    peak: `<path d="M3 19l6-11 4.5 6.5L17 9l4 10H3z" fill="currentColor" fill-opacity="0.16"/><circle class="kin-twinkle" cx="9" cy="5.2" r="1.4" fill="currentColor" stroke="none"/>`,
    cache: `<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="M9 12l2 2 4-4"/>`,
    crown: `<path d="M3 18h18l-1.5-10-4.5 4.5L12 5 9 12.5 4.5 8 3 18z" fill="currentColor" fill-opacity="0.18"/>`,
    dim: `<circle cx="12" cy="12" r="5"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2"/>`,
    bright: `<path class="kin-twinkle" d="M12 2l2.4 7.2H22l-6 4.4 2.3 7.4L12 16.6 5.7 21 8 13.6 2 9.2h7.6L12 2z" fill="currentColor" fill-opacity="0.24"/>`,
    undo: `<path d="M9 14L4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>`,
    moon: `<path d="M21 12.79A9 9 0 1 1 11.21 3a7 7 0 0 0 9.79 9.79z" fill="currentColor" fill-opacity="0.22"/>`,
    sunrise: `<path d="M17 18a5 5 0 0 0-10 0"/><line x1="12" y1="9" x2="12" y2="2"/><line x1="4.22" y1="10.22" x2="5.64" y2="11.64"/><line x1="1" y1="18" x2="3" y2="18"/><line x1="21" y1="18" x2="23" y2="18"/><line x1="18.36" y1="11.64" x2="19.78" y2="10.22"/><line x1="23" y1="22" x2="1" y2="22"/>`,
    sun: `<g class="kin-spin-slow"><circle cx="12" cy="12" r="4.5" fill="currentColor" fill-opacity="0.2"/><path d="M12 2v2.5M12 19.5V22M4.93 4.93l1.8 1.8M17.27 17.27l1.8 1.8M2 12h2.5M19.5 12H22M4.93 19.07l1.8-1.8M17.27 6.73l1.8-1.8"/></g>`,
    contrast: `<circle cx="12" cy="12" r="8.5"/><path d="M12 3.5a8.5 8.5 0 0 1 0 17z" fill="currentColor"/>`,
    evening: `<path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9z"/><path class="kin-twinkle" d="M18 3v3M16.5 4.5h3"/>`,
    portrait: `<rect x="6" y="2.5" width="12" height="19" rx="2.2"/><line x1="10.5" y1="18.5" x2="13.5" y2="18.5"/>`,
    landscape: `<rect x="2.5" y="5" width="19" height="14" rx="2.2"/><line x1="9" y1="19" x2="15" y2="19"/>`,
    grid: `<rect x="3" y="3" width="7.5" height="7.5" rx="1.8"/><rect x="13.5" y="3" width="7.5" height="7.5" rx="1.8"/><rect x="3" y="13.5" width="7.5" height="7.5" rx="1.8"/><rect x="13.5" y="13.5" width="7.5" height="7.5" rx="1.8"/>`,
    bars: `<rect x="4" y="13" width="3.8" height="8" rx="1.2" fill="currentColor" fill-opacity="0.25"/><rect x="10.1" y="8" width="3.8" height="13" rx="1.2" fill="currentColor" fill-opacity="0.45"/><rect x="16.2" y="3" width="3.8" height="18" rx="1.2" fill="currentColor" fill-opacity="0.7"/>`,
    trend: `<polyline points="3 17 9 11 13.5 14.5 21 6"/><polyline points="16 6 21 6 21 11"/>`,
    bubbles: `<circle cx="6.5" cy="7.5" r="2.6" fill="currentColor" fill-opacity="0.4"/><circle cx="15" cy="7" r="3.4" fill="currentColor" fill-opacity="0.8"/><circle cx="8" cy="16.5" r="3.6" fill="currentColor" fill-opacity="0.65"/><circle cx="17" cy="16.5" r="2.2" fill="currentColor" fill-opacity="0.35"/>`,
    star: `<polygon class="kin-twinkle" points="12 2 15 8.5 22 9.3 17 14 18.3 21 12 17.6 5.7 21 7 14 2 9.3 9 8.5 12 2" fill="currentColor" fill-opacity="0.25"/>`,
    target: `<circle cx="12" cy="12" r="8"/><circle class="kin-pulse" cx="12" cy="12" r="3.5"/>`,
    play: `<polygon points="6 4 20 12 6 20 6 4" fill="currentColor" fill-opacity="0.25"/>`,
    folder: `<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>`,
    swords: `<path d="M14.5 17.5L3 6V3h3l11.5 11.5"/><path d="M13 19l6-6"/><path d="M16 16l4 4"/><path d="M19 21l2-2"/><path d="M14.5 6.5L18 3h3v3l-3.5 3.5"/>`,
    tree: `<circle cx="12" cy="5" r="2.5"/><circle cx="6" cy="19" r="2.5"/><circle cx="18" cy="19" r="2.5"/><path d="M12 7.5v4.5M12 12H6v4.5M12 12h6v4.5"/>`,
    clock: `<circle cx="12" cy="12" r="9"/><polyline points="12 7 12 12 15.5 14"/>`,
    wallet: `<path d="M3 7a2 2 0 0 1 2-2h14v4H5a2 2 0 0 0-2 2V7z"/><path d="M3 9v9a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V9H5a2 2 0 0 1-2-2"/><circle cx="17" cy="14" r="1.2" fill="currentColor"/>`,
    layers: `<polygon points="12 3 21 8 12 13 3 8 12 3"/><polyline points="3 13 12 18 21 13"/><polyline points="3 18 12 22 21 18"/>`,
    sortLevel: `<path d="M4 18h16M7 13h10M10 8h4M12 4v1"/>`,
    chevL: `<polyline points="15 18 9 12 15 6"/>`,
    chevR: `<polyline points="9 6 15 12 9 18"/>`,
    search: `<circle cx="11" cy="11" r="7"/><line x1="21" y1="21" x2="16.65" y2="16.65"/>`,
    command: `<path d="M18 3a3 3 0 0 0-3 3v12a3 3 0 0 0 3 3 3 3 0 0 0 3-3 3 3 0 0 0-3-3H6a3 3 0 0 0-3 3 3 3 0 0 0 3 3 3 3 0 0 0 3-3V6a3 3 0 0 0-3-3 3 3 0 0 0-3 3 3 3 0 0 0 3 3h12a3 3 0 0 0 3-3 3 3 0 0 0-3-3z"/>`,
    cpu: `<rect x="4" y="4" width="16" height="16" rx="2"/><rect x="9" y="9" width="6" height="6"/><path d="M9 1v3M15 1v3M9 20v3M15 20v3M20 9h3M20 14h3M1 9h3M1 14h3"/>`,
    fileCode: `<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><path d="M10 13l-2 2 2 2M14 13l2 2-2 2"/>`,
    plug: `<path d="M12 22v-5"/><path d="M9 8V2M15 8V2"/><path d="M18 8v5a4 4 0 0 1-4 4h-4a4 4 0 0 1-4-4V8Z"/>`,
    sparkles: `<path d="M12 3l1.9 5.8L20 11l-6.1 2.2L12 19l-1.9-5.8L4 11l6.1-2.2z"/><path d="M5 3v4M3 5h4M19 17v4M17 19h4"/>`,
    exportMd: `<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="8" y1="13" x2="16" y2="13"/><line x1="8" y1="17" x2="13" y2="17"/>`,
    activity: `<polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/>`,
    dollar: `<line x1="12" y1="1" x2="12" y2="23"/><path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/>`,
    shieldAlert: `<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/>`,
    update: `<circle cx="12" cy="12" r="9"/><polyline points="16 12 12 8 8 12"/><line x1="12" y1="16" x2="12" y2="8"/>`,
    external: `<path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/>`,
    eye: `<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7-10-7-10-7z"/><circle cx="12" cy="12" r="3"/>`,
    eyeOff: `<path d="M17.9 17.9A10.1 10.1 0 0 1 12 19c-6.4 0-10-7-10-7a18.5 18.5 0 0 1 5.1-5.9M9.9 4.2A9.1 9.1 0 0 1 12 4c6.4 0 10 7 10 7a18.5 18.5 0 0 1-2.2 3.2"/><path d="M14.1 14.1a3 3 0 0 1-4.2-4.2"/><line x1="2" y1="2" x2="22" y2="22"/>`,
    tag: `<path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z"/><circle cx="7.5" cy="7.5" r="1.2"/>`,
    expand: `<polyline points="15 3 21 3 21 9"/><polyline points="9 21 3 21 3 15"/><line x1="21" y1="3" x2="14" y2="10"/><line x1="3" y1="21" x2="10" y2="14"/>`,
    shrink: `<polyline points="4 14 10 14 10 20"/><polyline points="20 10 14 10 14 4"/><line x1="14" y1="10" x2="21" y2="3"/><line x1="3" y1="21" x2="10" y2="14"/>`,
    worldTree: `<path d="M12 22v-6"/><path d="M12 16c-3.5 0-6-2.2-6-5.2 0-2 1.2-3.7 3-4.5C9.5 4 10.6 2.5 12 2.5s2.5 1.5 3 3.8c1.8.8 3 2.5 3 4.5 0 3-2.5 5.2-6 5.2z" fill="currentColor" fill-opacity="0.18"/><path d="M8 22h8"/>`,
    pause: `<rect x="6" y="4" width="4" height="16" rx="1" fill="currentColor" fill-opacity="0.22"/><rect x="14" y="4" width="4" height="16" rx="1" fill="currentColor" fill-opacity="0.22"/>`,
  };
  return svgWrap(paths[name] || paths.bolt, size, cls);
}

/** 渲染模块标题旁的隐私脱敏切换小眼睛按钮。 */
export function renderEyeBtn(modId, revealed, desc = '真实名称') {
  const safeId = String(modId || '').replace(/"/g, '&quot;');
  const safeDesc = String(desc || '真实名称').replace(/[<>&"]/g, '');
  const tip = revealed
    ? `当前已解除脱敏 · 点击隐藏${safeDesc}`
    : `默认已隐私脱敏 · 点击显示${safeDesc}`;
  return `<button type="button" class="eye-toggle-btn ${revealed ? 'is-revealed' : ''}" data-eye-mod="${safeId}" aria-pressed="${revealed ? 'true' : 'false'}" aria-label="${tip}" data-tip="${tip}"><span class="ag-morph-ico">${uiIcon(revealed ? 'eye' : 'eyeOff', 13)}</span></button>`;
}

export function renderChronoEmblem(kind = 'owl', size = 28) {
  _mlUid += 1;
  const gid = `ch-${kind}-${_mlUid}`;
  const map = {
    owl: {
      c1: '#a855f7', c2: '#38bdf8',
      art: `<circle cx="16" cy="16" r="14" fill="url(#${gid})" fill-opacity="0.16" stroke="url(#${gid})" stroke-width="1.4"/>
            <path class="kin-rock" d="M20.5 9.5A6.8 6.8 0 0 0 10 17.5a7 7 0 0 0 10.5 2 6.5 6.5 0 0 1-5-4.5 6.5 6.5 0 0 1 5-5.5z" fill="url(#${gid})"/>
            <circle class="kin-twinkle" cx="21.5" cy="11.5" r="1.5" fill="#fef08a"/>`,
    },
    moon: {
      c1: '#818cf8', c2: '#22d3ee',
      art: `<circle cx="16" cy="16" r="14" fill="url(#${gid})" fill-opacity="0.16" stroke="url(#${gid})" stroke-width="1.4"/>
            <path class="kin-rock" d="M18.5 9A6.5 6.5 0 1 0 22 20a6 6 0 0 1-3.5-11z" fill="url(#${gid})"/>
            <path class="kin-twinkle" d="M21 9v3M19.5 10.5h3" stroke="#fef08a" stroke-width="1.5" stroke-linecap="round"/>`,
    },
    sun: {
      c1: '#fbbf24', c2: '#fb923c',
      art: `<circle cx="16" cy="16" r="14" fill="url(#${gid})" fill-opacity="0.16" stroke="url(#${gid})" stroke-width="1.4"/>
            <circle cx="16" cy="16" r="5" fill="url(#${gid})"/>
            <g class="kin-spin-slow"><path d="M16 7v2.2M16 22.8V25M7 16h2.2M22.8 16H25M9.6 9.6l1.5 1.5M20.9 20.9l1.5 1.5M9.6 22.4l1.5-1.5M20.9 11.1l1.5-1.5" stroke="url(#${gid})" stroke-width="1.6" stroke-linecap="round"/></g>`,
    },
    bolt: {
      c1: '#3de066', c2: '#38bdf8',
      art: `<circle cx="16" cy="16" r="14" fill="url(#${gid})" fill-opacity="0.16" stroke="url(#${gid})" stroke-width="1.4"/>
            <polygon class="kin-bolt" points="17.5,7.5 11,17 15.5,17 14.5,24.5 21,15 16.5,15" fill="url(#${gid})"/>`,
    },
  };
  const cfg = map[kind] || map.owl;
  return `<svg width="${size}" height="${size}" viewBox="0 0 32 32" class="chrono-emblem" aria-hidden="true">
    <defs><linearGradient id="${gid}" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="${cfg.c1}"/><stop offset="100%" stop-color="${cfg.c2}"/></linearGradient></defs>
    ${cfg.art}
  </svg>`;
}

/**
 * Authentic Official Brand SVG Paths + Model Variant Micro-Badges:
 * - Google Gemini official 4-point sparkle (Simple Icons `googlegemini`)
 * - Anthropic Claude official terracotta sunburst (#D97757)
 * - Antigravity A-delta prism for Orchestrator
 * Each model gets an unmistakable graphic lockup (logo + micro element/version pip)
 * so the dashboard never needs verbose model names or redundant "N档思考" text.
 */
export const GEMINI_SPARK_D =
  'M11.04 19.32Q12 21.51 12 24q0-2.49.93-4.68.96-2.19 2.58-3.81t3.81-2.55Q21.51 12 24 12q-2.49 0-4.68-.93a12.3 12.3 0 0 1-3.81-2.58 12.3 12.3 0 0 1-2.58-3.81Q12 2.49 12 0q0 2.49-.96 4.68-.93 2.19-2.55 3.81a12.3 12.3 0 0 1-3.81 2.58Q2.49 12 0 12q2.49 0 4.68.96 2.19.93 3.81 2.55t2.55 3.81';

export const CLAUDE_BURST_D =
  'm50.228 170.321 50.357-28.257.843-2.463-.843-1.361h-2.462l-8.426-.518l-28.775-.778l-24.952-1.037l-24.175-1.296l-6.092-1.297L0 125.796l.583-3.759l5.12-3.434l7.324.648l16.202 1.101l24.304 1.685l17.629 1.037l26.118 2.722h4.148l.583-1.685l-1.426-1.037l-1.101-1.037l-25.147-17.045l-27.22-18.017l-14.258-10.37l-7.713-5.25l-3.888-4.925l-1.685-10.758l7-7.713l9.397.649l2.398.648l9.527 7.323l20.35 15.75L94.817 91.9l3.889 3.24l1.555-1.102l.195-.777l-1.75-2.917l-14.453-26.118l-15.425-26.572l-6.87-11.018l-1.814-6.61c-.648-2.723-1.102-4.991-1.102-7.778l7.972-10.823L71.42 0l10.63 1.426l4.472 3.888l6.61 15.101l10.694 23.786l16.591 32.34l4.861 9.592l2.592 8.879l.973 2.722h1.685v-1.556l1.36-18.211l2.528-22.36l2.463-28.776l.843-8.1l4.018-9.722l7.971-5.25l6.222 2.981l5.12 7.324l-.713 4.73l-3.046 19.768l-5.962 30.98l-3.889 20.739h2.268l2.593-2.593l10.499-13.934l17.628-22.036l7.778-8.749l9.073-9.657l5.833-4.601h11.018l8.1 12.055l-3.628 12.443l-11.342 14.388l-9.398 12.184l-13.48 18.147l-8.426 14.518l.778 1.166l2.01-.194l30.46-6.481l16.462-2.982l19.637-3.37l8.88 4.148l.971 4.213l-3.5 8.62l-20.998 5.184l-24.628 4.926l-36.682 8.685l-.454.324l.519.648l16.526 1.555l7.065.389h17.304l32.21 2.398l8.426 5.574l5.055 6.805l-.843 5.184l-12.962 6.611l-17.498-4.148l-40.83-9.721l-14-3.5h-1.944v1.167l11.666 11.406l21.387 19.314l26.767 24.887l1.36 6.157l-3.434 4.86l-3.63-.518l-23.526-17.693l-9.073-7.972l-20.545-17.304h-1.36v1.814l4.73 6.935l25.017 21.066l18.535 15.558l9.462 8.363l3.24 3.759l1.426 6.027l-3.435 7.19-8.1 3.5-7.713-1.685l-13.935-10.824l-21.681-17.045-20.739-16.592l-1.36 1.102l-.583 1.944l2.14,13.61l6.222 28.516l3.371 16.331l1.555 10.499l-.583 6.417l-4.528 5.185l-7.778 1.944l-7.453-3.629l-3.889-7.583l-3.5-13.81-6.027-26.053-6.611-25.081-2.917-8.1-1.426-1.101h-2.14l-2.01 1.555l-7.065 20.868l-10.434 30.017l-5.769 14.582l-4.213 7.065l-6.805 6.416l-8.62 3.112l-7.778-2.398l-3.24-5.574l.13-7.19l4.342-13.48l10.37-29.693l7.972-24.887l3.889-13.546l.13-1.814h-1.685l-2.01.778l-17.822 10.564l-27.155 15.75l-16.202 9.073l-8.62 3.371l-7.453 1.102l-7.778-3.759l-4.528-7.19l.39-8.426l4.786-6.481l10.758-10.434l20.481-19.054l19.508-18.017z';

export function getModelBrandSpec(modelId = '') {
  const id = String(modelId || '').toLowerCase();
  if (id === 'orchestrator-neon' || id.includes('orchestrator')) {
    return { key: 'orch', family: 'agy', color: '#2dd4bf', grad: ['#22d3ee', '#a855f7'], badge: 'AG', pip: 'AG' };
  }
  if (id.includes('hydrogen')) {
    return { key: 'h', family: 'gemini', color: '#38bdf8', grad: ['#38bdf8', '#2563eb'], badge: 'H', pip: 'H' };
  }
  if (id.includes('neon')) {
    return { key: 'ne', family: 'gemini', color: '#e879f9', grad: ['#f472b6', '#9333ea'], badge: 'Ne', pip: 'Ne' };
  }
  if (id.includes('argon')) {
    return { key: 'ar', family: 'gemini', color: '#34d399', grad: ['#34d399', '#059669'], badge: 'Ar', pip: 'Ar' };
  }
  if (id.includes('helium')) {
    return { key: 'he', family: 'gemini', color: '#facc15', grad: ['#fef08a', '#ca8a04'], badge: 'He', pip: 'He' };
  }
  if (id.includes('carbon')) {
    return { key: 'c', family: 'gemini', color: '#94a3b8', grad: ['#e2e8f0', '#475569'], badge: 'C', pip: 'C' };
  }
  if (id.includes('flash-worker') || id.includes('worker')) {
    return { key: 'fw', family: 'gemini-worker', color: '#60a5fa', grad: ['#60a5fa', '#4f46e5'], badge: '⚡W', pip: 'W' };
  }
  const parseVer = (s, fallback) => {
    const m = s.match(/(\d+)[._-](\d+)/);
    if (m) return `${m[1]}.${m[2]}`;
    const m1 = s.match(/(?:opus|sonnet|haiku|flash|gemini)[_-]?(\d+)/);
    return m1 ? m1[1] : fallback;
  };
  if (id.includes('flash')) {
    const ver = parseVer(id, '⚡');
    return { key: 'fl', family: 'gemini-flash', color: '#fbbf24', grad: ['#fde047', '#f59e0b'], badge: ver, pip: ver };
  }
  if (id.includes('opus')) {
    const ver = parseVer(id, 'Op');
    return { key: 'opus', family: 'claude-opus', color: '#f59e0b', grad: ['#fbbf24', '#d97706'], badge: `O${ver}`, pip: `O${ver}` };
  }
  if (id.includes('sonnet')) {
    const ver = parseVer(id, 'So');
    const is46 = ver === '4.6';
    return {
      key: is46 ? 'sonnet46' : 'sonnet',
      family: 'claude',
      color: is46 ? '#fb7185' : '#D97757',
      grad: is46 ? ['#fb7185', '#D97757'] : ['#f08c69', '#c95c38'],
      badge: `S${ver}`,
      pip: `S${ver}`,
    };
  }
  if (id.includes('haiku')) {
    const ver = parseVer(id, 'Ha');
    return { key: 'haiku', family: 'claude', color: '#f59e0b', grad: ['#fcd34d', '#d97706'], badge: `H${ver}`, pip: `H${ver}` };
  }
  if (id.includes('claude')) {
    return { key: 'claude', family: 'claude', color: '#D97757', grad: ['#f08c69', '#c95c38'], badge: 'Cl', pip: '' };
  }
  const tag = id.match(/m(\d+)/)?.[1] || 'Ex';
  return { key: `exp-${tag}`, family: 'exp', color: '#94a3b8', grad: ['#94a3b8', '#475569'], badge: tag, pip: tag };
}

let _mlUid = 0;

export function renderModelLogo(modelId, size = 32, showPip = true) {
  const spec = getModelBrandSpec(modelId);
  _mlUid += 1;
  const gid = `ml-${spec.key}-${_mlUid}`;
  let art = '';
  let fo = '0.15';

  if (spec.family === 'agy') {
    fo = '0.16';
    art = `<path d="M9.5 26.5 C12.5 14 15.2 8.5 18 8.5 C20.8 8.5 23.5 14 26.5 26.5" fill="none" stroke="url(#${gid})" stroke-width="2.6" stroke-linecap="round"/><g transform="translate(13.2, 14.5) scale(0.4)"><path d="${GEMINI_SPARK_D}" fill="url(#${gid})"/></g>`;
  } else if (spec.family === 'gemini') {
    art = `<g transform="translate(6, 6)"><path d="${GEMINI_SPARK_D}" fill="url(#${gid})"/></g>`;
  } else if (spec.family === 'gemini-flash') {
    fo = '0.17';
    art = `<g transform="translate(5.5, 5.5) scale(0.92)"><path d="${GEMINI_SPARK_D}" fill="url(#${gid})"/></g><polygon points="24.5,6 19.5,14.5 23.2,14.5 21.8,21.5 28,12.5 24,12.5" fill="#fef08a" stroke="#b45309" stroke-width="0.7" stroke-linejoin="round"/>`;
  } else if (spec.family === 'gemini-worker') {
    fo = '0.14';
    art = `<circle cx="18" cy="18" r="11.5" fill="none" stroke="url(#${gid})" stroke-width="1.5" stroke-dasharray="3.5 3.2" opacity="0.75"/><g transform="translate(9.6, 9.6) scale(0.7)"><path d="${GEMINI_SPARK_D}" fill="url(#${gid})"/></g>`;
  } else if (spec.family === 'claude-opus' || spec.family === 'claude') {
    fo = spec.family === 'claude-opus' ? '0.18' : '0.16';
    art = `<g transform="translate(6.2, 6.2) scale(0.092)"><path d="${CLAUDE_BURST_D}" fill="url(#${gid})"/></g>`;
  } else {
    fo = '0.13';
    art = `<rect x="11" y="11" width="14" height="14" rx="3" fill="none" stroke="url(#${gid})" stroke-width="1.8"/><circle cx="18" cy="18" r="2.5" fill="url(#${gid})"/><path d="M14.5 7.5v3.5M21.5 7.5v3.5M14.5 25v3.5M21.5 25v3.5M7.5 14.5h3.5M7.5 21.5h3.5M25 14.5h3.5M25 21.5h3.5" stroke="#64748b" stroke-width="1.5" stroke-linecap="round"/>`;
  }
  art = `<rect x="1.5" y="1.5" width="33" height="33" rx="9.5" fill="url(#${gid})" fill-opacity="${fo}" stroke="url(#${gid})" stroke-width="1.35"/>${art}`;

  // Crisp corner micro-badge (H / Ne / Ar / 3.8 / S5.5 / O5.5 / S4.6) directly embedded in the emblem
  const pipText = spec.pip || '';
  const pipW = pipText.length >= 4 ? 19.5 : pipText.length >= 3 ? 17.5 : pipText.length === 2 ? 15 : 11.5;
  const pipX = 35 - pipW;
  const pipFs = pipText.length >= 4 ? 6.2 : pipText.length >= 3 ? 7.0 : 8.2;
  const pipHtml =
    showPip && pipText
      ? `<g>
          <rect x="${pipX}" y="22.5" width="${pipW}" height="12" rx="4.2" fill="var(--surface)" stroke="${spec.color}" stroke-width="1.2"/>
          <text x="${pipX + pipW / 2}" y="30.8" text-anchor="middle" fill="${spec.color}" font-size="${pipFs}" font-weight="900" font-family="system-ui,sans-serif">${pipText}</text>
        </g>`
      : '';

  return `<svg width="${size}" height="${size}" viewBox="0 0 36 36" class="model-logo" aria-hidden="true">
    <defs><linearGradient id="${gid}" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="${spec.grad[0]}"/><stop offset="100%" stop-color="${spec.grad[1]}"/></linearGradient></defs>
    ${art}
    ${pipHtml}
  </svg>`;
}

/**
 * Tiny SVG Circular Ring Gauge for numeric percentages (Cache Hit Rate, Savings %, etc.)
 */
export function renderMiniRingSvg(pct = 0, color = 'var(--accent)', size = 22) {
  const p = Math.max(0, Math.min(100, Number(pct || 0)));
  const r = 8;
  const circ = 2 * Math.PI * r;
  const fill = (p / 100) * circ;
  return `<svg width="${size}" height="${size}" viewBox="0 0 22 22" class="mini-ring-svg" aria-hidden="true">
    <circle cx="11" cy="11" r="${r}" fill="none" stroke="var(--border)" stroke-width="2.6" opacity="0.6"/>
    <circle cx="11" cy="11" r="${r}" fill="none" stroke="${color}" stroke-width="2.6" stroke-linecap="round"
      stroke-dasharray="${fill.toFixed(1)} ${circ.toFixed(1)}" transform="rotate(-90 11 11)"/>
  </svg>`;
}

/** Real 7-day sparkline mini-bars for KPI headers (replaces static fake bars, #14) */
export function renderKpiWaveSvg(color = 'var(--accent)', seed = 0, series = null, labels = null) {
  if (Array.isArray(series) && series.length === 7 && series.some((v) => Number(v || 0) > 0)) {
    const vals = series.map((v) => Math.max(0, Number(v || 0)));
    const mx = Math.max(1, ...vals);
    const tipParts = vals.map((v, i) => `${labels?.[i] || `D${i + 1}`}: ${v >= 1e6 ? `${(v / 1e6).toFixed(1)}M` : v >= 1e3 ? `${(v / 1e3).toFixed(0)}k` : Math.round(v)}`);
    return `<svg width="28" height="14" viewBox="0 0 28 14" class="kpi-wave-svg is-real-spark" data-tip="近 7 日走势 · ${tipParts.join(' / ')}" aria-hidden="true">
      ${vals
        .map((v, i) => {
          const h = v > 0 ? Math.max(2.5, Math.round((v / mx) * 12.5)) : 1.2;
          const op = i === 6 ? 1 : 0.42 + (i / 6) * 0.42;
          return `<rect x="${(0.5 + i * 3.9).toFixed(1)}" y="${(14 - h).toFixed(1)}" width="2.8" height="${h.toFixed(1)}" rx="1" fill="${color}" opacity="${op.toFixed(2)}"/>`;
        })
        .join('')}
    </svg>`;
  }
  const heights = [
    [3, 3, 3, 3],
    [3, 3, 3, 3],
  ][seed % 2];
  return `<svg width="22" height="14" viewBox="0 0 22 14" class="kpi-wave-svg" opacity="0.35" aria-hidden="true">
    ${heights.map((h, i) => `<rect x="${1 + i * 5.5}" y="${14 - h}" width="3.2" height="${h}" rx="1.6" fill="${color}"/>`).join('')}
  </svg>`;
}

/**
 * Live Gamma Response Curve SVG (y = x^gamma) for the Heatmap Granularity Slider
 */
export function renderGammaCurveSvg(gamma = 0.50) {
  const g = Math.max(0.25, Math.min(2.2, Number(gamma || 0.50)));
  const pts = [];
  for (let i = 0; i <= 12; i++) {
    const x = i / 12;
    const y = Math.pow(x, g);
    const sx = (2 + x * 24).toFixed(1);
    const sy = (14 - y * 12).toFixed(1);
    pts.push(`${sx},${sy}`);
  }
  return `<svg width="28" height="16" viewBox="0 0 28 16" class="gamma-curve-svg" aria-hidden="true">
    <line x1="2" y1="14" x2="26" y2="2" stroke="var(--border)" stroke-width="1" stroke-dasharray="2 2"/>
    <polyline points="${pts.join(' ')}" fill="none" stroke="var(--accent)" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
  </svg>`;
}

/**
 * Faceted Gem Icon for Achievement Tiers (replaces redundant "黄金/白银/翡翠" tier text pills)
 */
export function renderTierGemSvg(level = 1, size = 12) {
  const colors = {
    10: ['#fef08a', '#f472b6'],
    9: ['#e0f2fe', '#38bdf8'],
    8: ['#f0abfc', '#7e22ce'],
    7: ['#6ee7b7', '#059669'],
    6: ['#67e8f9', '#0e7490'],
    5: ['#fef08a', '#d97706'],
    4: ['#f8fafc', '#3b82f6'],
    3: ['#fdba74', '#c26d38'],
    2: ['#99f6e4', '#0f766e'],
    1: ['#93c5fd', '#334155'],
  };
  const [c1, c2] = colors[level] || ['#64748b', '#334155'];
  const id = `tg-${level}-${++_mlUid}`;
  return `<svg width="${size}" height="${size}" viewBox="0 0 16 16" class="tier-gem-svg ${level >= 7 ? 'kin-twinkle' : ''}" aria-hidden="true">
    <defs><linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="${c1}"/><stop offset="100%" stop-color="${c2}"/></linearGradient></defs>
    <polygon points="8,1 14,5.5 11.5,14.5 4.5,14.5 2,5.5" fill="url(#${id})" stroke="rgba(255,255,255,.35)" stroke-width="0.9" stroke-linejoin="round"/>
    <polygon points="8,1 11,5.5 8,14.5 5,5.5" fill="rgba(255,255,255,.22)"/>
  </svg>`;
}
