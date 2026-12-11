import { S, on, botOnline } from '../store.js';
import { auth, authApi as A } from '../fb.js';
import { APP } from '../config.js';
import { OpError } from '../ops.js';
import { $, html, put, head, icon, busy, ask, dateStr } from '../ui.js';
import { back } from '../parts.js';
import { native } from '../native.js';

// الدخول إلى مدار برمز البوت فقط منذ 2.4، فكل حساب يعمل هنا مرتبط بتيليغرام ولا يُفك ربطه.
// Google طريق ثانٍ إلى الحساب نفسه، يربطه الطالب من هنا ويدخل به من الموقع.
const google = () => auth.currentUser?.providerData.find(p => p.providerId === 'google.com');

export default async function (root, _a, { off }) {
  const draw = () => {
    const t = S.priv?.telegram, g = google(), gg = APP.googleSignIn && !native;
    put(root, html`${back('#/me', 'حسابي')}${head('تيليغرام والدخول')}<div class="stack">
      <section class="card stack"><div class="row nw">${icon(t ? 'check' : 'tg', t ? 'ok' : '')}<div><h2>${t ? 'حسابك مرتبط بتيليغرام' : 'بانتظار الربط'}</h2><p class="mut">${t ? html`${t.username ? `@${t.username}` : t.name || ''}${t.at ? `، منذ ${dateStr(t.at)}` : ''}` : 'يكتمل الربط عندما يرد البوت.'}</p></div></div>
        <p>نقاط تحديات البوت تُضاف إلى نجومك، وتنبيهاتك تصلك في تيليغرام. الدخول إلى مدار برمز البوت فقط، فلا يُفك هذا الربط.</p>
        ${botOnline() ? '' : html`<p class="note b">البوت غير متصل الآن. رموز الدخول تعمل عند تشغيله.</p>`}</section>
      <section class="card stack"><h2>طرق الدخول</h2>
        <div class="li">${icon('tg')}<span class="grow">رمز من بوت مدار<small>اضغط «تطبيق مدار» ثم «رمز الدخول» في البوت، على أي جهاز.</small></span><span class="tag k">أساسي</span></div>
        ${gg ? html`<div class="li">${icon('user')}<span class="grow">حساب Google<small>${g ? `${g.email || ''}. تدخل به من موقع مدار.` : 'اربطه لتدخل به من الموقع دون رمز.'}</small></span>${g ? html`<button class="btn s" id="gun">فك</button>` : html`<button class="btn s pri" id="gin">ربط</button>`}</div>` : ''}
        <a class="btn" href="https://t.me/${APP.bot}?start=app" target="_blank" rel="noopener">${icon('tg', 'sm')}فتح البوت</a></section></div>`);
    $('#gin', root)?.addEventListener('click', e => busy(e.currentTarget, async () => {
      try { await A.linkWithPopup(auth.currentUser, new A.GoogleAuthProvider()); } catch (x) {
        if (x.code === 'auth/credential-already-in-use' || x.code === 'auth/email-already-in-use') throw new OpError('حساب Google هذا مستعمل في حساب آخر. اختر حساباً غيره.');
        throw x;
      }
      draw();
    }, 'رُبط حساب Google.'));
    $('#gun', root)?.addEventListener('click', async e => {
      const b = e.currentTarget;
      if (!(await ask('فك ربط Google؟', 'لن تستطيع الدخول به بعد الآن. يبقى الدخول برمز البوت.', 'فك الربط', true))) return;
      busy(b, async () => { await A.unlink(auth.currentUser, 'google.com'); draw(); }, 'فُك ربط Google.');
    });
  };
  draw();
  let was = JSON.stringify(S.priv?.telegram || null);
  off(on('priv', () => { const n = JSON.stringify(S.priv?.telegram || null); if (n !== was) { was = n; draw(); } }));
}
