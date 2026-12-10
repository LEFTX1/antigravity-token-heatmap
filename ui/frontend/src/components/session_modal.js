// Session Inspector Drawer/Modal + Global Command-K Search Palette + Markdown Report Exporter

import { uiIcon, renderEyeBtn, renderModelLogo, renderMiniRingSvg } from '../visual/icons.js';
import { renderSessionCurveSvg } from '../visual/live_curve_chart.js';

export function renderSessionModal(conv, { fmtNum, escapeHtml, modalCurveLens = 'cum', modalCurveZoom = [0, 1], revealed = false }) {
  if (!conv) return '';
  const wsDisp = revealed ? (conv.workspace || '默认工作区') : '保密工作区';
  if (conv.loading) {
    return `<div class="modal-backdrop" id="session-backdrop"><div class="modal-dialog session-dialog" role="dialog" aria-modal="true" aria-label="加载单场对话详情"><div class="modal-head"><div class="session-head-info"><div class="session-badges"><span class="sec-chip">${escapeHtml(wsDisp)}</span></div><h3 class="session-title">${escapeHtml(revealed ? (conv.title || '加载中…') : '保密对话详情加载中…')}</h3></div><div class="session-head-actions">${renderEyeBtn('modal-session', revealed, '对话标题、工作区与指令')}<button type="button" class="btn ghost icon-btn" id="btn-session-close" title="关闭">${uiIcon('close', 14)}</button></div></div><div class="empty-mini">正在按需读取本场对话完整模型与工具明细…</div></div></div>`;
  }
  const totalTok = Math.max(1, Number(conv.total || 1));
  const inPct = Math.round((Number(conv.input || 0) / totalTok) * 1000) / 10;
  const caPct = Math.round((Number(conv.cache || 0) / totalTok) * 1000) / 10;
  const outPct = Math.max(0.5, Math.round((Number(conv.output || 0) / totalTok) * 1000) / 10);
  const archCol = conv.archetypeColor || '#3de066';
  const models = Array.isArray(conv.models) ? conv.models : [];
  const tools = Array.isArray(conv.topTools) ? conv.topTools : [];
  const maxToolCnt = Math.max(1, ...tools.map((t) => Number(t.count || 0)));
  const hasCurve = Boolean(conv.curve && Array.isArray(conv.curve.points) && conv.curve.points.length);
  const curveRes = hasCurve
    ? renderSessionCurveSvg(conv.curve, {
        chartId: 'modal-session-curve',
        lens: modalCurveLens,
        axisMode: 'seq',
        cumMetric: 'cf',
        includeSubagents: true,
        compact: true,
        zoomRange: modalCurveZoom,
        maskPrivate: !revealed,
      })
    : null;

  const domCol = conv.workDomainColor || '#3de066';
  const domLbl = conv.workDomainLabel || '综合研发';
  const domTitle = `${conv.workConfidenceNote || '自动识别'} · ${(conv.workTechTags || []).join(' / ') || '通用特征'} · 点击修改本场实作领域`;

  return `<div class="modal-backdrop" id="session-backdrop"><div class="modal-dialog session-dialog" role="dialog" aria-modal="true" aria-label="单场对话透视详情"><div class="modal-head"><div class="session-head-info"><div class="session-badges"><button type="button" class="sec-chip conv-dom-pill" data-edit-conv-dom="${escapeHtml(conv.id)}" style="--dc:${escapeHtml(domCol)}" title="${escapeHtml(domTitle)}"><i></i><span>${escapeHtml(domLbl)}${conv.workConfidence === 'low' ? ' ?' : ''}</span>${uiIcon('tag', 10)}</button><span class="sec-chip">${uiIcon('folder', 11)} ${escapeHtml(wsDisp)}</span><span class="sec-chip">${uiIcon('calendar', 11)} ${escapeHtml(conv.firstDate || '')}${conv.lastDate && conv.lastDate !== conv.firstDate ? ` → ${escapeHtml(conv.lastDate)}` : ''}</span>${conv.maxCtx >= 500000 ? `<span class="sec-chip accent">500K+ 重型窗</span>` : ''}</div><h3 class="session-title">${escapeHtml(revealed ? conv.title : '保密长程战局')}</h3></div><div class="session-head-actions">${renderEyeBtn('modal-session', revealed, '对话标题、工作区与指令')}<button type="button" class="btn ghost icon-btn" id="btn-session-close" title="关闭">${uiIcon('close', 14)}</button></div></div><div class="session-kpis"><div class="session-kpi"><div class="sk-k">全新净耗 / 输出</div><div class="sk-v accent">${fmtNum(conv.fresh)} <small>/ 输出 ${fmtNum(conv.output)}</small></div></div><div class="session-kpi"><div class="sk-k">交互轮次 / 心流</div><div class="sk-v">${Number(conv.calls || 0).toLocaleString()} 轮 <small>/ ${conv.flowMin || 0} 分钟</small></div></div><div class="session-kpi"><div class="sk-k">峰值上下文 / 压缩</div><div class="sk-v sky">${fmtNum(conv.maxCtx || 0)} <small>/ ${conv.checkpoints || 0} 次压缩</small></div></div><div class="session-kpi"><div class="sk-k">API 等效 / 省费</div><div class="sk-v gold">$${conv.estUsd || 0} <small>/ 省 $${conv.savedUsd || 0}</small></div></div></div>${curveRes ? `<div class="modal-curve-box"><div class="sc-head"><span class="sc-title">诞生至当前 Token 生命曲线（滚轮/框选缩放 · 悬停◆看触发指令）</span><div class="range-switch" data-seg-id="modal-clens" role="tablist" aria-label="详情曲线视角">${[['cum', '累计'], ['ctx', '水位'], ['step', '脉冲'], ['rate', '燃速']].map(([lid, llbl]) => `<button type="button" class="range-btn ${modalCurveLens === lid ? 'active' : ''}" role="tab" aria-selected="${modalCurveLens === lid ? 'true' : 'false'}" data-modal-clens="${lid}">${llbl}</button>`).join('')}</div></div><div class="curve-hud" data-curve-hud="${curveRes.chartId}">${curveRes.hudHtml}</div>${curveRes.html}</div>` : ''}<div class="session-comp-box"><div class="sc-head"><span class="sc-title">Token 构成解剖 · 总吞吐 ${fmtNum(conv.total)}</span><span class="ring-metric">${renderMiniRingSvg(conv.cacheHitRate || 0, '#3de066', 18)}<span>缓存复用 ${conv.cacheHitRate || 0}%</span></span></div><div class="sc-bar"><span class="sc-seg in" style="width:${Math.max(1.5, inPct)}%" data-tip="新输入 Input · ${fmtNum(conv.input)} (${inPct}%)"></span><span class="sc-seg cache" style="width:${Math.max(2, caPct)}%" data-tip="缓存复用 Cache Read · ${fmtNum(conv.cache)} (${caPct}%)"></span><span class="sc-seg out" style="width:${Math.max(1.5, outPct)}%" data-tip="生成输出 Output · ${fmtNum(conv.output)} (${outPct}%)"></span></div><div class="sc-legend"><span><i class="dot in"></i>新输入 ${fmtNum(conv.input)} (${inPct}%)</span><span><i class="dot cache"></i>缓存读取 ${fmtNum(conv.cache)} (${caPct}%)</span><span><i class="dot out"></i>生成输出 ${fmtNum(conv.output)} (${outPct}%)</span></div></div><div class="session-split"><div class="session-panel"><div class="sp-title">${uiIcon('orbit', 14)} <span>本场模型协同</span></div><div class="sp-list">${models.map((m) => `<div class="sp-model-row">${renderModelLogo(m.model, 24, true)}<span class="sp-m-name">${escapeHtml(m.displayName || m.model)}</span><span class="sp-m-val">${fmtNum(m.fresh)} · ${m.calls}轮 <b>${m.sharePct}%</b></span></div>`).join('')}</div></div><div class="session-panel"><div class="sp-title">${uiIcon('terminal', 14)} <span>本场工具足迹 (${Number(conv.toolsTotal || 0).toLocaleString()} 次)</span></div><div class="sp-list">${tools.length ? tools.map((t) => `<div class="sp-tool-row"><span class="sp-t-lbl">${escapeHtml(t.label)}</span><div class="sp-t-track"><div class="sp-t-fill" style="width:${Math.max(8, Math.round((Number(t.count || 0) / maxToolCnt) * 100))}%"></div></div><span class="sp-t-cnt">${Number(t.count || 0).toLocaleString()}</span></div>`).join('') : '<div class="muted">纯对话推演，无工具调用</div>'}</div></div></div><div class="session-foot"><span class="sec-chip">${uiIcon('fileCode', 11)} 触达独立文件 ${conv.filesCount || 0} 个</span><span class="sec-chip">${uiIcon('chat', 11)} 用户指令 ${conv.userPrompts || 0} 问</span>${conv.subConvsCount ? `<span class="sec-chip">含 ${conv.subConvsCount} 个子代理 (+${fmtNum(conv.subFresh || 0)})</span>` : ''}<span class="sec-chip">${uiIcon('shieldAlert', 11)} 异常恢复 ${conv.errorEvents || 0} 次</span></div></div></div>`;
}

export function getFilteredCmdkConvs(data, query = '') {
  const idxList = Array.isArray(data?.convIndex) && data.convIndex.length ? data.convIndex : Object.values(data?.convDetails || {});
  const details = [...idxList].sort((a, b) => Number(b.fresh || 0) - Number(a.fresh || 0));
  const q = String(query || '').trim().toLowerCase();
  if (!q) return details.slice(0, 12);
  return details
    .filter((c) => {
      const hay = `${c.title || ''} ${c.workspace || ''} ${c.firstDate || ''} ${c.lastDate || ''} ${c.topModel || ''}`.toLowerCase();
      return hay.includes(q);
    })
    .slice(0, 12);
}

export function renderCmdkResultRows(items, activeIdx, query, { fmtNum, escapeHtml, revealed = false }) {
  const clampedIdx = items.length ? Math.max(0, Math.min(items.length - 1, Number(activeIdx || 0))) : 0;
  return items.length
    ? items
        .map(
          (c, idx) => `<button type="button" class="cmdk-item ${idx === clampedIdx ? 'is-active' : ''}" data-cmdk-conv="${escapeHtml(c.id)}">${renderModelLogo(c.topModel, 24, true)}<div class="cmdk-item-main"><div class="cmdk-item-title">${escapeHtml(revealed ? c.title : `保密历史战局 #${idx + 1}`)}</div><div class="cmdk-item-meta"><span>${escapeHtml(revealed ? (c.workspace || '默认工作区') : '保密工作区')}</span><span>· ${escapeHtml(c.lastDate || c.firstDate || '')}</span><span>· 峰值窗 ${fmtNum(c.maxCtx || 0)}</span></div></div><div class="cmdk-item-right"><strong>${fmtNum(c.fresh)}</strong><span>${Number(c.calls || 0).toLocaleString()} 轮</span></div></button>`
        )
        .join('')
    : `<div class="empty-mini">未找到匹配「${escapeHtml(query || '')}」的历史战局</div>`;
}

export function renderCommandPaletteModal(data, query, activeIdx, { fmtNum, escapeHtml, revealed = false }) {
  const items = getFilteredCmdkConvs(data, query);
  const quickSections = [
    ['kpi-bar', '核心总览'],
    ['sec-heatmap', '能量热力图'],
    ['sec-insights', '洞察参照'],
    ['sec-arsenal', '武器库'],
    ['sec-engineering', '史诗战局'],
    ['sec-autonomy', '自主续航'],
    ['sec-live', '实时曲线'],
    ['sec-medals', '成就殿堂'],
    ['sec-rhythm', '作息模型'],
  ];

  return `<div class="modal-backdrop cmdk-backdrop" id="cmdk-backdrop"><div class="modal-dialog cmdk-dialog" role="dialog" aria-modal="true" aria-label="快速搜索战局"><div class="cmdk-search-bar">${uiIcon('search', 16)}<input type="text" id="cmdk-input" class="cmdk-input" value="${escapeHtml(query)}" placeholder="${revealed ? '搜索战局标题、工作区、日期或任务类型…' : '输入关键词搜索（结果默认已隐私脱敏）…'}" autocomplete="off" />${renderEyeBtn('modal-cmdk', revealed, '战局标题与工作区')}<kbd class="cmdk-kbd">ESC</kbd><button type="button" class="btn ghost icon-btn" id="btn-cmdk-close" title="关闭">${uiIcon('close', 14)}</button></div>${!query ? `<div class="cmdk-jumps"><span class="cmdk-jump-lbl">快速直达</span>${quickSections.map(([id, lbl]) => `<button type="button" class="cmdk-jump-pill" data-cmdk-sec="${id}">${escapeHtml(lbl)}</button>`).join('')}</div>` : ''}<div class="cmdk-results" id="cmdk-results">${renderCmdkResultRows(items, activeIdx, query, { fmtNum, escapeHtml, revealed })}</div><div class="cmdk-foot"><span><kbd>↑</kbd> <kbd>↓</kbd> 切换</span><span><kbd>Enter</kbd> 打开单场透视</span><span><kbd>Ctrl+K</kbd> 随时唤起</span></div></div></div>`;
}

export function renderConvTagModal(data, convId, { escapeHtml, revealed = false }) {
  if (!convId) return '';
  const idxPool = Array.isArray(data.convIndex) && data.convIndex.length ? data.convIndex : Object.values(data.convDetails || {});
  const conv = data.convDetails?.[convId] || idxPool.find((c) => c.id === convId) || (data.topConvs || []).find((c) => c.id === convId);
  if (!conv) return '';
  const catalog = Array.isArray(data.domainCatalog) ? data.domainCatalog : [];
  const curKey = conv.workDomainKey || '';
  const idxPos = idxPool.findIndex((c) => c.id === convId);
  const dispName = revealed ? (conv.title || convId) : `保密对话${idxPos >= 0 ? ` #${idxPos + 1}` : ''}`;
  const customVal = curKey.startsWith('custom:') ? conv.workDomainLabel || '' : '';
  const techLine = (conv.workTechTags || []).join(' · ') || '对话行为特征';
  const confLine = conv.workConfidenceNote || '自动识别';
  return `<div class="modal-backdrop" id="conv-tag-backdrop"><div class="modal-dialog tag-dialog" role="dialog" aria-modal="true" aria-label="调整单场对话实作领域"><div class="modal-head"><div><div class="modal-title">${uiIcon('tag', 15)} <span>单场对话领域</span> <span class="sec-chip">${escapeHtml(dispName)}</span></div><div class="modal-sub">${escapeHtml(confLine)} · ${escapeHtml(techLine)} · 仅改本场（0 额度）</div></div><button type="button" class="btn ghost icon-btn" id="btn-conv-tag-close" title="关闭">${uiIcon('close', 14)}</button></div><div class="dom-pick-grid">${catalog.map((c) => `<button type="button" class="dom-pick-pill ${curKey === c.key ? 'active' : ''}" data-set-conv-dom="${escapeHtml(c.key)}" title="${escapeHtml(c.desc || '')}"><i style="background:${escapeHtml(c.color || '#3de066')}"></i><span>${escapeHtml(c.label)}</span></button>`).join('')}</div><div class="dom-custom-row"><input type="text" id="conv-tag-custom" class="dom-custom-input" maxlength="600" value="${escapeHtml(customVal)}" placeholder="自定义领域（或粘贴 {&quot;保密对话 #1&quot;:&quot;分类&quot;} 批量覆盖）" /><button type="button" class="btn primary" id="btn-conv-tag-save">保存</button><button type="button" class="btn subtle" id="btn-conv-tag-reset">恢复自动</button></div><div class="dom-custom-row"><button type="button" class="btn subtle" id="btn-conv-batch-copy" title="复制 Top 对话纯行为指纹给当前对话 AI，一次性输出 JSON 后粘贴上方保存">${uiIcon('copy', 12)} 复制 Top 对话脱敏指纹（供 AI 批量归类）</button></div></div></div>`;
}

export function buildMarkdownReport(data, fmtNum) {
  const s = data.summary || {};
  const peak = data.peakDay || {};
  const chrono = data.chronotype || {};
  const fin = data.finops || {};
  const ch = data.contextHealth || {};
  const auto = data.autonomy || {};
  const pp = data.promptPhrases || {};
  const mom = data.momentum || {};
  const models = (data.models || []).slice(0, 5);
  const files = (data.hotFiles || []).slice(0, 5);
  const convs = (data.topConvs || []).slice(0, 5);
  const topRules = (pp.rules || []).slice(0, 5);
  const topRule0 = topRules[0];
  const ai = data.aiPhrases || {};
  const aiTop3 = (ai.rules || []).slice(0, 3);
  const winDays = Number(data.windowDays || 0);
  const winLbl = winDays === 7 ? '近 7 天' : winDays === 30 ? '近 30 天' : '全周期';
  const unlocked = (data.achievements || []).filter((b) => b.unlocked);
  const topBadges = [...unlocked].sort((a, b) => Number(b.level || 0) - Number(a.level || 0) || Number(b.pct || 0) - Number(a.pct || 0)).slice(0, 5);

  const deltaTxt =
    mom.freshDeltaPct !== null && mom.freshDeltaPct !== undefined
      ? `${mom.freshDeltaPct >= 0 ? '+' : ''}${mom.freshDeltaPct}%`
      : '—';

  return [
    `# Antigravity AI 工程战绩报告 [${winLbl}] (${data.firstDate || ''} ~ ${data.lastDate || ''})`,
    ``,
    `## 核心战力总览`,
    `- **统计范围**：${winLbl} · 活跃 ${s.activeDays || 0} 天（当前连击 ${s.currentStreak || 0} 天 / 历史最长 ${s.longestStreak || 0} 天）`,
    `- **交互规模**：${(s.totalCalls || 0).toLocaleString()} 轮 · 主对话 ${s.mainConvs || 0} 场 + 子代理 ${s.subConvs || 0} 个`,
    `- **算力吞吐**：净消耗 ${fmtNum(s.totalFresh)} · 生成输出 ${fmtNum(s.totalOutput)}（缓存命中 ${s.cacheHitRate || 0}% · 总吞吐 ${fmtNum(s.totalProcessed)}）`,
    `- **工程落盘**：源码编辑写入 ${(data.tools?.writes || 0).toLocaleString()} 次 · 编辑一次命中率 ${data.leverage?.editHitRate ?? 100}% · 触达独立文件 ${(data.summary?.uniqueFilesCount || 0).toLocaleString()} 个`,
    `- **近 7 日动量**：${deltaTxt}（作息人格：${chrono.title || ''}）`,
    `- **巅峰单日**：${peak.date || '—'} · 净耗 ${fmtNum(peak.fresh || 0)} · ${(peak.calls || 0).toLocaleString()} 次交互`,
    ``,
    `## 单指令自主续航 & 高频指令词`,
    `- **纯活跃自主续航**：实测 ${(auto.totalRuns || 0).toLocaleString()} 次推进 · P50 ${auto.p50Min || 0}m / P90 ${auto.p90Min || 0}m / **最长 ${auto.maxMin || 0}m**（≥5m 深潜 ${auto.longRunsCount || 0} 次 · 并发峰值 ${auto.maxParallelTools || 1} 工具/步）`,
    topRule0 ? `- **#1 高频指令词**：\`${topRule0.label}\`（发送 ${topRule0.count} 次 · 均撬动 ${topRule0.avgMin}m / ${topRule0.avgTools} 工具）` : `- **高频指令词**：暂无统计`,
    aiTop3.length ? `- **Gemini 回复高频词**：共 ${(ai.totalReplies || 0).toLocaleString()} 条回复（均 ${ai.avgChars || 0} 字 · ${ai.boldPct || 0}% 爱加粗）· Top 3：${aiTop3.map((r) => `\`${r.label}\`(${r.pct}%)`).join('、')}` : `- **Gemini 回复高频词**：暂无统计`,
    ...topRules.map((r, i) => `  ${i + 1}. **${r.label}**：${r.count} 次 (${r.pct}%) · 均 ${r.avgMin}m / ${r.avgTools} 工具`),
    ``,
    `## 上下文体检 & API 参照`,
    `- **单场峰值上下文**：${fmtNum(ch.maxCtx || 0)}（P90 ${fmtNum(ch.p90PeakCtx || 0)} · 自动压缩 ${ch.totalCheckpoints || 0} 次 · 500K+ 会话 ${ch.heavyConvsCount || 0} 场）`,
    `- **同级 API 等效参照**：无缓存原价参照 $${fin.totalWithoutCacheUsd || 0} → 缓存后等效 $${fin.totalActualUsd || 0}（**缓存抵扣 $${fin.totalSavedUsd || 0} / -${fin.savedPct || 0}%**）`,
    ``,
    `## 主力模型舰队 Top 5`,
    ...models.map((m, i) => `${i + 1}. **${m.displayName || m.model}**：占比 ${m.sharePct}% · 净耗 ${fmtNum(m.fresh)} · 缓存 ${m.cacheHitRate}% · ${(m.calls || 0).toLocaleString()} 轮`),
    ``,
    `## 高频热点源码 Top 5`,
    ...files.map((f, i) => `${i + 1}. \`${f.name}\` (${f.lang})：${f.total} 次（读 ${f.reads} / 改 ${f.writes}）`),
    ``,
    `## 史诗级战局 Top 5`,
    ...convs.map((c, i) => `${i + 1}. **${c.title}** (${c.workspace || '默认工作区'})：净耗 ${fmtNum(c.fresh)} · ${(c.calls || 0).toLocaleString()} 轮`),
    ``,
    `## 荣耀勋章 Top 5（已解锁 ${unlocked.length}/${(data.achievements || []).length} 枚）`,
    ...topBadges.map((b, i) => `${i + 1}. **${b.title}** — Lv.${b.level} ${b.tier}（${b.cur}${b.unit}）`),
  ].join('\n');
}
