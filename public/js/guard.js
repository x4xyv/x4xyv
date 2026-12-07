// تحدٍّ واحد في الوقت نفسه: من اشترك في تحدي تيليغرام يُسأل قبل أن يدخل تحدياً أو جلسة أخرى.
import { S } from './store.js';
import { clock, leaveChallenge } from './ops.js';
import { choose, mmss, hm, busy } from './ui.js';

/** التحدي الجماعي الجاري إن كان الطالب مشتركاً فيه، سواء انضم من تيليغرام أو من التطبيق. */
export function myBotChallenge() {
  const c = S.challenge;
  return c?.status === 'active' && S.join && c.endAtUnix > clock.now() / 1000 ? c : null;
}

/**
 * يعيد 'ok' للمتابعة، أو 'stay' إن اختار البقاء في تحدي تيليغرام، أو 'both' لجلسة ضمن التحدي نفسه.
 * what: ما يريد الدخول إليه، مثل «تحدي الفرق». session: الطلب جلسة دراسة.
 */
export async function askBotChallenge(what, { session = false } = {}) {
  const c = myBotChallenge();
  if (!c) return 'ok';
  const left = c.endAtUnix - clock.now() / 1000;
  const r = await choose('أنت مشترك في تحدي تيليغرام', `التحدي جارٍ الآن وبقي منه ${mmss(left)}. هل تستمر فيه أم تلغيه وتنتقل إلى ${what}؟`, [
    ...(session && left >= 300 ? [['both', `استمر فيه وشغّل المؤقت لما بقي (${hm(left)})`, 'pri']] : []),
    ['stay', 'الاستمرار في تحدي تيليغرام', session && left >= 300 ? '' : 'pri'],
    ['leave', `إلغاء اشتراكي والانتقال إلى ${what}`, 'danger'],
  ]);
  if (r === 'both') return 'both';
  if (r !== 'leave') return 'stay';
  return (await busy(null, () => leaveChallenge(S.uid, c.challengeId), 'أُلغي اشتراكك في تحدي تيليغرام.')) ? 'ok' : 'stay';
}
