import { S } from '../store.js';
import { R } from '../ops.js';
import { SUBJECTS } from '../econ.js';
import { query, orderBy, limit, onSnapshot, addDoc, setDoc, getDoc, deleteDoc, serverTimestamp } from '../fb.js';
import { $, html, put, head, empty, icon, ask, ago, share, download, form } from '../ui.js';
import { back } from '../parts.js';

export default async function (root, [id], { off, alive, go }) {
  if (id) return one(root, id, alive, go);
  let list = [], q = '';
  put(root, html`${head('الملاحظات', '', html`<button class="btn pri" id="new">${icon('plus', 'sm')}ملاحظة</button>`)}<div class="stack"><input id="q" placeholder="ابحث في ملاحظاتك" aria-label="بحث"><div id="c"></div></div>`);
  const draw = () => {
    const v = list.filter(n => !q || (n.title + n.body + n.subject).includes(q));
    put($('#c', root), v.length ? html`<div class="g2">${v.map(n => html`<a class="card" href="#/notes/${n.id}" style="text-decoration:none;color:inherit"><h3>${n.title}</h3><p class="mut sm">${n.body.slice(0, 110)}</p><small class="mut">${[n.subject, ago(n.at)].filter(Boolean).join('، ')}</small></a>`)}</div>` : empty('note', list.length ? 'لا نتائج' : 'لا ملاحظات بعد', 'اكتب القوانين والملخصات هنا وافتحها من أي جهاز.'));
  };
  $('#q', root).oninput = e => { q = e.target.value.trim(); draw(); };
  $('#new', root).onclick = () => form('ملاحظة جديدة', [{ k: 'title', label: 'العنوان', max: 120 }, { k: 'subject', label: 'المادة', type: 'select', req: false, opts: [['', 'دون مادة'], ...SUBJECTS] }], 'إنشاء', async v => { const r = await addDoc(R.subs(S.uid, 'notes'), { ...v, body: '', video: '', at: serverTimestamp() }); go('#/notes/' + r.id); });
  off(onSnapshot(query(R.subs(S.uid, 'notes'), orderBy('at', 'desc'), limit(200)), s => { list = s.docs.map(d => ({ id: d.id, ...d.data({ serverTimestamps: 'estimate' }) })); draw(); }));
}
async function one(root, id, alive, go) {
  const ref = R.sub(S.uid, 'notes', id), s = await getDoc(ref);
  if (!alive()) return;
  if (!s.exists()) { put(root, html`${back('#/notes', 'الملاحظات')}${empty('note', 'الملاحظة غير موجودة', 'ربما حُذفت.')}`); return; }
  const n = s.data();
  put(root, html`${back('#/notes', 'الملاحظات')}<form class="stack"><input name="title" required maxlength="120" value="${n.title}" aria-label="العنوان" style="font:700 1.3rem var(--disp)">
    <textarea name="body" rows="16" maxlength="30000" aria-label="نص الملاحظة" placeholder="ابدأ الكتابة">${n.body}</textarea>
    <div class="row sb"><span class="mut sm" id="st">آخر حفظ ${ago(n.at)}</span><div class="row">${n.video ? html`<a class="btn s" href="#/tube/${n.video}">${icon('video', 'sm')}المحاضرة</a>` : ''}<button type="button" class="btn s" id="sh">${icon('share', 'sm')}مشاركة</button><button type="button" class="btn s" id="dl">تنزيل</button><button type="button" class="btn s" id="rm">${icon('trash', 'sm')}حذف</button></div></div></form>`);
  const f = $('form', root); let t;
  const save = () => setDoc(ref, { ...n, title: f.elements.title.value.trim() || 'دون عنوان', body: f.elements.body.value, at: serverTimestamp() })
    .then(() => { const e = $('#st', root); if (e) e.textContent = 'محفوظة'; }, () => { const e = $('#st', root); if (e) e.textContent = 'تعذر الحفظ'; });
  // الحفظ تلقائي بعد توقف الكتابة
  f.oninput = () => { $('#st', root).textContent = 'جارٍ الحفظ…'; clearTimeout(t); t = setTimeout(save, 900); };
  f.onsubmit = e => e.preventDefault();
  $('#sh', root).onclick = () => share(`${f.elements.title.value}\n\n${f.elements.body.value}`);
  $('#dl', root).onclick = () => download(`${f.elements.title.value}.txt`, f.elements.body.value);
  $('#rm', root).onclick = async () => { if (await ask('حذف الملاحظة؟', 'لا يمكن استرجاعها.', 'حذف', true)) { clearTimeout(t); await deleteDoc(ref); go('#/notes'); } };
}
