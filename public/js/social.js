// المجتمع: المنشورات والاستفتاءات والقصص والتفاعلات والتعليقات والحفظ والكتم والبلاغات (2.6).
// كل عداد يُكتب في الدفعة نفسها مع ما يعدّه، وfirestore.rules تعيد فحصه.
import { S } from './store.js';
import { randCode, clock, today, OpError, useGoldPost } from './ops.js';
import {
  db, doc, collection, collectionGroup, query, where, orderBy, limit, startAfter, getDocs, getDoc, setDoc, updateDoc,
  deleteDoc, writeBatch, serverTimestamp, increment, documentId, Timestamp, addDoc, arrayUnion, arrayRemove, deleteField,
} from './fb.js';

const fail = m => { throw new OpError(m); };
export const newId = () => randCode(20);

// التفاعلات الخمسة. المفاتيح القديمة f c s تبقى بمعناها الأقرب
export const RX = { c: ['👍', 'إعجاب'], h: ['😊', 'رضا'], f: ['😍', 'حب'], m: ['😂', 'مضحك'], s: ['😢', 'حزين'] };
export const RXK = Object.keys(RX);
// أنواع المنشورات بأسمائها ولونها
export const KINDS = {
  vent: ['سوالف', 'var(--cm-em)'], note: ['الملاحظات', 'var(--cm-acc)'], win: ['إنجاز دراسي', '#C9A227'],
  meme: ['ميمز', 'var(--cm-tx)'], help: ['المساعدات', 'var(--cm-mu)'], poll: ['استفتاء', 'var(--cm-acc)'],
};
export const STORY_KINDS = { win: 'إنجاز دراسي', pic: 'صورة من إنجازي', text: 'نص قصير', exp: 'تجربة دراسية', done: 'احتفال بإكمال مهمة أو جلسة', me: 'شيء عني', v2: 'قصة' };
export const STORY_BG = ['a', 'b', 'c', 'd', 'e'];
export const STORY_RX = ['👏', '🔥', '😍', '💪', '😢'];
export const REPORT_KINDS = ['محتوى غير مناسب', 'إساءة', 'تحرش', 'انتحال', 'رسائل مزعجة', 'غش', 'محتوى تعليمي خاطئ', 'أخرى'];
export const PAGE = 12;
export const SEARCH_MAX = 20;
export const POLL_DAYS = [[1, 'يوم'], [3, '3 أيام'], [7, 'أسبوع']];

export const P = id => doc(db, 'posts', id);
const C = (pid, cid) => doc(db, 'posts', pid, 'comments', cid);
const mine = (c, id) => doc(db, 'users', S.uid, c, id);
const ms = t => t?.toMillis?.() ?? (t ? +t : 0);

// ---- البحث: كلمات موحّدة الكتابة (searchTokens) ----
// للعرض: حروف صغيرة دون تشكيل أو تطويل. وللبحث: تُوحَّد الهمزات والتاء المربوطة والياء أيضاً
const light = t => String(t || '').toLowerCase().normalize('NFKC').replace(/[ً-ٰٟـ]/g, '');
export const norm = t => light(t).replace(/[أإآٱ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي');
const split = t => norm(t).split(/[^\p{L}\p{N}_]+/u).filter(w => w.length >= 2 && w.length <= 24);
/** الوسوم كما كتبها الطالب، من حقلها ومن #كلمة داخل النص، خمسة على الأكثر ودون تكرار بعد التوحيد */
export function tagsOf(field, text) {
  const all = [...String(field || '').split(/[\s،,]+/), ...(String(text || '').match(/#[\p{L}\p{N}_]+/gu) || [])], seen = new Set(), out = [];
  for (const x of all) {
    const t = light(x).replace(/[^\p{L}\p{N}_]+/gu, '').slice(0, 24), k = norm(t);
    if (t.length < 2 || seen.has(k)) continue;
    seen.add(k); out.push(t);
    if (out.length === 5) break;
  }
  return out;
}
/** مفتاح الوسم في كلمات البحث: موحَّد، فيجد «#مراجعه» منشورات «#مراجعة» */
export const tagKey = t => '#' + norm(String(t).replace(/^#+/, ''));
/** كلمات البحث: مفاتيح الوسوم أولاً ثم كلمات النص والوصف والمادة، 60 كلمة على الأكثر */
export function wordsOf(tags, ...parts) {
  const out = [];
  for (const w of [...tags.map(tagKey), ...parts.flatMap(split)]) if (!out.includes(w)) { if (out.join(' ').length + w.length + 1 > 1400 || out.length >= 60) break; out.push(w); }
  return out;
}

// ---- الصور: تُصغَّر على الجهاز وتُحفظ داخل المستند ----
export async function imageData(file, maxW, max, square = false) {
  if (!file.type.startsWith('image/')) fail('اختر ملف صورة.');
  const bmp = await createImageBitmap(file).catch(() => fail('تعذر فتح الصورة.'));
  const z = Math.min(bmp.width, bmp.height), sx = square ? (bmp.width - z) / 2 : 0, sy = square ? (bmp.height - z) / 2 : 0, sw = square ? z : bmp.width, sh = square ? z : bmp.height;
  // أطول ضلع حتى maxW
  const k = Math.min(1, maxW / Math.max(sw, sh));
  let w = Math.round(sw * k), h = Math.round(sh * k), q = 0.82;
  for (;;) {
    const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    const g = cv.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); g.drawImage(bmp, sx, sy, sw, sh, 0, 0, w, h);
    const u = cv.toDataURL('image/jpeg', q);
    if (u.length <= max) return u;
    if (w < 240) fail('الصورة كبيرة جداً. اختر صورة أصغر.');
    if (q > 0.62) q -= 0.1; else { w = Math.round(w * 0.8); h = Math.round(h * 0.8); }
  }
}

// ---- إعدادات المجتمع: من لوحة المالك ----
const CFG0 = { storyHours: 24, newHours: 0, newPosts: 3, newComments: 10, autoHide: 3 };
let cfgP = null, cfgAt = 0;
export function communityCfg(fresh = false) {
  if (fresh || !cfgP || Date.now() - cfgAt > 10 * 60_000) {
    cfgAt = Date.now();
    cfgP = Promise.all([getDoc(doc(db, 'communityCfg', 'settings')).catch(() => null), getDoc(doc(db, 'config', 'community')).catch(() => null)])
      .then(([a, b]) => ({ ...CFG0, ...(b?.data() || {}), ...(a?.data() || {}) }));
  }
  return cfgP;
}
/** الحساب الجديد: أول ساعات من إنشائه بحدود يضبطها المالك. يعيد الحدود أو null */
export async function newAccount() {
  const c = await communityCfg(), at = ms(S.me?.createdAt);
  return at && clock.now() < at + c.newHours * 3600_000 ? c : null;
}
/** يكتب عدّاد اليوم للحساب الجديد في الدفعة نفسها، ويرفض ما تجاوز الحد. k: p منشور، c تعليق */
async function quota(b, k, what) {
  const c = await newAccount();
  if (!c) return;
  const ref = R_quota(), cur = (await getDoc(ref).catch(() => null))?.data() || { p: 0, c: 0 }, lim = k === 'p' ? c.newPosts : c.newComments;
  if (cur[k] >= lim) fail(`حسابك جديد، فلك ${lim} ${what} في اليوم خلال أول ${c.newHours} ساعة.`);
  b.set(ref, { p: cur.p + (k === 'p' ? 1 : 0), c: cur.c + (k === 'c' ? 1 : 0) });
}
const R_quota = () => doc(db, 'users', S.uid, 'quota', String(today()));
async function noNewImage(img) {
  if (!img) return;
  const c = await newAccount();
  if (c) fail(`الصور متاحة بعد ${c.newHours} ساعة من إنشاء حسابك.`);
}

// ---- الكلمات المسيئة: القائمة من لوحة المالك، والفحص بعد التطبيع ----
const BADK = 'madar.badWords';
let bad = null;
const badList = () => { try { return JSON.parse(localStorage.getItem(BADK) || '[]'); } catch { return []; } };
/** يحمّل القائمة ويخزنها على الجهاز. يُستدعى عند فتح المجتمع */
export async function loadBadWords() {
  const d = await getDoc(doc(db, 'communityCfg', 'badWords')).catch(() => null);
  if (d?.exists()) { localStorage.setItem(BADK, JSON.stringify(d.data().words || [])); bad = null; }
}
const esc = t => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** أول كلمة مسيئة في النص، أو '' */
export function badWord(text) {
  if (!text) return '';
  if (!bad) bad = badList().flatMap(e => [e.w, ...(e.f || [])].filter(Boolean).map(x => [e.w, new RegExp(`(^|[^\\p{L}])${esc(norm(x))}($|[^\\p{L}])`, 'u')]));
  const t = norm(text);
  for (const [w, re] of bad) if (re.test(t)) return w;
  return '';
}
const clean = (...t) => { const w = badWord(t.join(' ')); if (w) fail(`فيها كلمة مسيئة «${w}»، عدّلها لتنشر.`); };
export { clean as checkWords };

// ---- المسودة: محلية لكل نوع منشور، تُمسح عند النشر أو بزر «مسح» ----
const DK = k => `madar.draft.${k}`;
export const getDraft = k => localStorage.getItem(DK(k)) || '';
export const setDraft = (k, v) => (v ? localStorage.setItem(DK(k), v) : localStorage.removeItem(DK(k)));

// ---- الكتم: قائمة في مستند خاص بالطالب ----
let muteSet = null, muteNames = {};
export async function mutes() {
  if (!muteSet) {
    const d = (await getDoc(mine('lists', 'mute')).catch(() => null))?.data();
    muteSet = new Set(d?.u || []); muteNames = d?.names || {};
  }
  return muteSet;
}
export const mutedNames = () => ({ ...muteNames });
export async function toggleMute(uid, name) {
  const m = await mutes(), on = !m.has(uid);
  const u = on ? [...m, uid] : [...m].filter(x => x !== uid), names = { ...muteNames };
  if (on) names[uid] = String(name || '').slice(0, 40); else delete names[uid];
  if (u.length > 500) fail('وصلت إلى أكبر عدد من المكتومين.');
  await setDoc(mine('lists', 'mute'), { u, names, at: serverTimestamp() });
  muteSet = new Set(u); muteNames = names;
  return on;
}

// ---- المنشورات ----
/**
 * صفحة من المنشورات الأحدث، مع مرشح نوع أو مادة أو «بلا إجابة» أو وسم أو كلمة.
 * البحث بكلمة أو وسم: array-contains بحد 20 نتيجة. after: آخر مستند في الصفحة السابقة
 */
export async function feed({ kind = '', subject = '', unanswered = false, tag = '', word = '', after = null, n = PAGE } = {}) {
  const q = [where('hid', '==', false)];
  if (tag || word) {
    q.push(where('words', 'array-contains', tag ? tagKey(tag) : split(word)[0] || norm(word)));
    n = SEARCH_MAX;
  } else {
    if (kind) q.push(where('kind', '==', kind));
    if (kind === 'help' && unanswered) q.push(where('nc', '==', 0));
    else if (subject) q.push(where('subject', '==', subject));
  }
  q.push(orderBy('at', 'desc'));
  if (after) q.push(startAfter(after));
  q.push(limit(n));
  const s = await getDocs(query(collection(db, 'posts'), ...q));
  let v = s.docs.map(postOf);
  // الكلمات الباقية من البحث تُطابَق هنا
  const rest = word ? split(word).slice(1) : [];
  if (rest.length) v = v.filter(p => rest.every(w => (p.words || []).includes(w)));
  return { v, last: s.docs[s.docs.length - 1] || null, more: s.size === n && !(tag || word) };
}
export const postOf = d => ({ id: d.id, snap: d, ...d.data({ serverTimestamps: 'estimate' }) });
export async function postsOf(uid, after = null) {
  const s = await getDocs(query(collection(db, 'posts'), where('uid', '==', uid), orderBy('at', 'desc'), ...(after ? [startAfter(after)] : []), limit(PAGE)));
  return { v: s.docs.map(postOf), last: s.docs[s.docs.length - 1] || null, more: s.size === PAGE };
}
/** منشور واحد، أو null إن حُذف أو أُخفي عني */
const cache = new Map();
export async function getPost(id, fresh = false) {
  if (!fresh && cache.has(id)) return cache.get(id);
  const p = await getDoc(P(id)).then(d => (d.exists() ? postOf(d) : null)).catch(() => null);
  cache.set(id, p);
  return p;
}
export const forget = id => cache.delete(id);

function postBody(v, poll = false) {
  const text = v.text.trim();
  if (poll && !text) fail('اكتب سؤال الاستفتاء.');
  if (!text && !v.img && !v.qid) fail('اكتب شيئاً أو أضف صورة.');
  clean(text, v.desc || '');
  const tags = tagsOf(v.tags, text), subject = String(v.subject || '').slice(0, 40);
  return { text, img: v.img || '', desc: (v.desc || '').trim().slice(0, 200), tags, subject, words: wordsOf(tags, text, v.desc || '', subject) };
}
/** ينشر منشوراً بمعرف ثابت من فتح المحرر، فالضغط المكرر لا ينشئ نسخة ثانية */
export async function createPost(id, v) {
  const me = S.me, poll = v.kind === 'poll';
  const d = { uid: S.uid, name: me.name, avatar: me.avatar, color: me.color || 'default', kind: v.kind, ...postBody(v, poll), qid: v.qid || '', gold: false, hid: false, why: '', rx: { c: 0, h: 0, f: 0, m: 0, s: 0 }, nc: 0, lc: '', at: serverTimestamp(), ed: null, log: '' };
  if (!d.subject) delete d.subject;
  if (poll) {
    const opts = (v.opts || []).map(x => String(x).trim().slice(0, 60)).filter(Boolean);
    if (opts.length < 2) fail('أضف خيارين على الأقل.');
    if (opts.length > 12) fail('حتى 12 خياراً.');
    if (new Set(opts.map(norm)).size !== opts.length) fail('في الخيارات خياران متطابقان.');
    clean(opts.join(' '));
    const days = [1, 3, 7].includes(+v.days) ? +v.days : 3;
    Object.assign(d, { opts, pv: {}, days, endsAt: Timestamp.fromMillis(clock.now() + days * 864e5) });
  }
  await noNewImage(d.img);
  if ((await getDoc(P(id)).catch(() => null))?.exists()) return id; // وصل من قبل
  if (v.gold) await useGoldPost(S.uid, id, d);
  else { const b = writeBatch(db); b.set(P(id), d); await quota(b, 'p', 'منشورات'); await b.commit(); }
  cache.delete(id);
  return id;
}
/** التعديل: النص والمادة والصورة، وفي الاستفتاء السؤال فقط */
export async function editPost(id, v, old) {
  const poll = old?.kind === 'poll', body = postBody({ ...v, img: poll ? old.img : v.img }, poll);
  if (body.img !== (old?.img || '')) await noNewImage(body.img);
  const patch = { ...body, ed: serverTimestamp() };
  if (!patch.subject && !old?.subject) delete patch.subject;
  await updateDoc(P(id), patch);
  cache.delete(id);
}
export async function deletePost(id) { await deleteDoc(P(id)); cache.set(id, null); }
export const makeGold = id => useGoldPost(S.uid, id).then(() => cache.delete(id));

// ---- الاستفتاء ----
export const pollEnded = p => p.kind === 'poll' && ms(p.endsAt) <= clock.now();
/** صوتي في صفحة من الاستفتاءات: استعلام واحد */
export async function myVotes(ids) {
  const out = new Map();
  for (let i = 0; i < ids.length; i += 30) {
    const s = await getDocs(query(collectionGroup(db, 'votes'), where('u', '==', S.uid), where('p', 'in', ids.slice(i, i + 30)))).catch(() => null);
    s?.docs.forEach(d => out.set(d.data().p, d.data().o));
  }
  return out;
}
/** يصوّت أو يغيّر صوته أو يسحبه (o == cur). يعيد صوتي الجديد أو -1 */
export async function vote(p, o, cur = -1) {
  if (pollEnded(p)) fail('انتهى الاستفتاء.');
  const b = writeBatch(db), ref = doc(db, 'posts', p.id, 'votes', S.uid), up = {};
  if (cur === o) { b.delete(ref); up[`pv.${o}`] = increment(-1); }
  else {
    b.set(ref, { o, u: S.uid, p: p.id, at: serverTimestamp() });
    up[`pv.${o}`] = increment(1);
    if (cur >= 0) up[`pv.${cur}`] = increment(-1);
  }
  b.update(P(p.id), up);
  await b.commit();
  cache.delete(p.id);
  return cur === o ? -1 : o;
}

// ---- التفاعلات: واحد لكل طالب، يُضاف أو يُغيَّر أو يُزال ----
/** تفاعلاتي على منشورات الصفحة: استعلام واحد بدل قراءة لكل منشور */
export async function myReactions(ids) {
  const out = new Map();
  for (let i = 0; i < ids.length; i += 30) {
    const s = await getDocs(query(collectionGroup(db, 'rx'), where('u', '==', S.uid), where('p', 'in', ids.slice(i, i + 30)))).catch(() => null);
    s?.docs.forEach(d => out.set(d.data().p, d.data().r));
  }
  return out;
}
export async function react(pid, r, cur) {
  const b = writeBatch(db), ref = doc(db, 'posts', pid, 'rx', S.uid), up = {};
  if (cur === r) { b.delete(ref); up[`rx.${r}`] = increment(-1); }
  else {
    b.set(ref, { r, name: S.me.name, u: S.uid, p: pid, at: serverTimestamp() });
    up[`rx.${r}`] = increment(1);
    if (cur) up[`rx.${cur}`] = increment(-1);
  }
  b.update(P(pid), up);
  await b.commit();
  cache.delete(pid);
  return cur === r ? '' : r;
}
export async function reactors(pid, cid = '') {
  const s = await getDocs(query(cid ? collection(db, 'posts', pid, 'comments', cid, 'crx') : collection(db, 'posts', pid, 'rx'), orderBy('at', 'desc'), limit(100)));
  return s.docs.map(d => ({ uid: d.id, ...d.data() }));
}
export const rxTotal = rx => RXK.reduce((a, k) => a + Math.max(0, rx?.[k] || 0), 0);

// ---- التعليقات ----
/** كل تعليقات المنشور (حتى 300) بترتيب كتابتها، والشجرة تُبنى في الواجهة */
export async function comments(pid, n = 300) {
  const s = await getDocs(query(collection(db, 'posts', pid, 'comments'), orderBy('at'), limit(n)));
  return s.docs.map(d => ({ id: d.id, ...d.data({ serverTimestamps: 'estimate' }) }));
}
/** re: التعليق المردود عليه. الرد على رد في العمق الثاني يُكتب في المستوى نفسه */
export async function addComment(pid, cid, text, parent = null) {
  text = text.trim();
  if (!text) fail('اكتب تعليقاً.');
  clean(text);
  if (typeof parent === 'string') parent = { id: parent, d: 0, re: '' }; // النسخ السابقة: الرد على تعليق رئيسي
  if ((await getDoc(C(pid, cid)).catch(() => null))?.exists()) return; // أُرسل من قبل
  const pd = parent ? parent.d || 0 : -1, re = !parent ? '' : pd >= 2 ? parent.re : parent.id, d = !parent ? 0 : pd >= 2 ? 2 : pd + 1;
  const b = writeBatch(db);
  b.set(C(pid, cid), { uid: S.uid, name: S.me.name, avatar: S.me.avatar, re, d, text, at: serverTimestamp(), ed: null });
  b.update(P(pid), { nc: increment(1), lc: cid });
  await quota(b, 'c', 'تعليقات');
  await b.commit();
  cache.delete(pid);
}
export async function editComment(pid, cid, text) {
  text = text.trim(); clean(text);
  await updateDoc(C(pid, cid), { text, ed: serverTimestamp() });
}
/** الحذف: تعليق له ردود يبقى مكانه «حُذف هذا التعليق»، وغيره يُحذف ويُنقص العداد، ويُلغى تثبيته */
export async function deleteComment(pid, c, hasReplies = false) {
  if (typeof c === 'string') c = { id: c };
  if (hasReplies) { await updateDoc(C(pid, c.id), { del: true, text: '' }); return; }
  const b = writeBatch(db), p = await getPost(pid, true);
  b.delete(C(pid, c.id));
  if (p) b.update(P(pid), { nc: increment(-1), lc: c.id, ...((p.pins || []).includes(c.id) ? { pins: arrayRemove(c.id) } : {}) });
  await b.commit();
  cache.delete(pid);
}
/** تثبيت تعليق لصاحب المنشور: حتى 3 بترتيب تثبيتها */
export async function pinComment(p, cid, on) {
  const pins = p.pins || [];
  if (on && pins.length >= 3) fail('يمكنك تثبيت 3 تعليقات فقط. ألغِ تثبيت واحد أولاً.');
  await updateDoc(P(p.id), { pins: on ? arrayUnion(cid) : arrayRemove(cid) });
  cache.delete(p.id);
  return on ? [...pins, cid] : pins.filter(x => x !== cid);
}
export async function myCommentReactions(pid) {
  const s = await getDocs(query(collectionGroup(db, 'crx'), where('u', '==', S.uid), where('p', '==', pid))).catch(() => null);
  return new Map(s?.docs.map(d => [d.data().c, d.data().r]) || []);
}
export async function reactComment(pid, cid, r, cur) {
  const b = writeBatch(db), ref = doc(db, 'posts', pid, 'comments', cid, 'crx', S.uid), up = {};
  if (cur === r) { b.delete(ref); up[`rx.${r}`] = increment(-1); }
  else {
    b.set(ref, { r, name: S.me.name, u: S.uid, p: pid, c: cid, at: serverTimestamp() });
    up[`rx.${r}`] = increment(1);
    if (cur) up[`rx.${cur}`] = increment(-1);
  }
  b.update(C(pid, cid), up);
  await b.commit();
  return cur === r ? '' : r;
}

// ---- الحفظ والإخفاء: خاصان بصاحب الحساب ----
export async function savedOf(ids) {
  const out = new Set();
  for (let i = 0; i < ids.length; i += 30) {
    const s = await getDocs(query(collection(db, 'users', S.uid, 'saved'), where(documentId(), 'in', ids.slice(i, i + 30)))).catch(() => null);
    s?.docs.forEach(d => out.add(d.id));
  }
  return out;
}
export const save = (pid, on) => (on ? setDoc(mine('saved', pid), { at: serverTimestamp() }) : deleteDoc(mine('saved', pid)));
export async function savedList(after = null) {
  const s = await getDocs(query(collection(db, 'users', S.uid, 'saved'), orderBy('at', 'desc'), ...(after ? [startAfter(after)] : []), limit(PAGE)));
  return { v: s.docs.map(d => ({ id: d.id, at: d.data({ serverTimestamps: 'estimate' }).at })), last: s.docs[s.docs.length - 1] || null, more: s.size === PAGE };
}
export async function savedCount() {
  const s = await getDocs(query(collection(db, 'users', S.uid, 'saved'), limit(99))).catch(() => null);
  return s?.size || 0;
}
let hiddenSet = null;
export async function hidden() {
  if (!hiddenSet) hiddenSet = new Set((await getDocs(query(collection(db, 'users', S.uid, 'hidden'), limit(500))).catch(() => null))?.docs.map(d => d.id) || []);
  return hiddenSet;
}
export async function hide(pid, on) {
  await (on ? setDoc(mine('hidden', pid), { at: serverTimestamp() }) : deleteDoc(mine('hidden', pid)));
  (await hidden())[on ? 'add' : 'delete'](pid);
}
// التعليقات التي أبلغتُ عنها: تختفي عندي فوراً حتى يُقرَّر فيها
const RHK = 'madar.reportedComments';
export const reportedComments = () => { try { return new Set(JSON.parse(localStorage.getItem(RHK) || '[]')); } catch { return new Set(); } };
export function hideReportedComment(cid) { const s = reportedComments(); s.add(cid); localStorage.setItem(RHK, JSON.stringify([...s].slice(-300))); }
export const resetSocial = () => { hiddenSet = null; muteSet = null; muteNames = {}; cache.clear(); };

// ---- الوسوم الرائجة: يحسبها البوت كل ساعة من منشورات آخر 48 ساعة ----
export async function trending() {
  const d = (await getDoc(doc(db, 'communityCfg', 'trending')).catch(() => null))?.data();
  return (d?.tags || []).filter(t => t?.t && t.n > 0);
}

// ---- القصص ----
/** القصص التي لم تنتهِ مدتها، مجمّعة لكل طالب: قصصي أولاً، ثم غير المشاهدة، ودون المكتومين والمحظورين */
export async function storiesNow() {
  const [{ storyHours }, mu] = await Promise.all([communityCfg(), mutes()]);
  const from = Timestamp.fromMillis(clock.now() - storyHours * 3600_000), C0 = collection(db, 'stories');
  const qs = [query(C0, where('aud', '==', 'all'), where('at', '>', from), orderBy('at', 'desc'), limit(150)),
    query(C0, where('fr', 'array-contains', S.uid), where('at', '>', from), orderBy('at', 'desc'), limit(60)),
    query(C0, where('uid', '==', S.uid), where('at', '>', from), orderBy('at', 'desc'), limit(20))];
  const all = new Map();
  for (const s of await Promise.all(qs.map(q => getDocs(q).catch(() => null)))) s?.docs.forEach(d => all.set(d.id, { id: d.id, ...d.data({ serverTimestamps: 'estimate' }) }));
  const by = new Map();
  for (const x of [...all.values()].sort((a, b) => ms(b.at) - ms(a.at))) {
    if (S.blocks.has(x.uid) || (mu.has(x.uid) && x.uid !== S.uid) || (x.hid && x.uid !== S.uid)) continue;
    if (!by.has(x.uid)) by.set(x.uid, { uid: x.uid, name: x.name, avatar: x.avatar, items: [] });
    by.get(x.uid).items.push(x);
  }
  const v = [...by.values()].map(g => ({ ...g, items: g.items.reverse(), seen: g.items.every(i => seenStory(i.id)) }));
  return v.sort((a, b) => (b.uid === S.uid) - (a.uid === S.uid) || a.seen - b.seen);
}
export async function myStoryArchive() {
  const s = await getDocs(query(collection(db, 'stories'), where('uid', '==', S.uid), orderBy('at', 'desc'), limit(60)));
  return s.docs.map(d => ({ id: d.id, ...d.data({ serverTimestamps: 'estimate' }) }));
}
/** القصة الجديدة من المحرر: طبقات وخلفية وجمهور، وأرقام «إنجازي» وقت النشر */
export async function addStory(id, v) {
  if (!v.L) return addOldStory(id, v);
  const L = (v.L || []).slice(0, 12), text = L.filter(l => l.t === 'text').map(l => String(l.v || '').trim()).filter(Boolean).join(' · ').slice(0, 500);
  if (!L.length) fail('أضف نصاً أو صورة أو ملصقاً.');
  clean(text);
  const img = L.find(l => l.t === 'img')?.v || '';
  await noNewImage(img);
  if ((await getDoc(doc(db, 'stories', id)).catch(() => null))?.exists()) return;
  const friends = v.aud === 'friends' ? S.friends.filter(f => f.status === 'accepted').map(f => f.users.find(u => u !== S.uid)).slice(0, 500) : [];
  // الصورة تُحفظ مرة واحدة في img، وطبقتها تشير إليها
  const layers = L.map(l => (l.t === 'img' ? { ...l, v: '' } : l));
  const d = { uid: S.uid, name: S.me.name, avatar: S.me.avatar, kind: 'v2', text, img, bg: v.bg | 0, L: layers, at: serverTimestamp(), aud: v.aud === 'friends' ? 'friends' : 'all' };
  if (v.ach) d.ach = { h: +v.ach.h || 0, g: +v.ach.g || 0, d: +v.ach.d || 0 };
  if (friends.length) d.fr = friends;
  await setDoc(doc(db, 'stories', id), d);
}
// القصة بشكلها السابق (نص وصورة وخلفية بحرف)
async function addOldStory(id, v) {
  const text = (v.text || '').trim();
  if (!text && !v.img) fail('اكتب نصاً أو أضف صورة.');
  clean(text); await noNewImage(v.img);
  if ((await getDoc(doc(db, 'stories', id)).catch(() => null))?.exists()) return;
  await setDoc(doc(db, 'stories', id), { uid: S.uid, name: S.me.name, avatar: S.me.avatar, kind: v.kind, text, img: v.img || '', bg: v.bg || 'a', at: serverTimestamp(), aud: 'all' });
}
export const deleteStory = id => deleteDoc(doc(db, 'stories', id));
const SEEN = 'storySeen';
const seenMap = () => { try { return JSON.parse(localStorage.getItem(SEEN) || '{}'); } catch { return {}; } };
export const seenStory = id => id in seenMap();
/** يسجّل المشاهدة مرة واحدة لكل قصة */
export function viewStory(st) {
  const m = seenMap();
  if (st.id in m) return;
  m[st.id] = Date.now();
  const cut = Date.now() - 4 * 864e5; // ننسى ما مضى عليه أكثر من 4 أيام
  for (const k in m) if (m[k] < cut) delete m[k];
  localStorage.setItem(SEEN, JSON.stringify(m));
  if (st.uid !== S.uid) setDoc(doc(db, 'stories', st.id, 'views', S.uid), { name: S.me.name, at: serverTimestamp() }).catch(() => {});
}
/** تفاعل على القصة يراه صاحبها في قائمة المشاهدين. r = '' يسحبه */
export async function reactStory(st, r) {
  const ref = doc(db, 'stories', st.id, 'views', S.uid);
  if (!(await getDoc(ref).catch(() => null))?.exists()) await setDoc(ref, { name: S.me.name, at: serverTimestamp(), ...(r ? { r } : {}) });
  else await updateDoc(ref, { r: r || deleteField() });
}
export async function storyViews(sid) {
  const s = await getDocs(query(collection(db, 'stories', sid, 'views'), orderBy('at', 'desc'), limit(200)));
  return s.docs.map(d => ({ uid: d.id, ...d.data({ serverTimestamps: 'estimate' }) }));
}

// ---- الإبلاغ: يصل إلى المشرفين فقط، ولا يعرف صاحب المحتوى من أبلغ ----
export const report = ({ type = 'user', ref = '', uid, name, kind, note = '', content = '' }) => addDoc(collection(db, 'reports'), {
  by: S.uid, target: uid, targetName: String(name || '').slice(0, 60), kind, ref, type,
  note: String(note || '').slice(0, 800), content: String(content || '').slice(0, 1200),
  text: (note + (content ? `\nالمحتوى: ${content}` : '')).slice(0, 1200), status: 'new', at: serverTimestamp(), notified: false,
});

// ---- تقييد النشر ----
export async function myRestriction() {
  const r = await getDoc(doc(db, 'restrict', S.uid)).catch(() => null);
  const x = r?.data();
  return x && ms(x.until) > clock.now() ? x : null;
}

// ---- آخر ظهور: يراه الأصدقاء، والإخفاء متبادل ----
export const privacy = () => ({ onl: true, rcpt: true, ...(S.priv?.settings?.cm || {}) });
let beatT = 0;
export function presenceBeat(force = false) {
  if (!S.uid || (!force && Date.now() - beatT < 4 * 60_000)) return;
  beatT = Date.now();
  const p = privacy();
  setDoc(doc(db, 'presence', S.uid), { at: serverTimestamp(), hide: !p.onl, hideRead: !p.rcpt }).catch(() => {});
}
export async function presenceOf(uid) {
  if (!privacy().onl) return null;
  const d = await getDoc(doc(db, 'presence', uid)).catch(() => null);
  return d?.exists() ? d.data({ serverTimestamps: 'estimate' }) : null;
}
export function seenText(pr) {
  if (!pr?.at) return '';
  const m = Math.floor((clock.now() - ms(pr.at)) / 60_000);
  if (m < 6) return 'متصل الآن';
  if (m < 60) return `آخر ظهور قبل ${m} د`;
  if (m < 1440) return `آخر ظهور قبل ${Math.floor(m / 60)} س`;
  const d = new Date(ms(pr.at));
  return `آخر ظهور ${d.getFullYear()}/${String(d.getMonth() + 1).padStart(2, '0')}/${String(d.getDate()).padStart(2, '0')}`;
}

// ---- المحادثات المثبتة: حتى 5، الأحدث تثبيتاً أولاً، تتزامن بين الأجهزة ----
export const pinnedChats = () => S.priv?.pinnedChats || [];
export async function pinChat(id, on) {
  const cur = pinnedChats().filter(x => x !== id);
  if (on && cur.length >= 5) fail('يمكنك تثبيت 5 محادثات فقط. ألغِ تثبيت واحدة أولاً.');
  await updateDoc(doc(db, 'users', S.uid), { pinnedChats: on ? [id, ...cur] : cur });
}
// ---- ملفات الطلاب العامة: تُقرأ مرة لكل جلسة، 30 في كل استعلام ----
const pcache = new Map();
export async function profiles(ids) {
  const need = [...new Set(ids)].filter(u => u && !pcache.has(u));
  for (let i = 0; i < need.length; i += 30) {
    const s = await getDocs(query(collection(db, 'profiles'), where(documentId(), 'in', need.slice(i, i + 30)))).catch(() => null);
    s?.docs.forEach(d => pcache.set(d.id, d.data()));
  }
  return pcache;
}
export const profileOf = uid => pcache.get(uid);
export const forgetProfile = uid => pcache.delete(uid);
export { ms };
