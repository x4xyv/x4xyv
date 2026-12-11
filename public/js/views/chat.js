import { S, other, on } from '../store.js';
import { sendDM, sendGroup } from '../ops.js';
import { db, doc, collection, query, orderBy, limit, onSnapshot, updateDoc, deleteDoc, deleteField, getDoc, serverTimestamp } from '../fb.js';
import { $, $$, html, put, icon, busy, ask, sheet, timeStr, dateStr, empty, copy } from '../ui.js';
import { back } from '../parts.js';
import { reportForm } from './user.js';

const ms = t => t?.toMillis?.() ?? 0;

const RX = ['👍', '❤️', '🔥', '👏', '😂', '🤲'];
export default async function (root, [a, b], { off, alive, go }) {
  const grp = a === 'g', id = grp ? b : a, ref = doc(db, grp ? 'groups' : 'chats', id || '-');
  let g = null, fr = S.friends.find(f => f.id === id), msgs = [], n = 60, stop;
  if (grp) {
    const s = await getDoc(ref);
    if (!alive()) return;
    g = s.data();
    if (!g?.members.includes(S.uid)) { put(root, html`${back('#/people/groups', 'المجموعات')}${empty('chat', 'لست عضواً في هذه المجموعة', 'افتح صفحة المجموعة لتنضم إليها أو تطلب ذلك.', html`<a class="btn" href="#/people/g/${id}">صفحة المجموعة</a>`)}`); return; }
  } else if (!fr) {
    await new Promise(r => setTimeout(r, 1200)); // قائمة الأصدقاء قد تصل بعد فتح الرابط مباشرة
    if (!alive()) return;
    fr = S.friends.find(f => f.id === id);
    if (!fr) { put(root, html`${back('#/people/chats', 'المحادثات')}${empty('chat', 'المحادثة غير متاحة', 'المراسلة الخاصة متاحة بين الأصدقاء فقط.')}`); return; }
  }
  const can = () => grp || S.friends.find(f => f.id === id)?.status === 'accepted';
  const ch = () => S.chats.find(x => x.id === id), cut = () => ms(ch()?.hide?.[S.uid]);
  put(root, html`${back(grp ? `#/people/g/${id}` : '#/people/chats', grp ? 'المجموعة' : 'الرسائل')}<div class="row sb" style="margin-bottom:14px"><h1 id="nm">${grp ? g.name : fr.names[other(fr)]}</h1>${grp ? html`<a class="btn s" href="#/people/g/${id}">${icon('users', 'sm')}المجموعة والأعضاء</a>` : html`<span class="row nw"><a class="btn s" href="#/u/${other(fr)}">الملف</a><button class="ib" id="cm" aria-label="خيارات المحادثة">${icon('more')}</button></span>`}</div>
    <div class="msgs" id="ms" aria-live="polite"></div>${can() ? html`<form class="composer"><input name="t" required maxlength="1000" autocomplete="off" placeholder="اكتب رسالة" aria-label="رسالة"><button class="btn pri" aria-label="إرسال">${icon('send')}</button></form>` : html`<p class="note">لا يمكن الإرسال لأن الصداقة غير مقبولة بعد.</p>`}`);
  // تُعلَّم مقروءة عند فتحها وكلما وصل جديد وأنا فيها
  const markRead = () => {
    const x = ch();
    if (grp || !x || document.hidden) return;
    if ((x.un?.[S.uid] || 0) > 0 || (x.lastBy !== S.uid && ms(x.seen?.[S.uid]) < ms(x.lastAt))) updateDoc(ref, { [`un.${S.uid}`]: 0, [`seen.${S.uid}`]: serverTimestamp() }).catch(() => {});
  };
  const draw = () => {
    let day = '';
    const all = msgs; msgs = msgs.filter(m => ms(m.at) > cut() || !m.at); // ما حذفته من قائمتي لا يظهر لي
    const o = !grp && other(fr), seen = !grp && ms(ch()?.seen?.[o]), lastMine = [...msgs].reverse().find(m => m.by === S.uid);
    put($('#ms', root), html`${msgs.length >= n ? html`<button class="btn s" id="old" style="justify-self:center">رسائل أقدم</button>` : ''}${msgs.length ? msgs.map(m => { const d = dateStr(m.at), sep = d !== day ? (day = d, html`<small class="mut" style="justify-self:center">${d}</small>`) : '', rx = Object.values(m.react); return html`${sep}<button class="m ${m.by === S.uid ? 'me' : ''}" data-m="${m.id}" style="text-align:start">${grp && m.by !== S.uid ? html`<small class="gold">${m.name}</small>` : ''}<p>${m.text}</p><small>${timeStr(m.at)}</small>${rx.length ? html` <span class="rx">${[...new Set(rx)].map(r => html`${r}${rx.filter(x => x === r).length} `)}</span>` : ''}</button>`; }) : empty('chat', 'ابدأ المحادثة', 'لا تشارك كلمات المرور أو معلوماتك الخاصة مع أحد.')}`);
    if (lastMine && seen >= ms(lastMine.at)) $(`[data-m="${lastMine.id}"]`, root)?.insertAdjacentHTML('afterend', '<small class="mut seen">قرأها ✓✓</small>');
    msgs = all;
    $('#old', root)?.addEventListener('click', () => { n += 60; listen(); });
    $$('[data-m]', root).forEach(x => { x.onclick = () => menu(msgs.find(m => m.id === x.dataset.m)); });
  };
  const listen = () => {
    stop?.();
    stop = onSnapshot(query(collection(ref, 'messages'), orderBy('at', 'desc'), limit(n)), s => {
      const near = innerHeight + scrollY > document.body.scrollHeight - 200, first = !msgs.length;
      msgs = s.docs.map(d => ({ id: d.id, ref: d.ref, ...d.data({ serverTimestamps: 'estimate' }) })).reverse();
      draw(); markRead(); if (near || first) scrollTo(0, document.body.scrollHeight);
    }, () => { msgs = []; draw(); }); // محادثة لم تُنشأ بعد: أول رسالة تنشئها
  };
  listen(); off(() => stop?.());
  if (!grp) { off(on('dm', () => { draw(); markRead(); })); const vis = () => markRead(); document.addEventListener('visibilitychange', vis); off(() => document.removeEventListener('visibilitychange', vis)); }
  $('#cm', root)?.addEventListener('click', () => {
    const d = sheet('المحادثة', html`<div class="menu"><button data-a="hide">${icon('trash')}حذف المحادثة من قائمتي</button><button data-a="rep">${icon('flag')}إبلاغ</button></div><p class="mut sm">الحذف يخفي الرسائل الحالية عندك وحدك، وتبقى عند صديقك.</p>`);
    $('[data-a=hide]', d).onclick = async () => { d.close(); if (await ask('حذف المحادثة من قائمتك؟', 'تختفي الرسائل الحالية من عندك فقط، ولا تُحذف عند صديقك. الرسائل الجديدة تظهر كالمعتاد.', 'حذف', true) && await busy(null, () => updateDoc(ref, { [`hide.${S.uid}`]: serverTimestamp(), [`un.${S.uid}`]: 0 }), 'حُذفت من قائمتك.')) go('#/people/chats'); };
    $('[data-a=rep]', d).onclick = () => { d.close(); reportForm(other(fr), fr.names[other(fr)]); };
  });
  const menu = m => {
    const d = sheet('الرسالة', html`<div class="stack"><div class="chips">${RX.map(r => html`<button class="chip" data-r="${r}" aria-pressed="${m.react[S.uid] === r}">${r}</button>`)}</div><div class="row"><button class="btn s" id="cp">نسخ</button>${m.by === S.uid || g?.owner === S.uid ? html`<button class="btn s" id="dl">حذف</button>` : ''}${m.by !== S.uid ? html`<button class="btn s" id="rp">${icon('flag', 'sm')}إبلاغ</button>` : ''}</div></div>`);
    $$('[data-r]', d).forEach(b => { b.onclick = () => { d.close(); busy(null, () => updateDoc(m.ref, { [`react.${S.uid}`]: m.react[S.uid] === b.dataset.r ? deleteField() : b.dataset.r })); }; });
    $('#cp', d).onclick = () => { copy(m.text); d.close(); };
    $('#dl', d)?.addEventListener('click', () => { d.close(); busy(null, () => deleteDoc(m.ref)); });
    $('#rp', d)?.addEventListener('click', () => { d.close(); reportForm(m.by, m.name, m.text); });
  };
  $('.composer', root)?.addEventListener('submit', e => {
    e.preventDefault();
    const i = e.target.elements.t, text = i.value.trim(); if (!text) return;
    i.value = ''; i.focus();
    // نعيد النص إلى الحقل إن فشل الإرسال
    busy(null, () => (grp ? sendGroup(S.uid, S.me.name, id, text) : sendDM(S.uid, S.me.name, fr, text)).then(() => { if (!grp && msgs.length < 2) listen(); }).catch(x => { i.value = text; throw x; }));
  });
}
