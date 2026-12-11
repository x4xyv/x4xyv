import { auth, authApi as A } from '../fb.js';
import { APP } from '../config.js';
import { native } from '../native.js';
import { ensureAccount, requestLink, OpError } from '../ops.js';
import { GRADES, PROVINCES } from '../econ.js';
import { $, html, put, icon, busy, orbit, field, readForm } from '../ui.js';
import { db, doc, onSnapshot, setDoc, serverTimestamp } from '../fb.js';

export const AVATARS = ['🧑‍🚀', '👨‍🎓', '👩‍🎓', '🧕', '👨‍🔬', '👩‍⚕️', '🦁', '🦊', '🐼', '🦉', '🌙', '⭐', '🚀', '🪐', '📚', '⚽'];

/** يرسل رمز البوت وينتظر الرد. يعيد 'linked' أو توكن دخول مخصصاً. */
export async function useBotCode(uid, code) {
  await requestLink(uid, code);
  return new Promise((res, rej) => {
    const bail = m => { clearTimeout(t); stop(); rej(new OpError(m)); };
    const t = setTimeout(() => bail('لم يرد البوت. تأكد أنه يعمل ثم أعد المحاولة.'), 25_000);
    const stop = onSnapshot(doc(db, 'linkRequests', uid), s => {
      const d = s.data();
      if (!d || d.status === 'pending') return;
      if (d.status === 'error') return bail(d.message || 'الرمز غير صحيح أو انتهت صلاحيته.');
      clearTimeout(t); stop(); res(d.token || 'linked');
    }, e => { clearTimeout(t); rej(e); });
  });
}

// الدخول برمز البوت وحده (2.4). حسابك في تيليغرام هو حسابك في مدار.
// Google بعد ربطه من «حسابي» طريق ثانٍ إلى الحساب نفسه، وعلى الموقع فقط.
export function signIn(root) {
  const code = sessionStorage.getItem('linkCode') || '';
  const gg = APP.googleSignIn && !native;
  put(root, html`<div class="auth">${orbit(.68, { size: 150, inner: icon('tg') })}<div><h1>${APP.name}</h1><p class="mut">${APP.tagline}</p></div>
    <section class="card stack signin"><h2>الدخول برمز من البوت</h2>
      <ol class="steps"><li><b>افتح بوت مدار</b><small>واشترك في قناته إن طلب منك ذلك.</small></li><li><b>اضغط «تطبيق مدار» ثم «رمز الدخول»</b><small>رمز من 8 خانات يعمل 10 دقائق.</small></li><li><b>اكتب الرمز هنا</b><small>حسابك في تيليغرام هو حسابك في مدار.</small></li></ol>
      <a class="btn block" href="https://t.me/${APP.bot}?start=app" target="_blank" rel="noopener">${icon('tg', 'sm')}فتح البوت</a>
      <form class="form"><label class="fld"><span>رمز الدخول</span><input name="c" dir="ltr" required maxlength="8" minlength="8" autocapitalize="characters" autocomplete="one-time-code" spellcheck="false" value="${code}"></label><button class="btn pri big block">دخول</button></form></section>
    ${gg ? html`<button class="btn" id="gg">الدخول بحساب Google المرتبط</button>` : ''}
    ${native ? '' : html`<a class="btn" href="https://t.me/${APP.bot}?start=apk" target="_blank" rel="noopener">${icon('download', 'sm')}تطبيق أندرويد من البوت</a>`}
    <p class="mut sm">كان لك حساب بالبريد أو كضيف؟ الدخول أصبح برمز البوت فقط، والحسابات غير المرتبطة بتيليغرام لم تعد تعمل.</p>
    <p class="mut sm">بالدخول أنت توافق على <a href="/policy.html">القواعد وسياسة الخصوصية</a>.</p></div>`);
  $('form', root).onsubmit = e => {
    e.preventDefault();
    busy(e.submitter, () => codeIn(e.target.elements.c.value.trim().toUpperCase()));
  };
  $('#gg', root)?.addEventListener('click', e => busy(e.currentTarget, googleIn));
}

/** يرسل الرمز من حساب مؤقت جديد دائماً: الحساب القديم غير المرتبط لا يُربط بعد اليوم. */
async function codeIn(c) {
  codeLogin.on = true;
  try {
    if (auth.currentUser) await A.signOut(auth);
    await A.signInAnonymously(auth);
    const r = await useBotCode(auth.currentUser.uid, c);
    sessionStorage.removeItem('linkCode');
    if (r !== 'linked') await A.signInWithCustomToken(auth, r);
  } catch (e) {
    if (auth.currentUser?.isAnonymous) await A.signOut(auth).catch(() => {});
    throw e;
  } finally { codeLogin.on = false; }
}

/** Google لمن ربطه من «حسابي». حساب Google جديد لا يصنع حساباً في مدار. */
async function googleIn() {
  const r = await A.signInWithPopup(auth, new A.GoogleAuthProvider());
  if (A.getAdditionalUserInfo(r)?.isNewUser) {
    await r.user.delete().catch(() => A.signOut(auth));
    throw new OpError('حساب Google هذا غير مرتبط بحساب في مدار. ادخل برمز البوت، ثم اربط Google من «حسابي».');
  }
}
export const codeLogin = { on: false };

/** حساب لم يُربط بتيليغرام: لا يعمل بعد 2.4، والدخول من جديد برمز البوت. */
export function cutoff(root) {
  put(root, html`<div class="auth">${orbit(.2, { size: 140, inner: icon('tg') })}<div><h1>الدخول أصبح برمز البوت</h1>
    <p class="mut">هذا الحساب غير مرتبط بتيليغرام، والحسابات غير المرتبطة لم تعد تعمل في مدار.</p></div>
    <section class="card stack"><p>ادخل برمز من بوت مدار، فيصبح حسابك في تيليغرام حسابك في التطبيق. إن كنت ربطت تيليغرام بحساب آخر من قبل فستدخل إليه.</p>
      <button class="btn pri big block" id="go">${icon('tg', 'sm')}الدخول برمز البوت</button></section>
    <a class="btn s" href="https://t.me/${APP.bot}?start=app" target="_blank" rel="noopener">فتح البوت</a></div>`);
  $('#go', root).onclick = () => A.signOut(auth);
}

/** من غادر قناة البوت الرئيسية يتوقف عنده التطبيق حتى يعود، كما في البوت. */
export function channelGate(uid, name) {
  if (document.getElementById('gate')) return;
  const g = document.createElement('div');
  g.id = 'gate'; g.className = 'auth gate'; g.setAttribute('role', 'alertdialog'); g.setAttribute('aria-modal', 'true');
  put(g, html`${orbit(.4, { size: 140, inner: icon('tg') })}<div><h1>انضم إلى قناة مدار</h1>
    <p class="mut">الاشتراك في القناة الرئيسية شرط لاستعمال التطبيق والبوت. غادرتها، فتوقف التطبيق عندك حتى تعود إليها.</p></div>
    <section class="card stack gate-card"><a class="btn pri big block" href="https://t.me/${name}" target="_blank" rel="noopener">${icon('tg', 'sm')}فتح القناة @${name}</a>
      <button class="btn block" id="chk">انضممت، تحقق</button><small class="mut">يتحقق البوت من اشتراكك خلال ثوانٍ.</small></section>`);
  document.body.append(g);
  $('#chk', g).onclick = e => busy(e.currentTarget, async () => {
    await setDoc(doc(db, 'subChecks', uid), { at: serverTimestamp() });
    await new Promise(r => setTimeout(r, 6000));
    if (document.getElementById('gate')) throw new OpError('لم يجد البوت اشتراكك بعد. انضم إلى القناة ثم أعد المحاولة.');
  });
}
export const openGate = () => document.getElementById('gate')?.remove();

export function setup(root, user, done) {
  if (codeLogin.on) return; // الحساب المؤقت أثناء الدخول بالرمز لا يحتاج ملفاً
  const F = [
    { k: 'name', label: 'الاسم الذي يظهر للطلاب', min: 2, max: 40, val: user.displayName || '', hint: 'لا تكتب رقم هاتفك أو أي معلومة خاصة.' },
    { k: 'grade', label: 'المرحلة الدراسية', type: 'select', opts: GRADES, val: 'السادس الإعدادي' },
    { k: 'province', label: 'المحافظة', type: 'select', opts: PROVINCES },
  ];
  let av = AVATARS[0];
  put(root, html`<div class="auth"><h1>أنشئ ملفك</h1><p class="mut">تبدأ برصيد 20 نجمة هدية.</p>
    <form class="form"><div class="chips">${AVATARS.map(a => html`<button type="button" class="chip" aria-pressed="${a === av}" data-a="${a}" aria-label="صورة ${a}">${a}</button>`)}</div>
    ${F.map(field)}<button class="btn pri big block">ابدأ</button></form><button class="btn s" id="out">تسجيل الخروج</button></div>`);
  root.querySelectorAll('[data-a]').forEach(b => { b.onclick = () => { av = b.dataset.a; root.querySelectorAll('[data-a]').forEach(x => x.setAttribute('aria-pressed', x === b)); }; });
  $('#out', root).onclick = () => A.signOut(auth);
  $('form', root).onsubmit = e => {
    e.preventDefault();
    busy(e.submitter, () => ensureAccount(user.uid, { ...readForm(e.target, F), avatar: av }).then(done));
  };
}
