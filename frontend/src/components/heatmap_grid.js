import { buildContinuousScale, getSpectrumCss } from '../utils/color_scale.js';
import { escapeHtml, fmtNum, parseLocalDate, formatDateKey } from '../utils/format.js';
import { uiIcon, renderGammaCurveSvg, renderTierGemSvg } from '../visual/icons.js';
import { renderMedalSvg } from '../visual/medal_art.js';
import { renderMedalCatArt, MEDAL_CAT_META } from '../visual/illustrations.js';

export function applyLiveGranularityDom(data, metric, gVal) {
  const isLight = document.documentElement.dataset.theme === 'light';
  const scale = buildContinuousScale(data.days || {}, metric, gVal);
  document.querySelectorAll('.sq[data-val]').forEach((el) => {
    const val = Number(el.getAttribute('data-val') || 0);
    if (val > 0) {
      const c = scale.colorFor(val, isLight);
      el.style.background = c.bg;
      el.style.borderColor = c.border;
      el.style.color = c.fg;
      el.style.boxShadow = c.glow || '';
    }
  });
  document.querySelectorAll('.legend-tick-lbl[data-tick-idx]').forEach((el) => {
    const idx = Number(el.getAttribute('data-tick-idx'));
    if (scale.ticks[idx]) el.textContent = scale.ticks[idx].label;
  });
  const badge = document.getElementById('gran-mode-badge');
  if (badge) badge.innerHTML = `${renderGammaCurveSvg(scale.gamma)}<span>γ${scale.gamma}</span>`;
  const resetBtn = document.getElementById('btn-gran-reset');
  if (resetBtn) resetBtn.style.display = scale.granularity !== 50 ? '' : 'none';
}

export function buildWeekMatrix(data, mode = 'auto') {
  const daysMap = data.days || {};
  const todayDt = parseLocalDate(data.today || formatDateKey(new Date()));
  const firstDt = parseLocalDate(data.firstDate || data.today || formatDateKey(new Date()));

  const endDt = new Date(todayDt);
  endDt.setDate(endDt.getDate() + (6 - endDt.getDay()));

  const firstMonthStart = new Date(firstDt.getFullYear(), firstDt.getMonth(), 1);
  const autoStartDt = new Date(firstMonthStart);
  autoStartDt.setDate(autoStartDt.getDate() - autoStartDt.getDay());
  const rawAutoWeeks = Math.max(4, Math.round((endDt - autoStartDt) / 86400000 + 1) / 7);
  const wdays = Number(data.windowDays || 0);
  const autoWeeks = wdays === 7 ? 4 : wdays === 30 ? 6 : Math.min(53, Math.round(rawAutoWeeks));

  let targetWeeks = autoWeeks;
  if (mode === '3m') targetWeeks = 13;
  else if (mode === '6m') targetWeeks = 26;
  else if (mode === '1y') targetWeeks = 53;

  const startDt = new Date(endDt);
  startDt.setDate(startDt.getDate() - (targetWeeks * 7 - 1));

  const weeks = [];
  const cursor = new Date(startDt);
  for (let w = 0; w < targetWeeks; w++) {
    const col = [];
    for (let r = 0; r < 7; r++) {
      const key = formatDateKey(cursor);
      const isFuture = cursor > todayDt;
      col.push({
        key,
        dayNum: cursor.getDate(),
        month: cursor.getMonth(),
        isFuture,
        info: daysMap[key] || null,
      });
      cursor.setDate(cursor.getDate() + 1);
    }
    weeks.push(col);
  }
  return { weeks, targetWeeks, autoWeeks };
}

export function computeMonthLabels(weeks) {
  return weeks.map((col, idx) => {
    const firstOfMonth = col.find((c) => !c.isFuture && c.dayNum === 1);
    if (firstOfMonth) return `${firstOfMonth.month + 1}月`;
    if (idx === 0) {
      const nextHasFirst = weeks[1]?.some((c) => !c.isFuture && c.dayNum === 1);
      if (nextHasFirst) return '';
      const ref = col.find((c) => !c.isFuture);
      return ref ? `${ref.month + 1}月` : '';
    }
    return '';
  });
}

export function buildDayStripInnerHtml(data, selectedKey) {
  const daysMap = data.days || {};
  const selectedDay = daysMap[selectedKey] || null;
  const dayWeekdays = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
  const selWeekday = selectedKey ? dayWeekdays[parseLocalDate(selectedKey).getDay()] : '';
  const peakDate = data.peakDay && data.peakDay.date;
  const maxConvFresh =
    selectedDay && selectedDay.topConvs && selectedDay.topConvs.length
      ? Math.max(1, ...selectedDay.topConvs.map((tc) => Number(tc.fresh || 0)))
      : 1;

  if (!selectedDay) {
    return `<div class="day-strip-top"><span class="muted">${escapeHtml(selectedKey)} ${selWeekday} · 0</span></div>`;
  }
  return `
    <div class="day-strip-top">
      <div class="day-strip-date">
        <strong>${escapeHtml(selectedDay.date)}</strong>
        <span class="sec-chip">${selWeekday}</span>
        <span class="ic-num" title="交互次数">${uiIcon('bolt', 11)} ${selectedDay.calls.toLocaleString()} 次</span>
        <span class="ic-num" title="对话数">${uiIcon('chat', 11)} ${selectedDay.convs} 场</span>
      </div>
      <div class="day-jump-btns">
        ${peakDate && selectedKey !== peakDate ? `<button type="button" class="mini-jump icon-only" data-day="${escapeHtml(peakDate)}" title="跳到巅峰日">${uiIcon('peak', 12)}</button>` : ''}
        ${data.lastDate && selectedKey !== data.lastDate ? `<button type="button" class="mini-jump icon-only" data-day="${escapeHtml(data.lastDate)}" title="跳到今日">${uiIcon('calendar', 12)}</button>` : ''}
      </div>
    </div>
    <div class="day-strip-pills">
      <span class="stat-pill accent" title="净耗 Token">${uiIcon('bolt', 11)} ${fmtNum(selectedDay.fresh)} <em class="pill-k">净耗</em></span>
      <span class="stat-pill" title="生成输出">${uiIcon('output', 11)} ${fmtNum(selectedDay.output)} <em class="pill-k">输出</em></span>
      <span class="stat-pill" title="总吞吐">${uiIcon('throughput', 11)} ${fmtNum(selectedDay.total)} <em class="pill-k">吞吐</em></span>
      <span class="stat-pill" title="缓存复用">${uiIcon('cache', 11)} ${fmtNum(selectedDay.cache)} <em class="pill-k">缓存</em></span>
    </div>
    ${
      selectedDay.topConvs && selectedDay.topConvs.length
        ? `<div class="day-convs">
            ${selectedDay.topConvs
              .map((tc, idx) => {
                const pct = Math.max(6, Math.round((Number(tc.fresh || 0) / maxConvFresh) * 100));
                const canInspect = Boolean(tc.id && data.convDetails?.[tc.id]);
                return `<div class="day-conv-item ${canInspect ? 'is-clickable' : ''}" ${
                  canInspect
                    ? `data-conv-id="${escapeHtml(tc.id)}" tabindex="0" role="button" data-tip="点击透视本场对话模型与上下文明细" data-tip-color="#38bdf8"`
                    : ''
                }>
                  <div class="day-conv-row">
                    <span class="day-conv-name"><span class="idx">#${idx + 1}</span> ${escapeHtml(tc.title)}</span>
                    <span class="day-conv-val"><span class="ic-num">${uiIcon('output', 10)} ${fmtNum(tc.fresh)}</span> <span class="ic-num">${uiIcon('bolt', 10)} ${tc.calls} 轮</span></span>
                  </div>
                  <div class="day-conv-track"><div class="day-conv-fill" style="width:${pct}%"></div></div>
                </div>`;
              })
              .join('')}
          </div>`
        : ''
    }`;
}

export function renderHeatmapSection(data, { state }) {
  const daysMap = data.days || {};
  const metric = state.heatmapMetric || 'fresh';
  const isLight = document.documentElement.dataset.theme === 'light';
  const scale = buildContinuousScale(daysMap, metric, state.granularity);
  const mode = state.rangeMode || 'auto';
  const { weeks, targetWeeks, autoWeeks } = buildWeekMatrix(data, mode);
  const selectedKey = state.selectedDate || (data.peakDay && data.peakDay.date) || data.lastDate;
  const isCompact = targetWeeks <= 18;
  const isDense = targetWeeks > 30;
  const monthLabels = computeMonthLabels(weeks);

  const gridTemplate = isCompact
    ? `24px repeat(${targetWeeks}, minmax(0, ${targetWeeks <= 11 ? '38px' : '28px'}))`
    : `28px repeat(${targetWeeks}, minmax(0, 1fr))`;

  const rangeOptions = [
    ['auto', `${autoWeeks}W`],
    ['3m', '3M'],
    ['6m', '6M'],
    ['1y', '1Y'],
  ];
  const metricOptions = [
    ['fresh', 'bolt', '净耗', '按每日净耗 Token 着色'],
    ['output', 'output', '输出', '按每日生成输出着色'],
    ['calls', 'chat', '轮次', '按每日交互轮次着色'],
  ];

  const dayWeekdays = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
  const dowTotals = [0, 0, 0, 0, 0, 0, 0];
  Object.values(daysMap).forEach((d) => {
    dowTotals[parseLocalDate(d.date).getDay()] += Number(d[metric] || 0);
  });
  const topDow = dowTotals.indexOf(Math.max(...dowTotals));

  const matrixHtml = `
    <div class="heatmap-left">
      <div class="matrix-shell ${isCompact ? 'is-compact' : ''}">
        <div class="matrix-header ${isCompact ? 'is-compact' : ''}" style="grid-template-columns: ${gridTemplate};">
          <div></div>
          ${monthLabels.map((lbl) => `<div class="month-lbl">${escapeHtml(lbl)}</div>`).join('')}
        </div>

        <div class="matrix-body ${isCompact ? 'is-compact' : ''}" style="grid-template-columns: ${gridTemplate};">
          <div class="dow-col">
            <span></span><span>一</span><span></span><span>三</span><span></span><span>五</span><span></span>
          </div>
          ${weeks
            .map(
              (col) => `<div class="week-col">
                ${col
                  .map((c) => {
                    if (c.isFuture) return `<div class="sq future"></div>`;
                    const val = c.info ? Number(c.info[metric] || 0) : 0;
                    const colSpec = val > 0 ? scale.colorFor(val, isLight) : null;
                    const selCls = c.key === selectedKey ? 'selected' : '';
                    const tip = c.info
                      ? `${c.key} · 净耗 ${fmtNum(c.info.fresh)} · 输出 ${fmtNum(c.info.output)} · ${c.info.calls}次`
                      : `${c.key} · 无记录`;
                    const inlineStyle = colSpec
                      ? `background:${colSpec.bg};border-color:${colSpec.border};color:${colSpec.fg};${colSpec.glow ? `--sq-glow:${colSpec.glow};` : ''}`
                      : '';
                    return `<button type="button" class="sq ${colSpec ? 'active-sq' : 'lv0'} ${selCls} ${isDense ? 'dense' : ''}" data-day="${c.key}" ${
                      val > 0 ? `data-val="${val}"` : ''
                    } ${inlineStyle ? `style="${inlineStyle}"` : ''} data-tip="${escapeHtml(tip)}" data-tip-color="#3de066" data-tip-hint="点击查看当日明细" aria-label="${escapeHtml(tip)}">${
                      !isDense && val > 0 ? `<span class="sq-num">${c.dayNum}</span>` : ''
                    }</button>`;
                  })
                  .join('')}
              </div>`
            )
            .join('')}
        </div>
      </div>

      <div class="legend-panel">
        <div class="legend-scale-row">
          <div class="legend-zero" data-tip="无活跃记录 · 净耗 0">
            <span class="legend-box lv0"></span>
            <span class="legend-label">0</span>
          </div>
          <div class="legend-spectrum-wrap">
            <div class="legend-spectrum-bar" style="background: ${getSpectrumCss(isLight)};">
              <span class="spec-tick" style="left:25%"></span>
              <span class="spec-tick" style="left:50%"></span>
              <span class="spec-tick" style="left:75%"></span>
            </div>
            <div class="legend-tick-labels">
              ${scale.ticks
                .map((tk, i) => `<span class="legend-tick-lbl" data-tick-idx="${i}">${escapeHtml(tk.label)}</span>`)
                .join('')}
            </div>
          </div>
        </div>
        <div class="granularity-row">
          <span class="gran-ico" title="细分低区">${uiIcon('dim', 13)}</span>
          <input type="range" id="heatmap-granularity" class="gran-slider" min="0" max="100" step="1" value="${scale.granularity}" aria-label="热力图色阶颗粒度调节" />
          <span class="gran-ico" title="拉开巅峰">${uiIcon('bright', 13)}</span>
          <span class="gran-badge" id="gran-mode-badge" title="${escapeHtml(scale.modeLabel)} · γ=${scale.gamma}">${renderGammaCurveSvg(scale.gamma)}<span>γ${scale.gamma}</span></span>
          <button type="button" class="mini-jump icon-only" id="btn-gran-reset" title="重置" style="${scale.granularity !== 50 ? '' : 'display:none'}">${uiIcon('undo', 12)}</button>
        </div>
      </div>
    </div>
  `;

  const dayHtml = `
    <div class="day-strip ${isCompact ? 'is-side' : ''}">
      ${buildDayStripInnerHtml(data, selectedKey)}
    </div>
  `;

  return `
    <section class="surface" id="sec-heatmap">
      <div class="section-head">
        <div class="sec-title-line">
          <h2 class="section-title">${uiIcon('calendar', 16)} <span>能量热力图</span></h2>
          <div class="sec-badges">
            <span class="sec-chip">${escapeHtml(data.firstDate.slice(5))} → ${escapeHtml(data.lastDate.slice(5))}</span>
            ${
              Number(data.windowDays || 0) > 0
                ? `<span class="sec-chip">${Number(data.windowDays) === 7 ? '近 7 天窗' : '近 30 天窗'}</span>`
                : ''
            }
            <span class="sec-chip accent">${uiIcon('star', 11)} ${dayWeekdays[topDow]}</span>
          </div>
        </div>
        <div class="head-controls">
          <div class="range-switch" role="tablist" aria-label="热力指标">
            ${metricOptions
              .map(
                ([mid, ico, shortLbl, tip]) =>
                  `<button type="button" class="range-btn icon-tab ${metric === mid ? 'active' : ''}" data-hm-metric="${mid}" title="${escapeHtml(tip)}">${uiIcon(ico, 11)} <span>${shortLbl}</span></button>`
              )
              .join('')}
          </div>
          <div class="range-switch" role="tablist" aria-label="时间跨度">
            ${rangeOptions
              .map(
                ([id, lbl]) =>
                  `<button type="button" class="range-btn ${mode === id ? 'active' : ''}" data-range="${id}">${escapeHtml(lbl)}</button>`
              )
              .join('')}
          </div>
        </div>
      </div>

      <div class="heatmap-split ${isCompact ? 'is-compact' : ''}">
        ${matrixHtml}
        ${dayHtml}
      </div>
    </section>
  `;
}

export function renderAchievementsSection(data, { state }) {
  const badges = Array.isArray(data.achievements) ? data.achievements : [];
  if (!badges.length) return '';

  const unlockedCnt = badges.filter((b) => b.unlocked).length;
  const lockedCnt = badges.length - unlockedCnt;
  const totalStars = badges.reduce((sum, b) => sum + Number(b.level || 0), 0);
  const maxStars = badges.length * 10;
  const tierCounts = Array(11).fill(0);
  badges.forEach((b) => {
    const lv = Math.max(0, Math.min(10, Number(b.level || 0)));
    tierCounts[lv] += 1;
  });

  const catCounts = { all: badges.length, locked: lockedCnt };
  badges.forEach((b) => {
    catCounts[b.category] = (catCounts[b.category] || 0) + 1;
  });

  const catIds = ['all', 'output', 'throughput', 'rhythm', 'tools', 'agents', 'milestones'];
  if (lockedCnt > 0) catIds.push('locked');
  const cats = catIds.map((cid) => {
    const meta = MEDAL_CAT_META[cid] || { label: cid, color: '#10b981', desc: '' };
    return [cid, meta.label, catCounts[cid] || 0, meta.color, meta.desc];
  });

  const activeCat = state.badgeCat || 'all';
  const sortMode = state.badgeSort || 'default';
  const visible =
    activeCat === 'all'
      ? [...badges]
      : activeCat === 'locked'
        ? badges.filter((b) => !b.unlocked)
        : badges.filter((b) => b.category === activeCat);
  if (sortMode === 'level') {
    visible.sort((a, b) => Number(b.level || 0) - Number(a.level || 0) || Number(b.pct || 0) - Number(a.pct || 0));
  } else if (sortMode === 'near') {
    visible.sort((a, b) => {
      const aMax = Number(a.level || 0) >= Number(a.maxLevel || 10) ? -1 : Number(a.pct || 0);
      const bMax = Number(b.level || 0) >= Number(b.maxLevel || 10) ? -1 : Number(b.pct || 0);
      return bMax - aMax || Number(b.level || 0) - Number(a.level || 0);
    });
  }

  const tierSummaryPills = [
    [10, '传奇'],
    [9, '星钻'],
    [8, '紫晶'],
    [7, '翡翠'],
    [6, '铂金'],
    [5, '黄金'],
    [4, '白银'],
    [3, '青铜'],
    [2, '精钢'],
    [1, '青铁'],
  ]
    .filter(([lv]) => tierCounts[lv] > 0)
    .map(
      ([lv, nm]) =>
        `<span class="tier-pill lv-${lv}" title="Lv.${lv} ${nm} · ${tierCounts[lv]} 枚">${renderTierGemSvg(lv, 11)} ${tierCounts[lv]}</span>`
    )
    .join('');

  return `
    <section class="surface" id="sec-medals">
      <div class="section-head">
        <div class="medal-title-row">
          <h2 class="section-title">${uiIcon('crown', 17)} <span>成就殿堂</span></h2>
          <span class="star-total-pill" title="总星级">★ ${totalStars}/${maxStars}</span>
          <span class="sec-chip" title="已解锁">${unlockedCnt}/${badges.length} 已解锁</span>
        </div>
        <div class="tier-summary">${tierSummaryPills}</div>
      </div>

      <div class="medal-toolbar">
        <div class="cat-tabs" role="tablist" aria-label="勋章分类筛选">
          ${cats
            .map(
              ([cid, lbl, cnt, col, tip]) =>
                `<button type="button" class="cat-tab ${activeCat === cid ? 'active' : ''}" style="--cat-c:${col}" data-badge-cat="${cid}" data-tip-title="${escapeHtml(lbl)}" data-tip-badge="${cnt} 枚" data-tip-desc="${escapeHtml(tip)}" data-tip-color="${col}">${renderMedalCatArt(cid, 16)}<span class="cat-tab-lbl">${escapeHtml(lbl)}</span><span class="cat-tab-cnt">${cnt}</span></button>`
            )
            .join('')}
        </div>
        <div class="range-switch" role="tablist" aria-label="勋章排序">
          ${[
            ['default', 'grid', '分类', '按所属分类排列'],
            ['near', 'target', '快升级', '按距离下一阶进度排序'],
            ['level', 'sortLevel', '阶位', '按当前最高阶位排序'],
          ]
            .map(
              ([sid, ico, shortLbl, tip]) =>
                `<button type="button" class="range-btn icon-tab ${sortMode === sid ? 'active' : ''}" data-badge-sort="${sid}" title="${escapeHtml(tip)}">${uiIcon(ico, 11)} <span>${shortLbl}</span></button>`
            )
            .join('')}
        </div>
      </div>

      <div class="medal-grid">
        ${visible
          .map((b) => {
            const lv = Number(b.level || 0);
            const maxLv = Number(b.maxLevel || 10);
            const pct = Number(b.pct ?? 0);
            const catMeta = MEDAL_CAT_META[b.category] || { label: b.categoryName || '', color: '#64748b' };
            const cleanUnit = b.unit === '次' ? '次' : b.unit === '个' ? '个' : b.unit === '天' ? '天' : b.unit || '';
            const ratioTxt = lv >= maxLv ? `${b.cur}${cleanUnit} · MAX` : `${b.cur}/${b.target}${cleanUnit}`;
            const tierTipColors = { 5: '#f59e0b', 6: '#22d3ee', 7: '#10b981', 8: '#a855f7', 9: '#38bdf8', 10: '#f472b6' };
            const tipAccent = lv === 0 ? '#64748b' : (tierTipColors[lv] || catMeta.color);
            const tierLabelHtml = lv === 0 ? '未解锁' : `${renderTierGemSvg(lv, 10)} Lv.${lv}`;
            const tipState = lv === 0 ? `未解锁 · 进度 ${ratioTxt}` : `Lv.${lv} ${b.tier} · 进度 ${ratioTxt}`;
            return `<button type="button" class="medal-card lv-tier-${lv} ${lv === 0 ? 'is-locked' : ''}" data-badge-id="${escapeHtml(b.id)}" data-tip="${escapeHtml(b.title)} · ${escapeHtml(tipState)} · 分类 ${escapeHtml(b.categoryName || catMeta.label)} · ${escapeHtml(b.desc)}" data-tip-color="${tipAccent}" data-tip-hint="点击查看 10 阶晋升阶梯">
              <div class="medal-card-top">
                <span class="medal-cat-pill" style="--cc:${catMeta.color}">${renderMedalCatArt(b.category, 13)}<span>${escapeHtml(b.categoryName || catMeta.label)}</span></span>
                <span class="tier-pill lv-${lv}">${tierLabelHtml}</span>
              </div>
              <div class="medal-emblem-wrap ${lv >= 7 ? 'is-epic' : ''}">
                ${renderMedalSvg(b, 74)}
              </div>
              <div class="medal-name">${escapeHtml(b.title)}</div>
              <div class="medal-desc">${escapeHtml(b.desc)}</div>
              <div class="medal-foot">
                <div class="medal-bar-track"><div class="medal-bar-fill lv-${lv}" style="width:${pct}%"></div></div>
                <div class="medal-ratio">${escapeHtml(ratioTxt)}</div>
              </div>
            </button>`;
          })
          .join('')}
      </div>
    </section>
  `;
}

export function renderBadgeModal(data, { state }) {
  if (!state.selectedBadgeId) return '';
  const badges = Array.isArray(data.achievements) ? data.achievements : [];
  const b = badges.find((x) => x.id === state.selectedBadgeId);
  if (!b) return '';
  const lv = Number(b.level || 0);
  const maxLv = Number(b.maxLevel || 10);
  const tiers = Array.isArray(b.tiers) ? b.tiers : [];
  const tNames = Array.isArray(b.tierNames)
    ? b.tierNames
    : ['青铁', '精钢', '青铜', '白银', '黄金', '铂金', '翡翠', '紫晶', '星钻', '传奇'];

  return `
    <div class="modal-backdrop" id="badge-backdrop">
      <div class="modal-dialog badge-dialog" role="dialog" aria-modal="true" aria-label="勋章晋升详情">
        <div class="modal-head">
          <div class="modal-head-left">
            <div class="modal-title">${renderMedalCatArt(b.category, 20)} ${escapeHtml(b.title)} · <span class="tier-pill lv-${lv}">${lv === 0 ? '未解锁' : `Lv.${lv} ${escapeHtml(b.tier)}`}</span></div>
            <div class="modal-sub">${escapeHtml(b.desc)}</div>
          </div>
          <button type="button" class="btn ghost icon-btn" id="btn-badge-close" title="关闭">${uiIcon('close', 14)}</button>
        </div>

        <div class="badge-inspect-body">
          <div class="badge-hero">
            ${renderMedalSvg(b, 132)}
            <div class="badge-cur-score"><strong>${escapeHtml(String(b.cur))} ${escapeHtml(b.unit)}</strong></div>
            <div class="badge-next-hint">${
              lv >= maxLv
                ? 'MAX · 传奇满级'
                : lv === 0
                  ? `→ ${escapeHtml(tNames[0] || '青铁')} · 差 ${escapeHtml(String(Math.max(0, Number((b.target - b.cur).toFixed(2)))))} ${escapeHtml(b.unit)} (已完成 ${b.pct}%)`
                  : `→ ${escapeHtml(tNames[lv] || '')} · 差 ${escapeHtml(String(Math.max(0, Number((b.target - b.cur).toFixed(2)))))} ${escapeHtml(b.unit)}`
            }</div>
          </div>

          <div class="tier-ladder">
            ${tiers
              .map((th, idx) => {
                const stepLv = idx + 1;
                const reached = lv >= stepLv;
                const isNext = !reached && lv + 1 === stepLv;
                const rowPct = reached
                  ? 100
                  : Math.min(99, Math.max(0, Math.round((Number(b.cur || 0) / Math.max(1e-9, th)) * 100)));
                return `<div class="tier-rung ${reached ? 'reached' : isNext ? 'next' : ''}">
                  <div class="tier-rung-head">
                    <span class="tier-pill lv-${stepLv}">Lv.${stepLv} ${escapeHtml(tNames[idx] || '')}</span>
                    <span class="tier-target">${escapeHtml(String(th))}${escapeHtml(b.unit)} ${reached ? '✓' : isNext ? `${rowPct}%` : ''}</span>
                  </div>
                  <div class="medal-bar-track"><div class="medal-bar-fill lv-${reached ? stepLv : 0}" style="width:${rowPct}%"></div></div>
                </div>`;
              })
              .join('')}
          </div>
        </div>
      </div>
    </div>
  `;
}
