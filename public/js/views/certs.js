import { S } from '../store.js';
import { R, makeCert, today } from '../ops.js';
import { CERTS, dayToDate } from '../econ.js';
import { APP } from '../config.js';
import { onSnapshot, query, orderBy, limit } from '../fb.js';
import { $, $$, html, put, raw, esc, head, icon, hm, form, sheet, stars } from '../ui.js';

const SK = { official: ['#ffffff', '#1c2b55', '#a67c1f'], rosy: ['#fff2f7', '#9c2a5f', '#f19bc0'], space: ['#0b1230', '#f3f6ff', '#f5b83d'], fantasy: ['#1d1240', '#f7edff', '#7fe3d4'], royal: ['#fdf8ea', '#3c1220', '#b8902c'] };
const KIND = { daySec: 'ساعات اليوم', seasonSec: 'ساعات الموسم', totalSec: 'مجموع الساعات' };
export function certSVG(c) {
  const [bg, ink, ac] = SK[c.tpl], t = (y, s, f, x, w = 400) => `<text x="421" y="${y}" font-size="${s}" fill="${f}" font-weight="${w}" text-anchor="middle" direction="rtl">${esc(x)}</text>`;
  const stars = c.tpl === 'space' || c.tpl === 'fantasy' ? Array.from({ length: 46 }, (_, i) => `<circle cx="${(i * 197) % 842}" cy="${(i * 131) % 595}" r="${i % 4 ? 1.2 : 2.400}" fill="${i % 5 ? ink : ac}" opacity=".6"/>`).join('') : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 842 595" font-family="Alexandria, 'IBM Plex Sans Arabic', sans-serif"><rect width="842" height="595" fill="${bg}"/>${stars}<rect x="26" y="26" width="790" height="543" fill="none" stroke="${ac}" stroke-width="5"/><rect x="38" y="38" width="766" height="519" fill="none" stroke="${ac}" stroke-width="1"/>
  <g transform="translate(421 104)" fill="none" stroke="${ac}" stroke-width="4"><circle r="26"/><ellipse rx="46" ry="13" transform="rotate(-24)"/></g>${t(192, 40, ink, c.title, 700)}${t(244, 20, ink, 'تُمنح هذه الشهادة إلى')}${t(312, 46, ac, c.name, 700)}${t(372, 22, ink, 'تقديراً لإنجازه في الدراسة')}${t(430, 36, ink, hm(c.sec), 700)}${t(462, 18, ink, KIND[c.kind])}
  <text x="760" y="528" font-size="16" fill="${ink}" text-anchor="start" direction="rtl">${esc(APP.name)}</text><text x="82" y="528" font-size="16" fill="${ink}" text-anchor="end" direction="rtl">${dayToDate(c.dayNum).toISOString().slice(0, 10)}</text></svg>`;
}
function show(c) {
  const d = sheet('الشهادة', html`<div class="stack"><div class="certp">${raw(certSVG(c))}</div><div class="row end noprint"><button class="btn" id="dl">حفظ صورة</button><button class="btn pri" id="pr">${icon('print', 'sm')}طباعة أو PDF</button></div></div>`, { wide: true });
  $('#pr', d).onclick = () => { document.body.classList.add('pc'); print(); document.body.classList.remove('pc'); };
  $('#dl', d).onclick = () => {
    const i = new Image(), u = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(certSVG(c));
    i.onload = () => { const v = document.createElement('canvas'); v.width = 1684; v.height = 1190; v.getContext('2d').drawImage(i, 0, 0, 1684, 1190); const a = document.createElement('a'); a.href = v.toDataURL('image/png'); a.download = 'certificate.png'; a.click(); };
    i.src = u;
  };
}
export default async function (root, _a, { off }) {
  put(root, html`${head('شهاداتي', 'شهادات تحفيزية مرتبطة بسجل ساعاتك، وليست وثائق أكاديمية.')}<div class="stack lg"><section class="g3">${Object.entries(CERTS).map(([k, c]) => html`<button class="card stack" data-t="${k}"><div class="certp">${raw(certSVG({ tpl: k, title: 'شهادة إنجاز', name: S.me.name, sec: 18000, kind: 'daySec', dayNum: today() }))}</div><b>${c.name}</b><span class="tag g">${stars(c.price)}</span></button>`)}</section><section id="l"></section></div>`);
  $$('[data-t]', root).forEach(b => { b.onclick = () => form(`شهادة ${CERTS[b.dataset.t].name}`, [
    { k: 'name', label: 'الاسم على الشهادة', min: 2, max: 60, val: S.me.name }, { k: 'title', label: 'العنوان', min: 2, max: 80, val: 'شهادة إنجاز دراسي' },
    { k: 'kind', label: 'الساعات المكتوبة', type: 'select', opts: Object.entries(KIND) },
  ], `إنشاء مقابل ${stars(CERTS[b.dataset.t].price)}`, async v => { const c = await makeCert(S.uid, { ...v, tpl: b.dataset.t }); setTimeout(() => show(c), 50); }); });
  off(onSnapshot(query(R.subs(S.uid, 'certs'), orderBy('at', 'desc'), limit(50)), s => {
    const all = s.docs.map(d => d.data());
    put($('#l', root), all.length ? html`<h2>السجل</h2><div class="card">${all.map((c, i) => html`<button class="li" data-i="${i}"><span class="grow"><b>${c.title}</b><small>${c.name}، ${hm(c.sec)} (${KIND[c.kind]})</small></span><span class="tag">${CERTS[c.tpl].name}</span></button>`)}</div>` : '');
    $$('[data-i]', root).forEach(b => { b.onclick = () => show(all[b.dataset.i]); });
  }));
}
