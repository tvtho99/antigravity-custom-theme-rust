/* Antigravity Pure-Rust Theme Engine — Chat Telemetry Bar (Quota + tok/s + TTFT + Cache + Context, Shadow DOM, MIT) */
(function (root) {
  'use strict';
  if (!root || typeof document === 'undefined') return;

  const HOST_CLASS = 'agy-telemetry-host';
  const POP_HOST_CLASS = 'agy-telemetry-pop-host';
  const POP_Z_INDEX = 2147483647;
  const POP_GAP_PX = 10;
  const POP_MARGIN_PX = 12;
  const POP_HOST_BASE_STYLE = [
    'position:fixed',
    'inset:auto',
    'margin:0',
    'padding:0',
    'border:0',
    'outline:none',
    'background:transparent',
    'color:inherit',
    'overflow:visible',
    'width:auto',
    'height:auto',
    'max-width:none',
    'max-height:none',
    `z-index:${POP_Z_INDEX}`,
    'display:none',
    'pointer-events:none',
    'box-sizing:border-box',
  ].join(';') + ';';
  const FOOTER_SEL = '.agy-composer-footer, [data-testid="composer-footer"], [data-testid="agent-input-footer"], [data-testid="input-box-bottom-toolbar"]';
  const HOME_SEL = '.agy-home, [data-testid="home-greeting"]';
  const STOP_SEL = '[data-testid="input-cancel-button"], [data-testid="stop-button"], [data-testid="cancel-button"], [data-testid="stop-generation-button"]';
  const GUID_RE = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;

  const TIERS_COMPACT = [680, 620, 530, 440, 360];
  const TIERS_BOTH = [720, 650, 560, 440, 360];
  const HYSTERESIS_PX = 12;

  const BAR_CSS = [
    ':host{position:relative;display:inline-flex;align-items:center;margin-left:auto;margin-right:6px;font-family:system-ui,-apple-system,sans-serif;font-variant-numeric:tabular-nums;z-index:20;flex-shrink:0;}',
    '.bar{display:inline-flex;align-items:center;gap:4px;height:24px;padding:0 6px;border-radius:999px;background:var(--agy-tb-bg,rgba(15,17,24,0.72));border:1px solid var(--agy-tb-border,rgba(255,255,255,0.12));color:var(--agy-tb-fg,#e4e4e7);font-size:10.5px;line-height:1;user-select:none;transition:border-color 140ms ease,background-color 140ms ease;}',
    '.bar:hover{border-color:var(--agy-tb-border-hi,rgba(255,255,255,0.26));}',
    '.chip{appearance:none;border:0;background:transparent;color:inherit;padding:2px 4px;border-radius:6px;display:inline-flex;align-items:center;gap:3.5px;font:inherit;cursor:pointer;white-space:nowrap;transition:background-color 110ms ease;}',
    '.chip:hover{background:rgba(255,255,255,0.09);}',
    '.lbl{opacity:0.64;font-size:9.5px;letter-spacing:0.03em;text-transform:uppercase;}',
    '.val{font-weight:700;}',
    '.sep{width:1px;height:11px;background:rgba(255,255,255,0.12);flex-shrink:0;}',
    '.dot{width:5px;height:5px;border-radius:999px;background:var(--agy-tb-accent,#38bdf8);opacity:0.45;flex-shrink:0;}',
    '.bar[data-streaming="1"] .dot{opacity:1;box-shadow:0 0 8px var(--agy-tb-accent,#38bdf8);animation:agy-tb-pulse 1.1s ease-in-out infinite;}',
    '@keyframes agy-tb-pulse{0%,100%{transform:scale(0.85);opacity:0.55;}50%{transform:scale(1.25);opacity:1;}}',
    '.chip[data-warn="1"] .val{color:#fbbf24;}',
    '.chip[data-warn="2"] .val{color:#fb7185;}',
    '.cap{position:relative;width:18px;height:5px;border-radius:999px;background:rgba(148,163,184,0.26);overflow:hidden;flex-shrink:0;}',
    '.cap-fill{position:absolute;inset:0 auto 0 0;height:100%;border-radius:inherit;background:linear-gradient(90deg,var(--agy-tb-accent,#38bdf8),#818cf8);width:0%;transition:width 240ms ease;}',
    '.chip[data-warn="1"] .cap-fill{background:linear-gradient(90deg,#f59e0b,#fbbf24);}',
    '.chip[data-warn="2"] .cap-fill{background:linear-gradient(90deg,#ef4444,#fb7185);}',
    /* 6-tier responsive collapse (zero layout reads on switch) */
    '.bar[data-t~="1"] .lbl-opt,.bar[data-t~="1"] .chip-ttft{display:none;}',
    '.bar[data-t~="2"] .chip-speed,.bar[data-t~="2"] .sep-speed{display:none;}',
    '.bar[data-t~="3"] .chip-tok,.bar[data-t~="3"] .sep-tok,.bar[data-t~="3"] .chip-cache,.bar[data-t~="3"] .sep-cache{display:none;}',
    '.bar[data-t~="4"] .chip-quota,.bar[data-t~="4"] .sep-quota{display:none;}',
    '.bar[data-t~="5"] .ctx-txt{display:none;}',
    '.bar[data-t~="5"]{padding:0 5px;}',
    '@media (prefers-reduced-motion:reduce){.dot,.cap-fill{animation:none !important;transition:none !important;}}'
  ].join('');

  /* Top-layer fixed portal stylesheet (escapes composer/mascot/beam stacking contexts) */
  const POP_CSS = [
    `:host{position:fixed;inset:auto;margin:0;padding:0;border:0;outline:none;background:transparent;color:inherit;overflow:visible;width:auto;height:auto;max-width:none;max-height:none;font-family:system-ui,-apple-system,sans-serif;font-variant-numeric:tabular-nums;z-index:${POP_Z_INDEX};display:none;pointer-events:none;box-sizing:border-box;}`,
    ':host([data-open="1"]){display:block;pointer-events:auto;}',
    ':host(:popover-open){display:block;pointer-events:auto;inset:auto;margin:0;padding:0;border:0;background:transparent;overflow:visible;}',
    ':host::backdrop{background:transparent;pointer-events:none;}',
    '.pop{position:relative;box-sizing:border-box;width:358px;max-width:calc(100vw - 24px);max-height:calc(100vh - 24px);overflow-y:auto;scrollbar-width:thin;padding:11px 12px;border-radius:13px;background:var(--agy-tb-pop-bg,rgba(14,16,23,0.96));border:1px solid var(--agy-tb-border,rgba(255,255,255,0.14));box-shadow:0 18px 46px rgba(0,0,0,0.68);color:var(--agy-tb-fg,#f4f4f5);font-family:system-ui,-apple-system,sans-serif;font-variant-numeric:tabular-nums;display:none;flex-direction:column;gap:9px;}',
    '.pop[data-open="1"]{display:flex;}',
    '.pop-hdr{display:flex;align-items:center;justify-content:space-between;gap:8px;padding-bottom:6px;border-bottom:1px solid rgba(255,255,255,0.08);}',
    '.pop-title{font-size:12px;font-weight:700;letter-spacing:0.02em;}',
    '.pop-meta{font-size:10px;opacity:0.65;}',
    '.pop-actions{display:inline-flex;align-items:center;gap:5px;}',
    '.btn-sm{appearance:none;border:1px solid rgba(255,255,255,0.14);background:rgba(255,255,255,0.06);color:inherit;border-radius:7px;padding:2px 7px;font-size:10.5px;font-weight:600;cursor:pointer;}',
    '.btn-sm:hover{background:rgba(255,255,255,0.14);}',
    '.btn-sm:disabled{opacity:0.45;cursor:not-allowed;}',
    '.card{padding:8px 9px;border-radius:9px;background:rgba(255,255,255,0.035);border:1px solid rgba(255,255,255,0.075);display:flex;flex-direction:column;gap:6px;}',
    '.card-hdr{display:flex;align-items:center;justify-content:space-between;font-size:10.5px;font-weight:700;letter-spacing:0.04em;text-transform:uppercase;opacity:0.78;}',
    '.grid2{display:grid;grid-template-columns:1fr 1fr;gap:5px 10px;}',
    '.kv{display:flex;justify-content:space-between;align-items:baseline;font-size:11px;gap:6px;}',
    '.kv-k{opacity:0.66;font-size:10.5px;}',
    '.kv-v{font-weight:700;}',
    '.kv-v[data-warn="1"]{color:#fbbf24;}',
    '.kv-v[data-warn="2"]{color:#fb7185;}',
    '.q-row{display:flex;flex-direction:column;gap:3px;}',
    '.q-top{display:flex;justify-content:space-between;align-items:center;font-size:11px;}',
    '.q-bar{height:5px;border-radius:999px;background:rgba(255,255,255,0.10);overflow:hidden;}',
    '.q-fill{height:100%;border-radius:999px;background:linear-gradient(90deg,var(--agy-tb-accent,#38bdf8),#818cf8);transition:width 260ms ease;}',
    '.q-fill[data-warn="1"]{background:linear-gradient(90deg,#f59e0b,#fbbf24);}',
    '.q-fill[data-warn="2"]{background:linear-gradient(90deg,#ef4444,#fb7185);}',
    '.pace{font-size:9.5px;font-weight:700;padding:1px 5px;border-radius:999px;background:rgba(255,255,255,0.08);text-transform:uppercase;}',
    '.pace[data-pace="tight"]{color:#fbbf24;background:rgba(245,158,11,0.16);}',
    '.pace[data-pace="exhaust"]{color:#fb7185;background:rgba(239,68,68,0.18);}',
    '.pace[data-pace="ok"]{color:#34d399;background:rgba(16,185,129,0.16);}',
    '.pool-tabs{display:flex;gap:4px;flex-wrap:wrap;}',
    '.pool-tab{appearance:none;border:1px solid rgba(255,255,255,0.10);background:transparent;color:inherit;opacity:0.7;border-radius:6px;padding:1.5px 6px;font-size:10px;cursor:pointer;}',
    '.pool-tab[data-active="1"]{opacity:1;background:rgba(255,255,255,0.12);border-color:var(--agy-tb-accent,#38bdf8);}',
    '.ctx-body{display:flex;align-items:center;gap:10px;}',
    '.ctx-info{flex:1;min-width:0;display:flex;flex-direction:column;gap:5px;}',
    '.vial-cv{width:34px;height:54px;border-radius:9px;border:1px solid rgba(255,255,255,0.16);background:rgba(8,10,16,0.75);flex-shrink:0;display:none;}',
    '.vial-cv[data-on="1"]{display:block;}',
    '.compact-btn{appearance:none;border:1px solid rgba(245,158,11,0.45);background:rgba(245,158,11,0.14);color:#fde68a;border-radius:7px;padding:4px 8px;font-size:11px;font-weight:600;cursor:pointer;text-align:center;}',
    '.compact-btn:hover{background:rgba(245,158,11,0.24);}',
    '@media (prefers-reduced-motion:reduce){.q-fill{animation:none !important;transition:none !important;}}'
  ].join('');

  function fmtTok(n) {
    if (typeof n !== 'number' || !Number.isFinite(n) || n < 0) return '—';
    if (n >= 1e6) return `${(n / 1e6).toFixed(n < 1e7 ? 2 : 1).replace(/\.?0+$/, '')}M`;
    if (n >= 1e3) return `${Math.round(n / 1e3)}K`;
    return String(Math.round(n));
  }

  function fmtTps(n) {
    return typeof n === 'number' && Number.isFinite(n) && n > 0 ? `${n.toFixed(1)} tok/s` : '—';
  }

  function fmtSec(n) {
    return typeof n === 'number' && Number.isFinite(n) && n >= 0 ? `${n < 10 ? n.toFixed(2) : n.toFixed(1)}s` : '—';
  }

  function fmtPct(frac) {
    if (typeof frac !== 'number' || !Number.isFinite(frac) || frac < 0) return '—';
    const pct = frac <= 1 ? frac * 100 : frac;
    return `${Math.round(Math.max(0, Math.min(100, pct)))}%`;
  }

  function fmtCountdown(refreshAtMs) {
    if (typeof refreshAtMs !== 'number' || !Number.isFinite(refreshAtMs) || refreshAtMs <= 0) return '';
    const diff = refreshAtMs - Date.now();
    if (diff <= 0) return 'now';
    const mins = Math.floor(diff / 60000);
    if (mins < 60) return `${Math.max(1, mins)}m`;
    const hrs = Math.floor(mins / 60);
    if (hrs < 24) return `${hrs}h ${mins % 60}m`;
    const days = Math.floor(hrs / 24);
    return `${days}d ${hrs % 24}h`;
  }

  function computeTierTokens(width, mode, prevTier) {
    const cuts = mode === 'both' ? TIERS_BOTH : TIERS_COMPACT;
    let tier = 0;
    for (let i = 0; i < cuts.length; i++) {
      const threshold = prevTier > i ? cuts[i] + HYSTERESIS_PX : cuts[i];
      if (width < threshold) tier = i + 1;
    }
    if (tier === 0) return { tier: 0, attr: '0' };
    const tokens = [];
    for (let i = 1; i <= tier; i++) tokens.push(String(i));
    return { tier, attr: tokens.join(' ') };
  }

  function computePopoverPosition(anchorRect, popSize, vw, vh) {
    const safeVw = Number.isFinite(vw) && vw > 0 ? vw : 1280;
    const safeVh = Number.isFinite(vh) && vh > 0 ? vh : 800;
    const popW = Number.isFinite(popSize?.width) && popSize.width > 0
      ? popSize.width
      : Math.min(358, Math.max(200, safeVw - POP_MARGIN_PX * 2));
    const popH = Number.isFinite(popSize?.height) && popSize.height > 0 ? popSize.height : 320;
    const left = Math.round(
      Math.max(POP_MARGIN_PX, Math.min(safeVw - POP_MARGIN_PX - popW, anchorRect.right - popW))
    );
    const spaceAbove = Math.max(0, anchorRect.top - POP_GAP_PX - POP_MARGIN_PX);
    const spaceBelow = Math.max(0, safeVh - anchorRect.bottom - POP_GAP_PX - POP_MARGIN_PX);
    if (spaceAbove < Math.min(popH, 240) && spaceBelow > spaceAbove) {
      return {
        placement: 'below',
        left,
        top: Math.round(Math.max(POP_MARGIN_PX, anchorRect.bottom + POP_GAP_PX)),
        bottom: null,
        maxHeight: Math.round(Math.max(120, spaceBelow)),
      };
    }
    return {
      placement: 'above',
      left,
      top: null,
      bottom: Math.round(Math.max(POP_MARGIN_PX, safeVh - anchorRect.top + POP_GAP_PX)),
      maxHeight: Math.round(Math.max(120, spaceAbove)),
    };
  }

  function readLegacyQuotaGroups() {
    try {
      const raw = localStorage.getItem('agy_quota_cache_v1');
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      if (!parsed || !Array.isArray(parsed.groups)) return [];
      return parsed.groups.map((g) => ({
        name: String(g.label || g.fullLabel || g.name || 'Pool'),
        fiveHour: g.fiveHour && typeof g.fiveHour.pct === 'number'
          ? { pct: Math.round(g.fiveHour.pct), refreshAt: g.fiveHour.refreshAt || null, pace: 'ok' }
          : null,
        weekly: g.weekly && typeof g.weekly.pct === 'number'
          ? { pct: Math.round(g.weekly.pct), refreshAt: g.weekly.refreshAt || null, pace: 'ok' }
          : null,
      }));
    } catch (e) {
      return [];
    }
  }

  function resolveCascadeId(footerEl) {
    const attrHost = footerEl?.closest?.('[data-cascade-id]');
    const attrCid = attrHost?.getAttribute?.('data-cascade-id') || '';
    if (GUID_RE.test(attrCid)) return attrCid.match(GUID_RE)[0].toLowerCase();

    const pane = footerEl?.closest?.('[data-tiling-pane], [data-testid="conversation-view"]');
    const nested = pane?.querySelector?.('[data-cascade-id]');
    const nCid = nested?.getAttribute?.('data-cascade-id') || '';
    if (GUID_RE.test(nCid)) return nCid.match(GUID_RE)[0].toLowerCase();

    const F = root.__AGY_MODEL_FIBER__;
    if (F && typeof F.readFiberContext === 'function') {
      const trig = footerEl?.querySelector?.('[data-testid="model-selector-trigger"]');
      const cid = F.readFiberContext(trig || footerEl)?.conversationId || '';
      if (GUID_RE.test(cid)) return cid.match(GUID_RE)[0].toLowerCase();
    }

    const href = typeof location !== 'undefined' ? String(location.href || '') : '';
    const m = href.match(GUID_RE);
    return m ? m[0].toLowerCase() : '';
  }

  function isElementStreaming(footerEl) {
    const scope = footerEl?.closest?.('[data-tiling-pane], [data-testid="conversation-view"]') || document;
    const stop = scope.querySelector?.(STOP_SEL);
    if (!stop) return false;
    if (stop.hidden === true || stop.style?.display === 'none' || stop.style?.visibility === 'hidden') return false;
    return true;
  }

  function createTelemetryBarController() {
    let disposed = false;
    let cfg = {
      telemetryBar: true,
      telemetryQuotaMode: 'compact',
      telemetryShowTtft: false,
      telemetryVialMode: 'bar',
      quotaSyncSeconds: 60,
      performanceMode: 'balanced',
      themePrimary: '#38bdf8',
      themeIsLight: false,
    };

    const instances = new Map(); // footerEl -> BarInstance
    const ac = new AbortController();
    let unsubBus = null;
    let fallbackMo = null;
    let scanTimer = 0;
    let pollTimer = 0;
    let lastQuotaFetchAt = 0;
    let inFlight = false;
    let sharedGroups = readLegacyQuotaGroups();
    let sharedQuotaUpdatedAt = 0;

    function mk(tag, cls, text) {
      const el = document.createElement(tag);
      if (cls) el.className = cls;
      if (text !== undefined) el.textContent = text;
      return el;
    }

    function applyHostThemeVars(hostEl) {
      const accent = cfg.themePrimary || '#38bdf8';
      const light = Boolean(cfg.themeIsLight);
      hostEl.style.setProperty('--agy-tb-accent', accent);
      hostEl.style.setProperty('--agy-tb-bg', light ? 'rgba(255,255,255,0.82)' : 'rgba(15,17,24,0.72)');
      hostEl.style.setProperty('--agy-tb-pop-bg', light ? 'rgba(255,255,255,0.97)' : 'rgba(14,16,23,0.96)');
      hostEl.style.setProperty('--agy-tb-fg', light ? '#0f172a' : '#f4f4f5');
      hostEl.style.setProperty('--agy-tb-border', light ? 'rgba(15,23,42,0.14)' : 'rgba(255,255,255,0.12)');
      hostEl.style.setProperty('--agy-tb-border-hi', light ? 'rgba(15,23,42,0.28)' : 'rgba(255,255,255,0.26)');
    }

    function triggerCompactCommand(footerEl) {
      const scope = footerEl?.closest?.('[data-testid="agent-input-box"], .surface-composer-card, [data-testid="conversation-view"]') || document;
      const editor = scope.querySelector?.('[contenteditable="true"], textarea');
      if (!editor) return false;
      try {
        editor.focus();
        if (editor.tagName === 'TEXTAREA') {
          editor.value = '/compact';
          editor.dispatchEvent(new Event('input', { bubbles: true }));
        } else {
          document.execCommand?.('selectAll', false);
          document.execCommand?.('insertText', false, '/compact');
        }
        return true;
      } catch (e) {
        return false;
      }
    }

    function mountForFooter(footerEl) {
      const host = document.createElement('div');
      host.className = HOST_CLASS;
      host.setAttribute('data-agy-owned', '1');
      applyHostThemeVars(host);

      const shadow = typeof host.attachShadow === 'function'
        ? host.attachShadow({ mode: 'open' })
        : host;

      const styleEl = document.createElement('style');
      styleEl.textContent = BAR_CSS;
      shadow.appendChild(styleEl);

      // Dedicated top-layer fixed portal so the popover paints above mascot, border beam,
      // sticky headers, modals, and every ancestor stacking context.
      const popHost = document.createElement('div');
      popHost.className = POP_HOST_CLASS;
      popHost.setAttribute('data-agy-owned', '1');
      popHost.setAttribute('data-open', '0');
      const supportsPopover = typeof popHost.showPopover === 'function' && typeof popHost.hidePopover === 'function';
      if (supportsPopover) {
        try { popHost.setAttribute('popover', 'manual'); } catch (e) {}
      }
      popHost.style.cssText = POP_HOST_BASE_STYLE;
      applyHostThemeVars(popHost);

      const popShadow = typeof popHost.attachShadow === 'function'
        ? popHost.attachShadow({ mode: 'open' })
        : popHost;
      const popStyleEl = document.createElement('style');
      popStyleEl.textContent = POP_CSS;
      popShadow.appendChild(popStyleEl);

      // Inline bar
      const bar = mk('div', 'bar');
      bar.setAttribute('data-t', '0');

      const qChip = mk('button', 'chip chip-quota');
      qChip.type = 'button';
      const qLbl = mk('span', 'lbl lbl-opt', '5H');
      const qVal = mk('span', 'val', '—');
      const qSep2 = mk('span', 'lbl lbl-opt', '');
      const qVal2 = mk('span', 'val', '');
      qChip.append(qLbl, qVal, qSep2, qVal2);

      const sep1 = mk('span', 'sep sep-quota');

      const spdChip = mk('button', 'chip chip-speed');
      spdChip.type = 'button';
      const spdDot = mk('span', 'dot');
      const spdVal = mk('span', 'val', '—');
      const spdUnit = mk('span', 'lbl lbl-opt', 'tok/s');
      spdChip.append(spdDot, spdVal, spdUnit);

      const ttftChip = mk('button', 'chip chip-ttft');
      ttftChip.type = 'button';
      ttftChip.style.display = cfg.telemetryShowTtft ? 'inline-flex' : 'none';
      const ttftLbl = mk('span', 'lbl lbl-opt', 'TTFT');
      const ttftVal = mk('span', 'val', '—');
      ttftChip.append(ttftLbl, ttftVal);

      const sep2 = mk('span', 'sep sep-speed');

      const tokChip = mk('button', 'chip chip-tok');
      tokChip.type = 'button';
      const tokVal = mk('span', 'val', '—');
      const tokUnit = mk('span', 'lbl lbl-opt', 'tok');
      tokChip.append(tokVal, tokUnit);

      const sepTok = mk('span', 'sep sep-tok');

      const cacheChip = mk('button', 'chip chip-cache');
      cacheChip.type = 'button';
      const cacheLbl = mk('span', 'lbl lbl-opt', 'Cache');
      const cacheVal = mk('span', 'val', '—');
      cacheChip.append(cacheLbl, cacheVal);

      const sep3 = mk('span', 'sep sep-cache');

      const ctxChip = mk('button', 'chip chip-ctx');
      ctxChip.type = 'button';
      const cap = mk('span', 'cap');
      const capFill = mk('span', 'cap-fill');
      cap.appendChild(capFill);
      const ctxVal = mk('span', 'val ctx-txt', '—');
      ctxChip.append(cap, ctxVal);

      bar.append(qChip, sep1, spdChip, ttftChip, sep2, tokChip, sepTok, cacheChip, sep3, ctxChip);

      const tr = (en, vi) => ((cfg.language || root.__AGY_LANG__) === 'vi' ? vi : en);

      // Anchored Popover
      const pop = mk('div', 'pop');
      const popHdr = mk('div', 'pop-hdr');
      const popLeft = mk('div');
      const popTitle = mk('div', 'pop-title', 'Telemetry & Quota');
      const popMeta = mk('div', 'pop-meta', tr('Live LS metrics', 'Thông số LS trực tiếp'));
      popLeft.append(popTitle, popMeta);
      const popActions = mk('div', 'pop-actions');
      const syncBtn = mk('button', 'btn-sm', 'Sync');
      syncBtn.type = 'button';
      const vialToggleBtn = mk('button', 'btn-sm', cfg.telemetryVialMode === 'vial' ? 'Bar' : 'Vial');
      vialToggleBtn.type = 'button';
      popActions.append(vialToggleBtn, syncBtn);
      popHdr.append(popLeft, popActions);

      // Card 1: Throughput & Speed
      const spdCard = mk('div', 'card');
      const spdHdr = mk('div', 'card-hdr');
      const spdHdrT = mk('span', '', tr('Throughput', 'Tốc độ'));
      const spdRounds = mk('span', '', tr('0 turns', '0 lượt'));
      spdHdr.append(spdHdrT, spdRounds);
      const spdGrid = mk('div', 'grid2');
      const kvLabels = [];
      const makeKv = (enText, viText) => {
        const row = mk('div', 'kv');
        const k = mk('span', 'kv-k', tr(enText, viText || enText));
        kvLabels.push([k, enText, viText || enText]);
        const v = mk('span', 'kv-v', '—');
        row.append(k, v);
        spdGrid.appendChild(row);
        return v;
      };
      const kvWinTps = makeKv('5-Step TPS', 'TPS 5 bước');
      const kvLatTps = makeKv('Latest TPS', 'TPS gần nhất');
      const kvSesTps = makeKv('Session TPS', 'TPS phiên');
      const kvTtft = makeKv('TTFT');
      const kvCache = makeKv('Cache Hit');
      const kvTurnTok = makeKv('Turn Tok', 'Token lượt này');
      const kvTurnSplit = makeKv('Turn In/Out', 'Lượt In/Out');
      const kvTokens = makeKv('Session Tok', 'Tổng phiên');
      spdCard.append(spdHdr, spdGrid);

      // Card 2: Quota Pools
      const qCard = mk('div', 'card');
      const qHdr = mk('div', 'card-hdr');
      const qHdrT = mk('span', '', 'Quota Pools');
      const poolTabs = mk('div', 'pool-tabs');
      qHdr.append(qHdrT, poolTabs);
      const qBody = mk('div');
      qBody.style.cssText = 'display:flex;flex-direction:column;gap:6px;';
      qCard.append(qHdr, qBody);

      // Card 3: Context Window
      const ctxCard = mk('div', 'card');
      const ctxHdr = mk('div', 'card-hdr');
      const ctxHdrT = mk('span', '', 'Context Window');
      const ctxModel = mk('span', '', '—');
      ctxHdr.append(ctxHdrT, ctxModel);
      const ctxBody = mk('div', 'ctx-body');
      const vialCanvas = document.createElement('canvas');
      vialCanvas.className = 'vial-cv';
      vialCanvas.width = 34;
      vialCanvas.height = 54;
      vialCanvas.setAttribute('data-on', cfg.telemetryVialMode === 'vial' ? '1' : '0');
      const ctxInfo = mk('div', 'ctx-info');
      const ctxTop = mk('div', 'q-top');
      const ctxUsageLbl = mk('span', '', '— / —');
      const ctxPctStrong = mk('strong', '', '—');
      ctxTop.append(ctxUsageLbl, ctxPctStrong);
      const ctxBar = mk('div', 'q-bar');
      const ctxBarFill = mk('div', 'q-fill');
      ctxBar.appendChild(ctxBarFill);
      const compactBtn = mk('button', 'compact-btn', tr('Run /compact', 'Chạy /compact'));
      compactBtn.type = 'button';
      compactBtn.style.display = 'none';
      compactBtn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        triggerCompactCommand(footerEl);
        setOpen(false);
      });
      ctxInfo.append(ctxTop, ctxBar, compactBtn);
      ctxBody.append(vialCanvas, ctxInfo);
      ctxCard.append(ctxHdr, ctxBody);

      pop.append(popHdr, spdCard, qCard, ctxCard);
      shadow.append(bar);
      popShadow.append(pop);

      // Lightweight 0-idle-FPS 2D water vial (ONLY runs while popover open & unsettled)
      let vialRaf = 0;
      let vialFill = 0.2;
      let vialTarget = 0.2;
      let vialPhase = 0;
      let vialSlosh = 0;
      const vialCtx = vialCanvas.getContext ? vialCanvas.getContext('2d') : null;

      function drawVialFrame() {
        vialRaf = 0;
        if (disposed || !isOpen || cfg.telemetryVialMode !== 'vial' || !vialCtx || document.hidden) return;
        const w = vialCanvas.width;
        const h = vialCanvas.height;
        vialCtx.clearRect(0, 0, w, h);
        vialFill += (vialTarget - vialFill) * 0.1;
        vialPhase += 0.14;
        vialSlosh *= 0.94;
        const pad = 3;
        const iw = w - pad * 2;
        const ih = h - pad * 2;
        const surfY = pad + ih * (1 - Math.max(0.05, Math.min(0.96, vialFill)));
        vialCtx.save();
        vialCtx.beginPath();
        vialCtx.roundRect?.(pad, pad, iw, ih, 6);
        if (!vialCtx.roundRect) vialCtx.rect(pad, pad, iw, ih);
        vialCtx.clip();
        vialCtx.beginPath();
        vialCtx.moveTo(pad, h);
        for (let x = 0; x <= iw; x += 2) {
          const amp = 0.9 + vialSlosh * 3.2;
          const y = surfY + Math.sin((x / iw) * Math.PI * 2 + vialPhase) * amp;
          vialCtx.lineTo(pad + x, y);
        }
        vialCtx.lineTo(pad + iw, h);
        vialCtx.closePath();
        const col = vialTarget >= 0.85 ? '#ef4444' : vialTarget >= 0.7 ? '#f59e0b' : (cfg.themePrimary || '#38bdf8');
        vialCtx.fillStyle = col;
        vialCtx.fill();
        vialCtx.strokeStyle = 'rgba(255,255,255,0.5)';
        vialCtx.lineWidth = 1;
        vialCtx.stroke();
        vialCtx.restore();
        if (vialSlosh > 0.04 || Math.abs(vialTarget - vialFill) > 0.008) {
          vialRaf = requestAnimationFrame(drawVialFrame);
        }
      }

      function nudgeVial(frac, impulse) {
        if (typeof frac === 'number' && Number.isFinite(frac)) vialTarget = Math.max(0.05, Math.min(0.96, frac));
        vialSlosh = Math.min(1.4, vialSlosh + (impulse || 0.45));
        if (isOpen && cfg.telemetryVialMode === 'vial' && !vialRaf && !document.hidden && typeof requestAnimationFrame === 'function') {
          vialRaf = requestAnimationFrame(drawVialFrame);
        }
      }

      let isOpen = false;
      let pinned = false;
      let hoveringHost = false;
      let hoveringPop = false;
      let hoverTimer = 0;
      let posRaf = 0;
      let posListenersBound = false;
      let selectedPoolIdx = 0;
      let lastTier = 0;
      let lastWidth = 760;
      let lastSig = '';
      let lastCid = '';
      let lastStepCount = -1;
      let lastStepSig = '';
      let lastSnapshot = null;
      let wasStreaming = isElementStreaming(footerEl);

      function clearHoverTimer() {
        if (hoverTimer) {
          clearTimeout(hoverTimer);
          hoverTimer = 0;
        }
      }

      function scheduleHoverClose() {
        clearHoverTimer();
        if (!pinned && isOpen && !hoveringHost && !hoveringPop) {
          hoverTimer = setTimeout(() => {
            hoverTimer = 0;
            if (!pinned && isOpen && !hoveringHost && !hoveringPop) setOpen(false);
          }, 220);
        }
      }

      function isTopLayerOpen() {
        if (!supportsPopover) return false;
        try { return Boolean(popHost.matches && popHost.matches(':popover-open')); } catch (e) { return false; }
      }

      function ensurePortalMounted() {
        const portalRoot = document.body || document.documentElement;
        if (!portalRoot || typeof portalRoot.appendChild !== 'function') {
          if (popHost.parentNode !== shadow && typeof shadow.appendChild === 'function') {
            shadow.appendChild(popHost);
          }
          return false;
        }
        if (popHost.parentNode !== portalRoot) {
          portalRoot.appendChild(popHost);
        } else if (!supportsPopover && popHost.nextSibling !== null) {
          portalRoot.appendChild(popHost);
        }
        return true;
      }

      function positionPopover() {
        if (disposed || !isOpen) return;
        if (host.isConnected === false || footerEl.isConnected === false) {
          pinned = false;
          setOpen(false);
          return;
        }
        const anchorEl = typeof bar.getBoundingClientRect === 'function' ? bar : host;
        if (typeof anchorEl.getBoundingClientRect !== 'function') return;
        const anchorRect = anchorEl.getBoundingClientRect();
        if (!anchorRect || (anchorRect.width === 0 && anchorRect.height === 0)) return;
        const popRect = typeof pop.getBoundingClientRect === 'function' ? pop.getBoundingClientRect() : null;
        const vw = window.innerWidth || document.documentElement?.clientWidth || 1280;
        const vh = window.innerHeight || document.documentElement?.clientHeight || 800;
        const pos = computePopoverPosition(anchorRect, popRect, vw, vh);
        popHost.style.left = `${pos.left}px`;
        popHost.style.right = 'auto';
        if (pos.placement === 'below') {
          popHost.style.top = `${pos.top}px`;
          popHost.style.bottom = 'auto';
        } else {
          popHost.style.top = 'auto';
          popHost.style.bottom = `${pos.bottom}px`;
        }
        pop.style.maxHeight = `${pos.maxHeight}px`;
      }

      function onViewportEvent(ev) {
        if (ev && (ev.target === popHost || ev.target === pop)) return;
        scheduleReposition();
      }

      function scheduleReposition() {
        if (disposed || !isOpen || posRaf) return;
        if (typeof requestAnimationFrame === 'function') {
          posRaf = requestAnimationFrame(() => {
            posRaf = 0;
            if (!disposed && isOpen) positionPopover();
          });
        } else {
          positionPopover();
        }
      }

      function bindPositionListeners() {
        if (posListenersBound) return;
        posListenersBound = true;
        window.addEventListener?.('resize', onViewportEvent, { passive: true });
        window.addEventListener?.('scroll', onViewportEvent, { capture: true, passive: true });
      }

      function unbindPositionListeners() {
        if (posRaf && typeof cancelAnimationFrame === 'function') {
          cancelAnimationFrame(posRaf);
          posRaf = 0;
        }
        if (!posListenersBound) return;
        posListenersBound = false;
        window.removeEventListener?.('resize', onViewportEvent);
        window.removeEventListener?.('scroll', onViewportEvent, true);
      }

      function setOpen(next) {
        isOpen = Boolean(next);
        if (isOpen) {
          renderPopover();
          ensurePortalMounted();
          popHost.setAttribute('data-open', '1');
          pop.setAttribute('data-open', '1');
          popHost.style.display = 'block';
          popHost.style.pointerEvents = 'auto';
          if (supportsPopover && !isTopLayerOpen()) {
            try { popHost.showPopover(); } catch (e) {}
          }
          positionPopover();
          bindPositionListeners();
          nudgeVial(vialTarget, 0.7);
          schedulePoll(60);
        } else {
          hoveringPop = false;
          unbindPositionListeners();
          if (isTopLayerOpen()) {
            try { popHost.hidePopover(); } catch (e) {}
          }
          popHost.setAttribute('data-open', '0');
          popHost.style.display = 'none';
          popHost.style.pointerEvents = 'none';
          pop.setAttribute('data-open', '0');
          if (vialRaf && typeof cancelAnimationFrame === 'function') {
            cancelAnimationFrame(vialRaf);
            vialRaf = 0;
          }
        }
      }

      bar.addEventListener('click', (ev) => {
        ev.stopPropagation();
        clearHoverTimer();
        pinned = !pinned;
        setOpen(pinned);
      });
      host.addEventListener('pointerenter', () => {
        hoveringHost = true;
        clearHoverTimer();
        if (!pinned && !isOpen) {
          hoverTimer = setTimeout(() => {
            hoverTimer = 0;
            if (!pinned && !isOpen && hoveringHost) setOpen(true);
          }, 180);
        }
      });
      host.addEventListener('pointerleave', () => {
        hoveringHost = false;
        scheduleHoverClose();
      });
      popHost.addEventListener('pointerenter', () => {
        hoveringPop = true;
        clearHoverTimer();
      });
      popHost.addEventListener('pointerleave', () => {
        hoveringPop = false;
        scheduleHoverClose();
      });
      vialToggleBtn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        const nextMode = cfg.telemetryVialMode === 'vial' ? 'bar' : 'vial';
        cfg.telemetryVialMode = nextMode;
        vialCanvas.setAttribute('data-on', nextMode === 'vial' ? '1' : '0');
        vialToggleBtn.textContent = nextMode === 'vial' ? 'Bar' : 'Vial';
        if (nextMode === 'vial') nudgeVial(vialTarget, 0.8);
        try { root.__ANTIGRAVITY_APPLY_CUSTOM_THEME__?.({ telemetryVialMode: nextMode }); } catch (e) {}
      });
      syncBtn.addEventListener('click', async (ev) => {
        ev.stopPropagation();
        syncBtn.disabled = true;
        syncBtn.textContent = '...';
        try {
          await pollInstance(inst, true);
        } finally {
          syncBtn.disabled = false;
          syncBtn.textContent = 'Sync';
        }
      });

      function updateTier(width) {
        if (Number.isFinite(width) && width > 0) lastWidth = width;
        const res = computeTierTokens(lastWidth, cfg.telemetryQuotaMode, lastTier);
        lastTier = res.tier;
        if (bar.getAttribute('data-t') !== res.attr) bar.setAttribute('data-t', res.attr);
      }

      function renderQuotaBars(groups) {
        poolTabs.textContent = '';
        qBody.textContent = '';
        if (!groups.length) {
          const empty = mk('div', 'pop-meta', 'Waiting for Antigravity quota data...');
          qBody.appendChild(empty);
          return;
        }
        if (selectedPoolIdx >= groups.length) selectedPoolIdx = 0;
        if (groups.length > 1) {
          groups.forEach((g, idx) => {
            const tab = mk('button', 'pool-tab', String(g.name || 'Pool').replace(/\s*Models?$/i, '').slice(0, 12));
            tab.type = 'button';
            tab.setAttribute('data-active', idx === selectedPoolIdx ? '1' : '0');
            tab.addEventListener('click', (ev) => {
              ev.stopPropagation();
              selectedPoolIdx = idx;
              renderQuotaBars(groups);
            });
            poolTabs.appendChild(tab);
          });
        }
        const g = groups[selectedPoolIdx] || groups[0];
        const addWinRow = (label, win) => {
          if (!win || typeof win.pct !== 'number') return;
          const pct = Math.max(0, Math.min(100, Math.round(win.pct)));
          const warn = pct <= 15 ? '2' : pct <= 35 ? '1' : '0';
          const row = mk('div', 'q-row');
          const top = mk('div', 'q-top');
          const left = mk('span');
          left.textContent = `${label}${win.refreshAt ? ` · ${fmtCountdown(win.refreshAt)}` : ''}`;
          const right = mk('span');
          right.style.cssText = 'display:inline-flex;align-items:center;gap:5px;';
          if (win.pace) {
            const pBadge = mk('span', 'pace', win.pace);
            pBadge.setAttribute('data-pace', win.pace);
            right.appendChild(pBadge);
          }
          const pctEl = mk('strong', '', `${pct}%`);
          right.appendChild(pctEl);
          top.append(left, right);
          const barEl = mk('div', 'q-bar');
          const fillEl = mk('div', 'q-fill');
          fillEl.style.width = `${pct}%`;
          if (warn !== '0') fillEl.setAttribute('data-warn', warn);
          barEl.appendChild(fillEl);
          row.append(top, barEl);
          qBody.appendChild(row);
        };
        addWinRow('5H Window', g.fiveHour);
        addWinRow('Weekly', g.weekly);
      }

      function renderPopover() {
        const snap = lastSnapshot;
        const sp = snap?.speed || null;
        const groups = Array.isArray(snap?.groups) && snap.groups.length ? snap.groups : sharedGroups;
        spdHdrT.textContent = tr('Throughput', 'Tốc độ');
        for (const [kEl, enT, viT] of kvLabels) kEl.textContent = tr(enT, viT);
        compactBtn.textContent = tr('Run /compact', 'Chạy /compact');
        popMeta.textContent = snap?.connection === 'renderer-proxy'
          ? 'Live LS Proxy'
          : tr('Cached / Local', 'Cache / Cục bộ');

        spdRounds.textContent = sp?.rounds
          ? `${sp.rounds} ${tr('turns', 'lượt')}`
          : tr('Idle', 'Chờ');
        kvWinTps.textContent = fmtTps(sp?.windowTps ?? sp?.tps);
        kvLatTps.textContent = fmtTps(sp?.latestTps);
        kvSesTps.textContent = fmtTps(sp?.sessionTps);
        kvTtft.textContent = fmtSec(sp?.ttftSeconds);
        const hitRate = sp?.cache?.latestHitRate ?? sp?.cache?.hitRate;
        kvCache.textContent = fmtPct(hitRate);
        if (sp?.cache?.latestBreak) kvCache.setAttribute('data-warn', '2');
        else kvCache.removeAttribute('data-warn');
        const ct = sp?.currentTurn || null;
        const turnTok = typeof sp?.turnTokens === 'number' ? sp.turnTokens : ct?.totalTokens;
        kvTurnTok.textContent = fmtTok(turnTok);
        kvTurnSplit.textContent = ct ? `${fmtTok(ct.inputTokens)} / ${fmtTok(ct.outputTokens)}` : '—';
        kvTokens.textContent = fmtTok(sp?.totalTokens);

        renderQuotaBars(groups);

        const ctx = sp?.context || null;
        if (ctx && typeof ctx.usedPct === 'number') {
          const pct = Math.max(0, Math.min(100, Math.round(ctx.usedPct)));
          const warn = pct >= 90 ? '2' : pct >= 80 ? '1' : '0';
          ctxModel.textContent = String(ctx.model || sp?.model || tr('Active Model', 'Model đang dùng')).slice(0, 24);
          ctxUsageLbl.textContent = `${fmtTok(ctx.usedTokens)} / ${fmtTok(ctx.maxTokens)}`;
          ctxPctStrong.textContent = `${pct}%`;
          ctxBarFill.style.width = `${pct}%`;
          if (warn !== '0') ctxBarFill.setAttribute('data-warn', warn);
          else ctxBarFill.removeAttribute('data-warn');
          compactBtn.style.display = pct >= 80 ? 'block' : 'none';
          vialTarget = pct / 100;
        } else {
          ctxModel.textContent = String(sp?.model || '—').slice(0, 24);
          ctxUsageLbl.textContent = '— / —';
          ctxPctStrong.textContent = '—';
          ctxBarFill.style.width = '0%';
          compactBtn.style.display = 'none';
        }
      }

      function renderChips(snap) {
        lastSnapshot = snap;
        const streaming = isElementStreaming(footerEl);
        wasStreaming = streaming;
        bar.setAttribute('data-streaming', streaming ? '1' : '0');
        root.__AGY_DOM_BUS__?.setStreamingActive?.(streaming);

        const groups = Array.isArray(snap?.groups) && snap.groups.length ? snap.groups : sharedGroups;
        const primaryGroup = groups.find((g) => /gemini/i.test(String(g.name || ''))) || groups[0] || null;
        const p5 = primaryGroup?.fiveHour && typeof primaryGroup.fiveHour.pct === 'number' ? Math.round(primaryGroup.fiveHour.pct) : null;
        const pw = primaryGroup?.weekly && typeof primaryGroup.weekly.pct === 'number' ? Math.round(primaryGroup.weekly.pct) : null;

        if (cfg.telemetryQuotaMode === 'both' && p5 !== null && pw !== null) {
          qLbl.textContent = '5H';
          qVal.textContent = `${p5}%`;
          qSep2.textContent = '1W';
          qVal2.textContent = `${pw}%`;
          const minP = Math.min(p5, pw);
          qChip.setAttribute('data-warn', minP <= 15 ? '2' : minP <= 35 ? '1' : '0');
        } else {
          qSep2.textContent = '';
          qVal2.textContent = '';
          if (p5 !== null && (pw === null || p5 <= pw)) {
            qLbl.textContent = '5H';
            qVal.textContent = `${p5}%`;
            qChip.setAttribute('data-warn', p5 <= 15 ? '2' : p5 <= 35 ? '1' : '0');
          } else if (pw !== null) {
            qLbl.textContent = '1W';
            qVal.textContent = `${pw}%`;
            qChip.setAttribute('data-warn', pw <= 15 ? '2' : pw <= 35 ? '1' : '0');
          } else {
            qLbl.textContent = 'Q';
            qVal.textContent = '—';
            qChip.removeAttribute('data-warn');
          }
        }

        const sp = snap?.speed || null;
        const tps = sp?.windowTps ?? sp?.tps ?? sp?.latestTps;
        spdVal.textContent = typeof tps === 'number' && tps > 0 ? tps.toFixed(1) : '—';
        ttftChip.style.display = cfg.telemetryShowTtft ? 'inline-flex' : 'none';
        ttftVal.textContent = fmtSec(sp?.ttftSeconds);

        const ct = sp?.currentTurn || null;
        const turnTok = typeof sp?.turnTokens === 'number' ? sp.turnTokens : ct?.totalTokens;
        tokVal.textContent = fmtTok(turnTok);
        tokChip.title = typeof turnTok === 'number' && ct
          ? `${tr('Turn', 'Lượt')} #${ct.turnIndex || 1}: ${Math.round(turnTok).toLocaleString()} tok (In ${fmtTok(ct.uncachedTokens)} / Cache ${fmtTok(ct.cachedTokens)} / Out ${fmtTok(ct.outputTokens)})`
          : tr('Current turn total tokens', 'Tổng token lượt này');

        const hit = sp?.cache?.latestHitRate ?? sp?.cache?.hitRate;
        cacheVal.textContent = fmtPct(hit);
        if (sp?.cache?.latestBreak) cacheChip.setAttribute('data-warn', '2');
        else cacheChip.removeAttribute('data-warn');

        const ctxPct = sp?.context && typeof sp.context.usedPct === 'number' ? Math.round(sp.context.usedPct) : null;
        if (ctxPct !== null) {
          ctxVal.textContent = `${ctxPct}%`;
          capFill.style.width = `${Math.max(0, Math.min(100, ctxPct))}%`;
          ctxChip.setAttribute('data-warn', ctxPct >= 90 ? '2' : ctxPct >= 80 ? '1' : '0');
          vialTarget = ctxPct / 100;
        } else {
          ctxVal.textContent = '—';
          capFill.style.width = '0%';
          ctxChip.removeAttribute('data-warn');
        }

        if (isOpen) {
          renderPopover();
          scheduleReposition();
          nudgeVial(vialTarget, 0.25);
        }

        // Broadcast lightweight event for Context Guard (Ch24) — zero extra polling
        try {
          const detail = {
            cascadeId: resolveCascadeId(footerEl),
            streaming,
            context: sp?.context || null,
            tps: typeof tps === 'number' ? tps : null,
            ttftSeconds: sp?.ttftSeconds ?? null,
            turnTokens: typeof turnTok === 'number' ? turnTok : null,
          };
          window.dispatchEvent(new CustomEvent('agy-telemetry-update', { detail }));
        } catch (e) {}
      }

      // Mount right before the native right-hand send/mode cluster (skipping injected .agy-* buttons)
      let anchor = footerEl.lastElementChild;
      while (
        anchor
        && (anchor === host
          || anchor.classList?.contains('agy-ov-pin-btn')
          || anchor.hasAttribute?.('data-agy-owned')
          || String(anchor.className || '').startsWith('agy-'))
      ) {
        anchor = anchor.previousElementSibling;
      }
      if (anchor && anchor !== host) footerEl.insertBefore(host, anchor);
      else footerEl.appendChild(host);

      let unobsSize = null;
      const bus = root.__AGY_DOM_BUS__;
      if (bus && typeof bus.observeSize === 'function') {
        unobsSize = bus.observeSize(footerEl, (box) => {
          if (box && Number.isFinite(box.width)) updateTier(box.width);
          if (isOpen) scheduleReposition();
        });
      } else if (typeof ResizeObserver !== 'undefined') {
        const ro = new ResizeObserver((entries) => {
          const w = entries[0]?.contentRect?.width;
          if (Number.isFinite(w)) updateTier(w);
          if (isOpen) scheduleReposition();
        });
        ro.observe(footerEl);
        unobsSize = () => ro.disconnect();
      }
      const cachedBox = bus?.getCachedSize?.(footerEl);
      if (cachedBox?.width) updateTier(cachedBox.width);

      const inst = {
        footerEl,
        host,
        popHost,
        bar,
        pop,
        get isOpen() { return isOpen; },
        get lastSig() { return lastSig; },
        set lastSig(v) { lastSig = v; },
        get lastCid() { return lastCid; },
        set lastCid(v) { lastCid = v; },
        get lastStepCount() { return lastStepCount; },
        set lastStepCount(v) { lastStepCount = v; },
        get lastStepSig() { return lastStepSig; },
        set lastStepSig(v) { lastStepSig = v; },
        get wasStreaming() { return wasStreaming; },
        set wasStreaming(v) { wasStreaming = Boolean(v); },
        setOpen,
        unpin() { pinned = false; setOpen(false); },
        updateTier,
        applyThemeVars() {
          applyHostThemeVars(host);
          applyHostThemeVars(popHost);
        },
        syncVialToggle() {
          vialCanvas.setAttribute('data-on', cfg.telemetryVialMode === 'vial' ? '1' : '0');
          vialToggleBtn.textContent = cfg.telemetryVialMode === 'vial' ? 'Bar' : 'Vial';
        },
        renderChips,
        renderPopover,
        dispose() {
          clearHoverTimer();
          pinned = false;
          hoveringHost = false;
          hoveringPop = false;
          setOpen(false);
          if (unobsSize) { try { unobsSize(); } catch (e) {} }
          try { popHost.remove(); } catch (e) {}
          try { host.remove(); } catch (e) {}
        },
      };

      renderChips({ groups: sharedGroups, speed: null, connection: 'cache' });
      instances.set(footerEl, inst);
      return inst;
    }

    async function pollInstance(inst, forceQuota) {
      if (disposed || !inst || inst.footerEl.isConnected === false) return;
      const proxy = root.__AGY_LS_PROXY__;
      const rpc = root.__AGY_RPC_CALL__;
      const cid = resolveCascadeId(inst.footerEl);
      if (cid !== inst.lastCid) {
        inst.lastCid = cid;
        inst.lastStepCount = -1;
        inst.lastStepSig = '';
        inst.lastSig = '';
      }
      const now = Date.now();
      const quotaIntervalMs = Math.max(30, Number(cfg.quotaSyncSeconds) || 60) * 1000;
      let wantQuota = Boolean(forceQuota) || (now - lastQuotaFetchAt >= quotaIntervalMs) || !sharedGroups.length;

      let quotaSummary = null;
      let userStatus = null;
      let trajResp = null;

      if (typeof proxy === 'function') {
        if (wantQuota) {
          let allowForce = false;
          if (forceQuota && typeof rpc === 'function') {
            try {
              const gate = await rpc('agyTelemetryCall', { action: 'canForceQuota', consume: true }, 2000);
              allowForce = Boolean(gate?.allowed);
            } catch (e) {}
          }
          try {
            const qRes = await proxy('RetrieveUserQuotaSummary', { forceRefresh: allowForce });
            if (qRes?.ok && qRes.data) quotaSummary = qRes.data;
          } catch (e) {}
          if (!quotaSummary?.response?.groups?.length) {
            try {
              const uRes = await proxy('GetUserStatus', {});
              if (uRes?.ok && uRes.data) userStatus = uRes.data;
            } catch (e) {}
          }
          if (quotaSummary || userStatus) lastQuotaFetchAt = now;
        }

        if (cid) {
          try {
            const tRes = await proxy('GetCascadeTrajectory', {
              cascadeId: cid,
              lastStepCount: inst.lastStepCount,
              lastStepSig: inst.lastStepSig,
            });
            if (tRes?.ok && tRes.data) {
              trajResp = tRes.data;
              if (typeof tRes.data.numTotalSteps === 'number') inst.lastStepCount = tRes.data.numTotalSteps;
              if (typeof tRes.data.lastStepSig === 'string') inst.lastStepSig = tRes.data.lastStepSig;
            }
          } catch (e) {}
        }
      }

      if (typeof rpc === 'function' && (quotaSummary || userStatus || trajResp)) {
        try {
          const res = await rpc('agyTelemetryCall', {
            action: 'compute',
            conversationId: cid,
            connection: 'renderer-proxy',
            lastSig: inst.lastSig,
            force: Boolean(forceQuota),
            quotaSummary,
            userStatus,
            trajectoryResponse: trajResp,
          }, 4000);
          if (disposed) return;
          if (res?.ok) {
            if (typeof res.sig === 'string') inst.lastSig = res.sig;
            if (res.unchanged) {
              // Still refresh live streaming dot without re-rendering full snapshot
              const stNow = isElementStreaming(inst.footerEl);
              inst.wasStreaming = stNow;
              inst.bar.setAttribute('data-streaming', stNow ? '1' : '0');
              return;
            }
            if (Array.isArray(res.groups) && res.groups.length) {
              sharedGroups = res.groups;
              sharedQuotaUpdatedAt = res.quotaUpdatedAt || now;
            }
            inst.renderChips(res);
            return;
          }
        } catch (e) {}
      }

      // Fallback: keep legacy quota cache synchronized on chips
      const leg = readLegacyQuotaGroups();
      if (leg.length) sharedGroups = leg;
      inst.renderChips({ groups: sharedGroups, speed: null, connection: 'cache' });
    }

    async function pollAll(force) {
      if (disposed || inFlight || document.hidden || !instances.size) return;
      inFlight = true;
      try {
        for (const inst of Array.from(instances.values())) {
          if (disposed) break;
          if (inst.footerEl.isConnected === false) {
            inst.dispose();
            instances.delete(inst.footerEl);
            continue;
          }
          await pollInstance(inst, force);
        }
      } finally {
        inFlight = false;
        scheduleNextPoll();
      }
    }

    function scheduleNextPoll() {
      if (disposed || pollTimer || document.hidden || !instances.size) return;
      let anyBusy = false;
      for (const inst of instances.values()) {
        if (inst.isOpen || isElementStreaming(inst.footerEl)) {
          anyBusy = true;
          break;
        }
      }
      const delay = anyBusy ? 1500 : 5500;
      pollTimer = setTimeout(() => {
        pollTimer = 0;
        pollAll(false);
      }, delay);
    }

    function schedulePoll(ms) {
      if (disposed || document.hidden) return;
      if (pollTimer) { clearTimeout(pollTimer); pollTimer = 0; }
      pollTimer = setTimeout(() => {
        pollTimer = 0;
        pollAll(false);
      }, Math.max(40, ms || 120));
    }

    function reconcileFooters() {
      if (disposed) return;
      let wakePoll = false;
      for (const [el, inst] of Array.from(instances.entries())) {
        if (!el || el.isConnected === false || !cfg.telemetryBar) {
          inst.dispose();
          instances.delete(el);
          continue;
        }
        const stNow = isElementStreaming(el);
        if (stNow !== inst.wasStreaming) {
          inst.wasStreaming = stNow;
          inst.bar.setAttribute('data-streaming', stNow ? '1' : '0');
          wakePoll = true;
        }
      }
      if (!cfg.telemetryBar) return;

      const footers = document.querySelectorAll(FOOTER_SEL);
      let added = false;
      for (let i = 0; i < footers.length; i++) {
        const ft = footers[i];
        if (!ft || ft.closest?.(HOME_SEL) || ft.closest?.('aside, [data-testid="sidebar-split"] > :first-child')) continue;
        if (!instances.has(ft)) {
          mountForFooter(ft);
          added = true;
        }
      }
      if (added || wakePoll) schedulePoll(wakePoll ? 80 : 150);
    }

    function scheduleScan() {
      if (disposed || scanTimer) return;
      scanTimer = setTimeout(() => {
        scanTimer = 0;
        reconcileFooters();
      }, 120);
    }

    document.addEventListener('click', (ev) => {
      for (const inst of instances.values()) {
        if (!inst.isOpen) continue;
        const path = typeof ev.composedPath === 'function' ? ev.composedPath() : [ev.target];
        if (
          !path.includes(inst.host)
          && !path.includes(inst.popHost)
          && !inst.popHost.contains?.(ev.target)
        ) {
          inst.unpin();
        }
      }
    }, { signal: ac.signal });

    window.addEventListener('keydown', (ev) => {
      if (ev.key === 'Escape') {
        for (const inst of instances.values()) if (inst.isOpen) inst.unpin();
      }
    }, { signal: ac.signal });

    window.addEventListener('storage', (ev) => {
      if (ev.key === 'agy_quota_cache_v1') {
        sharedGroups = readLegacyQuotaGroups();
        for (const inst of instances.values()) {
          inst.renderChips({ groups: sharedGroups, speed: null, connection: 'cache' });
        }
      }
    }, { signal: ac.signal });

    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        if (pollTimer) { clearTimeout(pollTimer); pollTimer = 0; }
      } else {
        schedulePoll(200);
      }
    }, { signal: ac.signal });

    function applyConfig(next) {
      if (disposed || !next || typeof next !== 'object') return;
      if (next.telemetryBar === false) {
        if (root.__AGY_CHANNELS__?.teardown) root.__AGY_CHANNELS__.teardown('telemetryBar');
        else dispose();
        return;
      }
      const modeChanged = typeof next.telemetryQuotaMode === 'string' && next.telemetryQuotaMode !== cfg.telemetryQuotaMode;
      const langChanged = typeof next.language === 'string' && next.language !== cfg.language;
      Object.assign(cfg, {
        telemetryBar: next.telemetryBar !== false,
        telemetryQuotaMode: next.telemetryQuotaMode || cfg.telemetryQuotaMode,
        telemetryShowTtft: typeof next.telemetryShowTtft === 'boolean' ? next.telemetryShowTtft : cfg.telemetryShowTtft,
        telemetryVialMode: next.telemetryVialMode || cfg.telemetryVialMode,
        quotaSyncSeconds: typeof next.quotaSyncSeconds === 'number' ? next.quotaSyncSeconds : cfg.quotaSyncSeconds,
        performanceMode: next.performanceMode || cfg.performanceMode,
        themePrimary: next.themePrimary || cfg.themePrimary,
        themeIsLight: typeof next.themeIsLight === 'boolean' ? next.themeIsLight : cfg.themeIsLight,
        language: next.language === 'vi' ? 'vi' : (next.language === 'en' ? 'en' : cfg.language),
      });
      for (const inst of instances.values()) {
        inst.applyThemeVars();
        inst.syncVialToggle();
        if (langChanged && typeof inst.renderPopover === 'function') inst.renderPopover();
        if (modeChanged) inst.updateTier(); // 0 getBoundingClientRect reads!
      }
      reconcileFooters();
    }

    function dispose() {
      if (disposed) return;
      disposed = true;
      ac.abort();
      if (scanTimer) { clearTimeout(scanTimer); scanTimer = 0; }
      if (pollTimer) { clearTimeout(pollTimer); pollTimer = 0; }
      if (unsubBus) { try { unsubBus(); } catch (e) {} unsubBus = null; }
      if (fallbackMo) { fallbackMo.disconnect(); fallbackMo = null; }
      for (const inst of Array.from(instances.values())) inst.dispose();
      instances.clear();
    }

    const bus = root.__AGY_DOM_BUS__;
    if (bus && typeof bus.subscribe === 'function') {
      unsubBus = bus.subscribe('telemetryBar', scheduleScan, { priority: 'low', throttleMs: 140, ignoreEditor: true, ignoreSidePanel: true });
    } else if (typeof MutationObserver !== 'undefined' && document.body) {
      fallbackMo = new MutationObserver(scheduleScan);
      fallbackMo.observe(document.body, { childList: true, subtree: true });
    }

    // Remove any orphaned telemetry portal hosts from an interrupted prior run
    try {
      const stalePortals = document.querySelectorAll(`.${POP_HOST_CLASS}`);
      for (let i = 0; i < stalePortals.length; i++) stalePortals[i]?.remove?.();
    } catch (e) {}

    const initCfg = root.__AGY_CHANNELS__?.getContext?.() || (typeof agyChannelConfig === 'object' ? agyChannelConfig : {});
    applyConfig(initCfg);

    return {
      applyConfig,
      dispose,
      _reconcile: reconcileFooters,
      _computeTier: computeTierTokens,
      _computePopoverPosition: computePopoverPosition,
    };
  }

  if (root.__AGY_CHANNELS__?.register) {
    root.__AGY_CHANNELS__.register('telemetryBar', createTelemetryBarController);
  } else {
    createTelemetryBarController();
  }
})(typeof window !== 'undefined' ? window : globalThis);
