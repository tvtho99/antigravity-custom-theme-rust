/* Antigravity Pure-Rust Theme Engine — 2D Flat Periodic Model Picker v2 (Shared Fiber, 0 WebGL2, Clean-Room MIT) */
(function (root) {
  'use strict';
  if (!root || typeof document === 'undefined') return;

  const STYLE_ID = 'agy-periodic-2d-css';
  const MODAL_ID = 'agy-periodic-2d-backdrop';
  const HOLD_MS = 380;

  const CSS = [
    '#agy-periodic-2d-backdrop{position:fixed;inset:0;z-index:100004;display:flex;align-items:center;justify-content:center;background:rgba(8,10,14,0.68);font-family:system-ui,-apple-system,sans-serif;}',
    '.agy-p2d-panel{width:min(780px,92vw);max-height:82vh;display:flex;flex-direction:column;gap:12px;padding:16px 18px;border-radius:16px;background:rgba(15,16,22,0.97);border:1px solid rgba(255,255,255,0.14);box-shadow:0 24px 64px rgba(0,0,0,0.75);}',
    '.agy-p2d-hdr{display:flex;align-items:center;justify-content:space-between;gap:10px;color:#f4f4f5;}',
    '.agy-p2d-search{width:220px;max-width:45%;background:rgba(255,255,255,0.06);border:1px solid rgba(255,255,255,0.14);border-radius:8px;color:#f4f4f5;font-size:12px;padding:5px 9px;outline:none;}',
    '.agy-p2d-search:focus{border-color:#60a5fa;}',
    '.agy-p2d-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(148px,1fr));gap:9px;overflow-y:auto;padding-right:2px;}',
    '.agy-p2d-tile{appearance:none;text-align:left;padding:10px 11px;border-radius:11px;border:1px solid rgba(255,255,255,0.12);background:rgba(255,255,255,0.04);color:#f4f4f5;cursor:pointer;display:flex;flex-direction:column;gap:5px;transition:transform 110ms ease,border-color 110ms ease,background-color 110ms ease;}',
    '.agy-p2d-tile:hover,.agy-p2d-tile:focus-visible{transform:translateY(-2px);background:rgba(255,255,255,0.09);border-color:rgba(255,255,255,0.3);outline:none;}',
    '.agy-p2d-tile[data-active="1"]{border-color:#60a5fa;background:rgba(96,165,250,0.14);}',
    '.agy-p2d-top{display:flex;align-items:center;justify-content:space-between;gap:6px;}',
    '.agy-p2d-sym{font-size:18px;font-weight:700;letter-spacing:-0.02em;}',
    '.agy-p2d-name{font-size:11.5px;color:#e4e4e7;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-weight:500;}',
    '.agy-p2d-fam{font-size:9.5px;text-transform:uppercase;letter-spacing:0.06em;opacity:0.75;}',
    '.agy-p2d-effs{display:flex;flex-wrap:wrap;gap:3px;margin-top:2px;}',
    '.agy-p2d-eff{appearance:none;border:1px solid rgba(255,255,255,0.14);background:rgba(255,255,255,0.06);color:#cbd5e1;border-radius:5px;padding:1px 5px;font-size:9.5px;font-weight:600;cursor:pointer;}',
    '.agy-p2d-eff:hover{background:rgba(255,255,255,0.18);color:#fff;}',
    '.agy-p2d-eff[data-cur="1"]{border-color:#60a5fa;color:#93c5fd;background:rgba(96,165,250,0.2);}'
  ].join('');

  function classifyModel(label) {
    const low = label.toLowerCase();
    if (/claude|sonnet|opus|haiku/.test(low)) return { sym: /opus/.test(low) ? 'Op' : /haiku/.test(low) ? 'Hk' : 'Sn', fam: 'Anthropic', color: '#f59e0b' };
    if (/gemini|flash|pro|neon|carbon|argon/.test(low)) return { sym: /flash/.test(low) ? 'Fl' : /neon/.test(low) ? 'Ne' : 'Gm', fam: 'Gemini', color: '#60a5fa' };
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
    const tr = (en, vi) => (typeof root.__AGY_TR__ === 'function' ? root.__AGY_TR__(en, vi) : (root.__AGY_LANG__ === 'vi' ? vi : en));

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

    async function collectModels(triggerBtn) {
      const F = root.__AGY_MODEL_FIBER__;
      const ctx = F ? F.readFiberContext(triggerBtn) : null;
      if (F && ctx && Array.isArray(ctx.modelOptions) && ctx.modelOptions.length) {
        const mem = F.readMemoryStore();
        const families = new Map();
        const selectedLabel = ctx.selectedModel?.label || '';
        const selectedParsed = F.parseModelLabel(selectedLabel);

        for (let i = 0; i < ctx.modelOptions.length; i++) {
          const opt = ctx.modelOptions[i];
          if (!opt || opt.disabled || !opt.label) continue;
          const parsed = F.parseModelLabel(opt.label);
          const base = parsed ? parsed.base : opt.label;
          if (!families.has(base)) {
            const prof = F.resolveEffortProfile(ctx, base, mem.models);
            families.set(base, {
              base,
              label: base,
              active: Boolean(selectedLabel === opt.label || (selectedParsed && selectedParsed.base === base)),
              levels: prof && !prof.locked && prof.levels.length >= 2 ? prof.levels : [],
              defaultOpt: prof?.modelOption || opt,
              currentEffort: prof?.currentEffort || '',
              ctx,
            });
          }
        }
        return { mode: 'fiber', entries: Array.from(families.values()), openedNative: false };
      }

      // DOM fallback when React Fiber is unavailable
      let openedNative = false;
      let panel = document.querySelector('[data-testid="model-selector-panel"]');
      if (!panel && typeof triggerBtn.click === 'function') {
        triggerBtn.click();
        openedNative = true;
        await new Promise((r) => setTimeout(r, 90));
        if (disposed) return { mode: 'dom', entries: [], openedNative };
        panel = document.querySelector('[data-testid="model-selector-panel"]');
      }
      const activeText = (triggerBtn.textContent || '').trim().toLowerCase();
      const items = panel
        ? Array.from(panel.querySelectorAll('[data-testid="model-selector-item"], [data-testid="model-selector-orchestrator"], [data-testid="model-selector-effort-group"], [role="option"]'))
        : [];
      const entries = items
        .map((el) => ({
          base: (el.textContent || '').replace(/\s+/g, ' ').trim(),
          label: (el.textContent || '').replace(/\s+/g, ' ').trim(),
          active: Boolean(activeText && (el.textContent || '').toLowerCase().includes(activeText)),
          levels: [],
          el,
        }))
        .filter((m) => m.label.length > 0 && m.label.length < 90);
      return { mode: 'dom', entries, openedNative };
    }

    async function openPicker(triggerBtn) {
      closeModal();
      const F = root.__AGY_MODEL_FIBER__;
      const { mode, entries, openedNative } = await collectModels(triggerBtn);
      if (disposed) return;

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
      const leftHdr = document.createElement('div');
      const ttl = document.createElement('div');
      ttl.style.cssText = 'font-size:15px;font-weight:700;';
      ttl.textContent = '2D Periodic Model Picker';
      const sub = document.createElement('div');
      sub.style.cssText = 'font-size:11px;color:#94a3b8;';
      sub.textContent = `${entries.length} ${tr('model(s)', 'model')} · ${mode === 'fiber' ? 'Instant Fiber' : 'DOM'} · 0 WebGL`;
      leftHdr.append(ttl, sub);

      const search = document.createElement('input');
      search.type = 'search';
      search.className = 'agy-p2d-search';
      search.placeholder = tr('Filter models...', 'Lọc model...');
      hdr.append(leftHdr, search);
      box.appendChild(hdr);

      const grid = document.createElement('div');
      grid.className = 'agy-p2d-grid';

      const selectOption = (entry, overrideLevel) => {
        closeModal();
        if (mode === 'fiber' && F && entry.ctx) {
          const targetOpt = overrideLevel?.modelOption || entry.defaultOpt;
          if (overrideLevel && entry.base) {
            const mem = F.readMemoryStore();
            mem.models.set(entry.base, overrideLevel.effort);
            F.writeMemoryStore(mem.models, mem.orch);
          }
          F.commitOption(entry.ctx, targetOpt, false, false, triggerBtn);
        } else if (entry.el && entry.el.isConnected && typeof entry.el.click === 'function') {
          entry.el.click();
        }
      };

      function renderTiles(filterQuery) {
        grid.textContent = '';
        const q = String(filterQuery || '').trim().toLowerCase();
        const visible = q ? entries.filter((m) => m.label.toLowerCase().includes(q)) : entries;
        if (!visible.length) {
          const empty = document.createElement('div');
          empty.style.cssText = 'color:#94a3b8;font-size:12.5px;padding:12px 0;grid-column:1/-1;';
          empty.textContent = entries.length
            ? tr('No models match your filter.', 'Không tìm thấy model phù hợp.')
            : tr(
                'No model items detected. Open the native model selector once and retry.',
                'Chưa phát hiện danh sách model. Hãy mở bộ chọn model gốc một lần rồi thử lại.'
              );
          grid.appendChild(empty);
          return;
        }
        visible.forEach((m, idx) => {
          const meta = classifyModel(m.label);
          const tile = document.createElement('div');
          tile.className = 'agy-p2d-tile';
          tile.setAttribute('role', 'button');
          tile.tabIndex = 0;
          if (m.active) tile.setAttribute('data-active', '1');

          const top = document.createElement('div');
          top.className = 'agy-p2d-top';
          const fam = document.createElement('span');
          fam.className = 'agy-p2d-fam';
          fam.style.color = meta.color;
          fam.textContent = `${idx + 1} · ${meta.fam}`;
          const sym = document.createElement('span');
          sym.className = 'agy-p2d-sym';
          sym.style.color = meta.color;
          sym.textContent = meta.sym;
          top.append(fam, sym);

          const name = document.createElement('div');
          name.className = 'agy-p2d-name';
          name.textContent = m.label;
          name.title = m.label;

          tile.append(top, name);

          if (m.levels && m.levels.length >= 2) {
            const effRow = document.createElement('div');
            effRow.className = 'agy-p2d-effs';
            m.levels.forEach((lv) => {
              const btn = document.createElement('button');
              btn.type = 'button';
              btn.className = 'agy-p2d-eff';
              btn.textContent = lv.shortLabel || lv.label;
              if (lv.effort === m.currentEffort) btn.setAttribute('data-cur', '1');
              btn.addEventListener('click', (ev) => {
                ev.stopPropagation();
                selectOption(m, lv);
              });
              effRow.appendChild(btn);
            });
            tile.appendChild(effRow);
          }

          tile.addEventListener('click', () => selectOption(m, null));
          tile.addEventListener('keydown', (ev) => {
            if (ev.key === 'Enter' || ev.key === ' ') {
              ev.preventDefault();
              selectOption(m, null);
            }
          });
          grid.appendChild(tile);
        });
      }

      search.addEventListener('input', () => renderTiles(search.value));
      renderTiles('');
      box.appendChild(grid);
      backdrop.appendChild(box);
      document.body.appendChild(backdrop);
      modalEl = backdrop;
      search.focus();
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

    ['pointerup', 'pointercancel', 'pointerleave'].forEach((evt) => {
      document.addEventListener(evt, cancelHold, { capture: true, signal: ac.signal });
    });

    window.addEventListener('keydown', (ev) => {
      if (ev.key === 'Escape' && modalEl) {
        ev.preventDefault();
        closeModal();
      }
    }, { signal: ac.signal });

    function applyConfig(next) {
      if (disposed || !next || typeof next !== 'object') return;
      if (next.periodicPicker === false) {
        if (root.__AGY_CHANNELS__?.teardown) root.__AGY_CHANNELS__.teardown('periodicPicker');
        else dispose();
      }
    }

    function dispose() {
      if (disposed) return;
      disposed = true;
      cancelHold();
      ac.abort();
      closeModal();
      const st = document.getElementById(STYLE_ID);
      if (st) st.remove();
    }

    ensureStyle();
    return { applyConfig, dispose, openPicker };
  }

  if (root.__AGY_CHANNELS__?.register) {
    root.__AGY_CHANNELS__.register('periodicPicker', createPeriodicPickerController);
  } else {
    createPeriodicPickerController();
  }
})(typeof window !== 'undefined' ? window : globalThis);
