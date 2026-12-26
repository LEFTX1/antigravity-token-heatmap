// Deep Insights Lab (#87, #88, #90, #91):
// Project Ledger, Autonomy, Context Health, Bilingual Phrase & AI Style DNA, and Hot Files.
import { uiIcon, renderModelLogo } from '../visual/icons.js';
import { escapeHtml, fmtNum, fmtMoney, isModuleRevealed } from '../utils/format.js';

const TABS = [
  ['projects', '项目账本'],
  ['autonomy', '自主续航'],
  ['context', '上下文健康'],
  ['phrases', '词频风格'],
  ['files', '热点源码'],
];

function renderProjectsTab(data, state) {
  const rows = Array.isArray(data.projects) ? data.projects : [];
  const rev = isModuleRevealed(state, 'sec-deep-insights');
  if (!rows.length) return '<div class="empty-mini">暂无项目工作区数据</div>';
  return `
    <div class="di-table-wrap">
      <table class="di-table">
        <thead><tr><th>工作区 / 项目</th><th>占比</th><th>净耗 Token</th><th>写入</th><th>缓存命中</th><th>等效估算</th><th>主力模型</th></tr></thead>
        <tbody>
          ${rows.map((p, i) => `<tr>
            <td><strong>${escapeHtml(rev ? p.name : `保密项目 #${i + 1}`)}</strong><small>${p.convs} 场 · ${p.calls} 轮</small></td>
            <td><div class="di-inline-bar"><span style="width:${Math.max(4, Number(p.pct || 0))}%"></span></div><b>${p.pct || 0}%</b></td>
            <td>${fmtNum(p.fresh)}</td>
            <td>${Number(p.writes || 0).toLocaleString()}</td>
            <td>${p.cacheHitRate ?? 0}%</td>
            <td>${fmtMoney(p.estUsd || 0, state.currency, state.cnyRate)}</td>
            <td>${p.topModel ? `<span class="di-m-chip">${renderModelLogo(p.topModel, 16, false)} ${escapeHtml(p.topModel)}</span>` : '—'}</td>
          </tr>`).join('')}
        </tbody>
      </table>
    </div>`;
}

function renderAutonomyTab(data) {
  const auto = data.autonomy || {};
  const pe = auto.promptEfficiency || {};
  const buckets = Array.isArray(auto.buckets) ? auto.buckets : [];
  return `
    <div class="di-stat-strip">
      <div class="di-stat-card"><span>总自主轮次</span><strong>${Number(auto.totalRuns || 0).toLocaleString()}</strong></div>
      <div class="di-stat-card"><span>P50 中位续航</span><strong>${auto.p50Min || 0} 分</strong></div>
      <div class="di-stat-card"><span>P90 高强度</span><strong>${auto.p90Min || 0} 分</strong></div>
      <div class="di-stat-card"><span>最长单指令</span><strong>${auto.maxMin || data.leverage?.longestAutoMin || 0} 分</strong></div>
      <div class="di-stat-card"><span>并发工具峰</span><strong>${auto.maxParallelTools || 0} 路</strong></div>
      <div class="di-stat-card"><span>多工具步数</span><strong>${Number(auto.multiToolSteps || 0).toLocaleString()}</strong></div>
    </div>
    ${buckets.length ? `<div class="di-month-bars">${buckets.map((b) => `<div class="di-m-row"><span class="di-m-lbl">${escapeHtml(b.label || '')}</span><div class="di-m-track"><div class="di-m-fill" style="width:${Math.max(3, Number(b.pct || 0))}%"></div></div><span class="di-m-val">${b.count || 0} 次 <small>${b.pct || 0}%</small></span></div>`).join('')}</div>` : ''}
    <div class="di-note">短指令均值 ${pe.shortAvgMin || 0} 分 · 详尽指令均值 ${pe.detailedAvgMin || 0} 分（已物理隔离原始指令正文与单次跑批明细保护隐私）</div>`;
}

function renderContextTab(data, state) {
  const ch = data.contextHealth || {};
  const rev = isModuleRevealed(state, 'sec-deep-insights');
  const buckets = Array.isArray(ch.buckets) ? ch.buckets : [];
  const errCats = Array.isArray(ch.errorCats) ? ch.errorCats : [];
  const topConvs = Array.isArray(ch.topConvs) ? ch.topConvs : [];
  return `
    <div class="di-stat-strip">
      <div class="di-stat-card"><span>单场峰值窗</span><strong>${fmtNum(ch.maxCtx || 0)}</strong></div>
      <div class="di-stat-card"><span>P90 峰值窗</span><strong>${fmtNum(ch.p90PeakCtx || 0)}</strong></div>
      <div class="di-stat-card"><span>平均峰值窗</span><strong>${fmtNum(ch.avgPeakCtx || 0)}</strong></div>
      <div class="di-stat-card"><span>自动压缩次数</span><strong>${Number(ch.totalCheckpoints || 0).toLocaleString()}</strong></div>
      <div class="di-stat-card"><span>异常恢复事件</span><strong>${Number(ch.errorTotal || 0).toLocaleString()}</strong></div>
    </div>
    <div class="di-audit-grid">
      <div class="di-panel">
        <div class="di-panel-head"><strong>窗口分布</strong></div>
        <div class="di-month-bars">${buckets.map((b) => `<div class="di-m-row"><span class="di-m-lbl">${escapeHtml(b.label)}</span><div class="di-m-track"><div class="di-m-fill sky" style="width:${Math.max(3, Number(b.pct || 0))}%"></div></div><span class="di-m-val">${b.count} 场 <small>${b.pct}%</small></span></div>`).join('')}</div>
      </div>
      <div class="di-panel">
        <div class="di-panel-head"><strong>极限重窗榜 Top 6</strong></div>
        <div class="di-list">${topConvs.slice(0, 6).map((c, i) => `<button type="button" class="di-list-row is-clickable" data-conv-id="${escapeHtml(c.id)}"><span class="di-rank">#${i + 1}</span><span class="di-grow">${escapeHtml(rev ? c.title : `保密重窗 #${i + 1}`)}</span><span class="sec-chip accent">${fmtNum(c.maxCtx)}</span></button>`).join('') || '<div class="empty-mini">暂无重窗记录</div>'}</div>
      </div>
    </div>
    ${errCats.length ? `<div class="di-chip-row">${errCats.map((e) => `<span class="sec-chip">${escapeHtml(e.label)} <b>${e.count}</b> (${e.pct}%)</span>`).join('')}</div>` : ''}`;
}

function renderPhrasesTab(data) {
  const pp = data.promptPhrases || {};
  const ap = data.aiPhrases || {};
  const uRules = Array.isArray(pp.rules) ? pp.rules.slice(0, 10) : [];
  const aRules = Array.isArray(ap.rules) ? ap.rules.slice(0, 10) : [];
  const style = ap.style || {};
  return `
    <div class="di-stat-strip">
      <div class="di-stat-card"><span>AI 回复总数</span><strong>${Number(ap.totalReplies || 0).toLocaleString()}</strong></div>
      <div class="di-stat-card"><span>爱加粗率</span><strong>${style.boldRate ?? 0}%</strong></div>
      <div class="di-stat-card"><span>画表格率</span><strong>${style.tableRate ?? 0}%</strong></div>
      <div class="di-stat-card"><span>贴代码率</span><strong>${style.codeRate ?? 0}%</strong></div>
      <div class="di-stat-card"><span>道歉率</span><strong>${style.apologyRate ?? 0}%</strong></div>
    </div>
    <div class="di-audit-grid">
      <div class="di-panel">
        <div class="di-panel-head"><strong>我的高频指令词</strong><span class="sec-chip">${Number(pp.totalPrompts || 0).toLocaleString()} 问</span></div>
        <div class="di-month-bars">${uRules.map((r) => `<div class="di-m-row"><span class="di-m-lbl">${escapeHtml(r.label)}</span><div class="di-m-track"><div class="di-m-fill" style="width:${Math.max(3, Number(r.rate || r.pct || 0))}%"></div></div><span class="di-m-val">${r.hits || r.count || 0}</span></div>`).join('') || '<div class="empty-mini">暂无统计</div>'}</div>
      </div>
      <div class="di-panel">
        <div class="di-panel-head"><strong>AI 回复高频词</strong></div>
        <div class="di-month-bars">${aRules.map((r) => `<div class="di-m-row"><span class="di-m-lbl">${escapeHtml(r.label)}</span><div class="di-m-track"><div class="di-m-fill purple" style="width:${Math.max(3, Number(r.rate || r.pct || 0))}%"></div></div><span class="di-m-val">${r.hits || r.count || 0}</span></div>`).join('') || '<div class="empty-mini">暂无统计</div>'}</div>
      </div>
    </div>`;
}

function renderFilesTab(data, state) {
  const files = Array.isArray(data.hotFiles) ? data.hotFiles : [];
  const rev = isModuleRevealed(state, 'sec-deep-insights');
  if (!files.length) return '<div class="empty-mini">暂无热点源码记录</div>';
  const maxTot = Math.max(1, ...files.map((f) => Number(f.total || 0)));
  return `<div class="di-list">${files.slice(0, 12).map((f, i) => {
    const pct = Math.max(6, Math.round((Number(f.total || 0) / maxTot) * 100));
    return `<div class="di-file-row">
      <span class="di-rank">#${i + 1}</span>
      <span class="di-lang-dot" style="background:${escapeHtml(f.color || '#64748b')}"></span>
      <div class="di-file-main">
        <div class="di-file-top"><strong>${escapeHtml(rev ? f.name : `源码文件 #${i + 1}`)}</strong><small>${escapeHtml(rev ? f.folder || '' : '保密目录')}</small></div>
        <div class="di-m-track"><div class="di-m-fill" style="width:${pct}%;background:${escapeHtml(f.color || 'var(--accent)')}"></div></div>
      </div>
      <span class="sec-chip">${f.reads}读 / ${f.writes}写</span>
    </div>`;
  }).join('')}</div>`;
}

export function renderDeepInsightsSection(data, { state }) {
  const activeTab = TABS.some(([k]) => k === state.insightTab) ? state.insightTab : 'projects';
  const rev = isModuleRevealed(state, 'sec-deep-insights');
  let body = '';
  if (activeTab === 'autonomy') body = renderAutonomyTab(data, state);
  else if (activeTab === 'context') body = renderContextTab(data, state);
  else if (activeTab === 'phrases') body = renderPhrasesTab(data);
  else if (activeTab === 'files') body = renderFilesTab(data, state);
  else body = renderProjectsTab(data, state);

  return `<section class="surface" id="sec-deep-insights" data-mod-id="sec-deep-insights">
    <div class="section-head">
      <div class="sec-title-line">
        <h2 class="section-title">${uiIcon('activity', 16)} <span>深度洞察与账本</span></h2>
        <button type="button" class="eye-toggle-btn ${rev ? 'is-revealed' : ''}" data-eye-mod="sec-deep-insights" aria-pressed="${rev ? 'true' : 'false'}" title="${rev ? '点击遮蔽项目名与文件名' : '点击显示真实项目与文件名'}">${uiIcon(rev ? 'eye' : 'eyeOff', 13)}</button>
      </div>
      <div class="head-controls">
        <div class="range-switch" data-seg-id="insight-tab" role="tablist" aria-label="深度洞察标签页">
          ${TABS.map(([k, lbl]) => `<button type="button" class="range-btn ${activeTab === k ? 'active' : ''}" role="tab" aria-selected="${activeTab === k ? 'true' : 'false'}" data-insight-tab="${k}">${escapeHtml(lbl)}</button>`).join('')}
        </div>
      </div>
    </div>
    <div class="di-body">${body}</div>
  </section>`;
}
