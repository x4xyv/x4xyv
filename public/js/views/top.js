import { S } from '../store.js';
import { today } from '../ops.js';
import { weekNumOf, PROVINCES, GRADES, SEASON_DEFAULT, RANK_DAY_CAP, rankOf } from '../econ.js';
import { db, collection, query, where, orderBy, limit, getDocs, getDoc, doc } from '../fb.js';
import { $, html, put, head, empty, hm, num, dots, icon, ago } from '../ui.js';
import { avatar, name, crest } from '../parts.js';
import { rankInfo } from '../compinfo.js';

// بالساعات وبالنجوم الفروع نفسها، والمقارنة هنا بالساعات فقط وهناك بالنجوم فقط
const MODES = [['hours', 'بالساعات', 'clock'], ['stars', 'بالنجوم', 'star']];
const TABS = [['day', 'اليوم'], ['week', 'الأسبوع'], ['season', 'الموسم'], ['all', 'كل الوقت'], ['groups', 'المجاميع'], ['schools', 'المؤسسات'], ['provinces', 'المحافظات']];
const GROUPED = { groups: 1, schools: 1, provinces: 1 };
const PER = [['week', 'هذا الأسبوع'], ['season', 'الموسم'], ['all', 'كل الوقت']];
const OLD = { day: 1, week: 1, season: 1, all: 1, schools: 1 };
const NOUN = { groups: 'المجاميع', schools: 'المؤسسات', provinces: 'المحافظات' };

export default async function (root, [a = '', b = '', c = ''], { alive }) {
  // روابط قديمة مثل #/top/week و#/top/stars تبقى تعمل
  const mode = a === 'stars' ? 'stars' : 'hours', x = a === 'hours' || a === 'stars' ? b : OLD[a] ? a : '', tab = TABS.some(t => t[0] === x) ? x : 'day';
  const grouped = !!GROUPED[tab], per = grouped ? (PER.some(p => p[0] === c) ? c : 'week') : tab, stars = mode === 'stars';
  const d = today(), wk = weekNumOf(d), season = S.config?.seasonId || SEASON_DEFAULT, base = `#/top/${mode}`;
  put(root, html`${head('المتصدرين', stars ? 'الترتيب بالنجوم المكتسبة من الدراسة.' : 'الترتيب بساعات الدراسة. يُحسب في اليوم 15 ساعة كحد أعلى.', html`<button class="btn s ghost" id="linf">${icon('help', 'sm')}كيف يُحسب؟</button>`)}
    <div class="lb-mode" role="tablist">${MODES.map(([k, t, i]) => html`<a href="#/top/${k}/${tab}${grouped ? '/' + per : ''}" role="tab" ${k === mode ? 'aria-current="page"' : ''}>${icon(i)}${t}</a>`)}</div>
    <div class="seg">${TABS.map(([k, t]) => html`<a href="${base}/${k}" ${k === tab ? 'aria-current' : ''}>${t}</a>`)}</div>
    ${grouped ? html`<div class="chips lb-per">${PER.map(([k, t]) => html`<a class="chip" href="${base}/${tab}/${k}" aria-pressed="${k === per}">${t}</a>`)}</div>` : ''}
    <div id="f"></div><div id="c"><div class="sk"></div></div>`);
  $('#linf', root).onclick = rankInfo;

  // الطلاب بالساعات وترتيب المؤسسات الأسبوعي من الملفات مباشرة. البقية يحسبها البوت كل بضع دقائق في boards
  const P = collection(db, 'profiles'), live = !stars && (!grouped || (tab === 'schools' && per === 'week'));
  let rows = [], at = null, stale = false;
  if (live) {
    const Q = {
      day: query(P, where('dayNum', '==', d), orderBy('daySec', 'desc'), limit(100)),
      week: query(P, where('weekNum', '==', wk), orderBy('weekSec', 'desc'), limit(100)),
      season: query(P, where('seasonId', '==', season), orderBy('seasonSec', 'desc'), limit(100)),
      all: query(P, orderBy('totalSec', 'desc'), limit(100)),
      schools: query(collection(db, 'schools'), where('weekNum', '==', wk), orderBy('weekSec', 'desc'), limit(100)),
    }[tab];
    // الساعات التنافسية: 15 ساعة في اليوم حداً أعلى، وما بعدها يبقى في إحصائيات الطالب فقط
    const v = { day: x => Math.min(x.daySec, RANK_DAY_CAP), week: x => x.weekSec, season: x => x.seasonSec, all: rankOf, schools: x => x.weekSec }[tab];
    rows = (await getDocs(Q).catch(() => null))?.docs.map(x => ({ id: x.id, ...x.data() })).filter(x => !x.banned).map(x => ({ ...x, v: v(x), n: x.members })) || [];
  } else {
    const kind = grouped ? tab : 'students', s = await getDoc(doc(db, 'boards', `${kind}_${mode}_${per}`)).catch(() => null), B = s?.exists() ? s.data() : null;
    // لوحة من يوم أو أسبوع أو موسم مضى (البوت متوقف) لا تُعرض كأنها الحالية
    stale = !!B && ((per === 'day' && B.day !== d) || (per === 'week' && B.week !== wk) || (per === 'season' && B.season !== season));
    rows = B && !stale ? B.rows : [];
    at = B?.at || null;
    // قبل أول حساب للبوت: النجوم في «كل الوقت» برصيد الطالب الحالي
    if (!B && kind === 'students' && per === 'all') rows = (await getDocs(query(P, orderBy('stars', 'desc'), limit(100))).catch(() => null))?.docs.map(x => ({ id: x.id, ...x.data(), v: x.data().stars })).filter(x => !x.banned) || [];
  }
  if (!alive()) return;
  rows = rows.sort((x, y) => y.v - x.v).map((x, i) => ({ ...x, r: i + 1 }));

  const who = grouped ? tab : 'students';
  const val = x => (stars ? num(x.v) : hm(x.v));
  const unit = stars ? html`${icon('star', 'sm')}` : '';
  const href = x => ({ students: `#/u/${x.id}`, groups: `#/people/g/${x.id}`, schools: `#/schools/${x.id}`, provinces: '' })[who];
  const sub = x => ({
    students: () => dots(x.schoolName || x.grade, x.province),
    groups: () => dots(x.lead ? `القائد ${x.lead}` : '', x.school, `${num(x.n)} عضو`),
    schools: () => dots(x.province, `${num(x.n || 0)} طالب`),
    provinces: () => `${num(x.n)} طالب`,
  })[who]();
  const pic = (x, big) => (who === 'students' ? avatar(x, big ? 'lg' : '', x.id) : who === 'provinces' ? html`<span class="av ${big ? 'lg' : ''} lb-pv">${icon('flag')}</span>` : crest(x, big ? 'lg' : ''));
  const mine = x => ({ students: x.id === S.uid, groups: x.leadId === S.uid, schools: x.id && x.id === S.me.schoolId, provinces: x.id === S.me.province })[who];
  const ME = { students: 'ترتيبك', groups: 'مجموعتك', schools: 'مؤسستك', provinces: 'محافظتك' }[who];
  const link = (x, cls, body) => (href(x) ? html`<a class="${cls}" href="${href(x)}">${body}</a>` : html`<div class="${cls}">${body}</div>`);

  let q = '', pv = '', gr = '';
  const opt = (l, v, all) => html`<option value="">${all}</option>${l.map(x => html`<option ${x === v ? 'selected' : ''}>${x}</option>`)}`;
  const byPv = who === 'students' || who === 'schools', byGr = who === 'students';
  put($('#f', root), html`<div class="stack lb-f"><input id="q" type="search" placeholder="ابحث بالاسم" aria-label="ابحث بالاسم">${byPv ? html`<div class="row nw"><select id="pv" aria-label="المحافظة">${opt(PROVINCES, pv, 'كل المحافظات')}</select>${byGr ? html`<select id="gr" aria-label="المرحلة">${opt(GRADES, gr, 'كل المراحل')}</select>` : ''}</div>` : ''}</div>`);

  // المراكز الثلاثة الأولى على منصة: الأول في الوسط وأعلى، والثاني يمينه والثالث يساره
  const podium = top => html`<section class="lb-pod" aria-label="أول ثلاثة">${[top[1], top[0], top[2]].map(x => (x ? link(x, `lb-p p${x.r} ${mine(x) ? 'mine' : ''}`, html`
      ${x.r === 1 ? html`<span class="lb-crown" aria-hidden="true">${icon('crown')}</span>` : ''}
      <span class="lb-av">${pic(x, true)}<i class="lb-r n">${x.r}</i></span>
      <b class="lb-nm">${who === 'students' ? name(x) : x.name}</b><small>${sub(x)}</small>
      <span class="lb-v n ${stars ? 'gold' : ''}">${val(x)}${unit}</span>
      <span class="lb-base"></span>`) : html`<span class="lb-p empty"></span>`))}</section>`;

  const note = at ? html`<p class="mut sm lb-at">${icon('refresh', 'sm')} يتجدد كل 10 دقائق. آخر تحديث ${ago(at)}.</p>` : '';
  const draw = () => {
    const v = rows.filter(x => (!q || String(x.name || '').includes(q)) && (!pv || x.province === pv) && (!gr || x.grade === gr));
    const filtered = q || pv || gr, top = filtered ? [] : v.slice(0, 3), rest = filtered ? v : v.slice(3), me = rows.find(mine);
    put($('#c', root), v.length ? html`<div class="stack lg">
      ${top.length ? podium(top) : ''}
      ${me && !filtered && me.r > 3 ? link(me, 'lb-me', html`<span class="grow">${ME} الآن</span><b class="n">المركز ${num(me.r)}</b><span class="n ${stars ? 'gold' : ''}">${val(me)}</span>`) : ''}
      ${rest.length ? html`<div class="card lb-list">${rest.map(x => link(x, `li ${mine(x) ? 'mine' : ''}`, html`<span class="rank r${x.r} n">${x.r}</span>${pic(x)}<span class="grow">${who === 'students' ? name(x) : html`<b>${x.name}</b>`}<small>${sub(x)}</small></span><b class="n ${stars ? 'gold' : ''}">${val(x)}</b>`))}</div>` : ''}
      ${me || who !== 'students' ? '' : html`<p class="mut">لست ضمن أول 100 بعد. ${stars ? 'اجمع النجوم من جلساتك ومهامك وإنجازاتك.' : 'ابدأ جلسة لتدخل القائمة.'}</p>`}${note}</div>`
      : html`${empty('trophy', 'القائمة فارغة', stale ? 'لم يُحدَّث هذا الترتيب منذ مدة. يعود عندما يعمل البوت.' : grouped ? `يظهر ترتيب ${NOUN[tab]} عندما يدرس طلابها.` : 'أول من ينهي جلسة يتصدر القائمة.', html`<a class="btn pri" href="#/timer">ابدأ جلسة</a>`)}${note}`);
  };
  $('#q', root).oninput = e => { q = e.target.value.trim(); draw(); };
  $('#pv', root)?.addEventListener('change', e => { pv = e.target.value; draw(); });
  $('#gr', root)?.addEventListener('change', e => { gr = e.target.value; draw(); });
  draw();
}
