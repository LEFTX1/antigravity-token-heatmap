import { prefersReducedMotion } from '../utils/motion.js';

export const clamp = (x, l, h) => Math.max(l, Math.min(h, x));
export const tau = 2 * Math.PI;
export function random(seed) {
  let n = seed >>> 0;
  return () => ((n = Math.imul(n, 1664525) + 1013904223 >>> 0) / 4294967296);
}
export function bitmap(w, h) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  return c.getContext('2d');
}
// Drop the backing store without invalidating the context or its event handlers.
export function releaseCanvas(cv) {
  const el = cv?.canvas || cv;
  if (el && typeof el.width === 'number') {
    if (el.width !== 1 || el.height !== 1) {
      el.width = 1;
      el.height = 1;
    }
  }
  return null;
}
export function glow(c, x, y, r, col, alpha = 1) {
  const g = c.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, col);
  g.addColorStop(1, col + '00');
  c.save();
  c.globalAlpha *= alpha;
  c.fillStyle = g;
  c.fillRect(x - r, y - r, r * 2, r * 2);
  c.restore();
}

// ── Shared Attention & Host-Surface Coordinator ─────────────────────────────
// One lightweight listener set serves every animated canvas in the app:
// - Instant 0fps halt when offscreen, collapsed, modal-occluded, or document.hidden
// - Evict hidden buffers, then restore them as the card approaches the viewport.
// - Use the display cadence for interactive scenes and timers for long gaps.
let surfaceMode = 'global';
let modalBlocked = false;
let pointerInDoc = false;
let blurredAt = 0;
let paneLeftAt = 0;
let lastPageActivity = typeof performance !== 'undefined' ? performance.now() : 0;
let attentionBound = false;
const attentionHooks = new Set();


function notifyAttention(reason) {
  for (const fn of attentionHooks) fn(reason);
}

function bindGlobalAttention() {
  if (attentionBound || typeof window === 'undefined') return;
  attentionBound = true;
  let lastPoke = 0;
  const markActivity = (fromPointer) => {
    const now = performance.now();
    if (fromPointer) {
      pointerInDoc = true;
      paneLeftAt = 0;
    }
    const wasResting = blurredAt > 0 || paneLeftAt > 0;
    if (fromPointer && blurredAt > 0) blurredAt = 0;
    if (now - lastPoke < 150 && !wasResting) return;
    lastPoke = now;
    lastPageActivity = now;
    notifyAttention('activity');
  };
  document.documentElement?.addEventListener(
    'pointerenter',
    () => {
      pointerInDoc = true;
      blurredAt = 0;
      paneLeftAt = 0;
      lastPageActivity = performance.now();
      notifyAttention('enter');
    },
    { passive: true }
  );
  document.documentElement?.addEventListener(
    'pointerleave',
    () => {
      pointerInDoc = false;
      const hasFocus = typeof document.hasFocus === 'function' && document.hasFocus();
      if (surfaceMode === 'pane' && !hasFocus) {
        paneLeftAt = performance.now();
      }
      notifyAttention('leave');
    },
    { passive: true }
  );
  for (const ev of ['pointermove', 'pointerdown', 'wheel', 'touchstart']) {
    window.addEventListener(ev, () => markActivity(true), { passive: true });
  }
  window.addEventListener('keydown', () => markActivity(false), { passive: true });
  window.addEventListener('scroll', () => markActivity(false), { passive: true });
  window.addEventListener('focus', () => {
    blurredAt = 0;
    paneLeftAt = 0;
    lastPageActivity = performance.now();
    notifyAttention('focus');
  });
  window.addEventListener('blur', () => {
    pointerInDoc = false;
    blurredAt = performance.now();
    paneLeftAt = 0;
    notifyAttention('blur');
  });
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) {
      lastPageActivity = performance.now();
    }
    notifyAttention('visibility');
  });
}

export function setSceneHostSurface(mode) {
  const next = mode === 'pane' ? 'pane' : 'global';
  if (surfaceMode === next) return;
  surfaceMode = next;
  notifyAttention('surface');
}

export function setSceneModalBlocked(blocked) {
  const next = Boolean(blocked);
  if (modalBlocked === next) return;
  modalBlocked = next;
  if (!next) lastPageActivity = performance.now();
  notifyAttention('modal');
}

// Panels may be replaced individually by a telemetry refresh.
const active = new Map();
let monitor;
function track(el, stop) {
  if (!monitor) {
    monitor = new MutationObserver((records) => {
      if (!records.some((r) => r.removedNodes.length)) return;
      for (const [node, cleanup] of active) if (!node.isConnected) cleanup();
    });
    monitor.observe(document.body, { childList: true, subtree: true });
  }
  active.set(el, stop);
}

// Defer expensive setup until the first visible frame or a direct command.
export function whenVisible(el, initialize, controls = el) {
  active.get(el)?.();
  const io = new IntersectionObserver(
    (entries) => {
      if (entries.at(-1).isIntersecting && !document.hidden && el.isConnected) start();
    },
    { rootMargin: '180px 0px' }
  );
  function resume() {
    if (!document.hidden) {
      io.unobserve(el);
      io.observe(el);
    }
  }
  function stop() {
    io.disconnect();
    active.delete(el);
    document.removeEventListener('visibilitychange', resume);
    for (const type of events) controls.removeEventListener(type, start, true);
  }
  function start() {
    if (active.get(el) !== stop) return;
    stop();
    if (el.isConnected) initialize();
  }
  const events = ['pointerdown', 'focusin', 'click', 'input'];
  for (const type of events) controls.addEventListener(type, start, true);
  document.addEventListener('visibilitychange', resume);
  track(el, stop);
  io.observe(el);
  return stop;
}

// Single shared RAF pump — never wakes unless at least one canvas has a due frame.
const pending = new Set();
const visibleScenes = new Map();
let pumpId = 0;

function isDominantScene(el, coverage, isActive) {
  if (isActive) return true;
  if (visibleScenes.size <= 1) return true;
  let bestCov = coverage;
  let anyActive = false;
  for (const [node, meta] of visibleScenes) {
    if (node === el) continue;
    if (meta.active) anyActive = true;
    if (meta.coverage > bestCov) bestCov = meta.coverage;
  }
  if (anyActive && coverage < 0.72) return false;
  return coverage + 0.08 >= bestCov;
}

function pump(now) {
  pumpId = 0;
  if (pending.size === 1) {
    const tick = pending.values().next().value;
    pending.delete(tick);
    tick(now);
    return;
  }
  const batch = Array.from(pending);
  for (const tick of batch) {
    if (!pending.delete(tick)) continue;
    try {
      tick(now);
    } catch (e) {
      queueMicrotask(() => {
        throw e;
      });
    }
  }
}
function queue(tick) {
  pending.add(tick);
  if (!pumpId) pumpId = requestAnimationFrame(pump);
}
function cancel(tick) {
  pending.delete(tick);
  if (!pending.size && pumpId) {
    cancelAnimationFrame(pumpId);
    pumpId = 0;
  }
}

// paint returns true for a finite performance, 'ambient' for decorative motion,
// 'stars' for a visible star field, and false for a paused scene. Idle scenes retain pixels without an RAF loop.
// Release cached layers after 2.4s away or 1.2s hidden/collapsed.
export function scene(el, paint, dispose = () => {}, fps = 60, ambientFps = 30, onEvict = null) {
  bindGlobalAttention();
  active.get(el)?.();
  const ac = new AbortController();
  const section = el.closest?.('section, .surface') || el.parentElement;
  const maxActiveFps = Math.min(60, Math.max(15, fps));
  const cruiseRate = Math.min(maxActiveFps, Math.max(12, ambientFps));
  const fast =
    el.hasAttribute('data-wt-canvas') ||
    el.hasAttribute('data-battle-pile') ||
    el.hasAttribute('data-loot-canvas') ||
    el.classList.contains('cash-vault-canvas');

  let running = false, due = 0, target = 0;
  let coverage = 0, last = 0, visible = false, w = 0, h = 0, dirty = true;
  let delay = 0, minute = 0, evictTimer = 0, needsSize = true, evicted = false;
  let lastInteract = performance.now();
  let visibleSince = performance.now();
  let pointerInScene = false;
  const worldTree = el.hasAttribute('data-wt-canvas');
  const peakRate = Math.min(maxActiveFps, fast ? 60 : fps >= 60 ? 30 : fps);
  const on = (node, event, fn, options = {}) =>
    node?.addEventListener(event, fn, { ...options, signal: ac.signal });

  function isCollapsed() {
    return Boolean(section?.classList?.contains('is-collapsed'));
  }

  function isHardBlocked() {
    return (
      !visible ||
      coverage <= 0 ||
      document.hidden ||
      modalBlocked ||
      !w ||
      !h ||
      ac.signal.aborted ||
      isCollapsed()
    );
  }

  function wake() {
    if (!delay && !isHardBlocked()) {
      queue(tick);
    }
  }

  function cancelEvict() {
    if (evictTimer) {
      clearTimeout(evictTimer);
      evictTimer = 0;
    }
  }

  function evictNow() {
    evictTimer = 0;
    if (ac.signal.aborted) return;
    if (visible && !document.hidden && !isCollapsed()) return;
    if (evicted) return;
    evicted = true;
    needsSize = true;
    // Keep the CSS box and context intact.
    if (el.width !== 1 || el.height !== 1) {
      el.width = 1;
      el.height = 1;
    }
    onEvict?.();
  }

  function scheduleEvict(ms = 1000) {
    if (evicted || evictTimer) return;
    evictTimer = setTimeout(evictNow, ms);
  }

  function prewarm() {
    if (!evicted || !w || !h || document.hidden || isCollapsed() || ac.signal.aborted) return;
    evicted = false;
    resizeBuffer();
    paint(w, h, 0, prefersReducedMotion());
    scheduleEvict();
  }

  function redraw() {
    dirty = true;
    if (isHardBlocked()) return;
    cancelEvict();
    lastInteract = performance.now();
    clearTimeout(delay);
    delay = 0;
    wake();
  }

  function activate() {
    if (isHardBlocked() || prefersReducedMotion()) return;
    cancelEvict();
    lastInteract = performance.now();
    clearTimeout(delay);
    delay = 0;
    wake();
  }

  // Listen across the whole card section so sliders/milestones/tabs boost smoothly.
  on(section, 'pointerenter', () => {
    pointerInScene = true;
    activate();
  }, { passive: true });
  on(section, 'pointerleave', () => {
    pointerInScene = false;
  }, { passive: true });
  for (const type of ['pointermove', 'pointerdown', 'keydown', 'wheel', 'click', 'input']) {
    on(section, type, activate, { passive: true });
  }

  function suspend() {
    cancel(tick);
    clearTimeout(delay);
    clearTimeout(minute);
    due = target = delay = minute = last = 0;
  }

  function sync() {
    suspend();
    if (visible && !isCollapsed() && !document.hidden) {
      cancelEvict();
      visibleScenes.set(el, { coverage, active: pointerInScene || running === true });
    } else {
      visibleScenes.delete(el);
      if (isCollapsed() || document.hidden) scheduleEvict(600);
      else scheduleEvict(1000);
    }
    if (isHardBlocked()) return;
    const now = performance.now();
    visibleSince = now;
    redraw();
  }

  // Compute target frame rate (0 = sleep) for 'ambient' scenes based on visibility, surface, focus, and idle time.
  function resolveAmbientRate(now) {
    if (prefersReducedMotion()) return 0;

    if (blurredAt > 0) {
      const elapsed = now - blurredAt;
      const pane = surfaceMode === 'pane';
      // Yield GPU/compositor quickly when user returns to chat so token streaming stays smooth.
      return elapsed < (pane ? 1200 : 2000) ? 12 : 0;
    }
    if (surfaceMode === 'pane' && !pointerInDoc && !document.hasFocus()) {
      const elapsed = now - (paneLeftAt || Math.max(lastInteract, visibleSince));
      if (paneLeftAt) return elapsed < 2200 ? Math.min(cruiseRate, 15) : 0;
      return elapsed < 6000 ? Math.min(cruiseRate, 18) : 0;
    }
    if (coverage < 0.22) return now - Math.max(lastInteract, lastPageActivity) < 4000 ? 10 : 0;
    const sceneIdle = now - lastInteract;
    const isAct = pointerInScene && sceneIdle < 14000;
    if (visibleScenes.has(el)) visibleScenes.set(el, { coverage, active: isAct });
    if (!isDominantScene(el, coverage, isAct)) {
      return now - Math.max(lastPageActivity, lastInteract) < 6000 ? 8 : 0;
    }
    if (coverage >= 0.52 && isAct) return peakRate;
    const pageIdle = now - Math.max(lastPageActivity, lastInteract, visibleSince);
    const cruiseLimit = surfaceMode === 'pane' ? 16000 : 45000;
    const watchingStars = running === 'stars' && coverage >= .52;
    return pageIdle < cruiseLimit ? (watchingStars ? peakRate : cruiseRate) : pageIdle < cruiseLimit + 5000 ? 10 : 0;
  }

  // A sleeping world tree needs only one frame on the local minute boundary.
  function sleep() {
    last = 0;
    if (el.hasAttribute('data-wt-canvas') && !minute) {
      minute = setTimeout(() => {
        minute = 0;
        if (!isHardBlocked()) {
          dirty = true;
          wake();
        }
      }, 60020 - (Date.now() % 60000));
    }
  }

  function resizeBuffer() {
    // Keep scenes crisp without forced heavy supersampling on 1x Electron surfaces.
    const hiRes = el.hasAttribute('data-cash-canvas') || el.hasAttribute('data-loot-canvas');
    const dpr = Math.max(1, Math.min(2, window.devicePixelRatio || 1));
    const pixelBudget = hiRes ? 2200000 : el.dataset.gl ? 1600000 : 1350000;
    const d = Math.min(
      hiRes ? 2.0 : 1.75,
      Math.max(hiRes ? 1.35 : 1.15, dpr),
      Math.sqrt(pixelBudget / Math.max(1, w * h)),
      (hiRes ? 2560 : 2048) / Math.max(1, w, h)
    );
    needsSize = false;
    const width = Math.max(1, Math.round(d * w)), height = Math.max(1, Math.round(d * h));
    if (el.width !== width) el.width = width;
    if (el.height !== height) el.height = height;
    if (!el.dataset.gl) {
      const c = el.getContext('2d');
      if (c) { c.setTransform(el.width / w, 0, 0, el.height / h, 0, 0); c.imageSmoothingQuality = 'medium'; }
    }
  }

  function rate(now) {
    if (running === true) {
      if (visibleScenes.has(el)) visibleScenes.set(el, { coverage, active: true });
      if (blurredAt > 0 && surfaceMode === 'pane') return Math.min(cruiseRate, 20);
      return coverage < 0.22 ? 15 : coverage < 0.52 ? Math.min(maxActiveFps, 30) : maxActiveFps;
    }
    return resolveAmbientRate(now);
  }

  function scheduleNext(waitMs) {
    if (waitMs > 4.5) {
      delay = setTimeout(() => {
        delay = 0;
        wake();
      }, Math.max(1, Math.floor(waitMs - 2.0)));
    } else {
      wake();
    }
  }

  function tick(now) {
    if (!el.isConnected) return stop();
    if (isHardBlocked()) {
      last = due = 0;
      return;
    }
    if (needsSize || evicted) {
      evicted = false;
      resizeBuffer();
    }
    const hz = rate(now);
    // Strict zero-spin guard: never busy-loop RAF on unlocked/high-refresh displays.
    if (!dirty && last && hz > 0 && hz === target && now < due - 1.8) {
      const rem = due - performance.now();
      if (worldTree && hz === 60 && rem < 10) return wake();
      if (rem > 2.2) {
        delay = setTimeout(() => {
          delay = 0;
          wake();
        }, Math.max(1, Math.floor(rem - 1.2)));
      } else {
        wake();
      }
      return;
    }
    const dt = last ? clamp((now - last) / 1000, 0, 0.1) : 0;
    last = now;
    const force = dirty;
    dirty = false;
    running = paint(w, h, dt, prefersReducedMotion());
    const next = running === true ? rate(now) : running ? resolveAmbientRate(now) : 0;
    if (next <= 0) {
      due = target = 0;
      return sleep();
    }
    if (minute) {
      clearTimeout(minute);
      minute = 0;
    }
    const interval = 1000 / next;
    if (force || next !== target || due <= now - interval) due = now + interval;
    else due += interval;
    target = next;
    // A long timer before RAF often misses the next vertical refresh.
    // Give the visible sky an earlier wake-up, keeping the same 60 Hz paint cap.
    scheduleNext(due - performance.now() - (worldTree && next === 60 ? 6 : 0));
  }

  const onAttention = (reason) => {
    if (isHardBlocked()) {
      suspend();
      if (document.hidden || isCollapsed()) scheduleEvict(1200);
      return;
    }
    if (reason === 'activity') {
      if (!pending.has(tick) && !delay) wake();
      return;
    }
    if (reason === 'focus' || reason === 'enter' || reason === 'modal' || reason === 'visibility') {
      cancelEvict();
      if (evicted) dirty = true;
      clearTimeout(delay);
      delay = 0;
      wake();
    }
  };
  attentionHooks.add(onAttention);

  const io = new IntersectionObserver(
    (entries) => {
      const e = entries.at(-1);
      coverage = e.intersectionRatio;
      visible = e.isIntersecting && coverage > 0;
      sync();
    },
    { threshold: [0, 0.001, 0.22, 0.45, 0.55] }
  );
  // Pre-warm observer 120px before entering viewport so evicted canvases re-hydrate invisibly before scroll-in
  const nearIo = new IntersectionObserver(
    (entries) => {
      const e = entries.at(-1);
      if (e.isIntersecting) {
        if (visible && !document.hidden && !isCollapsed()) cancelEvict();
        if (evicted && !visible) prewarm();
      } else if (!visible) {
        scheduleEvict(1000);
      }
    },
    { rootMargin: '120px 0px' }
  );
  const ro = new ResizeObserver(() => {
    const width = el.clientWidth, height = el.clientHeight;
    if (width === w && height === h) return;
    w = width;
    h = height;
    needsSize = true;
    if (visible) sync();
  });
  on(matchMedia('(prefers-reduced-motion: reduce)'), 'change', redraw);
  io.observe(el);
  nearIo.observe(el);
  ro.observe(el);

  function stop() {
    cancelEvict();
    suspend();
    visibleScenes.delete(el);
    attentionHooks.delete(onAttention);
    ac.abort();
    io.disconnect();
    nearIo.disconnect();
    ro.disconnect();
    active.delete(el);
    dispose();
  }
  track(el, stop);
  return { on, redraw, stop, activate };
}
