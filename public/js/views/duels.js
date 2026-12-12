// قسم التحديات: ثلاثة أنواع فقط (فرد، مجموعة، مؤسسة) في أربعة تبويبات، والمواسم الرسمية في أعلاه.
import { S, on, friendsOk, other, botOnline } from '../store.js';
import { today, clock, joinChallenge, leaveChallenge, claimContest } from '../ops.js';
import { myBotChallenge, askBotChallenge } from '../guard.js';
import { CONTEST, DAYS_LABEL, PHASE, seasonPhase, dayToDate, dayEndMs } from '../econ.js';
import { APP } from '../config.js';
import { db, doc, collection, query, where, orderBy, limit, onSnapshot, getDoc, getDocs, addDoc, deleteDoc, updateDoc, serverTimestamp, documentId } from '../fb.js';
import { $, $$, html, put, head, empty, icon, hm, busy, ask, sheet, form, toast, dateUTC, mmss, bar, count, DAY, dots, num, ago } from '../ui.js';
import { avatar, crest, back } from '../parts.js';
import * as K from '../compete.js';

const TABS = [['active', 'النشطة'], ['in', 'الواردة'], ['out', 'المرسلة'], ['archive', 'الأرشيف']];
const TYPE = CONTEST.types;
const DESC = { solo: 'صديقك وأنت، والفائز يحصل على 15 نجمة', group: 'مجموعتك التي تقودها ضد مجموعة أخرى', inst: 'مؤسستك التي تمثلها ضد مؤسسة أخرى' };
const MEMBERS = ['عضو واحد', 'عضوان', 'أعضاء', 'عضواً'];
const STUDENTS = ['طالب واحد', 'طالبان', 'طلاب', 'طالباً'];
const ms = K.ms0;

/** الوقت المتبقي بالأيام إن تجاوز يوماً، وإلا بالساعات والدقائق */
const leftText = sec => sec >= 86400 ? `${count(Math.floor(sec / 86400), DAY)}${sec % 86400 >= 3600 ? ` و${hm(sec % 86400)}` : ''}` : hm(Math.max(0, sec));
const startMs = c => dayEndMs(c.startDay - 1), endMs = c => dayEndMs(c.endDay);
const dayDate = n => dateUTC(dayToDate(n));

function stateOf(c, d) {
  if (c.status === 'pending') return [c.to === S.uid ? 'بانتظار ردك' : 'بانتظار الرد', 'g'];
  if (c.status === 'declined') return ['مرفوض', ''];
  if (c.status === 'cancelled') return ['ألغتها الإدارة', 'b'];
  if (c.status === 'done') return c.winner ? [mineSide(c) === sideOfId(c, c.winner) ? 'فزت' : 'انتهت', mineSide(c) === sideOfId(c, c.winner) ? 'k' : ''] : ['تعادل', ''];
  if (c.startDay > d) return [c.startDay === d + 1 ? 'تبدأ الليلة' : 'مجدولة', 'g'];
  if (c.endDay >= d) return ['جارية', 'k'];
  return [c.type === 'solo' ? 'تُحسم الآن' : 'انتهت', ''];
}
const sideOfId = (c, id) => (c.a.id === id ? 'a' : c.b.id === id ? 'b' : '');
/** طرف صاحب الحساب: هو نفسه، أو قائد المجموعة، أو ممثل المؤسسة، أو عضو في القائمة */
const mineSide = c => (c.from === S.uid || c.a.members.includes(S.uid) ? 'a' : c.to === S.uid || c.b.members.includes(S.uid) ? 'b' : '');
const when = (c, d) => c.status === 'pending' ? `أُرسل ${ago(c.at)}`
  : c.status === 'active' && c.startDay > d ? `تبدأ ${c.startDay === d + 1 ? 'الليلة 12:00' : dayDate(c.startDay)}`
    : c.status === 'active' && c.endDay >= d ? `بقي ${leftText((endMs(c) - clock.now()) / 1000)}`
      : c.startDay ? `انتهت ${dayDate(c.endDay)}` : '';
const val = (c, s) => (c.crit === 'avg' ? s.avg : s.total);

// صور الطلاب في فرد ضد فرد وأسماء الأعضاء: تُقرأ مرة وتُحفظ
const people = new Map();
async function loadPeople(uids) {
  const miss = [...new Set(uids)].filter(u => u && !people.has(u));
  for (let i = 0; i < miss.length; i += 30) {
    const s = await getDocs(query(collection(db, 'profiles'), where(documentId(), 'in', miss.slice(i, i + 30)))).catch(() => null);
    s?.docs.forEach(d => people.set(d.id, d.data()));
  }
}
const scores = new Map(), settling = new Set();
async function scoreOf(c) {
  const k = `${c.id}:${c.status}:${c.startDay}:${c.endDay}`, r = scores.get(k);
  if (r && Date.now() - r.t < 60_000) return r.v;
  const v = await K.contestScore(c);
  scores.set(k, { t: Date.now(), v });
  return v;
}
/** فرد ضد فرد بعد نهايته: أي من الطرفين يحسمها حين يفتح القسم */
function autoSettle(c, d) {
  if (c.type !== 'solo' || c.status !== 'active' || c.endDay >= d || settling.has(c.id)) return;
  settling.add(c.id);
  K.settleSolo(c).catch(e => console.warn('settle', c.id, e.code || e.message));
}

export default async function (root, [tab = 'active', id, x], ctx) {
  if (tab === 'bot') return botPage(root, ctx);
  if (tab === 'c' && id) return detail(root, id, ctx);
  if (tab === 'new') { listPage(root, 'active', ctx); return newContest(id, x); }
  return listPage(root, TABS.some(t => t[0] === tab) ? tab : 'active', ctx);
}

// ---------- القائمة ----------
function listPage(root, tab, { off, alive }) {
  put(root, html`${head('التحديات', 'مواجهات على ساعات الدراسة الموثقة فقط', html`<button class="btn pri" id="new">${icon('plus', 'sm')}مواجهة جديدة</button>`)}
    <section class="stack" id="ss"></section>
    <nav class="seg ctabs" aria-label="أقسام التحديات">${TABS.map(([k, t]) => html`<a href="#/duels/${k}" ${k === tab ? 'aria-current' : ''}>${t}<b class="cnt" data-n="${k}" hidden></b></a>`)}</nav>
    <div id="c" class="stack"><div class="sk"></div><div class="sk"></div></div>`);
  const c = $('#c', root);
  $('#new', root).onclick = () => newContest();
  let cs = null, ds = [], seasons = [];

  K.seasonsList().then(list => {
    seasons = list;
    if (!alive()) return;
    // النشط والمفتوح للتسجيل أولاً، ثم المجدول، ثم ما انتهى
    const rank = s => ({ active: 0, registration: 1, paused: 2, scheduled: 3, ended: 4, review: 5, final: 6 })[seasonPhase(s)] ?? 7;
    const cur = list.filter(s => s.status !== 'archived').sort((a, b) => rank(a) - rank(b));
    put($('#ss', root), cur.length ? html`<div class="row sb"><h2>المواسم الرسمية</h2></div><div class="seasons">${cur.map(seasonCard)}</div>` : '');
    if (tab === 'archive') draw();
  }).catch(e => console.warn('seasons', e.code));

  const draw = async () => {
    if (!cs || !alive()) return;
    const d = today(), B = c2 => K.contestBucket(c2, S.uid, d);
    const old = ds.map(o => ({ ...o, bk: o.status === 'pending' ? (o.to === S.uid ? 'in' : 'out') : o.status === 'active' && o.endDay >= d ? 'active' : 'archive' }));
    TABS.forEach(([k]) => {
      const n = cs.filter(c2 => B(c2) === k).length + old.filter(o => o.bk === k).length, e = $(`[data-n="${k}"]`, root);
      if (e) { e.textContent = num(n); e.hidden = !n || k === 'archive' || k === 'out'; e.classList.toggle('hot', k === 'in'); }
    });
    cs.forEach(c2 => autoSettle(c2, d));
    const mine = cs.filter(c2 => B(c2) === tab), legacy = old.filter(o => o.bk === tab), past = tab === 'archive' ? seasons.filter(s => s.status === 'archived') : [];
    await loadPeople(mine.filter(c2 => c2.type === 'solo').flatMap(c2 => [c2.a.id, c2.b.id]));
    if (!alive()) return;
    put(c, html`${mine.length ? mine.map(c2 => card(c2, d)) : legacy.length || past.length ? '' : emptyFor(tab)}
      ${legacy.length ? html`<section class="card"><h2>تحديات النظام السابق</h2><p class="mut">بدأت قبل التحديث ويحسمها البوت كما كانت.</p>${legacy.map(o => oldRow(o, d))}</section>` : ''}
      ${past.length ? html`<h2>مواسم مؤرشفة</h2><div class="seasons">${past.map(seasonCard)}</div>` : ''}`);
    mine.filter(c2 => c2.startDay && c2.startDay <= d && c2.status !== 'declined').forEach(async c2 => {
      const v = await scoreOf(c2).catch(() => null), e = alive() && v && $(`[data-sc="${c2.id}"]`, c);
      if (e) put(e, scoreLine(c2, v));
    });
  };
  off(onSnapshot(query(collection(db, 'contests'), where('users', 'array-contains', S.uid), orderBy('at', 'desc'), limit(80)),
    s => { cs = s.docs.map(d => ({ id: d.id, ...d.data({ serverTimestamps: 'estimate' }) })); draw(); },
    e => { console.warn('contests', e.code); cs = []; draw(); }));
  off(onSnapshot(query(collection(db, 'duels'), where('users', 'array-contains', S.uid)),
    s => { ds = s.docs.map(d => ({ id: d.id, ref: d.ref, ...d.data({ serverTimestamps: 'estimate' }) })).filter(o => o.status !== 'declined'); draw(); }, () => {}));

  c.onkeydown = e => { const a = e.key === 'Enter' && e.target.matches?.('[data-open]') && e.target; if (a) location.hash = `#/duels/c/${a.dataset.open}`; };
  c.onclick = async e => {
    const b = e.target.closest('button'), F = i => cs.find(c2 => c2.id === i);
    if (!b) { const a = e.target.closest('[data-open]'); if (a) location.hash = `#/duels/c/${a.dataset.open}`; return; }
    const { y, n, x, claim, on: oN, ox } = b.dataset;
    if (y) { if (await askBotChallenge('هذه المواجهة') === 'ok') busy(b, () => K.acceptContest(S.uid, F(y)), 'قبلت المواجهة. تبدأ الساعة 12 منتصف الليل.'); }
    else if (n && await ask('رفض المواجهة؟', 'يصل الرفض إلى الطرف الآخر، ويمكنه إرسال طلب جديد.', 'رفض')) busy(b, () => K.declineContest(n));
    else if (x && await ask('سحب الطلب؟', 'يُحذف الطلب قبل أن يرد عليه الطرف الآخر.', 'سحب')) busy(b, () => K.withdrawContest(x));
    else if (claim) busy(b, () => claimContest(S.uid, claim), `استلمت ${CONTEST.prize} نجمة. مبروك الفوز.`);
    else if (oN) busy(b, () => updateDoc(ds.find(o => o.id === oN).ref, { status: 'declined', startDay: 0, endDay: 0 }));
    else if (ox) busy(b, () => deleteDoc(ds.find(o => o.id === ox).ref));
  };
}

const emptyFor = tab => ({
  active: empty('swords', 'لا مواجهات جارية', 'تحدَّ صديقاً، أو قُد مجموعتك أو مؤسستك في مواجهة. الفوز بساعات الدراسة وحدها.', html`<button class="btn pri" data-new>${icon('plus', 'sm')}مواجهة جديدة</button>`),
  in: empty('bell', 'لا طلبات واردة', 'تظهر هنا دعوات المواجهة التي تصلك، فتقبلها أو ترفضها.'),
  out: empty('send', 'لا طلبات مرسلة', 'يبقى الطلب هنا حتى يرد الطرف الآخر.'),
  archive: empty('list', 'الأرشيف فارغ', 'تنتقل المواجهات المنتهية إلى هنا مع نتائجها وساعات كل طرف.'),
})[tab];
document.addEventListener('click', e => { if (e.target.closest('[data-new]')) newContest(); });

const sideMini = (c, k) => {
  const x = c[k], me = c.type === 'solo' && x.id === S.uid;
  return html`<span class="vside">${c.type === 'solo' ? avatar(people.get(x.id), 'md') : crest(x)}<b>${me ? 'أنت' : x.name}</b>${c.type === 'inst' ? html`<small>${dots(x.kind, x.province)}</small>` : c.type === 'group' ? html`<small>${x.members.length ? count(x.members.length, MEMBERS) : 'تُثبت القائمة عند القبول'}</small>` : ''}</span>`;
};
function card(c, d) {
  const [st, cls] = stateOf(c, d), T = TYPE[c.type];
  const act = c.status === 'pending' ? (c.to === S.uid ? html`<span class="row nw"><button class="btn pri s" data-y="${c.id}">قبول</button><button class="btn s" data-n="${c.id}">رفض</button></span>` : c.from === S.uid ? html`<button class="btn s" data-x="${c.id}">سحب الطلب</button>` : '')
    : c.status === 'done' && c.winner === S.uid && !c.paid ? html`<button class="btn pri s" data-claim="${c.id}">${icon('star', 'sm')}استلم ${CONTEST.prize} نجمة</button>` : '';
  return html`<article class="duel card" data-open="${c.id}" tabindex="0"><div class="row sb"><span class="ctag">${icon(T[1], "sm")}${T[0]}</span><span class="tag ${cls}">${st}</span></div>
    <div class="vs">${sideMini(c, 'a')}<span class="vs-x">ضد</span>${sideMini(c, 'b')}</div><div class="dsc" data-sc="${c.id}"></div>
    <div class="row sb"><small class="mut">${dots(DAYS_LABEL[c.days], CONTEST.crit[c.crit], when(c, d))}</small>${act}</div></article>`;
}
function scoreLine(c, v) {
  const A = val(c, v.a), B = val(c, v.b);
  return html`<div class="row sb dsl"><b class="n">${hm(A)}</b><small class="mut">${c.crit === 'avg' ? 'متوسط العضو' : 'ساعات الدراسة'}</small><b class="n">${hm(B)}</b></div>${bar(A + B ? A / (A + B) : 0.5, 'vsb')}`;
}
function oldRow(o, d) {
  const u = o.users.find(x => x !== S.uid), n = o.names?.[u] || 'صديق';
  const st = o.status === 'pending' ? (o.to === S.uid ? html`<button class="btn s" data-on="${o.id}">رفض</button>` : html`<button class="btn s" data-ox="${o.id}">سحب</button>`)
    : o.status === 'done' ? html`<span class="tag ${o.winner === S.uid ? 'k' : ''}">${o.winner === S.uid ? 'فزت' : o.winner ? 'خسرت' : 'تعادل'}</span>`
      : html`<span class="tag g">${o.endDay < d ? 'بانتظار النتيجة' : `ينتهي ${dayDate(o.endDay)}`}</span>`;
  return html`<div class="li">${icon('swords', 'sm')}<span class="grow">${n}<small>${count(o.days, DAY)}</small></span>${st}</div>`;
}

// ---------- المواسم ----------
const audience = s => [s.grades?.length ? s.grades.join('، ') : 'كل المراحل', s.branches?.length ? s.branches.join('، ') : '', s.school ? s.schoolName : s.provinces?.length ? s.provinces.join('، ') : 'العراق كاملاً'];
const PH_CLS = { registration: 'g', active: 'k', paused: 'b', review: 'g', final: 'k', scheduled: '', ended: '', archived: '' };
export function seasonCard(s) {
  const ph = seasonPhase(s, clock.now());
  return html`<a class="scard" href="#/seasons/${s.id}">${s.cover ? html`<img class="scov" src="${s.cover}" alt="" loading="lazy">` : html`<span class="scov art"><svg viewBox="0 0 120 60" aria-hidden="true"><path d="M8 50A60 26 -12 0 1 112 14"/><circle cx="112" cy="14" r="5"/><circle cx="58" cy="34" r="12"/></svg></span>`}
    <span class="sbody"><span class="tag ${PH_CLS[ph] || ''}">${PHASE[ph]}</span><b>${s.name}</b><small>${dots(`${K.shortDate(s.startAt)} - ${K.shortDate(s.endAt)}`, ...audience(s))}</small></span>${icon('go', 'sm')}</a>`;
}

// ---------- تفاصيل مواجهة ----------
function detail(root, id, { off, alive }) {
  put(root, html`${back('#/duels', 'التحديات')}<div id="c" class="stack lg"><div class="sk"></div><div class="sk"></div></div>`);
  const c = $('#c', root);
  let x = null;
  off(onSnapshot(K.CREF(id), async s => {
    if (!s.exists()) { put(c, empty('swords', 'المواجهة غير موجودة', 'ربما سحب المرسل طلبه.')); return; }
    x = { id, ...s.data({ serverTimestamps: 'estimate' }) };
    const d = today(), started = x.startDay && x.startDay <= d && x.status !== 'declined';
    autoSettle(x, d);
    const v = started ? await scoreOf(x).catch(() => null) : null;
    const tops = v ? [...v.a.per.slice(0, 10), ...v.b.per.slice(0, 10)].map(p => p[0]) : [];
    await loadPeople([...(x.type === 'solo' ? [x.a.id, x.b.id] : [x.from, x.to]), ...tops]);
    if (!alive()) return;
    put(c, detailView(x, v, d));
  }, e => { console.warn(e.code); put(c, empty('lock', 'لا يمكنك فتح هذه المواجهة', 'تظهر المواجهة لأطرافها وفريق الإدارة فقط.')); }));

  c.onclick = async e => {
    const b = e.target.closest('button'); if (!b || !x) return;
    const k = b.dataset.k;
    if (k === 'y') { if (await askBotChallenge('هذه المواجهة') === 'ok') busy(b, () => K.acceptContest(S.uid, x), 'قبلت المواجهة. تبدأ الساعة 12 منتصف الليل.'); }
    else if (k === 'n' && await ask('رفض المواجهة؟', 'يصل الرفض إلى الطرف الآخر.', 'رفض')) busy(b, () => K.declineContest(id));
    else if (k === 'x' && await ask('سحب الطلب؟', 'يُحذف الطلب قبل أن يرد عليه الطرف الآخر.', 'سحب') && await busy(b, () => K.withdrawContest(id))) location.hash = '#/duels/out';
    else if (k === 'claim') busy(b, () => claimContest(S.uid, id), `استلمت ${CONTEST.prize} نجمة. مبروك الفوز.`);
    else if (k === 'obj') form('اعتراض على المواجهة', [{ k: 'text', label: 'ما الذي تعترض عليه؟', type: 'area', min: 10, max: 1200, hint: 'يصل إلى فريق الإدارة مع رقم المواجهة، ويُرد عليك في صفحة الدعم.' }], 'إرسال الاعتراض',
      v => addDoc(collection(db, 'tickets'), { uid: S.uid, name: S.me.name, kind: 'اعتراض', text: `مواجهة ${id}: ${v.text}`.slice(0, 1500), status: 'new', reply: '', at: serverTimestamp(), notified: false }).then(() => toast('وصل اعتراضك إلى فريق الإدارة.')));
  };
}

function detailView(x, v, d) {
  const [st, cls] = stateOf(x, d), T = TYPE[x.type], over = x.status === 'done' || (x.status === 'active' && x.endDay < d);
  const big = k => {
    const s = x[k], solo = x.type === 'solo';
    const lead = x.type === 'group' ? people.get(k === 'a' ? x.from : x.to)?.name : '';
    return html`<div class="vside big">${solo ? avatar(people.get(s.id), 'lg') : crest(s, 'lg')}<b>${solo && s.id === S.uid ? 'أنت' : s.name}</b><small>${x.type === 'inst' ? dots(s.kind, s.province) : x.type === 'group' ? (lead ? `القائد ${lead}` : 'مجموعة') : ''}</small></div>`;
  };
  const winK = x.status === 'done' ? sideOfId(x, x.winner) : over && v ? v.lead : '';
  const result = x.status === 'cancelled' ? html`<p class="note b">${icon('x', 'sm')}ألغت الإدارة هذه المواجهة: ${x.reason}</p>`
    : x.status === 'declined' ? html`<p class="note">رُفض طلب المواجهة.</p>`
      : over && (x.status === 'done' || x.type !== 'solo') ? html`<div class="dres ${winK ? 'win' : ''}">${icon(winK ? 'trophy' : 'swords')}<span><small>النتيجة النهائية</small><b>${winK ? `الفائز: ${x[winK].id === S.uid ? 'أنت' : x[winK].name}` : 'تعادل'}</b></span></div>`
        : over ? html`<p class="note">انتهت المواجهة وتُحسم نتيجتها الآن من ساعات الطرفين.</p>` : '';
  const act = x.status === 'pending' ? (x.to === S.uid ? html`<div class="row"><button class="btn pri" data-k="y">قبول المواجهة</button><button class="btn" data-k="n">رفض</button></div>` : x.from === S.uid ? html`<button class="btn" data-k="x">سحب الطلب</button>` : '')
    : x.status === 'done' && x.winner === S.uid ? (x.paid ? html`<span class="tag k">${icon('check', 'sm')}استلمت ${CONTEST.prize} نجمة</span>` : html`<button class="btn pri" data-k="claim">${icon('star', 'sm')}استلم ${CONTEST.prize} نجمة</button>`) : '';
  const time = x.status === 'pending' ? `تبدأ الساعة 12 منتصف الليل بعد القبول، وتستمر ${DAYS_LABEL[x.days]}.`
    : x.startDay > d ? `تبدأ ${x.startDay === d + 1 ? 'الليلة الساعة 12:00' : dayDate(x.startDay)}.` : x.status === 'active' && !over ? `بقي ${leftText((endMs(x) - clock.now()) / 1000)}.` : '';
  const crit = x.crit === 'avg' ? 'متوسط ساعات العضو المؤهل، حتى لا تفوز المجموعة الأكبر بعددها.' : 'إجمالي ساعات الدراسة الموثقة.';
  const row = (t, f, show = y => y, hi = false) => {
    const A = f(v.a), B = f(v.b), w = hi && A !== B ? (A > B ? 'a' : 'b') : '';
    return html`<tr><td class="n ${w === 'a' ? 'best' : ''}">${show(A)}</td><th>${t}</th><td class="n ${w === 'b' ? 'best' : ''}">${show(B)}</td></tr>`;
  };
  const pct = y => `${Math.round(y * 100)}%`;
  const roster = k => html`<section class="card"><div class="row sb"><h2>${x[k].name}</h2><small class="mut">${count(v[k].n, x.type === 'inst' ? STUDENTS : MEMBERS)}</small></div>${v[k].per.slice(0, 10).map(([u, sec], i) => html`<a class="li" href="#/u/${u}"><span class="rk n">${i + 1}</span>${avatar(people.get(u))}<span class="grow">${people.get(u)?.name || 'طالب'}${sec >= CONTEST.activeSec ? '' : html`<small>دون 30 دقيقة</small>`}</span><b class="n">${hm(sec)}</b></a>`)}${v[k].n > 10 ? html`<p class="mut">و${count(v[k].n - 10, x.type === 'inst' ? STUDENTS : MEMBERS)} آخرين.</p>` : ''}${v[k].n ? '' : html`<p class="mut">لا أحد في القائمة.</p>`}</section>`;
  return html`<section class="card duelhero stack"><div class="row sb"><span class="ctag">${icon(T[1], "sm")}${T[0]}</span><span class="tag ${cls}">${st}</span></div>
      <div class="vs lg">${big('a')}<span class="vs-x">ضد</span>${big('b')}</div>
      ${v ? scoreLine(x, v) : ''}
      <dl class="dmeta"><div><dt>المدة</dt><dd>${DAYS_LABEL[x.days]}</dd></div><div><dt>البداية</dt><dd>${x.startDay ? dayDate(x.startDay) : 'بعد القبول'}</dd></div><div><dt>النهاية</dt><dd>${x.endDay ? dayDate(x.endDay) : '—'}</dd></div></dl>
      ${time ? html`<p class="mut">${icon('clock', 'sm')}${time}</p>` : ''}
      <p class="note">${icon('flag', 'sm')}<span><b>معيار الفوز المعلن:</b> ${crit}${x.type === 'solo' ? ` والفائز يحصل على ${CONTEST.prize} نجمة.` : ' لا نقاط ولا نجوم إضافية.'}</span></p>
      ${result}${act}</section>
    ${v ? html`<section class="card"><h2>المقارنة</h2><table class="vt"><thead><tr><th>${x.a.id === S.uid ? 'أنت' : x.a.name}</th><th></th><th>${x.b.id === S.uid ? 'أنت' : x.b.name}</th></tr></thead><tbody>
      ${row('إجمالي ساعات الدراسة', s => s.total, hm, x.crit === 'total')}
      ${x.type === 'solo' ? '' : html`${row(x.type === 'inst' ? 'الطلاب المؤهلون' : 'الأعضاء المؤهلون', s => s.n, num)}${row('متوسط العضو', s => s.avg, hm, x.crit === 'avg')}${row('نسبة النشاط', s => s.rate, pct)}`}
      </tbody></table><p class="mut">الفارق ${hm(Math.abs(val(x, v.a) - val(x, v.b)))}. ${x.type === 'solo' ? '' : 'النشِط من درس 30 دقيقة أو أكثر خلال المواجهة. '}تُحتسب الجلسات المكتملة في أيام المواجهة فقط.${v.shared ? ` ${count(v.shared, MEMBERS)} في المجموعتين معاً لا يُحتسب لأي منهما.` : ''}</p></section>
      ${x.type === 'solo' ? '' : html`<div class="g2">${roster('a')}${roster('b')}</div>`}` : ''}
    ${x.status === 'pending' ? '' : html`<section class="card row sb"><span><b>لديك ملاحظة على النتيجة؟</b><small class="mut">يراجعها فريق الإدارة ويرد عليك.</small></span><button class="btn s" data-k="obj">${icon('flag', 'sm')}اعتراض</button></section>`}`;
}

// ---------- مواجهة جديدة ----------
async function myGroups() {
  const s = await getDocs(query(collection(db, 'groups'), where('members', 'array-contains', S.uid))).catch(() => null);
  return (s?.docs || []).map(d => ({ id: d.id, ...d.data() })).filter(g => g.owner === S.uid);
}
async function mySchool() {
  if (!S.me?.schoolId) return null;
  const s = await getDoc(doc(db, 'schools', S.me.schoolId)).catch(() => null);
  return s?.exists() && s.data().owner === S.uid ? { id: s.id, ...s.data() } : null;
}

export async function newContest(type0, target0) {
  // من اشترك في تحدي تيليغرام الجاري يُسأل أولاً: يبقى فيه أو يلغيه (كما في تحدي الأصدقاء سابقاً)
  if (await askBotChallenge('مواجهة جديدة') !== 'ok') return;
  const wait = sheet('مواجهة جديدة', html`<div class="sk"></div>`);
  const [cfg, groups, school] = await Promise.all([K.contestCfg(), myGroups(), mySchool()]);
  wait.close();
  const why = { solo: friendsOk().length ? '' : 'أضف صديقاً أولاً.', group: groups.length ? '' : 'تحتاج أن تكون قائد مجموعة.', inst: school ? '' : 'تحتاج أن تكون ممثل مؤسسة.' };
  const offOf = k => (!cfg.types.includes(k) ? 'متوقف حالياً' : why[k]);
  if (type0 && !offOf(type0)) return step2(type0, target0, cfg, groups, school);
  const d = sheet('مواجهة جديدة', html`<p class="lead">الفوز بساعات الدراسة الموثقة وحدها، والنجوم لا تحدد الفائز.</p><div class="ctypes">${Object.entries(TYPE).map(([k, [t, ic]]) => html`<button class="ctype" data-t="${k}" ${offOf(k) ? 'disabled' : ''}><span class="bi">${icon(ic)}</span><span class="grow"><b>${t}</b><small>${offOf(k) || DESC[k]}</small></span>${icon('go', 'sm')}</button>`)}</div>${why.solo ? html`<a class="btn block" href="#/people">${icon('users', 'sm')}إضافة أصدقاء</a>` : ''}`);
  $$('[data-t]', d).forEach(b => { b.onclick = () => { d.close(); step2(b.dataset.t, '', cfg, groups, school); }; });
  $('a', d)?.addEventListener('click', () => d.close());
}

async function step2(type, target, cfg, groups, school) {
  const T = TYPE[type];
  let opts = [];
  if (type === 'solo') { opts = friendsOk().map(f => ({ id: other(f), name: f.names[other(f)], meta: '', s: f.names[other(f)] })); await loadPeople(opts.map(o => o.id)); }
  else if (type === 'group') {
    const s = await getDocs(query(collection(db, 'groups'), where('pub', '==', true), limit(80))).catch(() => null);
    const mine = new Set(groups.map(g => g.id));
    opts = (s?.docs || []).map(x => ({ id: x.id, ...x.data() })).filter(g => !mine.has(g.id) && g.owner !== S.uid)
      .map(g => ({ id: g.id, name: g.name, meta: dots(count(g.members.length, MEMBERS), g.grade, g.subject), s: `${g.name} ${g.grade} ${g.subject}` }));
  } else {
    const s = await getDocs(query(collection(db, 'schools'), limit(400))).catch(() => null);
    opts = (s?.docs || []).map(x => ({ id: x.id, ...x.data() })).filter(x => x.id !== school.id && x.owner !== S.uid)
      .map(x => ({ id: x.id, name: x.name, meta: dots(x.kind, x.province, count(x.members, STUDENTS)), s: `${x.name} ${x.kind} ${x.province}` }));
  }
  const days = cfg.days.includes(3) ? 3 : cfg.days[0];
  const d = sheet(T[0], html`<form class="form" id="cf">
    ${type === 'group' && groups.length > 1 ? html`<label class="fld"><span>مجموعتك</span><select name="mine">${groups.map(g => html`<option value="${g.id}">${g.name}</option>`)}</select></label>` : ''}
    <fieldset class="fld"><legend>${type === 'solo' ? 'الصديق' : type === 'group' ? 'المجموعة المنافسة' : 'المؤسسة المنافسة'}</legend>
      ${type === 'solo' ? '' : html`<input type="search" id="q" placeholder="${type === 'group' ? 'ابحث بالاسم أو اكتب رمز المجموعة' : 'ابحث باسم المؤسسة أو المحافظة'}" aria-label="بحث">`}
      <div class="pick" id="pk" role="radiogroup">${opts.length ? opts.map(o => html`<label class="po" data-s="${o.s}"><input type="radio" name="t" value="${o.id}" required ${o.id === target ? 'checked' : ''}>${type === 'solo' ? avatar(people.get(o.id)) : crest(o)}<span class="grow"><b>${o.name}</b>${o.meta ? html`<small>${o.meta}</small>` : ''}</span></label>`) : html`<p class="mut" id="none">${type === 'group' ? 'لا مجموعات عامة أخرى. اكتب رمز المجموعة إن كانت خاصة.' : 'لا مؤسسات أخرى بعد.'}</p>`}</div>
    </fieldset>
    <fieldset class="fld"><legend>المدة</legend><div class="chips">${cfg.days.map(n => html`<label class="chipr"><input type="radio" name="days" value="${n}" ${n === days ? 'checked' : ''} required><span>${DAYS_LABEL[n]}</span></label>`)}</div></fieldset>
    ${type === 'solo' ? '' : html`<fieldset class="fld"><legend>معيار الفوز (يُعلن للطرفين ولا يتغير)</legend>${Object.entries(CONTEST.crit).map(([k, t], i) => html`<label class="po"><input type="radio" name="crit" value="${k}" ${i ? 'checked' : ''}><span class="grow"><b>${t}</b><small>${k === 'avg' ? 'الأعدل حين يختلف عدد الأعضاء: مجموع الساعات مقسوماً على عدد المؤهلين.' : 'مجموع ساعات كل الأعضاء المؤهلين.'}</small></span></label>`)}</fieldset>`}
    <p class="note">${icon('clock', 'sm')}<span>تبدأ المواجهة الساعة 12 منتصف الليل بعد قبولها، وتُحتسب جلسات التركيز المكتملة فقط.${type === 'solo' ? ` الفائز يحصل على ${CONTEST.prize} نجمة، والتعادل بلا جائزة.` : type === 'inst' ? ' قائمة طلاب كل مؤسسة تُجمَّد عند الإرسال والقبول.' : ' قائمة أعضاء كل مجموعة تُجمَّد عند الإرسال والقبول.'}</span></p>
    <button class="btn pri block">${icon('send', 'sm')}إرسال الطلب</button></form>`);
  const f = $('#cf', d), q = $('#q', d);
  q?.addEventListener('input', async () => {
    const t = q.value.trim();
    $$('.po[data-s]', f).forEach(l => { l.hidden = !!t && !l.dataset.s.includes(t) && !l.querySelector('input').value.includes(t.toUpperCase()); });
    // رمز مجموعة خاصة: 8 خانات
    if (type === 'group' && /^[A-Z0-9]{8}$/i.test(t) && !$(`input[value="${t.toUpperCase()}"]`, f)) {
      const g = await getDoc(doc(db, 'groups', t.toUpperCase())).catch(() => null);
      if (g?.exists() && g.data().owner !== S.uid && !groups.some(x => x.id === g.id)) {
        $('#none', f)?.remove();
        $('#pk', f).insertAdjacentHTML('afterbegin', String(html`<label class="po" data-s="${g.data().name}"><input type="radio" name="t" value="${g.id}" required checked>${crest({ id: g.id, name: g.data().name })}<span class="grow"><b>${g.data().name}</b><small>${count(g.data().members.length, MEMBERS)}</small></span></label>`));
      }
    }
  });
  f.onsubmit = async e => {
    e.preventDefault();
    const v = new FormData(f), t = v.get('t');
    if (!t) { toast('اختر الطرف المنافس.', true); return; }
    const r = await busy(e.submitter, () => K.createContest(S.uid, { type, target: t, mine: type === 'group' ? v.get('mine') || groups[0].id : school?.id, days: Number(v.get('days')), crit: v.get('crit') || 'total' }), 'أُرسل طلب المواجهة.');
    if (r) { d.close(); location.hash = '#/duels/out'; }
  };
}

// ---------- تحدي تيليغرام: خارج قسم التحديات، ويُفتح من الصفحة الرئيسية ----------
function botPage(root, { off }) {
  put(root, html`${back('#/', 'الدراسة')}${head('تحدي تيليغرام', 'جلسات جماعية يديرها البوت على مدار اليوم')}<div id="c"></div>`);
  botTab($('#c', root), off);
}
function botTab(c, off) {
  let shown = '';
  const draw = () => {
    const x = S.challenge, now = clock.now() / 1000, act = x?.status === 'active' && x.endAtUnix > now, can = act && !S.join && x.joinUntilUnix > now, off2 = !botOnline() && !myBotChallenge();
    // العدّاد يتحرك كل ثانية، وبقية الصفحة تُرسم عند تغير الحالة فقط حتى لا تضيع الضغطة على الزر
    const k = JSON.stringify([x?.challengeId, x?.status, x?.count, act, can, !!S.join, off2, !!S.priv?.telegram, x?.nextAtUnix > now]), left = act ? x.endAtUnix - now : (x?.nextAtUnix || 0) - now;
    if (k === shown) { const e = $('#lf', c); if (e) e.textContent = mmss(left); if (act && !off2) put($('#br', c), bar(1 - left / x.durationSeconds, 't')); return; }
    shown = k;
    put(c, html`<div class="stack"><p class="mut">تحديات البوت جماعية: ${Math.round((x?.durationSeconds || 3000) / 60)} دقيقة دراسة ثم استراحة، على مدار اليوم. انضم من هنا أو من تيليغرام، وسيرن هاتفك عند الانتهاء.</p>
      ${off2 ? html`<p class="note b">البوت غير متصل الآن. تعود التحديات عند تشغيله.</p>` : act ? html`<div class="card stack"><div class="row sb"><h2>التحدي الجاري</h2><b class="n ltr gold" id="lf">${mmss(left)}</b></div><div id="br">${bar(1 - left / x.durationSeconds, 't')}</div><div class="row sb"><span class="mut">${count(x.count || 0, ['مشارك واحد', 'مشاركان', 'مشاركين', 'مشاركاً'])}</span>${S.join ? html`<span class="row"><span class="tag k">أنت مشترك</span><button class="btn s" id="lv">إلغاء الاشتراك</button></span>` : can ? html`<button class="btn pri" id="j">انضم</button>` : html`<span class="tag">أُغلق الانضمام</span>`}</div></div>` : html`<div class="card row sb"><span>${x?.status === 'completed' ? 'انتهى التحدي. استراحة الآن.' : 'لا يوجد تحدٍّ جارٍ.'}</span>${x?.nextAtUnix > now ? html`<span>القادم بعد <b class="n ltr" id="lf">${mmss(left)}</b></span>` : ''}</div>`}
      ${act && !S.join && !S.priv?.telegram ? html`<p class="note">انضممت من تيليغرام ولا يظهر اشتراكك هنا؟ اربط حسابك أولاً ليتعرف عليك التطبيق.</p>` : ''}
      <div class="row"><a class="btn" href="https://t.me/${APP.bot}" target="_blank" rel="noopener">${icon('tg', 'sm')}فتح البوت</a><a class="btn" href="https://t.me/${APP.channel}" target="_blank" rel="noopener">القناة</a>${S.priv?.telegram ? '' : html`<a class="btn" href="#/link">ربط حسابي</a>`}</div></div>`);
    $('#j', c)?.addEventListener('click', e => busy(e.target, () => joinChallenge(S.uid, x.challengeId), 'انضممت إلى التحدي.'));
  };
  c.onclick = async e => {
    if (!e.target.closest('#lv')) return;
    const x = myBotChallenge();
    if (x && await ask('إلغاء اشتراكك؟', 'لن يسألك البوت عند نهايته ولن تُحسب لك نقطته. يُلغى من تيليغرام أيضاً.', 'إلغاء الاشتراك', true)) busy(null, () => leaveChallenge(S.uid, x.challengeId), 'أُلغي اشتراكك.');
  };
  draw(); off(on('challenge bot priv tick', draw));
}
