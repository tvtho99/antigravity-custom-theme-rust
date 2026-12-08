/* Antigravity Pure-Rust Theme Engine — Pixel Companions Stage & Physics Engine (Clean-Room MIT) */
(function (root) {
  'use strict';
  if (!root || typeof document === 'undefined') return;

  const STYLE_ID = 'agy-mascot-rig-css';
  const CHROMA_KEY = 'agy_mascot_chroma_v1';
  const TICK_MS = 100;
  const DOZE_IDLE_MS = 90_000;
  const VRAM_RECLAIM_MS = 60_000;
  const MAX_STACK = 5;
  const MAX_SPARKS = 48;
  const GRID_W = 16;
  const GRID_H = 12;
  const CANVAS_PAD_X = 6;
  const CANVAS_PAD_TOP = 10;
  const CANVAS_PAD_BOT = 3;

  const HABITAT_MODES = [
    'lamp', 'lantern', 'candle', 'campfire', 'crystal', 'starjar',
    'cactus', 'hourglass', 'coffee', 'books', 'vinyl',
  ];
  const HABITAT_LIGHT = {
    lamp: 'warm', lantern: 'warm', candle: 'warm', campfire: 'warm',
    crystal: 'prism', starjar: 'prism',
  };
  const HABITAT_POOLS = {
    night: ['lamp', 'lantern', 'candle', 'campfire', 'crystal', 'starjar'],
    morning: ['coffee', 'cactus', 'books'],
    afternoon: ['cactus', 'coffee', 'books', 'vinyl', 'crystal'],
    evening: ['lantern', 'lamp', 'starjar', 'candle', 'vinyl'],
  };

  const CHROMA_STOPS = [
    [66, 133, 244],
    [155, 114, 203],
    [234, 67, 53],
    [251, 188, 4],
    [92, 198, 252],
  ];
  const CHROMA_HEX = ['#4285F4', '#9B72CB', '#EA4335', '#FBBC04', '#5CC6FC'];

  // Crisp 16x10 clean-room pixel palettes (zero harsh black outline, soft shade 's', 1x2 dark eyes 'o')
  const SHARED_COLORS = {
    w: '#fbf8f1', g: '#a8a194', d: '#8b5e3c', D: '#6f8ca6',
    r: '#ef4444', y: '#fbbf24', Y: '#fde047', f: '#f97316', F: '#dc2626',
    V: '#fff7ed', p: '#f472b6', B: '#60a5fa', b: '#bae6fd', A: '#38bdf8',
    E: '#e0f2fe', G: '#4ade80', S: '#22c55e', K: '#a78bfa', Z: '#27272a',
    z: '#71717a', n: '#92400e', c: '#d6d3d1', k: '#a1a1aa', C: '#7c3aed', I: '#fef08a',
    h: 'rgba(15,15,18,0.24)', m: 'rgba(203,213,225,0.55)',
  };

  const PALETTES = {
    clawd: Object.assign({}, SHARED_COLORS, { '#': '#e07a5f', s: '#b85a40', o: '#18181b', q: '#f2a68d' }),
    cat: Object.assign({}, SHARED_COLORS, { '#': '#9d7fe8', s: '#7658c4', o: '#18181b', q: '#c4b5fd' }),
    dragon: Object.assign({}, SHARED_COLORS, { '#': '#cbd5e1', s: '#8fa1b8', o: '#1e1b4b', U: '#f1f5f9', T: '#93c5fd', X: '#64748b' }),
    whale: Object.assign({}, SHARED_COLORS, { '#': '#3b82f6', s: '#1d4ed8', o: '#0f172a', U: '#e0f2fe', T: '#93c5fd', X: '#38bdf8' }),
    cowboy: Object.assign({}, SHARED_COLORS, { '#': '#e07a5f', s: '#b85a40', o: '#18181b', H: '#92400e', R: '#b45309' }),
    shades: Object.assign({}, SHARED_COLORS, { '#': '#fb923c', s: '#c2410c', o: '#18181b', H: '#18181b', R: '#38bdf8' }),
    wizard: Object.assign({}, SHARED_COLORS, { '#': '#8b5cf6', s: '#6d28d9', o: '#18181b', H: '#4c1d95', R: '#fbbf24' }),
  };

  // Sprite definitions (rows use single-char palette tokens, '.' is transparent)
  const SPRITES = {
    clawd: {
      body: [
        '..############..',
        '..############..',
        '..############..',
        '..############..',
        '..############..',
        '################',
        '################',
        '..############..',
      ],
      loaf: [
        '................',
        '................',
        '..ssssssssssss..',
        '.##############.',
        '################',
        '################',
        '.##############.',
        '..############..',
      ],
      legsStand: ['...#.#....#.#...', '...#.#....#.#...'],
      legsWalkA: ['..#..s....#..s..', '.#........#.....'],
      legsWalkB: ['....s..#....s..#', '........#......#'],
      legsDangle: ['..#.#......#.#..', '.#..#......#..#.'],
      legsTuck: ['....#.#..#.#....', '................'],
      clawUp: { ox: 0, oy: 2, rows: ['##............##', '##............##', '.#............#.'] },
      clawWriteA: { ox: 13, oy: 5, rows: ['ss.', '.B.', 'k..'] },
      clawWriteB: { ox: 14, oy: 4, rows: ['ss.', '.B.', 'k..'] },
    },
    cat: {
      earsStand: { ox: 2, oy: -2, rows: ['#..........#', '##........##'] },
      earsTwitch: { ox: 2, oy: -2, rows: ['...........#', '##........##'] },
      earsFlat: { ox: 1, oy: -1, rows: ['##..........##', '###........###'] },
      body: [
        '..############..',
        '..############..',
        '..############..',
        '..############..',
        '..############..',
        '..############..',
        '..############..',
        '..############..',
      ],
      loaf: [
        '................',
        '................',
        '..ssssssssssss..',
        '.##############.',
        '.##############.',
        '.##############.',
        '.##############.',
        '..############..',
      ],
      tailUp: { ox: 14, oy: 2, rows: ['.#', '.#', '##', 's#'] },
      tailSway: { ox: 14, oy: 3, rows: ['..#', '.##', 's#.'] },
      tailCurl: { ox: 14, oy: 5, rows: ['##', 's#'] },
      legsStand: ['...#.#....#.#...', '...#.#....#.#...'],
      legsWalkA: ['..#..s....#..s..', '.#........#.....'],
      legsWalkB: ['....s..#....s..#', '........#......#'],
      legsDangle: ['..#.#......#.#..', '.#..#......#..#.'],
      legsTuck: ['....#.#..#.#....', '................'],
    },
    dragon: {
      earsStand: { ox: 2, oy: -2, rows: ['.T........T.', '..XT....TX..'] },
      earsTwitch: { ox: 2, oy: -2, rows: ['.E........T.', '..XT....TX..'] },
      body: [
        '..############..',
        '..############..',
        '..############..',
        '..############..',
        '..###UUUUUU###..',
        'X.###TTTTTT###.X',
        'XX###UUUUUU###XX',
        '..############..',
      ],
      loaf: [
        '................',
        '................',
        '..ssssssssssss..',
        '.##############.',
        '.###UUUUUUUU###.',
        '.###TTTTTTTT###.',
        '.##############.',
        '..############..',
      ],
      tailUp: { ox: 14, oy: 4, rows: ['..T', '.#T', '##s'] },
      tailSway: { ox: 14, oy: 5, rows: ['.#T', '##s'] },
      legsStand: ['...##......##...', '...##......##...'],
      legsWalkA: ['..##.......ss...', '.##.............'],
      legsWalkB: ['...ss......##...', '...........##...'],
      legsDangle: ['..##........##..', '.##..........##.'],
      legsTuck: ['....##....##....', '................'],
    },
    whale: {
      body: [
        '...##########...',
        '..############..',
        '..############..',
        '..############..',
        '..############..',
        '..##UUUUUUUU##..',
        '.##UUUUUUUUUU##.',
        '...TTTTTTTTTT...',
      ],
      loaf: [
        '................',
        '................',
        '...ssssssssss...',
        '..############..',
        '..##UUUUUUUU##..',
        '.##UUUUUUUUUU##.',
        '..##TTTTTTTT##..',
        '....TTTTTTTT....',
      ],
      tailUp: { ox: 14, oy: 2, rows: ['#.#', '###', '.##', '##s'] },
      tailSway: { ox: 14, oy: 3, rows: ['.#.#', '.###', '##s.'] },
      legsStand: ['................', '................'],
      legsWalkA: ['................', '................'],
      legsWalkB: ['................', '................'],
      legsDangle: ['................', '................'],
      legsTuck: ['................', '................'],
    },
  };

  const EYES = {
    open: { ox: 4, oy: 2, rows: ['o......o', 'o......o'] },
    openL: { ox: 3, oy: 2, rows: ['o......o', 'o......o'] },
    openR: { ox: 5, oy: 2, rows: ['o......o', 'o......o'] },
    blink: { ox: 4, oy: 3, rows: ['s......s'] },
    shut: { ox: 3, oy: 3, rows: ['oo....oo'] },
    happy: { ox: 3, oy: 2, rows: ['.o....o.', 'o.o..o.o'] },
    wide: { ox: 3, oy: 2, rows: ['oo....oo', 'oo....oo'] },
    loafShut: { ox: 4, oy: 5, rows: ['oo....oo'] },
  };

  const MINIS = {
    cowboy: [
      '....HHHHHH....',
      '..HHHHHHHHHH..',
      '.RRRRRRRRRRRR.',
      '..##########..',
      '..##o####o##..',
      '##############',
      '..##########..',
      '...#.#..#.#...',
    ],
    shades: [
      '..............',
      '..##########..',
      '..HHH#HH#HHH..',
      '..HRH#HH#HRH..',
      '##############',
      '..##########..',
      '...#.#..#.#...',
      '..............',
    ],
    wizard: [
      '......HH......',
      '.....HRHH.....',
      '....HHHHHH....',
      '..HHHHHHHHHH..',
      '..##o####o##..',
      '##############',
      '..##########..',
      '...#.#..#.#...',
    ],
  };

  const SYMS = {
    heart: { ox: 5, oy: -6, rows: ['.r.r.', 'rrrrr', '.rrr.', '..r..'] },
    spark: { ox: 5, oy: -7, rows: ['..y..', '..y..', 'yyyyy', '..y..', '..y..'] },
    bang: { ox: 6, oy: -7, rows: ['.r.', '.r.', '.r.', '...', '.r.'] },
    q: { ox: 5, oy: -7, rows: ['.kkk.', 'k...k', '...k.', '..k..', '.....', '..k..'] },
    z1: { ox: 11, oy: -5, rows: ['kkk', '.k.', 'kkk'] },
    z2: { ox: 12, oy: -8, rows: ['kkkk', '..k.', '.k..', 'kkkk'] },
    sweat: { ox: 13, oy: -3, rows: ['.B.', 'BbB', '.B.'] },
    note: { ox: 5, oy: -7, rows: ['..kk', '..k.', 'kk..', 'kk..'] },
    donut: { ox: 12, oy: 3, rows: ['.ppp.', 'pywpp', 'pp.pn', '.nnn.'] },
    coffee: { ox: 12, oy: 2, rows: ['.m.m.', 'DDDD.', 'DnnDD', 'DnnD.', '.DDD.'] },
    flame0: { ox: 14, oy: 3, rows: ['.f.', 'YVf', '.f.'] },
    flame1: { ox: 14, oy: 2, rows: ['..fF', '.YVf', 'VYYf', '.fF.'] },
    spout0: { ox: 5, oy: -4, rows: ['.B..B.', '..AA..', '..BA..', '..AA..'] },
    spout1: { ox: 4, oy: -6, rows: ['.B....B.', 'B.A..A.B', '..ABBA..', '...AA...', '...BA...'] },
    cheer0: { ox: 14, oy: -5, rows: ['GG', 'GG', 'GG', 'w.'] },
    cheer1: { ox: 13, oy: -5, rows: ['KK', 'KK', 'KK', '.w'] },
    siren0: { ox: 5, oy: -4, rows: ['..rr..', '.rrrr.', 'zzzzzz'] },
    siren1: { ox: 5, oy: -4, rows: ['..BB..', '.BBBB.', 'zzzzzz'] },
    fire0: { ox: 3, oy: -6, rows: ['...Y...', '..fYf..', '.FfYfF.', 'FfYVYfF'] },
    fire1: { ox: 3, oy: -6, rows: ['..Y....', '.fYf..Y', 'FfYVYf.', '.FfYfF.'] },
  };

  const HABITAT_SPRITES = {
    lamp: ['...yy...', '..yYYy..', '.yYVVYy.', '..yVVy..', '...zy...', '...z....', '..zzy...', '.zzzzz..'],
    lantern: ['...kk...', '..k..k..', '..yyyy..', '.z.VV.z.', '.zbVVbz.', '.zbYYbz.', '..yyyy..', '.nnnnnn.'],
    candle: ['...V....', '..YV....', '..fVf...', '..www...', '..wcc...', '..wcw...', '.yyyyy..', '..nnnn..'],
    campfire: ['....V...', '...Y....', '..fVY...', '.fYVVf..', '.FfVYFf.', '.nnFFnn.', 'z.zzzz.z', '.zzzzzz.'],
    crystal: ['...E....', '..EAK...', '.E.EAK..', '.AKAAK..', '.AKCAKA.', '.CKCCKK.', '..zzzz..', '.zzzzzz.'],
    starjar: ['...nn...', '..bnnb..', '.bEbbEb.', '.bIVVIb.', '.bIAEKb.', '.b.EV.b.', '.bbEEbb.', '..bbbb..'],
    cactus: ['...p....', '..zGz...', 'z.zGz...', 'zGzGz.z.', '..zGzGz.', '.nnnnn..', '..nnn...'],
    hourglass: ['.nnnnn..', '.nbybn..', '..byb...', '...y....', '..byb...', '.nbybn..', '.nnnnn..'],
    coffee: ['..m.m...', '...m.m..', '..m.m...', '.wnnnw..', '.wccwcw.', '.wccwcw.', '.wccwcw.', '.ggggg..'],
    books: ['..rrrr..', '..rwwr..', '.BBBBBB.', '.BwwwB..', 'SSSSSSS.', 'ScccccS.', 'SSSSSSS.'],
    vinyl: ['....kk..', '..ZZZZ..', '.ZZrrZZ.', '.ZZyZZg.', '..ZZZZ..', 'nnnnnnnn', '..nkkyn.'],
  };

  const RIG_CSS = [
    '.agy-mascot-stage{position:absolute;left:0;right:0;bottom:100%;height:0;overflow:visible;pointer-events:none;z-index:26;user-select:none;}',
    '.agy-mascot-actor-wrap{position:absolute;left:0;bottom:0;pointer-events:auto;cursor:grab;transform-origin:50% 100%;touch-action:none;}',
    '.agy-mascot-actor-wrap[data-dragging="1"]{cursor:grabbing;z-index:40;}',
    '.agy-mascot-canvas{display:block;image-rendering:pixelated;pointer-events:none;}',
    '.agy-mascot-fx{position:absolute;left:0;bottom:0;pointer-events:none;overflow:visible;z-index:35;image-rendering:pixelated;}',
    '.agy-mascot-habitat{position:absolute;bottom:0;pointer-events:none;z-index:12;}',
    '.agy-mascot-habitat[data-light]::before,.agy-mascot-habitat[data-light]::after{content:"";position:absolute;left:50%;pointer-events:none;z-index:-1;will-change:opacity;animation:agy-hab-breath 4.8s ease-in-out infinite;}',
    '.agy-mascot-habitat[data-light]::before{top:35%;width:52px;height:48px;transform:translate(-50%,-50%);border-radius:50%;background:radial-gradient(circle closest-side at 50% 50%,rgba(var(--agy-hab-c0,253,230,138),.34) 0%,rgba(var(--agy-hab-c1,242,184,75),.15) 40%,rgba(var(--agy-hab-c1,242,184,75),0) 90%);}',
    '.agy-mascot-habitat[data-light]::after{bottom:2px;width:62px;height:9px;transform:translateX(-50%);background:radial-gradient(ellipse closest-side at 50% 50%,rgba(var(--agy-hab-c0,253,230,138),.28) 0%,rgba(var(--agy-hab-c1,242,184,75),.1) 48%,rgba(var(--agy-hab-c1,242,184,75),0) 85%);}',
    '.agy-mascot-stage[data-paused="1"] .agy-mascot-habitat::before,.agy-mascot-stage[data-paused="1"] .agy-mascot-habitat::after{animation-play-state:paused!important;}',
    '@keyframes agy-hab-breath{0%,100%{opacity:.76}50%{opacity:1}}',
    '.agy-mascot-menu{position:fixed;z-index:100001;min-width:168px;padding:5px;border-radius:10px;background:rgba(16,16,22,0.96);border:1px solid rgba(255,255,255,0.14);box-shadow:0 16px 38px rgba(0,0,0,0.65);display:flex;flex-direction:column;gap:2px;font-family:system-ui,-apple-system,sans-serif;}',
    '.agy-mascot-menu button{appearance:none;border:0;background:transparent;color:#e4e4e7;font-size:12px;text-align:left;padding:6px 10px;border-radius:7px;cursor:pointer;display:flex;align-items:center;justify-content:space-between;gap:8px;}',
    '.agy-mascot-menu button:hover{background:rgba(255,255,255,0.1);color:#fff;}',
    'html[data-agy-mascot-sticker="replace"] .surface-composer::before{display:none!important;}',
    '@media (prefers-reduced-motion:reduce){.agy-mascot-habitat::before,.agy-mascot-habitat::after{animation:none!important;opacity:.85;}}'
  ].join('');

  function hexToRgbTuple(hex) {
    const m = /^#?([0-9a-f]{6})$/i.exec(String(hex || '').trim());
    if (!m) return null;
    const n = parseInt(m[1], 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255].join(',');
  }

  function evalChromaRgb(gx, gy, phase, shadow) {
    const raw = ((gx * 0.065 + gy * 0.045 + phase) % 1 + 1) % 1;
    const u = raw * CHROMA_STOPS.length;
    const i0 = Math.floor(u) % CHROMA_STOPS.length;
    const i1 = (i0 + 1) % CHROMA_STOPS.length;
    const t = u - Math.floor(u);
    const c0 = CHROMA_STOPS[i0];
    const c1 = CHROMA_STOPS[i1];
    const mul = shadow ? 0.74 : 1.0;
    const r = Math.round((c0[0] + (c1[0] - c0[0]) * t) * mul);
    const g = Math.round((c0[1] + (c1[1] - c0[1]) * t) * mul);
    const b = Math.round((c0[2] + (c1[2] - c0[2]) * t) * mul);
    return `rgb(${r},${g},${b})`;
  }

  function parseRoster(spec) {
    const s = String(spec || 'crab').trim();
    if (s === 'off') return { species: [], minis: false };
    if (s === 'crab' || s === 'dual') return { species: ['clawd', 'cat'], minis: false };
    if (s === 'minis') return { species: ['clawd', 'cat'], minis: true };
    if (s === 'quad') return { species: ['clawd', 'cat', 'dragon', 'whale'], minis: false };
    if (s === 'quad-minis') return { species: ['clawd', 'cat', 'dragon', 'whale'], minis: true };
    const map = { c: 'clawd', k: 'cat', d: 'dragon', w: 'whale' };
    const out = [];
    const minis = s.endsWith('+m');
    const body = s.replace(/^r:/, '').replace(/\+m$/, '');
    for (const part of body.split(',')) {
      if (part.length === 2 && map[part[0]] && Number(part[1]) > 0 && !out.includes(map[part[0]])) {
        out.push(map[part[0]]);
      }
    }
    if (!out.length && !minis) return { species: ['clawd', 'cat'], minis: false };
    return { species: out, minis };
  }

  function resolveHabitatMode(cfgMode) {
    if (cfgMode && cfgMode !== 'auto' && HABITAT_MODES.includes(cfgMode)) return cfgMode;
    const now = new Date();
    const h = now.getHours();
    const pool = (h >= 21 || h < 6) ? HABITAT_POOLS.night
      : h < 11 ? HABITAT_POOLS.morning
      : h < 17 ? HABITAT_POOLS.afternoon
      : HABITAT_POOLS.evening;
    const idx = Math.abs(Math.floor(Date.now() / 864e5) * 7 + h) % pool.length;
    return pool[idx];
  }

  function findPrimaryComposer() {
    const candidates = Array.from(document.querySelectorAll('.surface-composer, [data-testid="agent-input-box"] .surface-composer-card, .surface-composer-card'));
    for (const el of candidates) {
      if (!el || !el.isConnected || el.closest('[data-testid="subagent-tab-conversation"], [role="dialog"], #agy-custom-theme-modal-backdrop')) continue;
      const r = el.getBoundingClientRect();
      if (r.width >= 160 && r.height >= 36) return el;
    }
    return null;
  }

  function detectModelCamp() {
    const btn = document.querySelector('[data-testid="model-selector-trigger"]');
    const txt = String(btn ? btn.textContent : '').toLowerCase();
    if (/claude|sonnet|opus|haiku/.test(txt)) return 'clawd';
    if (/gpt|o1|o3|o4|codex/.test(txt)) return 'dragon';
    if (/deepseek/.test(txt)) return 'whale';
    return 'cat';
  }

  function isHostStreaming() {
    return Boolean(document.querySelector('[data-testid="agent-input-box"] [data-testid="input-cancel-button"], [data-testid="agent-input-box"] [data-testid="stop-button"], [data-testid="status-loading-spinner"]'));
  }

  function hasHostError() {
    return Boolean(document.querySelector('[data-testid="conversation-view"] [data-testid*="error"], .agy-error-banner'));
  }

  function createMascotController() {
    let disposed = false;
    let stageEl = null;
    let anchorEl = null;
    let anchorRo = null;
    let fxCanvas = null;
    let fxCtx = null;
    let habitatWrap = null;
    let habitatCanvas = null;
    let activeMenu = null;
    let tickTimer = 0;
    let syncTimer = 0;
    let dragRaf = 0;
    let hiddenSince = 0;
    let vramReclaimed = false;
    let paused = false;
    let tickIdx = 0;
    let lastActivityAt = performance.now();
    let dozing = false;
    let stageW = 540;
    let wasStreaming = false;
    let wasError = false;
    let lastCamp = 'cat';
    let chromaEnabled = false;
    try { chromaEnabled = localStorage.getItem(CHROMA_KEY) === '1'; } catch (e) {}
    let chromaPhase = 0;
    const catTapTimes = [];
    const sparks = [];
    const entities = [];
    const ac = new AbortController();

    let cfg = {
      mascot: 'crab',
      mascotHabitat: true,
      mascotHabitatMode: 'auto',
      mascotHop: true,
      mascotThemeTint: true,
      mascotStickerMode: 'coexist',
      mascotScale: 3,
      themePrimary: '#e08e55',
      themeGlow: '#fbbf24',
    };

    function ensureStyle() {
      let el = document.getElementById(STYLE_ID);
      if (!el) {
        el = document.createElement('style');
        el.id = STYLE_ID;
        el.setAttribute('data-agy-owned', '1');
        el.textContent = RIG_CSS;
        (document.head || document.documentElement).appendChild(el);
      }
    }

    function closeMenu() {
      if (activeMenu) {
        activeMenu.remove();
        activeMenu = null;
      }
    }

    function pxSize() {
      const s = Number(cfg.mascotScale);
      return (s === 2 || s === 3 || s === 4) ? s : 3;
    }

    function entWidthPx(ent) {
      return (ent.isMini ? 14 : GRID_W) * pxSize();
    }

    function entHeightPx(ent) {
      return (ent.isMini ? 8 : 10) * pxSize();
    }

    function minX() {
      return 12;
    }

    function maxXFor(ent) {
      const rightReserve = cfg.mascotStickerMode === 'coexist' ? 112 : 16;
      return Math.max(minX() + 24, stageW - entWidthPx(ent) - rightReserve);
    }

    function clampX(ent, x) {
      return Math.max(minX(), Math.min(maxXFor(ent), x));
    }

    function getEntity(id) {
      return entities.find((e) => e.id === id) || null;
    }

    function stackDepthOf(ent) {
      let d = 0;
      let cur = ent;
      const guard = new Set();
      while (cur && cur.stackedOn && !guard.has(cur.id)) {
        guard.add(cur.id);
        cur = getEntity(cur.stackedOn);
        d += 1;
      }
      return d;
    }

    function topOfStack(baseId) {
      let cur = getEntity(baseId);
      const guard = new Set();
      while (cur && !guard.has(cur.id)) {
        guard.add(cur.id);
        const rider = entities.find((e) => e.stackedOn === cur.id);
        if (!rider) return cur;
        cur = rider;
      }
      return cur;
    }

    function worldFootY(ent) {
      let y = ent.y;
      let cur = ent;
      const guard = new Set();
      while (cur && cur.stackedOn && !guard.has(cur.id)) {
        guard.add(cur.id);
        const under = getEntity(cur.stackedOn);
        if (!under) break;
        y -= (under.isMini ? 6 : 8) * pxSize();
        cur = under;
      }
      return y;
    }

    function dismountRiders(baseId) {
      for (const e of entities) {
        if (e.stackedOn === baseId) {
          dismountRiders(e.id);
          e.stackedOn = null;
          e.vx = (Math.random() < 0.5 ? -1 : 1) * (2.2 + Math.random() * 1.8);
          e.vy = -(4.2 + Math.random() * 1.8);
          e.ballistic = true;
        }
      }
    }

    function tryStackOnto(ent) {
      const cx = ent.x + entWidthPx(ent) * 0.5;
      let best = null;
      let bestDist = 36;
      for (const other of entities) {
        if (other.id === ent.id || other.dragging || other.stackedOn === ent.id) continue;
        const top = topOfStack(other.id);
        if (!top || top.id === ent.id) continue;
        if (stackDepthOf(top) + 1 >= MAX_STACK) continue;
        const ocx = top.x + entWidthPx(top) * 0.5;
        const dist = Math.abs(cx - ocx);
        const topY = worldFootY(top) - entHeightPx(top);
        if (dist < bestDist && Math.abs(ent.y - topY) < 52) {
          best = top;
          bestDist = dist;
        }
      }
      if (best) {
        ent.stackedOn = best.id;
        ent.x = best.x + (entWidthPx(best) - entWidthPx(ent)) * 0.5;
        ent.y = 0;
        ent.vx = 0;
        ent.vy = 0;
        ent.ballistic = false;
        ent.sqW = 1.14;
        ent.sqH = 0.86;
        ent.sym = 'spark';
        ent.symUntil = performance.now() + 900;
        if (ent.kind === 'cat' && stackDepthOf(ent) >= 2 && !chromaEnabled) {
          unlockChroma(ent);
        }
        return true;
      }
      return false;
    }

    function unlockChroma(catEnt) {
      chromaEnabled = true;
      try { localStorage.setItem(CHROMA_KEY, '1'); } catch (e) {}
      if (catEnt) {
        spawnSparks(catEnt.x + entWidthPx(catEnt) * 0.5, worldFootY(catEnt) - 18, 22);
        catEnt.sym = 'spark';
        catEnt.symUntil = performance.now() + 1800;
      }
    }

    function spawnSparks(cx, cy, count) {
      for (let i = 0; i < count; i++) {
        if (sparks.length >= MAX_SPARKS) sparks.shift();
        const ang = (Math.PI * 2 * i) / Math.max(1, count) + (Math.random() - 0.5) * 0.4;
        const spd = 1.4 + Math.random() * 2.6;
        sparks.push({
          x: cx,
          y: cy,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd - 1.4,
          life: 0,
          maxLife: 16 + Math.floor(Math.random() * 14),
          color: CHROMA_HEX[i % CHROMA_HEX.length],
          size: 2 + (i % 2),
        });
      }
    }

    function markActivity() {
      lastActivityAt = performance.now();
      if (dozing) {
        dozing = false;
        for (const e of entities) {
          if (e.pose === 'doze') e.pose = 'idle';
        }
      }
    }

    function triggerPoke(ent) {
      markActivity();
      const now = performance.now();
      ent.pokeCount += 1;
      ent.sqW = 1.16;
      ent.sqH = 0.84;
      if (ent.kind === 'cat') {
        catTapTimes.push(now);
        while (catTapTimes.length && now - catTapTimes[0] > 1800) catTapTimes.shift();
        if (catTapTimes.length >= 5) {
          catTapTimes.length = 0;
          if (!chromaEnabled) {
            unlockChroma(ent);
          } else {
            spawnSparks(ent.x + entWidthPx(ent) * 0.5, worldFootY(ent) - 16, 16);
          }
          return;
        }
      }
      const cycle = ent.pokeCount % 5;
      if (cycle === 1) { ent.sym = 'heart'; ent.pose = 'happy'; }
      else if (cycle === 2) { ent.sym = 'spark'; ent.pose = 'cheer'; }
      else if (cycle === 3) { ent.sym = 'note'; ent.pose = 'happy'; }
      else if (cycle === 4) { ent.sym = 'q'; ent.pose = 'tilt'; }
      else { ent.sym = 'bang'; ent.pose = 'happy'; ent.vy = -5.4; ent.ballistic = true; dismountRiders(ent.id); }
      ent.symUntil = now + 1400;
      ent.poseUntil = now + 1400;
    }

    function feedEntity(ent, food) {
      markActivity();
      const now = performance.now();
      ent.pose = 'happy';
      ent.poseUntil = now + 2200;
      ent.sym = food === 'coffee' ? 'coffee' : 'donut';
      ent.symUntil = now + 2200;
      ent.sqW = 1.12;
      ent.sqH = 0.88;
      spawnSparks(ent.x + entWidthPx(ent) * 0.5, worldFootY(ent) - 16, 10);
    }

    function openContextMenu(ent, clientX, clientY) {
      closeMenu();
      const menu = document.createElement('div');
      menu.className = 'agy-mascot-menu';
      menu.setAttribute('data-agy-owned', '1');
      const tr = (en, vi) => ((cfg.language || root.__AGY_LANG__) === 'vi' ? vi : en);
      const items = [
        [tr('Feed Donut', 'Cho ăn Donut'), '🍩', () => feedEntity(ent, 'donut')],
        [tr('Feed Coffee', 'Mời Cà phê'), '☕', () => feedEntity(ent, 'coffee')],
        [tr('Stack Tower', 'Xếp tháp'), '🗼', () => triggerDemo('stack')],
        [tr('Ballistic Toss', 'Tung ném'), '🚀', () => tossEntity(ent)],
        [dozing ? tr('Wake Companions', 'Đánh thức') : tr('Doze Off', 'Ngủ gật'), '💤', () => triggerDemo(dozing ? 'wake' : 'doze')],
      ];
      if (ent.kind === 'cat') {
        items.splice(4, 0, [
          chromaEnabled ? tr('Disable Rainbow Cape', 'Tắt hiệu ứng Cầu vồng') : tr('Rainbow Aurora Cape', 'Bật hiệu ứng Cầu vồng'),
          '🌈',
          () => {
            chromaEnabled = !chromaEnabled;
            try {
              if (chromaEnabled) localStorage.setItem(CHROMA_KEY, '1');
              else localStorage.removeItem(CHROMA_KEY);
            } catch (e) {}
            if (chromaEnabled) spawnSparks(ent.x + entWidthPx(ent) * 0.5, worldFootY(ent) - 16, 20);
            renderAll();
          },
        ]);
      }
      for (const [label, icon, fn] of items) {
        const btn = document.createElement('button');
        btn.type = 'button';
        const spanL = document.createElement('span');
        spanL.textContent = label;
        const spanR = document.createElement('span');
        spanR.textContent = icon;
        btn.appendChild(spanL);
        btn.appendChild(spanR);
        btn.addEventListener('click', (ev) => {
          ev.stopPropagation();
          closeMenu();
          fn();
        });
        menu.appendChild(btn);
      }
      document.body.appendChild(menu);
      const rect = menu.getBoundingClientRect();
      const left = Math.min(window.innerWidth - rect.width - 10, Math.max(10, clientX));
      const top = Math.min(window.innerHeight - rect.height - 10, Math.max(10, clientY - rect.height));
      menu.style.left = left + 'px';
      menu.style.top = top + 'px';
      activeMenu = menu;
    }

    function tossEntity(ent) {
      if (!ent) return;
      markActivity();
      dismountRiders(ent.id);
      ent.stackedOn = null;
      ent.y = -32;
      ent.vx = (Math.random() < 0.5 ? -1 : 1) * (3.2 + Math.random() * 2.5);
      ent.vy = -(6.8 + Math.random() * 2.2);
      ent.ballistic = true;
      startPhysicsLoop();
    }

    function drawGrid(ctx, rows, ox, oy, px, pal, chromaMod) {
      for (let r = 0; r < rows.length; r++) {
        const line = rows[r];
        for (let c = 0; c < line.length; c++) {
          const ch = line[c];
          if (ch === '.' || ch === ' ') continue;
          let fill = pal[ch];
          if (chromaMod && (ch === '#' || ch === 's')) {
            fill = evalChromaRgb(ox + c, oy + r, chromaPhase, ch === 's');
          }
          if (!fill) continue;
          ctx.fillStyle = fill;
          ctx.fillRect((ox + c) * px, (oy + r) * px, px, px);
        }
      }
    }

    function renderEntity(ent, now) {
      if (!ent.canvas || !ent.ctx) return;
      const px = pxSize();
      const cw = (GRID_W + CANVAS_PAD_X * 2) * px;
      const ch = (GRID_H + CANVAS_PAD_TOP + CANVAS_PAD_BOT) * px;
      if (ent.canvas.width !== cw || ent.canvas.height !== ch) {
        ent.canvas.width = cw;
        ent.canvas.height = ch;
        ent.canvas.style.width = cw + 'px';
        ent.canvas.style.height = ch + 'px';
        ent.lastFrameKey = '';
      }
      const ox = CANVAS_PAD_X;
      const oy = CANVAS_PAD_TOP;
      const pal = PALETTES[ent.kind] || PALETTES.clawd;
      const useChroma = ent.kind === 'cat' && chromaEnabled;

      if (ent.isMini) {
        const bob = ent.walking && (tickIdx % 2 === 1) ? -1 : 0;
        const miniKey = `m|${ent.kind}|${px}|${ent.facing}|${bob}`;
        if (ent.lastFrameKey === miniKey) return;
        ent.lastFrameKey = miniKey;
        const ctx = ent.ctx;
        ctx.clearRect(0, 0, cw, ch);
        ctx.save();
        if (ent.facing < 0) {
          ctx.translate(cw, 0);
          ctx.scale(-1, 1);
        }
        const spr = MINIS[ent.kind] || MINIS.cowboy;
        drawGrid(ctx, ['..hhhhhhhhhh..'], ox + 1, oy + 10, px, pal, false);
        drawGrid(ctx, spr, ox + 1, oy + 2 + bob, px, pal, false);
        ctx.restore();
        return;
      }

      const sp = SPRITES[ent.kind] || SPRITES.clawd;
      const isDoze = dozing || ent.pose === 'doze';
      const isStream = ent.pose === 'stream' || ent.pose === 'write';
      const breathDy = (!isDoze && (tickIdx % 16) >= 12) ? 1 : 0;
      const nodDy = now < ent.nodUntil ? 1 : 0;
      const bodyOy = oy + (isDoze ? 2 : 0) + breathDy + nodDy;
      const hasShadow = !ent.stackedOn && ent.y > -4 ? 1 : 0;
      const tailPhase = sp.tailUp ? (isDoze && sp.tailCurl ? 2 : ((tickIdx % 6) < 3 ? 0 : 1)) : -1;
      const earPhase = sp.earsStand ? (isDoze && sp.earsFlat ? 2 : ((tickIdx % 24) === 0 && sp.earsTwitch ? 1 : 0)) : -1;

      let eyeKey = 'open';
      if (isDoze) eyeKey = 'loafShut';
      else if (ent.pose === 'happy' || ent.pose === 'cheer') eyeKey = 'happy';
      else if (ent.pose === 'siren' || ent.dragging) eyeKey = 'wide';
      else if ((tickIdx + ent.blinkOffset) % 34 === 0) eyeKey = 'blink';
      else if (ent.eyeGlance < 0) eyeKey = 'openL';
      else if (ent.eyeGlance > 0) eyeKey = 'openR';

      const legPhase = isDoze ? -1 : (ent.dragging ? 3 : ent.ballistic ? 2 : ent.walking ? (tickIdx % 2) : 4);
      const alt2 = tickIdx % 2;
      const dragonVfx = (!isDoze && ent.kind === 'dragon' && (isStream || ent.pose === 'fire' || tickIdx % 48 === 0)) ? (1 + alt2) : 0;
      const whaleVfx = (!isDoze && ent.kind === 'whale' && (isStream || ent.pose === 'happy' || tickIdx % 42 < 4)) ? (1 + alt2) : 0;
      const activeSym = isDoze ? (tickIdx % 4 < 2 ? 'z1' : 'z2') : ((ent.sym && now < ent.symUntil && SYMS[ent.sym]) ? ent.sym : '');
      const propPhase = (ent.pose === 'cheer' || isStream || ent.pose === 'fire' || ent.pose === 'siren') ? alt2 : 0;
      const chromaSnap = useChroma ? Math.round(chromaPhase * 64) : -1;

      const frameKey = `${ent.kind}|${px}|${ent.facing}|${isDoze ? 1 : 0}|${ent.pose}|${bodyOy}|${hasShadow}|${tailPhase}|${earPhase}|${eyeKey}|${legPhase}|${propPhase}|${dragonVfx}|${whaleVfx}|${activeSym}|${chromaSnap}`;
      if (ent.lastFrameKey === frameKey) return;
      ent.lastFrameKey = frameKey;

      const ctx = ent.ctx;
      ctx.clearRect(0, 0, cw, ch);
      ctx.save();
      if (ent.facing < 0) {
        ctx.translate(cw, 0);
        ctx.scale(-1, 1);
      }

      // Soft ground shadow when not stacked
      if (hasShadow) {
        drawGrid(ctx, ['..hhhhhhhhhhhh..'], ox, oy + 10, px, pal, false);
      }

      // Tail behind body
      if (sp.tailUp) {
        const tail = tailPhase === 2 ? sp.tailCurl : (tailPhase === 0 ? sp.tailUp : sp.tailSway);
        drawGrid(ctx, tail.rows, ox + tail.ox, bodyOy + tail.oy, px, pal, useChroma);
      }

      // Ears above body
      if (sp.earsStand) {
        const ears = earPhase === 2 ? sp.earsFlat : (earPhase === 1 ? sp.earsTwitch : sp.earsStand);
        drawGrid(ctx, ears.rows, ox + ears.ox, bodyOy + ears.oy, px, pal, useChroma);
      }

      // Main body
      drawGrid(ctx, isDoze ? sp.loaf : sp.body, ox, bodyOy, px, pal, useChroma);

      // Eyes
      const eye = EYES[eyeKey] || EYES.open;
      drawGrid(ctx, eye.rows, ox + eye.ox, bodyOy + eye.oy, px, pal, false);

      // Legs
      if (!isDoze) {
        const legs = ent.dragging ? sp.legsDangle
          : ent.ballistic ? sp.legsTuck
          : ent.walking ? (alt2 === 0 ? sp.legsWalkA : sp.legsWalkB)
          : sp.legsStand;
        drawGrid(ctx, legs, ox, oy + 8, px, pal, useChroma);
      }

      // Action props
      if (ent.pose === 'cheer' && sp.clawUp) {
        drawGrid(ctx, sp.clawUp.rows, ox + sp.clawUp.ox, bodyOy + sp.clawUp.oy, px, pal, useChroma);
        const st = alt2 === 0 ? SYMS.cheer0 : SYMS.cheer1;
        drawGrid(ctx, st.rows, ox + st.ox, bodyOy + st.oy, px, pal, false);
      } else if (isStream && sp.clawWriteA) {
        const wr = alt2 === 0 ? sp.clawWriteA : sp.clawWriteB;
        drawGrid(ctx, wr.rows, ox + wr.ox, bodyOy + wr.oy, px, pal, false);
      }

      // Species signature VFX (dragon flame / whale spout)
      if (dragonVfx) {
        const fl = alt2 === 0 ? SYMS.flame0 : SYMS.flame1;
        drawGrid(ctx, fl.rows, ox + fl.ox, bodyOy + fl.oy, px, pal, false);
      }
      if (whaleVfx) {
        const spOut = alt2 === 0 ? SYMS.spout0 : SYMS.spout1;
        drawGrid(ctx, spOut.rows, ox + spOut.ox, bodyOy + spOut.oy, px, pal, false);
      }
      if (ent.pose === 'fire') {
        const fr = alt2 === 0 ? SYMS.fire0 : SYMS.fire1;
        drawGrid(ctx, fr.rows, ox + fr.ox, bodyOy + fr.oy, px, pal, false);
      }
      if (ent.pose === 'siren') {
        const sr = alt2 === 0 ? SYMS.siren0 : SYMS.siren1;
        drawGrid(ctx, sr.rows, ox + sr.ox, bodyOy + sr.oy, px, pal, false);
      }

      // Emote symbol above head
      if (activeSym && SYMS[activeSym]) {
        const sm = SYMS[activeSym];
        drawGrid(ctx, sm.rows, ox + sm.ox, bodyOy + sm.oy, px, pal, false);
      }

      ctx.restore();
    }

    function syncEntityDom(ent) {
      if (!ent.wrap) return;
      const px = pxSize();
      const fy = worldFootY(ent);
      const drawX = ent.x - CANVAS_PAD_X * px;
      const drawY = fy + CANVAS_PAD_BOT * px;
      const rot = ent.rot.toFixed(1);
      const nextTransform = `translate3d(${Math.round(drawX)}px, ${Math.round(drawY)}px, 0) rotate(${rot}deg) scale(${ent.sqW.toFixed(3)}, ${ent.sqH.toFixed(3)})`;
      if (ent.lastTransform !== nextTransform) {
        ent.lastTransform = nextTransform;
        ent.wrap.style.transform = nextTransform;
      }
      const nextZ = String(ent.dragging ? 45 : (18 + stackDepthOf(ent) * 3));
      if (ent.lastZIndex !== nextZ) {
        ent.lastZIndex = nextZ;
        ent.wrap.style.zIndex = nextZ;
      }
    }

    function renderHabitat() {
      if (!stageEl) return;
      if (!cfg.mascotHabitat) {
        if (habitatWrap) { habitatWrap.remove(); habitatWrap = null; habitatCanvas = null; }
        return;
      }
      if (!habitatWrap) {
        habitatWrap = document.createElement('div');
        habitatWrap.className = 'agy-mascot-habitat';
        habitatCanvas = document.createElement('canvas');
        habitatCanvas.className = 'agy-mascot-canvas';
        habitatWrap.appendChild(habitatCanvas);
        stageEl.appendChild(habitatWrap);
      }
      const mode = resolveHabitatMode(cfg.mascotHabitatMode);
      const lightKind = HABITAT_LIGHT[mode] || '';
      if (lightKind) {
        habitatWrap.setAttribute('data-light', lightKind);
        if (lightKind === 'prism' && cfg.mascotThemeTint) {
          const c0 = hexToRgbTuple(cfg.themePrimary) || '164,208,255';
          const c1 = hexToRgbTuple(cfg.themeGlow) || '155,114,203';
          habitatWrap.style.setProperty('--agy-hab-c0', c0);
          habitatWrap.style.setProperty('--agy-hab-c1', c1);
        } else if (lightKind === 'warm') {
          habitatWrap.style.setProperty('--agy-hab-c0', '253,230,138');
          habitatWrap.style.setProperty('--agy-hab-c1', '242,184,75');
        } else {
          habitatWrap.style.setProperty('--agy-hab-c0', '164,208,255');
          habitatWrap.style.setProperty('--agy-hab-c1', '155,114,203');
        }
      } else {
        habitatWrap.removeAttribute('data-light');
      }
      const rows = HABITAT_SPRITES[mode] || HABITAT_SPRITES.lamp;
      const px = pxSize();
      const w = 8 * px;
      const h = rows.length * px;
      if (habitatCanvas.width !== w || habitatCanvas.height !== h) {
        habitatCanvas.width = w;
        habitatCanvas.height = h;
        habitatCanvas.style.width = w + 'px';
        habitatCanvas.style.height = h + 'px';
      }
      const ctx = habitatCanvas.getContext('2d');
      if (ctx) {
        ctx.clearRect(0, 0, w, h);
        drawGrid(ctx, rows, 0, 0, px, SHARED_COLORS, false);
      }
      habitatWrap.style.left = Math.max(8, minX() - 2) + 'px';
    }

    function renderSparks() {
      if (!fxCanvas || !fxCtx) return;
      if (!sparks.length) {
        if (fxCanvas.width > 1) {
          fxCanvas.width = 1;
          fxCanvas.height = 1;
        }
        return;
      }
      const w = Math.max(200, Math.round(stageW));
      const h = 160;
      if (fxCanvas.width !== w || fxCanvas.height !== h) {
        fxCanvas.width = w;
        fxCanvas.height = h;
        fxCanvas.style.width = w + 'px';
        fxCanvas.style.height = h + 'px';
      }
      fxCtx.clearRect(0, 0, w, h);
      for (let i = sparks.length - 1; i >= 0; i--) {
        const sp = sparks[i];
        sp.x += sp.vx;
        sp.y += sp.vy;
        sp.vy += 0.12;
        sp.life += 1;
        if (sp.life >= sp.maxLife) {
          sparks.splice(i, 1);
          continue;
        }
        fxCtx.globalAlpha = Math.max(0, 1 - sp.life / sp.maxLife);
        fxCtx.fillStyle = sp.color;
        fxCtx.fillRect(Math.round(sp.x), Math.round(h + sp.y), sp.size, sp.size);
      }
      fxCtx.globalAlpha = 1;
    }

    function renderAll() {
      if (disposed || vramReclaimed) return;
      const now = performance.now();
      for (const ent of entities) {
        if (ent.stackedOn) {
          const under = getEntity(ent.stackedOn);
          if (under) {
            ent.x = under.x + (entWidthPx(under) - entWidthPx(ent)) * 0.5;
          } else {
            ent.stackedOn = null;
          }
        }
        renderEntity(ent, now);
        syncEntityDom(ent);
      }
      renderSparks();
    }

    function hasActivePhysics() {
      return sparks.length > 0 || entities.some((e) => e.dragging || e.ballistic || Math.abs(e.sqW - 1) > 0.006 || Math.abs(e.rot) > 0.3);
    }

    function startPhysicsLoop() {
      if (dragRaf || disposed || paused) return;
      const step = () => {
        dragRaf = 0;
        if (disposed || paused) return;
        for (const ent of entities) {
          if (ent.ballistic && !ent.dragging) {
            ent.x += ent.vx;
            ent.y += ent.vy;
            ent.vy += 0.55;
            ent.rot = Math.max(-28, Math.min(28, ent.vx * 3.5));
            const lo = minX();
            const hi = maxXFor(ent);
            if (ent.x < lo) { ent.x = lo; ent.vx = Math.abs(ent.vx) * 0.65; }
            else if (ent.x > hi) { ent.x = hi; ent.vx = -Math.abs(ent.vx) * 0.65; }
            if (ent.y >= 0) {
              ent.y = 0;
              if (Math.abs(ent.vy) > 3.2) {
                ent.vy = -ent.vy * 0.34;
                ent.vx *= 0.72;
                ent.sqW = 1.18;
                ent.sqH = 0.82;
              } else {
                ent.vy = 0;
                ent.vx = 0;
                ent.ballistic = false;
                ent.sqW = 1.14;
                ent.sqH = 0.86;
              }
            }
          }
          ent.sqW += (1 - ent.sqW) * 0.24;
          ent.sqH += (1 - ent.sqH) * 0.24;
          if (!ent.dragging && !ent.ballistic) {
            ent.rot *= 0.78;
            if (Math.abs(ent.rot) < 0.2) ent.rot = 0;
          }
        }
        renderAll();
        if (hasActivePhysics()) {
          dragRaf = requestAnimationFrame(step);
        }
      };
      dragRaf = requestAnimationFrame(step);
    }

    function bindDragEvents(ent) {
      let downX = 0;
      let downY = 0;
      let startEntX = 0;
      let startEntY = 0;
      let moved = false;
      let lastX = 0;
      let lastY = 0;
      let velX = 0;
      let velY = 0;

      ent.wrap.addEventListener('pointerdown', (ev) => {
        if (ev.button === 2) return;
        ev.preventDefault();
        ev.stopPropagation();
        closeMenu();
        markActivity();
        downX = lastX = ev.clientX;
        downY = lastY = ev.clientY;
        startEntX = ent.x;
        startEntY = worldFootY(ent);
        moved = false;
        velX = 0;
        velY = 0;

        const onMove = (me) => {
          const dx = me.clientX - downX;
          const dy = me.clientY - downY;
          if (!moved && (Math.abs(dx) > 4 || Math.abs(dy) > 4)) {
            moved = true;
            dismountRiders(ent.id);
            ent.stackedOn = null;
            ent.dragging = true;
            ent.ballistic = false;
            ent.walking = false;
            ent.wrap.setAttribute('data-dragging', '1');
          }
          if (!moved) return;
          velX = (me.clientX - lastX) * 0.55 + velX * 0.45;
          velY = (me.clientY - lastY) * 0.55 + velY * 0.45;
          lastX = me.clientX;
          lastY = me.clientY;
          ent.x = clampX(ent, startEntX + dx);
          ent.y = Math.min(0, Math.max(-220, startEntY + dy));
          ent.rot = Math.max(-26, Math.min(26, velX * 2.4));
          if (Math.abs(velX) > 1.2) ent.facing = velX >= 0 ? 1 : -1;
          startPhysicsLoop();
        };

        const onUp = () => {
          window.removeEventListener('pointermove', onMove);
          window.removeEventListener('pointerup', onUp);
          window.removeEventListener('pointercancel', onUp);
          ent.wrap.removeAttribute('data-dragging');
          if (!moved) {
            triggerPoke(ent);
            startPhysicsLoop();
            return;
          }
          ent.dragging = false;
          if (!tryStackOnto(ent)) {
            ent.vx = Math.max(-10, Math.min(10, velX * 0.7));
            ent.vy = Math.max(-11, Math.min(2, velY * 0.55));
            ent.ballistic = ent.y < -2 || Math.abs(ent.vx) > 1.4 || ent.vy < -1.2;
            if (!ent.ballistic) ent.y = 0;
          }
          startPhysicsLoop();
        };

        window.addEventListener('pointermove', onMove);
        window.addEventListener('pointerup', onUp);
        window.addEventListener('pointercancel', onUp);
      });

      ent.wrap.addEventListener('contextmenu', (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        openContextMenu(ent, ev.clientX, ev.clientY);
      });
    }

    function rebuildRoster() {
      if (!stageEl) return;
      for (const old of entities) {
        if (old.wrap) old.wrap.remove();
      }
      entities.length = 0;

      const parsed = parseRoster(cfg.mascot);
      const startBase = cfg.mascotHabitat ? 54 : 24;
      parsed.species.forEach((kind, idx) => {
        const wrap = document.createElement('div');
        wrap.className = 'agy-mascot-actor-wrap';
        wrap.setAttribute('data-agy-mascot-actor', kind);
        wrap.title = (cfg.language || root.__AGY_LANG__) === 'vi'
          ? `${kind} — bấm để chọc, kéo để xếp/tung, chuột phải mở menu`
          : `${kind} — click to poke, drag to stack/toss, right-click for menu`;
        const canvas = document.createElement('canvas');
        canvas.className = 'agy-mascot-canvas';
        wrap.appendChild(canvas);
        stageEl.appendChild(wrap);
        const ent = {
          id: kind,
          kind,
          isMini: false,
          wrap,
          canvas,
          ctx: canvas.getContext('2d'),
          x: startBase + idx * 62,
          y: 0,
          vx: 0,
          vy: 0,
          rot: 0,
          sqW: 1,
          sqH: 1,
          facing: idx % 2 === 0 ? 1 : -1,
          walking: false,
          walkTarget: null,
          dragging: false,
          ballistic: false,
          stackedOn: null,
          pose: 'idle',
          poseUntil: 0,
          sym: null,
          symUntil: 0,
          nodUntil: 0,
          pokeCount: 0,
          eyeGlance: 0,
          blinkOffset: idx * 11,
        };
        bindDragEvents(ent);
        entities.push(ent);
      });

      if (parsed.minis) {
        ['cowboy', 'shades', 'wizard'].forEach((miniKind, idx) => {
          const wrap = document.createElement('div');
          wrap.className = 'agy-mascot-actor-wrap';
          wrap.setAttribute('data-agy-mascot-actor', miniKind);
          wrap.title = (cfg.language || root.__AGY_LANG__) === 'vi'
            ? `${miniKind} mini — kéo để xếp chồng tối đa 5 tầng!`
            : `${miniKind} mini — drag to stack up to 5 high!`;
          const canvas = document.createElement('canvas');
          canvas.className = 'agy-mascot-canvas';
          wrap.appendChild(canvas);
          stageEl.appendChild(wrap);
          const ent = {
            id: 'mini-' + miniKind,
            kind: miniKind,
            isMini: true,
            wrap,
            canvas,
            ctx: canvas.getContext('2d'),
            x: startBase + parsed.species.length * 60 + idx * 42,
            y: 0,
            vx: 0,
            vy: 0,
            rot: 0,
            sqW: 1,
            sqH: 1,
            facing: 1,
            walking: false,
            walkTarget: null,
            dragging: false,
            ballistic: false,
            stackedOn: null,
            pose: 'idle',
            poseUntil: 0,
            sym: null,
            symUntil: 0,
            nodUntil: 0,
            pokeCount: 0,
            eyeGlance: 0,
            blinkOffset: idx * 7 + 5,
          };
          bindDragEvents(ent);
          entities.push(ent);
        });
      }

      for (const ent of entities) {
        ent.x = clampX(ent, ent.x);
      }
      renderHabitat();
      renderAll();
    }

    function stepAutonomous(now) {
      const pollHost = (tickIdx % 5) === 0;
      const streaming = pollHost ? isHostStreaming() : wasStreaming;
      if (now - lastActivityAt > DOZE_IDLE_MS && !streaming) {
        dozing = true;
      }
      if (chromaEnabled) {
        chromaPhase = (chromaPhase + 0.03) % 1;
      }

      const err = pollHost ? hasHostError() : wasError;
      const camp = pollHost ? detectModelCamp() : lastCamp;
      if (camp !== lastCamp) {
        lastCamp = camp;
        const leader = getEntity(camp);
        if (leader && !dozing) {
          leader.sym = 'spark';
          leader.symUntil = now + 1100;
          leader.sqW = 1.1;
          leader.sqH = 0.9;
        }
      }
      if (wasStreaming && !streaming) {
        markActivity();
        for (const e of entities) {
          if (!e.isMini) {
            e.pose = err ? 'siren' : 'cheer';
            e.poseUntil = now + 2600;
            e.sym = err ? 'sweat' : 'spark';
            e.symUntil = now + 2600;
          }
        }
      } else if (!wasError && err) {
        for (const e of entities) {
          if (!e.isMini) {
            e.pose = 'siren';
            e.poseUntil = now + 2600;
            e.sym = 'sweat';
            e.symUntil = now + 2600;
          }
        }
      }
      wasStreaming = streaming;
      wasError = err;

      for (const ent of entities) {
        if (ent.poseUntil && now >= ent.poseUntil) {
          ent.pose = 'idle';
          ent.poseUntil = 0;
        }
        if (streaming && !ent.isMini && ent.pose === 'idle') {
          ent.pose = ent.kind === lastCamp ? 'stream' : 'idle';
        } else if (!streaming && ent.pose === 'stream') {
          ent.pose = 'idle';
        }
        if (ent.dragging || ent.ballistic || ent.stackedOn || dozing) continue;

        if (ent.walkTarget !== null) {
          const dx = ent.walkTarget - ent.x;
          if (Math.abs(dx) <= 3) {
            ent.x = ent.walkTarget;
            ent.walkTarget = null;
            ent.walking = false;
          } else {
            const step = ent.isMini ? 3.2 : 2.6;
            ent.x = clampX(ent, ent.x + Math.sign(dx) * step);
            ent.facing = dx >= 0 ? 1 : -1;
            ent.walking = true;

            // Check encounter with another grounded entity
            for (const other of entities) {
              if (other.id === ent.id || other.dragging || other.stackedOn || other.ballistic) continue;
              if (Math.abs(ent.x - other.x) < 26 && Math.random() < 0.18) {
                ent.walkTarget = null;
                ent.walking = false;
                const roll = Math.random();
                if (roll < 0.34 && stackDepthOf(topOfStack(other.id)) + 1 < MAX_STACK) {
                  // Auto-perch briefly
                  ent.stackedOn = topOfStack(other.id).id;
                  ent.sym = 'heart';
                  ent.symUntil = now + 1100;
                } else if (roll < 0.68) {
                  // Leapfrog jump over peer
                  ent.vx = ent.facing * 4.2;
                  ent.vy = -5.6;
                  ent.ballistic = true;
                  ent.sym = 'spark';
                  ent.symUntil = now + 900;
                  startPhysicsLoop();
                } else {
                  // Greet turn
                  ent.facing = other.x >= ent.x ? 1 : -1;
                  other.facing = -ent.facing;
                  ent.sym = 'heart';
                  other.sym = 'spark';
                  ent.symUntil = other.symUntil = now + 900;
                }
                break;
              }
            }
          }
        } else if (!streaming && tickIdx % 14 === (ent.blinkOffset % 14) && Math.random() < 0.28) {
          const span = Math.max(40, maxXFor(ent) - minX());
          ent.walkTarget = clampX(ent, minX() + Math.random() * span);
        }
      }
    }

    function onTick() {
      if (disposed || paused) return;
      tickIdx += 1;
      if (dozing && tickIdx % 4 !== 0) return;
      stepAutonomous(performance.now());
      renderAll();
    }

    function syncPowerState() {
      if (disposed) return;
      const shouldPause = document.hidden || !document.hasFocus();
      if (shouldPause === paused) {
        if (shouldPause && !vramReclaimed && hiddenSince && Date.now() - hiddenSince > VRAM_RECLAIM_MS) {
          vramReclaimed = true;
          for (const e of entities) {
            if (e.canvas) { e.canvas.width = 1; e.canvas.height = 1; }
          }
          if (fxCanvas) { fxCanvas.width = 1; fxCanvas.height = 1; }
        }
        return;
      }
      paused = shouldPause;
      if (stageEl) stageEl.setAttribute('data-paused', paused ? '1' : '0');
      if (paused) {
        hiddenSince = Date.now();
        if (tickTimer) { clearInterval(tickTimer); tickTimer = 0; }
        if (dragRaf) { cancelAnimationFrame(dragRaf); dragRaf = 0; }
      } else {
        hiddenSince = 0;
        vramReclaimed = false;
        if (!tickTimer && !disposed) {
          tickTimer = setInterval(onTick, TICK_MS);
        }
        renderHabitat();
        renderAll();
        if (hasActivePhysics()) startPhysicsLoop();
      }
    }

    function mountToComposer(targetCard, allowHop) {
      if (!targetCard || !targetCard.isConnected) return;
      if (!stageEl) {
        ensureStyle();
        stageEl = document.createElement('div');
        stageEl.className = 'agy-mascot-stage';
        stageEl.setAttribute('data-agy-mascot-stage', '1');
        stageEl.setAttribute('data-agy-owned', '1');
        stageEl.setAttribute('aria-hidden', 'true');
        fxCanvas = document.createElement('canvas');
        fxCanvas.className = 'agy-mascot-fx';
        fxCanvas.width = 1;
        fxCanvas.height = 1;
        fxCtx = fxCanvas.getContext('2d');
        stageEl.appendChild(fxCanvas);
        rebuildRoster();
      }

      const commit = () => {
        if (!targetCard.isConnected || disposed) return;
        const pos = getComputedStyle(targetCard).position;
        if (pos === 'static') targetCard.style.position = 'relative';
        targetCard.appendChild(stageEl);
        if (anchorRo) {
          try { anchorRo.disconnect(); } catch (e) {}
          anchorRo = null;
        }
        anchorEl = targetCard;
        stageW = Math.max(220, targetCard.getBoundingClientRect().width || 540);
        if (typeof ResizeObserver === 'function') {
          anchorRo = new ResizeObserver((entries) => {
            if (disposed || anchorEl !== targetCard) return;
            const cr = entries && entries[0] && entries[0].contentRect;
            const w = Math.max(220, (cr ? cr.width : targetCard.getBoundingClientRect().width) || 540);
            if (Math.abs(w - stageW) > 6) {
              stageW = w;
              for (const e of entities) e.x = clampX(e, e.x);
              renderHabitat();
              renderAll();
            }
          });
          anchorRo.observe(targetCard);
        }
        for (const e of entities) e.x = clampX(e, e.x);
        renderHabitat();
        renderAll();
      };

      if (anchorEl && anchorEl !== targetCard && allowHop && cfg.mascotHop && root.__AGY_MASCOT_HOP__) {
        root.__AGY_MASCOT_HOP__.runPaneHop({
          stageEl,
          fromCard: anchorEl,
          toCard: targetCard,
          enabled: cfg.mascotHop,
          onCommit: commit,
        });
      } else if (anchorEl !== targetCard || !stageEl.isConnected) {
        commit();
      } else {
        const nextW = Math.max(220, targetCard.getBoundingClientRect().width || 540);
        if (Math.abs(nextW - stageW) > 6) {
          stageW = nextW;
          for (const e of entities) e.x = clampX(e, e.x);
          renderHabitat();
          renderAll();
        }
      }
    }

    function ensureMounted() {
      if (disposed) return;
      if (cfg.mascot === 'off') return;
      if (anchorEl && anchorEl.isConnected && stageEl && stageEl.isConnected && anchorRo) return;
      const card = findPrimaryComposer();
      if (card) mountToComposer(card, false);
    }

    function onUserInput(ev) {
      if (disposed || paused || !entities.length) return;
      const el = ev.target;
      if (!el || !el.closest || !el.closest('.surface-composer, .surface-composer-card, [data-testid="agent-input-box"]')) return;
      markActivity();
      const now = performance.now();
      const txt = String(el.value !== undefined ? el.value : (el.textContent || '')).trimEnd();
      const tail = txt.slice(-1);
      const slash = /(?:^|\s)(\/(?:plan|compact|learn|grill-me))\b/i.exec(txt.slice(-24));

      for (const e of entities) {
        if (e.isMini) continue;
        e.nodUntil = now + 150;
        if (slash) {
          e.pose = 'cheer';
          e.poseUntil = now + 1500;
          e.sym = 'spark';
          e.symUntil = now + 1500;
        } else if (tail === '?' || tail === '？') {
          e.pose = 'tilt';
          e.poseUntil = now + 800;
          e.sym = 'q';
          e.symUntil = now + 800;
          e.rot = -8;
          startPhysicsLoop();
        } else if (tail === '!' || tail === '！') {
          e.pose = 'happy';
          e.poseUntil = now + 800;
          e.sym = 'bang';
          e.symUntil = now + 800;
          e.sqW = 1.12;
          e.sqH = 0.88;
          startPhysicsLoop();
        } else {
          e.pose = 'write';
          e.poseUntil = now + 900;
        }
      }
      renderAll();
    }

    function triggerDemo(kind) {
      if (disposed || !entities.length) return false;
      markActivity();
      const now = performance.now();
      const mains = entities.filter((e) => !e.isMini);
      const leader = mains[0] || entities[0];
      if (kind === 'stack') {
        for (const e of entities) { e.stackedOn = null; e.y = 0; e.ballistic = false; }
        const base = entities[0];
        base.x = clampX(base, stageW * 0.42);
        let prev = base;
        for (let i = 1; i < Math.min(entities.length, MAX_STACK); i++) {
          entities[i].stackedOn = prev.id;
          entities[i].x = prev.x;
          entities[i].sym = 'spark';
          entities[i].symUntil = now + 1200;
          prev = entities[i];
        }
        startPhysicsLoop();
      } else if (kind === 'unstack') {
        for (const e of entities) { e.stackedOn = null; e.y = 0; e.ballistic = false; }
        entities.forEach((e, i) => { e.x = clampX(e, 48 + i * 54); });
      } else if (kind === 'toss') {
        tossEntity(leader);
      } else if (kind === 'feedDonut') {
        feedEntity(leader, 'donut');
        startPhysicsLoop();
      } else if (kind === 'feedCoffee') {
        feedEntity(leader, 'coffee');
        startPhysicsLoop();
      } else if (kind === 'rainbow') {
        const cat = getEntity('cat') || leader;
        chromaEnabled = !chromaEnabled;
        try {
          if (chromaEnabled) localStorage.setItem(CHROMA_KEY, '1');
          else localStorage.removeItem(CHROMA_KEY);
        } catch (e) {}
        if (chromaEnabled) spawnSparks(cat.x + entWidthPx(cat) * 0.5, worldFootY(cat) - 18, 22);
        startPhysicsLoop();
      } else if (kind === 'doze') {
        dozing = true;
        lastActivityAt = now - DOZE_IDLE_MS - 1000;
      } else if (kind === 'wake') {
        dozing = false;
        lastActivityAt = now;
      } else if (kind === 'fire' || kind === 'cheer' || kind === 'siren') {
        for (const e of mains) {
          e.pose = kind;
          e.poseUntil = now + 3200;
          e.sym = kind === 'siren' ? 'sweat' : 'spark';
          e.symUntil = now + 3200;
        }
      }
      renderAll();
      return true;
    }

    function applyConfig(next) {
      if (disposed || !next || typeof next !== 'object') return;
      const prevRoster = cfg.mascot;
      const prevScale = cfg.mascotScale;
      const prevHab = cfg.mascotHabitat;
      const prevHabMode = cfg.mascotHabitatMode;
      const prevTint = cfg.mascotThemeTint;
      const prevPrimary = cfg.themePrimary;

      if (typeof next.mascot === 'string') cfg.mascot = next.mascot;
      if (typeof next.mascotHabitat === 'boolean') cfg.mascotHabitat = next.mascotHabitat;
      if (typeof next.mascotHabitatMode === 'string') cfg.mascotHabitatMode = next.mascotHabitatMode;
      if (typeof next.mascotHop === 'boolean') cfg.mascotHop = next.mascotHop;
      if (typeof next.mascotThemeTint === 'boolean') cfg.mascotThemeTint = next.mascotThemeTint;
      if (typeof next.mascotStickerMode === 'string') cfg.mascotStickerMode = next.mascotStickerMode;
      if (next.mascotScale === 2 || next.mascotScale === 3 || next.mascotScale === 4) cfg.mascotScale = next.mascotScale;
      if (typeof next.themePrimary === 'string') cfg.themePrimary = next.themePrimary;
      if (typeof next.themeGlow === 'string') cfg.themeGlow = next.themeGlow;
      if (next.language === 'en' || next.language === 'vi') {
        cfg.language = next.language;
        const isVi = cfg.language === 'vi';
        for (const ent of entities) {
          if (!ent.wrap) continue;
          ent.wrap.title = ent.isMini
            ? (isVi ? `${ent.kind} mini — kéo để xếp chồng tối đa 5 tầng!` : `${ent.kind} mini — drag to stack up to 5 high!`)
            : (isVi ? `${ent.kind} — bấm để chọc, kéo để xếp/tung, chuột phải mở menu` : `${ent.kind} — click to poke, drag to stack/toss, right-click for menu`);
        }
      }

      if (cfg.mascot === 'off') {
        if (root.__AGY_CHANNELS__?.teardown) root.__AGY_CHANNELS__.teardown('mascot');
        else dispose();
        return;
      }
      document.documentElement.setAttribute('data-agy-mascot-sticker', cfg.mascotStickerMode);
      ensureMounted();
      if (prevRoster !== cfg.mascot || prevScale !== cfg.mascotScale) {
        rebuildRoster();
      } else if (prevHab !== cfg.mascotHabitat || prevHabMode !== cfg.mascotHabitatMode || prevTint !== cfg.mascotThemeTint || prevPrimary !== cfg.themePrimary) {
        renderHabitat();
        renderAll();
      }
    }

    function getSnapshot() {
      return {
        mascot: cfg.mascot,
        habitat: cfg.mascotHabitat ? resolveHabitatMode(cfg.mascotHabitatMode) : 'off',
        chroma: chromaEnabled,
        dozing,
        paused,
        actors: entities.map((e) => ({ id: e.id, kind: e.kind, x: Math.round(e.x), y: Math.round(worldFootY(e)), stackedOn: e.stackedOn, pose: e.pose })),
      };
    }

    function dispose() {
      if (disposed) return;
      disposed = true;
      ac.abort();
      closeMenu();
      if (tickTimer) { clearInterval(tickTimer); tickTimer = 0; }
      if (syncTimer) { clearInterval(syncTimer); syncTimer = 0; }
      if (dragRaf) { cancelAnimationFrame(dragRaf); dragRaf = 0; }
      if (anchorRo) {
        try { anchorRo.disconnect(); } catch (e) {}
        anchorRo = null;
      }
      try { root.__AGY_MASCOT_HOP__?.dispose?.(); } catch (e) {}
      for (const e of entities) {
        if (e.canvas) { e.canvas.width = 1; e.canvas.height = 1; }
      }
      entities.length = 0;
      if (fxCanvas) { fxCanvas.width = 1; fxCanvas.height = 1; }
      if (stageEl) { stageEl.remove(); stageEl = null; }
      document.documentElement.removeAttribute('data-agy-mascot-sticker');
      const stEl = document.getElementById(STYLE_ID);
      if (stEl) stEl.remove();
      if (root.__AGY_MASCOT__ === api) delete root.__AGY_MASCOT__;
    }

    // Event bindings (cleaned up automatically via AbortController)
    document.addEventListener('visibilitychange', syncPowerState, { signal: ac.signal });
    window.addEventListener('blur', syncPowerState, { signal: ac.signal });
    window.addEventListener('focus', syncPowerState, { signal: ac.signal });
    document.addEventListener('input', onUserInput, { capture: true, signal: ac.signal });
    document.addEventListener('click', closeMenu, { signal: ac.signal });
    document.addEventListener('pointerdown', (ev) => {
      if (!cfg.mascotHop || !stageEl) return;
      const target = ev.target && ev.target.nodeType === 1 ? ev.target : null;
      if (!target) return;
      const card = target.closest('.surface-composer, [data-testid="agent-input-box"] .surface-composer-card, .surface-composer-card');
      if (card && card !== anchorEl && root.__AGY_MASCOT_HOP__?.shouldTransferFocus({ target, targetCard: card, currentCard: anchorEl })) {
        mountToComposer(card, true);
      }
    }, { capture: true, signal: ac.signal });

    const api = { applyConfig, triggerDemo, getSnapshot, dispose };
    root.__AGY_MASCOT__ = api;

    const initialCtx = typeof root.__AGY_CHANNELS__?.getContext === 'function'
      ? root.__AGY_CHANNELS__.getContext()
      : (typeof agyChannelConfig === 'object' ? agyChannelConfig : {});
    applyConfig(initialCtx);
    if (!disposed) {
      tickTimer = setInterval(onTick, TICK_MS);
      syncTimer = setInterval(() => {
        if (!disposed) {
          ensureMounted();
          syncPowerState();
        }
      }, 1500);
    }
    return api;
  }

  // Register with core channel manager
  if (root.__AGY_CHANNELS__ && typeof root.__AGY_CHANNELS__.register === 'function') {
    root.__AGY_CHANNELS__.register('mascot', createMascotController);
  } else {
    if (root.__AGY_MASCOT__ && typeof root.__AGY_MASCOT__.dispose === 'function') {
      root.__AGY_MASCOT__.dispose();
    }
    createMascotController();
  }
})(typeof window !== 'undefined' ? window : globalThis);
