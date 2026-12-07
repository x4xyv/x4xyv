import { S } from '../store.js';
import { APP } from '../config.js';
import { db, collection, query, where, onSnapshot, addDoc, serverTimestamp } from '../fb.js';
import { $, html, put, head, icon, form, ago } from '../ui.js';
import { back } from '../parts.js';

const FAQ = [
  ['متى يبدأ اليوم الدراسي؟', 'عند 11:30 ليلاً بتوقيت بغداد. ما تنهيه بعد ذلك يُحسب لليوم التالي.'],
  ['كيف تُحسب النجوم؟', 'نجمة عن كل 5 دقائق تركيز. التركيز العميق يزيدها 40%، وأول جلسة في اليوم تضيف مكافأة بحسب أيامك المتتالية (حتى 7) ولون اسمك.'],
  ['أغلقت المتصفح أثناء الجلسة، هل ضاعت؟', 'لا. وقتها محفوظ في الخادم. افتح التطبيق بعد انتهائها واضغط «حفظ الجلسة».'],
  ['كم يبقى أمامي لحفظ جلسة منتهية؟', 'ضعف مدة الجلسة زائد 3 ساعات من لحظة بدئها. بعد ذلك تُغلق دون احتساب ودون غرامة.'],
  ['متى ينقطع الستريك؟', 'إذا مر يومان كاملان دون جلسة. غياب يوم واحد لا يقطعه، والإجازة المقبولة تحفظه.'],
  ['كيف تنمو المزرعة؟', 'بساعات دراستك فقط. كل جلسة تنمّي كل القطع المزروعة معاً، وحد البيع اليومي 200 نجمة.'],
  ['لماذا لم تظهر نتيجة التحدي؟', 'يحسبها البوت بعد نهاية اليوم. إن كان متوقفاً تصل عند تشغيله.'],
  ['هل يغلق التطبيق بقية تطبيقات هاتفي؟', 'لا، المتصفح لا يسمح بذلك. نمط التركيز يملأ الشاشة ويمنع الإنهاء المبكر فقط. فعّل وضع التركيز في هاتفك معه.'],
];
const ST = { new: ['جديدة', 'g'], open: ['قيد المتابعة', 'g'], closed: ['مغلقة', 'k'] };
export default async function (root, _a, { off }) {
  put(root, html`${back('#/me', 'حسابي')}${head('الدعم', '', html`<button class="btn pri" id="n">رسالة جديدة</button>`)}<div class="stack lg"><section class="card" id="t"></section><section class="card"><h2>الأسئلة الشائعة</h2>${FAQ.map(([q, a]) => html`<details class="q"><summary class="qt">${q}</summary><p>${a}</p></details>`)}</section><div class="row"><a class="btn" href="https://t.me/${APP.bot}" target="_blank" rel="noopener">${icon('tg', 'sm')}البوت</a><a class="btn" href="https://t.me/${APP.channel}" target="_blank" rel="noopener">القناة</a></div></div>`);
  $('#n', root).onclick = () => form('رسالة إلى الدعم', [{ k: 'kind', label: 'النوع', type: 'select', opts: ['مشكلة', 'اقتراح', 'سؤال', 'اعتراض'] }, { k: 'text', label: 'الرسالة', type: 'area', min: 5, max: 1500, hint: 'اذكر الصفحة وما حدث بالضبط.' }], 'إرسال', v => addDoc(collection(db, 'tickets'), { uid: S.uid, name: S.me.name, ...v, status: 'new', reply: '', at: serverTimestamp(), notified: false }));
  off(onSnapshot(query(collection(db, 'tickets'), where('uid', '==', S.uid)), s => {
    const v = s.docs.map(d => d.data({ serverTimestamps: 'estimate' })).sort((a, b) => b.at - a.at);
    put($('#t', root), html`<h2>رسائلك</h2>${v.length ? v.map(x => html`<div class="li" style="align-items:start"><span class="grow"><b>${x.kind}</b><p>${x.text}</p>${x.reply ? html`<p class="sol"><b>الرد:</b> ${x.reply}</p>` : ''}<small>${ago(x.at)}</small></span><span class="tag ${ST[x.status][1]}">${ST[x.status][0]}</span></div>`) : html`<p class="mut">لم ترسل رسائل بعد.</p>`}`);
  }));
}
