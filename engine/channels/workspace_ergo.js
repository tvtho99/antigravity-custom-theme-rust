/* Antigravity Pure-Rust Theme Engine — Workspace Ergonomics (Compact, Bubble Tint, Unread Badge, Outline & Pin) (MIT) */
(function (root) {
  'use strict';
  if (!root || typeof document === 'undefined') return;

  const STYLE_ID = 'agy-workspace-ergo-css';
  const PIN_BTN_ID = 'agy-overview-pin-btn';
  const STOP_BTN_SEL = 'button[aria-label*="Stop" i], button[aria-label*="Cancel" i], [data-testid="stop-button"], [data-testid="cancel-button"]';

  const BUBBLE_PRESETS = {
    accent: null,
    slate: '#475569',
    ocean: '#2563EB',
    sage: '#15803D',
    sand: '#B45309',
    plum: '#7E22CE'
  };

  const CSS = [
    /* Compact Chat Layout (0 :has, 0 content-visibility:auto, preserves sticky headers) */
    'html[data-agy-compact="1"] [data-testid="agent-response"],html[data-agy-compact="1"] [data-testid="agent-response"] [data-markdown-root],html[data-agy-compact="1"] [data-testid="user-input-step"]{line-height:1.4 !important;}',
    'html[data-agy-compact="1"] [data-testid="agent-response"] [data-markdown-root] p,html[data-agy-compact="1"] [data-testid="agent-response"] [data-markdown-root] ul,html[data-agy-compact="1"] [data-testid="agent-response"] [data-markdown-root] ol{margin-block:4px !important;}',
    'html[data-agy-compact="1"] [data-testid="agent-response"] [data-markdown-root] li{margin-block:1.5px !important;}',
    'html[data-agy-compact="1"] [data-testid="worked-for-collapsible"],html[data-agy-compact="1"] [data-testid="tool-group-collapsible"]{min-height:24px !important;padding-block:2px !important;}',
    /* User Bubble Tinting */
    'html[data-agy-user-bubble="1"] [data-testid="user-message-bubble"]{background:color-mix(in srgb,var(--agy-bubble-tint,#2F75C3) var(--agy-bubble-bg,20%),var(--card,rgba(20,22,28,0.85))) !important;border:1px solid color-mix(in srgb,var(--agy-bubble-tint,#2F75C3) var(--agy-bubble-border,42%),transparent) !important;}',
    /* Persistent Native Turn Outline */
    'html[data-agy-keep-outline="1"] [data-testid="conversation-navigator"].invisible{visibility:visible !important;opacity:0.88 !important;}',
    /* Narrow-Window Overview Pin */
    '@media (max-width:1180px){html[data-agy-pin-overview="1"] [data-testid="overview-panel-host"]{display:flex !important;visibility:visible !important;--overview-panel-reserve:clamp(220px,28vw,310px) !important;}html[data-agy-pin-overview="1"] [data-testid="overview-panel-host-sibling"]{width:clamp(220px,28vw,310px) !important;max-width:clamp(220px,28vw,310px) !important;}}',
    '.agy-ov-pin-btn{appearance:none;border:0;background:transparent;color:inherit;opacity:0.65;width:22px;height:22px;border-radius:6px;display:inline-flex;align-items:center;justify-content:center;cursor:pointer;font-size:12px;transition:opacity 140ms ease,background-color 140ms ease;}',
    '.agy-ov-pin-btn:hover,.agy-ov-pin-btn[aria-pressed="true"]{opacity:1;background:rgba(255,255,255,0.12);}',
    /* Sidebar project conversation limit */
    '.agy-sb-clamped-item{display:none !important;}'
  ].join('');

  function createWorkspaceErgoController() {
    let disposed = false;
    let cfg = {
      compactChat: false,
      userBubbleTint: false,
      userBubblePreset: 'accent',
      userBubbleColor: '#2F75C3',
      userBubbleStrength: 20,
      taskbarBadge: true,
      keepTurnOutline: true,
      pinOverview: false,
      sidebarProjectLimit: 0,
      strictInputFocus: false,
      themePrimary: '#e08e55'
    };
    const COMPOSER_INPUT_SEL = '[data-testid="agent-input-box"] [contenteditable="true"], .surface-composer-card [contenteditable="true"], [data-testid="composer-editor"] [contenteditable="true"]';
    const COMPOSER_BOX_SEL = '[data-testid="agent-input-box"], .surface-composer-card, [data-testid="composer-editor"], .agy-composer';
    let userFocusIntentUntil = 0;
    let unreadCount = 0;
    let badgeApplied = false;
    let wasRunning = false;
    let titleSyncing = false;
    let pollTimer = 0;
    let titleObserver = null;
    let hasClampedItems = false;
    let mountedPinBtn = null;
    const expandedShowMore = new WeakSet();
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

    function stripBadge(title) {
      return String(title || '').replace(/^\(\d+\)\s+/, '');
    }

    function syncTitleBadge() {
      if (disposed || typeof document.title !== 'string' || !document.title) return;
      const shouldShow = Boolean(cfg.taskbarBadge && unreadCount > 0);
      if (!shouldShow && !badgeApplied) return;
      const clean = stripBadge(document.title);
      const next = shouldShow ? `(${unreadCount}) ${clean}` : clean;
      badgeApplied = shouldShow;
      if (document.title !== next) {
        titleSyncing = true;
        try { document.title = next; } finally { titleSyncing = false; }
      }
    }

    function checkRunningCompletion() {
      if (disposed || !cfg.taskbarBadge) return;
      const running = Boolean(document.querySelector(STOP_BTN_SEL));
      const focused = !document.hidden && document.hasFocus();
      if (focused && unreadCount > 0) {
        unreadCount = 0;
        syncTitleBadge();
      }
      if (wasRunning && !running && !focused) {
        unreadCount += 1;
        syncTitleBadge();
      }
      wasRunning = running;
    }

    function applyHtmlFlags() {
      const rootEl = document.documentElement;
      if (cfg.compactChat) rootEl.setAttribute('data-agy-compact', '1');
      else rootEl.removeAttribute('data-agy-compact');

      if (cfg.keepTurnOutline) rootEl.setAttribute('data-agy-keep-outline', '1');
      else rootEl.removeAttribute('data-agy-keep-outline');

      if (cfg.pinOverview) rootEl.setAttribute('data-agy-pin-overview', '1');
      else rootEl.removeAttribute('data-agy-pin-overview');

      if (cfg.userBubbleTint) {
        const preset = cfg.userBubblePreset || 'accent';
        const tint = preset === 'custom'
          ? (cfg.userBubbleColor || '#2F75C3')
          : (BUBBLE_PRESETS[preset] || cfg.themePrimary || '#2F75C3');
        const strength = Math.max(10, Math.min(100, Number(cfg.userBubbleStrength) || 20));
        const borderStrength = Math.min(100, Math.round(strength * 1.65));
        rootEl.setAttribute('data-agy-user-bubble', '1');
        rootEl.style.setProperty('--agy-bubble-tint', tint);
        rootEl.style.setProperty('--agy-bubble-bg', `${strength}%`);
        rootEl.style.setProperty('--agy-bubble-border', `${borderStrength}%`);
      } else {
        rootEl.removeAttribute('data-agy-user-bubble');
        rootEl.style.removeProperty('--agy-bubble-tint');
        rootEl.style.removeProperty('--agy-bubble-bg');
        rootEl.style.removeProperty('--agy-bubble-border');
      }

      const pinBtn = document.getElementById(PIN_BTN_ID);
      if (pinBtn) {
        const isVi = (cfg.language || root.__AGY_LANG__) === 'vi';
        pinBtn.setAttribute('aria-pressed', cfg.pinOverview ? 'true' : 'false');
        pinBtn.title = cfg.pinOverview
          ? (isVi ? 'Bỏ ghim bảng Overview' : 'Unpin Overview panel')
          : (isVi ? 'Ghim Overview khi cửa sổ hẹp' : 'Pin Overview in narrow windows');
      }
    }

    function mountOverviewPinButton() {
      if (disposed) return;
      if (mountedPinBtn && mountedPinBtn.isConnected) return;
      const host = document.querySelector('[data-testid="overview-panel-host"]');
      if (!host) return;
      const header = host.querySelector('header, [role="toolbar"], .flex.items-center.justify-between');
      if (!header || header.querySelector(`#${PIN_BTN_ID}`)) return;
      const btn = document.createElement('button');
      btn.id = PIN_BTN_ID;
      btn.type = 'button';
      btn.className = 'agy-ov-pin-btn';
      btn.setAttribute('data-agy-owned', '1');
      const isVi = (cfg.language || root.__AGY_LANG__) === 'vi';
      btn.setAttribute('aria-pressed', cfg.pinOverview ? 'true' : 'false');
      btn.title = cfg.pinOverview
        ? (isVi ? 'Bỏ ghim bảng Overview' : 'Unpin Overview panel')
        : (isVi ? 'Ghim Overview khi cửa sổ hẹp' : 'Pin Overview in narrow windows');
      btn.textContent = '📌';
      btn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        const nextVal = !cfg.pinOverview;
        cfg.pinOverview = nextVal;
        applyHtmlFlags();
        try {
          root.__ANTIGRAVITY_APPLY_CUSTOM_THEME__?.({ pinOverview: nextVal });
        } catch (e) {}
      });
      header.appendChild(btn);
      mountedPinBtn = btn;
    }

    function applySidebarProjectLimit() {
      if (disposed) return;
      const limit = Number(cfg.sidebarProjectLimit) || 0;
      if (limit <= 0) {
        if (hasClampedItems) {
          document.querySelectorAll('.agy-sb-clamped-item').forEach((el) => el.classList.remove('agy-sb-clamped-item'));
          hasClampedItems = false;
        }
        if (limit === -1) {
          const headers = document.querySelectorAll('[data-testid="project-header-container"], [data-testid="project-header"]');
          headers.forEach((hdr) => {
            const group = hdr.parentElement;
            if (!group) return;
            group.querySelectorAll('button').forEach((btn) => {
              if (expandedShowMore.has(btn) || btn.hasAttribute('data-agy-owned')) return;
              const txt = (btn.textContent || '').trim();
              if (/^(?:show\s+more|see\s+all|view\s+all|\+\s*\d+\s*more)/i.test(txt)) {
                expandedShowMore.add(btn);
                try { btn.click(); } catch (e) {}
              }
            });
          });
        }
        return;
      }
      const headers = document.querySelectorAll('[data-testid="project-header-container"], [data-testid="project-header"]');
      const keepClamped = new Set();
      headers.forEach((hdr) => {
        const group = hdr.parentElement;
        if (!group) return;
        const items = Array.from(group.querySelectorAll('a[href*="/conversation/"], a[href*="/c/"], [role="treeitem"]'));
        items.forEach((item, idx) => {
          const shouldClamp = idx >= limit;
          if (shouldClamp) keepClamped.add(item);
          item.classList.toggle('agy-sb-clamped-item', shouldClamp);
        });
      });
      document.querySelectorAll('.agy-sb-clamped-item').forEach((el) => {
        if (!keepClamped.has(el)) el.classList.remove('agy-sb-clamped-item');
      });
      hasClampedItems = keepClamped.size > 0;
    }

    function tick() {
      if (disposed) return;
      checkRunningCompletion();
      if (!document.hidden) {
        mountOverviewPinButton();
        applySidebarProjectLimit();
      }
    }

    function applyConfig(next) {
      if (disposed || !next) return;
      Object.assign(cfg, next);
      const anyActive = Boolean(
        cfg.taskbarBadge
        || cfg.keepTurnOutline
        || cfg.compactChat
        || cfg.userBubbleTint
        || cfg.pinOverview
        || cfg.strictInputFocus
        || (Number(cfg.sidebarProjectLimit) || 0) !== 0
      );
      if (!anyActive) {
        if (root.__AGY_CHANNELS__?.teardown) root.__AGY_CHANNELS__.teardown('workspaceErgo');
        else dispose();
        return;
      }
      applyHtmlFlags();
      syncTitleBadge();
      applySidebarProjectLimit();
    }

    function dispose() {
      if (disposed) return;
      disposed = true;
      ac.abort();
      clearInterval(pollTimer);
      if (titleObserver) {
        try { titleObserver.disconnect(); } catch (e) {}
        titleObserver = null;
      }
      unreadCount = 0;
      if (badgeApplied) {
        badgeApplied = false;
        const clean = stripBadge(document.title);
        if (document.title && document.title !== clean) {
          try { document.title = clean; } catch (e) {}
        }
      }
      const rootEl = document.documentElement;
      rootEl.removeAttribute('data-agy-compact');
      rootEl.removeAttribute('data-agy-keep-outline');
      rootEl.removeAttribute('data-agy-pin-overview');
      rootEl.removeAttribute('data-agy-user-bubble');
      rootEl.style.removeProperty('--agy-bubble-tint');
      rootEl.style.removeProperty('--agy-bubble-bg');
      rootEl.style.removeProperty('--agy-bubble-border');
      document.querySelectorAll('.agy-sb-clamped-item').forEach((el) => el.classList.remove('agy-sb-clamped-item'));
      const pinBtn = document.getElementById(PIN_BTN_ID);
      if (pinBtn) pinBtn.remove();
      const st = document.getElementById(STYLE_ID);
      if (st) st.remove();
    }

    ensureStyle();
    const titleEl = document.querySelector('title');
    if (titleEl && typeof MutationObserver === 'function') {
      titleObserver = new MutationObserver(() => {
        if (!titleSyncing) syncTitleBadge();
      });
      titleObserver.observe(titleEl, { childList: true, characterData: true, subtree: true });
    }
    window.addEventListener('focus', () => {
      if (unreadCount > 0) {
        unreadCount = 0;
        syncTitleBadge();
      }
    }, { signal: ac.signal });
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden && document.hasFocus() && unreadCount > 0) {
        unreadCount = 0;
        syncTitleBadge();
      }
    }, { signal: ac.signal });

    // Strict Input Focus Guard: block programmatic .focus() theft back into chat composer
    const markUserFocusIntent = (ev) => {
      if (!cfg.strictInputFocus) return;
      const t = ev.target && ev.target.nodeType === 1 ? ev.target : null;
      if (t?.closest?.(COMPOSER_BOX_SEL)) userFocusIntentUntil = Date.now() + 500;
    };
    document.addEventListener('pointerdown', markUserFocusIntent, { capture: true, passive: true, signal: ac.signal });
    document.addEventListener('touchstart', markUserFocusIntent, { capture: true, passive: true, signal: ac.signal });
    document.addEventListener('keydown', (ev) => {
      if (!cfg.strictInputFocus) return;
      if (ev.ctrlKey || ev.metaKey || ev.altKey) userFocusIntentUntil = Date.now() + 450;
    }, { capture: true, signal: ac.signal });
    document.addEventListener('focusin', (ev) => {
      if (disposed || !cfg.strictInputFocus) return;
      const t = ev.target && ev.target.nodeType === 1 ? ev.target : null;
      if (!t || !t.matches?.(COMPOSER_INPUT_SEL)) return;
      if (Date.now() <= userFocusIntentUntil) return;
      try { t.blur(); } catch (e) {}
    }, { capture: true, signal: ac.signal });

    applyHtmlFlags();
    pollTimer = setInterval(tick, 1000);
    tick();

    return { applyConfig, dispose };
  }

  if (root.__AGY_CHANNELS__?.register) {
    root.__AGY_CHANNELS__.register('workspaceErgo', createWorkspaceErgoController);
  } else {
    createWorkspaceErgoController();
  }
})(typeof window !== 'undefined' ? window : globalThis);
