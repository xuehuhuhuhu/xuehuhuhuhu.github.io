// 轻量反馈层：Toast、对话框、复制等
import { icon } from './icons.js';
import { esc } from './utils.js';

export function toast(message, type = 'info', ms = 2800) {
  let root = document.getElementById('toast-root');
  if (!root) { root = document.createElement('div'); root.id = 'toast-root'; root.className = 'toast-root'; root.setAttribute('aria-live', 'polite'); document.body.appendChild(root); }
  const el = document.createElement('div');
  el.className = 'toast toast-' + (['success', 'error', 'info'].includes(type) ? type : 'info');
  el.setAttribute('role', 'status');
  const ico = type === 'success' ? 'checkCircle' : (type === 'error' ? 'xCircle' : (type === 'info' ? 'info' : 'sparkles'));
  el.innerHTML = icon(ico) + '<span>' + esc(message) + '</span>';
  root.appendChild(el);
  while (root.children.length > 4) root.firstElementChild.remove();
  setTimeout(() => { el.classList.add('leaving'); setTimeout(() => el.remove(), 320); }, Math.max(1200, ms));
  return el;
}

export function openModal({
  title = '', desc = '', body = '', size = '', actions = [], dismissible = true,
  onMount = null, onClose = null, className = '', hideClose = false,
} = {}) {
  const root = document.getElementById('modal-root') || document.body;
  const backdrop = document.createElement('div');
  backdrop.className = 'modal-backdrop';
  const modal = document.createElement('div');
  modal.className = 'modal' + (size ? ' modal-' + size : '') + (className ? ' ' + className : '');
  modal.setAttribute('role', 'dialog'); modal.setAttribute('aria-modal', 'true');
  if (title) modal.setAttribute('aria-label', String(title));

  let closed = false;
  function close(result) {
    if (closed) return; closed = true;
    document.removeEventListener('keydown', onKey, true);
    backdrop.remove();
    if (typeof onClose === 'function') { try { onClose(result); } catch (e) {} }
  }
  function onKey(e) {
    if (e.key === 'Escape' && dismissible) { e.stopPropagation(); close(); }
    if (e.key === 'Tab') {
      const focusables = modal.querySelectorAll('button, [href], input:not([type=hidden]), select, textarea, [tabindex]:not([tabindex="-1"])');
      if (!focusables.length) return;
      const first = focusables[0], last = focusables[focusables.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
  }

  const head = document.createElement('div');
  head.className = 'modal-head';
  const titleWrap = document.createElement('div');
  titleWrap.innerHTML = (title ? '<h3>' + esc(title) + '</h3>' : '') + (desc ? '<p class="modal-desc">' + esc(desc) + '</p>' : '');
  head.appendChild(titleWrap);
  if (!hideClose) {
    const closeBtn = document.createElement('button');
    closeBtn.type = 'button'; closeBtn.className = 'modal-close'; closeBtn.setAttribute('aria-label', '关闭');
    closeBtn.innerHTML = icon('close');
    closeBtn.addEventListener('click', () => close());
    head.appendChild(closeBtn);
  }
  modal.appendChild(head);

  const bodyEl = document.createElement('div');
  bodyEl.className = 'modal-body';
  if (body instanceof Node) bodyEl.appendChild(body); else bodyEl.innerHTML = body || '';
  modal.appendChild(bodyEl);

  const footBtns = [];
  if (actions && actions.length) {
    const foot = document.createElement('div');
    foot.className = 'modal-foot';
    for (const a of actions) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = a.cls || 'btn btn-secondary';
      btn.innerHTML = (a.icon ? icon(a.icon) : '') + '<span>' + esc(a.label || '确定') + '</span>';
      if (a.id) btn.dataset.action = a.id;
      btn.addEventListener('click', async () => {
        if (btn.disabled) return;
        try {
          const ret = a.onClick ? await a.onClick(close, modal) : undefined;
          if (ret !== false && a.close !== false) close(ret);
        } catch (e) { toast(e.message || '操作失败', 'error'); }
      });
      foot.appendChild(btn); footBtns.push(btn);
    }
    modal.appendChild(foot);
  } else {
    footBtns.push(null);
  }

  backdrop.appendChild(modal);
  root.appendChild(backdrop);
  backdrop.addEventListener('mousedown', (e) => { if (e.target === backdrop && dismissible) close(); });
  document.addEventListener('keydown', onKey, true);
  requestAnimationFrame(() => {
    const auto = modal.querySelector('[autofocus]') || modal.querySelector('input:not([type=hidden]), textarea, select');
    (auto || footBtns[0] || modal.querySelector('.modal-close'))?.focus?.();
  });
  const api = {
    el: modal, backdrop, bodyEl, close, footBtns,
    setBody(htmlOrNode) { if (htmlOrNode instanceof Node) { bodyEl.innerHTML = ''; bodyEl.appendChild(htmlOrNode); } else bodyEl.innerHTML = htmlOrNode || ''; },
    setBusy(busy) { footBtns.forEach(b => { if (b) b.disabled = !!busy; }); },
  };
  if (typeof onMount === 'function') { try { onMount(api); } catch (e) { console.error(e); } }
  return api;
}

export function confirmDialog({ title = '确认操作', message = '', messageHtml = '', confirmText = '确定', cancelText = '取消', danger = false, icon: ico } = {}) {
  return new Promise(resolve => {
    let result = false;
    openModal({
      title,
      size: 'sm',
      body: '<div class="confirm-body">' + (ico ? '<div class="confirm-ico' + (danger ? ' danger' : '') + '">' + icon(ico) + '</div>' : '') + '<p class="modal-desc">' + (messageHtml || esc(message)) + '</p></div>',
      actions: [
        { label: cancelText, cls: 'btn btn-secondary', close: true, onClick: () => false },
        { label: confirmText, cls: 'btn ' + (danger ? 'btn-danger' : 'btn-primary'), autofocus: true, onClick: () => { result = true; return true; } },
      ],
      onClose: () => resolve(result),
    });
  });
}

export function alertDialog({ title = '提示', message = '', messageHtml = '', buttonText = '知道了', icon: ico } = {}) {
  return new Promise(resolve => {
    openModal({
      title, size: 'sm',
      body: '<div class="confirm-body">' + (ico ? '<div class="confirm-ico">' + icon(ico) + '</div>' : '') + '<p class="modal-desc">' + (messageHtml || esc(message)) + '</p></div>',
      actions: [{ label: buttonText, cls: 'btn btn-primary', autofocus: true }],
      onClose: () => resolve(true),
    });
  });
}

export function confirmSheetBody(messageHtml) {
  return '<div class="confirm-body"><p class="modal-desc">' + messageHtml + '</p></div>';
}
