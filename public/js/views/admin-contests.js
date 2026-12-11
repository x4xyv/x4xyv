// لوحة المالك: «إدارة التحديات والمواسم». كل تغيير يُكتب معه سطر في سجل الإدارة في الدفعة نفسها، والقواعد ترفضه دونه.
import { S } from '../store.js';
import { R, OpError } from '../ops.js';
import { CONTEST, DAYS_LABEL, SEASON_STATUS, SEASON_KINDS, PRIZE_STATUS, PHASE, seasonPhase, GRADES, PROVINCES, BRANCHES } from '../econ.js';
import { db, doc, collection, query, where, orderBy, limit, getDocs, getDoc, setDoc, writeBatch, serverTimestamp, getCountFromServer, Timestamp } from '../fb.js';
import { $, $$, html, put, empty, icon, form, busy, ask, hm, num, stars, ago, dateStr, timeStr, toast, dots, sheet, count } from '../ui.js';
import { crest } from '../parts.js';
import * as K from '../compete.js';
import { renderAnn, audienceText } from './season.js';

const C = n => collection(db, n), rows = s => s.docs.map(d => ({ id: d.id, ref: d.ref, ...d.data({ serverTimestamps: 'estimate' }) }));
const ms = K.ms0;
const fail = m => { throw new OpError(m); };
const SUBS = [['c', 'المواجهات'], ['s', 'المواسم'], ['obj', 'الاعتراضات'], ['cfg', 'الإعدادات']];
const PH_CLS = { registration: 'g', active: 'k', paused: 'b', review: 'g', final: 'k' };
/** يصرف النجوم بآلية التعديل الإداري الحالية: للمالك والمدير */
const canPay = () => ['owner', 'admin'].includes(S.role);

/** دفعة واحدة: التغيير وسطر السجل الذي يشير إليه */
async function logged(act, target, detail, fn) {
  const b = writeBatch(db), l = doc(C('adminLog'));
  b.set(l, { by: S.uid, byName: S.me.name, act, target, detail: String(detail || '').slice(0, 500), at: serverTimestamp() });
  await fn(b, l.id);
  await b.commit();
}
const inbox = (b, uid, title, body, url, type = 'info') => b.set(doc(R.subs(uid, 'inbox')), { title, body: body.slice(0, 1500), url, type, read: false, at: serverTimestamp() });

export async function contestsPanel(c, a, ctx) {
  const sub = SUBS.some(s => s[0] === a) ? a : 'c';
  if (a === 's' && ctx.b) return seasonAdmin(c, ctx.b, ctx);
  put(c, html`<nav class="seg">${SUBS.map(([k, t]) => html`<a href="#/admin/contests/${k}" ${k === sub ? 'aria-current' : ''}>${t}</a>`)}</nav><div id="cc"><div class="sk"></div></div>`);
  const box = $('#cc', c);
  ({ c: contestsList, s: seasonsList, obj: objections, cfg: settings })[sub](box, ctx);
}

// ---------- المواجهات ----------
async function contestsList(box, { alive, again }) {
  const all = rows(await getDocs(query(C('contests'), orderBy('at', 'desc'), limit(300))));
  if (!alive()) return;
  const n = st => all.filter(x => x.status === st).length;
  put(box, html`<section class="card"><div class="stats"><div class="stat"><b class="n">${num(n('active'))}</b><span>جارية</span></div><div class="stat"><b class="n">${num(n('pending'))}</b><span>بانتظار الرد</span></div><div class="stat"><b class="n">${num(n('done'))}</b><span>محسومة</span></div><div class="stat"><b class="n">${num(n('cancelled'))}</b><span>ملغاة</span></div></div></section>
    <form class="row" id="f"><input name="q" type="search" placeholder="بحث باسم طرف" aria-label="بحث" class="grow"><select name="t" aria-label="النوع"><option value="">كل الأنواع</option>${Object.entries(CONTEST.types).map(([k, [t]]) => html`<option value="${k}">${t}</option>`)}</select><select name="st" aria-label="الحالة"><option value="">كل الحالات</option>${[['pending', 'بانتظار الرد'], ['active', 'جارية'], ['done', 'محسومة'], ['declined', 'مرفوضة'], ['cancelled', 'ملغاة']].map(([k, t]) => html`<option value="${k}">${t}</option>`)}</select></form>
    <div class="card" id="l"></div><p class="mut">آخر 300 مواجهة. افتح أي مواجهة لمراجعة ساعات الطرفين ونتيجتها.</p>`);
  const f = $('#f', box);
  const draw = () => {
    const q = f.elements.q.value.trim(), t = f.elements.t.value, st = f.elements.st.value;
    const v = all.filter(x => (!t || x.type === t) && (!st || x.status === st) && (!q || `${x.a.name} ${x.b.name}`.includes(q)));
    put($('#l', box), v.length ? v.map(x => html`<div class="li"><span class="ctag">${icon(CONTEST.types[x.type][1], 'sm')}</span><span class="grow"><b>${x.a.name} ضد ${x.b.name}</b><small>${dots(CONTEST.types[x.type][0], DAYS_LABEL[x.days], CONTEST.crit[x.crit], x.status === 'cancelled' ? `ملغاة: ${x.reason}` : x.status, ago(x.at))}</small></span><a class="btn s" href="#/duels/c/${x.id}">مراجعة</a>${['pending', 'active'].includes(x.status) ? html`<button class="btn s danger" data-x="${x.id}">إلغاء</button>` : ''}</div>`) : html`<p class="mut">لا مواجهات بهذه التصفية.</p>`);
  };
  f.oninput = draw; f.onsubmit = e => e.preventDefault(); draw();
  box.onclick = e => {
    const b = e.target.closest('[data-x]'); if (!b) return;
    const x = all.find(y => y.id === b.dataset.x);
    form(`إلغاء: ${x.a.name} ضد ${x.b.name}`, [{ k: 'r', label: 'السبب الموثق', type: 'area', min: 3, max: 300, hint: 'يظهر للطرفين في صفحة المواجهة، ويُحفظ في سجل الإدارة.' }], 'إلغاء المواجهة',
      v => logged('إلغاء مواجهة', x.id, `${x.a.name} ضد ${x.b.name}: ${v.r}`, (bt, lid) => {
        bt.update(x.ref, { status: 'cancelled', reason: v.r, log: lid });
        [x.from, x.to].forEach(u => inbox(bt, u, 'أُلغيت مواجهة', `${x.a.name} ضد ${x.b.name}. السبب: ${v.r}`, `#/duels/c/${x.id}`, 'warn'));
      }).then(again));
  };
}

// ---------- الاعتراضات ----------
async function objections(box, { alive, again }) {
  const v = rows(await getDocs(query(C('tickets'), where('kind', '==', 'اعتراض'), limit(150)))).sort((a, b) => b.at - a.at);
  if (!alive()) return;
  const link = t => { const m = t.match(/^(مواجهة|موسم) ([A-Za-z0-9]+):/); return m ? html`<a class="btn s" href="${m[1] === 'مواجهة' ? `#/duels/c/${m[2]}` : `#/admin/contests/s/${m[2]}`}">فتح ${m[1] === 'مواجهة' ? 'المواجهة' : 'الموسم'}</a>` : ''; };
  put(box, v.length ? html`<div class="stack">${v.map(x => html`<section class="card stack"><div class="row sb"><b>${x.name}</b><span class="tag ${x.status === 'new' ? 'g' : ''}">${x.status === 'new' ? 'جديد' : x.status === 'open' ? 'قيد المراجعة' : 'مغلق'}</span></div><p>${x.text}</p>${x.reply ? html`<p class="sol"><b>الرد:</b> ${x.reply}</p>` : ''}<div class="row"><small class="mut grow">${ago(x.at)}</small>${link(x.text)}<button class="btn pri s" data-r="${x.id}">${x.reply ? 'تعديل الرد' : 'الرد'}</button></div></section>`)}</div>`
    : empty('flag', 'لا اعتراضات', 'تصل هنا اعتراضات الطلاب على نتائج المواجهات والمواسم.'));
  box.onclick = e => {
    const b = e.target.closest('[data-r]'); if (!b) return;
    const x = v.find(y => y.id === b.dataset.r);
    form('الرد على الاعتراض', [{ k: 'reply', label: 'الرد', type: 'area', min: 2, max: 1500, val: x.reply }, { k: 'status', label: 'الحالة', type: 'select', opts: [['closed', 'مغلق بعد الرد'], ['open', 'قيد المراجعة']], val: 'closed' }], 'إرسال',
      w => logged('رد على اعتراض', x.id, `${x.name}: ${w.reply}`, bt => {
        bt.update(x.ref, { reply: w.reply, status: w.status, notified: false });
        inbox(bt, x.uid, 'رد على اعتراضك', w.reply, '#/support');
      }).then(again));
  };
}

// ---------- الإعدادات ----------
async function settings(box, { alive, again }) {
  const cfg = await K.contestCfg();
  if (!alive()) return;
  put(box, html`<form class="card form" id="f"><h2>المدد المسموحة</h2><p class="mut">يختار الطالب منها عند إرسال المواجهة. المواجهات الجارية تبقى بمدتها.</p><div class="chips">${CONTEST.days.map(n => html`<label class="chipr"><input type="checkbox" name="d" value="${n}" ${cfg.days.includes(n) ? 'checked' : ''}><span>${DAYS_LABEL[n]}</span></label>`)}</div>
    <h2>أنواع المواجهات المفتوحة</h2><div class="chips">${Object.entries(CONTEST.types).map(([k, [t]]) => html`<label class="chipr"><input type="checkbox" name="t" value="${k}" ${cfg.types.includes(k) ? 'checked' : ''}><span>${t}</span></label>`)}</div>
    <p class="note">جائزة فرد ضد فرد ${stars(CONTEST.prize)} للفائز كما في النظام الحالي، والتعادل بلا جائزة. مواجهات المجموعات والمؤسسات بلا نقاط ولا نجوم.</p><button class="btn pri">حفظ</button></form>`);
  $('#f', box).onsubmit = e => {
    e.preventDefault();
    const fd = new FormData(e.target), days = fd.getAll('d').map(Number), types = fd.getAll('t');
    if (!days.length || !types.length) { toast('اختر مدة واحدة ونوعاً واحداً على الأقل.', true); return; }
    busy(e.submitter, () => logged('مدد المواجهات', 'contests', `${days.join('،')} / ${types.join('،')}`, b => b.set(doc(db, 'config', 'contests'), { days, types })), 'حُفظت الإعدادات.').then(r => r && again());
  };
}

// ---------- المواسم ----------
async function seasonsList(box, { alive }) {
  const list = await K.seasonsList(true);
  const n = await Promise.all(list.map(s => getCountFromServer(collection(db, 'seasons', s.id, 'players')).then(r => r.data().count).catch(() => 0)));
  if (!alive()) return;
  put(box, html`<div class="row sb"><p class="mut grow">كل موسم مستقل ببياناته وترتيبه وأرشيفه. لا يراه الطلاب وهو مسودة.</p><a class="btn pri" href="#/admin/contests/s/new">${icon('plus', 'sm')}موسم جديد</a></div>
    ${list.length ? html`<div class="card">${list.map((s, i) => { const ph = seasonPhase(s); return html`<a class="li" href="#/admin/contests/s/${s.id}"><span class="grow"><b>${s.name}</b><small>${dots(`${dateStr(s.startAt)} - ${dateStr(s.endAt)}`, audienceText(s), count(n[i], ['متنافس واحد', 'متنافسان', 'متنافسين', 'متنافساً']))}</small></span><span class="tag ${PH_CLS[ph] || ''}">${PHASE[ph]}</span>${icon('go', 'sm')}</a>`; })}</div>` : empty('trophy', 'لا مواسم بعد', 'أنشئ موسماً، اكتب إعلان جوائزه، ثم انشره.')}`);
}

const local = t => { const d = new Date(ms(t)); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 16); };
const tsOf = v => Timestamp.fromDate(new Date(v));
const pick = (name, opts, on) => html`<div class="chips">${opts.map(([v, t]) => html`<label class="chipr"><input type="checkbox" name="${name}" value="${v}" ${on.includes(v) ? 'checked' : ''}><span>${t}</span></label>`)}</div>`;

async function imageData(file, maxW, max) {
  const bmp = await createImageBitmap(file).catch(() => fail('تعذر فتح الصورة.'));
  let w = Math.min(maxW, bmp.width), h = Math.round(bmp.height * w / bmp.width), q = 0.82;
  for (;;) {
    const cv = document.createElement('canvas'); cv.width = w; cv.height = h; cv.getContext('2d').drawImage(bmp, 0, 0, w, h);
    const u = cv.toDataURL('image/jpeg', q);
    if (u.length <= max) return u;
    if (w < 360) fail('الصورة كبيرة جداً. اختر صورة أصغر.');
    if (q > 0.62) q -= 0.1; else { w = Math.round(w * 0.8); h = Math.round(h * 0.8); }
  }
}

async function seasonAdmin(c, sid, ctx) {
  if (sid === 'new') return editor(c, null, ctx);
  const snap = await getDoc(K.SREF(sid));
  if (!ctx.alive()) return;
  if (!snap.exists()) { put(c, empty('trophy', 'الموسم غير موجود', 'ربما حُذفت المسودة.')); return; }
  const s = { id: sid, ref: snap.ref, ...snap.data() };
  if (ctx.d === 'edit') return editor(c, s, ctx);
  const ph = seasonPhase(s), players = await getCountFromServer(collection(db, 'seasons', sid, 'players')).then(r => r.data().count).catch(() => 0);
  const prizes = ['final', 'archived'].includes(s.status) ? rows(await getDocs(collection(db, 'seasons', sid, 'prizes'))).sort((a, b) => a.kind.localeCompare(b.kind) || a.rank - b.rank) : [];
  const res = await K.results(sid).catch(() => ({}));
  if (!ctx.alive()) return;
  const A = (k, t, cls = '') => html`<button class="btn ${cls}" data-a="${k}">${t}</button>`;
  const E = html`<a class="btn" href="#/admin/contests/s/${sid}/edit">${icon('edit', 'sm')}تعديل</a>`;
  const actions = {
    draft: [E, A('publish', ms(s.regAt) > Date.now() ? 'نشر وجدولة' : 'نشر', 'pri'), A('del', 'حذف المسودة', 'danger')],
    live: [E, A('pause', 'إيقاف مؤقت'), A('end', 'إنهاء وبدء مراجعة النتائج', 'pri')],
    paused: [E, A('resume', 'استئناف', 'pri'), A('end', 'إنهاء وبدء المراجعة')],
    review: [E, A('rank', 'حفظ الترتيب الحالي', 'pri'), A('final', 'تثبيت النتائج النهائية'), A('reopen', 'إعادة فتح الموسم')],
    final: [E, A('archive', 'أرشفة')],
    archived: [E],
  }[s.status] || [];
  const kinds = s.kinds?.length ? s.kinds : ['solo'];
  put(c, html`<div class="stack lg"><section class="card stack"><div class="row sb"><h2>${s.name}</h2><span class="tag ${PH_CLS[ph] || ''}">${PHASE[ph]}</span></div>
      <dl class="dmeta"><div><dt>التسجيل</dt><dd>${dateStr(s.regAt)}، ${timeStr(s.regAt)}</dd></div><div><dt>البداية</dt><dd>${dateStr(s.startAt)}، ${timeStr(s.startAt)}</dd></div><div><dt>النهاية</dt><dd>${dateStr(s.endAt)}، ${timeStr(s.endAt)}</dd></div><div><dt>المتنافسون</dt><dd>${num(players)}</dd></div></dl>
      <p class="mut">${dots(audienceText(s), kinds.map(k => SEASON_KINDS[k]).join('، '), s.join === 'auto' ? 'تسجيل تلقائي' : 'اشتراك اختياري')}</p>
      ${s.status === 'paused' ? html`<p class="note b">سبب الإيقاف: ${s.note}</p>` : ''}
      <div class="row">${actions}<a class="btn" href="#/seasons/${sid}">${icon('go', 'sm')}كما يراه الطلاب</a></div></section>
    ${['review', 'final', 'archived'].includes(s.status) ? html`<section class="card stack"><h2>إدارة النتائج</h2><p class="mut">${s.status === 'review' ? 'راجع الساعات ثم احفظ الترتيب. يمكن استبعاد متنافس ثبت تلاعبه، ويُسجَّل السبب. بعد التثبيت لا يتغير الترتيب.' : 'النتائج مثبتة.'}</p>
      ${kinds.map(k => html`<details class="q" ${k === 'solo' ? 'open' : ''}><summary class="qt">${SEASON_KINDS[k]} ${res[k] ? html`<small class="mut">محفوظ ${ago(res[k].at)}</small>` : ''}</summary><div data-rk="${k}"><div class="sk"></div></div></details>`)}</section>` : ''}
    ${['final', 'archived'].includes(s.status) ? html`<section class="card stack"><div class="row sb"><h2>إدارة الجوائز</h2><button class="btn pri s" data-a="prize">${icon('plus', 'sm')}فائز</button></div>
      ${s.ann ? html`<details class="q"><summary class="qt">إعلان الجوائز كما نُشر</summary><div class="ann-body">${renderAnn(s.ann, s.imgs)}</div></details>` : html`<p class="mut">لم يُكتب إعلان جوائز لهذا الموسم.</p>`}
      ${prizes.length ? prizes.map(z => html`<div class="li"><span class="rk n">${num(z.rank)}</span><span class="grow"><b>${z.name}</b><small>${dots(SEASON_KINDS[z.kind], z.prize, PRIZE_STATUS[z.status], z.deliveredAt ? `سُلّمت ${dateStr(z.deliveredAt)}` : '', z.confirmed ? 'أكد الفائز الاستلام' : '', z.stars ? (z.starsPaid ? `صُرفت ${stars(z.stars)}` : `${stars(z.stars)} لم تُصرف`) : '', z.notes)}</small></span>${z.stars && !z.starsPaid && z.uid && canPay() ? html`<button class="btn s pri" data-pay="${z.id}">صرف النجوم</button>` : ''}<button class="btn s" data-z="${z.id}">تحديث</button></div>`) : html`<p class="mut">لا سجلات بعد. أضف كل فائز وجائزته كما في الإعلان، ثم تابع تسليمها.</p>`}
      <p class="mut">لا شيء يُسلَّم تلقائياً. النجوم تُصرف مرة واحدة بالتعديل الإداري المعتاد، ويظهر الصرف في سجل الفائز.</p></section>` : ''}</div>`);

  // جداول الترتيب الحية للمراجعة
  const boards = {};
  const loadBoard = async k => {
    const e = $(`[data-rk="${k}"]`, c); if (!e) return;
    try {
      const list = boards[k] = k === 'solo' ? (await K.topPlayers(sid, 100)).map(x => ({ id: x.uid, name: x.name, avatar: x.avatar, sec: x.sec, sub: x.schoolName || x.province }))
        : k === 'group' ? (await K.groupBoard(sid)).slice(0, 100).map(x => ({ id: x.gid, name: x.name, sec: x.sec, n: x.n, avg: x.avg, lead: x.lead }))
          : (await K.instBoard(sid)).slice(0, 100).map(x => ({ id: x.id, name: x.name, sec: x.sec, n: x.n, avg: x.avg }));
      ranked(list);
      const show = res[k] && s.status !== 'review' ? res[k].rows : list;
      put(e, show.length ? show.map(x => html`<div class="li"><span class="rk n">${num(x.rank)}</span><span class="grow"><b>${x.name}</b><small>${dots(x.sub, x.n ? `${num(x.n)} مشارك` : '', x.avg ? `متوسط ${hm(x.avg)}` : '')}</small></span><b class="n">${hm(x.sec)}</b>${k === 'solo' && s.status === 'review' ? html`<a class="btn s" href="#/admin/users/${x.id}">الجلسات</a><button class="btn s danger" data-out="${x.id}">استبعاد</button>` : ''}</div>`) : html`<p class="mut">لا مشاركين في هذا الترتيب.</p>`);
    } catch (er) { console.warn(er); put(e, html`<p class="mut">تعذر حساب الترتيب.</p>`); }
  };
  kinds.forEach(k => { if ($(`[data-rk="${k}"]`, c)) loadBoard(k); });

  const status = (st, act, extra = {}, detail = '') => logged(act, sid, detail || s.name, (b, lid) => b.set(s.ref, { ...strip(s), ...extra, status: st, by: S.uid, at: serverTimestamp(), log: lid }));
  c.onclick = async e => {
    const b = e.target.closest('button'); if (!b) return;
    const k = b.dataset.a, again = ctx.again;
    if (k === 'publish' && await ask('نشر الموسم؟', 'يظهر للطلاب فوراً بإعلانه وشروطه.', 'نشر')) busy(b, () => status('live', 'نشر موسم', { note: '' }), 'نُشر الموسم.').then(r => r && again());
    if (k === 'del' && await ask('حذف المسودة؟', 'لا يمكن التراجع.', 'حذف', true)) busy(b, () => logged('حذف مسودة موسم', sid, s.name, bt => bt.delete(s.ref))).then(r => { if (r) location.hash = '#/admin/contests/s'; });
    if (k === 'pause') form('إيقاف مؤقت', [{ k: 'n', label: 'السبب', type: 'area', min: 3, max: 300, hint: 'يظهر للطلاب في صفحة الموسم.' }], 'إيقاف', v => status('paused', 'إيقاف موسم', { note: v.n }, `${s.name}: ${v.n}`).then(again));
    if (k === 'resume') busy(b, () => status('live', 'استئناف موسم', { note: '' }), 'استؤنف الموسم.').then(r => r && again());
    if (k === 'end' && await ask('إنهاء الموسم؟', Date.now() < ms(s.endAt) ? 'ينتهي الآن قبل موعده، ولا تُحتسب أي ساعات بعد هذه اللحظة، ثم تبدأ مراجعة النتائج.' : 'تبدأ مراجعة النتائج. تُقبل مزامنة الجلسات التي انتهت قبل النهاية.', 'إنهاء')) {
      // إنهاء مبكر: النهاية الآن، والبداية والتسجيل لا يتجاوزانها
      const t = Date.now(), early = t < ms(s.endAt), st0 = Math.min(ms(s.startAt), t - 1000), rg0 = Math.min(ms(s.regAt), st0);
      busy(b, () => status('review', 'إنهاء موسم', { note: '', ...(early ? { endAt: Timestamp.fromMillis(t), startAt: Timestamp.fromMillis(st0), regAt: Timestamp.fromMillis(rg0) } : {}) })).then(r => r && again());
    }
    if (k === 'reopen' && await ask('إعادة فتح الموسم؟', 'يعود منشوراً ويستمر احتساب الساعات حتى موعد نهايته.', 'إعادة فتح')) busy(b, () => status('live', 'إعادة فتح موسم', { note: '' })).then(r => r && again());
    if (k === 'rank') busy(b, async () => {
      await Promise.all(kinds.map(x => boards[x] ? null : loadBoard(x)));
      const n = await getCountFromServer(collection(db, 'seasons', sid, 'players')).then(r => r.data().count);
      await logged('حفظ ترتيب موسم', sid, s.name, (bt, lid) => kinds.forEach(x => bt.set(doc(db, 'seasons', sid, 'results', x), { rows: (boards[x] || []).slice(0, 100), n: x === 'solo' ? n : (boards[x] || []).length, by: S.uid, at: serverTimestamp(), log: lid })));
    }, 'حُفظ الترتيب.').then(r => r && again());
    if (k === 'final') {
      if (!kinds.every(x => res[x])) { toast('احفظ الترتيب أولاً.', true); return; }
      if (await ask('تثبيت النتائج النهائية؟', 'لا يتغير الترتيب بعدها، وتبدأ متابعة تسليم الجوائز.', 'تثبيت')) busy(b, () => status('final', 'تثبيت نتائج موسم'), 'ثُبتت النتائج.').then(r => r && again());
    }
    if (k === 'archive' && await ask('أرشفة الموسم؟', 'يبقى بنتائجه وجوائزه في أرشيف التحديات.', 'أرشفة')) busy(b, () => status('archived', 'أرشفة موسم')).then(r => r && again());
    if (k === 'prize') prizeForm(s, res, null, again);
    if (b.dataset.z) prizeForm(s, res, prizes.find(z => z.id === b.dataset.z), again);
    if (b.dataset.pay) {
      const z = prizes.find(x => x.id === b.dataset.pay);
      if (await ask(`صرف ${stars(z.stars)} إلى ${z.name}؟`, 'تُضاف إلى رصيده مرة واحدة ويُسجَّل الصرف في سجل الجائزة.', 'صرف')) busy(b, async () => {
        const p = (await getDoc(R.profile(z.uid))).data() || fail('حساب الفائز غير موجود.');
        await logged('صرف نجوم جائزة', sid, `${z.name}: ${z.stars}`, (bt, lid) => {
          bt.set(z.ref, { ...strip(z), starsPaid: true, by: S.uid, at: serverTimestamp(), log: lid });
          bt.update(R.profile(z.uid), { stars: p.stars + z.stars });
          bt.set(doc(R.subs(z.uid, 'ledger')), { t: 'admin', ref: `جائزة ${s.name}`.slice(0, 60), d: z.stars, after: p.stars + z.stars, at: serverTimestamp() });
          inbox(bt, z.uid, `أُضيفت لك ${stars(z.stars)}`, `جائزة المركز ${z.rank} في ${s.name}.`, `#/seasons/${sid}`, 'star');
        });
      }, 'صُرفت النجوم.').then(r => r && again());
    }
    if (b.dataset.out) {
      const x = boards.solo?.find(y => y.id === b.dataset.out);
      form(`استبعاد ${x?.name || ''}`, [{ k: 'r', label: 'السبب', type: 'area', min: 3, max: 300 }], 'استبعاد', v => logged('استبعاد من موسم', sid, `${x?.name}: ${v.r}`, bt => {
        bt.delete(doc(db, 'seasons', sid, 'players', b.dataset.out));
        inbox(bt, b.dataset.out, `استُبعدت من ${s.name}`, v.r, `#/seasons/${sid}`, 'warn');
      }).then(again));
    }
  };
}
const strip = o => { const { id: _i, ref: _r, ...rest } = o; return rest; };
/** ترتيب تنافسي: المتساوون في الساعات يأخذون المركز نفسه */
function ranked(list) {
  list.forEach((x, i) => { x.rank = i && list[i - 1].sec === x.sec ? list[i - 1].rank : i + 1; });
  return list;
}

function prizeForm(s, res, z, again) {
  const kinds = s.kinds?.length ? s.kinds : ['solo'];
  const opts = kinds.flatMap(k => (res[k]?.rows || []).map(r => [`${k}|${r.id}`, `${SEASON_KINDS[k]}: ${r.rank}. ${r.name} (${hm(r.sec)})`]));
  if (!z && !opts.length) { toast('لا ترتيب محفوظ لهذا الموسم.', true); return; }
  const fields = [
    ...(z ? [] : [{ k: 't', label: 'الفائز من النتائج النهائية', type: 'select', opts }]),
    { k: 'prize', label: 'الجائزة كما في الإعلان', type: 'area', rows: 2, max: 500, req: false, val: z?.prize || '' },
    { k: 'stars', label: 'نجوم مدار ضمن الجائزة (اختياري)', type: 'number', min: 0, max: 100000, val: z?.stars || 0, hint: z?.starsPaid ? 'صُرفت ولا تتغير.' : 'تُصرف بزر منفصل مرة واحدة.' },
    { k: 'status', label: 'حالة التسليم', type: 'select', opts: Object.entries(PRIZE_STATUS), val: z?.status || 'contact' },
    { k: 'notes', label: 'ملاحظات المالك', type: 'area', rows: 2, max: 1000, req: false, val: z?.notes || '' },
  ];
  form(z ? `جائزة ${z.name}` : 'سجل جائزة', fields, 'حفظ', async v => {
    let base = z;
    if (!z) {
      const [k, id] = v.t.split('|'), r = res[k].rows.find(x => x.id === id);
      const uid = k === 'solo' ? id : k === 'group' ? r.lead || '' : (await getDoc(doc(db, 'schools', id))).data()?.owner || '';
      base = { kind: k, target: id, uid, name: r.name, rank: r.rank, deliveredAt: null, confirmed: false, confirmedAt: null, starsPaid: false };
    }
    const stars0 = base.starsPaid ? base.stars : Math.round(v.stars) || 0;
    const ref = z ? z.ref : doc(collection(db, 'seasons', s.id, 'prizes'));
    const delivered = v.status === 'done' ? (base.deliveredAt || Timestamp.now()) : base.deliveredAt || null;
    await logged(z ? 'تحديث جائزة' : 'سجل جائزة', s.id, `${base.name}: ${PRIZE_STATUS[v.status]}. ${v.prize}`, (b, lid) => {
      b.set(ref, { ...strip(base), prize: v.prize, stars: stars0, status: v.status, notes: v.notes, deliveredAt: delivered, by: S.uid, at: serverTimestamp(), log: lid });
      if (base.uid && (!z || z.status !== v.status)) inbox(b, base.uid, `جائزتك في ${s.name}: ${PRIZE_STATUS[v.status]}`, v.prize || `المركز ${base.rank}`, `#/seasons/${s.id}`);
    });
    again();
  });
}

// ---------- محرر الموسم ----------
async function editor(c, s, { alive, again }) {
  const schools = rows(await getDocs(query(C('schools'), limit(400)))).sort((a, b) => a.name.localeCompare(b.name, 'ar'));
  if (!alive()) return;
  const now = Date.now(), day = 86400000;
  const v = s || { name: '', desc: '', ann: '', cover: '', imgs: [], grades: [], branches: [], provinces: [], school: '', schoolName: '', kinds: ['solo'], join: 'opt', regAt: now + day, startAt: now + 3 * day, endAt: now + 63 * day, status: 'draft', note: '', top: 50 };
  let cover = v.cover || '', imgs = [...(v.imgs || [])];
  const scope = v.school ? 'school' : v.provinces?.length ? 'prov' : 'iraq';
  const EMO = ['🏆', '🥇', '🥈', '🥉', '🎁', '📱', '💰', '⭐', '📚', '🔥', '✅', '📅', '🎓', '👏'];
  put(c, html`<form class="stack lg" id="ed">
    <section class="card form"><h2>${s ? 'تعديل الموسم' : 'موسم جديد'}</h2>
      <label class="fld"><span>الاسم</span><input name="name" required minlength="3" maxlength="80" value="${v.name}" placeholder="موسم أبطال السادس العلمي"></label>
      <label class="fld"><span>الوصف</span><textarea name="desc" rows="2" maxlength="400" placeholder="جملة تشرح المنافسة">${v.desc}</textarea></label>
      <div class="fld"><span>الغلاف</span><div class="row"><span id="cv">${cover ? html`<img class="scov" src="${cover}" alt="">` : html`<span class="scov art"></span>`}</span><label class="btn s">${icon('image', 'sm')}اختيار صورة<input type="file" accept="image/*" id="cvf" hidden></label>${html`<button type="button" class="btn s" id="cvx" ${cover ? '' : 'hidden'}>إزالة</button>`}</div></div></section>
    <section class="card form"><h2>الفئة المستهدفة</h2><p class="mut">دون اختيار = الجميع. يمكن دمج الشروط، والأهلية من بيانات الحساب الحالية.</p>
      <div class="fld"><span>المراحل</span>${pick('grades', GRADES.map(g => [g, g]), v.grades)}</div>
      <div class="fld"><span>الفرع</span>${pick('branches', BRANCHES.map(g => [g, g]), v.branches)}</div>
      <fieldset class="fld"><legend>النطاق</legend><div class="chips">${[['iraq', 'العراق كاملاً'], ['prov', 'محافظات محددة'], ['school', 'مؤسسة محددة']].map(([k, t]) => html`<label class="chipr"><input type="radio" name="scope" value="${k}" ${k === scope ? 'checked' : ''}><span>${t}</span></label>`)}</div></fieldset>
      <div class="fld" id="sp" ${scope === 'prov' ? '' : 'hidden'}>${pick('provinces', PROVINCES.map(g => [g, g]), v.provinces)}</div>
      <label class="fld" id="ss" ${scope === 'school' ? '' : 'hidden'}><span>المؤسسة</span><select name="school"><option value="">اختر</option>${schools.map(x => html`<option value="${x.id}" ${x.id === v.school ? 'selected' : ''}>${x.name} (${x.kind}، ${x.province})</option>`)}</select></label></section>
    <section class="card form"><h2>المشاركون والترتيب</h2>
      <div class="fld"><span>أنواع الترتيب (لكل نوع ترتيب مستقل)</span>${pick('kinds', Object.entries(SEASON_KINDS), v.kinds)}</div>
      <fieldset class="fld"><legend>طريقة الاشتراك</legend><div class="chips">${[['auto', 'تسجيل تلقائي للمؤهلين'], ['opt', 'زر «انضم إلى الموسم»']].map(([k, t]) => html`<label class="chipr"><input type="radio" name="join" value="${k}" ${k === v.join ? 'checked' : ''}><span>${t}</span></label>`)}</div></fieldset>
      <label class="fld"><span>عدد المراكز الظاهرة في الترتيب</span><input name="top" type="number" min="10" max="100" value="${v.top}" required></label></section>
    <section class="card form"><h2>المدة</h2><p class="mut">أي مدة يختارها المالك. الساعات تُحتسب من البداية إلى النهاية فقط.</p>
      <div class="g2"><label class="fld"><span>فتح التسجيل</span><input name="regAt" type="datetime-local" required value="${local(v.regAt)}"></label><label class="fld"><span>البداية</span><input name="startAt" type="datetime-local" required value="${local(v.startAt)}"></label><label class="fld"><span>النهاية</span><input name="endAt" type="datetime-local" required value="${local(v.endAt)}"></label></div>
      <p class="mut" id="dur"></p></section>
    <section class="card form"><h2>إعلان الجوائز وشروط الموسم</h2><p class="mut">اكتبه بحرية كما تريد. يظهر للطلاب كاملاً كما كتبته، ويمكن أن يكون الموسم بلا جوائز.</p>
      <div class="row ed-tools" role="toolbar" aria-label="تنسيق الإعلان"><button type="button" class="btn s" data-w="## ">عنوان</button><button type="button" class="btn s" data-w="- ">قائمة</button><button type="button" class="btn s" data-w="1. ">قائمة مرقمة</button><button type="button" class="btn s" data-b>غامق</button><button type="button" class="btn s" id="emo">😀 رمز</button><label class="btn s">${icon('image', 'sm')}صورة<input type="file" accept="image/*" id="imf" hidden></label><button type="button" class="btn s" id="pv">معاينة</button></div>
      <div class="chips" id="emos" hidden>${EMO.map(e => html`<button type="button" class="chip" data-e="${e}">${e}</button>`)}</div>
      <textarea name="ann" rows="12" maxlength="10000" id="ann" placeholder="## 🏆 جوائز الموسم&#10;- المركز الأول: ...&#10;- المركز الثاني: ...&#10;&#10;**شروط الاستحقاق:** ...">${v.ann}</textarea>
      <small class="mut" id="ic"></small><div class="card ann-body" id="prev" hidden></div></section>
    <div class="row"><button class="btn pri">${s ? 'حفظ التعديل' : 'حفظ مسودة'}</button><a class="btn" href="${s ? `#/admin/contests/s/${s.id}` : '#/admin/contests/s'}">رجوع</a></div></form>`);
  const f = $('#ed', c), ann = $('#ann', c);
  const dur = () => { const a = new Date(f.elements.startAt.value), b = new Date(f.elements.endAt.value), d = Math.round((b - a) / day); $('#dur', c).textContent = d > 0 ? `مدة الموسم ${count(d, ['يوم واحد', 'يومان', 'أيام', 'يوماً'])}.` : 'النهاية يجب أن تكون بعد البداية.'; };
  const imgNote = () => { $('#ic', c).textContent = imgs.length ? `صور الإعلان: ${imgs.length} من 3. اكتب [صورة 1] في سطر مستقل حيث تريدها.` : 'يمكن إضافة حتى 3 صور داخل الإعلان.'; };
  dur(); imgNote();
  f.addEventListener('input', e => { if (['startAt', 'endAt'].includes(e.target.name)) dur(); if (!$('#prev', c).hidden) put($('#prev', c), renderAnn(ann.value, imgs)); });
  f.addEventListener('change', e => { if (e.target.name === 'scope') { $('#sp', c).hidden = e.target.value !== 'prov'; $('#ss', c).hidden = e.target.value !== 'school'; } });
  const wrap = (pre, post = '') => { const a = ann.selectionStart, b = ann.selectionEnd, t = ann.value; const ls = t.lastIndexOf('\n', a - 1) + 1; if (!post) { ann.setRangeText(pre, ls, ls, 'end'); } else { ann.setRangeText(pre + t.slice(a, b) + post, a, b, 'end'); } ann.focus(); ann.dispatchEvent(new Event('input', { bubbles: true })); };
  $$('[data-w]', c).forEach(b => { b.onclick = () => wrap(b.dataset.w); });
  $('[data-b]', c).onclick = () => wrap('**', '**');
  $('#emo', c).onclick = () => { $('#emos', c).hidden = !$('#emos', c).hidden; };
  $$('[data-e]', c).forEach(b => { b.onclick = () => { ann.setRangeText(b.dataset.e, ann.selectionStart, ann.selectionEnd, 'end'); ann.focus(); }; });
  $('#pv', c).onclick = e => { const p = $('#prev', c); p.hidden = !p.hidden; e.currentTarget.textContent = p.hidden ? 'معاينة' : 'إخفاء المعاينة'; put(p, renderAnn(ann.value, imgs)); };
  $('#cvf', c).onchange = async e => { const file = e.target.files[0]; if (!file) return; const u = await busy(null, () => imageData(file, 1200, 380000)); if (u) { cover = u; put($('#cv', c), html`<img class="scov" src="${cover}" alt="">`); $('#cvx', c).hidden = false; } };
  $('#cvx', c).onclick = e => { cover = ''; put($('#cv', c), html`<span class="scov art"></span>`); e.currentTarget.hidden = true; };
  $('#imf', c).onchange = async e => {
    const file = e.target.files[0]; e.target.value = ''; if (!file) return;
    if (imgs.length >= 3) { toast('ثلاث صور كحد أعلى.', true); return; }
    const u = await busy(null, () => imageData(file, 900, 150000));
    if (u) { imgs.push(u); wrap(`[صورة ${imgs.length}]\n`); imgNote(); }
  };
  f.onsubmit = e => {
    e.preventDefault();
    const fd = new FormData(f), sc = fd.get('scope'), school = sc === 'school' ? fd.get('school') : '';
    const out = {
      name: fd.get('name').trim(), desc: fd.get('desc').trim(), ann: fd.get('ann'), cover, imgs,
      grades: fd.getAll('grades'), branches: fd.getAll('branches'), provinces: sc === 'prov' ? fd.getAll('provinces') : [],
      school, schoolName: school ? schools.find(x => x.id === school)?.name || '' : '',
      kinds: fd.getAll('kinds'), join: fd.get('join'), top: Math.round(Number(fd.get('top'))),
      regAt: tsOf(fd.get('regAt')), startAt: tsOf(fd.get('startAt')), endAt: tsOf(fd.get('endAt')),
    };
    const bad = !out.kinds.length ? 'اختر نوع ترتيب واحداً على الأقل.' : sc === 'school' && !school ? 'اختر المؤسسة.' : sc === 'prov' && !out.provinces.length ? 'اختر محافظة واحدة على الأقل.'
      : ms(out.regAt) > ms(out.startAt) ? 'فتح التسجيل يكون قبل البداية أو معها.' : ms(out.startAt) >= ms(out.endAt) ? 'النهاية بعد البداية.' : '';
    if (bad) { toast(bad, true); return; }
    const ref = s ? s.ref : doc(C('seasons'));
    busy(e.submitter, () => logged(s ? 'تعديل موسم' : 'إنشاء موسم', ref.id, out.name, (b, lid) => b.set(ref, { ...out, status: s ? s.status : 'draft', note: s ? s.note : '', by: S.uid, at: serverTimestamp(), log: lid })), s ? 'حُفظ التعديل.' : 'حُفظت المسودة.')
      .then(r => { if (r) location.hash = `#/admin/contests/s/${ref.id}`; });
  };
}
