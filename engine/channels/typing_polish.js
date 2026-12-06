/* Antigravity Pure-Rust Theme Engine — Smooth Typing Caret & Velvet Stream Fade (Clean-Room MIT) */
(function (root) {
  'use strict';
  if (!root || typeof document === 'undefined') return;

  const STYLE_ID = 'agy-typing-polish-css';
  const HIGHLIGHT_NAMES = ['agy-sf-0', 'agy-sf-1', 'agy-sf-2', 'agy-sf-3', 'agy-sf-4'];
  const MAX_RANGES = 36;

  const CSS = [
    '.agy-smooth-caret{position:fixed;left:0;top:0;width:2px;border-radius:2px;pointer-events:none;z-index:9994;background:var(--agy-caret-color,#f8fafc);box-shadow:0 0 8px rgba(248,250,252,0.45);transition:transform 68ms cubic-bezier(.22,1,.36,1),height 68ms ease,opacity 120ms ease;will-change:transform,opacity;opacity:0;}',
    '.agy-smooth-caret[data-vis="1"]{opacity:1;animation:agy-caret-blink 1.05s ease-in-out infinite;}',
    '.agy-smooth-caret[data-typing="1"]{animation:none!important;opacity:1;}',
    '@keyframes agy-caret-blink{0%,45%,100%{opacity:1}55%,90%{opacity:.18}}',
    '::highlight(agy-sf-0){color:color-mix(in srgb,currentColor 22%,transparent);}',
    '::highlight(agy-sf-1){color:color-mix(in srgb,currentColor 44%,transparent);}',
    '::highlight(agy-sf-2){color:color-mix(in srgb,currentColor 66%,transparent);}',
    '::highlight(agy-sf-3){color:color-mix(in srgb,currentColor 84%,transparent);}',
    '::highlight(agy-sf-4){color:color-mix(in srgb,currentColor 96%,transparent);}',
    '@media (prefers-reduced-motion:reduce){.agy-smooth-caret{transition:none!important;animation:none!important;}}'
  ].join('');

  function createTypingPolishController() {
    let disposed = false;
    let caretEnabled = true;
    let fadeEnabled = true;
    let caretEl = null;
    let rafId = 0;
    let typingTimer = 0;
    let fadeTimer = 0;
    let mo = null;
    const activeRanges = [];
    const ac = new AbortController();

    function ensureStyle() {
      if (!document.getElementById(STYLE_ID)) {
        const s = document.createElement('style');
        s.id = STYLE_ID;
        s.setAttribute('data-agy-owned', '1');
        s.textContent = CSS;
        (document.head || document.documentElement).appendChild(s);
      }
    }

    function ensureCaret() {
      if (!caretEnabled) {
        if (caretEl) { caretEl.remove(); caretEl = null; }
        return null;
      }
      if (!caretEl) {
        caretEl = document.createElement('div');
        caretEl.className = 'agy-smooth-caret';
        caretEl.setAttribute('data-agy-owned', '1');
        document.body.appendChild(caretEl);
      }
      return caretEl;
    }

    // FastDOM measure -> mutate separated caret update
    function scheduleCaretUpdate(isTyping) {
      if (disposed || !caretEnabled) return;
      const activeNow = document.activeElement;
      if (!activeNow || !activeNow.isContentEditable) {
        if (caretEl && caretEl.getAttribute('data-vis') !== '0') {
          caretEl.setAttribute('data-vis', '0');
        }
        return;
      }
      if (isTyping && caretEl) {
        caretEl.setAttribute('data-typing', '1');
        clearTimeout(typingTimer);
        typingTimer = setTimeout(() => {
          if (caretEl) caretEl.removeAttribute('data-typing');
        }, 420);
      }
      if (rafId) return;
      rafId = requestAnimationFrame(() => {
        rafId = 0;
        if (disposed || !caretEnabled) return;
        const el = ensureCaret();
        if (!el) return;
        const active = document.activeElement;
        if (!active || !active.isContentEditable || !active.closest('.surface-composer, .surface-composer-card, [data-testid="agent-input-box"]')) {
          el.setAttribute('data-vis', '0');
          return;
        }
        const sel = window.getSelection ? window.getSelection() : null;
        if (!sel || !sel.rangeCount || !sel.isCollapsed) {
          el.setAttribute('data-vis', '0');
          return;
        }
        const range = sel.getRangeAt(0);
        let rect = range.getBoundingClientRect();
        if ((!rect || (rect.width === 0 && rect.height === 0)) && active) {
          const r2 = active.getBoundingClientRect();
          rect = { left: r2.left + 8, top: r2.top + 8, height: 18 };
        }
        if (!rect || rect.height <= 0) {
          el.setAttribute('data-vis', '0');
          return;
        }
        // Mutate phase
        el.style.transform = `translate3d(${Math.round(rect.left)}px, ${Math.round(rect.top)}px, 0)`;
        el.style.height = Math.max(14, Math.min(28, Math.round(rect.height))) + 'px';
        el.setAttribute('data-vis', '1');
      });
    }

    function clearHighlights() {
      activeRanges.length = 0;
      if (typeof CSS !== 'undefined' && CSS.highlights) {
        for (const name of HIGHLIGHT_NAMES) {
          try { CSS.highlights.delete(name); } catch (e) {}
        }
      }
    }

    function stepFade() {
      fadeTimer = 0;
      if (disposed || !fadeEnabled || typeof CSS === 'undefined' || !CSS.highlights) {
        clearHighlights();
        return;
      }
      const now = performance.now();
      const buckets = [[], [], [], [], []];
      for (let i = activeRanges.length - 1; i >= 0; i--) {
        const entry = activeRanges[i];
        const age = now - entry.at;
        if (age >= 300 || !entry.range.startContainer || !entry.range.startContainer.isConnected) {
          activeRanges.splice(i, 1);
          continue;
        }
        const idx = Math.min(4, Math.floor(age / 60));
        buckets[idx].push(entry.range);
      }
      for (let i = 0; i < 5; i++) {
        if (buckets[i].length) {
          try { CSS.highlights.set(HIGHLIGHT_NAMES[i], new Highlight(...buckets[i])); } catch (e) {}
        } else {
          try { CSS.highlights.delete(HIGHLIGHT_NAMES[i]); } catch (e) {}
        }
      }
      if (activeRanges.length) {
        fadeTimer = setTimeout(stepFade, 60);
      }
    }

    function onStreamMutations(mutations) {
      if (disposed || !fadeEnabled || typeof CSS === 'undefined' || !CSS.highlights || typeof Highlight === 'undefined') return;
      const now = performance.now();
      let added = false;
      for (const m of mutations) {
        if (m.type !== 'childList' || !m.addedNodes || !m.addedNodes.length) continue;
        const targetEl = m.target && m.target.nodeType === 1 ? m.target : null;
        if (targetEl && typeof targetEl.closest === 'function') {
          if (!targetEl.closest('[data-testid="conversation-view"]')) continue;
          if (targetEl.closest('pre, code, [data-side-panel-body="true"], [data-testid="user-message-bubble"]')) continue;
        }
        for (const node of m.addedNodes) {
          if (node.nodeType !== 3 || !node.data || !node.data.trim()) continue;
          const parent = node.parentElement;
          if (!parent || !parent.closest('[data-testid="conversation-view"]')) continue;
          if (parent.closest('pre, code, [data-testid="user-message-bubble"]')) continue;
          try {
            const r = document.createRange();
            r.selectNodeContents(node);
            if (activeRanges.length >= MAX_RANGES) activeRanges.shift();
            activeRanges.push({ range: r, at: now });
            added = true;
          } catch (e) {}
        }
      }
      if (added && !fadeTimer) {
        fadeTimer = setTimeout(stepFade, 16);
      }
    }

    function applyConfig(next) {
      if (disposed || !next || typeof next !== 'object') return;
      if (typeof next.smoothCaret === 'boolean') caretEnabled = next.smoothCaret;
      if (typeof next.streamFade === 'boolean') fadeEnabled = next.streamFade;
      if (!caretEnabled && !fadeEnabled) {
        if (root.__AGY_CHANNELS__?.teardown) root.__AGY_CHANNELS__.teardown('typingPolish');
        else dispose();
        return;
      }
      if (!caretEnabled && caretEl) { caretEl.remove(); caretEl = null; }
      if (!fadeEnabled) clearHighlights();
      if (typeof next.themePrimary === 'string') {
        document.documentElement.style.setProperty('--agy-caret-color', next.themePrimary);
      }
    }

    function dispose() {
      if (disposed) return;
      disposed = true;
      ac.abort();
      if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
      if (typingTimer) { clearTimeout(typingTimer); typingTimer = 0; }
      if (fadeTimer) { clearTimeout(fadeTimer); fadeTimer = 0; }
      if (mo) { mo.disconnect(); mo = null; }
      clearHighlights();
      if (caretEl) { caretEl.remove(); caretEl = null; }
      const st = document.getElementById(STYLE_ID);
      if (st) st.remove();
    }

    ensureStyle();
    document.addEventListener('selectionchange', () => scheduleCaretUpdate(false), { signal: ac.signal });
    document.addEventListener('input', () => scheduleCaretUpdate(true), { capture: true, signal: ac.signal });
    document.addEventListener('keyup', () => scheduleCaretUpdate(true), { capture: true, signal: ac.signal });
    window.addEventListener('blur', () => { if (caretEl) caretEl.setAttribute('data-vis', '0'); }, { signal: ac.signal });

    mo = new MutationObserver(onStreamMutations);
    mo.observe(document.body, { childList: true, subtree: true });

    const ctx = root.__AGY_CHANNELS__?.getContext?.() || (typeof agyChannelConfig === 'object' ? agyChannelConfig : {});
    applyConfig(ctx);

    return { applyConfig, dispose };
  }

  if (root.__AGY_CHANNELS__?.register) {
    root.__AGY_CHANNELS__.register('typingPolish', createTypingPolishController);
  } else {
    createTypingPolishController();
  }
})(typeof window !== 'undefined' ? window : globalThis);
