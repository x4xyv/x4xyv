import { S, on, owns, setting, saveSetting } from '../store.js';
import { R, claimAch, today } from '../ops.js';
import { ACH, SHOP, shownStreak } from '../econ.js';
import { onSnapshot } from '../fb.js';
import { $, $$, html, put, head, icon, hm, num, bar, busy, share, stars } from '../ui.js';
import { name } from '../parts.js';

const BASE = { id: '', name: 'كلاسيكي', v: ['#333b28', '#535d44', '#ff8f3a'] };
export default async function (root, _a, { off }) {
  let got = new Set();
  const draw = () => {
    const p = S.me, d = today(), shapes = [BASE, ...SHOP.filter(i => i.cat === 'shape')], cur = shapes.find(s => s.id === setting('shape') && (!s.id || owns(s.id))) || BASE;
    const day = p.dayNum === d ? p.daySec : 0;
    put(root, html`${head('الإنجازات')}<div class="stack lg"><section class="acv" style="--a:${cur.v[0]};--b:${cur.v[1]};--c:${cur.v[2]}"><div class="row sb"><h2>${p.name}</h2><button class="btn s" id="sh">${icon('share', 'sm')}مشاركة</button></div><div class="stats" style="margin-top:14px"><div class="stat"><b class="n">${hm(day)}</b><span>اليوم</span></div><div class="stat"><b class="n">${hm(p.seasonSec)}</b><span>الموسم</span></div><div class="stat"><b class="n">${hm(p.totalSec)}</b><span>المجموع</span></div><div class="stat"><b class="n">${num(p.sessions)}</b><span>جلسات</span></div><div class="stat"><b class="n">${num(shownStreak(p, d))}</b><span>أيام متتالية</span></div><div class="stat"><b class="n">${num(p.stars)}</b><span>نجوم</span></div></div></section>
      <div class="chips">${shapes.map(s => html`<button class="chip" data-s="${s.id}" aria-pressed="${s === cur}">${s.name}${s.id && !owns(s.id) ? ` (${s.price})` : ''}</button>`)}</div>
      <section class="g2">${Object.entries(ACH).map(([k, a]) => { const v = p[a.f], ok = v >= a.n, has = got.has(k); return html`<div class="card stack"><div class="row nw sb"><div class="row nw">${icon(has ? 'check' : 'medal', has ? 'ok' : ok ? 'gold' : 'mut')}<div><h3>${a.name}</h3><small class="mut">${a.desc}</small></div></div>${has ? html`<span class="tag k">مستلم</span>` : ok ? html`<button class="btn pri s" data-a="${k}">استلم ${a.s}</button>` : html`<span class="tag g n">+${a.s}</span>`}</div>${has ? '' : bar(v / a.n)}</div>`; })}</section></div>`);
    $$('[data-s]', root).forEach(b => { b.onclick = () => (!b.dataset.s || owns(b.dataset.s) ? saveSetting({ shape: b.dataset.s }) : (location.hash = '#/shop/shape')); });
    $$('[data-a]', root).forEach(b => { b.onclick = () => busy(b, () => claimAch(S.uid, b.dataset.a), `أُضيفت ${stars(ACH[b.dataset.a].s)}.`); });
    $('#sh', root).onclick = () => share(`إنجازاتي: ${hm(p.totalSec)} دراسة، ${num(p.sessions)} جلسة، وستريك ${num(shownStreak(p, d))}.`);
  };
  off(onSnapshot(R.subs(S.uid, 'ach'), s => { got = new Set(s.docs.map(x => x.id)); draw(); }));
  off(on('me priv inv', draw));
}
