// الصور الشخصية (2.6). يقص الطالب صورته دائرياً قبل الرفع، فتُحفظ نسختان مضغوطتان في Firestore:
//   photos/{uid}    128×128 للقوائم والمنشورات والمحادثات (الحقل d، كما في 2.5 فتقرؤها النسخ الأقدم)
//   photosHd/{uid}  512×512 للحساب والملف الشخصي
// ورقم النسخة في profiles.photo. كل صورة تُقرأ مرة وتبقى على الجهاز حتى تتغير نسختها.
// والصورة تظهر في كل مكان بدل الرمز: حتى حيث لا يُعرف رقم نسختها (منشور، رسالة، من يدرس الآن)
// تُسأل photos/{uid} مرة كل بضع ساعات. والرمز يبقى بديلاً لمن لا صورة له.
import { db, doc, getDoc, writeBatch, serverTimestamp } from './fb.js';
import { R, OpError } from './ops.js';
import { S } from './store.js';

const mem = new Map(), wait = new Map(), KEY = 'ph:', MAX = 80;
export const SMALL = 128, BIG = 512, LIMIT_S = 24_000, LIMIT_B = 190_000;
/** كم يبقى رقم نسخة مجهولة محفوظاً قبل أن يُسأل الخادم من جديد. */
const VER_TTL = 6 * 3600_000;

function keep(k, d) {
  try {
    const uid = k.split(':')[0];
    let list = JSON.parse(localStorage.getItem(KEY + 'list') || '[]');
    list.filter(x => x.startsWith(uid + ':') && x !== k && !x.endsWith(':hd')).forEach(x => localStorage.removeItem(KEY + x));
    list = list.filter(x => !x.startsWith(uid + ':') || x.endsWith(':hd'));
    list.push(k);
    while (list.length > MAX) localStorage.removeItem(KEY + list.shift());
    localStorage.setItem(KEY + k, d);
    localStorage.setItem(KEY + 'list', JSON.stringify(list));
  } catch { /* امتلأت مساحة الجهاز: تبقى في الذاكرة */ }
}

/** رقم نسخة صورة طالب لا نعرفه من المستند المعروض. 0 إن لم تكن له صورة. */
function versionOf(uid) {
  const k = `pv:${uid}`;
  if (uid === S.uid && S.me) return Promise.resolve(S.me.photo || 0);
  try { const c = JSON.parse(localStorage.getItem(k) || 'null'); if (c && Date.now() - c.t < VER_TTL) return Promise.resolve(c.v); } catch { /* لا تخزين */ }
  if (!wait.has(k)) {
    wait.set(k, getDoc(doc(db, 'photos', uid)).then(s => {
      const d = s.data(), v = d?.d ? d.v || 0 : 0;
      try { localStorage.setItem(k, JSON.stringify({ v, t: Date.now() })); } catch { /* لا تخزين */ }
      if (v && d?.d) { mem.set(`${uid}:${v}`, d.d); keep(`${uid}:${v}`, d.d); }
      return v;
    }).catch(() => 0).finally(() => wait.delete(k)));
  }
  return wait.get(k);
}

/** الصورة بنسختها: من الذاكرة، ثم من الجهاز، ثم من Firestore مرة واحدة. '' إن لم توجد. hd للنسخة الكبيرة. */
export function photoOf(uid, v, hd = false) {
  const k = `${uid}:${v}${hd ? ':hd' : ''}`;
  if (mem.has(k)) return Promise.resolve(mem.get(k));
  try { const s = localStorage.getItem(KEY + k); if (s) { mem.set(k, s); return Promise.resolve(s); } } catch { /* لا تخزين */ }
  if (!wait.has(k)) {
    wait.set(k, getDoc(doc(db, hd ? 'photosHd' : 'photos', uid)).then(s => {
      const d = s.data();
      if (!d?.d || d.v !== v) return '';
      mem.set(k, d.d);
      // النسخة الكبيرة تُحفظ على الجهاز لصاحبها وحده، وللبقية في الذاكرة
      if (!hd || uid === S.uid) keep(k, d.d);
      return d.d;
    }).catch(() => '').finally(() => wait.delete(k)));
  }
  return wait.get(k);
}

const big = el => el.classList.contains('lg') || el.classList.contains('xl');
const paint = async el => {
  const [uid, raw] = (el.dataset.ph || '').split(':');
  if (!uid || !raw) return;
  const v = raw === '?' ? await versionOf(uid) : Number(raw);
  if (!v) return;
  const show = d => { if (d && el.isConnected && el.dataset.ph === `${uid}:${raw}`) { el.style.backgroundImage = `url("${d}")`; el.classList.add('img'); } };
  show(await photoOf(uid, v));
  if (big(el)) photoOf(uid, v, true).then(d => d && show(d));
};
/** كل صورة رمزية لها data-ph تُستبدل بصورتها حين تُضاف إلى الصفحة. */
export function watchPhotos() {
  const sel = '.av[data-ph]:not([data-ph=""]):not(.img)';
  const scan = n => { if (n.matches?.(sel)) paint(n); n.querySelectorAll?.(sel).forEach(paint); };
  new MutationObserver(ms => {
    for (const m of ms) {
      if (m.type === 'attributes') { if (m.target.matches?.('.av[data-ph]')) { m.target.classList.remove('img'); m.target.style.backgroundImage = ''; paint(m.target); } continue; }
      for (const n of m.addedNodes) if (n.nodeType === 1) scan(n);
    }
  }).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-ph'] });
  scan(document.body);
}

/** مربع من الصورة بقياس size، WebP أو JPEG، دون limit حرف. */
function encode(src, size, limit) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  g.imageSmoothingQuality = 'high';
  g.drawImage(src, 0, 0, size, size);
  for (const q of [0.9, 0.82, 0.72, 0.6, 0.48, 0.36]) {
    let d = c.toDataURL('image/webp', q);
    if (!d.startsWith('data:image/webp')) d = c.toDataURL('image/jpeg', q);
    if (d.length <= limit) return d;
  }
  throw new OpError('الصورة كبيرة جداً. جرّب صورة أخرى.');
}

async function bitmap(file) {
  if (!file?.type?.startsWith('image/')) throw new OpError('اختر صورة من جهازك.');
  try { return await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch { /* نسخ أقدم */ }
  try { return await createImageBitmap(file); } catch { throw new OpError('تعذر فتح هذه الصورة. جرّب صورة أخرى.'); }
}

/**
 * القص الدائري قبل الرفع: الصورة داخل دائرة، يحركها الطالب بإصبعه ويكبّرها بإصبعين أو بالشريط.
 * يعيد لوحة 512×512 بما داخل الدائرة، أو null إن أُغلقت النافذة.
 */
export async function cropImage(file, { title = 'قص الصورة', size = BIG } = {}) {
  const bmp = await bitmap(file);
  const { sheet, html, $ } = await import('./ui.js');
  return new Promise(res => {
    const V = 300; // قياس مساحة القص على الشاشة
    const d = sheet(title, html`<div class="stack crop"><div class="crop-st"><canvas width="${V * 2}" height="${V * 2}" aria-label="حرّك الصورة لتضع وجهك داخل الدائرة"></canvas></div>
      <label class="fld"><span>التكبير</span><input type="range" min="1" max="4" step="0.01" value="1" id="cz"></label>
      <p class="mut sm">حرّك الصورة بإصبعك، وكبّرها بإصبعين أو بالشريط. ما داخل الدائرة هو صورتك.</p>
      <div class="row end"><button class="btn" data-close>إلغاء</button><button class="btn pri" id="cok">استعمل الصورة</button></div></div>`);
    const cv = $('canvas', d), g = cv.getContext('2d'), zoom = $('#cz', d);
    const base = Math.max(V / bmp.width, V / bmp.height); // أصغر تكبير يملأ الدائرة
    let z = 1, x = 0, y = 0, done = null;
    const scale = () => base * z;
    const clamp = () => {
      const w = bmp.width * scale() / 2 - V / 2, h = bmp.height * scale() / 2 - V / 2;
      x = Math.max(-w, Math.min(w, x)); y = Math.max(-h, Math.min(h, y));
    };
    const draw = () => {
      clamp();
      const s = scale() * 2, k = 2; // اللوحة بضعف القياس لشاشات الكثافة العالية
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.fillStyle = '#000'; g.fillRect(0, 0, cv.width, cv.height);
      g.drawImage(bmp, V - bmp.width * s / 2 + x * k, V - bmp.height * s / 2 + y * k, bmp.width * s, bmp.height * s);
      g.fillStyle = 'rgba(0,0,0,.55)';
      g.beginPath(); g.rect(0, 0, cv.width, cv.height); g.arc(V, V, V - 2, 0, Math.PI * 2, true); g.fill('evenodd');
      g.strokeStyle = 'rgba(255,255,255,.9)'; g.lineWidth = 3; g.beginPath(); g.arc(V, V, V - 2, 0, Math.PI * 2); g.stroke();
    };
    // السحب والتكبير بإصبعين
    const pts = new Map();
    let start = null;
    const px = () => cv.getBoundingClientRect().width / V; // بكسل الشاشة لكل وحدة
    cv.addEventListener('pointerdown', e => { cv.setPointerCapture(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]); start = null; });
    cv.addEventListener('pointermove', e => {
      if (!pts.has(e.pointerId)) return;
      const prev = pts.get(e.pointerId);
      pts.set(e.pointerId, [e.clientX, e.clientY]);
      if (pts.size === 1) { x += (e.clientX - prev[0]) / px(); y += (e.clientY - prev[1]) / px(); }
      else if (pts.size === 2) {
        const [a, b] = [...pts.values()], dist = Math.hypot(a[0] - b[0], a[1] - b[1]);
        if (!start) start = { dist, z };
        z = Math.max(1, Math.min(4, start.z * dist / start.dist)); zoom.value = z;
      }
      draw();
    });
    const up = e => { pts.delete(e.pointerId); if (pts.size < 2) start = null; };
    cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
    cv.addEventListener('wheel', e => { e.preventDefault(); z = Math.max(1, Math.min(4, z * (e.deltaY < 0 ? 1.08 : 0.92))); zoom.value = z; draw(); }, { passive: false });
    zoom.oninput = () => { z = Number(zoom.value); draw(); };
    $('#cok', d).onclick = () => {
      const out = document.createElement('canvas');
      out.width = out.height = size;
      const o = out.getContext('2d'), r = size / V, s = scale() * r;
      o.imageSmoothingQuality = 'high';
      o.drawImage(bmp, size / 2 - bmp.width * s / 2 + x * r, size / 2 - bmp.height * s / 2 + y * r, bmp.width * s, bmp.height * s);
      done = out; d.close();
    };
    d.addEventListener('close', () => { bmp.close?.(); res(done); });
    draw();
  });
}

/** يرفع صورة مقصوصة (لوحة) بنسختيها. */
export async function uploadCropped(uid, canvas) {
  const hd = encode(canvas, BIG, LIMIT_B), sm = encode(canvas, SMALL, LIMIT_S), v = (S.me?.photo || 0) + 1, b = writeBatch(db);
  b.set(doc(db, 'photos', uid), { d: sm, v, at: serverTimestamp() });
  b.set(doc(db, 'photosHd', uid), { d: hd, v, at: serverTimestamp() });
  b.update(R.profile(uid), { photo: v });
  await b.commit();
  mem.set(`${uid}:${v}`, sm); keep(`${uid}:${v}`, sm);
  mem.set(`${uid}:${v}:hd`, hd); keep(`${uid}:${v}:hd`, hd);
  try { localStorage.setItem(`pv:${uid}`, JSON.stringify({ v, t: Date.now() })); } catch { /* لا تخزين */ }
  return v;
}

/** يختار صورة ويقصها ثم يرفعها. يعيد رقم النسخة، أو 0 إن تراجع الطالب. */
export async function choosePhoto(uid) {
  const f = await pickImage();
  if (!f) return 0;
  const c = await cropImage(f, { title: 'صورتك الشخصية' });
  if (!c) return 0;
  return uploadCropped(uid, c);
}

/** للتوافق مع ما يرفع ملفاً مباشرة: يقص المربع الأوسط دون نافذة. */
export async function uploadPhoto(uid, file) {
  const bmp = await bitmap(file), s = Math.min(bmp.width, bmp.height), c = document.createElement('canvas');
  c.width = c.height = BIG;
  c.getContext('2d').drawImage(bmp, (bmp.width - s) / 2, (bmp.height - s) / 2, s, s, 0, 0, BIG, BIG);
  bmp.close?.();
  return uploadCropped(uid, c);
}

export async function removePhoto(uid) {
  const b = writeBatch(db);
  b.delete(doc(db, 'photos', uid));
  b.delete(doc(db, 'photosHd', uid));
  b.update(R.profile(uid), { photo: 0 });
  await b.commit();
  try { localStorage.setItem(`pv:${uid}`, JSON.stringify({ v: 0, t: Date.now() })); } catch { /* لا تخزين */ }
}

/** يحذف المشرف صورة غير لائقة، فيعود الطالب إلى رمزه. */
export async function adminRemovePhoto(uid) {
  const b = writeBatch(db);
  b.delete(doc(db, 'photos', uid));
  b.delete(doc(db, 'photosHd', uid));
  b.update(R.profile(uid), { photo: 0 });
  await b.commit();
}

/** يختار الطالب صورة من جهازه. */
export const pickImage = () => new Promise(res => {
  const i = document.createElement('input');
  i.type = 'file'; i.accept = 'image/*';
  i.onchange = () => res(i.files?.[0] || null);
  i.click();
});
