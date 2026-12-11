// أوسمة الإنجازات بهوية مدار: قرص بلون الدرجة، وحوله مدار مفتوح ينتهي بقمر، وفي وسطه رمز المجموعة.
// شكل القرص يتغير مع الدرجة: دائرة ثم مسدس ثم ثماني بأطراف. SVG نصي يُستعمل في الصفحة وفي صورة المشاركة.
const TINT = [
  null,
  ['#E7A877', '#9A5B2E', '#5B3216'], // برونزي
  ['#F4F7FA', '#A9B5C2', '#56636F'], // فضي
  ['#FFE28F', '#E1A400', '#7A5300'], // ذهبي
  ['#7DFFB4', '#13A35A', '#0B4A2B'], // زمردي
  ['#3A4A5B', '#172029', '#3DFF8B'], // ليلي
  ['#FFE9A8', '#3DFF8B', '#172029'], // أسطوري
];
const GLYPH = {
  hours: '<circle cx="0" cy="0" r="13"/><path d="M0 -7v7l5 3"/>',
  streak: '<path d="M0 -14c5 6 9 9 9 15a9 9 0 0 1-18 0c0-4 2-7 5-9 0 4 2 6 4 6 0-5-2-8 0-12z"/>',
  sessions: '<circle cx="0" cy="0" r="5"/><ellipse rx="15" ry="6" transform="rotate(-24)"/>',
  exams: '<path d="M-9 -13h13l5 5v21h-18z"/><path d="M-4 -2h8M-4 4h8M-4 9h5"/>',
};
const poly = (n, r, rot = 0) => Array.from({ length: n }, (_, i) => { const a = rot + (i * 2 * Math.PI) / n; return `${(r * Math.cos(a)).toFixed(2)},${(r * Math.sin(a)).toFixed(2)}`; }).join(' ');
const star = (n, r1, r2) => Array.from({ length: n * 2 }, (_, i) => { const r = i % 2 ? r2 : r1, a = -Math.PI / 2 + (i * Math.PI) / n; return `${(r * Math.cos(a)).toFixed(2)},${(r * Math.sin(a)).toFixed(2)}`; }).join(' ');

let seq = 0;
/** وسام الإنجاز. a من ACH، وsize بالبكسل. */
export function badgeSvg(a, size = 96) {
  const t = Math.min(6, Math.max(1, a.t || 1)), [hi, mid, lo] = TINT[t], id = `b${++seq}`;
  const dark = t >= 5, ink = dark ? (t === 6 ? '#FFE9A8' : '#F4EFE6') : lo;
  const disc = t <= 2 ? `<circle r="34"/>` : t <= 4 ? `<polygon points="${poly(6, 37, -Math.PI / 2)}"/>` : `<polygon points="${star(8, 39, 32)}"/>`;
  // المدار المفتوح: قوس لا يكتمل، وقمر أخضر عند طرفه
  const ring = `<path d="M -37.5 18 A 41.5 41.5 0 1 1 18 37.5" fill="none" stroke="${dark ? '#3DFF8B' : mid}" stroke-width="3.2" stroke-linecap="round" opacity="${dark ? 1 : .85}"/><circle cx="18" cy="37.5" r="4.6" fill="#3DFF8B" stroke="${dark ? '#172029' : '#fff'}" stroke-width="1.6"/>`;
  return `<svg class="bdg-svg" viewBox="-50 -50 100 100" width="${size}" height="${size}" aria-hidden="true">
    <defs><linearGradient id="${id}" x1="0" y1="-1" x2="0" y2="1"><stop offset="0" stop-color="${hi}"/><stop offset=".55" stop-color="${mid}"/><stop offset="1" stop-color="${t === 6 ? '#0B7A45' : lo}"/></linearGradient>
    <radialGradient id="${id}s" cx=".35" cy=".25" r=".7"><stop offset="0" stop-color="#fff" stop-opacity=".55"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient></defs>
    ${ring}
    <g fill="url(#${id})" stroke="${dark ? '#3DFF8B' : lo}" stroke-width="1.4" stroke-opacity="${dark ? .7 : .35}">${disc}</g>
    <g fill="url(#${id}s)">${disc}</g>
    ${t >= 3 ? `<circle r="25" fill="none" stroke="${ink}" stroke-opacity=".35" stroke-width="1.2" stroke-dasharray="2 3"/>` : ''}
    <g fill="none" stroke="${ink}" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round">${GLYPH[a.g] || GLYPH.hours}</g>
  </svg>`;
}

/** رابط صورة للوسام، لرسمه على لوحة صورة المشاركة. */
export const badgeUrl = (a, size = 160) => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(badgeSvg(a, size).replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" '))}`;
