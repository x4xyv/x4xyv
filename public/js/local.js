// ملفات الجهاز (IndexedDB): صور وPDF ورسومات لا تغادر هاتف الطالب.
const open = () => new Promise((res, rej) => {
  const r = indexedDB.open('madar-files', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('f', { keyPath: 'id' });
  r.onsuccess = () => res(r.result);
  r.onerror = () => rej(r.error);
});
const tx = async (mode, fn) => {
  const db = await open();
  return new Promise((res, rej) => {
    const t = db.transaction('f', mode), q = fn(t.objectStore('f'));
    t.oncomplete = () => { db.close(); res(q?.result); };
    t.onerror = t.onabort = () => { db.close(); rej(t.error); };
  });
};
export const files = {
  all: () => tx('readonly', s => s.getAll()),
  put: f => tx('readwrite', s => s.put(f)),
  del: id => tx('readwrite', s => s.delete(id)),
  add: (uid, blob, name, kind, subject = '') => files.put({ id: crypto.randomUUID(), uid, blob, name, kind, subject, at: Date.now() }),
};
/** يصغّر صورة الكاميرا قبل حفظها حتى لا تملأ مساحة المتصفح. */
export async function shrink(file, max = 1600) {
  const bmp = await createImageBitmap(file), k = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
  c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
  return new Promise(r => c.toBlob(r, 'image/jpeg', .82));
}
