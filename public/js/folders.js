// مجلدات الطالب: تجمع ملفاته وصوره ومقاطعه ورسوماته وملاحظاته حسب ما يختار، وهي اختيارية.
// قائمة المجلدات في settings.folders، والملاحظة تحمل folder في Firestore، والملف يحمله على الجهاز.
import { S, setting, saveSetting } from './store.js';
import { R, OpError } from './ops.js';
import { files } from './local.js';
import { getDocs, query, where, updateDoc, serverTimestamp } from './fb.js';
import { html, form, ask } from './ui.js';

export const TINTS = [['green', 'أخضر'], ['sea', 'أزرق'], ['sand', 'رملي'], ['coral', 'مرجاني'], ['plum', 'بنفسجي'], ['gold', 'ذهبي']];
export const MAX = 30;
export const folders = () => (Array.isArray(setting('folders')) ? setting('folders') : []).filter(f => f && /^[a-z0-9]{1,12}$/.test(f.id));
export const folderOf = id => folders().find(f => f.id === id) || null;
const newId = () => Date.now().toString(36).slice(-6) + Math.random().toString(36).slice(2, 6);

/** خيارات حقل «المجلد» في النماذج. */
export const folderField = (val = '') => ({ k: 'folder', label: 'المجلد', type: 'select', req: false, val, opts: [['', 'دون مجلد'], ...folders().map(f => [f.id, f.name])] });

/** شارة صغيرة باسم المجلد ولونه. */
export const folderTag = id => { const f = folderOf(id); return f ? html`<span class="ftag t-${f.tint}">${f.name}</span>` : ''; };

export function editFolder(f = null) {
  return new Promise(res => {
    const d = form(f ? 'تعديل المجلد' : 'مجلد جديد', [
      { k: 'name', label: 'اسم المجلد', max: 30, val: f?.name || '', ph: 'مثل: الرياضيات' },
      { k: 'tint', label: 'اللون', type: 'select', val: f?.tint || 'green', opts: TINTS },
    ], f ? 'حفظ' : 'إنشاء', async v => {
      const all = folders();
      if (!v.name) throw new OpError('اكتب اسماً للمجلد.');
      if (all.some(x => x.name === v.name && x.id !== f?.id)) throw new OpError('لديك مجلد بهذا الاسم.');
      if (!f && all.length >= MAX) throw new OpError(`الحد ${MAX} مجلداً. احذف مجلداً لا تحتاجه أولاً.`);
      const one = { id: f?.id || newId(), name: v.name, tint: TINTS.some(([k]) => k === v.tint) ? v.tint : 'green' };
      await saveSetting({ folders: f ? all.map(x => (x.id === f.id ? one : x)) : [...all, one] });
      res(one);
    });
    d.addEventListener('close', () => res(null));
  });
}

/** يحذف المجلد ويبقي ما فيه دون مجلد. */
export async function dropFolder(f) {
  if (!await ask(`حذف مجلد «${f.name}»؟`, 'لن يُحذف شيء مما فيه، وسيبقى في مكانه دون مجلد.', 'حذف المجلد', true)) return false;
  const notes = await getDocs(query(R.subs(S.uid, 'notes'), where('folder', '==', f.id)));
  await Promise.all(notes.docs.map(d => updateDoc(d.ref, { folder: '', at: serverTimestamp() }).catch(() => null)));
  for (const x of await files.all()) if (x.uid === S.uid && x.folder === f.id) await files.put({ ...x, folder: '' });
  await saveSetting({ folders: folders().filter(x => x.id !== f.id) });
  return true;
}

// ---- «احفظ في…»: نافذة واحدة في كل مكان يُحفظ فيه شيء من الملاحظات أو الملفات (2.6) ----
const LAST = 'madar.lastFolder';
export const lastFolder = () => { const v = localStorage.getItem(LAST); return v === '' || folderOf(v) ? v ?? null : null; };
const remember = id => localStorage.setItem(LAST, id);

/**
 * يعيد معرّف المجلد المختار، أو '' لـ«بدون مجلد»، أو null إن أُغلقت النافذة.
 * آخر مجلد استعمله الطالب يظهر أولاً، ومعها زر «مجلد جديد».
 */
export async function saveTo({ title = 'احفظ في…', current = null, go = 'حفظ' } = {}) {
  const { sheet, $, $$, put, icon } = await import('./ui.js');
  return new Promise(res => {
    let out = null;
    const d = sheet(title, html`<div class="stack sv-to"></div>`);
    const draw = () => {
      const last = lastFolder(), fs = folders(), first = fs.filter(f => f.id === last), rest = fs.filter(f => f.id !== last);
      const row = (id, name, tint, hint) => html`<button type="button" class="li sv-f ${id === current ? 'cur' : ''}" data-f="${id}"><span class="sv-ic ${tint ? `t-${tint}` : ''}">${icon('folder', 'sm')}</span><span class="grow">${name}${hint ? html`<small>${hint}</small>` : ''}</span>${id === current ? html`<span class="tag">هنا الآن</span>` : ''}</button>`;
      put($('.sv-to', d), html`<div class="card sv-list">${first.map(f => row(f.id, f.name, f.tint, 'آخر ما استعملته'))}${rest.map(f => row(f.id, f.name, f.tint))}${row('', 'بدون مجلد', '', last === '' ? 'آخر ما استعملته' : '')}</div>
        <button type="button" class="btn block" id="sv-new">${icon('plus', 'sm')}مجلد جديد</button>`);
      $$('[data-f]', d).forEach(b => { b.onclick = () => { out = b.dataset.f; remember(out); d.close(); }; });
      $('#sv-new', d).onclick = async () => { const f = await editFolder(); if (f) { out = f.id; remember(out); d.close(); } };
    };
    void go;
    d.addEventListener('close', () => res(out));
    draw();
  });
}

/** ينقل ملاحظات إلى مجلد (أو '' بلا مجلد). */
export async function moveNotes(ids, folder) {
  await Promise.all(ids.map(id => updateDoc(R.sub(S.uid, 'notes', id), { folder, at: serverTimestamp() })));
}
