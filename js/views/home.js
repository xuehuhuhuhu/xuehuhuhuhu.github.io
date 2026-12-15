// 首页：今日概览、每日速递预览、各科进度、养宠一角
import { store } from '../store.js';
import { icon } from '../icons.js';
import { esc, pct, todayKey, fmtDateCN } from '../utils.js';
import { SUBJECT_ORDER, SUBJECT_EMOJI, SUBJECT_FALLBACK, DAILY_POLICY_TEXT, DAILY_POLICY_SHORT, expForLevel, levelTitle } from '../constants.js';
import { renderPetSVG, PET_META } from '../pets-data.js';
import { openAppearanceModal } from '../appearance.js';
import { toast } from '../ui.js';

function greeting() {
  const h = new Date().getHours();
  if (h < 5) return '夜深了';
  if (h < 11) return '早上好';
  if (h < 13) return '中午好';
  if (h < 18) return '下午好';
  return '晚上好';
}

export function render(root, ctx) {
  const st = store.state;
  const meta = store.bank.meta || {};
  const stats = store.getOverallStats();
  const week = store.getWeekActivity();
  const maxWeek = Math.max(1, ...week.map(w => w.count));
  const weekTotal = week.reduce((a, b) => a + b.count, 0);
  const nickname = st.profile.nickname || (store.auth.user && store.auth.user.nickname) || '同学';
  const today = todayKey();
  const daily = st.daily || { read: {}, history: [], bookmarked: {} };
  const readToday = (daily.read && daily.read[today]) || [];
  const focus = st.profile.focusSubject || '药理';
  const focusInfo = store.bank.meta && store.bank.meta.subjects && store.bank.meta.subjects[focus] ? store.bank.meta.subjects[focus] : (SUBJECT_FALLBACK[focus] || { name: focus });
  const activeOutfit = store.getActiveOutfit();
  const outfitSrc = activeOutfit ? (activeOutfit.imageUrl || activeOutfit.dataUrl) : null;
  const pet = st.pet;
  const petMeta = PET_META[pet.type] || PET_META.dragon;
  const needExp = expForLevel(pet.level);
  const petExpPct = pct(pet.exp, needExp);
  const greet = petMeta.greet && petMeta.greet.length ? petMeta.greet[(new Date().getDate() + pet.level) % petMeta.greet.length] : '';
  const activeQuiz = st.activeQuiz;

  const statCards = [
    { ico: 'practice', val: stats.answered + '<small class="muted" style="font-size:13px"> / ' + stats.total + '</small>', label: '已刷题（去重）', sub: '今日活跃 ' + stats.today + ' 次' },
    { ico: 'target', val: stats.accuracy + '<small style="font-size:15px">%</small>', label: '已答题正确率', sub: '按最近一次作答统计' },
    { ico: 'notes', val: String(stats.wrongbook), label: '错题本待巩固', sub: stats.wrongbook ? '答对会自动移出' : '保持得很好' },
    { ico: 'flame', val: stats.streak + '<small style="font-size:14px"> 天</small>', label: '连续学习', sub: stats.streak > 0 ? '今天已打卡' : '今天答一题就算打卡' },
  ].map(c => `<div class="card stat-card">
      <span class="stat-ico">${icon(c.ico)}</span>
      <span class="stat-val">${c.val}</span>
      <span class="stat-label">${esc(c.label)}</span>
      <span class="text-small muted">${esc(c.sub)}</span>
    </div>`).join('');

  const subjectCards = SUBJECT_ORDER.map(s => {
    const info = (meta.subjects && meta.subjects[s]) || SUBJECT_FALLBACK[s] || { name: s, short: s };
    const ss = store.getSubjectStats(s);
    return `<a class="subject-progress-card" data-subject="${s}" href="#/practice?subject=${encodeURIComponent(s)}" style="text-decoration:none">
      <div class="sp-head">
        <span class="subj-tile">${esc(SUBJECT_EMOJI[s] || info.short || s.slice(0, 1))}</span>
        <span class="sp-title"><strong>${esc(info.name || s)}</strong><span>已答 ${ss.answered} / ${ss.total} 题 · 正确率 ${ss.accuracy}%</span></span>
        <span class="sp-num">${ss.coverage}<small>%</small></span>
      </div>
      <div class="progress thin"><i style="width:${ss.coverage}%"></i></div>
    </a>`;
  }).join('');

  const weekCols = week.map(w => {
    const h = w.count > 0 ? Math.max(8, Math.round((w.count / maxWeek) * 100)) : 3;
    return `<div class="week-col${w.today ? ' today' : ''}" title="${esc(w.date)} 学习活力 ${w.count}">
      <span class="bar-val">${w.count || ''}</span>
      <div class="bar-track"><div class="bar-fill" style="height:${h}%"></div></div>
      <span class="bar-label">${w.today ? '今天' : esc(w.label)}</span>
    </div>`;
  }).join('');

  const quickLinks = [
    { href: '#/daily', ico: '📰', title: '每日速递', desc: '5 条药学 + AI' },
    { href: '#/games', ico: '🎮', title: '英语小游戏', desc: '接龙 / 故事背词' },
    { href: '#/pets', ico: '🐾', title: '宠物乐园', desc: '喂食升级、提示词换装' },
    { href: '#/mindmaps', ico: '🧠', title: '思维导图', desc: '7 张知识骨架' },
    { href: '#/community', ico: '💬', title: '研友社区', desc: '经验、答疑、打卡' },
    { href: '#/notes?tab=terms', ico: '🃏', title: '名解速记卡', desc: '50 个名词解释翻卡' },
  ].map(q => `<a class="quick-link" href="${q.href}"><span class="quick-ico">${q.ico}</span><span><strong>${esc(q.title)}</strong><span>${esc(q.desc)}</span></span></a>`).join('');

  root.innerHTML = `
    <div class="view home-view">
      <div class="home-hero card">
        <div class="home-hero-inner">
          <span class="eyebrow">${esc(fmtDateCN(new Date()))}</span>
          <h1>${greeting()}，${esc(nickname)} <span class="wave">👋</span></h1>
          <p>主攻方向是「${esc(focusInfo.name || focus)}」。${stats.answered ? '已经稳稳答过 ' + stats.answered + ' 道题，' : '今天从第一道题开始吧，'}每天进步一点点，349 就会越来越清晰。</p>
          <div class="gap-row">
            <button type="button" class="btn btn-primary" data-go="/practice">${icon(activeQuiz ? 'play' : 'practice')}${activeQuiz ? '继续上次答题' : '开始刷题'}</button>
            <a class="btn btn-yellow" href="#/daily">${icon('daily')}今日速递 ${readToday.length}/5</a>
          </div>
        </div>
        <span class="hero-sticker">${icon('flame')} 连续 ${stats.streak} 天</span>
        <div class="hero-pet-float">${outfitSrc ? '<img src="' + esc(outfitSrc) + '" alt="' + esc(pet.name) + '" style="image-rendering:pixelated">' : renderPetSVG(pet.type, { scale: 8, accessory: pet.accessory })}</div>
      </div>

      <div class="notice-strip">${icon('sun')}<span><strong>每日速递：</strong>${esc(DAILY_POLICY_TEXT)}。${readToday.length >= 5 ? '今天的 5 条已经读完，太棒了！' : '今天已读 ' + readToday.length + ' / 5 条。'}</span></div>

      <div class="home-layout mt-2">
        <div class="home-col">
          <div class="stat-grid">${statCards}</div>

          <div class="card card-pad daily-preview">
            <div class="card-head">
              <div><h3>${icon('sun')} 今日速递 <span class="badge badge-accent">${esc(DAILY_POLICY_SHORT)}</span></h3><p class="muted text-small">今天已读 ${readToday.length} / 5 条 · 已累计读完 ${(daily.history || []).length} 天</p></div>
              <a class="btn btn-sm btn-secondary" href="#/daily">查看全部${icon('arrowRight')}</a>
            </div>
            <div class="daily-mini-list" id="home-daily"><div class="text-small muted">正在准备今天的 5 条精选…</div></div>
          </div>

          <div class="card card-pad">
            <div class="card-head">
              <div><h3>${icon('layers')} 各科进度</h3><p class="muted text-small">已答题数 / 题库总量 · 正确率按最近一次作答</p></div>
              <a class="btn btn-sm btn-secondary" href="#/practice">刷题中心${icon('arrowRight')}</a>
            </div>
            <div class="subject-progress-grid">${subjectCards}</div>
          </div>

          <div class="card card-pad">
            <div class="card-head">
              <div><h3>${icon('chart')} 本周学习活力</h3><p class="muted text-small">最近 7 天的学习动作：答题、喂食、读速递、小游戏都会计入</p></div>
              <span class="badge badge-soft">共 ${weekTotal} 次</span>
            </div>
            <div class="week-chart">${weekCols}</div>
          </div>
        </div>

        <div class="home-col">
          <div class="card card-pad pet-home">
            <div class="card-head">
              <h3>${icon('pets')} 我的伙伴</h3>
              <span class="food-pill">${icon('star')} 星粮 ${pet.food}</span>
            </div>
            <div class="pet-home-inner">
              <div class="pet-home-sprite">${outfitSrc ? '<img src="' + esc(outfitSrc) + '" alt="' + esc(pet.name) + '">' : renderPetSVG(pet.type, { scale: 6, accessory: pet.accessory })}</div>
              <div class="pet-home-info">
                <strong>${esc(pet.name)} <span class="badge badge-accent" style="vertical-align:middle">Lv.${pet.level} ${esc(petMeta.name)}</span></strong>
                <p class="pet-quote">“${esc(greet)}”</p>
                <div class="progress thin"><i style="width:${petExpPct}%"></i></div>
                <div class="text-small muted mt-1">经验 ${pet.exp} / ${needExp} · ${esc(levelTitle(pet.level))}</div>
              </div>
            </div>
            <div class="pet-home-foot">
              <span class="text-small muted">答题得星粮，喂食长经验</span>
              <a class="btn btn-sm btn-primary" href="#/pets">去宠物乐园${icon('arrowRight')}</a>
            </div>
          </div>

          <div class="card card-pad">
            <div class="card-head"><h3>${icon('grid')} 快捷入口</h3></div>
            <div class="quick-grid">${quickLinks}</div>
          </div>

          <div class="card card-pad card-tint">
            <div class="card-head"><h3>${icon('target')} 今日小建议</h3></div>
            <p class="text-small" style="line-height:1.8">
              ${stats.wrongbook > 0 ? '错题本里还有 <strong>' + stats.wrongbook + '</strong> 道题等你回头看一眼，答对后会自动移出。' : '错题本是空的——继续保持！'}
              ${stats.termsMastered >= Math.ceil(stats.termsTotal * 0.8) ? ' 名词解释已掌握 ' + stats.termsMastered + '/' + stats.termsTotal + '，达到通关线啦。' : ' 名词解释已掌握 ' + stats.termsMastered + '/' + stats.termsTotal + '，至少掌握 80% 就算通关。'}
            </p>
            <div class="gap-row mt-2">
              <a class="btn btn-sm btn-secondary" href="#/notes?tab=wrong">${icon('notes')}错题本</a>
              <a class="btn btn-sm btn-secondary" href="#/notes?tab=terms">${icon('book')}名解速记</a>
            </div>
          </div>
        </div>
      </div>
    </div>`;

  root.querySelectorAll('[data-go]').forEach(b => b.addEventListener('click', () => ctx.navigate(b.dataset.go)));
  root.querySelector('.hero-sticker')?.addEventListener('click', () => ctx.navigate('/profile'));
  // 外观按钮在顶栏已有，这里只保留快捷入口。

  // 异步加载每日速递预览
  const dailyBox = root.querySelector('#home-daily');
  store.fetchDaily(today).then(data => {
    if (ctx.signal.aborted) return;
    const items = (data.items || []);
    dailyBox.innerHTML = items.map(it => {
      const track = it.track === 'AI' ? 'ai' : 'pharm';
      const isRead = readToday.includes(it.id);
      return `<a class="daily-mini-item" href="#/daily?date=${encodeURIComponent(today)}" style="text-decoration:none;color:inherit">
        <span class="track-tag ${track}">${it.track === 'AI' ? 'AI' : '药学'}</span>
        <div class="grow"><strong>${esc(it.title)} ${isRead ? '<span class="badge badge-ok">已读</span>' : ''}</strong><span>${esc(it.subject || '')} · ${esc(String(it.content || '').slice(0, 56))}…</span></div>
      </a>`;
    }).join('');
  }).catch(err => {
    if (ctx.signal.aborted) return;
    dailyBox.innerHTML = '<div class="banner banner-warn">' + icon('alertCircle') + '<span>今日速递加载失败：' + esc(err.message) + ' <button type="button" class="link-btn" id="home-daily-retry">重试</button></span></div>';
    const btn = dailyBox.querySelector('#home-daily-retry');
    if (btn) btn.addEventListener('click', () => ctx.navigate('/home'));
  });
}
