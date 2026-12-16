import { S } from '../store.js';
import { today, createSchool, schoolOp } from '../ops.js';
import { SCHOOL as C, PROVINCES, weekNumOf } from '../econ.js';
import { db, doc, collection, query, where, orderBy, limit, getDocs, getDoc } from '../fb.js';
import { $, $$, html, put, head, empty, hm, form, busy, ask, stars } from '../ui.js';
import { back, userLink } from '../parts.js';
import { diffInfo } from '../compinfo.js';

export default async function (root, [id], { alive, go }) {
  return id ? one(root, id, alive, go) : list(root, alive, go);
}
async function list(root, alive, go) {
  const w = weekNumOf(today());
  const [a, b] = await Promise.all([getDocs(query(collection(db, 'schools'), orderBy('totalSec', 'desc'), limit(200))), S.me.schoolId ? getDoc(doc(db, 'schools', S.me.schoolId)) : null]);
  if (!alive()) return;
  const all = a.docs.map(x => ({ id: x.id, ...x.data() })), wk = x => (x.weekNum === w ? x.weekSec : 0);
  all.sort((x, y) => wk(y) - wk(x));
  let q = '';
  put(root, html`${head('المؤسسات', 'تتنافس المؤسسات كل أسبوع بمجموع ساعات طلابها، وتُعلن النتائج الجمعة.', S.me.schoolId ? html`<a class="btn pri" href="#/schools/${S.me.schoolId}">مؤسستي</a>` : html`<button class="btn pri" id="new">إنشاء مؤسسة</button>`)}
    <div class="stack"><p class="note">الجوائز الأسبوعية: المراكز 1–3 لكل منها 5,000 نجمة، و4–100 ألفا نجمة، و101–150 ألف نجمة، تُقسم على الطلاب الذين درسوا ذلك الأسبوع. الانضمام ${stars(C.join)} والمغادرة ${stars(C.leave)}. <button class="lnk" id="df">ما الفرق بين المؤسسة والمجموعة؟</button></p><input id="q" placeholder="ابحث باسم المؤسسة أو المحافظة" aria-label="بحث"><div id="c"></div></div>`);
  const draw = () => { const v = all.filter(x => !q || x.name.includes(q) || x.province.includes(q)); put($('#c', root), v.length ? html`<div class="card">${v.map((x, i) => html`<a class="li ${x.id === S.me.schoolId ? 'mine' : ''}" href="#/schools/${x.id}"><span class="rank n">${i + 1}</span><span class="grow"><b>${x.name}</b><small>${x.kind} ${x.gov}، ${x.province}، ${x.members} من ${x.cap}</small></span><b class="n">${hm(wk(x))}</b></a>`)}</div>` : empty('school', 'لا توجد مؤسسات', `أنشئ مدرستك أو كليتك مقابل ${stars(C.create)} وادعُ زملاءك.`)); };
  draw();
  $('#q', root).oninput = e => { q = e.target.value.trim(); draw(); };
  $('#df', root).onclick = diffInfo;
  $('#new', root)?.addEventListener('click', () => form('إنشاء مؤسسة', [
    { k: 'name', label: 'الاسم', min: 3, max: 80 }, { k: 'kind', label: 'النوع', type: 'select', opts: ['مدرسة', 'إعدادية', 'ثانوية', 'كلية', 'معهد', 'جامعة'] },
    { k: 'gov', label: 'الملكية', type: 'select', opts: ['حكومية', 'أهلية'] }, { k: 'province', label: 'المحافظة', type: 'select', opts: PROVINCES, val: S.me.province, hint: `السعة ${C.cap} طالباً. منشئ المؤسسة هو ممثلها ولا يستطيع مغادرتها.` },
  ], `إنشاء مقابل ${stars(C.create)}`, async v => go('#/schools/' + await createSchool(S.uid, v))));
}
async function one(root, id, alive, go) {
  const w = weekNumOf(today());
  const [s, m] = await Promise.all([getDoc(doc(db, 'schools', id)), getDocs(query(collection(db, 'profiles'), where('schoolId', '==', id), limit(100)))]);
  if (!alive()) return;
  if (!s.exists()) { put(root, html`${back('#/schools', 'المؤسسات')}${empty('school', 'المؤسسة غير موجودة', 'ربما حُذفت.')}`); return; }
  const x = s.data(), mine = S.me.schoolId === id, own = x.owner === S.uid, wk = p => (p.weekNum === w ? p.weekSec : 0);
  const mem = m.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => wk(b) - wk(a));
  put(root, html`${back('#/schools', 'المؤسسات')}${head(x.name, `${x.kind} ${x.gov}، ${x.province}. الممثل: ${x.ownerName}`)}<div class="stack lg"><section class="card"><div class="stats"><div class="stat"><b class="n">${hm(x.weekNum === w ? x.weekSec : 0)}</b><span>هذا الأسبوع</span></div><div class="stat"><b class="n">${hm(x.weekNum === w ? x.prevSec : x.weekSec)}</b><span>آخر أسبوع سابق</span></div><div class="stat"><b class="n">${hm(x.totalSec)}</b><span>المجموع</span></div><div class="stat"><b class="n">${x.members} / ${x.cap}</b><span>الطلاب</span></div></div></section>
    <div class="row">${!S.me.schoolId ? html`<button class="btn pri" data-o="join">انضم مقابل ${stars(C.join)}</button>` : ''}${mine && !own ? html`<button class="btn" data-o="leave">مغادرة (${stars(C.leave)})</button>` : ''}${own && x.cap === C.cap ? html`<button class="btn" data-o="up">رفع السعة إلى ${C.capUp} (${stars(C.upgrade)})</button>` : ''}</div>
    <section class="card"><h2>الطلاب</h2>${mem.map(p => userLink(p.id, p, p.id === x.owner ? 'ممثل المؤسسة' : p.grade, html`<b class="n">${hm(wk(p))}</b>`))}</section></div>`);
  $$('[data-o]', root).forEach(b => { b.onclick = async () => { const o = b.dataset.o; if (o !== 'join' && !(await ask('تأكيد', o === 'leave' ? `ستُخصم ${stars(C.leave)} وتبقى ساعاتك السابقة للمؤسسة.` : `ستُخصم ${stars(C.upgrade)} من رصيدك.`))) return; if (await busy(b, () => schoolOp(S.uid, id, o), 'تم.')) one(root, id, alive, go); }; });
}
