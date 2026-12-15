// أجزاء مشتركة بين الصفحات
import { ITEM, LEVELS, levelOf } from './econ.js';
import { html, raw, sheet, num } from './ui.js';

// الصورة الشخصية إن رفعها الطالب (photo.js يضعها مكان الرمز حين تصل)، والرمز التعبيري حتى ذلك
/** مفتاح الصورة: رقم نسختها إن عُرف، و«?» حيث لا يحمل المستند رقمها (منشور، رسالة، من يدرس الآن) فتُسأل مرة. */
const phKey = (p, uid) => (!uid ? '' : p?.photo ? `${uid}:${p.photo}` : p?.photo === 0 ? '' : `${uid}:?`);
export const avatar = (p, cls = '', uid = p?.uid || p?.id) => html`<span class="av ${cls}" aria-hidden="true" data-ph="${phKey(p, uid)}"><b class="e">${p?.avatar || '🧑‍🚀'}</b>${p?.sticker && ITEM[p.sticker] ? html`<i>${ITEM[p.sticker].v}</i>` : ''}</span>`;
/** معرّف الطالب في مدار: معرّفه الرئيسي في تيليغرام ويتجدد معه، ومن لا معرّف له يبقى رمزه القديم. */
export const handle = p => (p?.tg ? `@${p.tg}` : p?.tag || '');
export const handleTag = (p, cls = '') => { const h = handle(p); return h ? html`<bdi class="hdl ltr ${cls}" dir="ltr">${h}</bdi>` : ''; };

/** المستويات العشرة: من مجموع ساعات الدراسة كلها، وتُفتح تلقائياً ولا تنزل أبداً. */
export function levelsSheet(totalSec = 0) {
  const cur = levelOf(totalSec);
  sheet('المستويات', html`<div class="stack"><p class="mut">في مدار ${num(LEVELS.length)} مستويات، تُحسب من مجموع ساعات دراستك كلها، ومنها ما يزيد على حد المنافسة اليومي. تنتقل إلى المستوى التالي وحدك حين يبلغ مجموعك ساعاته، ولا تنزل منه أبداً.</p>
    <ol class="lvls">${LEVELS.map(([h, n], i) => html`<li class="${i + 1 === cur.n ? 'on' : i + 1 < cur.n ? 'done' : ''}"><b class="n">${num(i + 1)}</b><span class="grow">${n}<small>${h ? `من ${num(h)} ساعة` : 'من البداية'}</small></span>${i + 1 === cur.n ? html`<span class="tag g">مستواك</span>` : i + 1 < cur.n ? html`<span class="tag k">تجاوزته</span>` : ''}</li>`)}</ol>
    ${cur.next ? html`<p class="note">بقي ${num(Math.ceil(cur.left))} ساعة لتصل إلى «${cur.next}».</p>` : html`<p class="note">بلغت أعلى مستوى في مدار.</p>`}
    <div class="row end"><button class="btn pri" data-close>تم</button></div></div>`);
}
/** بطاقة المستوى: اسمه، وشريط التقدم إلى التالي، وشرح المستويات. */
export const levelCard = p => {
  const lv = levelOf(p.totalSec || 0);
  return html`<button class="lvcard" data-levels="${p.totalSec || 0}"><span class="lvn n">${num(lv.n)}</span><span class="grow"><b>المستوى ${num(lv.n)}: ${lv.name}</b><span class="bar"><i style="width:${Math.round(lv.pct * 100)}%"></i></span><small>${lv.next ? `بقي ${num(Math.ceil(lv.left))} ساعة إلى «${lv.next}»` : 'أعلى مستوى'} · كيف تعمل المستويات؟</small></span></button>`;
};
addEventListener('click', e => { const b = e.target.closest?.('[data-levels]'); if (b) levelsSheet(Number(b.dataset.levels)); });
export const name = p => {
  const c = ITEM[p?.color];
  return c ? html`<span class="nm clr" style="--nc:${raw(c.v)}">${p.name}</span>` : html`<span class="nm">${p?.name || 'طالب'}</span>`;
};
export const userLink = (uid, p, extra = '', right = '') => html`<a class="li" href="#/u/${uid}">${avatar(p, '', uid)}<span class="grow">${name(p)}<small>${extra}</small></span>${right}</a>`;
export const back = (href, label) => html`<a class="crumb" href="${href}"><svg class="ic sm" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg>${label}</a>`;

// شعار المجموعة أو المؤسسة: الحرف المميز من اسمها على لون ثابت لها، يحيط به المدار المفتوح
const CREST = ['#0B7A45', '#172029', '#B85A17', '#11706B', '#3B4BA8', '#7A3A8C', '#A2343F'];
const PREFIX = /^(مدرسة|إعدادية|اعدادية|ثانوية|متوسطة|كلية|معهد|جامعة|فريق|مجموعة|نادي)\s+/;
export function crest(x, cls = '') {
  const n = String(x?.name || '؟').trim().replace(PREFIX, '').replace(/^ال(?=\S{2})/, '');
  const h = [...String(x?.id || n)].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);
  return html`<span class="crest ${cls}" style="--cc:${raw(CREST[h % CREST.length])}" aria-hidden="true"><svg viewBox="0 0 48 48"><path d="M9 35A19 10 -28 0 1 39 12"/><circle cx="39" cy="12" r="3"/></svg><b>${[...n][0] || '؟'}</b></span>`;
}

