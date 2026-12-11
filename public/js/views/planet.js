import { S } from '../store.js';
import { PLANET } from '../econ.js';
import { db, collection, query, orderBy, limit, getDocs, getAggregateFromServer, sum, count as cnt } from '../fb.js';
import { html, put, raw, head, hm, num, bar, icon } from '../ui.js';
import { userLink } from '../parts.js';

// المدار المفتوح بهوية مدار: قوس لا يكتمل (الفجوة في الأسفل)، والمراحل أقمار عليه، والكوكب عند ساعات الطلاب كلهم
const A0 = 115, SWEEP = 310, CX = 180, CY = 180, RR = 138;
const pt = (t, r = RR) => { const a = ((A0 + SWEEP * t) * Math.PI) / 180; return [CX + r * Math.cos(a), CY + r * Math.sin(a)]; };
const arc = (t0, t1, r = RR) => { const [x0, y0] = pt(t0, r), [x1, y1] = pt(t1, r); return `M${x0.toFixed(1)} ${y0.toFixed(1)}A${r} ${r} 0 ${SWEEP * (t1 - t0) > 180 ? 1 : 0} 1 ${x1.toFixed(1)} ${y1.toFixed(1)}`; };

function art(s, pct, sec, n) {
  const last = PLANET.length - 1, t = Math.min(1, (s + pct) / last), [px, py] = pt(t);
  const stars = Array.from({ length: 46 }, (_, i) => `<circle cx="${(i * 97 + 13) % 360}" cy="${(i * 61 + 29) % 360}" r="${i % 4 ? .9 : 1.6}" opacity="${i % 3 ? .35 : .7}"/>`).join('');
  const moons = PLANET.map((_, i) => { const [x, y] = pt(i / last), on = i <= s; return `<circle class="${on ? 'mo on' : 'mo'}" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${i === last ? 9 : 6.5}"/>`; }).join('');
  return raw(`<svg viewBox="0 0 360 360" role="img" aria-label="مرحلة ${PLANET[s][1]}، ${Math.floor(pct * 100)}% نحو التالية">
    <g class="st">${stars}</g>
    <circle class="halo" cx="${CX}" cy="${CY}" r="104"/>
    <path class="trk" d="${arc(0, 1)}"/>
    ${t > 0.002 ? `<path class="prg" d="${arc(0, t)}"/>` : ''}
    ${moons}
    <g transform="translate(${px.toFixed(1)} ${py.toFixed(1)})" class="pln"><circle class="glow" r="26"/><circle class="body" r="15"/><ellipse class="rng" rx="25" ry="7" transform="rotate(-24)"/></g>
    <text x="${CX}" y="${CY - 8}" class="big">${hm(sec)}</text>
    <text x="${CX}" y="${CY + 22}" class="sub">من ${num(n)} طالب</text>
    <text x="${CX}" y="${CY + 52}" class="stg">مرحلة ${PLANET[s][1]}</text>
  </svg>`);
}

export default async function (root, _a, { alive }) {
  const P = collection(db, 'profiles');
  const [ag, top] = await Promise.all([getAggregateFromServer(P, { sec: sum('totalSec'), n: cnt() }), getDocs(query(P, orderBy('totalSec', 'desc'), limit(20)))]);
  if (!alive()) return;
  const { sec, n } = ag.data(), h = sec / 3600;
  let s = 0; while (s + 1 < PLANET.length && h >= PLANET[s + 1][0]) s++;
  const nx = PLANET[s + 1], pct = nx ? (h - PLANET[s][0]) / (nx[0] - PLANET[s][0]) : 1;
  const mine = S.me?.totalSec || 0, share = sec ? mine / sec : 0;
  put(root, html`${head('المدار', 'ساعات كل الطلاب تدفع كوكباً واحداً على مداره. كل جلسة تنهيها تقرّبه من المرحلة التالية.')}
    <div class="stack lg">
      <section class="orb-map">${art(s, pct, sec, n)}</section>
      <section class="card stack"><div class="row sb"><h2>${nx ? `نحو مرحلة ${nx[1]}` : 'اكتمل المدار'}</h2><b class="n">${Math.floor(pct * 100)}%</b></div>${bar(pct)}
        <p class="mut">${nx ? `بقي ${hm((nx[0] - h) * 3600)} من دراسة الجميع.` : 'وصل الطلاب إلى آخر مراحل المدار.'}</p>
        <div class="stats"><div class="stat"><b class="n">${hm(mine)}</b><span>مساهمتك</span></div><div class="stat"><b class="n">${share >= 0.0001 ? `${(share * 100).toFixed(share < .01 ? 2 : 1)}%` : '—'}</b><span>نسبتك من المدار</span></div><div class="stat"><b class="n">${num(n)}</b><span>طلاب</span></div></div></section>
      <div class="g2"><section class="card"><h2>المراحل</h2><ol class="orb-steps">${PLANET.map(([a, t], i) => html`<li class="${i < s ? 'done' : i === s ? 'now' : ''}"><i>${i < s ? icon('check', 'sm') : num(i + 1)}</i><span class="grow">${t}${i === s ? html`<small>المرحلة الحالية</small>` : ''}</span><span class="mut n">${num(a)} س</span></li>`)}</ol></section>
      <section class="card"><h2>أكثر المساهمين</h2>${top.docs.map(d => userLink(d.id, d.data(), d.data().schoolName || d.data().grade, html`<b class="n">${hm(d.data().totalSec)}</b>`))}</section></div></div>`);
}
