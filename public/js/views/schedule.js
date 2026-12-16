import { S } from '../store.js';
import { R, clock, OpError } from '../ops.js';
import { SUBJECTS } from '../econ.js';
import { onSnapshot, setDoc, serverTimestamp } from '../fb.js';
import { $, $$, html, put, head, empty, icon, form, WD, toast, ask, count, sheet, bar, DAY } from '../ui.js';
import { ORD, SHORT, SESSION, MAX_ITEMS, PALETTE, mins, t12, dur, len, openMaker, openPoster, openExamPoster, numDate } from './schedule-maker.js';
import { shareSchedule, receiveSchedule } from '../share.js';
import { forgetExams } from '../study.js';

// الجدول الدراسي: حصص أسبوعية تتكرر، وامتحانات بعدّ تنازلي، ومنشئ يبني الأسبوع كله مع صورة للمشاركة.
// البيانات كما هي منذ الإصدار الأول (schedule/main: items وexams)، فلا يتأثر من حفظ جدوله قبل التحديث.
const MAX_EXAMS = 40, GAP_MIN = 30; // الحدود نفسها في firestore.rules
const iso = d => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
const same = (a, b) => a.subj === b.subj && a.d === b.d && a.s === b.s && a.e === b.e;

/** يفتح صفحة الجلسة والمادة مختارة. الصفحة تقرأ آخر مادة من lastSession. */
function startFor(subj) {
  try { const l = JSON.parse(localStorage.getItem('lastSession') || '{}'); localStorage.setItem('lastSession', JSON.stringify({ ...l, subject: subj })); } catch { /* المساحة ممتلئة */ }
  location.hash = '#/timer';
}

export default async function (root, _a, { off }) {
  let D = { items: [], exams: [] }, tab = 'day', wd = new Date(clock.now()).getDay(), ready = false;
  put(root, html`${head('الجدول الدراسي', 'حصصك وامتحاناتك في مكان واحد.', html`<div class="row"><button class="btn" id="add">${icon('plus', 'sm')}حصة</button><button class="btn pri" id="mk">${icon('grid', 'sm')}منشئ الجدول</button></div>`)}<div id="c"></div>`);
  const save = () => setDoc(R.sub(S.uid, 'schedule', 'main'), { ...D, at: serverTimestamp() });
  const clashOf = (v, skip) => D.items.find((x, j) => j !== skip && x.d === v.d && x.s < v.e && v.s < x.e);
  const maker = (step = 0) => (step === 2 ? openPoster : (l, f) => openMaker(l, f, { day: wd }))(D.items, async list => {
    if (list.length > MAX_ITEMS) throw new OpError(`الحد ${MAX_ITEMS} حصة.`);
    D.items = list; tab = list.some(x => x.d === wd) || !list.length ? tab : 'week'; await save();
  });
  const byDay = d => D.items.filter(x => x.d === d).sort((a, b) => a.s.localeCompare(b.s));
  const weekMin = () => D.items.reduce((a, x) => a + len(x), 0);

  // ---- النماذج ----
  const edit = i => {
    const v = D.items[i];
    if (!v && D.items.length >= MAX_ITEMS) return toast(`الجدول ممتلئ: ${MAX_ITEMS} موعداً كحد أعلى. احذف ما لم تعد تحتاجه.`, true);
    form(v ? 'تعديل الحصة' : 'حصة جديدة', [
      { k: 'subj', label: 'المادة', list: SUBJECTS, max: 40, val: v?.subj }, { k: 'd', label: 'اليوم', type: 'select', opts: ORD.map(x => [x, WD[x]]), val: v?.d ?? wd },
      { k: 's', label: 'من', type: 'time', val: v?.s || '16:00' }, { k: 'e', label: 'إلى', type: 'time', val: v?.e || '17:00' },
      { k: 'teacher', label: 'المدرس', req: false, max: 60, val: v?.teacher }, { k: 'place', label: 'المكان', req: false, max: 60, val: v?.place },
      { k: 'c', label: 'اللون', type: 'color', opts: PALETTE, val: v?.c || PALETTE[4][0] },
    ], 'حفظ', async n => {
      n.d = Number(n.d);
      if (n.e <= n.s) throw new OpError('وقت النهاية يجب أن يكون بعد البداية.');
      const c = clashOf(n, v ? i : -1);
      if (v) D.items[i] = n; else D.items.push(n);
      wd = n.d; tab = 'day';
      await save();
      if (c) toast(`حُفظ، لكنه يتداخل مع ${c.subj} (${t12(c.s)}).`, true);
    });
  };
  const addExam = () => {
    if (D.exams.length >= MAX_EXAMS) return toast(`وصلت إلى ${MAX_EXAMS} امتحاناً. احذف القديمة أولاً.`, true);
    form('امتحان قادم', [{ k: 'subj', label: 'المادة', list: SUBJECTS, max: 40 }, { k: 'date', label: 'التاريخ', type: 'date' }], 'حفظ', v => {
      if (v.date < iso(new Date(clock.now()))) throw new OpError('اختر تاريخاً من اليوم فصاعداً.');
      D.exams.push(v); tab = 'exams'; return save();
    });
  };
  /** نسخ مواعيد إلى أيام أخرى. المكرر بالضبط لا يُنسخ مرتين. */
  const copyTo = (list, title) => {
    const from = new Set(list.map(x => x.d)), pick = new Set();
    const d = sheet(title, html`<div class="stack"><p class="mut sm">اختر الأيام. يُنسخ ${count(list.length, SESSION)} إلى كل يوم تختاره.</p>
      <div class="chips">${ORD.filter(x => !from.has(x)).map(x => html`<button class="chip" data-p="${x}" aria-pressed="false">${WD[x]}</button>`)}</div>
      <button class="btn pri block" id="go" disabled>نسخ</button></div>`);
    $$('[data-p]', d).forEach(b => { b.onclick = () => { const x = Number(b.dataset.p); pick.has(x) ? pick.delete(x) : pick.add(x); b.setAttribute('aria-pressed', pick.has(x)); $('#go', d).disabled = !pick.size; }; });
    $('#go', d).onclick = async () => {
      const add = [...pick].flatMap(day => list.map(x => ({ ...x, d: day }))).filter(n => !D.items.some(x => same(x, n)));
      if (D.items.length + add.length > MAX_ITEMS) return toast(`لا يتسع الجدول: الحد ${MAX_ITEMS} موعداً.`, true);
      D.items.push(...add); d.close(); await save();
      toast(add.length ? `نُسخ ${count(add.length, SESSION)}.` : 'المواعيد موجودة أصلاً في تلك الأيام.');
    };
  };
  const actions = x => {
    const i = D.items.indexOf(x), c = clashOf(x, i);
    const d = sheet(x.subj, html`<div class="stack">
      <p class="mut">${WD[x.d]}، ${t12(x.s)} – ${t12(x.e)} (${dur(len(x))})${[x.teacher, x.place].filter(Boolean).map(z => `، ${z}`).join('')}</p>
      ${c ? html`<p class="note b">${icon('clock', 'sm')}يتداخل مع ${c.subj} (${t12(c.s)} – ${t12(c.e)}).</p>` : ''}
      <button class="btn pri block" data-a="go">${icon('play', 'sm')}ابدأ جلسة ${x.subj}</button>
      <div class="sc-acts"><button class="btn ghost" data-a="ed">${icon('edit', 'sm')}تعديل</button><button class="btn ghost" data-a="cp">${icon('link', 'sm')}نسخ لأيام أخرى</button></div>
      <button class="btn ghost danger block" data-a="rm">${icon('trash', 'sm')}حذف الموعد</button></div>`);
    $$('[data-a]', d).forEach(b => { b.onclick = async () => {
      const a = b.dataset.a; d.close();
      if (a === 'go') startFor(x.subj);
      else if (a === 'ed') edit(i);
      else if (a === 'cp') copyTo([x], `نسخ ${x.subj}`);
      else if (await ask('حذف الموعد؟', `${x.subj}، ${WD[x.d]} ${t12(x.s)}. يُحذف من كل الأسابيع.`, 'حذف', true)) { D.items.splice(D.items.indexOf(x), 1); save(); }
    }; });
  };

  // ---- الأجزاء ----
  /** البطاقة العليا: ما يجري الآن، أو التالي اليوم، أو أول موعد قادم، وأقرب امتحان. */
  const nowCard = (now, td) => {
    const today = now.getDay(), t = now.getHours() * 60 + now.getMinutes(), list = byDay(today);
    const cur = list.find(x => mins(x.s) <= t && t < mins(x.e)), next = list.find(x => mins(x.s) > t);
    const ex = D.exams.filter(x => x.date >= td).sort((a, b) => a.date.localeCompare(b.date))[0];
    const exN = ex && Math.round((new Date(ex.date) - new Date(td)) / 864e5);
    let body;
    if (cur) {
      const p = (t - mins(cur.s)) / len(cur);
      body = html`<div class="sc-now-h"><span class="tag g"><i class="sc-pulse" aria-hidden="true"></i>الآن</span><span class="mut sm">ينتهي بعد ${dur(mins(cur.e) - t)}</span></div>
        <h2 class="sc-big" style="--c:${cur.c}">${cur.subj}</h2><p class="mut sm">${t12(cur.s)} – ${t12(cur.e)}${[cur.teacher, cur.place].filter(Boolean).map(z => `، ${z}`).join('')}</p>${bar(p)}
        <button class="btn pri block" data-go="${cur.subj}">${icon('play', 'sm')}ابدأ جلسة ${cur.subj}</button>`;
    } else if (next) {
      body = html`<div class="sc-now-h"><span class="tag">التالي</span><span class="mut sm">بعد ${dur(mins(next.s) - t)}</span></div>
        <h2 class="sc-big" style="--c:${next.c}">${next.subj}</h2><p class="mut sm">${t12(next.s)} – ${t12(next.e)}${[next.teacher, next.place].filter(Boolean).map(z => `، ${z}`).join('')}</p>
        <button class="btn block" data-go="${next.subj}">${icon('play', 'sm')}جلسة تحضير قبلها</button>`;
    } else {
      const after = [1, 2, 3, 4, 5, 6, 7].map(k => (today + k) % 7).find(d => byDay(d).length), f = after != null && byDay(after)[0];
      body = html`<div class="sc-now-h"><span class="tag k">${list.length ? 'انتهت مواعيد اليوم' : 'لا مواعيد اليوم'}</span></div>
        <h2 class="sc-big">${list.length ? 'وقتك الآن لك' : 'يوم حر'}</h2>
        <p class="mut sm">${f ? html`أول موعد قادم: <b>${f.subj}</b> ${after === (today + 1) % 7 ? 'غداً' : `يوم ${WD[after]}`} ${t12(f.s)}.` : 'استغلّه بجلسة مراجعة.'}</p>
        <button class="btn pri block" data-go="مراجعة عامة">${icon('play', 'sm')}جلسة مراجعة</button>`;
    }
    return html`<section class="card sc-now">${body}${ex ? html`<button class="sc-exam ${exN <= 3 ? 'hot' : ''}" data-t2="exams">${icon('exam', 'sm')}<span class="grow">امتحان <b>${ex.subj}</b></span><span class="n">${exN ? `بعد ${count(exN, DAY)}` : 'اليوم'}</span></button>` : ''}</section>`;
  };

  /** شريط الأسبوع: السبت إلى الجمعة بتواريخ الأسبوع الحالي، والنقاط عدد الحصص. */
  const strip = now => {
    const start = new Date(now); start.setDate(now.getDate() - ORD.indexOf(now.getDay()));
    return html`<div class="sc-week" role="tablist" aria-label="أيام الأسبوع">${ORD.map((d, k) => {
      const dt = new Date(start); dt.setDate(start.getDate() + k); const n = byDay(d).length;
      return html`<button role="tab" data-d="${d}" aria-selected="${d === wd}" class="${d === now.getDay() ? 'today' : ''}" aria-label="${WD[d]} ${dt.getDate()}${n ? `، ${count(n, SESSION)}` : ''}">
        <span>${SHORT[d]}</span><b class="n">${dt.getDate()}</b><i aria-hidden="true">${Array.from({ length: Math.min(n, 3) }, () => html`<u></u>`)}</i></button>`;
    })}</div>`;
  };

  /** الخط الزمني لليوم: الحصص بأوقاتها، والفراغات بينها، وخط «الآن» إن كان اليوم. */
  const timeline = (now, list) => {
    const isToday = wd === now.getDay(), t = now.getHours() * 60 + now.getMinutes();
    const out = []; let nowPut = !isToday;
    const nowLine = () => html`<div class="sc-line" role="presentation"><span class="n">${t12(`${now.getHours()}:${now.getMinutes()}`)}</span></div>`;
    list.forEach((x, k) => {
      const s = mins(x.s), e = mins(x.e), prev = list[k - 1];
      if (prev) {
        const gap = s - mins(prev.e);
        if (gap >= GAP_MIN) {
          const live = isToday && t >= mins(prev.e) && t < s;
          out.push(html`<div class="sc-gap"><span class="mut sm">${icon('clock', 'sm')}فراغ ${dur(gap)}</span>${!isToday || t < s ? html`<button class="chip ghost" data-go="مراجعة عامة">${live ? 'ادرس الآن' : 'جلسة مراجعة'}</button>` : ''}</div>`);
        } else if (gap < 0) x = { ...x, clash: prev };
      }
      if (!nowPut && t < s) { out.push(nowLine()); nowPut = true; }
      const on = isToday && s <= t && t < e, past = isToday && t >= e;
      if (on) nowPut = true;
      const i = D.items.indexOf(list[k]);
      out.push(html`<div class="sc-row ${past ? 'past' : ''} ${on ? 'on' : ''}">
        <div class="sc-time"><b class="n">${t12(x.s).replace(/ .+/, '')}</b><small>${t12(x.s).slice(-1)}</small></div>
        <button class="sc-slot" style="--c:${x.c}" data-i="${i}">
          <span class="grow"><b>${x.subj}</b><small>${t12(x.s)} – ${t12(x.e)}${[x.teacher, x.place].filter(Boolean).map(z => ` · ${z}`).join('')}</small>
          ${on ? bar((t - s) / (e - s)) : ''}</span>
          <span class="sc-side">${on ? html`<span class="tag g">جارٍ الآن</span>` : html`<span class="tag">${dur(e - s)}</span>`}${x.clash ? html`<span class="tag b">يتداخل</span>` : ''}</span>
        </button></div>`);
    });
    if (!nowPut) out.push(nowLine());
    return html`<div class="sc-tl">${out}</div>`;
  };

  /** الأسبوع كخطوط زمنية متوازية: كل يوم صف، والحصص كتل بأماكنها من ساعات اليوم. */
  const gantt = now => {
    const all = D.items;
    const lo = Math.floor(Math.min(...all.map(x => mins(x.s))) / 60), hi = Math.max(lo + 4, Math.ceil(Math.max(...all.map(x => mins(x.e))) / 60));
    const span = (hi - lo) * 60, pos = m => ((m - lo * 60) / span * 100).toFixed(2);
    const step = hi - lo > 10 ? 3 : hi - lo > 6 ? 2 : 1, ticks = [];
    for (let h = lo; h <= hi; h += step) ticks.push(h);
    return html`<div class="card sc-gantt"><div class="sc-gh"><span></span><div class="sc-axis">${ticks.map(h => html`<span class="n" style="inset-inline-start:${pos(h * 60)}%">${h % 12 || 12}${h < 12 ? 'ص' : 'م'}</span>`)}</div></div>
      ${ORD.map(d => html`<div class="sc-gr ${d === now.getDay() ? 'today' : ''}"><button class="sc-gd" data-gd="${d}">${SHORT[d]}</button><div class="sc-track">${ticks.map(h => html`<i style="inset-inline-start:${pos(h * 60)}%"></i>`)}
        ${byDay(d).map(x => html`<button class="sc-blk" data-i="${D.items.indexOf(x)}" style="--c:${x.c};inset-inline-start:${pos(mins(x.s))}%;width:${(len(x) / span * 100).toFixed(2)}%" title="${x.subj} ${t12(x.s)}" aria-label="${x.subj}، ${WD[d]} ${t12(x.s)}"><span>${x.subj}</span></button>`)}</div></div>`)}</div>`;
  };

  const weekView = now => {
    if (!D.items.length) return empty('cal', 'الجدول فارغ', 'اختر أيامك وموادك، ودع المنشئ يوزّعها على الأسبوع في أقل من دقيقة.', html`<div class="row"><button class="btn pri" data-mk>${icon('grid', 'sm')}أنشئ جدولك</button><button class="btn" data-rcv>${icon('download', 'sm')}استلام جدول برمز</button></div>`);
    const per = ORD.map(d => [d, byDay(d).reduce((a, x) => a + len(x), 0)]), busy = per.reduce((a, b) => (b[1] > a[1] ? b : a));
    const subj = new Map(); D.items.forEach(x => { const s = subj.get(x.subj) || { m: 0, c: x.c }; s.m += len(x); subj.set(x.subj, s); });
    const tot = weekMin(), list = [...subj].sort((a, b) => b[1].m - a[1].m);
    return html`<div class="stack lg">
      <div class="card stats sc-stats"><div class="stat"><b class="n">${dur(tot)}</b><span>في الأسبوع</span></div><div class="stat"><b class="n">${D.items.length}</b><span>حصص أسبوعياً</span></div>
        <div class="stat"><b>${WD[busy[0]]}</b><span>أزحم يوم</span></div><div class="stat"><b class="n">${per.filter(p => !p[1]).length}</b><span>أيام بلا مواعيد</span></div></div>
      ${gantt(now)}
      <section class="card stack"><h2>توزيع المواد</h2><div class="sc-mix" role="img" aria-label="توزيع الساعات على المواد">${list.map(([, s]) => html`<i style="--c:${s.c};flex:${s.m}"></i>`)}</div>
        <div class="sc-legend">${list.map(([n, s]) => html`<span><i style="--c:${s.c}"></i>${n}<b class="n">${dur(s.m)}</b></span>`)}</div></section>
      <div class="sc-out"><button class="btn pri" data-pv>${icon('image', 'sm')}صورة الجدول</button><button class="btn" data-mk>${icon('edit', 'sm')}تعديل في المنشئ</button><button class="btn" data-sh>${icon('share', 'sm')}مشاركة برمز</button></div>
      <div class="row sb"><button class="lnk sm" data-rcv>${icon('download', 'sm')}استلام جدول برمز</button><button class="btn s ghost danger" id="clr">${icon('trash', 'sm')}حذف الجدول</button></div></div>`;
  };

  let moreEx = false, moreDays = false;
  const examsView = td => {
    const ex = D.exams.filter(x => x.date >= td).sort((a, b) => a.date.localeCompare(b.date));
    if (!ex.length) return empty('exam', 'لا امتحانات قادمة', 'أضف مواعيد امتحاناتك ليظهر العد التنازلي، وتراها في أعلى الجدول.', html`<button class="btn pri" data-ex2>${icon('plus', 'sm')}امتحان</button>`);
    const days = x => Math.round((new Date(x.date) - new Date(td)) / 864e5), [f, ...rest] = ex, n = days(f);
    return html`<div class="stack"><div class="sc-out"><button class="btn" data-ex2>${icon('plus', 'sm')}امتحان</button><button class="btn" data-xp>${icon('image', 'sm')}صورة الامتحانات</button></div>
      <section class="card sc-cd ${n <= 3 ? 'hot' : ''}"><div class="grow"><span class="mut sm">أقرب امتحان</span><h2 class="sc-big">${f.subj}</h2><p class="mut sm">${WD[new Date(f.date + 'T12:00:00').getDay()]} · <bdi>${numDate(f.date)}</bdi></p></div>
        <div class="sc-days"><b class="n">${n}</b><span>${n ? (n === 1 ? 'يوم' : n === 2 ? 'يومان' : n <= 10 ? 'أيام' : 'يوماً') : 'اليوم'}</span></div>
        <button class="btn pri block" data-go="${f.subj}">${icon('play', 'sm')}ذاكر ${f.subj} الآن</button>
        <button class="ib sc-x" data-xe="${D.exams.indexOf(f)}" aria-label="حذف امتحان ${f.subj}">${icon('trash', 'sm')}</button></section>
      ${rest.length ? html`<div class="card">${(moreEx || rest.length <= 4 ? rest : rest.slice(0, 3)).map(x => { const k = days(x); return html`<div class="li"><span class="grow"><b>${x.subj}</b><small>${WD[new Date(x.date + 'T12:00:00').getDay()]} · <bdi>${numDate(x.date)}</bdi></small></span><span class="tag ${k <= 3 ? 'b' : k <= 10 ? 'g' : ''}">بعد ${count(k, DAY)}</span><button class="ib" data-xe="${D.exams.indexOf(x)}" aria-label="حذف">${icon('trash', 'sm')}</button></div>`; })}
        ${rest.length > 4 ? html`<button class="sc-all" data-mx>${moreEx ? 'عرض أقل' : `عرض الكل (${rest.length})`}</button>` : ''}</div>` : ''}</div>`;
  };

  const draw = () => {
    const now = new Date(clock.now()), td = iso(now), list = byDay(wd), others = ORD.filter(d => d !== wd && byDay(d).length);
    const up = D.exams.filter(x => x.date >= td).length, tot = weekMin();
    put($('.vh p', root), D.items.length ? `${count(D.items.length, SESSION)} أسبوعياً · ${dur(tot)}` : 'حصصك وامتحاناتك في مكان واحد.');
    put($('#c', root), html`${ready && D.items.length ? nowCard(now, td) : ''}
      <div class="seg" role="tablist">${[['day', 'اليوم'], ['week', 'الأسبوع'], ['exams', `الامتحانات${up ? ` (${up})` : ''}`]].map(([k, t]) => html`<button role="tab" data-t="${k}" aria-selected="${k === tab}">${t}</button>`)}</div>
      ${tab === 'day' ? html`${strip(now)}
        <div class="row sb sc-dh"><h2>${WD[wd]}${list.length ? html` <span class="mut sm">${count(list.length, SESSION)} · ${dur(list.reduce((a, x) => a + len(x), 0))}</span>` : ''}</h2>${list.length ? html`<button class="btn s ghost" id="cpd">${icon('link', 'sm')}نسخ اليوم</button>` : ''}</div>
        ${list.length ? timeline(now, list) : html`${(D.items.length ? empty('cal', `يوم ${WD[wd]} فارغ`, 'أضف محاضراتك وأوقات مراجعتك، فتتكرر هنا كل أسبوع.', html`<div class="row"><button class="btn pri" data-new>${icon('plus', 'sm')}حصة</button><button class="btn" data-mk>${icon('grid', 'sm')}المنشئ</button></div>`)
          : empty('cal', 'جدولك فارغ', 'اختر أيامك وموادك، ودع المنشئ يوزّعها على الأسبوع في أقل من دقيقة. تعدّل بعدها ما تشاء.', html`<div class="row"><button class="btn pri" data-mk>${icon('grid', 'sm')}أنشئ جدولك</button><button class="btn" data-new>${icon('plus', 'sm')}حصة واحدة</button></div>`))}
          ${others.length ? html`<div class="sc-from"><span class="mut sm">أو انسخ يوماً جاهزاً:</span><div class="chips">${(moreDays || others.length <= 4 ? others : others.slice(0, 3)).map(d => html`<button class="chip ghost" data-from="${d}">${WD[d]}</button>`)}${others.length > 4 && !moreDays ? html`<button class="chip ghost" data-md>عرض الكل (${others.length})</button>` : ''}</div></div>` : ''}`}`
        : tab === 'week' ? weekView(now) : examsView(td)}`);

    $$('[data-t]', root).forEach(b => { b.onclick = () => { tab = b.dataset.t; draw(); }; });
    $$('[data-t2]', root).forEach(b => { b.onclick = () => { tab = b.dataset.t2; draw(); }; });
    $$('[data-d]', root).forEach(b => { b.onclick = () => { wd = Number(b.dataset.d); draw(); }; });
    $$('[data-gd]', root).forEach(b => { b.onclick = () => { wd = Number(b.dataset.gd); tab = 'day'; draw(); }; });
    $$('[data-i]', root).forEach(b => { b.onclick = () => actions(D.items[b.dataset.i]); });
    $$('[data-go]', root).forEach(b => { b.onclick = () => startFor(b.dataset.go); });
    $$('[data-new]', root).forEach(b => { b.onclick = () => edit(-1); });
    $$('[data-ex2]', root).forEach(b => { b.onclick = addExam; });
    $$('[data-mx]', root).forEach(b => { b.onclick = () => { moreEx = !moreEx; draw(); }; });
    $$('[data-md]', root).forEach(b => { b.onclick = () => { moreDays = true; draw(); }; });
    $$('[data-xp]', root).forEach(b => { b.onclick = () => {
      const col = new Map(D.items.map(x => [x.subj, x.c]));
      const list = D.exams.filter(x => x.date >= td).sort((a, c) => a.date.localeCompare(c.date)).map((x, k) => ({ ...x, c: col.get(x.subj) || PALETTE[k % PALETTE.length][0] }));
      openExamPoster(list);
    }; });
    $$('[data-from]', root).forEach(b => { b.onclick = async () => {
      const src = byDay(Number(b.dataset.from));
      if (D.items.length + src.length > MAX_ITEMS) return toast(`لا يتسع الجدول: الحد ${MAX_ITEMS} موعداً.`, true);
      D.items.push(...src.map(x => ({ ...x, d: wd }))); await save(); toast(`نُسخ ${count(src.length, SESSION)} إلى ${WD[wd]}.`);
    }; });
    $$('[data-xe]', root).forEach(b => { b.onclick = async () => { const x = D.exams[b.dataset.xe]; if (await ask('حذف الامتحان؟', `${x.subj}، ${numDate(x.date)}.`, 'حذف', true)) { D.exams.splice(D.exams.indexOf(x), 1); save(); } }; });
    $('#cpd', root)?.addEventListener('click', () => copyTo(byDay(wd), `نسخ ${WD[wd]} إلى أيام أخرى`));
    $('#clr', root)?.addEventListener('click', async () => { if (await ask('حذف الجدول كله؟', 'ستُحذف كل المواعيد الأسبوعية. الامتحانات تبقى.', 'حذف', true)) { D.items = []; save(); } });
    $$('[data-mk]', root).forEach(b => { b.onclick = () => maker(); });
    $$('[data-pv]', root).forEach(b => { b.onclick = () => maker(2); });
    $$('[data-sh]', root).forEach(b => { b.onclick = () => shareSchedule(D.items); });
    $$('[data-rcv]', root).forEach(b => { b.onclick = () => receive(''); });
  };
  // استلام جدول مشارك: برمز أو من رابط /schedule/share/الرمز
  const receive = code => receiveSchedule(code, () => D.items, async list => { D.items = list; tab = 'week'; await save(); }, MAX_ITEMS);
  let shareCode = _a[0] === 'share' && _a[1] ? _a[1] : '';
  if (shareCode) history.replaceState(null, '', '#/schedule');
  $('#add', root).onclick = () => edit(-1);
  $('#mk', root).onclick = () => maker();
  const tick = setInterval(() => { if (tab !== 'week') draw(); }, 60_000); off(() => clearInterval(tick));
  off(onSnapshot(R.sub(S.uid, 'schedule', 'main'), s => {
    const d = s.data(); D = { items: d?.items || [], exams: d?.exams || [] }; ready = true; draw();
    forgetExams(); import('../widget.js').then(m => m.syncWidget()).catch(() => {});
    if (shareCode) { receive(shareCode); shareCode = ''; }
  }));
}
