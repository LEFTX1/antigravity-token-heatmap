// Universal bottom-seam window-height resizer for visual canvas stages.
// Placed directly below each stage frame (never overlapping canvas HUDs/labels).
// Supports smooth pointer drag, quick -/+ steps, double-click reset, and localStorage persistence.

const STORAGE_KEY = 'th_stage_heights_v1';
let _onHeightsChange = null;
export function setStageHeightsListener(fn) {
  _onHeightsChange = typeof fn === 'function' ? fn : null;
}

export function getSavedStageHeights() {
  return readSavedHeights();
}

export function applyStageHeightPreset(preset) {
  const presets = {
    compact: { 'world-tree': 260, 'cash-vault': 230, 'lang-zoo': 210, 'battle-pile': 290 },
    standard: {},
    cinema: { 'world-tree': 540, 'cash-vault': 420, 'lang-zoo': 420, 'battle-pile': 640 },
  };
  const target = presets[preset] || {};
  for (const spec of STAGE_RESIZE_SPECS) {
    const val = Number(target[spec.key] || 0);
    document.querySelectorAll(spec.selector).forEach((stage) => {
      applyHeight(stage, spec, val, { persist: true, notify: true });
    });
    if (!document.querySelector(spec.selector)) writeSavedHeight(spec.key, val);
  }
}

export function hydrateStageHeights(serverMap) {
  if (!serverMap || typeof serverMap !== 'object') return;
  try {
    const local = readSavedHeights();
    const merged = { ...serverMap, ...local };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(merged));
  } catch {}
}

export const STAGE_RESIZE_SPECS = [
  { selector: '.world-tree-stage', key: 'world-tree', label: '世界树窗口', min: 220, max: 820, step: 70 },
  { selector: '.cash-vault-stage', key: 'cash-vault', label: '金库窗口', min: 200, max: 760, step: 70 },
  { selector: '.lang-zoo-stage', key: 'lang-zoo', label: '动物园窗口', min: 185, max: 780, step: 65 },
  { selector: '.battle-pile-stage', key: 'battle-pile', label: '星系窗口', min: 220, max: 900, step: 75 },
];

function readSavedHeights() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function writeSavedHeight(key, value) {
  try {
    const map = readSavedHeights();
    if (value && Number.isFinite(value)) map[key] = Math.round(value);
    else delete map[key];
    localStorage.setItem(STORAGE_KEY, JSON.stringify(map));
    _onHeightsChange?.(map);
  } catch {}
}

export function clearStageHeight(key) {
  if (!key) return;
  writeSavedHeight(key, 0);
}

export function syncStageGripState(stage) {
  if (!stage) return;
  const grip = stage.nextElementSibling?.classList?.contains('stage-resize-grip')
    ? stage.nextElementSibling
    : null;
  if (!grip) return;
  const hasCustom = Boolean(Number(stage.dataset.customHeight || 0));
  grip.classList.toggle('has-custom', hasCustom);
  const resetBtn = grip.querySelector('[data-srg-act="reset"]');
  if (resetBtn) resetBtn.hidden = !hasCustom;
}

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function applyHeight(stage, spec, heightPx, { persist = true, notify = true } = {}) {
  if (heightPx && Number.isFinite(heightPx)) {
    const h = Math.round(clamp(heightPx, spec.min, spec.max));
    stage.dataset.customHeight = String(h);
    stage.style.height = `${h}px`;
    stage.classList.add('has-custom-height');
    if (persist) writeSavedHeight(spec.key, h);
    syncStageGripState(stage);
    if (notify) stage.dispatchEvent(new CustomEvent('stage-resized', { detail: { height: h } }));
    return h;
  }
  delete stage.dataset.customHeight;
  stage.style.height = '';
  stage.classList.remove('has-custom-height');
  if (persist) writeSavedHeight(spec.key, 0);
  syncStageGripState(stage);
  if (notify) stage.dispatchEvent(new CustomEvent('stage-resized', { detail: { height: 0 } }));
  return 0;
}

function bindSingleStage(stage, spec, savedMap) {
  if (!stage || stage.dataset.resizerBound === spec.key) return;
  stage.dataset.resizerBound = spec.key;
  stage.classList.add('is-resizable-stage');

  // Remove any stale legacy inner grip if present
  stage.querySelector(':scope > .stage-resize-grip')?.remove();

  let grip = stage.nextElementSibling?.classList?.contains('stage-resize-grip')
    ? stage.nextElementSibling
    : null;
  if (!grip) {
    grip = document.createElement('div');
    grip.className = 'stage-resize-grip';
    grip.dataset.srgFor = spec.key;
    grip.setAttribute('role', 'separator');
    grip.setAttribute('aria-orientation', 'horizontal');
    grip.setAttribute('tabindex', '0');
    grip.setAttribute('aria-label', `调整${spec.label}高度（上下键微调，Home 复位）`);
    grip.innerHTML =
      `<div class="srg-pill">` +
        `<button type="button" class="srg-btn" data-srg-act="shrink" title="缩小${spec.label}">−</button>` +
        `<span class="srg-handle" data-srg-drag title="上下拖动自由调整${spec.label}高度 · 双击恢复自适应"><i class="srg-bar"></i><em class="srg-readout"></em></span>` +
        `<button type="button" class="srg-btn" data-srg-act="grow" title="放大${spec.label}">+</button>` +
        `<button type="button" class="srg-btn srg-reset" data-srg-act="reset" title="恢复自适应默认高度">↺</button>` +
      `</div>`;
    stage.insertAdjacentElement('afterend', grip);
  }

  const saved = Number(savedMap[spec.key] || 0);
  if (saved >= spec.min && saved <= spec.max) {
    applyHeight(stage, spec, saved, { persist: false, notify: false });
  } else {
    syncStageGripState(stage);
  }

  const readout = grip.querySelector('.srg-readout');

  const stopBubble = (e) => e.stopPropagation();
  grip.addEventListener('click', stopBubble);
  grip.addEventListener('mousedown', stopBubble);
  grip.addEventListener('pointerdown', (e) => {
    e.stopPropagation();
    const btn = e.target.closest('[data-srg-act]');
    if (btn) return;
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    e.preventDefault();

    const startY = e.clientY;
    const startH = Math.round(stage.getBoundingClientRect().height || spec.min);
    let moved = false;
    let curH = startH;

    stage.classList.add('is-resizing');
    grip.classList.add('is-dragging');
    document.body.classList.add('is-stage-resizing');
    if (readout) readout.textContent = `${startH}px`;

    try { grip.setPointerCapture(e.pointerId); } catch {}

    const onMove = (ev) => {
      const dy = ev.clientY - startY;
      if (!moved && Math.abs(dy) < 3) return;
      moved = true;
      curH = applyHeight(stage, spec, startH + dy, { persist: false, notify: true });
      if (readout) readout.textContent = `${curH}px`;
    };

    const finish = () => {
      stage.classList.remove('is-resizing');
      grip.classList.remove('is-dragging');
      document.body.classList.remove('is-stage-resizing');
      if (readout) readout.textContent = '';
      if (moved) writeSavedHeight(spec.key, curH);
      syncStageGripState(stage);
      grip.removeEventListener('pointermove', onMove);
      grip.removeEventListener('pointerup', finish);
      grip.removeEventListener('pointercancel', finish);
      try { grip.releasePointerCapture(e.pointerId); } catch {}
    };

    grip.addEventListener('pointermove', onMove);
    grip.addEventListener('pointerup', finish);
    grip.addEventListener('pointercancel', finish);
  });

  grip.addEventListener('dblclick', (e) => {
    e.stopPropagation();
    if (e.target.closest('[data-srg-act]')) return;
    applyHeight(stage, spec, 0, { persist: true, notify: true });
  });

  grip.addEventListener('keydown', (e) => {
    if (e.target.closest('[data-srg-act]')) return;
    const cur = Math.round(stage.getBoundingClientRect().height || spec.min);
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      applyHeight(stage, spec, cur + (e.shiftKey ? spec.step : 24), { persist: true, notify: true });
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      applyHeight(stage, spec, cur - (e.shiftKey ? spec.step : 24), { persist: true, notify: true });
    } else if (e.key === 'Home') {
      e.preventDefault();
      applyHeight(stage, spec, 0, { persist: true, notify: true });
    }
  });

  grip.querySelectorAll('[data-srg-act]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const act = btn.getAttribute('data-srg-act');
      const cur = Math.round(stage.getBoundingClientRect().height || spec.min);
      if (act === 'shrink') {
        applyHeight(stage, spec, cur - spec.step, { persist: true, notify: true });
      } else if (act === 'grow') {
        applyHeight(stage, spec, cur + spec.step, { persist: true, notify: true });
      } else if (act === 'reset') {
        applyHeight(stage, spec, 0, { persist: true, notify: true });
      }
    });
  });
}

export function initStageResizers(scope = document) {
  if (!scope) return;
  const savedMap = readSavedHeights();
  for (const spec of STAGE_RESIZE_SPECS) {
    const nodes = scope.matches?.(spec.selector)
      ? [scope]
      : [...scope.querySelectorAll(spec.selector)];
    for (const node of nodes) bindSingleStage(node, spec, savedMap);
  }
}
