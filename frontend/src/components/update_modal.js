// Plugin Version Checker & Safe One-Click Update Modal

import { uiIcon } from '../visual/icons.js';

export function resolveInstallCommand(info, defaultRepoUrl) {
  const isWin = /win/i.test(String(navigator?.platform || navigator?.userAgent || ''));
  const cmds = info?.commands || {};
  if (isWin && cmds.windows) return cmds.windows;
  if (!isWin && cmds.unix) return cmds.unix;
  return (
    cmds.windows ||
    cmds.agy ||
    `irm ${defaultRepoUrl.replace('https://github.com/', 'https://raw.githubusercontent.com/')}/main/install.ps1 | iex`
  );
}

function fmtCheckedTime(ms) {
  if (!ms) return '';
  const diffSec = Math.max(0, Math.floor((Date.now() - Number(ms)) / 1000));
  if (diffSec < 45) return '刚刚';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)} 分钟前`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)} 小时前`;
  return `${Math.floor(diffSec / 86400)} 天前`;
}

export function renderUpdateModal(state, { appVersion, defaultRepoUrl, escapeHtml }) {
  if (!state.updateModalOpen) return '';
  const info = state.updateInfo || {};
  const curVer = info.current_version || appVersion;
  const latestVer = info.latest_version || curVer;
  const hasNew = Boolean(info.has_update && !info.restart_required);
  const restartReq = Boolean(info.restart_required);
  const checkedAt = info.checked_at_ms ? fmtCheckedTime(info.checked_at_ms) : state.updateChecking ? '检查中…' : '尚未检查';
  const cmdText = resolveInstallCommand(info, defaultRepoUrl);
  const errText = state.updateErr || (info.ok === false ? info.error || '无法连接 GitHub' : '');

  let statusPill = `<span class="upd-ver-chip is-ok">已是最新 v${escapeHtml(curVer)}</span>`;
  if (state.updateChecking) {
    statusPill = '<span class="upd-ver-chip">正在检查 GitHub…</span>';
  } else if (restartReq) {
    statusPill = `<span class="upd-ver-chip is-ok">已更新 v${escapeHtml(latestVer)} · 待重载</span>`;
  } else if (hasNew) {
    statusPill = `<span class="upd-ver-chain"><span class="upd-ver-chip">v${escapeHtml(curVer)}</span><span>→</span><span class="upd-ver-chip is-new">v${escapeHtml(latestVer)}</span><span class="new-badge">NEW</span></span>`;
  }

  return `
    <div class="modal-backdrop" id="update-backdrop">
      <div class="modal-dialog upd-dialog" role="dialog" aria-modal="true" aria-label="插件版本与更新">
        <div class="modal-head">
          <div>
            <h3 style="margin:0;font-size:15.5px">插件更新</h3>
            <div class="modal-sub">GitHub 仓库版本检测与安全升级</div>
          </div>
          <button type="button" class="btn ghost icon-btn" id="btn-upd-close" title="关闭">${uiIcon('close', 14)}</button>
        </div>
        <div class="upd-hero">
          <div class="upd-ver-row">
            <strong>Token 热力图 (token-heatmap)</strong>
            ${statusPill}
          </div>
          <div class="upd-meta">
            <span>上次检查：${escapeHtml(checkedAt)}</span>
            <span>方式：${info.install_mode === 'git' ? 'Git 仓库' : '插件目录'}</span>
          </div>
        </div>
        ${info.release_notes ? `<pre class="upd-notes">${escapeHtml(info.release_notes)}</pre>` : ''}
        ${
          state.updateNotice || restartReq
            ? `<div class="notice-ok">${escapeHtml(
                state.updateNotice || `已更新至 v${latestVer}（本地缓存与偏好已保留），请在 Customizations > Installed 中重载插件或重启客户端生效。`
              )}</div>`
            : ''
        }
        ${errText ? `<div class="banner-err">${escapeHtml(errText)}</div>` : ''}
        <div class="upd-cmd" title="终端一键安装/覆盖命令（保留本地数据）">
          <code>${escapeHtml(cmdText)}</code>
          <button type="button" class="btn sm subtle icon-btn" id="btn-upd-copy" title="复制更新命令">${uiIcon('copy', 12)}</button>
        </div>
        <div class="modal-actions">
          <button type="button" class="btn sm subtle icon-btn" id="btn-upd-repo" title="查看 GitHub 仓库">${uiIcon('external', 12)}<span>GitHub</span></button>
          <button type="button" class="btn sm subtle icon-btn" id="btn-upd-recheck" ${state.updateChecking || state.updateApplying ? 'disabled' : ''}>${uiIcon('refresh', 12)}<span>${state.updateChecking ? '检查中…' : '检查更新'}</span></button>
          ${
            hasNew
              ? `<button type="button" class="btn sm primary icon-btn" id="btn-upd-apply" ${state.updateApplying || state.updateChecking ? 'disabled' : ''}>${uiIcon('update', 12)}<span>${state.updateApplying ? '更新中…' : '一键更新'}</span></button>`
              : ''
          }
        </div>
      </div>
    </div>`;
}
