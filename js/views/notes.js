// 速记本：名词解释翻转卡 / 错题本 / 收藏 / 全部题目
import { store } from '../store.js';
import { icon } from '../icons.js';
import { esc, pct, optionsList, answerText, stripMd, timeAgo, debounce } from '../utils.js';
import { SUBJECT_ORDER, SUBJECT_EMOJI, SUBJECT_FALLBACK, TYPE_NAMES, TYPE_SHORT, MAX_TERM_MASTERY, STATIC_BUILD } from '../constants.js';
import { toast, confirmDialog } from '../ui.js';

function subjInfo(subject) {
  const meta = store.bank.meta || {};
  return (meta.subjects && meta.subjects[subject]) || SUBJECT_FALLBACK[subject] || { name: subject, short: subject };
}
function typeLabel(t) {
  const meta = store.bank.meta || {};
  return (meta.typeNames && meta.typeNames[t]) || TYPE_NAMES[t] || TYPE_SHORT[t] || t;
}

export function render(root, ctx) {
  const tab = ['terms', 'wrong', 'favorites', 'all'].includes(ctx.query.tab) ? ctx.query.tab : 'terms';
  const st = store.state;
  const terms = store.bank.terms || [];
  const questions = store.bank.questions || [];
  const mastered = st.terms?.mastered || {};
  const masteredCount = terms.filter(t => mastered[t.id]).length;
  const wrongCount = Object.keys(st.wrongbook || {}).length;
  const favCount = Object.keys(st.favorites || {}).length;

  const tabs = [
    { id: 'terms', label: '名解速记卡', ico: 'book', count: masteredCount + '/' + terms.length },
    { id: 'wrong', label: '错题本', ico: 'notes', count: wrongCount },
    { id: 'favorites', label: '我的收藏', ico: 'heart', count: favCount },
    { id: 'all', label: '全部题目', ico: 'layers', count: questions.length },
  ];

  const pageSub = {
    terms: '把 50 个名词解释做成翻转卡：先看正面标题回忆答案，再翻面核对。点击“掌握了”会计入通关进度，并给宠物加星粮和经验。掌握率达到 80% 即通关。',
    wrong: '答错、部分正确或自评没答对的题会自动来到这里；之后答对会自动移出。点开题目查看答案和解析，再复习一遍。',
    favorites: '刷题时点“收藏”的题会留在这里，方便随时回看题干、答案与解析。',
    all: '浏览整个 349 题库，支持按科目筛选和关键词搜索。这里只展示题目与答案，不记录作答。',
  }[tab];

  root.innerHTML = `<div class="view notes-view">
    <div class="page-head">
      <div>
        <div class="eyebrow">${icon('notes')} NOTES · 速记本</div>
        <h1>${tab === 'terms' ? '名解速记卡' : tab === 'wrong' ? '错题本' : tab === 'favorites' ? '我的收藏' : '全部题目'}</h1>
        <p class="page-sub">${esc(pageSub)}</p>
      </div>
      <div class="page-actions">
        <a class="btn btn-secondary btn-sm" href="#/practice">${icon('practice')}去刷题</a>
        <button type="button" class="btn btn-secondary btn-sm" id="notes-shuffle-terms" ${tab !== 'terms' ? 'hidden' : ''}>${icon('shuffle')}打乱卡片</button>
      </div>
    </div>
    <div class="notes-tabs-row">
      <div class="tabs" role="tablist">
        ${tabs.map(t => `<a class="tab${t.id === tab ? ' active' : ''}" href="#/notes?tab=${t.id}" role="tab" aria-selected="${t.id === tab}">${icon(t.ico)}${esc(t.label)} <span class="count">${t.count}</span></a>`).join('')}
      </div>
      <span class="text-small muted">${icon('cloud')} ${STATIC_BUILD ? '所有记录都保存在当前浏览器（免费网页版，换设备前请导出备份）' : '所有记录都保存在本机并同步到你的账号'}</span>
    </div>
    <div id="notes-body"></div>
  </div>`;
  const body = root.querySelector('#notes-body');

  if (tab === 'terms') initTerms();
  else initList();

  /* ================= 名解卡片 ================= */
  function initTerms() {
    const subjects = ['全部', ...Array.from(new Set(terms.map(t => t.subject)))];
    let filterSubject = '全部';
    let query = '';
    let order = terms.slice();

    function progressHTML() {
      const m = terms.filter(t => mastered[t.id]).length;
      const p = pct(m, terms.length);
      const pass = p >= Math.round(MAX_TERM_MASTERY * 100);
      return `<div class="card card-pad" style="margin-bottom:14px">
        <div class="row-between" style="gap:10px;flex-wrap:wrap">
          <div class="term-progress-line">${icon('book')} 已掌握 <strong style="color:var(--ink)">${m}</strong> / ${terms.length} 张 · 通关线 ${Math.round(MAX_TERM_MASTERY * 100)}%（${Math.ceil(terms.length * MAX_TERM_MASTERY)} 张）</div>
          <span class="badge ${pass ? 'badge-ok' : 'badge-soft'}">${pass ? '已通关 🎉' : '还差 ' + (Math.ceil(terms.length * MAX_TERM_MASTERY) - m) + ' 张'}</span>
        </div>
        <div class="progress${pass ? ' ok' : ''}" style="margin-top:9px"><i style="width:${p}%"></i></div>
        <div class="text-small muted" style="margin-top:7px">每掌握一张：星粮 +1、宠物经验 +2。点击卡片翻面，按钮在卡片下方。</div>
      </div>`;
    }

    function listHTML() {
      const q = query.trim().toLowerCase();
      const list = order.filter(t => (filterSubject === '全部' || t.subject === filterSubject)
        && (!q || `${t.title} ${t.answer} ${t.subject}`.toLowerCase().includes(q)));
      if (!list.length) {
        return `<div class="empty card card-pad"><div class="empty-emoji">📭</div><h3>没有匹配的名词解释</h3><p>换个关键词或科目试试。</p></div>`;
      }
      return `<div class="term-grid">${list.map(t => {
        const isKnown = !!mastered[t.id];
        return `<div class="term-item" data-term-item="${esc(t.id)}" data-term-text="${esc((t.title + ' ' + t.answer + ' ' + t.subject).toLowerCase())}" data-term-subject="${esc(t.subject)}">
          <button type="button" class="flashcard" data-term-card="${esc(t.id)}" aria-pressed="false" aria-label="名词解释：${esc(t.title)}，点击翻面">
            <span class="flashcard-inner">
              <span class="flashcard-face flashcard-front">
                <span class="fc-top"><span class="subject-badge" data-subject="${esc(t.subject)}">${esc(t.subject)}</span><span class="badge badge-plain">名词解释</span></span>
                <span class="fc-title">${esc(t.title)}</span>
                <span class="fc-question">先试着在脑海里说出它的定义和要点</span>
                <span class="fc-hint">${icon('rotate')} 点击翻面看参考答案</span>
              </span>
              <span class="flashcard-face flashcard-back">
                <span class="fc-top"><span class="subject-badge" data-subject="${esc(t.subject)}">${esc(t.subject)}</span><span class="badge badge-plain">${esc(t.source || '题库')}</span></span>
                <span class="fc-title">${esc(t.title)}</span>
                <span class="fc-answer">${esc(stripMd(t.answer || ''))}</span>
                <span class="fc-hint">${icon('rotate')} 点击翻回正面</span>
              </span>
            </span>
          </button>
          <div class="term-actions">
            ${isKnown ? `<span class="mastered-badge">${icon('checkCircle')} 已掌握</span>` : '<span class="text-small muted">还没掌握？多翻几次</span>'}
            <button type="button" class="btn btn-sm ${isKnown ? 'btn-secondary' : 'btn-yellow'}" data-master="${esc(t.id)}">${isKnown ? '取消掌握' : '✓ 掌握了'}</button>
          </div>
        </div>`;
      }).join('')}</div>`;
    }

    body.innerHTML = `
      ${progressHTML()}
      <div class="questions-toolbar">
        <div class="chips-scroll">${subjects.map(s => `<button type="button" class="chip${s === filterSubject ? ' active' : ''}" data-term-subj="${esc(s)}">${esc(SUBJECT_EMOJI[s] || '')} ${esc(s)}</button>`).join('')}</div>
        <div class="input-wrap"><input type="search" class="input" id="term-search" placeholder="搜索名词或答案关键词…" value="${esc(query)}"></div>
        <span class="text-small muted" id="term-visible-count"></span>
      </div>
      <div id="term-list"></div>`;

    const listBox = body.querySelector('#term-list');
    function paintList() {
      listBox.innerHTML = listHTML();
      const q = query.trim().toLowerCase();
      const n = order.filter(t => (filterSubject === '全部' || t.subject === filterSubject) && (!q || `${t.title} ${t.answer} ${t.subject}`.toLowerCase().includes(q))).length;
      const cnt = body.querySelector('#term-visible-count');
      if (cnt) cnt.textContent = '显示 ' + n + ' / ' + terms.length + ' 张';
    }
    paintList();

    listBox.addEventListener('click', e => {
      const card = e.target.closest('[data-term-card]');
      if (card) {
        const flipped = card.classList.toggle('flipped');
        card.setAttribute('aria-pressed', flipped ? 'true' : 'false');
        return;
      }
      const masterBtn = e.target.closest('[data-master]');
      if (masterBtn) {
        const id = masterBtn.dataset.master;
        const isKnown = !!mastered[id];
        const res = store.setTermMastered(id, !isKnown);
        if (!res.changed) return;
        const item = masterBtn.closest('.term-item');
        const newKnown = !!store.state.terms.mastered[id];
        masterBtn.className = 'btn btn-sm ' + (newKnown ? 'btn-secondary' : 'btn-yellow');
        masterBtn.textContent = newKnown ? '取消掌握' : '✓ 掌握了';
        const actions = item.querySelector('.term-actions');
        const badge = actions.querySelector('.mastered-badge');
        if (newKnown) {
          if (!badge) {
            const span = document.createElement('span');
            span.className = 'mastered-badge';
            span.innerHTML = icon('checkCircle') + ' 已掌握';
            actions.insertBefore(span, masterBtn);
            const hint = actions.querySelector('.text-small');
            if (hint) hint.remove();
          }
          if (res.reward) {
            if (res.reward.leveledUp) toast(`掌握 +1！宠物升到 Lv.${res.reward.newLevel} 啦`, 'success', 3200);
            else toast('掌握 +1 · 星粮 +' + res.reward.food + ' · 经验 +' + res.reward.exp, 'success');
          }
        } else {
          if (badge) badge.remove();
          const hint = document.createElement('span');
          hint.className = 'text-small muted';
          hint.textContent = '还没掌握？多翻几次';
          actions.insertBefore(hint, masterBtn);
          toast('已取消该词条的掌握标记', 'info');
        }
        const prog = body.querySelector('.card.card-pad');
        if (prog) prog.outerHTML = progressHTML();
        // 重新绑定卡片点击后进度卡替换无影响；更新标签计数
        const tabBtn = root.querySelector('.tabs .tab.active .count');
        if (tabBtn) tabBtn.textContent = terms.filter(t => store.state.terms.mastered[t.id]).length + '/' + terms.length;
        return;
      }
    });

    body.querySelector('.questions-toolbar')?.addEventListener('click', e => {
      const chip = e.target.closest('[data-term-subj]');
      if (!chip) return;
      filterSubject = chip.dataset.termSubj;
      body.querySelectorAll('[data-term-subj]').forEach(c => c.classList.toggle('active', c === chip));
      paintList();
    });
    const search = body.querySelector('#term-search');
    let timer = null;
    search.addEventListener('input', () => {
      query = search.value;
      clearTimeout(timer);
      timer = setTimeout(paintList, 120);
    });

    root.querySelector('#notes-shuffle-terms')?.addEventListener('click', () => {
      order = order.map(t => ({ t, r: Math.random() })).sort((a, b) => a.r - b.r).map(x => x.t);
      paintList();
      toast('卡片顺序已打乱', 'info');
      body.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  }

  /* ================= 题目列表 ================= */
  function initList() {
    const isAll = tab === 'all';
    const isWrong = tab === 'wrong';
    const isFav = tab === 'favorites';
    let ids;
    if (isAll) ids = questions.map(q => q.id);
    else if (isWrong) {
      const wb = st.wrongbook || {};
      ids = Object.keys(wb).sort((a, b) => String(wb[b].at || '').localeCompare(String(wb[a].at || '')));
    } else {
      const fb = st.favorites || {};
      ids = Object.keys(fb).sort((a, b) => String(fb[b].at || '').localeCompare(String(fb[a].at || '')));
    }
    let pool = ids.map(id => store.questionMap.get(id)).filter(Boolean);
    const subjects = ['全部', ...Array.from(new Set(pool.map(q => q.subject)))];
    let subjectFilter = '全部';
    let typeFilter = 'all';
    let query = '';
    let pageSize = isAll ? 30 : 40;
    let shown = pageSize;
    const typeSet = Array.from(new Set(pool.map(q => q.type)));
    const meta = store.bank.meta || {};

    if (!pool.length) {
      body.innerHTML = `<div class="empty card card-pad">
        <div class="empty-emoji">${isWrong ? '🎉' : isFav ? '💛' : '📚'}</div>
        <h3>${isWrong ? '错题本是空的' : isFav ? '还没有收藏题目' : '题库是空的'}</h3>
        <p>${isWrong ? '答错或部分正确的题会自动出现在这里；保持下去！也可以去刷题中心开始一组练习。' : isFav ? '刷题时点击“收藏”，好题和易错题就会留在这里。' : '请检查题库数据是否加载成功。'}</p>
        <a class="btn btn-primary" href="#/practice">${icon('practice')}去刷题中心</a>
      </div>`;
      return;
    }

    body.innerHTML = `
      <div class="banner banner-info" style="margin-bottom:14px">${icon('info')}<span>${isAll ? '全部题目支持分页浏览；点击“查看答案”展开答案与解析。' : isWrong ? '这里的题目来自你答错、部分正确或自评没答对的题；答对后会自动移出。' : '收藏的题会保留在这里，随时回看。'}</span></div>
      <div class="questions-toolbar">
        <div class="chips-scroll">${subjects.map(s => `<button type="button" class="chip${s === subjectFilter ? ' active' : ''}" data-list-subj="${esc(s)}">${esc(SUBJECT_EMOJI[s] || '')} ${esc(s)}</button>`).join('')}</div>
        <select class="select" id="list-type-filter" aria-label="按题型筛选" style="width:auto;min-width:120px">
          <option value="all">全部题型</option>
          ${typeSet.map(t => `<option value="${t}">${esc(typeLabel(t))}</option>`).join('')}
        </select>
        <div class="input-wrap"><input type="search" class="input" id="list-search" placeholder="搜索题干 / 答案关键词…"></div>
      </div>
      <div class="text-small muted" id="list-count" style="margin-bottom:10px"></div>
      <div class="question-list" id="question-list"></div>
      <div style="display:flex;justify-content:center;margin-top:16px" id="list-more"></div>`;

    const listBox = body.querySelector('#question-list');
    const moreBox = body.querySelector('#list-more');

    function filtered() {
      const q = query.trim().toLowerCase();
      return pool.filter(item => (subjectFilter === '全部' || item.subject === subjectFilter)
        && (typeFilter === 'all' || item.type === typeFilter)
        && (!q || `${item.stem} ${item.answer || ''} ${item.subject}`.toLowerCase().includes(q)));
    }

    function questionItemHTML(q) {
      const ans = store.state.progress.answers[q.id];
      const inWrong = !!store.state.wrongbook[q.id];
      const inFav = !!store.state.favorites[q.id];
      const record = ans ? `已作答 ${ans.attempts || 0} 次 · 最近：${ans.lastResult === 'right' ? '答对' : ans.lastResult === 'partial' ? '部分正确' : '答错'} · ${esc(timeAgo(ans.lastAt))}` : '尚未作答';
      const answer = q.type === 'short' ? stripMd(q.answer || '') : answerText(q);
      const exp = q.explanation ? stripMd(q.explanation) : '';
      const extra = [];
      if (isWrong) extra.push(`<button type="button" class="btn btn-sm btn-secondary" data-unwrong="${esc(q.id)}">${icon('check')}移出错题本</button>`);
      if (isFav || isAll) extra.push(`<button type="button" class="btn btn-sm btn-${inFav ? 'yellow' : 'ghost'}" data-favtoggle="${esc(q.id)}">${icon('heart')}${inFav ? '已收藏' : '收藏'}</button>`);
      if (isWrong || isFav) extra.push(`<button type="button" class="btn btn-sm btn-primary" data-practice-q="${esc(q.id)}">${icon('play')}练一遍</button>`);
      return `<div class="card question-item collapsed" data-qid="${esc(q.id)}">
        <div class="qi-top">
          <span class="subject-badge" data-subject="${esc(q.subject)}">${esc(q.subject)}</span>
          <span class="type-badge">${esc(typeLabel(q.type))}</span>
          ${q.source ? `<span class="badge badge-plain">${esc(q.source)}</span>` : ''}
          ${ans?.lastResult === 'right' && !isAll ? '<span class="badge badge-ok">最近答对</span>' : ''}
          ${q.phonetic ? `<span class="badge badge-plain">${esc(q.phonetic)}</span>` : ''}
        </div>
        <div class="qi-stem">${esc(q.stem)}</div>
        <div class="qi-body">
          <div class="qi-answer"><b>${q.type === 'short' ? '参考答案' : '正确答案'}：</b>${esc(answer)}</div>
          ${exp ? `<div class="qi-exp">${esc(exp)}</div>` : ''}
          ${q.source ? `<div class="text-small muted" style="margin-top:6px">来源：${esc((() => { const src = String(q.source); const ex = q.exam != null ? String(q.exam) : ''; return ex && !src.includes(ex) && !src.includes(ex.replace(/^模拟卷/, '')) ? src + ' · ' + ex : src; })())}</div>` : ''}
        </div>
        <div class="qi-foot">
          <span class="qi-record">${record}</span>
          <div class="gap-row">
            ${extra.join('')}
            <button type="button" class="qi-toggle" data-toggle-answer>查看答案 ${icon('chevronDown')}</button>
          </div>
        </div>
      </div>`;
    }

    function paint() {
      const list = filtered();
      const slice = list.slice(0, shown);
      listBox.innerHTML = list.length ? slice.map(questionItemHTML).join('') : '<div class="empty card card-pad"><div class="empty-emoji">🔍</div><h3>没有找到匹配的题目</h3><p>换个关键词、题型或科目试试。</p></div>';
      const countEl = body.querySelector('#list-count');
      if (countEl) countEl.textContent = `共 ${list.length} 题${list.length > slice.length ? '，已显示 ' + slice.length + ' 题' : ''}`;
      moreBox.innerHTML = list.length > slice.length
        ? `<button type="button" class="btn btn-secondary" id="load-more">${icon('chevronDown')}加载更多（还有 ${list.length - slice.length} 题）</button>`
        : (list.length > pageSize ? '<span class="text-small muted">已经到底啦</span>' : '');
      moreBox.querySelector('#load-more')?.addEventListener('click', () => { shown += pageSize; paint(); });
    }
    paint();

    listBox.addEventListener('click', e => {
      const toggle = e.target.closest('[data-toggle-answer]');
      if (toggle) {
        const item = toggle.closest('.question-item');
        const collapsed = item.classList.toggle('collapsed');
        toggle.innerHTML = (collapsed ? '查看答案 ' : '收起答案 ') + icon('chevronDown');
        return;
      }
      const unwrong = e.target.closest('[data-unwrong]');
      if (unwrong) {
        const id = unwrong.dataset.unwrong;
        store.update(s => { delete s.wrongbook[id]; });
        const item = unwrong.closest('.question-item');
        item?.remove();
        pool = pool.filter(q => q.id !== id);
        const tabCount = root.querySelector('.notes-view .tabs .tab:nth-child(2) .count');
        if (tabCount) tabCount.textContent = Object.keys(store.state.wrongbook).length;
        toast('已移出错题本', 'success');
        if (!pool.length) initEmptyAfterRemove();
        else updateCountOnly();
        return;
      }
      const favToggle = e.target.closest('[data-favtoggle]');
      if (favToggle) {
        const id = favToggle.dataset.favtoggle;
        const on = store.toggleFavorite(id);
        favToggle.className = 'btn btn-sm ' + (on ? 'btn-yellow' : 'btn-ghost');
        favToggle.innerHTML = icon('heart') + (on ? '已收藏' : '收藏');
        const tabCount = root.querySelector('.notes-view .tabs .tab:nth-child(3) .count');
        if (tabCount) tabCount.textContent = Object.keys(store.state.favorites).length;
        toast(on ? '已加入收藏' : '已取消收藏', 'success');
        if (isFav && !on) {
          const item = favToggle.closest('.question-item');
          item?.remove();
          pool = pool.filter(q => q.id !== id);
          if (!pool.length) initEmptyAfterRemove(); else updateCountOnly();
        }
        return;
      }
      const practiceBtn = e.target.closest('[data-practice-q]');
      if (practiceBtn) {
        const q = store.questionMap.get(practiceBtn.dataset.practiceQ);
        if (!q) return;
        store.update(s => {
          s.activeQuiz = { subject: q.subject, mode: 'single', typeFilter: 'all', ids: [q.id], index: 0, results: [], correct: 0, wrong: 0, partial: 0, startedAt: new Date().toISOString() };
        }, { immediate: true });
        ctx.navigate('/practice/quiz');
        return;
      }
    });

    function updateCountOnly() {
      const list = filtered();
      const countEl = body.querySelector('#list-count');
      if (countEl) countEl.textContent = `共 ${list.length} 题${list.length > Math.min(shown, list.length) ? '，已显示 ' + Math.min(shown, list.length) + ' 题' : ''}`;
      moreBox.innerHTML = '';
      if (list.length > shown) {
        moreBox.innerHTML = `<button type="button" class="btn btn-secondary" id="load-more">加载更多</button>`;
        moreBox.querySelector('#load-more')?.addEventListener('click', () => { shown += pageSize; paint(); });
      }
    }

    function initEmptyAfterRemove() {
      body.innerHTML = `<div class="empty card card-pad"><div class="empty-emoji">${isWrong ? '🎉' : '💛'}</div><h3>${isWrong ? '这一组错题已经清空' : '收藏已经清空'}</h3><p>${isWrong ? '答对后错题会自动移出，继续保持。' : '去刷题时收藏更多好题吧。'}</p><a class="btn btn-primary" href="#/practice">${icon('practice')}去刷题中心</a></div>`;
      const tabCount = root.querySelector(isWrong ? '.notes-view .tabs .tab:nth-child(2) .count' : '.notes-view .tabs .tab:nth-child(3) .count');
      if (tabCount) tabCount.textContent = '0';
    }

    body.querySelector('.questions-toolbar')?.addEventListener('click', e => {
      const chip = e.target.closest('[data-list-subj]');
      if (!chip) return;
      subjectFilter = chip.dataset.listSubj;
      body.querySelectorAll('[data-list-subj]').forEach(c => c.classList.toggle('active', c === chip));
      shown = pageSize;
      paint();
    });
    const typeSel = body.querySelector('#list-type-filter');
    typeSel?.addEventListener('change', () => { typeFilter = typeSel.value; shown = pageSize; paint(); });
    const search = body.querySelector('#list-search');
    if (search) {
      let timer = null;
      search.addEventListener('input', () => {
        query = search.value;
        clearTimeout(timer);
        timer = setTimeout(() => { shown = pageSize; paint(); }, 150);
      });
    }
  }
}
