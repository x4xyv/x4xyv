// ملف ZIP يُبنى على الجهاز (2.6)، دون مكتبة: الملفات تُخزَّن كما هي (الصور وPDF والفيديو مضغوطة أصلاً)،
// والأسماء بترميز UTF-8 فتظهر العربية سليمة. لا تُنسخ الملفات الكبيرة في الذاكرة: يُقرأ كل ملف أجزاء
// لحساب CRC-32 فقط، ثم يُركَّب الملف النهائي من الملفات نفسها.

const TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; }
  return t;
})();
const STEP = 1 << 20;

async function crcOf(blob, onBytes) {
  let c = 0xFFFFFFFF;
  for (let i = 0; i < blob.size; i += STEP) {
    const a = new Uint8Array(await blob.slice(i, i + STEP).arrayBuffer());
    for (let j = 0; j < a.length; j++) c = TABLE[(c ^ a[j]) & 0xFF] ^ (c >>> 8);
    onBytes(a.length);
  }
  return (c ^ 0xFFFFFFFF) >>> 0;
}

/** تاريخ ووقت بصيغة DOS التي يقرؤها كل برنامج فك ضغط. */
function dos(ms) {
  const d = new Date(ms || Date.now());
  return [((d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1)) & 0xFFFF,
    (((Math.max(1980, d.getFullYear()) - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate()) & 0xFFFF];
}

/** اسم آمن داخل الملف المضغوط: دون الرموز التي ترفضها أنظمة الملفات. */
export const safeName = s => String(s || 'ملف').replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 90) || 'ملف';

/**
 * entries: [{ path: 'المجلد/ملفات/درس.pdf', blob, at }]. onProgress(0..1).
 * يعيد Blob من نوع application/zip. المجموع حتى 4 غيغابايت (دون ZIP64).
 */
export async function makeZip(entries, onProgress = () => {}) {
  const enc = new TextEncoder(), parts = [], central = [];
  const total = entries.reduce((s, e) => s + e.blob.size, 0) || 1;
  if (total > 0xF0000000) throw new Error('too-big');
  let done = 0, off = 0;
  const seen = new Set();
  for (const e of entries) {
    // اسمان متطابقان في المكان نفسه: يُرقَّم الثاني
    let path = e.path, n = 2;
    while (seen.has(path)) path = e.path.replace(/(\.[^./]+)?$/, m => ` (${n++})${m}`);
    seen.add(path);
    const name = enc.encode(path), crc = await crcOf(e.blob, b => { done += b; onProgress(done / total); });
    const [time, date] = dos(e.at), size = e.blob.size;
    const head = new DataView(new ArrayBuffer(30));
    head.setUint32(0, 0x04034b50, true); head.setUint16(4, 20, true); head.setUint16(6, 0x0800, true); head.setUint16(8, 0, true);
    head.setUint16(10, time, true); head.setUint16(12, date, true); head.setUint32(14, crc, true);
    head.setUint32(18, size, true); head.setUint32(22, size, true); head.setUint16(26, name.length, true); head.setUint16(28, 0, true);
    parts.push(head, name, e.blob);
    const c = new DataView(new ArrayBuffer(46));
    c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true); c.setUint16(10, 0, true);
    c.setUint16(12, time, true); c.setUint16(14, date, true); c.setUint32(16, crc, true); c.setUint32(20, size, true); c.setUint32(24, size, true);
    c.setUint16(28, name.length, true); c.setUint16(30, 0, true); c.setUint16(32, 0, true); c.setUint16(34, 0, true); c.setUint16(36, 0, true);
    c.setUint32(38, 0, true); c.setUint32(42, off, true);
    central.push(c, name);
    off += 30 + name.length + size;
  }
  const cSize = central.reduce((s, x) => s + (x.byteLength ?? x.length), 0);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true); end.setUint16(8, entries.length, true); end.setUint16(10, entries.length, true);
  end.setUint32(12, cSize, true); end.setUint32(16, off, true); end.setUint16(20, 0, true);
  onProgress(1);
  return new Blob([...parts, ...central, end], { type: 'application/zip' });
}
