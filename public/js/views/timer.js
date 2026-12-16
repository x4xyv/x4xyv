import { S, on, owns, setting, saveSetting, liveVis } from '../store.js';
import { SND, buySoundSlot, startSession, finishSession, cancelSession, cancelCost, setPaused, setLivePublic, sessionState, voidSession, voidEnd } from '../ops.js';
import { syncSeasons } from '../compete.js';
import { FOCUS, FOCUS_OLD, SUBJECTS, starsFor, ITEM, netOf } from '../econ.js';
import { $, $$, html, put, icon, orbit, mmss, hm, stars, busy, ask, sheet, toast, share, count, num, bar, DAY, form } from '../ui.js';
import { db, collection, query, where, getDocs, updateDoc, onSnapshot, limit } from '../fb.js';
import { SCENES, sceneOf, playScene, hasWho, MYST } from '../scene.js';
import { today, clock } from '../ops.js';
import { askBotChallenge, myBotChallenge } from '../guard.js';
import { askNotify } from '../notify.js';
import { featureOn } from '../features.js';
import { native, keepAwake, P } from '../native.js';
import { AMBIENT, canPlay, playAmbient, stopAmbient, ambientNow, ambientVolume, mySounds, addSound, delSound, soundName, isMine } from '../ambient.js';
import { openAt, BLOCK, freeApps, extraApps, installedApps, focusState, ensureFocusReady } from '../focus.js';
import { st as studyPrefs } from '../habits.js';
import { quickNote, notesOf, dropNotes, savedParts, wireSaved } from '../sessionx.js';
import { roomSheet, roomRing, roomEnded, myRoomCode, joinRoom } from '../rooms.js';
import { photoUrl, setPhoto, dropPhoto } from '../myphoto.js';
import { syncWidget } from '../widget.js';
// قبل بدء الجلسة تُثبَّت بداية الموسم الرسمي إن لم تُثبت بعد، دون انتظار. ومن أوقف التصفيق تبدأ جلسته دونه
const startNow = o => { syncSeasons(S.uid); return startSession(S.uid, { ...o, ...(studyPrefs().clap ? {} : { noClap: true }) }); };
// روابط تفتح المؤقت بطلب: /timer/subj/المادة، /timer/short (جلسة قصيرة للعائد)، /timer/room/الرمز
let ROUTE = [];

const DUR = [[3600, 'ساعة'], [7200, 'ساعتان'], [10800, '3 ساعات'], [14400, '4 ساعات'], [18000, '5 ساعات']];
const focusOf = f => FOCUS[f] || FOCUS_OLD[f] || FOCUS.normal;
// جلسات «ادرس حتى…»: سقف ما يظهر من التقدم قبل النهاية، حتى لا يكشف المشهد موعدها
const MCAP = { candle: .95, seed: .9, cloud: 1, rocket: .9, lock: .9 };
const EARLY = { candle: 'الشمعة ما زالت مشتعلة.', seed: 'البذرة لم تُزهر بعد.', cloud: 'لم تمطر الغيمة بعد.', rocket: 'لم يصل الصاروخ بعد.', lock: 'القفل لم يُفتح بعد، وسيُغلق من جديد.' };
const span = (a, b) => `${hm(a)} إلى ${hm(b)}`;
/** هل الجلسة الجارية من «ادرس حتى…»؟ يعيد نوعها ومستواها. */
const mystOf = l => { const k = last(); return l && k.sid === l.sid && k.mode === 'myst' && MYST[k.myst] ? { k: k.myst, tier: [0, 1, 2].includes(k.tier) ? k.tier : 1, M: MYST[k.myst] } : null; };
const rounds = k => (k === 1 ? 'جولة واحدة' : k === 2 ? 'جولتان' : `${k} جولات`);
/** شريط الجولات: تركيز ثم استراحة على طول مدة الجلسة، بنفس حساب netOf. */
function strip(plan, w, r) {
  const segs = [];
  if (!w || !r) segs.push(['w', plan]);
  else for (let t = 0; t < plan;) { const a = Math.min(w * 60, plan - t); segs.push(['w', a]); t += a; if (t < plan) { const b = Math.min(r * 60, plan - t); segs.push(['r', b]); t += b; } }
  return html`<div class="ss-tl" aria-hidden="true">${segs.map(([k, v]) => html`<i class="${k}" style="flex:${v}"></i>`)}</div>`;
}
const CYC = [['0/0', 'دون استراحة'], ['25/5', '25 / 5'], ['50/10', '50 / 10'], ['custom', 'مخصص']];
let wake, pip, appNames = null;
const clockAt = t => new Date(t - clock.offset).toLocaleTimeString('ar-IQ-u-nu-latn', { hour: 'numeric', minute: '2-digit' });
// التطبيقات المحجوبة في الجلسة: رمادية مقفلة في وقت الدراسة، وعادية في الاستراحة
// ---- وضع التركيز: المشهد وحجم المؤقت وما يظهر حوله (تفضيلات الجهاز) ----
const VKEY = 'madar.focusView';
const view = () => { let v = {}; try { v = JSON.parse(localStorage.getItem(VKEY) || '{}'); } catch { /* */ } return { scene: v.scene === 'photo' ? 'photo' : sceneOf(v.scene)[0], dim: typeof v.dim === 'number' ? Math.min(.8, Math.max(0, v.dim)) : .45, size: ['s', 'm', 'l'].includes(v.size) ? v.size : 'm', quote: v.quote !== false, crowd: v.crowd !== false, who: v.who === 'girl' ? 'girl' : 'boy', turn: v.turn === true }; };
const keepView = p => { try { localStorage.setItem(VKEY, JSON.stringify({ ...view(), ...p })); } catch { /* */ } };
const ORB = { s: 250, m: 310, l: 370 };
/** اختيار شخصية المشهد: ولد أو بنت. */
const whoRow = v => (hasWho(v.scene) ? html`<div class="mk-f"><span>الشخصية</span><div class="seg tk-seg">${[['boy', 'ولد'], ['girl', 'بنت']].map(([k, n]) => html`<button type="button" data-who="${k}" aria-selected="${v.who === k}">${n}</button>`)}</div></div>` : '');
/** يضيف صوتاً من الهاتف: ثلاثة مجاناً، وبعدها خانة بـ25 نجمة لكل صوت. يعيد معرّف الصوت أو ''. */
async function addMine() {
  const n = mySounds().length, cap = SND.free + (S.me?.sndSlots || 0);
  if (n >= SND.free + SND.max) { toast('وصلت إلى أكبر عدد من الأصوات. احذف صوتاً لتضيف غيره.', true); return ''; }
  if (n >= cap) {
    const ok = await ask('صوت إضافي بـ25 نجمة', `الأصوات الثلاثة الأولى مجانية، وكل صوت بعدها بـ${SND.price} نجمة. الخانة تبقى لك، فإن حذفت الصوت تضيف غيره دون أن تدفع. رصيدك ${stars(S.me?.stars || 0)}.`, `ادفع ${SND.price} نجمة واختر الملف`);
    if (!ok || !(await busy(null, () => buySoundSlot(S.uid)))) return '';
  }
  const r = await addSound();
  if (r === 'big') toast('الملف أكبر من 40 ميغابايت. اختر ملفاً أصغر.', true);
  else if (r === 'bad') toast('تعذر حفظ الملف على هذا الجهاز.', true);
  return r && r !== 'big' && r !== 'bad' ? r : '';
}
/** قائمة أصوات الطالب: اختيار بلمسة، وحذف بسحب الصوت نحو اليمين ثم «حذف». */
function soundLib(box, cur, pick) {
  const list = mySounds(), cap = SND.free + (S.me?.sndSlots || 0), freeLeft = Math.max(0, cap - list.length);
  put(box, html`<div class="snd-h"><b>أصواتك من الهاتف</b><small>${freeLeft ? `بقي ${freeLeft === 1 ? 'صوت واحد' : freeLeft === 2 ? 'صوتان' : `${freeLeft} أصوات`} دون نجوم` : `الصوت التالي بـ${SND.price} نجمة`}</small></div>
    ${list.length ? html`<ul class="snd-l">${list.map(x => html`<li class="snd-li" data-id="${x.id}"><button type="button" class="snd-del" data-del="${x.id}" tabindex="-1">${icon('trash', 'sm')}حذف</button>
      <button type="button" class="snd-row" data-pick="${x.id}" aria-pressed="${cur === x.id}"><i>${icon('sound', 'sm')}</i><b>${x.name}</b>${cur === x.id ? icon('check', 'sm') : ''}</button></li>`)}</ul>
      <p class="snd-tip">اسحب الصوت نحو اليمين لحذفه.</p>` : ''}
    <button type="button" class="snd-add" id="snd-add">${icon('plus', 'sm')}أضف صوتاً من هاتفك${freeLeft ? '' : html`<span class="gold">${SND.price} ★</span>`}</button>`);
  $$('.snd-li', box).forEach(li => {
    const row = $('.snd-row', li), OPEN = 84;
    let x0 = 0, y0 = 0, dx = 0, base = 0, mode = '', pid = null;
    const set = (x, anim) => { row.style.transition = anim ? '' : 'none'; row.style.transform = x ? `translateX(${x}px)` : ''; li.classList.toggle('open', x > 0); };
    row.addEventListener('pointerdown', e => { x0 = e.clientX; y0 = e.clientY; dx = 0; mode = ''; pid = e.pointerId; base = li.classList.contains('open') ? OPEN : 0; });
    row.addEventListener('pointermove', e => {
      if (e.pointerId !== pid) return;
      const mx = e.clientX - x0, my = e.clientY - y0;
      if (!mode && Math.abs(mx) > 8 && Math.abs(mx) > Math.abs(my) * 1.3) { mode = 'swipe'; try { row.setPointerCapture(pid); } catch { /* */ } }
      if (mode === 'swipe') { dx = mx; set(Math.max(0, Math.min(OPEN + 20, base + dx))); }
    });
    const end = e => {
      if (e.pointerId !== pid) return;
      pid = null;
      if (mode === 'swipe') { set(base + dx > OPEN / 2 ? OPEN : 0, true); row.dataset.moved = '1'; setTimeout(() => { delete row.dataset.moved; }, 0); }
      mode = '';
    };
    row.addEventListener('pointerup', end); row.addEventListener('pointercancel', end);
    row.onclick = () => { if (row.dataset.moved) return; if (li.classList.contains('open')) { set(0, true); return; } pick(row.dataset.pick); };
  });
  $$('[data-del]', box).forEach(b => {
    b.onclick = async () => {
      const x = list.find(y => y.id === b.dataset.del);
      if (!(await ask('حذف الصوت؟', `يُحذف «${x?.name || ''}» من هاتفك. تبقى خانته لك فتضيف بدله صوتاً دون نجوم.`, 'حذف', true))) return;
      await delSound(b.dataset.del);
      if (cur === b.dataset.del) cur = '';
      pick(null);
    };
  });
  $('#snd-add', box).onclick = async () => { const id = await addMine(); if (id) pick(id); else pick(null); };
}
// الجلسة بالعرض: في أندرويد يدور التطبيق فعلاً، وفي المتصفح نطلب القفل الأفقي، وإن رُفض تُقلب الواجهة نفسها
let turnedFs = false;
function turnOn(on) {
  document.body.classList.toggle('fvland', on);
  if (native) { P.Madar?.landscape?.({ on }).catch?.(() => {}); return; }
  if (on) {
    if (document.fullscreenElement) { screen.orientation?.lock?.('landscape').catch(() => {}); return; }
    document.documentElement.requestFullscreen?.().then(() => { turnedFs = true; return screen.orientation?.lock?.('landscape'); }).catch(() => {});
  } else {
    try { screen.orientation?.unlock?.(); } catch { /* */ }
    if (turnedFs && document.fullscreenElement && !document.body.classList.contains('lockfs')) document.exitFullscreen?.().catch(() => {});
    turnedFs = false;
  }
}
const KINDS = [['read', 'دراسة وقراءة'], ['solve', 'حل أسئلة'], ['review', 'مراجعة'], ['memo', 'حفظ'], ['lecture', 'محاضرة'], ['hw', 'واجب']];
const kindName = k => KINDS.find(x => x[0] === k)?.[1] || '';
// جمل قصيرة تتبدل كل دقيقتين
const LINES = ['ركّز على الخطوة التي أمامك فقط.', 'كل دقيقة هنا تُضاف إلى مدارك.', 'الهاتف بعيد، والهدف قريب.', 'لا تنتظر الحماس، ابدأ وسيأتي.', 'تعب اليوم يصير سهولة غداً.', 'قليل دائم خير من كثير منقطع.', 'أنت أقرب مما تظن.', 'سؤال واحد إضافي يصنع الفرق.'];
const lineNow = () => LINES[Math.floor(Date.now() / 120000) % LINES.length];
const last = () => { try { return JSON.parse(localStorage.getItem('lastSession') || '{}'); } catch { return {}; } };
const keepLast = p => { try { localStorage.setItem('lastSession', JSON.stringify({ ...last(), ...p })); } catch { /* */ } };
/** ثلاثة خيارات ظاهرة (والمختار دائماً)، والباقي خلف «الكل». */
const few = (arr, n, on, all) => { if (all || arr.length <= n + 1) return arr; const top = arr.slice(0, n), sel = arr.filter(x => on(x) && !top.includes(x)); return [...top.slice(0, n - sel.length), ...sel]; };
const lockedNames = () => [...BLOCK.filter(a => !freeApps().includes(a.k)).map(a => a.name), ...extraApps().map(p => appNames?.get(p) || p.split('.').at(-1))];

export default async function (root, _a, { off }) {
  ROUTE = _a || [];
  let mode = '', resting = false, stopScene = null, crowd = -1, calm = false, roomStop = null, lastSt = null, liveRoom = '';
  off(() => roomStop?.());
  // جلسة الغرفة انتهت: من خرج قبل نهاية المدة يظهر للبقية
  off(on('live', () => {
    if (S.live) { liveRoom = S.live.room || ''; return; }
    if (liveRoom) { roomEnded(liveRoom, !lastSt?.done); liveRoom = ''; }
  }));
  let pct0 = 0, my = null, myV = 0, myD = false;
  off(() => { root.__stop?.(); document.body.classList.remove('lockfs', 'fvon'); wake?.release?.(); wake = null; stopScene?.(); if (document.body.classList.contains('fvland')) turnOn(false); });
  // الشكل يتبع وضع الشاشة: أفقي حين تكون الشاشة بالعرض، أو حين يختار الطالب ذلك
  const shape = () => {
    const f = $('#fv', root);
    if (!f) return;
    const tv = view().turn, portrait = window.innerHeight > window.innerWidth;
    f.classList.toggle('turn', tv && portrait);
    f.classList.toggle('land', tv || (!portrait && window.innerHeight <= 600));
  };
  window.addEventListener('resize', shape); off(() => window.removeEventListener('resize', shape));
  // موضع حلقة الوقت ومكان الأزرار داخل وضع التركيز، للمشاهد التي تتفاعل معهما
  const geo = () => {
    const fv = $('#fv', root);
    if (!fv) return null;
    const at = e => { let x = 0, y = 0; for (; e && e !== fv; e = e.offsetParent) { x += e.offsetLeft; y += e.offsetTop; } return [x, y]; };
    const o = $('#orb .orbit', root), art = $('#art', root), a = $('#acts', root), out = { acts: a ? { x: at(a)[0], y: at(a)[1] } : { x: 0, y: fv.clientHeight } };
    if (o) { const [x, y] = at(o), w = o.offsetWidth; out.ring = { x: x + w / 2, y: y + w / 2, r: w * 120 / 280 }; }
    if (art) { const [x, y] = at(art); out.stage = { x, y, w: art.offsetWidth, h: art.offsetHeight, pad: 0 }; }
    out.ring ??= out.stage ? { x: out.stage.x + out.stage.w / 2, y: out.stage.y + out.stage.h / 2, r: Math.min(out.stage.w, out.stage.h) / 3 } : { x: fv.clientWidth / 2, y: fv.clientHeight * .42, r: 100 };
    return out;
  };

  // عدد من يدرسون الآن (الجلسات الظاهرة الجارية)
  try {
    off(onSnapshot(query(collection(db, 'live'), where('pub', '==', true), limit(100)), q => {
      crowd = q.docs.map(d => d.data({ serverTimestamps: 'estimate' })).filter(x => { const t = sessionState(x); return !t.done && !t.expired; }).length;
      paintCrowd();
    }, () => {}));
  } catch { /* */ }
  const paintCrowd = () => { const c = $('#crowd', root); if (c && crowd >= 0) put(c, html`<i></i>${crowd >= 100 ? '+99' : num(Math.max(1, crowd))} ${crowd === 1 || crowd === 0 ? 'يدرس الآن' : 'يدرسون الآن'}`); };
  const draw = () => {
    const m = S.live ? 'live' + S.live.sid + !!S.live.pausedAt + S.live.pub + !!S.live.void : 'new';
    if (m !== mode) { mode = m; if (S.live) { root.__stop?.(); running(); } else setup(root); }
    if (S.live) paint();
  };

  // وضع التركيز: مشهد بملء الشاشة، والمؤقت في المنتصف، وشريط سفلي للمهام والأصوات والمشهد والعرض
  function running() {
    const l = S.live, f = l.focus, v = view(), my0 = (() => { if (last().pend) keepLast({ sid: l.sid, pend: false }); return mystOf(l); })(), sc = my0 ? [my0.k, my0.M.name, '', true] : v.scene === 'photo' ? ['photo', 'صورتي', '', true] : sceneOf(v.scene);
    my = my0;
    if (last().pend) keepLast({ sid: l.sid, pend: false }); // جلسة بدأت للتو: تُربط بها المهمة ونوع الدراسة
    const lk = last();
    const task = lk.task && lk.taskText && lk.sid === l.sid ? lk.taskText : '';
    const goal = lk.goal && lk.sid === l.sid ? lk.goal : '', nq = notesOf(l.sid).length;
    document.body.classList.toggle('lockfs', f !== 'normal');
    document.body.classList.add('fvon');
    (native ? keepAwake() : navigator.wakeLock?.request('screen'))?.then(w => { wake = w; }).catch(() => {});
    stopScene?.();
    const sub = my ? `${my.M.title} · ${my.M.tiers[my.tier][0]}` : [lk.sid === l.sid ? kindName(lk.kind) : '', f !== 'normal' ? focusOf(f).name : '', l.void ? 'لا تُحسب' : l.workMin ? `${l.workMin} تركيز · ${l.breakMin} راحة` : l.mode === 'open' ? 'مؤقت مفتوح' : 'متواصل'].filter(Boolean).join(' · ');
    put(root, html`<div class="fv sc-${sc[0]} ${my ? 'myst' : sc[0] === 'desk' ? 'art' : ''} ${sc[3] ? 'dark' : sc[0] === 'plain' ? '' : 'light'} sz-${v.size} ${calm ? 'calm' : ''}" id="fv">${sc[0] === 'photo' ? html`<div class="fv-ph" style="--dim:${v.dim}" aria-hidden="true"><img alt="" id="fvph"></div>` : ''}<canvas class="fv-bg" aria-hidden="true"></canvas>
      <header class="fv-top"><a class="fv-ib" href="#/" aria-label="تصغير الجلسة، تستمر في الخلفية">${icon('down')}</a>
        ${v.crowd ? html`<span class="fv-crowd" id="crowd"></span>` : html`<span></span>`}
        <span class="fv-tr"><button class="fv-ib fv-qn" id="qn" aria-label="ملاحظة سريعة${nq ? ` (${nq})` : ''}" title="ملاحظة سريعة">${icon('note')}${nq ? html`<b class="n">${nq}</b>` : ''}</button><button class="fv-ib" id="turn" aria-pressed="${v.turn}" aria-label="${v.turn ? 'الجلسة بالطول' : 'الجلسة بالعرض'}" title="${v.turn ? 'بالطول' : 'بالعرض'}">${icon('turn')}</button><button class="fv-ib" id="calm" aria-pressed="${calm}" aria-label="${calm ? 'إظهار التفاصيل' : 'وضع الهدوء: المؤقت وحده'}">${icon(calm ? 'eye' : 'hide')}</button></span></header>
      <div class="fv-mid"><div class="fv-hd"><h1>${l.subject}</h1><p>${sub}</p></div>
        ${my ? '' : html`<div id="orb"></div>`}
        ${l.room ? html`<div class="fv-room" id="frm" aria-label="أصدقاء الغرفة"></div>` : ''}
        ${task ? html`<p class="fv-task">${icon('check', 'sm')}<span>${task}</span></p>` : ''}
        ${goal && !task ? html`<p class="fv-task">${icon('flag', 'sm')}<span>${goal}</span></p>` : ''}
        ${v.quote ? html`<p class="fv-q" id="q">${lineNow()}</p>` : ''}</div>
      ${my ? html`<div class="fv-art" id="art" aria-hidden="true"></div><div class="my-t" id="myt"></div>` : sc[0] === 'desk' ? html`<div class="fv-art" id="art" aria-hidden="true"></div>` : ''}
      <div class="acts fv-acts" id="acts"></div>
      ${native && f === 'deep' ? html`<section class="lk" id="lk" aria-live="polite"></section>` : ''}
      <nav class="fv-dock" aria-label="أدوات الجلسة"><button id="dk-t">${icon('list')}<span>المهام</span></button><button id="amb">${icon('sound')}<span>الأصوات</span></button>
        ${my ? '' : html`<button id="dk-s">${icon('image')}<span>المشهد</span></button>`}<button id="dk-v">${icon('sliders')}<span>العرض</span></button></nav></div>`);
    shape();
    if (v.turn) turnOn(true);
    roomStop?.(); roomStop = l.room ? roomRing($('#frm', root), l.room) : null;
    $('#qn', root).onclick = () => quickNote(l.sid, rerun);
    if (sc[0] === 'photo') photoUrl().then(u => { const i = $('#fvph', root); if (i && u) i.src = u; }).catch(() => {});
    stopScene = sc[0] === 'photo' ? null : playScene($('.fv-bg', root), sc[0], { tier: my?.tier ?? 0, seed: l.sid, vis: () => myV, done: () => myD, rest: () => S.live && sessionState(S.live).phase === 'break', prog: () => pct0, who: v.who, layout: geo,
      walking: () => { const s2 = S.live && sessionState(S.live); return !!s2 && !s2.paused && !s2.done && s2.phase === 'work'; } });
    $('#calm', root).onclick = () => { calm = !calm; running(); paint(); };
    $('#turn', root).onclick = () => { const on2 = !view().turn; keepView({ turn: on2 }); turnOn(on2); rerun(); };
    $('#amb', root).onclick = sounds;
    $('#dk-t', root).onclick = tasksSheet;
    $('#dk-s', root)?.addEventListener('click', sceneSheet);
    $('#dk-v', root).onclick = viewSheet;
    ambLabel(); paintCrowd();
    resting = null;
    if (native && f === 'deep' && !appNames) installedApps().then(a => { appNames = new Map(a.map(x => [x.pkg, x.label])); }).catch(() => {});
  }
  const rerun = () => { if (S.live) { running(); paint(); } };
  /** مهام اليوم أثناء الجلسة: اربط الجلسة بمهمة، واشطب خطواتها. */
  async function tasksSheet() {
    const d = sheet('مهام اليوم', html`<div class="stack fv-ts"><p class="mut sm">جارٍ التحميل…</p></div>`), box = $('.fv-ts', d);
    const q = await getDocs(query(collection(db, 'users', S.uid, 'tasks'), where('dayNum', '==', today()))).catch(() => ({ docs: [] }));
    let ts = q.docs.map(x => ({ id: x.id, ref: x.ref, ...x.data() })).filter(t => t.state !== 'done').sort((a, b) => (a.ord ?? 99) - (b.ord ?? 99));
    const draw2 = () => {
      const lk = last(), cur = lk.sid === S.live?.sid ? lk.task : '';
      put(box, ts.length ? html`<p class="mut sm">اربط الجلسة بمهمة، فتُشطب حين تحفظ الجلسة.</p>
        ${ts.map(t => html`<div class="fv-tk ${t.id === cur ? 'on' : ''}"><button class="fv-tl" data-l="${t.id}" aria-pressed="${t.id === cur}"><i>${icon('check', 'sm')}</i><span class="grow"><b>${t.text}</b>${t.subject ? html`<small>${t.subject === 'شخصية' ? 'مهمة شخصية' : t.subject}</small>` : ''}</span></button>
          ${t.sub?.length ? html`<div class="fv-st">${t.sub.map((x, k) => html`<button class="${x.d ? 'on' : ''}" data-sp="${t.id}" data-si="${k}" aria-pressed="${x.d}">${icon('check', 'sm')}<span>${x.t}</span></button>`)}</div>` : ''}</div>`)}`
        : html`<p class="mut">لا مهام مفتوحة اليوم. <a href="#/tasks">افتح دفتر اليوم</a></p>`);
      $$('[data-l]', box).forEach(b => { b.onclick = () => { const t = ts.find(x => x.id === b.dataset.l), on2 = cur !== t.id; keepLast({ sid: S.live?.sid, task: on2 ? t.id : '', taskText: on2 ? t.text : '' }); draw2(); rerun(); }; });
      $$('[data-sp]', box).forEach(b => { b.onclick = () => { const t = ts.find(x => x.id === b.dataset.sp), k = Number(b.dataset.si); t.sub = t.sub.map((x, i) => (i === k ? { ...x, d: !x.d } : x)); updateDoc(t.ref, { sub: t.sub }).catch(() => toast('تعذر الحفظ.', true)); draw2(); }; });
    };
    draw2();
  }
  function sceneSheet() {
    let all = false;
    const d = sheet('المشهد', html`<div class="fv-sc"></div>`);
    const draw2 = () => {
      const cur = view().scene;
      put($('.fv-sc', d), html`<div class="fv-scs">${few(SCENES, 3, x => x[0] === cur, all).map(([k, n, dsc]) => html`<button data-sc="${k}" aria-pressed="${k === cur}"><i class="sc-${k}"></i><b>${n}</b><small>${dsc}</small></button>`)}</div>
        ${!all && SCENES.length > 4 ? html`<button class="tk-plus" id="sca">الكل (${SCENES.length})</button>` : ''}${photoRow(view())}${whoRow(view())}`);
      $$('[data-sc]', d).forEach(b => { b.onclick = () => { keepView({ scene: b.dataset.sc }); draw2(); rerun(); }; });
      $$('[data-who]', d).forEach(b => { b.onclick = () => { keepView({ who: b.dataset.who }); draw2(); rerun(); }; });
      $('#sca', d)?.addEventListener('click', () => { all = true; draw2(); });
      wirePhoto(d, () => { draw2(); rerun(); });
    };
    draw2();
  }
  function viewSheet() {
    const d = sheet('العرض', html`<div class="stack fv-vw"></div>`);
    const draw2 = () => {
      const v = view(), l = S.live;
      put($('.fv-vw', d), html`<div class="mk-f"><span>حجم المؤقت</span><div class="seg tk-seg">${[['s', 'صغير'], ['m', 'متوسط'], ['l', 'كبير']].map(([k, n]) => html`<button data-z="${k}" aria-selected="${v.size === k}">${n}</button>`)}</div></div>
        <label class="tk-tg"><span class="grow"><b>الجلسة بالعرض</b><small>تدور الشاشة ويتبدل ترتيب كل شيء ليناسبها.</small></span><input type="checkbox" role="switch" id="tv" ${v.turn ? 'checked' : ''}></label>
        <label class="tk-tg"><span class="grow"><b>جملة تحفيزية</b><small>جملة قصيرة تحت المؤقت تتبدل كل دقيقتين.</small></span><input type="checkbox" role="switch" data-v="quote" ${v.quote ? 'checked' : ''}></label>
        <label class="tk-tg"><span class="grow"><b>من يدرسون الآن</b><small>عدد الطلاب في جلسات جارية الآن.</small></span><input type="checkbox" role="switch" data-v="crowd" ${v.crowd ? 'checked' : ''}></label>
        ${l ? html`<label class="tk-tg"><span class="grow"><b>جلستي ظاهرة للطلاب</b><small>تُحسب جلستك كاملة في الحالتين.</small></span><input type="checkbox" role="switch" id="pb" ${l.pub ? 'checked' : ''}></label>` : ''}
        <div class="row wrap">${native ? '' : html`<button class="btn s" id="pip">${icon('float', 'sm')}مؤقت عائم</button>`}<a class="btn s lnk-tube" href="#/tube">${icon('video', 'sm')}يوتيوب مدار</a><a class="btn s lnk-exam" href="#/exams">${icon('exam', 'sm')}الاختبارات</a></div>`);
      $$('[data-z]', d).forEach(b => { b.onclick = () => { keepView({ size: b.dataset.z }); draw2(); rerun(); }; });
      $$('[data-v]', d).forEach(c => { c.onchange = () => { keepView({ [c.dataset.v]: c.checked }); rerun(); }; });
      $('#tv', d).onchange = e => { keepView({ turn: e.target.checked }); turnOn(e.target.checked); d.close(); rerun(); };
      $('#pb', d)?.addEventListener('change', e => busy(null, () => setLivePublic(S.uid, e.target.checked)));
      $('#pip', d)?.addEventListener('click', () => { d.close(); floating(); });
      $$('a', d).forEach(a => { a.addEventListener('click', () => d.close()); });
    };
    draw2();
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

  // زر دائري بأيقونة، واسمه للقارئ الصوتي وعند الضغط المطول
  const rb = (k, ic, label, cls = '') => html`<button class="fv-rb ${cls}" data-${k} aria-label="${label}" title="${label}">${icon(ic)}</button>`;
  function paint() {
    const l = S.live, st = sessionState(l), open = l.mode === 'open';
    lastSt = st;
    if (st.void) return paintVoid(l, st);
    const inner = html`<span class="big n">${st.done ? hm(st.focus) : open ? mmss(st.focus) : mmss(st.left)}</span><span class="mut">${st.expired ? 'انتهت صلاحيتها' : st.done ? 'اكتملت المدة' : st.paused ? 'متوقف مؤقتاً' : st.phase === 'break' ? 'استراحة' : l.workMin ? html`الجولة ${st.round}، أنجزت ${hm(st.focus)} من ${hm(st.total)}` : open ? 'مؤقت مفتوح' : html`حتى الآن ${stars(starsFor(st.focus, l.focus))}`}</span>`;
    const pct = open ? (st.focus % 3600) / 3600 : st.phase === 'break' ? 1 - st.left / (l.breakMin * 60) : st.focus / st.total;
    pct0 = open ? pct : st.focus / st.total; // تقدم الجلسة كلها، ولو في الاستراحة
    const box = $('#orb', root);
    if (!box && !my) return;
    if (my) {
      myV = Math.min(MCAP[my.k], st.focus / my.M.tiers[my.tier][2]); myD = st.done;
      const t = $('#myt', root), k = `${mmss(st.focus)}${st.done}${st.paused}`;
      if (t && t.dataset.k !== k) { t.dataset.k = k; put(t, html`<span class="big n ltr">${mmss(st.focus)}</span><span class="mut">${st.done ? `${my.M.done}. احفظ جلستك` : st.paused ? 'متوقفة مؤقتاً' : 'درست حتى الآن'}</span>`); }
    } else put(box, orbit(pct, { size: ORB[view().size], cls: st.phase === 'break' ? 'rest' : '', inner }));
    const q = $('#q', root);
    if (q) { const t = st.phase === 'break' ? 'استراحة: قم عن مكانك، اشرب ماء، وأرح عينيك.' : lineNow(); if (q.textContent !== t) q.textContent = t; }
    $('#fv', root)?.classList.toggle('rest', st.phase === 'break');
    if (pip && !pip.closed) pip.document.body.firstChild.textContent = st.done ? 'اكتملت' : open || my ? mmss(st.focus) : mmss(st.left);
    locks(st);
    const key = `${st.expired}${st.done}${st.paused}${my && st.elapsed < 60}`;
    if (resting === key) return;
    resting = key;
    const a = $('#acts', root);
    put(a, st.expired ? html`<p class="mut">مر وقت طويل بعد نهايتها، فلا يمكن احتسابها. إغلاقها دون غرامة.</p><button class="btn pri big" data-c>إغلاق الجلسة</button>`
      : st.done ? html`<button class="btn pri big" data-f>${icon('check')}حفظ الجلسة</button>`
        : my ? (st.paused
          ? html`<span class="fv-rb ghost" aria-hidden="true"></span>${rb('p', 'play', 'استئناف الجلسة', 'main')}<span class="fv-rb ghost" aria-hidden="true"></span>`
          : html`${my.k === 'lock' ? html`<span class="fv-rb ghost" aria-hidden="true"></span>` : rb('p', 'pause', 'إيقاف مؤقت')}${rb('f', 'check', 'إنهاء الجلسة وحفظ ما درسته', 'main')}${st.elapsed < 60 ? rb('c', 'x', 'إلغاء الجلسة') : html`<span class="fv-rb ghost" aria-hidden="true"></span>`}`)
        : l.focus === 'normal' ? (st.paused
          ? html`<span class="fv-rb ghost" aria-hidden="true"></span>${rb('p', 'play', 'استئناف الجلسة', 'main')}${rb('c', 'x', 'إلغاء الجلسة')}`
          : html`${rb('p', 'pause', 'إيقاف مؤقت')}${rb('f', 'check', 'إنهاء الجلسة وحفظها', 'main')}${rb('c', 'x', 'إلغاء الجلسة')}`)
          : html`${rb('fs', 'lock', 'ملء الشاشة')}${rb('c', 'x', 'إلغاء الجلسة')}`);
    $('[data-p]', a)?.addEventListener('click', e => busy(e.currentTarget, () => setPaused(S.uid, S.live, !S.live.pausedAt)));
    $('[data-f]', a)?.addEventListener('click', async e => {
      const b = e.currentTarget, s2 = sessionState(S.live);
      // الزر صار أيقونة، فإنهاء الجلسة قبل اكتمالها يحتاج تأكيداً حتى لا تُنهى بلمسة خاطئة
      const keep = s2.focus >= 60 ? `تُحفظ ${hm(s2.focus)} درستها حتى الآن مع نجومها.` : 'لم تكمل دقيقة دراسة بعد.';
      if (!s2.done && s2.focus < 60) { toast('ادرس دقيقة على الأقل لتُحفظ الجلسة.', true); return; }
      if (!s2.done && !(await ask(my ? 'تتوقف هنا؟' : 'إنهاء الجلسة الآن؟', my ? `${EARLY[my.k]} ${keep}` : keep, 'إنهاء وحفظ'))) return;
      finish(b);
    });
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
    put(box, orbit(1 - st.left / wall, { size: ORB[view().size], cls: 'void', inner }));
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
    const b = $('#amb', root), a = soundName(ambientNow());
    if (!b) return;
    put(b, html`${icon('sound')}<span>${a || 'الأصوات'}</span>`);
    b.classList.toggle('on', !!a);
  }
  function sounds() {
    const d = sheet('صوت التركيز', html`<div class="stack snd-sh"></div>`), box = $('.snd-sh', d);
    const paint2 = () => {
      const v = setting('ambVol') ?? 60;
      put(box, html`<p class="mut sm">تعمل دون إنترنت، وتتوقف مؤقتاً حين توقف الجلسة، وتنتهي معها.</p>
      <div class="amb-list"><button class="opt" data-a="" aria-pressed="${!ambientNow()}"><b>دون صوت</b></button>${AMBIENT.map(a => (canPlay(a.id)
        ? html`<button class="opt" data-a="${a.id}" aria-pressed="${ambientNow() === a.id}"><b>${a.name}</b><small>${a.desc}</small></button>`
        : html`<a class="opt lock" href="#/shop/tool"><b>${icon('lock', 'sm')}${a.name}</b><small>${stars(ITEM[a.id].price)} من المتجر</small></a>`))}</div>
      <div class="snd-box"></div>
      <label class="stack"><span>مستوى الصوت</span><input type="range" min="5" max="100" step="5" value="${v}" id="av" style="--p:${v}%"></label>
      <div class="row end"><button class="btn pri" data-close>تم</button></div>`);
      $$('[data-a]', box).forEach(b => {
        b.onclick = () => {
          if (b.dataset.a) { if (!playAmbient(b.dataset.a)) toast('تعذر تشغيل الصوت على هذا الجهاز.', true); } else stopAmbient();
          paint2(); ambLabel();
        };
      });
      soundLib($('.snd-box', box), ambientNow(), id => { if (id && !playAmbient(id)) toast('تعذر تشغيل الصوت على هذا الجهاز.', true); paint2(); ambLabel(); });
      const r = $('#av', box);
      r.oninput = () => { r.style.setProperty('--p', r.value + '%'); ambientVolume(+r.value); };
      r.onchange = () => saveSetting({ ambVol: +r.value });
    };
    paint2();
  }

  async function finish(btn) {
    const lk = last(), mine = lk.sid === S.live?.sid, m2 = mystOf(S.live), fin = m2 && sessionState(S.live).done, note = mine ? [m2 ? m2.M.name : '', kindName(lk.kind), lk.taskText].filter(Boolean).join(' · ') : '';
    const qn = mine ? notesOf(lk.sid) : [];
    const r = await busy(btn, () => finishSession(S.uid, note, { goal: mine ? lk.goal : '', qn }));
    if (!r) return;
    dropNotes(); syncWidget(true);
    exitFs();
    const open = (await getDocs(query(collection(db, 'users', S.uid, 'tasks'), where('dayNum', '==', today()))).catch(() => ({ docs: [] }))).docs.filter(d => d.data().state !== 'done');
    // المهمة المربوطة بالجلسة تُشطب وحدها، ويستطيع الطالب إرجاعها من النافذة
    const linked = mine && lk.task ? open.find(x => x.id === lk.task) : null;
    // الوقت الفعلي للمهمة المربوطة يُجمع من جلساتها، ويُقارن بما توقعه الطالب
    const took = linked ? Math.min(86400, (linked.data().took || 0) + r.sec) : 0;
    if (linked) updateDoc(linked.ref, { state: 'done', took }).catch(() => {});
    const extra = { goal: r.goal, notes: qn, short: mine && lk.short, task: linked ? { ...linked.data(), took } : null };
    keepLast({ task: '', taskText: '', sid: '', goal: '', short: false });
    const d = sheet('حُفظت الجلسة', html`<div class="stack"><div class="stats"><div class="stat"><b class="n">${hm(r.sec)}</b><span>${r.subject}</span></div><div class="stat"><b class="n gold">+${r.stars + r.bonus + r.mb}</b><span>نجوم${r.bonus ? `، منها ${r.bonus} لأول جلسة اليوم` : ''}</span></div><div class="stat"><b class="n">${r.streak}</b><span>أيام متتالية</span></div></div>
      ${open.length ? html`<div><h3>هل أنجزت مهمة في هذه الجلسة؟</h3>${open.map(t => html`<label class="chk"><input type="checkbox" data-t="${t.id}" ${t === linked ? 'checked' : ''}><span>${t.data().text}${t === linked ? ' (شُطبت لأنها مربوطة بالجلسة)' : ''}</span></label>`)}</div>` : ''}
      ${fin ? html`<p class="my-fin">${icon('check', 'sm')}${m2.M.done} بعد ${hm(r.sec)} من الدراسة.</p>` : m2 ? html`<p class="mut sm">أنهيتها قبل أن ${m2.k === 'candle' ? 'تنطفئ الشمعة' : m2.k === 'seed' ? 'تُزهر البذرة' : m2.k === 'cloud' ? 'تمطر الغيمة' : m2.k === 'rocket' ? 'يصل الصاروخ' : 'يُفتح القفل، فأُغلق من جديد'}.</p>` : ''}
      ${goalLine(r.sec)}
      ${savedParts(r, extra)}
      <p class="mut sm">أُضيفت الساعات إلى إحصائياتك وتحدياتك ومزرعتك والمدار.</p>
      ${featureOn('people') ? html`<button class="btn block" id="story">${icon('image', 'sm')}شارك إنجازك كقصة</button>` : ''}
      <div class="row end"><button class="btn" id="sh">${icon('share', 'sm')}مشاركة</button><button class="btn" id="again">${icon('play', 'sm')}جلسة أخرى</button><button class="btn pri" data-close>تم</button></div></div>`);
    $('#again', d).onclick = () => d.close();
    wireSaved(d, r, extra);
    // قالب «إنجازي» في محرر القصة بأرقام اليوم: الساعات، نسبة الهدف، الأيام المتتالية
    $('#story', d)?.addEventListener('click', () => { d.close(); sessionStorage.setItem('cmStoryTpl', '1'); location.hash = '#/people'; });
    $$('[data-t]', d).forEach(c => { c.onchange = () => updateDoc(open.find(x => x.id === c.dataset.t).ref, { state: c.checked ? 'done' : 'todo' }); });
    $('#sh', d).onclick = () => share(`أنهيت ${hm(r.sec)} في ${r.subject}، وأنا مستمر منذ ${count(r.streak, DAY)}.`);
  }
  /** تقدم هدف اليوم بعد الجلسة. */
  const goalLine = sec => {
    const p = S.me, d = today(), goal = setting('goalMin') * 60, tot = Math.max(sec, p?.dayNum === d ? p.daySec : 0), left = goal - tot;
    return html`<div class="fin-goal"><div class="row sb"><span>هدف اليوم</span><b class="n">${hm(tot)} من ${hm(goal)}</b></div>${bar(Math.min(1, tot / goal))}<small class="mut">${left > 0 ? `بقي ${hm(left)} لتكمل هدفك.` : 'أكملت هدف اليوم. أحسنت!'}</small></div>`;
  };
  const exitFs = () => { document.body.classList.remove('lockfs', 'fvon'); if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); pip?.close?.(); };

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

/** تجهيز الجلسة في شاشة واحدة: معاينة المدة ووقت الانتهاء، ثم صفوف مختصرة لكل اختيار. */
function setup(root) {
  document.body.classList.remove('lockfs', 'fvon');
  if (document.body.classList.contains('fvland')) turnOn(false);
  const lk = last();
  // اختيارات محفوظة من إصدار سابق (نصف ساعة، مدة مخصصة، تركيز خفيف) ترجع إلى الافتراضي
  const o = { subject: lk.subject || SUBJECTS[0], plan: DUR.some(d => d[0] === lk.plan) ? lk.plan : 3600, cyc: lk.cyc || '50/10', focus: FOCUS[lk.focus] ? lk.focus : 'normal', mode: lk.mode === 'myst' ? 'myst' : 'timer', myst: MYST[lk.myst] ? lk.myst : 'candle', tier: [0, 1, 2].includes(lk.tier) ? lk.tier : 1,
    kind: KINDS.some(k => k[0] === lk.kind) ? lk.kind : '', task: lk.pend || !lk.sid ? lk.task || '' : '', taskText: lk.pend || !lk.sid ? lk.taskText || '' : '', amb: lk.amb || '', goal: '' };
  const rt = ROUTE; ROUTE = [];
  if (rt.length) history.replaceState(null, '', '#/timer');
  if (rt[0] === 'subj' && rt[1]) { o.subject = rt[1].slice(0, 40); if (o.mode === 'myst') o.mode = 'timer'; }
  const own = setting('subjects') || [];
  let tasks = [];
  getDocs(query(collection(db, 'users', S.uid, 'tasks'), where('dayNum', '==', today()))).then(q => {
    tasks = q.docs.map(x => ({ id: x.id, ...x.data() })).filter(t => t.state !== 'done').sort((a, b) => (a.ord ?? 99) - (b.ord ?? 99));
    if (o.task && !tasks.some(t => t.id === o.task)) { o.task = ''; o.taskText = ''; }
    draw();
  }).catch(() => {});
  // المدة المختارة تشمل الاستراحات: ساعتان بنظام 50/10 جولتان، فيهما 100 دقيقة دراسة صافية و20 دقيقة استراحة لا تُحسب
  const cycle = () => { const [w, r] = o.cyc.split('/').map(Number); return w && r && w * 60 < o.plan ? [w, r] : [0, 0]; };
  const net = () => netOf(o.plan, ...cycle());
  const plain = () => {
    const [w, r] = cycle(), n = net(), k = Math.ceil(n / (w * 60 || n)), b = o.plan - n;
    const cw = Number(o.cyc.split('/')[0]) || 0;
    if (!w && cw) return `${hm(n)} متواصلة، لأن جولة التركيز (${cw}د) أطول من المدة`;
    return w ? `${rounds(k)}: ${hm(n)} دراسة صافية و${hm(b)} استراحة` : `${hm(n)} دراسة صافية دون استراحة`;
  };
  const DSHORT = { 3600: '1س', 7200: '2س', 10800: '3س', 14400: '4س', 18000: '5س' };
  const custom = () => !CYC.some(c => c[0] === o.cyc);
  let thumbs = [];
  const draw = () => {
    thumbs.forEach(f => f()); thumbs = [];
    const myT = o.mode === 'myst', M = MYST[o.myst], tr = M.tiers[o.tier];
    const openT = o.mode === 'open', fixed = openT || myT, amb = soundName(o.amb), sc = myT ? [o.myst, M.name] : view().scene === 'photo' ? ['photo', 'صورتي'] : sceneOf(view().scene);
    const rc = myRoomCode(), canRoom = o.mode === 'timer' && o.focus === 'normal' && featureOn('people');
    const [cw, cr] = cycle();
    // ملخص الجلسة في سطر واحد: المدة، ووقت الانتهاء، وشريط الجولات والاستراحات. وفي «ادرس حتى…» مشهدها ومداها
    put(root, html`<div class="ss">${myT ? html`<div class="ss-sum my"><canvas class="ss-myc" aria-hidden="true"></canvas><div class="ss-sum-t"><b>${M.title}</b><span>${tr[0]}: تنتهي في لحظة لا تعرفها بين ${span(tr[1], tr[2])}، والوقت يعد صعوداً. متى توقفت يُحفظ ما درسته.</span></div></div>`
      : html`<div class="ss-sum">${orbit(openT ? 0 : net() / 18000, { size: 92, inner: html`<span class="big n">${openT ? '∞' : DSHORT[o.plan]}</span>` })}
        <div class="ss-sum-t"><b>${openT ? 'مؤقت مفتوح' : html`تنتهي <bdi class="n">${clockAt(clock.now() + o.plan * 1000)}</bdi>`}</b><span>${openT ? 'يعد صعوداً حتى تنهيه، وأقصى ما يُحتسب 6 ساعات.' : plain()}</span>${openT ? '' : strip(o.plan, cw, cr)}</div></div>`}
      <div class="ss-card">
        <button class="ss-row" id="subj"><span>المادة</span><b>${o.subject}${o.kind ? html`<i> · ${kindName(o.kind)}</i>` : ''}</b>${icon('go', 'sm')}</button>
        ${tasks.length ? html`<button class="ss-row" id="tsk"><span>المهمة</span><b class="${o.task ? '' : 'mut'}">${o.taskText || 'دون ربط بمهمة'}</b>${icon('go', 'sm')}</button>` : ''}
        <div class="ss-row"><span>المدة</span><div class="ss-seg">${DUR.map(([v, t]) => html`<button data-d="${v}" aria-pressed="${!fixed && v === o.plan}" aria-label="${t}">${DSHORT[v]}</button>`)}<button id="op" aria-pressed="${openT}" aria-label="مؤقت مفتوح${owns('open_timer') ? '' : ' من المتجر'}">${owns('open_timer') ? '∞' : html`${icon('lock', 'sm')}∞`}</button></div></div>
        <button class="ss-row ss-my" id="my" aria-pressed="${myT}"><span>ادرس حتى</span><b>${myT ? html`${M.name}<i> · ${tr[0]}</i>` : html`<i>شمعة، بذرة، غيمة، رحلة، قفل</i>`}</b>${icon('go', 'sm')}</button>
        ${fixed ? '' : html`<div class="ss-row"><span>الإيقاع</span><div class="ss-seg">${[['50/10', '50/10'], ['25/5', '25/5'], ['0/0', 'متواصل']].map(([v, t]) => html`<button data-y="${v}" aria-pressed="${v === o.cyc}">${t}</button>`)}<button data-y="custom" aria-pressed="${custom()}">${custom() ? o.cyc : 'مخصص'}</button></div></div>
        <div class="ss-row"><span>النمط</span><div class="ss-seg">${Object.entries(FOCUS).map(([k, f]) => html`<button data-f="${k}" aria-pressed="${k === o.focus}">${f.name}</button>`)}</div></div>`}
        <button class="ss-row" id="mood"><span>الأجواء</span><b>${amb || 'دون صوت'} · مشهد ${sc[1]}</b>${icon('go', 'sm')}</button>
      </div>
      ${!fixed && o.focus !== 'normal' ? html`<p class="note sm ss-note" id="gd">${FOCUS[o.focus].desc}</p>` : ''}
      ${studyPrefs().goal ? html`<label class="ss-goal">${icon('flag', 'sm')}<input id="goal" maxlength="120" placeholder="ماذا ستنجز في هذه الجلسة؟ (اختياري)" value="${o.goal}" autocomplete="off"></label>` : ''}
      <button class="btn pri big block" id="start">${icon('play')}${myT ? M.go : `ابدأ ${openT ? 'المؤقت المفتوح' : hm(o.plan)}`}</button>
      ${rc ? html`<button class="ss-room on" id="room">${icon('users', 'sm')}<span class="grow">أنت في غرفة <b class="n ltr">${rc}</b>، وتبدأ جلستك حين يبدأ صاحبها</span>${icon('go', 'sm')}</button>`
        : canRoom ? html`<button class="ss-room" id="room">${icon('users', 'sm')}<span class="grow">ادرس مع أصدقائك في غرفة (2 إلى 4)</span>${icon('go', 'sm')}</button>` : ''}</div>`);
    const mc = $('.ss-myc', root);
    if (mc) thumbs.push(playScene(mc, o.myst, { tier: o.tier, vis: () => .55, seed: 'preview' }));
    $('#my', root).onclick = mystSheet;
    $$('[data-d]', root).forEach(b => { b.onclick = () => { o.plan = Number(b.dataset.d); o.mode = 'timer'; draw(); }; });
    // التركيز العميق في تطبيق أندرويد لا يُختار حتى تكتمل صلاحيات الحجب، فتُفتح شاشة التجهيز
    $$('[data-f]', root).forEach(b => { b.onclick = async () => {
      if (b.dataset.f === 'deep' && native && !(await ensureFocusReady('اختر التركيز العميق'))) return;
      o.focus = b.dataset.f; draw();
    }; });
    root.__stop = () => { thumbs.forEach(f => f()); thumbs = []; };
    // التركيز العميق يحجب التطبيقات المختارة في أندرويد إن فُعّلت خدمة الحجب
    if (native && $('#gd', root) && o.focus === 'deep') focusState().then(st => { const g = $('#gd', root); if (!g) return; put(g, st.ready ? html`${FOCUS.deep.desc} ${icon('check', 'sm')} تُحجب تطبيقاتك المختارة. <a href="#/block">القائمة</a>` : html`${FOCUS.deep.desc} <b>الحجب غير جاهز.</b> <button class="lnk" id="gd-fix">أكمل الإعدادات</button>`); $('#gd-fix', root)?.addEventListener('click', () => ensureFocusReady('تم').then(draw)); });
    $$('[data-y]', root).forEach(b => { b.onclick = () => { if (b.dataset.y === 'custom') rhythmSheet(); else { o.cyc = b.dataset.y; draw(); } }; });
    $('#subj', root).onclick = subjSheet;
    $('#tsk', root)?.addEventListener('click', taskSheet);
    $('#mood', root).onclick = moodSheet;
    $('#op', root).onclick = () => { if (owns('open_timer')) { o.mode = 'open'; draw(); } else location.hash = '#/shop/tool'; };
    $('#start', root).onclick = start;
    $('#goal', root)?.addEventListener('input', e => { o.goal = e.target.value; });
    $('#room', root)?.addEventListener('click', () => roomSheet(roomOpts(), draw));
  };
  const roomOpts = () => { const [w, r] = cycle(); return { subject: o.subject, planSec: net(), workMin: w, breakMin: r }; };
  // جلسة قصيرة للعائد بعد انقطاع: 25 دقيقة ثم استراحة 5 دقائق ورسالة «هل رجعت لمود الدراسة؟»
  const shortSheet = () => {
    const d = sheet('جلسة قصيرة', html`<div class="stack"><p class="lead">25 دقيقة دراسة ثم 5 دقائق راحة. بداية خفيفة للعودة.</p>
      <div class="row end"><button class="btn" data-close>لاحقاً</button><button class="btn pri" id="sgo">${icon('play', 'sm')}ابدأ ${o.subject}</button></div></div>`);
    $('#sgo', d).onclick = async e => {
      localStorage.setItem('lastSession', JSON.stringify({ ...o, mode: 'timer', goal: '', pend: true, sid: '', short: true }));
      askNotify();
      if (await busy(e.currentTarget, () => startNow({ subject: o.subject, mode: 'timer', focus: 'normal', planSec: 1500, wallSec: 1500, workMin: 0, breakMin: 0, ...liveVis() }))) d.close();
    };
  };
  /** «ادرس حتى…»: خمس جلسات تنتهي في لحظة لا يعرفها الطالب، لكل واحدة مشهد ثابت. */
  const mystSheet = () => {
    let stops = [];
    const d = sheet('ادرس حتى…', html`<div class="stack my-sh"></div>`);
    d.addEventListener('close', () => stops.forEach(f => f()));
    const draw2 = () => {
      stops.forEach(f => f()); stops = [];
      const M = MYST[o.myst];
      put($('.my-sh', d), html`<p class="mut sm">تختار المدى، والتطبيق يختار لحظة النهاية دون أن يخبرك. يعد الوقت صعوداً، ومتى توقفت يُحفظ لك ما درسته.</p>
        <div class="my-grid">${Object.entries(MYST).map(([k, m]) => html`<button type="button" data-my="${k}" aria-pressed="${o.mode === 'myst' && k === o.myst}"><canvas data-c="${k}" aria-hidden="true"></canvas><b>${m.name}</b><small>${m.title}</small></button>`)}</div>
        <div class="my-tiers">${M.tiers.map(([n, a, b], i) => html`<button type="button" data-t="${i}" aria-pressed="${o.tier === i}"><b>${n}</b><small>${span(a, b)}</small></button>`)}</div>
        <p class="note sm">${M.desc}</p>
        <div class="row sb">${o.mode === 'myst' ? html`<button type="button" class="lnk sm" id="my-off">جلسة عادية بمدة معروفة</button>` : html`<span></span>`}<button type="button" class="btn pri" id="my-ok">${o.mode === 'myst' ? 'تم' : `اختر ${M.name}`}</button></div>`);
      $$('canvas[data-c]', d).forEach(cv => stops.push(playScene(cv, cv.dataset.c, { tier: 1, vis: () => .62, seed: 'thumb', frozen: true })));
      $$('[data-my]', d).forEach(b => { b.onclick = () => { Object.assign(o, { mode: 'myst', myst: b.dataset.my }); draw2(); draw(); }; });
      $$('[data-t]', d).forEach(b => { b.onclick = () => { Object.assign(o, { mode: 'myst', tier: Number(b.dataset.t) }); draw2(); draw(); }; });
      $('#my-ok', d).onclick = () => { o.mode = 'myst'; d.close(); draw(); };
      $('#my-off', d)?.addEventListener('click', () => { o.mode = 'timer'; d.close(); draw(); });
    };
    draw2();
  };
  /** الإيقاع المخصص: دقائق التركيز والاستراحة بأزرار زائد وناقص، ومعاينة حية للجولات على مدة الجلسة. */
  const rhythmSheet = () => {
    let [w, r] = custom() ? o.cyc.split('/').map(Number) : [setting('work') || 40, setting('rest') || 10];
    w = Math.min(120, Math.max(10, w || 40)); r = Math.min(30, Math.max(5, r || 10));
    // إن كانت جولة التركيز أطول من المدة المختارة تُرفع المدة إلى أقرب مدة تتسع لها
    const fit = () => (o.mode === 'timer' && o.plan > w * 60 ? o.plan : (DUR.find(x => x[0] > w * 60)?.[0] || 18000));
    const d = sheet('إيقاع مخصص', html`<div class="stack rh"></div>`);
    const step = (k, v, unit) => html`<div class="rh-step"><button type="button" data-s="${k}-" aria-label="أقل">${icon('minus')}</button><b class="n">${v}<small>${unit}</small></b><button type="button" data-s="${k}+" aria-label="أكثر">${icon('plus')}</button></div>`;
    const draw2 = () => {
      const plan = fit(), n = netOf(plan, w, r), k = Math.ceil(n / (w * 60));
      put($('.rh', d), html`<div class="rh-grid"><div class="rh-c"><span>${icon('book', 'sm')}التركيز</span>${step('w', w, 'د')}</div><div class="rh-c r"><span>${icon('clock', 'sm')}الاستراحة</span>${step('r', r, 'د')}</div></div>
        <div class="rh-pre">${[[30, 5], [45, 15], [90, 15]].map(([a, b]) => html`<button type="button" class="chip" data-pr="${a}/${b}" aria-pressed="${a === w && b === r}">${a}/${b}</button>`)}</div>
        <div class="rh-prev">${strip(plan, w, r)}<p>${hm(plan)} = ${rounds(k)}، فيها ${hm(n)} دراسة صافية و${hm(plan - n)} استراحة${plan !== o.plan || o.mode !== 'timer' ? html`<br><b>تصير مدة الجلسة ${hm(plan)} لتتسع للإيقاع.</b>` : ''}</p></div>
        <button class="btn pri block" id="rh-ok">تطبيق ${w}/${r}</button>`);
      $$('[data-s]', d).forEach(b => {
        b.onclick = () => {
          const [key, dir] = [b.dataset.s[0], b.dataset.s.endsWith('+') ? 1 : -1];
          if (key === 'w') w = Math.min(120, Math.max(10, w + dir * 5)); else r = Math.min(30, Math.max(5, r + dir * 5));
          draw2();
        };
      });
      $$('[data-pr]', d).forEach(b => { b.onclick = () => { [w, r] = b.dataset.pr.split('/').map(Number); draw2(); }; });
      $('#rh-ok', d).onclick = () => {
        Object.assign(o, { plan: fit(), mode: 'timer', cyc: `${w}/${r}` });
        saveSetting({ work: w, rest: r }).catch(() => {});
        d.close(); draw();
      };
    };
    draw2();
  };
  /** المادة ونوع الدراسة: ثلاثة ظاهرة مع «الكل»، ومادة جديدة. */
  const subjSheet = () => {
    let allS = false, allK = false;
    const d = sheet('ماذا ستدرس؟', html`<div class="stack ss-sh"></div>`);
    const draw2 = () => {
      const subs = [...new Set([o.subject, ...own, ...SUBJECTS])];
      put($('.ss-sh', d), html`<div class="tk-grp"><span class="tk-lb">المادة</span><div class="chips tk-ch">${few(subs, 3, x => x === o.subject, allS).map(x => html`<button class="chip" data-s="${x}" aria-pressed="${x === o.subject}">${x}</button>`)}
          ${!allS && subs.length > 4 ? html`<button class="tk-all" id="as">الكل (${subs.length})</button>` : html`<button class="tk-all" id="adds">${icon('plus', 'sm')}مادة جديدة</button>`}</div></div>
        <div class="tk-grp"><span class="tk-lb">نوع الدراسة <i>(اختياري)</i></span><div class="chips tk-ch">${few(KINDS, 3, k => k[0] === o.kind, allK).map(([k, n]) => html`<button class="chip" data-k="${k}" aria-pressed="${k === o.kind}">${n}</button>`)}${!allK ? html`<button class="tk-all" id="ak">الكل (${KINDS.length})</button>` : ''}</div></div>
        <button class="btn pri block" data-close>تم</button>`);
      $$('[data-s]', d).forEach(b => { b.onclick = () => { o.subject = b.dataset.s; draw2(); draw(); }; });
      $$('[data-k]', d).forEach(b => { b.onclick = () => { o.kind = o.kind === b.dataset.k ? '' : b.dataset.k; draw2(); draw(); }; });
      $('#as', d)?.addEventListener('click', () => { allS = true; draw2(); });
      $('#ak', d)?.addEventListener('click', () => { allK = true; draw2(); });
      $('#adds', d)?.addEventListener('click', () => { d.close(); form('مادة جديدة', [{ k: 's', label: 'اسم المادة', min: 2, max: 40 }], 'إضافة', async v => { await saveSetting({ subjects: [...new Set([v.s, ...own])].slice(0, 20) }); own.unshift(v.s); o.subject = v.s; draw(); }); });
    };
    draw2();
  };
  /** ربط الجلسة بمهمة من دفتر اليوم: تأخذ مادتها ونوعها ومدتها، وتُشطب عند الحفظ. */
  const taskSheet = () => {
    const d = sheet('اربط الجلسة بمهمة', html`<div class="stack ss-sh"><p class="mut sm">تأخذ الجلسة مادة المهمة ومدتها، وتُشطب المهمة حين تحفظ الجلسة.</p>
      <button class="opt" data-t="" aria-pressed="${!o.task}"><b>دون ربط بمهمة</b></button>
      ${tasks.map(t => html`<button class="opt" data-t="${t.id}" aria-pressed="${t.id === o.task}"><b>${t.text}</b>${t.subject ? html`<small>${t.subject === 'شخصية' ? 'مهمة شخصية' : t.subject}</small>` : ''}</button>`)}</div>`);
    $$('[data-t]', d).forEach(b => {
      b.onclick = () => {
        const t = tasks.find(x => x.id === b.dataset.t);
        Object.assign(o, t ? { task: t.id, taskText: t.text } : { task: '', taskText: '' });
        if (t?.subject && t.subject !== 'شخصية') o.subject = t.subject;
        if (t?.kind) o.kind = t.kind;
        if (DUR.some(x => x[0] === t?.plan)) { o.plan = t.plan; o.mode = 'timer'; }
        if (t?.cyc) o.cyc = t.cyc;
        d.close(); draw();
      };
    });
  };
  /** الأجواء: صوت التركيز ومشهد وضع التركيز. */
  const moodSheet = () => {
    let allA = false, allC = false;
    const d = sheet('الأجواء', html`<div class="stack ss-sh"></div>`);
    const draw2 = () => {
      const sounds2 = [['', 'دون صوت'], ...AMBIENT.map(a => [a.id, a.name])], cur = view().scene, mine2 = isMine(o.amb);
      put($('.ss-sh', d), html`<div class="tk-grp"><span class="tk-lb">الصوت</span><div class="chips tk-ch">${few(sounds2, 3, x => x[0] === o.amb, allA).map(([k, n]) => (!k || canPlay(k)
          ? html`<button class="chip" data-a="${k}" aria-pressed="${k === o.amb}">${n}</button>`
          : html`<a class="chip" href="#/shop/tool">${icon('lock', 'sm')}${n}</a>`))}${!allA && sounds2.length > 4 ? html`<button class="tk-all" id="aa">الكل (${sounds2.length})</button>` : ''}</div><div class="snd-box" id="mlib"></div></div>
        ${o.mode === 'myst' ? html`<p class="mut sm">مشهد ${MYST[o.myst].name} ثابت في هذه الجلسة.</p>` : html`<div class="tk-grp"><span class="tk-lb">المشهد أثناء الجلسة</span><div class="fv-scs">${few(SCENES, 3, x => x[0] === cur, allC).map(([k, n]) => html`<button data-sc="${k}" aria-pressed="${k === cur}"><i class="sc-${k}"></i><b>${n}</b></button>`)}</div>
          ${!allC && SCENES.length > 4 ? html`<button class="tk-plus" id="ac">الكل (${SCENES.length})</button>` : ''}</div>${whoRow(view())}`}
        <button class="btn pri block" data-close>تم</button>`);
      $$('[data-a]', d).forEach(b => { b.onclick = () => { o.amb = b.dataset.a; draw2(); draw(); }; });
      $$('[data-who]', d).forEach(b => { b.onclick = () => { keepView({ who: b.dataset.who }); draw2(); }; });
      soundLib($('#mlib', d), o.amb, id => { if (id) o.amb = id; else if (isMine(o.amb) && !mySounds().some(x => x.id === o.amb)) o.amb = ''; draw2(); draw(); });
      $$('[data-sc]', d).forEach(b => { b.onclick = () => { keepView({ scene: b.dataset.sc }); draw2(); draw(); }; });
      $('#aa', d)?.addEventListener('click', () => { allA = true; draw2(); });
      $('#ac', d)?.addEventListener('click', () => { allC = true; draw2(); });
    };
    draw2();
  };
  const start = async e => {
    const btn = e.currentTarget;
    const go = await askBotChallenge('جلسة جديدة', { session: true });
    if (go === 'stay') return;
    if (go === 'both') { // جلسة عادية تنتهي مع تحدي تيليغرام، فتُحسب الساعات والنقطة معاً
      const plan = Math.min(14400, Math.max(300, Math.floor((myBotChallenge()?.endAtUnix || 0) - clock.now() / 1000)));
      busy(btn, () => startNow({ subject: o.subject, mode: 'timer', focus: 'normal', planSec: plan, ...liveVis() }));
      return;
    }
    if (o.mode === 'myst') { // اللحظة تُختار عشوائياً ضمن المدى، ولا تظهر للطالب
      const [, lo, hi] = MYST[o.myst].tiers[o.tier], plan = Math.round((lo + Math.random() * (hi - lo)) / 60) * 60;
      localStorage.setItem('lastSession', JSON.stringify({ ...o, goal: o.goal.trim(), pend: true, sid: '', short: false }));
      askNotify();
      const ok = await busy(btn, () => startNow({ subject: o.subject, mode: 'timer', focus: 'normal', planSec: plan, wallSec: plan, workMin: 0, breakMin: 0, myst: true, ...liveVis() }));
      if (ok && o.amb && !ambientNow()) playAmbient(o.amb);
      return;
    }
    if (o.mode === 'timer' && o.focus === 'deep' && native && !(await ensureFocusReady(`ابدأ ${hm(o.plan)}`))) return;
    if (o.mode === 'timer' && o.focus !== 'normal' && !(await ask(FOCUS[o.focus].name, `${FOCUS[o.focus].desc} لا يمكن إنهاء الجلسة قبل أن تكمل ${hm(net())} دراسة صافية.`, 'أوافق وأبدأ'))) return;
    localStorage.setItem('lastSession', JSON.stringify({ ...o, goal: o.goal.trim(), pend: true, sid: '', short: false }));
    askNotify();
    if (o.mode === 'timer' && o.focus !== 'normal') document.documentElement.requestFullscreen?.().catch(() => {});
    const [cw, cr] = o.mode === 'open' ? [0, 0] : cycle();
    const ok = await busy(btn, () => startNow({ subject: o.subject, mode: o.mode, focus: o.focus, planSec: o.mode === 'open' ? o.plan : net(), wallSec: o.plan, workMin: cw, breakMin: cr, ...liveVis() }));
    if (ok && o.amb && !ambientNow()) playAmbient(o.amb);
  };
  draw();
  if (rt[0] === 'short') shortSheet();
  if (rt[0] === 'room' && rt[1]) joinRoom(rt[1]).then(() => { draw(); roomSheet(roomOpts(), draw); }).catch(e => toast(e.message, true));
}

/** مشهد «صورتي»: صورة من الهاتف مع تعتيم، وتبقى على الجهاز */
function photoRow(v) {
  const on = v.scene === 'photo', pct = Math.round(v.dim * 100);
  return html`<div class="fv-myph"><button class="fv-phb" id="phb" aria-pressed="${on}"><i class="sc-photo" id="phi"></i><span class="grow"><b>صورتي</b><small>صورة من هاتفك، تبقى على جهازك</small></span></button>
    ${on ? html`<label class="stack"><span>تعتيم الصورة</span><input type="range" min="0" max="80" step="5" value="${pct}" id="phm" style="--p:${pct / .8}%"></label>
      <div class="row"><button class="btn s" id="phc">تغيير الصورة</button><button class="btn s ghost" id="phd">حذف الصورة</button></div>` : ''}
    <input type="file" accept="image/*" id="phf" hidden></div>`;
}
function wirePhoto(d, redo) {
  const f = $('#phf', d), pick = () => f.click();
  photoUrl().then(u => { const i = $('#phi', d); if (i && u) i.style.backgroundImage = `url("${u}")`; }).catch(() => {});
  f.onchange = async () => {
    const x = f.files?.[0];
    if (!x) return;
    try { await setPhoto(x); keepView({ scene: 'photo' }); redo(); } catch (e) { toast(e.message || 'تعذر حفظ الصورة.', true); }
  };
  $('#phb', d).onclick = async () => { if (await photoUrl()) { keepView({ scene: 'photo' }); redo(); } else pick(); };
  $('#phc', d)?.addEventListener('click', pick);
  $('#phd', d)?.addEventListener('click', async () => { await dropPhoto(); keepView({ scene: 'orbit' }); redo(); });
  const m = $('#phm', d);
  if (m) {
    m.oninput = () => { m.style.setProperty('--p', `${m.value / .8}%`); document.querySelector('.fv-ph')?.style.setProperty('--dim', m.value / 100); };
    m.onchange = () => keepView({ dim: m.value / 100 });
  }
}
