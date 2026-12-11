// بديل pdf.js في اختبارات jsdom: الواجهة التي يستعملها viewer.js فقط. ملف يبدأ بـ BAD يفشل كملف تالف.
export const GlobalWorkerOptions = { workerSrc: '' };
export const opened = [];
export function getDocument({ data }) {
  const bad = String.fromCharCode(...data.slice(0, 3)) === 'BAD';
  const doc = {
    numPages: 3,
    getPage: async n => ({ n, getViewport: ({ scale }) => ({ width: 600 * scale, height: 800 * scale }), render: () => ({ promise: Promise.resolve(), cancel() {} }) }),
    destroy() { doc.dead = true; },
  };
  opened.push(doc);
  return { promise: bad ? Promise.reject(new Error('Invalid PDF structure')) : Promise.resolve(doc), destroy() { doc.dead = true; } };
}
