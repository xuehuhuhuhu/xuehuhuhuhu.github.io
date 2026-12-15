/* 药丸星球 · 349 —— 应用入口：启动、外壳、路由与全局事件 */
import { store } from './store.js';
import { icon } from './icons.js';
import { esc, todayKey } from './utils.js';
import { toast } from './ui.js';
import { loadCachedAppearance, applyStateAppearance, openAppearanceModal } from './appearance.js';
import { renderPetSVG, PET_META } from './pets-data.js';
import { APP_NAME, APP_VERSION, STATIC_BUILD } from './constants.js';
import { initPWA, PWA } from './pwa.js';

import { render as renderLogin } from './views/login.js';
import { render as renderOnboard } from './views/onboard.js';
import { render as renderHome } from './views/home.js';
import { render as renderPractice, renderQuiz } from './views/practice.js';
import { render as renderNotes } from './views/notes.js';
import { render as renderDaily } from './views/daily.js';
import { render as renderGames } from './views/games.js';
import { render as renderPets } from './views/pets.js';
import { render as renderMindmap } from './views/mindmap.js';
import { render as renderCommunity } from './views/community.js';
import { render as renderProfile } from './views/profile.js';

const appRoot = document.getElementById('app');

/* ---------- 元信息 ---------- */
const NAV_GROUPS = [
  {
    label: '学习',
    items: [
      { href: '/home', icon: 'home', label: '首页' },
      { href: '/practice', icon: 'practice', label: '刷题中心' },
      { href: '/notes', icon: 'notes', label: '速记本', badgeId: 'nav-notes-badge' },
    ],
  },
  {
    label: '成长与陪伴',
    items: [
      { href: '/daily', icon: 'daily', label: '每日速递', dotId: 'nav-daily-dot' },
      { href: '/games', icon: 'games', label: '英语小游戏' },
      { href: '/pets', icon: 'pets', label: '宠物乐园' },
      { href: '/mindmaps', icon: 'mindmap', label: '思维导图' },
      { href: '/community', icon: 'community', label: '研友社区' },
    ],
  },
];

const ROUTE_META = {
  home: { title: '首页', sub: '今天也要稳步推进 349', nav: '/home' },
  welcome: { title: '欢迎加入', sub: '先认识一下你和你的像素伙伴', nav: '' },
  practice: { title: '刷题中心', sub: '按科目和题型练习 · 答完即看答案', nav: '/practice' },
  quiz: { title: '答题中', sub: '每题判对错 · 顺手记速记', nav: '/practice' },
  notes: { title: '速记本', sub: '名词解释翻转卡 · 错题本 · 收藏', nav: '/notes' },
  daily: { title: '每日速递', sub: '每天 5 条：药学 + AI', nav: '/daily' },
  games: { title: '英语小游戏', sub: '词语接龙 · 故事背单词', nav: '/games' },
  pets: { title: '宠物乐园', sub: '答题攒星粮，喂养你的像素伙伴', nav: '/pets' },
  mindmaps: { title: '思维导图', sub: '七张知识骨架图 · 可写个人批注', nav: '/mindmaps' },
  community: { title: '研友社区', sub: '分享经验、讨论题目、找搭子', nav: '/community' },
  profile: { title: '个人中心', sub: '学习数据、外观与同步', nav: '/profile' },
};

const PATH_ROUTES = {
  '/home': 'home',
  '/welcome': 'welcome',
  '/practice': 'practice',
  '/practice/quiz': 'quiz',
  '/notes': 'notes',
  '/daily': 'daily',
  '/games': 'games',
  '/pets': 'pets',
  '/mindmaps': 'mindmaps',
  '/community': 'community',
  '/profile': 'profile',
};

const RENDERERS = {
  welcome: renderOnboard,
  home: renderHome,
  practice: renderPractice,
  quiz: renderQuiz,
  notes: renderNotes,
  daily: renderDaily,
  games: renderGames,
  pets: renderPets,
  mindmaps: renderMindmap,
  community: renderCommunity,
  profile: renderProfile,
};

/* ---------- 运行状态 ---------- */
let initialized = false;
let listenersBound = false;
let shell = null;            // 常驻壳 DOM 引用
let currentAbort = null;    // 当前视图的 AbortController
let currentRouteKey = '';    // 当前渲染的路由 key（path?query）
let redirecting = false;

/* ---------- 工具 ---------- */
function parseHash() {
  let raw = location.hash || '';
  if (raw === '#' || raw === '#/') raw = '#/home';
  raw = raw.replace(/^#/, '');
  const qIndex = raw.indexOf('?');
  let path = qIndex >= 0 ? raw.slice(0, qIndex) : raw;
  const qs = qIndex >= 0 ? raw.slice(qIndex + 1) : '';
  if (!path.startsWith('/')) path = '/' + path;
  // 去掉多余斜杠和末尾斜杠（保留根）
  path = path.replace(/\/{2,}/g, '/');
  if (path.length > 1) path = path.replace(/\/+$/, '');
  const query = {};
  if (qs) {
    new URLSearchParams(qs).forEach((value, key) => { query[key] = value; });
  }
  const segments = path.split('/').filter(Boolean);
  const key = path + (qs ? '?' + qs : '');
  return { path, query, segments, key };
}

function makeCtx(route, signal) {
  return {
    path: route.path,
    query: { ...route.query },
    segments: route.segments,
    signal,
    navigate: navigate,
    reload: () => route(),
  };
}

function navigate(path) {
  const raw = String(path == null ? '/home' : path);
  if (raw.startsWith('#')) {
    const target = raw;
    if (location.hash === target) route();
    else location.hash = target;
    return;
  }
  const normalized = raw.startsWith('/') ? raw : '/' + raw;
  const target = '#' + normalized;
  if (location.hash === target) route();
  else location.hash = target;
}

function redirectTo(path, replace = true) {
  const target = '#' + (path.startsWith('/') ? path : '/' + path);
  if (location.hash === target) {
    route();
    return;
  }
  if (replace) location.replace(target);
  else location.hash = target;
}

function hasSession() {
  return !!(store.auth && (store.auth.guest || (store.auth.user && !store.auth.guest)));
}

function abortCurrent() {
  if (currentAbort) {
    try { currentAbort.abort(); } catch (e) { /* noop */ }
    currentAbort = null;
  }
}

/* ---------- 路由 ---------- */
function route() {
  if (!initialized) return;
  abortCurrent();
  const r = parseHash();

  // 未登录：只允许登录页
  if (!hasSession()) {
    if (r.path !== '/login') {
      redirecting = true;
      redirectTo('/login');
      return;
    }
    renderLoginPage(r);
    return;
  }

  // 登录页：真实账号回首页；游客允许查看登录页以便切换账号
  if (r.path === '/login') {
    if (store.isAuthed) {
      redirecting = true;
      redirectTo('/home');
      return;
    }
    renderLoginPage(r);
    return;
  }

  // 未完成引导强制去 /welcome
  if (!store.state || !store.state.onboarded) {
    if (r.path !== '/welcome') {
      redirecting = true;
      redirectTo('/welcome');
      return;
    }
    renderShellView('welcome', r);
    return;
  }
  if (r.path === '/welcome') {
    redirecting = true;
    redirectTo('/home');
    return;
  }

  const name = PATH_ROUTES[r.path];
  if (!name) {
    redirecting = true;
    redirectTo('/home');
    return;
  }
  if (r.key === currentRouteKey && shell && appRoot.contains(shell.root)) {
    // 同一路由重复触发（例如相同 hash 点击）：仍然重绘视图，保证状态最新
  }
  renderShellView(name, r);
}

function renderFatalInline(viewRoot, err) {
  viewRoot.innerHTML = '<div class="view"><div class="card card-pad empty">'
    + '<div class="empty-emoji">🛠️</div>'
    + '<h2>页面开小差了</h2>'
    + '<p class="muted">' + esc(err && err.message ? err.message : '视图渲染失败') + '</p>'
    + '<button type="button" class="btn btn-primary" id="view-retry-btn">重试</button>'
    + '</div></div>';
  const btn = viewRoot.querySelector('#view-retry-btn');
  if (btn) btn.addEventListener('click', () => route());
}

function renderLoginPage(r) {
  if (shell) closeSidebar();
  abortCurrent();
  currentRouteKey = r.key;
  appRoot.innerHTML = '';
  document.title = '登录 · ' + APP_NAME;
  const ac = new AbortController();
  currentAbort = ac;
  try {
    renderLogin(appRoot, makeCtx(r, ac.signal));
  } catch (err) {
    console.error('渲染登录页失败', err);
    appRoot.innerHTML = '<div class="boot-screen"><div class="boot-logo">' + icon('cap') + '</div>'
      + '<p>登录页加载失败：' + esc(err && err.message ? err.message : String(err)) + '</p>'
      + '<button type="button" class="btn btn-primary" id="login-retry-btn">刷新页面</button></div>';
    const btn = document.getElementById('login-retry-btn');
    if (btn) btn.addEventListener('click', () => location.reload());
  }
}

function renderShellView(name, r) {
  const s = ensureShell();
  if (s.root.parentNode !== appRoot) {
    appRoot.innerHTML = '';
    appRoot.appendChild(s.root);
  } else if (appRoot.childNodes.length > 1) {
    // 清理壳以外的残留节点
    Array.from(appRoot.childNodes).forEach((node) => {
      if (node !== s.root) node.remove();
    });
  }

  const meta = ROUTE_META[name] || ROUTE_META.home;
  s.titleEl.textContent = meta.title;
  s.subEl.textContent = meta.sub;
  setActiveNav(meta.nav);
  closeSidebar();
  updateShellChrome();
  updateSyncChip();
  document.title = meta.title + ' · ' + APP_NAME + ' 349';

  currentRouteKey = r.key;
  currentAbort = new AbortController();
  const ctx = makeCtx(r, currentAbort.signal);
  s.viewRoot.innerHTML = '';
  try {
    const renderer = RENDERERS[name];
    if (typeof renderer !== 'function') throw new Error('未知页面：' + name);
    renderer(s.viewRoot, ctx);
  } catch (err) {
    console.error('渲染视图失败：' + name, err);
    renderFatalInline(s.viewRoot, err);
  }
  try { window.scrollTo(0, 0); } catch (e) { /* noop */ }
  if (name === 'home' || name === 'practice' || name === 'welcome') {
    // 视图渲染后可能更新了 store（如同步错误态），刷新壳徽标
    updateShellChrome();
  }
}

/* ---------- 外壳 ---------- */
function navItemHTML(item) {
  const extra = (item.badgeId ? '<span class="nav-badge" id="' + item.badgeId + '" hidden></span>' : '')
    + (item.dotId ? '<span class="nav-dot" id="' + item.dotId + '" hidden title="今日速递还没读完"></span>' : '');
  return '<a class="nav-item" href="#' + item.href + '" data-nav="' + item.href + '">'
    + '<span class="nav-ico">' + icon(item.icon) + '</span>'
    + '<span class="nav-label">' + esc(item.label) + '</span>'
    + (extra ? '<span class="nav-extras" style="display:inline-flex;align-items:center;gap:6px;">' + extra + '</span>' : '')
    + '</a>';
}

function buildShell() {
  const root = document.createElement('div');
  root.className = 'shell';
  const navHTML = NAV_GROUPS.map((group) => (
    '<div class="nav-group-label">' + esc(group.label) + '</div>'
    + '<nav class="nav-list" aria-label="' + esc(group.label) + '">'
    + group.items.map(navItemHTML).join('')
    + '</nav>'
  )).join('');

  root.innerHTML = ''
    + '<aside class="sidebar" id="sidebar" aria-label="主导航">'
    + '  <a class="sidebar-brand" href="#/home" data-brand-link>'
    + '    <span class="brand-mark">' + icon('cap') + '</span>'
    + '    <span class="brand-text"><strong>' + esc(APP_NAME) + '</strong><small>349 药学综合 · 学习平台</small></span>'
    + '  </a>'
    + navHTML
    + '  <div class="sidebar-foot">'
    + '    <a class="sidebar-pet" id="sidebar-pet" href="#/pets" title="去宠物乐园看看你的像素伙伴">'
    + '      <span class="mini-pet" id="sidebar-pet-sprite"></span>'
    + '      <span class="sidebar-pet-meta" style="min-width:0;"><strong id="sidebar-pet-name">我的伙伴</strong><span id="sidebar-pet-sub">Lv.1 · 星粮 0</span></span>'
    + '    </a>'
    + '    <nav class="nav-list" style="margin-top:10px;" aria-label="个人中心">'
    + '      <a class="nav-item" href="#/profile" data-nav="/profile">'
    + '        <span class="nav-ico">' + icon('profile') + '</span>'
    + '        <span class="nav-label">个人中心</span>'
    + '      </a>'
    + '      <button type="button" class="nav-item install-nav-btn" data-action="install-app" title="把药丸星球安装到手机或电脑桌面">'
    + '        <span class="nav-ico">' + icon('download') + '</span>'
    + '        <span class="nav-label">安装到桌面</span>'
    + '      </button>'
    + '    </nav>'
    + '    <div class="sidebar-note">每日速递：每天 5 条学习内容，固定包含药学与 AI 两个方向。</div>'
    + '  </div>'
    + '</aside>'
    + '<div class="sidebar-scrim" id="sidebar-scrim"></div>'
    + '<div class="main">'
    + '  <header class="topbar">'
    + '    <div class="topbar-left">'
    + '      <button type="button" class="icon-btn menu-btn" id="menu-btn" aria-label="打开导航" aria-expanded="false" aria-controls="sidebar">' + icon('menu') + '</button>'
    + '      <div style="min-width:0;">'
    + '        <div class="topbar-title" id="topbar-title">首页</div>'
    + '        <div class="topbar-sub" id="topbar-sub"></div>'
    + '      </div>'
    + '    </div>'
    + '    <div class="topbar-actions">'
    + '      <button type="button" class="sync-chip" id="sync-chip" data-state="idle" title="学习数据同步状态" aria-label="同步状态">'
    + '        <span class="sync-dot"></span><span class="sync-text-long" id="sync-chip-text">准备中</span>'
    + '      </button>'
    + '      <a class="streak-chip" href="#/profile" title="连续学习天数"><span style="display:inline-flex;">' + icon('flame') + '</span><span class="streak-text">连续 <strong id="topbar-streak">0</strong> 天</span></a>'
    + '      <button type="button" class="icon-btn" id="topbar-appearance" aria-label="外观设置" title="外观设置：主题与字体">' + icon('palette') + '</button>'
    + '      <a class="user-chip" href="#/profile" id="topbar-user" title="个人中心">'
    + '        <span class="avatar-dot" id="topbar-avatar">学</span><span class="user-name" id="topbar-username">同学</span>'
    + '      </a>'
    + '    </div>'
    + '  </header>'
    + '  <div class="view-root" id="view-root"></div>'
    + '</div>';

  const s = {
    root,
    sidebar: root.querySelector('#sidebar'),
    scrim: root.querySelector('#sidebar-scrim'),
    menuBtn: root.querySelector('#menu-btn'),
    titleEl: root.querySelector('#topbar-title'),
    subEl: root.querySelector('#topbar-sub'),
    viewRoot: root.querySelector('#view-root'),
    syncChip: root.querySelector('#sync-chip'),
    syncChipText: root.querySelector('#sync-chip-text'),
    streakEl: root.querySelector('#topbar-streak'),
    avatarEl: root.querySelector('#topbar-avatar'),
    userNameEl: root.querySelector('#topbar-username'),
    petNameEl: root.querySelector('#sidebar-pet-name'),
    petSubEl: root.querySelector('#sidebar-pet-sub'),
    petSpriteEl: root.querySelector('#sidebar-pet-sprite'),
    notesBadge: root.querySelector('#nav-notes-badge'),
    dailyDot: root.querySelector('#nav-daily-dot'),
  };

  // 移动端菜单
  s.menuBtn.addEventListener('click', () => {
    if (s.sidebar.classList.contains('open')) closeSidebar();
    else openSidebar();
  });
  s.scrim.addEventListener('click', closeSidebar);
  s.sidebar.addEventListener('click', (e) => {
    const link = e.target.closest ? e.target.closest('a[href^="#/"]') : null;
    if (link) closeSidebar();
  });

  // 顶栏交互
  s.topbarAppearance = root.querySelector('#topbar-appearance');
  s.topbarAppearance.addEventListener('click', () => {
    openAppearanceModal({
      onChanged: () => {
        updateShellChrome();
      },
    });
  });
  s.syncChip.addEventListener('click', () => {
    if (store.auth && store.auth.guest) {
      toast(STATIC_BUILD ? '游客模式：学习数据只保存在这台设备的浏览器里；注册免费账号后同样只保存在本机，但数据更独立' : '游客模式：学习数据只保存在这台设备的浏览器里；注册账号后可云端同步', 'info', 3400);
      return;
    }
    if (STATIC_BUILD) {
      toast('免费网页版：账号与学习数据都只保存在当前浏览器（不上传云端）。换设备或清理浏览器数据前，请在「个人中心」导出备份。', 'info', 5200);
      return;
    }
    if (store._futureState) {
      toast('这份数据来自更新版本的程序，当前版本只读保留、不会覆盖它；请刷新或更新到最新版', 'info', 3600);
    } else if (store.syncState === 'error' || store.syncState === 'offline') {
      store.retrySync();
      toast(store._offlineAuth ? '正在尝试验证登录并同步…' : '正在重新同步学习数据…', 'info', 1800);
    } else if (store.syncState === 'saved') {
      toast('学习数据已同步到你的账号', 'success', 1800);
    }
  });
  return s;
}

function ensureShell() {
  if (shell) return shell;
  shell = buildShell();
  return shell;
}

function openSidebar() {
  if (!shell) return;
  shell.sidebar.classList.add('open');
  shell.scrim.classList.add('show');
  shell.menuBtn.setAttribute('aria-expanded', 'true');
}

function closeSidebar() {
  if (!shell) return;
  shell.sidebar.classList.remove('open');
  shell.scrim.classList.remove('show');
  shell.menuBtn.setAttribute('aria-expanded', 'false');
}

function setActiveNav(navPath) {
  if (!shell) return;
  const items = shell.root.querySelectorAll('.nav-item');
  items.forEach((item) => {
    const active = !!navPath && item.getAttribute('data-nav') === navPath;
    item.classList.toggle('active', active);
    if (active) item.setAttribute('aria-current', 'page');
    else item.removeAttribute('aria-current');
  });
}

function firstChar(str) {
  const s = String(str || '').trim();
  if (!s) return '学';
  return Array.from(s)[0];
}

function updateShellChrome() {
  if (!shell) return;
  const state = store.state;
  if (!state) return;

  const nickname = (state.profile && state.profile.nickname)
    || (store.auth.user && store.auth.user.nickname) || '同学';
  if (shell.userNameEl) shell.userNameEl.textContent = nickname;
  if (shell.avatarEl) shell.avatarEl.textContent = firstChar(nickname);
  if (shell.streakEl) {
    try { shell.streakEl.textContent = String(store.getStreak()); } catch (e) { /* noop */ }
  }

  // 侧栏宠物小卡
  const pet = state.pet || {};
  const meta = PET_META[pet.type] || PET_META.dragon;
  if (shell.petNameEl) shell.petNameEl.textContent = (pet.name || (meta && meta.defaultName) || '我的伙伴') + ' · Lv.' + (pet.level || 1);
  if (shell.petSubEl) shell.petSubEl.textContent = '星粮 ' + (pet.food || 0) + ' · 点我去喂它';
  if (shell.petSpriteEl) {
    try {
      const svg = renderPetSVG(pet.type || 'dragon', { accessory: pet.accessory || 'none' })
        .replace('<svg ', '<svg style="width:100%;height:100%;display:block;" ');
      shell.petSpriteEl.innerHTML = svg;
    } catch (e) {
      shell.petSpriteEl.innerHTML = '<span style="font-size:22px;">🐉</span>';
    }
  }

  // 速记本错题数徽标
  if (shell.notesBadge) {
    const wrongCount = state.wrongbook ? Object.keys(state.wrongbook).length : 0;
    shell.notesBadge.textContent = String(wrongCount);
    shell.notesBadge.hidden = wrongCount <= 0;
  }

  // 每日速递未读完圆点
  if (shell.dailyDot) {
    try {
      const readToday = (state.daily && state.daily.read && state.daily.read[todayKey()]) || [];
      shell.dailyDot.hidden = readToday.length >= 5;
    } catch (e) { shell.dailyDot.hidden = true; }
  }
}

const SYNC_COPY = STATIC_BUILD ? {
  idle: { label: '准备中', tip: '正在准备本地数据' },
  saving: { label: '保存中…', tip: '正在保存到这台设备的浏览器…' },
  saved: { label: '已保存到本机', tip: '免费网页版：学习数据保存在当前浏览器，不上传云端；换设备前请在个人中心导出备份' },
  offline: { label: '离线 · 已保存本机', tip: '当前离线：学习记录已保存在当前浏览器，联网后可继续刷题与加载内容' },
  error: { label: '保存异常', tip: '本地保存出现问题，点击查看提示' },
  local: { label: '仅本机', tip: '游客模式：数据只保存在本机浏览器' },
} : {
  idle: { label: '准备中', tip: '正在准备本地数据' },
  saving: { label: '保存中…', tip: '正在保存到账号…' },
  saved: { label: '已同步', tip: '学习数据已同步到你的账号' },
  offline: { label: '离线待同步', tip: '当前离线：学习记录已保存在本机，恢复联网后会自动同步；点击可立即重试' },
  error: { label: '同步失败 · 重试', tip: '同步失败，点击重试' },
  local: { label: '仅本机', tip: '游客模式：数据只保存在本机浏览器' },
};

function updateSyncChip() {
  if (!shell) return;
  const stateKey = store.syncState || 'idle';
  const copy = SYNC_COPY[stateKey] || SYNC_COPY.idle;
  if (shell.syncChip) {
    shell.syncChip.setAttribute('data-state', stateKey);
    const tip = (stateKey === 'error' || stateKey === 'offline') && store.syncMessage ? store.syncMessage : copy.tip;
    shell.syncChip.title = tip;
    shell.syncChip.setAttribute('aria-label', '同步状态：' + copy.label);
  }
  if (shell.syncChipText) shell.syncChipText.textContent = copy.label;
  const profSync = document.getElementById('prof-sync-label');
  if (profSync) profSync.textContent = copy.label;
}

/* ---------- store 事件 ---------- */
function onAuthChange() {
  if (!initialized) return;
  if (!hasSession()) {
    if (location.hash === '#/login') route();
    else redirectTo('/login');
    return;
  }
  try { applyStateAppearance(store.state); } catch (e) { console.warn('应用外观失败', e); }
  const r = parseHash();
  if (r.path === '/login') {
    // 刚在登录页完成登录/注册/进入游客
    const target = (store.state && store.state.onboarded) ? '/home' : '/welcome';
    redirectTo(target);
  } else {
    route();
  }
}

function bindStoreEvents() {
  if (listenersBound) return;
  listenersBound = true;
  store.addEventListener('authchange', onAuthChange);
  store.addEventListener('userchange', () => updateShellChrome());
  store.addEventListener('sync', () => updateSyncChip());
  store.addEventListener('statechange', () => updateShellChrome());
  store.addEventListener('notice', (e) => {
    const msg = e && e.detail && e.detail.message;
    if (msg) toast(msg, 'info', 5600);
  });
  window.addEventListener('hashchange', () => route());
  // 跳转链接只移动焦点，不要触发 hash 路由
  document.addEventListener('click', (e) => {
    const skip = e.target && e.target.closest ? e.target.closest('.skip-link') : null;
    if (!skip) return;
    e.preventDefault();
    const target = document.getElementById('view-root') || document.getElementById('app');
    if (target) {
      target.setAttribute('tabindex', '-1');
      target.focus({ preventScroll: true });
    }
  });
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && shell && shell.sidebar.classList.contains('open')) closeSidebar();
  });
}

/* ---------- 启动 ---------- */
function renderBootError(err) {
  const message = (err && err.message) ? err.message : '未知错误';
  appRoot.innerHTML = ''
    + '<div class="boot-screen">'
    + '  <div class="boot-logo">' + icon('cap') + '</div>'
    + '  <h1 style="margin:0;font-size:24px;">药丸星球暂时没能启动</h1>'
    + '  <p>无法加载学习数据：' + esc(message) + '</p>'
    + '  <p style="font-size:12.5px;">请检查网络后点「重新尝试」。已安装到桌面的应用首次打开需要联网加载一次题库，之后断网也能继续刷题；本地学习记录不会丢。</p>'
    + '  <div class="row" style="display:flex;gap:10px;flex-wrap:wrap;justify-content:center;">'
    + '    <button type="button" class="btn btn-primary" id="boot-retry-btn">' + icon('refresh') + '重新尝试</button>'
    + '    <button type="button" class="btn btn-secondary" id="boot-reload-btn">刷新页面</button>'
    + '  </div>'
    + '</div>';
  const retry = document.getElementById('boot-retry-btn');
  const reload = document.getElementById('boot-reload-btn');
  if (retry) retry.addEventListener('click', () => boot());
  if (reload) reload.addEventListener('click', () => location.reload());
}

function renderBootScreen() {
  appRoot.innerHTML = ''
    + '<div class="boot-screen">'
    + '  <div class="boot-logo">' + icon('cap') + '</div>'
    + '  <h1 style="margin:0;font-size:24px;">' + esc(APP_NAME) + ' · 349</h1>'
    + '  <p>正在整理药理学、药剂学、药物分析、药物化学、药事管理学与英语题库…</p>'
    + '  <div class="boot-bar"><i></i></div>'
    + '</div>';
}

async function boot() {
  renderBootScreen();
  try {
    await store.init();
    initialized = true;
    bindStoreEvents();
    try { applyStateAppearance(store.state); } catch (e) { console.warn('应用外观失败', e); }
    console.info('[药丸星球] v' + APP_VERSION + ' 启动完成');
    if (shell) updateSyncChip();
    if (store.startupNotice) {
      toast(store.startupNotice, 'info', 5600);
      store.startupNotice = '';
    }
    route();
  } catch (err) {
    console.error('启动失败', err);
    renderBootError(err);
  }
}

// 对外暴露一个轻量调试句柄（方便本地排查；不存任何敏感信息）
window.__YAOWAN__ = {
  version: APP_VERSION,
  store,
  get state() { return store.state; },
  get route() { return parseHash(); },
  navigate,
  boot,
  pwa: PWA,
};

loadCachedAppearance();
initPWA();
boot();
