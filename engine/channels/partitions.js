/* Antigravity Pure-Rust Theme Engine — 3-Level Sidebar Project Partitions (Clean-Room MIT) */
(function (root) {
  'use strict';
  if (!root || typeof document === 'undefined') return;

  const STYLE_ID = 'agy-partitions-css';
  const BAR_ID = 'agy-partitions-root';
  const CSS = [
    '#agy-partitions-root{margin:6px 8px 8px;padding:6px;border-radius:10px;background:rgba(15,16,22,0.55);border:1px solid rgba(255,255,255,0.09);font-family:system-ui,-apple-system,sans-serif;}',
    '.agy-part-hdr{display:flex;align-items:center;justify-content:space-between;gap:6px;padding:2px 4px 6px;font-size:11px;font-weight:600;color:#cbd5e1;letter-spacing:0.03em;text-transform:uppercase;}',
    '.agy-part-btn{appearance:none;border:1px solid rgba(255,255,255,0.14);background:rgba(255,255,255,0.06);color:#e4e4e7;border-radius:6px;padding:2px 7px;font-size:11px;cursor:pointer;}',
    '.agy-part-btn:hover{background:rgba(255,255,255,0.14);color:#fff;}',
    '.agy-part-group{margin-top:4px;border-radius:8px;border:1px solid rgba(255,255,255,0.07);background:rgba(255,255,255,0.03);overflow:hidden;}',
    '.agy-part-row{display:flex;align-items:center;justify-content:space-between;gap:6px;padding:5px 8px;cursor:pointer;font-size:12px;color:#e4e4e7;}',
    '.agy-part-row:hover{background:rgba(255,255,255,0.06);}',
    '.agy-part-proj-list{padding:2px 6px 6px 14px;display:flex;flex-direction:column;gap:2px;}',
    '.agy-part-proj-item{display:flex;align-items:center;justify-content:space-between;gap:6px;font-size:11.5px;color:#cbd5e1;padding:3px 6px;border-radius:6px;cursor:pointer;}',
    '.agy-part-proj-item:hover{background:rgba(255,255,255,0.08);color:#fff;}'
  ].join('');

  function createPartitionsController() {
    let disposed = false;
    let state = { version: 1, partitions: [], projectToPartition: {}, expandedProjects: {} };
    let container = null;
    let scanTimer = 0;
    const tr = (en, vi) => (typeof root.__AGY_TR__ === 'function' ? root.__AGY_TR__(en, vi) : (root.__AGY_LANG__ === 'vi' ? vi : en));

    function ensureStyle() {
      if (!document.getElementById(STYLE_ID)) {
        const s = document.createElement('style');
        s.id = STYLE_ID;
        s.setAttribute('data-agy-owned', '1');
        s.textContent = CSS;
        (document.head || document.documentElement).appendChild(s);
      }
    }

    async function loadFromRust() {
      const rpc = root.__AGY_RPC_CALL__;
      if (typeof rpc !== 'function') return;
      try {
        const res = await rpc('agyPartitionsCall', { action: 'load' });
        if (res && res.ok && res.state && !disposed) {
          state = res.state;
          render();
        }
      } catch (e) {}
    }

    async function saveToRust() {
      const rpc = root.__AGY_RPC_CALL__;
      if (typeof rpc !== 'function') return;
      try {
        const res = await rpc('agyPartitionsCall', { action: 'save', state });
        if (res && res.ok && res.state && !disposed) {
          state = res.state;
        }
      } catch (e) {}
    }

    function discoverHostProjects() {
      const rows = document.querySelectorAll('aside [data-testid*="project"], aside [data-project-id]');
      const out = [];
      const seen = new Set();
      for (const el of rows) {
        const name = (el.textContent || '').trim().split('\n')[0].trim();
        if (!name || name.length > 80 || seen.has(name)) continue;
        seen.add(name);
        out.push({ id: name, label: name, el });
      }
      return out;
    }

    function render() {
      if (disposed) return;
      const aside = document.querySelector('aside');
      if (!aside) return;
      if (!container || !container.isConnected) {
        container = document.getElementById(BAR_ID) || document.createElement('div');
        container.id = BAR_ID;
        container.setAttribute('data-agy-owned', '1');
        aside.insertBefore(container, aside.firstChild ? aside.firstChild.nextSibling : null);
      }
      container.textContent = '';

      const hdr = document.createElement('div');
      hdr.className = 'agy-part-hdr';
      const title = document.createElement('span');
      title.textContent = `${tr('Partitions', 'Phân vùng')} (${state.partitions.length})`;
      const addBtn = document.createElement('button');
      addBtn.type = 'button';
      addBtn.className = 'agy-part-btn';
      addBtn.textContent = tr('+ New', '+ Mới');
      addBtn.addEventListener('click', () => {
        const name = window.prompt(tr('New partition name:', 'Tên phân vùng mới:'));
        if (!name || !name.trim()) return;
        const id = 'part-' + Date.now().toString(36);
        state.partitions.push({ id, name: name.trim().slice(0, 64), collapsed: false, color: '' });
        saveToRust();
        render();
      });
      hdr.appendChild(title);
      hdr.appendChild(addBtn);
      container.appendChild(hdr);

      const hostProjs = discoverHostProjects();
      const projMap = new Map(hostProjs.map((p) => [p.id, p]));

      for (const part of state.partitions) {
        const grp = document.createElement('div');
        grp.className = 'agy-part-group';
        const row = document.createElement('div');
        row.className = 'agy-part-row';
        const left = document.createElement('span');
        left.textContent = `${part.collapsed ? '▸' : '▾'} ${part.name}`;
        left.addEventListener('click', () => {
          part.collapsed = !part.collapsed;
          saveToRust();
          render();
        });
        const actions = document.createElement('span');
        actions.style.cssText = 'display:flex;gap:4px;';
        const assignBtn = document.createElement('button');
        assignBtn.type = 'button';
        assignBtn.className = 'agy-part-btn';
        assignBtn.textContent = '+';
        assignBtn.title = tr('Assign a project to this partition', 'Gán project vào phân vùng này');
        assignBtn.addEventListener('click', (ev) => {
          ev.stopPropagation();
          const projName = window.prompt(
            tr('Project name to assign to "' + part.name + '":', 'Tên project cần gán vào "' + part.name + '":'),
            hostProjs[0]?.id || ''
          );
          const cleanProj = projName ? projName.trim() : '';
          if (!cleanProj || cleanProj === '__proto__' || cleanProj === 'constructor' || cleanProj === 'prototype') return;
          state.projectToPartition[cleanProj] = part.id;
          saveToRust();
          render();
        });
        const delBtn = document.createElement('button');
        delBtn.type = 'button';
        delBtn.className = 'agy-part-btn';
        delBtn.textContent = '×';
        delBtn.title = tr('Delete partition', 'Xoá phân vùng');
        delBtn.addEventListener('click', (ev) => {
          ev.stopPropagation();
          state.partitions = state.partitions.filter((p) => p.id !== part.id);
          for (const [k, v] of Object.entries(state.projectToPartition)) {
            if (v === part.id) delete state.projectToPartition[k];
          }
          saveToRust();
          render();
        });
        actions.appendChild(assignBtn);
        actions.appendChild(delBtn);
        row.appendChild(left);
        row.appendChild(actions);
        grp.appendChild(row);

        if (!part.collapsed) {
          const list = document.createElement('div');
          list.className = 'agy-part-proj-list';
          const assigned = Object.entries(state.projectToPartition).filter(([, pid]) => pid === part.id);
          if (!assigned.length) {
            const empty = document.createElement('div');
            empty.style.cssText = 'font-size:11px;color:#71717a;padding:2px 4px;';
            empty.textContent = tr('Empty — click + to assign project', 'Trống — bấm + để gán project');
            list.appendChild(empty);
          } else {
            for (const [projId] of assigned) {
              const item = document.createElement('div');
              item.className = 'agy-part-proj-item';
              const lbl = document.createElement('span');
              lbl.textContent = projId;
              lbl.addEventListener('click', () => {
                const match = projMap.get(projId);
                if (match && match.el && typeof match.el.click === 'function') {
                  match.el.click();
                }
              });
              const unBtn = document.createElement('button');
              unBtn.type = 'button';
              unBtn.className = 'agy-part-btn';
              unBtn.textContent = '−';
              unBtn.title = tr('Remove from partition', 'Gỡ khỏi phân vùng');
              unBtn.addEventListener('click', (ev) => {
                ev.stopPropagation();
                delete state.projectToPartition[projId];
                saveToRust();
                render();
              });
              item.appendChild(lbl);
              item.appendChild(unBtn);
              list.appendChild(item);
            }
          }
          grp.appendChild(list);
        }
        container.appendChild(grp);
      }
    }

    function applyConfig(next) {
      if (disposed) return;
      if (next && next.projectPartitions === false) {
        if (root.__AGY_CHANNELS__?.teardown) root.__AGY_CHANNELS__.teardown('projectPartitions');
        else dispose();
        return;
      }
      render();
    }

    function dispose() {
      if (disposed) return;
      disposed = true;
      if (scanTimer) { clearInterval(scanTimer); scanTimer = 0; }
      if (container) { container.remove(); container = null; }
      const st = document.getElementById(STYLE_ID);
      if (st) st.remove();
    }

    ensureStyle();
    render();
    loadFromRust();
    scanTimer = setInterval(() => {
      if (!disposed && !document.hidden && (!container || !container.isConnected)) render();
    }, 2000);

    return { applyConfig, dispose };
  }

  if (root.__AGY_CHANNELS__?.register) {
    root.__AGY_CHANNELS__.register('projectPartitions', createPartitionsController);
  } else {
    createPartitionsController();
  }
})(typeof window !== 'undefined' ? window : globalThis);
