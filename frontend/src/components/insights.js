// Factual Engineering Telemetry Modules:
// 1. Context Window Depth, Heavy Sessions & Error Decomposition (100% measured, zero heuristic guessing)
// 2. Model-Tiered FinOps Ledger & 7-Day Rolling Momentum Comparison
// 3. Toolchain / MCP Ecosystem / Shell Stack + Hot Source Files Top-8

import { uiIcon, renderModelLogo } from '../visual/icons.js';
import { renderRichLangIcon } from '../visual/illustrations.js';

const CTX_BUCKET_COLORS = {
  lt64k: '#38bdf8',
  b64_200k: '#3de066',
  b200_500k: '#a855f7',
  gte500k: '#f472b6',
};

export function renderInsightsFinopsSection(data, _state, { fmtNum, escapeHtml }) {
  const ch = data.contextHealth || {};
  const lev = data.leverage || {};
  const buckets = Array.isArray(ch.buckets) ? ch.buckets : [];
  const topCtxConvs = Array.isArray(ch.topConvs) ? ch.topConvs : [];
  const mom = data.momentum || {};
  const finops = data.finops || {};
  const finModels = Array.isArray(finops.byModel) ? finops.byModel : [];

  const fd = mom.freshDeltaPct;
  const momBadgeHtml =
    fd !== null && fd !== undefined
      ? `<span class="sec-chip ${fd >= 0 ? 'accent' : ''}" title="近 7 天净耗较前 7 天">${fd >= 0 ? '↗' : '↘'} 近7日 ${fd >= 0 ? '+' : ''}${fd}%</span>`
      : '';

  const maxTopCtx = Math.max(1, ...topCtxConvs.map((c) => Number(c.maxCtx || 0)));
  const maxAct = Math.max(0.1, ...finModels.map((m) => Number(m.actualUsd || 0)));

  return `
    <section id="sec-insights" class="insights-grid">
      <section class="surface" data-mod-id="sec-insights-finops">
        <div class="section-head">
          <div class="sec-title-line">
            <h2 class="section-title">${uiIcon('activity', 16)} <span>算力稳态与长程窗口</span></h2>
          </div>
          ${momBadgeHtml}
        </div>

        <div class="ctx-stats-row is-triple">
          <div class="ctx-stat" data-tip="单步吞入最大上下文 (Input + Cache)">
            <div class="ctx-v">${fmtNum(ch.maxCtx || 0)}</div>
            <div class="ctx-k">最高单步上下文</div>
          </div>
          <div class="ctx-stat" data-tip="超长对话触发上下文自动压缩次数">
            <div class="ctx-v">${(ch.totalCheckpoints || 0).toLocaleString()}</div>
            <div class="ctx-k">自动压缩归档</div>
          </div>
          <div class="ctx-stat" data-tip="局部代码改写一次精准命中率">
            <div class="ctx-v accent">${lev.editHitRate ?? 100}%</div>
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
            <span>极限上下文长程对话 Top 3</span>
          </div>
          <div class="ctx-heavy-list">
            ${topCtxConvs
              .slice(0, 3)
              .map((c) => {
                const w = Math.max(8, Math.round((Number(c.maxCtx || 0) / maxTopCtx) * 100));
                const canInspect = Boolean(c.id && data.convDetails?.[c.id]);
                return `<div class="ctx-heavy-row ${canInspect ? 'is-clickable' : ''}" ${
                  canInspect ? `data-conv-id="${escapeHtml(c.id)}" tabindex="0" role="button"` : ''
                } data-tip="${escapeHtml(c.title)} · 峰值窗 ${fmtNum(c.maxCtx)} · 压缩 ${c.checkpoints || 0} 次" data-tip-color="#38bdf8">
                  <div class="ctx-hr-top">
                    <span class="ctx-hr-title">${escapeHtml(c.title)}</span>
                    <span class="ctx-hr-val"><strong>${fmtNum(c.maxCtx)}</strong></span>
                  </div>
                  <div class="ctx-hr-track"><div class="ctx-hr-fill" style="width:${w}%"></div></div>
                </div>`;
              })
              .join('')}
          </div>
        </div>
      </section>

      <section class="surface" data-mod-id="sec-insights-brief">
        <div class="section-head">
          <div class="sec-title-line">
            <h2 class="section-title">${uiIcon('dollar', 16)} <span>等效价值与缓存省费</span></h2>
          </div>
          <span class="sec-chip accent">省 ${finops.savedPct || 0}%</span>
        </div>

        <div class="finops-grid is-hero">
          <div class="finops-stat is-saved" data-tip="依靠前缀缓存复用节省的等价 API 支出">
            <div class="finops-k">缓存等效省费</div>
            <div class="finops-v accent">$${Number(finops.totalSavedUsd || 0).toLocaleString()}</div>
          </div>
          <div class="finops-stat" data-tip="计入缓存折扣后的等效消费净额 · 日均 $${finops.avgDailyUsd || 0}">
            <div class="finops-k">等效净额 · 日均 $${finops.avgDailyUsd || 0}</div>
            <div class="finops-v sky">$${Number(finops.totalActualUsd || 0).toLocaleString()}</div>
          </div>
        </div>

        <div class="finops-list">
          ${finModels
            .slice(0, 4)
            .map((m) => {
              const act = Number(m.actualUsd || 0);
              const sav = Number(m.savedUsd || 0);
              const barW = Math.max(4, Math.round(Math.pow(act / maxAct, 0.55) * 100));
              const tip = `${m.displayName || m.model} · 等效 $${act} · 缓存省 $${sav} (-${m.savedPct}%)`;
              return `<div class="finops-row" data-tip="${escapeHtml(tip)}" data-tip-color="#38bdf8">
                ${renderModelLogo(m.model, 24, true)}
                <div class="finops-main">
                  <div class="finops-row-top">
                    <span class="finops-name">${escapeHtml(m.displayName || m.model)}</span>
                    <span class="finops-nums">
                      <strong>$${act}</strong>
                      <span class="finops-save-tag">省 $${sav}</span>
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
        <div class="finops-note">按同级 API 公开单价模拟折算工作量（仅作年度参照）</div>
      </section>
    </section>
  `;
}

export function renderAutonomySection(data, _state, { escapeHtml }) {
  const auto = data.autonomy || {};
  const pp = data.promptPhrases || {};
  const ai = data.aiPhrases || {};
  const buckets = Array.isArray(auto.buckets) ? auto.buckets : [];
  const rules = Array.isArray(pp.rules) ? pp.rules : [];
  const pcmp = auto.promptComparison || {};
  const shortP = pcmp.short || {};
  const detailP = pcmp.detailed || {};

  const bucketColors = {
    lt1m: '#64748b',
    b1_5m: '#38bdf8',
    b5_15m: '#3de066',
    gte15m: '#a855f7',
  };

  if (!auto.totalRuns && !rules.length) return '';

  const shownRules = [...rules].sort((a, b) => Number(b.count || 0) - Number(a.count || 0)).slice(0, 4);
  const maxRuleCnt = Math.max(1, ...shownRules.map((r) => Number(r.count || 0)));
  const deepPct =
    auto.totalRuns > 0
      ? Math.round(((auto.longRunsCount || 0) / Math.max(1, auto.totalRuns)) * 1000) / 10
      : 0;
  const depthBoostPct =
    shortP.count && detailP.count
      ? Math.max(
          0,
          Math.round(((Number(detailP.avgTools || 0) / Math.max(0.1, Number(shortP.avgTools || 1))) - 1) * 100)
        )
      : null;

  return `
    <section id="sec-autonomy" class="surface" data-mod-id="sec-autonomy">
      <div class="section-head">
        <div class="sec-title-line">
          <h2 class="section-title">${uiIcon('clock', 16)} <span>心流续航与默契印记</span></h2>
          <span class="sec-chip">P90 ${auto.p90Min || 0}m · 并发 ${auto.maxParallelTools || 1}/步</span>
        </div>
      </div>

      <div class="autonomy-split">
        <div class="autonomy-left">
          <div class="auto-stats-row is-triple">
            <div class="ctx-stat" data-tip="单条指令纯活跃连续执行最久时长">
              <div class="ctx-v accent">${auto.maxMin || 0}<small>m</small></div>
              <div class="ctx-k">最长纯活跃续航</div>
            </div>
            <div class="ctx-stat" data-tip="连续运行 ≥5 分钟的深度推进次数">
              <div class="ctx-v">${(auto.longRunsCount || 0).toLocaleString()}</div>
              <div class="ctx-k">≥5m 深潜推进</div>
            </div>
            <div class="ctx-stat" data-tip="≥5m 深潜推进占全部推进比例">
              <div class="ctx-v purple">${deepPct}<small>%</small></div>
              <div class="ctx-k">深潜攻坚占比</div>
            </div>
          </div>

          <div class="ctx-dist-wrap">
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
                  return `<span class="ctx-leg-item"><i style="background:${col}"></i>${escapeHtml(b.label)} <b>${b.pct}%</b></span>`;
                })
                .join('')}
            </div>
          </div>

          ${
            depthBoostPct !== null
              ? `<div class="prompt-eff-bar">
                  <div class="pe-item"><span class="pe-tag">短指令</span><strong>${shortP.avgTools} 工具</strong></div>
                  <span class="pe-vs">→</span>
                  <div class="pe-item is-detail"><span class="pe-tag">详述提效 +${depthBoostPct}%</span><strong>${detailP.avgTools} 工具</strong></div>
                </div>`
              : ''
          }
        </div>

        <div class="autonomy-right">
          <div class="ctx-sub-head"><span>高频口头禅 Top 4</span><small>${(pp.totalPrompts || 0).toLocaleString()} 条指令</small></div>
          <div class="phrase-wrap-grid">
            ${shownRules
              .map((r, idx) => {
                const w = Math.max(8, Math.round((Number(r.count || 0) / maxRuleCnt) * 100));
                return `<div class="phrase-row" data-tip="${escapeHtml(r.label)} · 发送 ${r.count} 次 · 均撬动 ${r.avgTools} 工具" data-tip-color="#38bdf8">
                  <div class="phrase-row-top">
                    <span class="phrase-lbl"><em>#${idx + 1}</em> ${escapeHtml(r.label)}</span>
                    <span class="phrase-meta"><b>${Number(r.count || 0).toLocaleString()}次</b></span>
                  </div>
                  <div class="phrase-bar-track"><div class="phrase-bar-fill" style="width:${w}%"></div></div>
                </div>`;
              })
              .join('')}
          </div>
          <div class="ai-dna-strip">
            <span class="ai-dna-chip accent">AI 性格 DNA</span>
            <span class="ai-dna-chip"><b>${ai.boldPct || 0}%</b> 爱加粗</span>
            <span class="ai-dna-chip"><b>${ai.codePct || 0}%</b> 贴代码</span>
            <span class="ai-dna-chip"><b>${ai.tablePct || 0}%</b> 爱画表</span>
            <span class="ai-dna-chip"><b>${ai.apologyPct || 0}%</b> 会道歉</span>
          </div>
        </div>
      </div>
    </section>
  `;
}

export function renderArsenalSection(data, _state, { fmtNum, escapeHtml }) {
  const actions = Array.isArray(data.actionBreakdown) ? data.actionBreakdown : [];
  const mcps = Array.isArray(data.mcpEcosystem) ? data.mcpEcosystem : [];
  const shells = Array.isArray(data.shellStack) ? data.shellStack : [];
  const hotFiles = Array.isArray(data.hotFiles) ? data.hotFiles : [];
  const projects = Array.isArray(data.projects) ? data.projects : [];

  const maxAct = Math.max(1, ...actions.map((a) => Number(a.count || 0)));
  const maxFileOps = Math.max(1, ...hotFiles.map((f) => Number(f.total || 0)));

  return `
    <section id="sec-arsenal" class="arsenal-grid">
      <section class="surface" data-mod-id="sec-arsenal-tools">
        <div class="section-head">
          <div class="sec-title-line">
            <h2 class="section-title">${uiIcon('cpu', 16)} <span>AI 协作兵器库</span></h2>
          </div>
        </div>
        <div class="ars-list">
          ${actions
            .slice(0, 4)
            .map((a) => {
              const w = Math.max(5, Math.round((Number(a.count || 0) / maxAct) * 100));
              return `<div class="ars-row" data-tip="${escapeHtml(a.label)} · ${Number(a.count || 0).toLocaleString()} 次 (${a.pct}%)" data-tip-color="${escapeHtml(a.color || '#3de066')}">
                <div class="ars-top">
                  <span class="ars-name"><i class="act-dot" style="background:${escapeHtml(a.color || '#3de066')}"></i><strong>${escapeHtml(a.label)}</strong></span>
                  <span class="ars-vals">${Number(a.count || 0).toLocaleString()} 次 <b style="color:${escapeHtml(a.color || '#3de066')}">${a.pct}%</b></span>
                </div>
                <div class="ars-track"><div class="ars-fill" style="width:${w}%;background:${escapeHtml(a.color || '#3de066')}"></div></div>
              </div>`;
            })
            .join('')}
        </div>
        ${
          mcps.length || shells.length
            ? `<div class="ars-eco-chips">
                ${mcps.slice(0, 4).map((m) => `<span class="sec-chip" data-tip="MCP 服务 ${escapeHtml(m.server)} · ${m.calls} 次">${uiIcon('plug', 11)} ${escapeHtml(m.server)} <b>${m.calls}</b></span>`).join('')}
                ${shells.slice(0, 4).map((s) => `<span class="sec-chip" data-tip="终端运行 ${escapeHtml(s.cmd)} · ${s.calls} 次">${uiIcon('terminal', 11)} ${escapeHtml(s.cmd)} <b>${s.calls}</b></span>`).join('')}
              </div>`
            : ''
        }
      </section>

      <section class="surface" data-mod-id="sec-arsenal-proj">
        <div class="section-head">
          <div class="sec-title-line">
            <h2 class="section-title">${uiIcon('folder', 16)} <span>核心战场与高频源码</span></h2>
          </div>
          <span class="rw-legend"><span class="rw-dot read">读</span><span class="rw-dot write">改</span></span>
        </div>
        ${
          projects.length
            ? `<div class="proj-hero-chips">
                ${projects.slice(0, 3).map((p, idx) => `<span class="proj-chip" data-tip="${escapeHtml(p.name)} · ${p.convs} 场 · 净耗 ${fmtNum(p.fresh)} (${p.pct}%)"><em>#${idx + 1}</em><strong>${escapeHtml(p.name)}</strong><small>${p.pct}%</small></span>`).join('')}
              </div>`
            : ''
        }
        <div class="hotfile-list">
          ${hotFiles
            .slice(0, 4)
            .map((f, idx) => {
              const totW = Math.max(8, Math.round((Number(f.total || 0) / maxFileOps) * 100));
              const readRatio = f.total > 0 ? Math.round((Number(f.reads || 0) / Number(f.total || 1)) * 100) : 50;
              const writeRatio = Math.max(0, 100 - readRatio);
              const fullDisp = f.folder ? `${f.folder}/${f.name}` : f.name;
              const tip = `${fullDisp} · 累计操作 ${f.total} 次（读 ${f.reads} / 改 ${f.writes}）`;
              return `<div class="hotfile-row" data-tip="${escapeHtml(tip)}" data-tip-color="${escapeHtml(f.color || '#38bdf8')}">
                <span class="hf-rank">#${idx + 1}</span>
                ${renderRichLangIcon(f.lang || 'File', f.color || '#64748b', 20)}
                <div class="hf-main">
                  <div class="hf-top">
                    <span class="hf-path-wrap">${f.folder ? `<span class="hf-dir">${escapeHtml(f.folder)}/</span>` : ''}<span class="hf-fname">${escapeHtml(f.name)}</span></span>
                    <span class="hf-ops"><strong>${Number(f.total || 0).toLocaleString()}</strong></span>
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
        </div>
      </section>
    </section>
  `;
}
