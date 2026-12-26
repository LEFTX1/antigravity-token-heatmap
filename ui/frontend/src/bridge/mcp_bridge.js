// Minimal zero-dependency MCP Apps UI bridge (protocolVersion 2026-01-26)
export function applyDocumentTheme(theme) {
  if (theme !== 'dark' && theme !== 'light') return;
  const root = document.documentElement;
  root.setAttribute('data-theme', theme);
  root.style.colorScheme = theme;
}

export function applyHostStyleVariables(vars, el = document.documentElement) {
  if (!vars || typeof vars !== 'object' || !el) return;
  for (const [k, v] of Object.entries(vars)) {
    if (v !== undefined) el.style.setProperty(k, v);
  }
}

export function applyHostFonts(css) {
  if (!css || document.getElementById('__mcp-host-fonts')) return;
  const st = document.createElement('style');
  st.id = '__mcp-host-fonts';
  st.textContent = css;
  document.head.appendChild(st);
}

export class App {
  constructor(appInfo, appCapabilities = {}, options = { autoResize: true }) {
    this._appInfo = appInfo || { name: 'mcp-app', version: '1.0.0' };
    this._appCapabilities = appCapabilities || {};
    this._options = options || { autoResize: true };
    this._nextId = 1;
    this._pending = new Map();
    this._hostContext = null;
    this._hostCapabilities = null;
    this._hostInfo = null;
    this._connected = false;
    this._hostOrigin = null;
    this._resizeObs = null;
    this.ontoolinput = null;
    this.ontoolresult = null;
    this.onhostcontextchanged = null;

    this._onMessage = (ev) => {
      // Strictly accept messages from our direct parent frame (#29)
      if (ev.source !== window.parent) return;
      if (this._hostOrigin && ev.origin && ev.origin !== this._hostOrigin) return;
      const m = ev?.data;
      if (!m || m.jsonrpc !== '2.0') return;
      if (!this._hostOrigin && ev.origin && ev.origin !== 'null') {
        this._hostOrigin = ev.origin;
      }
      if (m.id !== undefined && !m.method) {
        const entry = this._pending.get(m.id);
        if (!entry) return;
        this._pending.delete(m.id);
        if (m.error) {
          entry.reject(new Error(m.error.message || 'MCP UI RPC error'));
        } else {
          entry.resolve(m.result);
        }
        return;
      }
      if (m.method === 'ui/notifications/tool-input') {
        this.ontoolinput?.(m.params);
      } else if (m.method === 'ui/notifications/tool-result') {
        this.ontoolresult?.(m.params);
      } else if (m.method === 'ui/notifications/host-context-changed') {
        this._hostContext = { ...(this._hostContext || {}), ...(m.params || {}) };
        this.onhostcontextchanged?.(m.params);
      } else if (m.id !== undefined) {
        window.parent.postMessage({ jsonrpc: '2.0', id: m.id, result: {} }, '*');
      }
    };
  }

  _post(msg) {
    const target = this._hostOrigin || '*';
    window.parent.postMessage(msg, target);
  }

  _notify(method, params) {
    const msg = { jsonrpc: '2.0', method };
    if (params !== undefined) msg.params = params;
    this._post(msg);
  }

  _request(method, params, timeoutMs = 60000) {
    const id = this._nextId++;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        if (this._pending.delete(id)) {
          reject(new Error(`Request timeout: ${method}`));
        }
      }, timeoutMs);
      this._pending.set(id, {
        resolve: (val) => {
          clearTimeout(timer);
          resolve(val);
        },
        reject: (err) => {
          clearTimeout(timer);
          reject(err);
        },
      });
      this._post({ jsonrpc: '2.0', id, method, params });
    });
  }

  _setupAutoResize() {
    if (typeof ResizeObserver !== 'function') return;
    let raf = 0;
    let lastW = 0;
    let lastH = 0;
    const emit = () => {
      if (raf) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        const root = document.documentElement;
        const prevH = root.style.height;
        root.style.height = 'max-content';
        const h = Math.ceil(root.getBoundingClientRect().height);
        root.style.height = prevH;
        const w = Math.ceil(window.innerWidth);
        if (w !== lastW || h !== lastH) {
          lastW = w;
          lastH = h;
          this._notify('ui/notifications/size-changed', { width: w, height: h });
        }
      });
    };
    emit();
    this._resizeObs = new ResizeObserver(emit);
    this._resizeObs.observe(document.documentElement);
    if (document.body) this._resizeObs.observe(document.body);
  }

  async connect() {
    if (this._connected) return;
    this._connected = true;
    window.addEventListener('message', this._onMessage);
    const res = await this._request('ui/initialize', {
      appCapabilities: this._appCapabilities,
      appInfo: this._appInfo,
      protocolVersion: '2026-01-26',
    });
    if (!res) throw new Error('Invalid ui/initialize response');
    this._hostCapabilities = res.hostCapabilities || {};
    this._hostInfo = res.hostInfo || {};
    this._hostContext = res.hostContext || {};
    this._notify('ui/notifications/initialized');
    if (this._options?.autoResize !== false) {
      this._setupAutoResize();
    }
  }

  callServerTool(params) {
    return this._request('tools/call', params);
  }

  downloadFile(params) {
    return this._request('ui/download-file', params);
  }

  openLink(params) {
    return this._request('ui/open-link', params);
  }

  getHostContext() {
    return this._hostContext;
  }

  getHostCapabilities() {
    return this._hostCapabilities;
  }
}
