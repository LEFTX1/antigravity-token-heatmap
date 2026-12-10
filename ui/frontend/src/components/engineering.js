import { buildContinuousScale } from '../utils/color_scale.js';
import { escapeHtml, fmtNum, isModuleRevealed } from '../utils/format.js';
import { uiIcon, renderEyeBtn, renderModelLogo, getModelBrandSpec } from '../visual/icons.js';
import { renderRichLangIcon } from '../visual/illustrations.js';
import { renderWeeklyModelsSvg } from '../visual/charts.js';
import { renderEditorialPoster } from '../visual/poster_renderer.js';
import {
  collectBattleSpheres,
  buildSpherePileLayout,
  drawSpherePileStage,
  hitTestSpherePile,
  resolveSphereColor,
} from '../visual/sphere_pile.js';
import { showVirtualTooltip, hideSmartTooltip } from '../utils/tooltip.js';
import { buildWeekMatrix, computeMonthLabels } from './heatmap_grid.js';

export function renderLangDnaRibbon(data, ctx = {}) {
  const langs = Array.isArray(data.languages) ? data.languages : [];
  const allLangs = Array.isArray(data.allLanguages) && data.allLanguages.length ? data.allLanguages : langs;
  if (!langs.length) return '';
  const distinctCount = Number(data?.summary?.distinctLangs || allLangs.length || langs.length);
  const expanded = Boolean(ctx?.state?.langRibbonExpanded) && allLangs.length > langs.length;
  const chipHtml = langs
    .map((l) => {
      const isOther = l.name === '其他' || l.name === 'other';
      const bd = Array.isArray(l.breakdown) ? l.breakdown : [];
      if (isOther && bd.length) {
        const preview = bd
          .slice(0, 6)
          .map((x) => `${x.name} ${x.pct}%`)
          .join(' / ');
        const tail = bd.length > 6 ? ` 等 ${bd.length} 种` : '';
        const tip = `其他 (${bd.length} 种) · 占比 ${l.pct}% · 读写 ${l.count.toLocaleString()} 次 · 含 ${preview}${tail}`;
        const hint = expanded ? '点击收起全部语言清单' : `点击展开全部 ${distinctCount} 种代码语言`;
        return `<button type="button" class="lang-badge-chip is-more ${expanded ? 'is-active' : ''}" data-toggle-all-langs="1" data-tip-color="#64748b" data-tip="${escapeHtml(tip)}" data-tip-hint="${escapeHtml(hint)}" aria-expanded="${expanded ? 'true' : 'false'}">${renderRichLangIcon(l.name, l.color || '#64748b', 20)}<span class="lang-dot-pct">${l.pct}%</span></button>`;
      }
      return `<span class="lang-badge-chip" data-tip-color="${escapeHtml(l.color || '#64748b')}" title="${escapeHtml(l.name)} · 占比 ${l.pct}% · 读写 ${l.count.toLocaleString()} 次">${renderRichLangIcon(l.name, l.color || '#64748b', 20)}<span class="lang-dot-pct">${l.pct}%</span></span>`;
    })
    .join('');

  const barHtml = langs
    .map((l) => {
      const isOther = l.name === '其他' || l.name === 'other';
      const bd = Array.isArray(l.breakdown) ? l.breakdown : [];
      const extra =
        isOther && bd.length
          ? ` · 含 ${bd
              .slice(0, 5)
              .map((x) => `${x.name} ${x.pct}%`)
              .join(' / ')}`
          : '';
      return `<span class="lang-seg" style="width:${Math.max(1.2, Number(l.pct || 0))}%;background:${escapeHtml(l.color || '#64748b')}" data-tip-color="${escapeHtml(l.color || '#64748b')}" title="${escapeHtml(l.name)} · 占比 ${l.pct}% · 读写 ${l.count.toLocaleString()} 次${escapeHtml(extra)}"></span>`;
    })
    .join('');

  const drawerHtml = expanded
    ? `<div class="lang-all-drawer" aria-label="全部代码语言清单">${allLangs
        .map(
          (l, idx) =>
            `<span class="lang-all-item" data-tip-color="${escapeHtml(l.color || '#64748b')}" title="#${idx + 1} ${escapeHtml(l.name)} · 占比 ${l.pct}% · 读写 ${l.count.toLocaleString()} 次">${renderRichLangIcon(l.name, l.color || '#64748b', 18)}<span class="lang-all-name">${escapeHtml(l.name)}</span><strong class="lang-all-pct">${l.pct}%</strong><small class="lang-all-cnt">${l.count.toLocaleString()}</small></span>`
        )
        .join('')}</div>`
    : '';

  return `<section class="surface lang-ribbon" data-mod-id="sec-lang-dna" aria-label="代码语言占比"><div class="lang-ribbon-top"><span class="lang-ribbon-ico" title="代码语言 DNA 分布 · 共 ${distinctCount} 种">${uiIcon('code', 15)}</span><span class="lang-ribbon-collapsed-lbl">代码语言 DNA 分布（${distinctCount} 种）</span><div class="lang-ribbon-chips">${chipHtml}</div></div><div class="lang-dna-bar ribbon-bar">${barHtml}</div>${drawerHtml}</section>`;
}

export function renderEngineeringInner(data, ctx = {}) {
  const topConvs = Array.isArray(data.topConvs) ? data.topConvs : [];
  const sw = data.swarm || {};
  const weekly = Array.isArray(data.weeklyModels) ? data.weeklyModels : [];
  const sortedConvs = [...topConvs].sort((a, b) => Number(b.fresh || 0) - Number(a.fresh || 0));
  const maxMetric = Math.max(1, ...sortedConvs.map((c) => Number(c.fresh || 0)));
  const revealed = isModuleRevealed(ctx?.state, 'sec-eng-convs');
  const sum = data.summary || {};
  const { items: allSpheres, counts: spCounts } = collectBattleSpheres(data, { maxSpheres: 400 });
  const totalConvsCnt = Number(spCounts?.total || allSpheres.length || sum.mainConvs || sortedConvs.length);
  const activeCnt = Number(spCounts?.active ?? sum.activeConvs ?? 0);
  const archivedCnt = Number(spCounts?.archived ?? sum.archivedConvs ?? 0);
  const deletedCnt = Number(spCounts?.deleted ?? sum.deletedConvs ?? 0);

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
            ${renderEyeBtn('sec-eng-convs', revealed, '史诗对话标题')}
          </div>
          <span class="sec-chip accent" title="全历史含现存、归档与已删除对话 · 主指挥 ${sw.parents || 0} 场 · 派生子代理 ${sw.subs || 0} 个">${uiIcon('orbit', 11)} ${totalConvsCnt} 球${sw.subs ? ` · ${sw.subs} 子代理` : ''}</span>
        </div>
        <div class="battle-pile-stage">
          <canvas class="battle-pile-canvas" data-battle-pile="1" aria-label="全部对话 2.5D 算力球体堆积图"></canvas>
        </div>
        <div class="battle-pile-meta">
          <span class="bp-stat" title="当前仍在左侧列表中活跃的对话"><i class="bp-dot active"></i>现存 <strong>${activeCnt}</strong></span>
          <span class="bp-stat" title="已归档的历史对话（同样计入球体堆积）"><i class="bp-dot archived"></i>归档 <strong>${archivedCnt}</strong></span>
          <span class="bp-stat" title="已删除但日志仍保留的历史对话"><i class="bp-dot deleted"></i>已删 <strong>${deletedCnt}</strong></span>
          <span class="bp-hint">球径 ∝ Token 净耗 · 悬停查看 · 点击钻取</span>
        </div>
        <div class="eng-list">${sortedConvs
          .slice(0, 4)
          .map((c, idx) => {
            const pct = Math.max(4, Math.round((Number(c.fresh || 0) / maxMetric) * 100));
            const canInspect = Boolean(c.id);
            const brandCol = getModelBrandSpec(c.topModel).color || '#3de066';
            const dispTitle = revealed ? c.title : `保密史诗战局 #${idx + 1}`;
            const domHint = c.workDomainLabel ? ` · ${c.workDomainLabel}` : '';
            const lc = c.lifecycle || 'active';
            const lcTag = lc === 'archived' ? '<span class="eng-life-tag is-arch">归档</span>' : lc === 'deleted' ? '<span class="eng-life-tag is-del">已删</span>' : '';
            return `<div class="eng-row ${canInspect ? 'is-clickable' : ''}" ${canInspect ? `data-conv-id="${escapeHtml(c.id)}" tabindex="0" role="button"` : ''} data-tip="${escapeHtml(dispTitle)}${escapeHtml(domHint)} · 净耗 ${fmtNum(c.fresh)} · ${(c.calls || 0).toLocaleString()} 轮" data-tip-color="${escapeHtml(brandCol)}" data-tip-hint="${canInspect ? '点击打开单场对话详情' : ''}">${renderModelLogo(c.topModel, 28, true)}<div class="eng-row-main"><div class="eng-top"><span class="eng-title">${lcTag}${escapeHtml(dispTitle)}</span><span class="eng-metrics-pair"><span class="eng-metric">${uiIcon('output', 11)} ${fmtNum(c.fresh)}</span><span class="ic-num">${uiIcon('bolt', 10)} ${(c.calls || 0).toLocaleString()}</span></span></div><div class="eng-bar-bg"><div class="eng-bar-fill" style="width:${pct}%;background:${escapeHtml(brandCol)}"></div></div></div></div>`;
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
    ${renderLangDnaRibbon(data, ctx)}
    <div class="eng-split" id="sec-engineering">
      ${renderEngineeringInner(data, ctx)}
    </div>
  `;
}

const _pileCleanup = new WeakMap();

export function bindBattlePileCanvas(scope, data, { state, effectiveTheme = 'dark', onOpenConv } = {}) {
  if (!scope || !data) return;
  const canvas = scope.querySelector('canvas[data-battle-pile="1"]');
  if (!canvas) return;

  const prevDispose = _pileCleanup.get(canvas);
  if (prevDispose) prevDispose();

  const { items: spheres } = collectBattleSpheres(data, { maxSpheres: 320 });
  const totalFresh = Math.max(1, Number(data?.summary?.totalFresh || spheres.reduce((a, b) => a + b.fresh, 0)));
  const theme = effectiveTheme === 'light' ? 'light' : 'dark';
  const pal = {
    isLight: theme === 'light',
    theme,
    hairline: theme === 'light' ? 'rgba(15,23,42,0.08)' : 'rgba(148,163,184,0.14)',
    fg: theme === 'light' ? '#0f172a' : '#f1f5f9',
    fgMuted: theme === 'light' ? '#64748b' : '#94a3b8',
  };
  let layout = null;
  let cssW = 0;
  let cssH = 0;
  let hoverId = '';
  let lastHit = null;

  const renderCanvas = () => {
    if (!canvas.isConnected) return;
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(240, Math.round(rect.width || canvas.parentElement?.clientWidth || 520));
    const h = Math.max(180, Math.round(rect.height || 228));
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    if (w !== cssW || h !== cssH || !layout) {
      cssW = w;
      cssH = h;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      layout = buildSpherePileLayout(spheres, w, h, {
        padX: 10,
        padTop: 8,
        padBottom: 10,
        maxRadius: Math.min(44, h * 0.25),
      });
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    drawSpherePileStage(ctx, layout, pal, 0, 0, {
      hoverId,
      showLabels: true,
      drawStagePlate: false,
    });
    ctx.restore();
  };

  const lcLabel = (lc) => (lc === 'archived' ? '已归档' : lc === 'deleted' ? '已删除' : '现存活跃');

  const onMove = (e) => {
    if (!layout) return;
    const rect = canvas.getBoundingClientRect();
    const lx = e.clientX - rect.left;
    const ly = e.clientY - rect.top;
    const hit = hitTestSpherePile(layout, lx, ly);
    const it = hit?.item || null;
    const nextId = it?.id || '';
    if (nextId !== hoverId) {
      hoverId = nextId;
      lastHit = hit;
      canvas.style.cursor = it ? 'pointer' : 'default';
      renderCanvas();
    }
    if (it) {
      const revealed = isModuleRevealed(state, 'sec-eng-convs');
      const sharePct = ((it.fresh / totalFresh) * 100).toFixed(1);
      const col = resolveSphereColor(it, (hit.rank || 1) - 1, theme);
      showVirtualTooltip(e.clientX, e.clientY, {
        title: revealed ? it.title : `保密战局 #${hit.rank || 1}`,
        badge: lcLabel(it.lifecycle),
        accent: col,
        metrics: [
          { k: '净耗', v: fmtNum(it.fresh) },
          { k: '占比', v: `${sharePct}%` },
          { k: '轮次', v: `${(it.calls || 0).toLocaleString()} 轮` },
        ],
        desc: [it.workDomainLabel, it.topModel].filter(Boolean).join(' · '),
        hint: '点击打开单场对话详情',
      });
    } else {
      hideSmartTooltip(false);
    }
  };

  const onLeave = () => {
    if (hoverId) {
      hoverId = '';
      lastHit = null;
      canvas.style.cursor = 'default';
      renderCanvas();
    }
    hideSmartTooltip(false);
  };

  const onClick = (e) => {
    if (!layout) return;
    const rect = canvas.getBoundingClientRect();
    const hit = hitTestSpherePile(layout, e.clientX - rect.left, e.clientY - rect.top) || lastHit;
    if (hit?.item?.id && onOpenConv) {
      hideSmartTooltip(true);
      onOpenConv(hit.item.id, isModuleRevealed(state, 'sec-eng-convs'));
    }
  };

  canvas.addEventListener('pointermove', onMove);
  canvas.addEventListener('pointerleave', onLeave);
  canvas.addEventListener('click', onClick);

  let ro = null;
  if (typeof ResizeObserver === 'function') {
    ro = new ResizeObserver(() => renderCanvas());
    ro.observe(canvas);
  }
  requestAnimationFrame(renderCanvas);

  _pileCleanup.set(canvas, () => {
    canvas.removeEventListener('pointermove', onMove);
    canvas.removeEventListener('pointerleave', onLeave);
    canvas.removeEventListener('click', onClick);
    if (ro) ro.disconnect();
  });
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
    state.pinnedBadges || [],
    { maskPrivate: Boolean(state.posterPrivacy), annualMode: Boolean(state.posterAnnual) }
  );
}

export function renderPosterModal({ state }) {
  if (!state.posterUrl) return '';
  const layout = state.posterLayout || 'portrait';
  const theme = state.posterTheme || 'dark';
  const masked = Boolean(state.posterPrivacy);
  const isAnnual = Boolean(state.posterAnnual);
  const sizeBadge = layout === 'landscape' ? '16:9 · 4K 3840×2160' : '9:16 · 4K 2160×3840';

  return `<div class="modal-backdrop" id="poster-backdrop"><div class="modal-dialog poster-dialog" role="dialog" aria-modal="true" aria-label="纪念海报工作室"><div class="modal-head"><div class="modal-title">${uiIcon('poster', 16)} <span>纪念海报</span> <span class="poster-dim-pill">${sizeBadge}</span></div><button type="button" class="btn ghost icon-btn" id="btn-modal-close" title="关闭">${uiIcon('close', 14)}</button></div><div class="poster-controls-bar"><div class="range-switch" data-seg-id="poster-layout" role="tablist" aria-label="海报版式"><button type="button" class="range-btn icon-tab ${layout === 'portrait' ? 'active' : ''}" role="tab" aria-selected="${layout === 'portrait' ? 'true' : 'false'}" data-poster-layout="portrait">${uiIcon('portrait', 12)} <span>竖屏</span></button><button type="button" class="range-btn icon-tab ${layout === 'landscape' ? 'active' : ''}" role="tab" aria-selected="${layout === 'landscape' ? 'true' : 'false'}" data-poster-layout="landscape">${uiIcon('landscape', 12)} <span>横屏</span></button></div><div class="range-switch" data-seg-id="poster-privacy" role="tablist" aria-label="隐私保护"><button type="button" class="range-btn icon-tab ${masked ? 'active' : ''}" role="tab" aria-selected="${masked ? 'true' : 'false'}" data-poster-privacy="mask" data-tip="隐藏项目文件夹名、对话标题与自定义词，适合公开分享">${uiIcon('cache', 12)} <span>隐私脱敏</span></button><button type="button" class="range-btn icon-tab ${!masked ? 'active' : ''}" role="tab" aria-selected="${!masked ? 'true' : 'false'}" data-poster-privacy="show" data-tip="在海报上显示真实代表战局与目录名">${uiIcon('folder', 12)} <span>显示战局</span></button></div><div class="range-switch" data-seg-id="poster-theme" role="tablist" aria-label="海报风格"><button type="button" class="range-btn icon-tab ${theme === 'dark' ? 'active' : ''}" role="tab" aria-selected="${theme === 'dark' ? 'true' : 'false'}" data-poster-theme="dark">${uiIcon('moon', 12)} <span>暗夜</span></button><button type="button" class="range-btn icon-tab ${theme === 'light' ? 'active' : ''}" role="tab" aria-selected="${theme === 'light' ? 'true' : 'false'}" data-poster-theme="light">${uiIcon('sun', 12)} <span>雅白</span></button><button type="button" class="range-btn icon-tab ${theme === 'gold' ? 'active' : ''}" role="tab" aria-selected="${theme === 'gold' ? 'true' : 'false'}" data-poster-theme="gold">${uiIcon('crown', 12)} <span>黑金</span></button></div><div class="range-switch" role="group" aria-label="可选年度模式"><button type="button" class="range-btn icon-tab ${isAnnual ? 'active' : ''}" id="btn-poster-annual" aria-pressed="${isAnnual ? 'true' : 'false'}" data-tip="可选切换为年度总结报告标题与版式（默认日常通用标题）">${uiIcon('calendar', 12)} <span>年度报告</span></button></div></div>${state.posterStatus ? `<div class="notice-ok">${escapeHtml(state.posterStatus)}</div>` : ''}${state.posterError ? `<div class="banner-err">${escapeHtml(state.posterError)}</div>` : ''}<div class="poster-stage ${theme === 'light' ? 'is-light' : ''}"><img src="${state.posterUrl}" alt="Antigravity AI 编程战绩海报" class="poster-img is-${layout}" /></div><div class="modal-actions"><span class="poster-kbd-hint">快捷键 <code>Ctrl+C</code> 一键复制</span><div class="modal-action-btns"><button type="button" class="btn primary icon-btn ${state.posterCopied ? 'is-success' : ''}" id="btn-poster-copy" data-tip="将高清海报 PNG 写入系统剪贴板，可直接 Ctrl+V 粘贴到微信/飞书/文档"><span class="ag-morph-ico">${uiIcon(state.posterCopied ? 'check' : 'copy', 14)}</span> <span>${state.posterCopied ? '已复制图片' : '复制图片'}</span></button><button type="button" class="btn subtle icon-btn" id="btn-poster-save-local">${uiIcon('save', 14)} <span>保存到图片目录</span></button><button type="button" class="btn ghost icon-btn" id="btn-poster-download">${uiIcon('download', 14)} <span>下载 PNG</span></button></div></div></div></div>`;
}
