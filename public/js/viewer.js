// قارئ الملفات داخل مدار: PDF والصور والفيديو في شاشة كاملة، دون الخروج من التطبيق.
import { $, html, put, icon, toast, download } from './ui.js';
import { shareFile } from './pdf.js';
import { native, openFile } from './native.js';

const PDFJS = '/vendor/pdfjs/';
let lib;
async function pdfjs() {
  if (!lib) {
    lib = import(`${PDFJS}pdf.min.js`).then(m => { m.GlobalWorkerOptions.workerSrc = `${PDFJS}pdf.worker.min.js`; return m; });
    lib.catch(() => { lib = null; });
  }
  return lib;
}

export const kindOf = blob => blob.type === 'application/pdf' ? 'pdf' : blob.type.startsWith('image/') ? 'image' : blob.type.startsWith('video/') ? 'video' : 'file';

/** يفتح الملف في القارئ. name: اسم الملف كما يظهر، ويُستعمل عند الحفظ والمشاركة. */
export function view(name, blob, { sub = '' } = {}) {
  const kind = kindOf(blob), url = URL.createObjectURL(blob);
  const d = document.createElement('dialog');
  d.className = `viewer v-${kind}`;
  d.setAttribute('aria-label', name);
  put(d, html`<header class="vw-bar">
      <button class="ib" data-close aria-label="إغلاق">${icon('x')}</button>
      <div class="vw-t"><b>${name}</b>${sub ? html`<small>${sub}</small>` : ''}</div>
      <button class="ib" id="vs" aria-label="مشاركة">${icon('share')}</button>
      <button class="ib" id="vd" aria-label="حفظ على الجهاز">${icon('download')}</button>
      ${native ? html`<button class="ib" id="vo" aria-label="فتح بتطبيق آخر">${icon('out')}</button>` : ''}
    </header>
    <div class="vw-body"></div>
    ${kind === 'pdf' ? html`<footer class="vw-foot"><button class="ib" id="zo" aria-label="تصغير">${icon('minus')}</button><span id="pg" aria-live="polite">…</span><button class="ib" id="zi" aria-label="تكبير">${icon('plus')}</button></footer>` : ''}`);
  document.body.append(d);
  const body = $('.vw-body', d);
  let stop = () => {};
  d.addEventListener('click', e => { if (e.target.closest('[data-close]')) d.close(); });
  d.addEventListener('close', () => { stop(); URL.revokeObjectURL(url); d.remove(); });
  $('#vd', d).onclick = () => download(name, blob);
  $('#vo', d)?.addEventListener('click', () => openFile(name, blob).catch(e => toast(e?.code ? e.message : 'لا يوجد تطبيق يفتح هذا الملف.', true)));
  $('#vs', d).onclick = () => shareFile(name, blob).then(ok => ok || download(name, blob), () => toast('تعذرت المشاركة.', true));
  d.showModal();

  if (kind === 'image') stop = zoomable(body, url, name);
  else if (kind === 'video') put(body, html`<video src="${url}" controls playsinline preload="metadata"></video>`);
  else if (kind === 'pdf') pdfPages(d, body, blob).then(s => { stop = s; }, e => {
    console.info('pdf', e?.message); // ملف تالف أو محمي: ليس خطأ في التطبيق
    put(body, html`<div class="vw-err">${icon('file', 'lg')}<b>تعذر عرض هذا الملف</b><p>قد يكون تالفاً أو محمياً بكلمة مرور. يمكنك حفظه وفتحه بتطبيق آخر.</p></div>`);
    $('.vw-foot', d)?.remove();
  });
  else put(body, html`<div class="vw-err">${icon('file', 'lg')}<b>لا يُعرض هذا النوع هنا</b><p>احفظه على جهازك وافتحه بالتطبيق المناسب.</p></div>`);
  return d;
}

// ---- PDF ----
async function pdfPages(d, body, blob) {
  put(body, html`<div class="vw-load"><span class="spin"></span>جارٍ فتح الملف…</div>`);
  const m = await pdfjs();
  const task = m.getDocument({ data: new Uint8Array(await blob.arrayBuffer()), wasmUrl: `${PDFJS}wasm/`, standardFontDataUrl: `${PDFJS}standard_fonts/`, enableXfa: false });
  const doc = await task.promise;
  if (!d.open) { doc.destroy(); return () => {}; }
  const n = doc.numPages, dpr = Math.min(2, devicePixelRatio || 1);
  const first = await doc.getPage(1), base = first.getViewport({ scale: 1 });
  let zoom = 1;
  const fit = () => Math.max(.3, (body.clientWidth - 24) / base.width);
  const pages = Array.from({ length: n }, (_, i) => {
    const w = document.createElement('div'); w.className = 'vw-page'; w.dataset.n = i + 1;
    w.innerHTML = `<span class="vw-num">${i + 1}</span>`;
    return w;
  });
  body.replaceChildren(...pages);
  const drawn = new Map(); // رقم الصفحة ← مهمة الرسم، ونمسح البعيدة حتى لا تمتلئ الذاكرة
  const size = () => { const s = fit() * zoom; pages.forEach(p => { p.style.width = `${base.width * s}px`; p.style.height = `${base.height * s}px`; }); return s; };
  let scale = size();
  async function paint(p) {
    const i = +p.dataset.n;
    if (drawn.has(i)) return;
    const page = i === 1 ? first : await doc.getPage(i), vp = page.getViewport({ scale });
    const c = document.createElement('canvas');
    c.width = Math.floor(vp.width * dpr); c.height = Math.floor(vp.height * dpr);
    const job = page.render({ canvasContext: c.getContext('2d'), viewport: vp, transform: dpr === 1 ? null : [dpr, 0, 0, dpr, 0, 0] });
    drawn.set(i, { job, c });
    try { await job.promise; p.querySelector('canvas')?.remove(); p.prepend(c); } catch { drawn.delete(i); }
  }
  const forget = i => { const x = drawn.get(i); if (!x) return; x.job.cancel(); x.c.remove(); x.c.width = x.c.height = 0; drawn.delete(i); };
  const seen = new Set();
  const io = new IntersectionObserver(es => {
    for (const e of es) { const i = +e.target.dataset.n; if (e.isIntersecting) { seen.add(i); paint(e.target); } else seen.delete(i); }
    const now = Math.min(...seen);
    if (Number.isFinite(now)) $('#pg', d).textContent = `${now} / ${n}`;
    for (const i of drawn.keys()) if (![...seen].some(s => Math.abs(s - i) <= 2)) forget(i);
  }, { root: body, rootMargin: '600px 0px' });
  pages.forEach(p => io.observe(p));
  $('#pg', d).textContent = `1 / ${n}`;
  const rezoom = k => {
    const top = body.scrollTop / Math.max(1, body.scrollHeight);
    zoom = Math.min(4, Math.max(.6, k));
    [...drawn.keys()].forEach(forget);
    scale = size();
    body.scrollTop = top * body.scrollHeight;
    pages.filter(p => seen.has(+p.dataset.n)).forEach(paint);
    $('#zo', d).disabled = zoom <= .6; $('#zi', d).disabled = zoom >= 4;
  };
  $('#zi', d).onclick = () => rezoom(zoom * 1.25);
  $('#zo', d).onclick = () => rezoom(zoom / 1.25);
  let lastW = body.clientWidth; // يُعاد الرسم عند تدوير الشاشة فقط، لا عند أول مراقبة
  const ro = new ResizeObserver(() => { if (Math.abs(body.clientWidth - lastW) > 2) { lastW = body.clientWidth; rezoom(zoom); } });
  ro.observe(body);
  return () => { io.disconnect(); ro.disconnect(); task.destroy(); };
}

// ---- الصور: قرص بإصبعين للتكبير، ونقرتان للتكبير السريع، والسحب للتحريك ----
function zoomable(body, url, name) {
  put(body, html`<div class="vw-img"><img src="${url}" alt="${name}" draggable="false"></div>`);
  const box = $('.vw-img', body), img = $('img', box), pts = new Map();
  let s = 1, x = 0, y = 0, start = null, tap = 0;
  const apply = () => { img.style.transform = `translate(${x}px, ${y}px) scale(${s})`; box.classList.toggle('zoomed', s > 1.01); };
  const clamp = () => {
    s = Math.min(5, Math.max(1, s));
    const mx = (img.clientWidth * (s - 1)) / 2, my = (img.clientHeight * (s - 1)) / 2;
    x = Math.min(mx, Math.max(-mx, x)); y = Math.min(my, Math.max(-my, y));
  };
  const two = () => { const [a, b] = [...pts.values()]; return { d: Math.hypot(a.x - b.x, a.y - b.y), cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2 }; };
  box.onpointerdown = e => {
    box.setPointerCapture(e.pointerId); pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    start = pts.size === 2 ? { ...two(), s, x, y } : { px: e.clientX, py: e.clientY, x, y };
    if (pts.size === 1) { const now = Date.now(); if (now - tap < 300) { s = s > 1 ? 1 : 2.5; x = y = 0; clamp(); apply(); tap = 0; } else tap = now; }
  };
  box.onpointermove = e => {
    if (!pts.has(e.pointerId)) return;
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pts.size === 2 && start?.d) { const t = two(); s = start.s * (t.d / start.d); x = start.x + (t.cx - start.cx); y = start.y + (t.cy - start.cy); }
    else if (pts.size === 1 && s > 1 && start?.px != null) { x = start.x + e.clientX - start.px; y = start.y + e.clientY - start.py; }
    clamp(); apply();
  };
  box.onpointerup = box.onpointercancel = e => { pts.delete(e.pointerId); const [p] = pts.values(); start = p ? { px: p.x, py: p.y, x, y } : null; };
  box.onwheel = e => { e.preventDefault(); s *= e.deltaY < 0 ? 1.15 : 1 / 1.15; clamp(); apply(); };
  return () => {};
}
