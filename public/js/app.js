import { auth, authApi as A } from './fb.js';
import { APP } from './config.js';
import { S, attach, detach, on, emit, setting } from './store.js';
import { ensureAccount, sessionState, clock, joinChallenge, answerChallenge } from './ops.js';
import { $, $$, html, put, icon, toast, mmss, busy, errText, orbit, empty, track } from './ui.js';
import { ITEM } from './econ.js';
import { FEATURES, blocked, featureOn } from './features.js';
import { playAlarm, stopAlarm, unlockAudio, initPush, notifyLocal, planSession, clearAlerts } from './notify.js';
import { native, paintBars, wire } from './native.js';

// المسار ← [الوحدة، العنوان، التبويب]
const ROUTES = {
  '': ['home', 'الدراسة', 'home'], timer: ['timer', 'جلسة الدراسة', 'timer'], live: ['live', 'يدرسون الآن', 'home'],
  tasks: ['tasks', 'مهام اليوم', 'home'], schedule: ['schedule', 'الجدول الدراسي', 'home'], stats: ['stats', 'الإحصائيات', 'home'],
  ach: ['ach', 'الإنجازات', 'home'], certs: ['certs', 'شهاداتي', 'home'], comp: ['comp', 'التعويض', 'home'], commit: ['commit', 'دفتر الالتزام', 'home'],
  duels: ['duels', 'التحديات', 'home'], schools: ['schools', 'المدارس والكليات', 'home'], farm: ['farm', 'المزرعة', 'home'], planet: ['planet', 'الكوكب', 'home'],
  shop: ['shop', 'المتجر', 'home'], tube: ['tube', 'المحاضرات', 'home'], exams: ['exams', 'الاختبارات', 'home'], notes: ['notes', 'الملاحظات', 'home'], files: ['files', 'ملفاتي', 'home'],
  people: ['people', 'المجتمع', 'home'], chat: ['chat', 'المحادثة', 'home'], u: ['user', 'ملف طالب', 'home'], parent: ['parent', 'ولي الأمر', 'me'],
  top: ['top', 'المتصدرون', 'top'], news: ['news', 'التبليغات', 'news'], me: ['settings', 'حسابي', 'me'], link: ['link', 'ربط تيليغرام', 'me'],
  support: ['support', 'الدعم', 'me'], admin: ['admin', 'لوحة الإدارة', 'me'],
};
const TABS = [['home', '#/', 'orbit', 'الدراسة'], ['top', '#/top', 'trophy', 'التوب'], ['timer', '#/timer', 'play', 'جلسة'], ['news', '#/news', 'bell', 'التبليغات'], ['me', '#/me', 'user', 'حسابي']];
const SUBS = [['tasks', 'list', 'مهام اليوم'], ['exams', 'exam', 'الاختبارات'], ['tube', 'video', 'المحاضرات'], ['duels', 'swords', 'التحديات'], ['people', 'chat', 'المجتمع'], ['farm', 'sprout', 'المزرعة'], ['shop', 'bag', 'المتجر']];

let cleanup = [], seq = 0, gate = '', cur = null;
const trail = [], spot = {}; // الصفحات المفتوحة بالترتيب وموضع التمرير في كل منها
const plain = x => { try { return decodeURIComponent(x); } catch { return x; } }; // «50%» مكتوبة يدوياً ليست ترميزاً
const pathOf = () => location.hash.replace(/^#\/?/, '').split('/').map(plain); // نقسم ثم نفك، فكلمة البحث قد تحوي /
export const go = h => { location.hash = h; };

function shell() {
  put($('#app'), html`<nav class="tabs" aria-label="التنقل الرئيسي"><span class="brand">${icon('orbit')}${APP.name}</span>
    ${TABS.map(([k, h, i, t]) => html`<a class="${k === 'timer' ? 'fab' : ''}" href="${h}" data-tab="${k}">${icon(i)}<span>${t}</span></a>`)}
    ${SUBS.map(([k, i, t]) => html`<a class="sub" href="#/${k}" data-sub="${k}">${icon(i)}<span>${t}</span></a>`)}</nav>
    <div id="top"><div id="net" class="hide" role="status">لا يوجد اتصال. ما تراه محفوظ على جهازك، والحفظ يعود مع الشبكة.</div><a id="strip" class="hide" href="#/timer"></a></div>
    <main id="view" tabindex="-1"></main>`);
  // مشغّل المحاضرات يلتصق تحت الشريط العلوي، وارتفاع الشريط يتغير مع الجلسة
  if (window.ResizeObserver) new ResizeObserver(([e]) => document.documentElement.style.setProperty('--st', `${Math.round(e.contentRect.height)}px`)).observe($('#top'));
}

async function route() {
  if (!S.me) return;
  const [path, ...args] = pathOf();
  const r = ROUTES[path] || ROUTES[''], my = ++seq, hash = location.hash, same = cur === r[0];
  cleanup.forEach(f => f()); cleanup = [];
  $$('dialog.sheet').forEach(d => d.close());
  const back = trail.at(-2) === hash, y = spot[hash];
  if (back) trail.pop(); else if (trail.at(-1) !== hash) trail.push(hash);
  if (trail.length > 40) trail.shift();
  document.title = `${r[1]} — ${APP.name}`;
  document.querySelectorAll('nav.tabs a').forEach(a => {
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
  document.querySelectorAll('nav.tabs a[data-sub], nav.tabs a[data-tab=top], nav.tabs a[data-tab=timer]').forEach(a => { const k = a.dataset.sub || a.dataset.tab; a.classList.toggle('hide', k in FEATURES && !featureOn(k)); });
  unread();
  if (S.me && $('#view') && blocked(pathOf()[0]) !== gate) route();
}

function unread() {
  const a = $('nav.tabs [data-tab=news]');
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
  const l = S.live, inTimer = location.hash.startsWith('#/timer');
  if (l) {
    const st = sessionState(l);
    bar.classList.toggle('hide', inTimer); bar.href = '#/timer';
    const label = st.expired ? 'جلسة منتهية الصلاحية' : st.done ? 'اكتملت الجلسة، اضغط للحفظ' : st.paused ? 'الجلسة متوقفة مؤقتاً' : st.phase === 'break' ? 'استراحة' : l.subject;
    const key = label + (st.done ? '' : mmss(st.left));
    if (bar.dataset.k !== key) { bar.dataset.k = key; put(bar, html`${icon('clock')}<span>${label}</span><span class="n ltr">${st.done ? '' : l.mode === 'open' ? mmss(st.focus) : mmss(st.left)}</span>`); }
    const mark = `${l.sid}:${st.done ? 'done' : st.phase + st.round}`;
    const seen = sessionStorage.getItem('mark') || '';
    if (mark !== seen && !st.expired && !st.paused) {
      sessionStorage.setItem('mark', mark);
      planSession(); // يلغي إشعار هذه اللحظة في أندرويد، فالواجهة تعرضها الآن
      if (seen.startsWith(l.sid)) {
        if (st.done) { alarm('اكتملت جلستك', `${l.subject}. احفظها لتُضاف إلى ساعاتك ونجومك.`, 'حفظ الجلسة', () => go('#/timer')); } else if (rung) { /* سمعها من الهاتف */ } else if (st.phase === 'break') notifyLocal('وقت الاستراحة', `استرح ${l.breakMin} دقائق.`, 'break');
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
  if ($('#alarm')) return;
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
}

function onChallenge() {
  const c = S.challenge;
  if (c?.status !== 'completed' || !S.join || S.join.answer || rang === c.challengeId) return;
  rang = c.challengeId;
  alarm('انتهى وقت التحدي', 'هل أكملت التحدي؟ إجابتك تصل إلى البوت وتُحسب نقطتك.', 'نعم، أكملته',
    () => answerChallenge(S.uid, c.challengeId, 'done'), ['لم أكمله', () => answerChallenge(S.uid, c.challengeId, 'missed')]);
}

export function applyTheme() {
  const t = setting('theme'), r = document.documentElement;
  try { localStorage.setItem('theme', t); } catch { /* التخزين ممنوع */ }
  r.dataset.theme = t === 'auto' ? (matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark') : t;
  const k = S.inv.has(setting('skin')) && ITEM[setting('skin')];
  if (k && r.dataset.theme === 'dark') { r.style.setProperty('--tint', k.v[0]); r.style.setProperty('--deep', k.v[1]); } else { r.style.removeProperty('--tint'); r.style.removeProperty('--deep'); }
  bars();
}
function bars() {
  const r = document.documentElement, bg = getComputedStyle(r).getPropertyValue('--bg').trim();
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
history.scrollRestoration = 'manual';
addEventListener('scroll', () => { if (cur) spot[trail.at(-1)] = scrollY; }, { passive: true });
addEventListener('input', e => { if (e.target.type === 'range') track(e.target); });
matchMedia('(prefers-color-scheme: light)').addEventListener?.('change', () => { if (S.me) applyTheme(); });
document.addEventListener('pointerdown', unlockAudio, { once: true });
document.addEventListener('visibilitychange', () => { if (!document.hidden) { rung = native; tick(); rung = false; emit('tick'); } });
on('priv inv', applyTheme);
on('challenge', onChallenge);
on('ctl role', controls);
on('unread', unread);
on('me', () => { if (S.me?.banned && !$('#banned')) toast('حسابك موقوف. تستطيع مراسلة الدعم من صفحة حسابي.', true); });
setInterval(() => { if (S.me) { tick(); emit('tick'); } }, 1000);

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
  detach();
  cleanup.forEach(f => f()); cleanup = [];
  S.user = user; known = true;
  if (!user) { clearAlerts(); (await import('./views/auth.js')).signIn($('#app')); return; }
  try {
    if (!(await ensureAccount(user.uid))) { (await import('./views/auth.js')).setup($('#app'), user, start); return; }
  } catch (e) {
    // دون شبكة نكمل من النسخة المحفوظة على الجهاز
    if (e.code !== 'unavailable' && navigator.onLine) { console.error(e); toast(errText(e), true); }
  }
  start();
});

async function start() {
  shell(); net();
  await attach(auth.currentUser.uid);
  applyTheme();
  if (!S.me) { (await import('./views/auth.js')).setup($('#app'), auth.currentUser, start); return; }
  await route();
  controls();
  initPush();
}

export { joinChallenge };
if (!native && 'serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('/firebase-messaging-sw.js').catch(e => console.warn(e));
