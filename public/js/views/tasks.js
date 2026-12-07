import { S } from '../store.js';
import { today, claimTasks, R } from '../ops.js';
import { SUBJECTS, TASK_MAX, TASK_MIN, TASK_REWARD } from '../econ.js';
import { query, where, onSnapshot, addDoc, updateDoc, deleteDoc, serverTimestamp } from '../fb.js';
import { $, $$, html, put, head, empty, icon, bar, form, busy, toast } from '../ui.js';

const ST = { todo: 'لم تبدأ', doing: 'قيد التنفيذ', done: 'مكتملة', later: 'مؤجلة' }, PR = ['عادية', 'مهمة', 'عاجلة'];

export default async function (root, _a, { off }) {
  const day = today();
  let list = [], claimed = false;
  put(root, html`${head('مهام اليوم', 'تتجدد المكافأة كل يوم عند 11:30 ليلاً بتوقيت بغداد.', html`<button class="btn pri" id="add">${icon('plus', 'sm')}مهمة</button>`)}<div id="c"></div>`);
  const edit = t => form(t ? 'تعديل المهمة' : 'مهمة جديدة', [
    { k: 'text', label: 'المهمة', max: 80, val: t?.text, ph: 'مثال: حل أسئلة الفصل الثاني' },
    { k: 'subject', label: 'المادة', type: 'select', req: false, opts: [['', 'دون مادة'], ...SUBJECTS], val: t?.subject },
    { k: 'prio', label: 'الأولوية', type: 'select', opts: PR.map((p, i) => [i, p]), val: t?.prio ?? 0 },
    { k: 'note', label: 'ملاحظة', type: 'area', rows: 2, max: 300, req: false, val: t?.note },
  ], 'حفظ', v => {
    v.prio = Number(v.prio);
    return t ? updateDoc(R.sub(S.uid, 'tasks', t.id), v) : addDoc(R.subs(S.uid, 'tasks'), { ...v, state: 'todo', dayNum: day, at: serverTimestamp() });
  });
  const draw = () => {
    const now = list.filter(t => t.dayNum === day).sort((a, b) => (a.state === 'done') - (b.state === 'done') || b.prio - a.prio), old = list.filter(t => t.dayNum < day && t.state !== 'done');
    const done = now.filter(t => t.state === 'done').length;
    const row = t => html`<div class="li"><input type="checkbox" data-k="${t.id}" ${t.state === 'done' ? 'checked' : ''} aria-label="إكمال ${t.text}"><button class="grow" data-e="${t.id}" style="text-align:start"><span ${t.state === 'done' ? 'class=mut' : ''}>${t.text}</span><small>${[t.subject, ST[t.state], t.note].filter(Boolean).join('، ')}</small></button>${t.prio ? html`<span class="tag ${t.prio > 1 ? 'b' : 'g'}">${PR[t.prio]}</span>` : ''}
      <button class="ib" data-n="${t.id}" aria-label="تغيير الحالة">${icon(t.state === 'doing' ? 'pause' : 'play', 'sm')}</button><button class="ib" data-x="${t.id}" aria-label="حذف">${icon('trash', 'sm')}</button></div>`;
    put($('#c', root), !list.length ? empty('list', 'لا توجد مهام بعد', `أضف حتى ${TASK_MAX} مهمة لليوم. أكمل ${TASK_MIN} منها لتحصل على ${TASK_REWARD} نجوم.`, html`<button class="btn pri" id="a2">أضف أول مهمة</button>`)
      : html`<div class="stack lg">${now.length ? html`<div class="card stack"><div class="row sb"><b>${done} من ${now.length} مكتملة</b>${claimed ? html`<span class="tag k">استلمت المكافأة</span>` : html`<button class="btn pri s" id="claim" ${done < TASK_MIN ? 'disabled' : ''}>استلم ${TASK_REWARD} نجوم</button>`}</div>${bar(done / now.length)}<div>${now.map(row)}</div></div>` : ''}
        ${old.length ? html`<section class="card"><div class="row sb"><h2>من أيام سابقة</h2><button class="btn s" id="mv">نقلها إلى اليوم</button></div>${old.map(row)}</section>` : ''}</div>`);
    const T = id => list.find(t => t.id === id), ref = id => R.sub(S.uid, 'tasks', id);
    $('#a2', root)?.addEventListener('click', () => edit());
    $$('[data-k]', root).forEach(c => { c.onchange = () => updateDoc(ref(c.dataset.k), { state: c.checked ? 'done' : 'todo' }); });
    $$('[data-e]', root).forEach(b => { b.onclick = () => edit(T(b.dataset.e)); });
    $$('[data-n]', root).forEach(b => { b.onclick = () => updateDoc(ref(b.dataset.n), { state: T(b.dataset.n).state === 'doing' ? 'later' : 'doing' }); });
    $$('[data-x]', root).forEach(b => { b.onclick = () => deleteDoc(ref(b.dataset.x)); });
    $('#mv', root)?.addEventListener('click', e => busy(e.target, () => Promise.all(old.map(t => updateDoc(ref(t.id), { dayNum: day, state: 'todo' })))));
    $('#claim', root)?.addEventListener('click', e => busy(e.target, () => claimTasks(S.uid, done), `أُضيفت ${TASK_REWARD} نجوم إلى رصيدك.`));
  };
  $('#add', root).onclick = () => (list.filter(t => t.dayNum === day).length >= TASK_MAX ? toast(`الحد ${TASK_MAX} مهمة في اليوم.`, true) : edit());
  off(onSnapshot(query(R.subs(S.uid, 'tasks'), where('dayNum', '>=', day - 7)), s => { list = s.docs.map(d => ({ id: d.id, ...d.data() })); draw(); }));
  off(onSnapshot(R.sub(S.uid, 'daily', day), s => { claimed = s.exists(); draw(); }));
}
