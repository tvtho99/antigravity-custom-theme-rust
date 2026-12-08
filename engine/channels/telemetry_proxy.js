/* Antigravity Pure-Rust Theme Engine — Read-Only Renderer Fiber LS-RPC Proxy (2.34–2.38+, Clean-Room MIT) */
(function (root) {
  'use strict';
  const existing = root?.__AGY_LS_PROXY__ || (typeof window !== 'undefined' ? window?.__AGY_LS_PROXY__ : null);
  if (!root || (existing && !existing._agyLsProxy && !String(existing).includes('disallowed_method'))) return;

  const GUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  const ALLOWED = new Set([
    'Probe',
    'PeekContextState',
    'GetUserStatus',
    'RetrieveUserQuotaSummary',
    'GetCascadeTrajectory',
  ]);
  const CACHE_TTL_MS = 20000;
  const FIBER_VISIT_LIMIT = 4000;

  let cachedLsRef = null;
  let cachedLsAt = 0;
  let cachedMgrRef = null;
  let cachedMgrAt = 0;
  let cachedReduxRef = null;
  let cachedReduxAt = 0;

  const isFn = (v) => typeof v === 'function';
  const isObj = (v) => Boolean(v && typeof v === 'object');
  const wr = (v) => (typeof WeakRef === 'function' && isObj(v) ? new WeakRef(v) : { deref: () => v });

  function numVal(v) {
    if (typeof v === 'bigint') {
      const n = Number(v);
      return Number.isSafeInteger(n) ? n : undefined;
    }
    if (typeof v === 'number') return Number.isFinite(v) ? v : undefined;
    if (typeof v === 'string' && v.trim()) {
      const n = Number(v.trim());
      return Number.isFinite(n) ? n : undefined;
    }
    return undefined;
  }

  function numStr(v) {
    const n = numVal(v);
    return n !== undefined ? String(Math.trunc(n)) : undefined;
  }

  function tsIso(v) {
    if (v === null || v === undefined || v === '') return undefined;
    if (typeof v === 'bigint' || typeof v === 'number') {
      const n = Number(v);
      if (!Number.isFinite(n) || n <= 0) return undefined;
      const d = new Date(n > 1e11 ? n : n * 1000);
      return Number.isFinite(d.getTime()) ? d.toISOString() : undefined;
    }
    if (typeof v === 'string') {
      const ms = Date.parse(v);
      return Number.isFinite(ms) ? new Date(ms).toISOString() : undefined;
    }
    if (isObj(v)) {
      const sec = Number(v.seconds ?? 0);
      const nanos = Number(v.nanos ?? 0);
      if (!Number.isFinite(sec) || sec <= 0) return undefined;
      const ms = sec * 1000 + (Number.isFinite(nanos) && nanos >= 0 ? Math.floor(nanos / 1e6) : 0);
      const d = new Date(ms);
      return Number.isFinite(d.getTime()) ? d.toISOString() : undefined;
    }
    return undefined;
  }

  function tsSec(v) {
    const iso = tsIso(v);
    return iso ? Math.floor(Date.parse(iso) / 1000) : 0;
  }

  function durVal(v) {
    if (v === null || v === undefined) return undefined;
    if (typeof v === 'number') return Number.isFinite(v) && v >= 0 ? v : undefined;
    if (typeof v === 'string') return /^\d+(?:\.\d+)?s$/.test(v.trim()) ? v.trim() : undefined;
    if (isObj(v) && (v.seconds !== undefined || v.nanos !== undefined)) {
      const sec = Math.trunc(Number(v.seconds ?? 0));
      const nanos = Math.trunc(Number(v.nanos ?? 0));
      if (Number.isSafeInteger(sec) && sec >= 0 && Number.isInteger(nanos) && nanos >= 0 && nanos < 1e9) {
        return { seconds: sec, nanos };
      }
    }
    return undefined;
  }

  function isLsClient(v) {
    return isObj(v)
      && isFn(v.getCascadeTrajectory)
      && (isFn(v.getUserStatus) || isFn(v.retrieveUserQuotaSummary));
  }

  function isAgentMgr(v) {
    return isObj(v) && isFn(v.peek) && isFn(v.getAgentStates);
  }

  function isReduxStore(v) {
    if (!isObj(v) || !isFn(v.getState)) return false;
    try {
      const st = v.getState();
      return Boolean(st && isObj(st.trajectorySummaries));
    } catch (e) {
      return false;
    }
  }

  function rootFiber() {
    if (typeof document === 'undefined') return null;
    const roots = [document.getElementById('root'), document.querySelector('.agy-shell'), document.body];
    for (let i = 0; i < roots.length; i++) {
      const el = roots[i];
      if (!el) continue;
      const ks = Object.keys(el);
      for (let j = 0; j < ks.length; j++) {
        if (ks[j].startsWith('__reactContainer$') || ks[j].startsWith('__reactFiber$')) {
          const f = el[ks[j]];
          if (f) return f;
        }
      }
    }
    return null;
  }

  function scanFibers(force) {
    const now = Date.now();
    if (!force && cachedLsRef?.deref() && now - cachedLsAt < CACHE_TTL_MS) {
      return {
        ls: cachedLsRef.deref(),
        mgr: cachedMgrRef?.deref() || null,
        redux: cachedReduxRef?.deref() || null,
      };
    }
    const start = rootFiber();
    let ls = cachedLsRef?.deref() || null;
    let mgr = cachedMgrRef?.deref() || null;
    let redux = cachedReduxRef?.deref() || null;
    if (force) { ls = null; mgr = null; redux = null; }

    if (start) {
      const q = [start];
      const seen = new Set();
      let qi = 0;
      let visited = 0;
      while (qi < q.length && visited < FIBER_VISIT_LIMIT) {
        const f = q[qi++];
        if (!f || seen.has(f)) continue;
        seen.add(f);
        visited += 1;

        const props = f.memoizedProps;
        if (isObj(props)) {
          const vals = [props.value, props.store, props.client, props.lsClient];
          for (let i = 0; i < vals.length; i++) {
            const v = vals[i];
            if (!ls && isLsClient(v)) ls = v;
            if (!mgr && isAgentMgr(v)) mgr = v;
            if (!redux && isReduxStore(v)) redux = v;
            if (isObj(v)) {
              if (!ls && isLsClient(v.client)) ls = v.client;
              if (!ls && isLsClient(v.lsClient)) ls = v.lsClient;
            }
          }
        }
        if (ls && mgr && redux) break;
        if (f.child) q.push(f.child);
        if (f.sibling) q.push(f.sibling);
      }
    }
    if (ls) { cachedLsRef = wr(ls); cachedLsAt = now; }
    if (mgr) { cachedMgrRef = wr(mgr); cachedMgrAt = now; }
    if (redux) { cachedReduxRef = wr(redux); cachedReduxAt = now; }
    return { ls, mgr, redux };
  }

  function projectContextWindowUsage(cwu) {
    if (!isObj(cwu)) return undefined;
    const est = numVal(cwu.estimatedTokensUsed);
    if (est === undefined || est < 0) return undefined;
    const mx = numVal(cwu.maxContextTokens);
    return {
      estimatedTokensUsed: Math.trunc(est),
      ...(mx !== undefined && mx > 0 ? { maxContextTokens: Math.trunc(mx) } : {}),
      estimatedAfterCompaction: Boolean(cwu.estimatedAfterCompaction),
    };
  }

  function projectCompactedIndices(raw) {
    const arr = Array.isArray(raw) ? raw : Array.isArray(raw?.compactedAtStepIndices) ? raw.compactedAtStepIndices : null;
    if (!arr || !arr.length) return undefined;
    const out = [];
    for (let i = 0; i < arr.length; i++) {
      const n = numVal(arr[i]);
      if (n !== undefined && Number.isInteger(n) && n >= 0) out.push(n);
    }
    return out.length ? out.slice(-64) : undefined;
  }

  function readLiveAgentState(mgr, cid) {
    if (!mgr || !cid) return null;
    try {
      const prov = mgr.peek(cid) || mgr.peek(cid.toLowerCase());
      const st = prov && isFn(prov.getState) ? prov.getState() : null;
      if (!isObj(st)) return null;
      const contextWindowUsage = projectContextWindowUsage(st.contextWindowUsage);
      const compactedAtStepIndices = projectCompactedIndices(st.compactedAtStepIndices || st.compactionInfo);
      const totalSteps = numVal(st.trajectorySlice?.totalStepsLength);
      const status = typeof st.status === 'bigint' ? Number(st.status) : st.status;
      return {
        ...(contextWindowUsage ? { contextWindowUsage } : {}),
        ...(compactedAtStepIndices ? { compactedAtStepIndices } : {}),
        ...(totalSteps !== undefined && totalSteps >= 0 ? { stepCount: totalSteps } : {}),
        ...(status !== undefined ? { status } : {}),
      };
    } catch (e) {
      return null;
    }
  }

  async function invoke(method, params) {
    if (!ALLOWED.has(method)) return { ok: false, error: 'disallowed_method' };
    const p = isObj(params) ? params : {};
    const { ls, mgr, redux } = scanFibers(false);

    if (method === 'Probe') {
      return { ok: true, data: { available: Boolean(ls), hasMgr: Boolean(mgr), hasRedux: Boolean(redux) } };
    }

    if (method === 'PeekContextState') {
      const cid = String(p.cascadeId || '').trim();
      if (!GUID_RE.test(cid)) return { ok: false, error: 'invalid_cascade_id' };
      const live = readLiveAgentState(mgr, cid);
      let sum = null;
      try {
        const sums = redux?.getState?.()?.trajectorySummaries?.summaries;
        sum = sums && (sums[cid] || sums[cid.toLowerCase()]) || null;
      } catch (e) {}
      const sumSteps = sum ? numVal(sum.stepCount ?? sum.numTotalSteps) : undefined;
      const stepCount = live?.stepCount !== undefined && sumSteps !== undefined
        ? Math.max(live.stepCount, sumSteps)
        : (live?.stepCount ?? sumSteps);
      return {
        ok: true,
        data: {
          ...(stepCount !== undefined ? { stepCount } : {}),
          ...(live?.status !== undefined ? { status: live.status } : sum?.status !== undefined ? { status: typeof sum.status === 'bigint' ? Number(sum.status) : sum.status } : {}),
          ...(live?.contextWindowUsage ? { contextWindowUsage: live.contextWindowUsage } : {}),
          ...(live?.compactedAtStepIndices ? { compactedAtStepIndices: live.compactedAtStepIndices } : {}),
        },
      };
    }

    if (!ls) return { ok: false, error: 'renderer_ls_unavailable' };

    try {
      if (method === 'GetUserStatus') {
        if (!isFn(ls.getUserStatus)) return { ok: false, error: 'method_missing' };
        const r = await ls.getUserStatus({});
        const us = r?.userStatus || {};
        const cfgs = us.cascadeModelConfigData?.clientModelConfigs || [];
        return {
          ok: true,
          data: {
            userStatus: {
              cascadeModelConfigData: {
                clientModelConfigs: cfgs.slice(0, 128).map((c) => ({
                  label: typeof c?.label === 'string' ? c.label : '',
                  modelId: typeof c?.modelId === 'string' ? c.modelId : '',
                  quotaInfo: c?.quotaInfo ? {
                    remainingFraction: c.quotaInfo.remainingFraction,
                    resetTime: tsIso(c.quotaInfo.resetTime),
                  } : undefined,
                })),
              },
            },
          },
        };
      }

      if (method === 'RetrieveUserQuotaSummary') {
        if (!isFn(ls.retrieveUserQuotaSummary)) return { ok: false, error: 'method_missing' };
        const r = await ls.retrieveUserQuotaSummary(p.forceRefresh ? { forceRefresh: true } : {});
        const rootObj = r?.response || r || {};
        const groups = Array.isArray(rootObj.groups) ? rootObj.groups.map((g) => ({
          displayName: typeof g?.displayName === 'string' ? g.displayName : '',
          buckets: Array.isArray(g?.buckets) ? g.buckets.map((b) => ({
            bucketId: typeof b?.bucketId === 'string' ? b.bucketId : '',
            displayName: typeof b?.displayName === 'string' ? b.displayName : '',
            window: typeof b?.window === 'string' ? b.window : undefined,
            disabled: Boolean(b?.disabled),
            remainingFraction: b?.remainingFraction ?? (b?.remaining?.case === 'remainingFraction' ? b.remaining.value : b?.remaining?.remainingFraction),
            resetTime: tsIso(b?.resetTime),
          })) : [],
        })) : [];
        return { ok: true, data: { response: { groups } } };
      }

      if (method === 'GetCascadeTrajectory') {
        const cid = String(p.cascadeId || '').trim();
        if (!GUID_RE.test(cid)) return { ok: false, error: 'invalid_cascade_id' };
        const t = await ls.getCascadeTrajectory({ cascadeId: cid });
        const traj = t?.trajectory || {};
        const rawSteps = Array.isArray(traj.steps) ? traj.steps : [];
        const rawGms = Array.isArray(traj.generatorMetadata) ? traj.generatorMetadata : [];
        const live = readLiveAgentState(mgr, cid);
        const rawStatus = typeof t?.status === 'bigint' ? Number(t.status) : t?.status;
        const totalSteps = numVal(t?.numTotalSteps) ?? rawSteps.length;
        const totalGms = numVal(t?.numTotalGeneratorMetadata) ?? rawGms.length;
        const contextWindowUsage = live?.contextWindowUsage || projectContextWindowUsage(t?.contextWindowUsage || traj.contextWindowUsage);
        const compactedAtStepIndices = live?.compactedAtStepIndices || projectCompactedIndices(t?.compactedAtStepIndices || traj.compactedAtStepIndices);

        const lastStep = rawSteps.length ? rawSteps[rawSteps.length - 1] : null;
        const lastMeta = lastStep?.metadata || {};
        const lastGm = rawGms.length ? rawGms[rawGms.length - 1] : null;
        const lastCm = lastGm && ((lastGm.metadata?.case === 'chatModel' && lastGm.metadata.value) || lastGm.chatModel);
        const lastU = lastCm?.usage;
        const lastStepSig = [
          rawStatus ?? '',
          rawSteps.length,
          totalGms,
          `${lastStep?.step?.case || ''}:${tsSec(lastMeta.completedAt)}:${tsSec(lastMeta.startedAt)}`,
          lastU ? `${numStr(lastU.inputTokens) || ''}:${numStr(lastU.cacheReadTokens) || ''}:${numStr(lastU.cacheWriteTokens) || ''}:${numStr(lastU.outputTokens) || ''}` : '',
          contextWindowUsage ? `${contextWindowUsage.estimatedTokensUsed}:${contextWindowUsage.maxContextTokens ?? ''}` : '',
          compactedAtStepIndices ? compactedAtStepIndices.length : 0,
        ].join('|');

        if (typeof p.lastStepCount === 'number' && typeof p.lastStepSig === 'string' && p.lastStepSig && p.lastStepCount === totalSteps && p.lastStepSig === lastStepSig) {
          return {
            ok: true,
            data: {
              unchanged: true,
              status: rawStatus,
              numTotalSteps: totalSteps,
              lastStepSig,
              ...(contextWindowUsage ? { contextWindowUsage } : {}),
              ...(compactedAtStepIndices ? { compactedAtStepIndices } : {}),
            },
          };
        }

        // Strict numeric/structural projection only: zero prompt or message text leaves renderer
        const steps = rawSteps.map((s) => {
          const sc = s?.step?.case || '';
          const sv = s?.step?.value || null;
          const item = {
            type: typeof s?.type === 'bigint' ? Number(s.type) : s?.type,
            stepCase: sc,
          };
          if (sc === 'plannerResponse' && isObj(sv)) {
            item.hasToolCalls = Array.isArray(sv.toolCalls) && sv.toolCalls.length > 0;
            item.hasResponseText = typeof sv.response === 'string' && sv.response.trim().length > 0;
          }
          return item;
        });

        const gms = [];
        for (let i = 0; i < rawGms.length; i++) {
          const g = rawGms[i];
          const cm = g && ((g.metadata?.case === 'chatModel' && g.metadata.value) || g.chatModel);
          if (!cm || !cm.usage) continue;
          const u = cm.usage;
          const cw = cm.chatStartMetadata?.contextWindowMetadata;
          gms.push({
            stepIndices: Array.isArray(g.stepIndices) ? g.stepIndices.map(Number) : [],
            chatModel: {
              modelDisplayName: typeof cm.modelDisplayName === 'string' ? cm.modelDisplayName : undefined,
              responseModel: typeof cm.responseModel === 'string' ? cm.responseModel : undefined,
              timeToFirstToken: durVal(cm.timeToFirstToken),
              streamingDuration: durVal(cm.streamingDuration),
              usage: {
                inputTokens: numStr(u.inputTokens),
                outputTokens: numStr(u.outputTokens),
                thinkingOutputTokens: numStr(u.thinkingOutputTokens),
                responseOutputTokens: numStr(u.responseOutputTokens),
                cacheWriteTokens: numStr(u.cacheWriteTokens),
                cacheReadTokens: numStr(u.cacheReadTokens),
                apiProvider: typeof u.apiProvider === 'string' ? u.apiProvider : undefined,
                messageId: typeof u.messageId === 'string' ? u.messageId : undefined,
                responseId: typeof u.responseId === 'string' ? u.responseId : undefined,
              },
              chatStartMetadata: cw ? {
                contextWindowMetadata: {
                  estimatedTokensUsed: numVal(cw.estimatedTokensUsed ?? cw.tokenBreakdown?.totalTokens),
                  maxContextTokens: numVal(cw.maxContextTokens),
                },
              } : undefined,
            },
          });
        }

        return {
          ok: true,
          data: {
            status: rawStatus,
            numTotalSteps: totalSteps,
            numTotalGeneratorMetadata: totalGms,
            lastStepSig,
            ...(contextWindowUsage ? { contextWindowUsage } : {}),
            ...(compactedAtStepIndices ? { compactedAtStepIndices } : {}),
            trajectory: {
              cascadeId: traj.cascadeId || cid,
              steps,
              generatorMetadata: gms,
            },
          },
        };
      }
    } catch (err) {
      cachedLsRef = null;
      return { ok: false, error: String(err?.message || err || 'renderer_ls_error') };
    }
    return { ok: false, error: 'unsupported_method' };
  }

  invoke._agyLsProxy = 1;
  root.__AGY_LS_PROXY__ = invoke;
  if (typeof window !== 'undefined' && window && window !== root) window.__AGY_LS_PROXY__ = invoke;
  if (typeof module === 'object' && module.exports) module.exports = invoke;
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : this);
