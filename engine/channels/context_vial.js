/* Antigravity Pure-Rust Theme Engine — 512K Context Vial 2D Water Physics & Quota Forecast (Clean-Room MIT) */
(function (root) {
  'use strict';
  if (!root || typeof document === 'undefined') return;

  const STYLE_ID = 'agy-context-vial-css';
  const VIAL_ID = 'agy-context-vial-btn';
  const POP_ID = 'agy-context-vial-pop';

  const CSS = [
    '#agy-context-vial-btn{position:fixed;right:20px;bottom:26px;z-index:9991;width:36px;height:56px;padding:0;border:1px solid rgba(255,255,255,0.16);border-radius:14px;background:rgba(14,15,22,0.82);cursor:pointer;display:flex;align-items:center;justify-content:center;box-shadow:0 10px 28px rgba(0,0,0,0.48);transition:transform 140ms ease,border-color 140ms ease;}',
    '#agy-context-vial-btn:hover{transform:translateY(-2px);border-color:rgba(255,255,255,0.34);}',
    '#agy-context-vial-pop{position:fixed;right:66px;bottom:26px;z-index:9992;width:250px;padding:12px 14px;border-radius:12px;background:rgba(14,15,22,0.96);border:1px solid rgba(255,255,255,0.14);box-shadow:0 18px 44px rgba(0,0,0,0.68);font-family:system-ui,-apple-system,sans-serif;color:#f4f4f5;font-size:12px;}',
    '.agy-vial-row{display:flex;justify-content:space-between;align-items:center;margin-top:6px;color:#cbd5e1;}',
    '.agy-vial-bar{height:5px;border-radius:99px;background:rgba(255,255,255,0.1);overflow:hidden;margin-top:4px;}',
    '.agy-vial-fill{height:100%;border-radius:99px;background:linear-gradient(90deg,#38bdf8,#818cf8);}'
  ].join('');

  function createContextVialController() {
    let disposed = false;
    let btnEl = null;
    let canvas = null;
    let ctx = null;
    let popEl = null;
    let rafId = 0;
    let fillLevel = 0.55;
    let targetFill = 0.55;
    let wavePhase = 0;
    let slosh = 0.4;
    let accentColor = '#38bdf8';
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

    function readQuotaInfo() {
      try {
        const raw = localStorage.getItem('agy_quota_cache_v1');
        if (!raw) return null;
        return JSON.parse(raw);
      } catch (e) {
        return null;
      }
    }

    function readGroupPct(g, kind) {
      if (!g || typeof g !== 'object') return null;
      const nested = g[kind];
      if (nested && typeof nested.pct === 'number' && Number.isFinite(nested.pct)) {
        return Math.max(0, Math.min(100, Math.round(nested.pct)));
      }
      const flat = kind === 'fiveHour' ? g.fiveHourPct : g.weeklyPct;
      if (typeof flat === 'number' && Number.isFinite(flat)) {
        return Math.max(0, Math.min(100, Math.round(flat)));
      }
      return null;
    }

    function computeFillFromQuota() {
      const q = readQuotaInfo();
      if (!q || !Array.isArray(q.groups) || !q.groups.length) return 0.65;
      let sum = 0;
      let count = 0;
      for (const g of q.groups) {
        const pct = readGroupPct(g, 'fiveHour') ?? readGroupPct(g, 'weekly');
        if (pct !== null) { sum += pct; count += 1; }
      }
      if (!count) return 0.65;
      return Math.max(0.08, Math.min(0.95, (sum / count) / 100));
    }

    function drawVial() {
      rafId = 0;
      if (disposed || !ctx || document.hidden || !document.hasFocus()) return;
      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);

      fillLevel += (targetFill - fillLevel) * 0.08;
      wavePhase += 0.11;
      slosh *= 0.965;

      const pad = 4;
      const iw = w - pad * 2;
      const ih = h - pad * 2;
      const surfY = pad + ih * (1 - fillLevel);

      ctx.save();
      ctx.beginPath();
      ctx.roundRect(pad, pad, iw, ih, 8);
      ctx.clip();

      // Liquid body with shallow-water sine surface
      ctx.beginPath();
      ctx.moveTo(pad, h);
      for (let x = 0; x <= iw; x += 2) {
        const nx = x / iw;
        const amp = (1.2 + slosh * 4.5);
        const y = surfY + Math.sin(nx * Math.PI * 2 + wavePhase) * amp;
        ctx.lineTo(pad + x, y);
      }
      ctx.lineTo(pad + iw, h);
      ctx.closePath();

      const grad = ctx.createLinearGradient(0, surfY, 0, h);
      grad.addColorStop(0, accentColor);
      grad.addColorStop(1, 'rgba(30, 58, 138, 0.85)');
      ctx.fillStyle = grad;
      ctx.fill();

      // Meniscus highlight
      ctx.strokeStyle = 'rgba(255,255,255,0.55)';
      ctx.lineWidth = 1.2;
      ctx.stroke();

      // Glass specular rim
      ctx.fillStyle = 'rgba(255,255,255,0.14)';
      ctx.fillRect(pad + 2, pad + 3, 3, ih - 6);
      ctx.restore();

      if (slosh > 0.04 || Math.abs(targetFill - fillLevel) > 0.005) {
        rafId = requestAnimationFrame(drawVial);
      }
    }

    function nudgeVial(impulse) {
      targetFill = computeFillFromQuota();
      slosh = Math.min(1.5, slosh + (impulse || 0.7));
      if (!rafId && !disposed && !document.hidden) {
        rafId = requestAnimationFrame(drawVial);
      }
    }

    function closePopover() {
      if (popEl) { popEl.remove(); popEl = null; }
    }

    function togglePopover() {
      if (popEl) { closePopover(); return; }
      const q = readQuotaInfo();
      const pop = document.createElement('div');
      pop.id = POP_ID;
      pop.setAttribute('data-agy-owned', '1');

      const hdr = document.createElement('div');
      hdr.style.cssText = 'font-weight:600;font-size:13px;display:flex;justify-content:space-between;';
      const title = document.createElement('span');
      title.textContent = '512K Context & Quota Vial';
      const pct = document.createElement('span');
      pct.style.color = accentColor;
      pct.textContent = `${Math.round(computeFillFromQuota() * 100)}%`;
      hdr.appendChild(title);
      hdr.appendChild(pct);
      pop.appendChild(hdr);

      const groups = (q && Array.isArray(q.groups)) ? q.groups : [];
      if (!groups.length) {
        const empty = document.createElement('div');
        empty.style.cssText = 'margin-top:8px;color:#94a3b8;font-size:11.5px;';
        empty.textContent = root.__AGY_LANG__ === 'vi' ? 'Đang chờ đồng bộ Quota HUD...' : 'Waiting for Quota HUD sync...';
        pop.appendChild(empty);
      } else {
        for (const g of groups.slice(0, 4)) {
          const row = document.createElement('div');
          row.className = 'agy-vial-row';
          const name = document.createElement('span');
          name.textContent = String(g.label || g.name || 'Pool').slice(0, 22);
          const val = document.createElement('span');
          const p5 = readGroupPct(g, 'fiveHour');
          const pw = readGroupPct(g, 'weekly');
          val.textContent = `5h: ${p5 === null ? '—' : p5 + '%'} · 1w: ${pw === null ? '—' : pw + '%'}`;
          row.appendChild(name);
          row.appendChild(val);
          pop.appendChild(row);

          const bar = document.createElement('div');
          bar.className = 'agy-vial-bar';
          const fill = document.createElement('div');
          fill.className = 'agy-vial-fill';
          const barPct = p5 ?? pw ?? 0;
          fill.style.width = Math.max(0, Math.min(100, barPct)) + '%';
          bar.appendChild(fill);
          pop.appendChild(bar);
        }
      }

      document.body.appendChild(pop);
      popEl = pop;
    }

    function mount() {
      ensureStyle();
      if (!btnEl) {
        btnEl = document.createElement('button');
        btnEl.id = VIAL_ID;
        btnEl.type = 'button';
        btnEl.setAttribute('data-agy-owned', '1');
        btnEl.title = root.__AGY_LANG__ === 'vi'
          ? '512K Context & Quota Vial (bấm để xem)'
          : '512K Context & Quota Vial (click to inspect)';
        canvas = document.createElement('canvas');
        canvas.width = 28;
        canvas.height = 48;
        canvas.style.cssText = 'width:28px;height:48px;display:block;pointer-events:none;';
        ctx = canvas.getContext('2d');
        btnEl.appendChild(canvas);
        btnEl.addEventListener('pointerenter', () => nudgeVial(0.8));
        btnEl.addEventListener('click', (ev) => {
          ev.stopPropagation();
          nudgeVial(1.1);
          togglePopover();
        });
        document.body.appendChild(btnEl);
      }
      if (btnEl) {
        btnEl.title = root.__AGY_LANG__ === 'vi'
          ? '512K Context & Quota Vial (bấm để xem)'
          : '512K Context & Quota Vial (click to inspect)';
      }
      nudgeVial(0.9);
    }

    function applyConfig(next) {
      if (disposed || !next || typeof next !== 'object') return;
      if (next.contextVial === false) {
        if (root.__AGY_CHANNELS__?.teardown) root.__AGY_CHANNELS__.teardown('contextVial');
        else dispose();
        return;
      }
      if (typeof next.themePrimary === 'string') accentColor = next.themePrimary;
      mount();
    }

    function dispose() {
      if (disposed) return;
      disposed = true;
      ac.abort();
      if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
      closePopover();
      if (btnEl) { btnEl.remove(); btnEl = null; }
      const st = document.getElementById(STYLE_ID);
      if (st) st.remove();
    }

    document.addEventListener('click', (ev) => {
      if (popEl && !popEl.contains(ev.target) && ev.target !== btnEl) closePopover();
    }, { signal: ac.signal });
    window.addEventListener('focus', () => nudgeVial(0.5), { signal: ac.signal });

    const ctxCfg = root.__AGY_CHANNELS__?.getContext?.() || (typeof agyChannelConfig === 'object' ? agyChannelConfig : {});
    applyConfig(ctxCfg);

    return { applyConfig, dispose };
  }

  if (root.__AGY_CHANNELS__?.register) {
    root.__AGY_CHANNELS__.register('contextVial', createContextVialController);
  } else {
    createContextVialController();
  }
})(typeof window !== 'undefined' ? window : globalThis);
