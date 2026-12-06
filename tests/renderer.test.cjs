const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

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
      '  return { THEMES, applyTheme, getState, persistThemeConfig, readQuotaCache, removeCustomTheme, importThemeConfig, remoteImageUrl, renderThemePanels, formatAge, syncQuotaFromSettingsUI, refreshQuotaWidgets, injectMainSidebarButton, applyExternalQuotaCache: typeof applyExternalQuotaCache === "function" ? applyExternalQuotaCache : undefined, maybeScheduleStartupQuotaSync: typeof maybeScheduleStartupQuotaSync === "function" ? maybeScheduleStartupQuotaSync : undefined };'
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
  const api = vm.runInNewContext(prepared, {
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

test('formatAge reports sub-minute seconds instead of 0p truoc', () => {
  const ui = renderer();
  const now = Date.now();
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
