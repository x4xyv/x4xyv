import { S, on, setting, saveSetting, liveAud } from '../store.js';
import { R, redeemGift, OpError } from '../ops.js';
import { GRADES, PROVINCES, levelOf } from '../econ.js';
import { APP } from '../config.js';
import { auth, authApi as A, db, doc, updateDoc, writeBatch, serverTimestamp } from '../fb.js';
import { $, $$, html, put, head, icon, busy, ask, form, toast, stars, share, copy, count, HOUR, hm, choose } from '../ui.js';
import { avatar, name, handle, handleTag, levelCard } from '../parts.js';
import { choosePhoto, removePhoto } from '../photo.js';
import { SOUNDS, play, pushState, pushRemote, enablePush, dropToken } from '../notify.js';
import { native, P as phone, APK, newerApk } from '../native.js';
import { AVATARS } from './auth.js';
import { pwa } from '../app.js';
import { LOOK, lookOf } from '../looks.js';
import { st as studyPrefs } from '../habits.js';

const hours = m => { const h = Math.floor(m / 60); return h ? `${h === 1 ? 'ساعة' : count(h, HOUR)}${m % 60 ? ' ونصف' : ''}` : 'نصف ساعة'; };
export default async function (root, _a, { off }) {
  const draw = () => {
    const p = S.me; if (!p) return;
    // تطبيق أندرويد يرسله البوت ملفاً. في التطبيق نفسه يظهر السطر عند وجود نسخة أحدث فقط
    const apk = () => { const up = newerApk(S.bot?.apk?.version); return native && !up ? '' : html`<a class="li" href="${APK}" target="_blank" rel="noopener">${icon('download')}<span class="grow">${up ? `تحديث إلى ${up}` : 'تطبيق أندرويد'}<small>${up ? 'نسخة جديدة في البوت' : 'يرسله لك البوت ملفاً جاهزاً للتثبيت'}</small></span>${icon('go', 'sm mut')}</a>`; };
    const lk = (h, i, t, x = '') => html`<a class="li" href="${h}">${icon(i)}<span class="grow">${t}${x ? html`<small>${x}</small>` : ''}</span>${icon('go', 'sm mut')}</a>`;
    const tog = (k, t, x) => html`<label class="li"><span class="grow">${t}<small>${x}</small></span><input type="checkbox" role="switch" data-k="${k}" ${setting(k) ? 'checked' : ''}></label>`;
    const snd = (k, t) => html`<label class="fld"><span>${t}</span><select data-snd="${k}">${Object.entries(SOUNDS).map(([i, s]) => html`<option value="${i}" ${setting(k) === i ? 'selected' : ''}>${s[0]}</option>`)}</select></label>`;
    const ps = pushState(), sv = studyPrefs();
    // إعدادات الدراسة الجديدة (2.6) في مفتاح واحد: settings.st
    const stTog = (k, t, x) => html`<label class="li"><span class="grow">${t}<small>${x}</small></span><input type="checkbox" role="switch" data-st="${k}" ${sv[k] ? 'checked' : ''}></label>`;
    put(root, html`${head('حسابي')}<div class="stack lg"><section class="card stack me-card"><div class="row nw"><button class="me-ph" id="ph" aria-label="تغيير الصورة الشخصية">${avatar(p, 'lg', S.uid)}<span class="me-cam">${icon('camera', 'sm')}</span></button><div class="grow"><h2>${name(p)}</h2>${handle(p) ? html`<button class="pf-hdl" id="tag" aria-label="نسخ المعرّف">${handleTag(p)}</button>` : ''}<p class="mut sm">${p.tg ? 'معرّفك في تيليغرام، ويتجدد إن غيّرته هناك' : S.priv?.telegram ? 'ليس لحسابك في تيليغرام معرّف، فيبقى رمزك في مدار' : 'دخول برمز البوت'}</p></div><button class="btn s" id="edit">${icon('edit', 'sm')}تعديل</button></div>
      <a class="me-sch" href="#/schools">${icon('school', 'sm')}<span class="grow">${p.schoolName || 'لم تنضم إلى مؤسسة'}</span><b>${p.schoolName ? 'تغيير' : 'انضمام'}</b></a>
      <div class="pf-total sm"><b class="n">${hm(p.totalSec || 0)}</b><span>مجموع ساعات دراستك</span></div>${levelCard(p)}<a class="btn s ghost" href="#/u/${S.uid}/view">${icon('eye', 'sm')}كيف يراك الآخرون</a></section>
      <section class="card stack"><h2>الخصوصية</h2><div class="pv-row"><span>من يرى جلساتي<small>في «يدرسون الآن»: اسمك ومادتك ووقتك</small></span><div class="ss-seg">${[['all', 'الجميع'], ['friends', 'أصدقائي'], ['none', 'لا أحد']].map(([k, t]) => html`<button data-aud="${k}" aria-pressed="${liveAud() === k}">${t}</button>`)}</div></div></section>
      <section class="card">${S.role ? lk('#/admin', 'shield', 'لوحة الإدارة') : ''}${lk('#/link', 'tg', 'تيليغرام والدخول', S.priv?.telegram ? 'مرتبط' : 'بانتظار الربط')}${lk('#/stats', 'star', 'سجل النجوم والإحصائيات')}${lk('#/commit', 'shield', 'الإجازات والإنذارات')}${lk('#/parent', 'users', 'متابعة ولي الأمر')}<button class="li" id="gift">${icon('gift')}<span class="grow">استلام هدية برمز</span></button>${lk('#/support', 'help', 'الدعم والأسئلة الشائعة')}</section>
      <section class="card stack"><h2>الدراسة</h2><label class="fld"><span>هدفك اليومي: <b id="gl">${hours(setting('goalMin'))}</b></span><input type="range" id="goal" min="30" max="900" step="30" value="${setting('goalMin')}"></label>${lk('#/block', 'ban', 'حجب التطبيقات', 'في جلسة التركيز العميق')}
        ${stTog('goal', 'هدف الجلسة', 'سطر «ماذا ستنجز؟» قبل البدء، وسؤال «هل أنجزته؟» بعد الحفظ')}
        ${stTog('clap', 'التشجيع في «يدرسون الآن»', 'يصفّق لك الطلاب أثناء جلستك، وترى العدد بعد الحفظ')}
        ${stTog('pvd', 'المخطط والمنجز', 'في الإحصائيات: ساعات كل مادة في جدولك مقابل ما درسته')}</section>
      <section class="card">${lk('#/themes', 'palette', 'الثيمات', `${LOOK[lookOf(S.priv?.settings)].name}. أربعة عشر ثيماً مجانياً`)}${lk('#/shop/theme', 'clock', 'ألوان المؤقت', 'من المتجر')}</section>
      <section class="card stack"><h2>الأصوات والتنبيهات</h2><div class="g2">${snd('sound', 'صوت نهاية الجلسة')}${snd('breakSound', 'صوت الاستراحة')}</div><label class="fld"><span>مستوى الصوت</span><input type="range" id="vol" min="0" max="100" value="${setting('volume')}"></label>${tog('vibrate', 'الاهتزاز', 'مع منبّه نهاية الجلسة')}${tog('remind', 'تذكير الدراسة', 'يرسله البوت مساءً إذا لم تدرس ذلك اليوم')}
        <div class="pv-row"><span>تذكير قبل موعدك<small>${sv.rm === 'smart' ? 'قبل وقتك المعتاد بربع ساعة، يتعلمه من آخر أسبوعين لكل يوم' : sv.rm === 'fixed' ? 'كل يوم قبل الوقت الذي تختاره بربع ساعة' : 'لا تذكير قبل الدراسة'}${native ? '' : '. في تطبيق أندرويد'}</small></span>
          <div class="ss-seg">${[['smart', 'ذكي'], ['fixed', 'وقت ثابت'], ['off', 'إيقاف']].map(([k, t]) => html`<button data-rm="${k}" aria-pressed="${sv.rm === k}">${t}</button>`)}</div></div>
        ${sv.rm === 'fixed' ? html`<label class="fld"><span>موعد دراستك</span><input type="time" id="rmt" value="${sv.rt}"></label>` : ''}
        ${ps === 'granted' ? html`<p class="ok">${icon('check', 'sm')} ${pushRemote() ? 'إشعارات الهاتف مفعّلة.' : 'منبّه الجلسات يعمل وإن أغلقت التطبيق. رسائل البوت تجدها في التبليغات.'}</p>` : ps === 'none' ? html`<p class="mut">هذا المتصفح لا يدعم الإشعارات. على iPhone أضف التطبيق إلى الشاشة الرئيسية أولاً.</p>` : ps === 'denied' ? html`<p class="mut">${native ? 'الإشعارات متوقفة من إعدادات الهاتف، فلن يرن منبّه الجلسة والتطبيق مغلق.' : 'الإشعارات محظورة من إعدادات المتصفح. اسمح بها للموقع ثم أعد فتحه.'}</p>` : html`<button class="btn" id="push">${icon('bell', 'sm')}تفعيل إشعارات الهاتف</button>`}${native && ps !== 'default' ? html`<button class="btn s" id="sys">نغمة الإشعارات وإعداداتها في الهاتف</button>` : ''}</section>
      <section class="card">${apk()}${pwa.install ? html`<button class="li" id="ins">${icon('plus')}<span class="grow">تثبيت التطبيق على الجهاز</span></button>` : ''}<button class="li" id="inv">${icon('share')}<span class="grow">دعوة صديق</span></button><a class="li" href="/policy.html">${icon('file')}<span class="grow">القواعد وسياسة الخصوصية</span></a></section>
      <section class="card"><button class="li" id="out">${icon('out')}<span class="grow">تسجيل الخروج</span></button><button class="li badc" id="del">${icon('trash')}<span class="grow">حذف الحساب نهائياً<small>يحذف ملفك وكل بياناتك من مدار، ولا يمكن التراجع</small></span></button></section>
      <p class="mut sm" style="text-align:center">${APP.name}، الإصدار ${APP.version}</p></div>`);
    const $r = q => $(q, root);
    $r('#tag')?.addEventListener('click', () => copy(handle(p)));
    // من يرى جلساتي: يُحفظ للجلسات القادمة، ويُطبَّق على الجلسة الجارية إن وُجدت
    $$('[data-aud]', root).forEach(b => { b.onclick = () => busy(b, async () => {
      const a = b.dataset.aud;
      await saveSetting({ liveAud: a, pub: a === 'all' });
      if (S.live) await updateDoc(R.live(S.uid), a === 'friends' ? { pub: false, aud: 'friends' } : { pub: a === 'all', aud: 'all' });
      draw();
    }, 'حُفظ.'); });
    $r('#ph').onclick = () => photo();
    $$('[data-k]', root).forEach(c => { c.onchange = () => busy(null, () => saveSetting({ [c.dataset.k]: c.checked })); });
    const saveSt = v => busy(null, () => saveSetting({ st: { ...(setting('st') || {}), ...v } }));
    $$('[data-st]', root).forEach(c => { c.onchange = () => saveSt({ [c.dataset.st]: c.checked }); });
    $$('[data-rm]', root).forEach(b => { b.onclick = () => saveSt({ rm: b.dataset.rm }).then(draw); });
    $r('#rmt')?.addEventListener('change', e => { if (e.target.value) saveSt({ rt: e.target.value }); });
    $$('[data-snd]', root).forEach(s => { s.onchange = () => { play(s.value); busy(null, () => saveSetting({ [s.dataset.snd]: s.value })); }; });
    $r('#goal').oninput = e => { $r('#gl').textContent = hours(Number(e.target.value)); };
    $r('#goal').onchange = e => busy(null, () => saveSetting({ goalMin: Number(e.target.value) }));
    $r('#vol').onchange = e => busy(null, () => saveSetting({ volume: Number(e.target.value) })).then(() => play(setting('sound')));
    $r('#push')?.addEventListener('click', e => busy(e.currentTarget, async () => { const r = await enablePush(); if (r !== 'granted') throw new OpError(r === 'denied' ? `رُفض الإذن. غيّره من إعدادات ${native ? 'الهاتف' : 'المتصفح'}.` : 'تعذر تفعيل الإشعارات على هذا الجهاز.'); draw(); }, 'فُعّلت الإشعارات.'));
    $r('#sys')?.addEventListener('click', () => phone.Madar.settings());
    $r('#ins')?.addEventListener('click', async () => { await pwa.install.prompt(); pwa.install = null; draw(); });
    $r('#inv').onclick = () => share(`انضم إليّ في ${APP.name}. ابحث عني بـ ${handle(p)}`);
    $r('#gift').onclick = () => form('استلام هدية', [{ k: 'c', label: 'رمز الهدية', min: 10, max: 10, ltr: true }], 'استلام', async v => toast(`أُضيفت ${stars(await redeemGift(S.uid, v.c.toUpperCase()))} إلى رصيدك.`));
    $r('#edit').onclick = edit;
    $r('#out').onclick = async () => { if (!(await ask('تسجيل الخروج؟', 'تعود إلى حسابك متى شئت برمز جديد من بوت مدار.', 'خروج'))) return; await dropToken(); A.signOut(auth); };
    $r('#del').onclick = remove;
  };
  // الصورة الشخصية من الجهاز، أو إزالتها والعودة إلى الرمز
  const photo = async () => {
    const v = S.me.photo ? await choose('الصورة الشخصية', 'تظهر لكل الطلاب مكان رمزك. اختر صورة لائقة، والمشرفون يحذفون المخالف.', [['n', 'صورة جديدة من جهازك', 'pri'], ['x', 'إزالة الصورة', 'danger']]) : 'n';
    if (v === 'x') return busy($('#ph', root), () => removePhoto(S.uid), 'أُزيلت الصورة.');
    if (v !== 'n') return;
    busy($('#ph', root), () => choosePhoto(S.uid)).then(v => v > 0 && toast('حُفظت صورتك.'));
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
