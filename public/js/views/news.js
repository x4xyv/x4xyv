import { S } from '../store.js';
import { R } from '../ops.js';
import { db, collection, query, orderBy, limit, startAfter, getDocs, onSnapshot, updateDoc, writeBatch } from '../fb.js';
import { $, $$, html, put, head, empty, icon, ago, busy, dateStr, timeStr, share } from '../ui.js';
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

// قناة البوت الرئيسية نفسها (شرط الاشتراك الإجباري). كل منشور يُعرض بعارض تيليغرام الرسمي للمنشورات،
// فيراه الطالب كما هو في القناة بصوره ومقاطعه وتفاعلاته، ويفتحه في تيليغرام ليتفاعل ويعلّق.
// أرقام المنشورات من مجموعة channel التي يكتبها البوت عند كل نشر، وما قبلها يُتصفح برقم المنشور تنازلياً.
async function channel(c, { off, alive }) {
  const name = await channelName();
  if (!alive()) return;
  localStorage.setItem('newsSeen', String(Date.now()));
  const dark = document.documentElement.dataset.theme === 'dark';
  put(c, html`<div class="stack lg"><div id="app-news"></div>
    <section class="card row sb chan"><div class="row nw">${icon('tg')}<div><h2>@${name}</h2><p class="mut sm">القناة الرئيسية لمدار. الاشتراك فيها شرط لاستعمال التطبيق والبوت.</p></div></div><a class="btn s" href="https://t.me/${name}" target="_blank" rel="noopener">فتح القناة</a></section>
    <div class="stack" id="posts"><div class="sk"></div><div class="sk"></div></div>
    <button class="btn block" id="more" hidden>عرض منشورات أقدم</button>
    <p class="mut sm center">للتفاعل والتعليق اضغط «فتح في تيليغرام» تحت المنشور.</p></div>`);

  // تبليغات الإدارة التي لم تُرسل إلى القناة، وما ثبّتته الإدارة، تبقى أعلى القناة
  off(onSnapshot(query(collection(db, 'announcements'), orderBy('at', 'desc'), limit(30)), s => {
    const v = s.docs.map(d => d.data({ serverTimestamps: 'estimate' })).filter(x => !x.toTelegram || x.pinned).sort((a, b) => b.pinned - a.pinned).slice(0, 5);
    put($('#app-news', c), v.length ? html`<section class="stack"><h2>من إدارة مدار</h2>${v.map(x => html`<article class="card"><div class="row sb"><h3>${x.title}</h3><span class="row">${x.pinned ? html`<span class="tag g">مثبت</span>` : ''}<span class="tag">${x.kind}</span></span></div><p style="white-space:pre-wrap;margin-block:8px">${x.body}</p><small class="mut">${x.by}، ${ago(x.at)}</small></article>`)}</section>` : '');
  }));

  const box = $('#posts', c), more = $('#more', c);
  let last = null, low = 0, done = false, first = true;
  const frames = new Map(); // نافذة العارض ← غلافها

  const card = (ch, id) => {
    const w = document.createElement('article');
    w.className = 'card tgpost';
    const url = `https://t.me/${ch}/${id}`;
    put(w, html`<iframe src="${url}?embed=1&userpic=false${dark ? '&dark=1' : ''}" title="منشور ${id} في قناة ${ch}" loading="lazy" scrolling="no"></iframe>
      <div class="row sb"><a class="btn s" href="${url}" target="_blank" rel="noopener">${icon('tg', 'sm')}فتح في تيليغرام</a><button class="ib" data-sh="${url}" aria-label="مشاركة المنشور">${icon('share', 'sm')}</button></div>`);
    frames.set($('iframe', w), w);
    $('[data-sh]', w).onclick = e => share(`منشور من قناة @${ch}`, e.currentTarget.dataset.sh);
    return w;
  };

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

  async function page() {
    if (!done) {
      const base = [collection(db, 'channel'), orderBy('id', 'desc')];
      const s = await getDocs(query(...base, ...(last ? [startAfter(last)] : []), limit(PAGE)));
      if (!alive()) return;
      if (first) { box.textContent = ''; first = false; }
      s.docs.forEach(d => { const x = d.data(); box.append(card(x.chat || name, x.id)); low = low ? Math.min(low, x.id) : x.id; });
      last = s.docs.at(-1) || last;
      if (s.size < PAGE) done = true;
      if (s.size) { more.hidden = false; return; }
    }
    if (first) { box.textContent = ''; first = false; }
    if (low <= 1) {
      more.hidden = true;
      if (!box.children.length) put(box, empty('tg', 'لا منشورات بعد', 'تظهر هنا منشورات القناة عندما ينشر فيها المشرفون أو البوت.', html`<a class="btn" href="https://t.me/${name}" target="_blank" rel="noopener">فتح القناة</a>`));
      return;
    }
    // ما نُشر قبل أن يبدأ البوت بتسجيل المنشورات
    for (let i = 0; i < PAGE && low > 1; i++) box.append(card(name, --low));
    more.hidden = low <= 1;
  }
  more.onclick = e => busy(e.currentTarget, page);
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
