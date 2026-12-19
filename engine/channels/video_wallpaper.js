/* Antigravity Pure-Rust Theme Engine — Live Video Wallpaper Channel (MP4/WebM via Pure-Rust 206 Range Server, Clean-Room MIT) */
(function (root) {
  'use strict';
  if (!root || typeof document === 'undefined') return;

  const STYLE_ID = 'agy-video-wp-css';
  const LAYER_ID = 'agy-video-wp-layer';

  const CSS = [
    '[data-agy-video-wp="1"]{isolation:isolate;}',
    '#agy-video-wp-layer{position:fixed!important;inset:0!important;z-index:-1!important;pointer-events:none!important;overflow:hidden!important;}',
    '#agy-video-wp-layer video{width:100%;height:100%;object-fit:cover;opacity:var(--agy-vwp-op,0.38);transition:opacity 180ms ease;}',
    'body[data-has-browser-hole="true"] #agy-video-wp-layer{clip-path:var(--agy-hole-clip,none);}'
  ].join('');

  function createVideoWallpaperController() {
    let disposed = false;
    let layerEl = null;
    let videoEl = null;
    let hostEl = null;
    let lastPath = '';
    let activeUrl = '';
    const ac = new AbortController();

    function ensureStyle() {
      if (!document.getElementById(STYLE_ID)) {
        const s = document.createElement('style');
        s.id = STYLE_ID;
        s.setAttribute('data-agy-owned', '1');
        s.textContent = CSS;
        (document.head || document.documentElement).appendChild(s);
      }
    }

    function syncPlayback() {
      if (!videoEl || disposed) return;
      if (document.hidden || !document.hasFocus()) {
        try { videoEl.pause(); } catch (e) {}
      } else if (activeUrl) {
        try { videoEl.play()?.catch?.(() => {}); } catch (e) {}
      }
    }

    function mountVideo(url) {
      if (disposed) return;
      if (!url) {
        if (layerEl) { layerEl.remove(); layerEl = null; videoEl = null; }
        if (hostEl) { hostEl.removeAttribute('data-agy-video-wp'); hostEl = null; }
        activeUrl = '';
        return;
      }
      ensureStyle();
      const shell = document.querySelector('.agy-shell') || document.body;
      if (!layerEl) {
        layerEl = document.createElement('div');
        layerEl.id = LAYER_ID;
        layerEl.setAttribute('data-agy-owned', '1');
        videoEl = document.createElement('video');
        videoEl.muted = true;
        videoEl.loop = true;
        videoEl.playsInline = true;
        videoEl.preload = 'metadata';
        layerEl.appendChild(videoEl);
      }
      if (hostEl !== shell || layerEl.parentNode !== shell) {
        if (hostEl && hostEl !== shell) hostEl.removeAttribute('data-agy-video-wp');
        hostEl = shell;
        hostEl.setAttribute('data-agy-video-wp', '1');
        // Append after app containers so titlebar keeps :first-of-type stacking priority.
        shell.appendChild(layerEl);
      }
      if (activeUrl !== url) {
        activeUrl = url;
        videoEl.src = url;
        syncPlayback();
      }
    }

    async function resolveMediaPath(path) {
      const clean = String(path || '').trim();
      if (!clean) {
        mountVideo('');
        return;
      }
      const rpc = root.__AGY_RPC_CALL__;
      if (typeof rpc !== 'function') return;
      try {
        const res = await rpc('agyMediaCall', { action: 'set', path: clean });
        if (!disposed && res && res.ok && res.url) {
          mountVideo(res.url);
        } else if (!disposed) {
          mountVideo('');
        }
      } catch (e) {}
    }

    function applyConfig(next) {
      if (disposed || !next || typeof next !== 'object') return;
      if (next.videoWallpaper === false) {
        if (root.__AGY_CHANNELS__?.teardown) root.__AGY_CHANNELS__.teardown('videoWallpaper');
        else dispose();
        return;
      }
      if (typeof next.dimming === 'number') {
        const op = Math.max(0.15, Math.min(0.85, (100 - next.dimming) / 100 + 0.15));
        document.documentElement.style.setProperty('--agy-vwp-op', op.toFixed(2));
      }
      const p = typeof next.videoWallpaperPath === 'string' ? next.videoWallpaperPath.trim() : '';
      if (p !== lastPath) {
        lastPath = p;
        resolveMediaPath(p);
      }
    }

    function dispose() {
      if (disposed) return;
      disposed = true;
      ac.abort();
      if (videoEl) {
        try { videoEl.pause(); videoEl.removeAttribute('src'); videoEl.load(); } catch (e) {}
        videoEl = null;
      }
      if (layerEl) { layerEl.remove(); layerEl = null; }
      if (hostEl) { hostEl.removeAttribute('data-agy-video-wp'); hostEl = null; }
      const st = document.getElementById(STYLE_ID);
      if (st) st.remove();
      const rpc = root.__AGY_RPC_CALL__;
      if (typeof rpc === 'function') {
        try { rpc('agyMediaCall', { action: 'clear' }); } catch (e) {}
      }
    }

    document.addEventListener('visibilitychange', syncPlayback, { signal: ac.signal });
    window.addEventListener('blur', syncPlayback, { signal: ac.signal });
    window.addEventListener('focus', syncPlayback, { signal: ac.signal });

    const ctx = root.__AGY_CHANNELS__?.getContext?.() || (typeof agyChannelConfig === 'object' ? agyChannelConfig : {});
    applyConfig(ctx);

    return { applyConfig, dispose };
  }

  if (root.__AGY_CHANNELS__?.register) {
    root.__AGY_CHANNELS__.register('videoWallpaper', createVideoWallpaperController);
  } else {
    createVideoWallpaperController();
  }
})(typeof window !== 'undefined' ? window : globalThis);
