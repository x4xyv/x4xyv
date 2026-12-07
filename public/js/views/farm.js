import { S, on, owns } from '../store.js';
import { R, plant, harvest, buy, today } from '../ops.js';
import { CROPS, FARM_DAILY_CAP, FARM_FREE_PLOTS, FARM_MAX_PLOTS, ITEM } from '../econ.js';
import { onSnapshot } from '../fb.js';
import { $$, html, put, raw, head, num, hm, bar, busy, sheet, stars } from '../ui.js';

// نبتة ترسم نفسها بحسب مرحلة النمو 0..1
function art(k, g) {
  const c = CROPS[k], h = 14 + 52 * g, y = 92 - h, leaf = `hsl(${k === 'wheat' ? 48 : 130} 45% ${k === 'wheat' ? 52 : 42}%)`, fruit = `hsl(${c.hue} 75% 58%)`;
  let s = `<path d="M50 94V${y}" stroke="${k === 'palm' || k === 'pomegranate' ? '#8a5a34' : leaf}" stroke-width="${k === 'palm' || k === 'pomegranate' ? 4 + 4 * g : 3}" stroke-linecap="round"/>`;
  if (k === 'palm') for (const a of [-80, -45, -15, 15, 45, 80]) s += `<path d="M50 ${y}q${a / 4} ${-12 * g} ${a / 2.4 * g} ${8 * g}" stroke="${leaf}" stroke-width="4" fill="none" stroke-linecap="round"/>`;
  else if (k === 'pomegranate') s += `<circle cx="50" cy="${y}" r="${6 + 18 * g}" fill="${leaf}"/>`;
  else for (let i = 1; i <= 3; i++) if (g > i * .2) s += `<path d="M50 ${94 - h * i / 4}q-14-2-17-12q15 0 17 12m0 0q14-2 17-12q-15 0-17 12" fill="${leaf}"/>`;
  if (g >= .75) s += k === 'wheat' ? [0, 1, 2, 3].map(i => `<ellipse cx="${46 + (i % 2) * 8}" cy="${y + i * 6}" rx="4" ry="6" fill="${fruit}"/>`).join('') : k === 'rose' ? `<circle cx="50" cy="${y}" r="12" fill="${fruit}"/><path d="M44 ${y}q6-9 12 0q-6 7-12 0" fill="none" stroke="#fff6" stroke-width="2"/>` : [[-12, 4], [10, 0], [0, 14]].map(([dx, dy]) => `<circle cx="${50 + dx}" cy="${y + dy}" r="${k === 'palm' ? 4 : 6.500}" fill="${fruit}"/>`).join('');
  return raw(`<svg viewBox="0 0 100 96" aria-hidden="true">${s}</svg>`);
}
export default async function (root, _a, { off }) {
  let plots = {};
  const draw = () => {
    const p = S.me, sold = p.farmDay === today() ? p.farmSold : 0;
    const cell = n => {
      const f = plots[n];
      if (!f && n > FARM_FREE_PLOTS && !owns(`farm_${n}`)) { const it = ITEM[`farm_${n}`]; return html`<div class="plot" style="opacity:.75"><span class="mut">قطعة ${n}</span><footer><span>مغلقة</span><button class="btn s" data-b="${it.id}" ${p.stars < it.price ? 'disabled' : ''}>${stars(it.price)}</button></footer></div>`; }
      if (!f) return html`<div class="plot"><span class="mut">أرض فارغة</span><footer><button class="btn s pri" data-p="${n}">ازرع</button></footer></div>`;
      const c = CROPS[f.crop], g = Math.min(1, (p.totalSec - f.atSec) / (c.min * 60));
      return html`<div class="plot"><b class="nm">${c.name}</b>${art(f.crop, g)}<footer>${g >= 1 ? html`<button class="btn s pri" data-h="${n}">احصد وبع +${c.value}</button>` : html`${bar(g)}<span>بقي ${hm(c.min * 60 * (1 - g))} دراسة</span>`}</footer></div>`;
    };
    put(root, html`${head('المزرعة', 'نباتاتك تنمو بساعات دراستك فقط. كل جلسة تسقي كل القطع المزروعة.')}<div class="stack lg"><div class="card"><div class="stats"><div class="stat"><b class="n gold">${num(p.stars)}</b><span>نجومك</span></div><div class="stat"><b class="n">${Object.keys(plots).length}</b><span>مزروعة</span></div><div class="stat"><b class="n">${sold} / ${FARM_DAILY_CAP}</b><span>بيع اليوم</span></div></div></div><div class="plots">${Array.from({ length: FARM_MAX_PLOTS }, (_, i) => cell(i + 1))}</div></div>`);
    $$('[data-b]', root).forEach(b => { b.onclick = () => busy(b, () => buy(S.uid, b.dataset.b), 'فُتحت القطعة.'); });
    $$('[data-h]', root).forEach(b => { b.onclick = () => busy(b, () => harvest(S.uid, b.dataset.h), d => `بعت المحصول مقابل ${stars(d)}.`); });
    $$('[data-p]', root).forEach(b => { b.onclick = () => {
      const d = sheet('اختر المحصول', html`${Object.entries(CROPS).map(([k, c]) => html`<button class="li" data-c="${k}" ${p.stars < c.cost ? 'disabled' : ''}><span style="width:52px">${art(k, 1)}</span><span class="grow"><b>${c.name}</b><small>ينضج بعد ${hm(c.min * 60)} دراسة ويباع بـ ${stars(c.value)}</small></span><span class="tag g">${stars(c.cost)}</span></button>`)}`);
      $$('[data-c]', d).forEach(x => { x.onclick = async () => { if (await busy(x, () => plant(S.uid, b.dataset.p, x.dataset.c), 'زُرعت. ادرس لتنمو.')) d.close(); }; });
    }; });
  };
  off(onSnapshot(R.subs(S.uid, 'farm'), s => { plots = Object.fromEntries(s.docs.map(d => [d.id, d.data()])); draw(); }));
  off(on('me inv', draw));
}
