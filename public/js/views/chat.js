import { S, other } from '../store.js';
import { sendDM, sendGroup, groupMembers } from '../ops.js';
import { db, doc, collection, query, orderBy, limit, onSnapshot, updateDoc, deleteDoc, deleteField, getDoc } from '../fb.js';
import { $, $$, html, put, icon, busy, ask, sheet, timeStr, dateStr, empty, copy, form } from '../ui.js';
import { back } from '../parts.js';
import { reportForm } from './user.js';

const RX = ['👍', '❤️', '🔥', '👏', '😂', '🤲'];
export default async function (root, [a, b], { off, alive, go }) {
  const grp = a === 'g', id = grp ? b : a, ref = doc(db, grp ? 'groups' : 'chats', id || '-');
  let g = null, fr = S.friends.find(f => f.id === id), msgs = [], n = 60, stop;
  if (grp) {
    const s = await getDoc(ref);
    if (!alive()) return;
    g = s.data();
    if (!g?.members.includes(S.uid)) { put(root, html`${back('#/people/groups', 'المجموعات')}${empty('chat', 'لست عضواً في هذه المجموعة', 'اطلب رمزها من أحد أعضائها.')}`); return; }
  } else if (!fr) {
    await new Promise(r => setTimeout(r, 1200)); // قائمة الأصدقاء قد تصل بعد فتح الرابط مباشرة
    if (!alive()) return;
    fr = S.friends.find(f => f.id === id);
    if (!fr) { put(root, html`${back('#/people/chats', 'المحادثات')}${empty('chat', 'المحادثة غير متاحة', 'المراسلة الخاصة متاحة بين الأصدقاء فقط.')}`); return; }
  }
  const can = () => grp || S.friends.find(f => f.id === id)?.status === 'accepted';
  put(root, html`${back(grp ? '#/people/groups' : '#/people/chats', grp ? 'المجموعات' : 'المحادثات')}<div class="row sb" style="margin-bottom:14px"><h1 id="nm">${grp ? g.name : fr.names[other(fr)]}</h1>${grp ? html`<button class="btn s" id="inf">${icon('users', 'sm')}الأعضاء</button>` : html`<a class="btn s" href="#/u/${other(fr)}">الملف</a>`}</div>
    <div class="msgs" id="ms" aria-live="polite"></div>${can() ? html`<form class="composer"><input name="t" required maxlength="1000" autocomplete="off" placeholder="اكتب رسالة" aria-label="رسالة"><button class="btn pri" aria-label="إرسال">${icon('send')}</button></form>` : html`<p class="note">لا يمكن الإرسال لأن الصداقة غير مقبولة بعد.</p>`}`);
  const draw = () => {
    let day = '';
    put($('#ms', root), html`${msgs.length >= n ? html`<button class="btn s" id="old" style="justify-self:center">رسائل أقدم</button>` : ''}${msgs.length ? msgs.map(m => { const d = dateStr(m.at), sep = d !== day ? (day = d, html`<small class="mut" style="justify-self:center">${d}</small>`) : '', rx = Object.values(m.react); return html`${sep}<button class="m ${m.by === S.uid ? 'me' : ''}" data-m="${m.id}" style="text-align:start">${grp && m.by !== S.uid ? html`<small class="gold">${m.name}</small>` : ''}<p>${m.text}</p><small>${timeStr(m.at)}</small>${rx.length ? html` <span class="rx">${[...new Set(rx)].map(r => html`${r}${rx.filter(x => x === r).length} `)}</span>` : ''}</button>`; }) : empty('chat', 'ابدأ المحادثة', 'لا تشارك كلمات المرور أو معلوماتك الخاصة مع أحد.')}`);
    $('#old', root)?.addEventListener('click', () => { n += 60; listen(); });
    $$('[data-m]', root).forEach(x => { x.onclick = () => menu(msgs.find(m => m.id === x.dataset.m)); });
  };
  const listen = () => {
    stop?.();
    stop = onSnapshot(query(collection(ref, 'messages'), orderBy('at', 'desc'), limit(n)), s => {
      const near = innerHeight + scrollY > document.body.scrollHeight - 200, first = !msgs.length;
      msgs = s.docs.map(d => ({ id: d.id, ref: d.ref, ...d.data({ serverTimestamps: 'estimate' }) })).reverse();
      draw(); if (near || first) scrollTo(0, document.body.scrollHeight);
    }, () => { msgs = []; draw(); }); // محادثة لم تُنشأ بعد: أول رسالة تنشئها
  };
  listen(); off(() => stop?.());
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
  $('#inf', root)?.addEventListener('click', async () => {
    g = (await getDoc(ref)).data();
    const ps = await Promise.all(g.members.map(u => getDoc(doc(db, 'profiles', u)))), own = g.owner === S.uid;
    const d = sheet(g.name, html`<div class="stack">${g.desc ? html`<p>${g.desc}</p>` : ''}<div class="row sb"><span>رمز الانضمام <b class="n ltr">${id}</b></span><button class="btn s" id="cp">نسخ</button></div>
      <div>${ps.map(p => html`<div class="li"><a class="grow" data-close href="#/u/${p.id}">${p.data()?.name || 'حساب محذوف'}${p.id === g.owner ? html`<small>مالك المجموعة</small>` : ''}</a>${own && p.id !== S.uid ? html`<button class="btn s" data-k="${p.id}">إخراج</button>` : ''}</div>`)}</div>
      <div class="row">${own ? html`<button class="btn s" id="ed">تعديل</button><button class="btn danger s" id="rm">حذف المجموعة</button>` : html`<button class="btn s" id="lv">مغادرة</button>`}</div></div>`);
    $('#cp', d).onclick = () => copy(id);
    $$('[data-k]', d).forEach(b => { b.onclick = async () => { if (await busy(b, () => groupMembers(id, m => m.filter(x => x !== b.dataset.k)), 'أُخرج العضو.')) b.closest('.li').remove(); }; });
    $('#lv', d)?.addEventListener('click', async e => { if (await busy(e.target, () => groupMembers(id, m => m.filter(x => x !== S.uid)))) { d.close(); go('#/people/groups'); } });
    $('#ed', d)?.addEventListener('click', () => form('تعديل المجموعة', [{ k: 'name', label: 'الاسم', min: 2, max: 60, val: g.name }, { k: 'desc', label: 'الوصف', type: 'area', max: 300, req: false, val: g.desc }, { k: 'pub', label: 'تظهر للجميع', type: 'check', val: g.pub }], 'حفظ', async v => { await updateDoc(ref, v); d.close(); $('#nm', root).textContent = v.name; }));
    $('#rm', d)?.addEventListener('click', async () => { if (await ask('حذف المجموعة؟', 'تختفي المجموعة ورسائلها عن كل الأعضاء.', 'حذف', true)) { await deleteDoc(ref); d.close(); go('#/people/groups'); } });
  });
}
