import { SUBJECTS } from '../econ.js';
import { native, P as phone, stash } from '../native.js';
import { $, $$, html, put, icon, sheet, ask, toast, count, WD } from '../ui.js';

// منشئ الجدول: ثلاث خطوات تبني الأسبوع كله دفعة واحدة، ثم صورة جاهزة للمشاركة.
// 1) الأساس: الأيام والمواد ووقت المذاكرة. 2) الحصص: لمسة على المادة تضيفها في أول وقت فارغ، أو توزيع الأسبوع تلقائياً.
// 3) الشكل: صورة الجدول بقوالبها وثيماتها، تُرسم على canvas فتعمل دون إنترنت.
// يعمل على نسخة من الحصص، ولا يُحفظ شيء حتى «حفظ الجدول».

export const ORD = [6, 0, 1, 2, 3, 4, 5]; // الأسبوع يبدأ بالسبت
export const SHORT = ['أحد', 'اثنين', 'ثلاثاء', 'أربعاء', 'خميس', 'جمعة', 'سبت'];
export const SESSION = ['حصة', 'حصتان', 'حصص', 'حصة'];
export const MAX_ITEMS = 80; // الحد نفسه في firestore.rules
/** ألوان المواد. السبعة الأولى ألوان الإصدارات السابقة، فلا يتغير لون من حفظ جدوله قبل التحديث. */
export const PALETTE = [['#ff8f3a', 'برتقالي'], ['#2fb56a', 'أخضر'], ['#8a9a5b', 'زيتي'], ['#949ca7', 'رمادي'], ['#3f8fd2', 'أزرق'], ['#d9534f', 'أحمر'], ['#c98bb9', 'وردي'],
  ['#7a6cf0', 'بنفسجي'], ['#14a89a', 'فيروزي'], ['#e0a82e', 'ذهبي'], ['#e0527d', 'زهري'], ['#3a4a5c', 'كحلي']];

export const mins = t => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };
export const hhmm = m => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
export const t12 = t => { const [h, m] = t.split(':').map(Number); return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'ص' : 'م'}`; };
export const dur = m => { const h = Math.floor(m / 60), r = m % 60; return h && r ? `${h}س ${r}د` : h ? `${h}س` : `${r} د`; };
export const len = x => mins(x.e) - mins(x.s);
const range = x => { const a = t12(x.s), b = t12(x.e); return a.slice(-1) === b.slice(-1) ? `${a.slice(0, -2)} – ${b}` : `${a} – ${b}`; };
const sortT = (a, b) => a.s.localeCompare(b.s);
const DAYMIN = 24 * 60 - 1;
const LENS = [30, 45, 60, 90, 120], BRKS = [0, 10, 15, 30];

// ---- تفضيلات الجهاز (لا تدخل قاعدة البيانات، فقواعد الخادم لا تتغير) ----
const KEY = 'madar.maker';
const prefs = () => { try { return JSON.parse(localStorage.getItem(KEY) || '{}'); } catch { return {}; } };
const keep = v => { try { localStorage.setItem(KEY, JSON.stringify({ ...prefs(), ...v })); } catch { /* المساحة ممتلئة */ } };

// ================= صورة الجدول =================

/** ثيمات الصورة. مستقلة عن ثيم التطبيق: الصورة تُرسل لغيرك فتبقى كما صممتها. */
export const LOOKS = {
  night: { n: 'ليل مدار', bg: '#172029', card: '#1F2B36', ink: '#F4EFE6', mut: '#949CA7', acc: '#3DFF8B', day: '#273644', dayInk: '#F4EFE6', line: 'rgba(244,239,230,.07)', glow: 'rgba(61,255,139,.10)' },
  sand: { n: 'رمل', bg: '#F4EFE6', card: '#FBF8F2', ink: '#172029', mut: '#7C776F', acc: '#0B7A45', day: '#172029', dayInk: '#F4EFE6', line: 'rgba(23,32,41,.08)', glow: 'rgba(11,122,69,.07)' },
  paper: { n: 'ورق', bg: '#FFFFFF', card: '#F3F3F0', ink: '#121417', mut: '#787B80', acc: '#121417', day: '#121417', dayInk: '#FFFFFF', line: 'rgba(0,0,0,.07)', glow: 'rgba(0,0,0,0)' },
  ink: { n: 'حبر', bg: '#0E1A3A', card: '#16244A', ink: '#EEF2FF', mut: '#98A6D4', acc: '#8DB0FF', day: '#22356C', dayInk: '#EEF2FF', line: 'rgba(238,242,255,.07)', glow: 'rgba(141,176,255,.12)' },
  rose: { n: 'زهري', bg: '#FFF1F4', card: '#FFFFFF', ink: '#3A1424', mut: '#946373', acc: '#E0527D', day: '#E0527D', dayInk: '#FFFFFF', line: 'rgba(58,20,36,.07)', glow: 'rgba(224,82,125,.10)' },
  ember: { n: 'جمر', bg: '#17110E', card: '#261C17', ink: '#FFF3E8', mut: '#B59C8B', acc: '#FF8F3A', day: '#FF8F3A', dayInk: '#17110E', line: 'rgba(255,243,232,.07)', glow: 'rgba(255,143,58,.12)' },
};
const SIZES = { story: [1080, 1920, 'قصة'], post: [1080, 1350, 'منشور'], a4: [1240, 1754, 'ورقة A4'] };
const LAYOUTS = [['rows', 'صفوف'], ['grid', 'شبكة الوقت'], ['list', 'قائمة']];
const BLOCKS = [['solid', 'ممتلئة'], ['soft', 'هادئة'], ['line', 'إطار']];
const CORNERS = [['soft', 'ناعمة'], ['sharp', 'حادة'], ['pill', 'دائرية']];
export const posterDefaults = () => ({ layout: 'rows', size: 'story', look: 'night', block: 'solid', corner: 'soft', title: 'جدولي الدراسي', extra: true, sum: true, ...(prefs().poster || {}) });

const FD = '"Alexandria", system-ui, sans-serif', FB = '"IBM Plex Sans Arabic", system-ui, sans-serif';
let fontsReady;
const fonts = () => fontsReady ||= Promise.all(['700 40px Alexandria', '500 30px Alexandria', '500 30px "IBM Plex Sans Arabic"', '600 30px "IBM Plex Sans Arabic"']
  .map(f => document.fonts?.load(f).catch(() => null))).catch(() => null);

const hex = c => { const v = c.replace('#', ''); return [0, 2, 4].map(i => parseInt(v.slice(i, i + 2), 16)); };
const lum = c => { const [r, g, b] = hex(c).map(x => { x /= 255; return x <= .03928 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4; }); return .2126 * r + .7152 * g + .0722 * b; };
const onC = c => (lum(c) > .42 ? '#14171A' : '#FFFFFF');
const rgba = (c, a) => `rgba(${hex(c).join(',')},${a})`;

function rr(g, x, y, w, h, r) {
  r = Math.max(0, Math.min(r, w / 2, h / 2));
  g.beginPath();
  if (g.roundRect) g.roundRect(x, y, w, h, r);
  else { g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
}
/** نص من اليمين، يُقص بنقاط إن لم يتسع. */
function text(g, s, x, y, max, font, color, align = 'right') {
  g.font = font; g.fillStyle = color; g.textAlign = align; g.direction = 'rtl';
  s = String(s);
  if (max > 0 && g.measureText(s).width > max) {
    while (s.length > 1 && g.measureText(s + '…').width > max) s = s.slice(0, -1);
    s = s.trimEnd() + '…';
  }
  g.fillText(s, x, y);
}
/** أكبر خط يتسع فيه النص حتى 70% من الحجم، ثم يُقص. */
function fit(g, s, x, y, max, size, weight, fam, color, align = 'right', min = .7) {
  let z = size; g.font = `${weight} ${z}px ${fam}`;
  while (z > size * min && g.measureText(String(s)).width > max) { z -= size * .04; g.font = `${weight} ${z}px ${fam}`; }
  text(g, s, x, y, max, `${weight} ${z}px ${fam}`, color, align);
  return z;
}
/** يقسم النص على سطرين كحد أعلى بأكبر خط يتسع. يعيد الأسطر وحجم الخط. */
function lines2(g, s, max, size, weight, fam) {
  for (let z = size; z >= size * .8; z -= size * .04) { g.font = `${weight} ${z}px ${fam}`; if (g.measureText(s).width <= max) return [[s], z]; }
  for (let z = size; z >= size * .62; z -= size * .04) {
    g.font = `${weight} ${z}px ${fam}`;
    if (g.measureText(s).width <= max) return [[s], z];
    const w = s.split(' ');
    for (let k = w.length - 1; k > 0; k--) {
      const a = w.slice(0, k).join(' '), b = w.slice(k).join(' ');
      if (g.measureText(a).width <= max && g.measureText(b).width <= max) return [[a, b], z];
    }
  }
  return [[s], size * .62];
}
/** شعار مدار الصغير: مدار مفتوح وكوكب وقمر بلون التمييز. */
function mark(g, x, y, s, ink, acc) {
  g.save(); g.lineCap = 'round';
  g.strokeStyle = ink; g.lineWidth = s * .14; g.beginPath(); g.arc(x, y, s * .41, -Math.PI * .72, Math.PI * 1.28 - .55); g.stroke();
  g.fillStyle = ink; g.beginPath(); g.arc(x, y, s * .17, 0, Math.PI * 2); g.fill();
  g.fillStyle = acc; g.beginPath(); g.arc(x - s * .33, y - s * .28, s * .11, 0, Math.PI * 2); g.fill();
  g.restore();
}

/** يرسم صورة الجدول. items: الحصص، days: أيام الأسبوع الظاهرة، o: خيارات الشكل. */
export function drawPoster(cv, items, days, o) {
  const [W, H] = SIZES[o.size] || SIZES.story, L = LOOKS[o.look] || LOOKS.night, u = W / 1080;
  cv.width = W; cv.height = H;
  const g = cv.getContext('2d');
  g.direction = 'rtl'; g.textBaseline = 'alphabetic';
  // الخلفية: لون واحد وتوهج خفيف من زاوية الشعار
  g.fillStyle = L.bg; g.fillRect(0, 0, W, H);
  const gr = g.createRadialGradient(W * .08, H * .02, 0, W * .08, H * .02, W * .9);
  gr.addColorStop(0, L.glow); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, W, H);

  const P = 64 * u, R = W - P, rad = h => (o.corner === 'sharp' ? 6 * u : o.corner === 'pill' ? h / 2 : 22 * u);
  const shown = days.filter(d => items.some(x => x.d === d));
  const tot = items.reduce((a, x) => a + len(x), 0);

  // ---- الرأس ----
  text(g, o.title || 'جدولي الدراسي', R, P + 66 * u, W - 2 * P - 170 * u, `700 ${64 * u}px ${FD}`, L.ink);
  const sub = items.length ? `${count(shown.length, ['يوم واحد', 'يومان', 'أيام', 'يوماً'])} · ${count(items.length, SESSION)} · ${dur(tot)} أسبوعياً` : 'أضف حصصك لتظهر هنا';
  text(g, sub, R, P + 136 * u, W - 2 * P, `500 ${30 * u}px ${FB}`, L.mut);
  mark(g, P + 26 * u, P + 42 * u, 52 * u, L.ink, L.acc);
  text(g, 'مدار', P + 64 * u, P + 54 * u, 0, `700 ${30 * u}px ${FD}`, L.ink, 'left');
  g.fillStyle = L.acc; rr(g, R - 84 * u, P + 166 * u, 84 * u, 8 * u, 4 * u); g.fill();

  // ---- ملخص المواد في الأسفل ----
  let bottom = H - P;
  text(g, 'صُمم في تطبيق مدار', W / 2, bottom, 0, `500 ${24 * u}px ${FB}`, L.mut, 'center');
  bottom -= 54 * u;
  if (o.sum && items.length) {
    const subj = new Map(); items.forEach(x => { const s = subj.get(x.subj) || { m: 0, c: x.c }; s.m += len(x); subj.set(x.subj, s); });
    const chips = [...subj].sort((a, b) => b[1].m - a[1].m).map(([n, s]) => ({ t: `${n}  ${dur(s.m)}`, c: s.c }));
    g.font = `500 ${25 * u}px ${FB}`;
    const ch = 54 * u, gap = 12 * u, rows = [[]]; let w = 0;
    chips.forEach(c => { c.w = g.measureText(c.t).width + 66 * u; if (w + c.w > W - 2 * P && rows.at(-1).length) { rows.push([]); w = 0; } rows.at(-1).push(c); w += c.w + gap; });
    const use = rows.slice(0, 3);
    bottom -= use.length * (ch + gap);
    use.forEach((row, k) => {
      let x = R; const y = bottom + gap + k * (ch + gap);
      row.forEach(c => {
        g.fillStyle = L.card; rr(g, x - c.w, y, c.w, ch, ch / 2); g.fill();
        g.fillStyle = c.c; g.beginPath(); g.arc(x - 28 * u, y + ch / 2, 9 * u, 0, Math.PI * 2); g.fill();
        text(g, c.t, x - 48 * u, y + ch / 2 + 9 * u, 0, `500 ${25 * u}px ${FB}`, L.ink);
        x -= c.w + gap;
      });
    });
    bottom -= 18 * u;
  }

  const top = P + 214 * u, box = { x: P, y: top, w: W - 2 * P, h: bottom - top };
  if (!shown.length) {
    g.strokeStyle = L.line; g.lineWidth = 3 * u; g.setLineDash([14 * u, 12 * u]); rr(g, box.x, box.y, box.w, Math.min(box.h, 420 * u), 28 * u); g.stroke(); g.setLineDash([]);
    text(g, 'الجدول فارغ', W / 2, box.y + 200 * u, 0, `700 ${44 * u}px ${FD}`, L.mut, 'center');
    return cv;
  }
  const by = d => items.filter(x => x.d === d).sort(sortT);
  const blockFill = (c, x, y, w, h, r) => {
    if (o.block === 'solid') { g.fillStyle = c; rr(g, x, y, w, h, r); g.fill(); return onC(c); }
    g.fillStyle = L.card; rr(g, x, y, w, h, r); g.fill();
    if (o.block === 'soft') {
      g.fillStyle = rgba(c, .2); rr(g, x, y, w, h, r); g.fill();
      g.save(); rr(g, x, y, w, h, r); g.clip(); g.fillStyle = c; g.fillRect(x + w - 9 * u, y, 9 * u, h); g.restore();
    } else { g.strokeStyle = c; g.lineWidth = 4 * u; rr(g, x + 2 * u, y + 2 * u, w - 4 * u, h - 4 * u, Math.max(0, r - 2 * u)); g.stroke(); }
    return L.ink;
  };
  const extra = x => (o.extra ? [x.teacher, x.place].filter(Boolean).join(' · ') : '');

  if (o.layout === 'grid') {
    // أعمدة الأيام، والحصص في أماكنها من ساعات اليوم
    const lo = Math.floor(Math.min(...items.map(x => mins(x.s))) / 60), hi = Math.max(lo + 3, Math.ceil(Math.max(...items.map(x => mins(x.e))) / 60));
    const axis = 92 * u, head = 74 * u, cw = (box.w - axis) / shown.length, gh = box.h - head, py = m => box.y + head + (m - lo * 60) / ((hi - lo) * 60) * gh;
    const step = hi - lo > 10 ? 2 : 1;
    for (let h = lo; h <= hi; h += step) {
      const y = py(h * 60);
      g.fillStyle = L.line; g.fillRect(box.x, y, box.w - axis, 2 * u);
      text(g, `${h % 12 || 12}${h < 12 ? 'ص' : 'م'}`, R, y + 10 * u, 0, `500 ${24 * u}px ${FB}`, L.mut);
    }
    shown.forEach((d, k) => {
      const x = R - axis - (k + 1) * cw;
      g.fillStyle = L.day; rr(g, x + 5 * u, box.y, cw - 10 * u, 56 * u, rad(56 * u)); g.fill();
      fit(g, WD[d], x + cw / 2, box.y + 38 * u, cw - 20 * u, 26 * u, 700, FD, L.dayInk, 'center', .65);
      by(d).forEach(it => {
        const y0 = py(mins(it.s)) + 3 * u, h = Math.max(28 * u, py(mins(it.e)) - py(mins(it.s)) - 6 * u), bw = cw - 10 * u, bx = x + 5 * u;
        const ink = blockFill(it.c, bx, y0, bw, h, rad(Math.min(h, bw)));
        const pad = 14 * u, mw = bw - 2 * pad, [ls, fs] = lines2(g, it.subj, mw, Math.min(30 * u, Math.max(18 * u, h * .28)), 700, FD);
        g.save(); rr(g, bx, y0, bw, h, rad(Math.min(h, bw))); g.clip();
        const room = h - 2 * pad, tl = h > fs * (ls.length + 1.6) + 2 * pad, show = room >= fs * ls.length ? ls : [ls.join(' ')];
        show.forEach((l, j) => text(g, l, bx + bw - pad, y0 + pad + fs * (j + .85) + j * fs * .15, mw, `700 ${fs}px ${FD}`, ink));
        if (tl) {
          g.font = `500 ${fs * .72}px ${FB}`;
          const t = g.measureText(range(it)).width <= mw ? range(it) : t12(it.s);
          text(g, t, bx + bw - pad, y0 + pad + fs * (show.length + .95) + show.length * fs * .15, mw, `500 ${fs * .72}px ${FB}`, ink === L.ink ? L.mut : ink);
        }
        g.restore();
      });
    });
    return cv;
  }

  if (o.layout === 'list') {
    // بطاقة لكل يوم في عمودين متوازنين
    const two = shown.length > 2, colW = two ? (box.w - 24 * u) / 2 : box.w;
    const cols = [[], []], hsum = [0, 0];
    shown.forEach(d => { const k = two && hsum[1] < hsum[0] ? 1 : 0; cols[k].push(d); hsum[k] += 1.4 + by(d).length; });
    const units = Math.max(hsum[0], hsum[1]), gaps = Math.max(cols[0].length, cols[1].length) - 1;
    const rowH = Math.min(84 * u, (box.h - gaps * 22 * u - Math.max(cols[0].length, cols[1].length) * 30 * u) / units);
    const fs = Math.min(32 * u, rowH * .42);
    cols.forEach((list, k) => {
      let y = box.y; const x = R - k * (colW + 24 * u);
      list.forEach(d => {
        const rows = by(d), ch = rowH * (1.4 + rows.length) + 30 * u;
        g.fillStyle = L.card; rr(g, x - colW, y, colW, ch, o.corner === 'sharp' ? 6 * u : 26 * u); g.fill();
        g.fillStyle = L.day; rr(g, x - colW, y, colW, rowH * 1.4, o.corner === 'sharp' ? 6 * u : 26 * u); g.fill();
        g.fillRect(x - colW, y + rowH * .9, colW, rowH * .5);
        text(g, WD[d], x - 26 * u, y + rowH * .95, colW - 160 * u, `700 ${fs * 1.05}px ${FD}`, L.dayInk);
        text(g, dur(rows.reduce((a, r) => a + len(r), 0)), x - colW + 26 * u, y + rowH * .95, 0, `500 ${fs * .8}px ${FB}`, L.dayInk, 'left');
        rows.forEach((it, j) => {
          const yy = y + rowH * (1.4 + j) + 15 * u + rowH / 2;
          g.fillStyle = it.c; rr(g, x - 34 * u, yy - rowH * .3, 10 * u, rowH * .6, 5 * u); g.fill();
          text(g, it.subj, x - 56 * u, yy + fs * .36, colW * .5, `700 ${fs}px ${FD}`, L.ink);
          text(g, range(it), x - colW + 24 * u, yy + fs * .3, colW * .42, `500 ${fs * .74}px ${FB}`, L.mut, 'left');
          if (j < rows.length - 1) { g.fillStyle = L.line; g.fillRect(x - colW + 24 * u, yy + rowH / 2, colW - 48 * u, 2 * u); }
        });
        y += ch + 22 * u;
      });
    });
    return cv;
  }

  // صفوف: يوم في كل صف، والحصص كتل بجانب بعضها (ثلاث في السطر كحد أعلى)
  const per = Math.max(...shown.map(d => by(d).length)), cols = Math.min(3, Math.max(1, per));
  const lines = shown.map(d => Math.max(1, Math.ceil(by(d).length / cols))), totL = lines.reduce((a, b) => a + b, 0);
  const lg = 14 * u, dg = 22 * u, dayW = 138 * u;
  const lineH = Math.min(176 * u, (box.h - (shown.length - 1) * dg - (totL - shown.length) * lg) / totL);
  const fs = Math.min(38 * u, Math.max(20 * u, lineH * .24));
  let y = box.y + Math.max(0, (box.h - (totL * lineH + (shown.length - 1) * dg + (totL - shown.length) * lg)) / 2);
  shown.forEach((d, k) => {
    const list = by(d), rh = lines[k] * lineH + (lines[k] - 1) * lg;
    g.fillStyle = L.day; rr(g, R - dayW, y, dayW, rh, rad(Math.min(rh, dayW))); g.fill();
    fit(g, WD[d], R - dayW / 2, y + rh / 2 + fs * .34, dayW - 20 * u, Math.min(fs, 32 * u), 700, FD, L.dayInk, 'center', .6);
    const aw = box.w - dayW - 16 * u, ax = R - dayW - 16 * u;
    for (let ln = 0; ln < lines[k]; ln++) {
      const part = list.slice(ln * cols, ln * cols + cols), n = part.length, bw = (aw - (n - 1) * lg) / Math.max(1, n), yy = y + ln * (lineH + lg);
      part.forEach((it, j) => {
        const bx = ax - (j + 1) * bw - j * lg, r = rad(Math.min(lineH, bw));
        const ink = blockFill(it.c, bx, yy, bw, lineH, r), sub2 = ink === L.ink ? L.mut : ink, ex = extra(it), pad = o.corner === 'pill' ? Math.min(lineH / 2, 40 * u) : 24 * u;
        g.save(); rr(g, bx, yy, bw, lineH, r); g.clip();
        if (lineH < 84 * u) {
          fit(g, it.subj, bx + bw - pad, yy + lineH / 2 + fs * .35, bw * .55, fs, 700, FD, ink);
          text(g, range(it), bx + pad, yy + lineH / 2 + fs * .3, bw * .4, `500 ${fs * .7}px ${FB}`, sub2, 'left');
        } else {
          const three = ex && lineH > 130 * u, base = yy + lineH / 2 - (three ? fs * .9 : fs * .45);
          fit(g, it.subj, bx + bw - pad, base + fs * .35, bw - 2 * pad, fs, 700, FD, ink);
          text(g, range(it), bx + bw - pad, base + fs * 1.45, bw - 2 * pad, `500 ${fs * .7}px ${FB}`, sub2);
          if (three) text(g, ex, bx + bw - pad, base + fs * 2.35, bw - 2 * pad, `500 ${fs * .64}px ${FB}`, sub2);
        }
        g.restore();
      });
    }
    y += rh + dg;
  });
  return cv;
}

// ================= صورة الامتحانات =================

const EX_LAYOUTS = [['cards', 'بطاقات'], ['line', 'خط زمني'], ['tiles', 'مربعات']];
export const examDefaults = () => ({ layout: 'cards', size: 'story', look: 'night', corner: 'soft', title: 'جدول امتحاناتي', gaps: true, ...(prefs().examPoster || {}) });
const ymd = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
/** التاريخ بالأرقام: 2026/12/15 */
export const numDate = s => s.replaceAll('-', '/');
const restDays = n => (n <= 0 ? 'في اليوم نفسه' : n === 1 ? 'يوم واحد للمراجعة' : n === 2 ? 'يومان للمراجعة' : `${count(n, ['يوم', 'يومان', 'أيام', 'يوماً'])} للمراجعة`);

/** صورة جدول الامتحانات: exams مرتبة {subj, date, c}. التواريخ بالأرقام، ودون عدّ تنازلي. */
export function drawExams(cv, exams, o) {
  const [W, H] = SIZES[o.size] || SIZES.story, L = LOOKS[o.look] || LOOKS.night, u = W / 1080;
  cv.width = W; cv.height = H;
  const g = cv.getContext('2d');
  g.direction = 'rtl';
  g.fillStyle = L.bg; g.fillRect(0, 0, W, H);
  const gr = g.createRadialGradient(W * .08, H * .02, 0, W * .08, H * .02, W * .9);
  gr.addColorStop(0, L.glow); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, W, H);
  const P = 64 * u, R = W - P, rad = h => (o.corner === 'sharp' ? 6 * u : o.corner === 'pill' ? h / 2 : 24 * u);

  text(g, o.title || 'جدول امتحاناتي', R, P + 66 * u, W - 2 * P - 170 * u, `700 ${64 * u}px ${FD}`, L.ink);
  const n = exams.length;
  const sub = n ? `${count(n, ['امتحان', 'امتحانان', 'امتحانات', 'امتحاناً'])} · من ${numDate(exams[0].date)} إلى ${numDate(exams.at(-1).date)}` : 'لا امتحانات قادمة';
  text(g, sub, R, P + 136 * u, W - 2 * P, `500 ${30 * u}px ${FB}`, L.mut);
  mark(g, P + 26 * u, P + 42 * u, 52 * u, L.ink, L.acc);
  text(g, 'مدار', P + 64 * u, P + 54 * u, 0, `700 ${30 * u}px ${FD}`, L.ink, 'left');
  g.fillStyle = L.acc; rr(g, R - 84 * u, P + 166 * u, 84 * u, 8 * u, 4 * u); g.fill();
  text(g, 'بالتوفيق · صُمم في تطبيق مدار', W / 2, H - P, 0, `500 ${24 * u}px ${FB}`, L.mut, 'center');

  const top = P + 214 * u, bh = H - P - 60 * u - top;
  if (!n) { text(g, 'أضف امتحاناتك لتظهر هنا', W / 2, top + 200 * u, 0, `700 ${44 * u}px ${FD}`, L.mut, 'center'); return cv; }
  const gapText = (k, x, y, size) => {
    if (!o.gaps || k >= n - 1) return;
    const r = Math.round((ymd(exams[k + 1].date) - ymd(exams[k].date)) / 864e5) - 1;
    text(g, restDays(r), x, y, 0, `500 ${size}px ${FB}`, L.mut);
  };

  if (o.layout === 'line') {
    // خط زمني: التاريخ على اليمين، والمادة في بطاقة، وبين الامتحانات أيام المراجعة
    const gap = o.gaps ? 52 * u : 20 * u, rowH = Math.min((n <= 4 ? 210 : 140) * u, (bh - (n - 1) * gap) / n), lx = R - 236 * u;
    const fs = Math.min(48 * u, rowH * .3), oy = top + Math.max(0, (bh - n * rowH - (n - 1) * gap) * .35);
    g.fillStyle = L.line; g.fillRect(lx - 2 * u, oy + rowH / 2, 4 * u, (n - 1) * (rowH + gap));
    exams.forEach((x, k) => {
      const y = oy + k * (rowH + gap), dt = ymd(x.date), cy = y + rowH / 2;
      fit(g, numDate(x.date), R, cy - fs * .05, 196 * u, fs * .78, 700, FB, L.ink, 'right', .7);
      text(g, WD[dt.getDay()], R, cy + fs * .85, 196 * u, `500 ${fs * .56}px ${FB}`, L.mut);
      g.fillStyle = L.bg; g.beginPath(); g.arc(lx, cy, 17 * u, 0, Math.PI * 2); g.fill();
      g.fillStyle = x.c; g.beginPath(); g.arc(lx, cy, 11 * u, 0, Math.PI * 2); g.fill();
      const cx = lx - 40 * u, cw = cx - P;
      g.fillStyle = L.card; rr(g, P, y, cw, rowH, rad(rowH)); g.fill();
      g.save(); rr(g, P, y, cw, rowH, rad(rowH)); g.clip(); g.fillStyle = x.c; g.fillRect(cx - 10 * u, y, 10 * u, rowH); g.restore();
      const pad = o.corner === 'pill' ? rowH * .4 : 36 * u;
      fit(g, x.subj, cx - pad, cy + fs * .35, cw - 2 * pad, fs, 700, FD, L.ink, 'right', .6);
      gapText(k, cx - 4 * u, y + rowH + gap * .66, Math.min(24 * u, gap * .5));
    });
    return cv;
  }

  if (o.layout === 'tiles') {
    // مربعات: المادة كبيرة، والتاريخ واليوم تحتها
    const cols = n <= 4 ? 2 : n <= 9 ? 3 : 4, rows = Math.ceil(n / cols), gp = 20 * u;
    const tw = (W - 2 * P - (cols - 1) * gp) / cols, th = Math.min(tw * .82, (bh - (rows - 1) * gp) / rows), fs = Math.min(tw * .14, th * .17);
    const oy = top + Math.max(0, (bh - rows * th - (rows - 1) * gp) * .35);
    exams.forEach((x, k) => {
      const c = k % cols, r = Math.floor(k / cols), xr = R - c * (tw + gp), y = oy + r * (th + gp), dt = ymd(x.date), rr0 = o.corner === 'pill' ? 40 * u : rad(th);
      g.fillStyle = L.card; rr(g, xr - tw, y, tw, th, rr0); g.fill();
      g.save(); rr(g, xr - tw, y, tw, th, rr0); g.clip(); g.fillStyle = x.c; g.fillRect(xr - tw, y, tw, 12 * u); g.restore();
      const pad = 28 * u;
      fit(g, x.subj, xr - pad, y + th * .42, tw - 2 * pad, fs * 1.2, 700, FD, L.ink, 'right', .55);
      fit(g, numDate(x.date), xr - pad, y + th * .42 + fs * 1.45, tw - 2 * pad, fs * .78, 700, FB, x.c === '#949ca7' || x.c === '#3a4a5c' ? L.ink : x.c, 'right', .7);
      text(g, WD[dt.getDay()], xr - pad, y + th * .42 + fs * 2.4, tw - 2 * pad, `500 ${fs * .62}px ${FB}`, L.mut);
    });
    return cv;
  }

  // بطاقات: كتلة بلون المادة فيها اليوم والتاريخ، وبجانبها اسم المادة
  const two = n > 9, cw = two ? (W - 2 * P - 20 * u) / 2 : W - 2 * P, per = two ? Math.ceil(n / 2) : n, gp = o.gaps && !two ? 50 * u : 18 * u;
  const rowH = Math.min((n <= 4 ? 230 : 168) * u, (bh - (per - 1) * gp) / per), fs = Math.min(two ? 30 * u : 50 * u, rowH * .28);
  const oy = top + Math.max(0, (bh - per * rowH - (per - 1) * gp) * .35);
  exams.forEach((x, k) => {
    const col = two ? Math.floor(k / per) : 0, row = two ? k % per : k, xr = R - col * (cw + 20 * u), y = oy + row * (rowH + gp), dt = ymd(x.date);
    const r = o.corner === 'pill' ? rowH / 2 : rad(rowH);
    g.fillStyle = L.card; rr(g, xr - cw, y, cw, rowH, r); g.fill();
    if (k === 0) { g.strokeStyle = L.acc; g.lineWidth = 3 * u; rr(g, xr - cw + 1.5 * u, y + 1.5 * u, cw - 3 * u, rowH - 3 * u, r); g.stroke(); }
    const inset = 12 * u, dw = Math.min(cw * .4, Math.max(rowH * 1.25, 250 * u)), bhh = rowH - 2 * inset;
    g.fillStyle = x.c; rr(g, xr - dw - inset, y + inset, dw, bhh, o.corner === 'pill' ? bhh / 2 : o.corner === 'sharp' ? 4 * u : 18 * u); g.fill();
    const ink = onC(x.c), mid = xr - inset - dw / 2;
    fit(g, WD[dt.getDay()], mid, y + rowH / 2 - fs * .25, dw - 30 * u, fs * .6, 500, FB, ink, 'center', .7);
    fit(g, numDate(x.date), mid, y + rowH / 2 + fs * .6, dw - 30 * u, fs * .78, 700, FB, ink, 'center', .6);
    const tx = xr - dw - inset - 30 * u, tw = cw - dw - inset - 60 * u;
    fit(g, x.subj, tx, y + rowH / 2 + fs * .35, tw, fs, 700, FD, L.ink, 'right', .55);
    if (!two) gapText(k, xr - 16 * u, y + rowH + gp * .64, Math.min(24 * u, gp * .5));
  });
  return cv;
}

/** نافذة صورة الامتحانات: معاينة وخيارات مختصرة ومشاركة. */
export function openExamPoster(exams) {
  const o = examDefaults(), shown = new Set();
  const looks = Object.entries(LOOKS);
  const d = sheet('صورة الامتحانات', html`<div class="mk-poster">
    <div class="mk-prev"><canvas id="pv" role="img" aria-label="معاينة صورة الامتحانات"></canvas></div>
    <div class="mk-share"><button class="btn pri" id="sh">${icon('share', 'sm')}مشاركة</button><button class="btn" id="dl">${icon('download', 'sm')}حفظ الصورة</button></div>
    <section class="mk-sec"><div class="mk-grid">
      <label class="mk-f"><span>القالب</span><select data-sel="layout">${EX_LAYOUTS.map(([v, t]) => html`<option value="${v}" ${v === o.layout ? 'selected' : ''}>${t}</option>`)}</select></label>
      <label class="mk-f"><span>المقاس</span><select data-sel="size">${Object.entries(SIZES).map(([v, t]) => html`<option value="${v}" ${v === o.size ? 'selected' : ''}>${t[2]}</option>`)}</select></label>
      <label class="mk-f"><span>الزوايا</span><select data-sel="corner">${CORNERS.map(([v, t]) => html`<option value="${v}" ${v === o.corner ? 'selected' : ''}>${t}</option>`)}</select></label>
      <label class="mk-f"><span>العنوان</span><input id="ttl" maxlength="40" value="${o.title}"></label></div>
      <label class="chk"><input type="checkbox" data-ck="gaps" ${o.gaps ? 'checked' : ''}><span>أيام المراجعة بين الامتحانات</span></label></section>
    <section class="mk-sec"><div class="mk-h"><h3>الثيم</h3><button class="mk-more" data-more="looks">عرض الكل (${looks.length})</button></div><div class="mk-looks" id="lk"></div></section></div>`, { wide: true });
  d.classList.add('mk-pd');
  const lk = () => {
    const list = shown.has('looks') ? looks : (() => { const t = looks.slice(0, 3); return t.some(([k]) => k === o.look) ? t : [...t.slice(0, 2), looks.find(([k]) => k === o.look)]; })();
    put($('#lk', d), html`${list.map(([k, L]) => html`<button data-o="${k}" aria-pressed="${o.look === k}" style="--a:${L.bg};--b:${L.acc};--k:${L.day}"><i></i><span>${L.n}</span></button>`)}`);
    $$('[data-o]', d).forEach(b => { b.onclick = () => { o.look = b.dataset.o; keep({ examPoster: o }); lk(); paint(); }; });
  };
  let raf = 0;
  const paint = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(() => drawExams($('#pv', d), exams, o)); };
  $$('[data-sel]', d).forEach(e => { e.onchange = () => { o[e.dataset.sel] = e.value; keep({ examPoster: o }); paint(); }; });
  $$('[data-ck]', d).forEach(c => { c.onchange = () => { o[c.dataset.ck] = c.checked; keep({ examPoster: o }); paint(); }; });
  $('#ttl', d).oninput = e => { o.title = e.target.value.trim() || 'جدول امتحاناتي'; paint(); };
  $('#ttl', d).onchange = () => keep({ examPoster: o });
  $('[data-more]', d).onclick = e => { shown.has('looks') ? shown.delete('looks') : shown.add('looks'); put(e.currentTarget, shown.has('looks') ? 'عرض أقل' : `عرض الكل (${looks.length})`); lk(); };
  const out = async (btn, saveOnly) => {
    btn.disabled = true;
    try {
      await fonts();
      const cv = drawExams(document.createElement('canvas'), exams, o), b = await new Promise(r => cv.toBlob(r, 'image/png'));
      await shareImage(`${(o.title || 'امتحاناتي').replace(/[\\/:*?"<>|]+/g, ' ').trim()}.png`, b, saveOnly);
    } catch (e) { console.warn(e); toast('تعذر تجهيز الصورة.', true); } finally { btn.disabled = false; }
  };
  $('#sh', d).onclick = e => out(e.currentTarget, false);
  $('#dl', d).onclick = e => out(e.currentTarget, true);
  lk(); paint(); fonts().then(paint);
  return d;
}

/** مشاركة الصورة: قائمة المشاركة في الهاتف، أو مشاركة المتصفح، أو حفظها. */
async function shareImage(name, blob, saveOnly) {
  if (native) {
    if (saveOnly) return (await phone.Madar.save({ uri: await stash(name, blob), name, type: 'image/png' })).saved && toast('حُفظت الصورة.');
    return phone.Share.share({ title: name, files: [await stash(name, blob)], dialogTitle: 'مشاركة الجدول' }).catch(e => { if (!/cancel/i.test(e?.message || '')) throw e; });
  }
  const file = new File([blob], name, { type: 'image/png' });
  if (!saveOnly && navigator.canShare?.({ files: [file] })) return navigator.share({ files: [file], title: name }).catch(e => { if (e.name !== 'AbortError') throw e; });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  if (!saveOnly) toast('حُفظت الصورة. شاركها من معرض الصور.');
}

// ================= المنشئ =================

/** يوزّع المواد على الأيام بدورة واحدة مستمرة: كل يوم يكمل من حيث انتهى السابق،
 * فتأخذ كل مادة نصيباً متساوياً تقريباً، ولا تتكرر مادة في اليوم ما دامت المواد أكثر من حصص اليوم. */
export function autoFill({ days, subjects, from, to, len: L, brk, perDay }) {
  const slots = Math.max(0, Math.floor((mins(to) - mins(from) + brk) / (L + brk))), n = Math.min(perDay, slots), out = [], m = subjects.length;
  if (!m || !n) return out;
  let k = 0;
  days.forEach(d => {
    for (let j = 0; j < n; j++, k++) {
      const pick = subjects[k % m], s = mins(from) + j * (L + brk);
      out.push({ subj: pick.n, d, s: hhmm(s), e: hhmm(s + L), teacher: '', place: '', c: pick.c });
    }
    if (n % m === 0) k++; // وإلا بدأت كل الأيام بالمادة نفسها
  });
  return out;
}

/** يفتح المنشئ. items: الحصص الحالية؛ onSave(items) يحفظها؛ step: الخطوة الأولى (0 أو 2 لصورة الجدول فقط). */
export function openMaker(items, onSave, { step = 0, day } = {}) {
  const pf = prefs();
  const S = {
    step, items: items.map(x => ({ ...x })),
    days: new Set(items.length ? items.map(x => x.d) : (pf.days || [6, 0, 1, 2, 3, 4])),
    from: pf.from || '16:00', to: pf.to || '21:00', len: pf.len || 60, brk: pf.brk ?? 10, perDay: pf.perDay || 3,
    subjects: [], open: -1, undo: null, dirty: false, pickC: '', poster: posterDefaults(),
  };
  // المواد: ما في الجدول بألوانه، ثم آخر ما اختاره الطالب
  const addSubj = (n, c) => {
    n = String(n || '').trim().slice(0, 40);
    if (!n || S.subjects.some(s => s.n === n)) return false;
    const used = new Set(S.subjects.map(s => s.c));
    S.subjects.push({ n, c: c || (PALETTE.find(([p]) => !used.has(p)) || PALETTE[S.subjects.length % PALETTE.length])[0] });
    return true;
  };
  S.items.forEach(x => addSubj(x.subj, x.c));
  if (!S.subjects.length) (pf.subjects || []).forEach(s => addSubj(s.n, s.c));
  const colorOf = n => S.subjects.find(s => s.n === n)?.c || PALETTE[0][0];
  const days = () => ORD.filter(d => S.days.has(d));
  S.day = day != null && S.days.has(day) ? day : days()[0];
  const by = d => S.items.filter(x => x.d === d).sort(sortT);
  const clash = x => S.items.some(y => y !== x && y.d === x.d && y.s < x.e && x.s < y.e);
  const touch = () => { S.dirty = true; };
  const snap = msg => { S.undo = { items: S.items.map(x => ({ ...x })), msg }; };
  // عرض مختصر: ثلاثة خيارات (والمختار دائماً)، وزر «عرض الكل»
  S.more = new Set();
  const few = (key, arr, n, on = () => false) => {
    if (S.more.has(key) || arr.length <= n + 1) return arr;
    const top = arr.slice(0, n), sel = arr.filter(x => on(x) && !top.includes(x));
    return [...top.slice(0, n - sel.length), ...sel];
  };
  const more = (key, total, n) => (total > n + (key === 'subs' ? 0 : 1) ? html`<button class="mk-more" data-more="${key}" aria-expanded="${S.more.has(key)}">${S.more.has(key) ? 'عرض أقل' : `عرض الكل (${total})`}</button>` : '');
  const pick = (id, label, opts, val) => html`<label class="mk-f"><span>${label}</span><select data-sel="${id}">${opts.map(([v, t]) => html`<option value="${v}" ${String(v) === String(val) ? 'selected' : ''}>${t}</option>`)}</select></label>`;

  const d = sheet('منشئ الجدول', html`<div class="mk">
    <ol class="mk-steps" aria-label="الخطوات">${['الأساس', 'الحصص', 'الشكل'].map((t, k) => html`<li><button data-step="${k}"><i class="n">${k + 1}</i><span>${t}</span></button></li>`)}</ol>
    <div class="mk-body"></div><footer class="mk-foot"></footer></div>`, { wide: true });
  d.classList.add('mk-d');
  const x = $('header [data-close]', d); x.removeAttribute('data-close');
  x.onclick = async () => { if (!S.dirty || await ask('الخروج دون حفظ؟', 'تغييراتك على الجدول لم تُحفظ بعد.', 'خروج', true)) d.close(); };
  d.addEventListener('cancel', e => { if (S.dirty) { e.preventDefault(); x.onclick(); } });
  const body = $('.mk-body', d), foot = $('.mk-foot', d);

  const go = k => {
    if (k > 0 && !S.days.size) return toast('اختر يوماً واحداً على الأقل.', true);
    if (k > 0 && S.to <= S.from) return toast('وقت النهاية يجب أن يكون بعد البداية.', true);
    if (k > 0) keep({ days: days(), from: S.from, to: S.to, len: S.len, brk: S.brk, subjects: S.subjects });
    if (!S.days.has(S.day)) S.day = days()[0];
    S.step = k; S.open = -1; render(); body.scrollTop = 0; d.scrollTop = 0;
  };

  // ---------- الخطوة 1: الأساس ----------
  const fits = () => Math.max(0, Math.floor((mins(S.to) - mins(S.from) + S.brk) / (S.len + S.brk)));
  const step1 = () => {
    const lost = S.items.filter(i => !S.days.has(i.d)).length, on = n => S.subjects.some(s => s.n === n);
    const all = SUBJECTS.concat(S.subjects.map(s => s.n).filter(n => !SUBJECTS.includes(n))), rest = all.filter(n => !on(n));
    const subs = [...all.filter(on), ...(S.more.has('subs') ? rest : rest.slice(0, 3))];
    return html`<section class="mk-sec"><div class="mk-h"><h3>أيام دراستك</h3><div class="mk-pre">
        <button class="mk-lnk" data-pre="6,0,1,2,3,4">السبت – الخميس</button><button class="mk-lnk" data-pre="6,0,1,2,3,4,5">الكل</button></div></div>
      <div class="mk-days">${ORD.map(k => html`<button data-day="${k}" aria-pressed="${S.days.has(k)}"><span>${SHORT[k]}</span>${by(k).length ? html`<small class="n">${by(k).length}</small>` : ''}</button>`)}</div>
      ${lost ? html`<p class="note b sm">${icon('trash', 'sm')}عند الحفظ تُحذف ${count(lost, SESSION)} من الأيام التي ألغيتها.</p>` : ''}</section>
    <section class="mk-sec"><div class="mk-h"><h3>موادك</h3><span class="mut sm">${S.subjects.length ? `${S.subjects.length} مختارة` : 'اختر ما تدرسه'}</span></div>
      <div class="chips mk-subs">${subs.map(n => html`<button class="chip" data-sub="${n}" aria-pressed="${on(n)}" style="${on(n) ? `--c:${colorOf(n)}` : ''}">${on(n) ? html`<i class="mk-dot"></i>` : icon('plus', 'sm')}${n}</button>`)}
        ${more('subs', rest.length, 3)}</div>
      <form class="mk-add" id="nsub"><input name="n" maxlength="40" placeholder="مادة أخرى أو نشاط…" aria-label="مادة جديدة"><button class="btn s">إضافة</button></form></section>
    <section class="mk-sec"><h3>وقت المذاكرة اليومي</h3>
      <div class="mk-grid"><label class="mk-f"><span>من</span><input type="time" id="from" value="${S.from}"></label><label class="mk-f"><span>إلى</span><input type="time" id="to" value="${S.to}"></label>
        ${pick('len', 'طول الحصة', LENS.map(m => [m, dur(m)]), S.len)}${pick('brk', 'الاستراحة', BRKS.map(m => [m, m ? dur(m) : 'بلا استراحة']), S.brk)}</div>
      <p class="mk-fit">${icon('clock', 'sm')}<span>${fits() ? html`يتسع اليوم لـ <b class="n">${fits()}</b> ${fits() === 1 ? 'حصة' : fits() === 2 ? 'حصتين' : 'حصص'}، من ${t12(S.from)} إلى ${t12(S.to)}.` : 'الوقت أقصر من حصة واحدة. وسّعه أو قصّر الحصة.'}</span></p></section>`;
  };

  // ---------- الخطوة 2: الحصص ----------
  const next = dd => { const l = by(dd).at(-1); return l ? mins(l.e) + S.brk : mins(S.from); };
  const addTo = (dd, n) => {
    if (S.items.length >= MAX_ITEMS) return toast(`الجدول ممتلئ: ${MAX_ITEMS} حصة كحد أعلى.`, true);
    const s = next(dd);
    if (s + S.len > DAYMIN) return toast(`لا وقت بعد آخر حصة في ${WD[dd]}.`, true);
    S.items.push({ subj: n, d: dd, s: hhmm(s), e: hhmm(s + S.len), teacher: '', place: '', c: colorOf(n) });
    S.open = -1; touch(); render(); flash(`[data-x="${S.items.length - 1}"]`);
  };
  const pack = dd => { let t = mins(S.from); by(dd).forEach(it => { const L = len(it); it.s = hhmm(t); it.e = hhmm(Math.min(DAYMIN, t + L)); t += L + S.brk; }); };
  const step2 = () => {
    const list = by(S.day), empty = !S.items.some(i => S.days.has(i.d));
    const auto = html`<section class="mk-auto ${empty ? 'big' : ''}">
      <div class="grow"><b>${icon('refresh', 'sm')}املأ الأسبوع تلقائياً</b><small>${S.subjects.length ? `يوزّع ${S.subjects.length} مواد على ${count(S.days.size, ['يوم واحد', 'يومين', 'أيام', 'يوماً'])}، بالتناوب ودون تكرار في اليوم.` : 'اختر موادك في الخطوة الأولى أولاً.'}</small></div>
      <div class="mk-step" aria-label="حصص كل يوم"><button class="ib" data-per="-1" aria-label="أقل">${icon('minus', 'sm')}</button><span><b class="n">${Math.min(S.perDay, fits())}</b><small>يومياً</small></span><button class="ib" data-per="1" aria-label="أكثر">${icon('plus', 'sm')}</button></div>
      <button class="btn ${empty ? 'pri' : ''} s" id="auto" ${S.subjects.length && fits() ? '' : 'disabled'}>وزّع</button></section>`;
    return html`${S.undo ? html`<div class="mk-undo" role="status"><span>${S.undo.msg}</span><button class="btn s ghost" id="undo">${icon('undo', 'sm')}تراجع</button></div>` : ''}
      ${auto}
      <div class="mk-tabs" role="tablist">${days().map(k => html`<button role="tab" data-tab="${k}" aria-selected="${k === S.day}">${SHORT[k]}${by(k).length ? html`<small class="n">${by(k).length}</small>` : ''}</button>`)}</div>
      <section class="mk-sec mk-list">
        ${list.length ? list.map(it => {
          const i = S.items.indexOf(it), on = S.open === i;
          return html`<div class="mk-s ${on ? 'open' : ''} ${clash(it) ? 'clash' : ''}" style="--c:${it.c}">
            <button class="mk-sh" data-x="${i}" aria-expanded="${on}"><span class="grow"><b>${it.subj}</b><small class="n">${range(it)}${clash(it) ? ' · يتداخل' : ''}</small></span><span class="tag n">${dur(len(it))}</span></button>
            ${on ? html`<div class="mk-ed">
              <div class="mk-grid">${pick('sw', 'المادة', S.subjects.map(z => [z.n, z.n]), it.subj)}${pick('ln', 'المدة', [...new Set([...LENS, len(it)])].sort((a, b) => a - b).map(m => [m, dur(m)]), len(it))}
                <div class="mk-f full"><span>البداية</span><div class="mk-tm"><button class="ib" data-mv="-15" aria-label="قبل 15 دقيقة">${icon('minus', 'sm')}</button><input type="time" id="st" value="${it.s}" aria-label="وقت البداية"><button class="ib" data-mv="15" aria-label="بعد 15 دقيقة">${icon('plus', 'sm')}</button></div></div>
                <label class="mk-f"><span>المدرس</span><input id="tc" maxlength="60" value="${it.teacher || ''}" placeholder="اختياري"></label><label class="mk-f"><span>المكان</span><input id="pl" maxlength="60" value="${it.place || ''}" placeholder="اختياري"></label></div>
              <div class="row sb"><button class="btn s ghost" data-dup>${icon('plus', 'sm')}حصة مثلها بعدها</button><button class="btn s ghost danger" data-rm>${icon('trash', 'sm')}حذف</button></div></div>` : ''}</div>`;
        }) : html`<p class="mk-empty">${icon('cal')}<span>يوم ${WD[S.day]} فارغ. اضغط مادة من الأسفل فتُضاف في أول وقت متاح.</span></p>`}
        <div class="row mk-dact">${list.length ? html`<button class="btn s ghost" id="cp">${icon('link', 'sm')}كرّر اليوم على…</button><button class="btn s ghost" id="pk">${icon('clock', 'sm')}رتّب الأوقات</button><button class="btn s ghost danger" id="clr">${icon('trash', 'sm')}أفرغ</button>` : ''}</div>
      </section>`;
  };

  const palette = () => html`<section class="mk-pal"><span class="mk-lb">${icon('plus', 'sm')}اضغط لإضافة حصة إلى ${WD[S.day]} · تبدأ ${t12(hhmm(Math.min(next(S.day), DAYMIN)))}</span>
        <div class="chips fchips">${S.subjects.map(s => html`<button class="chip mk-pc" data-pc="${s.n}" style="--c:${s.c}"><i class="mk-dot"></i>${s.n}</button>`)}<button class="chip ghost" data-step="0">${icon('edit', 'sm')}المواد</button></div></section>`;

  // ---------- الخطوة 3: الشكل ----------
  const step3 = () => {
    const o = S.poster, used = S.subjects.filter(z => S.items.some(i => i.subj === z.n)), looks = Object.entries(LOOKS);
    return html`<div class="mk-prev"><canvas id="pv" role="img" aria-label="معاينة صورة الجدول"></canvas></div>
      <div class="mk-share"><button class="btn" id="sh">${icon('share', 'sm')}مشاركة</button><button class="btn" id="dl">${icon('download', 'sm')}حفظ الصورة</button></div>
      <section class="mk-sec"><h3>التصميم</h3><div class="mk-grid">${pick('layout', 'القالب', LAYOUTS, o.layout)}${pick('size', 'المقاس', Object.entries(SIZES).map(([k, v]) => [k, v[2]]), o.size)}
        ${pick('block', 'الكتل', BLOCKS, o.block)}${pick('corner', 'الزوايا', CORNERS, o.corner)}</div></section>
      <section class="mk-sec"><div class="mk-h"><h3>الثيم</h3>${more('looks', looks.length, 3)}</div>
        <div class="mk-looks">${few('looks', looks, 3, ([k]) => k === o.look).map(([k, L]) => html`<button data-o="look" data-v="${k}" aria-pressed="${o.look === k}" style="--a:${L.bg};--b:${L.acc};--k:${L.day}"><i></i><span>${L.n}</span></button>`)}</div></section>
      ${used.length ? html`<section class="mk-sec"><div class="mk-h"><h3>ألوان المواد</h3>${more('cols', used.length, 3)}</div>
        <div class="chips mk-subs">${few('cols', used, 3, z => z.n === S.pickC).map(z => html`<button class="chip" data-pk="${z.n}" aria-pressed="${S.pickC === z.n}" style="--c:${z.c}"><i class="mk-dot"></i>${z.n}</button>`)}</div>
        ${S.pickC ? html`<div class="mk-sw" role="radiogroup" aria-label="لون ${S.pickC}">${few('sw', PALETTE, 6, ([c]) => c === colorOf(S.pickC)).map(([c, n]) => html`<button role="radio" data-col="${c}" aria-checked="${colorOf(S.pickC) === c}" aria-label="${n}" style="--c:${c}"></button>`)}
          ${S.more.has('sw') ? '' : html`<button class="sw-all" data-more="sw" aria-label="ألوان أخرى">+${PALETTE.length - 6}</button>`}</div>` : html`<p class="mut sm">اختر مادة لتغيير لونها في الصورة والجدول.</p>`}</section>` : ''}
      <section class="mk-sec"><label class="mk-f"><span>العنوان</span><input id="ttl" maxlength="40" value="${o.title}"></label>
        <div class="mk-checks"><label class="chk"><input type="checkbox" data-ck="extra" ${o.extra ? 'checked' : ''}><span>المدرس والمكان</span></label>
        <label class="chk"><input type="checkbox" data-ck="sum" ${o.sum ? 'checked' : ''}><span>ساعات كل مادة</span></label></div></section>`;
  };
  let raf = 0;
  const paint = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(() => { const cv = $('#pv', d); if (cv) drawPoster(cv, S.items.filter(i => S.days.has(i.d)), days(), S.poster); }); };
  const savePoster = () => keep({ poster: S.poster });
  const blob = () => new Promise(res => { const cv = document.createElement('canvas'); drawPoster(cv, S.items.filter(i => S.days.has(i.d)), days(), S.poster); cv.toBlob(res, 'image/png'); });

  // ---------- الرسم والأحداث ----------
  const flash = q => requestAnimationFrame(() => { const e = $(q, d); if (e) { e.closest('.mk-s')?.classList.add('new'); e.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); } });
  const render = () => {
    const k = S.step;
    $$('[data-step]', $('.mk-steps', d)).forEach((b, j) => { b.setAttribute('aria-current', j === k ? 'step' : 'false'); b.classList.toggle('done', j < k); });
    put($('header h2', d), ['ابدأ من الأساس', 'رتّب حصصك', 'صورة الجدول'][k]);
    put(body, k === 0 ? step1() : k === 1 ? step2() : step3());
    const n = S.items.filter(i => S.days.has(i.d)).length;
    put(foot, html`${k === 1 ? palette() : ''}<div class="mk-nav">${k ? html`<button class="btn" data-step="${k - 1}">${icon('back', 'sm')}رجوع</button>` : ''}
      ${k < 2 ? html`<button class="btn pri grow" data-step="${k + 1}">${k === 0 ? 'التالي: الحصص' : 'التالي: الشكل'}${icon('go', 'sm')}</button>`
        : html`<button class="btn pri grow" id="save">${icon('check', 'sm')}حفظ الجدول <small class="n">(${count(n, SESSION)})</small></button>`}</div>`);
    bind();
    if (k === 2) fonts().then(paint), paint();
  };
  const bind = () => {
    $$('[data-step]', d).forEach(b => { b.onclick = () => go(Number(b.dataset.step)); });
    // الخطوة 1
    $$('[data-day]', body).forEach(b => { b.onclick = () => { const k = Number(b.dataset.day); S.days.has(k) ? S.days.delete(k) : S.days.add(k); touch(); render(); }; });
    $$('[data-pre]', body).forEach(b => { b.onclick = () => { S.days = new Set(b.dataset.pre.split(',').map(Number)); touch(); render(); }; });
    $$('[data-sub]', body).forEach(b => { b.onclick = () => {
      const n = b.dataset.sub, i = S.subjects.findIndex(s => s.n === n);
      if (i < 0) addSubj(n); else if (S.items.some(x => x.subj === n)) return toast(`${n} موجودة في حصص الجدول. احذف حصصها أولاً.`, true); else S.subjects.splice(i, 1);
      touch(); render();
    }; });
    $('#nsub', body)?.addEventListener('submit', e => { e.preventDefault(); const v = e.target.n.value; if (addSubj(v)) { touch(); render(); $('#nsub input', body)?.focus(); } else if (v.trim()) toast('هذه المادة مضافة.'); });
    $('#from', body)?.addEventListener('change', e => { S.from = e.target.value || S.from; render(); });
    $('#to', body)?.addEventListener('change', e => { S.to = e.target.value || S.to; render(); });
    $$('[data-more]', body).forEach(b => { b.onclick = () => { const k = b.dataset.more; S.more.has(k) ? S.more.delete(k) : S.more.add(k); render(); }; });
    const sel = (k, f) => { const e = $(`[data-sel="${k}"]`, body); if (e) e.onchange = () => f(e.value); };
    sel('len', v => { S.len = Number(v); render(); });
    sel('brk', v => { S.brk = Number(v); render(); });
    ['layout', 'size', 'block', 'corner'].forEach(k => sel(k, v => { S.poster[k] = v; savePoster(); paint(); }));
    // الخطوة 2
    $$('[data-tab]', body).forEach(b => { b.onclick = () => { S.day = Number(b.dataset.tab); S.open = -1; render(); }; });
    $$('[data-pc]', foot).forEach(b => { b.onclick = () => addTo(S.day, b.dataset.pc); });
    $$('[data-x]', body).forEach(b => { b.onclick = () => { const i = Number(b.dataset.x); S.open = S.open === i ? -1 : i; render(); }; });
    $$('[data-per]', body).forEach(b => { b.onclick = () => { S.perDay = Math.max(1, Math.min(Math.max(1, fits()), Math.min(S.perDay, fits()) + Number(b.dataset.per))); keep({ perDay: S.perDay }); render(); }; });
    $('#auto', body)?.addEventListener('click', () => {
      const list = autoFill({ days: days(), subjects: S.subjects, from: S.from, to: S.to, len: S.len, brk: S.brk, perDay: S.perDay });
      const keepOther = S.items.filter(i => !S.days.has(i.d));
      if (keepOther.length + list.length > MAX_ITEMS) return toast(`لا يتسع الجدول: الحد ${MAX_ITEMS} حصة. قلّل الحصص اليومية.`, true);
      snap(`وُزعت ${count(list.length, SESSION)} على الأسبوع.`);
      S.items = [...keepOther, ...list]; S.open = -1; touch(); render();
    });
    $('#undo', body)?.addEventListener('click', () => { S.items = S.undo.items; S.undo = null; render(); });
    const it = S.items[S.open];
    if (it) {
      /** يغيّر وقت الحصة، ويؤخر ما بعدها إن تداخل معها، مع الاستراحة نفسها. */
      const set = (s, e) => {
        if (s < 0 || e > DAYMIN || e <= s) return toast('خارج حدود اليوم.', true);
        const old = S.items.map(z => ({ s: z.s, e: z.e })), after = by(it.d).filter(z => z !== it && z.s >= it.s);
        it.s = hhmm(s); it.e = hhmm(e);
        let end = e, moved = 0;
        for (const z of after) {
          if (mins(z.s) >= end) break;
          const L = len(z), ns = end + S.brk;
          if (ns + L > DAYMIN) { S.items.forEach((q, j) => Object.assign(q, old[j])); return toast('لا يتسع اليوم لتأخير الحصص التالية.', true); }
          z.s = hhmm(ns); z.e = hhmm(ns + L); end = ns + L; moved++;
        }
        if (moved) toast(`تأخرت ${count(moved, SESSION)} بعدها لتبقى دون تداخل.`);
        touch(); render();
      };
      $$('[data-mv]', body).forEach(b => { b.onclick = () => { const m = Number(b.dataset.mv); set(mins(it.s) + m, mins(it.e) + m); }; });
      $('#st', body)?.addEventListener('change', e => { if (e.target.value) set(mins(e.target.value), mins(e.target.value) + len(it)); });
      sel('ln', v => set(mins(it.s), mins(it.s) + Number(v)));
      sel('sw', v => { it.subj = v; it.c = colorOf(v); touch(); render(); });
      $('#tc', body)?.addEventListener('change', e => { it.teacher = e.target.value.trim(); touch(); });
      $('#pl', body)?.addEventListener('change', e => { it.place = e.target.value.trim(); touch(); });
      $('[data-rm]', body).onclick = () => { snap(`حُذفت ${it.subj}.`); S.items.splice(S.open, 1); S.open = -1; touch(); render(); };
      $('[data-dup]', body).onclick = () => { S.open = -1; addTo(it.d, it.subj); };
    }
    $('#pk', body)?.addEventListener('click', () => { snap(`رُتبت أوقات ${WD[S.day]} من ${t12(S.from)}.`); pack(S.day); touch(); render(); });
    $('#clr', body)?.addEventListener('click', () => { snap(`أُفرغ يوم ${WD[S.day]}.`); S.items = S.items.filter(i => i.d !== S.day); S.open = -1; touch(); render(); });
    $('#cp', body)?.addEventListener('click', () => {
      const src = by(S.day), pick = new Set(), others = days().filter(k => k !== S.day);
      if (!others.length) return toast('أضف أياماً أخرى في الخطوة الأولى.', true);
      const m = sheet(`كرّر ${WD[S.day]}`, html`<div class="stack"><p class="mut sm">حصص الأيام التي تختارها تُستبدل بحصص ${WD[S.day]} (${count(src.length, SESSION)}).</p>
        <div class="chips">${others.map(k => html`<button class="chip" data-p="${k}" aria-pressed="false">${WD[k]}${by(k).length ? html` <small class="n">(${by(k).length})</small>` : ''}</button>`)}</div>
        <button class="btn pri block" id="go" disabled>تكرار</button></div>`);
      $$('[data-p]', m).forEach(b => { b.onclick = () => { const k = Number(b.dataset.p); pick.has(k) ? pick.delete(k) : pick.add(k); b.setAttribute('aria-pressed', pick.has(k)); $('#go', m).disabled = !pick.size; }; });
      $('#go', m).onclick = () => {
        const rest = S.items.filter(i => !pick.has(i.d)), add = [...pick].flatMap(k => src.map(i => ({ ...i, d: k })));
        if (rest.length + add.length > MAX_ITEMS) return toast(`لا يتسع الجدول: الحد ${MAX_ITEMS} حصة.`, true);
        snap(`كُرر ${WD[S.day]} على ${count(pick.size, ['يوم واحد', 'يومين', 'أيام', 'يوماً'])}.`);
        S.items = [...rest, ...add]; m.close(); touch(); render();
      };
    });
    // الخطوة 3
    $$('[data-o]', body).forEach(b => { b.onclick = () => {
      S.poster[b.dataset.o] = b.dataset.v; savePoster();
      $$(`[data-o="${b.dataset.o}"]`, body).forEach(z => z.setAttribute(z.hasAttribute('aria-pressed') ? 'aria-pressed' : 'aria-selected', z === b));
      paint();
    }; });
    $$('[data-ck]', body).forEach(c => { c.onchange = () => { S.poster[c.dataset.ck] = c.checked; savePoster(); paint(); }; });
    $('#ttl', body)?.addEventListener('input', e => { S.poster.title = e.target.value.trim() || 'جدولي الدراسي'; paint(); });
    $('#ttl', body)?.addEventListener('change', savePoster);
    $$('[data-pk]', body).forEach(b => { b.onclick = () => { S.pickC = S.pickC === b.dataset.pk ? '' : b.dataset.pk; render(); }; });
    $$('[data-col]', body).forEach(b => { b.onclick = () => {
      const s = S.subjects.find(z => z.n === S.pickC); if (!s) return;
      s.c = b.dataset.col; S.items.forEach(i => { if (i.subj === s.n) i.c = s.c; }); touch(); render();
    }; });
    const out = async (btn, saveOnly) => {
      btn.disabled = true;
      try { await fonts(); await shareImage(`${(S.poster.title || 'جدولي').replace(/[\\/:*?"<>|]+/g, ' ').trim()}.png`, await blob(), saveOnly); } catch (e) { console.warn(e); toast('تعذر تجهيز الصورة.', true); } finally { btn.disabled = false; }
    };
    $('#sh', body)?.addEventListener('click', e => out(e.currentTarget, false));
    $('#dl', body)?.addEventListener('click', e => out(e.currentTarget, true));
    $('#save', foot)?.addEventListener('click', async e => {
      const b = e.currentTarget, list = S.items.filter(i => S.days.has(i.d));
      b.disabled = true; b.classList.add('wait');
      try { await onSave(list); S.dirty = false; keep({ subjects: S.subjects }); d.close(); toast(`حُفظ الجدول: ${count(list.length, SESSION)}.`); }
      catch (err) { console.warn(err); toast('تعذر الحفظ. أعد المحاولة.', true); }
      finally { b.disabled = false; b.classList.remove('wait'); }
    });
  };
  render();
  return d;
}

/** صورة الجدول وحدها، من صفحة الأسبوع. */
export const openPoster = (items, onSave) => openMaker(items, onSave, { step: 2 });

/** أدوات الرسم نفسها لتقرير الأسبوع (2.6)، حتى تبقى هوية الصور واحدة */
export const posterKit = { FD, FB, fonts, text, fit, rr, mark, shareImage };
