// Unified Smart Glassmorphic Floating Tooltip Engine
// Replaces ALL native OS browser `title` & SVG `<title>` popups with instant,
// theme-aware, collision-safe, zero-flicker spring-gliding telemetry cards & pills.

import { createSpringGroup, SPRINGS, prefersReducedMotion } from './motion.js';

const TIP_ID = 'ag-smart-tip';

function esc(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function highlightNums(text) {
  const safe = esc(text);
  // Highlight formatted metrics like $17.5k, 45.7M, 94.6%, 1,072次, 21.2h, 36.8
  return safe.replace(
    /(?<![A-Za-z0-9#])(\$?\d[\d,]*(?:\.\d+)?(?:[kMB%]|万字|万|天|小时|次|场|枚|个|周|年|h|d)?)(?![A-Za-z0-9])/g,
    '<strong class="ag-tip-num">$1</strong>'
  );
}

/**
 * Strip native HTML `title` and SVG `<title>` inside `root` into `data-tip`,
 * guaranteeing zero native browser popups ever appear.
 */
export function upgradeNativeTooltips(root = document) {
  if (!root || !root.querySelectorAll) return;

  root.querySelectorAll('[title]').forEach((el) => {
    const raw = el.getAttribute('title');
    if (raw && raw.trim()) {
      if (!el.getAttribute('data-tip')) {
        el.setAttribute('data-tip', raw.trim());
      }
      if (!el.getAttribute('aria-label') && el.tagName !== 'DIV' && el.tagName !== 'SECTION') {
        el.setAttribute('aria-label', raw.trim());
      }
    }
    el.removeAttribute('title');
  });

  root.querySelectorAll('svg title').forEach((tEl) => {
    const parent = tEl.parentElement;
    const raw = (tEl.textContent || '').trim();
    if (parent && raw) {
      if (!parent.getAttribute('data-tip')) {
        parent.setAttribute('data-tip', raw);
      }
      parent.classList.add('ag-svg-tip-target');
    }
    tEl.remove();
  });
}

function detectAccentColor(el) {
  if (!el) return '';
  const explicit = el.getAttribute('data-tip-color');
  if (explicit) return explicit;

  const st = el.getAttribute('style') || '';
  const varMatch = st.match(/--(?:cat-c|cc|ri-c|w1)\s*:\s*([^;]+)/i);
  if (varMatch) return varMatch[1].trim();

  const fill = el.getAttribute('fill');
  if (fill && /^#[0-9a-f]{3,8}$/i.test(fill) && !/^#(fff|ffffff|000|000000|64748b|94a3b8)$/i.test(fill)) {
    return fill;
  }

  const cls = typeof el.className === 'string' ? el.className : (el.className?.baseVal || '');
  if (/\bsq\b/.test(cls)) return '#3de066';
  if (/\blv-tier-10\b|\blv-10\b/.test(cls)) return '#f472b6';
  if (/\blv-tier-9\b|\blv-9\b/.test(cls)) return '#38bdf8';
  if (/\blv-tier-8\b|\blv-8\b/.test(cls)) return '#a855f7';
  if (/\blv-tier-7\b|\blv-7\b/.test(cls)) return '#10b981';
  if (/\blv-tier-6\b|\blv-6\b/.test(cls)) return '#22d3ee';
  if (/\blv-tier-5\b|\blv-5\b/.test(cls)) return '#f59e0b';
  if (/\bstreak-pill\b/.test(cls)) return '#fb923c';
  if (/\bstar-total-pill\b/.test(cls)) return '#f59e0b';
  if (/\bhr-col\b/.test(cls)) return '#3de066';
  return '';
}

function parseMetricToken(seg) {
  const s = seg.trim();
  if (!s) return null;

  // Pattern: "2,007次" or "3,421 次" or "2050次" (must check BEFORE key-value!)
  const callsOnly = s.match(/^([\d,]+)\s*(次|轮|场)$/);
  if (callsOnly) {
    const rawNum = Number(callsOnly[1].replace(/,/g, ''));
    const fmt = Number.isFinite(rawNum) ? rawNum.toLocaleString() : callsOnly[1];
    return { k: callsOnly[2] === '场' ? '对话' : '交互', v: `${fmt} ${callsOnly[2]}` };
  }

  // Pattern: "42.1M" standalone volume
  const volOnly = s.match(/^([\d.,]+[kMB])$/);
  if (volOnly) {
    return { k: '净耗', v: volOnly[1] };
  }

  // Pattern: "43.5% (12,340 次读写)"
  const pctParen = s.match(/^([\d.]+%)\s*\(([^)]+)\)$/);
  if (pctParen) {
    return { k: '占比', v: pctParen[1], extra: pctParen[2] };
  }

  // Pattern: "分类 创作工程", "模型 gemini-..."
  const namedKv = s.match(/^(分类|模型)\s+(.{1,26})$/);
  if (namedKv) {
    return { k: namedKv[1], v: namedKv[2].trim() };
  }

  // Pattern: "占比 58.4%", "净耗 45.7M", "输出 3.2M", "缓存 94.6%", "调用 32,800", "进度 5851/8000"
  const kv = s.match(/^([^\s:：0-9]{1,6})\s*[:：]?\s*(\$?[\d.,/]+(?:\s*[kMB%次场个周天年dhm万字·MAX]+)?(?:\s*\([^)]+\))?)$/);
  if (kv) {
    return { k: kv[1], v: kv[2].trim() };
  }

  return null;
}

function isBadgeToken(seg) {
  const s = seg.trim();
  return (
    /^Lv\.\d+\s*\S*$/.test(s) ||
    /^γ\s*=\s*[\d.]+$/.test(s) ||
    /^\d+\s*枚$/.test(s) ||
    /^占比\s*[\d.]+%$/.test(s) ||
    /^[\d.]+%$/.test(s)
  );
}

function buildTooltipHtml(el) {
  const raw = (el.getAttribute('data-tip') || '').trim();
  const explicitTitle = (el.getAttribute('data-tip-title') || '').trim();
  const explicitBadge = (el.getAttribute('data-tip-badge') || '').trim();
  const explicitDesc = (el.getAttribute('data-tip-desc') || '').trim();
  const hint = (el.getAttribute('data-tip-hint') || '').trim();
  const accent = detectAccentColor(el);

  if (!raw && !explicitTitle && !explicitDesc) return null;

  let title = explicitTitle;
  let badge = explicitBadge;
  let desc = explicitDesc;
  const metrics = [];

  if (raw && !explicitTitle) {
    if (raw.includes(' · ')) {
      const parts = raw.split(' · ').map((x) => x.trim()).filter(Boolean);
      title = parts[0] || '';
      const rest = parts.slice(1);
      const proseParts = [];
      for (const seg of rest) {
        if (!badge && isBadgeToken(seg)) {
          badge = seg;
          continue;
        }
        const m = parseMetricToken(seg);
        if (m) {
          metrics.push({ k: m.k, v: m.v });
          if (m.extra) proseParts.push(m.extra);
          continue;
        }
        proseParts.push(seg);
      }
      if (proseParts.length) {
        desc = desc ? `${desc} · ${proseParts.join(' · ')}` : proseParts.join(' · ');
      }
    } else if (raw.includes('：') && raw.length > 16) {
      const idx = raw.indexOf('：');
      title = raw.slice(0, idx).trim();
      desc = raw.slice(idx + 1).trim();
    } else if (/^[^:]{1,22}:\s*\$?[\d.,]+/.test(raw)) {
      const idx = raw.indexOf(':');
      title = raw.slice(0, idx).trim();
      const val = raw.slice(idx + 1).trim();
      const paren = val.match(/^([\d.]+%)\s*\(([^)]+)\)$/);
      if (paren) {
        badge = paren[1];
        metrics.push({ k: '读写频次', v: `${paren[2]} 次` });
      } else {
        badge = val;
      }
    } else {
      // Short single-line compact pill!
      if (!hint && !desc && !badge && raw.length <= 26) {
        return {
          mode: 'pill',
          accent,
          html: `<div class="ag-tip-pill-inner">${accent ? `<i class="ag-tip-dot" style="background:${esc(accent)}"></i>` : ''}<span>${esc(raw)}</span></div>`,
        };
      }
      title = raw;
    }
  }

  // If still super short with no desc/metrics/badge/hint, keep compact pill
  if (!desc && !metrics.length && !badge && !hint && title.length <= 26) {
    return {
      mode: 'pill',
      accent,
      html: `<div class="ag-tip-pill-inner">${accent ? `<i class="ag-tip-dot" style="background:${esc(accent)}"></i>` : ''}<span>${esc(title)}</span></div>`,
    };
  }

  const headHtml =
    title || badge
      ? `<div class="ag-tip-head">
          <div class="ag-tip-title-wrap">
            <i class="ag-tip-dot" style="background:${esc(accent || 'var(--accent)')}"></i>
            <span class="ag-tip-title">${esc(title)}</span>
          </div>
          ${badge ? `<span class="ag-tip-badge">${esc(badge)}</span>` : ''}
        </div>`
      : '';

  const metricsHtml = metrics.length
    ? `<div class="ag-tip-metrics ${metrics.length === 1 ? 'cols-1' : metrics.length === 3 ? 'cols-3' : 'cols-2'}">
        ${metrics
          .map(
            (m) => `<div class="ag-tip-stat">
              <span class="ag-tip-k">${esc(m.k)}</span>
              <strong class="ag-tip-v">${esc(m.v)}</strong>
            </div>`
          )
          .join('')}
      </div>`
    : '';

  const descHtml = desc ? `<div class="ag-tip-desc">${highlightNums(desc)}</div>` : '';
  const hintHtml = hint ? `<div class="ag-tip-hint">${esc(hint)}</div>` : '';

  return {
    mode: 'card',
    accent,
    html: `${headHtml}${metricsHtml}${descHtml}${hintHtml}`,
  };
}

let tipEl = null;
let tipBodyEl = null;
let tipArrowEl = null;
let tipSpring = null;
let activeTarget = null;
let showTimer = null;
let hideTimer = null;
let lastCloseTs = 0;
let lastPointerX = 0;
let initialized = false;

function ensureTipEl() {
  if (tipEl && tipEl.isConnected && tipBodyEl && tipBodyEl.isConnected) return tipEl;
  tipEl = document.getElementById(TIP_ID);
  if (!tipEl) {
    tipEl = document.createElement('div');
    tipEl.id = TIP_ID;
    tipEl.className = 'ag-tip';
    tipEl.setAttribute('role', 'tooltip');
    tipEl.setAttribute('aria-hidden', 'true');
    document.body.appendChild(tipEl);
  }
  tipBodyEl = tipEl.querySelector(':scope > .ag-tip-body');
  tipArrowEl = tipEl.querySelector(':scope > .ag-tip-arrow');
  if (!tipBodyEl || !tipArrowEl) {
    tipEl.innerHTML = '<div class="ag-tip-body"></div><span class="ag-tip-arrow" aria-hidden="true"></span>';
    tipBodyEl = tipEl.querySelector(':scope > .ag-tip-body');
    tipArrowEl = tipEl.querySelector(':scope > .ag-tip-arrow');
  }
  if (!tipSpring) {
    tipSpring = createSpringGroup({ x: 0, y: 0 }, SPRINGS.highlight, (cur) => {
      if (tipEl) {
        tipEl.style.transform = `translate3d(${cur.x.toFixed(1)}px, ${cur.y.toFixed(1)}px, 0)`;
      }
    });
  }
  return tipEl;
}

function findTipTarget(node) {
  let cur = node;
  while (cur && cur !== document.body && cur !== document.documentElement) {
    if (cur.nodeType === 1) {
      if (cur.hasAttribute('title')) {
        const raw = cur.getAttribute('title');
        if (raw && raw.trim()) cur.setAttribute('data-tip', raw.trim());
        cur.removeAttribute('title');
      }
      if (cur.hasAttribute('data-tip') || cur.hasAttribute('data-tip-title')) {
        return cur;
      }
    }
    cur = cur.parentElement;
  }
  return null;
}

function positionTip(target, pointerX, { glide = false } = {}) {
  const el = ensureTipEl();
  if (!target || !target.isConnected) return;

  const rect = target.getBoundingClientRect();
  if (rect.width === 0 && rect.height === 0) return;

  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const pad = 10;
  const gap = 10;

  const tw = el.offsetWidth || 220;
  const th = el.offsetHeight || 40;

  let anchorX = rect.left + rect.width / 2;
  if (rect.width > 240 && pointerX >= rect.left && pointerX <= rect.right) {
    anchorX = Math.max(rect.left + 24, Math.min(rect.right - 24, pointerX));
  }

  let left = anchorX - tw / 2;
  left = Math.max(pad, Math.min(vw - tw - pad, left));

  let placement = 'top';
  let top = rect.top - th - gap;
  if (top < pad) {
    placement = 'bottom';
    top = rect.bottom + gap;
    if (top + th > vh - pad && rect.top > vh - rect.bottom) {
      placement = 'top';
      top = Math.max(pad, rect.top - th - gap);
    }
  }

  const arrowX = Math.max(14, Math.min(tw - 14, anchorX - left));

  el.dataset.placement = placement;
  el.style.setProperty('--arrow-x', `${Math.round(arrowX)}px`);

  const targetCoords = { x: Math.round(left), y: Math.round(top) };
  if (glide && !prefersReducedMotion()) {
    tipSpring.to(targetCoords);
  } else {
    tipSpring.snap(targetCoords);
  }
}

export function hideSmartTooltip(immediate = false) {
  clearTimeout(showTimer);
  clearTimeout(hideTimer);
  activeTarget = null;
  if (!tipEl) return;
  const closeNow = () => {
    if (!tipEl) return;
    if (tipEl.classList.contains('is-open')) {
      lastCloseTs = performance.now();
    }
    tipEl.classList.remove('is-open');
    tipEl.setAttribute('aria-hidden', 'true');
  };
  if (immediate) {
    closeNow();
  } else {
    hideTimer = setTimeout(() => {
      if (!activeTarget) closeNow();
    }, 80);
  }
}

export function showVirtualTooltip(clientX, clientY, spec = {}) {
  clearTimeout(showTimer);
  clearTimeout(hideTimer);
  const el = ensureTipEl();
  const wasOpen = el.classList.contains('is-open');
  activeTarget = null;

  const title = String(spec.title || '');
  const badge = String(spec.badge || '');
  const desc = String(spec.desc || '');
  const hint = String(spec.hint || '');
  const accent = String(spec.accent || '');
  const metrics = Array.isArray(spec.metrics) ? spec.metrics : [];

  const headHtml =
    title || badge
      ? `<div class="ag-tip-head"><div class="ag-tip-title-wrap"><i class="ag-tip-dot" style="background:${esc(accent || 'var(--accent)')}"></i><span class="ag-tip-title">${esc(title)}</span></div>${badge ? `<span class="ag-tip-badge">${esc(badge)}</span>` : ''}</div>`
      : '';
  const metricsHtml = metrics.length
    ? `<div class="ag-tip-metrics ${metrics.length === 1 ? 'cols-1' : metrics.length === 3 ? 'cols-3' : 'cols-2'}">${metrics
        .map((m) => `<div class="ag-tip-stat"><span class="ag-tip-k">${esc(m.k)}</span><strong class="ag-tip-v">${esc(m.v)}</strong></div>`)
        .join('')}</div>`
    : '';
  const descHtml = desc ? `<div class="ag-tip-desc">${highlightNums(desc)}</div>` : '';
  const hintHtml = hint ? `<div class="ag-tip-hint">${esc(hint)}</div>` : '';

  el.classList.remove('is-pill');
  el.classList.add('is-card');
  if (accent) el.style.setProperty('--tip-accent', accent);
  else el.style.removeProperty('--tip-accent');
  tipBodyEl.innerHTML = `${headHtml}${metricsHtml}${descHtml}${hintHtml}`;
  el.setAttribute('aria-hidden', 'false');

  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const pad = 10;
  const gap = 14;
  const tw = el.offsetWidth || 240;
  const th = el.offsetHeight || 72;
  let left = Math.max(pad, Math.min(vw - tw - pad, clientX - tw / 2));
  let placement = 'top';
  let top = clientY - th - gap;
  if (top < pad) {
    placement = 'bottom';
    top = Math.min(vh - th - pad, clientY + gap);
  }
  const arrowX = Math.max(14, Math.min(tw - 14, clientX - left));
  el.dataset.placement = placement;
  el.style.setProperty('--arrow-x', `${Math.round(arrowX)}px`);

  const targetCoords = { x: Math.round(left), y: Math.round(top) };
  if (wasOpen && !prefersReducedMotion()) {
    tipSpring.to(targetCoords);
  } else {
    tipSpring.snap(targetCoords);
    el.classList.add('is-open');
  }
}

function showSmartTooltip(target, pointerX) {
  clearTimeout(hideTimer);
  const spec = buildTooltipHtml(target);
  if (!spec) {
    hideSmartTooltip(true);
    return;
  }

  const el = ensureTipEl();
  const wasOpen = el.classList.contains('is-open');
  const isWarm = wasOpen || performance.now() - lastCloseTs < 240;
  activeTarget = target;

  const apply = () => {
    if (activeTarget !== target || !target.isConnected) return;
    el.classList.toggle('is-pill', spec.mode === 'pill');
    el.classList.toggle('is-card', spec.mode === 'card');
    if (spec.accent) {
      el.style.setProperty('--tip-accent', spec.accent);
    } else {
      el.style.removeProperty('--tip-accent');
    }
    tipBodyEl.innerHTML = spec.html;
    el.setAttribute('aria-hidden', 'false');
    // Glide smoothly on spring when already visible; snap to trigger on cold/warm open
    positionTip(target, pointerX, { glide: wasOpen });
    if (!wasOpen) {
      requestAnimationFrame(() => {
        if (activeTarget === target) {
          positionTip(target, pointerX, { glide: false });
          el.classList.add('is-open');
        }
      });
    }
  };

  clearTimeout(showTimer);
  if (isWarm) {
    apply();
  } else {
    showTimer = setTimeout(apply, 55);
  }
}

export function initSmartTooltips() {
  if (initialized) return;
  initialized = true;
  ensureTipEl();

  document.addEventListener(
    'pointerover',
    (e) => {
      lastPointerX = e.clientX || 0;
      const target = findTipTarget(e.target);
      if (!target) {
        if (activeTarget) hideSmartTooltip(false);
        return;
      }
      if (target !== activeTarget) {
        showSmartTooltip(target, lastPointerX);
      }
    },
    true
  );

  document.addEventListener(
    'pointermove',
    (e) => {
      lastPointerX = e.clientX || 0;
      if (activeTarget && tipEl && tipEl.classList.contains('is-open')) {
        const rect = activeTarget.getBoundingClientRect();
        if (rect.width > 240) {
          positionTip(activeTarget, lastPointerX, { glide: true });
        }
      }
    },
    { passive: true }
  );

  document.addEventListener(
    'pointerout',
    (e) => {
      if (!activeTarget) return;
      const next = findTipTarget(e.relatedTarget);
      if (!next) {
        hideSmartTooltip(false);
      }
    },
    true
  );

  document.addEventListener(
    'focusin',
    (e) => {
      const target = findTipTarget(e.target);
      if (target) showSmartTooltip(target, 0);
    },
    true
  );

  document.addEventListener(
    'focusout',
    () => {
      hideSmartTooltip(true);
    },
    true
  );

  document.addEventListener('pointerdown', () => hideSmartTooltip(true), true);
  window.addEventListener('scroll', () => hideSmartTooltip(true), true);
  window.addEventListener('resize', () => hideSmartTooltip(true), { passive: true });
  window.addEventListener('blur', () => hideSmartTooltip(true));
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') hideSmartTooltip(true);
  });
}
