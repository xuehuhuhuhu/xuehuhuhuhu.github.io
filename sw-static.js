/* 药丸星球 · 免费网页版 Service Worker（由 scripts/build_static.mjs 自动生成，请勿手改） */
const SW_VERSION = 'static-1.1.0-12041041';
const CACHE_PREFIX = 'yaowan-free-';
const CACHE_NAME = CACHE_PREFIX + SW_VERSION;
const APP_SHELL = [
  "/",
  "/404.html",
  "/assets/favicon.svg",
  "/assets/fonts/noto-sans-sc/index.css",
  "/assets/fonts/noto-serif-sc/index.css",
  "/css/fonts.css",
  "/css/main.css",
  "/css/themes.css",
  "/css/views.css",
  "/icons/apple-touch-icon.png",
  "/icons/favicon-32.png",
  "/icons/favicon-64.png",
  "/icons/icon-1024.png",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
  "/icons/icon-maskable-512.png",
  "/index.html",
  "/js/api.js",
  "/js/app.js",
  "/js/appearance.js",
  "/js/constants.js",
  "/js/icons.js",
  "/js/pets-data.js",
  "/js/pwa.js",
  "/js/state-migrations.js",
  "/js/static-api.js",
  "/js/static-config.js",
  "/js/store.js",
  "/js/ui.js",
  "/js/utils.js",
  "/js/views/community.js",
  "/js/views/daily.js",
  "/js/views/games.js",
  "/js/views/home.js",
  "/js/views/login.js",
  "/js/views/mindmap.js",
  "/js/views/notes.js",
  "/js/views/onboard.js",
  "/js/views/pets.js",
  "/js/views/practice.js",
  "/js/views/profile.js",
  "/manifest.webmanifest",
  "/sw.js",
  "/vendor/jsmind/jsmind.css",
  "/vendor/jsmind/jsmind.js",
  "/vendor/jsmind/LICENSE"
];
const DATA_FILES = [
  "/data/questions.json",
  "/data/knowledge.json",
  "/data/mindmaps.json",
  "/data/stories_plus.json",
  "/data/words.json"
];
const OFFLINE_JSON = JSON.stringify({ error: { code: 'OFFLINE', message: '当前处于离线状态，这份内容还没有缓存，请联网后重试' } });

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    // 逐项预缓存，避免字体等大文件失败拖垮整个安装
    await Promise.all([...APP_SHELL, ...DATA_FILES].map(async (url) => {
      try {
        const res = await fetch(new Request(url, { cache: 'reload' }));
        if (res && res.ok) await cache.put(url, res);
      } catch (err) {
        // 单个资源失败不阻塞安装，运行时再次请求会补缓存
      }
    }));
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys
      .filter((k) => k.startsWith(CACHE_PREFIX) && k !== CACHE_NAME)
      .map((k) => caches.delete(k)));
    if (self.registration.navigationPreload) {
      try { await self.registration.navigationPreload.disable(); } catch (err) { /* ignore */ }
    }
    await self.clients.claim();
  })());
});

self.addEventListener('message', (event) => {
  const data = event.data || {};
  if (data.type === 'SKIP_WAITING') self.skipWaiting();
  if (data.type === 'GET_VERSION' && event.ports && event.ports[0]) event.ports[0].postMessage({ version: SW_VERSION });
});

async function networkFirstNavigation(request) {
  try {
    const res = await fetch(request);
    return res;
  } catch (err) {
    const cache = await caches.open(CACHE_NAME);
    const cached = (await cache.match('/index.html')) || (await cache.match('/'));
    if (cached) return cached;
    return new Response('离线中，请联网后刷新页面。', { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
  }
}

async function cacheFirst(request) {
  const cache = await caches.open(CACHE_NAME);
  const cached = await cache.match(request, { ignoreSearch: false });
  if (cached) return cached;
  try {
    const res = await fetch(request);
    if (res && res.ok) {
      const copy = res.clone();
      cache.put(request, copy).catch(() => {});
    }
    return res;
  } catch (err) {
    const url = new URL(request.url);
    const isData = url.pathname.startsWith('/data/');
    return new Response(isData ? OFFLINE_JSON : '离线中，这份内容还没有缓存。', {
      status: 503,
      headers: { 'Content-Type': isData ? 'application/json; charset=utf-8' : 'text/plain; charset=utf-8' },
    });
  }
}

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname === '/sw-static.js') return;
  if (request.mode === 'navigate') {
    event.respondWith(networkFirstNavigation(request));
    return;
  }
  // 静态版没有后端接口：/api/ 请求不应出现，若出现直接交给网络（通常 404），不缓存
  if (url.pathname.startsWith('/api/')) return;
  event.respondWith(cacheFirst(request));
});
