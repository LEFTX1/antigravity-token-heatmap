// Unified Export Center (#83, #84, #85), Settings & Diagnostics Modal (#1, #2, #15, #43, #44, #54, #57, #94, #98),
// Keyboard Shortcuts Overlay (#45), Perf HUD (#100), and Demo Sample Dataset (#50).
import { uiIcon } from '../visual/icons.js';
import { escapeHtml, fmtNum } from '../utils/format.js';

export function buildMarkdownReport(data, state) {
  const s = data.summary || {};
  const t = data.tools || {};
  const fin = data.finops || {};
  const lines = [
    `# Token 热力图战绩报告`,
    ``,
    `- **统计周期**：${data.firstDate || ''} → ${data.lastDate || ''}（${s.activeDays || 0} 天活跃，当前连击 ${s.currentStreak || 0} 天 / 最长 ${s.longestStreak || 0} 天）`,
    `- **累计交互**：${Number(s.totalCalls || 0).toLocaleString()} 轮（${s.mainConvs || 0} 主对话 + ${s.subConvs || 0} 子代理）`,
    `- **Token 规模**：输入 ${fmtNum(s.totalInput)} · 输出 ${fmtNum(s.totalOutput)} · 总吞吐 ${fmtNum(s.totalProcessed)}（缓存命中 ${s.cacheHitRate || 0}%）`,
    `- **工程工具**：总调用 ${Number(t.total || 0).toLocaleString()} 次（写入 ${Number(t.writes || 0).toLocaleString()} · 阅读 ${Number(t.reads || 0).toLocaleString()} · 终端 ${Number(t.commands || 0).toLocaleString()}）`,
    `- **API 等效参考**：未折扣 $${fin.totalWithoutCacheUsd || 0} / 折后 $${fin.totalActualUsd || 0} / 缓存节省 ${fin.savedPct || 0}%`,
    ``,
    `## 近 7 日动量`,
    `- 净耗环比：${data.momentum?.freshDeltaPct ?? '—'}%`,
    `- 输出环比：${data.momentum?.outputDeltaPct ?? '—'}%`,
    `- 总吞吐环比：${data.momentum?.processedDeltaPct ?? '—'}%`,
  ];
  if (Array.isArray(data.models) && data.models.length) {
    lines.push('', '## 主力模型 Top 5');
    for (const m of data.models.slice(0, 5)) {
      lines.push(`- ${m.displayName || m.model}: ${m.sharePct}% (${fmtNum(m.fresh)})`);
    }
  }
  if (!state?.posterPrivacy && Array.isArray(data.projects) && data.projects.length) {
    lines.push('', '## 项目算力账本');
    for (const p of data.projects.slice(0, 6)) {
      lines.push(`- ${p.name}: ${fmtNum(p.fresh)} (${p.pct}%) · ${p.writes} 写入`);
    }
  }
  lines.push('', `_导出自 Antigravity Token Heatmap v${data.server_version || '3.7.1'}（纯本地零上传）_`);
  return lines.join('\n');
}

export function buildDailyCsv(data) {
  const rows = [['date', 'input', 'cache', 'output', 'fresh', 'total', 'calls', 'convs'].join(',')];
  const entries = Object.entries(data.days || {}).sort((a, b) => a[0].localeCompare(b[0]));
  for (const [dk, d] of entries) {
    rows.push([dk, d.input || 0, d.cache || 0, d.output || 0, d.fresh || 0, d.total || 0, d.calls || 0, d.convs || 0].join(','));
  }
  return rows.join('\n');
}

export function buildSanitizedJson(data) {
  return JSON.stringify(
    {
      exportedAt: new Date().toISOString(),
      windowDays: data.windowDays || 0,
      firstDate: data.firstDate,
      lastDate: data.lastDate,
      summary: data.summary,
      tools: data.tools,
      finops: data.finops,
      momentum: data.momentum,
      monthlyComparison: data.monthlyComparison,
      days: Object.fromEntries(
        Object.entries(data.days || {}).map(([k, d]) => [
          k,
          { input: d.input, cache: d.cache, output: d.output, fresh: d.fresh, total: d.total, calls: d.calls, convs: d.convs },
        ])
      ),
    },
    null,
    2
  );
}

export function renderExportCenterModal(data, state) {
  if (!state.exportOpen) return '';
  const convCnt = (data.convIndex || []).length || Number(data.summary?.mainConvs || 0);
  const wsCnt = (data.workspaces || []).length;
  const customCnt = (data.prefs?.customPhrases?.length || 0) + (data.prefs?.customAiPhrases?.length || 0);
  const res = state.flipResult;
  const err = state.flipError;

  return `<div class="modal-backdrop" id="export-backdrop">
    <div class="modal-dialog upd-dialog" role="dialog" aria-modal="true" aria-label="导出与分享中心">
      <div class="modal-head">
        <div>
          <h3 class="modal-title">${uiIcon('download', 15)} <span>导出与分享中心</span></h3>
          <div class="modal-sub">一站导出海报、3D 翻页战报、Markdown 复盘、每日 CSV 账单与脱敏 JSON 快照</div>
        </div>
        <button type="button" class="btn ghost icon-btn" id="btn-export-close" title="关闭">${uiIcon('close', 14)}</button>
      </div>
      <div class="exp-poster-opts">
        <label>海报主标题 <input type="text" id="exp-poster-title" maxlength="28" value="${escapeHtml(state.posterCustomTitle || '')}" placeholder="默认：Token 战绩年鉴" /></label>
        <label>署名 / 水印 <input type="text" id="exp-poster-author" maxlength="24" value="${escapeHtml(state.posterCustomAuthor || '')}" placeholder="留空不显示" /></label>
      </div>
      <div class="exp-grid">
        <button type="button" class="exp-card is-primary" id="btn-exp-poster">${uiIcon('poster', 16)}<strong>4K 纪念海报 PNG</strong><small>暗夜 / 雅白 / 黑金 · 一键复制剪贴板</small></button>
        <button type="button" class="exp-card" id="btn-exp-flip-priv" ${state.flipBusy ? 'disabled' : ''}>${uiIcon('play', 16)}<strong>3D 互动翻页 HTML</strong><small>10 幕立体书页 · 浏览器全屏打开</small></button>
        <button type="button" class="exp-card" id="btn-exp-flip-share" ${state.flipBusy ? 'disabled' : ''}>${uiIcon('cache', 16)}<strong>物理脱敏分享版 HTML</strong><small>将抹除 ${convCnt} 条标题 · ${wsCnt} 路径 · ${customCnt} 自定义词</small></button>
        <button type="button" class="exp-card" id="btn-exp-md">${uiIcon('exportMd', 16)}<strong>Markdown 战报 (.md)</strong><small>可直接贴入周报 / 博客 / README</small></button>
        <button type="button" class="exp-card" id="btn-exp-csv">${uiIcon('bars', 16)}<strong>每日账单 (.csv)</strong><small>含输入/缓存/输出/轮次明细</small></button>
        <button type="button" class="exp-card" id="btn-exp-json">${uiIcon('fileCode', 16)}<strong>脱敏快照 (.json)</strong><small>不含任何对话标题与本地路径</small></button>
      </div>
      ${res ? `<div class="notice-ok">已生成（${Math.round((res.bytes || 0) / 1024)} KB）：<code>${escapeHtml(res.filePath || '')}</code></div>` : ''}
      ${err ? `<div class="banner-err">${escapeHtml(err)}</div>` : ''}
      <div class="modal-actions">
        <button type="button" class="btn sm subtle" id="btn-exp-open-dir">${uiIcon('folder', 12)} 打开报表目录</button>
      </div>
    </div>
  </div>`;
}

export function renderSettingsModal(data, state) {
  if (!state.settingsOpen) return '';
  const diag = state.diagInfo || data.diagnostics || {};
  const cacheMb = ((Number(diag.cacheBytes || 0)) / (1024 * 1024)).toFixed(2);
  const htmlKb = Math.round((Number(diag.appHtmlBytes || 0)) / 1024);
  const roots = Array.isArray(diag.roots) ? diag.roots : [];
  const p = state.hmPalette || 'aurora';

  return `<div class="modal-backdrop" id="settings-backdrop">
    <div class="modal-dialog upd-dialog" role="dialog" aria-modal="true" aria-label="偏好设置与数据体检">
      <div class="modal-head">
        <div>
          <h3 class="modal-title">${uiIcon('cpu', 15)} <span>设置与数据体检</span></h3>
          <div class="modal-sub">所有选项自动保存在本地 prefs.json · 零云端上传</div>
        </div>
        <button type="button" class="btn ghost icon-btn" id="btn-settings-close" title="关闭">${uiIcon('close', 14)}</button>
      </div>
      <div class="set-grid">
        <label class="set-row"><span><strong>纯离线锁</strong><small>阻断插件全部外网请求（GitHub 检查与 Open-Meteo 天气）</small></span><input type="checkbox" id="set-offline-lock" ${state.offlineLock ? 'checked' : ''} /></label>
        <label class="set-row"><span><strong>避让右上角额度 HUD</strong><small>避免顶栏标题与悬浮额度监控条重叠</small></span><input type="checkbox" id="set-hud-dodge" ${state.hudDodge ? 'checked' : ''} /></label>
        <label class="set-row"><span><strong>全站防录屏脱敏</strong><small>一键遮蔽全部真实标题、项目名与文件路径</small></span><input type="checkbox" id="set-privacy-all" ${state.privacyAll ? 'checked' : ''} /></label>
        <label class="set-row"><span><strong>KPI 趣味轮播文案</strong><small>关闭时仅轮播高密度实测指标，开启后加入趣味短句</small></span><input type="checkbox" id="set-ticker-fun" ${state.tickerFun ? 'checked' : ''} /></label>
        <label class="set-row"><span><strong>星海 Top 10 常驻标签</strong><small>默认仅展示 Top 5 星名，开启后展示 Top 10</small></span><input type="checkbox" id="set-star-labels" ${state.starLabels ? 'checked' : ''} /></label>
        <div class="set-row"><span><strong>外观主题</strong><small>切换夜间 / 跟随宿主自动 / 日间模式</small></span>
          <div class="set-inline-btns">
            ${[['dark', '夜间'], ['auto', '自动'], ['light', '日间']].map(([tk, tl]) => `<button type="button" class="btn sm ${state.themeMode === tk ? 'primary' : 'subtle'}" data-set-theme="${tk}">${tl}</button>`).join('')}
          </div>
        </div>
        <div class="set-row"><span><strong>显示单位与币种</strong><small>切换国际缩写 (k/M/B) 与中文 (万/亿)，以及美元 / 人民币估值</small></span>
          <div class="set-inline-btns">
            <button type="button" class="btn sm ${state.unitStyle === 'intl' ? 'primary' : 'subtle'}" data-set-unit="intl">k/M/B</button>
            <button type="button" class="btn sm ${state.unitStyle === 'zh' ? 'primary' : 'subtle'}" data-set-unit="zh">万/亿</button>
            <button type="button" class="btn sm ${state.currency === 'USD' ? 'primary' : 'subtle'}" data-set-cur="USD">$ USD</button>
            <button type="button" class="btn sm ${state.currency === 'CNY' ? 'primary' : 'subtle'}" data-set-cur="CNY">¥ CNY</button>
          </div>
        </div>
        <div class="set-row"><span><strong>热力图色阶</strong><small>含 Viridis 科学色盲友好配色</small></span>
          <div class="set-inline-btns">
            ${[['aurora', '极光'], ['ocean', '冰海'], ['amber', '熔岩'], ['viridis', '色盲友好']].map(([k, lbl]) => `<button type="button" class="btn sm ${p === k ? 'primary' : 'subtle'}" data-set-pal="${k}">${lbl}</button>`).join('')}
          </div>
        </div>
        <div class="set-row"><span><strong>视图预设</strong><small>极简查数模式仅展开 KPI、热力图与雷达</small></span>
          <div class="set-inline-btns">
            <button type="button" class="btn sm ${state.viewPreset === 'compact' ? 'primary' : 'subtle'}" data-set-preset="compact">极简查数</button>
            <button type="button" class="btn sm ${state.viewPreset !== 'compact' ? 'primary' : 'subtle'}" data-set-preset="full">全景沉浸</button>
          </div>
        </div>
      </div>
      <div class="set-diag-box">
        <div><strong>本地数据体检</strong> · 版本 v${escapeHtml(diag.version || data.server_version || '3.7.1')} · 时区 UTC${Number(diag.tzOffsetMin || 0) >= 0 ? '+' : ''}${Math.round(Number(diag.tzOffsetMin || 0) / 60)}</div>
        <div class="set-diag-grid">
          <span>缓存体积：<b>${cacheMb} MB</b></span>
          <span>索引文件：<b>${diag.indexedFiles || 0}</b></span>
          <span>最近解析：<b>${diag.lastParseMs || 0} ms</b></span>
          ${htmlKb ? `<span>前端包体：<b>${htmlKb} KB</b></span>` : ''}
        </div>
        <div class="set-diag-roots">${roots.map((r) => `<code>${escapeHtml(r)}</code>`).join('')}</div>
      </div>
      <div class="modal-actions">
        <button type="button" class="btn sm subtle" id="btn-set-rebuild">${uiIcon('refresh', 12)} 强制重建缓存</button>
        <button type="button" class="btn sm ghost" id="btn-set-reset-prefs">重置 UI 偏好</button>
      </div>
    </div>
  </div>`;
}

export function renderShortcutsModal(state) {
  if (!state.shortcutsOpen) return '';
  const rows = [
    ['Ctrl + K', '打开全历史战局快搜'],
    ['R', '立即刷新统计数据'],
    ['T', '循环切换 夜间 / 跟随 / 日间 主题'],
    ['P', '一键切换全站防录屏脱敏'],
    ['1 – 9', '直达对应板块（总览/热力图/世界树…）'],
    ['[ / ]', '热力图切换前一天 / 后一天'],
    ['↑ ↓ ← →', '热力图矩阵内方向键漫游 / 勋章翻页'],
    ['Shift + 点击', '热力图框选区间进行累计聚合对比'],
    ['?', '打开 / 关闭本快捷键速查'],
    ['Ctrl + Shift + D', '切换开发者性能自观测面板'],
    ['ESC', '关闭当前弹窗'],
  ];
  return `<div class="modal-backdrop" id="shortcuts-backdrop">
    <div class="modal-dialog tag-dialog" role="dialog" aria-modal="true" aria-label="键盘快捷键速查">
      <div class="modal-head">
        <div><h3 class="modal-title">${uiIcon('command', 15)} <span>快捷键速查</span></h3><div class="modal-sub">全键盘操作与无障碍漫游支持</div></div>
        <button type="button" class="btn ghost icon-btn" id="btn-shortcuts-close" title="关闭">${uiIcon('close', 14)}</button>
      </div>
      <div class="sc-key-grid">${rows.map(([k, d]) => `<div class="sc-key-row"><kbd>${escapeHtml(k)}</kbd><span>${escapeHtml(d)}</span></div>`).join('')}</div>
    </div>
  </div>`;
}

export function renderPerfHud(state, data) {
  if (!state.perfOpen) return '';
  const canvases = document.querySelectorAll('canvas').length;
  const domNodes = document.querySelectorAll('*').length;
  const payloadKb = data ? Math.round(JSON.stringify(data).length / 1024) : 0;
  return `<div class="ag-perf-hud" role="status">
    <strong>PERF</strong>
    <span>RPC ${state.lastRpcMs || 0}ms</span>
    <span>DOM ${domNodes}</span>
    <span>Canvas ${canvases}</span>
    <span>Payload ~${payloadKb}KB</span>
    <span>Parse ${data?.diagnostics?.lastParseMs || 0}ms</span>
    <button type="button" data-close-perf="1" aria-label="关闭性能面板">×</button>
  </div>`;
}

/** Realistic lightweight sample dataset for first-time users with <3 active days (#50) */
export function buildDemoDataset() {
  const days = {};
  const today = new Date();
  for (let i = 29; i >= 0; i--) {
    const dt = new Date(today);
    dt.setDate(dt.getDate() - i);
    const dk = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
    const wave = Math.sin(i * 0.55) * 0.5 + 0.7;
    const inp = Math.round(1200000 * wave);
    const out = Math.round(280000 * wave);
    const ca = Math.round(inp * 7.5);
    days[dk] = { date: dk, input: inp, cache: ca, output: out, fresh: inp + out, total: inp + ca + out, calls: Math.round(95 * wave), convs: 3, topConvs: [] };
  }
  return {
    windowDays: 0,
    today: Object.keys(days).pop(),
    firstDate: Object.keys(days)[0],
    lastDate: Object.keys(days).pop(),
    prefs: { saved: false, themeMode: 'auto' },
    summary: { activeDays: 30, currentStreak: 14, longestStreak: 18, totalCalls: 2140, mainConvs: 42, subConvs: 12, totalInput: 28000000, totalOutput: 6800000, totalCache: 210000000, totalFresh: 34800000, totalProcessed: 244800000, cacheHitRate: 88.2, avgDailyFresh: 1160000, avgDailyCalls: 71, thinkingCalls: 620, thinkingChars: 1850000, uniqueFilesCount: 164, editOps: 480, newFileWrites: 112, domainCount: 4, distinctLangs: 6 },
    tools: { total: 4820, commands: 1120, reads: 1640, writes: 592, webSearches: 210, browserOps: 85 },
    todayRing: { date: Object.keys(days).pop(), fresh: 1480000, calls: 88, freshPct: 128, callsPct: 124, streakActive: true },
    momentum: { cur7Input: 8900000, prev7Input: 7100000, inputDeltaPct: 25, cur7Output: 2100000, prev7Output: 1800000, outputDeltaPct: 17, cur7Processed: 76000000, prev7Processed: 62000000, processedDeltaPct: 23, cur7Thinking: 190, prev7Thinking: 155, thinkingDeltaPct: 23, cur7Writes: 148, prev7Writes: 122, writesDeltaPct: 21, cur7Tools: 1180, prev7Tools: 980, toolsDeltaPct: 20, cur7Scout: 74, prev7Scout: 58, scoutDeltaPct: 28, cur7ActiveDays: 7, prev7ActiveDays: 7, sparklines: { labels: ['D1','D2','D3','D4','D5','D6','D7'], input: [1,1.2,0.9,1.5,1.1,1.4,1.6], output: [0.2,0.3,0.2,0.4,0.3,0.35,0.4], processed: [8,10,7,13,10,12,14], thinking: [20,24,18,32,26,30,36], writes: [16,20,14,26,18,24,28], tools: [120,160,110,210,150,180,220], scout: [8,10,6,14,10,12,14], calls: [60,72,54,95,70,82,92] } },
    radarStats: [{ key: 'code', label: '代码铸造', score: 78, raw: 2232 }, { key: 'think', label: '深度推演', score: 71, raw: 185 }, { key: 'cmd', label: '终端执行', score: 66, raw: 1120 }, { key: 'scout', label: '情报侦察', score: 62, raw: 295 }, { key: 'swarm', label: '集群统帅', score: 74, raw: 12 }, { key: 'endurance', label: '持久耐力', score: 80, raw: 18 }],
    leverage: { userPrompts: 410, charRatio: 16.4, longestFlowHours: 3.2, humanFlowHours: 2.1, longestAutoMin: 24, totalFlowHours: 42.5, editHitRate: 96.4, toolCleanRate: 94.1, toolsPerPrompt: 11.8 },
    apiEstimate: { withoutCacheUsd: 420, actualUsd: 95, savedUsd: 325, savedPct: 77.4 },
    finops: { totalWithoutCacheUsd: 420, totalActualUsd: 95, totalSavedUsd: 325, savedPct: 77.4, avgDailyUsd: 3.2, byModel: [] },
    models: [{ model: 'gemini-4-neon', displayName: 'Gemini 4 Neon', sharePct: 68, fresh: 23600000, cacheHitRate: 89, calls: 1420 }],
    languages: [{ name: 'TypeScript', color: '#3178c6', pct: 42, count: 400 }, { name: 'Rust', color: '#f97316', pct: 31, count: 290 }, { name: 'Python', color: '#3572A5', pct: 27, count: 250 }],
    achievements: [],
    efficiencyAudit: { score: 94, grade: 'S', tips: [{ tone: 'good', title: '示例体验模式', detail: '当前展示为内置示例数据，点击「退出示例」即可回到你的真实本地日志。' }] },
    days,
    convIndex: [],
    convDetails: {},
    isDemo: true,
  };
}
