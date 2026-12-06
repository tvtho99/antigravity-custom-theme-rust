/* Antigravity Pure-Rust Theme Engine — Lightweight Reasoning Effort Slider (Clean-Room MIT) */
(function (root) {
  'use strict';
  if (!root || typeof document === 'undefined') return;

  const STYLE_ID = 'agy-effort-slider-css';
  const MEM_KEY = 'agy_effort_model_map_v1';
  const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

  const CSS = [
    '.agy-eff-wrap{margin:6px 8px 8px;padding:8px 10px;border-radius:10px;background:rgba(255,255,255,0.04);border:1px solid rgba(255,255,255,0.10);font-family:system-ui,-apple-system,sans-serif;}',
    '.agy-eff-hdr{display:flex;align-items:center;justify-content:space-between;font-size:11px;color:#cbd5e1;margin-bottom:6px;}',
    '.agy-eff-badge{font-weight:600;color:#fbbf24;}',
    '.agy-eff-range{width:100%;accent-color:#60a5fa;cursor:pointer;height:5px;}',
    '.agy-eff-ticks{display:flex;justify-content:space-between;margin-top:4px;font-size:10px;color:#94a3b8;}'
  ].join('');

  function createEffortSliderController() {
    let disposed = false;
    let memoryEnabled = true;
    let mo = null;
    let scanTimer = 0;

    function ensureStyle() {
      if (!document.getElementById(STYLE_ID)) {
        const s = document.createElement('style');
        s.id = STYLE_ID;
        s.setAttribute('data-agy-owned', '1');
        s.textContent = CSS;
        (document.head || document.documentElement).appendChild(s);
      }
    }

    function readMemory() {
      try {
        const parsed = JSON.parse(localStorage.getItem(MEM_KEY) || '{}');
        const safe = Object.create(null);
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          for (const [k, v] of Object.entries(parsed)) {
            if (!FORBIDDEN_KEYS.has(k) && typeof v === 'string') safe[k] = v;
          }
        }
        return safe;
      } catch (e) {
        return Object.create(null);
      }
    }

    function writeMemory(modelKey, label) {
      if (!memoryEnabled || !modelKey || FORBIDDEN_KEYS.has(modelKey)) return;
      try {
        const map = readMemory();
        map[modelKey] = label;
        localStorage.setItem(MEM_KEY, JSON.stringify(map));
      } catch (e) {}
    }

    function enhanceEffortGroups() {
      const panel = document.querySelector('[data-testid="model-selector-panel"]');
      if (!panel) return;
      const group = panel.querySelector('[data-testid="model-selector-effort-group"]');
      if (!group || group.dataset.agyEffEnhanced === '1') return;
      const options = Array.from(group.querySelectorAll('[data-testid="model-selector-effort-option"]'));
      if (options.length < 2) return;

      group.dataset.agyEffEnhanced = '1';
      const labels = options.map((o) => (o.textContent || '').trim() || 'Tier');
      let curIdx = options.findIndex((o) => o.getAttribute('aria-selected') === 'true' || o.getAttribute('data-state') === 'checked');
      if (curIdx < 0) curIdx = 0;

      const wrap = document.createElement('div');
      wrap.className = 'agy-eff-wrap';
      wrap.setAttribute('data-agy-owned', '1');

      const hdr = document.createElement('div');
      hdr.className = 'agy-eff-hdr';
      const lbl = document.createElement('span');
      lbl.textContent = 'Reasoning Effort';
      const badge = document.createElement('span');
      badge.className = 'agy-eff-badge';
      badge.textContent = labels[curIdx];
      hdr.appendChild(lbl);
      hdr.appendChild(badge);

      const range = document.createElement('input');
      range.type = 'range';
      range.className = 'agy-eff-range';
      range.min = '0';
      range.max = String(options.length - 1);
      range.step = '1';
      range.value = String(curIdx);

      const ticks = document.createElement('div');
      ticks.className = 'agy-eff-ticks';
      labels.forEach((t) => {
        const sp = document.createElement('span');
        sp.textContent = t;
        ticks.appendChild(sp);
      });

      range.addEventListener('input', () => {
        const idx = Number(range.value);
        badge.textContent = labels[idx] || '';
      });
      range.addEventListener('change', () => {
        const idx = Number(range.value);
        const opt = options[idx];
        badge.textContent = labels[idx] || '';
        if (opt && typeof opt.click === 'function') {
          opt.click();
          const trig = document.querySelector('[data-testid="model-selector-trigger"]');
          const modelKey = (trig ? trig.textContent : '').trim().slice(0, 64);
          writeMemory(modelKey, labels[idx]);
        }
      });

      wrap.appendChild(hdr);
      wrap.appendChild(range);
      wrap.appendChild(ticks);
      group.insertAdjacentElement('beforebegin', wrap);
    }

    function scheduleScan() {
      if (disposed || scanTimer) return;
      scanTimer = setTimeout(() => {
        scanTimer = 0;
        if (!disposed) enhanceEffortGroups();
      }, 90);
    }

    const IGNORED_EFF_SEL = '[data-side-panel-body="true"], [data-testid="conversation-view"], [data-agy-owned="1"], .monaco-editor, .xterm';

    function onMutations(mutations) {
      if (disposed || scanTimer) return;
      for (let i = 0; i < mutations.length; i++) {
        const m = mutations[i];
        if (!m.addedNodes || m.addedNodes.length === 0) continue;
        const t = m.target;
        if (t && t.nodeType === 1 && typeof t.closest === 'function' && t.closest(IGNORED_EFF_SEL)) {
          continue;
        }
        for (let j = 0; j < m.addedNodes.length; j++) {
          if (m.addedNodes[j] && m.addedNodes[j].nodeType === 1) {
            scheduleScan();
            return;
          }
        }
      }
    }

    function applyConfig(next) {
      if (disposed || !next || typeof next !== 'object') return;
      if (next.effortSlider === false) {
        if (root.__AGY_CHANNELS__?.teardown) root.__AGY_CHANNELS__.teardown('effortSlider');
        else dispose();
        return;
      }
      if (typeof next.effortMemory === 'boolean') memoryEnabled = next.effortMemory;
    }

    function dispose() {
      if (disposed) return;
      disposed = true;
      if (scanTimer) { clearTimeout(scanTimer); scanTimer = 0; }
      if (mo) { mo.disconnect(); mo = null; }
      document.querySelectorAll('.agy-eff-wrap').forEach((n) => n.remove());
      document.querySelectorAll('[data-agy-eff-enhanced]').forEach((n) => delete n.dataset.agyEffEnhanced);
      const st = document.getElementById(STYLE_ID);
      if (st) st.remove();
    }

    ensureStyle();
    mo = new MutationObserver(onMutations);
    mo.observe(document.body, { childList: true, subtree: true });
    scheduleScan();

    return { applyConfig, dispose };
  }

  if (root.__AGY_CHANNELS__?.register) {
    root.__AGY_CHANNELS__.register('effortSlider', createEffortSliderController);
  } else {
    createEffortSliderController();
  }
})(typeof window !== 'undefined' ? window : globalThis);
