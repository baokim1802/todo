// Small building blocks that the diary and the to-do app share.

const ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ESCAPES[c]);

export const plural = (n, word) => `${n.toLocaleString('en-US')} ${word}${n === 1 ? '' : 's'}`;

const TOAST_MS = 4500;
let toastTimer;
export function toast(message, isError = false) {
  const el = document.getElementById('toast');
  el.textContent = message;
  el.className = isError ? 'show err' : 'show';
  el.hidePopover?.();
  el.showPopover?.(); // puts it above a pop-up that is open
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.className = ''; }, TOAST_MS);
}

export const hideToast = () => { document.getElementById('toast').className = ''; };

const sheet = () => document.getElementById('sheet');
/** The action that opens Settings. */
export const SETTINGS = 'settings';
/** `back` is the action of a button that goes back to the sheet before, like SETTINGS. Without it there is no such button. */
export function openSheet(title, body, back = '') {
  sheet().innerHTML = `<header>${back ? `<button class="icon back" data-do="${back}" aria-label="Back">‹</button>` : ''}<h2>${esc(title)}</h2><button class="icon" data-do="close" aria-label="Close">✕</button></header>${body}`;
  if (!sheet().open) sheet().showModal();
  sheet().scrollTop = 0;
}
export const closeSheet = () => sheet().close();

/** Asks before something important. Resolves to true or false. */
export function ask(question, yes, no = 'Cancel') {
  const box = document.getElementById('ask');
  box.innerHTML = `<form method="dialog"><p>${esc(question)}</p><footer><button class="btn" value="">${esc(no)}</button><button class="btn primary" value="yes">${esc(yes)}</button></footer></form>`;
  box.returnValue = '';
  box.showModal();
  return new Promise((resolve) => box.addEventListener('close', () => resolve(box.returnValue === 'yes'), { once: true }));
}

const FLOWERS = 12; // the classes flower0 to flower11 in style.css
/** One of the small flowers, always the same one for the same text. */
export const flowerOf = (text) => `flower${[...text].reduce((n, c) => (n * 31 + c.codePointAt(0)) % 9973, 7) % FLOWERS}`;

const ARROW = { back: 'M10 2 4 8l6 6', next: 'm6 2 6 6-6 6' };
/** A round < or > link. */
export const arrow = (way, href, label) => `<a class="arrow ${flowerOf(label)}" href="${esc(href)}" aria-label="${esc(label)}" title="${esc(label)}"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="${ARROW[way]}"/></svg></a>`;

export const empty = (text) => `<p class="empty">${text}</p>`;

/** A labelled field. Required ones get a red star after the title. */
export function field(label, name, { value = '', type = 'text', required = false, attrs = '', hint = '' } = {}) {
  const star = required ? ' <span class="star" aria-hidden="true">*</span>' : '';
  return `<div class="field"><label for="f-${name}">${esc(label)}${star}</label><input type="${type}" id="f-${name}" name="${name}" ${required ? 'required' : ''} ${attrs} value="${esc(value)}">${hint ? `<small>${hint}</small>` : ''}</div>`;
}
