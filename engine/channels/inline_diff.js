/* Antigravity Pure-Rust Theme Engine — Inline Diff Preview Channel (Clean-Room MIT) */
(function (root) {
  'use strict';
  if (!root || typeof document === 'undefined') return;

  const STYLE_ID = 'agy-inline-diff-css';
  const CSS = [
    '.agy-idiff-box{margin:6px 0 10px;border-radius:10px;border:1px solid rgba(255,255,255,0.12);background:rgba(12,13,18,0.92);overflow:hidden;font-family:ui-monospace,SFMono-Regular,Consolas,monospace;font-size:11.5px;line-height:1.55;}',
    '.agy-idiff-hdr{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:6px 10px;background:rgba(255,255,255,0.04);border-bottom:1px solid rgba(255,255,255,0.08);font-family:system-ui,-apple-system,sans-serif;font-size:11.5px;color:#e4e4e7;}',
    '.agy-idiff-close{appearance:none;border:1px solid rgba(255,255,255,0.14);background:transparent;color:#cbd5e1;border-radius:6px;padding:1px 7px;font-size:11px;cursor:pointer;}',
    '.agy-idiff-close:hover{background:rgba(255,255,255,0.1);color:#fff;}',
    '.agy-idiff-body{max-height:320px;overflow:auto;padding:4px 0;}',
    '.agy-idiff-line{display:flex;white-space:pre;padding:0 10px;}',
    '.agy-idiff-add{background:rgba(34,197,94,0.14);color:#bbf7d0;}',
    '.agy-idiff-del{background:rgba(239,68,68,0.14);color:#fecaca;}',
    '.agy-idiff-hunk{background:rgba(96,165,250,0.10);color:#93c5fd;}',
    '.agy-idiff-ctx{color:#cbd5e1;}'
  ].join('');

  function createInlineDiffController() {
    let disposed = false;
    const ac = new AbortController();
    const tr = (en, vi) => (typeof root.__AGY_TR__ === 'function' ? root.__AGY_TR__(en, vi) : (root.__AGY_LANG__ === 'vi' ? vi : en));

    function ensureStyle() {
      if (!document.getElementById(STYLE_ID)) {
        const s = document.createElement('style');
        s.id = STYLE_ID;
        s.setAttribute('data-agy-owned', '1');
        s.textContent = CSS;
        (document.head || document.documentElement).appendChild(s);
      }
    }

    function extractFilePath(chip) {
      if (!chip) return '';
      const direct = chip.getAttribute('data-file-path') || chip.getAttribute('title') || '';
      if (direct && (/^[a-zA-Z]:[\\/]/.test(direct) || direct.startsWith('/') || direct.startsWith('file://'))) {
        return direct;
      }
      const link = chip.closest('a[href^="file://"]') || chip.querySelector('a[href^="file://"]');
      if (link && link.href) return link.href;
      return '';
    }

    function renderDiffBox(hostRow, pathLabel, diffText, errMsg) {
      const nextSib = hostRow.nextElementSibling;
      if (nextSib && nextSib.classList.contains('agy-idiff-box')) {
        nextSib.remove();
        return;
      }
      const box = document.createElement('div');
      box.className = 'agy-idiff-box';
      box.setAttribute('data-agy-owned', '1');

      const hdr = document.createElement('div');
      hdr.className = 'agy-idiff-hdr';
      const title = document.createElement('span');
      title.textContent = pathLabel || 'Inline Diff';
      const closeBtn = document.createElement('button');
      closeBtn.type = 'button';
      closeBtn.className = 'agy-idiff-close';
      closeBtn.textContent = tr('Close', 'Đóng');
      closeBtn.addEventListener('click', () => box.remove());
      hdr.appendChild(title);
      hdr.appendChild(closeBtn);
      box.appendChild(hdr);

      const body = document.createElement('div');
      body.className = 'agy-idiff-body';
      if (errMsg) {
        const msg = document.createElement('div');
        msg.style.cssText = 'padding:10px;color:#94a3b8;font-family:system-ui,sans-serif;';
        msg.textContent = errMsg;
        body.appendChild(msg);
      } else if (!diffText || !diffText.trim()) {
        const msg = document.createElement('div');
        msg.style.cssText = 'padding:10px;color:#94a3b8;font-family:system-ui,sans-serif;';
        msg.textContent = tr('No uncommitted diff lines found for this file.', 'Không tìm thấy diff chưa commit cho tệp này.');
        body.appendChild(msg);
      } else {
        const lines = diffText.replace(/\r\n/g, '\n').split('\n').slice(0, 600);
        for (const line of lines) {
          if (/^(?:diff --git|index |--- |\+\+\+ )/.test(line)) continue;
          const row = document.createElement('div');
          row.className = 'agy-idiff-line ' + (
            line.startsWith('@@') ? 'agy-idiff-hunk'
            : line.startsWith('+') ? 'agy-idiff-add'
            : line.startsWith('-') ? 'agy-idiff-del'
            : 'agy-idiff-ctx'
          );
          row.textContent = line.slice(0, 260);
          body.appendChild(row);
        }
      }
      box.appendChild(body);
      hostRow.insertAdjacentElement('afterend', box);
    }

    async function onChipClick(ev) {
      if (disposed) return;
      const target = ev.target && ev.target.nodeType === 1 ? ev.target : null;
      if (!target) return;
      const badge = target.closest('[data-testid="diff-line-count"]');
      if (!badge || !badge.closest('[data-testid="conversation-view"]')) return;
      const row = badge.closest('[data-testid="changed-files-card"] > div, li, p') || badge.parentElement;
      const path = extractFilePath(row) || extractFilePath(badge);
      if (!path) return;

      const rpc = root.__AGY_RPC_CALL__;
      if (typeof rpc !== 'function') return;
      ev.preventDefault();
      ev.stopPropagation();

      try {
        const res = await rpc('agyInlineDiffCall', { action: 'diff', path });
        if (disposed) return;
        if (res && res.ok) {
          renderDiffBox(row, res.path || path, res.diff || '', null);
        } else {
          renderDiffBox(row, path, '', `Inline diff unavailable (${res?.error || 'error'})`);
        }
      } catch (e) {
        if (!disposed) renderDiffBox(row, path, '', 'Inline diff RPC timed out');
      }
    }

    function applyConfig(next) {
      if (disposed) return;
      if (next && next.inlineDiff === false) {
        if (root.__AGY_CHANNELS__?.teardown) root.__AGY_CHANNELS__.teardown('inlineDiff');
        else dispose();
      }
    }

    function dispose() {
      if (disposed) return;
      disposed = true;
      ac.abort();
      document.querySelectorAll('.agy-idiff-box').forEach((n) => n.remove());
      const st = document.getElementById(STYLE_ID);
      if (st) st.remove();
    }

    ensureStyle();
    document.addEventListener('click', onChipClick, { capture: true, signal: ac.signal });

    return { applyConfig, dispose };
  }

  if (root.__AGY_CHANNELS__?.register) {
    root.__AGY_CHANNELS__.register('inlineDiff', createInlineDiffController);
  } else {
    createInlineDiffController();
  }
})(typeof window !== 'undefined' ? window : globalThis);
