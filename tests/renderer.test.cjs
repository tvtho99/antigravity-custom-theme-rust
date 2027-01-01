const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const studioMetaSource = fs.readFileSync(path.join(__dirname, '..', 'engine', 'studio_meta.js'), 'utf8');
const studioInteractiveSource = fs.readFileSync(path.join(__dirname, '..', 'engine', 'studio_interactive.js'), 'utf8');
const studioPrelude = `${studioMetaSource}\n${studioInteractiveSource}\n`;
const source = fs.readFileSync(path.join(__dirname, '..', 'engine', 'core.js'), 'utf8');

function renderer(initial = {}, local = {}, themes = { 'Theme A': {}, 'Theme & B': {} }, acceptImages = false) {
  const values = new Map(Object.entries(local));
  const writes = [];
  const requests = [];
  const confirmations = [];
  const imageRequests = [];
  const imageData = 'data:image/webp;base64,AAAA';
  const style = { remove() {} };
  const window = {
    electronNative: {},
    confirm: (prompt) => { confirmations.push(prompt); return acceptImages; },
    __AGY_SCROLL_AC__: new AbortController(),
    agySaveThemeConfig: (json) => requests.push(JSON.parse(json)),
  };
  const localStorage = {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => { writes.push(key); values.set(key, String(value)); },
    removeItem: (key) => values.delete(key),
  };
  const prepared = source
    .replace('/*__THEMES_PLACEHOLDER__*/{}', JSON.stringify(themes))
    .replace(
      '  window.__ANTIGRAVITY_APPLY_CUSTOM_THEME__ = applyTheme;',
      '  return { THEMES, applyTheme, getState, persistThemeConfig, readQuotaCache, removeCustomTheme, importThemeConfig, remoteImageUrl, renderThemePanels, formatAge, syncQuotaFromSettingsUI, refreshQuotaWidgets, injectMainSidebarButton, injectNativeConvWidthControl, applyExternalQuotaCache: typeof applyExternalQuotaCache === "function" ? applyExternalQuotaCache : undefined, maybeScheduleStartupQuotaSync: typeof maybeScheduleStartupQuotaSync === "function" ? maybeScheduleStartupQuotaSync : undefined };'
    );
  let controls = new Map();
  let optionLabels = new Map();
  const panel = {
    set innerHTML(markup) {
      for (const control of controls.values()) control.isConnected = false;
      optionLabels = new Map(
        Array.from(markup.matchAll(/<select[^>]*id="([^"]+)"[^>]*>([\s\S]*?)<\/select>/g), ([, id, body]) => [
          id,
          Array.from(body.matchAll(/<option[^>]*value="([^"]+)"[^>]*>([^<]*)<\/option>/g), ([, val, text]) => [val, text]),
        ])
      );
      controls = new Map(Array.from(markup.matchAll(/id="([^"]+)"([^>]+)/g), ([, id, attributes]) => {
        const handlers = new Map();
        const control = {
          isConnected: true, style: {}, checked: /\bchecked\b/.test(attributes), hidden: /\bhidden\b/.test(attributes),
          options: optionLabels.get(id) ?? [],
          focus() {},
          addEventListener: (event, handler) => handlers.set(event, handler),
          fire: (event) => handlers.get(event)({ target: control }),
        };
        return [id, control];
      }));
    },
    querySelector: (selector) => controls.get(selector.slice(1)) ?? null,
    querySelectorAll: () => [],
  };
  const document = {
    getElementById: (id) => id === 'antigravity-custom-theme-active' ? style : controls.get(id) ?? null,
    querySelector: () => null,
    querySelectorAll: () => [],
    createElement: (tag) => tag === 'canvas'
      ? { getContext: () => ({ drawImage() {} }), toDataURL: () => imageData }
      : { style: {}, setAttribute() {}, remove() {} },
    head: { appendChild() {} },
  };
  class TestImage {
    naturalWidth = 1;
    naturalHeight = 1;
    set src(value) { this.onload(); }
  }
  const fetch = async (url) => {
    imageRequests.push(url);
    return new Response(new Uint8Array([1]), { headers: { 'content-type': 'image/webp' } });
  };
  const api = vm.runInNewContext(`${studioPrelude}${prepared}`, {
    agyInitialConfig: initial, window, localStorage, document, URL, Blob, AbortController, Image: TestImage, atob,
    KeyboardEvent: class KeyboardEvent { constructor(type, init = {}) { Object.assign(this, { type, ...init }); } },
    fetch, setTimeout: (callback, delay) => delay <= 200 ? setTimeout(callback, Math.min(delay, 5)) : 0, clearTimeout,
  });
  return { ...api, window, document, writes, requests, panel, style, confirmations, imageRequests, imageData };
}

test('invalid config cannot write browser storage or invoke the daemon', () => {
  const ui = renderer();
  assert.throws(() => ui.applyTheme({ dimming: 200, wpEnabled: true }), /dimming/);
  assert.deepEqual(ui.writes, []);
  assert.deepEqual(ui.requests, []);
});

test('legacy stored settings normalize and invalid values use sane defaults', () => {
  const ui = renderer({ avatarSize: 42, dimming: '55' }, {
    agy_theme_v3: 'Theme & B',
    agy_glass_blur_v3: '8',
    agy_wp_enabled_v3: 'false',
    agy_auto_rotate_min_v1: '9000',
  });
  const st = ui.getState();
  assert.equal(st.themeName, 'Theme & B');
  assert.equal(st.glassBlur, 8);
  assert.equal(st.wpEnabled, false);
  assert.equal(st.avatarSize, 42);
  assert.equal(st.dimming, 55);
  assert.equal(st.autoRotateMin, 5);
});

test('consecutive local changes send a merged field-level patch', () => {
  const ui = renderer();
  ui.persistThemeConfig({ dimming: 60 }, true);
  ui.persistThemeConfig({ avatarRadius: 25 }, false);
  assert.deepEqual(ui.requests, [{ dimming: 60, avatarRadius: 25 }]);
});

test('malformed quota entries are rejected without breaking the HUD', () => {
  const ui = renderer({}, { agy_quota_cache_v1: JSON.stringify({
    syncedAt: Date.now(), plan: 'Pro',
    groups: [{ fullLabel: 'Gemini Models', fiveHour: { pct: '90' } }],
  }) });
  assert.equal(ui.readQuotaCache(), null);
});

test('built-in presets keep order, wallpaper assets and CSS after validation', () => {
  const themes = require('../themes/themes.json');
  for (const preset of Object.values(themes)) {
    for (const key of ['wallpaper', 'sticker', 'cornerSvg']) {
      if (!preset[key]) continue;
      const bytes = fs.readFileSync(path.join(__dirname, '..', 'themes', preset[key]));
      preset[key] = key === 'wallpaper'
        ? 'data:image/webp;base64,' + bytes.toString('base64')
        : 'data:image/svg+xml,' + encodeURIComponent(bytes.toString('utf8'));
    }
  }
  const ui = renderer({}, {}, themes);
  assert.equal(Object.keys(ui.THEMES).length, 18);
  assert.equal(Object.keys(ui.THEMES)[0], 'Itachi Blood Moon');
  for (const styleKey of ['yn_kataware', 'yn_tiamat', 'yn_musubi', 'yn_horizon', 'yn_shrine', 'yn_itomori']) {
    ui.applyTheme({ inputStyle: styleKey });
    assert.equal(ui.getState().inputStyle, styleKey);
  }
  for (const [name, preset] of Object.entries(themes)) {
    for (const key of ['primary', 'frameBg', 'overlayRgb', 'pureBg', 'wallpaper', 'sticker', 'cornerSvg']) {
      if (preset[key]) assert.equal(ui.THEMES[name][key], preset[key], name + ' ' + key);
    }
  }
});

test('a removed renderer cannot emit a new persistence request', () => {
  const ui = renderer();
  ui.persistThemeConfig({ dimming: 60 }, true);
  ui.removeCustomTheme();
  ui.applyTheme({ dimming: 55 });
  assert.deepEqual(ui.requests, [{ dimming: 60 }]);
  assert.deepEqual(ui.writes, []);
});

test('remote imports require consent before sending a request', async () => {
  const ui = renderer();
  assert.equal(ui.remoteImageUrl('http://example.com/image.png'), null);
  await assert.rejects(ui.importThemeConfig({ customWp: 'https://example.com/image.png' }), /not approved/);
  assert.deepEqual(ui.requests, []);
});

test('valid quota entries remain available to the HUD', () => {
  const quota = { syncedAt: Date.now(), plan: 'Pro', groups: [
    { fullLabel: 'Gemini Models', fiveHour: { pct: 90, refreshAt: null } },
  ] };
  const ui = renderer({}, { agy_quota_cache_v1: JSON.stringify(quota) });
  assert.equal(ui.readQuotaCache().groups[0].fiveHour.pct, 90);
});

test('Studio persists the chosen quota sync interval and resets to one minute', () => {
  const ui = renderer();
  assert.equal(ui.getState().quotaSyncSeconds, 60);
  ui.renderThemePanels(ui.panel);

  const select = ui.panel.querySelector('#agy-quota-sync-select');
  assert.ok(select);
  for (const seconds of [30, 60, 180, 300, 900, 1800]) {
    select.value = String(seconds);
    select.fire('change');
    assert.deepEqual(ui.requests.at(-1), { quotaSyncSeconds: seconds });
    assert.equal(ui.getState().quotaSyncSeconds, seconds);
  }
  assert.throws(() => ui.applyTheme({ quotaSyncSeconds: 31 }), /quotaSyncSeconds/);

  ui.panel.querySelector('#agy-reset-btn').fire('click');
  assert.equal(ui.requests.at(-1).quotaSyncSeconds, 60);
  assert.equal(ui.getState().quotaSyncSeconds, 60);
});

test('AI Card is transparent by default and reset restores transparency', () => {
  const ui = renderer({}, {}, { 'Theme A': { aiCardBg: '#123456' } });
  ui.applyTheme({}, { initial: true, skipSave: true });
  const agentSelector = /\[data-testid="agent-response"\]\s*\{\s*background: ([^;]+);/;
  assert.equal(ui.style.textContent.match(agentSelector)[1], 'transparent !important');

  ui.renderThemePanels(ui.panel);
  const toggle = ui.panel.querySelector('#agy-ai-card-toggle');
  assert.equal(toggle.checked, false);
  toggle.checked = true;
  toggle.fire('change');
  assert.deepEqual(ui.requests.at(-1), { showAiCard: true });
  assert.equal(ui.style.textContent.match(agentSelector)[1], '#123456 !important');

  ui.panel.querySelector('#agy-reset-btn').fire('click');
  assert.equal(ui.requests.at(-1).showAiCard, false);
  assert.equal(ui.panel.querySelector('#agy-ai-card-toggle').checked, false);
  assert.equal(ui.style.textContent.match(agentSelector)[1], 'transparent !important');
});

test('AI Card round-trips normalized config', async () => {
  const ui = renderer({ showAiCard: 'false' }, { agy_ai_card_v1: 'true' });
  assert.equal(ui.getState().showAiCard, true);
  assert.deepEqual({ ...await ui.importThemeConfig({ showAiCard: 'false' }) }, { showAiCard: false });
  assert.throws(() => ui.applyTheme({ showAiCard: 'true' }), /showAiCard/);
});

test('a selected remote preset can restore its image after reload with consent', async () => {
  const url = 'https://example.com/wallpaper.webp';
  const initial = { themeName: 'Theme B' };
  const ui = renderer(initial, {}, { 'Theme A': {}, 'Theme B': { wallpaper: url } }, true);
  ui.renderThemePanels(ui.panel);
  assert.deepEqual(ui.imageRequests, []);
  assert.equal(ui.THEMES['Theme B'].wallpaper, undefined);
  const restore = ui.panel.querySelector('#agy-restore-preset-images');
  assert.equal(restore.hidden, false);
  await restore.fire('click');
  assert.equal(ui.THEMES['Theme B'].wallpaper, ui.imageData);
  assert.deepEqual(ui.confirmations, ['Load theme image from example.com?']);
  assert.deepEqual(ui.imageRequests, [url]);
  assert.deepEqual(ui.requests, []);
  assert.equal(ui.panel.querySelector('#agy-restore-preset-images').hidden, true);
});

test('legacy saved images require consent and persist only raster data', async () => {
  const url = 'https://example.com/avatar.webp';
  const initial = { agentAvatar: url, dimming: 47 };
  const denied = renderer(initial);
  denied.renderThemePanels(denied.panel);
  await denied.panel.querySelector('#agy-restore-saved-images').fire('click');
  assert.deepEqual(denied.imageRequests, []);
  assert.deepEqual(denied.requests, []);

  const ui = renderer(initial, {}, undefined, true);
  ui.applyTheme({}, { initial: true, skipSave: true });
  ui.renderThemePanels(ui.panel);
  assert.equal(ui.getState().dimming, 47);
  assert.equal(ui.getState().agentAvatar, '');
  assert.deepEqual(ui.imageRequests, []);
  const restore = ui.panel.querySelector('#agy-restore-saved-images');
  assert.equal(restore.hidden, false);
  await restore.fire('click');
  assert.deepEqual(ui.imageRequests, [url]);
  assert.deepEqual(ui.requests, [{ agentAvatar: ui.imageData }]);
  assert.equal(ui.getState().agentAvatar, ui.imageData);
  assert.equal(ui.panel.querySelector('#agy-restore-saved-images').hidden, true);
});

test('light themes style selected and hovered chat session rows with readable light surfaces and dark ink', () => {
  const themes = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'themes', 'themes.json'), 'utf8'));
  themes['Minimal Light'] = { isLight: true };
  const ui = renderer({}, {}, themes);

  for (const [lightName, expectedSelectedBg, expectedHoverBg] of [
    ['Your Name Suga Shrine', 'rgba(255, 241, 242, 0.96)', 'rgba(255, 255, 255, 0.86)'],
    ['Kyoto Matcha Light', 'rgba(255, 255, 255, 0.96)', 'rgba(255, 255, 255, 0.82)'],
    ['Minimal Light', 'rgba(255, 255, 255, 0.94)', 'rgba(255, 255, 255, 0.78)'],
  ]) {
    ui.applyTheme({ themeName: lightName });
    const css = ui.style.textContent;

    const selectedBlock = css.match(
      /:root body \.agy-shell \.agy-sidebar-row\.agy-sidebar-row\[data-selected="true"\]\s*\{([^}]+)\}/
    );
    assert.ok(selectedBlock, `missing high-specificity selected sidebar row rule for ${lightName}`);
    assert.match(selectedBlock[1], new RegExp(`background-color:\\s*${expectedSelectedBg.replace(/[().,]/g, '\\$&')}\\s*!important`));
    assert.match(selectedBlock[1], new RegExp(`--row-bg:\\s*${expectedSelectedBg.replace(/[().,]/g, '\\$&')}\\s*!important`));
    assert.match(selectedBlock[1], /color:\s*#0f172a\s*!important/);

    const hoverBlock = css.match(
      /:root body \.agy-shell \.agy-sidebar-row\.agy-sidebar-row:not\(\[data-selected="true"\]\):hover\s*\{([^}]+)\}/
    );
    assert.ok(hoverBlock, `missing hovered sidebar row rule for ${lightName}`);
    assert.match(hoverBlock[1], new RegExp(`background-color:\\s*${expectedHoverBg.replace(/[().,]/g, '\\$&')}\\s*!important`));
    assert.match(hoverBlock[1], new RegExp(`--row-bg:\\s*${expectedHoverBg.replace(/[().,]/g, '\\$&')}\\s*!important`));

    assert.match(css, /\.agy-shell \.bg-sidebar:not\(\.surface-opaque\) span/);
    assert.doesNotMatch(css, /\.agy-shell \.bg-sidebar span\b/);
    assert.match(css, /\.agy-row-actions::before/);
  }

  ui.applyTheme({ themeName: 'Itachi Blood Moon' });
  assert.doesNotMatch(
    ui.style.textContent,
    /:root body \.agy-shell \.agy-sidebar-row\.agy-sidebar-row\[data-selected="true"\]/
  );
});

test('composer omits bottom-left corner badge while keeping top sticker and user bubble corner', () => {
  const stickerSvg = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" id="sticker"/>');
  const cornerSvg = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" id="corner"/>');
  const ui = renderer({}, {}, {
    'Ornament Theme': {
      isOrnament: true,
      sticker: stickerSvg,
      cornerSvg,
      stickerW: 96,
      stickerH: 30,
      stickerTop: -15,
      stickerRight: 14,
    },
  });
  ui.applyTheme({}, { initial: true, skipSave: true });
  const css = ui.style.textContent;

  assert.match(css, /\.surface-composer::before\s*\{[^}]*background-image:\s*url\("/);
  assert.match(css, /\.agy-user-bubble-frame::after\s*\{[^}]*background-image:\s*url\("/);
  assert.doesNotMatch(css, /\.surface-composer::after\s*\{[^}]*background-image:/);
  assert.match(css, /\.surface-composer::after\s*\{\s*display:\s*none\s*!important;\s*\}/);
});

test('Studio quota sync dropdown formats sub-minute intervals in seconds', () => {
  const ui = renderer();
  ui.renderThemePanels(ui.panel);
  const select = ui.panel.querySelector('#agy-quota-sync-select');
  assert.deepEqual(select.options, [
    ['30', '30s'],
    ['60', '1m'],
    ['180', '3m'],
    ['300', '5m'],
    ['900', '15m'],
    ['1800', '30m'],
  ]);
});

test('formatAge reports sub-minute seconds in both EN (default) and VI', () => {
  const ui = renderer();
  const now = Date.now();
  assert.equal(ui.formatAge(now - 3_000), 'just now');
  assert.match(ui.formatAge(now - 50_000), /^\d+s ago$/);
  assert.equal(ui.formatAge(now - 120_000), '2m ago');

  ui.applyTheme({ language: 'vi' });
  assert.equal(ui.formatAge(now - 3_000), 'vừa xong');
  assert.match(ui.formatAge(now - 50_000), /^\d+s trước$/);
  assert.equal(ui.formatAge(now - 120_000), '2p trước');
});

test('background quota receiver updates storage, renders visible sidebar timestamp, and ignores stale snapshots', () => {
  const ui = renderer();
  assert.equal(typeof ui.window.__ANTIGRAVITY_RECEIVE_QUOTA__, 'function');

  let mountedCard = null;
  const settingsBtn = { parentElement: { insertBefore: (el) => { mountedCard = el; el.parentElement = settingsBtn.parentElement; } } };
  const sidebar = { querySelector: (sel) => sel === '[data-testid="settings-button"]' ? settingsBtn : null, querySelectorAll: () => [] };
  ui.document.querySelector = (sel) => sel === '[data-testid="sidebar-split"] > :first-child' ? sidebar : null;
  ui.document.getElementById = (id) => id === 'agy-quota-sidebar-card' ? mountedCard : null;
  ui.document.createElement = () => ({
    style: {},
    dataset: {},
    innerHTML: '',
    querySelector: () => null,
    remove() { mountedCard = null; },
  });

  const firstSync = 1_764_500_000_000;
  const payload = {
    syncedAt: firstSync,
    plan: 'Google AI Pro',
    groups: [{ fullLabel: 'Gemini Models', fiveHour: { pct: 84, refreshAt: firstSync + 3_600_000 }, weekly: { pct: 92, refreshAt: null } }],
  };
  assert.equal(ui.window.__ANTIGRAVITY_RECEIVE_QUOTA__(payload), true);
  assert.equal(ui.readQuotaCache().groups[0].fiveHour.pct, 84);
  assert.ok(mountedCard, 'sidebar quota card should mount on receive');
  assert.match(mountedCard.innerHTML, /id="agy-quota-sb-updated"/);
  assert.match(mountedCard.innerHTML, /\d{2}:\d{2}:\d{2}/);

  // Stale snapshot with older syncedAt must not overwrite newer cache
  const stale = { ...payload, syncedAt: firstSync - 10_000, groups: [{ fullLabel: 'Gemini Models', fiveHour: { pct: 10, refreshAt: null } }] };
  assert.equal(ui.window.__ANTIGRAVITY_RECEIVE_QUOTA__(stale), false);
  assert.equal(ui.readQuotaCache().groups[0].fiveHour.pct, 84);

  // Malformed payload is rejected
  assert.equal(ui.window.__ANTIGRAVITY_RECEIVE_QUOTA__({ syncedAt: firstSync + 5000, plan: 'Pro', groups: [] }), false);
});

test('syncQuotaFromSettingsUI retries clicking asynchronously mounted Models tab and parses textContent without layout', async () => {
  const ui = renderer();
  let modalOpen = false;
  let modelsTabReads = 0;
  let modelsClicked = false;
  let closeClicked = false;

  const closeBtn = {
    getAttribute: (name) => name === 'aria-label' ? 'Close' : null,
    click: () => { closeClicked = true; modalOpen = false; },
  };
  const modelsTab = {
    innerText: '', // empty innerText as in unlaid-out hidden background targets
    textContent: ' Models ',
    getAttribute: () => null,
    dataset: {},
    click: () => { modelsClicked = true; },
  };
  const makeLeaf = (text) => ({
    children: [],
    childNodes: [{ nodeType: 3, nodeValue: text }],
    textContent: text,
  });
  const modal = {
    parentElement: null,
    innerText: '', // no layout innerText available
    get textContent() {
      return modelsClicked ? 'Models & Usage Your plan: Pro Gemini Models Five Hour Limit Remaining 77% Resets in 2h 15m' : 'General Settings';
    },
    get children() {
      return modelsClicked ? [
        makeLeaf('Your plan: Pro'),
        makeLeaf('Gemini Models'),
        makeLeaf('Five Hour Limit Remaining'),
        makeLeaf('77%'),
        makeLeaf('Resets in 2h 15m'),
      ] : [makeLeaf('General Settings')];
    },
    childNodes: [],
    querySelectorAll: (sel) => {
      if (sel === 'button') return [closeBtn];
      modelsTabReads += 1;
      // Models tab mounts only on the 3rd poll tick
      return modelsTabReads >= 3 ? [modelsTab] : [];
    },
  };
  const settingsBtn = { click: () => { modalOpen = true; } };
  const sidebar = {
    querySelector: (sel) => sel === '[data-testid="settings-button"]' ? settingsBtn : null,
    querySelectorAll: () => [],
  };
  ui.document.querySelector = (sel) => {
    if (sel === '[data-testid="sidebar-split"] > :first-child') return sidebar;
    if (sel === '.settings-modal-container') return modalOpen ? modal : null;
    return null;
  };
  ui.document.hasFocus = () => false;
  ui.document.dispatchEvent = () => {};
  ui.window.dispatchEvent = () => {};

  const ok = await ui.syncQuotaFromSettingsUI(false, { background: true });
  assert.equal(ok, true);
  assert.equal(modelsClicked, true);
  assert.equal(closeClicked, true);
  assert.equal(ui.readQuotaCache().groups[0].fiveHour.pct, 77);
});

test('standalone CDP quota step script executes cleanly across shell, modal, and quota states', () => {
  const cdpRust = fs.readFileSync(path.join(__dirname, '..', 'src', 'cdp.rs'), 'utf8');
  const match = cdpRust.match(/const QUOTA_EXTRACT_STEP_EXPR: &str = r#"([\s\S]*?)"#;/);
  assert.ok(match, 'QUOTA_EXTRACT_STEP_EXPR must exist in src/cdp.rs');
  const expr = match[1];

  let shellReady = false;
  let modalOpen = false;
  let modelsOpen = false;
  const saved = new Map();
  const makeLeaf = (text, tagName = 'DIV') => ({ tagName, hidden: false, getAttribute: () => null, children: [], childNodes: [{ nodeType: 3, nodeValue: text }], textContent: text });
  const hugeSvgStyle = makeLeaf('x'.repeat(70000), 'SVG');

  const settingsBtn = { click: () => { modalOpen = true; } };
  const modelsTab = { innerText: 'Models', textContent: 'Models', click: () => { modelsOpen = true; } };
  const modal = {
    get innerText() { return modelsOpen ? '' : 'General'; },
    // Real Antigravity mounts hidden inactive tab text & SVGs (>65KB) inside modal.textContent even on General screen
    get textContent() { return 'General Models & Usage ' + 'x'.repeat(70000); },
    get children() {
      return modelsOpen
        ? [hugeSvgStyle, makeLeaf('Your plan: Google AI Ultra'), makeLeaf('Gemini Models'), makeLeaf('Five Hour Limit Remaining'), makeLeaf('63%'), makeLeaf('Resets in 1h 05m')]
        : [hugeSvgStyle, makeLeaf('General')];
    },
    childNodes: [],
    querySelectorAll: () => [modelsTab],
  };
  const sidebar = {
    querySelector: (sel) => sel === '[data-testid="settings-button"]' && shellReady ? settingsBtn : null,
    querySelectorAll: () => [],
  };
  const sandbox = {
    window: {},
    location: { search: '?settingsOpen=true&settingsScreen=General' },
    localStorage: { setItem: (k, v) => saved.set(k, v) },
    document: {
      head: { appendChild() {} },
      getElementById: () => null,
      createElement: () => ({ style: {} }),
      querySelector: (sel) => {
        if (sel === '.settings-modal-container') return modalOpen ? modal : null;
        if (sel === '[data-testid="sidebar-split"] > :first-child') return shellReady ? sidebar : null;
        return null;
      },
    },
    Date,
  };
  sandbox.window = sandbox;

  assert.equal(vm.runInNewContext(expr, sandbox).state, 'loading_shell');
  shellReady = true;
  assert.equal(vm.runInNewContext(expr, sandbox).state, 'opening_modal');
  assert.equal(modalOpen, true);
  assert.equal(vm.runInNewContext(expr, sandbox).state, 'clicked_models');
  assert.equal(modelsOpen, true);
  const done = vm.runInNewContext(expr, sandbox);
  assert.equal(done.state, 'ok');
  assert.equal(done.quota.plan, 'Google AI Ultra');
  assert.equal(done.quota.groups[0].fiveHour.pct, 63);
  assert.ok(saved.has('agy_quota_cache_v1'));

  // Reuses ultra-fresh (<8s) startup quota cache immediately, but ignores stale (>=8s) cache
  const freshSnap = JSON.stringify({
    syncedAt: Date.now() - 1500,
    plan: 'Google AI Pro',
    groups: [{ fullLabel: 'Gemini Models', label: 'Gemini', fiveHour: { pct: 95, refreshAt: null }, weekly: null }],
  });
  const freshSandbox = {
    ...sandbox,
    window: {},
    localStorage: { getItem: (k) => k === 'agy_quota_cache_v1' ? freshSnap : null, setItem() {} },
    document: { ...sandbox.document, querySelector: () => null },
  };
  freshSandbox.window = freshSandbox;
  const reused = vm.runInNewContext(expr, freshSandbox);
  assert.equal(reused.state, 'ok');
  assert.equal(reused.quota.groups[0].fiveHour.pct, 95);

  const oldSnap = JSON.stringify({
    syncedAt: Date.now() - 30_000,
    plan: 'Google AI Pro',
    groups: [{ fullLabel: 'Gemini Models', label: 'Gemini', fiveHour: { pct: 50, refreshAt: null }, weekly: null }],
  });
  const staleSandbox = {
    ...sandbox,
    window: {},
    localStorage: { getItem: (k) => k === 'agy_quota_cache_v1' ? oldSnap : null, setItem() {} },
    document: { ...sandbox.document, querySelector: () => null },
  };
  staleSandbox.window = staleSandbox;
  assert.equal(vm.runInNewContext(expr, staleSandbox).state, 'loading_shell');
});

test('automatically syncs quota once after startup even when stale cache exists and skips hot-reload duplicates', async () => {
  const staleTime = Date.now() - 3_600_000;
  const staleCache = JSON.stringify({
    syncedAt: staleTime,
    plan: 'Pro',
    groups: [{ fullLabel: 'Gemini Models', fiveHour: { pct: 41, refreshAt: null } }],
  });
  const ui = renderer({}, { agy_quota_cache_v1: staleCache });

  let modalOpen = false;
  let modelsClicked = false;
  let settingsClicks = 0;
  const makeLeaf = (text) => ({ children: [], childNodes: [{ nodeType: 3, nodeValue: text }], textContent: text });
  const closeBtn = {
    getAttribute: (n) => n === 'aria-label' ? 'Close' : null,
    click: () => { modalOpen = false; },
  };
  const modelsTab = { innerText: '', textContent: 'Models', click: () => { modelsClicked = true; } };
  const modal = {
    parentElement: null,
    innerText: '',
    get textContent() { return modelsClicked ? 'Models & Usage' : 'General'; },
    get children() {
      return modelsClicked
        ? [makeLeaf('Your plan: Google AI Pro'), makeLeaf('Gemini Models'), makeLeaf('Five Hour Limit Remaining'), makeLeaf('89%'), makeLeaf('Resets in 4h 10m')]
        : [makeLeaf('General')];
    },
    childNodes: [],
    querySelectorAll: (sel) => sel === 'button' ? [closeBtn] : [modelsTab],
  };
  const settingsBtn = {
    parentElement: { insertBefore() {} },
    click: () => { settingsClicks += 1; modalOpen = true; },
  };
  ui.document.createElement = () => ({
    style: {},
    dataset: {},
    innerHTML: '',
    querySelector: () => null,
    remove() {},
  });
  ui.document.querySelector = (sel) => {
    if (sel === '[data-testid="settings-button"]') return settingsBtn;
    if (sel === '.settings-modal-container') return modalOpen ? modal : null;
    return null;
  };
  ui.document.dispatchEvent = () => {};
  ui.window.dispatchEvent = () => {};

  ui.applyTheme({}, { initial: true, skipSave: true });
  await new Promise((r) => setTimeout(r, 120));

  const synced = ui.readQuotaCache();
  assert.ok(synced, 'quota cache should exist after startup sync');
  assert.equal(synced.groups[0].fiveHour.pct, 89);
  assert.ok(synced.syncedAt > staleTime);
  assert.equal(settingsClicks, 1);

  // Subsequent ticks and hot-reload must not re-run startup sync
  ui.refreshQuotaWidgets();
  ui.removeCustomTheme({ hotReload: true });
  assert.equal(ui.window.__AGY_STARTUP_QUOTA_SYNCED__, true);
  assert.equal(settingsClicks, 1);

  // Full stop/uninstall resets startup flag so a later re-enable syncs fresh quota
  ui.removeCustomTheme({ hotReload: false });
  assert.equal(ui.window.__AGY_STARTUP_QUOTA_SYNCED__, false);
});

test('startup quota sync skips when both quota HUD toggles are disabled', async () => {
  const ui = renderer({ showQuotaSidebar: false, showQuotaTitlebar: false });
  let clicked = false;
  const settingsBtn = { parentElement: { insertBefore() {} }, click: () => { clicked = true; } };
  ui.document.querySelector = (sel) => sel === '[data-testid="settings-button"]' ? settingsBtn : null;

  ui.applyTheme({}, { initial: true, skipSave: true });
  await new Promise((r) => setTimeout(r, 60));
  assert.equal(clicked, false);
});

test('startup quota sync does not click Settings while user is typing in an editable input', async () => {
  const ui = renderer();
  let clicked = false;
  const settingsBtn = { parentElement: { insertBefore() {} }, click: () => { clicked = true; } };
  ui.document.createElement = () => ({ style: {}, dataset: {}, innerHTML: '', querySelector: () => null, remove() {} });
  ui.document.querySelector = (sel) => sel === '[data-testid="settings-button"]' ? settingsBtn : null;
  ui.document.activeElement = { tagName: 'TEXTAREA', isContentEditable: false };

  ui.applyTheme({}, { initial: true, skipSave: true });
  await new Promise((r) => setTimeout(r, 60));
  assert.equal(clicked, false);
});

test('Antigravity 2.38 sidebar hides Plugins wrapper in compact mode and mounts Custom theme below it when expanded', () => {
  const ui = renderer({ compactSidebar: true }, {}, { 'Theme A': { btnBg: 'rgba(10, 20, 30, 0.7)', borderColor: '#38bdf8' } });
  ui.applyTheme({}, { initial: true, skipSave: true });
  assert.match(ui.style.textContent, /\[data-testid="plugins-button"\]/);
  assert.match(ui.style.textContent, /\[class\*="group\/plugin-row"\]/);
  assert.match(ui.style.textContent, /\[data-testid="new-conversation-button"\]\.agy-sidebar-raised/);

  let inserted = null;
  let insertedBefore = null;
  const nextSibling = { id: 'after-plugins' };
  const navContainer = {
    insertBefore: (el, ref) => {
      inserted = el;
      insertedBefore = ref;
    },
  };
  const pluginRowWrapper = {
    parentNode: navContainer,
    nextSibling,
    closest: (sel) => sel === '[class*="group/plugin-row"]' ? pluginRowWrapper : null,
  };
  const pluginsBtn = {
    closest: (sel) => {
      if (sel.includes('group/plugin-row')) return pluginRowWrapper;
      if (sel.includes('a, button')) return pluginsBtn;
      return null;
    },
    parentElement: pluginRowWrapper,
  };
  const sidebar = {
    querySelector: (sel) => sel.includes('[data-testid="plugins-button"]') ? pluginsBtn : null,
    querySelectorAll: () => [],
  };
  ui.document.querySelectorAll = (sel) => sel.includes('[data-testid="sidebar-split"]') ? [sidebar] : [];
  ui.document.createElement = () => ({
    dataset: {},
    style: {},
    addEventListener() {},
    remove() {},
  });

  ui.applyTheme({ compactSidebar: false }, { skipSave: true });
  assert.ok(inserted, 'Custom theme button should be inserted in expanded sidebar');
  assert.equal(inserted.id, 'agy-custom-theme-sidebar-btn');
  assert.equal(inserted.dataset.agyPlacement, 'sidebar');
  assert.equal(insertedBefore, nextSibling, 'should insert as sibling of group/plugin-row wrapper');
});

test('custom font and mascot validation enforce Rust-parity allowlists', () => {
  const ui = renderer();
  let extrasEl = null;
  ui.document.head.appendChild = (el) => { if (el.id === 'antigravity-custom-theme-extras') extrasEl = el; };
  assert.throws(() => ui.applyTheme({ chatFontCustom: 'Inter!evil:1' }, { skipSave: true }));
  assert.throws(() => ui.applyTheme({ mascot: 'r:c1,c1' }, { skipSave: true }));
  assert.throws(() => ui.applyTheme({ videoWallpaperPath: 'C:\\a\nb.mp4' }, { skipSave: true }));
  ui.applyTheme({ chatFont: 'custom', chatFontCustom: 'Inter, , Segoe UI', mascot: 'r:c1,w1+m' }, { skipSave: true });
  assert.equal(ui.getState().chatFontCustom, 'Inter, , Segoe UI');
  assert.equal(ui.getState().mascot, 'r:c1,w1+m');
  assert.ok(extrasEl && extrasEl.textContent.includes("'Inter', 'Segoe UI', system-ui, sans-serif"));
  assert.ok(!extrasEl.textContent.includes("''"));
});

test('context_vial reads nested fiveHour.pct/weekly.pct and effort_slider avoids agy_effort_memory_v1 collision', () => {
  const vialSrc = fs.readFileSync(path.join(__dirname, '..', 'engine', 'channels', 'context_vial.js'), 'utf8');
  const effortSrc = fs.readFileSync(path.join(__dirname, '..', 'engine', 'channels', 'effort_slider.js'), 'utf8');
  assert.doesNotMatch(effortSrc, /['"]agy_effort_memory_v1['"]/, 'effort_slider must not collide with core STORAGE_EFFORT_MEMORY');
  assert.match(effortSrc, /['"]agy_effort_model_map_v1['"]/);

  const storage = new Map([
    ['agy_quota_cache_v1', JSON.stringify({
      syncedAt: Date.now(),
      plan: 'Pro',
      groups: [{ fullLabel: 'Claude Models', label: 'Claude', fiveHour: { pct: 40 }, weekly: { pct: 75 } }],
    })],
  ]);
  const created = [];
  const makeEl = (tag) => {
    const el = {
      tagName: tag.toUpperCase(),
      style: {},
      children: [],
      listeners: {},
      textContent: '',
      setAttribute() {},
      appendChild(ch) { this.children.push(ch); return ch; },
      addEventListener(ev, fn) { this.listeners[ev] = fn; },
      getContext() {
        return {
          clearRect() {}, save() {}, restore() {}, beginPath() {}, roundRect() {}, clip() {},
          moveTo() {}, lineTo() {}, closePath() {}, fill() {}, stroke() {}, fillRect() {},
          createLinearGradient() { return { addColorStop() {} }; },
        };
      },
      remove() {},
    };
    created.push(el);
    return el;
  };
  const win = {
    addEventListener() {},
    __AGY_CHANNELS__: {
      getContext: () => ({ contextVial: true, themePrimary: '#38bdf8' }),
      register(_id, factory) { this.inst = factory(); this.inst.applyConfig({ contextVial: true, themePrimary: '#38bdf8' }); },
      teardown() { this.inst?.dispose?.(); },
    },
  };
  const doc = {
    hidden: false,
    hasFocus: () => true,
    head: { appendChild() {} },
    body: { appendChild(el) { this._last = el; } },
    documentElement: { appendChild() {} },
    getElementById: () => null,
    createElement: makeEl,
    addEventListener() {},
  };
  vm.runInNewContext(vialSrc, {
    window: win,
    document: doc,
    localStorage: { getItem: (k) => storage.get(k) ?? null },
    requestAnimationFrame: () => 0,
    cancelAnimationFrame() {},
    AbortController,
  });
  const btn = created.find((el) => el.id === 'agy-context-vial-btn');
  assert.ok(btn, 'vial button should mount');
  btn.listeners.click({ stopPropagation() {} });
  const texts = created.map((el) => el.textContent).filter(Boolean);
  assert.ok(texts.includes('40%'), `expected popover header to reflect 40% quota, got: ${texts.join(', ')}`);
  assert.ok(texts.includes('5h: 40% · 1w: 75%'), `expected nested fiveHour/weekly pct, got: ${texts.join(', ')}`);
  win.__AGY_CHANNELS__.teardown();
});

test('Powertools config keys validate, apply fontWeight, and reset cleanly in Studio', () => {
  const ui = renderer();
  ui.renderThemePanels(ui.panel);

  ui.applyTheme({
    compactChat: true,
    userBubbleTint: true,
    userBubblePreset: 'ocean',
    userBubbleColor: '#112233',
    userBubbleStrength: 45,
    fontWeight: 500,
    composerWorkingBeam: true,
    composerWorkingBeamPalette: 'neon',
    composerWorkingBeamSpeed: 140,
    composerQuotaHalo: true,
    composerQuotaHaloWindow: 'weekly',
    composerQuotaHaloTone: 'monochrome',
    sidebarRunningBeam: true,
    sidebarRunningBeamStyle: 'pulse-outside',
    sidebarProjectLimit: -1,
    pasteCollapse: true,
    pasteCollapseThreshold: 3500,
    customCssEnabled: true,
  });

  const st = ui.getState();
  assert.equal(st.compactChat, true);
  assert.equal(st.fontWeight, 500);
  assert.equal(st.sidebarProjectLimit, -1);
  assert.equal(st.composerWorkingBeamPalette, 'neon');
  assert.equal(st.userBubbleColor, '#112233');

  assert.throws(() => ui.applyTheme({ userBubbleColor: 'not-a-hex' }), /userBubbleColor/);
  assert.throws(() => ui.applyTheme({ fontWeight: 450 }), /fontWeight/);
  assert.throws(() => ui.applyTheme({ composerWorkingBeamSpeed: 500 }), /composerWorkingBeamSpeed/);
  assert.throws(() => ui.applyTheme({ sidebarProjectLimit: 99 }), /sidebarProjectLimit/);

  ui.panel.querySelector('#agy-reset-btn').fire('click');
  const after = ui.getState();
  assert.equal(after.compactChat, false);
  assert.equal(after.fontWeight, 0);
  assert.equal(after.composerWorkingBeam, false);
  assert.equal(after.taskbarBadge, true);
  assert.equal(after.transcriptSearch, true);
  assert.equal(after.markdownExport, true);
});

test('all 4 new Powertools channels register cleanly and parse valid JS without syntax errors', () => {
  const files = ['border_beam.js', 'workspace_ergo.js', 'input_helpers.js', 'transcript_tools.js'];
  for (const fname of files) {
    const src = fs.readFileSync(path.join(__dirname, '..', 'engine', 'channels', fname), 'utf8');
    assert.ok(!src.includes(':has('), `${fname} must not contain :has(`);
    assert.ok(!src.includes('backdrop-filter'), `${fname} must not contain backdrop-filter`);
    assert.ok(!src.includes('.innerHTML'), `${fname} must not use innerHTML`);
    // Syntax check via vm.Script compilation
    new vm.Script(src, { filename: fname });
  }
});

test('border_beam attaches overlay to .surface-composer rather than outer agent-input-box wrapper', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'engine', 'channels', 'border_beam.js'), 'utf8');
  const makeNode = (tag, { rect, computed = {}, parent = null, inDialog = false } = {}) => {
    const attrs = new Map();
    const children = [];
    const styleProps = new Map();
    const style = {
      setProperty(k, v) { styleProps.set(k, v); },
      getPropertyValue(k) { return styleProps.get(k) || ''; },
    };
    const node = {
      tagName: tag.toUpperCase(),
      isConnected: true,
      parentElement: parent,
      children,
      style,
      className: '',
      textContent: '',
      _attrs: attrs,
      _computed: { position: 'relative', borderRadius: '0px', borderTopWidth: '0px', borderLeftWidth: '0px', ...computed },
      setAttribute(k, v) { attrs.set(k, String(v)); },
      getAttribute(k) { return attrs.get(k) ?? null; },
      removeAttribute(k) { attrs.delete(k); },
      appendChild(child) { child.parentElement = node; children.push(child); return child; },
      remove() {
        if (node.parentElement) {
          const idx = node.parentElement.children.indexOf(node);
          if (idx >= 0) node.parentElement.children.splice(idx, 1);
          node.parentElement = null;
        }
      },
      closest(sel) {
        if (inDialog && sel.includes('[role="dialog"]')) return node;
        return null;
      },
      getBoundingClientRect() { return rect || { x: 0, y: 0, width: 0, height: 0 }; },
    };
    return node;
  };

  const agentBox = makeNode('div', { rect: { x: 594, y: 895, width: 768, height: 100.3 } });
  const composer = makeNode('div', {
    parent: agentBox,
    rect: { x: 594, y: 911, width: 768, height: 84.3 },
    computed: { position: 'relative', borderRadius: '16px', borderTopWidth: '0px', borderLeftWidth: '0px' },
  });
  const card = makeNode('div', {
    parent: composer,
    rect: { x: 595.5, y: 912.5, width: 765, height: 81.3 },
    computed: { position: 'relative', borderRadius: '14.5px', borderTopWidth: '1px', borderLeftWidth: '1px' },
  });
  const dialogComposer = makeNode('div', {
    inDialog: true,
    rect: { x: 100, y: 100, width: 400, height: 80 },
    computed: { position: 'relative', borderRadius: '16px' },
  });

  const head = makeNode('head');
  const docEl = makeNode('html');
  let registeredFactory = null;
  const selectors = {
    '.surface-composer': [dialogComposer, composer],
    '.surface-composer-card': [card],
    '[data-testid="agent-input-box"]': [agentBox],
  };
  const doc = {
    hidden: false,
    head,
    documentElement: docEl,
    hasFocus: () => true,
    getElementById: () => null,
    createElement: (tag) => makeNode(tag),
    createElementNS: (_ns, tag) => makeNode(tag),
    querySelector: () => null,
    querySelectorAll: (sel) => selectors[sel] || [],
    addEventListener() {},
  };
  const win = {
    __AGY_CHANNELS__: { register(id, factory) { if (id === 'borderBeam') registeredFactory = factory; } },
    addEventListener() {},
  };
  vm.runInNewContext(src, {
    window: win,
    document: doc,
    getComputedStyle: (el) => el._computed,
    localStorage: { getItem: () => null },
    AbortController,
    setInterval: () => 1,
    clearInterval() {},
    setTimeout: () => 1,
    clearTimeout() {},
  });

  assert.equal(typeof registeredFactory, 'function');
  const ctrl = registeredFactory();
  ctrl.applyConfig({ composerWorkingBeam: true, composerWorkingBeamPalette: 'gemini', composerWorkingBeamSpeed: 100 });

  assert.equal(agentBox.children.length, 0, 'overlay must not attach to outer agent-input-box wrapper');
  assert.equal(composer.children.length, 1, 'overlay must attach to .surface-composer');
  const overlay = composer.children[0];
  assert.equal(overlay.className, 'agy-beam-overlay');
  assert.equal(overlay.style.top, '-4px');
  assert.equal(overlay.style.left, '-4px');
  assert.equal(overlay.style.width, '776.00px');
  assert.equal(overlay.style.height, '92.30px');
  const svg = overlay.children[0];
  assert.equal(svg.getAttribute('viewBox'), '0 0 776.0 92.3');

  // Fallback to .surface-composer-card when .surface-composer is unavailable, compensating its 1px border
  selectors['.surface-composer'] = [];
  ctrl.applyConfig({ composerWorkingBeam: true, composerWorkingBeamPalette: 'gemini', composerWorkingBeamSpeed: 100 });
  assert.equal(composer.children.length, 0);
  assert.equal(card.children.length, 1);
  assert.equal(card.children[0].style.top, '-5px');
  assert.equal(card.children[0].style.left, '-5px');
  ctrl.dispose();
});

test('input_helpers parses SSH commands with flexible flags/port order and converts local paths', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'engine', 'channels', 'input_helpers.js'), 'utf8');
  let registeredFactory = null;
  const win = {
    __AGY_CHANNELS__: { register(id, factory) { if (id === 'inputHelpers') registeredFactory = factory; } },
  };
  const doc = {
    addEventListener() {},
    getElementById: () => null,
    querySelectorAll: () => [],
  };
  vm.runInNewContext(src, { window: win, document: doc, AbortController });
  const ctrl = registeredFactory();
  const { parseSshDestination, localPathToFileUri } = win.__AGY_INPUT_HELPERS__;

  assert.equal(parseSshDestination('ssh -p 2222 user@example.com'), 'user@example.com:2222');
  assert.equal(parseSshDestination('ssh user@example.com -p 2222'), 'user@example.com:2222');
  assert.equal(parseSshDestination('ssh -i ~/.ssh/id_ed25519 -A -l deploy 10.0.0.5 -p 2200'), 'deploy@10.0.0.5:2200');
  assert.equal(parseSshDestination('ssh -p 2222 user@example.com:2222'), '');
  assert.equal(parseSshDestination('ssh -p 99999 user@example.com'), '');
  assert.equal(parseSshDestination('echo hello'), null);
  assert.equal(localPathToFileUri('D:\\work\\my file.log'), 'file:///d%3A/work/my%20file.log');
  assert.equal(localPathToFileUri('/tmp/a b.txt'), 'file:///tmp/a%20b.txt');

  ctrl.dispose();
  assert.equal(win.__AGY_INPUT_HELPERS__, undefined);
});

test('workspace_ergo clamps project items without thrashing, expands Show All, and preserves external title badges', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'engine', 'channels', 'workspace_ergo.js'), 'utf8');
  let registeredFactory = null;
  let showMoreClicks = 0;
  const makeClassList = () => {
    const set = new Set();
    return {
      add(c) { set.add(c); },
      remove(c) { set.delete(c); },
      contains(c) { return set.has(c); },
      toggle(c, force) { if (force) set.add(c); else set.delete(c); return force; },
    };
  };
  const items = [0, 1, 2].map(() => ({ classList: makeClassList() }));
  const showMoreBtn = {
    textContent: 'Show more',
    hasAttribute: () => false,
    click() { showMoreClicks += 1; },
  };
  const group = {
    querySelectorAll(sel) {
      if (sel === 'button') return [showMoreBtn];
      return items;
    },
  };
  const header = { parentElement: group };
  const attrs = new Map();
  const docEl = {
    style: { setProperty() {}, removeProperty() {} },
    setAttribute(k, v) { attrs.set(k, v); },
    removeAttribute(k) { attrs.delete(k); },
    appendChild() {},
  };
  const doc = {
    title: '(3) External App',
    hidden: false,
    hasFocus: () => true,
    head: { appendChild() {} },
    documentElement: docEl,
    getElementById: () => null,
    createElement: () => ({ setAttribute() {}, style: {}, remove() {} }),
    querySelector: () => null,
    querySelectorAll(sel) {
      if (sel === '.agy-sb-clamped-item') return items.filter((it) => it.classList.contains('agy-sb-clamped-item'));
      if (sel.includes('project-header')) return [header];
      return [];
    },
    addEventListener() {},
  };
  const win = {
    __AGY_CHANNELS__: { register(id, factory) { if (id === 'workspaceErgo') registeredFactory = factory; } },
    addEventListener() {},
  };
  vm.runInNewContext(src, {
    window: win,
    document: doc,
    AbortController,
    setInterval: () => 1,
    clearInterval() {},
  });
  const ctrl = registeredFactory();
  // With taskbarBadge false, pre-existing "(3) " title prefix must NOT be stripped.
  ctrl.applyConfig({ taskbarBadge: false, keepTurnOutline: true, sidebarProjectLimit: 1 });
  assert.equal(doc.title, '(3) External App');
  assert.equal(items[0].classList.contains('agy-sb-clamped-item'), false);
  assert.equal(items[1].classList.contains('agy-sb-clamped-item'), true);
  assert.equal(items[2].classList.contains('agy-sb-clamped-item'), true);

  // Switching to Show All (-1) unclamps and expands native Show more button once.
  ctrl.applyConfig({ sidebarProjectLimit: -1 });
  assert.equal(items[1].classList.contains('agy-sb-clamped-item'), false);
  assert.equal(showMoreClicks, 1);
  ctrl.applyConfig({ sidebarProjectLimit: -1 });
  assert.equal(showMoreClicks, 1);
  ctrl.dispose();
});

test('transcript_tools uses Ctrl+Alt+F (not Ctrl+Shift+F) and stops Escape propagation when closing modal', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'engine', 'channels', 'transcript_tools.js'), 'utf8');
  let registeredFactory = null;
  let keyListener = null;
  const bodyChildren = [];
  const makeNode = (tag) => {
    const node = {
      tagName: tag.toUpperCase(),
      style: {},
      children: [],
      textContent: '',
      value: '',
      setAttribute() {},
      appendChild(ch) { ch.parentElement = node; node.children.push(ch); return ch; },
      addEventListener() {},
      focus() {},
      remove() {
        const idx = bodyChildren.indexOf(node);
        if (idx >= 0) bodyChildren.splice(idx, 1);
      },
    };
    return node;
  };
  const doc = {
    head: makeNode('head'),
    body: { appendChild(ch) { bodyChildren.push(ch); return ch; } },
    documentElement: makeNode('html'),
    getElementById: () => null,
    createElement: makeNode,
    createTextNode: (t) => ({ textContent: t }),
    addEventListener(ev, fn) { if (ev === 'keydown') keyListener = fn; },
  };
  const win = {
    __AGY_CHANNELS__: { register(id, factory) { if (id === 'transcriptTools') registeredFactory = factory; } },
    getSelection: () => '',
  };
  vm.runInNewContext(src, {
    window: win,
    document: doc,
    location: { pathname: '', search: '', hash: '' },
    AbortController,
    setTimeout: () => 1,
    clearTimeout() {},
  });
  const ctrl = registeredFactory();
  assert.equal(typeof keyListener, 'function');

  // Ctrl+Shift+F must NOT hijack IDE global Find in Files
  let prevented = false;
  keyListener({ ctrlKey: true, shiftKey: true, altKey: false, metaKey: false, key: 'F', target: {}, preventDefault() { prevented = true; }, stopPropagation() {} });
  assert.equal(prevented, false);
  assert.equal(bodyChildren.length, 0);

  // Ctrl+Alt+F opens Transcript Search modal
  let stopped = false;
  keyListener({ ctrlKey: true, shiftKey: false, altKey: true, metaKey: false, key: 'f', target: {}, preventDefault() { prevented = true; }, stopPropagation() { stopped = true; } });
  assert.equal(prevented, true);
  assert.equal(stopped, true);
  assert.equal(bodyChildren.length, 1);

  // Escape closes modal and stops propagation
  let escPrevented = false;
  let escStopped = false;
  keyListener({ key: 'Escape', preventDefault() { escPrevented = true; }, stopPropagation() { escStopped = true; } });
  assert.equal(escPrevented, true);
  assert.equal(escStopped, true);
  assert.equal(bodyChildren.length, 0);
  ctrl.dispose();
});

test('Review panel open/scroll performance rules isolate side-panel layout/paint and avoid universal class*= scans', () => {
  const ui = renderer({ wpEnabled: false });
  ui.applyTheme({}, { initial: true, skipSave: true });
  const cssNoWp = ui.style.textContent;

  // Even when wallpaper is off, Review split-pane width transition is disabled and containment is active
  assert.match(cssNoWp, /\[data-testid="aux-pane-split"\] > \[data-split-fill-edge\][\s\S]*?transition:\s*none\s*!important/);
  assert.match(cssNoWp, /@keyframes agySidePanelEnter/);
  assert.match(cssNoWp, /contain:\s*layout paint style/);
  assert.match(cssNoWp, /will-change:\s*scroll-position/);
  assert.match(cssNoWp, /\[data-side-panel-body="true"\] \.transition-all\s*\{\s*transition-property:\s*color, background-color, border-color, opacity\s*!important/);

  ui.applyTheme({ wpEnabled: true }, { skipSave: true });
  const cssWp = ui.style.textContent;
  assert.doesNotMatch(cssWp, /\[class\*="agy-inset-shell"\]/);
  assert.doesNotMatch(cssWp, /\[class\*="--shell-canvas"\]/);
  assert.doesNotMatch(cssWp, /\[class\*="@container\/titlebar"\]/);
  assert.doesNotMatch(source, /transition:\s*all\b/);
});

test('getState caches normalized config in memory and invalidates cleanly on applyTheme', () => {
  let reads = 0;
  const origGetItem = Map.prototype.get;
  const values = new Map([['agy_dimming_v3', '62']]);
  const localStorage = {
    getItem(k) { reads += 1; return origGetItem.call(values, k) ?? null; },
    setItem(k, v) { values.set(k, String(v)); },
    removeItem(k) { values.delete(k); },
  };
  const prepared = source
    .replace('/*__THEMES_PLACEHOLDER__*/{}', JSON.stringify({ 'Theme A': {} }))
    .replace(
      '  window.__ANTIGRAVITY_APPLY_CUSTOM_THEME__ = applyTheme;',
      '  return { applyTheme, getState };'
    );
  const api = vm.runInNewContext(prepared, {
    agyInitialConfig: {},
    window: { electronNative: {}, __AGY_SCROLL_AC__: new AbortController() },
    localStorage,
    document: {
      getElementById: (id) => id === 'antigravity-custom-theme-active' ? { remove() {} } : null,
      querySelector: () => null,
      querySelectorAll: () => [],
      createElement: () => ({ style: {}, setAttribute() {}, remove() {} }),
      head: { appendChild() {} },
    },
    URL,
    Blob,
    AbortController,
    setTimeout: () => 0,
    clearTimeout() {},
  });

  reads = 0;
  assert.equal(api.getState().dimming, 62);
  const firstReads = reads;
  assert.equal(api.getState().dimming, 62);
  assert.equal(api.getState().dimming, 62);
  assert.equal(reads, firstReads, 'repeated getState() calls must hit O(1) memory cache without touching localStorage');

  api.applyTheme({ dimming: 48 }, { skipSave: true });
  assert.equal(api.getState().dimming, 48);
});

test('border_beam updates SVG viewBox and path in-place on resize without recreating SVG DOM nodes', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'engine', 'channels', 'border_beam.js'), 'utf8');
  let roCallback = null;
  class MockResizeObserver {
    constructor(cb) { roCallback = cb; }
    observe() {}
    disconnect() {}
  }
  const makeNode = (tag, rect) => {
    const attrs = new Map();
    const children = [];
    const node = {
      tagName: tag.toUpperCase(),
      isConnected: true,
      children,
      style: { setProperty() {}, getPropertyValue: () => '' },
      textContent: '',
      _computed: { position: 'relative', borderRadius: '16px', borderTopWidth: '0px', borderLeftWidth: '0px' },
      setAttribute(k, v) { attrs.set(k, String(v)); },
      getAttribute(k) { return attrs.get(k) ?? null; },
      removeAttribute(k) { attrs.delete(k); },
      appendChild(ch) { children.push(ch); return ch; },
      remove() {},
      closest: () => null,
      getBoundingClientRect: () => node._rect,
      _rect: rect || { x: 0, y: 0, width: 0, height: 0 },
    };
    return node;
  };
  const composer = makeNode('div', { x: 100, y: 800, width: 700, height: 80 });
  let registeredFactory = null;
  vm.runInNewContext(src, {
    window: { __AGY_CHANNELS__: { register(id, f) { if (id === 'borderBeam') registeredFactory = f; } }, addEventListener() {} },
    document: {
      hidden: false,
      head: makeNode('head'),
      documentElement: makeNode('html'),
      hasFocus: () => true,
      getElementById: () => null,
      createElement: (t) => makeNode(t),
      createElementNS: (_ns, t) => makeNode(t),
      querySelector: () => null,
      querySelectorAll: (sel) => sel === '.surface-composer' ? [composer] : [],
      addEventListener() {},
    },
    ResizeObserver: MockResizeObserver,
    getComputedStyle: (el) => el._computed,
    localStorage: { getItem: () => null },
    AbortController,
    setInterval: () => 1,
    clearInterval() {},
    setTimeout: () => 1,
    clearTimeout() {},
  });

  const ctrl = registeredFactory();
  ctrl.applyConfig({ composerWorkingBeam: true, composerWorkingBeamPalette: 'gemini', composerWorkingBeamSpeed: 100 });
  const overlay = composer.children[0];
  const initialSvg = overlay.children[0];
  assert.equal(initialSvg.getAttribute('viewBox'), '0 0 708.0 88.0');

  composer._rect = { x: 100, y: 800, width: 520, height: 80 };
  roCallback();
  assert.equal(overlay.children[0], initialSvg, 'SVG node must be updated in-place on resize without recreation');
  assert.equal(initialSvg.getAttribute('viewBox'), '0 0 528.0 88.0');
  ctrl.dispose();
});

test('workbench and effort_slider ignore virtualized diff row mutations inside [data-side-panel-body="true"]', () => {
  const wbSrc = fs.readFileSync(path.join(__dirname, '..', 'engine', 'channels', 'workbench.js'), 'utf8');
  const effSrc = fs.readFileSync(path.join(__dirname, '..', 'engine', 'channels', 'effort_slider.js'), 'utf8');

  for (const [name, chSrc] of [['workbench', wbSrc], ['effortSlider', effSrc]]) {
    let observerCb = null;
    let scheduledTimers = 0;
    let factory = null;
    class MockMO {
      constructor(cb) { observerCb = cb; }
      observe() {}
      disconnect() {}
    }
    vm.runInNewContext(chSrc, {
      window: { __AGY_CHANNELS__: { register(id, f) { if (id === name) factory = f; } } },
      document: {
        head: { appendChild() {} },
        body: {},
        documentElement: { appendChild() {} },
        getElementById: () => null,
        createElement: () => ({ setAttribute() {}, style: {}, remove() {} }),
        querySelector: () => null,
        querySelectorAll: () => [],
        addEventListener() {},
      },
      MutationObserver: MockMO,
      AbortController,
      setTimeout: () => { scheduledTimers += 1; return 1; },
      clearTimeout() {},
    });
    const ctrl = factory();
    scheduledTimers = 0; // reset initial mount scan
    const reviewTarget = {
      nodeType: 1,
      closest: (sel) => sel.includes('[data-side-panel-body="true"]') ? reviewTarget : null,
    };
    observerCb([{ type: 'childList', target: reviewTarget, addedNodes: [{ nodeType: 1, tagName: 'DIV', querySelector: () => null }] }]);
    assert.equal(scheduledTimers, 0, `${name} must not schedule DOM scans during Review panel scroll mutations`);
    ctrl.dispose();
  }
});

test('dom_bus consolidates multiple subscribers into 1 MutationObserver and batches measure before mutate', async () => {
  const domBusSrc = fs.readFileSync(path.join(__dirname, '..', 'engine', 'dom_bus.js'), 'utf8');
  const domBus = require(path.join(__dirname, '..', 'engine', 'dom_bus.js'));
  const stats = domBus.getStats();
  assert.equal(typeof domBus.subscribe, 'function');
  assert.equal(typeof domBus.measure, 'function');
  assert.equal(typeof domBus.mutate, 'function');
  assert.ok(['balanced', 'performance'].includes(stats.perfMode));

  for (const [nav, expectedMode] of [
    [{ hardwareConcurrency: 8 }, 'balanced'],
    [{ hardwareConcurrency: 4 }, 'performance'],
    [{ hardwareConcurrency: 4, deviceMemory: 8 }, 'balanced'],
  ]) {
    const sbWin = { navigator: nav };
    const sb = {
      window: sbWin,
      navigator: nav,
      setTimeout,
      clearTimeout,
      setInterval,
      clearInterval,
      WeakMap,
    };
    vm.runInNewContext(domBusSrc, sb);
    const bus = sbWin.__AGY_DOM_BUS__;
    assert.ok(bus, 'dom_bus UMD should attach __AGY_DOM_BUS__ to window');
    assert.equal(bus.getStats().perfMode, expectedMode);
    bus.dispose();
  }

  const capsPerf = domBus.setPerformanceMode('performance', { explicit: true });
  assert.equal(capsPerf.maxFps, 60);
  assert.equal(capsPerf.disableHeavyBlur, true);
  const capsBal = domBus.setPerformanceMode('balanced', { explicit: true });
  assert.equal(capsBal.maxFps, 180);
  assert.equal(capsBal.disableHeavyBlur, false);

  const order = [];
  await new Promise((resolve) => {
    domBus.mutate('w1', () => { order.push('write'); resolve(); });
    domBus.measure('m1', () => { order.push('read'); });
  });
  assert.deepEqual(order, ['read', 'write'], 'FastDOM batcher must flush all measure() reads before mutate() writes');
});

test('host_selectors evaluates primary, fallback, and critical missing contracts accurately', () => {
  const hs = require(path.join(__dirname, '..', 'engine', 'host_selectors.js'));
  const mockDoc = {
    querySelectorAll(sel) {
      if (sel.includes('sidebar-split') || sel.includes('model-selector-trigger') || sel.includes('agent-input-box') || sel.includes('conversation-view') || sel.includes('.agy-shell') || sel.includes('main-content-body')) {
        return [{ tagName: 'DIV' }];
      }
      return [];
    },
  };
  const report = hs.evaluateAll(mockDoc);
  assert.equal(report.counts.brokenCritical, 0);
  assert.ok(report.counts.primary >= 6);
});

test('model_fiber_bridge parses effort levels, commits via Fiber, and persists/restores effortMemory', () => {
  const bridgeSrc = fs.readFileSync(path.join(__dirname, '..', 'engine', 'channels', 'model_fiber_bridge.js'), 'utf8');
  const storage = new Map();
  const committed = [];
  const ctxWindow = {};
  vm.runInNewContext(bridgeSrc, {
    window: ctxWindow,
    localStorage: {
      getItem: (k) => storage.get(k) ?? null,
      setItem: (k, v) => storage.set(k, String(v)),
    },
  });
  const F = ctxWindow.__AGY_MODEL_FIBER__;
  assert.ok(F, 'bridge must register __AGY_MODEL_FIBER__');

  const opts = [
    { label: 'Gemini 4 Neon (Low)', value: 'g4-low' },
    { label: 'Gemini 4 Neon (Medium)', value: 'g4-med' },
    { label: 'Gemini 4 Neon (High)', value: 'g4-high' },
    { label: 'Gemini 4 Neon (XHigh)', value: 'g4-xhigh' },
  ];
  const mockEl = {
    __reactFiber$test: {
      memoizedProps: {
        conversationId: '11111111-2222-3333-4444-555555555555',
        placement: 'composer',
        value: {
          effortIndex: new Map(),
          modelOptions: opts,
          selectedModel: opts[2],
          setModelConfigByLabelForConversation(label, cid, keepOpen) {
            committed.push({ label, cid, keepOpen });
          },
        },
      },
      return: null,
    },
  };

  const ctx = F.readFiberContext(mockEl);
  assert.ok(ctx);
  const prof = F.resolveEffortProfile(ctx, ctx.selectedModel, new Map());
  assert.equal(prof.baseName, 'Gemini 4 Neon');
  assert.equal(prof.locked, false);
  assert.deepEqual([...prof.levels.map((l) => l.effort)], ['low', 'medium', 'high', 'xhigh']);
  assert.equal(prof.currentEffort, 'high');

  // Persist XHigh into memory and verify switching back to family restores XHigh
  const mem = F.readMemoryStore();
  mem.models.set('Gemini 4 Neon', 'xhigh');
  F.writeMemoryStore(mem.models, mem.orch);
  const reloaded = F.readMemoryStore();
  const restoredProf = F.resolveEffortProfile(ctx, 'Gemini 4 Neon', reloaded.models);
  assert.equal(restoredProf.currentEffort, 'xhigh');
  assert.equal(restoredProf.modelOption.label, 'Gemini 4 Neon (XHigh)');

  assert.equal(F.commitOption(ctx, restoredProf.modelOption, false, true, null), true);
  assert.deepEqual(committed, [{
    label: 'Gemini 4 Neon (XHigh)',
    cid: '11111111-2222-3333-4444-555555555555',
    keepOpen: true,
  }]);
});

test('telemetry_bar responsive 6-tier breakpoints keep tok/s visible at 750px and fold cleanly with hysteresis', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'engine', 'channels', 'telemetry_bar.js'), 'utf8');
  let factory = null;
  vm.runInNewContext(src, {
    window: {
      __AGY_CHANNELS__: { register(id, f) { if (id === 'telemetryBar') factory = f; } },
      addEventListener() {},
      dispatchEvent() {},
    },
    document: {
      hidden: false,
      body: {},
      documentElement: { setAttribute() {}, removeAttribute() {} },
      querySelectorAll: () => [],
      addEventListener() {},
    },
    localStorage: { getItem: () => null },
    AbortController,
    setTimeout: () => 1,
    clearTimeout() {},
  });
  assert.ok(factory);
  const ctrl = factory();
  // Desktop 750px must remain Tier 0 (all chips including tok/s visible) in both compact and both modes
  assert.equal(ctrl._computeTier(750, 'compact', 0).attr, '0');
  assert.equal(ctrl._computeTier(750, 'both', 0).attr, '0');
  // Narrowing progressively collapses tiers
  assert.equal(ctrl._computeTier(600, 'compact', 0).tier, 2);
  assert.equal(ctrl._computeTier(340, 'compact', 2).tier, 5);
  // Hysteresis (+12px): 685px coming up from tier 1 stays tier 1 until > 692px
  assert.equal(ctrl._computeTier(685, 'compact', 1).tier, 1);
  assert.equal(ctrl._computeTier(700, 'compact', 1).tier, 0);
  ctrl.dispose();
});

test('telemetry_bar mounts popover in a body top-layer portal above mascot and beam with viewport clamping', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'engine', 'channels', 'telemetry_bar.js'), 'utf8');

  function makeNode(tag, opts = {}) {
    const attrs = new Map();
    const listeners = new Map();
    const customProps = new Map();
    let popoverOpen = false;
    const node = {
      tagName: String(tag || 'DIV').toUpperCase(),
      className: '',
      children: [],
      parentNode: null,
      isConnected: true,
      textContent: '',
      _rect: opts.rect || { left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0 },
      _showCalls: 0,
      _hideCalls: 0,
      style: {
        _cssText: '',
        get cssText() { return this._cssText; },
        set cssText(v) {
          this._cssText = String(v || '');
          customProps.clear();
          for (const part of this._cssText.split(';')) {
            const idx = part.indexOf(':');
            if (idx === -1) continue;
            const k = part.slice(0, idx).trim().replace(/-([a-z])/g, (_, c) => c.toUpperCase());
            const val = part.slice(idx + 1).trim();
            if (k) this[k] = val;
          }
        },
        setProperty(k, v) { customProps.set(k, v); },
        getPropertyValue(k) { return customProps.get(k) || ''; },
      },
      get lastElementChild() { return this.children[this.children.length - 1] || null; },
      get nextSibling() {
        if (!this.parentNode) return null;
        const i = this.parentNode.children.indexOf(this);
        return i >= 0 && i + 1 < this.parentNode.children.length ? this.parentNode.children[i + 1] : null;
      },
      setAttribute(k, v) { attrs.set(k, String(v)); },
      getAttribute(k) { return attrs.has(k) ? attrs.get(k) : null; },
      removeAttribute(k) { attrs.delete(k); },
      hasAttribute(k) { return attrs.has(k); },
      appendChild(child) {
        if (child.parentNode && child.parentNode.children) {
          const i = child.parentNode.children.indexOf(child);
          if (i >= 0) child.parentNode.children.splice(i, 1);
        }
        child.parentNode = this;
        this.children.push(child);
        return child;
      },
      append(...items) { items.forEach((it) => this.appendChild(it)); },
      insertBefore(child, ref) {
        if (child.parentNode && child.parentNode.children) {
          const i = child.parentNode.children.indexOf(child);
          if (i >= 0) child.parentNode.children.splice(i, 1);
        }
        child.parentNode = this;
        const idx = this.children.indexOf(ref);
        if (idx >= 0) this.children.splice(idx, 0, child);
        else this.children.push(child);
        return child;
      },
      remove() {
        if (!this.parentNode) return;
        const i = this.parentNode.children.indexOf(this);
        if (i >= 0) this.parentNode.children.splice(i, 1);
        this.parentNode = null;
      },
      contains(target) {
        if (target === this) return true;
        return this.children.some((c) => c.contains?.(target));
      },
      addEventListener(type, fn) {
        if (!listeners.has(type)) listeners.set(type, []);
        listeners.get(type).push(fn);
      },
      dispatch(type, ev = {}) {
        const list = listeners.get(type) || [];
        list.forEach((fn) => fn(ev));
      },
      getBoundingClientRect() { return this._rect; },
      closest: () => null,
      querySelector: () => null,
      attachShadow() {
        const sr = makeNode('SHADOW');
        sr.host = node;
        node.shadowRoot = sr;
        return sr;
      },
    };
    if (opts.withPopover) {
      node.showPopover = () => { popoverOpen = true; node._showCalls += 1; };
      node.hidePopover = () => { popoverOpen = false; node._hideCalls += 1; };
      node.matches = (sel) => (sel === ':popover-open' ? popoverOpen : false);
    }
    return node;
  }

  const body = makeNode('BODY');
  const footer = makeNode('DIV');
  const docListeners = new Map();
  const winListeners = new Map();
  let timers = [];
  let nextTimerId = 1;
  let factory = null;

  const win = {
    innerWidth: 1280,
    innerHeight: 800,
    __AGY_CHANNELS__: { register(id, f) { if (id === 'telemetryBar') factory = f; } },
    addEventListener(type, fn) {
      if (!winListeners.has(type)) winListeners.set(type, []);
      winListeners.get(type).push(fn);
    },
    removeEventListener(type, fn) {
      const list = winListeners.get(type);
      if (!list) return;
      const i = list.indexOf(fn);
      if (i >= 0) list.splice(i, 1);
    },
    dispatchEvent() {},
  };

  vm.runInNewContext(src, {
    window: win,
    CustomEvent: function CustomEvent(type, init) { this.type = type; this.detail = init?.detail; },
    document: {
      hidden: false,
      body,
      documentElement: { clientWidth: 1280, clientHeight: 800, setAttribute() {}, removeAttribute() {} },
      createElement: (tag) => makeNode(tag, { withPopover: tag === 'div' }),
      querySelectorAll: (sel) => (sel.includes('composer-footer') ? [footer] : []),
      addEventListener(type, fn) {
        if (!docListeners.has(type)) docListeners.set(type, []);
        docListeners.get(type).push(fn);
      },
    },
    localStorage: { getItem: () => null },
    AbortController,
    setTimeout(fn, ms) {
      const id = nextTimerId++;
      timers.push({ id, fn, ms, cleared: false });
      return id;
    },
    clearTimeout(id) {
      const t = timers.find((x) => x.id === id);
      if (t) t.cleared = true;
    },
  });

  const ctrl = factory();
  assert.equal(footer.children.length, 1);
  const barHost = footer.children[0];
  assert.equal(barHost.className, 'agy-telemetry-host');
  // Popover must NOT live inside barHost shadow DOM (would be trapped by composer stacking context)
  assert.equal(barHost.shadowRoot.children.some((c) => c.className === 'pop'), false);

  const bar = barHost.shadowRoot.children.find((c) => c.className === 'bar');
  bar._rect = { left: 900, top: 750, right: 1180, bottom: 774, width: 280, height: 24 };

  // Hover open attaches portal host to document.body with max z-index + native top-layer popover
  barHost.dispatch('pointerenter');
  const openTimer = timers.find((t) => !t.cleared && t.ms === 180);
  assert.ok(openTimer);
  openTimer.fn();

  const popHost = body.children.find((c) => c.className === 'agy-telemetry-pop-host');
  assert.ok(popHost, 'expected popover portal to mount directly under document.body');
  assert.equal(popHost.getAttribute('data-agy-owned'), '1');
  assert.equal(popHost.getAttribute('popover'), 'manual');
  assert.equal(popHost.getAttribute('data-open'), '1');
  assert.equal(popHost.style.position, 'fixed');
  assert.equal(popHost.style.zIndex, '2147483647');
  assert.equal(popHost._showCalls, 1);
  assert.equal(popHost.style.left, `${1180 - 358}px`);
  assert.equal(popHost.style.bottom, `${800 - 750 + 10}px`);
  assert.equal(popHost.style.getPropertyValue('--agy-tb-accent'), '#38bdf8');

  // Moving pointer from inline bar into portal popover cancels close timer
  timers = [];
  barHost.dispatch('pointerleave');
  const closeTimer = timers.find((t) => !t.cleared && t.ms === 220);
  assert.ok(closeTimer);
  popHost.dispatch('pointerenter');
  assert.equal(closeTimer.cleared, true);
  assert.equal(popHost.getAttribute('data-open'), '1');

  // Theme updates propagate CSS custom properties to the portal host too
  ctrl.applyConfig({ themePrimary: '#ff55aa', themeIsLight: true });
  assert.equal(popHost.style.getPropertyValue('--agy-tb-accent'), '#ff55aa');
  assert.equal(popHost.style.getPropertyValue('--agy-tb-fg'), '#0f172a');

  // Click inside portal does not dismiss; click outside dismisses and hides top-layer popover
  const docClicks = docListeners.get('click') || [];
  docClicks.forEach((fn) => fn({ target: popHost, composedPath: () => [popHost, body] }));
  assert.equal(popHost.getAttribute('data-open'), '1');
  docClicks.forEach((fn) => fn({ target: body, composedPath: () => [body] }));
  assert.equal(popHost.getAttribute('data-open'), '0');
  assert.equal(popHost._hideCalls, 1);

  // Viewport clamping & automatic flip-below when bar is near top edge
  const leftClamp = ctrl._computePopoverPosition({ left: 10, top: 600, right: 180, bottom: 624 }, { width: 358, height: 340 }, 1280, 800);
  assert.equal(leftClamp.left, 12);
  assert.equal(leftClamp.placement, 'above');
  const rightClamp = ctrl._computePopoverPosition({ left: 1100, top: 600, right: 1278, bottom: 624 }, { width: 358, height: 340 }, 1280, 800);
  assert.equal(rightClamp.left, 1280 - 12 - 358);
  const flipBelow = ctrl._computePopoverPosition({ left: 800, top: 50, right: 1100, bottom: 74 }, { width: 358, height: 340 }, 1280, 800);
  assert.equal(flipBelow.placement, 'below');
  assert.equal(flipBelow.top, 84);

  // Dispose removes both inline host and body portal
  ctrl.dispose();
  assert.equal(body.children.length, 0);
  assert.equal(footer.children.length, 0);
});

test('host_perf never emits contain:paint or content-visibility:auto and applies decoding=async non-destructively', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'engine', 'channels', 'host_perf.js'), 'utf8');
  assert.doesNotMatch(src, /contain\s*:\s*[^;]*paint/);
  assert.doesNotMatch(src, /content-visibility\s*:\s*auto/);

  let factory = null;
  let injectedStyle = '';
  const largeImg = {
    naturalWidth: 1200,
    naturalHeight: 800,
    decoding: 'sync',
    srcset: '',
    getAttribute: (k) => (k === 'src' ? 'https://local/img.png' : k === 'decoding' ? 'sync' : null),
    closest: () => null,
  };
  const conv = { querySelectorAll: (s) => (s === 'img' ? [largeImg] : []) };
  vm.runInNewContext(src, {
    window: {
      __AGY_CHANNELS__: {
        register(id, f) { if (id === 'hostPerf') factory = f; },
        getContext: () => ({ hostPerf: true, performanceMode: 'balanced' }),
      },
      addEventListener() {},
    },
    document: {
      hidden: false,
      hasFocus: () => true,
      head: { appendChild(el) { injectedStyle = el.textContent; } },
      body: {},
      documentElement: { setAttribute() {}, removeAttribute() {}, getAttribute: () => null },
      getElementById: () => null,
      createElement: () => ({ setAttribute() {}, style: {}, textContent: '', remove() {} }),
      querySelector: (s) => (s === '[data-testid="conversation-view"]' ? conv : null),
      querySelectorAll: () => [],
      addEventListener() {},
    },
    AbortController,
    setTimeout: () => 1,
    clearTimeout() {},
  });
  const ctrl = factory();
  ctrl._scan();
  assert.equal(largeImg.decoding, 'async');
  assert.match(injectedStyle, /contain:layout style/);
  ctrl.dispose();
});

test('core.js normalizes all new telemetry, hostPerf, contextGuard, and draft config fields', () => {
  const ui = renderer();
  ui.applyTheme({
    telemetryBar: true,
    telemetryQuotaMode: 'both',
    telemetryShowTtft: true,
    telemetryVialMode: 'vial',
    performanceMode: 'quality',
    hostPerf: true,
    batterySaver: true,
    contextGuard: true,
    compactThreshold: 90,
    composerDrafts: true,
    strictInputFocus: true,
  });
  const st = ui.getState();
  assert.equal(st.telemetryQuotaMode, 'both');
  assert.equal(st.telemetryShowTtft, true);
  assert.equal(st.telemetryVialMode, 'vial');
  assert.equal(st.performanceMode, 'quality');
  assert.equal(st.compactThreshold, 90);
  assert.equal(st.composerDrafts, true);
  assert.equal(st.strictInputFocus, true);
  assert.throws(() => ui.applyTheme({ compactThreshold: 40 }), /compactThreshold/);
  assert.throws(() => ui.applyTheme({ performanceMode: 'turbo' }), /performanceMode/);
});

test('effort_slider uses exact obsidian-prism popup styles and mounts no inline composer pill', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'engine', 'channels', 'effort_slider.js'), 'utf8');
  assert.match(src, /\.ces-track\{[^}]*height:28px;border-radius:999px/);
  assert.match(src, /\.ces-knob\{[^}]*width:28px;height:28px/);
  assert.doesNotMatch(src, /\.ces-knob\{[^}]*transition\s*:/, '.ces-knob must not CSS-transition left across drag transform handoff');
  assert.doesNotMatch(src, /\.ces-fill,\.ces-energy,\.ces-stars\{[^}]*transition\s*:\s*width/, 'fill layers must animate via lockstep rAF without CSS width transition');
  assert.match(src, /\.ces-stars\{/);
  assert.match(src, /\.ces-claude-canvas\{/);
  assert.match(src, /data-ces-max="true"/);
  assert.doesNotMatch(src, /agy-eff-inline/);
  assert.doesNotMatch(src, /backdrop-filter\s*:\s*blur/i);
  assert.doesNotMatch(src, /\.innerHTML\s*=/);
});

test('effort_slider hands off drag without jumping to 0, keeps star phases stable, and preserves deep fiber & orchestrator state', () => {
  const bridgeSrc = fs.readFileSync(path.join(__dirname, '..', 'engine', 'channels', 'model_fiber_bridge.js'), 'utf8');
  const sliderSrc = fs.readFileSync(path.join(__dirname, '..', 'engine', 'channels', 'effort_slider.js'), 'utf8');

  // Deep fiber (> 80 levels) resolves current alternate instead of stale initial fiber
  const deepWin = {};
  vm.runInNewContext(bridgeSrc, { window: deepWin, localStorage: { getItem: () => null, setItem() {} } });
  const F = deepWin.__AGY_MODEL_FIBER__;
  let staleRoot = { return: null };
  let cur = staleRoot;
  for (let i = 0; i < 310; i++) {
    const next = { return: cur };
    cur = next;
  }
  const activeRoot = { return: null };
  staleRoot.stateNode = { current: activeRoot };
  const activeLeaf = { tag: 5, active: true };
  cur.alternate = activeLeaf;
  assert.equal(F.getReactFiber({ __reactFiber$deep: cur }), activeLeaf, 'must climb past 80 levels to pick active alternate fiber');

  // Interactive popup slider mount & drag/release handoff verification
  const makeNode = (tag) => {
    const attrs = new Map();
    const classes = new Set();
    const props = new Map();
    const listeners = new Map();
    const rateUpdates = [];
    const anim = { playbackRate: 1, updatePlaybackRate(r) { rateUpdates.push(r); this.playbackRate = r; } };
    const style = {
      display: '',
      left: '',
      transform: '',
      top: '',
      color: '',
      opacity: '',
      fontWeight: '',
      width: '',
      height: '',
      animationDuration: '',
      animationDelay: '',
      setProperty(k, v) { props.set(k, String(v)); },
      getPropertyValue(k) { return props.get(k) || ''; },
    };
    const node = {
      nodeType: 1,
      tagName: String(tag).toUpperCase(),
      id: '',
      parentElement: null,
      parentNode: null,
      children: [],
      isConnected: false,
      textContent: '',
      tabIndex: -1,
      clientWidth: 328,
      clientHeight: 28,
      style,
      _rateUpdates: rateUpdates,
      _props: props,
      get className() { return [...classes].join(' '); },
      set className(v) { classes.clear(); String(v || '').split(/\s+/).filter(Boolean).forEach((c) => classes.add(c)); },
      classList: {
        add: (...cs) => cs.forEach((c) => classes.add(c)),
        remove: (...cs) => cs.forEach((c) => classes.delete(c)),
        contains: (c) => classes.has(c),
        toggle: (c, f) => { const on = f === undefined ? !classes.has(c) : Boolean(f); on ? classes.add(c) : classes.delete(c); return on; },
      },
      setAttribute(k, v) { attrs.set(k, String(v)); },
      getAttribute(k) { return attrs.has(k) ? attrs.get(k) : null; },
      hasAttribute(k) { return attrs.has(k); },
      removeAttribute(k) { attrs.delete(k); },
      appendChild(ch) {
        ch.parentElement = ch.parentNode = node;
        ch.isConnected = node.isConnected;
        node.children.push(ch);
        return ch;
      },
      insertBefore(ch, ref) {
        ch.parentElement = ch.parentNode = node;
        ch.isConnected = node.isConnected;
        const i = node.children.indexOf(ref);
        if (i >= 0) node.children.splice(i, 0, ch);
        else node.children.push(ch);
        return ch;
      },
      get firstElementChild() { return node.children[0] || null; },
      get nextSibling() {
        if (!node.parentNode) return null;
        const i = node.parentNode.children.indexOf(node);
        return i >= 0 ? node.parentNode.children[i + 1] || null : null;
      },
      remove() {
        if (node.parentNode) {
          const i = node.parentNode.children.indexOf(node);
          if (i >= 0) node.parentNode.children.splice(i, 1);
          node.parentNode = node.parentElement = null;
        }
        node.isConnected = false;
      },
      addEventListener(type, fn) {
        const list = listeners.get(type) || [];
        list.push(fn);
        listeners.set(type, list);
      },
      removeEventListener(type, fn) {
        const list = listeners.get(type);
        if (!list) return;
        const i = list.indexOf(fn);
        if (i >= 0) list.splice(i, 1);
      },
      dispatch(type, ev = {}) {
        const payload = { type, target: node, preventDefault() {}, stopPropagation() {}, stopImmediatePropagation() {}, ...ev };
        for (const fn of (listeners.get(type) || []).slice()) fn(payload);
      },
      getBoundingClientRect: () => ({ left: 100, top: 200, width: 328.5, height: 28, right: 428.5, bottom: 228 }),
      getAnimations: () => (style.display === 'none' ? [] : [anim]),
      contains(target) {
        if (target === node) return true;
        return node.children.some((c) => c.contains?.(target));
      },
      closest: () => null,
      querySelector(sel) { return node.querySelectorAll(sel)[0] || null; },
      querySelectorAll(sel) {
        const out = [];
        const walk = (n) => {
          for (const ch of n.children) {
            if (
              (sel.startsWith('.') && ch.classList.contains(sel.slice(1)))
              || (sel.includes('model-selector-effort-group') && ch.getAttribute('data-testid') === 'model-selector-effort-group')
            ) out.push(ch);
            walk(ch);
          }
        };
        walk(node);
        return out;
      },
    };
    return node;
  };

  const opts = [
    { label: 'Gemini 4 Neon (Low)', value: 'g-low' },
    { label: 'Gemini 4 Neon (Medium)', value: 'g-med' },
    { label: 'Gemini 4 Neon (High)', value: 'g-high' },
    { label: 'Gemini 4 Neon (XHigh)', value: 'g-xhigh' },
    { label: 'Orchestrator', value: 'orch' },
  ];
  let selected = opts[3];
  let orchModel = opts[2].value;
  const committed = [];
  const orchCommitted = [];
  const makeFiber = () => ({
    memoizedProps: {
      conversationId: 'conv-1',
      placement: 'composer',
      modelOptions: opts,
      get selectedModel() { return selected; },
      setSelectedModel(o) { committed.push(o.label); },
      setIsOpen() {},
      value: {
        effortIndex: new Map(),
        modelOptions: opts,
        get selectedModel() { return selected; },
        orchestratorPlanners: opts.slice(0, 4),
        orchestratorPlannerIndex: new Map(),
        orchestratorDefaultPlanner: opts[2],
        orchestratorPick: {
          get model() { return orchModel; },
          select(v) { orchCommitted.push(v); },
        },
      },
    },
    return: null,
  });

  const body = makeNode('body');
  body.isConnected = true;
  const head = makeNode('head');
  head.isConnected = true;
  const html = makeNode('html');
  html.isConnected = true;
  const trigger = makeNode('button');
  trigger.setAttribute('data-testid', 'model-selector-trigger');
  trigger.setAttribute('aria-expanded', 'true');
  trigger.__reactFiber$t = makeFiber();
  body.appendChild(trigger);

  const panel = makeNode('div');
  panel.setAttribute('data-testid', 'model-selector-panel');
  panel.__reactFiber$p = makeFiber();
  const listWrap = makeNode('div');
  const gRow = makeNode('span');
  gRow.setAttribute('data-testid', 'model-selector-effort-group');
  gRow.setAttribute('data-model-base', 'Gemini 4 Neon');
  listWrap.appendChild(gRow);
  panel.appendChild(listWrap);
  panel.appendChild(makeNode('div'));
  let fillAtInsert = '';
  let valAtInsert = '';
  const origInsertBefore = panel.insertBefore.bind(panel);
  panel.insertBefore = (ch, ref) => {
    fillAtInsert = ch.querySelector('.ces-knob')?.style.getPropertyValue('--ces-fill') || '';
    valAtInsert = ch.querySelector('.ces-ag-effort-value')?.textContent || '';
    return origInsertBefore(ch, ref);
  };
  body.appendChild(panel);

  let now = 1000;
  const rafs = [];
  let factory = null;
  const mockWin = {
    __AGY_MODEL_FIBER__: F,
    __AGY_CHANNELS__: { register(id, fn) { if (id === 'effortSlider') factory = fn; } },
    addEventListener() {},
    removeEventListener() {},
    matchMedia: () => ({ matches: false }),
  };
  const mockDoc = {
    hidden: false,
    head,
    body,
    documentElement: html,
    getElementById: (id) => head.children.find((c) => c.id === id) || null,
    createElement: makeNode,
    querySelector: (s) => (s.includes('model-selector-panel') ? panel : s.includes('model-selector-trigger') ? trigger : null),
    querySelectorAll: (s) => {
      if (s.includes('model-selector-panel')) return [panel];
      if (s.includes('model-selector-trigger')) return [trigger];
      return [];
    },
    addEventListener() {},
  };

  vm.runInNewContext(sliderSrc, {
    window: mockWin,
    document: mockDoc,
    performance: { now: () => now },
    localStorage: { getItem: () => null, setItem() {} },
    requestAnimationFrame: (fn) => { rafs.push(fn); return rafs.length; },
    cancelAnimationFrame(id) { if (id > 0 && rafs[id - 1]) rafs[id - 1] = null; },
    setTimeout: () => 1,
    clearTimeout() {},
    AbortController,
  });

  const ctrl = factory();
  ctrl._scan();

  // Visual state must already be initialized BEFORE section enters the DOM
  assert.equal(valAtInsert, 'Extra High');
  assert.equal(fillAtInsert, 'calc(14px + (100% - 28px) * 1)');

  const track = panel.querySelector('.ces-track');
  const knob = panel.querySelector('.ces-knob');
  const valEl = panel.querySelector('.ces-ag-effort-value');
  const star0 = panel.querySelector('.ces-star');
  const initialStarDur = star0.style.animationDuration;
  const initialStarDelay = star0.style.animationDelay;
  assert.ok(initialStarDur.endsWith('s') && initialStarDelay.endsWith('s'));

  // Release at 62% -> commits High (index 2, pct = 2/3)
  const x62 = 100 + 14 + (328.5 - 28) * 0.62;
  track.dispatch('pointerdown', { button: 0, buttons: 1, clientX: x62, pointerId: 1 });
  // Label rise class applies synchronously (no 1-frame opacity 1 -> 0.15 blink)
  assert.equal(valEl.textContent, 'High');
  assert.equal(valEl.classList.contains('ces-text-rise'), true);
  assert.equal(knob.style.left, '0px');
  assert.match(knob.style.transform, /^translate3d\(/);

  // Release: knob hands off immediately at 0.62 (NOT 0!) and never mutates star duration/delay
  track.dispatch('pointerup', { button: 0, buttons: 0, clientX: x62, pointerId: 1 });
  assert.deepEqual(committed, ['Gemini 4 Neon (High)']);
  assert.equal(knob.style.left, '');
  assert.equal(knob.style.transform, '');
  const handoffFill = knob.style.getPropertyValue('--ces-fill');
  assert.ok(handoffFill.includes('0.62'), `expected knob handoff at release pct 0.62, got ${handoffFill}`);
  assert.equal(star0.style.animationDuration, initialStarDur, 'star animationDuration must stay constant');
  assert.equal(star0.style.animationDelay, initialStarDelay, 'star animationDelay must stay constant');
  assert.ok(star0._rateUpdates.length > 0, 'star speed must update smoothly via updatePlaybackRate');

  // Mid-snap external scan before React finishes updating selectedModel must NOT revert to old XHigh or 0
  now += 20;
  ctrl._scan();
  assert.equal(valEl.textContent, 'High');
  const midRafs = rafs.splice(0);
  now += 20;
  midRafs.forEach((fn) => fn && fn(now));
  const midPct = Number(knob.style.getPropertyValue('--ces-fill').match(/\*\s*([0-9.]+)\)$/)?.[1]);
  assert.ok(midPct >= 0.62 && midPct <= 0.67, `expected monotonic snap 0.62 -> 0.667, got ${midPct}`);

  // Finish settle rAF to exact 2/3
  now += 100;
  rafs.splice(0).forEach((fn) => fn && fn(now));
  const endPct = Number(knob.style.getPropertyValue('--ces-fill').match(/\*\s*([0-9.]+)\)$/)?.[1]);
  assert.ok(Math.abs(endPct - 2 / 3) < 1e-4);

  // Orchestrator planner effort change stays on orchestrator (does not overwrite selected model)
  selected = opts[4];
  now += 600;
  ctrl._scan();
  assert.equal(valEl.textContent, 'High');
  const rootEl = panel.querySelector('.ces-root');
  rootEl.dispatch('keydown', { key: 'ArrowRight' });
  assert.deepEqual(orchCommitted, ['g-xhigh']);
  assert.equal(committed.length, 1, 'orchestrator effort change must use orchPick.select, not setSelectedModel');
  ctrl._scan();
  assert.equal(valEl.textContent, 'Extra High');
  // Second orchestrator key change must still stay in orchestrator mode
  rootEl.dispatch('keydown', { key: 'ArrowLeft' });
  assert.deepEqual(orchCommitted, ['g-xhigh', 'g-high']);
  assert.equal(committed.length, 1);

  ctrl.dispose();
});

test('effort_slider keeps nested Thinking effort submenu open across corridor and inside submenu while preserving inert guard', () => {
  const bridgeSrc = fs.readFileSync(path.join(__dirname, '..', 'engine', 'channels', 'model_fiber_bridge.js'), 'utf8');
  const sliderSrc = fs.readFileSync(path.join(__dirname, '..', 'engine', 'channels', 'effort_slider.js'), 'utf8');
  assert.match(sliderSrc, /\[data-ces-panel-shell="1"\]\{[^}]*overflow-x:visible!important/);

  let factory = null;
  let subOpen = true;
  const frcCalls = [];
  const docListeners = new Map();
  const makeDomNode = (tag, rect, initAttrs = {}) => {
    const attrs = new Map(Object.entries(initAttrs));
    const classes = new Set();
    const listeners = new Map();
    const props = new Map();
    const node = {
      nodeType: 1,
      tagName: String(tag).toUpperCase(),
      id: initAttrs.id || '',
      children: [],
      parentElement: null,
      parentNode: null,
      isConnected: true,
      hidden: false,
      textContent: '',
      dataset: {},
      style: { setProperty(k, v) { props.set(k, String(v)); }, getPropertyValue(k) { return props.get(k) || ''; } },
      className: '',
      classList: { add: (...cs) => cs.forEach((c) => classes.add(c)), remove: (...cs) => cs.forEach((c) => classes.delete(c)), contains: (c) => classes.has(c), toggle: (c, f) => (f ? classes.add(c) : classes.delete(c)) },
      setAttribute(k, v) { attrs.set(k, String(v)); },
      getAttribute(k) { return attrs.get(k) ?? null; },
      hasAttribute(k) { return attrs.has(k); },
      removeAttribute(k) { attrs.delete(k); },
      appendChild(ch) { ch.parentElement = node; ch.parentNode = node; node.children.push(ch); return ch; },
      insertBefore(ch, ref) { ch.parentElement = node; ch.parentNode = node; const i = node.children.indexOf(ref); if (i >= 0) node.children.splice(i, 0, ch); else node.children.push(ch); return ch; },
      contains(t) { if (!t) return false; if (t === node) return true; return node.children.some((c) => c.contains?.(t)); },
      closest(sel) {
        for (let cur = node; cur; cur = cur.parentElement) {
          if (sel.includes('[role="menuitem"][aria-haspopup="menu"]') && cur.getAttribute?.('role') === 'menuitem' && cur.getAttribute?.('aria-haspopup') === 'menu') return cur;
        }
        return null;
      },
      querySelectorAll(sel) {
        const out = [];
        const walk = (n) => {
          for (const c of n.children || []) {
            if (sel === '[role="menuitem"][aria-haspopup="menu"]' && c.getAttribute('role') === 'menuitem' && c.getAttribute('aria-haspopup') === 'menu') out.push(c);
            if (sel === '[role="menu"]' && c.getAttribute('role') === 'menu') out.push(c);
            if (sel === '[data-nested][role="menu"]' && c.hasAttribute('data-nested') && c.getAttribute('role') === 'menu') out.push(c);
            walk(c);
          }
        };
        walk(node);
        return out;
      },
      querySelector(sel) { return node.querySelectorAll(sel)[0] || null; },
      addEventListener(tp, fn) { if (!listeners.has(tp)) listeners.set(tp, []); listeners.get(tp).push(fn); },
      removeEventListener(tp, fn) { const l = listeners.get(tp); if (l) listeners.set(tp, l.filter((x) => x !== fn)); },
      dispatch(tp, ev) { (listeners.get(tp) || []).forEach((fn) => fn(ev)); },
      getBoundingClientRect: () => rect,
      remove() { node.isConnected = false; },
    };
    return node;
  };

  const shell = makeDomNode('div', { left: 539, top: 613, right: 898, bottom: 950, width: 359, height: 337 }, { 'data-base-ui-inert': '', role: 'dialog' });
  shell.style.pointerEvents = 'none';
  const panel = makeDomNode('div', { left: 539, top: 613, right: 898, bottom: 950, width: 359, height: 337 }, { 'data-testid': 'model-selector-panel', role: 'menu' });
  shell.appendChild(panel);
  const trigRow = makeDomNode('div', { left: 539, top: 634, right: 898, bottom: 658, width: 359, height: 24 }, { role: 'menuitem', 'aria-haspopup': 'menu', 'aria-expanded': 'true', 'data-popup-open': '', 'aria-controls': 'sub-eff' });
  panel.appendChild(trigRow);
  const subMenu = makeDomNode('div', { left: 902, top: 628, right: 1062, bottom: 772, width: 160, height: 144 }, { id: 'sub-eff', role: 'menu', 'data-nested': '' });
  panel.appendChild(subMenu);

  const frc = {
    setOpen(nextOpen, details) {
      frcCalls.push({ nextOpen, reason: details?.reason });
      subOpen = Boolean(nextOpen);
      subMenu.hidden = !subOpen;
    },
  };
  const origFrcSetOpen = frc.setOpen;
  trigRow.__reactFiber$sub = {
    memoizedProps: { store: { state: { floatingParentNodeId: 'root', floatingRootContext: frc } } },
    return: null,
  };

  const doc = {
    head: makeDomNode('head', { left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0 }),
    body: shell,
    documentElement: makeDomNode('html', { left: 0, top: 0, right: 1280, bottom: 800, width: 1280, height: 800 }),
    getElementById(id) { return id === 'sub-eff' ? subMenu : null; },
    createElement: (tag) => makeDomNode(tag, { left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0 }),
    querySelectorAll(sel) {
      if (sel.includes('model-selector-panel')) return [panel];
      return shell.querySelectorAll(sel);
    },
    querySelector(sel) { return doc.querySelectorAll(sel)[0] || null; },
    elementFromPoint: () => null,
    addEventListener(tp, fn) { if (!docListeners.has(tp)) docListeners.set(tp, []); docListeners.get(tp).push(fn); },
    removeEventListener(tp, fn) { const l = docListeners.get(tp); if (l) docListeners.set(tp, l.filter((x) => x !== fn)); },
  };
  doc.body.parentElement = doc.documentElement;
  const emitDoc = (tp, ev) => (docListeners.get(tp) || []).slice().forEach((fn) => fn(ev));

  const sandboxWin = {
    __AGY_CHANNELS__: { register(id, fn) { if (id === 'effortSlider') factory = fn; } },
    addEventListener() {},
    removeEventListener() {},
  };
  vm.runInNewContext(bridgeSrc, { window: sandboxWin, document: doc, localStorage: { getItem: () => null, setItem() {} } });
  vm.runInNewContext(sliderSrc, { window: sandboxWin, document: doc, localStorage: { getItem: () => null, setItem() {} }, AbortController, setTimeout, clearTimeout, queueMicrotask });

  const ctrl = factory();
  ctrl._scan();
  assert.notEqual(frc.setOpen, origFrcSetOpen, 'submenu frc.setOpen must be patched');
  assert.equal(shell.hasAttribute('data-base-ui-inert'), true, 'releasePanelInertLock must preserve Base UI inert while submenu is open');
  assert.equal(shell.style.pointerEvents, 'none');

  // Record exit anchor on trigger row, then enter diagonal corridor toward Thinking effort menu
  panel.dispatch('pointermove', { clientX: 892, clientY: 646, target: trigRow });
  emitDoc('pointermove', { clientX: 900, clientY: 660, target: doc.documentElement });
  frc.setOpen(false, { reason: 'trigger-hover', event: { clientX: 900, clientY: 660 } });
  assert.equal(subOpen, true, 'corridor traversal must keep submenu open');
  assert.equal(frcCalls.length, 0);

  // Move inside Thinking effort menu
  emitDoc('pointermove', { clientX: 940, clientY: 720, target: subMenu });
  frc.setOpen(false, { reason: 'trigger-hover', event: { clientX: 940, clientY: 720 } });
  assert.equal(subOpen, true, 'resting inside submenu must keep submenu open');
  assert.equal(frcCalls.length, 0);

  // Explicit outside-press remains permitted; outside pointer move closes trigger-hover submenu cleanly
  frc.setOpen(false, { reason: 'outside-press' });
  assert.equal(subOpen, false);
  assert.deepEqual(frcCalls, [{ nextOpen: false, reason: 'outside-press' }]);

  subOpen = true; subMenu.hidden = false;
  ctrl._scan();
  emitDoc('pointermove', { clientX: 200, clientY: 200, target: doc.documentElement });
  assert.equal(subOpen, false, 'moving far outside both panels must close submenu');

  ctrl.dispose();
  assert.equal(frc.setOpen, origFrcSetOpen, 'dispose must restore original frc.setOpen');
});

test('effort_slider dispose cleans fallback/trigger tint and submenu close/data-closed/DOM-removal unlocks inert', async () => {
  const bridgeSrc = fs.readFileSync(path.join(__dirname, '..', 'engine', 'channels', 'model_fiber_bridge.js'), 'utf8');
  const sliderSrc = fs.readFileSync(path.join(__dirname, '..', 'engine', 'channels', 'effort_slider.js'), 'utf8');

  let factory = null;
  let subOpen = true;
  let moCallback = null;
  let pointEl = null;
  const scheduled = [];
  const docListeners = new Map();
  const makeNode = (tag, rect, initAttrs = {}) => {
    const attrs = new Map(Object.entries(initAttrs));
    const classes = new Set();
    const listeners = new Map();
    const props = new Map();
    const node = {
      nodeType: 1,
      tagName: String(tag).toUpperCase(),
      id: initAttrs.id || '',
      children: [],
      parentElement: null,
      parentNode: null,
      isConnected: true,
      hidden: false,
      textContent: '',
      dataset: {},
      style: { color: '', opacity: '', fontWeight: '', pointerEvents: '', setProperty(k, v) { props.set(k, String(v)); }, getPropertyValue(k) { return props.get(k) || ''; } },
      className: '',
      classList: { add: (...cs) => cs.forEach((c) => classes.add(c)), remove: (...cs) => cs.forEach((c) => classes.delete(c)), contains: (c) => classes.has(c), toggle: (c, f) => (f ? classes.add(c) : classes.delete(c)) },
      setAttribute(k, v) { attrs.set(k, String(v)); },
      getAttribute(k) { return attrs.get(k) ?? null; },
      hasAttribute(k) { return attrs.has(k); },
      removeAttribute(k) { attrs.delete(k); },
      appendChild(ch) { ch.parentElement = node; ch.parentNode = node; node.children.push(ch); return ch; },
      insertBefore(ch, ref) { ch.parentElement = node; ch.parentNode = node; const i = node.children.indexOf(ref); if (i >= 0) node.children.splice(i, 0, ch); else node.children.push(ch); return ch; },
      contains(t) { if (!t) return false; if (t === node) return true; return node.children.some((c) => c.contains?.(t)); },
      closest(sel) {
        for (let cur = node; cur; cur = cur.parentElement) {
          if (sel.includes('[role="menuitem"][aria-haspopup="menu"]') && cur.getAttribute?.('role') === 'menuitem' && cur.getAttribute?.('aria-haspopup') === 'menu') return cur;
        }
        return null;
      },
      querySelectorAll(sel) {
        const out = [];
        const walk = (n) => {
          for (const c of n.children || []) {
            if (sel.includes('model-selector-panel') && c.getAttribute('data-testid') === 'model-selector-panel') out.push(c);
            if (sel === '[role="menuitem"][aria-haspopup="menu"]' && c.getAttribute('role') === 'menuitem' && c.getAttribute('aria-haspopup') === 'menu') out.push(c);
            if (sel === '[role="menu"]' && c.getAttribute('role') === 'menu') out.push(c);
            if (sel === '[data-nested][role="menu"]' && c.hasAttribute('data-nested') && c.getAttribute('role') === 'menu') out.push(c);
            if (sel === '[data-agy-eff-enhanced]' && c.dataset?.agyEffEnhanced !== undefined) out.push(c);
            if (sel === '[data-ces-part="trigger-effort"]' && c.getAttribute('data-ces-part') === 'trigger-effort') out.push(c);
            if (sel.includes('data-agy-eff-section') && (c.hasAttribute('data-agy-eff-section') || c.id === 'ag-codex-effort-slider-styles')) out.push(c);
            walk(c);
          }
        };
        walk(node);
        return out;
      },
      querySelector(sel) { return node.querySelectorAll(sel)[0] || null; },
      addEventListener(tp, fn) { if (!listeners.has(tp)) listeners.set(tp, []); listeners.get(tp).push(fn); },
      removeEventListener(tp, fn) { const l = listeners.get(tp); if (l) listeners.set(tp, l.filter((x) => x !== fn)); },
      dispatch(tp, ev) { (listeners.get(tp) || []).slice().forEach((fn) => fn(ev)); },
      getBoundingClientRect: () => rect,
      remove() {
        node.isConnected = false;
        if (node.parentNode) {
          node.parentNode.children = node.parentNode.children.filter((c) => c !== node);
          node.parentNode = node.parentElement = null;
        }
      },
    };
    return node;
  };

  const docRoot = makeNode('html', { left: 0, top: 0, right: 1280, bottom: 800, width: 1280, height: 800 });
  const head = makeNode('head', { left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0 });
  const body = makeNode('body', { left: 0, top: 0, right: 1280, bottom: 800, width: 1280, height: 800 });
  const shell = makeNode('div', { left: 539, top: 613, right: 898, bottom: 950, width: 359, height: 337 }, { 'data-base-ui-inert': '', role: 'dialog' });
  shell.style.pointerEvents = 'none';
  docRoot.appendChild(head);
  docRoot.appendChild(body);
  body.appendChild(shell);

  const panel = makeNode('div', { left: 539, top: 613, right: 898, bottom: 950, width: 359, height: 337 }, { 'data-testid': 'model-selector-panel', role: 'menu' });
  shell.appendChild(panel);
  const trigRow = makeNode('div', { left: 539, top: 634, right: 898, bottom: 658, width: 359, height: 24 }, { role: 'menuitem', 'aria-haspopup': 'menu', 'aria-expanded': 'true', 'data-popup-open': '', 'aria-controls': 'sub-eff' });
  const siblingRow = makeNode('div', { left: 539, top: 662, right: 898, bottom: 686, width: 359, height: 24 }, { role: 'menuitem', 'aria-haspopup': 'menu' });
  const sibHoverEvents = [];
  siblingRow.dispatchEvent = (ev) => { sibHoverEvents.push(ev.type); };
  panel.appendChild(trigRow);
  panel.appendChild(siblingRow);
  const subMenu = makeNode('div', { left: 902, top: 628, right: 1062, bottom: 772, width: 160, height: 144 }, { id: 'sub-eff', role: 'menu', 'data-nested': '' });
  panel.appendChild(subMenu);

  const fallbackSec = makeNode('div', { left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0 }, { 'data-agy-eff-section': 'fallback' });
  const enhancedGrp = makeNode('div', { left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0 });
  enhancedGrp.dataset.agyEffEnhanced = '1';
  const tintedSpan = makeNode('span', { left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0 }, { 'data-ces-part': 'trigger-effort' });
  tintedSpan.style.color = '#8b5cf6'; tintedSpan.style.opacity = '1'; tintedSpan.style.fontWeight = '600';
  shell.appendChild(fallbackSec);
  shell.appendChild(enhancedGrp);
  shell.appendChild(tintedSpan);

  const frc = {
    setOpen(nextOpen) {
      subOpen = Boolean(nextOpen);
      subMenu.hidden = !subOpen;
    },
  };
  const origFrcSetOpen = frc.setOpen;
  trigRow.__reactFiber$sub = { memoizedProps: { store: { state: { floatingParentNodeId: 'root', floatingRootContext: frc } } }, return: null };

  const doc = {
    head,
    body,
    documentElement: docRoot,
    getElementById(id) {
      if (id === 'sub-eff') return subMenu.isConnected ? subMenu : null;
      return head.children.find((c) => c.id === id) || null;
    },
    createElement: (tag) => makeNode(tag, { left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0 }),
    querySelectorAll: (sel) => docRoot.querySelectorAll(sel),
    querySelector: (sel) => (sel.includes('model-selector-panel') ? panel : docRoot.querySelectorAll(sel)[0] || null),
    elementFromPoint: () => pointEl,
    addEventListener(tp, fn) { if (!docListeners.has(tp)) docListeners.set(tp, []); docListeners.get(tp).push(fn); },
    removeEventListener(tp, fn) { const l = docListeners.get(tp); if (l) docListeners.set(tp, l.filter((x) => x !== fn)); },
  };
  const emitDoc = (tp, ev) => (docListeners.get(tp) || []).slice().forEach((fn) => fn(ev));
  class MockMO { constructor(cb) { moCallback = cb; } observe() {} disconnect() {} }
  class MockEv { constructor(type, init = {}) { this.type = type; Object.assign(this, init); } }

  const sandboxWin = {
    __AGY_CHANNELS__: { register(id, fn) { if (id === 'effortSlider') factory = fn; } },
    addEventListener() {},
    removeEventListener() {},
  };
  vm.runInNewContext(bridgeSrc, { window: sandboxWin, document: doc, localStorage: { getItem: () => null, setItem() {} } });
  vm.runInNewContext(sliderSrc, {
    window: sandboxWin,
    document: doc,
    localStorage: { getItem: () => null, setItem() {} },
    MutationObserver: MockMO,
    PointerEvent: MockEv,
    MouseEvent: MockEv,
    AbortController,
    setTimeout: (fn) => { scheduled.push(fn); return scheduled.length; },
    clearTimeout() {},
    queueMicrotask,
  });

  const ctrl = factory();
  ctrl._scan();
  assert.notEqual(frc.setOpen, origFrcSetOpen);
  assert.equal(shell.hasAttribute('data-base-ui-inert'), true);

  // 1) Base UI data-closed marks submenu as closed so releasePanelInertLock unlocks inert
  subMenu.setAttribute('data-closed', '');
  assert.equal(sandboxWin.__AGY_MODEL_FIBER__.hasVisibleNestedSubmenu(doc, panel), false);
  subMenu.removeAttribute('data-closed');

  // 2) Fresh synchronous mouseleave event timestamp overrides stale lastPtr
  panel.dispatch('pointermove', { clientX: 892, clientY: 646, timeStamp: 100, target: trigRow });
  frc.setOpen(false, { reason: 'trigger-hover', event: { clientX: 200, clientY: 200, timeStamp: 120 } });
  assert.equal(subOpen, false, 'newer mouseleave event outside trigger must close submenu');

  // Reopen, close via outside-press, verify microtask sync() unlocks Base UI inert
  subOpen = true; subMenu.hidden = false;
  shell.setAttribute('data-base-ui-inert', ''); shell.style.pointerEvents = 'none';
  ctrl._scan();
  frc.setOpen(false, { reason: 'outside-press' });
  await new Promise((r) => queueMicrotask(r));
  assert.equal(shell.hasAttribute('data-base-ui-inert'), false, 'outside-press must release data-base-ui-inert');
  assert.equal(shell.style.pointerEvents, '');

  // 3) Moving onto sibling trigger wakes sibling hover after unlocking inert
  subOpen = true; subMenu.hidden = false;
  shell.setAttribute('data-base-ui-inert', ''); shell.style.pointerEvents = 'none';
  ctrl._scan();
  pointEl = siblingRow;
  emitDoc('pointermove', { clientX: 700, clientY: 674, timeStamp: 200, target: docRoot });
  await new Promise((r) => queueMicrotask(r));
  assert.equal(subOpen, false);
  assert.equal(shell.hasAttribute('data-base-ui-inert'), false);
  assert.deepEqual(sibHoverEvents, ['pointerover', 'mouseover', 'mousemove']);

  // 4) Unmounting submenu via DOM removal triggers urgent scan and unlocks inert
  subOpen = true; subMenu.hidden = false;
  shell.setAttribute('data-base-ui-inert', ''); shell.style.pointerEvents = 'none';
  ctrl._scan();
  subMenu.remove();
  moCallback([{ target: panel, removedNodes: [subMenu], addedNodes: [] }]);
  scheduled.splice(0).forEach((fn) => fn());
  assert.equal(shell.hasAttribute('data-base-ui-inert'), false, 'submenu DOM removal must release inert');

  // 5) dispose() removes fallback section, style, enhanced marker, and clears trigger tint
  ctrl.dispose();
  assert.equal(fallbackSec.isConnected, false, 'dispose must remove fallback section');
  assert.equal(enhancedGrp.dataset.agyEffEnhanced, undefined, 'dispose must clear enhanced dataset flag');
  assert.equal(tintedSpan.hasAttribute('data-ces-part'), false, 'dispose must clear trigger-effort attribute');
  assert.equal(tintedSpan.style.color, '', 'dispose must clear trigger-effort color');
  assert.equal(head.children.find((c) => c.id === 'ag-codex-effort-slider-styles'), undefined, 'dispose must remove slider style');
});

test('context_guard suppresses auto-compact during streaming or unsent draft and shows shield when idle above threshold', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'engine', 'channels', 'context_guard.js'), 'utf8');
  let factory = null;
  let draftText = '';
  const bodyChildren = [];
  const makeEl = (tag) => {
    const attrs = new Map();
    const children = [];
    const el = {
      tagName: tag.toUpperCase(),
      className: '',
      id: '',
      textContent: '',
      isConnected: true,
      style: {},
      children,
      setAttribute(k, v) { attrs.set(k, String(v)); },
      getAttribute(k) { return attrs.get(k) ?? null; },
      append(...nodes) { children.push(...nodes); },
      appendChild(n) { children.push(n); return n; },
      addEventListener() {},
      querySelector(s) { return s === '.agy-cg-txt' ? children.find((c) => c.className === 'agy-cg-txt') : null; },
      remove() { const i = bodyChildren.indexOf(el); if (i >= 0) bodyChildren.splice(i, 1); el.isConnected = false; },
    };
    return el;
  };
  vm.runInNewContext(src, {
    window: {
      __AGY_CHANNELS__: {
        register(id, f) { if (id === 'contextGuard') factory = f; },
        getContext: () => ({ contextGuard: true, compactThreshold: 80 }),
      },
      addEventListener() {},
    },
    document: {
      head: makeEl('head'),
      body: { appendChild(n) { bodyChildren.push(n); return n; } },
      documentElement: makeEl('html'),
      getElementById: () => null,
      createElement: makeEl,
      createTextNode: (t) => ({ nodeType: 3, textContent: t }),
      querySelector: (s) => (s.includes('contenteditable') ? { textContent: draftText } : null),
    },
    AbortController,
    setInterval: () => 1,
    clearInterval() {},
    setTimeout: () => 1,
    clearTimeout() {},
  });
  const ctrl = factory();
  // Streaming -> suppressed
  ctrl._onTelemetry({ detail: { cascadeId: 'c1', streaming: true, context: { usedPct: 88 } } });
  assert.equal(bodyChildren.length, 0);
  // Unsent draft -> suppressed
  draftText = 'still typing';
  ctrl._onTelemetry({ detail: { cascadeId: 'c1', streaming: false, context: { usedPct: 88 } } });
  assert.equal(bodyChildren.length, 0);
  // Idle & empty -> shows countdown banner
  draftText = '';
  ctrl._onTelemetry({ detail: { cascadeId: 'c1', streaming: false, context: { usedPct: 88 } } });
  assert.equal(bodyChildren.length, 1);
  ctrl.dispose();
  assert.equal(bodyChildren.length, 0);
});

test('composer_drafts persists on debounced input and never wipes saved draft without explicit delete intent', async () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'engine', 'channels', 'composer_drafts.js'), 'utf8');
  let factory = null;
  const listeners = new Map();
  const rpcCalls = [];
  let editorText = '';
  const editor = {
    nodeType: 1,
    tagName: 'DIV',
    isConnected: true,
    get innerText() { return editorText; },
    get textContent() { return editorText; },
    set textContent(v) { editorText = v; },
    closest: (s) => (s.includes('contenteditable') ? editor : s.includes('data-cascade-id') ? { getAttribute: () => '11111111-2222-3333-4444-555555555555' } : null),
    focus() {},
    dispatchEvent() {},
  };
  vm.runInNewContext(src, {
    window: {
      __AGY_CHANNELS__: {
        register(id, f) { if (id === 'composerDrafts') factory = f; },
        getContext: () => ({ composerDrafts: true }),
      },
      __AGY_RPC_CALL__: async (binding, payload) => {
        rpcCalls.push({ binding, payload });
        return { ok: true, text: '' };
      },
    },
    location: { href: 'http://127.0.0.1/' },
    document: {
      body: {},
      querySelector: () => editor,
      addEventListener(type, fn) { listeners.set(type, fn); },
    },
    AbortController,
    setTimeout: (fn) => { fn(); return 1; },
    clearTimeout() {},
  });
  const ctrl = factory();
  await new Promise((r) => setImmediate(r));
  editorText = 'My long prompt draft';
  listeners.get('input')({ target: editor });
  await new Promise((r) => setImmediate(r));
  assert.ok(rpcCalls.some((c) => c.binding === 'agyDraftsCall' && c.payload.action === 'set' && c.payload.text === 'My long prompt draft'));

  // Empty input without Backspace/Delete/Send must NOT issue delete RPC
  const beforeLen = rpcCalls.length;
  editorText = '';
  listeners.get('input')({ target: editor });
  assert.equal(rpcCalls.slice(beforeLen).some((c) => c.payload.action === 'delete'), false);

  // Explicit Enter sends delete RPC
  listeners.get('keydown')({ target: editor, key: 'Enter', shiftKey: false, isComposing: false });
  assert.ok(rpcCalls.some((c) => c.payload.action === 'delete'));
  ctrl.dispose();
});

test('typing_polish hides native caret on focused composer, tracks empty <br> lines, and restores native caret cleanly', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'engine', 'channels', 'typing_polish.js'), 'utf8');
  let factory = null;
  const docListeners = new Map();
  const winListeners = new Map();
  const rafQueue = [];
  const headChildren = [];
  const bodyChildren = [];
  const styleProps = new Map();

  function makeEl(tag) {
    const attrs = new Map();
    const el = {
      nodeType: 1,
      tagName: tag.toUpperCase(),
      id: '',
      className: '',
      textContent: '',
      style: {},
      isConnected: true,
      childNodes: [],
      setAttribute(k, v) { attrs.set(k, String(v)); },
      getAttribute(k) { return attrs.has(k) ? attrs.get(k) : null; },
      removeAttribute(k) { attrs.delete(k); },
      remove() {
        el.isConnected = false;
        const bi = bodyChildren.indexOf(el);
        if (bi >= 0) bodyChildren.splice(bi, 1);
        const hi = headChildren.indexOf(el);
        if (hi >= 0) headChildren.splice(hi, 1);
      },
    };
    return el;
  }

  const line1Br = {
    nodeType: 1,
    tagName: 'BR',
    getBoundingClientRect: () => ({ left: 653, top: 902, width: 0, height: 18, right: 653, bottom: 920 }),
  };
  const line2Br = {
    nodeType: 1,
    tagName: 'BR',
    getBoundingClientRect: () => ({ left: 608, top: 926, width: 0, height: 18, right: 608, bottom: 944 }),
  };
  const line1Span = {
    nodeType: 1,
    tagName: 'SPAN',
    getClientRects: () => [{ left: 608, top: 902, width: 45, height: 18, right: 653, bottom: 920 }],
    getBoundingClientRect: () => ({ left: 608, top: 902, width: 45, height: 18, right: 653, bottom: 920 }),
  };
  const pEl = {
    nodeType: 1,
    tagName: 'P',
    childNodes: [line1Span, line1Br, line2Br],
    getBoundingClientRect: () => ({ left: 608, top: 899, width: 700, height: 48, right: 1308, bottom: 947 }),
  };

  const editorAttrs = new Map();
  const editor = {
    nodeType: 1,
    tagName: 'DIV',
    isConnected: true,
    isContentEditable: true,
    childNodes: [pEl],
    closest: (s) => (s.includes('agent-input-box') || s.includes('surface-composer') ? { tagName: 'DIV' } : null),
    contains: (n) => n === editor || n === pEl || n === line1Span || n === line1Br || n === line2Br,
    setAttribute(k, v) { editorAttrs.set(k, String(v)); },
    getAttribute(k) { return editorAttrs.has(k) ? editorAttrs.get(k) : null; },
    removeAttribute(k) { editorAttrs.delete(k); },
    getBoundingClientRect: () => ({ left: 600, top: 891, width: 720, height: 80, right: 1320, bottom: 971 }),
  };

  let curSelection = {
    rangeCount: 1,
    isCollapsed: true,
    getRangeAt: () => ({
      startContainer: pEl,
      startOffset: 2, // right before line2Br (Shift+Enter line 2)
      getClientRects: () => [],
      getBoundingClientRect: () => ({ x: 0, y: 0, left: 0, top: 0, width: 0, height: 0, right: 0, bottom: 0 }),
    }),
  };

  let docFocused = true;
  let activeEl = editor;

  const mockDocument = {
    head: { appendChild: (el) => { headChildren.push(el); return el; } },
    body: { appendChild: (el) => { bodyChildren.push(el); return el; } },
    documentElement: {
      style: { setProperty: (k, v) => styleProps.set(k, v) },
    },
    get activeElement() { return activeEl; },
    hasFocus: () => docFocused,
    createElement: (tag) => makeEl(tag),
    getElementById: (id) => headChildren.concat(bodyChildren).find((el) => el.id === id) || null,
    querySelectorAll: (sel) => {
      if (sel === '.agy-smooth-caret') return bodyChildren.filter((el) => el.className === 'agy-smooth-caret');
      if (sel === '[data-agy-smooth-caret-host]') return editor.getAttribute('data-agy-smooth-caret-host') ? [editor] : [];
      return [];
    },
    addEventListener(type, fn) {
      const list = docListeners.get(type) || [];
      list.push(fn);
      docListeners.set(type, list);
    },
  };

  const mockWindow = {
    devicePixelRatio: 1,
    getSelection: () => curSelection,
    addEventListener(type, fn) {
      const list = winListeners.get(type) || [];
      list.push(fn);
      winListeners.set(type, list);
    },
    __AGY_CHANNELS__: {
      register(id, f) { if (id === 'typingPolish') factory = f; },
      getContext: () => ({ smoothCaret: true, streamFade: false, themePrimary: '#22d3ee' }),
    },
  };

  function flushRaf() {
    while (rafQueue.length) {
      const fn = rafQueue.shift();
      fn();
    }
  }

  vm.runInNewContext(src, {
    window: mockWindow,
    document: mockDocument,
    AbortController,
    requestAnimationFrame: (fn) => { rafQueue.push(fn); return rafQueue.length; },
    cancelAnimationFrame() {},
    setTimeout: () => 1,
    clearTimeout() {},
  });

  const ctrl = factory();
  flushRaf();

  // 1) CSS must suppress native caret when host attribute is active
  const styleEl = headChildren.find((el) => el.id === 'agy-typing-polish-css');
  assert.ok(styleEl && styleEl.textContent.includes('caret-color:transparent!important'));

  // 2) Only 1 custom caret element created, positioned on line 2 (top: 926), NOT stuck on line 1 (899)
  const carets = bodyChildren.filter((el) => el.className === 'agy-smooth-caret');
  assert.equal(carets.length, 1);
  assert.equal(carets[0].getAttribute('data-vis'), '1');
  assert.equal(carets[0].style.transform, 'translate3d(608px, 926px, 0)');
  assert.equal(editor.getAttribute('data-agy-smooth-caret-host'), '1');

  // 3) Non-collapsed selection hides custom caret and clears host attr
  curSelection = {
    rangeCount: 1,
    isCollapsed: false,
    getRangeAt: () => ({ startContainer: pEl, startOffset: 0 }),
  };
  docListeners.get('selectionchange').forEach((fn) => fn());
  flushRaf();
  assert.equal(carets[0].getAttribute('data-vis'), '0');
  assert.equal(editor.getAttribute('data-agy-smooth-caret-host'), null);

  // 4) Collapsed selection on line 2 again restores custom caret + native suppression; disabling smoothCaret cleans up completely
  curSelection = {
    rangeCount: 1,
    isCollapsed: true,
    getRangeAt: () => ({
      startContainer: pEl,
      startOffset: 2,
      getClientRects: () => [],
      getBoundingClientRect: () => ({ x: 0, y: 0, left: 0, top: 0, width: 0, height: 0, right: 0, bottom: 0 }),
    }),
  };
  docListeners.get('selectionchange').forEach((fn) => fn());
  flushRaf();
  assert.equal(carets[0].getAttribute('data-vis'), '1');
  assert.equal(editor.getAttribute('data-agy-smooth-caret-host'), '1');

  ctrl.applyConfig({ smoothCaret: false, streamFade: true });
  assert.equal(bodyChildren.filter((el) => el.className === 'agy-smooth-caret').length, 0);
  assert.equal(editor.getAttribute('data-agy-smooth-caret-host'), null);

  ctrl.dispose();
});

test('Studio metadata covers every interactive control rendered in renderThemePanels', () => {
  const prepared = source
    .replace('/*__THEMES_PLACEHOLDER__*/{}', JSON.stringify({ 'Theme A': { concept: 'Neon night' } }))
    .replace(
      '  window.__ANTIGRAVITY_APPLY_CUSTOM_THEME__ = applyTheme;',
      '  return { getStudioSettingMeta, renderThemePanels };'
    );
  const style = { remove() {} };
  const window = { electronNative: {}, __AGY_SCROLL_AC__: new AbortController() };
  const localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
  let capturedMarkup = '';
  const panel = {
    set innerHTML(markup) { capturedMarkup = markup; },
    querySelector: (sel) => {
      if (sel === '#agy-theme-scroll-container') return null;
      return { style: {}, addEventListener() {}, focus() {}, options: [] };
    },
    querySelectorAll: () => [],
  };
  const document = {
    getElementById: (id) => (id === 'antigravity-custom-theme-active' ? style : null),
    querySelector: () => null,
    querySelectorAll: () => [],
    createElement: () => ({ style: {}, setAttribute() {}, remove() {} }),
    head: { appendChild() {} },
  };
  const api = vm.runInNewContext(`${studioPrelude}${prepared}`, {
    agyInitialConfig: {}, window, localStorage, document, URL, Blob, AbortController,
    setTimeout: () => 0, clearTimeout() {},
  });
  api.renderThemePanels(panel);
  const meta = api.getStudioSettingMeta('en');
  const metaVi = api.getStudioSettingMeta('vi');
  assert.match(meta['agy-ch-tel'].desc, /per-turn token/i);
  assert.match(metaVi['agy-ch-tel'].desc, /tổng token từng lượt/i);

  const controlIds = Array.from(
    capturedMarkup.matchAll(/<(?:input|select|button|textarea)\b[^>]*\bid="(agy-[^"]+)"/g),
    ([, id]) => id
  );
  assert.ok(controlIds.length >= 65, `expected >= 65 Studio controls, found ${controlIds.length}`);
  const vietnameseDiacriticRe = /[\u00C0-\u1EF9]/;
  for (const id of controlIds) {
    assert.ok(meta[id], `missing EN STUDIO_SETTING_META entry for #${id}`);
    assert.ok(typeof meta[id].title === 'string' && meta[id].title.length > 0, `empty title for #${id}`);
    assert.ok(typeof meta[id].badge === 'string' && meta[id].badge.length > 0, `empty badge for #${id}`);
    assert.ok(typeof meta[id].desc === 'string' && meta[id].desc.length >= 20, `short/empty desc for #${id}`);
    assert.equal(vietnameseDiacriticRe.test(`${meta[id].title} ${meta[id].badge} ${meta[id].desc} ${meta[id].hint || ''}`), false, `expected English-only tooltip text for #${id}`);
    assert.ok(metaVi[id] && typeof metaVi[id].desc === 'string' && metaVi[id].desc.length >= 20, `missing VI tooltip desc for #${id}`);
    assert.notEqual(metaVi[id].desc, meta[id].desc, `VI tooltip desc should differ from EN for #${id}`);
  }
  const demoKeys = Array.from(
    capturedMarkup.matchAll(/class="agy-mascot-demo-btn"[^>]*data-demo="([^"]+)"/g),
    ([, demo]) => `demo:${demo}`
  );
  assert.equal(demoKeys.length, 6);
  for (const key of demoKeys) {
    assert.ok(meta[key] && meta[key].desc.length >= 15, `missing demo meta for ${key}`);
    assert.equal(vietnameseDiacriticRe.test(`${meta[key].title} ${meta[key].badge} ${meta[key].desc} ${meta[key].hint || ''}`), false, `expected English-only tooltip text for ${key}`);
    assert.ok(metaVi[key] && metaVi[key].desc.length >= 15 && metaVi[key].desc !== meta[key].desc, `missing VI demo meta for ${key}`);
  }
});

test('Studio search supports EN/VI diacritic-insensitive queries, highlights matches, auto-scrolls, and cycles results', () => {
  const prepared = source
    .replace('/*__THEMES_PLACEHOLDER__*/{}', JSON.stringify({
      'Itachi Blood Moon': { concept: 'Crimson shinobi sky', primary: '#ef4444' },
      'Nord Aurora': { concept: 'Arctic cyan waves', primary: '#38bdf8' },
    }))
    .replace(
      '  window.__ANTIGRAVITY_APPLY_CUSTOM_THEME__ = applyTheme;',
      '  return { getStudioSettingMeta, normalizeStudioSearch, matchStudioSetting, setupStudioInteractive, positionStudioTooltip, showStudioTooltip, hideStudioTooltip, removeCustomTheme };'
    );

  function makeClassList() {
    const set = new Set();
    return {
      add: (c) => set.add(c),
      remove: (c) => set.delete(c),
      contains: (c) => set.has(c),
      toArray: () => Array.from(set),
    };
  }
  function makeEl(tag, id = '', opts = {}) {
    const attrs = new Map();
    if (opts.title) attrs.set('title', opts.title);
    const listeners = new Map();
    const children = [];
    const el = {
      tagName: tag.toUpperCase(),
      id,
      type: opts.type || '',
      hidden: Boolean(opts.hidden),
      isConnected: true,
      style: Object.assign({}, opts.style),
      dataset: Object.assign({}, opts.dataset),
      classList: makeClassList(),
      textContent: opts.textContent || '',
      options: opts.options || [],
      parentElement: null,
      children,
      offsetWidth: opts.offsetWidth || 0,
      offsetHeight: opts.offsetHeight || 0,
      scrollTop: 0,
      scrollHeight: opts.scrollHeight || 0,
      clientHeight: opts.clientHeight || 0,
      scrollCalls: [],
      scrollTo(arg) {
        this.scrollCalls.push(arg);
        if (typeof arg?.top === 'number') this.scrollTop = arg.top;
      },
      getBoundingClientRect: () => opts.rect || { left: 100, top: 200, right: 240, bottom: 224, width: 140, height: 24 },
      appendChild(child) {
        child.parentElement = this;
        children.push(child);
        return child;
      },
      setAttribute(k, v) {
        attrs.set(k, String(v));
        if (k === 'data-agy-studio-key') this.dataset.agyStudioKey = String(v);
      },
      getAttribute: (k) => (attrs.has(k) ? attrs.get(k) : null),
      hasAttribute: (k) => attrs.has(k),
      removeAttribute(k) { attrs.delete(k); },
      closest(sel) {
        let cur = this;
        while (cur) {
          if (sel === 'label' && cur.tagName === 'LABEL') return cur;
          if (sel === '[data-agy-studio-key]' && (cur.dataset.agyStudioKey || cur.getAttribute('data-agy-studio-key'))) return cur;
          cur = cur.parentElement;
        }
        return null;
      },
      querySelector(sel) {
        if (!sel.startsWith('#')) return null;
        const targetId = sel.slice(1);
        const stack = [...children];
        while (stack.length) {
          const node = stack.shift();
          if (node.id === targetId) return node;
          if (node.children?.length) stack.push(...node.children);
        }
        return null;
      },
      addEventListener(type, fn) {
        if (!listeners.has(type)) listeners.set(type, []);
        listeners.get(type).push(fn);
      },
      dispatch(type, event = {}) {
        const list = listeners.get(type) || [];
        for (const fn of list) fn(Object.assign({ target: this, relatedTarget: null }, event));
      },
      remove() {
        this.isConnected = false;
        if (this.parentElement) {
          const idx = this.parentElement.children.indexOf(this);
          if (idx >= 0) this.parentElement.children.splice(idx, 1);
        }
      },
    };
    return el;
  }

  const backdrop = makeEl('div', 'agy-custom-theme-modal-backdrop', { style: { display: 'flex' } });
  const dialog = makeEl('div', 'agy-custom-theme-modal-dialog', {
    rect: { left: 100, top: 50, right: 980, bottom: 750, width: 880, height: 700 },
  });
  const searchWrap = makeEl('div', 'agy-studio-search-wrap');
  const searchInput = makeEl('input', 'agy-studio-search-input');
  const searchKbd = makeEl('kbd', 'agy-studio-search-kbd');
  const searchNav = makeEl('div', 'agy-studio-search-nav');
  const searchCount = makeEl('span', 'agy-studio-search-count');
  const searchPrev = makeEl('button', 'agy-studio-search-prev');
  const searchNext = makeEl('button', 'agy-studio-search-next');
  searchNav.appendChild(searchCount);
  searchNav.appendChild(searchPrev);
  searchNav.appendChild(searchNext);
  searchWrap.appendChild(searchInput);
  searchWrap.appendChild(searchKbd);
  searchWrap.appendChild(searchNav);
  dialog.appendChild(searchWrap);
  backdrop.appendChild(dialog);

  const scrollEl = makeEl('div', 'agy-theme-scroll-container', {
    scrollHeight: 2400,
    clientHeight: 600,
    rect: { left: 120, top: 110, right: 960, bottom: 710, width: 840, height: 600 },
  });

  const makeLabeled = (id, text, top, opts = {}) => {
    const label = makeEl('label', '', {
      textContent: text,
      title: opts.title,
      rect: { left: 150, top, right: 310, bottom: top + 24, width: 160, height: 24 },
    });
    const input = makeEl(opts.tag || 'input', id, { type: opts.type || 'checkbox', options: opts.options });
    label.appendChild(input);
    scrollEl.appendChild(label);
    return { label, input };
  };

  const compactSb = makeLabeled('agy-compact-sb-toggle', 'Compact Sidebar', 180, { title: 'Legacy native title' });
  const aiCard = makeLabeled('agy-ai-card-toggle', 'AI Card', 220);
  const blur = makeLabeled('agy-blur-slider', 'Blur', 260, { type: 'range' });
  const upload = makeLabeled('agy-wp-upload', 'Custom Image', 300, { type: 'file' });
  const hiddenRestore = makeEl('button', 'agy-restore-preset-images', {
    textContent: 'Restore Preset Images',
    hidden: true,
    rect: { left: 150, top: 340, right: 290, bottom: 364, width: 140, height: 24 },
  });
  scrollEl.appendChild(hiddenRestore);
  const workingBeam = makeLabeled('agy-pt-beam', 'Working Beam', 920);
  const sidebarBeam = makeLabeled('agy-pt-sb-beam', 'Sidebar Beam', 960);
  const batt = makeLabeled('agy-ch-batt', 'Battery Saver', 680);
  const draft = makeLabeled('agy-ch-drafts', 'Draft Persistence', 720);
  const quotaSync = makeLabeled('agy-quota-sync-select', 'Quota Sync', 140, { tag: 'select' });
  const p2d = makeLabeled('agy-ch-p2d', '2D Model Picker', 640);
  const presetCard = makeEl('div', '', {
    dataset: { name: 'Itachi Blood Moon' },
    rect: { left: 150, top: 1500, right: 520, bottom: 1620, width: 370, height: 120 },
  });
  scrollEl.appendChild(presetCard);

  const byId = new Map([
    ['agy-theme-scroll-container', scrollEl],
    ['agy-compact-sb-toggle', compactSb.input],
    ['agy-ai-card-toggle', aiCard.input],
    ['agy-blur-slider', blur.input],
    ['agy-wp-upload', upload.input],
    ['agy-restore-preset-images', hiddenRestore],
    ['agy-pt-beam', workingBeam.input],
    ['agy-pt-sb-beam', sidebarBeam.input],
    ['agy-ch-batt', batt.input],
    ['agy-ch-drafts', draft.input],
    ['agy-quota-sync-select', quotaSync.input],
    ['agy-ch-p2d', p2d.input],
  ]);
  const container = {
    querySelector: (sel) => byId.get(sel.slice(1)) || null,
    querySelectorAll: (sel) => (sel === '.agy-preset-card' ? [presetCard] : []),
  };

  const style = { remove() {} };
  const window = {
    electronNative: {},
    innerWidth: 1280,
    innerHeight: 800,
    __AGY_SCROLL_AC__: new AbortController(),
    matchMedia: () => ({ matches: false }),
  };
  const localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
  const document = {
    getElementById(id) {
      if (id === 'antigravity-custom-theme-active') return style;
      if (id === 'agy-custom-theme-modal-backdrop') return backdrop;
      return backdrop.querySelector('#' + id);
    },
    querySelector: () => null,
    querySelectorAll: () => [],
    createElement: (tag) => makeEl(tag, '', { offsetWidth: 260, offsetHeight: 84 }),
    head: { appendChild() {} },
  };
  const timers = [];
  const api = vm.runInNewContext(`${studioPrelude}${prepared}`, {
    agyInitialConfig: {}, window, localStorage, document, URL, Blob, AbortController,
    setTimeout: (fn) => { timers.push(fn); return timers.length; },
    clearTimeout: (id) => { if (id > 0) timers[id - 1] = null; },
  });

  // 1) Diacritic-insensitive normalization
  assert.equal(api.normalizeStudioSearch('Làm mờ kính / Độ đậm'), 'lam mo kinh do dam');

  const ctrl = api.setupStudioInteractive(container);
  assert.ok(ctrl);
  // Native title stripped so duplicate browser tooltips cannot appear
  assert.equal(compactSb.label.getAttribute('title'), null);

  const keysOf = (hits) => Array.from(hits, (h) => h.key);

  // 2) Multi-match search highlights all matches, focuses first, and auto-scrolls scrollEl
  const beamHits = ctrl.applySearch('beam', { scroll: true });
  assert.deepEqual(keysOf(beamHits), ['agy-pt-beam', 'agy-pt-sb-beam']);
  assert.equal(scrollEl.dataset.agySearching, '1');
  assert.equal(workingBeam.label.classList.contains('agy-studio-match'), true);
  assert.equal(workingBeam.label.classList.contains('agy-studio-match-active'), true);
  assert.equal(sidebarBeam.label.classList.contains('agy-studio-match'), true);
  assert.equal(sidebarBeam.label.classList.contains('agy-studio-match-active'), false);
  assert.equal(searchCount.textContent, '1/2');
  assert.equal(searchPrev.disabled, false);
  assert.equal(searchNext.disabled, false);
  assert.equal(scrollEl.scrollCalls.length, 1);
  assert.equal(scrollEl.scrollCalls[0].behavior, 'smooth');
  assert.ok(scrollEl.scrollCalls[0].top > 400, `expected smooth scroll down toward y=920, got ${scrollEl.scrollCalls[0].top}`);

  // 3) Cycling next/prev wraps around and updates active highlight & counter
  ctrl.stepSearch(1);
  assert.equal(searchCount.textContent, '2/2');
  assert.equal(sidebarBeam.label.classList.contains('agy-studio-match-active'), true);
  assert.equal(workingBeam.label.classList.contains('agy-studio-match-active'), false);
  ctrl.stepSearch(1);
  assert.equal(searchCount.textContent, '1/2');
  assert.equal(workingBeam.label.classList.contains('agy-studio-match-active'), true);

  // 4) Short token 'ai' matches AI Card but NOT Custom Image ('tai anh')
  const aiHits = ctrl.applySearch('ai', { scroll: false });
  assert.deepEqual(keysOf(aiHits), ['agy-ai-card-toggle']);

  // 5) English description & Vietnamese keyword queries (accented and unaccented)
  assert.deepEqual(keysOf(ctrl.applySearch('frosted glass', { scroll: false })), ['agy-blur-slider']);
  assert.deepEqual(keysOf(ctrl.applySearch('làm mờ', { scroll: false })), ['agy-blur-slider']);
  assert.deepEqual(keysOf(ctrl.applySearch('lam mo', { scroll: false })), ['agy-blur-slider']);
  assert.deepEqual(keysOf(ctrl.applySearch('làm mới', { scroll: false })), ['agy-quota-sync-select']);
  assert.deepEqual(keysOf(ctrl.applySearch('tiet kiem pin', { scroll: false })), ['agy-ch-batt']);
  assert.deepEqual(keysOf(ctrl.applySearch('tiết kiệm pin', { scroll: false })), ['agy-ch-batt']);
  assert.deepEqual(keysOf(ctrl.applySearch('bản nháp', { scroll: false })), ['agy-ch-drafts']);

  // 6) Preset cards are searchable by name and concept, with English tooltip copy
  const presetHits = ctrl.applySearch('itachi', { scroll: false });
  assert.deepEqual(keysOf(presetHits), ['preset:Itachi Blood Moon']);
  assert.match(presetHits[0].meta.desc, /Applies the complete wallpaper backdrop/);

  // 7) Hidden controls are excluded from results & empty state shows '0 found'
  assert.equal(ctrl.applySearch('restore preset', { scroll: false }).length, 0);
  assert.equal(searchWrap.dataset.agyEmpty, '1');
  assert.equal(searchCount.textContent, '0 found');

  // 8) Clearing search cleans all highlights and dimming flag
  ctrl.applySearch('', { scroll: false });
  assert.equal(scrollEl.dataset.agySearching, undefined);
  assert.equal(workingBeam.label.classList.contains('agy-studio-match'), false);
  assert.equal(searchNav.style.display, 'none');
  assert.equal(searchKbd.style.display, '');

  // 9) Hovering a setting shows custom floating tooltip with title, badge, desc, hint & aria-describedby
  scrollEl.dispatch('mouseover', { target: blur.input });
  const pendingShow = timers.findLast((fn) => typeof fn === 'function');
  assert.ok(pendingShow, 'expected delayed hover intent timer');
  pendingShow();
  const tip = backdrop.querySelector('#agy-studio-tooltip');
  assert.ok(tip, 'tooltip element should be mounted inside modal backdrop');
  assert.equal(tip.dataset.visible, '1');
  assert.equal(tip.querySelector('#agy-studio-tooltip-title').textContent, 'Blur');
  assert.equal(tip.querySelector('#agy-studio-tooltip-badge').textContent, 'Wallpaper');
  assert.match(tip.querySelector('#agy-studio-tooltip-desc').textContent, /pre-baked frosted glass blur radius/i);
  assert.equal(tip.querySelector('#agy-studio-tooltip-hint').textContent, 'Range: 0px – 16px · Default: 3px');
  assert.equal(blur.label.getAttribute('aria-describedby'), 'agy-studio-tooltip');
  assert.equal(tip.dataset.placement, 'top');

  // 10) Positioning flips below when anchor is near top of dialog & clamps near right edge
  const topRightAnchor = makeEl('label', '', {
    rect: { left: 900, top: 64, right: 970, bottom: 88, width: 70, height: 24 },
  });
  api.positionStudioTooltip(tip, topRightAnchor, dialog);
  assert.equal(tip.dataset.placement, 'bottom');
  assert.ok(parseInt(tip.style.left, 10) + 260 <= 972, `expected tooltip clamped inside dialog right edge, left=${tip.style.left}`);

  // 11) Clicking a <select> or scrolling immediately hides tooltip and clears aria-describedby
  scrollEl.dispatch('pointerdown', { target: quotaSync.input });
  assert.equal(tip.dataset.visible, '0');
  assert.equal(blur.label.getAttribute('aria-describedby'), null);

  // 12) Show immediately, verify scroll hides, verify removeCustomTheme cleans up without error
  api.showStudioTooltip(aiCard.label, api.getStudioSettingMeta()['agy-ai-card-toggle'], backdrop, true);
  assert.equal(tip.dataset.visible, '1');
  scrollEl.dispatch('scroll');
  assert.equal(tip.dataset.visible, '0');
  api.removeCustomTheme({ hotReload: true });
  assert.equal(backdrop.isConnected, false);

  // 13) Search input suppresses host :focus-visible outline so only outer #agy-studio-search-wrap ring shows
  assert.match(source, /<input id="agy-studio-search-input" class="no-focus-ring"/);
  assert.match(
    source,
    /#agy-studio-search-input:focus,\s*#agy-studio-search-input:focus-visible\s*\{[^}]*outline:\s*none\s*!important;[^}]*box-shadow:\s*none\s*!important;/
  );
  assert.match(source, /#agy-studio-search-wrap:focus-within\s*\{[\s\S]*?border-color:[\s\S]*?box-shadow:\s*0 0 0 2px/);
});

test('language config validates en/vi, propagates __AGY_LANG__, and switches Studio UI while keeping technical terms', () => {
  const ui = renderer();
  assert.equal(ui.getState().language, 'en');
  assert.throws(() => ui.applyTheme({ language: 'ja' }), /language/);

  let markup = '';
  const capturePanel = {
    set innerHTML(html) { markup = html; },
    querySelector: (sel) => (sel === '#agy-theme-scroll-container' ? null : { style: {}, addEventListener() {}, focus() {}, options: [] }),
    querySelectorAll: () => [],
  };

  ui.renderThemePanels(capturePanel);
  assert.match(markup, /Wallpaper, Pre-Baked Blur & Config/);
  assert.match(markup, /Export JSON/);
  assert.match(markup, /Battery Saver/);

  ui.applyTheme({ language: 'vi' });
  assert.equal(ui.getState().language, 'vi');
  assert.equal(ui.window.__AGY_LANG__, 'vi');
  assert.equal(typeof ui.window.__AGY_TR__, 'function');
  assert.equal(ui.window.__AGY_TR__('Hello', 'Xin chào'), 'Xin chào');
  assert.equal(ui.window.__AGY_TR__('Hello', 'Xin chào', 'en'), 'Hello');
  ui.renderThemePanels(capturePanel);
  assert.match(markup, /Wallpaper, Pre-Baked Blur & Cấu hình/);
  assert.match(markup, /Xuất JSON/);
  assert.match(markup, /Tiết kiệm pin/);
  // Technical / specialized terms stay in English
  assert.match(markup, /Pixel Companions/);
  assert.match(markup, /Working Beam/);
  assert.match(markup, /Quota Halo/);
  assert.match(markup, /Strict Focus Guard/);
  assert.match(markup, /Custom CSS Hot-Reload/);
});

test('telemetry_bar displays per-turn total tokens, resets to 0 on new turn, and resets proxy cursor on chat switch', async () => {
  const barSrc = fs.readFileSync(path.join(__dirname, '..', 'engine', 'channels', 'telemetry_bar.js'), 'utf8');
  const proxySrc = fs.readFileSync(path.join(__dirname, '..', 'engine', 'channels', 'telemetry_proxy.js'), 'utf8');

  // Verify proxy lastStepSig tracks cacheReadTokens and cacheWriteTokens and allows hot-reload upgrade
  assert.match(proxySrc, /cacheReadTokens.*cacheWriteTokens.*outputTokens/);
  const proxyRoot = { __AGY_LS_PROXY__: Object.assign(() => 'stale', { _agyLsProxy: 1 }) };
  vm.runInNewContext(proxySrc, { window: proxyRoot, WeakRef });
  assert.notEqual(proxyRoot.__AGY_LS_PROXY__(), 'stale', 'hot-reload should replace prior telemetry_proxy closure');
  assert.equal(proxyRoot.__AGY_LS_PROXY__._agyLsProxy, 1);
  const legacyProxyRoot = { __AGY_LS_PROXY__: async function invoke(method) { if (!ALLOWED.has(method)) return { ok: false, error: 'disallowed_method' }; } };
  vm.runInNewContext(proxySrc, { window: legacyProxyRoot, WeakRef });
  assert.equal(legacyProxyRoot.__AGY_LS_PROXY__._agyLsProxy, 1, 'untagged legacy proxy should also hot-upgrade');
  const customMock = () => 'mock';
  const customRoot = { __AGY_LS_PROXY__: customMock };
  vm.runInNewContext(proxySrc, { window: customRoot, WeakRef });
  assert.equal(customRoot.__AGY_LS_PROXY__, customMock, 'non-proxy test mocks must remain untouched');

  function makeNode(tag) {
    const attrs = new Map();
    const node = {
      tagName: String(tag || 'DIV').toUpperCase(),
      className: '',
      children: [],
      parentNode: null,
      isConnected: true,
      textContent: '',
      title: '',
      style: { setProperty() {}, cssText: '' },
      get lastElementChild() { return this.children[this.children.length - 1] || null; },
      setAttribute(k, v) { attrs.set(k, String(v)); },
      getAttribute(k) { return attrs.has(k) ? attrs.get(k) : null; },
      removeAttribute(k) { attrs.delete(k); },
      hasAttribute(k) { return attrs.has(k); },
      appendChild(c) { c.parentNode = this; this.children.push(c); return c; },
      append(...items) { items.forEach((it) => this.appendChild(it)); },
      insertBefore(c, ref) {
        c.parentNode = this;
        const i = this.children.indexOf(ref);
        if (i >= 0) this.children.splice(i, 0, c);
        else this.children.push(c);
        return c;
      },
      remove() {
        if (!this.parentNode) return;
        const i = this.parentNode.children.indexOf(this);
        if (i >= 0) this.parentNode.children.splice(i, 1);
        this.parentNode = null;
      },
      addEventListener() {},
      closest: () => null,
      querySelector: () => null,
      attachShadow() {
        const sr = makeNode('SHADOW');
        sr.host = node;
        node.shadowRoot = sr;
        return sr;
      },
    };
    return node;
  }

  let activeCid = '11111111-1111-1111-1111-111111111111';
  let isStreaming = false;
  const proxyCalls = [];
  const emitted = [];
  const snapshots = [
    {
      ok: true,
      sig: 'sig-turn1',
      connection: 'renderer-proxy',
      groups: [],
      speed: {
        rounds: 1,
        windowTps: 210.5,
        totalTokens: 1_420_000,
        turnTokens: 1_420_000,
        currentTurn: {
          turnIndex: 1,
          requests: 3,
          inputTokens: 1_408_000,
          outputTokens: 12_000,
          uncachedTokens: 18_000,
          cachedTokens: 1_390_000,
          cacheWriteTokens: 0,
          totalTokens: 1_420_000,
        },
        cache: { latestHitRate: 0.98 },
        context: { usedPct: 64, usedTokens: 640_000, maxTokens: 1_000_000 },
      },
    },
    {
      ok: true,
      sig: 'sig-turn2-start',
      connection: 'renderer-proxy',
      groups: [],
      speed: {
        rounds: 2,
        windowTps: 210.5,
        totalTokens: 1_420_000,
        turnTokens: 0,
        currentTurn: {
          turnIndex: 2,
          requests: 0,
          inputTokens: 0,
          outputTokens: 0,
          uncachedTokens: 0,
          cachedTokens: 0,
          cacheWriteTokens: 0,
          totalTokens: 0,
        },
        cache: { latestHitRate: 0.98 },
        context: { usedPct: 64, usedTokens: 640_000, maxTokens: 1_000_000 },
      },
    },
    {
      ok: true,
      sig: 'sig-chat2',
      connection: 'renderer-proxy',
      groups: [],
      speed: {
        rounds: 1,
        windowTps: 180.0,
        totalTokens: 85_000,
        turnTokens: 85_000,
        currentTurn: {
          turnIndex: 1,
          requests: 1,
          inputTokens: 84_200,
          outputTokens: 800,
          uncachedTokens: 4_200,
          cachedTokens: 80_000,
          cacheWriteTokens: 0,
          totalTokens: 85_000,
        },
        cache: { latestHitRate: 0.95 },
        context: { usedPct: 8, usedTokens: 84_200, maxTokens: 1_000_000 },
      },
    },
  ];
  let snapIdx = 0;

  const body = makeNode('BODY');
  const footer = makeNode('DIV');
  footer.closest = (sel) => (sel === '[data-cascade-id]' ? { getAttribute: () => activeCid } : null);

  let timers = [];
  let nextId = 1;
  let factory = null;

  const win = {
    innerWidth: 1280,
    innerHeight: 800,
    __AGY_CHANNELS__: { register(id, f) { if (id === 'telemetryBar') factory = f; } },
    __AGY_LS_PROXY__: async (method, params) => {
      if (method === 'GetCascadeTrajectory') {
        proxyCalls.push({ ...params });
        return { ok: true, data: { numTotalSteps: 10 + proxyCalls.length, lastStepSig: `step-${proxyCalls.length}`, trajectory: {} } };
      }
      return { ok: true, data: {} };
    },
    __AGY_RPC_CALL__: async () => snapshots[snapIdx++] || snapshots[snapshots.length - 1],
    addEventListener() {},
    removeEventListener() {},
    dispatchEvent(ev) { emitted.push(ev); },
  };

  vm.runInNewContext(barSrc, {
    window: win,
    CustomEvent: function CustomEvent(type, init) { this.type = type; this.detail = init?.detail; },
    document: {
      hidden: false,
      body,
      documentElement: { clientWidth: 1280, clientHeight: 800, setAttribute() {}, removeAttribute() {} },
      createElement: (tag) => makeNode(tag),
      querySelector: (sel) => (isStreaming && sel.includes('cancel') ? { hidden: false, style: {} } : null),
      querySelectorAll: (sel) => (sel.includes('composer-footer') ? [footer] : []),
      addEventListener() {},
    },
    localStorage: { getItem: () => null },
    AbortController,
    setTimeout(fn, ms) {
      const id = nextId++;
      timers.push({ id, fn, ms, cleared: false });
      return id;
    },
    clearTimeout(id) {
      const t = timers.find((x) => x.id === id);
      if (t) t.cleared = true;
    },
  });

  const ctrl = factory();
  const barHost = footer.children[0];
  const bar = barHost.shadowRoot.children.find((c) => c.className === 'bar');
  const tokChip = bar.children.find((c) => c.className === 'chip chip-tok');
  assert.ok(tokChip, 'expected inline .chip-tok in telemetry bar');
  const tokVal = tokChip.children[0];
  assert.equal(tokVal.textContent, '—');

  const drainMicrotasks = async () => {
    for (let i = 0; i < 4; i++) await new Promise((r) => setImmediate(r));
  };
  const flushPoll = async () => {
    const next = timers.find((t) => !t.cleared);
    assert.ok(next, 'expected scheduled poll timer');
    next.cleared = true;
    next.fn();
    await drainMicrotasks();
  };

  // Poll 1: Turn 1 has 1.42M tokens
  await flushPoll();
  assert.equal(tokVal.textContent, '1.42M');
  assert.match(tokChip.title, /Turn #1/);
  assert.equal(emitted[emitted.length - 1].detail.turnTokens, 1_420_000);

  // Switching language updates tokChip.title immediately even while idle and popover closed
  ctrl.applyConfig({ language: 'vi' });
  assert.match(tokChip.title, /Lượt #1/);
  ctrl.applyConfig({ language: 'en' });
  assert.match(tokChip.title, /Turn #1/);

  // User starts Turn 2 (Stop button appears) -> _reconcile schedules immediate 80ms poll
  timers.forEach((t) => { t.cleared = true; });
  isStreaming = true;
  ctrl._reconcile();
  const wake = timers.find((t) => !t.cleared);
  assert.ok(wake && wake.ms === 80, 'expected immediate 80ms poll when streaming flips true');
  wake.cleared = true;
  wake.fn();
  await drainMicrotasks();
  assert.equal(tokVal.textContent, '0');
  assert.equal(emitted[emitted.length - 1].detail.turnTokens, 0);
  assert.equal(proxyCalls[1].lastStepCount, 11);

  // Switch to another conversation on reused footer -> resets lastStepCount/lastStepSig cursor
  activeCid = '22222222-2222-2222-2222-222222222222';
  await flushPoll();
  assert.equal(proxyCalls[2].cascadeId, activeCid);
  assert.equal(proxyCalls[2].lastStepCount, -1);
  assert.equal(proxyCalls[2].lastStepSig, '');
  assert.equal(tokVal.textContent, '85K');

  ctrl.dispose();
});

test('sidebar quota card mounts above horizontal settings row in vertical footer', () => {
  const ui = renderer();
  let mountedCard = null;
  const footerInsertCalls = [];
  const rowInsertCalls = [];

  const footerCol = {
    className: 'flex flex-col gap-px pt-2 px-2',
    children: [],
    parentElement: { className: 'h-full w-full flex flex-col pb-2 bg-sidebar' },
    insertBefore(el, ref) {
      footerInsertCalls.push({ el, ref });
      el.parentElement = footerCol;
      const idx = footerCol.children.indexOf(ref);
      if (idx >= 0) footerCol.children.splice(idx, 0, el);
      else footerCol.children.push(el);
      mountedCard = el;
    },
  };
  const settingsRow = {
    className: 'flex items-center min-w-0',
    parentElement: footerCol,
    children: [],
    insertBefore(el, ref) {
      rowInsertCalls.push({ el, ref });
      el.parentElement = settingsRow;
      settingsRow.children.push(el);
    },
  };
  const settingsBtn = {
    parentElement: settingsRow,
    textContent: 'Settings',
  };
  settingsRow.children.push(settingsBtn);
  footerCol.children.push(settingsRow);

  const sidebar = {
    querySelector: (sel) => sel === '[data-testid="settings-button"]' ? settingsBtn : null,
    querySelectorAll: () => [],
  };
  ui.document.querySelector = (sel) => sel === '[data-testid="sidebar-split"] > :first-child' ? sidebar : null;
  ui.document.getElementById = (id) => id === 'agy-quota-sidebar-card' ? mountedCard : null;
  ui.document.createElement = () => ({
    style: {},
    dataset: {},
    innerHTML: '',
    querySelector: () => null,
    remove() { mountedCard = null; },
  });

  const now = 1_764_500_000_000;
  assert.equal(ui.window.__ANTIGRAVITY_RECEIVE_QUOTA__({
    syncedAt: now,
    plan: 'Pro',
    groups: [{ fullLabel: 'Gemini Models', fiveHour: { pct: 92, refreshAt: now + 3_600_000 }, weekly: { pct: 98, refreshAt: null } }],
  }), true);

  assert.equal(rowInsertCalls.length, 0, 'must not mount inside horizontal flex row');
  assert.equal(footerInsertCalls.length, 1, 'should mount inside vertical flex-col footer');
  assert.equal(footerInsertCalls[0].ref, settingsRow, 'should insert directly before horizontal settings row');
  assert.equal(footerCol.children[0], mountedCard);
  assert.equal(footerCol.children[1], settingsRow);
});

test('custom conversation width validates 30-100%, scopes CSS off side panels, and resets cleanly in Studio', () => {
  const ui = renderer();
  const byId = new Map();
  const origGetById = ui.document.getElementById;
  ui.document.getElementById = (id) => byId.get(id) ?? origGetById(id);
  ui.document.createElement = (tag) => {
    const el = {
      tagName: tag.toUpperCase(),
      id: '',
      textContent: '',
      style: {},
      setAttribute() {},
      remove() { if (el.id) byId.delete(el.id); },
    };
    return el;
  };
  ui.document.head.appendChild = (el) => { if (el.id) byId.set(el.id, el); };

  ui.renderThemePanels(ui.panel);
  assert.equal(ui.getState().convWidthEnabled, false);
  assert.equal(ui.getState().convWidth, 75);
  ui.applyTheme({});
  assert.equal(byId.get('antigravity-custom-theme-extras'), undefined);

  for (const pct of [30, 68, 100]) {
    ui.applyTheme({ convWidthEnabled: true, convWidth: pct });
    const css = byId.get('antigravity-custom-theme-extras')?.textContent || '';
    assert.ok(css.includes(`[style*="--max-conversation-width"] { max-width: ${pct}% !important; }`));
    assert.ok(css.includes('[data-side-panel-body="true"] [style*="--max-conversation-width"]'));
    assert.ok(css.includes('[data-side-panel-composer] [style*="--max-conversation-width"]'));
    assert.ok(css.includes('max(30vw, var(--max-conversation-width, 48rem)) !important'));
    assert.ok(!css.includes(':has('));
    assert.ok(!css.includes('backdrop-filter'));
  }

  for (const bad of [{ convWidth: 0 }, { convWidth: 29 }, { convWidth: 101 }, { convWidth: 60.5 }, { convWidth: '60' }, { convWidthEnabled: 'true' }]) {
    assert.throws(() => ui.applyTheme(bad));
  }

  // Disabling preserves saved percentage and clears override CSS
  ui.applyTheme({ convWidthEnabled: true, convWidth: 64 });
  ui.applyTheme({ convWidthEnabled: false });
  assert.equal(ui.getState().convWidthEnabled, false);
  assert.equal(ui.getState().convWidth, 64);
  assert.equal(byId.get('antigravity-custom-theme-extras'), undefined);

  // Dragging Studio range auto-enables custom width and clamps to [30, 100]
  const slider = ui.panel.querySelector('#agy-conv-width');
  const chk = ui.panel.querySelector('#agy-conv-width-en');
  slider.value = '84';
  slider.fire('input');
  assert.equal(ui.getState().convWidthEnabled, true);
  assert.equal(ui.getState().convWidth, 84);
  assert.equal(chk.checked, true);

  ui.panel.querySelector('#agy-reset-btn').fire('click');
  assert.equal(ui.getState().convWidthEnabled, false);
  assert.equal(ui.getState().convWidth, 75);
  assert.equal(ui.window.__AGY_STUDIO_META__.getMeta('en')['agy-conv-width'].title, 'Chat Width (%)');
  assert.equal(ui.window.__AGY_STUDIO_META__.getMeta('vi')['agy-conv-width-en'].title, 'Chiều rộng chat tùy chỉnh');
});

test('native Conversation width settings row coexists side-by-side and yields when a native preset is picked', () => {
  const ui = renderer();
  const makeNode = (tag, opts = {}) => {
    const attrs = new Map(Object.entries(opts.attrs || {}));
    const listeners = new Map();
    const node = {
      tagName: tag.toUpperCase(),
      id: opts.id || '',
      className: opts.className || '',
      textContent: opts.textContent || '',
      value: opts.value || '',
      style: {},
      dataset: {},
      children: [],
      parentElement: null,
      get nextSibling() {
        if (!node.parentElement) return null;
        const idx = node.parentElement.children.indexOf(node);
        return idx >= 0 ? (node.parentElement.children[idx + 1] || null) : null;
      },
      appendChild(child) {
        child.parentElement = node;
        node.children.push(child);
        return child;
      },
      insertBefore(child, ref) {
        child.parentElement = node;
        const idx = ref ? node.children.indexOf(ref) : -1;
        if (idx >= 0) node.children.splice(idx, 0, child);
        else node.children.push(child);
        return child;
      },
      remove() {
        if (!node.parentElement) return;
        const idx = node.parentElement.children.indexOf(node);
        if (idx >= 0) node.parentElement.children.splice(idx, 1);
        node.parentElement = null;
      },
      getAttribute(name) { return attrs.has(name) ? attrs.get(name) : null; },
      setAttribute(name, val) { attrs.set(name, String(val)); },
      removeAttribute(name) { attrs.delete(name); },
      contains(target) {
        if (target === node) return true;
        return node.children.some((c) => c.contains(target));
      },
      closest(sel) {
        let cur = node;
        while (cur) {
          if (sel.includes('button') && cur.tagName === 'BUTTON') return cur;
          cur = cur.parentElement;
        }
        return null;
      },
      querySelector(sel) {
        if (sel.startsWith('#')) {
          const targetId = sel.slice(1);
          const stack = [...node.children];
          while (stack.length) {
            const cur = stack.shift();
            if (cur.id === targetId) return cur;
            stack.push(...cur.children);
          }
        }
        return null;
      },
      querySelectorAll(sel) {
        const out = [];
        const walk = (cur) => {
          for (const ch of cur.children) {
            const matchesGroup = sel.includes('toggle-group') && ch.getAttribute('data-slot') === 'toggle-group';
            const matchesBtn = sel.includes('button') && ch.tagName === 'BUTTON';
            const matchesBound = sel.includes('data-agy-conv-width-bound')
              && (ch.dataset.agyConvWidthBound !== undefined || ch.getAttribute('data-agy-conv-width-paused') === '1');
            if (matchesGroup || matchesBtn || matchesBound) out.push(ch);
            walk(ch);
          }
        };
        walk(node);
        return out;
      },
      addEventListener(type, fn) {
        const list = listeners.get(type) || [];
        list.push(fn);
        listeners.set(type, list);
      },
      dispatch(type, ev = {}) {
        for (const fn of listeners.get(type) || []) fn(ev);
      },
    };
    return node;
  };

  const modal = makeNode('div', { className: 'settings-modal-container' });
  const card = makeNode('div', { className: 'agy-card divide-y divide-border' });
  const artifactRow = makeNode('div', { className: 'py-2 px-3' });
  const artifactGroup = makeNode('div', { attrs: { 'data-slot': 'toggle-group', 'aria-label': 'Markdown artifact width' } });
  for (const label of ['Default', 'Wide', 'Fill']) artifactGroup.appendChild(makeNode('button', { textContent: label }));
  artifactRow.appendChild(artifactGroup);

  const convRow = makeNode('div', { className: 'py-2 px-3', textContent: 'Conversation width' });
  const convGroup = makeNode('div', { attrs: { 'data-slot': 'toggle-group', 'aria-label': 'Conversation width', title: 'Original tip' } });
  const buttons = {};
  for (const label of ['Narrow', 'Default', 'Wide', 'Fill']) {
    buttons[label] = makeNode('button', { textContent: label });
    convGroup.appendChild(buttons[label]);
  }
  convRow.appendChild(convGroup);
  const quotaRow = makeNode('div', { className: 'py-2 px-3', textContent: 'Context and quota indicator' });
  card.appendChild(convRow);
  card.appendChild(artifactRow);
  card.appendChild(quotaRow);
  modal.appendChild(card);

  ui.document.createElement = (tag) => makeNode(tag);
  ui.document.querySelector = (sel) => (sel === '.settings-modal-container' ? modal : null);
  ui.document.querySelectorAll = (sel) => modal.querySelectorAll(sel);
  ui.document.getElementById = (id) => (id === 'antigravity-custom-theme-active' ? ui.style : modal.querySelector(`#${id}`));

  ui.injectNativeConvWidthControl();
  const injected = modal.querySelector('#agy-native-conv-width-row');
  assert.ok(injected, 'should insert custom width sibling row');
  assert.equal(card.children[0], convRow);
  assert.equal(card.children[1], injected, 'should appear immediately beneath native Conversation width row');
  assert.equal(convGroup.getAttribute('data-agy-conv-width-paused'), null);
  assert.equal(artifactGroup.dataset.agyConvWidthBound, undefined);

  // Dragging native slider enables custom width and dims native toggle-group
  const rangeEl = injected.querySelector('#agy-native-conv-width-range');
  const toggleEl = injected.querySelector('#agy-native-conv-width-toggle');
  const valEl = injected.querySelector('#agy-native-conv-width-val');
  rangeEl.value = '88';
  rangeEl.dispatch('input', { target: rangeEl });
  assert.equal(ui.getState().convWidthEnabled, true);
  assert.equal(ui.getState().convWidth, 88);
  assert.equal(toggleEl.getAttribute('aria-checked'), 'true');
  assert.equal(valEl.textContent, '88%');
  assert.equal(convGroup.getAttribute('data-agy-conv-width-paused'), '1');

  // Clicking a native preset (even Wide again) disables override while keeping 88%
  convGroup.dispatch('click', { target: buttons.Wide });
  assert.equal(ui.getState().convWidthEnabled, false);
  assert.equal(ui.getState().convWidth, 88);
  assert.equal(toggleEl.getAttribute('aria-checked'), 'false');
  assert.equal(convGroup.getAttribute('data-agy-conv-width-paused'), null);
  assert.equal(convGroup.getAttribute('title'), 'Original tip');

  // Re-enabling switch restores 88%
  toggleEl.dispatch('click', { target: toggleEl });
  assert.equal(ui.getState().convWidthEnabled, true);
  assert.equal(ui.getState().convWidth, 88);

  // removeCustomTheme cleans up row and group markers
  ui.removeCustomTheme();
  assert.equal(modal.querySelector('#agy-native-conv-width-row'), null);
  assert.equal(convGroup.getAttribute('data-agy-conv-width-paused'), null);
  assert.equal(convGroup.dataset.agyConvWidthBound, undefined);
});

test('telemetry_proxy resolves core.cloudCodeService.retrieveUserQuotaSummary (boolean arg) and Redux modelQuotaApi fallback', async () => {
  const proxySrc = fs.readFileSync(path.join(__dirname, '..', 'engine', 'channels', 'telemetry_proxy.js'), 'utf8');

  // 1) Antigravity Desktop 2.0+: agentServiceProvider lacks retrieveUserQuotaSummary,
  //    while core.cloudCodeService provides it with a boolean `forceRefresh` signature.
  const ccCalls = [];
  const cloudCodeService = {
    loadCodeAssist: async () => ({}),
    retrieveUserQuotaSummary: async (forceRefresh) => {
      ccCalls.push(forceRefresh);
      return {
        response: {
          groups: [
            {
              displayName: 'Gemini Models',
              buckets: [
                {
                  bucketId: 'gemini-weekly',
                  displayName: 'Weekly Limit Remaining',
                  window: 'weekly',
                  remaining: { case: 'remainingFraction', value: 0.21 },
                  resetTime: { seconds: 1797166954n, nanos: 0 },
                },
                {
                  bucketId: 'gemini-5h',
                  displayName: 'Five Hour Limit Remaining',
                  window: '5h',
                  remaining: { case: 'remainingFraction', value: 0.89 },
                  resetTime: { seconds: 1796904742n, nanos: 0 },
                },
              ],
            },
          ],
        },
      };
    },
  };
  const lsOnly = {
    getCascadeTrajectory: async () => ({}),
    getUserStatus: async () => ({}),
  };
  const fiber1 = {
    memoizedProps: { value: { core: { cloudCodeService } } },
    child: { memoizedProps: { value: lsOnly }, child: null, sibling: null },
    sibling: null,
  };
  const rootEl1 = { __reactContainer$abc: fiber1 };
  const win1 = {};
  vm.runInNewContext(proxySrc, {
    window: win1,
    document: { getElementById: (id) => (id === 'root' ? rootEl1 : null), querySelector: () => null, body: null },
    WeakRef,
  });

  const qRes1 = await win1.__AGY_LS_PROXY__('RetrieveUserQuotaSummary', { forceRefresh: false });
  assert.equal(qRes1.ok, true);
  assert.deepEqual(ccCalls, [false], 'cloudCodeService must receive boolean false, not an object');
  assert.equal(qRes1.data.response.groups[0].buckets.length, 2);
  assert.equal(qRes1.data.response.groups[0].buckets[0].window, 'weekly');
  assert.equal(qRes1.data.response.groups[0].buckets[0].remainingFraction, 0.21);
  assert.equal(qRes1.data.response.groups[0].buckets[1].window, '5h');
  assert.equal(qRes1.data.response.groups[0].buckets[1].remainingFraction, 0.89);

  const qResForce = await win1.__AGY_LS_PROXY__('RetrieveUserQuotaSummary', { forceRefresh: true });
  assert.equal(qResForce.ok, true);
  assert.deepEqual(ccCalls, [false, true], 'forceRefresh:true must forward boolean true');

  // 2) Redux modelQuotaApi fallback when cloudCodeService is absent
  const reduxStore = {
    getState: () => ({
      modelQuotaApi: {
        queries: {
          all: {
            status: 'fulfilled',
            fulfilledTimeStamp: 1796887704330,
            data: {
              groups: [
                {
                  displayName: 'Gemini Models',
                  buckets: [
                    { bucketId: 'gemini-weekly', window: 'weekly', remaining: { case: 'remainingFraction', value: 0.20 } },
                    { bucketId: 'gemini-5h', window: '5h', remaining: { case: 'remainingFraction', value: 0.94 } },
                  ],
                },
              ],
            },
          },
        },
      },
    }),
  };
  const fiber2 = {
    memoizedProps: { store: reduxStore },
    child: null,
    sibling: null,
  };
  const rootEl2 = { __reactContainer$xyz: fiber2 };
  const win2 = {};
  vm.runInNewContext(proxySrc, {
    window: win2,
    document: { getElementById: (id) => (id === 'root' ? rootEl2 : null), querySelector: () => null, body: null },
    WeakRef,
  });

  const qResRedux = await win2.__AGY_LS_PROXY__('RetrieveUserQuotaSummary', {});
  assert.equal(qResRedux.ok, true);
  assert.equal(qResRedux.data.response.groups[0].buckets[0].remainingFraction, 0.20);
  assert.equal(qResRedux.data.response.groups[0].buckets[1].remainingFraction, 0.94);

  // 3) Legacy Connect-RPC LS client (has both getCascadeTrajectory & retrieveUserQuotaSummary) still receives object arg
  const legacyArgs = [];
  const legacyLs = {
    getCascadeTrajectory: async () => ({}),
    getUserStatus: async () => ({}),
    retrieveUserQuotaSummary: async (arg) => {
      legacyArgs.push(arg);
      return { response: { groups: [{ displayName: 'Gemini Models', buckets: [{ bucketId: '5h', remainingFraction: 0.75 }] }] } };
    },
  };
  const rootEl3 = { __reactContainer$leg: { memoizedProps: { value: legacyLs }, child: null, sibling: null } };
  const win3 = {};
  vm.runInNewContext(proxySrc, {
    window: win3,
    document: { getElementById: (id) => (id === 'root' ? rootEl3 : null), querySelector: () => null, body: null },
    WeakRef,
  });

  const qResLegacy = await win3.__AGY_LS_PROXY__('RetrieveUserQuotaSummary', { forceRefresh: true });
  assert.equal(qResLegacy.ok, true);
  assert.equal(legacyArgs.length, 1);
  assert.equal(legacyArgs[0]?.forceRefresh, true);
});

test('workbench syncs theme CSS vars to plugin://, https://127.0.0.1, and http://127.0.0.1 iframes', () => {
  const wbSrc = fs.readFileSync(path.join(__dirname, '..', 'engine', 'channels', 'workbench.js'), 'utf8');
  let factory = null;
  let scheduledScan = null;
  const queriedSelectors = [];
  const makeFrame = (src) => {
    const posted = [];
    return {
      src,
      posted,
      contentWindow: {
        postMessage(msg, targetOrigin) {
          posted.push({ msg, targetOrigin });
        },
      },
    };
  };
  const frames = [
    makeFrame('plugin://ext/view'),
    makeFrame('https://127.0.0.1:4021/panel'),
    makeFrame('http://127.0.0.1:63730/panel'),
    makeFrame('https://example.com/untrusted'),
  ];

  vm.runInNewContext(wbSrc, {
    window: { __AGY_CHANNELS__: { register(id, f) { if (id === 'workbench') factory = f; } } },
    document: {
      head: { appendChild() {} },
      body: {},
      documentElement: { appendChild() {} },
      getElementById: () => null,
      createElement: () => ({ setAttribute() {}, style: {}, remove() {} }),
      querySelector: () => null,
      querySelectorAll: (sel) => {
        queriedSelectors.push(sel);
        if (!sel.includes('iframe')) return [];
        const prefixes = Array.from(sel.matchAll(/iframe\[src\^="([^"]+)"\]/g), (m) => m[1]);
        return frames.filter((f) => prefixes.some((p) => f.src.startsWith(p)));
      },
      addEventListener() {},
    },
    getComputedStyle: () => ({
      getPropertyValue: (name) => (name === '--background' ? '#101218' : name === '--accent' ? '#38bdf8' : ''),
    }),
    AbortController,
    setTimeout: (fn) => { scheduledScan = fn; return 1; },
    clearTimeout() {},
  });

  const ctrl = factory();
  assert.equal(typeof scheduledScan, 'function');
  scheduledScan();

  const iframeSel = queriedSelectors.find((s) => s.includes('iframe'));
  assert.ok(iframeSel, 'expected workbench to query iframes');
  assert.ok(iframeSel.includes('iframe[src^="plugin://"]'));
  assert.ok(iframeSel.includes('iframe[src^="https://127.0.0.1"]'));
  assert.ok(iframeSel.includes('iframe[src^="http://127.0.0.1"]'));

  for (const frame of frames.slice(0, 3)) {
    assert.equal(frame.posted.length, 1, `expected theme vars posted to ${frame.src}`);
    assert.deepEqual(JSON.parse(JSON.stringify(frame.posted[0])), {
      msg: { type: 'agy-theme-vars', vars: { '--background': '#101218', '--accent': '#38bdf8' } },
      targetOrigin: '*',
    });
  }
  assert.equal(frames[3].posted.length, 0, 'unrelated origin iframe must not receive theme vars');
  ctrl.dispose();
});

test('video_wallpaper mounts behind app shell content without hijacking first-of-type', async () => {
  const vwpSrc = fs.readFileSync(path.join(__dirname, '..', 'engine', 'channels', 'video_wallpaper.js'), 'utf8');
  const coreSrc = fs.readFileSync(path.join(__dirname, '..', 'engine', 'core.js'), 'utf8');

  assert.match(coreSrc, /\.agy-shell > div:first-of-type:not\(#agy-video-wp-layer\)/);
  assert.match(coreSrc, /\.agy-shell > div:not\(:first-of-type\):not\(#agy-video-wp-layer\)/);

  let factory = null;
  const styles = new Map();
  const makeEl = (tag, id = '') => ({
    tagName: tag.toUpperCase(),
    id,
    attrs: {},
    children: [],
    parentNode: null,
    style: {},
    textContent: '',
    setAttribute(k, v) { this.attrs[k] = String(v); },
    removeAttribute(k) { delete this.attrs[k]; },
    appendChild(child) {
      if (child.parentNode) {
        child.parentNode.children = child.parentNode.children.filter((c) => c !== child);
      }
      child.parentNode = this;
      this.children.push(child);
      return child;
    },
    insertBefore(child, ref) {
      if (child.parentNode) {
        child.parentNode.children = child.parentNode.children.filter((c) => c !== child);
      }
      child.parentNode = this;
      const idx = ref ? this.children.indexOf(ref) : -1;
      if (idx >= 0) this.children.splice(idx, 0, child);
      else this.children.push(child);
      return child;
    },
    remove() {
      if (this.parentNode) {
        this.parentNode.children = this.parentNode.children.filter((c) => c !== this);
        this.parentNode = null;
      }
      if (this.id) styles.delete(this.id);
    },
    get firstChild() { return this.children[0] || null; },
    pause() {},
    play() { return Promise.resolve(); },
    load() {},
  });

  const head = makeEl('head');
  const origAppend = head.appendChild.bind(head);
  head.appendChild = (el) => {
    if (el.id) styles.set(el.id, el);
    return origAppend(el);
  };
  const body = makeEl('body');
  const shell = makeEl('div');
  const titlebar = makeEl('div', 'titlebar');
  shell.appendChild(titlebar);
  let activeShell = null;

  const doc = {
    head,
    body,
    hidden: false,
    documentElement: { style: { setProperty() {} } },
    hasFocus: () => true,
    getElementById: (id) => styles.get(id) || null,
    createElement: (tag) => makeEl(tag),
    querySelector: (sel) => (sel === '.agy-shell' ? activeShell : null),
    addEventListener() {},
  };

  const win = {
    __AGY_CHANNELS__: {
      register(id, f) { if (id === 'videoWallpaper') factory = f; },
      getContext: () => ({ videoWallpaper: true, videoWallpaperPath: 'C:\\videos\\bg.mp4', dimming: 74 }),
    },
    __AGY_RPC_CALL__: async (name, payload) => {
      if (name === 'agyMediaCall' && payload.action === 'set') {
        return { ok: true, url: 'http://127.0.0.1:12345/media/tok?v=1' };
      }
      return { ok: true };
    },
    addEventListener() {},
  };

  vm.runInNewContext(vwpSrc, { window: win, document: doc, AbortController });
  const ctrl = factory();
  await new Promise((r) => setImmediate(r));

  // Initially fell back to body before .agy-shell existed
  assert.equal(body.attrs['data-agy-video-wp'], '1');
  assert.equal(body.children[0]?.id, 'agy-video-wp-layer');

  const styleCss = styles.get('agy-video-wp-css')?.textContent || '';
  assert.match(styleCss, /\[data-agy-video-wp="1"\]\{isolation:isolate;\}/);
  assert.match(styleCss, /position:fixed!important/);
  assert.match(styleCss, /z-index:-1!important/);
  assert.match(styleCss, /pointer-events:none!important/);
  assert.ok(!styleCss.includes(':has('));
  assert.ok(!styleCss.includes('backdrop-filter'));

  // Once .agy-shell appears, re-parent cleanly at the END so titlebar remains firstChild
  activeShell = shell;
  ctrl.applyConfig({ videoWallpaper: true, videoWallpaperPath: 'C:\\videos\\bg2.mp4', dimming: 60 });
  await new Promise((r) => setImmediate(r));
  assert.equal(body.attrs['data-agy-video-wp'], undefined);
  assert.equal(shell.attrs['data-agy-video-wp'], '1');
  assert.equal(shell.children[0], titlebar, 'titlebar must remain first child of .agy-shell');
  assert.equal(shell.children[shell.children.length - 1]?.id, 'agy-video-wp-layer');

  ctrl.dispose();
  assert.equal(shell.attrs['data-agy-video-wp'], undefined);
  assert.equal(shell.children.length, 1);
});

test('videoWallpaperHideStatic defaults on and suppresses static wallpaper and pre-baked L-glass while video is active', () => {
  const ui = renderer({}, {}, {
    'Test Theme': {
      primary: '#38bdf8',
      secondary: '#e879f9',
      glow: 'rgba(56, 189, 248, 0.3)',
      bg: 'rgba(11, 12, 32, 0.9)',
      frameBg: '#38bdf8',
      borderColor: 'rgba(56, 189, 248, 0.4)',
      headerBg: 'rgba(11, 13, 34, 0.24)',
      overlayRgb: '11, 12, 32',
      unifiedGlass: true,
      wallpaper: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
    },
  });
  let activeCss = '';
  const origAppend = ui.document.head.appendChild.bind(ui.document.head);
  ui.document.head.appendChild = (el) => {
    const res = origAppend(el);
    if (el.id === 'antigravity-custom-theme-active') {
      Object.defineProperty(el, 'textContent', {
        get: () => activeCss,
        set: (v) => { activeCss = String(v); },
        configurable: true,
      });
    }
    return res;
  };
  const trackedStyles = new Map();
  const prevCreate = ui.document.createElement.bind(ui.document);
  ui.document.createElement = (tag) => {
    const el = prevCreate(tag);
    let text = '';
    Object.defineProperty(el, 'textContent', {
      get: () => text,
      set: (v) => {
        text = String(v);
        if (el.id) trackedStyles.set(el.id, el);
        if (el.id === 'antigravity-custom-theme-active') activeCss = text;
      },
      configurable: true,
    });
    return el;
  };
  ui.document.getElementById = (id) => trackedStyles.get(id) || null;

  assert.equal(ui.getState().videoWallpaperHideStatic, true);

  ui.applyTheme({
    wpEnabled: true,
    themeName: 'Test Theme',
    videoWallpaper: true,
    videoWallpaperPath: 'C:\\videos\\bg.mp4',
  }, { skipSave: true });
  assert.doesNotMatch(activeCss, /\.agy-shell\s*\{[^}]*url\(/, 'static wallpaper url must be suppressed when hideStatic is on');
  assert.match(activeCss, /rgb\(11, 12, 32\)/);
  assert.doesNotMatch(activeCss, /\.agy-shell::before\s*\{/, 'pre-baked static L-glass must be omitted when hideStatic is on');
  assert.match(activeCss, /\.agy-sheet,[\s\S]*background:\s*transparent\s*!important/);

  ui.applyTheme({ videoWallpaperHideStatic: false }, { skipSave: true });
  assert.match(activeCss, /\.agy-shell\s*\{[^}]*url\(/, 'static wallpaper url must return when hideStatic is turned off');
  assert.match(activeCss, /\.agy-shell::before\s*\{/);

  ui.applyTheme({ videoWallpaperHideStatic: true, videoWallpaper: false }, { skipSave: true });
  assert.match(activeCss, /\.agy-shell\s*\{[^}]*url\(/, 'static wallpaper must return when videoWallpaper is disabled');

  ui.applyTheme({ videoWallpaper: true, videoWallpaperPath: '' }, { skipSave: true });
  assert.match(activeCss, /\.agy-shell\s*\{[^}]*url\(/, 'static wallpaper must return when videoWallpaperPath is empty');
  assert.equal(ui.getState().videoWallpaperHideStatic, true);
});

test('video wallpaper browse button invokes native pick RPC, syncs state, and handles cancel/errors', async () => {
  const ui = renderer({
    videoWallpaper: false,
    videoWallpaperPath: 'D:\\Wallpaper\\old.mp4',
  });
  let rpcCalls = [];
  let rpcImpl = async () => ({ ok: true, canceled: true, path: '' });
  ui.window.__AGY_RPC_CALL__ = (binding, payload, timeoutMs) => {
    rpcCalls.push({ binding, payload, timeoutMs });
    return rpcImpl(binding, payload, timeoutMs);
  };

  let markup = '';
  const els = new Map();
  const makeCtrl = (id, opts = {}) => {
    const handlers = new Map();
    const attrs = new Map();
    const ctrl = {
      id,
      isConnected: true,
      disabled: false,
      style: {},
      checked: Boolean(opts.checked),
      hidden: false,
      value: opts.value ?? '',
      textContent: opts.textContent ?? '',
      options: [],
      focus() {},
      setAttribute(k, v) { attrs.set(k, String(v)); },
      getAttribute(k) { return attrs.get(k) ?? null; },
      removeAttribute(k) { attrs.delete(k); },
      querySelector: (sel) => (sel === 'span' ? ctrl._span ?? null : null),
      addEventListener(ev, fn) { handlers.set(ev, fn); },
      fire(ev) { return handlers.get(ev)?.({ target: ctrl }); },
    };
    return ctrl;
  };
  const browseSpan = { textContent: 'Browse…' };
  const panel = {
    set innerHTML(html) {
      markup = html;
      els.clear();
      for (const [, id, attrs] of html.matchAll(/id="([^"]+)"([^>]*)/g)) {
        const valMatch = attrs.match(/value="([^"]*)"/);
        const ctrl = makeCtrl(id, {
          checked: /\bchecked\b/.test(attrs),
          value: valMatch ? valMatch[1] : '',
        });
        if (id === 'agy-vwp-browse') {
          browseSpan.textContent = /Chọn video…/.test(html) ? 'Chọn video…' : 'Browse…';
          ctrl._span = browseSpan;
        }
        els.set(id, ctrl);
      }
    },
    querySelector: (sel) => els.get(sel.slice(1)) || null,
    querySelectorAll: () => [],
  };

  ui.renderThemePanels(panel);
  assert.match(markup, /id="agy-vwp-browse"/);
  assert.match(markup, /id="agy-vwp-status"/);
  assert.match(studioMetaSource, /'agy-vwp-browse'/);

  const browseBtn = els.get('agy-vwp-browse');
  const pathInput = els.get('agy-vwp-path');
  const toggleChk = els.get('agy-ch-vwp');
  const statusEl = els.get('agy-vwp-status');

  // 1) Cancel preserves existing path and emits no error
  await browseBtn.fire('click');
  assert.equal(rpcCalls.length, 1);
  assert.equal(rpcCalls[0].binding, 'agyMediaCall');
  assert.equal(rpcCalls[0].payload.action, 'pick');
  assert.equal(rpcCalls[0].payload.currentPath, 'D:\\Wallpaper\\old.mp4');
  assert.equal(rpcCalls[0].timeoutMs, 300000);
  assert.equal(pathInput.value, 'D:\\Wallpaper\\old.mp4');
  assert.equal(ui.getState().videoWallpaper, false);
  assert.equal(browseBtn.disabled, false);
  assert.equal(browseBtn.getAttribute('aria-busy'), null);
  assert.equal(browseSpan.textContent, 'Browse…');
  assert.equal(statusEl.style.display, 'none');

  // 2) While pending, button is busy/disabled and blocks re-entrant clicks
  let resolvePick;
  rpcImpl = () => new Promise((resolve) => { resolvePick = resolve; });
  const pendingClick = browseBtn.fire('click');
  assert.equal(browseBtn.disabled, true);
  assert.equal(browseBtn.getAttribute('aria-busy'), 'true');
  assert.equal(browseSpan.textContent, 'Choosing…');
  await browseBtn.fire('click');
  assert.equal(rpcCalls.length, 2, 'second click while busy must be ignored');
  resolvePick({ ok: true, canceled: false, path: 'D:\\Wallpaper\\Nikke\\new.webm' });
  await pendingClick;
  assert.equal(pathInput.value, 'D:\\Wallpaper\\Nikke\\new.webm');
  assert.equal(ui.getState().videoWallpaperPath, 'D:\\Wallpaper\\Nikke\\new.webm');
  assert.equal(ui.getState().videoWallpaper, true);
  assert.equal(toggleChk.checked, true);
  assert.equal(browseBtn.disabled, false);
  assert.equal(browseBtn.getAttribute('aria-busy'), null);
  assert.equal(browseSpan.textContent, 'Browse…');
  assert.equal(statusEl.style.display, 'block');
  assert.equal(statusEl.style.color, '#86efac');

  // 3) Daemon error shows localized inline message without mutating path
  rpcImpl = async () => ({ ok: false, error: 'invalid_video_header' });
  await browseBtn.fire('click');
  assert.equal(pathInput.value, 'D:\\Wallpaper\\Nikke\\new.webm');
  assert.match(statusEl.textContent, /valid MP4 or WebM/);
  assert.equal(statusEl.style.color, '#fca5a5');

  // 4) Missing RPC binding fails gracefully
  delete ui.window.__AGY_RPC_CALL__;
  await browseBtn.fire('click');
  assert.match(statusEl.textContent, /Rust daemon/);
  assert.equal(browseBtn.disabled, false);

  // 5) Reset clears inline video status
  els.get('agy-reset-btn').fire('click');
  assert.equal(statusEl.style.display, 'none');
  assert.equal(statusEl.textContent, '');
});
