/* Antigravity Pure-Rust Theme Engine — Reasoning Effort Slider v2 (Obsidian Prism 1:1 Style, React Fiber + Base UI 2.38+, MIT) */
(function (root) {
  'use strict';
  if (!root || typeof document === 'undefined') return;

  const STYLE_ID = 'ag-codex-effort-slider-styles', MEM_KEY = 'agy_effort_model_map_v1', READY_ATTR = 'data-ces-slider-ready';
  const SUBMENU_OPEN_ATTR = 'data-ces-submenu-open', SHELL_ATTR = 'data-ces-panel-shell', SECTION_ATTR = 'data-agy-eff-section';
  const EG_ITEM_ATTR = 'data-ces-effort-group-item', SEL_ATTR = 'data-ces-model-selected';
  const IGNORED_EFF_SEL = '[data-side-panel-body="true"], [data-testid="conversation-view"], [data-agy-owned="1"], .monaco-editor, .xterm';
  const EFF_ROW_SEL = '[data-testid="model-selector-effort-group"], [data-testid="model-selector-effort-group-row"]';
  const KNOB_RADIUS = 14, SNAP_MS = 75, OVERRIDE_TTL_MS = 500, CLAUDE_SWEEP_MS = 1600, PARTICLE_COUNT = 22, MAX_SPEED_FACTOR = 2;

  const clamp01 = (v) => { const n = Number(v); return !Number.isFinite(n) || n <= 0 ? 0 : n >= 1 ? 1 : n; };
  const pctFromIndex = (i, count) => (count <= 1 ? 0 : Math.max(0, Math.min(count - 1, Math.round(i))) / (count - 1));
  const indexFromPct = (p, count) => (count <= 1 ? 0 : Math.max(0, Math.min(count - 1, Math.round(clamp01(p) * (count - 1)))));
  const knobOffsetOf = (pct) => `calc(${KNOB_RADIUS}px + (100% - ${KNOB_RADIUS * 2}px) * ${clamp01(pct)})`;

  function detentTargetIndex(currentIndex, ptrPct, count) {
    const p = clamp01(ptrPct);
    if (count <= 1) return 0;
    if (typeof currentIndex !== 'number' || currentIndex < 0 || currentIndex >= count) return indexFromPct(p, count);
    const step = 1 / (count - 1); let idx = currentIndex;
    if (p >= idx * step) { while (idx < count - 1 && p >= (idx + 1 / 3) * step - 1e-9) idx += 1; }
    else { while (idx > 0 && p <= (idx - 1 / 3) * step + 1e-9) idx -= 1; }
    return idx;
  }

  const starHash01 = (index, salt) => ((((index + 1) * (salt || 1) * 2654435761) % 4294967296 >>> 8) % 1000) / 1000;
  const PARTICLES = (() => {
    const out = [], order = [], slots = [10, 21, 1, 8, 19, 6, 17, 4, 15, 2, 13, 20, 0, 11, 18, 9, 16, 7, 14, 5, 12, 3];
    for (let i = 0; i < PARTICLE_COUNT; i++) {
      out.push({ id: i, y: 0, phase: ((i + 1) * 0.6180339887498949) % 1, brightness: Math.round((0.5 + 0.5 * starHash01(i, 61)) * 1000) / 1000 });
      order.push(i);
    }
    order.sort((a, b) => out[a].phase - out[b].phase);
    for (let r = 0; r < PARTICLE_COUNT; r++) out[order[r]].y = Math.round((8 + (slots[r] / (PARTICLE_COUNT - 1)) * 84) * 100) / 100;
    return Object.freeze(out);
  })();

  function isOffLevel(text) {
    const raw = text ? (typeof text === 'object' ? (text.effort || text.label || '') : text) : '';
    return /^(?:off|none|disabled|0)$/.test(String(raw).trim().toLowerCase());
  }
  function energyStopsFor(levels) {
    const n = Array.isArray(levels) ? levels.length : 0;
    if (n <= 1) return { start: 0, end: 0.5, hasOffFirst: false };
    const hasOffFirst = isOffLevel(levels[0]), start = hasOffFirst ? 1 / (n - 1) : 0;
    return { start, end: (start + 1) / 2, hasOffFirst };
  }
  const energyForPct = (pct, start) => { const p = clamp01(pct); return p <= start || start >= 1 ? 0 : clamp01((p - start) / (1 - start)); };
  const speedFor = (pct, start) => Math.min(MAX_SPEED_FACTOR, Math.max(0.35, 2 * energyForPct(pct, start)));
  const starDurationFor = (idx, speedFactor) => ((1.5 * MAX_SPEED_FACTOR) / Math.min(MAX_SPEED_FACTOR, Math.max(0.35, speedFactor || MAX_SPEED_FACTOR))) * (0.92 + 0.16 * starHash01(idx, 29));
  const starDelayFor = (idx, duration) => -(((PARTICLES[idx]?.phase || 0) + starHash01(idx, 53) * 0.03) % 1) * duration;

  function mixHex(hexA, hexB, t) {
    const k = clamp01(t), na = parseInt(hexA.slice(1), 16), nb = parseInt(hexB.slice(1), 16);
    const ch = (s) => Math.round(((na >> s) & 255) + (((nb >> s) & 255) - ((na >> s) & 255)) * k);
    return '#' + ((1 << 24) | (ch(16) << 16) | (ch(8) << 8) | ch(0)).toString(16).slice(1);
  }
  function fillColorFor(pct, start, end, isClaude) {
    const p = clamp01(pct), tp = isClaude ? ['#71717a', '#a78bfa', '#704ea2'] : ['#4d93f8', '#9333ea', '#4c1d95'];
    if (p <= start + 1e-6) return tp[0];
    if (p <= end + 1e-6) return mixHex(tp[0], tp[1], (p - start) / Math.max(1e-6, end - start));
    return mixHex(tp[1], tp[2], (p - end) / Math.max(1e-6, 1 - end));
  }

  function fillBackgroundFor(pct, start, end, isClaude) {
    const p = clamp01(pct);
    if (isClaude) return p <= 0.05 ? 'rgba(142, 118, 192, 0.15)' : `linear-gradient(90deg, rgba(142, 118, 192, 0.25) 0%, ${fillColorFor(p, start, end, true)} 100%)`;
    if (p <= start + 1e-6) return '#4d93f8';
    const ec = fillColorFor(p, start, end, false), sb = start > 0 ? Math.round((start / p) * 100) : 0;
    const pre = `linear-gradient(90deg, #4d93f8 0%,${sb > 0 ? ` #4d93f8 ${sb}%,` : ''}`;
    return p <= end + 1e-6 ? `${pre} ${ec} 100%)` : `${pre} #9333ea ${Math.round((end / p) * 100)}%, ${ec} 100%)`;
  }
  function valueColorFor(label, index, count, isMax, hasOffFirst, isClaude) {
    if (isOffLevel(label) || count <= 1) return '';
    const lo = isClaude ? '#94a3b8' : '#4d93f8', hi = isClaude ? '#c4b5fd' : '#8b5cf6', first = hasOffFirst ? 1 : 0;
    if (isMax || index === count - 1) return hi;
    if (index <= first) return lo;
    if (isClaude && count === 3 && index === 1) return '#a78bfa';
    return mixHex(lo, hi, clamp01((index - first) / Math.max(1, count - 1 - first)));
  }
  function hash01(a, b, c) { let h = ((a | 0) * 374761393 + (b | 0) * 668265263 + (c | 0) * 1274126177); h = (h ^ (h >>> 13)) * 1274126177; return (((h ^ (h >>> 16)) >>> 0) % 100000) / 100000; }
  const DITHER_WAVES = Array.from({ length: 6 }, (_, r) => {
    const w1 = 3 + ((hash01(0, r, 47) * 5) | 0), s1 = (5 + 10 * hash01(0, r, 43)) / 6.2831853, w2 = 2 + ((hash01(0, r, 61) * 4) | 0);
    return [w1, s1, hash01(0, r, 53), w2, s1 * (w2 / w1), hash01(0, r, 71)];
  });
  function valueNoise(col, row, timeSec) {
    const tt = timeSec * 1.5 + hash01(col, row, 5) * 17, step = Math.floor(tt), f = tt - step;
    return hash01(col, row, (step % 997) + 55) + (hash01(col, row, ((step + 1) % 997) + 55) - hash01(col, row, (step % 997) + 55)) * (f * f * (3 - 2 * f));
  }
  function paintClaudeDither(ctx, w, h, progress, timeSec, intensity) {
    const strength = clamp01(intensity);
    ctx.clearRect(0, 0, w, h);
    if (strength <= 0 || w <= 0 || h <= 0) return;
    const keepRatio = strength >= 1 ? 1 : 0.25 + 0.75 * strength, alphaMul = 0.45 + 0.55 * strength, k = 1 - progress;
    const s1 = clamp01(k - 0.08), s2 = Math.max(s1, clamp01(k + 0.18)), wash = ctx.createLinearGradient(0, 0, w, 0);
    wash.addColorStop(0, 'rgba(112,78,162,0)'); wash.addColorStop(s1, 'rgba(112,78,162,0)');
    wash.addColorStop(s2, 'rgba(118,84,169,0.3)'); wash.addColorStop(1, 'rgba(116,84,170,0.75)');
    ctx.globalAlpha = strength; ctx.fillStyle = wash; ctx.fillRect(0, 0, w, h);
    const cell = h / 6, cols = Math.ceil(w / cell), size = cell * 0.72;
    for (let col = 0; col < cols; col++) {
      const x = col * cell, t = clamp01(x / Math.max(1, w)), fade = clamp01((t - 0.02) / 0.48);
      for (let row = 0; row < 6; row++) {
        if (keepRatio < 1 && hash01(col, row, 101) > keepRatio) continue;
        const base = clamp01((0.92 + 0.08 * t) * (0.25 + 0.75 * hash01(col, row, 7))) * alphaMul;
        const edgeJit = (hash01(col, row, 31) - 0.5) * 0.05;
        if (base < 0.05 || t < k + edgeJit) continue;
        const appear = 0.35 + 0.65 * clamp01((t - k - edgeJit) / 0.04), rw = DITHER_WAVES[row];
        let u1 = (t * rw[0] + timeSec * rw[1] + rw[2]) % 1; if (u1 < 0) u1 += 1;
        let u2 = (t * rw[3] + timeSec * rw[4] + rw[5]) % 1; if (u2 < 0) u2 += 1;
        const pulse = Math.max(Math.pow(1 - u1, 2.6 + 3.4 * hash01(col, row, 17)), Math.pow(1 - u2, 3.4) * (0.55 + 0.45 * hash01(col, row, 19))) * 0.85;
        let wAmt = clamp01(pulse * (0.35 + 0.65 * t)) * (0.55 + 0.45 * hash01(col, row, 71));
        if (progress < 0.999) wAmt = Math.max(wAmt, clamp01(1 - (t - k) / 0.16) * (0.55 + 0.45 * hash01(col, row, 73)));
        const flick = valueNoise(col, row, timeSec), vis = clamp01((t - 0.2) / 0.18);
        const gridAlpha = clamp01(base * (0.04 + 0.96 * vis + 0.06 * clamp01((flick - 0.5) / 0.5) * (1 - vis)) * (0.6 + 0.4 * clamp01((flick - (1 - fade) * 0.5) / 0.3)) * appear * 1.15 * (0.9 + 0.1 * hash01(col, row, 29)));
        if (gridAlpha < 0.008) continue;
        const y = row * cell;
        ctx.globalAlpha = Math.min(1, gridAlpha * 0.55); ctx.fillStyle = 'rgb(208,192,246)'; ctx.fillRect(x + 0.5, y + 0.5, size, size);
        if (wAmt > 0.03) { ctx.globalAlpha = Math.min(1, (gridAlpha / alphaMul) * (0.1 + 0.72 * wAmt)); ctx.fillStyle = 'rgb(220,204,255)'; ctx.fillRect(x + 0.5, y + 0.5, size, size); }
      }
    }
    ctx.globalAlpha = 1;
  }

  const isReducedMotion = () => { try { return Boolean(typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches); } catch (e) { return false; } };
  // Exact Obsidian Prism SLIDER_CSS (1:1 visual parity, zero live blur glass)
  const SLIDER_CSS = '@keyframes ces-sweep{0%{transform:translateX(100%)}100%{transform:translateX(-100%)}}@keyframes ces-star-sweep{0%{transform:translate3d(0,0,0);opacity:0}6%,94%{opacity:1}100%{transform:translate3d(-100%,0,0);opacity:0}}@keyframes ces-claude-rise{0%{transform:translateY(20%) scale(.98);opacity:.15}60%{opacity:1}85%{transform:translateY(-2%) scale(1.01)}100%{transform:none;opacity:1}}@keyframes ces-glow-flash{0%{opacity:.95;transform:translate(-50%,-50%) scale(.65)}25%{opacity:1;transform:translate(-50%,-50%) scale(1.18)}100%{opacity:0;transform:translate(-50%,-50%) scale(1.55)}}@keyframes ces-text-bloom{0%{opacity:.85;transform:scale(.92)}30%{opacity:1;transform:scale(1.12)}100%{opacity:0;transform:scale(1.24)}}'
    + '.ces-inline,.ces-root,.ces-track,.ces-ag-section,.ces-ag-effort-row{box-sizing:border-box}.ces-inline,.ces-root,.ces-ag-section{user-select:none!important;-webkit-user-select:none!important;-webkit-tap-highlight-color:transparent!important}.ces-inline{width:100%;padding-top:6px}.ces-root{position:relative;width:100%;outline:none!important;box-shadow:none!important}'
    + '.ces-track{position:relative;width:100%;height:28px;border-radius:999px;background:rgba(128,128,145,.18);box-shadow:inset 0 1px 2px rgba(0,0,0,.24),inset 0 0 0 1px rgba(255,255,255,.06);cursor:pointer;touch-action:none;transition:opacity .15s,box-shadow .2s}.ces-root[data-energy="1"] .ces-track{box-shadow:0 0 calc(var(--ces-energy,0) * 16px) rgba(168,85,247,.5),inset 0 1px 2px rgba(0,0,0,.24)}.ces-root[data-energy="0"] .ces-star,.ces-root[data-energy="0"] .ces-energy__sweep{animation-play-state:paused}.ces-track.is-locked{opacity:.45;cursor:not-allowed;filter:saturate(.25)}'
    + '.ces-fill,.ces-energy,.ces-stars{position:absolute;top:0;left:0;bottom:0;width:var(--ces-fill,14px);border-radius:14px 0 0 14px;pointer-events:none}.ces-fill{background:var(--ces-fill-bg,#4d93f8);overflow:hidden}.ces-energy{overflow:hidden;opacity:var(--ces-energy,0);transition:opacity .2s;background:linear-gradient(90deg,#3b1178,#6d28d9 30%,#9333ea 62%,#c084fc)}.ces-energy__sweep{position:absolute;inset:0;background:linear-gradient(100deg,transparent 18%,rgba(255,255,255,.3) 50%,transparent 82%);transform:translateX(100%);animation:ces-sweep 2.4s linear infinite;pointer-events:none}'
    + '.ces-stars{opacity:var(--ces-star-opacity,0);transition:opacity .2s;overflow:hidden}.ces-star{position:absolute;left:0;right:0;height:3px;margin-top:-1.5px;pointer-events:none;animation:ces-star-sweep linear infinite}.ces-star__dot{position:absolute;left:100%;top:0;width:3px;height:3px;margin-left:-1.5px;border-radius:50%;background:#f5f3ff;box-shadow:0 0 5px rgba(216,180,254,.95);opacity:var(--ces-b,1);transform:scale(var(--ces-b,1))}'
    + '.ces-ticks{position:absolute;inset:0;pointer-events:none}.ces-tick{position:absolute;top:50%;width:3px;height:3px;margin:-1.5px 0 0 -1.5px;border-radius:50%;background:rgba(255,255,255,.28);pointer-events:none;transition:background-color .12s}.ces-tick.is-on{background:rgba(255,255,255,.65)}'
    + '.ces-knob{position:absolute;top:50%;left:var(--ces-fill,14px);width:28px;height:28px;margin:-14px 0 0 -14px;border-radius:50%;background:#fff;box-shadow:0 1px 5px rgba(0,0,0,.34),0 0 0 .5px rgba(0,0,0,.06);pointer-events:none}.ces-root[data-ces-dragging="1"] .ces-knob{will-change:transform}.ces-root[data-theme="claude"] .ces-stars,.ces-root[data-theme="claude"] .ces-energy{display:none!important}.ces-root[data-theme="claude"] .ces-track{background:rgba(128,128,145,.16);box-shadow:inset 0 1px 2px rgba(0,0,0,.22),inset 0 0 0 1px rgba(255,255,255,.08)}.ces-root[data-theme="claude"][data-energy="1"] .ces-track{box-shadow:0 0 16px rgba(167,139,250,.45),inset 0 1px 2px rgba(0,0,0,.22)}'
    + '.ces-root[data-theme="claude"] .ces-knob{width:24px;height:30px;margin:-15px 0 0 -12px;border-radius:7px;box-shadow:0 2px 6px rgba(0,0,0,.4),0 0 0 .5px rgba(0,0,0,.12);display:flex;align-items:center;justify-content:center}.ces-knob-notch{display:none;width:2px;height:10px;border-radius:999px;background:rgba(0,0,0,.28)}.ces-root[data-theme="claude"] .ces-knob-notch{display:block}.ces-claude-canvas{position:absolute;left:0;top:0;border-radius:14px 0 0 14px;display:none;pointer-events:none}.ces-root[data-theme="claude"][data-energy="1"] .ces-claude-canvas{display:block}'
    + 'html [data-ces-panel-shell="1"]{width:min(368px,calc(100vw - 24px))!important;min-width:min(368px,calc(100vw - 24px))!important;max-width:min(368px,calc(100vw - 24px))!important;box-sizing:border-box!important;overflow-x:visible!important}[data-testid="model-selector-panel"].ces-ag-panel-enhanced{width:min(368px,calc(100vw - 24px))!important;min-width:min(368px,calc(100vw - 24px))!important;max-width:min(368px,calc(100vw - 24px))!important;box-sizing:border-box!important;overflow-x:hidden!important;max-height:26rem!important}html [data-ces-panel-shell="1"] [data-testid="model-selector-panel"].ces-ag-panel-enhanced{width:100%!important;min-width:0!important;max-width:100%!important}[data-testid="model-selector-panel"] [role="menuitem"]{max-width:100%;min-width:0;box-sizing:border-box}'
    + '.ces-ag-section,.ces-ag-effort-row,.ces-track{outline:none!important}.ces-ag-section,.ces-ag-effort-row{display:flex;flex-direction:column;width:100%;max-width:100%;min-width:0}.ces-ag-section{flex-shrink:0}.ces-ag-effort-row{padding:6px 8px 8px;border-radius:6px;transition:box-shadow .2s,background-color .2s}.ces-ag-effort-row:hover{background:rgba(128,128,145,.08)}.ces-ag-effort-row[data-ces-max="true"]{box-shadow:inset 0 0 0 1px rgba(139,92,246,.42),0 0 14px -4px rgba(139,92,246,.45)!important;background:rgba(139,92,246,.06)}'
    + '.ces-ag-effort-head{display:flex;align-items:center;justify-content:space-between;gap:8px;width:100%;min-height:18px;padding:1px 2px;font-size:12px;line-height:16px;overflow-y:clip;overflow-clip-margin:10px}.ces-ag-effort-title{display:inline-flex;align-items:center;gap:6px;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:inherit;font-weight:500;opacity:.9}.ces-ag-effort-value{position:relative;z-index:1;display:inline-block;flex-shrink:0;white-space:nowrap;text-align:right;font-size:12px;font-weight:600;transition:color .15s}.ces-ag-effort-value.ces-text-rise{animation:ces-claude-rise .24s cubic-bezier(.2,.85,.25,1)}'
    + '.ces-ag-effort-value::before,.ces-ag-effort-value::after{content:"";position:absolute;border-radius:999px;pointer-events:none;opacity:0;z-index:-1}.ces-ag-effort-value::before{inset:-4px -8px;background:radial-gradient(ellipse,rgba(255,255,255,.45),var(--ces-glow-color,rgba(192,132,252,.55)) 48%,transparent 76%)}.ces-ag-effort-value::after{top:50%;left:50%;width:74px;height:26px;transform:translate(-50%,-50%) scale(.6);background:radial-gradient(ellipse,var(--ces-glow-color,rgba(168,85,247,.85)),var(--ces-glow-color,rgba(168,85,247,.45)) 45%,transparent 75%);filter:blur(8px)}.ces-ag-effort-value.is-glowing::before{animation:ces-text-bloom .4s cubic-bezier(.16,1,.3,1) forwards}.ces-ag-effort-value.is-glowing::after{animation:ces-glow-flash .4s cubic-bezier(.16,1,.3,1) forwards}'
    + 'html[data-ces-slider-ready="1"] [role="menuitem"][data-ces-effort-group-item="1"]:not([data-disabled]):hover{background:var(--secondary,rgba(128,128,145,.12));color:var(--foreground,inherit)}[role="menuitem"][data-ces-model-selected="true"]{background:rgba(128,128,145,.14)}@media (prefers-reduced-motion:reduce){.ces-star,.ces-energy__sweep,.ces-fill,.ces-energy,.ces-stars,.ces-knob,.ces-ag-effort-value.ces-text-rise,.ces-ag-effort-value.is-glowing::before,.ces-ag-effort-value.is-glowing::after{animation:none!important;transition:none!important}}';

  function mk(tag, cls, part, parent) {
    const el = document.createElement(tag);
    if (cls) el.className = cls; if (part) el.setAttribute('data-ces-part', part); if (parent) parent.appendChild(el);
    return el;
  }
  function findPanelShell(panel) {
    for (let cur = panel?.parentElement, depth = 0; cur && cur !== document.body && depth < 4; depth++, cur = cur.parentElement) {
      if (cur.classList?.contains('agy-overlay') || cur.getAttribute?.('role') === 'dialog' || cur.hasAttribute?.('data-base-ui-portal')) return cur;
      const cs = typeof getComputedStyle === 'function' ? getComputedStyle(cur) : null;
      if (cs && ((cs.borderWidth && cs.borderWidth !== '0px') || (cs.backgroundColor && cs.backgroundColor !== 'rgba(0, 0, 0, 0)' && cs.backgroundColor !== 'transparent'))) return cur;
    }
    return null;
  }

  const rowModelBase = (F, el) => { const raw = el.getAttribute('data-model-base') || (el.textContent || '').trim(); return F.parseModelLabel(raw)?.base || raw; };
  const clearTriggerTint = (sp, clearPart) => { sp.style.color = ''; sp.style.opacity = ''; sp.style.fontWeight = ''; if (clearPart) sp.removeAttribute('data-ces-part'); };
  function syncTriggerTint(triggerEl, profile) {
    if (!triggerEl || !profile) return;
    const count = profile.levels.length, idx = profile.currentIndex, stops = energyStopsFor(profile.levels);
    const isMax = !profile.locked && count > 1 && idx === count - 1 && !isOffLevel(profile.currentLabel);
    const col = profile.locked ? '' : valueColorFor(profile.currentLabel, idx, count, isMax, stops.hasOffFirst, profile.isClaude);
    const sp = triggerEl.querySelector?.('span.opacity-70, [data-ces-part="trigger-effort"]');
    if (!sp) return;
    if (col) {
      sp.setAttribute('data-ces-part', 'trigger-effort');
      if (sp.style.color !== col) sp.style.color = col;
      if (sp.style.opacity !== '1') sp.style.opacity = '1';
      if (sp.style.fontWeight !== '600') sp.style.fontWeight = '600';
    } else if (sp.getAttribute('data-ces-part') === 'trigger-effort') clearTriggerTint(sp, false);
  }

  function createPopupMount(panel, ctx, triggerEl, F, mem, recordMemory, syncPanelRows) {
    const section = mk('div', 'ces-ag-section', 'ag-section');
    section.setAttribute('data-agy-owned', '1'); section.setAttribute(SECTION_ATTR, '1');
    const stopEv = (ev) => ev?.stopPropagation?.();
    for (const t of ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click']) section.addEventListener(t, stopEv);
    const sep = mk('div', 'h-px bg-border my-1 -mx-1', null, section);
    sep.setAttribute('role', 'separator'); sep.setAttribute('aria-orientation', 'horizontal');
    const row = mk('div', 'ces-ag-effort-row text-foreground', null, section); row.setAttribute('data-ces-effort-row', 'true');
    const head = mk('div', 'ces-ag-effort-head', null, row);
    mk('span', 'ces-ag-effort-title', null, head).textContent = 'Reasoning Effort';
    const valueEl = mk('span', 'ces-ag-effort-value', 'value', head);
    const rootEl = mk('div', 'ces-root', null, mk('div', 'ces-inline', 'host', row));
    rootEl.setAttribute('role', 'slider'); rootEl.setAttribute('aria-label', 'Reasoning Effort'); rootEl.tabIndex = 0;
    const trackEl = mk('div', 'ces-track', 'track', rootEl), fillEl = mk('div', 'ces-fill', 'fill', trackEl);
    const claudeCanvasEl = mk('canvas', 'ces-claude-canvas', 'claude-canvas', fillEl);
    claudeCanvasEl.width = 280; claudeCanvasEl.height = 28;
    const energyEl = mk('div', 'ces-energy', 'energy', trackEl), starsEl = mk('div', 'ces-stars', 'stars', trackEl);
    mk('div', 'ces-energy__sweep', 'sweep', energyEl);
    const starNodes = PARTICLES.map((p) => {
      const starEl = mk('span', 'ces-star', 'star', starsEl), baseDur = starDurationFor(p.id, 1);
      starEl.style.top = p.y + '%'; starEl.style.display = 'none';
      starEl.style.animationDuration = baseDur.toFixed(3) + 's'; starEl.style.animationDelay = starDelayFor(p.id, baseDur).toFixed(3) + 's';
      mk('span', 'ces-star__dot', 'particle', starEl).style.setProperty('--ces-b', p.brightness.toFixed(3));
      return starEl;
    });
    const ticksEl = mk('div', 'ces-ticks', 'ticks', trackEl), knobEl = mk('div', 'ces-knob', 'knob', trackEl);
    mk('div', 'ces-knob-notch', null, knobEl);
    let destroyed = false, curProfile = null, overrideOpt = null, orchPlanOverride = null, overrideHostLabel = '', overrideUntil = 0;
    let dragging = false, buttonDown = false, dragIdx = -1, detentIdx = -1, lastCommittedIdx = -1, curPct = 0, hasVisualInit = false;
    let dragRect = null, dragW = 0, dragRafId = 0, settleRafId = 0, settleStartMs = 0, settleFromPct = 0, settleTargetPct = -1, settleTargetIdx = -1;
    let knobUsesTf = false, tickNodes = [], lastTickCount = -1, lastEnergy = -1, lastStarSpeed = 1, starRateRafId = 0;
    let lastFillCss = '', lastFillBg = '', lastShownLabel = '', riseTimer = 0, glowTimer = 0, riseRafId = 0, glowRafId = 0;
    let claudeRafId = 0, claudeTimer = 0, claudeAnimStart = 0, claudeFlowTime = 0, claudeLastTs = 0, claudeLastPaintAt = 0, claudeIntensity = 0, claudeSpeed = 0, claudeCtx = null;

    const nowMs = () => (typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now());
    const readLive = () => F.readFiberContext(panel) || F.readFiberContext(triggerEl) || ctx;
    const caf = (id) => { if (id && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(id); return 0; };

    function stopClaude(clear) {
      claudeRafId = caf(claudeRafId);
      if (claudeTimer) { clearTimeout(claudeTimer); claudeTimer = 0; }
      claudeLastPaintAt = 0;
      if (clear && claudeCtx && claudeCanvasEl.width > 0) { claudeCtx.setTransform?.(1, 0, 0, 1, 0, 0); claudeCtx.clearRect(0, 0, claudeCanvasEl.width, claudeCanvasEl.height); }
    }
    function stepClaude(ts) {
      claudeRafId = 0;
      if (destroyed || document.hidden || isReducedMotion() || !curProfile?.isClaude || curProfile.locked || claudeIntensity <= 0) { stopClaude(false); return; }
      const now = typeof ts === 'number' && ts > 0 ? ts : nowMs(), pr = clamp01((now - claudeAnimStart) / CLAUDE_SWEEP_MS), idle = !dragging && pr >= 1;
      const gap = idle ? (claudeIntensity >= 0.7 ? 32 : 50) : 15.5;
      if (claudeLastPaintAt > 0 && now - claudeLastPaintAt < gap) {
        if (idle) { if (!claudeTimer) claudeTimer = setTimeout(() => { claudeTimer = 0; startClaude(); }, Math.max(1, Math.ceil(gap - (now - claudeLastPaintAt)))); }
        else if (typeof requestAnimationFrame === 'function') claudeRafId = requestAnimationFrame(stepClaude);
        return;
      }
      claudeLastPaintAt = now; claudeFlowTime += (claudeLastTs > 0 ? Math.min(0.05, Math.max(0, (now - claudeLastTs) / 1000)) : 0) * claudeSpeed; claudeLastTs = now;
      const tW = trackEl.clientWidth || trackEl.getBoundingClientRect?.()?.width || 280, tH = trackEl.clientHeight || 28;
      const dpr = Math.max(1, Math.min(3, (typeof window !== 'undefined' && window.devicePixelRatio) || 1));
      const fw = Math.max(1, Math.round(tW)), bw = Math.max(1, Math.round(fw * dpr)), bh = Math.max(1, Math.round(tH * dpr));
      const tw = Math.max(1, Math.min(fw, Math.round(KNOB_RADIUS + (tW - KNOB_RADIUS * 2) * curPct)));
      if (claudeCanvasEl.width !== bw) claudeCanvasEl.width = bw;
      if (claudeCanvasEl.height !== bh) claudeCanvasEl.height = bh;
      if (claudeCanvasEl.style.width !== fw + 'px') claudeCanvasEl.style.width = fw + 'px';
      if (claudeCanvasEl.style.height !== tH + 'px') claudeCanvasEl.style.height = tH + 'px';
      const c = claudeCtx || (claudeCtx = claudeCanvasEl.getContext?.('2d'));
      if (c) {
        c.setTransform?.(dpr, 0, 0, dpr, 0, 0); if (tw < fw) c.clearRect(tw, 0, fw - tw + 1, tH + 1);
        c.save?.(); c.beginPath?.(); c.rect?.(0, 0, tw, tH); c.clip?.(); paintClaudeDither(c, tw, tH, pr, claudeFlowTime, claudeIntensity); c.restore?.();
      }
      if (idle) { if (!claudeTimer) claudeTimer = setTimeout(() => { claudeTimer = 0; startClaude(); }, gap); return; }
      if (typeof requestAnimationFrame === 'function') claudeRafId = requestAnimationFrame(stepClaude);
    }
    function startClaude() {
      if (destroyed || document.hidden || isReducedMotion() || claudeIntensity <= 0) { stopClaude(false); return; }
      if (dragging && claudeTimer) { clearTimeout(claudeTimer); claudeTimer = 0; }
      if (claudeRafId || claudeTimer) return;
      if (typeof requestAnimationFrame === 'function') claudeRafId = requestAnimationFrame(stepClaude); else stepClaude(nowMs());
    }

    function syncStarPlaybackRate(node, rate) {
      if (typeof node.getAnimations !== 'function') return false;
      const anims = node.getAnimations();
      if (!anims || !anims.length) return false;
      for (let j = 0; j < anims.length; j++) {
        const anim = anims[j];
        if (!anim || Math.abs((anim.playbackRate || 1) - rate) <= 0.02) continue;
        try {
          if (typeof anim.updatePlaybackRate === 'function') anim.updatePlaybackRate(rate);
          else anim.playbackRate = rate;
        } catch (err) {}
      }
      return true;
    }

    function stopSettle() { settleRafId = caf(settleRafId); settleTargetPct = -1; settleTargetIdx = -1; }

    function pulseAnim(cls, ms, isGlow) {
      if (isReducedMotion()) return;
      if (isGlow) { if (glowTimer) { clearTimeout(glowTimer); glowTimer = 0; } glowRafId = caf(glowRafId); }
      else { if (riseTimer) { clearTimeout(riseTimer); riseTimer = 0; } riseRafId = caf(riseRafId); }
      const had = Boolean(valueEl.classList?.contains?.(cls));
      if (had) valueEl.classList.remove(cls);
      const run = () => {
        if (isGlow) glowRafId = 0; else riseRafId = 0;
        if (destroyed) return;
        valueEl.classList.add(cls);
        const id = setTimeout(() => { valueEl.classList.remove(cls); if (isGlow) glowTimer = 0; else riseTimer = 0; }, ms);
        if (isGlow) glowTimer = id; else riseTimer = id;
      };
      if (had && typeof requestAnimationFrame === 'function') {
        const rid = requestAnimationFrame(run);
        if (isGlow) glowRafId = rid; else riseRafId = rid;
      } else {
        run();
      }
    }

    function renderTicks(count, p) {
      if (count <= 1) { ticksEl.style.display = 'none'; return; }
      ticksEl.style.display = '';
      if (lastTickCount !== count) {
        ticksEl.textContent = '';
        tickNodes = [];
        for (let i = 0; i < count; i++) {
          const tp = pctFromIndex(i, count);
          const tick = mk('span', 'ces-tick', 'tick', ticksEl);
          tick.style.left = knobOffsetOf(tp);
          tickNodes.push({ el: tick, pct: tp });
        }
        lastTickCount = count;
      }
      for (let i = 0; i < tickNodes.length; i++) {
        const cls = p + 1e-4 >= tickNodes[i].pct ? 'ces-tick is-on' : 'ces-tick';
        if (tickNodes[i].el.className !== cls) tickNodes[i].el.className = cls;
      }
    }

    function applyVisual(prof, effectivePct, showIdx) {
      const count = prof.levels.length, safeIdx = Math.max(0, Math.min(Math.max(0, count - 1), showIdx));
      const lv = prof.levels[safeIdx] || prof.levels[0], label = lv ? lv.label : prof.currentLabel;
      const stops = energyStopsFor(prof.levels), p = clamp01(effectivePct), theme = prof.isClaude ? 'claude' : 'codex';
      const isMax = !prof.locked && count > 1 && safeIdx === count - 1 && !isOffLevel(label);
      curPct = p; hasVisualInit = true;
      for (const [k, v] of [['data-theme', theme], ['aria-valuemin', 0], ['aria-valuemax', Math.max(0, count - 1)], ['aria-valuenow', safeIdx], ['aria-valuetext', label || ''], ['aria-disabled', prof.locked ? 'true' : 'false']]) rootEl.setAttribute(k, String(v));
      trackEl.setAttribute('data-theme', theme); trackEl.classList.toggle('is-locked', Boolean(prof.locked));
      row[isMax ? 'setAttribute' : 'removeAttribute']('data-ces-max', 'true');
      if (label && label !== lastShownLabel) { const hadPrev = Boolean(lastShownLabel); lastShownLabel = label; valueEl.textContent = label; if (hadPrev) pulseAnim('ces-text-rise', 260, false); }
      else if (!valueEl.textContent && label) valueEl.textContent = label;
      const vCol = prof.locked ? '' : valueColorFor(label, safeIdx, count, isMax, stops.hasOffFirst, prof.isClaude);
      if (valueEl.style.color !== vCol) valueEl.style.color = vCol;
      const offsetCss = knobOffsetOf(p), fillBg = fillBackgroundFor(p, stops.start, stops.end, prof.isClaude);
      if (offsetCss !== lastFillCss) { lastFillCss = offsetCss; for (const n of [trackEl, fillEl, energyEl, starsEl, knobEl]) n.style.setProperty('--ces-fill', offsetCss); }
      if (fillBg !== lastFillBg) { lastFillBg = fillBg; trackEl.style.setProperty('--ces-fill-bg', fillBg); }
      const kW = dragging ? (dragW || dragRect?.width || trackEl.clientWidth || 0) : 0;
      if (kW > 0) { if (!knobUsesTf) { knobEl.style.left = '0px'; knobUsesTf = true; } knobEl.style.transform = `translate3d(${(KNOB_RADIUS + (kW - KNOB_RADIUS * 2) * p).toFixed(2)}px,0,0)`; }
      else if (knobUsesTf) { knobEl.style.left = ''; knobEl.style.transform = ''; knobUsesTf = false; }
      const e = prof.locked || isReducedMotion() ? 0 : energyForPct(p, stops.start);
      claudeIntensity = prof.isClaude && e > 0 && count > 1 ? Math.round(Math.pow(e, 1.5) * 1000) / 1000 : 0;
      claudeSpeed = speedFor(p, stops.start) / MAX_SPEED_FACTOR;
      if (claudeIntensity > 0) { if (claudeCanvasEl.style.display !== 'block') { claudeCanvasEl.style.display = 'block'; claudeAnimStart = nowMs(); claudeLastTs = 0; } startClaude(); }
      else { if (claudeCanvasEl.style.display !== 'none') claudeCanvasEl.style.display = 'none'; stopClaude(true); }
      if (Math.abs(e - lastEnergy) > 1e-5) {
        lastEnergy = e; rootEl.setAttribute('data-energy', e > 0 ? '1' : '0');
        const eStr = String(Math.round(e * 1000) / 1000), slo = e <= 0 ? '0' : String(Math.round((0.6 + 0.4 * e) * 1000) / 1000);
        for (const n of [rootEl, trackEl, energyEl]) n.style.setProperty('--ces-energy', eStr);
        const vc = Math.round(e * PARTICLES.length), sf = speedFor(p, stops.start);
        lastStarSpeed = sf; trackEl.style.setProperty('--ces-star-opacity', slo); starsEl.style.setProperty('--ces-star-opacity', slo); starsEl.style.opacity = slo;
        let needsRateRaf = false;
        for (let i = 0; i < starNodes.length; i++) {
          const node = starNodes[i], nextDisp = i < vc ? '' : 'none', becameVisible = nextDisp === '' && node.style.display === 'none';
          if (node.style.display !== nextDisp) node.style.display = nextDisp;
          if (nextDisp === '' && !syncStarPlaybackRate(node, sf) && becameVisible) needsRateRaf = true;
        }
        if (needsRateRaf && !starRateRafId && typeof requestAnimationFrame === 'function') {
          starRateRafId = requestAnimationFrame(() => { starRateRafId = 0; if (!destroyed && lastEnergy > 0) for (const sn of starNodes) if (sn.style.display !== 'none') syncStarPlaybackRate(sn, lastStarSpeed); });
        }
      }
      renderTicks(count, p);
      if (!dragging) syncTriggerTint(triggerEl, prof);
    }
    function settleTo(prof, targetIdx, immediate, startPct) {
      const count = prof.levels.length, safeIdx = Math.max(0, Math.min(Math.max(0, count - 1), targetIdx));
      const tgtPct = prof.locked ? 0 : pctFromIndex(safeIdx, count);
      const fromPct = typeof startPct === 'number' ? clamp01(startPct) : (hasVisualInit ? curPct : tgtPct);
      if (immediate || !hasVisualInit || prof.locked || isReducedMotion() || typeof requestAnimationFrame !== 'function' || Math.abs(tgtPct - fromPct) <= 1e-4) {
        stopSettle(); applyVisual(prof, tgtPct, safeIdx); return;
      }
      if (settleRafId && Math.abs(settleTargetPct - tgtPct) <= 1e-4 && settleTargetIdx === safeIdx) return;
      stopSettle(); settleFromPct = fromPct; settleTargetPct = tgtPct; settleTargetIdx = safeIdx; settleStartMs = nowMs();
      applyVisual(prof, fromPct, safeIdx);
      const step = (ts) => {
        settleRafId = 0; if (destroyed || dragging || !curProfile) return;
        const t = clamp01(((typeof ts === 'number' && ts > 0 ? ts : nowMs()) - settleStartMs) / SNAP_MS);
        const nextPct = settleFromPct + (settleTargetPct - settleFromPct) * (1 - Math.pow(1 - t, 3));
        if (t >= 1 || Math.abs(settleTargetPct - nextPct) <= 5e-4) { const finalP = settleTargetPct, finalI = settleTargetIdx; stopSettle(); applyVisual(curProfile, finalP, finalI); return; }
        applyVisual(curProfile, nextPct, settleTargetIdx); settleRafId = requestAnimationFrame(step);
      };
      settleRafId = requestAnimationFrame(step);
    }
    const hasPendingOverride = () => Boolean((overrideOpt || orchPlanOverride) && nowMs() <= overrideUntil);
    function commitIdx(idx, startPct) {
      const liveCtx = readLive();
      if (!liveCtx || !curProfile || curProfile.locked || curProfile.levels.length < 2) return;
      const safeIdx = Math.max(0, Math.min(curProfile.levels.length - 1, idx)), lv = curProfile.levels[safeIdx];
      if (!lv?.modelOption) return;
      const wasMax = lastCommittedIdx === curProfile.levels.length - 1, isNowMax = safeIdx === curProfile.levels.length - 1 && !isOffLevel(lv.label);
      lastCommittedIdx = safeIdx;
      if (isNowMax && !wasMax) { valueEl.style.setProperty('--ces-glow-color', curProfile.isClaude ? 'rgba(196, 181, 253, 0.9)' : 'rgba(168, 85, 247, 0.9)'); pulseAnim('is-glowing', 450, true); }
      const isOrchPlan = Boolean(curProfile.isOrchestrator && curProfile.orchestratorTunable);
      recordMemory(curProfile.isOrchestrator, curProfile.baseName, lv.effort);
      overrideHostLabel = liveCtx.selectedModel?.label || ''; overrideUntil = nowMs() + OVERRIDE_TTL_MS;
      if (isOrchPlan) orchPlanOverride = lv.modelOption; else { overrideOpt = lv.modelOption; orchPlanOverride = null; }
      F.commitOption(liveCtx, lv.modelOption, isOrchPlan, true, triggerEl); renderProfile(false, startPct);
    }

    function renderProfile(immediate, startPct) {
      const liveCtx = readLive();
      if (!liveCtx) return;
      const hostLabel = liveCtx.selectedModel?.label || '';
      const expired = overrideUntil > 0 && nowMs() > overrideUntil;
      if (overrideOpt) {
        const sameLabel = hostLabel && hostLabel === overrideOpt.label;
        const switchedFamily = Boolean(hostLabel && hostLabel !== overrideHostLabel && F.slug(F.parseModelLabel(hostLabel)?.base || hostLabel) !== F.slug(F.parseModelLabel(overrideOpt.label)?.base || overrideOpt.label));
        if (sameLabel || switchedFamily || expired) { overrideOpt = null; overrideHostLabel = hostLabel; if (!orchPlanOverride) overrideUntil = 0; }
      }
      if (orchPlanOverride) {
        const effModel = overrideOpt || liveCtx.selectedModel, livePlan = effModel && F.isOrchestratorModel(effModel) ? F.resolveOrchPlanner?.(liveCtx) : null;
        if (!effModel || !F.isOrchestratorModel(effModel) || livePlan?.opt?.value === orchPlanOverride.value || expired) { orchPlanOverride = null; if (!overrideOpt) overrideUntil = 0; }
      }
      const targetModel = overrideOpt || liveCtx.selectedModel;
      if (!targetModel && curProfile) return;
      const isOrchTarget = Boolean(targetModel && F.isOrchestratorModel(targetModel));
      const prof = F.resolveEffortProfile(liveCtx, targetModel, isOrchTarget ? mem.orch : mem.models, isOrchTarget ? orchPlanOverride : null);
      if (!prof) return;
      curProfile = prof; syncPanelRows(panel, prof.baseName, prof.isOrchestrator);
      if (!dragging) settleTo(prof, prof.currentIndex, Boolean(immediate), startPct);
    }

    function pctAtClientX(clientX) {
      const rect = dragging && dragRect?.width > 0 ? dragRect : trackEl.getBoundingClientRect?.();
      return rect?.width > 0 ? clamp01((clientX - rect.left - KNOB_RADIUS) / Math.max(1, rect.width - KNOB_RADIUS * 2)) : null;
    }

    function moveToClientX(clientX, isInitialDown) {
      if (!curProfile || curProfile.locked || curProfile.levels.length < 2) return;
      const ptrPct = pctAtClientX(clientX);
      if (ptrPct === null) return;
      const count = curProfile.levels.length;
      const nowIndex = isInitialDown ? indexFromPct(ptrPct, count) : detentTargetIndex(detentIdx >= 0 && detentIdx < count ? detentIdx : curProfile.currentIndex, ptrPct, count);
      detentIdx = detentTargetIndex(nowIndex, ptrPct, count) === nowIndex ? nowIndex : (ptrPct < pctFromIndex(nowIndex, count) ? Math.max(0, nowIndex - 1) : Math.min(count - 1, nowIndex + 1));
      curPct = ptrPct; dragIdx = nowIndex;
      if (isInitialDown || typeof requestAnimationFrame !== 'function') {
        dragRafId = caf(dragRafId);
        applyVisual(curProfile, ptrPct, nowIndex);
      } else if (!dragRafId) {
        dragRafId = requestAnimationFrame(() => { dragRafId = 0; if (!destroyed && dragging && curProfile) applyVisual(curProfile, curPct, dragIdx >= 0 ? dragIdx : curProfile.currentIndex); });
      }
    }

    function endDrag(clientX, cancelled) {
      if (!dragging) return;
      dragRafId = caf(dragRafId);
      const prof = curProfile, ptrPct = typeof clientX === 'number' ? (pctAtClientX(clientX) ?? curPct) : curPct;
      const finalIndex = prof ? (cancelled ? prof.currentIndex : detentTargetIndex(detentIdx >= 0 && detentIdx < prof.levels.length ? detentIdx : prof.currentIndex, ptrPct, prof.levels.length)) : 0;
      dragging = false; buttonDown = false; rootEl.removeAttribute('data-ces-dragging'); dragRect = null; dragW = 0; dragIdx = -1; detentIdx = -1;
      if (prof) { if (!cancelled && finalIndex !== prof.currentIndex) commitIdx(finalIndex, ptrPct); else settleTo(prof, prof.currentIndex, false, ptrPct); }
    }

    trackEl.addEventListener('pointerdown', (ev) => {
      if ((typeof ev.button === 'number' && ev.button !== 0) || !curProfile || curProfile.locked || curProfile.levels.length < 2) return;
      ev.preventDefault(); ev.stopPropagation(); stopSettle();
      dragging = true; buttonDown = true; rootEl.setAttribute('data-ces-dragging', '1');
      dragRect = trackEl.getBoundingClientRect?.() || null; dragW = dragRect?.width || trackEl.clientWidth || 0;
      lastCommittedIdx = curProfile.currentIndex; detentIdx = curProfile.currentIndex;
      try { if (ev.pointerId !== undefined) trackEl.setPointerCapture?.(ev.pointerId); } catch (e) {}
      moveToClientX(ev.clientX, true);
    });
    trackEl.addEventListener('pointermove', (ev) => { if (dragging && (ev.buttons !== 0 || buttonDown)) { ev.stopPropagation(); moveToClientX(ev.clientX, false); } });
    trackEl.addEventListener('pointerup', (ev) => {
      if (!dragging) return;
      ev.stopPropagation();
      endDrag(typeof ev.clientX === 'number' ? ev.clientX : undefined, false);
      try { if (ev.pointerId !== undefined && (!trackEl.hasPointerCapture || trackEl.hasPointerCapture(ev.pointerId))) trackEl.releasePointerCapture?.(ev.pointerId); } catch (e) {}
    });
    const onDragAbort = () => { if (dragging) endDrag(undefined, true); };
    const onLostCapture = () => { if (dragging) endDrag(undefined, false); };
    trackEl.addEventListener('pointercancel', onDragAbort);
    trackEl.addEventListener('lostpointercapture', onLostCapture);
    if (typeof window !== 'undefined') window.addEventListener?.('blur', onDragAbort);
    rootEl.addEventListener('keydown', (ev) => {
      if (!curProfile || curProfile.locked || curProfile.levels.length < 2) return;
      const ci = curProfile.currentIndex, max = curProfile.levels.length - 1;
      const nx = ev.key === 'ArrowLeft' || ev.key === 'ArrowDown' ? Math.max(0, ci - 1) : ev.key === 'ArrowRight' || ev.key === 'ArrowUp' ? Math.min(max, ci + 1) : ev.key === 'Home' ? 0 : ev.key === 'End' ? max : null;
      if (nx === null) return;
      ev.preventDefault(); ev.stopPropagation();
      if (nx !== ci) commitIdx(nx);
    });

    const onPanelClick = (ev) => {
      const target = ev.target?.nodeType === 1 ? ev.target : null, itemRow = target && !section.contains(target) ? target.closest(EFF_ROW_SEL) : null;
      const liveCtx = itemRow && panel.contains(itemRow) ? readLive() : null;
      const base = liveCtx ? rowModelBase(F, itemRow) : '', prof = base && !F.isOrchestratorModel(base) ? F.resolveEffortProfile(liveCtx, base, mem.models) : null;
      if (!prof || prof.locked || !prof.modelOption) return;
      ev.preventDefault(); ev.stopPropagation(); ev.stopImmediatePropagation?.();
      overrideHostLabel = liveCtx.selectedModel?.label || ''; overrideUntil = nowMs() + OVERRIDE_TTL_MS;
      overrideOpt = prof.modelOption; orchPlanOverride = null;
      F.commitOption(liveCtx, prof.modelOption, false, true, triggerEl); renderProfile(false);
    };
    const onPanelKey = (ev) => { if (ev.key === 'ArrowRight' && ev.target?.closest?.(EFF_ROW_SEL)) { ev.preventDefault(); ev.stopPropagation(); } };
    panel.addEventListener('click', onPanelClick, true); panel.addEventListener('keydown', onPanelKey, true);
    renderProfile(true);
    const first = panel.firstElementChild;
    if (first?.nextSibling) panel.insertBefore(section, first.nextSibling); else panel.appendChild(section);
    return {
      section, triggerEl, hasPendingOverride, sync: () => renderProfile(false),
      dispose() {
        destroyed = true; stopSettle(); stopClaude(true);
        dragRafId = caf(dragRafId); starRateRafId = caf(starRateRafId); riseRafId = caf(riseRafId); glowRafId = caf(glowRafId);
        if (riseTimer) clearTimeout(riseTimer);
        if (glowTimer) clearTimeout(glowTimer);
        if (typeof window !== 'undefined') window.removeEventListener?.('blur', onDragAbort);
        panel.removeEventListener('click', onPanelClick, true); panel.removeEventListener('keydown', onPanelKey, true);
        try { section.remove(); } catch (e) {}
      },
    };
  }
  const inRect = (px, py, r, pad) => Boolean(r && r.width > 0 && r.height > 0 && px >= r.left - pad && px <= r.right + pad && py >= r.top - pad && py <= r.bottom + pad);
  function inCorridor(px, py, tr, sr, ap) {
    if (!Number.isFinite(px) || !Number.isFinite(py) || !tr || !sr || tr.width <= 0 || sr.width <= 0 || tr.height <= 0 || sr.height <= 0) return false;
    const hz = sr.left >= tr.right - 12 || sr.right <= tr.left + 12;
    if (!hz && sr.top < tr.bottom - 12 && sr.bottom > tr.top + 12) return false;
    const [p, c, t0, t1, s0, s1, tc0, tc1, c0, c1, hw] = hz
      ? [px, py, tr.left, tr.right, sr.left, sr.right, tr.top, tr.bottom, sr.top, sr.bottom, 10]
      : [py, px, tr.top, tr.bottom, sr.top, sr.bottom, tr.left, tr.right, sr.left, sr.right, 12];
    const fwd = s0 >= t1 - 12;
    if (p >= (fwd ? t1 : s1) - 10 && p <= (fwd ? s0 : t0) + 10 && c >= Math.min(tc0, c0) - 10 && c <= Math.max(tc1, c1) + 10) return true;
    const aP = Math.max(t0, Math.min(t1, ap ? (hz ? ap.x : ap.y) : (t0 + t1) / 2)), aC = Math.max(tc0, Math.min(tc1, ap ? (hz ? ap.y : ap.x) : (tc0 + tc1) / 2));
    const sp = aP + (fwd ? -4 : 4), ep = fwd ? s0 + 8 : s1 - 8;
    if (fwd ? (p < sp || p > ep) : (p > sp || p < ep)) return false;
    const t = clamp01((p - sp) / (ep - sp || 1));
    return c >= aC - hw + (Math.min(c0, aC) - 16 - (aC - hw)) * t && c <= aC + hw + (Math.max(c1, aC) + 16 - (aC + hw)) * t;
  }
  function createSubmenuHoverBridge(rootPanel, getFiber) {
    let disposed = false, docTracked = false, graceTimer = 0, lastPtr = null, stack = [];
    const patched = new Map(), TRIG_SEL = '[role="menuitem"][aria-haspopup="menu"]';
    const hasPt = (x, y) => Number.isFinite(x) && Number.isFinite(y);
    const savePt = (ev) => { if (hasPt(ev?.clientX, ev?.clientY)) lastPtr = { x: ev.clientX, y: ev.clientY, t: typeof ev.timeStamp === 'number' ? ev.timeStamp : 0 }; };
    const stopTimer = () => { if (graceTimer) { clearTimeout(graceTimer); graceTimer = 0; } };
    const defer = (fn) => (typeof requestAnimationFrame === 'function' ? requestAnimationFrame : queueMicrotask)(fn);
    const releaseInert = () => getFiber()?.releasePanelInertLock?.(document, rootPanel);
    const findSubFrc = (el) => {
      for (let cur = getFiber()?.getReactFiber?.(el), i = 0; cur && i < 32; i++, cur = cur.return) {
        const p = cur.memoizedProps, st = p?.value?.store || p?.store, frc = st?.state?.floatingRootContext;
        if (p && (p.modelOptions || typeof p.setIsOpen === 'function')) break;
        if (st?.state?.floatingParentNodeId != null && typeof frc?.setOpen === 'function') return frc;
      }
    };
    const findSubPopup = (trig) => {
      const F = getFiber(), ctrl = trig?.getAttribute?.('aria-controls'), byId = ctrl ? document.getElementById?.(ctrl) : null;
      if (byId && (!F || F.isElementVisible(byId))) return byId;
      for (const m of document.querySelectorAll?.('[data-nested][role="menu"]') || []) if (m && m !== rootPanel && (!F || F.isElementVisible(m)) && ((trig?.id && m.getAttribute('aria-labelledby') === trig.id) || trig?.parentElement?.contains?.(m))) return m;
    };
    const setDocTrack = (on) => {
      if (on === docTracked) return;
      docTracked = on;
      const m = on ? 'addEventListener' : 'removeEventListener';
      for (const tp of ['pointermove', 'mousemove']) document[m]?.(tp, onDocMove, true);
      document[m]?.('mouseout', onDocLeave, true);
      if (typeof window !== 'undefined') window[m]?.('blur', onDocLeave);
      document.documentElement?.[on ? 'setAttribute' : 'removeAttribute']?.(SUBMENU_OPEN_ATTR, '1');
    };
    const evaluate = (entry, px, py, target, now) => {
      const tr = entry.trig.getBoundingClientRect?.(), sr = entry.sub.getBoundingClientRect?.();
      if ((target && entry.sub.contains?.(target)) || target?.closest?.('[role="tooltip"]') || inRect(px, py, sr, 10)) {
        entry.enteredSub = true; entry.leftTrigAt = 0; entry.leftSubAt = 0; return 1;
      }
      if ((target && entry.trig.contains?.(target)) || inRect(px, py, tr, 3)) {
        if (hasPt(px, py)) entry.anchorPt = { x: px, y: py };
        entry.leftTrigAt = 0; entry.leftSubAt = 0; return 1;
      }
      if (!inCorridor(px, py, tr, sr, entry.anchorPt)) return 0;
      if (entry.enteredSub) { entry.leftSubAt ||= now; return now - entry.leftSubAt <= 240 ? 2 : 0; }
      entry.leftTrigAt ||= now; return now - entry.leftTrigAt <= 700 ? 2 : 0;
    };
    const closeEntry = (entry, ev) => {
      stack = stack.filter((x) => x !== entry);
      if (!stack.length) { stopTimer(); setDocTrack(false); }
      const orig = patched.get(entry.frc);
      if (orig) { try { orig.call(entry.frc, false, { reason: 'trigger-hover', event: ev || null, cancel() {}, allowPropagation() {} }); } catch (e) {} }
      else getFiber()?.closeSubmenuStore?.(entry.sub);
    };
    const checkStack = (px, py, target, ev) => {
      if (disposed || !stack.length) return;
      stopTimer();
      const now = Date.now(); let closedTrig = null, keepParent = false, minWait = 0;
      for (let i = stack.length - 1; i >= 0; i--) {
        const entry = stack[i];
        if (!entry.trig.isConnected || !entry.sub.isConnected) { stack.splice(i, 1); continue; }
        const st = keepParent ? 1 : evaluate(entry, px, py, target, now);
        if (st > 0) {
          keepParent = true;
          if (st === 2) { const rem = Math.max(40, (entry.enteredSub ? 240 - (now - entry.leftSubAt) : 700 - (now - entry.leftTrigAt))); if (!minWait || rem < minWait) minWait = rem; }
        } else { closedTrig = entry.trig; closeEntry(entry, ev); }
      }
      if (!stack.length) setDocTrack(false);
      else if (minWait > 0) graceTimer = setTimeout(() => { graceTimer = 0; if (!disposed && lastPtr) checkStack(lastPtr.x, lastPtr.y, null, null); }, minWait + 16);
      if (closedTrig && !stack.length) {
        defer(() => {
          if (disposed || !rootPanel.isConnected) return;
          releaseInert();
          const cx = lastPtr ? lastPtr.x : px, cy = lastPtr ? lastPtr.y : py;
          const next = hasPt(cx, cy) ? document.elementFromPoint?.(cx, cy)?.closest?.(TRIG_SEL) : null;
          if (!next || next === closedTrig || !rootPanel.contains(next)) return;
          const opt = { bubbles: true, cancelable: true, clientX: cx, clientY: cy, pointerType: 'mouse', pointerId: 1 };
          if (typeof PointerEvent === 'function') try { next.dispatchEvent(new PointerEvent('pointerover', opt)); } catch (e) {}
          if (typeof MouseEvent === 'function') { try { next.dispatchEvent(new MouseEvent('mouseover', opt)); next.dispatchEvent(new MouseEvent('mousemove', opt)); } catch (e) {} }
        });
      }
    };
    const onDocMove = (ev) => { if (!disposed) { savePt(ev); if (lastPtr && stack.length) checkStack(lastPtr.x, lastPtr.y, ev.target, ev); } };
    const onDocLeave = (ev) => { if (!disposed && stack.length && (ev?.type !== 'mouseout' || !ev.relatedTarget)) { stopTimer(); for (const e of stack.slice().reverse()) closeEntry(e, ev); setDocTrack(false); defer(() => { if (!disposed) releaseInert(); }); } };
    const sync = () => {
      if (disposed || !rootPanel.isConnected) return;
      const next = [];
      const scanScope = (scope) => {
        for (const trig of scope?.querySelectorAll?.(TRIG_SEL) || []) {
          const frc = findSubFrc(trig);
          if (frc && !patched.has(frc)) {
            const orig = frc.setOpen; patched.set(frc, orig);
            frc.setOpen = function (nextOpen, details) {
              if (disposed) return orig.call(this, nextOpen, details);
              if (!nextOpen && details?.reason === 'trigger-hover') {
                const entry = stack.find((x) => x.frc === frc), ev = details?.event;
                const useEv = hasPt(ev?.clientX, ev?.clientY) && (!lastPtr || (typeof ev.timeStamp === 'number' && ev.timeStamp > lastPtr.t));
                const px = useEv ? ev.clientX : lastPtr?.x, py = useEv ? ev.clientY : lastPtr?.y;
                if (entry && ((ev?.relatedTarget && entry.sub.contains?.(ev.relatedTarget)) || (hasPt(px, py) && evaluate(entry, px, py, null, Date.now()) > 0))) return;
              }
              const res = orig.call(this, nextOpen, details);
              if (!nextOpen) stack = stack.filter((x) => x.frc !== frc);
              queueMicrotask(() => { if (!disposed) sync(); });
              return res;
            };
          }
          if (trig.getAttribute('aria-expanded') !== 'true' && !trig.hasAttribute('data-popup-open')) continue;
          const sub = findSubPopup(trig); if (!sub || next.some((x) => x.trig === trig)) continue;
          const cur = stack.find((x) => x.trig === trig);
          if (cur) { cur.sub = sub; next.push(cur); }
          else { const tr = trig.getBoundingClientRect?.(); next.push({ trig, sub, frc, anchorPt: lastPtr && inRect(lastPtr.x, lastPtr.y, tr, 4) ? { ...lastPtr } : (tr ? { x: (tr.left + tr.right) / 2, y: (tr.top + tr.bottom) / 2 } : null), leftTrigAt: 0, enteredSub: false, leftSubAt: 0 }); }
        }
      };
      scanScope(rootPanel); for (let i = 0; i < next.length; i++) scanScope(next[i].sub);
      stack = next; setDocTrack(stack.length > 0); if (!stack.length) { stopTimer(); releaseInert(); }
    };
    rootPanel.addEventListener('pointermove', savePt, true); rootPanel.addEventListener('mousemove', savePt, true); sync();
    return {
      sync,
      dispose() {
        disposed = true; stopTimer(); setDocTrack(false); stack = [];
        rootPanel.removeEventListener?.('pointermove', savePt, true); rootPanel.removeEventListener?.('mousemove', savePt, true);
        for (const [frc, orig] of patched.entries()) { try { frc.setOpen = orig; } catch (e) {} }
        patched.clear();
      },
    };
  }
  function createEffortSliderController() {
    let disposed = false, sliderEnabled = true, memoryEnabled = true, scanTimer = 0, scanDelay = Infinity;
    let unsubBus = null, fallbackMo = null, activePanel = null, activeShell = null, activeMount = null, activeHoverBridge = null, bridgePanel = null, raceLock = null;
    const ac = new AbortController(), fiber = () => root.__AGY_MODEL_FIBER__ || null;
    const mem = fiber() ? fiber().readMemoryStore(MEM_KEY) : { models: new Map(), orch: new Map() };
    function ensureStyle() {
      document.getElementById('agy-effort-slider-css')?.remove();
      let s = document.getElementById(STYLE_ID);
      if (!s) { s = mk('style'); s.id = STYLE_ID; s.setAttribute('data-agy-owned', '1'); (document.head || document.documentElement).appendChild(s); }
      if (s.textContent !== SLIDER_CSS) s.textContent = SLIDER_CSS;
    }
    function recordMemory(isOrch, baseName, effortKey) {
      const F = fiber();
      if (!memoryEnabled || !baseName || !effortKey || !F?.EFFORT_ORDER.includes(effortKey)) return;
      const map = isOrch ? mem.orch : mem.models;
      if (map.get(baseName) === effortKey) return;
      map.delete(baseName); map.set(baseName, effortKey); F.writeMemoryStore(mem.models, mem.orch);
    }
    function syncAllTriggers() {
      const F = fiber(); if (!F) return;
      const pendingOverride = Boolean(activeMount?.hasPendingOverride?.());
      for (const trig of F.findMainTriggers(document)) {
        if (!F.isElementVisible(trig) || (pendingOverride && (!activeMount.triggerEl || activeMount.triggerEl === trig))) continue;
        const ctx = F.readFiberContext(trig), prof = ctx ? F.resolveEffortProfile(ctx, ctx.selectedModel, F.isOrchestratorModel(ctx.selectedModel) ? mem.orch : mem.models) : null;
        if (!prof) continue;
        if (!prof.locked && prof.baseName && prof.currentEffort && (!raceLock || Date.now() > raceLock.until)) recordMemory(prof.isOrchestrator, prof.baseName, prof.currentEffort);
        syncTriggerTint(trig, prof);
      }
    }
    function syncPanelShell(panel) {
      const nextShell = findPanelShell(panel);
      if (activeShell && activeShell !== nextShell) { try { activeShell.removeAttribute(SHELL_ATTR); } catch (e) {} }
      activeShell = nextShell;
      if (activeShell && activeShell.getAttribute(SHELL_ATTR) !== '1') { try { activeShell.setAttribute(SHELL_ATTR, '1'); } catch (e) {} }
    }
    function syncHoverBridge(panel) {
      if (!panel) { try { activeHoverBridge?.dispose(); } catch (e) {} activeHoverBridge = null; bridgePanel = null; return; }
      if (bridgePanel !== panel || !activeHoverBridge) { try { activeHoverBridge?.dispose(); } catch (e) {} bridgePanel = panel; activeHoverBridge = createSubmenuHoverBridge(panel, fiber); }
      else activeHoverBridge.sync();
      fiber()?.releasePanelInertLock?.(document, panel);
    }
    function syncPanelRows(panel, activeBase, isOrch) {
      const F = fiber(); if (!panel || !F) return;
      for (const g of panel.querySelectorAll('[data-testid="model-selector-effort-group"]')) {
        const mi = g.closest?.('[role="menuitem"]'); if (!mi) continue;
        if (mi.getAttribute(EG_ITEM_ATTR) !== '1') mi.setAttribute(EG_ITEM_ATTR, '1');
        const base = rowModelBase(F, g);
        mi[!isOrch && base && activeBase && F.slug(base) === F.slug(activeBase) ? 'setAttribute' : 'removeAttribute'](SEL_ATTR, 'true');
      }
    }
    function unmountPopup() {
      document.documentElement?.removeAttribute?.(READY_ATTR);
      try { activeMount?.dispose(); } catch (e) {} activeMount = null;
      if (activePanel) {
        try {
          activePanel.classList?.remove('ces-ag-panel-enhanced');
          for (const attr of [EG_ITEM_ATTR, SEL_ATTR]) activePanel.querySelectorAll(`[${attr}]`).forEach((n) => n.removeAttribute(attr));
        } catch (e) {}
        activePanel = null;
      }
      try { activeShell?.removeAttribute(SHELL_ATTR); } catch (e) {} activeShell = null;
    }
    function enhanceDomFallback(panel) {
      const group = panel.querySelector('[data-testid="model-selector-effort-group"]'), options = group && group.dataset.agyEffEnhanced !== '1' ? Array.from(group.querySelectorAll('[data-testid="model-selector-effort-option"]')) : null;
      if (!options || options.length < 2) return;
      group.dataset.agyEffEnhanced = '1';
      const labels = options.map((o) => (o.textContent || '').trim() || 'Tier'), curIdx = Math.max(0, options.findIndex((o) => o.getAttribute('aria-selected') === 'true' || o.getAttribute('data-state') === 'checked'));
      const wrap = mk('div', 'ces-ag-section', 'ag-section'); wrap.setAttribute('data-agy-owned', '1'); wrap.setAttribute(SECTION_ATTR, 'fallback');
      const row = mk('div', 'ces-ag-effort-row text-foreground', null, wrap), hdr = mk('div', 'ces-ag-effort-head', null, row);
      mk('span', 'ces-ag-effort-title', null, hdr).textContent = 'Reasoning Effort';
      const val = mk('span', 'ces-ag-effort-value', 'value', hdr); val.textContent = labels[curIdx];
      const range = Object.assign(mk('input', null, null, row), { type: 'range', min: '0', max: String(options.length - 1), step: '1', value: String(curIdx) });
      range.style.cssText = 'width:100%;accent-color:#8b5cf6;cursor:pointer;margin-top:6px;';
      range.addEventListener('input', () => { val.textContent = labels[Number(range.value)] || ''; });
      range.addEventListener('change', () => { const i = Number(range.value); val.textContent = labels[i] || ''; options[i]?.click?.(); });
      group.insertAdjacentElement('beforebegin', wrap);
    }
    function scan() {
      if (disposed) return;
      const F = fiber(), panel = F ? F.findOpenModelPanel(document) : document.querySelector('[data-testid="model-selector-panel"]');
      if (!sliderEnabled) { unmountPopup(); syncHoverBridge(panel); return; }
      syncAllTriggers();
      if (!panel) { syncHoverBridge(null); if (activePanel || activeMount) unmountPopup(); return; }
      const triggerEl = F ? F.resolveActiveTrigger(document, panel) : document.querySelector('[data-testid="model-selector-trigger"]');
      const ctx = F ? (F.readFiberContext(panel) || F.readFiberContext(triggerEl)) : null;
      if (ctx) {
        if (activePanel === panel && activeMount?.section?.isConnected) { syncPanelShell(panel); activeMount.sync(); }
        else { unmountPopup(); panel.classList.add('ces-ag-panel-enhanced'); syncPanelShell(panel); activePanel = panel; activeMount = createPopupMount(panel, ctx, triggerEl, F, mem, recordMemory, syncPanelRows); document.documentElement?.setAttribute?.(READY_ATTR, '1'); }
      } else enhanceDomFallback(panel);
      syncHoverBridge(panel);
    }
    function scheduleScan(delayMs) {
      if (disposed) return;
      const ms = typeof delayMs === 'number' ? delayMs : 60;
      if (scanTimer) { if (ms >= scanDelay) return; clearTimeout(scanTimer); }
      scanDelay = ms; scanTimer = setTimeout(() => { scanTimer = 0; scanDelay = Infinity; if (!disposed) scan(); }, ms);
    }
    const isMenuNode = (n) => {
      if (n?.nodeType !== 1) return false;
      const tid = n.getAttribute?.('data-testid') || '';
      return tid.includes('model-selector') || tid === 'context-menu-submenu-popup' || n.getAttribute?.('role') === 'menu' || n.hasAttribute?.('data-base-ui-portal') || Boolean(n.querySelector?.('[data-testid="model-selector-panel"], [data-testid="model-selector-effort-option"], [role="menu"]'));
    };
    function onMutations(mutations) {
      if (disposed || (scanTimer && scanDelay === 0)) return;
      let relevant = false, urgent = false;
      for (const m of mutations) {
        if (m.target?.nodeType === 1 && m.target.closest?.(IGNORED_EFF_SEL)) continue;
        if (m.removedNodes?.length) {
          if (activePanel?.isConnected === false) { relevant = true; urgent = true; break; }
          if (activePanel) for (const n of m.removedNodes) if (isMenuNode(n)) { relevant = true; urgent = true; break; }
          if (urgent) break;
        }
        for (const n of m.addedNodes || []) {
          if (n?.nodeType !== 1) continue;
          relevant = true;
          if (isMenuNode(n)) { urgent = true; break; }
        }
        if (urgent) break;
      }
      if (relevant) scheduleScan(urgent ? 0 : 80);
    }
    document.addEventListener('click', (ev) => {
      const F = !disposed && memoryEnabled && !sliderEnabled ? fiber() : null;
      const itemRow = F && ev.target?.nodeType === 1 ? ev.target.closest?.(EFF_ROW_SEL) : null;
      const base = itemRow ? rowModelBase(F, itemRow) : '', saved = base ? mem.models.get(base) : '';
      if (!saved) return;
      const trig = F.resolveActiveTrigger(document, null), ctx = F.readFiberContext(itemRow) || F.readFiberContext(trig), prof = ctx ? F.resolveEffortProfile(ctx, base, mem.models) : null;
      if (prof && !prof.locked && prof.currentEffort === saved && prof.modelOption) {
        raceLock = { base, until: Date.now() + 300 }; queueMicrotask(() => { if (!disposed) F.commitOption(ctx, prof.modelOption, false, false, trig); });
      }
    }, { capture: true, signal: ac.signal });
    function applyConfig(next) {
      if (disposed || !next || typeof next !== 'object') return;
      if (next.effortSlider === false && next.effortMemory === false) { root.__AGY_CHANNELS__?.teardown ? root.__AGY_CHANNELS__.teardown('effortSlider') : dispose(); return; }
      if (typeof next.effortSlider === 'boolean') sliderEnabled = next.effortSlider;
      if (typeof next.effortMemory === 'boolean') memoryEnabled = next.effortMemory;
      if (!sliderEnabled) unmountPopup(); else scheduleScan(24);
    }
    function dispose() {
      if (disposed) return;
      disposed = true; ac.abort();
      if (scanTimer) { clearTimeout(scanTimer); scanTimer = 0; scanDelay = Infinity; }
      try { unsubBus?.(); } catch (e) {} unsubBus = null;
      fallbackMo?.disconnect(); fallbackMo = null;
      syncHoverBridge(null); unmountPopup();
      document.querySelectorAll('[data-agy-eff-enhanced]').forEach((n) => delete n.dataset.agyEffEnhanced);
      document.querySelectorAll('[data-ces-part="trigger-effort"]').forEach((n) => clearTriggerTint(n, true));
      document.querySelectorAll(`[${SECTION_ATTR}], #${STYLE_ID}`).forEach((n) => n.remove());
    }
    ensureStyle();
    const bus = root.__AGY_DOM_BUS__;
    if (bus && typeof bus.subscribe === 'function') unsubBus = bus.subscribe('effortSlider', onMutations, { priority: 'normal', throttleMs: 32, ignoreEditor: true, ignoreSidePanel: true });
    else if (typeof MutationObserver !== 'undefined' && document.body) { fallbackMo = new MutationObserver(onMutations); fallbackMo.observe(document.body, { childList: true, subtree: true }); }
    scheduleScan(40);
    return { applyConfig, dispose, _scan: scan };
  }

  if (root.__AGY_CHANNELS__?.register) {
    root.__AGY_CHANNELS__.register('effortSlider', createEffortSliderController);
  } else {
    createEffortSliderController();
  }
})(typeof window !== 'undefined' ? window : globalThis);
