// 3D Interactive HTML Flipbook Studio Launcher (replaces static Stories modal, zero bundle bloat)
import { uiIcon } from '../visual/icons.js';

export function renderStoriesModal(data, state, fmtNum, escapeHtml) {
  if (!state.storiesOpen) return '';
  const s = data?.summary || {};
  const isAnn = Boolean(state.flipAnnual);
  const busy = Boolean(state.flipBusy);
  const res = state.flipResult;
  const err = state.flipError;

  return `<div class="modal-backdrop" id="story-backdrop"><div class="modal-dialog tag-dialog" role="dialog" aria-modal="true" aria-label="3D 翻页互动战报工作室"><div class="modal-head"><div><div class="modal-title">${uiIcon('play', 15)} <span>3D 互动翻页战报 HTML</span></div><div class="modal-sub">10 幕立体书页翻折 · 支持拖角翻页、巅峰日揭晓与人设印章抽取（浏览器打开，0 体积限制）</div></div><button type="button" class="btn ghost icon-btn" id="btn-story-close" title="关闭">${uiIcon('close', 14)}</button></div><div class="session-badges"><span class="sec-chip">${uiIcon('calendar', 11)} ${s.activeDays || 0} 天</span><span class="sec-chip">${uiIcon('chat', 11)} ${s.mainConvs || 0} 场战役</span><span class="sec-chip">${uiIcon('bolt', 11)} ${fmtNum(s.totalProcessed)} 总吞吐</span><span class="sec-chip">${s.domainCount || 0} 实作领域</span></div><div class="dom-pick-grid"><button type="button" class="dom-pick-pill ${!isAnn ? 'active' : ''}" data-flip-annual="0"><i style="background:#3de066"></i><span>通用战绩回忆书（任意日期自然）</span></button><button type="button" class="dom-pick-pill ${isAnn ? 'active' : ''}" data-flip-annual="1"><i style="background:#fbbf24"></i><span>年度报告限定标题（如 2026 年度报告）</span></button></div>${res ? `<div class="notice-ok">已生成${res.sharePublic ? '物理脱敏安全分享版' : '自用交互版'} (${Math.round((res.bytes || 0) / 1024)} KB)：<br><code>${escapeHtml(res.filePath || '')}</code></div>` : ''}${err ? `<div class="banner-err">${escapeHtml(err)}</div>` : ''}<div class="modal-action-btns" style="display:flex;gap:8px;flex-wrap:wrap"><button type="button" class="btn primary icon-btn" id="btn-flip-open" ${busy ? 'disabled' : ''} title="自动用系统默认浏览器全屏打开，自带右上角小眼睛控制显隐">${uiIcon('play', 13)} <span>${busy ? '生成中…' : '浏览器打开 3D 翻页报告'}</span></button><button type="button" class="btn subtle icon-btn" id="btn-flip-share" ${busy ? 'disabled' : ''} title="从源码 JSON 彻底物理擦除所有对话标题、文件夹与自定义词，可放心发给朋友">${uiIcon('cache', 13)} <span>导出物理脱敏分享版 HTML</span></button><button type="button" class="btn ghost icon-btn" id="btn-story-to-poster" title="切换到 4K 静态海报工作室">${uiIcon('poster', 13)} <span>4K 静态海报</span></button></div></div></div>`;
}
