// المجتمع: المنشورات والقصص، الأصدقاء، الرسائل، المجموعات، يدرسون الآن، وبقية الأقسام في «المزيد».
import { S, on, friendsOk, other, chatHidden } from '../store.js';
import { requestFriend, pairId, OpError } from '../ops.js';
import * as X from '../social.js';
import { db, doc, collection, query, where, limit, getDocs, updateDoc, deleteDoc } from '../fb.js';
import { $, $$, html, put, empty, icon, busy, ask, ago, copy, num, sheet, form } from '../ui.js';
import { avatar, back, handle, handleTag } from '../parts.js';
import { postList, composer, storyBar, postPage, storyArchive, card, bindPosts } from './feed.js';
import { groupsTab, groupPage, profiles } from './groups.js';
import { liveList } from './live.js';

const TABS = [['posts', 'المنشورات'], ['friends', 'الأصدقاء'], ['chats', 'الرسائل'], ['groups', 'المجموعات'], ['live', 'يدرسون الآن'], ['more', 'المزيد']];
// الصفحات الداخلية وتبويبها
const UNDER = { p: 'posts', tag: 'posts', q: 'posts', g: 'groups', saved: 'more', mine: 'more', stories: 'more', blocked: 'more' };

export default async function (root, [tab = 'posts', a, b], ctx) {
  if (!TABS.some(t => t[0] === tab) && !UNDER[tab]) tab = 'posts';
  const cur = UNDER[tab] || tab;
  const inn = () => S.friends.filter(f => f.status === 'pending' && f.by !== S.uid).length;
  put(root, html`<header class="vh chead"><div><h1>المجتمع</h1></div><div class="row nw">
      <a class="ib badge-host" href="#/people/chats" aria-label="الرسائل">${icon('chat')}<span class="badge" id="bdm" hidden></span></a>
      <a class="ib badge-host" href="#/news/inbox" aria-label="الإشعارات">${icon('bell')}<span class="badge" id="bnt" hidden></span></a></div></header>
    <nav class="seg ctabs" aria-label="أقسام المجتمع">${TABS.map(([k, t]) => html`<a href="#/people/${k === 'posts' ? '' : k}" ${k === cur ? 'aria-current="page"' : ''}>${t}${k === 'friends' ? html` <span class="cnt hot" id="cfr" hidden></span>` : k === 'chats' ? html` <span class="cnt hot" id="cdm" hidden></span>` : ''}</a>`)}</nav>
    <div id="c"></div>`);
  const badges = () => {
    const set = (id, n) => { const e = $(id, root); if (e) { e.hidden = !n; e.textContent = n > 99 ? '99+' : n; } };
    set('#bdm', S.dm); set('#cdm', S.dm); set('#bnt', S.unread); set('#cfr', inn());
  };
  badges(); ctx.off(on('dm unread friends', badges));
  const c = $('#c', root);
  if (tab === 'posts' || tab === 'tag' || tab === 'q') return posts(c, tab === 'tag' ? { tag: decodeURIComponent(a || '') } : tab === 'q' ? { word: decodeURIComponent(a || '') } : {}, ctx);
  if (tab === 'p') { put(c, back('#/people', 'المنشورات')); const box = document.createElement('div'); c.append(box); return postPage(box, a, ctx); }
  if (tab === 'friends') return friends(c, a || 'list', ctx);
  if (tab === 'chats') return chats(c, ctx);
  if (tab === 'groups') return groupsTab(c, ctx);
  if (tab === 'g') { put(c, ''); return groupPage(c, a, ctx); }
  if (tab === 'live') return liveList(c, ctx);
  if (tab === 'more') return more(c);
  put(c, back('#/people/more', 'المزيد'));
  const box = document.createElement('div'); c.append(box);
  if (tab === 'saved') return saved(box, ctx);
  if (tab === 'mine') return mine(box, ctx);
  if (tab === 'stories') { put(box, html`<h2 class="pg">أرشيف قصصي</h2><div id="sa"><div class="sk"></div></div>`); return storyArchive($('#sa', box), ctx); }
  if (tab === 'blocked') return blocked(box, ctx);
}

// ---- المنشورات ----
const FILTERS = [['', 'الأحدث'], ['vent', 'فضفضة'], ['note', 'ملاحظة']];
function posts(c, { tag = '', word = '' }, ctx) {
  let kind = sessionStorage.getItem('feedKind') || '';
  const showHid = () => localStorage.getItem('feedShowHidden') === '1';
  put(c, html`<div class="stack lg">
    ${tag || word ? '' : html`<section id="sb"></section>
    <button class="card pcomp" id="cmp">${avatar(S.me)}<span>اكتب ملاحظة، فضفضة، ميمز أو ستوري...</span>${icon('image', 'mut')}</button>`}
    <div class="row filt">${tag || word ? html`<span class="grow chips"><span class="chip" aria-pressed="true">${tag ? `#${tag}` : `«${word}»`}</span><a class="btn s ghost" href="#/people">${icon('x', 'sm')}إلغاء البحث</a></span>`
      : html`<div class="chips grow" role="tablist" aria-label="ترتيب المنشورات">${FILTERS.map(([k, t]) => html`<button class="chip" role="tab" data-k="${k}" aria-pressed="${kind === k}">${t}</button>`)}${kind && !FILTERS.some(f => f[0] === kind) ? html`<button class="chip" data-k="${kind}" aria-pressed="true">${X.KINDS[kind][0]}</button>` : ''}</div>`}
      <button class="ib" id="srch" aria-label="بحث">${icon('search')}</button><button class="ib" id="flt" aria-label="فلترة وإخفاء">${icon('sliders')}</button></div>
    <div id="pl" class="plist"></div></div>`);
  const pl = $('#pl', c);
  const reload = postList(pl, after => X.feed({ kind: tag || word ? '' : kind, tag, word, after }), {
    alive: ctx.alive, showHidden: showHid,
    emptyView: empty('chat', tag || word ? 'لا منشورات مطابقة' : 'لا منشورات بعد', tag || word ? 'جرّب كلمة أو وسماً آخر.' : 'كن أول من يشارك ملاحظة أو إنجازاً مع طلاب مدار.', tag || word ? '' : html`<button class="btn pri" data-new>اكتب منشوراً</button>`),
  });
  pl.addEventListener('click', e => { if (e.target.closest('[data-new]')) composer({ onDone: reload }); });
  if ($('#sb', c)) storyBar($('#sb', c), ctx);
  $('#cmp', c)?.addEventListener('click', () => composer({ onDone: reload }));
  $$('[data-k]', c).forEach(b => { b.onclick = () => { kind = b.dataset.k; sessionStorage.setItem('feedKind', kind); posts(c, {}, ctx); }; });
  $('#srch', c).onclick = () => form('بحث في المنشورات', [{ k: 'q', label: 'كلمة أو #وسم', min: 2, max: 40, ph: 'مثلاً: #فيزياء أو مراجعة' }], 'بحث', v => { const q = v.q.trim(); location.hash = q.startsWith('#') ? `#/people/tag/${encodeURIComponent(X.norm(q.slice(1)))}` : `#/people/q/${encodeURIComponent(q)}`; });
  $('#flt', c).onclick = () => {
    const d = sheet('فلترة وإخفاء', html`<div class="stack">
      <fieldset class="fld"><legend>نوع المنشورات</legend><div class="chips">${[['', 'الكل'], ...Object.entries(X.KINDS).map(([k, [t]]) => [k, t])].map(([k, t]) => html`<label class="chipr"><input type="radio" name="k" value="${k}" ${k === kind ? 'checked' : ''}><span>${t}</span></label>`)}</div></fieldset>
      <label class="chk"><input type="checkbox" id="sh" ${showHid() ? 'checked' : ''}><span>إظهار المنشورات التي أخفيتها (بعلامة تميزها)</span></label>
      <p class="mut sm">إخفاء منشور من قائمته (⋯) يخفيه عنك وحدك، ولا يحذفه ولا يخفيه عن غيرك. ولإخفاء كل ما ينشره طالب احظره من ملفه.</p>
      <div class="row"><a class="btn s ghost" data-close href="#/people/saved">${icon('bookmark', 'sm')}المحفوظة</a><a class="btn s ghost" data-close href="#/people/mine">${icon('note', 'sm')}منشوراتي</a></div>
      <button class="btn pri block" id="ap">تطبيق</button></div>`);
    $('#ap', d).onclick = () => { kind = $('input[name=k]:checked', d)?.value || ''; sessionStorage.setItem('feedKind', kind); localStorage.setItem('feedShowHidden', $('#sh', d).checked ? '1' : '0'); d.close(); if (tag || word) location.hash = '#/people'; else posts(c, {}, ctx); };
  };
}

// ---- منشوراتي والمحفوظة ----
function mine(c, ctx) {
  put(c, html`<div class="row sb pg"><h2>منشوراتي</h2><button class="btn pri s" id="nw">${icon('plus', 'sm')}منشور</button></div><div id="pl" class="plist"></div>`);
  const reload = postList($('#pl', c), after => X.postsOf(S.uid, after), { alive: ctx.alive, keepHidden: true, emptyView: empty('note', 'لم تنشر بعد', 'منشوراتك كلها تظهر هنا مع تفاعلاتها وتعليقاتها.') });
  $('#nw', c).onclick = () => composer({ onDone: reload });
}
async function saved(c, { alive }) {
  put(c, html`<h2 class="pg">منشوراتي المحفوظة</h2><p class="mut">خاصة بك وحدك، لا يراها غيرك.</p><div id="pl" class="plist"><div class="sk"></div></div>`);
  const box = $('#pl', c), st = { rx: new Map(), saved: new Set(), posts: new Map() };
  let last = null;
  const page = async () => {
    const r = await X.savedList(last).catch(() => ({ v: [], last: null, more: false }));
    if (!alive()) return;
    last = r.last;
    const ps = await Promise.all(r.v.map(s => X.getPost(s.id, true)));
    const ok = ps.filter(Boolean);
    (await X.myReactions(ok.map(p => p.id))).forEach((v, k) => st.rx.set(k, v));
    r.v.forEach(s => st.saved.add(s.id)); ok.forEach(p => st.posts.set(p.id, p));
    if (!alive()) return;
    if (!last && !box.querySelector('[data-p], .gone')) { put(box, empty('bookmark', 'لا محفوظات بعد', 'اضغط «حفظ» على أي منشور لترجع إليه هنا.')); return; }
    if (box.querySelector('.sk')) put(box, '');
    $('#mo', box)?.remove();
    box.insertAdjacentHTML('beforeend', String(html`${r.v.map((s, i) => html`<p class="svd mut sm">${icon('bookmark', 'sm')}حفظته ${ago(s.at)}</p>${ps[i] && !ps[i].hid ? card(ps[i], st) : html`<div class="card gone row sb" data-gone="${s.id}"><span class="mut">${icon('hide', 'sm')}هذا المنشور لم يعد متاحاً.</span><button class="btn s" data-unsave="${s.id}">إزالة من المحفوظات</button></div>`}`)}${r.more ? html`<button class="btn block ghost" id="mo">المزيد</button>` : ''}`));
  };
  box.addEventListener('click', async e => {
    const b = e.target.closest('[data-unsave]');
    if (b && await busy(b, () => X.save(b.dataset.unsave, false), 'أُزيل.')) { b.closest('.gone').previousElementSibling?.remove(); b.closest('.gone').remove(); }
  });
  bindPosts(box, st, { reload: () => saved(c, { alive }), more: page });
  await page();
}

// ---- الأصدقاء ----
function relation(uid) {
  if (S.blocks.has(uid)) return 'blocked';
  const f = S.friends.find(x => other(x) === uid);
  return !f ? 'none' : f.status === 'accepted' ? 'friend' : f.by === S.uid ? 'out' : 'in';
}
const REL = { friend: ['صديق', 'k'], out: ['طلب مرسل', 'g'], in: ['طلب وارد', 'g'], none: ['غير مضاف', ''], blocked: ['محظور', 'b'] };
function relButtons(uid, p) {
  const r = relation(uid), fid = pairId(S.uid, uid);
  return r === 'friend' ? html`<a class="btn s" href="#/chat/${fid}">${icon('chat', 'sm')}مراسلة</a>`
    : r === 'out' ? html`<button class="btn s" data-x="${fid}">إلغاء الطلب</button>`
      : r === 'in' ? html`<button class="btn pri s" data-y="${fid}">قبول</button><button class="btn s" data-n="${fid}">رفض</button>`
        : r === 'blocked' ? html`<button class="btn s" data-ub="${uid}">إلغاء الحظر</button>`
          : html`<button class="btn pri s" data-add="${uid}" data-name="${p.name}">${icon('plus', 'sm')}إضافة</button>`;
}
function friends(c, sub, { off, alive }) {
  put(c, html`<div class="stack lg"><form class="row nw" id="sf"><input name="q" required minlength="2" maxlength="40" placeholder="ابحث بالاسم أو @المعرّف" aria-label="بحث عن طالب"><button class="btn pri">${icon('search', 'sm')}بحث</button></form>
    <p class="mut sm">معرّفك <button class="tag g n" id="tg">${handleTag(S.me)}</button> شاركه ليضيفك أصدقاؤك.</p><div id="r"></div><div id="f"></div></div>`);
  $('#tg', c).onclick = () => copy(handle(S.me));
  let found = [];
  const showFound = () => put($('#r', c), found.length || $('#r', c).dataset.q ? html`<section class="card"><h2>نتائج البحث</h2>${found.length ? found.map(([id, p]) => html`<div class="li"><a href="#/u/${id}">${avatar(p, '', id)}</a><a class="grow" href="#/u/${id}"><b>${p.name}</b><small>${handleTag(p)} ${[p.grade, p.province].filter(Boolean).join('، ')}</small></a><span class="tag ${REL[relation(id)][1]}">${REL[relation(id)][0]}</span>${relButtons(id, p)}</div>`) : html`<p class="mut">لا يوجد طالب بهذا الاسم أو الرمز.</p>`}</section>` : '');
  $('#sf', c).onsubmit = e => {
    e.preventDefault();
    const q = e.target.elements.q.value.trim(), P = collection(db, 'profiles');
    busy(e.submitter, async () => {
      // @معرّف تيليغرام، أو الرمز القديم لمن لا معرّف له، أو بداية الاسم
      const h = q.replace(/^@/, '').toLowerCase();
      const s = await getDocs(q.startsWith('@') || /^[a-z][a-z0-9_]{4,31}$/i.test(q) && !/^[A-Z0-9]{6}$/.test(q) ? query(P, where('tgl', '==', h), limit(5))
        : /^[A-Z0-9]{6}$/i.test(q) ? query(P, where('tag', '==', q.toUpperCase()), limit(5)) : query(P, where('name', '>=', q), where('name', '<=', q + '\uf8ff'), limit(20)));
      found = s.docs.filter(d => d.id !== S.uid).map(d => [d.id, d.data()]);
      $('#r', c).dataset.q = q; showFound();
    });
  };
  const draw = async () => {
    const inn = S.friends.filter(f => f.status === 'pending' && f.by !== S.uid), out = S.friends.filter(f => f.status === 'pending' && f.by === S.uid), ok = friendsOk();
    const ps = await profiles(S.friends.map(other));
    if (!alive()) return;
    const row = (f, right) => { const u = other(f), p = ps.get(u) || { name: f.names[u] }; return html`<div class="li"><a href="#/u/${u}">${avatar(p)}</a><a class="grow" href="#/u/${u}"><b>${f.names[u]}</b><small>${[p.grade, p.province].filter(Boolean).join('، ')}</small></a>${right}</div>`; };
    const list = sub === 'in' ? inn : sub === 'out' ? out : ok;
    put($('#f', c), html`<div class="seg"><a href="#/people/friends" ${sub === 'list' ? 'aria-current' : ''}>أصدقائي ${num(ok.length)}</a><a href="#/people/friends/in" ${sub === 'in' ? 'aria-current' : ''}>الواردة ${inn.length ? html`<span class="cnt hot">${inn.length}</span>` : ''}</a><a href="#/people/friends/out" ${sub === 'out' ? 'aria-current' : ''}>المرسلة ${num(out.length)}</a></div>
      ${list.length ? html`<section class="card">${list.map(f => row(f, sub === 'in' ? html`<button class="btn pri s" data-y="${f.id}">قبول</button><button class="btn s" data-n="${f.id}">رفض</button>` : sub === 'out' ? html`<button class="btn s" data-x="${f.id}">إلغاء الطلب</button>` : html`<a class="btn s" href="#/chat/${f.id}" aria-label="مراسلة">${icon('chat', 'sm')}</a><button class="btn s ghost" data-rm="${f.id}" data-name="${f.names[other(f)]}">إزالة</button>`))}</section>`
        : sub === 'in' ? empty('users', 'لا طلبات واردة', 'تظهر هنا طلبات الصداقة التي تصلك.') : sub === 'out' ? empty('users', 'لا طلبات مرسلة', 'ابحث عن طالب بالاسم أو الرمز وأرسل له طلباً.') : empty('users', 'لا أصدقاء بعد', 'ابحث بالاسم أو الرمز، أو شارك رمزك أنت.')}`);
    showFound();
  };
  const F = id => doc(db, 'friendships', id);
  c.addEventListener('click', async e => {
    const b = e.target.closest('button'); if (!b) return;
    const { y, n, x, rm, add, ub } = b.dataset;
    if (y) busy(b, () => updateDoc(F(y), { status: 'accepted' }), 'أصبحتما صديقين.');
    else if (n) busy(b, () => deleteDoc(F(n)), 'رُفض الطلب.');
    else if (x) busy(b, () => deleteDoc(F(x)), 'أُلغي الطلب.');
    else if (rm && await ask(`إزالة ${b.dataset.name} من أصدقائك؟`, 'تتوقف المراسلة بينكما حتى تعودا صديقين.', 'إزالة', true)) busy(b, () => deleteDoc(F(rm)), 'أُزيلت الصداقة.');
    else if (add) busy(b, () => requestFriend(S.uid, S.me.name, add, b.dataset.name).catch(er => { throw er.code === 'permission-denied' ? new OpError('لا يمكن إرسال طلب إلى هذا الطالب.') : er; }), 'أُرسل الطلب.');
    else if (ub) busy(b, () => deleteDoc(doc(db, 'users', S.uid, 'blocks', ub)), 'أُلغي الحظر.');
  });
  draw(); off(on('friends blocks', draw));
}

// ---- الرسائل ----
function chats(c, { off, alive }) {
  const draw = async () => {
    const v = S.chats.filter(x => !chatHidden(x)).sort((a, b) => X.ms(b.lastAt) - X.ms(a.lastAt));
    const ps = await profiles(v.map(other));
    if (!alive()) return;
    const state = x => { const o = other(x); if (x.lastBy !== S.uid) return ''; return X.ms(x.seen?.[o]) >= X.ms(x.lastAt) ? ' · قرأها' : ' · أُرسلت'; };
    put(c, html`<div class="stack lg"><div class="row sb"><p class="mut grow">المراسلة الخاصة بين الأصدقاء فقط، ولا يراها غير طرفيها.</p><button class="btn pri s" id="nc">${icon('plus', 'sm')}محادثة</button></div>
      ${v.length ? html`<div class="card">${v.map(x => { const o = other(x), un = x.un?.[S.uid] || 0; return html`<a class="li ${un ? 'unread' : ''}" href="#/chat/${x.id}">${avatar(ps.get(o) || {})}<span class="grow"><b>${x.names[o]}</b><small>${x.lastBy === S.uid ? 'أنت: ' : ''}${x.last}${state(x)}</small></span><span class="end"><small>${ago(x.lastAt)}</small>${un ? html`<span class="cnt hot">${un}</span>` : ''}</span></a>`; })}</div>`
        : empty('chat', 'لا محادثات بعد', 'المراسلة الخاصة متاحة بين الأصدقاء فقط.', html`<a class="btn" href="#/people/friends">الأصدقاء</a>`)}</div>`);
    $('#nc', c).onclick = () => { const f = friendsOk(); sheet('محادثة جديدة', f.length ? html`<div>${f.map(x => html`<a class="li" data-close href="#/chat/${x.id}">${avatar(ps.get(other(x)) || {})}<span class="grow">${x.names[other(x)]}</span>${icon('chat', 'sm')}</a>`)}</div>` : html`<p class="mut">أضف أصدقاء أولاً، فالمراسلة بين الأصدقاء فقط.</p>`); };
  };
  draw(); off(on('dm friends', draw));
}

// ---- المزيد ----
function more(c) {
  const L = [['#/news/inbox', 'inbox', 'الإشعارات', 'إعلانات الإدارة والنتائج والجوائز وردود الدعم', S.unread], ['#/support', 'help', 'الدعم والتواصل مع الإدارة', 'الأسئلة الشائعة ومراسلة الإدارة'], ['#/parent', 'shield', 'ولي الأمر', 'الربط والمتابعة وما يراه'], ['#/people/mine', 'note', 'منشوراتي', 'كل ما نشرته وتفاعلاته'], ['#/people/saved', 'bookmark', 'منشوراتي المحفوظة', 'خاصة بك وحدك'], ['#/people/stories', 'image', 'أرشيف قصصي', 'قصصك بعد انتهاء ظهورها'], ['#/people/blocked', 'ban', 'المحظورون', 'من حظرتهم وإلغاء الحظر'], ['#/news', 'bell', 'التبليغات العامة', 'إعلانات مدار للجميع']];
  put(c, html`<div class="hub">${L.map(([h, i, t, s, n], x) => html`<a class="c${x % 4 + 1}" href="${h}"><span class="bi">${icon(i)}</span><span class="grow"><b>${t}</b><small>${s}</small></span>${n ? html`<span class="cnt hot">${n}</span>` : ''}${icon('go', 'sm')}</a>`)}</div>`);
}
async function blocked(c, { alive }) {
  const s = await getDocs(collection(db, 'users', S.uid, 'blocks')).catch(() => null);
  if (!alive()) return;
  const v = s?.docs || [];
  put(c, html`<h2 class="pg">المحظورون</h2><p class="mut">لا يستطيعون مراسلتك أو إرسال طلب صداقة أو التعليق على منشوراتك، ولا تظهر لك منشوراتهم وقصصهم.</p>${v.length ? html`<div class="card">${v.map(d => html`<div class="li"><span class="grow"><b>${d.data().name}</b><small>منذ ${ago(d.data().at)}</small></span><button class="btn s" data-ub="${d.id}">إلغاء الحظر</button></div>`)}</div>` : empty('ban', 'لا محظورين', 'تحظر طالباً من ملفه أو من قائمة منشوره.')}`);
  $$('[data-ub]', c).forEach(b => { b.onclick = async () => { if (await busy(b, () => deleteDoc(doc(db, 'users', S.uid, 'blocks', b.dataset.ub)), 'أُلغي الحظر.')) b.closest('.li').remove(); }; });
}
