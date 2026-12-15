// 每日速递：每天 5 条，固定包含药学与 AI
import { store } from '../store.js';
import { icon } from '../icons.js';
import { esc, todayKey, fmtMD, fmtWeekday, fmtDateCN, addDays } from '../utils.js';
import { DAILY_POLICY_TEXT, DAILY_POLICY_SHORT } from '../constants.js';
import { toast } from '../ui.js';

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function render(root, ctx) {
  const today = todayKey();
  const reqDate = DATE_RE.test(ctx.query.date || '') ? ctx.query.date : today;
  // 不允许选择未来日期
  const date = reqDate > today ? today : reqDate;
  const isToday = date === today;
  let dailyData = null;
  let loading = true;
  let error = '';

  load();

  async function load() {
    loading = true; error = '';
    root.innerHTML = shellHTML();
    bindShell();
    try {
      const data = await store.fetchDaily(date);
      if (ctx.signal.aborted) return;
      dailyData = data; loading = false;
      root.innerHTML = shellHTML();
      bindShell();
    } catch (e) {
      if (ctx.signal.aborted) return;
      loading = false; error = e.message || '加载失败';
      root.innerHTML = shellHTML();
      bindShell();
    }
  }

  function readIds() {
    const read = store.state.daily?.read || {};
    return read[date] || [];
  }
  function bookIds() {
    const b = store.state.daily?.bookmarked || {};
    return b[date] || [];
  }
  function historyDates() {
    const h = store.state.daily?.history || [];
    return h.slice(0, 12);
  }

  function historyHTML() {
    const hist = historyDates();
    if (!hist.length) return '<span class="text-small muted">还没有读完任何一天，今天读完 5 条就会留下印记。</span>';
    return hist.map(d => `<a class="chip${d === date ? ' active' : ''}" href="#/daily?date=${encodeURIComponent(d)}">${icon('calendar')} ${esc(fmtMD(d))}${d === today ? ' · 今天' : ''}</a>`).join('');
  }

  function headerHTML() {
    const rids = readIds();
    const total = dailyData?.items?.length || 5;
    const readCount = rids.filter(id => !dailyData || (dailyData.items || []).some(it => it.id === id)).length;
    const p = Math.min(100, Math.round((readCount / total) * 100));
    const policyNote = dailyData?.policy?.note || '每日速递每天推送 5 条学习内容，固定包含药学与 AI 两个方向（2–3 条药学 + 2–3 条 AI）。';
    let dateLabel = fmtMD(date) + ' · ' + fmtWeekday(date);
    if (isToday) dateLabel += ' · 今天';
    else if (date === addDays(today, -1)) dateLabel += ' · 昨天';
    return `
    <div class="card daily-hero">
      <div class="dh-eyebrow">${icon('sparkles')} DAILY BRIEFING · 每日速递</div>
      <h1>今天也要学点药学，也学点 AI</h1>
      <p class="dh-lead"><strong>每天推送 5 条精选学习内容，固定包含药学与 AI 两个方向。</strong>每条都配有正文和一句“速记提示”，读完 5 条就算今日速递打卡完成。选一个舒服的日期，随时回看以前的速递内容。</p>
      <div class="daily-meta-row">
        <label class="daily-date-box">${icon('calendar')}<input type="date" id="daily-date" value="${esc(date)}" max="${esc(today)}" aria-label="选择速递日期"></label>
        <div class="daily-progress-wrap">
          <div class="row-between text-small" style="margin-bottom:5px"><span>本日阅读进度</span><strong>${readCount} / ${total} 条${p === 100 ? ' · 已读完' : ''}</strong></div>
          <div class="progress${p === 100 ? ' ok' : ''}"><i style="width:${p}%"></i></div>
        </div>
        <span class="badge badge-accent2">${icon('sparkles')} ${esc(DAILY_POLICY_SHORT)}</span>
        ${!isToday ? `<a class="btn btn-sm btn-secondary" href="#/daily">${icon('refresh')}回到今天</a>` : ''}
      </div>
    </div>
    <div class="notice-strip" style="margin-top:-6px">
      <span class="badge badge-accent">为什么是 5 条？</span>
      <span>${esc(policyNote)}</span>
    </div>`;
  }

  function itemHTML(it, i, ridList, bidList) {
    const isAI = it.track === 'AI' || it.category === 'AI';
    const read = ridList.includes(it.id);
    const marked = bidList.includes(it.id);
    return `<article class="card daily-card${isAI ? ' ai' : ''}${read ? ' read' : ''}" data-daily-id="${esc(it.id)}">
      <div class="dc-rail"></div>
      <div class="dc-inner">
        <div class="dc-top">
          <span class="dc-index">${i + 1}</span>
          <span class="track-tag ${isAI ? 'ai' : 'pharm'}">${isAI ? 'AI' : '药学'}</span>
          <span class="badge badge-plain">${esc(it.subject || it.category || '')}</span>
          ${read ? `<span class="badge badge-ok">${icon('checkCircle')} 已读</span>` : `<span class="badge badge-soft">未读</span>`}
          ${marked ? '<span class="badge badge-yellow">已收藏</span>' : ''}
        </div>
        <h2>${esc(it.title)}</h2>
        <div class="dc-content">${esc(it.content)}</div>
        ${it.tip ? `<div class="dc-tip">${icon('bulb')}<div><strong>速记提示：</strong>${esc(it.tip)}</div></div>` : ''}
        <div class="dc-foot">
          <span class="dc-source">${icon('book')} 来源：${esc(it.source || '药学 349 知识库')}</span>
          <div class="dc-actions">
            <button type="button" class="btn btn-sm btn-${marked ? 'yellow' : 'ghost'}" data-daily-book="${esc(it.id)}">${icon('star')}${marked ? '已收藏' : '收藏'}</button>
            ${read
              ? `<button type="button" class="btn btn-sm btn-secondary" disabled>${icon('check')}已读</button>`
              : `<button type="button" class="btn btn-sm btn-primary" data-daily-read="${esc(it.id)}">${icon('eye')}标记已读</button>`}
          </div>
        </div>
      </div>
    </article>`;
  }

  function shellHTML() {
    const rids = readIds();
    const bids = bookIds();
    let bodyHTML = '';
    if (loading) {
      bodyHTML = `<div class="card card-pad empty"><div class="empty-emoji">📡</div><h3>正在准备 ${esc(fmtMD(date))} 的 5 条速递…</h3><p>每天 5 条：2–3 条药学 + 2–3 条 AI。</p></div>`;
    } else if (error) {
      bodyHTML = `<div class="card card-pad empty"><div class="empty-emoji">😵‍💫</div><h3>速递加载失败</h3><p>${esc(error)}</p><button type="button" class="btn btn-primary" id="daily-retry">${icon('refresh')}重新加载</button></div>`;
    } else if (!dailyData || !dailyData.items || !dailyData.items.length) {
      bodyHTML = `<div class="card card-pad empty daily-empty-date"><div class="empty-emoji">🍃</div><h3>这一天暂时没有速递内容</h3><p>试试换一个日期，或者回到今天。</p><a class="btn btn-primary" href="#/daily">回到今天</a></div>`;
    } else {
      const items = dailyData.items;
      bodyHTML = `<div class="daily-list">${items.map((it, i) => itemHTML(it, i, rids, bids)).join('')}</div>`;
      const allRead = items.every(it => rids.includes(it.id));
      if (allRead) {
        bodyHTML = `<div class="banner banner-success" style="margin-bottom:14px">${icon('award')}<div><strong>本日 5 条速递已读完，打卡成功！</strong><br><span class="text-small">已记入连续学习天数。明天再来看看新的 5 条吧。</span></div></div>` + bodyHTML;
      }
    }
    return `<div class="view daily-view">
      ${headerHTML()}
      <div id="daily-body">${bodyHTML}</div>
      <div class="card card-pad" style="margin-top:18px">
        <div class="card-head" style="margin-bottom:8px"><h3>${icon('clock')} 速递打卡足迹</h3><span class="text-small muted">读完当天 5 条才会点亮</span></div>
        <div class="daily-history">${historyHTML()}</div>
      </div>
    </div>`;
  }

  function bindShell() {
    const dateInput = root.querySelector('#daily-date');
    dateInput?.addEventListener('change', () => {
      const v = dateInput.value;
      if (!DATE_RE.test(v)) { dateInput.value = date; return; }
      if (v > today) { toast('还没到那一天呢，先看今天或以前的速递吧', 'info'); dateInput.value = date; return; }
      ctx.navigate('/daily?date=' + encodeURIComponent(v));
    });
    root.querySelector('#daily-retry')?.addEventListener('click', load);
    root.querySelector('#daily-body')?.addEventListener('click', e => {
      const readBtn = e.target.closest('[data-daily-read]');
      if (readBtn) {
        const id = readBtn.dataset.dailyRead;
        const total = dailyData?.items?.length || 5;
        const before = (store.state.daily.history || []).includes(date);
        const isNew = store.markDailyRead(date, id, total);
        if (!isNew) return;
        const nowComplete = (store.state.daily.history || []).includes(date) && !before;
        const nowRead = readIds().length;
        if (nowComplete) {
          toast(`读完今天的 ${total} 条速递，打卡成功！`, 'success', 3400);
          confettiBurst();
        } else {
          toast(`已读 ${Math.min(nowRead, total)} / ${total} 条`, 'success');
        }
        root.innerHTML = shellHTML();
        bindShell();
        return;
      }
      const bookBtn = e.target.closest('[data-daily-book]');
      if (bookBtn) {
        const id = bookBtn.dataset.dailyBook;
        const on = store.toggleDailyBookmark(date, id);
        root.innerHTML = shellHTML();
        bindShell();
        toast(on ? '已收藏这条速递' : '已取消收藏', 'success');
      }
    });
  }

  function confettiBurst() {
    try {
      const colors = ['var(--accent)', 'var(--accent-2)', 'var(--accent-3)'];
      for (let i = 0; i < 26; i++) {
        const el = document.createElement('i');
        el.className = 'confetti';
        el.style.left = (20 + Math.random() * 60) + 'vw';
        el.style.background = colors[i % colors.length];
        el.style.animationDelay = (Math.random() * 0.25) + 's';
        el.style.transform = 'rotate(' + Math.random() * 360 + 'deg)';
        document.body.appendChild(el);
        setTimeout(() => el.remove(), 1600);
      }
    } catch (e) {}
  }
}
