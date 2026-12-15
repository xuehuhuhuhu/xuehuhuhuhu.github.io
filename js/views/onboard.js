// 首次使用引导：目标科目、伙伴宠物、主题字体
import { store } from '../store.js';
import { icon } from '../icons.js';
import { esc } from '../utils.js';
import { SUBJECT_ORDER, SUBJECT_EMOJI, SUBJECT_FALLBACK, STATIC_BUILD } from '../constants.js';
import { PET_ORDER, PET_META, renderPetSVG } from '../pets-data.js';
import { appearanceMarkup, currentAppearance, setAppearance } from '../appearance.js';
import { toast } from '../ui.js';

export function render(root, ctx) {
  const st = store.state;
  let focus = st.profile.focusSubject || '药理';
  let petType = st.pet.type || 'dragon';
  let nickname = st.profile.nickname || '';
  if (nickname === '游客') nickname = '';
  let goal = st.profile.goal || '';
  const goals = ['每天 20 题，稳稳推进', '30 天过完一轮 349', '重点攻克药分与药化', '每天背 1 篇英语故事', '冲刺 349 高分'];

  root.innerHTML = `
    <div class="view">
      <div class="card card-pad onboard">
        <div class="onboard-steps" aria-hidden="true"><i class="on"></i><i class="on"></i><i class="on"></i><i class="on"></i></div>
        <div>
          <h1 class="onboard-title">${icon('sparkles')} 欢迎来到药丸星球！先花 30 秒，布置你的专属学习舱</h1>
          <p class="onboard-sub">这些选择之后都可以在「个人中心 › 外观设置」里随时修改。</p>
        </div>

        <div class="settings-block">
          <div class="config-section-label">${icon('user')} 怎么称呼你？</div>
          <input class="input" id="ob-nickname" maxlength="16" placeholder="输入 1–16 个字符的昵称" value="${esc(nickname)}" style="max-width:340px">
        </div>

        <div class="settings-block">
          <div class="config-section-label">${icon('target')} 你的主攻方向</div>
          <div class="choice-grid">
            ${SUBJECT_ORDER.map(s => `
              <button type="button" class="choice-card${s === focus ? ' active' : ''}" data-subject="${s}">
                <strong>${SUBJECT_EMOJI[s] || ''} ${esc(s)} · ${esc((SUBJECT_FALLBACK[s] || {}).name || s)}</strong>
                <small>${esc((SUBJECT_FALLBACK[s] || {}).desc || '')}</small>
              </button>`).join('')}
          </div>
        </div>

        <div class="settings-block">
          <div class="config-section-label">${icon('flag')} 给自己定个小目标（选填）</div>
          <div class="type-chips" id="ob-goals">
            ${goals.map(g => '<button type="button" class="chip' + (g === goal ? ' active' : '') + '" data-goal="' + esc(g) + '">' + esc(g) + '</button>').join('')}
          </div>
          <input class="input mt-1" id="ob-goal" maxlength="60" placeholder="也可以自己写一句，例如：每天坚持 30 分钟" value="${esc(goal)}" style="max-width:520px">
        </div>

        <div class="settings-block">
          <div class="config-section-label">${icon('pets')} 选一只像素伙伴陪你刷题（答题可以喂它升级，之后还能换装）</div>
          <div class="pet-pick-grid" id="ob-pets">
            ${PET_ORDER.map(t => `
              <button type="button" class="pet-pick${t === petType ? ' active' : ''}" data-pet="${t}">
                ${renderPetSVG(t, { scale: 8 })}
                <strong>${esc(PET_META[t].name)} · ${esc(PET_META[t].defaultName)}</strong>
                <span>${esc(PET_META[t].species)}</span>
              </button>`).join('')}
          </div>
          <p class="field-hint" id="ob-pet-line">${esc(PET_META[petType].personality)}</p>
        </div>

        <div class="settings-block">
          <div class="config-section-label">${icon('palette')} 选一套撞色主题和字体</div>
          <div id="ob-appearance">${appearanceMarkup(currentAppearance())}</div>
        </div>

        <div class="onboard-tip">${icon('daily')} 小提示：平台的「每日速递」<strong>每天会推送 5 条精选学习内容，固定包含药学与 AI 两个方向</strong>，记得每天来看看。</div>
        <div class="onboard-foot">
          <span class="field-hint">${store.auth.guest ? '游客模式：数据只保存在这台设备的浏览器里。' : STATIC_BUILD ? '免费网页版：学习数据只保存在当前浏览器；换设备前可在个人中心导出备份。' : '数据会保存在本地档案，并同步到本机服务。'}</span>
          <button type="button" class="btn btn-primary btn-lg" id="ob-finish">${icon('arrowRight')}进入药丸星球</button>
        </div>
      </div>
    </div>`;

  const $ = (s) => root.querySelector(s);
  const petLine = $('#ob-pet-line');
  root.querySelectorAll('.choice-card').forEach(b => b.addEventListener('click', () => {
    focus = b.dataset.subject;
    root.querySelectorAll('.choice-card').forEach(x => x.classList.toggle('active', x === b));
  }));
  root.querySelectorAll('.pet-pick').forEach(b => b.addEventListener('click', () => {
    petType = b.dataset.pet;
    root.querySelectorAll('.pet-pick').forEach(x => x.classList.toggle('active', x === b));
    petLine.textContent = PET_META[petType].personality;
  }));
  root.querySelectorAll('#ob-goals .chip').forEach(b => b.addEventListener('click', () => {
    goal = b.dataset.goal === goal ? '' : b.dataset.goal;
    $('#ob-goal').value = goal;
    root.querySelectorAll('#ob-goals .chip').forEach(x => x.classList.toggle('active', x.dataset.goal === goal));
  }));
  $('#ob-goal').addEventListener('input', (e) => {
    goal = e.target.value;
    root.querySelectorAll('#ob-goals .chip').forEach(x => x.classList.toggle('active', x.dataset.goal === goal));
  });
  const appearanceHost = $('#ob-appearance');
  appearanceHost.addEventListener('click', (e) => {
    const tb = e.target.closest('.theme-swatch'); const fb = e.target.closest('.font-swatch');
    if (tb) { setAppearance(tb.dataset.theme, currentAppearance().font); appearanceHost.innerHTML = appearanceMarkup(currentAppearance()); }
    else if (fb) { setAppearance(currentAppearance().theme, fb.dataset.fontSample); appearanceHost.innerHTML = appearanceMarkup(currentAppearance()); }
  });
  $('#ob-finish').addEventListener('click', async () => {
    const nick = $('#ob-nickname').value.trim();
    if (nick.length > 16) { toast('昵称最多 16 个字符', 'error'); return; }
    if (nick && nick !== store.state.profile.nickname) {
      try { await store.rename(nick); } catch (err) { toast(err.message || '昵称保存失败', 'error'); return; }
    }
    const app = currentAppearance();
    store.completeOnboarding({
      focusSubject: focus, goal: $('#ob-goal').value.trim(), petType,
      theme: app.theme, font: app.font,
    });
    toast('学习舱布置完成，出发！', 'success');
    ctx.navigate('/home');
  });
}
