// التحكم بالتطبيق (config/ctl) والتحكم بالبوت.
// البوت ينشر حالته في botState فتفتح اللوحة فوراً، والأوامر تُكتب في botCmds وينفذها. إن كان نائماً تنتظره وتظهر في قائمة.
import { S, on, botOnline } from '../store.js';
import { OpError, clock } from '../ops.js';
import { db, doc, collection, query, where, setDoc, addDoc, deleteDoc, onSnapshot, serverTimestamp } from '../fb.js';
import { $, $$, esc, html, raw, put, empty, icon, form, field, readForm, sheet, busy, ask, choose, num, hm, mmss, timeStr, ago, toast, errText, dots, count } from '../ui.js';
import { FEATURES, featureState } from '../features.js';
import { shrink } from '../local.js';
import { channel, testKey } from '../yt.js';
import { parseChannel } from './tube.js';

const BASE = { off: [], soon: [], maint: false, maintMsg: '', closed: false, ytKey: '', ytSafe: 'strict', ytEdu: false, ytChannels: [], tgView: 'page' };
const FT = { on: 'ظاهر', off: 'مخفي', soon: 'يضاف لاحقاً' };
const sw = (id, label, on, hint = '') => html`<label class="li"><span class="grow">${label}${hint ? html`<small>${hint}</small>` : ''}</span><input type="checkbox" role="switch" data-sw="${id}" ${on ? 'checked' : ''}></label>`;
/** يحفظ المفتاح فور تبديله، ويعيده كما كان إن رُفض. */
const bindSw = (c, fn) => $$('[data-sw]', c).forEach(x => { x.onchange = async () => { x.disabled = true; if (await busy(null, () => fn(x.dataset.sw, x.checked)) === undefined) x.checked = !x.checked; x.disabled = false; }; });
const click = (b, q, fn) => $$(q, b).forEach(x => { x.onclick = () => fn(x); });

// ---- التطبيق ----
export async function appPanel(c, log) {
  const cur = () => Object.fromEntries(Object.keys(BASE).map(k => [k, S.ctl?.[k] ?? BASE[k]]));
  const save = async (patch, act, detail = '') => { await setDoc(doc(db, 'config', 'ctl'), { ...cur(), ...patch }); await log(act, 'التطبيق', detail); };
  const draw = () => {
    const x = cur();
    put(c, html`<div class="stack lg"><section class="card"><h2>تشغيل التطبيق</h2>${sw('maint', 'وضع الصيانة', x.maint, 'يغلق الأقسام أمام الطلاب. الجلسات الجارية تُحفظ، وفريق الإدارة يدخل.')}${sw('closed', 'إيقاف التسجيل الجديد', x.closed, 'من لديه حساب يدخل كالمعتاد.')}
        <div class="li"><span class="grow">رسالة الصيانة<small>${x.maintMsg || 'الرسالة الافتراضية'}</small></span><button class="btn s" id="mm">تعديل</button></div></section>
      <section class="card"><h2>أزرار التطبيق</h2><p class="mut sm">لكل زر ثلاث حالات: ظاهر ويعمل، أو مخفي من كل مكان، أو ظاهر يعرض «يضاف لاحقاً بالتحديثات القادمة» عند الضغط. يتغير عند الطلاب فوراً، وفريق الإدارة يرى كل الأقسام.</p><div class="swg">${Object.entries(FEATURES).map(([k, t]) => html`<label class="li"><span class="grow">${t}</span><select data-ft="${k}" style="width:auto">${Object.entries(FT).map(([v, l]) => html`<option value="${v}" ${featureState(k) === v ? 'selected' : ''}>${l}</option>`)}</select></label>`)}</div></section>
      <section class="card stack"><h2>قناة تيليغرام في التطبيق</h2>
        <label class="li"><span class="grow">طريقة العرض<small>${x.tgView === 'list' ? 'قائمة مختصرة: تاريخ كل منشور ونوعه، وكل منشور يُفتح في تيليغرام.' : 'صفحة القناة كاملة داخل التطبيق (المعاينة العامة t.me/s).'}</small></span><select id="tv" style="width:auto"><option value="page" ${x.tgView !== 'list' ? 'selected' : ''}>صفحة القناة</option><option value="list" ${x.tgView === 'list' ? 'selected' : ''}>قائمة مختصرة</option></select></label>
        <details><summary>الاختبار المطلوب قبل الاعتماد</summary><ol><li>في تطبيق أندرويد افتح «التبليغات» ثم «قناة التليجرام».</li><li>اختر منشوراً قديماً لا يشاهده أحد الآن، واكتب عدد مشاهداته من تيليغرام.</li><li>مرّر إليه في صفحة القناة داخل مدار وانتظر ثوانيَ، ثم أعد فتحه في تيليغرام من حساب آخر وقارن العدد.</li><li>إن زاد العداد أبقِ «صفحة القناة». وإن لم يزد اختر «قائمة مختصرة».</li></ol><p class="mut sm">تيليغرام لا يضمن رسمياً احتساب مشاهدات صفحة المعاينة، لذلك يُختبر على هاتف حقيقي.</p></details></section>
      <section class="card"><h2>يوتيوب</h2><div class="li"><span class="grow">مفتاح البحث<small>${x.ytKey ? html`مضاف، ينتهي بـ <bdi>${x.ytKey.slice(-4)}</bdi>` : 'غير مضاف. البحث متوقف.'}</small></span><button class="btn s ${x.ytKey ? '' : 'pri'}" id="yk">${x.ytKey ? 'تغيير' : 'إضافة'}</button></div>
        <details><summary>كيف أحصل على المفتاح؟</summary><ol><li>افتح <a href="https://console.cloud.google.com/apis/library/youtube.googleapis.com?project=x4xyv-b2abb" target="_blank" rel="noopener">صفحة YouTube Data API v3</a> في مشروع التطبيق واضغط Enable.</li><li>من <a href="https://console.cloud.google.com/apis/credentials?project=x4xyv-b2abb" target="_blank" rel="noopener">Credentials</a> اختر Create credentials ثم API key.</li><li>في قيود المفتاح: Websites، وأضف <span class="ltr">${location.origin}/*</span>، وفي API restrictions اختر YouTube Data API v3 وحدها.</li><li>انسخ المفتاح إلى هنا.</li></ol><p class="mut sm">الحصة المجانية نحو 100 بحث يومياً للتطبيق كله. فتح القنوات والقوائم لا يكاد يستهلك منها.</p></details>
        <div class="li"><span class="grow">فئة التعليم فقط<small>بحث الفيديوهات في يوتيوب مدار محصور دائماً في فئة «التعليم».</small></span>${icon('lock', 'sm')}</div>
        <label class="li"><span class="grow">البحث الآمن</span><select id="ys" style="width:auto">${[['strict', 'صارم'], ['moderate', 'متوسط'], ['none', 'متوقف']].map(([v, t]) => html`<option value="${v}" ${v === x.ytSafe ? 'selected' : ''}>${t}</option>`)}</select></label></section>
      <section class="card"><div class="row sb"><h2>قنوات يوتيوب مدار</h2><button class="btn s pri" id="yc" ${x.ytChannels.length >= 12 ? 'disabled' : ''}>${icon('plus', 'sm')}قناة</button></div>${x.ytChannels.map(r => html`<div class="li"><a class="grow" href="#/tube/ch/${encodeURIComponent(r)}"><bdi data-yn="${r}">${r}</bdi></a><button class="ib" data-yd="${r}" aria-label="إزالة">${icon('trash', 'sm')}</button></div>`)}${x.ytChannels.length ? '' : html`<p class="mut">أضف قنوات المدرسين ليظهر جديدها لكل الطلاب.</p>`}</section></div>`);
    if (x.ytKey) $$('[data-yn]', c).forEach(e => channel(e.dataset.yn).then(v => { if (v) e.textContent = v.title; }).catch(() => {}));
    bindSw(c, async (id, on) => {
      const n = cur();
      if (id === 'maint' && on && !(await ask('تشغيل وضع الصيانة؟', 'يتوقف التطبيق عند كل الطلاب حتى تطفئه.', 'تشغيل', true))) throw new OpError('لم يتغير شيء.');
      await save({ [id]: on }, { maint: 'وضع الصيانة', closed: 'إيقاف التسجيل', ytEdu: 'تعليم فقط' }[id], on ? 'تشغيل' : 'إيقاف'); toast('حُفظ.');
    });
    $$('[data-ft]', c).forEach(s => {
      s.onchange = () => busy(null, async () => {
        const k = s.dataset.ft, v = s.value, n = cur(), off = n.off.filter(x => x !== k), soon = n.soon.filter(x => x !== k);
        if (v === 'off') off.push(k); else if (v === 'soon') soon.push(k);
        await save({ off, soon }, 'حالة زر', `${FEATURES[k]}: ${FT[v]}`);
      }, `${FEATURES[s.dataset.ft]}: ${FT[s.value]}`).then(r => { if (r === undefined) s.value = featureState(s.dataset.ft); });
    });
    $('#mm', c).onclick = () => form('رسالة الصيانة', [{ k: 'm', label: 'تظهر للطلاب أثناء الصيانة', type: 'area', rows: 3, max: 300, req: false, val: x.maintMsg }], 'حفظ', async v => { await save({ maintMsg: v.m }, 'رسالة الصيانة', v.m); draw(); });
    $('#yk', c).onclick = () => form('مفتاح YouTube Data API', [{ k: 'key', label: 'المفتاح', ltr: true, max: 80, req: false, val: x.ytKey, hint: 'يُجرَّب قبل الحفظ. اتركه فارغاً لإيقاف البحث.' }], 'تجربة وحفظ', async v => {
      if (v.key && !/^[\w-]{20,80}$/.test(v.key)) throw new OpError('هذا لا يشبه مفتاح Google. انسخه كاملاً دون فراغات.');
      if (v.key) await testKey(v.key);
      await save({ ytKey: v.key }, 'مفتاح يوتيوب', v.key ? 'تغيير' : 'إزالة'); toast(v.key ? 'المفتاح يعمل. البحث متاح الآن.' : 'أُوقف البحث.'); draw();
    });
    $('#ys', c).onchange = e => busy(null, () => save({ ytSafe: e.target.value }, 'البحث الآمن', e.target.value), 'حُفظ.');
    $('#tv', c).onchange = e => busy(null, () => save({ tgView: e.target.value }, 'عرض قناة تيليغرام', e.target.value === 'list' ? 'قائمة مختصرة' : 'صفحة القناة'), 'حُفظ.').then(draw);
    $('#yc', c).onclick = () => form('إضافة قناة', [{ k: 'u', label: 'رابط القناة أو معرّفها', ltr: true, ph: '@name', max: 200 }], 'إضافة', async v => {
      let ref = parseChannel(v.u);
      if (x.ytKey) { const ch = await channel(ref); if (!ch) throw new OpError('لم أجد هذه القناة.'); ref = ch.id; }
      if (x.ytChannels.includes(ref)) throw new OpError('القناة مضافة.');
      await save({ ytChannels: [...cur().ytChannels, ref] }, 'إضافة قناة يوتيوب', ref); draw();
    });
    $$('[data-yd]', c).forEach(b => { b.onclick = async () => { if (await busy(b, () => save({ ytChannels: cur().ytChannels.filter(r => r !== b.dataset.yd) }, 'إزالة قناة يوتيوب', b.dataset.yd))) draw(); }; });
  };
  draw();
}

// ---- الأوامر ----
// آخر حالة معروفة ومستخدمو البوت وأوامري التي لم تُنفذ. تبقى بين الأقسام فلا ننتظر عند كل تنقل
const L = { st: null, users: null, pend: [] }, mine = new Set();
// لا معنى لتنفيذها متأخرة، فتُسحب إن لم يرد البوت. القائمة نفسها في البوت (QUICK)
const QUICK = new Set(['state', 'users', 'round', 'job', 'backup', 'zero', 'wipe', 'import', 'restart']);
const ACT = { set: 'إعداد', timing: 'مدد التحدي', slots: 'أوقات التحديات', text: 'نص', button: 'اسم زر', menu: 'قائمة البوت', sub: 'الاشتراك الإجباري', channel: 'قنوات النشر', broadcast: 'إذاعة', push: 'إشعار للطلاب', user: 'إجراء على مستخدم', room_del: 'حذف غرفة' };

// العمليات الخطيرة على البوت تُسجَّل في سجل عمليات المالك بعد تنفيذها
const DANGER = { broadcast: 'إذاعة', push: 'إشعار لكل الطلاب', zero: 'تصفير نقاط البوت', wipe: 'مسح بيانات البوت', import: 'استيراد مستخدمين', restart: 'إعادة تشغيل البوت', room_del: 'حذف غرفة', user: 'إجراء على مستخدم البوت', round: 'تحدٍّ' };
function logDanger(act, a = {}) {
  if (!DANGER[act] || (act === 'round' && a.do !== 'cancel') || (act === 'user' && !['ban', 'unban', 'admin', 'unadmin', 'points'].includes(a.do))) return;
  const detail = [a.do, a.who, a.title, a.text, a.id, a.code].filter(Boolean).join(' · ');
  addDoc(collection(db, 'adminLog'), { by: S.uid, byName: S.me?.name || '', act: DANGER[act], target: 'bot', detail: String(detail).slice(0, 500), at: serverTimestamp() }).catch(() => {});
}

/** يرسل أمراً وينتظر الرد. keep: إن كان البوت نائماً يبقى الأمر حتى يعود، وإلا يُسحب فلا يُنفذ لاحقاً. */
export async function botCmd(act, args = {}, { wait = 25000, keep = false } = {}) {
  const ref = doc(collection(db, 'botCmds'));
  let stop, timer, drop = true;
  mine.add(ref.id);
  try {
    await Promise.race([setDoc(ref, { by: S.uid, act, args, status: 'new', at: serverTimestamp() }), new Promise((_, no) => { timer = setTimeout(() => no(new OpError('لا يوجد اتصال بالإنترنت.')), 15000); })]);
    clearTimeout(timer);
    return await new Promise((res, rej) => {
      let last = 'new';
      stop = onSnapshot(ref, s => { const d = s.data(); if (!d) return; last = d.status; if (d.status === 'done') { logDanger(act, args); res(d); } if (d.status === 'error') rej(new OpError(d.msg)); }, rej);
      timer = setTimeout(() => {
        if (last === 'run') { drop = false; rej(new OpError('استلم البوت الأمر ولم يكمل بعد. تظهر النتيجة هنا حين ينتهي.')); } else if (keep) { drop = false; res({ queued: true }); } else rej(new OpError('لم يرد البوت، وأُلغي الأمر. راجع «النظام» لتعرف لماذا ينام.'));
      }, keep ? Math.min(wait, 8000) : wait);
    });
  } finally { stop?.(); clearTimeout(timer); mine.delete(ref.id); if (drop) deleteDoc(ref).catch(() => {}); }
}

/** الحالة كما ستكون بعد تنفيذ الأوامر المنتظرة، فيرى المشرف ما اختاره لا ما كان قبله. */
export function preview(st, pend) {
  if (!st || !pend.length) return st;
  const s = structuredClone(st), at = (v, k) => v.find(x => x.k === k) || {};
  for (const { act, args: a } of pend) {
    if (act === 'set') s.set[a.k] = a.v;
    else if (act === 'menu') at(s.menu, a.k).on = a.on;
    else if (act === 'timing') ['dur', 'lock', 'conf'].forEach(k => { s.set[k] = a[k] * 60; });
    else if (act === 'slots' && Array.isArray(a.slots)) s.slots = a.slots;
    else if (act === 'text' && !a.reset) Object.assign(at(s.texts, a.k), { v: a.v, own: true });
    else if (act === 'button' && a.v) { const x = s.buttons.find(y => y.kind === a.kind && y.k === a.k); if (x) Object.assign(x, { v: a.v, own: true }); }
  }
  return s;
}

// ---- أقسام لوحة البوت: [المسار، الأيقونة، العنوان، الوصف، ما يعتمد عليه من الحالة] ----
export const BOT = [
  ['round', 'swords', 'التحديات', 'المدة والأسئلة والإيقاف', ['round', 'set', 'next']],
  ['times', 'clock', 'أوقات التحديات', 'مواعيد اليوم الأربعة والعشرون', ['slots', 'set']],
  ['send', 'send', 'الإذاعة والإشعارات', 'رسالة لتيليغرام أو للطلاب', []],
  ['users', 'users', 'المستخدمون', 'نقاط ورسائل وحظر', []],
  ['texts', 'note', 'النصوص والصور', 'منشور التحدي والترحيب', ['texts']],
  ['menu', 'list', 'القائمة والأزرار', 'ما يظهر للمستخدم وأسماؤه', ['menu', 'buttons']],
  ['chans', 'tg', 'القنوات والاشتراك', 'قنوات النشر والاشتراك الإجباري', ['channels', 'sub', 'set', 'main']],
  ['team', 'shield', 'مشرفو البوت', 'من يفتح لوحة تيليغرام', ['admins']],
  ['stats', 'chart', 'الإحصائيات والغرف', 'أرقام البوت وغرف الدراسة', ['counts', 'rooms', 'slots']],
  ['sys', 'gear', 'النظام', 'التشغيل والنسخ والسجل', ['set', 'log', 'sleep']],
];
const t2 = m => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
const at = s => timeStr(s * 1000), unix = () => clock.now() / 1000;
const PEOPLE = ['مشارك واحد', 'مشاركان', 'مشاركين', 'مشاركاً'];
const newer = s => { if (s && (!L.st || s.at >= L.st.at)) L.st = s; };

export async function botPanel(c, sec, { alive, off }) {
  const S1 = BOT.find(s => s[0] === sec);
  put(c, html`<div class="stack lg"><div id="bs"></div><div id="pn"></div><div id="b"><div class="stack"><div class="sk"></div><div class="sk"></div></div></div></div>`);
  const b = $('#b', c);
  const ctx = { alive, off, mem: {} }; // mem: ما كتبه المشرف في البحث يبقى بعد إعادة الرسم
  let dirty = false, shown = '';
  b.addEventListener('input', e => { if (e.target.form) dirty = true; });

  const status = () => {
    const ok = botOnline(), old = L.st && !(L.st.ver >= 2);
    put($('#bs', c), old ? html`<p class="note b">البوت بنسخة أقدم من التطبيق، فبعض الخيارات هنا لا تعمل حتى يُحدّث.</p>` : ok || !S.bot?.beat ? '' : html`<div class="note b row sb"><span class="grow">البوت غير متصل منذ ${ago(S.bot.beat).replace('قبل ', '')}. ما تغيّره هنا يُحفظ وينفذه حين يعود.</span><a class="btn s" href="#/admin/bot/sys">لماذا؟</a></div>`);
    const w = L.pend.filter(x => !mine.has(x.id) && x.status === 'new');
    put($('#pn', c), w.length ? html`<section class="card"><h2>تنتظر البوت</h2><p class="mut sm">ينفذها بالترتيب حين يتصل، ويصلك إشعار بالنتيجة.</p>${w.map(x => html`<div class="li"><span class="grow">${ACT[x.act] || x.act}<small>${ago(x.at)}</small></span><button class="btn s" data-cx="${x.id}">سحب</button></div>`)}</section>` : '');
    click(c, '[data-cx]', e => busy(e, () => deleteDoc(doc(db, 'botCmds', e.dataset.cx)), 'سُحب الأمر.'));
  };
  /** يرسم القسم إن تغيّر ما يعتمد عليه. لا نمسح نموذجاً بدأ المشرف بتعبئته. */
  const show = force => {
    if (!alive()) return;
    status();
    const s = preview(L.st, L.pend);
    if (!s) return;
    const k = JSON.stringify(S1 ? S1[4].map(x => s[x]) : [s.round, s.next, s.set.paused, s.set.bot_off]);
    if (!force && shown && (dirty || k === shown)) return;
    shown = k; dirty = false;
    (S1 ? B[sec] : hub)(b, run, s, ctx);
  };
  const run = async (act, args) => {
    const r = await botCmd(act, args, { keep: L.st?.ver >= 2 && !QUICK.has(act) });
    newer(r.state);
    toast(r.queued ? 'البوت نائم الآن. ينفذ هذا حين يعود، ويصلك إشعار.' : r.msg || 'تم.');
    show(!(dirty && ['set', 'menu', 'push'].includes(act))); // مفتاح في صفحة فيها نموذج مفتوح لا يمسحه
    return r;
  };
  // بوت قديم أو لم ينشر حالته بعد: نسأله مباشرة
  const direct = async () => {
    try { newer((await botCmd('state', {}, { wait: botOnline() ? 25000 : 9000 })).state); show(true); } catch (e) {
      if (!alive() || L.st) return;
      status();
      put(b, empty('tg', botOnline() ? 'لم يرد البوت' : 'البوت غير متصل', html`${errText(e)}${S.bot?.beat ? html` آخر اتصال ${ago(S.bot.beat)}.` : ''}`, html`<button class="btn pri" id="rt">إعادة المحاولة</button>`));
      $('#rt', b).onclick = e => busy(e.currentTarget, direct);
    }
  };
  if (L.st) show(true);
  off(onSnapshot(doc(db, 'botState', 'main'), s => { if (s.exists()) { newer(s.data()); show(); } else if (!s.metadata.fromCache) direct(); }, direct));
  off(onSnapshot(query(collection(db, 'botCmds'), where('by', '==', S.uid)), s => {
    const v = s.docs.map(d => ({ id: d.id, ...d.data({ serverTimestamps: 'estimate' }) }));
    v.filter(x => x.status === 'done').forEach(x => newer(x.state));
    L.pend = v.filter(x => x.status === 'new' || x.status === 'run').sort((x, y) => x.at - y.at);
    show();
  }, e => console.warn('botCmds', e.code)));
  off(on('bot', status));
  off(on('tick', () => { const e = $('#lf', b); if (e) e.textContent = mmss(Math.max(0, e.dataset.end - unix())); }));
  if (sec === 'users') {
    const direct1 = () => botCmd('users').then(r => { L.users ??= { list: r.data }; ctx.mem.paint?.(); }).catch(e => { if (alive() && !L.users) put($('#u', b), html`<p class="note b">${errText(e)}</p>`); });
    off(onSnapshot(doc(db, 'botState', 'users'), x => { if (x.exists()) { L.users = x.data(); ctx.mem.paint?.(); } else if (!x.metadata.fromCache) direct1(); }, direct1));
  }
}

// ---- نص بتنسيق تيليغرام ----
const TAGS = 'b|strong|i|em|u|ins|s|strike|del|code|pre|blockquote';
/** يعرض التنسيق كما يظهر في تيليغرام. كل ما عدا وسوم تيليغرام يبقى نصاً. */
export const tgView = t => raw(esc(t).replace(new RegExp(`&lt;(/?)(${TAGS})&gt;`, 'gi'), '<$1$2>').replace(/&lt;a href=&quot;((?:https?|tg):\/\/.*?)&quot;&gt;/gi, '<u class="gold">').replace(/&lt;\/a&gt;/gi, '</u>'));
const demo = t => tgView([['$time', '12:30'], ['$min', '50 دقيقة'], ['$rest', '10 دقائق']].reduce((a, [k, v]) => a.replaceAll(k, v), t));
const editBox = (val, max, media) => html`<div class="fld"><div class="fmt">${[['b', 'عريض'], ['i', 'مائل'], ['u', 'تحته خط']].map(([k, t]) => html`<button type="button" class="btn s" data-tag="${k}">${t}</button>`)}<button type="button" class="btn s" data-tag="a">${icon('link', 'sm')}رابط</button></div><textarea name="text" rows="7" required maxlength="${max}" dir="auto" aria-label="النص">${val}</textarea></div>
  ${media ? html`<label class="fld"><span>صورة مع النص</span><input type="file" name="file" accept="image/*"><small>اختيارية. مع الصورة يكون النص حتى 1000 حرف.</small></label>` : ''}<div class="fld"><span>كما تظهر في تيليغرام</span><div class="pv"></div></div>`;
/** يربط أزرار التنسيق والمعاينة. الصورة تُصغّر هنا لأن المستند الواحد لا يتسع لأكثر من ميغابايت. */
function bindEdit(f) {
  const t = f.elements.text, pv = $('.pv', f);
  let img = '', url = '';
  const paint = () => put(pv, html`${url ? html`<img src="${url}" alt="">` : ''}${t.value ? demo(t.value) : html`<span class="mut">اكتب النص لتراه هنا.</span>`}`);
  click(f, '[data-tag]', b => {
    const k = b.dataset.tag, [x, y] = [t.selectionStart, t.selectionEnd], s = t.value.slice(x, y) || (k === 'a' ? 'نص الرابط' : 'نص');
    const wrap = (o, e) => { t.setRangeText(o + s + e, x, y, 'end'); t.focus(); t.setSelectionRange(x + o.length, x + o.length + s.length); t.dispatchEvent(new Event('input', { bubbles: true })); };
    if (k !== 'a') { wrap(`<${k}>`, `</${k}>`); return; }
    form('رابط داخل النص', [{ k: 'u', label: 'العنوان', type: 'url', ltr: true, ph: 'https://', max: 400 }], 'إضافة', async v => { if (!/^https?:\/\/[^\s"<>]+$/.test(v.u)) throw new OpError('اكتب رابطاً يبدأ بـ https://'); wrap(`<a href="${v.u}">`, '</a>'); });
  });
  t.addEventListener('input', paint);
  f.elements.file?.addEventListener('change', e => busy(null, async () => {
    const x = e.target.files[0]; img = url = '';
    if (x) {
      let bl;
      try { for (const m of [1280, 960, 640]) { bl = await shrink(x, m); if (bl.size < 650_000) break; } } catch { e.target.value = ''; throw new OpError('تعذرت قراءة الصورة. اختر JPG أو PNG.'); }
      url = await new Promise(r => { const q = new FileReader(); q.onload = () => r(q.result); q.readAsDataURL(bl); });
      img = url.split(',')[1];
    }
    paint();
  }));
  paint();
  return () => { const text = t.value.trim(); if (img && text.length > 1000) throw new OpError('النص مع الصورة حتى 1000 حرف.'); return { text, ...(img ? { img } : {}) }; };
}

// ---- الصفحة الرئيسية للبوت ----
function roundCard(b, run, s) {
  const r = s.round && s.round.end > unix() ? s.round : null, x = s.set;
  put($('#rd', b), html`<section class="card stack"><div class="row sb"><h2>${r ? 'تحدٍّ جارٍ الآن' : 'لا تحدٍّ جارٍ'}</h2><span class="tag ${botOnline() ? 'k' : 'b'}">${botOnline() ? 'البوت متصل' : 'البوت غير متصل'}</span></div>
    ${r ? html`<div class="stats"><div class="stat"><b class="n">${num(r.count)}</b><span>مشارك</span></div><div class="stat"><b class="n ltr" id="lf" data-end="${r.end}">${mmss(r.end - unix())}</b><span>بقي</span></div><div class="stat"><b class="n">${at(r.lock)}</b><span>إغلاق الاشتراك</span></div></div>` : ''}
    <p class="mut">${x.paused ? 'التحديات الدورية متوقفة.' : s.next > unix() ? `التحدي القادم ${at(s.next)}.` : s.next ? 'يتحدد الموعد القادم حين يتصل البوت.' : 'لا أوقات مفعّلة.'}</p><button class="btn block ${r ? 'danger' : 'pri'}" id="r">${r ? 'إلغاء التحدي' : html`${icon('play', 'sm')}ابدأ تحدياً الآن`}</button></section>`);
  $('#r', b).onclick = async e => { const btn = e.currentTarget; if (await (r ? ask('إلغاء التحدي الجاري؟', 'يُحذف منشوره من القنوات ويصل إشعار إلى المشاركين.', 'إلغاء التحدي', true) : ask('بدء تحدٍّ الآن؟', 'يُنشر فوراً في القناة وكل القنوات المضافة.', 'ابدأ'))) busy(btn, () => run('round', { do: r ? 'cancel' : 'start' })); };
}
function hub(b, run, s) {
  put(b, html`<div class="stack lg"><div id="rd"></div><section class="card">${sw('paused', 'إيقاف التحديات الدورية', s.set.paused, 'تستطيع بدء تحدٍّ يدوياً.')}${sw('bot_off', 'إيقاف البوت أمام المستخدمين', s.set.bot_off, 'يرد برسالة صيانة، ويبقى المشرفون يستعملونه.')}</section>
    <div class="hub">${BOT.map(([k, i, t, h], n) => html`<a class="c${n % 4 + 1}" href="#/admin/bot/${k}"><span class="bi">${icon(i)}</span><span class="grow"><b>${t}</b><small>${h}</small></span>${icon('go', 'sm')}</a>`)}</div></div>`);
  roundCard(b, run, s); toggles(b, run);
}

const toggles = (b, run) => bindSw(b, (k, v) => run('set', { k, v }));
const AWAKE = html`<ol><li>إعدادات الهاتف، ثم التطبيقات، ثم Termux، ثم «توفير شحن البطارية»: اختر «بلا قيود».</li><li>في الصفحة نفسها فعّل «التشغيل التلقائي».</li><li>افتح شاشة التطبيقات الأخيرة، واضغط مطولاً على Termux ثم القفل.</li><li>من إشعار Termux اضغط Acquire wakelock.</li></ol><p class="mut sm">يعمل البوت دون انقطاع إن نُقل إلى حاسوب أو خادم يبقى مشغّلاً.</p>`;
const userLine = u => dots(u.username && `@${u.username}`, `اليوم ${num(u.day)}`, `المجموع ${num(u.all)}`);
const userTags = u => html`${u.owner ? html`<span class="tag g">المالك</span>` : u.admin ? html`<span class="tag">مشرف</span>` : ''}${u.banned ? html`<span class="tag b">محظور</span>` : u.blocked ? html`<span class="tag">أوقف البوت</span>` : ''}`;

/** كل ما يمكن فعله بمستخدم واحد. after تُستدعى بعد نجاح الإجراء. */
async function person(u, run, after) {
  const own = S.role === 'owner' && !u.owner, name = u.name || u.id;
  const r = await choose(name, [u.username && `@${u.username}`, `الآيدي ${u.id}`, `اليوم ${num(u.day)}، الأسبوع ${num(u.week)}، الشهر ${num(u.month)}، المجموع ${num(u.all)}`].filter(Boolean).join('\n'), [
    ['points', 'إضافة نقاط', 'pri'], ['msg', 'إرسال رسالة'], ...(u.uid ? [['app', 'حسابه في التطبيق']] : []),
    ...(own ? [[u.admin ? 'unadmin' : 'admin', u.admin ? 'إزالة من مشرفي البوت' : 'تعيينه مشرفاً في البوت']] : []), ...(u.owner ? [] : [[u.banned ? 'unban' : 'ban', u.banned ? 'رفع الحظر' : 'حظر من البوت', u.banned ? '' : 'danger']]),
  ]);
  const act = async a => { const x = await run('user', { id: u.id, do: r, ...a }); after(x.data?.[0]); };
  if (r === 'app') location.hash = `#/admin/users/${u.uid}`;
  else if (r === 'points') form(name, [{ k: 'n', label: 'عدد النقاط', type: 'number', min: 1, max: 1000, val: 1 }], 'إضافة', act);
  else if (r === 'msg') form(`رسالة إلى ${name}`, [{ k: 'text', label: 'الرسالة', type: 'area', rows: 5, max: 3000 }], 'إرسال', act);
  else if (r && (r === 'unban' || await ask({ ban: 'حظر المستخدم؟', admin: 'تعيينه مشرفاً؟', unadmin: 'إزالته من المشرفين؟' }[r], name, 'تأكيد', r !== 'admin'))) busy(null, () => act({}));
}

const B = {
  round(b, run, s) {
    const x = s.set;
    put(b, html`<div class="stack lg"><div id="rd"></div>
      <section class="card">${sw('paused', 'إيقاف التحديات الدورية', x.paused, 'لا يبدأ أي تحدٍّ في موعده حتى تعيدها.')}${sw('confirm', 'سؤال «هل أكملت؟» عند النهاية', x.confirm, 'عند إيقافه تُحسب النقطة لكل المشاركين.')}${sw('auto_delete', 'حذف منشور التحدي بعد انتهائه', x.auto_delete)}${sw('notify_time', 'إعلان تغيير الأوقات في القنوات', x.notify_time)}</section>
      <form class="card form" id="t"><h2>مدد التحدي بالدقائق</h2><div class="g3">${[['dur', 'مدة التحدي', 5, 240], ['lock', 'يُغلق الاشتراك بعد', 1, 240], ['conf', 'مهلة الإجابة (الاستراحة)', 1, 60]].map(([k, label, min, max]) => field({ k, label, type: 'number', min, max, val: Math.max(1, Math.round(x[k] / 60)) }))}</div><button class="btn pri">حفظ المدد</button><p class="mut sm">تبدأ من التحدي القادم. إن زادت المدة على الفاصل بين موعدين يُتخطى الموعد الثاني.</p></form></div>`);
    roundCard(b, run, s); toggles(b, run);
    const F = ['dur', 'lock', 'conf'].map(k => ({ k, type: 'number' }));
    $('#t', b).onsubmit = e => { e.preventDefault(); busy(e.submitter, () => run('timing', readForm(e.target, F))); };
  },

  times(b, run, s) {
    put(b, html`<div class="stack lg"><form class="card form"><p class="mut">بتوقيت بغداد. يبدأ تحدٍّ في كل وقت مفعّل.</p><div class="row"><button type="button" class="btn s" data-all="1">تفعيل الكل</button><button type="button" class="btn s" data-all="">إيقاف الكل</button><button type="button" class="btn s" id="df">الأوقات الأصلية</button></div>
        <label class="chk"><input type="checkbox" role="switch" name="shift"><span>عند تغيير وقت، حرّك ما بعده بالمقدار نفسه</span></label>
        <div class="slots">${s.slots.map((x, i) => html`<div class="row nw"><span class="n mut" style="width:22px">${i + 1}</span><input type="time" name="t${i}" required value="${t2(x.start)}" aria-label="الوقت ${i + 1}"><input type="checkbox" role="switch" name="o${i}" aria-label="تفعيل الوقت ${i + 1}" ${x.on ? 'checked' : ''}></div>`)}</div><button class="btn pri">حفظ الأوقات</button></form>
      <div class="card">${sw('reset_slots_daily', 'العودة إلى الأوقات الأصلية كل ليلة', s.set.reset_slots_daily, 'أوقفه لتبقى تعديلاتك ثابتة.')}</div></div>`);
    toggles(b, run);
    const f = $('form', b), min = i => { const [h, m] = f.elements[`t${i}`].value.split(':').map(Number); return h * 60 + m; }, was = s.slots.map(x => x.start);
    s.slots.forEach((_, i) => {
      f.elements[`t${i}`].onchange = e => {
        if (!e.target.value) return;
        const d = min(i) - was[i]; was[i] += d;
        if (f.elements.shift.checked && d) for (let j = i + 1; j < was.length; j++) { was[j] = (was[j] + d + 1440) % 1440; f.elements[`t${j}`].value = t2(was[j]); }
      };
    });
    click(b, '[data-all]', x => { s.slots.forEach((_, i) => { f.elements[`o${i}`].checked = !!x.dataset.all; }); f.elements.o0.dispatchEvent(new Event('input', { bubbles: true })); });
    $('#df', b).onclick = async e => { const btn = e.currentTarget; if (await ask('استعادة الأوقات الأصلية؟', 'تحدٍّ كل ساعة، والمواعيد كلها مفعّلة.', 'استعادة')) busy(btn, () => run('slots', { slots: 'default' })); };
    f.onsubmit = e => { e.preventDefault(); busy(e.submitter, () => run('slots', { slots: s.slots.map((_, i) => ({ on: f.elements[`o${i}`].checked, start: min(i) })) })); };
  },

  texts(b, run, s) {
    put(b, html`<div class="stack">${s.texts.map(x => html`<section class="card stack"><div class="row sb"><h2>${x.t}</h2><span class="row">${x.media ? html`<span class="tag">${icon('image', 'sm')}معه صورة</span>` : ''}<span class="tag ${x.own ? 'g' : ''}">${x.own ? 'معدّل' : 'الأصل'}</span></span></div><div class="pv">${demo(x.v)}</div><div class="row"><button class="btn pri s" data-te="${x.k}">${icon('edit', 'sm')}تعديل</button>${x.own || x.media ? html`<button class="btn s" data-tr="${x.k}">العودة إلى الأصل</button>` : ''}</div></section>`)}</div>`);
    click(b, '[data-te]', e => {
      const x = s.texts.find(y => y.k === e.dataset.te), d = sheet(x.t, html`<form class="form">${editBox(x.v, 3500, x.k !== 'time')}<p class="mut sm">${x.k === 'time' ? 'اكتب $time مكان الوقت المتبقي.' : 'اكتب $min مكان مدة التحدي و$rest مكان الاستراحة.'}</p>${x.media ? field({ k: 'drop', label: 'إزالة الصورة أو الفيديو المرفق الآن', type: 'check' }) : ''}<button class="btn pri block">حفظ</button></form>`), f = $('form', d), get = bindEdit(f);
      f.onsubmit = async ev => { ev.preventDefault(); if (await busy(ev.submitter, async () => { const { text, img } = get(); await run('text', { k: x.k, v: text, ...(img ? { img } : {}), ...(f.elements.drop?.checked ? { drop: true } : {}) }); })) d.close(); };
    });
    click(b, '[data-tr]', async e => { if (await ask('استعادة النص الأصلي؟', s.texts.find(y => y.k === e.dataset.tr).t, 'استعادة')) busy(e, () => run('text', { k: e.dataset.tr, reset: true })); });
  },

  menu(b, run, s) {
    const part = k => s.buttons.map((x, i) => [x, i]).filter(([x]) => x.kind === k).map(([x, i]) => html`<button class="li" data-b="${i}"><span class="grow">${x.v}${x.own ? html`<small>معدّل</small>` : ''}</span>${icon('edit', 'sm')}</button>`);
    put(b, html`<div class="stack lg"><section class="card"><h2>ما يظهر في قائمة المستخدم</h2><div class="swg">${s.menu.map(x => sw(`m:${x.k}`, x.t, x.on))}</div></section>
      <section class="card"><h2>أسماء أزرار المستخدم</h2>${part('user')}</section><section class="card"><h2>أسماء أزرار لوحة تيليغرام</h2>${part('admin')}</section>
      ${s.buttons.some(x => x.own) ? html`<button class="btn block" id="ra">استعادة كل الأسماء الأصلية</button>` : ''}</div>`);
    bindSw(b, (id, on) => run('menu', { k: id.slice(2), on }));
    click(b, '[data-b]', e => { const x = s.buttons[e.dataset.b]; form('اسم الزر', [{ k: 'v', label: 'الاسم', max: 40, req: false, val: x.v, hint: 'اتركه فارغاً للعودة إلى الاسم الأصلي.' }], 'حفظ', v => run('button', { kind: x.kind, k: x.k, v: v.v })); });
    $('#ra', b)?.addEventListener('click', async e => { const btn = e.currentTarget; if (await ask('استعادة كل الأسماء؟', 'تعود أزرار المستخدم ولوحة تيليغرام إلى أسمائها الأصلية.', 'استعادة')) busy(btn, () => run('button', { reset: true })); });
  },

  users(b, run, s, { mem }) {
    put(b, html`<div class="stack"><form class="row nw"><input name="q" type="search" value="${mem.q || ''}" placeholder="الاسم أو المعرّف أو الآيدي" aria-label="بحث"><button class="btn pri" aria-label="بحث">${icon('search')}</button></form><div class="chips" id="fl">${[['', 'الكل'], ['today', 'كسبوا اليوم'], ['banned', 'محظورون'], ['blocked', 'أوقفوا البوت']].map(([k, t]) => html`<button type="button" class="chip" data-f="${k}" aria-pressed="${k === (mem.f || '')}">${t}</button>`)}</div><div id="u"><div class="card"></div></div></div>`);
    const f = $('form', b);
    const draw = mem.paint = () => {
      const q = f.elements.q.value.trim().replace(/^@/, '').toLowerCase(), far = mem.far, flt = mem.f, all = far || L.users?.list;
      if (!all || !f.isConnected) return;
      const v = all.filter(u => (far || !q || `${u.name} ${u.username} ${u.id}`.toLowerCase().includes(q)) && (!flt || (flt === 'today' ? u.day > 0 : u[flt])));
      const more = !far && s.counts.users > all.length;
      put($('#u', b), html`<div class="card">${v.slice(0, 100).map(u => html`<button class="li" data-u="${u.id}"><span class="grow"><b>${u.name || u.id}</b><small>${userLine(u)}</small></span>${userTags(u)}</button>`)}${v.length ? '' : html`<p class="mut">لا نتائج.</p>`}${v.length > 100 ? html`<p class="mut sm">يظهر أول 100 من ${num(v.length)}. ابحث لتضييق القائمة.</p>` : more && q ? html`<p class="mut sm">هذه نتائج أكثر المستخدمين نقاطاً. اضغط زر البحث لتسأل البوت عن الجميع.</p>` : ''}</div>`);
      click(b, '[data-u]', e => person(all.find(u => u.id === e.dataset.u), run, n => { if (n) [L.users?.list, mem.far].forEach(v => v?.forEach((x, i) => { if (x.id === n.id) v[i] = n; })); mem.paint(); }));
    };
    f.elements.q.oninput = () => { mem.q = f.elements.q.value; mem.far = null; draw(); };
    f.onsubmit = e => { e.preventDefault(); busy(e.submitter, async () => { mem.far = (await botCmd('users', { q: f.elements.q.value.trim() })).data; draw(); }); };
    click(b, '[data-f]', e => { mem.f = e.dataset.f; $$('[data-f]', b).forEach(x => x.setAttribute('aria-pressed', x === e)); draw(); });
    draw();
  },

  team(b, run, s) {
    const own = S.role === 'owner';
    put(b, html`<section class="card"><p class="mut">يفتحون لوحة الإدارة داخل تيليغرام. فريق التطبيق في <a href="#/admin/roles">الفريق</a>.</p>${s.admins.map(u => html`<div class="li"><span class="grow"><b>${u.name || u.id}</b><small>${userLine(u)}</small></span>${u.owner ? html`<span class="tag g">المالك</span>` : own ? html`<button class="btn s" data-x="${u.id}">إزالة</button>` : ''}</div>`)}${s.admins.length ? '' : html`<p class="mut" style="margin-top:10px">لا مشرفين غير المالك.</p>`}${own ? html`<button class="btn pri block" id="a" style="margin-top:14px">${icon('plus', 'sm')}تعيين مشرف</button>` : ''}</section>`);
    click(b, '[data-x]', async e => { if (await ask('إزالته من المشرفين؟', s.admins.find(u => u.id === e.dataset.x).name, 'إزالة', true)) busy(e, () => run('user', { id: e.dataset.x, do: 'unadmin' })); });
    $('#a', b)?.addEventListener('click', () => form('تعيين مشرف في البوت', [{ k: 'id', label: 'معرّفه أو الآيدي', ltr: true, ph: '@name', max: 60, hint: 'يجب أن يكون قد استعمل البوت من قبل.' }], 'تعيين', v => run('user', { id: v.id.replace(/^@/, ''), do: 'admin' })));
  },

  send(b, run, s) {
    const P = [{ k: 'title', label: 'العنوان', max: 120 }, { k: 'body', label: 'النص', type: 'area', rows: 4, max: 1000 }];
    put(b, html`<div class="stack lg"><form class="card form" id="f1"><h2>إذاعة في تيليغرام</h2>${field({ k: 'who', label: 'إلى', type: 'select', opts: [['private', 'كل المستخدمين'], ['groups', 'القنوات والمجموعات'], ['all', 'الجميع']] })}${editBox('', 3500, true)}
        <details><summary>زر تحت الرسالة</summary><div class="g2" style="margin-top:8px">${field({ k: 'label', label: 'اسم الزر', max: 40, req: false })}${field({ k: 'url', label: 'رابطه', max: 500, req: false, ltr: true, ph: 'https://' })}</div></details>
        <label class="chk"><input type="checkbox" role="switch" name="pin" ${s.set.pin_broadcast ? 'checked' : ''}><span>تثبيت الرسالة</span></label><button class="btn pri">${icon('send', 'sm')}إرسال</button></form>
      <form class="card form" id="f2"><h2>إشعار لكل طلاب التطبيق</h2><p class="mut sm">يصل إلى صندوق الإشعارات، وإلى الهاتف لمن فعّلها، وإلى تيليغرام لمن ربط حسابه.</p>${P.map(field)}<button class="btn pri">${icon('bell', 'sm')}إرسال</button></form>
      <section class="card">${sw('pin_broadcast', 'تثبيت الإذاعات افتراضياً', s.set.pin_broadcast)}</section></div>`);
    toggles(b, run);
    const f = $('#f1', b), get = bindEdit(f);
    f.onsubmit = async e => {
      e.preventDefault();
      const btn = e.submitter, x = f.elements;
      let m; try { m = get(); } catch (er) { toast(errText(er), true); return; }
      if (!!x.label.value.trim() !== !!x.url.value.trim()) { toast('الزر يحتاج اسماً ورابطاً معاً.', true); return; }
      if (await ask('إرسال الإذاعة؟', `إلى: ${x.who.selectedOptions[0].text}. لا يمكن سحبها بعد الإرسال.`, 'إرسال')) busy(btn, () => run('broadcast', { ...m, who: x.who.value, pin: x.pin.checked, ...(x.url.value.trim() ? { label: x.label.value.trim(), url: x.url.value.trim() } : {}) }));
    };
    $('#f2', b).onsubmit = async e => { e.preventDefault(); const btn = e.submitter, v = readForm(e.target, P); if (await ask('إرسال الإشعار إلى كل الطلاب؟', v.title, 'إرسال')) if (await busy(btn, () => run('push', v))) $('#f2', b)?.reset(); };
  },

  chans(b, run, s) {
    const del = (a, v) => html`<button class="ib" data-d="${a}" data-v="${v}" aria-label="إزالة ${v}">${icon('trash', 'sm')}</button>`;
    put(b, html`<div class="stack lg"><section class="card"><div class="row sb"><h2>قنوات النشر</h2><button class="btn pri s" data-add="channel">${icon('plus', 'sm')}قناة</button></div><div class="li"><span class="grow"><bdi>${s.main}</bdi></span><span class="tag">الأساسية</span></div>${s.channels.map(x => html`<div class="li"><span class="grow"><b>${x.title || x.id}</b><small>${dots(x.id, `أضافها ${x.by}`)}</small></span>${del('channel', x.id)}</div>`)}</section>
      <section class="card"><h2>الاشتراك الإجباري</h2>${[s.sub.main, ...s.sub.extra].filter(Boolean).map(x => html`<div class="li"><span class="grow"><bdi>${x}</bdi></span>${x === s.sub.main ? html`<span class="tag">الأساسية</span>` : ''}${del('sub', x)}</div>`)}${s.sub.main || s.sub.extra.length ? '' : html`<p class="mut">متوقف. أضف قناة ليُطلب الاشتراك فيها قبل استعمال البوت.</p>`}
        <div class="row" style="margin-block:10px"><button class="btn s" data-add="main">${s.sub.main ? 'تغيير الأساسية' : 'القناة الأساسية'}</button><button class="btn s" data-add="extra">${icon('plus', 'sm')}قناة إضافية</button></div>
        <div class="li"><span class="grow">نص الرسالة<small>${s.sub.text || 'النص الافتراضي'}</small></span><button class="btn s" id="st">تعديل</button></div>${sw('sub_notify', 'إشعار المالك عند اشتراك أحد', s.set.sub_notify)}</section></div>`);
    toggles(b, run);
    click(b, '[data-add]', e => form('إضافة قناة', [{ k: 'v', label: 'معرّف القناة أو رابطها', ltr: true, ph: '@MyChannel', max: 100, hint: 'ارفع البوت مشرفاً فيها أولاً.' }], 'إضافة', v => (e.dataset.add === 'channel' ? run('channel', { do: 'add', v: v.v }) : run('sub', { do: e.dataset.add, v: v.v }))));
    click(b, '[data-d]', async e => { if (await ask('إزالة القناة؟', e.dataset.v, 'إزالة', true)) busy(e, () => run(e.dataset.d, { do: 'del', v: e.dataset.v })); });
    $('#st', b).onclick = () => form('رسالة الاشتراك', [{ k: 'v', label: 'النص', type: 'area', max: 1500, req: false, val: s.sub.text }], 'حفظ', v => run('sub', { do: 'text', v: v.v }));
  },

  stats(b, run, s) {
    const n = s.counts, live = s.slots.filter(x => x.on).length;
    put(b, html`<div class="stack lg"><section class="card"><div class="stats">${[[n.users, 'مستخدم'], [n.today, 'كسبوا نقطة اليوم'], [n.points, 'نقاط اليوم'], [n.links, 'مرتبط بالتطبيق'], [n.admins, 'مشرف'], [n.channels, 'قناة نشر مضافة'], [n.rooms, 'غرفة دراسة'], [live, 'وقت مفعّل'], [n.banned, 'محظور'], [n.blocked, 'أوقف البوت']].map(([v, t]) => html`<div class="stat"><b class="n">${v == null ? '—' : num(v)}</b><span>${t}</span></div>`)}</div></section>
      <section class="card"><h2>غرف الدراسة</h2>${s.rooms.map(r => html`<div class="li"><span class="grow"><b class="n ltr">${r.code}</b><small>${dots(r.by, count(r.n, ['عضو واحد', 'عضوان', 'أعضاء', 'عضواً']), r.exp > unix() ? `تنتهي بعد ${hm(r.exp - unix())}` : 'انتهت')}</small></span><button class="ib" data-r="${r.code}" aria-label="حذف الغرفة ${r.code}">${icon('trash', 'sm')}</button></div>`)}${s.rooms.length ? '' : html`<p class="mut">لا غرف الآن.</p>`}</section><p class="mut sm">آخر تحديث من البوت ${ago(s.at * 1000)}.</p></div>`);
    click(b, '[data-r]', async e => { if (await ask('حذف الغرفة؟', `يخرج منها كل أعضائها. الرمز ${e.dataset.r}`, 'حذف', true)) busy(e, () => run('room_del', { code: e.dataset.r })); });
  },

  sys(b, run, s) {
    const x = s.set, own = S.role === 'owner', z = s.sleep;
    const line = (id, t, h, l, c = '') => html`<div class="li"><span class="grow">${t}<small>${h}</small></span><button class="btn s ${c}" id="${id}">${l}</button></div>`;
    put(b, html`<div class="stack lg"><section class="card stack"><div class="row sb"><h2>اتصال البوت</h2><span class="tag ${botOnline() ? 'k' : 'b'}">${botOnline() ? 'متصل' : 'غير متصل'}</span></div><p class="mut">${S.bot?.beat ? html`آخر اتصال ${ago(S.bot.beat)}. ` : ''}${z?.n ? html`أوقف الهاتف البوت ${count(z.n, ['مرة واحدة', 'مرتين', 'مرات', 'مرة'])} منذ تشغيله، مجموعها ${hm(z.sec)}، آخرها ${ago(z.last * 1000)}.` : 'لم يوقفه الهاتف منذ تشغيله.'}</p>
        <details ${z?.n || !botOnline() ? raw('open') : ''}><summary>كيف يبقى البوت متصلاً؟</summary><p>يعمل البوت على هاتفك، ويجمّده أندرويد لتوفير البطارية، فتتأخر التحديات والأوامر.</p>${AWAKE}</details></section>
      <section class="card"><h2>تشغيل البوت</h2>${sw('bot_off', 'إيقاف البوت أمام المستخدمين', x.bot_off, 'يرد برسالة صيانة، ويبقى المشرفون يستعملونه.')}${line('ot', 'رسالة الإيقاف', x.bot_off_text || 'الرسالة الافتراضية', 'تعديل')}${sw('notify_new', 'إشعار المالك بكل مستخدم جديد', x.notify_new)}${sw('remind_on', 'تذكير الدراسة المسائي', x.remind_on, 'لمن درس خلال أسبوعين ولم يدرس اليوم.')}<label class="li"><span class="grow">ساعة التذكير</span><select id="rh" style="width:auto">${[...Array(24).keys()].map(h => html`<option value="${h}" ${h === x.remind_hour ? 'selected' : ''}>${t2(h * 60)}</option>`)}</select></label></section>
      <section class="card"><h2>تنفيذ الآن</h2>${[['settle', 'حسم التحديات المنتهية وتوزيع الجوائز'], ['sync', 'نقل نقاط البوت إلى نجوم التطبيق'], ['remind', 'إرسال تذكير الدراسة'], ['sweep', 'معالجة الطلبات المتأخرة من التطبيق']].map(([k, t]) => html`<div class="li"><span class="grow">${t}</span><button class="btn s" data-j="${k}">تنفيذ</button></div>`)}</section>
      ${own ? html`<section class="card"><h2>بيانات البوت</h2>${line('bk', 'نسخة احتياطية', 'تصل إلى محادثتك مع البوت.', 'إرسال')}${line('im', 'استيراد مستخدمين', 'من ملف CSV صدّره البوت.', 'اختيار ملف')}${line('rs', 'إعادة تشغيل البوت', 'يعود خلال نصف دقيقة.', 'إعادة تشغيل')}${line('zr', 'تصفير النقاط', 'اليوم والأسبوع والشهر. لا تتأثر نجوم التطبيق.', 'تصفير', 'danger')}${line('wp', 'مسح كل المستخدمين', 'مع نقاطهم وغرفهم. تصلك نسخة قبل المسح.', 'مسح', 'danger')}<input type="file" id="csv" accept=".csv,text/csv" class="hide"></section>` : ''}
      <section class="card"><h2>آخر التحذيرات</h2>${s.log.map(l => html`<div class="li"><span class="grow sm" style="overflow-wrap:anywhere">${l.t}<small>${ago(l.at * 1000)}</small></span>${l.bad ? html`<span class="tag b">خطأ</span>` : ''}</div>`)}${s.log.length ? '' : html`<p class="mut">لا تحذيرات منذ تشغيل البوت.</p>`}</section></div>`);
    toggles(b, run);
    $('#ot', b).onclick = () => form('رسالة الإيقاف', [{ k: 'v', label: 'تظهر لمن يستعمل البوت أثناء إيقافه', type: 'area', rows: 3, max: 190, req: false, val: x.bot_off_text }], 'حفظ', v => run('set', { k: 'bot_off_text', v: v.v }));
    $('#rh', b).onchange = e => busy(null, () => run('set', { k: 'remind_hour', v: Number(e.target.value) }));
    click(b, '[data-j]', async e => { if (e.dataset.j !== 'remind' || await ask('إرسال التذكير الآن؟', 'يصل إلى كل من لم يدرس اليوم، إضافة إلى التذكير المسائي.', 'إرسال')) busy(e, () => run('job', { k: e.dataset.j })); });
    if (!own) return;
    $('#bk', b).onclick = e => busy(e.currentTarget, () => run('backup'));
    $('#rs', b).onclick = async e => { const btn = e.currentTarget; if (await ask('إعادة تشغيل البوت؟', 'يتوقف نصف دقيقة ثم يعود. التحدي الجاري لا يتأثر.', 'إعادة تشغيل')) busy(btn, () => run('restart')); };
    $('#zr', b).onclick = async e => { const btn = e.currentTarget; if (await ask('تصفير نقاط كل مستخدمي البوت؟', 'تصلك نسخة احتياطية أولاً. لا يمكن التراجع من التطبيق.', 'تصفير', true)) busy(btn, () => run('zero')); };
    $('#wp', b).onclick = () => form('مسح كل مستخدمي البوت', [{ k: 'w', label: 'اكتب كلمة «مسح» للتأكيد', max: 10, hint: `يُحذف ${num(s.counts.users)} من المستخدمين مع نقاطهم وغرفهم. لا يتأثر طلاب التطبيق ولا نجومهم.` }], 'مسح نهائي', async v => { if (v.w !== 'مسح') throw new OpError('اكتب «مسح» كما هي.'); await run('wipe'); });
    const csv = $('#csv', b);
    $('#im', b).onclick = () => csv.click();
    csv.onchange = () => { const f = csv.files[0]; csv.value = ''; if (f) busy($('#im', b), async () => { if (f.size > 800_000) throw new OpError('الملف أكبر من 800 كيلوبايت. استورده من داخل البوت.'); const t = await f.text(); if (await ask('استيراد المستخدمين؟', `${f.name}: ${num(t.trim().split('\n').length - 1)} سطراً. تُحدّث نقاط الموجودين ويُضاف الجدد.`, 'استيراد')) await run('import', { csv: t }); }); };
  },
};
