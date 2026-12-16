// غرفة الدراسة مع الأصدقاء (2.6): من 2 إلى 4 أصدقاء يبدؤون بمؤقت واحد في اللحظة نفسها.
// الدعوة للأصدقاء فقط (من القائمة برسالة، أو برمز، أو رابط)، ولكل عضو جلسته ونجومه ومستند live الخاص به.
// rooms/{رمز}: host، members، names، subject، planSec، workMin، breakMin، state (wait ثم run)، left، startAt
import { S, liveVis } from './store.js';
import { randCode, startSession, sendDM, clock } from './ops.js';
import { db, doc, getDoc, setDoc, updateDoc, deleteDoc, onSnapshot, runTransaction, serverTimestamp } from './fb.js';
import { $, $$, html, put, sheet, toast, busy, icon, hm, ask } from './ui.js';
import { avatar } from './parts.js';
import { profiles } from './social.js';

const KEY = 'madar.room', MAX = 4;
const ref = code => doc(db, 'rooms', code);
export const roomLink = code => `${location.origin}/#/timer/room/${code}`;
export const myRoomCode = () => localStorage.getItem(KEY) || '';
const keep = code => (code ? localStorage.setItem(KEY, code) : localStorage.removeItem(KEY));
const friendsOk = () => (S.friends || []).filter(f => f.status === 'accepted');
const other = f => f.users.find(u => u !== S.uid);

export async function createRoom(o) {
  const code = randCode(6).toUpperCase().replace(/[^A-Z0-9]/g, 'X');
  await setDoc(ref(code), { host: S.uid, members: [S.uid], names: { [S.uid]: S.me.name }, subject: o.subject, planSec: o.planSec,
    workMin: o.workMin || 0, breakMin: o.breakMin || 0, state: 'wait', left: [], startAt: null, at: serverTimestamp() });
  keep(code);
  return code;
}

export async function joinRoom(code) {
  code = String(code || '').trim().toUpperCase();
  if (!/^[A-Z0-9]{6}$/.test(code)) throw new Error('الرمز 6 حروف وأرقام.');
  await runTransaction(db, async tx => {
    const s = await tx.get(ref(code));
    if (!s.exists()) throw new Error('لا توجد غرفة بهذا الرمز.');
    const r = s.data();
    if (r.members.includes(S.uid)) return;
    if (r.state !== 'wait') throw new Error('بدأت جلسة هذه الغرفة.');
    if (r.members.length >= MAX) throw new Error('الغرفة ممتلئة: 4 طلاب على الأكثر.');
    if (!friendsOk().some(f => other(f) === r.host)) throw new Error('الغرفة لأصدقاء صاحبها فقط. أضفه صديقاً أولاً.');
    tx.update(ref(code), { members: [...r.members, S.uid], names: { ...r.names, [S.uid]: S.me.name } });
  });
  keep(code);
  return code;
}

/** قبل البدء: يخرج من الغرفة (والمضيف يحذفها). بعد البدء: يظهر للبقية أنه خرج */
export async function leaveRoom(code, r) {
  keep('');
  if (!r) return;
  if (r.state === 'wait') {
    if (r.host === S.uid) await deleteDoc(ref(code)).catch(() => {});
    else {
      const names = { ...r.names }; delete names[S.uid];
      await updateDoc(ref(code), { members: r.members.filter(u => u !== S.uid), names }).catch(() => {});
    }
  } else if (!r.left.includes(S.uid)) await updateDoc(ref(code), { left: [...r.left, S.uid] }).catch(() => {});
}

export const startRoom = code => updateDoc(ref(code), { state: 'run', startAt: serverTimestamp() });

/** حين يبدأ المضيف: كل عضو يبدأ جلسته بنفسه، مرة واحدة، إن لم تكن له جلسة */
async function begin(code, r) {
  if (S.live || sessionStorage.getItem('madar.roomGo') === code) return;
  const at = r.startAt?.toMillis?.() || clock.now();
  if (clock.now() - at > 3 * 60_000) return; // بدأت منذ مدة: لا ندخلها متأخرين
  sessionStorage.setItem('madar.roomGo', code);
  const wall = r.workMin && r.breakMin ? r.planSec + Math.max(0, Math.ceil(r.planSec / (r.workMin * 60)) - 1) * r.breakMin * 60 : r.planSec;
  await startSession(S.uid, { subject: r.subject, mode: 'timer', focus: 'normal', planSec: r.planSec, wallSec: Math.min(21600, wall), workMin: r.workMin, breakMin: r.breakMin, room: code, ...liveVis() })
    .then(() => { if (!location.hash.startsWith('#/timer')) location.hash = '#/timer'; })
    .catch(e => toast(e.message, true));
}

let unwatch = null, cur = null;
/** يراقب غرفة الطالب الحالية من أي صفحة، حتى يبدأ مع أصدقائه ولو لم يكن في صفحة المؤقت */
export function watchRoom(cb) {
  const code = myRoomCode();
  unwatch?.(); unwatch = null; cur = null;
  if (!code || !S.uid) return () => {};
  unwatch = onSnapshot(ref(code), s => {
    if (!s.exists()) { keep(''); cur = null; cb?.(null); return; }
    cur = { code, ...s.data({ serverTimestamps: 'estimate' }) };
    if (!cur.members.includes(S.uid)) { keep(''); cur = null; cb?.(null); return; }
    if (cur.state === 'run') begin(code, cur);
    cb?.(cur);
  }, () => {});
  return () => { unwatch?.(); unwatch = null; };
}
export const roomNow = () => cur;

/** نافذة الغرفة: إنشاء، أو دخول برمز، أو انتظار البدء مع الأعضاء */
export function roomSheet(o, onChange) {
  const d = sheet('غرفة مع الأصدقاء', html`<div class="stack rm-sh"><p class="mut sm">جارٍ التحميل…</p></div>`);
  const box = $('.rm-sh', d);
  let ps = new Map(), asked = '';
  const draw = r => {
    if (!d.open) return;
    if (!r) {
      put(box, html`<p class="mut">من 2 إلى 4 أصدقاء يبدؤون معاً بمؤقت واحد. لكل واحد جلسته ونجومه، وصوركم على حلقة الوقت.</p>
        <button class="btn pri block" id="rm-new">${icon('users', 'sm')}أنشئ غرفة: ${o.subject} · ${hm(o.planSec)}</button>
        <form class="row nw" id="rm-join"><input name="c" maxlength="6" placeholder="رمز غرفة صديقك" autocomplete="off" style="text-transform:uppercase" aria-label="رمز الغرفة"><button class="btn">دخول</button></form>`);
      $('#rm-new', box).onclick = e => busy(e.currentTarget, async () => { await createRoom(o); onChange?.(); }).then(() => watchRoom(draw));
      $('#rm-join', box).onsubmit = e => { e.preventDefault(); busy(e.submitter, async () => { await joinRoom(e.target.elements.c.value); onChange?.(); }).then(ok => ok !== undefined && watchRoom(draw)); };
      return;
    }
    const host = r.host === S.uid, n = r.members.length, inv = friendsOk().filter(f => !r.members.includes(other(f)));
    if (asked !== r.members.join()) { asked = r.members.join(); profiles(r.members).then(m => { ps = m; draw(r); }).catch(() => {}); }
    put(box, html`<div class="rm-code"><span>رمز الغرفة</span><b class="n ltr">${r.code}</b><button class="btn s" id="rm-cp">${icon('link', 'sm')}نسخ الرابط</button></div>
      <p class="mut sm">${r.subject} · ${hm(r.planSec)}${r.workMin ? ` · ${r.workMin}/${r.breakMin}` : ' · متواصلة'}</p>
      <div class="card">${r.members.map(u => html`<div class="li">${avatar(ps.get(u) || { avatar: '🧑‍🚀' }, 'sm', u)}<span class="grow"><b>${r.names[u] || 'صديق'}</b><small>${u === r.host ? 'صاحب الغرفة' : 'جاهز'}</small></span></div>`)}
        ${n < MAX ? html`<div class="li mut"><span class="grow sm">${MAX - n === 1 ? 'مكان واحد' : `${MAX - n} أماكن`} للأصدقاء</span></div>` : ''}</div>
      ${host && n < MAX && inv.length ? html`<details class="rm-inv"><summary>${icon('send', 'sm')}ادعُ من أصدقائك</summary><div class="card">${inv.slice(0, 30).map(f => html`<div class="li"><span class="grow">${f.names?.[other(f)] || 'صديق'}</span><button class="btn s" data-inv="${f.id}">دعوة</button></div>`)}</div></details>` : ''}
      ${host ? html`<button class="btn pri block" id="rm-go" ${n < 2 ? 'disabled' : ''}>${icon('play', 'sm')}${n < 2 ? 'بانتظار صديق واحد على الأقل' : `ابدأوا معاً (${n})`}</button>` : html`<p class="note sm">تبدأ جلستك وحدها حين يبدأ صاحب الغرفة.</p>`}
      <button class="btn ghost block" id="rm-out">${host ? 'إلغاء الغرفة' : 'مغادرة الغرفة'}</button>`);
    $('#rm-cp', box).onclick = () => { navigator.clipboard?.writeText(roomLink(r.code)).then(() => toast('نُسخ رابط الغرفة.')).catch(() => toast(r.code)); };
    $$('[data-inv]', box).forEach(b => { b.onclick = () => busy(b, async () => {
      const f = friendsOk().find(x => x.id === b.dataset.inv);
      await sendDM(S.uid, S.me.name, f, `ادرس معي الآن: ${r.subject} · ${hm(r.planSec)}. ادخل غرفتي بالرمز ${r.code}\n${roomLink(r.code)}`);
      b.disabled = true; b.textContent = 'أُرسلت';
    }); });
    $('#rm-go', box)?.addEventListener('click', e => busy(e.currentTarget, () => startRoom(r.code)).then(() => d.close()));
    $('#rm-out', box).onclick = async () => { if (await ask(host ? 'إلغاء الغرفة؟' : 'مغادرة الغرفة؟', '', host ? 'إلغاء' : 'مغادرة', true)) { await leaveRoom(r.code, r); onChange?.(); draw(null); } };
  };
  const stop = watchRoom(draw);
  if (!myRoomCode()) draw(null);
  d.addEventListener('close', () => { stop(); watchRoom(); });
  return d;
}

/** في وضع التركيز: صور أصدقاء الغرفة تحت الحلقة، ومن خرج يظهر باهتاً مع تنبيه للبقية */
export function roomRing(el, code) {
  let seen = null, ps = new Map(), asked = '', r = null;
  const paint = () => {
    if (!r || !el.isConnected) return;
    const others = r.members.filter(u => u !== S.uid);
    put(el, html`${others.map(u => html`<span class="fr-m ${r.left.includes(u) ? 'out' : ''}">${avatar(ps.get(u) || { avatar: '🧑‍🚀' }, 'sm', u)}<small>${r.left.includes(u) ? 'خرج' : (r.names[u] || 'صديق').split(' ')[0]}</small></span>`)}`);
  };
  return onSnapshot(ref(code), s => {
    if (!s.exists()) return;
    r = s.data();
    if (seen) r.left.filter(u => !seen.includes(u) && u !== S.uid).forEach(u => toast(`${r.names[u] || 'صديق'} خرج من جلسة الغرفة.`));
    seen = r.left;
    if (asked !== r.members.join()) { asked = r.members.join(); profiles(r.members).then(m => { ps = m; paint(); }).catch(() => {}); }
    paint();
  }, () => {});
}

/** انتهت جلسة الغرفة: من خرج قبل نهاية المدة يظهر للبقية */
export async function roomEnded(code, early) {
  if (myRoomCode() === code) keep('');
  if (!early) return;
  const r = (await getDoc(ref(code)).catch(() => null))?.data();
  if (r?.state === 'run' && r.members.includes(S.uid) && !r.left.includes(S.uid)) await updateDoc(ref(code), { left: [...r.left, S.uid] }).catch(() => {});
}
