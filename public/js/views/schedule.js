import { S } from '../store.js';
import { R } from '../ops.js';
import { SUBJECTS } from '../econ.js';
import { onSnapshot, setDoc, serverTimestamp } from '../fb.js';
import { $, $$, html, put, head, empty, icon, form, WD, toast, ask, share, count, DAY } from '../ui.js';

const COL = [['#ff8f3a', 'برتقالي'], ['#2fb56a', 'أخضر'], ['#8a9a5b', 'زيتي'], ['#949ca7', 'رمادي'], ['#3f8fd2', 'أزرق'], ['#d9534f', 'أحمر'], ['#c98bb9', 'وردي']];
const ORD = [6, 0, 1, 2, 3, 4, 5];
const t12 = t => { const [h, m] = t.split(':').map(Number); return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'ص' : 'م'}`; };
const iso = d => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);

export default async function (root, _a, { off }) {
  let D = { items: [], exams: [] }, tab = 'day', wd = new Date().getDay();
  put(root, html`${head('الجدول الدراسي', '', html`<div class="row"><button class="btn" id="ex">امتحان</button><button class="btn pri" id="add">${icon('plus', 'sm')}موعد</button></div>`)}<div id="c"></div>`);
  const save = () => setDoc(R.sub(S.uid, 'schedule', 'main'), { ...D, at: serverTimestamp() });
  const clash = (v, i) => D.items.find((x, j) => j !== i && x.d === v.d && x.s < v.e && v.s < x.e);
  const edit = i => {
    const v = D.items[i];
    form(v ? 'تعديل الموعد' : 'موعد جديد', [
      { k: 'subj', label: 'المادة', list: SUBJECTS, max: 40, val: v?.subj }, { k: 'd', label: 'اليوم', type: 'select', opts: ORD.map(x => [x, WD[x]]), val: v?.d ?? wd },
      { k: 's', label: 'من', type: 'time', val: v?.s || '16:00' }, { k: 'e', label: 'إلى', type: 'time', val: v?.e || '17:00' },
      { k: 'teacher', label: 'المدرس', req: false, max: 60, val: v?.teacher }, { k: 'place', label: 'المكان أو نوع النشاط', req: false, max: 60, val: v?.place },
      { k: 'c', label: 'اللون', type: 'select', opts: COL, val: v?.c },
    ], 'حفظ', async n => {
      n.d = Number(n.d);
      if (n.e <= n.s) { const { OpError } = await import('../ops.js'); throw new OpError('وقت النهاية يجب أن يكون بعد البداية.'); }
      const c = clash(n, v ? i : -1);
      if (v) D.items[i] = n; else D.items.push(n);
      await save();
      if (c) toast(`حُفظ، لكنه يتداخل مع ${c.subj} (${t12(c.s)}).`, true);
    });
  };
  const slot = x => { const i = D.items.indexOf(x); return html`<div class="slot" style="--c:${x.c}"><div class="grow"><b>${x.subj}</b><div class="mut sm">${t12(x.s)} – ${t12(x.e)}${[x.teacher, x.place].filter(Boolean).map(z => `، ${z}`).join('')}</div></div><button class="ib" data-e="${i}" aria-label="تعديل">${icon('edit', 'sm')}</button><button class="ib" data-x="${i}" aria-label="حذف">${icon('trash', 'sm')}</button></div>`; };
  const draw = () => {
    const by = d => D.items.filter(x => x.d === d).sort((a, b) => a.s.localeCompare(b.s)), td = iso(new Date());
    const ex = D.exams.filter(x => x.date >= td).sort((a, b) => a.date.localeCompare(b.date));
    put($('#c', root), html`<div class="seg">${[['day', 'يومي'], ['week', 'أسبوعي'], ['exams', 'الامتحانات']].map(([k, t]) => html`<button data-t="${k}" aria-selected="${k === tab}">${t}</button>`)}</div>
      ${tab === 'day' ? html`<div class="chips" style="margin-bottom:14px">${ORD.map(d => html`<button class="chip" data-d="${d}" aria-pressed="${d === wd}">${WD[d]}</button>`)}</div><div class="sched">${by(wd).length ? by(wd).map(slot) : empty('cal', `لا مواعيد يوم ${WD[wd]}`, 'أضف محاضراتك وأوقات مراجعتك لتظهر هنا كل أسبوع.')}</div>`
        : tab === 'week' ? html`<div class="stack lg">${ORD.map(d => html`<section class="stack"><h2>${WD[d]}</h2><div class="sched">${by(d).length ? by(d).map(slot) : html`<p class="mut">لا مواعيد.</p>`}</div></section>`)}<div class="row"><button class="btn s" id="shr">${icon('share', 'sm')}مشاركة الجدول</button>${D.items.length ? html`<button class="btn s" id="clr">حذف الجدول</button>` : ''}</div></div>`
          : ex.length ? html`<div class="card">${ex.map(x => { const n = Math.round((new Date(x.date) - new Date(td)) / 864e5); return html`<div class="li"><span class="grow"><b>${x.subj}</b><small>${x.date}</small></span><span class="tag ${n <= 3 ? 'b' : 'g'}">${n ? `بعد ${count(n, DAY)}` : 'اليوم'}</span><button class="ib" data-xe="${D.exams.indexOf(x)}" aria-label="حذف">${icon('trash', 'sm')}</button></div>`; })}</div>` : empty('exam', 'لا امتحانات قادمة', 'أضف مواعيد امتحاناتك ليظهر العد التنازلي.')}`);
    $$('[data-t]', root).forEach(b => { b.onclick = () => { tab = b.dataset.t; draw(); }; });
    $$('[data-d]', root).forEach(b => { b.onclick = () => { wd = Number(b.dataset.d); draw(); }; });
    $$('[data-e]', root).forEach(b => { b.onclick = () => edit(Number(b.dataset.e)); });
    $$('[data-x]', root).forEach(b => { b.onclick = async () => { const x = D.items[b.dataset.x]; if (await ask('حذف الموعد؟', `${x.subj}، ${WD[x.d]} ${t12(x.s)}. يُحذف من كل الأسابيع.`, 'حذف', true)) { D.items.splice(D.items.indexOf(x), 1); save(); } }; });
    $$('[data-xe]', root).forEach(b => { b.onclick = () => { D.exams.splice(Number(b.dataset.xe), 1); save(); }; });
    $('#clr', root)?.addEventListener('click', async () => { if (await ask('حذف الجدول كله؟', 'ستُحذف كل المواعيد الأسبوعية.', 'حذف', true)) { D.items = []; save(); } });
    $('#shr', root)?.addEventListener('click', () => share('جدولي الأسبوعي\n' + ORD.filter(d => by(d).length).map(d => `${WD[d]}: ${by(d).map(x => `${x.subj} ${t12(x.s)}`).join('، ')}`).join('\n')));
  };
  $('#add', root).onclick = () => edit(-1);
  $('#ex', root).onclick = () => form('امتحان قادم', [{ k: 'subj', label: 'المادة', list: SUBJECTS, max: 40 }, { k: 'date', label: 'التاريخ', type: 'date' }], 'حفظ', v => { D.exams.push(v); tab = 'exams'; return save(); });
  off(onSnapshot(R.sub(S.uid, 'schedule', 'main'), s => { const d = s.data(); D = { items: d?.items || [], exams: d?.exams || [] }; draw(); }));
}
