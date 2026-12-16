import { native, P as phone, saveFile } from './native.js';

// قوالب آمنة (كل قيمة تُهرَّب تلقائياً)، أيقونات، نوافذ، تنسيق أرقام وأوقات.
const MAP = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => MAP[c]);
class Raw { constructor(s) { this.s = s; } toString() { return this.s; } }
export const raw = s => new Raw(s);
const part = v => Array.isArray(v) ? v.map(part).join('') : v instanceof Raw ? v.s : v === false || v == null ? '' : esc(v);
export const html = (s, ...v) => new Raw(s.reduce((a, x, i) => a + x + (i < v.length ? part(v[i]) : ''), ''));
export const $ = (q, r = document) => r.querySelector(q);
export const $$ = (q, r = document) => [...r.querySelectorAll(q)];
export const put = (el, h) => { if (el) { el.innerHTML = part(h); tidy(el); } return el; };
/** لون شريط القيمة حتى موضعه. */
export const track = r => r.style.setProperty('--p', `${((r.value - r.min) / ((r.max || 100) - r.min) * 100).toFixed(1)}%`);
/** بعد كل رسم: التبويب المختار يظهر في شريطه وإن كان الشريط أعرض من الشاشة. */
function tidy(el) {
  $$('.seg', el).forEach(s => {
    const a = $('[aria-current], [aria-selected=true]', s);
    if (!a || s.scrollWidth <= s.clientWidth) return;
    const x = a.getBoundingClientRect(), y = s.getBoundingClientRect();
    s.scrollLeft += x.left + x.width / 2 - y.left - y.width / 2;
  });
  $$('input[type=range]', el).forEach(track);
  $$('select', el).forEach(fancy);
}

// ---- القوائم المنسدلة ----
// كل قائمة تظهر زراً بشكل الثيم يفتح لوحة اختيار مرتبة. القائمة الأصلية تبقى مخفية في النموذج فتُحفظ قيمتها كما كانت
const optText = o => (o?.textContent || '').trim();
// تغيير القيمة من الشيفرة (select.value = …) يحدّث الزر أيضاً: نلف ضابط القيمة في النموذج الأولي مرة واحدة
const PAINT = new WeakMap();
let hooked = false;
function hookValue(sel) {
  if (hooked) return;
  hooked = true;
  const proto = Object.getPrototypeOf(sel), d = Object.getOwnPropertyDescriptor(proto, 'value');
  if (!d?.set) return;
  Object.defineProperty(proto, 'value', { ...d, set(v) { d.set.call(this, v); PAINT.get(this)?.(); } });
}
function fancy(sel) {
  if (sel.dataset.fx || sel.multiple || sel.size > 1) return;
  sel.dataset.fx = '1';
  const b = document.createElement('button');
  b.type = 'button'; b.className = 'pick';
  b.setAttribute('aria-haspopup', 'listbox');
  const paint = () => {
    const o = sel.options[sel.selectedIndex];
    b.disabled = sel.disabled;
    b.innerHTML = part(html`<span class="grow">${optText(o) || 'اختر'}</span>${icon('down', 'sm')}`);
  };
  // الزر قبل القائمة: الضغط على عنوان الحقل يفتح اللوحة
  sel.before(b); sel.classList.add('fx'); sel.tabIndex = -1;
  // تغيير القيمة من الشيفرة يحدّث الزر أيضاً
  hookValue(sel); PAINT.set(sel, paint);
  sel.addEventListener('change', paint);
  new MutationObserver(paint).observe(sel, { childList: true, subtree: true, attributes: true, attributeFilter: ['disabled'] });
  b.addEventListener('click', () => pickFrom(sel, b));
  paint();
}
function pickFrom(sel, b) {
  const title = optText(sel.closest('label')?.querySelector(':scope > span')) || sel.getAttribute('aria-label') || sel.title || 'اختر';
  const opt = o => html`<button type="button" role="option" class="pk" data-i="${o.index}" aria-selected="${o.selected}" ${o.disabled ? raw('disabled') : ''}><span class="grow">${optText(o)}</span>${o.selected ? icon('check', 'sm') : ''}</button>`;
  const list = [...sel.children].map(n => n.tagName === 'OPTGROUP' ? html`<h3 class="pk-g">${n.label}</h3>${[...n.children].map(opt)}` : opt(n));
  const many = sel.options.length > 12;
  const d = sheet(title, html`${many ? html`<input type="search" class="pk-q" placeholder="ابحث" aria-label="ابحث في القائمة">` : ''}<div class="picks" role="listbox">${list}</div>`);
  d.classList.add('pk-sheet');
  d.addEventListener('click', e => {
    const k = e.target.closest('.pk');
    if (!k || k.disabled) return;
    if (sel.selectedIndex !== +k.dataset.i) {
      sel.selectedIndex = +k.dataset.i;
      sel.dispatchEvent(new Event('input', { bubbles: true }));
      sel.dispatchEvent(new Event('change', { bubbles: true }));
    }
    d.close(); b.focus();
  });
  const q = $('.pk-q', d);
  if (q) q.addEventListener('input', () => { const t = q.value.trim(); $$('.pk', d).forEach(k => { k.hidden = !!t && !k.textContent.includes(t); }); });
  $('.pk[aria-selected=true]', d)?.scrollIntoView({ block: 'center' });
}

const P = {
  // رمز الهوية بقطعه الصغير: المدار والكوكب بلون النص، والقمر بلون التمييز
  mark: '<g transform="scale(.09375) translate(124.33 126.37) scale(1.02) translate(-128 -128)" stroke="none"><path fill="currentColor" d="M128 28A100 100 0 1 1 58.53 56.07L83.54 81.96A64 64 0 1 0 128 64Z"/><path fill="currentColor" d="M84 128A44 44 0 1 1 172 128A44 44 0 1 1 84 128Z"/><path style="fill:var(--acc)" d="M43.04 69.01A28 28 0 1 1 99.04 69.01A28 28 0 1 1 43.04 69.01Z"/></g>',
  eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  more: '<circle cx="5" cy="12" r="1.3"/><circle cx="12" cy="12" r="1.3"/><circle cx="19" cy="12" r="1.3"/>', bookmark: '<path d="M6 3.5h12v17l-6-4.500-6 4.500z"/>', quote: '<path d="M10 7H6a2 2 0 0 0-2 2v3h5v5H4M20 7h-4a2 2 0 0 0-2 2v3h5v5h-5"/>', ban: '<circle cx="12" cy="12" r="8.500"/><path d="M6 6l12 12"/>', hide: '<path d="M3 3l18 18M10.600 6.100A9.700 9.700 0 0 1 12 6c6.500 0 10 6 10 6a17 17 0 0 1-3.100 3.700M6.400 7.400A17 17 0 0 0 2 12s3.500 6 10 6a9.400 9.400 0 0 0 4.600-1.200M9.900 9.900a3 3 0 0 0 4.200 4.200"/>', inbox: '<path d="M3 13l3-8h12l3 8v6H3zM3 13h5l1.500 3h5L16 13h5"/>',
  palette: '<path d="M12 3a9 9 0 0 0 0 18c1 0 1.500-.8 1.500-1.600 0-1.200-1-1.400-1-2.400s.8-1.500 1.800-1.500H17a4 4 0 0 0 4-4c0-4.600-4-8.500-9-8.500z"/><circle cx="7.500" cy="11" r=".8"/><circle cx="10.500" cy="7.500" r=".8"/><circle cx="15" cy="7.500" r=".8"/>',
  orbit: '<circle cx="12" cy="12" r="3"/><ellipse cx="12" cy="12" rx="10" ry="4.5" transform="rotate(-30 12 12)"/>',
  trophy: '<path d="M7 4h10v5a5 5 0 0 1-10 0zM7 6H4a3 3 0 0 0 3 4M17 6h3a3 3 0 0 1-3 4M12 14v4M8 20h8"/>',
  crown: '<path d="M3 8l4.5 4L12 5l4.5 7L21 8l-2 11H5z"/>',
  download: '<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>', minus: '<path d="M5 12h14"/>', folder: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
  undo: '<path d="M9 14L4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/>', redo: '<path d="M15 14l5-5-5-5"/><path d="M20 9H10a6 6 0 0 0 0 12h3"/>', pen: '<path d="M4 20l4-1L19 8a2 2 0 0 0-3-3L5 16z"/>',
  marker: '<path d="M9 15l-4 4h6l1-1M9 15l7-11 4 3-7 11z"/>', eraser: '<path d="M8 20h12M5 15l9-9 5 5-8 8H8z"/>', shapes: '<rect x="3" y="13" width="8" height="8" rx="1"/><circle cx="17" cy="7" r="4"/><path d="M14 21l3.5-6 3.5 6z"/>',
  smile: '<circle cx="12" cy="12" r="9"/><path d="M8.500 14.500a5 5 0 0 0 7 0M9 9.500h.01M15 9.500h.01"/>', text: '<path d="M5 6V4h14v2M12 4v16M9 20h6"/>', grid: '<path d="M4 4h16v16H4zM4 12h16M12 4v16"/>', pdf: '<path d="M6 3h9l4 4v14H6z"/><path d="M14 3v5h5M9 13h6M9 17h4"/>',
  bell: '<path d="M6 9a6 6 0 0 1 12 0c0 6 2 7 2 7H4s2-1 2-7M10 20a2 2 0 0 0 4 0"/>',
  down: '<path d="M6 9.500l6 6 6-6"/>',
  book: '<path d="M12 6.500C10 5 7 4.500 3.500 5v13.500C7 18 10 18.500 12 20M12 6.500C14 5 17 4.500 20.500 5v13.500C17 18 14 18.500 12 20M12 6.500V20"/>',
  planet: '<circle cx="12" cy="12" r="5.500"/><path d="M6.800 14.700C3.600 16.800 2.300 18.600 3 19.400c1.200 1.300 6.600-1.300 11.600-5.900S21.900 5.900 20.900 4.700c-.6-.7-2.400-.1-4.700 1.400"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
  play: '<path d="M7 4.5v15l12-7.5z"/>', pause: '<path d="M8 5v14M16 5v14"/>', stop: '<rect x="6" y="6" width="12" height="12" rx="2"/>',
  x: '<path d="M6 6l12 12M18 6L6 18"/>', check: '<path d="M5 12.5l4.5 4.5L19 7"/>', plus: '<path d="M12 5v14M5 12h14"/>',
  heart: '<path d="M12 20s-7.500-4.600-7.500-10A4.200 4.200 0 0 1 12 7.300 4.200 4.200 0 0 1 19.500 10c0 5.400-7.500 10-7.500 10z"/>', key: '<circle cx="8" cy="15" r="4"/><path d="M11 12l9-9M16 7l3 3"/>', turn: '<rect x="2.500" y="9" width="15" height="10" rx="2"/><path d="M12.500 3.500a8 8 0 0 1 8 7"/><path d="M22.300 8.800l-1.800 2.200-2.200-1.700"/>', refresh: '<path d="M20 11a8 8 0 1 0-2.300 6.200M20 5v6h-6"/>', image: '<rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="8.500" cy="10" r="1.500"/><path d="M4 18l5-5 4 4 3-3 4 4"/>', sliders: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>', moon: '<path d="M20 14.500A8 8 0 1 1 9.500 4a6.500 6.500 0 0 0 10.500 10.500z"/>',
  back: '<path d="M9 5l7 7-7 7"/>', go: '<path d="M15 5l-7 7 7 7"/>', star: '<path d="M12 3l2.7 5.8 6.3.7-4.7 4.3 1.3 6.2L12 16.9 6.4 20l1.3-6.2L3 9.5l6.3-.7z"/>',
  flame: '<path d="M12 3c1 4 5 5.500 5 10.500a5 5 0 0 1-10 0c0-2 1-3 2-4 .5 1.500 1.500 2 2 2C10.500 8 11 5 12 3z"/>',
  list: '<path d="M9 6h11M9 12h11M9 18h11M4.500 6h.01M4.500 12h.01M4.500 18h.01"/>', cal: '<rect x="4" y="5" width="16" height="16" rx="2"/><path d="M4 10h16M8 3v4M16 3v4"/>',
  chart: '<path d="M4 20V4M4 20h16M8 16v-4M12 16V8M16 16v-6"/>', medal: '<circle cx="12" cy="15" r="5"/><path d="M8.500 10.500L6 3h4l2 5 2-5h4l-2.500 7.500"/>',
  cert: '<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M7 8h7M7 11h4M15 16v5l2-1.500L19 21v-5"/>', clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  swords: '<path d="M5 4l10 10M19 4L9 14M4 16l4 4M20 16l-4 4M6 18l3-3M18 18l-3-3"/>', school: '<path d="M3 20h18M5 20V10l7-5 7 5v10M10 20v-5h4v5"/>',
  sprout: '<path d="M12 21v-9M12 12C12 8 9 6 5 6c0 4 3 6 7 6M12 14c0-4 3-6 7-6 0 4-3 6-7 6"/>', globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18"/>',
  bag: '<path d="M5 8h14l-1 12H6zM9 8a3 3 0 0 1 6 0"/>', chat: '<path d="M4 5h16v11H9l-5 4z"/>', users: '<circle cx="9" cy="8" r="3.500"/><path d="M2.500 20a6.500 6.500 0 0 1 13 0M16 4.800a3.500 3.500 0 0 1 0 6.400M18 14a6 6 0 0 1 3.500 6"/>',
  video: '<rect x="3" y="5" width="18" height="14" rx="3"/><path d="M10 9.500v5l4.500-2.500z"/>', exam: '<path d="M6 3h9l4 4v14H6zM9 12l2 2 4-4M9 18h6"/>',
  note: '<path d="M5 4h14v11l-5 5H5zM14 20v-5h5M8 9h8M8 12h5"/>', file: '<path d="M4 6h6l2 2h8v11H4z"/>', gear: '<circle cx="12" cy="12" r="3"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.600 5.600l2.100 2.100M16.300 16.300l2.100 2.100M5.600 18.400l2.100-2.100M16.300 7.700l2.100-2.100"/>',
  help: '<circle cx="12" cy="12" r="9"/><path d="M9.500 9.500a2.500 2.500 0 1 1 3.500 2.300c-.7.400-1 .8-1 1.700M12 17h.01"/>', shield: '<path d="M12 3l8 3v6c0 5-3.500 8-8 9-4.500-1-8-4-8-9V6z"/>',
  send: '<path d="M20 4L4 11l6 2.500L12.500 20z"/>', flag: '<path d="M5 21V4h12l-2 4 2 4H5"/>', trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5"/>',
  edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/>', gift: '<path d="M4 11h16v9H4zM3 7h18v4H3zM12 7v13M12 7C9 7 7 6 7 4.500S10 2.500 12 7c2-4.500 5-4 5-2.500S15 7 12 7"/>', link: '<path d="M10 14a4 4 0 0 0 6 .5l3-3a4 4 0 0 0-5.700-5.700L12 7M14 10a4 4 0 0 0-6-.5l-3 3a4 4 0 0 0 5.700 5.700L12 17"/>',
  share: '<path d="M12 15V4M8 7.500L12 4l4 3.500M5 13v7h14v-7"/>', print: '<path d="M7 9V4h10v5M6 17H4V9h16v8h-2M7 14h10v6H7z"/>', lock: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
  float: '<rect x="3" y="5" width="18" height="14" rx="2"/><rect x="11" y="11" width="8" height="6" rx="1"/>', sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.400 1.400M17.600 17.600L19 19M5 19l1.400-1.400M17.600 6.400L19 5"/>',
  out: '<path d="M14 4h5v16h-5M4 12h11M8 8l-4 4 4 4"/>', search: '<circle cx="11" cy="11" r="6.500"/><path d="M16 16l5 5"/>', camera: '<path d="M4 8h4l2-3h4l2 3h4v11H4z"/><circle cx="12" cy="13" r="3.500"/>', tg: '<path d="M21 4L3 11.500l5.500 2L18 7l-7 8 6.500 5z"/>', sound: '<path d="M4 9h4l5-4v14l-5-4H4z"/><path d="M16.500 8.500a5 5 0 010 7M19 6a8.500 8.500 0 010 12"/>',
};
export const icon = (n, c = '') => raw(`<svg class="ic ${c}" viewBox="0 0 24 24" aria-hidden="true">${P[n] || ''}</svg>`);

// ---- تنسيق ----
const nf = new Intl.NumberFormat('en-US');
export const num = n => nf.format(Math.round(n || 0));
/** عدد مع معدود عربي صحيح: [مفرد، مثنى، جمع (3–10)، تمييز (11+)] */
export function count(n, [one, two, few, many]) {
  n = Math.round(n);
  if (n === 1) return one;
  if (n === 2) return two;
  const r = n % 100;
  return `${num(n)} ${r >= 3 && r <= 10 ? few : r === 0 || r === 1 || r === 2 ? one.split(' ')[0] : many}`;
}
export const STAR = ['نجمة واحدة', 'نجمتان', 'نجوم', 'نجمة'];
export const DAY = ['يوم واحد', 'يومان', 'أيام', 'يوماً'];
export const HOUR = ['ساعة واحدة', 'ساعتان', 'ساعات', 'ساعة'];
export const stars = n => count(n, STAR);
export const hm = sec => {
  const m = Math.floor((sec || 0) / 60), h = Math.floor(m / 60);
  return h ? (m % 60 ? `${num(h)}س ${m % 60}د` : `${num(h)}س`) : `${m}د`;
};
export const mmss = sec => {
  const s = Math.max(0, Math.ceil(sec)), h = Math.floor(s / 3600), p = x => String(x).padStart(2, '0');
  return (h ? h + ':' : '') + p(Math.floor(s / 60) % 60) + ':' + p(s % 60);
};
export const WD = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
const toDate = t => t?.toDate ? t.toDate() : new Date(t);
// التاريخ الكامل بصيغة 2026/12/15 (2.6)
export const dateStr = t => { if (!t) return ''; const d = toDate(t); return `${d.getFullYear()}/${String(d.getMonth() + 1).padStart(2, '0')}/${String(d.getDate()).padStart(2, '0')}`; };
export const dateUTC = d => d.toLocaleDateString('ar-IQ-u-nu-latn', { day: 'numeric', month: 'short', timeZone: 'UTC' });
export const timeStr = t => t ? toDate(t).toLocaleTimeString('ar-IQ-u-nu-latn', { hour: 'numeric', minute: '2-digit' }) : '';
export function ago(t) {
  if (!t) return 'الآن';
  const m = Math.floor((Date.now() - toDate(t)) / 60000);
  if (m < 1) return 'الآن';
  if (m < 60) return `قبل ${m} د`;
  if (m < 1440) return `قبل ${Math.floor(m / 60)} س`;
  return m < 10080 ? `قبل ${Math.floor(m / 1440)} ي` : dateStr(t);
}

// ---- إشعار سفلي ونوافذ ----
let tt;
// الرسالة تظهر فوق النافذة المفتوحة (القارئ ولوحة الرسم شاشة كاملة)، وتعود إلى الصفحة قبل أن تُحذف النافذة
document.addEventListener('close', e => { const t = e.target.querySelector?.('#toast'); if (t) document.body.append(t); }, true);
export function toast(msg, bad) {
  const e = $('#toast'), host = [...document.querySelectorAll('dialog[open]')].at(-1) || document.body;
  if (!e) return;
  if (e.parentNode !== host) host.append(e);
  e.textContent = msg;
  e.className = 'on' + (bad ? ' bad' : '');
  clearTimeout(tt);
  tt = setTimeout(() => { e.className = ''; }, bad ? 5200 : 3200);
}

const FB_ERR = {
  'permission-denied': 'رفض الخادم العملية. حدّث الصفحة ثم أعد المحاولة.',
  unavailable: 'لا يوجد اتصال بالإنترنت. أعد المحاولة عند عودته.',
  'deadline-exceeded': 'الاتصال بطيء ولم يصل الرد. أعد المحاولة.',
  'resource-exhausted': 'بلغ التطبيق حد الاستعمال المجاني لهذا اليوم. يعود صباحاً.',
  'failed-precondition': 'هذه القائمة غير جاهزة على الخادم بعد. أعد المحاولة بعد قليل.',
  aborted: 'تغيّرت البيانات أثناء الحفظ. أعد المحاولة.',
  'not-found': 'هذا العنصر لم يعد موجوداً.',
  'auth/user-disabled': 'هذا الحساب موقوف. راسل الدعم.',
  'auth/popup-closed-by-user': 'أُغلقت نافذة الدخول قبل اكتماله.',
  'auth/invalid-credential': 'البريد أو كلمة المرور غير صحيحين.',
  'auth/email-already-in-use': 'هذا البريد مسجل. ادخل بدل إنشاء حساب.',
  'auth/weak-password': 'كلمة المرور قصيرة. اكتب 6 أحرف أو أكثر.',
  'auth/invalid-email': 'صيغة البريد غير صحيحة.',
  'auth/network-request-failed': 'لا يوجد اتصال بالإنترنت.',
  'auth/too-many-requests': 'محاولات كثيرة. انتظر قليلاً ثم أعد المحاولة.',
  'auth/requires-recent-login': 'سجّل الخروج ثم ادخل من جديد قبل هذه العملية.',
  'auth/operation-not-allowed': 'طريقة الدخول هذه غير مفعّلة في المشروع.',
  'auth/configuration-not-found': 'خدمة الحسابات غير مفعّلة في مشروع Firebase.',
};
export const errText = e => e?.constructor?.name === 'OpError' ? e.message : FB_ERR[e?.code] || 'تعذر إتمام العملية. أعد المحاولة.';
/** يشغّل عملية مع تعطيل الزر وعرض الخطأ. يعيد undefined عند الفشل. */
export async function busy(btn, fn, okMsg) {
  if (btn?.disabled) return undefined;
  if (btn) { btn.disabled = true; btn.classList.add('wait'); }
  try {
    const r = await fn();
    if (okMsg) toast(typeof okMsg === 'function' ? okMsg(r) : okMsg);
    return r ?? true;
  } catch (e) {
    console.warn(e);
    toast(errText(e), true);
    return undefined;
  } finally {
    if (btn) { btn.disabled = false; btn.classList.remove('wait'); }
  }
}

export function sheet(title, body, { wide } = {}) {
  const d = document.createElement('dialog');
  d.className = 'sheet' + (wide ? ' wide' : '');
  put(d, html`<header><h2>${title}</h2><button class="ib" data-close aria-label="إغلاق">${icon('x')}</button></header><div class="sb">${body}</div>`);
  document.body.append(d);
  d.addEventListener('click', e => { if (e.target === d || e.target.closest('[data-close]')) d.close(); });
  d.addEventListener('close', () => d.remove());
  d.showModal();
  return d;
}
export const ask = (title, text, yes = 'تأكيد', danger = false) => new Promise(res => {
  const d = sheet(title, html`<p class="lead">${text}</p><div class="row end"><button class="btn" data-close>رجوع</button><button class="btn ${danger ? 'danger' : 'pri'}" data-yes>${yes}</button></div>`);
  let ok = false;
  $('[data-yes]', d).onclick = () => { ok = true; d.close(); };
  d.addEventListener('close', () => res(ok));
});

/** سؤال بعدة خيارات: [[القيمة، النص، الصنف]]. يعيد '' إن أُغلقت النافذة. */
export const choose = (title, text, opts) => new Promise(res => {
  const d = sheet(title, html`<p class="lead">${text}</p><div class="stack">${opts.map(([v, t, c]) => html`<button class="btn block wrap ${c || ''}" data-v="${v}">${t}</button>`)}</div>`);
  let r = '';
  $$('[data-v]', d).forEach(b => { b.onclick = () => { r = b.dataset.v; d.close(); }; });
  d.addEventListener('close', () => res(r));
});

/** نموذج في نافذة. fields: [{k,label,type,opts,val,max,min,ph,req}] ؛ onSave يعيد false لإبقاء النافذة. */
/** الحقول القصيرة المتجاورة تظهر اثنين في السطر (المادة واليوم، من وإلى…)، وما سواها بعرض كامل.
 * half: true يفرض نصف العرض، وfull: true يمنعه. */
const short = f => !f.full && (f.half || (!f.hint && (['select', 'date', 'time', 'number', 'color'].includes(f.type) || (!f.type && f.max && f.max <= 60 && !f.ltr))));
const pairs = fields => {
  const out = fields.map(() => false);
  for (let i = 0; i < fields.length - 1; i++) if (short(fields[i]) && short(fields[i + 1]) && fields[i].type !== 'color' && fields[i + 1].type !== 'color') { out[i] = out[i + 1] = true; i++; }
  return out;
};
export function form(title, fields, saveLabel, onSave) {
  const half = pairs(fields);
  const d = sheet(title, html`<form class="form">${fields.map((f, i) => field(f, half[i]))}<button class="btn pri block">${saveLabel}</button></form>`);
  $$('.sw-all', d).forEach(b => { b.onclick = () => b.closest('.sws').classList.add('all'); });
  $('form', d).onsubmit = async e => {
    e.preventDefault();
    const v = readForm(e.target, fields);
    if (await busy(e.submitter, () => onSave(v)) !== undefined) d.close();
  };
  return d;
}
export function field(f, half = false) {
  const a = raw(`name="${esc(f.k)}" id="f_${esc(f.k)}" ${f.req === false ? '' : 'required'} ${f.max ? `${f.type === 'number' ? 'max' : 'maxlength'}="${f.max}"` : ''} ${f.min != null ? `${f.type === 'number' ? 'min' : 'minlength'}="${f.min}"` : ''} ${f.ltr ? 'dir="ltr"' : ''}`);
  const v = f.val ?? '';
  if (f.type === 'check') return html`<label class="chk"><input type="checkbox" name="${f.k}" ${v ? raw('checked') : ''}><span>${f.label}</span></label>`;
  if (f.type === 'color') { // ستة ألوان ظاهرة، والبقية خلف «المزيد». المختار يبقى ظاهراً دائماً
    const opts = f.opts.map(o => (Array.isArray(o) ? o : [o, o])), cur = opts.some(([c]) => c === v) ? v : opts[0][0], shown = 6;
    const hide = (c, k) => k >= shown && c !== cur;
    return html`<fieldset class="fld sws"><legend>${f.label}</legend><div class="sw-row">${opts.map(([c, n], k) => html`<label class="sw ${hide(c, k) ? 'more' : ''}" title="${n}"><input type="radio" name="${f.k}" value="${c}" ${c === cur ? raw('checked') : ''} aria-label="${n}"><i style="--c:${c}"></i></label>`)}
      ${opts.length > shown ? html`<button type="button" class="sw-all" aria-label="ألوان أخرى">+${opts.length - shown}</button>` : ''}</div></fieldset>`;
  }
  const ctl = f.type === 'select'
    ? html`<select ${a}>${f.opts.map(o => { const [ov, ol] = Array.isArray(o) ? o : [o, o]; return html`<option value="${ov}" ${String(ov) === String(v) ? raw('selected') : ''}>${ol}</option>`; })}</select>`
    : f.type === 'area' ? html`<textarea ${a} rows="${f.rows || 4}" placeholder="${f.ph}">${v}</textarea>`
      : html`<input ${a} type="${f.type || 'text'}" value="${v}" placeholder="${f.ph}" ${f.list ? raw(`list="l_${esc(f.k)}"`) : ''}>${f.list ? html`<datalist id="l_${f.k}">${f.list.map(x => html`<option value="${x}">`)}</datalist>` : ''}`;
  return html`<label class="fld ${half === true ? 'half' : ''}"><span>${f.label}</span>${ctl}${f.hint ? html`<small>${f.hint}</small>` : ''}</label>`;
}
export const readForm = (form, fields) => Object.fromEntries(fields.map(f => {
  const el = form.elements[f.k];
  return [f.k, f.type === 'check' ? el.checked : f.type === 'number' ? Number(el.value) : String(el.value ?? '').trim()];
}));

/** بيانات مفصولة بنقطة. كل جزء معزول، فلا يختلط رمز إنكليزي مع الرقم الذي بعده. */
export const dots = (...v) => v.flat().filter(Boolean).map((x, i) => html`${i ? ' · ' : ''}<bdi>${x}</bdi>`);
export const empty = (ic, title, text, btn) => html`<div class="empty">${icon(ic)}<h3>${title}</h3><p>${text}</p>${btn || ''}</div>`;
export const head = (title, sub, act) => html`<header class="vh"><div><h1>${title}</h1>${sub ? html`<p>${sub}</p>` : ''}</div>${act || ''}</header>`;
export const bar = (pct, cls = '') => html`<div class="bar ${cls}"><i style="width:${Math.max(0, Math.min(100, pct * 100)).toFixed(1)}%"></i></div>`;

/** المدار: العنصر البصري المميز. الكوكب يدور على مداره بقدر التقدم، والأقمار علامات الجلسات. */
export function orbit(pct, { size = 280, moons = [], inner = '', cls = '' } = {}) {
  const r = 120, c = 2 * Math.PI * r, p = Math.max(0, Math.min(1, pct)), at = (x, rr = r) => { const a = x * 2 * Math.PI - Math.PI / 2; return [140 + rr * Math.cos(a), 140 + rr * Math.sin(a)]; };
  const [px, py] = at(p);
  return html`<div class="orbit ${cls}" style="--sz:${size}px"><svg viewBox="0 0 280 280" aria-hidden="true">
    <circle class="o3" cx="140" cy="140" r="137"/><circle class="o2" cx="140" cy="140" r="104"/><circle class="o1" cx="140" cy="140" r="${r}"/>
    <circle class="op" cx="140" cy="140" r="${r}" stroke-dasharray="${c}" stroke-dashoffset="${(c * (1 - p)).toFixed(2)}" transform="rotate(-90 140 140)"/>
    ${moons.map(m => { const [x, y] = at(Math.min(1, m)); return raw(`<circle class="om" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="3.500"/>`); })}
    <g class="pl" transform="translate(${px.toFixed(1)} ${py.toFixed(1)})"><circle r="11"/><ellipse rx="18" ry="5" transform="rotate(-24)"/></g></svg><div class="oi">${inner}</div></div>`;
}

/** يحفظ نصاً أو Blob ملفاً على الجهاز. */
export function download(name, data, type = 'text/plain') {
  const blob = data instanceof Blob ? data : new Blob([data], { type });
  if (native) { saveFile(name, blob).then(ok => ok && toast('حُفظ الملف.'), e => toast(e.code ? e.message : 'تعذر حفظ الملف.', true)); return; }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}
export async function share(text, url = location.origin) {
  if (native) { await phone.Share.share({ text, url, dialogTitle: 'مشاركة' }).catch(() => {}); return; } // الإغلاق دون اختيار يصل كخطأ
  try { if (navigator.share) return await navigator.share({ text, url }); } catch (e) { if (e.name === 'AbortError') return; }
  await navigator.clipboard?.writeText(`${text}\n${url}`);
  toast('نُسخ النص. الصقه حيث تريد.');
}
export async function copy(t) { await (native ? phone.Clipboard.write({ string: t }) : navigator.clipboard?.writeText(t)); toast('تم النسخ.'); }

/**
 * ضغط مطوّل على عنصر (2.6): اهتزاز خفيف ثم fn. لا يُعدّ ضغطاً إن تحرك الإصبع (تمرير)،
 * ويمنع النقرة التي تليه حتى لا يُفتح الرابط بعده.
 */
export function longPress(el, fn, ms = 480) {
  let t = 0, x = 0, y = 0, fired = false;
  const stop = () => { clearTimeout(t); t = 0; };
  el.addEventListener('pointerdown', e => {
    if (e.button > 0) return;
    fired = false; x = e.clientX; y = e.clientY; stop();
    t = setTimeout(() => { t = 0; fired = true; navigator.vibrate?.(18); fn(e); }, ms);
  });
  el.addEventListener('pointermove', e => { if (t && Math.hypot(e.clientX - x, e.clientY - y) > 8) stop(); });
  ['pointerup', 'pointercancel', 'pointerleave'].forEach(k => el.addEventListener(k, stop));
  el.addEventListener('click', e => { if (fired) { e.preventDefault(); e.stopPropagation(); fired = false; } }, true);
  el.addEventListener('contextmenu', e => e.preventDefault());
}
