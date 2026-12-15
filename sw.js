/* 药丸星球 · 349 —— Service Worker
 * 版本升级规则：只更换静态缓存（STATIC_CACHE），数据缓存与浏览器 localStorage 中的学习数据一律保留。
 * 每次发布新版本时修改 SW_VERSION；app.js 会提示用户“更新不影响学习数据”。
 */
const SW_VERSION = '1.1.0';
const STATIC_CACHE = 'yaowan-static-' + SW_VERSION;
const DATA_CACHE = 'yaowan-data-v1';
const RUNTIME_CACHE = 'yaowan-runtime-v1';

// 应用壳：必须与 public 下的实际文件一一对应（tests/pwa.test.mjs 会校验）
const APP_SHELL = [
  '/', '/index.html', '/404.html', '/manifest.webmanifest',
  '/css/fonts.css', '/css/themes.css', '/css/main.css', '/css/views.css',
  '/js/app.js', '/js/api.js', '/js/appearance.js', '/js/constants.js', '/js/icons.js',
  '/js/pets-data.js', '/js/pwa.js', '/js/state-migrations.js', '/js/static-api.js', '/js/store.js', '/js/ui.js', '/js/utils.js',
  '/js/views/login.js', '/js/views/onboard.js', '/js/views/home.js', '/js/views/practice.js',
  '/js/views/notes.js', '/js/views/daily.js', '/js/views/games.js', '/js/views/pets.js',
  '/js/views/mindmap.js', '/js/views/community.js', '/js/views/profile.js',
  '/vendor/jsmind/jsmind.js', '/vendor/jsmind/jsmind.css',
  '/assets/favicon.svg', '/icons/icon-192.png', '/icons/icon-512.png',
  '/icons/icon-maskable-512.png', '/icons/apple-touch-icon.png',
  '/assets/fonts/noto-sans-sc/index.css', '/assets/fonts/noto-serif-sc/index.css'
];
// 只读公共内容接口：可离线回退；登录、社区、账号状态等接口永不缓存
const DATA_URLS = ['/api/questions', '/api/mindmaps', '/api/stories', '/api/words'];

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(STATIC_CACHE);
    await cache.addAll(APP_SHELL.map((u) => new Request(u, { cache: 'reload' })));
    // 预取核心学习数据，保证首次安装后离线也能刷题、背单词、看导图
    const dataCache = await caches.open(DATA_CACHE);
    await Promise.allSettled(DATA_URLS.map(async (url) => {
      try {
        const res = await fetch(url, { cache: 'no-store' });
        if (res && res.ok) await dataCache.put(url, res.clone());
      } catch (e) { /* 单个数据预热失败不影响安装 */ }
    }));
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys
      .filter((key) => key.startsWith('yaowan-static-') && key !== STATIC_CACHE)
      .map((key) => caches.delete(key)));
    if (self.registration.navigationPreload) {
      try { await self.registration.navigationPreload.disable(); } catch (e) { /* noop */ }
    }
    await self.clients.claim();
  })());
});

self.addEventListener('message', (event) => {
  const data = event.data || {};
  if (data.type === 'SKIP_WAITING') self.skipWaiting();
  if (data.type === 'GET_VERSION' && event.source) {
    event.source.postMessage({ type: 'SW_VERSION', version: SW_VERSION });
  }
});

function isCacheableData(url) {
  if (url.pathname === '/api/daily') return true;
  return DATA_URLS.includes(url.pathname);
}
function offlineDataResponse() {
  return new Response(JSON.stringify({
    error: { code: 'OFFLINE', message: '当前处于离线状态，这份数据还没有缓存，请联网后重试' }
  }), {
    status: 503,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'X-Yaowan-Offline': '1' }
  });
}

async function networkFirstNavigation(request) {
  try {
    const res = await fetch(request);
    if (res && res.ok) return res;
    const cached = await caches.match('/index.html');
    if (cached) return cached;
    return res;
  } catch (e) {
    const cached = await caches.match('/index.html');
    if (cached) return cached;
    return caches.match('/');
  }
}

async function networkFirstData(request) {
  const cache = await caches.open(DATA_CACHE);
  try {
    const res = await fetch(request);
    if (res && res.ok) {
      cache.put(request, res.clone()).catch(() => {});
      return res;
    }
    const cached = await cache.match(request);
    if (cached) return cached;
    return res;
  } catch (e) {
    const cached = await cache.match(request);
    if (cached) return cached;
    return offlineDataResponse();
  }
}

async function cacheFirstStatic(request) {
  const cached = await caches.match(request);
  if (cached) return cached;
  try {
    const res = await fetch(request);
    if (res && res.ok && (res.type === 'basic' || res.type === 'default')) {
      const cache = await caches.open(RUNTIME_CACHE);
      cache.put(request, res.clone()).catch(() => {});
    }
    return res;
  } catch (e) {
    if (request.mode === 'navigate') {
      const fallback = await caches.match('/index.html');
      if (fallback) return fallback;
    }
    return new Response('', { status: 504, statusText: 'Offline' });
  }
}

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  let url;
  try { url = new URL(request.url); } catch (e) { return; }
  if (url.origin !== self.location.origin) return;
  if (url.pathname === '/sw.js') return;
  if (request.mode === 'navigate') {
    event.respondWith(networkFirstNavigation(request));
    return;
  }
  if (url.pathname.startsWith('/api/')) {
    if (isCacheableData(url)) event.respondWith(networkFirstData(request));
    return;
  }
  // 宠物换装生成的图片由浏览器 HTTP 缓存管理；这里不拦截 /media/
  if (url.pathname.startsWith('/media/')) return;
  event.respondWith(cacheFirstStatic(request));
});
