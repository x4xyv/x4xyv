import { S, on, owns, setting, saveSetting } from '../store.js';
import { startSession, finishSession, cancelSession, cancelCost, setPaused, setLivePublic, sessionState, voidSession, voidEnd } from '../ops.js';
import { syncSeasons } from '../compete.js';
import { FOCUS, FOCUS_OLD, SUBJECTS, starsFor, ITEM, netOf } from '../econ.js';
import { $, $$, html, put, icon, orbit, mmss, hm, stars, busy, ask, sheet, toast, share, head, count, DAY } from '../ui.js';
import { db, collection, query, where, getDocs, updateDoc } from '../fb.js';
import { today, clock } from '../ops.js';
import { askBotChallenge, myBotChallenge } from '../guard.js';
import { askNotify } from '../notify.js';
import { native, keepAwake } from '../native.js';
import { AMBIENT, canPlay, playAmbient, stopAmbient, ambientNow, ambientVolume } from '../ambient.js';
import { guardOn, openAt, BLOCK, freeApps, extraApps, installedApps } from '../focus.js';
// قبل بدء الجلسة تُثبَّت بداية الموسم الرسمي إن لم تُثبت بعد، دون انتظار
const startNow = o => { syncSeasons(S.uid); return startSession(S.uid, o); };

const DUR = [[3600, 'ساعة'], [7200, 'ساعتان'], [10800, '3 ساعات'], [14400, '4 ساعات']];
const focusOf = f => FOCUS[f] || FOCUS_OLD[f] || FOCUS.normal;
const CYC = [['0/0', 'دون استراحة'], ['25/5', '25 / 5'], ['50/10', '50 / 10'], ['custom', 'مخصص']];
let wake, pip, appNames = null;
const clockAt = t => new Date(t - clock.offset).toLocaleTimeString('ar-IQ-u-nu-latn', { hour: 'numeric', minute: '2-digit' });
// التطبيقات المحجوبة في الجلسة: رمادية مقفلة في وقت الدراسة، وعادية في الاستراحة
const lockedNames = () => [...BLOCK.filter(a => !freeApps().includes(a.k)).map(a => a.name), ...extraApps().map(p => appNames?.get(p) || p.split('.').at(-1))];

export default async function (root, _a, { off }) {
  let mode = '', resting = false;
  off(() => { document.body.classList.remove('lockfs'); wake?.release?.(); wake = null; });
  const draw = () => {
    const m = S.live ? 'live' + S.live.sid + !!S.live.pausedAt + S.live.pub + !!S.live.void : 'new';
    if (m !== mode) { mode = m; if (S.live) running(); else setup(root); }
    if (S.live) paint();
  };

  function running() {
    const l = S.live, f = l.focus;
    document.body.classList.toggle('lockfs', f !== 'normal');
    (native ? keepAwake() : navigator.wakeLock?.request('screen'))?.then(w => { wake = w; }).catch(() => {});
    put(root, html`<div class="timer"><div><h1>${l.subject}</h1><p class="mut">${focusOf(f).name}${l.void ? '، لا تُحسب' : l.workMin ? `، ${l.workMin} دقيقة تركيز و${l.breakMin} استراحة` : ''}</p></div><div id="orb"></div>
      <div class="acts" id="acts"></div>${native && f === 'deep' ? html`<section class="lk" id="lk" aria-live="polite"></section>` : ''}
      <div class="acts">${native ? '' : html`<button class="btn s" id="pip">${icon('float', 'sm')}مؤقت عائم</button>`}<a class="btn s" href="#/tube">${icon('video', 'sm')}يوتيوب مدار</a><a class="btn s" href="#/exams">${icon('exam', 'sm')}الاختبارات</a><button class="btn s" id="amb">${icon('sound', 'sm')}صوت التركيز</button><button class="btn s" id="pub">${icon(l.pub ? 'users' : 'lock', 'sm')}${l.pub ? 'ظاهر للطلاب' : 'مخفي'}</button></div></div>`);
    $('#pip', root)?.addEventListener('click', floating);
    $('#pub', root).onclick = e => busy(e.target, () => setLivePublic(S.uid, !S.live.pub));
    $('#amb', root).onclick = sounds;
    ambLabel();
    resting = null;
    if (native && f === 'deep' && !appNames) installedApps().then(a => { appNames = new Map(a.map(x => [x.pkg, x.label])); }).catch(() => {});
  }
  // التطبيقات المحجوبة: رمادية ومقفلة في وقت الدراسة، مع وقت فتحها
  function locks(st) {
    const box = $('#lk', root);
    if (!box) return;
    const o = openAt(S.live), left = o ? Math.max(0, (o.at - clock.now()) / 1000) : 0, list = lockedNames();
    const say = o ? (o.last ? `تُفتح بعد نهاية الجلسة، بعد ${mmss(left)}` : `تُفتح في الاستراحة بعد ${mmss(left)}`) : st.done ? 'انتهت الجلسة: التطبيقات مفتوحة' : 'استراحة: التطبيقات مفتوحة حتى تعود';
    const key = `${!!o}${say}${list.join()}`;
    if (box.dataset.k === key) return;
    box.dataset.k = key;
    put(box, html`<div class="row sb nw"><h3>${icon(o ? 'lock' : 'check', 'sm')} ${o ? 'مقفلة الآن' : 'مفتوحة الآن'}</h3><span class="mut sm n">${say}</span></div>
      <div class="lk-grid ${o ? 'off' : ''}">${list.map(n => html`<span class="lk-app"><i aria-hidden="true">${[...n][0] || '•'}</i><small>${n}</small></span>`)}</div>
      ${o ? html`<p class="mut sm">لا تعمل بأي طريقة حتى ${o.last ? 'تنتهي الجلسة' : 'الاستراحة'}، وتُمنع معها الإعدادات وإزالة التطبيقات.</p>` : ''}`);
  }

  function paint() {
    const l = S.live, st = sessionState(l), open = l.mode === 'open';
    if (st.void) return paintVoid(l, st);
    const inner = html`<span class="big n">${st.done ? hm(st.focus) : open ? mmss(st.focus) : mmss(st.left)}</span><span class="mut">${st.expired ? 'انتهت صلاحيتها' : st.done ? 'اكتملت المدة' : st.paused ? 'متوقف مؤقتاً' : st.phase === 'break' ? 'استراحة' : l.workMin ? html`الجولة ${st.round}، أنجزت ${hm(st.focus)} من ${hm(st.total)}` : open ? 'مؤقت مفتوح' : html`حتى الآن ${stars(starsFor(st.focus, l.focus))}`}</span>`;
    const pct = open ? (st.focus % 3600) / 3600 : st.phase === 'break' ? 1 - st.left / (l.breakMin * 60) : st.focus / st.total;
    const box = $('#orb', root);
    if (!box) return;
    put(box, orbit(pct, { size: 330, cls: st.phase === 'break' ? 'rest' : '', inner }));
    if (pip && !pip.closed) pip.document.body.firstChild.textContent = st.done ? 'اكتملت' : open ? mmss(st.focus) : mmss(st.left);
    locks(st);
    const key = `${st.expired}${st.done}${st.paused}`;
    if (resting === key) return;
    resting = key;
    const a = $('#acts', root);
    put(a, st.expired ? html`<p class="mut">مر وقت طويل بعد نهايتها، فلا يمكن احتسابها. إغلاقها دون غرامة.</p><button class="btn pri big" data-c>إغلاق الجلسة</button>`
      : st.done ? html`<button class="btn pri big" data-f>${icon('check')}حفظ الجلسة</button>`
        : l.focus === 'normal' ? html`<button class="btn" data-p>${icon(st.paused ? 'play' : 'pause')}${st.paused ? 'استئناف' : 'إيقاف مؤقت'}</button>${st.paused ? '' : html`<button class="btn pri" data-f>${icon('stop')}إنهاء وحفظ</button>`}<button class="btn" data-c>إلغاء</button>`
          : html`<button class="btn" data-fs>${icon('lock')}ملء الشاشة</button><button class="btn" data-c>إلغاء الجلسة</button>`);
    $('[data-p]', a)?.addEventListener('click', e => busy(e.currentTarget, () => setPaused(S.uid, S.live, !S.live.pausedAt)));
    $('[data-f]', a)?.addEventListener('click', e => finish(e.currentTarget));
    $('[data-fs]', a)?.addEventListener('click', () => document.documentElement.requestFullscreen?.().catch(() => {}));
    $('[data-c]', a)?.addEventListener('click', async e => {
      const b = e.currentTarget, l2 = S.live, { pen, short, st: s2 } = cancelCost(l2, S.me), deep = l2.focus === 'deep' && pen > 0;
      if (short) {
        const d = sheet('لا يكفي رصيدك للإلغاء', html`<div class="stack"><p class="lead">إلغاء التركيز العميق يخصم ${stars(pen)} من رصيد موجود، ولا يُسمح بالدين. رصيدك الآن ${stars(S.me?.stars || 0)}.</p>
          <p class="mut">أكمل الجلسة لتحفظها كاملة مع مكافأة التركيز العميق (+50%). لن يُخصم شيء من ساعاتك.</p><div class="row end"><button class="btn pri" data-close>أكمل الجلسة</button></div>
          <button class="lnk sm void" id="void">${icon('ban', 'sm')}لا تحسب الوقت مع ساعات دراستي لأني غيرت رأيي</button></div>`);
        $('#void', d).onclick = async () => {
          const end = clockAt(voidEnd(S.live));
          if (!(await ask('لا تحسب هذه الجلسة؟', `تستمر الجلسة حتى ${end} دون استراحات، وتبقى التطبيقات محجوبة حتى نهايتها. لن تُحسب لك ساعات ولا نجوم ولا ستريك ولا أي شيء، ولا يمكن التراجع.`, 'نعم، لا تحسبها', true))) return;
          const r = await busy($('#void', d), () => voidSession(S.uid));
          if (r) { d.close(); toast(`لن تُحسب هذه الجلسة. تنتهي ${end}.`); }
        };
        return;
      }
      if (l2.void) { // انتهت مدتها: تُغلق دون أي احتساب
        const r = await busy(b, () => cancelSession(S.uid));
        if (r) { exitFs(); toast('أُغلقت الجلسة دون احتساب، كما اخترت.'); }
        return;
      }
      const kept = deep && s2.focus >= 60 ? s2.focus : 0;
      const text = s2.expired ? 'ستُغلق الجلسة دون احتساب ودون غرامة.'
        : s2.elapsed < 60 ? 'لم تمر دقيقة بعد، فالإلغاء دون غرامة.'
          : deep ? `${kept ? `ستُحفظ ${hm(kept)} درستها مع ${stars(starsFor(kept, 'normal'))} عادية، ` : ''}وتُخصم ${stars(pen)} من رصيدك (${stars(S.me?.stars || 0)}). لا يُخصم شيء من ساعاتك.`
            : `لن تُحسب هذه الجلسة، وستُخصم ${stars(pen)}.`;
      if (await ask('إلغاء الجلسة؟', text, 'إلغاء الجلسة', true)) {
        const r = await busy(b, () => cancelSession(S.uid));
        if (r) {
          exitFs();
          toast(r.cut ? `حُفظت ${hm(r.sec)} و${stars(r.stars + r.bonus)}، وخُصمت ${stars(r.pen)} للإلغاء.` : r.pen ? `أُلغيت الجلسة وخُصمت ${stars(r.pen)}.` : 'أُغلقت الجلسة.');
        }
      }
    });
  }

  // «لا تحسب»: عدّ تنازلي حتى نهاية المدة الكلية، بلا استراحات، ثم إغلاق دون احتساب
  function paintVoid(l, st) {
    const box = $('#orb', root);
    if (!box) return;
    const wall = (l.wallSec || l.planSec), inner = html`<span class="big n">${st.done ? '00:00' : mmss(st.left)}</span><span class="mut">${st.done ? 'انتهت الجلسة' : `لا تُحسب، وتنتهي ${clockAt(voidEnd(l))}`}</span>`;
    put(box, orbit(1 - st.left / wall, { size: 330, cls: 'void', inner }));
    locks(st);
    const key = `void${st.done}${st.expired}`;
    if (resting === key) return;
    resting = key;
    const a = $('#acts', root);
    put(a, st.done || st.expired ? html`<p class="mut">لم تُحسب هذه الجلسة كما اخترت.</p><button class="btn pri big" data-c>إغلاق الجلسة</button>`
      : html`<p class="note">${icon('ban', 'sm')}اخترت ألا تُحسب هذه الجلسة: لا ساعات ولا نجوم ولا ستريك. تستمر دون استراحات والتطبيقات محجوبة حتى نهايتها.</p><button class="btn" data-fs>${icon('lock')}ملء الشاشة</button>`);
    $('[data-fs]', a)?.addEventListener('click', () => document.documentElement.requestFullscreen?.().catch(() => {}));
    $('[data-c]', a)?.addEventListener('click', async e => {
      const r = await busy(e.currentTarget, () => cancelSession(S.uid));
      if (r) { exitFs(); toast('أُغلقت الجلسة دون احتساب، كما اخترت.'); }
    });
  }

  // صوت التركيز: يعمل طوال الجلسة ولو انتقلت إلى صفحة أخرى، ويتوقف معها
  function ambLabel() {
    const b = $('#amb', root), a = AMBIENT.find(x => x.id === ambientNow());
    if (!b) return;
    put(b, html`${icon('sound', 'sm')}${a ? a.name : 'صوت التركيز'}`);
    b.classList.toggle('pri', !!a);
  }
  function sounds() {
    const d = sheet('صوت التركيز', html`<div class="stack"></div>`), box = $('.stack', d);
    const paint2 = () => {
      const v = setting('ambVol') ?? 60;
      put(box, html`<p class="mut">أصوات تُولَّد على جهازك دون إنترنت، وتتوقف مع نهاية الجلسة.</p>
      <div class="amb-list"><button class="opt" data-a="" aria-pressed="${!ambientNow()}"><b>دون صوت</b></button>${AMBIENT.map(a => (canPlay(a.id)
        ? html`<button class="opt" data-a="${a.id}" aria-pressed="${ambientNow() === a.id}"><b>${a.name}</b><small>${a.desc}</small></button>`
        : html`<a class="opt lock" href="#/shop/tool"><b>${icon('lock', 'sm')}${a.name}</b><small>${stars(ITEM[a.id].price)} من المتجر</small></a>`))}</div>
      <label class="stack"><span>مستوى الصوت</span><input type="range" min="5" max="100" step="5" value="${v}" id="av" style="--p:${v}%"></label>
      <div class="row end"><button class="btn pri" data-close>تم</button></div>`);
      $$('[data-a]', box).forEach(b => {
        b.onclick = () => {
          if (b.dataset.a) { if (!playAmbient(b.dataset.a)) toast('تعذر تشغيل الصوت على هذا الجهاز.', true); } else stopAmbient();
          paint2(); ambLabel();
        };
      });
      const r = $('#av', box);
      r.oninput = () => { r.style.setProperty('--p', r.value + '%'); ambientVolume(+r.value); };
      r.onchange = () => saveSetting({ ambVol: +r.value });
    };
    paint2();
  }

  async function finish(btn) {
    const r = await busy(btn, () => finishSession(S.uid));
    if (!r) return;
    exitFs();
    const open = (await getDocs(query(collection(db, 'users', S.uid, 'tasks'), where('dayNum', '==', today()))).catch(() => ({ docs: [] }))).docs.filter(d => d.data().state !== 'done');
    const d = sheet('حُفظت الجلسة', html`<div class="stack"><div class="stats"><div class="stat"><b class="n">${hm(r.sec)}</b><span>${r.subject}</span></div><div class="stat"><b class="n gold">+${r.stars + r.bonus}</b><span>نجوم${r.bonus ? `، منها ${r.bonus} لأول جلسة اليوم` : ''}</span></div><div class="stat"><b class="n">${r.streak}</b><span>أيام متتالية</span></div></div>
      ${open.length ? html`<div><h3>هل أنجزت مهمة في هذه الجلسة؟</h3>${open.map(t => html`<label class="chk"><input type="checkbox" data-t="${t.id}"><span>${t.data().text}</span></label>`)}</div>` : ''}
      <p class="mut sm">أُضيفت الساعات إلى إحصائياتك وتحدياتك ومزرعتك والمدار.</p>
      <div class="row end"><button class="btn" id="sh">${icon('share', 'sm')}مشاركة</button><button class="btn pri" data-close>تم</button></div></div>`);
    $$('[data-t]', d).forEach(c => { c.onchange = () => updateDoc(open.find(x => x.id === c.dataset.t).ref, { state: c.checked ? 'done' : 'todo' }); });
    $('#sh', d).onclick = () => share(`أنهيت ${hm(r.sec)} في ${r.subject}، وأنا مستمر منذ ${count(r.streak, DAY)}.`);
  }
  const exitFs = () => { document.body.classList.remove('lockfs'); if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); pip?.close?.(); };

  draw();
  off(on('live tick', draw));
  off(on('inv', () => { if (!S.live) { mode = ''; draw(); } }));
}

async function floating() {
  if (!('documentPictureInPicture' in window)) { toast('المؤقت العائم يحتاج Chrome أو Edge على الحاسوب.', true); return; }
  pip = await documentPictureInPicture.requestWindow({ width: 260, height: 120 });
  const s = getComputedStyle(document.documentElement);
  pip.document.body.style.cssText = `margin:0;display:grid;place-content:center;height:100vh;background:${s.getPropertyValue('--s1')};color:${s.getPropertyValue('--acct')};font:700 44px system-ui;font-variant-numeric:tabular-nums`;
  pip.document.body.append(pip.document.createElement('div'));
}

function setup(root) {
  document.body.classList.remove('lockfs');
  const last = JSON.parse(localStorage.getItem('lastSession') || '{}');
  // اختيارات محفوظة من إصدار سابق (نصف ساعة، مدة مخصصة، تركيز خفيف) ترجع إلى الافتراضي
  const o = { subject: last.subject || SUBJECTS[0], plan: DUR.some(d => d[0] === last.plan) ? last.plan : 3600, cyc: last.cyc || '50/10', focus: FOCUS[last.focus] ? last.focus : 'normal', mode: 'timer' };
  const own = setting('subjects') || [];
  // المدة المختارة تشمل الاستراحات: ساعتان بنظام 50/10 جولتان، فيهما 100 دقيقة دراسة صافية و20 دقيقة استراحة لا تُحسب
  const cycle = () => { const [w, r] = o.cyc.split('/').map(Number); return w && r && w * 60 < o.plan ? [w, r] : [0, 0]; };
  const net = () => netOf(o.plan, ...cycle());
  const plain = () => {
    const [w, r] = cycle(), n = net(), k = Math.ceil(n / (w * 60 || n)), b = o.plan - n;
    return w ? `${k === 1 ? 'جولة واحدة' : k === 2 ? 'جولتان' : `${k} جولات`}: ${hm(n)} دراسة صافية، و${hm(b)} استراحة لا تُحسب من ساعاتك.` : `${hm(n)} دراسة صافية دون استراحة.`;
  };
  const draw = () => {
    const openT = o.mode === 'open';
    put(root, html`${head('جلسة جديدة', 'وقت الجلسة يُحسب بساعة الخادم، فتستطيع إغلاق الشاشة والعودة عند انتهائها.')}
    <div class="stack lg"><section class="stack"><h2>المادة</h2><div class="subj"><span class="subj-now">${icon('book', 'sm')}<b>${o.subject}</b></span><button class="chip" id="subj">${icon('edit', 'sm')} مادة أخرى</button></div></section>
    <section class="stack"><h2>المدة</h2><div class="chips">${DUR.map(([v, t]) => html`<button class="chip" data-d="${v}" aria-pressed="${!openT && v === o.plan}">${t}</button>`)}
      <button class="chip" id="op" aria-pressed="${openT}">مؤقت مفتوح${owns('open_timer') ? '' : ` (${ITEM.open_timer.price} نجمة)`}</button></div></section>
    ${openT ? html`<p class="note">يعد المؤقت صعوداً حتى تنهيه، وأقصى ما يُحتسب 6 ساعات.</p>` : html`<section class="stack"><h2>الاستراحات</h2><div class="chips">${CYC.map(([v, t]) => html`<button class="chip" data-y="${v}" aria-pressed="${v === o.cyc || (v === 'custom' && !CYC.some(c => c[0] === o.cyc))}">${v === 'custom' && !CYC.some(c => c[0] === o.cyc) ? o.cyc.replace('/', ' / ') : t}</button>`)}</div><p class="note" id="net">${icon('clock', 'sm')} ${plain()}</p></section>
    <section class="stack"><h2>نمط التركيز</h2><div class="g2">${Object.entries(FOCUS).map(([k, f]) => html`<button class="opt" data-f="${k}" aria-pressed="${k === o.focus}"><b>${f.name}</b><small>${f.desc}</small></button>`)}</div>${o.focus === 'deep' ? html`<p class="note" id="gd">${native ? 'نتحقق من حجب التطبيقات…' : html`حجب فيسبوك وإنستغرام وتيك توك وغيرها يعمل في تطبيق أندرويد. <a href="#/block">القائمة</a>`}</p>` : ''}</section>`}
    <button class="btn pri big block" id="start">${icon('play')}ابدأ ${openT ? 'المؤقت المفتوح' : hm(o.plan)}</button></div>`);
    const pick = (q, k, cast = x => x) => $$(q, root).forEach(b => { b.onclick = () => { o[k] = cast(Object.values(b.dataset)[0]); if (k === 'plan') o.mode = 'timer'; draw(); }; });
    pick('[data-d]', 'plan', Number); pick('[data-f]', 'focus');
    // التركيز العميق يحجب التطبيقات المختارة في أندرويد إن فُعّلت خدمة الحجب
    if (native && $('#gd', root)) guardOn().then(v => { const g = $('#gd', root); if (g) put(g, v ? html`${icon('check', 'sm')} تُحجب تطبيقاتك المختارة حتى تنهي الجلسة أو تلغيها. <a href="#/block">القائمة</a>` : html`حجب التطبيقات غير مفعّل على هذا الهاتف. <a href="#/block">فعّله الآن</a>`); });
    $$('[data-y]', root).forEach(b => { b.onclick = () => { if (b.dataset.y === 'custom') { const w = setting('work'), r = setting('rest'); numbers([['w', 'دقائق التركيز', w, 10, 120], ['r', 'دقائق الاستراحة', r, 1, 60]], v => { o.cyc = `${v.w}/${v.r}`; saveSetting({ work: v.w, rest: v.r }); draw(); }); } else { o.cyc = b.dataset.y; draw(); } }; });
    // تظهر المادة الحالية فقط، و«مادة أخرى» يفتح القائمة كاملة مع إضافة مادة جديدة
    $('#subj', root).onclick = () => {
      const d = sheet('اختر المادة', html`<div class="chips">${[...new Set([...own, ...SUBJECTS])].map(s => html`<button class="chip" data-s="${s}" aria-pressed="${s === o.subject}">${s}</button>`)}<button class="chip" id="adds">${icon('plus', 'sm')} مادة جديدة</button></div>`);
      $$('[data-s]', d).forEach(b => { b.onclick = () => { o.subject = b.dataset.s; d.close(); draw(); }; });
      $('#adds', d).onclick = async () => { d.close(); const { form } = await import('../ui.js'); form('مادة جديدة', [{ k: 's', label: 'اسم المادة', min: 2, max: 40 }], 'إضافة', async v => { await saveSetting({ subjects: [...new Set([v.s, ...own])].slice(0, 20) }); own.unshift(v.s); o.subject = v.s; draw(); }); };
    };
    $('#op', root).onclick = async () => {
      if (owns('open_timer')) { o.mode = 'open'; draw(); return; }
      location.hash = '#/shop/tool';
    };
    $('#start', root).onclick = async e => {
      const btn = e.currentTarget;
      const go = await askBotChallenge('جلسة جديدة', { session: true });
      if (go === 'stay') return;
      if (go === 'both') { // جلسة عادية تنتهي مع تحدي تيليغرام، فتُحسب الساعات والنقطة معاً
        const plan = Math.min(14400, Math.max(300, Math.floor((myBotChallenge()?.endAtUnix || 0) - clock.now() / 1000)));
        busy(btn, () => startNow({ subject: o.subject, mode: 'timer', focus: 'normal', planSec: plan, pub: setting('pub') }));
        return;
      }
      if (o.mode === 'timer' && o.focus !== 'normal' && !(await ask(FOCUS[o.focus].name, `${FOCUS[o.focus].desc} لا يمكن إنهاء الجلسة قبل أن تكمل ${hm(net())} دراسة صافية.`, 'أوافق وأبدأ'))) return;
      localStorage.setItem('lastSession', JSON.stringify(o));
      askNotify();
      if (o.mode === 'timer' && o.focus !== 'normal') document.documentElement.requestFullscreen?.().catch(() => {});
      const [cw, cr] = o.mode === 'open' ? [0, 0] : cycle();
      busy(btn, () => startNow({ subject: o.subject, mode: o.mode, focus: o.focus, planSec: o.mode === 'open' ? o.plan : net(), wallSec: o.plan, workMin: cw, breakMin: cr, pub: setting('pub') }));
    };
  };
  draw();
}
async function numbers(fs, ok) {
  const { form } = await import('../ui.js');
  form('تخصيص', fs.map(([k, label, val, min, max]) => ({ k, label, val, min, max, type: 'number' })), 'تطبيق', async v => ok(v));
}
