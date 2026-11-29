import { buildContinuousScale } from '../utils/color_scale.js';
import { escapeHtml, fmtNum } from '../utils/format.js';
import { uiIcon, renderModelLogo, getModelBrandSpec } from '../visual/icons.js';
import { renderRichLangIcon } from '../visual/illustrations.js';
import { renderWeeklyModelsSvg, renderRecentTrendSvg } from '../visual/charts.js';
import { renderEditorialPoster } from '../visual/poster_renderer.js';
import { buildWeekMatrix, computeMonthLabels } from './heatmap_grid.js';

export function renderLangDnaRibbon(data) {
  const langs = Array.isArray(data.languages) ? data.languages : [];
  if (!langs.length) return '';
  return `
    <section class="surface lang-ribbon" aria-label="代码语言占比">
      <div class="lang-ribbon-top">
        <span class="lang-ribbon-ico" title="代码语言 DNA 分布">${uiIcon('code', 15)}</span>
        <div class="lang-ribbon-chips">
          ${langs
            .slice(0, 8)
            .map(
              (l) =>
                `<span class="lang-badge-chip" data-tip-color="${escapeHtml(l.color || '#64748b')}" title="${escapeHtml(l.name)} · 占比 ${l.pct}% · 读写 ${l.count.toLocaleString()} 次">${renderRichLangIcon(l.name, l.color || '#64748b', 20)}<span class="lang-dot-pct">${l.pct}%</span></span>`
            )
            .join('')}
        </div>
      </div>
      <div class="lang-dna-bar ribbon-bar">
        ${langs
          .map(
            (l) =>
              `<span class="lang-seg" style="width:${Math.max(1.5, Number(l.pct || 0))}%;background:${escapeHtml(l.color || '#64748b')}" data-tip-color="${escapeHtml(l.color || '#64748b')}" title="${escapeHtml(l.name)} · 占比 ${l.pct}% · 读写 ${l.count.toLocaleString()} 次"></span>`
          )
          .join('')}
      </div>
    </section>
  `;
}

export function renderEngineeringInner(data, { state }) {
  const topConvs = Array.isArray(data.topConvs) ? data.topConvs : [];
  const sw = data.swarm || {};
  const weekly = Array.isArray(data.weeklyModels) ? data.weeklyModels : [];
  const activeEngTab = state.engTab === 'swarm' ? 'swarm' : 'convs';
  const epicSort = ['calls', 'maxCtx'].includes(state.epicSort) ? state.epicSort : 'fresh';

  let engBodyHtml = '';
  if (activeEngTab === 'swarm') {
    const parents = Array.isArray(sw.topParents) ? sw.topParents : [];
    const maxCh = Math.max(1, ...parents.map((p) => Number(p.children || 0)));
    engBodyHtml = `
      <div class="swarm-stats-row">
        <div class="swarm-stat" title="主指挥任务数"><div class="swarm-stat-n">${uiIcon('crown', 13)} ${sw.parents || 0}</div><div class="swarm-stat-l">主指挥任务</div></div>
        <div class="swarm-stat" title="派生子代理总数"><div class="swarm-stat-n">${uiIcon('tree', 13)} ${sw.subs || 0}</div><div class="swarm-stat-l">派生子代理</div></div>
        <div class="swarm-stat" title="单任务最高子代理峰值"><div class="swarm-stat-n">${uiIcon('peak', 13)} ${sw.maxChildren || 0}</div><div class="swarm-stat-l">单场峰值</div></div>
        <div class="swarm-stat" title="最大子代理嵌套深度"><div class="swarm-stat-n">${uiIcon('layers', 13)} L${sw.maxDepth || 0}</div><div class="swarm-stat-l">最大深度</div></div>
      </div>
      <div class="eng-list">
        ${parents
          .slice(0, 4)
          .map((p) => {
            const pct = Math.max(8, Math.round((Number(p.children || 0) / maxCh) * 100));
            return `
              <div class="eng-row" title="${escapeHtml(p.title)}">
                <span class="lev-icon" style="width:26px;height:26px">${uiIcon('tree', 13)}</span>
                <div class="eng-row-main">
                  <div class="eng-top">
                    <span class="eng-title">${escapeHtml(p.title)}</span>
                    <span class="eng-metric">${uiIcon('tree', 11)} ${p.children}</span>
                  </div>
                  <div class="eng-bar-bg"><div class="eng-bar-fill" style="width:${pct}%;background:#38bdf8"></div></div>
                </div>
              </div>`;
          })
          .join('')}
      </div>`;
  } else {
    const sortedConvs = [...topConvs].sort((a, b) => Number(b[epicSort] || 0) - Number(a[epicSort] || 0));
    const maxMetric = Math.max(1, ...sortedConvs.map((c) => Number(c[epicSort] || 0)));
    engBodyHtml = `
      <div class="epic-sort-bar">
        <span class="epic-sort-lbl">排序维度</span>
        <div class="epic-sort-pills">
          <button type="button" class="mini-jump ${epicSort === 'fresh' ? 'active' : ''}" data-epic-sort="fresh">净耗</button>
          <button type="button" class="mini-jump ${epicSort === 'calls' ? 'active' : ''}" data-epic-sort="calls">轮次</button>
          <button type="button" class="mini-jump ${epicSort === 'maxCtx' ? 'active' : ''}" data-epic-sort="maxCtx">上下文</button>
        </div>
      </div>
      <div class="eng-list">${sortedConvs
        .slice(0, 5)
        .map((c) => {
          const pct = Math.max(4, Math.round((Number(c[epicSort] || 0) / maxMetric) * 100));
          const canInspect = Boolean(c.id && data.convDetails?.[c.id]);
          const brandCol = getModelBrandSpec(c.topModel).color || '#3de066';
          return `
            <div class="eng-row ${canInspect ? 'is-clickable' : ''}" ${
              canInspect ? `data-conv-id="${escapeHtml(c.id)}" tabindex="0" role="button"` : ''
            } data-tip="${escapeHtml(c.title)} · ${escapeHtml(c.workspace || '默认工作区')} · 净耗 ${fmtNum(c.fresh)} · ${(c.calls || 0).toLocaleString()} 轮 · 峰值窗 ${fmtNum(c.maxCtx || 0)}" data-tip-color="${escapeHtml(brandCol)}" data-tip-hint="${canInspect ? '点击打开单场对话透视详情' : ''}">
              ${renderModelLogo(c.topModel, 28, true)}
              <div class="eng-row-main">
                <div class="eng-top">
                  <span class="eng-title">${escapeHtml(c.title)}</span>
                  <span class="eng-metrics-pair">
                    <span class="eng-metric">${uiIcon('output', 11)} ${fmtNum(c.fresh)}</span>
                    <span class="ic-num">${uiIcon('bolt', 10)} ${(c.calls || 0).toLocaleString()} 轮</span>
                    ${epicSort === 'maxCtx' && c.maxCtx ? `<span class="ic-num sky">${fmtNum(c.maxCtx)}</span>` : ''}
                  </span>
                </div>
                <div class="eng-bar-bg"><div class="eng-bar-fill" style="width:${pct}%;background:${escapeHtml(brandCol)}"></div></div>
              </div>
            </div>`;
        })
        .join('')}</div>`;
  }

  const weeklySeen = [];
  for (const wk of weekly) {
    for (const seg of wk.segments || []) {
      const br = getModelBrandSpec(seg.model);
      if (!weeklySeen.some((x) => x.key === br.key)) {
        weeklySeen.push({ key: br.key, model: seg.model, color: br.color });
      }
    }
  }

  return `
      <section class="surface">
        <div class="section-head">
          <div class="sec-title-line">
            <h2 class="section-title">${uiIcon(activeEngTab === 'swarm' ? 'tree' : 'swords', 16)} <span>${activeEngTab === 'swarm' ? '子代理集群' : '史诗战局'}</span></h2>
          </div>
          <div class="range-switch" role="tablist" aria-label="战局维度">
            <button type="button" class="range-btn icon-tab ${activeEngTab === 'convs' ? 'active' : ''}" data-eng-tab="convs" title="史诗级对话">${uiIcon('swords', 11)} <span>战局</span></button>
            <button type="button" class="range-btn icon-tab ${activeEngTab === 'swarm' ? 'active' : ''}" data-eng-tab="swarm" title="子代理集群">${uiIcon('tree', 11)} <span>集群</span></button>
          </div>
        </div>
        ${engBodyHtml}
      </section>

      <section class="surface">
        <div class="section-head">
          <div class="sec-title-line">
            <h2 class="section-title">${uiIcon(state.trendTab === 'curve' ? 'trend' : 'bars', 16)} <span>${state.trendTab === 'curve' ? '近 14 天走势' : '周算力演进'}</span></h2>
          </div>
          <div class="range-switch" role="tablist" aria-label="趋势视图">
            <button type="button" class="range-btn icon-tab ${state.trendTab !== 'curve' ? 'active' : ''}" data-trend-tab="weekly" title="周模型算力演进">${uiIcon('bars', 11)} <span>周趋</span></button>
            <button type="button" class="range-btn icon-tab ${state.trendTab === 'curve' ? 'active' : ''}" data-trend-tab="curve" title="近 14 天算力走势曲线">${uiIcon('trend', 11)} <span>14天</span></button>
          </div>
        </div>
        ${
          state.trendTab === 'curve'
            ? renderRecentTrendSvg(data.days || {}, data.lastDate || data.today || '', fmtNum)
            : `
              ${renderWeeklyModelsSvg(weekly, fmtNum)}
              <div class="weekly-logo-legend">
                ${weeklySeen
                  .slice(0, 7)
                  .map(
                    (m) =>
                      `<span class="weekly-logo-item" title="${escapeHtml(m.model)}">${renderModelLogo(m.model, 24, true)}</span>`
                  )
                  .join('')}
              </div>`
        }
      </section>
  `;
}

export function renderEngineeringSection(data, ctx) {
  return `
    ${renderLangDnaRibbon(data)}
    <div class="eng-split" id="sec-engineering">
      ${renderEngineeringInner(data, ctx)}
    </div>
  `;
}

export function generatePosterDataUrl(data, { state }) {
  const scale = buildContinuousScale(data.days || {}, 'fresh', state.granularity);
  const { weeks } = buildWeekMatrix(data, state.rangeMode || 'auto');
  const monthLabels = computeMonthLabels(weeks);
  return renderEditorialPoster(
    data,
    weeks,
    monthLabels,
    scale,
    state.posterLayout || 'portrait',
    state.posterTheme || 'dark'
  );
}

export function renderPosterModal({ state }) {
  if (!state.posterUrl) return '';
  const layout = state.posterLayout || 'portrait';
  const theme = state.posterTheme || 'dark';
  const sizeBadge = layout === 'landscape' ? '16:9 · 1920×1080' : '9:16 · 1080×1920';

  return `
    <div class="modal-backdrop" id="poster-backdrop">
      <div class="modal-dialog poster-dialog" role="dialog" aria-modal="true" aria-label="纪念海报工作室">
        <div class="modal-head">
          <div class="modal-title">${uiIcon('poster', 16)} <span>纪念海报</span> <span class="poster-dim-pill">${sizeBadge}</span></div>
          <button type="button" class="btn ghost icon-btn" id="btn-modal-close" title="关闭">${uiIcon('close', 14)}</button>
        </div>

        <div class="poster-controls-bar">
          <div class="range-switch" role="tablist" aria-label="海报版式">
            <button type="button" class="range-btn icon-tab ${layout === 'portrait' ? 'active' : ''}" data-poster-layout="portrait">${uiIcon('portrait', 12)} <span>竖屏</span></button>
            <button type="button" class="range-btn icon-tab ${layout === 'landscape' ? 'active' : ''}" data-poster-layout="landscape">${uiIcon('landscape', 12)} <span>横屏</span></button>
          </div>
          <div class="range-switch" role="tablist" aria-label="海报风格">
            <button type="button" class="range-btn icon-tab ${theme === 'dark' ? 'active' : ''}" data-poster-theme="dark">${uiIcon('moon', 12)} <span>暗夜</span></button>
            <button type="button" class="range-btn icon-tab ${theme === 'light' ? 'active' : ''}" data-poster-theme="light">${uiIcon('sun', 12)} <span>雅白</span></button>
            <button type="button" class="range-btn icon-tab ${theme === 'gold' ? 'active' : ''}" data-poster-theme="gold">${uiIcon('crown', 12)} <span>黑金</span></button>
          </div>
        </div>

        ${state.posterStatus ? `<div class="notice-ok">${escapeHtml(state.posterStatus)}</div>` : ''}
        ${state.posterError ? `<div class="banner-err">${escapeHtml(state.posterError)}</div>` : ''}

        <div class="poster-stage ${theme === 'light' ? 'is-light' : ''}">
          <img src="${state.posterUrl}" alt="Antigravity AI 编程能量年鉴海报" class="poster-img is-${layout}" />
        </div>

        <div class="modal-actions">
          <span class="poster-kbd-hint">快捷键 <code>Ctrl+C</code> 一键复制</span>
          <div class="modal-action-btns">
            <button type="button" class="btn primary icon-btn" id="btn-poster-copy" data-tip="将高清海报 PNG 写入系统剪贴板，可直接 Ctrl+V 粘贴到微信/飞书/文档">${uiIcon(state.posterCopied ? 'check' : 'copy', 14)} <span>${state.posterCopied ? '已复制图片' : '复制图片'}</span></button>
            <button type="button" class="btn subtle icon-btn" id="btn-poster-save-local">${uiIcon('save', 14)} <span>保存到图片目录</span></button>
            <button type="button" class="btn ghost icon-btn" id="btn-poster-download">${uiIcon('download', 14)} <span>下载 PNG</span></button>
          </div>
        </div>
      </div>
    </div>
  `;
}
