// حجب التطبيقات في التركيز العميق، في تطبيق أندرويد. الحجب نفسه في FocusGuard.java،
// وهذا الملف يخبره بما يُحجب ومتى، حسب الجلسة الجارية وحدها.
import { S, setting } from './store.js';
import { native, P } from './native.js';
import { focusWindows, clock } from './ops.js';

/** المحجوبة افتراضياً، وحزمها المعروفة (النسخة العادية والخفيفة). */
export const BLOCK = [
  { k: 'facebook', name: 'فيسبوك', pk: ['com.facebook.katana', 'com.facebook.lite'] },
  { k: 'messenger', name: 'ماسنجر', pk: ['com.facebook.orca', 'com.facebook.mlite'] },
  { k: 'instagram', name: 'إنستغرام', pk: ['com.instagram.android', 'com.instagram.lite'] },
  { k: 'tiktok', name: 'تيك توك', pk: ['com.zhiliaoapp.musically', 'com.ss.android.ugc.trill', 'com.zhiliaoapp.musically.go'] },
  { k: 'snapchat', name: 'سناب شات', pk: ['com.snapchat.android'] },
];
/** يزيل الطالب من الافتراضية تطبيقاً أو اثنين، بخمسين نجمة لكل واحد. */
export const FREE_MAX = 2, FREE_PRICE = 50;
/** أقصى عدد للتطبيقات التي يضيفها الطالب بنفسه. */
export const EXTRA_MAX = 30;

const ms = t => (t?.toMillis ? t.toMillis() : t instanceof Date ? t.getTime() : Number(t) || Date.now());
export const freeApps = () => S.me?.freeApps || [];
export const extraApps = () => setting('blockExtra') || [];

/** الحزم المحجوبة: الافتراضية عدا ما أزاله الطالب، ومعها ما أضافه. */
export function blockedPackages() {
  const free = freeApps();
  return [...new Set([...BLOCK.filter(a => !free.includes(a.k)).flatMap(a => a.pk), ...extraApps()])];
}

/** متى يُفتح المحجوب الآن: نهاية وقت الدراسة الجاري (بساعة الخادم)، وهل هي نهاية الجلسة. null خارج أوقات الدراسة. */
export function openAt(l = S.live, now = clock.now()) {
  if (!l || l.focus !== 'deep') return null;
  const w = focusWindows(l), i = w.findIndex(([a, b]) => now >= a && now < b);
  return i < 0 ? null : { at: w[i][1], last: i === w.length - 1 };
}

let last = '';
/**
 * يشغّل الحجب في جلسة التركيز العميق الجارية، ويوقفه في غيرها. يُستدعى عند كل تغير في الجلسة أو القوائم.
 * يأخذ الهاتف أوقات الدراسة كلها بساعته هو، فيحجب فيها وحدها ويفتح في الاستراحات وإن أُغلق مدار.
 * والوضع الصارم يمنع الإعدادات وإزالة التطبيقات في أوقات الدراسة، فلا يُوقف الحجب قبل النهاية.
 */
export function syncGuard() {
  if (!native || !P.Madar?.guard) return;
  const l = S.live, on = !!(l && l.focus === 'deep' && l.startedAt);
  const sec = t => Math.round((t - clock.offset) / 1000) * 1000;
  const windows = on ? focusWindows(l).map(([a, b]) => [sec(a), sec(b)]) : [];
  const until = on ? (windows.at(-1)?.[1] || ms(l.startedAt)) + 60_000 : 0;
  const apps = on ? blockedPackages() : [];
  const key = JSON.stringify([on, windows, apps]);
  if (key === last) return;
  last = key;
  P.Madar.guard({ on, apps, until, windows, strict: on }).catch(e => { last = ''; console.warn('guard', e?.message); });
}

/** هل فعّل الطالب خدمة الحجب في إعدادات الهاتف؟ على الموقع: لا يوجد حجب. */
export async function guardOn() {
  if (!native || !P.Madar?.guardStatus) return false;
  return (await P.Madar.guardStatus().catch(() => ({ enabled: false }))).enabled;
}
export const openGuardSettings = () => P.Madar.guardSettings();
/** التطبيقات المثبتة على الهاتف: [{pkg, label}]. */
export const installedApps = async () => (await P.Madar.apps()).apps || [];

// ---- تجهيز التركيز العميق ----
// لا يبدأ التركيز العميق في تطبيق أندرويد حتى تكتمل الصلاحيات التي يحتاجها الحجب ليعمل.
// كل صلاحية تظهر بحالتها وزر يفتح مكانها في الإعدادات، ويُعاد الفحص كلما رجع الطالب إلى مدار.
const OEM = {
  xiaomi: { name: 'شاومي', auto: 'في صفحة «التشغيل التلقائي» فعّل مدار. ومن «توفير البطارية» في معلومات التطبيق اختر «بلا قيود».', pop: 'في «أذونات أخرى» فعّل «عرض النوافذ المنبثقة أثناء التشغيل في الخلفية».' },
  oppo: { name: 'أوبو', auto: 'في صفحة مدار فعّل «السماح بالتشغيل التلقائي» و«السماح بالنشاط في الخلفية».', pop: 'فعّل «العرض فوق التطبيقات الأخرى» لمدار.' },
  vivo: { name: 'فيفو', auto: 'في «التشغيل التلقائي» أو «إدارة الخلفية» فعّل مدار.', pop: 'في أذونات مدار فعّل «عرض النوافذ المنبثقة في الخلفية».' },
  huawei: { name: 'هواوي', auto: 'في «تشغيل التطبيقات» أطفئ «الإدارة التلقائية» لمدار، ثم فعّل التشغيل التلقائي والتشغيل الثانوي والتشغيل في الخلفية.', pop: 'فعّل «النوافذ العائمة» أو «العرض فوق التطبيقات» لمدار.' },
};
const mine = () => { try { return JSON.parse(localStorage.getItem('madar.oem') || '{}'); } catch { return {}; } };
const confirmOem = (k, v) => localStorage.setItem('madar.oem', JSON.stringify({ ...mine(), [k]: v }));

/** حالة كل ما يحتاجه الحجب: { ready, items:[{k, title, desc, ok, self}] }. على الموقع جاهز دائماً، فلا حجب فيه. */
export async function focusState() {
  if (!native || !P.Madar) return { ready: true, items: [] };
  let c = P.Madar.focusCheck ? await P.Madar.focusCheck().catch(() => null) : null;
  if (!c) { // نسخة أقدم من التطبيق: يُفحص تفعيل الخدمة وحده
    const on = await guardOn();
    c = { access: on, alive: on, battery: true, notify: true, maker: '' };
  }
  const me = mine(), m = OEM[c.maker], items = [
    { k: 'access', title: 'إمكانية الوصول لخدمة مدار', ok: c.access && c.alive !== false,
      desc: c.access && c.alive === false ? 'الخدمة مفعّلة لكن الهاتف أوقفها. أطفئها ثم شغّلها من جديد.' : 'ليعرف مدار أي تطبيق فُتح، فيغطيه بشاشة الحجب في وقت الدراسة.', sideload: c.sideload && !c.access },
    { k: 'battery', title: 'استثناء مدار من تحسين البطارية', ok: !!c.battery, desc: 'حتى لا يوقف الهاتف خدمة الحجب أثناء الجلسة.' },
    { k: 'notify', title: 'الإشعارات', ok: !!c.notify, desc: 'لتنبيهك بنهاية الجلسة والاستراحة، وإن توقف الحجب.' },
  ];
  if (m) {
    items.push({ k: 'autostart', title: `التشغيل التلقائي (${m.name})`, ok: !!me.autostart, self: true, desc: m.auto });
    items.push({ k: 'popup', title: `النوافذ المنبثقة في الخلفية (${m.name})`, ok: typeof c.popup === 'boolean' ? c.popup : !!me.popup, self: typeof c.popup !== 'boolean', desc: m.pop });
  }
  return { ready: items.every(i => i.ok), items };
}

/** الإفصاح الذي يطلبه Google Play قبل تفعيل إمكانية الوصول لغرض غير مساعدة ذوي الإعاقة. */
async function disclose() {
  if (localStorage.getItem('madar.a11y') === '1') return true;
  const { sheet, html, $ } = await import('./ui.js');
  return new Promise(res => {
    let ok = false;
    const d = sheet('قبل تفعيل إمكانية الوصول', html`<div class="stack">
      <p class="lead">يستعمل مدار خدمة «إمكانية الوصول» (Accessibility Service) في جلسات التركيز العميق وحدها، لغرض واحد: أن يعرف اسم التطبيق الذي فُتح، فإن كان في قائمة الحجب يغطيه بشاشة مدار حتى الاستراحة أو نهاية الجلسة.</p>
      <ul class="steps sm"><li>لا يقرأ مدار ما على الشاشة ولا ما تكتبه، ولا كلمات المرور.</li><li>لا يجمع أي بيانات من هذه الخدمة، ولا يرسل شيئاً إلى أي مكان.</li><li>لا يعمل الحجب خارج جلسة التركيز العميق، وتستطيع إطفاء الخدمة متى شئت بعد الجلسة.</li></ul>
      <div class="row end"><button class="btn" data-close>لا أوافق</button><button class="btn pri" id="a11y-ok">أوافق، افتح الإعدادات</button></div></div>`);
    $('#a11y-ok', d).onclick = () => { ok = true; localStorage.setItem('madar.a11y', '1'); d.close(); };
    d.addEventListener('close', () => res(ok));
  });
}

async function openSetting(k) {
  if (k === 'access' && !(await disclose())) return;
  if (k === 'notify' && P.LocalNotifications) {
    const r = await P.LocalNotifications.requestPermissions().catch(() => null);
    if (r?.display === 'granted') return;
  }
  if (P.Madar.focusOpen) await P.Madar.focusOpen({ what: k });
  else if (k === 'access') await openGuardSettings();
  else if (k === 'notify') await P.Madar.settings();
}

/** شاشة التجهيز. تعيد true إن اكتملت الصلاحيات واختار الطالب المتابعة. */
export async function focusSetup({ go = 'متابعة' } = {}) {
  const { sheet, html, put, icon, $, $$, toast } = await import('./ui.js');
  return new Promise(res => {
    let ok = false, st = null;
    const d = sheet('جهّز التركيز العميق', html`<div class="stack fs"></div>`);
    const draw = () => {
      const left = st.items.filter(i => !i.ok).length;
      put($('.fs', d), html`<p class="mut sm">${left ? `بقي ${left === 1 ? 'إعداد واحد' : `${left} إعدادات`} حتى يعمل الحجب كما يجب. اضغط «فتح» وفعّله ثم ارجع إلى مدار، ويُعاد الفحص وحده.` : 'كل شيء جاهز: التطبيقات المحجوبة لن تُفتح في وقت الدراسة.'}</p>
        <div class="fs-list">${st.items.map(i => html`<div class="fs-i ${i.ok ? 'ok' : ''}">
          <span class="fs-st" aria-label="${i.ok ? 'مفعّل' : 'غير مفعّل'}">${icon(i.ok ? 'check' : 'x', 'sm')}</span>
          <div class="grow"><b>${i.title}</b><small>${i.desc}</small>
            ${i.sideload ? html`<div class="note sm fs-side"><b>أندرويد يمنع هذه الخطوة أولاً</b> لأن مدار مثبت من ملف APK خارج المتجر. افتح «معلومات التطبيق»، ثم القائمة ⋮ في الأعلى، واختر «السماح بالإعدادات المقيّدة»، ثم ارجع وفعّل الخدمة. <button class="lnk" data-open="details">معلومات التطبيق</button></div>` : ''}
            ${i.self && !i.ok ? html`<label class="chk sm"><input type="checkbox" data-self="${i.k}"><span>فعّلته</span></label>` : ''}</div>
          ${i.ok ? '' : html`<button class="btn s" data-open="${i.k}">فتح</button>`}</div>`)}</div>
        <button class="btn pri block" id="fs-go" ${left ? 'disabled' : ''}>${left ? 'أكمل الإعدادات أولاً' : go}</button>`);
      $$('[data-open]', d).forEach(b => { b.onclick = () => openSetting(b.dataset.open).catch(e => toast(e?.message || 'تعذر فتح الإعدادات.', true)); });
      $$('[data-self]', d).forEach(c => { c.onchange = () => { confirmOem(c.dataset.self, c.checked); check(); }; });
      $('#fs-go', d).onclick = () => { ok = true; d.close(); };
    };
    const check = async () => { st = await focusState(); if (d.open) draw(); };
    const vis = () => { if (!document.hidden) check(); };
    document.addEventListener('visibilitychange', vis);
    d.addEventListener('close', () => { document.removeEventListener('visibilitychange', vis); res(ok && !!st?.ready); });
    check();
  });
}

/** جاهز للتركيز العميق؟ إن لم يكن تُفتح شاشة التجهيز. */
export async function ensureFocusReady(go) {
  if ((await focusState()).ready) return true;
  return focusSetup({ go });
}

// إن أوقف الهاتف خدمة الحجب أثناء جلسة عميقة يظهر تنبيه فوراً، ومعه زر إعادة التفعيل
let lost = false, watching = 0;
async function watchTick() {
  const l = S.live;
  if (!native || !P.Madar?.guardStatus || !l || l.focus !== 'deep' || !l.startedAt || document.hidden) return;
  const s = await P.Madar.guardStatus().catch(() => null);
  const down = !!s && (!s.enabled || s.alive === false);
  if (!down) { lost = false; return; }
  if (lost) return;
  lost = true;
  const { choose } = await import('./ui.js');
  const r = await choose('توقف حجب التطبيقات', 'أوقف الهاتف خدمة الحجب في مدار أثناء جلستك، فلم تعد التطبيقات المحجوبة مقفلة. أعد تفعيلها لتبقى جلستك محمية.', [['fix', 'أعد التفعيل', 'pri'], ['later', 'لاحقاً']]);
  if (r === 'fix') { await focusSetup({ go: 'عد إلى الجلسة' }); lost = false; }
}
export function watchGuard() {
  if (!native || watching) return;
  watching = setInterval(watchTick, 15000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) watchTick(); });
}
