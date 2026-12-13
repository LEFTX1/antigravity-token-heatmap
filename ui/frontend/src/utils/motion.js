// Lightweight Analytical Spring Physics & Tactile Motion Engine
// Combines Jakub Krehel's precision motion principles with Animate-UI spring physics.
// Zero external dependencies, framerate-independent, interruptible with velocity preservation,
// and strictly gated behind prefers-reduced-motion.

import { fmtNum } from './format.js';

const _mqlReduce =
  typeof window !== 'undefined' && typeof window.matchMedia === 'function'
    ? window.matchMedia('(prefers-reduced-motion: reduce)')
    : null;

export function prefersReducedMotion() {
  return Boolean(_mqlReduce?.matches);
}

export const SPRINGS = {
  selection: { stiffness: 360, damping: 34, mass: 1, precision: 0.25 },
  thumb: { stiffness: 320, damping: 27, mass: 1, precision: 0.2 },
  highlight: { stiffness: 520, damping: 42, mass: 1, precision: 0.25 },
  height: { stiffness: 460, damping: 38, mass: 1, precision: 0.6 },
  number: { stiffness: 120, damping: 24, mass: 1, precision: 0.001 },
  press: { stiffness: 550, damping: 30, mass: 1, precision: 0.002 },
};

/**
 * Analytical damped harmonic oscillator evaluation at elapsed time t (seconds).
 * Returns exact { value, velocity } without numerical drift at any refresh rate.
 */
function evalSpring(x0, v0, target, t, k, c, m) {
  const disp = x0 - target;
  if (Math.abs(disp) < 1e-6 && Math.abs(v0) < 1e-6) {
    return { value: target, velocity: 0 };
  }
  const w0 = Math.sqrt(k / m);
  const zeta = c / (2 * Math.sqrt(k * m));

  if (zeta < 0.9999) {
    const wd = w0 * Math.sqrt(1 - zeta * zeta);
    const decay = Math.exp(-zeta * w0 * t);
    const cos = Math.cos(wd * t);
    const sin = Math.sin(wd * t);
    const B = (v0 + zeta * w0 * disp) / wd;
    const x = decay * (disp * cos + B * sin);
    const v = decay * ((B * wd - zeta * w0 * disp) * cos - (disp * wd + zeta * w0 * B) * sin);
    return { value: target + x, velocity: v };
  }
  if (zeta <= 1.0001) {
    const decay = Math.exp(-w0 * t);
    const B = v0 + w0 * disp;
    const x = decay * (disp + B * t);
    const v = decay * (v0 - w0 * B * t);
    return { value: target + x, velocity: v };
  }
  const sq = Math.sqrt(zeta * zeta - 1);
  const r1 = -w0 * (zeta - sq);
  const r2 = -w0 * (zeta + sq);
  const c2 = (v0 - r1 * disp) / (r2 - r1);
  const c1 = disp - c2;
  const e1 = Math.exp(r1 * t);
  const e2 = Math.exp(r2 * t);
  return {
    value: target + c1 * e1 + c2 * e2,
    velocity: c1 * r1 * e1 + c2 * r2 * e2,
  };
}

/**
 * Interruptible multi-channel spring controller.
 * Calling .to(nextTargets) mid-flight preserves exact instantaneous position & velocity.
 */
export function createSpringGroup(initial, cfg = SPRINGS.selection, onUpdate = null, onRest = null) {
  const keys = Object.keys(initial);
  const cur = { ...initial };
  const vel = Object.fromEntries(keys.map((k) => [k, 0]));
  const startVal = { ...initial };
  const startVel = Object.fromEntries(keys.map((k) => [k, 0]));
  const target = { ...initial };
  let raf = 0;
  let t0 = 0;
  let running = false;

  const sampleAt = (now) => {
    const dt = Math.max(0, Math.min(2, (now - t0) / 1000));
    const { stiffness: k, damping: c, mass: m = 1, precision: p = 0.2, maxDuration = 0.72 } = cfg;
    if (dt >= maxDuration) {
      for (const key of keys) {
        cur[key] = target[key];
        vel[key] = 0;
      }
      return true;
    }
    let settled = true;
    for (const key of keys) {
      const res = evalSpring(startVal[key], startVel[key], target[key], dt, k, c, m);
      cur[key] = res.value;
      vel[key] = res.velocity;
      if (Math.abs(res.value - target[key]) > p || Math.abs(res.velocity) > p * 4) {
        settled = false;
      }
    }
    return settled;
  };

  const stop = () => {
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
    running = false;
  };

  const tick = (now) => {
    raf = 0;
    const settled = sampleAt(now);
    if (settled) {
      for (const key of keys) {
        cur[key] = target[key];
        vel[key] = 0;
      }
      running = false;
      onUpdate?.(cur, vel, true);
      onRest?.(cur);
      return;
    }
    onUpdate?.(cur, vel, false);
    raf = requestAnimationFrame(tick);
  };

  return {
    cur,
    vel,
    isRunning: () => running,
    snap(next) {
      stop();
      for (const key of keys) {
        if (next[key] !== undefined) {
          cur[key] = next[key];
          startVal[key] = next[key];
          target[key] = next[key];
          vel[key] = 0;
          startVel[key] = 0;
        }
      }
      onUpdate?.(cur, vel, true);
    },
    to(next) {
      if (prefersReducedMotion()) {
        this.snap(next);
        onRest?.(cur);
        return;
      }
      const now = performance.now();
      if (running) sampleAt(now);
      let diff = false;
      for (const key of keys) {
        const nv = next[key] !== undefined ? next[key] : target[key];
        startVal[key] = cur[key];
        startVel[key] = vel[key];
        target[key] = nv;
        if (Math.abs(cur[key] - nv) > (cfg.precision || 0.2) || Math.abs(vel[key]) > 0.5) {
          diff = true;
        }
      }
      if (!diff) {
        this.snap(target);
        onRest?.(cur);
        return;
      }
      t0 = now;
      if (!running) {
        running = true;
        raf = requestAnimationFrame(tick);
      }
    },
    stop,
  };
}

/**
 * Suppress all CSS transitions cleanly for one paint frame during theme switches
 * so colors flip crisply without smearing across surfaces.
 */
export function suppressTransitionsOnce(mutateFn) {
  const st = document.createElement('style');
  st.id = '__ag-theme-swap-guard';
  st.textContent = '*,*::before,*::after{transition:none!important}';
  document.head.appendChild(st);
  try {
    mutateFn?.();
  } finally {
    void document.documentElement.offsetHeight;
    requestAnimationFrame(() => {
      requestAnimationFrame(() => st.remove());
    });
  }
}

// ── Shared Spring Sliding Capsule Indicator ─────────────────────────────────
// Persists geometry by data-seg-id across innerHTML re-renders so pills glide
// smoothly even when parent sections re-render.

const _segCache = new Map();
const _segControllers = new WeakMap();
const _segObservers = new WeakMap();

function measureRelative(container, item) {
  const cr = container.getBoundingClientRect();
  const ir = item.getBoundingClientRect();
  return {
    x: ir.left - cr.left + container.scrollLeft,
    y: ir.top - cr.top + container.scrollTop,
    w: ir.width,
    h: ir.height,
  };
}

export function syncSlidingIndicator(container, { immediate = false, preMeasuredGeom = null } = {}) {
  if (!container || !container.isConnected) return;
  const segId = container.getAttribute('data-seg-id') || '';
  const active = container.querySelector('.active');
  let pill = container.querySelector(':scope > .ag-seg-pill');

  if (!active) {
    if (pill) pill.style.opacity = '0';
    return;
  }

  const geom = preMeasuredGeom || measureRelative(container, active);
  if (geom.w <= 0) return;

  if (!pill) {
    pill = document.createElement('span');
    pill.className = 'ag-seg-pill';
    pill.setAttribute('aria-hidden', 'true');
    container.insertBefore(pill, container.firstChild);
  }
  container.classList.add('has-spring-pill');

  const isThumb = container.classList.contains('theme-pill');
  const activeKey =
    active.getAttribute('data-nav-sec') ||
    active.getAttribute('data-win-days') ||
    active.getAttribute('data-theme-set') ||
    active.getAttribute('data-range') ||
    active.getAttribute('data-hm-metric') ||
    active.getAttribute('data-live-scope') ||
    active.getAttribute('data-live-sort') ||
    active.getAttribute('data-live-lens') ||
    active.getAttribute('data-pile-color') ||
    active.getAttribute('data-modal-clens') ||
    active.getAttribute('data-poster-layout') ||
    active.getAttribute('data-poster-theme') ||
    active.getAttribute('data-poster-privacy') ||
    active.textContent?.trim() ||
    '';

  const applyGeom = (vals, vel) => {
    const stretch =
      isThumb && !prefersReducedMotion()
        ? 1 + Math.min(0.14, Math.abs(vel.x || 0) * 0.00018)
        : 1;
    const squash = stretch > 1 ? 1 / Math.sqrt(stretch) : 1;
    pill.style.width = `${Math.max(0, vals.w).toFixed(2)}px`;
    pill.style.height = `${Math.max(0, vals.h).toFixed(2)}px`;
    pill.style.transform =
      stretch !== 1
        ? `translate3d(${vals.x.toFixed(2)}px, ${vals.y.toFixed(2)}px, 0) scale(${stretch.toFixed(3)}, ${squash.toFixed(3)})`
        : `translate3d(${vals.x.toFixed(2)}px, ${vals.y.toFixed(2)}px, 0)`;
    pill.style.opacity = '1';
    if (segId) {
      _segCache.set(segId, { x: vals.x, y: vals.y, w: vals.w, h: vals.h, key: activeKey });
    }
  };

  let ctrl = _segControllers.get(container);
  const prev = segId ? _segCache.get(segId) : null;

  if (!ctrl) {
    const initGeom = prev ? { x: prev.x, y: prev.y, w: prev.w, h: prev.h } : geom;
    ctrl = createSpringGroup(initGeom, isThumb ? SPRINGS.thumb : SPRINGS.selection, applyGeom);
    _segControllers.set(container, ctrl);
  }

  if (immediate || !prev || prefersReducedMotion()) {
    ctrl.snap(geom);
  } else if (prev.key === activeKey && !ctrl.isRunning()) {
    ctrl.snap(geom);
  } else {
    ctrl.to(geom);
  }

  if (segId) {
    const latest = _segCache.get(segId);
    if (latest) latest.key = activeKey;
    else _segCache.set(segId, { ...geom, key: activeKey });
  }

  if (!_segObservers.has(container) && typeof ResizeObserver === 'function') {
    const ro = new ResizeObserver(() => {
      if (!container.isConnected) {
        ro.disconnect();
        return;
      }
      const act = container.querySelector('.active');
      if (act && !ctrl.isRunning()) {
        const g = measureRelative(container, act);
        if (g.w > 0) ctrl.snap(g);
      }
    });
    ro.observe(container);
    _segObservers.set(container, ro);
  }
}

export function syncAllIndicators(root = document, opts = {}) {
  if (!root || !root.querySelectorAll) return;
  const containers = Array.from(root.querySelectorAll('[data-seg-id]'));
  if (!containers.length) return;
  // Batched Read-Then-Write eliminates N*2 forced synchronous layouts across segmented controls!
  const measured = containers.map((el) => {
    const act = el.querySelector('.active');
    return { el, geom: act ? measureRelative(el, act) : null };
  });
  for (let i = 0; i < measured.length; i++) {
    const { el, geom } = measured[i];
    syncSlidingIndicator(el, { ...opts, preMeasuredGeom: geom });
  }
}

// ── KPI & Telemetry Smooth Number Interpolation ─────────────────────────────
const _numCache = new Map();
const _numSprings = new WeakMap();
let _bootRaf = 0;

function formatAnimatedValue(val, fmt) {
  switch (fmt) {
    case 'fmtNum':
      return fmtNum(Math.max(0, Math.round(val)));
    case 'int':
      return Math.max(0, Math.round(val)).toLocaleString();
    case 'wan':
      return Math.max(0, Math.round(val)).toLocaleString();
    case 'pct':
      return `${Math.max(0, Math.round(val))}%`;
    case 'pct1':
      return `${Math.max(0, val).toFixed(1)}%`;
    case 'usd':
      return `$${Math.max(0, Math.round(val)).toLocaleString()}`;
    case 'usdFmt':
      return `$${fmtNum(Math.max(0, Math.round(val)))}`;
    case 'usd2':
      return `$${Math.max(0, val).toFixed(2)}`;
    case 'ratio':
      return `1 : ${Math.max(0, Math.round(val))}`;
    case 'float1':
      return Math.max(0, val).toFixed(1);
    default:
      return String(Math.round(val));
  }
}

export function animateKpiNumbers(root = document, opts = {}) {
  if (!root || !root.querySelectorAll) return;
  const reduce = prefersReducedMotion();
  const fromZeroOnBoot = Boolean(opts.fromZeroOnBoot);
  const bootBatch = [];

  root.querySelectorAll('[data-num-key]').forEach((el, idx) => {
    const key = el.getAttribute('data-num-key');
    const raw = Number(el.getAttribute('data-num-val'));
    const fmt = el.getAttribute('data-num-fmt') || 'int';
    if (!key || !Number.isFinite(raw)) return;

    const prev = _numCache.get(key);
    _numCache.set(key, raw);

    if (reduce) {
      el.textContent = formatAnimatedValue(raw, fmt);
      return;
    }

    // First-open simultaneous silky number roll-up across all cards!
    if (prev === undefined && fromZeroOnBoot && raw > 0) {
      const delayMs = Math.min(240, idx * 24);
      el.textContent = formatAnimatedValue(0, fmt);
      bootBatch.push({ el, target: raw, fmt, delayMs });
      return;
    }

    // Skip unchanged values or non-boot initial mount
    if (prev === undefined || prev === raw) {
      el.textContent = formatAnimatedValue(raw, fmt);
      return;
    }

    const oldCtrl = _numSprings.get(el);
    if (oldCtrl) oldCtrl.stop();

    const span = Math.abs(raw - prev);
    const precision = span > 1000 ? span * 0.0008 : span > 10 ? 0.05 : 0.005;
    const ctrl = createSpringGroup(
      { v: prev },
      { ...SPRINGS.number, precision },
      (cur) => {
        if (!el.isConnected) {
          ctrl.stop();
          return;
        }
        el.textContent = formatAnimatedValue(cur.v, fmt);
      },
      () => {
        if (el.isConnected) el.textContent = formatAnimatedValue(raw, fmt);
      }
    );
    _numSprings.set(el, ctrl);
    ctrl.to({ v: raw });
  });

  if (bootBatch.length) {
    if (_bootRaf) cancelAnimationFrame(_bootRaf);
    const t0 = performance.now();
    const durMs = 620;
    const tickBoot = (now) => {
      let anyRunning = false;
      for (let i = 0; i < bootBatch.length; i++) {
        const it = bootBatch[i];
        if (!it.el.isConnected) continue;
        const elapsed = now - t0 - it.delayMs;
        if (elapsed <= 0) {
          anyRunning = true;
          continue;
        }
        const p = Math.min(1, elapsed / durMs);
        // Smooth quartic ease-out for lush deceleration at the final digits
        const eased = 1 - Math.pow(1 - p, 4);
        it.el.textContent = formatAnimatedValue(it.target * eased, it.fmt);
        if (p < 1) anyRunning = true;
        else it.el.textContent = formatAnimatedValue(it.target, it.fmt);
      }
      if (anyRunning) {
        _bootRaf = requestAnimationFrame(tickBoot);
      } else {
        _bootRaf = 0;
      }
    };
    _bootRaf = requestAnimationFrame(tickBoot);
  }
}

/**
 * Choreographed first-paint entrance stagger (fade + rise + soft de-blur, Jakub + Animate-UI feel).
 */
export function playBootEntrance(root = document) {
  if (!root || prefersReducedMotion()) return;
  const targets = [
    root.querySelector('.topbar'),
    root.querySelector('.cockpit-nav'),
    ...root.querySelectorAll('.shell-main > *'),
  ].filter(Boolean);

  targets.forEach((el, idx) => {
    const delay = Math.min(340, idx * 48);
    el.style.setProperty('--boot-delay', `${delay}ms`);
    el.classList.add('ag-boot-stagger');
    const clear = () => {
      el.classList.remove('ag-boot-stagger');
      el.style.removeProperty('--boot-delay');
    };
    el.addEventListener('animationend', clear, { once: true });
    setTimeout(clear, delay + 520);
  });
}

// ── Measured-Height Collapsible Module / Drawer ─────────────────────────────
const _heightSprings = new WeakMap();

export function animateModuleCollapse(secEl, nextCollapsed, onCommit) {
  if (!secEl) {
    onCommit?.();
    return;
  }
  const prevSpring = _heightSprings.get(secEl);
  if (prevSpring) prevSpring.stop();

  if (prefersReducedMotion()) {
    secEl.style.height = '';
    secEl.style.overflow = '';
    secEl.classList.toggle('is-collapsed', nextCollapsed);
    onCommit?.();
    return;
  }

  const fromH = secEl.getBoundingClientRect().height;
  // Measure target natural height cleanly
  secEl.style.height = '';
  secEl.style.overflow = '';
  secEl.classList.toggle('is-collapsed', nextCollapsed);
  const toH = secEl.getBoundingClientRect().height;

  if (Math.abs(fromH - toH) < 2) {
    onCommit?.();
    return;
  }

  if (nextCollapsed) {
    // Keep content visible while folding down, then hide on settle
    secEl.classList.remove('is-collapsed');
    secEl.classList.add('is-collapsing');
  } else {
    secEl.classList.add('is-expanding');
  }

  secEl.style.overflow = 'hidden';
  secEl.style.height = `${fromH.toFixed(1)}px`;

  const ctrl = createSpringGroup(
    { h: fromH },
    { ...SPRINGS.height, maxDuration: 0.42 },
    (cur) => {
      if (!secEl.isConnected) {
        ctrl.stop();
        return;
      }
      secEl.style.height = `${Math.max(0, cur.h).toFixed(1)}px`;
    },
    () => {
      if (!secEl.isConnected) return;
      secEl.style.height = '';
      secEl.style.overflow = '';
      secEl.classList.remove('is-collapsing', 'is-expanding');
      secEl.classList.toggle('is-collapsed', nextCollapsed);
      onCommit?.();
    }
  );
  _heightSprings.set(secEl, ctrl);
  ctrl.to({ h: toH });
}

export function animateDrawerReveal(drawerEl, opening, onDone) {
  if (!drawerEl) {
    onDone?.();
    return;
  }
  if (prefersReducedMotion()) {
    onDone?.();
    return;
  }
  const prevSpring = _heightSprings.get(drawerEl);
  if (prevSpring) prevSpring.stop();

  const fullH = drawerEl.scrollHeight;
  const fromH = opening ? 0 : drawerEl.getBoundingClientRect().height || fullH;
  const toH = opening ? fullH : 0;

  drawerEl.style.overflow = 'hidden';
  drawerEl.style.height = `${fromH.toFixed(1)}px`;
  drawerEl.style.opacity = opening ? '0' : '1';
  drawerEl.style.transition = 'opacity 180ms cubic-bezier(0.23, 1, 0.32, 1)';
  requestAnimationFrame(() => {
    if (drawerEl.isConnected) drawerEl.style.opacity = opening ? '1' : '0';
  });

  const ctrl = createSpringGroup(
    { h: fromH },
    { ...SPRINGS.height, maxDuration: 0.42 },
    (cur) => {
      if (!drawerEl.isConnected) {
        ctrl.stop();
        return;
      }
      drawerEl.style.height = `${Math.max(0, cur.h).toFixed(1)}px`;
    },
    () => {
      if (drawerEl.isConnected) {
        drawerEl.style.height = '';
        drawerEl.style.overflow = '';
        drawerEl.style.opacity = '';
        drawerEl.style.transition = '';
      }
      onDone?.();
    }
  );
  _heightSprings.set(drawerEl, ctrl);
  ctrl.to({ h: toH });
}

// ── Asymmetric Modal Enter / Exit + Focus Restoration ───────────────────────
let _openBackdropIds = new Set();
let _lastTriggerEl = null;
const _closingBackdrops = new Set();

export function syncModalTransitions(modalRoot) {
  if (!modalRoot) return;
  const backdrops = [...modalRoot.querySelectorAll('.modal-backdrop')];
  const currentIds = new Set(backdrops.map((b) => b.id).filter(Boolean));

  // Capture trigger focus when transitioning from 0 modals -> >=1 modal
  if (_openBackdropIds.size === 0 && currentIds.size > 0) {
    const act = document.activeElement;
    if (act && act !== document.body && !modalRoot.contains(act)) {
      _lastTriggerEl = act;
    }
  }

  // Restore focus when all modals close
  if (_openBackdropIds.size > 0 && currentIds.size === 0 && _lastTriggerEl) {
    const target = _lastTriggerEl;
    _lastTriggerEl = null;
    if (target.isConnected && typeof target.focus === 'function') {
      requestAnimationFrame(() => {
        try {
          target.focus({ preventScroll: true });
        } catch {}
      });
    }
  }

  backdrops.forEach((bd) => {
    const id = bd.id;
    const isFresh = id && !_openBackdropIds.has(id);
    if (!isFresh) {
      // Already open (internal re-render): keep settled immediately, no replay!
      bd.classList.add('is-open', 'is-settled');
    } else {
      bd.classList.remove('is-closing');
      requestAnimationFrame(() => {
        if (bd.isConnected) bd.classList.add('is-open');
      });
    }
  });

  _openBackdropIds = currentIds;
}

export function closeModalWithMotion(backdropId, onAfterClose) {
  const bd = backdropId ? document.getElementById(backdropId) : null;
  if (!bd || prefersReducedMotion()) {
    onAfterClose?.();
    return;
  }
  if (_closingBackdrops.has(backdropId)) return;
  _closingBackdrops.add(backdropId);
  bd.classList.remove('is-open');
  bd.classList.add('is-closing');
  setTimeout(() => {
    _closingBackdrops.delete(backdropId);
    onAfterClose?.();
  }, 155);
}

// ── Status Button Blur+Scale Icon/Label Feedback ────────────────────────────
const _btnFlashTimers = new WeakMap();

export function flashButtonStatus(btn, { iconHtml, label, stateClass = 'is-success', duration = 1600 } = {}) {
  if (!btn || !btn.isConnected) return;
  const prevTimer = _btnFlashTimers.get(btn);
  if (prevTimer) clearTimeout(prevTimer);

  if (!btn.dataset.origHtml) {
    btn.dataset.origHtml = btn.innerHTML;
  }

  const swapContent = (html, addCls) => {
    btn.classList.toggle(stateClass, addCls);
    btn.innerHTML = `<span class="ag-morph-swap">${html}</span>`;
    const wrap = btn.firstElementChild;
    if (wrap) {
      requestAnimationFrame(() => wrap.classList.add('is-in'));
    }
  };

  const nextHtml = `${iconHtml || ''}${label ? ` <span>${label}</span>` : ''}`;
  swapContent(nextHtml, true);

  const timer = setTimeout(() => {
    _btnFlashTimers.delete(btn);
    if (!btn.isConnected) return;
    const orig = btn.dataset.origHtml;
    if (orig !== undefined) {
      delete btn.dataset.origHtml;
      swapContent(orig, false);
      setTimeout(() => {
        if (btn.isConnected && !btn.dataset.origHtml) {
          btn.innerHTML = orig;
        }
      }, 260);
    }
  }, duration);

  _btnFlashTimers.set(btn, timer);
}
