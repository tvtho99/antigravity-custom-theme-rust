/* Antigravity Pure-Rust Theme Engine — Context Guard & Safe Auto-Compact Shield (Ch24, Clean-Room MIT) */
(function (root) {
  'use strict';
  if (!root || typeof document === 'undefined') return;

  const STYLE_ID = 'agy-context-guard-css';
  const BANNER_ID = 'agy-context-guard-banner';
  const COUNTDOWN_SEC = 8;
  const SNOOZE_MS = 120000;
  const COOLDOWN_MS = 120000;
  const TAKEOVER_SEL = '[data-testid="interaction-takeover-card"], .agy-takeover-frame, [data-testid="side-question-panel"]';
  const EDITOR_SEL = '[data-testid="agent-input-box"] [contenteditable="true"], .surface-composer-card [contenteditable="true"], [data-testid="composer-editor"] [contenteditable="true"]';
  const SEND_SEL = '[data-testid="input-send-button"], [data-testid="send-button"], [data-testid="agent-input-box"] button[type="submit"]';

  const CSS = [
    '#agy-context-guard-banner{position:fixed;right:20px;bottom:84px;z-index:9996;display:flex;align-items:center;gap:10px;padding:9px 12px;border-radius:11px;background:rgba(15,17,24,0.96);border:1px solid rgba(245,158,11,0.48);box-shadow:0 16px 40px rgba(0,0,0,0.68);font-family:system-ui,-apple-system,sans-serif;font-size:12px;color:#f4f4f5;max-width:min(380px,calc(100vw - 32px));}',
    '.agy-cg-txt{flex:1;min-width:0;line-height:1.35;}',
    '.agy-cg-pct{color:#fbbf24;font-weight:700;}',
    '.agy-cg-actions{display:inline-flex;align-items:center;gap:5px;flex-shrink:0;}',
    '.agy-cg-btn{appearance:none;border:1px solid rgba(255,255,255,0.16);background:rgba(255,255,255,0.07);color:#f4f4f5;border-radius:7px;padding:4px 8px;font-size:11px;font-weight:600;cursor:pointer;}',
    '.agy-cg-btn:hover{background:rgba(255,255,255,0.16);}',
    '.agy-cg-btn-primary{background:rgba(245,158,11,0.22);border-color:rgba(245,158,11,0.55);color:#fde68a;}'
  ].join('');

  function createContextGuardController() {
    let disposed = false;
    let enabled = false;
    let threshold = 85;
    let bannerEl = null;
    let cdTimer = 0;
    let cdRemaining = 0;
    let cdCid = '';
    let cdPct = 0;

    const ac = new AbortController();
    const tr = (en, vi) => (typeof root.__AGY_TR__ === 'function' ? root.__AGY_TR__(en, vi) : (root.__AGY_LANG__ === 'vi' ? vi : en));
    const snoozeUntilByCid = new Map();
    const lastSentByCid = new Map();

    function ensureStyle() {
      if (!document.getElementById(STYLE_ID)) {
        const s = document.createElement('style');
        s.id = STYLE_ID;
        s.setAttribute('data-agy-owned', '1');
        s.textContent = CSS;
        (document.head || document.documentElement).appendChild(s);
      }
    }

    function hasUnsentDraft() {
      const ed = document.querySelector(EDITOR_SEL);
      return Boolean(ed && String(ed.textContent || '').trim().length > 0);
    }

    function hasPendingApproval() {
      return Boolean(document.querySelector(TAKEOVER_SEL));
    }

    function clearCountdown() {
      if (cdTimer) { clearInterval(cdTimer); cdTimer = 0; }
      cdRemaining = 0;
      cdCid = '';
      if (bannerEl) {
        bannerEl.remove();
        bannerEl = null;
      }
    }

    function executeCompact(cid) {
      if (disposed || hasUnsentDraft() || hasPendingApproval()) {
        clearCountdown();
        return false;
      }
      const ed = document.querySelector(EDITOR_SEL);
      if (!ed) {
        clearCountdown();
        return false;
      }
      try {
        ed.focus();
        document.execCommand?.('selectAll', false);
        document.execCommand?.('insertText', false, '/compact');
        lastSentByCid.set(cid || '_default', Date.now());
        setTimeout(() => {
          if (disposed) return;
          const sendBtn = document.querySelector(SEND_SEL);
          if (sendBtn && !sendBtn.disabled && typeof sendBtn.click === 'function') {
            sendBtn.click();
          }
        }, 120);
        clearCountdown();
        return true;
      } catch (e) {
        clearCountdown();
        return false;
      }
    }

    let snoozeBtnEl = null;
    let cancelBtnEl = null;

    function renderBanner() {
      ensureStyle();
      if (!bannerEl || !bannerEl.isConnected) {
        bannerEl = document.createElement('div');
        bannerEl.id = BANNER_ID;
        bannerEl.setAttribute('data-agy-owned', '1');
        bannerEl.setAttribute('role', 'status');

        const txt = document.createElement('div');
        txt.className = 'agy-cg-txt';
        const actions = document.createElement('div');
        actions.className = 'agy-cg-actions';

        const nowBtn = document.createElement('button');
        nowBtn.type = 'button';
        nowBtn.className = 'agy-cg-btn agy-cg-btn-primary';
        nowBtn.textContent = 'Compact';
        nowBtn.addEventListener('click', (ev) => {
          ev.stopPropagation();
          executeCompact(cdCid);
        });

        const snoozeBtn = document.createElement('button');
        snoozeBtn.type = 'button';
        snoozeBtn.className = 'agy-cg-btn';
        snoozeBtn.textContent = tr('Snooze', 'Tạm hoãn');
        snoozeBtn.addEventListener('click', (ev) => {
          ev.stopPropagation();
          snoozeUntilByCid.set(cdCid || '_default', Date.now() + SNOOZE_MS);
          clearCountdown();
        });

        const cancelBtn = document.createElement('button');
        cancelBtn.type = 'button';
        cancelBtn.className = 'agy-cg-btn';
        cancelBtn.textContent = '×';
        cancelBtn.title = tr('Cancel auto-compact', 'Huỷ auto-compact');
        cancelBtn.addEventListener('click', (ev) => {
          ev.stopPropagation();
          snoozeUntilByCid.set(cdCid || '_default', Date.now() + SNOOZE_MS * 3);
          clearCountdown();
        });

        snoozeBtnEl = snoozeBtn;
        cancelBtnEl = cancelBtn;
        actions.append(nowBtn, snoozeBtn, cancelBtn);
        bannerEl.append(txt, actions);
        document.body.appendChild(bannerEl);
      }

      if (snoozeBtnEl) snoozeBtnEl.textContent = tr('Snooze', 'Tạm hoãn');
      if (cancelBtnEl) cancelBtnEl.title = tr('Cancel auto-compact', 'Huỷ auto-compact');
      const txt = bannerEl.querySelector('.agy-cg-txt');
      if (txt) {
        txt.textContent = '';
        const pre = document.createTextNode(tr('Context at ', 'Context đạt '));
        const pct = document.createElement('span');
        pct.className = 'agy-cg-pct';
        pct.textContent = `${cdPct}%`;
        const post = document.createTextNode(tr(` — auto /compact in ${cdRemaining}s`, ` — tự /compact sau ${cdRemaining}s`));
        txt.append(pre, pct, post);
      }
    }

    function onTelemetryUpdate(ev) {
      if (disposed || !enabled) return;
      const d = ev?.detail;
      if (!d || !d.context || typeof d.context.usedPct !== 'number') return;
      const cid = d.cascadeId || '_default';
      const pct = Math.round(d.context.usedPct);
      const now = Date.now();

      if (pct < threshold - 5) {
        if (cdTimer && cdCid === cid) clearCountdown();
        return;
      }
      if (pct < threshold) return;

      // Safety gates: never interrupt streaming, unsent user draft, or pending tool approval
      if (d.streaming || hasUnsentDraft() || hasPendingApproval()) {
        if (cdTimer && cdCid === cid) clearCountdown();
        return;
      }
      if ((snoozeUntilByCid.get(cid) || 0) > now) return;
      if (now - (lastSentByCid.get(cid) || 0) < COOLDOWN_MS) return;

      if (cdTimer && cdCid === cid) {
        cdPct = pct;
        renderBanner();
        return;
      }

      clearCountdown();
      cdCid = cid;
      cdPct = pct;
      cdRemaining = COUNTDOWN_SEC;
      renderBanner();
      cdTimer = setInterval(() => {
        if (disposed || !enabled || hasUnsentDraft() || hasPendingApproval()) {
          clearCountdown();
          return;
        }
        cdRemaining -= 1;
        if (cdRemaining <= 0) {
          executeCompact(cdCid);
        } else {
          renderBanner();
        }
      }, 1000);
    }

    window.addEventListener('agy-telemetry-update', onTelemetryUpdate, { signal: ac.signal });

    function applyConfig(next) {
      if (disposed || !next || typeof next !== 'object') return;
      if (next.contextGuard === false) {
        if (root.__AGY_CHANNELS__?.teardown) root.__AGY_CHANNELS__.teardown('contextGuard');
        else dispose();
        return;
      }
      if (typeof next.contextGuard === 'boolean') enabled = next.contextGuard;
      if (typeof next.compactThreshold === 'number' && next.compactThreshold >= 60 && next.compactThreshold <= 95) {
        threshold = Math.round(next.compactThreshold);
      }
      if (bannerEl && bannerEl.isConnected) renderBanner();
    }

    function dispose() {
      if (disposed) return;
      disposed = true;
      ac.abort();
      clearCountdown();
      const st = document.getElementById(STYLE_ID);
      if (st) st.remove();
    }

    const initCfg = root.__AGY_CHANNELS__?.getContext?.() || (typeof agyChannelConfig === 'object' ? agyChannelConfig : {});
    applyConfig(initCfg);

    return { applyConfig, dispose, _onTelemetry: onTelemetryUpdate };
  }

  if (root.__AGY_CHANNELS__?.register) {
    root.__AGY_CHANNELS__.register('contextGuard', createContextGuardController);
  } else {
    createContextGuardController();
  }
})(typeof window !== 'undefined' ? window : globalThis);
