// 免费静态版（GitHub Pages 等）使用的浏览器内本地后端。
// 账号、密码摘要、学习档案、社区帖子都只保存在当前浏览器的 localStorage 里，不会上传到任何服务器。
// 接口形状与 server.js 保持一致，方便前端 api.js 无感切换。

const LS_PREFIX = 'yaowan349:static:';
const DB_KEY = LS_PREFIX + 'accounts:v1';
const COMMUNITY_KEY = LS_PREFIX + 'community:v1';
const STATE_PREFIX = 'yaowan349:state:';
const TOKEN_TTL = 30 * 24 * 3600 * 1000;
const PBKDF2_ITERATIONS = 120000;
const MAX_STATE_BYTES = 2.5 * 1024 * 1024;
const COMMUNITY_CATEGORIES = ['经验分享', '题目讨论', '找搭子', '资料互助', '日常打卡'];

function fail(status, code, message) {
  const err = new Error(message);
  err.isStaticError = true;
  err.status = status;
  err.code = code;
  return err;
}

function readLS(key) {
  try { const raw = localStorage.getItem(key); return raw ? JSON.parse(raw) : null; } catch (e) { return null; }
}
function writeLS(key, value) {
  const raw = JSON.stringify(value);
  try { localStorage.setItem(key, raw); }
  catch (e) {
    throw fail(507, 'STORAGE_FULL', '浏览器本地存储空间不足，请清理部分换装历史或删除一些不需要的本机数据后重试');
  }
  return raw;
}
function randomHex(bytes) {
  const arr = new Uint8Array(bytes);
  if (globalThis.crypto && globalThis.crypto.getRandomValues) globalThis.crypto.getRandomValues(arr);
  else for (let i = 0; i < bytes; i++) arr[i] = Math.floor(Math.random() * 256);
  let out = '';
  for (let i = 0; i < arr.length; i++) out += arr[i].toString(16).padStart(2, '0');
  return out;
}
function newId(prefix, bytes) { return prefix + randomHex(bytes); }
function bytesToB64(bytes) {
  const arr = new Uint8Array(bytes);
  let bin = '';
  for (let i = 0; i < arr.length; i++) bin += String.fromCharCode(arr[i]);
  return btoa(bin);
}
function b64ToBytesB64(saltB64) {
  const bin = atob(saltB64);
  const arr = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
  return arr;
}
function fnv1a(str) {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return (h >>> 0).toString(16).padStart(8, '0');
}
function fnvHex(str) { return 'fnv:' + fnv1a(str); }

async function deriveHash(password, saltB64, algo, iterations) {
  const wantAlgo = algo || ((globalThis.crypto && globalThis.crypto.subtle) ? 'pbkdf2-sha256' : 'fnv1a');
  if (wantAlgo === 'fnv1a') return 'fnv:' + fnv1a(saltB64 + '|' + password);
  if (!(globalThis.crypto && globalThis.crypto.subtle)) {
    throw fail(503, 'CRYPTO_UNAVAILABLE', '当前浏览器环境无法完成密码校验，请改用 HTTPS 访问或更换现代浏览器');
  }
  const enc = new TextEncoder();
  const it = iterations || PBKDF2_ITERATIONS;
  const key = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt: b64ToBytesB64(saltB64), iterations: it, hash: 'SHA-256' }, key, 256);
  return 'pbkdf2$' + it + '$' + bytesToB64(bits);
}

async function makeAccount(username, password, nickname) {
  const salt = bytesToB64(randomHex(16).match(/../g).map(h => parseInt(h, 16)));
  const usePbkdf2 = !!(globalThis.crypto && globalThis.crypto.subtle);
  const algo = usePbkdf2 ? 'pbkdf2-sha256' : 'fnv1a';
  const hash = await deriveHash(password, salt, algo, PBKDF2_ITERATIONS);
  return {
    id: newId('u_', 6), username, usernameKey: username.toLowerCase(), nickname: nickname || username,
    salt, hash, hashAlgo: algo, iterations: algo === 'pbkdf2-sha256' ? PBKDF2_ITERATIONS : 1,
    createdAt: new Date().toISOString(),
  };
}
async function checkPassword(account, password) {
  const got = await deriveHash(password, account.salt, account.hashAlgo, account.iterations);
  return got === account.hash;
}

let _db = null;
let _dbPending = null;
async function initDb() {
  let db = readLS(DB_KEY);
  if (!db || typeof db !== 'object' || !Array.isArray(db.accounts)) db = { version: 1, accounts: [] };
  // 公共体验账号 demo / yaoxue349（仅存在于此浏览器；正式学习请注册自己的账号）
  if (!db.accounts.some(a => a.usernameKey === 'demo')) {
    const demo = await makeAccount('demo', 'yaoxue349', '349体验官');
    demo.id = 'u_demo000001';
    db.accounts.unshift(demo);
  }
  _db = db;
  writeLS(DB_KEY, db);
  return db;
}
async function ensureDb() {
  if (_db) return _db;
  if (!_dbPending) {
    _dbPending = initDb().finally(() => { _dbPending = null; });
  }
  return _dbPending;
}
function saveDb() { if (_db) writeLS(DB_KEY, _db); }
function findById(id) { return _db ? _db.accounts.find(a => a.id === id) || null : null; }

function issueToken(account) {
  return 'local.' + account.id + '.' + (Date.now() + TOKEN_TTL) + '.' + randomHex(8);
}
function accountFromToken(token) {
  if (!token) return null;
  const parts = String(token).split('.');
  if (parts.length < 4 || parts[0] !== 'local') return null;
  const exp = Number(parts[2]);
  if (!exp || exp < Date.now()) return null;
  return findById(parts[1]);
}
function requireAuth(token) {
  const account = accountFromToken(token);
  if (!account) throw fail(401, 'AUTH_REQUIRED', '登录状态已失效，请重新登录');
  return account;
}
function optionalAuth(token) { return accountFromToken(token); }

function readState(userId) {
  let raw;
  try { raw = localStorage.getItem(STATE_PREFIX + userId); } catch (e) { return null; }
  if (!raw) return null;
  try { const obj = JSON.parse(raw); return (obj && typeof obj === 'object' && !Array.isArray(obj)) ? obj : null; } catch (e) { return null; }
}
function writeState(userId, state) { return writeLS(STATE_PREFIX + userId, state); }
function publicUser(account, state) {
  return {
    id: account.id, username: account.username, nickname: account.nickname || account.username,
    createdAt: account.createdAt, pet: (state && state.pet && state.pet.type) || 'dragon',
  };
}

/* ---------------- 内容数据（静态 JSON，通过 Service Worker 缓存支持离线） ---------------- */
const dataCache = new Map();
function fetchData(name) {
  if (!dataCache.has(name)) {
    const url = 'data/' + name;
    const p = fetch(url, { cache: 'no-cache' }).then(res => {
      if (!res.ok) throw new Error('HTTP ' + res.status);
      return res.json();
    }).catch(err => {
      dataCache.delete(name);
      throw fail(503, 'DATA_UNAVAILABLE', '学习数据加载失败，请检查网络后重试（' + (err && err.message ? err.message : '网络错误') + '）');
    });
    dataCache.set(name, p);
  }
  return dataCache.get(name);
}

function shanghaiToday() {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date());
  const get = (t) => (parts.find(p => p.type === t) || {}).value;
  return get('year') + '-' + get('month') + '-' + get('day');
}

// 与 server.js 相同：SHA-256 前 4 字节小端作为 mulberry32 的种子，保证同一日期内容确定
async function seededRng(seedStr) {
  let t;
  if (globalThis.crypto && globalThis.crypto.subtle) {
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(seedStr));
    t = new DataView(buf).getUint32(0, true);
  } else {
    let h = 2166136261;
    for (let i = 0; i < seedStr.length; i++) { h ^= seedStr.charCodeAt(i); h = Math.imul(h, 16777619); }
    t = h >>> 0;
  }
  return () => {
    t += 0x6D2B79F5;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}
function shuffle(arr, rng) {
  const out = arr.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = out[i]; out[i] = out[j]; out[j] = tmp;
  }
  return out;
}
const dailyCache = new Map();
async function getDaily(date) {
  if (dailyCache.has(date)) return dailyCache.get(date);
  const knowledge = await fetchData('knowledge.json');
  const items = Array.isArray(knowledge.items) ? knowledge.items : [];
  const rng = await seededRng('yaowan-349-daily|' + date);
  const pharm = shuffle(items.filter(i => i.category === '药学'), rng);
  const ai = shuffle(items.filter(i => i.category === 'AI'), rng);
  const aiCount = rng() < 0.5 ? 2 : 3;
  const pharmCount = 5 - aiCount;
  const picked = [
    ...pharm.slice(0, pharmCount).map(i => Object.assign({}, i, { track: '药学' })),
    ...ai.slice(0, aiCount).map(i => Object.assign({}, i, { track: 'AI' })),
  ];
  const result = {
    date,
    policy: Object.assign({}, knowledge.policy, { note: '每日速递每天推送 5 条学习内容，固定包含药学与 AI 两个方向（2–3 条药学 + 2–3 条 AI）。' }),
    items: shuffle(picked, rng),
    meta: { totalPool: items.length, pharmacyPool: pharm.length, aiPool: ai.length, dailyCount: 5 },
  };
  dailyCache.set(date, result);
  if (dailyCache.size > 30) dailyCache.delete(dailyCache.keys().next().value);
  return result;
}

/* ---------------- 社区（只存在当前浏览器） ---------------- */
function seedCommunity() {
  const now = Date.now();
  const mk = (key, offset, title, content, category, name, pet, comments) => ({
    id: 'seed_' + key, title, content, category, authorId: 'system', authorName: name, authorPet: pet,
    createdAt: new Date(now - offset * 3600 * 1000).toISOString(), likes: [], seed: true,
    comments: (comments || []).map((c, i) => ({
      id: 'seedc_' + key + '_' + (i + 1), authorId: 'system', authorName: c[0], authorPet: c[1],
      content: c[2], createdAt: new Date(now - (offset - 1 - i) * 3600 * 1000).toISOString(),
    })),
  });
  return [
    mk('welcome', 3, '欢迎来到药丸星球 349 自习室', '这里是属于药学考研人的自习室。\n\n你可以：\n· 在刷题中心按科目专项练习，答完立刻看答案与解析；\n· 在「每日速递」领取每天 5 条药学 + AI 知识补给；\n· 去英语小游戏里玩词语接龙、读故事背六级词；\n· 回到像素宠物小屋，用答题赚来的星粮喂养你的专属小火龙、老虎、兔子、鹦鹉或乌龟；\n· 在「思维导图」的 7 张知识骨架图上查漏补缺。\n\n免费网页版里，发帖、点赞、评论都保存在当前浏览器，只有这台设备上的你能看到。请友善交流，一起上岸！', '经验分享', '药丸星球小助手', 'dragon', [
      ['349体验官', 'parrot', '打卡！今天先从药理 20 题开始。'],
      ['药丸星球小助手', 'dragon', '冲呀，记得去每日速递看看今天的 5 条知识～'],
    ]),
    mk('analysis', 9, '药物分析填空易混点：凡例、通则、正文', '刚刷完药分填空，整理几个最容易写混的点：\n\n1. 中国药典四部分：凡例、正文、通则、索引；其中「凡例」具有法律约束力。\n2. 药检基本程序：取样 → 检验 → 留样 → 检验报告。\n3. 精密称定：准确至所取重量的千分之一；恒重：连续两次干燥或炽灼后称重差异在 0.3 mg 以下。\n4. 重金属检查第一法：硫代乙酰胺法，pH 3.5 醋酸盐缓冲液。\n5. 砷盐检查：古蔡法——锌与酸产生新生态氢，生成挥发性的砷化氢，遇溴化汞试纸产生黄色至棕色砷斑。\n\n大家还有哪些易混点，欢迎评论区补充！', '经验分享', '药分小透明', 'rabbit', []),
    mk('partner', 18, '找研友：每天 7 点药理 + 药剂刷题打卡', '目标协和 349，计划每天至少完成 20 道题：药理单选题 + 药剂多选题 + 判断题。\n有没有一起打卡的朋友？可以在评论区留下今天的进度，互相监督！', '找搭子', '上岸的橘子', 'tiger', [
      ['慢慢学姐', 'turtle', '一起！我今天药剂多选错了 2 题，明天继续。'],
    ]),
    mk('english', 26, '英语六级故事记忆法：把词放进故事里', '最近在玩小游戏里的「英语故事背单词」。120 篇原创小故事，每篇 5–6 个六级核心词，先在语境里猜词、再填空核对，最后看译文和单词表。\n\n我的用法是：先遮住词表，用故事里的线索猜出目标词；检查后再用每篇的单词表自测一遍。忘记的词就换一篇新故事继续碰到它——语境重复比死背单词表轻松很多。', '经验分享', '不背单词会死星人', 'parrot', []),
  ];
}
let _community = null;
function loadCommunity() {
  if (_community) return _community;
  let list = readLS(COMMUNITY_KEY);
  if (!Array.isArray(list) || !list.length) {
    list = seedCommunity();
    writeLS(COMMUNITY_KEY, list);
  }
  _community = list;
  return list;
}
function saveCommunity() { if (_community) writeLS(COMMUNITY_KEY, _community); }
function publicPost(p, account) {
  return {
    id: p.id, title: p.title, content: p.content, category: p.category,
    authorId: p.authorId, authorName: p.authorName, authorPet: p.authorPet, authorIsSystem: !!p.seed,
    createdAt: p.createdAt, likeCount: p.likes.length, liked: !!(account && p.likes.indexOf(account.id) >= 0),
    comments: p.comments.map(c => ({
      id: c.id, authorId: c.authorId, authorName: c.authorName, authorPet: c.authorPet, content: c.content, createdAt: c.createdAt,
      mine: !!(account && c.authorId === account.id),
    })),
    mine: !!(account && p.authorId === account.id && !p.seed),
  };
}
function cleanText(value, name, min, max) {
  const s = String(value === undefined || value === null ? '' : value).replace(/\r\n/g, '\n').trim();
  const len = Array.from(s).length;
  if (len < min) throw fail(400, 'BAD_REQUEST', name + '至少需要 ' + min + ' 个字');
  if (len > max) throw fail(400, 'BAD_REQUEST', name + '不能超过 ' + max + ' 个字');
  return s;
}

/* ---------------- 路由 ---------------- */
async function route(method, segments, query, body, token) {
  await ensureDb();
  const head = segments[0] || '';

  if (head === 'health' && method === 'GET') {
    return { ok: true, name: 'yaowan-xingqiu-349', version: (typeof window !== 'undefined' && window.__YAOWAN_STATIC_VERSION__) || '1.1.0', time: new Date().toISOString(), pwa: true, static: true };
  }

  if (head === 'auth' && segments[1] === 'register' && method === 'POST') {
    const username = String((body && body.username) || '').trim().normalize('NFC');
    if (Array.from(username).length < 2 || Array.from(username).length > 20) throw fail(400, 'BAD_REQUEST', '用户名需为 2–20 个字符');
    if (!/^[\p{L}\p{N}_-]+$/u.test(username)) throw fail(400, 'BAD_REQUEST', '用户名只能包含中英文、数字、下划线和短横线');
    const password = String((body && body.password) || '');
    if (password.length < 6 || password.length > 72) throw fail(400, 'BAD_REQUEST', '密码长度需为 6–72 位');
    if (_db.accounts.some(a => a.usernameKey === username.toLowerCase())) throw fail(409, 'USERNAME_TAKEN', '这个用户名已经被使用啦，换一个试试');
    let nickname = username;
    if (body && body.nickname) nickname = cleanText(body.nickname, '昵称', 1, 16);
    const account = await makeAccount(username, password, nickname);
    _db.accounts.push(account);
    saveDb();
    return { token: issueToken(account), user: publicUser(account, null), state: null };
  }

  if (head === 'auth' && segments[1] === 'login' && method === 'POST') {
    const username = String((body && body.username) || '').trim().normalize('NFC');
    const password = String((body && body.password) || '');
    const account = _db.accounts.find(a => a.usernameKey === username.toLowerCase()) || null;
    if (!account || !password) throw fail(401, 'LOGIN_FAILED', '用户名或密码不正确');
    const ok = await checkPassword(account, password);
    if (!ok) throw fail(401, 'LOGIN_FAILED', '用户名或密码不正确');
    const state = readState(account.id);
    return { token: issueToken(account), user: publicUser(account, state), state };
  }

  if (head === 'auth' && segments[1] === 'me' && method === 'GET') {
    const account = requireAuth(token);
    const state = readState(account.id);
    return { user: publicUser(account, state), state };
  }

  if (head === 'me' && segments[1] === 'state' && method === 'PUT') {
    const account = requireAuth(token);
    if (!body || !body.state || typeof body.state !== 'object' || Array.isArray(body.state)) throw fail(400, 'BAD_REQUEST', '学习数据格式不正确');
    const bytes = new TextEncoder().encode(JSON.stringify(body.state)).length;
    if (bytes > MAX_STATE_BYTES) throw fail(413, 'STATE_TOO_LARGE', '学习数据过大，请清理部分换装历史');
    writeState(account.id, body.state);
    if (body.state.profile && typeof body.state.profile.nickname === 'string') {
      const nick = body.state.profile.nickname.trim().slice(0, 16);
      if (nick) account.nickname = nick;
    }
    saveDb();
    return { ok: true, updatedAt: new Date().toISOString(), user: publicUser(account, body.state) };
  }

  if (head === 'me' && segments[1] === 'profile' && method === 'PATCH') {
    const account = requireAuth(token);
    if (body && body.nickname !== undefined) {
      const nick = cleanText(body.nickname, '昵称', 1, 16);
      account.nickname = nick;
      const state = readState(account.id);
      if (state) {
        state.profile = state.profile || {};
        state.profile.nickname = nick;
        writeState(account.id, state);
      }
      saveDb();
    }
    return { ok: true, user: publicUser(account, readState(account.id)) };
  }

  if (head === 'questions' && method === 'GET') {
    const data = await fetchData('questions.json');
    return { meta: data.meta, questions: data.questions || [], terms: data.terms || [] };
  }
  if (head === 'mindmaps' && method === 'GET') return fetchData('mindmaps.json');
  if (head === 'stories' && method === 'GET') {
    const data = await fetchData('stories_plus.json');
    const list = (data.stories || []).map(s => ({ id: s.id, title: s.title, topic: s.topic, level: s.level, text: s.text, translation: s.translation, words: s.words }));
    return { meta: { count: list.length, source: '120 篇六级核心词原创故事 · 每篇 5–6 个目标词', wordCount: 572 }, stories: list };
  }
  if (head === 'words' && method === 'GET') return fetchData('words.json');
  if (head === 'daily' && method === 'GET') {
    const date = query.get('date') || shanghaiToday();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw fail(400, 'BAD_REQUEST', '日期格式应为 YYYY-MM-DD');
    return getDaily(date);
  }

  if (head === 'community') {
    const account = optionalAuth(token);
    const list = loadCommunity();
    if (segments.length === 1 && method === 'GET') {
      const category = query.get('category') || '';
      const sort = query.get('sort') || 'latest';
      let posts = list.slice();
      if (category && category !== '全部') posts = posts.filter(p => p.category === category);
      if (sort === 'hot') posts.sort((a, b) => (b.likes.length * 2 + b.comments.length) - (a.likes.length * 2 + a.comments.length));
      else if (sort === 'mine') posts = posts.filter(p => account && p.authorId === account.id);
      else posts.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
      posts = posts.slice(0, 120);
      return { posts: posts.map(p => publicPost(p, account)), categories: COMMUNITY_CATEGORIES.slice(), total: list.length };
    }
    if (segments.length === 1 && method === 'POST') {
      const u = requireAuth(token);
      const title = cleanText(body && body.title, '标题', 2, 60);
      const content = cleanText(body && body.content, '正文', 5, 2000);
      const category = body && COMMUNITY_CATEGORIES.indexOf(body.category) >= 0 ? body.category : COMMUNITY_CATEGORIES[0];
      const state = readState(u.id);
      const post = {
        id: newId('p_', 6), title, content, category, authorId: u.id, authorName: u.nickname || u.username,
        authorPet: (state && state.pet && state.pet.type) || 'dragon', createdAt: new Date().toISOString(), likes: [], comments: [],
      };
      list.unshift(post);
      if (list.length > 500) list.length = 500;
      saveCommunity();
      return { post: publicPost(post, u) };
    }
    const post = list.find(p => p.id === segments[1]);
    if (!post) throw fail(404, 'POST_NOT_FOUND', '这条帖子不见了');
    if (segments.length === 2 && method === 'DELETE') {
      const u = requireAuth(token);
      if (post.authorId !== u.id) throw fail(403, 'FORBIDDEN', '只能删除自己发布的帖子');
      const idx = list.indexOf(post);
      if (idx >= 0) list.splice(idx, 1);
      saveCommunity();
      return { ok: true };
    }
    if (segments.length === 3 && segments[2] === 'like' && method === 'POST') {
      const u = requireAuth(token);
      const idx = post.likes.indexOf(u.id);
      if (idx >= 0) post.likes.splice(idx, 1); else post.likes.push(u.id);
      saveCommunity();
      return { post: publicPost(post, u) };
    }
    if (segments.length === 3 && segments[2] === 'comments' && method === 'POST') {
      const u = requireAuth(token);
      const content = cleanText(body && body.content, '评论', 1, 500);
      if (post.comments.length >= 200) throw fail(400, 'BAD_REQUEST', '这条帖子的评论已达上限');
      const st = readState(u.id);
      const comment = {
        id: newId('c_', 5), authorId: u.id, authorName: u.nickname || u.username,
        authorPet: (st && st.pet && st.pet.type) || 'dragon', content, createdAt: new Date().toISOString(),
      };
      post.comments.push(comment);
      saveCommunity();
      return { post: publicPost(post, u), commentId: comment.id };
    }
    if (segments.length === 4 && segments[2] === 'comments' && segments[3] && method === 'DELETE') {
      const u = requireAuth(token);
      const c = post.comments.find(x => x.id === segments[3]);
      if (!c) throw fail(404, 'COMMENT_NOT_FOUND', '评论不存在');
      if (c.authorId !== u.id) throw fail(403, 'FORBIDDEN', '只能删除自己的评论');
      post.comments = post.comments.filter(x => x.id !== c.id);
      saveCommunity();
      return { post: publicPost(post, u) };
    }
  }

  if (head === 'pet' && segments[1] === 'dressup' && method === 'POST') {
    // 免费网页版不调用任何外部模型：统一交给前端本地像素工坊绘制并存入衣橱（数据只在本机）
    const cleanPrompt = String((body && body.prompt) || '').replace(/\s+/g, ' ').trim().slice(0, 180);
    if (cleanPrompt.length < 2) throw fail(400, 'INVALID_PROMPT', '请写下你的换装提示词（至少 2 个字）');
    const pet = ['dragon', 'tiger', 'rabbit', 'parrot', 'turtle'].indexOf(body && body.pet) >= 0 ? body.pet : 'dragon';
    const key = fnv1a(pet + '|' + cleanPrompt.toLowerCase()) + fnv1a(cleanPrompt + '|' + pet);
    return {
      ok: true, fallback: true, cached: false, id: 'local-' + key, pet, prompt: cleanPrompt,
      engine: 'pixel-workshop', engineLabel: '本地像素工坊', imageUrl: null,
      reason: '免费网页版使用本地像素工坊，不调用外部模型', createdAt: new Date().toISOString(),
    };
  }

  throw fail(404, 'NOT_FOUND', '接口不存在');
}

/**
 * api.js 在静态模式下调用的统一入口。
 * @param {string} path 例如 '/api/daily?date=2026-12-15'
 * @param {{method?: string, body?: any, token?: string, signal?: AbortSignal}} opts
 */
export async function handleStaticRequest(path, opts) {
  const options = opts || {};
  const method = String(options.method || 'GET').toUpperCase();
  const url = new URL(path, 'https://static.local');
  const segments = url.pathname.split('/').filter(Boolean);
  if (segments[0] === 'api') segments.shift();
  for (let i = 0; i < segments.length; i++) { try { segments[i] = decodeURIComponent(segments[i]); } catch (e) { /* keep raw */ } }
  if (options.signal && options.signal.aborted) {
    const err = new Error('请求已取消'); err.name = 'AbortError'; throw err;
  }
  try {
    return await route(method, segments, url.searchParams, options.body, options.token || '');
  } catch (err) {
    if (!err || !err.isStaticError) {
      console.error('[免费网页版] 本地接口出错', err);
      throw fail(500, 'STATIC_INTERNAL', '浏览器本地数据出错：' + (err && err.message ? err.message : '未知错误'));
    }
    throw err;
  }
}

/** 供界面与测试使用：说明当前模式、重置本机演示数据等 */
/** 仅供自动化测试：清空模块内存缓存（不删除 localStorage 与磁盘数据） */
export function __resetStaticApiForTests() {
  _db = null; _dbPending = null; _community = null; dataCache.clear(); dailyCache.clear();
}

export const staticInfo = {
  mode: 'github-pages-free',
  accountsKey: DB_KEY,
  communityKey: COMMUNITY_KEY,
  statePrefix: STATE_PREFIX,
};
