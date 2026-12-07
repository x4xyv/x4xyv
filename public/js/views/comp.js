import { S } from '../store.js';
import { R, compensate, today } from '../ops.js';
import { COMP } from '../econ.js';
import { onSnapshot } from '../fb.js';
import { $, $$, html, put, head, busy, ask, hm, dateUTC } from '../ui.js';
import { dayToDate } from '../econ.js';

export default async function (root, _a, { off }) {
  off(onSnapshot(R.subs(S.uid, 'comps'), s => {
    const all = s.docs.map(d => ({ day: Number(d.id), ...d.data() })).sort((a, b) => b.day - a.day), cur = all.find(x => x.day === today());
    put(root, html`${head('التعويض', 'لتسجيل دراسة حقيقية جرت خارج التطبيق. نوع واحد في اليوم، ويتجدد 11:30 ليلاً.')}<div class="stack lg"><section class="g2">${Object.entries(COMP).map(([k, c]) => { const used = cur?.type === k ? cur.n : 0, off2 = (cur && cur.type !== k) || used >= c.max; return html`<div class="card stack"><div class="row sb"><h2>${c.name}</h2><span class="tag n">${hm(c.sec)}</span></div><p class="mut">${c.desc}</p><button class="btn ${off2 ? '' : 'pri'}" data-k="${k}" ${off2 ? 'disabled' : ''}>${used >= c.max ? 'استُخدم اليوم' : off2 ? 'متاح غداً' : `تعويض${c.max > 1 ? ` (${c.max - used} متبقية)` : ''}`}</button></div>`; })}</section>
      ${all.length ? html`<section class="card"><h2>السجل</h2>${all.slice(0, 30).map(x => html`<div class="li"><span class="grow">${COMP[x.type].name}<small>${dateUTC(dayToDate(x.day))}</small></span><b class="n">${hm(COMP[x.type].sec * x.n)}</b></div>`)}</section>` : ''}</div>`);
    $$('[data-k]', root).forEach(b => { b.onclick = async () => { const c = COMP[b.dataset.k]; if (await ask(c.name, `أقر بأنني درست ${hm(c.sec)} فعلاً خارج التطبيق. تُضاف الساعات دون نجوم.`, 'أقر وأضف')) busy(b, () => compensate(S.uid, b.dataset.k), v => `أُضيفت ${hm(v)} إلى ساعاتك.`); }; });
  }));
}
