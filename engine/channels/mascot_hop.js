/* Antigravity Pure-Rust Theme Engine — Pixel Companions Cross-Pane Hop & Roof Transition (Clean-Room MIT) */
(function (root) {
  'use strict';
  if (!root || typeof document === 'undefined') return;

  const STYLE_ID = 'agy-mascot-hop-css';
  const ATTR_HOP = 'data-agy-mascot-hop';
  const COMPOSER_SEL = '.surface-composer, .surface-composer-card, [data-testid="agent-input-box"]';
  const IGNORED_SEL = '#agy-custom-theme-modal-backdrop, [role="dialog"], [data-testid="subagent-tab-conversation"]';
  const SIDE_SEL = '[data-side-panel-focus-scope="true"], [data-testid="side-question-panel"], [data-side-panel-body], .agent-side-panel';
  const INPUT_SEL = '[contenteditable="true"], [data-lexical-editor], textarea, input, [role="textbox"]';

  const HOP_CSS = [
    '.agy-mascot-stage[data-agy-mascot-hop="dive-out"],.agy-mascot-stage[data-agy-mascot-hop="pop-in"]{clip-path:inset(-140px -64px 0 -64px);overflow:visible!important;pointer-events:none!important;}',
    '.agy-mascot-stage[data-agy-mascot-hop="hop-up"],.agy-mascot-stage[data-agy-mascot-hop="gravity-land"]{clip-path:none;overflow:visible!important;pointer-events:none!important;}',
    '.agy-mascot-stage[data-agy-mascot-hop] .agy-mascot-actor-wrap{will-change:transform,opacity;transform-origin:50% 85%;}',
    '.agy-mascot-stage[data-agy-mascot-hop="dive-out"] .agy-mascot-actor-wrap{animation:agy-m-dive 200ms cubic-bezier(.32,0,.67,.22) both;}',
    '.agy-mascot-stage[data-agy-mascot-hop="pop-in"] .agy-mascot-actor-wrap{animation:agy-m-pop 260ms cubic-bezier(.22,1,.36,1) both;}',
    '.agy-mascot-stage[data-agy-mascot-hop="hop-up"] .agy-mascot-actor-wrap{animation:agy-m-hopup 280ms cubic-bezier(.22,1,.36,1) both;}',
    '.agy-mascot-stage[data-agy-mascot-hop="gravity-land"] .agy-mascot-actor-wrap{animation:agy-m-land 340ms ease-out both;}',
    '@keyframes agy-m-dive{0%{transform:translate3d(0,0,0) rotate(0deg) scale(1,1);opacity:1}24%{transform:translate3d(0,4px,0) rotate(-8deg) scale(1.12,.84);opacity:1}54%{transform:translate3d(5px,-8px,0) rotate(56deg) scale(.92,1.06);opacity:.95}100%{transform:translate3d(12px,42px,0) rotate(160deg) scale(.68,.64);opacity:0}}',
    '@keyframes agy-m-pop{0%{transform:translate3d(-8px,40px,0) rotate(-30deg) scale(.76,1.12);opacity:0}35%{transform:translate3d(0,-16px,0) rotate(6deg) scale(.94,1.08);opacity:1}74%{transform:translate3d(0,4px,0) rotate(-2deg) scale(1.12,.86);opacity:1}100%{transform:translate3d(0,0,0) rotate(0deg) scale(1,1);opacity:1}}',
    '@keyframes agy-m-hopup{0%{transform:translate3d(0,var(--agy-hop-dy,44px),0) scale(1.08,.9)}45%{transform:translate3d(0,-10px,0) scale(.94,1.08)}80%{transform:translate3d(0,3px,0) scale(1.08,.9)}100%{transform:translate3d(0,0,0) scale(1,1)}}',
    '@keyframes agy-m-land{0%{transform:translate3d(0,calc(-1 * var(--agy-hop-dy,44px)),0) scale(.95,1.06)}62%{transform:translate3d(0,4px,0) scale(1.12,.86)}84%{transform:translate3d(0,-3px,0) scale(.97,1.04)}100%{transform:translate3d(0,0,0) scale(1,1)}}',
    '@media (prefers-reduced-motion:reduce){.agy-mascot-stage[data-agy-mascot-hop] .agy-mascot-actor-wrap{animation:none!important;}}'
  ].join('');

  let activeTimer = 0;
  let activeStage = null;

  function ensureStyle() {
    let el = document.getElementById(STYLE_ID);
    if (!el) {
      el = document.createElement('style');
      el.id = STYLE_ID;
      el.setAttribute('data-agy-owned', '1');
      el.textContent = HOP_CSS;
      (document.head || document.documentElement).appendChild(el);
    }
    return el;
  }

  function isReducedMotion() {
    try {
      return Boolean(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    } catch (e) {
      return false;
    }
  }

  function cancelForStage(stageEl) {
    if (activeTimer) {
      clearTimeout(activeTimer);
      activeTimer = 0;
    }
    const target = stageEl || activeStage;
    if (target) {
      target.removeAttribute(ATTR_HOP);
      target.style.removeProperty('--agy-hop-dy');
    }
    activeStage = null;
  }

  function shouldTransferFocus(ctx) {
    if (!ctx || !ctx.target || !ctx.targetCard) return false;
    const el = ctx.target.nodeType === 1 ? ctx.target : ctx.target.parentElement;
    if (!el || el.closest(IGNORED_SEL) || ctx.targetCard.closest(IGNORED_SEL)) return false;
    if (ctx.currentCard && ctx.currentCard === ctx.targetCard) return false;
    const isSide = Boolean(ctx.targetCard.closest(SIDE_SEL));
    if (isSide) {
      return Boolean(el.closest(INPUT_SEL) || el.closest(COMPOSER_SEL));
    }
    return true;
  }

  function runPaneHop(opts) {
    const { stageEl, toCard, enabled = true, onCommit } = opts || {};
    if (!stageEl || !toCard) return false;
    cancelForStage(stageEl);
    if (!enabled || isReducedMotion()) {
      if (typeof onCommit === 'function') onCommit();
      return false;
    }
    ensureStyle();
    activeStage = stageEl;
    stageEl.setAttribute(ATTR_HOP, 'dive-out');
    activeTimer = setTimeout(() => {
      activeTimer = 0;
      if (typeof onCommit === 'function') onCommit();
      if (!stageEl.isConnected) {
        cancelForStage(stageEl);
        return;
      }
      stageEl.setAttribute(ATTR_HOP, 'pop-in');
      activeTimer = setTimeout(() => {
        cancelForStage(stageEl);
      }, 270);
    }, 205);
    return true;
  }

  function runRoofHop(opts) {
    const { stageEl, direction = 'hop-up', deltaPx = 44, enabled = true, onComplete } = opts || {};
    if (!stageEl || !enabled || isReducedMotion()) {
      if (typeof onComplete === 'function') onComplete();
      return false;
    }
    ensureStyle();
    cancelForStage(stageEl);
    activeStage = stageEl;
    stageEl.style.setProperty('--agy-hop-dy', Math.max(16, Math.min(120, Math.round(deltaPx))) + 'px');
    stageEl.setAttribute(ATTR_HOP, direction === 'gravity-land' ? 'gravity-land' : 'hop-up');
    activeTimer = setTimeout(() => {
      cancelForStage(stageEl);
      if (typeof onComplete === 'function') onComplete();
    }, direction === 'gravity-land' ? 350 : 290);
    return true;
  }

  function dispose() {
    cancelForStage();
    const el = document.getElementById(STYLE_ID);
    if (el) el.remove();
  }

  root.__AGY_MASCOT_HOP__ = {
    shouldTransferFocus,
    runPaneHop,
    runRoofHop,
    cancelForStage,
    dispose,
  };
})(typeof window !== 'undefined' ? window : globalThis);
