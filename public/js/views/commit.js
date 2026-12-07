import { S, setting } from '../store.js';
import { R, today } from '../ops.js';
import { dayToDate } from '../econ.js';
import { db, collection, query, where, getDocs, onSnapshot, addDoc, updateDoc, serverTimestamp } from '../fb.js';
import { $, $$, html, put, head, icon, hm, bar, form, WD, dateUTC, dateStr, busy, count, DAY } from '../ui.js';

const LS = { new: ['قيد المراجعة', 'g'], accepted: ['مقبولة', 'k'], rejected: ['مرفوضة', 'b'], cancelled: ['ملغاة', ''] };
const d2n = s => Math.round(Date.parse(s + 'T00:00:00Z') / 864e5), n2d = n => dayToDate(n).toISOString().slice(0, 10);
export default async function (root, _a, { off, alive }) {
  const d = today(), goal = setting('goalMin') * 60;
  put(root, html`${head('دفتر الالتزام', `هدفك اليومي ${hm(goal)}. تغيّره من صفحة حسابي.`, html`<button class="btn pri" id="lv">طلب إجازة</button>`)}<div class="stack lg"><section class="card" id="days"></section><section class="card" id="leaves"></section><section class="card" id="warn"></section></div>`);
  $('#lv', root).onclick = () => form('طلب إجازة', [
    { k: 'kind', label: 'السبب', type: 'select', opts: ['مرض', 'سفر', 'ظرف عائلي', 'امتحانات', 'أخرى'] },
    { k: 'f', label: 'من', type: 'date', val: n2d(d) }, { k: 't', label: 'إلى', type: 'date', val: n2d(d + 1), hint: 'حتى 14 يوماً. الإجازة المقبولة تحفظ الستريك.' }, { k: 'reason', label: 'توضيح', type: 'area', min: 3, max: 300 },
  ], 'إرسال الطلب', v => addDoc(collection(db, 'leaves'), { uid: S.uid, name: S.me.name, kind: v.kind, fromDay: d2n(v.f), toDay: d2n(v.t), reason: v.reason, status: 'new', at: serverTimestamp(), note: '' }));
  off(onSnapshot(query(collection(db, 'leaves'), where('uid', '==', S.uid)), s => {
    const all = s.docs.map(x => ({ ref: x.ref, ...x.data() })).sort((a, b) => b.fromDay - a.fromDay);
    put($('#leaves', root), html`<h2>الإجازات</h2>${all.length ? all.map((x, i) => html`<div class="li"><span class="grow"><b>${x.kind}</b><small>${dateUTC(dayToDate(x.fromDay))} – ${dateUTC(dayToDate(x.toDay))}${x.note ? `. ${x.note}` : ''}</small></span><span class="tag ${LS[x.status][1]}">${LS[x.status][0]}</span>${x.status === 'new' ? html`<button class="btn s" data-c="${i}">إلغاء</button>` : ''}</div>`) : html`<p class="mut">لم تطلب إجازة بعد.</p>`}`);
    $$('[data-c]', root).forEach(b => { b.onclick = () => busy(b, () => updateDoc(all[b.dataset.c].ref, { status: 'cancelled' })); });
  }));
  off(onSnapshot(R.subs(S.uid, 'warnings'), s => {
    put($('#warn', root), html`<h2>الإنذارات</h2>${s.size ? s.docs.map(x => { const w = x.data(); return html`<div class="li"><span class="grow"><b>${w.kind}</b><small>${dateStr(w.at)}. ${w.reason}${w.appeal ? ` اعتراضك: ${w.appeal}` : ''}</small></span>${w.appeal ? html`<span class="tag g">اعترضت</span>` : html`<button class="btn s" data-w="${x.id}">اعتراض</button>`}</div>`; }) : html`<p class="mut">سجلك نظيف.</p>`}`);
    $$('[data-w]', root).forEach(b => { b.onclick = () => form('اعتراض على إنذار', [{ k: 'a', label: 'سبب الاعتراض', type: 'area', max: 300 }], 'إرسال', v => updateDoc(R.sub(S.uid, 'warnings', b.dataset.w), { appeal: v.a })); });
  }));
  const s = await getDocs(query(collection(db, 'days'), where('uid', '==', S.uid), where('dayNum', '>', d - 14)));
  if (!alive()) return;
  const m = new Map(s.docs.map(x => [x.data().dayNum, x.data().sec])), list = Array.from({ length: 14 }, (_, i) => d - i), ok = list.filter(n => (m.get(n) || 0) >= goal).length;
  put($('#days', root), html`<h2>آخر 14 يوماً</h2><p class="mut">حققت هدفك في ${count(ok, DAY)}.</p>${list.map(n => { const v = m.get(n) || 0; return html`<div class="li"><span style="width:92px">${WD[dayToDate(n).getUTCDay()]}<small>${dateUTC(dayToDate(n))}</small></span><span class="grow">${bar(v / goal, v >= goal ? '' : 't')}</span><b class="n" style="width:74px;text-align:end">${hm(v)}</b>${v >= goal ? icon('check', 'ok sm') : html`<span style="width:17px"></span>`}</div>`; })}`);
}
