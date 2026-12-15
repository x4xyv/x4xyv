import { S, on } from '../store.js';
import { R } from '../ops.js';
import { SUBJECTS } from '../econ.js';
import { query, orderBy, limit, onSnapshot, addDoc, setDoc, getDoc, deleteDoc, serverTimestamp } from '../fb.js';
import { $, $$, html, put, head, empty, icon, ask, ago, share, download, form, busy, toast, dateStr, longPress } from '../ui.js';
import { back } from '../parts.js';
import { notePdf, pdfName, shareFile } from '../pdf.js';
import { folders, folderOf, folderTag, editFolder, saveTo, moveNotes } from '../folders.js';

// لون ثابت لكل مادة يميّز بطاقاتها
const hueOf = s => { let h = 0; for (const c of s || '') h = (h * 31 + c.charCodeAt(0)) % 360; return s ? h : 150; };
const words = t => (t.trim().match(/\S+/g) || []).length;
const KEEP = n => ({ title: n.title, body: n.body, subject: n.subject || '', video: n.video || '', ...(n.folder ? { folder: n.folder } : {}) });

export default async function (root, [id, arg], { off, alive, go }) {
  if (id === 'f') return list(root, arg || '', { off, go });
  if (id) return one(root, id, alive, go, off);
  return list(root, '', { off, go });
}

function list(root, fid, { off, go }) {
  let all = [], q = '', loaded = false, pick = null; // pick: الملاحظات المحددة في وضع التحديد
  put(root, html`${head('الملاحظات', 'ملخصاتك وقوانينك في مكان واحد، وتُنزَّل PDF بهوية مدار.', html`<button class="btn pri" id="new">${icon('plus', 'sm')}ملاحظة</button>`)}
    <div class="stack"><label class="srch">${icon('search', 'sm')}<input id="q" type="search" placeholder="ابحث في عناوين ملاحظاتك ونصوصها" aria-label="بحث"></label>
    <div class="chips fchips" id="fc"></div><div id="c"><div class="nt-grid">${[1, 2, 3, 4].map(() => html`<div class="sk nt-sk"></div>`)}</div></div></div>`);
  const chips = () => {
    const fs = folders();
    put($('#fc', root), html`<a class="chip" href="#/notes" ${fid ? '' : 'aria-current="true"'}>الكل</a>${fs.map(f => html`<a class="chip fchip t-${f.tint}" href="#/notes/f/${f.id}" ${fid === f.id ? 'aria-current="true"' : ''}>${icon('folder', 'sm')}${f.name}</a>`)}${fs.length ? html`<a class="chip" href="#/notes/f/none" ${fid === 'none' ? 'aria-current="true"' : ''}>بدون مجلد</a>` : ''}<button class="chip ghost" id="nf">${icon('plus', 'sm')}مجلد</button><button class="chip ghost" id="sel">${icon('check', 'sm')}تحديد</button>`);
    $('#sel', root).onclick = () => { pick = pick ? null : new Set(); draw(); };
    $('#nf', root).onclick = async () => { const f = await editFolder(); if (f) go(`#/notes/f/${f.id}`); };
  };
  const draw = () => {
    if (!loaded) return;
    const v = all.filter(n => (!fid || (fid === 'none' ? !folderOf(n.folder) : n.folder === fid)) && (!q || `${n.title} ${n.body} ${n.subject}`.includes(q)));
    const f = folderOf(fid);
    put($('#c', root), v.length ? html`${pick ? html`<div class="nt-pick"><span><b class="n">${pick.size}</b> محددة</span><button class="btn s ghost" id="pa">${pick.size === v.length ? 'إلغاء الكل' : 'تحديد الكل'}</button><button class="btn s pri" id="pm" ${pick.size ? '' : 'disabled'}>${icon('folder', 'sm')}انقل إلى…</button><button class="btn s" id="px">إلغاء</button></div>` : ''}<div class="nt-grid ${pick ? 'picking' : ''}">${v.map(n => html`<a class="nt-card ${pick?.has(n.id) ? 'on' : ''}" href="#/notes/${n.id}" data-n="${n.id}" style="--h:${hueOf(n.subject)}">
        <b>${n.title}</b><p>${n.body.slice(0, 160) || 'ملاحظة فارغة'}</p>
        <footer>${n.subject ? html`<span class="nt-sub">${n.subject}</span>` : ''}${fid ? '' : folderTag(n.folder)}${n.video ? html`<span class="nt-v" title="من محاضرة">${icon('video', 'sm')}</span>` : ''}<small>${ago(n.at)}</small></footer></a>`)}</div>`
      : empty('note', all.length ? (q ? 'لا نتائج' : f ? `مجلد «${f.name}» فارغ` : 'لا ملاحظات هنا') : 'لا ملاحظات بعد', q ? 'جرّب كلمة أخرى.' : f ? 'اضغط مطولاً على أي ملاحظة واختر «انقل إلى…».' : 'اكتب القوانين والملخصات هنا وافتحها من أي جهاز.'));
    // الضغط المطول ينقل الملاحظة، وفي وضع التحديد تُحدَّد بلمسة
    $$('[data-n]', root).forEach(a => {
      a.addEventListener('click', e => { if (!pick) return; e.preventDefault(); const k = a.dataset.n; if (pick.has(k)) pick.delete(k); else pick.add(k); draw(); });
      longPress(a, async () => {
        if (pick) { pick.add(a.dataset.n); draw(); return; }
        const n = all.find(x => x.id === a.dataset.n), to = await saveTo({ title: 'انقل إلى…', current: folderOf(n?.folder) ? n.folder : '' });
        if (to !== null && n) busy(null, () => moveNotes([n.id], to), to ? `نُقلت إلى «${folderOf(to)?.name}».` : 'نُقلت إلى «بدون مجلد».');
      });
    });
    $('#pa', root)?.addEventListener('click', () => { pick = pick.size === v.length ? new Set() : new Set(v.map(n => n.id)); draw(); });
    $('#px', root)?.addEventListener('click', () => { pick = null; draw(); });
    $('#pm', root)?.addEventListener('click', async e => {
      const b = e.currentTarget, to = await saveTo({ title: `انقل ${pick.size} ملاحظات إلى…` });
      if (to === null) return;
      if (await busy(b, () => moveNotes([...pick], to), to ? `نُقلت إلى «${folderOf(to)?.name}».` : 'نُقلت إلى «بدون مجلد».')) { pick = null; draw(); }
    });
  };
  chips(); off(on('priv', () => { chips(); draw(); }));
  $('#q', root).oninput = e => { q = e.target.value.trim(); draw(); };
  $('#new', root).onclick = () => form('ملاحظة جديدة', [
    { k: 'title', label: 'العنوان', max: 120 },
    { k: 'subject', label: 'المادة', type: 'select', req: false, opts: [['', 'دون مادة'], ...SUBJECTS] },
  ], 'إنشاء', async v => {
    // داخل مجلد تُحفظ فيه مباشرة، وإلا تُسأل «احفظ في…»
    if (!fid || fid === 'none') { const to = await saveTo(); if (to === null) return false; v.folder = to; } else v.folder = folderOf(fid) ? fid : '';
    const r = await addDoc(R.subs(S.uid, 'notes'), { title: v.title, subject: v.subject, body: '', video: '', ...(v.folder ? { folder: v.folder } : {}), at: serverTimestamp() });
    go('#/notes/' + r.id);
  });
  off(onSnapshot(query(R.subs(S.uid, 'notes'), orderBy('at', 'desc'), limit(300)), s => { all = s.docs.map(d => ({ id: d.id, ...d.data({ serverTimestamps: 'estimate' }) })); loaded = true; draw(); }));
}

async function one(root, id, alive, go, off) {
  const ref = R.sub(S.uid, 'notes', id), s = await getDoc(ref);
  if (!alive()) return;
  if (!s.exists()) { put(root, html`${back('#/notes', 'الملاحظات')}${empty('note', 'الملاحظة غير موجودة', 'ربما حُذفت.')}`); return; }
  const n = KEEP(s.data()), at = s.data().at;
  const sel = (k, opts, v) => html`<select name="${k}" aria-label="${k === 'subject' ? 'المادة' : 'المجلد'}">${opts.map(([ov, ol]) => html`<option value="${ov}" ${ov === v ? 'selected' : ''}>${ol}</option>`)}</select>`;
  put(root, html`${back(n.folder && folderOf(n.folder) ? `#/notes/f/${n.folder}` : '#/notes', 'الملاحظات')}
    <form class="nt-ed" style="--h:${hueOf(n.subject)}">
      <input name="title" class="nt-title" required maxlength="120" value="${n.title}" aria-label="العنوان" placeholder="عنوان الملاحظة">
      <div class="nt-meta"><label>${icon('note', 'sm')}${sel('subject', [['', 'دون مادة'], ...SUBJECTS.map(x => [x, x])], n.subject)}</label>
        <label>${icon('folder', 'sm')}${sel('folder', [['', 'دون مجلد'], ...folders().map(f => [f.id, f.name])], folderOf(n.folder) ? n.folder : '')}</label>
        ${n.video ? html`<a class="chip" href="#/tube/${n.video}">${icon('video', 'sm')}المحاضرة</a>` : ''}</div>
      <textarea name="body" class="nt-body" maxlength="30000" aria-label="نص الملاحظة" placeholder="ابدأ الكتابة…">${n.body}</textarea>
      <div class="nt-st"><span id="wc"></span><span id="st">آخر حفظ ${ago(at)}</span></div>
    </form>
    <div class="nt-act">
      <button type="button" class="btn pri" id="pdf">${icon('download', 'sm')}تنزيل PDF</button>
      <button type="button" class="btn" id="spdf">${icon('share', 'sm')}مشاركة PDF</button>
      <button type="button" class="btn" id="sh">${icon('link', 'sm')}مشاركة النص</button>
      <button type="button" class="btn ghost danger" id="rm">${icon('trash', 'sm')}حذف</button>
    </div>`);
  const f = $('form', root), body = f.elements.body; let t;
  const grow = () => { body.style.height = 'auto'; body.style.height = `${Math.max(320, body.scrollHeight + 4)}px`; $('#wc', root).textContent = `${words(body.value)} كلمة`; };
  const cur = () => ({ title: f.elements.title.value.trim() || 'دون عنوان', body: body.value, subject: f.elements.subject.value, video: n.video, ...(f.elements.folder.value ? { folder: f.elements.folder.value } : {}) });
  const save = () => { t = null; return setDoc(ref, { ...cur(), at: serverTimestamp() })
    .then(() => { const e = $('#st', root); if (e) e.textContent = 'محفوظة'; }, () => { const e = $('#st', root); if (e) e.textContent = 'تعذر الحفظ'; }); };
  const later = ms => { $('#st', root).textContent = 'جارٍ الحفظ…'; clearTimeout(t); t = setTimeout(save, ms); };
  // الحفظ تلقائي بعد توقف الكتابة، وفوراً عند تغيير المادة أو المجلد
  f.oninput = e => { if (e.target === body) grow(); if (e.target.tagName !== 'SELECT') later(900); };
  f.onchange = e => { if (e.target.tagName === 'SELECT') { f.style.setProperty('--h', hueOf(f.elements.subject.value)); later(0); } };
  f.onsubmit = e => e.preventDefault();
  off(() => { if (t) { clearTimeout(t); save(); } });
  grow();
  const pdf = () => { const c = cur(); return notePdf({ title: c.title, body: c.body, subject: c.subject, date: dateStr(Date.now()), by: S.me?.name || '' }); };
  $('#pdf', root).onclick = e => busy(e.currentTarget, async () => download(pdfName(cur().title), await pdf()));
  $('#spdf', root).onclick = e => busy(e.currentTarget, async () => { const b = await pdf(), name = pdfName(cur().title); if (!await shareFile(name, b, cur().title)) { download(name, b); toast('جهازك لا يشارك الملفات من هنا، فنزّلناه لك.'); } });
  $('#sh', root).onclick = () => share(`${cur().title}\n\n${body.value}`);
  $('#rm', root).onclick = async () => { if (await ask('حذف الملاحظة؟', 'لا يمكن استرجاعها.', 'حذف', true)) { clearTimeout(t); t = null; await deleteDoc(ref); go('#/notes'); } };
}
