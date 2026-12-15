// 刷题中心 + 答题引擎
import { store } from '../store.js';
import { icon } from '../icons.js';
import { esc, pct, shuffle, optionsList, splitAnswerLetters, isRightJudge, checkFill, answerText, stripMd, shortKeywords, timeAgo } from '../utils.js';
import { SUBJECT_ORDER, SUBJECT_EMOJI, SUBJECT_FALLBACK, RULE_CARDS, PRACTICE_MODES, TYPE_NAMES, TYPE_SHORT, SUBJECT_COLORS } from '../constants.js';
import { toast, confirmDialog } from '../ui.js';

/* ============================================================
 * 刷题中心
 * ============================================================ */
export function render(root, ctx) {
  const meta = store.bank.meta || {};
  const metaSubjects = meta.subjects || {};
  const typeNames = meta.typeNames || TYPE_NAMES;
  let selectedSubject = ctx.query.subject && SUBJECT_ORDER.includes(ctx.query.subject)
    ? ctx.query.subject
    : ((store.state.profile.focusSubject && SUBJECT_ORDER.includes(store.state.profile.focusSubject)) ? store.state.profile.focusSubject : '药理');
  let selectedType = 'all';
  let selectedMode = 'all';

  function questionsOf(subject) {
    return store.bank.questions.filter(q => q.subject === subject);
  }
  function countsByType(subject) {
    const c = {};
    for (const q of questionsOf(subject)) c[q.type] = (c[q.type] || 0) + 1;
    return c;
  }
  function subjectInfo(subject) {
    return metaSubjects[subject] || SUBJECT_FALLBACK[subject] || { name: subject, short: subject, desc: '', types: [] };
  }
  function typeLabel(type) { return typeNames[type] || TYPE_NAMES[type] || TYPE_SHORT[type] || type; }
  function poolFor(subject, type, mode) {
    const st = store.state;
    let pool = questionsOf(subject);
    if (type !== 'all') pool = pool.filter(q => q.type === type);
    if (mode === 'unseen') pool = pool.filter(q => !st.progress.answers[q.id]);
    else if (mode === 'wrong') pool = pool.filter(q => st.wrongbook[q.id]);
    else if (mode === 'random') pool = shuffle(pool).slice(0, 20);
    return pool;
  }

  function subjectCardsHTML() {
    return SUBJECT_ORDER.map(s => {
      const info = subjectInfo(s);
      const all = questionsOf(s);
      const ss = store.getSubjectStats(s);
      const c = countsByType(s);
      const types = (info.types && info.types.length ? info.types : Object.keys(c));
      const typeChips = types.filter(t => c[t]).map(t => `<span class="badge badge-plain">${esc(TYPE_SHORT[t] || typeLabel(t))} ${c[t]}</span>`).join('');
      return `<button type="button" class="subject-card${s === selectedSubject ? ' active' : ''}" data-subject-card="${esc(s)}" data-subject="${esc(s)}" aria-pressed="${s === selectedSubject}">
        <div class="sc-top">
          <span class="sc-icon">${esc(SUBJECT_EMOJI[s] || (info.short || s).slice(0, 1))}</span>
          <span class="sc-name"><strong>${esc(info.name || s)}</strong><small>${esc(info.desc || '')}</small></span>
        </div>
        <div class="sc-types">${typeChips}</div>
        <div class="sc-foot"><span>已答 ${ss.answered} / ${ss.total} · 正确率 ${ss.accuracy}%</span><span class="sc-total">${ss.coverage}<small>%</small></span></div>
        <div class="progress thin sc-progress"><i style="width:${ss.coverage}%"></i></div>
      </button>`;
    }).join('');
  }

  function configHTML() {
    const subject = selectedSubject;
    const info = subjectInfo(subject);
    const counts = countsByType(subject);
    const types = (info.types && info.types.length ? info.types.filter(t => counts[t]) : Object.keys(counts));
    const st = store.state;
    const wrongCount = questionsOf(subject).filter(q => st.wrongbook[q.id]).length;
    const modeOptions = PRACTICE_MODES.map(m => {
      const disabled = m.id === 'wrong' && wrongCount === 0;
      return `<label class="mode-option" title="${esc(m.desc)}">
        <input type="radio" name="practice-mode" value="${m.id}" ${m.id === selectedMode ? 'checked' : ''} ${disabled ? 'disabled' : ''}>
        <span><strong>${esc(m.name)}</strong><small>${esc(m.id === 'wrong' ? (wrongCount ? `错题本里有 ${wrongCount} 题` : '本机暂无错题') : m.desc)}</small></span>
      </label>`;
    }).join('');
    const pool = poolFor(subject, selectedType, selectedMode);
    const total = questionsOf(subject).length;
    const estimate = Math.max(1, Math.round(pool.length * 0.7));
    const startDisabled = pool.length === 0;
    return `
      <div class="card-head" style="margin-bottom:2px">
        <h3 style="margin:0;font-size:18px;display:flex;align-items:center;gap:8px">${icon('edit')} 组一套练习</h3>
      </div>
      <p class="text-small muted">当前科目：<strong style="color:var(--ink)">${esc(info.name || subject)}</strong> · 共 ${total} 题</p>
      <div class="config-section-label"><span>题型范围</span><span>${esc(info.short || subject)}</span></div>
      <div class="type-chips" id="type-chips">
        <button type="button" class="chip${selectedType === 'all' ? ' active' : ''}" data-type="all">全部题型 <span class="count">${total}</span></button>
        ${types.map(t => `<button type="button" class="chip${selectedType === t ? ' active' : ''}" data-type="${t}">${esc(typeLabel(t))} <span class="count">${counts[t] || 0}</span></button>`).join('')}
      </div>
      <div class="config-section-label"><span>练习模式</span><span>${selectedMode === 'wrong' ? '错题本' : ''}</span></div>
      <div class="mode-grid" id="mode-grid">${modeOptions}</div>
      <div class="config-start">
        <button type="button" class="btn btn-primary btn-lg btn-block" id="start-practice"${startDisabled ? ' disabled' : ''}>${icon('play')}${selectedMode === 'random' ? '随机抽题 · ' + pool.length + ' 题' : '开始刷题 · ' + pool.length + ' 题'}</button>
        <div class="config-info">
          ${startDisabled
            ? '这个组合下暂时没有题目，换个题型或模式试试。'
            : `本组将练习 <strong>${pool.length}</strong> 题，预计 ${estimate} 分钟。答对自动移出错题本，答错 / 部分正确自动收入错题本；每答一题都会获得星粮和经验，回宠物乐园可以喂食。`}
        </div>
      </div>`;
  }

  function headerHTML() {
    const aq = store.state.activeQuiz;
    const resume = aq && Array.isArray(aq.ids) && aq.ids.length
      ? `<div class="banner banner-accent" style="margin-bottom:16px;display:flex;align-items:center;gap:10px;flex-wrap:wrap">
          ${icon('clock')}
          <div class="grow"><strong>有一组练习还没做完：${esc(aq.subject || '')} · 已答 ${(aq.results || []).filter(Boolean).length} / ${aq.ids.length} 题</strong>
          <div class="text-small muted">进度已保存在本机，随时可以接着做。</div></div>
          <div class="gap-row">
            <button type="button" class="btn btn-primary btn-sm" id="resume-quiz">${icon('play')}继续答题</button>
            <button type="button" class="btn btn-ghost btn-sm" id="discard-quiz">放弃</button>
          </div>
        </div>`
      : '';
    return `<div class="view page-head">
      <div>
        <div class="eyebrow">${icon('practice')} PRACTICE · 刷题中心</div>
        <h1>按 349 规则刷题</h1>
        <p class="page-sub">题库来自协和 349 五套模拟卷与补充题：药理 / 药剂练选择与判断，药分 / 药化练填空与简答，药管练简答，另有英语六级词义题。每道题提交后立即判对错、给答案和速记卡。</p>
      </div>
      <div class="page-actions">
        <a class="btn btn-secondary btn-sm" href="#/notes?tab=wrong">${icon('notes')}错题本</a>
        <a class="btn btn-secondary btn-sm" href="#/notes?tab=terms">${icon('book')}名解速记</a>
      </div>
    </div>
    ${resume}
    <div class="rule-grid">${RULE_CARDS.map(r => `<div class="rule-card" data-subject="${esc(r.subject)}"><strong><span class="rule-pill">${esc(r.subject)}</span></strong><p>${esc(r.types)}<br>${esc(r.note)}</p></div>`).join('')}</div>
    <div class="practice-layout">
      <div>
        <div class="card card-pad">
          <div class="card-head" style="margin-bottom:12px"><h3>${icon('book')} 选一科开始</h3><span class="text-small muted">点击科目卡片切换</span></div>
          <div class="subject-cards" id="subject-cards">${subjectCardsHTML()}</div>
        </div>
        <div class="card card-pad practice-list-panel" id="practice-history">
          ${historyHTML()}
        </div>
      </div>
      <aside class="card card-pad config-panel" id="config-panel">${configHTML()}</aside>
    </div>`;
  }

  function historyHTML() {
    const sessions = (store.state.progress.sessions || []).slice(0, 6);
    if (!sessions.length) {
      return `<div class="card-head" style="margin-bottom:6px"><h3>${icon('clock')} 最近练习</h3></div>
        <p class="text-small muted">还没有练习记录。选一科、选择题型，开始第一组吧。</p>`;
    }
    return `<div class="card-head" style="margin-bottom:10px"><h3>${icon('clock')} 最近练习</h3><span class="text-small muted">共 ${(store.state.progress.sessions || []).length} 组</span></div>
      <div class="activity-list">${sessions.map(s => {
        const total = s.total || ((s.right || 0) + (s.wrong || 0) + (s.partial || 0));
        const right = s.right || 0;
        return `<div class="activity-item">
          <span class="ai-ico">${esc(SUBJECT_EMOJI[s.subject] || '📘')}</span>
          <div class="grow"><strong>${esc(s.subject || '练习')} · ${esc(TYPE_SHORT[s.typeFilter] || '综合')}</strong><span>答对 ${right}/${total} · 正确率 ${pct(right, total)}%${s.durationSec ? ' · 用时 ' + Math.max(1, Math.round(s.durationSec / 60)) + ' 分钟' : ''}</span></div>
          <time>${esc(timeAgo(s.at))}</time>
        </div>`;
      }).join('')}</div>`;
  }

  function bind() {
    root.querySelectorAll('[data-subject-card]').forEach(btn => btn.addEventListener('click', () => {
      selectedSubject = btn.dataset.subjectCard;
      selectedType = 'all';
      selectedMode = 'all';
      refresh();
    }));
    root.querySelector('#type-chips')?.addEventListener('click', e => {
      const chip = e.target.closest('[data-type]');
      if (!chip) return;
      selectedType = chip.dataset.type;
      refresh();
    });
    root.querySelectorAll('input[name="practice-mode"]').forEach(radio => {
      radio.addEventListener('change', () => {
        if (radio.checked) { selectedMode = radio.value; refresh(); }
      });
    });
    root.querySelector('#start-practice')?.addEventListener('click', startQuiz);
    root.querySelector('#resume-quiz')?.addEventListener('click', () => ctx.navigate('/practice/quiz'));
    root.querySelector('#discard-quiz')?.addEventListener('click', async () => {
      const ok = await confirmDialog({ title: '放弃这组练习？', message: '未完成的答题进度会被清空，已提交的题目记录不受影响。', confirmText: '放弃', danger: true });
      if (!ok) return;
      store.update(s => { s.activeQuiz = null; }, { immediate: true });
      refresh();
    });
    if (ctx.query.subject && root.querySelector('.subject-card.active')) {
      ctx.query = { ...ctx.query, subject: selectedSubject };
    }
    if (ctx.query.subject) {
      // 保持外部地址与当前选择一致
      try { if (history.replaceState) history.replaceState(null, '', '#/practice?subject=' + encodeURIComponent(selectedSubject)); } catch (e) {}
    }
  }

  function refresh() {
    root.innerHTML = headerHTML();
    bind();
  }

  async function startQuiz() {
    const pool = poolFor(selectedSubject, selectedType, selectedMode);
    if (!pool.length) { toast('这个组合下暂时没有题目', 'info'); return; }
    const aq = store.state.activeQuiz;
    if (aq && Array.isArray(aq.ids) && aq.ids.length && (aq.results || []).filter(Boolean).length > 0) {
      const ok = await confirmDialog({ title: '替换未完成的练习？', message: '现在开始新的练习，上一组未完成的进度会被替换（已提交的答题记录仍会保留）。', confirmText: '开始新的', cancelText: '再想想' });
      if (!ok) return;
    }
    const ids = pool.map(q => q.id);
    store.update(s => {
      s.activeQuiz = {
        subject: selectedSubject, mode: selectedMode, typeFilter: selectedType, ids,
        index: 0, results: [], correct: 0, wrong: 0, partial: 0, startedAt: new Date().toISOString(),
      };
    }, { immediate: true });
    ctx.navigate('/practice/quiz');
  }

  refresh();
}

/* ============================================================
 * 答题界面
 * ============================================================ */
const BLANK_PAT = /（[\s\u3000]*）|_{2,}|（\s*\d+\s*）|\(\s*[\s\u3000]*\)/g;

function typeLabelOf(type) {
  const meta = store.bank.meta || {};
  return (meta.typeNames && meta.typeNames[type]) || TYPE_NAMES[type] || TYPE_SHORT[type] || type;
}
function shortTypeLabel(type) { return TYPE_SHORT[type] || type; }
function subjectColor(subject) { return SUBJECT_COLORS[subject] || 'var(--accent)'; }

function memoryText(q) {
  if (q.type === 'single' || q.type === 'multi') {
    const opts = optionsList(q);
    const picked = splitAnswerLetters(q.answer).map(l => { const o = opts.find(x => x.key === l); return o ? l + '. ' + o.text : l; });
    let t = '答案 ' + (splitAnswerLetters(q.answer).join('') || q.answer) + '：' + (picked.join('；') || answerText(q));
    if (q.explanation) {
      const exp = stripMd(q.explanation).replace(/\s+/g, ' ').trim();
      t += '\n' + (exp.length > 150 ? exp.slice(0, 150) + '…' : exp);
    }
    return t;
  }
  if (q.type === 'judge') {
    let t = '本题' + (isRightJudge(q.answer) ? '正确（√）' : '错误（×）');
    if (q.explanation) {
      const exp = stripMd(q.explanation).replace(/\s+/g, ' ').trim();
      if (exp) t += '\n' + (exp.length > 150 ? exp.slice(0, 150) + '…' : exp);
    }
    return t;
  }
  if (q.type === 'fill') {
    const blanks = q.blanks || [];
    return blanks.map((b, i) => '第 ' + (i + 1) + ' 空：' + b).join('\n');
  }
  const points = stripMd(q.answer || '').split(/\n+/).map(s => s.trim()).filter(Boolean).slice(0, 4);
  return '参考答案要点：\n' + points.join('\n');
}

function fillStemWithInputs(q, values, disabled, details) {
  let html = '';
  let last = 0;
  let i = 0;
  const stem = String(q.stem || '');
  for (const m of stem.matchAll(BLANK_PAT)) {
    html += esc(stem.slice(last, m.index));
    const val = values && values[i] != null ? values[i] : '';
    let cls = 'fill-inline-input';
    if (disabled && details && details[i]) cls += details[i].ok ? ' ok' : ' bad';
    html += `<input type="text" class="${cls}" data-blank="${i}" value="${esc(val)}" placeholder="第 ${i + 1} 空" autocomplete="off" spellcheck="false" aria-label="第 ${i + 1} 空答案"${disabled ? ' disabled' : ''}>`;
    last = m.index + m[0].length;
    i++;
  }
  html += esc(stem.slice(last));
  if (i === 0) {
    html += `<div style="margin-top:10px"><input type="text" class="fill-inline-input" data-blank="0" value="${esc((values && values[0]) || '')}" placeholder="第 1 空" autocomplete="off"${disabled ? ' disabled' : ''}></div>`;
  }
  return html;
}

function correctInputCount(q, values) {
  const res = checkFill(q, values || []);
  return res.details.filter(d => d.ok).length;
}

export function renderQuiz(root, ctx) {
  root.innerHTML = '<div class="view quiz-view"><div id="quiz-stage"></div></div>';
  const stage = root.querySelector('#quiz-stage');
  let showingSummary = false;
  let summaryData = null;
  let rewardNote = null;
  let pendingShort = false;
  let shortDraft = '';
  // 当前题目的临时作答状态
  let selectedKeys = new Set();
  let selectedJudge = null;
  let fillValues = [];
  let fillDirty = false;

  function getAQ() { return store.state.activeQuiz; }
  function currentQuestion() {
    const aq = getAQ();
    if (!aq || !Array.isArray(aq.ids)) return null;
    const idx = Math.min(Math.max(0, aq.index || 0), aq.ids.length - 1);
    return store.questionMap.get(aq.ids[idx]) || null;
  }
  function currentRecord() {
    const aq = getAQ();
    if (!aq) return null;
    return (aq.results || [])[aq.index] || null;
  }

  function resetLocal(q, record, { keepPending = false } = {}) {
    selectedKeys = new Set();
    selectedJudge = null;
    fillValues = [];
    fillDirty = false;
    if (!keepPending) pendingShort = false;
    if (q && record) {
      if (q.type === 'single' && record.selected) selectedKeys = new Set([record.selected]);
      if (q.type === 'multi') selectedKeys = new Set(Array.isArray(record.selected) ? record.selected : (record.selected ? [record.selected] : []));
      if (q.type === 'judge') selectedJudge = record.selected || null;
      if (q.type === 'fill') fillValues = Array.isArray(record.values) ? record.values.slice() : [];
    }
  }

  function enterCurrentQuestion() {
    const aq = getAQ();
    if (!aq) return;
    if (!Array.isArray(aq.results)) {
      store.update(s => { if (s.activeQuiz) s.activeQuiz.results = []; });
    }
    const q = currentQuestion();
    if (!q) return;
    rewardNote = null;
    resetLocal(q, currentRecord());
    // 清理之前题目残留的短答草稿
    shortDraft = '';
  }

  function emptyQuizHTML() {
    return `<div class="view"><div class="card card-pad empty" style="max-width:620px;margin:40px auto">
      <div class="empty-emoji">🧪</div>
      <h2>还没有进行中的练习</h2>
      <p>去刷题中心选一科和题型，开始一组新的练习吧。</p>
      <a class="btn btn-primary" href="#/practice">${icon('practice')}去刷题中心</a>
    </div></div>`;
  }

  function render() {
    if (showingSummary) { drawSummary(); return; }
    const aq = getAQ();
    if (!aq || !Array.isArray(aq.ids) || !aq.ids.length) { stage.innerHTML = emptyQuizHTML(); return; }
    const total = aq.ids.length;
    const idx = Math.min(Math.max(0, aq.index || 0), total - 1);
    const q = store.questionMap.get(aq.ids[idx]);
    if (!q) {
      // 跳过不存在的题
      skipMissing();
      return;
    }
    const record = (aq.results || [])[idx] || null;
    const submitted = !!record;
    const ans = store.state.progress.answers || {};
    const doneCount = (aq.results || []).filter(Boolean).length;
    const typeLabel = typeLabelOf(q.type);
    const isFav = !!store.state.favorites[q.id];
    const subjInfo = (store.bank.meta.subjects && store.bank.meta.subjects[q.subject]) || {};

    /* ---- 题干 / 作答区 ---- */
    let stemHTML = '';
    let bodyHTML = '';
    let actionsHTML = '';
    const type = q.type;

    if (type === 'single' || type === 'multi') {
      stemHTML = `<div class="quiz-stem"><span class="stem-num">${idx + 1}.</span>${esc(q.stem)}${q.phonetic ? `<div class="quiz-stem-sub">${esc(q.phonetic)}</div>` : ''}</div>`;
      const opts = optionsList(q);
      const rightLetters = splitAnswerLetters(q.answer);
      bodyHTML = `<div class="quiz-options" id="quiz-options">${opts.map((o, i) => {
        let cls = 'option-btn';
        if (!submitted && selectedKeys.has(o.key)) cls += ' selected';
        if (submitted) {
          const isRight = rightLetters.includes(o.key);
          const isPicked = selectedKeys.has(o.key);
          if (isRight) cls += ' is-correct';
          else if (isPicked) cls += ' is-wrong';
          else cls += ' is-dim';
        }
        let mark = '';
        if (submitted) {
          if (rightLetters.includes(o.key)) mark = icon('check') + '正确答案';
          else if (selectedKeys.has(o.key)) mark = icon('x') + '你的选择';
        }
        return `<button type="button" class="${cls}" data-option="${esc(o.key)}" ${submitted ? 'disabled' : ''}>
          <span class="opt-key">${esc(o.key)}</span>
          <span class="opt-text">${esc(o.text)}</span>
          <span class="opt-mark">${mark}</span>
        </button>`;
      }).join('')}</div>`;
    } else if (type === 'judge') {
      stemHTML = `<div class="quiz-stem"><span class="stem-num">${idx + 1}.</span>${esc(q.stem)}</div>`;
      const rightVal = isRightJudge(q.answer) ? '√' : '×';
      bodyHTML = `<div class="judge-options" id="judge-options">${[['√', '正确'], ['×', '错误']].map(([val, label]) => {
        let cls = 'judge-btn';
        const picked = submitted ? selectedJudge === val : selectedJudge === val;
        if (picked) cls += ' selected';
        if (submitted) {
          if (val === rightVal) { cls = 'judge-btn is-correct'; if (picked) cls += ' selected'; }
          else if (picked) cls += ' is-wrong';
          else cls += ' is-dim';
        }
        return `<button type="button" class="${cls}" data-judge="${val}" ${submitted ? 'disabled' : ''}>
          <span class="judge-mark">${val}</span><span>${label}</span>
        </button>`;
      }).join('')}</div>`;
    } else if (type === 'fill') {
      const details = submitted ? checkFill(q, record.values || []).details : null;
      bodyHTML = `<div class="fill-answer-area" id="fill-area">
        <div class="fill-stem fill-answer-area" style="margin-top:0">${fillStemWithInputs(q, submitted ? record.values : fillValues, submitted, details)}</div>
        ${submitted ? `<div class="fill-feedback">${details.map((d, i) => `<div class="fill-feedback-row ${d.ok ? 'ok' : 'bad'}">
            ${icon(d.ok ? 'checkCircle' : 'xCircle')}<span>第 ${i + 1} 空：${d.ok ? '答对了' : '你的答案：' + esc(d.input || '（空）') + ' · 正确：' + esc(d.expected || '')}</span>
          </div>`).join('')}</div>` : `<div class="fill-hints">${icon('bulb')} 直接在空格里填写答案（不用写“第 1 空”），填完点“提交答案”。支持常见同义写法与括号内备选，例如“通则（附录）”写“通则”或“附录”都算对。</div>`}
      </div>`;
    } else if (type === 'short') {
      const keys = shortKeywords(q).slice(0, 6);
      const value = submitted ? (record.text || '') : (pendingShort ? shortDraft : shortDraft);
      bodyHTML = `<div class="short-answer-area" id="short-area">
        <div class="short-guide"><span class="text-small muted">${icon('bulb')} 作答提示（关键词）：</span>${keys.length ? keys.map(k => `<span class="badge badge-soft">${esc(k)}</span>`).join('') : '<span class="text-small muted">按参考答案的要点分条作答即可</span>'}</div>
        <textarea class="textarea short-textarea" id="short-textarea" placeholder="先自己写一写（分点作答更好），再提交对照参考答案并自评。写不出来也可以直接提交，对照答案记忆。" ${submitted || pendingShort ? 'disabled' : ''} ${pendingShort ? '' : 'spellcheck="false"'}${submitted ? '' : ' autofocus'}>${esc(value)}</textarea>
        <div class="text-small muted">简答题不自动判分：先自己作答，对照参考答案后，按实际掌握程度自评“答对了 / 答对部分 / 没答对”。</div>
      </div>`;
    }

    /* ---- 答案 / 结果区 ---- */
    let resultHTML = '';
    if (submitted) {
      const result = record.result;
      const banner = result === 'right'
        ? { cls: 'ok', ico: 'checkCircle', title: '答对了！', sub: (type === 'short' ? '自评已记为答对。' : '答案正确。') + ' 已加星粮并记入学习记录，答对的题自动移出错题本。' }
        : result === 'partial'
          ? { cls: 'partial', ico: 'alertCircle', title: '部分正确', sub: '已记为“部分正确”并收入错题本，对照参考答案补齐要点，下次答对就会移出。' }
          : { cls: 'bad', ico: 'xCircle', title: type === 'short' ? '还没答对，别灰心' : '答错了，把它记住', sub: '已自动收入错题本，并记入学习记录。看一眼正确答案和速记卡，再记一遍。' };
      const rewardText = result === 'right' ? '星粮 +2 · 经验 +3' : result === 'partial' ? '星粮 +1 · 经验 +2' : '星粮 +1 · 经验 +1';
      const answerLabel = type === 'short' ? '参考答案' : '正确答案';
      let answerValue = esc(answerText(q));
      if (type === 'short') answerValue = esc(stripMd(q.answer || ''));
      const exp = q.explanation ? stripMd(q.explanation) : '';
      resultHTML = `
        <div class="result-banner ${banner.cls}">
          <div class="rb-ico">${icon(banner.ico)}</div>
          <div class="grow"><strong>${banner.title}</strong><span>${banner.sub}</span></div>
          <span class="badge badge-plain">${rewardText}</span>
        </div>
        <div class="answer-panel">
          <div class="answer-box ${type === 'short' ? 'short-ref' : ''}">
            <div class="ab-label">${answerLabel}</div>
            <div class="ab-value">${answerValue}</div>
          </div>
          ${exp ? `<div class="answer-box explanation-box"><div class="ab-label">解析</div><div class="ab-value">${esc(exp)}</div></div>` : ''}
          ${q.source ? `<div class="text-small muted">题目来源：${esc((() => { const src = String(q.source || '题库'); const ex = q.exam != null ? String(q.exam) : ''; return ex && !src.includes(ex) ? (src.includes(ex.replace(/^模拟卷/, '')) ? src : src + ' · ' + ex) : src; })())}</div>` : ''}
          <div class="memory-card">
            <div class="mc-label">✦ 速记卡 · 记这一条就够</div>
            <div class="mc-text">${esc(memoryText(q))}</div>
          </div>
        </div>`;
    }

    if (type === 'short' && !submitted && pendingShort) {
      resultHTML = `
        <div class="banner banner-info" style="margin-top:20px">${icon('eye')}<span>参考答案已展开。请对照你的作答，诚实选择掌握程度——这会影响错题本和宠物奖励。</span></div>
        <div class="answer-panel">
          <div class="answer-box short-ref"><div class="ab-label">参考答案</div><div class="ab-value">${esc(stripMd(q.answer || ''))}</div></div>
          <div class="self-assess-head"><strong>对照参考答案，你答得怎么样？</strong><span class="text-small muted">点击后锁定本题结果并显示速记卡</span></div>
          <div class="self-assess">
            <button type="button" class="btn btn-primary" data-assess="right">${icon('check')}答对了<small>要点齐全，表述准确</small></button>
            <button type="button" class="btn btn-yellow" data-assess="partial">${icon('alertCircle')}答对部分<small>记起了一部分要点</small></button>
            <button type="button" class="btn btn-secondary" data-assess="wrong">${icon('x')}没答对<small>先收进错题本</small></button>
          </div>
        </div>`;
    }

    /* ---- 底部操作栏 ---- */
    const isLast = idx >= total - 1;
    let leftBtns = `<button type="button" class="btn btn-secondary btn-sm" id="quiz-exit">${icon('arrowLeft')}暂存并退出</button>`;
    let rightBtns = '';
    if (submitted) {
      leftBtns += `<button type="button" class="btn btn-sm btn-${isFav ? 'yellow' : 'ghost'}" id="fav-btn">${icon('heart')}${isFav ? '已收藏' : '收藏'}</button>
        <button type="button" class="btn btn-sm btn-ghost" id="share-btn">${icon('send')}分享速记</button>`;
      rightBtns = `<button type="button" class="btn btn-primary btn-lg" id="next-btn">${isLast ? '完成练习 · 查看成绩' : '下一题'}${icon('arrowRight')}</button>`;
    } else if (type === 'short' && pendingShort) {
      leftBtns = `<button type="button" class="btn btn-secondary btn-sm" id="quiz-exit">${icon('arrowLeft')}暂存并退出</button>`;
      rightBtns = '';
    } else {
      const canSubmit = type === 'single' ? selectedKeys.size > 0
        : type === 'multi' ? selectedKeys.size > 0
          : type === 'judge' ? !!selectedJudge
            : type === 'fill' ? true : true;
      const submitLabel = type === 'short' ? '提交并对照答案' : '提交答案';
      rightBtns = `<button type="button" class="btn btn-primary btn-lg" id="submit-btn"${canSubmit ? '' : ' disabled'}>${icon('check')}${submitLabel}</button>`;
    }
    const hintKeys = type === 'single' || type === 'multi'
      ? `<span class="kbd">1</span>–<span class="kbd">5</span> 或 <span class="kbd">A</span>–<span class="kbd">E</span> 选择 · <span class="kbd">Enter</span> 提交 / 下一题`
      : `<span class="kbd">Enter</span> 提交 / 下一题`;

    stage.innerHTML = `<div class="quiz-shell">
      <div class="quiz-top">
        <div class="quiz-info">
          <button type="button" class="btn btn-ghost btn-sm" id="quiz-back">${icon('arrowLeft')}刷题中心</button>
          <span class="subject-badge" data-subject="${esc(q.subject)}">${esc(q.subject)}</span>
          <span class="type-badge">${esc(typeLabel)}</span>
          ${q.source ? `<span class="badge badge-plain">${esc(q.source)}</span>` : ''}
          <span class="badge badge-accent2">${esc(selectedModeName(aq.mode))}</span>
        </div>
        <div class="quiz-info text-small muted">${icon('flame')} 本组已答对 ${aq.correct || 0} · 错 ${aq.wrong || 0} · 部分 ${aq.partial || 0} · 已提交 ${doneCount}/${total}</div>
      </div>
      <div class="quiz-progress-row">
        <div class="progress"><i style="width:${pct(idx, total)}%"></i></div>
        <div class="quiz-counter">第 ${idx + 1} / ${total} 题 <small>${submitted ? '已判分' : '待作答'}</small></div>
      </div>
      <div class="quiz-card card">
        <div class="quiz-meta-row">
          <span class="subject-badge" data-subject="${esc(q.subject)}">${esc(q.subject)}</span>
          <span class="badge badge-soft">${esc(typeLabel)}</span>
          ${type === 'multi' ? '<span class="badge badge-warn">多选题 · 全部选对才得分</span>' : ''}
          ${q.phonetic ? `<span class="badge badge-plain">${esc(q.phonetic)}</span>` : ''}
        </div>
        ${stemHTML}
        ${bodyHTML}
        ${resultHTML}
      </div>
      <div class="quiz-foot-actions">
        <div class="qfa-left">${leftBtns}</div>
        <div class="qfa-right"><span class="hint-keys">${hintKeys}</span>${rightBtns}</div>
      </div>
    </div>`;
    bindQuestion(q, record, submitted, idx, total);
  }

  function selectedModeName(mode) {
    const m = PRACTICE_MODES.find(x => x.id === mode);
    return m ? m.name : '练习';
  }

  function updateSelectionUI() {
    const q = currentQuestion();
    if (!q) return;
    if (q.type === 'single' || q.type === 'multi') {
      stage.querySelectorAll('.option-btn').forEach(btn => btn.classList.toggle('selected', selectedKeys.has(btn.dataset.option)));
    } else if (q.type === 'judge') {
      stage.querySelectorAll('.judge-btn').forEach(btn => btn.classList.toggle('selected', btn.dataset.judge === selectedJudge));
    }
    const submit = stage.querySelector('#submit-btn');
    if (submit) {
      if (q.type === 'single' || q.type === 'multi') submit.disabled = selectedKeys.size === 0;
      else if (q.type === 'judge') submit.disabled = !selectedJudge;
    }
  }

  function bindQuestion(q, record, submitted, idx, total) {
    const submitBtn = stage.querySelector('#submit-btn');
    const nextBtn = stage.querySelector('#next-btn');
    const exitBtns = stage.querySelectorAll('#quiz-exit, #quiz-back');
    exitBtns.forEach(b => b.addEventListener('click', exitQuiz));
    const mode = getAQ()?.mode;

    if (!submitted) {
      if (q.type === 'single' || q.type === 'multi') {
        stage.querySelector('#quiz-options')?.addEventListener('click', e => {
          const btn = e.target.closest('[data-option]');
          if (!btn) return;
          const key = btn.dataset.option;
          if (q.type === 'single') selectedKeys = new Set([key]);
          else { if (selectedKeys.has(key)) selectedKeys.delete(key); else selectedKeys.add(key); }
          updateSelectionUI();
        });
      } else if (q.type === 'judge') {
        stage.querySelector('#judge-options')?.addEventListener('click', e => {
          const btn = e.target.closest('[data-judge]');
          if (!btn) return;
          selectedJudge = btn.dataset.judge;
          updateSelectionUI();
        });
      } else if (q.type === 'fill') {
        const inputs = Array.from(stage.querySelectorAll('.fill-inline-input'));
        inputs.forEach((inp, i) => {
          inp.value = fillValues[i] || '';
          inp.addEventListener('input', () => { fillValues[i] = inp.value; fillDirty = true; });
          inp.addEventListener('keydown', e => {
            if (e.key === 'Enter') {
              e.preventDefault();
              if (i < inputs.length - 1) inputs[i + 1].focus();
              else submitCurrent();
            }
          });
        });
        setTimeout(() => inputs[0]?.focus(), 30);
      } else if (q.type === 'short') {
        const ta = stage.querySelector('#short-textarea');
        if (ta && !pendingShort) {
          ta.value = shortDraft || '';
          ta.addEventListener('input', () => { shortDraft = ta.value; });
        }
      }
      submitBtn?.addEventListener('click', submitCurrent);
    } else {
      nextBtn?.addEventListener('click', nextQuestion);
      stage.querySelector('#fav-btn')?.addEventListener('click', e => {
        const on = store.toggleFavorite(q.id);
        const btn = e.currentTarget;
        btn.className = 'btn btn-sm ' + (on ? 'btn-yellow' : 'btn-ghost');
        btn.innerHTML = icon('heart') + (on ? '已收藏' : '收藏');
        toast(on ? '已加入速记收藏' : '已取消收藏', 'success');
      });
      stage.querySelector('#share-btn')?.addEventListener('click', () => {
        const draft = {
          category: '题目讨论',
          title: `【速记】${q.subject} · ${shortTypeLabel(q.type)}｜${String(q.stem).slice(0, 34)}${String(q.stem).length > 34 ? '…' : ''}`,
          content: `${q.stem}\n\n【正确答案】${answerText(q)}\n\n【速记】${memoryText(q)}\n\n—— 来自药丸星球 349 刷题速记`,
        };
        try { sessionStorage.setItem('yaowen:shareDraft', JSON.stringify(draft)); } catch (e) {}
        ctx.navigate('/community?compose=1');
      });
    }
    if (q.type === 'short' && pendingShort && !submitted) bindSelfAssess(q);
  }

  function bindSelfAssess(q) {
    stage.querySelectorAll('[data-assess]').forEach(btn => btn.addEventListener('click', () => {
      const val = btn.dataset.assess;
      commit(q, val, { text: shortDraft });
    }));
  }

  function submitCurrent() {
    const q = currentQuestion();
    if (!q) return;
    const aq = getAQ();
    if (!aq || (aq.results || [])[aq.index]) return;
    if (q.type === 'single' || q.type === 'multi') {
      if (!selectedKeys.size) { toast('先选择答案再提交', 'info'); return; }
      let result;
      if (q.type === 'single') {
        const picked = Array.from(selectedKeys)[0];
        result = picked === String(q.answer).trim().toUpperCase() ? 'right' : 'wrong';
      } else {
        const picked = Array.from(selectedKeys).sort().join('');
        result = picked === splitAnswerLetters(q.answer).join('') ? 'right' : 'wrong';
      }
      commit(q, result, { selected: q.type === 'single' ? Array.from(selectedKeys)[0] : Array.from(selectedKeys) });
    } else if (q.type === 'judge') {
      if (!selectedJudge) { toast('先判断对错再提交', 'info'); return; }
      const rightVal = isRightJudge(q.answer) ? '√' : '×';
      commit(q, selectedJudge === rightVal ? 'right' : 'wrong', { selected: selectedJudge });
    } else if (q.type === 'fill') {
      const inputs = Array.from(stage.querySelectorAll('.fill-inline-input'));
      const vals = inputs.map(inp => inp.value.trim());
      const res = checkFill(q, vals);
      commit(q, res.correct ? 'right' : 'wrong', { values: vals });
    } else if (q.type === 'short') {
      const ta = stage.querySelector('#short-textarea');
      shortDraft = ta ? ta.value : shortDraft;
      if (!shortDraft.trim()) {
        // 允许空白提交，仍展示参考答案让用户自评
      }
      pendingShort = true;
      render();
    }
  }

  function commit(q, result, extra = {}) {
    const aq = getAQ();
    if (!aq) return;
    const idx = aq.index || 0;
    if ((aq.results || [])[idx]) return;
    while ((aq.results || []).length < aq.ids.length) aq.results.push(null);
    // 先记录学习数据（奖励星粮/经验、错题本）
    const reward = store.recordAnswer(q, result);
    store.update(s => {
      const cur = s.activeQuiz;
      if (!cur) return false;
      if (!Array.isArray(cur.results)) cur.results = [];
      while (cur.results.length < cur.ids.length) cur.results.push(null);
      if (cur.results[cur.index]) return false;
      cur.results[cur.index] = { qid: q.id, result, at: new Date().toISOString(), ...extra };
      if (result === 'right') cur.correct = (cur.correct || 0) + 1;
      else if (result === 'partial') cur.partial = (cur.partial || 0) + 1;
      else cur.wrong = (cur.wrong || 0) + 1;
    }, { immediate: true });
    rewardNote = reward;
    pendingShort = false;
    render();
    if (reward?.leveledUp) toast(`宠物升到 Lv.${reward.newLevel} 啦！额外奖励星粮，去宠物乐园看看吧`, 'success', 3600);
    else if (result === 'right') toast('答对了，星粮 +' + reward.food + '，经验 +' + reward.exp, 'success');
  }

  function nextQuestion() {
    const aq = getAQ();
    if (!aq) return;
    const idx = aq.index || 0;
    if (idx >= aq.ids.length - 1) { finishQuiz(); return; }
    store.update(s => {
      if (s.activeQuiz) s.activeQuiz.index = idx + 1;
    }, { immediate: true });
    enterCurrentQuestion();
    render();
    scrollTop();
  }

  function skipMissing() {
    const aq = getAQ();
    if (!aq) return;
    const next = (aq.ids || []).findIndex(id => store.questionMap.has(id));
    if (next < 0) { finishQuiz(true); return; }
    store.update(s => { if (s.activeQuiz) { s.activeQuiz.index = next; s.activeQuiz.ids = s.activeQuiz.ids.filter(id => store.questionMap.has(id)); } }, { immediate: true });
    enterCurrentQuestion();
    render();
  }

  function finishQuiz(empty = false) {
    const aq = getAQ();
    if (!aq) { showingSummary = false; render(); return; }
    const total = (aq.results || []).filter(Boolean).length;
    const right = aq.correct || 0, wrong = aq.wrong || 0, partial = aq.partial || 0;
    const startedAt = aq.startedAt ? new Date(aq.startedAt).getTime() : Date.now();
    const durationSec = Math.max(1, Math.round((Date.now() - startedAt) / 1000));
    if (!empty && total > 0) {
      store.saveSession({ subject: aq.subject, mode: aq.mode, typeFilter: aq.typeFilter, total, right, wrong, partial, durationSec });
    }
    summaryData = {
      subject: aq.subject, mode: aq.mode, typeFilter: aq.typeFilter, total, right, wrong, partial, durationSec,
      results: (aq.results || []).slice(), ids: (aq.ids || []).slice(),
    };
    store.update(s => { s.activeQuiz = null; }, { immediate: true });
    showingSummary = true;
    drawSummary();
    scrollTop();
  }

  function drawSummary() {
    if (!summaryData) { stage.innerHTML = emptyQuizHTML(); return; }
    const d = summaryData;
    const score = d.total > 0 ? Math.round(((d.right + d.partial * 0.5) / d.total) * 100) : 0;
    const wrongIds = [];
    (d.results || []).forEach((r, i) => { if (r && r.qid && r.result !== 'right') wrongIds.push(r.qid); });
    const title = score >= 85 ? '太稳了，继续保持！' : score >= 60 ? '不错，再把错题过一遍' : '别急，先啃下错题本';
    const emoji = score >= 85 ? '🏆' : score >= 60 ? '💪' : '🌱';
    stage.innerHTML = `<div class="view"><div class="quiz-summary card card-pad">
      <div class="score-ring" style="background:conic-gradient(var(--accent-2) ${score * 3.6}deg, var(--surface-2) 0deg)">
        <div style="width:118px;height:118px;border-radius:50%;background:var(--surface);border:2px solid var(--line);display:flex;flex-direction:column;align-items:center;justify-content:center">
          <strong>${score}</strong><span>综合得分</span>
        </div>
      </div>
      <div class="eyebrow" style="justify-content:center">${emoji} 练习完成 · ${esc(d.subject || '')} · ${esc(selectedModeName(d.mode))}</div>
      <h2>${title}</h2>
      <p class="text-small muted">用时 ${Math.floor(d.durationSec / 60)} 分 ${d.durationSec % 60} 秒 · ${esc(TYPE_SHORT[d.typeFilter] || '综合题型')}</p>
      <div class="quiz-summary-grid">
        <div class="panel"><strong style="color:var(--ok)">${d.right}</strong><span>答对</span></div>
        <div class="panel"><strong style="color:var(--warn)">${d.partial}</strong><span>部分正确</span></div>
        <div class="panel"><strong style="color:var(--bad)">${d.wrong}</strong><span>答错 / 没答对</span></div>
      </div>
      <div class="reward-line">${icon('food')} 本组获得星粮 ${d.right * 2 + (d.wrong + d.partial) * 1} · 经验 ${d.right * 3 + d.partial * 2 + d.wrong * 1} <span class="muted">（已发放到宠物）</span></div>
      <div class="banner banner-info" style="text-align:left;margin-top:14px">${icon('book')}<span>答错或部分正确的题已自动进错题本；答对的题如果之前在错题本里，会被自动移出。去“速记本”可以随时复习错题和名解。</span></div>
      <div class="quiz-summary-actions">
        <button type="button" class="btn btn-primary" id="retry-wrong"${wrongIds.length ? '' : ' disabled'}>${icon('refresh')}重做错题（${wrongIds.length}）</button>
        <button type="button" class="btn btn-secondary" id="summary-notes">${icon('notes')}去错题本</button>
        <button type="button" class="btn btn-secondary" id="summary-back">${icon('practice')}返回刷题中心</button>
      </div>
    </div></div>`;
    stage.querySelector('#summary-back')?.addEventListener('click', () => { showingSummary = false; summaryData = null; ctx.navigate('/practice'); });
    stage.querySelector('#summary-notes')?.addEventListener('click', () => ctx.navigate('/notes?tab=wrong'));
    stage.querySelector('#retry-wrong')?.addEventListener('click', () => {
      if (!wrongIds.length) return;
      const aq = { subject: d.subject, mode: 'wrong', typeFilter: 'all', ids: wrongIds, index: 0, results: [], correct: 0, wrong: 0, partial: 0, startedAt: new Date().toISOString() };
      store.update(s => { s.activeQuiz = aq; }, { immediate: true });
      showingSummary = false; summaryData = null;
      enterCurrentQuestion();
      render();
      scrollTop();
    });
  }

  async function exitQuiz() {
    const aq = getAQ();
    if (!aq) { ctx.navigate('/practice'); return; }
    const ok = await confirmDialog({ title: '暂时退出这组练习？', message: '当前进度会保留，回到刷题中心后可以点“继续答题”接着做。', confirmText: '退出并保留', cancelText: '继续答题' });
    if (ok) ctx.navigate('/practice');
  }

  function scrollTop() { try { window.scrollTo({ top: 0, behavior: 'smooth' }); } catch (e) { window.scrollTo(0, 0); } }

  /* ---- 键盘操作 ---- */
  function onKeydown(e) {
    if (!store.state || showingSummary) return;
    const aq = getAQ();
    if (!aq) return;
    const q = currentQuestion();
    if (!q) return;
    const target = e.target;
    const isTyping = target && (target.tagName === 'TEXTAREA' || (target.tagName === 'INPUT' && target.type === 'text'));
    const submitted = !!(aq.results || [])[aq.index];
    if (e.key === 'Enter') {
      if (e.isComposing) return;
      if (target && target.tagName === 'TEXTAREA') return;
      if (isTyping && q.type !== 'fill') return;
      if (submitted) {
        if (document.querySelector('#next-btn')) { e.preventDefault(); nextQuestion(); }
      } else if (q.type !== 'short' && document.querySelector('#submit-btn') && !document.querySelector('#submit-btn').disabled) {
        e.preventDefault(); submitCurrent();
      }
    } else if (!submitted && !isTyping && (q.type === 'single' || q.type === 'multi')) {
      let key = null;
      if (/^[1-5]$/.test(e.key)) key = String.fromCharCode(64 + Number(e.key));
      if (/^[a-eA-E]$/.test(e.key)) key = e.key.toUpperCase();
      if (key) {
        const exists = optionsList(q).some(o => o.key === key);
        if (!exists) return;
        e.preventDefault();
        if (q.type === 'single') selectedKeys = new Set([key]);
        else { if (selectedKeys.has(key)) selectedKeys.delete(key); else selectedKeys.add(key); }
        updateSelectionUI();
      }
    }
  }
  window.addEventListener('keydown', onKeydown);
  ctx.signal.addEventListener('abort', () => window.removeEventListener('keydown', onKeydown), { once: true });

  // 初始化
  const aq = getAQ();
  if (!aq || !Array.isArray(aq.ids) || !aq.ids.length) { stage.innerHTML = emptyQuizHTML(); return; }
  // 跳过失效题 / 空题
  if (!Array.isArray(aq.results)) store.update(s => { if (s.activeQuiz) s.activeQuiz.results = []; });
  if (!currentQuestion()) { skipMissing(); return; }
  enterCurrentQuestion();
  render();
}