// 全局状态仓库：账号、按用户隔离的数据、本地持久化与云端镜像同步
import { api, setToken, getToken } from './api.js';
import { DEFAULT_THEME, DEFAULT_FONT, SUBJECT_ORDER, PET_FEED_EXP, expForLevel } from './constants.js';
import { todayKey, addDays, safeJsonParse, clamp, pct } from './utils.js';
import { PET_META, PET_ORDER } from './pets-data.js';
import { CURRENT_STATE_VERSION, STATE_BACKUP_PREFIX, migrateState, stateVersionOf } from './state-migrations.js';

const STATE_PREFIX = 'yaowan349:state:';
const LAST_USER_KEY = 'yaowan349:lastUser';
const GUEST_FLAG = 'yaowan349:guestMode';
const OFFLINE_VOUCHER_PREFIX = 'yaowan349:offline-voucher:';
const GUEST_ID = 'guest';
const SESSION_LIMIT = 50;
const BACKUPS_PER_USER = 2;

function nowIso() { return new Date().toISOString(); }
function stateTime(s) {
  if (!s) return 0;
  const t = Date.parse(s.updatedAt || s.createdAt || '');
  return Number.isFinite(t) ? t : 0;
}
function defaultPet(type = 'dragon') {
  const meta = PET_META[type] || PET_META.dragon;
  return {
    type: PET_META[type] ? type : 'dragon', name: meta.defaultName, exp: 0, level: 1, food: 3,
    totalFed: 0, lastFedAt: null, outfits: [], activeOutfit: null, accessory: 'none',
  };
}
export function defaultState(nickname = '') {
  const now = nowIso();
  return {
    version: CURRENT_STATE_VERSION, onboarded: false,
    meta: { schemaVersion: CURRENT_STATE_VERSION, firstSeenAt: now },
    profile: { nickname: nickname || '', focusSubject: '药理', goal: '' },
    settings: { theme: DEFAULT_THEME, font: DEFAULT_FONT },
    progress: { answers: {}, sessions: [] },
    wrongbook: {}, favorites: {},
    daily: { read: {}, history: [], bookmarked: {} },
    pet: defaultPet('dragon'),
    games: { chainBest: 0, chainGames: 0, chainRecent: [], story: {}, storyLastId: null },
    terms: { mastered: {} },
    activeQuiz: null,
    mindmaps: { notes: {} },
    activity: {},
    createdAt: now, updatedAt: now,
  };
}
export function hydrateState(raw, nickname = '') {
  const base = defaultState(nickname);
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return base;
  const s = { ...base, ...raw };
  // 保留 meta（迁移时间、首次见到时间等）与任何未来字段，不做裁剪
  s.meta = { ...base.meta, ...((raw.meta && typeof raw.meta === 'object' && !Array.isArray(raw.meta)) ? raw.meta : {}) };
  if (!(Number(s.version) >= 1)) s.version = base.version;
  s.profile = { ...base.profile, ...(raw.profile || {}) };
  s.settings = { ...base.settings, ...(raw.settings || {}) };
  s.progress = { ...base.progress, ...(raw.progress || {}) };
  s.progress.answers = (s.progress.answers && typeof s.progress.answers === 'object') ? s.progress.answers : {};
  s.progress.sessions = Array.isArray(s.progress.sessions) ? s.progress.sessions.slice(0, SESSION_LIMIT) : [];
  s.wrongbook = (raw.wrongbook && typeof raw.wrongbook === 'object') ? raw.wrongbook : {};
  s.favorites = (raw.favorites && typeof raw.favorites === 'object') ? raw.favorites : {};
  s.daily = { ...base.daily, ...(raw.daily || {}) };
  s.daily.read = (s.daily.read && typeof s.daily.read === 'object') ? s.daily.read : {};
  s.daily.bookmarked = (s.daily.bookmarked && typeof s.daily.bookmarked === 'object') ? s.daily.bookmarked : {};
  s.daily.history = Array.isArray(s.daily.history) ? s.daily.history : [];
  s.pet = { ...base.pet, ...(raw.pet || {}) };
  if (!PET_META[s.pet.type]) s.pet.type = 'dragon';
  if (!s.pet.name) s.pet.name = PET_META[s.pet.type].defaultName;
  s.pet.level = Math.max(1, Number(s.pet.level) || 1);
  s.pet.exp = Math.max(0, Number(s.pet.exp) || 0);
  s.pet.food = Math.max(0, Number(s.pet.food) || 0);
  s.pet.outfits = Array.isArray(s.pet.outfits) ? s.pet.outfits.filter(o => o && o.id) : [];
  s.games = { ...base.games, ...(raw.games || {}) };
  s.games.story = (s.games.story && typeof s.games.story === 'object') ? s.games.story : {};
  s.games.chainRecent = Array.isArray(s.games.chainRecent) ? s.games.chainRecent : [];
  s.terms = { ...base.terms, ...(raw.terms || {}) };
  s.terms.mastered = (s.terms.mastered && typeof s.terms.mastered === 'object') ? s.terms.mastered : {};
  s.mindmaps = { ...base.mindmaps, ...(raw.mindmaps || {}) };
  s.mindmaps.notes = (s.mindmaps.notes && typeof s.mindmaps.notes === 'object') ? s.mindmaps.notes : {};
  s.activity = (raw.activity && typeof raw.activity === 'object') ? raw.activity : {};
  if (!s.profile.nickname && nickname) s.profile.nickname = nickname;
  if (s.activeQuiz && (!Array.isArray(s.activeQuiz.ids) || !s.activeQuiz.ids.length)) s.activeQuiz = null;
  return s;
}

// 宠物经验与升级（返回是否升级；升级奖励 2 份星粮）
function grantPetExp(pet, exp) {
  pet.exp = Math.max(0, Number(pet.exp) || 0) + exp;
  let leveledUp = false, times = 0;
  let guard = 0;
  while (pet.exp >= expForLevel(pet.level) && guard++ < 200) {
    pet.exp -= expForLevel(pet.level);
    pet.level += 1; leveledUp = true; times += 1;
  }
  if (leveledUp) pet.food = (Number(pet.food) || 0) + 2 * times;
  return { leveledUp, times, newLevel: pet.level };
}
function addActivity(s, n = 1) {
  const k = todayKey();
  s.activity[k] = Math.max(0, Number(s.activity[k]) || 0) + n;
  return k;
}

function readLocal(id) {
  return loadLocalRecord(id).state;
}

/* ---------- 本地备份与离线登录凭据 ---------- */
function backupStamp() {
  return new Date().toISOString().replace(/[:.]/g, '-');
}
/** 把迁移前/损坏的原始数据备份到 localStorage；每人保留最近 BACKUPS_PER_USER 份。失败不影响主流程。 */
function writeLocalBackup(userId, raw, { reason = 'migrate', fromVersion = 0 } = {}) {
  if (!userId) return null;
  const savedAt = nowIso();
  const key = STATE_BACKUP_PREFIX + userId + ':' + backupStamp() + ':v' + fromVersion + ':' + reason;
  const payload = { savedAt, reason, fromVersion, state: raw };
  try {
    localStorage.setItem(key, typeof raw === 'string' ? JSON.stringify({ ...payload, raw, corrupt: true }) : JSON.stringify(payload));
  } catch (e) {
    console.warn('[备份] 本地备份失败（可能是浏览器存储已满），原始数据未被修改', e);
    return null;
  }
  try {
    const mine = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith(STATE_BACKUP_PREFIX + userId + ':')) mine.push(k);
    }
    mine.sort();
    while (mine.length > BACKUPS_PER_USER) {
      const oldest = mine.shift();
      try { localStorage.removeItem(oldest); } catch (e) { /* noop */ }
    }
  } catch (e) { /* noop */ }
  return key;
}

/**
 * 读取本机状态：解析 → 损坏检测/备份 → 版本迁移 → 备份原始数据 → 写回迁移结果 → 合并默认字段。
 * 绝不静默丢弃旧记录：数据无法解析时先备份原文，再返回 null 让账号从服务端/空档案恢复。
 */
export function loadLocalRecord(id) {
  let text = null;
  try { text = localStorage.getItem(STATE_PREFIX + id); } catch (e) { return { state: null, corrupt: false }; }
  if (text == null) return { state: null, corrupt: false };
  let parsed = null;
  let parseOk = true;
  try { parsed = JSON.parse(text); } catch (e) { parseOk = false; }
  if (!parseOk || !parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    writeLocalBackup(id, text, { reason: 'corrupt', fromVersion: 0 });
    console.warn('[迁移] 本机记录无法解析，原文已备份，未覆盖任何可用数据');
    return { state: null, corrupt: true, backupReason: 'corrupt' };
  }
  const res = migrateState(parsed);
  if (res.invalid) {
    writeLocalBackup(id, parsed, { reason: 'invalid', fromVersion: res.from || 0 });
    return { state: null, invalid: true, corrupt: true };
  }
  if (res.needsBackup) {
    writeLocalBackup(id, parsed, { reason: res.future ? 'future' : 'migrate', fromVersion: res.from });
    if (!res.future) {
      try { localStorage.setItem(STATE_PREFIX + id, JSON.stringify(res.state)); } catch (e) { console.warn('写回迁移后的本地数据失败', e); }
    }
  }
  return {
    state: hydrateState(res.state),
    migrated: !!res.migrated,
    from: res.from,
    to: res.to,
    future: !!res.future,
    corrupt: false,
    needsBackup: !!res.needsBackup,
  };
}

/** 迁移前备份的原始记录（按时间从新到旧），用于个人中心展示与测试。 */
export function listLocalBackups(userId) {
  const out = [];
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (!k || !k.startsWith(STATE_BACKUP_PREFIX + userId + ':')) continue;
      let data = null;
      try { data = JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { data = null; }
      out.push({ key: k, savedAt: (data && data.savedAt) || null, reason: (data && data.reason) || 'migrate', fromVersion: data ? data.fromVersion : null });
    }
  } catch (e) { /* noop */ }
  return out.sort((a, b) => String(b.savedAt || '').localeCompare(String(a.savedAt || '')));
}

function isNetworkError(e) {
  if (!e) return false;
  if (e.status === 0 || e.code === 'NETWORK' || e.code === 'TIMEOUT') return true;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return true;
  return /Failed to fetch|NetworkError|Load failed|network|timeout|abort/i.test(String(e.message || ''));
}

/** 离线登录校验值：只保存不可逆摘要，绝不保存明文密码；仅用于本机离线解锁上次在线登录过的账号。 */
async function offlineVerifier(username, password) {
  const text = 'yaowan349-offline|' + String(username || '').trim().toLowerCase() + '|' + String(password || '');
  try {
    if (typeof crypto !== 'undefined' && crypto.subtle && typeof TextEncoder !== 'undefined' && (typeof isSecureContext === 'undefined' || isSecureContext)) {
      const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
      return 'sha256:' + Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('');
    }
  } catch (e) { /* 使用下方兜底摘要 */ }
  let h1 = 0x811c9dc5, h2 = 0x9e3779b9;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 16777619) >>> 0;
    h2 = Math.imul(h2 ^ (c + i), 2654435761) >>> 0;
  }
  return 'fnv:' + h1.toString(16) + h2.toString(16);
}
function voucherKey(username) { return OFFLINE_VOUCHER_PREFIX + String(username || '').trim().toLowerCase(); }
function readVoucher(username) {
  try { return safeJsonParse(localStorage.getItem(voucherKey(username)), null); } catch (e) { return null; }
}
function removeVoucher(username) {
  try { localStorage.removeItem(voucherKey(username)); } catch (e) { /* noop */ }
}

class Store extends EventTarget {
  constructor() {
    super();
    this.auth = { user: null, guest: false };
    this.state = null;
    this.bank = { meta: null, questions: [], terms: [] };
    this.questionMap = new Map();
    this.termMap = new Map();
    this.mindmaps = [];
    this.mindmapMap = new Map();
    this.stories = [];
    this.storyMeta = {};
    this.words = [];
    this.wordMap = new Map();
    this.dataLoaded = false;
    this.syncState = 'idle';
    this.syncMessage = '';
    this.fatalError = null;
    this.authError = '';
    this.startupNotice = '';
    this.lastSyncedAt = null;
    this.lastUser = safeJsonParse(localStorage.getItem(LAST_USER_KEY), null);
    this.dailyCache = new Map();
    this._timer = null;
    this._pushing = false;
    this._pending = false;
    this._unsynced = false;
    this._offlineAuth = false; // 当前离线打开的账号：读取本机档案，联网后重新校验并同步
    this._futureState = false; // 数据来自更新版本的程序：只读保留，不向服务器回写降级
    this._reconnecting = false;
    window.addEventListener('online', () => { this._reconnectOrSync(); });
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') this.persistLocalNow();
      else if (document.visibilityState === 'visible') this._reconnectOrSync();
    });
  }

  /* ---------- 离线打开与联网重连 ---------- */
  async _reconnectOrSync() {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
    if (this._offlineAuth) { await this._reconnect(); return; }
    if (this._unsynced && this.isAuthed) this._scheduleRemote(200);
  }
  async _reconnect() {
    if (!this._offlineAuth || this._reconnecting) return;
    this._reconnecting = true;
    try {
      const token = getToken();
      if (!token) {
        // 离线登录时没有可用令牌：联网后需要重新登录才能校验身份并同步；本机记录原样保留
        this._handleUnauthorized('已恢复联网，请重新登录以同步离线期间的学习记录（本机记录已保留）');
        return;
      }
      let me;
      try { me = await api.me(); }
      catch (e) {
        if (e.status === 401 || e.status === 403) {
          this._handleUnauthorized('登录已过期，请重新登录以同步离线期间的学习记录（本机记录已保留）');
        } else {
          this._unsynced = true;
          this._setSync((typeof navigator !== 'undefined' && navigator.onLine === false) ? 'offline' : 'error', e.message || '暂时无法连接服务器');
        }
        return;
      }
      if (!this._offlineAuth) return;
      this._offlineAuth = false;
      // 复用 _finishAuth：比较本机与服务端时间，离线期间的较新记录会优先保留并推送
      this._finishAuth(me.user, me.state, token, { silent: true });
      if (this.startupNotice && this.startupNotice.startsWith('当前处于离线状态')) this.startupNotice = '';
      this._emit('userchange');
    } finally {
      this._reconnecting = false;
    }
  }


  /* ---------- 事件 ---------- */
  _emit(type, detail = {}) { this.dispatchEvent(new CustomEvent(type, { detail })); }
  _setSync(state, message = '') {
    if (this.syncState === state && this.syncMessage === message) return;
    this.syncState = state; this.syncMessage = message;
    this._emit('sync', { state, message });
  }

  get isAuthed() { return !!(this.auth.user && !this.auth.guest); }
  get currentUser() { return this.auth.user; }

  /* ---------- 启动与数据加载 ---------- */
  async init() {
    try {
      const [qRes, mRes, sRes, wRes] = await Promise.all([
        api.getQuestions(), api.getMindmaps(), api.getStories(), api.getWords(),
      ]);
      const meta = qRes.meta || {};
      const questions = Array.isArray(qRes.questions) ? qRes.questions : (Array.isArray(qRes.items) ? qRes.items : []);
      const terms = Array.isArray(qRes.terms) ? qRes.terms : [];
      this.bank = { meta, questions, terms };
      this.questionMap = new Map(questions.map(q => [q.id, q]));
      this.termMap = new Map(terms.map(t => [t.id, t]));
      const maps = Array.isArray(mRes) ? mRes : (mRes.maps || []);
      this.mindmaps = maps;
      this.mindmapMap = new Map(maps.map(m => [m.id, m]));
      this.stories = Array.isArray(sRes) ? sRes : (sRes.stories || []);
      this.storyMeta = (!Array.isArray(sRes) && sRes.meta) ? sRes.meta : {};
      const words = Array.isArray(wRes) ? wRes : (wRes.words || []);
      this.words = words;
      this.wordMap = new Map(words.map(w => [String(w.word).toLowerCase(), w]));
      this.dataLoaded = true;
    } catch (e) {
      this.fatalError = e.message || '学习数据加载失败';
      throw e;
    }
    await this._restoreSession();
    return this;
  }

  async _restoreSession() {
    const token = getToken();
    if (token) {
      try {
        const me = await api.me();
        this._offlineAuth = false;
        this._finishAuth(me.user, me.state, token, { silent: true });
        return;
      } catch (e) {
        if (e.status === 401 || e.status === 403) {
          setToken(null);
        } else if (isNetworkError(e) || (typeof navigator !== 'undefined' && navigator.onLine === false)) {
          // 离线/弱网打开已安装的应用：用上次登录的账号直接打开本机档案，联网后自动校验并同步
          if (this._restoreOfflineSession()) return;
          this.startupNotice = '暂时无法连接服务器验证登录，本机记录仍会保留；联网后请重新登录。';
        } else {
          this.startupNotice = '暂时无法连接服务器验证登录，本机记录仍会保留；联网后请重新登录。';
        }
      }
    }
    let guestActive = false;
    try { guestActive = localStorage.getItem(GUEST_FLAG) === '1'; } catch (e) {}
    if (guestActive) this._enterGuestInternal(true);
  }

  /* ---------- 认证 ---------- */
  async _rememberOfflineVoucher(username, password, user) {
    try {
      const verifier = await offlineVerifier(username, password);
      const rec = { username: user.username, userId: user.id, nickname: user.nickname || '', verifier, savedAt: nowIso() };
      localStorage.setItem(voucherKey(username), JSON.stringify(rec));
    } catch (e) { console.warn('保存离线登录凭据失败', e); }
  }
  /** 离线/弱网时用上次在线登录过的账号打开本机档案；只有本机存在离线凭据摘要和档案才会成功。 */
  async _offlineLogin(username, password, error) {
    if (!isNetworkError(error)) return null;
    const voucher = readVoucher(username);
    const rec = (voucher && voucher.userId) ? loadLocalRecord(voucher.userId) : { state: null };
    if (!voucher || !rec.state) return null;
    const check = await offlineVerifier(username, password);
    if (check !== voucher.verifier) {
      const err = new Error('当前离线，且本机保存的离线密码校验未通过。请联网后登录，或输入该账号上次登录时使用的密码。');
      err.status = 0; err.code = 'OFFLINE_AUTH';
      throw err;
    }
    const sameAsLast = !!(this.lastUser && this.lastUser.id === voucher.userId);
    if (!sameAsLast && getToken()) setToken(null);
    const user = { id: voucher.userId, username: voucher.username || String(username).trim(), nickname: rec.state.profile.nickname || voucher.nickname || String(username).trim() };
    this.auth = { user, guest: false };
    this.lastUser = { id: user.id, username: user.username, nickname: user.nickname };
    try { localStorage.setItem(LAST_USER_KEY, JSON.stringify(this.lastUser)); } catch (e) {}
    try { localStorage.removeItem(GUEST_FLAG); } catch (e) {}
    this.state = rec.state;
    this._futureState = !!rec.future;
    this._offlineAuth = true;
    this.authError = '';
    clearTimeout(this._timer); this._timer = null;
    this._pending = false;
    this._unsynced = true;
    this._setSync('offline', '离线中 · 联网后自动同步');
    this.startupNotice = '当前处于离线状态，已用本机离线凭据打开「' + user.username + '」的学习档案；联网后会自动校验登录并同步。';
    this._emit('authchange');
    return user;
  }
  _restoreOfflineSession() {
    const last = this.lastUser;
    if (!last || !last.id) return false;
    const rec = loadLocalRecord(last.id);
    if (!rec.state) return false;
    const user = { id: last.id, username: last.username, nickname: rec.state.profile.nickname || last.nickname || last.username };
    this.auth = { user, guest: false };
    this.state = rec.state;
    this._futureState = !!rec.future;
    this._offlineAuth = true;
    this._unsynced = true;
    this._setSync('offline', '离线中 · 联网后自动同步');
    this.startupNotice = '当前处于离线状态，已打开上次的学习档案；联网后会自动校验登录并同步。';
    return true;
  }
  async login(username, password) {
    try {
      const r = await api.login({ username, password });
      this._offlineAuth = false;
      await this._rememberOfflineVoucher(username, password, r.user);
      this._finishAuth(r.user, r.state, r.token);
      return r.user;
    } catch (e) {
      const offlineUser = await this._offlineLogin(username, password, e);
      if (offlineUser) return offlineUser;
      throw e;
    }
  }
  async register({ username, password, nickname }) {
    const r = await api.register({ username, password, nickname });
    setToken(r.token);
    try { localStorage.removeItem(GUEST_FLAG); } catch (e) {}
    this._offlineAuth = false;
    this._futureState = false;
    this.auth = { user: r.user, guest: false };
    this.lastUser = { id: r.user.id, username: r.user.username, nickname: r.user.nickname };
    try { localStorage.setItem(LAST_USER_KEY, JSON.stringify(this.lastUser)); } catch (e) {}
    if (password) await this._rememberOfflineVoucher(username, password, r.user);
    this.state = defaultState(r.user.nickname);
    this._persistLocal();
    this.authError = '';
    this._unsynced = true;
    this._setSync('saving');
    this._scheduleRemote(120);
    this._emit('authchange');
    return r.user;
  }
  _finishAuth(user, serverState, token, { silent = false } = {}) {
    setToken(token || '');
    try { localStorage.removeItem(GUEST_FLAG); } catch (e) {}
    this.auth = { user, guest: false };
    this.lastUser = { id: user.id, username: user.username, nickname: user.nickname };
    try { localStorage.setItem(LAST_USER_KEY, JSON.stringify(this.lastUser)); } catch (e) {}
    this._offlineAuth = false;

    // 1) 本机记录：读取时自动完成迁移与迁移前备份
    const localRec = loadLocalRecord(user.id);
    const local = localRec.state;

    // 2) 服务端记录：先迁移（旧版服务器数据/旧备份导入），迁移前原文备份到本机；不改动服务器返回对象
    let srv = serverState;
    let srvFuture = false, srvMigrated = false;
    if (serverState && typeof serverState === 'object' && !Array.isArray(serverState)) {
      const m = migrateState(serverState);
      if (!m.invalid) {
        srvFuture = !!m.future; srvMigrated = !!m.migrated;
        if (m.needsBackup) writeLocalBackup(user.id, serverState, { reason: srvFuture ? 'future' : 'server-migrate', fromVersion: m.from });
        srv = m.state;
      }
    }

    // 3) 合并策略：本机与服务端谁更新用谁；版本迁移不算“新数据”，但迁移后的记录会回写服务器
    let chosen, push = false, chosenFuture = false, notice = '';
    if (srv && stateTime(srv) > stateTime(local)) {
      chosen = hydrateState(srv, user.nickname);
      chosenFuture = srvFuture;
      push = srvMigrated && !srvFuture;
      this._persistLocal(chosen);
    } else if (local) {
      chosen = local;
      if (!chosen.profile.nickname) chosen.profile.nickname = user.nickname;
      chosenFuture = !!localRec.future;
      push = !srv || stateTime(chosen) > stateTime(srv) || localRec.migrated;
      if (localRec.migrated) notice = '已把本机旧版学习记录自动升级到 v' + CURRENT_STATE_VERSION + '，原数据已自动备份，学习进度、错题和宠物全部保留。';
    } else {
      chosen = hydrateState(srv, user.nickname);
      chosenFuture = srvFuture;
      push = !srv || srvMigrated;
    }
    if (srvMigrated && !notice) notice = '已把账号里的旧版学习记录自动升级到 v' + CURRENT_STATE_VERSION + '，原数据已备份，学习进度全部保留。';
    if (chosenFuture) {
      notice = '这个账号的数据来自更新版本的程序，当前版本已按只读方式打开，不会覆盖你的记录；请刷新页面或更新到最新版后再继续同步。';
    }

    this.state = chosen;
    this._futureState = chosenFuture;
    this.authError = '';
    clearTimeout(this._timer); this._timer = null;
    this._pending = false;
    if (push && !chosenFuture) {
      this._unsynced = true;
      this._setSync('saving');
      this._persistLocal();
      this._scheduleRemote(150);
    } else if (chosenFuture) {
      this._unsynced = false;
      this._setSync('saved');
      this.lastSyncedAt = stateTime(chosen) ? chosen.updatedAt : nowIso();
    } else {
      this._unsynced = false;
      this._setSync('saved');
      this.lastSyncedAt = stateTime(chosen) ? chosen.updatedAt : nowIso();
    }
    if (notice) {
      this.startupNotice = notice;
      this._emit('notice', { message: notice });
    }
    if (!silent) this._emit('authchange');
  }
  enterGuest() {
    this._enterGuestInternal(false);
  }
  _enterGuestInternal(silent) {
    try { localStorage.setItem(GUEST_FLAG, '1'); } catch (e) {}
    const rec = loadLocalRecord(GUEST_ID);
    let st = rec.state;
    if (!st) { st = defaultState('游客'); st.profile.nickname = '游客'; }
    this.auth = { user: { id: GUEST_ID, username: 'guest', nickname: st.profile.nickname || '游客', isGuest: true }, guest: true };
    this.state = st;
    this._offlineAuth = false;
    this._futureState = !!rec.future;
    this._unsynced = false;
    this._setSync('local');
    this._persistLocal();
    if (rec.migrated) {
      const notice = '已把本机旧版游客记录自动升级到 v' + CURRENT_STATE_VERSION + '，原数据已备份，学习进度全部保留。';
      this.startupNotice = notice;
      if (!silent) this._emit('notice', { message: notice });
    }
    if (!silent) this._emit('authchange');
  }
  async logout() {
    if (this.isAuthed) {
      clearTimeout(this._timer); this._timer = null;
      if (this._pushing) {
        await new Promise(res => {
          const started = Date.now();
          const t = setInterval(() => { if (!this._pushing || Date.now() - started > 4000) { clearInterval(t); res(); } }, 60);
        });
      } else if (this._unsynced) {
        await this._pushRemote();
      }
    }
    this.persistLocalNow();
    clearTimeout(this._timer); this._timer = null;
    setToken(null);
    try { localStorage.removeItem(GUEST_FLAG); } catch (e) {}
    this.auth = { user: null, guest: false };
    this.state = null;
    this._pending = false; this._unsynced = false;
    this._offlineAuth = false; this._futureState = false;
    this._setSync('idle');
    this._emit('authchange');
  }
  _handleUnauthorized(message) {
    clearTimeout(this._timer); this._timer = null;
    setToken(null);
    this.auth = { user: null, guest: false };
    this.state = null;
    this._unsynced = false;
    this._offlineAuth = false;
    this.authError = message || '登录已过期，请重新登录';
    this._setSync('idle');
    this._emit('authchange');
  }

  /* ---------- 本地与云端持久化 ---------- */
  _localKey() {
    const id = this.auth.guest ? GUEST_ID : (this.auth.user ? this.auth.user.id : null);
    return id ? STATE_PREFIX + id : null;
  }
  persistLocalNow() {
    if (!this.state) return;
    const key = this._localKey(); if (!key) return;
    try { localStorage.setItem(key, JSON.stringify(this.state)); }
    catch (e) { console.warn('本地保存失败', e); }
  }
  _persistLocal(state = this.state) {
    if (!state) return;
    const key = this._localKey(); if (!key) return;
    try { localStorage.setItem(key, JSON.stringify(state)); }
    catch (e) { console.warn('本地保存失败', e); }
    // 同时记下该用户数据存在本地，登录页可提示
  }
  hasLocalData(userId) { try { return !!localStorage.getItem(STATE_PREFIX + userId); } catch (e) { return userId === GUEST_ID ? !!(this.auth.guest && this.state) : false; } }
  _isOffline() {
    return this._offlineAuth || (typeof navigator !== 'undefined' && navigator.onLine === false);
  }
  _scheduleRemote(delay = 700) {
    if (!this.isAuthed) return;
    if (this._futureState) return;
    if (this._isOffline()) {
      this._unsynced = true;
      this._setSync('offline', '离线中 · 联网后自动同步');
      return;
    }
    clearTimeout(this._timer);
    this._timer = setTimeout(() => {
      this._timer = null;
      if (this._offlineAuth) { this._reconnectOrSync(); return; }
      this._pushRemote();
    }, delay);
  }
  async _pushRemote() {
    if (!this.isAuthed || !this.state) return;
    if (this._futureState) return;
    if (this._isOffline()) {
      this._unsynced = true;
      this._setSync('offline', '离线中 · 联网后自动同步');
      return;
    }
    if (this._pushing) { this._pending = true; return; }
    this._pushing = true; this._pending = false;
    this._setSync('saving');
    const snapshot = JSON.stringify(this.state);
    let ok = false;
    try {
      const r = await api.putState(JSON.parse(snapshot));
      if (!this.isAuthed || !this.state) return;
      ok = true;
      this.lastSyncedAt = (r && r.updatedAt) || nowIso();
      if (r && r.user && this.auth.user) {
        if (r.user.nickname) { this.auth.user.nickname = r.user.nickname; if (this.state) this.state.profile.nickname = r.user.nickname; }
      }
      if (JSON.stringify(this.state) === snapshot) {
        this._unsynced = false;
        this._setSync('saved');
      } else {
        this._pending = true;
      }
    } catch (e) {
      if (e.status === 401) {
        this._handleUnauthorized('登录已过期，请重新登录（本地记录仍保留）');
      } else {
        this._unsynced = true;
        this._setSync((typeof navigator !== 'undefined' && navigator.onLine === false) ? 'offline' : 'error', e.message || '保存失败');
      }
    } finally {
      this._pushing = false;
    }
    if (ok && this._pending && this.isAuthed) {
      this._pending = false;
      await this._pushRemote();
    }
  }
  async flush() {
    if (!this.isAuthed) return;
    clearTimeout(this._timer); this._timer = null;
    if (this._pushing) { this._pending = true; return; }
    if (this._unsynced) await this._pushRemote();
  }
  retrySync() {
    if (!this.isAuthed) return;
    if (this._futureState) return;
    if (this._offlineAuth) { this._setSync('offline', '正在尝试重新连接…'); this._reconnect(); return; }
    this._unsynced = true;
    this._scheduleRemote(0);
  }

  /* ---------- 状态更新 ---------- */
  update(mutator, { immediate = false, silent = false } = {}) {
    if (!this.state) return null;
    const ret = typeof mutator === 'function' ? mutator(this.state) : null;
    if (ret === false) return this.state;
    // updatedAt 保持严格递增：即使本机/另一台设备的时钟偏快，也不会让刚做的离线修改在重连时被旧状态覆盖
    const nowMs = Date.parse(nowIso());
    const prevMs = stateTime(this.state);
    this.state.updatedAt = prevMs && prevMs >= nowMs ? new Date(prevMs + 1).toISOString() : new Date(nowMs).toISOString();
    this._persistLocal();
    if (this.isAuthed) {
      this._unsynced = true;
      if (this._futureState) {
        // 数据来自更新版本：只更新本机，不回写服务器，避免旧程序把新字段裁掉
        this._setSync('saved');
      } else if (this._isOffline()) {
        this._setSync('offline', '离线中 · 联网后自动同步');
      } else {
        this._setSync('saving');
        this._scheduleRemote(immediate ? 0 : 700);
      }
    }
    if (!silent) this._emit('statechange');
    return this.state;
  }

  /* ---------- 学习统计 ---------- */
  getStreak() {
    if (!this.state) return 0;
    const act = this.state.activity || {};
    let cursor = todayKey();
    if (!(Number(act[cursor]) > 0)) {
      cursor = addDays(cursor, -1);
      if (!(Number(act[cursor]) > 0)) return 0;
    }
    let streak = 0;
    while (Number(act[cursor]) > 0) { streak++; cursor = addDays(cursor, -1); }
    return streak;
  }
  getWeekActivity() {
    const act = (this.state && this.state.activity) || {};
    const today = todayKey();
    const labels = ['日', '一', '二', '三', '四', '五', '六'];
    const out = [];
    for (let i = 6; i >= 0; i--) {
      const key = addDays(today, -i);
      const d = new Date(key.replace(/-/g, '/'));
      out.push({ date: key, count: Number(act[key]) || 0, label: '周' + labels[d.getDay()], today: key === today });
    }
    return out;
  }
  getOverallStats() {
    const s = this.state;
    const base = { total: this.bank.questions.length, answered: 0, correct: 0, accuracy: 0, wrongbook: 0, favorites: 0, streak: 0, today: 0, termsMastered: 0, termsTotal: this.bank.terms.length, storiesDone: 0, studyDays: 0, totalActions: 0 };
    if (!s) return base;
    const answers = s.progress.answers || {};
    const ids = Object.keys(answers).filter(id => this.questionMap.has(id));
    base.answered = ids.length;
    base.correct = ids.filter(id => answers[id].lastResult === 'right').length;
    base.accuracy = pct(base.correct, ids.length);
    base.wrongbook = Object.keys(s.wrongbook || {}).filter(id => this.questionMap.has(id)).length;
    base.favorites = Object.keys(s.favorites || {}).filter(id => this.questionMap.has(id)).length;
    base.streak = this.getStreak();
    base.today = Number(s.activity && s.activity[todayKey()]) || 0;
    base.termsMastered = Object.keys(s.terms.mastered || {}).filter(id => this.termMap.has(id)).length;
    base.storiesDone = Object.keys(s.games.story || {}).filter(id => (s.games.story[id] || {}).completed).length;
    const act = s.activity || {};
    base.studyDays = Object.keys(act).filter(k => Number(act[k]) > 0).length;
    base.totalActions = Object.values(act).reduce((a, b) => a + (Number(b) || 0), 0);
    return base;
  }
  getSubjectStats(subject) {
    const s = this.state;
    const all = this.bank.questions.filter(q => q.subject === subject);
    const out = { subject, total: all.length, answered: 0, correct: 0, wrong: 0, accuracy: 0, coverage: 0, byType: {} };
    if (!s) return out;
    const answers = s.progress.answers || {};
    for (const q of all) {
      const b = out.byType[q.type] || (out.byType[q.type] = { total: 0, answered: 0, correct: 0 });
      b.total++;
      const rec = answers[q.id];
      if (rec) { out.answered++; b.answered++; if (rec.lastResult === 'right') { out.correct++; b.correct++; } }
    }
    out.wrong = all.filter(q => (s.wrongbook || {})[q.id]).length;
    out.accuracy = pct(out.correct, out.answered);
    out.coverage = pct(out.answered, out.total);
    return out;
  }

  /* ---------- 答题 ---------- */
  recordAnswer(q, result) {
    const reward = { food: 0, exp: 0, leveledUp: false, newLevel: 1 };
    this.update(s => {
      const now = nowIso();
      const rec = s.progress.answers[q.id] || { attempts: 0, rightCount: 0, wrongCount: 0, partialCount: 0 };
      rec.attempts = (rec.attempts || 0) + 1;
      if (result === 'right') rec.rightCount = (rec.rightCount || 0) + 1;
      else if (result === 'partial') rec.partialCount = (rec.partialCount || 0) + 1;
      else rec.wrongCount = (rec.wrongCount || 0) + 1;
      rec.lastResult = result; rec.lastAt = now; rec.subject = q.subject; rec.type = q.type;
      s.progress.answers[q.id] = rec;
      if (result === 'right') delete s.wrongbook[q.id];
      else s.wrongbook[q.id] = { at: now, subject: q.subject, type: q.type };
      const food = 1 + (result === 'right' ? 1 : 0);
      s.pet.food = (Number(s.pet.food) || 0) + food;
      reward.food = food;
      const exp = result === 'right' ? 3 : (result === 'partial' ? 2 : 1);
      const lv = grantPetExp(s.pet, exp);
      reward.exp = exp; reward.leveledUp = lv.leveledUp; reward.newLevel = lv.newLevel;
      if (lv.leveledUp) reward.food += 2 * lv.times;
      addActivity(s, 1);
    });
    return reward;
  }
  resetProgressData() {
    this.update(s => {
      s.progress = { answers: {}, sessions: [] };
      s.wrongbook = {}; s.favorites = {};
      s.activeQuiz = null; s.terms = { mastered: {} };
      s.games = { chainBest: 0, chainGames: 0, chainRecent: [], story: {}, storyLastId: null };
      s.activity = {}; s.daily = { read: {}, history: [], bookmarked: {} };
    }, { immediate: true });
  }
  toggleFavorite(qid) {
    let on = false;
    this.update(s => {
      if (s.favorites[qid]) { delete s.favorites[qid]; on = false; }
      else { s.favorites[qid] = { at: nowIso() }; on = true; }
    });
    return on;
  }
  saveSession(session) {
    // session: {subject, mode, total, right, wrong, partial, durationSec, at}
    this.update(s => {
      s.progress.sessions.unshift({ ...session, at: nowIso() });
      s.progress.sessions = s.progress.sessions.slice(0, SESSION_LIMIT);
    });
  }

  /* ---------- 名词解释速记 ---------- */
  setTermMastered(termId, known) {
    let changed = false, reward = {};
    this.update(s => {
      if (known) {
        if (s.terms.mastered[termId]) { changed = false; return false; }
        s.terms.mastered[termId] = nowIso();
        s.pet.food = (Number(s.pet.food) || 0) + 1;
        const lv = grantPetExp(s.pet, 2);
        reward = { food: 1 + (lv.leveledUp ? 2 * lv.times : 0), exp: 2, leveledUp: lv.leveledUp, newLevel: lv.newLevel };
        addActivity(s, 1);
        changed = true;
      } else if (s.terms.mastered[termId]) {
        delete s.terms.mastered[termId]; changed = true;
      } else { return false; }
    });
    return { changed, reward };
  }

  /* ---------- 每日速递 ---------- */
  async fetchDaily(date, { force = false } = {}) {
    if (!date) date = todayKey();
    if (!force && this.dailyCache.has(date)) return this.dailyCache.get(date);
    const data = await api.getDaily(date);
    this.dailyCache.set(date, data);
    return data;
  }
  markDailyRead(date, itemId, total = 5) {
    let isNew = false;
    this.update(s => {
      const list = s.daily.read[date] || (s.daily.read[date] = []);
      if (list.includes(itemId)) { isNew = false; return false; }
      list.push(itemId); isNew = true;
      if (list.length >= total && !s.daily.history.includes(date)) s.daily.history.unshift(date);
      addActivity(s, 1);
    });
    return isNew;
  }
  toggleDailyBookmark(date, itemId) {
    let on = false;
    this.update(s => {
      const list = s.daily.bookmarked[date] || (s.daily.bookmarked[date] = []);
      const i = list.indexOf(itemId);
      if (i >= 0) { list.splice(i, 1); on = false; } else { list.push(itemId); on = true; }
    });
    return on;
  }

  /* ---------- 小游戏 ---------- */
  finishStory(storyId, correct, total) {
    const reward = { food: 0, exp: 0, leveledUp: false, newLevel: 1 };
    this.update(s => {
      const prev = s.games.story[storyId];
      s.games.story[storyId] = { completed: true, correct, total, lastAt: nowIso(), times: ((prev && prev.times) || 0) + 1 };
      s.games.storyLastId = storyId;
      s.pet.food = (Number(s.pet.food) || 0) + 1;
      reward.food = 1;
      const exp = 2 + (total > 0 && correct === total ? 2 : 0);
      const lv = grantPetExp(s.pet, exp);
      reward.exp = exp; reward.leveledUp = lv.leveledUp; reward.newLevel = lv.newLevel;
      if (lv.leveledUp) reward.food += 2 * lv.times;
      addActivity(s, 1);
    });
    return reward;
  }
  finishChain(score) {
    let isBest = false;
    this.update(s => {
      if (score > (s.games.chainBest || 0)) { s.games.chainBest = score; isBest = true; }
      s.games.chainGames = (s.games.chainGames || 0) + 1;
      s.games.chainRecent.unshift({ score, at: nowIso() });
      s.games.chainRecent = s.games.chainRecent.slice(0, 8);
      addActivity(s, Math.max(1, Math.ceil(score / 3)));
    });
    return { isBest, best: this.state.games.chainBest };
  }

  /* ---------- 宠物 ---------- */
  feedPet() {
    if (!this.state) return { ok: false, reason: 'no-state' };
    if ((this.state.pet.food || 0) <= 0) return { ok: false, reason: 'no-food' };
    let result = { ok: true, leveledUp: false, newLevel: 1, expGained: PET_FEED_EXP };
    this.update(s => {
      s.pet.food = (Number(s.pet.food) || 0) - 1;
      s.pet.totalFed = (Number(s.pet.totalFed) || 0) + 1;
      s.pet.lastFedAt = nowIso();
      const lv = grantPetExp(s.pet, PET_FEED_EXP);
      result.leveledUp = lv.leveledUp; result.newLevel = lv.newLevel;
    });
    return result;
  }
  selectPet(type) {
    if (!PET_META[type]) return;
    this.update(s => {
      if (s.pet.type === type) return false;
      s.pet.type = type; s.pet.name = PET_META[type].defaultName; s.pet.accessory = 'none';
      const match = s.pet.outfits.filter(o => o.pet === type).sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
      s.pet.activeOutfit = match.length ? match[0].id : null;
    });
  }
  renamePet(name) {
    const n = String(name || '').trim().slice(0, 10);
    if (!n) return false;
    this.update(s => { s.pet.name = n; });
    return true;
  }
  setAccessory(id) {
    this.update(s => { s.pet.accessory = id || 'none'; });
  }
  addOutfit(outfit) {
    let kept = true;
    this.update(s => {
      if (s.pet.outfits.some(o => o.id === outfit.id && o.engine !== 'pixel-workshop' && outfit.engine !== 'pixel-workshop')) { kept = true; }
      // 本地像素工坊的装扮每次提示词可能相同，id 带上时间戳；模型装扮用服务端缓存 id 去重
      const existing = s.pet.outfits.findIndex(o => o.id === outfit.id);
      if (existing >= 0) s.pet.outfits[existing] = outfit;
      else s.pet.outfits.unshift(outfit);
      while (s.pet.outfits.length > 12) s.pet.outfits.pop();
      s.pet.activeOutfit = outfit.id;
    });
    return kept;
  }
  removeOutfit(id) {
    this.update(s => {
      s.pet.outfits = s.pet.outfits.filter(o => o.id !== id);
      if (s.pet.activeOutfit === id) s.pet.activeOutfit = null;
    });
  }
  setActiveOutfit(id) {
    this.update(s => { s.pet.activeOutfit = s.pet.activeOutfit === id ? null : id; });
  }
  getActiveOutfit() {
    const s = this.state; if (!s) return null;
    const o = s.pet.outfits.find(x => x.id === s.pet.activeOutfit);
    return (o && o.pet === s.pet.type) ? o : null;
  }

  /* ---------- 个人资料 ---------- */
  async rename(nickname) {
    const n = String(nickname || '').trim();
    if (n.length < 1 || n.length > 16) throw new Error('昵称需为 1–16 个字符');
    this.update(s => { s.profile.nickname = n; });
    if (this.auth.user) {
      this.auth.user.nickname = n;
      this._emit('userchange');
      if (this.isAuthed) { try { await api.patchProfile({ nickname: n }); } catch (e) { /* 状态同步时会再次带上昵称 */ } }
    }
    return n;
  }
  completeOnboarding(payload) {
    this.update(s => {
      s.onboarded = true;
      if (payload.focusSubject) s.profile.focusSubject = payload.focusSubject;
      if (typeof payload.goal === 'string') s.profile.goal = payload.goal.slice(0, 60);
      if (payload.petType && PET_META[payload.petType]) {
        s.pet.type = payload.petType; s.pet.name = PET_META[payload.petType].defaultName;
      }
      if (payload.theme) s.settings.theme = payload.theme;
      if (payload.font) s.settings.font = payload.font;
    }, { immediate: true });
  }
}

export const store = new Store();
export { GUEST_ID };
