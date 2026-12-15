// الحالة المشتركة: ملفي، إعداداتي، جلستي، تحدي البوت. كل تغيير يطلق حدثاً باسمه.
import { db, doc, onSnapshot, collection, query, where, limit, updateDoc } from './fb.js';
import { R } from './ops.js';

export const S = { uid: null, user: null, me: null, priv: null, live: null, challenge: null, join: null, inv: new Map(), role: null, config: null, ctl: null, bot: null, friends: [], unread: 0, trialLook: null, blocks: new Set(), chats: [], dm: 0 };
const bus = new EventTarget();
export const emit = k => bus.dispatchEvent(new Event(k));
export function on(keys, fn) {
  const ks = keys.split(' ');
  ks.forEach(k => bus.addEventListener(k, fn));
  return () => ks.forEach(k => bus.removeEventListener(k, fn));
}

let unsubs = [], joinUnsub = null;
const watch = (ref, fn) => unsubs.push(onSnapshot(ref, fn, e => console.warn('listen', ref.path || '', e.code)));
const data = s => (s.exists() ? s.data({ serverTimestamps: 'estimate' }) : null);

export function attach(uid) {
  detach();
  S.uid = uid;
  return new Promise(ready => {
    watch(R.profile(uid), s => { S.me = data(s); emit('me'); ready(); });
    watch(R.user(uid), s => { S.priv = data(s); emit('priv'); });
    watch(R.live(uid), s => { S.live = data(s); emit('live'); });
    watch(R.subs(uid, 'inventory'), s => { S.inv = new Map(s.docs.map(d => [d.id, d.data()])); emit('inv'); });
    watch(doc(db, 'admins', uid), s => { S.role = data(s)?.role || null; emit('role'); });
    watch(doc(db, 'config', 'app'), s => { S.config = data(s); emit('config'); });
    watch(doc(db, 'config', 'ctl'), s => { S.ctl = data(s); S.ctlReady = true; emit('ctl'); });
    watch(doc(db, 'config', 'bot'), s => { S.bot = data(s); emit('bot'); });
    watch(query(collection(db, 'friendships'), where('users', 'array-contains', uid)), s => {
      S.friends = s.docs.map(d => ({ id: d.id, ...d.data() })); emit('friends');
    });
    watch(query(R.subs(uid, 'inbox'), where('read', '==', false), limit(10)), s => { S.unread = s.size; emit('unread'); });
    // من حظرتهم: تختفي منشوراتهم وقصصهم عندي. والمحادثات لعدد غير المقروء
    watch(R.subs(uid, 'blocks'), s => { S.blocks = new Set(s.docs.map(d => d.id)); emit('blocks'); });
    watch(query(collection(db, 'chats'), where('users', 'array-contains', uid)), s => {
      S.chats = s.docs.map(d => ({ id: d.id, ...d.data({ serverTimestamps: 'estimate' }) }));
      S.dm = S.chats.filter(c => !chatHidden(c)).reduce((a, c) => a + (c.un?.[uid] || 0), 0); emit('dm');
    });
    watch(doc(db, 'challenges', 'current'), s => {
      const c = data(s), changed = c?.challengeId !== S.challenge?.challengeId;
      S.challenge = c;
      if (changed) {
        joinUnsub?.(); joinUnsub = null; S.join = null;
        if (c?.challengeId) joinUnsub = onSnapshot(doc(db, 'challengeJoins', `${c.challengeId}_${uid}`), j => { const x = data(j); S.join = x?.answer === 'left' ? null : x; emit('challenge'); }, () => {});
      }
      emit('challenge');
    });
  });
}
export function detach() {
  unsubs.forEach(f => f()); unsubs = [];
  joinUnsub?.(); joinUnsub = null;
  Object.assign(S, { uid: null, me: null, priv: null, live: null, challenge: null, join: null, inv: new Map(), role: null, friends: [], unread: 0, blocks: new Set(), chats: [], dm: 0 });
}

export const owns = id => S.inv.has(id);
const ms = t => t?.toMillis?.() ?? 0;
/** حذفتُ المحادثة من قائمتي ولم يصل بعدها جديد */
export const chatHidden = c => ms(c.hide?.[S.uid]) >= ms(c.lastAt);
export const other = f => f.users.find(u => u !== S.uid);
export const friendsOk = () => S.friends.filter(f => f.status === 'accepted');
export const botOnline = () => !!S.bot?.beat && Date.now() - S.bot.beat.toMillis() < 10 * 60_000;

export const DEF = { goalMin: 180, theme: 'dark', skin: '', sound: 'bell', breakSound: 'soft', volume: 70, pub: true, shape: '', remind: true, vibrate: true, work: 50, rest: 10 };
export const setting = k => S.priv?.settings?.[k] ?? DEF[k];
/** من يرى جلساتي (2.6): الجميع، أو الأصدقاء فقط، أو لا أحد. الإعداد القديم pub يبقى للنسخ الأقدم. */
export const liveAud = () => setting('liveAud') || (setting('pub') === false ? 'none' : 'all');
export const liveVis = () => { const a = liveAud(); return a === 'friends' ? { pub: false, aud: 'friends' } : { pub: a === 'all' }; };
export async function saveSetting(patch) {
  const settings = { ...(S.priv?.settings || {}), ...patch };
  if (S.priv) S.priv.settings = settings;
  emit('priv');
  await updateDoc(R.user(S.uid), { settings });
}
