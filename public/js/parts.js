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

// شعار المجموعة أو المؤسسة: الحرف المميز من اسمها على لون ثابت لها، يحيط به المدار المفتوح
const CREST = ['#0B7A45', '#172029', '#B85A17', '#11706B', '#3B4BA8', '#7A3A8C', '#A2343F'];
const PREFIX = /^(مدرسة|إعدادية|اعدادية|ثانوية|متوسطة|كلية|معهد|جامعة|فريق|مجموعة|نادي)\s+/;
export function crest(x, cls = '') {
  const n = String(x?.name || '؟').trim().replace(PREFIX, '').replace(/^ال(?=\S{2})/, '');
  const h = [...String(x?.id || n)].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);
  return html`<span class="crest ${cls}" style="--cc:${raw(CREST[h % CREST.length])}" aria-hidden="true"><svg viewBox="0 0 48 48"><path d="M9 35A19 10 -28 0 1 39 12"/><circle cx="39" cy="12" r="3"/></svg><b>${[...n][0] || '؟'}</b></span>`;
}

