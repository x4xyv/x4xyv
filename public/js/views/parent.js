import { S } from '../store.js';
import { R, today, randCode, clock, OpError } from '../ops.js';
import { dayToDate } from '../econ.js';
import { db, doc, collection, query, where, orderBy, limit, onSnapshot, getDocs, getDoc, setDoc, updateDoc, deleteDoc, serverTimestamp, Timestamp } from '../fb.js';
import { $, $$, html, put, head, icon, form, busy, ask, hm, bar, copy, sheet, WD, dateUTC, timeStr, dateStr } from '../ui.js';
import { back } from '../parts.js';

export default async function (root, [uid], { off, alive }) {
  if (uid) return report(root, uid, alive);
  put(root, html`${back('#/me', 'حسابي')}${head('متابعة ولي الأمر', 'يرى ولي الأمر ساعاتك وجلساتك ومهامك واختباراتك فقط. لا يرى رسائلك أو ملاحظاتك.')}<div class="stack lg"><section class="card stack" id="a"></section><section class="card stack" id="b"></section></div>`);
  const G = collection(db, 'guardians'), bind = box => $$('[data-x]', box).forEach(b => { b.onclick = async () => { if (await ask('إيقاف المتابعة؟', 'يمكن ربطها من جديد برمز جديد.', 'إيقاف', true)) busy(b, () => deleteDoc(doc(db, 'guardians', b.dataset.x))); }; });
  off(onSnapshot(query(G, where('student', '==', S.uid)), s => {
    const box = put($('#a', root), html`<div class="row sb"><h2>من يتابعني</h2><button class="btn pri s" id="inv">رمز لولي الأمر</button></div>${s.size ? s.docs.map(d => { const g = d.data(); return html`<div class="li"><span class="grow">${g.parentName}<small>${g.status === 'pending' ? 'يطلب متابعتك' : `منذ ${dateStr(g.at)}`}</small></span>${g.status === 'pending' ? html`<button class="btn pri s" data-y="${d.id}">موافقة</button>` : ''}<button class="btn s" data-x="${d.id}">${g.status === 'pending' ? 'رفض' : 'إيقاف'}</button></div>`; }) : html`<p class="mut">لا أحد يتابع حسابك.</p>`}`);
    bind(box);
    $$('[data-y]', box).forEach(b => { b.onclick = () => busy(b, () => updateDoc(doc(db, 'guardians', b.dataset.y), { status: 'accepted' }), 'تمت الموافقة.'); });
    $('#inv', box).onclick = e => busy(e.target, async () => {
      const c = randCode(10);
      await setDoc(doc(db, 'parentInvites', c), { uid: S.uid, name: S.me.name, exp: Timestamp.fromMillis(Math.round(clock.now() + 3600_000)) });
      const d = sheet('رمز ولي الأمر', html`<div class="stack" style="text-align:center"><p class="score n ltr" style="font-size:2rem">${c}</p><p class="mut">يعمل ساعة واحدة. يدخل ولي الأمر إلى التطبيق بحسابه، ويفتح هذه الصفحة، ويكتب الرمز. ثم توافق أنت على طلبه.</p><button class="btn pri" id="cp">نسخ الرمز</button></div>`);
      $('#cp', d).onclick = () => copy(c);
    });
  }));
  off(onSnapshot(query(G, where('parent', '==', S.uid)), s => {
    const box = put($('#b', root), html`<div class="row sb"><h2>الطلاب الذين أتابعهم</h2><button class="btn s" id="add">${icon('plus', 'sm')}إضافة برمز</button></div>${s.size ? s.docs.map(d => { const g = d.data(); return html`<div class="li"><span class="grow">${g.studentName}<small>${g.status === 'pending' ? 'بانتظار موافقة الطالب' : `المتابعة مفعّلة منذ ${dateStr(g.at)}`}</small></span>${g.status === 'accepted' ? html`<a class="btn pri s" href="#/parent/${g.student}">التقرير</a>` : ''}<button class="btn s" data-x="${d.id}">إزالة</button></div>`; }) : html`<p class="mut">هل أنت ولي أمر؟ اطلب الرمز من الطالب وأضفه هنا.</p>`}`);
    bind(box);
    $('#add', box).onclick = () => form('متابعة طالب', [{ k: 'c', label: 'الرمز', min: 10, max: 10, ltr: true }], 'إرسال الطلب', async v => {
      const code = v.c.toUpperCase(), i = (await getDoc(doc(db, 'parentInvites', code))).data();
      if (!i || i.exp.toMillis() < clock.now()) throw new OpError('الرمز غير صحيح أو انتهت صلاحيته.');
      if (i.uid === S.uid) throw new OpError('هذا رمزك أنت. يكتبه ولي الأمر من حسابه.');
      const p = (await getDoc(R.profile(i.uid))).data();
      await setDoc(doc(db, 'guardians', `${i.uid}_${S.uid}`), { student: i.uid, parent: S.uid, studentName: p.name, parentName: S.me.name, status: 'pending', code, at: serverTimestamp() });
    });
  }));
}
async function report(root, uid, alive) {
  const d = today(), sub = (c, ...q) => getDocs(query(R.subs(uid, c), ...q));
  const [p, days, ses, tasks, ex] = await Promise.all([getDoc(R.profile(uid)), getDocs(query(collection(db, 'days'), where('uid', '==', uid), where('dayNum', '>', d - 7))), sub('sessions', orderBy('endedAt', 'desc'), limit(20)), sub('tasks', where('dayNum', '==', d)), sub('exams', orderBy('at', 'desc'), limit(10))]);
  if (!alive()) return;
  const m = new Map(days.docs.map(x => [x.data().dayNum, x.data().sec])), l = Array.from({ length: 7 }, (_, i) => d - 6 + i), max = Math.max(3600, ...l.map(n => m.get(n) || 0)), tot = l.reduce((a, n) => a + (m.get(n) || 0), 0), done = tasks.docs.filter(t => t.data().state === 'done').length;
  put(root, html`${back('#/parent', 'متابعة ولي الأمر')}${head(p.data()?.name || 'الطالب', `${hm(tot)} في آخر 7 أيام`)}<div class="stack lg"><section class="card"><div class="bars">${l.map(n => html`<div class="${n === d ? 'now' : ''}"><span class="n">${hm(m.get(n) || 0)}</span><i style="height:${((m.get(n) || 0) / max * 110).toFixed(0)}px"></i><span>${WD[dayToDate(n).getUTCDay()]}</span></div>`)}</div></section>
    <div class="g2"><section class="card"><h2>مهام اليوم</h2>${tasks.size ? html`<p class="mut">${done} من ${tasks.size}</p>${bar(done / tasks.size)}${tasks.docs.map(t => html`<div class="li">${icon(t.data().state === 'done' ? 'check' : 'clock', t.data().state === 'done' ? 'ok sm' : 'mut sm')}<span class="grow">${t.data().text}</span></div>`)}` : html`<p class="mut">لم يكتب مهاماً لليوم.</p>`}</section><section class="card"><h2>الاختبارات</h2>${ex.size ? ex.docs.map(x => html`<div class="li"><span class="grow">${x.data().title}<small>${dateStr(x.data().at)}</small></span><b class="n">${Math.round(x.data().score)}</b></div>`) : html`<p class="mut">لا اختبارات محفوظة.</p>`}</section></div>
    <section class="card"><h2>آخر الجلسات</h2>${ses.size ? ses.docs.map(x => { const s = x.data(); return html`<div class="li"><span class="grow">${s.subject}<small>${dateUTC(dayToDate(s.dayNum))}، ${timeStr(s.startedAt)} – ${timeStr(s.endedAt)}</small></span><b class="n">${hm(s.sec)}</b></div>`; }) : html`<p class="mut">لا جلسات بعد.</p>`}</section></div>`);
}
