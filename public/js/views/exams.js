import { S } from '../store.js';
import { R, saveExam, clock } from '../ops.js';
import { SUBJECTS, GRADES } from '../econ.js';
import { db, collection, getDocs, query, orderBy, limit, addDoc, deleteDoc, serverTimestamp } from '../fb.js';
import { $, $$, html, put, raw, head, empty, icon, form, busy, ask, toast, sheet, mmss, hm, bar, dateStr, num } from '../ui.js';
import { printSheet } from '../native.js';
import { back } from '../parts.js';

const TIMES = [[0, 'دون وقت'], [30, '30 دقيقة'], [60, 'ساعة'], [90, 'ساعة ونصف'], [120, 'ساعتان'], [150, 'ساعتان ونصف']];
const TYPE = { mcq: 'اختيار من متعدد', tf: 'صح أو خطأ', text: 'سؤال مقالي أو مسألة' };
const G = { 1: 'صحيح', 0.5: 'نصف', 0: 'خطأ' };
let bank, run; // run: الاختبار الجاري، محفوظ على الجهاز فلا يضيع بإغلاق الصفحة
const keep = () => { try { if (run) localStorage.setItem('exam', JSON.stringify({ u: S.uid, run })); else localStorage.removeItem('exam'); } catch { /* المساحة ممتلئة */ } };
const stored = () => { try { const x = JSON.parse(localStorage.getItem('exam')); return x?.u === S.uid ? x.run : undefined; } catch { return undefined; } };

async function loadBank(force) {
  if (bank && !force) return bank;
  const [f, c, m] = await Promise.all([
    fetch('/data/questions.json').then(r => r.json()).catch(() => []),
    getDocs(query(collection(db, 'questions'), limit(1000))).catch(() => ({ docs: [] })), getDocs(query(R.subs(S.uid, 'questions'), limit(500))).catch(() => ({ docs: [] })),
  ]);
  bank = [...f, ...c.docs.map(d => ({ id: d.id, ...d.data() })), ...m.docs.map(d => ({ id: 'm_' + d.id, mine: d.id, ...d.data() }))];
  return bank;
}
const shuffle = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

export default async function (root, args, ctx) {
  await loadBank();
  if (!ctx.alive()) return;
  run ??= stored();
  const [p, a] = args;
  if (p === 'new') return build(root, a, ctx);
  if (p === 'take') return run ? take(root, ctx) : ctx.go('#/exams');
  if (p === 'mine') return mineList(root, ctx);
  const ex = (await getDocs(query(R.subs(S.uid, 'exams'), orderBy('at', 'desc'), limit(100)))).docs.map(d => ({ id: d.id, ...d.data() }));
  if (!ctx.alive()) return;
  if (p === 'wrong') return review(root, ex, ctx);
  const by = {};
  ex.forEach(e => { const b = by[e.subject] ??= { n: 0, s: 0 }; b.n++; b.s += e.score; });
  put(root, html`${head('الاختبارات', `في البنك ${num(bank.length)} سؤالاً.`, html`<a class="btn pri" href="#/exams/new">${icon('plus', 'sm')}اختبار جديد</a>`)}<div class="stack lg">
    ${run ? html`<a class="note row sb" href="#/exams/take"><span>لديك اختبار لم تسلّمه: ${run.title}</span><b>متابعة</b></a>` : ''}
    <div class="row"><a class="btn" href="#/exams/wrong">مراجعة الأخطاء</a><a class="btn" href="#/exams/mine">أسئلتي الخاصة</a></div>
    ${ex.length ? html`<div class="g2"><section class="card"><h2>مستواك في المواد</h2>${Object.entries(by).map(([s, b]) => html`<div class="li"><span class="grow">${s}${bar(b.s / b.n / 100)}</span><b class="n">${Math.round(b.s / b.n)}%</b></div>`)}</section>
      <section class="card"><h2>السجل</h2>${ex.map(e => html`<div class="li"><span class="grow"><b>${e.title}</b><small>${dateStr(e.at)}، ${e.right} صحيح من ${e.count}، ${hm(e.sec)}</small></span><b class="n ${e.score >= 50 ? 'ok' : 'badc'}">${Math.round(e.score)}</b></div>`)}</section></div>` : empty('exam', 'لم تختبر نفسك بعد', 'اختر المادة والفصول، وحدد الوقت، ثم حل على ورق أو على الشاشة وصحح إجاباتك.')}</div>`);
}

// ---- الإنشاء ----
function build(root, preset, ctx) {
  const o = { grade: S.me.grade, subject: '', ch: new Set(), min: 60, kind: 'paper', n: 10, sec: [{ t: 'mcq', n: 5, w: 40 }, { t: 'tf', n: 5, w: 20 }, { t: 'text', n: 2, w: 40 }] };
  const pool = () => bank.filter(q => !q.grade || !o.grade || q.grade === o.grade), subs = () => [...new Set(pool().map(q => q.subject))];
  const pick = () => { if (!subs().includes(o.subject)) { o.subject = subs().includes(preset) ? preset : subs()[0] || ''; o.ch.clear(); } };
  if (!GRADES.includes(o.grade) || !pool().length) o.grade = '';
  const qs = () => pool().filter(q => q.subject === o.subject && (!o.ch.size || o.ch.has(q.chapter)));
  const draw = () => {
    pick();
    const chs = [...new Set(pool().filter(q => q.subject === o.subject).map(q => q.chapter))], avail = qs(), cnt = t => avail.filter(q => q.type === t).length, tot = o.sec.reduce((a, s) => a + s.w, 0);
    put(root, html`${back('#/exams', 'الاختبارات')}${head('اختبار جديد')}<div class="stack lg">
      <div class="g2"><label class="fld"><span>المرحلة</span><select id="g"><option value="">كل المراحل</option>${GRADES.map(g => html`<option ${g === o.grade ? 'selected' : ''}>${g}</option>`)}</select></label><label class="fld"><span>المادة</span><select id="s">${subs().map(s => html`<option ${s === o.subject ? 'selected' : ''}>${s}</option>`)}</select></label></div>
      ${chs.length ? html`<section class="stack"><h2>الفصول</h2><div class="chips">${chs.map(c => html`<button class="chip" data-c="${c}" aria-pressed="${o.ch.has(c)}">${c}</button>`)}</div><small class="mut">${o.ch.size ? '' : 'دون اختيار يشمل الاختبار كل الفصول. '}المتاح ${avail.length} سؤالاً.</small></section>` : html`<p class="note">لا توجد أسئلة لهذه المرحلة بعد. اختر «كل المراحل» أو أضف أسئلتك الخاصة.</p>`}
      <section class="stack"><h2>الوقت</h2><div class="chips">${TIMES.map(([v, t]) => html`<button class="chip" data-m="${v}" aria-pressed="${v === o.min}">${t}</button>`)}</div></section>
      <section class="stack"><h2>شكل الاختبار</h2><div class="chips"><button class="chip" data-k="paper" aria-pressed="${o.kind === 'paper'}">ورقة من 100 درجة</button><button class="chip" data-k="quick" aria-pressed="${o.kind === 'quick'}">أسئلة عشوائية</button></div>
      ${o.kind === 'quick' ? html`<label class="fld"><span>عدد الأسئلة</span><input type="number" id="n" min="1" max="${Math.max(1, avail.length)}" value="${Math.min(o.n, avail.length || 1)}"></label>`
        : html`<div class="card">${o.sec.map((s, i) => html`<div class="li" style="flex-wrap:wrap"><b>س${i + 1}</b><select data-st="${i}" class="grow" aria-label="نوع السؤال">${Object.entries(TYPE).map(([k, t]) => html`<option value="${k}" ${k === s.t ? 'selected' : ''}>${t} (${cnt(k)})</option>`)}</select>
          <label class="row nw">فروع<input type="number" data-sn="${i}" min="1" max="50" value="${s.n}" style="width:76px"></label><label class="row nw">درجة<input type="number" data-sw="${i}" min="1" max="100" value="${s.w}" style="width:84px"></label>
          <span class="row nw"><button class="ib" data-up="${i}" aria-label="نقل لأعلى" ${i ? '' : 'disabled'}><svg class="ic sm" viewBox="0 0 24 24"><path d="M5 15l7-7 7 7"/></svg></button><button class="ib" data-rm="${i}" aria-label="حذف">${icon('trash', 'sm')}</button></span></div>`)}
          <div class="row sb" style="margin-top:12px"><button class="btn s" id="adds">${icon('plus', 'sm')}سؤال</button><b class="${tot === 100 ? 'ok' : 'badc'}">المجموع ${tot} من 100</b></div></div>`}</section>
      <div class="row"><button class="btn pri big" id="go">${icon('play')}ابدأ الحل</button><button class="btn big" id="pv">${icon('print')}معاينة وطباعة</button></div></div>`);
    $('#g', root).onchange = e => { o.grade = e.target.value; o.ch.clear(); draw(); };
    $('#s', root).onchange = e => { o.subject = e.target.value; o.ch.clear(); draw(); };
    $$('[data-c]', root).forEach(b => { b.onclick = () => { const c = b.dataset.c; if (!o.ch.delete(c)) o.ch.add(c); draw(); }; });
    $$('[data-m]', root).forEach(b => { b.onclick = () => { o.min = Number(b.dataset.m); draw(); }; });
    $$('[data-k]', root).forEach(b => { b.onclick = () => { o.kind = b.dataset.k; draw(); }; });
    $('#n', root)?.addEventListener('change', e => { o.n = Number(e.target.value); });
    for (const [a, k, f] of [['st', 't', String], ['sn', 'n', Number], ['sw', 'w', Number]]) $$(`[data-${a}]`, root).forEach(el => { el.onchange = () => { o.sec[el.dataset[a]][k] = f(el.value); draw(); }; });
    $$('[data-rm]', root).forEach(b => { b.onclick = () => { o.sec.splice(b.dataset.rm, 1); draw(); }; });
    $$('[data-up]', root).forEach(b => { b.onclick = () => { const i = Number(b.dataset.up); [o.sec[i - 1], o.sec[i]] = [o.sec[i], o.sec[i - 1]]; draw(); }; });
    $('#adds', root)?.addEventListener('click', () => { if (o.sec.length < 12) o.sec.push({ t: 'text', n: 1, w: Math.max(1, 100 - tot) }); draw(); });
    $('#go', root).onclick = () => { const e = make(); if (e) { run = e; keep(); ctx.go('#/exams/take'); } };
    $('#pv', root).onclick = () => { const e = make(); if (e) preview(e); };
  };
  function make() {
    const avail = qs().map(q => (q.type === 'mcq' ? { ...q, options: shuffle(q.options) } : q)), base = { title: `اختبار ${o.subject}`, subject: o.subject, chapters: [...o.ch], min: o.min, t0: clock.now(), ans: {}, grade: {} };
    if (!avail.length) { toast('لا توجد أسئلة لهذا الاختيار.', true); return null; }
    if (o.kind === 'quick') { const q = shuffle(avail).slice(0, Math.max(1, Math.min(o.n, avail.length))); return { ...base, secs: [{ name: 'الأسئلة', w: 100, qs: q }] }; }
    if (!o.sec.length || o.sec.reduce((a, s) => a + s.w, 0) !== 100) { toast('اجعل مجموع الدرجات 100.', true); return null; }
    const used = new Set(), secs = [];
    for (const [i, s] of o.sec.entries()) {
      const q = shuffle(avail.filter(x => x.type === s.t && !used.has(x.id))).slice(0, s.n);
      if (q.length < s.n) { toast(`السؤال ${i + 1}: المتاح ${q.length} فقط من نوع «${TYPE[s.t]}».`, true); return null; }
      q.forEach(x => used.add(x.id)); secs.push({ name: TYPE[s.t], w: s.w, qs: q });
    }
    return { ...base, secs };
  }
  draw();
}
const each = (e, f) => e.secs.map((s, i) => html`<section><h2>س${i + 1}: ${s.name} <span class="mut sm">(${s.w} درجة)</span></h2>${s.qs.map((q, j) => f(q, j, s.w / s.qs.length))}</section>`);
function preview(e) {
  const d = sheet('معاينة الورقة', html`<div class="stack"><div style="text-align:center"><h1>${e.title}</h1><p>${e.chapters.join('، ')}${e.min ? `. الوقت: ${TIMES.find(t => t[0] === e.min)[1]}` : ''}. الدرجة: 100</p><p>الاسم: ................................ التاريخ: ....................</p></div>
    ${each(e, (q, j) => html`<div class="q"><p class="qt">${j + 1}) ${q.q}</p>${q.type === 'mcq' ? html`<p>${q.options.map((x, k) => `${'أبجدهو'[k]}) ${x}`).join('    ')}</p>` : q.type === 'tf' ? html`<p>(      )</p>` : raw('<div style="height:70px"></div>')}</div>`)}
    <div class="row noprint"><button class="btn pri" id="pr">${icon('print', 'sm')}طباعة أو حفظ PDF</button></div></div>`, { wide: true });
  $('#pr', d).onclick = () => busy(null, () => printSheet(e.title));
}

// ---- الحل والتصحيح ----
function take(root, { off, go }) {
  const e = run, all = e.secs.flatMap(s => s.qs), end = e.min ? e.t0 + e.min * 60_000 : 0;
  put(root, html`<div class="row sb" style="position:sticky;top:var(--st,0px);background:var(--bg);z-index:5;padding-block:10px"><h1>${e.title}</h1><b class="n ltr gold" id="tm" style="font-size:1.3rem"></b></div><form class="card">${each(e, (q, j) => html`<div class="q"><p class="qt">${j + 1}. ${q.q}</p>
    ${q.type === 'text' ? html`<textarea data-q="${q.id}" rows="3" placeholder="اكتب إجابتك هنا، أو حلها على ورقة ثم قارنها بالحل">${e.ans[q.id] || ''}</textarea>` : (q.type === 'tf' ? ['صح', 'خطأ'] : q.options).map(x => html`<label class="chk"><input type="radio" name="${q.id}" value="${x}" ${e.ans[q.id] === x ? 'checked' : ''}><span>${x}</span></label>`)}</div>`)}</form>
    <div class="row" style="margin-top:16px"><button class="btn pri big" id="ok">تسليم الاختبار</button><button class="btn big" id="no">إلغاء</button></div>`);
  root.oninput = ev => { const t = ev.target; if (t.dataset.q || t.name) { e.ans[t.dataset.q || t.name] = t.value; keep(); } };
  off(() => { root.oninput = null; clearInterval(iv); });
  const submit = () => { clearInterval(iv); e.sec = Math.min(86400, Math.round((clock.now() - e.t0) / 1000)); all.forEach(q => { if (q.type !== 'text') e.grade[q.id] = e.ans[q.id] === q.answer ? 1 : 0; }); scrollTo(0, 0); mark(root, go); };
  const tick = () => { const b = $('#tm', root); if (!b) return; if (!end) { b.textContent = mmss((clock.now() - e.t0) / 1000); return; } const left = (end - clock.now()) / 1000; b.textContent = mmss(left); if (left <= 0) { toast('انتهى الوقت وسُلّم الاختبار.'); submit(); } };
  const iv = setInterval(tick, 1000); tick();
  $('#ok', root).onclick = async () => { const left = all.filter(q => q.type !== 'text' && !e.ans[q.id]).length; if (!left || await ask('تسليم الاختبار؟', `بقي ${left} دون إجابة.`, 'تسليم')) submit(); };
  $('#no', root).onclick = async () => { if (await ask('إلغاء الاختبار؟', 'لن تُحفظ إجاباتك.', 'إلغاء الاختبار', true)) { run = null; keep(); go('#/exams'); } };
}
function mark(root, go) {
  const e = run, all = e.secs.flatMap(s => s.qs);
  const score = () => e.secs.reduce((a, s) => a + s.qs.reduce((b, q) => b + (e.grade[q.id] || 0), 0) / s.qs.length * s.w, 0);
  put(root, html`${head('التصحيح', 'الأسئلة الموضوعية صُححت. قارن إجاباتك المقالية بالحل وقدّر نفسك بصدق.')}<div class="stack"><div class="card row sb"><span class="score n" id="sc"></span><button class="btn pri big" id="sv">حفظ النتيجة</button></div><div class="card">${each(e, (q, j) => html`<div class="q"><p class="qt">${j + 1}. ${q.q}</p>
    <p class="${q.type === 'text' ? '' : e.grade[q.id] ? 'ok' : 'badc'}">إجابتك: ${e.ans[q.id] || 'دون إجابة'}</p><div class="sol"><b>الإجابة: ${q.answer}</b>${q.steps ? html`\n${q.steps}` : ''}</div>
    ${q.type === 'text' ? html`<div class="chips">${Object.entries(G).sort((a, b) => b[0] - a[0]).map(([v, t]) => html`<button class="chip" data-g="${q.id}" data-v="${v}" aria-pressed="false">${t}</button>`)}</div>` : ''}</div>`)}</div></div>`);
  const upd = () => { $('#sc', root).textContent = `${Math.round(score())} / 100`; }; upd();
  $$('[data-g]', root).forEach(b => { b.onclick = () => { e.grade[b.dataset.g] = Number(b.dataset.v); $$('[data-g]', root).forEach(x => { if (x.dataset.g === b.dataset.g) x.setAttribute('aria-pressed', x === b); }); upd(); }; });
  $('#sv', root).onclick = async ev => {
    const miss = all.filter(q => e.grade[q.id] == null).length;
    if (miss) { toast(`قدّر ${miss} من الأسئلة المقالية أولاً.`, true); return; }
    const v = Object.values(e.grade), ok = await busy(ev.currentTarget, () => saveExam(S.uid, { title: (e.title + (e.chapters.length ? `: ${e.chapters.join('، ')}` : '')).slice(0, 120), subject: e.subject, score: Math.round(score() * 10) / 10, count: all.length, right: v.filter(x => x === 1).length, half: v.filter(x => x === .5).length, sec: e.sec, wrong: all.filter(q => e.grade[q.id] < 1).map(q => q.id).slice(0, 100) }), 'حُفظت النتيجة في سجلك.');
    if (ok) { run = null; keep(); go('#/exams'); }
  };
}

function review(root, ex) {
  const ids = new Set(ex.flatMap(e => e.wrong)), list = bank.filter(q => ids.has(q.id));
  put(root, html`${back('#/exams', 'الاختبارات')}${head('مراجعة الأخطاء', 'كل سؤال أخطأت فيه أو أجبت نصفه في اختباراتك المحفوظة.')}${list.length ? html`<div class="card">${list.map(q => html`<details class="q"><summary class="qt">${q.q} <span class="tag">${q.subject}</span></summary><div class="sol"><b>${q.answer}</b>${q.steps ? html`\n${q.steps}` : ''}</div></details>`)}</div>` : empty('check', 'لا أخطاء للمراجعة', 'تظهر هنا أسئلتك الخاطئة بعد حفظ أول اختبار.')}`);
}

function mineList(root, ctx) {
  const list = bank.filter(q => q.mine);
  put(root, html`${back('#/exams', 'الاختبارات')}${head('أسئلتي الخاصة', 'تظهر لك وحدك وتدخل في اختباراتك.', html`<button class="btn pri" id="a">${icon('plus', 'sm')}سؤال</button>`)}${list.length ? html`<div class="card">${list.map(q => html`<div class="li"><span class="grow"><b>${q.q}</b><small>${q.subject}، ${q.chapter}، ${TYPE[q.type]}</small></span><button class="ib" data-x="${q.mine}" aria-label="حذف">${icon('trash', 'sm')}</button></div>`)}</div>` : empty('exam', 'لم تضف أسئلة', 'أضف أسئلة ملزمتك أو مدرسك واختبر نفسك بها.')}`);
  const again = async () => { await loadBank(true); if (ctx.alive()) mineList(root, ctx); };
  $('#a', root).onclick = () => questionForm(async q => { await addDoc(R.subs(S.uid, 'questions'), { ...q, at: serverTimestamp(), by: S.uid }); await again(); });
  $$('[data-x]', root).forEach(b => { b.onclick = async () => { if (await ask('حذف السؤال؟', '', 'حذف', true)) { await deleteDoc(R.sub(S.uid, 'questions', b.dataset.x)); again(); } }; });
}
/** نموذج السؤال، تستخدمه لوحة الإدارة أيضاً. */
export const questionForm = save => form('سؤال جديد', [
  { k: 'type', label: 'النوع', type: 'select', opts: Object.entries(TYPE) }, { k: 'grade', label: 'المرحلة', type: 'select', req: false, opts: [['', 'كل المراحل'], ...GRADES], val: S.me.grade }, { k: 'subject', label: 'المادة', type: 'select', opts: SUBJECTS },
  { k: 'chapter', label: 'الفصل', max: 80 }, { k: 'q', label: 'نص السؤال', type: 'area', min: 3, max: 1000 }, { k: 'options', label: 'الخيارات', type: 'area', req: false, rows: 4, hint: 'للاختيار من متعدد: خيار في كل سطر، حتى 6.' },
  { k: 'answer', label: 'الإجابة الصحيحة', type: 'area', rows: 2, max: 2000, hint: 'في الاختيار اكتب نص الخيار نفسه، وفي صح أو خطأ اكتب: صح، أو: خطأ.' }, { k: 'steps', label: 'خطوات الحل', type: 'area', req: false, max: 3000 },
], 'حفظ السؤال', async v => {
  const { OpError } = await import('../ops.js');
  v.options = v.type === 'mcq' ? v.options.split('\n').map(x => x.trim()).filter(Boolean).slice(0, 6) : [];
  if (v.type === 'mcq' && (v.options.length < 2 || !v.options.includes(v.answer))) throw new OpError('اكتب خيارين على الأقل، واجعل الإجابة مطابقة لأحدها.');
  if (v.type === 'tf' && !['صح', 'خطأ'].includes(v.answer)) throw new OpError('الإجابة: صح أو خطأ.');
  await save(v);
});
