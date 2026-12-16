import { S, setting } from '../store.js';
import { R, today } from '../ops.js';
import { dayToDate, shownStreak } from '../econ.js';
import { db, collection, query, where, orderBy, limit, getDocs, getDoc, startAfter } from '../fb.js';
import { $, $$, html, put, head, empty, hm, num, bar, WD, timeStr, busy, download, icon, count } from '../ui.js';
import { FOCUS, FOCUS_OLD } from '../econ.js';
import { recentSessions, heat, weekCompare } from '../study.js';
import { st as studyPrefs } from '../habits.js';
import { saveSetting } from '../store.js';

// التواريخ بالأرقام: 2026/12/15
const p2 = n => String(n).padStart(2, '0');
const numD = t => { const d = t?.toDate ? t.toDate() : new Date(t); return `${d.getFullYear()}/${p2(d.getMonth() + 1)}/${p2(d.getDate())}`; };
const numDay = n => { const d = dayToDate(n); return `${d.getUTCFullYear()}/${p2(d.getUTCMonth() + 1)}/${p2(d.getUTCDate())}`; };

export const OPS = { session: 'جلسة دراسة', cut: 'إلغاء تركيز عميق (حُفظت الدقائق)', cancel: 'إلغاء جلسة', comp: 'تعويض بقسم', buy: 'شراء من المتجر', tasks: 'مكافأة المهام', plant: 'زراعة', harvest: 'بيع محصول', cert: 'شهادة', ach: 'إنجاز', gift: 'هدية', sch_new: 'إنشاء مؤسسة', sch_join: 'انضمام لمؤسسة', sch_leave: 'مغادرة مؤسسة', sch_up: 'رفع السعة', bot: 'مكافأة البوت', duel: 'تحدي صديق', contest: 'فوز في مواجهة', team: 'تحدٍّ جماعي', school: 'جائزة المؤسسات', admin: 'تعديل إداري', merge: 'دمج حساب تيليغرام', gold: 'استعمال قسيمة المنشور الذهبي', unblock: 'إخراج تطبيق من الحجب', sndslot: 'صوت إضافي من الهاتف' };

export default async function (root, [tab = 'sum'], { alive }) {
  const p = S.me, d = today();
  put(root, html`${head('الإحصائيات')}<div class="seg">${[['sum', 'الملخص'], ['log', 'سجل الجلسات'], ['stars', 'سجل النجوم']].map(([k, t]) => html`<a href="#/stats/${k}" ${k === tab ? 'aria-current' : ''}>${t}</a>`)}</div><div id="c"><div class="sk"></div></div>`);
  const c = $('#c', root);
  if (tab !== 'sum') {
    const isLog = tab === 'log', col = R.subs(S.uid, isLog ? 'sessions' : 'ledger'), key = isLog ? 'endedAt' : 'at';
    let rows = [], last;
    const load = async () => { const s = await getDocs(query(col, orderBy(key, 'desc'), limit(30), ...(last ? [startAfter(last)] : []))); rows.push(...s.docs.map(x => x.data())); last = s.size === 30 ? s.docs.at(-1) : null; };
    // سجل الجلسات: كل يوم سطر فيه عدد جلساته ومجموعها، والسهم يفتح جلساته بأوقاتها وملاحظاتها
    const open = new Set();
    const day0 = r => r.dayNum ?? Math.floor((r.endedAt?.toMillis?.() ?? Date.now()) / 864e5);
    const draw = () => {
      if (isLog && rows.length && !open.size) open.add(day0(rows[0]));
      const days = isLog ? [...new Set(rows.map(day0))] : [];
      put(c, rows.length ? html`${isLog ? html`<div class="card st-log">${days.map(n => {
        const rs = rows.filter(r => day0(r) === n), on2 = open.has(n), tot = rs.reduce((a, r) => a + r.sec, 0), st = rs.reduce((a, r) => a + (r.stars || 0), 0);
        return html`<section class="st-day ${on2 ? 'open' : ''}"><button class="st-dh" data-n="${n}" aria-expanded="${on2}"><span class="grow"><b>${WD[dayToDate(n).getUTCDay()]} · ${numDay(n)}</b><small>${count(rs.length, ['جلسة واحدة', 'جلستان', 'جلسات', 'جلسة'])} · <span class="gold">+${num(st)}</span></small></span><b class="n">${hm(tot)}</b>${icon('down', 'sm')}</button>
          ${on2 ? html`<ol>${rs.map(r => html`<li><i class="${r.focus === 'deep' ? 'deep' : ''}"></i><span class="grow"><b>${r.subject}</b><small>${timeStr(r.startedAt)} – ${timeStr(r.endedAt)}${r.focus !== 'normal' ? ` · ${(FOCUS[r.focus] || FOCUS_OLD[r.focus] || FOCUS.normal).name}` : ''}${r.cut ? ' · أُلغيت قبل اكتمالها' : ''}${r.note ? ` · ${r.note}` : ''}</small></span><span class="end"><b class="n">${hm(r.sec)}</b><small class="gold n ltr">+${r.stars}</small></span></li>`)}</ol>` : ''}</section>`;
      })}</div>`
        : html`<div class="card">${rows.map(r => html`<div class="li"><span class="grow"><b>${OPS[r.t] || r.t}</b><small>${numD(r.at)}، ${timeStr(r.at)}. الرصيد بعدها ${num(r.after)}</small></span><b class="n ltr ${r.d > 0 ? 'ok' : 'badc'}">${r.d > 0 ? '+' : ''}${num(r.d)}</b></div>`)}</div>`}${last ? html`<button class="btn block" id="more" style="margin-top:12px">عرض المزيد</button>` : ''}`
        : empty('clock', isLog ? 'لا جلسات محفوظة بعد' : 'لا عمليات بعد', isLog ? 'كل جلسة تنهيها تُسجل هنا بوقتها ونجومها.' : 'كل زيادة أو خصم في رصيدك يظهر هنا.'));
      $('#more', c)?.addEventListener('click', e => busy(e.target, load).then(draw));
      $$('[data-n]', c).forEach(b => { b.onclick = () => { const n = Number(b.dataset.n); open.has(n) ? open.delete(n) : open.add(n); draw(); }; });
    };
    await load(); if (alive()) draw();
    return;
  }
  const since = new Date(Date.now() - 30 * 864e5);
  const [ds, ss, ts, recent, sch] = await Promise.all([
    getDocs(query(collection(db, 'days'), where('uid', '==', S.uid), where('dayNum', '>', d - 35), orderBy('dayNum'))),
    getDocs(query(R.subs(S.uid, 'sessions'), where('endedAt', '>', since), orderBy('endedAt', 'desc'), limit(400))),
    getDocs(query(R.subs(S.uid, 'tasks'), where('dayNum', '>', d - 30))),
    recentSessions().catch(() => []),
    getDoc(R.sub(S.uid, 'schedule', 'main')).then(x => x.data()?.items || []).catch(() => []),
  ]);
  if (!alive()) return;
  const map = new Map(ds.docs.map(x => [x.data().dayNum, x.data()])), sec = n => map.get(n)?.sec || 0;
  const wk = Array.from({ length: 7 }, (_, i) => d - 6 + i), max = Math.max(...wk.map(sec), 3600);
  const ses = ss.docs.map(x => x.data()), subj = {};
  ses.forEach(x => { subj[x.subject] = (subj[x.subject] || 0) + x.sec; });
  const top = Object.entries(subj).sort((a, b) => b[1] - a[1]), act = [...map.keys()].filter(n => n > d - 30).length;
  const td = ses.filter(x => x.dayNum === d), tk = ts.docs.map(x => x.data()), sum = a => a.reduce((x, y) => x + y, 0);
  const w1 = sum(wk.map(sec)), w0 = sum(wk.map(n => sec(n - 7))), first = dayToDate(d - 27).getUTCDay(), goal = setting('goalMin') * 60;
  put(c, html`<div class="stack lg"><section class="card"><h2>اليوم</h2><div class="stats"><div class="stat"><b class="n">${hm(sec(d))}</b><span>وقت الدراسة</span></div><div class="stat"><b class="n">${td.length}</b><span>جلسات</span></div><div class="stat"><b class="n">${hm(td.length ? sum(td.map(x => x.sec)) / td.length : 0)}</b><span>متوسط الجلسة</span></div><div class="stat"><b class="n gold">${sum(td.map(x => x.stars))}</b><span>نجوم الجلسات</span></div></div></section>
    <section class="card stack"><div class="row sb"><h2>آخر 7 أيام</h2><b class="n">${hm(w1)}</b></div>${w0 ? html`<p class="mut">${w1 >= w0 ? 'أعلى' : 'أقل'} من الأسبوع السابق بـ ${hm(Math.abs(w1 - w0))}.</p>` : ''}
      ${weekBadge(recent, d)}
      <div class="bars" role="img" aria-label="ساعات آخر سبعة أيام">${wk.map(n => html`<div class="${n === d ? 'now' : ''}"><span class="n">${sec(n) ? hm(sec(n)) : ''}</span><i style="height:${sec(n) / max * 110}px"></i><span>${WD[dayToDate(n).getUTCDay()]}</span></div>`)}</div></section>
    ${planCard(recent, sch, d)}
    ${heatCard(recent)}
    <div class="g2"><section class="card stack"><h2>المواد خلال 30 يوماً</h2>${top.length ? top.slice(0, 8).map(([k, v]) => html`<div><div class="row sb"><span>${k}</span><b class="n">${hm(v)}</b></div>${bar(v / top[0][1], 't')}</div>`) : html`<p class="mut">تظهر المواد بعد أول جلسة.</p>`}</section>
    <section class="card stack"><h2>تاريخ الاستمرار</h2><p class="mut">الستريك الحالي ${num(shownStreak(p, d))}، وأعلى ستريك ${num(p.bestStreak)}.</p><div class="heat">${[0, 1, 2, 3, 4, 5, 6].map(i => html`<span class="wd">${WD[(first + i) % 7].replace('ال', '').slice(0, 3)}</span>`)}${Array.from({ length: 28 }, (_, i) => { const n = d - 27 + i, s = sec(n); return html`<span class="${s ? (s >= goal ? 'a3' : s >= goal / 2 ? 'a2' : 'a1') : ''} ${n === d ? 'td' : ''}" title="${numDay(n)}: ${hm(s)}">${dayToDate(n).getUTCDate()}</span>`; })}</div></section></div>
    <section class="card"><h2>الموسم والإجمالي</h2><div class="stats"><div class="stat"><b class="n">${hm(p.seasonSec)}</b><span>ساعات الموسم</span></div><div class="stat"><b class="n">${hm(p.totalSec)}</b><span>منذ البداية</span></div><div class="stat"><b class="n">${num(p.sessions)}</b><span>جلسات ناجحة</span></div><div class="stat"><b class="n">${num(p.cancels)}</b><span>جلسات ملغاة</span></div><div class="stat"><b class="n">${act} / 30</b><span>أيام نشطة</span></div><div class="stat"><b class="n">${tk.length ? Math.round(tk.filter(x => x.state === 'done').length / tk.length * 100) : 0}%</b><span>إكمال المهام</span></div></div></section>
    <button class="btn" id="csv">تنزيل سجل 30 يوماً (CSV)</button></div>`);
  $('#rpt', c)?.addEventListener('click', e => busy(e.currentTarget, () => import('../report.js').then(m => m.openReport())));
  // المقارنة اختيارية: تُفعّل من هنا أو من الإعدادات، وتُخفى بلمسة
  const pvWire = () => {
    $('#pvd', c)?.addEventListener('click', async e => {
      const el = e.currentTarget;
      if (!(await busy(el, () => saveSetting({ st: { ...(setting('st') || {}), pvd: true } })))) return;
      el.insertAdjacentHTML('afterend', String(planCard(recent, sch, d))); el.remove(); pvWire();
    });
    $('#pvx', c)?.addEventListener('click', e => busy(e.currentTarget, () => saveSetting({ st: { ...(setting('st') || {}), pvd: false } })).then(() => $('#pv', c)?.remove()));
  };
  pvWire();
  $('#csv', c).onclick = () => download('study-log.csv', '﻿التاريخ,المادة,الدقائق,النجوم\n' + ses.map(x => [x.endedAt.toDate().toISOString(), `"${x.subject.replace(/"/g, '""').replace(/^[=+\-@]/, "'$&")}"`, Math.round(x.sec / 60), x.stars].join(',')).join('\n'), 'text/csv');
}

// ---- 2.6 ----
const wkOf = n => Math.floor((n + 6) / 7); // الأسبوع يبدأ الجمعة
/** 5.17: «+12% عن الأسبوع الماضي» أخضر حين يزيد، وهادئ حين يقل، وزر تقرير الأسبوع (5.16) */
function weekBadge(list, d) {
  const c = weekCompare(list, d), up = c.pct > 0;
  return html`<div class="wk-cmp"><span class="grow">هذا الأسبوع <b class="n">${hm(c.now)}</b>${c.pct == null ? '' : html` <span class="wk-p ${up ? 'up' : 'down'}"><bdi class="n">${up ? '+' : ''}${c.pct}%</bdi> عن الأسبوع الماضي</span>`}</span>
    <button class="btn s" id="rpt">${icon('image', 'sm')}تقرير الأسبوع</button></div>`;
}
/** 5.14: المخطط في الجدول مقابل المنجز لكل مادة هذا الأسبوع (اختياري) */
function planCard(list, items, d) {
  if (!items.length) return '';
  if (!studyPrefs().pvd) return html`<button class="lnk sm pv-on" id="pvd">${icon('chart', 'sm')}قارن ما خططته في جدولك بما درسته</button>`;
  const mm = t => { const [h, m] = String(t || '0:0').split(':').map(Number); return h * 60 + m; };
  const plan = {}, done = {};
  items.forEach(x => { const m = mm(x.e) - mm(x.s); if (x.subj && m > 0) plan[x.subj] = (plan[x.subj] || 0) + m * 60; });
  list.filter(x => wkOf(x.dayNum) === wkOf(d)).forEach(x => { done[x.subject] = (done[x.subject] || 0) + x.sec; });
  const rows = Object.entries(plan).sort((a, b) => b[1] - a[1]).slice(0, 8);
  if (!rows.length) return '';
  return html`<section class="card stack" id="pv"><div class="row sb"><h2>المخطط والمنجز</h2><button class="ib" id="pvx" aria-label="إخفاء المقارنة">${icon('x', 'sm')}</button></div>
    <p class="mut sm">ساعات كل مادة في جدولك الأسبوعي، وما درسته منها منذ الجمعة.</p>
    ${rows.map(([k, v]) => { const g = done[k] || 0; return html`<div><div class="row sb"><span>${k}</span><b class="n">${hm(g)} <small class="mut">من ${hm(v)}</small></b></div>${bar(Math.min(1, g / v), 't')}</div>`; })}</section>`;
}
/** 5.18: متى تدرس عادة، 7 أيام × 24 ساعة من آخر 5 أسابيع */
function heatCard(list) {
  if (!list.length) return '';
  const m = heat(list), mx = Math.max(1, ...m.flat()), order = [5, 6, 0, 1, 2, 3, 4];
  return html`<section class="card stack"><h2>متى تدرس عادة</h2><p class="mut sm">كل مربع ساعة، والأغمق أكثر دراسة. من جلسات آخر 5 أسابيع.</p>
    <div class="hm24" role="img" aria-label="خريطة ساعات الدراسة">${order.map(wd => html`<span class="hm-d">${WD[wd].replace('ال', '')}</span>${m[wd].map(v => html`<i style="--a:${v ? (0.18 + 0.82 * v / mx).toFixed(2) : 0}"></i>`)}`)}
      <span></span>${[0, 6, 12, 18].map(h => html`<small style="grid-column:${h + 2} / span 6">${h % 12 || 12}${h < 12 ? 'ص' : 'م'}</small>`)}</div></section>`;
}
