// المجتمع (2.4): المنشورات والقصص والتفاعلات والتعليقات والحفظ والإخفاء.
// كل عداد يُكتب في الدفعة نفسها مع ما يعدّه، وfirestore.rules تعيد فحصه.
import { S } from './store.js';
import { randCode, clock, OpError, useGoldPost } from './ops.js';
import {
  db, doc, collection, collectionGroup, query, where, orderBy, limit, startAfter, getDocs, getDoc, setDoc, updateDoc,
  deleteDoc, writeBatch, serverTimestamp, increment, documentId, Timestamp, addDoc,
} from './fb.js';

const fail = m => { throw new OpError(m); };
export const newId = () => randCode(20);

// التفاعلات الثلاثة الموجودة في مدار، بلا زيادة
export const RX = { f: ['❤️‍🔥', 'رائع'], c: ['👏', 'تصفيق'], s: ['😭', 'مؤثر'] };
// أنواع المنشورات. «ستوري» يفتح محرر القصص
export const KINDS = { note: ['ملاحظة', 'note'], vent: ['فضفضة', 'chat'], meme: ['ميمز', 'smile'], win: ['إنجاز دراسي', 'medal'] };
export const STORY_KINDS = { win: 'إنجاز دراسي', pic: 'صورة من إنجازي', text: 'نص قصير', exp: 'تجربة دراسية', done: 'احتفال بإكمال مهمة أو جلسة', me: 'شيء عني' };
export const STORY_BG = ['a', 'b', 'c', 'd', 'e'];
export const REPORT_KINDS = ['محتوى غير مناسب', 'إساءة', 'تحرش', 'انتحال', 'رسائل مزعجة', 'غش', 'محتوى تعليمي خاطئ', 'أخرى'];
export const PAGE = 12;

export const P = id => doc(db, 'posts', id);
const C = (pid, cid) => doc(db, 'posts', pid, 'comments', cid);
const mine = (c, id) => doc(db, 'users', S.uid, c, id);
const ms = t => t?.toMillis?.() ?? (t ? +t : 0);

// ---- البحث: كلمات موحّدة الكتابة ----
// للعرض: حروف صغيرة دون تشكيل أو تطويل. وللبحث: تُوحَّد الهمزات والتاء المربوطة والياء أيضاً
const light = t => String(t || '').toLowerCase().normalize('NFKC').replace(/[ً-ٰٟـ]/g, '');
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
/** كلمات البحث: مفاتيح الوسوم أولاً ثم كلمات النص والوصف، 60 كلمة على الأكثر */
export function wordsOf(tags, ...parts) {
  const out = [];
  for (const w of [...tags.map(tagKey), ...parts.flatMap(split)]) if (!out.includes(w)) { if (out.join(' ').length + w.length + 1 > 1400 || out.length >= 60) break; out.push(w); }
  return out;
}

// ---- الصور: تُصغَّر على الجهاز وتُحفظ داخل المستند ----
export async function imageData(file, maxW, max) {
  if (!file.type.startsWith('image/')) fail('اختر ملف صورة.');
  const bmp = await createImageBitmap(file).catch(() => fail('تعذر فتح الصورة.'));
  let w = Math.min(maxW, bmp.width), h = Math.round(bmp.height * w / bmp.width), q = 0.82;
  for (;;) {
    const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    const g = cv.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); g.drawImage(bmp, 0, 0, w, h);
    const u = cv.toDataURL('image/jpeg', q);
    if (u.length <= max) return u;
    if (w < 360) fail('الصورة كبيرة جداً. اختر صورة أصغر.');
    if (q > 0.62) q -= 0.1; else { w = Math.round(w * 0.8); h = Math.round(h * 0.8); }
  }
}

// ---- المنشورات ----
/** صفحة من المنشورات الأحدث، مع مرشح نوع أو وسم أو كلمة. after: آخر مستند في الصفحة السابقة */
export async function feed({ kind = '', tag = '', word = '', after = null, n = PAGE } = {}) {
  const q = [where('hid', '==', false)];
  if (kind) q.push(where('kind', '==', kind));
  else if (tag) q.push(where('words', 'array-contains', tagKey(tag)));
  else if (word) q.push(where('words', 'array-contains', split(word)[0] || norm(word)));
  q.push(orderBy('at', 'desc'));
  if (after) q.push(startAfter(after));
  q.push(limit(n));
  const s = await getDocs(query(collection(db, 'posts'), ...q));
  let v = s.docs.map(postOf);
  // الكلمات الباقية من البحث تُطابَق هنا
  const rest = word ? split(word).slice(1) : [];
  if (rest.length) v = v.filter(p => rest.every(w => (p.words || []).includes(w)));
  return { v, last: s.docs[s.docs.length - 1] || null, more: s.size === n };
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

function postBody(v) {
  const text = v.text.trim();
  if (!text && !v.img && !v.qid) fail('اكتب شيئاً أو أضف صورة.');
  const tags = tagsOf(v.tags, text);
  return { kind: v.kind, text, img: v.img || '', desc: (v.desc || '').trim().slice(0, 200), tags, words: wordsOf(tags, text, v.desc || '') };
}
/** ينشر منشوراً بمعرف ثابت من فتح المحرر، فالضغط المكرر لا ينشئ نسخة ثانية */
export async function createPost(id, v) {
  const me = S.me, d = { uid: S.uid, name: me.name, avatar: me.avatar, color: me.color || 'default', ...postBody(v), qid: v.qid || '', gold: false, hid: false, why: '', rx: { f: 0, c: 0, s: 0 }, nc: 0, lc: '', at: serverTimestamp(), ed: null, log: '' };
  if ((await getDoc(P(id)).catch(() => null))?.exists()) return id; // وصل من قبل
  if (v.gold) await useGoldPost(S.uid, id, d);
  else await setDoc(P(id), d);
  cache.delete(id);
  return id;
}
export async function editPost(id, v) {
  await updateDoc(P(id), { ...postBody(v), ed: serverTimestamp() });
  cache.delete(id);
}
export async function deletePost(id) { await deleteDoc(P(id)); cache.set(id, null); }
export const makeGold = id => useGoldPost(S.uid, id).then(() => cache.delete(id));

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
export async function reactors(pid) {
  const s = await getDocs(query(collection(db, 'posts', pid, 'rx'), orderBy('at', 'desc'), limit(60)));
  return s.docs.map(d => ({ uid: d.id, ...d.data() }));
}

// ---- التعليقات ----
export async function comments(pid, after = null, n = 30) {
  const s = await getDocs(query(collection(db, 'posts', pid, 'comments'), orderBy('at'), ...(after ? [startAfter(after)] : []), limit(n)));
  return { v: s.docs.map(d => ({ id: d.id, snap: d, ...d.data({ serverTimestamps: 'estimate' }) })), last: s.docs[s.docs.length - 1] || null, more: s.size === n };
}
export async function addComment(pid, cid, text, re = '') {
  if ((await getDoc(C(pid, cid)).catch(() => null))?.exists()) return; // أُرسل من قبل
  const b = writeBatch(db);
  b.set(C(pid, cid), { uid: S.uid, name: S.me.name, avatar: S.me.avatar, re, text: text.trim(), at: serverTimestamp(), ed: null });
  b.update(P(pid), { nc: increment(1), lc: cid });
  await b.commit();
  cache.delete(pid);
}
export const editComment = (pid, cid, text) => updateDoc(C(pid, cid), { text: text.trim(), ed: serverTimestamp() });
export async function deleteComment(pid, cid) {
  const b = writeBatch(db);
  b.delete(C(pid, cid));
  if (await getPost(pid, true)) b.update(P(pid), { nc: increment(-1), lc: cid });
  await b.commit();
  cache.delete(pid);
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
let hiddenSet = null;
export async function hidden() {
  if (!hiddenSet) hiddenSet = new Set((await getDocs(query(collection(db, 'users', S.uid, 'hidden'), limit(500))).catch(() => null))?.docs.map(d => d.id) || []);
  return hiddenSet;
}
export async function hide(pid, on) {
  await (on ? setDoc(mine('hidden', pid), { at: serverTimestamp() }) : deleteDoc(mine('hidden', pid)));
  (await hidden())[on ? 'add' : 'delete'](pid);
}
export const resetSocial = () => { hiddenSet = null; cache.clear(); };

// ---- القصص ----
export async function communityCfg() {
  const c = await getDoc(doc(db, 'config', 'community')).catch(() => null);
  return { storyHours: 24, ...(c?.data() || {}) };
}
/** القصص التي لم تنتهِ مدتها، مجمّعة لكل طالب: الأحدث أولاً، وقصصي في البداية */
export async function storiesNow() {
  const { storyHours } = await communityCfg();
  const from = Timestamp.fromMillis(clock.now() - storyHours * 3600_000);
  const s = await getDocs(query(collection(db, 'stories'), where('at', '>', from), orderBy('at', 'desc'), limit(150)));
  const by = new Map();
  for (const d of s.docs) {
    const x = { id: d.id, ...d.data({ serverTimestamps: 'estimate' }) };
    if (S.blocks.has(x.uid)) continue;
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
export async function addStory(id, v) {
  const text = (v.text || '').trim();
  if (!text && !v.img) fail('اكتب نصاً أو أضف صورة.');
  if ((await getDoc(doc(db, 'stories', id)).catch(() => null))?.exists()) return;
  await setDoc(doc(db, 'stories', id), { uid: S.uid, name: S.me.name, avatar: S.me.avatar, kind: v.kind, text, img: v.img || '', bg: v.bg || 'a', at: serverTimestamp() });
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
export async function storyViews(sid) {
  const s = await getDocs(query(collection(db, 'stories', sid, 'views'), orderBy('at', 'desc'), limit(100)));
  return s.docs.map(d => ({ uid: d.id, ...d.data({ serverTimestamps: 'estimate' }) }));
}

// ---- الإبلاغ: يصل إلى المشرفين فقط ----
export const report = ({ ref = '', uid, name, kind, text = '', quote = '' }) => addDoc(collection(db, 'reports'), {
  by: S.uid, target: uid, targetName: String(name || '').slice(0, 60), kind, ref,
  text: (text + (quote ? `\nالمحتوى: ${quote}` : '')).slice(0, 1200), status: 'new', at: serverTimestamp(), notified: false,
});

// ---- تقييد النشر ----
export async function myRestriction() {
  const r = await getDoc(doc(db, 'restrict', S.uid)).catch(() => null);
  const x = r?.data();
  return x && ms(x.until) > clock.now() ? x : null;
}
export { ms };
