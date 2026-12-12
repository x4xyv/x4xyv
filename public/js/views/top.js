import { S } from '../store.js';
import { today } from '../ops.js';
import { weekNumOf, PROVINCES, GRADES, SEASON_DEFAULT, RANK_DAY_CAP, rankOf } from '../econ.js';
import { db, collection, query, where, orderBy, limit, getDocs } from '../fb.js';
import { $, html, put, head, empty, hm, num, dots, icon } from '../ui.js';
import { avatar, name } from '../parts.js';

const MODES = [['hours', 'بالساعات', 'clock'], ['stars', 'بالنجوم', 'star']];
const HOURS = [['day', 'اليوم'], ['week', 'الأسبوع'], ['season', 'الموسم'], ['all', 'كل الوقت'], ['schools', 'المؤسسات']];
const OLD = { day: 1, week: 1, season: 1, all: 1, schools: 1 };

export default async function (root, [a = '', b = ''], { alive }) {
  // روابط قديمة مثل #/top/week تبقى تعمل
  const mode = a === 'stars' ? 'stars' : 'hours', tab = mode === 'stars' ? 'stars' : (a === 'hours' ? b : OLD[a] ? a : '') || 'day';
  const d = today(), P = collection(db, 'profiles'), season = S.config?.seasonId || SEASON_DEFAULT, sch = tab === 'schools';
  put(root, html`${head('المتصدرين', mode === 'stars' ? 'الترتيب برصيد النجوم.' : 'الترتيب بوقت الدراسة الفعلي.')}
    <div class="lb-mode" role="tablist">${MODES.map(([k, t, i]) => html`<a href="#/top/${k}" role="tab" ${k === mode ? 'aria-current="page"' : ''}>${icon(i)}${t}</a>`)}</div>
    ${mode === 'hours' ? html`<div class="seg">${HOURS.map(([k, t]) => html`<a href="#/top/hours/${k}" ${k === tab ? 'aria-current' : ''}>${t}</a>`)}</div>` : ''}
    <div id="f"></div><div id="c"><div class="sk"></div></div>`);
  const Q = {
    day: query(P, where('dayNum', '==', d), orderBy('daySec', 'desc'), limit(100)),
    week: query(P, where('weekNum', '==', weekNumOf(d)), orderBy('weekSec', 'desc'), limit(100)),
    season: query(P, where('seasonId', '==', season), orderBy('seasonSec', 'desc'), limit(100)),
    all: query(P, orderBy('totalSec', 'desc'), limit(100)),
    stars: query(P, orderBy('stars', 'desc'), limit(100)),
    schools: query(collection(db, 'schools'), where('weekNum', '==', weekNumOf(d)), orderBy('weekSec', 'desc'), limit(100)),
  }[tab];
  // «كل الوقت» يُعاد ترتيبه بالساعات التنافسية (المجموع ناقص ما فوق حد اليوم)
  const rows = (await getDocs(Q)).docs.map(x => ({ id: x.id, ...x.data() })).filter(x => !x.banned)
    .sort((x, y) => (tab === 'all' ? rankOf(y) - rankOf(x) : 0)).map((x, i) => ({ ...x, r: i + 1 }));
  if (!alive()) return;
  // الترتيب بالساعات التنافسية: 15 ساعة في اليوم حداً أعلى، وما بعدها يبقى في إحصائيات الطالب فقط
  const key = { day: 'daySec', week: 'weekSec', season: 'seasonSec', stars: 'stars', schools: 'weekSec' }[tab];
  const val = x => (tab === 'stars' ? num(x.stars) : hm(tab === 'all' ? rankOf(x) : tab === 'day' ? Math.min(x.daySec, RANK_DAY_CAP) : x[key]));
  const unit = tab === 'stars' ? html`${icon('star', 'sm')}` : '';
  const href = x => `#/${sch ? 'schools' : 'u'}/${x.id}`;
  const sub = x => (sch ? dots(x.province, `${num(x.members)} طالب`) : dots(x.schoolName || x.grade, x.province));
  const mine = x => x.id === S.uid || (sch && x.id === S.me.schoolId);
  let q = '', pv = '', gr = '';
  const opt = (l, v, all) => html`<option value="">${all}</option>${l.map(x => html`<option ${x === v ? 'selected' : ''}>${x}</option>`)}`;
  put($('#f', root), html`<div class="stack lb-f"><input id="q" type="search" placeholder="ابحث بالاسم" aria-label="ابحث بالاسم"><div class="row nw"><select id="pv" aria-label="المحافظة">${opt(PROVINCES, pv, 'كل المحافظات')}</select>${sch ? '' : html`<select id="gr" aria-label="المرحلة">${opt(GRADES, gr, 'كل المراحل')}</select>`}</div></div>`);

  // المراكز الثلاثة الأولى على منصة: الأول في الوسط وأعلى، والثاني يمينه والثالث يساره
  const podium = top => html`<section class="lb-pod" aria-label="أول ثلاثة">${[top[1], top[0], top[2]].map(x => (x ? html`
    <a class="lb-p p${x.r} ${mine(x) ? 'mine' : ''}" href="${href(x)}">
      ${x.r === 1 ? html`<span class="lb-crown" aria-hidden="true">${icon('crown')}</span>` : ''}
      <span class="lb-av">${sch ? html`<span class="av">${icon('school')}</span>` : avatar(x, 'lg')}<i class="lb-r n">${x.r}</i></span>
      <b class="lb-nm">${name(x)}</b><small>${sub(x)}</small>
      <span class="lb-v n ${tab === 'stars' ? 'gold' : ''}">${val(x)}${unit}</span>
      <span class="lb-base"></span></a>` : html`<span class="lb-p empty"></span>`))}</section>`;

  const draw = () => {
    const v = rows.filter(x => (!q || x.name.includes(q)) && (!pv || x.province === pv) && (!gr || x.grade === gr));
    const filtered = q || pv || gr, top = filtered ? [] : v.slice(0, 3), rest = filtered ? v : v.slice(3), me = rows.find(mine);
    put($('#c', root), v.length ? html`<div class="stack lg">
      ${top.length ? podium(top) : ''}
      ${me && !filtered && me.r > 3 ? html`<a class="lb-me" href="${href(me)}"><span class="grow">${sch ? 'مؤسستك' : 'ترتيبك'} الآن</span><b class="n">المركز ${num(me.r)}</b><span class="n ${tab === 'stars' ? 'gold' : ''}">${val(me)}</span></a>` : ''}
      ${rest.length ? html`<div class="card lb-list">${rest.map(x => html`<a class="li ${mine(x) ? 'mine' : ''}" href="${href(x)}"><span class="rank r${x.r} n">${x.r}</span>${sch ? '' : avatar(x)}<span class="grow">${name(x)}<small>${sub(x)}</small></span><b class="n ${tab === 'stars' ? 'gold' : ''}">${val(x)}</b></a>`)}</div>` : ''}
      ${me || sch ? '' : html`<p class="mut">لست ضمن أول 100 بعد. ${tab === 'stars' ? 'اجمع النجوم من جلساتك ومهامك وإنجازاتك.' : 'ابدأ جلسة لتدخل القائمة.'}</p>`}</div>`
      : empty('trophy', 'القائمة فارغة', sch ? 'تظهر المؤسسات عندما يدرس طلابها هذا الأسبوع.' : 'أول من ينهي جلسة يتصدر القائمة.', html`<a class="btn pri" href="#/timer">ابدأ جلسة</a>`));
  };
  $('#q', root).oninput = e => { q = e.target.value.trim(); draw(); };
  $('#pv', root).onchange = e => { pv = e.target.value; draw(); };
  $('#gr', root)?.addEventListener('change', e => { gr = e.target.value; draw(); });
  draw();
}
