// 通用工具函数
import { SUBJECT_FALLBACK } from './constants.js';

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

export function esc(value) {
  return String(value == null ? '' : value)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}
export function stripMd(text) {
  return String(text == null ? '' : text)
    .replace(/\*\*(.+?)\*\*/g, '$1').replace(/^#{1,4}\s+/gm, '');
}
export function deepClone(obj) { return JSON.parse(JSON.stringify(obj)); }
export function clamp(n, min, max) { return Math.min(max, Math.max(min, n)); }
export function pct(a, b) { return b > 0 ? Math.round((a / b) * 100) : 0; }
export function uid(prefix = 'id') {
  const rnd = (crypto && crypto.randomUUID) ? crypto.randomUUID().slice(0, 8) : Math.random().toString(36).slice(2, 10);
  return prefix + '_' + Date.now().toString(36) + '_' + rnd;
}
export function debounce(fn, ms = 200) {
  let t; return function (...args) { clearTimeout(t); t = setTimeout(() => fn.apply(this, args), ms); };
}
export function shuffle(arr, rng = Math.random) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
export function sampleN(arr, n, rng = Math.random) { return shuffle(arr, rng).slice(0, n); }
export function hashString(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/* ---------- 日期（本地时区） ---------- */
export function dateKey(d = new Date()) {
  const y = d.getFullYear(), m = String(d.getMonth() + 1).padStart(2, '0'), day = String(d.getDate()).padStart(2, '0');
  return y + '-' + m + '-' + day;
}
export function todayKey() { return dateKey(new Date()); }
export function parseDateKey(key) { const [y, m, d] = key.split('-').map(Number); return new Date(y, m - 1, d); }
export function addDays(key, n) { const d = parseDateKey(key); d.setDate(d.getDate() + n); return dateKey(d); }
export function daysBetween(a, b) { return Math.round((parseDateKey(b) - parseDateKey(a)) / 86400000); }
export function lastNDays(n = 7, endKey = todayKey()) {
  const out = []; for (let i = n - 1; i >= 0; i--) out.push(addDays(endKey, -i)); return out;
}
export function fmtMD(key) { if (!key) return ''; const [, m, d] = key.split('-'); return Number(m) + '月' + Number(d) + '日'; }
export function fmtWeekday(key) { const idx = parseDateKey(key).getDay(); return ['周日', '周一', '周二', '周三', '周四', '周五', '周六'][idx]; }
export function fmtDateCN(d = new Date()) {
  const idx = d.getDay();
  return d.getFullYear() + ' 年 ' + (d.getMonth() + 1) + ' 月 ' + d.getDate() + ' 日 · ' + ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六'][idx];
}
export function fmtDateTime(iso) {
  if (!iso) return '';
  const d = new Date(iso); if (Number.isNaN(d.getTime())) return '';
  const p = (x) => String(x).padStart(2, '0');
  return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes());
}
export function timeAgo(iso) {
  if (!iso) return '';
  const t = new Date(iso).getTime(); if (Number.isNaN(t)) return '';
  const diff = Math.max(0, Date.now() - t);
  const m = Math.floor(diff / 60000);
  if (m < 1) return '刚刚';
  if (m < 60) return m + ' 分钟前';
  const h = Math.floor(m / 60);
  if (h < 24) return h + ' 小时前';
  const d = Math.floor(h / 24);
  if (d < 7) return d + ' 天前';
  return fmtDateTime(iso).slice(0, 10);
}
export function fmtClock(sec) {
  sec = Math.max(0, Math.floor(sec));
  const m = Math.floor(sec / 60), s = sec % 60;
  return String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0');
}
export function shanghaiDateKey() {
  try {
    const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date());
    const get = (t) => parts.find(p => p.type === t)?.value;
    return get('year') + '-' + get('month') + '-' + get('day');
  } catch (e) { return todayKey(); }
}

/* ---------- 填空题判分 ---------- */
export function normalizeFill(input) {
  let s = String(input == null ? '' : input);
  try { s = s.normalize('NFKC'); } catch (e) {}
  return s
    .toLowerCase()
    .replace(/[\s\u3000]+/g, '')
    .replace(/[。．.；;，,、]+$/g, '')
    .replace(/[—–－‒]/g, '-')
    .replace(/[〜～]/g, '~')
    .replace(/[“”"'‘’]/g, '')
    .replace(/[（]/g, '(').replace(/[）]/g, ')')
    .replace(/[＝]/g, '=')
    .replace(/[＋]/g, '+')
    .replace(/^[：:]+|[：:]+$/g, '');
}
function rawFillVariants(answer) {
  const out = new Set();
  const add = (v) => { const n = normalizeFill(v); if (n) out.add(n); };
  const s = String(answer || '').trim();
  if (!s) return out;
  add(s);
  // 去掉外层括号
  const bare = s.replace(/^[（(]\s*/, '').replace(/\s*[）)]$/, '');
  add(bare);
  // 拆分“或” / 斜杠候选
  const expandAlt = (text) => {
    add(text);
    text.split(/[\/／]|或/).forEach(part => { add(part.replace(/^[（(\s]+|[）)\s]+$/g, '')); });
  };
  expandAlt(s);
  expandAlt(bare);
  // 括号外正文 + 括号内备选
  const m = s.match(/^([^（(]*)[（(]([^）)]*)[）)](.*)$/);
  if (m) {
    const outer = (m[1] + m[3]).trim();
    const inner = m[2].trim();
    if (outer) { add(outer); expandAlt(outer); }
    if (inner) { expandAlt(inner); if (outer && inner) { add(outer + inner); add(outer + '-' + inner); } }
  }
  // 全部括号移除后的版本
  add(s.replace(/[（(]/g, '').replace(/[）)]/g, ''));
  return out;
}
export function fillVariants(answer) { return Array.from(rawFillVariants(answer)); }

export function checkFill(q, values) {
  const blanks = Array.isArray(q.blanks) ? q.blanks : (q.answer ? String(q.answer).split(/[；;]/).map(s => s.trim()) : []);
  const count = q.blankCount || blanks.length || 1;
  const details = [];
  for (let i = 0; i < count; i++) {
    const expected = blanks[i] || '';
    const variants = fillVariants(expected);
    const input = (values && values[i] != null) ? values[i] : '';
    const norm = normalizeFill(input);
    const ok = norm.length > 0 && (variants.includes(norm) || variants.some(v => v.replace(/[()]/g, '') === norm.replace(/[()]/g, '')));
    details.push({ ok, expected, input: String(input || '') });
  }
  return { correct: details.length > 0 && details.every(d => d.ok), details };
}

/* ---------- 题库/文本辅助 ---------- */
export function optionsList(q) {
  const o = q.options || {};
  if (Array.isArray(o)) return o.map((text, i) => ({ key: String.fromCharCode(65 + i), text }));
  return Object.keys(o).sort().map(key => ({ key, text: o[key] }));
}
export function splitAnswerLetters(answer) {
  return String(answer || '').toUpperCase().replace(/[^A-Z]/g, '').split('').filter(Boolean).sort();
}
export function isRightJudge(answer) {
  const a = String(answer || '').trim();
  return a === '√' || a === '对' || a === '正确' || a.toLowerCase() === 'true' || a === 'T' || a === 'A';
}
export function subjectInfo(subject, meta) {
  const m = meta && meta.subjects && meta.subjects[subject];
  return m || SUBJECT_FALLBACK[subject] || { name: subject, short: subject, desc: '', types: [] };
}
export function answerText(q) {
  if (q.type === 'single' || q.type === 'multi') {
    const opts = optionsList(q);
    const letters = splitAnswerLetters(q.answer);
    return letters.map(l => { const o = opts.find(x => x.key === l); return l + (o ? '. ' + o.text : ''); }).join('；') || String(q.answer || '');
  }
  if (q.type === 'judge') return '×（错误）'.includes(String(q.answer)) && !isRightJudge(q.answer) ? '× 错误' : '√ 正确';
  if (q.type === 'fill') {
    const blanks = q.blanks || String(q.answer || '').split(/[；;]/);
    return blanks.map((b, i) => '第 ' + (i + 1) + ' 空：' + b).join('；');
  }
  return stripMd(q.answer || '');
}
export function shortKeywords(q) {
  // 从参考答案里抽取较短的要点片段，作为作答提示
  const parts = stripMd(q.answer || '').split(/[\n；;。]+/).map(s => s.replace(/^[（(]?[0-9一二三四五六七八九十]+[）)、.．]\s*/, '').trim()).filter(s => s.length >= 2 && s.length <= 28);
  const seen = new Set(); const out = [];
  for (const p of parts) { if (!seen.has(p)) { seen.add(p); out.push(p); } if (out.length >= 6) break; }
  return out;
}
export function extractKeyPoints(q, max = 5) {
  return stripMd(q.answer || '').split(/\n+/).map(s => s.trim()).filter(Boolean).slice(0, max);
}
export function fileSafe(s) { return String(s).replace(/[\\/:*?"<>|]/g, '_').slice(0, 40); }
export function downloadFile(filename, content, mime = 'application/json') {
  const blob = content instanceof Blob ? content : new Blob([content], { type: mime + ';charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a'); a.href = url; a.download = filename; document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(url); a.remove(); }, 400);
}
export async function copyText(text) {
  try { await navigator.clipboard.writeText(text); return true; }
  catch (e) {
    try {
      const ta = document.createElement('textarea'); ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select(); document.execCommand('copy'); ta.remove(); return true;
    } catch (err) { return false; }
  }
}
export function escapeRegExp(s) { return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }
export function safeJsonParse(str, fallback = null) { try { return JSON.parse(str); } catch (e) { return fallback; } }
export function storyBlankRegex(surface) {
  // 匹配英文词形（含所有格/连字符），忽略大小写
  return new RegExp('(^|[^A-Za-z])(' + escapeRegExp(surface).replace(/'/g, "['’]") + ')(?![A-Za-z])', 'i');
}
