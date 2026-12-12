import { S } from '../store.js';
import { APP } from '../config.js';
import { db, collection, query, where, onSnapshot, addDoc, updateDoc, serverTimestamp } from '../fb.js';
import { $, $$, html, put, head, icon, form, busy, ask, toast, dateStr } from '../ui.js';
import { back } from '../parts.js';

const FAQ = [
  ['متى يبدأ اليوم الدراسي؟', 'الساعة 12 منتصف الليل بتوقيت بغداد. اليوم ينتهي 11:59 ليلاً، وما تنهيه بعد منتصف الليل يُحسب لليوم الجديد.'],
  ['كيف تُحسب النجوم؟', 'نجمة عن كل 5 دقائق تركيز. التركيز العميق يزيدها 50%، وأول جلسة في اليوم تضيف مكافأة بحسب أيامك المتتالية (حتى 7) ولون اسمك.'],
  ['أغلقت التطبيق أثناء الجلسة، هل ضاعت؟', 'لا. وقتها محفوظ في الخادم. افتح التطبيق بعد انتهائها واضغط «حفظ الجلسة».'],
  ['كم يبقى أمامي لحفظ جلسة منتهية؟', 'ضعف مدة الجلسة زائد 3 ساعات من لحظة بدئها. بعد ذلك تُغلق دون احتساب ودون غرامة.'],
  ['متى ينقطع الستريك؟', 'إذا مر يومان كاملان دون جلسة. غياب يوم واحد لا يقطعه، والإجازة المقبولة تحفظه.'],
  ['كيف تنمو المزرعة؟', 'بساعات دراستك فقط. كل جلسة تنمّي كل القطع المزروعة معاً، وحد البيع اليومي 200 نجمة.'],
  ['متى تظهر نتيجة المواجهة؟', 'بعد نهاية آخر يوم فيها (11:59 ليلاً). يحسمها أحد الطرفين من صفحتها، ويستلم الفائز في فرد ضد فرد 15 نجمة.'],
  ['كيف أشارك في موسم رسمي؟', 'من قسم التحديات. إن كان الموسم بتسجيل تلقائي تُضاف حين تكون مؤهلاً، وإلا اضغط «انضم إلى الموسم». تُحتسب ساعاتك من بدايته فقط.'],
  ['من يرى منشوراتي ورسائلي؟', 'المنشورات والقصص لطلاب مدار. الرسائل الخاصة بينك وبين صديقك فقط، ولا يراها ولي الأمر ولا قائد المجموعة.'],
  ['كيف أخفي منشوراً أو أحظر طالباً؟', 'من زر ⋯ على المنشور: «إخفاء المنشور عندي» يخفيه عنك وحدك، و«حظر» يمنعه من مراسلتك ويخفي منشوراته عنك.'],
  ['هل يغلق التطبيق بقية تطبيقات هاتفي؟', 'لا. نمط التركيز يملأ الشاشة ويمنع الإنهاء المبكر فقط. فعّل وضع التركيز في هاتفك معه.'],
];
const ST = { new: ['جديد', 'g'], open: ['قيد المراجعة', 'g'], answered: ['تمت الإجابة', 'k'], closed: ['مغلق', ''] };
const KINDS = ['مشكلة', 'سؤال', 'اقتراح', 'حساب', 'نجوم', 'اعتراض'];
const norm = t => String(t).toLowerCase().replace(/[ً-ٟ]/g, '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي');
export default async function (root, _a, { off }) {
  put(root, html`${back('#/people/more', 'المجتمع')}${head('الدعم والتواصل مع الإدارة', 'رسائلك هنا خاصة بينك وبين فريق الإدارة، ولا تظهر في المجتمع.', html`<button class="btn pri" id="n">${icon('plus', 'sm')}رسالة جديدة</button>`)}
    <div class="stack lg"><section class="card" id="t"></section>
    <section class="card"><div class="row sb"><h2>الأسئلة الشائعة</h2></div><input type="search" id="fq" placeholder="ابحث في الأسئلة" aria-label="ابحث في الأسئلة الشائعة" style="margin:8px 0 4px"><div id="fl">${FAQ.map(([q, a], i) => html`<details class="q" data-f="${i}"><summary class="qt">${q}</summary><p>${a}</p></details>`)}</div><p class="mut" id="fe" hidden>لا سؤال مطابق. أرسل سؤالك من «رسالة جديدة».</p></section>
    <div class="row"><a class="btn" href="https://t.me/${APP.bot}" target="_blank" rel="noopener">${icon('tg', 'sm')}البوت</a></div></div>`);
  $('#fq', root).oninput = e => { const q = norm(e.target.value.trim()); let n = 0; $$('[data-f]', root).forEach(d => { const [a, b] = FAQ[d.dataset.f], ok = !q || norm(a + ' ' + b).includes(q); d.hidden = !ok; n += ok; if (q && ok) d.open = true; }); $('#fe', root).hidden = n > 0; };
  $('#n', root).onclick = () => form('رسالة إلى الإدارة', [{ k: 'title', label: 'العنوان', min: 3, max: 80, ph: 'باختصار: ما الموضوع؟' }, { k: 'kind', label: 'النوع', type: 'select', opts: KINDS }, { k: 'text', label: 'الرسالة', type: 'area', min: 5, max: 1500, hint: 'اذكر الصفحة وما حدث بالضبط.' }], 'إرسال', v => addDoc(collection(db, 'tickets'), { uid: S.uid, name: S.me.name, ...v, status: 'new', reply: '', at: serverTimestamp(), notified: false }).then(() => toast('وصلت رسالتك. يصلك الرد هنا وفي الإشعارات.')));
  off(onSnapshot(query(collection(db, 'tickets'), where('uid', '==', S.uid)), s => {
    const v = s.docs.map(d => ({ id: d.id, ref: d.ref, ...d.data({ serverTimestamps: 'estimate' }) })).sort((a, b) => b.at - a.at);
    put($('#t', root), html`<h2>رسائلك</h2>${v.length ? v.map(x => { const [t, c] = ST[x.status] || ST.new; return html`<div class="li tk" style="align-items:start"><span class="grow"><b>${x.title || x.kind}</b><small>${x.title ? x.kind + ' · ' : ''}${dateStr(x.at)}</small><p>${x.text}</p>${x.reply ? html`<p class="sol"><b>رد الإدارة:</b> ${x.reply}</p>` : ''}</span><span class="end"><span class="tag ${c}">${t}</span>${x.status !== 'closed' ? html`<button class="btn s ghost" data-close-t="${x.id}">إغلاق</button>` : ''}</span></div>`; }) : html`<p class="mut">لم ترسل رسائل بعد.</p>`}`);
    $$('[data-close-t]', root).forEach(b => { b.onclick = async () => { if (await ask('إغلاق الطلب؟', 'أغلقه إن حُلّت مشكلتك. يمكنك إرسال رسالة جديدة متى شئت.', 'إغلاق')) busy(b, () => updateDoc(v.find(x => x.id === b.dataset.closeT).ref, { status: 'closed' }), 'أُغلق الطلب.'); }; });
  }));
}
