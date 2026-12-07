/* Antigravity Pure-Rust Theme Engine — Host Performance Accelerator & Battery Guard (Ch26, Clean-Room MIT) */
(function (root) {
  'use strict';
  if (!root || typeof document === 'undefined') return;

  const STYLE_ID = 'agy-host-perf-css';
  const ATTR_HP = 'data-agy-host-perf';
  const ATTR_OFF = 'data-agy-hp-offscreen';
  const ATTR_HIST = 'data-agy-hp-hist';
  const ATTR_BLUR = 'data-agy-hp-blur';
  const ATTR_BATT = 'data-agy-battery-saving';

  const ANIM_CLASSES = ['shimmer-text-mask', 'shimmer-text-track', 'shimmer-text-content', 'skeleton-shimmer', 'animate-spin', 'animate-pulse', 'animate-bounce'];
  const ANIM_SEL = `${ANIM_CLASSES.map((c) => '.' + c).join(',')},[data-agent-state-dot]`;
  const EXEMPT_SEL = '[data-testid="status-task-running"],[data-testid="status-loading-spinner"],[data-testid="input-cancel-button"],[data-testid="stop-button"],[data-testid="agent-input-box"],.surface-composer-card';
  const TURN_SEL = '[data-testid="assistant-message"],[data-testid="user-message"],[data-testid="conversation-turn"],[data-testid="agent-response"],[data-testid="user-input-step"]';
  const SNOW_SEL = '[data-testid="holiday-snow-overlay"],[data-testid="holiday-frost-overlay"]';
  const LARGE_DATA_LEN = 120000;
  const LARGE_AREA = 360000;

  // Safe layout/style containment only; avoids paint clipping or auto visibility scroll jumps
  const CSS = [
    'html[data-agy-host-perf="1"] :is([data-testid="conversation-row-sidebar"],[data-testid="conversation-row-history"]){contain:layout style;}',
    'html[data-agy-host-perf="1"] [data-agy-hp-offscreen="1"][aria-expanded="false"]:not(pre):not(code){contain:layout style;}',
    'html[data-agy-host-perf="1"] [data-agy-hp-offscreen="1"]{animation-play-state:paused !important;}',
    'html[data-agy-host-perf="1"][data-agy-stream-active="1"] [data-testid="conversation-view"] [data-agy-hp-hist="1"] :is(.shimmer-text-mask,.shimmer-text-track,.skeleton-shimmer,.animate-spin,.animate-pulse,.animate-bounce){animation-play-state:paused !important;}',
    /* Only pause host animations on window blur in explicit performance mode (never freeze spinners in balanced/quality) */
    'html[data-agy-host-perf="1"][data-agy-perf-mode="performance"][data-agy-hp-blur="1"] :is(.shimmer-text-mask,.shimmer-text-track,.skeleton-shimmer,.animate-pulse,.animate-bounce){animation-play-state:paused !important;}',
    'html[data-agy-host-perf="1"][data-agy-perf-mode="performance"] :is([data-testid="holiday-snow-overlay"],[data-testid="holiday-frost-overlay"]){visibility:hidden !important;pointer-events:none !important;}',
    'html[data-agy-host-perf="1"][data-agy-hp-blur="1"] :is([data-testid="holiday-snow-overlay"],[data-testid="holiday-frost-overlay"]){visibility:hidden !important;}'
  ].join('\n');

  function createHostPerfController() {
    let disposed = false;
    let hostPerfEnabled = true;
    let batterySaverEnabled = false;
    let perfMode = 'balanced';
    let savedPerfBeforeBattery = null;
    let batteryRef = null;
    let unsubBus = null;
    let fallbackMo = null;
    let scanTimer = 0;

    const ac = new AbortController();
    const visUnsubs = new Map();
    const offscreenNodes = new Set();
    const histNodes = new Set();
    const touchedImgs = new WeakMap();

    function ensureStyle() {
      if (!document.getElementById(STYLE_ID)) {
        const s = document.createElement('style');
        s.id = STYLE_ID;
        s.setAttribute('data-agy-owned', '1');
        s.textContent = CSS;
        (document.head || document.documentElement).appendChild(s);
      }
    }

    function syncBlurFlag() {
      const rootEl = document.documentElement;
      if (!rootEl) return;
      const blurred = Boolean(document.hidden || (typeof document.hasFocus === 'function' && !document.hasFocus()));
      if (blurred) rootEl.setAttribute(ATTR_BLUR, '1');
      else rootEl.removeAttribute(ATTR_BLUR);
    }

    function isExemptNode(el) {
      if (!el || typeof el.closest !== 'function') return true;
      if (el.closest(EXEMPT_SEL)) return true;
      return false;
    }

    function reconcileTrackedAnimations() {
      if (disposed || !hostPerfEnabled) return;
      const bus = root.__AGY_DOM_BUS__;
      const nodes = document.querySelectorAll(ANIM_SEL);
      const live = new Set();
      for (let i = 0; i < nodes.length; i++) {
        const el = nodes[i];
        if (!el || isExemptNode(el)) continue;
        live.add(el);
        if (!visUnsubs.has(el)) {
          if (bus && typeof bus.observeVisibility === 'function') {
            const unobs = bus.observeVisibility(el, (visible) => {
              if (disposed || el.isConnected === false) return;
              if (!visible && !isExemptNode(el)) {
                el.setAttribute(ATTR_OFF, '1');
                offscreenNodes.add(el);
              } else {
                el.removeAttribute(ATTR_OFF);
                offscreenNodes.delete(el);
              }
            }, { rootMargin: '120px 0px', threshold: 0 });
            visUnsubs.set(el, unobs);
          }
        }
      }
      for (const [prev, unobs] of Array.from(visUnsubs.entries())) {
        if (!live.has(prev) || prev.isConnected === false) {
          try { unobs(); } catch (e) {}
          try { prev?.removeAttribute?.(ATTR_OFF); } catch (e) {}
          visUnsubs.delete(prev);
          offscreenNodes.delete(prev);
        }
      }
    }

    function reconcileHistoricalTurns() {
      if (disposed || !hostPerfEnabled) return;
      const streaming = document.documentElement?.getAttribute?.('data-agy-stream-active') === '1';
      if (!streaming) {
        if (histNodes.size) {
          for (const n of histNodes) try { n.removeAttribute(ATTR_HIST); } catch (e) {}
          histNodes.clear();
        }
        return;
      }
      const conv = document.querySelector('[data-testid="conversation-view"]');
      if (!conv) return;
      const turns = Array.from(conv.querySelectorAll(TURN_SEL));
      const keepFrom = Math.max(0, turns.length - 2);
      const nextSet = new Set();
      for (let i = 0; i < keepFrom; i++) {
        const t = turns[i];
        if (t && !t.querySelector?.(EXEMPT_SEL)) nextSet.add(t);
      }
      for (const prev of Array.from(histNodes)) {
        if (!nextSet.has(prev)) {
          try { prev.removeAttribute(ATTR_HIST); } catch (e) {}
          histNodes.delete(prev);
        }
      }
      for (const node of nextSet) {
        if (node.getAttribute(ATTR_HIST) !== '1') node.setAttribute(ATTR_HIST, '1');
        histNodes.add(node);
      }
    }

    // Non-destructive large-image decoding='async' guardian (never mutates img.src)
    function guardLargeImages() {
      if (disposed || !hostPerfEnabled) return;
      const conv = document.querySelector('[data-testid="conversation-view"]');
      if (!conv) return;
      const imgs = conv.querySelectorAll('img');
      for (let i = 0; i < imgs.length; i++) {
        const img = imgs[i];
        if (!img || touchedImgs.has(img)) continue;
        if (img.srcset || img.closest?.('picture')) continue;
        const src = String(img.getAttribute?.('src') || '');
        if (/^data:image\/gif\b|\.gif(?:[?#]|$)/i.test(src)) continue;
        const area = (img.naturalWidth || 0) * (img.naturalHeight || 0);
        const isLarge = (src.startsWith('data:image/') && src.length >= LARGE_DATA_LEN) || area >= LARGE_AREA;
        if (isLarge && img.decoding !== 'async') {
          touchedImgs.set(img, img.getAttribute('decoding'));
          try { img.decoding = 'async'; } catch (e) {}
        }
      }
    }

    function runScan() {
      if (disposed || !hostPerfEnabled) return;
      reconcileTrackedAnimations();
      reconcileHistoricalTurns();
      guardLargeImages();
    }

    function scheduleScan() {
      if (disposed || scanTimer || !hostPerfEnabled) return;
      scanTimer = setTimeout(() => {
        scanTimer = 0;
        runScan();
      }, 150);
    }

    // Laptop unplugged battery saver (transiently applies performance mode without mutating config.json)
    function syncBatteryState() {
      if (disposed || !batterySaverEnabled || !batteryRef) return;
      const unplugged = batteryRef.charging === false;
      const rootEl = document.documentElement;
      const bus = root.__AGY_DOM_BUS__;
      if (unplugged) {
        if (savedPerfBeforeBattery === null) {
          savedPerfBeforeBattery = bus?.getPerfCaps?.()?.mode || perfMode;
        }
        rootEl?.setAttribute?.(ATTR_BATT, '1');
        bus?.setPerformanceMode?.('performance', { explicit: true });
      } else {
        rootEl?.removeAttribute?.(ATTR_BATT);
        if (savedPerfBeforeBattery !== null) {
          bus?.setPerformanceMode?.(savedPerfBeforeBattery, { explicit: true });
          savedPerfBeforeBattery = null;
        }
      }
    }

    function detachBattery() {
      if (batteryRef) {
        try { batteryRef.removeEventListener('chargingchange', syncBatteryState); } catch (e) {}
        batteryRef = null;
      }
      document.documentElement?.removeAttribute?.(ATTR_BATT);
      if (savedPerfBeforeBattery !== null) {
        root.__AGY_DOM_BUS__?.setPerformanceMode?.(savedPerfBeforeBattery, { explicit: true });
        savedPerfBeforeBattery = null;
      }
    }

    function attachBattery() {
      if (disposed || !batterySaverEnabled || batteryRef) return;
      if (typeof navigator === 'undefined' || typeof navigator.getBattery !== 'function') return;
      navigator.getBattery().then((bm) => {
        if (disposed || !batterySaverEnabled) return;
        batteryRef = bm;
        bm.addEventListener('chargingchange', syncBatteryState);
        syncBatteryState();
      }).catch(() => {});
    }

    window.addEventListener('blur', syncBlurFlag, { signal: ac.signal });
    window.addEventListener('focus', syncBlurFlag, { signal: ac.signal });
    document.addEventListener('visibilitychange', syncBlurFlag, { signal: ac.signal });

    function applyConfig(next) {
      if (disposed || !next || typeof next !== 'object') return;
      if (typeof next.hostPerf === 'boolean') hostPerfEnabled = next.hostPerf;
      if (typeof next.batterySaver === 'boolean') batterySaverEnabled = next.batterySaver;
      if (typeof next.performanceMode === 'string') {
        perfMode = next.performanceMode;
        root.__AGY_DOM_BUS__?.setPerformanceMode?.(perfMode);
      }
      if (!hostPerfEnabled && !batterySaverEnabled) {
        if (root.__AGY_CHANNELS__?.teardown) root.__AGY_CHANNELS__.teardown('hostPerf');
        else dispose();
        return;
      }
      if (hostPerfEnabled) {
        ensureStyle();
        document.documentElement?.setAttribute?.(ATTR_HP, '1');
        syncBlurFlag();
        scheduleScan();
      } else {
        document.documentElement?.removeAttribute?.(ATTR_HP);
      }
      if (batterySaverEnabled) attachBattery();
      else detachBattery();
    }

    function dispose() {
      if (disposed) return;
      disposed = true;
      ac.abort();
      if (scanTimer) { clearTimeout(scanTimer); scanTimer = 0; }
      if (unsubBus) { try { unsubBus(); } catch (e) {} unsubBus = null; }
      if (fallbackMo) { fallbackMo.disconnect(); fallbackMo = null; }
      detachBattery();
      for (const [el, unobs] of Array.from(visUnsubs.entries())) {
        try { unobs(); } catch (e) {}
        try { el?.removeAttribute?.(ATTR_OFF); } catch (e) {}
      }
      visUnsubs.clear();
      offscreenNodes.clear();
      for (const n of histNodes) try { n.removeAttribute(ATTR_HIST); } catch (e) {}
      histNodes.clear();
      document.documentElement?.removeAttribute?.(ATTR_HP);
      document.documentElement?.removeAttribute?.(ATTR_BLUR);
      const st = document.getElementById(STYLE_ID);
      if (st) st.remove();
    }

    const bus = root.__AGY_DOM_BUS__;
    if (bus && typeof bus.subscribe === 'function') {
      unsubBus = bus.subscribe('hostPerf', scheduleScan, { priority: 'low', throttleMs: 120, ignoreEditor: true, ignoreSidePanel: true });
    } else if (typeof MutationObserver !== 'undefined' && document.body) {
      fallbackMo = new MutationObserver(scheduleScan);
      fallbackMo.observe(document.body, { childList: true, subtree: true });
    }

    const initCfg = root.__AGY_CHANNELS__?.getContext?.() || (typeof agyChannelConfig === 'object' ? agyChannelConfig : {});
    applyConfig(initCfg);

    return { applyConfig, dispose, _scan: runScan };
  }

  if (root.__AGY_CHANNELS__?.register) {
    root.__AGY_CHANNELS__.register('hostPerf', createHostPerfController);
  } else {
    createHostPerfController();
  }
})(typeof window !== 'undefined' ? window : globalThis);
