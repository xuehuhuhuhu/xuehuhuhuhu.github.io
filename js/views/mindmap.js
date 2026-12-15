// 思维导图：基于成熟开源库 jsMind 的只读知识骨架 + 个人批注
import { store } from '../store.js';
import { icon } from '../icons.js';
import { esc } from '../utils.js';
import { toast } from '../ui.js';
import { STATIC_BUILD } from '../constants.js';

function ensureNodeIds(node, prefix, counter) {
  if (!node.id) node.id = prefix + '-' + (counter.n++);
  for (const c of (node.children || [])) ensureNodeIds(c, prefix, counter);
  return node;
}

function countNodes(node) {
  if (!node) return 0;
  let n = 1;
  for (const c of (node.children || [])) n += countNodes(c);
  return n;
}

export function render(root, ctx) {
  const maps = store.mindmaps || [];
  if (!maps.length) {
    root.innerHTML = '<div class="view mindmap-view"><div class="card card-pad empty"><div class="empty-emoji">🗺️</div><h3>思维导图数据为空</h3><p>请刷新页面重试。</p></div></div>';
    return;
  }
  const map = maps.find(m => m.id === ctx.query.map) || maps[0];

  root.innerHTML = '';
  const container = document.createElement('div');
  container.className = 'view mindmap-view';
  root.appendChild(container);

  let jm = null;
  let full = false;
  let noteTimer = null;
  let noteStatusTimer = null;

  function noteText() {
    return (store.state.mindmaps && store.state.mindmaps.notes && store.state.mindmaps.notes[map.id]) || '';
  }

  function layoutHTML() {
    const idx = maps.findIndex(m => m.id === map.id);
    return `
      <div class="page-head">
        <div>
          <div class="eyebrow">${icon('mindmap')} 思维导图 · 知识骨架</div>
          <h1>把 349 知识连成一张网</h1>
          <p class="page-sub">使用成熟开源思维导图引擎 jsMind 本地渲染：支持缩放、折叠/展开、居中定位；每张图都可以写下只属于你的复习批注。</p>
        </div>
        <div class="page-actions">
          <a class="btn btn-secondary" href="#/notes?tab=terms">${icon('notes')}去背名词解释</a>
        </div>
      </div>
      <div class="mindmap-layout">
        <aside class="mindmap-side" aria-label="思维导图列表">
          ${maps.map((m, i) => `<button type="button" class="map-item${m.id === map.id ? ' active' : ''}" data-map="${esc(m.id)}">
            <span class="map-count">MAP ${String(i + 1).padStart(2, '0')} · ${countNodes(m.root)} 个节点</span>
            <strong>${esc(m.title)}</strong>
            <small>${esc(m.description || m.tag || '')}</small>
          </button>`).join('')}
        </aside>
        <div class="mindmap-main">
          <div class="card mindmap-head-card">
            <div>
              <div class="eyebrow">${icon('sparkles')} ${esc(map.tag || '知识地图')} · 第 ${idx + 1} / ${maps.length} 张</div>
              <h2>${esc(map.title)}</h2>
              <p>${esc(map.description || '')}</p>
            </div>
            <div class="mindmap-toolbar" role="toolbar" aria-label="思维导图工具栏">
              <button type="button" class="btn btn-sm btn-secondary" data-mm="zoom-in" title="放大">${icon('zoomIn')}放大</button>
              <button type="button" class="btn btn-sm btn-secondary" data-mm="zoom-out" title="缩小">${icon('zoomOut')}缩小</button>
              <button type="button" class="btn btn-sm btn-secondary" data-mm="expand">${icon('expand')}全部展开</button>
              <button type="button" class="btn btn-sm btn-secondary" data-mm="collapse">${icon('collapse')}收起到主干</button>
              <button type="button" class="btn btn-sm btn-secondary" data-mm="center">${icon('target')}回到中心</button>
              <button type="button" class="btn btn-sm btn-${full ? 'primary' : 'ghost'}" data-mm="fullscreen">${icon('expand')}${full ? '退出全屏' : '全屏查看'}</button>
            </div>
          </div>
          <div class="card mindmap-canvas-card${full ? ' jsMind-full-window fullscreen' : ''}" id="mindmap-card">
            ${full ? `<button type="button" class="btn btn-primary btn-sm mm-exit-full" data-mm="fullscreen">${icon('close')}退出全屏</button>` : ''}
            <div class="mindmap-canvas" id="mindmap-canvas" aria-label="${esc(map.title)} 思维导图"></div>
            <div class="mindmap-hint">
              <span>${icon('info')} 提示：点击节点可选中；点节点旁的 "+" / "-" 展开或收起分支；使用上方工具栏调整缩放，或点“回到中心”复位。</span>
              <span class="badge badge-plain">引擎：jsMind 开源思维导图库</span>
            </div>
          </div>
          <div class="card mindmap-notes-card">
            <div class="row-between" style="gap:8px;flex-wrap:wrap">
              <div>
                <h3>${icon('edit')} 我的复习批注 · ${esc(map.title)}</h3>
                <span class="text-small muted">${STATIC_BUILD ? '只保存在当前浏览器里，不会影响别人。' : '只保存在当前账号的本机与同步数据中，不会影响别人。'}</span>
              </div>
              <span class="badge badge-soft" id="mm-note-status">输入后自动保存</span>
            </div>
            <textarea class="input textarea" id="mm-notes" maxlength="3000" placeholder="写下这张图的记忆口诀、易混点、做题踩坑提醒…">${esc(noteText())}</textarea>
          </div>
        </div>
      </div>`;
  }

  function initMindmap() {
    const canvasEl = container.querySelector('#mindmap-canvas');
    if (!canvasEl) return;
    const Ctor = window.jsMind;
    if (typeof Ctor !== 'function') {
      canvasEl.innerHTML = '<div class="empty" style="padding:40px 20px"><div class="empty-emoji">🧩</div><h3>思维导图引擎未加载</h3><p>请确认 /vendor/jsmind/jsmind.js 可访问后刷新页面。</p></div>';
      return;
    }
    try {
      jm = new Ctor({
        container: canvasEl,
        editable: false,
        theme: 'primary',
        view: { hmargin: 50, vmargin: 40, line_width: 2, line_color: 'rgba(120,120,120,.55)', draggable: true, hide_scrollbars_when_draggable: false },
      });
      const rootData = ensureNodeIds(JSON.parse(JSON.stringify(map.root)), map.id, { n: 1 });
      jm.show({ meta: { name: map.title, author: '药丸星球 · 349', version: '1.0' }, format: 'node_tree', data: rootData });
    } catch (err) {
      console.error('[mindmap] jsMind init failed', err);
      canvasEl.innerHTML = '<div class="empty" style="padding:40px 20px"><div class="empty-emoji">😵</div><h3>思维导图渲染失败</h3><p>请刷新页面重试。</p></div>';
      jm = null;
    }
  }

  function doAction(act) {
    if (act === 'fullscreen') {
      full = !full;
      paint();
      return;
    }
    if (act === 'notes-focus') return;
    if (!jm) { toast('思维导图还没准备好，请稍候', 'info'); return; }
    try {
      if (act === 'zoom-in') jm.view.zoom_in();
      else if (act === 'zoom-out') jm.view.zoom_out();
      else if (act === 'expand') jm.expand_all();
      else if (act === 'collapse') jm.collapse_all();
      else if (act === 'center') { jm.scroll_node_to_center(jm.get_root()); }
    } catch (err) {
      console.warn('[mindmap] action failed', act, err);
      toast('操作失败，请再试一次', 'error');
    }
  }

  function paint() {
    container.innerHTML = layoutHTML();
    initMindmap();
    if (full) {
      const closeBtn = container.querySelector('[data-mm="fullscreen"]');
      if (closeBtn) closeBtn.focus();
    }
  }

  function scheduleNoteSave(value) {
    const statusEl = container.querySelector('#mm-note-status');
    if (statusEl) { statusEl.textContent = '保存中…'; statusEl.className = 'badge badge-warn'; }
    if (noteTimer) clearTimeout(noteTimer);
    noteTimer = setTimeout(() => {
      noteTimer = null;
      store.update(s => {
        s.mindmaps.notes[map.id] = value;
      });
      const el = container.querySelector('#mm-note-status');
      if (el) { el.textContent = '已自动保存'; el.className = 'badge badge-ok'; }
    }, 300);
  }

  const onResize = () => {
    if (!jm) return;
    try { jm.resize(); } catch (err) { /* ignore */ }
  };
  window.addEventListener('resize', onResize);
  ctx.signal.addEventListener('abort', () => {
    window.removeEventListener('resize', onResize);
    if (noteTimer) {
      clearTimeout(noteTimer); noteTimer = null;
      const ta = container.querySelector('#mm-notes');
      if (ta) store.update(s => { s.mindmaps.notes[map.id] = ta.value; });
    }
    if (noteStatusTimer) clearTimeout(noteStatusTimer);
    jm = null;
  });

  container.addEventListener('click', e => {
    const mapBtn = e.target.closest('[data-map]');
    if (mapBtn) {
      const id = mapBtn.dataset.map;
      if (id !== map.id) ctx.navigate('/mindmaps?map=' + encodeURIComponent(id));
      return;
    }
    const actBtn = e.target.closest('[data-mm]');
    if (actBtn) doAction(actBtn.dataset.mm);
  });
  container.addEventListener('input', e => {
    if (e.target && e.target.id === 'mm-notes') scheduleNoteSave(e.target.value.slice(0, 3000));
  });
  const onKeydown = (e) => {
    if (e.key === 'Escape' && full) {
      e.preventDefault();
      full = false;
      paint();
    }
  };
  window.addEventListener('keydown', onKeydown);
  ctx.signal.addEventListener('abort', () => window.removeEventListener('keydown', onKeydown));

  paint();
}
