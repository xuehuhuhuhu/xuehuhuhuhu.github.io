// 社区交流：发帖 / 点赞 / 评论 / 分类 / 排序
import { store } from '../store.js';
import { api, ApiError } from '../api.js';
import { icon } from '../icons.js';
import { esc, timeAgo, fmtDateTime } from '../utils.js';
import { toast, confirmDialog } from '../ui.js';
import { COMMUNITY_CATEGORIES, STATIC_BUILD } from '../constants.js';

const SHARE_KEY = 'yaowen:shareDraft';

export function render(root, ctx) {
  root.innerHTML = '';
  const container = document.createElement('div');
  container.className = 'view community-view';
  root.appendChild(container);

  let category = '全部';
  let sort = 'latest';
  let categories = COMMUNITY_CATEGORIES.slice();
  let posts = [];
  let total = 0;
  let loading = true;
  let error = '';
  let composerOpen = false;
  let draftTitle = '';
  let draftContent = '';
  let draftCategory = COMMUNITY_CATEGORIES[0];
  let submitting = false;
  let composeError = '';
  const expanded = new Set();
  const commentDrafts = {};
  let prefilledFocus = false;
  const isAuthed = () => store.isAuthed;

  function loginBannerHTML() {
    if (isAuthed()) return '';
    const msg = STATIC_BUILD
      ? '你正在游客模式浏览社区：可以看帖，登录免费账号后即可发帖、点赞、评论（内容只保存在当前浏览器）。'
      : '你正在游客模式浏览社区：可以看帖，登录账号后即可发帖、点赞、评论，还能同步你的学习数据。';
    return `<div class="banner banner-info" style="margin-bottom:16px">
      <span>${icon('info')} ${msg}</span>
      <button type="button" class="btn btn-sm btn-primary" data-community-login>去登录 / 注册</button>
    </div>`;
  }

  function layoutHTML() {
    return `
      <div class="page-head">
        <div>
          <div class="eyebrow">${icon('community')} 研友社区 · 349 自习室</div>
          <h1>一起交流，一起上岸</h1>
          <p class="page-sub">${STATIC_BUILD
            ? '免费网页版：这里是这台浏览器里的本地自习室。发帖、点赞和评论只保存在当前浏览器，不会同步给其他同学；可以把它当作自己的备考树洞和错题讨论记录。'
            : '分享复习经验、讨论题目、找研友打卡、互助资料。发帖、点赞和评论都会保存在本机服务端，和同在这个平台的伙伴实时交流。'}</p>
        </div>
        ${STATIC_BUILD ? `<div class="banner banner-warn" style="margin-bottom:14px"><span>${icon('info')} 当前是免费网页版：社区仅本机可见（保存在当前浏览器的 localStorage 中），换设备或清理浏览器数据后不会保留。</span></div>` : ''}
        <div class="page-actions">
          ${isAuthed() ? `<button type="button" class="btn btn-primary" data-compose="open">${icon('plus')}发布新帖</button>` : ''}
          <button type="button" class="btn btn-secondary" data-community-refresh>${icon('refresh')}刷新</button>
        </div>
      </div>
      ${loginBannerHTML()}
      <div class="community-layout">
        <div class="community-main">
          <div class="community-toolbar">
            <div class="chips-scroll" id="community-cats" aria-label="帖子分类"></div>
            <div class="community-sorts" id="community-sorts" role="group" aria-label="排序方式"></div>
          </div>
          <div id="community-composer-slot"></div>
          <div class="post-list" id="post-list"></div>
        </div>
        <aside class="community-side">
          <div class="card card-pad cs-stats" id="community-stats"></div>
          <div class="card card-pad">
            <h3 style="margin-top:0">${icon('layers')} 按分类看帖</h3>
            <div class="cat-list-mini" id="community-cat-side"></div>
          </div>
          <div class="card card-pad">
            <h3 style="margin-top:0">${icon('shield')} 自习室小约定</h3>
            <ul class="pet-tips-list">
              <li>友善讨论，不发布广告和无关内容；</li>
              <li>讨论题目时带上科目和题号，方便研友定位；</li>
              <li>只删除自己的帖子和评论，种子帖由小助手维护；</li>
              <li>刷题遇到好题，可以用“分享速记”一键发到题目讨论区。</li>
            </ul>
          </div>
        </aside>
      </div>`;
  }

  function renderToolbar() {
    const catsEl = container.querySelector('#community-cats');
    const sortsEl = container.querySelector('#community-sorts');
    if (catsEl) {
      catsEl.innerHTML = ['全部', ...categories].map(c =>
        `<button type="button" class="chip${category === c ? ' active' : ''}" data-cat="${esc(c)}" aria-pressed="${category === c}">${c === '全部' ? '全部' : esc(c)}</button>`
      ).join('');
    }
    if (sortsEl) {
      const sorts = [['latest', '最新'], ['hot', '最热']];
      if (isAuthed()) sorts.push(['mine', '我的帖子']);
      sortsEl.innerHTML = sorts.map(([id, name]) =>
        `<button type="button" class="chip chip-sm${sort === id ? ' active' : ''}" data-sort="${id}" aria-pressed="${sort === id}">${name}</button>`
      ).join('');
    }
    const sideEl = container.querySelector('#community-cat-side');
    if (sideEl) {
      sideEl.innerHTML = ['全部', ...categories].map(c =>
        `<button type="button" class="${category === c ? 'active' : ''}" data-cat="${esc(c)}">${esc(c)}${c === '全部' ? '' : '<span>' + icon('chevronRight') + '</span>'}</button>`
      ).join('');
    }
  }

  function renderStats() {
    const el = container.querySelector('#community-stats');
    if (!el) return;
    const role = isAuthed() ? (store.state.profile.nickname || store.currentUser?.nickname || '已登录') : '游客浏览';
    el.innerHTML = `
      <div class="cs-stat"><strong>${total}</strong><span>全部帖子</span></div>
      <div class="cs-stat"><strong>${posts.length}</strong><span>当前显示</span></div>
      <div class="cs-stat"><strong style="font-size:15px;line-height:1.5">${esc(role)}</strong><span>当前身份</span></div>`;
  }

  function composerHTML() {
    return `<div class="card card-pad post-composer">
      <div class="row-between" style="margin-bottom:8px">
        <h3 style="margin:0">${icon('edit')} 发布新帖</h3>
        <button type="button" class="icon-btn" data-compose="close" aria-label="关闭发帖框">${icon('close')}</button>
      </div>
      <div class="field">
        <label class="field-label">选择分类</label>
        <div class="type-chips">
          ${COMMUNITY_CATEGORIES.map(c => `<button type="button" class="chip${draftCategory === c ? ' active' : ''}" data-compose-cat="${esc(c)}" aria-pressed="${draftCategory === c}">${esc(c)}</button>`).join('')}
        </div>
      </div>
      <div class="field">
        <label class="field-label" for="compose-title">标题</label>
        <input class="input" id="compose-title" maxlength="60" placeholder="一句话说清主题（2–60 字）" value="${esc(draftTitle)}" autocomplete="off">
      </div>
      <div class="field">
        <label class="field-label" for="compose-content">正文</label>
        <textarea class="input textarea" id="compose-content" maxlength="2000" rows="6" placeholder="写下你的经验、问题或打卡计划（5–2000 字）…">${esc(draftContent)}</textarea>
      </div>
      <div class="row-between">
        <span class="text-small muted" id="compose-count">${draftContent.length} / 2000</span>
        <div class="row">
          <button type="button" class="btn btn-ghost" data-compose="close">取消</button>
          <button type="button" class="btn btn-primary" data-compose="submit" id="compose-submit">${icon('send')}发布帖子</button>
        </div>
      </div>
      <div class="form-error${composeError ? '' : ' hidden'}" id="compose-error" role="alert">${esc(composeError)}</div>
    </div>`;
  }

  function renderComposer() {
    const slot = container.querySelector('#community-composer-slot');
    if (!slot) return;
    if (!composerOpen) { slot.innerHTML = ''; return; }
    slot.innerHTML = composerHTML();
    if (prefilledFocus) {
      prefilledFocus = false;
      const input = slot.querySelector('#compose-title');
      if (input && !input.value) input.focus();
      else if (input) input.focus();
    }
  }

  function commentsHTML(p) {
    const list = p.comments.length ? p.comments.map(c => `
      <div class="comment-item" data-comment="${esc(c.id)}">
        <span class="avatar">${esc((c.authorName || '研').slice(0, 1))}</span>
        <div class="ci-body">
          <div class="ci-head">
            <strong>${esc(c.authorName)}</strong>
            <time title="${esc(fmtDateTime(c.createdAt))}">${esc(timeAgo(c.createdAt))}</time>
            ${c.mine ? `<button type="button" class="ci-del" data-comment-del="${esc(c.id)}">删除</button>` : ''}
          </div>
          <div class="ci-text">${esc(c.content)}</div>
        </div>
      </div>`).join('') : `<div class="comment-empty">还没有评论，来坐第一个沙发吧～</div>`;
    const form = isAuthed()
      ? `<form class="comment-form" data-comment-form="${esc(p.id)}">
          <input class="input" data-comment-input="${esc(p.id)}" maxlength="500" placeholder="友善回复一下…" value="${esc(commentDrafts[p.id] || '')}" autocomplete="off" aria-label="写评论">
          <button type="submit" class="btn btn-primary btn-sm">${icon('send')}发送</button>
        </form>`
      : `<div class="comment-form"><span class="text-small muted" style="flex:1">登录后即可参与评论</span><button type="button" class="btn btn-primary btn-sm" data-community-login>去登录</button></div>`;
    return `<div class="comments-box">
      <div class="comments-title">${icon('message')} 评论 · ${p.comments.length}</div>
      <div class="comment-list">${list}</div>
      ${form}
    </div>`;
  }

  function postHTML(p) {
    const open = expanded.has(p.id);
    return `<article class="post-card card" data-post="${esc(p.id)}">
      <div class="post-head">
        <span class="avatar" aria-hidden="true">${esc((p.authorName || '研').slice(0, 1))}</span>
        <div class="ph-meta">
          <span class="ph-name">${esc(p.authorName)}${p.mine ? ' <span class="badge badge-accent">我</span>' : ''}${p.authorIsSystem ? ' <span class="badge badge-soft">小助手</span>' : ''}</span>
          <span class="ph-time" title="${esc(fmtDateTime(p.createdAt))}">${esc(timeAgo(p.createdAt))}</span>
        </div>
        <span class="badge badge-plain">${esc(p.category)}</span>
      </div>
      <h3 class="post-title">${esc(p.title)}</h3>
      <div class="post-content">${esc(p.content).replace(/\n/g, '<br>')}</div>
      <div class="post-actions">
        <button type="button" class="post-action-btn${p.liked ? ' liked' : ''}" data-post-act="like" aria-pressed="${!!p.liked}" aria-label="点赞">
          ${icon('heart')}<span>${p.likeCount}</span> 赞
        </button>
        <button type="button" class="post-action-btn${open ? ' liked' : ''}" data-post-act="toggle-comments" aria-expanded="${open}">
          ${icon('message')}<span>${p.comments.length}</span> 评论
        </button>
        ${p.mine ? `<button type="button" class="post-action-btn danger" data-post-act="delete-post">${icon('trash')}删除</button>` : ''}
      </div>
      ${open ? commentsHTML(p) : ''}
    </article>`;
  }

  function renderList() {
    const el = container.querySelector('#post-list');
    if (!el) return;
    if (loading) {
      el.innerHTML = `<div class="card card-pad empty"><div class="spinner"></div><p>正在加载自习室的帖子…</p></div>`;
      return;
    }
    if (error) {
      el.innerHTML = `<div class="card card-pad empty"><div class="empty-emoji">📡</div><h3>帖子加载失败</h3><p>${esc(error)}</p><button type="button" class="btn btn-primary" data-community-refresh>${icon('refresh')}重新加载</button></div>`;
      return;
    }
    if (!posts.length) {
      const msg = sort === 'mine' ? '你还没有发过帖子，来发第一帖吧！' : (category !== '全部' ? '这个分类下还没有帖子，换个分类或发第一帖吧。' : '自习室还很安静，来发第一帖吧！');
      el.innerHTML = `<div class="card card-pad empty"><div class="empty-emoji">🌱</div><h3>这里空空的</h3><p>${msg}</p>${isAuthed() ? `<button type="button" class="btn btn-primary" data-compose="open">${icon('plus')}发布新帖</button>` : ''}</div>`;
      return;
    }
    el.innerHTML = posts.map(postHTML).join('');
  }

  function renderAll() {
    renderToolbar();
    renderStats();
    renderComposer();
    renderList();
  }

  async function load() {
    loading = true;
    error = '';
    renderList();
    try {
      const params = { sort };
      if (category !== '全部') params.category = category;
      const res = await api.getCommunity(params);
      if (ctx.signal.aborted) return;
      posts = Array.isArray(res.posts) ? res.posts : [];
      total = typeof res.total === 'number' ? res.total : posts.length;
      if (Array.isArray(res.categories) && res.categories.length) categories = res.categories;
      loading = false;
      renderToolbar();
      renderStats();
      renderList();
    } catch (err) {
      if (ctx.signal.aborted) return;
      loading = false;
      error = err instanceof ApiError ? err.message : (err && err.message) || '网络异常，请稍后重试';
      renderList();
    }
  }

  function replacePost(updated) {
    if (!updated || !updated.id) return;
    const i = posts.findIndex(p => p.id === updated.id);
    if (i >= 0) posts[i] = updated; else posts.unshift(updated);
  }

  function resetComposer() {
    composerOpen = false;
    draftTitle = '';
    draftContent = '';
    draftCategory = COMMUNITY_CATEGORIES[0];
    composeError = '';
    submitting = false;
  }

  function openComposer(prefill) {
    if (!isAuthed()) {
      toast('登录后才能发帖哦，先去登录 / 注册吧', 'info');
      return;
    }
    if (prefill) {
      draftTitle = String(prefill.title || '').slice(0, 60);
      draftContent = String(prefill.content || '').slice(0, 2000);
      draftCategory = COMMUNITY_CATEGORIES.includes(prefill.category) ? prefill.category : COMMUNITY_CATEGORIES[0];
    }
    composerOpen = true;
    composeError = '';
    renderComposer();
    const el = container.querySelector('.post-composer');
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    const input = container.querySelector('#compose-title');
    if (input) input.focus({ preventScroll: true });
  }

  async function submitComposer() {
    if (submitting) return;
    if (!isAuthed()) { toast('请先登录后再发帖', 'info'); return; }
    const title = draftTitle.trim();
    const body = draftContent.trim();
    const errEl = container.querySelector('#compose-error');
    let msg = '';
    if (title.length < 2) msg = '标题至少需要 2 个字';
    else if (title.length > 60) msg = '标题最多 60 个字';
    else if (body.length < 5) msg = '正文至少需要 5 个字，多写一点方便研友理解';
    else if (body.length > 2000) msg = '正文最多 2000 个字';
    if (msg) {
      composeError = msg;
      if (errEl) { errEl.textContent = msg; errEl.classList.remove('hidden'); }
      return;
    }
    composeError = '';
    if (errEl) errEl.classList.add('hidden');
    submitting = true;
    const btn = container.querySelector('#compose-submit');
    if (btn) { btn.disabled = true; btn.innerHTML = icon('refresh') + '发布中…'; }
    try {
      const res = await api.createPost({ title, content: body, category: draftCategory });
      if (ctx.signal.aborted) return;
      submitting = false;
      resetComposer();
      renderComposer();
      toast('发布成功！已出现在最新帖子里', 'success');
      // 确保新帖可见：切回全部 + 最新
      category = '全部';
      sort = 'latest';
      loading = true;
      renderToolbar();
      renderList();
      try {
        const list = await api.getCommunity({ sort: 'latest' });
        if (ctx.signal.aborted) return;
        posts = Array.isArray(list.posts) ? list.posts : [];
        total = typeof list.total === 'number' ? list.total : posts.length;
        if (!posts.some(p => p.id === res.post?.id) && res.post) { posts.unshift(res.post); total += 1; }
        loading = false;
        renderToolbar();
        renderStats();
        renderList();
      } catch (err) {
        // 已发布成功，只是刷新列表失败：把新帖直接插入本地列表
        if (res.post) { posts = [res.post, ...posts]; total += 1; }
        loading = false;
        renderStats();
        renderList();
        toast('帖子已发布，但刷新列表失败，可点击刷新重试', 'info');
      }
    } catch (err) {
      if (ctx.signal.aborted) return;
      submitting = false;
      msg = err instanceof ApiError ? err.message : '发布失败，请检查网络后重试';
      composeError = msg;
      const e2 = container.querySelector('#compose-error');
      if (e2) { e2.textContent = msg; e2.classList.remove('hidden'); }
      const b2 = container.querySelector('#compose-submit');
      if (b2) { b2.disabled = false; b2.innerHTML = icon('send') + '发布帖子'; }
      toast(msg, 'error');
    }
  }

  function findPostInState(postId) {
    return posts.find(p => p.id === postId) || null;
  }

  async function doLike(postId, btn) {
    if (!isAuthed()) { toast('登录后就可以给帖子点赞啦', 'info'); return; }
    if (btn) btn.disabled = true;
    try {
      const res = await api.toggleLike(postId);
      if (ctx.signal.aborted) return;
      replacePost(res.post);
      renderList();
      renderStats();
    } catch (err) {
      if (ctx.signal.aborted) return;
      if (btn) btn.disabled = false;
      toast(err instanceof ApiError ? err.message : '点赞失败，请稍后重试', 'error');
    }
  }

  async function doDeletePost(postId) {
    const p = findPostInState(postId);
    const ok = await confirmDialog({
      title: '删除这条帖子？',
      message: '删除后帖子和它下面的评论都会消失，且无法恢复。',
      confirmText: '删除帖子', danger: true,
    });
    if (!ok) return;
    try {
      await api.deletePost(postId);
      if (ctx.signal.aborted) return;
      posts = posts.filter(x => x.id !== postId);
      total = Math.max(0, total - 1);
      expanded.delete(postId);
      delete commentDrafts[postId];
      renderList();
      renderStats();
      toast('帖子已删除', 'success');
    } catch (err) {
      if (ctx.signal.aborted) return;
      toast(err instanceof ApiError ? err.message : '删除失败，请稍后重试', 'error');
    }
  }

  async function submitComment(postId, inputEl) {
    if (!isAuthed()) { toast('请先登录后再评论', 'info'); return; }
    const p = findPostInState(postId);
    const content = ((inputEl && inputEl.value) || commentDrafts[postId] || '').trim();
    if (!content) { toast('评论内容不能为空', 'info'); if (inputEl) inputEl.focus(); return; }
    if (content.length > 500) { toast('评论最多 500 字', 'info'); return; }
    commentDrafts[postId] = content;
    const form = inputEl ? inputEl.closest('form') : null;
    const btn = form ? form.querySelector('button[type="submit"]') : null;
    if (btn) btn.disabled = true;
    try {
      const res = await api.addComment(postId, content);
      if (ctx.signal.aborted) return;
      replacePost(res.post);
      commentDrafts[postId] = '';
      expanded.add(postId);
      renderList();
      renderStats();
      toast('评论已发布', 'success');
    } catch (err) {
      if (ctx.signal.aborted) return;
      if (btn) btn.disabled = false;
      if (inputEl) inputEl.value = content;
      toast(err instanceof ApiError ? err.message : '评论失败，请稍后重试', 'error');
    }
  }

  async function doDeleteComment(postId, commentId) {
    const ok = await confirmDialog({ title: '删除这条评论？', message: '删除后无法恢复。', confirmText: '删除评论', danger: true });
    if (!ok) return;
    try {
      const res = await api.deleteComment(postId, commentId);
      if (ctx.signal.aborted) return;
      replacePost(res.post);
      expanded.add(postId);
      renderList();
      renderStats();
      toast('评论已删除', 'success');
    } catch (err) {
      if (ctx.signal.aborted) return;
      toast(err instanceof ApiError ? err.message : '删除失败，请稍后重试', 'error');
    }
  }

  container.addEventListener('click', e => {
    const loginBtn = e.target.closest('[data-community-login]');
    if (loginBtn) {
      ctx.navigate('/login');
      return;
    }
    const refreshBtn = e.target.closest('[data-community-refresh]');
    if (refreshBtn) { load(); return; }
    const composeBtn = e.target.closest('[data-compose]');
    if (composeBtn) {
      const act = composeBtn.dataset.compose;
      if (act === 'open') openComposer();
      else if (act === 'close') {
        if (draftTitle.trim() || draftContent.trim()) {
          confirmDialog({ title: '放弃这次编辑？', message: '已填写的标题和正文不会保留。', confirmText: '放弃编辑', danger: true }).then(ok => {
            if (ok) { resetComposer(); renderComposer(); }
          });
        } else { resetComposer(); renderComposer(); }
      } else if (act === 'submit') submitComposer();
      return;
    }
    const composeCat = e.target.closest('[data-compose-cat]');
    if (composeCat) {
      draftCategory = composeCat.dataset.composeCat;
      container.querySelectorAll('[data-compose-cat]').forEach(b => {
        const on = b.dataset.composeCat === draftCategory;
        b.classList.toggle('active', on);
        b.setAttribute('aria-pressed', String(on));
      });
      return;
    }
    const catBtn = e.target.closest('[data-cat]');
    if (catBtn) {
      const c = catBtn.dataset.cat;
      if (c === category) return;
      category = c;
      renderToolbar();
      load();
      return;
    }
    const sortBtn = e.target.closest('[data-sort]');
    if (sortBtn) {
      const s = sortBtn.dataset.sort;
      if (s === sort) return;
      sort = s;
      renderToolbar();
      load();
      return;
    }
    const delComment = e.target.closest('[data-comment-del]');
    if (delComment) {
      const card = delComment.closest('[data-post]');
      if (card) doDeleteComment(card.dataset.post, delComment.dataset.commentDel);
      return;
    }
    const postAct = e.target.closest('[data-post-act]');
    if (postAct) {
      const card = postAct.closest('[data-post]');
      if (!card) return;
      const postId = card.dataset.post;
      const act = postAct.dataset.postAct;
      if (act === 'like') doLike(postId, postAct);
      else if (act === 'toggle-comments') {
        if (expanded.has(postId)) expanded.delete(postId); else expanded.add(postId);
        renderList();
        if (expanded.has(postId)) {
          const input = container.querySelector(`[data-comment-input="${postId}"]`);
          if (input) input.focus();
        }
      } else if (act === 'delete-post') doDeletePost(postId);
    }
  });

  container.addEventListener('input', e => {
    const t = e.target;
    if (!t) return;
    if (t.id === 'compose-title') { draftTitle = t.value.slice(0, 60); composeError = ''; const el = container.querySelector('#compose-error'); if (el) el.classList.add('hidden'); }
    else if (t.id === 'compose-content') {
      draftContent = t.value.slice(0, 2000);
      const c = container.querySelector('#compose-count');
      if (c) c.textContent = draftContent.length + ' / 2000';
    } else if (t.dataset && t.dataset.commentInput) {
      commentDrafts[t.dataset.commentInput] = t.value;
    }
  });

  container.addEventListener('submit', e => {
    const form = e.target.closest('[data-comment-form]');
    if (!form) return;
    e.preventDefault();
    const postId = form.dataset.commentForm;
    const input = form.querySelector('[data-comment-input]');
    submitComment(postId, input);
  });

  container.addEventListener('keydown', e => {
    if (e.key !== 'Enter' || e.isComposing) return;
    const t = e.target;
    if (t && t.id === 'compose-title' && !e.shiftKey) {
      e.preventDefault();
      const ta = container.querySelector('#compose-content');
      if (ta) ta.focus();
    }
  });

  ctx.signal.addEventListener('abort', () => { posts = []; });

  // 从刷题页“分享速记”带来的草稿
  let sharedDraft = null;
  try {
    const raw = sessionStorage.getItem(SHARE_KEY);
    if (raw) {
      const d = JSON.parse(raw);
      if (d && typeof d === 'object' && (d.title || d.content)) sharedDraft = d;
    }
  } catch (err) { sharedDraft = null; }
  if (ctx.query.compose === '1') {
    try { history.replaceState(null, '', '#/community'); } catch (err) { /* ignore */ }
  }
  if (sharedDraft) {
    if (isAuthed()) {
      try { sessionStorage.removeItem(SHARE_KEY); } catch (err) { /* ignore */ }
      draftTitle = String(sharedDraft.title || '').slice(0, 60);
      draftContent = String(sharedDraft.content || '').slice(0, 2000);
      draftCategory = COMMUNITY_CATEGORIES.includes(sharedDraft.category) ? sharedDraft.category : COMMUNITY_CATEGORIES[0];
      composerOpen = true;
      prefilledFocus = true;
    } else {
      toast('分享内容已暂存，登录账号后回到社区即可继续发布', 'info', 3600);
    }
  } else if (ctx.query.compose === '1' && isAuthed()) {
    composerOpen = true;
    prefilledFocus = true;
  }

  container.innerHTML = layoutHTML();
  renderToolbar();
  renderStats();
  renderComposer();
  renderList();
  load();
}
