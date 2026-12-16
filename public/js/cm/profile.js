// نافذة الحساب في المجتمع: الصورة بمدار القصة، الأرقام الحقيقية (منشورات، ساعات اليوم، الأيام المتتالية)،
// الصداقة والمراسلة، والحظر والكتم والإبلاغ، وآخر المنشورات.
import { S, other } from '../store.js';
import { requestFriend, pairId, today, R } from '../ops.js';
import { shownStreak } from '../econ.js';
import * as X from '../social.js';
import { db, doc, updateDoc, deleteDoc, setDoc, serverTimestamp } from '../fb.js';
import { html, $, ask } from '../ui.js';
import { ic, av, open, shut, sh, toast, fx, reportSheet, run, hd } from './kit.js';
import { storyOf, openStoriesOf } from './story.js';
import { openPost, muteUser } from './posts.js';

export function relation(uid) {
  if (S.blocks.has(uid)) return 'blocked';
  const f = S.friends.find(x => other(x) === uid);
  return !f ? 'none' : f.status === 'accepted' ? 'friend' : f.by === S.uid ? 'out' : 'in';
}
const F = id => doc(db, 'friendships', id);
/** إضافة، قبول، رفض، إلغاء */
export async function friendAct(a, uid, name) {
  const id = pairId(S.uid, uid);
  const r = await run(() => (a === 'add' ? requestFriend(S.uid, S.me.name, uid, name).catch(e => { throw e.code === 'permission-denied' ? new Error('لا يمكن إرسال طلب إلى هذا الطالب.') : e; })
    : a === 'acc' ? updateDoc(F(id), { status: 'accepted' }) : deleteDoc(F(id))));
  if (r === undefined) return false;
  fx(a === 'acc' || a === 'add' ? 'ok' : 'off');
  toast(a === 'add' ? 'تم إرسال طلب الصداقة' : a === 'acc' ? 'أصبحتما صديقين 🎉' : a === 'rej' ? 'تم رفض الطلب' : a === 'rm' ? 'أُزيلت الصداقة' : 'أُلغي الطلب');
  return true;
}
export async function blockUser(uid, name) {
  if (!(await ask(`حظر ${name}؟`, 'لن يستطيع مراسلتك أو إرسال طلب صداقة أو التعليق على منشوراتك، وتختفي منشوراته وقصصه عندك، وتُزال الصداقة إن وجدت.', 'حظر', true))) return false;
  const r = await run(async () => {
    await setDoc(R.sub(S.uid, 'blocks', uid), { name: String(name).slice(0, 40), at: serverTimestamp() });
    if (S.friends.some(f => other(f) === uid)) await deleteDoc(F(pairId(S.uid, uid)));
  });
  if (r === undefined) return false;
  toast(`تم حظر ${name}`);
  return true;
}
/** أزرار الصداقة الكبيرة في نافذة الحساب */
const frb = (uid, rel) => (rel === 'friend' ? html`<button class="c-btn" data-dm="${uid}">${ic('chat', 16)} مراسلة</button>`
  : rel === 'in' ? html`<button class="c-btn" data-fa="acc">قبول الصداقة</button><button class="c-btn c-ghost" data-fa="rej">رفض</button>`
    : rel === 'out' ? html`<button class="c-btn c-ghost" data-fa="cancel">بانتظار القبول · إلغاء الطلب</button>`
      : rel === 'blocked' ? html`<button class="c-btn c-ghost" data-ub>إلغاء الحظر</button>`
        : html`<button class="c-btn" data-fa="add">${ic('plus', 16)} إضافة صديق</button>`);

/** back: دالة تعيد النافذة السابقة (زر →) */
export async function profileSheet(uid, back = null) {
  if (!uid) return;
  const me = uid === S.uid;
  let s = open(html`${sh('الحساب', !!back)}<div class="c-sk"></div>`, 'up');
  if (back) s.onclick = e => { if (e.target.closest('[data-bk]')) back(); };
  const [ps, r] = await Promise.all([X.profiles([uid]), X.postsOf(uid).catch(() => ({ v: [], more: false }))]);
  const p = me ? { ...S.me } : ps.get(uid);
  if (!s.classList.contains('c-on')) return;
  if (!p) { s = open(html`${sh('الحساب', !!back)}<div class="c-empty">الحساب غير متاح</div>`, 'up'); return; }
  const draw = () => {
    const sg = storyOf(uid), rel = me ? 'me' : relation(uid), d = today(), hrs = p.dayNum === d ? (p.daySec || 0) / 3600 : 0;
    const posts = r.v.filter(x => !x.hid || me), mu = X.mutedNames()[uid] !== undefined;
    s = open(html`${sh('الحساب', !!back)}
      <div class="c-pf">${sg ? html`<button data-pv aria-label="عرض القصة">${av({ ...p, uid }, { size: 84, ring: sg.seen ? 'seen' : 'new' })}</button>` : av({ ...p, uid }, { size: 84 })}
        <h2>${p.name}</h2><span class="c-hd">${hd(p)}</span><small style="color:var(--cm-mu)">${[p.grade, p.province].filter(Boolean).join(' · ')}</small>
        <div class="c-pst"><div><b>${posts.length}${r.more ? '+' : ''}</b><small>منشورات</small></div><div><b>${hrs ? hrs.toFixed(1) : 0}</b><small>ساعة اليوم</small></div><div><b>${shownStreak(p, d) || 0}</b><small>أيام متتالية</small></div></div>
        ${me ? html`<div class="c-pbt"><a class="c-btn c-ghost" href="#/me" data-go>${ic('camera', 16)} ${p.photo ? 'تغيير صورتي' : 'أضف صورتك'}</a></div><p class="c-hint" style="margin-top:6px">تظهر صورتك في كل مكان بدل الرمز</p>`
          : html`<div class="c-pbt">${frb(uid, rel)}${sg ? html`<button class="c-btn c-ghost" data-pv>${ic('eye', 16)} القصة</button>` : ''}</div>
          <div class="c-stopt" style="justify-content:center;margin-top:8px">${rel !== 'blocked' ? html`<button class="c-tm" data-bl>${ic('ban', 14)}حظر</button>` : ''}<button class="c-tm" data-mut>${ic('mute', 14)}${mu ? 'إلغاء الكتم' : 'كتم'}</button><button class="c-tm" data-rpu>${ic('flag', 14)}إبلاغ</button>${rel === 'friend' ? html`<button class="c-tm" data-fa="rm">${ic('x', 14)}إزالة الصداقة</button>` : ''}<a class="c-tm" href="#/u/${uid}" data-go>${ic('user', 14)}الملف الكامل</a></div>`}</div>
      <div class="c-pm" style="margin:10px 0 6px">${posts.length ? 'المنشورات' : ''}</div>
      ${posts.length ? posts.slice(0, 6).map(x => html`<button class="c-row" data-op="${x.id}" style="--k:${(X.KINDS[x.kind] || ['', 'var(--cm-mu)'])[1]}"><span class="c-tag"><i></i>${(X.KINDS[x.kind] || ['منشور'])[0]}</span><div class="c-who" style="min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${x.text ? x.text.slice(0, 60) : 'صورة'}</div><small>${X.rxTotal(x.rx)}</small></button>`) : html`<div class="c-empty">لا توجد منشورات بعد</div>`}`, 'up');
    s.onclick = async e => {
      const b = e.target.closest('button, a'); if (!b) return;
      const t = b.dataset;
      if ('bk' in t) return back?.();
      if ('go' in t) { shut(); return; }
      if ('pv' in t) { shut(); return openStoriesOf(uid, true); }
      if (t.op) return openPost(t.op);
      if (t.dm) { shut(); location.hash = `#/chat/${pairId(S.uid, uid)}`; return; }
      if (t.fa) { if (t.fa === 'rm' && !(await ask(`إزالة ${p.name} من أصدقائك؟`, 'تتوقف المراسلة بينكما حتى تعودا صديقين.', 'إزالة', true))) return; if (await friendAct(t.fa, uid, p.name)) setTimeout(draw, 400); return; }
      if ('ub' in t) { if (await run(() => deleteDoc(R.sub(S.uid, 'blocks', uid)), 'أُلغي الحظر') !== undefined) setTimeout(draw, 400); return; }
      if ('bl' in t) { if (await blockUser(uid, p.name)) shut(); return; }
      if ('mut' in t) { await muteUser(uid, p.name); draw(); return; }
      if ('rpu' in t) reportSheet('مستخدم', { type: 'user', ref: `users/${uid}`, uid, name: p.name });
    };
  };
  draw();
}
