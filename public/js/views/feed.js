// المنشورات والقصص في المجتمع: القائمة، بطاقة المنشور، المحرر، صفحة المنشور بتعليقاتها، والقصص.
import { S, owns, other } from '../store.js';
import { R, pairId, today } from '../ops.js';
import * as X from '../social.js';
import { db, doc, setDoc, deleteDoc, serverTimestamp } from '../fb.js';
import { $, $$, html, put, icon, busy, ask, sheet, toast, ago, empty, num, count, hm, dateStr, copy, form, timeStr } from '../ui.js';
import { avatar, name } from '../parts.js';

const LONG = 420;
const CMT = ['تعليق واحد', 'تعليقان', 'تعليقات', 'تعليقاً'];
const kindTag = k => (X.KINDS[k] ? html`<span class="ptag k-${k}">${icon(X.KINDS[k][1], 'sm')}${X.KINDS[k][0]}</span>` : '');
const tagUrl = t => `#/people/tag/${encodeURIComponent(X.norm(t.replace(/^#/, '')))}`;
/** النص كما كُتب، والوسوم داخله روابط */
const richText = t => String(t || '').split(/(#[\p{L}\p{N}_]+)/u).map((x, i) => (i % 2 ? html`<a href="${tagUrl(x)}">${x}</a>` : x));
const isLong = t => t.length > LONG || t.split('\n').length > 8;
const rxTotal = p => (p.rx?.f || 0) + (p.rx?.c || 0) + (p.rx?.s || 0);

// ---- بطاقة المنشور ----
export function card(p, st = {}) {
  const me = p.uid === S.uid, r = st.rx?.get(p.id) || '', sv = st.saved?.has(p.id), full = st.full;
  return html`<article class="post card ${p.gold ? 'gold' : ''}" data-p="${p.id}">
    ${p.gold ? html`<div class="gbadge">${icon('star', 'sm fill')}منشور ذهبي مميز</div>` : ''}
    <header class="ph"><a href="${me ? '#/me' : `#/u/${p.uid}`}" tabindex="-1">${avatar(p)}</a>
      <div class="grow"><a class="pn" href="${me ? '#/me' : `#/u/${p.uid}`}">${name(p)}</a><small class="mut">${ago(p.at)}${p.ed ? ' · عُدِّل' : ''}</small></div>
      ${kindTag(p.kind)}<button class="ib" data-menu aria-label="خيارات المنشور">${icon('more')}</button></header>
    ${p.hid ? html`<p class="note b">${icon('hide', 'sm')}أخفاه المشرف عن المجتمع: ${p.why || 'مخالف لقواعد المجتمع'}. تراه أنت فقط.</p>` : ''}
    ${p.text ? html`<div class="pt ${!full && isLong(p.text) ? 'clip' : ''}">${richText(p.text)}</div>${!full && isLong(p.text) ? html`<button class="more" data-more>عرض المزيد</button>` : ''}` : ''}
    ${p.img ? html`<figure class="pimg"><img loading="lazy" src="${p.img}" alt="${p.desc || 'صورة المنشور'}">${p.desc ? html`<figcaption>${p.desc}</figcaption>` : ''}</figure>` : ''}
    ${p.qid ? html`<div class="pq" data-q="${p.qid}"><div class="sk"></div></div>` : ''}
    ${p.tags?.length ? html`<div class="ptags">${p.tags.map(t => html`<a href="${tagUrl(t)}">#${t}</a>`)}</div>` : ''}
    <div class="pstat">${rxTotal(p) ? html`<button class="rxsum" data-who>${Object.entries(X.RX).filter(([k]) => p.rx?.[k]).map(([, [e]]) => e)} <span class="n">${num(rxTotal(p))}</span></button>` : html`<span></span>`}
      <a href="#/people/p/${p.id}" class="mut">${p.nc ? count(p.nc, CMT) : 'لا تعليقات بعد'}</a></div>
    <div class="pact">
      <div class="rxs" role="group" aria-label="التفاعل">${Object.entries(X.RX).map(([k, [e, t]]) => html`<button class="rx" data-r="${k}" aria-pressed="${r === k}" aria-label="${t}" title="${t}">${e}${p.rx?.[k] ? html`<span class="n">${num(p.rx[k])}</span>` : ''}</button>`)}</div>
      <a class="pa" href="#/people/p/${p.id}">${icon('chat', 'sm')}<span>تعليق</span></a>
      <button class="pa" data-quote>${icon('quote', 'sm')}<span>اقتباس</span></button>
      <button class="pa" data-save aria-pressed="${!!sv}">${icon('bookmark', `sm ${sv ? 'fill' : ''}`)}<span>${sv ? 'محفوظ' : 'حفظ'}</span></button>
    </div></article>`;
}

/** المنشور المقتبس داخل الاقتباس: يُحمَّل وحده، وإن حُذف لا يظهر شيء من محتواه */
async function fillQuotes(box) {
  for (const q of $$('.pq[data-q]:not([data-done])', box)) {
    q.dataset.done = '1';
    const o = await X.getPost(q.dataset.q);
    put(q, o && !o.hid ? html`<a class="pqin" href="#/people/p/${o.id}"><span class="row nw">${avatar(o, 'sm')}<b>${o.name}</b><small class="mut">${ago(o.at)}</small></span>${o.text ? html`<span class="pqt">${o.text}</span>` : ''}${o.img ? html`<img src="${o.img}" alt="" loading="lazy">` : ''}</a>`
      : html`<p class="mut">${icon('hide', 'sm')}المنشور الأصلي لم يعد متاحاً.</p>`);
  }
}

// ---- قائمة منشورات بالصفحات، والتفاعل معها في مكانه ----
/**
 * box: عنصر القائمة. load(after) يعيد {v,last,more}. opts.keepHidden: لا يُستبعد ما أخفيته (صفحة منشوراتي).
 * يعيد دالة تعيد التحميل من البداية.
 */
export function postList(box, load, { alive, emptyView, showHidden = () => false, keepHidden = false } = {}) {
  const st = { rx: new Map(), saved: new Set(), posts: new Map() };
  let last = null, busyLoad = false, shown = 0;
  const hiddenSet = { has: () => false };
  const page = async (reset) => {
    if (busyLoad) return; busyLoad = true;
    try {
      if (reset) { last = null; shown = 0; st.posts.clear(); put(box, html`<div class="sk"></div><div class="sk"></div>`); }
      const [r, hid] = await Promise.all([load(last), keepHidden ? hiddenSet : X.hidden()]);
      if (!alive()) return;
      last = r.last;
      const ids = r.v.map(p => p.id);
      const [rx, sv] = await Promise.all([X.myReactions(ids), X.savedOf(ids)]);
      rx.forEach((v, k) => st.rx.set(k, v)); sv.forEach(k => st.saved.add(k));
      if (!alive()) return;
      const v = r.v.filter(p => !S.blocks.has(p.uid));
      v.forEach(p => st.posts.set(p.id, p));
      const vis = v.filter(p => keepHidden || showHidden() || !hid.has(p.id));
      if (reset) put(box, '');
      $('#mo', box)?.remove();
      box.insertAdjacentHTML('beforeend', String(html`${vis.map(p => (hid.has(p.id) && !keepHidden ? html`<div class="hidbar" data-h="${p.id}"><span>${icon('hide', 'sm')}أخفيت هذا المنشور عندك</span><button class="btn s ghost" data-unhide="${p.id}">إظهاره</button></div>${card(p, st)}` : card(p, st)))}`));
      shown += vis.length;
      if (r.more) box.insertAdjacentHTML('beforeend', String(html`<button class="btn block ghost" id="mo">منشورات أقدم</button>`));
      else if (!shown) put(box, emptyView);
      else box.insertAdjacentHTML('beforeend', String(html`<p class="mut end-note">وصلت إلى آخر المنشورات.</p>`));
      fillQuotes(box);
    } catch (e) {
      console.warn('feed', e);
      if (alive() && !shown) put(box, empty('chat', 'تعذر تحميل المنشورات', e?.code === 'failed-precondition' ? 'فهرس البحث يُجهَّز على الخادم. أعد المحاولة بعد دقائق.' : 'تحقق من الاتصال ثم أعد المحاولة.', html`<button class="btn" id="rt">إعادة المحاولة</button>`));
      $('#rt', box)?.addEventListener('click', () => page(true));
    } finally { busyLoad = false; }
  };
  bindPosts(box, st, { reload: () => page(true), more: () => page(false) });
  page(true);
  return () => page(true);
}

/** أحداث البطاقات داخل box: التفاعل والحفظ والاقتباس والقائمة وعرض المزيد */
export function bindPosts(box, st, { reload, more, onDelete } = {}) {
  const P = el => st.posts.get(el.closest('[data-p]')?.dataset.p);
  const redraw = p => { const el = $(`[data-p="${p.id}"]`, box); if (el) { el.outerHTML = String(card(p, st)); fillQuotes(box); } };
  box.addEventListener('click', async e => {
    const b = e.target.closest('button'); if (!b || !box.contains(b)) return;
    if (b.id === 'mo') { b.disabled = true; return more?.(); }
    if (b.dataset.unhide) { if (await busy(b, () => X.hide(b.dataset.unhide, false), 'عاد المنشور إلى صفحتك.')) b.closest('.hidbar').remove(); return; }
    const p = P(b); if (!p) return;
    if ('more' in b.dataset) { b.previousElementSibling.classList.remove('clip'); b.remove(); return; }
    if (b.dataset.r) {
      const k = b.dataset.r, cur = st.rx.get(p.id) || '', next = cur === k ? '' : k;
      // يظهر التفاعل فوراً، ويعود كما كان إن رفضه الخادم
      const old = { ...p.rx };
      p.rx = { ...p.rx }; if (cur) p.rx[cur]--; if (next) p.rx[next]++;
      st.rx.set(p.id, next); redraw(p);
      if (await busy(null, () => X.react(p.id, k, cur)) === undefined) { p.rx = old; st.rx.set(p.id, cur); redraw(p); }
      return;
    }
    if ('save' in b.dataset) {
      const on = !st.saved.has(p.id);
      if (await busy(b, () => X.save(p.id, on), on ? 'حُفظ في «منشوراتي المحفوظة».' : 'أُزيل من المحفوظات.')) { st.saved[on ? 'add' : 'delete'](p.id); redraw(p); }
      return;
    }
    if ('quote' in b.dataset) return composer({ qid: p.id, onDone: reload });
    if ('who' in b.dataset) return whoReacted(p);
    if ('menu' in b.dataset) return postMenu(p, { reload, onDelete, removeEl: () => $(`[data-p="${p.id}"]`, box)?.remove(), redraw: () => redraw(p), st });
  });
}

async function whoReacted(p) {
  const d = sheet('التفاعلات', html`<div class="sk"></div>`);
  const v = await X.reactors(p.id).catch(() => []);
  put($('.sb', d), v.length ? html`<div>${v.map(x => html`<a class="li" data-close href="${x.uid === S.uid ? '#/me' : `#/u/${x.uid}`}"><span class="rxe">${X.RX[x.r]?.[0]}</span><span class="grow">${x.name}</span><small>${ago(x.at)}</small></a>`)}</div>` : html`<p class="mut">لا تفاعلات بعد.</p>`);
}

function postMenu(p, { reload, onDelete, removeEl, redraw, st }) {
  const me = p.uid === S.uid, gold = me && !p.gold && owns('gold_post');
  const d = sheet('المنشور', html`<div class="menu">
    ${me ? html`<button data-a="edit">${icon('edit')}تعديل المنشور</button>` : ''}
    ${gold ? html`<button data-a="gold">${icon('star')}تمييزه بالقسيمة الذهبية</button>` : ''}
    <button data-a="copy">${icon('note')}نسخ النص</button>
    ${me ? html`<button data-a="del" class="danger">${icon('trash')}حذف المنشور</button>` : html`
      <button data-a="hide">${icon('hide')}إخفاء المنشور عندي</button>
      <button data-a="report">${icon('flag')}إبلاغ عن المنشور</button>
      <button data-a="block" class="danger">${icon('ban')}حظر ${p.name}</button>`}</div>`);
  $$('[data-a]', d).forEach(b => { b.onclick = async () => {
    const a = b.dataset.a; d.close();
    if (a === 'edit') composer({ post: p, onDone: () => reload?.() });
    else if (a === 'copy') copy(p.text || '');
    else if (a === 'gold' && await ask('تمييز المنشور؟', 'يظهر المنشور بإطلالة ذهبية، وتُستعمل قسيمة المنشور الذهبي التي تملكها. لا تُخصم نجوم.', 'تمييزه')) {
      if (await busy(null, () => X.makeGold(p.id), 'أصبح منشورك ذهبياً.')) { p.gold = true; redraw(); }
    } else if (a === 'del' && await ask('حذف المنشور؟', 'يُحذف المنشور وتفاعلاته وتعليقاته من المجتمع، ولا يمكن استرجاعه.', 'حذف', true)) {
      if (await busy(null, () => X.deletePost(p.id), 'حُذف المنشور.')) { removeEl(); onDelete?.(); }
    } else if (a === 'hide') {
      if (await busy(null, () => X.hide(p.id, true), 'أُخفي المنشور عندك. يبقى ظاهراً لغيرك.')) removeEl();
    } else if (a === 'report') reportForm({ ref: `posts/${p.id}`, uid: p.uid, name: p.name, quote: p.text?.slice(0, 300) });
    else if (a === 'block') blockUser(p.uid, p.name).then(ok => ok && removeEl());
  }; });
}

// ---- الإبلاغ والحظر ----
export const reportForm = ({ ref = '', uid, name: nm, quote = '' }) => form('إبلاغ', [{ k: 'kind', label: 'السبب', type: 'select', opts: X.REPORT_KINDS }, { k: 'text', label: 'توضيح', type: 'area', max: 800, req: false, hint: 'يصل البلاغ إلى مشرفي المجتمع فقط، ولا يعرف صاحب المحتوى من أبلغ.' }], 'إرسال البلاغ',
  v => X.report({ ref, uid, name: nm, kind: v.kind, text: v.text, quote }).then(() => toast('وصل البلاغ إلى المشرفين. شكراً لك.')));
export async function blockUser(uid, nm) {
  if (!(await ask(`حظر ${nm}؟`, 'لن يستطيع مراسلتك أو إرسال طلب صداقة أو التعليق على منشوراتك، وتختفي منشوراته وقصصه عندك، وتُزال الصداقة إن وجدت.', 'حظر', true))) return false;
  return !!(await busy(null, async () => {
    await setDoc(R.sub(S.uid, 'blocks', uid), { name: nm.slice(0, 40), at: serverTimestamp() });
    if (S.friends.some(f => other(f) === uid)) await deleteDoc(doc(db, 'friendships', pairId(S.uid, uid)));
  }, 'حُظر الحساب.'));
}

// ---- المحرر ----
/** يكتب منشوراً جديداً، أو يعدّل post، أو يقتبس qid. المعرف يُحجز عند الفتح، فالضغط المكرر لا ينشر مرتين */
export async function composer({ post = null, qid = post?.qid || '', kind = post?.kind || 'note', onDone } = {}) {
  if (kind === 'story') return storyComposer({ onDone });
  const lim = await X.myRestriction();
  if (lim) { sheet('النشر متوقف مؤقتاً', html`<p class="lead">قيّد مشرف المجتمع نشرك حتى ${dateStr(lim.until)} ${timeStr(lim.until)}.\nالسبب: ${lim.why}</p><a class="btn" data-close href="#/support">مراسلة الدعم</a>`); return; }
  const id = post?.id || X.newId();
  let img = post?.img || '';
  const goldOk = !post && owns('gold_post');
  const d = sheet(post ? 'تعديل المنشور' : qid ? 'اقتباس منشور' : 'منشور جديد', html`<form class="form pform">
    <div class="chips" role="radiogroup" aria-label="نوع المنشور">${Object.entries(X.KINDS).map(([k, [t, ic]]) => html`<label class="chipr"><input type="radio" name="kind" value="${k}" ${k === kind ? 'checked' : ''}><span>${icon(ic, 'sm')}${t}</span></label>`)}${post || qid ? '' : html`<button type="button" class="chip ghost" id="tost">${icon('plus', 'sm')}ستوري</button>`}</div>
    ${qid ? html`<div class="pq" data-q="${qid}"><div class="sk"></div></div>` : ''}
    <label class="fld"><span class="vh-only">النص</span><textarea name="text" rows="6" maxlength="3000" placeholder="${qid ? 'أضف رأيك على المنشور...' : 'اكتب ملاحظة، فضفضة، ميمز أو ستوري...'}">${post?.text || ''}</textarea><small class="mut" id="tc"></small></label>
    <div class="row" id="tools"><label class="btn s ghost">${icon('image', 'sm')}صورة<input type="file" accept="image/*" id="pf" hidden></label><button type="button" class="btn s ghost" id="win">${icon('medal', 'sm')}أضف دراستي اليوم</button></div>
    <div id="iv">${img ? html`<div class="pimg ed"><img src="${img}" alt=""><button type="button" class="ib" id="ix" aria-label="حذف الصورة">${icon('x')}</button></div>` : ''}</div>
    <label class="fld" id="dl" ${img ? '' : 'hidden'}><span>وصف الصورة</span><input name="desc" maxlength="200" value="${post?.desc || ''}" placeholder="ماذا في الصورة؟"></label>
    <label class="fld"><span>وسوم (اختياري)</span><input name="tags" maxlength="130" value="${(post?.tags || []).join(' ')}" placeholder="مثلاً: فيزياء مراجعة السادس"><small>حتى 5 وسوم مفصولة بمسافة. يمكنك أيضاً كتابة #وسم داخل النص.</small></label>
    ${goldOk ? html`<label class="chk gold-opt"><input type="checkbox" name="gold"><span>${icon('star', 'sm')}تمييزه بإطلالة ذهبية (تُستعمل قسيمة المنشور الذهبي)</span></label>` : ''}
    <div id="pv" hidden></div>
    <div class="row end"><button type="button" class="btn" id="cx">إلغاء</button><button type="button" class="btn ghost" id="pvb">معاينة</button><button class="btn pri">${post ? 'حفظ' : 'نشر'}</button></div></form>`);
  const f = $('form', d), ta = f.elements.text;
  const val = () => ({ kind: f.elements.kind.value, text: ta.value, img, desc: f.elements.desc.value, tags: f.elements.tags.value, qid, gold: !!f.elements.gold?.checked });
  const tc = () => { $('#tc', d).textContent = ta.value.length > 2500 ? `${3000 - ta.value.length} حرفاً متبقياً` : ''; };
  ta.addEventListener('input', tc); tc();
  fillQuotes(d);
  $('#tost', d)?.addEventListener('click', () => { d.close(); storyComposer({ onDone }); });
  $('#win', d).onclick = () => { const m = S.me, t = m.dayNum === today() ? m.daySec : 0; ta.value = `${ta.value ? ta.value + '\n' : ''}درست اليوم ${hm(t)}، ومجموعي ${hm(m.totalSec)}${m.streak > 1 ? `، وأيامي المتتالية ${m.streak}` : ''}.`; f.elements.kind.value = 'win'; tc(); };
  const showImg = () => { put($('#iv', d), img ? html`<div class="pimg ed"><img src="${img}" alt=""><button type="button" class="ib" id="ix" aria-label="حذف الصورة">${icon('x')}</button></div>` : ''); $('#dl', d).hidden = !img; $('#ix', d)?.addEventListener('click', () => { img = ''; showImg(); }); };
  $('#ix', d)?.addEventListener('click', () => { img = ''; showImg(); });
  $('#pf', d).onchange = async e => { const file = e.target.files[0]; e.target.value = ''; if (!file) return; const u = await busy(null, () => X.imageData(file, 1080, 230000)); if (u) { img = u; showImg(); } };
  $('#pvb', d).onclick = () => {
    const pv = $('#pv', d), v = val();
    pv.hidden = !pv.hidden;
    if (!pv.hidden) { put(pv, html`<p class="mut sm">هكذا يظهر منشورك:</p>${card({ id: 'preview', uid: S.uid, name: S.me.name, avatar: S.me.avatar, color: S.me.color, ...v, tags: X.tagsOf(v.tags, v.text), rx: { f: 0, c: 0, s: 0 }, nc: 0, at: null }, { full: true })}`); fillQuotes(pv); }
    $('#pvb', d).textContent = pv.hidden ? 'معاينة' : 'إخفاء المعاينة';
  };
  $('#cx', d).onclick = async () => { if (!ta.value.trim() && !img || post || await ask('إلغاء الكتابة؟', 'لن يُحفظ ما كتبته.', 'إلغاء الكتابة', true)) d.close(); };
  f.onsubmit = async e => {
    e.preventDefault();
    const v = val(), btn = e.submitter || $('.btn.pri', f);
    if (v.gold && !(await ask('استعمال القسيمة؟', 'يُنشر المنشور بإطلالة ذهبية وتُستعمل قسيمة المنشور الذهبي. لا تُخصم نجوم.', 'نشر ذهبياً'))) return;
    const ok = await busy(btn, () => (post ? X.editPost(id, v) : X.createPost(id, v)), post ? 'حُفظ التعديل.' : v.gold ? 'نُشر منشورك الذهبي.' : 'نُشر منشورك.');
    if (ok) { d.close(); onDone?.(id); }
  };
}

// ---- صفحة المنشور: كاملاً مع تعليقاته ----
export async function postPage(c, pid, { alive }) {
  const p = await X.getPost(pid, true);
  if (!alive()) return;
  if (!p || (p.hid && p.uid !== S.uid && !S.role)) { put(c, empty('chat', 'المنشور غير متاح', 'ربما حذفه صاحبه أو أخفاه المشرف.', html`<a class="btn" href="#/people">المجتمع</a>`)); return; }
  const st = { rx: await X.myReactions([pid]), saved: await X.savedOf([pid]), posts: new Map([[pid, p]]), full: true };
  if (!alive()) return;
  put(c, html`<div class="stack lg"><div id="pc">${card(p, st)}</div>
    <section class="card cmts"><h2>التعليقات <span class="mut n" id="ncn">${p.nc ? num(p.nc) : ''}</span></h2><div id="cl"><div class="sk"></div></div>
      <form class="cform" id="cf"><div id="reto" hidden></div><div class="row nw">${avatar(S.me, 'sm')}<textarea name="t" rows="1" maxlength="1000" required placeholder="اكتب تعليقاً..." aria-label="تعليق"></textarea><button class="btn pri" aria-label="إرسال">${icon('send')}</button></div></form></section></div>`);
  bindPosts($('#pc', c), st, { reload: () => postPage(c, pid, { alive }), onDelete: () => { location.hash = '#/people'; } });
  fillQuotes(c);
  const box = $('#cl', c), f = $('#cf', c), ta = f.elements.t;
  let all = [], last = null, more = false, re = '', cid = X.newId(), editing = null;
  const node = x => html`<div class="cm ${x.re ? 'reply' : ''}" data-c="${x.id}">${avatar(x, 'sm')}<div class="grow"><div class="cb"><a class="pn" href="${x.uid === S.uid ? '#/me' : `#/u/${x.uid}`}">${x.name}</a><p>${x.text}</p></div>
    <small class="mut">${ago(x.at)}${x.ed ? ' · عُدِّل' : ''} · <button class="lnk" data-re="${x.re || x.id}">رد</button> · <button class="lnk" data-cm>المزيد</button></small></div></div>`;
  const draw = () => {
    const top = all.filter(x => !x.re), kids = id => all.filter(x => x.re === id);
    put(box, all.length ? html`${top.map(x => html`${node(x)}${kids(x.id).map(node)}`)}${all.filter(x => x.re && !all.some(y => y.id === x.re)).map(node)}${more ? html`<button class="btn s ghost block" id="cmo">تعليقات أخرى</button>` : ''}`
      : html`<p class="mut">لا تعليقات بعد. كن أول من يعلّق.</p>`);
  };
  const load = async () => { const r = await X.comments(pid, last).catch(() => ({ v: [], last: null, more: false })); if (!alive()) return; all = [...all, ...r.v.filter(x => !S.blocks.has(x.uid))]; last = r.last || last; more = r.more; draw(); };
  await load();
  const setRe = (id, nm) => { re = id; editing = null; put($('#reto', c), id ? html`<span class="mut sm">رد على ${nm}</span> <button type="button" class="lnk" id="rex">إلغاء</button>` : ''); $('#reto', c).hidden = !id; $('#rex', c)?.addEventListener('click', () => setRe('', '')); if (id) ta.focus(); };
  box.addEventListener('click', async e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.id === 'cmo') { b.disabled = true; return load(); }
    const x = all.find(y => y.id === b.closest('[data-c]')?.dataset.c); if (!x) return;
    if (b.dataset.re) return setRe(b.dataset.re, x.name);
    const mineC = x.uid === S.uid, canDel = mineC || p.uid === S.uid;
    const d = sheet('التعليق', html`<div class="menu">${mineC ? html`<button data-a="edit">${icon('edit')}تعديل</button>` : ''}<button data-a="copy">${icon('note')}نسخ</button>${canDel ? html`<button data-a="del" class="danger">${icon('trash')}حذف</button>` : ''}${mineC ? '' : html`<button data-a="rep">${icon('flag')}إبلاغ عن التعليق</button>`}</div>`);
    $$('[data-a]', d).forEach(y => { y.onclick = async () => {
      d.close();
      if (y.dataset.a === 'copy') copy(x.text);
      else if (y.dataset.a === 'edit') { editing = x; re = ''; ta.value = x.text; put($('#reto', c), html`<span class="mut sm">تعديل تعليقك</span> <button type="button" class="lnk" id="rex">إلغاء</button>`); $('#reto', c).hidden = false; $('#rex', c).onclick = () => { editing = null; ta.value = ''; setRe('', ''); }; ta.focus(); }
      else if (y.dataset.a === 'rep') reportForm({ ref: `posts/${pid}/comments/${x.id}`, uid: x.uid, name: x.name, quote: x.text.slice(0, 300) });
      else if (y.dataset.a === 'del' && await ask('حذف التعليق؟', 'لا يمكن استرجاعه.', 'حذف', true) && await busy(null, () => X.deleteComment(pid, x.id), 'حُذف التعليق.')) { all = all.filter(z => z.id !== x.id); p.nc = Math.max(0, p.nc - 1); $('#ncn', c).textContent = p.nc ? num(p.nc) : ''; draw(); }
    }; });
  });
  ta.addEventListener('input', () => { ta.style.height = 'auto'; ta.style.height = Math.min(ta.scrollHeight, 180) + 'px'; });
  f.onsubmit = async e => {
    e.preventDefault();
    const text = ta.value.trim(), btn = $('.btn.pri', f); if (!text) return;
    if (editing) {
      if (await busy(btn, () => X.editComment(pid, editing.id, text), 'حُفظ التعديل.')) { editing.text = text; editing.ed = true; editing = null; ta.value = ''; setRe('', ''); draw(); }
      return;
    }
    // المعرف يبقى نفسه حتى ينجح الإرسال، فالضغط المكرر لا يكرر التعليق
    if (await busy(btn, () => X.addComment(pid, cid, text, re))) {
      all.push({ id: cid, uid: S.uid, name: S.me.name, avatar: S.me.avatar, re, text, at: null, ed: null });
      cid = X.newId(); ta.value = ''; ta.style.height = ''; p.nc++; $('#ncn', c).textContent = num(p.nc); setRe('', ''); draw();
    }
  };
}

// ---- القصص ----
/** شريط القصص أعلى المجتمع: «شارك إنجازك» ثم قصص الطلاب، ما لم تشاهده أولاً */
export async function storyBar(el, { alive }) {
  const draw = async () => {
    const g = await X.storiesNow().catch(e => { console.warn('stories', e.code); return []; });
    if (!alive()) return;
    const mineG = g.find(x => x.uid === S.uid);
    put(el, html`<div class="stories" role="list" aria-label="القصص">
      <button class="st add" id="sadd" role="listitem"><span class="ring">${avatar(S.me)}<i>${icon('plus', 'sm')}</i></span><small>شارك إنجازك</small></button>
      ${g.map((x, i) => html`<button class="st ${x.seen ? 'seen' : ''}" data-sg="${i}" role="listitem" aria-label="قصة ${x.uid === S.uid ? 'ـك' : x.name}"><span class="ring">${avatar(x)}</span><small>${x.uid === S.uid ? 'قصتك' : x.name.split(' ')[0]}</small></button>`)}</div>`);
    $('#sadd', el).onclick = () => storyComposer({ onDone: draw, has: !!mineG });
    $$('[data-sg]', el).forEach(b => { b.onclick = () => viewer(g, +b.dataset.sg, draw); });
  };
  await draw();
  return draw;
}

const DUR = 6000;
function viewer(groups, gi, onClose) {
  let g = groups[gi], i = Math.max(0, g.items.findIndex(x => !X.seenStory(x.id))), t0 = 0, paused = 0, raf = 0, held = false;
  const d = document.createElement('dialog');
  d.className = 'story';
  document.body.append(d);
  const show = () => {
    const s = g.items[i], me = s.uid === S.uid;
    X.viewStory(s);
    put(d, html`<div class="sv-bars">${g.items.map((_, k) => html`<i><b style="width:${k < i ? 100 : 0}%"></b></i>`)}</div>
      <header class="sv-h">${avatar(s, 'sm')}<span class="grow"><b>${me ? 'قصتك' : s.name}</b><small>${ago(s.at)} · ${X.STORY_KINDS[s.kind] || ''}</small></span><button class="ib" data-x aria-label="إغلاق">${icon('x')}</button></header>
      <div class="sv-body bg-${s.bg}">${s.img ? html`<img src="${s.img}" alt="${s.text || 'صورة القصة'}">` : ''}${s.text ? html`<p class="${s.img ? 'cap' : ''}">${s.text}</p>` : ''}
        <button class="sv-z prev" aria-label="السابقة"></button><button class="sv-z next" aria-label="التالية"></button></div>
      <footer class="sv-f">${me ? html`<button class="btn s ghost" data-v>${icon('eye', 'sm')}المشاهدات</button><button class="btn s ghost danger" data-del>${icon('trash', 'sm')}حذف</button>` : html`<a class="btn s ghost" href="#/u/${s.uid}" data-x>${icon('user', 'sm')}الملف</a><button class="btn s ghost" data-rep>${icon('flag', 'sm')}إبلاغ</button>`}</footer>`);
    t0 = performance.now(); paused = 0;
  };
  const step = dir => {
    i += dir;
    if (i < 0) { if (gi > 0) { g = groups[--gi]; i = g.items.length - 1; } else i = 0; }
    else if (i >= g.items.length) { if (gi < groups.length - 1) { g = groups[++gi]; i = 0; } else return d.close(); }
    show();
  };
  const tick = now => {
    if (!d.open) return;
    if (held) t0 += now - (paused || now), paused = now; else paused = 0;
    const p = Math.min(1, (now - t0) / DUR), b = $$('.sv-bars b', d)[i];
    if (b) b.style.width = `${p * 100}%`;
    if (p >= 1) step(1);
    raf = requestAnimationFrame(tick);
  };
  d.addEventListener('click', async e => {
    const b = e.target.closest('button, a'); if (!b) return;
    const s = g.items[i];
    if (b.classList.contains('next')) step(1);
    else if (b.classList.contains('prev')) step(-1);
    else if ('x' in b.dataset) d.close();
    else if ('v' in b.dataset) { held = true; const v = await X.storyViews(s.id).catch(() => []); const sh = sheet('شاهدها', v.length ? html`<div>${v.map(x => html`<div class="li"><span class="grow">${x.name}</span><small>${ago(x.at)}</small></div>`)}</div>` : html`<p class="mut">لم يشاهدها أحد بعد.</p>`); sh.addEventListener('close', () => { held = false; }); }
    else if ('del' in b.dataset) { held = true; if (await ask('حذف القصة؟', 'تختفي من المجتمع ومن أرشيفك.', 'حذف', true) && await busy(null, () => X.deleteStory(s.id), 'حُذفت القصة.')) { g.items.splice(i, 1); if (!g.items.length) return d.close(); i = Math.min(i, g.items.length - 1); show(); } held = false; }
    else if ('rep' in b.dataset) { held = true; const f = reportForm({ ref: `stories/${s.id}`, uid: s.uid, name: s.name, quote: s.text.slice(0, 300) }); f.addEventListener('close', () => { held = false; }); }
  });
  d.addEventListener('pointerdown', e => { if (e.target.closest('.sv-body')) held = true; });
  d.addEventListener('pointerup', () => { held = false; });
  d.addEventListener('keydown', e => { if (e.key === 'ArrowLeft') step(1); if (e.key === 'ArrowRight') step(-1); });
  d.addEventListener('close', () => { cancelAnimationFrame(raf); d.remove(); onClose?.(); });
  show(); d.showModal(); raf = requestAnimationFrame(tick);
}

/** قصة جديدة: إنجاز أو صورة أو نص أو تجربة أو احتفال. البيانات من حسابك الحقيقي فقط */
export async function storyComposer({ onDone } = {}) {
  const lim = await X.myRestriction();
  if (lim) { sheet('النشر متوقف مؤقتاً', html`<p class="lead">قيّد مشرف المجتمع نشرك حتى ${dateStr(lim.until)}.\nالسبب: ${lim.why}</p>`); return; }
  const { storyHours } = await X.communityCfg();
  const id = X.newId();
  let img = '';
  const m = S.me, day = m.dayNum === today() ? m.daySec : 0;
  const d = sheet('شارك إنجازك', html`<form class="form">
    <p class="mut sm">تظهر القصة لطلاب مدار ${count(storyHours, ['ساعة واحدة', 'ساعتين', 'ساعات', 'ساعة'])}، ثم تبقى في أرشيفك وحدك.</p>
    <div class="chips" role="radiogroup" aria-label="نوع القصة">${Object.entries(X.STORY_KINDS).map(([k, t], n) => html`<label class="chipr"><input type="radio" name="kind" value="${k}" ${n ? '' : 'checked'}><span>${t}</span></label>`)}</div>
    <div class="row">${day ? html`<button type="button" class="chip" data-fill="day">${icon('clock', 'sm')}درست اليوم ${hm(day)}</button>` : ''}${m.streak > 1 ? html`<button type="button" class="chip" data-fill="streak">${icon('flame', 'sm')}${m.streak} أيام متتالية</button>` : ''}<button type="button" class="chip" data-fill="total">${icon('orbit', 'sm')}مجموعي ${hm(m.totalSec)}</button></div>
    <label class="fld"><span>النص</span><textarea name="text" rows="3" maxlength="500" placeholder="شارك إنجازك أو تجربتك..."></textarea></label>
    <div class="row"><label class="btn s ghost">${icon('image', 'sm')}صورة<input type="file" accept="image/*" id="sf" hidden></label><span class="grow"></span><span class="bgs" role="radiogroup" aria-label="لون الخلفية">${X.STORY_BG.map((b, n) => html`<label class="bgsw bg-${b}"><input type="radio" name="bg" value="${b}" ${n ? '' : 'checked'} aria-label="خلفية ${n + 1}"></label>`)}</span></div>
    <div class="sv-prev" id="pv"></div>
    <div class="row end"><button type="button" class="btn" data-close>إلغاء</button><button class="btn pri">نشر القصة</button></div></form>`);
  const f = $('form', d), ta = f.elements.text;
  const pv = () => put($('#pv', d), html`<div class="sv-body mini bg-${f.elements.bg.value}">${img ? html`<img src="${img}" alt="">` : ''}${ta.value ? html`<p class="${img ? 'cap' : ''}">${ta.value}</p>` : html`<p class="mut">معاينة القصة</p>`}${img ? html`<button type="button" class="ib" id="ix" aria-label="حذف الصورة">${icon('x')}</button>` : ''}</div>`) && $('#ix', d)?.addEventListener('click', () => { img = ''; pv(); });
  f.addEventListener('input', pv); f.addEventListener('change', pv); pv();
  $$('[data-fill]', d).forEach(b => { b.onclick = () => { const k = b.dataset.fill; ta.value = k === 'day' ? `درست اليوم ${hm(day)} في مدار 📚` : k === 'streak' ? `${m.streak} أيام متتالية من الدراسة 🔥` : `وصل مجموع دراستي إلى ${hm(m.totalSec)} ✨`; f.elements.kind.value = 'win'; pv(); }; });
  $('#sf', d).onchange = async e => { const file = e.target.files[0]; e.target.value = ''; if (!file) return; const u = await busy(null, () => X.imageData(file, 1080, 230000)); if (u) { img = u; if (f.elements.kind.value === 'win') f.elements.kind.value = 'pic'; pv(); } };
  f.onsubmit = async e => {
    e.preventDefault();
    if (await busy($('.btn.pri', f), () => X.addStory(id, { kind: f.elements.kind.value, text: ta.value, img, bg: f.elements.bg.value }), 'نُشرت قصتك.')) { d.close(); onDone?.(); }
  };
}

/** أرشيف قصصي: يراه صاحبه وحده، ويحذف منه ما يشاء */
export async function storyArchive(c, { alive }) {
  const [v, { storyHours }] = await Promise.all([X.myStoryArchive().catch(() => []), X.communityCfg()]);
  if (!alive()) return;
  const live = s => X.ms(s.at) > Date.now() - storyHours * 3600_000;
  put(c, v.length ? html`<p class="mut">قصصك كلها هنا. الظاهرة الآن للمجتمع عليها علامة.</p><div class="sgrid">${v.map(s => html`<div class="sgi"><div class="sv-body mini bg-${s.bg}">${s.img ? html`<img src="${s.img}" alt="">` : ''}${s.text ? html`<p class="${s.img ? 'cap' : ''}">${s.text}</p>` : ''}</div><small class="mut">${dateStr(s.at)}${live(s) ? html` · <span class="tag g">ظاهرة</span>` : ''}</small><button class="btn s ghost danger" data-del="${s.id}">${icon('trash', 'sm')}حذف</button></div>`)}</div>`
    : empty('image', 'لا قصص بعد', 'شارك إنجازك من أعلى المجتمع، وتبقى قصصك هنا بعد انتهاء ظهورها.'));
  $$('[data-del]', c).forEach(b => { b.onclick = async () => { if (await ask('حذف القصة؟', 'لا يمكن استرجاعها.', 'حذف', true) && await busy(b, () => X.deleteStory(b.dataset.del), 'حُذفت.')) b.closest('.sgi').remove(); }; });
}
