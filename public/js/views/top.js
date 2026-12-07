import { S } from '../store.js';
import { today } from '../ops.js';
import { weekNumOf, PROVINCES, GRADES, SEASON_DEFAULT } from '../econ.js';
import { db, collection, query, where, orderBy, limit, getDocs } from '../fb.js';
import { $, html, put, head, empty, hm, num, dots } from '../ui.js';
import { avatar, name } from '../parts.js';

const TABS = [['day', 'اليوم'], ['week', 'الأسبوع'], ['season', 'الموسم'], ['stars', 'النجوم'], ['schools', 'المدارس']];
export default async function (root, [tab = 'day'], { alive }) {
  const d = today(), P = collection(db, 'profiles'), season = S.config?.seasonId || SEASON_DEFAULT;
  put(root, html`${head('المتصدرون')}<div class="seg">${TABS.map(([k, t]) => html`<a href="#/top/${k}" ${k === tab ? 'aria-current' : ''}>${t}</a>`)}</div><div id="f"></div><div id="c"><div class="sk"></div></div>`);
  const Q = {
    day: query(P, where('dayNum', '==', d), orderBy('daySec', 'desc'), limit(100)), week: query(P, where('weekNum', '==', weekNumOf(d)), orderBy('weekSec', 'desc'), limit(100)),
    season: query(P, where('seasonId', '==', season), orderBy('seasonSec', 'desc'), limit(100)), stars: query(P, orderBy('stars', 'desc'), limit(100)),
    schools: query(collection(db, 'schools'), where('weekNum', '==', weekNumOf(d)), orderBy('weekSec', 'desc'), limit(100)),
  }[tab];
  const rows = (await getDocs(Q)).docs.map((x, i) => ({ id: x.id, r: i + 1, ...x.data() })).filter(x => !x.banned);
  if (!alive()) return;
  const key = { day: 'daySec', week: 'weekSec', season: 'seasonSec', stars: 'stars', schools: 'weekSec' }[tab], sch = tab === 'schools';
  let q = '', pv = '', gr = '';
  const opt = (l, v, all) => html`<option value="">${all}</option>${l.map(x => html`<option ${x === v ? 'selected' : ''}>${x}</option>`)}`;
  put($('#f', root), html`<div class="stack" style="margin-bottom:14px;gap:10px"><input id="q" type="search" placeholder="ابحث بالاسم" aria-label="ابحث بالاسم"><div class="row nw"><select id="pv" aria-label="المحافظة">${opt(PROVINCES, pv, 'كل المحافظات')}</select>${sch ? '' : html`<select id="gr" aria-label="المرحلة">${opt(GRADES, gr, 'كل المراحل')}</select>`}</div></div>`);
  const draw = () => {
    const v = rows.filter(x => (!q || x.name.includes(q)) && (!pv || x.province === pv) && (!gr || x.grade === gr)), val = x => (tab === 'stars' ? num(x.stars) : hm(x[key]));
    put($('#c', root), v.length ? html`<div class="card">${v.map(x => html`<a class="li ${x.id === S.uid || x.id === S.me.schoolId ? 'mine' : ''}" href="#/${sch ? 'schools' : 'u'}/${x.id}"><span class="rank r${x.r} n">${x.r}</span>${sch ? '' : avatar(x)}<span class="grow">${name(x)}<small>${sch ? dots(x.province, `${num(x.members)} طالب`) : dots(x.schoolName || x.grade, x.province)}</small></span><b class="n ${tab === 'stars' ? 'gold' : ''}">${val(x)}</b></a>`)}</div>${rows.some(x => x.id === S.uid) || sch ? '' : html`<p class="mut" style="margin-top:12px">لست ضمن أول 100 بعد. ابدأ جلسة لتدخل القائمة.</p>`}`
      : empty('trophy', 'القائمة فارغة', sch ? 'تظهر المؤسسات عندما يدرس طلابها هذا الأسبوع.' : 'أول من ينهي جلسة يتصدر القائمة.', html`<a class="btn pri" href="#/timer">ابدأ جلسة</a>`));
  };
  $('#q', root).oninput = e => { q = e.target.value.trim(); draw(); };
  $('#pv', root).onchange = e => { pv = e.target.value; draw(); };
  $('#gr', root)?.addEventListener('change', e => { gr = e.target.value; draw(); });
  draw();
}
