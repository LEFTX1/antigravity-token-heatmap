// Procedural fallback relief + lazy replacement with lossless baked tiles from Rust MCP server (#33)
function buildFallbackRelief() {
  const out = new Uint8Array(131072);
  let seed = 91731;
  const rng = () => ((seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296);
  for (let tile = 0; tile < 128; tile++) {
    const px = rng() * 6.28;
    const py = rng() * 6.28;
    const f1 = 1 + (tile % 3);
    const f2 = 2 + (tile % 4);
    const off = tile * 1024;
    for (let y = 0; y < 32; y++) {
      for (let x = 0; x < 32; x++) {
        const u = (x / 32) * Math.PI * 2;
        const v = (y / 32) * Math.PI * 2;
        const n =
          0.5 +
          0.22 * Math.sin(u * f1 + px) * Math.cos(v * f1 + py) +
          0.14 * Math.sin(u * f2 - v * f1 + py) +
          0.08 * Math.cos(v * (f2 + 1) + px) +
          (rng() - 0.5) * 0.08;
        out[off + y * 32 + x] = Math.max(0, Math.min(255, Math.round(n * 255)));
      }
    }
  }
  return out;
}

export let relief = buildFallbackRelief();
let _realLoaded = false;

export function hasRealRelief() {
  return _realLoaded;
}

export function setReliefB64(b64) {
  if (typeof b64 !== 'string' || b64.length < 1000) return false;
  try {
    const bin = atob(b64);
    const arr = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
    if (arr.length === 131072) {
      relief = arr;
      _realLoaded = true;
      return true;
    }
  } catch {}
  return false;
}
