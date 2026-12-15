// 英语小游戏：词语接龙 + 英语故事背单词
import { store } from '../store.js';
import { icon } from '../icons.js';
import { esc, shuffle, storyBlankRegex, timeAgo } from '../utils.js';
import { toast } from '../ui.js';

const TOPIC_CN = {
  campus: '校园', technology: '科技', environment: '环境', health: '健康', travel: '旅行',
  friendship: '友谊', laboratory: '实验室', culture: '文化', career: '职场', art: '艺术',
  nature: '自然', society: '社会', science: '科学',
};
const norm = s => String(s || '').trim().toLowerCase();

export function render(root, ctx) {
  const game = ctx.query.game === 'story' ? 'story' : 'chain';
  root.innerHTML = '';
  const container = document.createElement('div');
  container.className = 'view games-view';
  root.appendChild(container);
  const timers = new Set();
  let chainDraft = '';
  let chain = null;
  let storyState = null;

  function later(fn, ms) {
    const id = setTimeout(() => { timers.delete(id); if (!ctx.signal.aborted) fn(); }, ms);
    timers.add(id);
    return id;
  }
  ctx.signal.addEventListener('abort', () => {
    for (const id of timers) clearTimeout(id);
    timers.clear();
  });

  /* ============================ chain game ============================ */
  function words() { return store.words || []; }
  function candidatesFor(letter, used) {
    const l = String(letter || '').toLowerCase();
    return words().filter(w => w.word[0].toLowerCase() === l && !used.has(w.word.toLowerCase()));
  }
  function lastOf(list) { return list[list.length - 1]; }
  function currentChainWord() { return chain && chain.trail.length ? chain.trail[chain.trail.length - 1].word : ''; }

  function startChain() {
    const pool = words();
    chainDraft = '';
    if (!pool.length) { chain = null; paint(); return; }
    const good = pool.filter(w => { const l = w.word.slice(-1).toLowerCase(); let n = 0; for (const x of pool) if (x.word[0].toLowerCase() === l && x.word.toLowerCase() !== w.word.toLowerCase()) n++; return n >= 2; });
    const startWord = (good.length ? good : pool)[Math.floor(Math.random() * (good.length ? good.length : pool.length))];
    chain = {
      used: new Set([startWord.word.toLowerCase()]),
      trail: [{ word: startWord.word, by: 'bot' }],
      score: 0,
      finished: false,
      busy: false,
      over: null,
      hint: null,
      feedback: { type: 'info', text: '电脑先出了第一个词，请你用它的最后一个字母开头接龙。' },
    };
    paint();
    focusChainInput();
  }
  function endChain(reason, message) {
    if (!chain || chain.finished) return;
    chain.finished = true;
    chain.busy = false;
    const bonus = reason === 'bonus' ? 2 : 0;
    const finalScore = chain.score + bonus;
    chain.over = { reason, message, bonus, finalScore };
    const res = store.finishChain(finalScore);
    chain.result = res;
    chainDraft = '';
    paint();
    if (res.isBest && finalScore > 0) toast(`新纪录！词语接龙 ${finalScore} 分`, 'success', 3200);
    else toast(`本局结束，得分 ${finalScore}`, 'info');
  }
  function submitChain() {
    if (!chain) startChain();
    if (!chain || chain.finished || chain.busy) return;
    const raw = norm(chainDraft);
    const require = currentChainWord().slice(-1).toLowerCase();
    if (!raw) { chain.feedback = { type: 'err', text: '先输入一个英文单词吧。' }; paint(); focusChainInput(); return; }
    if (!/^[a-z]+$/.test(raw)) { chain.feedback = { type: 'err', text: '只能输入英文字母组成的单词哦。' }; paint(); focusChainInput(); return; }
    if (chain.used.has(raw)) { chain.feedback = { type: 'err', text: `“${raw}” 本局已经用过啦，换一个没用过的词。` }; paint(); focusChainInput(); return; }
    const entry = store.wordMap.get(raw);
    if (!entry) { chain.feedback = { type: 'err', text: `词库里没有“${raw}”。换一个六级核心词试试，或点“看提示”。` }; paint(); focusChainInput(); return; }
    if (raw[0] !== require) { chain.feedback = { type: 'err', text: `接龙要以 “${require.toUpperCase()}” 开头，再想想。` }; paint(); focusChainInput(); return; }
    // 玩家答对
    chain.used.add(raw);
    chain.trail.push({ word: entry.word, by: 'me' });
    chain.score += 1;
    chain.hint = null;
    chain.feedback = { type: 'ok', text: `接得漂亮！“${entry.word}” +1 分。电脑正在思考…` };
    chain.busy = true;
    chainDraft = '';
    paint();
    later(() => botTurn(), 620 + Math.random() * 420);
  }
  function botTurn() {
    if (!chain || chain.finished) return;
    const cur = currentChainWord();
    const need = cur.slice(-1).toLowerCase();
    const cands = candidatesFor(need, chain.used);
    if (!cands.length) {
      endChain('bonus', `电脑词库告急！没有以 “${need.toUpperCase()}” 开头的词可接了，你赢啦，奖励 +2 分！`);
      return;
    }
    const alive = cands.filter(c => {
      const used2 = new Set(chain.used); used2.add(c.word.toLowerCase());
      return candidatesFor(c.word.slice(-1), used2).length > 0;
    });
    const pickPool = alive.length ? alive : cands;
    const botWord = pickPool[Math.floor(Math.random() * pickPool.length)];
    chain.used.add(botWord.word.toLowerCase());
    chain.trail.push({ word: botWord.word, by: 'bot' });
    chain.busy = false;
    const nextNeed = botWord.word.slice(-1).toLowerCase();
    chain.feedback = { type: 'info', text: `电脑接上了“${botWord.word}”，请以 “${nextNeed.toUpperCase()}” 开头继续。` };
    const nextCands = candidatesFor(nextNeed, chain.used);
    paint();
    if (!nextCands.length) {
      endChain('exhausted', `词库里已经没有以 “${nextNeed.toUpperCase()}” 开头的未用词了，本局结束，共接上 ${chain.score} 个词。`);
    } else {
      focusChainInput();
    }
  }
  function chainHint() {
    if (!chain || chain.finished || chain.busy) return;
    const need = currentChainWord().slice(-1).toLowerCase();
    const cands = candidatesFor(need, chain.used);
    if (!cands.length) { chain.hint = null; chain.feedback = { type: 'info', text: '词库里暂时没有能接上的词了，点击“结束本局”结算吧。' }; paint(); return; }
    const c = cands[Math.floor(Math.random() * cands.length)];
    const mask = c.word.length <= 2 ? c.word[0] + '_' : c.word[0] + ' ' + '_ '.repeat(c.word.length - 2).trim() + ' ' + c.word[c.word.length - 1];
    chain.hint = { mask, length: c.word.length, meaning: c.meaning, first: need.toUpperCase() };
    chain.feedback = { type: 'info', text: `提示：以 ${need.toUpperCase()} 开头，共 ${c.word.length} 个字母。` };
    paint();
    focusChainInput();
  }
  function focusChainInput() {
    setTimeout(() => {
      if (ctx.signal.aborted) return;
      const el = container.querySelector('#chain-input');
      if (el && !el.disabled) { try { el.focus(); el.setSelectionRange(el.value.length, el.value.length); } catch (e) {} }
    }, 0);
  }

  function chainHTML() {
    if (!chain) {
      if (!words().length) return '<div class="card card-pad empty"><div class="empty-emoji">🔤</div><h3>词库还在加载</h3><p>没有可用的英文词库，请稍后刷新重试。</p></div>';
      startChain();
    }
    const total = words().length;
    const best = store.state.games.chainBest || 0;
    const gamesCount = store.state.games.chainGames || 0;
    const recent = store.state.games.chainRecent || [];
    const cur = currentChainWord();
    const letters = cur.split('').map((ch, i) => `<span class="cc-letter${i === cur.length - 1 ? ' last' : ''}"${i === cur.length - 1 ? ' style="color:var(--accent-2);text-decoration:underline;text-underline-offset:4px"' : ''}>${esc(ch)}</span>`).join('');
    const curEntry = store.wordMap.get(norm(cur));
    const need = cur.slice(-1).toUpperCase();
    const trailHTML = chain.trail.map(t => `<span class="trail-word ${t.by}">${esc(t.word)} <small>${t.by === 'me' ? '你' : '电脑'}</small></span>`).join('');
    let boardHTML;
    if (chain.finished) {
      const res = chain.result || {};
      boardHTML = `
        <div class="chain-current">
          <div class="cc-label">本局结束</div>
          <div style="font-size:32px;font-weight:800;margin:6px 0;font-family:var(--font-display)">${chain.over.finalScore} 分</div>
          <div class="cc-meaning">${esc(chain.over.message)}</div>
          ${chain.over.bonus ? `<div class="cc-by">包含电脑卡壳奖励 +${chain.over.bonus} 分</div>` : ''}
        </div>
        <div class="chain-over">
          <div class="banner ${res.isBest && chain.over.finalScore > 0 ? 'banner-success' : 'banner-info'}">${icon(res.isBest ? 'award' : 'info')}<div>${res.isBest && chain.over.finalScore > 0 ? `太厉害了，刷新了个人最佳接龙纪录！` : `个人最佳纪录：${best} 分，再接再厉！`}</div></div>
          <div class="row" style="gap:10px;flex-wrap:wrap;margin-top:12px">
            <button type="button" class="btn btn-primary" data-chain="new">${icon('refresh')}再来一局</button>
            <a class="btn btn-secondary" href="#/games?game=story">${icon('book')}去背单词故事</a>
          </div>
        </div>`;
    } else {
      boardHTML = `
        <div class="chain-current">
          <div class="cc-label">当前词尾 · 下一个词必须以 <strong>${esc(need)}</strong> 开头</div>
          <div class="cc-word">${letters}</div>
          ${curEntry ? `<div class="cc-meaning">${esc(curEntry.meaning)}</div>` : ''}
          <div class="cc-by">${lastOf(chain.trail).by === 'bot' ? '电脑出的词' : '你出的词'} · 本局已接 ${chain.score} 个</div>
        </div>
        <div class="chain-input-row">
          <div class="input-icon-wrap">
            ${icon('edit')}
            <input class="input" id="chain-input" type="text" autocomplete="off" autocapitalize="off" spellcheck="false" maxlength="30" placeholder="${chain.busy ? '电脑正在想词…' : `输入以 ${need} 开头的英文单词，回车提交`}" value="${esc(chainDraft)}" ${chain.busy ? 'disabled' : ''} aria-label="接龙单词">
          </div>
          <button type="button" class="btn btn-primary" data-chain="submit" ${chain.busy ? 'disabled' : ''}>${icon('send')}接龙</button>
        </div>
        <div class="row" style="gap:8px;flex-wrap:wrap;margin-top:10px">
          <button type="button" class="btn btn-sm btn-secondary" data-chain="hint" ${chain.busy ? 'disabled' : ''}>${icon('bulb')}看提示</button>
          <button type="button" class="btn btn-sm btn-ghost" data-chain="giveup" ${chain.busy ? 'disabled' : ''}>${icon('flag')}结束本局</button>
          <span class="text-small muted" style="margin-left:auto">词库 ${total} 个六级核心词 · 单词不能重复</span>
        </div>`;
    }
    const fb = chain.feedback || {};
    const hintHTML = chain.hint && !chain.finished ? `
      <div class="chain-hint-box" style="margin-top:10px">
        ${icon('bulb')}
        <div><strong>字母提示：</strong>${esc(chain.hint.mask)}（共 ${chain.hint.length} 个字母）<br><span class="text-small muted">释义：${esc(chain.hint.meaning)}</span></div>
      </div>` : '';
    return `
      <div class="games-head" style="margin-bottom:14px">
        <div>
          <div class="eyebrow">${icon('games')} 英语小游戏 · 词语接龙</div>
          <h1 style="margin:4px 0 2px;font-family:var(--font-display)">单词接龙 Chain</h1>
          <p class="page-sub" style="margin:0">用上一个单词的最后一个字母开头，接出词库里的六级核心词；不能重复，电脑也会接招。</p>
        </div>
      </div>
      <div class="chain-layout">
        <div class="chain-board card card-pad">
          <div class="chain-status">${cur ? `轮到你了：以 ${esc(need)} 开头` : '准备开始'}</div>
          ${boardHTML}
          ${fb.text ? `<div class="chain-feedback ${fb.type || 'info'}" role="status" style="margin-top:10px">${icon(fb.type === 'err' ? 'alertCircle' : fb.type === 'ok' ? 'checkCircle' : 'info')} <span>${esc(fb.text)}</span></div>` : ''}
          ${hintHTML}
          <div class="chain-trail" aria-label="接龙记录" style="margin-top:14px">${trailHTML}</div>
        </div>
        <div class="chain-side">
          <div class="card card-pad chain-stats">
            <h3 class="card-title" style="margin-top:0">${icon('award')} 接龙战绩</h3>
            <div class="chain-stats" style="display:grid;grid-template-columns:1fr 1fr;gap:10px">
              <div class="chain-stat"><strong>${best}</strong><span>个人最佳</span></div>
              <div class="chain-stat"><strong>${gamesCount}</strong><span>已玩局数</span></div>
            </div>
            <div class="chain-legend" style="margin-top:12px">
              <p style="margin:0 0 6px"><strong>怎么玩：</strong></p>
              <ol style="margin:0;padding-left:18px;line-height:1.85;font-size:13px">
                <li>电脑先出一个词，你接的词首字母要等于上一个词的尾字母。</li>
                <li>只能用词库里的六级核心词，本局用过的词不能再用。</li>
                <li>每接对一个 +1 分；电脑接不上时你额外 +2 分。</li>
                <li>实在想不起来可以点“看提示”看字母数和释义。</li>
              </ol>
            </div>
          </div>
          <div class="card card-pad chain-recent">
            <h3 class="card-title" style="margin-top:0">${icon('clock')} 最近战绩</h3>
            ${recent.length ? recent.map(r => `<div class="row-between" style="padding:5px 0;border-bottom:1px dashed var(--line-soft);font-size:13px"><span>${icon('sparkles')} ${r.score} 分</span><span class="muted">${esc(timeAgo(r.at))}</span></div>`).join('') : '<p class="text-small muted" style="margin:0">还没有记录，开局试试身手吧。</p>'}
          </div>
        </div>
      </div>`;
  }

  /* ============================ story game ============================ */
  function storyList() { return store.stories || []; }
  function storyProgress() { return (store.state.games && store.state.games.story) || {}; }

  function pickStory(preferId = null, avoidCurrent = true) {
    const list = storyList();
    if (!list.length) return null;
    if (preferId) {
      const s = list.find(x => x.id === preferId);
      if (s) return s;
    }
    const prog = storyProgress();
    const currentId = storyState && storyState.story ? storyState.story.id : null;
    let pool = list.filter(s => !prog[s.id] || !prog[s.id].completed);
    if (!pool.length) pool = list.filter(s => s.id !== currentId);
    if (!pool.length) pool = list;
    if (avoidCurrent && currentId && pool.length > 1) {
      const filtered = pool.filter(s => s.id !== currentId);
      if (filtered.length) pool = filtered;
    }
    return pool[Math.floor(Math.random() * pool.length)];
  }

  function findRanges(text, targets) {
    const ranges = [];
    for (let i = 0; i < targets.length; i++) {
      const surface = targets[i].surface || targets[i].word;
      const re = storyBlankRegex(surface);
      const m = re.exec(text);
      if (!m) continue;
      const prefix = m[1] || '';
      const start = m.index + prefix.length;
      const end = start + m[2].length;
      // 防止重叠：优先保留已找到且不在同一位置的
      if (ranges.some(r => !(end <= r.start || start >= r.end))) continue;
      ranges.push({ start, end, wi: i });
    }
    ranges.sort((a, b) => a.start - b.start);
    return ranges;
  }

  function buildStoryState(story) {
    const targets = (story.words || []).map(w => ({ ...w, surface: w.surface || w.word }));
    const ranges = findRanges(story.text || '', targets);
    const chips = shuffle(targets.map((_, i) => i));
    const chosen = {};
    const active = ranges.length ? ranges[0].wi : null;
    return { story, targets, ranges, chosen, activeBlank: active, checked: false, reward: null, correct: 0, chips };
  }
  function setStory(story, { preserveChecked = false } = {}) {
    if (!story) { storyState = null; return; }
    storyState = buildStoryState(story);
  }
  function blankOrder() { return storyState.ranges.map(r => r.wi); }
  function isAllFilled() {
    if (!storyState) return false;
    const order = blankOrder();
    return order.length > 0 && order.every(wi => Object.prototype.hasOwnProperty.call(storyState.chosen, wi) && storyState.chosen[wi]);
  }
  function checkStory() {
    const st = storyState;
    if (!st || st.checked) return;
    if (!isAllFilled()) {
      const left = blankOrder().filter(wi => !st.chosen[wi]).length;
      toast(`还有 ${left} 个空没填，填完再检查吧`, 'info');
      const firstEmpty = blankOrder().find(wi => !st.chosen[wi]);
      if (firstEmpty !== undefined) { st.activeBlank = firstEmpty; paint(); }
      return;
    }
    st.checked = true;
    st.activeBlank = null;
    let correct = 0;
    for (const wi of blankOrder()) {
      const ans = norm(st.targets[wi].surface || st.targets[wi].word);
      if (norm(st.chosen[wi]) === ans) correct++;
    }
    const total = blankOrder().length || st.targets.length;
    st.correct = correct;
    st.reward = store.finishStory(st.story.id, correct, total);
    paint();
    const rw = st.reward;
    toast(`本篇完成：答对 ${correct}/${total}，星粮 +${rw.food}，宠物经验 +${rw.exp}${rw.leveledUp ? `，升级到 Lv.${rw.newLevel}！` : ''}`, correct === total ? 'success' : 'info', 3400);
  }
  function loadStory(story) {
    setStory(story);
    paint();
  }
  function nextStory() {
    const s = pickStory(null, true);
    if (!s) return;
    const prev = storyState && storyState.story ? storyState.story.id : null;
    let chosen = s;
    if (s.id === prev && storyList().length > 1) {
      const others = storyList().filter(x => x.id !== prev);
      chosen = others[Math.floor(Math.random() * others.length)];
    }
    loadStory(chosen);
  }

  function storyTextHTML(st) {
    const text = st.story.text || '';
    let html = '', pos = 0;
    for (const r of st.ranges) {
      if (r.start < pos) continue;
      html += esc(text.slice(pos, r.start));
      const wi = r.wi;
      const val = st.chosen[wi];
      const cls = ['story-blank'];
      if (st.checked) {
        cls.push(val && norm(val) === norm(st.targets[wi].surface || st.targets[wi].word) ? 'correct' : 'wrong');
      } else {
        if (val) cls.push('filled');
        if (st.activeBlank === wi) cls.push('selected');
      }
      const disabled = st.checked ? 'disabled' : '';
      html += `<button type="button" class="${cls.join(' ')}" data-blank="${wi}" ${disabled} aria-label="第 ${st.ranges.indexOf(r) + 1} 个空">${val ? esc(val) : '<span class="blank-placeholder">______</span>'}</button>`;
      pos = r.end;
    }
    html += esc(text.slice(pos));
    return html;
  }

  function storyHTML() {
    const list = storyList();
    if (!storyState) setStory(pickStory(null, false));
    if (!storyState) {
      return `<div class="card card-pad empty"><div class="empty-emoji">📚</div><h3>故事还在路上</h3><p>暂时没有可用的英语故事，请稍后刷新重试。</p></div>`;
    }
    const st = storyState;
    const story = st.story;
    const prog = storyProgress();
    const completedCount = list.filter(s => prog[s.id] && prog[s.id].completed).length;
    const totalCorrect = list.reduce((n, s) => n + (prog[s.id] && prog[s.id].completed ? (prog[s.id].correct || 0) : 0), 0);
    const totalBlanks = list.reduce((n, s) => n + (prog[s.id] && prog[s.id].completed ? (prog[s.id].total || 0) : 0), 0);
    const filledCount = blankOrder().filter(wi => st.chosen[wi]).length;
    const totalBlanksNow = blankOrder().length;
    const idx = list.findIndex(s => s.id === story.id);
    const activeTarget = st.activeBlank !== null && !st.checked ? st.targets[st.activeBlank] : null;

    let bankHTML = '';
    if (!st.checked) {
      bankHTML = `
        <div class="story-bank">
          <div class="bank-label">${icon('layers')} 单词词库（${st.chips.length} 个）${activeTarget ? ` · 正在填第 ${blankOrder().indexOf(st.activeBlank) + 1} 空` : ' · 已填满，可以检查啦'}</div>
          <div class="word-bank">
            ${st.chips.map(wi => {
              const t = st.targets[wi];
              const used = Object.values(st.chosen).some(v => norm(v) === norm(t.surface));
              return `<button type="button" class="word-chip${used ? ' picked' : ''}" data-chip="${wi}" ${used ? 'disabled' : ''}>${esc(t.surface)}</button>`;
            }).join('')}
          </div>
          <p class="text-small muted" style="margin:10px 0 0">玩法：先点故事里的空位，再点下方词块放入；点已填的空位可重新选词。所有空填好后点“检查答案”。</p>
        </div>`;
    }

    let resultHTML = '';
    if (st.checked) {
      const total = totalBlanksNow || st.targets.length;
      const wrongList = blankOrder().filter(wi => norm(st.chosen[wi]) !== norm(st.targets[wi].surface || st.targets[wi].word));
      const rw = st.reward || {};
      resultHTML = `
        <div class="story-result">
          <div class="row-between" style="flex-wrap:wrap;gap:10px">
            <div>
              <strong style="font-size:18px">${st.correct === total ? '🎉 全对！' : st.correct >= Math.ceil(total * 0.6) ? '👍 不错，再巩固一下' : '💪 别灰心，看看词卡再记一遍'}</strong>
              <span class="badge ${st.correct === total ? 'badge-ok' : 'badge-warn'}" style="margin-left:6px">答对 ${st.correct} / ${total}</span>
              ${wrongList.length ? `<div class="text-small muted" style="margin-top:4px">需要巩固：${wrongList.map(wi => esc(st.targets[wi].surface)).join('、')}</div>` : ''}
            </div>
            <div class="row" style="gap:8px;flex-wrap:wrap">
              <button type="button" class="btn btn-sm btn-secondary" data-story="retry">${icon('rotate')}重做本篇</button>
              <button type="button" class="btn btn-sm btn-primary" data-story="next">${icon('shuffle')}换一篇</button>
            </div>
          </div>
          <div class="reward-line" style="margin-top:10px">${icon('food')} 星粮 +${rw.food || 1} · ${icon('sparkles')} 宠物经验 +${rw.exp || 2}${rw.leveledUp ? ` · 宠物升到 Lv.${rw.newLevel} 啦！` : ''}</div>
        </div>`;
    }

    const wordsListHTML = st.checked ? `
      <div class="card card-pad" style="margin-top:14px">
        <h3 class="card-title" style="margin-top:0">${icon('book')} 本篇六级核心词</h3>
        <div class="story-words-list">
          ${st.targets.map(t => {
            const wi = st.targets.indexOf(t);
            const placed = st.ranges.find(r => r.wi === wi);
            const ok = placed ? norm(st.chosen[wi]) === norm(t.surface || t.word) : false;
            const cls = ok ? 'good' : 'miss';
            const mine = placed && st.chosen[wi] ? st.chosen[wi] : '';
            return `<div class="story-word-card ${cls}">
              <strong>${esc(t.word)}</strong>
              <span class="sw-phonetic">${esc(t.phonetic || '')}</span>
              <span class="sw-meaning">${esc(t.meaning || '')}</span>
              ${placed && !ok ? `<span class="badge badge-bad" style="margin-left:auto">你填了 ${esc(mine || '（空）')}</span>` : ''}
            </div>`;
          }).join('')}
        </div>
      </div>` : '';

    const translationHTML = st.checked ? `
      <div class="translation-box card card-pad" style="margin-top:14px">
        <div class="tb-label">${icon('globe')} 参考译文</div>
        <p>${esc(story.translation || '')}</p>
      </div>` : '<p class="text-small muted" style="margin-top:10px">检查答案后，这里会出现参考译文和本篇词卡。</p>';

    const recent = Object.entries(prog)
      .filter(([, v]) => v && v.completed)
      .sort((a, b) => String(b[1].lastAt || '').localeCompare(String(a[1].lastAt || '')))
      .slice(0, 5);
    const recentHTML = recent.map(([sid, v]) => {
      const s = list.find(x => x.id === sid);
      if (!s) return '';
      return `<button type="button" class="${s.id === story.id ? 'current' : ''}" data-story-pick="${esc(s.id)}">${esc(s.title)} <small>${v.correct}/${v.total}</small></button>`;
    }).join('');

    const allDone = completedCount === list.length && list.length > 0;
    const storyMetaBits = `${TOPIC_CN[story.topic] || story.topic || ''} · ${story.level || 'CET-6'} · 第 ${idx + 1} / ${list.length} 篇`;
    return `
      <div class="games-head" style="margin-bottom:14px">
        <div>
          <div class="eyebrow">${icon('book')} 英语小游戏 · 故事背单词</div>
          <h1 style="margin:4px 0 2px;font-family:var(--font-display)">读故事记六级词</h1>
          <p class="page-sub" style="margin:0">共 ${list.length} 篇原创小故事，随机抽一篇，把六级核心词填回故事里。每篇 5–6 个目标词，换一篇就能换一组词继续背。</p>
        </div>
        <button type="button" class="btn btn-secondary" data-story="next">${icon('shuffle')}随机换一篇</button>
      </div>
      <div class="story-layout">
        <div class="story-main">
          <div class="story-card card card-pad">
            <div class="story-head">
              <div>
                <div class="eyebrow">${icon('cap')} ${esc(storyMetaBits)}</div>
                <h2 class="story-title">${esc(story.title)}</h2>
                <div class="story-sub">${icon('target')} 本篇目标词 ${st.targets.length} 个 · 根据故事语境选词填空</div>
              </div>
              <span class="badge badge-accent2">${esc(TOPIC_CN[story.topic] || story.topic || '阅读')}</span>
            </div>
            <div class="story-text">${storyTextHTML(st)}</div>
            ${bankHTML}
            ${!st.checked ? `
            <div class="story-bar" style="margin-top:14px">
              <span class="sb-info">${icon('edit')} 已填 <strong>${filledCount}</strong> / ${totalBlanksNow} 个空</span>
              <div class="row" style="gap:8px;flex-wrap:wrap">
                <button type="button" class="btn btn-sm btn-ghost" data-story="clear" ${filledCount ? '' : 'disabled'}>${icon('refresh')}清空重填</button>
                <button type="button" class="btn btn-sm btn-primary" data-story="check" ${isAllFilled() ? '' : 'disabled'}>${icon('checkCircle')}检查答案</button>
              </div>
            </div>` : ''}
            ${resultHTML}
          </div>
          ${wordsListHTML}
          ${translationHTML}
        </div>
        <aside class="story-side">
          <div class="card card-pad story-stats">
            <h3 class="card-title" style="margin-top:0">${icon('chart')} 背词进度</h3>
            <div class="ss-row"><span>已读故事</span><strong>${completedCount} / ${list.length}</strong></div>
            <div class="progress" style="margin:6px 0 12px"><i style="width:${list.length ? Math.round(completedCount / list.length * 100) : 0}%"></i></div>
            <div class="ss-row"><span>累计答对</span><strong>${totalCorrect} 个词</strong></div>
            <div class="ss-row"><span>累计目标词</span><strong>${totalBlanks} 个</strong></div>
            ${allDone ? '<div class="banner banner-success" style="margin-top:10px;padding:8px 10px">🎉 120 篇故事已全部读完，太强了！</div>' : ''}
          </div>
          <div class="card card-pad" style="margin-top:14px">
            <h3 class="card-title" style="margin-top:0">${icon('clock')} 最近读过</h3>
            <div class="story-list-mini">
              ${recentHTML || '<p class="text-small muted" style="margin:0">还没有完成的故事，读完一篇就会出现在这里。</p>'}
            </div>
          </div>
          <div class="card card-pad" style="margin-top:14px">
            <h3 class="card-title" style="margin-top:0">${icon('bulb')} 记忆小贴士</h3>
            <p class="text-small muted" style="margin:0 0 6px">1. 先通读全文猜大意，再根据语境把词块放进空位。</p>
            <p class="text-small muted" style="margin:0 0 6px">2. 检查后大声读一遍完整故事，把生词放回句子里记。</p>
            <p class="text-small muted" style="margin:0">3. 点“换一篇”随机抽新故事，不同的故事会反复复现六级核心词。</p>
          </div>
        </aside>
      </div>`;
  }

  /* ============================ shared shell ============================ */
  function shellHTML() {
    return `
      <div class="game-switch" role="tablist" aria-label="选择英语小游戏">
        <button type="button" role="tab" aria-selected="${game === 'chain'}" class="${game === 'chain' ? 'active' : ''}" data-game="chain">${icon('shuffle')}词语接龙 <small>572 词词库</small></button>
        <button type="button" role="tab" aria-selected="${game === 'story'}" class="${game === 'story' ? 'active' : ''}" data-game="story">${icon('book')}故事背单词 <small>120 篇 · 六级词</small></button>
      </div>
      ${game === 'chain' ? chainHTML() : storyHTML()}`;
  }
  function paint() {
    container.innerHTML = shellHTML();
    if (game === 'chain') {
      const trail = container.querySelector('.chain-trail');
      if (trail) trail.scrollTop = trail.scrollHeight;
      if (chain && !chain.finished && !chain.busy) {
        const inp = container.querySelector('#chain-input');
        if (inp && document.activeElement !== inp) { try { inp.focus(); } catch (e) {} }
      }
    }
  }

  /* ============================ events ============================ */
  container.addEventListener('click', e => {
    const gameBtn = e.target.closest('[data-game]');
    if (gameBtn) {
      const g = gameBtn.dataset.game;
      if (g !== game) ctx.navigate('/games?game=' + g);
      return;
    }
    if (game === 'chain') {
      const btn = e.target.closest('[data-chain]');
      if (!btn || btn.disabled) return;
      const act = btn.dataset.chain;
      if (act === 'new') { startChain(); }
      else if (act === 'submit') { submitChain(); }
      else if (act === 'hint') { chainHint(); }
      else if (act === 'giveup') { if (chain && !chain.finished && !chain.busy) endChain('surrender', `本局认输啦，共接上 ${chain.score} 个词，下次再来挑战！`); }
      return;
    }
    if (game === 'story') {
      const blank = e.target.closest('[data-blank]');
      if (blank && !blank.disabled && storyState && !storyState.checked) {
        storyState.activeBlank = Number(blank.dataset.blank);
        paint();
        return;
      }
      const chip = e.target.closest('[data-chip]');
      if (chip && !chip.disabled && storyState && !storyState.checked) {
        const wi = Number(chip.dataset.chip);
        const st = storyState;
        if (st.activeBlank === null) {
          const firstEmpty = blankOrder().find(x => !st.chosen[x]);
          if (firstEmpty === undefined) { toast('所有空都填满了，点击“检查答案”吧', 'info'); return; }
          st.activeBlank = firstEmpty;
        }
        st.chosen[st.activeBlank] = st.targets[wi].surface;
        const nextEmpty = blankOrder().find(x => !st.chosen[x]);
        st.activeBlank = nextEmpty === undefined ? null : nextEmpty;
        paint();
        return;
      }
      const pick = e.target.closest('[data-story-pick]');
      if (pick) {
        const s = storyList().find(x => x.id === pick.dataset.storyPick);
        if (s) loadStory(s);
        return;
      }
      const actBtn = e.target.closest('[data-story]');
      if (!actBtn || actBtn.disabled) return;
      const act = actBtn.dataset.story;
      if (act === 'next') nextStory();
      else if (act === 'retry') { if (storyState) { const s = storyState.story; setStory(s); paint(); } }
      else if (act === 'clear') { if (storyState && !storyState.checked) { storyState.chosen = {}; storyState.activeBlank = blankOrder()[0] ?? null; paint(); } }
      else if (act === 'check') checkStory();
    }
  });
  container.addEventListener('input', e => {
    if (e.target && e.target.id === 'chain-input') chainDraft = e.target.value;
  });
  container.addEventListener('keydown', e => {
    if (game === 'chain' && e.target && e.target.id === 'chain-input') {
      if (e.key === 'Enter') {
        e.preventDefault();
        if (!e.isComposing) submitChain();
      }
    }
  });

  // 初始化
  if (game === 'chain') {
    if (!chain) startChain(); else paint();
  } else {
    if (!storyState) setStory(pickStory(null, false));
    paint();
  }
}
