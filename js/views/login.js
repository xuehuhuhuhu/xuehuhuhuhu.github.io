// 登录 / 注册 / 游客入口
import { store } from '../store.js';
import { icon } from '../icons.js';
import { esc } from '../utils.js';
import { api } from '../api.js';
import { openAppearanceModal } from '../appearance.js';
import { renderPetSVG, PET_ORDER, PET_META } from '../pets-data.js';
import { toast } from '../ui.js';
import { STATIC_BUILD } from '../constants.js';

export function render(root, ctx) {
  const last = store.lastUser;
  const hasLocal = last && store.hasLocalData(last.id);
  // 免费网页版（静态托管）没有后端服务器：账号、学习记录与社区都只在这台设备的浏览器里，文案必须如实告知
  const copy = STATIC_BUILD ? {
    head: '免费网页版：不需要登录服务器，账号与学习记录只保存在这台设备的浏览器里；换设备或换浏览器需要重新注册，同一台设备换账号互不影响。',
    hint: '密码只在本机浏览器内用于校验（加盐摘要，不保存明文）；学习记录也只保存在当前浏览器，不会上传到任何服务器。',
    demo: '用体验账号 <code>demo</code> / <code>yaoxue349</code> 直接看看全部功能（只保存在当前浏览器，建议正式学习时注册自己的账号）。',
    footnote: '免费网页版说明：没有云端服务器。账号、学习记录、社区帖子和宠物换装都只保存在当前浏览器；清理浏览器数据、换设备或换浏览器后不会自动恢复。建议定期到「个人中心」导出 JSON 备份，到新设备再导入即可继续。',
  } : {
    head: '每个人拥有独立的本地学习档案，登录不会覆盖之前的内容；同一账号在手机和电脑上通过账号同步进度。',
    hint: '密码只用于账号登录校验；学习记录同时保存在这台设备的浏览器和你的账号里，联网时自动同步，断网也能继续用。',
    demo: '用公共体验账号 <code>demo</code> / <code>yaoxue349</code> 直接看看全部功能；体验账号大家共用，正式学习请注册自己的账号。',
    footnote: '本地优先：游客数据仅存于此浏览器；注册账号后，学习记录在本机保留一份并同步到你的账号，换设备登录可恢复、换账号互不影响。',
  };
  const features = [
    ['practice', '922 道精选题库', '药理 / 药剂 / 药分 / 药化 / 药管 / 英语，题型严格按 349 规则划分'],
    ['daily', '每日速递', '每天 5 条精选，固定包含药学 + AI 两个方向'],
    ['games', '英语小游戏', '词语接龙 + 120 篇六级故事背单词，边玩边记'],
    ['pets', '像素宠物陪伴', '火龙、老虎、兔子、鹦鹉、乌龟，答题喂食升级 + 提示词换装'],
    ['mindmap', '思维导图 & 社区', '7 张知识骨架图、备考规划与研友交流圈'],
    ['palette', '8 套撞色 × 4 种字体', '思源黑体 / 思源宋体 / 手绘快乐体 / 瘦金体，随意切换'],
  ];
  const heroPets = ['dragon', 'tiger', 'rabbit', 'parrot', 'turtle'].map((t, i) =>
    '<div class="hero-pet" style="--i:' + i + '" title="' + esc(PET_META[t].name + ' · ' + PET_META[t].defaultName) + '">' + renderPetSVG(t, { scale: 7, accessory: ['crown', 'none', 'bow', 'none', 'none'][i] }) + '</div>').join('');

  root.innerHTML = `
    <div class="login-page">
      <section class="login-hero">
        <div class="brand-row">
          <span class="brand-mark">${icon('cap')}</span>
          <span class="brand-text"><strong>药丸星球</strong><small>349 Pharmacy Studio</small></span>
        </div>
        <div class="hero-lead">
          <span class="eyebrow">协和 349 药学综合 · 在线刷题与陪伴</span>
          <h1>把 349 药学综合，<br>刷成一场好玩的<span class="hl">日常</span>。</h1>
          <p>从药理、药剂到药分、药化、药管和英语，每一道题都即时判对错、给答案、帮助短期速记；还有每日速递、英语小游戏、像素宠物和研友社区陪你坚持。</p>
        </div>
        <div class="hero-pets" aria-hidden="true">${heroPets}</div>
        <ul class="hero-feature-list">
          ${features.map(f => '<li><span class="hf-ico">' + icon(f[0]) + '</span><span><strong>' + esc(f[1]) + '</strong><small>' + esc(f[2]) + '</small></span></li>').join('')}
        </ul>
      </section>
      <section class="login-panel">
        <div class="login-top-actions">
          <button type="button" class="btn btn-secondary btn-sm login-install-btn" data-action="install-app" title="把药丸星球安装到手机或电脑桌面">${icon('download')}安装到桌面</button>
          <button type="button" class="btn btn-secondary btn-sm" data-action="appearance">${icon('palette')}外观</button>
        </div>
        <div class="auth-card">
          <div class="auth-head">
            <h2>欢迎来到药丸星球</h2>
            <p>${copy.head}</p>
          </div>
          ${store.authError ? '<div class="banner banner-bad" role="alert">' + icon('alertCircle') + '<span>' + esc(store.authError) + '</span></div>' : ''}
          ${!store.authError && store.startupNotice ? '<div class="banner banner-warn" role="status">' + icon('info') + '<span>' + esc(store.startupNotice) + '</span></div>' : ''}
          <div class="auth-tabs" role="tablist">
            <button type="button" role="tab" data-tab="login" class="active" aria-selected="true">登录</button>
            <button type="button" role="tab" data-tab="register" aria-selected="false">注册新账号</button>
          </div>
          <form class="auth-form" id="auth-form" novalidate>
            <label class="field">
              <span class="field-label">用户名</span>
              <input class="input" name="username" id="auth-username" autocomplete="username" minlength="2" maxlength="20" placeholder="2–20 位中文、字母、数字、_ 或 -" required value="${last ? esc(last.username) : ''}">
            </label>
            <label class="field hidden" id="nickname-field">
              <span class="field-label">昵称（选填）</span>
              <input class="input" name="nickname" id="auth-nickname" autocomplete="nickname" maxlength="16" placeholder="想让宠物怎么称呼你？">
            </label>
            <label class="field">
              <span class="field-label">密码</span>
              <span class="input-icon-wrap has-toggle">
                <input class="input" type="password" name="password" id="auth-password" autocomplete="current-password" minlength="6" maxlength="72" placeholder="6–72 位密码" required>
                <button type="button" class="icon-btn" data-action="toggle-password" aria-label="显示或隐藏密码">${icon('eye')}</button>
              </span>
            </label>
            <p class="field-hint">${copy.hint}</p>
            <div class="form-error" id="auth-error" role="alert" hidden></div>
            <button type="submit" class="btn btn-primary btn-lg btn-block" id="auth-submit">${icon('arrowRight')}登录，继续学习</button>
          </form>
          ${hasLocal ? '<p class="soft-note" id="local-note">' + icon('save') + '检测到本机保存有「' + esc(last.nickname || last.username) + '」的学习记录，登录后会自动恢复。</p>' : ''}
          <div class="demo-box">
            <div>
              <strong>第一次来？</strong>
              <span>${copy.demo}</span>
            </div>
            <button type="button" class="btn btn-yellow btn-sm" id="demo-btn">${icon('sparkles')}一键体验</button>
          </div>
          <div class="auth-sep"><span>或者先不注册</span></div>
          <button type="button" class="btn btn-secondary btn-block" id="guest-btn">${icon('user')}以游客身份先逛逛（数据只保存在本机）</button>
          <div class="login-mini-pets" aria-hidden="true">${PET_ORDER.map(t => renderPetSVG(t, { scale: 4 })).join('')}</div>
          <p class="login-footnote">${icon('shield')}${esc(copy.footnote)}</p>
        </div>
      </section>
    </div>`;

  const form = root.querySelector('#auth-form');
  const errEl = root.querySelector('#auth-error');
  const submitBtn = root.querySelector('#auth-submit');
  const nicknameField = root.querySelector('#nickname-field');
  let mode = 'login';

  function setMode(next) {
    mode = next;
    root.querySelectorAll('.auth-tabs button').forEach(b => {
      const on = b.dataset.tab === mode; b.classList.toggle('active', on); b.setAttribute('aria-selected', String(on));
    });
    nicknameField.classList.toggle('hidden', mode !== 'register');
    submitBtn.innerHTML = icon(mode === 'login' ? 'arrowRight' : 'userPlus') + (mode === 'login' ? '登录，继续学习' : '注册并开始学习');
    const pwd = root.querySelector('#auth-password'); pwd.setAttribute('autocomplete', mode === 'login' ? 'current-password' : 'new-password');
    setError('');
  }
  function setError(msg) { if (msg) { errEl.textContent = msg; errEl.hidden = false; } else { errEl.textContent = ''; errEl.hidden = true; } }
  function setBusy(busy, text) {
    submitBtn.disabled = busy;
    if (busy) submitBtn.innerHTML = icon('refresh') + (text || '处理中…');
    else submitBtn.innerHTML = icon(mode === 'login' ? 'arrowRight' : 'userPlus') + (mode === 'login' ? '登录，继续学习' : '注册并开始学习');
  }
  root.querySelectorAll('.auth-tabs button').forEach(b => b.addEventListener('click', () => setMode(b.dataset.tab)));
  root.querySelector('[data-action="appearance"]').addEventListener('click', () => openAppearanceModal());
  root.querySelector('[data-action="toggle-password"]').addEventListener('click', (e) => {
    const pwd = root.querySelector('#auth-password');
    const show = pwd.type === 'password'; pwd.type = show ? 'text' : 'password';
    e.currentTarget.innerHTML = icon(show ? 'eyeOff' : 'eye'); e.currentTarget.setAttribute('aria-label', show ? '隐藏密码' : '显示密码');
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const username = form.username.value.trim();
    const password = form.password.value;
    const nickname = form.nickname.value.trim();
    if (username.length < 2 || username.length > 20) return setError('用户名长度需为 2–20 位');
    if (!/^[\u4e00-\u9fa5A-Za-z0-9_-]+$/.test(username)) return setError('用户名只能包含中文、字母、数字、下划线和短横线');
    if (password.length < 6 || password.length > 72) return setError('密码长度需为 6–72 位');
    if (mode === 'register' && nickname.length > 16) return setError('昵称最多 16 个字符');
    setError(''); setBusy(true);
    try {
      if (mode === 'login') await store.login(username, password);
      else await store.register({ username, password, nickname });
      // authchange 会由 app.js 接管跳转
    } catch (err) {
      setError(err.message || '操作失败，请稍后再试');
      setBusy(false);
    }
  });

  const demoBtn = root.querySelector('#demo-btn');
  demoBtn.addEventListener('click', async () => {
    demoBtn.disabled = true; demoBtn.innerHTML = icon('refresh') + '正在进入…'; setError('');
    try {
      try { await store.login('demo', 'yaoxue349'); }
      catch (e) {
        if (e.status === 404 || e.status === 401) {
          // 兼容首次部署尚未生成演示账号的情况
          try { await api.register({ username: 'demo', password: 'yaoxue349', nickname: '349体验官' }); } catch (e2) {}
          await store.login('demo', 'yaoxue349');
        } else throw e;
      }
    } catch (err) {
      setError(err.message || '演示账号登录失败');
      demoBtn.disabled = false; demoBtn.innerHTML = icon('sparkles') + '一键体验';
    }
  });
  root.querySelector('#guest-btn').addEventListener('click', () => {
    store.enterGuest();
    toast('已进入游客模式：数据只保存在本机', 'info');
  });
}
