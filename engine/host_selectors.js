/* Antigravity Pure-Rust Theme Engine — Centralized Host Selector Contracts (2.35–2.38+, Clean-Room MIT) */
(function (root, factory) {
  'use strict';
  const api = factory();
  if (root) root.__AGY_HOST_SELECTORS__ = api;
  if (typeof window !== 'undefined' && window && window !== root) window.__AGY_HOST_SELECTORS__ = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : this, function () {
  'use strict';

  const mk = (id, tier, scope, primary, fallback, structural) =>
    Object.freeze({ id, tier, scope, primary, fallback, structural });

  const CONTRACTS = Object.freeze([
    mk(
      'sidebarSplit', 'critical', 'shell',
      '[data-testid="sidebar-split"]',
      '[data-testid="conversation-list-sidebar"], .agy-shell [data-testid="sidebar-sash"]',
      '.agy-shell aside, .agy-shell nav'
    ),
    mk(
      'modelSelectorTrigger', 'critical', 'conversation',
      '[data-testid="model-selector-trigger"]',
      'button[aria-haspopup="listbox"][aria-label*="model" i], button[aria-label^="Select model"], .agy-model-trigger',
      '.agy-composer-footer button[aria-expanded], [data-testid="composer-footer"] button[aria-expanded]'
    ),
    mk(
      'modelSelectorPanel', 'optional', 'overlay',
      '[data-testid="model-selector-panel"]',
      '[role="listbox"][aria-label*="model" i], .agy-fastpick',
      '[data-base-ui-portal] [role="menu"], [data-radix-popper-content-wrapper] [role="menu"]'
    ),
    mk(
      'modelSelectorEffortGroup', 'optional', 'overlay',
      '[data-testid="model-selector-effort-group"], [data-testid="model-selector-effort-group-row"]',
      '[data-testid="model-selector-effort-header"], [data-testid="model-selector-effort-option"]',
      '[data-testid="model-selector-panel"] [role="menuitem"][aria-haspopup="menu"]'
    ),
    mk(
      'composerFooter', 'major', 'conversation',
      '.agy-composer-footer, [data-testid="composer-footer"], [data-testid="agent-input-footer"]',
      '[data-testid="input-box-bottom-toolbar"], [data-testid="agent-input-box"] footer',
      '[data-testid="agent-input-box"] > div:last-child, .surface-composer-card > div:last-child'
    ),
    mk(
      'composerEditor', 'critical', 'conversation',
      '[data-testid="agent-input-box"], [data-testid="composer-editor"]',
      '.agy-composer [contenteditable="true"], .ProseMirror[contenteditable="true"], .surface-composer-card [contenteditable="true"]',
      'div[role="textbox"][contenteditable="true"]'
    ),
    mk(
      'conversationView', 'critical', 'conversation',
      '[data-testid="conversation-view"], [data-cascade-id]',
      '.agy-conversation, [data-testid="chat-panel"]',
      'main [data-testid*="conversation"]'
    ),
    mk(
      'autoscrollViewport', 'major', 'conversation',
      '[data-testid="autoscroll-viewport"], [data-ag-autoscroll="true"]',
      '.agy-scroll-viewport, [data-testid="conversation-view"] [data-radix-scroll-area-viewport]',
      '[data-testid="conversation-view"] .overflow-y-auto'
    ),
    mk(
      'overviewPanelHost', 'major', 'shell',
      '[data-testid="overview-panel-host"], [data-testid="overview-panel"]',
      '[data-testid="aux-pane-split"], [data-testid="overview-panel-host-sibling"]',
      '.agy-shell aside:last-of-type'
    ),
    mk(
      'chatBackdropChain', 'critical', 'shell',
      '.agy-shell, [data-testid="chat-backdrop-root"]',
      'body.theme-standalone, body.monaco-workbench',
      '.agy-layout-vars'
    ),
    mk(
      'stopButton', 'optional', 'conversation',
      '[data-testid="input-cancel-button"], [data-testid="stop-button"], [data-testid="cancel-button"]',
      '[data-testid="stop-generation-button"], button[aria-label*="Stop" i], button[aria-label*="Cancel" i]',
      '[data-testid="status-task-running"], [data-testid="status-loading-spinner"]'
    ),
    mk(
      'mainContentBody', 'critical', 'shell',
      '[data-testid="main-content-body"], [data-testid="pane-titlebar-toolbar"]',
      '.agy-shell main, .agy-home, .agy-shell .surface-glass',
      '.agy-shell > div'
    ),
    mk(
      'holidaySnowOverlay', 'optional', 'overlay',
      '[data-testid="holiday-snow-overlay"], [data-testid="holiday-frost-overlay"]',
      '[data-testid="holiday-snow-ridge-hit"]',
      'canvas[data-testid*="snow"]'
    ),
  ]);

  const BY_ID = Object.freeze(Object.fromEntries(CONTRACTS.map((c) => [c.id, c])));

  const INTERACTION = Object.freeze({
    composerContainer: '[data-testid="agent-input-box"], [data-testid="composer-editor"], [data-testid="subagent-tab-composer"], .surface-composer-card, .agy-composer, .surface-composer',
    composerInputTargets: '[data-testid="composer-editor"] [contenteditable="true"], [data-testid="agent-input-box"] [contenteditable="true"], .surface-composer-card [contenteditable="true"], .surface-composer [contenteditable="true"], .ProseMirror[contenteditable="true"]',
    composerSendButtons: '[data-testid="input-send-button"], [data-testid="send-button"], [data-testid="agent-input-box"] button[type="submit"], .surface-composer-card button[type="submit"]',
    modelSelectorOrchestrator: '[data-testid="model-selector-orchestrator"], [data-testid="orchestrator-option"]',
    modelSelectorItem: '[data-testid="model-selector-item"]',
    modelSelectorViewUsage: '[data-testid="model-selector-view-usage"]',
    orchestratorPickerRow: '[data-testid="orchestrator-picker-row"]',
    orchestratorPickerEffort: '[data-testid="orchestrator-picker-effort"]',
    submenuPopup: '[data-testid="context-menu-submenu-popup"]',
    subagentConversation: '[data-testid="subagent-tab-conversation"]',
    tilingPane: '[data-tiling-pane]',
    takeoverSurface: '[data-testid="interaction-takeover-card"], .agy-takeover-frame, [data-testid="side-question-panel"]',
    sidePanelBody: '[data-side-panel-body="true"]',
    runningIndicators: '[data-testid="status-task-running"], [data-testid="status-loading-spinner"], [data-testid="input-cancel-button"], [data-testid="stop-button"], [data-testid="cancel-button"]',
  });

  function safeQsa(rootEl, sel) {
    if (!rootEl || typeof rootEl.querySelectorAll !== 'function' || !sel) return [];
    try {
      return Array.from(rootEl.querySelectorAll(sel));
    } catch (e) {
      return [];
    }
  }

  function queryAll(contractId, rootEl) {
    const c = BY_ID[contractId];
    const scope = rootEl || (typeof document !== 'undefined' ? document : null);
    if (!c || !scope) return [];
    const p = safeQsa(scope, c.primary);
    if (p.length) return p;
    const f = safeQsa(scope, c.fallback);
    if (f.length) return f;
    return safeQsa(scope, c.structural);
  }

  function query(contractId, rootEl) {
    return queryAll(contractId, rootEl)[0] || null;
  }

  function evaluateAll(doc) {
    const d = doc || (typeof document !== 'undefined' ? document : null);
    let primary = 0, fallback = 0, structural = 0, missing = 0, brokenCritical = 0;
    const results = CONTRACTS.map((c) => {
      const p = safeQsa(d, c.primary);
      const f = p.length ? [] : safeQsa(d, c.fallback);
      const s = p.length || f.length ? [] : safeQsa(d, c.structural);
      let layer = 'none', status = 'MISSING', count = 0;
      if (p.length) { layer = 'primary'; status = 'OK'; count = p.length; primary += 1; }
      else if (f.length) { layer = 'fallback'; status = 'FALLBACK_ONLY'; count = f.length; fallback += 1; }
      else if (s.length) { layer = 'structural'; status = 'FALLBACK_ONLY'; count = s.length; structural += 1; }
      else {
        missing += 1;
        if (c.tier === 'critical') { status = 'BROKEN_CRITICAL'; brokenCritical += 1; }
      }
      return { id: c.id, tier: c.tier, scope: c.scope, status, layer, count };
    });
    const overallStatus = brokenCritical > 0 ? 'BROKEN_CRITICAL' : (fallback + structural > 0 ? 'FALLBACK_ONLY' : 'OK');
    return { overallStatus, total: CONTRACTS.length, counts: { primary, fallback, structural, missing, brokenCritical }, results };
  }

  return Object.freeze({
    CONTRACTS,
    BY_ID,
    INTERACTION,
    query,
    queryAll,
    evaluateAll,
  });
});
