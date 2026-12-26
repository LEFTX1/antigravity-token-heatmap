// Offline Chinese administrative division lookup powered by Rust MCP tool `search_local_places` (#34)
// Keeps ui/app.html lean (-163 KB) and works completely offline even when offlineLock is active.

const _cache = new Map();

export async function searchLocalPlacesAsync(app, raw, partial = false) {
  const q = String(raw || '').trim();
  if (!q || !app || typeof app.callServerTool !== 'function') {
    return { matches: [], unusableProvince: false, hasAdminPrefix: false };
  }
  const key = `${partial ? 'p' : 'e'}:${q}`;
  if (_cache.has(key)) return _cache.get(key);
  try {
    const res = await app.callServerTool({
      name: 'search_local_places',
      arguments: { query: q, partial: Boolean(partial) },
    });
    const sc = res?.structuredContent || {};
    const out = {
      matches: Array.isArray(sc.matches) ? sc.matches : [],
      unusableProvince: Boolean(sc.unusableProvince),
      hasAdminPrefix: Boolean(sc.hasAdminPrefix),
    };
    if (_cache.size > 128) _cache.clear();
    _cache.set(key, out);
    return out;
  } catch {
    return { matches: [], unusableProvince: false, hasAdminPrefix: false };
  }
}

export function localPlaces() {
  // Sync fallback kept empty; world_tree.js uses searchLocalPlacesAsync directly
  return [];
}

const choose = (candidates, error) => ({ structuredContent: { ok: false, error, candidates } });

export async function weatherRequest(call, args, active, app = null) {
  if (!args.query) return call(args);
  const q = String(args.query || '').trim();
  const term = q.toLowerCase();
  if (/(?:街道|小区|弄|路\d|号楼|单元|室$)/.test(term)) {
    return choose([], '只需输入城市或区县，请勿填写详细地址');
  }
  if (app) {
    const exact = await searchLocalPlacesAsync(app, q, false);
    if (!active()) return;
    if (exact.matches.length > 1) return choose(exact.matches, '有多个同名地区，请选择具体位置');
    if (exact.matches.length === 1) {
      return call({ location: exact.matches[0], save: !!args.save, force: !!args.force });
    }
    const sugg = await searchLocalPlacesAsync(app, q, true);
    if (!active()) return;
    if (sugg.unusableProvince) return choose(sugg.matches, '请补充城市或区县');
    if (/[\u3400-\u9fff]/u.test(term)) {
      if (sugg.matches.length) return choose(sugg.matches, '请确认要同步的地区');
      if (exact.hasAdminPrefix) {
        return choose([], '本地未匹配到该行政区划，请核对上级地区或单独输入地名');
      }
    }
  }
  const result = await call({ query: q, save: false, force: !!args.force });
  if (!active()) return;
  const sc = result?.structuredContent;
  if (sc?.candidates?.length > 1) return choose(sc.candidates, '找到多个地区，请选择具体位置');
  if (!sc?.ok || !sc.location || !args.save) return result;
  return call({ location: sc.location, save: true, force: false });
}
