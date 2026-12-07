import { S, on, setting, saveSetting } from '../store.js';
import { R, redeemGift, OpError } from '../ops.js';
import { GRADES, PROVINCES, levelOf } from '../econ.js';
import { APP } from '../config.js';
import { auth, authApi as A, db, doc, updateDoc, writeBatch, serverTimestamp } from '../fb.js';
import { $, $$, html, put, head, icon, busy, ask, form, toast, stars, share, copy, count, HOUR } from '../ui.js';
import { avatar, name } from '../parts.js';
import { SOUNDS, play, pushState, pushRemote, enablePush, dropToken } from '../notify.js';
import { native, P as phone } from '../native.js';
import { AVATARS } from './auth.js';
import { applyTheme, pwa } from '../app.js';

const hours = m => { const h = Math.floor(m / 60); return h ? `${h === 1 ? 'ساعة' : count(h, HOUR)}${m % 60 ? ' ونصف' : ''}` : 'نصف ساعة'; };
export default async function (root, _a, { off }) {
  const draw = () => {
    const p = S.me, u = S.user; if (!p) return;
    const lk = (h, i, t, x = '') => html`<a class="li" href="${h}">${icon(i)}<span class="grow">${t}${x ? html`<small>${x}</small>` : ''}</span>${icon('go', 'sm mut')}</a>`;
    const tog = (k, t, x) => html`<label class="li"><span class="grow">${t}<small>${x}</small></span><input type="checkbox" role="switch" data-k="${k}" ${setting(k) ? 'checked' : ''}></label>`;
    const snd = (k, t) => html`<label class="fld"><span>${t}</span><select data-snd="${k}">${Object.entries(SOUNDS).map(([i, s]) => html`<option value="${i}" ${setting(k) === i ? 'selected' : ''}>${s[0]}</option>`)}</select></label>`;
    const ps = pushState();
    put(root, html`${head('حسابي')}<div class="stack lg"><section class="card row sb"><div class="row nw">${avatar(p, 'lg')}<div><h2>${name(p)}</h2><p class="mut">المستوى ${levelOf(p.totalSec).n}، رمزك <button class="n gold" id="tag">${p.tag}</button></p><p class="mut sm">${u.isAnonymous ? 'حساب ضيف' : u.email || 'دخول عبر تيليغرام'}</p></div></div><button class="btn" id="edit">${icon('edit', 'sm')}تعديل الملف</button></section>
      ${u.isAnonymous ? html`<section class="note b stack"><span>حساب الضيف يضيع إذا ${native ? 'حذفت التطبيق' : 'مسحت بيانات المتصفح'}. أضف بريداً لتحتفظ به.</span><button class="btn pri s" id="up">حفظ الحساب ببريد</button></section>` : ''}
      <section class="card">${S.role ? lk('#/admin', 'shield', 'لوحة الإدارة') : ''}${lk('#/link', 'tg', 'تيليغرام', S.priv?.telegram ? 'مرتبط' : 'غير مرتبط')}${lk('#/stats', 'star', 'سجل النجوم والإحصائيات')}${lk('#/commit', 'shield', 'الإجازات والإنذارات')}${lk('#/parent', 'users', 'متابعة ولي الأمر')}<button class="li" id="gift">${icon('gift')}<span class="grow">استلام هدية برمز</span></button>${lk('#/support', 'help', 'الدعم والأسئلة الشائعة')}</section>
      <section class="card stack"><h2>الدراسة</h2><label class="fld"><span>هدفك اليومي: <b id="gl">${hours(setting('goalMin'))}</b></span><input type="range" id="goal" min="30" max="900" step="30" value="${setting('goalMin')}"></label>${tog('pub', 'أظهرني في «يدرسون الآن»', 'يرى الطلاب اسمك ومادتك أثناء الجلسة')}</section>
      <section class="card stack"><h2>المظهر</h2><div class="seg" style="margin:0">${[['dark', 'moon', 'داكن'], ['light', 'sun', 'فاتح'], ['auto', 'gear', 'حسب الجهاز']].map(([k, i, t]) => html`<button data-th="${k}" aria-selected="${setting('theme') === k}">${icon(i, 'sm')} ${t}</button>`)}</div><a class="btn s" href="#/shop/theme">ثيمات المؤقت</a></section>
      <section class="card stack"><h2>الأصوات والتنبيهات</h2><div class="g2">${snd('sound', 'صوت نهاية الجلسة')}${snd('breakSound', 'صوت الاستراحة')}</div><label class="fld"><span>مستوى الصوت</span><input type="range" id="vol" min="0" max="100" value="${setting('volume')}"></label>${tog('vibrate', 'الاهتزاز', 'مع منبّه نهاية الجلسة')}${tog('remind', 'تذكير الدراسة', 'يرسله البوت مساءً إذا لم تدرس ذلك اليوم')}
        ${ps === 'granted' ? html`<p class="ok">${icon('check', 'sm')} ${pushRemote() ? 'إشعارات الهاتف مفعّلة.' : 'منبّه الجلسات يعمل وإن أغلقت التطبيق. رسائل البوت تجدها في التبليغات.'}</p>` : ps === 'none' ? html`<p class="mut">هذا المتصفح لا يدعم الإشعارات. على iPhone أضف التطبيق إلى الشاشة الرئيسية أولاً.</p>` : ps === 'denied' ? html`<p class="mut">${native ? 'الإشعارات متوقفة من إعدادات الهاتف، فلن يرن منبّه الجلسة والتطبيق مغلق.' : 'الإشعارات محظورة من إعدادات المتصفح. اسمح بها للموقع ثم أعد فتحه.'}</p>` : html`<button class="btn" id="push">${icon('bell', 'sm')}تفعيل إشعارات الهاتف</button>`}${native && ps !== 'default' ? html`<button class="btn s" id="sys">نغمة الإشعارات وإعداداتها في الهاتف</button>` : ''}</section>
      <section class="card">${pwa.install ? html`<button class="li" id="ins">${icon('plus')}<span class="grow">تثبيت التطبيق على الجهاز</span></button>` : ''}<button class="li" id="inv">${icon('share')}<span class="grow">دعوة صديق</span></button><a class="li" href="/policy.html">${icon('file')}<span class="grow">القواعد وسياسة الخصوصية</span></a><button class="li" id="out">${icon('out')}<span class="grow">تسجيل الخروج</span></button><button class="li badc" id="del">${icon('trash')}<span class="grow">حذف الحساب</span></button></section>
      <p class="mut sm" style="text-align:center">${APP.name}، الإصدار ${APP.version}</p></div>`);
    const $r = q => $(q, root);
    $r('#tag').onclick = () => copy(p.tag);
    $$('[data-k]', root).forEach(c => { c.onchange = () => busy(null, () => saveSetting({ [c.dataset.k]: c.checked })); });
    $$('[data-snd]', root).forEach(s => { s.onchange = () => { play(s.value); busy(null, () => saveSetting({ [s.dataset.snd]: s.value })); }; });
    $$('[data-th]', root).forEach(b => { b.onclick = () => busy(null, () => saveSetting({ theme: b.dataset.th }).then(applyTheme)); });
    $r('#goal').oninput = e => { $r('#gl').textContent = hours(Number(e.target.value)); };
    $r('#goal').onchange = e => busy(null, () => saveSetting({ goalMin: Number(e.target.value) }));
    $r('#vol').onchange = e => busy(null, () => saveSetting({ volume: Number(e.target.value) })).then(() => play(setting('sound')));
    $r('#push')?.addEventListener('click', e => busy(e.currentTarget, async () => { const r = await enablePush(); if (r !== 'granted') throw new OpError(r === 'denied' ? `رُفض الإذن. غيّره من إعدادات ${native ? 'الهاتف' : 'المتصفح'}.` : 'تعذر تفعيل الإشعارات على هذا الجهاز.'); draw(); }, 'فُعّلت الإشعارات.'));
    $r('#sys')?.addEventListener('click', () => phone.Madar.settings());
    $r('#ins')?.addEventListener('click', async () => { await pwa.install.prompt(); pwa.install = null; draw(); });
    $r('#inv').onclick = () => share(`انضم إليّ في ${APP.name}. رمزي: ${p.tag}`);
    $r('#gift').onclick = () => form('استلام هدية', [{ k: 'c', label: 'رمز الهدية', min: 10, max: 10, ltr: true }], 'استلام', async v => toast(`أُضيفت ${stars(await redeemGift(S.uid, v.c.toUpperCase()))} إلى رصيدك.`));
    $r('#up')?.addEventListener('click', () => form('حفظ الحساب', [{ k: 'e', label: 'البريد الإلكتروني', type: 'email', ltr: true }, { k: 'p', label: 'كلمة المرور', type: 'password', min: 6, ltr: true }], 'حفظ', async v => { await A.linkWithCredential(auth.currentUser, A.EmailAuthProvider.credential(v.e, v.p)); S.user = auth.currentUser; draw(); }));
    $r('#edit').onclick = edit;
    $r('#out').onclick = async e => { if (u.isAnonymous && !(await ask('تسجيل الخروج؟', 'هذا حساب ضيف، ولن تستطيع العودة إليه بعد الخروج.', 'خروج', true))) return; await dropToken(); A.signOut(auth); };
    $r('#del').onclick = remove;
  };
  const edit = () => {
    const p = S.me; let av = p.avatar;
    const d = form('تعديل الملف', [{ k: 'name', label: 'الاسم', min: 2, max: 40, val: p.name }, { k: 'bio', label: 'نبذة', type: 'area', rows: 2, max: 160, req: false, val: p.bio }, { k: 'grade', label: 'المرحلة', type: 'select', req: false, opts: [['', 'غير محددة'], ...GRADES], val: p.grade }, { k: 'branch', label: 'الفرع', type: 'select', req: false, opts: [['', 'دون فرع'], 'العلمي', 'الأدبي', 'الأحيائي', 'التطبيقي', 'المهني'], val: p.branch }, { k: 'province', label: 'المحافظة', type: 'select', req: false, opts: [['', 'غير محددة'], ...PROVINCES], val: p.province }], 'حفظ', v => updateDoc(R.profile(S.uid), { ...v, avatar: av }));
    const box = document.createElement('div'); box.className = 'chips';
    put(box, AVATARS.map(a => html`<button type="button" class="chip" data-a="${a}" aria-pressed="${a === av}" aria-label="صورة ${a}">${a}</button>`));
    $('form', d).prepend(box);
    $$('[data-a]', box).forEach(b => { b.onclick = () => { av = b.dataset.a; $$('[data-a]', box).forEach(x => x.setAttribute('aria-pressed', x === b)); }; });
  };
  async function remove() {
    if (S.live) { toast('أنهِ الجلسة الجارية أولاً.', true); return; }
    if (!(await ask('حذف الحساب نهائياً؟', 'تُفقد نجومك وساعاتك ومشترياتك. يختفي ملفك الآن، ويمسح البوت بقية بياناتك في أول دورة عمل له. لا يمكن التراجع.', 'حذف حسابي', true))) return;
    const u = auth.currentUser, uid = S.uid;
    busy($('#del', root), async () => {
      // Firebase يشترط دخولاً حديثاً لحذف الحساب، فنتأكد قبل مسح أي شيء
      const t = await u.getIdTokenResult();
      if (Date.now() - Date.parse(t.authTime) > 4 * 60_000) throw Object.assign(new Error(), { code: 'auth/requires-recent-login' });
      const b = writeBatch(db);
      b.set(doc(db, 'deletions', uid), { at: serverTimestamp() });
      if (!S.me.schoolId && !S.me.banned) b.delete(R.profile(uid));
      b.update(R.user(uid), { fcmTokens: [] });
      await b.commit();
      await A.deleteUser(u);
    });
  }
  draw(); off(on('me priv role', () => { if (!document.querySelector('dialog[open]') && document.activeElement?.type !== 'range') draw(); }));
}
