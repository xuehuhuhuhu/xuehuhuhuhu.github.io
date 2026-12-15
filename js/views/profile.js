// 个人中心：资料、学习统计、外观、数据导入导出与账号操作
import { store, hydrateState } from '../store.js';
import { icon } from '../icons.js';
import { esc, timeAgo, fmtDateTime, fmtDateCN, fmtClock, pct, todayKey, downloadFile } from '../utils.js';
import { toast, openModal, confirmDialog } from '../ui.js';
import { SUBJECT_ORDER, THEMES, FONTS, APP_NAME, APP_VERSION, STATIC_BUILD } from '../constants.js';
import { currentAppearance, openAppearanceModal, applyStateAppearance } from '../appearance.js';
import { renderPetSVG } from '../pets-data.js';

const MODE_LABELS = { all: '全部题', random: '随机 20 题', unseen: '未做题', wrong: '错题重练', single: '单题练习' };

export function render(root, ctx) {
  root.innerHTML = '';
  const container = document.createElement('div');
  container.className = 'view profile-view';
  root.appendChild(container);

  function statsHTML() {
    const st = store.getOverallStats();
    const boxes = [
      [st.answered, '累计已答题数'],
      [st.accuracy + '%', '答题正确率'],
      [st.wrongbook, '错题本题目'],
      [st.termsMastered + '/' + st.termsTotal, '名解已掌握'],
      [st.streak, '连续学习天数'],
      [st.studyDays, '累计学习天数'],
      [st.storiesDone, '已读英语故事'],
      [st.favorites, '收藏题目'],
    ];
    return boxes.map(b => `<div class="ps-box"><strong>${esc(String(b[0]))}</strong><span>${esc(b[1])}</span></div>`).join('');
  }

  function masteryHTML() {
    return SUBJECT_ORDER.map(subject => {
      const s = store.getSubjectStats(subject);
      const title = s.answered ? `${s.answered}/${s.total} 题 · 正确率 ${s.accuracy}%` : `共 ${s.total} 题 · 还没开始`;
      return `<div class="sm-row" data-subject="${esc(subject)}">
        <div class="sm-head"><strong>${esc(subject)} <span class="badge badge-plain" style="margin-left:4px">${s.coverage}%</span></strong><span>${esc(title)}</span></div>
        <div class="progress thin"><i style="width:${Math.max(s.coverage, s.answered ? 3 : 0)}%"></i></div>
      </div>`;
    }).join('');
  }

  function activityHTML() {
    const sessions = (store.state.progress.sessions || []).slice(0, 7);
    if (!sessions.length) {
      return `<div class="empty" style="padding:22px 12px"><div class="empty-emoji">📝</div><p>还没有答题记录，去刷题中心做一组题吧。</p><a class="btn btn-primary btn-sm" href="#/practice">${icon('practice')}开始刷题</a></div>`;
    }
    return sessions.map(s => {
      const title = `${s.subject || '综合'} · ${MODE_LABELS[s.mode] || '练习'}${s.typeFilter ? ' · ' + s.typeFilter : ''}`;
      const info = `共 ${s.total || 0} 题 · 对 ${s.right || 0} · 错 ${s.wrong || 0} · 部分 ${s.partial || 0}${s.durationSec ? ' · 用时 ' + fmtClock(s.durationSec) : ''}`;
      return `<div class="activity-item">
        <span class="ai-ico">${icon('practice')}</span>
        <div style="flex:1;min-width:0"><strong>${esc(title)}</strong><span>${esc(info)}</span></div>
        <time title="${esc(fmtDateTime(s.at))}">${esc(timeAgo(s.at))}</time>
      </div>`;
    }).join('');
  }

  function template() {
    const s = store.state;
    const user = store.auth.user || {};
    const authed = store.isAuthed;
    const guest = !authed;
    const nickname = s.profile.nickname || user.nickname || '同学';
    const cur = currentAppearance();
    const themeName = (THEMES.find(t => t.id === cur.theme) || THEMES[0]).name;
    const fontName = (FONTS.find(f => f.id === cur.font) || FONTS[0]).name;
    const focus = s.profile.focusSubject || '药理';
    const goal = s.profile.goal || '';
    const pet = s.pet;
    const joinText = s.createdAt ? fmtDateCN(new Date(s.createdAt)) : '';
    return `
      <div class="page-head">
        <div>
          <div class="eyebrow">${icon('profile')} 个人中心</div>
          <h1>我的学习舱</h1>
          <p class="page-sub">管理个人资料、学习计划、外观与数据备份。每个账号的学习记录互相独立，${STATIC_BUILD ? '只保存在当前浏览器（免费网页版，无云端）。建议定期导出 JSON 备份。' : '保存在本机并同步到本地服务。'}</p>
        </div>
      </div>

      <div class="card profile-banner">
        <span class="avatar avatar-lg" aria-hidden="true">${esc((nickname || '学').slice(0, 1))}</span>
        <div class="pb-info">
          <h1>${esc(nickname)}</h1>
          <div class="pb-sub">
            <span>@${esc(user.username || 'guest')}</span>
            <span>·</span>
            <span>主攻 ${esc(focus)}</span>
            <span>·</span>
            <span>${authed ? '<span class="badge badge-ok">已登录账号</span>' : '<span class="badge badge-warn">游客模式 · 仅保存在本机</span>'}</span>
            ${joinText ? `<span>· 加入于 ${esc(joinText)}</span>` : ''}
          </div>
          <div class="pb-sub" style="margin-top:6px"><span>${icon('target')} ${esc(goal || '还没定下学习目标，在右侧设置一个小目标吧')}</span></div>
        </div>
        <div class="pb-actions">
          <button type="button" class="btn btn-secondary btn-sm" data-prof="edit-name">${icon('edit')}修改昵称</button>
          <button type="button" class="btn btn-secondary btn-sm" data-prof="appearance">${icon('palette')}外观设置</button>
          <button type="button" class="btn btn-${guest ? 'primary' : 'ghost'} btn-sm" data-prof="logout">${icon('logout')}${guest ? '去登录 / 注册' : '退出登录'}</button>
        </div>
      </div>

      ${guest ? `<div class="banner banner-info" style="margin-bottom:16px">
        <span>${icon('info')} 你正在使用游客模式：所有数据只保存在当前浏览器（本机）。${STATIC_BUILD ? '注册免费账号后数据同样只保存在这台设备，但账号之间互不影响，还可以发帖记录学习。' : '注册 / 登录后可以把学习记录同步到本机服务端，并参与社区发帖和免费模型换装。'}</span>
        <button type="button" class="btn btn-sm btn-primary" data-prof="logout">去登录 / 注册</button>
      </div>` : ''}

      <div class="profile-grid">
        <div class="profile-col">
          <div class="card card-pad" style="margin-bottom:16px">
            <h3 style="margin-top:0">${icon('chart')} 学习总览</h3>
            <div class="profile-stats">${statsHTML()}</div>
            <div class="soft-note" style="margin-top:12px">${icon('info')} 数据统计来自本账号的答题、名词解释掌握和英语故事记录；答题获得的星粮可以到宠物小屋喂养你的像素伙伴。</div>
          </div>
          <div class="card card-pad" style="margin-bottom:16px">
            <div class="row-between">
              <h3 style="margin-top:0">${icon('target')} 科目掌握度</h3>
              <a class="link-btn" href="#/practice">去刷题${icon('arrowRight')}</a>
            </div>
            <div class="subject-mastery">${masteryHTML()}</div>
          </div>
          <div class="card card-pad">
            <h3 style="margin-top:0">${icon('clock')} 最近学习记录</h3>
            <div class="activity-list">${activityHTML()}</div>
          </div>
        </div>

        <div class="profile-col">
          <div class="card card-pad" style="margin-bottom:16px">
            <h3 style="margin-top:0">${icon('edit')} 学习计划</h3>
            <div class="field">
              <label class="field-label" for="prof-focus">主攻方向</label>
              <select class="select" id="prof-focus">
                ${SUBJECT_ORDER.map(sub => `<option value="${esc(sub)}"${sub === focus ? ' selected' : ''}>${esc(sub)}</option>`).join('')}
              </select>
            </div>
            <div class="field">
              <label class="field-label" for="prof-goal">我的小目标</label>
              <input class="input" id="prof-goal" maxlength="60" placeholder="例如：每天 20 题，稳稳推进" value="${esc(goal)}">
            </div>
            <button type="button" class="btn btn-primary" data-prof="save-plan">${icon('save')}保存学习计划</button>
          </div>

          <div class="card card-pad" style="margin-bottom:16px">
            <h3 style="margin-top:0">${icon('palette')} 外观与字体</h3>
            <p class="text-small muted">当前主题：<strong id="prof-theme-name">${esc(themeName)}</strong> · 当前字体：<strong id="prof-font-name">${esc(fontName)}</strong></p>
            <button type="button" class="btn btn-secondary" data-prof="appearance">${icon('palette')}更换主题与字体</button>
            <p class="field-hint">支持 8 套高级撞色主题（含暗色）与 4 套字体：思源黑体、思源宋体、站酷快乐体、瘦金体。</p>
          </div>

          <div class="card card-pad" style="margin-bottom:16px">
            <h3 style="margin-top:0">${icon('pets')} 我的像素伙伴</h3>
            <div class="row" style="gap:14px;flex-wrap:wrap">
              <span style="width:92px;height:92px;flex:none;border:2px solid var(--line-soft);border-radius:16px;background:var(--surface-2);display:grid;place-items:center;overflow:hidden">${renderPetSVG(pet.type, { scale: 4, accessory: pet.accessory })}</span>
              <div style="flex:1;min-width:160px">
                <strong style="font-family:var(--font-display);font-size:18px">${esc(pet.name)}</strong>
                <div class="text-small muted">Lv.${pet.level} · 星粮 ${pet.food} · 累计喂食 ${pet.totalFed} 次</div>
                <div class="row" style="margin-top:8px;gap:6px;flex-wrap:wrap"><span class="chip">装扮 ${(pet.outfits || []).length} 套</span><span class="chip">伙伴类型：${esc(pet.type)}</span></div>
              </div>
              <a class="btn btn-secondary btn-sm" href="#/pets">${icon('pets')}去宠物小屋</a>
            </div>
          </div>

          <div class="card card-pad" style="margin-bottom:16px">
            <h3 style="margin-top:0">${icon('save')} 数据与账号</h3>
            <div class="text-small muted" style="margin-bottom:6px">同步状态：<span class="badge ${store.syncState === 'saved' ? 'badge-ok' : store.syncState === 'error' || store.syncState === 'offline' ? 'badge-bad' : 'badge-soft'}" id="prof-sync-label">${esc(syncLabel(store.syncState))}</span></div>
            <div class="data-action-row">
              <button type="button" class="btn btn-secondary btn-sm" data-prof="export">${icon('download')}导出学习数据</button>
              <button type="button" class="btn btn-secondary btn-sm" data-prof="import">${icon('upload')}导入学习数据</button>
              <input type="file" id="prof-import-file" accept="application/json,.json" hidden>
              <button type="button" class="btn btn-secondary btn-sm" data-prof="redo-onboard">${icon('sparkles')}重走新手引导</button>
            </div>
            <p class="field-hint">导出的 JSON 包含当前账号的刷题记录、错题本、宠物、外观等全部学习数据，可用于备份或在另一台设备恢复。导入会覆盖当前账号在本机的数据${STATIC_BUILD ? '。免费网页版没有云端，换设备或换浏览器时请先用导出文件迁移。' : '并同步到服务端，请先导出备份。'}</p>
          </div>

          <div class="card card-pad danger-zone">
            <h3 style="margin-top:0">${icon('alert')} 重置学习进度</h3>
            <p class="text-small muted">只会清空答题记录、错题本、收藏、名词解释掌握、英语游戏记录、每日速递阅读记录和活动统计；宠物等级、装扮、个人资料和外观设置会保留。此操作不可撤销。</p>
            <button type="button" class="btn btn-danger btn-sm" data-prof="reset-progress">${icon('trash')}重置学习进度</button>
          </div>
        </div>
      </div>`;
  }

  function syncLabel(state) {
    if (STATIC_BUILD) {
      return ({ saved: '已保存到本机', saving: '保存中…', offline: '离线 · 已保存本机', error: '保存异常（数据在本机）', local: '仅保存在本机', idle: '空闲' })[state] || '空闲';
    }
    return ({ saved: '已同步', saving: '保存中…', offline: '离线，等待联网同步', error: '同步失败（本地已保存）', local: '仅保存在本机', idle: '空闲' })[state] || '空闲';
  }

  function paint() {
    container.innerHTML = template();
  }

  function openEditNickname() {
    const cur = store.state.profile.nickname || '';
    openModal({
      title: '修改昵称', size: 'sm',
      desc: '昵称会显示在个人中心、社区帖子与评论中。',
      body: `<div class="field"><label class="field-label" for="prof-nick-input">昵称（1–16 个字符）</label><input class="input" id="prof-nick-input" maxlength="16" value="${esc(cur)}" autocomplete="off"><div class="form-error" id="prof-nick-error" hidden></div></div>`,
      actions: [
        { label: '取消', cls: 'btn btn-secondary', close: true },
        {
          label: '保存昵称', cls: 'btn btn-primary', icon: 'save',
          onClick: async (close, modal) => {
            const input = modal.querySelector('#prof-nick-input');
            const errEl = modal.querySelector('#prof-nick-error');
            const value = (input ? input.value : '').trim();
            const showErr = (msg) => { if (errEl) { errEl.textContent = msg; errEl.hidden = false; } };
            if (value.length < 1 || value.length > 16) { showErr('昵称需为 1–16 个字符'); return false; }
            try {
              await store.rename(value);
              toast('昵称已更新', 'success');
              paint();
              return true;
            } catch (err) { showErr(err.message || '昵称保存失败'); return false; }
          },
        },
      ],
      onMount: (modal) => {
        const input = modal.bodyEl.querySelector('#prof-nick-input');
        if (input) input.addEventListener('keydown', e => {
          if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); const btn = modal.footBtns[modal.footBtns.length - 1]; if (btn) btn.click(); }
        });
      },
    });
  }

  function openAppearance() {
    openAppearanceModal({
      onChanged: (cur) => {
        const t = THEMES.find(x => x.id === cur.theme) || THEMES[0];
        const f = FONTS.find(x => x.id === cur.font) || FONTS[0];
        const tEl = container.querySelector('#prof-theme-name');
        const fEl = container.querySelector('#prof-font-name');
        if (tEl) tEl.textContent = t.name;
        if (fEl) fEl.textContent = f.name;
      },
    });
  }

  async function savePlan() {
    const sel = container.querySelector('#prof-focus');
    const inp = container.querySelector('#prof-goal');
    const focusSubject = sel ? sel.value : store.state.profile.focusSubject;
    const goal = inp ? inp.value.trim().slice(0, 60) : '';
    store.update(s => { s.profile.focusSubject = focusSubject; s.profile.goal = goal; });
    toast('学习计划已保存', 'success');
    paint();
  }

  function doExport() {
    const user = store.currentUser || {};
    const payload = {
      app: APP_NAME, version: APP_VERSION, exportedAt: new Date().toISOString(),
      user: { username: user.username || 'guest', nickname: store.state.profile.nickname || '' },
      state: store.state,
    };
    const name = `yaowan349-学习数据-${user.username || 'guest'}-${todayKey()}.json`;
    downloadFile(name, JSON.stringify(payload, null, 2), 'application/json');
    toast('学习数据已导出为 JSON 文件', 'success');
  }

  function triggerImport() {
    const input = container.querySelector('#prof-import-file');
    if (input) { input.value = ''; input.click(); }
  }

  async function handleImportFile(file) {
    if (!file) return;
    if (file.size > 4 * 1024 * 1024) { toast('文件过大，不是有效的学习数据备份', 'error'); return; }
    let parsed;
    try {
      const text = await file.text();
      parsed = JSON.parse(text);
    } catch (err) { toast('文件不是有效的 JSON，无法导入', 'error'); return; }
    const raw = parsed && parsed.state ? parsed.state : parsed;
    if (!raw || typeof raw !== 'object' || Array.isArray(raw) || (!raw.progress && !raw.pet && !raw.version)) {
      toast('文件内容不是药丸星球的学习数据备份', 'error'); return;
    }
    const ok = await confirmDialog({
      title: '导入学习数据？',
      message: '导入会覆盖当前账号的全部学习记录（含刷题进度、错题本、宠物、外观设置等）' + (STATIC_BUILD ? '，并保存到当前浏览器。' : '，并同步到本机服务端。') + '建议先导出当前数据备份。',
      confirmText: '确认覆盖导入', danger: true,
    });
    if (!ok) return;
    try {
      store.update(s => {
        const next = hydrateState(raw, s.profile.nickname);
        for (const k of Object.keys(next)) s[k] = next[k];
        s.onboarded = true;
      }, { immediate: true });
      applyStateAppearance(store.state);
      toast('学习数据导入成功', 'success');
      paint();
    } catch (err) {
      toast('导入失败：' + (err.message || '数据格式异常'), 'error');
    }
  }

  async function doLogout() {
    if (store.isAuthed) {
      const ok = await confirmDialog({ title: '退出登录？', message: STATIC_BUILD ? '学习记录已保存在当前浏览器，下次在同一台设备、同一个浏览器登录该账号会自动恢复；换设备前请先导出备份。' : '学习记录已保存在本机并同步到本机服务，下次登录同一账号会自动恢复。', confirmText: '退出登录' });
      if (!ok) return;
      await store.logout();
      toast('已退出登录', 'success');
    } else {
      // 游客模式：退出到登录页（游客数据仍保留在本机 localStorage）
      store.persistLocalNow();
      await store.logout();
    }
  }

  async function doResetProgress() {
    const ok = await confirmDialog({
      title: '重置学习进度？',
      message: '答题记录、错题本、收藏、名词解释掌握、英语游戏记录、每日速递阅读记录和活动统计都会被清空，且无法撤销。',
      confirmText: '确认重置', danger: true,
    });
    if (!ok) return;
    store.resetProgressData();
    toast('学习进度已重置', 'success');
    paint();
  }

  function doRedoOnboard() {
    store.update(s => { s.onboarded = false; }, { immediate: true });
    ctx.navigate('/welcome');
  }

  container.addEventListener('click', e => {
    const act = e.target.closest('[data-prof]');
    if (!act) return;
    const a = act.dataset.prof;
    if (a === 'edit-name') openEditNickname();
    else if (a === 'appearance') openAppearance();
    else if (a === 'save-plan') savePlan();
    else if (a === 'export') doExport();
    else if (a === 'import') triggerImport();
    else if (a === 'redo-onboard') doRedoOnboard();
    else if (a === 'reset-progress') doResetProgress();
    else if (a === 'logout') doLogout();
  });

  container.addEventListener('change', e => {
    if (e.target && e.target.id === 'prof-import-file') handleImportFile(e.target.files && e.target.files[0]);
  });

  const onSync = (e) => {
    const el = container.querySelector('#prof-sync-label');
    if (el) el.textContent = syncLabel(e.detail && e.detail.state);
  };
  store.addEventListener('sync', onSync);
  ctx.signal.addEventListener('abort', () => store.removeEventListener('sync', onSync));

  paint();
}
