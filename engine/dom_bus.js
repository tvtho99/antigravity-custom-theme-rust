/* Antigravity Pure-Rust Theme Engine — Shared DOM Bus, FastDOM Batcher & 3-Tier Perf Scheduler (MIT) */
(function (root, factory) {
  'use strict';
  try { root?.__AGY_DOM_BUS__?.dispose?.(); } catch (e) {}
  const api = factory(root);
  if (root) root.__AGY_DOM_BUS__ = api;
  if (typeof window !== 'undefined' && window && window !== root) window.__AGY_DOM_BUS__ = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : this, function (G) {
  'use strict';

  const PERF_MODE_ATTR = 'data-agy-perf-mode';
  const STREAM_ATTR = 'data-agy-stream-active';
  const PERF_EVENT = 'agy-perf-mode-change';
  const PASSIVE_CAP = Object.freeze({ capture: true, passive: true });
  const SW_GPU_RE = /swiftshader|llvmpipe|softpipe|microsoft basic render|software rasterizer|mesa offscreen/i;

  const mkCap = (mode, maxFps, minFrameGapMs, maxDpr, disableHeavyBlur, lowPriorityThrottleMs) =>
    Object.freeze({ mode, maxFps, minFrameGapMs, maxDpr, disableHeavyBlur, lowPriorityThrottleMs });

  const PERF_CAPS = Object.freeze({
    performance: mkCap('performance', 60, 14.5, 1, true, 220),
    balanced: mkCap('balanced', 180, 0, 1.5, false, 160),
    quality: mkCap('quality', 0, 0, 2, false, 120),
  });

  const DEFAULT_SKIP_SEL = '[data-side-panel-body="true"], [data-agy-owned="1"], .monaco-editor, .xterm';
  const EDITOR_ROOT_SEL = '[contenteditable="true"], [data-lexical-editor="true"], textarea, input';

  const isFn = (v) => typeof v === 'function';
  const nowMs = () => (typeof performance !== 'undefined' && performance?.now ? performance.now() : Date.now());
  const safe = (fn) => { try { return fn(); } catch (e) { return undefined; } };

  function normalizePerfMode(raw) {
    const s = typeof raw === 'string' ? raw.trim().toLowerCase() : '';
    if (s === 'performance' || s === 'eco') return 'performance';
    if (s === 'quality') return 'quality';
    return 'balanced';
  }

  function detectLowEndHardware(env) {
    const nav = env?.navigator || (typeof navigator !== 'undefined' ? navigator : G?.navigator);
    const renderer = String(env?.renderer || '');
    if (renderer && SW_GPU_RE.test(renderer)) return true;
    const mem = Number(nav?.deviceMemory);
    const cores = Number(nav?.hardwareConcurrency);
    if (Number.isFinite(mem) && mem > 0 && mem <= 4) return true;
    if (Number.isFinite(cores) && cores > 0 && cores <= 4 && !(Number.isFinite(mem) && mem >= 8)) return true;
    return false;
  }

  function resolveEffectivePerfMode(raw, env) {
    const s = typeof raw === 'string' ? raw.trim().toLowerCase() : '';
    if (!s || s === 'auto') {
      return detectLowEndHardware(env) ? 'performance' : 'balanced';
    }
    return normalizePerfMode(s);
  }

  function createDomBus(envDoc, envWin) {
    let disposed = false;
    let bDoc = envDoc || null;
    let bWin = envWin || null;
    let subSeq = 0;
    let batchSeq = 0;

    const subs = new Map();
    const measureQ = new Map();
    const mutateQ = new Map();
    const sizeCbs = new Map();
    const sizeCache = new WeakMap();
    const ioPools = new Map();

    // At most 2 MutationObservers across the entire injected runtime:
    // slot 0: body subtree childList (+ optional attrs, NEVER global characterData)
    // slot 1: documentElement own attributes only (subtree: false)
    const slots = [
      { mo: null, target: null, key: '', rootAttrOnly: false },
      { mo: null, target: null, key: '', rootAttrOnly: true },
    ];

    let sharedRo = null;
    let pruneTimer = 0;
    let batchScheduled = false;
    let batchFlushing = false;
    let batchRaf = 0;
    let batchTimer = 0;
    let scrollBusy = false;
    let scrollTimer = 0;
    let scrollUntil = 0;
    let streamingActive = false;
    let scrollBound = false;
    let currentPerfMode = resolveEffectivePerfMode('auto');

    const getDoc = () => bDoc || (typeof document !== 'undefined' ? document : null);
    const getWin = () => bWin || getDoc()?.defaultView || (typeof window !== 'undefined' ? window : G);
    const getHtml = () => getDoc()?.documentElement || null;

    function getPerfCaps() {
      return PERF_CAPS[currentPerfMode] || PERF_CAPS.balanced;
    }

    function setPerformanceMode(rawMode, opts) {
      const next = opts?.explicit ? normalizePerfMode(rawMode) : resolveEffectivePerfMode(rawMode);
      const changed = next !== currentPerfMode;
      currentPerfMode = next;
      const html = getHtml();
      if (html && html.getAttribute?.(PERF_MODE_ATTR) !== next) {
        safe(() => html.setAttribute(PERF_MODE_ATTR, next));
      }
      if (changed) {
        const win = getWin();
        const doc = getDoc();
        const detail = { mode: next, caps: getPerfCaps() };
        safe(() => {
          const ev = isFn(win?.CustomEvent) ? new win.CustomEvent(PERF_EVENT, { detail }) : { type: PERF_EVENT, detail };
          doc?.dispatchEvent?.(ev);
          win?.dispatchEvent?.(ev);
        });
      }
      return getPerfCaps();
    }

    function setStreamingActive(active) {
      const next = Boolean(active);
      if (next === streamingActive) return;
      streamingActive = next;
      const html = getHtml();
      if (html) {
        if (next) safe(() => html.setAttribute(STREAM_ATTR, '1'));
        else safe(() => html.removeAttribute(STREAM_ATTR));
      }
    }

    function isBusy() {
      return scrollBusy || streamingActive || getHtml()?.getAttribute?.(STREAM_ATTR) === '1';
    }

    function onScrollActivity() {
      const until = nowMs() + 200;
      scrollBusy = true;
      if (until > scrollUntil) scrollUntil = until;
      if (!scrollTimer) {
        const check = () => {
          scrollTimer = 0;
          const rem = scrollUntil - nowMs();
          if (rem > 4) {
            scrollTimer = setTimeout(check, rem);
          } else {
            scrollUntil = 0;
            scrollBusy = false;
          }
        };
        scrollTimer = setTimeout(check, 200);
      }
    }

    function ensureScrollListener() {
      if (scrollBound || disposed) return;
      const win = getWin();
      const doc = getDoc();
      const target = isFn(win?.addEventListener) ? win : doc;
      if (isFn(target?.addEventListener)) {
        safe(() => {
          target.addEventListener('scroll', onScrollActivity, PASSIVE_CAP);
          target.addEventListener('wheel', onScrollActivity, PASSIVE_CAP);
          scrollBound = true;
        });
      }
    }

    function isEditorChildMutation(rec, memo) {
      if (!rec || rec.type !== 'childList') return false;
      const t = rec.target;
      const el = t && t.nodeType === 1 ? t : t?.parentElement || null;
      if (!el || !isFn(el.closest)) return false;
      if (memo.has(el)) return memo.get(el);
      const hit = Boolean(el.closest(EDITOR_ROOT_SEL));
      memo.set(el, hit);
      return hit;
    }

    function isSkippedSubtree(rec, memo) {
      const t = rec?.target;
      const el = t && t.nodeType === 1 ? t : t?.parentElement || null;
      if (!el || !isFn(el.closest)) return false;
      if (memo.has(el)) return memo.get(el);
      const hit = Boolean(el.closest(DEFAULT_SKIP_SEL));
      memo.set(el, hit);
      return hit;
    }

    function flushSub(sub) {
      if (sub.timer) {
        clearTimeout(sub.timer);
        sub.timer = 0;
      }
      if (!sub.queue.length || disposed) return;
      const batch = sub.queue.splice(0, sub.queue.length);
      sub.lastAt = nowMs();
      safe(() => sub.handler(batch));
    }

    function dispatchSlot(records, isRootAttr) {
      if (disposed || !records?.length || !subs.size) return;
      const busy = isBusy();
      const caps = getPerfCaps();
      const now = nowMs();
      const skipMemo = new Map();
      const edMemo = new Map();

      for (const sub of subs.values()) {
        if (sub.rootAttrOnly !== isRootAttr) continue;
        let matched = null;
        for (let i = 0; i < records.length; i++) {
          const rec = records[i];
          if (!rec) continue;
          if (rec.type === 'childList' && !sub.wantChild) continue;
          if (rec.type === 'attributes') {
            if (!sub.wantAttr) continue;
            if (sub.attrSet && rec.attributeName && !sub.attrSet.has(rec.attributeName)) continue;
          }
          if (!isRootAttr && sub.ignoreSidePanel && isSkippedSubtree(rec, skipMemo)) continue;
          if (!isRootAttr && sub.ignoreEditor && isEditorChildMutation(rec, edMemo)) continue;
          if (sub.filter && !safe(() => sub.filter(rec))) continue;
          if (!matched) matched = [];
          matched.push(rec);
        }
        if (!matched || !matched.length) continue;

        const waitMs = sub.priority === 'low' && busy
          ? Math.max(sub.throttleMs, caps.lowPriorityThrottleMs)
          : sub.throttleMs;

        if (waitMs > 0) {
          for (let j = 0; j < matched.length && sub.queue.length < 64; j++) sub.queue.push(matched[j]);
          const elapsed = now - sub.lastAt;
          if (elapsed >= waitMs && !sub.timer) {
            flushSub(sub);
          } else if (!sub.timer) {
            sub.timer = setTimeout(() => flushSub(sub), Math.max(16, waitMs - elapsed));
          }
        } else if (sub.queue.length) {
          for (let j = 0; j < matched.length; j++) sub.queue.push(matched[j]);
          flushSub(sub);
        } else {
          sub.lastAt = now;
          safe(() => sub.handler(matched));
        }
      }
    }

    function calcSlotOpts(isRootAttr) {
      let count = 0;
      let wantChild = false;
      let wantAttr = false;
      let allFiltered = true;
      const attrs = new Set();

      for (const sub of subs.values()) {
        if (sub.rootAttrOnly !== isRootAttr) continue;
        count += 1;
        if (!isRootAttr && sub.wantChild) wantChild = true;
        if (sub.wantAttr) {
          wantAttr = true;
          if (sub.attrSet && sub.attrSet.size) {
            for (const a of sub.attrSet) attrs.add(a);
          } else {
            allFiltered = false;
          }
        }
      }
      if (!count) return null;
      if (isRootAttr) {
        const o = { attributes: true, subtree: false };
        if (allFiltered && attrs.size) o.attributeFilter = Array.from(attrs).sort();
        return o;
      }
      const o = { childList: wantChild || !wantAttr, subtree: true };
      if (wantAttr) {
        o.attributes = true;
        if (allFiltered && attrs.size) o.attributeFilter = Array.from(attrs).sort();
      }
      return o;
    }

    function dropSlot(slot) {
      if (slot.mo) {
        safe(() => slot.mo.disconnect());
        slot.mo = null;
      }
      slot.target = null;
      slot.key = '';
    }

    function reconcileObservers() {
      if (disposed || !subs.size) {
        dropSlot(slots[0]);
        dropSlot(slots[1]);
        return;
      }
      const doc = getDoc();
      const win = getWin();
      const MO = win?.MutationObserver || (typeof MutationObserver !== 'undefined' ? MutationObserver : null);
      if (!doc || !MO) return;

      const targets = [doc.body || doc.documentElement, doc.documentElement];
      for (let i = 0; i < 2; i++) {
        const slot = slots[i];
        const target = targets[i];
        const opts = calcSlotOpts(slot.rootAttrOnly);
        if (!opts || !target) {
          dropSlot(slot);
          continue;
        }
        const key = JSON.stringify(opts);
        if (slot.mo && slot.target === target && slot.key === key) continue;
        dropSlot(slot);
        slot.mo = new MO((recs) => dispatchSlot(recs, slot.rootAttrOnly));
        slot.target = target;
        slot.key = key;
        safe(() => slot.mo.observe(target, opts));
      }
    }

    function subscribe(id, handler, opts) {
      if (disposed) return () => {};
      let subId = id;
      let fn = handler;
      let o = opts;
      if (isFn(id)) {
        fn = id;
        o = handler;
        subId = '';
      }
      if (!isFn(fn)) return () => {};
      o = o && typeof o === 'object' ? o : {};
      subId = String(subId || o.id || `sub-${++subSeq}`);
      if (o.doc) bDoc = o.doc;
      if (o.win) bWin = o.win;

      const prev = subs.get(subId);
      if (prev && prev.timer) clearTimeout(prev.timer);

      const mo = o.observeOptions && typeof o.observeOptions === 'object' ? o.observeOptions : {};
      const wantChild = mo.childList !== false && !(mo.subtree === false && mo.attributes === true && mo.childList === false);
      const wantAttr = Boolean(mo.attributes || o.attributes);
      const rawFilter = Array.isArray(mo.attributeFilter) ? mo.attributeFilter : Array.isArray(o.attributeFilter) ? o.attributeFilter : null;
      const attrSet = wantAttr && rawFilter && rawFilter.length ? new Set(rawFilter) : null;
      const rootAttrOnly = Boolean(mo.subtree === false && wantAttr && !wantChild);
      const priority = o.priority === 'high' || o.priority === 'low' ? o.priority : 'normal';
      const throttleMs = Number.isFinite(o.throttleMs) && o.throttleMs > 0 ? o.throttleMs : 0;

      const entry = {
        id: subId,
        handler: fn,
        priority,
        throttleMs,
        filter: isFn(o.filter) ? o.filter : null,
        wantChild,
        wantAttr,
        attrSet,
        rootAttrOnly,
        ignoreEditor: o.ignoreEditor !== undefined ? Boolean(o.ignoreEditor) : priority !== 'high',
        ignoreSidePanel: o.ignoreSidePanel !== undefined ? Boolean(o.ignoreSidePanel) : priority !== 'high',
        queue: [],
        timer: 0,
        lastAt: 0,
      };
      subs.set(subId, entry);
      ensureScrollListener();
      reconcileObservers();

      return () => {
        const cur = subs.get(subId);
        if (cur !== entry) return;
        if (cur.timer) clearTimeout(cur.timer);
        cur.queue.length = 0;
        subs.delete(subId);
        reconcileObservers();
      };
    }

    function flushBatch() {
      if (batchFlushing || disposed) return;
      batchScheduled = false;
      batchRaf = 0;
      batchTimer = 0;
      batchFlushing = true;
      try {
        const reads = Array.from(measureQ.values());
        measureQ.clear();
        for (let i = 0; i < reads.length; i++) safe(reads[i]);
        const writes = Array.from(mutateQ.values());
        mutateQ.clear();
        for (let i = 0; i < writes.length; i++) safe(writes[i]);
      } finally {
        batchFlushing = false;
        if (!disposed && (measureQ.size || mutateQ.size)) scheduleBatch();
      }
    }

    function scheduleBatch() {
      if (batchScheduled || batchFlushing || disposed) return;
      batchScheduled = true;
      const raf = getWin()?.requestAnimationFrame || (typeof requestAnimationFrame === 'function' ? requestAnimationFrame : null);
      if (raf) batchRaf = raf(flushBatch);
      else batchTimer = setTimeout(flushBatch, 0);
    }

    function measure(key, fn) {
      const cb = isFn(key) ? key : fn;
      if (!isFn(cb) || disposed) return;
      const k = isFn(key) || !key ? `m-${++batchSeq}` : String(key);
      measureQ.set(k, cb);
      scheduleBatch();
    }

    function mutate(key, fn) {
      const cb = isFn(key) ? key : fn;
      if (!isFn(cb) || disposed) return;
      const k = isFn(key) || !key ? `w-${++batchSeq}` : String(key);
      mutateQ.set(k, cb);
      scheduleBatch();
    }

    function ensurePruneTimer() {
      if (pruneTimer || disposed) return;
      pruneTimer = setInterval(() => {
        if (disposed) return;
        for (const [el] of Array.from(sizeCbs.entries())) {
          if (!el || el.isConnected === false) {
            safe(() => sharedRo?.unobserve?.(el));
            sizeCbs.delete(el);
          }
        }
        for (const [poolKey, pool] of Array.from(ioPools.entries())) {
          for (const [el] of Array.from(pool.cbs.entries())) {
            if (!el || el.isConnected === false) {
              safe(() => pool.io?.unobserve?.(el));
              pool.cbs.delete(el);
            }
          }
          if (pool.cbs.size === 0) {
            safe(() => pool.io?.disconnect?.());
            ioPools.delete(poolKey);
          }
        }
        if (sizeCbs.size === 0 && ioPools.size === 0) {
          clearInterval(pruneTimer);
          pruneTimer = 0;
        }
      }, 1500);
      pruneTimer?.unref?.();
    }

    function readEntryBox(entry) {
      if (!entry) return null;
      for (const k of ['borderBoxSize', 'contentBoxSize']) {
        const bx = Array.isArray(entry[k]) ? entry[k][0] : entry[k];
        if (bx && Number.isFinite(bx.inlineSize) && Number.isFinite(bx.blockSize)) {
          return { width: bx.inlineSize, height: bx.blockSize };
        }
      }
      const cr = entry.contentRect;
      return cr && Number.isFinite(cr.width) && Number.isFinite(cr.height)
        ? { width: cr.width, height: cr.height }
        : null;
    }

    function observeSize(el, cb) {
      if (disposed || !el || !isFn(cb)) return () => {};
      const RO = getWin()?.ResizeObserver || (typeof ResizeObserver !== 'undefined' ? ResizeObserver : null);
      if (!RO) return () => {};
      if (!sharedRo) {
        sharedRo = new RO((entries) => {
          if (disposed) return;
          for (let i = 0; i < entries.length; i++) {
            const entry = entries[i];
            const target = entry?.target;
            const set = target && sizeCbs.get(target);
            if (!set || !set.size) continue;
            const box = readEntryBox(entry);
            if (!box) continue;
            sizeCache.set(target, box);
            for (const fn of Array.from(set)) safe(() => fn(box, entry));
          }
        });
      }
      let set = sizeCbs.get(el);
      if (!set) {
        set = new Set();
        sizeCbs.set(el, set);
        safe(() => sharedRo.observe(el));
        ensurePruneTimer();
      }
      set.add(cb);
      const cached = sizeCache.get(el);
      if (cached) safe(() => cb(cached, null));

      return () => {
        const cur = sizeCbs.get(el);
        if (!cur) return;
        cur.delete(cb);
        if (cur.size === 0) {
          sizeCbs.delete(el);
          safe(() => sharedRo?.unobserve?.(el));
        }
      };
    }

    function getCachedSize(el) {
      return el ? sizeCache.get(el) || null : null;
    }

    function observeVisibility(el, cb, opts) {
      if (disposed || !el || !isFn(cb)) return () => {};
      const IO = getWin()?.IntersectionObserver || (typeof IntersectionObserver !== 'undefined' ? IntersectionObserver : null);
      if (!IO) return () => {};
      const margin = typeof opts?.rootMargin === 'string' ? opts.rootMargin : '120px 0px';
      const threshold = Number.isFinite(opts?.threshold) ? opts.threshold : 0;
      const poolKey = `${margin}|${threshold}`;
      let pool = ioPools.get(poolKey);
      if (!pool) {
        const cbs = new Map();
        const io = new IO((entries) => {
          if (disposed) return;
          for (let i = 0; i < entries.length; i++) {
            const entry = entries[i];
            const set = entry?.target && cbs.get(entry.target);
            if (!set) continue;
            for (const fn of Array.from(set)) safe(() => fn(Boolean(entry.isIntersecting), entry));
          }
        }, { rootMargin: margin, threshold });
        pool = { io, cbs };
        ioPools.set(poolKey, pool);
      }
      let set = pool.cbs.get(el);
      if (!set) {
        set = new Set();
        pool.cbs.set(el, set);
        safe(() => pool.io.observe(el));
        ensurePruneTimer();
      }
      set.add(cb);
      return () => {
        const cur = pool.cbs.get(el);
        if (!cur) return;
        cur.delete(cb);
        if (cur.size === 0) {
          pool.cbs.delete(el);
          safe(() => pool.io.unobserve(el));
          if (pool.cbs.size === 0) {
            safe(() => pool.io.disconnect());
            ioPools.delete(poolKey);
          }
        }
      };
    }

    function getStats() {
      return {
        subscribers: subs.size,
        activeMutationObservers: slots.filter((s) => Boolean(s.mo)).length,
        observedSizeNodes: sizeCbs.size,
        ioPools: ioPools.size,
        perfMode: currentPerfMode,
        busy: isBusy(),
      };
    }

    function dispose() {
      if (disposed) return;
      disposed = true;
      for (const sub of subs.values()) {
        if (sub.timer) clearTimeout(sub.timer);
        sub.queue.length = 0;
      }
      subs.clear();
      dropSlot(slots[0]);
      dropSlot(slots[1]);
      if (batchRaf) {
        const caf = getWin()?.cancelAnimationFrame || (typeof cancelAnimationFrame === 'function' ? cancelAnimationFrame : null);
        safe(() => caf?.(batchRaf));
        batchRaf = 0;
      }
      if (batchTimer) { clearTimeout(batchTimer); batchTimer = 0; }
      if (scrollTimer) { clearTimeout(scrollTimer); scrollTimer = 0; }
      if (pruneTimer) { clearInterval(pruneTimer); pruneTimer = 0; }
      measureQ.clear();
      mutateQ.clear();
      if (sharedRo) { safe(() => sharedRo.disconnect()); sharedRo = null; }
      sizeCbs.clear();
      for (const pool of ioPools.values()) safe(() => pool.io.disconnect());
      ioPools.clear();
      if (scrollBound) {
        const target = isFn(getWin()?.removeEventListener) ? getWin() : getDoc();
        safe(() => {
          target?.removeEventListener?.('scroll', onScrollActivity, PASSIVE_CAP);
          target?.removeEventListener?.('wheel', onScrollActivity, PASSIVE_CAP);
        });
        scrollBound = false;
      }
    }

    // Apply initial attribute if documentElement exists
    const html = getHtml();
    if (html && !html.getAttribute?.(PERF_MODE_ATTR)) {
      safe(() => html.setAttribute(PERF_MODE_ATTR, currentPerfMode));
    }

    return {
      subscribe,
      measure,
      mutate,
      observeSize,
      getCachedSize,
      observeVisibility,
      setPerformanceMode,
      getPerfCaps,
      setStreamingActive,
      isBusy,
      getStats,
      dispose,
    };
  }

  return createDomBus();
});
