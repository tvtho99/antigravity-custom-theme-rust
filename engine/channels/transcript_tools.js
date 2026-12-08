/* Antigravity Pure-Rust Theme Engine — Full-Text Transcript Search & Markdown Export (MIT) */
(function (root) {
  'use strict';
  if (!root || typeof document === 'undefined') return;

  const STYLE_ID = 'agy-transcript-tools-css';
  const MODAL_ID = 'agy-transcript-modal-backdrop';

  const CSS = [
    '#agy-transcript-modal-backdrop{position:fixed;inset:0;z-index:100004;background:rgba(4,6,12,0.72);display:flex;align-items:center;justify-content:center;font-family:system-ui,-apple-system,sans-serif;}',
    '.agy-tr-dialog{width:min(740px,92vw);max-height:84vh;display:flex;flex-direction:column;border-radius:14px;background:rgba(15,17,24,0.98);border:1px solid rgba(255,255,255,0.14);box-shadow:0 24px 64px rgba(0,0,0,0.75);color:#f4f4f5;overflow:hidden;}',
    '.agy-tr-head{display:flex;align-items:center;justify-content:space-between;padding:12px 16px;border-bottom:1px solid rgba(255,255,255,0.09);}',
    '.agy-tr-title{font-size:14px;font-weight:650;display:flex;align-items:center;gap:8px;}',
    '.agy-tr-close{appearance:none;border:0;background:transparent;color:#a1a1aa;font-size:18px;cursor:pointer;padding:2px 6px;border-radius:6px;}',
    '.agy-tr-close:hover{background:rgba(255,255,255,0.1);color:#fff;}',
    '.agy-tr-bar{display:flex;align-items:center;gap:8px;padding:10px 16px;border-bottom:1px solid rgba(255,255,255,0.08);flex-wrap:wrap;}',
    '.agy-tr-input{flex:1;min-width:200px;background:rgba(0,0,0,0.38);border:1px solid rgba(255,255,255,0.15);border-radius:8px;color:#f4f4f5;padding:7px 11px;font-size:13px;outline:none;}',
    '.agy-tr-input:focus{border-color:rgba(255,255,255,0.42);}',
    '.agy-tr-pill{appearance:none;border:1px solid rgba(255,255,255,0.14);background:rgba(255,255,255,0.05);color:#d4d4d8;border-radius:99px;padding:4px 10px;font-size:11.5px;cursor:pointer;}',
    '.agy-tr-pill[data-active="true"]{background:rgba(56,189,248,0.22);border-color:rgba(56,189,248,0.6);color:#fff;}',
    '.agy-tr-body{flex:1;overflow-y:auto;padding:12px 16px;display:flex;flex-direction:column;gap:8px;}',
    '.agy-tr-card{padding:10px 12px;border-radius:10px;background:rgba(255,255,255,0.04);border:1px solid rgba(255,255,255,0.08);display:flex;flex-direction:column;gap:5px;}',
    '.agy-tr-meta{display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:11.5px;color:#a1a1aa;}',
    '.agy-tr-kind{padding:1px 6px;border-radius:5px;background:rgba(255,255,255,0.09);color:#e4e4e7;font-size:10.5px;text-transform:uppercase;letter-spacing:0.4px;}',
    '.agy-tr-snippet{font-size:12.5px;line-height:1.45;color:#e4e4e7;word-break:break-word;white-space:pre-wrap;}',
    '.agy-tr-snippet mark{background:rgba(250,204,21,0.34);color:#fef08a;border-radius:3px;padding:0 2px;}',
    '.agy-tr-btn{appearance:none;border:1px solid rgba(255,255,255,0.16);background:rgba(255,255,255,0.08);color:#f4f4f5;border-radius:8px;padding:6px 12px;font-size:12px;font-weight:500;cursor:pointer;}',
    '.agy-tr-btn:hover{background:rgba(255,255,255,0.16);}',
    '.agy-tr-btn-primary{background:rgba(56,189,248,0.25);border-color:rgba(56,189,248,0.55);}',
    '.agy-tr-stat-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(120px,1fr));gap:8px;}',
    '.agy-tr-stat{padding:8px 10px;border-radius:8px;background:rgba(255,255,255,0.04);border:1px solid rgba(255,255,255,0.08);}',
    '.agy-tr-stat-lbl{font-size:10.5px;color:#94a3b8;}',
    '.agy-tr-stat-val{font-size:15px;font-weight:700;margin-top:2px;}'
  ].join('');

  function currentConversationIdFromUrl() {
    const p = `${location.pathname || ''}${location.search || ''}${location.hash || ''}`;
    const m = p.match(/(?:conversation|c|chat)[=/]([a-zA-Z0-9][a-zA-Z0-9_-]{7,127})/);
    return m ? m[1] : 'latest';
  }

  function createTranscriptToolsController() {
    let disposed = false;
    let cfg = {
      transcriptSearch: true,
      markdownExport: true
    };
    let modalEl = null;
    let searchTimer = 0;
    const ac = new AbortController();
    const tr = (en, vi) => (typeof root.__AGY_TR__ === 'function'
      ? root.__AGY_TR__(en, vi, cfg.language)
      : ((cfg.language || root.__AGY_LANG__) === 'vi' ? vi : en));

    function ensureStyle() {
      if (!document.getElementById(STYLE_ID)) {
        const s = document.createElement('style');
        s.id = STYLE_ID;
        s.setAttribute('data-agy-owned', '1');
        s.textContent = CSS;
        (document.head || document.documentElement).appendChild(s);
      }
    }

    function callRpc(payload, timeoutMs = 8000) {
      if (typeof root.__AGY_RPC_CALL__ !== 'function') {
        return Promise.reject(new Error('Rust RPC bridge unavailable'));
      }
      return root.__AGY_RPC_CALL__('agyTranscriptCall', payload, timeoutMs);
    }

    function closeModal() {
      clearTimeout(searchTimer);
      if (modalEl) {
        modalEl.remove();
        modalEl = null;
      }
    }

    function buildDialogShell(titleText) {
      closeModal();
      const backdrop = document.createElement('div');
      backdrop.id = MODAL_ID;
      backdrop.setAttribute('data-agy-owned', '1');
      backdrop.addEventListener('click', (e) => { if (e.target === backdrop) closeModal(); });

      const dialog = document.createElement('div');
      dialog.className = 'agy-tr-dialog';
      dialog.setAttribute('role', 'dialog');
      dialog.setAttribute('aria-modal', 'true');

      const head = document.createElement('div');
      head.className = 'agy-tr-head';
      const title = document.createElement('div');
      title.className = 'agy-tr-title';
      title.textContent = titleText;
      const closeBtn = document.createElement('button');
      closeBtn.type = 'button';
      closeBtn.className = 'agy-tr-close';
      closeBtn.textContent = '×';
      closeBtn.addEventListener('click', closeModal);
      head.appendChild(title);
      head.appendChild(closeBtn);
      dialog.appendChild(head);

      backdrop.appendChild(dialog);
      document.body.appendChild(backdrop);
      modalEl = backdrop;
      return dialog;
    }

    function renderSnippetNodes(container, snippet, matchIndex, matchLength) {
      const chars = Array.from(String(snippet || ''));
      const start = Math.max(0, Math.min(chars.length, Number(matchIndex) || 0));
      const len = Math.max(0, Math.min(chars.length - start, Number(matchLength) || 0));
      if (!len) {
        container.textContent = snippet;
        return;
      }
      if (start > 0) container.appendChild(document.createTextNode(chars.slice(0, start).join('')));
      const mark = document.createElement('mark');
      mark.textContent = chars.slice(start, start + len).join('');
      container.appendChild(mark);
      if (start + len < chars.length) {
        container.appendChild(document.createTextNode(chars.slice(start + len).join('')));
      }
    }

    function openSearch(initialQuery = '') {
      if (disposed || !cfg.transcriptSearch) return;
      const dialog = buildDialogShell(tr('🔍 Full-Text Transcript Search (Pure Rust)', '🔍 Tìm kiếm Transcript toàn văn (Pure Rust)'));
      let scope = 'all';

      const bar = document.createElement('div');
      bar.className = 'agy-tr-bar';
      const input = document.createElement('input');
      input.type = 'search';
      input.className = 'agy-tr-input';
      input.placeholder = tr('Search prompts, responses, code blocks, commands...', 'Tìm prompt, phản hồi, code block, câu lệnh...');
      input.value = String(initialQuery || '');
      bar.appendChild(input);

      const pills = new Map();
      for (const [id, label] of [['all', tr('All', 'Tất cả')], ['text', 'Text'], ['code', 'Code / Cmd']]) {
        const p = document.createElement('button');
        p.type = 'button';
        p.className = 'agy-tr-pill';
        p.textContent = label;
        p.setAttribute('data-active', id === scope ? 'true' : 'false');
        p.addEventListener('click', () => {
          scope = id;
          pills.forEach((btn, key) => btn.setAttribute('data-active', key === scope ? 'true' : 'false'));
          runSearch();
        });
        pills.set(id, p);
        bar.appendChild(p);
      }
      dialog.appendChild(bar);

      const status = document.createElement('div');
      status.style.cssText = 'padding:6px 16px 0;font-size:11.5px;color:#94a3b8;';
      status.textContent = tr('Type at least 2 characters to search local transcripts.', 'Nhập ít nhất 2 ký tự để tìm trong transcript cục bộ.');
      dialog.appendChild(status);

      const body = document.createElement('div');
      body.className = 'agy-tr-body';
      dialog.appendChild(body);

      let reqSeq = 0;
      async function runSearch() {
        const q = input.value.trim();
        if (q.length < 2 && !/[^\x00-\x7f]/.test(q)) {
          body.textContent = '';
          status.textContent = tr('Type at least 2 characters to search local transcripts.', 'Nhập ít nhất 2 ký tự để tìm trong transcript cục bộ.');
          return;
        }
        const mySeq = ++reqSeq;
        status.textContent = tr('Searching with Rust engine...', 'Đang tìm bằng Rust engine...');
        try {
          const t0 = performance.now();
          const res = await callRpc({ action: 'search', query: q, scope, maxResults: 40 });
          if (mySeq !== reqSeq || disposed) return;
          const elapsed = Math.round(performance.now() - t0);
          const hits = Array.isArray(res?.results) ? res.results : [];
          status.textContent = tr(
            `${hits.length} match(es) across ${res?.scannedConversations || 0} conversation(s) in ${elapsed} ms${res?.truncated ? ' (truncated)' : ''}`,
            `${hits.length} kết quả trên ${res?.scannedConversations || 0} hội thoại trong ${elapsed} ms${res?.truncated ? ' (đã rút gọn)' : ''}`
          );
          body.textContent = '';
          if (!hits.length) {
            const empty = document.createElement('div');
            empty.style.cssText = 'color:#94a3b8;font-size:12.5px;padding:12px 0;';
            empty.textContent = tr('No matching transcript entries found.', 'Không tìm thấy mục transcript phù hợp.');
            body.appendChild(empty);
            return;
          }
          for (const hit of hits) {
            const card = document.createElement('div');
            card.className = 'agy-tr-card';

            const meta = document.createElement('div');
            meta.className = 'agy-tr-meta';
            const left = document.createElement('div');
            left.style.cssText = 'display:flex;align-items:center;gap:6px;min-width:0;';
            const badge = document.createElement('span');
            badge.className = 'agy-tr-kind';
            badge.textContent = String(hit.kind || 'text');
            const titleSpan = document.createElement('strong');
            titleSpan.style.cssText = 'color:#f4f4f5;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;';
            titleSpan.textContent = `${hit.title || hit.conversationId} · Turn #${hit.turnNumber || 1}`;
            left.appendChild(badge);
            left.appendChild(titleSpan);

            const copyBtn = document.createElement('button');
            copyBtn.type = 'button';
            copyBtn.className = 'agy-tr-btn';
            copyBtn.style.padding = '2px 8px';
            copyBtn.textContent = 'Copy';
            copyBtn.addEventListener('click', () => {
              const payload = hit.copyText || hit.snippet || '';
              try { navigator.clipboard?.writeText(payload); } catch (e) {}
              copyBtn.textContent = tr('Copied!', 'Đã copy!');
              setTimeout(() => { copyBtn.textContent = 'Copy'; }, 1200);
            });
            meta.appendChild(left);
            meta.appendChild(copyBtn);
            card.appendChild(meta);

            const snip = document.createElement('div');
            snip.className = 'agy-tr-snippet';
            renderSnippetNodes(snip, hit.snippet, hit.matchIndex, hit.matchLength);
            card.appendChild(snip);
            body.appendChild(card);
          }
        } catch (err) {
          if (mySeq !== reqSeq) return;
          status.textContent = `${tr('Search error', 'Lỗi tìm kiếm')}: ${err?.message || tr('unavailable', 'không khả dụng')}`;
        }
      }

      input.addEventListener('input', () => {
        clearTimeout(searchTimer);
        searchTimer = setTimeout(runSearch, 180);
      });
      input.focus();
      if (initialQuery) runSearch();
    }

    async function openExport(preferredId) {
      if (disposed || !cfg.markdownExport) return;
      const dialog = buildDialogShell(tr('📄 Export Conversation Markdown & Stats (Pure Rust)', '📄 Xuất hội thoại Markdown & Thống kê (Pure Rust)'));
      const myModal = modalEl;
      let selectedId = preferredId || currentConversationIdFromUrl();
      let statsSeq = 0;
      let exportSeq = 0;
      const isStale = () => disposed || modalEl !== myModal;

      const bar = document.createElement('div');
      bar.className = 'agy-tr-bar';
      const convSelect = document.createElement('select');
      convSelect.className = 'agy-tr-input';
      convSelect.style.colorScheme = 'dark';
      const optLatest = document.createElement('option');
      optLatest.value = selectedId;
      optLatest.textContent = selectedId === 'latest'
        ? tr('Latest active conversation', 'Hội thoại hoạt động gần nhất')
        : `${tr('Current', 'Hiện tại')} (${selectedId.slice(0, 12)}...)`;
      convSelect.appendChild(optLatest);
      bar.appendChild(convSelect);

      const mkCheck = (labelText) => {
        const lbl = document.createElement('label');
        lbl.style.cssText = 'display:inline-flex;align-items:center;gap:5px;font-size:12px;color:#d4d4d8;cursor:pointer;';
        const cb = document.createElement('input');
        cb.type = 'checkbox';
        lbl.appendChild(cb);
        lbl.appendChild(document.createTextNode(labelText));
        bar.appendChild(lbl);
        return cb;
      };
      const toolsCb = mkCheck(tr('Include Tools', 'Kèm Tools'));
      const thinkCb = mkCheck(tr('Include Thinking', 'Kèm Thinking'));
      dialog.appendChild(bar);

      const body = document.createElement('div');
      body.className = 'agy-tr-body';
      const statsWrap = document.createElement('div');
      statsWrap.className = 'agy-tr-stat-grid';
      body.appendChild(statsWrap);

      const statusMsg = document.createElement('div');
      statusMsg.style.cssText = 'font-size:12px;color:#94a3b8;';
      statusMsg.textContent = tr('Loading conversation stats...', 'Đang tải thống kê hội thoại...');
      body.appendChild(statusMsg);

      const actions = document.createElement('div');
      actions.style.cssText = 'display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-top:4px;';
      const dlBtn = document.createElement('button');
      dlBtn.type = 'button';
      dlBtn.className = 'agy-tr-btn agy-tr-btn-primary';
      dlBtn.textContent = tr('⬇ Download .md', '⬇ Tải xuống .md');
      const copyMdBtn = document.createElement('button');
      copyMdBtn.type = 'button';
      copyMdBtn.className = 'agy-tr-btn';
      copyMdBtn.textContent = '📋 Copy Markdown';
      const copyPathBtn = document.createElement('button');
      copyPathBtn.type = 'button';
      copyPathBtn.className = 'agy-tr-btn';
      copyPathBtn.textContent = tr('📁 Copy Transcript Path', '📁 Copy đường dẫn Transcript');
      actions.appendChild(dlBtn);
      actions.appendChild(copyMdBtn);
      actions.appendChild(copyPathBtn);
      body.appendChild(actions);
      dialog.appendChild(body);

      async function loadStats() {
        const mySeq = ++statsSeq;
        statusMsg.textContent = tr('Reading local transcript stats...', 'Đang đọc thống kê transcript cục bộ...');
        statsWrap.textContent = '';
        try {
          const st = await callRpc({ action: 'stats', conversationId: convSelect.value });
          if (isStale() || mySeq !== statsSeq) return;
          if (!st?.ok) {
            statusMsg.textContent = `${tr('Unavailable', 'Không khả dụng')}: ${st?.error || tr('no transcript found', 'không tìm thấy transcript')}`;
            return;
          }
          const items = [
            [tr('Turns', 'Lượt'), String(st.turnCount ?? 0)],
            ['Steps', String(st.stepCount ?? 0)],
            ['Tools', String(st.tools?.total ?? 0)],
            [tr('Est. Tokens', 'Ước lượng Tokens'), `~${Number(st.estTotalTokens || 0).toLocaleString()}`],
            [tr('Errors', 'Lỗi'), String(st.errorCount ?? 0)]
          ];
          for (const [lbl, val] of items) {
            const box = document.createElement('div');
            box.className = 'agy-tr-stat';
            const l = document.createElement('div');
            l.className = 'agy-tr-stat-lbl';
            l.textContent = lbl;
            const v = document.createElement('div');
            v.className = 'agy-tr-stat-val';
            v.textContent = val;
            box.appendChild(l);
            box.appendChild(v);
            statsWrap.appendChild(box);
          }
          statusMsg.textContent = `${st.title || st.conversationId} (${st.transcriptPath || ''})`;
        } catch (err) {
          if (isStale() || mySeq !== statsSeq) return;
          statusMsg.textContent = `${tr('Stats error', 'Lỗi thống kê')}: ${err?.message || tr('failed', 'thất bại')}`;
        }
      }

      async function runExport(mode) {
        const mySeq = ++exportSeq;
        statusMsg.textContent = tr('Generating Markdown in Rust...', 'Đang tạo Markdown bằng Rust...');
        try {
          const res = await callRpc({
            action: 'export',
            conversationId: convSelect.value,
            includeTools: toolsCb.checked,
            includeThinking: thinkCb.checked
          }, 15000);
          if (isStale() || mySeq !== exportSeq) return;
          if (!res?.ok || !res.markdown) {
            statusMsg.textContent = `${tr('Export failed', 'Xuất thất bại')}: ${res?.error || tr('empty', 'rỗng')}`;
            return;
          }
          if (mode === 'copy') {
            await navigator.clipboard?.writeText(res.markdown);
            if (!isStale()) statusMsg.textContent = tr(
              `Copied Markdown (${res.turnCount} turns, ~${res.estTokens} tokens).`,
              `Đã copy Markdown (${res.turnCount} lượt, ~${res.estTokens} tokens).`
            );
          } else {
            const blob = new Blob([res.markdown], { type: 'text/markdown;charset=utf-8' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = res.filename || 'conversation.md';
            document.body.appendChild(a);
            a.click();
            a.remove();
            setTimeout(() => URL.revokeObjectURL(url), 1000);
            statusMsg.textContent = tr(
              `Downloaded ${res.filename} (${res.turnCount} turns).`,
              `Đã tải xuống ${res.filename} (${res.turnCount} lượt).`
            );
          }
        } catch (err) {
          if (isStale() || mySeq !== exportSeq) return;
          statusMsg.textContent = `${tr('Export error', 'Lỗi xuất file')}: ${err?.message || tr('failed', 'thất bại')}`;
        }
      }

      dlBtn.addEventListener('click', () => void runExport('download'));
      copyMdBtn.addEventListener('click', () => void runExport('copy'));
      copyPathBtn.addEventListener('click', async () => {
        try {
          const res = await callRpc({ action: 'path', conversationId: convSelect.value });
          if (isStale()) return;
          if (res?.ok && res.path) {
            await navigator.clipboard?.writeText(res.path);
            if (!isStale()) statusMsg.textContent = `${tr('Copied path', 'Đã copy đường dẫn')}: ${res.path}`;
          }
        } catch (err) {
          if (!isStale()) statusMsg.textContent = `${tr('Copy path failed', 'Copy đường dẫn thất bại')}: ${err?.message || tr('error', 'lỗi')}`;
        }
      });
      convSelect.addEventListener('change', () => void loadStats());

      // Start loading stats immediately while recent list populates in parallel.
      void loadStats();
      try {
        const recent = await callRpc({ action: 'recent', limit: 15 });
        if (!isStale() && recent?.ok && Array.isArray(recent.conversations)) {
          for (const c of recent.conversations) {
            if (c.conversationId === selectedId) continue;
            const opt = document.createElement('option');
            opt.value = c.conversationId;
            opt.textContent = `${String(c.title || c.conversationId).slice(0, 56)} (${c.conversationId.slice(0, 8)})`;
            convSelect.appendChild(opt);
          }
        }
      } catch (e) {}
    }

    function onKeyDown(ev) {
      if (disposed) return;
      if (ev.key === 'Escape' && modalEl) {
        ev.preventDefault();
        ev.stopPropagation();
        closeModal();
        return;
      }
      const rawTarget = ev.target;
      const targetEl = rawTarget && rawTarget.nodeType === 3 ? rawTarget.parentElement : rawTarget;
      const inEditor = targetEl && typeof targetEl.closest === 'function' && targetEl.closest('.monaco-editor, .xterm');
      if (inEditor) return;
      // Use Ctrl+Alt+F (or Cmd+Option+F) to avoid colliding with IDE global Ctrl+Shift+F Find in Files.
      if ((ev.ctrlKey || ev.metaKey) && ev.altKey && !ev.shiftKey && ev.key.toLowerCase() === 'f' && cfg.transcriptSearch) {
        ev.preventDefault();
        ev.stopPropagation();
        openSearch(String(window.getSelection ? window.getSelection() : '').trim().slice(0, 80));
      } else if (ev.altKey && ev.shiftKey && !ev.ctrlKey && !ev.metaKey && ev.key.toLowerCase() === 'e' && cfg.markdownExport) {
        ev.preventDefault();
        ev.stopPropagation();
        void openExport();
      }
    }

    function applyConfig(next) {
      if (disposed || !next) return;
      Object.assign(cfg, next);
      if (!cfg.transcriptSearch && !cfg.markdownExport) {
        if (root.__AGY_CHANNELS__?.teardown) root.__AGY_CHANNELS__.teardown('transcriptTools');
        else dispose();
      }
    }

    function dispose() {
      if (disposed) return;
      disposed = true;
      ac.abort();
      closeModal();
      if (root.__AGY_TRANSCRIPT_TOOLS__) delete root.__AGY_TRANSCRIPT_TOOLS__;
      const st = document.getElementById(STYLE_ID);
      if (st) st.remove();
    }

    ensureStyle();
    root.__AGY_TRANSCRIPT_TOOLS__ = { openSearch, openExport };
    document.addEventListener('keydown', onKeyDown, { capture: true, signal: ac.signal });

    return { applyConfig, dispose };
  }

  if (root.__AGY_CHANNELS__?.register) {
    root.__AGY_CHANNELS__.register('transcriptTools', createTranscriptToolsController);
  } else {
    createTranscriptToolsController();
  }
})(typeof window !== 'undefined' ? window : globalThis);
