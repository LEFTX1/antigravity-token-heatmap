// Factual Engineering Telemetry Modules:
// 1. FinOps Ledger & Interactive Cash Vault (with draggable scrubber & spoiler-free reached milestones)
// 2. Minimalist Single-Line AI Toolchain & Work Domains Ribbon

import { uiIcon } from '../visual/icons.js';
import { ledger, usd, VAULT_MILESTONES } from '../visual/cash_cannon.js';

export function renderInsightsFinopsSection(data, state, { escapeHtml }) {
  const ch = data.contextHealth || {};
  const lev = data.leverage || {};
  const mom = data.momentum || {};
  const finops = data.finops || {};
  const { total, actual, saved, metrics: vm } = ledger(finops);

  const fd = mom.freshDeltaPct;
  const momBadgeHtml =
    fd !== null && fd !== undefined
      ? `<span class="sec-chip ${fd >= 0 ? 'accent' : ''}" title="近 7 天净耗较前 7 天">${fd >= 0 ? '↗' : '↘'} 近7日 ${fd >= 0 ? '+' : ''}${fd}%</span>`
      : '';

  // Spoiler-free: ONLY show already-reached tiers (just like World Tree's 已达高度!)
  const reached = VAULT_MILESTONES.filter((m) => total >= m.minUsd);
  const milestoneHtml = reached.length
    ? `<span class="vault-ms-prefix">已达形态</span>` +
      reached
        .map((m) => {
          const isCur = vm.tier.minUsd === m.minUsd;
          const usdLbl = m.minUsd >= 1000 ? `$${m.minUsd / 1000}k` : `$${m.minUsd}`;
          return `<button type="button" class="vault-ms-btn is-reached ${isCur ? 'is-current' : ''}" data-vault-milestone="${m.minUsd}" style="--ms-col:${m.color}" title="回看已达成 · Lv.${m.level} ${m.label} (${usdLbl})"><span class="vault-ms-ico">${m.icon}</span><span class="vault-ms-name">${m.short}</span></button>`;
        })
        .join('')
    : '<span class="vault-ms-prefix">累计满 $1 解锁首阶形态</span>';

  return `<section id="sec-insights" class="insights-single">
    <section class="surface" data-mod-id="sec-insights-brief">
      <div class="section-head">
        <div class="sec-title-line"><h2 class="section-title">${uiIcon('dollar', 16)} Token 等效金库</h2><span class="sec-chip vault-head-tier" style="--tier-col:${vm.tier.color}">${escapeHtml(vm.tierBadge)} · ${vm.fillPct}%</span>${momBadgeHtml}</div>
        <div class="sec-head-actions"><span class="sec-chip accent">缓存省 ${finops.savedPct || 0}%</span></div>
      </div>
      <div class="finops-panoramic">
        <div class="vault-tags">
          <span class="vault-total" data-tip="全部 Token 按未折扣 API 价格估算，非实际账单">未折扣估值 <strong>${usd(total)}</strong></span>
          <span>折后 <b>${usd(actual)}</b></span>
          <span>节省 <b>${usd(saved)}</b></span>
          <span>日均 <b>${usd(finops.avgDailyUsd || 0)}</b></span>
          ${lev.editHitRate != null ? `<span>编辑命中 <b>${lev.editHitRate}%</b></span>` : ''}
          ${ch.totalCheckpoints != null ? `<span>压缩 <b>${Number(ch.totalCheckpoints).toLocaleString()} 次</b></span>` : ''}
        </div>
        <div class="cash-vault-stage" data-cash-vault>
          <canvas class="cash-vault-canvas" data-cash-canvas aria-label="总额折算为 ${escapeHtml(vm.wealth.summaryText)}"></canvas>
          <div class="cash-vault-top">
            <div class="vault-hud-left">
              <div class="vault-tier-wrap">
                <span class="vault-tier-pill" data-vault-tier style="--tier-col:${vm.tier.color}">${escapeHtml(vm.tierBadge)} · 填舱 ${vm.fillPct}%</span>
                <span class="vault-fill-track"><span class="vault-fill-bar" data-vault-fillbar style="width:${Math.max(total > 0 ? 3 : 0, vm.fillPct)}%"></span></span>
              </div>
              <span class="cash-bill-pill" data-vault-breakdown>${escapeHtml(vm.wealth.summaryText)}</span>
            </div>
            <div class="vault-hud-right">
              <span class="cash-fired-pill" data-vault-replay-banner hidden></span>
              ${total >= 1 ? '<button type="button" class="vault-ctrl-btn is-primary" data-vault-replay title="从 $0 回放至今的堆金历程">▶ 演出堆金</button>' : ''}
            </div>
          </div>
          <div class="vault-bottom-hint">点击画布触发金潮喷涌 · 拖动下方进度条自由回看堆金过程</div>
        </div>
        <div class="vault-growth-dock">
          <div class="vault-rail-row">
            <span class="vault-rail-cap">$0</span>
            <input type="range" class="vault-scrubber" data-vault-scrubber min="0" max="1000" value="1000" style="--vault-scrub-pct:100%" aria-label="拖动回看金库成长历程" ${total < 1 ? 'disabled' : ''}/>
            <span class="vault-rail-cap">${usd(total)}</span>
          </div>
          <div class="vault-ms-row">
            <div class="vault-ms-list">${milestoneHtml}</div>
            <div class="vault-ms-right">
              <span class="vault-rail-status" data-vault-rail-label></span>
              <button type="button" class="vault-reset-btn" data-vault-reset hidden>回到当前</button>
            </div>
          </div>
        </div>
      </div>
    </section>
  </section>`;
}

export function renderArsenalDockHtml(data, { fmtNum, escapeHtml, collapsed = false }) {
  const actions = Array.isArray(data.actionBreakdown) ? data.actionBreakdown : [];
  const mcps = Array.isArray(data.mcpEcosystem) ? data.mcpEcosystem : [];
  const shells = Array.isArray(data.shellStack) ? data.shellStack : [];
  const domains = (Array.isArray(data.workDomains) ? data.workDomains : Array.isArray(data.projectDomains) ? data.projectDomains : []).filter(
    (d) => d.key !== 'general_dev' && Number(d.pct || 0) > 0
  );

  if (!actions.length && !domains.length && !mcps.length && !shells.length) return '';

  const totalActions = actions.reduce((a, b) => a + Number(b.count || 0), 0);
  const actColors = ['#38bdf8', '#2dd4bf', '#3de066', '#818cf8', '#f59e0b'];

  const actionRibbonHtml = actions.length
    ? `<div class="ars-line-group">
        <div class="ars-line-head">
          <span class="ars-line-lbl">工具动作<small>${fmtNum(totalActions)}</small></span>
          <div class="ars-line-legend">${actions
            .slice(0, 5)
            .map((a, i) => {
              const col = a.color || actColors[i % actColors.length];
              const tip = `${a.label} · ${Number(a.count || 0).toLocaleString()} 次 (${a.pct}%)`;
              return `<span class="ars-leg-item" data-tip="${escapeHtml(tip)}" data-tip-color="${escapeHtml(col)}"><i style="background:${escapeHtml(col)}"></i>${escapeHtml(a.label)} <b>${a.pct}%</b></span>`;
            })
            .join('')}</div>
        </div>
        <div class="ars-thin-bar">${actions
          .slice(0, 5)
          .map((a, i) => {
            const col = a.color || actColors[i % actColors.length];
            const tip = `${a.label} · ${Number(a.count || 0).toLocaleString()} 次 (${a.pct}%)`;
            return `<span class="ars-thin-seg" style="width:${Math.max(1.5, Number(a.pct || 0))}%;background:${escapeHtml(col)}" data-tip="${escapeHtml(tip)}" data-tip-color="${escapeHtml(col)}"></span>`;
          })
          .join('')}</div>
      </div>`
    : '';

  const topDomains = domains.slice(0, 6);
  const domRibbonHtml = topDomains.length
    ? `<div class="ars-line-group">
        <div class="ars-line-head">
          <span class="ars-line-lbl">实作领域<small>${domains.length} 域</small></span>
          <div class="ars-line-legend">${topDomains
            .map((d) => {
              const col = d.color || '#3de066';
              const tip = `${d.label} · ${d.fresh ? `${fmtNum(d.fresh)} · ` : ''}占比 ${d.pct}%${d.convs ? ` · ${d.convs} 场` : ''}`;
              return `<span class="ars-leg-item" data-tip="${escapeHtml(tip)}" data-tip-color="${escapeHtml(col)}"><i style="background:${escapeHtml(col)}"></i>${escapeHtml(d.label)} <b>${d.pct}%</b></span>`;
            })
            .join('')}</div>
        </div>
        <div class="ars-thin-bar">${topDomains
          .map((d) => {
            const col = d.color || '#3de066';
            const tip = `${d.label} · ${d.fresh ? `${fmtNum(d.fresh)} · ` : ''}占比 ${d.pct}%${d.convs ? ` · ${d.convs} 场` : ''}`;
            return `<span class="ars-thin-seg" style="width:${Math.max(1.5, Number(d.pct || 0))}%;background:${escapeHtml(col)}" data-tip="${escapeHtml(tip)}" data-tip-color="${escapeHtml(col)}"></span>`;
          })
          .join('')}</div>
      </div>`
    : '';

  const ecoChipsHtml = mcps.length || shells.length
    ? `<div class="ars-eco-chips is-minimal-rail">${mcps
        .slice(0, 5)
        .map((m) => `<span class="sec-chip eco-pod is-mcp" data-tip="MCP 服务 ${escapeHtml(m.server)} · ${m.calls} 次">${uiIcon('plug', 11)} ${escapeHtml(m.server)} <b>${m.calls}</b></span>`)
        .join('')}${shells
        .slice(0, 6)
        .map((s) => `<span class="sec-chip eco-pod is-cli" data-tip="终端运行 ${escapeHtml(s.cmd)} · ${s.calls} 次">${uiIcon('terminal', 11)} ${escapeHtml(s.cmd)} <b>${s.calls}</b></span>`)
        .join('')}</div>`
    : '';

  const summaryBits = [
    totalActions ? `${fmtNum(totalActions)} 次工具` : '',
    domains.length ? `${domains.length} 大领域` : '',
    mcps.length ? `${mcps.length} MCP` : '',
  ].filter(Boolean).join(' · ');

  return `<div class="zoo-arsenal-dock${collapsed ? ' is-collapsed' : ''}" id="zoo-arsenal-dock" aria-label="AI 协作兵器与实作领域"><button type="button" class="ars-dock-toggle" data-toggle-arsenal-dock aria-expanded="${collapsed ? 'false' : 'true'}" title="${collapsed ? '展开工具动作、实作领域与 MCP/CLI 详情' : '收起工具动作、实作领域与 MCP/CLI 详情'}"><span class="ars-dock-title">${uiIcon('cpu', 12)} 工具与实作领域</span>${summaryBits ? `<span class="ars-dock-summary">${escapeHtml(summaryBits)}</span>` : ''}<span class="ars-dock-act">${collapsed ? '展开' : '收起'}<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="6 9 12 15 18 9"/></svg></span></button><div class="ars-dock-body"><div class="ars-lines-stack">${actionRibbonHtml}${domRibbonHtml}</div>${ecoChipsHtml}</div></div>`;
}
