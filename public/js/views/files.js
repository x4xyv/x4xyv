import { S, on } from '../store.js';
import { files, shrink } from '../local.js';
import { R, OpError } from '../ops.js';
import { SUBJECTS } from '../econ.js';
import { getDocs, query, where } from '../fb.js';
import { $, $$, html, put, head, empty, icon, busy, ask, choose, dateStr, ago, form, mmss, download, toast, sheet, bar } from '../ui.js';
import { makeZip, safeName } from '../zip.js';
import { back } from '../parts.js';
import { native, saveDownload } from '../native.js';
import { view, kindOf } from '../viewer.js';
import { shareFile } from '../pdf.js';
import { board } from '../board.js';
import { folders, folderOf, folderField, folderTag, editFolder, dropFolder, saveTo } from '../folders.js';

const KIND = { file: ['ملفات', 'file'], photo: ['توثيق الدراسة', 'camera'], draw: ['رسومات', 'pen'] };
const VID_MAX = 90, BIG = 250e6; // توثيق الفيديو حتى دقيقة ونصف
const where_ = `تُحفظ على هذا الجهاز فقط ولا تُرفع إلى الإنترنت. ${native ? 'حذف التطبيق يحذفها.' : 'مسح بيانات المتصفح يحذفها.'}`;

/** مدة المقطع وصورة مصغّرة منه. المدة NaN إن تعذرت قراءتها. */
export function probe(blob) {
  return new Promise(res => {
    const v = document.createElement('video'), u = URL.createObjectURL(blob);
    let dur = NaN, t;
    const end = thumb => { clearTimeout(t); v.removeAttribute('src'); v.load(); URL.revokeObjectURL(u); res({ dur, thumb }); };
    t = setTimeout(() => end(null), 12000);
    v.muted = true; v.playsInline = true; v.preload = 'metadata';
    v.onerror = () => end(null);
    v.onloadedmetadata = () => {
      // مقاطع المتصفح المسجّلة لا تعرف مدتها حتى نقفز إلى نهايتها
      if (v.duration === Infinity) { v.currentTime = 1e7; v.ontimeupdate = () => { v.ontimeupdate = null; dur = v.duration; v.currentTime = Math.min(.5, dur / 2); }; return; }
      dur = v.duration; v.currentTime = Math.min(.5, dur / 2 || 0);
    };
    v.onseeked = () => {
      if (!Number.isFinite(dur) || !v.videoWidth) return;
      const c = document.createElement('canvas'), k = Math.min(1, 480 / v.videoWidth);
      c.width = Math.round(v.videoWidth * k); c.height = Math.round(v.videoHeight * k);
      c.getContext('2d').drawImage(v, 0, 0, c.width, c.height);
      c.toBlob(b => end(b), 'image/jpeg', .75);
    };
    v.src = u;
  });
}

const typeName = f => ({ pdf: 'PDF', image: f.kind === 'draw' ? 'رسم' : 'صورة', video: 'فيديو', file: 'ملف' })[kindOf(f.blob)];

export default async function (root, [tab = 'file', fid = '', sec = ''], { off, alive, go }) {
  if (tab === 'folder') return folderPage(root, fid, sec, { off, alive, go });
  if (!KIND[tab]) tab = 'file';
  let urls = [];
  const free = () => { urls.forEach(u => URL.revokeObjectURL(u)); urls = []; };
  off(free);
  put(root, html`${head('ملفاتي', where_)}
    <section class="fd-strip" id="fs" aria-label="المجلدات"></section>
    <div class="seg">${Object.entries(KIND).map(([k, [t, ic]]) => html`<a href="#/files/${k}" ${k === tab ? 'aria-current' : ''}>${icon(ic, 'sm')}${t}</a>`)}</div>
    <div class="stack"><div class="fl-add">${addBar(tab)}</div><div id="c"></div></div>`);
  const strip = () => strip_(root, go);
  strip(); off(on('priv', strip));

  async function draw() {
    const all = (await files.all()).filter(f => f.uid === S.uid && f.kind === tab).sort((a, b) => b.at - a.at);
    if (!alive()) return;
    free();
    put($('#c', root), all.length ? grid(all, u => urls.push(u))
      : empty(KIND[tab][1], 'لا شيء هنا بعد', { file: 'أضف ملازمك وكتبك وصورك ومقاطعك، وافتحها داخل التطبيق دون إنترنت.', photo: 'التقط صورة لدفترك أو صوّر مقطعاً قصيراً بعد كل جلسة، وراقب سجلك يكبر.', draw: 'ارسم مخططاً أو حل مسألة بإصبعك، أو ارسم فوق صورة.' }[tab]));
    bindGrid(root, all, draw);
  }
  wireAdd(root, tab, '', draw);
  await draw();
}

// ---- المجلدات ----
async function strip_(root, go) {
  const fs = folders(), box = $('#fs', root);
  if (!box) return;
  const n = new Map();
  for (const f of await files.all()) if (f.uid === S.uid) { const k = folderOf(f.folder) ? f.folder : 'none'; n.set(k, (n.get(k) || 0) + 1); }
  put(box, html`<div class="row sb"><h2>المجلدات</h2>${fs.length ? '' : html`<small class="mut">اختيارية: رتّب ملفاتك وملاحظاتك حسب المادة</small>`}</div>
    <div class="fd-row">${fs.map(f => html`<a class="fd t-${f.tint}" href="#/files/folder/${f.id}"><span class="fd-ic">${icon('folder')}</span><b>${f.name}</b><small>${n.get(f.id) ? `${n.get(f.id)} ملف` : 'مجلد'}</small></a>`)}
    <a class="fd none" href="#/files/folder/none"><span class="fd-ic">${icon('file')}</span><b>بدون مجلد</b><small>${n.get('none') ? `${n.get('none')} ملف` : 'ما ليس في مجلد'}</small></a>
    <button class="fd new" id="nf"><span class="fd-ic">${icon('plus')}</span><b>مجلد جديد</b><small>مثل: الرياضيات</small></button></div>`);
  $('#nf', box).onclick = async () => { const f = await editFolder(); if (f) go(`#/files/folder/${f.id}`); };
}

const NONE = { id: 'none', name: 'بدون مجلد', tint: '' };
const inFolder = (x, fid) => (fid === 'none' ? !folderOf(x.folder) : x.folder === fid);

async function folderPage(root, fid, sec, { off, alive, go }) {
  const f = fid === 'none' ? NONE : folderOf(fid);
  if (!f) { put(root, html`${back('#/files', 'ملفاتي')}${empty('folder', 'المجلد غير موجود', 'ربما حذفته.')}`); return; }
  const tab = KIND[sec] ? sec : 'file', dest = fid === 'none' ? '' : fid;
  let urls = [];
  off(() => urls.forEach(u => URL.revokeObjectURL(u)));
  put(root, html`${back('#/files', 'ملفاتي')}
    <header class="vh fd-head ${f.tint ? `t-${f.tint}` : 'none'}"><span class="fd-ic">${icon(fid === 'none' ? 'file' : 'folder')}</span><div><h1>${f.name}</h1><p id="cnt">…</p></div>
      <div class="row nw"><button class="ib" id="zip" aria-label="تنزيل المجلد أو مشاركته">${icon('download')}</button>${fid === 'none' ? '' : html`<button class="ib" id="ed" aria-label="تعديل المجلد">${icon('edit')}</button><button class="ib" id="rm" aria-label="حذف المجلد">${icon('trash')}</button>`}</div></header>
    <div class="seg">${Object.entries(KIND).map(([k, [t, ic]]) => html`<a href="#/files/folder/${fid}/${k}" ${k === tab ? 'aria-current' : ''}>${icon(ic, 'sm')}${t}<span class="n sc" data-k="${k}"></span></a>`)}</div>
    <div class="stack"><div class="fl-add">${addBar(tab, true)}</div><div id="c"></div></div>`);
  const notesIn = async () => {
    const q = fid === 'none' ? null : await getDocs(query(R.subs(S.uid, 'notes'), where('folder', '==', fid))).catch(() => null);
    return q ? q.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => (b.at?.toMillis?.() || 0) - (a.at?.toMillis?.() || 0)) : [];
  };
  async function draw() {
    const [all, ns] = await Promise.all([files.all(), notesIn()]);
    if (!alive()) return;
    const here = all.filter(x => x.uid === S.uid && inFolder(x, fid)), mine = here.filter(x => x.kind === tab).sort((a, b) => b.at - a.at);
    urls.forEach(u => URL.revokeObjectURL(u)); urls = [];
    $$('.sc', root).forEach(e => { const k = here.filter(x => x.kind === e.dataset.k).length; e.textContent = k ? ` ${k}` : ''; });
    $('#cnt', root).textContent = here.length || ns.length ? [here.length && `${here.length} ملف`, ns.length && `${ns.length} ملاحظة`].filter(Boolean).join(' · ') : 'فارغ';
    put($('#c', root), html`${mine.length ? grid(mine, u => urls.push(u), true) : empty(KIND[tab][1], 'لا شيء في هذا القسم', fid === 'none' ? 'هنا ما ليس في أي مجلد.' : 'أضف من الزر أعلاه، أو انقل إليه من زر «⋯» في أي ملف.')}
      ${ns.length && tab === 'file' ? html`<section class="stack"><div class="row sb"><h2>الملاحظات</h2><a class="btn s" href="#/notes/f/${fid}">عرض الكل</a></div><div class="card">${ns.slice(0, 5).map(n => html`<a class="li" href="#/notes/${n.id}"><span class="grow"><b>${n.title}</b><small>${n.subject || ''}</small></span></a>`)}</div></section>` : ''}`);
    bindGrid(root, mine, draw);
  }
  $('#ed', root)?.addEventListener('click', async () => { if (await editFolder(f)) folderPage(root, fid, tab, { off, alive, go }); });
  $('#rm', root)?.addEventListener('click', async () => { if (await busy(null, () => dropFolder(f)) === true) go('#/files'); });
  $('#zip', root).onclick = async () => {
    const all = (await files.all()).filter(x => x.uid === S.uid && inFolder(x, fid)), ns = await notesIn();
    if (!all.length && !ns.length) { toast('المجلد فارغ.', true); return; }
    exportZip(f.name, all, ns);
  };
  wireAdd(root, tab, dest, draw);
  await draw();
}

/** اسم الملف بامتداده الصحيح، داخل ZIP وعند المشاركة. */
export const fileName = f => {
  const k = kindOf(f.blob);
  return /\.\w{2,4}$/.test(f.name) ? f.name : `${f.name}.${{ pdf: 'pdf', image: f.blob.type === 'image/png' ? 'png' : f.blob.type === 'image/webp' ? 'webp' : 'jpg', video: f.blob.type.split('/')[1]?.split(';')[0] || 'mp4' }[k] || 'bin'}`;
};

/** المجلد كاملاً ملفاً مضغوطاً: في داخله مجلد لكل قسم، والرسومات صور، والتوثيق بصيغته، والملاحظات نصوص. */
async function exportZip(name, all, notes) {
  const how = await choose(`تنزيل «${name}»`, `${all.length} ملف${notes.length ? ` و${notes.length} ملاحظة` : ''} في ملف مضغوط ZIP، وفي داخله مجلد لكل قسم.`, [['save', native ? 'حفظ في التنزيلات' : 'تنزيل', 'pri'], ['share', 'مشاركة']]);
  if (!how) return;
  const root = safeName(name), stamp = dateStr(Date.now()).replace(/\//g, '-');
  const entries = [
    ...all.map(f => ({ path: `${root}/${KIND[f.kind]?.[0] || 'ملفات'}/${safeName(fileName(f))}`, blob: f.blob, at: f.at })),
    ...notes.map(n => ({ path: `${root}/الملاحظات/${safeName(n.title)}.txt`, blob: new Blob([`${n.title}\n${n.subject ? `${n.subject}\n` : ''}\n${n.body || ''}`], { type: 'text/plain;charset=utf-8' }), at: n.at?.toMillis?.() })),
  ];
  const d = sheet('تجهيز الملف المضغوط', html`<div class="stack zp"><p class="mut sm">لا تغلق التطبيق حتى ينتهي.</p><div class="zp-bar">${bar(0)}</div><p class="n zp-t">0%</p></div>`);
  const fill = $('.zp-bar i', d), pct = $('.zp-t', d);
  let zip;
  try {
    zip = await makeZip(entries, p => { const v = Math.round(p * 100); if (fill) fill.style.width = `${v}%`; if (pct) pct.textContent = `${v}%`; });
  } catch (e) { d.close(); toast(e?.message === 'too-big' ? 'المجلد أكبر من 4 غيغابايت. قسّمه إلى مجلدين.' : 'تعذر تجهيز الملف المضغوط.', true); return; }
  d.close();
  const file = `${root} ${stamp}.zip`;
  if (how === 'share') { await busy(null, async () => { if (!await shareFile(file, zip)) { download(file, zip); toast('جهازك لا يشارك الملفات من هنا، فحفظناه لك.'); } }); return; }
  if (native) { const at = await busy(null, () => saveDownload(file, zip)); if (at) toast(`حُفظ في ${at}.`); return; }
  download(file, zip);
}

// ---- الإضافة ----
function addBar(tab, inFolder = false) {
  if (tab === 'draw') return html`<button class="btn pri" id="dr">${icon('pen', 'sm')}رسم جديد</button><label class="btn">${icon('image', 'sm')}ارسم على صورة<input type="file" hidden id="di" accept="image/*"></label>`;
  if (tab === 'photo') return html`<label class="btn pri">${icon('camera', 'sm')}صورة<input type="file" hidden id="ph" accept="image/*" capture="environment"></label><label class="btn pri">${icon('video', 'sm')}فيديو حتى 1:30<input type="file" hidden id="vi" accept="video/*" capture="environment"></label><small class="mut">مقطع التوثيق لا يتجاوز دقيقة ونصف.</small>`;
  return html`<label class="btn pri">${icon('plus', 'sm')}${inFolder ? 'إضافة إلى المجلد' : 'إضافة ملف'}<input type="file" hidden id="fi" accept="application/pdf,image/*,video/*" multiple></label><small class="mut">PDF وصور ومقاطع فيديو، وتُفتح كلها داخل التطبيق.</small>`;
}

function wireAdd(root, tab, folder, done) {
  const subject = SUBJECTS.includes(S.live?.subject) ? S.live.subject : '';
  const put_ = (blob, name, kind, extra = {}) => files.put({ id: crypto.randomUUID(), uid: S.uid, blob, name: name.slice(0, 80), kind, subject, folder, at: Date.now(), ...extra });
  const video = async (f, kind, limit) => {
    if (f.size > BIG) throw new OpError('المقطع أكبر من 250 ميغابايت.');
    const { dur, thumb } = await probe(f);
    if (limit && !Number.isFinite(dur)) throw new OpError('تعذرت قراءة مدة المقطع. صوّره من جديد بكاميرا الهاتف.');
    if (limit && dur > limit + .5) throw new OpError(`مدة المقطع ${mmss(Math.round(dur))}، والحد دقيقة ونصف. صوّر مقطعاً أقصر.`);
    await put_(f, kind === 'photo' ? `توثيق بالفيديو ${dateStr(Date.now())}` : f.name, kind, { dur: Number.isFinite(dur) ? Math.round(dur) : 0, thumb });
  };
  const pick = (sel, fn, ok) => $(sel, root)?.addEventListener('change', e => {
    const list = [...e.target.files]; e.target.value = '';
    if (list.length) busy(null, async () => { for (const f of list) await fn(f); done(); }, ok);
  });
  pick('#fi', async f => {
    const k = kindOf(f);
    if (k === 'video') return video(f, 'file', 0);
    if (k === 'file') throw new OpError(`«${f.name}» ليس PDF ولا صورة ولا فيديو.`);
    if (f.size > 80e6) throw new OpError(`«${f.name}» أكبر من 80 ميغابايت.`);
    return put_(f, f.name, 'file');
  }, 'حُفظ على جهازك.');
  pick('#ph', async f => put_(await shrink(f), `توثيق ${dateStr(Date.now())}`, 'photo'), 'وُثّقت دراستك.');
  pick('#vi', f => video(f, 'photo', VID_MAX), 'وُثّقت دراستك بالفيديو.');
  const save = async b => { if (b) { await put_(b, `رسم ${dateStr(Date.now())}`, 'draw'); toast('حُفظ الرسم.'); done(); } };
  $('#dr', root)?.addEventListener('click', async () => save(await board()));
  pick('#di', async f => save(await board({ title: 'رسم على صورة', bg: f })));
}

// ---- الشبكة ----
function grid(all, keep, inFolder = false) {
  const url = b => { const u = URL.createObjectURL(b); keep(u); return u; };
  return html`<div class="fl-grid">${all.map(f => {
    const k = kindOf(f.blob);
    const pic = k === 'image' ? html`<img src="${url(f.blob)}" alt="" loading="lazy">` : k === 'video' && f.thumb ? html`<img src="${url(f.thumb)}" alt="" loading="lazy">` : html`<span class="fl-ph">${icon(k === 'pdf' ? 'pdf' : k === 'video' ? 'video' : 'file', 'lg')}</span>`;
    return html`<div class="fl"><button class="fl-o" data-o="${f.id}" aria-label="فتح ${f.name}"><span class="fl-pic k-${k}">${pic}${k === 'video' ? html`<i class="fl-play">${icon('play', 'sm')}</i>` : ''}<i class="fl-type">${k === 'video' && f.dur ? mmss(f.dur) : typeName(f)}</i></span>
      <b>${f.name}</b><small>${[f.subject, dateStr(f.at)].filter(Boolean).join(' · ')}</small></button>
      ${inFolder ? '' : folderTag(f.folder)}<button class="ib fl-m" data-m="${f.id}" aria-label="خيارات ${f.name}">⋯</button></div>`;
  })}</div>`;
}

function bindGrid(root, all, draw) {
  const F = id => all.find(f => f.id === id);
  const open = f => view(/\.\w{2,4}$/.test(f.name) || kindOf(f.blob) !== 'pdf' ? f.name : `${f.name}.pdf`, f.blob, { sub: [f.subject, dateStr(f.at)].filter(Boolean).join(' · ') });
  $$('[data-o]', root).forEach(b => { b.onclick = () => open(F(b.dataset.o)); });
  $$('[data-m]', root).forEach(b => {
    b.onclick = async () => {
      const f = F(b.dataset.m), k = kindOf(f.blob);
      const a = await choose(f.name, [typeName(f), f.subject, folderOf(f.folder)?.name].filter(Boolean).join(' · '), [['open', 'فتح', 'pri'], ['move', 'انقل إلى…'], ['edit', 'تعديل الاسم والمادة والمجلد'], ...(k === 'image' ? [['draw', 'ارسم عليها']] : []), ['share', 'مشاركة'], ['save', 'حفظ في ذاكرة الهاتف'], ['del', 'حذف', 'danger']]);
      const name = fileName(f);
      if (a === 'open') open(f);
      if (a === 'move') { const to = await saveTo({ title: 'انقل إلى…', current: folderOf(f.folder) ? f.folder : '' }); if (to !== null) { await files.put({ ...f, folder: to }); toast(to ? `نُقل إلى «${folderOf(to)?.name}».` : 'نُقل إلى «بدون مجلد».'); draw(); } }
      if (a === 'edit') form('تعديل الملف', [{ k: 'name', label: 'الاسم', max: 80, val: f.name }, { k: 'subject', label: 'المادة', type: 'select', req: false, val: f.subject, opts: [['', 'دون مادة'], ...SUBJECTS] }, folderField(folderOf(f.folder) ? f.folder : '')], 'حفظ', async v => { await files.put({ ...f, ...v }); draw(); });
      if (a === 'draw') { const out = await board({ title: 'رسم على صورة', bg: f.blob }); if (out) { await files.put({ id: crypto.randomUUID(), uid: S.uid, blob: out, name: `${f.name} (مرسوم)`.slice(0, 80), kind: 'draw', subject: f.subject, folder: f.folder || '', at: Date.now() }); toast('حُفظ الرسم في «رسومات».'); draw(); } }
      if (a === 'share') busy(null, async () => { if (!await shareFile(name, f.blob)) { download(name, f.blob); toast('جهازك لا يشارك الملفات من هنا، فحفظناه لك.'); } });
      if (a === 'save') download(name, f.blob);
      if (a === 'del' && await ask('حذف الملف؟', f.name, 'حذف', true)) { await files.del(f.id); draw(); }
    };
  });
}
