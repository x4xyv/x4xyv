// الصور الشخصية (2.5): يرفعها الطالب من جهازه مصغّرة إلى 256 بكسل، وتُحفظ في photos/{uid}، ورقم نسختها في profiles.photo.
// كل صورة تُقرأ مرة وتبقى على الجهاز حتى تتغير نسختها. الصورة الرمزية تبقى ظاهرة حتى تصل الصورة.
import { db, doc, getDoc, writeBatch, serverTimestamp } from './fb.js';
import { R, OpError } from './ops.js';
import { S } from './store.js';

const mem = new Map(), wait = new Map(), KEY = 'ph:', MAX = 60, SIZE = 256, LIMIT = 58_000;

function keep(k, d) {
  try {
    const uid = k.split(':')[0];
    let list = JSON.parse(localStorage.getItem(KEY + 'list') || '[]');
    list.filter(x => x.startsWith(uid + ':') && x !== k).forEach(x => localStorage.removeItem(KEY + x));
    list = list.filter(x => !x.startsWith(uid + ':'));
    list.push(k);
    while (list.length > MAX) localStorage.removeItem(KEY + list.shift());
    localStorage.setItem(KEY + k, d);
    localStorage.setItem(KEY + 'list', JSON.stringify(list));
  } catch { /* امتلأت مساحة الجهاز: تبقى في الذاكرة */ }
}

/** الصورة بنسختها: من الذاكرة، ثم من الجهاز، ثم من Firestore مرة واحدة. '' إن لم توجد. */
export function photoOf(uid, v) {
  const k = `${uid}:${v}`;
  if (mem.has(k)) return Promise.resolve(mem.get(k));
  try { const s = localStorage.getItem(KEY + k); if (s) { mem.set(k, s); return Promise.resolve(s); } } catch { /* لا تخزين */ }
  if (!wait.has(k)) {
    wait.set(k, getDoc(doc(db, 'photos', uid)).then(s => {
      const d = s.data();
      if (!d?.d || d.v !== v) return '';
      mem.set(k, d.d); keep(k, d.d);
      return d.d;
    }).catch(() => '').finally(() => wait.delete(k)));
  }
  return wait.get(k);
}

const paint = async el => {
  const [uid, v] = (el.dataset.ph || '').split(':');
  if (!uid || !v) return;
  const d = await photoOf(uid, Number(v));
  if (d && el.isConnected && el.dataset.ph === `${uid}:${v}`) { el.style.backgroundImage = `url("${d}")`; el.classList.add('img'); }
};
/** كل صورة رمزية لها data-ph تُستبدل بصورتها حين تُضاف إلى الصفحة. */
export function watchPhotos() {
  const sel = '.av[data-ph]:not([data-ph=""]):not(.img)';
  const scan = n => { if (n.matches?.(sel)) paint(n); n.querySelectorAll?.(sel).forEach(paint); };
  new MutationObserver(ms => { for (const m of ms) for (const n of m.addedNodes) if (n.nodeType === 1) scan(n); }).observe(document.body, { childList: true, subtree: true });
  scan(document.body);
}

/** مربع في الوسط بقياس 256، WebP أو JPEG، دون 58 ألف حرف. */
async function shrink(file) {
  if (!file?.type?.startsWith('image/')) throw new OpError('اختر صورة من جهازك.');
  let bmp;
  try { bmp = await createImageBitmap(file); } catch { throw new OpError('تعذر فتح هذه الصورة. جرّب صورة أخرى.'); }
  const s = Math.min(bmp.width, bmp.height), c = document.createElement('canvas');
  c.width = c.height = SIZE;
  const g = c.getContext('2d');
  g.imageSmoothingQuality = 'high';
  g.drawImage(bmp, (bmp.width - s) / 2, (bmp.height - s) / 2, s, s, 0, 0, SIZE, SIZE);
  bmp.close?.();
  for (const q of [0.82, 0.7, 0.55, 0.4]) {
    let d = c.toDataURL('image/webp', q);
    if (!d.startsWith('data:image/webp')) d = c.toDataURL('image/jpeg', q);
    if (d.length <= LIMIT) return d;
  }
  throw new OpError('الصورة كبيرة جداً. جرّب صورة أخرى.');
}

export async function uploadPhoto(uid, file) {
  const d = await shrink(file), v = (S.me?.photo || 0) + 1, b = writeBatch(db);
  b.set(doc(db, 'photos', uid), { d, v, at: serverTimestamp() });
  b.update(R.profile(uid), { photo: v });
  await b.commit();
  mem.set(`${uid}:${v}`, d); keep(`${uid}:${v}`, d);
  return v;
}
export async function removePhoto(uid) {
  const b = writeBatch(db);
  b.delete(doc(db, 'photos', uid));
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
