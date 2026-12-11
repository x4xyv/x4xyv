// ملفات PDF بهوية مدار. تُرسم كل صفحة على لوحة، فيتشكّل النص العربي ويُرتَّب من اليمين كما يعرضه المتصفح،
// ثم تُجمع الصفحات صوراً في ملف PDF صغير مكتوب هنا دون مكتبات.
import { native, P, stash } from './native.js';

const W = 1240, H = 1754, M = 96; // A4 بدقة 150 نقطة في البوصة
const C = { night: '#172029', sand: '#F4EFE6', green: '#3DFF8B', deep: '#0B7A45', ink: '#1C2430', mut: '#6A7180', line: '#E4DCCD', paper: '#FFFDF8' };
const F = {
  title: '700 54px Alexandria, "IBM Plex Sans Arabic", system-ui, sans-serif',
  label: '500 26px Alexandria, "IBM Plex Sans Arabic", system-ui, sans-serif',
  body: '400 31px "IBM Plex Sans Arabic", system-ui, sans-serif',
  small: '400 24px "IBM Plex Sans Arabic", system-ui, sans-serif',
};
const LH = 58;

// الشعار لا يؤخر الملف: إن لم يُحمَّل خلال 4 ثوانٍ تُرسم الترويسة دونه
const image = src => new Promise((res, rej) => { const i = new Image(), t = setTimeout(() => rej(new Error('slow')), 4000); i.onload = () => { clearTimeout(t); res(i); }; i.onerror = e => { clearTimeout(t); rej(e); }; i.src = src; });
const fonts = () => Promise.all(Object.values(F).map(f => document.fonts?.load(f, 'مدار للدراسة').catch(() => null)));

/** يقسم النص إلى أسطر بعرض max، مع الحفاظ على الأسطر الفارغة. */
export function wrap(g, text, max) {
  const out = [];
  for (const para of String(text ?? '').replace(/\r/g, '').split('\n')) {
    if (!para.trim()) { out.push(''); continue; }
    let line = '';
    for (const w of para.trim().split(/\s+/)) {
      const t = line ? `${line} ${w}` : w;
      if (g.measureText(t).width <= max) { line = t; continue; }
      if (line) out.push(line);
      if (g.measureText(w).width <= max) { line = w; continue; }
      let part = ''; // كلمة أطول من السطر (رابط مثلاً) تُقسم
      for (const ch of [...w]) { if (part && g.measureText(part + ch).width > max) { out.push(part); part = ch; } else part += ch; }
      line = part;
    }
    out.push(line);
  }
  return out;
}

const round = (g, x, y, w, h, r) => { g.beginPath(); g.roundRect ? g.roundRect(x, y, w, h, r) : g.rect(x, y, w, h); };

function frame(g, logo, { first, page, pages, kind, date, by }) {
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.fillStyle = C.paper; g.fillRect(0, 0, W, H);
  g.fillStyle = 'rgba(23,32,41,.07)'; // نقاط الدفتر
  for (let y = 40; y < H; y += 44) for (let x = 40; x < W; x += 44) { g.beginPath(); g.arc(x, y, 2, 0, 7); g.fill(); }
  const band = first ? 190 : 120;
  g.fillStyle = C.night; g.fillRect(0, 0, W, band);
  // المدار المفتوح في الزاوية: حلقة لا تكتمل وقمر أخضر عند طرفها
  g.save(); g.beginPath(); g.rect(0, 0, W, band); g.clip();
  g.strokeStyle = 'rgba(244,239,230,.13)'; g.lineWidth = 16; g.beginPath(); g.arc(150, band / 2 + 10, band * .78, Math.PI * .2, Math.PI * 1.75); g.stroke();
  const a = Math.PI * 1.75, rr = band * .78; g.fillStyle = C.green; g.beginPath(); g.arc(150 + rr * Math.cos(a), band / 2 + 10 + rr * Math.sin(a), 14, 0, 7); g.fill();
  g.restore();
  g.fillStyle = C.green; g.fillRect(0, band, W, 7);
  if (logo) { const h = first ? 92 : 64, w = (h * 588) / 256; g.drawImage(logo, W - M - w, (band - h) / 2, w, h); }
  g.direction = 'rtl'; g.textAlign = 'left'; g.font = F.label; g.fillStyle = C.sand;
  g.fillText(kind, M + 210, band / 2 - (first ? 6 : -10));
  if (first) { g.font = F.small; g.fillStyle = 'rgba(244,239,230,.7)'; g.fillText(date, M + 210, band / 2 + 36); }
  // التذييل
  g.strokeStyle = C.line; g.lineWidth = 2; g.beginPath(); g.moveTo(M, H - 108); g.lineTo(W - M, H - 108); g.stroke();
  g.font = F.small; g.fillStyle = C.mut;
  g.textAlign = 'right'; g.fillText(by ? `${by} · مدار للدراسة` : 'مدار للدراسة', W - M, H - 62);
  g.textAlign = 'left'; g.fillText(`صفحة ${page} من ${pages}`, M, H - 62);
  return band + 7;
}

const jpeg = c => new Promise(res => c.toBlob(b => b.arrayBuffer().then(a => res({ data: new Uint8Array(a), w: c.width, h: c.height })), 'image/jpeg', 0.9));

/** ملاحظة كاملة في ملف PDF بهوية مدار. */
export async function notePdf({ title, body, subject = '', date = '', by = '', kind = 'ملاحظة دراسية' }) {
  await fonts();
  const logo = await image('/icons/brand-h-reversed.svg').catch(() => null);
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d');
  g.direction = 'rtl';
  g.font = F.body; const lines = wrap(g, body?.trim() ? body : 'لا يوجد نص في هذه الملاحظة.', W - 2 * M);
  g.font = F.title; const tl = wrap(g, title || 'دون عنوان', W - 2 * M).slice(0, 3);
  const firstTop = 197 + 70 + tl.length * 72 + (subject ? 80 : 30) + 40, nextTop = 127 + 70, bottom = H - 150;
  const chunks = [];
  for (let i = 0, top = firstTop; i < lines.length || !chunks.length; top = nextTop) {
    const n = Math.max(1, Math.floor((bottom - top) / LH));
    chunks.push(lines.slice(i, i + n)); i += n;
  }
  const out = [];
  for (let p = 0; p < chunks.length; p++) {
    let y = frame(g, logo, { first: p === 0, page: p + 1, pages: chunks.length, kind, date, by }) + 70;
    g.direction = 'rtl'; g.textAlign = 'right';
    if (p === 0) {
      g.font = F.title; g.fillStyle = C.ink;
      for (const t of tl) { g.fillText(t, W - M, y + 20); y += 72; }
      if (subject) {
        g.font = F.label; const w = g.measureText(subject).width + 44;
        g.fillStyle = 'rgba(11,122,69,.12)'; round(g, W - M - w, y + 4, w, 50, 25); g.fill();
        g.fillStyle = C.deep; g.fillText(subject, W - M - 22, y + 39); y += 80;
      } else y += 30;
      g.setLineDash([10, 10]); g.strokeStyle = C.line; g.lineWidth = 2; g.beginPath(); g.moveTo(M, y); g.lineTo(W - M, y); g.stroke(); g.setLineDash([]);
      y += 40;
    }
    g.font = F.body; g.fillStyle = C.ink;
    for (const l of chunks[p]) { if (l) g.fillText(l, W - M, y + 30); y += LH; }
    out.push(await jpeg(c));
  }
  return build(out, title);
}

// نص عنوان الملف في PDF بترميز UTF-16 حتى يظهر عربياً في قارئ الملفات
const hex16 = s => `<FEFF${[...String(s)].map(ch => { const u = ch.codePointAt(0); if (u < 0x10000) return u.toString(16).padStart(4, '0'); const v = u - 0x10000; return ((v >> 10) + 0xd800).toString(16) + ((v & 0x3ff) + 0xdc00).toString(16); }).join('').toUpperCase()}>`;

/** صفحات JPEG ← ملف PDF. */
export function build(pages, title = '') {
  const te = new TextEncoder(), parts = [], off = [];
  let len = 0;
  const put = x => { const b = typeof x === 'string' ? te.encode(x) : x; parts.push(b); len += b.length; };
  const obj = (id, f) => { off[id] = len; put(`${id} 0 obj\n`); f(); put('\nendobj\n'); };
  const n = pages.length, info = 3 + n * 3, size = info + 1;
  put('%PDF-1.4\n%âãÏÓ\n');
  obj(1, () => put('<< /Type /Catalog /Pages 2 0 R >>'));
  obj(2, () => put(`<< /Type /Pages /Kids [${pages.map((_, k) => `${3 + k * 3} 0 R`).join(' ')}] /Count ${n} >>`));
  pages.forEach((pg, k) => {
    const id = 3 + k * 3, cs = `q 595.28 0 0 841.89 0 0 cm /I${k} Do Q`;
    obj(id, () => put(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595.28 841.89] /Resources << /XObject << /I${k} ${id + 2} 0 R >> >> /Contents ${id + 1} 0 R >>`));
    obj(id + 1, () => put(`<< /Length ${cs.length} >>\nstream\n${cs}\nendstream`));
    obj(id + 2, () => { put(`<< /Type /XObject /Subtype /Image /Width ${pg.w} /Height ${pg.h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${pg.data.length} >>\nstream\n`); put(pg.data); put('\nendstream'); });
  });
  obj(info, () => put(`<< /Title ${hex16(title || 'مدار')} /Producer (Madar) /Creator ${hex16('مدار للدراسة')} >>`));
  const x = len;
  put(`xref\n0 ${size}\n0000000000 65535 f \n`);
  for (let id = 1; id < size; id++) put(`${String(off[id]).padStart(10, '0')} 00000 n \n`);
  put(`trailer\n<< /Size ${size} /Root 1 0 R /Info ${info} 0 R >>\nstartxref\n${x}\n%%EOF\n`);
  return new Blob(parts, { type: 'application/pdf' });
}

export const pdfName = t => `${String(t || 'ملاحظة').replace(/[\\/:*?"<>|]+/g, ' ').trim().slice(0, 60) || 'ملاحظة'}.pdf`;

/** مشاركة ملف: قائمة المشاركة في الهاتف، أو مشاركة المتصفح، أو التنزيل. */
export async function shareFile(name, blob, text = '') {
  if (native) {
    await P.Share.share({ title: name, text, files: [await stash(name, blob)], dialogTitle: 'مشاركة' }).catch(e => { if (!/cancel/i.test(e?.message || '')) throw e; });
    return true;
  }
  const file = new File([blob], name, { type: blob.type });
  if (navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file], title: name, text }).catch(e => { if (e.name !== 'AbortError') throw e; }); return true; }
  return false;
}
