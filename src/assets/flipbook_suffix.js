;

  const SCENES = [
    { id: 'cinema', ico: '📱', label: 'App翻页' },
    { id: 'warp', ico: '🚀', label: '跃迁' },
    { id: 'orbit', ico: '🎡', label: '环幕' },
    { id: 'stack', ico: '🃏', label: '叠牌' },
    { id: 'codex', ico: '📖', label: '书卷' },
  ];
  const THEMES = [
    { id: 'cyber', ico: '⚡', label: '赛博' },
    { id: 'atelier', ico: '🏛', label: '黑金' },
    { id: 'minimal', ico: '☀️', label: '晨曦' },
    { id: 'aurora', ico: '🌸', label: '幻彩' },
  ];

  const state = {
    page: 0,
    scene: DATA.styleHint?.defaultScene || 'cinema',
    theme: DATA.styleHint?.defaultTheme || 'cyber',
    autoTour: false,
    revealed: false,
    annual: Boolean(DATA.annualMode),
    sound: true,
    unlockedPeak: false,
    unlockedStamp: false,
    stampJustSlammed: false,
    scaleIdx: 0,
    selectedHr: DATA.chronotype?.peakHr ?? 3,
    selectedPhraseIdx: 0,
    selectedDomainIdx: 0,
    turning: false,
    dragging: false,
    warpBoost: 1,
  };
  document.documentElement.setAttribute('data-theme', state.theme);


  // =========================================================================
  // App-Style 3D Flip Deck + Fine-Grained Intra-Module Element Assembly
  // =========================================================================
  const Cinema2D = (() => {
    let cv = null;
    let ctx = null;
    let artEl = null;
    let camEl = null;
    let rafId = 0;
    let running = false;
    let lastW = 0;
    let lastH = 0;
    let lastDpr = 0;
    let startTime = performance.now();
    let builtKey = '';
    let prevPage = 0;
    let pageDir = 1;
    let latestState = {};
    let onActionHandler = null;

    let tiltRx = 0, tiltRy = 0;
    let targetTiltRx = 0, targetTiltRy = 0;
    let dragging = false;
    let ptrDown = false;
    let downX = 0, downY = 0, lastX = 0, lastY = 0;
    const bursts = [];

    const THEME_2D = {
      cyber: { card: '#0d1527', line: '#293957', ink: '#f8fafc', muted: '#94a3b8', accent: '#3de066', sky: '#38bdf8', gold: '#fbbf24', purple: '#c084fc' },
      atelier: { card: '#171009', line: '#4a3520', ink: '#fef3c7', muted: '#d6bfa3', accent: '#fbbf24', sky: '#f59e0b', gold: '#fef08a', purple: '#fb923c' },
      minimal: { card: '#ffffff', line: '#cbd5e1', ink: '#0f172a', muted: '#475569', accent: '#059669', sky: '#0284c7', gold: '#d97706', purple: '#7c3aed' },
      aurora: { card: '#140a28', line: '#442674', ink: '#fdf4ff', muted: '#c4b5fd', accent: '#ec4899', sky: '#22d3ee', gold: '#fde047', purple: '#c084fc' },
    };

    function escStr(s) {
      return String(s ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
    }
    function trunc(str, n = 14) {
      const s = String(str || '');
      return s.length > n ? s.slice(0, n - 1) + '…' : s;
    }
    function fmtNum2D(n) {
      const x = Number(n || 0);
      if (x >= 1e9) return (x / 1e9).toFixed(2) + 'B';
      if (x >= 1e6) return (x / 1e6).toFixed(2) + 'M';
      if (x >= 1e3) return (x / 1e3).toFixed(1) + 'k';
      return String(Math.round(x));
    }
    function safeTitle(c, DATA, st) {
      if (!c) return '保密战役';
      if (!DATA.sharePublic && st.revealed && c.secretTitle) return c.secretTitle;
      return c.maskedTitle || '保密战役';
    }
    function safePhrase(r, DATA, st) {
      if (!r) return '';
      if (!DATA.sharePublic && st.revealed) return r.label || '';
      return r.maskedLabel || r.label || '';
    }

    const H = { esc: escStr, trunc, fmtNum: fmtNum2D, safeTitle, safePhrase, getLatestState: () => latestState };


  const APP_STEP_NAMES = [
    '启封序幕', '热力逐日点亮', '算力等比叠装', '24H星盘刻录', '今日闭环与杠杆',
    '灵魂暗号解析', '舰队与语言拼装', '主攻疆域绘制', '六维与勋章镶嵌', '归档与御玺封存',
  ];

  function renderScaleStackArt(sIdx, DATA, pal, H) {
    const s = DATA.summary || {};
    const l = DATA.leverage || {};
    const f = DATA.finops || {};
    if (sIdx === 0) {
      const nBooks = 10;
      const cols = [pal.accent, pal.sky, pal.purple, pal.gold, '#fb7185', '#14b8a6'];
      let stack = '';
      for (let i = 0; i < nBooks; i++) {
        const delay = (0.28 + i * 0.055).toFixed(2) + 's';
        const col = cols[i % cols.length];
        const wPct = 82 - (i % 3) * 7;
        const shift = ((i % 2 === 0 ? -1 : 1) * ((i * 5) % 9)).toFixed(0);
        stack += `<div class="app-brick app-asm-pop" style="--d:${delay};width:${wPct}%;margin-left:${shift}px;border-color:${col};background:linear-gradient(90deg,${col}44,${col}18)">
          <span class="app-brick-foil" style="background:${col}"></span>
          <span class="app-brick-pages"></span>
          <b style="color:${col}">VOL.${String(nBooks - i).padStart(2, '0')}</b>
        </div>`;
      }
      return `<div class="app-scale-stage">
        <div class="app-brick-col">${stack}</div>
        <div class="app-human-ref app-asm-pop" style="--d:0.55s">
          <div class="app-ref-bar" style="--d:0.42s"><span>${H.esc(s.paperHeightMeters || 0)}m vs 1.75m</span></div>
          <div class="app-human-fig">
            <i class="hh"></i><i class="hb"></i><i class="hl"></i>
            <small>1.75m 人类</small>
          </div>
          <div class="app-ref-stat">
            <b>${H.esc(s.threeBodyBooks || 0)} 部《三体》</b>
            <span>共著 ${H.esc(Math.round((l.outChars || 0) / 10000).toLocaleString())} 万字</span>
          </div>
        </div>
      </div>`;
    }
    if (sIdx === 1) {
      let floors = '';
      for (let i = 0; i < 8; i++) {
        const delay = (0.28 + i * 0.06).toFixed(2) + 's';
        floors += `<div class="app-floor app-asm-pop" style="--d:${delay}">
          <span></span><span class="lit"></span><span></span><span class="lit"></span><span class="lit"></span>
        </div>`;
      }
      return `<div class="app-scale-stage">
        <div class="app-tower">${floors}</div>
        <div class="app-human-ref app-asm-pop" style="--d:0.55s">
          <div class="app-ref-stat">
            <b style="color:${pal.sky}">${H.esc(s.devYears || 0)} 年工时</b>
            <span>等价 ${(s.estCodeLines || 0).toLocaleString()} 行核心源码</span>
            <span>平均 ${H.esc(l.toolsPerPrompt || 0)} 次工具协同/问</span>
          </div>
        </div>
      </div>`;
    }
    if (sIdx === 2) {
      let packs = '';
      for (let i = 0; i < 8; i++) {
        const delay = (0.28 + i * 0.055).toFixed(2) + 's';
        packs += `<div class="app-a4-pack app-asm-pop" style="--d:${delay}">A4 · 80g PACK</div>`;
      }
      return `<div class="app-scale-stage">
        <div class="app-brick-col"><div class="app-pallet app-asm-pop" style="--d:0.14s"></div>${packs}</div>
        <div class="app-human-ref app-asm-pop" style="--d:0.38s">
          <div class="app-ref-stat">
            <b style="color:${pal.accent}">${H.esc((s.a4Pages || 0).toLocaleString())} 页 A4</b>
            <span>纸塔实测高 ${H.esc(s.paperHeightMeters || 0)} 米</span>
            <span>新建源码文件 ${(s.newFileWrites || 0).toLocaleString()} 份</span>
          </div>
        </div>
      </div>`;
    }
    let ingots = '';
    for (let i = 0; i < 9; i++) {
      const delay = (0.26 + i * 0.05).toFixed(2) + 's';
      ingots += `<div class="app-ingot app-asm-pop" style="--d:${delay}">999.9</div>`;
    }
    return `<div class="app-scale-stage">
      <div class="app-vault-grid">${ingots}</div>
      <div class="app-human-ref app-asm-pop" style="--d:0.55s">
        <div class="app-ref-stat">
          <b style="color:${pal.gold}">省下 $${H.esc(Number(f.savedUsd || 0).toLocaleString())}</b>
          <span>前缀缓存命中率 ${H.esc(s.cacheHitRate || 0)}%</span>
          <span>实际开销仅占比 ${H.esc(Math.max(1, 100 - Number(f.savedPct || 0)).toFixed(1))}%</span>
        </div>
      </div>
    </div>`;
  }

  function buildBento3DHtml(DATA, st, pal, H) {
    const s = DATA.summary || {};
    const t = DATA.tools || {};
    const c = DATA.chronotype || {};
    const l = DATA.leverage || {};
    const a = DATA.autonomy || {};
    const f = DATA.finops || {};
    const pk = DATA.peakDay || {};
    const ch = DATA.contextHealth || {};
    const ps = DATA.persona || {};
    const ach = DATA.achievements || {};
    const fb = DATA.firstBattle || {};
    const page = Math.max(0, Math.min(9, Number(st.page || 0)));
    const yr = (DATA.lastDate || '').slice(0, 4) || '2026';
    const repTitle = st.annual ? `${yr} AI 协同年度报告` : 'AI 编程互动回忆书';
    const animCls = st.pageDir < 0 ? 'app-flip-prev' : 'app-flip-next';

    const hdrPill = (badge, title) => `
      <div class="app-mod-head app-asm-pop" style="--d:0.04s">
        <div class="app-mod-kicker"><i class="app-dot"></i> ${H.esc(badge)}</div>
        <h2 class="app-mod-title">${H.esc(title)}</h2>
      </div>`;

    let inner = '';

    // =====================================================================
    // PAGE 00 — App Splash Blueprint (4 Logo Tiles -> Title -> Chips -> CTA)
    // =====================================================================
    if (page === 0) {
      inner = `
        <div class="app-hero-center">
          <div class="app-logo-asm">
            <span class="app-logo-q app-asm-pop" style="--d:0.04s;background:${pal.accent}"></span>
            <span class="app-logo-q app-asm-pop" style="--d:0.08s;background:${pal.sky}"></span>
            <span class="app-logo-q app-asm-pop" style="--d:0.12s;background:${pal.gold}"></span>
            <span class="app-logo-q app-asm-pop" style="--d:0.16s;background:${pal.purple}"></span>
          </div>
          <div class="app-eyebrow app-asm-pop" style="--d:0.18s">${yr} EDITION // ANTIGRAVITY CHRONICLE</div>
          <h1 class="app-splash-h1 app-asm-pop" style="--d:0.22s">${H.esc(repTitle)}</h1>
          <p class="app-splash-sub app-asm-pop" style="--d:0.26s">${H.esc(DATA.firstDate)} → ${H.esc(DATA.lastDate)} · 每一项数据拆解重组你的编程时刻</p>
          <div class="app-chip-pack">
            <span class="app-chip app-asm-pop" style="--d:0.28s">🔥 ${H.esc(s.activeDays || 0)} 天活跃</span>
            <span class="app-chip app-asm-pop" style="--d:0.32s">⚔️ ${H.esc(s.mainConvs || 0)} 场主战役</span>
            <span class="app-chip app-asm-pop" style="--d:0.36s">⚡ 1 : ${H.esc(l.charRatio || 1)}× 杠杆</span>
            <span class="app-chip app-asm-pop" style="--d:0.40s">🧩 ${H.esc(s.domainCount || 0)} 大领域</span>
          </div>
          <div class="app-cta-row app-asm-pop" style="--d:0.42s">
            <button type="button" class="app-cta-btn" data-cin-act="open">▶ 开启数据组装之旅</button>
          </div>
        </div>`;
    }

    // =====================================================================
    // PAGE 01 — Heatmap Cell-by-Cell Wave + First Battle Ticket
    // =====================================================================
    else if (page === 1) {
      const cellsRaw = (DATA.heatmapCells || []).slice(-70);
      const maxF = Math.max(1, ...cellsRaw.map(x => Number(x.f || 0)));
      const cols = Math.max(7, Math.ceil(cellsRaw.length / 7));
      let gridHtml = '';
      for (let i = 0; i < cols * 7; i++) {
        const it = cellsRaw[i];
        const fVal = it ? Number(it.f || 0) : 0;
        const lvl = fVal <= 0 ? 0 : Math.min(4, Math.ceil((fVal / maxF) * 4));
        const isPeak = it && pk.date && it.d === pk.date;
        const cDelay = (0.20 + (i % cols) * 0.045 + Math.floor(i / cols) * 0.025).toFixed(2) + 's';
        gridHtml += `<span class="app-hm-cell lvl-${lvl}${isPeak ? ' is-peak' : ''}" style="--cd:${cDelay};--cz:${lvl * 5}px" title="${it ? `${H.esc(it.d)}: ${H.esc(H.fmtNum(fVal))}` : ''}"></span>`;
      }
      const fbTitle = H.trunc(H.safeTitle(fb, DATA, st), 18);
      inner = `
        ${hdrPill('ACT 01 // 起点与能量热力矩阵', '从第一天起，逐格点亮高能轨迹')}
        <div class="app-ticket app-asm-pop" style="--d:0.14s">
          <div>
            <small>FIRST CONTACT · 首次并肩</small>
            <b>${H.esc(fb.date || DATA.firstDate)} · ${H.esc(fbTitle)}</b>
          </div>
          <span class="app-ticket-pill">首战 ${(fb.calls || 0).toLocaleString()} 轮</span>
        </div>
        <div class="app-hm-wrap app-asm-pop" style="--d:0.20s">
          <div class="app-hm-days"><span>一</span><span>二</span><span>三</span><span>四</span><span>五</span><span>六</span><span>日</span></div>
          <div class="app-hm-grid" style="--cols:${cols}">${gridHtml}</div>
        </div>
        <div class="app-hm-foot app-asm-pop" style="--d:0.72s">
          <div class="app-streak-bar">
            <span>🔥 最长连击 <b>${H.esc(s.longestStreak || 0)}</b> 天 (当前 ${H.esc(s.currentStreak || 0)} 天)</span>
            <div class="app-bar-trk"><div class="app-bar-fl" style="--bw:88%;--d:0.78s"></div></div>
          </div>
          <div class="app-legend">低 <i class="lvl-0"></i><i class="lvl-1"></i><i class="lvl-2"></i><i class="lvl-3"></i><i class="lvl-4"></i> 高</div>
        </div>`;
    }

    // =====================================================================
    // PAGE 02 — Annual Scale (Odometer + Brick-by-Brick Stack Assembly)
    // =====================================================================
    else if (page === 2) {
      const scales = ['书山对比', '工程师工时', 'A4 纸塔', '缓存金库'];
      const sIdx = Number(st.scaleIdx || 0) % 4;
      inner = `
        ${hdrPill('ACT 02 // 算力实体尺度对比', '每一行代码与字句，逐层堆叠成你的体量')}
        <div class="app-odo-banner app-asm-pop" style="--d:0.12s">
          <div class="app-odo-num" data-odo="${H.esc(H.fmtNum(s.totalOutput || 0))}">${H.esc(H.fmtNum(s.totalOutput || 0))}</div>
          <div class="app-odo-meta">
            <div>总吞吐 <b data-odo="${H.esc(H.fmtNum(s.totalProcessed || 0))}">${H.esc(H.fmtNum(s.totalProcessed || 0))}</b> · 净耗 <b>${H.esc(H.fmtNum(s.totalFresh || 0))}</b></div>
            <div>共 <b>${H.esc((s.totalCalls || 0).toLocaleString())}</b> 轮对话 · 缓存命中 <b>${H.esc(s.cacheHitRate || 0)}%</b></div>
          </div>
        </div>
        <div class="app-tab-bar app-asm-pop" style="--d:0.20s">
          ${scales.map((nm, k) => `<button type="button" class="app-tab ${k === sIdx ? 'on' : ''}" data-cin-act="nextScale" data-cin-val="${k}">${H.esc(nm)}</button>`).join('')}
        </div>
        ${renderScaleStackArt(sIdx, DATA, pal, H)}`;
    }

    // =====================================================================
    // PAGE 03 — 24h Chronotype Clock (24 Radial Bars Grow Clockwise + Peak Shutter)
    // =====================================================================
    else if (page === 3) {
      const hourly = c.hourlyCalls || new Array(24).fill(0);
      const maxHr = Math.max(1, ...hourly);
      const selHr = Number(st.selectedHr ?? c.peakHr ?? 3);
      const mult = s.avgDailyFresh && pk.fresh ? (pk.fresh / s.avgDailyFresh).toFixed(1) : '1.0';
      let blades = '';
      for (let hr = 0; hr < 24; hr++) {
        const ang = (hr / 24) * Math.PI * 2 - Math.PI * 0.5;
        const r0 = 76;
        const r1 = r0 + 14 + (hourly[hr] / maxHr) * 66;
        const x0 = 170 + Math.cos(ang) * r0;
        const y0 = 170 + Math.sin(ang) * r0;
        const x1 = 170 + Math.cos(ang) * r1;
        const y1 = 170 + Math.sin(ang) * r1;
        const lx = 170 + Math.cos(ang) * 158;
        const ly = 170 + Math.sin(ang) * 158;
        const isSel = hr === selHr;
        const isNight = hr < 6 || hr >= 22;
        const col = isSel ? pal.gold : (isNight ? pal.purple : pal.accent);
        const del = (0.08 + hr * 0.012).toFixed(2) + 's';
        blades += `<g data-cin-act="hr" data-cin-val="${hr}" class="app-clock-spoke" style="cursor:pointer;--d:${del}">
          <line x1="${x0.toFixed(1)}" y1="${y0.toFixed(1)}" x2="${x1.toFixed(1)}" y2="${y1.toFixed(1)}"
                stroke="${col}" stroke-width="${isSel ? 8 : 5}" stroke-linecap="round" opacity="${isSel ? 1 : 0.8}"/>
          ${hr % 3 === 0 || isSel ? `<text x="${lx.toFixed(1)}" y="${(ly + 3.5).toFixed(1)}" text-anchor="middle" fill="${isSel ? pal.gold : pal.muted}" font-size="${isSel ? 11 : 9}" font-weight="800">${String(hr).padStart(2, '0')}</text>` : ''}
        </g>`;
      }
      inner = `
        ${hdrPill('ACT 03 // 24H 作息节律刻录', `${c.title || '凌晨战神'} · ${c.desc || ''}`)}
        <div class="app-clock-layout">
          <svg viewBox="0 0 340 340" class="app-clock-svg app-asm-pop" style="--d:0.06s">
            <circle cx="170" cy="170" r="144" fill="none" stroke="${pal.line}" stroke-dasharray="6 8"/>
            <circle cx="170" cy="170" r="76" fill="${pal.card}" stroke="${pal.line}" stroke-width="1.5"/>
            ${blades}
            <g data-cin-act="unlockPeak" style="cursor:pointer">
              <circle cx="170" cy="170" r="64" fill="${st.unlockedPeak ? pal.gold + '22' : pal.card}" stroke="${st.unlockedPeak ? pal.gold : pal.purple}" stroke-width="2.5"/>
              <text x="170" y="158" text-anchor="middle" fill="${pal.gold}" font-size="${st.unlockedPeak ? 18 : 20}" font-weight="900">${st.unlockedPeak ? H.esc(pk.date || '') : `⚡ ${H.esc(mult)}×`}</text>
              <text x="170" y="182" text-anchor="middle" fill="${pal.ink}" font-size="12" font-weight="800">${st.unlockedPeak ? `${H.esc(mult)}× 日均峰值` : '点击开峰'}</text>
              <text x="170" y="200" text-anchor="middle" fill="${pal.sky}" font-size="10">${st.unlockedPeak ? `${H.esc(H.fmtNum(pk.fresh || 0))} 新消耗` : `${String(selHr).padStart(2, '0')}:00 时刻`}</text>
            </g>
          </svg>
          <div class="app-clock-side">
            <div class="app-mini-stat app-asm-pop" style="--d:0.16s"><small>选中时段活跃度</small><b>${String(selHr).padStart(2, '0')}:00 · ${H.esc((hourly[selHr] || 0).toLocaleString())} 轮</b></div>
            <div class="app-mini-stat app-asm-pop" style="--d:0.24s"><small>凌晨 00–05 夜间占比</small><b style="color:${pal.purple}">${H.esc(c.nightPct || 0)}% (${H.esc((c.nightCalls || 0).toLocaleString())} 轮)</b></div>
            <div class="app-mini-stat app-asm-pop" style="--d:0.32s"><small>巅峰单日状态</small><b>${st.unlockedPeak ? `✓ ${H.esc(pk.date)} 已揭晓` : '点击星盘中心或左坞揭晓'}</b></div>
          </div>
        </div>`;
    }

    // =====================================================================
    // PAGE 04 — Daily Closure Rings + 4 Sequentially Staggered KPI Tiles
    // =====================================================================
    else if (page === 4) {
      const r1 = 56, r2 = 42, r3 = 28;
      const boost = Number(st.factoryBoost || 1);
      const c1 = 2 * Math.PI * r1, c2 = 2 * Math.PI * r2, c3 = 2 * Math.PI * r3;
      const kpis = [
        { k: '人机杠杆', v: `1 : ${l.charRatio || 1}`, s: `${(l.userPrompts || 0).toLocaleString()} 指令 · ×${boost}`, c: pal.gold, d: '0.16s' },
        { k: '最长单令', v: `${a.maxMin || 0}m`, s: `累计心流 ${l.totalFlowHours || 0}h`, c: pal.sky, d: '0.22s' },
        { k: '工具狂飙', v: `${(t.total || 0).toLocaleString()}`, s: `编辑命中 ${l.editHitRate || 0}%`, c: pal.accent, d: '0.28s' },
        { k: '并发军团', v: `${a.maxParallelTools || 1} 并发`, s: `峰窗 ${H.fmtNum(ch.maxCtx || 0)} · 写入 ${(t.writes || 0).toLocaleString()}`, c: pal.purple, d: '0.34s' },
      ];
      inner = `
        ${hdrPill('ACT 04 // 插件闭环三环与杠杆指标', '三色同心圆弧逐圈绘制，四项内核指标逐块落位')}
        <div class="app-rings-top app-asm-pop" style="--d:0.06s" data-cin-act="boostFactory">
          <svg viewBox="0 0 150 150" class="app-rings-svg">
            <circle cx="75" cy="75" r="${r1}" fill="none" stroke="${pal.line}" stroke-width="10"/>
            <circle cx="75" cy="75" r="${r2}" fill="none" stroke="${pal.line}" stroke-width="10"/>
            <circle cx="75" cy="75" r="${r3}" fill="none" stroke="${pal.line}" stroke-width="10"/>
            <circle cx="75" cy="75" r="${r1}" fill="none" stroke="${pal.accent}" stroke-width="10" stroke-linecap="round"
                    stroke-dasharray="${c1.toFixed(1)}" style="--cmax:${c1.toFixed(1)};--cend:${(c1 * 0.14).toFixed(1)};--d:0.10s" class="app-ring-draw"/>
            <circle cx="75" cy="75" r="${r2}" fill="none" stroke="${pal.sky}" stroke-width="10" stroke-linecap="round"
                    stroke-dasharray="${c2.toFixed(1)}" style="--cmax:${c2.toFixed(1)};--cend:${(c2 * 0.22).toFixed(1)};--d:0.16s" class="app-ring-draw"/>
            <circle cx="75" cy="75" r="${r3}" fill="none" stroke="${pal.gold}" stroke-width="10" stroke-linecap="round"
                    stroke-dasharray="${c3.toFixed(1)}" style="--cmax:${c3.toFixed(1)};--cend:${(c3 * 0.28).toFixed(1)};--d:0.22s" class="app-ring-draw"/>
            <text x="75" y="79" text-anchor="middle" fill="${pal.ink}" font-size="14" font-weight="900">1:${H.esc(l.charRatio || 1)}</text>
          </svg>
          <div class="app-ring-bars">
            <div class="app-rbar"><span>净耗算力 · ${H.esc(H.fmtNum(s.totalFresh || 0))}</span><div class="app-bar-trk"><div class="app-bar-fl" style="--bw:88%;--d:0.12s"></div></div></div>
            <div class="app-rbar"><span>对话轮次 · ${H.esc((s.totalCalls || 0).toLocaleString())} 轮</span><div class="app-bar-trk"><div class="app-bar-fl" style="--bw:82%;--d:0.20s;background:${pal.sky}"></div></div></div>
            <div class="app-rbar"><span>连续作战 · ${H.esc(s.longestStreak || 0)} 天连击</span><div class="app-bar-trk"><div class="app-bar-fl" style="--bw:76%;--d:0.28s;background:${pal.gold}"></div></div></div>
          </div>
        </div>
        <div class="app-kpi-quad">
          ${kpis.map(k => `<div class="app-kpi-brick app-asm-pop" style="--d:${k.d}" data-cin-act="boostFactory">
            <small>${H.esc(k.k)}</small>
            <b style="color:${k.c}">${H.esc(k.v)}</b>
            <span>${H.esc(k.s)}</span>
          </div>`).join('')}
        </div>`;
    }

    // =====================================================================
    // PAGE 05 — Prompt Phrase Bubble + 4 Vertical Rising AI Style DNA Bars
    // =====================================================================
    else if (page === 5) {
      const rules = (DATA.prompts?.rules || []).slice(0, 5);
      const selP = Number(st.selectedPhraseIdx || 0) % Math.max(1, rules.length);
      const curR = rules[selP] || { label: '直接开工', count: 0, avgMin: 0, avgTools: 0 };
      const ai = DATA.aiStyle || {};
      const cols = [
        { k: '加粗强调', v: Number(ai.boldPct || 0), c: pal.accent, d: '0.16s' },
        { k: '制表输出', v: Number(ai.tablePct || 0), c: pal.sky, d: '0.22s' },
        { k: '源码贴片', v: Number(ai.codePct || 0), c: pal.purple, d: '0.28s' },
        { k: '致歉概率', v: Number(ai.apologyPct || 0), c: pal.gold, d: '0.34s' },
      ];
      inner = `
        ${hdrPill('ACT 05 // 协同暗号与 AI 回复基因', '指令词条与四维回复风格逐根升起')}
        <div class="app-prompt-box app-asm-pop" style="--d:0.08s" data-cin-act="nextPhrase">
          <div class="app-prompt-top"><span>USER PROMPT DNA</span><b>×${H.esc(curR.count || 0)} 次 · 均值 ${H.esc(curR.avgTools || 0)} 工具</b></div>
          <div class="app-prompt-val">「${H.esc(H.safePhrase(curR, DATA, st))}」</div>
          <div class="app-chip-pack">
            ${rules.map((r, i) => `<button type="button" class="app-chip ${i === selP ? 'on' : ''}" data-cin-act="phrase" data-cin-val="${i}">#${i + 1} ${H.esc(H.trunc(H.safePhrase(r, DATA, st), 10))} ×${r.count}</button>`).join('')}
          </div>
        </div>
        <div class="app-dna-cols">
          ${cols.map(col => `<div class="app-dna-col app-asm-pop" style="--d:${col.d}">
            <div class="app-dna-pct" style="color:${col.c}">${H.esc(col.v)}%</div>
            <div class="app-dna-well"><div class="app-dna-fill" style="--bh:${Math.min(100, Math.max(8, col.v))}%;--d:${col.d};background:${col.c}"></div></div>
            <div class="app-dna-lbl">${H.esc(col.k)}</div>
          </div>`).join('')}
        </div>`;
    }

    // =====================================================================
    // PAGE 06 — Model Fleet Sequential Dock + Language Spectrum Bar Stitches
    // =====================================================================
    else if (page === 6) {
      const models = (DATA.models || []).slice(0, 4);
      const langs = (DATA.languages || []).slice(0, 7);
      const totL = Math.max(1, langs.reduce((acc, x) => acc + Number(x.pct || 0), 0));
      inner = `
        ${hdrPill('ACT 06 // 模型舰队入列与语言光谱', `${models.length} 艘主力模型逐行进驻 · ${s.distinctLangs || langs.length} 种编程语法拼接`)}
        <div class="app-fleet-list">
          ${models.map((m, i) => `
            <div class="app-fleet-row app-asm-pop" style="--d:${(0.14 + i * 0.11).toFixed(2)}s" data-cin-act="boostFactory">
              <div class="app-fleet-top">
                <span><em class="app-rank">#${i + 1}</em> <b>${H.esc(m.displayName || m.model)}</b></span>
                <span class="app-fleet-meta">${H.esc((m.calls || 0).toLocaleString())} 轮 · 命中 ${H.esc(m.cacheHitRate || 0)}% · <b style="color:${pal.accent}">${H.esc(m.sharePct || 0)}%</b></span>
              </div>
              <div class="app-bar-trk"><div class="app-bar-fl" style="--bw:${Math.max(8, Number(m.sharePct || 0))}%;--d:${(0.24 + i * 0.11).toFixed(2)}s;background:linear-gradient(90deg,${pal.accent},${pal.sky})"></div></div>
            </div>
          `).join('')}
        </div>
        <div class="app-lang-card app-asm-pop" style="--d:0.56s">
          <div class="app-prompt-top"><span>CODE LANGUAGE SPECTRUM</span><b>覆盖 ${H.esc(s.distinctLangs || langs.length)} 种语言</b></div>
          <div class="app-lang-strip">
            ${langs.map((lg, i) => `<span class="app-lang-seg" style="width:${((Number(lg.pct || 0) / totL) * 100).toFixed(1)}%;background:${H.esc(lg.color || pal.sky)};--d:${(0.62 + i * 0.07).toFixed(2)}s"></span>`).join('')}
          </div>
          <div class="app-chip-pack">
            ${langs.slice(0, 5).map((lg, i) => `<span class="app-chip app-asm-pop" style="--d:${(0.66 + i * 0.06).toFixed(2)}s"><i style="background:${H.esc(lg.color || pal.sky)}" class="app-ldot"></i>${H.esc(lg.name)} ${H.esc(lg.pct || 0)}%</span>`).join('')}
          </div>
        </div>`;
    }

    // =====================================================================
    // PAGE 07 — Work Domains Ranking + Animated Monthly Mountain Path
    // =====================================================================
    else if (page === 7) {
      const domains = (DATA.workDomains || []).slice(0, 4);
      const selDom = Number(st.selectedDomainIdx || 0) % Math.max(1, domains.length);
      const monthly = (DATA.monthly || []).slice(-12);
      const maxM = Math.max(1, ...monthly.map(m => Number(m.fresh || 0)));
      const pts = monthly.map((m, i) => {
        const mx = 28 + (monthly.length > 1 ? (i / (monthly.length - 1)) * 664 : 332);
        const my = 96 - (Number(m.fresh || 0) / maxM) * 74;
        return [mx, my];
      });
      if (!pts.length) pts.push([28, 70], [360, 28], [692, 66]);
      const lD = pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ');
      const aD = `${lD} L${pts[pts.length - 1][0].toFixed(1)},104 L${pts[0][0].toFixed(1)},104 Z`;
      inner = `
        ${hdrPill('ACT 07 // 主攻疆域与算力走势线', '月度山脊曲线自左向右绘制，各领域逐条装配')}
        <div class="app-trend-box app-asm-pop" style="--d:0.12s">
          <svg viewBox="0 0 720 112" class="app-trend-svg">
            <path d="${aD}" fill="${pal.sky}" opacity="0.16"/>
            <path d="${lD}" fill="none" stroke="${pal.sky}" stroke-width="3.2" stroke-linecap="round" class="app-line-draw"/>
            ${pts.map((p, i) => `<circle cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="4.5" fill="${pal.gold}" class="app-asm-pop" style="--d:${(0.32 + i * 0.08).toFixed(2)}s"/>`).join('')}
          </svg>
        </div>
        <div class="app-fleet-list">
          ${domains.map((d, i) => `
            <div class="app-fleet-row ${i === selDom ? 'on' : ''} app-asm-pop" style="--d:${(0.24 + i * 0.11).toFixed(2)}s;cursor:pointer" data-cin-act="domain" data-cin-val="${i}">
              <div class="app-fleet-top">
                <span><em class="app-rank" style="border-color:${H.esc(d.color)};color:${H.esc(d.color)}">#${i + 1}</em> <b>${H.esc(d.label)}</b> <small>${H.esc((d.techTags || []).slice(0, 2).join(' · '))}</small></span>
                <b style="color:${H.esc(d.color)}">${H.esc(d.pct || 0)}%</b>
              </div>
              <div class="app-bar-trk"><div class="app-bar-fl" style="--bw:${Math.min(100, Math.max(8, Number(d.pct || 0) * 2.8))}%;--d:${(0.34 + i * 0.11).toFixed(2)}s;background:${H.esc(d.color || pal.accent)}"></div></div>
            </div>
          `).join('')}
        </div>`;
    }

    // =====================================================================
    // PAGE 08 — 6-Axis Radar Progressive Bloom + 3 Honor Medals Snap-In
    // =====================================================================
    else if (page === 8) {
      const radar = (DATA.radarStats || []).slice(0, 6);
      const rAvg = radar.length ? Math.round(radar.reduce((acc, r) => acc + Number(r.score || 0), 0) / radar.length) : 0;
      const topBadges = (ach.topBadges || []).slice(0, 3);
      const cols = [pal.gold, pal.sky, pal.purple];
      const cx = 135, cy = 130, rMax = 82, n = Math.max(3, radar.length);
      const rings = [0.35, 0.68, 1.0].map(sc => {
        const pts = Array.from({ length: n }, (_, i) => {
          const ang = (i / n) * Math.PI * 2 - Math.PI * 0.5;
          return `${(cx + Math.cos(ang) * rMax * sc).toFixed(1)},${(cy + Math.sin(ang) * rMax * sc).toFixed(1)}`;
        }).join(' ');
        return `<polygon points="${pts}" fill="none" stroke="${pal.line}" stroke-width="1.2"/>`;
      }).join('');
      const polyPts = radar.map((r, i) => {
        const ang = (i / n) * Math.PI * 2 - Math.PI * 0.5;
        const v = (Math.max(12, Number(r.score || 0)) / 100) * rMax;
        return [cx + Math.cos(ang) * v, cy + Math.sin(ang) * v];
      });
      const polyStr = polyPts.map(p => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ');
      inner = `
        ${hdrPill('ACT 08 // 六维实测雷达与勋章镶嵌', `综合战力 ${rAvg} 分 · 已点亮 ★ ${ach.totalStars || 0}/${ach.maxStars || 0}`)}
        <div class="app-radar-split">
          <svg viewBox="0 0 270 260" class="app-radar-svg">
            ${rings}
            <polygon class="radar-poly app-hex-bloom" points="${polyStr}" fill="${pal.gold}" fill-opacity="0.28" stroke="${pal.gold}" stroke-width="2.5" style="transform-origin:${cx}px ${cy}px"/>
            ${radar.map((r, i) => {
              const ang = (i / n) * Math.PI * 2 - Math.PI * 0.5;
              const lx = cx + Math.cos(ang) * (rMax + 26);
              const ly = cy + Math.sin(ang) * (rMax + 22);
              return `<circle cx="${polyPts[i][0].toFixed(1)}" cy="${polyPts[i][1].toFixed(1)}" r="4.5" fill="${pal.gold}" class="app-asm-pop" style="--d:${(0.30 + i * 0.07).toFixed(2)}s"/>
                      <text x="${lx.toFixed(1)}" y="${(ly + 4).toFixed(1)}" text-anchor="middle" fill="${pal.ink}" font-size="11" font-weight="800" class="app-asm-pop" style="--d:${(0.24 + i * 0.06).toFixed(2)}s">${H.esc(r.label)} ${H.esc(r.score)}</text>`;
            }).join('')}
            <circle cx="${cx}" cy="${cy}" r="24" fill="${pal.card}" stroke="${pal.gold}" stroke-width="2"/>
            <text x="${cx}" y="${cy + 7}" text-anchor="middle" fill="${pal.gold}" font-size="20" font-weight="900">${rAvg}</text>
          </svg>
          <div class="app-medal-col">
            ${topBadges.map((b, i) => `<div class="app-medal-card app-asm-pop" style="--d:${(0.32 + i * 0.13).toFixed(2)}s;--mc:${cols[i % 3]}">
              <div class="app-medal-hex">#${i + 1}</div>
              <div><b>${H.esc(b.title)}</b><small>Lv.${H.esc(b.level)} ${H.esc(b.tier)} · ${H.esc(b.cur)}${H.esc(b.unit || '')}</small></div>
            </div>`).join('')}
          </div>
        </div>`;
    }

    // =====================================================================
    // PAGE 09 — Collector Archive Bricks Convergence + Crimson Seal Slam
    // =====================================================================
    else {
      const bricks = [
        { k: '历程', v: `${s.activeDays || 0} 天`, d: '0.12s' },
        { k: '输出', v: H.fmtNum(s.totalOutput || 0), d: '0.20s' },
        { k: '杠杆', v: `1 : ${l.charRatio || 1}`, d: '0.28s' },
        { k: '战力', v: `${Math.round((ach.totalStars || 0)) } ★`, d: '0.36s' },
      ];
      inner = `
        ${hdrPill('ACT 09 // 全维度档案总装与落印封存', '四隅战绩芯片归位 · 盖下你的人设红章')}
        <div class="app-final-bricks">
          ${bricks.map(b => `<div class="app-brick-mini app-asm-pop" style="--d:${b.d}"><small>${H.esc(b.k)}</small><b>${H.esc(b.v)}</b></div>`).join('')}
        </div>
        <div class="app-seal-stage" data-cin-act="stamp" style="cursor:pointer">
          ${st.unlockedStamp ? `
            <div class="seal-chop ${st.stampJustSlammed ? 'slam' : ''}">
              <span>${H.esc(ps.keyword || '破晓')}</span>
              <small>${H.esc(ps.title || '凌晨架构师')}</small>
            </div>
            <div class="app-final-quote app-asm-pop" style="--d:0.2s">「${H.esc(ps.keyword)} · ${H.esc(ps.title)}」已生成个人数字印记</div>
          ` : `
            <div class="app-seal-prompt">
              <div class="app-seal-box">✦ 点击盖下专属人格方章</div>
              <small>点击卡片或左下角按钮完成最终封存</small>
            </div>
          `}
        </div>`;
    }

    return `
      <div class="app-card b3d-board ${animCls}" id="b3d-board" data-page="${page}">
        <div class="app-glare" id="b3d-glare"></div>
        <div class="app-card-inner">${inner}</div>
      </div>`;
  }


    function animateOdometer() {
      if (!artEl) return;
      artEl.querySelectorAll('[data-odo]').forEach((el) => {
        const finalTxt = el.getAttribute('data-odo') || el.textContent;
        const m = String(finalTxt).match(/^([\d.]+)([BMk]?)$/);
        if (!m) return;
        const endVal = parseFloat(m[1]);
        const suf = m[2] || '';
        const dec = m[1].includes('.') ? 2 : 0;
        const t0 = performance.now();
        const step = (now) => {
          const u = Math.min(1, (now - t0) / 560);
          const e = 1 - Math.pow(1 - u, 3);
          el.textContent = (endVal * e).toFixed(dec) + suf;
          if (u < 1) requestAnimationFrame(step);
          else el.textContent = finalTxt;
        };
        requestAnimationFrame(step);
      });
    }

    function bindInteractions() {
      const stage = document.getElementById('cinema-stage');
      if (!stage || stage.dataset.bound2d) return;
      stage.dataset.bound2d = '1';

      stage.addEventListener('pointerdown', (e) => {
        if (!running) return;
        if (e.target && e.target.closest && e.target.closest('.cin-rail')) return;
        ptrDown = true;
        dragging = true;
        downX = e.clientX; downY = e.clientY;
        lastX = e.clientX; lastY = e.clientY;
      });

      window.addEventListener('pointermove', (e) => {
        if (!running) return;
        const w = Math.max(1, window.innerWidth);
        const h = Math.max(1, window.innerHeight);
        if (dragging) {
          targetTiltRy = Math.max(-18, Math.min(18, targetTiltRy + (e.clientX - lastX) * 0.14));
          targetTiltRx = Math.max(-14, Math.min(14, targetTiltRx - (e.clientY - lastY) * 0.12));
          lastX = e.clientX; lastY = e.clientY;
        } else {
          targetTiltRy = (e.clientX / w - 0.5) * 7;
          targetTiltRx = (e.clientY / h - 0.5) * -5;
        }
        const glare = document.getElementById('b3d-glare');
        if (glare) {
          glare.style.setProperty('--gx', ((e.clientX / w) * 100).toFixed(1) + '%');
          glare.style.setProperty('--gy', ((e.clientY / h) * 100).toFixed(1) + '%');
        }
      });

      window.addEventListener('pointerup', (e) => {
        const wasDown = ptrDown;
        ptrDown = false;
        dragging = false;
        if (!wasDown || !running || !onActionHandler) return;
        const dx = e.clientX - downX;
        if (Math.hypot(dx, e.clientY - downY) >= 42 && Math.abs(dx) > Math.abs(e.clientY - downY)) {
          // App-style horizontal swipe flip!
          onActionHandler({ act: 'stageClick', side: dx > 0 ? -1 : 1 }, e);
          return;
        }
        if (Math.hypot(dx, e.clientY - downY) >= 8) return;
        if (!e.target || !e.target.isConnected) return;
        if (e.target.closest && e.target.closest('.cin-rail')) return;

        const actEl = e.target.closest ? e.target.closest('[data-cin-act]') : null;
        if (actEl) {
          const act = actEl.getAttribute('data-cin-act');
          const val = actEl.getAttribute('data-cin-val');
          onActionHandler({ act, val: val !== null ? Number(val) : undefined }, e);
          return;
        }
        const side = e.clientX < window.innerWidth * 0.35 ? -1 : 1;
        onActionHandler({ act: 'stageClick', side }, e);
      });
    }

    function ensureCanvas() {
      cv = document.getElementById('stage2d');
      artEl = document.getElementById('stage2d-art');
      if (!cv || !artEl) return false;
      ctx = cv.getContext('2d');
      if (!ctx) return false;

      const rect = cv.getBoundingClientRect();
      const W = Math.max(320, Math.round(rect.width || window.innerWidth));
      const Hpx = Math.max(240, Math.round(rect.height || window.innerHeight));
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      if (W !== lastW || Hpx !== lastH || dpr !== lastDpr) {
        lastW = W; lastH = Hpx; lastDpr = dpr;
        cv.width = Math.round(W * dpr);
        cv.height = Math.round(Hpx * dpr);
      }
      ctx.setTransform(lastDpr, 0, 0, lastDpr, 0, 0);
      bindInteractions();
      return true;
    }

    function drawBgAndParticles(t, pal) {
      ctx.clearRect(0, 0, lastW, lastH);
      ctx.save();
      ctx.fillStyle = pal.accent;
      for (let i = 0; i < 18; i++) {
        const x = ((i * 199 + t * 14) % lastW + lastW) % lastW;
        const y = ((i * 127 - t * 12) % lastH + lastH) % lastH;
        ctx.globalAlpha = 0.08 + 0.06 * Math.sin(t * 2 + i);
        ctx.beginPath();
        ctx.arc(x, y, 1.6, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      for (let i = bursts.length - 1; i >= 0; i--) {
        const p = bursts[i];
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.14;
        p.life -= 0.025;
        if (p.life <= 0) { bursts.splice(i, 1); continue; }
        ctx.save();
        ctx.globalAlpha = Math.max(0, p.life);
        ctx.fillStyle = p.col || pal.gold;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }

    function renderFrame(tNow, DATA, st) {
      latestState = st;
      if (!ensureCanvas()) return;

      const actIdx = Math.max(0, Math.min(9, Number(st.page || 0)));
      if (actIdx !== prevPage) {
        pageDir = actIdx < prevPage ? -1 : 1;
        prevPage = actIdx;
      }

      const pal = THEME_2D[st.theme] || THEME_2D.cyber;
      const key = `${actIdx}|${st.theme}|${st.revealed}|${st.annual}|${st.scaleIdx}|${st.selectedHr}|${st.selectedPhraseIdx}|${st.selectedDomainIdx}|${st.factoryBoost || 1}|${st.unlockedPeak}|${st.unlockedStamp}|${st.stampJustSlammed}`;
      if (builtKey !== key) {
        builtKey = key;
        const viewSt = Object.assign({}, st, { pageDir });
        artEl.innerHTML = `<div class="b3d-camera" id="b3d-camera">${buildBento3DHtml(DATA, viewSt, pal, H)}</div>`;
        camEl = document.getElementById('b3d-camera');
        animateOdometer();
      } else if (!camEl) {
        camEl = document.getElementById('b3d-camera');
      }

      tiltRx += (targetTiltRx - tiltRx) * 0.12;
      tiltRy += (targetTiltRy - tiltRy) * 0.12;
      if (camEl) {
        const t = (tNow - startTime) / 1000;
        const rx = tiltRx + Math.sin(t * 0.7) * 0.7;
        const ry = tiltRy + Math.cos(t * 0.6) * 0.9;
        camEl.style.transform = `rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg)`;
      }

      drawBgAndParticles((tNow - startTime) / 1000, pal);
    }

    return {
      start(getStateFn, getDataFn, actionFn) {
        onActionHandler = actionFn;
        if (running) return;
        running = true;
        const loop = (tNow) => {
          if (!running) return;
          try { renderFrame(tNow, getDataFn(), getStateFn()); }
          catch (err) { console.error('Cinema2D frame error:', err); }
          rafId = requestAnimationFrame(loop);
        };
        rafId = requestAnimationFrame(loop);
      },
      stop() {
        running = false;
        if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
      },
      notifySceneEnter(_pageIdx, _resetSlam) {
        builtKey = '';
      },
      triggerImpact(strength) {
        const n = Math.min(36, Math.max(12, Math.round(Number(strength || 12) * 1.4)));
        const cx = (lastW || window.innerWidth) * 0.5;
        const cy = (lastH || window.innerHeight) * 0.5;
        const cols = ['#3de066', '#38bdf8', '#fbbf24', '#c084fc'];
        for (let i = 0; i < n; i++) {
          const ang = (Math.PI * 2 * i) / n + Math.random() * 0.25;
          const spd = 2.4 + Math.random() * 5.2;
          bursts.push({
            x: cx, y: cy,
            vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd - 1.4,
            r: 2.2 + Math.random() * 3, life: 1, col: cols[i % cols.length],
          });
        }
      },
    };
  })();

// High-DPI Particle, Page-Edge Wake & Shockwave FX Engine (#fx-canvas)
  const FX = (() => {
    const sparks = [];
    const rings = [];
    let cv = null;
    let ctx = null;
    let rafId = 0;
    function ensure() {
      if (!cv) {
        cv = document.getElementById('fx-canvas');
        if (!cv) return false;
        ctx = cv.getContext('2d');
        const fit = () => {
          const dpr = Math.min(window.devicePixelRatio || 1, 2);
          cv.width = Math.round(window.innerWidth * dpr);
          cv.height = Math.round(window.innerHeight * dpr);
          cv.style.width = window.innerWidth + 'px';
          cv.style.height = window.innerHeight + 'px';
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        };
        fit();
        window.addEventListener('resize', fit);
      }
      return Boolean(ctx);
    }
    function tick() {
      if (!ensure()) { rafId = 0; return; }
      ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
      for (let i = rings.length - 1; i >= 0; i--) {
        const r = rings[i];
        r.rad += (r.maxR - r.rad) * 0.14 + 2.2;
        r.alpha *= 0.89;
        if (r.alpha < 0.025) { rings.splice(i, 1); continue; }
        ctx.save();
        ctx.strokeStyle = r.col;
        ctx.globalAlpha = r.alpha;
        ctx.lineWidth = Math.max(1, 3.6 * r.alpha);
        ctx.beginPath();
        ctx.arc(r.x, r.y, r.rad, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
      for (let i = sparks.length - 1; i >= 0; i--) {
        const p = sparks[i];
        p.x += p.vx;
        p.y += p.vy;
        p.vy += p.grav;
        p.vx *= 0.965;
        p.life -= p.decay;
        p.rot += p.vrot;
        if (p.life <= 0) { sparks.splice(i, 1); continue; }
        ctx.save();
        ctx.globalCompositeOperation = p.shard ? 'source-over' : 'lighter';
        ctx.globalAlpha = Math.max(0, Math.min(1, p.life));
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillStyle = p.col;
        if (p.shard) {
          ctx.fillRect(-p.sz * 0.65, -p.sz * 0.35, p.sz * 1.3, p.sz * 0.7);
        } else {
          ctx.beginPath();
          ctx.arc(0, 0, p.sz, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }
      if (sparks.length || rings.length) rafId = requestAnimationFrame(tick);
      else rafId = 0;
    }
    function kick() { if (!rafId) rafId = requestAnimationFrame(tick); }
    return {
      spawnShockwave(x, y, col = '#3de066', maxR = 200) {
        if (!ensure()) return;
        rings.push({ x, y, rad: 12, maxR, col, alpha: 0.92 });
        kick();
      },
      spawnBurst(x, y, col = '#fbbf24', count = 48) {
        if (!ensure()) return;
        const pal = [col, '#3de066', '#38bdf8', '#fbbf24', '#f8fafc'];
        for (let i = 0; i < count; i++) {
          const ang = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.35;
          const spd = 2.6 + Math.random() * 7.8;
          sparks.push({
            x, y, vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd - 1.8,
            grav: 0.14 + Math.random() * 0.08, sz: 2.0 + Math.random() * 3.4,
            rot: Math.random() * 6.28, vrot: (Math.random() - 0.5) * 0.22,
            life: 0.85 + Math.random() * 0.25, decay: 0.017 + Math.random() * 0.014,
            col: pal[i % pal.length], shard: i % 3 === 0,
          });
        }
        kick();
      },
      spawnWake(x, y, col = '#3de066') {
        if (!ensure() || sparks.length > 160) return;
        for (let i = 0; i < 2; i++) {
          sparks.push({
            x: x + (Math.random() - 0.5) * 14,
            y: y + (Math.random() - 0.5) * 26,
            vx: (Math.random() - 0.5) * 1.8,
            vy: -0.6 - Math.random() * 1.8,
            grav: 0.02, sz: 1.5 + Math.random() * 2.2,
            rot: Math.random() * 6.28, vrot: 0.08,
            life: 0.65 + Math.random() * 0.3, decay: 0.028,
            col: i === 0 ? col : '#e2e8f0', shard: false,
          });
        }
        kick();
      },
    };
  })();

  function centerOfEl(el) {
    if (!el) return { x: window.innerWidth * 0.5, y: window.innerHeight * 0.5 };
    const r = el.getBoundingClientRect();
    return { x: r.left + r.width * 0.5, y: r.top + r.height * 0.5 };
  }

  function triggerBookRecoil() {
    const el = state.scene === 'codex'
      ? document.getElementById('book-shell')
      : document.getElementById('spatial-world');
    if (!el) return;
    if (state.scene === 'codex') el.style.transform = '';
    el.classList.remove('recoil');
    void el.offsetWidth;
    el.classList.add('recoil');
    clearTimeout(el._recT);
    el._recT = setTimeout(() => el.classList.remove('recoil'), 400);
  }

  function buildRadarSvg(radar) {
    const n = Math.max(3, radar.length);
    const cx = 110, cy = 84, R = 56;
    const pt = (i, rScale) => {
      const a = -Math.PI / 2 + (Math.PI * 2 * i) / n;
      return [cx + Math.cos(a) * R * rScale, cy + Math.sin(a) * R * rScale];
    };
    const rings = [0.38, 0.70, 1.0].map((sc) => {
      const pts = Array.from({ length: n }, (_, i) => pt(i, sc).map(v => v.toFixed(1)).join(',')).join(' ');
      return `<polygon points="${pts}" fill="none" stroke="rgba(148,163,184,0.26)" stroke-width="1"/>`;
    }).join('');
    const axes = Array.from({ length: n }, (_, i) => {
      const [x2, y2] = pt(i, 1.0);
      return `<line x1="${cx}" y1="${cy}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="rgba(148,163,184,0.28)" stroke-width="1"/>`;
    }).join('');
    const polyPts = radar.map((r, i) => pt(i, Math.max(0.14, Math.min(1, Number(r.score || 0) / 100))).map(v => v.toFixed(1)).join(',')).join(' ');
    const dots = radar.map((r, i) => {
      const [dx, dy] = pt(i, Math.max(0.14, Math.min(1, Number(r.score || 0) / 100)));
      const [lx, ly] = pt(i, 1.25);
      return `<circle cx="${dx.toFixed(1)}" cy="${dy.toFixed(1)}" r="3.4" fill="var(--gold)" stroke="var(--node-ring)" stroke-width="1.3"/>
        <text x="${lx.toFixed(1)}" y="${(ly + 3).toFixed(1)}" text-anchor="middle" fill="var(--sub)" font-size="9" font-weight="700">${esc(String(r.label || '').slice(0, 4))} ${r.score}</text>`;
    }).join('');
    return `<svg viewBox="0 0 220 168" style="width:100%;height:148px;overflow:visible">
      <defs>
        <linearGradient id="radGrad" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="var(--gold)" stop-opacity="0.45"/>
          <stop offset="100%" stop-color="var(--sky)" stop-opacity="0.26"/>
        </linearGradient>
      </defs>
      ${rings}${axes}
      <polygon class="radar-poly" points="${polyPts}" fill="url(#radGrad)" stroke="var(--gold)" stroke-width="2" stroke-linejoin="round"/>
      ${dots}
    </svg>`;
  }

  function buildMonthlySplineSvg(monthly, maxMonF) {
    if (!monthly || !monthly.length) return '';
    const W = 420, H = 74, padX = 24, padTop = 14, padBot = 20;
    const innerW = W - padX * 2;
    const innerH = H - padTop - padBot;
    const coords = monthly.map((m, i) => {
      const x = monthly.length === 1 ? W * 0.5 : padX + (innerW * i) / (monthly.length - 1);
      const ratio = Math.max(0.08, Number(m.fresh || 0) / Math.max(1, maxMonF));
      const y = padTop + innerH * (1 - ratio);
      return { x, y, m };
    });
    const linePath = coords.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');
    const areaPath = coords.length > 1
      ? `${linePath} L${coords[coords.length - 1].x.toFixed(1)} ${(H - padBot).toFixed(1)} L${coords[0].x.toFixed(1)} ${(H - padBot).toFixed(1)} Z`
      : '';
    return `<svg viewBox="0 0 ${W} ${H}" style="width:100%;height:74px;margin-top:4px;overflow:visible">
      <defs>
        <linearGradient id="monArea" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="var(--sky)" stop-opacity="0.38"/>
          <stop offset="100%" stop-color="var(--accent)" stop-opacity="0.02"/>
        </linearGradient>
        <linearGradient id="monStroke" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stop-color="var(--accent)"/>
          <stop offset="100%" stop-color="var(--sky)"/>
        </linearGradient>
      </defs>
      ${areaPath ? `<path d="${areaPath}" fill="url(#monArea)"/>` : ''}
      ${coords.length > 1 ? `<path class="svg-draw-path" pathLength="1" d="${linePath}" fill="none" stroke="url(#monStroke)" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>` : ''}
      ${coords.map(p => `<g>
        <circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="4" fill="var(--accent)" stroke="var(--node-ring)" stroke-width="1.5">
          <title>${esc(p.m.month)} · ${fmtNum(p.m.fresh)} · ${(p.m.calls || 0).toLocaleString()}轮</title>
        </circle>
        <text x="${p.x.toFixed(1)}" y="${H - 3}" text-anchor="middle" fill="var(--muted)" font-size="10" font-weight="700">${esc(String(p.m.month || '').slice(5))}月</text>
      </g>`).join('')}
    </svg>`;
  }

  let audioCtx = null;
  function playFlipSfx(kind = 'flip') {
    if (!state.sound) return;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      if (!audioCtx) audioCtx = new AC();
      if (audioCtx.state === 'suspended') audioCtx.resume();
      const now = audioCtx.currentTime;
      if (kind === 'flip') {
        const dur = 0.085;
        const buf = audioCtx.createBuffer(1, audioCtx.sampleRate * dur, audioCtx.sampleRate);
        const ch = buf.getChannelData(0);
        for (let i = 0; i < ch.length; i++) {
          ch[i] = (Math.random() * 2 - 1) * Math.sin((i / ch.length) * Math.PI) * 0.16;
        }
        const src = audioCtx.createBufferSource();
        src.buffer = buf;
        const bp = audioCtx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(1600, now);
        src.connect(bp);
        bp.connect(audioCtx.destination);
        src.start(now);
      } else {
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(kind === 'seal' ? 523.25 : 659.25, now);
        osc.frequency.exponentialRampToValueAtTime(kind === 'seal' ? 783.99 : 880, now + 0.14);
        gain.gain.setValueAtTime(0.08, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
        osc.connect(gain);
        gain.connect(audioCtx.destination);
        osc.start(now);
        osc.stop(now + 0.25);
      }
    } catch {}
  }

  function esc(s) {
    return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }
  function fmtNum(n) {
    const v = Number(n || 0);
    if (v >= 1e9) return (v / 1e9).toFixed(2) + 'B';
    if (v >= 1e6) return (v / 1e6).toFixed(2) + 'M';
    if (v >= 1e3) return (v / 1e3).toFixed(1) + 'k';
    return String(Math.round(v));
  }
  function battleTitle(c) {
    if (!c) return '保密战役';
    if (!DATA.sharePublic && state.revealed && c.secretTitle) return c.secretTitle;
    return c.maskedTitle || '保密战役';
  }
  function phraseLabel(r) {
    if (!r) return '';
    if (!DATA.sharePublic && state.revealed) return r.label;
    return r.maskedLabel || r.label;
  }
  function showToast(msg) {
    const el = document.getElementById('toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(el._t);
    el._t = setTimeout(() => el.classList.remove('show'), 2600);
  }

  function buildChapters() {
    const s = DATA.summary || {};
    const t = DATA.tools || {};
    const c = DATA.chronotype || {};
    const l = DATA.leverage || {};
    const a = DATA.autonomy || {};
    const f = DATA.finops || {};
    const pk = DATA.peakDay || {};
    const yr = (DATA.lastDate || '').slice(0, 4) || '2026';
    const repLabel = state.annual ? `${yr} AI 协同年度报告` : 'AI 编程互动回忆书';
    const periodName = DATA.windowDays === 7 ? '近 7 天' : DATA.windowDays === 30 ? '近 30 天' : state.annual ? '这一年' : '这段征程';
    const fb = DATA.firstBattle || {};
    const peakMult = s.avgDailyFresh && pk.fresh ? (pk.fresh / s.avgDailyFresh).toFixed(1) : '1.0';
    const topDom = (DATA.workDomains || [])[0] || {};
    const scales = [
      { k: '文本密度比喻', v: `${s.threeBodyBooks || 0} 部《三体》`, sub: `累计生成 ${Math.round((l.outChars || 0) / 10000).toLocaleString()} 万字 · ${(s.a4Pages || 0).toLocaleString()} 页 A4 文稿` },
      { k: '等效人工工时', v: `${s.devYears || 0} 年作业`, sub: `按单兵工程师标准工效折算 · 约 ${(s.estCodeLines || 0).toLocaleString()} 行等价输出` },
      { k: '文档叠高尺度', v: `${s.paperHeightMeters || 0} 米高塔`, sub: `全部打印出来，纸张厚度相当于 ${s.paperHeightMeters || 0} 米书塔` },
      { k: 'API 缓存节流', v: `$${Number(f.savedUsd || 0).toLocaleString()}`, sub: `前缀缓存命中率 ${s.cacheHitRate || 0}% · 省下 ${f.savedPct || 0}% 同级算力开销` },
    ];
    const curScale = scales[state.scaleIdx % scales.length];
    const hourly = c.hourlyCalls || new Array(24).fill(0);
    const maxHr = Math.max(1, ...hourly);
    const selHrCnt = hourly[state.selectedHr] || 0;
    const selHrFresh = (c.hourlyFresh || [])[state.selectedHr] || 0;
    const rules = (DATA.prompts?.rules || []);
    const selRule = rules[state.selectedPhraseIdx % Math.max(1, rules.length)];
    const domains = DATA.workDomains || [];
    const selDom = domains[state.selectedDomainIdx % Math.max(1, domains.length)];
    const monthly = DATA.monthly || [];
    const maxMonF = Math.max(1, ...monthly.map(x => Number(x.fresh || 0)));
    const radar = DATA.radarStats || [];
    const radarAvg = radar.length ? Math.round(radar.reduce((acc, x) => acc + Number(x.score || 0), 0) / radar.length) : 0;
    const ach = DATA.achievements || {};
    const ps = DATA.persona || {};

    return [
      {
        name: '封面启封',
        accent: '#3de066',
        left: `<div class="cover-hero">
          <div class="ch-kicker stagger d1"><span class="hud-dot"></span> ${state.annual ? `${yr} ANNUAL EDITION` : 'ANTIGRAVITY CHRONICLE'}</div>
          <div class="hero-num stagger d2" style="font-size:44px">${esc(repLabel)}</div>
          <p class="ch-prose stagger d3">收录自 <strong>${esc(DATA.firstDate)}</strong> 至 <strong>${esc(DATA.lastDate)}</strong> 的每一次深思、敲击与灵感共振。</p>
          <div class="chip-cloud stagger d4" style="justify-content:center">
            <span class="pill-tag">🔥 历战 ${s.activeDays} 天</span>
            <span class="pill-tag">⚔️ ${s.mainConvs} 场主战役</span>
            <span class="pill-tag">🧬 ${s.domainCount} 大实作领域</span>
          </div>
        </div><div class="page-foot"><span>${DATA.sharePublic ? '物理脱敏分享版 · 零隐私残留' : '默认脱敏 · 右上角小眼睛可还原'}</span><span>COVER</span></div>`,
        right: `<div class="cover-hero">
          <div class="cover-orb-wrap stagger d1">
            <svg class="cover-orb-svg" viewBox="0 0 146 146">
              <g class="orb-cw">
                <circle cx="73" cy="73" r="64" fill="none" stroke="var(--accent)" stroke-opacity="0.38" stroke-width="1.4" stroke-dasharray="10 6 3 6"/>
                <circle cx="73" cy="9" r="3.4" fill="var(--accent)"/>
                <circle cx="73" cy="137" r="2.4" fill="var(--sky)"/>
              </g>
              <g class="orb-ccw">
                <circle cx="73" cy="73" r="50" fill="none" stroke="var(--sky)" stroke-opacity="0.45" stroke-width="1.6" stroke-dasharray="28 14 8 14"/>
                <circle cx="123" cy="73" r="2.8" fill="var(--gold)"/>
              </g>
            </svg>
            <div class="cover-core-glyph">✦</div>
          </div>
          <h2 class="ch-title stagger d2" style="font-size:21px;margin:2px 0">选择你的专属 3D 空间与氛围风格</h2>
          <div class="cover-picker stagger d3">
            <div class="picker-row">
              ${SCENES.map(sc => `<button type="button" class="pick-pill ${sc.id === state.scene ? 'active' : ''}" data-set-scene="${sc.id}">${sc.ico} ${sc.label}</button>`).join('')}
            </div>
            <div class="picker-row">
              ${THEMES.map(th => `<button type="button" class="pick-pill ${th.id === state.theme ? 'active' : ''}" data-set-theme="${th.id}">${th.ico} ${th.label}</button>`).join('')}
            </div>
          </div>
          <button type="button" class="cover-seal-btn stagger d4" id="act-open-book">✦ 启封第 1 幕：初遇档案</button>
        </div><div class="page-foot"><span>支持滚轮、拖拽、快捷键 ←/→ 任意切换</span><span>00 / 10</span></div>`,
      },
      {
        name: '初次相遇',
        accent: '#3de066',
        left: `<div>
          <div class="ch-kicker stagger d1">CHAPTER 01 · 还记得开始那天吗</div>
          <h2 class="ch-title stagger d2">${esc(fb.date || DATA.firstDate)}，故事按下第一行回车</h2>
          <p class="ch-prose stagger d3">那一天，你开启了有记录以来的第一场协同战役：<strong>「${esc(battleTitle(fb))}」</strong>，迈入 <strong>${esc(fb.domainLabel)}</strong> 赛道。</p>
          <div class="stagger d4" style="margin-top:12px">
            <svg viewBox="0 0 360 44" style="width:100%;height:42px;overflow:visible">
              <path class="svg-draw-path" pathLength="1" d="M 16 28 Q 180 2 344 24" fill="none" stroke="var(--accent)" stroke-width="2" stroke-linecap="round"/>
              <circle cx="16" cy="28" r="4.5" fill="var(--accent)"/><circle cx="344" cy="24" r="4.5" fill="var(--sky)"/>
              <text x="16" y="42" fill="var(--muted)" font-size="10" font-weight="700">${esc(fb.date || DATA.firstDate)}</text>
              <text x="180" y="13" text-anchor="middle" fill="var(--accent)" font-size="10" font-weight="800">${s.activeDays} 个并肩日夜</text>
              <text x="344" y="42" text-anchor="end" fill="var(--muted)" font-size="10" font-weight="700">${esc(DATA.lastDate)}</text>
            </svg>
          </div>
          <div class="ch-quote-box stagger d5">从那一天算起，你们累计触达 <strong>${(s.uniqueFilesCount || 0).toLocaleString()}</strong> 个独立源码与文档文件。</div>
        </div><div class="page-foot"><span>记忆原点：${esc(fb.date || DATA.firstDate)}</span><span>01 / 10</span></div>`,
        right: `<div style="display:flex;flex-direction:column;gap:12px;justify-content:center;height:100%">
          <div class="m-card stagger d1" style="border-color:rgba(61,224,102,0.35)">
            <div class="m-k">第一场战局档案</div>
            <div class="m-v" style="font-size:18px;color:var(--accent)">${esc(battleTitle(fb))}</div>
            <div class="m-s">${esc(fb.domainLabel)} · ${(fb.calls || 0).toLocaleString()} 轮对话 · 净耗 ${fmtNum(fb.fresh || 0)}</div>
          </div>
          <div class="metric-grid stagger d2">
            <div class="m-card"><div class="m-k">主对话 / 子代理</div><div class="m-v">${s.mainConvs} + ${s.subConvs}</div><div class="m-s">并发智能体节点</div></div>
            <div class="m-card"><div class="m-k">最长连续打卡</div><div class="m-v" style="color:var(--orange)">${s.longestStreak} 天</div><div class="m-s">当前连击 ${s.currentStreak} 天</div></div>
          </div>
          <div class="m-card stagger d3"><div class="m-k">足迹覆盖边界</div><div class="m-v" style="font-size:19px">${s.domainCount} 大领域 × ${s.distinctLangs} 种语言</div><div class="m-s">新建文件 ${(s.newFileWrites || 0).toLocaleString()} 个 · 总源码落盘 ${(t.writes || 0).toLocaleString()} 次</div></div>
        </div><div class="page-foot"><span>往左或往右翻动书页</span><span>01 / 10</span></div>`,
      },
      {
        name: '算力尺度',
        accent: '#38bdf8',
        left: `<div>
          <div class="ch-kicker stagger d1" style="color:var(--sky)">CHAPTER 02 · 把数字翻译成生活</div>
          <h2 class="ch-title stagger d2">${periodName}，你们共吐出了 <span data-count="${s.totalOutput}">${fmtNum(s.totalOutput)}</span> Token</h2>
          <p class="ch-prose stagger d3">累计总算力吞吐高达 <strong>${fmtNum(s.totalProcessed)}</strong>，其中包含 <strong>${fmtNum(s.totalFresh)}</strong> 全新净消耗，横跨 <strong>${(s.totalCalls || 0).toLocaleString()}</strong> 轮对话问答。</p>
          <div class="ch-quote-box stagger d4" style="border-left-color:var(--sky)">点击右侧不同的实体换算卡片，看看这串算力在现实世界有多惊人：</div>
        </div><div class="page-foot"><span>含总吞吐 · 净耗 · 总轮数</span><span>02 / 10</span></div>`,
        right: `<div style="display:flex;flex-direction:column;gap:11px;justify-content:center;height:100%">
          <div class="hero-num stagger d1" data-count="${s.totalProcessed}">${fmtNum(s.totalProcessed)}</div>
          <div class="m-s stagger d1" style="margin-top:-6px;font-weight:700;color:var(--sky)">总吞吐 Token · ${(s.totalCalls || 0).toLocaleString()} 轮协同</div>
          <div class="m-card stagger d2" style="border-color:var(--sky);background:rgba(56,189,248,0.08)">
            <div class="m-k">${esc(curScale.k)}</div>
            <div class="m-v" style="color:var(--sky)">${esc(curScale.v)}</div>
            <div class="m-s">${esc(curScale.sub)}</div>
          </div>
          <div class="chip-cloud stagger d3">
            ${scales.map((sc, idx) => `<button type="button" class="pill-tag ${idx === state.scaleIdx ? 'active' : ''}" data-scale-idx="${idx}">${esc(sc.k)}</button>`).join('')}
          </div>
        </div><div class="page-foot"><span>点击上方标签切换换算维度</span><span>02 / 10</span></div>`,
      },
      {
        name: '巅峰与熬夜',
        accent: '#c084fc',
        left: `<div>
          <div class="ch-kicker stagger d1" style="color:var(--purple)">CHAPTER 03 · 最疯的那一天与凌晨</div>
          <h2 class="ch-title stagger d2">${esc(c.title)}：你在深夜写下的星光</h2>
          <p class="ch-prose stagger d3">在凌晨 <strong>00:00–05:59</strong>，你完成了全周期 <strong>${c.nightPct}%</strong> 的思考（${(c.nightCalls || 0).toLocaleString()} 轮 · ${fmtNum(c.nightFresh || 0)}）。峰值战斗时刻停留在 <strong>${String(c.peakHr).padStart(2, '0')}:00</strong>。</p>
          <div class="hr-bars stagger d4" style="margin-top:14px">
            ${hourly.map((cnt, hr) => `<div class="hr-bar ${hr < 6 ? 'night' : ''} ${hr === state.selectedHr ? 'sel' : ''}" data-book-hr="${hr}" style="height:${Math.max(8, Math.round((cnt / maxHr) * 100))}%;--bd:${(hr * 0.016).toFixed(3)}s" title="${hr}:00 · ${cnt}轮"></div>`).join('')}
          </div>
          <div class="m-s stagger d5" style="margin-top:7px">已选中 <strong>${String(state.selectedHr).padStart(2, '0')}:00</strong>：互动 ${selHrCnt.toLocaleString()} 轮 · 净耗 ${fmtNum(selHrFresh)}</div>
        </div><div class="page-foot"><span>点击柱状图查看每个整点战绩</span><span>03 / 10</span></div>`,
        right: `<div style="display:flex;flex-direction:column;justify-content:center;gap:12px;height:100%">
          ${state.unlockedPeak ? `<div class="secret-veil revealed stagger d1">
            <div class="ch-kicker" style="color:var(--gold)">✦ 巅峰日秘密已揭晓</div>
            <div class="hero-num" style="font-size:38px;margin:8px 0 4px">${esc(pk.date || '—')}</div>
            <div class="m-s" style="font-size:13px">单日轰出 <strong>${fmtNum(pk.fresh)}</strong> 净耗 / <strong>${fmtNum(pk.output)}</strong> 输出 · <strong>${(pk.calls || 0).toLocaleString()} 轮</strong>（是日常的 <strong>${peakMult} 倍</strong>！）</div>
            <div style="margin-top:12px;display:flex;flex-direction:column;gap:7px">
              ${(pk.topConvs || []).map((tc, i) => `<div class="bar-row"><div class="bar-row-top"><strong>#${i + 1} ${esc(battleTitle(tc))}</strong><span class="bar-row-meta">${fmtNum(tc.fresh)} · ${(tc.calls || 0).toLocaleString()}轮</span></div></div>`).join('')}
            </div>
          </div>` : `<div class="secret-veil stagger d1" id="act-unlock-peak">
            <div style="font-size:34px">🌙</div>
            <div class="m-v" style="font-size:19px">哪一天你和 AI 战到了极点？</div>
            <div class="m-s">单日输出暴涨至日常 ${peakMult} 倍的一天，等你亲自揭封</div>
            <button type="button" class="reveal-btn">✦ 点击揭晓巅峰狂飙日</button>
          </div>`}
        </div><div class="page-foot"><span>点击揭晓记忆彩蛋</span><span>03 / 10</span></div>`,
      },
      {
        name: '杠杆与心流',
        accent: '#2dd4bf',
        left: `<div>
          <div class="ch-kicker stagger d1" style="color:#2dd4bf">CHAPTER 04 · 甩手掌柜的杠杆奇迹</div>
          <h2 class="ch-title stagger d2">你敲下 1 个字，它为你扩写出 ${l.charRatio} 倍世界</h2>
          <p class="ch-prose stagger d3">你一共只发出了 <strong>${(l.userPrompts || 0).toLocaleString()}</strong> 条指令，却撬动了 <strong>${(s.totalCalls || 0).toLocaleString()}</strong> 轮模型协同与 <strong>${(t.total || 0).toLocaleString()}</strong> 次全栈工具自动执行。</p>
          <div class="ch-quote-box stagger d4" style="border-left-color:#2dd4bf">最震撼的一条指令，触发了整整 <strong>${a.maxMin || 0} 分钟</strong>（约 <strong>${((a.maxMin || 0) / 60).toFixed(1)} 小时</strong>）纯活跃不间断推进——真正做到了放手让 Agent 跑完整场战斗。</div>
        </div><div class="page-foot"><span>纯活跃时长已自动剔除睡眠与挂机</span><span>04 / 10</span></div>`,
        right: `<div style="display:flex;flex-direction:column;gap:12px;justify-content:center;height:100%">
          <div class="m-card stagger d1" style="border-color:rgba(45,212,191,0.45);background:rgba(45,212,191,0.08)">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:8px">
              <div>
                <div class="m-k">人机输出放大倍率</div>
                <div class="hero-num" style="font-size:44px;margin:2px 0">1 : ${l.charRatio}</div>
              </div>
              <svg viewBox="0 0 140 52" style="width:138px;height:50px;flex-shrink:0;overflow:visible">
                <path class="svg-draw-path live" pathLength="1" d="M 10 26 C 48 4, 88 48, 128 24" fill="none" stroke="var(--accent)" stroke-opacity="0.58" stroke-width="2" stroke-linecap="round"/>
                <circle cx="10" cy="26" r="4" fill="var(--fg)"/>
                <circle cx="128" cy="24" r="6" fill="var(--accent)" opacity="0.85"/>
                <circle r="3.6" fill="var(--gold)">
                  <animateMotion dur="1.7s" repeatCount="indefinite" path="M 10 26 C 48 4, 88 48, 128 24"/>
                </circle>
              </svg>
            </div>
            <div class="m-s">平均每句提问自动召唤 <strong>${l.toolsPerPrompt}</strong> 次工具</div>
          </div>
          <div class="metric-grid stagger d2">
            <div class="m-card"><div class="m-k">最长单令续航</div><div class="m-v" style="color:var(--purple)">${a.maxMin || 0}m</div><div class="m-s">约 ${((a.maxMin || 0) / 60).toFixed(1)} 小时不间断</div></div>
            <div class="m-card"><div class="m-k">≥5m 深度推进</div><div class="m-v">${(a.longRunsCount || 0).toLocaleString()} 次</div><div class="m-s">累计心流 ${l.totalFlowHours || 0}h</div></div>
            <div class="m-card"><div class="m-k">峰值并发工具</div><div class="m-v" style="color:var(--sky)">${a.maxParallelTools || 1} 工具/步</div><div class="m-s">集群最大 ${DATA.swarm?.maxChildren || 0} 子代理</div></div>
            <div class="m-card"><div class="m-k">编辑一次命中率</div><div class="m-v" style="color:var(--accent)">${l.editHitRate}%</div><div class="m-s">峰值窗 ${fmtNum(DATA.contextHealth?.maxCtx || 0)}</div></div>
          </div>
        </div><div class="page-foot"><span>效率与自主续航档案</span><span>04 / 10</span></div>`,
      },
      {
        name: '默契暗语',
        accent: '#f59e0b',
        left: `<div>
          <div class="ch-kicker stagger d1" style="color:var(--gold)">CHAPTER 05 · 我们之间的口头禅暗号</div>
          <h2 class="ch-title stagger d2">你的高能指令词 vs AI 搭档的反差 DNA</h2>
          <p class="ch-prose stagger d3">点选你的习惯用语，看看它平均替你自动跑了多久：</p>
          <div class="chip-cloud stagger d4" style="margin-top:12px">
            ${rules.map((r, i) => `<button type="button" class="pill-tag ${i === state.selectedPhraseIdx ? 'active' : ''}" data-phrase-idx="${i}">#${i + 1} ${esc(phraseLabel(r))} ×${r.count}</button>`).join('') || '<span class="m-s">暂无口头禅频次</span>'}
          </div>
          ${selRule ? `<div class="ch-quote-box stagger d5" style="border-left-color:var(--gold)">发送 <strong>「${esc(phraseLabel(selRule))}」</strong> 共计 <strong>${selRule.count}</strong> 次，平均每次帮你驱动 <strong>${selRule.avgMin} 分钟</strong> & <strong>${selRule.avgTools} 个工具</strong>！</div>` : ''}
        </div><div class="page-foot"><span>支持右上角小眼睛控制自定义词显隐</span><span>05 / 10</span></div>`,
        right: `<div style="display:flex;flex-direction:column;gap:11px;justify-content:center;height:100%">
          <div class="m-k stagger d1">AI 搭档性格画像 · 统计自 ${(DATA.aiStyle?.totalReplies || 0).toLocaleString()} 条回复（均 ${DATA.aiStyle?.avgChars || 0} 字）</div>
          ${[
            ['极度爱加粗划重点', DATA.aiStyle?.boldPct || 0, '#3de066', '每句话都要帮你拎出核心重点'],
            ['动不动就画结构表', DATA.aiStyle?.tablePct || 0, '#38bdf8', '能列表对比绝不用纯散文敷衍'],
            ['真·硬核直接贴代码', DATA.aiStyle?.codePct || 0, '#c084fc', '回复里直接嵌可运行代码块比例'],
            ['几乎不轻言道歉率', DATA.aiStyle?.apologyPct || 0, '#fb923c', `仅 ${DATA.aiStyle?.apologyPct || 0}% 回复出现“抱歉”，硬核刚到底`],
          ].map(([lbl, pct, col, desc], i) => `<div class="bar-row stagger d${i + 1}">
            <div class="bar-row-top"><strong>${esc(lbl)}</strong><span class="bar-row-meta">${esc(desc)}<b style="color:${col}">${pct}%</b></span></div>
            <div class="bar-trk"><div class="bar-fl" data-w="${Math.min(100, Math.max(4, pct * 1.4))}" style="background:${col}"></div></div>
          </div>`).join('')}
        </div><div class="page-foot"><span>人机沟通性格解码</span><span>05 / 10</span></div>`,
      },
      {
        name: '武器与舰队',
        accent: '#38bdf8',
        left: `<div>
          <div class="ch-kicker stagger d1" style="color:var(--sky)">CHAPTER 06 · 你的主力模型与语言巴别塔</div>
          <h2 class="ch-title stagger d2">${esc((DATA.models || [])[0]?.displayName || 'AI')} 扛起了半壁江山</h2>
          <p class="ch-prose stagger d3">跨 <strong>${(DATA.models || []).length}</strong> 款主力模型协同作战，前端代码语言横跨 <strong>${s.distinctLangs} 种技术栈</strong>。</p>
          <div class="chip-cloud stagger d4" style="margin-top:12px">
            ${(DATA.languages || []).map(ln => `<span class="pill-tag"><i style="display:inline-block;width:7px;height:7px;border-radius:50%;background:${esc(ln.color)}"></i>${esc(ln.name)} <b>${ln.pct}%</b></span>`).join('')}
          </div>
          <div class="ch-quote-box stagger d5" style="border-left-color:var(--sky)">最核心的 3 个高频代表战局（当前处于 <strong>${DATA.sharePublic || !state.revealed ? '隐私保护态' : '显影态'}</strong>）：<br>${(DATA.topBattles || []).slice(0, 3).map((b, i) => `• #${i + 1} ${esc(battleTitle(b))}（${fmtNum(b.fresh)} · ${b.calls.toLocaleString()}轮）`).join('<br>')}</div>
        </div><div class="page-foot"><span>含模型 Token + 轮数 + 占比 + 缓存率</span><span>06 / 10</span></div>`,
        right: `<div style="display:flex;flex-direction:column;gap:9px;justify-content:center;height:100%">
          ${(DATA.models || []).slice(0, 5).map((m, i) => `<div class="bar-row stagger d${Math.min(5, i + 1)}">
            <div class="bar-row-top"><strong>#${i + 1} ${esc(m.displayName)}</strong><span class="bar-row-meta">${fmtNum(m.fresh)} · ${(m.calls || 0).toLocaleString()}轮 · 缓${m.cacheHitRate}% <b>${m.sharePct}%</b></span></div>
            <div class="bar-trk"><div class="bar-fl" data-w="${Math.max(8, m.sharePct)}" style="background:linear-gradient(90deg,#3de066,#38bdf8)"></div></div>
          </div>`).join('')}
        </div><div class="page-foot"><span>模型算力分配表</span><span>06 / 10</span></div>`,
      },
      {
        name: '领土与弧线',
        accent: '#fb923c',
        left: `<div>
          <div class="ch-kicker stagger d1" style="color:var(--orange)">CHAPTER 07 · 每场对话都是独立大陆</div>
          <h2 class="ch-title stagger d2">主攻第一赛道：${esc(topDom.label || '全栈创作')}</h2>
          <p class="ch-prose stagger d3">不以临时文件夹论英雄，我们按每场对话实际写的源码与调用工具聚类：你在 <strong>${esc(topDom.label || '主领域')}</strong> 投入最多（<strong>${fmtNum(topDom.fresh)} · ${(topDom.calls || 0).toLocaleString()} 轮 · ${topDom.convs || 0} 场</strong>）。</p>
          ${selDom ? `<div class="ch-quote-box stagger d4" style="border-left-color:${esc(selDom.color)}"><strong>${esc(selDom.label)}</strong> · 涉及 <strong>${selDom.convs} 场对话</strong>，总净耗 <strong>${fmtNum(selDom.fresh)}</strong> / <strong>${(selDom.calls || 0).toLocaleString()} 轮</strong><br>常用技术栈：${esc((selDom.techTags || []).join(' · ') || '综合工程')}</div>` : ''}
        </div><div class="page-foot"><span>点击右侧赛道展开技术指纹</span><span>07 / 10</span></div>`,
        right: `<div style="display:flex;flex-direction:column;gap:8px;justify-content:center;height:100%">
          ${domains.slice(0, 5).map((d, i) => `<div class="bar-row ${i === state.selectedDomainIdx ? 'active' : ''} stagger d${Math.min(5, i + 1)}" style="cursor:pointer" data-dom-idx="${i}">
            <div class="bar-row-top"><strong>#${i + 1} ${esc(d.label)}</strong><span class="bar-row-meta">${fmtNum(d.fresh)} · ${(d.calls || 0).toLocaleString()}轮 · ${d.convs}场 <b style="color:${esc(d.color)}">${d.pct}%</b></span></div>
            <div class="bar-trk"><div class="bar-fl" data-w="${Math.min(100, Math.max(8, d.pct * 2.5))}" style="background:${esc(d.color)}"></div></div>
          </div>`).join('')}
          ${monthly.length ? `<div class="m-card stagger d5" style="margin-top:2px"><div class="m-k">月度算力跃迁轨迹</div>${buildMonthlySplineSvg(monthly, maxMonF)}</div>` : ''}
        </div><div class="page-foot"><span>领域领土与月度增长曲线</span><span>07 / 10</span></div>`,
      },
      {
        name: '六维与勋章',
        accent: '#fbbf24',
        left: `<div>
          <div class="ch-kicker stagger d1" style="color:var(--gold)">CHAPTER 08 · 六维能力与全勋章图鉴</div>
          <h2 class="ch-title stagger d2" style="margin-bottom:6px">综合战力 ${radarAvg} 分 · 解锁 ${ach.unlockedCount || 0}/${ach.totalCount || 63} 勋章</h2>
          <p class="ch-prose stagger d3" style="font-size:13px">累计点亮星级 <strong>★ ${ach.totalStars || 0} / ${ach.maxStars || 630}</strong>。六维实力实测图谱：</p>
          <div class="stagger d3" style="margin:6px 0">${buildRadarSvg(radar)}</div>
          <div class="metric-grid stagger d4" style="grid-template-columns:repeat(3,1fr);gap:7px">
            ${radar.map(r => `<div class="m-card" style="padding:7px 9px" title="${esc(r.formula)}"><div class="m-k" style="font-size:10px">${esc(r.label)} · <b style="color:var(--gold)">${r.score}</b></div><div class="m-s" style="font-size:10.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(r.detail)}</div></div>`).join('')}
          </div>
        </div><div class="page-foot"><span>全维度实测得分</span><span>08 / 10</span></div>`,
        right: `<div style="display:flex;flex-direction:column;gap:10px;justify-content:center;height:100%">
          <div class="m-k stagger d1">荣耀殿堂代表勋章 TOP 3</div>
          ${(ach.topBadges || []).map((b, i) => `<div class="m-card foil-tilt stagger d${i + 1}" style="border-color:rgba(251,191,36,0.34)">
            <div class="bar-row-top"><strong>#${i + 1} ${esc(b.title)}</strong><span class="bar-row-meta" style="color:var(--gold)">Lv.${b.level} ${esc(b.tier)} · ${b.cur}${esc(b.unit)}</span></div>
            <div class="m-s">${esc(b.desc)}</div>
          </div>`).join('')}
          <div class="m-card stagger d4" style="background:rgba(251,191,36,0.08);border-color:rgba(251,191,36,0.35)"><div class="m-k">全周期勋章达成度</div><div class="m-v" style="color:var(--gold)">${ach.totalCount ? Math.round((ach.unlockedCount / ach.totalCount) * 100) : 0}% 收藏达成</div><div class="m-s">集群旗舰最多派发 ${DATA.swarm?.maxChildren || 0} 子代理 · ${esc(DATA.sharePublic || !state.revealed ? DATA.swarm?.topTitleMasked : (DATA.swarm?.secretTopTitle || DATA.swarm?.topTitleMasked))}</div></div>
        </div><div class="page-foot"><span>翻至最后一页抽取你的专属印章</span><span>08 / 10</span></div>`,
      },
      {
        name: '人设印章定格',
        accent: ps.accent || '#fbbf24',
        left: `<div style="display:flex;flex-direction:column;justify-content:center;height:100%">
          <div class="ch-kicker stagger d1" style="color:var(--gold)">FINALE · 专属协同名片落款</div>
          <h2 class="ch-title stagger d2">这段旅程，只是你创造力的序章</h2>
          <p class="ch-prose stagger d3"><strong>${s.activeDays}</strong> 天实干 · <strong>${fmtNum(s.totalOutput)}</strong> 输出 · <strong>${fmtNum(s.totalProcessed)}</strong> 算力吞吐 · <strong>${(s.totalCalls || 0).toLocaleString()}</strong> 轮对话共振。</p>
          <div class="ch-quote-box stagger d4" style="border-left-color:var(--gold)">“${esc(ps.quote)}”</div>
          <div class="chip-cloud stagger d5" style="margin-top:14px">
            <button type="button" class="pill-tag active" id="act-copy-summary">📋 复制金句战绩文案</button>
            <button type="button" class="pill-tag" id="act-restart-book">↺ 从封面重翻</button>
          </div>
        </div><div class="page-foot"><span>100% 本地实测 · 零云端上传</span><span>09 / 10</span></div>`,
        right: `<div class="stamp-box stagger d1">
          ${state.unlockedStamp ? `
            <div class="ch-kicker" style="color:var(--gold)">✦ 你的专属 AI 编程关键词</div>
            <div class="seal-chop ${state.stampJustSlammed ? 'slam' : ''}">${esc(ps.keyword)}</div>
            <div class="m-v" style="font-size:24px;color:var(--gold)">${esc(ps.title)}</div>
            <div class="m-s" style="margin-top:6px;font-size:13px">${esc(ps.rarity)}</div>
            <div class="m-s" style="margin-top:12px">综合战力 ${radarAvg} 分 · 缓存省 $${Number(f.savedUsd || 0).toLocaleString()} · 历战 ${s.activeDays} 天</div>
          ` : `
            <div style="font-size:38px">🏮</div>
            <div class="m-v" style="font-size:21px;margin-top:8px">点击抽取你的专属人设印章</div>
            <div class="m-s" style="margin-top:6px">结合全维度实测算力、作息与协同习惯即时生成</div>
            <button type="button" class="reveal-btn" id="act-draw-stamp" style="margin-top:16px">✦ 盖下我的专属印章</button>
          `}
        </div><div class="page-foot"><span>${DATA.sharePublic ? '此文件已物理擦除全部隐私' : '可从插件导出一键安全外传版'}</span><span>FINAL</span></div>`,
      },
    ];
  }

  let chapters = buildChapters();

  function buildCinemaRailHtml(idx) {
    const s = DATA.summary || {};
    const t = DATA.tools || {};
    const c = DATA.chronotype || {};
    const l = DATA.leverage || {};
    const a = DATA.autonomy || {};
    const f = DATA.finops || {};
    const pk = DATA.peakDay || {};
    const yr = (DATA.lastDate || '').slice(0, 4) || '2026';
    const repLabel = state.annual ? `${yr} AI 协同年度报告` : 'AI 编程互动回忆书';
    const fb = DATA.firstBattle || {};
    const peakMult = s.avgDailyFresh && pk.fresh ? (pk.fresh / s.avgDailyFresh).toFixed(1) : '1.0';
    const topDom = (DATA.workDomains || [])[0] || {};
    const scales = [
      { k: '书山对比', v: `${s.threeBodyBooks || 0} 部《三体》`, sub: `${Math.round((l.outChars || 0) / 10000).toLocaleString()} 万字 · 堆叠 ${s.paperHeightMeters || 0}m` },
      { k: '工程师工时', v: `${s.devYears || 0} 年连续`, sub: `等价 ${(s.estCodeLines || 0).toLocaleString()} 行核心源码输出` },
      { k: 'A4 纸塔', v: `${s.paperHeightMeters || 0} 米书塔`, sub: `打印成 ${(s.a4Pages || 0).toLocaleString()} 页 A4 与人类同框对照` },
      { k: '缓存金库', v: `$${Number(f.savedUsd || 0).toLocaleString()}`, sub: `前缀缓存命中 ${s.cacheHitRate || 0}% · 省下 ${f.savedPct || 0}% 开销` },
    ];
    const curScale = scales[state.scaleIdx % scales.length];
    const hourly = c.hourlyCalls || new Array(24).fill(0);
    const maxHr = Math.max(1, ...hourly);
    const selHrCnt = hourly[state.selectedHr] || 0;
    const selHrFresh = (c.hourlyFresh || [])[state.selectedHr] || 0;
    const rules = (DATA.prompts?.rules || []);
    const selRule = rules[state.selectedPhraseIdx % Math.max(1, rules.length)];
    const domains = DATA.workDomains || [];
    const selDom = domains[state.selectedDomainIdx % Math.max(1, domains.length)];
    const monthly = DATA.monthly || [];
    const maxMonF = Math.max(1, ...monthly.map(x => Number(x.fresh || 0)));
    const radar = DATA.radarStats || [];
    const radarAvg = radar.length ? Math.round(radar.reduce((acc, x) => acc + Number(x.score || 0), 0) / radar.length) : 0;
    const ach = DATA.achievements || {};
    const ps = DATA.persona || {};
    const stepNames = ['启封序幕', '热力点亮', '算力叠装', '作息刻录', '闭环杠杆', '暗号解析', '舰队光谱', '疆域走势', '六维勋章', '归档封存'];
    const pct = Math.round((idx / 9) * 100);
    const hd = `
      <div style="display:flex;justify-content:space-between;align-items:center;gap:12px">
        <span class="ch-kicker" style="margin:0">${String(idx).padStart(2, '0')} / 10 · ${stepNames[idx] || ''}</span>
        <span style="font-size:11px;font-weight:800;color:var(--accent)">${pct}%</span>
      </div>
      <div class="cin-prog-trk"><div class="cin-prog-fl" style="width:${pct}%"></div></div>`;

    if (idx === 0) {
      return `${hd}
        <div class="art3d">${esc(repLabel)}</div>
        <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
          <button type="button" class="cover-seal-btn" id="act-open-book" style="padding:8px 16px;font-size:13px">▶ 从 0 组装</button>
          <button type="button" class="pill-tag" id="act-start-tour">🎬 自动连播</button>
        </div>`;
    }
    if (idx === 2) {
      return `${hd}
        <div class="m-s" style="font-weight:800;color:var(--sky)">${esc(curScale.v)} · ${(s.totalCalls || 0).toLocaleString()}轮</div>
        <div class="chip-cloud">
          ${scales.map((sc, k) => `<button type="button" class="pill-tag ${k === state.scaleIdx ? 'active' : ''}" data-scale-idx="${k}">${esc(sc.k)}</button>`).join('')}
        </div>`;
    }
    if (idx === 3) {
      return `${hd}
        <div class="m-s" style="font-weight:700">${String(state.selectedHr).padStart(2, '0')}:00 · ${selHrCnt.toLocaleString()}轮</div>
        ${state.unlockedPeak ? `<div class="chip-cloud"><span class="pill-tag active" style="border-color:var(--gold);color:var(--gold)">⚡ 巅峰日秘密已揭晓 · ${esc(pk.date || '')} (${peakMult}×)</span></div>` : `<button type="button" class="reveal-btn" id="act-unlock-peak" style="padding:6px 12px;font-size:12px">⚡ 揭晓巅峰 (${peakMult}×)</button>`}`;
    }
    if (idx === 9) {
      return `${hd}
        ${state.unlockedStamp ? `
          <div style="font-size:13px;font-weight:800;color:var(--gold)">✦ ${esc(ps.keyword)} · ${esc(ps.title)} (${radarAvg}分)</div>
          <div class="chip-cloud">
            <button type="button" class="pill-tag" id="act-copy-summary">📋 复制金句</button>
            <button type="button" class="pill-tag" id="act-restart-book">↺ 从 0 重播</button>
          </div>
        ` : `
          <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
            <button type="button" class="reveal-btn" id="act-draw-stamp" style="padding:7px 14px;font-size:12px">✦ 盖章加冕</button>
            <button type="button" class="pill-tag" id="act-restart-book">↺ 从 0 重播</button>
          </div>
        `}`;
    }
    const brief = {
      1: `${esc(fb.date || DATA.firstDate)} 启程 · ${s.longestStreak || 0}天最长连击`,
      4: `1 : ${l.charRatio}× 杠杆 · ${(t.total || 0).toLocaleString()} 次工具调用`,
      5: `${(DATA.prompts?.totalPrompts || 0).toLocaleString()} 条协同指令与 AI 文风`,
      6: `${esc((DATA.models || [])[0]?.displayName || '主力 AI')} 领衔 ${s.distinctLangs || 0} 种语言`,
      7: `${esc(topDom.label || '全域')} 领跑 · 共 ${s.domainCount || 0} 大实作领域`,
      8: `六维综合 ${radarAvg} 分 · ★ ${ach.totalStars || 0} 星满贯`,
    }[idx] || '';
    return `${hd}<div class="m-s" style="font-weight:700;color:var(--sub)">${brief}</div>`;
  }

  let tourTimer = 0;
  function stopAutoTour() {
    if (tourTimer) { clearInterval(tourTimer); tourTimer = 0; }
    if (state.autoTour) { state.autoTour = false; renderHud(); }
  }
  function toggleAutoTour() {
    if (state.autoTour) { stopAutoTour(); return; }
    if (state.scene !== 'cinema') setScene('cinema');
    if (state.page >= chapters.length - 1) flipTo(0, true);
    state.autoTour = true;
    renderHud();
    showToast('🎬 已开启 3D 模块化自动组装连播！');
    tourTimer = setInterval(() => {
      if (state.page >= chapters.length - 1) {
        stopAutoTour();
        showToast('✨ 3D 战报从 0 组装完成！点击盖章封存');
        return;
      }
      flipTo(state.page + 1, true);
    }, 2400);
  }

  function renderHud() {
    const spine = document.getElementById('chapter-spine');
    if (spine) {
      spine.innerHTML = chapters.map((ch, idx) =>
        `<button type="button" class="ch-dot ${idx === state.page ? 'active' : ''}" data-go="${idx}" title="${esc(ch.name)}"></button>`
      ).join('');
      spine.querySelectorAll('[data-go]').forEach(b => b.addEventListener('click', () => flipTo(Number(b.getAttribute('data-go')))));
    }
    const scBar = document.getElementById('scene-switcher');
    if (scBar) {
      scBar.innerHTML = SCENES.map(sc =>
        `<button type="button" class="seg-btn ${sc.id === state.scene ? 'active' : ''}" data-set-scene="${sc.id}" title="切换空间形态：${sc.label}">${sc.ico}<span class="seg-label"> ${sc.label}</span></button>`
      ).join('');
      scBar.querySelectorAll('[data-set-scene]').forEach(b => b.addEventListener('click', () => setScene(b.getAttribute('data-set-scene'))));
    }
    const thBar = document.getElementById('theme-switcher');
    if (thBar) {
      thBar.innerHTML = THEMES.map(th =>
        `<button type="button" class="seg-btn ${th.id === state.theme ? 'active' : ''}" data-set-theme="${th.id}" title="切换风格皮肤：${th.label}">${th.ico}<span class="seg-label"> ${th.label}</span></button>`
      ).join('');
      thBar.querySelectorAll('[data-set-theme]').forEach(b => b.addEventListener('click', () => setTheme(b.getAttribute('data-set-theme'))));
    }
    const tourBtn = document.getElementById('btn-tour');
    if (tourBtn) {
      tourBtn.style.display = state.scene === 'cinema' ? 'inline-flex' : 'none';
      tourBtn.classList.toggle('active', state.autoTour);
      tourBtn.textContent = state.autoTour ? '⏸ 暂停' : '▶ 自动';
    }
    const meta = document.getElementById('nav-meta');
    if (meta) {
      meta.textContent = state.scene === 'cinema'
        ? `${String(state.page + 1).padStart(2, '0')} / ${chapters.length}`
        : `${state.page + 1} / ${chapters.length} · ${chapters[state.page].name}`;
    }
    const prev = document.getElementById('btn-prev');
    const next = document.getElementById('btn-next');
    if (prev) prev.disabled = state.page <= 0 || state.turning;
    if (next) next.disabled = state.page >= chapters.length - 1 || state.turning;
    const glow = document.getElementById('ambient-glow');
    if (glow) {
      const col = chapters[state.page].accent || 'var(--accent)';
      const second = state.theme === 'aurora' ? '#ec4899' : state.theme === 'atelier' ? '#f59e0b' : '#38bdf8';
      glow.style.background = `radial-gradient(circle, ${col}, ${second} 45%, transparent 72%)`;
    }
    const annBtn = document.getElementById('btn-annual');
    if (annBtn) annBtn.classList.toggle('active', state.annual);
    const sfxBtn = document.getElementById('btn-sound');
    if (sfxBtn) {
      sfxBtn.classList.toggle('active', state.sound);
      sfxBtn.textContent = state.scene === 'cinema' ? (state.sound ? '🔊' : '🔇') : (state.sound ? '🔊 音效开' : '🔇 静音');
    }
    const eyeBtn = document.getElementById('btn-eye');
    if (eyeBtn) {
      eyeBtn.classList.toggle('active', state.revealed);
      eyeBtn.innerHTML = state.scene === 'cinema'
        ? (state.revealed ? '👁 原名' : '🙈 隐私')
        : (state.revealed ? '👁 已显影原名' : '🙈 脱敏隐私态');
    }
    document.querySelectorAll('.cover-picker [data-set-scene]').forEach(el => el.classList.toggle('active', el.getAttribute('data-set-scene') === state.scene));
    document.querySelectorAll('.cover-picker [data-set-theme]').forEach(el => el.classList.toggle('active', el.getAttribute('data-set-theme') === state.theme));
  }

  function animateNumbersAndBars(root, animate = true) {
    if (!root) return;
    root.querySelectorAll('.bar-fl[data-w]').forEach((el) => {
      const target = el.getAttribute('data-w') || '0';
      if (!animate) {
        el.style.transition = 'none';
        el.style.width = target + '%';
        return;
      }
      el.style.width = '0%';
      requestAnimationFrame(() => requestAnimationFrame(() => { el.style.width = target + '%'; }));
    });
    if (!animate) return;
    root.querySelectorAll('[data-count]').forEach((el) => {
      const endVal = Number(el.getAttribute('data-count') || 0);
      if (!endVal || el.dataset.done) return;
      el.dataset.done = '1';
      const t0 = performance.now();
      const dur = 680;
      function tick(now) {
        const u = Math.min(1, (now - t0) / dur);
        const ease = 1 - Math.pow(1 - u, 3);
        el.textContent = fmtNum(endVal * ease);
        if (u < 1) requestAnimationFrame(tick);
        else el.textContent = fmtNum(endVal);
      }
      requestAnimationFrame(tick);
    });
  }

  function bindPageInteractions(scopeRoot) {
    const root = scopeRoot || document;
    root.querySelector('#act-open-book')?.addEventListener('click', (e) => {
      const p = centerOfEl(e.currentTarget);
      FX.spawnShockwave(p.x, p.y, '#3de066', 210);
      FX.spawnBurst(p.x, p.y, '#3de066', 44);
      flipTo(1);
    });
    root.querySelector('#act-start-tour')?.addEventListener('click', () => {
      toggleAutoTour();
      if (state.page === 0) flipTo(1, true);
    });
    root.querySelector('#act-unlock-peak')?.addEventListener('click', (e) => {
      const p = centerOfEl(e.currentTarget);
      state.unlockedPeak = true;
      playFlipSfx('seal');
      if (state.scene === 'cinema') { Cinema2D.notifySceneEnter(3); Cinema2D.triggerImpact(10); }
      refreshStaticSpread(false, false);
      FX.spawnShockwave(p.x, p.y, '#c084fc', 195);
      FX.spawnBurst(p.x, p.y, '#fbbf24', 44);
    });
    root.querySelector('#act-draw-stamp')?.addEventListener('click', () => {
      state.unlockedStamp = true;
      state.stampJustSlammed = true;
      playFlipSfx('seal');
      if (state.scene === 'cinema') Cinema2D.triggerImpact(20);
      refreshStaticSpread(false, false);
      triggerBookRecoil();
      const stampEl = document.querySelector('.seal-chop') || document.querySelector('.stamp-box') || document.getElementById('cin-rail');
      const p = centerOfEl(stampEl);
      FX.spawnShockwave(p.x, p.y, '#fbbf24', 240);
      FX.spawnBurst(p.x, p.y, '#fbbf24', 60);
      showToast('已盖章生成你的专属 AI 协同人格签名！');
      setTimeout(() => { state.stampJustSlammed = false; }, 620);
    });
    root.querySelector('#act-restart-book')?.addEventListener('click', () => flipTo(0));
    root.querySelector('#act-copy-summary')?.addEventListener('click', async () => {
      const s = DATA.summary || {};
      const pk = DATA.peakDay || {};
      const ps = DATA.persona || {};
      const f = DATA.finops || {};
      const text = `【${state.annual ? '2026 AI 协同年度报告' : 'Antigravity AI 编程战绩档案'}】历战 ${s.activeDays} 天 · 总吞吐 ${fmtNum(s.totalProcessed)} · 输出 ${fmtNum(s.totalOutput)} · ${(s.totalCalls || 0).toLocaleString()} 轮协同（等效 ${s.threeBodyBooks} 部《三体》 / 独抵 ${s.devYears} 年工时 · 缓存省 $${f.savedUsd}）· 巅峰日 ${pk.date} (${fmtNum(pk.fresh)}) · 我的关键词：「${ps.keyword} · ${ps.title}」`;
      try { await navigator.clipboard.writeText(text); showToast('已复制脱敏战绩金句！'); } catch { showToast(text); }
    });
    root.querySelectorAll('[data-scale-idx]').forEach(el => el.addEventListener('click', () => {
      state.scaleIdx = Number(el.getAttribute('data-scale-idx') || 0);
      if (state.scene === 'cinema') Cinema2D.notifySceneEnter(2);
      refreshStaticSpread(false, false);
    }));
    root.querySelectorAll('[data-book-hr]').forEach(el => el.addEventListener('click', () => {
      state.selectedHr = Number(el.getAttribute('data-book-hr') || 0);
      refreshStaticSpread(false, false);
    }));
    root.querySelectorAll('[data-phrase-idx]').forEach(el => el.addEventListener('click', () => {
      state.selectedPhraseIdx = Number(el.getAttribute('data-phrase-idx') || 0);
      refreshStaticSpread(false, false);
    }));
    root.querySelectorAll('[data-dom-idx]').forEach(el => el.addEventListener('click', () => {
      state.selectedDomainIdx = Number(el.getAttribute('data-dom-idx') || 0);
      refreshStaticSpread(false, false);
    }));
    root.querySelectorAll('[data-set-scene]').forEach(el => el.addEventListener('click', () => {
      setScene(el.getAttribute('data-set-scene'));
    }));
    root.querySelectorAll('[data-set-theme]').forEach(el => el.addEventListener('click', () => {
      setTheme(el.getAttribute('data-set-theme'));
    }));
    root.querySelector('#turn-curl')?.addEventListener('click', () => flipTo(state.page + 1));
  }

  function layoutSpatialCards(triggerEntrance = true) {
    const world = document.getElementById('spatial-world');
    if (!world) return;
    const halo = document.getElementById('orbit-halo');
    const narrow = window.innerWidth <= 860;
    const sc = state.scene;
    const orbitR = narrow ? 620 : Math.max(1380, Math.round(window.innerWidth * 1.24));

    if (sc === 'orbit') {
      world.style.transform = `translateZ(${-orbitR}px) rotateY(${-state.page * 36}deg)`;
      if (halo) {
        halo.style.display = narrow ? 'none' : 'block';
        halo.style.transform = `translate(-50%, -50%) translateY(255px) rotateX(78deg) rotateZ(${state.page * 36}deg)`;
      }
    } else {
      world.style.transform = '';
      if (halo) halo.style.display = 'none';
    }

    world.querySelectorAll('.sp-card').forEach((card) => {
      const idx = Number(card.getAttribute('data-idx') || 0);
      const rel = idx - state.page;
      const abs = Math.abs(rel);
      const spread = card.querySelector('.sp-spread');
      card.classList.toggle('is-active', rel === 0);
      const isNeighbor = (sc === 'warp' && rel === 1) || (sc === 'orbit' && abs === 1);
      card.classList.toggle('is-neighbor', isNeighbor);
      if (spread) spread.classList.toggle('book-spread', rel === 0);

      if (rel !== 0) card.classList.remove('entered');

      if (sc === 'warp') {
        if (rel === 0) {
          card.style.transform = 'translate3d(0px, 0px, 0px) rotateX(0deg) rotateY(0deg) scale(1)';
          card.style.opacity = '1'; card.style.zIndex = '20'; card.style.filter = 'none';
          card.style.pointerEvents = 'auto'; card.style.cursor = 'default';
        } else if (rel < 0) {
          card.style.transform = `translate3d(${rel * 95}px, -24px, ${Math.min(720, abs * 520)}px) rotateX(8deg) scale(1.16)`;
          card.style.opacity = '0'; card.style.zIndex = '25'; card.style.filter = 'none';
          card.style.pointerEvents = 'none';
        } else if (rel === 1) {
          card.style.transform = narrow
            ? 'translate3d(0px, -18px, -220px) scale(0.92)'
            : 'translate3d(195px, -24px, -370px) rotateY(-12deg) scale(0.88)';
          card.style.opacity = narrow ? '0.28' : '0.46';
          card.style.zIndex = '12'; card.style.filter = 'brightness(0.88)';
          card.style.pointerEvents = 'auto'; card.style.cursor = 'pointer';
        } else if (rel === 2) {
          card.style.transform = narrow
            ? 'translate3d(0px, -30px, -440px) scale(0.84)'
            : 'translate3d(-195px, -38px, -780px) rotateY(12deg) scale(0.78)';
          card.style.opacity = '0.22'; card.style.zIndex = '6'; card.style.filter = 'brightness(0.78)';
          card.style.pointerEvents = 'none';
        } else {
          card.style.transform = 'translate3d(0px, -48px, -1300px) scale(0.72)';
          card.style.opacity = '0'; card.style.zIndex = '1'; card.style.pointerEvents = 'none';
        }
      } else if (sc === 'orbit') {
        card.style.transform = `rotateY(${idx * 36}deg) translateZ(${orbitR}px)`;
        if (abs === 0) {
          card.style.opacity = '1'; card.style.zIndex = '20'; card.style.filter = 'none';
          card.style.pointerEvents = 'auto'; card.style.cursor = 'default';
        } else if (abs === 1) {
          card.style.opacity = narrow ? '0.15' : '0.42'; card.style.zIndex = '10'; card.style.filter = 'brightness(0.76)';
          card.style.pointerEvents = 'auto'; card.style.cursor = 'pointer';
        } else if (abs === 2) {
          card.style.opacity = narrow ? '0' : '0.12'; card.style.zIndex = '4'; card.style.pointerEvents = 'none';
        } else {
          card.style.opacity = '0'; card.style.zIndex = '1'; card.style.pointerEvents = 'none';
        }
      } else {
        // stack 3D deck
        if (rel < 0) {
          card.style.transform = 'translate3d(-118%, -14%, 220px) rotateZ(-16deg) rotateY(22deg) scale(0.92)';
          card.style.opacity = '0'; card.style.zIndex = '35'; card.style.filter = 'none'; card.style.pointerEvents = 'none';
        } else if (rel === 0) {
          card.style.transform = 'translate3d(0px, 0px, 0px) rotateZ(0deg) rotateY(0deg) scale(1)';
          card.style.opacity = '1'; card.style.zIndex = '30'; card.style.filter = 'none';
          card.style.pointerEvents = 'auto'; card.style.cursor = 'grab';
        } else if (rel <= 3) {
          const sx = narrow ? rel * 12 : rel * 40;
          const sy = rel * 16;
          card.style.transform = `translate3d(${sx}px, ${sy}px, ${-rel * 72}px) rotateZ(${(rel * 2.5).toFixed(1)}deg) scale(${(1 - rel * 0.022).toFixed(3)})`;
          card.style.opacity = (0.84 - rel * 0.20).toFixed(2);
          card.style.zIndex = String(30 - rel);
          card.style.filter = 'brightness(0.88)';
          card.style.pointerEvents = 'none';
        } else {
          card.style.transform = 'translate3d(110px, 48px, -360px) scale(0.86)';
          card.style.opacity = '0'; card.style.zIndex = '1'; card.style.pointerEvents = 'none';
        }
      }
    });

    const activeCard = document.getElementById(`sp-${state.page}`);
    if (activeCard) {
      if (triggerEntrance) {
        activeCard.classList.remove('entered');
        void activeCard.offsetWidth;
        activeCard.classList.add('entered');
      } else {
        activeCard.classList.remove('entered');
      }
      animateNumbersAndBars(activeCard, triggerEntrance);
      bindPageInteractions(activeCard);
    }
  }

  function ensureSpatialWorld(populateAll = true) {
    const view = document.getElementById('spatial-viewport');
    if (!view) return;
    let world = document.getElementById('spatial-world');
    if (!world) {
      view.innerHTML = `<div class="spatial-world" id="spatial-world"><div class="orbit-halo" id="orbit-halo" style="display:none"></div>${chapters.map((_, i) => `
        <article class="sp-card" id="sp-${i}" data-idx="${i}">
          <div class="sp-spread">
            <section class="page-half left"></section>
            <section class="page-half right"></section>
            <div class="sp-divider"></div>
          </div>
        </article>`).join('')}</div>`;
      world = document.getElementById('spatial-world');
      world.addEventListener('click', (e) => {
        const card = e.target.closest('.sp-card.is-neighbor');
        if (!card || e.target.closest('button, a')) return;
        flipTo(Number(card.getAttribute('data-idx')));
      });
      populateAll = true;
    }
    const indices = populateAll ? chapters.map((_, i) => i) : [state.page];
    indices.forEach((i) => {
      const card = document.getElementById(`sp-${i}`);
      if (!card) return;
      card.classList.remove('entered');
      const lSlot = card.querySelector('.page-half.left');
      const rSlot = card.querySelector('.page-half.right');
      if (lSlot) lSlot.innerHTML = chapters[i].left;
      if (rSlot) rSlot.innerHTML = chapters[i].right;
      if (i !== state.page) {
        animateNumbersAndBars(card, false);
        bindPageInteractions(card);
      }
    });
  }

  function handleCinemaAction(hit, ev) {
    if (!hit) return;
    const x = ev?.clientX ?? window.innerWidth * 0.5;
    const y = ev?.clientY ?? window.innerHeight * 0.5;
    if (hit.act === 'open') {
      playFlipSfx('flip');
      FX.spawnShockwave(x, y, '#3de066', 220);
      FX.spawnBurst(x, y, '#3de066', 44);
      flipTo(1);
    } else if (hit.act === 'nextScale') {
      state.scaleIdx = (hit.val !== undefined && !Number.isNaN(hit.val)) ? (Number(hit.val) % 4) : ((state.scaleIdx + 1) % 4);
      playFlipSfx('flip');
      FX.spawnShockwave(x, y, '#38bdf8', 180);
      Cinema2D.notifySceneEnter(2);
      refreshStaticSpread(false, false);
    } else if (hit.act === 'hr') {
      state.selectedHr = Number(hit.val || 0);
      playFlipSfx('flip');
      refreshStaticSpread(false, false);
    } else if (hit.act === 'unlockPeak') {
      state.unlockedPeak = true;
      playFlipSfx('seal');
      Cinema2D.triggerImpact(12);
      FX.spawnShockwave(x, y, '#c084fc', 210);
      FX.spawnBurst(x, y, '#fbbf24', 44);
      refreshStaticSpread(false, false);
    } else if (hit.act === 'phrase') {
      state.selectedPhraseIdx = Number(hit.val || 0);
      playFlipSfx('flip');
      refreshStaticSpread(false, false);
    } else if (hit.act === 'nextPhrase') {
      const ruleLen = Math.max(1, (DATA.prompts?.rules || []).length);
      state.selectedPhraseIdx = (Number(state.selectedPhraseIdx || 0) + 1) % ruleLen;
      playFlipSfx('flip');
      Cinema2D.triggerImpact(8);
      FX.spawnShockwave(x, y, '#22d3ee', 175);
      refreshStaticSpread(false, false);
    } else if (hit.act === 'boostFactory') {
      state.factoryBoost = ((Number(state.factoryBoost || 1)) % 3) + 1;
      playFlipSfx('flip');
      Cinema2D.triggerImpact(14);
      FX.spawnShockwave(x, y, '#fbbf24', 195);
      FX.spawnBurst(x, y, '#38bdf8', 32);
      refreshStaticSpread(false, false);
    } else if (hit.act === 'domain') {
      state.selectedDomainIdx = Number(hit.val || 0);
      playFlipSfx('flip');
      FX.spawnShockwave(x, y, '#f59e0b', 165);
      refreshStaticSpread(false, false);
    } else if (hit.act === 'stamp') {
      state.unlockedStamp = true;
      state.stampJustSlammed = true;
      playFlipSfx('seal');
      Cinema2D.triggerImpact(20);
      FX.spawnShockwave(x, y, '#fbbf24', 250);
      FX.spawnBurst(x, y, '#fbbf24', 60);
      refreshStaticSpread(false, false);
      setTimeout(() => { state.stampJustSlammed = false; }, 620);
    } else if (hit.act === 'stageClick') {
      if (state.page === 9 && !state.unlockedStamp) {
        handleCinemaAction({ act: 'stamp' }, ev);
        return;
      }
      if (hit.side < 0 && state.page > 0) flipTo(state.page - 1);
      else if (state.page < chapters.length - 1) flipTo(state.page + 1);
      else Cinema2D.triggerImpact(12);
    }
  }

  function refreshStaticSpread(triggerStagger = false, updateAllSpatial = true) {
    chapters = buildChapters();
    document.body.dataset.scene = state.scene;
    const cinStage = document.getElementById('cinema-stage');
    const cinRail = document.getElementById('cin-rail');
    const view = document.getElementById('spatial-viewport');
    const shell = document.getElementById('book-shell');
    const spread = document.getElementById('book-spread');
    const leftSlot = document.getElementById('page-left');
    const rightSlot = document.getElementById('page-right');

    if (state.scene === 'cinema') {
      if (view) { view.style.display = 'none'; view.innerHTML = ''; }
      if (shell) shell.style.display = 'none';
      if (spread) spread.classList.remove('book-spread');
      if (leftSlot) leftSlot.innerHTML = '';
      if (rightSlot) rightSlot.innerHTML = '';
      clearTurnOverlays();

      if (cinStage) cinStage.style.display = 'block';
      if (cinRail) {
        cinRail.classList.remove('entered');
        cinRail.classList.add('book-spread');
        cinRail.innerHTML = buildCinemaRailHtml(state.page);
        if (triggerStagger) {
          void cinRail.offsetWidth;
          cinRail.classList.add('entered');
        }
        bindPageInteractions(cinRail);
        animateNumbersAndBars(cinRail, triggerStagger);
      }
      Cinema2D.start(() => state, () => DATA, handleCinemaAction);
      renderHud();
    } else if (state.scene === 'codex') {
      Cinema2D.stop();
      if (cinStage) cinStage.style.display = 'none';
      if (cinRail) { cinRail.innerHTML = ''; cinRail.classList.remove('book-spread', 'entered'); }
      if (view) { view.style.display = 'none'; view.innerHTML = ''; }
      if (shell) { shell.style.display = ''; shell.classList.remove('entered'); }
      if (spread) spread.classList.add('book-spread');
      if (leftSlot) leftSlot.innerHTML = chapters[state.page].left;
      if (rightSlot) {
        rightSlot.innerHTML = chapters[state.page].right + (state.page < chapters.length - 1 ? '<div class="turn-curl-tab" id="turn-curl" title="点击或拖拽翻下一页"></div>' : '');
      }
      if (triggerStagger && shell) {
        void shell.offsetWidth;
        shell.classList.add('entered');
      }
      renderHud();
      bindPageInteractions(shell);
      animateNumbersAndBars(spread, triggerStagger);
    } else {
      Cinema2D.stop();
      if (cinStage) cinStage.style.display = 'none';
      if (cinRail) { cinRail.innerHTML = ''; cinRail.classList.remove('book-spread', 'entered'); }
      clearTurnOverlays();
      if (shell) shell.style.display = 'none';
      if (spread) spread.classList.remove('book-spread');
      if (leftSlot) leftSlot.innerHTML = '';
      if (rightSlot) rightSlot.innerHTML = '';
      if (view) view.style.display = 'flex';
      ensureSpatialWorld(updateAllSpatial);
      layoutSpatialCards(triggerStagger);
      renderHud();
    }
  }

  function setScene(nextScene) {
    if (!SCENES.some(s => s.id === nextScene) || state.scene === nextScene) return;
    if (nextScene !== 'cinema') stopAutoTour();
    state.scene = nextScene;
    state.turning = false;
    state.dragging = false;
    state.stampJustSlammed = false;
    state.warpBoost = nextScene === 'warp' ? 14 : 7;
    if (nextScene === 'cinema') Cinema2D.notifySceneEnter(state.page, state.page === 9 && !state.unlockedStamp);
    playFlipSfx('flip');
    FX.spawnShockwave(window.innerWidth * 0.5, window.innerHeight * 0.5, chapters[state.page]?.accent || '#3de066', 260);
    refreshStaticSpread(true, true);
    const lbl = SCENES.find(s => s.id === nextScene)?.label || nextScene;
    showToast(`已切换至「${lbl}」3D 空间引擎`);
  }

  function setTheme(nextTheme) {
    if (!THEMES.some(t => t.id === nextTheme) || state.theme === nextTheme) return;
    state.theme = nextTheme;
    document.documentElement.setAttribute('data-theme', nextTheme);
    renderHud();
    const lbl = THEMES.find(t => t.id === nextTheme)?.label || nextTheme;
    showToast(`已切换至「${lbl}」视觉宇宙`);
  }

  // Continuous 3D Paper Flex + Cast Shadow + Specular Glint + Wake Particles (Codex Scene)
  function applyLeafPose(u, dir, col = '#3de066') {
    const uc = Math.max(0, Math.min(1, u));
    const mid = Math.sin(uc * Math.PI);
    const leaf = document.getElementById('turn-leaf');
    const shade = document.getElementById('turn-shade');
    const glint = document.getElementById('turn-glint');
    const underlay = document.getElementById('underlay-shade');
    const shell = document.getElementById('book-shell');
    if (!leaf) return;

    const deg = -180 * uc;
    const bendSkew = dir * -4.6 * mid;
    const liftX = 2.6 * mid;
    const liftZ = 14 * mid;
    leaf.style.transform = `translateZ(${liftZ.toFixed(1)}px) rotateY(${deg.toFixed(2)}deg) skewY(${bendSkew.toFixed(2)}deg) rotateX(${liftX.toFixed(2)}deg)`;

    const edgePct = 50 + 50 * Math.cos(uc * Math.PI);
    if (shade) shade.style.opacity = (0.14 + mid * 0.80).toFixed(3);
    if (glint) {
      glint.style.opacity = (mid * 0.94).toFixed(3);
      glint.style.background = `linear-gradient(108deg, transparent ${(14 + uc * 30).toFixed(1)}%, rgba(255,255,255,0.24) ${(40 + uc * 20).toFixed(1)}%, transparent ${(68 + uc * 22).toFixed(1)}%)`;
    }
    if (underlay) {
      underlay.style.opacity = (mid * 0.92).toFixed(3);
      underlay.style.background = `linear-gradient(90deg, rgba(2,6,23,0) ${Math.max(0, edgePct - 18).toFixed(1)}%, rgba(2,6,23,0.58) ${edgePct.toFixed(1)}%, rgba(2,6,23,0) ${Math.min(100, edgePct + 18).toFixed(1)}%)`;
    }
    if (shell && !shell.classList.contains('recoil')) {
      shell.style.transform = `rotateY(${((uc - 0.5) * -dir * 2.1).toFixed(2)}deg) rotateX(${(mid * 1.4).toFixed(2)}deg)`;
    }
    if (mid > 0.24 && shell && Math.random() < 0.72) {
      const r = shell.getBoundingClientRect();
      FX.spawnWake(r.left + r.width * (edgePct / 100), r.top + r.height * (0.14 + Math.random() * 0.72), col);
    }
  }

  function clearTurnOverlays() {
    const leaf = document.getElementById('turn-leaf');
    const fFront = document.getElementById('turn-front');
    const fBack = document.getElementById('turn-back');
    const shade = document.getElementById('turn-shade');
    const glint = document.getElementById('turn-glint');
    const underlay = document.getElementById('underlay-shade');
    const shell = document.getElementById('book-shell');
    if (leaf) { leaf.style.display = 'none'; leaf.style.transform = ''; }
    if (fFront) fFront.innerHTML = '';
    if (fBack) fBack.innerHTML = '';
    if (shade) shade.style.opacity = '0';
    if (glint) glint.style.opacity = '0';
    if (underlay) underlay.style.opacity = '0';
    if (shell) shell.style.transform = '';
  }

  let turnRafId = 0;
  function animateTurn({ fromU, toU, dir, col, dur = 520, snapEase = false, onDone }) {
    if (turnRafId) cancelAnimationFrame(turnRafId);
    const t0 = performance.now();
    function step(now) {
      const raw = Math.min(1, (now - t0) / dur);
      const ease = snapEase
        ? 1 - Math.pow(1 - raw, 3)
        : (raw < 0.5 ? 4 * raw * raw * raw : 1 - Math.pow(-2 * raw + 2, 3) / 2);
      const u = fromU + (toU - fromU) * ease;
      applyLeafPose(u, dir, col);
      if (raw < 1) {
        turnRafId = requestAnimationFrame(step);
      } else {
        turnRafId = 0;
        clearTurnOverlays();
        if (onDone) onDone();
      }
    }
    turnRafId = requestAnimationFrame(step);
  }

  function flipTo(targetIdx, fromTour = false) {
    const next = Math.max(0, Math.min(chapters.length - 1, Number(targetIdx)));
    if (next === state.page || state.turning || state.dragging) return;
    if (!fromTour) stopAutoTour();
    state.stampJustSlammed = false;

    if (state.scene === 'cinema') {
      state.page = next;
      playFlipSfx('flip');
      state.warpBoost = 14;
      Cinema2D.notifySceneEnter(next, next === 9 && !state.unlockedStamp);
      refreshStaticSpread(true, false);
      return;
    }

    if (state.scene !== 'codex') {
      state.page = next;
      playFlipSfx('flip');
      state.warpBoost = state.scene === 'warp' ? 18 : state.scene === 'orbit' ? 11 : 7;
      const col = chapters[next]?.accent || '#3de066';
      FX.spawnWake(window.innerWidth * 0.18, window.innerHeight * 0.5, col);
      FX.spawnWake(window.innerWidth * 0.82, window.innerHeight * 0.5, col);
      layoutSpatialCards(true);
      renderHud();
      if (state.scene === 'stack') triggerBookRecoil();
      return;
    }

    chapters = buildChapters();
    const shell = document.getElementById('book-shell');
    if (shell) { shell.classList.remove('entered'); shell.style.transform = ''; }
    const forward = next > state.page;
    const narrow = window.innerWidth <= 860;
    const fromCh = chapters[state.page];
    const toCh = chapters[next];
    if (narrow) {
      state.page = next;
      playFlipSfx('flip');
      refreshStaticSpread(true, false);
      return;
    }

    state.turning = true;
    playFlipSfx('flip');
    const leaf = document.getElementById('turn-leaf');
    const fFront = document.getElementById('turn-front');
    const fBack = document.getElementById('turn-back');
    const leftSlot = document.getElementById('page-left');
    const rightSlot = document.getElementById('page-right');

    if (forward) {
      rightSlot.innerHTML = toCh.right;
      fFront.innerHTML = `<div class="page-half right">${fromCh.right}</div>`;
      fBack.innerHTML = `<div class="page-half left">${toCh.left}</div>`;
    } else {
      leftSlot.innerHTML = toCh.left;
      fFront.innerHTML = `<div class="page-half right">${toCh.right}</div>`;
      fBack.innerHTML = `<div class="page-half left">${fromCh.left}</div>`;
    }
    animateNumbersAndBars(shell, false);
    leaf.style.transition = 'none';
    leaf.style.display = 'block';
    applyLeafPose(forward ? 0 : 1, forward ? 1 : -1, toCh.accent || '#3de066');

    state.page = next;
    renderHud();
    animateTurn({
      fromU: forward ? 0 : 1,
      toU: forward ? 1 : 0,
      dir: forward ? 1 : -1,
      col: toCh.accent || '#3de066',
      dur: 520,
      onDone: () => {
        state.turning = false;
        triggerBookRecoil();
        refreshStaticSpread(true, false);
      },
    });
  }

  // Real-time pointer drag: Codex flexible curl + Spatial swipe/fling
  function bindDragTurn() {
    const stage = document.getElementById('stage-wrap');
    if (!stage) return;
    let dragMode = null;
    let dragStart = null;
    let dragDir = 0;
    let dragRatio = 0;
    let dragDx = 0;
    let dragAccent = '#3de066';

    stage.addEventListener('pointerdown', (e) => {
      if (state.turning || state.dragging || state.scene === 'cinema') return;
      if (e.target.closest('button, a, .pill-tag, .m-card.clickable, .secret-veil:not(.revealed), .hr-bar, [data-dom-idx], [data-set-scene], [data-set-theme], .sp-card.is-neighbor')) return;

      if (state.scene === 'codex') {
        if (window.innerWidth <= 860) return;
        const shell = document.getElementById('book-shell');
        if (!shell) return;
        const rect = shell.getBoundingClientRect();
        const relX = (e.clientX - rect.left) / rect.width;
        if (relX >= 0.70 && state.page < chapters.length - 1) dragDir = 1;
        else if (relX <= 0.30 && state.page > 0) dragDir = -1;
        else return;
        e.preventDefault();
        dragMode = 'codex';
        state.dragging = true;
        state.stampJustSlammed = false;
        shell.classList.remove('entered');
        dragStart = { x: e.clientX, w: rect.width * 0.48 };
        dragRatio = 0;
        const fromCh = chapters[state.page];
        const toCh = chapters[state.page + dragDir];
        dragAccent = toCh.accent || '#3de066';
        const leaf = document.getElementById('turn-leaf');
        const fFront = document.getElementById('turn-front');
        const fBack = document.getElementById('turn-back');
        if (dragDir === 1) {
          document.getElementById('page-right').innerHTML = toCh.right;
          fFront.innerHTML = `<div class="page-half right">${fromCh.right}</div>`;
          fBack.innerHTML = `<div class="page-half left">${toCh.left}</div>`;
        } else {
          document.getElementById('page-left').innerHTML = toCh.left;
          fFront.innerHTML = `<div class="page-half right">${toCh.right}</div>`;
          fBack.innerHTML = `<div class="page-half left">${fromCh.left}</div>`;
        }
        animateNumbersAndBars(shell, false);
        leaf.style.transition = 'none';
        leaf.style.display = 'block';
        applyLeafPose(dragDir === 1 ? 0 : 1, dragDir, dragAccent);
      } else {
        e.preventDefault();
        dragMode = 'spatial';
        state.dragging = true;
        dragStart = { x: e.clientX };
        dragDx = 0;
        if (state.scene === 'orbit') document.getElementById('spatial-world')?.classList.add('dragging-world');
        else document.getElementById(`sp-${state.page}`)?.classList.add('dragging-card');
      }
    });

    window.addEventListener('pointermove', (e) => {
      if (!dragStart) return;
      if (dragMode === 'codex') {
        const dx = (e.clientX - dragStart.x) * (dragDir === 1 ? -1 : 1);
        dragRatio = Math.max(0, Math.min(1, dx / Math.max(120, dragStart.w)));
        const u = dragDir === 1 ? dragRatio : 1 - dragRatio;
        applyLeafPose(u, dragDir, dragAccent);
      } else if (dragMode === 'spatial') {
        dragDx = e.clientX - dragStart.x;
        const world = document.getElementById('spatial-world');
        const card = document.getElementById(`sp-${state.page}`);
        if (state.scene === 'orbit' && world) {
          const R = window.innerWidth <= 860 ? 620 : Math.max(1380, Math.round(window.innerWidth * 1.24));
          world.style.transform = `translateZ(${-R}px) rotateY(${(-state.page * 36 + dragDx * 0.045).toFixed(2)}deg)`;
        } else if (card) {
          if (state.scene === 'stack') {
            card.style.transform = `translate3d(${dragDx}px, ${Math.abs(dragDx) * 0.08}px, 30px) rotateZ(${(dragDx * 0.038).toFixed(2)}deg) rotateY(${(dragDx * 0.03).toFixed(2)}deg)`;
          } else {
            card.style.transform = `translate3d(${(dragDx * 0.25).toFixed(1)}px, 0px, ${Math.min(120, Math.abs(dragDx) * 0.36).toFixed(1)}px) rotateY(${(dragDx * 0.032).toFixed(2)}deg)`;
          }
        }
      }
    });

    function endDrag() {
      if (!dragStart) return;
      const mode = dragMode;
      dragStart = null;
      dragMode = null;
      if (mode === 'codex') {
        const commit = dragRatio > 0.22;
        const targetPage = commit ? state.page + dragDir : state.page;
        const startU = dragDir === 1 ? dragRatio : 1 - dragRatio;
        const endU = (dragDir === 1 ? commit : !commit) ? 1 : 0;
        const dirSnap = dragDir;
        state.dragging = false;
        state.turning = true;
        if (commit) { state.page = targetPage; playFlipSfx('flip'); }
        renderHud();
        animateTurn({
          fromU: startU,
          toU: endU,
          dir: dirSnap,
          col: dragAccent,
          dur: 290,
          snapEase: true,
          onDone: () => {
            state.turning = false;
            if (commit) triggerBookRecoil();
            refreshStaticSpread(commit, false);
          },
        });
      } else {
        state.dragging = false;
        document.getElementById('spatial-world')?.classList.remove('dragging-world');
        document.getElementById(`sp-${state.page}`)?.classList.remove('dragging-card');
        if (Math.abs(dragDx) > 72) {
          const dir = dragDx < 0 ? 1 : -1;
          const target = Math.max(0, Math.min(chapters.length - 1, state.page + dir));
          if (target !== state.page) { flipTo(target); return; }
        }
        layoutSpatialCards(false);
      }
    }
    window.addEventListener('pointerup', endDrag);
    window.addEventListener('pointercancel', endDrag);
  }

  // 3D Gyro Head-Tracking + Cursor Specular Glare across All Scenes
  const pointerState = { nx: 0, ny: 0 };
  function bindBookGyro() {
    window.addEventListener('pointermove', (e) => {
      pointerState.nx = Math.max(-0.5, Math.min(0.5, e.clientX / Math.max(1, window.innerWidth) - 0.5));
      pointerState.ny = Math.max(-0.5, Math.min(0.5, e.clientY / Math.max(1, window.innerHeight) - 0.5));
      if (window.innerWidth <= 860 || state.turning || state.dragging) return;

      const shell = document.getElementById('book-shell');
      const spActive = document.getElementById(`sp-${state.page}`);
      const refEl = state.scene === 'codex' ? shell : spActive;
      if (refEl) {
        const r = refEl.getBoundingClientRect();
        const mx = (((e.clientX - r.left) / Math.max(1, r.width)) * 100).toFixed(1) + '%';
        const my = (((e.clientY - r.top) / Math.max(1, r.height)) * 100).toFixed(1) + '%';
        document.documentElement.style.setProperty('--mx', mx);
        document.documentElement.style.setProperty('--my', my);
      }
      if (state.scene === 'codex' && shell && !shell.classList.contains('recoil')) {
        shell.style.transform = `rotateX(${(-pointerState.ny * 3.8).toFixed(2)}deg) rotateY(${(pointerState.nx * 4.4).toFixed(2)}deg)`;
      } else if (state.scene === 'warp' || state.scene === 'stack') {
        const world = document.getElementById('spatial-world');
        if (world && !world.classList.contains('recoil')) {
          world.style.transform = `rotateX(${(-pointerState.ny * 4.2).toFixed(2)}deg) rotateY(${(pointerState.nx * 5.2).toFixed(2)}deg)`;
        }
      }
    });
    document.addEventListener('mouseleave', () => {
      pointerState.nx = 0; pointerState.ny = 0;
      if (state.turning || state.dragging) return;
      const shell = document.getElementById('book-shell');
      const world = document.getElementById('spatial-world');
      if (state.scene === 'codex' && shell) shell.style.transform = '';
      else if ((state.scene === 'warp' || state.scene === 'stack') && world) world.style.transform = '';
    });
  }

  // 3D Z-Depth Hyperspace Starfield + Horizon Perspective Grid + Adaptive Atmosphere
  function initStars() {
    const cv = document.getElementById('bg-canvas');
    if (!cv) return;
    const ctx = cv.getContext('2d');
    const stars = Array.from({ length: 120 }, (_, i) => ({
      x: (Math.random() - 0.5) * 2.2,
      y: (Math.random() - 0.5) * 2.2,
      z: Math.random() * 1.0 + 0.05,
      pz: 1.0,
      drift: (Math.random() - 0.5) * 0.0005,
      sz: (i % 6 === 0) ? 2.4 : 1.35,
      hue: i % 5,
    }));
    function resize() { cv.width = window.innerWidth; cv.height = window.innerHeight; }
    resize();
    window.addEventListener('resize', resize);
    let px = 0, py = 0, gridPhase = 0;

    function themeStarCol(st) {
      if (state.theme === 'atelier') return st.hue % 2 === 0 ? '251, 191, 36' : '249, 115, 22';
      if (state.theme === 'aurora') return st.hue === 0 ? '236, 72, 153' : st.hue === 1 ? '34, 211, 238' : '192, 132, 252';
      if (state.theme === 'minimal') return st.hue % 2 === 0 ? '5, 150, 105' : '2, 132, 199';
      return st.hue === 0 ? '61, 224, 102' : st.hue === 1 ? '56, 189, 248' : '148, 163, 184';
    }

    function drawHorizonGrid(W, H) {
      if (state.theme !== 'cyber' && state.theme !== 'aurora') return;
      const horizonY = H * 0.72;
      const col = state.theme === 'aurora' ? 'rgba(236, 72, 153, 0.10)' : 'rgba(56, 189, 248, 0.09)';
      ctx.save();
      ctx.strokeStyle = col;
      ctx.lineWidth = 1;
      for (let i = -8; i <= 8; i++) {
        ctx.beginPath();
        ctx.moveTo(W * 0.5 + px * 40 + i * 24, horizonY);
        ctx.lineTo(W * 0.5 + px * 10 + i * (W * 0.14), H);
        ctx.stroke();
      }
      gridPhase = (gridPhase + 0.008 * state.warpBoost) % 1;
      for (let r = 0; r < 7; r++) {
        const t = ((r + gridPhase) / 7);
        const y = horizonY + Math.pow(t, 2.1) * (H - horizonY);
        ctx.beginPath();
        ctx.moveTo(0, y); ctx.lineTo(W, y);
        ctx.stroke();
      }
      ctx.restore();
    }

    function draw() {
      if (state.scene === 'cinema') {
        requestAnimationFrame(draw);
        return;
      }
      const W = cv.width, H = cv.height;
      px += (pointerState.nx * -1 - px) * 0.06;
      py += (pointerState.ny * -1 - py) * 0.06;
      state.warpBoost = 1 + (state.warpBoost - 1) * 0.90;
      const speed = 0.0018 * state.warpBoost * (state.scene === 'warp' ? 1.5 : 0.7);
      const isMinimal = state.theme === 'minimal';

      ctx.clearRect(0, 0, W, H);
      drawHorizonGrid(W, H);

      const cx = W * 0.5 + px * 48;
      const cy = H * 0.48 + py * 36;
      const pts = [];

      stars.forEach(st => {
        st.pz = st.z;
        st.z -= speed;
        if (state.theme === 'atelier') st.y -= 0.0007;
        if (st.z <= 0.03 || st.y < -1.3) {
          st.x = (Math.random() - 0.5) * 2.2;
          st.y = st.y < -1.3 ? 1.2 : (Math.random() - 0.5) * 2.2;
          st.z = 1.05;
          st.pz = 1.05;
        }
        const sx = cx + (st.x / st.z) * (W * 0.45);
        const sy = cy + (st.y / st.z) * (H * 0.45);
        const oldX = cx + (st.x / st.pz) * (W * 0.45);
        const oldY = cy + (st.y / st.pz) * (H * 0.45);
        const depthA = Math.max(0.05, Math.min(0.88, (1 - st.z) * (isMinimal ? 0.36 : 0.95)));
        const col = themeStarCol(st);

        if (state.warpBoost > 1.55) {
          ctx.beginPath();
          ctx.moveTo(oldX, oldY);
          ctx.lineTo(sx, sy);
          ctx.strokeStyle = `rgba(${col}, ${depthA})`;
          ctx.lineWidth = Math.max(0.8, st.sz * (1 - st.z * 0.6));
          ctx.stroke();
        } else {
          ctx.beginPath();
          const rad = st.sz * (1.25 - st.z * 0.7) * (isMinimal ? 1.7 : 1);
          ctx.arc(sx, sy, Math.max(0.6, rad), 0, Math.PI * 2);
          ctx.fillStyle = `rgba(${col}, ${depthA})`;
          ctx.fill();
        }
        if (isMinimal && pts.length < 34) pts.push({ x: sx, y: sy });
      });

      if (isMinimal) {
        ctx.strokeStyle = 'rgba(15, 23, 42, 0.055)';
        ctx.lineWidth = 1;
        for (let i = 0; i < pts.length; i++) {
          for (let j = i + 1; j < pts.length; j++) {
            const dx = pts[i].x - pts[j].x, dy = pts[i].y - pts[j].y;
            if (dx * dx + dy * dy < 22000) {
              ctx.beginPath(); ctx.moveTo(pts[i].x, pts[i].y); ctx.lineTo(pts[j].x, pts[j].y); ctx.stroke();
            }
          }
        }
      }
      requestAnimationFrame(draw);
    }
    requestAnimationFrame(draw);
  }

  document.getElementById('btn-prev')?.addEventListener('click', () => flipTo(state.page - 1));
  document.getElementById('btn-next')?.addEventListener('click', () => flipTo(state.page + 1));
  document.getElementById('btn-tour')?.addEventListener('click', toggleAutoTour);
  document.getElementById('btn-annual')?.addEventListener('click', () => { state.annual = !state.annual; refreshStaticSpread(true, true); });
  document.getElementById('btn-sound')?.addEventListener('click', () => { state.sound = !state.sound; renderHud(); });
  document.getElementById('btn-eye')?.addEventListener('click', () => {
    if (DATA.sharePublic) return;
    state.revealed = !state.revealed;
    refreshStaticSpread(false, true);
  });

  window.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowRight' || e.key === 'PageDown' || e.key === ' ') { e.preventDefault(); flipTo(state.page + 1); }
    else if (e.key === 'ArrowLeft' || e.key === 'PageUp') { e.preventDefault(); flipTo(state.page - 1); }
  });
  let wheelLock = 0;
  window.addEventListener('wheel', (e) => {
    if (Math.abs(e.deltaY) < 28) return;
    const now = performance.now();
    if (now - wheelLock < 460) return;
    wheelLock = now;
    if (e.deltaY > 0) flipTo(state.page + 1);
    else flipTo(state.page - 1);
  }, { passive: true });
  window.addEventListener('resize', () => {
    if (state.scene !== 'codex' && state.scene !== 'cinema') layoutSpatialCards(false);
  });

  initStars();
  bindBookGyro();
  bindDragTurn();
  refreshStaticSpread(true, true);
})();