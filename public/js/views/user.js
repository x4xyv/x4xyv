import { S, other } from '../store.js';
import { R, today, requestFriend, pairId } from '../ops.js';
import { ACH, levelOf, shownStreak } from '../econ.js';
import { badgeSvg } from '../badges.js';
import { db, doc, collection, getDoc, getDocs, addDoc, setDoc, deleteDoc, updateDoc, serverTimestamp } from '../fb.js';
import { $, html, put, empty, icon, hm, num, busy, ask, form, dateStr, raw } from '../ui.js';
import { avatar, name, back } from '../parts.js';

export const reportForm = (uid, nm, text = '') => form('إبلاغ', [{ k: 'kind', label: 'السبب', type: 'select', opts: ['إساءة', 'تحرش', 'انتحال', 'رسائل مزعجة', 'غش', 'محتوى تعليمي خاطئ', 'أخرى'] }, { k: 'text', label: 'التفاصيل', type: 'area', max: 800, req: false, hint: 'يصل البلاغ إلى المشرفين فقط.' }], 'إرسال البلاغ',
  v => addDoc(collection(db, 'reports'), { by: S.uid, target: uid, targetName: nm.slice(0, 60), kind: v.kind, text: (v.text + (text ? `\nالرسالة: ${text}` : '')).slice(0, 1200), status: 'new', at: serverTimestamp(), notified: false }));

export default async function (root, [uid], { alive, go }) {
  if (!uid || uid === S.uid) { go('#/me'); return; }
  const [s, a, b] = await Promise.all([getDoc(R.profile(uid)), getDocs(R.subs(uid, 'ach')), getDoc(R.sub(S.uid, 'blocks', uid))]);
  if (!alive()) return;
  const p = s.data();
  if (!p) { put(root, html`${back('#/people', 'المجتمع')}${empty('user', 'الحساب غير موجود', 'ربما حذفه صاحبه.')}`); return; }
  const f = S.friends.find(x => other(x) === uid), blocked = b.exists(), d = today(), lv = levelOf(p.totalSec), F = doc(db, 'friendships', pairId(S.uid, uid)), again = () => setTimeout(() => alive() && go('#/u/' + uid + '/' + Date.now()), 250);
  put(root, html`${back('#/people', 'المجتمع')}<div class="stack lg"><section class="hero" style="grid-template-columns:minmax(0,1fr)"><div class="row nw">${avatar(p, 'lg')}<div class="grow"><h1>${name(p)}</h1><span class="mut">المستوى ${lv.n}: ${lv.name}</span><p class="mut">${[p.grade, p.schoolName, p.province].filter(Boolean).join('، ')}</p></div></div>${p.bio ? html`<p>${p.bio}</p>` : ''}${p.banned ? html`<span class="tag b">حساب موقوف</span>` : ''}
    <div class="row">${blocked ? '' : !f ? html`<button class="btn pri" id="add">${icon('plus', 'sm')}إضافة صديق</button>` : f.status === 'accepted' ? html`<a class="btn pri" href="#/chat/${f.id}">${icon('chat', 'sm')}مراسلة</a><a class="btn" href="#/duels/new/solo/${uid}">${icon('swords', 'sm')}تحدَّه</a><button class="btn" id="rem">إزالة الصداقة</button>` : f.by === S.uid ? html`<button class="btn" id="rem">سحب الطلب</button>` : html`<button class="btn pri" id="acc">قبول الصداقة</button>`}</div></section>
    <section class="card"><div class="stats"><div class="stat"><b class="n">${hm(p.dayNum === d ? p.daySec : 0)}</b><span>اليوم</span></div><div class="stat"><b class="n">${hm(p.seasonSec)}</b><span>الموسم</span></div><div class="stat"><b class="n">${hm(p.totalSec)}</b><span>المجموع</span></div><div class="stat"><b class="n gold">${num(p.stars)}</b><span>النجوم</span></div><div class="stat"><b class="n">${shownStreak(p, d)}</b><span>أيام متتالية</span></div></div></section>
    <section class="card"><h2>الإنجازات</h2>${a.docs.some(x => ACH[x.id]) ? html`<div class="ubdgs">${a.docs.filter(x => ACH[x.id]).sort((x, y) => ACH[y.id].t - ACH[x.id].t).map(x => html`<span class="ubdg">${raw(badgeSvg(ACH[x.id], 52))}<small>${ACH[x.id].name}</small></span>`)}</div>` : html`<p class="mut">لم يستلم وساماً بعد.</p>`}<p class="mut sm" style="margin-top:10px">انضم في ${dateStr(p.createdAt)}</p></section>
    <div class="row"><button class="btn s" id="rp">${icon('flag', 'sm')}إبلاغ</button><button class="btn s" id="bl">${blocked ? 'إلغاء الحظر' : 'حظر'}</button></div></div>`);
  const act = (q, fn, ok) => $(q, root)?.addEventListener('click', async e => { if (await busy(e.currentTarget, fn, ok)) again(); });
  act('#add', () => requestFriend(S.uid, S.me.name, uid, p.name), 'أُرسل الطلب.');
  act('#acc', () => updateDoc(F, { status: 'accepted' }), 'أصبحتما صديقين.');
  act('#rem', () => deleteDoc(F), 'تم.');
  $('#rp', root).onclick = () => reportForm(uid, p.name);
  $('#bl', root).onclick = async e => {
    const btn = e.currentTarget, ref = R.sub(S.uid, 'blocks', uid);
    if (!blocked && !(await ask(`حظر ${p.name}؟`, 'لن يستطيع مراسلتك أو إرسال طلب صداقة، وتُزال الصداقة إن وجدت.', 'حظر', true))) return;
    if (await busy(btn, async () => { if (blocked) await deleteDoc(ref); else { await setDoc(ref, { name: p.name, at: serverTimestamp() }); if (f) await deleteDoc(F); } }, blocked ? 'أُلغي الحظر.' : 'حُظر الحساب.')) again();
  };
}
