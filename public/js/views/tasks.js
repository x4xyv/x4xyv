import { S, setting, saveSetting, on } from '../store.js';
import { native, P as phone } from '../native.js';
import { today, claimTasks, R } from '../ops.js';
import { SUBJECTS, TASK_MAX, TASK_MIN, TASK_REWARD, TASK_HOUR, dayToDate } from '../econ.js';
import { query, where, onSnapshot, addDoc, updateDoc, deleteDoc, setDoc, serverTimestamp } from '../fb.js';
import { $, $$, html, put, head, icon, busy, toast, count, hm, num, empty, sheet, WD } from '../ui.js';

// دفتر اليوم: مهام تكتبها أو تجلبها من جدول اليوم، تعتمدها، ثم تشطبها بعد ساعة دراسة لكل مهمة.
// كل ثلاث مهام مشطوبة = 10 نجوم. اسحب المهمة يميناً للتعديل أو الحذف، وامسكها قليلاً ثم اسحبها لترتيبها.
// المهام المتكررة في settings.repeat وتُكتب في دفتر أيامها وحدها. الخطوات (sub) والترتيب (ord) اختياريان.
// الحقول kind وplan وcyc اختيارية (2.7)، فالمهام القديمة تظهر كما هي.

const LEN = 50;
const ORD = ['الأولى', 'الثانية', 'الثالثة', 'الرابعة', 'الخامسة', 'السادسة', 'السابعة', 'الثامنة', 'التاسعة', 'العاشرة'];
const TASK = ['مهمة واحدة', 'مهمتان', 'مهام', 'مهمة'];
const MORE = ['مهمة أخرى', 'مهمتين أخريين', 'مهام أخرى', 'مهمة أخرى'];
/** «مهمة شخصية»: ليست مادة دراسية، فلا نوع ولا مدة ولا جلسة لها. */
export const PERSONAL = 'شخصية';
/** نوع الدراسة: المعرّف، الاسم، الأيقونة. */
export const KINDS = [['read', 'دراسة وقراءة', 'book'], ['solve', 'حل أسئلة', 'edit'], ['review', 'مراجعة', 'refresh'], ['memo', 'حفظ', 'bookmark'], ['lecture', 'محاضرة', 'video'], ['hw', 'واجب', 'note']];
export const PLANS = [[3600, 'ساعة'], [7200, 'ساعتان'], [10800, '3 ساعات'], [14400, '4 ساعات'], [18000, '5 ساعات']];
export const CYCS = [['50/10', '50 تركيز · 10 راحة'], ['25/5', '25 تركيز · 5 راحة'], ['0/0', 'تركيز متواصل']];
const PRIO = [[0, 'عادية'], [1, 'مهمة'], [2, 'عاجلة']];
const WEEK = [6, 0, 1, 2, 3, 4, 5], SHORTD = ['أحد', 'اثنين', 'ثلاثاء', 'أربعاء', 'خميس', 'جمعة', 'سبت'];
const SUB_MAX = 8, SUB_LEN = 60, REP_MAX = 10;
const daysText = ds => (ds.length === 7 ? 'كل يوم' : ds.length === 6 && !ds.includes(5) ? 'كل الأيام عدا الجمعة' : WEEK.filter(d => ds.includes(d)).map(d => SHORTD[d]).join('، '));
const kindOf = k => KINDS.find(x => x[0] === k);
const planOf = p => PLANS.find(x => x[0] === p)?.[1];
const TPL = [[s => `حل أسئلة الفصل في ${s}`, 'solve'], [s => `مراجعة محاضرة ${s}`, 'lecture'], [s => `قراءة 20 صفحة من ${s}`, 'read'], [s => `تلخيص درس من ${s}`, 'read'], [s => `إعادة حل أخطائي في ${s}`, 'solve'], [s => `اختبار قصير في ${s}`, 'review']];
const numDay = d => { const t = dayToDate(d); return `${t.getUTCFullYear()}/${String(t.getUTCMonth() + 1).padStart(2, '0')}/${String(t.getUTCDate()).padStart(2, '0')}`; };
const longDay = d => `${WD[dayToDate(d).getUTCDay()]} · ${numDay(d)}`;
const t12 = t => { const [h, m] = t.split(':').map(Number); return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'ص' : 'م'}`; };
const atMs = t => t.at?.toMillis?.() ?? Number.MAX_SAFE_INTEGER;
const isDone = t => t.state === 'done';
const byTop = (a, b) => (b.top ? 1 : 0) - (a.top ? 1 : 0);
const isMine = t => t.subject === PERSONAL;
// كل مهمة تُشطب تحتاج ساعة دراسة في اليوم نفسه: الأولى بعد ساعة، والثانية بعد ساعتين، وهكذا
const studiedToday = day => (S.me?.dayNum === day ? S.me.daySec : 0);
const canMark = (day, done) => studiedToday(day) >= (done + 1) * TASK_HOUR;

/** ثلاث مهام جاهزة من مواد الطالب، تتغير كل يوم. تعيد [النص، المادة، النوع]. */
export function ideas(day, shift, have, subjects) {
  const subs = subjects.length ? subjects.slice(0, 6) : SUBJECTS.slice(0, 6);
  const out = [];
  for (let i = 0; out.length < 3 && i < 40; i++) {
    const k = shift * 3 + i, [f, kind] = TPL[(day + k * 2) % TPL.length], s = subs[(day + k) % subs.length], t = f(s);
    if (!have.has(t) && !out.some(o => o[0] === t)) out.push([t, s, kind]);
  }
  return out;
}
const mySubjects = () => {
  let last = '';
  try { last = JSON.parse(localStorage.getItem('lastSession') || '{}').subject || ''; } catch { /* قيمة تالفة */ }
  return [...new Set([last, ...(setting('subjects') || []), ...SUBJECTS].filter(s => s && s !== PERSONAL && !/نشاط|مراجعة عامة/.test(s)))];
};
// آخر ما اختاره الطالب يصير الافتراضي للمهمة السريعة
const KEY = 'madar.taskDefaults';
const defaults = () => { let v = {}; try { v = JSON.parse(localStorage.getItem(KEY) || '{}'); } catch { /* */ } return { subject: v.subject || mySubjects()[0] || '', kind: kindOf(v.kind) ? v.kind : 'read', plan: planOf(v.plan) ? v.plan : 3600, cyc: CYCS.some(c => c[0] === v.cyc) ? v.cyc : '50/10' }; };
const keepDefaults = v => { try { localStorage.setItem(KEY, JSON.stringify({ subject: v.subject, kind: v.kind, plan: v.plan, cyc: v.cyc })); } catch { /* */ } };
/** سطر التفاصيل تحت المهمة: المادة · النوع · المدة، أو «مهمة شخصية». */
// الوقت المتوقع (2.6): قبل الإنجاز «نحو 25د»، وبعده «توقعت 25د · استغرقت 40د» إن رُبطت بجلسات
const mins = s => `${Math.max(1, Math.round(s / 60))}د`;
const estText = t => (!t.est ? '' : isDone(t) && t.took ? `توقعت ${t.est}د · استغرقت ${mins(t.took)}` : `نحو ${t.est}د`);
const EST = [[15, '15د'], [25, '25د'], [45, '45د'], [60, 'ساعة'], [90, '90د'], [120, 'ساعتان']];
const meta = t => [isMine(t) ? 'مهمة شخصية' : '', ...(isMine(t) ? [] : [t.subject, kindOf(t.kind)?.[1], planOf(t.plan)]), estText(t), t.sub?.length ? `${t.sub.filter(x => x.d).length}/${t.sub.length} خطوات` : ''].filter(Boolean).join(' · ');

/** يفتح المؤقت بمادة المهمة ومدتها وطريقة جلستها. */
export function startTask(t) {
  let last = {};
  try { last = JSON.parse(localStorage.getItem('lastSession') || '{}'); } catch { /* */ }
  const v = { ...last, mode: 'timer' };
  if (t.subject && !isMine(t)) v.subject = t.subject;
  if (planOf(t.plan)) v.plan = t.plan;
  if (t.cyc) v.cyc = t.cyc;
  // المؤقت يربط الجلسة بهذه المهمة، فتُشطب حين تُحفظ الجلسة
  Object.assign(v, { task: t.id, taskText: t.text, kind: t.kind || '', sid: '', pend: false });
  try { localStorage.setItem('lastSession', JSON.stringify(v)); } catch { /* */ }
  location.hash = '#/timer';
}

/** نافذة المهمة: العنوان، والمادة أو «مهمة شخصية»، والنوع، والمدة وطريقة الجلسة، والأولوية. */
function detail(t, onSave) {
  const v = { text: t.text || '', subject: t.subject ?? '', kind: t.kind || '', plan: t.plan || 0, cyc: t.cyc || '', prio: t.prio || 0, days: [...(t.days || [])], sub: (t.sub || []).map(x => ({ ...x })), est: t.est || 0, top: !!t.top };
  let steps = v.sub.length > 0;
  const open = new Set(), subs = [...new Set([v.subject, ...mySubjects()].filter(s => s && s !== PERSONAL))];
  const d = sheet(t.id ? 'تعديل المهمة' : 'مهمة جديدة', html`<form class="tk-f" novalidate><div class="tk-body"></div>
    <button class="btn pri block" id="sv">${icon('check', 'sm')}${t.id ? 'حفظ التعديل' : 'إضافة المهمة'}</button></form>`);
  const few = (key, arr, on) => { if (open.has(key) || arr.length <= 4) return arr; const top = arr.slice(0, 3), sel = arr.filter(x => on(x) && !top.includes(x)); return [...top.slice(0, 3 - sel.length), ...sel]; };
  const all = (key, n) => (n > 4 ? html`<button type="button" class="tk-all" data-all="${key}">${open.has(key) ? 'أقل' : `الكل (${n})`}</button>` : '');
  const draw = () => {
    const me = v.subject === PERSONAL;
    put($('.tk-body', d), html`<label class="mk-f"><span>عنوان المهمة</span><input id="tt" maxlength="${LEN}" value="${v.text}" placeholder="مثال: حل أسئلة الفصل الثالث" enterkeyhint="done" autocomplete="off"></label>
      <div class="tk-grp"><span class="tk-lb">المادة</span><div class="chips tk-ch">
        <button type="button" class="chip tk-me" data-s="${PERSONAL}" aria-pressed="${me}">${icon('user', 'sm')}مهمة شخصية</button>
        ${few('s', subs, s => s === v.subject).map(s => html`<button type="button" class="chip" data-s="${s}" aria-pressed="${s === v.subject}">${s}</button>`)}${all('s', subs.length)}</div></div>
      ${me ? '' : html`<div class="tk-grp"><span class="tk-lb">نوع الدراسة</span><div class="chips tk-ch">${few('k', KINDS, k => k[0] === v.kind).map(([k, n, ic]) => html`<button type="button" class="chip" data-k="${k}" aria-pressed="${k === v.kind}">${icon(ic, 'sm')}${n}</button>`)}${all('k', KINDS.length)}</div></div>
      <div class="mk-grid"><label class="mk-f"><span>مدة الجلسة</span><select id="pl"><option value="0">دون تحديد</option>${PLANS.map(([p, n]) => html`<option value="${p}" ${p === v.plan ? 'selected' : ''}>${n}</option>`)}</select></label>
        <label class="mk-f"><span>طريقة الجلسة</span><select id="cy"><option value="">كما في المؤقت</option>${CYCS.map(([c, n]) => html`<option value="${c}" ${c === v.cyc ? 'selected' : ''}>${n}</option>`)}</select></label></div>`}
      <div class="tk-grp"><span class="tk-lb">الأولوية</span><div class="seg tk-seg">${PRIO.map(([p, n]) => html`<button type="button" data-p="${p}" aria-selected="${p === v.prio}" class="${p ? `pr${p}` : ''}">${p ? icon('flag', 'sm') : ''}${n}</button>`)}</div></div>
      <div class="tk-grp"><span class="tk-lb">الوقت المتوقع <i>(اختياري)</i></span><div class="chips tk-ch">${few('e', EST, e => e[0] === v.est).map(([m, n]) => html`<button type="button" class="chip" data-e="${m}" aria-pressed="${m === v.est}">${n}</button>`)}${all('e', EST.length)}</div></div>
      <label class="tk-tg"><span class="grow"><b>الأهم اليوم</b><small>مهمة واحدة في اليوم تظهر أولاً، وتقترحها الرئيسية قبل غيرها.</small></span><input type="checkbox" role="switch" id="tk-top" ${v.top ? 'checked' : ''}></label>
      <div class="tk-grp"><span class="tk-lb">${icon('refresh', 'sm')}تتكرر في <i>${v.days.length ? daysText(v.days) : 'لا تتكرر'}</i></span><div class="tk-wk">${WEEK.map(w => html`<button type="button" data-w="${w}" aria-pressed="${v.days.includes(w)}" aria-label="${WD[w]}">${SHORTD[w]}</button>`)}</div></div>
      ${steps ? html`<div class="tk-grp"><span class="tk-lb">خطوات المهمة <i>(اختياري)</i></span><ol class="tk-stl">${v.sub.map((x, i) => html`<li><span class="n">${i + 1}</span><span class="grow">${x.t}</span><button type="button" class="ib" data-sx="${i}" aria-label="حذف الخطوة">${icon('x', 'sm')}</button></li>`)}</ol>
        ${v.sub.length < SUB_MAX ? html`<div class="tk-sta"><input id="stp" maxlength="${SUB_LEN}" placeholder="خطوة ${v.sub.length + 1}، مثل: الدرس الأول" enterkeyhint="enter" autocomplete="off"><button type="button" class="tk-plus" id="sta">${icon('plus', 'sm')}</button></div>` : ''}</div>`
        : html`<button type="button" class="tk-plus tk-stb" id="stb">${icon('plus', 'sm')}قسّمها إلى خطوات (اختياري)</button>`}`);
    const tt = $('#tt', d);
    tt.oninput = () => { v.text = tt.value; };
    $$('[data-s]', d).forEach(b => { b.onclick = () => { v.subject = v.subject === b.dataset.s ? '' : b.dataset.s; draw(); }; });
    $$('[data-k]', d).forEach(b => { b.onclick = () => { v.kind = v.kind === b.dataset.k ? '' : b.dataset.k; draw(); }; });
    $$('[data-p]', d).forEach(b => { b.onclick = () => { v.prio = Number(b.dataset.p); draw(); }; });
    $$('[data-e]', d).forEach(b => { b.onclick = () => { const m = Number(b.dataset.e); v.est = v.est === m ? 0 : m; draw(); }; });
    $('#tk-top', d).onchange = e => { v.top = e.target.checked; };
    $$('[data-all]', d).forEach(b => { b.onclick = () => { const k = b.dataset.all; open.has(k) ? open.delete(k) : open.add(k); draw(); }; });
    $('#pl', d)?.addEventListener('change', e => { v.plan = Number(e.target.value); });
    $('#cy', d)?.addEventListener('change', e => { v.cyc = e.target.value; });
    $$('[data-w]', d).forEach(b => { b.onclick = () => { const w = Number(b.dataset.w); v.days = v.days.includes(w) ? v.days.filter(x => x !== w) : [...v.days, w]; draw(); }; });
    $('#stb', d)?.addEventListener('click', () => { steps = true; draw(); $('#stp', d)?.focus(); });
    $$('[data-sx]', d).forEach(b => { b.onclick = () => { v.sub.splice(Number(b.dataset.sx), 1); draw(); }; });
    const stp = $('#stp', d), addStep = () => {
      const x = stp.value.replace(/\s+/g, ' ').trim().slice(0, SUB_LEN);
      if (!x || v.sub.length >= SUB_MAX) return;
      v.sub.push({ t: x, d: false }); draw(); $('#stp', d)?.focus();
    };
    if (stp) { stp.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); addStep(); } }; $('#sta', d).onclick = addStep; }
  };
  draw();
  if (!v.text) setTimeout(() => $('#tt', d)?.focus(), 60);
  $('form', d).onsubmit = async e => {
    e.preventDefault();
    v.text = v.text.replace(/\s+/g, ' ').trim().slice(0, LEN);
    if (!v.text) { toast('اكتب عنوان المهمة.', true); $('#tt', d).focus(); return; }
    if (v.subject === PERSONAL) Object.assign(v, { kind: '', plan: 0, cyc: '' });
    const left = $('#stp', d)?.value.trim(); if (left && v.sub.length < SUB_MAX) v.sub.push({ t: left.slice(0, SUB_LEN), d: false });
    const r = await busy($('#sv', d), () => onSave(v));
    if (r !== undefined && r !== false) d.close();
  };
  return d;
}

/** إيماءات المهمة: السحب يميناً يكشف التعديل والحذف، والضغط المطوّل ثم السحب للأعلى أو الأسفل يرتّبها.
 * onOpen(li): فُتحت مهمة، onMove(من، إلى): رُتبت. */
const OPEN_X = 104, HOLD_MS = 380;
function gestures(box, onOpen, onMove) {
  const lis = $$('.tk-li', box);
  lis.forEach((li, idx) => {
    const row = $('.tk-row', li);
    let x0 = 0, y0 = 0, base = 0, dx = 0, mode = '', id = null, hold = 0, rects = [], to = idx;
    const set = (x, anim) => { row.style.transition = anim ? '' : 'none'; row.style.transform = x ? `translateX(${x}px)` : ''; li.classList.toggle('open', x > 0); };
    li.close = () => set(0, true);
    const drag = () => {
      mode = 'drag'; to = idx; rects = lis.map(x => x.getBoundingClientRect());
      li.classList.add('drag'); box.classList.add('dragging'); navigator.vibrate?.(12);
      try { row.setPointerCapture(id); } catch { /* */ }
    };
    row.addEventListener('pointerdown', e => {
      if (e.button || e.target.closest('button:not(.nb-t)')) return;
      x0 = e.clientX; y0 = e.clientY; base = li.classList.contains('open') ? OPEN_X : 0; dx = 0; mode = ''; id = e.pointerId;
      clearTimeout(hold); if (!base && lis.length > 1) hold = setTimeout(drag, HOLD_MS);
    });
    row.addEventListener('pointermove', e => {
      if (e.pointerId !== id) return;
      const mx = e.clientX - x0, my = e.clientY - y0;
      if (mode === 'drag') {
        const r = rects[idx], c = r.top + r.height / 2 + my;
        li.style.transform = `translateY(${my}px)`;
        to = idx;
        lis.forEach((o, k) => {
          if (k === idx) return;
          const m = rects[k].top + rects[k].height / 2, up = k > idx && c > m, down = k < idx && c < m;
          o.style.transform = up ? `translateY(${-r.height}px)` : down ? `translateY(${r.height}px)` : '';
          if (up) to = Math.max(to, k); if (down) to = Math.min(to, k);
        });
        return;
      }
      if (!mode && (Math.abs(mx) > 8 || Math.abs(my) > 8)) clearTimeout(hold);
      if (!mode && Math.abs(mx) > 8 && Math.abs(mx) > Math.abs(my) * 1.3) { mode = 'swipe'; row.setPointerCapture(id); }
      if (mode === 'swipe') { dx = mx; set(Math.max(0, Math.min(OPEN_X + 24, base + dx))); }
    });
    // أثناء الترتيب لا تتحرك الصفحة مع الإصبع
    row.addEventListener('touchmove', e => { if (mode === 'drag') e.preventDefault(); }, { passive: false });
    row.addEventListener('contextmenu', e => e.preventDefault());
    const end = e => {
      if (e.pointerId !== id) return;
      id = null; clearTimeout(hold);
      if (mode === 'drag') {
        lis.forEach(o => { o.style.transform = ''; }); li.classList.remove('drag'); box.classList.remove('dragging');
        if (to !== idx) onMove(idx, to);
      } else if (mode === 'swipe') {
        const open = base + dx > OPEN_X / 2;
        set(open ? OPEN_X : 0, true);
        if (open) onOpen(li);
      } else { if (base) set(0, true); return; }
      row.dataset.moved = '1'; setTimeout(() => { delete row.dataset.moved; }, 0);
      mode = '';
    };
    row.addEventListener('pointerup', end); row.addEventListener('pointercancel', end);
    row.addEventListener('click', e => { if (row.dataset.moved) { e.stopPropagation(); e.preventDefault(); } }, true);
    // بلوحة المفاتيح: الوصول إلى الزرين يفتح المهمة
    $$('.tk-sw button', li).forEach(b => { b.addEventListener('focus', () => { set(OPEN_X, true); onOpen(li); }); });
  });
}

export default async function (root, [tab = ''], { off }) {
  const day = today(), log = tab === 'log', wd = dayToDate(day).getUTCDay();
  let list = [], loaded = false, page = null, got = 0, claiming = false, adding = false, draft = '', undoT, allDays = false, sched = [];
  const opened = new Set(), stepsOpen = new Set(), made = new Set();
  const ref = id => R.sub(S.uid, 'tasks', id);
  // الترتيب: ما رتّبه الطالب بالسحب أولاً (ord)، ثم الأقدم إضافة
  const mine = () => list.filter(t => t.dayNum === day).sort((a, b) => byTop(a, b) || (a.ord ?? 99) - (b.ord ?? 99) || atMs(a) - atMs(b));
  const oneTop = id => Promise.all(mine().filter(t => t.top && t.id !== id).map(t => updateDoc(ref(t.id), { top: false })));
  const reps = () => (Array.isArray(setting('repeat')) ? setting('repeat') : []);
  const skipKey = `madar.repSkip.${day}`;
  const skipped = () => { try { return JSON.parse(localStorage.getItem(skipKey) || '[]'); } catch { return []; } };
  const skip = id => { try { localStorage.setItem(skipKey, JSON.stringify([...new Set([...skipped(), id])])); } catch { /* */ } };
  const fail = () => toast('تعذر الحفظ، تحقق من الاتصال.', true);
  /** إضافة مهمة. o: المادة والنوع والمدة، وإن غابت فالافتراضي. يعيد false إن لم تُضف. */
  const add = async (text, o = defaults(), quiet = false) => {
    text = text.replace(/\s+/g, ' ').trim().slice(0, LEN);
    if (!text) return false;
    if (mine().length >= TASK_MAX) { if (!quiet) toast(`الحد ${TASK_MAX} مهمة في اليوم.`, true); return false; }
    if (mine().some(t => t.text === text)) { if (!quiet) toast('هذه المهمة في دفترك.', true); return false; }
    draft = '';
    const doc = { text, subject: o.subject || '', prio: o.prio || 0, state: 'todo', dayNum: day, note: '', at: serverTimestamp() };
    if (o.rep) doc.rep = o.rep;
    if (o.est) doc.est = o.est;
    if (o.top) doc.top = true;
    const sub = (o.sub || []).filter(x => x.t).slice(0, SUB_MAX).map(x => ({ t: x.t, d: !!x.d }));
    if (sub.length) doc.sub = sub;
    if (o.subject !== PERSONAL) {
      if (kindOf(o.kind)) doc.kind = o.kind;
      if (planOf(o.plan)) doc.plan = o.plan;
      if (CYCS.some(c => c[0] === o.cyc)) doc.cyc = o.cyc;
    }
    const nr = await addDoc(R.subs(S.uid, 'tasks'), doc);
    if (doc.top) await oneTop(nr.id);
    return true;
  };
  // ---- المهام المتكررة: قاعدة في الإعدادات، ونسخة منها في دفتر كل يوم من أيامها ----
  const ruleOf = t => (t?.rep ? reps().find(r => r.id === t.rep) : null);
  const saveRule = async (id, v) => {
    const rest = reps().filter(r => r.id !== id);
    if (!v.days.length) return id ? saveSetting({ repeat: rest }) : null;
    if (!id && rest.length >= REP_MAX) { toast(`الحد ${REP_MAX} مهام متكررة. احذف واحدة من الإعدادات.`, true); return null; }
    const r = { id: id || Math.random().toString(36).slice(2, 10), text: v.text, subject: v.subject, kind: v.kind || '', plan: v.plan || 0, cyc: v.cyc || '', prio: v.prio, days: WEEK.filter(d => v.days.includes(d)) };
    await saveSetting({ repeat: [...rest, r] });
    return r.id;
  };
  /** يكتب في دفتر اليوم ما يتكرر فيه ولم يُكتب بعد (ولم يحذفه الطالب اليوم). */
  const repeatToday = async () => {
    if (!loaded || !S.priv) return;
    const now = mine(), sk = skipped();
    for (const r of reps()) {
      if (!r.days?.includes(wd) || made.has(r.id) || sk.includes(r.id) || now.some(t => t.rep === r.id)) continue;
      made.add(r.id);
      await add(r.text, { ...r, rep: r.id }, true).catch(() => made.delete(r.id));
    }
  };
  const save = async (t, v) => {
    const r = ruleOf(t), id = t.rep && (r || v.days.length) ? await saveRule(t.rep, v) : v.days.length ? await saveRule('', v) : null;
    const patch = { text: v.text, subject: v.subject, prio: v.prio, kind: kindOf(v.kind) ? v.kind : '', plan: planOf(v.plan) ? v.plan : 0, cyc: v.cyc || '', sub: v.sub.slice(0, SUB_MAX), rep: id || '', est: v.est || 0, top: !!v.top };
    await updateDoc(ref(t.id), patch);
    if (v.top) await oneTop(t.id);
  };
  const newTask = (text = '') => detail({ text, ...defaults() }, async v => {
    keepDefaults(v);
    if (!v.days.length) return add(v.text, v);
    const id = await saveRule('', v);
    if (!id) return false;
    made.add(id);
    if (v.days.includes(wd)) return add(v.text, { ...v, rep: id });
    toast(`ستظهر في دفترك كل ${daysText(v.days)}.`);
    return true;
  });
  /** الترتيب بالسحب: يُحفظ رقم كل مهمة في ord. */
  const move = (from, to) => {
    const arr = mine(), [t] = arr.splice(from, 1);
    arr.splice(to, 0, t);
    arr.forEach((x, i) => { if (x.ord !== i) { x.ord = i; updateDoc(ref(x.id), { ord: i }).catch(fail); } });
    draw();
  };
  /** خطوة داخل المهمة: تُشطب بلمسة دون شرط الساعة. */
  const step = (t, i) => {
    const sub = t.sub.map((x, k) => (k === i ? { ...x, d: !x.d } : x));
    t.sub = sub; draw();
    updateDoc(ref(t.id), { sub }).catch(fail);
  };

  /** حصص اليوم من الجدول، كل حصة مهمة بمادتها ووقتها ومدتها. */
  const today2 = () => sched.filter(x => x.d === wd).sort((a, b) => a.s.localeCompare(b.s));
  const schText = x => `${x.subj} (${t12(x.s)})`;
  const fromSchedule = async () => {
    const list2 = today2();
    if (!list2.length) return toast(`لا حصص يوم ${WD[wd]} في جدولك.`, true);
    const df = defaults();
    let n = 0;
    for (const x of list2) {
      const [h1, m1] = x.s.split(':').map(Number), [h2, m2] = x.e.split(':').map(Number), mins = h2 * 60 + m2 - h1 * 60 - m1;
      const ok = await add(schText(x), { subject: x.subj, kind: x.teacher ? 'lecture' : 'read', plan: Math.min(4, Math.max(1, Math.round(mins / 60))) * 3600, cyc: df.cyc }, true);
      if (ok) n++;
    }
    toast(n ? `أُضيفت ${count(n, TASK)} من جدول ${WD[wd]}.` : 'حصص جدول اليوم في دفترك من قبل.', !n);
  };

  put(root, html`<div class="tkp">${head('دفتر اليوم', longDay(day), html`<button class="ib tk-cfgb" id="cfg" aria-label="إعدادات الدفتر">${icon('gear')}</button>`)}<div id="sum"></div>
    <div class="nb-tabs" role="tablist"><a href="#/tasks" ${log ? '' : 'aria-current="page"'}>اليوم</a><a href="#/tasks/log" ${log ? 'aria-current="page"' : ''}>السجل</a></div>
    <div id="c"></div><div id="undo" class="nb-undo" hidden></div></div>`);

  /** سطر المكافأة: كل ثلاث مهام مشطوبة = 10 نجوم. */
  const reward = done => {
    const left = TASK_MIN - (done % TASK_MIN);
    return html`<p class="tk-rw">${icon('star', 'sm')}<span>بقيت ${count(left, TASK)} على ${num(TASK_REWARD)} نجوم${got ? html` <i>· جمعت ${num(got * TASK_REWARD)} ${got * TASK_REWARD <= 10 ? 'نجوم' : 'نجمة'} اليوم</i>` : ''}</span></p>`;
  };

  /** سطر الكتابة: النص، وتحته المادة والنوع والمدة الافتراضية (تُفتح تفاصيلها بالضغط). */
  const inputRow = n => {
    const df = defaults();
    return html`<li class="nb-row nb-in"><span class="tk-n ghost n">${num(n + 1)}</span><div class="grow">
      <input id="nt" maxlength="${LEN}" enterkeyhint="done" autocomplete="off" placeholder="اكتب المهمة ${ORD[n] || `رقم ${n + 1}`}" value="${draft}" aria-label="مهمة جديدة">
      <div class="row sb nw nb-hint"><button class="tk-def" id="def" aria-label="تفاصيل المهمة: ${meta(df) || 'دون مادة'}"><i class="tk-dot"></i><span>${meta(df) || 'اختر المادة والمدة'}</span>${icon('sliders', 'sm')}</button><span id="ncnt" class="n">${draft.length}/${LEN}</span></div></div></li>`;
  };
  const row = (t, i, approved) => {
    const m = meta(t), done = isDone(t), pr = t.prio ? html`<span class="tk-pr pr${t.prio}" title="${PRIO[t.prio][1]}">${icon('flag', 'sm')}</span>` : '';
    const st = t.sub?.length ? stepsOpen.has(t.id) : false, rp = t.rep ? html`<span class="tk-rp" title="تتكرر">${icon('refresh', 'sm')}</span>` : '';
    return html`<li class="tk-li"><div class="tk-sw"><button data-ed="${t.id}" aria-label="تعديل ${t.text}">${icon('edit')}</button><button class="rm" data-rm="${t.id}" aria-label="حذف ${t.text}">${icon('trash')}</button></div>
      <div class="nb-row tk-row ${done ? 'done' : ''} ${t.top ? 'top' : ''}"><span class="tk-n n ${done ? 'ok' : ''} ${t.prio === 2 ? 'hot' : ''}">${num(i + 1)}</span>
        ${t.sub?.length ? html`<button class="nb-t" data-st="${t.id}" aria-expanded="${st}">${t.top ? html`<b class="tk-top">الأهم</b>` : ''}${pr}<span class="tk-x">${t.text}</span>${rp}<small class="tk-m">${m} ${icon('down', 'sm')}</small></button>`
          : html`<div class="nb-t">${t.top ? html`<b class="tk-top">الأهم</b>` : ''}${pr}<span class="tk-x">${t.text}</span>${rp}${m ? html`<small class="tk-m">${m}</small>` : ''}</div>`}
        ${approved && !done && !isMine(t) ? html`<button class="tk-go" data-go="${t.id}" aria-label="ابدأ جلسة: ${t.text}" title="ابدأ جلسة">${icon('play', 'sm')}</button>` : ''}
        ${approved ? html`<button class="nb-ck" data-k="${t.id}" aria-pressed="${done ? 'true' : 'false'}" aria-label="${done ? 'إرجاع' : 'شطب'} ${t.text}">${icon('check')}</button>` : ''}
        ${st ? html`<ol class="tk-steps">${t.sub.map((x, k) => html`<li><button class="${x.d ? 'on' : ''}" data-sp="${t.id}" data-si="${k}" aria-pressed="${x.d}"><i>${icon('check', 'sm')}</i><span>${x.t}</span></button></li>`)}</ol>` : ''}</div></li>`;
  };

  const draw = () => {
    if (log) return history();
    const now = mine(), n = now.length, done = now.filter(isDone).length;
    const approved = !!page || got > 0 || done > 0;
    const writing = !approved || adding || n === 0;
    const old = list.filter(t => t.dayNum < day && t.dayNum >= day - 7 && !isDone(t));
    const had = document.activeElement?.id === 'nt';
    const ids = ideas(day, 0, new Set(now.map(t => t.text)), mySubjects()), all2 = today2(), sc = all2.filter(x => !now.some(t => t.text === schText(x))).length;
    // ملخص أمس: اختياري من إعدادات الدفتر، ويختفي بعد النقل أو الإخفاء
    const yts = list.filter(t => t.dayNum === day - 1), ydone = yts.filter(isDone).length, yleft = yts.filter(t => !isDone(t));
    let seen = ''; try { seen = localStorage.getItem('madar.ysum'); } catch { /* */ }
    const ysum = setting('daySum') && yts.length && seen !== String(day);
    let carry = ''; try { carry = localStorage.getItem('madar.carry') || ''; } catch { /* */ }
    planSummary(n, done);
    put($('#sum', root), reward(done));
    put($('#c', root), html`<div class="nb tk-c">
      <ol class="nb-card tk-list">${now.map((t, i) => row(t, i, approved))}${writing && n < TASK_MAX ? inputRow(n) : ''}</ol>
      ${n < TASK_MAX ? html`<div class="tk-bar2">${approved && !writing ? html`<button class="tk-plus" id="add">${icon('plus', 'sm')}مهمة</button>` : ''}
        ${sc || !all2.length ? html`<button class="tk-plus" id="sch">${icon('cal', 'sm')}من الجدول${sc ? html` <small class="n">(${num(sc)})</small>` : ''}</button>` : ''}</div>` : ''}
      ${writing && n < TASK_MAX && ids.length ? html`<div class="tk-ideas"><span>جاهزة</span>${ids.map(([t, s, k]) => html`<button class="chip" data-i="${t}" data-is="${s}" data-ik="${k}">${icon('plus', 'sm')}${t}</button>`)}</div>` : ''}
      ${ysum ? html`<div class="tk-ys"><span class="grow"><b>ملخص أمس</b> أنجزت ${num(ydone)} من ${num(yts.length)}${yleft.length ? ` · بقي ${count(yleft.length, TASK)}` : ' · أحسنت!'}</span>
        ${yleft.length ? html`<button class="tk-plus" id="ymv">انقلها إلى اليوم</button><button class="tk-plus" id="ymp">اختر</button>` : ''}<button class="ib" id="ysx" aria-label="إخفاء الملخص">${icon('x', 'sm')}</button></div>` : ''}
      ${old.length && !ysum && carry !== String(day) ? html`<div class="tk-old"><span class="grow">${count(old.length, TASK)} لم تكتمل في الأيام السابقة. انقلها لليوم؟</span><button class="tk-plus" id="mv">الكل</button><button class="tk-plus" id="mvp">اختر</button><button class="ib" id="mvx" aria-label="ليس الآن">${icon('x', 'sm')}</button></div>` : ''}
      ${n && !writing ? html`<p class="tk-tip">${icon('back', 'sm')}اسحب المهمة يميناً لتعديلها أو حذفها</p>` : ''}
      ${approved ? '' : html`<div class="nb-foot tk-foot"><button class="btn pri block" id="ok" ${n < TASK_MIN ? 'disabled' : ''}>${icon('check', 'sm')}${n < TASK_MIN ? `اكتب ${count(TASK_MIN - n, MORE)} لتعتمد دفترك` : 'اعتماد دفتر اليوم'}</button></div>`}
    </div>`);
    const T = id => list.find(t => t.id === id), inp = $('#nt', root);
    if (inp) {
      inp.oninput = () => { draft = inp.value; $('#ncnt', root).textContent = `${draft.length}/${LEN}`; };
      inp.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); add(inp.value).catch(fail); } };
      if (had || adding) { inp.focus(); inp.setSelectionRange(draft.length, draft.length); }
    }
    $('#def', root)?.addEventListener('click', () => newTask(inp?.value || ''));
    $('#add', root)?.addEventListener('click', () => { adding = true; draw(); });
    $('#sch', root)?.addEventListener('click', e => busy(e.currentTarget, fromSchedule));
    $$('[data-i]', root).forEach(b => { b.onclick = () => add(b.dataset.i, { ...defaults(), subject: b.dataset.is, kind: b.dataset.ik }).catch(fail); });
    $$('[data-ed]', root).forEach(b => { b.onclick = () => { b.closest('.tk-li').close?.(); edit(T(b.dataset.ed)); }; });
    $$('[data-rm]', root).forEach(b => { b.onclick = () => remove(T(b.dataset.rm)); });
    $$('[data-go]', root).forEach(b => { b.onclick = () => startTask(T(b.dataset.go)); });
    $$('[data-st]', root).forEach(b => { b.onclick = () => { const id = b.dataset.st; stepsOpen.has(id) ? stepsOpen.delete(id) : stepsOpen.add(id); draw(); }; });
    $$('[data-sp]', root).forEach(b => { b.onclick = () => step(T(b.dataset.sp), Number(b.dataset.si)); });
    const seenNow = () => { try { localStorage.setItem('madar.ysum', String(day)); } catch { /* */ } };
    $('#ysx', root)?.addEventListener('click', () => { seenNow(); draw(); });
    $('#ymv', root)?.addEventListener('click', e => busy(e.currentTarget, async () => { await Promise.all(yleft.slice(0, TASK_MAX - n).map(t => updateDoc(ref(t.id), { dayNum: day, state: 'todo' }))); seenNow(); }));
    $$('[data-k]', root).forEach(b => { b.onclick = () => toggle(T(b.dataset.k)); });
    gestures($('.tk-list', root), li => $$('.tk-li.open', root).forEach(x => { if (x !== li) x.close(); }), move);
    $('#mv', root)?.addEventListener('click', e => busy(e.currentTarget, () => Promise.all(old.slice(0, TASK_MAX - n).map(t => updateDoc(ref(t.id), { dayNum: day, state: 'todo', top: false })))));
    $('#mvp', root)?.addEventListener('click', () => pickMove(old));
    $('#ymp', root)?.addEventListener('click', () => pickMove(yleft, seenNow));
    $('#mvx', root)?.addEventListener('click', () => { try { localStorage.setItem('madar.carry', String(day)); } catch { /* */ } draw(); });
    $('#ok', root)?.addEventListener('click', e => busy(e.currentTarget, () => setDoc(R.sub(S.uid, 'pages', String(day)), { n, at: serverTimestamp() }), 'اعتمدت دفتر اليوم. اشطب كل مهمة تنجزها.'));
    if (approved) claim(done);
  };

  const edit = t => detail({ ...t, days: ruleOf(t)?.days || [] }, v => save(t, v));
  /** نقل بعض مهام الأيام السابقة إلى اليوم */
  const pickMove = (items, done) => {
    const sel = new Set(items.map(t => t.id));
    const d = sheet('انقلها لليوم؟', html`<div class="stack"><p class="mut sm">اختر ما تريد إكماله اليوم، والباقي يبقى في يومه.</p>
      <div class="card tk-pick">${items.map(t => html`<label class="chk"><input type="checkbox" data-pm="${t.id}" checked><span>${t.text} <small class="mut">· ${longDay(t.dayNum)}</small></span></label>`)}</div>
      <div class="row end"><button class="btn" data-close>إلغاء</button><button class="btn pri" id="pmv">نقل المختارة</button></div></div>`);
    $$('[data-pm]', d).forEach(c => { c.onchange = () => { if (c.checked) sel.add(c.dataset.pm); else sel.delete(c.dataset.pm); }; });
    $('#pmv', d).onclick = e => busy(e.currentTarget, async () => {
      const room = TASK_MAX - mine().length, go = items.filter(t => sel.has(t.id));
      if (!go.length) { d.close(); return; }
      if (go.length > room) toast(`يتسع دفتر اليوم لـ ${room} فقط.`, true);
      await Promise.all(go.slice(0, room).map(t => updateDoc(ref(t.id), { dayNum: day, state: 'todo', top: false })));
      done?.(); d.close();
    });
  };

  // ---- ملخص نهاية اليوم (اختياري): إشعار 9:30 مساءً على الهاتف ----
  let lastSum = '';
  const planSummary = (n, done) => {
    const L = native && phone.LocalNotifications;
    if (!L) return;
    const at = new Date(); at.setHours(21, 30, 0, 0);
    const want = !!setting('daySum') && at > Date.now();
    const body = !n ? 'دفترك فارغ اليوم. اكتب مهام الغد من الآن.' : done === n ? `أنجزت كل مهامك اليوم (${n}). أحسنت!` : `أنجزت ${done} من ${n}. انقل الباقي إلى الغد بلمسة.`;
    const key = want ? body : 'off';
    if (key === lastSum) return;
    lastSum = key;
    L.cancel({ notifications: [{ id: 7301 }] }).catch(() => {})
      .then(() => want && L.schedule({ notifications: [{ id: 7301, title: 'ملخص يومك', body, extra: { url: '/#/tasks' }, schedule: { at, allowWhileIdle: true } }] }))
      .catch(() => {});
  };
  const settings = () => {
    const d = sheet('إعدادات الدفتر', html`<div class="tk-cfg"></div>`);
    const draw2 = () => {
      put($('.tk-cfg', d), html`<label class="tk-tg"><span class="grow"><b>ملخص نهاية اليوم</b><small>إشعار 9:30 مساءً بما أنجزته، وملخص أمس صباحاً مع نقل ما لم يكتمل.</small></span><input type="checkbox" role="switch" id="ds" ${setting('daySum') ? 'checked' : ''}></label>
        <div class="tk-grp"><span class="tk-lb">${icon('refresh', 'sm')}المهام المتكررة</span>${reps().length ? html`<ul class="tk-rl">${reps().map(r => html`<li><span class="grow"><b>${r.text}</b><small>${daysText(r.days)}</small></span><button class="ib" data-rr="${r.id}" aria-label="إيقاف تكرار ${r.text}">${icon('trash', 'sm')}</button></li>`)}</ul>`
          : html`<p class="mut sm">لا مهام متكررة بعد. اختر أيامها عند إضافة المهمة.</p>`}</div>`);
      $('#ds', d).onchange = async e => {
        const v = e.target.checked;
        await saveSetting({ daySum: v }).catch(fail);
        if (v && native) phone.LocalNotifications?.requestPermissions?.().catch(() => {});
        draw();
      };
      $$('[data-rr]', d).forEach(b => { b.onclick = async () => { await saveSetting({ repeat: reps().filter(r => r.id !== b.dataset.rr) }).catch(fail); toast('أُوقف التكرار. مهمة اليوم تبقى في دفترك.'); draw2(); }; });
    };
    draw2();
  };
  $('#cfg', root).onclick = settings;
  const undo = (text, fn) => {
    const u = $('#undo', root);
    clearTimeout(undoT);
    put(u, html`<span class="grow">${text}</span><button id="ud">تراجع</button>`);
    u.hidden = false;
    $('#ud', u).onclick = () => { clearTimeout(undoT); u.hidden = true; fn(); };
    undoT = setTimeout(() => { u.hidden = true; }, 5000);
  };
  /** الحذف فوري، ويبقى «تراجع» خمس ثوان يعيد المهمة كما كانت. */
  const remove = t => {
    const { id, ...data } = t;
    if (t.rep) skip(t.rep);
    deleteDoc(ref(id)).catch(fail);
    undo(`حُذفت «${t.text}»`, () => setDoc(ref(id), data).catch(fail));
  };
  const toggle = t => {
    const on2 = !isDone(t), done = mine().filter(isDone).length;
    if (on2 && !canMark(day, done)) {
      toast(`كل مهمة تحتاج ساعة دراسة اليوم. ادرس ${hm((done + 1) * TASK_HOUR - studiedToday(day))} لتشطب المهمة ${ORD[done] || `رقم ${done + 1}`}.`, true);
      return;
    }
    updateDoc(ref(t.id), { state: on2 ? 'done' : 'todo' }).catch(fail);
    if (!on2) { $('#undo', root).hidden = true; return; }
    undo(`أحسنت! شطبت «${t.text}»`, () => updateDoc(ref(t.id), { state: 'todo' }));
  };
  // كل ثلاث مهام مشطوبة بعد ثلاث ساعات دراسة (ساعة لكل مهمة) = 10 نجوم، تُستلم وحدها واحدة بعد أخرى
  const claim = done => {
    const n = Math.min(done, TASK_MAX, Math.floor(studiedToday(day) / TASK_HOUR));
    if (claiming || Math.floor(n / TASK_MIN) <= got) return;
    claiming = true;
    claimTasks(S.uid, n).then(() => toast(`أنهيت ${count(TASK_MIN, TASK)}، فأُضيفت ${num(TASK_REWARD)} نجوم إلى رصيدك.`)).catch(() => {}).finally(() => { claiming = false; });
  };

  // ---- السجل: كل يوم سطر واحد، والسهم يفتح مهامه ----
  const history = () => {
    const past = list.filter(t => t.dayNum < day), dn = past.filter(isDone).length;
    const days = [...new Set(past.map(t => t.dayNum))].sort((a, b) => b - a), vis = allDays ? days : days.slice(0, 7);
    put($('#sum', root), '');
    put($('#c', root), days.length ? html`<div class="nb tk-c">
      <div class="tk-nums tk-lognums"><span>المهام<b class="n">${num(past.length)}</b></span><span>المشطوبة<b class="n">${num(dn)}</b></span><span>الالتزام<b class="n">${num(past.length ? Math.round(dn / past.length * 100) : 0)}%</b></span></div>
      <div class="nb-card tk-days">${vis.map(d => {
        const ts = list.filter(t => t.dayNum === d).sort((a, b) => atMs(a) - atMs(b)), k = ts.filter(isDone).length, on2 = opened.has(d);
        return html`<section class="tk-day ${on2 ? 'open' : ''}"><button class="tk-dh" data-d="${d}" aria-expanded="${on2}"><b>${longDay(d)}</b><span class="tag ${k === ts.length ? 'k' : ''} n">${num(k)} من ${num(ts.length)}</span>${icon('down', 'sm')}</button>
          ${on2 ? html`<ol>${ts.map((t, i) => html`<li class="nb-row ${isDone(t) ? 'done' : ''}"><span class="tk-n n ${isDone(t) ? 'ok' : ''}">${num(i + 1)}</span><span class="nb-t"><span class="tk-x">${t.text}</span>${meta(t) ? html`<small class="tk-m">${meta(t)}</small>` : ''}</span></li>`)}</ol>` : ''}</section>`;
      })}</div>
      ${days.length > vis.length ? html`<button class="tk-plus" id="alld">${icon('down', 'sm')}الأيام الأقدم (${num(days.length - vis.length)})</button>` : ''}</div>`
      : empty('list', 'لا صفحات سابقة بعد', 'كل يوم تكتب فيه دفترك يُحفظ هنا لتراجع ما أنجزته.'));
    $$('[data-d]', root).forEach(b => { b.onclick = () => { const d = Number(b.dataset.d); opened.has(d) ? opened.delete(d) : opened.add(d); history(); }; });
    $('#alld', root)?.addEventListener('click', () => { allDays = true; history(); });
  };

  off(onSnapshot(query(R.subs(S.uid, 'tasks'), where('dayNum', '>=', day - 30)), s => { list = s.docs.map(d => ({ id: d.id, ...d.data({ serverTimestamps: 'estimate' }) })); loaded = true; repeatToday(); draw(); }));
  off(on('priv', () => { repeatToday(); if (!log) draw(); }));
  off(onSnapshot(R.sub(S.uid, 'pages', String(day)), s => { page = s.exists() ? s.data() : null; if (page) adding = false; draw(); }, () => {}));
  // k: عدد مكافآت اليوم المستلمة (المستندات القديمة دون k استلمت واحدة)
  off(onSnapshot(R.sub(S.uid, 'daily', day), s => { got = s.exists() ? (s.data().k || 1) : 0; draw(); }));
  off(onSnapshot(R.sub(S.uid, 'schedule', 'main'), s => { sched = s.data()?.items || []; if (!log) draw(); }, () => {}));
  off(on('me', () => { if (!log) draw(); }));
  off(() => clearTimeout(undoT));
}
