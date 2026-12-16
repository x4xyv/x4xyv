// مشهد «صورتي» (2.6): صورة من هاتف الطالب خلفيةً لوضع التركيز، مع تعتيم يختاره.
// تبقى على الجهاز فقط في IndexedDB (مثل الأصوات المضافة)، ولا تُرفع إلى أي مكان.
const KEY = 'scene-photo';
const idb = () => new Promise((ok, no) => { const r = indexedDB.open('madar-files', 1); r.onupgradeneeded = () => r.result.createObjectStore('f'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
const run = async (mode, fn) => { const d = await idb(); return new Promise((ok, no) => { const q = fn(d.transaction('f', mode).objectStore('f')); q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error); }); };

let url = '', has = null;
/** رابط الصورة للعرض، أو '' إن لم يختر صورة */
export async function photoUrl() {
  if (url) return url;
  const b = await run('readonly', s => s.get(KEY)).catch(() => null);
  has = !!b;
  if (b) url = URL.createObjectURL(b);
  return url;
}
export const hasPhoto = () => has;

/** يصغّر الصورة إلى 1600px على الأكثر حتى لا تثقل الجهاز، ثم يحفظها */
export async function setPhoto(file) {
  if (!file || !/^image\//.test(file.type)) throw new Error('اختر صورة.');
  const img = await new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error('تعذر فتح الصورة.')); i.src = URL.createObjectURL(file); });
  const k = Math.min(1, 1600 / Math.max(img.naturalWidth, img.naturalHeight)), c = document.createElement('canvas');
  c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  URL.revokeObjectURL(img.src);
  const blob = await new Promise(ok => c.toBlob(ok, 'image/jpeg', 0.86)) || file;
  await run('readwrite', s => s.put(blob, KEY));
  if (url) URL.revokeObjectURL(url);
  url = URL.createObjectURL(blob); has = true;
  return url;
}
export async function dropPhoto() {
  await run('readwrite', s => s.delete(KEY)).catch(() => {});
  if (url) URL.revokeObjectURL(url);
  url = ''; has = false;
}
