import { S } from '../store.js';
import { PLANET } from '../econ.js';
import { db, collection, query, orderBy, limit, getDocs, getAggregateFromServer, sum, count as cnt } from '../fb.js';
import { html, put, raw, head, hm, num, bar, icon } from '../ui.js';
import { userLink } from '../parts.js';

function art(s) {
  const base = ['#7a4a35', '#93604a', '#8a6a52', '#2f6fa8', '#2f6fa8', '#2f6fa8', '#2a5f9c', '#3b4fb0'][s], land = s >= 4 ? '#5aa55e' : '#a98461';
  return raw(`<svg viewBox="0 0 320 320" role="img" aria-label="كوكب الطلاب في مرحلة ${PLANET[s][1]}"><defs><clipPath id="pc"><circle cx="160" cy="160" r="104"/></clipPath></defs>${Array.from({ length: 40 }, (_, i) => `<circle cx="${(i * 89) % 320}" cy="${(i * 57) % 320}" r="${i % 3 ? 1 : 1.800}" fill="var(--mut)"/>`).join('')}
  <circle cx="160" cy="160" r="104" fill="${base}"/><g clip-path="url(#pc)">${s === 0 ? '<circle cx="160" cy="160" r="62" fill="#e8743b"/><circle cx="160" cy="160" r="34" fill="#ffd166"/>' : ''}${s >= 2 ? `<path d="M60 130q40-50 84-30t30 50-60 34-54-54M190 190q30-30 70-8t10 60-70 8-10-60M176 70q30-10 50 14t-20 26-30-40" fill="${land}"/>` : s === 1 ? '<circle cx="120" cy="130" r="16" fill="#6b4230"/><circle cx="200" cy="190" r="22" fill="#6b4230"/><circle cx="190" cy="100" r="10" fill="#6b4230"/>' : ''}
  ${s >= 5 ? '<g fill="#f3e7c9"><path d="M100 128h10v-22h-10zM114 128h12v-34h-12zM130 128h8v-16h-8zM214 214h10v-24h-10zM228 214h12v-34h-12z"/></g>' : ''}${s >= 6 ? Array.from({ length: 26 }, (_, i) => `<circle cx="${90 + (i * 37) % 150}" cy="${100 + (i * 53) % 130}" r="2" fill="#ffd166"/>`).join('') : ''}${s >= 3 ? '<path d="M60 170q50-14 90 0M150 96q40-12 80 2M120 226q40 10 80 0" stroke="#fff" stroke-width="7" stroke-linecap="round" opacity=".45" fill="none"/>' : ''}<circle cx="206" cy="206" r="130" fill="none" stroke="#000" stroke-width="60" opacity=".2" transform="translate(-36 -36)"/></g>${s >= 7 ? '<ellipse cx="160" cy="160" rx="152" ry="34" transform="rotate(-18 160 160)" fill="none" stroke="var(--gold)" stroke-width="6"/>' : ''}</svg>`);
}
export default async function (root, _a, { alive }) {
  const P = collection(db, 'profiles');
  const [ag, top] = await Promise.all([getAggregateFromServer(P, { sec: sum('totalSec'), n: cnt() }), getDocs(query(P, orderBy('totalSec', 'desc'), limit(20)))]);
  if (!alive()) return;
  const { sec, n } = ag.data(), h = sec / 3600;
  let s = 0; while (s + 1 < PLANET.length && h >= PLANET[s + 1][0]) s++;
  const nx = PLANET[s + 1], pct = nx ? (h - PLANET[s][0]) / (nx[0] - PLANET[s][0]) : 1;
  put(root, html`${head('كوكب الطلاب', 'ساعات كل الطلاب تبني كوكباً واحداً. كل جلسة تنهيها تُضاف إليه.')}<div class="stack lg"><section class="card stack"><div class="planet">${art(s)}</div><div class="row sb"><h2>مرحلة ${PLANET[s][1]}</h2><b class="n">${Math.floor(pct * 100)}%</b></div>${bar(pct)}<p class="mut">${nx ? `بقي ${hm((nx[0] - h) * 3600)} إلى مرحلة ${nx[1]}.` : 'اكتمل الكوكب.'}</p><div class="stats"><div class="stat"><b class="n">${hm(sec)}</b><span>مجموع المساهمات</span></div><div class="stat"><b class="n">${num(n)}</b><span>طلاب</span></div><div class="stat"><b class="n gold">${hm(S.me.totalSec)}</b><span>مساهمتك</span></div></div></section>
    <div class="g2"><section class="card"><h2>المراحل</h2>${PLANET.map(([a, t], i) => html`<div class="li">${icon(i <= s ? 'check' : 'lock', i <= s ? 'ok sm' : 'mut sm')}<span class="grow">${t}</span><span class="mut n">${num(a)} ساعة</span></div>`)}</section><section class="card"><h2>أكثر المساهمين</h2>${top.docs.map(d => userLink(d.id, d.data(), d.data().schoolName || d.data().grade, html`<b class="n">${hm(d.data().totalSec)}</b>`))}</section></div></div>`);
}
