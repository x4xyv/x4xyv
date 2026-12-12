import { S, setting, on } from '../store.js';
import { today, claimTasks, R } from '../ops.js';
import { SUBJECTS, TASK_MAX, TASK_MIN, TASK_REWARD, TASK_HOUR, dayToDate } from '../econ.js';
import { query, where, onSnapshot, addDoc, updateDoc, deleteDoc, setDoc, serverTimestamp } from '../fb.js';
import { $, $$, html, put, head, icon, busy, toast, form, choose, count, hm, num, empty } from '../ui.js';

const LEN = 50;
const ORD = ['الأولى', 'الثانية', 'الثالثة', 'الرابعة', 'الخامسة', 'السادسة', 'السابعة', 'الثامنة', 'التاسعة', 'العاشرة'];
const TASK = ['مهمة واحدة', 'مهمتان', 'مهام', 'مهمة'];
const MORE = ['مهمة أخرى', 'مهمتين أخريين', 'مهام أخرى', 'مهمة أخرى'];
const TPL = [s => `حل أسئلة الفصل في ${s}`, s => `مراجعة محاضرة ${s}`, s => `قراءة 20 صفحة من ${s}`, s => `تلخيص درس من ${s}`, s => `إعادة حل أخطائي في ${s}`, s => `اختبار قصير في ${s}`];
const longDay = d => dayToDate(d).toLocaleDateString('ar-IQ-u-nu-latn', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });
const atMs = t => t.at?.toMillis?.() ?? Number.MAX_SAFE_INTEGER;
const isDone = t => t.state === 'done';
// كل مهمة تُشطب تحتاج ساعة دراسة في اليوم نفسه: الأولى بعد ساعة، والثانية بعد ساعتين، وهكذا
const studiedToday = day => (S.me?.dayNum === day ? S.me.daySec : 0);
const canMark = (day, done) => studiedToday(day) >= (done + 1) * TASK_HOUR;

/** ثلاث مهام جاهزة من مواد الطالب، تتغير كل يوم ومع «غيّرها». */
export function ideas(day, shift, have, subjects) {
  const subs = subjects.length ? subjects.slice(0, 6) : SUBJECTS.slice(0, 6);
  const out = [];
  for (let i = 0; out.length < 3 && i < 40; i++) {
    const k = shift * 3 + i, t = TPL[(day + k * 2) % TPL.length](subs[(day + k) % subs.length]);
    if (!have.has(t) && !out.includes(t)) out.push(t);
  }
  return out;
}
const mySubjects = () => {
  let last = '';
  try { last = JSON.parse(localStorage.getItem('lastSession') || '{}').subject || ''; } catch { /* قيمة تالفة */ }
  return [...new Set([last, ...(setting('subjects') || []), ...SUBJECTS].filter(s => s && !/نشاط|مراجعة عامة/.test(s)))];
};

export default async function (root, [tab = ''], { off }) {
  const day = today(), log = tab === 'log';
  let list = [], page = null, claimed = false, claiming = false, shift = 0, adding = false, draft = '', undoT;
  const ref = id => R.sub(S.uid, 'tasks', id);
  const mine = () => list.filter(t => t.dayNum === day).sort((a, b) => atMs(a) - atMs(b));
  const add = async text => {
    text = text.replace(/\s+/g, ' ').trim().slice(0, LEN);
    if (!text) return;
    if (mine().length >= TASK_MAX) { toast(`الحد ${TASK_MAX} مهمة في اليوم.`, true); return; }
    if (mine().some(t => t.text === text)) { toast('هذه المهمة في دفترك.', true); return; }
    draft = '';
    await addDoc(R.subs(S.uid, 'tasks'), { text, subject: '', prio: 0, state: 'todo', dayNum: day, note: '', at: serverTimestamp() });
  };

  put(root, html`${head('دفتر اليوم', longDay(day))}<div id="sum"></div>
    <div class="nb-tabs" role="tablist"><a href="#/tasks" ${log ? '' : 'aria-current="page"'}>اليوم</a><a href="#/tasks/log" ${log ? 'aria-current="page"' : ''}>سجلي ${icon('lock', 'sm')}</a></div>
    <div id="c"></div><div id="undo" class="nb-undo" hidden></div>`);

  const summary = (now, done, approved) => {
    const n = now.length, dots = Math.min(Math.max(n, TASK_MIN), 8);
    const d = Array.from({ length: dots }, (_, i) => html`<i class="${i < done ? 'on' : ''}"></i>`);
    let title, sub, pill;
    if (!approved) {
      title = `هدفك اليوم: ${count(TASK_MIN, TASK)}`; sub = 'اكتبها الآن، واشطبها واحدة واحدة.'; pill = `${num(TASK_REWARD)} نجوم عند إكمالها`;
    } else {
      title = n === 0 ? 'دفترك فارغ' : done === 0 ? `لم تشطب شيئاً بعد من ${num(n)}` : done === n ? 'شطبت كل مهامك' : `شطبت ${done === 1 ? 'مهمة' : done === 2 ? 'مهمتين' : num(done) + (done <= 10 ? ' مهام' : ' مهمة')} من ${num(n)}`;
      sub = n === 0 ? 'أضف مهامك من جديد واشطبها عند إنجازها.' : done === 0 ? 'ابدأ بأسهلها. تُطوى الصفحة 12 منتصف الليل.' : done === n ? 'أنهيت دفتر اليوم. أحسنت!' : done * 2 >= n ? 'اقتربت! أكمل الباقي قبل 11:59 ليلاً.' : 'بداية ممتازة! أكمل الباقي قبل 11:59 ليلاً.';
      const left = TASK_MIN - done, studied = studiedToday(day), need = (done + 1) * TASK_HOUR - studied;
      pill = claimed ? `استلمت ${num(TASK_REWARD)} نجوم اليوم` : left > 0 ? `بقيت ${count(left, TASK)} على ${num(TASK_REWARD)} نجوم` : `تُضاف ${num(TASK_REWARD)} نجوم إلى رصيدك`;
      if (done < n && need > 0) sub = `كل مهمة تحتاج ساعة دراسة اليوم. ادرس ${hm(need)} لتشطب المهمة ${ORD[done] || `رقم ${done + 1}`}.`;
    }
    return html`<section class="nb-sum"><div class="row sb nw"><h2>${title}</h2><span class="nb-dots" aria-label="${done} من ${n}">${d}</span></div><p class="mut">${sub}</p><span class="nb-pill ${claimed ? 'ok' : ''}">${icon('star', 'sm')}${pill}</span></section>`;
  };

  const inputRow = n => html`<li class="nb-row nb-in"><span class="nb-tag ghost n">${num(n + 1)}</span><div class="grow">
      <input id="nt" maxlength="${LEN}" enterkeyhint="done" autocomplete="off" placeholder="اكتب المهمة ${ORD[n] || `رقم ${n + 1}`}" value="${draft}" aria-label="مهمة جديدة">
      <div class="row sb nw nb-hint"><span>مهمة واضحة وقصيرة</span><span id="ncnt" class="n">${draft.length}/${LEN}</span></div></div></li>`;

  const draw = () => {
    if (log) return history();
    const now = mine(), n = now.length, done = now.filter(isDone).length;
    const approved = !!page || claimed || done > 0;
    const writing = !approved || adding || n === 0;
    const old = list.filter(t => t.dayNum < day && t.dayNum >= day - 7 && !isDone(t));
    const had = document.activeElement?.id === 'nt';
    put($('#sum', root), summary(now, done, approved));
    put($('#c', root), html`<div class="stack lg nb">
      <ol class="nb-card">${now.map((t, i) => (approved
        ? html`<li class="nb-row ${isDone(t) ? 'done' : ''}"><span class="nb-tag n">${num(i + 1)}</span><button class="nb-t" data-m="${t.id}">${t.text}</button>
            <button class="nb-ck" data-k="${t.id}" aria-pressed="${isDone(t) ? 'true' : 'false'}" aria-label="${isDone(t) ? 'إرجاع' : 'شطب'} ${t.text}">${icon('check')}</button></li>`
        : html`<li class="nb-row"><span class="nb-tag n">${num(i + 1)}</span><button class="nb-t" data-e="${t.id}">${t.text}</button>
            <button class="ib" data-x="${t.id}" aria-label="حذف ${t.text}">${icon('x', 'sm')}</button></li>`))}
        ${writing && n < TASK_MAX ? inputRow(n) : ''}
        ${writing && n < TASK_MAX ? html`<li class="nb-row nb-more"><button id="more"><span class="nb-tag dash">${icon('plus', 'sm')}</span><b>مهمة أخرى</b><small>حتى ${num(TASK_MAX)}</small></button></li>` : ''}
      </ol>
      ${approved && !writing && n < TASK_MAX ? html`<button class="nb-add" id="add">${icon('plus')}أضف مهمة للدفتر</button>` : ''}
      ${writing && n < TASK_MAX ? html`<section class="stack nb-ideas"><div class="row sb"><h3>مهام جاهزة</h3><button class="btn s" id="shuf">${icon('refresh', 'sm')}غيّرها</button></div>
        <div class="chips">${ideas(day, shift, new Set(now.map(t => t.text)), mySubjects()).map(t => html`<button class="chip" data-i="${t}">${icon('plus', 'sm')}${t}</button>`)}</div></section>` : ''}
      ${writing && old.length ? html`<section class="card stack"><div class="row sb"><h3>لم تكتمل في أيام سابقة</h3><button class="btn s" id="mv">انقلها إلى اليوم</button></div>${old.slice(0, 6).map(t => html`<div class="li"><span class="grow">${t.text}<small>${longDay(t.dayNum)}</small></span></div>`)}</section>` : ''}
      ${approved ? '' : html`<div class="nb-foot"><p><b class="n">${num(Math.min(n, TASK_MIN))} من ${num(TASK_MIN)}</b> · ${n < TASK_MIN ? `اكتب ${count(TASK_MIN - n, MORE)} لتعتمد دفترك` : 'دفترك جاهز للاعتماد'}</p>
        <button class="btn pri big block" id="ok" ${n < TASK_MIN ? 'disabled' : ''}>${icon('check')}اعتماد دفتر اليوم</button><small>صفحة جديدة كل يوم الساعة 12 منتصف الليل</small></div>`}
    </div>`);
    const T = id => list.find(t => t.id === id), inp = $('#nt', root);
    if (inp) {
      inp.oninput = () => { draft = inp.value; $('#ncnt', root).textContent = `${draft.length}/${LEN}`; };
      inp.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); add(inp.value).catch(() => toast('تعذر الحفظ، تحقق من الاتصال.', true)); } };
      if (had || adding) { inp.focus(); inp.setSelectionRange(draft.length, draft.length); }
    }
    $('#more', root)?.addEventListener('click', () => (inp?.value.trim() ? add(inp.value) : inp?.focus()));
    $('#add', root)?.addEventListener('click', () => { adding = true; draw(); });
    $('#shuf', root)?.addEventListener('click', () => { shift++; draw(); });
    $$('[data-i]', root).forEach(b => { b.onclick = () => add(b.dataset.i); });
    $$('[data-x]', root).forEach(b => { b.onclick = () => deleteDoc(ref(b.dataset.x)); });
    $$('[data-e]', root).forEach(b => { b.onclick = () => edit(T(b.dataset.e)); });
    $$('[data-m]', root).forEach(b => {
      b.onclick = async () => {
        const t = T(b.dataset.m), v = await choose(t.text, 'ماذا تريد أن تفعل بهذه المهمة؟', [['k', isDone(t) ? 'إرجاعها غير مشطوبة' : 'شطبها', 'pri'], ['e', 'تعديل النص'], ['x', 'حذفها من الدفتر', 'danger']]);
        if (v === 'k') toggle(t); else if (v === 'e') edit(t); else if (v === 'x') deleteDoc(ref(t.id));
      };
    });
    $$('[data-k]', root).forEach(b => { b.onclick = () => toggle(T(b.dataset.k)); });
    $('#mv', root)?.addEventListener('click', e => busy(e.target, () => Promise.all(old.slice(0, TASK_MAX - n).map(t => updateDoc(ref(t.id), { dayNum: day, state: 'todo' })))));
    $('#ok', root)?.addEventListener('click', e => busy(e.currentTarget, () => setDoc(R.sub(S.uid, 'pages', String(day)), { n, at: serverTimestamp() }), 'اعتمدت دفتر اليوم. اشطب كل مهمة تنجزها.'));
    if (approved && done >= TASK_MIN) claim(done);
  };

  const edit = t => form('تعديل المهمة', [{ k: 'text', label: 'المهمة', max: LEN, val: t.text }], 'حفظ', v => updateDoc(ref(t.id), { text: v.text.replace(/\s+/g, ' ').trim() }));
  const toggle = t => {
    const on2 = !isDone(t), done = mine().filter(isDone).length;
    if (on2 && !canMark(day, done)) {
      toast(`كل مهمة تحتاج ساعة دراسة اليوم. ادرس ${hm((done + 1) * TASK_HOUR - studiedToday(day))} لتشطب المهمة ${ORD[done] || `رقم ${done + 1}`}.`, true);
      return;
    }
    updateDoc(ref(t.id), { state: on2 ? 'done' : 'todo' }).catch(() => toast('تعذر الحفظ، تحقق من الاتصال.', true));
    const u = $('#undo', root);
    clearTimeout(undoT);
    if (!on2) { u.hidden = true; return; }
    const i = mine().findIndex(x => x.id === t.id);
    put(u, html`<span class="nb-tag n">${num(i + 1)}</span><span class="grow">أحسنت! شطبت «${t.text}»</span><button id="ud">تراجع</button>`);
    u.hidden = false;
    $('#ud', u).onclick = () => { clearTimeout(undoT); u.hidden = true; updateDoc(ref(t.id), { state: 'todo' }); };
    undoT = setTimeout(() => { u.hidden = true; }, 5000);
  };
  // المكافأة تُستلم وحدها عند شطب ثلاث مهام بعد ثلاث ساعات دراسة في اليوم (ساعة لكل مهمة)، والقواعد تتحقق من الشرطين
  const claim = done => {
    done = Math.min(done, TASK_MAX, Math.floor(studiedToday(day) / TASK_HOUR));
    if (claimed || claiming || done < TASK_MIN) return;
    claiming = true;
    claimTasks(S.uid, done).then(() => toast(`شطبت ${count(TASK_MIN, TASK)}، فأُضيفت ${num(TASK_REWARD)} نجوم إلى رصيدك.`)).catch(() => {}).finally(() => { claiming = false; });
  };

  const history = () => {
    const days = [...new Set(list.filter(t => t.dayNum < day).map(t => t.dayNum))].sort((a, b) => b - a);
    put($('#sum', root), '');
    put($('#c', root), days.length ? html`<div class="stack lg nb">${days.map(d => {
      const ts = list.filter(t => t.dayNum === d).sort((a, b) => atMs(a) - atMs(b)), dn = ts.filter(isDone).length;
      return html`<section class="nb-card nb-old"><header class="row sb nw"><b>${longDay(d)}</b><span class="tag ${dn === ts.length ? 'k' : ''} n">${num(dn)} من ${num(ts.length)}</span></header>
        <ol>${ts.map((t, i) => html`<li class="nb-row ${isDone(t) ? 'done' : ''}"><span class="nb-tag n">${num(i + 1)}</span><span class="nb-t">${t.text}</span></li>`)}</ol></section>`;
    })}<p class="mut sm nb-note">صفحات آخر 30 يوماً. الصفحات السابقة مغلقة للقراءة فقط.</p></div>`
      : empty('list', 'لا صفحات سابقة بعد', 'كل يوم تكتب فيه دفترك يُحفظ هنا لتراجع ما أنجزته.'));
  };

  off(onSnapshot(query(R.subs(S.uid, 'tasks'), where('dayNum', '>=', day - 30)), s => { list = s.docs.map(d => ({ id: d.id, ...d.data({ serverTimestamps: 'estimate' }) })); draw(); }));
  off(onSnapshot(R.sub(S.uid, 'pages', String(day)), s => { page = s.exists() ? s.data() : null; if (page) adding = false; draw(); }, () => {}));
  off(onSnapshot(R.sub(S.uid, 'daily', day), s => { claimed = s.exists(); draw(); }));
  off(on('me', () => { if (!log) draw(); }));
  off(() => clearTimeout(undoT));
}
