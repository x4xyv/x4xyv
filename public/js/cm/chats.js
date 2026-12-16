// المحادثات في المجتمع (2.6) كما في «مجتمع مدار 5»: البحث بالاسم أو @المعرّف، الفلاتر وطلبات الصداقة،
// تثبيت المحادثات بالضغط المطول (حتى 5)، وشاشة المحادثة: الصور بين الأصدقاء، الحذف للجميع، الرسالة المثبتة
// في المجموعة، علامة القراءة وآخر ظهور مع إخفائهما المتبادل.
import { S, on, other, chatHidden, friendsOk } from '../store.js';
import { sendDM, sendGroup, unsendMsg, pairId } from '../ops.js';
import * as X from '../social.js';
import { db, doc, collection, query, where, orderBy, limit, onSnapshot, getDocs, getDoc, updateDoc, deleteField, serverTimestamp } from '../fb.js';
import { html, put, $, $$, copy, ask } from '../ui.js';
import { ic, av, toast, fx, showMenu, reportSheet, run, ago, clk, dnum, layer, $L, fullLayer, longPress, hd, prefs } from './kit.js';
import { profileSheet, friendAct, relation, blockUser } from './profile.js';
import { groupSheet, gav, myGroups } from './groups.js';

const RX = ['👍', '❤️', '🔥', '👏', '😂', '🤲'];
const hc = n => ['#E8741C', '#3DA5F4', '#B06BFF', '#18B26B', '#E5484D'][[...String(n)].reduce((a, c) => a + c.charCodeAt(0), 0) % 5];
// آخر ما قرأته في كل مجموعة: على الجهاز، فالمجموعات بلا عداد لكل عضو
const GR = 'madar.gread';
const gread = () => { try { return JSON.parse(localStorage.getItem(GR) || '{}'); } catch { return {}; } };
const markG = (gid, t) => { const m = gread(); m[gid] = t; localStorage.setItem(GR, JSON.stringify(m)); };
export const groupUnread = g => g.lastBy && g.lastBy !== S.me?.name && X.ms(g.lastAt) > (gread()[g.id] || 0);
// آخر ظهور الأصدقاء: يُقرأ مرة كل دقيقتين
const pres = new Map();
async function presence(uid) {
  const c = pres.get(uid);
  if (c && Date.now() - c.t < 120_000) return c.v;
  const v = await X.presenceOf(uid);
  pres.set(uid, { v, t: Date.now() });
  return v;
}
const onl = pr => !!pr && X.seenText(pr) === 'متصل الآن';

// ---- القائمة ----
const st = { q: '', cf: 'all', found: [], qAt: '' };
export const chatFilter = cf => { st.cf = cf; };
export function chatsTab(box, ctx) {
  layer();
  put(box, html`<div class="c-srch">${ic('search', 16)}<input id="c-sq" value="${st.q}" placeholder="بحث بالاسم أو @المعرّف" autocomplete="off" enterkeyhint="search"></div><div id="c-chp"></div><div id="c-sl"><div class="c-sk"></div></div>`);
  const draw = () => drawList(box, ctx);
  let t = 0;
  $('#c-sq', box).oninput = e => {
    st.q = e.target.value; clearTimeout(t);
    t = setTimeout(async () => { await searchUsers(); if (ctx.alive()) draw(); }, 400);
    draw();
  };
  box.onclick = e => clickList(e, box, ctx);
  longPress(box, '[data-oc]', r => {
    const k = r.dataset.oc, pinned = X.pinnedChats().includes(k);
    showMenu(r, [[pinned ? 'unpin' : 'pin', 'pin', pinned ? 'إلغاء تثبيت المحادثة' : 'تثبيت المحادثة']], async a => {
      if (await run(() => X.pinChat(k, a === 'pin')) === undefined) return;
      fx('tap'); toast(a === 'pin' ? 'ثُبّتت المحادثة في الأعلى' : 'أُلغي تثبيت المحادثة');
    });
  }, 450);
  ctx.off(on('dm friends priv blocks', draw));
  ctx.off(myGroups(draw));
  draw();
}
async function searchUsers() {
  const q = st.q.trim();
  if (q.replace(/^@/, '').length < 2) { st.found = []; st.qAt = ''; return; }
  if (st.qAt === q) return;
  st.qAt = q;
  const P = collection(db, 'profiles'), h = q.replace(/^@/, '').toLowerCase();
  const s = await getDocs(q.startsWith('@') || (/^[a-z][a-z0-9_]{4,31}$/i.test(q) && !/^[A-Z0-9]{6}$/.test(q)) ? query(P, where('tgl', '==', h), limit(5))
    : /^[A-Z0-9]{6}$/i.test(q) ? query(P, where('tag', '==', q.toUpperCase()), limit(5)) : query(P, where('name', '>=', q), where('name', '<=', `${q}`), limit(20))).catch(() => null);
  st.found = (s?.docs || []).filter(d => d.id !== S.uid && !S.blocks.has(d.id)).map(d => ({ uid: d.id, ...d.data() }));
}
const aw = (p, uid, pr) => html`<span class="c-aw">${av({ ...(p || {}), uid }, { size: 46 })}${prefs().onl && onl(pr) ? html`<i class="c-onl"></i>` : ''}</span>`;
const sb = (uid, name) => {
  const r = relation(uid);
  return r === 'friend' ? html`<button class="c-sb c-g" data-dm="${uid}">مراسلة</button>` : r === 'in' ? html`<button class="c-sb" data-fa="acc|${uid}|${name}">قبول</button>`
    : r === 'out' ? html`<button class="c-sb c-g" data-fa="cancel|${uid}|${name}">بانتظار</button>` : r === 'blocked' ? '' : html`<button class="c-sb" data-fa="add|${uid}|${name}">إضافة</button>`;
};
const lmb = (uid, name, p, pr) => html`<button class="c-lm" data-pf="${uid}">${aw(p, uid, pr)}<div class="c-mid"><div class="c-t1"><b>${name}</b></div><div class="c-t2"><span><span class="c-hd">${hd(p)}</span>${p?.grade ? ` · ${p.grade}` : ''}</span></div></div></button>`;
const empt = (i, t, s) => html`<div class="c-empty"><div class="c-ei">${ic(i, 24)}</div><b>${t}</b><div class="c-pm">${s}</div></div>`;
const hdr = t => html`<div class="c-sec-h">${t}</div>`;
async function drawList(box, ctx) {
  const sl = $('#c-sl', box); if (!sl) return;
  const me = S.uid, pins = X.pinnedChats();
  const dms = S.chats.filter(c => !chatHidden(c) && c.lastAt && !S.blocks.has(other(c))).map(c => ({ k: c.id, dm: true, c, at: X.ms(c.lastAt), un: c.un?.[me] || 0 }));
  const gs = [...myGroups.list.values()].map(g => ({ k: `g:${g.id}`, dm: false, g, at: X.ms(g.lastAt), un: groupUnread(g) ? 1 : 0 }));
  const inq = S.friends.filter(f => f.status === 'pending' && f.by !== me && !S.blocks.has(other(f))), out = S.friends.filter(f => f.status === 'pending' && f.by === me);
  const fl = friendsOk().filter(f => !S.blocks.has(other(f)));
  const uids = [...dms.map(x => other(x.c)), ...fl.map(other), ...inq.map(other), ...out.map(other)];
  await X.profiles(uids);
  const prs = new Map(await Promise.all(fl.map(f => other(f)).map(async u => [u, prefs().onl ? await presence(u) : null])));
  if (!ctx.alive() || !sl.isConnected) return;
  const P = u => X.profileOf(u);
  const unread = dms.reduce((n, x) => n + x.un, 0) + gs.filter(x => x.un).length;
  put($('#c-chp', box), html`<div class="c-chips">${[['all', 'الكل', 0], ['unread', 'غير المقروءة', unread], ['friends', 'الأصدقاء', 0], ['req', 'الطلبات', inq.length]].map(([k, t, n]) => html`<button class="${st.cf === k ? 'c-on' : ''}" data-cf="${k}">${t}${n ? html`<i class="c-al">${n}</i>` : ''}</button>`)}</div>`);
  const crow = x => {
    if (x.dm) {
      const u = other(x.c), name = x.c.names?.[u] || P(u)?.name || '', mine = x.c.lastBy === me, read = prefs().rcpt && X.ms(x.c.seen?.[u]) >= X.ms(x.c.lastAt);
      return html`<button class="c-li2" data-oc="${x.k}">${aw(P(u), u, prs.get(u))}<div class="c-mid"><div class="c-t1"><b>${name}</b>${pins.includes(x.k) ? html`<span class="c-gi">${ic('pin', 12)}</span>` : ''}<small>${ago(x.c.lastAt)}</small></div><div class="c-t2"><span>${mine ? html`<em class="c-yo">أنت: </em>` : ''}${x.c.last || ''}</span>${x.un ? html`<i class="c-ub">${x.un}</i>` : mine ? html`<small class="c-tk">${read ? '✓✓' : '✓'}</small>` : ''}</div></div></button>`;
    }
    const g = x.g;
    return html`<button class="c-li2" data-oc="${x.k}">${gav(g, 46)}<div class="c-mid"><div class="c-t1"><b>${g.name}</b><span class="c-gi">${ic('users', 13)}</span>${pins.includes(x.k) ? html`<span class="c-gi">${ic('pin', 12)}</span>` : ''}<small>${g.lastAt && g.last ? ago(g.lastAt) : ''}</small></div><div class="c-t2"><span>${g.last ? `${g.lastBy === S.me.name ? 'أنت' : g.lastBy}: ${g.last}` : g.desc || ''}</span>${x.un ? html`<i class="c-ub" style="min-width:8px;height:8px;padding:0"></i>` : ''}</div></div></button>`;
  };
  const frow = f => { const u = other(f), pr = prs.get(u); return html`<button class="c-li2" data-oc="${f.id}">${aw(P(u), u, pr)}<div class="c-mid"><div class="c-t1"><b>${f.names?.[u] || P(u)?.name || ''}</b></div><div class="c-t2"><span style="${prefs().onl && onl(pr) ? 'color:var(--cm-acc)' : ''}">${(prefs().onl && X.seenText(pr)) || hd(P(u))}</span></div></div></button>`; };
  const urow = (u, name) => html`<div class="c-li2">${lmb(u, name, P(u))}${sb(u, name)}</div>`;
  const rrow = f => { const u = other(f), n = f.names?.[u] || ''; return html`<div class="c-li2">${lmb(u, n, P(u))}<button class="c-sb" data-fa="acc|${u}|${n}">قبول</button><button class="c-sb c-g" data-fa="rej|${u}|${n}">رفض</button></div>`; };
  const lst = a => html`<div class="c-lst">${a}</div>`;
  const ql = st.q.trim().replace(/^@/, '').toLowerCase();
  if (ql) {
    const mt = (n, u) => n.toLowerCase().includes(ql) || hd(P(u)).toLowerCase().includes(ql);
    const cs = [...dms, ...gs].filter(x => (x.dm ? mt(x.c.names?.[other(x.c)] || '', other(x.c)) || (x.c.last || '').toLowerCase().includes(ql) : x.g.name.toLowerCase().includes(ql)));
    const ff = fl.filter(f => mt(f.names?.[other(f)] || '', other(f))), us = st.found.filter(p => relation(p.uid) !== 'friend');
    X.profiles(us.map(p => p.uid));
    const h = html`${cs.length ? html`${hdr('المحادثات')}${lst(cs.map(crow))}` : ''}${ff.length ? html`${hdr('الأصدقاء')}${lst(ff.map(frow))}` : ''}${us.length ? html`${hdr('مستخدمون')}${lst(us.map(p => urow(p.uid, p.name)))}` : ''}`;
    put(sl, String(h) ? h : st.qAt !== st.q.trim() && ql.length >= 2 ? html`<div class="c-sk"></div>` : empt('search', 'لا نتائج', 'جرّب اسماً أو @معرّفاً آخر'));
    return;
  }
  if (st.cf === 'friends') { put(sl, fl.length ? html`${hdr(`أصدقائي · ${fl.length}`)}${lst(fl.map(frow))}` : empt('users', 'لا أصدقاء بعد', 'ابحث بالاسم أو @المعرّف لإضافة صديق')); return; }
  if (st.cf === 'req') {
    put(sl, inq.length || out.length ? html`${inq.length ? html`${hdr(`طلبات واردة · ${inq.length}`)}${lst(inq.map(rrow))}` : ''}${out.length ? html`${hdr(`طلبات مرسلة · ${out.length}`)}${lst(out.map(f => urow(other(f), f.names?.[other(f)] || '')))}` : ''}` : empt('users', 'لا توجد طلبات', 'ستظهر طلبات الصداقة هنا'));
    return;
  }
  let v = [...dms, ...gs].filter(x => st.cf !== 'unread' || x.un).sort((a, b) => b.at - a.at);
  v = [...pins.map(k => v.find(x => x.k === k)).filter(Boolean), ...v.filter(x => !pins.includes(x.k))];
  put(sl, html`${st.cf === 'all' && inq.length ? html`<div class="c-lst"><button class="c-li2 c-rqb" data-cf="req"><span class="c-mi" style="background:var(--cm-acc);color:var(--cm-on)">${ic('users', 17)}</span><div class="c-mid"><div class="c-t1"><b>طلبات الصداقة</b></div><div class="c-t2"><span>${inq.length} بانتظار ردّك</span></div></div><i class="c-ub">${inq.length}</i></button></div>` : ''}
    ${v.length ? html`${lst(v.map(crow))}<p class="c-hint" style="margin-top:6px">اضغط مطولاً على محادثة لتثبيتها في الأعلى (حتى 5)</p>` : empt('chat', st.cf === 'unread' ? 'لا رسائل غير مقروءة' : 'لا محادثات بعد', 'المراسلة الخاصة بين الأصدقاء فقط. ابحث بالاسم أو @المعرّف')}`);
}
async function clickList(e, box, ctx) {
  const t = e.target.closest('button'); if (!t) return;
  const d = t.dataset;
  if (d.cf) { st.cf = d.cf; fx('tap'); return drawList(box, ctx); }
  if (d.oc) { location.hash = d.oc.startsWith('g:') ? `#/chat/g/${d.oc.slice(2)}` : `#/chat/${d.oc}`; return; }
  if (d.dm) { location.hash = `#/chat/${pairId(S.uid, d.dm)}`; return; }
  if (d.pf) return profileSheet(d.pf);
  if (d.fa) { const [a, u, n] = d.fa.split('|'); t.disabled = true; await friendAct(a, u, n); st.qAt = ''; }
}

// ---- شاشة المحادثة ----
let C = null; // { grp, id, ref, msgs, n, stop, g, fr, pr }
const cEl = () => $L('#c-chat');
export function closeChat(nav = true) {
  if (!C) return;
  C.stop?.(); C.gstop?.(); C.offs?.forEach(f => f());
  C = null;
  cEl().classList.remove('c-on'); put(cEl(), '');
  if (nav && location.hash.startsWith('#/chat')) location.hash = '#/people/chats';
}
/** يفتح المحادثة فوق الصفحة. grp: مجموعة */
export async function openChat(grp, id, ctx) {
  layer();
  fullLayer('#c-chat', () => closeChat(true));
  closeChat(false);
  const ref = doc(db, grp ? 'groups' : 'chats', id || '-');
  C = { grp, id, ref, msgs: [], n: 60, g: null, fr: null, pr: null, offs: [] };
  const me = C;
  if (grp) {
    const s = await getDoc(ref).catch(() => null);
    if (C !== me) return;
    C.g = s?.data() ? { id, ...s.data({ serverTimestamps: 'estimate' }) } : null;
    if (!C.g?.members.includes(S.uid)) { closeChat(false); toast('لست عضواً في هذه المجموعة. افتحها لتنضم إليها.'); groupSheet(id); return; }
    C.gstop = onSnapshot(ref, x => { if (C !== me) return; C.g = x.data() ? { id, ...x.data({ serverTimestamps: 'estimate' }) } : null; if (!C.g?.members.includes(S.uid)) return closeChat(true); head(); pinBar(); });
  } else {
    C.fr = S.friends.find(f => f.id === id);
    if (!C.fr) { await new Promise(r => setTimeout(r, 1200)); C.fr = S.friends.find(f => f.id === id); } // الأصدقاء قد يصلون بعد فتح الرابط
    if (C !== me) return;
    if (!C.fr) { closeChat(true); toast('المراسلة الخاصة متاحة بين الأصدقاء فقط.'); return; }
    await X.profiles([other(C.fr)]);
    presence(other(C.fr)).then(p => { if (C === me) { C.pr = p; head(); } });
  }
  if (C !== me) return;
  const u = !grp && other(C.fr), canImg = !grp;
  put(cEl(), html`<div class="c-ch"><button class="c-x" data-cc aria-label="رجوع">→</button><button class="c-lm" data-chd id="c-chd"></button><button class="c-x" data-chm aria-label="خيارات المحادثة">${ic('dots', 18)}</button></div>
    <div id="c-cpin"></div><div class="c-cmsg" id="c-cmg"><div class="c-sk"></div></div><div id="c-mw" class="c-bw" style="padding:0 14px"></div>
    <div class="c-cc2">${canImg ? html`<label class="c-x2" id="c-mimg" aria-label="إرسال صورة">${ic('image', 18)}<input type="file" accept="image/*" id="c-mfi" hidden></label>` : ''}<textarea class="c-in" id="c-mi" rows="1" maxlength="1000" placeholder="اكتب رسالة…"></textarea><button id="c-ms" disabled aria-label="إرسال">${ic('send', 18)}</button></div>`);
  cEl().classList.add('c-on');
  head();
  const el = cEl();
  el.onclick = e => cclick(e);
  el.oninput = e => { if (e.target.id === 'c-mi') cui(); };
  el.onkeydown = e => { if (e.key === 'Enter' && !e.shiftKey && e.target.id === 'c-mi') { e.preventDefault(); send(); } };
  $('#c-mfi', el)?.addEventListener('change', async e => {
    const f = e.target.files[0]; e.target.value = ''; if (!f || !C?.fr) return;
    if (relation(u) !== 'friend') return toast('الصور بين الأصدقاء فقط.');
    const img = await run(() => X.imageData(f, 1280, 440000)); if (!img || C !== me) return;
    if (await run(() => sendDM(S.uid, S.me.name, C.fr, '', { img, noSeen: !prefs().rcpt })) !== undefined) fx('ok');
  });
  listen();
  if (!grp) {
    C.offs.push(on('dm', () => { if (C === me) { draw(); markRead(); } }));
    const vis = () => markRead();
    document.addEventListener('visibilitychange', vis);
    C.offs.push(() => document.removeEventListener('visibilitychange', vis));
  }
  ctx?.off(() => closeChat(false));
}
function head() {
  const el = $('#c-chd', cEl()); if (!el || !C) return;
  if (C.grp) { put(el, html`${gav(C.g, 38)}<div class="c-mid"><b>${C.g.name}</b><small id="c-cst">${C.g.members.length} عضو</small></div>`); return; }
  const u = other(C.fr), p = X.profileOf(u) || {};
  put(el, html`${av({ ...p, uid: u }, { size: 38 })}<div class="c-mid"><b>${C.fr.names?.[u] || p.name || ''}</b><small id="c-cst">${(prefs().onl && X.seenText(C.pr)) || hd(p)}</small></div>`);
}
function listen() {
  const me = C;
  C.stop?.();
  C.stop = onSnapshot(query(collection(C.ref, 'messages'), orderBy('at', 'desc'), limit(C.n)), s => {
    if (C !== me) return;
    const box = $('#c-cmg', cEl()), near = !box || box.scrollHeight - box.scrollTop - box.clientHeight < 160, first = !C.msgs.length;
    C.msgs = s.docs.map(d => ({ id: d.id, ref: d.ref, ...d.data({ serverTimestamps: 'estimate' }) })).reverse();
    draw(); markRead();
    if (near || first) { const b = $('#c-cmg', cEl()); if (b) b.scrollTop = b.scrollHeight; }
  }, () => { if (C === me) { C.msgs = []; draw(); } }); // محادثة لم تُنشأ بعد: أول رسالة تنشئها
}
function markRead() {
  if (!C || document.hidden) return;
  if (C.grp) { if (C.g) markG(C.id, Math.max(X.ms(C.g.lastAt), Date.now())); return; }
  const x = S.chats.find(c => c.id === C.id); if (!x) return;
  // من أخفى علامة القراءة لا يكتب وقت قراءته
  const rc = prefs().rcpt, need = (x.un?.[S.uid] || 0) > 0 || (rc && x.lastBy !== S.uid && X.ms(x.seen?.[S.uid]) < X.ms(x.lastAt));
  if (need) updateDoc(C.ref, { [`un.${S.uid}`]: 0, ...(rc ? { [`seen.${S.uid}`]: serverTimestamp() } : {}) }).catch(() => {});
}
const dayName = t => { const d = new Date(X.ms(t) || Date.now()), n = new Date(), y = new Date(Date.now() - 864e5); return d.toDateString() === n.toDateString() ? 'اليوم' : d.toDateString() === y.toDateString() ? 'أمس' : dnum(d); };
function draw() {
  const box = $('#c-cmg', cEl()); if (!box || !C) return;
  const x = !C.grp && S.chats.find(c => c.id === C.id), cut = X.ms(x?.hide?.[S.uid]);
  const ms = C.msgs.filter(m => !m.at || X.ms(m.at) > cut); // ما حذفته من قائمتي لا يظهر لي
  const o = !C.grp && other(C.fr), seen = prefs().rcpt && x ? X.ms(x.seen?.[o]) : 0;
  let day = '';
  put(box, html`${C.msgs.length >= C.n ? html`<button class="c-loadmore" data-old>رسائل أقدم</button>` : ''}${ms.length ? ms.map((m, i) => {
    const mine = m.by === S.uid, pv = ms[i - 1], sn = C.grp && !mine && (!pv || pv.by !== m.by), dn = dayName(m.at), sep = dn !== day ? (day = dn, html`<div class="c-dy">${dn}</div>`) : '';
    const rx = Object.values(m.react || {}), cnt = RX.map(r => [r, rx.filter(v => v === r).length]).filter(v => v[1]);
    return html`${sep}<div class="c-mb${mine ? ' c-me' : ''}${m.del ? ' c-del' : ''}" data-msg="${m.id}">${sn && !m.del ? html`<div class="c-snd" style="color:${hc(m.name)}">${m.name}</div>` : ''}${m.del ? 'حُذفت هذه الرسالة' : m.hid && !mine ? html`<span class="c-hidnote">أخفاها المشرفون حتى المراجعة</span>` : html`${m.story ? html`<div class="c-sreply">ردّ على قصة${m.story.text ? `: ${m.story.text}` : ''}</div>` : ''}${/^data:image\//.test(m.img || '') ? html`<img class="c-mimg" src="${m.img}" alt="صورة">` : ''}${m.text}`}${m.hid && mine ? html`<span class="c-hidnote">مخفية عن غيرك بانتظار المراجعة</span>` : ''}${cnt.length && !m.del ? html`<span class="c-mrx">${cnt.map(([r, n]) => `${r}${n > 1 ? n : ''}`).join(' ')}</span>` : ''}<span class="c-mt">${clk(m.at)}${mine && !m.del ? (seen >= X.ms(m.at) && m.at ? ' ✓✓' : ' ✓') : ''}</span></div>`;
  }) : html`<div class="c-empty">ابدأ المحادثة بإرسال رسالة 👋</div>`}`);
  pinBar();
  cui();
}
function pinBar() {
  const b = $('#c-cpin', cEl()); if (!b || !C) return;
  const pid = C.grp && C.g?.pin, m = pid && C.msgs.find(x => x.id === pid);
  if (pid && !m && C.pinMsg?.id !== pid) {
    C.pinMsg = { id: pid, del: true }; // يُقرأ مرة واحدة
    getDoc(doc(C.ref, 'messages', pid)).then(d => { if (C && d.exists()) { C.pinMsg = { id: d.id, ...d.data() }; pinBar(); } }).catch(() => {});
  }
  const x = m || (C.pinMsg?.id === pid ? C.pinMsg : null);
  put(b, x && !x.del ? html`<button class="c-cpin" data-cpj="${pid}">${ic('pin', 14)}<span><b>رسالة مثبّتة</b><small>${x.img ? 'صورة' : x.text}</small></span></button>` : '');
}
function cui() {
  const t = $('#c-mi', cEl()); if (!t || !C) return;
  t.style.height = 'auto'; t.style.height = `${Math.min(t.scrollHeight, 100)}px`;
  const bw = X.badWord(t.value), muted = C.grp && (C.g?.muted || []).includes(S.uid), canSend = C.grp || relation(other(C.fr)) === 'friend';
  $('#c-ms', cEl()).disabled = !t.value.trim() || !!bw || muted || !canSend;
  t.disabled = muted || !canSend;
  t.placeholder = muted ? 'كتمك مشرف المجموعة في المحادثة' : !canSend ? 'المراسلة بين الأصدقاء فقط' : 'اكتب رسالة…';
  const w = $('#c-mw', cEl()); if (w) w.textContent = bw ? `فيها كلمة مسيئة «${bw}»، عدّلها لترسل` : '';
}
async function send() {
  const t = $('#c-mi', cEl()), v = t?.value.trim();
  if (!v || !C || $('#c-ms', cEl()).disabled) return;
  const me = C, first = !C.msgs.length;
  t.value = ''; cui();
  const ok = await run(() => (C.grp ? sendGroup(S.uid, S.me.name, C.id, v) : sendDM(S.uid, S.me.name, C.fr, v, { noSeen: !prefs().rcpt })));
  if (ok === undefined) { if (C === me) { t.value = v; cui(); } return; }
  fx('ok');
  if (!me.grp && first && C === me) listen();
}
const lead = () => C.grp && (C.g.owner === S.uid || (C.g.mods || []).includes(S.uid));
async function cclick(e) {
  if (!C) return;
  const mb = e.target.closest('.c-mb[data-msg]');
  if (mb && !e.target.closest('button')) return msgMenu(C.msgs.find(m => m.id === mb.dataset.msg), mb);
  const t = e.target.closest('button'); if (!t) return;
  const d = t.dataset;
  if ('cc' in d) return closeChat(true);
  if ('chd' in d) return C.grp ? groupSheet(C.id) : profileSheet(other(C.fr));
  if ('old' in d) { C.n += 60; return listen(); }
  if (d.cpj) { const el = $(`.c-mb[data-msg="${d.cpj}"]`, cEl()); if (el) { el.scrollIntoView({ block: 'center', behavior: 'smooth' }); el.classList.remove('c-flash'); void el.offsetWidth; el.classList.add('c-flash'); } else toast('الرسالة المثبتة أقدم من الرسائل المعروضة.'); return; }
  if (t.id === 'c-ms') return send();
  if ('chm' in d) {
    if (C.grp) return showMenu(t, [['info', 'users', 'معلومات المجموعة'], !lead() && ['rep', 'flag', 'إبلاغ عن المجموعة', 1]], a => (a === 'info' ? groupSheet(C.id) : reportSheet('مجموعة', { type: 'group', ref: `groups/${C.id}`, uid: C.g.owner, name: C.g.name })));
    const u = other(C.fr), n = C.fr.names?.[u] || '';
    return showMenu(t, [['hide', 'trash', 'حذف المحادثة من قائمتي'], ['blk', 'ban', `حظر ${n}`, 1], ['rep', 'flag', 'إبلاغ', 1]], async a => {
      if (a === 'rep') return reportSheet('محادثة', { type: 'chat', ref: `chats/${C.id}`, uid: u, name: n });
      if (a === 'blk') { if (await blockUser(u, n)) closeChat(true); return; }
      if (a === 'hide' && await ask('حذف المحادثة من قائمتك؟', 'تختفي الرسائل الحالية من عندك فقط، ولا تُحذف عند صديقك. الرسائل الجديدة تظهر كالمعتاد.', 'حذف', true)) {
        if (await run(() => updateDoc(C.ref, { [`hide.${S.uid}`]: serverTimestamp(), [`un.${S.uid}`]: 0 }), 'حُذفت من قائمتك') !== undefined) closeChat(true);
      }
    });
  }
}
function msgMenu(m, b) {
  if (!m || m.del) return;
  const mine = m.by === S.uid, L = lead(), pinned = C.grp && C.g.pin === m.id;
  // التفاعلات فوق الرسالة، والقائمة تحتها
  const pk = $L('#c-pk'), r = b.getBoundingClientRect();
  put(pk, html`${RX.map(x => html`<button class="${m.react?.[S.uid] === x ? 'c-on' : ''}" data-mr="${x}">${x}</button>`)}`);
  pk.classList.add('c-on');
  const w = pk.offsetWidth;
  pk.style.left = `${Math.max(8, Math.min(innerWidth - w - 8, r.left + r.width / 2 - w / 2))}px`;
  pk.style.top = `${Math.max(8, r.top - 60)}px`;
  pk.onclick = ev => {
    const x = ev.target.closest('[data-mr]'); if (!x) return;
    ev.stopPropagation(); pk.classList.remove('c-on'); $L('#c-mnu').classList.remove('c-on');
    const v = x.dataset.mr; fx('tap');
    run(() => updateDoc(m.ref, { [`react.${S.uid}`]: m.react?.[S.uid] === v ? deleteField() : v }));
  };
  showMenu(b, [m.text && ['copy', 'copy', 'نسخ'], L && ['pin', 'pin', pinned ? 'إلغاء التثبيت' : 'تثبيت الرسالة'],
    (mine || L) && ['del', 'trash', mine ? 'حذف للجميع' : 'حذف (مشرف)', 1], !mine && ['rep', 'flag', 'إبلاغ', 1]], async a => {
    pk.classList.remove('c-on');
    if (a === 'copy') { copy(m.text); return; }
    if (a === 'pin') { if (await run(() => updateDoc(C.ref, { pin: pinned ? '' : m.id })) !== undefined) toast(pinned ? 'أُلغي تثبيت الرسالة' : 'ثُبّتت الرسالة أعلى المحادثة'); return; }
    if (a === 'del') { if (await run(() => unsendMsg(m.ref)) !== undefined) { fx('off'); toast('حُذفت الرسالة'); } return; }
    if (a === 'rep') reportSheet('رسالة', { type: m.img ? 'photo' : 'message', ref: m.ref.path, uid: m.by, name: m.name, content: m.img ? `[صورة] ${m.text || ''}` : m.text });
  });
}
