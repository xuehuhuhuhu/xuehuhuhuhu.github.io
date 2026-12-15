// 像素宠物乐园：答题喂食升级 + 提示词换装（免费模型 / 本地像素工坊）
import { store } from '../store.js';
import { api } from '../api.js';
import { icon } from '../icons.js';
import { esc } from '../utils.js';
import { toast, confirmDialog } from '../ui.js';
import { PET_ORDER, PET_META, ACCESSORIES, renderPetSVG, buildOutfitSVG } from '../pets-data.js';
import { MAX_OUTFITS, PET_FEED_EXP, expForLevel, levelTitle, STATIC_BUILD } from '../constants.js';

const PET_PROMPT_IDEAS = [
  '戴着金色小皇冠和红围巾',
  '戴着酷酷的墨镜，背着星星小披风',
  '头戴粉蝴蝶结和小花花，像去春游',
  '穿着银色宇航服风格的小盔甲',
  '戴着魔法师尖帽和紫色围巾',
  '脖子上系着铃铛项圈，背后有小翅膀',
];

export function render(root, ctx) {
  let speech = null;
  let promptDraft = '';
  let busy = false;
  let status = null; // { type: 'ok'|'fallback'|'err'|'busy', text }
  let anim = '';
  let pendingHearts = false;
  let editingName = false;
  let nameDraft = '';
  const timers = new Set();
  function later(fn, ms) { const id = setTimeout(() => { timers.delete(id); if (!ctx.signal.aborted) fn(); }, ms); timers.add(id); return id; }
  ctx.signal.addEventListener('abort', () => { for (const id of timers) clearTimeout(id); timers.clear(); });

  const pet = () => store.state.pet;
  const meta = () => PET_META[pet().type] || PET_META.dragon;
  function pickSpeech() {
    const list = meta().greet || ['今天也要加油呀！'];
    return list[Math.floor(Math.random() * list.length)];
  }
  if (!speech) speech = pickSpeech();

  root.innerHTML = '';
  const container = document.createElement('div');
  container.className = 'view pets-view';
  root.appendChild(container);

  function spriteHTML(activeOutfit) {
    const p = pet();
    const m = meta();
    if (activeOutfit) {
      const src = activeOutfit.imageUrl || activeOutfit.dataUrl || '';
      return `<img class="pet-sprite${anim ? ' ' + anim : ''}" src="${esc(src)}" alt="${esc(m.name)}换装形象" data-outfit-img>`;
    }
    let svg = renderPetSVG(p.type, { scale: 10, accessory: p.accessory || 'none' });
    svg = svg.replace('<svg ', `<svg class="pet-sprite${anim ? ' ' + anim : ''}" `);
    return svg;
  }

  function stageHTML(activeOutfit) {
    const p = pet();
    const m = meta();
    const maxExp = expForLevel(p.level);
    const pct = Math.max(0, Math.min(100, Math.round((p.exp / maxExp) * 100)));
    const mood = (p.food || 0) > 0 ? '元气满满' : '有点饿饿';
    return `
      <div class="pet-stage-top">
        <span class="badge badge-accent2">${icon('sparkles')} 像素宠物小屋</span>
        <span class="badge badge-soft">用答题奖励投喂成长</span>
      </div>
      <div class="pet-stage-wrap">
        <div class="pet-speech" aria-live="polite">${esc(speech)}</div>
        <div class="pet-ground">
          <span class="pet-level-badge">Lv.${p.level} · ${esc(levelTitle(p.level))}</span>
          <span class="pet-mood-badge">${(p.food || 0) > 0 ? '😋' : '🥺'} ${mood}</span>
          ${spriteHTML(activeOutfit)}
        </div>
        <div class="pet-name-row">
          ${editingName ? `
            <input class="input" id="pet-name-input" type="text" maxlength="10" value="${esc(nameDraft)}" style="max-width:180px" aria-label="宠物昵称">
            <button type="button" class="btn btn-sm btn-primary" data-pet-act="save-name">${icon('check')}保存</button>
            <button type="button" class="btn btn-sm btn-ghost" data-pet-act="cancel-name">取消</button>
          ` : `
            <h2>${esc(p.name)}</h2>
            <button type="button" class="btn btn-sm btn-ghost" data-pet-act="edit-name" title="给宠物起个新名字">${icon('edit')}改名</button>
            <span class="pet-species">${esc(m.name)} · ${esc(m.species)}</span>
          `}
        </div>
        <div class="pet-stage-actions">
          <button type="button" class="btn btn-primary" data-pet-act="feed" ${(p.food || 0) > 0 ? '' : 'disabled'}>${icon('food')}喂食（星粮 -${1} · 经验 +${PET_FEED_EXP}）</button>
          <button type="button" class="btn btn-secondary" data-pet-act="talk">${icon('message')}聊聊天</button>
          <a class="btn btn-ghost" href="#/practice">${icon('practice')}去答题赚星粮</a>
        </div>
        <p class="text-small muted" style="text-align:center;margin:10px 0 0">${esc(m.personality)}</p>
        <div class="pet-selector" role="group" aria-label="选择宠物">
          ${PET_ORDER.map(t => {
            const mm = PET_META[t];
            return `<button type="button" class="pet-pick-btn${p.type === t ? ' active' : ''}" data-pet-type="${t}" ${busy ? 'disabled' : ''} title="${esc(mm.name)} · ${esc(mm.species)}">${renderPetSVG(t, { scale: 4, accessory: 'none' })}<span>${esc(mm.name)}</span>${p.type === t ? '<small>当前伙伴</small>' : `<small>${p.outfits.filter(o => o.pet === t).length} 套装扮</small>`}</button>`;
          }).join('')}
        </div>
      </div>`;
  }

  function growthHTML() {
    const p = pet();
    const maxExp = expForLevel(p.level);
    const pct = Math.max(0, Math.min(100, Math.round((p.exp / maxExp) * 100)));
    return `
      <div class="card card-pad">
        <h3 class="card-title" style="margin-top:0">${icon('chart')} 成长档案</h3>
        <div class="pet-stats-grid">
          <div class="pet-stat-box"><strong>Lv.${p.level}</strong><span>${esc(levelTitle(p.level))}</span></div>
          <div class="pet-stat-box"><strong>${p.food || 0}</strong><span>星粮</span></div>
          <div class="pet-stat-box"><strong>${p.totalFed || 0}</strong><span>累计喂食</span></div>
        </div>
        <div style="margin-top:12px">
          <div class="pet-exp-row"><span>成长经验</span><strong>${p.exp} / ${maxExp}</strong></div>
          <div class="progress"><i style="width:${pct}%"></i></div>
          <div class="pet-exp-row" style="margin-top:6px"><span>距离下一级还差 ${Math.max(0, maxExp - p.exp)} 经验</span><span>${pct}%</span></div>
        </div>
        <div class="feed-row">
          <span class="food-big">${icon('food')} 星粮 × ${p.food || 0}</span>
          <button type="button" class="btn btn-primary btn-sm" data-pet-act="feed" ${(p.food || 0) > 0 ? '' : 'disabled'}>${icon('food')}喂一颗</button>
          <a class="btn btn-ghost btn-sm" href="#/practice">答题赚星粮 ${icon('arrowRight')}</a>
        </div>
        <p class="feed-note">每答一题获得 1 星粮，答对额外 +1；读完每日速递、背完英语故事、掌握名词解释也能获得星粮。喂食 1 颗星粮消耗、增加 ${PET_FEED_EXP} 点经验，升级还会奖励 2 颗星粮哦。<br>别忘了：可随时用左侧的 5 只像素伙伴切换陪伴（火龙 / 老虎 / 兔子 / 鹦鹉 / 乌龟），等级与经验是互通的。</p>
      </div>`;
  }

  function appearanceHTML(activeOutfit) {
    const p = pet();
    const outfits = (p.outfits || []).filter(o => o.pet === p.type);
    return `
      <div class="card card-pad">
        <h3 class="card-title" style="margin-top:0">${icon('shirt')} 像素配饰</h3>
        <p class="text-small muted" style="margin:0 0 4px">给原始像素形象叠戴小配饰（戴皇冠、墨镜、围巾、蝴蝶结或小花）；如果你正在展示模型换装形象，配饰会保留到取消换装后显示。</p>
        <div class="accessory-row" role="group" aria-label="选择配饰">
          ${ACCESSORIES.map(a => `<button type="button" class="chip${(p.accessory || 'none') === a.id ? ' active' : ''}" data-accessory="${a.id}">${a.emoji} ${esc(a.name)}</button>`).join('')}
        </div>
      </div>`;
  }

  function dressupHTML(activeOutfit) {
    const p = pet();
    const outfits = (p.outfits || []).filter(o => o.pet === p.type)
      .slice().sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
    const canSubmit = !busy && promptDraft.trim().length >= 2;
    let statusHTML = '';
    if (busy) {
      statusHTML = STATIC_BUILD
        ? `<div class="dressup-status busy" role="status"><span class="spinner"></span><span>本地像素工坊正在绘制「${esc(promptDraft.trim().slice(0, 40))}」…马上就好。</span></div>`
        : `<div class="dressup-status busy" role="status"><span class="spinner"></span><span>免费模型正在绘制「${esc(promptDraft.trim().slice(0, 40))}」…通常需要 10–40 秒，最长等待约 45 秒。请稍候，别关闭页面。</span></div>`;
    } else if (status) {
      const ico = status.type === 'err' ? 'alertCircle' : status.type === 'ok' ? 'checkCircle' : status.type === 'fallback' ? 'info' : 'sparkles';
      statusHTML = `<div class="dressup-status ${status.type}" role="status">${icon(ico)}<span>${esc(status.text)}</span></div>`;
    }
    const authNote = STATIC_BUILD
      ? '免费网页版：使用<strong>本地像素工坊</strong>根据关键词在浏览器内生成像素换装，不调用外部模型；结果保存在当前浏览器并同步到你的本机账号。'
      : store.isAuthed
      ? '已登录：优先调用<strong>免费模型 FLUX.1-schnell</strong> 按提示词绘制像素风换装；模型繁忙时会自动切换到本地像素工坊兜底，结果会存入你的衣橱并同步到账号。'
      : '游客模式：将直接使用<strong>本地像素工坊</strong>根据关键词生成像素配饰换装并保存在本机。登录后可进一步调用免费大模型绘制更精致的像素换装。';
    return `
      <div class="card card-pad dressup" id="dressup">
        <h3>${icon('wand')} 提示词换装工坊</h3>
        <p class="text-small muted" style="margin:0 0 8px">给「${esc(meta().name)} · ${esc(p.name)}」设计一套新装扮。用中文描述你想要的服饰、配色或场景，越具体越好看；像素风由模型自动保持。</p>
        <div class="prompt-examples" aria-label="提示词示例">
          ${PET_PROMPT_IDEAS.map(idea => `<button type="button" class="chip" data-prompt-idea="${esc(idea)}">${icon('sparkles')}${esc(idea)}</button>`).join('')}
        </div>
        <div class="dressup-form">
          <textarea class="input textarea" id="dressup-prompt" rows="2" maxlength="180" placeholder="例如：戴着草莓小帽子和粉色围巾，背着胡萝卜小包" ${busy ? 'disabled' : ''} aria-label="换装提示词">${esc(promptDraft)}</textarea>
          <div class="row-between">
            <span class="text-small muted" id="dressup-count">${promptDraft.length} / 180 字</span>
            <button type="button" class="btn btn-primary" id="dressup-submit" data-pet-act="dressup" ${canSubmit ? '' : 'disabled'}>${busy ? '<span class="spinner"></span>绘制中…' : icon('wand') + '生成换装'}</button>
          </div>
        </div>
        <div class="dressup-note" style="margin-top:9px">${icon('info')}<div>${authNote}</div></div>
        ${statusHTML}
        <div style="margin-top:14px">
          <div class="row-between" style="gap:8px;flex-wrap:wrap">
            <strong style="font-size:14px">${icon('shirt')} ${esc(meta().name)}的衣橱（${outfits.length} / ${MAX_OUTFITS}）</strong>
            ${activeOutfit ? `<button type="button" class="btn btn-sm btn-ghost" data-pet-act="clear-outfit">${icon('x')}取消当前换装</button>` : ''}
          </div>
          ${outfits.length ? `<div class="outfit-history">
            ${outfits.map(o => {
              const src = o.imageUrl || o.dataUrl || '';
              const active = p.activeOutfit === o.id;
              return `<div class="outfit-card${active ? ' active' : ''}">
                <button type="button" class="outfit-apply" data-outfit-apply="${esc(o.id)}" title="${active ? '点击取消这套换装' : '点击穿上这套换装'}">
                  <img src="${esc(src)}" alt="${esc(o.prompt || '宠物换装')}" loading="lazy" data-outfit-img>
                  <span class="oc-prompt">${esc(o.prompt || '未命名装扮')}</span>
                  <span class="oc-engine">${esc(o.engineLabel || (o.engine === 'pixel-workshop' ? '本地像素工坊' : o.engine || '免费模型'))}${active ? ' · 展示中' : ''}</span>
                </button>
                <button type="button" class="oc-del" data-outfit-del="${esc(o.id)}" title="删除这套换装" aria-label="删除这套换装">${icon('trash')}</button>
              </div>`;
            }).join('')}
          </div>` : '<div class="outfit-empty">还没有为这只宠物生成过换装。写一句提示词，或者点上面的示例，试试免费模型或本地像素工坊吧！</div>'}
        </div>
      </div>`;
  }

  function tipsHTML() {
    return `
      <div class="card card-pad">
        <h3 class="card-title" style="margin-top:0">${icon('bulb')} 养宠小贴士</h3>
        <ul class="pet-tips-list" style="margin:0;padding:0;list-style:none">
          <li>${icon('practice')}<span>刷题、速记本掌握、每日速递、英语小游戏都会送星粮或经验，学习越勤，宠物长得越快。</span></li>
          <li>${icon('sparkles')}<span>换装需要你的提示词创意：服饰、颜色、动作越具体，生成的像素装扮越贴合你的想象。</span></li>
          <li>${icon('shirt')}<span>最多保存 ${MAX_OUTFITS} 套装扮，点击衣橱里的图片即可穿上或取消；每只宠物有独立衣橱。</span></li>
          <li>${icon('heart')}<span>5 只宠物共享等级、经验与昵称切换；换一只伙伴，心情和配色也跟着换。</span></li>
        </ul>
      </div>`;
  }

  function shellHTML() {
    const activeOutfit = store.getActiveOutfit();
    return `
      <div class="page-head">
        <div>
          <div class="eyebrow">${icon('pets')} 像素宠物 · 陪伴成长</div>
          <h1>宠物乐园</h1>
          <p class="page-sub">刷题赚星粮，投喂你的像素小伙伴；再用一句提示词，为它换上一套独一无二的像素新装。</p>
        </div>
        <div class="page-actions">
          <a class="btn btn-secondary" href="#/practice">${icon('practice')}去答题赚星粮</a>
        </div>
      </div>
      <div class="pets-layout">
        <section class="pet-stage-card card">
          ${stageHTML(activeOutfit)}
        </section>
        <aside class="pet-side">
          ${growthHTML()}
          ${appearanceHTML(activeOutfit)}
          ${dressupHTML(activeOutfit)}
          ${tipsHTML()}
        </aside>
      </div>`;
  }

  function addHeartsDOM() {
    const ground = container.querySelector('.pet-ground');
    if (!ground) return;
    const chars = ['💖', '✨', '💛'];
    chars.forEach((ch, i) => {
      const el = document.createElement('span');
      el.className = 'pet-float-heart';
      el.textContent = ch;
      el.style.left = (35 + Math.random() * 30) + '%';
      el.style.top = (40 + Math.random() * 15) + '%';
      el.style.animationDelay = (i * 0.12) + 's';
      ground.appendChild(el);
      later(() => el.remove(), 1300);
    });
  }
  function paint() {
    const activeOutfit = store.getActiveOutfit();
    container.innerHTML = shellHTML();
    if (pendingHearts) {
      pendingHearts = false;
      setTimeout(() => { if (!ctx.signal.aborted) addHeartsDOM(); }, 40);
    }
    if (editingName) {
      const ni = container.querySelector('#pet-name-input');
      if (ni) { ni.focus(); try { ni.setSelectionRange(ni.value.length, ni.value.length); } catch (e) {} }
    }
  }

  function handleFeed() {
    const result = store.feedPet();
    if (!result.ok) {
      toast(result.reason === 'no-food' ? '星粮不够啦，去刷题或读每日速递赚一点吧' : '现在不能喂食，请稍后再试', 'info');
      return;
    }
    anim = 'bounce';
    pendingHearts = true;
    const p = pet();
    if (result.leveledUp) {
      speech = `哇！我升到 Lv.${result.newLevel} 啦！谢谢你的投喂，还奖励了 2 颗星粮～`;
      toast(`升级啦！${p.name} 升到 Lv.${result.newLevel}（${levelTitle(result.newLevel)}）`, 'success', 3200);
    } else {
      speech = `好吃！经验 +${result.expGained}，我现在 Lv.${p.level}，再喂 ${Math.max(0, expForLevel(p.level) - p.exp)} 经验就升级！`;
      toast(`喂食成功，${p.name} 经验 +${result.expGained}`, 'success');
    }
    paint();
    later(() => { anim = ''; const el = container.querySelector('.pet-sprite'); if (el) el.classList.remove('bounce', 'happy'); }, 700);
  }

  async function doDressup() {
    if (busy) return;
    const prompt = promptDraft.trim();
    if (prompt.length < 2) {
      status = { type: 'err', text: '请先输入至少 2 个字的换装提示词，描述你想要的服饰或造型。' };
      paint();
      const ta = container.querySelector('#dressup-prompt'); if (ta) ta.focus();
      return;
    }
    const petType = pet().type;
    const petName = meta().name;
    busy = true;
    status = null;
    paint();
    try {
      let outfit;
      if (store.isAuthed) {
        const res = await api.dressup(petType, prompt);
        if (ctx.signal.aborted) return;
        if (res.fallback) {
          const dataUrl = buildOutfitSVG(petType, prompt);
          outfit = {
            id: (res.id || ('local-' + petType)) + '-' + Date.now().toString(36),
            pet: petType, prompt: res.prompt || prompt, engine: 'pixel-workshop',
            engineLabel: res.engineLabel || '本地像素工坊', dataUrl,
            createdAt: res.createdAt || new Date().toISOString(),
          };
          status = { type: 'fallback', text: STATIC_BUILD ? '已用本地像素工坊生成像素换装并存入衣橱。免费网页版不调用外部模型，可以继续换一句提示词生成新的装扮。' : '免费模型暂时繁忙（可能达到免费额度），已自动用本地像素工坊生成像素换装并存入衣橱。稍后可以再试一次免费模型，或换一句提示词。' };
          toast(STATIC_BUILD ? '本地像素工坊换装完成！' : '免费模型繁忙，已用本地像素工坊生成换装', 'info', 3200);
        } else {
          outfit = {
            id: res.id || ('dress-' + Date.now().toString(36)), pet: petType, prompt: res.prompt || prompt,
            engine: res.engine || 'FLUX.1-schnell', engineLabel: res.engineLabel || '免费模型 FLUX.1-schnell',
            imageUrl: res.imageUrl, createdAt: res.createdAt || new Date().toISOString(),
          };
          status = { type: 'ok', text: res.cached ? '这套提示词的换装在缓存里已有记录，已重新取出并穿上。' : `免费模型 FLUX.1-schnell 绘制成功！已为「${petName}」保存并自动穿上，可以在上方舞台查看。` };
          toast('免费模型换装生成成功！', 'success');
        }
      } else {
        const dataUrl = buildOutfitSVG(petType, prompt);
        outfit = {
          id: 'local-' + petType + '-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5),
          pet: petType, prompt: prompt.slice(0, 120), engine: 'pixel-workshop',
          engineLabel: '本地像素工坊', dataUrl, createdAt: new Date().toISOString(),
        };
        status = { type: 'fallback', text: STATIC_BUILD ? '已用本地像素工坊生成并保存换装。登录本机账号后会把换装存入你的衣橱。' : '游客模式已用本地像素工坊生成并保存换装。登录后可使用免费大模型 FLUX.1-schnell 生成更精致的像素换装，还会同步到账号。' };
        toast('本地像素工坊换装完成！', 'success');
      }
      if (ctx.signal.aborted) return;
      store.addOutfit(outfit);
      promptDraft = '';
      speech = `新衣服到啦！这套「${outfit.prompt.slice(0, 22)}${outfit.prompt.length > 22 ? '…' : ''}」我很喜欢！`;
    } catch (e) {
      if (!ctx.signal.aborted) {
        status = { type: 'err', text: (e && e.message) || '换装生成失败，请稍后再试。' };
        toast('换装生成失败，请稍后再试', 'error');
      }
    } finally {
      busy = false;
      if (!ctx.signal.aborted) paint();
    }
  }

  function updateDraftUI() {
    const count = container.querySelector('#dressup-count');
    if (count) count.textContent = promptDraft.length + ' / 180 字';
    const btn = container.querySelector('#dressup-submit');
    if (btn && !busy) btn.disabled = promptDraft.trim().length < 2;
  }

  container.addEventListener('input', e => {
    if (e.target.id === 'dressup-prompt') { promptDraft = e.target.value; updateDraftUI(); }
    else if (e.target.id === 'pet-name-input') { nameDraft = e.target.value; }
  });
  container.addEventListener('keydown', e => {
    if (e.target.id === 'pet-name-input' && e.key === 'Enter') { e.preventDefault(); saveName(); }
    if (e.target.id === 'pet-name-input' && e.key === 'Escape') { editingName = false; paint(); }
  });
  function saveName() {
    const n = nameDraft.trim();
    if (!n) { toast('名字不能是空的哦', 'info'); return; }
    if (store.renamePet(n)) { speech = `以后就叫我“${n}”啦！`; editingName = false; toast('宠物改名成功', 'success'); paint(); }
  }

  container.addEventListener('click', async e => {
    const idea = e.target.closest('[data-prompt-idea]');
    if (idea) {
      if (busy) return;
      promptDraft = idea.dataset.promptIdea;
      paint();
      const ta = container.querySelector('#dressup-prompt');
      if (ta) { ta.focus(); try { ta.setSelectionRange(ta.value.length, ta.value.length); } catch (err) {} }
      return;
    }
    const petBtn = e.target.closest('[data-pet-type]');
    if (petBtn) {
      if (busy) return;
      const t = petBtn.dataset.petType;
      if (t === pet().type) return;
      store.selectPet(t);
      speech = pickSpeech();
      status = null;
      editingName = false;
      paint();
      toast(`已切换为陪伴伙伴：${PET_META[t].name} · ${pet().name}`, 'success');
      return;
    }
    const acc = e.target.closest('[data-accessory]');
    if (acc) {
      store.setAccessory(acc.dataset.accessory);
      paint();
      const a = ACCESSORIES.find(x => x.id === acc.dataset.accessory);
      if (a) toast(`已换上配饰：${a.name}`, 'success');
      return;
    }
    const applyBtn = e.target.closest('[data-outfit-apply]');
    if (applyBtn) {
      const id = applyBtn.dataset.outfitApply;
      const wasActive = pet().activeOutfit === id;
      store.setActiveOutfit(id);
      if (!wasActive) { speech = '这套新造型怎么样？我超喜欢！'; toast('已穿上这套换装', 'success'); }
      else toast('已取消这套换装，恢复原始像素形象', 'info');
      paint();
      return;
    }
    const delBtn = e.target.closest('[data-outfit-del]');
    if (delBtn) {
      const id = delBtn.dataset.outfitDel;
      const outfit = (pet().outfits || []).find(o => o.id === id);
      if (!outfit) return;
      const ok = await confirmDialog({ title: '删除这套换装？', message: `将删除「${outfit.prompt || '未命名装扮'}」的换装记录与图片引用${pet().activeOutfit === id ? '（当前正在展示）' : ''}。此操作不可撤销。`, confirmText: '删除', danger: true, icon: 'trash' });
      if (!ok) return;
      store.removeOutfit(id);
      toast('已删除这套换装', 'success');
      paint();
      return;
    }
    const btn = e.target.closest('[data-pet-act]');
    if (!btn) return;
    const act = btn.dataset.petAct;
    if (act === 'feed') handleFeed();
    else if (act === 'talk') { speech = pickSpeech(); paint(); }
    else if (act === 'edit-name') { editingName = true; nameDraft = pet().name; paint(); }
    else if (act === 'cancel-name') { editingName = false; paint(); }
    else if (act === 'save-name') saveName();
    else if (act === 'dressup') doDressup();
    else if (act === 'clear-outfit') {
      const p = pet();
      if (p.activeOutfit) { store.setActiveOutfit(p.activeOutfit); toast('已取消当前换装，恢复原始像素形象', 'info'); speech = '换回原来的样子啦，也很可爱吧！'; paint(); }
    }
  });

  paint();
}
