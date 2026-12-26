// On-demand local visual asset loader via MCP stdio (zero external requests, cuts ~643 KB from app.html)
import { setFigMesh } from '../visual/fig_mesh.js';
import { setReliefB64, hasRealRelief } from '../visual/relief.js';

let _figPromise = null;
let _reliefPromise = null;
let _figLoaded = false;

export function isFigMeshLoaded() {
  return _figLoaded;
}

export async function ensureFigMesh(app) {
  if (_figLoaded) return true;
  if (_figPromise) return _figPromise;
  if (!app || typeof app.callServerTool !== 'function') return false;
  _figPromise = app
    .callServerTool({ name: 'get_visual_assets', arguments: { asset: 'fig_mesh' } })
    .then((res) => {
      const b64 = res?.structuredContent?.b64;
      if (b64 && typeof b64 === 'string' && b64.length > 1000) {
        setFigMesh(b64);
        _figLoaded = true;
        return true;
      }
      return false;
    })
    .catch(() => false)
    .finally(() => {
      _figPromise = null;
    });
  return _figPromise;
}

export async function ensureRelief(app) {
  if (hasRealRelief()) return true;
  if (_reliefPromise) return _reliefPromise;
  if (!app || typeof app.callServerTool !== 'function') return false;
  _reliefPromise = app
    .callServerTool({ name: 'get_visual_assets', arguments: { asset: 'relief' } })
    .then((res) => {
      const b64 = res?.structuredContent?.b64;
      if (b64 && typeof b64 === 'string' && b64.length > 1000) {
        setReliefB64(b64);
        return true;
      }
      return false;
    })
    .catch(() => false)
    .finally(() => {
      _reliefPromise = null;
    });
  return _reliefPromise;
}
