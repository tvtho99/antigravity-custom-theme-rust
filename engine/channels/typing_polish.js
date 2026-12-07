/* Antigravity Pure-Rust Theme Engine — Smooth Typing Caret & Velvet Stream Fade (Clean-Room MIT) */
(function (root) {
  'use strict';
  if (!root || typeof document === 'undefined') return;

  const STYLE_ID = 'agy-typing-polish-css';
  const CARET_ID = 'agy-smooth-caret';
  const HOST_ATTR = 'data-agy-smooth-caret-host';
  const COMPOSER_SEL = '.surface-composer, .surface-composer-card, [data-testid="agent-input-box"], [data-testid="composer-editor"], [data-testid="subagent-tab-composer"], .agy-composer';
  const BLOCK_TAGS = new Set(['P', 'DIV', 'LI', 'BLOCKQUOTE', 'PRE', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6']);
  const HIGHLIGHT_NAMES = ['agy-sf-0', 'agy-sf-1', 'agy-sf-2', 'agy-sf-3', 'agy-sf-4'];
  const MAX_RANGES = 36;

  const CSS = [
    '.agy-smooth-caret{position:fixed;left:0;top:0;width:2px;border-radius:2px;pointer-events:none;z-index:9994;background:var(--agy-caret-color,#f8fafc);box-shadow:0 0 8px color-mix(in srgb,var(--agy-caret-color,#f8fafc) 55%,transparent);transition:transform 68ms cubic-bezier(.22,1,.36,1),height 68ms ease,opacity 120ms ease;will-change:transform,opacity;opacity:0;}',
    '.agy-smooth-caret[data-vis="1"]{opacity:1;animation:agy-caret-blink 1.05s ease-in-out infinite;}',
    '.agy-smooth-caret[data-typing="1"]{animation:none!important;opacity:1;}',
    '.agy-smooth-caret[data-snap="1"]{transition:none!important;}',
    '[contenteditable="true"][data-agy-smooth-caret-host="1"],[contenteditable="true"][data-agy-smooth-caret-host="1"] *{caret-color:transparent!important;}',
    '@keyframes agy-caret-blink{0%,45%,100%{opacity:1}55%,90%{opacity:.18}}',
    '::highlight(agy-sf-0){color:color-mix(in srgb,currentColor 22%,transparent);}',
    '::highlight(agy-sf-1){color:color-mix(in srgb,currentColor 44%,transparent);}',
    '::highlight(agy-sf-2){color:color-mix(in srgb,currentColor 66%,transparent);}',
    '::highlight(agy-sf-3){color:color-mix(in srgb,currentColor 84%,transparent);}',
    '::highlight(agy-sf-4){color:color-mix(in srgb,currentColor 96%,transparent);}',
    '@media (prefers-reduced-motion:reduce){.agy-smooth-caret{transition:none!important;animation:none!important;}}'
  ].join('');

  function isValidRect(rect) {
    return Boolean(
      rect &&
      Number.isFinite(rect.left) &&
      Number.isFinite(rect.top) &&
      Number.isFinite(rect.height) &&
      rect.height > 0 &&
      !(rect.left === 0 && rect.top === 0 && rect.width === 0 && rect.height === 0)
    );
  }

  function readRects(target) {
    if (!target) return [];
    try {
      if (typeof target.getClientRects === 'function') {
        const rects = Array.from(target.getClientRects()).filter(isValidRect);
        if (rects.length) return rects;
      }
      if (typeof target.getBoundingClientRect === 'function') {
        const rect = target.getBoundingClientRect();
        if (isValidRect(rect)) return [rect];
      }
    } catch (e) {}
    return [];
  }

  function getNodeRects(node) {
    if (!node) return [];
    if (node.nodeType === 1) return readRects(node);
    if (node.nodeType === 3 && typeof document.createRange === 'function') {
      try {
        const range = document.createRange();
        range.selectNodeContents(node);
        return readRects(range);
      } catch (e) {}
    }
    return [];
  }

  function measureEmptyBlock(el) {
    const rect = readRects(el)[0];
    if (!rect) return null;
    let cs = null;
    try { if (typeof getComputedStyle === 'function') cs = getComputedStyle(el); } catch (e) {}
    const num = (prop) => (cs ? (parseFloat(cs[prop]) || 0) : 0);
    const fontSize = num('fontSize') || 14;
    const caretH = Math.max(14, Math.min(28, fontSize * 1.28));
    const lineH = cs && cs.lineHeight && cs.lineHeight !== 'normal' ? (num('lineHeight') || caretH) : caretH;
    const isRtl = Boolean(cs && cs.direction === 'rtl');
    const left = isRtl ? (rect.right - num('paddingRight') - num('borderRightWidth')) : (rect.left + num('paddingLeft') + num('borderLeftWidth'));
    const top = rect.top + num('paddingTop') + num('borderTopWidth') + Math.max(0, (lineH - caretH) / 2);
    return { left, top, height: caretH };
  }

  function measureNodeEdge(node, atEnd) {
    if (!node) return null;
    if (node.nodeType === 1 && node.tagName === 'BR') {
      const brRect = readRects(node)[0];
      return brRect ? { left: brRect.left, top: brRect.top, height: brRect.height } : null;
    }
    if (node.nodeType === 1 && BLOCK_TAGS.has(node.tagName)) {
      const edgeChild = atEnd ? node.lastChild : node.firstChild;
      if (edgeChild) {
        const edgeRect = measureNodeEdge(edgeChild, atEnd);
        if (edgeRect) return edgeRect;
      }
      return measureEmptyBlock(node);
    }
    const rects = getNodeRects(node);
    if (!rects.length) return null;
    const picked = atEnd ? rects[rects.length - 1] : rects[0];
    return { left: atEnd ? picked.right : picked.left, top: picked.top, height: picked.height };
  }

  function measureElementPosition(container, offset) {
    if (!container || container.nodeType !== 1) return null;
    const children = container.childNodes;
    const count = children ? children.length : 0;

    if (offset >= 0 && offset < count) {
      const nextRect = measureNodeEdge(children[offset], false);
      if (nextRect) return nextRect;
    }
    if (offset > 0 && offset - 1 < count) {
      const prevRect = measureNodeEdge(children[offset - 1], true);
      if (prevRect) return prevRect;
    }
    if (typeof container.querySelector === 'function') {
      const brRect = readRects(container.querySelector('br'))[0];
      if (brRect) return { left: brRect.left, top: brRect.top, height: brRect.height };
    }
    return measureEmptyBlock(container);
  }

  function measureCaretRect(range) {
    if (!range) return null;
    const direct = readRects(range)[0];
    if (direct) return { left: direct.left, top: direct.top, height: direct.height };

    const container = range.startContainer;
    const offset = range.startOffset || 0;
    if (!container) return null;

    if (container.nodeType === 3) {
      const len = container.length || 0;
      if (typeof document.createRange === 'function' && len > 0) {
        try {
          const sub = document.createRange();
          const atEnd = offset > 0;
          const end = atEnd ? Math.min(offset, len) : 1;
          sub.setStart(container, atEnd ? Math.max(0, end - 1) : 0);
          sub.setEnd(container, end);
          const rects = readRects(sub);
          if (rects.length) {
            const picked = atEnd ? rects[rects.length - 1] : rects[0];
            return { left: atEnd ? picked.right : picked.left, top: picked.top, height: picked.height };
          }
        } catch (e) {}
      }
      const parent = container.parentNode;
      if (parent && parent.nodeType === 1) {
        const idx = parent.childNodes ? Array.prototype.indexOf.call(parent.childNodes, container) : -1;
        return measureElementPosition(parent, idx >= 0 ? idx : 0);
      }
      return null;
    }

    return container.nodeType === 1 ? measureElementPosition(container, offset) : null;
  }

  function createTypingPolishController() {
    let disposed = false;
    let caretEnabled = true;
    let fadeEnabled = true;
    let caretEl = null;
    let activeHostEl = null;
    let rafId = 0;
    let snapRafId = 0;
    let pendingTyping = false;
    let typingTimer = 0;
    let fadeTimer = 0;
    let mo = null;
    let unsubBus = null;
    const activeRanges = [];
    const ac = new AbortController();

    function getComposerSelector() {
      return (root.__AGY_HOST_SELECTORS__ && root.__AGY_HOST_SELECTORS__.INTERACTION && root.__AGY_HOST_SELECTORS__.INTERACTION.composerContainer) || COMPOSER_SEL;
    }

    function isComposerEditable(el) {
      return Boolean(
        el &&
        el.nodeType === 1 &&
        el.isConnected !== false &&
        el.isContentEditable &&
        typeof el.closest === 'function' &&
        el.closest(getComposerSelector())
      );
    }

    function ensureStyle() {
      let s = document.getElementById(STYLE_ID);
      if (!s) {
        s = document.createElement('style');
        s.id = STYLE_ID;
        s.setAttribute('data-agy-owned', '1');
        (document.head || document.documentElement).appendChild(s);
      }
      if (s.textContent !== CSS) s.textContent = CSS;
    }

    function setCaretHost(el) {
      if (activeHostEl && activeHostEl !== el) {
        try { activeHostEl.removeAttribute(HOST_ATTR); } catch (e) {}
      }
      activeHostEl = el || null;
      if (activeHostEl && activeHostEl.getAttribute(HOST_ATTR) !== '1') {
        try { activeHostEl.setAttribute(HOST_ATTR, '1'); } catch (e) {}
      }
    }

    function clearCaretHost(sweepAll) {
      if (activeHostEl) {
        try { activeHostEl.removeAttribute(HOST_ATTR); } catch (e) {}
        activeHostEl = null;
      }
      if (sweepAll && typeof document.querySelectorAll === 'function') {
        try {
          const stale = document.querySelectorAll('[' + HOST_ATTR + ']');
          for (let i = 0; i < stale.length; i++) stale[i].removeAttribute(HOST_ATTR);
        } catch (e) {}
      }
    }

    function removeAllCarets() {
      if (caretEl) {
        try { caretEl.remove(); } catch (e) {}
        caretEl = null;
      }
      if (typeof document.querySelectorAll === 'function') {
        try {
          const list = document.querySelectorAll('.agy-smooth-caret');
          for (let i = 0; i < list.length; i++) list[i].remove();
        } catch (e) {}
      }
    }

    function ensureCaret() {
      if (!caretEnabled) {
        removeAllCarets();
        return null;
      }
      if (caretEl && caretEl.isConnected !== false) return caretEl;
      removeAllCarets();
      caretEl = document.createElement('div');
      caretEl.id = CARET_ID;
      caretEl.className = 'agy-smooth-caret';
      caretEl.setAttribute('data-agy-owned', '1');
      caretEl.setAttribute('data-vis', '0');
      if (document.body) document.body.appendChild(caretEl);
      return caretEl;
    }

    function hideCaret(keepHost) {
      if (snapRafId) {
        cancelAnimationFrame(snapRafId);
        snapRafId = 0;
      }
      if (caretEl && caretEl.getAttribute('data-vis') !== '0') {
        caretEl.setAttribute('data-vis', '0');
      }
      if (caretEl) caretEl.removeAttribute('data-snap');
      if (!keepHost) clearCaretHost(false);
    }

    function markTyping(el) {
      if (!el) return;
      el.setAttribute('data-typing', '1');
      clearTimeout(typingTimer);
      typingTimer = setTimeout(() => {
        if (caretEl) caretEl.removeAttribute('data-typing');
      }, 420);
    }

    // FastDOM measure -> mutate separated caret update
    function scheduleCaretUpdate(isTyping) {
      if (disposed || !caretEnabled) return;
      if (typeof document.hasFocus === 'function' && !document.hasFocus()) {
        hideCaret(false);
        return;
      }
      const activeNow = document.activeElement;
      if (!isComposerEditable(activeNow)) {
        hideCaret(false);
        return;
      }
      // Suppress native caret synchronously on focused composer to prevent 1-frame dual-caret flash.
      const selNow = window.getSelection ? window.getSelection() : null;
      if (selNow && selNow.rangeCount && selNow.isCollapsed) {
        setCaretHost(activeNow);
      }
      if (isTyping) {
        pendingTyping = true;
        if (caretEl) markTyping(caretEl);
      }
      if (rafId) return;
      rafId = requestAnimationFrame(() => {
        rafId = 0;
        const wasTyping = pendingTyping;
        pendingTyping = false;
        if (disposed || !caretEnabled) return;
        if (typeof document.hasFocus === 'function' && !document.hasFocus()) {
          hideCaret(false);
          return;
        }
        const active = document.activeElement;
        if (!isComposerEditable(active)) {
          hideCaret(false);
          return;
        }
        const sel = window.getSelection ? window.getSelection() : null;
        if (!sel || !sel.rangeCount || !sel.isCollapsed) {
          hideCaret(false);
          return;
        }
        const range = sel.getRangeAt(0);
        if (range.startContainer && typeof active.contains === 'function' && !active.contains(range.startContainer)) {
          hideCaret(false);
          return;
        }
        let rect = measureCaretRect(range);
        if (!rect || !Number.isFinite(rect.height) || rect.height <= 0) {
          hideCaret(false);
          return;
        }
        const edRect = typeof active.getBoundingClientRect === 'function' ? active.getBoundingClientRect() : null;
        if (edRect && isValidRect(edRect)) {
          const caretTop = rect.top;
          const caretBottom = rect.top + rect.height;
          if (caretBottom <= edRect.top + 2 || caretTop >= edRect.bottom - 2 || rect.left < edRect.left - 4 || rect.left > edRect.right + 4) {
            setCaretHost(active);
            hideCaret(true);
            return;
          }
          const clippedTop = Math.max(edRect.top, caretTop);
          const clippedBottom = Math.min(edRect.bottom, caretBottom);
          const clippedHeight = clippedBottom - clippedTop;
          if (clippedHeight < 4) {
            setCaretHost(active);
            hideCaret(true);
            return;
          }
          rect = { left: rect.left, top: clippedTop, height: clippedHeight };
        }

        const dpr = (typeof window !== 'undefined' && window.devicePixelRatio > 0) ? window.devicePixelRatio : 1;
        const snapPx = (v) => Math.round(v * dpr) / dpr;
        const x = snapPx(rect.left);
        const y = snapPx(rect.top);
        const h = snapPx(Math.max(14, Math.min(28, rect.height)));

        // Mutate phase
        const el = ensureCaret();
        if (!el) return;
        setCaretHost(active);
        const wasVisible = el.getAttribute('data-vis') === '1';
        if (!wasVisible) {
          el.setAttribute('data-snap', '1');
        }
        el.style.transform = `translate3d(${x}px, ${y}px, 0)`;
        el.style.height = h + 'px';
        el.setAttribute('data-vis', '1');
        if (wasTyping) markTyping(el);
        if (!wasVisible) {
          if (snapRafId) cancelAnimationFrame(snapRafId);
          snapRafId = requestAnimationFrame(() => {
            snapRafId = 0;
            if (caretEl) caretEl.removeAttribute('data-snap');
          });
        }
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
      if (!caretEnabled) {
        clearCaretHost(true);
        removeAllCarets();
      }
      if (!fadeEnabled) clearHighlights();
      if (typeof next.themePrimary === 'string') {
        document.documentElement.style.setProperty('--agy-caret-color', next.themePrimary);
      }
      if (caretEnabled && isComposerEditable(document.activeElement)) {
        scheduleCaretUpdate(false);
      }
    }

    function dispose() {
      if (disposed) return;
      disposed = true;
      ac.abort();
      if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
      if (snapRafId) { cancelAnimationFrame(snapRafId); snapRafId = 0; }
      if (typingTimer) { clearTimeout(typingTimer); typingTimer = 0; }
      if (fadeTimer) { clearTimeout(fadeTimer); fadeTimer = 0; }
      if (unsubBus) { try { unsubBus(); } catch (e) {} unsubBus = null; }
      if (mo) { mo.disconnect(); mo = null; }
      clearHighlights();
      clearCaretHost(true);
      removeAllCarets();
      const st = document.getElementById(STYLE_ID);
      if (st) st.remove();
    }

    function onFocusIn(ev) {
      const target = ev && ev.target ? ev.target : document.activeElement;
      if (isComposerEditable(target)) {
        scheduleCaretUpdate(false);
      } else {
        hideCaret(false);
      }
    }

    function onFocusOut(ev) {
      const nextTarget = ev && ev.relatedTarget ? ev.relatedTarget : null;
      if (!isComposerEditable(nextTarget)) {
        hideCaret(false);
      }
    }

    function onScroll(ev) {
      if (disposed || !caretEnabled || !activeHostEl) return;
      const t = ev && ev.target;
      if (!t || t === document || t === activeHostEl || (typeof t.contains === 'function' && t.contains(activeHostEl))) {
        scheduleCaretUpdate(false);
      }
    }

    ensureStyle();
    const onCaretMove = () => scheduleCaretUpdate(false);
    const onTyping = () => scheduleCaretUpdate(true);
    document.addEventListener('selectionchange', onCaretMove, { signal: ac.signal });
    ['input', 'keydown', 'keyup', 'compositionstart', 'compositionupdate', 'compositionend'].forEach((ev) => {
      document.addEventListener(ev, onTyping, { capture: true, signal: ac.signal });
    });
    document.addEventListener('focusin', onFocusIn, { capture: true, signal: ac.signal });
    document.addEventListener('focusout', onFocusOut, { capture: true, signal: ac.signal });
    document.addEventListener('scroll', onScroll, { capture: true, passive: true, signal: ac.signal });
    window.addEventListener('blur', () => hideCaret(false), { signal: ac.signal });
    window.addEventListener('focus', onCaretMove, { signal: ac.signal });
    window.addEventListener('resize', onCaretMove, { passive: true, signal: ac.signal });

    const bus = root.__AGY_DOM_BUS__;
    if (bus && typeof bus.subscribe === 'function') {
      unsubBus = bus.subscribe('typingPolish', onStreamMutations, { priority: 'normal', ignoreEditor: true, ignoreSidePanel: true });
    } else if (typeof MutationObserver !== 'undefined' && document.body) {
      mo = new MutationObserver(onStreamMutations);
      mo.observe(document.body, { childList: true, subtree: true });
    }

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
