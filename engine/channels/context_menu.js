/* Antigravity Pure-Rust Theme Engine — Conversation Context Menu & /btw Shortcuts (Clean-Room MIT) */
(function (root) {
  'use strict';
  if (!root || typeof document === 'undefined') return;

  const STYLE_ID = 'agy-context-menu-css';
  const CONV_SEL = '[data-testid="conversation-view"]';
  const EXCL_SEL = 'input, textarea, select, [contenteditable="true"], [role="textbox"], a[href], button, [role="button"], .agy-mascot-actor-wrap, #agy-custom-theme-modal-backdrop, [role="dialog"], [role="menu"]';

  const CSS = [
    '.agy-ctx-menu{position:fixed;z-index:100002;min-width:196px;padding:5px;border-radius:10px;background:rgba(14,16,22,0.96);border:1px solid rgba(255,255,255,0.14);box-shadow:0 18px 44px rgba(0,0,0,0.68);display:flex;flex-direction:column;gap:2px;font-family:system-ui,-apple-system,sans-serif;}',
    '.agy-ctx-item{appearance:none;border:0;background:transparent;color:#e4e4e7;font-size:12.5px;padding:6px 10px;border-radius:7px;cursor:pointer;display:flex;align-items:center;justify-content:space-between;gap:12px;text-align:left;}',
    '.agy-ctx-item:hover{background:rgba(255,255,255,0.1);color:#fff;}',
    '.agy-ctx-sep{height:1px;margin:3px 6px;background:rgba(255,255,255,0.08);}',
    '.agy-ctx-hint{font-size:10.5px;color:#71717a;padding:3px 10px 4px;}'
  ].join('');

  function createContextMenuController() {
    let disposed = false;
    let menuEl = null;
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

    function closeMenu() {
      if (menuEl) {
        menuEl.remove();
        menuEl = null;
      }
    }

    function insertIntoComposer(text) {
      const box = document.querySelector('[data-testid="agent-input-box"] [contenteditable="true"], .surface-composer-card [contenteditable="true"], .surface-composer-card textarea');
      if (!box) return false;
      box.focus();
      try {
        if (box.tagName === 'TEXTAREA' || box.tagName === 'INPUT') {
          box.value = text;
          box.dispatchEvent(new Event('input', { bubbles: true }));
        } else {
          document.execCommand('insertText', false, text);
        }
        return true;
      } catch (e) {
        return false;
      }
    }

    function onContextMenu(ev) {
      if (disposed || ev.shiftKey) return;
      const target = ev.target && ev.target.nodeType === 1 ? ev.target : null;
      if (!target) return;
      if (!target.closest(CONV_SEL) || target.closest(EXCL_SEL)) return;

      ev.preventDefault();
      closeMenu();
      const sel = String(window.getSelection ? window.getSelection() : '').trim().slice(0, 1200);

      const menu = document.createElement('div');
      menu.className = 'agy-ctx-menu';
      menu.setAttribute('data-agy-owned', '1');

      const addItem = (label, shortcut, fn) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'agy-ctx-item';
        const l = document.createElement('span');
        l.textContent = label;
        const r = document.createElement('span');
        r.style.cssText = 'font-size:11px;color:#94a3b8;';
        r.textContent = shortcut;
        btn.appendChild(l);
        btn.appendChild(r);
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          closeMenu();
          fn();
        });
        menu.appendChild(btn);
      };

      if (sel) {
        addItem(tr('Copy selection', 'Copy đoạn đã chọn'), 'Ctrl+C', () => {
          try { navigator.clipboard?.writeText(sel); } catch (e) {}
        });
      }
      addItem(
        sel ? tr('Ask /btw on selection', 'Hỏi /btw về đoạn chọn') : tr('Open /btw side question', 'Mở câu hỏi phụ /btw'),
        '/btw',
        () => {
          insertIntoComposer(sel ? `/btw Regarding:\n> ${sel.replace(/\n/g, '\n> ')}\n\n` : '/btw ');
        }
      );
      const sep = document.createElement('div');
      sep.className = 'agy-ctx-sep';
      menu.appendChild(sep);

      addItem(
        sel ? tr('Plan from selection', 'Lập /plan từ đoạn chọn') : tr('Start /plan', 'Bắt đầu /plan'),
        '/plan',
        () => {
          insertIntoComposer(sel ? `/plan ${sel}` : '/plan ');
        }
      );
      addItem(tr('Compact context', 'Compact context'), '/compact', () => insertIntoComposer('/compact'));
      addItem(tr('Capture learnings', 'Ghi lại learnings'), '/learn', () => insertIntoComposer('/learn'));
      addItem(tr('Grill-me alignment', 'Phản biện /grill-me'), '/grill-me', () => insertIntoComposer('/grill-me'));

      if (root.__AGY_TRANSCRIPT_TOOLS__) {
        const sep2 = document.createElement('div');
        sep2.className = 'agy-ctx-sep';
        menu.appendChild(sep2);
        addItem(
          sel ? tr('Search selection in transcripts', 'Tìm đoạn chọn trong transcript') : tr('Search all transcripts', 'Tìm toàn bộ transcript'),
          'Ctrl+Alt+F',
          () => {
            root.__AGY_TRANSCRIPT_TOOLS__?.openSearch?.(sel.slice(0, 80));
          }
        );
        addItem(tr('Export chat to Markdown', 'Xuất chat ra Markdown'), 'Alt+Shift+E', () => {
          root.__AGY_TRANSCRIPT_TOOLS__?.openExport?.();
        });
      }

      const hint = document.createElement('div');
      hint.className = 'agy-ctx-hint';
      hint.textContent = tr('Shift + Right-click for native menu', 'Shift + Chuột phải để mở menu gốc');
      menu.appendChild(hint);

      document.body.appendChild(menu);
      const rect = menu.getBoundingClientRect();
      menu.style.left = Math.min(window.innerWidth - rect.width - 8, Math.max(8, ev.clientX)) + 'px';
      menu.style.top = Math.min(window.innerHeight - rect.height - 8, Math.max(8, ev.clientY)) + 'px';
      menuEl = menu;
    }

    function applyConfig(next) {
      if (disposed) return;
      if (next && next.contextMenu === false) {
        if (root.__AGY_CHANNELS__?.teardown) root.__AGY_CHANNELS__.teardown('contextMenu');
        else dispose();
      }
    }

    function dispose() {
      if (disposed) return;
      disposed = true;
      ac.abort();
      closeMenu();
      const st = document.getElementById(STYLE_ID);
      if (st) st.remove();
    }

    ensureStyle();
    document.addEventListener('contextmenu', onContextMenu, { capture: true, signal: ac.signal });
    document.addEventListener('click', closeMenu, { signal: ac.signal });
    document.addEventListener('keydown', (ev) => { if (ev.key === 'Escape') closeMenu(); }, { signal: ac.signal });

    return { applyConfig, dispose };
  }

  if (root.__AGY_CHANNELS__?.register) {
    root.__AGY_CHANNELS__.register('contextMenu', createContextMenuController);
  } else {
    createContextMenuController();
  }
})(typeof window !== 'undefined' ? window : globalThis);
