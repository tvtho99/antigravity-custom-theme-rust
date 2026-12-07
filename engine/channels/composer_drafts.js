/* Antigravity Pure-Rust Theme Engine — Composer Draft Persistence (Ch25, Clean-Room MIT) */
(function (root) {
  'use strict';
  if (!root || typeof document === 'undefined') return;

  const EDITOR_SEL = '[data-testid="agent-input-box"] [contenteditable="true"], .surface-composer-card [contenteditable="true"], [data-testid="composer-editor"] [contenteditable="true"]';
  const SEND_SEL = '[data-testid="input-send-button"], [data-testid="send-button"], [data-testid="agent-input-box"] button[type="submit"]';
  const GUID_RE = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;
  const DEBOUNCE_MS = 450;

  function resolveScopeKey(editorEl) {
    const cidHost = editorEl?.closest?.('[data-cascade-id]');
    const cidAttr = cidHost?.getAttribute?.('data-cascade-id') || '';
    if (GUID_RE.test(cidAttr)) return cidAttr.match(GUID_RE)[0].toLowerCase();
    const href = typeof location !== 'undefined' ? String(location.href || '') : '';
    const m = href.match(GUID_RE);
    return m ? m[0].toLowerCase() : 'global';
  }

  function readEditorText(el) {
    if (!el) return '';
    return String(el.tagName === 'TEXTAREA' ? el.value : (el.innerText ?? el.textContent ?? '')).replace(/\u200B/g, '');
  }

  function createComposerDraftsController() {
    let disposed = false;
    let enabled = false;
    let currentScope = '';
    let saveTimer = 0;
    let lastSavedText = '';
    let userDeleteIntentUntil = 0;
    let restoring = false;
    let unsubBus = null;
    let fallbackMo = null;
    let scanTimer = 0;

    const ac = new AbortController();
    const restoredScopes = new Set();

    function callDraftsRpc(payload) {
      const rpc = root.__AGY_RPC_CALL__;
      if (typeof rpc !== 'function') return Promise.resolve(null);
      return rpc('agyDraftsCall', payload, 3000).catch(() => null);
    }

    async function persistDraft(scope, text) {
      if (disposed || !enabled || !scope) return;
      const trimmed = text.trim();
      if (!trimmed) {
        // Only delete saved draft when user explicitly deleted/sent (prevents chat-switch wipe race)
        if (Date.now() <= userDeleteIntentUntil) {
          lastSavedText = '';
          await callDraftsRpc({ action: 'delete', scope });
        }
        return;
      }
      if (text === lastSavedText) return;
      lastSavedText = text;
      await callDraftsRpc({ action: 'set', scope, text });
    }

    async function tryRestoreForEditor(editorEl) {
      if (disposed || !enabled || !editorEl || restoring) return;
      const scope = resolveScopeKey(editorEl);
      if (!scope) return;
      if (scope !== currentScope) {
        currentScope = scope;
        lastSavedText = '';
      }
      if (restoredScopes.has(scope)) return;
      if (readEditorText(editorEl).trim().length > 0) {
        restoredScopes.add(scope);
        return;
      }
      restoring = true;
      try {
        const res = await callDraftsRpc({ action: 'get', scope });
        if (disposed || !enabled || !editorEl.isConnected) return;
        if (resolveScopeKey(editorEl) !== scope) return;
        restoredScopes.add(scope);
        const text = typeof res?.text === 'string' ? res.text : '';
        if (!text.trim() || readEditorText(editorEl).trim().length > 0) return;
        lastSavedText = text;
        if (editorEl.tagName === 'TEXTAREA') {
          editorEl.value = text;
          editorEl.dispatchEvent(new Event('input', { bubbles: true }));
        } else {
          editorEl.focus();
          if (!document.execCommand?.('insertText', false, text)) {
            editorEl.textContent = text;
            editorEl.dispatchEvent(new Event('input', { bubbles: true }));
          }
        }
      } finally {
        restoring = false;
      }
    }

    document.addEventListener('keydown', (ev) => {
      if (disposed || !enabled) return;
      const target = ev.target && ev.target.nodeType === 1 ? ev.target : null;
      const editor = target?.closest?.(EDITOR_SEL);
      if (!editor) return;
      if (ev.key === 'Backspace' || ev.key === 'Delete' || ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 'x')) {
        userDeleteIntentUntil = Date.now() + 900;
      } else if (ev.key === 'Enter' && !ev.shiftKey && !ev.isComposing) {
        const scope = resolveScopeKey(editor);
        userDeleteIntentUntil = Date.now() + 1200;
        if (saveTimer) { clearTimeout(saveTimer); saveTimer = 0; }
        lastSavedText = '';
        callDraftsRpc({ action: 'delete', scope });
      }
    }, { capture: true, signal: ac.signal });

    document.addEventListener('click', (ev) => {
      if (disposed || !enabled) return;
      const t = ev.target && ev.target.nodeType === 1 ? ev.target : null;
      if (!t?.closest?.(SEND_SEL)) return;
      const editor = document.querySelector(EDITOR_SEL);
      const scope = resolveScopeKey(editor);
      userDeleteIntentUntil = Date.now() + 1200;
      if (saveTimer) { clearTimeout(saveTimer); saveTimer = 0; }
      lastSavedText = '';
      callDraftsRpc({ action: 'delete', scope });
    }, { capture: true, signal: ac.signal });

    document.addEventListener('input', (ev) => {
      if (disposed || !enabled || restoring) return;
      const target = ev.target && ev.target.nodeType === 1 ? ev.target : null;
      const editor = target?.closest?.(EDITOR_SEL);
      if (!editor) return;
      const scope = resolveScopeKey(editor);
      currentScope = scope;
      restoredScopes.add(scope);
      const text = readEditorText(editor);
      if (saveTimer) clearTimeout(saveTimer);
      saveTimer = setTimeout(() => {
        saveTimer = 0;
        persistDraft(scope, text);
      }, DEBOUNCE_MS);
    }, { capture: true, signal: ac.signal });

    function scanEditor() {
      if (disposed || !enabled) return;
      const editor = document.querySelector(EDITOR_SEL);
      if (editor) tryRestoreForEditor(editor);
    }

    function scheduleScan() {
      if (disposed || scanTimer || !enabled) return;
      scanTimer = setTimeout(() => {
        scanTimer = 0;
        scanEditor();
      }, 180);
    }

    function applyConfig(next) {
      if (disposed || !next || typeof next !== 'object') return;
      if (next.composerDrafts === false) {
        if (root.__AGY_CHANNELS__?.teardown) root.__AGY_CHANNELS__.teardown('composerDrafts');
        else dispose();
        return;
      }
      if (typeof next.composerDrafts === 'boolean') enabled = next.composerDrafts;
      if (enabled) scheduleScan();
    }

    function dispose() {
      if (disposed) return;
      disposed = true;
      ac.abort();
      if (saveTimer) { clearTimeout(saveTimer); saveTimer = 0; }
      if (scanTimer) { clearTimeout(scanTimer); scanTimer = 0; }
      if (unsubBus) { try { unsubBus(); } catch (e) {} unsubBus = null; }
      if (fallbackMo) { fallbackMo.disconnect(); fallbackMo = null; }
    }

    const bus = root.__AGY_DOM_BUS__;
    if (bus && typeof bus.subscribe === 'function') {
      unsubBus = bus.subscribe('composerDrafts', scheduleScan, { priority: 'low', throttleMs: 200, ignoreEditor: true, ignoreSidePanel: true });
    } else if (typeof MutationObserver !== 'undefined' && document.body) {
      fallbackMo = new MutationObserver(scheduleScan);
      fallbackMo.observe(document.body, { childList: true, subtree: true });
    }

    const initCfg = root.__AGY_CHANNELS__?.getContext?.() || (typeof agyChannelConfig === 'object' ? agyChannelConfig : {});
    applyConfig(initCfg);

    return { applyConfig, dispose, _scan: scanEditor };
  }

  if (root.__AGY_CHANNELS__?.register) {
    root.__AGY_CHANNELS__.register('composerDrafts', createComposerDraftsController);
  } else {
    createComposerDraftsController();
  }
})(typeof window !== 'undefined' ? window : globalThis);
