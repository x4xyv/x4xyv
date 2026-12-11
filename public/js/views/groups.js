// المجموعات الاجتماعية: العامة والخاصة، وأدوار المنشئ والمشرف والعضو. هي نفسها مجموعات المواجهات والمواسم.
import { S } from '../store.js';
import { createGroup, joinByCode, newGroupCode } from '../ops.js';
import { SUBJECTS, GRADES } from '../econ.js';
import { imageData } from '../social.js';
import { db, doc, collection, query, where, limit, onSnapshot, getDocs, getDoc, setDoc, updateDoc, deleteDoc, writeBatch, arrayUnion, arrayRemove, serverTimestamp, documentId } from '../fb.js';
import { $, $$, html, put, icon, form, busy, ask, sheet, ago, empty, copy, count, toast } from '../ui.js';
import { avatar, crest, back } from '../parts.js';

const G = id => doc(db, 'groups', id);
const MEM = ['عضو واحد', 'عضوان', 'أعضاء', 'عضواً'];
export const gimg = (g, cls = '') => (g.img ? html`<img class="crest gi ${cls}" src="${g.img}" alt="">` : crest(g, cls));
const roleOf = (g, u) => (g.owner === u ? 'المنشئ' : (g.mods || []).includes(u) ? 'مشرف' : 'عضو');
const typeOf = g => (g.pub ? (g.ask ? 'عامة بطلب انضمام' : 'عامة') : 'خاصة برمز');
const pcache = new Map();
export async function profiles(ids) {
  const need = [...new Set(ids)].filter(u => !pcache.has(u));
  for (let i = 0; i < need.length; i += 30) {
    const s = await getDocs(query(collection(db, 'profiles'), where(documentId(), 'in', need.slice(i, i + 30)))).catch(() => null);
    s?.docs.forEach(d => pcache.set(d.id, d.data()));
  }
  return pcache;
}

// ---- قائمة المجموعات ----
export async function groupsTab(c, { off, alive, go }) {
  put(c, html`<div class="stack lg"><div class="row"><button class="btn pri" id="ng">${icon('plus', 'sm')}مجموعة جديدة</button><button class="btn" id="jg">${icon('key', 'sm')}دخول برمز</button></div><div id="m"><div class="sk"></div></div><div id="p"></div></div>`);
  const row = (g, mine) => html`<a class="li" href="#/people/g/${g.id}">${gimg(g)}<span class="grow"><b>${g.name}</b><small>${[mine ? roleOf(g, S.uid) : '', typeOf(g), count(g.members.length, MEM), g.subject].filter(Boolean).join(' · ')}</small>${mine && g.last ? html`<small>${g.lastBy}: ${g.last}</small>` : ''}</span>${mine ? html`<small>${ago(g.lastAt)}</small>` : html`<span class="btn s">${g.ask ? 'اطلب' : 'انضم'}</span>`}</a>`;
  $('#ng', c).onclick = () => groupForm(null, id => go('#/people/g/' + id));
  $('#jg', c).onclick = () => form('دخول برمز', [{ k: 'c', label: 'رمز المجموعة', min: 8, max: 8, ltr: true, hint: 'يعطيك إياه منشئ المجموعة أو مشرفها.' }], 'دخول', async v => go('#/people/g/' + await joinByCode(S.uid, v.c)));
  off(onSnapshot(query(collection(db, 'groups'), where('members', 'array-contains', S.uid)), s => {
    const v = s.docs.map(d => ({ id: d.id, ...d.data({ serverTimestamps: 'estimate' }) })).sort((a, b) => b.lastAt - a.lastAt);
    put($('#m', c), html`<section class="card"><h2>مجموعاتك</h2>${v.length ? v.map(g => row(g, true)) : html`<p class="mut">لم تنضم إلى مجموعة بعد. أنشئ واحدة أو انضم إلى مجموعة عامة.</p>`}</section>`);
  }, () => put($('#m', c), '')));
  const s = await getDocs(query(collection(db, 'groups'), where('pub', '==', true), limit(60))).catch(() => null);
  if (!alive()) return;
  const v = (s?.docs || []).map(d => ({ id: d.id, ...d.data() })).filter(g => !g.members.includes(S.uid) && g.members.length < 50 && !g.bot).sort((a, b) => b.members.length - a.members.length);
  put($('#p', c), html`<section class="card"><h2>مجموعات عامة</h2>${v.length ? v.map(g => row(g, false)) : html`<p class="mut">لا توجد مجموعات عامة متاحة الآن.</p>`}</section>`);
}

/** إنشاء مجموعة أو تعديل بياناتها */
function groupForm(g, done) {
  let img = g?.img || '';
  const d = sheet(g ? 'تعديل المجموعة' : 'مجموعة جديدة', html`<form class="form">
    <div class="row nw"><span id="gi">${gimg({ name: g?.name || 'مجموعة', id: g?.id, img }, 'lg')}</span><div class="stack"><label class="btn s ghost">${icon('image', 'sm')}صورة المجموعة<input type="file" accept="image/*" id="gf" hidden></label><button type="button" class="btn s ghost" id="gx" ${img ? '' : 'hidden'}>إزالة الصورة</button></div></div>
    <label class="fld"><span>الاسم</span><input name="name" required minlength="2" maxlength="60" value="${g?.name || ''}"></label>
    <label class="fld"><span>الوصف</span><textarea name="desc" rows="2" maxlength="300">${g?.desc || ''}</textarea></label>
    <fieldset class="fld"><legend>نوع المجموعة</legend><div class="chips"><label class="chipr"><input type="radio" name="pub" value="1" ${!g || g.pub ? 'checked' : ''}><span>عامة: تظهر في القائمة</span></label><label class="chipr"><input type="radio" name="pub" value="0" ${g && !g.pub ? 'checked' : ''}><span>خاصة: الدخول برمز فقط</span></label></div></fieldset>
    <label class="chk" id="askl"><input type="checkbox" name="ask" ${g?.ask ? 'checked' : ''}><span>قبول الأعضاء بطلب انضمام يوافق عليه المنشئ أو المشرف</span></label>
    <div class="g2"><label class="fld"><span>المادة</span><select name="subject"><option value="">كل المواد</option>${SUBJECTS.map(x => html`<option ${x === g?.subject ? 'selected' : ''}>${x}</option>`)}</select></label>
      <label class="fld"><span>المرحلة</span><select name="grade"><option value="">كل المراحل</option>${GRADES.map(x => html`<option ${x === (g ? g.grade : S.me.grade) ? 'selected' : ''}>${x}</option>`)}</select></label></div>
    <button class="btn pri block">${g ? 'حفظ' : 'إنشاء'}</button></form>`);
  const f = $('form', d);
  const pubSync = () => { $('#askl', d).hidden = f.elements.pub.value !== '1'; };
  f.addEventListener('change', pubSync); pubSync();
  const showImg = () => { put($('#gi', d), gimg({ name: f.elements.name.value || 'مجموعة', id: g?.id, img }, 'lg')); $('#gx', d).hidden = !img; };
  $('#gf', d).onchange = async e => { const file = e.target.files[0]; e.target.value = ''; if (!file) return; const u = await busy(null, () => imageData(file, 256, 45000)); if (u) { img = u; showImg(); } };
  $('#gx', d).onclick = () => { img = ''; showImg(); };
  f.onsubmit = async e => {
    e.preventDefault();
    const el = f.elements, pub = el.pub.value === '1';
    const v = { name: el.name.value.trim(), desc: el.desc.value.trim(), subject: el.subject.value, grade: el.grade.value, pub, img, ask: pub && el.ask.checked };
    const r = await busy(e.submitter, async () => {
      if (!g) return createGroup(S.uid, v);
      // من عامة إلى خاصة: رمز دخول جديد، فلا يدخلها من عرف معرفها
      const b = writeBatch(db);
      if (!pub && !g.rot) { newGroupCode(b, g.id); v.rot = true; }
      b.update(G(g.id), v);
      await b.commit();
      return g.id;
    }, g ? 'حُفظت التعديلات.' : 'أُنشئت المجموعة.');
    if (r) { d.close(); done?.(r); }
  };
}

// ---- صفحة المجموعة ----
export async function groupPage(c, id, { off, alive, go }) {
  let g = null, code = '', reqs = [], mine = null, first = true;
  const draw = async () => {
    if (!alive()) return;
    if (!g) { put(c, html`${back('#/people/groups', 'المجموعات')}${empty('users', 'المجموعة غير موجودة', 'ربما حذفها منشئها.')}`); return; }
    const me = S.uid, member = g.members.includes(me), own = g.owner === me, lead = own || (g.mods || []).includes(me);
    const ps = await profiles(g.members);
    if (!alive()) return;
    put(c, html`${back('#/people/groups', 'المجموعات')}<div class="stack lg">
      <section class="card ghero">${gimg(g, 'lg')}<div class="grow"><h1>${g.name}</h1><p class="mut">${[typeOf(g), count(g.members.length, MEM) + ' من 50', g.subject, g.grade].filter(Boolean).join(' · ')}</p>${g.desc ? html`<p>${g.desc}</p>` : ''}
        ${member ? html`<span class="tag ${lead ? 'g' : ''}">${roleOf(g, me)}</span>` : ''}</div>
        <div class="row">${member ? html`<a class="btn pri" href="#/chat/g/${id}">${icon('chat', 'sm')}المحادثة</a>${own ? '' : html`<button class="btn" id="lv">مغادرة</button>`}`
          : g.members.length >= 50 ? html`<span class="tag b">المجموعة ممتلئة</span>`
            : mine ? html`<span class="tag g">طلبك قيد المراجعة</span><button class="btn s" id="rq0">سحب الطلب</button>`
              : g.pub && g.ask ? html`<button class="btn pri" id="rq">اطلب الانضمام</button>`
                : g.pub ? html`<button class="btn pri" id="jn">انضم</button>` : html`<button class="btn pri" id="jc">${icon('key', 'sm')}ادخل برمزها</button>`}</div></section>
      ${lead ? html`<section class="card stack"><div class="row sb"><h2>الإدارة</h2><button class="btn s" id="ed">${icon('edit', 'sm')}تعديل البيانات</button></div>
        ${!g.pub ? html`<div class="li"><span class="grow"><b>رمز الدخول</b><small>من يملكه يدخل المجموعة. غيّره إن انتشر.</small></span><b class="n ltr code">${code || (g.rot ? '…' : id)}</b><button class="btn s" id="cp">نسخ</button><button class="btn s" id="rot">رمز جديد</button></div>` : ''}
        ${g.pub && g.ask ? html`<div><h3>طلبات الانضمام ${reqs.length ? html`<span class="cnt hot">${reqs.length}</span>` : ''}</h3>${reqs.length ? reqs.map(r => html`<div class="li">${avatar(r)}<span class="grow"><b>${r.name}</b><small>${ago(r.at)}</small></span><button class="btn pri s" data-ok="${r.id}">قبول</button><button class="btn s" data-no="${r.id}">رفض</button></div>`) : html`<p class="mut">لا طلبات الآن.</p>`}</div>` : ''}</section>` : ''}
      <section class="card"><h2>الأعضاء <span class="mut n">${g.members.length}</span></h2>${g.members.map(u => { const p = ps.get(u) || { name: 'حساب محذوف' }; return html`<div class="li"><a href="${u === me ? '#/me' : `#/u/${u}`}">${avatar(p)}</a><a class="grow" href="${u === me ? '#/me' : `#/u/${u}`}"><b>${p.name}</b><small>${roleOf(g, u)}</small></a>
        ${own && u !== me ? html`<button class="btn s ghost" data-mod="${u}">${(g.mods || []).includes(u) ? 'إلغاء الإشراف' : 'تعيينه مشرفاً'}</button>` : ''}
        ${lead && u !== me && u !== g.owner && (own || !(g.mods || []).includes(u)) ? html`<button class="btn s ghost danger" data-out="${u}">إخراج</button>` : ''}</div>`; })}</section>
      ${own ? html`<button class="btn danger" id="rm">${icon('trash', 'sm')}حذف المجموعة</button>` : ''}</div>`);
    const on = (q, fn) => $(q, c)?.addEventListener('click', e => fn(e.currentTarget));
    on('#jn', b => busy(b, () => updateDoc(G(id), { members: arrayUnion(me) }), 'انضممت إلى المجموعة.'));
    on('#jc', () => form('ادخل برمز المجموعة', [{ k: 'c', label: 'الرمز', min: 8, max: 8, ltr: true }], 'دخول', v => joinByCode(me, v.c)));
    on('#rq', b => busy(b, () => setDoc(doc(db, 'groups', id, 'requests', me), { name: S.me.name, avatar: S.me.avatar, at: serverTimestamp() }), 'أُرسل طلبك. يصلك الدخول حين يقبله المنشئ أو المشرف.').then(r => { if (r) { mine = true; draw(); } }));
    on('#rq0', b => busy(b, () => deleteDoc(doc(db, 'groups', id, 'requests', me)), 'سُحب الطلب.').then(r => { if (r) { mine = null; draw(); } }));
    on('#lv', async b => { if (await ask('مغادرة المجموعة؟', 'تخرج من المجموعة ومحادثتها. يمكنك العودة لاحقاً بحسب نوعها.', 'مغادرة', true) && await busy(b, () => updateDoc(G(id), { members: arrayRemove(me), ...((g.mods || []).includes(me) ? { mods: arrayRemove(me) } : {}) }), 'غادرت المجموعة.')) go('#/people/groups'); });
    on('#ed', () => groupForm({ id, ...g }));
    on('#cp', () => copy(code || id));
    on('#rot', async b => { if (await ask('رمز جديد؟', 'يتوقف الرمز الحالي فوراً، ومن معه الرمز القديم لا يدخل. الأعضاء الحاليون يبقون.', 'تغيير الرمز')) await busy(b, async () => { const wb = writeBatch(db); const nc = newGroupCode(wb, id, code); if (!g.rot) wb.update(G(id), { rot: true }); await wb.commit(); code = nc; draw(); }, 'تغيّر الرمز.'); });
    on('#rm', async b => { if (await ask('حذف المجموعة؟', 'تختفي المجموعة ومحادثتها عن كل الأعضاء. لا يمكن التراجع.', 'حذف', true) && await busy(b, () => deleteDoc(G(id)), 'حُذفت المجموعة.')) go('#/people/groups'); });
    $$('[data-ok]', c).forEach(b => { b.onclick = () => busy(b, () => { const wb = writeBatch(db); wb.update(G(id), { members: arrayUnion(b.dataset.ok) }); wb.delete(doc(db, 'groups', id, 'requests', b.dataset.ok)); return wb.commit(); }, 'أصبح عضواً.').then(r => r && loadReqs()); });
    $$('[data-no]', c).forEach(b => { b.onclick = () => busy(b, () => deleteDoc(doc(db, 'groups', id, 'requests', b.dataset.no)), 'رُفض الطلب.').then(r => r && loadReqs()); });
    $$('[data-out]', c).forEach(b => { b.onclick = async () => { const u = b.dataset.out; if (await ask(`إخراج ${ps.get(u)?.name || 'العضو'}؟`, 'يخرج من المجموعة ومحادثتها.', 'إخراج', true)) busy(b, () => updateDoc(G(id), { members: arrayRemove(u), ...((g.mods || []).includes(u) ? { mods: arrayRemove(u) } : {}) }), 'أُخرج العضو.'); }; });
    $$('[data-mod]', c).forEach(b => { b.onclick = () => { const u = b.dataset.mod, is = (g.mods || []).includes(u); if (!is && (g.mods || []).length >= 5) return toast('للمجموعة 5 مشرفين على الأكثر.', true); busy(b, () => updateDoc(G(id), { mods: is ? arrayRemove(u) : arrayUnion(u) }), is ? 'أُلغي الإشراف.' : 'أصبح مشرفاً.'); }; });
  };
  const loadReqs = async () => {
    const s = await getDocs(collection(db, 'groups', id, 'requests')).catch(() => null);
    reqs = (s?.docs || []).map(d => ({ id: d.id, ...d.data({ serverTimestamps: 'estimate' }) }));
    draw();
  };
  off(onSnapshot(G(id), async s => {
    g = s.exists() ? s.data({ serverTimestamps: 'estimate' }) : null;
    const lead = g && (g.owner === S.uid || (g.mods || []).includes(S.uid));
    if (first && g) {
      first = false;
      if (lead && !g.pub && g.rot) code = (await getDoc(doc(db, 'groups', id, 'secret', 'code')).catch(() => null))?.data()?.code || '';
      if (lead && g.ask) { const r = await getDocs(collection(db, 'groups', id, 'requests')).catch(() => null); reqs = (r?.docs || []).map(d => ({ id: d.id, ...d.data({ serverTimestamps: 'estimate' }) })); }
      if (!g.members.includes(S.uid) && g.ask) mine = (await getDoc(doc(db, 'groups', id, 'requests', S.uid)).catch(() => null))?.exists() || null;
    }
    draw();
  }, () => { g = null; draw(); }));
}
