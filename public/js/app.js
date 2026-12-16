import { auth, authApi as A } from './fb.js';
import { APP } from './config.js';
import { S, attach, detach, on, emit, setting } from './store.js';
import { ensureAccount, sessionState, clock, joinChallenge, answerChallenge, R } from './ops.js';
import { $, $$, html, put, icon, toast, mmss, busy, errText, orbit, empty, track } from './ui.js';
import { ITEM } from './econ.js';
import { LOOK, lookOf } from './looks.js';
import { FEATURES, blocked, featureOn, featureSoon, SOON } from './features.js';
import { HELP, helpBtn } from './help.js';
import { playAlarm, stopAlarm, unlockAudio, initPush, notifyLocal, planSession, clearAlerts } from './notify.js';
import { native, paintBars, wire } from './native.js';
import { syncGuard, openAt, watchGuard } from './focus.js';
import { watchLabels } from './labels.js';
import { watchPhotos } from './photo.js';
import { HUBS, TABS } from './hubs.js';
import { avatar, name, handleTag } from './parts.js';

// المسار ← [الوحدة، العنوان، التبويب]
const ROUTES = {
  '': ['home', 'الدراسة', 'home'], timer: ['timer', 'جلسة الدراسة', 'home'], live: ['live', 'يدرسون الآن', 'home'],
  tasks: ['tasks', 'مهام اليوم', 'home'], schedule: ['schedule', 'الجدول الدراسي', 'home'], stats: ['stats', 'الإحصائيات', 'home'], comp: ['comp', 'التعويض', 'home'], commit: ['commit', 'دفتر الالتزام', 'home'],
  learn: ['hub', 'التعلم', 'learn'], tube: ['tube', 'يوتيوب مدار', 'learn'], exams: ['exams', 'الاختبارات', 'learn'], notes: ['notes', 'الملاحظات', 'learn'], files: ['files', 'ملفاتي', 'learn'],
  compete: ['hub', 'المنافسة', 'compete'], top: ['top', 'المتصدرين', 'compete'], duels: ['duels', 'التحديات', 'compete'], seasons: ['season', 'الموسم', 'compete'], schools: ['schools', 'المؤسسات', 'compete'],
  ach: ['ach', 'الإنجازات', 'compete'], certs: ['certs', 'شهاداتي', 'compete'],
  world: ['hub', 'كوكبك', 'world'], farm: ['farm', 'المزرعة', 'world'], planet: ['planet', 'المدار', 'world'], shop: ['shop', 'المتجر', 'world'],
  people: ['people', 'المجتمع', 'world'], chat: ['chat', 'المحادثة', 'world'], u: ['user', 'ملف طالب', 'world'],
  news: ['news', 'التبليغات', 'news'], me: ['settings', 'حسابي', 'me'], parent: ['parent', 'ولي الأمر', 'me'], themes: ['themes', 'الثيمات', 'me'], link: ['link', 'تيليغرام والدخول', 'me'], block: ['block', 'حجب التطبيقات', 'me'],
  support: ['support', 'الدعم', 'me'], admin: ['admin', 'لوحة الإدارة', 'me'],
};
// في الشاشة العريضة تظهر تحت التبويبات روابط سريعة لأكثر الأقسام استعمالاً
const SUBS = [['tasks', 'list', 'مهام اليوم'], ['top', 'trophy', 'المتصدرين'], ['duels', 'swords', 'التحديات'], ['exams', 'exam', 'الاختبارات'], ['tube', 'video', 'يوتيوب مدار'], ['people', 'chat', 'المجتمع'], ['farm', 'sprout', 'المزرعة'], ['shop', 'bag', 'المتجر']];

let cleanup = [], seq = 0, gate = '', cur = null;
const HELP_OF = { settings: 'me' }; // اسم الوحدة ← مفتاح الشرح
const trail = [], spot = {}; // الصفحات المفتوحة بالترتيب وموضع التمرير في كل منها
const plain = x => { try { return decodeURIComponent(x); } catch { return x; } }; // «50%» مكتوبة يدوياً ليست ترميزاً
const pathOf = () => location.hash.replace(/^#\/?/, '').split('/').map(plain); // نقسم ثم نفك، فكلمة البحث قد تحوي /
export const go = h => { location.hash = h; };

function shell() {
  put($('#app'), html`<nav class="tabs" aria-label="التنقل الرئيسي"><span class="brand">${icon('mark')}${APP.name}</span>
    ${TABS.map(([k, h, i, t]) => html`<a href="${h}" data-tab="${k}">${icon(i)}<span>${t}</span></a>`)}
    ${SUBS.map(([k, i, t]) => html`<a class="sub" href="#/${k}" data-sub="${k}">${icon(i)}<span>${t}</span></a>`)}</nav>
    <div id="top"><header id="bar"><a class="ab-bell ib" href="#/news" data-tab="news" aria-label="التبليغات">${icon('bell')}</a><a class="ab-me" href="#/me" id="abme"></a></header><div id="net" class="hide" role="status">لا يوجد اتصال. ما تراه محفوظ على جهازك، والحفظ يعود مع الشبكة.</div><a id="strip" class="hide" href="#/timer"></a></div>
    <main id="view" tabindex="-1"></main>`);
  // زر «؟» في ترويسة كل قسم له شرح، ويعود إن أعادت الصفحة رسم ترويستها
  new MutationObserver(() => {
    const h = $('#view > header.vh, #view > .stack > header.vh'), k = HELP_OF[cur] || cur;
    if (h && HELP[k] && !$('.hq', h)) h.insertAdjacentHTML('beforeend', String(helpBtn(k)));
  }).observe($('#view'), { childList: true, subtree: true });
  // مشغّل المحاضرات يلتصق تحت الشريط العلوي، وارتفاع الشريط يتغير مع الجلسة
  if (window.ResizeObserver) new ResizeObserver(([e]) => document.documentElement.style.setProperty('--st', `${Math.round(e.contentRect.height)}px`)).observe($('#top'));
}

async function route() {
  if (!S.me) return;
  const [path, ...args] = pathOf();
  const r = ROUTES[path] || ROUTES[''], my = ++seq, hash = location.hash, same = cur === r[0];
  cleanup.forEach(f => f()); cleanup = [];
  $$('dialog.sheet, dialog.viewer').forEach(d => d.close()); // لوحة الرسم تبقى حتى لا يضيع رسم لم يُحفظ
  const back = trail.at(-2) === hash, y = spot[hash];
  if (back) trail.pop(); else if (trail.at(-1) !== hash) trail.push(hash);
  if (trail.length > 40) trail.shift();
  document.title = `${r[1]} — ${APP.name}`;
  document.querySelectorAll('nav.tabs a, #bar [data-tab]').forEach(a => {
    const on = a.dataset.sub ? a.dataset.sub === path : a.dataset.tab === r[2];
    if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  });
  const root = $('#view');
  if (!back) scrollTo(0, 0);
  root.classList.remove('in');
  gate = blocked(path);
  cur = gate ? null : r[0];
  if (gate) {
    put(root, gate === 'maint' ? empty('gear', 'التطبيق في صيانة', S.ctl.maintMsg || 'نعود بعد قليل. ساعاتك ونجومك محفوظة.', html`<a class="btn" href="#/news">التبليغات</a>`)
      : gate === 'soon' ? empty('clock', SOON, 'نعمل على هذا القسم، وسيصلك في تحديث قادم.', html`<a class="btn" href="#/">الرئيسية</a>`)
      : empty('lock', 'هذا القسم متوقف حالياً', 'أوقفته الإدارة مؤقتاً. جرّب لاحقاً.', html`<a class="btn" href="#/">الرئيسية</a>`));
    return;
  }
  // بين تبويبات الصفحة نفسها يبقى المحتوى السابق لحظة بدل أن تومض الشاشة
  const wait = () => put(root, html`<div class="stack"><div class="sk"></div><div class="sk"></div><div class="sk"></div></div>`);
  const old = root.firstElementChild;
  if (same && old) setTimeout(() => { if (my === seq && root.firstElementChild === old) wait(); }, 260); else { wait(); void root.offsetWidth; root.classList.add('in'); }
  try {
    const m = await import(`./views/${r[0]}.js`);
    if (my !== seq) return;
    // off(fn) يسجّل تنظيفاً؛ alive() تمنع الكتابة بعد مغادرة الصفحة
    await m.default(root, args, { off: f => { if (my === seq) cleanup.push(f); else f(); }, alive: () => my === seq, go });
    // حركة الدخول للعرض الأول فقط؛ إعادة الرسم بعدها لا تحرّك البطاقات
    setTimeout(() => { if (my === seq) root.classList.remove('in'); }, 700);
  } catch (e) {
    console.error(e);
    // وحدة لم تُحمّل لانقطاع الشبكة ليست خطأ في الصفحة
    const net = e instanceof TypeError && /import|fetch|module/i.test(e.message);
    if (my === seq) put(root, empty('refresh', 'تعذر فتح هذه الصفحة', net ? 'لم يصل ملفها. تحقق من الاتصال ثم أعد المحاولة.' : errText(e), html`<button class="btn pri" id="retry">إعادة المحاولة</button>`));
    $('#retry')?.addEventListener('click', () => (net ? location.reload() : route()));
  }
  if (my === seq && back && y) scrollTo(0, y);
}

// إيقاف قسم أو تشغيله من لوحة التحكم يظهر فوراً دون تحديث الصفحة
function controls() {
  document.querySelectorAll('nav.tabs a[data-sub]').forEach(a => { const k = a.dataset.sub; a.classList.toggle('hide', k in FEATURES && !featureOn(k)); });
  // قسم توقفت كل أقسامه الفرعية يختفي تبويبه
  document.querySelectorAll('nav.tabs a[data-tab]').forEach(a => { const h = HUBS[a.dataset.tab]; a.classList.toggle('hide', !!h && a.dataset.tab !== 'home' && !h[2].some(i => featureOn(i[0]))); });
  unread();
  if (S.me && $('#view') && blocked(pathOf()[0]) !== gate) route();
}

function unread() {
  const a = $('#bar [data-tab=news]');
  if (!a) return;
  $('.dot', a)?.remove();
  if (S.unread) a.insertAdjacentHTML('beforeend', String(html`<b class="dot n" aria-label="إشعارات غير مقروءة">${S.unread > 9 ? '9+' : S.unread}</b>`));
}

// ---- الشريط العلوي والمنبّه ----
// rung: عاد الطالب إلى تطبيق أندرويد بعد أن رن إشعار الهاتف، فنعرض المنبّه دون رنين ثانٍ
let rang = '', rung = false;
function tick() {
  const bar = $('#strip');
  if (!bar || (native && document.hidden)) return;
  // في صفحة الجلسة وفي الرئيسية (فيها بطاقة الجلسة الجارية) لا حاجة للمؤقت العائم
  const l = S.live, inTimer = location.hash.startsWith('#/timer') || /^#?\/?$/.test(location.hash);
  if (l) {
    const st = sessionState(l);
    bar.classList.toggle('hide', inTimer); bar.href = '#/timer';
    const label = st.expired ? 'جلسة منتهية الصلاحية' : st.void ? (st.done ? 'انتهت الجلسة، اضغط لإغلاقها' : 'جلسة لا تُحسب') : st.done ? 'اكتملت الجلسة، اضغط للحفظ' : st.paused ? 'الجلسة متوقفة مؤقتاً' : st.phase === 'break' ? 'استراحة' : l.subject;
    // «ادرس حتى…»: يظهر ما درسه فقط، لا الوقت المتبقي
    let my = false; try { const k = JSON.parse(localStorage.getItem('lastSession') || '{}'); my = k.mode === 'myst' && k.sid === l.sid; } catch { /* */ }
    const key = label + (st.done ? '' : mmss(my ? st.focus : st.left));
    // مؤقت عائم داخل التطبيق: دائرة تقدّم صغيرة والوقت، يُسحب إلى أي مكان ويُفتح بلمسة
    const pct = st.done ? 1 : my ? 0 : st.phase === 'break' ? 1 - st.left / (l.breakMin * 60 || 1) : l.mode === 'open' ? (st.focus % 3600) / 3600 : st.focus / (st.total || 1);
    const key2 = key + Math.round(pct * 60);
    if (bar.dataset.k !== key2) {
      bar.dataset.k = key2; bar.classList.add('float'); bar.classList.toggle('rest', st.phase === 'break'); bar.setAttribute('aria-label', `${label}، افتح الجلسة`);
      const c = 2 * Math.PI * 15;
      put(bar, html`<svg viewBox="0 0 36 36" aria-hidden="true"><circle cx="18" cy="18" r="15" class="b0"/><circle cx="18" cy="18" r="15" class="b1" stroke-dasharray="${c.toFixed(1)}" stroke-dashoffset="${(c * (1 - Math.min(1, pct))).toFixed(1)}" transform="rotate(-90 18 18)"/></svg>
        <span class="fb-t"><b class="n ltr">${st.done ? '✓' : l.mode === 'open' || my ? mmss(st.focus) : mmss(st.left)}</b><small>${label}</small></span>`);
    }
    const mark = `${l.sid}:${st.done ? 'done' : st.phase + st.round}`;
    const seen = sessionStorage.getItem('mark') || '';
    if (mark !== seen && !st.expired && !st.paused) {
      sessionStorage.setItem('mark', mark);
      planSession(); // يلغي إشعار هذه اللحظة في أندرويد، فالواجهة تعرضها الآن
      if (seen.startsWith(l.sid)) {
        if (st.done && st.void) { alarm('انتهت الجلسة', 'لم تُحسب كما اخترت، والتطبيقات مفتوحة الآن.', 'إغلاقها', () => go('#/timer')); } else if (st.done) { alarm('اكتملت جلستك', `${l.subject}. احفظها لتُضاف إلى ساعاتك ونجومك.`, 'حفظ الجلسة', () => go('#/timer')); } else if (rung) { /* سمعها من الهاتف */ } else if (st.phase === 'break') notifyLocal('وقت الاستراحة', `استرح ${l.breakMin} دقائق.`, 'break');
        else notifyLocal('عودة إلى التركيز', `بدأت الجولة ${st.round}.`, 'work');
      }
    }
  } else {
    const c = S.challenge, left = c?.status === 'active' ? c.endAtUnix - clock.now() / 1000 : 0;
    const show = left > 0 && S.join;
    bar.classList.toggle('hide', !show);
    if (show) { bar.href = '#/duels/bot'; put(bar, html`${icon('swords')}<span>أنت مشترك في تحدي تيليغرام</span><span class="n ltr">${mmss(left)}</span>`); bar.dataset.k = ''; } else bar.href = '#/timer';
  }
  document.body.dataset.live = l ? '1' : '';
}

export function alarm(title, text, label, act, second) {
  if ($('#alarm')?.open) return;
  $('#alarm')?.remove(); // منبّه أُغلق دون أن يُزال لا يمنع ما بعده
  const d = document.createElement('dialog');
  d.id = 'alarm';
  put(d, html`${orbit(1, { size: 200 })}<h1>${title}</h1><p class="mut">${text}</p>
    <div class="row"><button class="btn pri big" data-a>${label}</button>${second ? html`<button class="btn big" data-b>${second[0]}</button>` : ''}</div><button class="btn" data-x>إسكات</button>`);
  document.body.append(d); d.showModal(); if (!rung) playAlarm();
  notifyLocal(title, text, 'silent');
  const end = () => { stopAlarm(); d.close(); d.remove(); };
  $('[data-a]', d).onclick = async e => { stopAlarm(); if (await busy(e.target, async () => act()) !== undefined) end(); };
  if (second) $('[data-b]', d).onclick = async e => { stopAlarm(); if (await busy(e.target, async () => second[1]()) !== undefined) end(); };
  $('[data-x]', d).onclick = end;
  d.addEventListener('cancel', end);
  d.addEventListener('close', () => { stopAlarm(); d.remove(); });
}

function onChallenge() {
  const c = S.challenge;
  if (c?.status !== 'completed' || !S.join || S.join.answer || rang === c.challengeId) return;
  rang = c.challengeId;
  alarm('انتهى وقت التحدي', 'هل أكملت التحدي؟ إجابتك تصل إلى البوت وتُحسب نقطتك.', 'نعم، أكملته',
    () => answerChallenge(S.uid, c.challengeId, 'done'), ['لم أكمله', () => answerChallenge(S.uid, c.challengeId, 'missed')]);
}

export function applyTheme() {
  const id = S.trialLook || lookOf(S.priv?.settings), L = LOOK[id], r = document.documentElement;
  r.dataset.look = id; r.dataset.theme = L.dark ? 'dark' : 'light';
  // ثيم التجربة لا يُحفظ: إعادة فتح التطبيق ترجع إلى المعتمد
  if (!S.trialLook) try { localStorage.setItem('look', id); localStorage.setItem('lookMode', r.dataset.theme); localStorage.setItem('lookBg', L.bg); } catch { /* التخزين ممنوع */ }
  const k = S.inv.has(setting('skin')) && ITEM[setting('skin')];
  if (k && r.dataset.theme === 'dark') { r.style.setProperty('--tint', k.v[0]); r.style.setProperty('--deep', k.v[1]); } else { r.style.removeProperty('--tint'); r.style.removeProperty('--deep'); }
  bars();
}
function bars() {
  const r = document.documentElement, bg = LOOK[r.dataset.look]?.bg || getComputedStyle(r).getPropertyValue('--bg').trim();
  $('meta[name=theme-color]').content = bg;
  paintBars(r.dataset.theme, bg);
}

// ---- الإقلاع ----
// يعرض المتصفح حدث التثبيت مرة واحدة عند الفتح، فنحتفظ به لصفحة حسابي
export const pwa = { install: null };
addEventListener('beforeinstallprompt', e => { e.preventDefault(); pwa.install = e; });
const net = () => $('#net')?.classList.toggle('hide', navigator.onLine);
addEventListener('online', net); addEventListener('offline', net);
addEventListener('hashchange', route);
// زر أوقفه المالك مع إبقائه ظاهراً: يبقى مكانه ويخبر الطالب بدل أن يفتح صفحة فارغة
document.addEventListener('click', e => {
  const a = e.target.closest?.('a[href^="#/"]'); if (!a) return;
  const k = a.getAttribute('href').slice(2).split('/')[0];
  if (featureSoon(k)) { e.preventDefault(); toast(SOON); }
}, true);
history.scrollRestoration = 'manual';
addEventListener('scroll', () => { if (cur) spot[trail.at(-1)] = scrollY; }, { passive: true });
addEventListener('input', e => { if (e.target.type === 'range') track(e.target); });
document.addEventListener('pointerdown', unlockAudio, { once: true });
document.addEventListener('visibilitychange', () => { if (!document.hidden) { rung = native; tick(); rung = false; emit('tick'); } });
on('priv inv', applyTheme);
on('challenge', onChallenge);
on('ctl role', controls);
on('unread', unread);
// قناة البوت الرئيسية شرط للتطبيق كما للبوت. المشرفون لا يُحجبون، والبوت يحدّث العلامة عند المغادرة والعودة
let chan = '';
on('priv role', async () => {
  const AU = await import('./views/auth.js');
  if (!S.priv?.telegram?.left || S.role) return AU.openGate();
  chan ||= await channelName();
  AU.channelGate(S.uid, chan);
});
export async function channelName() {
  const { db, doc, getDoc } = await import('./fb.js');
  const n = (await getDoc(doc(db, 'config', 'channel')).catch(() => null))?.data()?.name;
  return n || APP.channel;
}
// التركيز العميق يحجب التطبيقات المختارة في أندرويد، ويعود الطالب إلى مدار عند فتح أحدها
on('live me priv', syncGuard);
watchGuard();
addEventListener('madarblocked', e => {
  const o = openAt(), name = /settings|packageinstaller|securitycenter/.test(e.pkg || '') ? 'الإعدادات' : e.label || 'هذا التطبيق';
  toast(o ? `${name} مقفل ${o.last ? 'حتى نهاية الجلسة' : 'حتى الاستراحة'}، بعد ${mmss((o.at - clock.now()) / 1000)}.` : `${name} مقفل في وقت الدراسة.`);
  go('#/timer');
});
on('me', () => { if (S.me?.banned && !$('#banned')) toast('حسابك موقوف. تستطيع مراسلة الدعم من صفحة حسابي.', true); });
// الشريط العلوي: على اليسار صورتك واسمك ومعرّف تيليغرام تحته، وعلى اليمين جرس التبليغات
function paintMe() {
  const a = $('#abme'), p = S.me;
  if (!a || !p) return;
  const k = [p.name, p.avatar, p.photo, p.tg, p.tag, p.color, p.sticker].join('|');
  if (a.dataset.k === k) return;
  a.dataset.k = k;
  put(a, html`<span class="ab-t"><b>${name(p)}</b>${handleTag(p)}</span>${avatar({ ...p, uid: S.uid }, 'sm', S.uid)}`);
}
on('me', paintMe);
watchPhotos();
watchLabels();
// معرّف تيليغرام في الملف: البوت يكتبه في users عند الربط وكلما تغير، فيُنسخ إلى الملف العام إن اختلف (والقواعد تتحقق)
let handleSent = '';
on('me priv', () => {
  if (!S.me || !S.priv?.telegram || S.me.banned) return;
  const t = S.priv.telegram.username || '', key = `${S.uid}:${t}`;
  if ((S.me.tg || '') === t || handleSent === key) return;
  handleSent = key;
  import('./fb.js').then(({ updateDoc }) => updateDoc(R.profile(S.uid), { tg: t, tgl: t.toLowerCase() })).catch(() => { handleSent = ''; });
});
// المواسم الرسمية: تُزامن ساعات الطالب عند فتح التطبيق وبعد كل تغير في مجموع دراسته (جلسة، تعويض، قطع تركيز)
let seasonTotal = -1;
on('me', () => {
  const t = S.me?.totalSec;
  if (t == null || t === seasonTotal || !S.uid) return;
  seasonTotal = t;
  import('./compete.js').then(m => m.syncSeasons(S.uid)).catch(() => {});
});
setInterval(() => { if (S.me) { tick(); emit('tick'); } }, 1000);
// 2.6: ودجت الشاشة الرئيسية، وتذكيرات الدراسة، وغرفة الدراسة مع الأصدقاء. تبدأ مرة بعد الدخول
let study = false;
on('me', () => {
  if (!S.me || study) return;
  study = true;
  import('./widget.js').then(m => m.watchWidget()).catch(() => {});
  import('./habits.js').then(m => { m.watchHabits(); setInterval(m.checkBreak, 5000); }).catch(() => {});
  import('./rooms.js').then(m => m.watchRoom()).catch(() => {});
});
// آخر ظهور في المجتمع: نبضة كل 4 دقائق والتطبيق ظاهر (تحترم إخفاء الحالة)، ومن أخفى حالته يكتب ذلك وحده
const beat = () => { if (S.me && !document.hidden) import('./social.js').then(X => X.presenceBeat()).catch(() => {}); };
setInterval(beat, 4 * 60_000);
document.addEventListener('visibilitychange', beat);

// رابط /#/link/CODE يعمل قبل الدخول: نحفظ الرمز ونكمل بعده
const keepCode = h => { const m = h.match(/^#\/link\/([A-Z0-9]{8})$/i); if (m) sessionStorage.setItem('linkCode', m[1].toUpperCase()); return !!m; };
keepCode(location.hash);
bars();
let known = false; // عرفنا هل هناك حساب
wire({
  home: () => !S.me || !ROUTES[pathOf()[0]] || !pathOf()[0],
  open: async h => {
    const code = keepCode(h);
    if (location.hash === h) route(); else go(h);
    if (code && known && !S.user) (await import('./views/auth.js')).signIn($('#app'));
  },
});

A.onAuthStateChanged(auth, async user => {
  const AU = await import('./views/auth.js');
  // الحساب المؤقت أثناء الدخول برمز البوت: تبقى صفحة الدخول كما هي حتى يرد البوت
  if (AU.codeLogin.on && (!user || user.isAnonymous)) return;
  detach();
  cleanup.forEach(f => f()); cleanup = [];
  S.user = user; known = true;
  AU.openGate();
  if (!user) { clearAlerts(); AU.signIn($('#app')); return; }
  try {
    const r = await ensureAccount(user.uid);
    // الدخول برمز البوت فقط منذ 2.4: الحساب غير المرتبط بتيليغرام لا يعمل
    if (r === 'cut') { clearAlerts(); AU.cutoff($('#app')); return; }
    if (!r) { AU.setup($('#app'), user, start); return; }
  } catch (e) {
    // دون شبكة نكمل من النسخة المحفوظة على الجهاز
    if (e.code !== 'unavailable' && navigator.onLine) { console.error(e); toast(errText(e), true); }
  }
  start();
});

async function start() {
  shell(); paintMe(); net();
  await attach(auth.currentUser.uid);
  applyTheme();
  if (!S.me) { (await import('./views/auth.js')).setup($('#app'), auth.currentUser, start); return; }
  await route();
  controls();
  initPush();
}

export { joinChallenge };
if (!native && 'serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('/firebase-messaging-sw.js').catch(e => console.warn(e));

// سحب المؤقت العائم: يبقى حيث تتركه، ولمسة دون سحب تفتح الجلسة
(function floatDrag() {
  const K = 'madar.bubble';
  const place = b => { try { const p = JSON.parse(localStorage.getItem(K) || 'null'); if (p) { b.style.left = `${Math.min(innerWidth - 60, Math.max(4, p.x))}px`; b.style.top = `${Math.min(innerHeight - 60, Math.max(4, p.y))}px`; b.style.right = 'auto'; b.style.bottom = 'auto'; } } catch { /* */ } };
  let x0 = 0, y0 = 0, bx = 0, by = 0, moved = false, id = null;
  document.addEventListener('pointerdown', e => {
    const b = e.target.closest?.('#strip.float');
    if (!b) return;
    const r = b.getBoundingClientRect();
    x0 = e.clientX; y0 = e.clientY; bx = r.left; by = r.top; moved = false; id = e.pointerId;
  });
  document.addEventListener('pointermove', e => {
    if (e.pointerId !== id) return;
    const b = document.getElementById('strip'), dx = e.clientX - x0, dy = e.clientY - y0;
    if (!moved && Math.hypot(dx, dy) < 6) return;
    moved = true; b.classList.add('drag');
    b.style.left = `${Math.min(innerWidth - b.offsetWidth - 4, Math.max(4, bx + dx))}px`; b.style.top = `${Math.min(innerHeight - b.offsetHeight - 4, Math.max(4, by + dy))}px`;
    b.style.right = 'auto'; b.style.bottom = 'auto';
  });
  document.addEventListener('pointerup', e => {
    if (e.pointerId !== id) return;
    id = null;
    const b = document.getElementById('strip');
    if (!moved || !b) return;
    b.classList.remove('drag');
    try { localStorage.setItem(K, JSON.stringify({ x: parseFloat(b.style.left), y: parseFloat(b.style.top) })); } catch { /* */ }
    const stop = ev => { ev.preventDefault(); ev.stopPropagation(); };
    b.addEventListener('click', stop, { capture: true, once: true });
    setTimeout(() => b.removeEventListener('click', stop, { capture: true }), 50);
  });
  new MutationObserver(() => { const b = document.getElementById('strip'); if (b && b.classList.contains('float') && !b.dataset.placed) { b.dataset.placed = '1'; place(b); } }).observe(document.body, { subtree: true, attributes: true, attributeFilter: ['class'] });
})();
