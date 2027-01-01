(() => {
  // Never run inside user web apps opened in Antigravity's split embedded browser
  if (!window.electronNative && !document.querySelector('.agy-shell')) {
    return 'Skipped non-Antigravity page';
  }

  const STORAGE_THEME = 'agy_theme_v3';
  const STORAGE_BUBBLE = 'agy_bubble_v3';
  const STORAGE_INPUT = 'agy_input_v3';
  const STORAGE_DIMMING = 'agy_dimming_v3';
  const STORAGE_WP_ENABLED = 'agy_wp_enabled_v3';
  const STORAGE_CUSTOM_WP = 'agy_custom_wp_v3';
  const STORAGE_USER_AVATAR = 'agy_user_avatar_v3';
  const STORAGE_AGENT_AVATAR = 'agy_agent_avatar_v3';
  const STORAGE_GLASS_BLUR = 'agy_glass_blur_v3';
  const STORAGE_AVATAR_SIZE = 'agy_avatar_size_v3';
  const STORAGE_AVATAR_RADIUS = 'agy_avatar_radius_v3';
  const STORAGE_QUOTA_SIDEBAR = 'agy_quota_sidebar_v1';
  const STORAGE_QUOTA_TITLEBAR = 'agy_quota_titlebar_v1';
  const STORAGE_QUOTA_SYNC_SECONDS = 'agy_quota_sync_seconds_v1';
  const STORAGE_QUOTA_CACHE = 'agy_quota_cache_v1';
  const STORAGE_AUTO_ROTATE = 'agy_auto_rotate_v1';
  const STORAGE_AUTO_ROTATE_MIN = 'agy_auto_rotate_min_v1';
  const STORAGE_COMPACT_SIDEBAR = 'agy_compact_sidebar_v1';
  const STORAGE_AI_CARD = 'agy_ai_card_v1';
  const STORAGE_MASCOT = 'agy_mascot_v1';
  const STORAGE_MASCOT_HABITAT = 'agy_mascot_habitat_v1';
  const STORAGE_MASCOT_HABITAT_MODE = 'agy_mascot_habitat_mode_v1';
  const STORAGE_MASCOT_HOP = 'agy_mascot_hop_v1';
  const STORAGE_MASCOT_THEME_TINT = 'agy_mascot_tint_v1';
  const STORAGE_MASCOT_STICKER_MODE = 'agy_mascot_sticker_v1';
  const STORAGE_MASCOT_SCALE = 'agy_mascot_scale_v1';
  const STORAGE_WORKBENCH = 'agy_workbench_v1';
  const STORAGE_CONTEXT_MENU = 'agy_context_menu_v1';
  const STORAGE_SMOOTH_CARET = 'agy_smooth_caret_v1';
  const STORAGE_STREAM_FADE = 'agy_stream_fade_v1';
  const STORAGE_CHAT_FONT = 'agy_chat_font_v1';
  const STORAGE_CHAT_FONT_CUSTOM = 'agy_chat_font_custom_v1';
  const STORAGE_CODE_FONT = 'agy_code_font_v1';
  const STORAGE_CODE_FONT_CUSTOM = 'agy_code_font_custom_v1';
  const STORAGE_CODE_LIGATURES = 'agy_code_ligatures_v1';
  const STORAGE_CORNER_STYLE = 'agy_corner_style_v1';
  const STORAGE_PROJECT_PARTITIONS = 'agy_project_partitions_v1';
  const STORAGE_INLINE_DIFF = 'agy_inline_diff_v1';
  const STORAGE_PERIODIC_PICKER = 'agy_periodic_picker_v1';
  const STORAGE_EFFORT_SLIDER = 'agy_effort_slider_v1';
  const STORAGE_EFFORT_MEMORY = 'agy_effort_memory_v1';
  const STORAGE_TELEMETRY_BAR = 'agy_telemetry_bar_v1';
  const STORAGE_TELEMETRY_QUOTA_MODE = 'agy_telemetry_quota_mode_v1';
  const STORAGE_TELEMETRY_TTFT = 'agy_telemetry_ttft_v1';
  const STORAGE_TELEMETRY_VIAL_MODE = 'agy_telemetry_vial_mode_v1';
  const STORAGE_PERF_MODE = 'agy_perf_mode_v1';
  const STORAGE_HOST_PERF = 'agy_host_perf_v1';
  const STORAGE_BATTERY_SAVER = 'agy_battery_saver_v1';
  const STORAGE_CONTEXT_GUARD = 'agy_context_guard_v1';
  const STORAGE_COMPACT_THRESHOLD = 'agy_compact_threshold_v1';
  const STORAGE_COMPOSER_DRAFTS = 'agy_composer_drafts_v1';
  const STORAGE_STRICT_FOCUS = 'agy_strict_focus_v1';
  const STORAGE_VIDEO_WP = 'agy_video_wp_v1';
  const STORAGE_VIDEO_WP_PATH = 'agy_video_wp_path_v1';
  const STORAGE_VIDEO_WP_HIDE_STATIC = 'agy_video_wp_hide_static_v1';
  const STORAGE_CONV_OVERLAY = 'agy_conv_overlay_v1';
  const STORAGE_CONV_WIDTH_ENABLED = 'agy_conv_width_enabled_v1';
  const STORAGE_CONV_WIDTH = 'agy_conv_width_v1';
  const NATIVE_CONV_WIDTH_ROW_ID = 'agy-native-conv-width-row';
  const NATIVE_CONV_WIDTH_PRESETS = ['narrow', 'default', 'wide', 'fill'];
  const STORAGE_CONTEXT_VIAL = 'agy_context_vial_v1';
  const STORAGE_CUSTOM_CSS_ENABLED = 'agy_custom_css_enabled_v1';
  const STORAGE_FONT_WEIGHT = 'agy_font_weight_v1';
  const STORAGE_COMPACT_CHAT = 'agy_compact_chat_v1';
  const STORAGE_USER_BUBBLE_TINT = 'agy_user_bubble_tint_v1';
  const STORAGE_USER_BUBBLE_PRESET = 'agy_user_bubble_preset_v1';
  const STORAGE_USER_BUBBLE_COLOR = 'agy_user_bubble_color_v1';
  const STORAGE_USER_BUBBLE_STRENGTH = 'agy_user_bubble_strength_v1';
  const STORAGE_WORKING_BEAM = 'agy_working_beam_v1';
  const STORAGE_WORKING_BEAM_PALETTE = 'agy_working_beam_palette_v1';
  const STORAGE_WORKING_BEAM_SPEED = 'agy_working_beam_speed_v1';
  const STORAGE_QUOTA_HALO = 'agy_quota_halo_v1';
  const STORAGE_QUOTA_HALO_WINDOW = 'agy_quota_halo_window_v1';
  const STORAGE_QUOTA_HALO_TONE = 'agy_quota_halo_tone_v1';
  const STORAGE_SIDEBAR_BEAM = 'agy_sidebar_beam_v1';
  const STORAGE_SIDEBAR_BEAM_STYLE = 'agy_sidebar_beam_style_v1';
  const STORAGE_TASKBAR_BADGE = 'agy_taskbar_badge_v1';
  const STORAGE_KEEP_OUTLINE = 'agy_keep_outline_v1';
  const STORAGE_PIN_OVERVIEW = 'agy_pin_overview_v1';
  const STORAGE_SIDEBAR_PROJ_LIMIT = 'agy_sidebar_proj_limit_v1';
  const STORAGE_SSH_PASTE = 'agy_ssh_paste_v1';
  const STORAGE_PASTE_COLLAPSE = 'agy_paste_collapse_v1';
  const STORAGE_PASTE_THRESHOLD = 'agy_paste_threshold_v1';
  const STORAGE_LARGE_FILE_DROP = 'agy_large_file_drop_v1';
  const STORAGE_TRANSCRIPT_SEARCH = 'agy_transcript_search_v1';
  const STORAGE_MARKDOWN_EXPORT = 'agy_markdown_export_v1';
  const STORAGE_LANGUAGE = 'agy_language_v1';

  const HABITAT_MODES_ALL = ['auto', 'lamp', 'lantern', 'candle', 'campfire', 'crystal', 'starjar', 'cactus', 'hourglass', 'coffee', 'books', 'vinyl'];
  const CHAT_FONT_PRESETS = {
    default: '',
    'system-sans': "system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI Variable', 'Segoe UI', sans-serif",
    inter: "'Inter', 'Segoe UI', system-ui, sans-serif",
    'noto-sans': "'Noto Sans', 'Noto Sans SC', 'Segoe UI', system-ui, sans-serif",
  };
  const CODE_FONT_PRESETS = {
    default: '',
    jetbrains: "'JetBrains Mono', 'Cascadia Code', Consolas, ui-monospace, monospace",
    cascadia: "'Cascadia Code', 'JetBrains Mono', Consolas, ui-monospace, monospace",
    sfmono: "'SF Mono', Menlo, Monaco, Consolas, ui-monospace, monospace",
  };

  const CHECK_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#ffffff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>`;
  const REFRESH_ICON_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/><path d="M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16"/><path d="M16 16h5v5"/></svg>`;
  const NEXT_WP_ICON_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polygon points="5 4 15 12 5 20 5 4"/><line x1="19" y1="5" x2="19" y2="19"/></svg>`;

  const INPUT_STYLES = {
    'sync': {
      label: 'Synced Ornament Frame',
      labelVi: 'Khung họa tiết đồng bộ',
      desc: 'Follows the active theme borders & decorative SVG ornament',
      descVi: 'Tự đồng bộ viền & họa tiết SVG theo theme đang chọn'
    },
    'double_gold': {
      label: 'Amber Gold Double Border',
      labelVi: 'Viền kép Amber Gold',
      desc: 'Warm metallic amber-gold double border',
      descVi: 'Viền kép ánh kim vàng hổ phách ấm áp'
    },
    'glass': {
      label: 'Translucent Crystal Glass',
      labelVi: 'Kính Crystal trong suốt',
      desc: 'Lets more of your background artwork shine through',
      descVi: 'Tăng độ xuyên thấu để lộ rõ hình nền phía sau'
    },
    'minimal': {
      label: 'Minimal Clean',
      labelVi: 'Tối giản gọn nhẹ',
      desc: 'Sleek subtle border without top decorative stickers',
      descVi: 'Viền mảnh tinh tế, không gắn sticker trang trí phía trên'
    },
    'yn_kataware': {
      label: 'Your Name · Kataware Twilight',
      desc: 'Golden dusk, Musubi crimson cord & comet cyan frame',
      themeRef: 'Your Name Kataware Twilight'
    },
    'yn_tiamat': {
      label: 'Your Name · Comet Tiamat',
      desc: 'Splitting cyan-orchid comet prism & starlight crest',
      themeRef: 'Your Name Comet Tiamat'
    },
    'yn_musubi': {
      label: 'Your Name · Starfall Musubi',
      desc: 'Braided pink fate ribbon & starry sapphire glass',
      themeRef: 'Your Name Starfall Musubi'
    },
    'yn_horizon': {
      label: 'Your Name · Split Horizon',
      desc: 'Tokyo sky blue & Itomori golden-rose time rift frame',
      themeRef: 'Your Name Split Horizon'
    },
    'yn_shrine': {
      label: 'Your Name · Suga Shrine Light',
      desc: 'Sunlit frosted daylight glass & vermilion Kumihimo bow',
      themeRef: 'Your Name Suga Shrine'
    },
    'yn_itomori': {
      label: 'Your Name · Itomori Night',
      desc: 'Deep midnight meadow glass & twin falling star border',
      themeRef: 'Your Name Itomori Night'
    }
  };

  function findInputStyleKeyForTheme(themeName) {
    for (const [k, v] of Object.entries(INPUT_STYLES)) {
      if (v && v.themeRef === themeName) return k;
    }
    return null;
  }

  const IMAGE_FIELDS = ['customWp', 'userAvatar', 'agentAvatar'];
  const RASTER_TYPES = /^(?:image\/(?:png|jpeg|gif|webp|bmp|x-ms-bmp))$/i;
  const IMAGE_INPUT_LIMIT = 16 * 1024 * 1024;
  const IMAGE_URI_LIMIT = 8 * 1024 * 1024;
  const IMAGE_PIXEL_LIMIT = 32 * 1024 * 1024;
  const imageChecks = new Map();
  const remotePresets = new Map();
  const savedInMemory = {};
  let pendingSave = {};
  let removed = false;
  const initialConfig = typeof agyInitialConfig === 'undefined' ? {} : agyInitialConfig;
  let lastQuotaSource;
  let lastQuota;
  const bootAt = typeof window.__AGY_BOOT_AT__ === 'number'
    ? window.__AGY_BOOT_AT__
    : (window.__AGY_BOOT_AT__ = Date.now());

  function clearStartupQuotaTimer() {
    if (window.__AGY_STARTUP_QUOTA_TIMER__) {
      clearTimeout(window.__AGY_STARTUP_QUOTA_TIMER__);
      window.__AGY_STARTUP_QUOTA_TIMER__ = 0;
    }
  }

  const THEMES = sanitizePresets(/*__THEMES_PLACEHOLDER__*/{});
  const THEME_KEYS = Object.keys(THEMES);
  const DEFAULT_THEME_KEY = THEME_KEYS[0] || 'Default';
  const QUOTA_SYNC_INTERVALS = [30, 60, 180, 300, 900, 1800];
  const CONFIG_FIELDS = {
    themeName: [STORAGE_THEME, DEFAULT_THEME_KEY],
    bubbleName: [STORAGE_BUBBLE, DEFAULT_THEME_KEY],
    inputStyle: [STORAGE_INPUT, 'sync'],
    dimming: [STORAGE_DIMMING, 69, 15, 92],
    wpEnabled: [STORAGE_WP_ENABLED, true],
    customWp: [STORAGE_CUSTOM_WP, ''],
    userAvatar: [STORAGE_USER_AVATAR, ''],
    agentAvatar: [STORAGE_AGENT_AVATAR, ''],
    glassBlur: [STORAGE_GLASS_BLUR, 3, 0, 16],
    avatarSize: [STORAGE_AVATAR_SIZE, 32, 22, 52],
    avatarRadius: [STORAGE_AVATAR_RADIUS, 50, 0, 50],
    showQuotaSidebar: [STORAGE_QUOTA_SIDEBAR, true],
    showQuotaTitlebar: [STORAGE_QUOTA_TITLEBAR, true],
    quotaSyncSeconds: [STORAGE_QUOTA_SYNC_SECONDS, 60],
    autoRotate: [STORAGE_AUTO_ROTATE, true],
    autoRotateMin: [STORAGE_AUTO_ROTATE_MIN, 5],
    compactSidebar: [STORAGE_COMPACT_SIDEBAR, true],
    showAiCard: [STORAGE_AI_CARD, false],
    mascot: [STORAGE_MASCOT, 'crab'],
    mascotHabitat: [STORAGE_MASCOT_HABITAT, true],
    mascotHabitatMode: [STORAGE_MASCOT_HABITAT_MODE, 'auto'],
    mascotHop: [STORAGE_MASCOT_HOP, true],
    mascotThemeTint: [STORAGE_MASCOT_THEME_TINT, true],
    mascotStickerMode: [STORAGE_MASCOT_STICKER_MODE, 'coexist'],
    mascotScale: [STORAGE_MASCOT_SCALE, 3, 2, 4],
    workbenchEnhancer: [STORAGE_WORKBENCH, true],
    contextMenu: [STORAGE_CONTEXT_MENU, true],
    smoothCaret: [STORAGE_SMOOTH_CARET, true],
    streamFade: [STORAGE_STREAM_FADE, true],
    chatFont: [STORAGE_CHAT_FONT, 'default'],
    chatFontCustom: [STORAGE_CHAT_FONT_CUSTOM, ''],
    codeFont: [STORAGE_CODE_FONT, 'default'],
    codeFontCustom: [STORAGE_CODE_FONT_CUSTOM, ''],
    codeLigatures: [STORAGE_CODE_LIGATURES, false],
    cornerStyle: [STORAGE_CORNER_STYLE, 'balanced'],
    projectPartitions: [STORAGE_PROJECT_PARTITIONS, false],
    inlineDiff: [STORAGE_INLINE_DIFF, true],
    periodicPicker: [STORAGE_PERIODIC_PICKER, true],
    effortSlider: [STORAGE_EFFORT_SLIDER, true],
    effortMemory: [STORAGE_EFFORT_MEMORY, true],
    telemetryBar: [STORAGE_TELEMETRY_BAR, true],
    telemetryQuotaMode: [STORAGE_TELEMETRY_QUOTA_MODE, 'compact'],
    telemetryShowTtft: [STORAGE_TELEMETRY_TTFT, false],
    telemetryVialMode: [STORAGE_TELEMETRY_VIAL_MODE, 'bar'],
    performanceMode: [STORAGE_PERF_MODE, 'balanced'],
    hostPerf: [STORAGE_HOST_PERF, true],
    batterySaver: [STORAGE_BATTERY_SAVER, false],
    contextGuard: [STORAGE_CONTEXT_GUARD, false],
    compactThreshold: [STORAGE_COMPACT_THRESHOLD, 85, 60, 95],
    composerDrafts: [STORAGE_COMPOSER_DRAFTS, false],
    strictInputFocus: [STORAGE_STRICT_FOCUS, false],
    videoWallpaper: [STORAGE_VIDEO_WP, false],
    videoWallpaperPath: [STORAGE_VIDEO_WP_PATH, ''],
    videoWallpaperHideStatic: [STORAGE_VIDEO_WP_HIDE_STATIC, true],
    convOverlay: [STORAGE_CONV_OVERLAY, 0, 0, 100],
    convWidthEnabled: [STORAGE_CONV_WIDTH_ENABLED, false],
    convWidth: [STORAGE_CONV_WIDTH, 75, 30, 100],
    contextVial: [STORAGE_CONTEXT_VIAL, false],
    customCssEnabled: [STORAGE_CUSTOM_CSS_ENABLED, false],
    fontWeight: [STORAGE_FONT_WEIGHT, 0],
    compactChat: [STORAGE_COMPACT_CHAT, false],
    userBubbleTint: [STORAGE_USER_BUBBLE_TINT, false],
    userBubblePreset: [STORAGE_USER_BUBBLE_PRESET, 'accent'],
    userBubbleColor: [STORAGE_USER_BUBBLE_COLOR, '#2F75C3'],
    userBubbleStrength: [STORAGE_USER_BUBBLE_STRENGTH, 20, 10, 100],
    composerWorkingBeam: [STORAGE_WORKING_BEAM, false],
    composerWorkingBeamPalette: [STORAGE_WORKING_BEAM_PALETTE, 'gemini'],
    composerWorkingBeamSpeed: [STORAGE_WORKING_BEAM_SPEED, 100, 25, 200],
    composerQuotaHalo: [STORAGE_QUOTA_HALO, false],
    composerQuotaHaloWindow: [STORAGE_QUOTA_HALO_WINDOW, 'auto'],
    composerQuotaHaloTone: [STORAGE_QUOTA_HALO_TONE, 'semantic'],
    sidebarRunningBeam: [STORAGE_SIDEBAR_BEAM, false],
    sidebarRunningBeamStyle: [STORAGE_SIDEBAR_BEAM_STYLE, 'sweep'],
    taskbarBadge: [STORAGE_TASKBAR_BADGE, true],
    keepTurnOutline: [STORAGE_KEEP_OUTLINE, true],
    pinOverview: [STORAGE_PIN_OVERVIEW, false],
    sidebarProjectLimit: [STORAGE_SIDEBAR_PROJ_LIMIT, 0],
    sshCommandPaste: [STORAGE_SSH_PASTE, true],
    pasteCollapse: [STORAGE_PASTE_COLLAPSE, false],
    pasteCollapseThreshold: [STORAGE_PASTE_THRESHOLD, 2000, 200, 100000],
    largeFileDrop: [STORAGE_LARGE_FILE_DROP, true],
    transcriptSearch: [STORAGE_TRANSCRIPT_SEARCH, true],
    markdownExport: [STORAGE_MARKDOWN_EXPORT, true],
    language: [STORAGE_LANGUAGE, 'en']
  };
  const legacyImages = {};
  for (const key of IMAGE_FIELDS) {
    let value = initialConfig[key];
    if (value === undefined) {
      try { value = localStorage.getItem(CONFIG_FIELDS[key][0]); } catch (e) {}
    }
    if (remoteImageUrl(value)) legacyImages[key] = value;
  }

  function getUiLang(st) {
    if (st && (st.language === 'en' || st.language === 'vi')) return st.language;
    const src = st || (typeof getState === 'function' ? getState() : null);
    if (src && (src.language === 'en' || src.language === 'vi')) return src.language;
    return typeof window !== 'undefined' && window.__AGY_LANG__ === 'vi' ? 'vi' : 'en';
  }

  function tr(en, vi, lang) {
    return (lang || getUiLang()) === 'vi' ? vi : en;
  }
  window.__AGY_TR__ = (en, vi, lang) => tr(en, vi, lang || (typeof window !== 'undefined' ? window.__AGY_LANG__ : undefined));

  function inputStyleLabel(item, lang) {
    if (!item) return '';
    return (lang || getUiLang()) === 'vi' && item.labelVi ? item.labelVi : (item.label || '');
  }

  function inputStyleDesc(item, lang) {
    if (!item) return '';
    return (lang || getUiLang()) === 'vi' && item.descVi ? item.descVi : (item.desc || '');
  }

  function escapeHtml(value) {
    const entities = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
    return String(value).replace(/[&<>"']/g, (match) => entities[match]);
  }

  function imageData(value, preset = false) {
    if (typeof value !== 'string' || value.length > IMAGE_URI_LIMIT) return false;
    if (!preset && imageChecks.has(value)) return imageChecks.get(value);
    const comma = value.indexOf(',');
    const metadata = value.slice(0, comma);
    const mime = /^data:(image\/[a-z+.-]+);base64$/i.exec(metadata)?.[1];
    const body = value.slice(comma + 1);
    const valid = comma > 0 && (
      (mime && (RASTER_TYPES.test(mime) || (preset && mime === 'image/svg+xml'))
       && body.length > 0 && body.length % 4 === 0 && /^[a-z0-9+/]+={0,2}$/i.test(body))
      || (preset && metadata === 'data:image/svg+xml' && /^(?:[a-z0-9_.~!()/*-]|%[a-f0-9]{2})+$/i.test(body))
    );
    if (!preset) {
      if (imageChecks.size >= 6) imageChecks.delete(imageChecks.keys().next().value);
      imageChecks.set(value, Boolean(valid));
    }
    return Boolean(valid);
  }

  function isSafeFontCustomValue(raw) {
    if (typeof raw !== 'string' || raw.length > 160) return false;
    const t = raw.trim();
    if (!t) return true;
    if (/[\x00-\x1f\x7f;{}()\\<>`$"']|url\s*\(|expression\s*\(|@import|@charset|@font-face|@media|@layer|javascript:|data:/i.test(t)) return false;
    const segs = t.split(',').map((s) => s.trim()).filter(Boolean);
    if (segs.length > 8) return false;
    return segs.every((item) => item.length <= 64 && /^[\p{L}\p{N} _.-]+$/u.test(item));
  }

  function isValidMascotValue(raw) {
    if (typeof raw !== 'string') return false;
    const s = raw.trim();
    if (['off', 'crab', 'dual', 'minis', 'quad', 'quad-minis'].includes(s)) return true;
    if (!s.startsWith('r:') || s.length <= 2 || s.length > 34) return false;
    const body = s.slice(2);
    const speciesPart = body.endsWith('+m') ? body.slice(0, -2) : body;
    if (!speciesPart) return body.endsWith('+m');
    const seen = new Set();
    let rawTotal = 0;
    for (const tok of speciesPart.split(',')) {
      if (!/^[ckdw][0-4]$/.test(tok) || seen.has(tok[0])) return false;
      seen.add(tok[0]);
      rawTotal += Number(tok[1]);
    }
    return rawTotal <= 6;
  }

  function normalizeValue(key, value, legacy = false) {
    const [, fallback, lower, upper] = CONFIG_FIELDS[key];
    if (key === 'themeName' || key === 'bubbleName') {
      return typeof value === 'string' && Object.hasOwn(THEMES, value) ? value : undefined;
    }
    if (key === 'inputStyle') return typeof value === 'string' && Object.hasOwn(INPUT_STYLES, value) ? value : undefined;
    if (key === 'mascot') return isValidMascotValue(value) ? (value === 'dual' ? 'crab' : value.trim()) : undefined;
    if (key === 'mascotHabitatMode') return typeof value === 'string' && HABITAT_MODES_ALL.includes(value) ? value : undefined;
    if (key === 'mascotStickerMode') return value === 'coexist' || value === 'replace' ? value : undefined;
    if (key === 'chatFont') return ['default', 'system-sans', 'inter', 'noto-sans', 'custom'].includes(value) ? value : undefined;
    if (key === 'codeFont') return ['default', 'jetbrains', 'cascadia', 'sfmono', 'custom'].includes(value) ? value : undefined;
    if (key === 'chatFontCustom' || key === 'codeFontCustom') return isSafeFontCustomValue(value) ? value : undefined;
    if (key === 'cornerStyle') return ['sharp', 'balanced', 'soft'].includes(value) ? value : undefined;
    if (key === 'userBubblePreset') return ['accent', 'slate', 'ocean', 'sage', 'sand', 'plum', 'custom'].includes(value) ? value : undefined;
    if (key === 'userBubbleColor') return typeof value === 'string' && /^#[0-9a-fA-F]{6}$/.test(value.trim()) ? value.trim().toUpperCase() : undefined;
    if (key === 'composerWorkingBeamPalette') return ['gemini', 'aurora', 'colorful', 'neon', 'accent', 'quota'].includes(value) ? value : undefined;
    if (key === 'composerQuotaHaloWindow') return ['auto', '5h', 'weekly'].includes(value) ? value : undefined;
    if (key === 'composerQuotaHaloTone') return ['semantic', 'monochrome'].includes(value) ? value : undefined;
    if (key === 'sidebarRunningBeamStyle') return ['sweep', 'pulse-inner', 'pulse-outside'].includes(value) ? value : undefined;
    if (key === 'performanceMode') return ['auto', 'performance', 'balanced', 'quality'].includes(value) ? value : undefined;
    if (key === 'telemetryQuotaMode') return ['compact', 'both'].includes(value) ? value : undefined;
    if (key === 'telemetryVialMode') return ['bar', 'vial'].includes(value) ? value : undefined;
    if (key === 'language') return value === 'en' || value === 'vi' ? value : undefined;
    if (key === 'videoWallpaperPath') {
      if (typeof value !== 'string' || value.length > 512) return undefined;
      const t = value.trim();
      if (!t) return '';
      if (/[\x00-\x1f\x7f]/.test(t) || t.startsWith('\\\\') || t.startsWith('//') || !/\.(?:mp4|webm)$/i.test(t)) return undefined;
      return t;
    }
    if (IMAGE_FIELDS.includes(key)) {
      return value === '' || (key !== 'customWp' && value === 'none') || imageData(value) ? value : undefined;
    }
    if (typeof fallback === 'boolean') {
      if (legacy && (value === 'true' || value === 'false')) return value === 'true';
      return typeof value === 'boolean' ? value : undefined;
    }
    const n = legacy && typeof value === 'string' && /^-?\d+$/.test(value) ? Number(value) : value;
    if (key === 'quotaSyncSeconds') return QUOTA_SYNC_INTERVALS.includes(n) ? n : undefined;
    if (key === 'fontWeight') return [0, 300, 400, 500, 600, 700].includes(n) ? n : undefined;
    if (key === 'sidebarProjectLimit') return [-1, 0, 1, 2, 3, 4, 5, 10].includes(n) ? n : undefined;
    const inRange = key === 'autoRotateMin' ? [0, 2, 5, 10, 15, 30].includes(n) : n >= lower && n <= upper;
    return Number.isInteger(n) && inRange ? n : undefined;
  }

  function normalizeConfig(overrides, legacy = false) {
    if (!overrides || typeof overrides !== 'object' || Array.isArray(overrides)) {
      throw new TypeError('Config must be a JSON object');
    }
    const normalized = {};
    for (const [key, raw] of Object.entries(overrides)) {
      if (!Object.hasOwn(CONFIG_FIELDS, key)) {
        if (legacy) continue;
        throw new TypeError('Unknown theme config field');
      }
      const value = normalizeValue(key, raw, legacy);
      if (value === undefined) throw new TypeError('Invalid theme config field: ' + key);
      normalized[key] = value;
    }
    return normalized;
  }

  const CONFIG_ENTRIES = Object.entries(CONFIG_FIELDS);
  const CONFIG_STORAGE_KEYS = new Set(CONFIG_ENTRIES.map(([, [storage]]) => storage));
  let cachedState = null;

  function computeState() {
    const current = {};
    for (const [key, [storage, fallback]] of CONFIG_ENTRIES) {
      let saved = savedInMemory[key];
      if (saved === undefined) {
        try { saved = localStorage.getItem(storage); } catch (e) {}
      }
      current[key] = normalizeValue(key, saved, true)
        ?? normalizeValue(key, initialConfig[key], true)
        ?? (key === 'bubbleName' ? current.themeName : fallback);
    }
    return current;
  }

  function getState() {
    if (!cachedState) {
      cachedState = computeState();
    }
    return Object.assign({}, cachedState);
  }

  function compressImageFile(file, maxDim, avatar, callback) {
    if (!file.size || file.size > IMAGE_INPUT_LIMIT
        || (file.type && !RASTER_TYPES.test(file.type) && file.type !== 'image/svg+xml' && file.type !== 'image/avif')) {
      callback(null);
      return;
    }
    const source = URL.createObjectURL(file);
    const img = new Image();
    img.onerror = () => {
      URL.revokeObjectURL(source);
      callback(null);
    };
    img.onload = () => {
      let result = null;
      try {
        const { naturalWidth: w, naturalHeight: h } = img;
        if (w > 0 && h > 0 && w * h <= IMAGE_PIXEL_LIMIT) {
          const canvas = document.createElement('canvas');
          const scale = Math.min(1, maxDim / Math.max(w, h));
          canvas.width = avatar ? maxDim : Math.max(1, Math.round(w * scale));
          canvas.height = avatar ? maxDim : Math.max(1, Math.round(h * scale));
          const ctx = canvas.getContext('2d');
          if (avatar) {
            const size = Math.min(w, h);
            ctx.drawImage(img, (w - size) / 2, (h - size) / 2, size, size, 0, 0, maxDim, maxDim);
          } else {
            ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          }
          const encoded = canvas.toDataURL('image/webp', avatar ? 0.88 : 0.86);
          canvas.width = 0;
          canvas.height = 0;
          if (imageData(encoded)) result = encoded;
        }
      } catch (e) {
      } finally {
        URL.revokeObjectURL(source);
      }
      callback(result);
    };
    img.src = source;
  }

  function remoteImageUrl(value) {
    if (typeof value !== 'string' || value.length > 2048 || !value.startsWith('https://')) return null;
    try {
      const url = new URL(value);
      if (!url.username && !url.password && !url.port
          && /^[a-z0-9-]+(?:\.[a-z0-9-]+)+$/i.test(url.hostname)
          && /[a-z]$/i.test(url.hostname) && !/\.(?:local|internal|localhost|test|invalid)$/i.test(url.hostname)) return url;
    } catch (e) {}
    return null;
  }

  async function loadRemoteImage(url, avatar) {
    if (!window.confirm('Load theme image from ' + url.hostname + '?')) throw new Error('Image source was not approved');
    const lifecycle = window.__AGY_SCROLL_AC__.signal;
    const request = new AbortController();
    const abort = () => request.abort();
    lifecycle.addEventListener('abort', abort, { once: true });
    const timeout = setTimeout(abort, 15000);
    try {
      // shortcut: browser fetch requires CORS, use a credential-free native fetch only if trusted hosts need it.
      const response = await fetch(url.href, {
        credentials: 'omit', redirect: 'error', referrerPolicy: 'no-referrer', signal: request.signal
      });
      const mime = response.headers.get('content-type')?.split(';')[0].trim().toLowerCase();
      if (!response.ok || !response.body || (!RASTER_TYPES.test(mime) && mime !== 'image/svg+xml')) {
        throw new Error('Unsupported image response');
      }
      const reader = response.body.getReader();
      const chunks = [];
      let size = 0;
      try {
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          size += value.byteLength;
          if (size > IMAGE_INPUT_LIMIT) throw new Error('Image is too large');
          chunks.push(value);
        }
      } finally {
        await reader.cancel();
      }
      const file = new Blob(chunks, { type: mime });
      const encoded = await new Promise((resolve) => compressImageFile(file, avatar ? 192 : 2560, avatar, resolve));
      if (!encoded || lifecycle.aborted) throw new Error('Image could not be decoded');
      return encoded;
    } finally {
      lifecycle.removeEventListener('abort', abort);
      clearTimeout(timeout);
    }
  }

  async function importThemeConfig(parsed) {
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return normalizeConfig(parsed, true);
    const images = {};
    const candidate = { ...parsed };
    for (const key of IMAGE_FIELDS) {
      const url = remoteImageUrl(candidate[key]);
      if (url) {
        images[key] = url;
        delete candidate[key];
      }
    }
    const patch = normalizeConfig(candidate, true);
    for (const [key, url] of Object.entries(images)) {
      patch[key] = await loadRemoteImage(url, key !== 'customWp');
    }
    return patch;
  }

  function selectedRemotePresets(st) {
    return [...new Set([st.themeName, st.bubbleName])].filter(name => remotePresets.has(name));
  }

  async function loadRemotePreset(name) {
    const sources = remotePresets.get(name);
    if (!sources) return;
    const loaded = {};
    for (const [key, url] of Object.entries(sources)) {
      loaded[key] = await loadRemoteImage(url, key === 'userAvatar' || key === 'agentAvatar');
    }
    if (!removed) {
      Object.assign(THEMES[name], loaded);
      remotePresets.delete(name);
    }
  }

  function sanitizePresets(source) {
    const out = Object.create(null);
    const colors = ['primary', 'secondary', 'glow', 'secondaryGlow', 'textColor', 'borderColor', 'sidebarBg',
      'sidebarHoverBg', 'aiCardBorder', 'headerBg', 'headerBorder', 'btnBg', 'modalBg', 'cardBg', 'uiTextColor',
      'uiMutedColor', 'pillBg', 'pillHoverBg', 'pillTextColor', 'pillBorder'];
    const backgrounds = ['bg', 'frameBg', 'pureBg', 'aiCardBg', 'inputGlassBg', 'inputCardBg', 'modalHeaderBg'];
    const functions = /^(?:rgb|rgba|hsl|hsla|hwb|lab|lch|oklab|oklch|color|color-mix|(?:repeating-)?(?:linear|radial|conic)-gradient)$/i;
    const valueFor = (value, property) => {
      if (typeof value !== 'string' || value.length > 1024 || !/^[\w#.%(), +\/-]+$/.test(value)) return undefined;
      if (Array.from(value.matchAll(/([\w-]+)\(/g)).some((m) => !functions.test(m[1]))) return undefined;
      if (typeof CSS !== 'undefined' && !CSS.supports(property, value)) return undefined;
      return value;
    };
    for (const [name, preset] of Object.entries(source)) {
      if (!name || name.length > 128 || !preset || typeof preset !== 'object' || Array.isArray(preset)) continue;
      const clean = {};
      if (typeof preset.concept === 'string') clean.concept = preset.concept.slice(0, 512);
      for (const key of colors) clean[key] = valueFor(preset[key], 'color');
      for (const key of backgrounds) clean[key] = valueFor(preset[key], 'background');
      clean.innerBorder = valueFor(preset.innerBorder, 'border');
      clean.bgPosition = valueFor(preset.bgPosition, 'background-position');
      clean.headerBlur = valueFor(preset.headerBlur, 'width');
      if (typeof preset.overlayRgb === 'string' && /^\d{1,3}, *\d{1,3}, *\d{1,3}$/.test(preset.overlayRgb)) {
        clean.overlayRgb = preset.overlayRgb;
      }
      for (const key of ['isLight', 'isOrnament', 'isScroll', 'clearBackdrop', 'unifiedGlass', 'sidebarEnhanceText']) {
        clean[key] = preset[key] === true;
      }
      for (const key of ['stickerW', 'stickerH', 'stickerTop', 'stickerRight']) {
        clean[key] = Number.isInteger(preset[key]) && Math.abs(preset[key]) <= 1024 ? preset[key] : 0;
      }
      const remote = {};
      for (const key of ['wallpaper', 'sticker', 'cornerSvg', 'userAvatar', 'agentAvatar']) {
        if (imageData(preset[key], true)) clean[key] = preset[key];
        else {
          const url = remoteImageUrl(preset[key]);
          if (url) remote[key] = url;
        }
      }
      if (Object.keys(remote).length) remotePresets.set(name, remote);
      out[name] = clean;
    }
    return out;
  }

  const MAX_BLUR_CACHE = 10;

  // Convert large base64 data: URIs into tiny ~60-byte blob: Object URLs so Blink never
  // parses or inherits 700 KB CSS strings across thousands of DOM nodes.
  function toShortBlobUrl(uri) {
    if (!uri || !uri.startsWith('data:') || typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function') {
      return uri;
    }
    const cache = window.__AGY_BLOB_CACHE__ instanceof Map
      ? window.__AGY_BLOB_CACHE__
      : (window.__AGY_BLOB_CACHE__ = new Map());
    const key = `${uri.slice(0, 80)}|${uri.length}|${uri.slice(-24)}`;
    const existing = cache.get(key);
    if (existing) return existing;
    try {
      const comma = uri.indexOf(',');
      if (comma === -1) return uri;
      const meta = uri.slice(5, comma);
      const dataPart = uri.slice(comma + 1);
      const mime = (meta.split(';')[0] || 'application/octet-stream').trim();
      let blob;
      if (meta.includes(';base64')) {
        const bin = atob(dataPart);
        const bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        blob = new Blob([bytes], { type: mime });
      } else {
        blob = new Blob([decodeURIComponent(dataPart)], { type: mime });
      }
      const objUrl = URL.createObjectURL(blob);
      cache.set(key, objUrl);
      while (cache.size > 28) {
        const oldestKey = cache.keys().next().value;
        const oldUrl = cache.get(oldestKey);
        cache.delete(oldestKey);
        if (oldUrl && oldUrl.startsWith('blob:')) {
          try { URL.revokeObjectURL(oldUrl); } catch (e) {}
        }
      }
      return objUrl;
    } catch (e) {
      return uri;
    }
  }

  function putBlurCache(key, val) {
    const cache = window.__AGY_BLUR_CACHE__ || (window.__AGY_BLUR_CACHE__ = new Map());
    if (cache.has(key)) cache.delete(key);
    cache.set(key, val);
    while (cache.size > MAX_BLUR_CACHE) {
      const oldestKey = cache.keys().next().value;
      const oldVal = cache.get(oldestKey);
      cache.delete(oldestKey);
      if (typeof oldVal === 'string' && oldVal.startsWith('blob:')) {
        try { URL.revokeObjectURL(oldVal); } catch (e) {}
      }
    }
  }

  function flushMetricsStyle() {
    const ms = window.__AGY_METRICS_STATE__ || (window.__AGY_METRICS_STATE__ = {
      glassBg: '',
      beforeClip: '',
      holeClip: ''
    });
    let css = '';
    if (ms.glassBg || ms.beforeClip) {
      css += '.agy-shell::before{';
      if (ms.glassBg) css += `background-image:${ms.glassBg}!important;`;
      if (ms.beforeClip) css += `clip-path:${ms.beforeClip}!important;`;
      css += '}';
    }
    if (ms.holeClip) {
      css += `body[data-has-browser-hole="true"] .agy-shell[data-agy-hole-active="1"]::after{clip-path:${ms.holeClip}!important;}`;
    }
    if (css === window.__AGY_LAST_METRICS_CSS__) return;
    window.__AGY_LAST_METRICS_CSS__ = css;
    let el = document.getElementById('antigravity-custom-theme-metrics');
    if (!el) {
      el = document.createElement('style');
      el.id = 'antigravity-custom-theme-metrics';
      document.head.appendChild(el);
    }
    el.textContent = css;
  }

  // Pre-bake L-shaped header/sidebar glass blur (debounced + LRU-capped + blob: URL) to avoid per-frame GPU backdrop readback
  function syncPrebakedGlass(wpUrl, overlayRgb, overlayAlpha, tintBg, blurStr, deferMs = 0) {
    if (window.__AGY_BLUR_TIMER__) {
      clearTimeout(window.__AGY_BLUR_TIMER__);
      window.__AGY_BLUR_TIMER__ = 0;
    }
    const ms = window.__AGY_METRICS_STATE__ || (window.__AGY_METRICS_STATE__ = { glassBg: '', beforeClip: '', holeClip: '' });
    if (!wpUrl) {
      window.__AGY_BLUR_GEN__ = (window.__AGY_BLUR_GEN__ || 0) + 1;
      ms.glassBg = '';
      flushMetricsStyle();
      return;
    }
    const key = `${wpUrl.slice(0, 64)}|${wpUrl.length}|${overlayRgb}|${overlayAlpha.toFixed(3)}|${tintBg}|${blurStr}`;
    const cache = window.__AGY_BLUR_CACHE__ instanceof Map
      ? window.__AGY_BLUR_CACHE__
      : (window.__AGY_BLUR_CACHE__ = new Map());
    const gen = (window.__AGY_BLUR_GEN__ = (window.__AGY_BLUR_GEN__ || 0) + 1);
    const cached = cache.get(key);
    if (cached) {
      putBlurCache(key, cached);
      ms.glassBg = 'url("' + cached + '")';
      flushMetricsStyle();
      return;
    }

    const runBake = () => {
      if (window.__AGY_BLUR_GEN__ !== gen) return;
      const img = new Image();
      img.onload = () => {
        if (window.__AGY_BLUR_GEN__ !== gen) return;
        try {
          const w = 640;
          const h = Math.max(180, Math.min(1280, Math.round((img.naturalHeight || 1440) * (w / (img.naturalWidth || 2560)))));
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          if (!ctx) return;
          const pxMatch = String(blurStr !== undefined ? blurStr : '3px').match(/(\d+(?:\.\d+)?)/);
          const scaledBlur = Math.max(0, Math.min(16, Math.round((pxMatch ? parseFloat(pxMatch[1]) : 3) * 0.75)));
          ctx.filter = scaledBlur > 0 ? `blur(${scaledBlur}px)` : 'none';
          ctx.drawImage(img, -12, -12, w + 24, h + 24);
          ctx.filter = 'none';
          ctx.fillStyle = `rgba(${overlayRgb}, ${overlayAlpha})`;
          ctx.fillRect(0, 0, w, h);
          if (tintBg) {
            ctx.fillStyle = tintBg;
            ctx.fillRect(0, 0, w, h);
          }
          const applyBakedUrl = (bakedUrl) => {
            canvas.width = 0;
            canvas.height = 0;
            if (!bakedUrl || window.__AGY_BLUR_GEN__ !== gen) {
              if (bakedUrl && bakedUrl.startsWith('blob:')) {
                try { URL.revokeObjectURL(bakedUrl); } catch (e) {}
              }
              return;
            }
            putBlurCache(key, bakedUrl);
            const curMs = window.__AGY_METRICS_STATE__ || (window.__AGY_METRICS_STATE__ = { glassBg: '', beforeClip: '', holeClip: '' });
            curMs.glassBg = 'url("' + bakedUrl + '")';
            flushMetricsStyle();
          };
          if (typeof canvas.toBlob === 'function' && typeof URL.createObjectURL === 'function') {
            canvas.toBlob((blob) => {
              if (blob) applyBakedUrl(URL.createObjectURL(blob));
              else applyBakedUrl(canvas.toDataURL('image/webp', 0.85));
            }, 'image/webp', 0.85);
          } else {
            applyBakedUrl(canvas.toDataURL('image/webp', 0.85));
          }
        } catch (e) {}
      };
      img.src = wpUrl;
    };

    if (deferMs > 0) {
      window.__AGY_BLUR_TIMER__ = setTimeout(runBake, deferMs);
    } else {
      runBake();
    }
  }

  function persistThemeConfig(patch, debounce) {
    if (typeof window.agySaveThemeConfig !== 'function' || !Object.keys(patch).length) return;
    Object.assign(pendingSave, patch);
    clearTimeout(window.__AGY_SAVE_TIMER__);
    const flush = () => {
      window.__AGY_SAVE_TIMER__ = 0;
      const outgoing = pendingSave;
      pendingSave = {};
      try { window.agySaveThemeConfig(JSON.stringify(outgoing)); } catch (e) {}
    };
    if (debounce) window.__AGY_SAVE_TIMER__ = setTimeout(flush, 200);
    else flush();
  }

  function applyTheme(overrides = {}, opts = {}) {
    if (removed) return;
    const patch = normalizeConfig(overrides);
    const st = { ...getState(), ...patch, ...(opts.skipSave ? pendingSave : {}) };
    const storagePatch = opts.initial ? st : opts.skipSave ? { ...patch, ...pendingSave } : patch;
    for (const [key, value] of Object.entries(storagePatch)) {
      if (Object.hasOwn(legacyImages, key)) {
        if (opts.initial || opts.fromAutoRotate) continue;
        if (Object.hasOwn(patch, key)) delete legacyImages[key];
      }
      try {
        localStorage.setItem(CONFIG_FIELDS[key][0], String(value));
        delete savedInMemory[key];
      } catch (e) {
        savedInMemory[key] = value;
      }
    }
    cachedState = null;
    if (!opts.skipSave) persistThemeConfig(patch, Boolean(opts.debounceSave));
    const aiCardToggle = document.getElementById('agy-ai-card-toggle');
    if (aiCardToggle) aiCardToggle.checked = st.showAiCard;
    const quotaSyncSelect = document.getElementById('agy-quota-sync-select');
    if (quotaSyncSelect) quotaSyncSelect.value = String(st.quotaSyncSeconds);
    const restorePreset = document.getElementById('agy-restore-preset-images');
    if (restorePreset) restorePreset.hidden = !selectedRemotePresets(st).length;
    const restoreSaved = document.getElementById('agy-restore-saved-images');
    if (restoreSaved) restoreSaved.hidden = !Object.keys(legacyImages).length;
    if (typeof syncConvWidthControls === 'function') syncConvWidthControls(st);

    const mainTheme = THEMES[st.themeName] || THEMES[DEFAULT_THEME_KEY] || {};
    const bubbleTheme = THEMES[st.bubbleName] || mainTheme;
    const rawWpUrl = st.customWp || mainTheme.wallpaper || '';
    const wpUrl = toShortBlobUrl(rawWpUrl);
    const hideStaticWp = Boolean(
      st.wpEnabled &&
      st.videoWallpaper &&
      String(st.videoWallpaperPath || '').trim() &&
      st.videoWallpaperHideStatic
    );
    const effectiveWpUrl = hideStaticWp ? '' : wpUrl;

    const oldLegacy = document.getElementById('antigravity-ho-ly-chibi-theme');
    if (oldLegacy) oldLegacy.remove();

    let styleEl = document.getElementById('antigravity-custom-theme-active');
    if (!styleEl) {
      styleEl = document.createElement('style');
      styleEl.id = 'antigravity-custom-theme-active';
      document.head.appendChild(styleEl);
    }

    const overlayAlpha = mainTheme.clearBackdrop
      ? Math.min(0.92, Math.max(0.0, ((st.dimming - 10) / 82) * 0.85))
      : Math.min(0.92, Math.max(0.12, (st.dimming / 100) * 0.78));
    const overlayRgb = mainTheme.overlayRgb || '10, 7, 6';
    const bgPosition = mainTheme.bgPosition || 'center center';
    const secondaryGlowStop = mainTheme.secondaryGlow
      ? `, radial-gradient(circle at 22% 72%, ${mainTheme.secondaryGlow} 0%, transparent 55%)`
      : '';

    let bgLayers = '';
    if (effectiveWpUrl) {
      bgLayers = mainTheme.clearBackdrop
        ? `linear-gradient(180deg, rgba(${overlayRgb}, ${overlayAlpha}) 0%, rgba(${overlayRgb}, ${overlayAlpha}) 100%), url("${effectiveWpUrl}")`
        : `radial-gradient(circle at 75% 40%, ${mainTheme.glow} 0%, transparent 65%)${secondaryGlowStop}, linear-gradient(180deg, rgba(${overlayRgb}, ${overlayAlpha * 0.85}) 0%, rgba(${overlayRgb}, ${overlayAlpha}) 100%), url("${effectiveWpUrl}")`;
    } else if (hideStaticWp) {
      // Solid theme-polarity base so the live video plays without static artwork ghosting.
      bgLayers = `linear-gradient(180deg, rgb(${overlayRgb}) 0%, rgb(${overlayRgb}) 100%)`;
    } else {
      bgLayers = mainTheme.pureBg || `radial-gradient(circle at 75% 30%, ${mainTheme.glow} 0%, transparent 60%), linear-gradient(160deg, rgba(${overlayRgb}, 0.96) 0%, #070910 100%)`;
    }

    const wpCss = st.wpEnabled ? `
      .agy-shell {
        background-image: ${bgLayers} !important;
        background-size: cover !important;
        background-position: ${bgPosition} !important;
        background-repeat: no-repeat !important;
        image-rendering: auto !important;
      }
      .agy-sheet,
      .agy-inset-shell,
      .browser-hole-opaque,
      [data-main-content-body="true"],
      [data-side-panel-body="true"],
      .bg-\\[var\\(--shell-canvas\\)\\],
      .agy-shell div.absolute.bottom-0.pointer-events-none,
      .agy-shell [class*="z-50"] .pointer-events-none.right-full,
      .agy-shell [data-main-content-body="true"] .bg-background,
      .agy-shell [data-side-panel-body="true"] .bg-background,
      .agy-shell [data-testid="sidebar-split"] .bg-background {
        background: transparent !important;
        background-color: transparent !important;
        background-image: none !important;
      }
      /* Browser split-pane hole cutout: keep wallpaper & L-glass visible outside [data-browser-hole] without covering live BrowserView */
      body[data-has-browser-hole="true"] .agy-shell[data-agy-hole-active="1"]::after {
        content: "";
        position: absolute;
        inset: 0;
        z-index: 0;
        pointer-events: none;
        background-image: ${bgLayers};
        background-size: cover;
        background-position: ${bgPosition};
        background-repeat: no-repeat;
        clip-path: var(--agy-hole-clip, none);
        will-change: transform;
      }
      body[data-has-browser-hole="true"] .agy-shell[data-agy-hole-active="1"] > :not([data-has-browser-hole="true"]):not([data-browser-hole]:not([data-browser-hole="false"])):not(.settings-modal-container),
      body[data-has-browser-hole="true"] .agy-shell[data-agy-hole-active="1"] .browser-hole-opaque:not([data-has-browser-hole="true"]),
      body[data-has-browser-hole="true"] .agy-shell[data-agy-hole-active="1"] [data-pane-id]:not([data-has-browser-hole="true"]),
      body[data-has-browser-hole="true"] .agy-shell[data-agy-hole-active="1"] [data-tiling-pane]:not([data-has-browser-hole="true"]),
      body[data-has-browser-hole="true"] .agy-shell[data-agy-hole-active="1"] [data-main-content-header]:not([data-has-browser-hole="true"]),
      body[data-has-browser-hole="true"] .agy-shell[data-agy-hole-active="1"] [data-side-panel-strip]:not([data-has-browser-hole="true"]) {
        background: transparent !important;
        background-color: transparent !important;
        background-image: none !important;
      }
      body[data-has-browser-hole="true"] .agy-shell[data-agy-hole-active="1"] :is([data-main-content-body], [data-side-panel-body]):not([data-has-browser-hole="true"]) {
        box-shadow: none !important;
      }
      body[data-has-browser-hole="true"] .agy-shell[data-agy-hole-active="1"] [data-split-sash] {
        background: rgba(56, 189, 248, 0.14) !important;
        background-image: none !important;
      }
    ` : `
      .agy-shell {
        background: #111113 !important;
      }
    `;

    const defaultCornerSvg = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 40 40'%3E%3Cpath d='M2 20 L2 6 Q2 2 6 2 L20 2' stroke='%23fbbf24' stroke-width='1.5' fill='none' opacity='0.65'/%3E%3Ccircle cx='6' cy='6' r='2' fill='%23fbbf24' opacity='0.75'/%3E%3C/svg%3E";
    const cornerFiligreeUrl = toShortBlobUrl(bubbleTheme.cornerSvg || defaultCornerSvg);
    const stickerUrl = toShortBlobUrl(bubbleTheme.sticker || '');

    const inputStyleDef = INPUT_STYLES[st.inputStyle] || INPUT_STYLES.sync;
    const hasExplicitComposerTheme = Boolean(inputStyleDef.themeRef && Object.hasOwn(THEMES, inputStyleDef.themeRef));
    const composerTheme = hasExplicitComposerTheme ? THEMES[inputStyleDef.themeRef] : bubbleTheme;
    const composerStickerUrl = toShortBlobUrl(composerTheme.sticker || '');

    const bubbleStickerCss = stickerUrl ? (bubbleTheme.isOrnament ? `
      .group\\/user-input-step {
        padding-top: 18px !important;
      }
      .agy-user-bubble-frame::before {
        content: "";
        position: absolute;
        top: ${bubbleTheme.stickerTop}px;
        right: ${bubbleTheme.stickerRight}px;
        width: ${bubbleTheme.stickerW}px;
        height: ${bubbleTheme.stickerH}px;
        background-image: url("${stickerUrl}");
        background-size: contain;
        background-position: center;
        background-repeat: no-repeat;
        z-index: 25;
        pointer-events: none;
      }
    ` : `
      .group\\/user-input-step {
        padding-top: ${Math.max(36, Math.abs(bubbleTheme.stickerTop) + 8)}px !important;
      }
      .agy-user-bubble-frame::before {
        content: "";
        position: absolute;
        top: ${bubbleTheme.stickerTop}px;
        right: ${bubbleTheme.stickerRight}px;
        width: ${bubbleTheme.stickerW}px;
        height: ${bubbleTheme.stickerH}px;
        background-image: url("${stickerUrl}");
        background-size: contain;
        background-position: bottom center;
        background-repeat: no-repeat;
        z-index: 25;
        pointer-events: none;
      }
    `) : `
      .agy-user-bubble-frame::before { display: none !important; }
    `;

    const showInputSticker = st.inputStyle !== 'minimal' && composerStickerUrl;
    const inputStickerCss = `
      .surface-composer::after { display: none !important; }
      ${showInputSticker ? (composerTheme.isOrnament ? `
      .surface-composer {
        margin-top: 16px !important;
        overflow: visible !important;
      }
      .surface-composer::before {
        content: "";
        position: absolute;
        top: ${composerTheme.stickerTop}px;
        right: 16px;
        width: ${composerTheme.stickerW + 8}px;
        height: ${composerTheme.stickerH + 2}px;
        background-image: url("${composerStickerUrl}");
        background-size: contain;
        background-position: center;
        background-repeat: no-repeat;
        z-index: 30;
        pointer-events: none;
      }
      ` : `
      .surface-composer {
        margin-top: 28px !important;
        overflow: visible !important;
      }
      .surface-composer::before {
        content: "";
        position: absolute;
        top: ${composerTheme.stickerTop - 4}px;
        right: 16px;
        width: ${composerTheme.stickerW + 6}px;
        height: ${composerTheme.stickerH + 6}px;
        background-image: url("${composerStickerUrl}");
        background-size: contain;
        background-position: bottom center;
        background-repeat: no-repeat;
        z-index: 30;
        pointer-events: none;
      }
      `) : `
      .surface-composer::before { display: none !important; }
      `}
    `;

    const inputCardBg =
      st.inputStyle === 'glass'
        ? (composerTheme.inputGlassBg || 'rgba(20, 15, 13, 0.52)')
        : st.inputStyle === 'double_gold'
        ? 'linear-gradient(145deg, rgba(44, 28, 20, 0.90) 0%, rgba(24, 15, 12, 0.92) 100%)'
        : (composerTheme.inputCardBg || 'rgba(28, 19, 16, 0.88)');

    const inputOuterBorder =
      st.inputStyle === 'double_gold'
        ? 'linear-gradient(135deg, #f59e0b 0%, rgba(217, 119, 6, 0.35) 50%, #fbbf24 100%)'
        : composerTheme.frameBg;

    const sidebarBg = mainTheme.sidebarBg || 'rgba(14, 10, 8, 0.68)';
    const sidebarHoverBg = mainTheme.sidebarHoverBg || 'rgba(255, 255, 255, 0.08)';
    const btnBg = mainTheme.btnBg || 'rgba(48, 30, 22, 0.62)';
    const modalBg = mainTheme.modalBg || 'rgba(14, 12, 12, 0.96)';
    const innerBubbleBorder = bubbleTheme.isScroll
      ? '2px solid #78350f'
      : (bubbleTheme.innerBorder || '1px solid rgba(255, 255, 255, 0.06)');

    const isLight = Boolean(mainTheme.isLight);
    const uiInk = mainTheme.uiTextColor || (isLight ? '#0f172a' : 'rgba(248, 250, 252, 0.96)');
    const uiMutedInk = mainTheme.uiMutedColor || (isLight ? '#334155' : 'rgba(241, 245, 249, 0.92)');
    const uiShadow = isLight ? 'none' : '0 1px 4px rgba(0, 0, 0, 0.92), 0 0 8px rgba(0, 0, 0, 0.68)';
    const pillBg = mainTheme.pillBg || (isLight ? 'rgba(255, 255, 255, 0.78)' : 'rgba(6, 11, 24, 0.78)');
    const pillHoverBg = mainTheme.pillHoverBg || (isLight ? 'rgba(255, 255, 255, 0.94)' : 'rgba(10, 18, 38, 0.92)');
    const pillText = mainTheme.pillTextColor || (isLight ? '#0f172a' : '#f8fafc');
    const pillBorder = mainTheme.pillBorder || (isLight ? 'rgba(15, 23, 42, 0.16)' : 'rgba(255, 255, 255, 0.16)');
    const pillSourceTheme = hasExplicitComposerTheme ? composerTheme : mainTheme;
    const isComposerLight = st.inputStyle === 'double_gold' ? false : Boolean(composerTheme.isLight);
    const composerInk = isComposerLight ? (composerTheme.uiTextColor || '#0f172a') : 'rgba(248, 250, 252, 0.96)';
    const compPillLight = Boolean(pillSourceTheme.isLight);
    const compPillBg = pillSourceTheme.pillBg || (compPillLight ? 'rgba(255, 255, 255, 0.78)' : 'rgba(6, 11, 24, 0.78)');
    const compPillHoverBg = pillSourceTheme.pillHoverBg || (compPillLight ? 'rgba(255, 255, 255, 0.94)' : 'rgba(10, 18, 38, 0.92)');
    const compPillText = pillSourceTheme.pillTextColor || (compPillLight ? '#0f172a' : '#f8fafc');
    const compPillBorder = pillSourceTheme.pillBorder || (compPillLight ? 'rgba(15, 23, 42, 0.16)' : 'rgba(255, 255, 255, 0.16)');
    const compHoverBorder = pillSourceTheme.borderColor || mainTheme.borderColor;
    const preCodeBg = isLight ? `rgba(${overlayRgb}, 0.72)` : `rgba(${overlayRgb}, 0.56)`;

    const effectiveUserAvatar = toShortBlobUrl(st.userAvatar === 'none' ? '' : (st.userAvatar || mainTheme.userAvatar || ''));
    const effectiveAgentAvatar = toShortBlobUrl(st.agentAvatar === 'none' ? '' : (st.agentAvatar || mainTheme.agentAvatar || ''));
    const avSize = Math.min(52, Math.max(22, Number(st.avatarSize) || 32));
    const avAgentSize = Math.max(22, avSize - 2);
    const avRadius = Math.min(50, Math.max(0, Number.isFinite(Number(st.avatarRadius)) ? Number(st.avatarRadius) : 50));

    const avatarCss = `
      ${effectiveUserAvatar ? `
      .agy-shell [data-testid="user-message"] {
        position: relative !important;
        padding-right: ${avSize + 10}px !important;
      }
      .agy-shell [data-testid="user-message"]::after {
        content: "";
        position: absolute;
        right: 0;
        bottom: 6px;
        width: ${avSize}px;
        height: ${avSize}px;
        border-radius: ${avRadius}%;
        background-image: url("${effectiveUserAvatar}");
        background-size: cover;
        background-position: center;
        border: 1.5px solid ${mainTheme.primary};
        box-shadow: 0 2px 10px rgba(0, 0, 0, 0.4), 0 0 8px ${mainTheme.glow};
        pointer-events: none;
      }
      ` : ''}
      ${effectiveAgentAvatar ? `
      .agy-shell [data-testid="agent-response"] {
        position: relative !important;
        padding-left: ${avAgentSize + 22}px !important;
        min-height: ${avAgentSize + 20}px !important;
      }
      .agy-shell [data-testid="agent-response"]::before {
        content: "";
        position: absolute;
        top: 12px;
        left: 12px;
        width: ${avAgentSize}px;
        height: ${avAgentSize}px;
        border-radius: ${avRadius}%;
        background-image: url("${effectiveAgentAvatar}");
        background-size: cover;
        background-position: center;
        border: 1.5px solid ${mainTheme.secondary || mainTheme.primary};
        box-shadow: 0 2px 10px rgba(0, 0, 0, 0.4), 0 0 8px ${mainTheme.secondaryGlow || mainTheme.glow};
        pointer-events: none;
      }
      ` : ''}
    `;

    const sidebarActiveBorder = mainTheme.borderColor || pillBorder;
    const sidebarEnhanceCss = isLight ? `
      .agy-shell .bg-sidebar:not(.surface-opaque) a,
      .agy-shell .bg-sidebar:not(.surface-opaque) span,
      .agy-shell .bg-sidebar:not(.surface-opaque) button,
      .agy-shell .agy-sidebar-row a,
      .agy-shell .agy-sidebar-row span,
      .agy-shell .agy-sidebar-row button,
      .agy-shell .agy-sidebar-row input {
        color: ${uiInk};
      }
      .agy-shell .bg-sidebar:not(.surface-opaque) .text-foreground,
      .agy-shell .agy-sidebar-row .text-foreground {
        color: ${uiInk} !important;
      }
      .agy-shell .bg-sidebar:not(.surface-opaque) .text-muted-foreground,
      .agy-shell .bg-sidebar:not(.surface-opaque) .text-secondary-foreground,
      .agy-shell .bg-sidebar:not(.surface-opaque) .text-muted-foreground span,
      .agy-shell .agy-sidebar-row .text-muted-foreground,
      .agy-shell .agy-sidebar-row .text-secondary-foreground,
      .agy-shell .agy-sidebar-row .text-muted-foreground span {
        color: ${uiMutedInk} !important;
      }
      :root body .agy-shell .agy-sidebar-row.agy-sidebar-row[data-selected="true"] {
        background: ${pillHoverBg} !important;
        background-color: ${pillHoverBg} !important;
        --row-bg: ${pillHoverBg} !important;
        color: ${uiInk} !important;
        box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.92), inset 0 0 0 1px ${sidebarActiveBorder}, 0 2px 8px rgba(15, 23, 42, 0.08) !important;
      }
      :root body .agy-shell .agy-sidebar-row.agy-sidebar-row:not([data-selected="true"]):hover {
        background: ${pillBg} !important;
        background-color: ${pillBg} !important;
        --row-bg: ${pillBg} !important;
      }
      :root body .agy-shell .agy-sidebar-row.bg-sidebar-secondary\\/50 {
        background: ${pillBg} !important;
        background-color: ${pillBg} !important;
        --row-bg: ${pillBg} !important;
        box-shadow: inset 0 0 0 1px ${pillBorder} !important;
      }
      .agy-shell .agy-sidebar-row > a:hover {
        background: transparent !important;
      }
      :root body .agy-shell .bg-sidebar:not(.surface-opaque) :not(.agy-sidebar-row).bg-sidebar-secondary,
      :root body .agy-shell .bg-sidebar:not(.surface-opaque) [data-testid="subagent-node"].bg-secondary {
        background: ${pillHoverBg} !important;
        background-color: ${pillHoverBg} !important;
        box-shadow: inset 0 0 0 1px ${sidebarActiveBorder} !important;
      }
      .agy-shell .bg-sidebar:not(.surface-opaque) :not(.agy-sidebar-row).hover\\:bg-sidebar-muted:hover {
        background: ${sidebarHoverBg} !important;
        background-color: ${sidebarHoverBg} !important;
      }
      :root body .agy-shell .agy-sidebar-raised {
        background: ${btnBg} !important;
        background-color: ${btnBg} !important;
        color: ${uiInk} !important;
        box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.9), inset 0 0 0 1px ${sidebarActiveBorder}, 0 2px 8px rgba(15, 23, 42, 0.08) !important;
      }
      :root body .agy-shell :is(.agy-sidebar-row, [data-testid="conversation-row-history"]) .agy-row-actions::before,
      :root body .agy-shell .agy-sidebar-row .agy-row-shortcut-badge::before {
        background: var(--row-bg, ${pillBg}) !important;
      }
      :root body .agy-shell :is(.agy-sidebar-row, [data-testid="conversation-row-history"]) .agy-status-overflow {
        background: ${pillHoverBg} !important;
        box-shadow: 0 0 0 1px ${pillBorder} !important;
      }
      :root body .agy-shell [data-testid="conversation-row-history"][data-selected="true"] {
        background: ${pillHoverBg} !important;
        background-color: ${pillHoverBg} !important;
        --row-bg: ${pillHoverBg} !important;
        color: ${uiInk} !important;
        box-shadow: inset 0 0 0 1px ${sidebarActiveBorder} !important;
      }
      :root body .agy-shell [data-testid="conversation-row-history"]:not([data-selected="true"]):hover {
        background: ${pillBg} !important;
        background-color: ${pillBg} !important;
        --row-bg: ${pillBg} !important;
      }
    ` : (mainTheme.sidebarEnhanceText ? `
      .agy-shell .bg-sidebar:not(.surface-opaque) .text-muted-foreground,
      .agy-shell .bg-sidebar:not(.surface-opaque) .text-secondary-foreground {
        color: ${uiMutedInk} !important;
      }
    ` : '');

    const aiCardBorder = mainTheme.aiCardBorder || (isLight ? 'rgba(15, 23, 42, 0.12)' : 'rgba(255, 255, 255, 0.1)');
    const aiCardCss = `
      .agy-shell [data-testid="agent-response"] {
        background: ${st.showAiCard ? (mainTheme.aiCardBg || preCodeBg) : 'transparent'} !important;
        ${isLight ? `color: ${uiInk} !important;` : ''}
        backdrop-filter: none !important;
        border: ${st.showAiCard ? `1px solid ${aiCardBorder}` : 'none'} !important;
        border-radius: ${st.showAiCard ? '14px' : '0'} !important;
        padding: ${st.showAiCard ? '12px 16px' : '2px 0'} !important;
        box-sizing: border-box !important;
        box-shadow: none !important;
        overflow: ${st.showAiCard ? 'hidden' : 'visible'} !important;
        ${!st.showAiCard && !isLight ? 'text-shadow: 0 1px 3px rgba(0, 0, 0, 0.88);' : ''}
      }
      ${!st.showAiCard ? `
      .agy-shell [data-testid="agent-response"] pre,
      .agy-shell [data-testid="agent-response"] .md-table-frame {
        background: ${preCodeBg} !important;
        border: 1px solid ${aiCardBorder} !important;
        border-radius: 10px !important;
        text-shadow: none;
      }
      ` : ''}
      .agy-shell [data-testid="agent-response"] .md-table-bleed,
      .agy-shell [data-testid="agent-response"] .md-table-host {
        width: 100% !important;
        min-width: 0 !important;
        max-width: 100% !important;
        margin-left: 0 !important;
        margin-right: 0 !important;
        margin-inline: 0 !important;
        left: auto !important;
        right: auto !important;
        transform: none !important;
        box-sizing: border-box !important;
      }
      .agy-shell [data-testid="agent-response"] .md-table-scroll {
        display: block !important;
        width: 100% !important;
        min-width: 0 !important;
        max-width: 100% !important;
        overflow-x: auto !important;
        overflow-y: hidden !important;
        padding-left: 0 !important;
        padding-right: 0 !important;
        padding-bottom: 2px !important;
        box-sizing: border-box !important;
        /* Keep standard scrollbar-width: auto so Chromium does not disable ::-webkit-scrollbar */
        scrollbar-width: auto !important;
        scrollbar-color: auto !important;
      }
      .agy-shell [data-testid="agent-response"] .md-table-frame {
        /* .md-table-frame sits INSIDE .md-table-scroll; forcing width:100% + overflow:hidden hid overflow from .md-table-scroll */
        width: fit-content !important;
        min-width: 100% !important;
        max-width: none !important;
        margin: 0 !important;
        transform: none !important;
        box-sizing: border-box !important;
      }
      .agy-shell [data-testid="agent-response"] :is(.md-math-display, .katex-display) {
        display: block !important;
        width: 100% !important;
        min-width: 0 !important;
        max-width: 100% !important;
        overflow-x: auto !important;
        overflow-y: hidden !important;
        padding-bottom: 4px !important;
        box-sizing: border-box !important;
        scrollbar-width: auto !important;
        scrollbar-color: auto !important;
      }
      .agy-shell [data-testid="agent-response"] :not(.md-math-display):not(.katex-display) > .katex {
        display: inline-block !important;
        max-width: 100% !important;
        overflow-x: auto !important;
        overflow-y: hidden !important;
        vertical-align: middle !important;
        box-sizing: border-box !important;
        scrollbar-width: auto !important;
        scrollbar-color: auto !important;
      }
      .agy-shell [data-testid="agent-response"] :is(.md-table-scroll, .md-math-display, .katex-display, :not(.md-math-display):not(.katex-display) > .katex)::-webkit-scrollbar {
        height: 8px !important;
        display: block !important;
      }
      .agy-shell [data-testid="agent-response"] :is(.md-table-scroll, .md-math-display, .katex-display, :not(.md-math-display):not(.katex-display) > .katex)::-webkit-scrollbar-track {
        background: ${isLight ? 'rgba(15, 23, 42, 0.06)' : 'rgba(255, 255, 255, 0.06)'} !important;
        border-radius: 9999px !important;
      }
      .agy-shell [data-testid="agent-response"] :is(.md-table-scroll, .md-math-display, .katex-display, :not(.md-math-display):not(.katex-display) > .katex)::-webkit-scrollbar-thumb {
        background: ${isLight ? 'rgba(15, 23, 42, 0.34)' : 'rgba(148, 163, 184, 0.48)'} !important;
        border-radius: 9999px !important;
      }
      .agy-shell [data-testid="agent-response"] :is(.md-table-scroll, .md-math-display, .katex-display, :not(.md-math-display):not(.katex-display) > .katex)::-webkit-scrollbar-thumb:hover {
        background: ${isLight ? 'rgba(15, 23, 42, 0.54)' : 'rgba(148, 163, 184, 0.72)'} !important;
      }
      .agy-shell [data-testid="agent-response"] table {
        width: 100% !important;
        min-width: 100% !important;
        max-width: none !important;
        margin: 0 !important;
        table-layout: auto !important;
        box-sizing: border-box !important;
      }
      .agy-shell [data-testid="agent-response"] :is(th, td) {
        max-width: none !important;
        white-space: normal !important;
        word-break: normal !important;
        overflow-wrap: break-word !important;
        padding: 8px 12px !important;
      }
      .agy-shell [data-testid="agent-response"] :is(td, th) .inline-pill-wrap {
        min-width: 0 !important;
      }
      ${isLight ? `
      .agy-shell [data-main-content-body="true"],
      .agy-shell [data-testid="agent-response"] :is(p, li, span, code, h1, h2, h3, h4, strong, td, th) {
        color: ${uiInk};
      }
      ` : ''}
      .agy-shell [data-main-content-body="true"] h1,
      .agy-shell [data-main-content-body="true"] h2 {
        text-shadow: ${isLight ? 'none' : '0 2px 10px rgba(0, 0, 0, 0.85)'};
      }
    `;

    const useUnifiedGlass = Boolean(st.wpEnabled && effectiveWpUrl && mainTheme.unifiedGlass);
    if (useUnifiedGlass && typeof syncShellMetrics === 'function') {
      syncShellMetrics();
    }
    if (useUnifiedGlass) {
      const effectiveBlur = Number.isFinite(st.glassBlur) ? `${st.glassBlur}px` : (mainTheme.headerBlur || '3px');
      syncPrebakedGlass(effectiveWpUrl, overlayRgb, overlayAlpha, mainTheme.headerBg || '', effectiveBlur, opts.debounceSave ? 80 : 0);
    } else {
      syncPrebakedGlass(null);
    }

    const sidePanelCss = `
      /* Zero-reflow split-pane open/close + 120fps GPU compositor entrance for Review & Side Panels */
      .agy-shell [data-testid="aux-pane-split"] > [data-split-fill-edge],
      .agy-shell [data-testid="aux-pane-split"] > div[style*="transition: width"],
      .agy-shell [data-testid="aux-pane-split"] > div[style*="transition: height"] {
        transition: none !important;
      }
      @keyframes agySidePanelEnter {
        from { opacity: 0; transform: translate3d(12px, 0, 0); }
        to { opacity: 1; transform: translate3d(0, 0, 0); }
      }
      .agy-shell [data-testid="aux-pane-split"][data-split-transition="opening"] [data-side-panel-focus-scope="true"] {
        will-change: transform, opacity;
        animation: agySidePanelEnter 150ms cubic-bezier(0.22, 1, 0.36, 1) both;
      }
      @media (prefers-reduced-motion: reduce) {
        .agy-shell [data-testid="aux-pane-split"][data-split-transition="opening"] [data-side-panel-focus-scope="true"] {
          animation: none !important;
        }
      }
      /* Isolate layout/paint/style churn inside Review & Side Panels and promote scroll viewports */
      body:not([data-has-browser-hole="true"]) .agy-shell [data-side-panel-body="true"]:not([data-has-browser-hole="true"]) {
        contain: layout paint style;
        isolation: isolate;
      }
      .agy-shell [data-side-panel-body="true"] :is(.overflow-y-auto, .overflow-auto),
      .agy-shell [data-testid="autoscroll-viewport"] {
        overscroll-behavior: contain;
        will-change: scroll-position;
      }
      .agy-shell [data-side-panel-body="true"] :is(.code-line, [data-index], pre, code),
      .agy-shell [data-testid="agent-response"] :is(code, .code-block, .code-line, [data-testid="tool-group-collapsible"], [data-testid="worked-for-collapsible"]) {
        text-shadow: none !important;
      }
      .agy-shell [data-side-panel-body="true"] .transition-all {
        transition-property: color, background-color, border-color, opacity !important;
      }
      ${st.wpEnabled ? `
      /* Frosted pre-baked glass + dark/light reading scrim for right-side Artifact / Text / Diff split panels */
      body:not([data-has-browser-hole="true"]) .agy-shell [data-side-panel-body="true"]:not([data-has-browser-hole="true"]) {
        background: ${mainTheme.aiCardBg || `rgba(${overlayRgb}, 0.86)`} !important;
        ${isLight ? `color: ${uiInk} !important;` : ''}
        backdrop-filter: none !important;
        border-left: 1px solid ${mainTheme.aiCardBorder || (isLight ? 'rgba(15, 23, 42, 0.14)' : 'rgba(255, 255, 255, 0.14)')} !important;
        box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.04) !important;
      }
      body:not([data-has-browser-hole="true"]) .agy-shell [data-side-panel-body="true"]:not([data-has-browser-hole="true"]) pre {
        background: ${preCodeBg} !important;
        border: 1px solid ${mainTheme.aiCardBorder || (isLight ? 'rgba(15, 23, 42, 0.14)' : 'rgba(255, 255, 255, 0.14)')} !important;
        border-radius: 10px !important;
      }
      .agy-shell [data-side-panel-body="true"] :is(h1, h2, h3, h4) {
        ${isLight ? `color: ${uiInk} !important;` : ''}
        text-shadow: ${isLight ? 'none' : '0 1px 6px rgba(0, 0, 0, 0.85)'};
      }
      ` : ''}
    `;

    const headerCss = mainTheme.headerBg ? `
      /* Frosted top titlebar & seamless L-shaped unified glass (zero live backdrop-filter) */
      ${useUnifiedGlass ? `
      .agy-shell {
        position: relative !important;
      }
      .agy-shell > div:first-of-type:not(#agy-video-wp-layer) {
        position: relative !important;
        z-index: 3 !important;
      }
      .agy-shell > div:not(:first-of-type):not(#agy-video-wp-layer) {
        position: relative !important;
        z-index: 2 !important;
      }
      .agy-shell::before {
        content: "";
        position: absolute;
        inset: 0;
        z-index: 1;
        pointer-events: none;
        background-color: ${mainTheme.headerBg};
        background-image: none;
        background-size: cover;
        background-position: ${bgPosition};
        background-repeat: no-repeat;
        backdrop-filter: none !important;
        will-change: transform;
        clip-path: polygon(0 0, 100% 0, 100% 75px, 256px 75px, 256px 100%, 0 100%);
      }
      .agy-shell .\\@container\\/titlebar {
        background: transparent !important;
        backdrop-filter: none !important;
        border-bottom: 1px solid ${mainTheme.headerBorder || 'rgba(56, 189, 248, 0.10)'} !important;
      }
      ` : `
      .agy-shell .\\@container\\/titlebar {
        background: ${mainTheme.headerBg} !important;
        backdrop-filter: none !important;
        border-bottom: 1px solid ${mainTheme.headerBorder || 'rgba(56, 189, 248, 0.15)'} !important;
      }
      `}
      .agy-shell .\\@container\\/titlebar [data-testid="breadcrumb-segment"],
      .agy-shell .\\@container\\/titlebar [data-testid="pane-titlebar-toolbar"] button:not(#agy-quota-titlebar-pill):not(#agy-custom-theme-sidebar-btn),
      .agy-shell .\\@container\\/titlebar [data-testid="pane-titlebar-toolbar"] button:not(#agy-quota-titlebar-pill):not(#agy-custom-theme-sidebar-btn) span {
        color: ${uiInk} !important;
        text-shadow: ${uiShadow};
      }
      .agy-shell .\\@container\\/titlebar [data-testid="pane-titlebar-toolbar"] button.border {
        background: ${isLight ? 'rgba(255, 255, 255, 0.56)' : 'rgba(6, 11, 24, 0.36)'} !important;
        border-color: ${pillBorder} !important;
      }
    ` : '';

    const sidebarOuterCss = useUnifiedGlass ? `
      .agy-shell aside,
      .agy-shell [data-sidebar="true"],
      .agy-shell .bg-sidebar:not(.surface-opaque) {
        background: transparent !important;
        backdrop-filter: none !important;
      }
    ` : `
      .agy-shell aside,
      .agy-shell [data-sidebar="true"],
      .agy-shell .bg-sidebar:not(.surface-opaque) {
        background: ${sidebarBg} !important;
        backdrop-filter: none !important;
      }
    `;

    styleEl.textContent = `
      .agy-image-recovery {
        padding: 5px 10px;
        border-radius: 8px;
        background: rgba(255, 255, 255, 0.08);
        border: 1px solid rgba(255, 255, 255, 0.16);
        color: #f4f4f5;
        font-size: 12px;
        cursor: pointer;
      }
      .agy-image-recovery:hover:not(:disabled) { background: rgba(255, 255, 255, 0.16); }
      .agy-image-recovery:focus-visible { outline: 2px solid #f4f4f5; outline-offset: 2px; }
      .agy-image-recovery:disabled { cursor: wait; }
      ${wpCss}

      /* Translucent themed glass sidebar (unified via ::before when unifiedGlass is active) */
      ${sidebarOuterCss}
      .agy-shell .bg-sidebar:not(.surface-opaque) .bg-sidebar:not(.surface-opaque),
      .agy-shell [data-sidebar="true"] .bg-sidebar:not(.surface-opaque),
      .agy-shell .bg-sidebar:not(.surface-opaque) .group\\/headerbtn,
      .agy-shell .bg-sidebar:not(.surface-opaque) .group\\/section-header {
        background: transparent !important;
        backdrop-filter: none !important;
      }
      /* Keep floating menubar dropdowns & opaque popovers readable (never inherit transparent sidebar bg) */
      .agy-shell .surface-opaque.bg-sidebar,
      .agy-shell .surface-opaque.border-menu-border {
        background: ${modalBg} !important;
        border-color: ${mainTheme.borderColor} !important;
        box-shadow: 0 12px 32px rgba(0, 0, 0, ${isLight ? '0.18' : '0.65'}) !important;
        backdrop-filter: none !important;
      }
      /* Preserve virtual list positioning; hide sticky headers only while scrolled */
      .agy-shell .bg-sidebar .agy-scrolled > .w-full.relative > .bg-sidebar[style*="position: sticky"] {
        opacity: 0 !important;
        pointer-events: none !important;
        transition: opacity 0.14s ease !important;
      }
      .agy-shell .bg-sidebar:not(.surface-opaque) .group\\/headerbtn:hover,
      .agy-shell .bg-sidebar:not(.surface-opaque) a:hover {
        background: ${sidebarHoverBg} !important;
      }
      ${sidebarEnhanceCss}
      ${aiCardCss}
      ${sidePanelCss}
      ${avatarCss}
      ${headerCss}

      /* "+ New Conversation" button glow */
      .agy-button-custom.border.border-border,
      .agy-shell [data-testid="new-conversation-button"].agy-sidebar-raised {
        background: ${btnBg} !important;
        border-color: ${mainTheme.borderColor} !important;
        --tw-ring-color: ${mainTheme.borderColor} !important;
        box-shadow: 0 2px 12px rgba(0, 0, 0, 0.3) !important;
      }

      /* User Chat Bubble Double-Border Frame & Ornament */
      .agy-user-bubble-frame {
        background: ${bubbleTheme.frameBg} !important;
        border-radius: ${bubbleTheme.isScroll ? '6px' : '14px'} !important;
        box-shadow: 0 2px 8px rgba(0, 0, 0, 0.28) !important;
        position: relative !important;
        overflow: visible !important;
        padding: 1.2px !important;
      }

      .agy-user-bubble-frame::after {
        content: "";
        position: absolute;
        top: 3px;
        left: 3px;
        width: ${bubbleTheme.isOrnament ? '16px' : '14px'};
        height: ${bubbleTheme.isOrnament ? '16px' : '14px'};
        background-image: url("${cornerFiligreeUrl}");
        background-size: contain;
        background-repeat: no-repeat;
        pointer-events: none;
        opacity: ${bubbleTheme.isOrnament ? '0.85' : '0.65'};
      }

      .agy-user-bubble {
        background: ${bubbleTheme.bg} !important;
        border-radius: ${bubbleTheme.isScroll ? '5px' : '13px'} !important;
        padding: 8px 16px !important;
        color: ${bubbleTheme.textColor} !important;
        border: ${innerBubbleBorder} !important;
        overflow: visible !important;
        font-weight: 450 !important;
      }

      .agy-user-bubble * {
        color: ${bubbleTheme.textColor} !important;
      }

      /* Double-Border Input Composer */
      .surface-composer {
        background: ${inputOuterBorder} !important;
        border-radius: 16px !important;
        padding: 1.5px !important;
        box-shadow: 0 6px 24px rgba(0, 0, 0, 0.5), 0 0 14px ${composerTheme.glow} !important;
        position: relative !important;
      }

      .surface-composer-card {
        background: ${inputCardBg} !important;
        color: ${composerInk} !important;
        backdrop-filter: none !important;
        border-radius: 14.5px !important;
        border: ${composerTheme.innerBorder || '1px solid rgba(255, 255, 255, 0.07)'} !important;
      }

      ${isComposerLight ? `
      .surface-composer-card textarea,
      .surface-composer-card [contenteditable="true"],
      .surface-composer-card [data-lexical-editor="true"],
      .surface-composer-card p,
      .surface-composer-card span:not([class*="badge"]) {
        color: ${composerInk} !important;
      }
      ` : ''}

      /* High-contrast pill badges for top composer bar (adaptive light/dark theme) */
      .surface-composer [data-testid="project-selector-trigger"],
      .surface-composer [data-testid="branch-pill-trigger"],
      .surface-composer [aria-label="Select Environment"],
      .surface-composer > :not(.surface-composer-card) [data-testid="input-box-bottom-toolbar"] button,
      .surface-composer > :not(.surface-composer-card) [data-testid="input-box-bottom-toolbar"] [role="button"] {
        background: ${compPillBg} !important;
        color: ${compPillText} !important;
        border: 1px solid ${compPillBorder} !important;
        border-radius: 9999px !important;
        font-weight: 500 !important;
        box-shadow: 0 1px 6px rgba(0, 0, 0, 0.25) !important;
        margin: 1px 2px !important;
        transition: background-color 0.15s ease, border-color 0.15s ease !important;
      }
      .surface-composer [data-testid="branch-pill-trigger"],
      .surface-composer [aria-label="Select Environment"],
      .surface-composer > :not(.surface-composer-card) [data-testid="input-box-bottom-toolbar"] button:not([data-testid="project-selector-trigger"]),
      .surface-composer > :not(.surface-composer-card) [data-testid="input-box-bottom-toolbar"] [role="button"]:not([data-testid="project-selector-trigger"]) {
        padding-left: 8px !important;
        padding-right: 7px !important;
        gap: 4px !important;
      }
      .surface-composer [data-testid="project-selector-trigger"]:hover,
      .surface-composer [data-testid="branch-pill-trigger"]:hover,
      .surface-composer [aria-label="Select Environment"]:hover,
      .surface-composer > :not(.surface-composer-card) [data-testid="input-box-bottom-toolbar"] button:hover,
      .surface-composer > :not(.surface-composer-card) [data-testid="input-box-bottom-toolbar"] [role="button"]:hover {
        background: ${compPillHoverBg} !important;
        border-color: ${compHoverBorder} !important;
        color: ${compPillText} !important;
      }
      .surface-composer [data-testid="project-selector-trigger"] *,
      .surface-composer [data-testid="branch-pill-trigger"] *,
      .surface-composer [aria-label="Select Environment"] *,
      .surface-composer > :not(.surface-composer-card) [data-testid="input-box-bottom-toolbar"] button *,
      .surface-composer > :not(.surface-composer-card) [data-testid="input-box-bottom-toolbar"] [role="button"] * {
        color: ${compPillText} !important;
      }
      .surface-composer > :not(.surface-composer-card) [data-testid="input-box-bottom-toolbar"] .ml-auto > * {
        background: ${compPillBg} !important;
        color: ${compPillText} !important;
        border-radius: 9999px !important;
        padding: 2px 8px !important;
      }

      ${bubbleStickerCss}
      ${inputStickerCss}

      @media (max-width: 640px) {
        .agy-user-bubble-frame::before,
        .surface-composer::before {
          transform: scale(0.78);
          transform-origin: bottom right;
        }
      }

      .settings-modal-container {
        background: ${modalBg} !important;
        border: 1px solid ${mainTheme.borderColor} !important;
        box-shadow: 0 12px 48px rgba(0, 0, 0, 0.75), 0 0 24px ${mainTheme.glow} !important;
        backdrop-filter: none !important;
      }

      #agy-custom-theme-modal-dialog {
        background: ${modalBg} !important;
        border-color: ${mainTheme.borderColor} !important;
        box-shadow: 0 24px 64px rgba(0, 0, 0, 0.9), 0 0 32px ${mainTheme.glow} !important;
      }
      #agy-custom-theme-modal-header {
        background: ${mainTheme.modalHeaderBg || 'rgba(22, 16, 14, 0.85)'} !important;
      }
      #agy-custom-theme-badge {
        color: ${mainTheme.primary} !important;
        border-color: ${mainTheme.borderColor} !important;
        background: ${mainTheme.glow} !important;
      }
      #agy-theme-modal-close-btn:hover {
        background: rgba(255, 255, 255, 0.14) !important;
        border-color: ${mainTheme.borderColor || 'rgba(255, 255, 255, 0.25)'} !important;
        color: #ffffff !important;
      }
      #agy-studio-lang-switch {
        display: inline-flex;
        align-items: center;
        gap: 2px;
        height: 30px;
        padding: 2px;
        border-radius: 8px;
        background: rgba(9, 13, 24, 0.72);
        border: 1px solid rgba(255, 255, 255, 0.14);
        box-sizing: border-box;
        flex-shrink: 0;
      }
      .agy-studio-lang-btn {
        appearance: none;
        height: 24px;
        min-width: 28px;
        padding: 0 7px;
        border-radius: 6px;
        border: 1px solid transparent;
        background: transparent;
        color: #94a3b8;
        font-size: 11px;
        font-weight: 600;
        letter-spacing: 0.3px;
        cursor: pointer;
        line-height: 1;
        transition: background-color 0.14s ease, color 0.14s ease, border-color 0.14s ease;
      }
      .agy-studio-lang-btn:hover {
        color: #f4f4f5;
        background: rgba(255, 255, 255, 0.07);
      }
      .agy-studio-lang-btn[aria-pressed="true"] {
        background: ${mainTheme.glow || 'rgba(56, 189, 248, 0.22)'};
        color: ${mainTheme.primary || '#38bdf8'};
        border-color: ${mainTheme.borderColor || 'rgba(56, 189, 248, 0.35)'};
      }
      #agy-studio-search-wrap {
        flex: 1 1 220px;
        max-width: 390px;
        min-width: 170px;
        height: 32px;
        padding: 0 7px 0 10px;
        border-radius: 9px;
        display: flex;
        align-items: center;
        gap: 6px;
        background: rgba(9, 13, 24, 0.72);
        border: 1px solid rgba(255, 255, 255, 0.14);
        box-sizing: border-box;
        transition: border-color 0.15s ease, box-shadow 0.15s ease, background-color 0.15s ease;
      }
      #agy-studio-search-wrap:focus-within {
        background: rgba(9, 13, 24, 0.94);
        border-color: ${mainTheme.primary || '#38bdf8'};
        box-shadow: 0 0 0 2px ${mainTheme.glow || 'rgba(56, 189, 248, 0.25)'};
      }
      #agy-studio-search-wrap[data-agy-empty="1"] {
        border-color: rgba(248, 113, 113, 0.68);
        box-shadow: 0 0 0 2px rgba(248, 113, 113, 0.18);
      }
      #agy-studio-search-input {
        flex: 1;
        min-width: 0;
        border: none;
        outline: none !important;
        outline-offset: 0 !important;
        box-shadow: none !important;
        background: transparent;
        color: #f4f4f5;
        font-size: 12.5px;
        font-family: inherit;
        line-height: 1.25;
      }
      #agy-studio-search-input:focus,
      #agy-studio-search-input:focus-visible {
        border: none !important;
        outline: none !important;
        outline-offset: 0 !important;
        box-shadow: none !important;
      }
      #agy-studio-search-input::placeholder {
        color: #71717a;
      }
      #agy-studio-search-kbd {
        font-family: ui-monospace, Consolas, monospace;
        font-size: 10px;
        color: #71717a;
        background: rgba(255, 255, 255, 0.06);
        border: 1px solid rgba(255, 255, 255, 0.11);
        border-radius: 5px;
        padding: 1px 5px;
        white-space: nowrap;
        pointer-events: none;
        user-select: none;
      }
      #agy-studio-search-nav {
        display: none;
        align-items: center;
        gap: 3px;
        flex-shrink: 0;
      }
      #agy-studio-search-count {
        font-size: 11px;
        font-variant-numeric: tabular-nums;
        color: ${mainTheme.primary || '#38bdf8'};
        background: ${mainTheme.glow || 'rgba(56, 189, 248, 0.18)'};
        border: 1px solid ${mainTheme.borderColor || 'rgba(56, 189, 248, 0.35)'};
        border-radius: 6px;
        padding: 1px 6px;
        white-space: nowrap;
        user-select: none;
      }
      #agy-studio-search-wrap[data-agy-empty="1"] #agy-studio-search-count {
        color: #fca5a5;
        background: rgba(239, 68, 68, 0.16);
        border-color: rgba(248, 113, 113, 0.42);
      }
      .agy-studio-search-btn {
        appearance: none;
        width: 20px;
        height: 20px;
        padding: 0;
        border-radius: 5px;
        border: 1px solid transparent;
        background: rgba(255, 255, 255, 0.06);
        color: #d4d4d8;
        font-size: 11px;
        line-height: 1;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        cursor: pointer;
        transition: background-color 0.12s ease, color 0.12s ease, border-color 0.12s ease;
      }
      .agy-studio-search-btn:hover:not(:disabled) {
        background: rgba(255, 255, 255, 0.16);
        color: #ffffff;
        border-color: rgba(255, 255, 255, 0.16);
      }
      .agy-studio-search-btn:disabled {
        opacity: 0.35;
        cursor: default;
      }
      #agy-theme-scroll-container .agy-studio-item {
        border-radius: 7px;
        padding: 2px 5px;
        margin: -2px -5px;
        transition: opacity 0.16s ease, background-color 0.14s ease, box-shadow 0.16s ease, color 0.14s ease;
      }
      #agy-theme-scroll-container .agy-studio-item:hover {
        background-color: rgba(255, 255, 255, 0.065);
        color: #ffffff;
      }
      #agy-theme-scroll-container .agy-studio-item--control,
      #agy-theme-scroll-container .agy-studio-item--card {
        transition: opacity 0.16s ease, box-shadow 0.16s ease, border-color 0.15s ease, background-color 0.15s ease;
      }
      #agy-theme-scroll-container[data-agy-searching="1"] .agy-studio-item:not(.agy-studio-match),
      #agy-theme-scroll-container[data-agy-searching="1"] .agy-studio-item--control:not(.agy-studio-match),
      #agy-theme-scroll-container[data-agy-searching="1"] .agy-studio-item--card:not(.agy-studio-match) {
        opacity: 0.34;
      }
      #agy-theme-scroll-container[data-agy-searching="1"] .agy-studio-item:not(.agy-studio-match):hover,
      #agy-theme-scroll-container[data-agy-searching="1"] .agy-studio-item--control:not(.agy-studio-match):hover,
      #agy-theme-scroll-container[data-agy-searching="1"] .agy-studio-item--card:not(.agy-studio-match):hover {
        opacity: 0.92;
      }
      #agy-theme-scroll-container .agy-studio-item.agy-studio-match {
        background: ${mainTheme.glow || 'rgba(56, 189, 248, 0.22)'} !important;
        background: color-mix(in srgb, ${mainTheme.primary || '#38bdf8'} 22%, rgba(255, 255, 255, 0.06)) !important;
        color: #ffffff !important;
        box-shadow: 0 0 0 1.25px ${mainTheme.primary || '#38bdf8'}, 0 0 12px ${mainTheme.glow || 'rgba(56, 189, 248, 0.28)'} !important;
      }
      #agy-theme-scroll-container .agy-studio-item--control.agy-studio-match {
        border-color: ${mainTheme.primary || '#38bdf8'} !important;
        box-shadow: 0 0 0 1.5px ${mainTheme.primary || '#38bdf8'}, 0 0 12px ${mainTheme.glow || 'rgba(56, 189, 248, 0.28)'} !important;
      }
      #agy-theme-scroll-container .agy-studio-item--card.agy-studio-match {
        border-color: ${mainTheme.primary || '#38bdf8'} !important;
        box-shadow: 0 0 0 1.5px ${mainTheme.primary || '#38bdf8'}, 0 0 18px ${mainTheme.glow || 'rgba(56, 189, 248, 0.32)'} !important;
      }
      #agy-theme-scroll-container .agy-studio-match-active {
        position: relative;
        z-index: 2;
        box-shadow: 0 0 0 2px #ffffff, 0 0 0 4px ${mainTheme.primary || '#38bdf8'}, 0 0 24px ${mainTheme.glow || 'rgba(56, 189, 248, 0.42)'} !important;
        animation: agyStudioMatchPulse 0.48s cubic-bezier(0.16, 1, 0.3, 1);
      }
      #agy-theme-scroll-container .agy-studio-item--card.agy-studio-match-active {
        animation: agyStudioCardPulse 0.48s cubic-bezier(0.16, 1, 0.3, 1);
      }
      @keyframes agyStudioMatchPulse {
        0% { transform: scale(1); }
        45% { transform: scale(1.045); }
        100% { transform: scale(1); }
      }
      @keyframes agyStudioCardPulse {
        0% { transform: scale(1); }
        45% { transform: scale(1.015); }
        100% { transform: scale(1); }
      }
      #agy-studio-tooltip {
        position: fixed;
        top: 0;
        left: 0;
        z-index: 100005;
        max-width: 304px;
        min-width: 172px;
        padding: 10px 12px;
        border-radius: 10px;
        background: radial-gradient(circle at 92% 8%, ${mainTheme.glow || 'rgba(56, 189, 248, 0.22)'} 0%, transparent 62%), rgba(10, 14, 24, 0.97);
        border: 1px solid ${mainTheme.borderColor || 'rgba(148, 163, 184, 0.35)'};
        box-shadow: 0 14px 36px rgba(0, 0, 0, 0.72), 0 0 0 1px rgba(255, 255, 255, 0.05), 0 0 18px ${mainTheme.glow || 'rgba(56, 189, 248, 0.24)'};
        color: #e4e4e7;
        font-family: system-ui, -apple-system, sans-serif;
        pointer-events: none;
        opacity: 0;
        visibility: hidden;
        transform: translate3d(0, 4px, 0);
        transition: opacity 0.14s ease, transform 0.14s cubic-bezier(0.16, 1, 0.3, 1), visibility 0.14s ease;
        box-sizing: border-box;
      }
      #agy-studio-tooltip[data-placement="bottom"] {
        transform: translate3d(0, -4px, 0);
      }
      #agy-studio-tooltip[data-visible="1"] {
        opacity: 1;
        visibility: visible;
        transform: translate3d(0, 0, 0);
      }
      #agy-studio-tooltip-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        margin-bottom: 4px;
      }
      #agy-studio-tooltip-title {
        font-size: 12.5px;
        font-weight: 600;
        color: #f8fafc;
        letter-spacing: -0.1px;
        line-height: 1.3;
      }
      #agy-studio-tooltip-badge {
        font-size: 10px;
        font-weight: 500;
        color: ${mainTheme.primary || '#38bdf8'};
        background: ${mainTheme.glow || 'rgba(56, 189, 248, 0.18)'};
        border: 1px solid ${mainTheme.borderColor || 'rgba(56, 189, 248, 0.32)'};
        border-radius: 9999px;
        padding: 1px 6px;
        white-space: nowrap;
        flex-shrink: 0;
      }
      #agy-studio-tooltip-desc {
        font-size: 11.75px;
        line-height: 1.48;
        color: #cbd5e1;
      }
      #agy-studio-tooltip-hint {
        margin-top: 6px;
        padding-top: 5px;
        border-top: 1px solid rgba(255, 255, 255, 0.08);
        font-size: 10.75px;
        line-height: 1.35;
        color: #94a3b8;
      }
      #agy-studio-tooltip-arrow {
        position: absolute;
        width: 8px;
        height: 8px;
        background: rgba(10, 14, 24, 0.97);
        border-right: 1px solid ${mainTheme.borderColor || 'rgba(148, 163, 184, 0.35)'};
        border-bottom: 1px solid ${mainTheme.borderColor || 'rgba(148, 163, 184, 0.35)'};
        transform: rotate(45deg);
        bottom: -5px;
        left: 24px;
      }
      #agy-studio-tooltip[data-placement="bottom"] #agy-studio-tooltip-arrow {
        bottom: auto;
        top: -5px;
        border-right: none;
        border-bottom: none;
        border-left: 1px solid ${mainTheme.borderColor || 'rgba(148, 163, 184, 0.35)'};
        border-top: 1px solid ${mainTheme.borderColor || 'rgba(148, 163, 184, 0.35)'};
      }
      @media (prefers-reduced-motion: reduce) {
        #agy-theme-scroll-container .agy-studio-match-active,
        #agy-theme-scroll-container .agy-studio-item--card.agy-studio-match-active {
          animation: none !important;
        }
        #agy-studio-tooltip {
          transition: opacity 0.08s ease, visibility 0.08s ease;
          transform: none !important;
        }
      }
      #agy-custom-theme-sidebar-btn svg {
        color: ${mainTheme.primary} !important;
      }
      #agy-custom-theme-sidebar-btn[data-agy-placement="titlebar"] {
        background: ${isLight
          ? 'linear-gradient(135deg, rgba(255, 255, 255, 0.90) 0%, rgba(236, 253, 245, 0.84) 100%)'
          : `linear-gradient(135deg, rgba(${overlayRgb}, 0.86) 0%, ${mainTheme.cardBg || 'rgba(12, 20, 40, 0.88)'} 100%)`};
        border: 1px solid ${mainTheme.borderColor};
        color: ${mainTheme.primary};
        box-shadow: 0 2px 8px rgba(0, 0, 0, ${isLight ? '0.10' : '0.36'}), 0 0 8px ${mainTheme.glow};
      }
      #agy-custom-theme-sidebar-btn[data-agy-placement="titlebar"]:hover {
        background: ${pillHoverBg};
        border-color: ${mainTheme.primary};
        box-shadow: 0 2px 10px rgba(0, 0, 0, ${isLight ? '0.14' : '0.45'}), 0 0 12px ${mainTheme.glow};
      }
      ${st.compactSidebar ? `
      [data-testid="sidebar-split"] > :first-child [data-testid="automations-button"],
      [data-testid="sidebar-split"] > :first-child a[href="/customizations"],
      [data-testid="sidebar-split"] > :first-child [data-testid="plugins-button"],
      [data-testid="sidebar-split"] > :first-child [class*="group/plugin-row"] {
        display: none !important;
      }
      ` : ''}
      #agy-quota-sidebar-card {
        display: block;
        width: 100%;
        box-sizing: border-box;
        flex-shrink: 0;
        background: ${mainTheme.frameBg};
        border-radius: 13px;
        padding: 1.25px;
        margin-bottom: 6px;
        box-shadow: 0 4px 14px rgba(0, 0, 0, ${isLight ? '0.09' : '0.36'}), 0 0 12px ${mainTheme.glow};
      }
      #agy-quota-sidebar-inner {
        position: relative;
        border-radius: 11.75px;
        padding: 9px 10px 7px 10px;
        background: ${isLight
          ? 'linear-gradient(155deg, rgba(255, 255, 255, 0.92) 0%, rgba(236, 253, 245, 0.86) 100%)'
          : `radial-gradient(circle at 88% 12%, ${mainTheme.glow} 0%, transparent 56%), linear-gradient(155deg, ${mainTheme.cardBg || 'rgba(10, 16, 34, 0.90)'} 0%, rgba(${overlayRgb}, 0.88) 100%)`};
        color: ${uiInk};
        overflow: hidden;
      }
      #agy-quota-sb-sync:hover,
      #agy-quota-sb-next:hover {
        background: ${isLight ? 'rgba(15, 23, 42, 0.08)' : 'rgba(255, 255, 255, 0.11)'} !important;
        color: ${mainTheme.primary} !important;
      }
      #agy-quota-titlebar-pill {
        background: ${isLight
          ? 'linear-gradient(135deg, rgba(255, 255, 255, 0.90) 0%, rgba(236, 253, 245, 0.84) 100%)'
          : `linear-gradient(135deg, rgba(${overlayRgb}, 0.86) 0%, ${mainTheme.cardBg || 'rgba(12, 20, 40, 0.88)'} 100%)`};
        border: 1px solid ${mainTheme.borderColor};
        color: ${pillText};
        box-shadow: 0 2px 8px rgba(0, 0, 0, ${isLight ? '0.10' : '0.36'}), 0 0 8px ${mainTheme.glow};
      }
      #agy-quota-titlebar-pill:hover {
        background: ${pillHoverBg};
        border-color: ${mainTheme.primary};
        box-shadow: 0 2px 10px rgba(0, 0, 0, ${isLight ? '0.14' : '0.45'}), 0 0 12px ${mainTheme.glow};
      }
      #agy-quota-popover {
        background: ${mainTheme.frameBg};
        border-radius: 15px;
        padding: 1.4px;
        box-shadow: 0 18px 46px rgba(0, 0, 0, ${isLight ? '0.22' : '0.80'}), 0 0 22px ${mainTheme.glow};
      }
      #agy-quota-popover-inner {
        position: relative;
        border-radius: 13.6px;
        padding: 13px 15px;
        background: ${isLight
          ? 'linear-gradient(160deg, rgba(255, 255, 255, 0.97) 0%, rgba(236, 253, 245, 0.95) 100%)'
          : `radial-gradient(circle at 90% 10%, ${mainTheme.glow} 0%, transparent 52%), ${modalBg}`};
        color: ${isLight ? '#0f172a' : '#f4f4f5'};
        overflow: hidden;
      }
      @keyframes agyQuotaSpin {
        from { transform: rotate(0deg); }
        to { transform: rotate(360deg); }
      }
      .agy-quota-spinning {
        animation: agyQuotaSpin 0.8s linear infinite;
      }
    `;

    const staleWpOverride = document.getElementById('antigravity-custom-theme-wp');
    if (staleWpOverride) staleWpOverride.remove();
    window.__AGY_ROTATE_ACTIVE_WP__ = st.themeName;
    window.__AGY_LANG__ = getUiLang(st);

    if (opts.fromAutoRotate) {
      // Only send TitleBarOverlay IPC if light/dark/enabled state actually changed
      syncTitleBarOverlay(st, false);
    } else {
      syncTitleBarOverlay(st, true);
      scheduleTitleBarSync(st);
    }
    if (typeof syncStudioHeaderLang === 'function') {
      const studioBackdrop = document.getElementById('agy-custom-theme-modal-backdrop');
      if (studioBackdrop) syncStudioHeaderLang(studioBackdrop, window.__AGY_LANG__);
    }
    if (typeof injectMainSidebarButton === 'function') {
      injectMainSidebarButton();
    }
    const existingSettingsBtn = document.getElementById('agy-custom-theme-settings-btn');
    if (existingSettingsBtn && typeof existingSettingsBtn.querySelector === 'function') {
      const lbl = existingSettingsBtn.querySelector('span');
      if (lbl) lbl.textContent = tr('Open Custom Theme Studio', 'Mở Custom Theme Studio', window.__AGY_LANG__);
    }
    if (typeof refreshQuotaWidgets === 'function') {
      refreshQuotaWidgets();
    }
    if (typeof scheduleAutoRotate === 'function') {
      scheduleAutoRotate(st);
    }
    applyExtraVisuals(st, mainTheme);
    if (window.__AGY_DOM_BUS__ && typeof window.__AGY_DOM_BUS__.setPerformanceMode === 'function') {
      window.__AGY_DOM_BUS__.setPerformanceMode(st.performanceMode || 'balanced');
    }
    if (window.__AGY_CHANNELS__ && typeof window.__AGY_CHANNELS__.syncAll === 'function') {
      window.__AGY_CHANNELS__.syncAll(buildChannelContext(st, mainTheme));
    }
  }

  function buildChannelContext(st, mainTheme) {
    const th = mainTheme || THEMES[st.themeName] || THEMES[DEFAULT_THEME_KEY] || {};
    return Object.assign({}, st, {
      themePrimary: th.primary || '#e08e55',
      themeGlow: th.borderColor || th.primary || '#fbbf24',
      themeIsLight: Boolean(th.isLight),
    });
  }

  function applyExtraVisuals(st, mainTheme) {
    const id = 'antigravity-custom-theme-extras';
    let el = document.getElementById(id);
    const rules = [];

    const chatCustomSegs = st.chatFont === 'custom'
      ? st.chatFontCustom.split(',').map((s) => s.trim()).filter(Boolean)
      : [];
    const chatStack = chatCustomSegs.length
      ? chatCustomSegs.map((s) => `'${s}'`).join(', ') + ', system-ui, sans-serif'
      : (CHAT_FONT_PRESETS[st.chatFont] || '');
    if (chatStack) {
      rules.push(`[data-testid="conversation-view"], .prose { font-family: ${chatStack} !important; }`);
    }

    const codeCustomSegs = st.codeFont === 'custom'
      ? st.codeFontCustom.split(',').map((s) => s.trim()).filter(Boolean)
      : [];
    const codeStack = codeCustomSegs.length
      ? codeCustomSegs.map((s) => `'${s}'`).join(', ') + ', ui-monospace, monospace'
      : (CODE_FONT_PRESETS[st.codeFont] || '');
    if (codeStack) {
      rules.push(`pre, code, .monaco-editor { font-family: ${codeStack} !important; }`);
    }
    if (st.codeLigatures) {
      rules.push(`pre, code { font-variant-ligatures: contextual common-ligatures !important; font-feature-settings: "liga" 1, "calt" 1 !important; }`);
    }

    if (st.cornerStyle === 'sharp') {
      rules.push(`.surface-composer, .surface-composer-card, [data-testid="user-message-bubble"] { border-radius: 6px !important; }`);
    } else if (st.cornerStyle === 'soft') {
      rules.push(`.surface-composer, .surface-composer-card { border-radius: 18px !important; } [data-testid="user-message-bubble"] { border-radius: 16px !important; }`);
    }

    if (st.convOverlay > 0) {
      const alpha = (st.convOverlay / 100 * 0.78).toFixed(3);
      const rgb = mainTheme && mainTheme.isLight ? '248, 250, 252' : '8, 10, 14';
      rules.push(`[data-testid="conversation-view"] { background-color: rgba(${rgb}, ${alpha}) !important; }`);
    }

    if (st.convWidthEnabled) {
      const pct = st.convWidth;
      rules.push(`[style*="--max-conversation-width"] { max-width: ${pct}% !important; }`);
      rules.push(`[data-side-panel-body="true"] [style*="--max-conversation-width"], [data-side-panel-composer] [style*="--max-conversation-width"] { max-width: max(30vw, var(--max-conversation-width, 48rem)) !important; }`);
      rules.push(`[data-agy-conv-width-paused="1"] { opacity: 0.52 !important; transition: opacity 150ms ease; }`);
      rules.push(`[data-agy-conv-width-paused="1"]:hover { opacity: 0.9 !important; }`);
    }

    if (st.fontWeight > 0) {
      const w = st.fontWeight;
      const light = Math.max(100, w - 100);
      const med = Math.min(900, w + 100);
      const semi = Math.min(900, w + 200);
      const bold = Math.min(900, Math.max(700, w + 250));
      rules.push(`body { --font-weight-light: ${light} !important; --font-weight-normal: ${w} !important; --font-weight-medium: ${med} !important; --font-weight-semibold: ${semi} !important; --font-weight-bold: ${bold} !important; }`);
      rules.push(`[data-testid="conversation-view"] { font-weight: ${w}; }`);
      rules.push(`:where([data-testid="conversation-view"] [data-markdown-root] p, [data-testid="conversation-view"] [data-markdown-root] li) { font-weight: ${w}; }`);
    }

    if (!st.customCssEnabled) {
      const userCssEl = document.getElementById('agy-user-custom-css');
      if (userCssEl) userCssEl.remove();
    }

    if (!rules.length) {
      if (el) el.remove();
      return;
    }
    if (!el) {
      el = document.createElement('style');
      el.id = id;
      el.setAttribute('data-agy-owned', '1');
      (document.head || document.documentElement).appendChild(el);
    }
    el.textContent = rules.join('\n');
  }

  // Promise-based RPC bridge over Rust CDP Runtime.addBinding
  try { window.__AGY_RPC_CLEAR__?.(); } catch (e) {}
  const rpcPending = new Map();
  let rpcSeq = 0;
  function clearRpcPending() {
    for (const [reqId, entry] of Array.from(rpcPending.entries())) {
      rpcPending.delete(reqId);
      clearTimeout(entry.timer);
      try { entry.reject(new Error('Theme engine reloaded or removed')); } catch (e) {}
    }
  }
  window.__AGY_RPC_CLEAR__ = clearRpcPending;
  window.__AGY_RPC_RESOLVE__ = (reqId, response) => {
    const entry = rpcPending.get(reqId);
    if (!entry) return false;
    rpcPending.delete(reqId);
    clearTimeout(entry.timer);
    entry.resolve(response);
    return true;
  };
  window.__AGY_RPC_CALL__ = (bindingName, payload, timeoutMs = 6000) => new Promise((resolve, reject) => {
    const fn = typeof window[bindingName] === 'function' ? window[bindingName] : null;
    if (!fn) {
      reject(new Error('Rust RPC binding unavailable: ' + bindingName));
      return;
    }
    const reqId = `r${Date.now().toString(36)}_${++rpcSeq}`;
    const timer = setTimeout(() => {
      rpcPending.delete(reqId);
      reject(new Error('Rust RPC timeout'));
    }, timeoutMs);
    rpcPending.set(reqId, { resolve, reject, timer });
    try {
      fn(JSON.stringify(Object.assign({}, payload || {}, { reqId })));
    } catch (e) {
      rpcPending.delete(reqId);
      clearTimeout(timer);
      reject(e);
    }
  });

  window.__AGY_APPLY_CUSTOM_CSS__ = (cssText) => {
    const id = 'agy-user-custom-css';
    const text = typeof cssText === 'string' ? cssText : '';
    let el = document.getElementById(id);
    if (!text.trim() || removed || !getState().customCssEnabled) {
      if (el) el.remove();
      return false;
    }
    if (!el) {
      el = document.createElement('style');
      el.id = id;
      el.setAttribute('data-agy-owned', '1');
      (document.head || document.documentElement).appendChild(el);
    }
    el.textContent = text;
    return true;
  };

  // On-demand channel lifecycle manager (0 B when disabled, instant teardown on off/uninstall)
  try { window.__AGY_CHANNELS__?.teardownAll?.(); } catch (e) {}
  const channelRegistry = new Map();
  window.__AGY_CHANNELS__ = {
    register(id, factory) {
      if (channelRegistry.has(id)) {
        try { channelRegistry.get(id)?.dispose?.(); } catch (e) {}
        channelRegistry.delete(id);
      }
      if (removed || typeof factory !== 'function') return null;
      const inst = factory();
      if (inst) {
        channelRegistry.set(id, inst);
        try { inst.applyConfig?.(buildChannelContext(getState())); } catch (e) {}
      }
      return inst;
    },
    syncAll(ctx) {
      const payload = ctx || buildChannelContext(getState());
      for (const [id, inst] of Array.from(channelRegistry.entries())) {
        try {
          inst.applyConfig?.(payload);
        } catch (e) {}
      }
    },
    teardown(id) {
      const inst = channelRegistry.get(id);
      if (!inst) return false;
      channelRegistry.delete(id);
      try { inst.dispose?.(); } catch (e) {}
      return true;
    },
    teardownAll() {
      for (const id of Array.from(channelRegistry.keys())) {
        this.teardown(id);
      }
    },
    list() {
      return Array.from(channelRegistry.keys());
    },
    getContext() {
      return buildChannelContext(getState());
    },
  };

  function getWallpaperPool() {
    return THEME_KEYS.filter((k) => THEMES[k] && THEMES[k].wallpaper);
  }

  function rotateToNextWallpaper(manual = false) {
    if (removed) return;
    const st = getState();
    const pool = getWallpaperPool();
    if (pool.length < 2 || !st.wpEnabled) return;
    if (!manual && (!st.autoRotate || st.customWp)) return;
    if (window.__AGY_ROTATE_INFLIGHT__) return;

    const currentName = window.__AGY_ROTATE_ACTIVE_WP__ || st.themeName;
    const curIdx = pool.indexOf(currentName);
    const nextName = pool[(curIdx + 1) % pool.length];
    const nextTh = THEMES[nextName];
    if (!nextTh) return;

    window.__AGY_ROTATE_INFLIGHT__ = true;
    const nextBlobUrl = toShortBlobUrl(nextTh.wallpaper || '');

    const commitSwap = () => {
      if (removed) return;
      const perform = () => {
        if (removed) return;
        window.__AGY_ROTATE_INFLIGHT__ = false;
        const latest = getState();
        if (!latest.wpEnabled) return;
        if (!manual && (!latest.autoRotate || latest.customWp)) return;

        // Full synchronized swap: wallpaper + borders + ornaments + Quota HUD motif + titlebar pills!
        // Runs in ~1.5 ms (zero forced layout reflow, off-thread decoded, LRU-cached L-glass).
        const curStyleDef = INPUT_STYLES[latest.inputStyle];
        const nextMatchedInput = (latest.inputStyle === 'sync' || (curStyleDef && curStyleDef.themeRef))
          ? (findInputStyleKeyForTheme(nextName) || 'sync')
          : latest.inputStyle;
        applyTheme(
          { themeName: nextName, bubbleName: nextName, inputStyle: nextMatchedInput, customWp: '' },
          { skipSave: !manual, fromAutoRotate: !manual }
        );
        const modalBody = document.getElementById('agy-theme-modal-body');
        const backdrop = document.getElementById('agy-custom-theme-modal-backdrop');
        if (modalBody && backdrop && backdrop.style.display !== 'none' && typeof renderThemePanels === 'function') {
          renderThemePanels(modalBody);
        }
      };

      if (!manual && typeof window.requestIdleCallback === 'function') {
        window.requestIdleCallback(perform, { timeout: 3500 });
      } else {
        requestAnimationFrame(perform);
      }
    };

    // Pre-decode the 2K WebP off the main thread before touching DOM/CSS (zero frame drop)
    if (nextBlobUrl && typeof Image === 'function') {
      try {
        const pre = new Image();
        pre.decoding = 'async';
        pre.src = nextBlobUrl;
        if (typeof pre.decode === 'function') {
          pre.decode().then(commitSwap, commitSwap);
          return;
        }
      } catch (e) {}
    }
    commitSwap();
  }

  function scheduleAutoRotate(stOverride) {
    if (window.__AGY_ROTATE_TIMER__) {
      clearTimeout(window.__AGY_ROTATE_TIMER__);
      window.__AGY_ROTATE_TIMER__ = 0;
    }
    window.__AGY_ROTATE_DUE__ = false;
    window.__AGY_ROTATE_NEXT_AT__ = 0;
    const st = stOverride || getState();
    const mins = Number(st.autoRotateMin) || 0;
    if (!st.autoRotate || mins <= 0 || !st.wpEnabled || getWallpaperPool().length < 2) {
      return;
    }
    const delayMs = mins * 60000;
    window.__AGY_ROTATE_NEXT_AT__ = Date.now() + delayMs;
    window.__AGY_ROTATE_TIMER__ = setTimeout(() => {
      window.__AGY_ROTATE_TIMER__ = 0;
      if (document.hidden) {
        window.__AGY_ROTATE_DUE__ = true;
        return;
      }
      rotateToNextWallpaper(false);
    }, delayMs);
  }

  function checkAutoRotateDue() {
    if (document.hidden || window.__AGY_ROTATE_INFLIGHT__) return;
    if (window.__AGY_ROTATE_DUE__ || (window.__AGY_ROTATE_NEXT_AT__ && Date.now() >= window.__AGY_ROTATE_NEXT_AT__)) {
      window.__AGY_ROTATE_DUE__ = false;
      rotateToNextWallpaper(false);
    }
  }

  function syncTitleBarOverlay(stOverride, force = false) {
    const st = stOverride || getState();
    const activeTh = THEMES[st.themeName] || THEMES[DEFAULT_THEME_KEY] || {};
    const color = st.wpEnabled ? '#00000000' : '#111114';
    const symbolColor = (st.wpEnabled && activeTh.isLight) ? '#0f172a' : '#f8fafc';
    const key = `${color}|${symbolColor}`;
    if (!force && window.__AGY_LAST_TBO_KEY__ === key) return;
    window.__AGY_LAST_TBO_KEY__ = key;
    if (window.electronNative && typeof window.electronNative.setTitleBarOverlay === 'function') {
      try {
        window.electronNative.setTitleBarOverlay({ color, symbolColor });
      } catch (e) {}
    }
  }

  function clearTitleBarTimers() {
    if (Array.isArray(window.__AGY_TBO_TIMERS__)) {
      window.__AGY_TBO_TIMERS__.forEach(id => clearTimeout(id));
    }
    window.__AGY_TBO_TIMERS__ = [];
  }

  function scheduleTitleBarSync(stOverride) {
    clearTitleBarTimers();
    const st = stOverride || getState();
    syncTitleBarOverlay(st);
    [300, 900, 2000, 4000, 7000].forEach(ms => {
      window.__AGY_TBO_TIMERS__.push(setTimeout(() => syncTitleBarOverlay(), ms));
    });
  }

  function removeCustomTheme({ hotReload = false } = {}) {
    clearStartupQuotaTimer();
    if (!hotReload) {
      window.__AGY_STARTUP_QUOTA_SYNCED__ = false;
      window.__AGY_STARTUP_QUOTA_ATTEMPTS__ = 0;
      delete window.__AGY_BOOT_AT__;
    }
    if (removed) return;
    removed = true;
    try { window.__AGY_CHANNELS__?.teardownAll?.(); } catch (e) {}
    clearRpcPending();
    const extrasEl = document.getElementById('antigravity-custom-theme-extras');
    if (extrasEl) extrasEl.remove();
    const userCssEl = document.getElementById('agy-user-custom-css');
    if (userCssEl) userCssEl.remove();
    if (Object.keys(pendingSave).length) persistThemeConfig(pendingSave, false);
    window.__AGY_BLUR_GEN__ = (window.__AGY_BLUR_GEN__ || 0) + 1;
    if (window.__AGY_TICK_RAF__) cancelAnimationFrame(window.__AGY_TICK_RAF__);
    if (window.__AGY_METRICS_RAF__) cancelAnimationFrame(window.__AGY_METRICS_RAF__);
    window.__AGY_TICK_RAF__ = 0;
    window.__AGY_METRICS_RAF__ = 0;
    clearTitleBarTimers();
    if (window.__AGY_SAVE_TIMER__) { clearTimeout(window.__AGY_SAVE_TIMER__); window.__AGY_SAVE_TIMER__ = 0; }
    if (window.__AGY_BLUR_TIMER__) { clearTimeout(window.__AGY_BLUR_TIMER__); window.__AGY_BLUR_TIMER__ = 0; }
    if (window.__AGY_TICK_TIMER__) { clearTimeout(window.__AGY_TICK_TIMER__); window.__AGY_TICK_TIMER__ = 0; }
    if (window.__AGY_QUOTA_TIMER__) { clearInterval(window.__AGY_QUOTA_TIMER__); window.__AGY_QUOTA_TIMER__ = 0; }
    if (window.__AGY_ROTATE_TIMER__) { clearTimeout(window.__AGY_ROTATE_TIMER__); window.__AGY_ROTATE_TIMER__ = 0; }
    window.__AGY_ROTATE_DUE__ = false;
    window.__AGY_ROTATE_INFLIGHT__ = false;
    if (window.__AGY_BLUR_CACHE__ instanceof Map) {
      window.__AGY_BLUR_CACHE__.forEach((v) => {
        if (typeof v === 'string' && v.startsWith('blob:')) {
          try { URL.revokeObjectURL(v); } catch (e) {}
        }
      });
      window.__AGY_BLUR_CACHE__.clear();
    }
    if (window.__AGY_BLOB_CACHE__ instanceof Map) {
      window.__AGY_BLOB_CACHE__.forEach((v) => {
        if (typeof v === 'string' && v.startsWith('blob:')) {
          try { URL.revokeObjectURL(v); } catch (e) {}
        }
      });
      window.__AGY_BLOB_CACHE__.clear();
    }
    if (window.__AGY_SHELL_RO__) {
      try { window.__AGY_SHELL_RO__.disconnect(); } catch (e) {}
      window.__AGY_SHELL_RO__ = null;
    }
    if (window.__AGY_DOM_BUS_UNSUB__) {
      try { window.__AGY_DOM_BUS_UNSUB__(); } catch (e) {}
      window.__AGY_DOM_BUS_UNSUB__ = null;
    }
    if (window.__AGY_MODAL_OBSERVER__) {
      try { window.__AGY_MODAL_OBSERVER__.disconnect(); } catch (e) {}
      window.__AGY_MODAL_OBSERVER__ = null;
    }
    if (window.__AGY_SCROLL_AC__) {
      try { window.__AGY_SCROLL_AC__.abort(); } catch (e) {}
    }
    const styleEl = document.getElementById('antigravity-custom-theme-active');
    if (styleEl) styleEl.remove();
    const wpStyleEl = document.getElementById('antigravity-custom-theme-wp');
    if (wpStyleEl) wpStyleEl.remove();
    const metricsEl = document.getElementById('antigravity-custom-theme-metrics');
    if (metricsEl) metricsEl.remove();
    window.__AGY_LAST_METRICS_CSS__ = '';
    window.__AGY_METRICS_STATE__ = { glassBg: '', beforeClip: '', holeClip: '' };
    const navBtn = document.getElementById('agy-custom-theme-sidebar-btn');
    if (navBtn) navBtn.remove();
    const settingsBtn = document.getElementById('agy-custom-theme-settings-btn');
    if (settingsBtn) settingsBtn.remove();
    if (typeof cleanupNativeConvWidthControl === 'function') cleanupNativeConvWidthControl();
    clearStudioTooltipTimers();
    const modal = document.getElementById('agy-custom-theme-modal-backdrop');
    if (modal) modal.remove();
    const quotaCard = document.getElementById('agy-quota-sidebar-card');
    if (quotaCard) quotaCard.remove();
    const quotaPill = document.getElementById('agy-quota-titlebar-pill');
    if (quotaPill) quotaPill.remove();
    const quotaPop = document.getElementById('agy-quota-popover');
    if (quotaPop) quotaPop.remove();
    const quotaHideStyle = document.getElementById('agy-quota-sync-hide-style');
    if (quotaHideStyle) quotaHideStyle.remove();
    const shell = document.querySelector('.agy-shell');
    if (shell) {
      if (shell.dataset.agyHoleActive) delete shell.dataset.agyHoleActive;
      if (shell.dataset.agySideGlass) delete shell.dataset.agySideGlass;
      ['--agy-hole-clip', '--agy-l-glass-bg', '--agy-sidebar-w', '--agy-hdr-h', '--agy-side-l', '--agy-side-t', '--agy-side-r', '--agy-side-b'].forEach((p) => shell.style.removeProperty(p));
    }
    if (!hotReload) {
      delete window.__AGY_LANG__;
      delete window.__AGY_TR__;
      if (window.electronNative && typeof window.electronNative.setTitleBarOverlay === 'function') {
        try {
          window.electronNative.setTitleBarOverlay({ color: '#111114', symbolColor: '#f8fafc' });
        } catch (e) {}
      }
    }
  }

  function studioApi() {
    return typeof window !== 'undefined' ? window.__AGY_STUDIO_INTERACTIVE__ : null;
  }
  function getStudioSettingMeta(lang) {
    return studioApi()?.getStudioSettingMeta?.(lang || getUiLang()) || {};
  }
  function normalizeStudioSearch(value) {
    return studioApi()?.normalizeStudioSearch?.(value) || '';
  }
  function matchStudioSetting(rawQuery, entry) {
    return studioApi()?.matchStudioSetting?.(rawQuery, entry) || 0;
  }
  function positionStudioTooltip(tip, anchorEl, dialogEl) {
    return studioApi()?.positionStudioTooltip?.(tip, anchorEl, dialogEl);
  }
  function showStudioTooltip(anchorEl, meta, backdrop, immediate = false) {
    return studioApi()?.showTooltip?.(anchorEl, meta, backdrop, immediate);
  }
  function hideStudioTooltip(immediate = true) {
    return studioApi()?.hideTooltip?.(immediate);
  }
  function clearStudioTooltipTimers() {
    return studioApi()?.clearTooltipTimers?.();
  }
  function setupStudioInteractive(container) {
    return studioApi()?.setup?.(container, {
      themes: THEMES,
      inputStyles: INPUT_STYLES,
      inputStyleLabel,
      inputStyleDesc,
      lang: getUiLang(),
    }) || null;
  }
  function syncStudioHeaderLang(backdrop, lang) {
    return studioApi()?.syncHeaderLang?.(backdrop, lang || getUiLang(), THEME_KEYS.length);
  }

  window.__ANTIGRAVITY_REMOVE_CUSTOM_THEME__?.({ hotReload: true });
  window.__ANTIGRAVITY_RECEIVE_QUOTA__ = applyExternalQuotaCache;
  window.__ANTIGRAVITY_APPLY_CUSTOM_THEME__ = applyTheme;
  window.__ANTIGRAVITY_REMOVE_CUSTOM_THEME__ = removeCustomTheme;
  window.__ANTIGRAVITY_OPEN_THEME_MODAL__ = openCustomThemeModal;
  window.__ANTIGRAVITY_NEXT_WALLPAPER__ = () => rotateToNextWallpaper(true);
  window.__ANTIGRAVITY_AUTO_ROTATE_TICK__ = () => rotateToNextWallpaper(false);

  applyTheme({}, { initial: true, skipSave: true });

  function openCustomThemeModal() {
    if (removed) return;
    const initLang = getUiLang();
    let backdrop = document.getElementById('agy-custom-theme-modal-backdrop');
    const wasHidden = !backdrop || backdrop.style.display === 'none';
    if (!backdrop) {
      backdrop = document.createElement('div');
      backdrop.id = 'agy-custom-theme-modal-backdrop';
      backdrop.style.cssText = `
        position: fixed;
        inset: 0;
        z-index: 99999;
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 32px;
        background: rgba(0, 0, 0, 0.65);
        backdrop-filter: blur(10px);
      `;

      backdrop.innerHTML = `
        <div id="agy-custom-theme-modal-dialog" style="background: rgba(16, 12, 11, 0.97); border: 1.2px solid rgba(212, 148, 106, 0.35); border-radius: 18px; width: 100%; max-width: 900px; height: 86vh; max-height: 860px; display: flex; flex-direction: column; overflow: hidden; box-shadow: 0 24px 64px rgba(0, 0, 0, 0.9), 0 0 32px rgba(224, 142, 85, 0.25); font-family: system-ui, -apple-system, sans-serif;">
          <div id="agy-custom-theme-modal-header" style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 12px; padding: 16px 26px; border-bottom: 1px solid rgba(255, 255, 255, 0.08); background: rgba(22, 16, 14, 0.85);">
            <div style="display: flex; align-items: center; gap: 10px; flex-shrink: 0;">
              <span style="font-size: 17px; font-weight: 600; color: #f4f4f5; letter-spacing: -0.2px;">Custom Theme Studio</span>
              <span id="agy-custom-theme-badge" style="font-size: 11.5px; padding: 2.5px 9px; border-radius: 9999px; background: rgba(224, 142, 85, 0.2); color: #e08e55; font-weight: 500; border: 1px solid rgba(224, 142, 85, 0.3);">${initLang === 'vi' ? `${THEME_KEYS.length} Preset` : `${THEME_KEYS.length} Preset${THEME_KEYS.length > 1 ? 's' : ''}`}</span>
            </div>
            <div id="agy-studio-search-wrap">
              <svg xmlns="http://www.w3.org/2000/svg" width="13.5" height="13.5" viewBox="0 0 24 24" fill="none" stroke="#94a3b8" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" style="flex-shrink: 0; pointer-events: none;"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>
              <input id="agy-studio-search-input" class="no-focus-ring" type="text" placeholder="${tr('Search settings...', 'Tìm nhanh settings...', initLang)}" autocomplete="off" spellcheck="false" aria-label="${tr('Search Custom Theme Studio settings', 'Tìm kiếm settings trong Custom Theme Studio', initLang)}" />
              <kbd id="agy-studio-search-kbd">Ctrl+F</kbd>
              <div id="agy-studio-search-nav">
                <span id="agy-studio-search-count" aria-live="polite"></span>
                <button id="agy-studio-search-prev" class="agy-studio-search-btn" type="button" aria-label="${tr('Previous match', 'Kết quả trước', initLang)}" title="${tr('Previous match (Shift+Enter)', 'Kết quả trước (Shift+Enter)', initLang)}">↑</button>
                <button id="agy-studio-search-next" class="agy-studio-search-btn" type="button" aria-label="${tr('Next match', 'Kết quả tiếp', initLang)}" title="${tr('Next match (Enter)', 'Kết quả tiếp (Enter)', initLang)}">↓</button>
                <button id="agy-studio-search-clear" class="agy-studio-search-btn" type="button" aria-label="${tr('Clear search', 'Xoá tìm kiếm', initLang)}" title="${tr('Clear search (Esc)', 'Xoá tìm kiếm (Esc)', initLang)}">✕</button>
              </div>
            </div>
            <div style="display: flex; align-items: center; gap: 8px; flex-shrink: 0;">
              <div id="agy-studio-lang-switch" role="group" aria-label="${tr('Interface language', 'Ngôn ngữ giao diện', initLang)}">
                <button id="agy-studio-lang-en" class="agy-studio-lang-btn" type="button" data-lang="en" aria-pressed="${initLang === 'en' ? 'true' : 'false'}">EN</button>
                <button id="agy-studio-lang-vi" class="agy-studio-lang-btn" type="button" data-lang="vi" aria-pressed="${initLang === 'vi' ? 'true' : 'false'}">VI</button>
              </div>
              <button id="agy-theme-modal-close-btn" type="button" aria-label="${tr('Close Custom Theme Studio', 'Đóng Custom Theme Studio', initLang)}" style="background: rgba(255, 255, 255, 0.06); border: 1px solid rgba(255, 255, 255, 0.1); color: #d4d4d8; cursor: pointer; width: 30px; height: 30px; border-radius: 8px; font-size: 15px; display: flex; align-items: center; justify-content: center; flex-shrink: 0; transition: background-color 0.15s ease, color 0.15s ease, border-color 0.15s ease;">✕</button>
            </div>
          </div>
          <div id="agy-theme-modal-body" style="flex: 1; overflow-y: auto; height: 100%;"></div>
        </div>
      `;

      document.body.appendChild(backdrop);

      const searchInput = backdrop.querySelector('#agy-studio-search-input');
      const prevBtn = backdrop.querySelector('#agy-studio-search-prev');
      const nextBtn = backdrop.querySelector('#agy-studio-search-next');
      const clearBtn = backdrop.querySelector('#agy-studio-search-clear');
      const langSwitch = backdrop.querySelector('#agy-studio-lang-switch');
      const langEnBtn = backdrop.querySelector('#agy-studio-lang-en');
      const langViBtn = backdrop.querySelector('#agy-studio-lang-vi');
      const modalBody = backdrop.querySelector('#agy-theme-modal-body');

      const switchLanguage = (nextLang) => {
        if (nextLang !== 'en' && nextLang !== 'vi') return;
        if (getUiLang() === nextLang) return;
        hideStudioTooltip(true);
        const prevScroll = modalBody?.querySelector?.('#agy-theme-scroll-container')?.scrollTop || 0;
        applyTheme({ language: nextLang });
        if (modalBody) {
          renderThemePanels(modalBody);
          const nextScrollEl = modalBody.querySelector?.('#agy-theme-scroll-container');
          if (nextScrollEl) nextScrollEl.scrollTop = prevScroll;
        }
        syncStudioHeaderLang(backdrop, nextLang);
      };
      if (langEnBtn) langEnBtn.addEventListener('click', () => switchLanguage('en'));
      if (langViBtn) langViBtn.addEventListener('click', () => switchLanguage('vi'));
      if (langSwitch && typeof langSwitch.addEventListener === 'function') {
        langSwitch.addEventListener('mouseenter', () => {
          const cur = getUiLang();
          showStudioTooltip(langSwitch, {
            title: tr('Language (EN / VI)', 'Ngôn ngữ (EN / VI)', cur),
            badge: tr('Interface', 'Giao diện', cur),
            desc: tr(
              'Switch the entire theme interface (Studio, tooltips, Quota HUD, and channels) between English and Vietnamese.',
              'Chuyển toàn bộ giao diện theme (Studio, tooltip, Quota HUD và các channel) giữa Tiếng Anh và Tiếng Việt. Các thuật ngữ chuyên dụng được giữ nguyên.',
              cur
            ),
          }, backdrop, false);
        });
        langSwitch.addEventListener('mouseleave', () => hideStudioTooltip(false));
      }

      const closeModal = () => {
        hideStudioTooltip(true);
        if (searchInput && searchInput.value) {
          searchInput.value = '';
          backdrop.__agyStudioCtrl?.applySearch('', { scroll: false });
        }
        backdrop.style.display = 'none';
      };

      if (modalBody && typeof modalBody.addEventListener === 'function') {
        modalBody.addEventListener('scroll', () => hideStudioTooltip(true), { passive: true });
      }
      if (searchInput) {
        searchInput.addEventListener('input', () => {
          hideStudioTooltip(true);
          backdrop.__agyStudioCtrl?.applySearch(searchInput.value, { scroll: true });
        });
        searchInput.addEventListener('keydown', (e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            backdrop.__agyStudioCtrl?.stepSearch(e.shiftKey ? -1 : 1);
          } else if (e.key === 'Escape' && searchInput.value) {
            e.preventDefault();
            e.stopPropagation();
            searchInput.value = '';
            backdrop.__agyStudioCtrl?.applySearch('', { scroll: false });
          }
        });
      }
      if (prevBtn) {
        prevBtn.addEventListener('click', () => backdrop.__agyStudioCtrl?.stepSearch(-1));
      }
      if (nextBtn) {
        nextBtn.addEventListener('click', () => backdrop.__agyStudioCtrl?.stepSearch(1));
      }
      if (clearBtn) {
        clearBtn.addEventListener('click', () => {
          if (searchInput) {
            searchInput.value = '';
            searchInput.focus();
          }
          backdrop.__agyStudioCtrl?.applySearch('', { scroll: false });
        });
      }

      backdrop.addEventListener('click', (e) => {
        if (e.target === backdrop) closeModal();
      });
      backdrop.querySelector('#agy-theme-modal-close-btn').addEventListener('click', closeModal);
      window.addEventListener('keydown', (e) => {
        if (backdrop.style.display === 'none') return;
        const keyLower = String(e.key || '').toLowerCase();
        if ((e.ctrlKey || e.metaKey) && !e.altKey && keyLower === 'f') {
          if (searchInput) {
            e.preventDefault();
            e.stopPropagation();
            searchInput.focus();
            if (typeof searchInput.select === 'function') searchInput.select();
          }
          return;
        }
        if (e.key === '/' && !e.ctrlKey && !e.metaKey && !e.altKey) {
          const active = document.activeElement;
          const tag = active && active.tagName ? active.tagName.toUpperCase() : '';
          if (tag !== 'INPUT' && tag !== 'TEXTAREA' && tag !== 'SELECT' && !(active && active.isContentEditable)) {
            if (searchInput) {
              e.preventDefault();
              searchInput.focus();
              if (typeof searchInput.select === 'function') searchInput.select();
            }
          }
          return;
        }
        if (e.key === 'Escape') {
          if (searchInput && searchInput.value) {
            e.preventDefault();
            searchInput.value = '';
            backdrop.__agyStudioCtrl?.applySearch('', { scroll: false });
            return;
          }
          closeModal();
        }
      }, window.__AGY_SCROLL_AC__ ? { signal: window.__AGY_SCROLL_AC__.signal } : undefined);
    }

    backdrop.style.display = 'flex';
    if (wasHidden) {
      const searchInput = backdrop.querySelector('#agy-studio-search-input');
      if (searchInput) searchInput.value = '';
    }
    syncStudioHeaderLang(backdrop, initLang);
    const body = backdrop.querySelector('#agy-theme-modal-body');
    renderThemePanels(body);
  }

  function renderThemePanels(container) {
    const st = getState();
    const lang = getUiLang(st);
    const t = (en, vi) => tr(en, vi, lang);
    const mainTheme = THEMES[st.themeName] || THEMES[DEFAULT_THEME_KEY] || {};
    const effUserAv = st.userAvatar === 'none' ? '' : (st.userAvatar || mainTheme.userAvatar || '');
    const effAgentAv = st.agentAvatar === 'none' ? '' : (st.agentAvatar || mainTheme.agentAvatar || '');

    container.innerHTML = `
      <div id="agy-theme-scroll-container" style="padding: 24px 32px 48px 32px; max-width: 860px; margin: 0 auto; overflow-y: auto; height: 100%; color: #f4f4f5;">
        <div style="border: 1px solid ${mainTheme.borderColor}; background: ${mainTheme.cardBg || 'rgba(22, 16, 14, 0.72)'}; border-radius: 12px; padding: 16px 20px; margin-bottom: 14px; display: flex; flex-direction: column; gap: 12px;">
          <div style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 10px;">
            <div>
              <div style="font-size: 14.5px; font-weight: 600; color: #f4f4f5; margin-bottom: 2px;">${t('Wallpaper, Pre-Baked Blur & Config', 'Wallpaper, Pre-Baked Blur & Cấu hình')}</div>
              <div style="font-size: 12.5px; color: #a1a1aa;">${t('Balance artwork clarity, 120fps pre-baked frosted glass blur, or share config JSON.', 'Cân bằng độ nét hình nền, làm mờ frosted glass 120fps dựng sẵn, hoặc chia sẻ config JSON.')}</div>
            </div>
            <div style="display: flex; align-items: center; gap: 10px; flex-wrap: wrap;">
              <label style="display: flex; align-items: center; gap: 6px; font-size: 12.5px; color: #d4d4d8; cursor: pointer;">
                <input id="agy-wp-toggle" type="checkbox" ${st.wpEnabled ? 'checked' : ''} style="accent-color: ${mainTheme.primary}; cursor: pointer;" />
                Backdrop
              </label>
              <label style="display: flex; align-items: center; gap: 6px; font-size: 12.5px; color: #d4d4d8; cursor: pointer;">
                <input id="agy-quota-sb-toggle" type="checkbox" ${st.showQuotaSidebar ? 'checked' : ''} style="accent-color: ${mainTheme.primary}; cursor: pointer;" />
                Sidebar Quota
              </label>
              <label style="display: flex; align-items: center; gap: 6px; font-size: 12.5px; color: #d4d4d8; cursor: pointer;">
                <input id="agy-quota-tb-toggle" type="checkbox" ${st.showQuotaTitlebar ? 'checked' : ''} style="accent-color: ${mainTheme.primary}; cursor: pointer;" />
                Titlebar Quota
              </label>
              <label style="display: flex; align-items: center; gap: 5px; font-size: 12px; color: #d4d4d8; white-space: nowrap;">
                ${t('Quota Sync', 'Đồng bộ Quota')}
                <select id="agy-quota-sync-select" name="quotaSyncSeconds" style="color-scheme: dark; background: rgba(15, 23, 42, 0.85); color: #f4f4f5; border: 1px solid ${mainTheme.borderColor}; border-radius: 7px; padding: 3px 6px; font-size: 12px; cursor: pointer;">
                  ${QUOTA_SYNC_INTERVALS.map(seconds => `<option value="${seconds}" ${st.quotaSyncSeconds === seconds ? 'selected' : ''}>${seconds < 60 ? `${seconds}s` : `${seconds / 60}${t('m', 'p')}`}</option>`).join('')}
                </select>
              </label>
              <label style="display: flex; align-items: center; gap: 6px; font-size: 12.5px; color: #d4d4d8; cursor: pointer;">
                <input id="agy-compact-sb-toggle" type="checkbox" ${st.compactSidebar ? 'checked' : ''} style="accent-color: ${mainTheme.primary}; cursor: pointer;" />
                Compact Sidebar
              </label>
              <label style="display: flex; align-items: center; gap: 6px; font-size: 12.5px; color: #d4d4d8; cursor: pointer;">
                <input id="agy-ai-card-toggle" type="checkbox" ${st.showAiCard ? 'checked' : ''} style="accent-color: ${mainTheme.primary}; cursor: pointer;" />
                AI Card
              </label>
              <label style="display: flex; align-items: center; gap: 5px; font-size: 12px; color: #d4d4d8;">
                ${t('Auto', 'Tự đổi')}
                <select id="agy-rotate-select" style="background: rgba(15, 23, 42, 0.85); color: #f4f4f5; border: 1px solid ${mainTheme.borderColor}; border-radius: 7px; padding: 3px 6px; font-size: 12px; cursor: pointer;">
                  ${[
                    [0, t('Off', 'Tắt')],
                    [2, `2${t('m', 'p')}`],
                    [5, `5${t('m', 'p')}`],
                    [10, `10${t('m', 'p')}`],
                    [15, `15${t('m', 'p')}`],
                    [30, `30${t('m', 'p')}`]
                  ].map(([val, lbl]) => {
                    const curVal = st.autoRotate ? st.autoRotateMin : 0;
                    return `<option value="${val}" ${curVal === val ? 'selected' : ''}>${lbl}</option>`;
                  }).join('')}
                </select>
              </label>
              <button id="agy-rotate-next" type="button" style="padding: 4px 9px; border-radius: 8px; background: ${mainTheme.glow}; border: 1px solid ${mainTheme.borderColor}; color: ${mainTheme.primary}; font-size: 12px; font-weight: 600; cursor: pointer; white-space: nowrap;">
                ${t('Next ⏭', 'Kế tiếp ⏭')}
              </button>
              <label style="display: flex; align-items: center; gap: 6px; font-size: 12px; color: #a1a1aa;">
                ${t('Dim', 'Độ tối')}
                <input id="agy-dim-slider" type="range" min="15" max="92" value="${st.dimming}" style="width: 96px; cursor: pointer; accent-color: #ffffff; height: 5px;" />
                <span id="agy-dim-val" style="min-width: 32px; text-align: right;">${st.dimming}%</span>
              </label>
              <label style="display: flex; align-items: center; gap: 6px; font-size: 12px; color: #a1a1aa;">
                ${t('Blur', 'Độ mờ')}
                <input id="agy-blur-slider" type="range" min="0" max="16" value="${st.glassBlur}" style="width: 78px; cursor: pointer; accent-color: ${mainTheme.primary}; height: 5px;" />
                <span id="agy-blur-val" style="min-width: 30px; text-align: right;">${st.glassBlur}px</span>
              </label>
              <label style="padding: 5px 10px; border-radius: 8px; background: rgba(255, 255, 255, 0.08); border: 1px solid ${mainTheme.borderColor}; color: #f4f4f5; font-size: 12px; cursor: pointer; white-space: nowrap;">
                ${t('Custom Image', 'Ảnh riêng')}
                <input id="agy-wp-upload" type="file" accept="image/*" style="display: none;" />
              </label>
              <button id="agy-restore-preset-images" type="button" class="agy-image-recovery" ${selectedRemotePresets(st).length ? '' : 'hidden'}>${t('Restore Preset Images', 'Khôi phục ảnh Preset')}</button>
              <button id="agy-restore-saved-images" type="button" class="agy-image-recovery" ${Object.keys(legacyImages).length ? '' : 'hidden'}>${t('Restore Saved Images', 'Khôi phục ảnh đã lưu')}</button>
              <button id="agy-export-btn" type="button" style="padding: 5px 10px; border-radius: 8px; background: rgba(255, 255, 255, 0.08); border: 1px solid rgba(255, 255, 255, 0.16); color: #f4f4f5; font-size: 12px; cursor: pointer; white-space: nowrap;">
                ${t('Export JSON', 'Xuất JSON')}
              </button>
              <button id="agy-import-toggle" type="button" style="padding: 5px 10px; border-radius: 8px; background: rgba(255, 255, 255, 0.08); border: 1px solid rgba(255, 255, 255, 0.16); color: #f4f4f5; font-size: 12px; cursor: pointer; white-space: nowrap;">
                ${t('Import JSON', 'Nhập JSON')}
              </button>
              <button id="agy-reset-btn" type="button" style="padding: 5px 10px; border-radius: 8px; background: rgba(239, 68, 68, 0.14); border: 1px solid rgba(239, 68, 68, 0.35); color: #fca5a5; font-size: 12px; cursor: pointer; white-space: nowrap;">
                ${t('Reset', 'Đặt lại')}
              </button>
            </div>
          </div>
          <div id="agy-image-status" role="status" style="font-size: 12px; color: #fca5a5;"></div>
          <div id="agy-import-box" style="display: none; flex-direction: column; gap: 8px; padding-top: 8px; border-top: 1px solid rgba(255,255,255,0.08);">
            <textarea id="agy-import-text" rows="3" placeholder='${t('Paste exported theme config JSON here (e.g. {"themeName":"Itachi Blood Moon","dimming":45,...})', 'Dán config JSON đã xuất vào đây (vd: {"themeName":"Itachi Blood Moon","dimming":45,...})')}' style="width: 100%; box-sizing: border-box; background: rgba(0,0,0,0.35); color: #f4f4f5; border: 1px solid ${mainTheme.borderColor}; border-radius: 8px; padding: 8px 10px; font-family: monospace; font-size: 12px; resize: vertical;"></textarea>
            <div style="display: flex; justify-content: flex-end; align-items: center; gap: 8px;">
              <span id="agy-import-msg" style="font-size: 12px; color: #fca5a5;"></span>
              <button id="agy-import-apply" type="button" style="padding: 5px 12px; border-radius: 7px; background: ${mainTheme.primary}; color: #090d16; font-weight: 600; font-size: 12px; border: none; cursor: pointer;">${t('Apply JSON', 'Áp dụng JSON')}</button>
            </div>
          </div>
        </div>

        <div style="border: 1px solid ${mainTheme.borderColor}; background: ${mainTheme.cardBg || 'rgba(22, 16, 14, 0.72)'}; border-radius: 12px; padding: 14px 20px; margin-bottom: 14px; display: flex; flex-direction: column; gap: 10px;">
          <div style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 10px;">
            <div>
              <div style="font-size: 14.5px; font-weight: 600; color: #f4f4f5; margin-bottom: 2px;">Pixel Companions ✨</div>
              <div style="font-size: 12px; color: #a1a1aa;">${t('Interactive pixel companions above composer — drag &amp; toss, stack 5 high, 11 day/night habitat props &amp; rainbow cat easter egg.', 'Thú cưng pixel tương tác phía trên composer — kéo thả &amp; tung ném, xếp chồng 5 tầng, 11 habitat props ngày/đêm &amp; easter egg mèo cầu vồng.')}</div>
            </div>
            <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
              <select id="agy-mascot-select" style="color-scheme: dark; background: rgba(15, 23, 42, 0.88); color: #f4f4f5; border: 1px solid ${mainTheme.borderColor}; border-radius: 7px; padding: 4px 8px; font-size: 12px; cursor: pointer;">
                <option value="off" ${st.mascot === 'off' ? 'selected' : ''}>${t('Off (0 B)', 'Tắt (0 B)')}</option>
                <option value="crab" ${st.mascot === 'crab' ? 'selected' : ''}>${t('Dual (Clawd + Cat)', 'Bộ đôi (Clawd + Mèo)')}</option>
                <option value="minis" ${st.mascot === 'minis' ? 'selected' : ''}>${t('Dual + 3 Minis', 'Bộ đôi + 3 Mini')}</option>
                <option value="quad" ${st.mascot === 'quad' ? 'selected' : ''}>${t('Quad (4 Species)', 'Bộ tứ (4 loài)')}</option>
                <option value="quad-minis" ${st.mascot === 'quad-minis' ? 'selected' : ''}>${t('Full Squad (4 + 3 Minis)', 'Đủ đội (4 + 3 Mini)')}</option>
                ${!['off', 'crab', 'minis', 'quad', 'quad-minis'].includes(st.mascot) ? `<option value="${escapeHtml(st.mascot)}" selected>${t('Custom', 'Tuỳ chỉnh')} (${escapeHtml(st.mascot)})</option>` : ''}
              </select>
              <select id="agy-mascot-habitat-select" style="color-scheme: dark; background: rgba(15, 23, 42, 0.88); color: #f4f4f5; border: 1px solid ${mainTheme.borderColor}; border-radius: 7px; padding: 4px 8px; font-size: 12px; cursor: pointer;">
                ${HABITAT_MODES_ALL.map(m => `<option value="${m}" ${st.mascotHabitatMode === m ? 'selected' : ''}>Prop: ${m}</option>`).join('')}
              </select>
              <select id="agy-mascot-scale-select" style="color-scheme: dark; background: rgba(15, 23, 42, 0.88); color: #f4f4f5; border: 1px solid ${mainTheme.borderColor}; border-radius: 7px; padding: 4px 8px; font-size: 12px; cursor: pointer;">
                <option value="2" ${st.mascotScale === 2 ? 'selected' : ''}>2px</option>
                <option value="3" ${st.mascotScale === 3 ? 'selected' : ''}>${t('3px (Default)', '3px (Mặc định)')}</option>
                <option value="4" ${st.mascotScale === 4 ? 'selected' : ''}>4px</option>
              </select>
              <select id="agy-mascot-sticker-select" style="color-scheme: dark; background: rgba(15, 23, 42, 0.88); color: #f4f4f5; border: 1px solid ${mainTheme.borderColor}; border-radius: 7px; padding: 4px 8px; font-size: 12px; cursor: pointer;">
                <option value="coexist" ${st.mascotStickerMode === 'coexist' ? 'selected' : ''}>${t('Sticker: Coexist', 'Sticker: Song song')}</option>
                <option value="replace" ${st.mascotStickerMode === 'replace' ? 'selected' : ''}>${t('Sticker: Replace', 'Sticker: Thay thế')}</option>
              </select>
            </div>
          </div>
          <div style="display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 10px; padding-top: 6px; border-top: 1px solid rgba(255,255,255,0.07);">
            <div style="display: flex; align-items: center; gap: 12px; flex-wrap: wrap;">
              <label style="display: flex; align-items: center; gap: 5px; font-size: 12px; color: #d4d4d8; cursor: pointer;">
                <input id="agy-mascot-hab-toggle" type="checkbox" ${st.mascotHabitat ? 'checked' : ''} style="accent-color: ${mainTheme.primary}; cursor: pointer;" />
                Habitat Props
              </label>
              <label style="display: flex; align-items: center; gap: 5px; font-size: 12px; color: #d4d4d8; cursor: pointer;">
                <input id="agy-mascot-hop-toggle" type="checkbox" ${st.mascotHop ? 'checked' : ''} style="accent-color: ${mainTheme.primary}; cursor: pointer;" />
                Cross-Pane Hop
              </label>
              <label style="display: flex; align-items: center; gap: 5px; font-size: 12px; color: #d4d4d8; cursor: pointer;">
                <input id="agy-mascot-tint-toggle" type="checkbox" ${st.mascotThemeTint ? 'checked' : ''} style="accent-color: ${mainTheme.primary}; cursor: pointer;" />
                Theme Glow Tint
              </label>
            </div>
            <div style="display: flex; align-items: center; gap: 6px; flex-wrap: wrap;">
              <button class="agy-mascot-demo-btn" data-demo="stack" type="button" style="padding: 3px 8px; border-radius: 7px; background: rgba(255,255,255,0.08); border: 1px solid rgba(255,255,255,0.14); color: #f4f4f5; font-size: 11.5px; cursor: pointer;">🗼 ${t('Stack', 'Xếp chồng')}</button>
              <button class="agy-mascot-demo-btn" data-demo="toss" type="button" style="padding: 3px 8px; border-radius: 7px; background: rgba(255,255,255,0.08); border: 1px solid rgba(255,255,255,0.14); color: #f4f4f5; font-size: 11.5px; cursor: pointer;">🚀 ${t('Toss', 'Tung')}</button>
              <button class="agy-mascot-demo-btn" data-demo="feedDonut" type="button" style="padding: 3px 8px; border-radius: 7px; background: rgba(255,255,255,0.08); border: 1px solid rgba(255,255,255,0.14); color: #f4f4f5; font-size: 11.5px; cursor: pointer;">🍩 Donut</button>
              <button class="agy-mascot-demo-btn" data-demo="feedCoffee" type="button" style="padding: 3px 8px; border-radius: 7px; background: rgba(255,255,255,0.08); border: 1px solid rgba(255,255,255,0.14); color: #f4f4f5; font-size: 11.5px; cursor: pointer;">☕ ${t('Coffee', 'Cà phê')}</button>
              <button class="agy-mascot-demo-btn" data-demo="rainbow" type="button" style="padding: 3px 8px; border-radius: 7px; background: rgba(255,255,255,0.08); border: 1px solid rgba(255,255,255,0.14); color: #f4f4f5; font-size: 11.5px; cursor: pointer;">🌈 ${t('Rainbow', 'Cầu vồng')}</button>
              <button class="agy-mascot-demo-btn" data-demo="doze" type="button" style="padding: 3px 8px; border-radius: 7px; background: rgba(255,255,255,0.08); border: 1px solid rgba(255,255,255,0.14); color: #f4f4f5; font-size: 11.5px; cursor: pointer;">💤 ${t('Doze', 'Ngủ gật')}</button>
            </div>
          </div>
        </div>

        <div style="border: 1px solid ${mainTheme.borderColor}; background: ${mainTheme.cardBg || 'rgba(22, 16, 14, 0.72)'}; border-radius: 12px; padding: 14px 20px; margin-bottom: 14px; display: flex; flex-direction: column; gap: 10px;">
          <div>
            <div style="font-size: 14px; font-weight: 600; color: #f4f4f5; margin-bottom: 2px;">${t('On-Demand Modules &amp; Typography (Pure Rust Channels)', 'Modules theo yêu cầu &amp; Typography (Pure Rust Channels)')}</div>
            <div style="font-size: 12px; color: #a1a1aa;">${t('Disabled channels stay 0 B injected. Toggle features or customize fonts &amp; conversation scrim.', 'Channel khi tắt giữ nguyên 0 B nạp vào trang. Bật/tắt tính năng hoặc tuỳ chỉnh font &amp; chat scrim.')}</div>
          </div>
          <div style="display: flex; align-items: center; gap: 12px; flex-wrap: wrap;">
            <label style="display: flex; align-items: center; gap: 5px; font-size: 12px; color: #d4d4d8; cursor: pointer;"><input id="agy-ch-wb" type="checkbox" ${st.workbenchEnhancer ? 'checked' : ''} style="accent-color:${mainTheme.primary};"/>Workbench (Fold/Outline)</label>
            <label style="display: flex; align-items: center; gap: 5px; font-size: 12px; color: #d4d4d8; cursor: pointer;"><input id="agy-ch-ctx" type="checkbox" ${st.contextMenu ? 'checked' : ''} style="accent-color:${mainTheme.primary};"/>/btw Context Menu</label>
            <label style="display: flex; align-items: center; gap: 5px; font-size: 12px; color: #d4d4d8; cursor: pointer;"><input id="agy-ch-caret" type="checkbox" ${st.smoothCaret ? 'checked' : ''} style="accent-color:${mainTheme.primary};"/>Smooth Caret</label>
            <label style="display: flex; align-items: center; gap: 5px; font-size: 12px; color: #d4d4d8; cursor: pointer;"><input id="agy-ch-fade" type="checkbox" ${st.streamFade ? 'checked' : ''} style="accent-color:${mainTheme.primary};"/>Stream Fade</label>
            <label style="display: flex; align-items: center; gap: 5px; font-size: 12px; color: #d4d4d8; cursor: pointer;"><input id="agy-ch-diff" type="checkbox" ${st.inlineDiff ? 'checked' : ''} style="accent-color:${mainTheme.primary};"/>Inline Diff</label>
            <label style="display: flex; align-items: center; gap: 5px; font-size: 12px; color: #d4d4d8; cursor: pointer;"><input id="agy-ch-p2d" type="checkbox" ${st.periodicPicker ? 'checked' : ''} style="accent-color:${mainTheme.primary};"/>2D Model Picker</label>
            <label style="display: flex; align-items: center; gap: 5px; font-size: 12px; color: #d4d4d8; cursor: pointer;"><input id="agy-ch-eff" type="checkbox" ${st.effortSlider ? 'checked' : ''} style="accent-color:${mainTheme.primary};"/>Effort Slider</label>
            <label style="display: flex; align-items: center; gap: 5px; font-size: 12px; color: #d4d4d8; cursor: pointer;"><input id="agy-ch-eff-mem" type="checkbox" ${st.effortMemory ? 'checked' : ''} style="accent-color:${mainTheme.primary};"/>Effort Memory</label>
            <label style="display: flex; align-items: center; gap: 5px; font-size: 12px; color: #d4d4d8; cursor: pointer;"><input id="agy-ch-tel" type="checkbox" ${st.telemetryBar ? 'checked' : ''} style="accent-color:${mainTheme.primary};"/>Chat Telemetry (Quota + tok/s)</label>
            <label style="display: flex; align-items: center; gap: 5px; font-size: 12px; color: #d4d4d8; cursor: pointer;"><input id="agy-ch-hp" type="checkbox" ${st.hostPerf ? 'checked' : ''} style="accent-color:${mainTheme.primary};"/>Host Perf Accelerator</label>
            <label style="display: flex; align-items: center; gap: 5px; font-size: 12px; color: #d4d4d8; cursor: pointer;"><input id="agy-ch-cg" type="checkbox" ${st.contextGuard ? 'checked' : ''} style="accent-color:${mainTheme.primary};"/>Context Guard</label>
            <label style="display: flex; align-items: center; gap: 5px; font-size: 12px; color: #d4d4d8; cursor: pointer;"><input id="agy-ch-drafts" type="checkbox" ${st.composerDrafts ? 'checked' : ''} style="accent-color:${mainTheme.primary};"/>${t('Draft Persistence', 'Lưu bản nháp')}</label>
            <label style="display: flex; align-items: center; gap: 5px; font-size: 12px; color: #d4d4d8; cursor: pointer;"><input id="agy-ch-focus" type="checkbox" ${st.strictInputFocus ? 'checked' : ''} style="accent-color:${mainTheme.primary};"/>Strict Focus Guard</label>
            <label style="display: flex; align-items: center; gap: 5px; font-size: 12px; color: #d4d4d8; cursor: pointer;"><input id="agy-ch-batt" type="checkbox" ${st.batterySaver ? 'checked' : ''} style="accent-color:${mainTheme.primary};"/>${t('Battery Saver', 'Tiết kiệm pin')}</label>
            <label style="display: flex; align-items: center; gap: 5px; font-size: 12px; color: #d4d4d8; cursor: pointer;"><input id="agy-ch-part" type="checkbox" ${st.projectPartitions ? 'checked' : ''} style="accent-color:${mainTheme.primary};"/>${t('Project Partitions', 'Phân vùng Project')}</label>
            <label style="display: flex; align-items: center; gap: 5px; font-size: 12px; color: #d4d4d8; cursor: pointer;"><input id="agy-ch-vial" type="checkbox" ${st.contextVial ? 'checked' : ''} style="accent-color:${mainTheme.primary};"/>Legacy Floating Vial</label>
            <label style="display: flex; align-items: center; gap: 5px; font-size: 12px; color: #d4d4d8; cursor: pointer;"><input id="agy-ch-vwp" type="checkbox" ${st.videoWallpaper ? 'checked' : ''} style="accent-color:${mainTheme.primary};"/>${t('Video Wallpaper', 'Hình nền Video')}</label>
          </div>
          <div style="display: flex; align-items: center; gap: 10px; flex-wrap: wrap; padding-top: 6px; border-top: 1px solid rgba(255,255,255,0.07);">
            <label style="display: flex; align-items: center; gap: 5px; font-size: 12px; color: #a1a1aa;">
              ${t('Perf Tier', 'Mức hiệu năng')}
              <select id="agy-perf-mode" style="color-scheme: dark; background: rgba(15,23,42,0.88); color:#f4f4f5; border:1px solid ${mainTheme.borderColor}; border-radius:7px; padding:3px 6px; font-size:12px;">
                <option value="balanced" ${st.performanceMode === 'balanced' ? 'selected' : ''}>${t('Balanced (180Hz)', 'Cân bằng (180Hz)')}</option>
                <option value="performance" ${st.performanceMode === 'performance' ? 'selected' : ''}>${t('Performance (60Hz Eco)', 'Tiết kiệm (60Hz Eco)')}</option>
                <option value="quality" ${st.performanceMode === 'quality' ? 'selected' : ''}>${t('Quality (Uncapped)', 'Chất lượng (Không giới hạn)')}</option>
                <option value="auto" ${st.performanceMode === 'auto' ? 'selected' : ''}>${t('Auto', 'Tự động')}</option>
              </select>
            </label>
            <label style="display: flex; align-items: center; gap: 5px; font-size: 12px; color: #a1a1aa;">
              Chat Quota
              <select id="agy-tel-qmode" style="color-scheme: dark; background: rgba(15,23,42,0.88); color:#f4f4f5; border:1px solid ${mainTheme.borderColor}; border-radius:7px; padding:3px 6px; font-size:12px;">
                <option value="compact" ${st.telemetryQuotaMode === 'compact' ? 'selected' : ''}>${t('Compact (Lowest)', 'Gọn (Thấp nhất)')}</option>
                <option value="both" ${st.telemetryQuotaMode === 'both' ? 'selected' : ''}>${t('Both (5H + 1W)', 'Cả hai (5H + 1W)')}</option>
              </select>
            </label>
            <label style="display: flex; align-items: center; gap: 5px; font-size: 12px; color: #d4d4d8; cursor: pointer;"><input id="agy-tel-ttft" type="checkbox" ${st.telemetryShowTtft ? 'checked' : ''} style="accent-color:${mainTheme.primary};"/>${t('Show TTFT Chip', 'Hiện chip TTFT')}</label>
            <label style="display: flex; align-items: center; gap: 5px; font-size: 12px; color: #a1a1aa;">
              ${t('Context View', 'Kiểu Context')}
              <select id="agy-tel-vial" style="color-scheme: dark; background: rgba(15,23,42,0.88); color:#f4f4f5; border:1px solid ${mainTheme.borderColor}; border-radius:7px; padding:3px 6px; font-size:12px;">
                <option value="bar" ${st.telemetryVialMode === 'bar' ? 'selected' : ''}>Clean Bar</option>
                <option value="vial" ${st.telemetryVialMode === 'vial' ? 'selected' : ''}>2D Liquid Vial</option>
              </select>
            </label>
            <label style="display: flex; align-items: center; gap: 5px; font-size: 12px; color: #a1a1aa;">
              ${t('Compact At', 'Compact ở')}
              <select id="agy-cg-thresh" style="color-scheme: dark; background: rgba(15,23,42,0.88); color:#f4f4f5; border:1px solid ${mainTheme.borderColor}; border-radius:7px; padding:3px 6px; font-size:12px;">
                ${[75, 80, 85, 90, 95].map(p => `<option value="${p}" ${st.compactThreshold === p ? 'selected' : ''}>${p}%</option>`).join('')}
              </select>
            </label>
          </div>
          <div style="display: flex; align-items: center; gap: 10px; flex-wrap: wrap; padding-top: 6px; border-top: 1px solid rgba(255,255,255,0.07);">
            <label style="display: flex; align-items: center; gap: 5px; font-size: 12px; color: #a1a1aa;">
              ${t('Chat Font', 'Font hội thoại')}
              <select id="agy-chat-font" style="color-scheme: dark; background: rgba(15,23,42,0.88); color:#f4f4f5; border:1px solid ${mainTheme.borderColor}; border-radius:7px; padding:3px 6px; font-size:12px;">
                <option value="default" ${st.chatFont === 'default' ? 'selected' : ''}>${t('Default', 'Mặc định')}</option>
                <option value="system-sans" ${st.chatFont === 'system-sans' ? 'selected' : ''}>System Sans</option>
                <option value="inter" ${st.chatFont === 'inter' ? 'selected' : ''}>Inter</option>
                <option value="noto-sans" ${st.chatFont === 'noto-sans' ? 'selected' : ''}>Noto Sans</option>
              </select>
            </label>
            <label style="display: flex; align-items: center; gap: 5px; font-size: 12px; color: #a1a1aa;">
              ${t('Code Font', 'Font code')}
              <select id="agy-code-font" style="color-scheme: dark; background: rgba(15,23,42,0.88); color:#f4f4f5; border:1px solid ${mainTheme.borderColor}; border-radius:7px; padding:3px 6px; font-size:12px;">
                <option value="default" ${st.codeFont === 'default' ? 'selected' : ''}>${t('Default', 'Mặc định')}</option>
                <option value="jetbrains" ${st.codeFont === 'jetbrains' ? 'selected' : ''}>JetBrains Mono</option>
                <option value="cascadia" ${st.codeFont === 'cascadia' ? 'selected' : ''}>Cascadia Code</option>
                <option value="sfmono" ${st.codeFont === 'sfmono' ? 'selected' : ''}>SF Mono</option>
              </select>
            </label>
            <label style="display: flex; align-items: center; gap: 5px; font-size: 12px; color: #d4d4d8; cursor: pointer;">
              <input id="agy-code-lig" type="checkbox" ${st.codeLigatures ? 'checked' : ''} style="accent-color:${mainTheme.primary};"/>Ligatures
            </label>
            <label style="display: flex; align-items: center; gap: 5px; font-size: 12px; color: #a1a1aa;">
              ${t('Corners', 'Bo góc')}
              <select id="agy-corner-style" style="color-scheme: dark; background: rgba(15,23,42,0.88); color:#f4f4f5; border:1px solid ${mainTheme.borderColor}; border-radius:7px; padding:3px 6px; font-size:12px;">
                <option value="sharp" ${st.cornerStyle === 'sharp' ? 'selected' : ''}>${t('Sharp', 'Vuông sắc')}</option>
                <option value="balanced" ${st.cornerStyle === 'balanced' ? 'selected' : ''}>${t('Balanced', 'Cân đối')}</option>
                <option value="soft" ${st.cornerStyle === 'soft' ? 'selected' : ''}>${t('Soft', 'Bo mềm')}</option>
              </select>
            </label>
            <label style="display: flex; align-items: center; gap: 6px; font-size: 12px; color: #a1a1aa;">
              Chat Scrim
              <input id="agy-conv-overlay" type="range" min="0" max="100" value="${st.convOverlay}" style="width: 78px; accent-color: ${mainTheme.primary}; height: 5px; cursor: pointer;" />
              <span id="agy-conv-overlay-val" style="min-width: 30px;">${st.convOverlay}%</span>
            </label>
            <label style="display: flex; align-items: center; gap: 5px; font-size: 12px; color: #d4d4d8; cursor: pointer;">
              <input id="agy-conv-width-en" type="checkbox" ${st.convWidthEnabled ? 'checked' : ''} style="accent-color:${mainTheme.primary};"/>${t('Chat Width', 'Rộng chat')}
            </label>
            <label style="display: flex; align-items: center; gap: 5px; font-size: 12px; color: #a1a1aa;">
              <input id="agy-conv-width" type="range" min="30" max="100" step="1" value="${st.convWidth}" aria-label="${t('Custom conversation width (%)', 'Chiều rộng hội thoại (%)')}" style="width: 82px; accent-color: ${mainTheme.primary}; height: 5px; cursor: pointer; opacity: ${st.convWidthEnabled ? '1' : '0.5'};" />
              <span id="agy-conv-width-val" style="min-width: 34px; font-variant-numeric: tabular-nums; opacity: ${st.convWidthEnabled ? '1' : '0.55'};">${st.convWidth}%</span>
            </label>
          </div>
          <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
            <input id="agy-vwp-path" type="text" value="${escapeHtml(st.videoWallpaperPath || '')}" placeholder="${t('Local .mp4 / .webm path for Live Video Wallpaper...', 'Đường dẫn tệp .mp4 / .webm cục bộ cho Live Video Wallpaper...')}" style="flex: 1; min-width: 180px; background: rgba(0,0,0,0.35); color: #f4f4f5; border: 1px solid ${mainTheme.borderColor}; border-radius: 7px; padding: 5px 9px; font-size: 12px;" />
            <button id="agy-vwp-browse" type="button" style="display: inline-flex; align-items: center; gap: 5px; padding: 5px 10px; border-radius: 7px; background: rgba(255,255,255,0.09); border: 1px solid ${mainTheme.borderColor}; color: #f4f4f5; font-size: 12px; cursor: pointer; white-space: nowrap;">
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/></svg>
              <span>${t('Browse…', 'Chọn video…')}</span>
            </button>
            <button id="agy-vwp-apply" type="button" style="padding: 5px 10px; border-radius: 7px; background: rgba(255,255,255,0.09); border: 1px solid ${mainTheme.borderColor}; color: #f4f4f5; font-size: 12px; cursor: pointer; white-space: nowrap;">${t('Apply Video', 'Áp dụng Video')}</button>
            <label style="display: flex; align-items: center; gap: 5px; font-size: 12px; color: #d4d4d8; cursor: pointer; white-space: nowrap;"><input id="agy-vwp-hide-static" type="checkbox" ${st.videoWallpaperHideStatic ? 'checked' : ''} style="accent-color:${mainTheme.primary};"/>${t('Hide Static Wallpaper', 'Tắt hình nền tĩnh')}</label>
          </div>
          <div id="agy-vwp-status" role="status" aria-live="polite" style="font-size: 11.5px; color: #fca5a5; display: none;"></div>
        </div>

        <div style="border: 1px solid ${mainTheme.borderColor}; background: ${mainTheme.cardBg || 'rgba(22, 16, 14, 0.72)'}; border-radius: 12px; padding: 14px 20px; margin-bottom: 14px; display: flex; flex-direction: column; gap: 10px;">
          <div style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 8px;">
            <div>
              <div style="font-size: 14px; font-weight: 600; color: #f4f4f5; margin-bottom: 2px;">${t('⚡ Powertools Suite (Pure Rust Channels)', '⚡ Bộ công cụ Powertools (Pure Rust Channels)')}</div>
              <div style="font-size: 12px; color: #a1a1aa;">${t('Border beams, compact density, bubble tint, unread badge, SSH/long-paste helpers, full-text transcript search, Markdown export &amp; custom.css hot-reload.', 'Viền sáng beam, chế độ gọn, nhuộm bubble, số chưa đọc, hỗ trợ SSH/dán dài, tìm transcript toàn văn, xuất Markdown &amp; custom.css hot-reload.')}</div>
            </div>
            <div style="display: flex; align-items: center; gap: 6px; flex-wrap: wrap;">
              <button id="agy-pt-open-search" type="button" style="padding: 4px 9px; border-radius: 7px; background: rgba(255,255,255,0.08); border: 1px solid ${mainTheme.borderColor}; color: #f4f4f5; font-size: 11.5px; cursor: pointer;">🔍 ${t('Search Chats', 'Tìm đoạn chat')}</button>
              <button id="agy-pt-open-export" type="button" style="padding: 4px 9px; border-radius: 7px; background: rgba(255,255,255,0.08); border: 1px solid ${mainTheme.borderColor}; color: #f4f4f5; font-size: 11.5px; cursor: pointer;">📄 ${t('Export .md', 'Xuất .md')}</button>
              <button id="agy-pt-beam-preview" type="button" style="padding: 4px 9px; border-radius: 7px; background: rgba(255,255,255,0.08); border: 1px solid ${mainTheme.borderColor}; color: #f4f4f5; font-size: 11.5px; cursor: pointer;">✨ ${t('Preview Beam', 'Xem thử Beam')}</button>
            </div>
          </div>

          <div style="display: flex; align-items: center; gap: 10px; flex-wrap: wrap; padding-top: 6px; border-top: 1px solid rgba(255,255,255,0.07);">
            <label style="display: flex; align-items: center; gap: 5px; font-size: 12px; color: #d4d4d8; cursor: pointer;"><input id="agy-pt-beam" type="checkbox" ${st.composerWorkingBeam ? 'checked' : ''} style="accent-color:${mainTheme.primary};"/>Working Beam</label>
            <select id="agy-pt-beam-pal" style="color-scheme: dark; background: rgba(15,23,42,0.88); color:#f4f4f5; border:1px solid ${mainTheme.borderColor}; border-radius:7px; padding:3px 6px; font-size:12px;">
              ${['gemini', 'aurora', 'colorful', 'neon', 'accent', 'quota'].map(p => `<option value="${p}" ${st.composerWorkingBeamPalette === p ? 'selected' : ''}>Beam: ${p}</option>`).join('')}
            </select>
            <label style="display: flex; align-items: center; gap: 5px; font-size: 12px; color: #a1a1aa;">
              ${t('Speed', 'Tốc độ')}
              <input id="agy-pt-beam-speed" type="range" min="25" max="200" step="5" value="${st.composerWorkingBeamSpeed}" style="width: 68px; accent-color: ${mainTheme.primary}; height: 5px; cursor: pointer;" />
              <span id="agy-pt-beam-speed-val" style="min-width: 34px;">${(st.composerWorkingBeamSpeed / 100).toFixed(2)}x</span>
            </label>
            <label style="display: flex; align-items: center; gap: 5px; font-size: 12px; color: #d4d4d8; cursor: pointer;"><input id="agy-pt-halo" type="checkbox" ${st.composerQuotaHalo ? 'checked' : ''} style="accent-color:${mainTheme.primary};"/>Quota Halo</label>
            <select id="agy-pt-halo-win" style="color-scheme: dark; background: rgba(15,23,42,0.88); color:#f4f4f5; border:1px solid ${mainTheme.borderColor}; border-radius:7px; padding:3px 6px; font-size:12px;">
              <option value="auto" ${st.composerQuotaHaloWindow === 'auto' ? 'selected' : ''}>${t('Halo: Auto', 'Halo: Tự động')}</option>
              <option value="5h" ${st.composerQuotaHaloWindow === '5h' ? 'selected' : ''}>Halo: 5h</option>
              <option value="weekly" ${st.composerQuotaHaloWindow === 'weekly' ? 'selected' : ''}>${t('Halo: Weekly', 'Halo: Tuần')}</option>
            </select>
            <select id="agy-pt-halo-tone" style="color-scheme: dark; background: rgba(15,23,42,0.88); color:#f4f4f5; border:1px solid ${mainTheme.borderColor}; border-radius:7px; padding:3px 6px; font-size:12px;">
              <option value="semantic" ${st.composerQuotaHaloTone === 'semantic' ? 'selected' : ''}>Semantic</option>
              <option value="monochrome" ${st.composerQuotaHaloTone === 'monochrome' ? 'selected' : ''}>Mono</option>
            </select>
            <label style="display: flex; align-items: center; gap: 5px; font-size: 12px; color: #d4d4d8; cursor: pointer;"><input id="agy-pt-sb-beam" type="checkbox" ${st.sidebarRunningBeam ? 'checked' : ''} style="accent-color:${mainTheme.primary};"/>Sidebar Beam</label>
            <select id="agy-pt-sb-style" style="color-scheme: dark; background: rgba(15,23,42,0.88); color:#f4f4f5; border:1px solid ${mainTheme.borderColor}; border-radius:7px; padding:3px 6px; font-size:12px;">
              <option value="sweep" ${st.sidebarRunningBeamStyle === 'sweep' ? 'selected' : ''}>Sweep</option>
              <option value="pulse-inner" ${st.sidebarRunningBeamStyle === 'pulse-inner' ? 'selected' : ''}>Inner Pulse</option>
              <option value="pulse-outside" ${st.sidebarRunningBeamStyle === 'pulse-outside' ? 'selected' : ''}>Outer Pulse</option>
            </select>
          </div>

          <div style="display: flex; align-items: center; gap: 10px; flex-wrap: wrap; padding-top: 6px; border-top: 1px solid rgba(255,255,255,0.07);">
            <label style="display: flex; align-items: center; gap: 5px; font-size: 12px; color: #d4d4d8; cursor: pointer;"><input id="agy-pt-compact" type="checkbox" ${st.compactChat ? 'checked' : ''} style="accent-color:${mainTheme.primary};"/>Compact Chat (1.4)</label>
            <label style="display: flex; align-items: center; gap: 5px; font-size: 12px; color: #d4d4d8; cursor: pointer;"><input id="agy-pt-badge" type="checkbox" ${st.taskbarBadge ? 'checked' : ''} style="accent-color:${mainTheme.primary};"/>${t('Taskbar Unread (N)', 'Chưa đọc Taskbar (N)')}</label>
            <label style="display: flex; align-items: center; gap: 5px; font-size: 12px; color: #d4d4d8; cursor: pointer;"><input id="agy-pt-outline" type="checkbox" ${st.keepTurnOutline ? 'checked' : ''} style="accent-color:${mainTheme.primary};"/>${t('Keep Outline', 'Giữ Outline')}</label>
            <label style="display: flex; align-items: center; gap: 5px; font-size: 12px; color: #d4d4d8; cursor: pointer;"><input id="agy-pt-pin-ov" type="checkbox" ${st.pinOverview ? 'checked' : ''} style="accent-color:${mainTheme.primary};"/>${t('Pin Overview', 'Ghim Overview')}</label>
            <label style="display: flex; align-items: center; gap: 5px; font-size: 12px; color: #a1a1aa;">
              ${t('Weight', 'Độ đậm')}
              <select id="agy-pt-fw" style="color-scheme: dark; background: rgba(15,23,42,0.88); color:#f4f4f5; border:1px solid ${mainTheme.borderColor}; border-radius:7px; padding:3px 6px; font-size:12px;">
                <option value="0" ${st.fontWeight === 0 ? 'selected' : ''}>${t('Default', 'Mặc định')}</option>
                ${[300, 400, 500, 600, 700].map(w => `<option value="${w}" ${st.fontWeight === w ? 'selected' : ''}>${w}</option>`).join('')}
              </select>
            </label>
            <label style="display: flex; align-items: center; gap: 5px; font-size: 12px; color: #a1a1aa;">
              ${t('Chats/Proj', 'Chat/Project')}
              <select id="agy-pt-sb-limit" style="color-scheme: dark; background: rgba(15,23,42,0.88); color:#f4f4f5; border:1px solid ${mainTheme.borderColor}; border-radius:7px; padding:3px 6px; font-size:12px;">
                <option value="0" ${st.sidebarProjectLimit === 0 ? 'selected' : ''}>${t('Default', 'Mặc định')}</option>
                ${[1, 2, 3, 4, 5, 10].map(n => `<option value="${n}" ${st.sidebarProjectLimit === n ? 'selected' : ''}>${n}</option>`).join('')}
                <option value="-1" ${st.sidebarProjectLimit === -1 ? 'selected' : ''}>${t('Show All', 'Hiện tất cả')}</option>
              </select>
            </label>
          </div>

          <div style="display: flex; align-items: center; gap: 10px; flex-wrap: wrap; padding-top: 6px; border-top: 1px solid rgba(255,255,255,0.07);">
            <label style="display: flex; align-items: center; gap: 5px; font-size: 12px; color: #d4d4d8; cursor: pointer;"><input id="agy-pt-btint" type="checkbox" ${st.userBubbleTint ? 'checked' : ''} style="accent-color:${mainTheme.primary};"/>${t('Tint User Bubble', 'Nhuộm User Bubble')}</label>
            <select id="agy-pt-bpreset" style="color-scheme: dark; background: rgba(15,23,42,0.88); color:#f4f4f5; border:1px solid ${mainTheme.borderColor}; border-radius:7px; padding:3px 6px; font-size:12px;">
              ${['accent', 'slate', 'ocean', 'sage', 'sand', 'plum', 'custom'].map(p => `<option value="${p}" ${st.userBubblePreset === p ? 'selected' : ''}>Tint: ${p}</option>`).join('')}
            </select>
            <input id="agy-pt-bcolor" type="color" value="${escapeHtml(st.userBubbleColor || '#2F75C3')}" style="width: 28px; height: 22px; border: 1px solid rgba(255,255,255,0.2); border-radius: 5px; background: transparent; cursor: pointer;" />
            <label style="display: flex; align-items: center; gap: 5px; font-size: 12px; color: #a1a1aa;">
              ${t('Blend', 'Hoà trộn')}
              <input id="agy-pt-bstrength" type="range" min="10" max="100" value="${st.userBubbleStrength}" style="width: 68px; accent-color: ${mainTheme.primary}; height: 5px; cursor: pointer;" />
              <span id="agy-pt-bstrength-val" style="min-width: 30px;">${st.userBubbleStrength}%</span>
            </label>
          </div>

          <div style="display: flex; align-items: center; gap: 10px; flex-wrap: wrap; padding-top: 6px; border-top: 1px solid rgba(255,255,255,0.07);">
            <label style="display: flex; align-items: center; gap: 5px; font-size: 12px; color: #d4d4d8; cursor: pointer;"><input id="agy-pt-ssh" type="checkbox" ${st.sshCommandPaste ? 'checked' : ''} style="accent-color:${mainTheme.primary};"/>SSH Paste</label>
            <label style="display: flex; align-items: center; gap: 5px; font-size: 12px; color: #d4d4d8; cursor: pointer;"><input id="agy-pt-drop" type="checkbox" ${st.largeFileDrop ? 'checked' : ''} style="accent-color:${mainTheme.primary};"/>${t('&gt;20MB Drop Ref', 'Tham chiếu file &gt;20MB')}</label>
            <label style="display: flex; align-items: center; gap: 5px; font-size: 12px; color: #d4d4d8; cursor: pointer;"><input id="agy-pt-paste" type="checkbox" ${st.pasteCollapse ? 'checked' : ''} style="accent-color:${mainTheme.primary};"/>${t('Auto-Attach Long Paste', 'Tự đính kèm khi dán dài')}</label>
            <input id="agy-pt-paste-thr" type="number" min="200" max="100000" step="200" value="${st.pasteCollapseThreshold}" style="width: 78px; background: rgba(0,0,0,0.35); color: #f4f4f5; border: 1px solid ${mainTheme.borderColor}; border-radius: 6px; padding: 2px 6px; font-size: 12px;" />
            <label style="display: flex; align-items: center; gap: 5px; font-size: 12px; color: #d4d4d8; cursor: pointer;"><input id="agy-pt-search" type="checkbox" ${st.transcriptSearch ? 'checked' : ''} style="accent-color:${mainTheme.primary};"/>${t('Full-Text Search', 'Tìm kiếm toàn văn')}</label>
            <label style="display: flex; align-items: center; gap: 5px; font-size: 12px; color: #d4d4d8; cursor: pointer;"><input id="agy-pt-export" type="checkbox" ${st.markdownExport ? 'checked' : ''} style="accent-color:${mainTheme.primary};"/>${t('Markdown Export', 'Xuất Markdown')}</label>
          </div>

          <div style="display: flex; flex-direction: column; gap: 6px; padding-top: 6px; border-top: 1px solid rgba(255,255,255,0.07);">
            <div style="display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap;">
              <label style="display: flex; align-items: center; gap: 5px; font-size: 12px; color: #d4d4d8; cursor: pointer;"><input id="agy-pt-css-en" type="checkbox" ${st.customCssEnabled ? 'checked' : ''} style="accent-color:${mainTheme.primary};"/>${t('Enable Custom CSS Hot-Reload', 'Bật Custom CSS Hot-Reload')} (<code style="font-size:11px;">custom.css</code>)</label>
              <div style="display: flex; align-items: center; gap: 6px;">
                <button id="agy-pt-css-load" type="button" style="padding: 3px 8px; border-radius: 6px; background: rgba(255,255,255,0.08); border: 1px solid ${mainTheme.borderColor}; color: #f4f4f5; font-size: 11.5px; cursor: pointer;">${t('Load', 'Tải')}</button>
                <button id="agy-pt-css-save" type="button" style="padding: 3px 8px; border-radius: 6px; background: rgba(255,255,255,0.12); border: 1px solid ${mainTheme.borderColor}; color: #f4f4f5; font-size: 11.5px; cursor: pointer;">${t('Save custom.css', 'Lưu custom.css')}</button>
              </div>
            </div>
            <textarea id="agy-pt-css-editor" rows="3" placeholder="${t('/* Custom CSS saved atomically to custom.css and hot-reloaded by Rust daemon */', '/* Custom CSS được lưu an toàn vào custom.css và hot-reload bởi Rust daemon */')}" style="width: 100%; box-sizing: border-box; resize: vertical; background: rgba(0,0,0,0.38); color: #e4e4e7; border: 1px solid ${mainTheme.borderColor}; border-radius: 7px; padding: 6px 8px; font: 11.5px/1.4 ui-monospace, Consolas, monospace;"></textarea>
            <div id="agy-pt-css-status" style="font-size: 11px; color: #94a3b8;"></div>
          </div>
        </div>

        <div style="border: 1px solid ${mainTheme.borderColor}; background: ${mainTheme.cardBg || 'rgba(22, 16, 14, 0.72)'}; border-radius: 12px; padding: 14px 20px; margin-bottom: 24px; display: flex; flex-direction: column; gap: 10px;">
          <div style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 12px;">
            <div>
              <div style="font-size: 14px; font-weight: 600; color: #f4f4f5; margin-bottom: 2px;">${t('Chat Avatars (User & AI Agent)', 'Avatar hội thoại (User & AI Agent)')}</div>
              <div style="font-size: 12px; color: #a1a1aa;">${t('Profile badges rendered beside chat messages (auto-compressed WebP).', 'Ảnh đại diện hiển thị cạnh mỗi tin nhắn (tự động nén WebP).')}</div>
            </div>
            <div style="display: flex; align-items: center; gap: 16px; flex-wrap: wrap;">
              <div style="display: flex; align-items: center; gap: 8px;">
                <div id="agy-user-av-preview" style="width: 30px; height: 30px; border-radius: ${st.avatarRadius}%; border: 1.5px solid ${mainTheme.primary}; background: rgba(255,255,255,0.06) ; display: flex; align-items: center; justify-content: center; font-size: 11px; color: #a1a1aa;">${effUserAv ? '' : 'U'}</div>
                <label style="padding: 4px 10px; border-radius: 7px; background: rgba(255, 255, 255, 0.08); border: 1px solid ${mainTheme.borderColor}; color: #f4f4f5; font-size: 12px; cursor: pointer; white-space: nowrap;">
                  User
                  <input id="agy-user-av-upload" type="file" accept="image/*" style="display: none;" />
                </label>
                <button id="agy-user-av-clear" type="button" style="padding: 4px 8px; border-radius: 7px; background: transparent; border: 1px solid rgba(255, 255, 255, 0.14); color: #a1a1aa; font-size: 11.5px; cursor: pointer;">${t('Off', 'Tắt')}</button>
              </div>
              <div style="display: flex; align-items: center; gap: 8px;">
                <div id="agy-agent-av-preview" style="width: 30px; height: 30px; border-radius: ${st.avatarRadius}%; border: 1.5px solid ${mainTheme.secondary || mainTheme.primary}; background: rgba(255,255,255,0.06) ; display: flex; align-items: center; justify-content: center; font-size: 11px; color: #a1a1aa;">${effAgentAv ? '' : 'AI'}</div>
                <label style="padding: 4px 10px; border-radius: 7px; background: rgba(255, 255, 255, 0.08); border: 1px solid ${mainTheme.borderColor}; color: #f4f4f5; font-size: 12px; cursor: pointer; white-space: nowrap;">
                  Agent
                  <input id="agy-agent-av-upload" type="file" accept="image/*" style="display: none;" />
                </label>
                <button id="agy-agent-av-clear" type="button" style="padding: 4px 8px; border-radius: 7px; background: transparent; border: 1px solid rgba(255, 255, 255, 0.14); color: #a1a1aa; font-size: 11.5px; cursor: pointer;">${t('Off', 'Tắt')}</button>
              </div>
            </div>
          </div>
          <div style="display: flex; align-items: center; gap: 20px; flex-wrap: wrap; padding-top: 6px; border-top: 1px solid rgba(255,255,255,0.07);">
            <label style="display: flex; align-items: center; gap: 8px; font-size: 12px; color: #a1a1aa;">
              ${t('Size', 'Kích thước')}
              <input id="agy-av-size" type="range" min="22" max="52" value="${st.avatarSize}" style="width: 100px; cursor: pointer; accent-color: ${mainTheme.primary}; height: 5px;" />
              <span id="agy-av-size-val" style="min-width: 34px;">${st.avatarSize}px</span>
            </label>
            <label style="display: flex; align-items: center; gap: 8px; font-size: 12px; color: #a1a1aa;">
              ${t('Corner Radius', 'Độ bo góc')}
              <input id="agy-av-rad" type="range" min="0" max="50" value="${st.avatarRadius}" style="width: 100px; cursor: pointer; accent-color: ${mainTheme.primary}; height: 5px;" />
              <span id="agy-av-rad-val" style="min-width: 34px;">${st.avatarRadius}%</span>
            </label>
          </div>
        </div>

        <div style="margin-bottom: 28px;">
          <div style="font-size: 15px; font-weight: 600; color: #ffffff; margin-bottom: 4px;">User Chat Bubble</div>
          <div style="font-size: 12.5px; color: #a1a1aa; margin-bottom: 14px;">${t('Mix and match bubble frame & ornament independently from the active wallpaper.', 'Tuỳ chọn khung & họa tiết bubble độc lập với wallpaper đang dùng.')}</div>
          <div style="display: grid; grid-template-columns: repeat(2, 1fr); gap: 12px;">
            ${THEME_KEYS.map(name => {
              const th = THEMES[name];
              const isSelected = name === st.bubbleName;
              const stickerTop = th.isOrnament ? Math.round((th.stickerTop || 0) * 0.85) : Math.round((th.stickerTop || 0) * 0.74);
              const stickerW = Math.round((th.stickerW || 0) * 0.78);
              const stickerH = th.isOrnament ? Math.round((th.stickerH || 0) * 0.8) : Math.round((th.stickerH || 0) * 0.78);
              const thStickerUrl = toShortBlobUrl(th.sticker || '');
              return `
                <div class="agy-bubble-card" data-name="${escapeHtml(name)}" style="position: relative; border-radius: 12px; border: ${isSelected ? '1.5px solid #f4f4f5' : '1px solid rgba(255, 255, 255, 0.12)'}; background: ${isSelected ? 'rgba(42, 34, 30, 0.68)' : 'rgba(14, 12, 12, 0.78)'}; padding: 24px 18px 14px 18px; cursor: pointer; display: flex; flex-direction: column; justify-content: space-between; min-height: 112px; transition: border-color 0.15s ease, background-color 0.15s ease;">
                  <div style="display: flex; justify-content: center; align-items: center; width: 100%; margin-top: 6px; margin-bottom: 10px;">
                    <div style="position: relative; width: 192px; height: 46px; padding: 1.2px; border-radius: ${th.isScroll ? '6px' : '12px'}; background: ${th.frameBg}; box-shadow: 0 4px 14px rgba(0,0,0,0.45), 0 0 10px ${th.glow};">
                      <div style="position: relative; width: 100%; height: 100%; background: ${th.bg}; border: ${th.innerBorder || '1px solid ' + th.borderColor}; border-radius: ${th.isScroll ? '4px' : '11px'}; display: flex; align-items: center; padding: 0 16px;">
                        ${thStickerUrl ? `<div style="position: absolute; top: ${stickerTop}px; right: 8px; width: ${stickerW}px; height: ${stickerH}px; background-image: url('${thStickerUrl}'); background-size: contain; background-position: ${th.isOrnament ? 'center' : 'bottom center'}; background-repeat: no-repeat; pointer-events: none;"></div>` : ''}
                        <span style="font-size: 13.5px; font-weight: 500; color: ${th.textColor};">${t('Hello ✨', 'Xin chào ✨')}</span>
                      </div>
                    </div>
                  </div>
                  <div style="display: flex; justify-content: space-between; align-items: center;">
                    <span style="font-size: 13.5px; font-weight: 500; color: #e4e4e7;">${escapeHtml(name)}</span>
                    <div class="agy-card-check-slot">${isSelected ? CHECK_SVG : ''}</div>
                  </div>
                </div>
              `;
            }).join('')}
          </div>
        </div>

        <div style="margin-bottom: 28px;">
          <div style="font-size: 15px; font-weight: 600; color: #ffffff; margin-bottom: 4px;">${t('Composer Style', 'Kiểu Composer')}</div>
          <div style="font-size: 12.5px; color: #a1a1aa; margin-bottom: 14px;">${t('Customize the chat input frame without affecting keyboard shortcuts or attachments.', 'Tuỳ chỉnh khung ô nhập chat mà không ảnh hưởng phím tắt hay tệp đính kèm.')}</div>
          <div style="display: grid; grid-template-columns: repeat(2, 1fr); gap: 12px;">
            ${Object.entries(INPUT_STYLES).map(([key, item]) => {
              const isSelected = key === st.inputStyle;
              const activeBubbleTh = THEMES[st.bubbleName] || mainTheme;
              const previewTh = (item.themeRef && Object.hasOwn(THEMES, item.themeRef)) ? THEMES[item.themeRef] : activeBubbleTh;
              const previewStickerUrl = toShortBlobUrl(previewTh.sticker || '');
              const previewStickerStyle = previewTh.isOrnament
                ? 'top: -12px; right: 10px; width: 72px; height: 22px; background-position: center;'
                : 'top: -22px; right: 10px; width: 32px; height: 28px; background-position: bottom center;';
              const previewInnerBg = key === 'glass'
                ? (previewTh.inputGlassBg || 'rgba(20, 15, 13, 0.45)')
                : key === 'double_gold'
                ? 'linear-gradient(145deg, rgba(44, 28, 20, 0.90) 0%, rgba(24, 15, 12, 0.92) 100%)'
                : (previewTh.inputCardBg || 'rgba(26, 18, 15, 0.92)');
              const previewHintCol = (key !== 'double_gold' && previewTh.isLight) ? '#334155' : '#a1a1aa';
              return `
                <div class="agy-input-card" data-style="${key}" style="border-radius: 12px; border: ${isSelected ? '1.5px solid #f4f4f5' : '1px solid rgba(255, 255, 255, 0.12)'}; background: ${isSelected ? 'rgba(42, 34, 30, 0.68)' : 'rgba(14, 12, 12, 0.78)'}; padding: 16px 18px; cursor: pointer; display: flex; flex-direction: column; gap: 12px; transition: border-color 0.15s ease, background-color 0.15s ease;">
                  <div class="agy-input-preview-outer" style="position: relative; margin-top: 8px; padding: 1.5px; border-radius: 10px; background: ${key === 'double_gold' ? 'linear-gradient(135deg, #f59e0b, #fbbf24)' : previewTh.frameBg};">
                    <div class="agy-input-preview-sticker" style="position: absolute; ${previewStickerStyle} background-image: url('${previewStickerUrl}'); background-size: contain; background-repeat: no-repeat; display: ${key !== 'minimal' && previewStickerUrl ? 'block' : 'none'}; pointer-events: none;"></div>
                    <div class="agy-input-preview-inner" style="background: ${previewInnerBg}; border-radius: 9px; padding: 8px 12px; font-size: 12px; color: ${previewHintCol}; display: flex; justify-content: space-between; align-items: center;">
                      <span>${t('Ask anything, @ to mention...', 'Hỏi bất cứ điều gì, gõ @ để nhắc tới...')}</span>
                      <span class="agy-input-preview-turbo" style="color: ${key === 'double_gold' ? '#fbbf24' : previewTh.primary}; font-size: 11px;">${t('Send →', 'Gửi →')}</span>
                    </div>
                  </div>
                  <div style="display: flex; justify-content: space-between; align-items: center;">
                    <div>
                      <div style="font-size: 13.5px; font-weight: 500; color: #e4e4e7;">${inputStyleLabel(item, lang)}</div>
                      <div style="font-size: 11.5px; color: #a1a1aa;">${inputStyleDesc(item, lang)}</div>
                    </div>
                    <div class="agy-card-check-slot">${isSelected ? CHECK_SVG : ''}</div>
                  </div>
                </div>
              `;
            }).join('')}
          </div>
        </div>

        <div>
          <div style="font-size: 15px; font-weight: 600; color: #ffffff; margin-bottom: 4px;">Theme Presets (${THEME_KEYS.length})</div>
          <div style="font-size: 12.5px; color: #a1a1aa; margin-bottom: 14px;">${t('Complete backdrop, palette, unified L-glass, and matching ornaments.', 'Trọn bộ wallpaper, bảng màu, kính L-glass đồng bộ và họa tiết đi kèm.')}</div>
          <div style="display: grid; grid-template-columns: repeat(2, 1fr); gap: 12px;">
            ${THEME_KEYS.map(name => {
              const th = THEMES[name];
              const isSelected = name === st.themeName;
              const thWpUrl = toShortBlobUrl(th.wallpaper || '');
              const thStickerUrl = toShortBlobUrl(th.sticker || '');
              const thumbBg = thWpUrl
                ? `linear-gradient(180deg, rgba(0,0,0,0.12), rgba(14,12,12,0.82)), url('${thWpUrl}')`
                : (th.pureBg || th.bg);
              const thumbOrnamentStyle = th.isOrnament
                ? 'right: 10px; bottom: 8px; width: 76px; height: 24px; background-position: center;'
                : 'right: 12px; bottom: 4px; width: 42px; height: 38px; background-position: bottom center;';
              return `
                <div class="agy-preset-card" data-name="${escapeHtml(name)}" style="border-radius: 12px; border: ${isSelected ? '1.5px solid #f4f4f5' : '1px solid rgba(255, 255, 255, 0.12)'}; background: rgba(14, 12, 12, 0.82); overflow: hidden; cursor: pointer; display: flex; flex-direction: column; transition: border-color 0.15s ease;">
                  <div style="height: 82px; width: 100%; background-image: ${thumbBg}; background-size: cover; background-position: ${th.bgPosition || 'center'}; position: relative; display: flex; align-items: flex-end; padding: 8px 14px;">
                    ${thStickerUrl ? `<div style="position: absolute; ${thumbOrnamentStyle} background-image: url('${thStickerUrl}'); background-size: contain; background-repeat: no-repeat; pointer-events: none;"></div>` : ''}
                    <span style="font-size: 13.5px; font-weight: 600; color: #fff; text-shadow: 0 1px 4px rgba(0,0,0,0.85);">${escapeHtml(name)}</span>
                  </div>
                  <div style="padding: 10px 14px; display: flex; justify-content: space-between; align-items: center;">
                    <span style="font-size: 12px; color: #a1a1aa;">${escapeHtml(th.concept || '')}</span>
                    <div class="agy-card-check-slot">${isSelected ? CHECK_SVG : ''}</div>
                  </div>
                </div>
              `;
            }).join('')}
          </div>
        </div>
      </div>
    `;

    function updateInputPreviews(bName) {
      const activeTh = THEMES[bName] || THEMES[DEFAULT_THEME_KEY];
      container.querySelectorAll('.agy-input-card').forEach(card => {
        const key = card.dataset.style;
        const item = INPUT_STYLES[key] || {};
        const cardTh = (item.themeRef && Object.hasOwn(THEMES, item.themeRef)) ? THEMES[item.themeRef] : activeTh;
        const outer = card.querySelector('.agy-input-preview-outer');
        if (outer) {
          outer.style.background = key === 'double_gold'
            ? 'linear-gradient(135deg, #f59e0b, #fbbf24)'
            : cardTh.frameBg;
        }
        const inner = card.querySelector('.agy-input-preview-inner');
        if (inner) {
          inner.style.background = key === 'glass'
            ? (cardTh.inputGlassBg || 'rgba(20, 15, 13, 0.45)')
            : key === 'double_gold'
            ? 'linear-gradient(145deg, rgba(44, 28, 20, 0.90) 0%, rgba(24, 15, 12, 0.92) 100%)'
            : (cardTh.inputCardBg || 'rgba(26, 18, 15, 0.92)');
          inner.style.color = (key !== 'double_gold' && cardTh.isLight) ? '#334155' : '#a1a1aa';
        }
        const sticker = card.querySelector('.agy-input-preview-sticker');
        if (sticker) {
          const previewStickerUrl = toShortBlobUrl(cardTh.sticker || '');
          if (key !== 'minimal' && previewStickerUrl) {
            sticker.style.display = 'block';
            sticker.style.backgroundImage = `url('${previewStickerUrl}')`;
            if (cardTh.isOrnament) {
              sticker.style.top = '-12px';
              sticker.style.width = '72px';
              sticker.style.height = '22px';
              sticker.style.backgroundPosition = 'center';
            } else {
              sticker.style.top = '-22px';
              sticker.style.width = '32px';
              sticker.style.height = '28px';
              sticker.style.backgroundPosition = 'bottom center';
            }
          } else {
            sticker.style.display = 'none';
          }
        }
        const turbo = card.querySelector('.agy-input-preview-turbo');
        if (turbo) {
          turbo.style.color = key === 'double_gold' ? '#fbbf24' : cardTh.primary;
        }
      });
    }

    const slider = container.querySelector('#agy-dim-slider');
    const valLabel = container.querySelector('#agy-dim-val');
    slider.addEventListener('input', (e) => {
      const v = parseInt(e.target.value, 10);
      valLabel.textContent = v + '%';
      applyTheme({ dimming: v }, { debounceSave: true });
    });

    const wpToggle = container.querySelector('#agy-wp-toggle');
    wpToggle.addEventListener('change', (e) => {
      applyTheme({ wpEnabled: e.target.checked });
    });

    const quotaSbToggle = container.querySelector('#agy-quota-sb-toggle');
    if (quotaSbToggle) {
      quotaSbToggle.addEventListener('change', (e) => {
        applyTheme({ showQuotaSidebar: e.target.checked });
      });
    }
    const quotaTbToggle = container.querySelector('#agy-quota-tb-toggle');
    if (quotaTbToggle) {
      quotaTbToggle.addEventListener('change', (e) => {
        applyTheme({ showQuotaTitlebar: e.target.checked });
      });
    }
    const quotaSyncSelect = container.querySelector('#agy-quota-sync-select');
    quotaSyncSelect.addEventListener('change', (e) => {
      applyTheme({ quotaSyncSeconds: Number(e.target.value) });
    });
    const compactSbToggle = container.querySelector('#agy-compact-sb-toggle');
    if (compactSbToggle) {
      compactSbToggle.addEventListener('change', (e) => {
        applyTheme({ compactSidebar: e.target.checked });
      });
    }
    const aiCardToggle = container.querySelector('#agy-ai-card-toggle');
    aiCardToggle.addEventListener('change', (e) => {
      applyTheme({ showAiCard: e.target.checked });
    });
    const rotateSelect = container.querySelector('#agy-rotate-select');
    if (rotateSelect) {
      rotateSelect.addEventListener('change', (e) => {
        const mins = parseInt(e.target.value, 10) || 0;
        applyTheme({ autoRotate: mins > 0, autoRotateMin: mins > 0 ? mins : 5 });
      });
    }
    const rotateNextBtn = container.querySelector('#agy-rotate-next');
    if (rotateNextBtn) {
      rotateNextBtn.addEventListener('click', () => {
        rotateToNextWallpaper(true);
      });
    }

    // Pixel Companions & On-Demand Channel controls
    const bindSelect = (sel, key, toNum = false) => {
      const el = container.querySelector(sel);
      if (el) el.addEventListener('change', (e) => applyTheme({ [key]: toNum ? Number(e.target.value) : e.target.value }));
    };
    const bindCheck = (sel, key) => {
      const el = container.querySelector(sel);
      if (el) el.addEventListener('change', (e) => applyTheme({ [key]: e.target.checked }));
    };
    bindSelect('#agy-mascot-select', 'mascot');
    bindSelect('#agy-mascot-habitat-select', 'mascotHabitatMode');
    bindSelect('#agy-mascot-scale-select', 'mascotScale', true);
    bindSelect('#agy-mascot-sticker-select', 'mascotStickerMode');
    bindCheck('#agy-mascot-hab-toggle', 'mascotHabitat');
    bindCheck('#agy-mascot-hop-toggle', 'mascotHop');
    bindCheck('#agy-mascot-tint-toggle', 'mascotThemeTint');
    container.querySelectorAll('.agy-mascot-demo-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const kind = btn.getAttribute('data-demo');
        if (window.__AGY_MASCOT__ && typeof window.__AGY_MASCOT__.triggerDemo === 'function') {
          window.__AGY_MASCOT__.triggerDemo(kind);
        }
      });
    });

    bindCheck('#agy-ch-wb', 'workbenchEnhancer');
    bindCheck('#agy-ch-ctx', 'contextMenu');
    bindCheck('#agy-ch-caret', 'smoothCaret');
    bindCheck('#agy-ch-fade', 'streamFade');
    bindCheck('#agy-ch-diff', 'inlineDiff');
    bindCheck('#agy-ch-p2d', 'periodicPicker');
    bindCheck('#agy-ch-eff', 'effortSlider');
    bindCheck('#agy-ch-eff-mem', 'effortMemory');
    bindCheck('#agy-ch-tel', 'telemetryBar');
    bindCheck('#agy-ch-hp', 'hostPerf');
    bindCheck('#agy-ch-cg', 'contextGuard');
    bindCheck('#agy-ch-drafts', 'composerDrafts');
    bindCheck('#agy-ch-focus', 'strictInputFocus');
    bindCheck('#agy-ch-batt', 'batterySaver');
    bindCheck('#agy-ch-part', 'projectPartitions');
    bindCheck('#agy-ch-vial', 'contextVial');
    bindCheck('#agy-ch-vwp', 'videoWallpaper');
    bindCheck('#agy-vwp-hide-static', 'videoWallpaperHideStatic');
    bindSelect('#agy-perf-mode', 'performanceMode');
    bindSelect('#agy-tel-qmode', 'telemetryQuotaMode');
    bindCheck('#agy-tel-ttft', 'telemetryShowTtft');
    bindSelect('#agy-tel-vial', 'telemetryVialMode');
    bindSelect('#agy-cg-thresh', 'compactThreshold', true);
    bindSelect('#agy-chat-font', 'chatFont');
    bindSelect('#agy-code-font', 'codeFont');
    bindCheck('#agy-code-lig', 'codeLigatures');
    bindSelect('#agy-corner-style', 'cornerStyle');

    const convOverlaySlider = container.querySelector('#agy-conv-overlay');
    const convOverlayVal = container.querySelector('#agy-conv-overlay-val');
    if (convOverlaySlider) {
      convOverlaySlider.addEventListener('input', (e) => {
        const v = parseInt(e.target.value, 10) || 0;
        if (convOverlayVal) convOverlayVal.textContent = v + '%';
        applyTheme({ convOverlay: v }, { debounceSave: true });
      });
    }
    bindCheck('#agy-conv-width-en', 'convWidthEnabled');
    const convWidthSlider = container.querySelector('#agy-conv-width');
    const convWidthVal = container.querySelector('#agy-conv-width-val');
    const convWidthChk = container.querySelector('#agy-conv-width-en');
    if (convWidthSlider) {
      convWidthSlider.addEventListener('input', (e) => {
        const raw = parseInt(e.target.value, 10);
        const v = Number.isFinite(raw) ? Math.min(100, Math.max(30, raw)) : CONFIG_FIELDS.convWidth[1];
        if (convWidthVal) convWidthVal.textContent = v + '%';
        if (convWidthChk) convWidthChk.checked = true;
        applyTheme({ convWidthEnabled: true, convWidth: v }, { debounceSave: true });
      });
    }
    const vwpBrowseBtn = container.querySelector('#agy-vwp-browse');
    const vwpApplyBtn = container.querySelector('#agy-vwp-apply');
    const vwpPathInput = container.querySelector('#agy-vwp-path');
    const vwpToggleChk = container.querySelector('#agy-ch-vwp');
    const vwpStatus = container.querySelector('#agy-vwp-status');
    const setVwpStatus = (msg, tone = 'error') => {
      if (!vwpStatus) {
        if (msg) {
          const stBox = container.querySelector('#agy-image-status');
          if (stBox) stBox.textContent = msg;
        }
        return;
      }
      if (!msg) {
        vwpStatus.textContent = '';
        vwpStatus.style.display = 'none';
        return;
      }
      vwpStatus.textContent = msg;
      vwpStatus.style.color = tone === 'ok' ? '#86efac' : tone === 'muted' ? '#a1a1aa' : '#fca5a5';
      vwpStatus.style.display = 'block';
    };
    const vwpErrorMessage = (code) => {
      switch (code) {
        case 'dialog_already_open':
          return tr('File picker is already open.', 'Hộp thoại chọn tệp đang mở.');
        case 'file_dialog_unavailable':
          return tr('No system file dialog available (install zenity or kdialog).', 'Không tìm thấy hộp thoại tệp hệ thống (hãy cài zenity hoặc kdialog).');
        case 'media_too_large':
          return tr('Video file exceeds the 512 MB limit.', 'Tệp video vượt quá giới hạn 512 MB.');
        case 'invalid_video_header':
          return tr('Selected file is not a valid MP4 or WebM video.', 'Tệp đã chọn không phải video MP4 hoặc WebM hợp lệ.');
        case 'unsupported_extension':
        case 'invalid_video_path':
        case 'unc_path':
        case 'blocked_path':
        case 'invalid_media_file':
        case 'file_not_found':
          return tr('Please select a valid local .mp4 or .webm file.', 'Vui lòng chọn tệp .mp4 hoặc .webm cục bộ hợp lệ.');
        default:
          return tr('Could not open file picker.', 'Không thể mở hộp thoại chọn tệp.');
      }
    };
    if (vwpBrowseBtn && vwpPathInput) {
      const browseLabel = (typeof vwpBrowseBtn.querySelector === 'function' && vwpBrowseBtn.querySelector('span')) || vwpBrowseBtn;
      const idleLabel = browseLabel.textContent;
      vwpBrowseBtn.addEventListener('click', async () => {
        if (vwpBrowseBtn.disabled) return;
        if (typeof window.__AGY_RPC_CALL__ !== 'function') {
          setVwpStatus(tr('Native file picker requires the Rust daemon to be running.', 'Cần chạy Rust daemon để mở hộp thoại chọn tệp.'));
          return;
        }
        vwpBrowseBtn.disabled = true;
        vwpBrowseBtn.setAttribute('aria-busy', 'true');
        vwpBrowseBtn.style.opacity = '0.65';
        vwpBrowseBtn.style.cursor = 'wait';
        browseLabel.textContent = tr('Choosing…', 'Đang chọn…');
        setVwpStatus('');
        let res;
        try {
          res = await window.__AGY_RPC_CALL__('agyMediaCall', {
            action: 'pick',
            currentPath: vwpPathInput.value.trim(),
          }, 300000);
        } catch (err) {
          if (removed || !vwpBrowseBtn.isConnected) return;
          setVwpStatus(vwpErrorMessage(err?.message));
          return;
        } finally {
          if (vwpBrowseBtn.isConnected) {
            vwpBrowseBtn.disabled = false;
            vwpBrowseBtn.removeAttribute('aria-busy');
            vwpBrowseBtn.style.opacity = '1';
            vwpBrowseBtn.style.cursor = 'pointer';
            browseLabel.textContent = idleLabel;
          }
        }
        if (removed || !vwpBrowseBtn.isConnected) return;
        if (!res || !res.ok) {
          setVwpStatus(vwpErrorMessage(res?.error));
          return;
        }
        if (res.canceled || !res.path) return;
        const p = String(res.path).trim();
        try {
          applyTheme({ videoWallpaperPath: p, videoWallpaper: true });
          vwpPathInput.value = p;
          if (vwpToggleChk) vwpToggleChk.checked = true;
          setVwpStatus(tr('Video wallpaper applied.', 'Đã áp dụng video nền.'), 'ok');
        } catch (err) {
          setVwpStatus(tr('Invalid local .mp4 / .webm path.', 'Đường dẫn tệp .mp4 / .webm cục bộ không hợp lệ.'));
        }
      });
    }
    if (vwpApplyBtn && vwpPathInput) {
      vwpApplyBtn.addEventListener('click', () => {
        const p = vwpPathInput.value.trim();
        try {
          applyTheme({ videoWallpaperPath: p, videoWallpaper: Boolean(p) });
          if (vwpToggleChk) vwpToggleChk.checked = Boolean(p);
          setVwpStatus(p ? tr('Video wallpaper applied.', 'Đã áp dụng video nền.') : '', p ? 'ok' : 'muted');
        } catch (err) {
          setVwpStatus(tr('Invalid local .mp4 / .webm path.', 'Đường dẫn tệp .mp4 / .webm cục bộ không hợp lệ.'));
        }
      });
    }

    // Powertools (Pure Rust Channels) controls
    bindCheck('#agy-pt-beam', 'composerWorkingBeam');
    bindSelect('#agy-pt-beam-pal', 'composerWorkingBeamPalette');
    bindCheck('#agy-pt-halo', 'composerQuotaHalo');
    bindSelect('#agy-pt-halo-win', 'composerQuotaHaloWindow');
    bindSelect('#agy-pt-halo-tone', 'composerQuotaHaloTone');
    bindCheck('#agy-pt-sb-beam', 'sidebarRunningBeam');
    bindSelect('#agy-pt-sb-style', 'sidebarRunningBeamStyle');
    bindCheck('#agy-pt-compact', 'compactChat');
    bindCheck('#agy-pt-badge', 'taskbarBadge');
    bindCheck('#agy-pt-outline', 'keepTurnOutline');
    bindCheck('#agy-pt-pin-ov', 'pinOverview');
    bindSelect('#agy-pt-fw', 'fontWeight', true);
    bindSelect('#agy-pt-sb-limit', 'sidebarProjectLimit', true);
    bindCheck('#agy-pt-btint', 'userBubbleTint');
    bindSelect('#agy-pt-bpreset', 'userBubblePreset');
    bindCheck('#agy-pt-ssh', 'sshCommandPaste');
    bindCheck('#agy-pt-drop', 'largeFileDrop');
    bindCheck('#agy-pt-paste', 'pasteCollapse');
    bindCheck('#agy-pt-search', 'transcriptSearch');
    bindCheck('#agy-pt-export', 'markdownExport');
    bindCheck('#agy-pt-css-en', 'customCssEnabled');

    const beamSpeedSlider = container.querySelector('#agy-pt-beam-speed');
    const beamSpeedVal = container.querySelector('#agy-pt-beam-speed-val');
    if (beamSpeedSlider) {
      beamSpeedSlider.addEventListener('input', (e) => {
        const v = parseInt(e.target.value, 10) || 100;
        if (beamSpeedVal) beamSpeedVal.textContent = (v / 100).toFixed(2) + 'x';
        applyTheme({ composerWorkingBeamSpeed: v }, { debounceSave: true });
      });
    }
    const bColorInput = container.querySelector('#agy-pt-bcolor');
    const bPresetSelect = container.querySelector('#agy-pt-bpreset');
    const bTintChk = container.querySelector('#agy-pt-btint');
    if (bColorInput) {
      bColorInput.addEventListener('input', (e) => {
        const hex = String(e.target.value || '').trim().toUpperCase();
        if (/^#[0-9A-F]{6}$/.test(hex)) {
          if (bPresetSelect) bPresetSelect.value = 'custom';
          const patch = { userBubbleColor: hex, userBubblePreset: 'custom' };
          if (!getState().userBubbleTint) {
            patch.userBubbleTint = true;
            if (bTintChk) bTintChk.checked = true;
          }
          applyTheme(patch, { debounceSave: true });
        }
      });
    }
    const bStrengthSlider = container.querySelector('#agy-pt-bstrength');
    const bStrengthVal = container.querySelector('#agy-pt-bstrength-val');
    if (bStrengthSlider) {
      bStrengthSlider.addEventListener('input', (e) => {
        const v = parseInt(e.target.value, 10) || 20;
        if (bStrengthVal) bStrengthVal.textContent = v + '%';
        applyTheme({ userBubbleStrength: v }, { debounceSave: true });
      });
    }
    const pasteThrInput = container.querySelector('#agy-pt-paste-thr');
    if (pasteThrInput) {
      pasteThrInput.addEventListener('change', (e) => {
        const v = Math.max(200, Math.min(100000, parseInt(e.target.value, 10) || 2000));
        e.target.value = String(v);
        applyTheme({ pasteCollapseThreshold: v });
      });
    }
    function invokeWhenReady(getter, invoke, maxWaitMs = 1500) {
      const immediate = getter();
      if (typeof immediate === 'function') {
        invoke(immediate);
        return;
      }
      const start = Date.now();
      const timer = setInterval(() => {
        const fn = getter();
        if (typeof fn === 'function') {
          clearInterval(timer);
          invoke(fn);
        } else if (Date.now() - start >= maxWaitMs) {
          clearInterval(timer);
        }
      }, 100);
    }
    const ptOpenSearch = container.querySelector('#agy-pt-open-search');
    const ptSearchChk = container.querySelector('#agy-pt-search');
    if (ptOpenSearch) {
      ptOpenSearch.addEventListener('click', () => {
        if (!getState().transcriptSearch) {
          applyTheme({ transcriptSearch: true });
          if (ptSearchChk) ptSearchChk.checked = true;
        }
        invokeWhenReady(() => window.__AGY_TRANSCRIPT_TOOLS__?.openSearch, (fn) => fn());
      });
    }
    const ptOpenExport = container.querySelector('#agy-pt-open-export');
    const ptExportChk = container.querySelector('#agy-pt-export');
    if (ptOpenExport) {
      ptOpenExport.addEventListener('click', () => {
        if (!getState().markdownExport) {
          applyTheme({ markdownExport: true });
          if (ptExportChk) ptExportChk.checked = true;
        }
        invokeWhenReady(() => window.__AGY_TRANSCRIPT_TOOLS__?.openExport, (fn) => fn());
      });
    }
    const ptBeamPreview = container.querySelector('#agy-pt-beam-preview');
    const ptBeamChk = container.querySelector('#agy-pt-beam');
    if (ptBeamPreview) {
      ptBeamPreview.addEventListener('click', () => {
        if (!getState().composerWorkingBeam) {
          applyTheme({ composerWorkingBeam: true });
          if (ptBeamChk) ptBeamChk.checked = true;
        }
        invokeWhenReady(() => window.__AGY_BEAM_PREVIEW__, (fn) => fn(4500));
      });
    }
    const cssLoadBtn = container.querySelector('#agy-pt-css-load');
    const cssSaveBtn = container.querySelector('#agy-pt-css-save');
    const cssEditor = container.querySelector('#agy-pt-css-editor');
    const cssStatus = container.querySelector('#agy-pt-css-status');
    const cssEnChk = container.querySelector('#agy-pt-css-en');
    if (cssLoadBtn && cssEditor) {
      cssLoadBtn.addEventListener('click', async () => {
        if (typeof window.__AGY_RPC_CALL__ !== 'function') return;
        try {
          const res = await window.__AGY_RPC_CALL__('agyCustomCssCall', { action: 'load' });
          if (res?.ok) {
            cssEditor.value = res.css || '';
            if (cssStatus) cssStatus.textContent = `${tr('Loaded', 'Đã tải')} ${res.path || 'custom.css'}`;
          } else if (cssStatus) {
            cssStatus.textContent = `${tr('Load failed', 'Tải thất bại')}: ${res?.error || tr('error', 'lỗi')}`;
          }
        } catch (err) {
          if (cssStatus) cssStatus.textContent = `${tr('Load failed', 'Tải thất bại')}: ${err?.message || tr('error', 'lỗi')}`;
        }
      });
    }
    if (cssSaveBtn && cssEditor) {
      cssSaveBtn.addEventListener('click', async () => {
        if (typeof window.__AGY_RPC_CALL__ !== 'function') return;
        try {
          // Enable customCssEnabled BEFORE sending save RPC so daemon config is updated before sync_session_custom_css runs.
          if (!getState().customCssEnabled) {
            applyTheme({ customCssEnabled: true });
            if (cssEnChk) cssEnChk.checked = true;
          }
          const res = await window.__AGY_RPC_CALL__('agyCustomCssCall', { action: 'save', css: cssEditor.value });
          if (res?.ok) {
            window.__AGY_APPLY_CUSTOM_CSS__?.(cssEditor.value);
            if (cssStatus) cssStatus.textContent = `${tr('Saved', 'Đã lưu')} ${res.bytes} B -> ${res.path || 'custom.css'}`;
          } else if (cssStatus) {
            cssStatus.textContent = `${tr('Save failed', 'Lưu thất bại')}: ${res?.error || tr('error', 'lỗi')}`;
          }
        } catch (err) {
          if (cssStatus) cssStatus.textContent = `${tr('Save failed', 'Lưu thất bại')}: ${err?.message || tr('error', 'lỗi')}`;
        }
      });
    }

    const imageStatus = container.querySelector('#agy-image-status');
    function bindImageRecovery(selector, recover) {
      const button = container.querySelector(selector);
      button.addEventListener('click', async () => {
        button.disabled = true;
        imageStatus.textContent = tr('Loading images…', 'Đang tải ảnh…');
        try {
          await recover(button);
          if (button.isConnected && !removed) {
            const restoreFocus = document.activeElement === button || document.activeElement === document.body;
            renderThemePanels(container);
            if (restoreFocus) container.querySelector('#agy-wp-toggle').focus();
            container.querySelector('#agy-image-status').textContent = tr('Images restored.', 'Đã khôi phục ảnh.');
          }
        } catch (err) {
          if (button.isConnected && !removed) imageStatus.textContent = err.message;
        } finally {
          button.disabled = false;
        }
      });
    }
    bindImageRecovery('#agy-restore-preset-images', async (button) => {
      for (const name of selectedRemotePresets(getState())) {
        await loadRemotePreset(name);
        if (!button.isConnected || removed) return;
        applyTheme({}, { skipSave: true });
      }
    });
    bindImageRecovery('#agy-restore-saved-images', async (button) => {
      const savedImages = { ...legacyImages };
      const patch = await importThemeConfig(savedImages);
      for (const key of Object.keys(patch)) {
        if (legacyImages[key] !== savedImages[key]) delete patch[key];
      }
      if (button.isConnected && !removed && Object.keys(patch).length) applyTheme(patch);
    });
    const wpUpload = container.querySelector('#agy-wp-upload');
    wpUpload.addEventListener('change', (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      compressImageFile(file, 2560, false, (dataUrl) => {
        if (removed) return;
        if (!dataUrl) { imageStatus.textContent = tr('Unsupported or oversized image', 'Ảnh không hỗ trợ hoặc quá lớn'); return; }
        imageStatus.textContent = '';
        applyTheme({ customWp: dataUrl, wpEnabled: true });
        const toggle = container.querySelector('#agy-wp-toggle');
        if (toggle) toggle.checked = true;
      });
    });

    const userAvUpload = container.querySelector('#agy-user-av-upload');
    const userAvPreview = container.querySelector('#agy-user-av-preview');
    const userAvClear = container.querySelector('#agy-user-av-clear');
    const agentAvUpload = container.querySelector('#agy-agent-av-upload');
    const agentAvPreview = container.querySelector('#agy-agent-av-preview');
    const agentAvClear = container.querySelector('#agy-agent-av-clear');

    function syncAvPreview(el, url, fallbackText) {
      if (!el) return;
      if (url) {
        el.style.backgroundImage = `url("${url}")`;
        el.style.backgroundSize = 'cover';
        el.style.backgroundPosition = 'center';
        el.textContent = '';
      } else {
        el.style.backgroundImage = 'none';
        el.textContent = fallbackText;
      }
    }

    syncAvPreview(userAvPreview, toShortBlobUrl(effUserAv), 'U');
    syncAvPreview(agentAvPreview, toShortBlobUrl(effAgentAv), 'AI');

    if (userAvUpload) {
      userAvUpload.addEventListener('change', (e) => {
        const file = e.target.files && e.target.files[0];
        if (!file) return;
        compressImageFile(file, 192, true, (dataUrl) => {
          if (removed) return;
          if (!dataUrl) { imageStatus.textContent = tr('Unsupported or oversized image', 'Ảnh không hỗ trợ hoặc quá lớn'); return; }
          imageStatus.textContent = '';
          applyTheme({ userAvatar: dataUrl });
          syncAvPreview(userAvPreview, toShortBlobUrl(dataUrl), 'U');
        });
      });
    }
    if (userAvClear) {
      userAvClear.addEventListener('click', () => {
        applyTheme({ userAvatar: 'none' });
        syncAvPreview(userAvPreview, '', 'U');
      });
    }
    if (agentAvUpload) {
      agentAvUpload.addEventListener('change', (e) => {
        const file = e.target.files && e.target.files[0];
        if (!file) return;
        compressImageFile(file, 192, true, (dataUrl) => {
          if (removed) return;
          if (!dataUrl) { imageStatus.textContent = tr('Unsupported or oversized image', 'Ảnh không hỗ trợ hoặc quá lớn'); return; }
          imageStatus.textContent = '';
          applyTheme({ agentAvatar: dataUrl });
          syncAvPreview(agentAvPreview, toShortBlobUrl(dataUrl), 'AI');
        });
      });
    }
    if (agentAvClear) {
      agentAvClear.addEventListener('click', () => {
        applyTheme({ agentAvatar: 'none' });
        syncAvPreview(agentAvPreview, '', 'AI');
      });
    }

    const blurSlider = container.querySelector('#agy-blur-slider');
    const blurLabel = container.querySelector('#agy-blur-val');
    if (blurSlider) {
      blurSlider.addEventListener('input', (e) => {
        const v = parseInt(e.target.value, 10);
        if (blurLabel) blurLabel.textContent = v + 'px';
        applyTheme({ glassBlur: v }, { debounceSave: true });
      });
    }

    const avSizeSlider = container.querySelector('#agy-av-size');
    const avSizeVal = container.querySelector('#agy-av-size-val');
    if (avSizeSlider) {
      avSizeSlider.addEventListener('input', (e) => {
        const v = parseInt(e.target.value, 10);
        if (avSizeVal) avSizeVal.textContent = v + 'px';
        applyTheme({ avatarSize: v }, { debounceSave: true });
      });
    }

    const avRadSlider = container.querySelector('#agy-av-rad');
    const avRadVal = container.querySelector('#agy-av-rad-val');
    if (avRadSlider) {
      avRadSlider.addEventListener('input', (e) => {
        const v = parseInt(e.target.value, 10);
        if (avRadVal) avRadVal.textContent = v + '%';
        if (userAvPreview) userAvPreview.style.borderRadius = v + '%';
        if (agentAvPreview) agentAvPreview.style.borderRadius = v + '%';
        applyTheme({ avatarRadius: v }, { debounceSave: true });
      });
    }

    const exportBtn = container.querySelector('#agy-export-btn');
    const importToggle = container.querySelector('#agy-import-toggle');
    const importBox = container.querySelector('#agy-import-box');
    const importText = container.querySelector('#agy-import-text');
    const importApply = container.querySelector('#agy-import-apply');
    const importMsg = container.querySelector('#agy-import-msg');

    if (exportBtn) {
      exportBtn.addEventListener('click', () => {
        const json = JSON.stringify(getState(), null, 2);
        if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
          navigator.clipboard.writeText(json).then(() => {
            exportBtn.textContent = tr('Copied ✓', 'Đã copy ✓');
            setTimeout(() => { exportBtn.textContent = tr('Export JSON', 'Xuất JSON'); }, 1500);
          }).catch(() => {
            if (importBox && importText) {
              importBox.style.display = 'flex';
              importText.value = json;
              importText.select();
            }
          });
        } else if (importBox && importText) {
          importBox.style.display = 'flex';
          importText.value = json;
          importText.select();
        }
      });
    }
    if (importToggle && importBox) {
      importToggle.addEventListener('click', () => {
        importBox.style.display = importBox.style.display === 'none' ? 'flex' : 'none';
        if (importMsg) importMsg.textContent = '';
      });
    }
    if (importApply && importText) {
      importApply.addEventListener('click', async () => {
        importApply.disabled = true;
        try {
          if (importText.value.length > 24 * 1024 * 1024) throw new Error('Config is too large');
          const parsed = JSON.parse(importText.value.trim());
          const patch = await importThemeConfig(parsed);
          if (removed || !importApply.isConnected) return;
          applyTheme(patch);
          renderThemePanels(container);
        } catch (err) {
          if (!removed && importMsg) importMsg.textContent = tr('Import failed: ', 'Nhập thất bại: ') + err.message;
        } finally {
          importApply.disabled = false;
        }
      });
    }

    const resetBtn = container.querySelector('#agy-reset-btn');
    resetBtn.addEventListener('click', () => {
      const prevLang = getUiLang();
      const defaults = {};
      for (const [key, [storageKey, fallback]] of Object.entries(CONFIG_FIELDS)) {
        localStorage.removeItem(storageKey);
        defaults[key] = fallback;
      }
      applyTheme(defaults);
      if (prevLang !== defaults.language) {
        renderThemePanels(container);
        return;
      }
      const defTh = THEMES[DEFAULT_THEME_KEY] || {};
      syncAvPreview(userAvPreview, toShortBlobUrl(defTh.userAvatar || ''), 'U');
      syncAvPreview(agentAvPreview, toShortBlobUrl(defTh.agentAvatar || ''), 'AI');
      if (userAvPreview) userAvPreview.style.borderRadius = '50%';
      if (agentAvPreview) agentAvPreview.style.borderRadius = '50%';
      if (slider) slider.value = 69;
      if (valLabel) valLabel.textContent = '69%';
      if (blurSlider) blurSlider.value = 3;
      if (blurLabel) blurLabel.textContent = '3px';
      if (avSizeSlider) avSizeSlider.value = 32;
      if (avSizeVal) avSizeVal.textContent = '32px';
      if (avRadSlider) avRadSlider.value = 50;
      if (avRadVal) avRadVal.textContent = '50%';
      if (wpToggle) wpToggle.checked = true;
      if (quotaSbToggle) quotaSbToggle.checked = true;
      if (quotaTbToggle) quotaTbToggle.checked = true;
      if (compactSbToggle) compactSbToggle.checked = true;
      if (rotateSelect) rotateSelect.value = '5';
      const setVal = (sel, val) => { const el = container.querySelector(sel); if (el) el.value = String(val); };
      const setChk = (sel, val) => { const el = container.querySelector(sel); if (el) el.checked = Boolean(val); };
      setVal('#agy-mascot-select', defaults.mascot);
      setVal('#agy-mascot-habitat-select', defaults.mascotHabitatMode);
      setVal('#agy-mascot-scale-select', defaults.mascotScale);
      setVal('#agy-mascot-sticker-select', defaults.mascotStickerMode);
      setChk('#agy-mascot-hab-toggle', defaults.mascotHabitat);
      setChk('#agy-mascot-hop-toggle', defaults.mascotHop);
      setChk('#agy-mascot-tint-toggle', defaults.mascotThemeTint);
      setChk('#agy-ch-wb', defaults.workbenchEnhancer);
      setChk('#agy-ch-ctx', defaults.contextMenu);
      setChk('#agy-ch-caret', defaults.smoothCaret);
      setChk('#agy-ch-fade', defaults.streamFade);
      setChk('#agy-ch-diff', defaults.inlineDiff);
      setChk('#agy-ch-p2d', defaults.periodicPicker);
      setChk('#agy-ch-eff', defaults.effortSlider);
      setChk('#agy-ch-part', defaults.projectPartitions);
      setChk('#agy-ch-vial', defaults.contextVial);
      setChk('#agy-ch-vwp', defaults.videoWallpaper);
      setChk('#agy-vwp-hide-static', defaults.videoWallpaperHideStatic);
      setVal('#agy-chat-font', defaults.chatFont);
      setVal('#agy-code-font', defaults.codeFont);
      setChk('#agy-code-lig', defaults.codeLigatures);
      setVal('#agy-corner-style', defaults.cornerStyle);
      setVal('#agy-conv-overlay', defaults.convOverlay);
      if (convOverlayVal) convOverlayVal.textContent = defaults.convOverlay + '%';
      setChk('#agy-conv-width-en', defaults.convWidthEnabled);
      setVal('#agy-conv-width', defaults.convWidth);
      if (convWidthVal) {
        convWidthVal.textContent = defaults.convWidth + '%';
        convWidthVal.style.opacity = '0.55';
      }
      if (convWidthSlider) convWidthSlider.style.opacity = '0.5';
      setVal('#agy-vwp-path', defaults.videoWallpaperPath);
      setVwpStatus('');
      setChk('#agy-pt-beam', defaults.composerWorkingBeam);
      setVal('#agy-pt-beam-pal', defaults.composerWorkingBeamPalette);
      setVal('#agy-pt-beam-speed', defaults.composerWorkingBeamSpeed);
      if (beamSpeedVal) beamSpeedVal.textContent = (defaults.composerWorkingBeamSpeed / 100).toFixed(2) + 'x';
      setChk('#agy-pt-halo', defaults.composerQuotaHalo);
      setVal('#agy-pt-halo-win', defaults.composerQuotaHaloWindow);
      setVal('#agy-pt-halo-tone', defaults.composerQuotaHaloTone);
      setChk('#agy-pt-sb-beam', defaults.sidebarRunningBeam);
      setVal('#agy-pt-sb-style', defaults.sidebarRunningBeamStyle);
      setChk('#agy-pt-compact', defaults.compactChat);
      setChk('#agy-pt-badge', defaults.taskbarBadge);
      setChk('#agy-pt-outline', defaults.keepTurnOutline);
      setChk('#agy-pt-pin-ov', defaults.pinOverview);
      setVal('#agy-pt-fw', defaults.fontWeight);
      setVal('#agy-pt-sb-limit', defaults.sidebarProjectLimit);
      setChk('#agy-pt-btint', defaults.userBubbleTint);
      setVal('#agy-pt-bpreset', defaults.userBubblePreset);
      setVal('#agy-pt-bcolor', defaults.userBubbleColor);
      setVal('#agy-pt-bstrength', defaults.userBubbleStrength);
      if (bStrengthVal) bStrengthVal.textContent = defaults.userBubbleStrength + '%';
      setChk('#agy-pt-ssh', defaults.sshCommandPaste);
      setChk('#agy-pt-drop', defaults.largeFileDrop);
      setChk('#agy-pt-paste', defaults.pasteCollapse);
      setVal('#agy-pt-paste-thr', defaults.pasteCollapseThreshold);
      setChk('#agy-pt-search', defaults.transcriptSearch);
      setChk('#agy-pt-export', defaults.markdownExport);
      setChk('#agy-pt-css-en', defaults.customCssEnabled);

      container.querySelectorAll('.agy-preset-card').forEach(c => {
        const isSel = c.dataset.name === DEFAULT_THEME_KEY;
        c.style.border = isSel ? '1.5px solid #f4f4f5' : '1px solid rgba(255, 255, 255, 0.12)';
        const slot = c.querySelector('.agy-card-check-slot');
        if (slot) slot.innerHTML = isSel ? CHECK_SVG : '';
      });
      container.querySelectorAll('.agy-bubble-card').forEach(b => {
        const isSel = b.dataset.name === DEFAULT_THEME_KEY;
        b.style.border = isSel ? '1.5px solid #f4f4f5' : '1px solid rgba(255, 255, 255, 0.12)';
        b.style.background = isSel ? 'rgba(42, 34, 30, 0.68)' : 'rgba(14, 12, 12, 0.78)';
        const slot = b.querySelector('.agy-card-check-slot');
        if (slot) slot.innerHTML = isSel ? CHECK_SVG : '';
      });
      container.querySelectorAll('.agy-input-card').forEach(c => {
        const isSel = c.dataset.style === 'sync';
        c.style.border = isSel ? '1.5px solid #f4f4f5' : '1px solid rgba(255, 255, 255, 0.12)';
        c.style.background = isSel ? 'rgba(42, 34, 30, 0.68)' : 'rgba(14, 12, 12, 0.78)';
        const slot = c.querySelector('.agy-card-check-slot');
        if (slot) slot.innerHTML = isSel ? CHECK_SVG : '';
      });
      updateInputPreviews(DEFAULT_THEME_KEY);
    });

    let chosenPreset;
    container.querySelectorAll('.agy-preset-card').forEach(card => {
      card.addEventListener('click', async () => {
        chosenPreset = card;
        const name = card.dataset.name;
        if (remotePresets.has(name)) {
          try { await loadRemotePreset(name); }
          catch (err) { imageStatus.textContent = err.message; return; }
          if (removed || !card.isConnected || chosenPreset !== card) return;
        }
        imageStatus.textContent = '';
        const curSt = getState();
        const curInputDef = INPUT_STYLES[curSt.inputStyle];
        const nextInputStyle = (curSt.inputStyle === 'sync' || (curInputDef && curInputDef.themeRef))
          ? (findInputStyleKeyForTheme(name) || 'sync')
          : curSt.inputStyle;
        applyTheme({ themeName: name, bubbleName: name, inputStyle: nextInputStyle, customWp: '' });

        container.querySelectorAll('.agy-preset-card').forEach(c => {
          const isSel = c.dataset.name === name;
          c.style.border = isSel ? '1.5px solid #f4f4f5' : '1px solid rgba(255, 255, 255, 0.12)';
          const slot = c.querySelector('.agy-card-check-slot');
          if (slot) slot.innerHTML = isSel ? CHECK_SVG : '';
        });

        container.querySelectorAll('.agy-bubble-card').forEach(b => {
          const isSel = b.dataset.name === name;
          b.style.border = isSel ? '1.5px solid #f4f4f5' : '1px solid rgba(255, 255, 255, 0.12)';
          b.style.background = isSel ? 'rgba(42, 34, 30, 0.68)' : 'rgba(14, 12, 12, 0.78)';
          const slot = b.querySelector('.agy-card-check-slot');
          if (slot) slot.innerHTML = isSel ? CHECK_SVG : '';
        });

        container.querySelectorAll('.agy-input-card').forEach(ic => {
          const isSel = ic.dataset.style === nextInputStyle;
          ic.style.border = isSel ? '1.5px solid #f4f4f5' : '1px solid rgba(255, 255, 255, 0.12)';
          ic.style.background = isSel ? 'rgba(42, 34, 30, 0.68)' : 'rgba(14, 12, 12, 0.78)';
          const slot = ic.querySelector('.agy-card-check-slot');
          if (slot) slot.innerHTML = isSel ? CHECK_SVG : '';
        });

        updateInputPreviews(name);
      });
    });

    let chosenBubble;
    container.querySelectorAll('.agy-bubble-card').forEach(card => {
      card.addEventListener('click', async () => {
        chosenBubble = card;
        const name = card.dataset.name;
        if (remotePresets.has(name)) {
          try { await loadRemotePreset(name); }
          catch (err) { imageStatus.textContent = err.message; return; }
          if (removed || !card.isConnected || chosenBubble !== card) return;
        }
        imageStatus.textContent = '';
        applyTheme({ bubbleName: name });

        container.querySelectorAll('.agy-bubble-card').forEach(b => {
          const isSel = b.dataset.name === name;
          b.style.border = isSel ? '1.5px solid #f4f4f5' : '1px solid rgba(255, 255, 255, 0.12)';
          b.style.background = isSel ? 'rgba(42, 34, 30, 0.68)' : 'rgba(14, 12, 12, 0.78)';
          const slot = b.querySelector('.agy-card-check-slot');
          if (slot) slot.innerHTML = isSel ? CHECK_SVG : '';
        });

        updateInputPreviews(name);
      });
    });

    container.querySelectorAll('.agy-input-card').forEach(card => {
      card.addEventListener('click', () => {
        const styleKey = card.dataset.style;
        applyTheme({ inputStyle: styleKey });

        container.querySelectorAll('.agy-input-card').forEach(c => {
          const isSel = c.dataset.style === styleKey;
          c.style.border = isSel ? '1.5px solid #f4f4f5' : '1px solid rgba(255, 255, 255, 0.12)';
          c.style.background = isSel ? 'rgba(42, 34, 30, 0.68)' : 'rgba(14, 12, 12, 0.78)';
          const slot = c.querySelector('.agy-card-check-slot');
          if (slot) slot.innerHTML = isSel ? CHECK_SVG : '';
        });
      });
    });

    hideStudioTooltip(true);
    setupStudioInteractive(container);
  }

  function injectMainSidebarButton() {
    const st = getState();
    const lang = getUiLang(st);
    const existing = document.getElementById('agy-custom-theme-sidebar-btn');

    if (st.compactSidebar) {
      // Compact mode: keep sidebar clean (Automations/Customizations/Custom theme hidden)
      // and place a zero-footprint ✨ Theme trigger on the titlebar toolbar next to Gemini Quota.
      const toolbar = document.querySelector('[data-testid="pane-titlebar-toolbar"]');
      if (!toolbar) return;
      if (existing && existing.dataset.agyPlacement === 'titlebar' && existing.parentElement === toolbar) {
        existing.title = 'Custom Theme Studio';
        return;
      }
      if (existing) existing.remove();

      const btn = document.createElement('button');
      btn.id = 'agy-custom-theme-sidebar-btn';
      btn.dataset.agyPlacement = 'titlebar';
      btn.type = 'button';
      btn.title = 'Custom Theme Studio';
      btn.style.cssText = 'display: inline-flex; align-items: center; justify-content: center; width: 26px; height: 24px; padding: 0; margin-right: 6px; border-radius: 9999px; cursor: pointer; -webkit-app-region: no-drag; transition: border-color 0.15s ease, background-color 0.15s ease, box-shadow 0.15s ease;';
      btn.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="m12 3-1.912 5.813a2 2 0 0 1-1.275 1.275L3 12l5.813 1.912a2 2 0 0 1 1.275 1.275L12 21l1.912-5.813a2 2 0 0 1 1.275-1.275L21 12l-5.813-1.912a2 2 0 0 1-1.275-1.275L12 3Z"/></svg>`;
      const quotaPill = document.getElementById('agy-quota-titlebar-pill');
      if (quotaPill && quotaPill.parentElement === toolbar) {
        toolbar.insertBefore(btn, quotaPill.nextSibling);
      } else {
        toolbar.insertBefore(btn, toolbar.firstChild);
      }
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        window.__ANTIGRAVITY_OPEN_THEME_MODAL__();
      });
      return;
    }

    if (existing && existing.dataset.agyPlacement === 'sidebar') {
      const lbl = existing.querySelector?.('span');
      if (lbl) lbl.textContent = tr('Custom theme', 'Tuỳ chỉnh theme', lang);
      return;
    }
    if (existing) existing.remove();

    const sidebars = Array.from(
      document.querySelectorAll('[data-testid="sidebar-split"] > :first-child, aside, [data-sidebar="true"], .bg-sidebar')
    );
    let anchor = null;
    for (const sb of sidebars) {
      anchor = sb.querySelector?.('[data-testid="plugins-button"], a[href="/customizations"]') || null;
      if (anchor) break;
      const spans = Array.from(sb.querySelectorAll?.('span') || []);
      const matchedSpan = spans.find(s => {
        const label = s.textContent?.trim();
        return label === 'Plugins' || label === 'Customizations';
      });
      if (matchedSpan) {
        anchor = matchedSpan;
        break;
      }
      anchor = sb.querySelector?.('[data-testid="automations-button"], [data-testid="new-conversation-button"]') || null;
      if (anchor) break;
    }
    if (!anchor) return;

    const baseRow = anchor.closest?.('a, button, div[role="button"], .group\\/headerbtn') || anchor.parentElement || anchor;
    const row = baseRow.closest?.('[class*="group/plugin-row"]') || baseRow;
    if (!row || !row.parentNode) return;

    const btn = document.createElement('button');
    btn.id = 'agy-custom-theme-sidebar-btn';
    btn.dataset.agyPlacement = 'sidebar';
    btn.type = 'button';
    btn.className = 'w-full flex items-center gap-2.5 px-3 py-1.5 text-sm font-medium text-muted-foreground hover:text-foreground rounded-lg transition-colors cursor-pointer select-none';
    btn.style.cssText = 'text-align: left;';
    btn.innerHTML = `
      <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="flex-shrink:0;"><path d="m12 3-1.912 5.813a2 2 0 0 1-1.275 1.275L3 12l5.813 1.912a2 2 0 0 1 1.275 1.275L12 21l1.912-5.813a2 2 0 0 1 1.275-1.275L21 12l-5.813-1.912a2 2 0 0 1-1.275-1.275L12 3Z"/></svg>
      <span style="flex:1; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${tr('Custom theme', 'Tuỳ chỉnh theme', lang)}</span>
    `;

    row.parentNode.insertBefore(btn, row.nextSibling);

    btn.addEventListener('click', (e) => {
      e.preventDefault();
      window.__ANTIGRAVITY_OPEN_THEME_MODAL__();
    });
  }

  function injectSettingsModalButton() {
    const modal = document.querySelector('.settings-modal-container');
    if (!modal || document.getElementById('agy-custom-theme-settings-btn')) return;

    const headers = Array.from(modal.querySelectorAll('h2, h3'));
    const appearanceHeader = headers.find(h => h.textContent?.trim() === 'Appearance');
    if (!appearanceHeader) return;

    let targetContainer = appearanceHeader.parentElement;
    while (targetContainer && !targetContainer.className.includes('justify-between') && targetContainer !== modal) {
      targetContainer = targetContainer.parentElement;
    }

    if (!targetContainer || !targetContainer.parentNode) return;

    Array.from(targetContainer.parentNode.children).forEach(child => {
      if (child.id === 'agy-custom-theme-settings-btn') child.remove();
    });

    const btn = document.createElement('button');
    btn.id = 'agy-custom-theme-settings-btn';
    btn.type = 'button';
    btn.className = 'select-none rounded px-3 py-1.5 text-sm font-medium transition-colors cursor-pointer text-white';
    btn.style.cssText = 'background: linear-gradient(135deg, #e08e55 0%, #b45309 100%); border: 1px solid rgba(251, 191, 36, 0.4); box-shadow: 0 2px 10px rgba(224, 142, 85, 0.3); margin-top: 8px; margin-bottom: 8px; display: inline-flex; align-items: center; gap: 6px;';
    btn.innerHTML = `
      <svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m12 3-1.912 5.813a2 2 0 0 1-1.275 1.275L3 12l5.813 1.912a2 2 0 0 1 1.275 1.275L12 21l1.912-5.813a2 2 0 0 1 1.275-1.275L21 12l-5.813-1.912a2 2 0 0 1-1.275-1.275L12 3Z"/></svg>
      <span>${tr('Open Custom Theme Studio', 'Mở Custom Theme Studio')}</span>
    `;

    targetContainer.parentNode.insertBefore(btn, targetContainer.nextSibling);

    btn.addEventListener('click', () => {
      window.__ANTIGRAVITY_OPEN_THEME_MODAL__();
    });
  }

  function findNativeConvWidthGroup(modal) {
    if (!modal || typeof modal.querySelectorAll !== 'function') return null;
    const groups = Array.from(modal.querySelectorAll('[data-slot="toggle-group"], [role="group"], [role="radiogroup"]'));
    return groups.find((group) => {
      const label = (typeof group.getAttribute === 'function' ? group.getAttribute('aria-label') : '') || '';
      if (label.trim().toLowerCase() === 'conversation width') return true;
      if (typeof group.querySelectorAll !== 'function') return false;
      const items = Array.from(group.querySelectorAll('button, [role="radio"]'))
        .map((el) => (el.textContent || '').trim().toLowerCase());
      return items.length === NATIVE_CONV_WIDTH_PRESETS.length
        && NATIVE_CONV_WIDTH_PRESETS.every((name) => items.includes(name));
    }) || null;
  }

  function findNativeConvWidthRow(modal, group) {
    let fallback = null;
    let cur = group ? group.parentElement : null;
    while (cur && cur !== modal) {
      const parent = cur.parentElement;
      const parentCls = parent && typeof parent.className === 'string' ? parent.className : '';
      if (parent && parent !== modal && /\bagy-card\b|\bdivide-y\b/.test(parentCls)) {
        return cur;
      }
      if (!fallback && parent && typeof cur.textContent === 'string' && /conversation width/i.test(cur.textContent)) {
        const nested = typeof cur.querySelectorAll === 'function'
          ? cur.querySelectorAll('[data-slot="toggle-group"], [role="group"], [role="radiogroup"]').length
          : 1;
        if (nested <= 1) fallback = cur;
      }
      cur = parent;
    }
    return fallback;
  }

  function syncNativeConvWidthGroupState(group, enabled, lang) {
    if (!group || typeof group.setAttribute !== 'function') return;
    const pausedTitle = tr(
      'Native preset paused while Custom width (%) is active — click any preset to switch back.',
      'Mức mặc định đang tạm nhường cho Chiều rộng tùy chỉnh (%) — bấm bất kỳ mức nào để quay lại.',
      lang
    );
    if (enabled) {
      if (group.dataset && group.dataset.agyOrigTitle === undefined) {
        group.dataset.agyOrigTitle = typeof group.getAttribute === 'function' ? (group.getAttribute('title') || '') : '';
      }
      if (group.getAttribute('data-agy-conv-width-paused') !== '1') {
        group.setAttribute('data-agy-conv-width-paused', '1');
      }
      if (group.getAttribute('title') !== pausedTitle) {
        group.setAttribute('title', pausedTitle);
      }
    } else {
      if (typeof group.removeAttribute === 'function' && group.getAttribute('data-agy-conv-width-paused') === '1') {
        group.removeAttribute('data-agy-conv-width-paused');
      }
      if (group.dataset && group.dataset.agyOrigTitle !== undefined) {
        const orig = group.dataset.agyOrigTitle;
        delete group.dataset.agyOrigTitle;
        if (orig) group.setAttribute('title', orig);
        else if (typeof group.removeAttribute === 'function') group.removeAttribute('title');
      }
    }
  }

  function bindNativeConvWidthGroup(group) {
    if (!group || (group.dataset && group.dataset.agyConvWidthBound === '1')) return;
    if (group.dataset) group.dataset.agyConvWidthBound = '1';
    const listenerOpts = window.__AGY_SCROLL_AC__ ? { signal: window.__AGY_SCROLL_AC__.signal } : undefined;
    const releaseToNative = (ev) => {
      const target = ev && ev.target;
      const item = target && typeof target.closest === 'function' ? target.closest('button, [role="radio"]') : null;
      if (!item || (typeof group.contains === 'function' && !group.contains(item))) return;
      if (getState().convWidthEnabled) {
        applyTheme({ convWidthEnabled: false });
      }
    };
    group.addEventListener('click', releaseToNative, listenerOpts);
    group.addEventListener('keydown', (ev) => {
      if (!ev || !['Enter', ' ', 'ArrowLeft', 'ArrowRight'].includes(ev.key)) return;
      releaseToNative(ev);
    }, listenerOpts);
  }

  function syncConvWidthControls(state) {
    const st = state || getState();
    const enabled = Boolean(st.convWidthEnabled);
    const pct = st.convWidth;
    const lang = getUiLang(st);

    const studioChk = document.getElementById('agy-conv-width-en');
    if (studioChk) studioChk.checked = enabled;
    const studioRange = document.getElementById('agy-conv-width');
    if (studioRange) {
      studioRange.value = String(pct);
      if (studioRange.style) studioRange.style.opacity = enabled ? '1' : '0.5';
    }
    const studioVal = document.getElementById('agy-conv-width-val');
    if (studioVal) {
      studioVal.textContent = pct + '%';
      if (studioVal.style) studioVal.style.opacity = enabled ? '1' : '0.55';
    }

    const modal = document.querySelector('.settings-modal-container');
    const group = modal ? findNativeConvWidthGroup(modal) : null;
    if (group) syncNativeConvWidthGroupState(group, enabled, lang);

    const row = document.getElementById(NATIVE_CONV_WIDTH_ROW_ID);
    if (!row || typeof row.querySelector !== 'function') return;
    const titleEl = row.querySelector('#agy-native-conv-width-title');
    if (titleEl) {
      const nextTitle = tr('Custom width', 'Chiều rộng tùy chỉnh', lang);
      if (titleEl.textContent !== nextTitle) titleEl.textContent = nextTitle;
    }
    const descEl = row.querySelector('#agy-native-conv-width-desc');
    if (descEl) {
      const nextDesc = tr(
        'Use 30%–100% of the visible panel width. Picking a preset above switches back.',
        'Dùng 30%–100% vùng hiển thị hiện tại. Chọn mức mặc định ở trên để quay lại.',
        lang
      );
      if (descEl.textContent !== nextDesc) descEl.textContent = nextDesc;
    }
    const rangeEl = row.querySelector('#agy-native-conv-width-range');
    if (rangeEl) {
      const nextVal = String(pct);
      if (rangeEl.value !== nextVal) rangeEl.value = nextVal;
      if (rangeEl.style) rangeEl.style.opacity = enabled ? '1' : '0.5';
      if (typeof rangeEl.setAttribute === 'function') {
        rangeEl.setAttribute('aria-label', tr('Custom conversation width percentage', 'Tỷ lệ phần trăm chiều rộng hội thoại', lang));
        rangeEl.setAttribute('aria-valuetext', enabled ? `${pct}%` : tr(`${pct}% (off)`, `${pct}% (đang tắt)`, lang));
      }
    }
    const valEl = row.querySelector('#agy-native-conv-width-val');
    if (valEl) {
      const nextText = pct + '%';
      if (valEl.textContent !== nextText) valEl.textContent = nextText;
      if (valEl.style) {
        valEl.style.opacity = enabled ? '1' : '0.55';
        valEl.style.color = enabled ? 'var(--foreground, #f4f4f5)' : 'var(--muted-foreground, #a1a1aa)';
      }
    }
    const toggleEl = row.querySelector('#agy-native-conv-width-toggle');
    if (toggleEl) {
      if (typeof toggleEl.setAttribute === 'function') {
        toggleEl.setAttribute('aria-checked', enabled ? 'true' : 'false');
      }
      if (toggleEl.style) {
        toggleEl.style.background = enabled ? 'var(--primary, #f92672)' : 'var(--secondary, rgba(255, 255, 255, 0.16))';
        toggleEl.style.borderColor = enabled ? 'transparent' : 'var(--border, rgba(255, 255, 255, 0.14))';
      }
    }
    const thumbEl = row.querySelector('#agy-native-conv-width-thumb');
    if (thumbEl && thumbEl.style) {
      thumbEl.style.transform = enabled ? 'translateX(18px)' : 'translateX(0)';
    }
  }

  function injectNativeConvWidthControl() {
    const modal = document.querySelector('.settings-modal-container');
    if (!modal) return;
    const group = findNativeConvWidthGroup(modal);
    if (!group) return;
    bindNativeConvWidthGroup(group);

    const st = getState();
    const existing = document.getElementById(NATIVE_CONV_WIDTH_ROW_ID);
    if (existing) {
      syncConvWidthControls(st);
      return;
    }

    const hostRow = findNativeConvWidthRow(modal, group);
    if (!hostRow || !hostRow.parentElement) return;

    const row = document.createElement('div');
    row.id = NATIVE_CONV_WIDTH_ROW_ID;
    row.className = 'py-2 px-3 w-full bg-transparent flex justify-between gap-4 items-center flex-wrap';
    row.setAttribute('data-agy-owned', '1');

    const copyCol = document.createElement('div');
    copyCol.className = 'min-w-0 flex-1 flex flex-col gap-0.5';
    const titleEl = document.createElement('div');
    titleEl.id = 'agy-native-conv-width-title';
    titleEl.className = 'text-sm font-medium text-foreground';
    const descEl = document.createElement('div');
    descEl.id = 'agy-native-conv-width-desc';
    descEl.className = 'text-xs text-muted-foreground';
    copyCol.appendChild(titleEl);
    copyCol.appendChild(descEl);

    const controlsCol = document.createElement('div');
    controlsCol.style.cssText = 'display: flex; align-items: center; gap: 10px; flex-shrink: 0;';

    const rangeEl = document.createElement('input');
    rangeEl.id = 'agy-native-conv-width-range';
    rangeEl.type = 'range';
    rangeEl.min = '30';
    rangeEl.max = '100';
    rangeEl.step = '1';
    rangeEl.style.cssText = 'width: 120px; height: 5px; cursor: pointer; accent-color: var(--primary, #f92672); transition: opacity 150ms ease;';
    rangeEl.addEventListener('input', (ev) => {
      const raw = parseInt(ev.target.value, 10);
      const v = Number.isFinite(raw) ? Math.min(100, Math.max(30, raw)) : CONFIG_FIELDS.convWidth[1];
      applyTheme({ convWidthEnabled: true, convWidth: v }, { debounceSave: true });
    });

    const valEl = document.createElement('span');
    valEl.id = 'agy-native-conv-width-val';
    valEl.style.cssText = 'min-width: 38px; text-align: right; font-size: 13px; font-weight: 500; font-variant-numeric: tabular-nums; transition: opacity 150ms ease;';

    const toggleEl = document.createElement('button');
    toggleEl.id = 'agy-native-conv-width-toggle';
    toggleEl.type = 'button';
    toggleEl.setAttribute('role', 'switch');
    toggleEl.setAttribute('aria-labelledby', 'agy-native-conv-width-title');
    toggleEl.style.cssText = 'box-sizing: border-box; position: relative; display: inline-flex; align-items: center; width: 40px; height: 22px; padding: 2px; border-radius: 9999px; border: 1px solid var(--border, rgba(255, 255, 255, 0.14)); cursor: pointer; transition: background-color 150ms ease, border-color 150ms ease; flex-shrink: 0;';
    const thumbEl = document.createElement('span');
    thumbEl.id = 'agy-native-conv-width-thumb';
    thumbEl.style.cssText = 'display: block; width: 16px; height: 16px; border-radius: 9999px; background: #ffffff; box-shadow: 0 1px 2px rgba(0, 0, 0, 0.35); transition: transform 150ms ease; pointer-events: none;';
    toggleEl.appendChild(thumbEl);
    toggleEl.addEventListener('click', () => {
      applyTheme({ convWidthEnabled: !getState().convWidthEnabled });
    });

    controlsCol.appendChild(rangeEl);
    controlsCol.appendChild(valEl);
    controlsCol.appendChild(toggleEl);
    row.appendChild(copyCol);
    row.appendChild(controlsCol);
    hostRow.parentElement.insertBefore(row, hostRow.nextSibling);
    syncConvWidthControls(st);
  }

  function cleanupNativeConvWidthControl() {
    const staleRow = document.getElementById(NATIVE_CONV_WIDTH_ROW_ID);
    if (staleRow) staleRow.remove();
    document.querySelectorAll('[data-agy-conv-width-bound], [data-agy-conv-width-paused]').forEach((group) => {
      syncNativeConvWidthGroupState(group, false);
      if (group.dataset) delete group.dataset.agyConvWidthBound;
    });
  }

  function hookSidebarScroll() {
    if (!window.__AGY_SCROLL_AC__) return;
    const scrollers = document.querySelectorAll('.agy-shell .bg-sidebar .overflow-y-auto');
    scrollers.forEach(sc => {
      if (sc.dataset.agyScrollBound) return;
      sc.dataset.agyScrollBound = '1';
      const sync = () => sc.classList.toggle('agy-scrolled', sc.scrollTop > 2);
      sync();
      sc.addEventListener('scroll', sync, { passive: true, signal: window.__AGY_SCROLL_AC__.signal });
    });
  }

  function syncShellMetrics() {
    const shell = document.querySelector('.agy-shell');
    if (!shell) return;
    const ms = window.__AGY_METRICS_STATE__ || (window.__AGY_METRICS_STATE__ = {
      glassBg: '',
      beforeClip: '',
      holeClip: ''
    });

    const split = shell.querySelector('[data-testid="sidebar-split"]');
    const sidebarPane = split ? split.firstElementChild : null;
    const titleBar = shell.querySelector('.\\@container\\/titlebar');
    const sw = sidebarPane ? Math.round(sidebarPane.getBoundingClientRect().width) : 0;
    const shellRect = shell.getBoundingClientRect();
    const hdrBottom = titleBar ? Math.round(titleBar.getBoundingClientRect().bottom - shellRect.top) : 35;

    const baseLClip = `polygon(0 0, 100% 0, 100% ${hdrBottom}px, ${sw}px ${hdrBottom}px, ${sw}px 100%, 0 100%)`;

    const hasHoleAttr = document.body.getAttribute('data-has-browser-hole') === 'true';
    const holeEl = hasHoleAttr ? shell.querySelector('[data-browser-hole]:not([data-browser-hole="false"])') : null;
    if (holeEl) {
      if (window.__AGY_SHELL_RO__ && window.__AGY_HOLE_EL__ !== holeEl) {
        try { window.__AGY_SHELL_RO__.observe(holeEl); } catch (e) {}
        window.__AGY_HOLE_EL__ = holeEl;
      }
      const hRect = holeEl.getBoundingClientRect();
      if (hRect.width > 1 && hRect.height > 1) {
        const l = Math.max(0, Math.round(hRect.left - shellRect.left));
        const t = Math.max(0, Math.round(hRect.top - shellRect.top));
        const r = Math.max(l, Math.round(hRect.right - shellRect.left));
        const b = Math.max(t, Math.round(hRect.bottom - shellRect.top));
        ms.beforeClip = baseLClip;
        ms.holeClip = `polygon(evenodd, 0 0, 100% 0, 100% 100%, 0 100%, 0 0, ${l}px ${t}px, ${r}px ${t}px, ${r}px ${b}px, ${l}px ${b}px, ${l}px ${t}px)`;
        if (shell.dataset.agyHoleActive !== '1') {
          shell.dataset.agyHoleActive = '1';
        }
        flushMetricsStyle();
        return;
      }
    }
    window.__AGY_HOLE_EL__ = null;
    if (shell.dataset.agyHoleActive) {
      delete shell.dataset.agyHoleActive;
    }
    ms.holeClip = '';
    ms.beforeClip = baseLClip;
    flushMetricsStyle();
  }

  function scheduleMetricsSync() {
    if (removed) return;
    if (window.__AGY_METRICS_RAF__) return;
    window.__AGY_METRICS_RAF__ = requestAnimationFrame(() => {
      window.__AGY_METRICS_RAF__ = 0;
      syncShellMetrics();
    });
  }

  function hookShellMetrics(forceSync = false) {
    const shell = document.querySelector('.agy-shell');
    if (!shell) return;
    let needsSync = forceSync;
    if (!shell.dataset.agyTboMounted) {
      shell.dataset.agyTboMounted = '1';
      // Strip any legacy inline CSS vars left by older versions so .agy-shell never inherits bloat.
      if (shell.dataset.agySideGlass) delete shell.dataset.agySideGlass;
      ['--agy-hole-clip', '--agy-l-glass-bg', '--agy-sidebar-w', '--agy-hdr-h', '--agy-side-l', '--agy-side-t', '--agy-side-r', '--agy-side-b'].forEach((p) => {
        if (shell.style.getPropertyValue(p)) shell.style.removeProperty(p);
      });
      flushMetricsStyle();
      scheduleTitleBarSync();
      needsSync = true;
    }
    if (!window.__AGY_SHELL_RO__ && typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(scheduleMetricsSync);
      ro.observe(shell);
      const sidebarPane = shell.querySelector('[data-testid="sidebar-split"]')?.firstElementChild;
      if (sidebarPane) ro.observe(sidebarPane);
      window.__AGY_SHELL_RO__ = ro;
      needsSync = true;
    }
    if (!needsSync) {
      const hasHoleAttr = document.body.getAttribute('data-has-browser-hole') === 'true';
      const holeEl = hasHoleAttr ? shell.querySelector('[data-browser-hole]:not([data-browser-hole="false"])') : null;
      if (holeEl !== window.__AGY_HOLE_EL__) {
        needsSync = true;
      }
    }
    if (needsSync) {
      syncShellMetrics();
    }
  }

  // ============================================================================
  // Quota HUD (Pure UI/DOM — mirrors Antigravity's Settings -> Models & Usage)
  // Zero undocumented API probing, zero token reading, zero live blur.
  // ============================================================================

  function validateQuotaCache(data) {
    const validLabel = (text) => typeof text === 'string' && text.length <= 512;
    const validEntry = (entry) => entry == null || (
      Number.isInteger(entry.pct) && entry.pct >= 0 && entry.pct <= 100
      && (entry.refreshAt == null || Number.isSafeInteger(entry.refreshAt))
    );
    return data && Number.isSafeInteger(data.syncedAt) && validLabel(data.plan)
      && Array.isArray(data.groups) && data.groups.length > 0 && data.groups.length <= 32
      && data.groups.every((g) => g && validLabel(g.fullLabel)
        && (g.label === undefined || validLabel(g.label)) && validEntry(g.weekly) && validEntry(g.fiveHour));
  }

  function readQuotaCache() {
    try {
      const raw = localStorage.getItem(STORAGE_QUOTA_CACHE);
      if (!raw || raw.length > 32768) return null;
      if (raw !== lastQuotaSource) {
        const parsed = JSON.parse(raw);
        lastQuota = validateQuotaCache(parsed) ? parsed : null;
        lastQuotaSource = raw;
      }
      return lastQuota;
    } catch (e) {
      return null;
    }
  }

  function saveQuotaCache(data) {
    if (!validateQuotaCache(data)) return false;
    try {
      localStorage.setItem(STORAGE_QUOTA_CACHE, JSON.stringify(data));
      if (data.syncedAt >= bootAt) {
        clearStartupQuotaTimer();
        window.__AGY_STARTUP_QUOTA_SYNCED__ = true;
        window.__AGY_STARTUP_QUOTA_ATTEMPTS__ = 0;
      }
      return true;
    } catch (e) {
      return false;
    }
  }

  function parseDurationMs(str) {
    if (!str) return null;
    const s = String(str).toLowerCase();
    if (/less than\s+1\s+min|<\s*1\s*min/i.test(s)) return 30 * 1000;
    let totalMs = 0;
    let matched = false;
    const patterns = [
      [/(\d+)\s*d(?:ays?)?/g, 86400000],
      [/(\d+)\s*h(?:ours?|rs?)?/g, 3600000],
      [/(\d+)\s*m(?:in(?:ute)?s?)?/g, 60000],
      [/(\d+)\s*s(?:ec(?:ond)?s?)?/g, 1000]
    ];
    for (const [re, mult] of patterns) {
      let m;
      while ((m = re.exec(s)) !== null) {
        totalMs += parseInt(m[1], 10) * mult;
        matched = true;
      }
    }
    return matched && totalMs > 0 ? totalMs : null;
  }

  function formatCountdown(refreshAt) {
    if (!refreshAt) return '';
    const diff = refreshAt - Date.now();
    if (diff <= 0) return 'Reset!';
    const mins = Math.ceil(diff / 60000);
    if (mins < 60) return `${mins}m`;
    const hrs = Math.floor(mins / 60);
    const remM = mins % 60;
    if (hrs < 24) return remM > 0 ? `${hrs}h ${String(remM).padStart(2, '0')}m` : `${hrs}h`;
    const days = Math.floor(hrs / 24);
    const remH = hrs % 24;
    return remH > 0 ? `${days}d ${remH}h` : `${days}d`;
  }

  function formatAge(syncedAt, lang) {
    if (!syncedAt) return '';
    const isVi = (lang || getUiLang()) === 'vi';
    const diffSec = Math.max(0, Math.floor((Date.now() - syncedAt) / 1000));
    if (diffSec < 10) return isVi ? 'vừa xong' : 'just now';
    if (diffSec < 60) return isVi ? `${diffSec}s trước` : `${diffSec}s ago`;
    const m = Math.floor(diffSec / 60);
    if (m < 60) return isVi ? `${m}p trước` : `${m}m ago`;
    const h = Math.floor(m / 60);
    return isVi ? `${h}h trước` : `${h}h ago`;
  }

  function formatSyncStamp(syncedAt) {
    if (!syncedAt) return '';
    const d = new Date(syncedAt);
    const pad = (n) => String(n).padStart(2, '0');
    return `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
  }

  function shortGroupMeta(fullLabel) {
    const clean = String(fullLabel || '').trim();
    if (/gemini/i.test(clean)) return { label: 'Gemini', tag: 'G' };
    if (/claude|gpt/i.test(clean)) return { label: 'Claude/GPT', tag: 'C' };
    const stripped = clean.replace(/\s*models?\s*$/i, '').trim() || clean;
    return { label: stripped.slice(0, 14), tag: (stripped[0] || 'M').toUpperCase() };
  }

  function shortPlanBadge(plan) {
    if (!plan) return '';
    if (/ultra/i.test(plan)) return 'Ultra';
    if (/pro/i.test(plan)) return 'Pro';
    if (/free/i.test(plan)) return 'Free';
    return plan.split(/\s+/).slice(-1)[0].slice(0, 8);
  }

  function parseQuotaFromModalText(rawText) {
    if (!rawText || !/(Weekly|Five Hour)\s+Limit\s+Remaining/i.test(rawText)) return null;
    if (rawText.length > 65536) return null;
    const lines = rawText.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
    let plan = '';
    for (const l of lines) {
      const pm = l.match(/^Your plan:\s*(.+)$/i);
      if (pm) {
        plan = pm[1].trim();
        break;
      }
    }

    const groups = [];
    let currentGroup = null;
    const now = Date.now();

    function isLikelyHeading(line) {
      if (!line || line.length > 44) return false;
      if (/^(\d{1,3}|<\s*1)\s*%$/.test(line)) return false;
      if (/^(Weekly|Five Hour)\s+Limit/i.test(line)) return false;
      if (/^You have\b|^When toggled|^Manage your|^Your plan|^Enable AI|^Choose the|^Plans the|^Carries out/i.test(line)) return false;
      if (/^(High|Medium|Low|XHigh|Models|Settings|Plan|Model Credits|Orchestrator Settings)$/i.test(line)) return false;
      return /model/i.test(line);
    }

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      if (isLikelyHeading(line)) {
        const meta = shortGroupMeta(line);
        currentGroup = {
          fullLabel: line,
          label: meta.label,
          tag: meta.tag,
          weekly: null,
          fiveHour: null
        };
        groups.push(currentGroup);
        continue;
      }

      const isWeekly = /^Weekly Limit Remaining$/i.test(line);
      const isFiveHour = /^Five Hour Limit Remaining$/i.test(line);
      if (!isWeekly && !isFiveHour) continue;

      if (!currentGroup) {
        const prev = i > 0 ? lines[i - 1] : 'Models';
        const meta = shortGroupMeta(prev);
        currentGroup = { fullLabel: prev, label: meta.label, tag: meta.tag, weekly: null, fiveHour: null };
        groups.push(currentGroup);
      }

      let pct = null;
      let refreshAt = null;
      let rawRefresh = '';

      for (let j = i + 1; j < Math.min(lines.length, i + 5); j++) {
        const next = lines[j];
        if (isLikelyHeading(next) || /^(Weekly|Five Hour)\s+Limit\s+Remaining$/i.test(next)) break;
        const pctMatch = next.match(/^(?:<\s*)?(\d{1,3})\s*%$/);
        if (pctMatch) {
          pct = next.startsWith('<') ? 0 : Math.min(100, Math.max(0, parseInt(pctMatch[1], 10)));
          continue;
        }
        const refMatch = next.match(/(?:refresh|resets?)\s+in\s+([^.\n]+)/i);
        if (refMatch) {
          rawRefresh = refMatch[1].trim();
          const durMs = parseDurationMs(rawRefresh);
          if (durMs) refreshAt = now + durMs;
        }
      }

      if (pct !== null) {
        const entry = { pct, refreshAt, rawRefresh };
        if (isWeekly) currentGroup.weekly = entry;
        else currentGroup.fiveHour = entry;
      }
    }

    const validGroups = groups.filter(g => g.weekly || g.fiveHour);
    if (validGroups.length === 0) return null;
    return { syncedAt: now, plan, groups: validGroups };
  }

  function collectDomTextLines(root) {
    if (!root) return '';
    const out = [];
    const stack = [root];
    let visited = 0;
    while (stack.length > 0 && visited < 1500) {
      const node = stack.pop();
      visited += 1;
      if (!node) continue;
      const tag = String(node.tagName || '').toUpperCase();
      if (/^(?:SCRIPT|STYLE|SVG|NOSCRIPT|TEMPLATE)$/.test(tag) || node.hidden || (node.getAttribute && node.getAttribute('aria-hidden') === 'true')) {
        continue;
      }
      const children = node.children ? Array.from(node.children) : [];
      if (children.length === 0) {
        const leaf = (node.textContent || '').trim();
        if (leaf) out.push(leaf);
        continue;
      }
      const hasDirectText = node.childNodes
        && Array.from(node.childNodes).some((c) => c && c.nodeType === 3 && (c.nodeValue || '').trim());
      if (hasDirectText) {
        const merged = (node.textContent || '').trim();
        if (merged && merged.length <= 96) out.push(merged);
      }
      for (let i = children.length - 1; i >= 0; i--) {
        stack.push(children[i]);
      }
    }
    return out.join('\n');
  }

  function extractQuotaFromModal(modal) {
    if (!modal) return null;
    const fromLayout = parseQuotaFromModalText(modal.innerText || '');
    if (fromLayout) return fromLayout;
    return parseQuotaFromModalText(collectDomTextLines(modal));
  }

  function applyExternalQuotaCache(data) {
    if (removed || !validateQuotaCache(data)) return false;
    const current = readQuotaCache();
    if (current && current.syncedAt > data.syncedAt) return false;
    if (!saveQuotaCache(data)) return false;
    clearStartupQuotaTimer();
    window.__AGY_STARTUP_QUOTA_SYNCED__ = true;
    window.__AGY_STARTUP_QUOTA_ATTEMPTS__ = 0;
    refreshQuotaWidgets();
    return true;
  }

  function findSidebarSettingsButton() {
    const globalDirect = document.querySelector('[data-testid="settings-button"]');
    if (globalDirect) return globalDirect;
    const sidebar = document.querySelector('[data-testid="sidebar-split"] > :first-child')
      || document.querySelector('aside, [data-sidebar="true"], .bg-sidebar');
    if (!sidebar) return null;
    const direct = sidebar.querySelector ? sidebar.querySelector('[data-testid="settings-button"]') : null;
    if (direct) return direct;
    // Use textContent (zero layout reflow, unlike innerText)
    return sidebar.querySelectorAll
      ? (Array.from(sidebar.querySelectorAll('button, a')).find(
          el => (el.textContent || '').trim() === 'Settings'
        ) || null)
      : null;
  }

  function tryPassiveCaptureQuotaFromModal() {
    if (window.__AGY_QUOTA_SYNCING__) return;
    const modal = document.querySelector('.settings-modal-container');
    if (!modal) return;
    const now = Date.now();
    if (now - (window.__AGY_QUOTA_LAST_PASSIVE__ || 0) < 1800) return;
    const text = modal.innerText || '';
    if (!/Models\s*&\s*Usage/i.test(text) && !/(?:^|[?&])settingsScreen=Models(?:&|$)/i.test(window.location?.search || '')) return;
    const parsed = extractQuotaFromModal(modal);
    if (parsed) {
      window.__AGY_QUOTA_LAST_PASSIVE__ = now;
      saveQuotaCache(parsed);
      refreshQuotaWidgets();
    }
  }

  async function syncQuotaFromSettingsUI(openVisibleOnly = false, { background = false } = {}) {
    if (removed || window.__AGY_QUOTA_SYNCING__ || (background && document.hasFocus())) return false;
    const signal = window.__AGY_SCROLL_AC__.signal;
    const settingsBtn = findSidebarSettingsButton();
    if (!settingsBtn) return background ? 'loading' : false;

    let saved = false;
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    window.__AGY_QUOTA_SYNCING__ = true;
    refreshQuotaWidgets();

    const wasAlreadyOpen = Boolean(document.querySelector('.settings-modal-container'));
    const prevFocus = !openVisibleOnly && !wasAlreadyOpen ? document.activeElement : null;
    let hideStyle = null;
    let hiddenWrapper = null;
    let prevWrapperOpacity = '';
    let prevWrapperPe = '';
    const restore = () => {
      if (hiddenWrapper) {
        hiddenWrapper.style.opacity = prevWrapperOpacity;
        hiddenWrapper.style.pointerEvents = prevWrapperPe;
        hiddenWrapper = null;
      }
      hideStyle?.remove();
    };
    signal.addEventListener('abort', restore, { once: true });

    try {
      if (!openVisibleOnly && !wasAlreadyOpen) {
        hideStyle = document.createElement('style');
        hideStyle.id = 'agy-quota-sync-hide-style';
        hideStyle.textContent = `.settings-modal-container { opacity: 0 !important; pointer-events: none !important; transition: none !important; }`;
        document.head.appendChild(hideStyle);
      }

      if (!wasAlreadyOpen) {
        settingsBtn.click();
      }

      let modal = null;
      for (let i = 0; i < 25; i++) {
        modal = document.querySelector('.settings-modal-container');
        if (modal) break;
        await sleep(50);
        if (signal.aborted) return false;
      }
      if (!modal) return false;

      if (!openVisibleOnly && !wasAlreadyOpen && modal.parentElement && modal.parentElement !== document.body) {
        hiddenWrapper = modal.parentElement;
        prevWrapperOpacity = hiddenWrapper.style.opacity;
        prevWrapperPe = hiddenWrapper.style.pointerEvents;
        hiddenWrapper.style.opacity = '0';
        hiddenWrapper.style.pointerEvents = 'none';
      }

      let clickedModels = false;
      const tryClickModelsTab = (curModal) => {
        if (clickedModels || !curModal) return clickedModels;
        const modelsTab = Array.from(curModal.querySelectorAll('button, [role="tab"], a'))
          .find(b => /^Models$/i.test((b.textContent || b.innerText || '').trim()));
        if (modelsTab) {
          modelsTab.click();
          clickedModels = true;
        }
        return clickedModels;
      };

      tryClickModelsTab(modal);

      if (openVisibleOnly) {
        for (let i = 0; !clickedModels && i < 20; i++) {
          await sleep(50);
          if (signal.aborted) return false;
          const curModal = document.querySelector('.settings-modal-container');
          if (!curModal || tryClickModelsTab(curModal)) break;
        }
        return false;
      }

      let captured = null;
      const maxPolls = background ? 60 : 40;
      for (let i = 0; i < maxPolls; i++) {
        await sleep(75);
        if (signal.aborted) return false;
        const curModal = document.querySelector('.settings-modal-container');
        if (!curModal) break;
        tryClickModelsTab(curModal);
        captured = extractQuotaFromModal(curModal);
        if (captured) break;
      }

      if (captured) {
        saved = saveQuotaCache(captured);
      }

      if (!wasAlreadyOpen) {
        const curModal = document.querySelector('.settings-modal-container');
        if (curModal) {
          const closeBtn = Array.from(curModal.querySelectorAll('button')).find(
            b => /^close$/i.test((b.getAttribute('aria-label') || '').trim())
          );
          if (closeBtn) closeBtn.click();
          for (let w = 0; w < 12; w++) {
            await sleep(50);
            if (signal.aborted) return false;
            if (!document.querySelector('.settings-modal-container')) break;
            if (w === 3) {
              const esc = new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', keyCode: 27, bubbles: true, cancelable: true });
              document.dispatchEvent(esc);
              window.dispatchEvent(esc);
            }
          }
        }
      }
    } catch (e) {
    } finally {
      signal.removeEventListener('abort', restore);
      restore();
      if (prevFocus && prevFocus !== document.body && prevFocus.isConnected && typeof prevFocus.focus === 'function') {
        try { prevFocus.focus({ preventScroll: true }); } catch (e) {}
      }
      if (!signal.aborted) {
        window.__AGY_QUOTA_SYNCING__ = false;
        refreshQuotaWidgets();
      }
    }
    return saved;
  }

  function getGeminiGroup(cache) {
    if (!cache || !Array.isArray(cache.groups) || cache.groups.length === 0) return null;
    return cache.groups.find(g => /gemini/i.test(g.fullLabel || g.label || '')) || null;
  }

  function getAnimeHudMotif(themeName) {
    const name = String(themeName || '');
    if (/itachi/i.test(name)) {
      return {
        id: 'itachi',
        sym1: '✦',
        sym2: '◈',
        pillSep: '✦',
        label5h: '5-HOUR CHAKRA',
        label1w: '1-WEEK MANGEKYOU',
        shortName: name.replace(/^Itachi\s+/i, 'Itachi · ')
      };
    }
    if (/kakashi/i.test(name)) {
      return {
        id: /kamui/i.test(name) ? 'kakashi-kamui' : 'kakashi',
        sym1: '⚡',
        sym2: '◈',
        pillSep: '⚡',
        label5h: '5-HOUR CHIDORI',
        label1w: '1-WEEK KAMUI',
        shortName: name.replace(/^Kakashi\s+/i, 'Kakashi · ')
      };
    }
    if (/your\s*name|kimi\s*no\s*na/i.test(name)) {
      const isComet = /comet|tiamat|horizon|itomori/i.test(name);
      return {
        id: isComet ? 'your-name-comet' : 'your-name-musubi',
        sym1: isComet ? '☄' : '✦',
        sym2: '◈',
        pillSep: '✦',
        label5h: isComet ? '5-HOUR TIAMAT' : '5-HOUR MUSUBI',
        label1w: isComet ? '1-WEEK STARFALL' : '1-WEEK KATAWARE',
        shortName: name.replace(/^Your Name\s+/i, 'Kimi · ')
      };
    }
    return {
      id: 'celestial',
      sym1: '✦',
      sym2: '◈',
      pillSep: '◆',
      label5h: '5-HOUR ENERGY',
      label1w: '1-WEEK STARLIGHT',
      shortName: name || 'Cosmic'
    };
  }

  function animeBarPalette(pct, isLight, mainTheme, slot = '5h') {
    const pCol = mainTheme.primary || '#38bdf8';
    const sCol = mainTheme.secondary || pCol;
    if (pct >= 45) {
      if (isLight) {
        return slot === '1w'
          ? { text: '#0f766e', grad: `linear-gradient(90deg, ${sCol} 0%, ${pCol} 100%)`, tip: '#ecfdf5', glow: 'rgba(13, 148, 136, 0.36)' }
          : { text: '#047857', grad: `linear-gradient(90deg, ${pCol} 0%, ${sCol} 100%)`, tip: '#ecfdf5', glow: 'rgba(16, 185, 129, 0.38)' };
      }
      return slot === '1w'
        ? { text: sCol, grad: `linear-gradient(90deg, ${sCol} 0%, ${pCol} 100%)`, tip: '#ffffff', glow: mainTheme.secondaryGlow || mainTheme.glow || 'rgba(56, 189, 248, 0.45)' }
        : { text: pCol, grad: `linear-gradient(90deg, ${pCol} 0%, ${sCol} 100%)`, tip: '#ffffff', glow: mainTheme.glow || 'rgba(251, 191, 36, 0.45)' };
    }
    if (pct >= 20) {
      return isLight
        ? { text: '#b45309', grad: 'linear-gradient(90deg, #f59e0b 0%, #fbbf24 100%)', tip: '#fffbeb', glow: 'rgba(245, 158, 11, 0.40)' }
        : { text: '#fcd34d', grad: 'linear-gradient(90deg, #f59e0b 0%, #fbbf24 55%, #fde68a 100%)', tip: '#ffffff', glow: 'rgba(251, 191, 36, 0.50)' };
    }
    return isLight
      ? { text: '#be123c', grad: 'linear-gradient(90deg, #ef4444 0%, #ec4899 100%)', tip: '#fff1f2', glow: 'rgba(239, 68, 68, 0.40)' }
      : { text: '#fda4af', grad: 'linear-gradient(90deg, #ef4444 0%, #f43f5e 55%, #fb7185 100%)', tip: '#ffffff', glow: 'rgba(244, 63, 94, 0.55)' };
  }

  function animeHudEmblemSvg(motifId, primary, secondary, size = 14) {
    if (motifId === 'itachi' || motifId === 'kakashi-kamui') {
      // Mangekyou Sharingan / Kamui crimson pinwheel emblem
      return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" style="flex-shrink:0;">
        <circle cx="12" cy="12" r="10.2" fill="#180408" stroke="${primary}" stroke-width="1.6"/>
        <circle cx="12" cy="12" r="8.2" fill="#dc2626"/>
        <path d="M12 4 C15.8 6.4, 16.0 10.2, 12 12 C9.4 9.0, 9.6 5.6, 12 4 Z" fill="#09090b"/>
        <path d="M18.9 16 C15.1 17.6, 12.0 16.2, 12 12 C15.7 11.6, 18.2 13.2, 18.9 16 Z" fill="#09090b"/>
        <path d="M5.1 16 C5.8 13.2, 8.3 11.6, 12 12 C12.0 16.2, 8.9 17.6, 5.1 16 Z" fill="#09090b"/>
        <circle cx="12" cy="12" r="2.2" fill="${primary}" stroke="#09090b" stroke-width="0.9"/>
        <circle cx="12" cy="12" r="0.85" fill="#fef2f2"/>
      </svg>`;
    }
    if (motifId === 'kakashi') {
      // Electric Chidori lightning crest
      return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" style="flex-shrink:0;">
        <circle cx="12" cy="12" r="10" fill="${primary}" opacity="0.16"/>
        <polygon points="13.8 2 4.6 13.2 11.4 13.2 10.2 22 19.4 10.8 12.6 10.8 13.8 2" fill="${primary}" stroke="#ffffff" stroke-width="0.9" stroke-linejoin="round"/>
        <path d="M19.5 3.5 L20.2 5.2 L21.9 5.9 L20.2 6.6 L19.5 8.3 L18.8 6.6 L17.1 5.9 L18.8 5.2 Z" fill="${secondary || '#ffffff'}" opacity="0.95"/>
      </svg>`;
    }
    if (motifId === 'your-name-musubi') {
      return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" style="flex-shrink:0;">
        <circle cx="12" cy="12" r="10.2" fill="#14102b" stroke="${primary}" stroke-width="1.5"/>
        <path d="M12 12 C7.2 6.8, 3.6 9.2, 5.8 12.6 C7.6 15.2, 10.4 13.8, 12 12 Z" fill="#e11d48" stroke="#fda4af" stroke-width="0.6"/>
        <path d="M12 12 C16.8 6.8, 20.4 9.2, 18.2 12.6 C16.4 15.2, 13.6 13.8, 12 12 Z" fill="#e11d48" stroke="#fda4af" stroke-width="0.6"/>
        <path d="M11 13 L8.2 18.4 M13 13 L15.8 18.4" stroke="${primary}" stroke-width="1.4" stroke-linecap="round"/>
        <path d="M12 7.2 L13.1 10.9 L16.8 12 L13.1 13.1 L12 16.8 L10.9 13.1 L7.2 12 L10.9 10.9 Z" fill="${secondary || '#fbbf24'}"/>
        <circle cx="12" cy="12" r="1.2" fill="#ffffff"/>
      </svg>`;
    }
    if (motifId === 'your-name-comet') {
      return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" style="flex-shrink:0;">
        <circle cx="12" cy="12" r="10.2" fill="#08132c" stroke="${primary}" stroke-width="1.45"/>
        <path d="M20.5 4.8 Q12.8 8.2 7.5 16.2" stroke="${primary}" stroke-width="1.8" stroke-linecap="round"/>
        <path d="M20.2 8.2 Q14.4 11.2 11.4 17.5" stroke="${secondary || '#e879f9'}" stroke-width="1.2" stroke-linecap="round"/>
        <path d="M7.5 12.4 L8.5 15.2 L11.3 16.2 L8.5 17.2 L7.5 20 L6.5 17.2 L3.7 16.2 L6.5 15.2 Z" fill="#f0f9ff"/>
        <circle cx="11.4" cy="17.5" r="1.55" fill="${secondary || '#fb7185'}"/>
      </svg>`;
    }
    // Celestial 4-point starlight emblem (Pure-CSS presets)
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" style="flex-shrink:0;">
      <path d="M12 1.8 L14.5 9.5 L22.2 12 L14.5 14.5 L12 22.2 L9.5 14.5 L1.8 12 L9.5 9.5 Z" fill="${primary}" opacity="0.96"/>
      <path d="M12 5.2 L13.4 10.6 L18.8 12 L13.4 13.4 L12 18.8 L10.6 13.4 L5.2 12 L10.6 10.6 Z" fill="#ffffff" opacity="0.82"/>
      <path d="M19.2 3.2 L19.8 5.0 L21.6 5.6 L19.8 6.2 L19.2 8.0 L18.6 6.2 L16.8 5.6 L18.6 5.0 Z" fill="${secondary || primary}" opacity="0.95"/>
    </svg>`;
  }

  function animeCornerOrnament(motifId, primary, secondary) {
    if (motifId === 'itachi') {
      // Blood Moon crescent + Uchiha crimson corners + drifting crow feathers
      return `
        <svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 24 24" fill="none" style="position:absolute;top:2px;left:2px;pointer-events:none;opacity:0.74;">
          <path d="M2 14 L2 5 Q2 2 5 2 L14 2" stroke="${primary}" stroke-width="1.45" stroke-linecap="round"/>
          <circle cx="6.2" cy="6.2" r="1.9" fill="${primary}"/>
          <circle cx="6.2" cy="6.2" r="0.7" fill="#09090b"/>
        </svg>
        <svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 24 24" fill="none" style="position:absolute;bottom:2px;right:2px;transform:rotate(180deg);pointer-events:none;opacity:0.58;">
          <path d="M2 14 L2 5 Q2 2 5 2 L14 2" stroke="${secondary || primary}" stroke-width="1.3" stroke-linecap="round"/>
          <circle cx="6" cy="6" r="1.3" fill="${primary}"/>
        </svg>
        <svg xmlns="http://www.w3.org/2000/svg" width="126" height="78" viewBox="0 0 126 78" fill="none" style="position:absolute;top:-6px;right:-6px;pointer-events:none;opacity:0.22;">
          <circle cx="96" cy="24" r="22" fill="${primary}" opacity="0.28"/>
          <circle cx="96" cy="24" r="22" stroke="${primary}" stroke-width="0.9" opacity="0.65"/>
          <path d="M50 20 C58 14, 68 15, 75 21 C67 23, 58 23, 50 20 Z" fill="${primary}"/>
          <path d="M74 44 C82 39, 91 40, 97 45 C89 47, 81 47, 74 44 Z" fill="${secondary || primary}"/>
          <path d="M100 54 C106 50, 113 51, 118 55 C112 57, 106 57, 100 54 Z" fill="${primary}" opacity="0.85"/>
          <path d="M36 52 C42 48, 49 49, 54 53 C48 54, 42 54, 36 52 Z" fill="${secondary || primary}" opacity="0.7"/>
        </svg>
      `;
    }
    if (motifId === 'kakashi' || motifId === 'kakashi-kamui') {
      // Chidori lightning corners + crackling electric arc watermark
      return `
        <svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 24 24" fill="none" style="position:absolute;top:2px;left:2px;pointer-events:none;opacity:0.74;">
          <path d="M2 14 L2 5 Q2 2 5 2 L14 2" stroke="${primary}" stroke-width="1.4" stroke-linecap="round"/>
          <polyline points="5,11 8,7.5 6.8,6.5 11,4" stroke="${secondary || '#ffffff'}" stroke-width="1.1" stroke-linecap="round" stroke-linejoin="round"/>
        </svg>
        <svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 24 24" fill="none" style="position:absolute;bottom:2px;right:2px;transform:rotate(180deg);pointer-events:none;opacity:0.58;">
          <path d="M2 14 L2 5 Q2 2 5 2 L14 2" stroke="${secondary || primary}" stroke-width="1.25" stroke-linecap="round"/>
          <circle cx="5.8" cy="5.8" r="1.2" fill="${primary}"/>
        </svg>
        <svg xmlns="http://www.w3.org/2000/svg" width="124" height="76" viewBox="0 0 124 76" fill="none" style="position:absolute;top:-4px;right:-4px;pointer-events:none;opacity:0.22;">
          <polyline points="26,64 46,48 54,53 76,30 85,35 114,10" stroke="${primary}" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round"/>
          <polyline points="48,68 68,51 74,55 98,36 118,28" stroke="${secondary || primary}" stroke-width="0.95" stroke-linecap="round" stroke-linejoin="round"/>
          <path d="M96 14 L97.6 18 L101.6 19.6 L97.6 21.2 L96 25.2 L94.4 21.2 L90.4 19.6 L94.4 18 Z" fill="${primary}"/>
          <path d="M62 28 L63.2 31 L66.2 32.2 L63.2 33.4 L62 36.4 L60.8 33.4 L57.8 32.2 L60.8 31 Z" fill="${secondary || primary}"/>
        </svg>
      `;
    }
    if (motifId === 'your-name-musubi' || motifId === 'your-name-comet') {
      return `
        <svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 24 24" fill="none" style="position:absolute;top:2px;left:2px;pointer-events:none;opacity:0.76;">
          <path d="M2 14 L2 5 Q2 2 5 2 L14 2" stroke="${primary}" stroke-width="1.45" stroke-linecap="round"/>
          <path d="M5 10 Q5.5 5.5 10 5" stroke="${secondary || '#38bdf8'}" stroke-width="1.0" stroke-linecap="round"/>
          <path d="M6.5 4.2 L7.1 5.7 L8.6 6.3 L7.1 6.9 L6.5 8.4 L5.9 6.9 L4.4 6.3 L5.9 5.7 Z" fill="${secondary || primary}"/>
        </svg>
        <svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 24 24" fill="none" style="position:absolute;bottom:2px;right:2px;transform:rotate(180deg);pointer-events:none;opacity:0.60;">
          <path d="M2 14 L2 5 Q2 2 5 2 L14 2" stroke="${secondary || primary}" stroke-width="1.3" stroke-linecap="round"/>
          <circle cx="5.8" cy="5.8" r="1.3" fill="${primary}"/>
        </svg>
        <svg xmlns="http://www.w3.org/2000/svg" width="128" height="78" viewBox="0 0 128 78" fill="none" style="position:absolute;top:-6px;right:-6px;pointer-events:none;opacity:0.24;">
          <path d="M124 8 Q78 18 36 58" stroke="${primary}" stroke-width="1.6" stroke-linecap="round"/>
          <path d="M126 18 Q86 28 56 62" stroke="${secondary || '#f43f5e'}" stroke-width="1.1" stroke-linecap="round"/>
          <path d="M44 46 C62 34, 82 48, 106 30" stroke="#e11d48" stroke-width="0.95" stroke-dasharray="3 2.5" opacity="0.85"/>
          <path d="M36 52 L37.6 56.2 L41.8 57.8 L37.6 59.4 L36 63.6 L34.4 59.4 L30.2 57.8 L34.4 56.2 Z" fill="${primary}"/>
          <circle cx="56" cy="62" r="2.1" fill="${secondary || '#fb7185'}"/>
          <circle cx="92" cy="18" r="1.3" fill="${primary}"/>
          <circle cx="74" cy="26" r="1.1" fill="${secondary || primary}"/>
        </svg>
      `;
    }
    return `
      <svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 24 24" fill="none" style="position:absolute;top:2px;left:2px;pointer-events:none;opacity:0.68;">
        <path d="M2 13 L2 5 Q2 2 5 2 L13 2" stroke="${primary}" stroke-width="1.35" stroke-linecap="round"/>
        <path d="M5.5 3.6 L6.1 5.1 L7.6 5.7 L6.1 6.3 L5.5 7.8 L4.9 6.3 L3.4 5.7 L4.9 5.1 Z" fill="${secondary || primary}"/>
      </svg>
      <svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 24 24" fill="none" style="position:absolute;bottom:2px;right:2px;transform:rotate(180deg);pointer-events:none;opacity:0.55;">
        <path d="M2 13 L2 5 Q2 2 5 2 L13 2" stroke="${secondary || primary}" stroke-width="1.25" stroke-linecap="round"/>
        <circle cx="5.5" cy="5.5" r="1.2" fill="${primary}"/>
      </svg>
      <svg xmlns="http://www.w3.org/2000/svg" width="118" height="72" viewBox="0 0 118 72" fill="none" style="position:absolute;top:-6px;right:-6px;pointer-events:none;opacity:0.18;">
        <path d="M18 66 Q62 18 116 14" stroke="${primary}" stroke-width="0.9" stroke-dasharray="2 3"/>
        <path d="M36 70 Q76 30 116 28" stroke="${secondary || primary}" stroke-width="0.7"/>
        <path d="M90 16 L91.8 20.6 L96.4 22.4 L91.8 24.2 L90 28.8 L88.2 24.2 L83.6 22.4 L88.2 20.6 Z" fill="${primary}"/>
        <path d="M62 34 L63.1 36.8 L65.9 37.9 L63.1 39.0 L62 41.8 L60.9 39.0 L58.1 37.9 L60.9 36.8 Z" fill="${secondary || primary}"/>
        <circle cx="104" cy="36" r="1.3" fill="${primary}"/>
        <circle cx="76" cy="14" r="1" fill="${secondary || primary}"/>
      </svg>
    `;
  }

  function renderAnimeGaugeBar(pct, heightPx, isLight, mainTheme, slot = '5h') {
    const p = Math.min(100, Math.max(0, Number(pct) || 0));
    const pal = animeBarPalette(p, isLight, mainTheme, slot);
    const trackBg = isLight ? 'rgba(15, 23, 42, 0.10)' : 'rgba(255, 255, 255, 0.08)';
    const tickCol = isLight ? 'rgba(255, 255, 255, 0.72)' : 'rgba(5, 9, 20, 0.62)';
    return `
      <div style="position:relative;height:${heightPx}px;border-radius:999px;background:${trackBg};overflow:hidden;border:0.5px solid ${isLight ? 'rgba(15,23,42,0.10)' : 'rgba(255,255,255,0.12)'};box-shadow:inset 0 1px 2px rgba(0,0,0,${isLight ? '0.08' : '0.38'});">
        <div style="position:relative;height:100%;width:${p}%;background:${pal.grad};border-radius:999px;box-shadow:0 0 8px ${pal.glow};transition:width 0.3s ease;">
          <span style="position:absolute;inset:0;background:linear-gradient(180deg, rgba(255,255,255,0.44) 0%, rgba(255,255,255,0.0) 58%);border-radius:999px;pointer-events:none;"></span>
          ${p >= 6 ? `<span style="position:absolute;right:1px;top:50%;transform:translateY(-50%);width:${Math.max(3.5, heightPx - 1.5)}px;height:${Math.max(3.5, heightPx - 1.5)}px;border-radius:999px;background:${pal.tip};box-shadow:0 0 6px ${pal.glow};"></span>` : ''}
        </div>
        <span style="position:absolute;left:25%;top:0;bottom:0;width:1px;background:${tickCol};pointer-events:none;"></span>
        <span style="position:absolute;left:50%;top:0;bottom:0;width:1px;background:${tickCol};pointer-events:none;"></span>
        <span style="position:absolute;left:75%;top:0;bottom:0;width:1px;background:${tickCol};pointer-events:none;"></span>
      </div>
    `;
  }

  function renderQuotaPopover(anchorEl) {
    let pop = document.getElementById('agy-quota-popover');
    if (pop && pop.style.display !== 'none') {
      pop.style.display = 'none';
      return;
    }
    if (!pop) {
      pop = document.createElement('div');
      pop.id = 'agy-quota-popover';
      pop.style.cssText = 'position: fixed; z-index: 99998; width: 296px; font-family: system-ui, -apple-system, sans-serif;';
      document.body.appendChild(pop);

      const onDocClick = (ev) => {
        const pill = document.getElementById('agy-quota-titlebar-pill');
        if (pop.style.display === 'none') return;
        if (pop.contains(ev.target) || (pill && pill.contains(ev.target))) return;
        pop.style.display = 'none';
      };
      const onKey = (ev) => {
        if (ev.key === 'Escape' && pop.style.display !== 'none') pop.style.display = 'none';
      };
      document.addEventListener('mousedown', onDocClick, window.__AGY_SCROLL_AC__ ? { signal: window.__AGY_SCROLL_AC__.signal } : undefined);
      window.addEventListener('keydown', onKey, window.__AGY_SCROLL_AC__ ? { signal: window.__AGY_SCROLL_AC__.signal } : undefined);
    }

    updateQuotaPopoverContent(pop);
    pop.style.display = 'block';
    const rect = anchorEl.getBoundingClientRect();
    const top = Math.min(window.innerHeight - 255, Math.round(rect.bottom + 6));
    const left = Math.max(12, Math.min(window.innerWidth - 308, Math.round(rect.right - 296)));
    pop.style.top = top + 'px';
    pop.style.left = left + 'px';
  }

  function updateQuotaPopoverContent(pop) {
    if (!pop) return;
    const st = getState();
    const lang = getUiLang(st);
    const t = (en, vi) => tr(en, vi, lang);
    const mainTheme = THEMES[st.themeName] || THEMES[DEFAULT_THEME_KEY] || {};
    const motif = getAnimeHudMotif(st.themeName);
    const isLight = Boolean(mainTheme.isLight);
    const titleCol = isLight ? '#0f172a' : '#f8fafc';
    const labelCol = isLight ? '#1e293b' : '#e4e4e7';
    const mutedCol = isLight ? '#64748b' : '#94a3b8';
    const panelBg = isLight ? 'rgba(15, 23, 42, 0.04)' : 'rgba(255, 255, 255, 0.04)';
    const panelBorder = isLight ? 'rgba(15, 23, 42, 0.10)' : 'rgba(255, 255, 255, 0.09)';
    const cache = readQuotaCache();
    const gem = getGeminiGroup(cache);
    const syncing = Boolean(window.__AGY_QUOTA_SYNCING__);
    const badge = cache && cache.plan ? shortPlanBadge(cache.plan) : '';

    let gaugesHtml = '';
    if (!gem) {
      gaugesHtml = `
        <div style="padding:16px 8px;text-align:center;font-size:12px;color:${mutedCol};line-height:1.5;">
          ${t(`Gemini quota not synced yet ${motif.sym1}<br/>Click <strong style="color:${mainTheme.primary};">Sync now</strong> to fetch 5h &amp; 1w limits.`, `Chưa đồng bộ Gemini Quota ${motif.sym1}<br/>Bấm <strong style="color:${mainTheme.primary};">Sync ngay</strong> để lấy hạn mức 5h &amp; 1 tuần.`)}
        </div>
      `;
    } else {
      const blocks = [];
      if (gem.fiveHour) {
        const pal = animeBarPalette(gem.fiveHour.pct, isLight, mainTheme, '5h');
        const cd = formatCountdown(gem.fiveHour.refreshAt);
        blocks.push(`
          <div style="padding:9px 11px;border-radius:10px;background:${panelBg};border:1px solid ${panelBorder};margin-top:9px;">
            <div style="display:flex;justify-content:space-between;align-items:baseline;margin-bottom:6px;">
              <span style="font-size:11px;font-weight:700;letter-spacing:0.45px;color:${labelCol};">
                <span style="color:${mainTheme.primary};">${motif.sym1}</span> ${motif.label5h}
              </span>
              <span style="display:flex;align-items:baseline;gap:6px;">
                ${cd ? `<span style="font-size:10.5px;color:${mutedCol};">↻ ${cd}</span>` : ''}
                <strong style="font-size:14.5px;color:${pal.text};font-variant-numeric:tabular-nums;">${gem.fiveHour.pct}%</strong>
              </span>
            </div>
            ${renderAnimeGaugeBar(gem.fiveHour.pct, 7.5, isLight, mainTheme, '5h')}
          </div>
        `);
      }
      if (gem.weekly) {
        const pal = animeBarPalette(gem.weekly.pct, isLight, mainTheme, '1w');
        const cd = formatCountdown(gem.weekly.refreshAt);
        blocks.push(`
          <div style="padding:9px 11px;border-radius:10px;background:${panelBg};border:1px solid ${panelBorder};margin-top:8px;">
            <div style="display:flex;justify-content:space-between;align-items:baseline;margin-bottom:6px;">
              <span style="font-size:11px;font-weight:700;letter-spacing:0.45px;color:${labelCol};">
                <span style="color:${mainTheme.secondary || mainTheme.primary};">${motif.sym2}</span> ${motif.label1w}
              </span>
              <span style="display:flex;align-items:baseline;gap:6px;">
                ${cd ? `<span style="font-size:10.5px;color:${mutedCol};">↻ ${cd}</span>` : ''}
                <strong style="font-size:14.5px;color:${pal.text};font-variant-numeric:tabular-nums;">${gem.weekly.pct}%</strong>
              </span>
            </div>
            ${renderAnimeGaugeBar(gem.weekly.pct, 7.5, isLight, mainTheme, '1w')}
          </div>
        `);
      }
      gaugesHtml = blocks.join('');
    }

    pop.innerHTML = `
      <div id="agy-quota-popover-inner">
        ${animeCornerOrnament(motif.id, mainTheme.primary, mainTheme.secondary)}
        <div style="position:relative;z-index:1;">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;padding-left:2px;">
            <div style="display:flex;align-items:center;gap:6px;">
              ${animeHudEmblemSvg(motif.id, mainTheme.primary, mainTheme.secondary, 16)}
              <span style="font-size:12.5px;font-weight:750;letter-spacing:0.8px;color:${titleCol};">GEMINI QUOTA</span>
              ${badge ? `<span style="font-size:9.5px;padding:1px 6px;border-radius:999px;background:${mainTheme.glow};color:${mainTheme.primary};border:1px solid ${mainTheme.borderColor};font-weight:700;letter-spacing:0.4px;">${motif.sym1} ${escapeHtml(badge.toUpperCase())}</span>` : ''}
            </div>
            <span style="font-size:10px;color:${mutedCol};font-variant-numeric:tabular-nums;">${cache ? `${formatAge(cache.syncedAt)} · ${formatSyncStamp(cache.syncedAt)}` : ''}</span>
          </div>
          <div style="display:flex;justify-content:space-between;align-items:center;margin-top:4px;font-size:10px;color:${mutedCol};padding-left:2px;">
            <span>Theme: <strong style="color:${mainTheme.primary};font-weight:650;">${escapeHtml(st.themeName)}</strong></span>
            <span>${st.autoRotate && st.autoRotateMin > 0 ? `Auto ${st.autoRotateMin}${t('m', 'p')}${window.__AGY_ROTATE_NEXT_AT__ ? ' · ' + Math.max(1, Math.ceil((window.__AGY_ROTATE_NEXT_AT__ - Date.now()) / 60000)) + t('m', 'p') : ''}` : t('Static', 'Cố định')}</span>
          </div>
          <div style="height:1px;margin-top:6px;background:linear-gradient(90deg, ${mainTheme.borderColor} 0%, transparent 100%);"></div>
          ${gaugesHtml}
          <div style="display:flex;justify-content:space-between;align-items:center;gap:7px;margin-top:11px;padding-top:9px;border-top:1px solid ${panelBorder};">
            <button id="agy-quota-pop-sync" type="button" style="flex:1;display:inline-flex;align-items:center;justify-content:center;gap:5px;padding:6px 9px;border-radius:8px;background:${mainTheme.glow};border:1px solid ${mainTheme.borderColor};color:${mainTheme.primary};font-size:11.5px;font-weight:650;cursor:pointer;">
              <span class="${syncing ? 'agy-quota-spinning' : ''}" style="display:inline-flex;">${REFRESH_ICON_SVG}</span>
              <span>${syncing ? t('Syncing...', 'Đang đồng bộ...') : t('Sync now', 'Sync ngay')}</span>
            </button>
            <button id="agy-quota-pop-next" type="button" title="${t('Switch to next wallpaper & theme', 'Đổi wallpaper + theme tiếp theo')}" style="padding:6px 9px;border-radius:8px;background:${panelBg};border:1px solid ${panelBorder};color:${labelCol};font-size:11.5px;cursor:pointer;display:inline-flex;align-items:center;gap:3px;">
              ${NEXT_WP_ICON_SVG}
            </button>
            <button id="agy-quota-pop-open" type="button" style="padding:6px 9px;border-radius:8px;background:${panelBg};border:1px solid ${panelBorder};color:${labelCol};font-size:11.5px;cursor:pointer;">
              Models ↗
            </button>
          </div>
        </div>
      </div>
    `;

    const syncBtn = pop.querySelector('#agy-quota-pop-sync');
    if (syncBtn) {
      syncBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        syncQuotaFromSettingsUI(false);
      });
    }
    const nextBtn = pop.querySelector('#agy-quota-pop-next');
    if (nextBtn) {
      nextBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        rotateToNextWallpaper(true);
      });
    }
    const openBtn = pop.querySelector('#agy-quota-pop-open');
    if (openBtn) {
      openBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        pop.style.display = 'none';
        syncQuotaFromSettingsUI(true);
      });
    }
  }

  function isHorizontalFlexContainer(el) {
    if (!el) return false;
    try {
      const getCS = typeof getComputedStyle === 'function'
        ? getComputedStyle
        : (typeof window !== 'undefined' && typeof window.getComputedStyle === 'function' ? window.getComputedStyle : null);
      const cs = getCS ? getCS(el) : null;
      if (
        cs &&
        (cs.display === 'flex' || cs.display === 'inline-flex') &&
        cs.flexDirection !== 'column' &&
        cs.flexDirection !== 'column-reverse'
      ) {
        return true;
      }
    } catch {}
    if (typeof el.className === 'string') {
      const tokens = el.className.trim().split(/\s+/);
      if (
        (tokens.includes('flex') || tokens.includes('inline-flex')) &&
        !tokens.includes('flex-col') &&
        !tokens.includes('flex-col-reverse')
      ) {
        return true;
      }
    }
    return false;
  }

  function resolveSidebarQuotaAnchor(settingsBtn) {
    if (!settingsBtn || !settingsBtn.parentElement) return null;
    let beforeNode = settingsBtn;
    let container = settingsBtn.parentElement;
    for (let depth = 0; depth < 2; depth++) {
      if (
        !isHorizontalFlexContainer(container) ||
        !container.parentElement ||
        typeof container.parentElement.insertBefore !== 'function' ||
        container.parentElement === document.body ||
        container.parentElement === document.documentElement
      ) {
        break;
      }
      beforeNode = container;
      container = container.parentElement;
    }
    return { container, beforeNode };
  }

  function injectOrUpdateSidebarQuotaCard() {
    const st = getState();
    const existing = document.getElementById('agy-quota-sidebar-card');
    if (!st.showQuotaSidebar) {
      if (existing) existing.remove();
      return;
    }

    const settingsBtn = findSidebarSettingsButton();
    const anchor = resolveSidebarQuotaAnchor(settingsBtn);
    if (!anchor) return;

    let card = existing;
    if (!card || card.parentElement !== anchor.container) {
      if (card) card.remove();
      card = document.createElement('div');
      card.id = 'agy-quota-sidebar-card';
      card.style.cssText = 'font-family: system-ui, -apple-system, sans-serif; user-select: none;';
      anchor.container.insertBefore(card, anchor.beforeNode);
    }

    const lang = getUiLang(st);
    const t = (en, vi) => tr(en, vi, lang);
    const mainTheme = THEMES[st.themeName] || THEMES[DEFAULT_THEME_KEY] || {};
    const motif = getAnimeHudMotif(st.themeName);
    const isLight = Boolean(mainTheme.isLight);
    const mutedCol = isLight ? '#475569' : '#94a3b8';
    const cache = readQuotaCache();
    const gem = getGeminiGroup(cache);
    const syncing = Boolean(window.__AGY_QUOTA_SYNCING__);
    const badge = cache && cache.plan ? shortPlanBadge(cache.plan) : '';
    const renderKey = `anime-v4|${lang}|${st.themeName}|${isLight}|${syncing}|${cache ? cache.syncedAt : 0}|${Math.floor(Date.now() / 30000)}`;
    if (card.dataset.agyRenderKey === renderKey) return;
    card.dataset.agyRenderKey = renderKey;

    let bodyHtml = '';
    if (!gem) {
      bodyHtml = `
        <button id="agy-quota-sb-init" type="button" style="width:100%;margin-top:7px;padding:6px 8px;border-radius:8px;background:${mainTheme.glow};border:1px solid ${mainTheme.borderColor};color:${mainTheme.primary};font-size:11px;font-weight:650;cursor:pointer;display:flex;align-items:center;justify-content:center;gap:5px;">
          <span class="${syncing ? 'agy-quota-spinning' : ''}" style="display:inline-flex;">${REFRESH_ICON_SVG}</span>
          <span>${syncing ? t('Fetching quota...', 'Đang lấy quota...') : `${motif.sym1} Sync Gemini Quota`}</span>
        </button>
      `;
    } else {
      const h = gem.fiveHour;
      const w = gem.weekly;
      const hPal = h ? animeBarPalette(h.pct, isLight, mainTheme, '5h') : null;
      const wPal = w ? animeBarPalette(w.pct, isLight, mainTheme, '1w') : null;
      const hCd = h ? formatCountdown(h.refreshAt) : '';
      const wCd = w ? formatCountdown(w.refreshAt) : '';

      bodyHtml = `
        ${h ? `
        <div title="Gemini ${motif.label5h}: ${h.pct}%${hCd ? t(' • Resets in ', ' • Reset sau ') + hCd : ''}" style="margin-top:7px;">
          <div style="display:flex;justify-content:space-between;align-items:center;font-size:10.5px;line-height:1.2;margin-bottom:4px;">
            <span style="display:inline-flex;align-items:center;gap:4px;font-weight:700;letter-spacing:0.35px;">
              <span style="color:${mainTheme.primary};font-size:9.5px;">${motif.sym1}</span>
              <span>5H</span>
              ${hCd ? `<span style="font-size:9.5px;font-weight:500;color:${mutedCol};padding:0.5px 5px;border-radius:999px;background:${isLight ? 'rgba(15,23,42,0.06)' : 'rgba(255,255,255,0.07)'};">${hCd}</span>` : ''}
            </span>
            <strong style="color:${hPal.text};font-size:11.5px;font-weight:750;font-variant-numeric:tabular-nums;">${h.pct}%</strong>
          </div>
          ${renderAnimeGaugeBar(h.pct, 6, isLight, mainTheme, '5h')}
        </div>
        ` : ''}
        ${w ? `
        <div title="Gemini ${motif.label1w}: ${w.pct}%${wCd ? t(' • Resets in ', ' • Reset sau ') + wCd : ''}" style="margin-top:7px;">
          <div style="display:flex;justify-content:space-between;align-items:center;font-size:10.5px;line-height:1.2;margin-bottom:4px;">
            <span style="display:inline-flex;align-items:center;gap:4px;font-weight:700;letter-spacing:0.35px;">
              <span style="color:${mainTheme.secondary || mainTheme.primary};font-size:9.5px;">${motif.sym2}</span>
              <span>1W</span>
              ${wCd ? `<span style="font-size:9.5px;font-weight:500;color:${mutedCol};padding:0.5px 5px;border-radius:999px;background:${isLight ? 'rgba(15,23,42,0.06)' : 'rgba(255,255,255,0.07)'};">${wCd}</span>` : ''}
            </span>
            <strong style="color:${wPal.text};font-size:11.5px;font-weight:750;font-variant-numeric:tabular-nums;">${w.pct}%</strong>
          </div>
          ${renderAnimeGaugeBar(w.pct, 6, isLight, mainTheme, '1w')}
        </div>
        ` : ''}
        <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;margin-top:7px;padding-top:5px;border-top:1px solid ${isLight ? 'rgba(15,23,42,0.08)' : 'rgba(255,255,255,0.08)'};font-size:9.5px;color:${mutedCol};">
          <span title="Theme: ${escapeHtml(st.themeName)} • ${t('Updated', 'Cập nhật')} ${formatAge(cache.syncedAt, lang)} (${formatSyncStamp(cache.syncedAt)})" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${motif.sym1} ${escapeHtml(motif.shortName)}</span>
          <span style="display:inline-flex;align-items:center;gap:6px;flex-shrink:0;">
            <span id="agy-quota-sb-updated" title="${t('Synced at', 'Đồng bộ lúc')} ${formatSyncStamp(cache.syncedAt)} (${formatAge(cache.syncedAt, lang)})" style="font-variant-numeric:tabular-nums;opacity:0.88;">↻ ${formatSyncStamp(cache.syncedAt)}</span>
            <button id="agy-quota-sb-models" type="button" style="background:transparent;border:none;color:${mainTheme.primary};font-size:10px;font-weight:650;cursor:pointer;padding:0;flex-shrink:0;">Models ↗</button>
          </span>
        </div>
      `;
    }

    card.innerHTML = `
      <div id="agy-quota-sidebar-inner">
        ${animeCornerOrnament(motif.id, mainTheme.primary, mainTheme.secondary)}
        <div style="position:relative;z-index:1;">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:4px;padding-left:2px;">
            <div style="display:flex;align-items:center;gap:5px;min-width:0;">
              ${animeHudEmblemSvg(motif.id, mainTheme.primary, mainTheme.secondary, 14)}
              <span style="font-size:11px;font-weight:750;letter-spacing:0.85px;">GEMINI</span>
              ${badge ? `<span style="font-size:9px;padding:0.5px 5.5px;border-radius:999px;background:${mainTheme.glow};color:${mainTheme.primary};border:1px solid ${mainTheme.borderColor};font-weight:700;letter-spacing:0.4px;">${motif.sym1} ${escapeHtml(badge.toUpperCase())}</span>` : ''}
            </div>
            <div style="display:inline-flex;align-items:center;gap:1px;">
              <button id="agy-quota-sb-next" type="button" title="${t('Switch immediately to next 2K wallpaper & theme', 'Đổi ngay sang wallpaper 2K & theme tiếp theo')}" style="background:transparent;border:none;color:${mutedCol};cursor:pointer;padding:3px;display:inline-flex;align-items:center;justify-content:center;border-radius:999px;transition:background-color 0.15s ease, color 0.15s ease;">
                ${NEXT_WP_ICON_SVG}
              </button>
              <button id="agy-quota-sb-sync" type="button" title="${t('Sync Gemini Quota (5h & 1w)', 'Đồng bộ Gemini Quota (5h & 1w)')}" style="background:transparent;border:none;color:${mutedCol};cursor:pointer;padding:3px;display:inline-flex;align-items:center;justify-content:center;border-radius:999px;transition:background-color 0.15s ease, color 0.15s ease;">
                <span class="${syncing ? 'agy-quota-spinning' : ''}" style="display:inline-flex;">${REFRESH_ICON_SVG}</span>
              </button>
            </div>
          </div>
          <div style="height:1px;margin-top:4px;background:linear-gradient(90deg, ${mainTheme.borderColor} 0%, transparent 92%);"></div>
          ${bodyHtml}
        </div>
      </div>
    `;

    const nextBtn = card.querySelector('#agy-quota-sb-next');
    if (nextBtn) {
      nextBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        rotateToNextWallpaper(true);
      });
    }
    const syncBtn = card.querySelector('#agy-quota-sb-sync');
    if (syncBtn) {
      syncBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        syncQuotaFromSettingsUI(false);
      });
    }
    const initBtn = card.querySelector('#agy-quota-sb-init');
    if (initBtn) {
      initBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        syncQuotaFromSettingsUI(false);
      });
    }
    const modelsBtn = card.querySelector('#agy-quota-sb-models');
    if (modelsBtn) {
      modelsBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        syncQuotaFromSettingsUI(true);
      });
    }
  }

  function injectOrUpdateTitlebarQuotaPill() {
    const st = getState();
    const existing = document.getElementById('agy-quota-titlebar-pill');
    if (!st.showQuotaTitlebar) {
      if (existing) existing.remove();
      const pop = document.getElementById('agy-quota-popover');
      if (pop) pop.style.display = 'none';
      return;
    }

    const toolbar = document.querySelector('[data-testid="pane-titlebar-toolbar"]');
    if (!toolbar) return;

    let pill = existing;
    if (!pill || pill.parentElement !== toolbar) {
      if (pill) pill.remove();
      pill = document.createElement('button');
      pill.id = 'agy-quota-titlebar-pill';
      pill.type = 'button';
      pill.style.cssText = 'display: inline-flex; align-items: center; gap: 6px; height: 24px; padding: 0 10px; margin-right: 6px; border-radius: 9999px; font-size: 11px; font-weight: 600; cursor: pointer; white-space: nowrap; -webkit-app-region: no-drag; font-family: system-ui, -apple-system, sans-serif; transition: border-color 0.15s ease, background-color 0.15s ease, box-shadow 0.15s ease;';
      pill.addEventListener('click', (e) => {
        e.stopPropagation();
        renderQuotaPopover(pill);
      });
      toolbar.insertBefore(pill, toolbar.firstChild);
    }

    const lang = getUiLang(st);
    const t = (en, vi) => tr(en, vi, lang);
    const mainTheme = THEMES[st.themeName] || THEMES[DEFAULT_THEME_KEY] || {};
    const motif = getAnimeHudMotif(st.themeName);
    const isLight = Boolean(mainTheme.isLight);
    const cache = readQuotaCache();
    const gem = getGeminiGroup(cache);
    const syncing = Boolean(window.__AGY_QUOTA_SYNCING__);
    const pillKey = `anime-v4|${lang}|${st.themeName}|${isLight}|${syncing}|${cache ? cache.syncedAt : 0}|${Math.floor(Date.now() / 30000)}`;
    if (pill.dataset.agyRenderKey === pillKey) return;
    pill.dataset.agyRenderKey = pillKey;

    if (!gem) {
      pill.title = t(`Click to view or sync Gemini Quota • Theme: ${st.themeName}`, `Bấm để xem hoặc đồng bộ Gemini Quota • Theme: ${st.themeName}`);
      pill.innerHTML = `
        <span class="${syncing ? 'agy-quota-spinning' : ''}" style="display:inline-flex;">${syncing ? REFRESH_ICON_SVG : animeHudEmblemSvg(motif.id, mainTheme.primary, mainTheme.secondary, 13)}</span>
        <span style="letter-spacing:0.3px;">${syncing ? 'Sync...' : 'Gemini'}</span>
      `;
      return;
    }

    const h = gem.fiveHour;
    const w = gem.weekly;
    const hCol = h ? animeBarPalette(h.pct, isLight, mainTheme, '5h').text : '#94a3b8';
    const wCol = w ? animeBarPalette(w.pct, isLight, mainTheme, '1w').text : '#94a3b8';
    const hCd = h ? formatCountdown(h.refreshAt) : '';

    pill.title = `Gemini Quota (${st.themeName}) • 5h: ${h ? h.pct + '%' : '-'} • 1w: ${w ? w.pct + '%' : '-'} • ${t('Updated', 'Cập nhật')} ${formatAge(cache.syncedAt, lang)}`;
    pill.innerHTML = `
      ${animeHudEmblemSvg(motif.id, mainTheme.primary, mainTheme.secondary, 13)}
      ${h ? `<span style="display:inline-flex;align-items:center;gap:3px;"><span style="opacity:0.68;font-size:10px;letter-spacing:0.25px;">5H</span><strong style="color:${hCol};font-variant-numeric:tabular-nums;">${h.pct}%</strong></span>` : ''}
      ${h && w ? `<span style="color:${mainTheme.primary};opacity:0.85;font-size:8.5px;">${motif.pillSep}</span>` : ''}
      ${w ? `<span style="display:inline-flex;align-items:center;gap:3px;"><span style="opacity:0.68;font-size:10px;letter-spacing:0.25px;">1W</span><strong style="color:${wCol};font-variant-numeric:tabular-nums;">${w.pct}%</strong></span>` : ''}
      ${hCd ? `<span style="opacity:0.68;font-size:10px;padding-left:4px;border-left:1px solid ${isLight ? 'rgba(15,23,42,0.16)' : 'rgba(255,255,255,0.18)'};">${hCd}</span>` : ''}
    `;
  }

  function isEditableElementFocused() {
    const active = document.activeElement;
    if (!active) return false;
    const tag = String(active.tagName || '').toUpperCase();
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
    return Boolean(active.isContentEditable);
  }

  function maybeScheduleStartupQuotaSync() {
    if (removed || window.__AGY_STARTUP_QUOTA_SYNCED__ || window.__AGY_QUOTA_SYNCING__ || window.__AGY_STARTUP_QUOTA_TIMER__) {
      return;
    }
    const st = getState();
    if (!st.showQuotaSidebar && !st.showQuotaTitlebar) return;
    const cache = readQuotaCache();
    if (cache && cache.syncedAt >= bootAt) {
      window.__AGY_STARTUP_QUOTA_SYNCED__ = true;
      window.__AGY_STARTUP_QUOTA_ATTEMPTS__ = 0;
      return;
    }
    const settingsBtn = findSidebarSettingsButton();
    if (!settingsBtn || typeof settingsBtn.click !== 'function') return;

    const attempts = window.__AGY_STARTUP_QUOTA_ATTEMPTS__ || 0;
    const delay = attempts === 0 ? 150 : (attempts === 1 ? 1500 : 3000);
    window.__AGY_STARTUP_QUOTA_TIMER__ = setTimeout(async () => {
      window.__AGY_STARTUP_QUOTA_TIMER__ = 0;
      if (removed || window.__AGY_STARTUP_QUOTA_SYNCED__) return;
      const curSt = getState();
      if (!curSt.showQuotaSidebar && !curSt.showQuotaTitlebar) return;
      const curCache = readQuotaCache();
      if (curCache && curCache.syncedAt >= bootAt) {
        window.__AGY_STARTUP_QUOTA_SYNCED__ = true;
        window.__AGY_STARTUP_QUOTA_ATTEMPTS__ = 0;
        return;
      }
      if (window.__AGY_QUOTA_SYNCING__ || document.querySelector('.settings-modal-container') || isEditableElementFocused()) {
        const nextAttempts = (window.__AGY_STARTUP_QUOTA_ATTEMPTS__ || 0) + 1;
        window.__AGY_STARTUP_QUOTA_ATTEMPTS__ = nextAttempts;
        if (nextAttempts < 3) maybeScheduleStartupQuotaSync();
        return;
      }
      const ok = await syncQuotaFromSettingsUI(false, { startup: true });
      if (removed || window.__AGY_STARTUP_QUOTA_SYNCED__) return;
      const afterCache = readQuotaCache();
      if (ok || (afterCache && afterCache.syncedAt >= bootAt)) {
        window.__AGY_STARTUP_QUOTA_SYNCED__ = true;
        window.__AGY_STARTUP_QUOTA_ATTEMPTS__ = 0;
      } else {
        const nextAttempts = (window.__AGY_STARTUP_QUOTA_ATTEMPTS__ || 0) + 1;
        window.__AGY_STARTUP_QUOTA_ATTEMPTS__ = nextAttempts;
        if (nextAttempts < 3) {
          maybeScheduleStartupQuotaSync();
        } else {
          window.__AGY_STARTUP_QUOTA_SYNCED__ = true;
        }
      }
    }, delay);
  }

  function refreshQuotaWidgets() {
    if (removed) return;
    injectOrUpdateSidebarQuotaCard();
    injectOrUpdateTitlebarQuotaPill();
    const pop = document.getElementById('agy-quota-popover');
    if (pop && pop.style.display !== 'none') {
      updateQuotaPopoverContent(pop);
    }
    maybeScheduleStartupQuotaSync();
  }

  window.__ANTIGRAVITY_SYNC_QUOTA__ = syncQuotaFromSettingsUI;

  function tick(forceMetrics = false) {
    if (removed) return;
    injectMainSidebarButton();
    injectSettingsModalButton();
    injectNativeConvWidthControl();
    injectOrUpdateSidebarQuotaCard();
    injectOrUpdateTitlebarQuotaPill();
    tryPassiveCaptureQuotaFromModal();
    hookSidebarScroll();
    hookShellMetrics(forceMetrics);
  }

  const IGNORED_TICK_SCOPE = '#agy-quota-sidebar-card, #agy-quota-titlebar-pill, #agy-quota-popover, [data-agy-owned="1"], [data-side-panel-body="true"], [data-testid="conversation-view"], .monaco-editor, .xterm';

  function isIgnoredShellMutation(m) {
    if (!m || m.type === 'attributes') return false;
    const t = m.target;
    if (!t || t.nodeType !== 1 || typeof t.closest !== 'function') return false;
    if (!t.closest(IGNORED_TICK_SCOPE)) return false;
    if (m.addedNodes && m.addedNodes.length > 0) {
      for (let i = 0; i < m.addedNodes.length; i++) {
        const n = m.addedNodes[i];
        if (n && n.nodeType === 1 && n.classList && n.classList.contains('settings-modal-container')) {
          return false;
        }
      }
    }
    return true;
  }

  function scheduleTick(mutations) {
    if (removed) return;
    if (Array.isArray(mutations) && mutations.length > 0) {
      let hasRelevant = false;
      let attrChanged = false;
      for (let i = 0; i < mutations.length; i++) {
        const m = mutations[i];
        if (m.type === 'attributes') {
          attrChanged = true;
          hasRelevant = true;
          break;
        }
        if (!isIgnoredShellMutation(m)) {
          hasRelevant = true;
        }
      }
      if (!hasRelevant) return;
      if (attrChanged) {
        window.__AGY_FORCE_METRICS__ = true;
        if (window.__AGY_TICK_TIMER__) {
          clearTimeout(window.__AGY_TICK_TIMER__);
          window.__AGY_TICK_TIMER__ = 0;
        }
        if (!window.__AGY_TICK_RAF__) {
          window.__AGY_TICK_RAF__ = requestAnimationFrame(() => {
            window.__AGY_TICK_RAF__ = 0;
            const force = Boolean(window.__AGY_FORCE_METRICS__);
            window.__AGY_FORCE_METRICS__ = false;
            tick(force);
          });
        }
        return;
      }
    }
    if (window.__AGY_TICK_RAF__ || window.__AGY_TICK_TIMER__) return;
    const mounted = Boolean(document.getElementById('agy-custom-theme-sidebar-btn'));
    if (!mounted) {
      window.__AGY_TICK_RAF__ = requestAnimationFrame(() => {
        window.__AGY_TICK_RAF__ = 0;
        tick(false);
      });
    } else {
      window.__AGY_TICK_TIMER__ = setTimeout(() => {
        window.__AGY_TICK_TIMER__ = 0;
        tick(false);
      }, 120);
    }
  }

  clearTitleBarTimers();
  if (window.__AGY_SAVE_TIMER__) {
    clearTimeout(window.__AGY_SAVE_TIMER__);
    window.__AGY_SAVE_TIMER__ = 0;
  }
  if (window.__AGY_BLUR_TIMER__) {
    clearTimeout(window.__AGY_BLUR_TIMER__);
    window.__AGY_BLUR_TIMER__ = 0;
  }
  if (window.__AGY_TICK_TIMER__) {
    clearTimeout(window.__AGY_TICK_TIMER__);
    window.__AGY_TICK_TIMER__ = 0;
  }
  clearStartupQuotaTimer();
  if (window.__AGY_QUOTA_TIMER__) {
    clearInterval(window.__AGY_QUOTA_TIMER__);
    window.__AGY_QUOTA_TIMER__ = 0;
  }
  if (window.__AGY_ROTATE_TIMER__) {
    clearTimeout(window.__AGY_ROTATE_TIMER__);
    window.__AGY_ROTATE_TIMER__ = 0;
  }
  window.__AGY_ROTATE_DUE__ = false;
  window.__AGY_ROTATE_INFLIGHT__ = false;
  if (window.__AGY_TICK_RAF__) {
    cancelAnimationFrame(window.__AGY_TICK_RAF__);
    window.__AGY_TICK_RAF__ = 0;
  }
  if (window.__AGY_METRICS_RAF__) {
    cancelAnimationFrame(window.__AGY_METRICS_RAF__);
    window.__AGY_METRICS_RAF__ = 0;
  }
  window.__AGY_LAST_METRICS_CSS__ = '';
  if (window.__AGY_SHELL_RO__) {
    try { window.__AGY_SHELL_RO__.disconnect(); } catch (e) {}
    window.__AGY_SHELL_RO__ = null;
  }
  if (window.__AGY_SCROLL_AC__) {
    try { window.__AGY_SCROLL_AC__.abort(); } catch (e) {}
  }
  window.__AGY_SCROLL_AC__ = new AbortController();
  window.addEventListener('load', () => scheduleTitleBarSync(), { signal: window.__AGY_SCROLL_AC__.signal });
  window.addEventListener('storage', (event) => {
    if (!event.key || CONFIG_STORAGE_KEYS.has(event.key)) {
      cachedState = null;
    }
    if (event.key === STORAGE_QUOTA_CACHE) refreshQuotaWidgets();
  }, { signal: window.__AGY_SCROLL_AC__.signal });
  window.addEventListener('focus', () => {
    syncTitleBarOverlay();
    checkAutoRotateDue();
  }, { signal: window.__AGY_SCROLL_AC__.signal });
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) {
      syncTitleBarOverlay();
      checkAutoRotateDue();
    }
  }, { signal: window.__AGY_SCROLL_AC__.signal });
  document.querySelectorAll('[data-agy-scroll-bound]').forEach(el => delete el.dataset.agyScrollBound);
  document.querySelectorAll('[data-agy-tbo-mounted]').forEach(el => delete el.dataset.agyTboMounted);
  const staleBackdrop = document.getElementById('agy-custom-theme-modal-backdrop');
  if (staleBackdrop) staleBackdrop.remove();
  const staleSidebarBtn = document.getElementById('agy-custom-theme-sidebar-btn');
  if (staleSidebarBtn) staleSidebarBtn.remove();
  const staleSettingsBtn = document.getElementById('agy-custom-theme-settings-btn');
  if (staleSettingsBtn) staleSettingsBtn.remove();
  cleanupNativeConvWidthControl();
  const staleQuotaCard = document.getElementById('agy-quota-sidebar-card');
  if (staleQuotaCard) staleQuotaCard.remove();
  const staleQuotaPill = document.getElementById('agy-quota-titlebar-pill');
  if (staleQuotaPill) staleQuotaPill.remove();
  const staleQuotaPop = document.getElementById('agy-quota-popover');
  if (staleQuotaPop) staleQuotaPop.remove();
  const staleQuotaHide = document.getElementById('agy-quota-sync-hide-style');
  if (staleQuotaHide) staleQuotaHide.remove();
  window.__AGY_QUOTA_SYNCING__ = false;

  // Lightweight 30s tick for live countdown display + wall-clock auto-rotate safety check (0% CPU)
  window.__AGY_QUOTA_TIMER__ = setInterval(() => {
    if (document.hidden) return;
    if (readQuotaCache()) {
      refreshQuotaWidgets();
    }
    checkAutoRotateDue();
  }, 30000);

  // Start zero-lag auto-rotate wallpaper timer (default 5 min, off-thread decode + idle-frame swap)
  scheduleAutoRotate();

  window.__AGY_HOLE_EL__ = null;
  window.__AGY_SIDE_EL__ = null;
  window.__AGY_SIDE_HAS_CONTENT__ = false;
  window.__AGY_FORCE_METRICS__ = false;
  if (window.__AGY_DOM_BUS_UNSUB__) {
    try { window.__AGY_DOM_BUS_UNSUB__(); } catch (e) {}
    window.__AGY_DOM_BUS_UNSUB__ = null;
  }
  if (window.__AGY_MODAL_OBSERVER__) {
    window.__AGY_MODAL_OBSERVER__.disconnect();
    window.__AGY_MODAL_OBSERVER__ = null;
  }
  if (window.__AGY_DOM_BUS__ && typeof window.__AGY_DOM_BUS__.subscribe === 'function') {
    window.__AGY_DOM_BUS_UNSUB__ = window.__AGY_DOM_BUS__.subscribe('coreShell', scheduleTick, {
      priority: 'normal',
      ignoreEditor: true,
      ignoreSidePanel: true,
      observeOptions: {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ['data-has-browser-hole', 'data-browser-hole']
      }
    });
  } else {
    window.__AGY_MODAL_OBSERVER__ = new MutationObserver(scheduleTick);
    window.__AGY_MODAL_OBSERVER__.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['data-has-browser-hole', 'data-browser-hole']
    });
  }
  tick(true);

  return 'Antigravity Custom Theme Engine Ready!';
})();
