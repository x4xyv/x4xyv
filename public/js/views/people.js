import { S, on, friendsOk, other } from '../store.js';
import { createGroup, groupMembers } from '../ops.js';
import { SUBJECTS, GRADES } from '../econ.js';
import { db, doc, collection, query, where, limit, onSnapshot, getDocs, updateDoc, deleteDoc } from '../fb.js';
import { $, $$, html, put, head, empty, icon, form, busy, ago, copy } from '../ui.js';
import { userLink } from '../parts.js';

export default async function (root, [tab = 'friends'], { off, alive, go }) {
  put(root, html`${head('المجتمع', html`رمزك <button class="tag g n" id="tg">${S.me.tag}</button> شاركه ليضيفك أصدقاؤك.`)}<div class="seg">${[['friends', 'الأصدقاء'], ['chats', 'المحادثات'], ['groups', 'المجموعات']].map(([k, t]) => html`<a href="#/people/${k}" ${k === tab ? 'aria-current' : ''}>${t}</a>`)}</div><div id="c"><div class="sk"></div></div>`);
  $('#tg', root).onclick = () => copy(S.me.tag);
  const c = $('#c', root);

  if (tab === 'friends') {
    put(c, html`<div class="stack lg"><form class="row nw" id="sf"><input name="q" required minlength="2" maxlength="40" placeholder="اسم الطالب أو رمزه" aria-label="بحث عن طالب"><button class="btn pri">بحث</button></form><div id="r"></div><div id="f"></div></div>`);
    $('#sf', c).onsubmit = e => {
      e.preventDefault();
      const q = e.target.elements.q.value.trim(), P = collection(db, 'profiles');
      busy(e.submitter, async () => {
        const s = await getDocs(/^[A-Z0-9]{6}$/i.test(q) ? query(P, where('tag', '==', q.toUpperCase()), limit(5)) : query(P, where('name', '>=', q), where('name', '<=', q + ''), limit(20)));
        const v = s.docs.filter(d => d.id !== S.uid);
        put($('#r', c), html`<section class="card"><h2>النتائج</h2>${v.length ? v.map(d => userLink(d.id, d.data(), [d.data().grade, d.data().province].filter(Boolean).join('، '))) : html`<p class="mut">لا يوجد طالب بهذا الاسم أو الرمز.</p>`}</section>`);
      });
    };
    const draw = () => {
      const inn = S.friends.filter(f => f.status === 'pending' && f.by !== S.uid), out = S.friends.filter(f => f.status === 'pending' && f.by === S.uid), ok = friendsOk(), F = id => doc(db, 'friendships', id);
      put($('#f', c), html`<div class="stack">${inn.length ? html`<section class="card"><h2>طلبات الصداقة</h2>${inn.map(f => html`<div class="li"><a class="grow" href="#/u/${other(f)}">${f.names[other(f)]}</a><button class="btn pri s" data-y="${f.id}">قبول</button><button class="btn s" data-n="${f.id}">رفض</button></div>`)}</section>` : ''}
        ${ok.length ? html`<section class="card"><h2>أصدقاؤك</h2>${ok.map(f => html`<div class="li"><a class="grow" href="#/u/${other(f)}">${f.names[other(f)]}</a><a class="btn s" href="#/chat/${f.id}">${icon('chat', 'sm')}مراسلة</a></div>`)}</section>` : empty('users', 'لا أصدقاء بعد', 'ابحث بالاسم أو الرمز، أو شارك رمزك أنت.')}
        ${out.length ? html`<section class="card"><h2>طلبات أرسلتها</h2>${out.map(f => html`<div class="li"><span class="grow">${f.names[other(f)]}</span><button class="btn s" data-n="${f.id}">سحب</button></div>`)}</section>` : ''}</div>`);
      $$('[data-y]', c).forEach(b => { b.onclick = () => busy(b, () => updateDoc(F(b.dataset.y), { status: 'accepted' }), 'أصبحتما صديقين.'); });
      $$('[data-n]', c).forEach(b => { b.onclick = () => busy(b, () => deleteDoc(F(b.dataset.n))); });
    };
    draw(); off(on('friends', draw));
  } else if (tab === 'chats') {
    off(onSnapshot(query(collection(db, 'chats'), where('users', 'array-contains', S.uid)), s => {
      const v = s.docs.map(d => ({ id: d.id, ...d.data({ serverTimestamps: 'estimate' }) })).sort((a, b) => b.lastAt - a.lastAt);
      put(c, v.length ? html`<div class="card">${v.map(x => html`<a class="li" href="#/chat/${x.id}"><span class="av">${icon('user')}</span><span class="grow"><b>${x.names[other(x)]}</b><small>${x.lastBy === S.uid ? 'أنت: ' : ''}${x.last}</small></span><small>${ago(x.lastAt)}</small></a>`)}</div>` : empty('chat', 'لا محادثات بعد', 'المراسلة الخاصة متاحة بين الأصدقاء فقط.', html`<a class="btn" href="#/people">الأصدقاء</a>`));
    }));
  } else {
    put(c, html`<div class="stack lg"><div class="row"><button class="btn pri" id="ng">${icon('plus', 'sm')}مجموعة جديدة</button><button class="btn" id="jg">انضمام برمز</button></div><div id="m"></div><div id="p"></div></div>`);
    const body = (g, me) => html`<b>${g.name}</b><small>${[g.subject, g.grade, `${g.members.length} من 50`].filter(Boolean).join('، ')}${me && g.last ? `. ${g.lastBy}: ${g.last}` : ''}</small>`;
    const row = (g, me) => (me ? html`<a class="li" href="#/chat/g/${g.id}"><span class="grow">${body(g, true)}</span><small>${ago(g.lastAt)}</small></a>` : html`<div class="li"><span class="grow">${body(g)}</span><button class="btn s" data-j="${g.id}">انضم</button></div>`);
    const join = async id => { await groupMembers(id, m => (m.includes(S.uid) ? m : [...m, S.uid])); go('#/chat/g/' + id); };
    $('#ng', c).onclick = () => form('مجموعة دراسة', [{ k: 'name', label: 'الاسم', min: 2, max: 60 }, { k: 'desc', label: 'الوصف', type: 'area', rows: 2, max: 300, req: false }, { k: 'subject', label: 'المادة', type: 'select', req: false, opts: [['', 'كل المواد'], ...SUBJECTS] }, { k: 'grade', label: 'المرحلة', type: 'select', req: false, opts: [['', 'كل المراحل'], ...GRADES], val: S.me.grade }, { k: 'pub', label: 'تظهر للجميع في قائمة المجموعات', type: 'check', val: true }], 'إنشاء', async v => go('#/chat/g/' + await createGroup(S.uid, v)));
    $('#jg', c).onclick = () => form('انضمام برمز', [{ k: 'c', label: 'رمز المجموعة', min: 8, max: 8, ltr: true }], 'انضمام', v => join(v.c.toUpperCase()));
    off(onSnapshot(query(collection(db, 'groups'), where('members', 'array-contains', S.uid)), s => { const v = s.docs.map(d => ({ id: d.id, ...d.data({ serverTimestamps: 'estimate' }) })).sort((a, b) => b.lastAt - a.lastAt); put($('#m', c), html`<section class="card"><h2>مجموعاتك</h2>${v.length ? v.map(g => row(g, true)) : html`<p class="mut">لم تنضم إلى مجموعة بعد.</p>`}</section>`); }));
    const s = await getDocs(query(collection(db, 'groups'), where('pub', '==', true), limit(60)));
    if (!alive()) return;
    const v = s.docs.map(d => ({ id: d.id, ...d.data() })).filter(g => !g.members.includes(S.uid) && g.members.length < 50);
    put($('#p', c), html`<section class="card"><h2>مجموعات عامة</h2>${v.length ? v.map(g => row(g)) : html`<p class="mut">لا توجد مجموعات عامة متاحة الآن.</p>`}</section>`);
    $$('[data-j]', c).forEach(b => { b.onclick = () => busy(b, () => join(b.dataset.j)); });
  }
}
