// Immersive Wrapped Stories Player (6 visual-first milestone slides with Chinese labels & Top-3 Medal Podium)
import { renderMedalSvg } from '../visual/medal_art.js';
import { renderChronoEmblem, renderModelLogo, getModelBrandSpec, uiIcon } from '../visual/icons.js';
import { renderHexRadarSvg } from '../visual/charts.js';
import { renderRichLangIcon } from '../visual/illustrations.js';

export function renderStoriesModal(data, slideIdx = 0, fmtNumFn, escapeHtmlFn) {
  const s = data.summary || {};
  const peak = data.peakDay || {};
  const chrono = data.chronotype || {};
  const badges = Array.isArray(data.achievements) ? data.achievements : [];
  const models = Array.isArray(data.models) ? data.models : [];
  const radar = Array.isArray(data.radarStats) ? data.radarStats : [];
  const langs = Array.isArray(data.languages) ? data.languages : [];
  const lev = data.leverage || {};
  const api = data.apiEstimate || {};
  const totalStars = badges.reduce((sum, b) => sum + Number(b.level || 0), 0);
  const unlockedCnt = badges.filter((b) => b.unlocked).length;
  const top3Medals = [...badges]
    .sort((a, b) => Number(b.level || 0) - Number(a.level || 0) || Number(b.pct || 0) - Number(a.pct || 0))
    .slice(0, 3);
  const top4Models = models.slice(0, 4);
  const totalSlides = 6;
  const idx = Math.max(0, Math.min(totalSlides - 1, Number(slideIdx || 0)));

  const hourly = Array.isArray(chrono.hourlyCalls) ? chrono.hourlyCalls : new Array(24).fill(0);
  const maxHrV = Math.max(1, ...hourly);
  const peakHr = Number.isFinite(Number(chrono.peakHr)) ? Number(chrono.peakHr) : hourly.indexOf(maxHrV);

  const radarAvg = radar.length
    ? Math.round(radar.reduce((acc, ax) => acc + Number(ax.score || 0), 0) / radar.length)
    : 0;

  const auto = data.autonomy || {};
  const topRule0 = (data.promptPhrases?.rules || [])[0];
  const winTag = Number(data.windowDays || 0) === 7 ? '近 7 天' : Number(data.windowDays || 0) === 30 ? '近 30 天' : '';

  let bodyHtml = '';
  if (idx === 0) {
    bodyHtml = `
      <div class="story-kicker">01 · 启航印记${winTag ? ` · ${winTag}` : ''}</div>
      ${uiIcon('brand', 54, 'story-hero-ico')}
      <div class="story-big-num">${s.activeDays || 0} <small>天活跃</small></div>
      <div class="story-chips-grid">
        <div class="story-stat-card" data-tip="主指挥对话 + 派生子代理节点"><span class="story-stat-ico">${uiIcon('chat', 13)}</span><strong>${s.mainConvs || 0} + ${s.subConvs || 0}</strong><em class="story-stat-lbl">主对话 / 子代理</em></div>
        <div class="story-stat-card" data-tip="模型交互总轮次"><span class="story-stat-ico">${uiIcon('bolt', 13)}</span><strong>${(s.totalCalls || 0).toLocaleString()} 次</strong><em class="story-stat-lbl">交互总轮次</em></div>
        <div class="story-stat-card" data-tip="源码编辑写入落盘总次数"><span class="story-stat-ico">${uiIcon('code', 13)}</span><strong>${(data.tools?.writes || 0).toLocaleString()} 次</strong><em class="story-stat-lbl">代码落盘修改</em></div>
        ${
          topRule0
            ? `<div class="story-stat-card" data-tip="命中次数最多的通配符指令分类"><span class="story-stat-ico">${uiIcon('fire', 13)}</span><strong>${escapeHtmlFn(topRule0.label)} ×${topRule0.count}</strong><em class="story-stat-lbl">#1 高频指令词 (${auto.maxMin || 0}m 最长续航)</em></div>`
            : `<div class="story-stat-card" data-tip="单指令纯活跃连续自主执行纪录"><span class="story-stat-ico">${uiIcon('clock', 13)}</span><strong>${auto.maxMin || lev.longestFlowHours || 0} ${auto.maxMin ? '分钟' : '小时'}</strong><em class="story-stat-lbl">单指令最长续航</em></div>`
        }
      </div>`;
  } else if (idx === 1) {
    bodyHtml = `
      <div class="story-kicker">02 · 算力爆发</div>
      <div class="story-big-num accent">${fmtNumFn(s.totalOutput)}</div>
      <div class="story-sub-tag">缓存命中 ${s.cacheHitRate || 0}% · 省 ${fmtNumFn(s.totalCache)} 重算</div>
      <div class="story-highlight-box" data-tip="历史单日净消耗算力峰值">
        <span>${uiIcon('peak', 15)} 巅峰单日 ${escapeHtmlFn((peak.date || '—').slice(5))}</span>
        <strong>净耗 ${fmtNumFn(peak.fresh || 0)}</strong>
      </div>
      <div class="story-chips-grid">
        <div class="story-stat-card" data-tip="每输入 1 字撬动的 AI 产出字数"><span class="story-stat-ico">${uiIcon('bolt', 13)}</span><strong>1 : ${lev.charRatio || 0}</strong><em class="story-stat-lbl">人机字数杠杆</em></div>
        <div class="story-stat-card" data-tip="按公开同级 API 定价估算的缓存省费"><span class="story-stat-ico">${uiIcon('wallet', 13)}</span><strong>$${fmtNumFn(Math.round(api.savedUsd || 0))} · 省 ${Math.round(api.savedPct || 0)}%</strong><em class="story-stat-lbl">API 等效省费</em></div>
      </div>`;
  } else if (idx === 2) {
    const miniBars = hourly
      .map((v, hr) => {
        const hPct = v > 0 ? Math.max(10, Math.round((v / maxHrV) * 100)) : 6;
        const isPk = hr === peakHr;
        return `<span class="story-mini-bar ${isPk ? 'is-peak' : ''}" style="height:${hPct}%" data-tip="${String(hr).padStart(2, '0')}:00 · 交互 ${v.toLocaleString()} 次"></span>`;
      })
      .join('');
    bodyHtml = `
      <div class="story-kicker">03 · 作息基因</div>
      <div class="story-chrono-wrap">${renderChronoEmblem(chrono.icon || 'owl', 70)}</div>
      <div class="story-big-title">${escapeHtmlFn(chrono.title || '凌晨战神')}</div>
      <div class="story-mini-bars-card">
        <div class="story-mini-bars">${miniBars}</div>
        <div class="story-mini-axis"><span>00:00</span><strong>峰值 ${String(peakHr).padStart(2, '0')}:00</strong><span>23:00</span></div>
      </div>
      <div class="story-chips-grid">
        <div class="story-stat-card" data-tip="历史最长连续活跃天数"><span class="story-stat-ico">${uiIcon('peak', 13)}</span><strong>${s.longestStreak || 0} 天</strong><em class="story-stat-lbl">历史最长连击</em></div>
        <div class="story-stat-card" data-tip="当前连击与累计心流总时长"><span class="story-stat-ico">${uiIcon('fire', 13)}</span><strong>${s.currentStreak || 0} 天 · ${lev.totalFlowHours || 0}h</strong><em class="story-stat-lbl">当前连击 / 累计心流</em></div>
      </div>`;
  } else if (idx === 3) {
    const maxS = Math.max(1, ...top4Models.map((m) => Number(m.sharePct || 0)));
    bodyHtml = `
      <div class="story-kicker">04 · 主力舰队</div>
      <div class="story-models-list">
        ${top4Models
          .map((m, i) => {
            const br = getModelBrandSpec(m.model);
            const w = Math.max(10, Math.round(Math.pow(Number(m.sharePct || 0) / maxS, 0.56) * 100));
            return `<div class="story-model-row" data-tip="${escapeHtmlFn(m.displayName || m.model)} · 占比 ${m.sharePct}% · 调用 ${(m.calls || 0).toLocaleString()} 次">
              <span class="story-rank">#${i + 1}</span>
              ${renderModelLogo(m.model, 34, true)}
              <div class="story-m-info">
                <div class="story-m-name">${escapeHtmlFn(m.displayName || m.model)}</div>
                <div class="bar-track"><div class="bar-fill" style="width:${w}%;background:linear-gradient(90deg, ${br.grad[0]}, ${br.grad[1]})"></div></div>
              </div>
              <strong class="story-m-val" style="color:${br.color}">${m.sharePct}%</strong>
            </div>`;
          })
          .join('')}
      </div>
      ${
        langs.length
          ? `<div class="story-lang-row">${langs
              .slice(0, 4)
              .map(
                (l) =>
                  `<span class="lang-badge-chip">${renderRichLangIcon(l.name, l.color || '#64748b', 16)}<span class="lang-dot-pct">${l.pct}%</span></span>`
              )
              .join('')}</div>`
          : ''
      }`;
  } else if (idx === 4) {
    bodyHtml = `
      <div class="story-kicker">05 · 六维能力 <span class="story-avg-pill">综合 ${radarAvg} 分</span></div>
      <div class="story-radar-wrap">${renderHexRadarSvg(radar, 232)}</div>
      <div class="story-chips-grid">
        <div class="story-stat-card" data-tip="累计自动化工具调用"><span class="story-stat-ico">${uiIcon('terminal', 13)}</span><strong>${(data.tools?.total || 0).toLocaleString()} 次</strong><em class="story-stat-lbl">全栈工具执行</em></div>
        <div class="story-stat-card" data-tip="局部代码替换一次精准命中率"><span class="story-stat-ico">${uiIcon('cache', 13)}</span><strong>${lev.editHitRate ?? 100}%</strong><em class="story-stat-lbl">代码编辑命中率</em></div>
      </div>`;
  } else {
    // Center Podium (#1 elevated in center, #2 left, #3 right)
    const podiumOrder =
      top3Medals.length >= 3
        ? [
            { b: top3Medals[1], rank: 2, sz: 72, cls: 'side' },
            { b: top3Medals[0], rank: 1, sz: 94, cls: 'center' },
            { b: top3Medals[2], rank: 3, sz: 72, cls: 'side' },
          ]
        : top3Medals.map((b, i) => ({ b, rank: i + 1, sz: i === 0 ? 96 : 74, cls: i === 0 ? 'center' : 'side' }));
    bodyHtml = `
      <div class="story-kicker">06 · 荣耀殿堂</div>
      <div class="story-podium">
        ${podiumOrder
          .map(
            ({ b, rank, sz, cls }) => `
            <div class="story-podium-slot ${cls}">
              <span class="story-podium-rank">#${rank}</span>
              ${renderMedalSvg(b, sz)}
              <div class="story-podium-name">${escapeHtmlFn(b.title)}</div>
              <div class="story-podium-tier">Lv.${b.level} ${escapeHtmlFn(b.tier)}</div>
            </div>`
          )
          .join('')}
      </div>
      <div class="story-big-num">★ ${totalStars} <small>/ ${badges.length * 10}</small></div>
      <div class="story-sub-tag">已解锁 ${unlockedCnt} / ${badges.length} 枚成长勋章</div>
      <button type="button" class="btn primary icon-btn story-cta" id="btn-story-to-poster" data-tip="生成高清竖屏/横屏纪念海报">
        ${uiIcon('poster', 15)} <span>生成纪念海报</span>
      </button>`;
  }

  const progBars = Array.from({ length: totalSlides }, (_, i) =>
    `<button type="button" class="story-prog-seg ${i <= idx ? 'filled' : ''}" data-story-jump="${i}" aria-label="第 ${i + 1} 页"></button>`
  ).join('');

  return `
    <div class="modal-backdrop story-backdrop" id="story-backdrop">
      <div class="modal-dialog story-dialog mood-${idx}" role="dialog" aria-modal="true" aria-label="战绩回顾 Stories">
        <div class="story-prog-row">${progBars}</div>
        <div class="story-top-ctrl">
          <span class="sec-chip">${idx + 1} / ${totalSlides}${winTag ? ` · ${winTag}` : ''}</span>
          <button type="button" class="btn ghost icon-btn" id="btn-story-close" data-tip="关闭">${uiIcon('close', 14)}</button>
        </div>

        <div class="story-stage">
          ${bodyHtml}
        </div>

        <div class="story-nav-row">
          <button type="button" class="btn subtle icon-btn" id="btn-story-prev" data-tip="上一页" ${idx === 0 ? 'disabled' : ''}>${uiIcon('chevL', 15)}</button>
          <span class="story-kbd-hint">← / → 键盘翻页</span>
          <button type="button" class="btn subtle icon-btn" id="btn-story-next" data-tip="下一页" ${idx === totalSlides - 1 ? 'disabled' : ''}>${uiIcon('chevR', 15)}</button>
        </div>
      </div>
    </div>
  `;
}
