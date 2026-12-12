import { S } from '../store.js';
import { R } from '../ops.js';
import { db, doc, getDoc, collection, query, orderBy, limit, startAfter, getDocs, onSnapshot, updateDoc, writeBatch } from '../fb.js';
import { $, $$, html, put, head, empty, icon, ago, busy, dateStr, timeStr, share, sheet, num } from '../ui.js';
import { channelName } from '../app.js';

// مصدر الإشعار كما يظهر للطالب
const SRC = { info: ['الإدارة', 'bell'], warn: ['تنبيه من الإدارة', 'shield'], star: ['النجوم', 'star'], support: ['الدعم', 'help'], prize: ['الجوائز', 'gift'], result: ['النتائج', 'trophy'], duel: ['التحديات', 'swords'] };
const PAGE = 8;

export default async function (root, [tab = 'all'], ctx) {
  put(root, html`${head('التبليغات')}<div class="seg"><a href="#/news" ${tab !== 'inbox' ? 'aria-current' : ''}>قناة التليجرام</a><a href="#/news/inbox" ${tab === 'inbox' ? 'aria-current' : ''}>الخاصة بك</a></div><div id="c"><div class="sk"></div></div>`);
  const c = $('#c', root);
  if (tab === 'inbox') return inbox(c, ctx);
  return channel(c, ctx);
}

// قناة البوت الرئيسية نفسها (شرط الاشتراك الإجباري)، بشكل القناة في تيليغرام: رأسها، وخلفية المحادثة،
// والأحدث في الأسفل، وتاريخ كل يوم. كل منشور يُعرض بعارض تيليغرام الرسمي للمنشورات، فيراه الطالب كما هو
// بصوره ومقاطعه وتفاعلاته ومشاهداته، ويفتحه في تيليغرام ليتفاعل ويعلّق. العارض يحسب المشاهدة كما يحسبها المتصفح.
// أرقام المنشورات من مجموعة channel التي يكتبها البوت عند كل نشر، وما قبلها يُتصفح برقم المنشور تنازلياً.
const dayKey = t => { const d = t?.toDate?.(); return d ? d.toLocaleDateString('en-CA', { timeZone: 'Asia/Baghdad' }) : ''; };
const dayLabel = t => {
  const k = dayKey(t), now = new Date(), y = new Date(now - 864e5), f = d => d.toLocaleDateString('en-CA', { timeZone: 'Asia/Baghdad' });
  return k === f(now) ? 'اليوم' : k === f(y) ? 'أمس' : t.toDate().toLocaleDateString('ar-IQ-u-nu-latn', { day: 'numeric', month: 'long', ...(k.slice(0, 4) === f(now).slice(0, 4) ? {} : { year: 'numeric' }), timeZone: 'Asia/Baghdad' });
};
const subs = n => (n === 1 ? 'مشترك واحد' : n === 2 ? 'مشتركان' : n <= 10 ? `${num(n)} مشتركين` : `${num(n)} مشترك`);

async function channel(c, { off, alive }) {
  const name = await channelName(), meta = (await getDoc(doc(db, 'config', 'channel')).catch(() => null))?.data?.() || {};
  if (!alive()) return;
  localStorage.setItem('newsSeen', String(Date.now()));
  const dark = document.documentElement.dataset.theme === 'dark' || matchMedia('(prefers-color-scheme: dark)').matches && !document.documentElement.dataset.theme;
  const title = meta.title || `@${name}`, url = `https://t.me/${name}`;
  put(c, html`<section class="tgc" aria-label="قناة ${title}">
    <header class="tgc-head"><span class="tgc-av" aria-hidden="true">${icon('mark')}</span>
      <div class="grow"><b>${title}</b><small>${meta.members ? subs(meta.members) : `@${name}`}</small></div>
      <a class="btn s" href="${url}" target="_blank" rel="noopener">${icon('tg', 'sm')}فتح</a></header>
    <div id="pin"></div>
    <div class="tgc-wall" id="wall"><div class="tgc-list" id="posts"><div class="sk"></div><div class="sk"></div></div><div class="tgc-top" id="top"><button class="tgc-pill" id="more" hidden>منشورات أقدم</button></div></div>
    <a class="tgc-foot" href="${url}" target="_blank" rel="noopener">${icon('tg', 'sm')}للتعليق والتفاعل افتح القناة في تيليغرام</a>
  </section>`);

  // تبليغات الإدارة التي لم تُرسل إلى القناة، وما ثبّتته الإدارة: شريط «رسالة مثبتة» كما في تيليغرام
  off(onSnapshot(query(collection(db, 'announcements'), orderBy('at', 'desc'), limit(30)), s => {
    const v = s.docs.map(d => d.data({ serverTimestamps: 'estimate' })).filter(x => !x.toTelegram || x.pinned).sort((a, b) => b.pinned - a.pinned).slice(0, 5);
    put($('#pin', c), v.length ? html`<button class="tgc-pin" id="pinb"><span class="tgc-bar" aria-hidden="true"></span><span class="grow"><b>${v.length > 1 ? `من إدارة مدار (${num(v.length)})` : 'من إدارة مدار'}</b><small>${v[0].title}</small></span>${icon('bookmark', 'sm')}</button>` : '');
    $('#pinb', c)?.addEventListener('click', () => sheet('من إدارة مدار', html`<div class="stack">${v.map(x => html`<article class="card stack"><div class="row sb"><h3>${x.title}</h3><span class="row">${x.pinned ? html`<span class="tag g">مثبت</span>` : ''}<span class="tag">${x.kind}</span></span></div><p class="pre">${x.body}</p><small class="mut">${x.at ? `${dateStr(x.at)}، ${timeStr(x.at)}` : ''}</small></article>`)}</div>`));
  }));

  const box = $('#posts', c), more = $('#more', c), wall = $('#wall', c);
  let last = null, low = 0, done = false, first = true, lastDay = '';
  const frames = new Map(); // نافذة العارض ← غلافها

  // القائمة معكوسة (column-reverse): أول عنصر يظهر في الأسفل، فالأحدث أسفل والأقدم يُضاف فوقه، ويبقى العرض ملتصقاً بالأسفل
  const card = (ch, id) => {
    const w = document.createElement('article');
    w.className = 'tgpost';
    const u = `https://t.me/${ch}/${id}`;
    put(w, html`<iframe src="${u}?embed=1&userpic=false${dark ? '&dark=1' : ''}" title="منشور ${id} في قناة ${ch}" loading="lazy" scrolling="no"></iframe>
      <div class="tgpost-act"><a href="${u}" target="_blank" rel="noopener">${icon('tg', 'sm')}تعليق</a><button data-sh="${u}" aria-label="مشاركة المنشور">${icon('share', 'sm')}</button></div>`);
    frames.set($('iframe', w), w);
    $('[data-sh]', w).onclick = e => share(`منشور من قناة @${ch}`, e.currentTarget.dataset.sh);
    return w;
  };
  const sep = label => { const d = document.createElement('div'); d.className = 'tgc-day'; put(d, html`<span>${label}</span>`); return d; };
  // تاريخ اليوم فوق أول منشور منه: يُضاف عند الانتقال إلى يوم أقدم، ومرة أخيرة فوق أقدم منشور معروض
  const add = (x, ch) => {
    const k = dayKey(x.at);
    if (lastDay && k && k !== lastDay) box.append(sep(lastLabel));
    box.append(card(ch, x.id));
    if (k) { lastDay = k; lastLabel = dayLabel(x.at); }
  };
  let lastLabel = '';

  // العارض يرسل ارتفاعه بعد التحميل. المنشور المحذوف أو غير الموجود يُظهر رسالة قصيرة فنخفيه
  const msg = e => {
    if (e.origin !== 'https://t.me') return;
    let d = e.data;
    try { if (typeof d === 'string') d = JSON.parse(d); } catch { return; }
    if (d?.event !== 'resize' || !d.height) return;
    for (const [f, w] of frames) if (f.contentWindow === e.source) {
      f.style.height = `${d.height}px`;
      w.classList.add('ok');
      if (d.height < 90) w.hidden = true;
    }
  };
  window.addEventListener('message', msg);
  off(() => window.removeEventListener('message', msg));

  const top = () => { $('.tgc-day.first', box)?.remove(); if (lastLabel) { const d = sep(lastLabel); d.classList.add('first'); box.append(d); } };
  async function page() {
    if (!done) {
      const base = [collection(db, 'channel'), orderBy('id', 'desc')];
      const s = await getDocs(query(...base, ...(last ? [startAfter(last)] : []), limit(PAGE)));
      if (!alive()) return;
      if (first) { box.textContent = ''; first = false; }
      $('.tgc-day.first', box)?.remove();
      s.docs.forEach(d => { const x = d.data(); add(x, x.chat || name); low = low ? Math.min(low, x.id) : x.id; });
      top();
      last = s.docs.at(-1) || last;
      if (s.size < PAGE) done = true;
      if (s.size) { more.hidden = false; return; }
    }
    if (first) { box.textContent = ''; first = false; }
    if (low <= 1) {
      more.hidden = true;
      if (!box.children.length) put(box, html`<div class="tgc-empty">${empty('tg', 'لا منشورات بعد', 'تظهر هنا منشورات القناة عندما ينشر فيها المشرفون أو البوت.', html`<a class="btn" href="${url}" target="_blank" rel="noopener">فتح القناة</a>`)}</div>`);
      return;
    }
    // ما نُشر قبل أن يبدأ البوت بتسجيل المنشورات
    $('.tgc-day.first', box)?.remove(); lastLabel = '';
    for (let i = 0; i < PAGE && low > 1; i++) box.append(card(name, --low));
    more.hidden = low <= 1;
  }
  more.onclick = e => busy(e.currentTarget, page);
  // يُحمَّل الأقدم وحده عند الوصول إلى أعلى القائمة
  if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver(es => { if (es.some(x => x.isIntersecting) && !more.hidden && !more.disabled) busy(more, page); }, { root: wall, rootMargin: '300px 0px 0px 0px' });
    io.observe($('#top', c)); off(() => io.disconnect());
  }
  await busy(null, page);
}

function inbox(c, { off, go }) {
  off(onSnapshot(query(R.subs(S.uid, 'inbox'), orderBy('at', 'desc'), limit(100)), s => {
    const un = s.docs.filter(d => !d.data().read);
    put(c, s.size ? html`<div class="stack">${un.length ? html`<div class="row end"><button class="btn s" id="ra">تعليم الكل كمقروء</button></div>` : ''}<div class="card">${s.docs.map(d => { const x = d.data(), [src, ic] = SRC[x.type] || SRC.info; return html`<button class="li nt ${x.read ? '' : 'unread'}" data-i="${d.id}">${icon(ic, x.read ? 'mut' : 'gold')}<span class="grow"><b>${x.title}</b><small class="nb">${x.body}</small><small>${src} · ${dateStr(x.at)} ${timeStr(x.at)}${x.url?.startsWith('#/') ? ' · اضغط للفتح' : ''}</small></span>${x.read ? html`<small>${ago(x.at)}</small>` : html`<span class="dot" aria-label="غير مقروء"></span>`}</button>`; })}</div></div>` : empty('bell', 'صندوقك فارغ', 'تصلك هنا إعلانات الإدارة الخاصة بك، ونتائج تحدياتك وجوائزك، وردود الدعم.'));
    $('#ra', c)?.addEventListener('click', e => busy(e.target, () => { const b = writeBatch(db); un.forEach(d => b.update(d.ref, { read: true })); return b.commit(); }));
    $$('[data-i]', c).forEach(b => { b.onclick = () => { const d = s.docs.find(x => x.id === b.dataset.i); if (!d.data().read) updateDoc(d.ref, { read: true }); if (d.data().url?.startsWith('#/')) go(d.data().url); }; });
  }));
}
