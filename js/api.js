// 与 Node 后端通信的 API 客户端
// 免费网页版（静态托管）没有 Node 后端：检测到 window.__YAOWAN_STATIC__ 时，
// 所有 /api/* 请求交给浏览器内的 static-api.js 处理，数据只保存在当前浏览器。
export const TOKEN_KEY = 'yaowan349:token';
export const STATIC_MODE = typeof window !== 'undefined' && !!window.__YAOWAN_STATIC__;

export class ApiError extends Error {
  constructor(message, status = 0, code = 'ERROR', data = null) {
    super(message); this.name = 'ApiError'; this.status = status; this.code = code; this.data = data;
  }
}

export function getToken() { try { return localStorage.getItem(TOKEN_KEY) || ''; } catch (e) { return ''; } }
export function setToken(token) {
  try { if (token) localStorage.setItem(TOKEN_KEY, token); else localStorage.removeItem(TOKEN_KEY); } catch (e) {}
}

async function requestStatic(path, opts) {
  try {
    const mod = await import('./static-api.js');
    return await mod.handleStaticRequest(path, { ...opts, token: getToken() });
  } catch (e) {
    if (e && e.isStaticError) throw new ApiError(e.message, e.status, e.code, null);
    if (e && e.name === 'AbortError') throw new ApiError('请求已取消', 0, 'ABORTED');
    throw e;
  }
}

async function request(path, { method = 'GET', body, signal, timeout = 25000 } = {}) {
  if (STATIC_MODE) return requestStatic(path, { method, body, signal });
  const headers = { 'Accept': 'application/json' };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const token = getToken();
  if (token) headers['Authorization'] = 'Bearer ' + token;
  let timer = null;
  let ctrl = null;
  const opts = { method, headers };
  if (body !== undefined) opts.body = JSON.stringify(body);
  if (signal) opts.signal = signal;
  else if (timeout) {
    ctrl = new AbortController();
    timer = setTimeout(() => ctrl.abort(), timeout);
    opts.signal = ctrl.signal;
  }
  let res;
  try { res = await fetch(path, opts); }
  catch (e) {
    if (e && e.name === 'AbortError') throw new ApiError('请求超时，请稍后再试', 0, 'TIMEOUT');
    throw new ApiError('网络连接失败，请检查网络后重试', 0, 'NETWORK');
  } finally { if (timer) clearTimeout(timer); }
  const text = await res.text();
  let data = null;
  if (text) { try { data = JSON.parse(text); } catch (e) { data = null; } }
  if (!res.ok) {
    const err = data && data.error;
    throw new ApiError((err && err.message) || ('请求失败（' + res.status + '）'), res.status, (err && err.code) || 'HTTP_ERROR', data);
  }
  return data;
}

export const api = {
  health(signal) { return request('/api/health', { signal, timeout: 8000 }); },
  register(payload, signal) { return request('/api/auth/register', { method: 'POST', body: payload, signal }); },
  login(payload, signal) { return request('/api/auth/login', { method: 'POST', body: payload, signal }); },
  me(signal) { return request('/api/auth/me', { signal, timeout: 12000 }); },
  putState(state, signal) { return request('/api/me/state', { method: 'PUT', body: { state }, signal, timeout: 20000 }); },
  patchProfile(payload, signal) { return request('/api/me/profile', { method: 'PATCH', body: payload, signal }); },

  getQuestions(signal) { return request('/api/questions', { signal, timeout: 40000 }); },
  getMindmaps(signal) { return request('/api/mindmaps', { signal }); },
  getStories(signal) { return request('/api/stories', { signal, timeout: 40000 }); },
  getWords(signal) { return request('/api/words', { signal, timeout: 30000 }); },
  getDaily(date, signal) { return request('/api/daily?date=' + encodeURIComponent(date), { signal }); },

  getCommunity({ category = '', sort = 'latest' } = {}, signal) {
    const q = new URLSearchParams();
    if (category) q.set('category', category);
    if (sort) q.set('sort', sort);
    return request('/api/community?' + q.toString(), { signal });
  },
  createPost(payload, signal) { return request('/api/community', { method: 'POST', body: payload, signal }); },
  deletePost(id, signal) { return request('/api/community/' + encodeURIComponent(id), { method: 'DELETE', signal }); },
  toggleLike(id, signal) { return request('/api/community/' + encodeURIComponent(id) + '/like', { method: 'POST', body: {}, signal }); },
  addComment(id, content, signal) { return request('/api/community/' + encodeURIComponent(id) + '/comments', { method: 'POST', body: { content }, signal }); },
  deleteComment(id, commentId, signal) { return request('/api/community/' + encodeURIComponent(id) + '/comments/' + encodeURIComponent(commentId), { method: 'DELETE', signal }); },

  dressup(pet, prompt, signal) { return request('/api/pet/dressup', { method: 'POST', body: { pet, prompt }, signal, timeout: 70000 }); },
};
