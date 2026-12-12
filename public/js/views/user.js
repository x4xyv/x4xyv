import { S, other } from '../store.js';
import { R, today, requestFriend, pairId, sessionState } from '../ops.js';
import { ACH, shownStreak, weekNumOf, rankOf } from '../econ.js';
import { badgeSvg } from '../badges.js';
import { db, doc, collection, getDoc, getDocs, addDoc, setDoc, deleteDoc, updateDoc, serverTimestamp } from '../fb.js';
import { $, html, put, empty, icon, hm, num, busy, ask, form, dateStr, raw, copy } from '../ui.js';
import { avatar, name, back, handle, handleTag, levelCard } from '../parts.js';

export const reportForm = (uid, nm, text = '') => form('إبلاغ', [{ k: 'kind', label: 'السبب', type: 'select', opts: ['إساءة', 'تحرش', 'انتحال', 'رسائل مزعجة', 'غش', 'محتوى تعليمي خاطئ', 'أخرى'] }, { k: 'text', label: 'التفاصيل', type: 'area', max: 800, req: false, hint: 'يصل البلاغ إلى المشرفين فقط.' }], 'إرسال البلاغ',
  v => addDoc(collection(db, 'reports'), { by: S.uid, target: uid, targetName: nm.slice(0, 60), kind: v.kind, text: (v.text + (text ? `\nالرسالة: ${text}` : '')).slice(0, 1200), status: 'new', at: serverTimestamp(), notified: false }));

// الملف العام: الهوية، ودراسته (مجموع الساعات دائماً)، ومستواه مع شرح المستويات، وإنجازاته
export default async function (root, [uid, mode], { alive, go }) {
  const self = uid === S.uid; // «كيف يراك الآخرون» من حسابي
  if (!uid || (self && mode !== 'view')) { go('#/me'); return; }
  const [s, a, b, lv] = await Promise.all([getDoc(R.profile(uid)), getDocs(R.subs(uid, 'ach')), getDoc(R.sub(S.uid, 'blocks', uid)), getDoc(R.live(uid)).catch(() => null)]);
  if (!alive()) return;
  const p = s.data();
  if (!p) { put(root, html`${back('#/people', 'المجتمع')}${empty('user', 'الحساب غير موجود', 'ربما حذفه صاحبه.')}`); return; }
  const f = S.friends.find(x => other(x) === uid), blocked = b.exists(), d = today(), F = doc(db, 'friendships', pairId(S.uid, uid)), again = () => setTimeout(() => alive() && go('#/u/' + uid + '/' + Date.now()), 250);
  const live = lv?.exists?.() ? lv.data() : null, studying = live && !sessionState(live).done && !sessionState(live).expired;
  const week = p.weekNum === weekNumOf(d) ? p.weekSec : 0, got = a.docs.filter(x => ACH[x.id]);
  const meta = [[p.grade, p.branch].filter(Boolean).join('، '), p.schoolName, p.province].filter(Boolean);
  const stat = (v, t, cls = '') => html`<div class="stat"><b class="n ${cls}">${v}</b><span>${t}</span></div>`;
  put(root, html`${self ? back('#/me', 'حسابي') : back('#/people', 'المجتمع')}<div class="stack lg">
    <section class="card pf-head">
      <div class="pf-top">${avatar({ ...p, uid }, 'xl', uid)}${studying ? html`<span class="on-dot big" title="يدرس الآن"></span>` : ''}</div>
      <h1>${name(p)}</h1>
      ${handle(p) ? html`<button class="pf-hdl" id="hdl" aria-label="نسخ المعرّف">${handleTag(p)}</button>` : ''}
      ${studying ? html`<p class="pf-live">${icon('clock', 'sm')}يدرس الآن ${live.subject}</p>` : ''}
      ${p.bio ? html`<p class="pf-bio">${p.bio}</p>` : ''}
      ${meta.length ? html`<p class="pf-meta">${meta.map(x => html`<span>${x}</span>`)}</p>` : ''}
      ${p.banned ? html`<span class="tag b">حساب موقوف</span>` : ''}
      <div class="row center-row">${self ? html`<a class="btn" href="#/me">${icon('edit', 'sm')}تعديل ملفي</a>` : blocked ? '' : !f ? html`<button class="btn pri" id="add">${icon('plus', 'sm')}إضافة صديق</button>` : f.status === 'accepted' ? html`<a class="btn pri" href="#/chat/${f.id}">${icon('chat', 'sm')}مراسلة</a><a class="btn" href="#/duels/new/solo/${uid}">${icon('swords', 'sm')}تحدَّه</a><button class="btn" id="rem">إزالة الصداقة</button>` : f.by === S.uid ? html`<button class="btn" id="rem">سحب الطلب</button>` : html`<button class="btn pri" id="acc">قبول الطلب</button><button class="btn" id="rem">رفض</button>`}</div>
    </section>
    <section class="card stack"><h2>دراسته</h2>
      <div class="pf-total"><b class="n">${hm(p.totalSec || 0)}</b><span>مجموع ساعات الدراسة</span></div>
      <div class="stats">${stat(hm(p.dayNum === d ? p.daySec : 0), 'اليوم')}${stat(hm(week), 'هذا الأسبوع')}${stat(hm(p.seasonSec || 0), 'الموسم')}${stat(num(p.sessions || 0), 'جلسة')}${stat(num(shownStreak(p, d)), 'أيام متتالية')}${stat(num(p.bestStreak || 0), 'أطول سلسلة')}${stat(num(p.stars || 0), 'نجمة', 'gold')}${stat(hm(rankOf(p)), 'في المنافسة')}</div>
      ${levelCard(p)}</section>
    <section class="card"><div class="row sb"><h2>الإنجازات</h2><span class="mut sm n">${num(got.length)}</span></div>${got.length ? html`<div class="ubdgs">${got.sort((x, y) => ACH[y.id].t - ACH[x.id].t).map(x => html`<span class="ubdg">${raw(badgeSvg(ACH[x.id], 52))}<small>${ACH[x.id].name}</small></span>`)}</div>` : html`<p class="mut">لم يستلم وساماً بعد.</p>`}</section>
    <p class="mut sm center">انضم إلى مدار في ${dateStr(p.createdAt)}</p>
    ${self ? '' : html`<div class="row center-row"><button class="btn s" id="rp">${icon('flag', 'sm')}إبلاغ</button><button class="btn s" id="bl">${blocked ? 'إلغاء الحظر' : 'حظر'}</button></div>`}</div>`);
  const act = (q, fn, ok) => $(q, root)?.addEventListener('click', async e => { if (await busy(e.currentTarget, fn, ok)) again(); });
  act('#add', () => requestFriend(S.uid, S.me.name, uid, p.name), 'أُرسل الطلب.');
  act('#acc', () => updateDoc(F, { status: 'accepted' }), 'أصبحتما صديقين.');
  act('#rem', () => deleteDoc(F), 'تم.');
  $('#hdl', root)?.addEventListener('click', () => copy(handle(p)));
  if (self) return;
  $('#rp', root).onclick = () => reportForm(uid, p.name);
  $('#bl', root).onclick = async e => {
    const btn = e.currentTarget, ref = R.sub(S.uid, 'blocks', uid);
    if (!blocked && !(await ask(`حظر ${p.name}؟`, 'لن يستطيع مراسلتك أو إرسال طلب صداقة، وتُزال الصداقة إن وجدت.', 'حظر', true))) return;
    if (await busy(btn, async () => { if (blocked) await deleteDoc(ref); else { await setDoc(ref, { name: p.name, at: serverTimestamp() }); if (f) await deleteDoc(F); } }, blocked ? 'أُلغي الحظر.' : 'حُظر الحساب.')) again();
  };
}
