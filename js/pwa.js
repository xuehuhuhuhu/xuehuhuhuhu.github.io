// PWA 安装引导、Service Worker 注册与安全更新提示
// 目标：安卓 / iOS 都能“装到手机桌面”，发布新版本时提示更新且不触碰任何学习数据。
import { icon } from './icons.js';
import { esc } from './utils.js';
import { openModal, toast } from './ui.js';

const IN_APP_RE = /MicroMessenger|MQQBrowser|QQ\/|Weibo|xiaohongshu|XHS|AlipayClient|DingTalk|Douyin|BytedanceWebview|baiduboxapp|Feishu|Lark/i;

export function isStandalone() {
  if (typeof window === 'undefined') return false;
  try {
    if (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) return true;
    if (window.matchMedia && window.matchMedia('(display-mode: minimal-ui)').matches) return true;
    if (window.navigator && window.navigator.standalone === true) return true;
  } catch (e) { /* noop */ }
  return false;
}

export function detectMobileEnv() {
  const nav = (typeof navigator !== 'undefined') ? navigator : {};
  const ua = String(nav.userAgent || '');
  const ios = /iPad|iPhone|iPod/i.test(ua) || (nav.platform === 'MacIntel' && Number(nav.maxTouchPoints) > 1);
  const android = /Android/i.test(ua);
  const inApp = IN_APP_RE.test(ua);
  const mobile = ios || android || /Mobi|Mobile/i.test(ua);
  return { ua, ios, android, inApp, mobile, standalone: isStandalone() };
}

export async function copyText(text) {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch (e) { /* fall through to execCommand */ }
  try {
    const ta = document.createElement('textarea');
    ta.value = text; ta.setAttribute('readonly', '');
    ta.style.position = 'fixed'; ta.style.left = '-9999px'; ta.style.top = '0';
    document.body.appendChild(ta); ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    return ok;
  } catch (e) { return false; }
}

export function installGuideHTML(env, origin) {
  const isLocal = /^(https?:\/\/)?(localhost|127\.0\.0\.1|\[::1\])(:\d+)?\/?$/i.test(origin);
  const active = env.ios ? 'ios' : (env.android ? 'android' : (env.inApp ? 'ios' : 'desktop'));
  const tab = (id, label) => '<button type="button" class="install-tab' + (id === active ? ' active' : '') + '" data-install-tab="' + id + '" role="tab" aria-selected="' + (id === active ? 'true' : 'false') + '">' + label + '</button>';
  const panel = (id, inner) => '<div class="install-panel" data-install-panel="' + id + '" role="tabpanel"' + (id === active ? '' : ' hidden') + '>' + inner + '</div>';
  const step = (n, html) => '<li><span class="install-step-num">' + n + '</span><span>' + html + '</span></li>';
  const staticMode = typeof window !== 'undefined' && !!window.__YAOWAN_STATIC__;
  return ''
    + '<div class="install-guide">'
    + '  <div class="install-guide-hero">'
    + '    <img class="install-guide-icon" src="/icons/icon-192.png" alt="药丸星球图标" width="72" height="72">'
    + '    <div><strong>把药丸星球装到手机或电脑桌面</strong>'
    + '      <p>安装后像 App 一样从桌面图标直接打开：独立全屏窗口、没有地址栏。</p>'
    + '    </div>'
    + '  </div>'
    + (isLocal ? '<div class="banner banner-warn">' + icon('alert') + '<span><strong>当前是本机预览地址：</strong>只能在这台电脑上打开。' + (staticMode ? '要发给同学或发布到小红书，请先把静态版部署到免费的公网空间（按 deploy/GITHUB-PAGES.md 操作），再从公网网址打开并安装。' : '要发给同学或发布到小红书，请先按 deploy/README.md 部署到公网域名，再从这个域名打开并安装。') + '</span></div>' : '')
    + (env.inApp ? '<div class="banner banner-warn">' + icon('alert') + '<span><strong>你正在 App 内置浏览器里：</strong>请点右上角「···」→ 选择「在浏览器打开」<br>iPhone 用 Safari，安卓用 Chrome / Edge / 系统浏览器，然后按下面的步骤安装。</span></div>' : '')
    + '  <div class="install-platform-tabs" role="tablist" aria-label="选择设备类型">'
    + tab('ios', 'iPhone / iPad') + tab('android', '安卓手机') + tab('desktop', '电脑')
    + '  </div>'
    + panel('ios',
        '<ol class="install-steps-list">'
        + step(1, '用 <strong>Safari</strong>（iOS 16+ 的 Chrome / Edge 也可以）打开本页，不要在微信、QQ、小红书内直接安装。')
        + step(2, '点屏幕底部工具栏的 <strong>分享</strong> 按钮（方框带向上箭头）。')
        + step(3, '在菜单里向上滑，选择 <strong>「添加到主屏幕」</strong>，再点右上角 <strong>「添加」</strong>。')
        + step(4, '回到桌面，点「药丸星球」图标即可全屏使用。')
        + '</ol>')
    + panel('android',
        '<ol class="install-steps-list">'
        + step(1, '用 <strong>Chrome / Edge / 系统浏览器</strong> 打开本页，不要在微信、QQ、小红书内直接安装。')
        + step(2, '点右上角 <strong>⋮</strong> 菜单，选择 <strong>「安装应用」</strong> 或 <strong>「添加到主屏幕」</strong>。')
        + step(3, '在弹窗里点 <strong>「安装」</strong>，几秒后桌面会出现「药丸星球」图标。')
        + step(4, '如果页面底部/顶部弹出安装提示，也可以直接点「立即安装」。')
        + '</ol>')
    + panel('desktop',
        '<ol class="install-steps-list">'
        + step(1, '用 <strong>Chrome 或 Edge</strong> 打开本页，点地址栏右侧的 <strong>安装图标</strong>（显示器加向下箭头），或在浏览器菜单里选择「安装药丸星球」。')
        + step(2, '安装后从开始菜单 / 启动台 / 桌面图标打开，独立窗口运行。')
        + step(3, '手机上安装：把下面的网址发到手机，用手机浏览器打开后按「iPhone / iPad」或「安卓手机」页的步骤操作。')
        + '</ol>')
    + '  <div class="install-url-row"><code id="install-site-url">' + esc(origin) + '</code>'
    + '    <button type="button" class="btn btn-secondary btn-sm" data-install-copy>' + icon('copy') + '复制网址</button>'
    + '  </div>'
    + '  <ul class="install-notes">'
    + (staticMode
      ? '    <li><span class="badge badge-ok">数据</span><span>这是<strong>免费网页版</strong>：学习记录按账号保存在当前浏览器里，不上传云端；清理浏览器数据或换设备前，请在「个人中心」导出备份。发布新版本只更新程序，<strong>不会清空当前浏览器里的账号、进度和宠物</strong>。</span></li>'
      : '    <li><span class="badge badge-ok">数据</span><span>学习记录按账号保存：本机留一份，同时也同步到账号；换设备登录同一账号即可恢复。发布新版本只更新程序，<strong>不会清空账号、学习进度和宠物</strong>。</span></li>')
    + (staticMode
      ? '    <li><span class="badge badge-ok">离线</span><span>首次联网打开后，安装的应用会把页面、题库和学习内容缓存到本机；断网时也能继续刷题、背故事和看导图，学习记录保存在当前浏览器。</span></li>'
      : '    <li><span class="badge badge-ok">离线</span><span>首次联网打开后，安装的应用会在本机缓存页面与题库，断网时也能继续刷已缓存的题、背故事和看导图；联网后自动同步。</span></li>')
    + '    <li><span class="badge badge-ok">更新</span><span>发现新版本时，页面底部会出现「立即更新」提示条，更新不会影响学习数据。</span></li>'
    + '  </ul>'
    + '</div>';
}

export const PWA = {
  _inited: false,
  env: null,
  deferredPrompt: null,
  registration: null,
  ready: null,
  waitingWorker: null,
  dismissedWorker: null,
  applyingUpdate: false,
  lastUpdateCheck: 0,
  guide: null,
  standalone: false,
  get canInstall() { return !!this.deferredPrompt; },
  get updateReady() { return !!this.waitingWorker; },
};

function addRootClass(name, on) {
  try { document.documentElement.classList.toggle(name, !!on); } catch (e) { /* noop */ }
}

function tabSetup(api, env) {
  const root = api.el;
  const tabs = root.querySelectorAll('[data-install-tab]');
  const panels = root.querySelectorAll('[data-install-panel]');
  tabs.forEach((btn) => btn.addEventListener('click', () => {
    const target = btn.getAttribute('data-install-tab');
    tabs.forEach((b) => {
      const on = b === btn;
      b.classList.toggle('active', on);
      b.setAttribute('aria-selected', on ? 'true' : 'false');
    });
    panels.forEach((p) => { p.hidden = p.getAttribute('data-install-panel') !== target; });
  }));
  const copyBtn = root.querySelector('[data-install-copy]');
  if (copyBtn) copyBtn.addEventListener('click', async () => {
    const ok = await copyText(location.origin + '/');
    toast(ok ? '网址已复制，可以发给同学或粘贴到浏览器打开' : '复制失败，请手动长按网址复制', ok ? 'success' : 'info');
  });
}

export function openInstallGuide() {
  if (PWA.guide) return PWA.guide;
  const env = PWA.env || detectMobileEnv();
  const canPrompt = !!PWA.deferredPrompt;
  const actions = [];
  if (canPrompt) {
    actions.push({
      label: '立即安装', cls: 'btn btn-primary', icon: 'download', id: 'install-now',
      onClick: async () => { await promptInstall(); },
    });
  }
  actions.push({
    label: canPrompt ? '稍后再说' : '我知道了',
    cls: canPrompt ? 'btn btn-secondary' : 'btn btn-primary',
    close: true,
  });
  PWA.guide = openModal({
    title: '安装到桌面',
    desc: '安卓、iPhone / iPad 与电脑都可以安装；装好后从桌面图标直接打开。',
    body: installGuideHTML(env, location.origin),
    className: 'install-guide-modal',
    actions,
    onMount: (api) => tabSetup(api, env),
    onClose: () => { PWA.guide = null; },
  });
  return PWA.guide;
}

export async function promptInstall() {
  const ev = PWA.deferredPrompt;
  if (!ev) { openInstallGuide(); return 'guide'; }
  PWA.deferredPrompt = null;
  addRootClass('pwa-installable', false);
  try {
    ev.prompt();
    const choice = await ev.userChoice;
    if (choice && choice.outcome === 'accepted') {
      toast('正在安装药丸星球…安装完成后可从桌面图标打开', 'success', 3000);
      return 'accepted';
    }
    toast('已取消安装，可以随时再点「安装到桌面」', 'info', 2600);
    return 'dismissed';
  } catch (e) {
    openInstallGuide();
    return 'guide';
  }
}

export function applyUpdate() {
  const waiting = PWA.waitingWorker || (PWA.registration && PWA.registration.waiting) || null;
  if (!waiting) {
    // 没有等待中的 worker（例如已被浏览器激活）：直接刷新以加载新版本
    location.reload();
    return false;
  }
  PWA.applyingUpdate = true;
  const bar = document.getElementById('pwa-update-bar');
  if (bar) {
    bar.classList.add('updating');
    const btn = bar.querySelector('[data-pwa-update="now"]');
    if (btn) { btn.disabled = true; btn.textContent = '正在更新…'; }
  }
  try { waiting.postMessage({ type: 'SKIP_WAITING' }); } catch (e) { /* noop */ }
  // 兜底：个别浏览器不触发 controllerchange 时也能完成刷新
  setTimeout(() => {
    if (PWA.applyingUpdate) { PWA.applyingUpdate = false; location.reload(); }
  }, 3000);
  return true;
}

function showUpdateBar(worker) {
  if (!worker || worker === PWA.dismissedWorker) return;
  PWA.waitingWorker = worker;
  if (document.getElementById('pwa-update-bar')) return;
  const bar = document.createElement('div');
  bar.id = 'pwa-update-bar';
  bar.className = 'pwa-update-bar';
  bar.setAttribute('role', 'status');
  bar.setAttribute('aria-live', 'polite');
  bar.innerHTML = ''
    + '<span class="pwa-update-ico">' + icon('sparkles') + '</span>'
    + '<div class="pwa-update-text"><strong>发现新版本</strong><span>更新只替换程序和缓存，不会清空你的学习记录、错题与宠物。</span></div>'
    + '<div class="pwa-update-actions">'
    + '  <button type="button" class="btn btn-secondary btn-sm" data-pwa-update="later">稍后</button>'
    + '  <button type="button" class="btn btn-primary btn-sm" data-pwa-update="now">' + icon('refresh') + '立即更新</button>'
    + '</div>';
  document.body.appendChild(bar);
  bar.querySelector('[data-pwa-update="now"]').addEventListener('click', applyUpdate);
  bar.querySelector('[data-pwa-update="later"]').addEventListener('click', () => {
    PWA.dismissedWorker = PWA.waitingWorker;
    bar.remove();
  });
}

export async function checkForUpdate() {
  const reg = PWA.registration;
  if (!reg || !navigator.onLine) return false;
  const now = Date.now();
  if (now - PWA.lastUpdateCheck < 30000) return false;
  PWA.lastUpdateCheck = now;
  try { await reg.update(); } catch (e) { /* 离线时忽略 */ }
  return true;
}

export async function registerSW() {
  if (PWA.registration) return PWA.registration;
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return null;
  // Service Worker 只在 HTTPS 或 localhost / 127.0.0.1 可用
  if (typeof window !== 'undefined' && !window.isSecureContext) return null;
  try {
    // 免费网页版（静态托管）使用自己的 Service Worker：缓存静态页面与 data/*.json 数据文件，不需要后端
    const swUrl = (typeof window !== 'undefined' && window.__YAOWAN_STATIC__) ? '/sw-static.js' : '/sw.js';
    const reg = await navigator.serviceWorker.register(swUrl, { scope: '/', updateViaCache: 'none' });
    PWA.registration = reg;
    PWA.lastUpdateCheck = Date.now();
    if (reg.waiting && navigator.serviceWorker.controller) showUpdateBar(reg.waiting);
    reg.addEventListener('updatefound', () => {
      const installing = reg.installing;
      if (!installing) return;
      installing.addEventListener('statechange', () => {
        if (installing.state === 'installed' && navigator.serviceWorker.controller) showUpdateBar(installing);
      });
    });
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!PWA.applyingUpdate) return;
      PWA.applyingUpdate = false;
      location.reload();
    });
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') checkForUpdate();
    });
    return reg;
  } catch (e) {
    console.warn('[PWA] Service Worker 注册失败（离线能力不可用，其余功能不受影响）', e);
    return null;
  }
}

export function initPWA() {
  if (PWA._inited || typeof window === 'undefined' || typeof document === 'undefined') return PWA;
  PWA._inited = true;
  const env = detectMobileEnv();
  PWA.env = env;
  PWA.standalone = env.standalone;
  addRootClass('pwa-standalone', env.standalone);
  addRootClass('pwa-ios', env.ios);
  addRootClass('pwa-android', env.android);
  addRootClass('pwa-inapp', env.inApp);
  addRootClass('pwa-touch', env.mobile);
  addRootClass('pwa-installed', env.standalone);

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    PWA.deferredPrompt = e;
    addRootClass('pwa-installable', true);
  });
  window.addEventListener('appinstalled', () => {
    PWA.deferredPrompt = null;
    addRootClass('pwa-installable', false);
    addRootClass('pwa-installed', true);
    if (PWA.guide) { try { PWA.guide.close(); } catch (e) { /* noop */ } }
    toast('药丸星球已安装到设备，可以从桌面图标直接打开', 'success', 3200);
  });
  try {
    const mq = window.matchMedia('(display-mode: standalone)');
    const onChange = (ev) => {
      const on = !!ev.matches;
      PWA.standalone = on;
      PWA.env.standalone = on;
      addRootClass('pwa-standalone', on);
    };
    if (mq.addEventListener) mq.addEventListener('change', onChange);
  } catch (e) { /* noop */ }

  document.addEventListener('click', (e) => {
    const target = e.target && e.target.closest ? e.target.closest('[data-action="install-app"]') : null;
    if (!target) return;
    e.preventDefault();
    promptInstall();
  });

  PWA.ready = registerSW();
  return PWA;
}

// 测试钩子：端到端测试用它注入“等待中的 worker”，验证更新提示条与刷新逻辑
PWA._showUpdateBar = showUpdateBar;
PWA._applyUpdate = applyUpdate;

if (typeof window !== 'undefined') window.__YAOWAN_PWA__ = PWA;
