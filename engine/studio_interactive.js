/* Antigravity Pure-Rust Theme Engine — Studio Interactive Search, Floating Tooltip & Header i18n (MIT) */
(function (root, factory) {
  'use strict';
  const api = factory(root);
  if (root) root.__AGY_STUDIO_INTERACTIVE__ = api;
  if (typeof window !== 'undefined' && window && window !== root) window.__AGY_STUDIO_INTERACTIVE__ = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : this, function (root) {
  'use strict';

  const getLang = (lang) => ((lang || root?.__AGY_LANG__) === 'vi' ? 'vi' : 'en');
  const tr = (en, vi, lang) => (
    typeof root?.__AGY_TR__ === 'function'
      ? root.__AGY_TR__(en, vi, lang)
      : (getLang(lang) === 'vi' ? vi : en)
  );

  function getStudioSettingMetaRaw() {
    return root?.__AGY_STUDIO_META__?.getRaw?.() || {};
  }

  function getStudioSettingMeta(lang) {
    return root?.__AGY_STUDIO_META__?.getMeta?.(getLang(lang)) || {};
  }

  function normalizeStudioSearch(value) {
    return String(value || '')
      .toLowerCase()
      .replace(/đ/g, 'd')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9+%]+/g, ' ')
      .trim();
  }

  function studioTokensMatch(tokens, text, words, exactShort = false) {
    if (!tokens.length) return true;
    for (let i = 0; i < tokens.length; i++) {
      const tok = tokens[i];
      if (tok.length <= 2) {
        let hit = false;
        for (let j = 0; j < words.length; j++) {
          if (exactShort ? words[j] === tok : words[j].startsWith(tok)) { hit = true; break; }
        }
        if (!hit) return false;
      } else if (!text.includes(tok)) {
        return false;
      }
    }
    return true;
  }

  function studioDiacriticLower(value) {
    return String(value || '')
      .toLowerCase()
      .normalize('NFC')
      .replace(/[^\p{L}\p{N}+%]+/gu, ' ')
      .trim();
  }

  function matchStudioSetting(rawQuery, entry) {
    const normQuery = normalizeStudioSearch(rawQuery);
    if (!normQuery) return 0;
    const tokens = normQuery.split(/\s+/).filter(Boolean);
    if (!tokens.length) return 0;
    const rawClean = studioDiacriticLower(rawQuery);
    const hasDiacritics = rawClean !== normQuery;
    const exactDiacritic = hasDiacritics && entry.rawFull && rawClean
      ? studioTokensMatch(rawClean.split(/\s+/).filter(Boolean), entry.rawFull, entry.rawFullWords, true)
      : false;
    if (exactDiacritic) {
      if (studioTokensMatch(tokens, entry.titleNorm, entry.titleWords, true)) return 5;
      if (studioTokensMatch(tokens, entry.titleNorm, entry.titleWords, false)) return 4.5;
      return 4;
    }
    if (studioTokensMatch(tokens, entry.titleNorm, entry.titleWords, true)) return 3;
    if (studioTokensMatch(tokens, entry.titleNorm, entry.titleWords, false)) return 2.5;
    if (studioTokensMatch(tokens, entry.primaryNorm, entry.primaryWords, true)) return 2;
    if (studioTokensMatch(tokens, entry.primaryNorm, entry.primaryWords, false)) return 1;
    if (normQuery.length >= 3 && entry.descNorm && studioTokensMatch(tokens, entry.descNorm, entry.descWords, false)) return 0.5;
    return 0;
  }

  let studioTipShowTimer = 0;
  let studioTipHideTimer = 0;
  let studioTipLastShownAt = 0;
  let studioTipAnchor = null;

  function clearTooltipTimers() {
    if (studioTipShowTimer) { clearTimeout(studioTipShowTimer); studioTipShowTimer = 0; }
    if (studioTipHideTimer) { clearTimeout(studioTipHideTimer); studioTipHideTimer = 0; }
  }

  function hideTooltip(immediate = true) {
    clearTooltipTimers();
    const doHide = () => {
      studioTipHideTimer = 0;
      if (studioTipAnchor && typeof studioTipAnchor.removeAttribute === 'function') {
        studioTipAnchor.removeAttribute('aria-describedby');
      }
      studioTipAnchor = null;
      const tip = typeof document !== 'undefined' ? document.getElementById('agy-studio-tooltip') : null;
      if (tip) {
        if (tip.dataset) tip.dataset.visible = '0';
        if (typeof tip.setAttribute === 'function') tip.setAttribute('aria-hidden', 'true');
      }
    };
    if (immediate) doHide();
    else studioTipHideTimer = setTimeout(doHide, 80);
  }

  function ensureStudioTooltipEl(backdrop) {
    let tip = typeof document !== 'undefined' ? document.getElementById('agy-studio-tooltip') : null;
    if (tip) return tip;
    if (!backdrop || typeof document === 'undefined' || typeof document.createElement !== 'function' || typeof backdrop.appendChild !== 'function') {
      return null;
    }
    tip = document.createElement('div');
    tip.id = 'agy-studio-tooltip';
    if (typeof tip.setAttribute === 'function') {
      tip.setAttribute('role', 'tooltip');
      tip.setAttribute('aria-hidden', 'true');
    }
    const head = document.createElement('div');
    head.id = 'agy-studio-tooltip-head';
    const titleEl = document.createElement('span');
    titleEl.id = 'agy-studio-tooltip-title';
    const badgeEl = document.createElement('span');
    badgeEl.id = 'agy-studio-tooltip-badge';
    head.appendChild(titleEl);
    head.appendChild(badgeEl);
    const descEl = document.createElement('div');
    descEl.id = 'agy-studio-tooltip-desc';
    const hintEl = document.createElement('div');
    hintEl.id = 'agy-studio-tooltip-hint';
    const arrowEl = document.createElement('div');
    arrowEl.id = 'agy-studio-tooltip-arrow';
    tip.appendChild(head);
    tip.appendChild(descEl);
    tip.appendChild(hintEl);
    tip.appendChild(arrowEl);
    backdrop.appendChild(tip);
    return tip;
  }

  function positionStudioTooltip(tip, anchorEl, dialogEl) {
    if (!tip || !anchorEl || typeof anchorEl.getBoundingClientRect !== 'function') return;
    const anchorRect = anchorEl.getBoundingClientRect();
    const win = typeof window !== 'undefined' ? window : root;
    const vw = typeof win?.innerWidth === 'number' && win.innerWidth > 0 ? win.innerWidth : 1280;
    const vh = typeof win?.innerHeight === 'number' && win.innerHeight > 0 ? win.innerHeight : 800;
    const margin = 12;
    let boundLeft = margin;
    let boundRight = vw - margin;
    let boundTop = margin;
    let boundBottom = vh - margin;
    if (dialogEl && typeof dialogEl.getBoundingClientRect === 'function') {
      const dr = dialogEl.getBoundingClientRect();
      if (dr.width > 0 && dr.height > 0) {
        boundLeft = Math.max(margin, dr.left + 8);
        boundRight = Math.min(vw - margin, dr.right - 8);
        boundTop = Math.max(margin, dr.top + 8);
        boundBottom = Math.min(vh - margin, dr.bottom - 8);
      }
    }
    const tipRect = typeof tip.getBoundingClientRect === 'function' ? tip.getBoundingClientRect() : null;
    const tipW = tip.offsetWidth || (tipRect && tipRect.width) || 260;
    const tipH = tip.offsetHeight || (tipRect && tipRect.height) || 76;
    const gap = 10;
    const anchorCenterX = anchorRect.left + anchorRect.width / 2;

    let left = anchorCenterX - tipW / 2;
    if (left + tipW > boundRight) left = boundRight - tipW;
    if (left < boundLeft) left = boundLeft;

    let placement = 'top';
    let top = anchorRect.top - tipH - gap;
    if (top < boundTop) {
      const belowTop = anchorRect.bottom + gap;
      if (belowTop + tipH <= boundBottom || (vh - anchorRect.bottom) >= anchorRect.top) {
        placement = 'bottom';
        top = Math.min(belowTop, vh - margin - tipH);
      } else {
        top = margin;
      }
    }
    if (top < margin) top = margin;

    tip.style.left = Math.round(left) + 'px';
    tip.style.top = Math.round(top) + 'px';
    if (tip.dataset) tip.dataset.placement = placement;
    const arrow = tip.querySelector ? tip.querySelector('#agy-studio-tooltip-arrow') : null;
    if (arrow && arrow.style) {
      const minArrow = 12;
      const maxArrow = Math.max(minArrow, tipW - 20);
      const arrowLeft = Math.max(minArrow, Math.min(maxArrow, anchorCenterX - left - 4));
      arrow.style.left = Math.round(arrowLeft) + 'px';
    }
  }

  function showTooltip(anchorEl, meta, backdrop, immediate = false) {
    if (!anchorEl || !meta || !backdrop || backdrop.isConnected === false || backdrop.style?.display === 'none') return;
    clearTooltipTimers();
    const render = () => {
      studioTipShowTimer = 0;
      if (!backdrop || backdrop.isConnected === false || backdrop.style?.display === 'none' || anchorEl.isConnected === false) return;
      const tip = ensureStudioTooltipEl(backdrop);
      if (!tip) return;
      const titleEl = tip.querySelector ? tip.querySelector('#agy-studio-tooltip-title') : null;
      const badgeEl = tip.querySelector ? tip.querySelector('#agy-studio-tooltip-badge') : null;
      const descEl = tip.querySelector ? tip.querySelector('#agy-studio-tooltip-desc') : null;
      const hintEl = tip.querySelector ? tip.querySelector('#agy-studio-tooltip-hint') : null;
      if (titleEl) titleEl.textContent = meta.title || '';
      if (badgeEl) {
        badgeEl.textContent = meta.badge || '';
        badgeEl.style.display = meta.badge ? '' : 'none';
      }
      if (descEl) descEl.textContent = meta.desc || '';
      if (hintEl) {
        hintEl.textContent = meta.hint || '';
        hintEl.style.display = meta.hint ? '' : 'none';
      }
      const dialogEl = backdrop.querySelector ? backdrop.querySelector('#agy-custom-theme-modal-dialog') : null;
      positionStudioTooltip(tip, anchorEl, dialogEl);
      if (studioTipAnchor && studioTipAnchor !== anchorEl && typeof studioTipAnchor.removeAttribute === 'function') {
        studioTipAnchor.removeAttribute('aria-describedby');
      }
      studioTipAnchor = anchorEl;
      if (typeof anchorEl.setAttribute === 'function') {
        anchorEl.setAttribute('aria-describedby', 'agy-studio-tooltip');
      }
      if (tip.dataset) tip.dataset.visible = '1';
      if (typeof tip.setAttribute === 'function') tip.setAttribute('aria-hidden', 'false');
      studioTipLastShownAt = Date.now();
    };
    const isWarm = Boolean(studioTipAnchor) || (Date.now() - (studioTipLastShownAt || 0)) < 280;
    if (immediate) render();
    else studioTipShowTimer = setTimeout(render, isWarm ? 25 : 150);
  }

  function isStudioTargetVisible(el, stopAt) {
    let cur = el;
    while (cur && cur !== stopAt) {
      if (cur.hidden) return false;
      if (cur.style && cur.style.display === 'none') return false;
      cur = cur.parentElement;
    }
    return true;
  }

  function scrollStudioTargetIntoView(targetEl, scrollEl, container) {
    if (!targetEl) return;
    const win = typeof window !== 'undefined' ? window : root;
    const reduced = typeof win?.matchMedia === 'function'
      && Boolean(win.matchMedia('(prefers-reduced-motion: reduce)')?.matches);
    const behavior = reduced ? 'auto' : 'smooth';
    const box = (scrollEl && typeof scrollEl.scrollHeight === 'number' && typeof scrollEl.clientHeight === 'number' && scrollEl.scrollHeight > scrollEl.clientHeight + 2)
      ? scrollEl
      : (container && typeof container.scrollHeight === 'number' && typeof container.clientHeight === 'number' && container.scrollHeight > container.clientHeight + 2)
      ? container
      : null;
    if (box && typeof targetEl.getBoundingClientRect === 'function' && typeof box.getBoundingClientRect === 'function') {
      const trRect = targetEl.getBoundingClientRect();
      const br = box.getBoundingClientRect();
      const nextTop = Math.max(0, Math.min(
        box.scrollHeight - box.clientHeight,
        box.scrollTop + (trRect.top - br.top) - (box.clientHeight - trRect.height) / 2
      ));
      if (typeof box.scrollTo === 'function') {
        box.scrollTo({ top: nextTop, behavior });
      } else {
        box.scrollTop = nextTop;
      }
      return;
    }
    if (typeof targetEl.scrollIntoView === 'function') {
      targetEl.scrollIntoView({ behavior, block: 'center', inline: 'nearest' });
    }
  }

  function buildStudioEntry(key, targetEl, meta, extraText, rawMeta) {
    const titleParts = [meta.title || ''];
    if (rawMeta && rawMeta.title && rawMeta.title !== meta.title) titleParts.push(rawMeta.title);
    if (rawMeta && rawMeta.titleVi && rawMeta.titleVi !== meta.title) titleParts.push(rawMeta.titleVi);
    const descParts = [meta.desc || ''];
    if (rawMeta && rawMeta.desc && rawMeta.desc !== meta.desc) descParts.push(rawMeta.desc);
    if (rawMeta && rawMeta.descVi && rawMeta.descVi !== meta.desc) descParts.push(rawMeta.descVi);
    const titleNorm = normalizeStudioSearch(titleParts.join(' '));
    const primaryNorm = normalizeStudioSearch([
      titleParts.join(' '),
      meta.badge || '',
      rawMeta?.badge || '',
      rawMeta?.badgeVi || '',
      extraText || '',
      meta.keywords || '',
    ].join(' '));
    const descNorm = normalizeStudioSearch(descParts.join(' '));
    const rawFull = studioDiacriticLower([
      titleParts.join(' '),
      descParts.join(' '),
      meta.hint || '',
      rawMeta?.hintVi || '',
    ].join(' '));
    return {
      key,
      el: targetEl,
      meta,
      titleNorm,
      titleWords: titleNorm ? titleNorm.split(/\s+/) : [],
      primaryNorm,
      primaryWords: primaryNorm ? primaryNorm.split(/\s+/) : [],
      descNorm,
      descWords: descNorm ? descNorm.split(/\s+/) : [],
      rawFull,
      rawFullWords: rawFull ? rawFull.split(/\s+/) : [],
    };
  }

  function setup(container, deps) {
    const scrollEl = container?.querySelector?.('#agy-theme-scroll-container');
    if (!scrollEl || typeof scrollEl.addEventListener !== 'function') return null;
    const opts = deps || {};
    const themes = opts.themes || {};
    const inputStyles = opts.inputStyles || {};
    const lang = getLang(opts.lang);
    const inLabel = typeof opts.inputStyleLabel === 'function'
      ? opts.inputStyleLabel
      : (item, l) => (getLang(l) === 'vi' && item?.labelVi ? item.labelVi : (item?.label || ''));
    const inDesc = typeof opts.inputStyleDesc === 'function'
      ? opts.inputStyleDesc
      : (item, l) => (getLang(l) === 'vi' && item?.descVi ? item.descVi : (item?.desc || ''));

    const entries = [];
    const metaByKey = new Map();
    const seenEls = new Set();

    const registerItem = (key, targetEl, meta, kind, extraText, rawMeta) => {
      if (!targetEl || seenEls.has(targetEl)) return;
      seenEls.add(targetEl);
      if (typeof targetEl.removeAttribute === 'function' && targetEl.hasAttribute?.('title')) {
        targetEl.removeAttribute('title');
      }
      if (targetEl.dataset) targetEl.dataset.agyStudioKey = key;
      else if (typeof targetEl.setAttribute === 'function') targetEl.setAttribute('data-agy-studio-key', key);
      if (targetEl.classList) {
        if (kind === 'card') targetEl.classList.add('agy-studio-item--card');
        else if (kind === 'control') targetEl.classList.add('agy-studio-item--control');
        else targetEl.classList.add('agy-studio-item');
      }
      metaByKey.set(key, meta);
      entries.push(buildStudioEntry(key, targetEl, meta, extraText, rawMeta));
    };

    const studioMetaRaw = getStudioSettingMetaRaw();
    const studioMeta = getStudioSettingMeta(lang);
    for (const [id, meta] of Object.entries(studioMeta)) {
      if (id.startsWith('demo:')) continue;
      const ctrl = container.querySelector('#' + id);
      if (!ctrl) continue;
      const wrapLabel = typeof ctrl.closest === 'function' ? ctrl.closest('label') : null;
      const targetEl = wrapLabel || ctrl;
      if (ctrl !== targetEl && typeof ctrl.removeAttribute === 'function' && ctrl.hasAttribute?.('title')) {
        ctrl.removeAttribute('title');
      }
      const extraParts = [targetEl.textContent || ''];
      if (ctrl.tagName === 'SELECT' && ctrl.options) {
        for (let i = 0; i < ctrl.options.length; i++) {
          const opt = ctrl.options[i];
          if (opt && opt.textContent) extraParts.push(opt.textContent);
        }
      }
      const kind = (meta.isControl || !wrapLabel) ? 'control' : 'label';
      registerItem(id, targetEl, meta, kind, extraParts.join(' '), studioMetaRaw[id]);
    }

    if (typeof container.querySelectorAll === 'function') {
      container.querySelectorAll('.agy-mascot-demo-btn').forEach((btn) => {
        const demo = btn.getAttribute ? btn.getAttribute('data-demo') : (btn.dataset ? btn.dataset.demo : '');
        const key = 'demo:' + demo;
        const meta = studioMeta[key];
        if (meta) registerItem(key, btn, meta, 'control', btn.textContent || '', studioMetaRaw[key]);
      });
      container.querySelectorAll('.agy-bubble-card').forEach((card) => {
        const name = (card.dataset && card.dataset.name) || (card.getAttribute ? card.getAttribute('data-name') : '') || '';
        if (!name) return;
        const th = themes[name] || {};
        registerItem('bubble:' + name, card, {
          title: name,
          badge: 'User Bubble',
          desc: tr(
            'Apply the "' + name + '" user chat bubble frame and ornament independently from your active wallpaper.',
            'Áp dụng khung viền và họa tiết User Bubble của "' + name + '" độc lập với wallpaper đang dùng.',
            lang
          ),
          keywords: 'user chat bubble frame ornament bong bong tin nhan ' + name + ' ' + (th.concept || ''),
        }, 'card', name + ' ' + (th.concept || ''));
      });
      container.querySelectorAll('.agy-input-card').forEach((card) => {
        const styleKey = (card.dataset && card.dataset.style) || (card.getAttribute ? card.getAttribute('data-style') : '') || '';
        const item = inputStyles[styleKey];
        if (!styleKey || !item) return;
        const lbl = inLabel(item, lang);
        const dsc = inDesc(item, lang);
        registerItem('input:' + styleKey, card, {
          title: lbl || styleKey,
          badge: tr('Composer Style', 'Kiểu Composer', lang),
          desc: (dsc ? dsc + '. ' : '') + tr(
            'Customizes the chat input frame without affecting keyboard shortcuts or attachments.',
            'Tuỳ chỉnh khung ô nhập chat mà không ảnh hưởng phím tắt hay tệp đính kèm.',
            lang
          ),
          keywords: 'composer style input frame o nhap khung chat ' + styleKey + ' ' + (item.label || '') + ' ' + (item.labelVi || '') + ' ' + (item.desc || '') + ' ' + (item.descVi || ''),
        }, 'card', [item.label || '', item.labelVi || '', item.desc || '', item.descVi || ''].join(' '));
      });
      container.querySelectorAll('.agy-preset-card').forEach((card) => {
        const name = (card.dataset && card.dataset.name) || (card.getAttribute ? card.getAttribute('data-name') : '') || '';
        if (!name) return;
        const th = themes[name] || {};
        const conceptNote = th.concept ? th.concept + ' — ' : '';
        registerItem('preset:' + name, card, {
          title: name,
          badge: 'Theme Preset',
          desc: conceptNote + tr(
            'Applies the complete wallpaper backdrop, color palette, unified L-glass, and matching ornaments for this preset.',
            'Áp dụng trọn bộ wallpaper, bảng màu, kính L-glass đồng bộ và họa tiết đi kèm của preset này.',
            lang
          ),
          keywords: 'theme preset backdrop palette giao dien hinh nen ' + name + ' ' + (th.concept || ''),
        }, 'card', name + ' ' + (th.concept || ''));
      });
    }

    const resolveBackdrop = () => (typeof document !== 'undefined' ? document.getElementById('agy-custom-theme-modal-backdrop') : null);
    const findItemEl = (node) => (node && typeof node.closest === 'function' ? node.closest('[data-agy-studio-key]') : null);

    scrollEl.addEventListener('mouseover', (e) => {
      const itemEl = findItemEl(e.target);
      if (!itemEl) return;
      if (itemEl === studioTipAnchor && studioTipHideTimer === 0) return;
      const key = itemEl.dataset ? itemEl.dataset.agyStudioKey : itemEl.getAttribute('data-agy-studio-key');
      const meta = metaByKey.get(key);
      if (meta) showTooltip(itemEl, meta, resolveBackdrop(), false);
    });
    scrollEl.addEventListener('mouseout', (e) => {
      const fromItem = findItemEl(e.target);
      if (!fromItem) return;
      if (findItemEl(e.relatedTarget) === fromItem) return;
      hideTooltip(false);
    });
    scrollEl.addEventListener('mouseleave', () => hideTooltip(true));
    scrollEl.addEventListener('pointerdown', (e) => {
      const t = e.target;
      const tag = t && t.tagName ? t.tagName.toUpperCase() : '';
      if (tag === 'SELECT' || (tag === 'INPUT' && t.type === 'range') || tag === 'TEXTAREA') {
        hideTooltip(true);
      }
    }, { passive: true });
    scrollEl.addEventListener('focusin', (e) => {
      const t = e.target;
      if (!t || (typeof t.matches === 'function' && !t.matches(':focus-visible'))) return;
      const itemEl = findItemEl(t);
      if (!itemEl) return;
      const key = itemEl.dataset ? itemEl.dataset.agyStudioKey : itemEl.getAttribute('data-agy-studio-key');
      const meta = metaByKey.get(key);
      if (meta) showTooltip(itemEl, meta, resolveBackdrop(), false);
    });
    scrollEl.addEventListener('focusout', () => hideTooltip(false));
    scrollEl.addEventListener('scroll', () => hideTooltip(true), { passive: true });

    let activeMatches = [];
    let activeIdx = -1;
    let lastScrolledEl = null;

    const updateSearchBarUi = (hasQuery) => {
      const backdrop = resolveBackdrop();
      if (!backdrop || typeof backdrop.querySelector !== 'function') return;
      const wrap = backdrop.querySelector('#agy-studio-search-wrap');
      const kbd = backdrop.querySelector('#agy-studio-search-kbd');
      const nav = backdrop.querySelector('#agy-studio-search-nav');
      const countEl = backdrop.querySelector('#agy-studio-search-count');
      const prevBtn = backdrop.querySelector('#agy-studio-search-prev');
      const nextBtn = backdrop.querySelector('#agy-studio-search-next');
      if (kbd) kbd.style.display = hasQuery ? 'none' : '';
      if (nav) nav.style.display = hasQuery ? 'flex' : 'none';
      if (!hasQuery) {
        if (wrap && wrap.dataset) delete wrap.dataset.agyEmpty;
        if (countEl) countEl.textContent = '';
        return;
      }
      const total = activeMatches.length;
      if (wrap && wrap.dataset) {
        if (total === 0) wrap.dataset.agyEmpty = '1';
        else delete wrap.dataset.agyEmpty;
      }
      if (countEl) {
        countEl.textContent = total === 0 ? tr('0 found', '0 kết quả', lang) : `${activeIdx + 1}/${total}`;
      }
      if (prevBtn) prevBtn.disabled = total <= 1;
      if (nextBtn) nextBtn.disabled = total <= 1;
    };

    const focusMatch = (index, focusOpts = {}) => {
      for (let i = 0; i < activeMatches.length; i++) {
        activeMatches[i].el.classList?.remove('agy-studio-match-active');
      }
      if (!activeMatches.length) {
        activeIdx = -1;
        lastScrolledEl = null;
        return null;
      }
      const total = activeMatches.length;
      activeIdx = ((index % total) + total) % total;
      const current = activeMatches[activeIdx].el;
      if (focusOpts.retriggerPulse && current === lastScrolledEl && current.classList) {
        void current.offsetWidth;
      }
      current.classList?.add('agy-studio-match-active');
      if (focusOpts.scroll !== false && (focusOpts.forceScroll || current !== lastScrolledEl)) {
        lastScrolledEl = current;
        scrollStudioTargetIntoView(current, scrollEl, container);
      }
      return current;
    };

    const applySearch = (rawQuery, searchOpts = {}) => {
      const norm = normalizeStudioSearch(rawQuery);
      for (let i = 0; i < entries.length; i++) {
        const cl = entries[i].el.classList;
        if (cl) {
          cl.remove('agy-studio-match');
          cl.remove('agy-studio-match-active');
        }
      }
      if (!norm) {
        activeMatches = [];
        activeIdx = -1;
        lastScrolledEl = null;
        if (scrollEl.dataset) delete scrollEl.dataset.agySearching;
        else if (typeof scrollEl.removeAttribute === 'function') scrollEl.removeAttribute('data-agy-searching');
        updateSearchBarUi(false);
        return activeMatches;
      }
      const diacriticHits = [];
      const exactHits = [];
      const prefixHits = [];
      const fallbackHits = [];
      for (let i = 0; i < entries.length; i++) {
        const entry = entries[i];
        if (!isStudioTargetVisible(entry.el, scrollEl)) continue;
        const score = matchStudioSetting(rawQuery, entry);
        if (score >= 4) diacriticHits.push({ entry, score });
        else if (score >= 2) exactHits.push({ entry, score });
        else if (score >= 1) prefixHits.push({ entry, score });
        else if (score > 0) fallbackHits.push({ entry, score });
      }
      const chosen = diacriticHits.length > 0
        ? diacriticHits
        : (exactHits.length > 0 ? exactHits : (prefixHits.length > 0 ? prefixHits : fallbackHits));
      activeMatches = chosen.map((h) => h.entry);
      if (scrollEl.dataset) scrollEl.dataset.agySearching = '1';
      else if (typeof scrollEl.setAttribute === 'function') scrollEl.setAttribute('data-agy-searching', '1');
      for (let i = 0; i < activeMatches.length; i++) {
        activeMatches[i].el.classList?.add('agy-studio-match');
      }
      let initialIndex = 0;
      if (chosen.length > 0) {
        const firstTitleIdx = chosen.findIndex((h) => h.score === 5 || h.score === 4.5 || h.score === 3 || h.score === 2.5);
        if (firstTitleIdx >= 0) initialIndex = firstTitleIdx;
      }
      focusMatch(initialIndex, { scroll: searchOpts.scroll !== false, forceScroll: Boolean(searchOpts.forceScroll) });
      updateSearchBarUi(true);
      return activeMatches;
    };

    const stepSearch = (delta) => {
      if (!activeMatches.length) return null;
      const el = focusMatch(activeIdx + delta, { scroll: true, forceScroll: true, retriggerPulse: true });
      updateSearchBarUi(true);
      return el;
    };

    const controller = { applySearch, stepSearch, entries, metaByKey, getMatches: () => activeMatches, getActiveIndex: () => activeIdx };
    const backdrop = resolveBackdrop();
    if (backdrop) {
      backdrop.__agyStudioCtrl = controller;
      const searchInput = backdrop.querySelector ? backdrop.querySelector('#agy-studio-search-input') : null;
      if (searchInput && searchInput.value) {
        applySearch(searchInput.value, { scroll: false });
      } else {
        updateSearchBarUi(false);
      }
    }
    return controller;
  }

  function syncHeaderLang(backdrop, lang, themeCount) {
    if (!backdrop || typeof backdrop.querySelector !== 'function') return;
    const code = getLang(lang);
    const badge = backdrop.querySelector('#agy-custom-theme-badge');
    if (badge && typeof themeCount === 'number') {
      badge.textContent = code === 'vi'
        ? `${themeCount} Preset`
        : `${themeCount} Preset${themeCount > 1 ? 's' : ''}`;
    }
    const searchInput = backdrop.querySelector('#agy-studio-search-input');
    if (searchInput) {
      searchInput.placeholder = tr('Search settings...', 'Tìm nhanh settings...', code);
      searchInput.setAttribute?.('aria-label', tr('Search Custom Theme Studio settings', 'Tìm kiếm settings trong Custom Theme Studio', code));
    }
    const prevBtn = backdrop.querySelector('#agy-studio-search-prev');
    if (prevBtn) {
      prevBtn.title = tr('Previous match (Shift+Enter)', 'Kết quả trước (Shift+Enter)', code);
      prevBtn.setAttribute?.('aria-label', tr('Previous match', 'Kết quả trước', code));
    }
    const nextBtn = backdrop.querySelector('#agy-studio-search-next');
    if (nextBtn) {
      nextBtn.title = tr('Next match (Enter)', 'Kết quả tiếp (Enter)', code);
      nextBtn.setAttribute?.('aria-label', tr('Next match', 'Kết quả tiếp', code));
    }
    const clearBtn = backdrop.querySelector('#agy-studio-search-clear');
    if (clearBtn) {
      clearBtn.title = tr('Clear search (Esc)', 'Xoá tìm kiếm (Esc)', code);
      clearBtn.setAttribute?.('aria-label', tr('Clear search', 'Xoá tìm kiếm', code));
    }
    const closeBtn = backdrop.querySelector('#agy-theme-modal-close-btn');
    if (closeBtn) {
      closeBtn.setAttribute?.('aria-label', tr('Close Custom Theme Studio', 'Đóng Custom Theme Studio', code));
    }
    const langSwitch = backdrop.querySelector('#agy-studio-lang-switch');
    if (langSwitch) {
      langSwitch.setAttribute?.('aria-label', tr('Interface language', 'Ngôn ngữ giao diện', code));
    }
    const enBtn = backdrop.querySelector('#agy-studio-lang-en');
    const viBtn = backdrop.querySelector('#agy-studio-lang-vi');
    if (enBtn) enBtn.setAttribute?.('aria-pressed', code === 'en' ? 'true' : 'false');
    if (viBtn) viBtn.setAttribute?.('aria-pressed', code === 'vi' ? 'true' : 'false');
  }

  return Object.freeze({
    getStudioSettingMetaRaw,
    getStudioSettingMeta,
    normalizeStudioSearch,
    matchStudioSetting,
    positionStudioTooltip,
    showTooltip,
    hideTooltip,
    clearTooltipTimers,
    setup,
    syncHeaderLang,
  });
});
