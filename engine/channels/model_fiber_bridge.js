/* Antigravity Pure-Rust Theme Engine — Shared React Fiber Model & Effort Bridge (Clean-Room MIT) */
(function (root) {
  'use strict';
  if (!root || root.__AGY_MODEL_FIBER__?.__v === 3) return;

  const MEM_KEY = 'agy_effort_model_map_v1';
  const MAX_MEM_ENTRIES = 64;
  const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
  const EFFORT_ORDER = Object.freeze(['off', 'minimal', 'low', 'medium', 'high', 'xhigh', 'max']);
  const EFFORT_LABELS = Object.freeze({
    off: 'Off',
    minimal: 'Minimal',
    low: 'Low',
    medium: 'Medium',
    high: 'High',
    xhigh: 'Extra High',
    max: 'Max',
    auto: 'Auto',
    adaptive: 'Adaptive',
    thinking: 'Thinking',
  });
  const EFFORT_SHORT = Object.freeze({
    off: 'Off',
    minimal: 'Min',
    low: 'Low',
    medium: 'Med',
    high: 'High',
    xhigh: 'XHi',
    max: 'Max',
    fixed: 'Fixed',
  });

  const EFFORT_ALIASES = Object.create(null);
  for (const grp of [
    'off:off|none|disabled|关闭|關閉|关|關|无|無|不推理',
    'minimal:minimal|min|极低|極低|最低|最小|极简|極簡',
    'low:low|低|低思考|低推理',
    'medium:medium|med|中|中等|中思考|中等思考|中推理',
    'high:high|高|高思考|高推理|高强度|高強度',
    'xhigh:xhigh|xhi|extra|extra high|extrahigh|超高|极高|極高|特高|超高思考',
    'max:max|maximum|最高|最大|极限|極限',
    'auto:auto|自动|自動',
    'adaptive:adaptive|自适应|自適應',
    'thinking:thinking|深度思考|思考中|思考',
  ]) {
    const [key, list] = grp.split(':');
    for (const alias of list.split('|')) EFFORT_ALIASES[alias] = key;
  }

  const CODEX_COLORS = Object.freeze({
    off: '#94a3b8',
    minimal: '#38bdf8',
    low: '#60a5fa',
    medium: '#818cf8',
    high: '#a78bfa',
    xhigh: '#f59e0b',
    max: '#fb7185',
  });
  const CLAUDE_COLORS = Object.freeze({
    off: '#94a3b8',
    minimal: '#d9a074',
    low: '#e08e55',
    medium: '#ea7c4b',
    high: '#f59e0b',
    xhigh: '#f97316',
    max: '#fb7185',
  });

  const PANE_SEL = '[data-tiling-pane], [data-testid="conversation-view"], [data-testid="agent-input-box"], .surface-composer-card';
  const TRIG_SEL = '[data-testid="model-selector-trigger"], button[aria-label^="Select model"]';
  const SUB_CONV_SEL = '[data-testid="subagent-tab-conversation"], [data-testid="subagent-tab-composer"]';
  const PANEL_SEL = '[data-testid="model-selector-panel"]';
  const PANEL_ITEMS_SEL = '[data-testid="model-selector-effort-group"], [data-testid="model-selector-effort-group-row"], [data-testid="model-selector-item"], [data-testid="model-selector-orchestrator"], [data-testid="orchestrator-option"]';

  const isFn = (v) => typeof v === 'function';
  const isMapLike = (v) => Boolean(v && typeof v === 'object' && isFn(v.get) && isFn(v.forEach));
  const ga = (el, k) => (el && isFn(el.getAttribute) ? el.getAttribute(k) : null);
  const slug = (s) => String(s || '').trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');

  function normalizeEffortKey(raw) {
    const cleaned = String(raw || '')
      .trim()
      .replace(/^[(\uff08]+|[)\uff09]+$/g, '')
      .trim()
      .replace(/\s+thinking$/i, '')
      .toLowerCase();
    return EFFORT_ALIASES[cleaned] || '';
  }

  function parseModelLabel(raw) {
    const s = String(raw || '')
      .trim()
      .replace(/^(?:Select model|Current|选择模型|選擇模型)\s*[:：]\s*/i, '')
      .trim();
    if (!s) return null;
    const m = /^(.*?)\s*[\(\uff08]([^()\uff08\uff09]+)[\)\uff09]\s*$/.exec(s);
    if (m) {
      const eff = normalizeEffortKey(m[2]);
      if (eff) {
        const rawBase = m[1].trim();
        const isThinking = eff === 'thinking';
        return {
          base: isThinking ? `${rawBase} (Thinking)` : rawBase,
          rawBase,
          effort: eff,
          effortLabel: EFFORT_LABELS[eff] || m[2].trim(),
          isThinking,
        };
      }
    }
    const tail = /^(.*?)\s+(extra\s+high|xhigh|extra|max|high|medium|med|low|minimal|off)(?:\s+thinking)?$/i.exec(s);
    if (tail) {
      const eff = normalizeEffortKey(tail[2]);
      if (eff && tail[1].trim()) {
        return {
          base: tail[1].trim(),
          rawBase: tail[1].trim(),
          effort: eff,
          effortLabel: EFFORT_LABELS[eff] || tail[2].trim(),
          isThinking: false,
        };
      }
    }
    return { base: s, rawBase: s, effort: '', effortLabel: '', isThinking: false };
  }

  function isClaudeModel(name) {
    return /\b(?:claude|sonnet|opus|haiku|anthropic)\b/i.test(String(name || ''));
  }

  function isOrchestratorModel(modelOrName) {
    if (!modelOrName) return false;
    if (typeof modelOrName === 'string') return /\borchestrator\b|编排|调度器/i.test(modelOrName);
    return /\borchestrator\b|编排|调度器/i.test(String(modelOrName.label || ''))
      || /orchestrator/i.test(String(modelOrName.modelId || ''));
  }

  function effortColorFor(effortKey, index, count, isClaude) {
    const table = isClaude ? CLAUDE_COLORS : CODEX_COLORS;
    if (effortKey && table[effortKey]) return table[effortKey];
    if (count > 1 && index >= 0) {
      const t = index / Math.max(1, count - 1);
      if (t >= 0.85) return table.max;
      if (t >= 0.65) return table.xhigh;
      if (t >= 0.45) return table.high;
      if (t >= 0.25) return table.medium;
      return table.low;
    }
    return table.medium;
  }

  function getReactFiber(el) {
    if (!el || typeof el !== 'object') return null;
    let raw = null;
    const keys = Object.keys(el);
    for (let i = 0; i < keys.length; i++) {
      const k = keys[i];
      if (k.startsWith('__reactFiber$') || k.startsWith('__reactInternalInstance$')) {
        raw = el[k];
        break;
      }
    }
    if (!raw) return null;
    if (raw.alternate) {
      let cur = raw;
      for (let g = 0; cur.return && g < 1000; g++) cur = cur.return;
      if (cur && cur.stateNode && cur.stateNode.current && cur.stateNode.current !== cur) {
        return raw.alternate;
      }
    }
    return raw;
  }

  function buildEffortIndexFromOptions(list) {
    const out = new Map();
    if (!Array.isArray(list)) return out;
    for (let i = 0; i < list.length; i++) {
      const opt = list[i];
      if (!opt || opt.isCustom || typeof opt.label !== 'string' || isOrchestratorModel(opt)) continue;
      const parsed = parseModelLabel(opt.label);
      if (!parsed || !parsed.effort || parsed.isThinking) continue;
      let inner = out.get(parsed.base);
      if (!inner) {
        inner = new Map();
        out.set(parsed.base, inner);
      }
      if (!inner.has(parsed.effort)) inner.set(parsed.effort, opt);
    }
    return out;
  }

  function normalizeEffortIndex(raw, opts) {
    const out = buildEffortIndexFromOptions(opts);
    if (!isMapLike(raw)) return out;
    raw.forEach((inner, rawKey) => {
      if (!isMapLike(inner) || !inner.size) return;
      let derivedBase = '';
      inner.forEach((opt) => {
        if (derivedBase || !opt || typeof opt.label !== 'string') return;
        const p = parseModelLabel(opt.label);
        if (p && p.base) derivedBase = p.base;
      });
      const key = derivedBase || String(rawKey || '');
      if (!key) return;
      const merged = out.get(key) || new Map();
      inner.forEach((opt, effKey) => {
        const nk = normalizeEffortKey(effKey) || String(effKey || '').toLowerCase();
        if (nk && opt && !merged.has(nk)) merged.set(nk, opt);
      });
      if (merged.size) out.set(key, merged);
    });
    return out;
  }

  function lookupEffortMap(idx, baseName) {
    if (!baseName || !isMapLike(idx)) return null;
    const direct = idx.get(baseName);
    if (isMapLike(direct) && direct.size) return direct;
    const targetSlug = slug(baseName);
    if (!targetSlug) return null;
    const slugDirect = idx.get(targetSlug);
    if (isMapLike(slugDirect) && slugDirect.size) return slugDirect;
    let found = null;
    idx.forEach((val, key) => {
      if (!found && isMapLike(val) && val.size && slug(key) === targetSlug) found = val;
    });
    return found;
  }

  function readFiberContext(el) {
    let cur = getReactFiber(el);
    if (!cur) return null;
    let sc = null;
    let ip = null;
    let op = null;
    let cid = '';
    let hasConv = false;
    let gm = null;
    let orchPref = null;

    for (let step = 0; cur && step < 500; step++, cur = cur.return) {
      const props = cur.memoizedProps;
      if (!props || typeof props !== 'object') continue;
      const val = props.value;
      if (!sc && val && typeof val === 'object' && isMapLike(val.effortIndex) && Array.isArray(val.modelOptions)) {
        sc = val;
      }
      if (isFn(props.setIsOpen) && isFn(props.setSelectedModel) && Array.isArray(props.modelOptions)) {
        if (!ip) ip = props;
        op = props;
      }
      if (!hasConv && ('conversationId' in props) && ('placement' in props)) {
        hasConv = true;
        cid = props.conversationId || '';
      }
      if (!gm && val && typeof val === 'object' && isFn(val.setModelConfigByLabelForConversation)) {
        gm = val;
      }
      if (!orchPref && val && typeof val === 'object') {
        try {
          orchPref = val.getPrefValue?.('orchestratorModel') || val.getState?.()?.getPrefValue?.('orchestratorModel') || null;
        } catch (e) {}
      }
      if (sc && op && hasConv && gm && (orchPref || !sc.orchestratorPlanners?.length)) break;
    }

    if (!sc && !ip && !op && !gm) return null;
    const modelOptions = op?.modelOptions || ip?.modelOptions || sc?.modelOptions || gm?.visibleModelConfigs || [];
    const selectedModel = op?.selectedModel
      || ip?.selectedModel
      || sc?.selectedModel
      || (gm && (hasConv && isFn(gm.getModelConfigForConversation) ? gm.getModelConfigForConversation(cid) : gm.currentModelConfig))
      || null;
    const orchPlanners = Array.isArray(sc?.orchestratorPlanners) ? sc.orchestratorPlanners : [];
    const pickFn = (obj, key) => (obj && isFn(obj[key]) ? obj[key] : null);

    return {
      effortIndex: normalizeEffortIndex(sc?.effortIndex, modelOptions),
      modelOptions,
      selectedModel,
      orchPlanners,
      orchIdx: normalizeEffortIndex(sc?.orchestratorPlannerIndex, orchPlanners),
      orchDef: sc?.orchestratorDefaultPlanner || null,
      orchPref,
      orchPick: sc?.orchestratorPick && typeof sc.orchestratorPick === 'object' ? sc.orchestratorPick : null,
      conversationId: cid,
      hasConversationSelector: hasConv,
      setModelConfigByLabelForConversation: pickFn(gm, 'setModelConfigByLabelForConversation'),
      setCurrentModelConfigByLabel: pickFn(gm, 'setCurrentModelConfigByLabel'),
      unwrappedSetSelectedModel: pickFn(op, 'setSelectedModel') || pickFn(ip, 'setSelectedModel') || pickFn(sc, 'setSelectedModel'),
      setIsOpen: pickFn(op, 'setIsOpen') || pickFn(ip, 'setIsOpen') || pickFn(sc, 'setIsOpen'),
      isOpen: Boolean(op?.open || ip?.open),
    };
  }

  function resolveOrchPlanner(ctx, override) {
    const pk = ctx?.orchPick;
    const planners = ctx?.orchPlanners;
    if (!pk || !isFn(pk.select) || !Array.isArray(planners) || !planners.length) return null;
    const findOpt = (ref) => {
      if (!ref) return null;
      if (typeof ref === 'object' && typeof ref.label === 'string') return ref;
      for (let i = 0; i < planners.length; i++) {
        const p = planners[i];
        if (p && (p.value === ref || p.modelId === ref || p.label === ref)) return p;
      }
      return null;
    };
    const def = findOpt(ctx.orchPref) || findOpt(ctx.orchDef) || planners[0] || null;
    const active = findOpt(override) || findOpt(pk.model) || def;
    const idx = isMapLike(ctx.orchIdx) && ctx.orchIdx.size ? ctx.orchIdx : ctx.effortIndex;
    return active ? { opt: active, def, idx } : null;
  }

  function resolveEffortProfile(ctx, targetOrBase, memoryMap, planOverride) {
    if (!ctx) return null;
    const selected = ctx.selectedModel;
    let modelObj = null;
    let baseName = '';
    let activeEffort = '';

    if (typeof targetOrBase === 'string' && targetOrBase) baseName = targetOrBase;
    else if (targetOrBase && typeof targetOrBase === 'object') modelObj = targetOrBase;
    else modelObj = selected;

    const isOrch = isOrchestratorModel(modelObj || baseName);
    let idx = ctx.effortIndex;
    let orchTunable = false;
    if (isOrch) {
      const pi = resolveOrchPlanner(ctx, planOverride);
      if (pi && pi.opt) {
        modelObj = pi.opt;
        idx = pi.idx || ctx.effortIndex;
        orchTunable = true;
      }
    }

    if (typeof modelObj?.label === 'string') {
      const parsed = parseModelLabel(modelObj.label);
      if (parsed && parsed.effort && !parsed.isThinking) {
        baseName = parsed.base;
        activeEffort = parsed.effort;
      } else {
        baseName = parsed ? parsed.base : modelObj.label;
      }
    }

    const byEffort = lookupEffortMap(idx, baseName);
    if (byEffort && byEffort.size >= 2) {
      const sortedKeys = EFFORT_ORDER.filter((k) => byEffort.has(k));
      if (!activeEffort) {
        const memKey = memoryMap && typeof memoryMap.get === 'function' ? memoryMap.get(baseName) : '';
        if (memKey && byEffort.has(memKey)) {
          activeEffort = memKey;
        } else {
          const selParsed = selected && typeof selected.label === 'string' ? parseModelLabel(selected.label) : null;
          if (selParsed && selParsed.base === baseName && byEffort.has(selParsed.effort)) {
            activeEffort = selParsed.effort;
          } else if (byEffort.has('medium')) {
            activeEffort = 'medium';
          } else {
            activeEffort = sortedKeys[0] || '';
          }
        }
      }
      const levels = sortedKeys.map((k) => ({
        effort: k,
        label: EFFORT_LABELS[k] || k,
        shortLabel: EFFORT_SHORT[k] || EFFORT_LABELS[k] || k,
        modelOption: byEffort.get(k),
      }));
      const currentIndex = Math.max(0, sortedKeys.indexOf(activeEffort));
      const curKey = sortedKeys[currentIndex] || activeEffort;
      return {
        baseName,
        isOrchestrator: isOrch,
        orchestratorTunable: orchTunable,
        isClaude: isClaudeModel(baseName),
        locked: false,
        levels,
        currentIndex,
        currentEffort: curKey,
        currentLabel: EFFORT_LABELS[curKey] || curKey,
        shortLabel: EFFORT_SHORT[curKey] || EFFORT_LABELS[curKey] || curKey,
        modelOption: byEffort.get(curKey) || modelObj,
      };
    }

    const sp = modelObj && typeof modelObj.label === 'string' ? parseModelLabel(modelObj.label) : null;
    const fixedEffort = sp && sp.effort ? sp.effort : 'fixed';
    const fixedLabel = sp && sp.effortLabel ? sp.effortLabel : 'Fixed';
    const bn = baseName || modelObj?.label || '';
    return {
      baseName: bn,
      isOrchestrator: isOrch,
      orchestratorTunable: false,
      isClaude: isClaudeModel(bn),
      locked: true,
      levels: [{ effort: fixedEffort, label: fixedLabel, shortLabel: EFFORT_SHORT[fixedEffort] || fixedLabel, modelOption: modelObj }],
      currentIndex: 0,
      currentEffort: fixedEffort,
      currentLabel: fixedLabel,
      shortLabel: EFFORT_SHORT[fixedEffort] || fixedLabel,
      modelOption: modelObj,
    };
  }

  function commitOption(ctx, targetOption, isOrchPlan, keepOpen, triggerEl) {
    if (!ctx || !targetOption || !targetOption.label) return false;
    const shouldKeep = keepOpen !== false;
    try {
      if (isOrchPlan && isFn(ctx.orchPick?.select)) {
        ctx.orchPick.select(targetOption.value);
        if (shouldKeep) { try { ctx.setIsOpen?.(true); } catch (e) {} }
        return true;
      }
      if (isFn(ctx.setModelConfigByLabelForConversation)) {
        ctx.setModelConfigByLabelForConversation(targetOption.label, ctx.conversationId, shouldKeep);
        return true;
      }
      if (isFn(ctx.unwrappedSetSelectedModel)) {
        const doc = triggerEl?.ownerDocument || (typeof document !== 'undefined' ? document : null);
        const scope = triggerEl?.closest?.('[data-testid="agent-input-box"], [data-testid="conversation-view"]') || null;
        const editor = scope?.querySelector?.('[contenteditable="true"]') || doc?.querySelector?.('[contenteditable="true"]') || null;
        const prevFocus = doc?.activeElement || null;
        const blockFocus = (ev) => {
          ev?.stopPropagation?.();
          try { editor?.blur?.(); } catch (e) {}
        };
        editor?.addEventListener?.('focus', blockFocus, true);
        editor?.addEventListener?.('focusin', blockFocus, true);
        try {
          ctx.unwrappedSetSelectedModel(targetOption);
          if (editor && doc?.activeElement === editor) {
            try { editor.blur(); } catch (e) {}
            if (prevFocus && prevFocus !== editor && isFn(prevFocus.focus)) {
              try { prevFocus.focus(); } catch (e) {}
            }
          }
        } finally {
          editor?.removeEventListener?.('focus', blockFocus, true);
          editor?.removeEventListener?.('focusin', blockFocus, true);
        }
        if (shouldKeep) { try { ctx.setIsOpen?.(true); } catch (e) {} }
        return true;
      }
      if (isFn(ctx.setCurrentModelConfigByLabel)) {
        ctx.setCurrentModelConfigByLabel(targetOption.label);
        return true;
      }
    } catch (e) {}
    return false;
  }

  function closeSubmenuStore(el) {
    let cur = getReactFiber(el);
    for (let step = 0; cur && step < 120; step++, cur = cur.return) {
      const candidates = [cur.memoizedProps?.value, cur.memoizedProps?.store, cur.memoizedState?.memoizedState];
      for (let i = 0; i < candidates.length; i++) {
        const c = candidates[i];
        const store = c?.store || c;
        if (store && isFn(store.setOpen)) {
          try {
            store.setOpen(false);
            return true;
          } catch (e) {}
        }
      }
    }
    return false;
  }

  function releasePanelInertLock(doc, panel) {
    if (!doc || !panel) return;
    const clearNode = (n) => {
      if (!n || !isFn(n.removeAttribute)) return;
      if (n.hasAttribute?.('data-base-ui-inert')) n.removeAttribute('data-base-ui-inert');
      if (n.hasAttribute?.('inert')) n.removeAttribute('inert');
      if (n.style && n.style.pointerEvents === 'none') n.style.pointerEvents = '';
    };
    clearNode(panel);
    for (let p = panel.parentElement, d = 0; p && p !== doc.body && d < 6; p = p.parentElement, d++) {
      clearNode(p);
    }
    try {
      const inertEls = panel.querySelectorAll('[data-base-ui-inert], [inert]');
      for (let i = 0; i < inertEls.length; i++) clearNode(inertEls[i]);
    } catch (e) {}
  }

  function isElementVisible(el) {
    if (!el || el.isConnected === false || el.hidden === true) return false;
    if (el.hasAttribute?.('hidden') || ga(el, 'aria-hidden') === 'true' || ga(el, 'data-state') === 'closed') return false;
    if (el.style && (el.style.display === 'none' || el.style.visibility === 'hidden')) return false;
    return true;
  }

  function findOpenModelPanel(doc) {
    const d = doc || (typeof document !== 'undefined' ? document : null);
    if (!d || !isFn(d.querySelectorAll)) return d?.querySelector?.(PANEL_SEL) || null;
    const list = d.querySelectorAll(PANEL_SEL);
    let fallback = null;
    for (let i = list.length - 1; i >= 0; i--) {
      const p = list[i];
      if (!isElementVisible(p)) continue;
      if (!fallback) fallback = p;
      if (p.querySelector?.(PANEL_ITEMS_SEL)) return p;
    }
    return fallback;
  }

  function findMainTriggers(doc) {
    const d = doc || (typeof document !== 'undefined' ? document : null);
    if (!d || !isFn(d.querySelectorAll)) return [];
    const out = [];
    const list = d.querySelectorAll(TRIG_SEL);
    for (let i = 0; i < list.length; i++) {
      const btn = list[i];
      if (!btn || btn.closest?.(SUB_CONV_SEL)) continue;
      out.push(btn);
    }
    return out;
  }

  function resolveActiveTrigger(doc, openPanel) {
    const list = findMainTriggers(doc);
    if (!list.length) return null;
    if (list.length === 1) return list[0];
    const vis = list.filter(isElementVisible);
    const pool = vis.length ? vis : list;
    for (let i = 0; i < pool.length; i++) {
      if (ga(pool[i], 'aria-expanded') === 'true' || ga(pool[i], 'data-state') === 'open') return pool[i];
    }
    if (openPanel) {
      const pCid = readFiberContext(openPanel)?.conversationId;
      if (pCid) {
        for (let i = 0; i < pool.length; i++) {
          if (readFiberContext(pool[i])?.conversationId === pCid) return pool[i];
        }
      }
    }
    return pool[0];
  }

  function readMemoryStore() {
    const models = new Map();
    const orch = new Map();
    try {
      const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(MEM_KEY) : null;
      if (!raw) return { models, orch };
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return { models, orch };
      const loadMap = (src, dst) => {
        if (!src || typeof src !== 'object' || Array.isArray(src)) return;
        for (const [k, v] of Object.entries(src)) {
          if (!k || FORBIDDEN_KEYS.has(k) || typeof v !== 'string') continue;
          const nk = normalizeEffortKey(v);
          if (nk && EFFORT_ORDER.includes(nk)) dst.set(k, nk);
          if (dst.size >= MAX_MEM_ENTRIES) break;
        }
      };
      if (parsed.v === 2) {
        loadMap(parsed.models, models);
        loadMap(parsed.orch, orch);
      } else {
        loadMap(parsed, models);
      }
    } catch (e) {}
    return { models, orch };
  }

  function writeMemoryStore(modelsMap, orchMap) {
    try {
      if (typeof localStorage === 'undefined') return;
      const toObj = (m) => {
        const obj = {};
        const entries = Array.from(m.entries()).slice(-MAX_MEM_ENTRIES);
        for (let i = 0; i < entries.length; i++) {
          const [k, v] = entries[i];
          if (k && !FORBIDDEN_KEYS.has(k) && EFFORT_ORDER.includes(v)) obj[k] = v;
        }
        return obj;
      };
      localStorage.setItem(MEM_KEY, JSON.stringify({ v: 2, models: toObj(modelsMap), orch: toObj(orchMap) }));
    } catch (e) {}
  }

  const api = Object.freeze({
    __v: 3,
    EFFORT_ORDER,
    EFFORT_LABELS,
    EFFORT_SHORT,
    PANE_SEL,
    TRIG_SEL,
    PANEL_SEL,
    normalizeEffortKey,
    parseModelLabel,
    isClaudeModel,
    isOrchestratorModel,
    effortColorFor,
    getReactFiber,
    readFiberContext,
    resolveOrchPlanner,
    resolveEffortProfile,
    commitOption,
    closeSubmenuStore,
    releasePanelInertLock,
    isElementVisible,
    findOpenModelPanel,
    findMainTriggers,
    resolveActiveTrigger,
    readMemoryStore,
    writeMemoryStore,
    slug,
  });

  root.__AGY_MODEL_FIBER__ = api;
  if (typeof window !== 'undefined' && window && window !== root) window.__AGY_MODEL_FIBER__ = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : this);
