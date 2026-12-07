import { S, on, botOnline } from '../store.js';
import { auth, authApi as A } from '../fb.js';
import { APP } from '../config.js';
import { $, html, put, head, icon, busy, dateStr } from '../ui.js';
import { back } from '../parts.js';
import { useBotCode } from './auth.js';

export default async function (root, _a, { off }) {
  const draw = () => {
    const t = S.priv?.telegram, code = sessionStorage.getItem('linkCode') || '';
    put(root, html`${back('#/me', 'حسابي')}${head('ربط تيليغرام')}<div class="stack">${t ? html`<section class="card stack"><div class="row nw">${icon('check', 'ok')}<div><h2>حسابك مرتبط</h2><p class="mut">${t.username ? `@${t.username}` : t.name || ''}${t.at ? `، منذ ${dateStr(t.at)}` : ''}</p></div></div><p>نقاط تحديات البوت تُضاف إلى نجومك، وتنبيهاتك تصلك في تيليغرام. لفك الربط اضغط «تطبيق مدار» في البوت ثم «فك الربط».</p></section>`
      : html`<section class="card stack"><p>عند الربط تنتقل نقاطك في البوت إلى نجومك، وتشارك في تحدياته من التطبيق، وتصلك نتائجك في تيليغرام.</p><ol style="padding-inline-start:22px"><li>افتح البوت واضغط «تطبيق مدار».</li><li>اضغط «رمز الدخول».</li><li>اكتب الرمز هنا.</li></ol>
        ${botOnline() ? '' : html`<p class="note b">البوت غير متصل الآن. سيعمل الربط عند تشغيله.</p>`}<a class="btn" href="https://t.me/${APP.bot}?start=app" target="_blank" rel="noopener">${icon('tg', 'sm')}فتح البوت</a>
        <form class="form"><label class="fld"><span>الرمز</span><input name="c" dir="ltr" required minlength="8" maxlength="8" autocapitalize="characters" autocomplete="one-time-code" value="${code}"></label><button class="btn pri">ربط الحساب</button></form></section>`}</div>`);
    $('form', root)?.addEventListener('submit', e => {
      e.preventDefault();
      busy(e.submitter, async () => { const r = await useBotCode(S.uid, e.target.elements.c.value.trim().toUpperCase()); sessionStorage.removeItem('linkCode'); if (r !== 'linked') await A.signInWithCustomToken(auth, r); }, 'تم الربط.');
    });
  };
  draw();
  let was = !!S.priv?.telegram;
  off(on('priv', () => { if (!!S.priv?.telegram !== was) { was = !was; draw(); } }));
}
