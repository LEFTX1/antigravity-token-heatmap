// Plugin Version Checker & Safe One-Click Update Modal

import { uiIcon } from '../visual/icons.js';

const SAFE_ABS_URL_RE = /^https?:\/\/[^\s<>"'`]+$/i;
const SAFE_REL_PATH_RE = /^(?!#)(?![a-zA-Z][a-zA-Z0-9+.-]*:)[A-Za-z0-9._\-/]+(?:#[A-Za-z0-9._-]+)?$/;

function resolveChangelogHref(rawUrl, repoUrl) {
  const url = String(rawUrl || '').trim();
  if (!url) return '';
  if (SAFE_ABS_URL_RE.test(url)) return url;
  if (repoUrl && /^https?:\/\//i.test(repoUrl) && SAFE_REL_PATH_RE.test(url)) {
    return `${String(repoUrl).replace(/\/+$/, '')}/blob/main/${url.replace(/^\.?\//, '')}`;
  }
  return '';
}

function formatInlineMarkdown(raw, escapeHtml, repoUrl) {
  const tokens = [];
  const stash = (html) => {
    const idx = tokens.length;
    tokens.push(html);
    return `\uE000T${idx}\uE001`;
  };
  const restore = (str) => {
    let out = str;
    while (/\uE000T\d+\uE001/.test(out)) {
      out = out.replace(/\uE000T(\d+)\uE001/g, (_, idx) => tokens[Number(idx)] ?? '');
    }
    return out;
  };
  const styleText = (txt) => {
    let s = escapeHtml(txt);
    s = s.replace(/\*\*\*((?:(?!\*\*\*).)+?)\*\*\*/g, (_, inner) =>
      inner.trim() ? `<strong><em>${inner.trim()}</em></strong>` : '***'
    );
    s = s.replace(/\*\*((?:(?!\*\*).)+?)\*\*/g, (_, inner) =>
      inner.trim() ? `<strong>${inner.trim()}</strong>` : '**'
    );
    s = s.replace(/~~((?:(?!~~).)+?)~~/g, (_, inner) =>
      inner.trim() ? `<del>${inner.trim()}</del>` : '~~'
    );
    s = s.replace(
      /(^|[\s(>「【（])\*([^\s*](?:[^*\n]*?[^\s*])?)\*(?=$|[\s).,;:!?，。；！？、」）\]】])/g,
      '$1<em>$2</em>'
    );
    return restore(s);
  };

  let working = String(raw || '').replace(/``([^`\n]+?)``|`([^`\n]+?)`/g, (_, dbl, sgl) => {
    const codeText = dbl ?? sgl ?? '';
    let codeHtml = escapeHtml(codeText);
    if (codeText.length > 24) {
      codeHtml = codeHtml.replace(/([/,])/g, '$1<wbr>');
    }
    return stash(`<code>${codeHtml}</code>`);
  });

  working = working.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, label, rawHref) => {
    const labelHtml = styleText(label);
    const href = resolveChangelogHref(rawHref, repoUrl);
    if (!href) return labelHtml;
    const safeHref = escapeHtml(href);
    return stash(
      `<a class="upd-md-link" href="${safeHref}" data-upd-link="${safeHref}" title="${safeHref}">${labelHtml}</a>`
    );
  });

  working = working.replace(
    /(^|[\s(>「【（])(https?:\/\/[^\s<>"'\uE000\uE001)]+)/g,
    (full, lead, rawUrl) => {
      const cleanUrl = rawUrl.replace(/[.,;:!?，。；！？、）】」]+$/, '');
      const trail = rawUrl.slice(cleanUrl.length);
      if (!SAFE_ABS_URL_RE.test(cleanUrl)) return full;
      const safeHref = escapeHtml(cleanUrl);
      return `${lead}${stash(
        `<a class="upd-md-link" href="${safeHref}" data-upd-link="${safeHref}" title="${safeHref}">${safeHref}</a>`
      )}${trail}`;
    }
  );

  return styleText(working);
}

export function renderReleaseNotesHtml(markdown, { escapeHtml, repoUrl = '' } = {}) {
  const raw = String(markdown || '').replace(/\r\n?/g, '\n').trim();
  if (!raw) return '';
  const lines = raw.split('\n');
  const blocks = [];
  const listStack = [];
  let inCodeFence = false;
  let codeLines = [];
  let paraLines = [];

  const flushPara = () => {
    if (!paraLines.length) return;
    blocks.push(
      `<p class="upd-md-p">${paraLines.map((l) => formatInlineMarkdown(l, escapeHtml, repoUrl)).join('<br />')}</p>`
    );
    paraLines = [];
  };

  const closeListsTo = (depth = 0) => {
    while (listStack.length > depth) {
      const top = listStack.pop();
      if (top.liOpen) blocks.push('</li>');
      blocks.push(`</${top.tag}>`);
    }
  };

  const closeListsAbove = (indent, tag) => {
    while (listStack.length > 0) {
      const top = listStack[listStack.length - 1];
      if (top.indent > indent || (top.indent === indent && top.tag !== tag)) {
        listStack.pop();
        if (top.liOpen) blocks.push('</li>');
        blocks.push(`</${top.tag}>`);
      } else {
        break;
      }
    }
  };

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    const expanded = line.replace(/\t/g, '  ');
    const trimmed = expanded.trim();

    if (inCodeFence) {
      if (/^```/.test(trimmed)) {
        blocks.push(`<pre class="upd-md-pre"><code>${escapeHtml(codeLines.join('\n'))}</code></pre>`);
        codeLines = [];
        inCodeFence = false;
      } else {
        codeLines.push(line);
      }
      continue;
    }

    if (/^```/.test(trimmed)) {
      flushPara();
      closeListsTo(0);
      inCodeFence = true;
      codeLines = [];
      continue;
    }

    if (!trimmed) {
      flushPara();
      let nextIdx = i + 1;
      while (nextIdx < lines.length && !lines[nextIdx].trim()) nextIdx += 1;
      const nextLine = nextIdx < lines.length ? lines[nextIdx].replace(/\t/g, '  ') : '';
      if (!listStack.length || !/^\s*(?:[-*+]|\d+[.)])\s+/.test(nextLine)) {
        closeListsTo(0);
      }
      continue;
    }

    const hMatch = trimmed.match(/^(#{1,6})\s+(.+)$/);
    if (hMatch) {
      flushPara();
      closeListsTo(0);
      const lvl = hMatch[1].length;
      const headingText = hMatch[2].trim();
      const lower = headingText.toLowerCase();
      let tone = '';
      if (/\badd(ed)?\b|新增/.test(lower)) tone = ' is-added';
      else if (/\bfix(ed)?\b|修复/.test(lower)) tone = ' is-fixed';
      else if (/\bchang(ed)?\b|优化|调整|重设计/.test(lower)) tone = ' is-changed';
      else if (/\bremov(ed)?\b|移除|删除/.test(lower)) tone = ' is-removed';
      blocks.push(
        `<div class="upd-md-h upd-md-h${lvl}${tone}">${formatInlineMarkdown(headingText, escapeHtml, repoUrl)}</div>`
      );
      continue;
    }

    if (/^(?:---+|___+|\*\*\*+)$/.test(trimmed)) {
      flushPara();
      closeListsTo(0);
      blocks.push('<hr class="upd-md-hr" />');
      continue;
    }

    const bqMatch = trimmed.match(/^>\s?(.*)$/);
    if (bqMatch) {
      flushPara();
      closeListsTo(0);
      blocks.push(`<blockquote class="upd-md-quote">${formatInlineMarkdown(bqMatch[1], escapeHtml, repoUrl)}</blockquote>`);
      continue;
    }

    const listMatch = expanded.match(/^(\s*)(?:([-*+])|(\d+)[.)])\s+(.+)$/);
    if (listMatch) {
      flushPara();
      const indent = listMatch[1].length;
      const tag = listMatch[2] ? 'ul' : 'ol';
      const itemHtml = formatInlineMarkdown(listMatch[4], escapeHtml, repoUrl);

      closeListsAbove(indent, tag);
      const top = listStack[listStack.length - 1];
      if (!top || indent > top.indent) {
        if (top && !top.liOpen) {
          blocks.push('<li>');
          top.liOpen = true;
        }
        blocks.push(`<${tag} class="upd-md-list">`);
        listStack.push({ tag, indent, liOpen: false });
      } else if (top.liOpen) {
        blocks.push('</li>');
        top.liOpen = false;
      }

      blocks.push(`<li>${itemHtml}`);
      listStack[listStack.length - 1].liOpen = true;
      continue;
    }

    if (listStack.length > 0 && /^\s{2,}\S/.test(expanded)) {
      blocks.push(`<br />${formatInlineMarkdown(trimmed, escapeHtml, repoUrl)}`);
      continue;
    }

    closeListsTo(0);
    paraLines.push(trimmed);
  }

  if (inCodeFence && codeLines.length) {
    blocks.push(`<pre class="upd-md-pre"><code>${escapeHtml(codeLines.join('\n'))}</code></pre>`);
  }
  flushPara();
  closeListsTo(0);
  return blocks.join('');
}

export function resolveInstallCommand(info, defaultRepoUrl) {
  const isWin = /win/i.test(String(navigator?.platform || navigator?.userAgent || ''));
  const cmds = info?.commands || {};
  if (isWin && cmds.windows) return cmds.windows;
  if (!isWin && cmds.unix) return cmds.unix;
  return (
    cmds.windows ||
    cmds.agy ||
    `irm ${defaultRepoUrl.replace('https://github.com/', 'https://raw.githubusercontent.com/')}/main/scripts/install.ps1 | iex`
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
  const notesHtml = info.release_notes
    ? renderReleaseNotesHtml(info.release_notes, {
        escapeHtml,
        repoUrl: info.repo_url || defaultRepoUrl,
      })
    : '';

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
        ${notesHtml ? `<div class="upd-notes">${notesHtml}</div>` : ''}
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
