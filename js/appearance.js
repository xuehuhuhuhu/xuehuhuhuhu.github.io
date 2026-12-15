// 外观：8 套高级撞色主题与 4 套字体，可随时切换并随账号同步
import { THEMES, FONTS, DEFAULT_THEME, DEFAULT_FONT } from './constants.js';
import { store } from './store.js';
import { openModal, toast } from './ui.js';
import { icon } from './icons.js';
import { esc, safeJsonParse } from './utils.js';

const APPEARANCE_KEY = 'yaowan349:appearance';

export function normalizeAppearance(theme, font) {
  const t = THEMES.some(x => x.id === theme) ? theme : DEFAULT_THEME;
  const f = FONTS.some(x => x.id === font) ? font : DEFAULT_FONT;
  return { theme: t, font: f };
}
export function readCachedAppearance() {
  const raw = safeJsonParse(localStorage.getItem(APPEARANCE_KEY), null) || {};
  return normalizeAppearance(raw.theme, raw.font);
}
export function applyAppearance(theme, font) {
  const a = normalizeAppearance(theme, font);
  const root = document.documentElement;
  root.dataset.theme = a.theme;
  root.dataset.font = a.font;
  try { localStorage.setItem(APPEARANCE_KEY, JSON.stringify(a)); } catch (e) {}
  const meta = document.querySelector('meta[name="theme-color"]');
  const t = THEMES.find(x => x.id === a.theme);
  if (meta && t) meta.setAttribute('content', t.colors[0]);
  return a;
}
export function loadCachedAppearance() {
  const a = readCachedAppearance();
  return applyAppearance(a.theme, a.font);
}
export function applyStateAppearance(state) {
  if (!state) return;
  const a = normalizeAppearance(state.settings && state.settings.theme, state.settings && state.settings.font);
  applyAppearance(a.theme, a.font);
}
export function setAppearance(theme, font) {
  if (!font && store.state && store.state.settings) font = store.state.settings.font;
  if (!theme && store.state && store.state.settings) theme = store.state.settings.theme;
  const a = applyAppearance(theme, font);
  if (store.state && store.state.settings) {
    if (store.state.settings.theme !== a.theme || store.state.settings.font !== a.font) {
      store.update(s => { s.settings.theme = a.theme; s.settings.font = a.font; });
    }
  }
  return a;
}
export function currentAppearance() {
  const s = store.state && store.state.settings;
  if (s && s.theme) return normalizeAppearance(s.theme, s.font);
  return readCachedAppearance();
}

export function appearanceMarkup(current) {
  const cur = current || currentAppearance();
  return `
    <div class="appearance-panel">
      <div class="settings-block">
        <div class="config-section-label">${icon('palette')} 高级撞色主题</div>
        <div class="theme-grid">
          ${THEMES.map(t => `
            <button type="button" class="theme-swatch${t.id === cur.theme ? ' active' : ''}" data-theme="${t.id}" aria-pressed="${t.id === cur.theme}">
              <span class="swatch-colors">${t.colors.map(c => '<i style="background:' + c + '"></i>').join('')}</span>
              <span class="swatch-name">${esc(t.name)}${t.dark ? ' <small class="badge badge-plain">暗色</small>' : ''}<span class="swatch-check">${t.id === cur.theme ? icon('check') : ''}</span></span>
              <span class="swatch-desc">${esc(t.desc)}</span>
            </button>`).join('')}
        </div>
      </div>
      <div class="settings-block">
        <div class="config-section-label">${icon('edit')} 字体风格</div>
        <div class="font-grid">
          ${FONTS.map(f => `
            <button type="button" class="font-swatch${f.id === cur.font ? ' active' : ''}" data-font-sample="${f.id}" aria-pressed="${f.id === cur.font}">
              <span class="font-sample">${esc(f.sample)}</span>
              <span class="font-name">${esc(f.name)} · ${esc(f.desc)}${f.id === cur.font ? ' ✓' : ''}</span>
            </button>`).join('')}
        </div>
      </div>
      <p class="field-hint">主题与字体会立即应用，并保存在当前账号的设置里；换设备登录后也会跟随。</p>
    </div>`;
}

export function openAppearanceModal({ onChanged } = {}) {
  let cur = currentAppearance();
  const modal = openModal({
    title: '外观设置', desc: '八套撞色主题 × 四种字体，随时换一种心情学习', size: 'lg',
    body: appearanceMarkup(cur),
    actions: [{ label: '完成', cls: 'btn btn-primary', close: true }],
  });
  modal.bodyEl.addEventListener('click', (e) => {
    const themeBtn = e.target.closest('.theme-swatch');
    const fontBtn = e.target.closest('.font-swatch');
    if (themeBtn) {
      cur = setAppearance(themeBtn.dataset.theme, cur.font);
      modal.setBody(appearanceMarkup(cur));
      if (onChanged) onChanged(cur);
    } else if (fontBtn) {
      cur = setAppearance(cur.theme, fontBtn.dataset.fontSample);
      modal.setBody(appearanceMarkup(cur));
      if (onChanged) onChanged(cur);
    }
  });
  return modal;
}
export function toastAppearanceSaved() { toast('外观已保存', 'success', 1600); }
