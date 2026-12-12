import { S, on, botOnline } from '../store.js';
import { R, today, randCode, OpError } from '../ops.js';
import { SHOP, SUBJECTS, GRADES, PROVINCES, SCHOOL, dayToDate, CATS } from '../econ.js';
import { db, doc, collection, query, where, orderBy, limit, getDocs, getDoc, setDoc, addDoc, updateDoc, deleteDoc, writeBatch, serverTimestamp, getCountFromServer, getAggregateFromServer, sum, Timestamp } from '../fb.js';
import { $, $$, html, put, head, empty, icon, form, busy, ask, hm, num, stars, ago, dateStr, dateUTC, copy, toast, dots } from '../ui.js';
import { back, avatar, name } from '../parts.js';
import { parseYT } from './tube.js';
import { questionForm } from './exams.js';
import { OPS } from './stats.js';
import { appPanel, botPanel, BOT } from './control.js';
import { contestsPanel } from './admin-contests.js';
import { communityPanel } from './admin-community.js';

const TST = { new: 'جديد', open: 'قيد المراجعة', answered: 'تمت الإجابة', closed: 'مغلق' };
const ROLE = { owner: 'مالك', admin: 'مدير', dev: 'مطور', mod: 'مشرف', support: 'دعم', content: 'محتوى', exams: 'اختبارات', seasons: 'المواسم والتحديات' };
const boss = () => ['owner', 'admin', 'dev', 'mod'].includes(S.role), mod = () => boss() || S.role === 'support', editor = () => boss() || S.role === 'content';
// المواسم والمواجهات: المالك والمدير ومن فوّضه المالك بدور «المواسم والتحديات»
const seasonsRole = () => ['owner', 'admin', 'seasons'].includes(S.role);
// [المسار، الأيقونة، العنوان، الوصف، من يراه]
const TABS = [['app', 'sliders', 'التحكم بالتطبيق', 'الأقسام والصيانة ويوتيوب', boss], ['bot', 'tg', 'التحكم بالبوت', 'التحديات والنصوص والإذاعة', boss], ['users', 'users', 'الطلاب', 'بحث ونجوم وإنذارات وإيقاف', mod], ['req', 'chat', 'الطلبات', 'الدعم والبلاغات والإجازات', mod], ['content', 'video', 'المحتوى', 'تبليغات ومحاضرات وأسئلة', () => editor() || S.role === 'exams'], ['eco', 'star', 'الاقتصاد والموسم', 'الموسم والهدايا والأسعار', boss], ['contests', 'swords', 'إدارة التحديات والمواسم', 'المواجهات والمواسم والنتائج والجوائز', seasonsRole], ['community', 'users', 'إشراف المجتمع', 'البلاغات والمحتوى وتقييد النشر', mod], ['schools', 'school', 'المؤسسات', 'المدارس والكليات وسعتها', boss], ['roles', 'shield', 'الفريق', 'أدوار فريق الإدارة', boss], ['log', 'list', 'السجل', 'كل عملية إدارية ومن نفذها', boss]];
const C = n => collection(db, n), rows = s => s.docs.map(d => ({ id: d.id, ref: d.ref, ...d.data({ serverTimestamps: 'estimate' }) }));
const logRow = (act, target = '', detail = '') => ({ by: S.uid, byName: S.me.name, act, target, detail: String(detail).slice(0, 500), at: serverTimestamp() });
const log = (...a) => addDoc(C('adminLog'), logRow(...a));
const inbox = (b, uid, title, body, type = 'info', url = '#/news/inbox') => b.set(doc(R.subs(uid, 'inbox')), { title, body, url, type, read: false, at: serverTimestamp() });

export default async function (root, [tab, a, b, d], ctx) {
  if (!S.role) await new Promise(r => setTimeout(r, 1200)); // الدور يصل مع أول لقطة
  if (!ctx.alive()) return;
  if (!S.role) { put(root, empty('lock', 'هذه الصفحة لفريق الإدارة', 'يعيّن مالك البوت أول مالك للتطبيق عند ربط حسابه بتيليغرام.')); return; }
  const tabs = TABS.filter(t => t[4]()), T = tabs.find(t => t[0] === tab);
  if (!T) { overview(root, tabs, ctx); return; }
  const sub = tab === 'bot' && BOT.find(s => s[0] === a), one = tab === 'users' && a, deep = tab === 'contests' && a === 's' && b;
  put(root, html`${sub ? back('#/admin/bot', T[2]) : one ? back('#/admin/users', 'الطلاب') : deep ? back(d ? `#/admin/contests/s/${b}` : '#/admin/contests/s', d ? 'الموسم' : 'المواسم') : back('#/admin', 'لوحة الإدارة')}${one ? '' : head((sub || T)[2])}<div id="c"><div class="stack"><div class="sk"></div><div class="sk"></div></div></div>`);
  const c = $('#c', root), again = async () => { if (ctx.alive()) await P[tab](c, a, { ...ctx, again, b, d }); };
  await again();
}

// كل رقم يُطلب وحده، فإن تعذر واحد ظهرت الباقية
function overview(root, tabs, { alive, off }) {
  const n = q => getCountFromServer(q).then(r => r.data().count), fresh = k => n(query(C(k), where('status', '==', 'new'))), d = today();
  const total = k => getAggregateFromServer(C('profiles'), { v: sum(k) }).then(r => r.data().v);
  const ST = mod() ? [['طالب', () => n(C('profiles'))], ['درسوا اليوم', () => n(query(C('profiles'), where('dayNum', '==', d)))], ['يدرسون الآن', () => n(query(C('live'), where('pub', '==', true)))], ['مؤسسة', () => n(C('schools'))], ['مجموع الدراسة', () => total('totalSec'), hm], ['نجوم متداولة', () => total('stars')]] : [];
  const RQ = mod() ? [['الدعم', 'tickets'], ['البلاغات', 'reports'], ['الإجازات', 'leaves']] : [];
  put(root, html`${back('#/me', 'حسابي')}${head('لوحة الإدارة', `دورك: ${ROLE[S.role]}`)}<div class="stack lg">${ST.length ? html`<section class="card"><div class="stats">${ST.map(([t], i) => html`<div class="stat"><b class="n" data-n="${i}">…</b><span>${t}</span></div>`)}</div></section>
    <a class="card row sb" href="#/admin/req" style="color:inherit;text-decoration:none"><b>تنتظر الرد</b><span class="row">${RQ.map(([t], i) => html`<span class="tag" data-r="${i}">${t} …</span>`)}</span></a>` : ''}
    <div class="hub">${tabs.map(([k, i, t, h], x) => html`<a class="c${x % 4 + 1}" href="#/admin/${k}"><span class="bi">${icon(i)}</span><span class="grow"><b>${t}</b><small ${k === 'bot' ? 'id=bl' : ''}>${h}</small></span>${icon('go', 'sm')}</a>`)}</div></div>`);
  const set = (q, v) => { const e = alive() && $(q, root); if (e) e.textContent = v; return e; };
  ST.forEach(([, get, show = num], i) => get().then(v => set(`[data-n="${i}"]`, show(v))).catch(e => { console.warn('admin', i, e.code); set(`[data-n="${i}"]`, '—'); }));
  RQ.forEach(([t, k], i) => fresh(k).then(v => set(`[data-r="${i}"]`, `${t} ${num(v)}`)?.classList.toggle(k === 'reports' ? 'b' : 'g', v > 0)).catch(() => set(`[data-r="${i}"]`, `${t} —`)));
  const beat = () => set('#bl', S.bot?.beat ? (botOnline() ? 'متصل الآن' : `غير متصل، آخر اتصال ${ago(S.bot.beat)}`) : 'لم يتصل بعد');
  beat(); off(on('bot', beat));
}

const P = {
  app: c => appPanel(c, log),
  contests: (c, a, ctx) => contestsPanel(c, a, ctx),
  community: (c, a, ctx) => communityPanel(c, a, ctx),
  bot: (c, a, ctx) => botPanel(c, a, ctx),

  async users(c, uid, { alive, go, again }) {
    if (uid) return userPage(c, uid, alive, again);
    put(c, html`<div class="stack"><form class="row nw"><input name="q" required minlength="2" placeholder="الاسم أو الرمز" aria-label="بحث"><button class="btn pri">بحث</button></form><div id="r"></div></div>`);
    const show = s => put($('#r', c), html`<div class="card">${s.size ? s.docs.map(d => html`<a class="li" href="#/admin/users/${d.id}">${avatar(d.data())}<span class="grow">${name(d.data())}<small>${dots(d.data().tag, `${num(d.data().stars)} نجمة`, hm(d.data().totalSec))}</small></span>${d.data().banned ? html`<span class="tag b">موقوف</span>` : ''}</a>`) : html`<p class="mut">لا نتائج.</p>`}</div>`);
    $('form', c).onsubmit = e => { e.preventDefault(); const q = e.target.elements.q.value.trim(); busy(e.submitter, async () => show(await getDocs(/^[A-Z0-9]{6}$/i.test(q) ? query(C('profiles'), where('tag', '==', q.toUpperCase())) : query(C('profiles'), where('name', '>=', q), where('name', '<=', q + ''), limit(40))))); };
    const s = await getDocs(query(C('profiles'), orderBy('createdAt', 'desc'), limit(30)));
    if (alive()) show(s);
  },

  async req(c, _a, { alive, again }) {
    const [t, r, l] = await Promise.all(['tickets', 'reports', 'leaves'].map(x => getDocs(query(C(x), orderBy('at', 'desc'), limit(60))).then(rows)));
    if (!alive()) return;
    const nw = v => v.sort((x, y) => (y.status === 'new') - (x.status === 'new'));
    put(c, html`<div class="stack lg"><section class="card"><h2>الإجازات</h2>${nw(l).map(x => html`<div class="li" style="flex-wrap:wrap"><span class="grow"><b>${x.name}: ${x.kind}</b><small>${dateUTC(dayToDate(x.fromDay))} – ${dateUTC(dayToDate(x.toDay))}. ${x.reason}</small></span>${x.status === 'new' ? html`<button class="btn pri s" data-la="${x.id}">قبول</button><button class="btn s" data-lr="${x.id}">رفض</button>` : html`<span class="tag">${{ accepted: 'مقبولة', rejected: 'مرفوضة', cancelled: 'ملغاة' }[x.status]}</span>`}</div>`)}${l.length ? '' : html`<p class="mut">لا طلبات.</p>`}</section>
      <section class="card"><h2>رسائل الدعم</h2>${nw(t).map(x => html`<div class="li" style="flex-wrap:wrap"><span class="grow"><b>${x.name}: ${x.title || x.kind}</b><small>${x.title ? x.kind + ' · ' : ''}${ago(x.at)}</small><p style="white-space:pre-wrap">${x.text}</p>${x.reply ? html`<small>الرد: ${x.reply}</small>` : ''}</span><span class="tag ${x.status === 'closed' ? '' : x.status === 'answered' ? 'k' : 'g'}">${TST[x.status] || 'جديد'}</span>${x.status === 'closed' ? '' : html`${x.status === 'new' ? html`<button class="btn s ghost" data-to="${x.id}">قيد المراجعة</button>` : ''}<button class="btn s" data-tr="${x.id}">رد</button>`}</div>`)}${t.length ? '' : html`<p class="mut">لا رسائل.</p>`}</section>
      <section class="card"><h2>البلاغات</h2>${nw(r).map(x => html`<div class="li" style="flex-wrap:wrap"><span class="grow"><b>${x.kind}: ${x.targetName}</b><p style="white-space:pre-wrap">${x.text}</p><small>${ago(x.at)}</small></span>${x.status === 'new' ? html`<a class="btn s pri" href="#/admin/community/r/${x.id}">مراجعة</a><a class="btn s" href="#/admin/users/${x.target}">الحساب</a><button class="btn s" data-rd="${x.id}">عولج</button><button class="btn s" data-rx="${x.id}">تجاهل</button>` : html`<span class="tag">${x.status === 'done' ? 'عولج' : 'متجاهل'}</span>`}</div>`)}${r.length ? '' : html`<p class="mut">لا بلاغات.</p>`}</section></div>`);
    const go = (q, fn) => $$(`[data-${q}]`, c).forEach(b => { b.onclick = async () => { if (await busy(b, () => fn(b.dataset[q]), 'تم.')) again(); }; });
    const leave = (id, ok) => async () => {
      const x = l.find(y => y.id === id), b = writeBatch(db);
      b.update(x.ref, { status: ok ? 'accepted' : 'rejected', note: '' });
      if (ok && boss()) { const p = (await getDoc(R.profile(x.uid))).data(); if (p && p.freezeDay < x.toDay) b.update(R.profile(x.uid), { freezeDay: x.toDay }); }
      inbox(b, x.uid, ok ? 'قُبلت إجازتك' : 'رُفض طلب الإجازة', ok ? `محفوظ ستريكك حتى ${dateUTC(dayToDate(x.toDay))}.` : 'راجع الدعم إن احتجت توضيحاً.', 'info', '#/commit');
      b.set(doc(C('adminLog')), logRow(ok ? 'قبول إجازة' : 'رفض إجازة', x.uid, x.name));
      await b.commit();
    };
    go('la', id => leave(id, true)()); go('lr', id => leave(id, false)());
    go('rd', id => updateDoc(doc(db, 'reports', id), { status: 'done' })); go('rx', id => updateDoc(doc(db, 'reports', id), { status: 'dismissed' }));
    $$('[data-tr]', c).forEach(b => { b.onclick = () => { const x = t.find(y => y.id === b.dataset.tr); form(`الرد على ${x.name}`, [{ k: 'reply', label: 'الرد', type: 'area', max: 1500, val: x.reply }, { k: 'close', label: 'إغلاق الطلب بعد الرد', type: 'check', val: false }], 'إرسال', async v => { const w = writeBatch(db); w.update(x.ref, { reply: v.reply, status: v.close ? 'closed' : 'answered' }); inbox(w, x.uid, `رد الدعم: ${(x.title || x.kind).slice(0, 80)}`, v.reply, 'support', '#/support'); await w.commit(); again(); }); }; });
    $$('[data-to]', c).forEach(b => { b.onclick = () => busy(b, () => updateDoc(t.find(y => y.id === b.dataset.to).ref, { status: 'open' }), 'أصبح قيد المراجعة.').then(r => r && again()); });
  },

  async content(c, _a, { alive, again }) {
    const ed = editor();
    const [n, l, q] = await Promise.all([ed ? getDocs(query(C('announcements'), orderBy('at', 'desc'), limit(40))).then(rows) : [], ed ? getDocs(query(C('library'), orderBy('at', 'desc'), limit(100))).then(rows) : [], getDocs(query(C('questions'), orderBy('at', 'desc'), limit(100))).then(rows)]);
    if (!alive()) return;
    const del = x => html`<button class="ib" data-del="${x.ref.path}" aria-label="حذف">${icon('trash', 'sm')}</button>`;
    put(c, html`<div class="stack lg">${ed ? html`<section class="card"><div class="row sb"><h2>التبليغات</h2><button class="btn pri s" id="an">${icon('plus', 'sm')}تبليغ</button></div>${n.map(x => html`<div class="li"><span class="grow"><b>${x.title}</b><small>${ago(x.at)}${x.toTelegram ? (x.sent ? '، أُرسل إلى تيليغرام' : '، ينتظر البوت') : ''}</small></span><button class="btn s" data-pin="${x.id}">${x.pinned ? 'إلغاء التثبيت' : 'تثبيت'}</button>${del(x)}</div>`)}</section>
      <section class="card"><div class="row sb"><h2>مكتبة المحاضرات</h2><button class="btn pri s" id="al">${icon('plus', 'sm')}محاضرة</button></div>${l.map(x => html`<div class="li"><span class="grow"><b>${x.title}</b><small>${[x.teacher, x.subject, x.grade, x.chapter].filter(Boolean).join('، ')}</small></span>${del(x)}</div>`)}</section>` : ''}
      <section class="card"><div class="row sb"><h2>بنك الأسئلة</h2><span class="row"><button class="btn s" id="qi">استيراد JSON</button><button class="btn pri s" id="aq">${icon('plus', 'sm')}سؤال</button></span></div>${q.map(x => html`<div class="li"><span class="grow"><b>${x.q}</b><small>${[x.subject, x.chapter, x.grade].filter(Boolean).join('، ')}</small></span>${del(x)}</div>`)}${q.length ? '' : html`<p class="mut">البنك الأساسي المدمج يعمل دائماً. ما تضيفه هنا يُضم إليه.</p>`}</section></div>`);
    $$('[data-del]', c).forEach(b => { b.onclick = async () => { if (await ask('حذف؟', 'يختفي من عند كل الطلاب.', 'حذف', true) && await busy(b, () => deleteDoc(doc(db, b.dataset.del)))) again(); }; });
    $$('[data-pin]', c).forEach(b => { b.onclick = async () => { const x = n.find(y => y.id === b.dataset.pin); if (await busy(b, () => updateDoc(x.ref, { pinned: !x.pinned }))) again(); }; });
    $('#an', c)?.addEventListener('click', () => form('تبليغ جديد', [{ k: 'title', label: 'العنوان', min: 2, max: 120 }, { k: 'body', label: 'النص', type: 'area', rows: 6, max: 3000 }, { k: 'kind', label: 'النوع', type: 'select', opts: ['إعلان', 'فعالية', 'خبر', 'تنبيه'] }, { k: 'pinned', label: 'تثبيت في الأعلى', type: 'check' }, { k: 'toTelegram', label: 'نشره في قناة تيليغرام أيضاً', type: 'check' }], 'نشر', async v => { await addDoc(C('announcements'), { ...v, sent: false, by: S.me.name, at: serverTimestamp() }); if (boss() || mod()) await log('نشر تبليغ', '', v.title); again(); }));
    $('#al', c)?.addEventListener('click', () => form('محاضرة للمكتبة', [{ k: 'url', label: 'رابط يوتيوب', ltr: true }, { k: 'title', label: 'العنوان', min: 2, max: 160 }, { k: 'teacher', label: 'المدرس', max: 80 }, { k: 'subject', label: 'المادة', type: 'select', opts: SUBJECTS }, { k: 'grade', label: 'المرحلة', type: 'select', req: false, opts: [['', 'كل المراحل'], ...GRADES] }, { k: 'chapter', label: 'الفصل', max: 80, req: false }], 'إضافة', async ({ url, ...v }) => { await addDoc(C('library'), { ...parseYT(url), ...v, at: serverTimestamp() }); again(); }));
    $('#aq', c).onclick = () => questionForm(async v => { await addDoc(C('questions'), { ...v, at: serverTimestamp(), by: S.uid }); again(); });
    $('#qi', c).onclick = () => form('استيراد أسئلة', [{ k: 'j', label: 'قائمة JSON', type: 'area', rows: 10, ltr: true, hint: 'كل عنصر: grade, subject, chapter, type (mcq أو tf أو text), q, options, answer, steps. حتى 400 سؤال في المرة.' }], 'استيراد', async v => {
      let a; try { a = JSON.parse(v.j); } catch { throw new OpError('الصيغة ليست JSON صحيحة.'); }
      if (!Array.isArray(a) || !a.length || a.length > 400) throw new OpError('أدخل قائمة من 1 إلى 400 سؤال.');
      const w = writeBatch(db); a.forEach(x => w.set(doc(C('questions')), { grade: x.grade || '', subject: x.subject || '', chapter: x.chapter || '', type: x.type, q: x.q || '', options: x.options || [], answer: String(x.answer ?? ''), steps: x.steps || '', at: serverTimestamp(), by: S.uid })); await w.commit(); toast(`أُضيف ${a.length} سؤالاً.`); again();
    });
  },

  async eco(c, _a, { alive, again }) {
    const [cat, gf, cf] = await Promise.all([getDocs(C('catalog')), getDocs(query(C('gifts'), orderBy('at', 'desc'), limit(50))).then(rows), getDoc(doc(db, 'config', 'app'))]);
    if (!alive()) return;
    const o = Object.fromEntries(cat.docs.map(d => [d.id, d.data()])), s = cf.data() || { seasonId: 's1', seasonName: 'الموسم الأول', seasonEnd: '', notice: '' };
    put(c, html`<div class="stack lg"><section class="card stack"><div class="row sb"><div><h2>${s.seasonName}</h2><p class="mut">المعرّف ${s.seasonId}${s.seasonEnd ? `، ينتهي ${s.seasonEnd}` : ''}</p></div><button class="btn pri s" id="se">تعديل</button></div>${s.notice ? html`<p class="note">${s.notice}</p>` : ''}<p class="mut sm">تغيير المعرّف يبدأ موسماً جديداً، وتبدأ ساعات الموسم من الصفر لكل طالب عند جلسته التالية.</p></section>
      <section class="card"><div class="row sb"><h2>الهدايا</h2><button class="btn pri s" id="ng">${icon('gift', 'sm')}هدية</button></div>${gf.map(g => html`<div class="li"><button class="grow" data-cp="${g.id}" style="text-align:start"><b class="n ltr">${g.id}</b><small>${dots(stars(g.stars), `استُلمت ${g.used} من ${g.max}`, `حتى ${dateStr(g.exp)}`)}</small></button><button class="ib" data-gd="${g.id}" aria-label="حذف">${icon('trash', 'sm')}</button></div>`)}${gf.length ? '' : html`<p class="mut">أنشئ رمزاً وأرسله للطلاب ليستلموا النجوم من صفحة حسابي.</p>`}</section>
      <section class="card"><h2>أسعار المتجر</h2>${SHOP.map(i => html`<button class="li" data-p="${i.id}"><span class="grow">${i.name}<small>${CATS[i.cat]?.[0] || 'المزرعة'}</small></span>${o[i.id]?.active === false ? html`<span class="tag b">موقوف</span>` : ''}<b class="n">${num(o[i.id]?.price ?? i.price)}</b></button>`)}</section></div>`);
    $('#se', c).onclick = () => form('الموسم', [{ k: 'seasonName', label: 'الاسم', max: 60, val: s.seasonName }, { k: 'seasonId', label: 'المعرّف', max: 20, ltr: true, val: s.seasonId, hint: 'أحرف إنكليزية صغيرة وأرقام، مثل s2.' }, { k: 'seasonEnd', label: 'تاريخ النهاية', type: 'date', req: false, val: s.seasonEnd }, { k: 'notice', label: 'إشعار يظهر في الصفحة الرئيسية', type: 'area', rows: 2, max: 300, req: false, val: s.notice }], 'حفظ', async v => { if (!/^[a-z0-9]{1,20}$/.test(v.seasonId)) throw new OpError('المعرّف: أحرف إنكليزية صغيرة وأرقام فقط.'); if (v.seasonId !== s.seasonId && !(await ask('بدء موسم جديد؟', `تبدأ ساعات الموسم من الصفر تحت المعرّف ${v.seasonId}.`, 'بدء الموسم'))) throw new OpError('لم يتغير شيء.'); await setDoc(doc(db, 'config', 'app'), v); await log('تعديل الموسم', v.seasonId, v.seasonName); again(); });
    $('#ng', c).onclick = () => form('هدية نجوم', [{ k: 's', label: 'النجوم لكل طالب', type: 'number', min: 1, max: 5000, val: 20 }, { k: 'm', label: 'عدد المستلمين', type: 'number', min: 1, max: 10000, val: 50 }, { k: 'd', label: 'تنتهي بعد (أيام)', type: 'number', min: 1, max: 90, val: 7 }], 'إنشاء الرمز', async v => { const id = randCode(10); await setDoc(doc(db, 'gifts', id), { stars: v.s, max: v.m, used: 0, exp: Timestamp.fromMillis(Date.now() + v.d * 864e5), at: serverTimestamp() }); await log('إنشاء هدية', id, `${v.s} × ${v.m}`); copy(id); again(); });
    $$('[data-cp]', c).forEach(b => { b.onclick = () => copy(b.dataset.cp); });
    $$('[data-gd]', c).forEach(b => { b.onclick = async () => { if (await ask('حذف الهدية؟', 'لن يستطيع أحد استلامها بعد الآن.', 'حذف', true) && await busy(b, () => deleteDoc(doc(db, 'gifts', b.dataset.gd)))) again(); }; });
    $$('[data-p]', c).forEach(b => { b.onclick = () => { const i = SHOP.find(x => x.id === b.dataset.p); form(i.name, [{ k: 'price', label: 'السعر', type: 'number', min: 1, max: 10000000, val: o[i.id]?.price ?? i.price }, { k: 'active', label: 'متاح للشراء', type: 'check', val: o[i.id]?.active !== false }], 'حفظ', async v => { await setDoc(doc(db, 'catalog', i.id), v); await log('تعديل سعر', i.id, v.price); again(); }); }; });
  },

  async schools(c, _a, { alive, again }) {
    const v = rows(await getDocs(query(C('schools'), orderBy('totalSec', 'desc'), limit(200))));
    if (!alive()) return;
    put(c, v.length ? html`<div class="card">${v.map(x => html`<div class="li"><span class="grow"><b>${x.name}</b><small>${dots(`${x.kind} ${x.gov}`, x.province, `${x.members} من ${x.cap}`, `الممثل ${x.ownerName}`)}</small></span><button class="btn s" data-e="${x.id}">تعديل</button></div>`)}</div>` : empty('school', 'لا مؤسسات بعد', 'ينشئها الطلاب من صفحة المدارس.'));
    $$('[data-e]', c).forEach(b => { b.onclick = () => { const x = v.find(y => y.id === b.dataset.e); form(x.name, [{ k: 'name', label: 'الاسم', min: 3, max: 80, val: x.name }, { k: 'kind', label: 'النوع', type: 'select', opts: ['مدرسة', 'إعدادية', 'ثانوية', 'كلية', 'معهد', 'جامعة'], val: x.kind }, { k: 'gov', label: 'الملكية', type: 'select', opts: ['حكومية', 'أهلية'], val: x.gov }, { k: 'province', label: 'المحافظة', type: 'select', opts: PROVINCES, val: x.province }, { k: 'cap', label: 'السعة', type: 'number', min: 1, max: 500, val: x.cap || SCHOOL.cap }], 'حفظ', async w => { await updateDoc(x.ref, { ...w, at: serverTimestamp() }); await log('تعديل مؤسسة', x.id, w.name); again(); }); }; });
  },

  async roles(c, _a, { alive, again }) {
    const v = rows(await getDocs(C('admins'))), own = S.role === 'owner';
    if (!alive()) return;
    put(c, html`<section class="card"><div class="row sb"><h2>فريق الإدارة</h2>${own ? html`<button class="btn pri s" id="a">${icon('plus', 'sm')}عضو</button>` : ''}</div>${v.map(x => html`<div class="li"><span class="grow">${x.name}<small>${ROLE[x.role]}</small></span>${own && x.id !== S.uid ? html`<button class="btn s" data-x="${x.id}">إزالة</button>` : ''}</div>`)}</section>`);
    $('#a', c)?.addEventListener('click', () => form('عضو جديد', [{ k: 't', label: 'رمز الطالب (6 خانات)', min: 6, max: 6, ltr: true }, { k: 'r', label: 'الدور', type: 'select', opts: Object.entries(ROLE).filter(r => r[0] !== 'owner') }], 'إضافة', async f => { const s = await getDocs(query(C('profiles'), where('tag', '==', f.t.toUpperCase()), limit(2))); if (s.size !== 1) throw new OpError('لم أجد طالباً واحداً بهذا الرمز.'); await setDoc(doc(db, 'admins', s.docs[0].id), { role: f.r, name: s.docs[0].data().name, at: serverTimestamp() }); await log('إضافة عضو', s.docs[0].id, ROLE[f.r]); again(); }));
    $$('[data-x]', c).forEach(b => { b.onclick = async () => { if (await ask('إزالة من الفريق؟', 'يفقد صلاحياته فوراً.', 'إزالة', true) && await busy(b, async () => { await deleteDoc(doc(db, 'admins', b.dataset.x)); await log('إزالة عضو', b.dataset.x); })) again(); }; });
  },

  async log(c, _a, { alive }) {
    const v = rows(await getDocs(query(C('adminLog'), orderBy('at', 'desc'), limit(150))));
    if (alive()) put(c, v.length ? html`<div class="card">${v.map(x => html`<div class="li"><span class="grow"><b>${x.act}</b><small>${dots(x.byName, x.detail)}</small></span><small>${ago(x.at)}</small></div>`)}</div>` : empty('list', 'السجل فارغ', 'تظهر هنا كل عملية إدارية.'));
  },
};

async function userPage(c, uid, alive, again) {
  const [s, w, l, ses] = await Promise.all([getDoc(R.profile(uid)), getDocs(R.subs(uid, 'warnings')).then(rows), getDocs(query(R.subs(uid, 'ledger'), orderBy('at', 'desc'), limit(20))).then(rows), getDocs(query(R.subs(uid, 'sessions'), orderBy('endedAt', 'desc'), limit(15))).then(rows)]);
  if (!alive()) return;
  const p = s.data(); if (!p) { put(c, empty('user', 'الحساب غير موجود', 'ربما حذفه صاحبه.')); return; }
  put(c, html`<div class="stack lg"><section class="card stack"><div class="row nw">${avatar(p, 'lg')}<div class="grow"><h2>${name(p)}</h2><p class="mut">${dots(p.tag, p.grade, p.province, p.schoolName)}</p></div>${p.banned ? html`<span class="tag b">موقوف</span>` : ''}</div><div class="stats"><div class="stat"><b class="n gold">${num(p.stars)}</b><span>النجوم</span></div><div class="stat"><b class="n">${hm(p.totalSec)}</b><span>المجموع</span></div><div class="stat"><b class="n">${p.sessions}</b><span>جلسة</span></div><div class="stat"><b class="n">${p.cancels}</b><span>إلغاء</span></div></div>
    <div class="row">${boss() ? html`<button class="btn" id="st">تعديل النجوم</button><button class="btn" id="nm">تعديل الاسم والنبذة</button>` : ''}<button class="btn" id="wr">إنذار</button>${boss() ? html`<button class="btn ${p.banned ? '' : 'danger'}" id="bn">${p.banned ? 'رفع الإيقاف' : 'إيقاف الحساب'}</button>` : ''}</div></section>
    <div class="g2"><section class="card"><h2>الإنذارات</h2>${w.map(x => html`<div class="li"><span class="grow"><b>${x.kind}</b><small>${x.reason}${x.appeal ? `. الاعتراض: ${x.appeal}` : ''}</small></span><button class="btn s" data-w="${x.id}">إلغاء</button></div>`)}${w.length ? '' : html`<p class="mut">لا إنذارات.</p>`}</section><section class="card"><h2>آخر حركات النجوم</h2>${l.map(x => html`<div class="li"><span class="grow">${OPS[x.t] || x.t}<small>${ago(x.at)}</small></span><b class="n ltr ${x.d > 0 ? 'ok' : 'badc'}">${x.d > 0 ? '+' : ''}${x.d}</b></div>`)}</section></div>
    <section class="card"><h2>آخر الجلسات</h2>${ses.map(x => html`<div class="li"><span class="grow">${x.subject}<small>${ago(x.endedAt)}</small></span><b class="n">${hm(x.sec)}</b></div>`)}</section></div>`);
  $('#st', c)?.addEventListener('click', () => form('تعديل النجوم', [{ k: 'd', label: 'المقدار', type: 'number', min: -1000000, max: 1000000, val: 10, hint: 'سالب للخصم.' }, { k: 'r', label: 'السبب', max: 60 }], 'تطبيق', async v => {
    const cur = (await getDoc(R.profile(uid))).data().stars, after = Math.max(0, cur + Math.round(v.d)), d = after - cur; if (!d) throw new OpError('لا تغيير في الرصيد.');
    const b = writeBatch(db); b.update(R.profile(uid), { stars: after }); b.set(doc(R.subs(uid, 'ledger')), { t: 'admin', ref: v.r, d, after, at: serverTimestamp() });
    inbox(b, uid, d > 0 ? `أُضيفت لك ${stars(d)}` : `خُصمت منك ${stars(-d)}`, v.r, 'star', '#/stats'); b.set(doc(C('adminLog')), logRow('تعديل نجوم', uid, `${p.name}: ${d}. ${v.r}`)); await b.commit(); again();
  }));
  $('#nm', c)?.addEventListener('click', () => form('الاسم والنبذة', [{ k: 'name', label: 'الاسم', min: 2, max: 40, val: p.name }, { k: 'bio', label: 'النبذة', type: 'area', rows: 3, max: 160, req: false, val: p.bio }], 'حفظ', async v => { await updateDoc(R.profile(uid), v); await log('تعديل ملف طالب', uid, `${p.name} ← ${v.name}`); again(); }));
  $('#wr', c).onclick = () => form('إنذار', [{ k: 'kind', label: 'النوع', type: 'select', opts: ['إخلال بالالتزام', 'سلوك في الدردشة', 'غش في الساعات', 'أخرى'] }, { k: 'reason', label: 'السبب', type: 'area', max: 300 }], 'إرسال الإنذار', async v => { const b = writeBatch(db); b.set(doc(R.subs(uid, 'warnings')), { ...v, at: serverTimestamp(), by: S.uid, appeal: '' }); inbox(b, uid, `إنذار: ${v.kind}`, v.reason, 'warn', '#/commit'); b.set(doc(C('adminLog')), logRow('إنذار', uid, `${p.name}: ${v.reason}`)); await b.commit(); again(); });
  $$('[data-w]', c).forEach(b => { b.onclick = async () => { if (await busy(b, async () => { await deleteDoc(R.sub(uid, 'warnings', b.dataset.w)); await log('إلغاء إنذار', uid, p.name); })) again(); }; });
  $('#bn', c)?.addEventListener('click', async e => { const btn = e.currentTarget; if (await ask(p.banned ? 'رفع الإيقاف؟' : 'إيقاف الحساب؟', p.name, 'تأكيد', !p.banned) && await busy(btn, async () => { await updateDoc(R.profile(uid), { banned: !p.banned }); await log(p.banned ? 'رفع إيقاف' : 'إيقاف حساب', uid, p.name); })) again(); });
}
