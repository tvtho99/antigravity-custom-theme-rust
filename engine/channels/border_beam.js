/* Antigravity Pure-Rust Theme Engine — Composer Working Border Beam, Quota Halo & Sidebar Beam (MIT) */
(function (root) {
  'use strict';
  if (!root || typeof document === 'undefined') return;

  const STYLE_ID = 'agy-border-beam-css';
  const OVERLAY_CLASS = 'agy-beam-overlay';
  const COMPOSER_SELECTORS = ['.surface-composer', '.surface-composer-card', '[data-testid="agent-input-box"]'];
  const STOP_BTN_SEL = 'button[aria-label*="Stop" i], button[aria-label*="Cancel" i], [data-testid="stop-button"], [data-testid="cancel-button"]';

  const PALETTES = {
    gemini: ['#4285F4', '#9B72CB', '#EB4335', '#FA8C33', '#FABC05', '#34A853'],
    aurora: ['#29E09E', '#26BDFA', '#7561FA', '#DB70FA'],
    colorful: ['#33D170', '#2E94F2', '#AD57F2', '#FA57A3', '#FA9E38'],
    neon: ['#00D6FA', '#4766FF', '#D133FA', '#FA3394'],
    quota: ['#0D9488', '#10B981', '#34D399']
  };

  const CSS = [
    '.agy-beam-overlay{position:absolute;inset:-4px;width:calc(100% + 8px);height:calc(100% + 8px);pointer-events:none;z-index:8;overflow:visible;}',
    '.agy-beam-svg{position:absolute;inset:0;width:100%;height:100%;overflow:visible;pointer-events:none;}',
    '.agy-beam-working{opacity:0;transition:opacity 320ms cubic-bezier(.22,1,.36,1);}',
    '.agy-beam-working[data-active="true"]{opacity:1;}',
    '@keyframes agy-beam-dash{from{stroke-dashoffset:0;}to{stroke-dashoffset:-100;}}',
    '.agy-beam-arc{animation:agy-beam-dash calc(2.6s / var(--agy-beam-speed,1)) linear infinite;will-change:stroke-dashoffset;}',
    '.agy-beam-working:not([data-active="true"]) .agy-beam-arc,html[data-agy-beam-paused="1"] .agy-beam-arc{animation-play-state:paused;}',
    '.agy-halo-svg{transition:opacity 280ms ease;}',
    '.agy-halo-svg[data-dimmed="true"]{opacity:0.15;}',
    '.agy-halo-track{stroke:rgba(255,255,255,0.14);}',
    '.agy-halo-arc{transition:stroke-dasharray 420ms ease,stroke-dashoffset 420ms ease,stroke-opacity 240ms ease;}',
    '@keyframes agy-sb-sweep{0%{transform:translate3d(-65%,0,0);opacity:0;}12%{opacity:0.95;}88%{opacity:0.95;}100%{transform:translate3d(115%,0,0);opacity:0;}}',
    '@keyframes agy-sb-pulse{0%,100%{opacity:0.35;transform:scale(0.99);}50%{opacity:0.95;transform:scale(1);}}',
    '[data-agy-sb-running="true"]{position:relative !important;isolation:isolate;overflow:hidden !important;}',
    '.agy-sb-beam-layer{position:absolute;inset:0;pointer-events:none;border-radius:inherit;overflow:hidden;z-index:2;}',
    '.agy-sb-beam-bar{position:absolute;bottom:0;left:0;width:54%;height:2px;border-radius:99px;background:linear-gradient(90deg,transparent,var(--agy-sb-c1,#4285F4),var(--agy-sb-c2,#9B72CB),var(--agy-sb-c3,#34A853),transparent);animation:agy-sb-sweep calc(2.4s / var(--agy-beam-speed,1)) linear infinite;will-change:transform,opacity;}',
    'html[data-agy-sb-style="pulse-inner"] .agy-sb-beam-bar,html[data-agy-sb-style="pulse-outside"] .agy-sb-beam-bar{inset:0;width:auto;height:auto;background:transparent;border:1.5px solid var(--agy-sb-c1,#4285F4);box-shadow:inset 0 0 10px var(--agy-sb-c2,rgba(155,114,203,0.45));animation:agy-sb-pulse calc(1.9s / var(--agy-beam-speed,1)) ease-in-out infinite;}',
    'html[data-agy-sb-style="pulse-outside"] .agy-sb-beam-bar{box-shadow:0 0 10px var(--agy-sb-c1,rgba(66,133,244,0.55));}',
    '[data-agy-sb-state="waiting"] .agy-sb-beam-bar{--agy-sb-c1:#F59E0B;--agy-sb-c2:#FCD34D;--agy-sb-c3:#D97706;}',
    'html[data-agy-beam-paused="1"] .agy-sb-beam-bar{animation-play-state:paused;}',
    '@media(prefers-reduced-motion:reduce){.agy-beam-arc,.agy-sb-beam-bar{animation:none !important;}}'
  ].join('');

  function createBorderBeamController() {
    let disposed = false;
    let cfg = {
      composerWorkingBeam: false,
      composerWorkingBeamPalette: 'gemini',
      composerWorkingBeamSpeed: 100,
      composerQuotaHalo: false,
      composerQuotaHaloWindow: 'auto',
      composerQuotaHaloTone: 'semantic',
      sidebarRunningBeam: false,
      sidebarRunningBeamStyle: 'sweep',
      themePrimary: '#e08e55'
    };
    let previewUntil = 0;
    let previewTimer = 0;
    let tickTimer = 0;
    let hostEl = null;
    let hostPrevPosition = null;
    let overlayEl = null;
    let ro = null;
    let roRaf = 0;
    let cachedBox = null;
    let lastMountMask = '';
    let lastGeomKey = '';
    let lastStateKey = '';
    let lastHaloColsKey = '';
    let lastBeamColsKey = '';
    let lastSbStyle = '';
    let lastSbColors = '';
    let haloSvg = null;
    let haloGrad = null;
    let haloTrack = null;
    let haloArc = null;
    let beamSvg = null;
    let beamGrad = null;
    let beamArc = null;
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

    function readQuotaPct() {
      try {
        const raw = localStorage.getItem('agy_quota_cache_v1');
        if (!raw) return null;
        const cache = JSON.parse(raw);
        if (!cache || !Array.isArray(cache.groups) || !cache.groups.length) return null;
        const gem = cache.groups.find((g) => /gemini/i.test(String(g.fullLabel || g.label || g.name || ''))) || cache.groups[0];
        if (!gem) return null;
        const p5 = gem.fiveHour && typeof gem.fiveHour.pct === 'number' ? gem.fiveHour.pct : null;
        const pw = gem.weekly && typeof gem.weekly.pct === 'number' ? gem.weekly.pct : null;
        const win = cfg.composerQuotaHaloWindow || 'auto';
        if (win === '5h') return p5 !== null ? { pct: p5, window: '5h' } : null;
        if (win === 'weekly') return pw !== null ? { pct: pw, window: 'weekly' } : null;
        if (p5 !== null && pw !== null) return p5 <= pw ? { pct: p5, window: '5h' } : { pct: pw, window: 'weekly' };
        if (p5 !== null) return { pct: p5, window: '5h' };
        if (pw !== null) return { pct: pw, window: 'weekly' };
      } catch (e) {}
      return null;
    }

    function toneColors(pct) {
      if (pct < 20) return ['#DC2626', '#EF4444', '#F87171'];
      if (pct < 50) return ['#D97706', '#F59E0B', '#FBBF24'];
      return ['#0D9488', '#10B981', '#34D399'];
    }

    function resolvePalette(paletteName, quota) {
      if (paletteName === 'accent') {
        const primary = cfg.themePrimary || '#e08e55';
        return [primary, '#ffffff', primary];
      }
      if (paletteName === 'quota' && quota) {
        return toneColors(quota.pct);
      }
      return PALETTES[paletteName] || PALETTES.gemini;
    }

    function isAgentWorking() {
      if (Date.now() < previewUntil) return true;
      return Boolean(document.querySelector(STOP_BTN_SEL));
    }

    function syncPausedState() {
      const paused = document.hidden || !document.hasFocus();
      if (paused) document.documentElement.setAttribute('data-agy-beam-paused', '1');
      else document.documentElement.removeAttribute('data-agy-beam-paused');
    }

    function roundedRectPath(w, h, r, pad) {
      const cr = Math.max(4, Math.min(r, w / 2, h / 2));
      const l = pad, t = pad, ri = pad + w, b = pad + h;
      return `M ${l + cr} ${t} H ${ri - cr} A ${cr} ${cr} 0 0 1 ${ri} ${t + cr} V ${b - cr} A ${cr} ${cr} 0 0 1 ${ri - cr} ${b} H ${l + cr} A ${cr} ${cr} 0 0 1 ${l} ${b - cr} V ${t + cr} A ${cr} ${cr} 0 0 1 ${l + cr} ${t} Z`;
    }

    function clearOverlay() {
      if (roRaf && typeof cancelAnimationFrame === 'function') {
        cancelAnimationFrame(roRaf);
        roRaf = 0;
      }
      if (ro) {
        try { ro.disconnect(); } catch (e) {}
        ro = null;
      }
      if (overlayEl) {
        overlayEl.remove();
        overlayEl = null;
      }
      if (hostEl && hostPrevPosition !== null) {
        try { hostEl.style.position = hostPrevPosition; } catch (e) {}
      }
      hostEl = null;
      hostPrevPosition = null;
      cachedBox = null;
      lastMountMask = '';
      lastGeomKey = '';
      lastStateKey = '';
      lastHaloColsKey = '';
      lastBeamColsKey = '';
      haloSvg = null;
      haloGrad = null;
      haloTrack = null;
      haloArc = null;
      beamSvg = null;
      beamGrad = null;
      beamArc = null;
    }

    function findComposerTarget() {
      for (const sel of COMPOSER_SELECTORS) {
        const list = typeof document.querySelectorAll === 'function' ? document.querySelectorAll(sel) : [];
        for (const el of list) {
          if (!el || el.isConnected === false) continue;
          if (typeof el.closest === 'function' && el.closest('[role="dialog"], [aria-modal="true"]')) continue;
          const rect = typeof el.getBoundingClientRect === 'function' ? el.getBoundingClientRect() : null;
          if (rect && rect.width >= 40 && rect.height >= 24) return el;
        }
      }
      return null;
    }

    function measureHost(target) {
      const rect = target.getBoundingClientRect();
      if (!rect || rect.width < 40 || rect.height < 24) return null;
      const cs = getComputedStyle(target);
      const radius = parseFloat(cs.borderRadius) || 14;
      const borderTop = parseFloat(cs.borderTopWidth) || 0;
      const borderLeft = parseFloat(cs.borderLeftWidth) || 0;
      return { w: rect.width, h: rect.height, r: radius, bt: borderTop, bl: borderLeft };
    }

    function fillGradientStops(gradEl, cols) {
      if (!gradEl) return;
      const NS = 'http://www.w3.org/2000/svg';
      gradEl.textContent = '';
      cols.forEach((col, i) => {
        const off = cols.length > 1 ? Math.round((i / (cols.length - 1)) * 100) : 0;
        const stop = document.createElementNS(NS, 'stop');
        stop.setAttribute('offset', `${off}%`);
        stop.setAttribute('stop-color', col);
        gradEl.appendChild(stop);
      });
    }

    function renderComposerOverlay(forceMeasure = false) {
      if (disposed) return;
      const needComposer = Boolean(cfg.composerWorkingBeam || cfg.composerQuotaHalo);
      if (!needComposer) {
        clearOverlay();
        return;
      }
      const target = (!forceMeasure && hostEl && hostEl.isConnected !== false) ? hostEl : findComposerTarget();
      if (!target) {
        clearOverlay();
        return;
      }
      if (hostEl !== target) {
        clearOverlay();
        hostEl = target;
        const pos = getComputedStyle(target).position;
        if (pos === 'static') {
          hostPrevPosition = target.style.position;
          target.style.position = 'relative';
        }
        overlayEl = document.createElement('div');
        overlayEl.className = OVERLAY_CLASS;
        overlayEl.setAttribute('data-agy-owned', '1');
        overlayEl.setAttribute('aria-hidden', 'true');
        target.appendChild(overlayEl);
        if (typeof ResizeObserver === 'function') {
          ro = new ResizeObserver(() => {
            if (typeof requestAnimationFrame === 'function') {
              if (roRaf) return;
              roRaf = requestAnimationFrame(() => {
                roRaf = 0;
                if (disposed || hostEl !== target) return;
                cachedBox = measureHost(target);
                renderComposerOverlay(false);
              });
            } else {
              cachedBox = measureHost(target);
              renderComposerOverlay(false);
            }
          });
          ro.observe(target);
        }
        cachedBox = measureHost(target);
      } else if (forceMeasure || !cachedBox || !ro) {
        cachedBox = measureHost(target);
      }

      if (!cachedBox) return;
      const { w, h, r: radius, bt = 0, bl = 0 } = cachedBox;
      const working = Boolean(cfg.composerWorkingBeam && isAgentWorking());
      const quota = (cfg.composerQuotaHalo || cfg.composerWorkingBeamPalette === 'quota') ? readQuotaPct() : null;
      const speedScale = Math.max(0.25, Math.min(2, (Number(cfg.composerWorkingBeamSpeed) || 100) / 100));

      const wantHalo = Boolean(cfg.composerQuotaHalo && quota);
      const wantBeam = Boolean(cfg.composerWorkingBeam);
      const mountMask = `${wantHalo ? 1 : 0}|${wantBeam ? 1 : 0}`;
      const geomKey = `${w.toFixed(1)}|${h.toFixed(1)}|${radius.toFixed(1)}|${bt}|${bl}|${mountMask}`;
      const stateKey = [
        geomKey,
        working ? 1 : 0,
        cfg.composerWorkingBeamPalette,
        speedScale.toFixed(2),
        cfg.composerQuotaHaloTone,
        quota ? `${quota.window}:${Math.round(quota.pct)}` : 'none',
        cfg.themePrimary
      ].join('|');

      if (stateKey === lastStateKey) return;
      lastStateKey = stateKey;

      const NS = 'http://www.w3.org/2000/svg';
      const mk = (tag, attrs) => {
        const el = document.createElementNS(NS, tag);
        for (const [k, v] of Object.entries(attrs || {})) el.setAttribute(k, String(v));
        return el;
      };

      overlayEl.style.setProperty('--agy-beam-speed', String(speedScale));
      overlayEl.style.setProperty('--agy-beam-accent', cfg.themePrimary || '#e08e55');

      if (mountMask !== lastMountMask) {
        lastMountMask = mountMask;
        lastGeomKey = '';
        lastHaloColsKey = '';
        lastBeamColsKey = '';
        overlayEl.textContent = '';
        haloSvg = null;
        haloGrad = null;
        haloTrack = null;
        haloArc = null;
        beamSvg = null;
        beamGrad = null;
        beamArc = null;

        if (wantHalo) {
          haloSvg = mk('svg', { class: 'agy-beam-svg agy-halo-svg', fill: 'none', preserveAspectRatio: 'none' });
          const defs = mk('defs');
          haloGrad = mk('linearGradient', { id: 'agy-halo-grad', x1: '0%', y1: '0%', x2: '100%', y2: '100%' });
          defs.appendChild(haloGrad);
          haloSvg.appendChild(defs);
          haloTrack = mk('path', { class: 'agy-halo-track', 'stroke-width': '1.5' });
          haloSvg.appendChild(haloTrack);
          haloArc = mk('path', {
            class: 'agy-halo-arc',
            pathLength: '100',
            'stroke-width': '1.8',
            'stroke-linecap': 'round'
          });
          haloSvg.appendChild(haloArc);
          overlayEl.appendChild(haloSvg);
        }

        if (wantBeam) {
          beamSvg = mk('svg', { class: 'agy-beam-svg agy-beam-working', fill: 'none', preserveAspectRatio: 'none' });
          beamSvg.setAttribute('data-active', 'false');
          const defs = mk('defs');
          beamGrad = mk('linearGradient', { id: 'agy-working-grad', x1: '0%', y1: '0%', x2: '100%', y2: '100%' });
          defs.appendChild(beamGrad);
          beamSvg.appendChild(defs);
          beamArc = mk('path', {
            class: 'agy-beam-arc',
            pathLength: '100',
            stroke: 'url(#agy-working-grad)',
            'stroke-width': '2.2',
            'stroke-linecap': 'round',
            'stroke-dasharray': '28 72'
          });
          beamSvg.appendChild(beamArc);
          overlayEl.appendChild(beamSvg);
        }
      }

      if (geomKey !== lastGeomKey) {
        lastGeomKey = geomKey;
        const pad = 4;
        overlayEl.style.top = `${-(pad + bt)}px`;
        overlayEl.style.left = `${-(pad + bl)}px`;
        overlayEl.style.width = `${(w + pad * 2).toFixed(2)}px`;
        overlayEl.style.height = `${(h + pad * 2).toFixed(2)}px`;
        const d = roundedRectPath(w, h, radius, pad);
        const vb = `0 0 ${(w + pad * 2).toFixed(1)} ${(h + pad * 2).toFixed(1)}`;
        if (haloSvg) {
          haloSvg.setAttribute('viewBox', vb);
          haloTrack.setAttribute('d', d);
          haloArc.setAttribute('d', d);
        }
        if (beamSvg) {
          beamSvg.setAttribute('viewBox', vb);
          beamArc.setAttribute('d', d);
        }
      }

      if (haloSvg && haloArc && quota) {
        const pct = Math.max(0, Math.min(100, quota.pct));
        const isMono = cfg.composerQuotaHaloTone === 'monochrome';
        if (working) haloSvg.setAttribute('data-dimmed', 'true');
        else haloSvg.removeAttribute('data-dimmed');
        if (!isMono) {
          const haloCols = toneColors(pct);
          const haloKey = haloCols.join(',');
          if (haloKey !== lastHaloColsKey) {
            lastHaloColsKey = haloKey;
            fillGradientStops(haloGrad, haloCols);
          }
        }
        haloArc.setAttribute('stroke', isMono ? 'rgba(244,244,245,0.45)' : 'url(#agy-halo-grad)');
        haloArc.setAttribute('stroke-opacity', pct <= 0.5 ? '0' : '1');
        haloArc.setAttribute('stroke-dasharray', pct >= 99.5 ? '100 0' : `${pct.toFixed(1)} 100`);
        haloArc.setAttribute('stroke-dashoffset', pct >= 99.5 ? '0' : String(-(100 - pct)));
      }

      if (beamSvg && beamGrad) {
        const beamCols = resolvePalette(cfg.composerWorkingBeamPalette, quota);
        const beamKey = beamCols.join(',');
        if (beamKey !== lastBeamColsKey) {
          lastBeamColsKey = beamKey;
          fillGradientStops(beamGrad, beamCols);
        }
        beamSvg.setAttribute('data-active', working ? 'true' : 'false');
      }
    }

    function clearSidebarBeams() {
      document.querySelectorAll('.agy-sb-beam-layer').forEach((el) => el.remove());
      document.querySelectorAll('[data-agy-sb-running]').forEach((el) => {
        el.removeAttribute('data-agy-sb-running');
        el.removeAttribute('data-agy-sb-state');
      });
    }

    function syncSidebarBeams() {
      if (disposed || !cfg.sidebarRunningBeam) {
        clearSidebarBeams();
        return;
      }
      const nextStyle = cfg.sidebarRunningBeamStyle || 'sweep';
      if (nextStyle !== lastSbStyle) {
        lastSbStyle = nextStyle;
        document.documentElement.setAttribute('data-agy-sb-style', nextStyle);
      }
      const quota = cfg.composerWorkingBeamPalette === 'quota' ? readQuotaPct() : null;
      const cols = resolvePalette(cfg.composerWorkingBeamPalette, quota);
      const c1 = cols[0] || '#4285F4';
      const c2 = cols[Math.floor(cols.length / 2)] || '#9B72CB';
      const c3 = cols[cols.length - 1] || '#34A853';
      const colorKey = `${c1}|${c2}|${c3}`;
      if (colorKey !== lastSbColors) {
        lastSbColors = colorKey;
        document.documentElement.style.setProperty('--agy-sb-c1', c1);
        document.documentElement.style.setProperty('--agy-sb-c2', c2);
        document.documentElement.style.setProperty('--agy-sb-c3', c3);
      }

      const sidebar = document.querySelector('aside, [role="navigation"][aria-label="Sidebar"], [data-testid="sidebar-navigation-items"]');
      if (!sidebar) return;
      const activeRows = new Set();
      sidebar.querySelectorAll('.animate-spin, [data-status="running"], [data-running="true"], [aria-label*="Running" i], [aria-label*="Approval" i]').forEach((ind) => {
        const row = ind.closest('a, button, [role="listitem"], [role="treeitem"]');
        if (!row || row.closest('#agy-quota-sidebar-card')) return;
        activeRows.add(row);
        const waiting = /approval|confirm|waiting/i.test(row.textContent || '') || /approval|waiting/i.test(ind.getAttribute('aria-label') || '');
        if (row.getAttribute('data-agy-sb-running') !== 'true') {
          row.setAttribute('data-agy-sb-running', 'true');
        }
        if (waiting) {
          if (row.getAttribute('data-agy-sb-state') !== 'waiting') row.setAttribute('data-agy-sb-state', 'waiting');
        } else if (row.hasAttribute('data-agy-sb-state')) {
          row.removeAttribute('data-agy-sb-state');
        }
        if (!row.querySelector('.agy-sb-beam-layer')) {
          const layer = document.createElement('span');
          layer.className = 'agy-sb-beam-layer';
          layer.setAttribute('data-agy-owned', '1');
          const bar = document.createElement('span');
          bar.className = 'agy-sb-beam-bar';
          layer.appendChild(bar);
          row.appendChild(layer);
        }
      });
      sidebar.querySelectorAll('[data-agy-sb-running="true"]').forEach((row) => {
        if (!activeRows.has(row)) {
          row.removeAttribute('data-agy-sb-running');
          row.removeAttribute('data-agy-sb-state');
          const layer = row.querySelector('.agy-sb-beam-layer');
          if (layer) layer.remove();
        }
      });
    }

    function poll() {
      if (disposed || document.hidden) return;
      renderComposerOverlay(false);
      syncSidebarBeams();
    }

    function triggerPreview(ms = 4500) {
      if (disposed) return;
      const dur = Math.max(1000, Math.min(15000, ms));
      previewUntil = Date.now() + dur;
      clearTimeout(previewTimer);
      lastStateKey = '';
      renderComposerOverlay(false);
      previewTimer = setTimeout(() => {
        previewUntil = 0;
        lastStateKey = '';
        renderComposerOverlay(false);
      }, dur);
    }

    function applyConfig(next) {
      if (disposed || !next) return;
      Object.assign(cfg, next);
      if (!cfg.composerWorkingBeam && !cfg.composerQuotaHalo && !cfg.sidebarRunningBeam) {
        if (root.__AGY_CHANNELS__?.teardown) root.__AGY_CHANNELS__.teardown('borderBeam');
        else dispose();
        return;
      }
      lastStateKey = '';
      renderComposerOverlay(true);
      syncSidebarBeams();
    }

    function dispose() {
      if (disposed) return;
      disposed = true;
      ac.abort();
      clearInterval(tickTimer);
      clearTimeout(previewTimer);
      clearOverlay();
      clearSidebarBeams();
      document.documentElement.removeAttribute('data-agy-beam-paused');
      document.documentElement.removeAttribute('data-agy-sb-style');
      document.documentElement.style.removeProperty?.('--agy-sb-c1');
      document.documentElement.style.removeProperty?.('--agy-sb-c2');
      document.documentElement.style.removeProperty?.('--agy-sb-c3');
      if (root.__AGY_BEAM_PREVIEW__ === triggerPreview) delete root.__AGY_BEAM_PREVIEW__;
      const st = document.getElementById(STYLE_ID);
      if (st) st.remove();
    }

    ensureStyle();
    syncPausedState();
    root.__AGY_BEAM_PREVIEW__ = triggerPreview;
    document.addEventListener('visibilitychange', () => { syncPausedState(); if (!document.hidden) poll(); }, { signal: ac.signal });
    window.addEventListener('focus', () => { syncPausedState(); poll(); }, { signal: ac.signal });
    window.addEventListener('blur', syncPausedState, { signal: ac.signal });
    window.addEventListener('storage', (ev) => {
      if (ev.key === 'agy_quota_cache_v1') { lastStateKey = ''; renderComposerOverlay(false); }
    }, { signal: ac.signal });
    tickTimer = setInterval(poll, 750);
    poll();

    return { applyConfig, dispose };
  }

  if (root.__AGY_CHANNELS__?.register) {
    root.__AGY_CHANNELS__.register('borderBeam', createBorderBeamController);
  } else {
    createBorderBeamController();
  }
})(typeof window !== 'undefined' ? window : globalThis);
