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

test('dom_bus consolidates multiple subscribers into 1 MutationObserver and batches measure before mutate', async () => {
  const domBus = require(path.join(__dirname, '..', 'engine', 'dom_bus.js'));
  const stats = domBus.getStats();
  assert.equal(typeof domBus.subscribe, 'function');
  assert.equal(typeof domBus.measure, 'function');
  assert.equal(typeof domBus.mutate, 'function');
  assert.equal(stats.perfMode, 'balanced');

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
