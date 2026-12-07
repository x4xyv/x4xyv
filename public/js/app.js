import { auth, authApi as A } from './fb.js';
import { APP } from './config.js';
import { S, attach, detach, on, emit, setting, botOnline } from './store.js';
import { ensureAccount, sessionState, clock, joinChallenge, answerChallenge } from './ops.js';
import { $, html, put, icon, toast, mmss, busy, errText, orbit } from './ui.js';
import { ITEM } from './econ.js';
import { playAlarm, stopAlarm, unlockAudio, initPush, notifyLocal } from './notify.js';

// المسار ← [الوحدة، العنوان، التبويب]
const ROUTES = {
  '': ['home', 'الدراسة', 'home'], timer: ['timer', 'جلسة الدراسة', 'home'], live: ['live', 'يدرسون الآن', 'home'],
  tasks: ['tasks', 'مهام اليوم', 'home'], schedule: ['schedule', 'الجدول الدراسي', 'home'], stats: ['stats', 'الإحصائيات', 'home'],
  ach: ['ach', 'الإنجازات', 'home'], certs: ['certs', 'شهاداتي', 'home'], comp: ['comp', 'التعويض', 'home'], commit: ['commit', 'دفتر الالتزام', 'home'],
  duels: ['duels', 'التحديات', 'home'], schools: ['schools', 'المدارس والكليات', 'home'], farm: ['farm', 'المزرعة', 'home'], planet: ['planet', 'الكوكب', 'home'],
  shop: ['shop', 'المتجر', 'home'], tube: ['tube', 'المحاضرات', 'home'], exams: ['exams', 'الاختبارات', 'home'], notes: ['notes', 'الملاحظات', 'home'], files: ['files', 'ملفاتي', 'home'],
  people: ['people', 'المجتمع', 'home'], chat: ['chat', 'المحادثة', 'home'], u: ['user', 'ملف طالب', 'home'], parent: ['parent', 'ولي الأمر', 'me'],
  top: ['top', 'المتصدرون', 'top'], news: ['news', 'التبليغات', 'news'], me: ['settings', 'حسابي', 'me'], link: ['link', 'ربط تيليغرام', 'me'],
  support: ['support', 'الدعم', 'me'], admin: ['admin', 'لوحة الإدارة', 'me'],
};
const TABS = [['home', '#/', 'orbit', 'الدراسة'], ['top', '#/top', 'trophy', 'التوب'], ['news', '#/news', 'bell', 'التبليغات'], ['me', '#/me', 'user', 'حسابي']];
const SUBS = [['timer', 'clock', 'ابدأ جلسة'], ['tasks', 'list', 'مهام اليوم'], ['exams', 'exam', 'الاختبارات'], ['tube', 'video', 'المحاضرات'], ['duels', 'swords', 'التحديات'], ['people', 'chat', 'المجتمع'], ['farm', 'sprout', 'المزرعة'], ['shop', 'bag', 'المتجر']];

let cleanup = [], seq = 0;
export const go = h => { location.hash = h; };

function shell() {
  put($('#app'), html`<nav class="tabs" aria-label="التنقل الرئيسي"><span class="brand">${icon('orbit')}${APP.name}</span>
    ${TABS.map(([k, h, i, t]) => html`<a href="${h}" data-tab="${k}">${icon(i)}<span>${t}</span></a>`)}
    ${SUBS.map(([k, i, t]) => html`<a class="sub" href="#/${k}" data-sub="${k}">${icon(i)}<span>${t}</span></a>`)}</nav>
    <div id="top"><div id="net" class="hide" role="status">لا يوجد اتصال. ما تراه محفوظ على جهازك، والحفظ يعود مع الشبكة.</div><a id="strip" class="hide" href="#/timer"></a></div>
    <main id="view" tabindex="-1"></main>`);
}

async function route() {
  if (!S.me) return;
  const [path, ...args] = decodeURIComponent(location.hash.replace(/^#\/?/, '')).split('/');
  const r = ROUTES[path] || ROUTES[''], my = ++seq;
  cleanup.forEach(f => f()); cleanup = [];
  document.title = `${r[1]} — ${APP.name}`;
  document.querySelectorAll('nav.tabs a').forEach(a => {
    const cur = a.dataset.sub ? a.dataset.sub === path : a.dataset.tab === r[2];
    a.toggleAttribute('aria-current', cur);
  });
  const root = $('#view');
  put(root, html`<div class="stack"><div class="sk"></div><div class="sk"></div></div>`);
  try {
    const m = await import(`./views/${r[0]}.js`);
    if (my !== seq) return;
    // off(fn) يسجّل تنظيفاً؛ alive() تمنع الكتابة بعد مغادرة الصفحة
    await m.default(root, args, { off: f => { if (my === seq) cleanup.push(f); else f(); }, alive: () => my === seq, go });
  } catch (e) {
    console.error(e);
    if (my === seq) put(root, html`<div class="empty"><h3>تعذر فتح هذه الصفحة</h3><p>${errText(e)}</p><button class="btn" id="retry">إعادة المحاولة</button></div>`);
    $('#retry')?.addEventListener('click', route);
  }
  if (my === seq) scrollTo(0, 0);
}

// ---- الشريط العلوي والمنبّه ----
let rang = '';
function tick() {
  const bar = $('#strip');
  if (!bar) return;
  const l = S.live, inTimer = location.hash.startsWith('#/timer');
  if (l) {
    const st = sessionState(l);
    bar.classList.toggle('hide', inTimer);
    const label = st.expired ? 'جلسة منتهية الصلاحية' : st.done ? 'اكتملت الجلسة، اضغط للحفظ' : st.paused ? 'الجلسة متوقفة مؤقتاً' : st.phase === 'break' ? 'استراحة' : l.subject;
    const key = label + (st.done ? '' : mmss(st.left));
    if (bar.dataset.k !== key) { bar.dataset.k = key; put(bar, html`${icon('clock')}<span>${label}</span><span class="n ltr">${st.done ? '' : l.mode === 'open' ? mmss(st.focus) : mmss(st.left)}</span>`); }
    const mark = `${l.sid}:${st.done ? 'done' : st.phase + st.round}`;
    const seen = sessionStorage.getItem('mark') || '';
    if (mark !== seen && !st.expired && !st.paused) {
      sessionStorage.setItem('mark', mark);
      if (seen.startsWith(l.sid)) {
        if (st.done) { alarm('اكتملت جلستك', `${l.subject}. احفظها لتُضاف إلى ساعاتك ونجومك.`, 'حفظ الجلسة', () => go('#/timer')); } else if (st.phase === 'break') notifyLocal('وقت الاستراحة', `استرح ${l.breakMin} دقائق.`, 'break');
        else notifyLocal('عودة إلى التركيز', `بدأت الجولة ${st.round}.`, 'work');
      }
    }
  } else {
    const c = S.challenge, left = c?.status === 'active' ? c.endAtUnix - clock.now() / 1000 : 0;
    const show = left > 0 && S.join && botOnline();
    bar.classList.toggle('hide', !show);
    if (show) { bar.href = '#/duels'; put(bar, html`${icon('swords')}<span>تحدي البوت جارٍ وأنت مشارك</span><span class="n ltr">${mmss(left)}</span>`); bar.dataset.k = ''; } else bar.href = '#/timer';
  }
  document.body.dataset.live = l ? '1' : '';
}

export function alarm(title, text, label, act, second) {
  if ($('#alarm')) return;
  const d = document.createElement('dialog');
  d.id = 'alarm';
  put(d, html`${orbit(1, { size: 200 })}<h1>${title}</h1><p class="mut">${text}</p>
    <div class="row"><button class="btn pri big" data-a>${label}</button>${second ? html`<button class="btn big" data-b>${second[0]}</button>` : ''}</div><button class="btn" data-x>إسكات</button>`);
  document.body.append(d); d.showModal(); playAlarm();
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
  r.dataset.theme = t === 'auto' ? (matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark') : t;
  const k = S.inv.has(setting('skin')) && ITEM[setting('skin')];
  if (k && r.dataset.theme === 'dark') { r.style.setProperty('--tint', k.v[0]); r.style.setProperty('--deep', k.v[1]); } else { r.style.removeProperty('--tint'); r.style.removeProperty('--deep'); }
  $('meta[name=theme-color]').content = getComputedStyle(r).getPropertyValue('--bg').trim();
}

// ---- الإقلاع ----
// يعرض المتصفح حدث التثبيت مرة واحدة عند الفتح، فنحتفظ به لصفحة حسابي
export const pwa = { install: null };
addEventListener('beforeinstallprompt', e => { e.preventDefault(); pwa.install = e; });
const net = () => $('#net')?.classList.toggle('hide', navigator.onLine);
addEventListener('online', net); addEventListener('offline', net);
addEventListener('hashchange', route);
document.addEventListener('pointerdown', unlockAudio, { once: true });
document.addEventListener('visibilitychange', () => { if (!document.hidden) { tick(); emit('tick'); } });
on('priv inv', applyTheme);
on('challenge', onChallenge);
on('me', () => { if (S.me?.banned && !$('#banned')) toast('حسابك موقوف. تستطيع مراسلة الدعم من صفحة حسابي.', true); });
setInterval(() => { if (S.me) { tick(); emit('tick'); } }, 1000);

// رابط /#/link/CODE يعمل قبل الدخول: نحفظ الرمز ونكمل بعده
const pend = location.hash.match(/^#\/link\/([A-Z0-9]{8})$/i);
if (pend) sessionStorage.setItem('linkCode', pend[1].toUpperCase());

A.onAuthStateChanged(auth, async user => {
  detach();
  cleanup.forEach(f => f()); cleanup = [];
  S.user = user;
  if (!user) { (await import('./views/auth.js')).signIn($('#app')); return; }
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
  initPush();
}

export { joinChallenge };
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('/firebase-messaging-sw.js').catch(e => console.warn(e));
