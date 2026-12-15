// يوتيوب مدار: الفيديوهات (بحث تعليمي وقنوات وقوائم ومكتبة عامة) والمفضلين والسجل، ومشغّل بأدوات تحته.
import { S, on, saveSetting, liveVis } from '../store.js';
import { R, sessionState, startSession, OpError } from '../ops.js';
import { syncSeasons } from '../compete.js';
import { SUBJECTS } from '../econ.js';
import { db, collection, getDoc, getDocs, query, where, orderBy, limit, setDoc, deleteDoc, addDoc, serverTimestamp } from '../fb.js';
import { $, $$, html, put, head, empty, icon, form, busy, ask, mmss, hm, bar, toast, ago, errText, dots, choose } from '../ui.js';
import { back } from '../parts.js';
import { saveTo, folderOf } from '../folders.js';
import { askBotChallenge } from '../guard.js';
import { native } from '../native.js';
import * as Y from '../yt.js';
import { stopAmbient } from '../ambient.js';
// قبل بدء الجلسة تُثبَّت بداية الموسم الرسمي إن لم تُثبت بعد، دون انتظار
const startNow = o => { syncSeasons(S.uid); return startSession(S.uid, o); };

/** يستخرج معرّف الفيديو أو قائمة التشغيل من أي رابط يوتيوب. */
export function parseYT(s) {
  const v = s.match(/(?:youtu\.be\/|[?&]v=|\/(?:embed|shorts|live)\/)([\w-]{11})/), l = s.match(/[?&]list=([\w-]{10,60})/);
  const yt = v?.[1] || (/^[\w-]{11}$/.test(s.trim()) ? s.trim() : '');
  if (!yt && !l) throw new OpError('لم أتعرف على الرابط. انسخه من زر المشاركة في يوتيوب.');
  return { yt, list: yt ? '' : l[1] };
}
/** رابط قناة أو @اسم أو معرّف ← ما يفهمه عميل يوتيوب. */
export function parseChannel(s) {
  const m = s.trim().match(/(?:^|youtube\.com\/(?:channel\/)?)(UC[\w-]{22}|@[^/?#\s]{2,60})/i);
  if (!m) throw new OpError('أدخل رابط القناة أو معرّفها مثل @name.');
  return decodeURIComponent(m[1]);
}
const isUrl = s => /(?:youtube\.com|youtu\.be)\//i.test(s);
const idOf = x => x.yt || x.list;
const cut = (s, n) => [...(s || '')].join('').slice(0, n);
const nf = new Intl.NumberFormat('ar-IQ-u-nu-latn', { notation: 'compact', maximumFractionDigits: 1 });
const recent = () => { try { return JSON.parse(localStorage.getItem('ytq') || '[]'); } catch { return []; } };
const remember = q => localStorage.setItem('ytq', JSON.stringify([q, ...recent().filter(x => x !== q)].slice(0, 8)));
const sLink = (q, f = {}) => `#/tube/search/${encodeURIComponent(q)}${Object.values(f).some(Boolean) ? `/${[f.type || 'video', f.order || 'relevance', f.dur || ''].join('/')}` : ''}`;

// ---- البطاقات ----
const meta = v => dots(v.views ? `${nf.format(v.views)} مشاهدة` : '', v.at ? ago(v.at) : '', v.lock ? 'يعمل في يوتيوب فقط' : '');
const vcard = (v, list = '') => html`<a class="vc" href="#/tube/${v.id}${list ? `/${list}` : ''}"><span class="vp"><img loading="lazy" src="${v.img || `https://i.ytimg.com/vi/${v.id}/mqdefault.jpg`}" alt="">${v.live ? html`<i class="lv">مباشر</i>` : v.dur ? html`<i class="n ltr">${mmss(v.dur)}</i>` : ''}${v.pct ? bar(v.pct) : ''}</span><b>${v.title}</b><small>${v.by}</small><small>${meta(v)}</small></a>`;
const lcard = p => html`<a class="vc" href="#/tube/pl/${p.id}"><span class="vp"><img loading="lazy" src="${p.img}" alt=""><i>${icon('list', 'sm')}${p.n ? `${p.n} فيديو` : 'قائمة'}</i></span><b>${p.title}</b><small>${p.by}</small></a>`;
const ccard = c => html`<a class="li" href="#/tube/ch/${c.id}"><img class="cav" loading="lazy" src="${c.img}" alt=""><span class="grow"><b>${c.title}</b><small>${c.subs ? `${nf.format(c.subs)} مشترك` : 'قناة'}</small></span></a>`;
const card = v => (v.kind === 'list' ? lcard(v) : v.kind === 'channel' ? ccard(v) : vcard(v));
const grid = (list, pl) => (list[0]?.kind === 'channel' ? html`<div class="card">${list.map(ccard)}</div>` : html`<div class="vg">${list.map(v => (pl ? vcard(v, pl) : card(v)))}</div>`);

/** قائمة تُحمّل صفحاتها بزر «المزيد». */
async function pages(box, load, alive, { none, pl = '' }) {
  let all = [], next = '';
  const more = async () => {
    const r = await load(next);
    if (!alive()) return true;
    const ids = new Set(all.map(x => x.id));
    all = [...all, ...r.list.filter(x => !ids.has(x.id))]; next = r.next;
    put(box, all.length ? html`${grid(all, pl)}${next ? html`<button class="btn block" data-more style="margin-top:16px">المزيد</button>` : ''}` : none);
    $('[data-more]', box)?.addEventListener('click', e => busy(e.currentTarget, more));
    return true;
  };
  put(box, html`<div class="vg">${[1, 2, 3, 4].map(() => html`<div class="sk v"></div>`)}</div>`);
  try { await more(); } catch (e) { if (alive()) put(box, html`<p class="note b">${errText(e)}</p>`); }
  return all;
}

const searchBox = (q = '') => html`<form class="yt-sf" id="sf" role="search"><div class="row nw"><span class="yt-in"><input name="q" type="search" maxlength="200" value="${q}" placeholder="ابحث في يوتيوب أو الصق رابطاً" aria-label="ابحث في يوتيوب" enterkeyhint="search"><button type="button" class="yt-sub" id="sbt" aria-label="ابحث حسب المادة" aria-expanded="false">${icon('down', 'sm')}</button></span><button class="btn pri" aria-label="بحث">${icon('search')}</button></div>
  <div class="yt-subs" id="subs" hidden><div class="chips">${SUBJECTS.map(x => html`<button type="button" class="chip" data-sub="${x}">${x}</button>`)}</div></div></form>`;
function bindSearch(root, go, f) {
  const subs = $('#subs', root), sbt = $('#sbt', root);
  sbt.onclick = () => { subs.hidden = !subs.hidden; sbt.setAttribute('aria-expanded', !subs.hidden); };
  // المادة تُضاف إلى ما كتبه الطالب، وإن لم يكتب شيئاً يُبحث عن شرحها لمرحلته
  $$('[data-sub]', subs).forEach(b => { b.onclick = () => {
    const q = $('#sf', root).elements.q.value.trim(), grade = S.me?.grade && S.me.grade !== 'أخرى' ? ` ${S.me.grade}` : '';
    const out = q && !isUrl(q) ? (q.includes(b.dataset.sub) ? q : `${q} ${b.dataset.sub}`) : `شرح ${b.dataset.sub}${grade}`;
    subs.hidden = true; remember(out); go(sLink(out, f?.()));
  }; });
  $('#sf', root).onsubmit = e => {
    e.preventDefault();
    const q = e.target.elements.q.value.trim();
    if (!q) { subs.hidden = false; sbt.setAttribute('aria-expanded', 'true'); return; }
    if (isUrl(q)) { busy(null, async () => { if (/youtube\.com\/(channel\/UC|@)/i.test(q)) { go(`#/tube/ch/${encodeURIComponent(parseChannel(q))}`); return; } const p = parseYT(q); go(`#/tube/${p.yt || (Y.ytReady() ? `pl/${p.list}` : p.list)}`); }); return; }
    remember(q); go(sLink(q, f?.()));
  };
}
const TABS = [['', 'الفيديوهات', 'video'], ['fav', 'المفضلين', 'heart'], ['history', 'السجل', 'clock']];
const HOME = 'يوتيوب مدار';
const top = (tab, q) => html`${head(HOME)}<div class="stack">${searchBox(q)}<nav class="seg ytabs" style="margin:0" aria-label="أقسام يوتيوب مدار">${TABS.map(([k, t, ic]) => html`<a href="#/tube${k && `/${k}`}" ${k === tab ? 'aria-current="page"' : ''}>${icon(ic, 'sm')}${t}</a>`)}</nav><div id="c"><div class="sk"></div></div></div>`;
const favs = async () => (await getDocs(query(R.subs(S.uid, 'favs'), orderBy('at', 'desc'), limit(200)))).docs.map(d => ({ id: d.id, ...d.data() }));
const myVideos = async () => new Map((await getDocs(query(R.subs(S.uid, 'videos'), orderBy('at', 'desc'), limit(200)))).docs.map(d => [d.id, d.data()]));
const library = async () => (await getDocs(query(collection(db, 'library'), orderBy('at', 'desc'), limit(300)))).docs.map(d => d.data());
const own = x => ({ kind: 'video', id: idOf(x), title: x.title, by: x.teacher, dur: x.dur, img: x.yt ? '' : '/icons/icon-192.png', pct: x.dur ? (x.done ? 1 : x.pos / x.dur) : 0 });

export default async function (root, args, ctx) {
  // الإعدادات تصل بعد أول لقطة عند فتح الرابط مباشرة
  for (let i = 0; i < 20 && !S.ctl && !S.ctlReady; i++) await new Promise(r => setTimeout(r, 100));
  if (!ctx.alive()) return undefined;
  const [a, ...rest] = args;
  if (a === 'search') return results(root, rest, ctx);
  if (a === 'ch') return channelPage(root, rest, ctx);
  if (a === 'pl') return listPage(root, rest[0], ctx);
  if (a === 'mine' || a === 'history' || a === 'lib') return saved(root, a === 'lib' ? 'lib' : 'history', ctx);
  if (a === 'fav') return favPage(root, ctx);
  if (a) return player(root, a, rest[0] || '', ctx);
  return home(root, ctx);
}

// ---- الرئيسية ----
async function home(root, { alive, go }) {
  put(root, top('')); bindSearch(root, go);
  const c = $('#c', root);
  put(c, html`<div class="stack lg"><div id="rc"></div>
    ${Y.ytReady() ? '' : html`<p class="note b">${S.role ? html`بحث يوتيوب يحتاج مفتاحاً مجانياً. <a href="#/admin/app">أضفه من لوحة التحكم</a>.` : 'بحث يوتيوب غير مفعّل بعد. تستطيع لصق رابط أي محاضرة في خانة البحث وتشغيلها هنا.'}</p>`}
    <section class="stack lib-row" id="lib"></section><div id="feed"></div></div>`);
  const chips = () => {
    const r = recent();
    put($('#rc', c), r.length && Y.ytReady() ? html`<section class="stack"><div class="row sb"><h2>عمليات بحثك الأخيرة</h2><button class="btn s" id="rx">مسح</button></div><div class="chips">${r.map(q => html`<a class="chip" href="${sLink(q)}">${icon('clock', 'sm')}${q}</a>`)}</div></section>` : '');
    $('#rx', c)?.addEventListener('click', () => { localStorage.removeItem('ytq'); chips(); });
  };
  chips();
  // المكتبة العامة: صف واحد يتحرك أفقياً، و«الكل» يفتحها كاملة
  library().then(lib => {
    if (!alive()) return;
    const row = lib.slice(0, 12), h = x => (x.yt ? `#/tube/${x.yt}` : `#/tube/${Y.ytReady() ? 'pl/' : ''}${x.list}`);
    put($('#lib', c), html`<div class="row sb"><h2>المكتبة العامة</h2><a class="btn s ghost" href="#/tube/lib">الكل${lib.length > row.length ? html` <span class="n">${lib.length}</span>` : ''}</a></div>
      ${row.length ? html`<div class="lib-x">${row.map(x => html`<a href="${h(x)}">${x.yt ? html`<img loading="lazy" src="https://i.ytimg.com/vi/${x.yt}/mqdefault.jpg" alt="">` : html`<span class="lib-pl">${icon('list')}</span>`}<b>${x.title}</b><small>${dots(x.teacher, x.subject)}</small></a>`)}</div>` : html`<p class="mut sm">محاضرات مختارة يضيفها فريق مدار، وتظهر هنا.</p>`}`);
  }).catch(() => {});
  const box = $('#feed', c);
  if (!Y.ytReady()) return;
  if (!Y.follows().length && !S.ctl.ytChannels?.length) { put(box, html`<p class="note">افتح قناة أي مدرّس واضغط «متابعة»، فيظهر جديده هنا وفي «المفضلين».</p>`); return; }
  put(box, html`<div class="vg">${[1, 2].map(() => html`<div class="sk v"></div>`)}</div>`);
  try {
    const f = await Y.feed();
    if (alive()) put(box, html`<div class="stack lg"><section class="stack"><h2>القنوات</h2><div class="row nw chs">${f.channels.map(x => html`<a href="#/tube/ch/${x.id}"><img class="cav" loading="lazy" src="${x.img}" alt=""><small>${x.title}</small></a>`)}</div></section>${f.list.length ? html`<section class="stack"><h2>أحدث المحاضرات</h2>${grid(f.list)}</section>` : ''}</div>`);
  } catch (e) { if (alive()) put(box, html`<p class="note b">${errText(e)}</p>`); }
}

// ---- نتائج البحث ----
async function results(root, [q = '', type = 'video', order = 'relevance', dur = ''], { alive, go }) {
  const f = { type, order, dur }, sel = (k, l, o) => html`<select data-f="${k}" aria-label="${l}">${o.map(([v, t]) => html`<option value="${v}" ${v === f[k] ? 'selected' : ''}>${t}</option>`)}</select>`;
  put(root, html`${back('#/tube', HOME)}<div class="stack">${searchBox(q)}<div class="row nw flt">${sel('type', 'النوع', [['video', 'فيديوهات'], ['playlist', 'قوائم تشغيل'], ['channel', 'قنوات']])}${sel('order', 'الترتيب', [['relevance', 'الأكثر صلة'], ['date', 'الأحدث'], ['viewCount', 'الأكثر مشاهدة'], ['rating', 'الأعلى تقييماً']])}${type === 'video' ? sel('dur', 'المدة', [['', 'كل المدد'], ['short', 'أقل من 4 دقائق'], ['medium', '4 إلى 20 دقيقة'], ['long', 'أطول من 20 دقيقة']]) : ''}</div><div id="c"></div></div>`);
  bindSearch(root, go, () => f);
  $$('[data-f]', root).forEach(s => { s.onchange = () => { f[s.dataset.f] = s.value; go(sLink(q, f)); }; });
  await pages($('#c', root), page => Y.search({ q, type, order, dur: type === 'video' ? dur : '', page }), alive, { none: empty('search', 'لا نتائج', 'جرّب كلمات أقل أو صياغة أخرى.') });
}

// ---- القناة ----
async function channelPage(root, [ref, tab = '', q = ''], { alive, go }) {
  put(root, html`${back('#/tube', HOME)}<div id="h"><div class="sk"></div></div><div id="c"></div>`);
  const c = await Y.channel(ref);
  if (!alive()) return;
  if (!c) { put(root, html`${back('#/tube', HOME)}${empty('video', 'القناة غير موجودة', 'ربما تغيّر اسمها أو حُذفت.')}`); return; }
  const base = `#/tube/ch/${c.id}`;
  put($('#h', root), html`<div class="stack" style="margin-bottom:16px"><div class="row nw"><img class="cav lg" src="${c.img}" alt=""><div class="grow"><h1>${c.title}</h1><p class="mut">${dots(c.subs && `${nf.format(c.subs)} مشترك`, `${nf.format(c.videos)} فيديو`)}</p></div></div><button class="btn" id="fl"></button>
    <form class="row nw" id="cf"><input name="q" type="search" required maxlength="120" value="${tab === 'find' ? q : ''}" placeholder="ابحث داخل القناة" aria-label="ابحث داخل القناة"><button class="btn" aria-label="بحث">${icon('search', 'sm')}</button></form>
    <div class="seg" style="margin:0"><a href="${base}" ${tab ? '' : 'aria-current'}>الفيديوهات</a><a href="${base}/lists" ${tab === 'lists' ? 'aria-current' : ''}>قوائم التشغيل</a></div></div>`);
  const fl = $('#fl', root), mark = () => { const on = Y.follows().includes(c.id); fl.className = `btn ${on ? '' : 'pri'}`; put(fl, html`${icon(on ? 'check' : 'plus', 'sm')}${on ? 'تتابعها' : 'متابعة'}`); };
  mark();
  fl.onclick = () => busy(fl, async () => {
    const f = Y.follows(), on = f.includes(c.id);
    if (!on && f.length >= 12) throw new OpError('تتابع 12 قناة، وهذا هو الحد. أزل واحدة أولاً.');
    await saveSetting({ ytFollow: on ? f.filter(x => x !== c.id) : [c.id, ...f] });
    toast(on ? 'أُزيلت من قنواتك.' : 'تظهر في «المفضلين» ويصلك جديدها في «الفيديوهات».');
  }).then(mark);
  $('#cf', root).onsubmit = e => { e.preventDefault(); go(`${base}/find/${encodeURIComponent(e.target.elements.q.value.trim())}`); };
  await pages($('#c', root), page => (tab === 'lists' ? Y.channelLists(c.id, page) : tab === 'find' ? Y.search({ q, ch: c.id, page }) : Y.listItems(c.uploads, page)), alive,
    { none: empty('video', 'لا شيء هنا بعد', 'جرّب التبويب الآخر.'), pl: tab ? '' : c.uploads });
}

// ---- قائمة التشغيل ----
async function listPage(root, id, { alive }) {
  if (!Y.ytReady()) { location.replace(`#/tube/${id}`); return; }
  put(root, html`${back('#/tube', HOME)}<div id="h"><div class="sk"></div></div><div id="c"></div>`);
  const p = await Y.playlist(id);
  if (!alive()) return;
  if (!p) { put(root, html`${back('#/tube', HOME)}${empty('list', 'القائمة غير متاحة', 'ربما حذفها صاحبها أو جعلها خاصة.')}`); return; }
  put($('#h', root), html`<header class="vh"><div><h1>${p.title}</h1><p>${dots(html`<a href="#/tube/ch/${p.ch}">${p.by}</a>`, `${p.n} فيديو`)}</p></div><button class="btn" id="sv">${icon('plus', 'sm')}حفظ القائمة</button></header>`);
  $('#sv', root).onclick = e => busy(e.currentTarget, () => setDoc(R.sub(S.uid, 'videos', id), { yt: '', list: id, title: cut(p.title, 160) || 'قائمة', teacher: cut(p.by, 80), subject: '', pos: 0, dur: 0, done: false, at: serverTimestamp() }), 'حُفظت في السجل.');
  await pages($('#c', root), page => Y.listItems(id, page), alive, { none: empty('list', 'القائمة فارغة', 'لا فيديوهات متاحة فيها.'), pl: id });
}

// ---- السجل والمكتبة العامة ----
async function saved(root, tab, { alive, go }) {
  if (tab === 'lib') put(root, html`${back('#/tube', HOME)}${head('المكتبة العامة', 'محاضرات مختارة يضيفها فريق مدار.')}<div id="c"><div class="sk"></div></div>`);
  else { put(root, top(tab)); bindSearch(root, go); }
  const [lib, mine] = await Promise.all([tab === 'lib' ? library() : [], myVideos()]);
  if (!alive()) return;
  let q = '', sub = '';
  put($('#c', root), html`<div class="stack"><div class="row nw"><input id="q" placeholder="صفّ بالعنوان أو المدرس" aria-label="تصفية"><select id="s" aria-label="المادة"><option value="">كل المواد</option>${SUBJECTS.map(s => html`<option>${s}</option>`)}</select></div>${tab === 'history' && mine.size ? html`<div class="row sb"><small class="mut">${mine.size} في سجلك، مع موضع توقفك في كل محاضرة</small><button class="btn s ghost danger" id="clr">${icon('trash', 'sm')}مسح السجل</button></div>` : ''}<div id="l"></div></div>`);
  const draw = () => {
    const list = (tab === 'history' ? [...mine.values()] : lib).filter(x => (!q || `${x.title} ${x.teacher}`.includes(q)) && (!sub || x.subject === sub));
    put($('#l', root), list.length ? html`<div class="card">${list.map(x => { const m = mine.get(idOf(x)), h = x.yt ? `#/tube/${x.yt}` : `#/tube/${Y.ytReady() ? 'pl/' : ''}${x.list}`; return html`<div class="li"><a class="row nw grow" href="${h}" style="color:inherit;text-decoration:none">${x.yt ? html`<img class="thumb" loading="lazy" src="https://i.ytimg.com/vi/${x.yt}/mqdefault.jpg" alt="">` : html`<span class="thumb">${icon('list')}</span>`}<span class="grow"><b>${x.title}</b><small>${dots(x.teacher, x.subject, x.chapter)}</small>${m?.dur ? html`<span class="yt-pct">${bar(m.done ? 1 : m.pos / m.dur, 't')}<small class="n">${m.done ? 'شاهدته كاملاً' : `شاهدت ${Math.min(99, Math.round(m.pos / m.dur * 100))}%`}</small></span>` : ''}</span></a>${tab === 'history' ? html`<button class="ib" data-x="${idOf(x)}" aria-label="إزالة من السجل">${icon('trash', 'sm')}</button>` : ''}</div>`; })}</div>`
      : empty(tab === 'history' ? 'clock' : 'video', q || sub ? 'لا نتائج' : tab === 'history' ? 'سجلك فارغ' : 'المكتبة العامة فارغة', q || sub ? 'غيّر التصفية.' : tab === 'history' ? 'كل محاضرة تفتحها تُحفظ هنا مع موضع توقفك، فتكمل من حيث انتهيت.' : 'يضيف فريق الإدارة محاضرات مختارة هنا.'));
    $$('[data-x]', root).forEach(b => { b.onclick = async () => { if (await ask('إزالة من السجل؟', mine.get(b.dataset.x).title, 'إزالة', true) && await busy(b, () => deleteDoc(R.sub(S.uid, 'videos', b.dataset.x)))) { mine.delete(b.dataset.x); draw(); } }; });
  };
  $('#q', root).oninput = e => { q = e.target.value.trim(); draw(); };
  $('#s', root).onchange = e => { sub = e.target.value; draw(); };
  $('#clr', root)?.addEventListener('click', async e => {
    if (!await ask('مسح السجل كله؟', 'تُحذف المحاضرات ومواضع التوقف من سجلك. ملاحظاتك ومفضلتك تبقى.', 'مسح السجل', true)) return;
    if (await busy(e.target, () => Promise.all([...mine.keys()].map(k => deleteDoc(R.sub(S.uid, 'videos', k)))), 'مُسح السجل.')) { mine.clear(); saved(root, tab, { alive, go }); }
  });
  draw();
}

// ---- المفضلين: القنوات التي تتابعها والفيديوهات التي أضفتها بالقلب ----
async function favPage(root, { alive, go }) {
  put(root, top('fav')); bindSearch(root, go);
  const c = $('#c', root);
  put(c, html`<div class="stack lg"><section class="stack"><h2>قنواتي</h2><div id="ch"></div></section><section class="stack"><h2>الفيديوهات المفضلة</h2><div id="fv"><div class="vg">${[1, 2].map(() => html`<div class="sk v"></div>`)}</div></div></section></div>`);
  const ids = Y.follows(), chBox = $('#ch', c);
  if (!ids.length) put(chBox, html`<p class="note">افتح قناة أي مدرّس واضغط «متابعة»، فتظهر هنا ويصلك جديدها في «الفيديوهات».</p>`);
  else if (!Y.ytReady()) put(chBox, html`<p class="note">تتابع ${ids.length} قناة، وتظهر هنا حين تفعّل الإدارة بحث يوتيوب.</p>`);
  else Promise.all(ids.map(id => Y.channel(id).catch(() => null))).then(list => { if (alive()) put(chBox, html`<div class="card">${list.filter(Boolean).map(ccard)}</div>`); });
  let all = [];
  try { all = await favs(); } catch (e) { if (alive()) put($('#fv', c), html`<p class="note b">${errText(e)}</p>`); return; }
  if (!alive()) return;
  const draw = () => {
    put($('#fv', c), all.length ? html`<div class="vg">${all.map(x => html`<div class="vfav">${x.yt ? vcard({ id: x.yt, title: x.title, by: x.teacher, dur: x.dur }) : lcard({ id: x.list, title: x.title, by: x.teacher, img: '/icons/icon-192.png' })}<button class="ib" data-u="${x.id}" aria-label="إزالة من المفضلة">${icon('heart', 'sm')}</button></div>`)}</div>`
      : empty('heart', 'لا فيديوهات مفضلة بعد', 'اضغط القلب تحت أي محاضرة لتجدها هنا بسرعة.'));
    $$('[data-u]', c).forEach(b => { b.onclick = () => busy(b, () => deleteDoc(R.sub(S.uid, 'favs', b.dataset.u)), 'أُزيلت من المفضلة.').then(ok => { if (ok) { all = all.filter(x => x.id !== b.dataset.u); draw(); } }); });
  };
  draw();
}

// ---- المشغّل ----
let api;
const loadApi = () => api ??= new Promise((res, rej) => {
  if (window.YT?.Player) { res(window.YT); return; }
  const fail = () => { api = null; s.remove(); rej(new Error('net')); };
  const s = document.createElement('script'), t = setTimeout(fail, 15000);
  window.onYouTubeIframeAPIReady = () => { clearTimeout(t); res(window.YT); };
  s.src = 'https://www.youtube.com/iframe_api'; s.onerror = () => { clearTimeout(t); fail(); };
  document.head.append(s);
});

const SIGN = 'https://accounts.google.com/ServiceLogin?service=youtube&continue=https%3A%2F%2Fwww.youtube.com%2F';
// السبب كما يعيده المشغّل أو يوتيوب، مع ما يستطيع الطالب فعله
const WHY = {
  net: ['لم يصل مشغّل يوتيوب', 'الاتصال ضعيف أو يوتيوب محجوب على هذه الشبكة. جرّب شبكة أخرى، أو غيّر وضع VPN، ثم أعد المحاولة.'],
  gone: ['الفيديو غير متاح', 'حذفه صاحبه أو جعله خاصاً. اختر محاضرة أخرى.'],
  embed: ['صاحب الفيديو يسمح بمشاهدته في يوتيوب فقط', 'افتحه في يوتيوب، وتبقى جلستك وملاحظاتك هنا.'],
  age: ['الفيديو مقيّد بالعمر', 'لا يشغّله يوتيوب إلا داخل موقعه بعد تسجيل الدخول.'],
  block: ['رفض يوتيوب التشغيل على شبكتك الآن', 'يحدث هذا غالباً مع VPN، فيطلب يوتيوب تأكيد أنك لست روبوتاً. ' + (native ? 'أطفئ VPN ثم أعد المحاولة، أو افتح المحاضرة في تطبيق يوتيوب.' : 'أطفئ VPN أو سجّل دخولك إلى يوتيوب في هذا المتصفح، ثم أعد المحاولة.')],
  bad: ['تعذر تشغيل الفيديو', 'أعد المحاولة. إن تكرر ذلك فافتحه في يوتيوب.'],
};
const reason = (code, lock) => (lock || (code === 100 ? 'gone' : [101, 150, 152, 153].includes(code) ? 'block' : 'bad'));

async function player(root, id, list, { off, alive, go }) {
  const isList = !/^[\w-]{11}$/.test(id);
  if (isList && !/^[\w-]{12,64}$/.test(id)) { put(root, html`${back('#/tube', HOME)}${empty('video', 'الرابط غير صحيح', 'ابحث عن المحاضرة من جديد.')}`); return; }
  const y = isList ? null : Y.seen.get(id), link = isList ? `https://www.youtube.com/playlist?list=${id}` : `https://www.youtube.com/watch?v=${id}`;
  const v = { yt: isList ? '' : id, list: isList ? id : '', title: y?.title || '', teacher: y?.by || '', subject: SUBJECTS.includes(S.live?.subject) ? S.live.subject : '', ch: y?.ch || '', lock: y?.lock || '' };
  const auto = () => localStorage.getItem('ytauto') !== '0';
  put(root, html`${back(list ? `#/tube/pl/${list}` : '#/tube', list ? 'القائمة' : HOME)}<div class="watch"><div class="stack"><div class="yt"><div id="yt"></div></div><div id="er"></div><div><h1 id="tt"></h1><p class="mut" id="by"></p></div><div id="ses"></div>
    <div class="ytc" dir="ltr"><div class="ytc-seek"><span class="n" id="tc">0:00</span><input type="range" id="sk" min="0" max="0" step="1" value="0" aria-label="موضع التشغيل" disabled><span class="n" id="td">0:00</span></div>
      <div class="ytc-row"><button class="ytc-b" id="hrt" aria-pressed="false" aria-label="إضافة إلى المفضلة">${icon('heart')}</button><button class="ytc-b" data-j="-10" aria-label="رجوع 10 ثوانٍ"><span>10</span>${icon('undo')}</button>
        <button class="ytc-play" id="pl" aria-label="تشغيل">${icon('play')}</button>
        <button class="ytc-b" data-j="10" aria-label="تقديم 10 ثوانٍ">${icon('redo')}<span>10</span></button><button class="ytc-b" id="fs" aria-label="ملء الشاشة">${icon('float')}</button></div></div>
    <div class="g3"><label class="fld"><span>السرعة</span><select id="sp">${[.5, .75, 1, 1.25, 1.5, 1.75, 2].map(x => html`<option value="${x}" ${x === 1 ? 'selected' : ''}>${x === 1 ? 'عادية' : `${x}×`}</option>`)}</select></label><label class="fld"><span>المادة</span><select id="sj"><option value="">غير محددة</option>${SUBJECTS.map(s => html`<option>${s}</option>`)}</select></label></div>
    <div class="row"><a class="btn s" id="ex">${icon('exam', 'sm')}اختبرني</a><a class="btn s" href="${link}" target="_blank" rel="noopener" data-yt>${icon('video', 'sm')}فتح في يوتيوب</a><button class="btn s" id="hp">${icon('help', 'sm')}الفيديو لا يعمل؟</button></div>
    <details class="card hide" id="ds"><summary>وصف المحاضرة</summary><p style="white-space:pre-wrap;margin-top:8px"></p></details>
    <form class="card form" id="nf"><h2>ملاحظة أثناء المشاهدة</h2><textarea name="t" rows="3" required maxlength="4000" placeholder="تُحفظ مع وقت المحاضرة"></textarea><button class="btn pri">حفظ الملاحظة</button></form></div><aside id="nx"></aside></div>`);
  const title = () => v.title || (isList ? 'قائمة تشغيل' : 'محاضرة من يوتيوب');
  const label = () => { $('#tt', root).textContent = title(); put($('#by', root), v.ch && Y.ytReady() ? html`<a href="#/tube/ch/${v.ch}">${v.teacher}</a>` : v.teacher); $('#sj', root).value = v.subject; $('#ex', root).href = `#/exams/new/${v.subject}`; };
  label();

  let p, last = -9, acc = 0, next = null, away = false, ready;
  const dur = () => Math.floor(p?.getDuration?.() || y?.dur || 0), pos = () => Math.floor(p?.getCurrentTime?.() || 0);
  const ses = () => {
    const s = S.live, st = s && sessionState(s), box = $('#ses', root);
    const k = s ? (st.done ? 'اكتملت الجلسة' : `${s.subject}: ${mmss(s.mode === 'open' ? st.focus : st.left)}`) : '';
    if (!box || box.dataset.k === k) return; box.dataset.k = k;
    put(box, s ? html`<a class="note row sb" href="#/timer" style="text-decoration:none"><span>الجلسة جارية</span><b class="n">${k}</b></a>` : html`<div class="note row sb"><span class="grow">لا جلسة جارية، فلن يُحسب هذا الوقت في ساعاتك.</span><button class="btn pri s" id="st">ابدأ جلسة</button></div>`);
    // تبدأ الجلسة من هنا حتى لا يتوقف الفيديو
    $('#st', box)?.addEventListener('click', async e => {
      const btn = e.currentTarget, left = Math.min(14400, Math.max(300, (dur() - pos()) || 3600));
      const n = await choose('جلسة مع هذه المحاضرة', 'يعمل المؤقت ويستمر الفيديو. تستطيع إنهاء الجلسة وحفظ وقتها متى شئت.', [...(dur() ? [[left, `حتى نهاية المحاضرة (${hm(left)})`, 'pri']] : []), [3600, 'ساعة'], [7200, 'ساعتان']]);
      if (!n || (await askBotChallenge('جلسة جديدة')) !== 'ok') return;
      busy(btn, () => startNow({ subject: v.subject || 'مراجعة عامة', mode: 'timer', focus: 'normal', planSec: Math.round(Number(n)), ...liveVis() }), 'بدأت الجلسة.');
    });
  };
  $('#ses', root).dataset.k = 'x'; ses(); off(on('live tick', ses));

  const ref = R.sub(S.uid, 'videos', id);
  const save = async force => {
    const at = pos(), d = Math.floor(p?.getDuration?.() || 0);
    if (!d || (!force && Math.abs(at - last) < 5)) return;
    last = at;
    await setDoc(ref, { yt: v.yt, list: v.list, title: cut(title(), 160), teacher: cut(v.teacher, 80), subject: v.subject, pos: Math.min(at, 100000), dur: Math.min(d, 100000), done: at >= d * .95, at: serverTimestamp() }).catch(() => {});
  };
  $('#nf', root).onsubmit = async e => {
    e.preventDefault();
    const at = pos(), btn = e.submitter, form1 = e.target, to = await saveTo();
    if (to === null) return;
    busy(btn, () => addDoc(R.subs(S.uid, 'notes'), { title: `${cut(title(), 100)} – ${mmss(at)}`, body: form1.elements.t.value, subject: v.subject, video: id.slice(0, 40), ...(to ? { folder: to } : {}), at: serverTimestamp() }).then(() => form1.reset()), to ? `حُفظت في «${folderOf(to)?.name}».` : 'حُفظت في الملاحظات.');
  };
  $$('[data-j]', root).forEach(b => { b.onclick = () => p?.seekTo?.(Math.max(0, pos() + Number(b.dataset.j)), true); });
  $('#pl', root).onclick = () => (p?.getPlayerState?.() === 1 ? p.pauseVideo() : p?.playVideo?.());
  // شريط الموضع تحت الفيديو: يتبع التشغيل إلا أثناء سحبه
  let drag = false;
  const tick = () => {
    const d = dur(), sk = $('#sk', root);
    if (!sk || drag) return;
    sk.max = String(d); sk.value = String(pos()); sk.disabled = !d;
    sk.style.setProperty('--p', `${d ? (pos() / d) * 100 : 0}%`);
    $('#tc', root).textContent = mmss(pos()); $('#td', root).textContent = mmss(d);
  };
  const sk = $('#sk', root);
  sk.oninput = () => { drag = true; $('#tc', root).textContent = mmss(+sk.value); sk.style.setProperty('--p', `${(+sk.value / Math.max(1, +sk.max)) * 100}%`); };
  sk.onchange = () => { p?.seekTo?.(+sk.value, true); drag = false; setTimeout(tick, 200); };
  // المفضلة
  const fav = R.sub(S.uid, 'favs', id);
  let faved = false;
  const heart = () => { const b = $('#hrt', root); if (!b) return; b.setAttribute('aria-pressed', faved ? 'true' : 'false'); b.setAttribute('aria-label', faved ? 'إزالة من المفضلة' : 'إضافة إلى المفضلة'); };
  getDoc(fav).then(d => { faved = d.exists(); heart(); }).catch(() => {});
  $('#hrt', root).onclick = e => busy(e.currentTarget, async () => {
    if (faved) await deleteDoc(fav);
    else await setDoc(fav, { yt: v.yt, list: v.list, title: cut(title(), 160), teacher: cut(v.teacher, 80), ch: cut(v.ch, 40), dur: Math.min(dur(), 100000), at: serverTimestamp() });
    faved = !faved; heart();
    return faved;
  }, f => (f ? 'أُضيفت إلى «المفضلين».' : 'أُزيلت من «المفضلين».'));
  $('#sp', root).onchange = e => p?.setPlaybackRate?.(Number(e.target.value));
  $('#sj', root).onchange = e => { v.subject = e.target.value; label(); save(true); };
  $('#fs', root).onclick = () => $('.yt', root).requestFullscreen?.().then(() => screen.orientation?.lock?.('landscape').catch(() => {})).catch(() => toast('جهازك لا يدعم التكبير من هنا. استعمل زر يوتيوب.', true));

  // ---- سبب التوقف وما العمل ----
  const trouble = why => {
    if (!alive()) return;
    const [h, t] = WHY[why], box = $('#er', root);
    put(box, html`<section class="yerr" role="alert"><div><h2>${h}</h2><p>${t}</p></div><div class="row">${['gone', 'embed', 'age'].includes(why) ? '' : html`<button class="btn pri" id="ry">${icon('refresh', 'sm')}إعادة المحاولة</button>`}${why === 'gone' ? '' : html`<a class="btn ${['embed', 'age'].includes(why) ? 'pri' : ''}" href="${link}" target="_blank" rel="noopener" data-yt>فتح في يوتيوب</a>`}${why === 'block' && !native ? html`<a class="btn" href="${SIGN}" target="_blank" rel="noopener" data-yt>تسجيل الدخول إلى يوتيوب</a>` : ''}</div></section>`);
    $('#ry', box)?.addEventListener('click', () => build());
  };
  $('#hp', root).onclick = () => { trouble(v.lock || 'block'); $('#er', root).scrollIntoView({ block: 'center', behavior: 'smooth' }); };
  // عاد من صفحة تسجيل الدخول أو من يوتيوب: نجرّب مرة واحدة تلقائياً
  root.addEventListener('click', e => { if (e.target.closest?.('[data-yt]')) { p?.pauseVideo?.(); away = !!$('#er .yerr', root); } }, { signal: (() => { const a = new AbortController(); off(() => a.abort()); return a.signal; })() });
  const seen = () => { if (!document.hidden && away) { away = false; build(); } };
  document.addEventListener('visibilitychange', seen); off(() => document.removeEventListener('visibilitychange', seen));

  // التفاصيل وقائمة «التالي» لا تؤخر التشغيل
  const side = async () => {
    if (isList || !Y.ytReady()) return;
    const x = y?.text != null ? y : await Y.video(id);
    if (!alive()) return;
    if (!x) { v.lock = 'gone'; trouble('gone'); return; }
    Object.assign(v, { ch: x.ch, lock: x.lock || '' }); v.title ||= x.title; v.teacher ||= x.by; label();
    if (v.lock) trouble(v.lock);
    if (x.text) { $('#ds', root).classList.remove('hide'); $('#ds p', root).textContent = x.text; }
    const src = list || (x.ch.startsWith('UC') ? `UU${x.ch.slice(2)}` : ''); // قائمة مرفوعات القناة
    if (!src) return;
    let all = [], page = '', at = -1;
    for (let i = 0; i < (list ? 8 : 1); i++) { const r = await Y.listItems(src, page); all = [...all, ...r.list]; page = r.next; at = all.findIndex(z => z.id === id); if (!page || (at >= 0 && at < all.length - 1)) break; }
    if (!alive()) return;
    const up = list ? all.slice(at + 1, at + 21) : all.filter(z => z.id !== id).slice(0, 12);
    next = list ? up.find(z => !z.lock) : null;
    if (up.length) put($('#nx', root), html`<div class="stack"><div class="row sb"><h2>${list ? 'التالي في القائمة' : 'من القناة نفسها'}</h2>${list ? html`<label class="chk"><span>تشغيل تلقائي</span><input type="checkbox" role="switch" id="au" ${auto() ? 'checked' : ''}></label>` : ''}</div><div class="vg x2">${up.map(z => vcard(z, list))}</div></div>`);
    $('#au', root)?.addEventListener('change', e => localStorage.setItem('ytauto', e.target.checked ? '1' : '0'));
  };
  side().catch(e => console.info('tube', e.message));

  // موضع التوقف السابق: ننتظره لحظة فقط، وإن تأخر بدأ الفيديو من أوله
  const before = getDoc(ref).then(d => d.data()).catch(() => null);
  before.then(async m => {
    const l = m || v.title ? m : (await getDocs(query(collection(db, 'library'), where(isList ? 'list' : 'yt', '==', id), limit(1))).catch(() => null))?.docs[0]?.data();
    if (!l || !alive()) return;
    v.title ||= l.title || ''; v.teacher ||= l.teacher || ''; v.subject ||= l.subject || ''; label();
  });

  let resume = null;
  async function build() {
    const at = pos() || resume;
    clearTimeout(ready); put($('#er', root), '');
    try { p?.destroy?.(); } catch { /* لم يكتمل التحميل */ }
    p = null; put($('.yt', root), html`<div id="yt"></div>`);
    if (v.lock) { trouble(v.lock); return; }
    let YT;
    try { YT = await loadApi(); } catch { trouble('net'); return; }
    if (resume === null) { const m = await Promise.race([before, new Promise(r => setTimeout(r, 1500))]); resume = m && !m.done ? m.pos || 0 : 0; }
    if (!alive()) return;
    ready = setTimeout(() => trouble('net'), 20000);
    p = new YT.Player($('#yt', root), {
      ...(v.yt ? { videoId: v.yt } : {}),
      // العنوان العادي ليوتيوب لا نسخته بلا كوكيز: دخول الطالب إلى يوتيوب يرفع طلب «لست روبوتاً»
      host: 'https://www.youtube.com',
      // أدوات يوتيوب نفسه تبقى ظاهرة (زر التشغيل المثلث في وسط المقطع)، فسياسة يوتيوب لا تسمح بوضع شيء فوق مشغّله
      playerVars: { start: at || resume, autoplay: 1, controls: 1, rel: 0, iv_load_policy: 3, playsinline: 1, hl: 'ar', origin: location.origin, ...(v.list ? { listType: 'playlist', list: v.list } : {}) },
      events: {
        onReady: () => clearTimeout(ready),
        onStateChange: e => {
          if (!alive()) return;
          const d = p.getVideoData?.();
          if (!v.title && d?.title) { v.title = d.title; v.teacher ||= d.author || ''; label(); } // رابط ملصوق دون مفتاح بحث
          if (e.data === 1) { put($('#er', root), ''); stopAmbient(); }
          const pb = $('#pl', root); put(pb, icon(e.data === 1 ? 'pause' : 'play')); pb.setAttribute('aria-label', e.data === 1 ? 'إيقاف مؤقت' : 'تشغيل'); pb.classList.toggle('on', e.data === 1); tick();
          if (e.data !== 1) save();
          if (e.data === 0 && next && auto()) save(true).then(() => go(`#/tube/${next.id}/${list}`));
        },
        onError: e => { clearTimeout(ready); console.info('youtube player', e.data); trouble(reason(e.data, v.lock)); },
      },
    });
  }
  const t = setInterval(() => { tick(); if (p?.getPlayerState?.() === 1) { acc++; if (acc % 30 === 0) save(); } }, 1000);
  off(() => { clearInterval(t); clearTimeout(ready); save(); try { p?.destroy?.(); } catch { /* لم يكتمل التحميل */ } });
  await build();
}
