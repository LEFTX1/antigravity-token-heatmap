// Cache the static grid at the display resolution. Only sweeps and motes move.
import { scene, bitmap, releaseCanvas, random } from './scene.js';

export function bindLiveHoloBackdrop(stageEl, { lens = 'cum', isRunning = false } = {}) {
  const canvas = stageEl?.querySelector?.('[data-live-holo]');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const rng = random(lens === 'ctx' ? 91827 : 42071);
  const particles = Array.from({ length: 26 }, () => ({
    x: rng(),
    y: 0.14 + rng() * 0.72,
    r: 0.9 + rng() * 1.8,
    sp: 0.018 + rng() * 0.038,
    ph: rng() * Math.PI * 2,
    a: 0.25 + rng() * 0.55,
  }));

  const rgb = lens === 'ctx' ? [56, 189, 248] : lens === 'rate' ? [251, 191, 36] : [61, 224, 102];
  const [R, G, B] = rgb;
  const rgba = (a) => `rgba(${R},${G},${B},${a.toFixed(3)})`;

  let t = 0;
  let staticBg = null;
  let staticKey = '';

  const bakeStatic = (w, h, isLight) => {
    releaseCanvas(staticBg);
    const b = bitmap(canvas.width, canvas.height);
    b.setTransform(canvas.width/w, 0, 0, canvas.height/h, 0, 0);
    const bg = b.createRadialGradient(w * 0.62, h * 0.96, 8, w * 0.54, h * 0.76, Math.max(w, h) * 0.88);
    if (isLight) {
      bg.addColorStop(0, rgba(0.11));
      bg.addColorStop(0.55, rgba(0.03));
      bg.addColorStop(1, 'rgba(255,255,255,0)');
    } else {
      bg.addColorStop(0, rgba(isRunning ? 0.17 : 0.11));
      bg.addColorStop(0.52, 'rgba(12, 29, 54, 0.22)');
      bg.addColorStop(1, 'rgba(3, 8, 18, 0)');
    }
    b.fillStyle = bg;
    b.fillRect(0, 0, w, h);

    const horizonY = h * 0.68;
    const vx = w * 0.52;
    b.lineWidth = 0.8;
    b.strokeStyle = rgba(isLight ? 0.065 : 0.095);
    b.beginPath();
    const rays = 11;
    for (let i = -rays; i <= rays; i++) {
      b.moveTo(vx + (i / rays) * w * 0.34, horizonY);
      b.lineTo(vx + (i / rays) * w * 1.15, h);
    }
    b.stroke();

    const hl = b.createLinearGradient(0, horizonY, w, horizonY);
    hl.addColorStop(0, rgba(0));
    hl.addColorStop(0.25, rgba(isLight ? 0.16 : 0.22));
    hl.addColorStop(0.75, rgba(isLight ? 0.16 : 0.22));
    hl.addColorStop(1, rgba(0));
    b.fillStyle = hl;
    b.fillRect(0, horizonY - 0.5, w, 1.2);
    staticBg = b.canvas;
  };

  const evict = () => {
    staticBg = releaseCanvas(staticBg);
    staticKey = '';
  };

  scene(
    canvas,
    (w, h, dt, reduce) => {
      if (!reduce) t += dt * (isRunning ? 1.55 : 0.75);
      const isLight = document.documentElement.dataset.theme === 'light';
      const key = `${w}:${h}:${canvas.width}:${canvas.height}:${isLight ? 1 : 0}`;
      if (key !== staticKey || !staticBg) {
        bakeStatic(w, h, isLight);
        staticKey = key;
      }

      ctx.clearRect(0, 0, w, h);
      ctx.drawImage(staticBg, 0, 0, w, h);

      // Animated horizontal floor sweep lines (single batched path per opacity band)
      const horizonY = h * 0.68;
      const floorH = h - horizonY;
      const rows = 6;
      const phase = reduce ? 0 : (t * 0.22) % 1;
      ctx.lineWidth = 0.8;
      for (let i = 0; i <= rows; i++) {
        const u = Math.min(1, (i + phase) / rows);
        const y = horizonY + u * u * floorH;
        ctx.strokeStyle = rgba((isLight ? 0.08 : 0.13) * u);
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
      }

      if (!reduce) {
        for (let i = 0; i < particles.length; i++) {
          const p = particles[i];
          const px = ((p.x + t * p.sp) % 1) * w;
          const py = p.y * h + Math.sin(t * 1.4 + p.ph) * 5;
          const alpha = p.a * (0.45 + 0.55 * Math.sin(t * 2.1 + p.ph)) * (isLight ? 0.55 : 0.85);
          ctx.fillStyle = rgba(alpha);
          ctx.beginPath();
          ctx.arc(px, py, p.r, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      return !reduce && 'ambient';
    },
    evict,
    30,
    20,
    evict
  );
}
