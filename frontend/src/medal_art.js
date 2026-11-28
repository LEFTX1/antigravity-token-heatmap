// 36 Bespoke Tiered Vector Medal SVGs (0 shared emojis, distinct casing + emblem per badge)

const MEDAL_PALETTES = [
  { rim: ['#334155', '#1e293b', '#0f172a'], well: ['#1e293b', '#0b101b'], ink: ['#64748b', '#475569'] }, // 0 未解锁
  { rim: ['#94a3b8', '#475569', '#1e293b'], well: ['#1e293b', '#090d16'], ink: ['#cbd5e1', '#64748b'] }, // 1 青铁
  { rim: ['#e2e8f0', '#64748b', '#334155'], well: ['#283548', '#0c1322'], ink: ['#f1f5f9', '#94a3b8'] }, // 2 精钢
  { rim: ['#f0a875', '#c26d38', '#6b3410'], well: ['#422006', '#1a0d04'], ink: ['#fdba74', '#c26d38'] }, // 3 青铜
  { rim: ['#ffffff', '#cbd5e1', '#475569'], well: ['#334155', '#0f172a'], ink: ['#f8fafc', '#94a3b8'] }, // 4 白银
  { rim: ['#fef08a', '#f59e0b', '#92400e'], well: ['#451a03', '#170b02'], ink: ['#fef08a', '#f59e0b'] }, // 5 黄金
  { rim: ['#cffafe', '#22d3ee', '#0e7490'], well: ['#0f3d3e', '#06191e'], ink: ['#cffafe', '#2dd4bf'] }, // 6 铂金
  { rim: ['#a7f3d0', '#10b981', '#065f46'], well: ['#064e3b', '#022c22'], ink: ['#a7f3d0', '#34d399'] }, // 7 翡翠
  { rim: ['#f3e8ff', '#a855f7', '#581c87'], well: ['#3b0764', '#160529'], ink: ['#f3e8ff', '#c084fc'] }, // 8 紫晶
  { rim: ['#fdf4ff', '#38bdf8', '#c084fc'], well: ['#1e1b4b', '#090d24'], ink: ['#ffffff', '#7dd3fc'] }, // 9 星钻
  { rim: ['#fef08a', '#f472b6', '#38bdf8', '#4ade80'], well: ['#2e1065', '#0f172a', '#052e16'], ink: ['#fef9c3', '#f9a8d4', '#67e8f9'] }, // 10 传奇
];

function buildStops(colors) {
  const denom = Math.max(1, colors.length - 1);
  return colors.map((col, idx) => `<stop offset="${Math.round((idx / denom) * 100)}%" stop-color="${col}"/>`).join('');
}

export function renderMedalDefsSprite() {
  const tierDefs = MEDAL_PALETTES.map(
    (p, lv) => `
      <linearGradient id="medal-rim-${lv}" x1="0%" y1="0%" x2="100%" y2="100%">${buildStops(p.rim)}</linearGradient>
      <radialGradient id="medal-well-${lv}" cx="50%" cy="40%" r="62%">${buildStops(p.well)}</radialGradient>
      <linearGradient id="emblem-${lv}" x1="0%" y1="0%" x2="100%" y2="100%">${buildStops(p.ink)}</linearGradient>`
  ).join('');

  return `<svg width="0" height="0" style="position:absolute;width:0;height:0;overflow:hidden" aria-hidden="true">
    <defs>
      <!-- Outer Metallic Casings, Enamel Wells & Emblem Inks Lv.0..10 -->
      ${tierDefs}

      <!-- Category Ribbons -->
      <linearGradient id="ribbon-output" x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stop-color="#34d399"/><stop offset="100%" stop-color="#065f46"/>
      </linearGradient>
      <linearGradient id="ribbon-throughput" x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stop-color="#38bdf8"/><stop offset="100%" stop-color="#075985"/>
      </linearGradient>
      <linearGradient id="ribbon-rhythm" x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stop-color="#fbbf24"/><stop offset="100%" stop-color="#92400e"/>
      </linearGradient>
      <linearGradient id="ribbon-tools" x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stop-color="#818cf8"/><stop offset="100%" stop-color="#3730a3"/>
      </linearGradient>
      <linearGradient id="ribbon-agents" x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stop-color="#c084fc"/><stop offset="100%" stop-color="#6b21a8"/>
      </linearGradient>
      <linearGradient id="ribbon-milestones" x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stop-color="#fb7185"/><stop offset="100%" stop-color="#9f1239"/>
      </linearGradient>

      <linearGradient id="medal-gloss" x1="0%" y1="0%" x2="70%" y2="90%">
        <stop offset="0%" stop-color="rgba(255,255,255,0.34)"/>
        <stop offset="50%" stop-color="rgba(255,255,255,0.06)"/>
        <stop offset="100%" stop-color="rgba(255,255,255,0)"/>
      </linearGradient>
    </defs>
  </svg>`;
}

// 6 Architectural Medal Casings (Outer Shell + Inner Enamel Well + Gloss Overlay)
function renderFrameLayers(shape, category, lv) {
  const rim = `url(#medal-rim-${lv})`;
  const well = `url(#medal-well-${lv})`;
  const rib = lv === 0 ? '#1e293b' : `url(#ribbon-${category})`;
  const ringStroke = lv === 0 ? '#334155' : rim;

  // Suspension ribbon clasp
  const ribbon = `
    <g opacity="${lv === 0 ? 0.55 : 1}">
      <path d="M36 4 H64 L60 22 H40 Z" fill="${rib}" stroke="rgba(255,255,255,0.16)" stroke-width="0.9"/>
      <path d="M45 4 H55 V22 H45 Z" fill="rgba(255,255,255,0.18)"/>
      <circle cx="50" cy="21" r="4.2" fill="none" stroke="${ringStroke}" stroke-width="2.4"/>
    </g>
  `;

  // Tier 7+ celestial aura spikes behind casing (Lv.7-8: 4 rays; Lv.9-10: full 8-ray sunburst)
  const aura =
    lv >= 9
      ? `<g stroke="url(#medal-rim-${lv})" stroke-width="1.7" opacity="0.82">
           <line x1="50" y1="14" x2="50" y2="21"/><line x1="50" y1="92" x2="50" y2="98"/>
           <line x1="7" y1="56" x2="14" y2="56"/><line x1="86" y1="56" x2="93" y2="56"/>
           <line x1="17" y1="25" x2="23" y2="31"/><line x1="83" y1="25" x2="77" y2="31"/>
           <line x1="17" y1="87" x2="23" y2="81"/><line x1="83" y1="87" x2="77" y2="81"/>
         </g>`
      : lv >= 7
        ? `<g stroke="url(#medal-rim-${lv})" stroke-width="1.35" opacity="0.62">
             <line x1="13" y1="36" x2="19" y2="41"/><line x1="87" y1="36" x2="81" y2="41"/>
             <line x1="13" y1="76" x2="19" y2="71"/><line x1="87" y1="76" x2="81" y2="71"/>
           </g>`
        : '';

  // Gold+ (Lv.5+) decorative side laurel sprigs
  const wings =
    lv >= 5
      ? `<g fill="none" stroke="${rim}" stroke-width="${lv >= 8 ? '1.8' : '1.5'}" stroke-linecap="round" opacity="${lv >= 8 ? '0.92' : '0.80'}">
           <path d="M14 68 C10 56 12 43 20 34"/>
           <path d="M13 62 L17 59 M12 54 L16 52 M14 46 L18 45"/>
           <path d="M86 68 C90 56 88 43 80 34"/>
           <path d="M87 62 L83 59 M88 54 L84 52 M86 46 L82 45"/>
         </g>`
      : '';

  let outerPath = '';
  let wellPath = '';
  let glossPath = '';

  switch (shape) {
    case 'shield':
      outerPath = 'M50 22 L81 29 V54 C81 73 66 86 50 93 C34 86 19 73 19 54 V29 Z';
      wellPath = 'M50 28 L74 34 V54 C74 69 62 79 50 85 C38 79 26 69 26 54 V34 Z';
      glossPath = 'M50 24 L78 30 V48 C62 42 36 52 22 61 V30 Z';
      break;
    case 'hex':
      outerPath = 'M50 20 L82 38 V74 L50 92 L18 74 V38 Z';
      wellPath = 'M50 27 L75 41 V71 L50 85 L25 71 V41 Z';
      glossPath = 'M50 22 L79 39 V52 C60 44 37 54 21 63 V39 Z';
      break;
    case 'diamond':
      outerPath = 'M50 18 L86 56 L50 94 L14 56 Z';
      wellPath = 'M50 26 L78 56 L50 86 L22 56 Z';
      glossPath = 'M50 20 L83 55 L50 52 L20 55 Z';
      break;
    case 'octagon':
      outerPath = 'M36 21 H64 L84 41 V71 L64 91 H36 L16 71 V41 Z';
      wellPath = 'M38 27 H62 L78 43 V69 L62 85 H38 L22 69 V43 Z';
      glossPath = 'M37 23 H63 L81 41 V52 C62 45 35 53 19 60 V41 Z';
      break;
    case 'crest':
      // Royal 12-point starburst seal
      outerPath =
        'M50 19 L58 24 L68 22 L72 31 L82 34 L81 44 L88 53 L82 62 L84 72 L74 77 L72 87 L62 87 L54 94 L45 88 L35 90 L30 81 L20 79 L21 69 L14 60 L20 51 L18 41 L27 36 L29 26 L39 26 Z';
      wellPath = 'M50 28 A28 28 0 1 1 49.9 28 Z';
      glossPath = 'M50 28 A28 28 0 0 1 77 49 C60 45 36 55 24 66 A28 28 0 0 1 50 28 Z';
      break;
    case 'laurel':
    default:
      outerPath = 'M50 21 A35 35 0 1 1 49.9 21 Z';
      wellPath = 'M50 28 A28 28 0 1 1 49.9 28 Z';
      glossPath = 'M50 23 A33 33 0 0 1 81 47 C62 42 36 53 19 64 A33 33 0 0 1 50 23 Z';
      break;
  }

  return `${ribbon}${aura}${wings}
    <path d="${outerPath}" fill="${rim}" stroke="rgba(255,255,255,0.22)" stroke-width="1"/>
    <path d="${wellPath}" fill="${well}" stroke="rgba(0,0,0,0.55)" stroke-width="1.4"/>
    <path d="${wellPath}" fill="none" stroke="${rim}" stroke-width="0.9" stroke-opacity="0.45"/>
    <path d="${glossPath}" fill="url(#medal-gloss)" pointer-events="none"/>
  `;
}

// Bottom tier diamond pips (5+5 grouped layout for 10-tier badges)
function renderRankPips(lv, maxLv = 10) {
  const dots = [];
  if (maxLv > 5) {
    const half = Math.ceil(maxLv / 2);
    const gap = 7.2;
    const midGap = 5.4;
    const totalW = (maxLv - 1) * gap + midGap;
    const startX = 50 - totalW / 2;
    for (let i = 0; i < maxLv; i++) {
      const cx = startX + i * gap + (i >= half ? midGap : 0);
      const filled = i < lv;
      const fill = filled ? `url(#medal-rim-${lv})` : '#1e293b';
      const stroke = filled ? 'rgba(255,255,255,0.52)' : '#334155';
      dots.push(
        `<polygon points="${cx},98.5 ${cx + 2.3},101.6 ${cx},104.7 ${cx - 2.3},101.6" fill="${fill}" stroke="${stroke}" stroke-width="0.75"/>`
      );
    }
  } else {
    const gap = 8.5;
    const startX = 50 - ((maxLv - 1) * gap) / 2;
    for (let i = 0; i < maxLv; i++) {
      const cx = startX + i * gap;
      const filled = i < lv;
      const fill = filled ? `url(#medal-rim-${lv})` : '#1e293b';
      const stroke = filled ? 'rgba(255,255,255,0.5)' : '#334155';
      dots.push(
        `<polygon points="${cx},98 ${cx + 2.8},101.5 ${cx},105 ${cx - 2.8},101.5" fill="${fill}" stroke="${stroke}" stroke-width="0.8"/>`
      );
    }
  }
  return `<g>${dots.join('')}</g>`;
}

// 36 Unique Centerpiece Vector Emblems (each centered in (34..66, 40..72), center = (50,56))
const EMBLEM_ART = {
  // --- Category 1: Creation & Engineering ---
  out_total: (c) => `
    <path d="M36 47 C41 44 46 45 50 48 C54 45 59 44 64 47 V66 C59 64 54 64 50 67 C46 64 41 64 36 66 Z" fill="none" stroke="${c}" stroke-width="2.1" stroke-linejoin="round"/>
    <line x1="50" y1="48" x2="50" y2="67" stroke="${c}" stroke-width="1.8"/>
    <path d="M55 41 L61 36 L63 39 L57 44 Z" fill="${c}"/>`,
  eng_prompts: (c) => `
    <path d="M37 45 H63 V61 H47 L40 67 V61 H37 Z" fill="none" stroke="${c}" stroke-width="2.1" stroke-linejoin="round"/>
    <circle cx="44.5" cy="53" r="1.9" fill="${c}"/>
    <circle cx="50" cy="53" r="1.9" fill="${c}"/>
    <circle cx="55.5" cy="53" r="1.9" fill="${c}"/>`,
  eng_prompt_chars: (c) => `
    <path d="M50 40 L59 55 L53 68 H47 L41 55 Z" fill="none" stroke="${c}" stroke-width="2.1" stroke-linejoin="round"/>
    <line x1="50" y1="40" x2="50" y2="53" stroke="${c}" stroke-width="1.8"/>
    <circle cx="50" cy="55" r="2.4" fill="${c}"/>
    <line x1="44" y1="71" x2="56" y2="71" stroke="${c}" stroke-width="2" stroke-linecap="round"/>`,
  eng_unique_files: (c) => `
    <path d="M40 42 H54 L61 49 V68 H40 Z" fill="none" stroke="${c}" stroke-width="2" stroke-linejoin="round"/>
    <polyline points="54,42 54,49 61,49" fill="none" stroke="${c}" stroke-width="1.8" stroke-linejoin="round"/>
    <path d="M45 55 L42.5 58 L45 61 M55 55 L57.5 58 L55 61 M51.5 53.5 L48.5 62.5" fill="none" stroke="${c}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>`,
  eng_main_convs: (c) => `
    <path d="M39 42 V69" stroke="${c}" stroke-width="2.3" stroke-linecap="round"/>
    <path d="M39 44 H61 L56 51.5 L61 59 H39" fill="none" stroke="${c}" stroke-width="2.1" stroke-linejoin="round"/>
    <circle cx="47" cy="51.5" r="2.2" fill="${c}"/>`,
  eng_epic_convs: (c) => `
    <polygon points="50,40 62,48 58,67 42,67 38,48" fill="none" stroke="${c}" stroke-width="2" stroke-linejoin="round"/>
    <polyline points="44,54 50,48 56,54" fill="none" stroke="${c}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
    <line x1="50" y1="48" x2="50" y2="62" stroke="${c}" stroke-width="2" stroke-linecap="round"/>`,
  eng_mega_convs: (c) => `
    <path d="M36 61 L40 49 H60 L64 61 L50 68 Z" fill="none" stroke="${c}" stroke-width="2" stroke-linejoin="round"/>
    <path d="M44 49 V43 H56 V49" fill="none" stroke="${c}" stroke-width="1.9"/>
    <line x1="50" y1="40" x2="50" y2="43" stroke="${c}" stroke-width="2.2" stroke-linecap="round"/>
    <line x1="42" y1="56" x2="58" y2="56" stroke="${c}" stroke-width="1.8" stroke-linecap="round"/>`,
  eng_new_files: (c) => `
    <path d="M40 42 H54 L60 48 V68 H40 Z" fill="none" stroke="${c}" stroke-width="2" stroke-linejoin="round"/>
    <line x1="50" y1="52" x2="50" y2="62" stroke="${c}" stroke-width="2.2" stroke-linecap="round"/>
    <line x1="45" y1="57" x2="55" y2="57" stroke="${c}" stroke-width="2.2" stroke-linecap="round"/>`,
  eng_conv_files: (c) => `
    <rect x="37" y="47" width="16" height="19" rx="2" fill="none" stroke="${c}" stroke-width="1.9"/>
    <path d="M43 47 V42 H61 V60 H53" fill="none" stroke="${c}" stroke-width="1.9" stroke-linejoin="round"/>
    <line x1="41" y1="54" x2="49" y2="54" stroke="${c}" stroke-width="1.7" stroke-linecap="round"/>
    <line x1="41" y1="59" x2="49" y2="59" stroke="${c}" stroke-width="1.7" stroke-linecap="round"/>`,

  // --- Category 2: Compute & Battle ---
  tp_fresh_total: (c) => `
    <circle cx="50" cy="56" r="13" fill="none" stroke="${c}" stroke-width="2"/>
    <circle cx="50" cy="56" r="4" fill="${c}"/>
    <path d="M50 43 C54 47 54 51 50 52 M63 56 C59 60 55 60 54 56 M50 69 C46 65 46 61 50 60 M37 56 C41 52 45 52 46 56" fill="none" stroke="${c}" stroke-width="1.9" stroke-linecap="round"/>`,
  tp_calls: (c) => `
    <circle cx="40" cy="47" r="3" fill="${c}"/><circle cx="60" cy="47" r="3" fill="${c}"/>
    <circle cx="38" cy="63" r="3" fill="${c}"/><circle cx="62" cy="63" r="3" fill="${c}"/>
    <circle cx="50" cy="55" r="4" fill="none" stroke="${c}" stroke-width="2.2"/>
    <path d="M42 49 L47 53 M58 49 L53 53 M41 61 L47 57 M59 61 L53 57" stroke="${c}" stroke-width="1.6"/>`,
  tp_active_weeks: (c) => `
    <rect x="37" y="45" width="26" height="22" rx="3" fill="none" stroke="${c}" stroke-width="2"/>
    <line x1="37" y1="52" x2="63" y2="52" stroke="${c}" stroke-width="1.8"/>
    <path d="M43 58 H57 M43 62.5 H52" stroke="${c}" stroke-width="2.1" stroke-linecap="round"/>`,
  tp_active_months: (c) => `
    <path d="M50 68 V50" stroke="${c}" stroke-width="2.1" stroke-linecap="round"/>
    <path d="M50 56 C42 56 38 51 39 44 C46 44 50 49 50 56 Z" fill="none" stroke="${c}" stroke-width="1.9" stroke-linejoin="round"/>
    <path d="M50 52 C58 52 62 47 61 41 C54 41 50 46 50 52 Z" fill="none" stroke="${c}" stroke-width="1.9" stroke-linejoin="round"/>
    <line x1="43" y1="68" x2="57" y2="68" stroke="${c}" stroke-width="2" stroke-linecap="round"/>`,
  tp_peak_week: (c) => `
    <rect x="38" y="57" width="5" height="10" rx="1.3" fill="${c}" opacity="0.65"/>
    <rect x="47.5" y="50" width="5" height="17" rx="1.3" fill="${c}" opacity="0.85"/>
    <rect x="57" y="42" width="5" height="25" rx="1.3" fill="${c}"/>
    <line x1="35" y1="68" x2="65" y2="68" stroke="${c}" stroke-width="1.8" stroke-linecap="round"/>`,
  tp_focus_days: (c) => `
    <circle cx="50" cy="56" r="13" fill="none" stroke="${c}" stroke-width="1.8"/>
    <circle cx="50" cy="56" r="7.5" fill="none" stroke="${c}" stroke-width="1.8"/>
    <circle cx="50" cy="56" r="2.8" fill="${c}"/>`,
  tp_hyper_days: (c) => `
    <polygon points="50,39 54,49 64,49 56,56 59,67 50,60 41,67 44,56 36,49 46,49" fill="none" stroke="${c}" stroke-width="1.9" stroke-linejoin="round"/>
    <circle cx="50" cy="55" r="3" fill="${c}"/>`,
  tp_debug_kills: (c) => `
    <path d="M40 46 L50 41 L60 46 V57 C60 64 55 68 50 70 C45 68 40 64 40 57 Z" fill="none" stroke="${c}" stroke-width="2"/>
    <polyline points="45,56 49,60 56,51" fill="none" stroke="${c}" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"/>`,
  tp_big_input: (c) => `
    <path d="M36 56 C41 47 59 47 64 56 C59 65 41 65 36 56 Z" fill="none" stroke="${c}" stroke-width="2"/>
    <circle cx="50" cy="56" r="4.5" fill="none" stroke="${c}" stroke-width="2"/>
    <circle cx="50" cy="56" r="1.8" fill="${c}"/>`,

  // --- Category 3: Endurance & Flow ---
  str_longest: (c) => `
    <path d="M50 39 C55 46 61 50 61 58 C61 65 56 70 50 70 C44 70 39 65 39 58 C39 52 44 48 45 44 C47 47 49 48 50 39 Z" fill="none" stroke="${c}" stroke-width="2.1" stroke-linejoin="round"/>
    <path d="M50 53 C53 56 54 60 52 64 C50 66 47 64 47 60 C47 57 49 55 50 53 Z" fill="${c}"/>`,
  flow_total: (c) => `
    <path d="M40 43 H60 L50 56 L60 69 H40 L50 56 Z" fill="none" stroke="${c}" stroke-width="2.1" stroke-linejoin="round"/>
    <line x1="38" y1="43" x2="62" y2="43" stroke="${c}" stroke-width="2.2" stroke-linecap="round"/>
    <line x1="38" y1="69" x2="62" y2="69" stroke="${c}" stroke-width="2.2" stroke-linecap="round"/>
    <circle cx="50" cy="64" r="2.2" fill="${c}"/>`,
  flow_longest: (c) => `
    <path d="M35 56 C38 48 44 48 47 56 C50 64 56 64 59 56 C61 51 63 51 65 56" fill="none" stroke="${c}" stroke-width="2.4" stroke-linecap="round"/>
    <circle cx="41" cy="50" r="2.2" fill="${c}"/>
    <circle cx="53" cy="62" r="2.2" fill="${c}"/>`,
  act_days: (c) => `
    <rect x="37" y="44" width="26" height="23" rx="3" fill="none" stroke="${c}" stroke-width="2"/>
    <line x1="37" y1="51" x2="63" y2="51" stroke="${c}" stroke-width="1.8"/>
    <line x1="44" y1="40" x2="44" y2="46" stroke="${c}" stroke-width="2.2" stroke-linecap="round"/>
    <line x1="56" y1="40" x2="56" y2="46" stroke="${c}" stroke-width="2.2" stroke-linecap="round"/>
    <polygon points="50,54 52,58 56,58.5 53,61.5 54,65 50,63 46,65 47,61.5 44,58.5 48,58" fill="${c}"/>`,
  hr_midnight: (c) => `
    <path d="M54 42 C46 43 40 50 41 58 C42 65 48 70 56 69 C50 67 47 61 48 54 C49 48 52 44 54 42 Z" fill="${c}"/>
    <circle cx="59" cy="46" r="1.7" fill="${c}"/><circle cx="63" cy="54" r="1.4" fill="${c}"/>
    <path d="M57 50 L58 53 L61 54 L58 55 L57 58 L56 55 L53 54 L56 53 Z" fill="${c}"/>`,
  hr_morning: (c) => `
    <path d="M36 62 H64" stroke="${c}" stroke-width="2.1" stroke-linecap="round"/>
    <path d="M41 62 A9 9 0 0 1 59 62" fill="none" stroke="${c}" stroke-width="2.1"/>
    <path d="M50 42 V47 M40 48 L43 51 M60 48 L57 51" stroke="${c}" stroke-width="2" stroke-linecap="round"/>`,
  hr_afternoon: (c) => `
    <circle cx="50" cy="56" r="6.2" fill="none" stroke="${c}" stroke-width="2.1"/>
    <path d="M50 42 V46 M50 66 V70 M36 56 H40 M60 56 H64 M40 46 L43 49 M57 63 L60 66 M60 46 L57 49 M43 63 L40 66" stroke="${c}" stroke-width="2" stroke-linecap="round"/>`,
  hr_evening: (c) => `
    <path d="M36 63 H64" stroke="${c}" stroke-width="2" stroke-linecap="round"/>
    <path d="M40 63 C42 54 46 50 50 50 C54 50 58 54 60 63" fill="none" stroke="${c}" stroke-width="2"/>
    <path d="M55 43 C53 45 53 48 56 49 C58 50 60 48 61 46 C59 46 57 45 55 43 Z" fill="${c}"/>
    <circle cx="42" cy="46" r="1.6" fill="${c}"/>`,
  act_weekend: (c) => `
    <circle cx="50" cy="56" r="13" fill="none" stroke="${c}" stroke-width="1.8"/>
    <polygon points="50,43 54,56 50,69 46,56" fill="none" stroke="${c}" stroke-width="1.8"/>
    <polygon points="50,45 53,55 47,55" fill="${c}"/>
    <circle cx="50" cy="56" r="2.2" fill="${c}"/>`,

  // --- Category 4: Tools ---
  tl_total: (c) => `
    <circle cx="46" cy="53" r="6" fill="none" stroke="${c}" stroke-width="2.1"/>
    <path d="M46 44 V47 M46 59 V62 M37 53 H40 M52 53 H55 M40 47 L42 49 M50 57 L52 59" stroke="${c}" stroke-width="2" stroke-linecap="round"/>
    <circle cx="57" cy="61" r="4.5" fill="none" stroke="${c}" stroke-width="1.9"/>
    <path d="M57 54 V56.5 M57 65.5 V68 M50 61 H52.5 M61.5 61 H64" stroke="${c}" stroke-width="1.8" stroke-linecap="round"/>`,
  tl_cmd: (c) => `
    <rect x="36" y="44" width="28" height="23" rx="3.5" fill="none" stroke="${c}" stroke-width="2"/>
    <polyline points="42,52 47,56 42,60" fill="none" stroke="${c}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>
    <line x1="50" y1="60" x2="58" y2="60" stroke="${c}" stroke-width="2.2" stroke-linecap="round"/>`,
  tl_write: (c) => `
    <path d="M38 64 L54 44 L59 48 L43 68 L37 69 Z" fill="none" stroke="${c}" stroke-width="2" stroke-linejoin="round"/>
    <line x1="50" y1="48" x2="55" y2="52" stroke="${c}" stroke-width="1.9"/>
    <path d="M47 68 H63" stroke="${c}" stroke-width="2.2" stroke-linecap="round"/>`,
  tl_read: (c) => `
    <circle cx="47" cy="53" r="8.5" fill="none" stroke="${c}" stroke-width="2.2"/>
    <circle cx="47" cy="53" r="3" fill="${c}"/>
    <line x1="53" y1="59" x2="62" y2="68" stroke="${c}" stroke-width="2.8" stroke-linecap="round"/>`,
  tl_web: (c) => `
    <circle cx="50" cy="56" r="13" fill="none" stroke="${c}" stroke-width="2"/>
    <ellipse cx="50" cy="56" rx="6" ry="13" fill="none" stroke="${c}" stroke-width="1.6"/>
    <line x1="37" y1="56" x2="63" y2="56" stroke="${c}" stroke-width="1.6"/>
    <line x1="39" y1="50" x2="61" y2="50" stroke="${c}" stroke-width="1.3"/>`,
  tl_browser: (c) => `
    <rect x="36" y="44" width="26" height="19" rx="2.5" fill="none" stroke="${c}" stroke-width="1.9"/>
    <line x1="36" y1="50" x2="62" y2="50" stroke="${c}" stroke-width="1.6"/>
    <polygon points="52,54 64,61 58,63 55,69" fill="${c}"/>`,
  tl_mcp: (c) => `
    <path d="M44 45 V52 M56 45 V52" stroke="${c}" stroke-width="2.3" stroke-linecap="round"/>
    <path d="M40 52 H60 V57 C60 62 55 65 50 65 C45 65 40 62 40 57 Z" fill="none" stroke="${c}" stroke-width="2" stroke-linejoin="round"/>
    <line x1="50" y1="65" x2="50" y2="70" stroke="${c}" stroke-width="2.3" stroke-linecap="round"/>`,
  tl_tasks: (c) => `
    <circle cx="50" cy="56" r="11.5" fill="none" stroke="${c}" stroke-width="2" stroke-dasharray="14 6"/>
    <polyline points="50,49 50,56 56,59" fill="none" stroke="${c}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>`,
  tl_conv_peak: (c) => `
    <polygon points="48,40 39,55 46,55 44,69 57,51 49,51" fill="none" stroke="${c}" stroke-width="1.9" stroke-linejoin="round"/>
    <path d="M58 44 L63 49 M59 58 L64 62 M36 46 L40 49" stroke="${c}" stroke-width="1.8" stroke-linecap="round"/>`,

  // --- Category 5: Thinking & Agents ---
  ai_think_chars: (c) => `
    <circle cx="50" cy="43" r="2.6" fill="${c}"/>
    <circle cx="38" cy="52" r="2.3" fill="${c}"/><circle cx="62" cy="52" r="2.3" fill="${c}"/>
    <circle cx="42" cy="66" r="2.3" fill="${c}"/><circle cx="58" cy="66" r="2.3" fill="${c}"/>
    <circle cx="50" cy="55" r="3.4" fill="none" stroke="${c}" stroke-width="2"/>
    <path d="M50 46 V51.5 M40 53 L46.8 54.5 M60 53 L53.2 54.5 M43.5 64 L48 58 M56.5 64 L52 58 M40 50 L48 44 M60 50 L52 44" stroke="${c}" stroke-width="1.65" stroke-linecap="round"/>`,
  ai_think_calls: (c) => `
    <path d="M50 42 C43 42 39 47 39 53 C39 57 42 60 44 62 V66 H56 V62 C58 60 61 57 61 53 C61 47 57 42 50 42 Z" fill="none" stroke="${c}" stroke-width="2" stroke-linejoin="round"/>
    <line x1="45" y1="70" x2="55" y2="70" stroke="${c}" stroke-width="2.1" stroke-linecap="round"/>
    <circle cx="50" cy="52" r="2.4" fill="${c}"/>`,
  ag_subagents: (c) => `
    <polygon points="50,41 55,50 45,50" fill="${c}"/>
    <polygon points="40,56 45,65 35,65" fill="none" stroke="${c}" stroke-width="1.9"/>
    <polygon points="60,56 65,65 55,65" fill="none" stroke="${c}" stroke-width="1.9"/>
    <path d="M50 50 V55 M50 55 L41 56 M50 55 L59 56" stroke="${c}" stroke-width="1.7"/>`,
  ag_swarm_peak: (c) => `
    <polygon points="50,41 56,45 56,52 50,56 44,52 44,45" fill="${c}"/>
    <polygon points="40,56 45,59 45,65 40,68 35,65 35,59" fill="none" stroke="${c}" stroke-width="1.8"/>
    <polygon points="60,56 65,59 65,65 60,68 55,65 55,59" fill="none" stroke="${c}" stroke-width="1.8"/>
    <polygon points="50,59 55,62 55,68 50,71 45,68 45,62" fill="none" stroke="${c}" stroke-width="1.8"/>`,
  ag_messages: (c) => `
    <circle cx="41" cy="56" r="3" fill="${c}"/><circle cx="59" cy="56" r="3" fill="${c}"/>
    <path d="M44 50 C48 47 52 47 56 50" fill="none" stroke="${c}" stroke-width="2" stroke-linecap="round"/>
    <path d="M56 62 C52 65 48 65 44 62" fill="none" stroke="${c}" stroke-width="2" stroke-linecap="round"/>
    <polygon points="55,48 58,51 54,52" fill="${c}"/>
    <polygon points="45,64 42,61 46,60" fill="${c}"/>`,
  pl_plans: (c) => `
    <circle cx="50" cy="43" r="2.5" fill="none" stroke="${c}" stroke-width="2"/>
    <line x1="49" y1="45" x2="41" y2="68" stroke="${c}" stroke-width="2.2" stroke-linecap="round"/>
    <line x1="51" y1="45" x2="59" y2="68" stroke="${c}" stroke-width="2.2" stroke-linecap="round"/>
    <path d="M42 58 Q50 63 58 58" fill="none" stroke="${c}" stroke-width="1.8"/>`,
  mm_media: (c) => `
    <circle cx="50" cy="56" r="12.5" fill="none" stroke="${c}" stroke-width="2"/>
    <circle cx="50" cy="56" r="4.5" fill="none" stroke="${c}" stroke-width="1.9"/>
    <line x1="50" y1="44" x2="54" y2="52" stroke="${c}" stroke-width="1.6"/>
    <line x1="61" y1="53" x2="54" y2="58" stroke="${c}" stroke-width="1.6"/>
    <line x1="56" y1="67" x2="48" y2="60" stroke="${c}" stroke-width="1.6"/>
    <line x1="40" y1="60" x2="46" y2="53" stroke="${c}" stroke-width="1.6"/>`,
  mm_imggen: (c) => `
    <rect x="37" y="44" width="26" height="22" rx="3" fill="none" stroke="${c}" stroke-width="2"/>
    <circle cx="44" cy="51" r="2.2" fill="${c}"/>
    <polyline points="38,63 46,55 52,60 57,54 62,62" fill="none" stroke="${c}" stroke-width="1.9" stroke-linejoin="round"/>`,
  ag_workflows: (c) => `
    <rect x="37" y="43" width="9" height="7" rx="1.6" fill="none" stroke="${c}" stroke-width="1.8"/>
    <rect x="54" y="43" width="9" height="7" rx="1.6" fill="none" stroke="${c}" stroke-width="1.8"/>
    <rect x="45.5" y="61" width="9" height="7" rx="1.6" fill="${c}"/>
    <path d="M41.5 50 V55.5 H58.5 V50 M50 55.5 V61" fill="none" stroke="${c}" stroke-width="1.8"/>`,

  // --- Category 6: Milestones ---
  pk_day_fresh: (c) => `
    <polyline points="35,66 46,45 53,56 58,49 65,66" fill="none" stroke="${c}" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"/>
    <polygon points="46,45 49,51 43,51" fill="${c}"/>
    <line x1="34" y1="66" x2="66" y2="66" stroke="${c}" stroke-width="1.9" stroke-linecap="round"/>`,
  pk_day_output: (c) => `
    <path d="M39 66 C41 53 49 44 61 42 C58 51 53 58 43 62 Z" fill="none" stroke="${c}" stroke-width="2" stroke-linejoin="round"/>
    <line x1="38" y1="67" x2="54" y2="51" stroke="${c}" stroke-width="1.9" stroke-linecap="round"/>`,
  pk_day_calls: (c) => `
    <polygon points="52,40 41,57 49,57 47,71 59,53 51,53" fill="${c}"/>`,
  pk_10m_days: (c) => `
    <path d="M36 62 C41 49 52 44 63 45 C58 50 56 54 61 56 C55 60 52 64 46 66 Z" fill="none" stroke="${c}" stroke-width="2" stroke-linejoin="round"/>
    <path d="M40 60 L54 49" stroke="${c}" stroke-width="1.8" stroke-linecap="round"/>
    <circle cx="56" cy="48" r="2" fill="${c}"/>`,
  pk_30m_days: (c) => `
    <circle cx="50" cy="56" r="4.5" fill="${c}"/>
    <circle cx="50" cy="56" r="11" fill="none" stroke="${c}" stroke-width="1.9" stroke-dasharray="6 4"/>
    <path d="M50 40 V45 M50 67 V72 M34 56 H39 M61 56 H66" stroke="${c}" stroke-width="2" stroke-linecap="round"/>`,
  pk_50m_days: (c) => `
    <polygon points="50,39 54,51 66,56 54,61 50,73 46,61 34,56 46,51" fill="none" stroke="${c}" stroke-width="2" stroke-linejoin="round"/>
    <circle cx="50" cy="56" r="3.2" fill="${c}"/>`,
  pk_conv_fresh: (c) => `
    <path d="M50 40 C55 46 56 54 54 61 H46 C44 54 45 46 50 40 Z" fill="none" stroke="${c}" stroke-width="2.1"/>
    <path d="M46 56 L40 63 H46 M54 56 L60 63 H54" fill="none" stroke="${c}" stroke-width="1.8" stroke-linejoin="round"/>
    <circle cx="50" cy="51" r="2.2" fill="${c}"/>
    <path d="M48 64 L50 70 L52 64 Z" fill="${c}"/>`,
  cv_marathon: (c) => `
    <path d="M50 56 C50 53 54 53 54 56 C54 61 46 62 45 56 C44 48 56 46 59 54 C62 63 50 69 41 63 C35 58 37 45 48 43 C57 42 64 49 63 59" fill="none" stroke="${c}" stroke-width="2.1" stroke-linecap="round"/>`,
  pk_1m_out_days: (c) => `
    <path d="M37 64 L39 48 L46 55 L50 43 L54 55 L61 48 L63 64 Z" fill="none" stroke="${c}" stroke-width="2.1" stroke-linejoin="round"/>
    <circle cx="39" cy="46" r="1.8" fill="${c}"/><circle cx="50" cy="41" r="2.1" fill="${c}"/><circle cx="61" cy="46" r="1.8" fill="${c}"/>`,
};

export function renderMedalSvg(badge, size = 76) {
  const lv = Math.max(0, Math.min(10, Number(badge?.level || 0)));
  const frame = renderFrameLayers(badge?.shape || 'laurel', badge?.category || 'output', lv);
  const ink = `url(#emblem-${lv})`;
  const artFn = EMBLEM_ART[badge?.id] || EMBLEM_ART.out_total;
  const art = `<g opacity="${lv === 0 ? 0.42 : 1}">${artFn(ink)}</g>`;
  const pips = renderRankPips(lv, Number(badge?.maxLevel || 10));

  return `<svg width="${size}" height="${Math.round(size * 1.08)}" viewBox="0 0 100 108" class="medal-svg lv-tier-${lv}" role="img" aria-label="${badge?.title || '勋章'}">
    ${frame}
    ${art}
    ${pips}
  </svg>`;
}
