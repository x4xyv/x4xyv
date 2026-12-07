import { auth, authApi as A } from '../fb.js';
import { APP } from '../config.js';
import { native } from '../native.js';
import { ensureAccount, requestLink, OpError } from '../ops.js';
import { GRADES, PROVINCES } from '../econ.js';
import { $, html, put, icon, busy, toast, orbit, field, readForm } from '../ui.js';
import { db, doc, onSnapshot } from '../fb.js';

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

export function signIn(root) {
  let mode = 'in';
  const code = sessionStorage.getItem('linkCode');
  const draw = () => {
    const up = mode === 'up';
    put(root, html`<div class="auth">${orbit(.68, { size: 170, inner: icon('clock') })}<div><h1>${APP.name}</h1><p class="mut">${APP.tagline}</p></div>
      <button class="btn pri big" id="tg">${icon('tg')}${code ? 'أكمل الدخول من تيليغرام' : 'الدخول برمز من البوت'}</button>
      <div class="seg" role="tablist"><button role="tab" aria-selected="${!up}" data-m="in">دخول بالبريد</button><button role="tab" aria-selected="${up}" data-m="up">حساب جديد</button></div>
      <form class="form"><label class="fld"><span>البريد الإلكتروني</span><input name="email" type="email" required dir="ltr" autocomplete="email"></label>
        <label class="fld"><span>كلمة المرور</span><input name="pass" type="password" required minlength="6" dir="ltr" autocomplete="${up ? 'new-password' : 'current-password'}"></label>
        <button class="btn block">${up ? 'إنشاء حساب' : 'دخول'}</button></form>
      ${APP.googleSignIn && !native ? html`<button class="btn" id="gg">الدخول بحساب Google</button>` : ''}
      <div class="row sb"><button class="btn s" id="guest">تجربة كضيف</button>${up ? '' : html`<button class="btn s" id="forgot">نسيت كلمة المرور</button>`}</div>
      <p class="mut sm">بالدخول أنت توافق على <a href="/policy.html">القواعد وسياسة الخصوصية</a>.</p></div>`);
    root.querySelectorAll('[data-m]').forEach(b => { b.onclick = () => { mode = b.dataset.m; draw(); }; });
    $('form', root).onsubmit = e => {
      e.preventDefault();
      const { email, pass } = Object.fromEntries(new FormData(e.target));
      busy(e.submitter, () => (up ? A.createUserWithEmailAndPassword : A.signInWithEmailAndPassword)(auth, email, pass));
    };
    $('#guest', root).onclick = e => busy(e.target, () => A.signInAnonymously(auth));
    $('#gg', root)?.addEventListener('click', e => busy(e.target, () => A.signInWithPopup(auth, new A.GoogleAuthProvider())));
    $('#forgot', root)?.addEventListener('click', e => {
      const email = $('[name=email]', root).value.trim();
      if (!email) { toast('اكتب بريدك أولاً.', true); return; }
      busy(e.target, () => A.sendPasswordResetEmail(auth, email), 'إن كان البريد مسجلاً فستصلك رسالة لتغيير كلمة المرور.');
    });
    $('#tg', root).onclick = () => codeScreen(root, draw, code);
  };
  draw();
}

function codeScreen(root, back, code = '') {
  put(root, html`<div class="auth">${orbit(.3, { size: 150, inner: icon('tg') })}<h1>رمز الدخول</h1>
    <p class="mut">افتح البوت واضغط «تطبيق مدار» ثم «رمز الدخول». الرمز من 8 خانات ويعمل 10 دقائق.</p>
    <a class="btn" href="https://t.me/${APP.bot}?start=app" target="_blank" rel="noopener">${icon('tg')}فتح البوت</a>
    <form class="form"><label class="fld"><span>الرمز</span><input name="c" dir="ltr" required maxlength="8" minlength="8" autocapitalize="characters" autocomplete="one-time-code" value="${code}"></label><button class="btn pri block">دخول</button></form>
    <button class="btn" id="b">رجوع</button></div>`);
  $('#b', root).onclick = back;
  $('form', root).onsubmit = e => {
    e.preventDefault();
    const c = e.target.elements.c.value.trim().toUpperCase();
    busy(e.submitter, async () => {
      // حساب مؤقت يحمل الطلب، ثم نستبدله بالحساب المرتبط بتيليغرام
      codeLogin.on = true;
      try {
        if (!auth.currentUser) await A.signInAnonymously(auth);
        const r = await useBotCode(auth.currentUser.uid, c);
        sessionStorage.removeItem('linkCode');
        if (r !== 'linked') await A.signInWithCustomToken(auth, r);
      } finally { codeLogin.on = false; }
    });
  };
}
export const codeLogin = { on: false };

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
