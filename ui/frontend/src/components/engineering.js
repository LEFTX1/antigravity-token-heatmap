import { buildContinuousScale } from '../utils/color_scale.js';
import { escapeHtml, fmtNum, isModuleRevealed } from '../utils/format.js';
import { uiIcon, renderEyeBtn, renderModelLogo, getModelBrandSpec } from '../visual/icons.js';
import { renderRichLangIcon, renderLangMascotSvg, getLangMascotMeta } from '../visual/illustrations.js';
import { getModelElementSpec, renderElementArtifactSvg } from '../visual/element_artifacts.js';
import { bindElementHoloStage } from '../visual/element_stage.js';
import { renderEditorialPoster } from '../visual/poster_renderer.js';
import {worldCount} from '../visual/observatory.js';
export {bindBattlePileCanvas} from '../visual/observatory.js';
export {bindLanguageZoo} from '../visual/habitat.js';
import { buildWeekMatrix, computeMonthLabels } from './heatmap_grid.js';
import { renderArsenalDockHtml } from './insights.js';

function classifyZooHabitat(langName = '') {
  const s = String(langName || '').toLowerCase();
  if (s.includes('html') || s.includes('markdown') || s === 'md' || s.includes('css') || s.includes('scss') || s.includes('swift') || s.includes('dart')) {
    return 'sky';
  }
  if (['powershell','ps1','shell','bash','c','c++','vue','svelte','react jsx','sql'].includes(s)) {
    return 'pond';
  }
  return 'meadow';
}

const HATCH_SIZE = 28;
// An absolute, gently saturating scale, shared by every animal across accounts.
// Unmetered write attempts contribute to size but never appear as billed tokens.
function animalGrowth(feed, name) {
  const row = feed?.[name] || {};
  const tokens = Math.max(0, Number(row.tokens) || 0);
  const writes = Math.max(0, Number(row.writes) || 0);
  const unmetered = Math.min(writes, Math.max(0, Number(row.unmetered) || 0));
  const mass = tokens / 1600000 + unmetered / 1600;
  const weight = Math.pow(mass, .58);
  const size = HATCH_SIZE + 151 * weight / (1 + weight);
  const detail = '累计写入 ' + writes.toLocaleString() + ' 次 · 分摊输出约 ' + tokens.toLocaleString() +
    ' Token' + (unmetered ? ' · 另有 ' + unmetered + ' 次未计量写入' : '');
  return {mass, size, detail};
}

export function renderLangDnaRibbon(data, ctx = {}) {
  const summary = Array.isArray(data.languages) ? data.languages : [];
  const allLangs = data.allLanguages?.length ? data.allLanguages : summary;
  const feed = data.languageGrowth;
  const growth = name => animalGrowth(feed, name);
  const arsenalDockHtml = renderArsenalDockHtml(data, {
    fmtNum,
    escapeHtml,
    collapsed: Boolean(ctx?.state?.arsenalDockCollapsed),
  });
  if (!summary.length && !arsenalDockHtml) return '';
  const distinctCount = Number(data?.summary?.distinctLangs || allLangs.length || summary.length);
  const expanded = Boolean(ctx?.state?.langRibbonExpanded) && allLangs.length > summary.length;
  let langs = summary;
  if (feed && summary.some(l=>l.breakdown?.length) && allLangs.length>summary.length) {
    const ranked = [...allLangs].sort((a,b)=>growth(b.name).mass-growth(a.name).mass);
    const keep = summary.length-1, tail=ranked.slice(keep);
    langs = expanded ? ranked : [...ranked.slice(0,keep),{
      name:'其他',color:'#64748b',breakdown:tail,
      pct:Number(tail.reduce((s,it)=>s+Number(it.pct||0),0).toFixed(1)),
      count:tail.reduce((s,it)=>s+Number(it.count||0),0)
    }];
  }

  const habitatHtml = langs
    .map((l, idx) => {
      const isOther = l.name === '其他' || l.name === 'other';
      const bd = Array.isArray(l.breakdown) ? l.breakdown : [];
      const pct = Number(l.pct || 0);
      const animal = growth(l.name);
      const mascotSz = isOther ? 32 : Number(animal.size.toFixed(2));
      const shadowW = Math.round(mascotSz * 0.64);
      const meta = getLangMascotMeta(l.name);
      const col = l.color || meta.color || '#64748b';
      const zone = isOther ? 'meadow' : classifyZooHabitat(l.name);
      const shortLbl = isOther && bd.length ? `其他+${bd.length}` : meta.short;

      // Clean initial spread positions across the 256px-tall panoramic Zoo before JS animation starts
      const initX = zone === 'pond'
        ? 78 + ((idx * 7) % 12)
        : 10 + ((idx * 19 + 7) % 80);
      const initY = zone === 'sky'
        ? 18 + ((idx * 11) % 22)
        : zone === 'pond'
          ? 74 + ((idx * 5) % 10)
          : idx === 0
            ? 74
            : 54 + ((idx * 13) % 32);

      const commonAttr = `data-zoo-animal="1" data-species="${meta.kind}" data-language="${escapeHtml(l.name)}" data-zoo-zone="${zone}" data-zoo-sz="${mascotSz}" data-zoo-idx="${idx}" style="--lm-col:${escapeHtml(col)};--lm-sz:${mascotSz}px;--lm-shw:${shadowW}px;left:${initX}%;top:${initY}%;z-index:${Math.round(initY)}"`;

      if (isOther && bd.length) {
        const preview = bd.slice(0, 6).map((x) => `${x.name} ${x.pct}%`).join(' / ');
        const tail = bd.length > 6 ? ` 等 ${bd.length} 种` : '';
        const tip = `其他 (${bd.length} 种 · ${meta.species}) · 占比 ${pct}% · 读写 ${Number(l.count || 0).toLocaleString()} 次 · 含 ${preview}${tail}`;
        const hint = expanded ? '点击收起全部语言图鉴' : `点击展开全部 ${distinctCount} 种代码语言`;
        return `<button type="button" class="zoo-critter is-other ${expanded ? 'is-active' : ''}" ${commonAttr} data-toggle-all-langs="1" data-tip-color="#64748b" data-tip="${escapeHtml(tip)}" data-tip-hint="${escapeHtml(hint)}" aria-expanded="${expanded ? 'true' : 'false'}"><span class="lm-flip"><span class="lm-sprite">${renderLangMascotSvg(l.name, col, mascotSz)}</span></span><span class="lm-shadow"></span><span class="lm-pill"><span class="lm-name">${escapeHtml(shortLbl)}</span><strong class="lm-pct">${pct}%</strong></span></button>`;
      }

      const tip = `${l.name} · 园区明星「${meta.species}」 · 读写占比 ${pct}% · ${feed?animal.detail:'暂无写入统计'}`;
      return `<div class="zoo-critter ${idx === 0 ? 'is-alpha' : ''}" ${commonAttr} data-tip-color="${escapeHtml(col)}" data-tip="${escapeHtml(tip)}" tabindex="0"><span class="lm-flip"><span class="lm-sprite">${renderLangMascotSvg(l.name, col, mascotSz)}</span></span><span class="lm-shadow"></span><span class="lm-pill"><span class="lm-name">${escapeHtml(shortLbl)}</span><strong class="lm-pct">${pct}%</strong></span></div>`;
    })
    .join('');

  const barHtml = langs
    .map((l) => {
      const isOther = l.name === '其他' || l.name === 'other';
      const bd = Array.isArray(l.breakdown) ? l.breakdown : [];
      const extra =
        isOther && bd.length
          ? ` · 含 ${bd.slice(0, 5).map((x) => `${x.name} ${x.pct}%`).join(' / ')}`
          : '';
      return `<span class="lang-seg" style="width:${Math.max(1.2, Number(l.pct || 0))}%;background:${escapeHtml(l.color || '#64748b')}" data-tip-color="${escapeHtml(l.color || '#64748b')}" title="${escapeHtml(l.name)} · 占比 ${l.pct}% · 读写 ${Number(l.count || 0).toLocaleString()} 次${escapeHtml(extra)}"></span>`;
    })
    .join('');

  const drawerHtml = expanded
    ? `<div class="lang-all-drawer" aria-label="全部代码语言清单">${langs.some(l=>l.breakdown?.length) ? '' : `<button type="button" class="mini-jump" data-toggle-all-langs="1" aria-expanded="true" aria-label="收起语言清单">${uiIcon('close',12)} 收起</button>`}${allLangs
        .map(
          (l, idx) =>
            `<span class="lang-all-item" data-tip-color="${escapeHtml(l.color || '#64748b')}" title="#${idx + 1} ${escapeHtml(l.name)} · 占比 ${l.pct}% · 读写 ${Number(l.count || 0).toLocaleString()} 次">${renderRichLangIcon(l.name, l.color || '#64748b', 18)}<span class="lang-all-name">${escapeHtml(l.name)}</span><strong class="lang-all-pct">${l.pct}%</strong><small class="lang-all-cnt">${Number(l.count || 0).toLocaleString()}</small></span>`
        )
        .join('')}</div>`
    : '';

  const zooScenerySvg = '<canvas class="habitat" aria-hidden="true"></canvas>';
  const zooBodyHtml = summary.length
    ? `<div class="lang-zoo-stage" data-zoo-stage="1" role="list" aria-label="自由漫步的代码语言动物园">
      ${zooScenerySvg}
      <div class="zoo-pen-layer">${habitatHtml}</div>
    </div>
    <div class="lang-dna-bar ribbon-bar">${barHtml}</div>
    ${drawerHtml}`
    : '';
  const selectedZoo = ctx?.state?.selectedZooLang || '';
  const zooDrawerHtml = selectedZoo ? (() => {
    const info = allLangs.find((x) => x.name === selectedZoo);
    const gRow = feed?.[selectedZoo] || {};
    const topFiles = (data.hotFiles || []).filter((f) => String(f.lang || '').toLowerCase() === selectedZoo.toLowerCase()).slice(0, 5);
    return `<div class="zoo-detail-drawer">
      <div class="zdd-head"><strong>${renderRichLangIcon(selectedZoo, info?.color || '#3de066', 18)} ${escapeHtml(selectedZoo)}</strong><span class="sec-chip">占比 ${info?.pct || 0}%</span><span class="sec-chip">写入 ${Number(gRow.writes || 0).toLocaleString()} 次</span><span class="sec-chip">分摊 ${fmtNum(gRow.tokens || 0)}</span><button type="button" class="mini-jump" data-close-zoo-lang="1">收起</button></div>
      <div class="zdd-files">${topFiles.length ? topFiles.map((f) => `<span class="sec-chip">${escapeHtml(f.name)} · ${f.writes}写/${f.reads}读</span>`).join('') : '<span class="muted">暂无该语言高频热点文件记录</span>'}</div>
    </div>`;
  })() : '';
  return `<section class="surface lang-ribbon lang-habitat-card" id="sec-lang-dna" data-mod-id="sec-lang-dna" aria-label="代码语言动物园">
    <div class="section-head">
      <div class="sec-title-line">
        <h2 class="section-title">${uiIcon('code', 16)} <span>代码语言动物园</span></h2>
        <span class="sec-chip" data-tip="按语言累计写入和编辑。每步输出 Token 均分给该步工具，只计入写入工具的份额。缺少用量时按写入次数辅助成长。百分比代表读写占比。">共 ${distinctCount} 种</span>
      </div>
    </div>
    ${zooBodyHtml}
    ${zooDrawerHtml}
    ${arsenalDockHtml}
  </section>`;
}

export function renderBattlegroundsCard(data, ctx = {}) {
  const sw = data.swarm || {};
  const revealed = isModuleRevealed(ctx?.state, 'sec-eng-convs');
  const sum = data.summary || {};
  const theme = ctx?.effectiveTheme === 'light' ? 'light' : 'dark';
  const colorMode = ctx?.state?.pileColorMode === 'lifecycle' ? 'lifecycle' : ctx?.state?.pileColorMode === 'model' ? 'model' : 'cosmic';
  const totalConvsCnt=worldCount(data);
  const isTheater=Boolean(ctx?.state?.battleExpanded);
  return `
      <section class="surface battle-deck-top" data-mod-id="sec-eng-convs">
        <div class="section-head">
          <div class="sec-title-line">
            <h2 class="section-title">${uiIcon('orbit', 16)} <span>对话星系</span></h2>
            ${renderEyeBtn('sec-eng-convs', revealed, '星图悬停战局标题')}
            <span class="sec-chip accent" title="按单场绝对 Token 演化为 7 阶天体（星尘 → 小行星/彗星 → 矮行星 → 类地星 → 气态巨星 → 环状巨星 → 伴恒星），子代理化作公转卫星 · 主指挥 ${sw.parents || 0} 场 · 子代理 ${sw.subs || 0} 个">${uiIcon('sparkles', 11)} ${totalConvsCnt} 颗对话星体${sw.subs ? ` · ${sw.subs} 子代理` : ''}</span>
          </div>
          <div class="head-controls">
            <div class="range-switch" data-seg-id="pile-filter" role="tablist" aria-label="星体筛选">
              ${[['all', '全部'], ['heavy', '500K+'], ['subagents', '含子代理'], ['starred', '星标']].map(([fk, fl]) => `<button type="button" class="range-btn ${(ctx?.state?.pileFilter || 'all') === fk ? 'active' : ''}" role="tab" aria-selected="${(ctx?.state?.pileFilter || 'all') === fk ? 'true' : 'false'}" data-pile-filter="${fk}">${fl}</button>`).join('')}
            </div>
            <button type="button" class="mini-jump ${ctx?.state?.starLabels ? 'is-active' : ''}" data-toggle-star-labels="1" title="切换显示 Top 10 行星常驻星名标签">标签${ctx?.state?.starLabels ? '10' : '5'}</button>
            <div class="range-switch" data-seg-id="pile-color" role="tablist" aria-label="星海着色模式">
              <button type="button" class="range-btn ${colorMode === 'cosmic' ? 'active' : ''}" role="tab" aria-selected="${colorMode === 'cosmic' ? 'true' : 'false'}" data-pile-color="cosmic">行星原色</button>
              <button type="button" class="range-btn ${colorMode === 'model' ? 'active' : ''}" role="tab" aria-selected="${colorMode === 'model' ? 'true' : 'false'}" data-pile-color="model">按模型</button>
              <button type="button" class="range-btn ${colorMode === 'lifecycle' ? 'active' : ''}" role="tab" aria-selected="${colorMode === 'lifecycle' ? 'true' : 'false'}" data-pile-color="lifecycle">按状态</button>
            </div>
          </div>
        </div>
        <div class="eng-convs-body is-panoramic">
          <div class="bp-stage-col">
            <div class="battle-pile-stage ${isTheater ? 'is-theater' : ''}">
              <canvas class="battle-pile-canvas" data-battle-pile="1" aria-label="对话行星模拟星图，拖动旋转，单击联动曲线，双击打开详情"></canvas>
              <div class="star-tools">
                <select class="star-select" aria-label="按净耗顺序定位对话行星"></select>
                <input type="search" class="star-find" aria-label="查找行星" placeholder="${revealed?'搜星名、标题、#序号':'搜星名、#序号'}" autocomplete="off" />
                <div class="star-pager" hidden><button type="button" data-star-prev aria-label="前一页">‹</button><span></span><button type="button" data-star-next aria-label="后一页">›</button></div>
              </div>
              <button type="button" class="star-caption" title="跳到所选行星的 Token 曲线" hidden></button>
              <div class="bp-stage-controls">
                <button type="button" class="bp-replay-btn" data-zoom-pile="in" title="放大星海镜头（放大后可拖拽漫游深空，不拦截页面滚轮）"><span>＋</span></button>
                <button type="button" class="bp-replay-btn" data-zoom-pile="out" title="缩小镜头"><span>－</span></button>
                <button type="button" class="bp-replay-btn" data-birth-pile aria-pressed="false" title="按首次活跃日期回看星系成长，同日按对话 ID 排列，大小为当前累计用量"><span>✧ 诞生</span></button>
                <button type="button" class="bp-replay-btn" data-replay-pile="1" title="重置镜头缩放、倾角与视角">${uiIcon('refresh', 11)}<span>复位</span></button>
                <button type="button" class="bp-replay-btn ${isTheater ? 'is-active' : ''}" data-expand-pile="1" aria-pressed="${isTheater ? 'true' : 'false'}" title="${isTheater ? '收起为常规全景视窗' : '一键展开星海巨幕'}">${uiIcon(isTheater ? 'shrink' : 'expand', 11)}<span>${isTheater ? '紧凑' : '巨幕'}</span></button>
              </div>
              <div class="star-history" hidden role="group" aria-label="星系诞生回放">
                <button type="button" data-birth-toggle>暂停</button>
                <div class="star-progress">
                  <div><b data-birth-date></b><span>按首次活跃点亮 · 大小为当前累计用量</span><b data-birth-count></b></div>
                  <input type="range" min="0" step="1" value="0" aria-label="星系诞生进度" data-birth-seek>
                </div>
                <button type="button" data-birth-exit>回到当前</button>
              </div>
            </div>
            <div class="battle-pile-meta" data-bp-legend="1"></div><small class="sky-hint">拖动旋转，放大后平移 · 点击星点或行星查看特写和曲线 · 双击查看对话</small>
          </div>
        </div>
      </section>
  `;
}

export function renderWeeklyTrendsCard(data, ctx = {}) {
  const rawDaily = Array.isArray(data.dailyModels) ? data.dailyModels : [];
  const rawWeekly = Array.isArray(data.weeklyModels) ? data.weeklyModels : [];
  const allModels = Array.isArray(data.models) ? data.models : [];
  const hasDaily = rawDaily.length > 0;
  const reqMode = ctx?.state?.trendsMode || (hasDaily ? 'day12' : 'week');
  const mode = !hasDaily ? 'week' : reqMode === 'day30' ? 'day30' : reqMode === 'week' ? 'week' : 'day12';

  const modelNameMap = new Map(
    allModels.map((m) => [String(m.model || ''), String(m.displayName || m.model || '')])
  );

  // Aggregate global model stats by 3D element key (merges standalone 主力模型 leaderboard!)
  const globalByElem = new Map();
  let globalFreshSum = 0;
  for (const m of allModels) {
    const fr = Number(m.fresh || 0);
    if (fr <= 0) continue;
    globalFreshSum += fr;
    const disp = String(m.displayName || m.model || '');
    const spec = getModelElementSpec(m.model, disp);
    const cur = globalByElem.get(spec.key);
    const calls = Number(m.calls || 0);
    const cacheRate = Number(m.cacheHitRate || 0);
    if (cur) {
      cur.weightedCache += cacheRate * fr;
      cur.fresh += fr;
      cur.calls += calls;
      cur.output += Number(m.output || 0);
      if (fr > cur.topFresh) {
        cur.topFresh = fr;
        cur.model = String(m.model || '');
        cur.displayName = disp;
      }
    } else {
      globalByElem.set(spec.key, {
        elemKey: spec.key,
        model: String(m.model || ''),
        displayName: disp || spec.shortLabel,
        spec,
        fresh: fr,
        topFresh: fr,
        calls,
        output: Number(m.output || 0),
        weightedCache: cacheRate * fr,
      });
    }
  }
  const globalSorted = [...globalByElem.values()].sort((a, b) => b.fresh - a.fresh);
  const canonicalRank = new Map(globalSorted.map((g, idx) => [g.elemKey, idx]));

  const rawBuckets =
    mode === 'week'
      ? rawWeekly
      : mode === 'day30'
        ? rawDaily.slice(-30)
        : rawDaily.slice(-12);

  const todayStr = String(data.today || '');
  const buckets = rawBuckets.map((b, idx) => {
    const byElem = new Map();
    for (const seg of b.segments || []) {
      const fr = Number(seg.fresh || 0);
      if (fr <= 0) continue;
      const disp = modelNameMap.get(String(seg.model || '')) || String(seg.model || '');
      const spec = getModelElementSpec(seg.model, disp);
      const cur = byElem.get(spec.key);
      if (cur) {
        cur.fresh += fr;
      } else {
        byElem.set(spec.key, {
          elemKey: spec.key,
          model: String(seg.model || ''),
          displayName: disp || spec.shortLabel,
          spec,
          fresh: fr,
        });
      }
    }
    const segsByFresh = [...byElem.values()].sort((a, b2) => b2.fresh - a.fresh);
    const segSum = segsByFresh.reduce((acc, s) => acc + s.fresh, 0);
    const totalFresh = Math.max(Number(b.totalFresh || b.total || 0), segSum);
    const label =
      mode === 'week'
        ? String(b.week || (b.weekStart ? String(b.weekStart).slice(5).replace('-', '/') : `W${idx + 1}`))
        : String(b.label || (b.date ? String(b.date).slice(5).replace('-', '/') : `D${idx + 1}`));
    const fullDate = String(b.date || b.week || label);
    return {
      key: fullDate,
      label,
      isToday: Boolean(mode !== 'week' && todayStr && b.date === todayStr),
      totalFresh,
      segs: segsByFresh,
      dom: segsByFresh[0] || null,
    };
  });

  const periodTotal = Math.max(1, buckets.reduce((acc, b) => acc + b.totalFresh, 0));
  const avgFresh = buckets.length ? Math.round(periodTotal / buckets.length) : 0;
  const peakBucket = buckets.reduce((best, b) => (b.totalFresh > (best?.totalFresh || 0) ? b : best), null);

  // Global max single-element fresh across visible columns + period element rollup
  let maxSegFresh = 1;
  const periodByElem = new Map();
  for (const b of buckets) {
    for (const seg of b.segs) {
      if (seg.fresh > maxSegFresh) maxSegFresh = seg.fresh;
      const cur = periodByElem.get(seg.elemKey);
      if (cur) {
        cur.fresh += seg.fresh;
        cur.days += 1;
      } else {
        periodByElem.set(seg.elemKey, {
          elemKey: seg.elemKey,
          model: seg.model,
          displayName: seg.displayName,
          spec: seg.spec,
          fresh: seg.fresh,
          days: 1,
        });
      }
    }
  }
  // Ensure any period-only element also gets a deterministic canonical rank
  const periodSorted = [...periodByElem.values()].sort((a, b) => b.fresh - a.fresh);
  for (const p of periodSorted) {
    if (!canonicalRank.has(p.elemKey)) {
      canonicalRank.set(p.elemKey, canonicalRank.size);
    }
  }

  // Merge legend: show all major elements ordered by canonical global rank (with full cache% + calls from 主力模型!)
  const legendSource = globalSorted.length
    ? globalSorted.map((g) => {
        const pf = periodByElem.get(g.elemKey);
        return {
          elemKey: g.elemKey,
          model: g.model,
          displayName: g.displayName,
          spec: g.spec,
          globalFresh: g.fresh,
          globalPct: globalFreshSum > 0 ? Math.round((g.fresh / globalFreshSum) * 1000) / 10 : 0,
          periodFresh: pf?.fresh || 0,
          periodPct: pf ? Math.round((pf.fresh / periodTotal) * 1000) / 10 : 0,
          cachePct: g.fresh > 0 ? Math.round(g.weightedCache / g.fresh) : 0,
          calls: g.calls,
          days: pf?.days || 0,
        };
      })
    : periodSorted.map((p) => ({
        elemKey: p.elemKey,
        model: p.model,
        displayName: p.displayName,
        spec: p.spec,
        globalFresh: p.fresh,
        globalPct: Math.round((p.fresh / periodTotal) * 1000) / 10,
        periodFresh: p.fresh,
        periodPct: Math.round((p.fresh / periodTotal) * 1000) / 10,
        cachePct: 0,
        calls: 0,
        days: p.days,
      }));

  const minSz = mode === 'day30' ? 22 : 26;
  const maxSz = mode === 'day30' ? 54 : 68;
  const colsHtml = buckets.length
    ? buckets
        .map((b,bi) => {
          const isPeak = Boolean(peakBucket && b.key === peakBucket.key && b.totalFresh > 0);
          // Pick top 3 elements for this day, then sort strictly by CANONICAL GLOBAL RANK so every element stays
          // in a consistent, predictable vertical stratum across all days (never jumping chaotically!)
          const shownSegs = b.segs
            .slice(0, 3)
            .sort((a, b2) => (canonicalRank.get(a.elemKey) ?? 99) - (canonicalRank.get(b2.elemKey) ?? 99));
          const extraCnt = Math.max(0, b.segs.length - shownSegs.length);
          const domCol = b.dom?.spec?.color || '#38bdf8';
          const domGlow = b.dom?.spec?.glow || 'rgba(56,189,248,0.32)';
          const itemsHtml = shownSegs
            .map((seg, sIdx) => {
              const frac = Math.pow(Math.max(0.01, seg.fresh / maxSegFresh), 0.44);
              const sz = Math.round(minSz + frac * (maxSz - minSz));
              const dayPct = b.totalFresh > 0 ? ((seg.fresh / b.totalFresh) * 100).toFixed(1) : '0.0';
              const tip = `${b.label} · ${seg.displayName} (${seg.spec.symbol} ${seg.spec.elementZh}) · 当${mode === 'week' ? '周' : '日'} ${fmtNum(seg.fresh)} (${dayPct}%) · 总计 ${fmtNum(b.totalFresh)}`;
              return `<div class="elem-specimen-item ${sIdx === 0 ? 'is-anchor' : 'is-companion'}" data-elem-key="${escapeHtml(seg.elemKey)}" data-tip="${escapeHtml(tip)}" data-tip-color="${escapeHtml(seg.spec.color)}" tabindex="0" role="img" aria-label="${escapeHtml(tip)}">
                ${renderElementArtifactSvg(seg.model, sz, { displayName: seg.displayName, showBadge: sz >= 36 })}
              </div>`;
            })
            .join('');

          const colFrac = (b.totalFresh / Math.max(1, peakBucket?.totalFresh || 1)).toFixed(3);
          const colTip = `${b.key} · 总净耗 ${fmtNum(b.totalFresh)} · 主力 ${b.dom ? `${b.dom.displayName} (${b.dom.spec.elementZh})` : '无'}`;
          return `<div class="elem-day-col ${isPeak ? 'is-peak' : ''} ${b.isToday ? 'is-today' : ''}" data-col-frac="${colFrac}" data-col-color="${escapeHtml(domCol)}" style="--phase:${-bi*.73}s;--column:${Math.round(150*b.totalFresh/Math.max(1,peakBucket?.totalFresh||0))}px;--dom-col:${escapeHtml(domCol)};--dom-glow:${escapeHtml(domGlow)}" data-tip="${escapeHtml(colTip)}" data-tip-color="${escapeHtml(domCol)}">
            <div class="elem-tot-val ${isPeak ? 'is-peak' : ''}">${fmtNum(b.totalFresh)}</div>
            <div class="elem-stack">
              ${itemsHtml}
              ${extraCnt > 0 ? `<span class="elem-more-dot" title="当日另有 ${extraCnt} 种辅助模型元素">+${extraCnt}</span>` : ''}
            </div>
            <div class="elem-pedestal-pad" aria-hidden="true"></div>
            <div class="elem-date-lbl">${b.isToday ? '<span class="elem-today-dot"></span>' : ''}${escapeHtml(b.label)}</div>
          </div>`;
        })
        .join('')
    : '<div class="empty-mini">暂无模型元素演进数据</div>';

  const maxGlobalPct = Math.max(1, ...legendSource.map((it) => it.globalPct || it.periodPct || 1));
  const legendHtml = legendSource
    .slice(0, 8)
    .map((it, idx) => {
      const pctShow = it.globalPct > 0 ? it.globalPct : it.periodPct;
      const barW = Math.max(6, Math.round((pctShow / maxGlobalPct) * 100));
      const cacheBadge = it.cachePct > 0 ? `<span class="elem-leg-stat" title="缓存命中率 ${it.cachePct}%">缓 ${it.cachePct}%</span>` : '';
      const callsBadge = it.calls > 0 ? `<span class="elem-leg-stat" title="累计调用 ${it.calls.toLocaleString()} 次">⚡${fmtNum(it.calls)}</span>` : '';
      const tip = `#${idx + 1} ${it.displayName} (${it.spec.symbol} ${it.spec.elementZh}) · 全周期占比 ${it.globalPct}% (${fmtNum(it.globalFresh)})${it.cachePct > 0 ? ` · 缓存 ${it.cachePct}%` : ''}${it.calls > 0 ? ` · ${it.calls.toLocaleString()} 次调用` : ''}`;
      return `<button type="button" class="elem-legend-chip is-holo-pod" data-elem-legend="${escapeHtml(it.elemKey)}" style="--el-col:${escapeHtml(it.spec.color)}" data-tip="${escapeHtml(tip)}" data-tip-color="${escapeHtml(it.spec.color)}" data-tip-hint="固定纵轴第 ${idx + 1} 层 · 悬停或点击高亮该元素跨日全息轨迹">
        <span class="elem-leg-art">${renderElementArtifactSvg(it.model, 32, { displayName: it.displayName, showBadge: false })}</span>
        <span class="elem-leg-meta">
          <span class="elem-leg-name"><em class="elem-sym-tag">${escapeHtml(it.spec.symbol)}</em>${escapeHtml(it.displayName)}<strong class="elem-leg-pct">${pctShow}%</strong></span>
          <span class="elem-leg-sub">${escapeHtml(it.spec.elementZh)}${cacheBadge}${callsBadge}</span>
          <span class="elem-leg-bar"><i style="width:${barW}%"></i></span>
        </span>
      </button>`;
    })
    .join('');

  const avgLabel = mode === 'week' ? `周均 ${fmtNum(avgFresh)}` : `日均 ${fmtNum(avgFresh)}`;
  const unitTitle = mode === 'week' ? '主力模型与元素周演进' : '主力模型与每日元素展柜';

  return `
      <section class="surface elem-showcase-card" id="sec-eng-trends" data-mod-id="sec-eng-trends">
        <div class="section-head">
          <div class="sec-title-line">
            <h2 class="section-title">${uiIcon('layers', 16)} <span>${unitTitle}</span></h2>
            ${allModels.length > 0 ? `<span class="sec-chip" title="全周期共使用 ${allModels.length} 款模型，展台按总占比由底至顶固定分层排序">${allModels.length} 款模型</span>` : ''}
            ${avgFresh > 0 ? `<span class="sec-chip" title="当前视图共 ${buckets.length} ${mode === 'week' ? '周' : '天'}平均净耗">${avgLabel}</span>` : ''}
            ${peakBucket ? `<span class="sec-chip accent" title="峰值 · ${escapeHtml(peakBucket.key)}">峰值 ${escapeHtml(peakBucket.label)} · ${fmtNum(peakBucket.totalFresh)}</span>` : ''}
          </div>
          <div class="head-controls">
            ${
              hasDaily
                ? `<div class="range-switch" data-seg-id="elem-trends-mode" role="tablist" aria-label="时间分组粒度">
                    <button type="button" class="range-btn ${mode === 'day12' ? 'active' : ''}" role="tab" aria-selected="${mode === 'day12' ? 'true' : 'false'}" data-elem-mode="day12">近12天</button>
                    <button type="button" class="range-btn ${mode === 'day30' ? 'active' : ''}" role="tab" aria-selected="${mode === 'day30' ? 'true' : 'false'}" data-elem-mode="day30">近30天</button>
                    <button type="button" class="range-btn ${mode === 'week' ? 'active' : ''}" role="tab" aria-selected="${mode === 'week' ? 'true' : 'false'}" data-elem-mode="week">按周</button>
                  </div>`
                : ''
            }
          </div>
        </div>
        <div class="elem-showcase-stage is-holo-lab ${mode === 'day30' ? 'is-dense' : ''}">
          <canvas class="elem-holo-canvas" data-elem-holo="1" aria-hidden="true"></canvas>
          <div class="elem-shelf-scroll" data-elem-scroll="1">
            <div class="elem-shelf-row">${colsHtml}</div>
          </div>
        </div>
        <div class="elem-legend-grid" role="list" aria-label="主力模型与 3D 元素实物总榜">${legendHtml}</div>
      </section>
  `;
}

export function bindElementTrendsEvents(wrap, data, { state, onModeChange } = {}) {
  if (!wrap) return;
  const sec = wrap.querySelector('#sec-eng-trends') || wrap;
  const scroller = sec.querySelector('[data-elem-scroll="1"]');
  if (scroller && scroller.scrollWidth > scroller.clientWidth + 4) {
    scroller.scrollLeft = scroller.scrollWidth;
  }

  sec.querySelectorAll('[data-elem-mode]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const next = btn.getAttribute('data-elem-mode') || 'day12';
      if (state && state.trendsMode === next) return;
      if (state) state.trendsMode = next;
      if (typeof onModeChange === 'function') onModeChange(next);
    });
  });

  const holoCtrl = bindElementHoloStage(sec);

  let pinnedKey = state?.elementPinned || '';
  if(![...sec.querySelectorAll('[data-elem-legend]')].some(el=>el.dataset.elemLegend===pinnedKey))pinnedKey='';
  const applyFocus = (key) => {
    const active = key || pinnedKey;
    sec.classList.toggle('is-elem-focus', Boolean(active));
    holoCtrl?.setFocus?.(active);
    sec.querySelectorAll('[data-elem-key]').forEach((el) => {
      const hit = !active || el.getAttribute('data-elem-key') === active;
      el.classList.toggle('is-elem-match', Boolean(active && hit));
      el.classList.toggle('is-elem-dim', Boolean(active && !hit));
    });
    sec.querySelectorAll('[data-elem-legend]').forEach((chip) => {
      const k = chip.getAttribute('data-elem-legend');
      chip.setAttribute('aria-pressed',String(k===pinnedKey));
      chip.classList.toggle('is-active', Boolean(active && k === active));
      chip.classList.toggle('is-dim', Boolean(active && k !== active));
    });
  };

  applyFocus('');
  for(const item of sec.querySelectorAll('[data-elem-key]')){
    item.addEventListener('focus',()=>applyFocus(item.dataset.elemKey));
    item.addEventListener('blur',()=>applyFocus(''));
    item.addEventListener('pointerenter',()=>applyFocus(item.dataset.elemKey));
    item.addEventListener('pointerleave',()=>applyFocus(''));
  }
  sec.querySelectorAll('[data-elem-legend]').forEach((chip) => {
    const key = chip.getAttribute('data-elem-legend') || '';
    chip.addEventListener('pointerenter', () => applyFocus(key));
    chip.addEventListener('pointerleave', () => applyFocus(''));
    chip.addEventListener('click', () => {
      pinnedKey = pinnedKey === key ? '' : key;
      if(state)state.elementPinned=pinnedKey;
      applyFocus(pinnedKey);
    });
  });
}

// Rank by period activity. Zoo sizes follow lifetime writes even in short reports.
async function posterLeader(data) {
  const langs = data.allLanguages?.length ? data.allLanguages : data.languages || [];
  const [l] = langs.flatMap(l => l.breakdown?.length ? l.breakdown : [l])
    .filter(l => l.name && !/^(其他|other)$/i.test(l.name) && (l.count > 0 || l.pct > 0))
    .sort((a,b) => b.count - a.count || b.pct - a.pct);
  if(!l)return null;
  const meta = getLangMascotMeta(l.name);
  const size = animalGrowth(data.languageGrowth, l.name).size;
  const color = /^#[0-9a-f]{6}$/i.test(l.color) ? l.color : meta.color;
  const svg = renderLangMascotSvg(l.name, color, 640)
      .replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" ');
  const img = new Image();
  img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  await img.decode();
  return { name:l.name, pct:l.pct, species:meta.species, color, img, size,
      multiple:data.languageGrowth ? size / HATCH_SIZE : null };
}

export async function generatePosterCanvas(data, { state }) {
  const layout = state.posterLayout || 'portrait';
  const theme = state.posterTheme || 'dark';
  const maskPrivate = Boolean(state.posterPrivacy);
  const annualMode = Boolean(state.posterAnnual);
  const scale = buildContinuousScale(data.days || {}, 'fresh', state.granularity);
  const { weeks } = buildWeekMatrix(data, state.rangeMode || 'auto');
  const monthLabels = computeMonthLabels(weeks);
  return renderEditorialPoster(
    {...data, posterLeader:await posterLeader(data)},
    weeks,
    monthLabels,
    scale,
    layout,
    theme,
    state.pinnedBadges || [],
    { maskPrivate, annualMode, edition:state.posterEdition, customTitle:state.posterCustomTitle, customAuthor:state.posterCustomAuthor }
  );
}

export function renderPosterModal({ state }) {
  if (!state.posterCanvas) return '';
  const group = (key, title, choices) => `<div class="ps-field"><strong>${title}</strong>
    <div class="ps-options" role="group" aria-label="${title}">${choices.map(([value,label,icon]) =>
    `<button data-poster-${key}="${value}">${icon ? uiIcon(icon,14) : '<i></i>'}${label}</button>`).join('')}</div></div>`;
  return `<div class="modal-backdrop" id="poster-backdrop">
    <div class="modal-dialog poster-dialog" role="dialog" aria-modal="true" aria-label="典藏海报工作室">
      <div class="modal-head">
        <div class="modal-title">${uiIcon('poster',17)} 典藏海报工作室 <small id="ps-dims"></small></div>
        <button class="btn ghost icon-btn" id="btn-modal-close" aria-label="关闭">${uiIcon('close',14)}</button>
      </div>
      <div class="ps-workspace">
        <div class="ps-view">
          <div class="poster-stage" tabindex="0" aria-label="海报预览，双击缩放，拖动平移"></div>
          <div class="ps-tools">
            <button type="button" id="ps-expand" aria-pressed="false">大图</button>
            <button data-zoom="fit">全图</button><button data-zoom="width">适宽</button><button data-zoom="1">原大</button>
            <span></span><button data-zoom="out" aria-label="缩小">−</button><output id="ps-percent"></output><button data-zoom="in" aria-label="放大">+</button>
          </div>
        </div>
        <aside class="ps-settings">
          ${group('layout','画幅',[['portrait','竖版','portrait'],['landscape','横版','landscape']])}
          ${group('theme','配色',[['dark','星夜'],['light','象牙'],['gold','黑金']])}
          ${group('privacy','对话标题',[['mask','隐藏','cache'],['show','显示','folder']])}
          ${group('edition','内容',[['phone','手机版','portrait'],['detail','典藏完整版','folder']])}
          <button id="btn-poster-annual">${uiIcon('calendar',14)} 年度典藏标题 <i></i></button>
          <div class="ps-guide">双击切换全图和适宽，拖动画面查看细节。缩放不影响导出清晰度。</div>
          <div class="ps-message" role="status"></div>
          <div class="ps-export">
            <button class="btn primary" id="btn-poster-copy">${uiIcon('copy',14)} 复制图片 <kbd>Ctrl+C</kbd></button>
            <button class="btn" id="btn-poster-save-local">${uiIcon('save',14)} 保存到图片目录</button>
            <button class="btn" id="btn-poster-download">${uiIcon('download',14)} 下载 PNG</button>
          </div>
        </aside>
      </div>
    </div>
  </div>`;
}
