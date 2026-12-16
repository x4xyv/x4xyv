// مشاركة الجدول (2.6): نسخة للقراءة برمز أو رابط تنتهي بعد مدة يختارها صاحبها،
// والمستلم يختار «استبدال جدولي» أو «دمجه». shares/{رمز 8}: by، name، items، at، exp
import { S } from './store.js';
import { randCode, clock } from './ops.js';
import { db, doc, getDoc, setDoc, deleteDoc, serverTimestamp, Timestamp } from './fb.js';
import { $, $$, html, put, sheet, toast, icon, busy, ask, WD, count } from './ui.js';

const KEY = 'madar.share';
const EXP = [[1, 'يوم واحد'], [3, '3 أيام'], [7, 'أسبوع']];
const ref = code => doc(db, 'shares', code);
const mine = () => { try { const v = JSON.parse(localStorage.getItem(KEY) || 'null'); return v && v.exp > clock.now() ? v : null; } catch { return null; } };
export const shareLink = code => `${location.origin}/#/schedule/share/${code}`;
const left = exp => { const h = Math.max(1, Math.round((exp - clock.now()) / 3600e3)); return h < 24 ? `${h} ساعة` : count(Math.round(h / 24), ['يوم واحد', 'يومان', 'أيام', 'يوماً']); };

/** نافذة المشاركة: مدة الصلاحية، ثم الرمز والرابط، وإيقافها */
export function shareSchedule(items) {
  const d = sheet('مشاركة الجدول', html`<div class="stack sh-box"></div>`), box = $('.sh-box', d);
  let days = 3;
  const draw = () => {
    const m = mine();
    if (m) {
      put(box, html`<p class="mut">يرى جدولك من معه الرمز أو الرابط، وينسخه إلى جدوله. لا يرى غير الحصص.</p>
        <div class="rm-code"><span>الرمز</span><b class="n ltr">${m.code}</b></div>
        <p class="mut sm">ينتهي بعد ${left(m.exp)}. الجدول المشارك نسخة من لحظة المشاركة، فإن عدّلت جدولك فشاركه من جديد.</p>
        <div class="row wrap"><button class="btn pri" id="sh-cp">${icon('link', 'sm')}نسخ الرابط</button>${navigator.share ? html`<button class="btn" id="sh-sh">${icon('share', 'sm')}مشاركة</button>` : ''}<button class="btn" id="sh-up">${icon('refresh', 'sm')}تحديث النسخة</button></div>
        <button class="btn ghost danger block" id="sh-st">إيقاف المشاركة</button>`);
      $('#sh-cp', box).onclick = () => navigator.clipboard?.writeText(shareLink(m.code)).then(() => toast('نُسخ الرابط.')).catch(() => toast(m.code));
      $('#sh-sh', box)?.addEventListener('click', () => navigator.share({ title: 'جدولي في مدار', text: `جدولي الدراسي في مدار. الرمز ${m.code}`, url: shareLink(m.code) }).catch(() => {}));
      $('#sh-up', box).onclick = e => busy(e.currentTarget, () => put2(m.code, Math.max(1, Math.round((m.exp - clock.now()) / 864e5))), 'حُدّثت النسخة المشاركة.');
      $('#sh-st', box).onclick = e => busy(e.currentTarget, async () => { await deleteDoc(ref(m.code)).catch(() => {}); localStorage.removeItem(KEY); draw(); }, 'أُوقفت المشاركة.');
      return;
    }
    put(box, html`<p class="mut">أنشئ رمزاً يفتح به صديقك جدولك وينسخه إلى جدوله. ينتهي الرمز وحده بعد المدة التي تختارها.</p>
      <div class="mk-f"><span>صالح لمدة</span><div class="seg tk-seg">${EXP.map(([n, t]) => html`<button data-x="${n}" aria-selected="${n === days}">${t}</button>`)}</div></div>
      <button class="btn pri block" id="sh-go" ${items.length ? '' : 'disabled'}>${icon('share', 'sm')}${items.length ? `أنشئ رمز المشاركة (${count(items.length, ['حصة واحدة', 'حصتان', 'حصص', 'حصة'])})` : 'أضف حصصاً أولاً'}</button>`);
    $$('[data-x]', box).forEach(b => { b.onclick = () => { days = +b.dataset.x; draw(); }; });
    $('#sh-go', box).onclick = e => busy(e.currentTarget, async () => { await put2(code8(), days); draw(); });
  };
  const put2 = async (code, n) => {
    const exp = clock.now() + n * 864e5 - 60_000;
    await setDoc(ref(code), { by: S.uid, name: S.me.name, items: items.slice(0, 120), at: serverTimestamp(), exp: Timestamp.fromMillis(exp - clock.offset) });
    localStorage.setItem(KEY, JSON.stringify({ code, exp }));
  };
  draw();
}
const code8 = () => randCode(8).toUpperCase().replace(/[^A-Z0-9]/g, '7');

/** استلام جدول برمز: معاينة، ثم استبدال جدولي أو دمجه. cur: الحصص الحالية، apply(list) يحفظ */
export function receiveSchedule(code, cur, apply, max) {
  const d = sheet('جدول مشارك', html`<div class="stack rc-box"><p class="mut sm">جارٍ التحميل…</p></div>`), box = $('.rc-box', d);
  const ask0 = () => {
    put(box, html`<form class="row nw" id="rc-f"><input name="c" maxlength="8" placeholder="رمز الجدول (8 حروف وأرقام)" autocomplete="off" style="text-transform:uppercase" aria-label="رمز الجدول"><button class="btn pri">فتح</button></form>`);
    $('#rc-f', box).onsubmit = e => { e.preventDefault(); load(e.target.elements.c.value); };
  };
  const load = async c => {
    c = String(c || '').trim().toUpperCase();
    if (!/^[A-Z0-9]{8}$/.test(c)) { toast('الرمز 8 حروف وأرقام.', true); return ask0(); }
    const s = await getDoc(ref(c)).catch(() => null);
    if (!s?.exists()) { toast('الرمز غير صحيح أو انتهت صلاحيته.', true); return ask0(); }
    const v = s.data(), items = (v.items || []).filter(x => x && Number.isInteger(x.d) && x.s && x.e && x.subj);
    const per = [6, 0, 1, 2, 3, 4, 5].map(w => [w, items.filter(x => x.d === w).length]).filter(x => x[1]);
    put(box, html`<p><b>${v.by === S.uid ? 'جدولك' : `جدول ${v.name}`}</b> · ${count(items.length, ['حصة واحدة', 'حصتان', 'حصص', 'حصة'])}</p>
      <div class="chips">${per.map(([w, n]) => html`<span class="chip">${WD[w]} <b class="n">${n}</b></span>`)}</div>
      <p class="mut sm">الاستبدال يحذف حصصك الحالية ويضع هذه مكانها. الدمج يضيف ما لا يتعارض مع حصصك. الامتحانات لا تتغير.</p>
      <div class="row end"><button class="btn" id="rc-mg">دمجه مع جدولي</button><button class="btn pri" id="rc-rp">استبدال جدولي</button></div>`);
    const clean = x => ({ d: x.d, s: x.s, e: x.e, subj: String(x.subj).slice(0, 40), c: x.c || '#949ca7', ...(x.teacher ? { teacher: String(x.teacher).slice(0, 60) } : {}), ...(x.place ? { place: String(x.place).slice(0, 60) } : {}) });
    $('#rc-rp', box).onclick = async e => {
      if (cur().length && !(await ask('استبدال جدولك؟', `ستُحذف ${count(cur().length, ['حصة واحدة', 'حصتان', 'حصص', 'حصة'])} من جدولك.`, 'استبدال', true))) return;
      if (await busy(e.currentTarget, () => apply(items.slice(0, max).map(clean)), 'استُبدل جدولك.')) d.close();
    };
    $('#rc-mg', box).onclick = e => busy(e.currentTarget, async () => {
      const now = cur(), add = items.map(clean).filter(x => !now.some(y => y.d === x.d && y.s < x.e && x.s < y.e));
      const room = Math.max(0, max - now.length), skip = items.length - Math.min(add.length, room);
      await apply([...now, ...add.slice(0, room)]);
      toast(skip ? `أُضيفت ${add.slice(0, room).length}، وتُركت ${skip} لتعارضها مع حصصك أو لامتلاء الجدول.` : 'دُمج الجدول مع جدولك.');
      d.close();
    });
  };
  if (code) load(code); else ask0();
}
