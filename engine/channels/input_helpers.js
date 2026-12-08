/* Antigravity Pure-Rust Theme Engine — Input Helpers (SSH Paste, Long-Paste Attach & >20MB File Drop) (MIT) */
(function (root) {
  'use strict';
  if (!root || typeof document === 'undefined') return;

  const COMPOSER_ROOT_SEL = '.surface-composer-card, [data-testid="agent-input-box"], [aria-label="Message input"]';
  const EXCL_PASTE_SEL = '.xterm, .monaco-editor, .monaco-diff-editor, #agy-custom-theme-modal-backdrop, input, textarea';
  const OVERSIZED_DROP_BYTES = 20 * 1024 * 1024;
  const RUST_PASTE_THRESHOLD_BYTES = 1024 * 1024;
  // Matches Rust paste_store::MAX_PASTE_BYTES (8 MiB) so double-escaped CDP frames stay safely under 32 MiB.
  const MAX_PASTE_BYTES = 8 * 1024 * 1024;

  const SSH_BOOL_FLAGS = new Set(['-4', '-6', '-A', '-a', '-C', '-f', '-G', '-g', '-K', '-k', '-M', '-N', '-n', '-q', '-s', '-T', '-t', '-V', '-v', '-X', '-x', '-Y', '-y']);
  const SSH_VAL_FLAGS = new Set(['-B', '-b', '-c', '-D', '-E', '-e', '-F', '-I', '-i', '-J', '-L', '-m', '-O', '-o', '-Q', '-R', '-S', '-W', '-w']);

  function tokenizeShellLine(line) {
    const tokens = [];
    let cur = '';
    let quote = '';
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (quote) {
        if (ch === quote) quote = '';
        else if (quote === '"' && ch === '\\' && i + 1 < line.length) cur += line[++i];
        else cur += ch;
      } else if (ch === '\'' || ch === '"') {
        quote = ch;
      } else if (ch === ' ' || ch === '\t') {
        if (cur) { tokens.push(cur); cur = ''; }
      } else {
        cur += ch;
      }
    }
    if (cur) tokens.push(cur);
    return tokens;
  }

  function parseSshDestination(text) {
    const input = String(text || '').trimStart();
    if (!/^ssh(?:\.exe)?(?=\s|$)/i.test(input)) return null;
    const line = input.split(/[\r\n]/, 1)[0].trim();
    const tokens = tokenizeShellLine(line);
    if (tokens.length < 2 || !/^ssh(?:\.exe)?$/i.test(tokens[0])) return '';

    let optionPort = null;
    let loginUser = '';
    let destToken = null;
    let endOfOptions = false;

    for (let i = 1; i < tokens.length; i++) {
      const tok = tokens[i];
      if (!endOfOptions && tok === '--') {
        endOfOptions = true;
        continue;
      }
      if (!endOfOptions && tok.startsWith('-') && tok.length > 1) {
        if (tok === '-p') {
          if (i + 1 >= tokens.length || optionPort !== null) return '';
          optionPort = tokens[++i];
          continue;
        }
        if (/^-p[0-9]{1,5}$/.test(tok)) {
          if (optionPort !== null) return '';
          optionPort = tok.slice(2);
          continue;
        }
        if (tok === '-l') {
          if (i + 1 >= tokens.length) return '';
          loginUser = tokens[++i];
          continue;
        }
        if (/^-l[A-Za-z0-9_][A-Za-z0-9._-]*$/.test(tok)) {
          loginUser = tok.slice(2);
          continue;
        }
        if (SSH_BOOL_FLAGS.has(tok) || /^-[46AaCfGgKkMNnqsTtVvXxYy]+$/.test(tok)) {
          continue;
        }
        if (SSH_VAL_FLAGS.has(tok)) {
          if (i + 1 >= tokens.length) return '';
          i += 1;
          continue;
        }
        // Reject unknown flags before destination; trailing flags after destination stop parsing.
        if (destToken) break;
        return '';
      }
      if (!destToken) {
        destToken = tok;
      } else {
        // Remaining positional tokens are remote command arguments; only keep scanning if `-p` appears.
        break;
      }
    }

    if (!destToken) return '';
    const m = /^((?:[A-Za-z0-9_][A-Za-z0-9._-]*@)*)([A-Za-z0-9_][A-Za-z0-9._-]*|\[[0-9A-Fa-f:.]+(?:%[A-Za-z0-9._-]+)?\])(?::([0-9]{1,5}))?$/.exec(destToken);
    if (!m) return '';
    const userPart = m[1] || (loginUser && /^[A-Za-z0-9_][A-Za-z0-9._-]*$/.test(loginUser) ? `${loginUser}@` : '');
    const host = m[2] || '';
    const destPort = m[3] || null;

    if (optionPort !== null && destPort !== null) return '';
    const rawPort = optionPort ?? destPort;
    if (rawPort !== null) {
      if (!/^[0-9]{1,5}$/.test(rawPort)) return '';
      const port = Number(rawPort);
      if (!(port >= 1 && port <= 65535)) return '';
      return `${userPart}${host}:${port}`;
    }
    return `${userPart}${host}`;
  }

  function localPathToFileUri(rawPath) {
    const input = String(rawPath || '').trim();
    if (!input || /[\x00-\x1f\x7f]/.test(input) || /^(?:\\\\|\/\/)[?.][\\/]/.test(input)) return '';
    if (/^file:\/\//i.test(input)) return input;
    const win = /^([A-Za-z]):[\\/](.*)$/.exec(input);
    if (win) {
      const segs = win[2].replace(/\\/g, '/').split('/').filter(Boolean).map(encodeURIComponent);
      return segs.length ? `file:///${win[1].toLowerCase()}%3A/${segs.join('/')}` : '';
    }
    if (input.startsWith('/')) {
      const segs = input.split('/').filter(Boolean).map(encodeURIComponent);
      return segs.length ? `file:///${segs.join('/')}` : '';
    }
    return '';
  }

  function insertTextIntoEditable(editable, text) {
    if (!editable) return false;
    try { editable.focus(); } catch (e) {}
    try {
      if (document.execCommand('insertText', false, text)) return true;
    } catch (e) {}
    try {
      editable.dispatchEvent(new InputEvent('beforeinput', { inputType: 'insertText', data: text, bubbles: true, cancelable: true }));
      return true;
    } catch (e) {
      return false;
    }
  }

  function showToast(msg) {
    let el = document.getElementById('agy-input-helper-toast');
    if (!el) {
      el = document.createElement('div');
      el.id = 'agy-input-helper-toast';
      el.setAttribute('data-agy-owned', '1');
      el.style.cssText = 'position:fixed;bottom:18px;right:20px;z-index:100005;padding:7px 12px;border-radius:9px;background:rgba(15,18,26,0.94);border:1px solid rgba(255,255,255,0.16);color:#f4f4f5;font:500 12px/1.35 system-ui,-apple-system,sans-serif;box-shadow:0 12px 32px rgba(0,0,0,0.55);pointer-events:none;transition:opacity 180ms ease;';
      document.body.appendChild(el);
    }
    el.textContent = msg;
    el.style.opacity = '1';
    clearTimeout(el.__agyTimer);
    el.__agyTimer = setTimeout(() => {
      el.style.opacity = '0';
      setTimeout(() => { if (el.style.opacity === '0') el.remove(); }, 220);
    }, 2800);
  }

  function createInputHelpersController() {
    let disposed = false;
    let pasteSeq = 0;
    let cfg = {
      sshCommandPaste: true,
      pasteCollapse: false,
      pasteCollapseThreshold: 2000,
      largeFileDrop: true
    };
    const syntheticDrops = new WeakSet();
    const ac = new AbortController();

    function handleSshPaste(ev) {
      if (!cfg.sshCommandPaste) return false;
      const input = ev.target;
      if (!input || !input.matches || !input.matches('input[data-testid="ssh-connect-host-input"]') || input.readOnly || input.disabled) {
        return false;
      }
      const dialog = input.closest('[data-testid="ssh-connect-dialog"]');
      if (!dialog) return false;
      const pasted = ev.clipboardData?.getData('text/plain') || '';
      const dest = parseSshDestination(pasted);
      if (dest === null) return false;

      ev.preventDefault();
      ev.stopPropagation();
      if (dest) {
        const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
        if (setter) setter.call(input, dest);
        else input.value = dest;
        input.dispatchEvent(new Event('input', { bubbles: true }));
      }
      let status = dialog.querySelector('[data-agy-ssh-paste-status]');
      if (!status) {
        status = document.createElement('p');
        status.setAttribute('data-agy-ssh-paste-status', '1');
        status.setAttribute('data-agy-owned', '1');
        status.style.cssText = 'font-size:12px;color:#94a3b8;margin-top:6px;';
        dialog.appendChild(status);
      }
      const isVi = () => (cfg.language || root.__AGY_LANG__) === 'vi';
      status.textContent = dest
        ? (isVi() ? `Đã tách đích SSH: ${dest}` : `SSH destination parsed: ${dest}`)
        : (isVi() ? 'Định dạng lệnh ssh chưa hỗ trợ. Dùng: ssh -p PORT user@host' : 'Unsupported ssh command format. Use: ssh -p PORT user@host');
      return true;
    }

    async function saveViaRustPaste(editable, text) {
      if (typeof root.__AGY_RPC_CALL__ !== 'function') {
        insertTextIntoEditable(editable, text);
        return;
      }
      try {
        const res = await root.__AGY_RPC_CALL__('agyPasteCall', { action: 'save', text }, 15000);
        if (res && res.ok && res.path) {
          insertTextIntoEditable(editable, ` ${res.uri || res.path} `);
          const kb = Math.round((res.bytes || text.length) / 1024);
          showToast((cfg.language || root.__AGY_LANG__) === 'vi'
            ? `Đã lưu đoạn dán dài (${kb} KB) -> ${res.filename}`
            : `Saved long paste (${kb} KB) -> ${res.filename}`);
          return;
        }
      } catch (e) {}
      insertTextIntoEditable(editable, text);
    }

    function handleLongPaste(ev) {
      if (!cfg.pasteCollapse || ev.defaultPrevented) return;
      const rawTarget = ev.target;
      const el = rawTarget && rawTarget.nodeType === 3 ? rawTarget.parentElement : rawTarget;
      if (!el || typeof el.closest !== 'function' || el.closest(EXCL_PASTE_SEL)) return;
      const editable = el.closest('[contenteditable="true"]');
      if (!editable || !editable.closest(COMPOSER_ROOT_SEL)) return;
      const clip = ev.clipboardData;
      if (!clip || (clip.files && clip.files.length > 0)) return;
      const pasted = String(clip.getData('text/plain') || '');
      const threshold = Math.max(200, Math.min(100000, Number(cfg.pasteCollapseThreshold) || 2000));
      if (!pasted || pasted.length < threshold) return;

      const bytes = new Blob([pasted]).size;
      if (bytes > MAX_PASTE_BYTES) {
        ev.preventDefault();
        ev.stopImmediatePropagation();
        showToast('Pasted text exceeds 8 MiB auto-attach limit; save manually.');
        return;
      }

      ev.preventDefault();
      ev.stopImmediatePropagation();

      if (bytes > RUST_PASTE_THRESHOLD_BYTES) {
        void saveViaRustPaste(editable, pasted);
        return;
      }

      // Try native DataTransfer file drop on composer; fallback to Pure-Rust paste store
      try {
        if (typeof File === 'function' && typeof DataTransfer === 'function') {
          const dt = new DataTransfer();
          const fname = `pasted-${++pasteSeq}.txt`;
          dt.items.add(new File([pasted], fname, { type: 'text/plain' }));
          const dropEv = new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt });
          syntheticDrops.add(dropEv);
          const composer = editable.closest(COMPOSER_ROOT_SEL) || editable;
          composer.dispatchEvent(dropEv);
          if (dropEv.defaultPrevented) {
            showToast(`Attached ${fname} (${pasted.length.toLocaleString()} chars)`);
            return;
          }
        }
      } catch (e) {}
      void saveViaRustPaste(editable, pasted);
    }

    function onPaste(ev) {
      if (disposed) return;
      if (handleSshPaste(ev)) return;
      handleLongPaste(ev);
    }

    function onDrop(ev) {
      if (disposed || !cfg.largeFileDrop || !ev.dataTransfer || syntheticDrops.has(ev)) return;
      const rawTarget = ev.target;
      const el = rawTarget && rawTarget.nodeType === 3 ? rawTarget.parentElement : rawTarget;
      if (!el || typeof el.closest !== 'function') return;
      const composer = el.closest(COMPOSER_ROOT_SEL);
      if (!composer) return;
      const files = Array.from(ev.dataTransfer.files || []);
      if (!files.length) return;
      const oversized = [];
      const normal = [];
      for (const f of files) {
        if (f && Number(f.size) > OVERSIZED_DROP_BYTES) {
          const p = typeof f.path === 'string' ? f.path.trim() : '';
          const uri = p ? localPathToFileUri(p) : '';
          if (uri) {
            oversized.push({ name: f.name || p, uri, sizeMb: (f.size / (1024 * 1024)).toFixed(1) });
            continue;
          }
        }
        normal.push(f);
      }
      if (!oversized.length) return;
      ev.preventDefault();
      ev.stopImmediatePropagation();
      const editable = composer.querySelector('[contenteditable="true"]') || composer;
      const refs = oversized.map((x) => x.uri).join(' ');
      insertTextIntoEditable(editable, ` ${refs} `);
      // Preserve normal-sized files in mixed drops by forwarding them in a clean synthetic drop.
      if (normal.length > 0 && typeof DataTransfer === 'function' && typeof DragEvent === 'function') {
        try {
          const dt = new DataTransfer();
          for (const nf of normal) dt.items.add(nf);
          const replay = new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt });
          syntheticDrops.add(replay);
          composer.dispatchEvent(replay);
        } catch (e) {}
      }
      showToast((cfg.language || root.__AGY_LANG__) === 'vi'
        ? `Đã chèn tham chiếu cho ${oversized.length} file lớn (>20 MB)`
        : `Inserted file reference for ${oversized.length} large file(s) (>20 MB)`);
    }

    function applyConfig(next) {
      if (disposed || !next) return;
      Object.assign(cfg, next);
      if (!cfg.sshCommandPaste && !cfg.pasteCollapse && !cfg.largeFileDrop) {
        if (root.__AGY_CHANNELS__?.teardown) root.__AGY_CHANNELS__.teardown('inputHelpers');
        else dispose();
      }
    }

    function dispose() {
      if (disposed) return;
      disposed = true;
      ac.abort();
      document.querySelectorAll('[data-agy-ssh-paste-status]').forEach((el) => el.remove());
      const toast = document.getElementById('agy-input-helper-toast');
      if (toast) toast.remove();
      if (root.__AGY_INPUT_HELPERS__?.parseSshDestination === parseSshDestination) {
        delete root.__AGY_INPUT_HELPERS__;
      }
    }

    root.__AGY_INPUT_HELPERS__ = { parseSshDestination, localPathToFileUri };
    document.addEventListener('paste', onPaste, { capture: true, signal: ac.signal });
    document.addEventListener('drop', onDrop, { capture: true, signal: ac.signal });

    return { applyConfig, dispose };
  }

  if (root.__AGY_CHANNELS__?.register) {
    root.__AGY_CHANNELS__.register('inputHelpers', createInputHelpersController);
  } else {
    createInputHelpersController();
  }
})(typeof window !== 'undefined' ? window : globalThis);
