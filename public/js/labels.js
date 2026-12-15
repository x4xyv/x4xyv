// أسماء الأزرار والعناوين التي يغيّرها المالك من داخل التطبيق، دون لوحة التحكم.
// مستند واحد config/labels: { map: { الاسم الأصلي: الاسم الجديد }, by, at } يقرأ منه التطبيق كله،
// ولا يكتبه إلا المالك (القواعد). التبديل يجري على نصوص الواجهة القصيرة وحدها، فلا يمس ما يكتبه الطلاب.
import { S, on } from './store.js';
import { db, doc, setDoc, addDoc, collection, serverTimestamp, onSnapshot } from './fb.js';

/** أطول نص يُعد اسماً. ما هو أطول فقرة لا اسم. */
const MAX = 48;
/** محتوى الطلاب وحقول الكتابة لا تُلمس. */
const SKIP = 'input, textarea, select, script, style, [contenteditable], [data-ugc], .ugc, .lbl-ed';
let map = {};
const orig = new WeakMap(), mine = new WeakMap();

const keyOf = t => t.replace(/\s+/g, ' ').trim();

/** يبدّل نص عقدة واحدة إن كان أصلها في القائمة، ويعيده إن حُذف منها. */
function swap(n) {
  const p = n.parentElement;
  if (!p || p.closest(SKIP)) return;
  // تغيّر النص من الواجهة نفسها بعد تبديلنا: هو الأصل الجديد
  if (mine.has(n) && mine.get(n) !== n.nodeValue) { orig.delete(n); mine.delete(n); }
  const base = orig.has(n) ? orig.get(n) : n.nodeValue, k = keyOf(base);
  if (!k || k.length > MAX) return;
  const v = map[k];
  if (v) {
    const out = base.replace(base.trim(), v);
    orig.set(n, base);
    if (n.nodeValue !== out) n.nodeValue = out;
    mine.set(n, out);
  } else if (orig.has(n)) {
    if (n.nodeValue !== base) n.nodeValue = base;
    orig.delete(n); mine.delete(n);
  }
}
function walk(root) {
  if (root.nodeType === 3) { swap(root); return; }
  if (root.nodeType !== 1 || root.closest?.(SKIP)) return;
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let n = w.nextNode(); n; n = w.nextNode()) swap(n);
}

let mo = null, had = false;
function apply() {
  const any = Object.keys(map).length > 0;
  if (!any && !had) return;
  had = any;
  walk(document.body);
  if (!mo) {
    mo = new MutationObserver(list => {
      for (const m of list) {
        if (m.type === 'characterData') swap(m.target);
        else m.addedNodes.forEach(walk);
      }
    });
    mo.observe(document.body, { childList: true, subtree: true, characterData: true });
  }
}

/** الاسم الأصلي لنص ظاهر الآن، إن كان مبدّلاً. */
export const originalOf = n => (orig.has(n) ? keyOf(orig.get(n)) : keyOf(n.nodeValue || ''));
export const labelMap = () => map;

let started = false;
export function watchLabels() {
  if (started) return;
  started = true;
  const go = () => {
    if (!S.uid) return;
    onSnapshot(doc(db, 'config', 'labels'), s => { map = s.data()?.map || {}; apply(); }, () => {});
  };
  if (S.uid) go(); else { const off = on('me', () => { if (S.uid) { off?.(); go(); } }); }
  on('role', paintFab);
}

async function save(next, act, detail) {
  await setDoc(doc(db, 'config', 'labels'), { map: next, by: S.uid, at: serverTimestamp() });
  await addDoc(collection(db, 'adminLog'), { by: S.uid, byName: S.me?.name || '', act, target: 'labels', detail: String(detail).slice(0, 500), at: serverTimestamp() });
}

// ---- وضع التعديل: للمالك وحده ----
const FAB_KEY = 'madar.lblFab';
export const editing = () => document.body.classList.contains('lbl-edit');
export const fabShown = () => localStorage.getItem(FAB_KEY) !== '0';
export function setFab(v) { localStorage.setItem(FAB_KEY, v ? '1' : '0'); paintFab(); }

/** أقرب عقدة نصية قصيرة تحت الإصبع، في الزر أو العنوان المضغوط. */
function textAt(el) {
  for (let e = el, i = 0; e && i < 5 && e !== document.body; e = e.parentElement, i++) {
    if (e.closest(SKIP)) return null;
    const w = document.createTreeWalker(e, NodeFilter.SHOW_TEXT);
    for (let n = w.nextNode(); n; n = w.nextNode()) {
      const k = originalOf(n);
      if (k && k.length <= MAX && !n.parentElement.closest(SKIP)) return n;
    }
  }
  return null;
}

async function editAt(n) {
  const { sheet, html, $, busy, ask } = await import('./ui.js');
  const k = originalOf(n), cur = map[k] || '';
  const d = sheet('تعديل الاسم', html`<form class="form lbl-ed">
    <p class="mut sm">الاسم الأصلي: <b>${k}</b>. يتغير في كل مكان يظهر فيه هذا الاسم، وعند كل الطلاب.</p>
    <label class="fld"><span>الاسم الجديد</span><input name="v" maxlength="${MAX}" required value="${cur || k}"></label>
    <div class="row sb">${cur ? html`<button type="button" class="btn" id="lbl-rs">استرجاع الاسم الأصلي</button>` : html`<span></span>`}<button class="btn pri">حفظ</button></div></form>`);
  $('input', d).select();
  $('form', d).onsubmit = async e => {
    e.preventDefault();
    const v = e.target.elements.v.value.replace(/\s+/g, ' ').trim();
    if (!v) return;
    const next = { ...map };
    if (v === k) delete next[k]; else next[k] = v;
    if (Object.keys(next).length > 400) return;
    if (await busy(e.submitter, () => save(next, 'تعديل اسم', `${k} ← ${v}`), 'حُفظ الاسم الجديد.')) d.close();
  };
  $('#lbl-rs', d)?.addEventListener('click', async e => {
    const b = e.currentTarget;
    if (!(await ask('استرجاع الاسم الأصلي؟', `«${cur}» يعود «${k}» في كل مكان.`, 'استرجاع'))) return;
    const next = { ...map }; delete next[k];
    if (await busy(b, () => save(next, 'استرجاع اسم', `${cur} ← ${k}`), 'عاد الاسم الأصلي.')) d.close();
  });
}

function onTap(e) {
  if (!editing() || e.target.closest('dialog, #lbl-bar, #lbl-fab')) return;
  const n = textAt(e.target);
  e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation();
  if (n) editAt(n);
}

export function toggleEditing(on = !editing()) {
  if (S.role !== 'owner') on = false;
  document.body.classList.toggle('lbl-edit', on);
  if (on) document.addEventListener('click', onTap, true); else document.removeEventListener('click', onTap, true);
  paintFab();
}

/** زر «تعديل» العائم: يظهر للمالك وحده، ويخفيه من لوحة التحكم إن شاء. */
function paintFab() {
  let f = document.getElementById('lbl-fab'), bar = document.getElementById('lbl-bar');
  const owner = S.role === 'owner';
  if (!owner && editing()) toggleEditing(false);
  if (!f && owner) {
    f = document.createElement('button');
    f.id = 'lbl-fab'; f.type = 'button'; f.setAttribute('aria-label', 'تعديل أسماء الواجهة');
    f.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16v4zM14 6l4 4"/></svg><span>تعديل</span>';
    f.onclick = () => toggleEditing();
    document.body.append(f);
  }
  if (f) f.hidden = !owner || (!fabShown() && !editing());
  if (f) f.classList.toggle('on', editing());
  if (editing() && !bar) {
    bar = document.createElement('div');
    bar.id = 'lbl-bar';
    bar.innerHTML = '<span>وضع تعديل الأسماء: اضغط أي زر أو عنوان لتغيير اسمه</span><button type="button">إنهاء</button>';
    bar.querySelector('button').onclick = () => toggleEditing(false);
    document.body.append(bar);
  } else if (!editing() && bar) bar.remove();
}
