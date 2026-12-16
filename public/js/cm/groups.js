// المجموعات في المجتمع (2.6) كما في «مجتمع مدار 5»: مجموعاتي والاستكشاف بالمادة، الدخول برمز، نافذة المجموعة
// بترتيب الأسبوع والأعضاء والإدارة (الأدوار، الكتم، الإخراج، الرمز، الطلبات، الهدف الأسبوعي)، ونموذج الإنشاء والتعديل
// برمز ولون أو صورة مربعة. المنافسة بين المجموعات تبقى في قسم المنافسة.
import { S } from '../store.js';
import { createGroup, joinByCode, newGroupCode, today } from '../ops.js';
import { SUBJECTS, GRADES, weekNumOf } from '../econ.js';
import * as X from '../social.js';
import { db, doc, collection, query, where, limit, onSnapshot, getDocs, getDoc, setDoc, updateDoc, deleteDoc, writeBatch, arrayUnion, arrayRemove, serverTimestamp, documentId } from '../fb.js';
import { html, put, $, $$, copy, ask, esc, raw } from '../ui.js';
import { ic, av, open, shut, sh, toast, fx, showMenu, reportSheet, run, ago, layer, hd } from './kit.js';
import { profileSheet } from './profile.js';

const G = id => doc(db, 'groups', id);
const EG = ['📚', '🧪', '⚡', '📐', '⚗️', '🧬', '🌍', '🎯', '💡', '🤝'];
const GC = ['#0B7A45', '#6D4AFF', '#E8741C', '#2B7DE9', '#B06BFF', '#E5484D', '#18B26B'];
const tintOf = g => (/^#[0-9a-f]{3,8}$/i.test(g?.tint || '') ? g.tint : GC[[...String(g?.id || g?.name || '')].reduce((a, c) => a + c.charCodeAt(0), 0) % GC.length]);
export const gav = (g, s) => (/^data:image\//.test(g?.img || '')
  ? raw(`<span class="c-gav" style="width:${s}px;height:${s}px;background:url(${esc(g.img)}) center/cover"></span>`)
  : raw(`<span class="c-gav" style="width:${s}px;height:${s}px;font-size:${Math.round(s * 0.46)}px;background:linear-gradient(135deg,${tintOf(g)},color-mix(in srgb,${tintOf(g)} 55%,#000))">${esc(g?.emoji || '📚')}</span>`));
const roleOf = (g, u) => (g.owner === u ? 'المنشئ' : (g.mods || []).includes(u) ? 'مشرف' : 'عضو');
const isLead = (g, u = S.uid) => g.owner === u || (g.mods || []).includes(u);

// ---- مجموعاتي: اشتراك واحد يتشاركه التبويبان ----
const subs = new Set();
let stop = null, stopUid = '';
export function myGroups(cb) {
  subs.add(cb);
  if (!stop || stopUid !== S.uid) {
    stop?.(); stopUid = S.uid;
    stop = onSnapshot(query(collection(db, 'groups'), where('members', 'array-contains', S.uid)), s => {
      myGroups.list = new Map(s.docs.map(d => [d.id, { id: d.id, ...d.data({ serverTimestamps: 'estimate' }) }]));
      subs.forEach(f => f());
    }, () => {});
  }
  return () => { subs.delete(cb); if (!subs.size) { stop?.(); stop = null; } };
}
myGroups.list = new Map();

// ---- القائمة ----
const st = { q: '', gf: 'mine', gs: '' };
let pub = null; // المجموعات العامة: تُقرأ مرة عند فتح التبويب
const asked = () => { try { return new Set(JSON.parse(localStorage.getItem('madar.gasked') || '[]')); } catch { return new Set(); } };
const setAsked = (id, on) => { const s = asked(); on ? s.add(id) : s.delete(id); localStorage.setItem('madar.gasked', JSON.stringify([...s].slice(-50))); };
export function groupsTab(box, ctx) {
  layer();
  put(box, html`<div class="c-ga"><button class="c-btn" data-gn>${ic('plus', 16)} مجموعة جديدة</button><button class="c-btn c-ghost" data-gj>${ic('key', 16)} دخول برمز</button></div>
    <div class="c-srch">${ic('search', 16)}<input id="c-gq" value="${st.q}" placeholder="ابحث باسم المجموعة أو المادة" autocomplete="off"></div><div id="c-gch"></div><div id="c-gl"><div class="c-sk"></div></div>`);
  const draw = () => drawGroups(box);
  $('#c-gq', box).oninput = e => { st.q = e.target.value; draw(); };
  box.onclick = e => clickGroups(e, box, ctx);
  ctx.off(myGroups(draw));
  pub = null;
  getDocs(query(collection(db, 'groups'), where('pub', '==', true), limit(60))).then(s => { pub = s.docs.map(d => ({ id: d.id, ...d.data() })); if (ctx.alive()) draw(); }).catch(() => { pub = []; if (ctx.alive()) draw(); });
  draw();
}
function drawGroups(box) {
  const gl = $('#c-gl', box); if (!gl) return;
  const mine = [...myGroups.list.values()].sort((a, b) => X.ms(b.lastAt) - X.ms(a.lastAt));
  const ex = (pub || []).filter(g => !g.members.includes(S.uid) && !g.bot && !g.hid && g.members.length < 50).sort((a, b) => b.members.length - a.members.length);
  put($('#c-gch', box), html`<div class="c-chips"><button class="${st.gf === 'mine' ? 'c-on' : ''}" data-gf="mine">مجموعاتي<i>${mine.length}</i></button><button class="${st.gf === 'explore' ? 'c-on' : ''}" data-gf="explore">استكشاف<i>${pub ? ex.length : '…'}</i></button></div>
    ${st.gf === 'explore' ? html`<div class="c-chips">${['', ...SUBJECTS].map(s => html`<button class="${st.gs === s ? 'c-on' : ''}" data-gs="${s}">${s || 'الكل'}</button>`)}</div>` : ''}`);
  const ql = st.q.trim().toLowerCase(), m = g => !ql || g.name.toLowerCase().includes(ql) || (g.subject || '').includes(ql);
  const l = st.gf === 'mine' ? mine.filter(m) : ex.filter(g => m(g) && (!st.gs || g.subject === st.gs));
  if (st.gf === 'explore' && !pub) { put(gl, html`<div class="c-sk"></div>`); return; }
  if (!l.length) { put(gl, html`<div class="c-empty"><div class="c-ei">${ic(st.gf === 'mine' ? 'users' : 'search', 24)}</div><b>${st.gf === 'mine' ? (ql ? 'لا نتائج' : 'لست عضواً في أي مجموعة') : 'لا توجد مجموعات مطابقة'}</b><div class="c-pm">${st.gf === 'mine' ? 'أنشئ مجموعة أو انضم من الاستكشاف أو برمز دخول' : 'جرّب مادة أخرى أو اسماً مختلفاً'}</div></div>`); return; }
  const ak = asked();
  put(gl, html`<div class="c-lst">${l.map(g => {
    const mem = g.members.includes(S.uid), un = mem && g.lastBy && g.lastBy !== S.me.name && X.ms(g.lastAt) > (JSON.parse(localStorage.getItem('madar.gread') || '{}')[g.id] || 0);
    return html`<div class="c-li2"><button class="c-lm" data-gd="${g.id}">${gav(g, 46)}<div class="c-mid"><div class="c-t1"><b>${g.name}</b>${isLead(g) ? html`<span class="c-rbd">${roleOf(g, S.uid)}</span>` : ''}${g.pub ? '' : html`<span class="c-gi">${ic('lock', 13)}</span>`}${mem && g.last ? html`<small>${ago(g.lastAt)}</small>` : ''}</div>
      ${mem ? html`<div class="c-t2"><span>${g.last ? `${g.lastBy === S.me.name ? 'أنت' : g.lastBy}: ${g.last}` : g.desc || ''}</span>${un ? html`<i class="c-ub" style="min-width:8px;height:8px;padding:0"></i>` : ''}</div>` : html`<div class="c-t2"><span>${g.desc || ''}</span></div><div class="c-t3">${g.members.length} عضو${g.subject ? ` · ${g.subject}` : ''}</div>`}</div></button>
      ${mem ? '' : html`<button class="c-sb${ak.has(g.id) ? ' c-g' : ''}" data-gjn="${g.id}">${ak.has(g.id) ? 'بانتظار الموافقة' : g.ask ? 'طلب انضمام' : 'انضم'}</button>`}</div>`;
  })}</div>`);
}
async function clickGroups(e, box, ctx) {
  const t = e.target.closest('button'); if (!t) return;
  const d = t.dataset;
  if (d.gf) { st.gf = d.gf; fx('tap'); return drawGroups(box); }
  if (d.gs != null) { st.gs = d.gs; return drawGroups(box); }
  if ('gn' in d) return groupForm(null);
  if ('gj' in d) return codeSheet();
  if (d.gd) return groupSheet(d.gd);
  if (d.gjn) { const g = (pub || []).find(x => x.id === d.gjn); if (g) { t.disabled = true; await join(g); drawGroups(box); } }
}
/** الانضمام المباشر أو طلب الانضمام */
async function join(g) {
  if (asked().has(g.id)) return groupSheet(g.id);
  if (g.ask) {
    if (await run(() => setDoc(doc(db, 'groups', g.id, 'requests', S.uid), { name: S.me.name, avatar: S.me.avatar, at: serverTimestamp() })) === undefined) return;
    setAsked(g.id, true); fx('ok'); toast('أُرسل طلب الانضمام، ويصلك إشعار حين يوافق المشرف');
    return;
  }
  if (await run(() => updateDoc(G(g.id), { members: arrayUnion(S.uid) })) === undefined) return;
  g.members = [...g.members, S.uid]; fx('ok'); toast(`انضممت إلى «${g.name}»`);
}
function codeSheet() {
  const s = open(html`${sh('دخول برمز')}<p class="c-pm" style="margin:0 0 4px">أدخل رمز الدخول الذي أعطاك إياه مشرف المجموعة</p><input class="c-in c-code" id="c-gcd" maxlength="8" placeholder="XXXXXXXX" autocapitalize="characters" dir="ltr" style="text-align:center;font-size:18px"><button class="c-btn" data-gcj>دخول</button>`, 'up');
  s.onclick = async e => {
    const b = e.target.closest('[data-gcj]'); if (!b) return;
    const c = $('#c-gcd', s).value.trim();
    if (c.length !== 8) { fx('off'); return toast('الرمز 8 أحرف وأرقام'); }
    b.disabled = true;
    const id = await run(() => joinByCode(S.uid, c));
    if (id === undefined) { b.disabled = false; return; }
    fx('ok'); toast('تم الدخول إلى المجموعة'); st.gf = 'mine';
    groupSheet(id);
  };
}

// ---- نافذة المجموعة ----
let gtab = 'rank';
export async function groupSheet(id, tab) {
  if (tab) gtab = tab;
  let s = open(html`${sh('المجموعة')}<div class="c-sk"></div>`, 'up');
  const snap = await getDoc(G(id)).catch(() => null);
  if (!s.classList.contains('c-on')) return;
  if (!snap?.exists()) { open(html`${sh('المجموعة')}<div class="c-empty">المجموعة غير موجودة. ربما حذفها منشئها.</div>`, 'up'); return; }
  const g = { id, ...snap.data({ serverTimestamps: 'estimate' }) }, me = S.uid, mem = g.members.includes(me), own = g.owner === me, lead = isLead(g);
  const wk = weekNumOf(today());
  const [ps, board, live, code, reqs, mine] = await Promise.all([
    X.profiles(g.members),
    getDoc(doc(db, 'boards', 'groups_hours_week')).then(b => (b.exists() && b.data().week === wk ? b.data().rows || [] : [])).catch(() => []),
    liveCount(g.members),
    lead && !g.pub && g.rot ? getDoc(doc(db, 'groups', id, 'secret', 'code')).then(x => x.data()?.code || '').catch(() => '') : Promise.resolve(lead && !g.pub ? id : ''),
    lead && g.ask ? getDocs(collection(db, 'groups', id, 'requests')).then(x => x.docs.map(d => ({ uid: d.id, ...d.data({ serverTimestamps: 'estimate' }) }))).catch(() => []) : Promise.resolve([]),
    !mem && g.ask ? getDoc(doc(db, 'groups', id, 'requests', me)).then(x => x.exists()).catch(() => false) : Promise.resolve(false),
  ]);
  if (!mem) setAsked(id, mine);
  if (!s.classList.contains('c-on')) return;
  await X.profiles(reqs.map(r => r.uid));
  const hrs = u => { const p = ps.get(u); return p && p.weekNum === wk ? Math.round((p.weekSec || 0) / 360) / 10 : 0; };
  const W = Math.round(g.members.reduce((a, u) => a + hrs(u), 0) * 10) / 10, rk = board.findIndex(r => r.id === id) + 1;
  if (gtab === 'adm' && !lead) gtab = 'rank';
  const badge = u => html`${isLead(g, u) ? html`<span class="c-rbd">${roleOf(g, u)}</span>` : ''}${(g.muted || []).includes(u) ? html`<span class="c-rbd" style="color:var(--cm-mu);background:var(--cm-s2)">مكتوم</span>` : ''}`;
  const P = u => ps.get(u) || { name: 'حساب محذوف' };
  const aw = u => html`<span class="c-aw">${av({ ...P(u), uid: u }, { size: 46 })}</span>`;
  const cb = g.members.map(u => ({ u, h: hrs(u) })).sort((a, b) => b.h - a.h), mx = Math.max(0.1, cb[0]?.h || 0);
  const rankB = html`<div class="c-lst">${cb.map((c, i) => html`<button class="c-li2" data-gm="${c.u}"><b class="c-rk">${i + 1}</b>${aw(c.u)}<div class="c-mid"><div class="c-t1"><b>${P(c.u).name}</b>${badge(c.u)}</div><div class="c-cap"><i style="width:${c.h / mx * 100}%"></i></div></div><div class="c-vl"><b>${c.h}</b><small>ساعة</small></div></button>`)}</div><div class="c-pm" style="text-align:center">ساعات الأعضاء هذا الأسبوع</div>`;
  const canManage = u => u !== me && u !== g.owner && (own || (lead && !(g.mods || []).includes(u)));
  const memB = html`<div class="c-lst">${g.members.map(u => html`<div class="c-li2"><button class="c-lm" data-gm="${u}">${aw(u)}<div class="c-mid"><div class="c-t1"><b>${P(u).name}</b>${badge(u)}</div><div class="c-t2"><span class="c-hd">${hd(P(u))}</span></div></div></button>${lead && canManage(u) ? html`<button class="c-mo" data-gmm="${u}" aria-label="إدارة العضو">${ic('dots', 18)}</button>` : ''}</div>`)}</div><div class="c-pm" style="text-align:center">${g.members.length} من 50 عضواً</div>`;
  const admB = lead ? html`<div class="c-lst">
      ${!g.pub ? html`<div class="c-li2"><div class="c-mid"><div class="c-t1"><b>رمز الدخول</b></div><div class="c-t2"><span>من يملكه يدخل المجموعة. غيّره إن انتشر</span></div></div><span class="c-code" dir="ltr">${code || '…'}</span><button class="c-x" data-gcp="${code}" aria-label="نسخ">${ic('copy', 15)}</button><button class="c-x" data-gnw aria-label="رمز جديد">${ic('rotate', 15)}</button></div>` : ''}
      ${g.pub ? html`<div class="c-li2"><div class="c-mid"><div class="c-t1"><b>قبول الأعضاء بطلب انضمام</b></div><div class="c-t2"><span>يوافق عليه المنشئ أو المشرف</span></div></div><button class="c-sw${g.ask ? ' c-on' : ''}" data-gt aria-label="تبديل"></button></div>` : ''}
      <div class="c-li2"><div class="c-mid"><div class="c-t1"><b>الهدف الأسبوعي</b></div><div class="c-t2"><span>${g.goal ? `${g.goal} ساعة لكل المجموعة` : 'لم يُحدد بعد'}</span></div></div><button class="c-sb c-g" data-ggl>${g.goal ? 'تعديل' : 'تحديد'}</button></div>
      <button class="c-li2" data-gform><span class="c-mi" style="background:var(--cm-s2)">${ic('edit', 17)}</span><div class="c-mid"><div class="c-t1"><b>تعديل بيانات المجموعة</b></div></div>${ic('chev', 16)}</button>
      ${own ? html`<button class="c-li2" data-gdel><span class="c-mi" style="background:var(--cm-s2);color:#E5484D">${ic('trash', 17)}</span><div class="c-mid"><div class="c-t1"><b style="color:#E5484D">حذف المجموعة</b></div></div></button>` : ''}</div>
    ${g.pub && g.ask ? html`<div class="c-sec-h">طلبات الانضمام${reqs.length ? ` · ${reqs.length}` : ''}</div>${reqs.length ? html`<div class="c-lst">${reqs.map(r => html`<div class="c-li2"><button class="c-lm" data-gm="${r.uid}">${av({ ...(ps.get(r.uid) || r), uid: r.uid }, { size: 40 })}<div class="c-mid"><div class="c-t1"><b>${r.name}</b><small>${ago(r.at)}</small></div></div></button><button class="c-sb" data-ga="acc|${r.uid}">قبول</button><button class="c-sb c-g" data-ga="rej|${r.uid}">رفض</button></div>`)}</div>` : html`<div class="c-pm" style="text-align:center">لا طلبات الآن</div>`}` : ''}` : '';
  const goalB = g.goal ? html`<div class="c-goal"><div class="c-t1"><b>الهدف الأسبوعي</b><small>${W} / ${g.goal} ساعة</small></div><div class="c-cap"><i style="width:${Math.min(100, W / g.goal * 100)}%"></i></div></div>` : lead ? html`<button class="c-mo2" data-ggl>${ic('plus', 14)} حدّد هدفاً أسبوعياً للمجموعة</button>` : '';
  const full = g.members.length >= 50;
  s = open(html`${sh('المجموعة')}<div class="c-gh2">${gav(g, 72)}<h3>${g.name}</h3><div class="c-gb"><span>${ic(g.pub ? 'globe' : 'lock', 12)}${g.pub ? 'عامة' : 'خاصة'}</span>${mem ? html`<span>${ic(lead ? 'crown' : 'check', 12)}${roleOf(g, me)}</span>` : ''}${rk ? html`<span>${ic('trophy', 12)}#${rk} هذا الأسبوع</span>` : ''}${live ? html`<span><i class="c-ldot"></i>${live} يدرسون الآن</span>` : ''}</div>${g.desc ? html`<p>${g.desc}</p>` : ''}</div>
    ${goalB}
    <div class="c-pst"><div><b>${g.members.length}</b><small>عضو</small></div><div><b style="font-size:13px">${g.subject || 'كل المواد'}</b><small>المادة</small></div><div><b style="font-size:13px">${g.grade || 'كل المراحل'}</b><small>المرحلة</small></div></div>
    <div class="c-pbt">${mem ? html`<button class="c-btn" data-gch>${ic('chat', 16)} المحادثة</button>${own ? '' : html`<button class="c-btn c-ghost" data-gl>${ic('leave', 16)} مغادرة</button>`}`
      : full ? html`<button class="c-btn c-ghost" disabled>المجموعة ممتلئة</button>`
        : mine ? html`<button class="c-btn c-ghost" data-gcr>بانتظار الموافقة · سحب الطلب</button>`
          : !g.pub ? html`<button class="c-btn" data-gjc>${ic('key', 16)} ادخل برمزها</button>`
            : html`<button class="c-btn" data-gjn>${g.ask ? 'طلب انضمام' : 'انضم للمجموعة'}</button>`}</div>
    <div class="c-seg" style="margin:10px 0 6px">${[['rank', 'الترتيب'], ['mem', 'الأعضاء'], ...(lead ? [['adm', 'الإدارة']] : [])].map(([k, t]) => html`<button class="${gtab === k ? 'c-on' : ''}" data-gtb="${k}">${t}</button>`)}</div>
    ${gtab === 'rank' ? rankB : gtab === 'mem' ? memB : admB}
    ${lead ? '' : html`<div class="c-stopt" style="justify-content:center;margin-top:10px"><button class="c-tm" data-grp>${ic('flag', 14)}إبلاغ عن المجموعة</button></div>`}`, 'up');
  const again = (t = gtab) => setTimeout(() => groupSheet(id, t), 350);
  s.onclick = async e => {
    const b = e.target.closest('button'); if (!b) return;
    const d = b.dataset;
    if (d.gtb) { gtab = d.gtb; fx('tap'); return groupSheet(id); }
    if (d.gm) return profileSheet(d.gm, () => groupSheet(id));
    if ('gch' in d) { shut(); location.hash = `#/chat/g/${id}`; return; }
    if ('gl' in d) {
      if (!(await ask('مغادرة المجموعة؟', 'تخرج من المجموعة ومحادثتها. يمكنك العودة لاحقاً بحسب نوعها.', 'مغادرة', true))) return;
      if (await run(() => updateDoc(G(id), { members: arrayRemove(me), ...((g.mods || []).includes(me) ? { mods: arrayRemove(me) } : {}) }), 'غادرت المجموعة') !== undefined) shut();
      return;
    }
    if ('gjn' in d) { b.disabled = true; await join(g); return again(); }
    if ('gcr' in d) { if (await run(() => deleteDoc(doc(db, 'groups', id, 'requests', me)), 'سُحب الطلب') !== undefined) { setAsked(id, false); again(); } return; }
    if ('gjc' in d) return codeSheet();
    if ('grp' in d) return reportSheet('مجموعة', { type: 'group', ref: `groups/${id}`, uid: g.owner, name: g.name });
    if (d.gcp != null) { copy(d.gcp); fx('tap'); return; }
    if ('gnw' in d) {
      if (!(await ask('رمز جديد؟', 'يتوقف الرمز الحالي فوراً، ومن معه الرمز القديم لا يدخل. الأعضاء الحاليون يبقون.', 'تغيير الرمز'))) return;
      if (await run(async () => { const wb = writeBatch(db); newGroupCode(wb, id, g.rot ? code : ''); if (!g.rot) wb.update(G(id), { rot: true }); await wb.commit(); }, 'تم إنشاء رمز جديد') !== undefined) again('adm');
      return;
    }
    if ('gt' in d) { if (await run(() => updateDoc(G(id), { ask: !g.ask })) !== undefined) { fx('tap'); again('adm'); } return; }
    if ('ggl' in d) return goalSheet(g);
    if ('gform' in d) return groupForm(g);
    if ('gdel' in d) {
      if (!(await ask('حذف المجموعة؟', 'تختفي المجموعة ومحادثتها عن كل الأعضاء. لا يمكن التراجع.', 'حذف', true))) return;
      if (await run(() => deleteDoc(G(id)), 'حُذفت المجموعة') !== undefined) shut();
      return;
    }
    if (d.ga) {
      const [a, u] = d.ga.split('|');
      const ok = await run(() => { if (a === 'rej') return deleteDoc(doc(db, 'groups', id, 'requests', u)); const wb = writeBatch(db); wb.update(G(id), { members: arrayUnion(u) }); wb.delete(doc(db, 'groups', id, 'requests', u)); return wb.commit(); }, a === 'acc' ? 'أصبح عضواً' : 'رُفض الطلب');
      if (ok !== undefined) { fx(a === 'acc' ? 'ok' : 'off'); again('adm'); }
      return;
    }
    if (d.gmm) {
      const u = d.gmm, M = (g.mods || []).includes(u), mu = (g.muted || []).includes(u), n = P(u).name;
      showMenu(b, [own ? [M ? 'unadm' : 'adm', 'crown', M ? 'إلغاء الإشراف' : 'تعيين مشرفاً'] : !M && ['adm', 'crown', 'تعيين مشرفاً'],
        [mu ? 'unmut' : 'mut', 'volume', mu ? 'إلغاء الكتم' : 'كتم في المحادثة'], ['rm', 'trash', 'إزالة من المجموعة', 1]], async a => {
        if (a === 'adm' && (g.mods || []).length >= 5) return toast('للمجموعة 5 مشرفين على الأكثر.');
        if (a === 'rm' && !(await ask(`إخراج ${n}؟`, 'يخرج من المجموعة ومحادثتها.', 'إخراج', true))) return;
        const patch = a === 'adm' ? { mods: arrayUnion(u) } : a === 'unadm' ? { mods: arrayRemove(u) } : a === 'mut' ? { muted: arrayUnion(u) } : a === 'unmut' ? { muted: arrayRemove(u) } : { members: arrayRemove(u), ...(M ? { mods: arrayRemove(u) } : {}) };
        const msg = { adm: `${n} صار مشرفاً`, unadm: `أُلغي إشراف ${n}`, mut: `كُتم ${n} في المحادثة`, unmut: `أُلغي كتم ${n}`, rm: `أُزيل ${n} من المجموعة` }[a];
        if (await run(() => updateDoc(G(id), patch), msg) !== undefined) { fx('tap'); again('mem'); }
      });
    }
  };
}
async function liveCount(members) {
  let n = 0;
  for (let i = 0; i < members.length; i += 30) {
    const s = await getDocs(query(collection(db, 'live'), where('pub', '==', true), where(documentId(), 'in', members.slice(i, i + 30)))).catch(() => null);
    n += s?.size || 0;
  }
  return n;
}
function goalSheet(g) {
  const s = open(html`${sh('الهدف الأسبوعي')}<p class="c-pm" style="margin:0 0 6px">مجموع الساعات التي تريد أن تدرسها المجموعة كلها هذا الأسبوع. يحدده المشرف.</p><input class="c-in" id="c-ggv" type="number" inputmode="numeric" min="10" max="5000" value="${g.goal || ''}" placeholder="مثال: 300"><div class="c-pbt" style="margin-top:12px"><button class="c-btn" data-ggs>حفظ</button>${g.goal ? html`<button class="c-btn c-ghost" data-ggr>إلغاء الهدف</button>` : ''}</div>`, 'up');
  s.onclick = async e => {
    const b = e.target.closest('button'); if (!b) return;
    let v;
    if ('ggs' in b.dataset) { v = Math.round(+$('#c-ggv', s).value); if (!(v >= 10 && v <= 5000)) return toast('اكتب رقماً من 10 إلى 5000'); }
    else if ('ggr' in b.dataset) v = 0; else return;
    if (await run(() => updateDoc(G(g.id), { goal: v }), v ? 'تم تحديد الهدف الأسبوعي' : 'أُلغي الهدف') !== undefined) { fx('ok'); groupSheet(g.id, 'adm'); }
  };
}

// ---- الإنشاء والتعديل ----
export async function groupForm(g) {
  if (!g && await X.newAccount()) { const c = await X.communityCfg(); return toast(`إنشاء المجموعات متاح بعد ${c.newHours} ساعة من إنشاء حسابك.`); }
  const x = { emoji: g?.emoji || '📚', tint: tintOf(g || { tint: GC[0] }), img: g?.img || '', pub: g ? !!g.pub : true };
  const s = open(html`${sh(g ? 'تعديل المجموعة' : 'مجموعة جديدة')}<div style="display:flex;align-items:center;gap:12px"><span id="c-gpv">${gav(x, 56)}</span><div class="c-gpk">${EG.map(e => html`<button class="${e === x.emoji ? 'c-on' : ''}" data-ge="${e}">${e}</button>`)}</div></div>
    <div class="c-gpk" style="margin-top:8px">${GC.map(c => html`<button class="c-cl${c === x.tint ? ' c-on' : ''}" style="background:${c}" data-gcl="${c}" aria-label="لون"></button>`)}</div>
    <label class="c-btn c-ghost" style="margin-top:8px">${ic('camera', 16)} <span id="c-gil">${x.img ? 'تغيير صورة المجموعة' : 'صورة للمجموعة بدل الرمز'}</span><input type="file" accept="image/*" id="c-gfi" hidden></label>
    <label class="c-fl" for="c-gn">الاسم</label><input class="c-in" id="c-gn" maxlength="60" value="${g?.name || ''}" placeholder="اسم المجموعة">
    <label class="c-fl" for="c-gd2">الوصف</label><textarea class="c-in" id="c-gd2" rows="2" maxlength="300" style="resize:none" placeholder="عن ماذا تتحدث المجموعة؟">${g?.desc || ''}</textarea>
    <label class="c-fl">نوع المجموعة</label><div class="c-seg"><button class="${x.pub ? 'c-on' : ''}" data-gp="1">عامة · تظهر في القائمة</button><button class="${x.pub ? '' : 'c-on'}" data-gp="0">خاصة · بالرمز فقط</button></div>
    <label class="c-ck" id="c-grq" ${x.pub ? '' : 'hidden'}><input type="checkbox" id="c-gr" ${g?.ask ? 'checked' : ''}>قبول الأعضاء بطلب انضمام يوافق عليه المنشئ أو المشرف</label>
    <label class="c-fl" for="c-gsj">المادة</label><select class="c-in" id="c-gsj"><option value="">كل المواد</option>${SUBJECTS.map(v => html`<option ${v === g?.subject ? 'selected' : ''}>${v}</option>`)}</select>
    <label class="c-fl" for="c-gst">المرحلة</label><select class="c-in" id="c-gst"><option value="">كل المراحل</option>${GRADES.map(v => html`<option ${v === (g ? g.grade : S.me.grade) ? 'selected' : ''}>${v}</option>`)}</select>
    <p class="c-bw" id="c-gbw"></p><button class="c-btn" data-gsv>${g ? 'حفظ التعديلات' : 'إنشاء'}</button>`, 'up');
  const pv = () => { put($('#c-gpv', s), gav(x, 56)); $('#c-gil', s).textContent = x.img ? 'تغيير صورة المجموعة' : 'صورة للمجموعة بدل الرمز'; };
  $('#c-gfi', s).onchange = async e => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; const u = await run(() => X.imageData(f, 512, 150000, true)); if (u) { x.img = u; pv(); } };
  s.onclick = async e => {
    const b = e.target.closest('button'); if (!b) return;
    const d = b.dataset;
    if (d.ge) { x.emoji = d.ge; x.img = ''; $$('[data-ge]', s).forEach(v => v.classList.toggle('c-on', v === b)); pv(); }
    else if (d.gcl) { x.tint = d.gcl; $$('[data-gcl]', s).forEach(v => v.classList.toggle('c-on', v === b)); pv(); }
    else if (d.gp) { x.pub = d.gp === '1'; $$('[data-gp]', s).forEach(v => v.classList.toggle('c-on', v === b)); $('#c-grq', s).hidden = !x.pub; }
    else if ('gsv' in d) {
      const v = { name: $('#c-gn', s).value.trim(), desc: $('#c-gd2', s).value.trim(), subject: $('#c-gsj', s).value, grade: $('#c-gst', s).value, pub: x.pub, img: x.img, ask: x.pub && $('#c-gr', s).checked, emoji: x.emoji, tint: x.tint };
      if (v.name.length < 2) return toast('اكتب اسم المجموعة');
      const bw = X.badWord(`${v.name} ${v.desc}`);
      if (bw) { $('#c-gbw', s).textContent = `فيها كلمة مسيئة «${bw}»، عدّلها لتحفظ`; return; }
      b.disabled = true;
      const id = await run(async () => {
        if (!g) return createGroup(S.uid, v);
        // من عامة إلى خاصة: رمز دخول جديد، فلا يدخلها من عرف معرفها
        const wb = writeBatch(db);
        if (!v.pub && !g.rot) { newGroupCode(wb, g.id); v.rot = true; }
        wb.update(G(g.id), v);
        await wb.commit();
        return g.id;
      }, g ? 'تم حفظ التعديلات' : 'تم إنشاء المجموعة');
      if (id === undefined) { b.disabled = false; return; }
      fx('ok'); st.gf = 'mine';
      groupSheet(id, g ? 'adm' : 'rank');
    }
  };
}
