// Factual Engineering Telemetry Modules:
// 1. Context Window Depth, Heavy Sessions & Error Decomposition (100% measured, zero heuristic guessing)
// 2. Model-Tiered FinOps Ledger & 7-Day Rolling Momentum Comparison
// 3. Toolchain / MCP Ecosystem / Shell Stack + Hot Source Files Top-8

import { uiIcon, renderModelLogo } from './icons.js';
import { renderRichLangIcon } from './illustrations.js';

const CTX_BUCKET_COLORS = {
  lt64k: '#38bdf8',
  b64_200k: '#3de066',
  b200_500k: '#a855f7',
  gte500k: '#f472b6',
};

const ERR_CAT_COLORS = {
  api_net: '#94a3b8',
  edit_match: '#fb923c',
  state_arg: '#818cf8',
  file_missing: '#f472b6',
};

export function renderInsightsFinopsSection(data, state, { fmtNum, escapeHtml }) {
  const ch = data.contextHealth || {};
  const lev = data.leverage || {};
  const buckets = Array.isArray(ch.buckets) ? ch.buckets : [];
  const errCats = Array.isArray(ch.errorCats) ? ch.errorCats : [];
  const topCtxConvs = Array.isArray(ch.topConvs) ? ch.topConvs : [];
  const mom = data.momentum || {};
  const finops = data.finops || {};
  const finModels = Array.isArray(finops.byModel) ? finops.byModel : [];
  const finTab = state.finopsTab === 'momentum' ? 'momentum' : 'finops';

  const fd = mom.freshDeltaPct;
  const momBadgeHtml =
    fd !== null && fd !== undefined
      ? `<span class="sec-chip ${fd >= 0 ? 'accent' : ''}" title="近 7 天净耗算力较前 7 天变化">${fd >= 0 ? '↗' : '↘'} 近7日 ${fd >= 0 ? '+' : ''}${fd}%</span>`
      : `<span class="sec-chip">近7日 ${mom.cur7ActiveDays || 0} 天活跃</span>`;

  const maxTopCtx = Math.max(1, ...topCtxConvs.map((c) => Number(c.maxCtx || 0)));

  let rightBodyHtml = '';
  if (finTab === 'momentum') {
    const rows = [
      ['全新净耗', fmtNum(mom.cur7Fresh), fmtNum(mom.prev7Fresh), mom.freshDeltaPct, '#3de066', '近 7 天新输入+生成输出 vs 前 7 天'],
      ['生成输出', fmtNum(mom.cur7Output), fmtNum(mom.prev7Output), mom.outputDeltaPct, '#10b981', '近 7 天 AI 生成 Output Tokens 对比'],
      ['交互轮次', `${Number(mom.cur7Calls || 0).toLocaleString()} 次`, `${Number(mom.prev7Calls || 0).toLocaleString()} 次`, mom.callsDeltaPct, '#38bdf8', '近 7 天大模型请求轮次对比'],
      ['工具调用', `${Number(mom.cur7Tools || 0).toLocaleString()} 次`, `${Number(mom.prev7Tools || 0).toLocaleString()} 次`, mom.toolsDeltaPct, '#818cf8', '近 7 天端到端工具自动化调用对比'],
      ['深度思考', `${Number(mom.cur7Thinking || 0).toLocaleString()} 次`, `${Number(mom.prev7Thinking || 0).toLocaleString()} 次`, mom.thinkingDeltaPct, '#c084fc', '近 7 天触发深度推理次数对比'],
    ];
    rightBodyHtml = `
      <div class="mom-summary-row">
        <div class="finops-stat">
          <div class="finops-k">近 7 天活跃</div>
          <div class="finops-v accent">${mom.cur7ActiveDays || 0} <small>/ 7 天</small></div>
        </div>
        <div class="finops-stat">
          <div class="finops-k">前 7 天活跃</div>
          <div class="finops-v">${mom.prev7ActiveDays || 0} <small>/ 7 天</small></div>
        </div>
        <div class="finops-stat">
          <div class="finops-k">7 日日均净耗</div>
          <div class="finops-v sky">${fmtNum(Math.round(Number(mom.cur7Fresh || 0) / Math.max(1, Number(mom.cur7ActiveDays || 1))))}</div>
        </div>
      </div>
      <div class="mom-list">
        ${rows
          .map(([lbl, curV, prevV, dPct, col, tip]) => {
            const dTxt = dPct === null || dPct === undefined ? '—' : `${dPct >= 0 ? '+' : ''}${dPct}%`;
            const dCls = dPct === null || dPct === undefined ? '' : dPct >= 0 ? 'up' : 'down';
            return `<div class="mom-row" data-tip="${escapeHtml(tip)}" data-tip-color="${col}">
              <span class="mom-lbl"><i style="background:${col}"></i><strong>${lbl}</strong></span>
              <span class="mom-vals"><b>${escapeHtml(curV)}</b><small>vs ${escapeHtml(prevV)}</small></span>
              <span class="kpi-delta ${dCls}">${dTxt}</span>
            </div>`;
          })
          .join('')}
      </div>
      <div class="finops-note">统计窗口以最后活跃日为锚点，精确对比最近 7 个自然日与前 7 个自然日</div>`;
  } else {
    const maxAct = Math.max(0.1, ...finModels.map((m) => Number(m.actualUsd || 0)));
    rightBodyHtml = `
      <div class="finops-grid">
        <div class="finops-stat" data-tip="按公开同级 API 计价模拟（计入 Prompt 缓存折扣后的等效消耗）" data-tip-color="#38bdf8">
          <div class="finops-k">API 等效净额</div>
          <div class="finops-v sky">$${Number(finops.totalActualUsd || 0).toLocaleString()}</div>
        </div>
        <div class="finops-stat" data-tip="依靠上下文前缀缓存复用抵扣的模拟 API 费用" data-tip-color="#3de066">
          <div class="finops-k">缓存等效省费</div>
          <div class="finops-v accent">$${Number(finops.totalSavedUsd || 0).toLocaleString()}</div>
        </div>
        <div class="finops-stat" data-tip="无缓存重算时的模拟 API 原价估值" data-tip-color="#94a3b8">
          <div class="finops-k">无缓存原价参照</div>
          <div class="finops-v">$${Number(finops.totalWithoutCacheUsd || 0).toLocaleString()}</div>
        </div>
        <div class="finops-stat" data-tip="全部模型加权综合缓存省费比例 (${finops.savedPct || 0}%)" data-tip-color="#fbbf24">
          <div class="finops-k">缓存节省比 / 日均</div>
          <div class="finops-v gold">${finops.savedPct || 0}% <small>· $${finops.avgDailyUsd || 0}/d</small></div>
        </div>
      </div>
      <div class="finops-list">
        ${finModels
          .slice(0, 7)
          .map((m) => {
            const wo = Number(m.withoutCacheUsd || 0);
            const act = Number(m.actualUsd || 0);
            const sav = Number(m.savedUsd || 0);
            const barW = Math.max(4, Math.round(Math.pow(act / maxAct, 0.55) * 100));
            const rates = m.rates || {};
            const tip = `${m.displayName || m.model} · 等效 $${act} (占 ${m.sharePct}%) · 缓存抵扣 $${sav} (-${m.savedPct}%) · 参照价 In $${rates.in}/M · Cache $${rates.cache}/M · Out $${rates.out}/M`;
            return `<div class="finops-row" data-tip="${escapeHtml(tip)}" data-tip-color="#38bdf8">
              ${renderModelLogo(m.model, 26, true)}
              <div class="finops-main">
                <div class="finops-row-top">
                  <span class="finops-name">${escapeHtml(m.displayName || m.model)}</span>
                  <span class="finops-nums">
                    <strong>$${act}</strong>
                    <span class="finops-save-tag">缓存省 $${sav}</span>
                  </span>
                </div>
                <div class="finops-bar-bg">
                  <div class="finops-bar-act" style="width:${barW}%"></div>
                </div>
              </div>
            </div>`;
          })
          .join('')}
      </div>
      <div class="finops-note">按同级 API 公开单价模拟折算工作量（仅作参照，非 Antigravity 实际计费）· 悬停看 $/M 单价</div>`;
  }

  return `
    <section id="sec-insights" class="insights-grid">
      <section class="surface">
        <div class="section-head">
          <div class="sec-title-line">
            <h2 class="section-title">${uiIcon('activity', 16)} <span>上下文窗深度 & 稳定性</span></h2>
            <span class="sec-chip" title="统计口径覆盖主对话与派生子代理共 ${ch.totalNodes || 0} 个节点">${ch.totalNodes || 0} 节点</span>
          </div>
          ${momBadgeHtml}
        </div>

        <div class="ctx-stats-row">
          <div class="ctx-stat" data-tip="所有对话中单步吞入的最大上下文长度 (Input + Cache)">
            <div class="ctx-v">${fmtNum(ch.maxCtx || 0)}</div>
            <div class="ctx-k">最高单步上下文</div>
          </div>
          <div class="ctx-stat" data-tip="P90 高分位上下文峰值 ${fmtNum(ch.p90PeakCtx || 0)} · 全部均值 ${fmtNum(ch.avgPeakCtx || 0)}">
            <div class="ctx-v">${fmtNum(ch.p90PeakCtx || 0)}</div>
            <div class="ctx-k">P90 峰值窗长</div>
          </div>
          <div class="ctx-stat" data-tip="超长对话触发上下文自动压缩摘要 (CHECKPOINT) 的累计次数">
            <div class="ctx-v">${(ch.totalCheckpoints || 0).toLocaleString()}</div>
            <div class="ctx-k">自动压缩次数</div>
          </div>
          <div class="ctx-stat" data-tip="局部代码替换一次精准命中率（编辑成功次数占比）">
            <div class="ctx-v">${lev.editHitRate ?? 100}%</div>
            <div class="ctx-k">编辑一次命中</div>
          </div>
        </div>

        <div class="ctx-dist-wrap">
          <div class="ctx-bar">
            ${buckets
              .filter((b) => Number(b.count || 0) > 0)
              .map((b) => {
                const col = CTX_BUCKET_COLORS[b.key] || '#38bdf8';
                return `<span class="ctx-seg" style="width:${Math.max(3, Number(b.pct || 0))}%;background:${col}" data-tip="上下文规模 ${b.label} · ${b.count} 个节点 (${b.pct}%)" data-tip-color="${col}"></span>`;
              })
              .join('')}
          </div>
          <div class="ctx-legend">
            ${buckets
              .map((b) => {
                const col = CTX_BUCKET_COLORS[b.key] || '#38bdf8';
                return `<span class="ctx-leg-item"><i style="background:${col}"></i>${escapeHtml(b.label)} <b>${b.count}</b></span>`;
              })
              .join('')}
          </div>
        </div>

        <div class="ctx-heavy-box">
          <div class="ctx-sub-head">
            <span>极限上下文会话 Top 4</span>
            <small>点击可查看单场完整解剖</small>
          </div>
          <div class="ctx-heavy-list">
            ${topCtxConvs
              .slice(0, 4)
              .map((c) => {
                const w = Math.max(8, Math.round((Number(c.maxCtx || 0) / maxTopCtx) * 100));
                const canInspect = Boolean(c.id && data.convDetails?.[c.id]);
                return `<div class="ctx-heavy-row ${canInspect ? 'is-clickable' : ''}" ${
                  canInspect ? `data-conv-id="${escapeHtml(c.id)}" tabindex="0" role="button"` : ''
                } data-tip="${escapeHtml(c.title)} · 项目 ${escapeHtml(c.workspace || '通用')} · 峰值上下文 ${fmtNum(c.maxCtx)} · 压缩 ${c.checkpoints || 0} 次 · 净耗 ${fmtNum(c.fresh)}" data-tip-color="#38bdf8" data-tip-hint="${canInspect ? '点击透视本场对话' : ''}">
                  <div class="ctx-hr-top">
                    <span class="ctx-hr-title">${escapeHtml(c.title)}</span>
                    <span class="ctx-hr-val"><strong>${fmtNum(c.maxCtx)}</strong> <small>${c.checkpoints || 0}压</small></span>
                  </div>
                  <div class="ctx-hr-track"><div class="ctx-hr-fill" style="width:${w}%"></div></div>
                </div>`;
              })
              .join('')}
          </div>
        </div>

        <div class="err-strip">
          <span class="err-strip-lbl" title="区分为上游 API 网络断流与本地工具异常（工具一次干净通过率 ${lev.toolCleanRate ?? 100}%）">异常拆解 (${(ch.errorTotal || 0).toLocaleString()})</span>
          <div class="err-strip-chips">
            ${errCats
              .map((e) => {
                const col = ERR_CAT_COLORS[e.key] || '#94a3b8';
                return `<span class="err-chip" data-tip="${escapeHtml(e.label)} · ${e.count} 次 (${e.pct}%)" data-tip-color="${col}"><i style="background:${col}"></i>${escapeHtml(e.label)} <b>${e.count}</b></span>`;
              })
              .join('')}
          </div>
        </div>
      </section>

      <section class="surface">
        <div class="section-head">
          <div class="sec-title-line">
            <h2 class="section-title">${uiIcon(finTab === 'momentum' ? 'trend' : 'dollar', 16)} <span>${finTab === 'momentum' ? '近 7 日算力动量' : 'API 等效算力参考'}</span></h2>
          </div>
          <div class="range-switch" role="tablist" aria-label="参照与动量切换">
            <button type="button" class="range-btn icon-tab ${finTab === 'finops' ? 'active' : ''}" data-finops-tab="finops">${uiIcon('dollar', 11)} <span>API 参照</span></button>
            <button type="button" class="range-btn icon-tab ${finTab === 'momentum' ? 'active' : ''}" data-finops-tab="momentum">${uiIcon('trend', 11)} <span>7日对比</span></button>
          </div>
        </div>
        ${rightBodyHtml}
      </section>
    </section>
  `;
}

export function renderAutonomySection(data, state, { fmtNum, escapeHtml }) {
  const auto = data.autonomy || {};
  const pp = data.promptPhrases || {};
  const autoTab = state?.autonomyTab === 'phrases' ? 'phrases' : 'runs';
  const buckets = Array.isArray(auto.buckets) ? auto.buckets : [];
  const topRuns = Array.isArray(auto.topRuns) ? auto.topRuns : [];
  const rules = Array.isArray(pp.rules) ? pp.rules : [];
  const topExact = Array.isArray(pp.topExact) ? pp.topExact : [];
  const pcmp = auto.promptComparison || {};
  const shortP = pcmp.short || {};
  const detailP = pcmp.detailed || {};
  const maxRunMin = Math.max(1, ...topRuns.map((r) => Number(r.mins || 0)));

  const bucketColors = {
    lt1m: '#64748b',
    b1_5m: '#38bdf8',
    b5_15m: '#3de066',
    gte15m: '#a855f7',
  };

  if (!auto.totalRuns && !rules.length && !topExact.length) return '';

  let bodyHtml = '';
  if (autoTab === 'phrases') {
    const shownRules = rules.slice(0, 12);
    const maxRuleCnt = Math.max(1, ...shownRules.map((r) => Number(r.count || 0)));
    const topExact0 = topExact[0];
    const bestLev = [...rules].filter((r) => r.count >= 5).sort((a, b) => Number(b.avgTools || 0) - Number(a.avgTools || 0))[0];
    bodyHtml = `
      <div class="autonomy-split">
        <div class="autonomy-left">
          <div class="ctx-sub-head">
            <span>高频指令通配符统计</span>
            <small>支持 <code>*</code> 通配 · 共 ${(pp.totalPrompts || 0).toLocaleString()} 条指令</small>
          </div>
          <div class="phrase-list">
            ${shownRules
              .map((r) => {
                const w = Math.max(4, Math.round((Number(r.count || 0) / maxRuleCnt) * 100));
                const tip = `${r.label}（匹配 ${r.pattern}）· 发送 ${r.count} 次 (${r.pct}%) · 平均撬动 ${r.avgMin} 分钟 / ${r.avgTools} 次工具`;
                return `<div class="phrase-row ${r.isCustom ? 'is-custom' : ''}" data-tip="${escapeHtml(tip)}" data-tip-color="#38bdf8">
                  <div class="phrase-row-top">
                    <span class="phrase-lbl">${r.isCustom ? `<span class="phrase-badge-custom">自定义</span>` : ''}${escapeHtml(r.label)}</span>
                    <span class="phrase-meta">
                      <b>${Number(r.count || 0).toLocaleString()} 次</b>
                      <small>${r.pct}%</small>
                      <span class="phrase-lev">均 ${r.avgMin}m · ${r.avgTools}工具</span>
                      ${r.isCustom ? `<button type="button" class="phrase-del-btn" data-del-phrase="${escapeHtml(r.pattern)}" title="删除此通配符">×</button>` : ''}
                    </span>
                  </div>
                  <div class="phrase-bar-track"><div class="phrase-bar-fill" style="width:${w}%"></div></div>
                </div>`;
              })
              .join('')}
          </div>
          <div class="phrase-add-bar">
            <input type="text" id="custom-phrase-input" class="phrase-input" maxlength="24" placeholder="新增通配符如 重来* / 美化* / refactor*" autocomplete="off" />
            <button type="button" class="btn subtle phrase-add-btn" id="btn-add-phrase">+ 添加词规则</button>
          </div>
        </div>

        <div class="autonomy-right">
          <div class="ctx-sub-head">
            <span>高频纯短句口头禅 Top ${Math.min(18, topExact.length)}</span>
            <small>自动聚类 ≤12 字重复指令 · 悬停看平均撬动</small>
          </div>
          <div class="exact-cloud">
            ${
              topExact.length
                ? topExact
                    .slice(0, 18)
                    .map(
                      (ex, i) => `<span class="exact-pill ${i < 3 ? 'is-top' : ''}" data-tip="发送 ${ex.count} 次 · 发出后均活跃 ${ex.avgMin}m / ${ex.avgTools} 次工具" data-tip-color="#a855f7">
                        <span class="exact-txt">「${escapeHtml(ex.text)}」</span>
                        <b>×${ex.count}</b>
                      </span>`
                    )
                    .join('')
                : `<div class="empty-mini">当前时间窗暂无重复 ≥2 次的短口头禅</div>`
            }
          </div>
          ${
            topExact0 || bestLev
              ? `<div class="auto-takeaway">
                  <div class="auto-tk-title">指令习惯密码</div>
                  <p>${topExact0 ? `你最爱发的纯口头禅是 <b>「${escapeHtml(topExact0.text)}」×${topExact0.count}</b>，平均每发一次能继续撬动 <b>${topExact0.avgMin}m</b> 活跃推进（${topExact0.avgTools} 次工具）；` : ''}${bestLev ? `各类通配符中 <b>${escapeHtml(bestLev.label)}</b> 单次工具驱动最深，均达 <b>${bestLev.avgTools} 工具/次</b>（${bestLev.avgMin} 分钟）。` : ''}</p>
                </div>`
              : ''
          }
        </div>
      </div>`;
  } else {
    bodyHtml = `
      <div class="autonomy-split">
        <div class="autonomy-left">
          <div class="auto-stats-row">
            <div class="ctx-stat" data-tip="单条指令纯活跃连续执行最久时长（已剔除 >6m 休眠/等待空窗）">
              <div class="ctx-v accent">${auto.maxMin || 0}<small>m</small></div>
              <div class="ctx-k">最长纯活跃续航</div>
            </div>
            <div class="ctx-stat" data-tip="90% 分位单指令纯活跃执行时长">
              <div class="ctx-v sky">${auto.p90Min || 0}<small>m</small></div>
              <div class="ctx-k">P90 续航时长</div>
            </div>
            <div class="ctx-stat" data-tip="纯活跃连续运行 ≥ 5 分钟的中长程攻坚次数">
              <div class="ctx-v">${(auto.longRunsCount || 0).toLocaleString()}</div>
              <div class="ctx-k">≥5m 深潜推进</div>
            </div>
            <div class="ctx-stat" data-tip="纯活跃连续运行 ≥ 15 分钟的超长程无人值守次数">
              <div class="ctx-v purple">${(auto.deepRunsCount || 0).toLocaleString()}</div>
              <div class="ctx-k">≥15m 超长攻坚</div>
            </div>
          </div>

          <div class="ctx-dist-wrap">
            <div class="ctx-sub-head">
              <span>单指令纯活跃耗时分布（剔除 >6m 等待空洞）</span>
              <small>中位 P50 ${auto.p50Min || 0} 分钟 · 均值 ${auto.avgMin || 0} 分钟</small>
            </div>
            <div class="ctx-bar">
              ${buckets
                .filter((b) => Number(b.count || 0) > 0)
                .map((b) => {
                  const col = bucketColors[b.key] || '#38bdf8';
                  return `<span class="ctx-seg" style="width:${Math.max(3, Number(b.pct || 0))}%;background:${col}" data-tip="自主续航 ${b.label} · ${b.count.toLocaleString()} 次 (${b.pct}%)" data-tip-color="${col}"></span>`;
                })
                .join('')}
            </div>
            <div class="ctx-legend">
              ${buckets
                .map((b) => {
                  const col = bucketColors[b.key] || '#38bdf8';
                  return `<span class="ctx-leg-item"><i style="background:${col}"></i>${escapeHtml(b.label)} <b>${b.count.toLocaleString()}</b> <small>(${b.pct}%)</small></span>`;
                })
                .join('')}
            </div>
          </div>

          ${
            shortP.count && detailP.count
              ? `<div class="prompt-eff-bar" data-tip="对比干净短指令 (<30字) 与详述 Spec (≥100字) 激发的连续自主工具调用深度">
                  <div class="pe-item">
                    <span class="pe-tag">短指令 &lt;30字</span>
                    <strong>${shortP.avgMin}m · ${shortP.avgTools} 工具/次</strong>
                  </div>
                  <span class="pe-vs">vs</span>
                  <div class="pe-item is-detail">
                    <span class="pe-tag">详述 ≥100字</span>
                    <strong>${detailP.avgMin}m · ${detailP.avgTools} 工具/次</strong>
                  </div>
                </div>
                <div class="auto-takeaway">
                  <div class="auto-tk-title">续航效能诊断</div>
                  <p>详述指令平均调动工具比短指令多 <b>${Math.max(0, Math.round(((Number(detailP.avgTools || 0) / Math.max(0.1, Number(shortP.avgTools || 1))) - 1) * 100))}%</b>；共沉淀 <b>${(auto.longRunsCount || 0).toLocaleString()}</b> 次 ≥5m 纯活跃深潜（占 <b>${Math.round(((auto.longRunsCount || 0) / Math.max(1, auto.totalRuns)) * 1000) / 10}%</b>），单回合最高触发 <b>${auto.maxParallelTools || 1}</b> 个工具并发协同。</p>
                </div>`
              : ''
          }
          ${
            topExact.length
              ? `<button type="button" class="phrase-preview-bar" data-auto-tab="phrases" title="点击切换到「常用口头禅」查看通配符频次与撬动比">
                  <span class="ppb-lbl">口头禅速览</span>
                  <span class="ppb-tags">${topExact
                    .slice(0, 3)
                    .map((ex) => `<span>「${escapeHtml(ex.text)}」×${ex.count}</span>`)
                    .join(' · ')}</span>
                  <span class="ppb-go">通配符词频 →</span>
                </button>`
              : ''
          }
        </div>

        <div class="autonomy-right">
          <div class="ctx-sub-head">
            <span>最长纯活跃无人值守攻坚 Top 5</span>
            <small>显示触发指令 · 点击可查整场明细</small>
          </div>
          <div class="run-list">
            ${topRuns
              .slice(0, 5)
              .map((r, idx) => {
                const w = Math.max(8, Math.round((Number(r.mins || 0) / maxRunMin) * 100));
                const canInspect = Boolean(r.convId);
                const tip = `指令：「${r.prompt}」 · 所在会话：${r.title} · 纯活跃续航 ${r.mins} 分钟 · 驱动 ${r.tools} 次工具 · 净耗 ${fmtNum(r.fresh)}`;
                return `<div class="run-row ${canInspect ? 'is-clickable' : ''}" ${
                  canInspect ? `data-conv-id="${escapeHtml(r.convId)}" tabindex="0" role="button"` : ''
                } data-tip="${escapeHtml(tip)}" data-tip-color="#a855f7" data-tip-hint="点击查看所属对话解剖">
                  <div class="run-top">
                    <span class="run-prompt-wrap"><span class="hf-rank">#${idx + 1}</span><span class="run-prompt">「${escapeHtml(r.prompt)}」</span></span>
                    <span class="run-vals"><b>${r.mins}m</b><small>${r.tools}工具</small></span>
                  </div>
                  <div class="run-meta">${escapeHtml(r.title)}${r.date ? ` · ${escapeHtml(r.date.slice(5))}` : ''} · 净耗 ${fmtNum(r.fresh)}</div>
                  <div class="ctx-hr-track"><div class="run-fill" style="width:${w}%"></div></div>
                </div>`;
              })
              .join('')}
          </div>
        </div>
      </div>`;
  }

  return `
    <section id="sec-autonomy" class="surface">
      <div class="section-head">
        <div class="sec-title-line">
          <h2 class="section-title">${uiIcon('clock', 16)} <span>单指令自主续航与口头禅</span></h2>
          <span class="sec-chip" title="实测 ${auto.totalRuns.toLocaleString()} 次连续自主推进 · 采样 ${(pp.totalPrompts || 0).toLocaleString()} 条干净指令">实测 ${(auto.totalRuns || 0).toLocaleString()} 次推进 · 并发峰值 ${auto.maxParallelTools || 1}/步</span>
        </div>
        <div class="range-switch" role="tablist" aria-label="续航与口头禅切换">
          <button type="button" class="range-btn icon-tab ${autoTab === 'runs' ? 'active' : ''}" data-auto-tab="runs">${uiIcon('clock', 11)} <span>自主续航</span></button>
          <button type="button" class="range-btn icon-tab ${autoTab === 'phrases' ? 'active' : ''}" data-auto-tab="phrases">${uiIcon('chat', 11)} <span>常用口头禅</span></button>
        </div>
      </div>
      ${bodyHtml}
    </section>
  `;
}

export function renderArsenalSection(data, state, { fmtNum, escapeHtml }) {
  const tab = ['mcp', 'shell'].includes(state.arsenalTab) ? state.arsenalTab : 'actions';
  const projTab = state.projTab === 'projects' ? 'projects' : 'files';
  const actions = Array.isArray(data.actionBreakdown) ? data.actionBreakdown : [];
  const mcps = Array.isArray(data.mcpEcosystem) ? data.mcpEcosystem : [];
  const shells = Array.isArray(data.shellStack) ? data.shellStack : [];
  const hotFiles = Array.isArray(data.hotFiles) ? data.hotFiles : [];
  const projects = Array.isArray(data.projects) ? data.projects : [];

  let leftBodyHtml = '';
  if (tab === 'mcp') {
    if (!mcps.length) {
      leftBodyHtml = `<div class="empty-mini">暂无外部 MCP 插件调用记录</div>`;
    } else {
      const maxMcp = Math.max(1, ...mcps.map((m) => Number(m.calls || 0)));
      leftBodyHtml = `<div class="ars-list">${mcps
        .slice(0, 8)
        .map((m) => {
          const w = Math.max(6, Math.round((Number(m.calls || 0) / maxMcp) * 100));
          const subTxt = (m.topTools || []).map((t) => `${t.name}(${t.calls})`).join(' · ');
          return `<div class="ars-row" data-tip="MCP 服务 ${escapeHtml(m.server)} · 高频能力：${escapeHtml(subTxt || '—')}" data-tip-color="#c084fc">
            <div class="ars-top">
              <span class="ars-name">${uiIcon('plug', 13)} <strong>${escapeHtml(m.server)}</strong>${
                m.topTools?.[0] ? `<code class="ars-raw">${escapeHtml(m.topTools[0].name)}</code>` : ''
              }</span>
              <span class="ars-vals">${Number(m.calls || 0).toLocaleString()} 次 <b>${m.pct}%</b></span>
            </div>
            <div class="ars-track"><div class="ars-fill mcp" style="width:${w}%"></div></div>
          </div>`;
        })
        .join('')}</div>`;
    }
  } else if (tab === 'shell') {
    const maxSh = Math.max(1, ...shells.map((s) => Number(s.calls || 0)));
    leftBodyHtml = `<div class="ars-list">${shells
      .slice(0, 8)
      .map((s) => {
        const w = Math.max(6, Math.round((Number(s.calls || 0) / maxSh) * 100));
        return `<div class="ars-row" data-tip="终端运行时 ${escapeHtml(s.cmd)} · 累计驱动 ${Number(s.calls || 0).toLocaleString()} 次 (${s.pct}%)" data-tip-color="#38bdf8">
          <div class="ars-top">
            <span class="ars-name">${uiIcon('terminal', 13)} <code class="ars-cmd-pill">${escapeHtml(s.cmd)}</code></span>
            <span class="ars-vals">${Number(s.calls || 0).toLocaleString()} 次 <b>${s.pct}%</b></span>
          </div>
          <div class="ars-track"><div class="ars-fill cli" style="width:${w}%"></div></div>
        </div>`;
      })
      .join('')}</div>`;
  } else {
    const maxAct = Math.max(1, ...actions.map((a) => Number(a.count || 0)));
    leftBodyHtml = `<div class="ars-list">${actions
      .slice(0, 8)
      .map((a) => {
        const w = Math.max(5, Math.round((Number(a.count || 0) / maxAct) * 100));
        return `<div class="ars-row" data-tip="${escapeHtml(a.label)} · ${escapeHtml(a.desc || '')} · 累计 ${Number(a.count || 0).toLocaleString()} 次 (${a.pct}%)" data-tip-color="${escapeHtml(a.color || '#3de066')}">
          <div class="ars-top">
            <span class="ars-name"><i class="act-dot" style="background:${escapeHtml(a.color || '#3de066')}"></i><strong>${escapeHtml(a.label)}</strong></span>
            <span class="ars-vals">${Number(a.count || 0).toLocaleString()} 次 <b style="color:${escapeHtml(a.color || '#3de066')}">${a.pct}%</b></span>
          </div>
          <div class="ars-track"><div class="ars-fill" style="width:${w}%;background:${escapeHtml(a.color || '#3de066')}"></div></div>
        </div>`;
      })
      .join('')}</div>`;
  }

  let rightBodyHtml = '';
  if (projTab === 'projects') {
    const maxProjFresh = Math.max(1, ...projects.map((p) => Number(p.fresh || 0)));
    rightBodyHtml = `<div class="hotfile-list">${projects
      .slice(0, 8)
      .map((p, idx) => {
        const w = Math.max(6, Math.round((Number(p.fresh || 0) / maxProjFresh) * 100));
        const tip = `工作区/项目 ${p.name} · ${p.convs} 场主对话 · ${Number(p.calls || 0).toLocaleString()} 轮 · 净耗 ${fmtNum(p.fresh)} (${p.pct}%)`;
        return `<div class="hotfile-row" data-tip="${escapeHtml(tip)}" data-tip-color="#3de066">
          <span class="hf-rank">#${idx + 1}</span>
          ${uiIcon('folder', 16)}
          <div class="hf-main">
            <div class="hf-top">
              <span class="hf-fname">${escapeHtml(p.name)}</span>
              <span class="hf-ops">
                <span class="hf-rw-tag">${p.convs} 场 · ${Number(p.calls || 0).toLocaleString()} 轮</span>
                <strong>${fmtNum(p.fresh)}</strong>
              </span>
            </div>
            <div class="ars-track"><div class="ars-fill tool" style="width:${w}%"></div></div>
          </div>
        </div>`;
      })
      .join('')}</div>`;
  } else {
    const maxFileOps = Math.max(1, ...hotFiles.map((f) => Number(f.total || 0)));
    rightBodyHtml = `
      <div class="hotfile-list">
        ${hotFiles
          .slice(0, 8)
          .map((f, idx) => {
            const totW = Math.max(8, Math.round((Number(f.total || 0) / maxFileOps) * 100));
            const readRatio = f.total > 0 ? Math.round((Number(f.reads || 0) / Number(f.total || 1)) * 100) : 50;
            const writeRatio = Math.max(0, 100 - readRatio);
            const fullDisp = f.folder ? `${f.folder}/${f.name}` : f.name;
            const tip = `${fullDisp} (${f.lang}) · 累计操作 ${f.total} 次（阅读 ${f.reads} / 改写 ${f.writes}） · ${f.samplePath || ''}`;
            return `<div class="hotfile-row" data-tip="${escapeHtml(tip)}" data-tip-color="${escapeHtml(f.color || '#38bdf8')}">
              <span class="hf-rank">#${idx + 1}</span>
              ${renderRichLangIcon(f.lang || 'File', f.color || '#64748b', 20)}
              <div class="hf-main">
                <div class="hf-top">
                  <span class="hf-path-wrap">${f.folder ? `<span class="hf-dir">${escapeHtml(f.folder)}/</span>` : ''}<span class="hf-fname">${escapeHtml(f.name)}</span></span>
                  <span class="hf-ops">
                    <span class="hf-rw-tag">读 ${f.reads} / 改 ${f.writes}</span>
                    <strong>${Number(f.total || 0).toLocaleString()}</strong>
                  </span>
                </div>
                <div class="rw-bar-track">
                  <div class="rw-bar-span" style="width:${totW}%">
                    <span class="rw-r" style="width:${readRatio}%"></span>
                    <span class="rw-w" style="width:${writeRatio}%"></span>
                  </div>
                </div>
              </div>
            </div>`;
          })
          .join('')}
      </div>`;
  }

  return `
    <section id="sec-arsenal" class="arsenal-grid">
      <section class="surface">
        <div class="section-head">
          <div class="sec-title-line">
            <h2 class="section-title">${uiIcon('cpu', 16)} <span>AI 协作能力与生态</span></h2>
          </div>
          <div class="range-switch" role="tablist" aria-label="能力与生态维度">
            <button type="button" class="range-btn icon-tab ${tab === 'actions' ? 'active' : ''}" data-arsenal-tab="actions">${uiIcon('activity', 11)} <span>工程行动</span></button>
            <button type="button" class="range-btn icon-tab ${tab === 'mcp' ? 'active' : ''}" data-arsenal-tab="mcp">${uiIcon('plug', 11)} <span>MCP 插件</span></button>
            <button type="button" class="range-btn icon-tab ${tab === 'shell' ? 'active' : ''}" data-arsenal-tab="shell">${uiIcon('terminal', 11)} <span>终端运行时</span></button>
          </div>
        </div>
        ${leftBodyHtml}
      </section>

      <section class="surface">
        <div class="section-head">
          <div class="sec-title-line">
            <h2 class="section-title">${uiIcon(projTab === 'projects' ? 'folder' : 'fileCode', 16)} <span>${projTab === 'projects' ? '项目算力投入' : '热点工程文件'}</span></h2>
            ${projTab === 'files' ? `<span class="rw-legend"><span class="rw-dot read">读</span><span class="rw-dot write">改</span></span>` : ''}
          </div>
          <div class="range-switch" role="tablist" aria-label="项目与文件切换">
            <button type="button" class="range-btn icon-tab ${projTab === 'files' ? 'active' : ''}" data-proj-tab="files">${uiIcon('fileCode', 11)} <span>热点源码</span></button>
            <button type="button" class="range-btn icon-tab ${projTab === 'projects' ? 'active' : ''}" data-proj-tab="projects">${uiIcon('folder', 11)} <span>项目投入</span></button>
          </div>
        </div>
        ${rightBodyHtml}
      </section>
    </section>
  `;
}
