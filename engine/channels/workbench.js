/* Antigravity Pure-Rust Theme Engine — Workbench Enhancer Channel (Clean-Room MIT) */
(function (root) {
  'use strict';
  if (!root || typeof document === 'undefined') return;

  const STYLE_ID = 'agy-workbench-enhancer-css';
  const MIN_FOLD_LINES = 48;
  const SYNC_VARS = [
    '--background', '--content', '--shell', '--sidebar', '--card', '--border',
    '--foreground', '--muted-foreground', '--primary', '--accent',
  ];

  const CSS = [
    '.agy-wb-code-bar{position:sticky;top:0;z-index:4;display:flex;align-items:center;justify-content:space-between;gap:8px;padding:4px 10px;background:rgba(14,15,20,0.88);border-bottom:1px solid rgba(255,255,255,0.08);font-size:11px;color:#cbd5e1;font-family:system-ui,-apple-system,sans-serif;}',
    '.agy-wb-fold-btn{appearance:none;border:1px solid rgba(255,255,255,0.14);background:rgba(255,255,255,0.06);color:#e4e4e7;border-radius:6px;padding:2px 8px;font-size:11px;cursor:pointer;}',
    '.agy-wb-fold-btn:hover{background:rgba(255,255,255,0.14);color:#fff;}',
    'pre[data-agy-folded="1"] code{display:block;max-height:220px;overflow:hidden;mask-image:linear-gradient(180deg,#000 62%,transparent 100%);}',
    '.agy-wb-outline-btn{position:fixed;right:18px;bottom:86px;z-index:9992;appearance:none;border:1px solid rgba(255,255,255,0.16);background:rgba(16,17,24,0.88);color:#e4e4e7;border-radius:999px;padding:5px 11px;font-size:11.5px;font-weight:500;cursor:pointer;box-shadow:0 8px 24px rgba(0,0,0,0.45);}',
    '.agy-wb-outline-btn:hover{background:rgba(30,32,44,0.95);color:#fff;}',
    '.agy-wb-outline-pop{position:fixed;right:18px;bottom:122px;z-index:9993;width:290px;max-height:360px;display:flex;flex-direction:column;border-radius:12px;background:rgba(14,15,22,0.96);border:1px solid rgba(255,255,255,0.14);box-shadow:0 18px 44px rgba(0,0,0,0.68);overflow:hidden;font-family:system-ui,-apple-system,sans-serif;}',
    '.agy-wb-outline-hdr{display:flex;align-items:center;gap:6px;padding:8px 10px;border-bottom:1px solid rgba(255,255,255,0.08);}',
    '.agy-wb-outline-search{flex:1;min-width:0;background:rgba(255,255,255,0.06);border:1px solid rgba(255,255,255,0.12);border-radius:7px;color:#f4f4f5;font-size:12px;padding:4px 8px;outline:none;}',
    '.agy-wb-outline-list{flex:1;overflow-y:auto;padding:6px;display:flex;flex-direction:column;gap:3px;}',
    '.agy-wb-outline-item{appearance:none;border:0;background:transparent;color:#d4d4d8;text-align:left;padding:6px 8px;border-radius:7px;font-size:12px;cursor:pointer;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}',
    '.agy-wb-outline-item:hover{background:rgba(255,255,255,0.09);color:#fff;}',
    '.agy-wb-turn-sonar{outline:2px solid rgba(251,191,36,0.75)!important;outline-offset:3px;transition:outline-color 600ms ease;}'
  ].join('');

  function createWorkbenchController() {
    let disposed = false;
    let scanTimer = 0;
    let pendingIframeSync = true;
    let outlineBtn = null;
    let outlinePop = null;
    let mo = null;
    let unsubBus = null;
    const ac = new AbortController();
    const IGNORED_MUTATION_SEL = '[data-side-panel-body="true"], [data-agy-owned="1"], .monaco-editor, .xterm, #agy-quota-sidebar-card, #agy-quota-titlebar-pill, #agy-quota-popover';

    function countLinesFast(text) {
      if (!text) return 1;
      let count = 1;
      let idx = -1;
      while ((idx = text.indexOf('\n', idx + 1)) !== -1) {
        count += 1;
      }
      return count;
    }

    function ensureStyle() {
      if (!document.getElementById(STYLE_ID)) {
        const s = document.createElement('style');
        s.id = STYLE_ID;
        s.setAttribute('data-agy-owned', '1');
        s.textContent = CSS;
        (document.head || document.documentElement).appendChild(s);
      }
    }

    function enhanceCodeBlocks() {
      const blocks = document.querySelectorAll('[data-testid="conversation-view"] pre, .prose pre');
      for (const pre of blocks) {
        if (pre.dataset.agyWbCode === '1') continue;
        const code = pre.querySelector('code');
        if (!code) continue;
        const lines = countLinesFast(code.textContent || '');
        if (lines < MIN_FOLD_LINES) continue;
        pre.dataset.agyWbCode = '1';
        const bar = document.createElement('div');
        bar.className = 'agy-wb-code-bar';
        bar.setAttribute('data-agy-owned', '1');
        const tr = (en, vi) => (root.__AGY_LANG__ === 'vi' ? vi : en);
        const info = document.createElement('span');
        info.dataset.lines = String(lines);
        info.textContent = `${lines} ${tr('lines', 'dòng')}`;
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'agy-wb-fold-btn';
        btn.dataset.lines = String(lines);
        btn.textContent = `${tr('Fold', 'Thu gọn')} (${lines}L)`;
        btn.addEventListener('click', (ev) => {
          ev.stopPropagation();
          const beforeTop = pre.getBoundingClientRect().top;
          const next = pre.getAttribute('data-agy-folded') !== '1';
          if (next) {
            pre.setAttribute('data-agy-folded', '1');
            btn.textContent = `${tr('Expand', 'Mở rộng')} (${lines}L)`;
          } else {
            pre.removeAttribute('data-agy-folded');
            btn.textContent = `${tr('Fold', 'Thu gọn')} (${lines}L)`;
          }
          // Scroll-anchor compensation
          const vp = pre.closest('[data-testid="autoscroll-viewport"], .overflow-y-auto');
          if (vp) {
            const delta = pre.getBoundingClientRect().top - beforeTop;
            if (Math.abs(delta) > 2) vp.scrollTop += delta;
          }
        });
        bar.appendChild(info);
        bar.appendChild(btn);
        pre.insertBefore(bar, pre.firstChild);
      }
    }

    function collectTurns() {
      const nodes = Array.from(document.querySelectorAll('[data-testid="user-message-bubble"], [data-testid="conversation-navigator-turn"]'));
      return nodes.filter((el) => el.isConnected && el.textContent && el.textContent.trim().length > 0);
    }

    function jumpToTurn(el) {
      if (!el || !el.isConnected) return;
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      el.classList.add('agy-wb-turn-sonar');
      setTimeout(() => el.classList.remove('agy-wb-turn-sonar'), 720);
    }

    function foldHistoricalSteps() {
      const triggers = document.querySelectorAll('[data-testid="worked-for-collapsible"][aria-expanded="true"], [data-testid="thinking-collapsible-trigger"][aria-expanded="true"]');
      let folded = 0;
      for (let i = 0; i < triggers.length - 1; i++) {
        if (typeof triggers[i].click === 'function') {
          triggers[i].click();
          folded += 1;
        }
      }
      return folded;
    }

    function closeOutline() {
      if (outlinePop) {
        outlinePop.remove();
        outlinePop = null;
      }
    }

    function toggleOutline() {
      if (outlinePop) {
        closeOutline();
        return;
      }
      const turns = collectTurns();
      const pop = document.createElement('div');
      pop.className = 'agy-wb-outline-pop';
      pop.setAttribute('data-agy-owned', '1');

      const hdr = document.createElement('div');
      hdr.className = 'agy-wb-outline-hdr';
      const tr = (en, vi) => (root.__AGY_LANG__ === 'vi' ? vi : en);
      const search = document.createElement('input');
      search.type = 'search';
      search.className = 'agy-wb-outline-search';
      search.placeholder = tr(`Filter ${turns.length} prompt(s)...`, `Lọc ${turns.length} prompt...`);
      const foldStepsBtn = document.createElement('button');
      foldStepsBtn.type = 'button';
      foldStepsBtn.className = 'agy-wb-fold-btn';
      foldStepsBtn.textContent = tr('Fold Steps', 'Thu gọn Steps');
      foldStepsBtn.addEventListener('click', () => {
        const n = foldHistoricalSteps();
        foldStepsBtn.textContent = n > 0 ? tr(`Folded ${n}`, `Đã thu gọn ${n}`) : tr('All clean', 'Đã gọn hết');
      });
      hdr.appendChild(search);
      hdr.appendChild(foldStepsBtn);

      const list = document.createElement('div');
      list.className = 'agy-wb-outline-list';

      const renderList = (query) => {
        list.textContent = '';
        const q = String(query || '').trim().toLowerCase();
        let shown = 0;
        turns.forEach((node, idx) => {
          const text = node.textContent.replace(/\s+/g, ' ').trim();
          if (q && !text.toLowerCase().includes(q)) return;
          const item = document.createElement('button');
          item.type = 'button';
          item.className = 'agy-wb-outline-item';
          item.textContent = `#${idx + 1}  ${text.slice(0, 72)}`;
          item.addEventListener('click', () => {
            jumpToTurn(node);
            closeOutline();
          });
          list.appendChild(item);
          shown += 1;
        });
        if (!shown) {
          const empty = document.createElement('div');
          empty.style.cssText = 'padding:12px;text-align:center;color:#71717a;font-size:12px;';
          empty.textContent = tr('No matching prompts', 'Không có prompt phù hợp');
          list.appendChild(empty);
        }
      };

      search.addEventListener('input', () => renderList(search.value));
      renderList('');
      pop.appendChild(hdr);
      pop.appendChild(list);
      document.body.appendChild(pop);
      outlinePop = pop;
      search.focus();
    }

    function ensureOutlineButton() {
      const hasConv = Boolean(document.querySelector('[data-testid="conversation-view"]'));
      if (!hasConv) {
        if (outlineBtn) { outlineBtn.remove(); outlineBtn = null; }
        closeOutline();
        return;
      }
      if (!outlineBtn) {
        outlineBtn = document.createElement('button');
        outlineBtn.type = 'button';
        outlineBtn.className = 'agy-wb-outline-btn';
        outlineBtn.setAttribute('data-agy-owned', '1');
        outlineBtn.textContent = 'Outline';
        outlineBtn.title = root.__AGY_LANG__ === 'vi'
          ? 'Prompt Outline (Alt+Up / Alt+Down để chuyển lượt)'
          : 'Prompt Outline (Alt+Up / Alt+Down to navigate turns)';
        outlineBtn.addEventListener('click', (ev) => {
          ev.stopPropagation();
          toggleOutline();
        });
        document.body.appendChild(outlineBtn);
      }
    }

    function syncIframeThemeVars() {
      const frames = document.querySelectorAll('iframe[src^="plugin://"], iframe[src^="https://127.0.0.1"]');
      if (!frames.length) return;
      const cs = getComputedStyle(document.documentElement);
      const vars = {};
      for (const v of SYNC_VARS) {
        const val = cs.getPropertyValue(v).trim();
        if (val) vars[v] = val;
      }
      for (const f of frames) {
        try { f.contentWindow?.postMessage({ type: 'agy-theme-vars', vars }, '*'); } catch (e) {}
      }
    }

    function onKeyDown(ev) {
      if (!ev.altKey || ev.ctrlKey || ev.metaKey || ev.shiftKey) return;
      if (ev.key !== 'ArrowUp' && ev.key !== 'ArrowDown') return;
      const active = document.activeElement;
      if (active && (active.tagName === 'INPUT' || active.tagName === 'TEXTAREA' || active.isContentEditable)) return;
      const turns = collectTurns();
      if (!turns.length) return;
      ev.preventDefault();
      const mid = window.innerHeight * 0.45;
      let target = null;
      if (ev.key === 'ArrowUp') {
        for (let i = turns.length - 1; i >= 0; i--) {
          if (turns[i].getBoundingClientRect().top < mid - 40) { target = turns[i]; break; }
        }
        target = target || turns[0];
      } else {
        for (let i = 0; i < turns.length; i++) {
          if (turns[i].getBoundingClientRect().top > mid + 40) { target = turns[i]; break; }
        }
        target = target || turns[turns.length - 1];
      }
      jumpToTurn(target);
    }

    function scheduleScan() {
      if (disposed || scanTimer) return;
      scanTimer = setTimeout(() => {
        scanTimer = 0;
        if (disposed) return;
        enhanceCodeBlocks();
        ensureOutlineButton();
        if (pendingIframeSync) {
          pendingIframeSync = false;
          syncIframeThemeVars();
        }
      }, 220);
    }

    function onMutations(mutations) {
      if (disposed) return;
      let relevant = false;
      for (let i = 0; i < mutations.length; i++) {
        const m = mutations[i];
        const t = m.target;
        if (t && t.nodeType === 1 && typeof t.closest === 'function' && t.closest(IGNORED_MUTATION_SEL)) {
          continue;
        }
        relevant = true;
        if (!pendingIframeSync && m.addedNodes && m.addedNodes.length > 0) {
          for (let j = 0; j < m.addedNodes.length; j++) {
            const n = m.addedNodes[j];
            if (n && n.nodeType === 1 && (n.tagName === 'IFRAME' || (typeof n.querySelector === 'function' && n.querySelector('iframe')))) {
              pendingIframeSync = true;
              break;
            }
          }
        }
      }
      if (relevant) scheduleScan();
    }

    function applyConfig(next) {
      if (disposed) return;
      if (next && next.workbenchEnhancer === false) {
        if (root.__AGY_CHANNELS__?.teardown) root.__AGY_CHANNELS__.teardown('workbench');
        else dispose();
        return;
      }
      if (outlineBtn) {
        outlineBtn.title = root.__AGY_LANG__ === 'vi'
          ? 'Prompt Outline (Alt+Up / Alt+Down để chuyển lượt)'
          : 'Prompt Outline (Alt+Up / Alt+Down to navigate turns)';
      }
      document.querySelectorAll('.agy-wb-code-bar').forEach((bar) => {
        const isVi = root.__AGY_LANG__ === 'vi';
        const pre = bar.parentElement;
        const folded = pre && pre.getAttribute('data-agy-folded') === '1';
        const info = bar.querySelector('span[data-lines]');
        if (info) info.textContent = `${info.dataset.lines} ${isVi ? 'dòng' : 'lines'}`;
        const btn = bar.querySelector('.agy-wb-fold-btn[data-lines]');
        if (btn) btn.textContent = `${folded ? (isVi ? 'Mở rộng' : 'Expand') : (isVi ? 'Thu gọn' : 'Fold')} (${btn.dataset.lines}L)`;
      });
      pendingIframeSync = true;
      scheduleScan();
    }

    function dispose() {
      if (disposed) return;
      disposed = true;
      ac.abort();
      if (scanTimer) { clearTimeout(scanTimer); scanTimer = 0; }
      if (unsubBus) { try { unsubBus(); } catch (e) {} unsubBus = null; }
      if (mo) { mo.disconnect(); mo = null; }
      closeOutline();
      if (outlineBtn) { outlineBtn.remove(); outlineBtn = null; }
      document.querySelectorAll('.agy-wb-code-bar').forEach((n) => n.remove());
      document.querySelectorAll('pre[data-agy-wb-code]').forEach((pre) => {
        delete pre.dataset.agyWbCode;
        pre.removeAttribute('data-agy-folded');
      });
      const st = document.getElementById(STYLE_ID);
      if (st) st.remove();
    }

    ensureStyle();
    document.addEventListener('keydown', onKeyDown, { signal: ac.signal });
    document.addEventListener('click', (ev) => {
      if (outlinePop && !outlinePop.contains(ev.target) && ev.target !== outlineBtn) closeOutline();
    }, { signal: ac.signal });
    const bus = root.__AGY_DOM_BUS__;
    if (bus && typeof bus.subscribe === 'function') {
      unsubBus = bus.subscribe('workbench', onMutations, { priority: 'low', throttleMs: 140, ignoreEditor: true, ignoreSidePanel: true });
    } else if (typeof MutationObserver !== 'undefined' && document.body) {
      mo = new MutationObserver(onMutations);
      mo.observe(document.body, { childList: true, subtree: true });
    }
    scheduleScan();

    return { applyConfig, dispose };
  }

  if (root.__AGY_CHANNELS__?.register) {
    root.__AGY_CHANNELS__.register('workbench', createWorkbenchController);
  } else {
    createWorkbenchController();
  }
})(typeof window !== 'undefined' ? window : globalThis);
