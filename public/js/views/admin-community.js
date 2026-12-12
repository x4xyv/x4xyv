// لوحة إشراف المجتمع: البلاغات، ومراجعة المحتوى، والإخفاء والحذف بسبب، والتحذير، وتقييد النشر، ومدة القصص.
// كل إجراء يُكتب معه سطر في سجل الإدارة في الدفعة نفسها، والقواعد ترفضه دونه.
import { S } from '../store.js';
import { R, clock } from '../ops.js';
import { RX, KINDS, communityCfg } from '../social.js';
import { db, doc, collection, query, where, orderBy, limit, getDocs, getDoc, writeBatch, serverTimestamp, Timestamp, increment } from '../fb.js';
import { $, $$, html, put, empty, icon, busy, ask, ago, dateStr, timeStr, sheet, num } from '../ui.js';
import { avatar } from '../parts.js';
import { profiles } from './groups.js';

const C = n => collection(db, n), rows = s => s.docs.map(d => ({ id: d.id, ref: d.ref, ...d.data({ serverTimestamps: 'estimate' }) }));
const SUBS = [['r', 'البلاغات'], ['h', 'المخفية'], ['l', 'المقيّدون'], ['cfg', 'الإعدادات']];
const REF = { posts: 'منشور', comments: 'تعليق', stories: 'قصة' };
const refKind = ref => (!ref ? 'حساب أو رسالة' : ref.includes('/comments/') ? REF.comments : REF[ref.split('/')[0]] || 'محتوى');
const ms = t => t?.toMillis?.() ?? 0;
const canCfg = () => ['owner', 'admin', 'dev', 'mod'].includes(S.role);

function logRow(b, act, target, detail, id) {
  const l = id ? doc(C('adminLog'), id) : doc(C('adminLog'));
  b.set(l, { by: S.uid, byName: S.me.name, act, target, detail: String(detail || '').slice(0, 500), at: serverTimestamp() });
  return l.id;
}
const inbox = (b, uid, title, body, type = 'warn', url = '#/news/inbox') => b.set(doc(R.subs(uid, 'inbox')), { title, body: body.slice(0, 1500), url, type, read: false, at: serverTimestamp() });

/** سبب إلزامي لكل إجراء على محتوى أو حساب */
const reason = (title, text, extra = '') => new Promise(res => {
  const d = sheet(title, html`<form class="form"><p class="lead">${text}</p>${extra}<label class="fld"><span>السبب</span><textarea name="why" rows="3" required minlength="3" maxlength="300" placeholder="يصل السبب إلى الطالب ويُحفظ في السجل"></textarea></label><button class="btn danger block">تنفيذ</button></form>`);
  let v = null;
  $('form', d).onsubmit = e => { e.preventDefault(); v = { why: e.target.elements.why.value.trim(), days: +(e.target.elements.days?.value || 0) }; d.close(); };
  d.addEventListener('close', () => res(v));
});

// ---- الإجراءات ----
export const act = {
  async hidePost(p, why, on = true) {
    const b = writeBatch(db), log = logRow(b, on ? 'إخفاء منشور' : 'إظهار منشور', p.id, `${p.name}: ${why}`);
    b.update(doc(db, 'posts', p.id), { hid: on, why: on ? why : '', log });
    if (on) inbox(b, p.uid, 'أُخفي منشورك عن المجتمع', `السبب: ${why}\nيبقى ظاهراً لك وحدك في «منشوراتي».`, 'warn', '#/people/mine');
    await b.commit();
  },
  async remove(path, x, why) {
    const id = path.split('/').pop(), b = writeBatch(db);
    logRow(b, `حذف ${refKind(path)}`, id, `${x.name || ''}: ${why}`, 'x' + id);
    b.delete(doc(db, path));
    if (path.includes('/comments/')) { const pid = path.split('/')[1]; if ((await getDoc(doc(db, 'posts', pid)).catch(() => null))?.exists()) b.update(doc(db, 'posts', pid), { nc: increment(-1), lc: id }); }
    if (x.uid) inbox(b, x.uid, `حُذف ${refKind(path)} لك من المجتمع`, `السبب: ${why}`);
    await b.commit();
  },
  async warn(uid, nm, why) {
    const b = writeBatch(db);
    logRow(b, 'تحذير طالب', uid, `${nm}: ${why}`);
    b.set(doc(R.subs(uid, 'warnings')), { kind: 'المجتمع', reason: why, at: serverTimestamp(), by: S.uid, appeal: '' });
    inbox(b, uid, 'تحذير من مشرف المجتمع', `السبب: ${why}\nيمكنك الاعتراض من «حسابي».`);
    await b.commit();
  },
  async restrict(uid, nm, why, days) {
    const b = writeBatch(db), until = Timestamp.fromMillis(clock.now() + days * 864e5);
    const log = logRow(b, days ? 'تقييد النشر' : 'رفع تقييد النشر', uid, `${nm}: ${days ? `${days} يوم. ` : ''}${why}`);
    b.set(doc(db, 'restrict', uid), { until: days ? until : serverTimestamp(), why, by: S.uid, at: serverTimestamp(), log });
    inbox(b, uid, days ? 'قُيّد نشرك في المجتمع مؤقتاً' : 'رُفع تقييد النشر', days ? `حتى ${dateStr(until)}. السبب: ${why}\nتبقى القراءة والمراسلة متاحة.` : why);
    await b.commit();
  },
};

export async function communityPanel(c, a, ctx) {
  const sub = SUBS.some(s => s[0] === a) ? a : 'r';
  put(c, html`<nav class="seg">${SUBS.map(([k, t]) => html`<a href="#/admin/community/${k}" ${k === sub ? 'aria-current' : ''}>${t}</a>`)}</nav><div id="cc"><div class="sk"></div></div>`);
  const box = $('#cc', c);
  if (sub === 'r') return reports(box, ctx);
  if (sub === 'h') return hiddenPosts(box, ctx);
  if (sub === 'l') return restricted(box, ctx);
  return settings(box, ctx);
}

const STATUS = { new: ['جديد', 'b'], done: ['عولج', 'k'], dismissed: ['متجاهل', ''] };
const REF_IC = { posts: 'note', comments: 'chat', stories: 'image' };
const refIcon = ref => (!ref ? 'user' : ref.includes('/comments/') ? REF_IC.comments : REF_IC[ref.split('/')[0]] || 'flag');

/** البلاغات: الجديدة كلها أولاً، ولكل بلاغ من أبلغ وعمّن، ونص البلاغ، والمحتوى المبلّغ عنه نفسه */
async function reports(c, { alive, again, b: rid }) {
  // الجديدة دون ترتيب في الاستعلام فلا تحتاج فهرساً، ولا يختفي بلاغ جديد خلف ما عولج
  const [nw, old] = await Promise.all([
    getDocs(query(C('reports'), where('status', '==', 'new'), limit(200))).then(rows),
    getDocs(query(C('reports'), orderBy('at', 'desc'), limit(60))).then(rows),
  ]);
  if (!alive()) return;
  const all = [...nw, ...old.filter(x => x.status !== 'new')].sort((x, y) => ms(y.at) - ms(x.at));
  const ps = await profiles(all.flatMap(x => [x.by, x.target]).filter(Boolean)).catch(() => new Map());
  if (!alive()) return;
  const per = {}; nw.forEach(x => { per[x.target] = (per[x.target] || 0) + 1; });
  let f = nw.length || !all.length ? 'new' : 'all';
  const who = (uid, label, fallback) => { const p = ps.get(uid); return html`<a class="rp-u" href="#/admin/users/${uid}">${avatar(p || {}, 'sm', uid)}<span><small>${label}</small><b>${p?.name || fallback || 'طالب'}</b></span></a>`; };
  const card = x => html`<article class="rp-c ${x.status}" data-id="${x.id}">
      <header class="row nw"><span class="rp-i">${icon(refIcon(x.ref), 'sm')}</span><span class="grow"><b>${x.kind}</b><small>${refKind(x.ref)} · ${ago(x.at)}</small></span><span class="tag ${STATUS[x.status]?.[1] || ''}">${STATUS[x.status]?.[0] || x.status}</span></header>
      <div class="rp-who">${who(x.target, 'المُبلَّغ عنه', x.targetName)}${who(x.by, 'المُبلِّغ')}</div>
      ${x.text ? html`<blockquote class="rp-q">${x.text}</blockquote>` : ''}
      ${x.ref ? html`<div class="rp-prev" data-ref="${x.ref}"><span class="sk"></span></div>` : ''}
      ${x.status === 'new' && per[x.target] > 1 ? html`<p class="rp-more">${icon('flag', 'sm')} ${num(per[x.target])} بلاغات جديدة عن هذا الحساب</p>` : ''}
      ${x.status === 'new' ? html`<div class="row"><button class="btn pri s" data-rv="${x.id}">${icon('eye', 'sm')}مراجعة واتخاذ إجراء</button><button class="btn s ghost" data-rx="${x.id}">تجاهل</button></div>` : ''}
    </article>`;
  const seen = new Map();
  const previews = () => $$('.rp-prev[data-ref]', c).forEach(async e => {
    const ref = e.dataset.ref;
    if (!seen.has(ref)) seen.set(ref, getDoc(doc(db, ref)).then(s => (s.exists() ? s.data() : null)).catch(() => undefined));
    const x = await seen.get(ref);
    if (!e.isConnected) return;
    put(e, x === undefined ? html`<small class="mut">تعذر فتح المحتوى.</small>` : !x ? html`<small class="mut">${icon('trash', 'sm')} حُذف المحتوى.</small>`
      : html`${x.img ? html`<img src="${x.img}" alt="">` : ''}<span class="grow"><small>${x.hid ? 'مخفي الآن · ' : ''}${ago(x.at)}</small><span class="clip3">${x.text || x.desc || ''}</span></span>`);
  });
  const draw = () => {
    const v = all.filter(x => f === 'all' || x.status === f), n = k => all.filter(x => k === 'all' || x.status === k).length;
    put(c, html`<div class="stack"><div class="chips">${[['new', 'جديدة'], ['done', 'عولجت'], ['dismissed', 'متجاهلة'], ['all', 'الكل']].map(([k, t]) => html`<button class="chip" data-f="${k}" aria-pressed="${k === f}">${t} ${num(n(k))}</button>`)}</div>
      ${v.length ? html`<p class="mut sm">لا يُحذف شيء أو يُعدَّل دون سبب يُحفظ في السجل ويصل إلى صاحبه.</p><div class="rp-list">${v.map(card)}</div>`
      : empty('flag', f === 'new' ? 'لا بلاغات جديدة' : 'لا شيء هنا', 'تصل هنا بلاغات الطلاب عن المنشورات والتعليقات والقصص والحسابات والرسائل.')}</div>`);
    $$('[data-f]', c).forEach(b => { b.onclick = () => { f = b.dataset.f; draw(); }; });
    $$('[data-rx]', c).forEach(b => { b.onclick = () => busy(b, () => { const w = writeBatch(db); w.update(doc(db, 'reports', b.dataset.rx), { status: 'dismissed' }); logRow(w, 'تجاهل بلاغ', b.dataset.rx, all.find(x => x.id === b.dataset.rx)?.kind); return w.commit(); }, 'تُجوهل البلاغ.').then(r => r && again()); });
    $$('[data-rv]', c).forEach(b => { b.onclick = () => review(all.find(x => x.id === b.dataset.rv), again); });
    previews();
  };
  draw();
  // رابط مباشر لبلاغ واحد (من رسالة البوت): #/admin/community/r/المعرّف
  if (rid) {
    const r = all.find(x => x.id === rid) || await getDoc(doc(db, 'reports', rid)).then(s => (s.exists() ? { id: s.id, ref: s.ref, ...s.data() } : null)).catch(() => null);
    if (r && alive()) { if (r.status === 'new') review(r, again); else $(`.rp-c[data-id="${rid}"]`, c)?.scrollIntoView({ block: 'center' }); }
  }
}

/** يعرض المحتوى المبلّغ عنه كما هو، مع الإجراءات المتاحة */
async function review(r, again) {
  const d = sheet('مراجعة البلاغ', html`<div class="sk"></div>`, { wide: true });
  const x = r.ref ? await getDoc(doc(db, r.ref)).then(s => (s.exists() ? { id: s.id, ...s.data() } : null)).catch(() => null) : null;
  const isPost = r.ref?.startsWith('posts/') && !r.ref.includes('/comments/');
  const uid = x?.uid || r.target, nm = x?.name || r.targetName;
  put($('.sb', d), html`<div class="stack"><p class="note">${r.kind}: ${r.text || 'دون توضيح'}</p>
    ${r.ref ? x ? html`<section class="card"><div class="row nw">${avatar(x)}<b class="grow">${x.name}</b><small class="mut">${refKind(r.ref)} · ${ago(x.at)}</small></div>${isPost && x.kind ? html`<span class="tag">${KINDS[x.kind]?.[0]}</span>` : ''}${x.hid ? html`<span class="tag b">مخفي: ${x.why}</span>` : ''}<p style="white-space:pre-wrap;margin-top:8px">${x.text}</p>${x.img ? html`<img src="${x.img}" alt="" style="max-width:100%;border-radius:12px">` : ''}${isPost ? html`<small class="mut">${Object.entries(RX).map(([k, [e]]) => `${e} ${num(x.rx?.[k] || 0)}`).join('  ')} · ${num(x.nc)} تعليق</small>` : ''}</section>` : html`<p class="mut">المحتوى لم يعد موجوداً.</p>` : html`<p class="mut">البلاغ عن حساب أو رسالة خاصة. الرسائل الخاصة لا تُفتح للإدارة، والنص المبلّغ عنه في البلاغ نفسه.</p>`}
    <div class="row">${isPost && x ? html`<button class="btn s" data-a="hide">${icon('hide', 'sm')}${x.hid ? 'إظهار المنشور' : 'إخفاء المنشور'}</button>` : ''}${x ? html`<button class="btn s danger" data-a="del">${icon('trash', 'sm')}حذف ${refKind(r.ref)}</button>` : ''}
      <button class="btn s" data-a="warn">${icon('shield', 'sm')}تحذير الطالب</button><button class="btn s" data-a="lim">${icon('ban', 'sm')}تقييد النشر</button><a class="btn s ghost" href="#/admin/users/${uid}" data-close>الحساب</a></div>
    <div class="row end"><button class="btn pri" data-a="done">إغلاق البلاغ: عولج</button></div></div>`);
  const close = async () => { const w = writeBatch(db); w.update(doc(db, 'reports', r.id), { status: 'done' }); logRow(w, 'معالجة بلاغ', r.id, r.kind); await w.commit(); };
  $$('[data-a]', d).forEach(b => { b.onclick = async () => {
    const k = b.dataset.a;
    if (k === 'done') { if (await busy(b, close, 'أُغلق البلاغ.')) { d.close(); again(); } return; }
    if (k === 'hide' && x.hid) { if (await busy(b, () => act.hidePost(x, 'مراجعة البلاغ', false), 'ظهر المنشور.')) { d.close(); again(); } return; }
    const v = await reason(k === 'hide' ? 'إخفاء المنشور' : k === 'del' ? `حذف ${refKind(r.ref)}` : k === 'warn' ? `تحذير ${nm}` : `تقييد نشر ${nm}`,
      k === 'hide' ? 'يختفي المنشور من المجتمع ويبقى لصاحبه مع السبب. يمكن إظهاره لاحقاً.' : k === 'del' ? 'يُحذف نهائياً، ويصل السبب إلى صاحبه.' : k === 'warn' ? 'يصل التحذير إلى الطالب ويُحفظ في سجله، ويستطيع الاعتراض.' : 'يُمنع من النشر والتعليق والقصص طوال المدة، وتبقى القراءة والمراسلة.',
      k === 'lim' ? html`<label class="fld"><span>المدة</span><select name="days">${[1, 3, 7, 14, 30].map(n => html`<option value="${n}" ${n === 3 ? 'selected' : ''}>${n === 1 ? 'يوم واحد' : `${n} أيام`}</option>`)}</select></label>` : '');
    if (!v) return;
    const ok = await busy(b, () => (k === 'hide' ? act.hidePost(x, v.why) : k === 'del' ? act.remove(r.ref, x, v.why) : k === 'warn' ? act.warn(uid, nm, v.why) : act.restrict(uid, nm, v.why, v.days)).then(close), 'تم وأُغلق البلاغ.');
    if (ok) { d.close(); again(); }
  }; });
}

async function hiddenPosts(c, { alive, again }) {
  const v = rows(await getDocs(query(C('posts'), where('hid', '==', true), orderBy('at', 'desc'), limit(50))).catch(() => ({ docs: [] })));
  if (!alive()) return;
  put(c, v.length ? html`<div class="card">${v.map(p => html`<div class="li" style="align-items:start">${avatar(p)}<span class="grow"><b>${p.name}</b><small>${ago(p.at)} · السبب: ${p.why}</small><p class="sm clip3">${p.text}</p></span><button class="btn s" data-un="${p.id}">إظهار</button></div>`)}</div>` : empty('hide', 'لا منشورات مخفية', 'المنشورات التي يخفيها المشرفون تظهر هنا، ويمكن إظهارها.'));
  $$('[data-un]', c).forEach(b => { b.onclick = async () => { const p = v.find(x => x.id === b.dataset.un); if (await ask('إظهار المنشور؟', 'يعود إلى المجتمع للجميع.', 'إظهار') && await busy(b, () => act.hidePost(p, 'رُفع الإخفاء', false), 'ظهر المنشور.')) again(); }; });
}

async function restricted(c, { alive, again }) {
  const v = rows(await getDocs(query(C('restrict'), orderBy('at', 'desc'), limit(60))).catch(() => ({ docs: [] })));
  if (!alive()) return;
  const now = clock.now(), on = v.filter(x => ms(x.until) > now);
  const ps = await Promise.all(on.map(x => getDoc(R.profile(x.id)).then(s => s.data()).catch(() => null)));
  if (!alive()) return;
  put(c, on.length ? html`<div class="card">${on.map((x, i) => html`<div class="li">${avatar(ps[i] || {})}<span class="grow"><b>${ps[i]?.name || 'طالب'}</b><small>حتى ${dateStr(x.until)} ${timeStr(x.until)} · ${x.why}</small></span><button class="btn s" data-lift="${x.id}" data-name="${ps[i]?.name || 'الطالب'}">رفع التقييد</button></div>`)}</div>` : empty('ban', 'لا تقييد قائم', 'يُقيَّد النشر من مراجعة بلاغ، لمدة محددة وبسبب يصل إلى الطالب.'));
  $$('[data-lift]', c).forEach(b => { b.onclick = async () => { const v2 = await reason(`رفع تقييد ${b.dataset.name}`, 'يعود الطالب إلى النشر فوراً.'); if (v2 && await busy(b, () => act.restrict(b.dataset.lift, b.dataset.name, v2.why, 0), 'رُفع التقييد.')) again(); }; });
}

async function settings(c, { alive, again }) {
  const cfg = await communityCfg();
  if (!alive()) return;
  put(c, html`<section class="card form"><h2>القصص</h2><p class="mut">مدة ظهور القصة للمجتمع. بعدها تبقى في أرشيف صاحبها، ويحذفها متى شاء.</p>
    <label class="fld"><span>مدة الظهور</span><select id="sh" ${canCfg() ? '' : 'disabled'}>${[6, 12, 24, 48, 72].map(h => html`<option value="${h}" ${h === cfg.storyHours ? 'selected' : ''}>${h} ساعة</option>`)}</select></label>
    ${canCfg() ? html`<button class="btn pri" id="sv">حفظ</button>` : html`<p class="mut sm">يغيّرها المالك أو المدير أو المشرف.</p>`}</section>
    <section class="card"><h2>سجل الإجراءات</h2><p class="mut">كل إخفاء وحذف وتحذير وتقييد يظهر في سجل الإدارة مع من نفذه وسببه.</p><a class="btn" href="#/admin/log">فتح السجل</a></section>`);
  $('#sv', c)?.addEventListener('click', e => busy(e.currentTarget, async () => { const b = writeBatch(db); b.set(doc(db, 'config', 'community'), { storyHours: +$('#sh', c).value }); logRow(b, 'مدة القصص', 'community', `${$('#sh', c).value} ساعة`); await b.commit(); }, 'حُفظ.').then(r => r && again()));
}
