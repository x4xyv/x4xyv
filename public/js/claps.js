// التشجيع في «يدرسون الآن» (2.6): لمسة دون نص، مرة لكل طالب في الجلسة الواحدة، و20 في اليوم لكل مرسل.
// claps/{الجلسة_المرسل}: to، from، sid، day، at. والعداد اليومي في clapDay/{المرسل_اليوم}، والقواعد تتحقق من الاثنين.
import { S } from './store.js';
import { today, OpError } from './ops.js';
import { db, doc, getDoc, writeBatch, serverTimestamp, increment } from './fb.js';

const KEY = 'madar.claps', DAY_MAX = 20;
const sent = () => { try { const v = JSON.parse(localStorage.getItem(KEY) || '{}'); return v.day === today() ? v : { day: today(), sids: [] }; } catch { return { day: today(), sids: [] }; } };
const mark = sid => { const v = sent(); if (!v.sids.includes(sid)) v.sids.push(sid); try { localStorage.setItem(KEY, JSON.stringify(v)); } catch { /* */ } };
export const clapped = sid => sent().sids.includes(sid);
/** هل يظهر زر التشجيع لهذه الجلسة؟ */
export const canClap = l => !!l && l.uid !== S.uid && !l.noClap && !l.void && !!l.sid;

export async function clap(l) {
  if (clapped(l.sid)) return false;
  const day = today(), cnt = doc(db, 'clapDay', `${S.uid}_${day}`);
  const have = await getDoc(cnt).catch(() => null), n = have?.data()?.n || 0;
  if (n >= DAY_MAX) throw new OpError(`شجّعت ${DAY_MAX} طالباً اليوم. عد غداً.`);
  const w = writeBatch(db);
  w.set(doc(db, 'claps', `${l.sid}_${S.uid}`), { to: l.uid, from: S.uid, sid: l.sid, day, at: serverTimestamp() });
  if (have?.exists()) w.update(cnt, { n: increment(1) }); else w.set(cnt, { n: 1 });
  try { await w.commit(); } catch (e) {
    // شجّعه من جهاز آخر، أو أوقف التشجيع، أو انتهت الجلسة
    if (e.code === 'permission-denied') { mark(l.sid); throw new OpError('لا يمكن تشجيع هذه الجلسة الآن.'); }
    throw e;
  }
  mark(l.sid);
  return true;
}
