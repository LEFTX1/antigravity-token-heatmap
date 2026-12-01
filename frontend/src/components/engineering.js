import { buildContinuousScale } from '../utils/color_scale.js';
import { escapeHtml, fmtNum } from '../utils/format.js';
import { uiIcon, renderModelLogo, getModelBrandSpec } from '../visual/icons.js';
import { renderRichLangIcon } from '../visual/illustrations.js';
import { renderWeeklyModelsSvg } from '../visual/charts.js';
import { renderEditorialPoster } from '../visual/poster_renderer.js';
import { buildWeekMatrix, computeMonthLabels } from './heatmap_grid.js';

export function renderLangDnaRibbon(data) {
  const langs = Array.isArray(data.languages) ? data.languages : [];
  if (!langs.length) return '';
  return `
    <section class="surface lang-ribbon" data-mod-id="sec-lang-dna" aria-label="代码语言占比">
      <div class="lang-ribbon-top">
        <span class="lang-ribbon-ico" title="代码语言 DNA 分布">${uiIcon('code', 15)}</span>
        <span class="lang-ribbon-collapsed-lbl">代码语言 DNA 分布（${langs.length} 种）</span>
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

export function renderEngineeringInner(data) {
  const topConvs = Array.isArray(data.topConvs) ? data.topConvs : [];
  const sw = data.swarm || {};
  const weekly = Array.isArray(data.weeklyModels) ? data.weeklyModels : [];
  const sortedConvs = [...topConvs].sort((a, b) => Number(b.fresh || 0) - Number(a.fresh || 0));
  const maxMetric = Math.max(1, ...sortedConvs.map((c) => Number(c.fresh || 0)));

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
      <section class="surface" data-mod-id="sec-eng-convs">
        <div class="section-head">
          <div class="sec-title-line">
            <h2 class="section-title">${uiIcon('swords', 16)} <span>年度史诗战局</span></h2>
          </div>
          ${sw.subs ? `<span class="sec-chip" title="主指挥 ${sw.parents || 0} 场 · 派生子代理 ${sw.subs} 个 · 单场峰值 ${sw.maxChildren || 0}">${uiIcon('tree', 11)} ${sw.subs} 子代理 · 峰 ${sw.maxChildren || 0}</span>` : ''}
        </div>
        <div class="eng-list">${sortedConvs
          .slice(0, 4)
          .map((c) => {
            const pct = Math.max(4, Math.round((Number(c.fresh || 0) / maxMetric) * 100));
            const canInspect = Boolean(c.id && data.convDetails?.[c.id]);
            const brandCol = getModelBrandSpec(c.topModel).color || '#3de066';
            return `
              <div class="eng-row ${canInspect ? 'is-clickable' : ''}" ${
                canInspect ? `data-conv-id="${escapeHtml(c.id)}" tabindex="0" role="button"` : ''
              } data-tip="${escapeHtml(c.title)} · 净耗 ${fmtNum(c.fresh)} · ${(c.calls || 0).toLocaleString()} 轮" data-tip-color="${escapeHtml(brandCol)}" data-tip-hint="${canInspect ? '点击打开单场对话详情' : ''}">
                ${renderModelLogo(c.topModel, 28, true)}
                <div class="eng-row-main">
                  <div class="eng-top">
                    <span class="eng-title">${escapeHtml(c.title)}</span>
                    <span class="eng-metrics-pair">
                      <span class="eng-metric">${uiIcon('output', 11)} ${fmtNum(c.fresh)}</span>
                      <span class="ic-num">${uiIcon('bolt', 10)} ${(c.calls || 0).toLocaleString()}</span>
                    </span>
                  </div>
                  <div class="eng-bar-bg"><div class="eng-bar-fill" style="width:${pct}%;background:${escapeHtml(brandCol)}"></div></div>
                </div>
              </div>`;
          })
          .join('')}</div>
      </section>

      <section class="surface" data-mod-id="sec-eng-trends">
        <div class="section-head">
          <div class="sec-title-line">
            <h2 class="section-title">${uiIcon('bars', 16)} <span>周算力演进</span></h2>
          </div>
        </div>
        ${renderWeeklyModelsSvg(weekly, fmtNum)}
        <div class="weekly-logo-legend">
          ${weeklySeen
            .slice(0, 7)
            .map((m) => `<span class="weekly-logo-item" title="${escapeHtml(m.model)}">${renderModelLogo(m.model, 24, true)}</span>`)
            .join('')}
        </div>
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
    state.posterTheme || 'dark',
    state.pinnedBadges || []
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
