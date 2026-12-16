// أدوات واجهة المجتمع (2.6) كما في ملف التصميم «مجتمع مدار 5»: الأيقونات، الصورة الرمزية بمدارها،
// النافذة السفلية، القائمة الصغيرة، شريط الإشعار مع التراجع، الاهتزاز والصوت، وورقة الإبلاغ.
// كل صنف يبدأ بـ c- (public/css/community.css)، والطبقات العائمة في حاوية واحدة على body.
import { S, saveSetting } from '../store.js';
import { html, raw, put, $, $$, esc } from '../ui.js';
import { report as sendReport, REPORT_KINDS, ms } from '../social.js';
import { backHooks } from '../native.js';

// ---- الأيقونات: مسارات ملف التصميم ----
const PATHS = {
  mute: 'M11 5 6 9H3v6h3l5 4zM22 9l-6 6M16 9l6 6', fire: 'M12 3c1 4 5 5 5 10a5 5 0 0 1-10 0c0-2 1-3 2-4 0 2 1 3 2 3 0-3-1-5 1-9z',
  heart: 'M12 20s-7-4.5-7-10a4 4 0 0 1 7-2.5A4 4 0 0 1 19 10c0 5.5-7 10-7 10z', chat: 'M4 5h16v11H9l-5 4z', mark: 'M6 3h12v18l-6-4-6 4z',
  plus: 'M12 5v14M5 12h14', x: 'M6 6l12 12M18 6L6 18', send: 'M4 12l16-8-6 16-3-7z', user: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21c0-4 3.5-6 8-6s8 2 8 6',
  bell: 'M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9M10.3 21a2 2 0 0 0 3.4 0', edit: 'M17 3a2.8 2.8 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5z',
  doc: 'M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9zM14 3v6h6M8 13h8M8 17h5', clock: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 2',
  shield: 'M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z', ban: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM5.6 5.6l12.8 12.8',
  help: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM9.1 9a3 3 0 0 1 5.8 1c0 2-3 3-3 3M12 17h.01', mega: 'M3 10v4h4l8 5V5L7 10zM18.5 8.5a5 5 0 0 1 0 7',
  moon: 'M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z', volume: 'M11 5 6 9H2v6h4l5 4zM15.5 8.5a5 5 0 0 1 0 7M19 5a10 10 0 0 1 0 14', vibrate: 'M8 3h8v18H8zM4 8v8M20 8v8',
  globe: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18', lock: 'M5 11h14v10H5zM8 11V7a4 4 0 0 1 8 0v4',
  crown: 'M3 7l4 4 5-6 5 6 4-4-2 11H5z', check: 'M5 12l5 5L20 7', trophy: 'M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0zM7 6H4a3 3 0 0 0 3 4M17 6h3a3 3 0 0 1-3 4',
  key: 'M7.5 20a4.5 4.5 0 1 0 0-9 4.5 4.5 0 0 0 0 9zM10.7 12.3 21 2M16 7l3 3M18.5 4.5l2 2', image: 'M3 5h18v14H3zM3 16l5-5 4 4 3-3 6 6M15.5 9.5h.01',
  camera: 'M3 8h4l2-3h6l2 3h4v12H3zM12 17a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z', pin: 'M12 17v5M9 3h6l-1 5 3 3v2H7v-2l3-3z', flag: 'M5 22V4M5 4h13l-2.5 4.5L18 13H5',
  trash: 'M3 6h18M8 6V4h8v2M6 6l1 15h10l1-15M10 11v6M14 11v6', users: 'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM2 21c0-4 3-6 7-6s7 2 7 6M16 3.1a4 4 0 0 1 0 7.8M22 21c0-3-1.7-5-4-5.7',
  eye: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z', text: 'M4 7V4h16v3M9 20h6M12 4v16',
  smile: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM8 14s1.5 2 4 2 4-2 4-2M9 9h.01M15 9h.01', palette: 'M12 21a9 9 0 1 1 9-9c0 2-1.5 3-3.5 3H15a2 2 0 0 0-1.5 3.3A1.8 1.8 0 0 1 12 21zM7.5 11h.01M10 7h.01M15 7h.01',
  minus: 'M5 12h14', rotate: 'M21 12a9 9 0 1 1-3-6.7L21 8M21 3v5h-5', layers: 'M12 3l9 5-9 5-9-5zM3 13l9 5 9-5', frame: 'M3 3h18v18H3zM7 7h10v10H7z',
  dots: 'M5 12h.01M12 12h.01M19 12h.01', quote: 'M3 21c3 0 7-1 7-8V5H3v8h4M14 21c3 0 7-1 7-8V5h-7v8h4', leave: 'M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4M10 17l-5-5 5-5M5 12h11',
  search: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM21 21l-4.3-4.3', chev: 'M15 6l-6 6 6 6', copy: 'M9 9h11v11H9zM5 15V4h11', gold: 'M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z',
  live: 'M12 13a1 1 0 1 0 0-2 1 1 0 0 0 0 2zM8.5 8.5a5 5 0 0 0 0 7M15.5 8.5a5 5 0 0 1 0 7M5.6 5.6a9 9 0 0 0 0 12.8M18.4 5.6a9 9 0 0 1 0 12.8',
};
export const ic = (n, s = 18) => raw(`<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${n === 'dots' ? 3 : 2}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${PATHS[n] || ''}"/></svg>`);

// ---- الأرقام والأوقات: أرقام إنجليزية، والتاريخ 2026/12/15 ----
const p2 = n => String(n).padStart(2, '0');
const D = t => (t?.toDate ? t.toDate() : new Date(typeof t === 'number' ? t : ms(t) || t));
export const dnum = t => { const d = D(t); return `${d.getFullYear()}/${p2(d.getMonth() + 1)}/${p2(d.getDate())}`; };
export const clk = t => { const d = D(t), h = d.getHours(); return `${h % 12 || 12}:${p2(d.getMinutes())} ${h < 12 ? 'ص' : 'م'}`; };
export function ago(t) {
  const a = Math.max(0, Math.floor((Date.now() - (ms(t) || Date.now())) / 6e4));
  return a < 1 ? 'الآن' : a < 60 ? `قبل ${a} د` : a < 1440 ? `قبل ${Math.floor(a / 60)} س` : a < 10080 ? `قبل ${Math.floor(a / 1440)} يوم` : dnum(ms(t));
}
/** المدة الباقية بالعربية: بعد يومين، بعد 5 س */
export function left(t) {
  const x = ms(t) - Date.now(), d = Math.floor(x / 864e5), h = Math.floor(x / 36e5);
  return d >= 1 ? 'بعد ' + (d === 1 ? 'يوم' : d === 2 ? 'يومين' : `${d} أيام`) : h >= 1 ? `بعد ${h} س` : `بعد ${Math.max(1, Math.floor(x / 6e4))} د`;
}
export const plural = (n, [one, two, few, many]) => (n === 1 ? one : n === 2 ? two : n <= 10 ? `${n} ${few}` : `${n} ${many}`);

// ---- الصورة الرمزية بمدارها ----
const phKey = (p, uid) => (!uid ? '' : p?.photo ? `${uid}:${p.photo}` : p?.photo === 0 ? '' : `${uid}:?`);
/**
 * p: { uid, avatar, photo }. ring: 'new' | 'seen' | '' (دون مدار). add: زر «قصتي».
 * الصورة تُرسم من photo.js على العنصر .av[data-ph]
 */
export function av(p, { size = 48, ring = '', add = false } = {}) {
  const nr = !ring && !add, seen = ring === 'seen';
  const orbit = nr ? '' : `<svg viewBox="0 0 56 56"><circle cx="28" cy="28" r="25" fill="none" stroke="${seen ? 'var(--cm-mu)' : 'var(--cm-acc)'}" stroke-width="3" stroke-dasharray="137 20" transform="rotate(-90 28 28)"/><circle cx="9.8" cy="10.9" r="4.5" fill="${seen ? 'var(--cm-mu)' : 'var(--cm-gl)'}"/></svg>`;
  const uid = p?.uid || p?.id || '';
  const face = add ? `<b>${ic('plus', 20)}</b>` : `<span class="av c-f" data-ph="${esc(phKey(p, uid))}"><b class="e">${esc(p?.avatar || '🧑‍🚀')}</b></span>`;
  return raw(`<span class="c-av${add ? ' c-add' : ''}${nr ? ' c-nr' : ''}" style="width:${size}px;height:${size}px;font-size:${Math.max(13, Math.round(size * 0.42))}px">${orbit}${face}</span>`);
}

// ---- الطبقة العائمة ----
let L = null;
export function layer() {
  if (L?.isConnected) return L;
  L = document.createElement('div');
  L.className = 'cmx c-layer';
  L.innerHTML = '<div class="c-shade"></div><div class="c-sheet" role="dialog" aria-modal="true"></div><div id="c-pk"></div><div id="c-mnu" role="menu"></div><div id="c-ts" aria-live="polite"></div><div id="c-chat"></div><div id="c-story"></div><div id="c-ed"></div>';
  document.body.append(L);
  $('.c-shade', L).addEventListener('click', () => shut());
  // نقرة خارج القائمة الصغيرة أو لوحة التفاعلات تغلقهما
  document.addEventListener('click', e => {
    if (!e.target.closest?.('#c-pk')) $('#c-pk', L)?.classList.remove('c-on');
    if (!e.target.closest?.('#c-mnu')) $('#c-mnu', L)?.classList.remove('c-on');
  }, true);
  document.addEventListener('scroll', () => { $('#c-mnu', L)?.classList.remove('c-on'); $('#c-pk', L)?.classList.remove('c-on'); }, true);
  $('.c-sheet', L).addEventListener('click', e => { if (e.target.closest('[data-shut]')) shut(); });
  // زر الرجوع في الهاتف وEsc يغلقان الأعلى أولاً: القائمة، ثم النافذة، ثم المحرر والقصة والمحادثة
  backHooks.push(closeTop);
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && closeTop()) e.preventDefault(); });
  return L;
}
export const $L = q => $(q, layer());
/** طبقات الشاشة الكاملة بالترتيب: { sel, close } */
const full = [];
export const fullLayer = (sel, close) => { if (!full.some(f => f.sel === sel)) full.push({ sel, close }); };
const isOn = q => !!L?.querySelector(q)?.classList.contains('c-on');
export function closeTop() {
  if (!L?.isConnected) return false;
  for (const q of ['#c-mnu', '#c-pk']) if (isOn(q)) { $(q, L).classList.remove('c-on'); return true; }
  if (isOn('.c-sheet.c-up')) { shut(); return true; }
  for (const sel of ['#c-ed', '#c-story', '#c-chat']) {
    if (!isOn(sel)) continue;
    const f = full.find(x => x.sel === sel);
    if (f) { f.close(); return true; }
  }
  if (isOn('.c-sheet')) { shut(); return true; }
  return false;
}
/** يغلق كل شيء عند مغادرة المجتمع */
export function closeAll() {
  if (!L?.isConnected) return;
  $$('#c-mnu, #c-pk', L).forEach(e => e.classList.remove('c-on'));
  if (isOn('.c-sheet')) shut();
  for (const f of full) if (isOn(f.sel)) f.close();
}

// ---- النافذة السفلية ----
let onShut = null;
/** يفتح النافذة: h محتواها، cls أصناف إضافية (tall، up). closed تُستدعى عند إغلاقها. يعيد عنصر النافذة */
export function open(h, cls = '', closed = null) {
  const sh = $L('.c-sheet'), sd = $L('.c-shade'), prev = onShut;
  onShut = null; prev?.();
  sh.className = `c-sheet ${cls.split(' ').filter(Boolean).map(c => `c-${c}`).join(' ')}`;
  sh.onclick = null; sh.oninput = null; sh.onkeydown = null; sh.scrollTop = 0;
  put(sh, html`<div class="c-grab"></div>${h}`);
  sh.classList.add('c-on'); sd.classList.add('c-on'); sd.classList.toggle('c-up', /\bup\b/.test(cls));
  onShut = closed;
  return sh;
}
export function shut() {
  const sh = $L('.c-sheet');
  if (!sh.classList.contains('c-on')) return;
  sh.classList.remove('c-on'); $L('.c-shade').classList.remove('c-on', 'c-up');
  const f = onShut; onShut = null; f?.();
}
export const sheetOpen = () => $L('.c-sheet').classList.contains('c-on');
/** رأس النافذة: عنوان وزر إغلاق، وزر رجوع اختياري */
export const sh = (title, backBtn = false) => html`<div class="c-sh"><div style="display:flex;align-items:center;gap:8px">${backBtn ? html`<button class="c-x" data-bk aria-label="رجوع">→</button>` : ''}<h2>${title}</h2></div><button class="c-x" data-shut aria-label="إغلاق">${ic('x', 16)}</button></div>`;

// ---- القائمة الصغيرة ----
/** items: [[key, icon, text, danger]]. pick(key) */
export function showMenu(anchor, items, pick) {
  const m = $L('#c-mnu'), r = anchor.getBoundingClientRect();
  put(m, html`${items.filter(Boolean).map(([a, i, t, dg]) => html`<button class="${dg ? 'c-dg' : ''}" data-mk="${a}" role="menuitem"><span>${ic(i, 16)}</span>${t}</button>`)}`);
  m.classList.add('c-on');
  const w = m.offsetWidth, h = m.offsetHeight;
  m.style.left = `${Math.max(8, Math.min(innerWidth - w - 8, r.left))}px`;
  m.style.top = `${r.bottom + h + 12 > innerHeight ? r.top - h - 4 : r.bottom + 4}px`;
  $$('[data-mk]', m).forEach(b => { b.onclick = e => { e.stopPropagation(); m.classList.remove('c-on'); pick(b.dataset.mk); }; });
}

// ---- شريط الإشعار مع التراجع ----
let tt;
export function toast(msg, act = '', fn = null) {
  const t = $L('#c-ts');
  clearTimeout(tt);
  put(t, html`<div>${msg}${act ? html`<button data-tf>${act}</button>` : ''}</div>`);
  const b = $('[data-tf]', t);
  if (b) b.onclick = () => { put(t, ''); fn?.(); };
  tt = setTimeout(() => put(t, ''), 4200);
}

// ---- اهتزاز خفيف وصوت قصير (من «المزيد ← التفضيلات») ----
export const prefs = () => ({ snd: true, vib: true, defer: true, onl: true, rcpt: true, ...(S.priv?.settings?.cm || {}) });
export const savePref = patch => saveSetting({ cm: { ...prefs(), ...patch } });
let ac;
export function fx(t = 'ok') {
  const p = prefs();
  if (p.vib) try { navigator.vibrate?.(t === 'off' ? 8 : 14); } catch { /* */ }
  if (!p.snd) return;
  try {
    ac = ac || new (window.AudioContext || window.webkitAudioContext)();
    if (ac.state === 'suspended') ac.resume();
    const o = ac.createOscillator(), g = ac.createGain(), n = ac.currentTime, f = t === 'off' ? 400 : t === 'tap' ? 520 : 700;
    o.type = 'sine'; o.frequency.setValueAtTime(f, n); o.frequency.exponentialRampToValueAtTime(t === 'off' ? f * 0.7 : f * 1.5, n + 0.07);
    g.gain.setValueAtTime(0.0001, n); g.gain.exponentialRampToValueAtTime(0.07, n + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, n + 0.13);
    o.connect(g); g.connect(ac.destination); o.start(n); o.stop(n + 0.14);
  } catch { /* */ }
}
export const bump = e => { if (!e) return; e.classList.remove('c-pop'); void e.offsetWidth; e.classList.add('c-pop'); };

// ---- الإبلاغ: سبب إلزامي وتوضيح اختياري ----
/** what: نص («تعليق»)، info: { type, ref, uid, name, content }. after: بعد الإرسال */
export function reportSheet(what, info, after = null) {
  const d = open(html`${sh(`إبلاغ عن ${what}`)}<div class="c-pm" style="margin:0 0 6px">اختر السبب</div>
    <div class="c-lst">${REPORT_KINDS.map((k, i) => html`<button class="c-rr" data-rk="${i}"><i></i>${k}</button>`)}</div>
    <textarea class="c-in" id="c-rpx" rows="2" maxlength="800" style="resize:none" placeholder="توضيح (اختياري)"></textarea>
    <p class="c-pm">يصل البلاغ إلى مشرفي المجتمع فقط، ولا يعرف صاحب المحتوى من أبلغ.</p><button class="c-btn" id="c-rps" disabled>إرسال البلاغ</button>`, 'up');
  let kind = '';
  $$('[data-rk]', d).forEach(b => { b.onclick = () => { $$('.c-rr', d).forEach(x => x.classList.toggle('c-on', x === b)); kind = REPORT_KINDS[+b.dataset.rk]; $('#c-rps', d).disabled = false; fx('tap'); }; });
  $('#c-rps', d).onclick = async () => {
    const btn = $('#c-rps', d); btn.disabled = true;
    try {
      await sendReport({ ...info, kind, note: $('#c-rpx', d).value.trim() });
      shut(); fx('ok'); toast('وصل البلاغ إلى مشرفي المجتمع، وتصلك نتيجة مراجعته في الإشعارات');
      after?.();
    } catch (e) { btn.disabled = false; toast(e?.message || 'تعذر إرسال البلاغ.'); }
  };
}

/** خطأ عملية بنص مفهوم */
export const errText = e => (e?.code === 'permission-denied' ? 'لا تملك صلاحية هذا الإجراء.' : e?.code === 'unavailable' ? 'لا يوجد اتصال. حاول بعد قليل.' : e?.message || 'حدث خطأ. حاول مرة أخرى.');
/** ينفذ ويعرض الخطأ في الشريط */
export async function run(fn, okMsg = '') {
  try { const r = await fn(); if (okMsg) toast(okMsg); return r ?? true; } catch (e) { fx('off'); toast(errText(e)); return undefined; }
}

/** ضغط مطول على عنصر داخل root: fn(el)، والنقرة التي تليه لا تُحسب */
export function longPress(root, sel, fn, wait = 420) {
  let t = 0, fired = 0, x0 = 0, y0 = 0;
  root.addEventListener('pointerdown', e => {
    const el = e.target.closest(sel); if (!el || !root.contains(el)) return;
    clearTimeout(t); fired = 0; x0 = e.clientX; y0 = e.clientY;
    t = setTimeout(() => { fired = Date.now(); fx('tap'); fn(el); }, wait);
  });
  const stop = () => clearTimeout(t);
  root.addEventListener('pointerup', stop); root.addEventListener('pointercancel', stop);
  root.addEventListener('pointermove', e => { if (Math.abs(e.clientX - x0) + Math.abs(e.clientY - y0) > 8) stop(); });
  root.addEventListener('contextmenu', e => { if (e.target.closest(sel)) e.preventDefault(); });
  root.addEventListener('click', e => { if (fired && Date.now() - fired < 900 && e.target.closest(sel)) { fired = 0; e.stopImmediatePropagation(); e.preventDefault(); } }, true);
}
/** نص مع الوسوم أزراراً: يُهرَّب كل جزء */
export const withTags = t => raw(String(t || '').split(/(#[\p{L}\p{N}_]+)/u).map((x, i) => (i % 2 ? `<button class="c-tg" data-tag="${esc(x.slice(1))}">${esc(x)}</button>` : esc(x))).join(''));
/** الاسم المختصر: @معرّف تيليغرام أو الرمز */
export const hd = p => (p?.tg ? `@${p.tg}` : p?.tag || '');
