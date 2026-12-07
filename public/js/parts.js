// أجزاء مشتركة بين الصفحات
import { ITEM } from './econ.js';
import { html, raw } from './ui.js';

export const avatar = (p, cls = '') => html`<span class="av ${cls}" aria-hidden="true">${p?.avatar || '🧑‍🚀'}${p?.sticker && ITEM[p.sticker] ? html`<i>${ITEM[p.sticker].v}</i>` : ''}</span>`;
export const name = p => {
  const c = ITEM[p?.color];
  return c ? html`<span class="nm clr" style="--nc:${raw(c.v)}">${p.name}</span>` : html`<span class="nm">${p?.name || 'طالب'}</span>`;
};
export const userLink = (uid, p, extra = '', right = '') => html`<a class="li" href="#/u/${uid}">${avatar(p)}<span class="grow">${name(p)}<small>${extra}</small></span>${right}</a>`;
export const back = (href, label) => html`<a class="crumb" href="${href}"><svg class="ic sm" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg>${label}</a>`;
