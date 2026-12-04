/* Antigravity Pure-Rust Theme Engine — 2D Flat Periodic Model Picker (Pure DOM, 0 WebGL2, Clean-Room MIT) */
(function (root) {
  'use strict';
  if (!root || typeof document === 'undefined') return;

  const STYLE_ID = 'agy-periodic-2d-css';
  const MODAL_ID = 'agy-periodic-2d-backdrop';
  const HOLD_MS = 420;

  const CSS = [
    '#agy-periodic-2d-backdrop{position:fixed;inset:0;z-index:100004;display:flex;align-items:center;justify-content:center;background:rgba(8,10,14,0.68);font-family:system-ui,-apple-system,sans-serif;}',
    '.agy-p2d-panel{width:min(760px,92vw);max-height:82vh;overflow:auto;padding:18px 20px;border-radius:16px;background:rgba(15,16,22,0.97);border:1px solid rgba(255,255,255,0.14);box-shadow:0 24px 64px rgba(0,0,0,0.75);}',
    '.agy-p2d-hdr{display:flex;align-items:center;justify-content:space-between;margin-bottom:14px;color:#f4f4f5;}',
    '.agy-p2d-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(132px,1fr));gap:10px;}',
    '.agy-p2d-tile{appearance:none;text-align:left;padding:10px 11px;border-radius:11px;border:1px solid rgba(255,255,255,0.12);background:rgba(255,255,255,0.04);color:#f4f4f5;cursor:pointer;display:flex;flex-direction:column;gap:4px;transition:transform 110ms ease,border-color 110ms ease,background-color 110ms ease;}',
    '.agy-p2d-tile:hover{transform:translateY(-2px);background:rgba(255,255,255,0.09);border-color:rgba(255,255,255,0.3);}',
    '.agy-p2d-tile[data-active="1"]{border-color:#60a5fa;background:rgba(96,165,250,0.14);}',
    '.agy-p2d-sym{font-size:19px;font-weight:700;letter-spacing:-0.02em;}',
    '.agy-p2d-name{font-size:11.5px;color:#d4d4d8;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}',
    '.agy-p2d-fam{font-size:10px;text-transform:uppercase;letter-spacing:0.06em;opacity:0.75;}'
  ].join('');

  function classifyModel(label) {
    const low = label.toLowerCase();
    if (/claude|sonnet|opus|haiku/.test(low)) return { sym: /opus/.test(low) ? 'Op' : /haiku/.test(low) ? 'Hk' : 'Sn', fam: 'Anthropic', color: '#f59e0b' };
    if (/gemini|flash|pro/.test(low)) return { sym: /flash/.test(low) ? 'Fl' : 'Gm', fam: 'Gemini', color: '#60a5fa' };
    if (/gpt|o1|o3|o4|codex/.test(low)) return { sym: /codex/.test(low) ? 'Cx' : 'Gp', fam: 'OpenAI', color: '#34d399' };
    if (/deepseek/.test(low)) return { sym: 'Ds', fam: 'DeepSeek', color: '#38bdf8' };
    if (/orchestrator|auto/.test(low)) return { sym: 'Or', fam: 'Orchestrator', color: '#c084fc' };
    const clean = label.replace(/[^a-zA-Z0-9]/g, '');
    return { sym: (clean.slice(0, 2) || 'Ai'), fam: 'Model', color: '#cbd5e1' };
  }

  function createPeriodicPickerController() {
    let disposed = false;
    let holdTimer = 0;
    let modalEl = null;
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

    function closeModal() {
      if (modalEl) { modalEl.remove(); modalEl = null; }
    }

    async function openPicker(triggerBtn) {
      closeModal();
      const activeText = (triggerBtn.textContent || '').trim();
      // Open native panel briefly to read live available models cleanly
      let openedNative = false;
      let panel = document.querySelector('[data-testid="model-selector-panel"]');
      if (!panel && typeof triggerBtn.click === 'function') {
        triggerBtn.click();
        openedNative = true;
        await new Promise((r) => setTimeout(r, 90));
        if (disposed) return;
        panel = document.querySelector('[data-testid="model-selector-panel"]');
      }
      const items = panel
        ? Array.from(panel.querySelectorAll('[data-testid="model-selector-item"], [data-testid="model-selector-orchestrator"], [role="option"]'))
        : [];
      const models = items.map((el) => ({
        label: (el.textContent || '').replace(/\s+/g, ' ').trim(),
        el,
      })).filter((m) => m.label.length > 0 && m.label.length < 90);

      const backdrop = document.createElement('div');
      backdrop.id = MODAL_ID;
      backdrop.setAttribute('data-agy-owned', '1');
      backdrop.addEventListener('click', (e) => {
        if (e.target === backdrop) {
          closeModal();
          if (openedNative && document.querySelector('[data-testid="model-selector-panel"]')) triggerBtn.click();
        }
      });

      const box = document.createElement('div');
      box.className = 'agy-p2d-panel';
      const hdr = document.createElement('div');
      hdr.className = 'agy-p2d-hdr';
      const ttl = document.createElement('div');
      ttl.style.cssText = 'font-size:15px;font-weight:600;';
      ttl.textContent = '2D Periodic Model Picker';
      const sub = document.createElement('span');
      sub.style.cssText = 'font-size:11.5px;color:#94a3b8;';
      sub.textContent = `${models.length} model(s) · Pure DOM (0 WebGL)`;
      hdr.appendChild(ttl);
      hdr.appendChild(sub);
      box.appendChild(hdr);

      const grid = document.createElement('div');
      grid.className = 'agy-p2d-grid';

      models.forEach((m, idx) => {
        const meta = classifyModel(m.label);
        const tile = document.createElement('button');
        tile.type = 'button';
        tile.className = 'agy-p2d-tile';
        if (activeText && m.label.toLowerCase().includes(activeText.toLowerCase())) {
          tile.setAttribute('data-active', '1');
        }
        const fam = document.createElement('div');
        fam.className = 'agy-p2d-fam';
        fam.style.color = meta.color;
        fam.textContent = `${idx + 1} · ${meta.fam}`;
        const sym = document.createElement('div');
        sym.className = 'agy-p2d-sym';
        sym.style.color = meta.color;
        sym.textContent = meta.sym;
        const name = document.createElement('div');
        name.className = 'agy-p2d-name';
        name.textContent = m.label;
        name.title = m.label;
        tile.appendChild(fam);
        tile.appendChild(sym);
        tile.appendChild(name);
        tile.addEventListener('click', () => {
          closeModal();
          if (m.el && m.el.isConnected && typeof m.el.click === 'function') {
            m.el.click();
          }
        });
        grid.appendChild(tile);
      });

      if (!models.length) {
        const empty = document.createElement('div');
        empty.style.cssText = 'color:#94a3b8;font-size:12.5px;padding:12px 0;';
        empty.textContent = 'No model items detected. Open the native model selector once and retry.';
        box.appendChild(empty);
      } else {
        box.appendChild(grid);
      }

      backdrop.appendChild(box);
      document.body.appendChild(backdrop);
      modalEl = backdrop;
    }

    function cancelHold() {
      if (holdTimer) { clearTimeout(holdTimer); holdTimer = 0; }
    }

    document.addEventListener('pointerdown', (ev) => {
      if (disposed || ev.button !== 0) return;
      const target = ev.target && ev.target.nodeType === 1 ? ev.target : null;
      const btn = target && target.closest('[data-testid="model-selector-trigger"]');
      if (!btn) return;
      cancelHold();
      holdTimer = setTimeout(() => {
        holdTimer = 0;
        openPicker(btn);
      }, HOLD_MS);
    }, { capture: true, signal: ac.signal });

    document.addEventListener('pointerup', cancelHold, { capture: true, signal: ac.signal });
    document.addEventListener('pointercancel', cancelHold, { capture: true, signal: ac.signal });
    document.addEventListener('keydown', (ev) => { if (ev.key === 'Escape') closeModal(); }, { signal: ac.signal });

    function applyConfig(next) {
      if (disposed) return;
      if (next && next.periodicPicker === false) {
        if (root.__AGY_CHANNELS__?.teardown) root.__AGY_CHANNELS__.teardown('periodicPicker');
        else dispose();
      }
    }

    function dispose() {
      if (disposed) return;
      disposed = true;
      ac.abort();
      cancelHold();
      closeModal();
      const st = document.getElementById(STYLE_ID);
      if (st) st.remove();
    }

    ensureStyle();
    return { applyConfig, dispose };
  }

  if (root.__AGY_CHANNELS__?.register) {
    root.__AGY_CHANNELS__.register('periodicPicker', createPeriodicPickerController);
  } else {
    createPeriodicPickerController();
  }
})(typeof window !== 'undefined' ? window : globalThis);
