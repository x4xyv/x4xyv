// إضافات الجلسة (2.6): ملاحظة سريعة أثناء التركيز (5.1)، وبعد الحفظ: هدف الجلسة (5.2)، تقييم التركيز (5.3)،
// استراحة مقترحة (5.5)، مكافأة «ادرس حتى…» (5.6)، التصفيق (5.19)، والوقت المتوقع للمهمة (5.11).
import { S } from './store.js';
import { R, today } from './ops.js';
import { db, doc, updateDoc, addDoc, getDocs, query, collection, where, serverTimestamp } from './fb.js';
import { $, $$, html, put, sheet, toast, icon } from './ui.js';
import { st, startBreak } from './habits.js';
import { forgetSessions } from './study.js';

// ---- الملاحظات السريعة: تبقى على الجهاز حتى تُحفظ مع الجلسة ----
const QK = 'madar.qn';
const qAll = () => { try { return JSON.parse(localStorage.getItem(QK) || '{}'); } catch { return {}; } };
export const notesOf = sid => (qAll().sid === sid ? qAll().list || [] : []);
const keepNotes = (sid, list) => { try { localStorage.setItem(QK, JSON.stringify({ sid, list })); } catch { /* */ } };
export const dropNotes = () => localStorage.removeItem(QK);

export function quickNote(sid, onChange) {
  const d = sheet('ملاحظة سريعة', html`<form class="stack" id="qn-f"><textarea name="t" rows="2" maxlength="190" placeholder="فكرة أو سؤال تعود له بعد الجلسة" aria-label="الملاحظة"></textarea>
    <div class="row end"><button class="btn pri">حفظ</button></div></form><div id="qn-l"></div>`);
  const list = () => {
    const l = notesOf(sid);
    put($('#qn-l', d), l.length ? html`<p class="mut sm">تظهر بعد حفظ الجلسة، ويمكنك تحويل أي منها إلى مهمة.</p><div class="card qn-l">${l.map((t, i) => html`<div class="li"><span class="grow">${t}</span><button class="ib" data-x="${i}" aria-label="حذف الملاحظة">${icon('x', 'sm')}</button></div>`)}</div>` : '');
    $$('[data-x]', d).forEach(b => { b.onclick = () => { const l2 = notesOf(sid); l2.splice(+b.dataset.x, 1); keepNotes(sid, l2); list(); onChange?.(); }; });
  };
  $('#qn-f', d).onsubmit = e => {
    e.preventDefault();
    const t = e.target.elements.t.value.replace(/\s+/g, ' ').trim(), l = notesOf(sid);
    if (!t) return;
    if (l.length >= 10) { toast('10 ملاحظات في الجلسة على الأكثر.', true); return; }
    keepNotes(sid, [...l, t.slice(0, 190)]); e.target.reset(); list(); onChange?.();
  };
  list();
  setTimeout(() => $('textarea', d)?.focus(), 60);
}

// ---- بعد الحفظ ----
const GOT = [['yes', 'نعم'], ['part', 'جزئياً'], ['no', 'لا']];
const RATE = [[1, 'ضعيف'], [2, 'جيد'], [3, 'ممتاز']];
const m = s => `${Math.max(1, Math.round(s / 60))}د`;

/** أجزاء نافذة «حُفظت الجلسة» الجديدة. r: نتيجة finishSession، o: { goal, notes, task (المهمة المربوطة بعد التحديث), short } */
export function savedParts(r, o) {
  const shortBreak = o.short;
  return html`${r.mb ? html`<p class="fin-bonus">${icon('star', 'sm')}<span>+${r.mb} نجوم مكافأة لأنك أكملت «ادرس حتى…» حتى نهايتها.</span></p>` : ''}
    ${o.task?.est ? html`<p class="fin-est">${icon('clock', 'sm')}<span>«${o.task.text}»: توقعت ${m(o.task.est * 60)} واستغرقت ${m(o.task.took)}</span></p>` : ''}
    ${o.goal ? html`<div class="fin-q" id="fin-got"><span>هدفك: «${o.goal}». هل أنجزته؟</span><div class="fin-seg">${GOT.map(([k, t]) => html`<button data-got="${k}" aria-pressed="false">${t}</button>`)}</div></div>` : ''}
    <div class="fin-q" id="fin-rate"><span>كيف كان تركيزك؟ <small class="mut">اختياري</small></span><div class="fin-seg">${RATE.map(([k, t]) => html`<button data-rate="${k}" aria-pressed="false">${t}</button>`)}</div></div>
    ${o.notes.length ? html`<div class="fin-qn"><h3>ملاحظاتك أثناء الجلسة</h3>${o.notes.map((t, i) => html`<div class="li"><span class="grow">${t}</span><button class="btn s" data-totask="${i}">حوّلها إلى مهمة</button></div>`)}</div>` : ''}
    <p class="fin-cl" id="fin-cl" hidden></p>
    <div class="fin-brk" id="fin-brk">${shortBreak
      ? html`<p>${icon('clock', 'sm')}<span>استراحتك 5 دقائق بدأت. نذكّرك بعدها لتكمل.</span></p>`
      : html`<button class="btn block" id="brk">${icon('clock', 'sm')}استراحة 10 دقائق ثم ذكّرني بالجلسة التالية</button>`}</div>`;
}

export function wireSaved(d, r, o) {
  const sref = doc(db, 'users', S.uid, 'sessions', r.sid);
  forgetSessions();
  const pick = (attr, val, patch) => {
    $$(`[data-${attr}]`, d).forEach(b => b.setAttribute('aria-pressed', String(b.dataset[attr] === String(val))));
    updateDoc(sref, patch).catch(() => toast('تعذر الحفظ.', true));
  };
  $$('[data-got]', d).forEach(b => { b.onclick = () => pick('got', b.dataset.got, { got: b.dataset.got }); });
  $$('[data-rate]', d).forEach(b => { b.onclick = () => { pick('rate', b.dataset.rate, { rate: +b.dataset.rate }); forgetSessions(); }; });
  $$('[data-totask]', d).forEach(b => { b.onclick = async () => {
    b.disabled = true;
    const t = o.notes[+b.dataset.totask];
    try {
      await addDoc(R.subs(S.uid, 'tasks'), { text: t.slice(0, 80), subject: r.subject || '', prio: 0, state: 'todo', dayNum: today(), note: t.length > 80 ? t.slice(0, 300) : '', at: serverTimestamp() });
      b.textContent = 'أُضيفت إلى مهام اليوم';
    } catch { b.disabled = false; toast('تعذر إضافة المهمة.', true); }
  }; });
  if (o.short) startBreak(5, r.subject, true);
  $('#brk', d)?.addEventListener('click', () => {
    startBreak(10, r.subject);
    put($('#fin-brk', d), html`<p>${icon('clock', 'sm')}<span>استراحة 10 دقائق. نذكّرك بعدها بجلسة ${r.subject}.</span></p>`);
  });
  // التصفيق: كم صديقاً شجّعك أثناء الجلسة
  if (st().clap) getDocs(query(collection(db, 'claps'), where('to', '==', S.uid), where('sid', '==', r.sid))).then(q => {
    const n = q.size, el = $('#fin-cl', d);
    if (!n || !el) return;
    el.hidden = false;
    put(el, html`${icon('heart', 'sm')}<span>${n === 1 ? 'طالب واحد شجّعك' : n === 2 ? 'طالبان شجّعاك' : `${n} طلاب شجّعوك`} أثناء الجلسة.</span>`);
  }).catch(() => {});
}
