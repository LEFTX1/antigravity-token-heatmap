// Modal focus trap + focus restoration (#75), heatmap roving tabindex (#79), and keyboard shortcuts (#45)

const FOCUSABLE_SEL =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

let _savedFocusEl = null;
let _trapActive = false;

export function syncModalFocusTrap(modalRoot) {
  const backdrop = modalRoot?.querySelector?.('.modal-backdrop:last-of-type') || null;
  if (backdrop && !_trapActive) {
    _savedFocusEl = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    _trapActive = true;
    const dialog = backdrop.querySelector('.modal-dialog') || backdrop;
    if (!dialog.contains(document.activeElement)) {
      const autoTarget = dialog.querySelector('input:not([type="hidden"]), button:not([disabled])');
      autoTarget?.focus?.({ preventScroll: true });
    }
  } else if (!backdrop && _trapActive) {
    _trapActive = false;
    const el = _savedFocusEl;
    _savedFocusEl = null;
    if (el && el.isConnected) {
      el.focus?.({ preventScroll: true });
    }
  }
}

export function handleModalTabTrap(e) {
  if (e.key !== 'Tab') return false;
  const backdrop = document.querySelector('#modal-root .modal-backdrop:last-of-type');
  if (!backdrop) return false;
  const dialog = backdrop.querySelector('.modal-dialog') || backdrop;
  const items = [...dialog.querySelectorAll(FOCUSABLE_SEL)].filter(
    (el) => el.offsetParent !== null || el === document.activeElement
  );
  if (!items.length) return false;
  const first = items[0];
  const last = items[items.length - 1];
  if (e.shiftKey) {
    if (document.activeElement === first || !dialog.contains(document.activeElement)) {
      e.preventDefault();
      last.focus();
      return true;
    }
  } else if (document.activeElement === last || !dialog.contains(document.activeElement)) {
    e.preventDefault();
    first.focus();
    return true;
  }
  return false;
}

/** Roving tabindex + arrow-key navigation across 370+ heatmap cells (#79) */
export function bindHeatmapRovingTabindex(scope) {
  const body = scope?.querySelector?.('.matrix-body');
  if (!body) return;
  const cells = [...body.querySelectorAll('button.sq[data-day]')];
  if (!cells.length) return;
  const initial = cells.find((c) => c.classList.contains('selected')) || cells[cells.length - 1];
  cells.forEach((c) => c.setAttribute('tabindex', c === initial ? '0' : '-1'));
  body.addEventListener('keydown', (e) => {
    const cur = document.activeElement?.closest?.('button.sq[data-day]');
    if (!cur) return;
    const idx = cells.indexOf(cur);
    if (idx < 0) return;
    let delta = 0;
    if (e.key === 'ArrowRight') delta = 7;
    else if (e.key === 'ArrowLeft') delta = -7;
    else if (e.key === 'ArrowDown') delta = 1;
    else if (e.key === 'ArrowUp') delta = -1;
    else if (e.key === 'Home') delta = -idx;
    else if (e.key === 'End') delta = cells.length - 1 - idx;
    else return;
    e.preventDefault();
    const next = cells[Math.max(0, Math.min(cells.length - 1, idx + delta))];
    if (next && next !== cur) {
      cur.setAttribute('tabindex', '-1');
      next.setAttribute('tabindex', '0');
      next.focus();
    }
  });
  body.addEventListener('focusin', (e) => {
    const cur = e.target?.closest?.('button.sq[data-day]');
    if (!cur) return;
    cells.forEach((c) => c.setAttribute('tabindex', c === cur ? '0' : '-1'));
  });
}
