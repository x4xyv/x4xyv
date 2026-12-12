// حجب التطبيقات في التركيز العميق، في تطبيق أندرويد. الحجب نفسه في FocusGuard.java،
// وهذا الملف يخبره بما يُحجب ومتى، حسب الجلسة الجارية وحدها.
import { S, setting } from './store.js';
import { native, P } from './native.js';
import { focusWindows, clock } from './ops.js';

/** المحجوبة افتراضياً، وحزمها المعروفة (النسخة العادية والخفيفة). */
export const BLOCK = [
  { k: 'facebook', name: 'فيسبوك', pk: ['com.facebook.katana', 'com.facebook.lite'] },
  { k: 'messenger', name: 'ماسنجر', pk: ['com.facebook.orca', 'com.facebook.mlite'] },
  { k: 'instagram', name: 'إنستغرام', pk: ['com.instagram.android', 'com.instagram.lite'] },
  { k: 'tiktok', name: 'تيك توك', pk: ['com.zhiliaoapp.musically', 'com.ss.android.ugc.trill', 'com.zhiliaoapp.musically.go'] },
  { k: 'snapchat', name: 'سناب شات', pk: ['com.snapchat.android'] },
];
/** يزيل الطالب من الافتراضية تطبيقاً أو اثنين، بخمسين نجمة لكل واحد. */
export const FREE_MAX = 2, FREE_PRICE = 50;
/** أقصى عدد للتطبيقات التي يضيفها الطالب بنفسه. */
export const EXTRA_MAX = 30;

const ms = t => (t?.toMillis ? t.toMillis() : t instanceof Date ? t.getTime() : Number(t) || Date.now());
export const freeApps = () => S.me?.freeApps || [];
export const extraApps = () => setting('blockExtra') || [];

/** الحزم المحجوبة: الافتراضية عدا ما أزاله الطالب، ومعها ما أضافه. */
export function blockedPackages() {
  const free = freeApps();
  return [...new Set([...BLOCK.filter(a => !free.includes(a.k)).flatMap(a => a.pk), ...extraApps()])];
}

/** متى يُفتح المحجوب الآن: نهاية وقت الدراسة الجاري (بساعة الخادم)، وهل هي نهاية الجلسة. null خارج أوقات الدراسة. */
export function openAt(l = S.live, now = clock.now()) {
  if (!l || l.focus !== 'deep') return null;
  const w = focusWindows(l), i = w.findIndex(([a, b]) => now >= a && now < b);
  return i < 0 ? null : { at: w[i][1], last: i === w.length - 1 };
}

let last = '';
/**
 * يشغّل الحجب في جلسة التركيز العميق الجارية، ويوقفه في غيرها. يُستدعى عند كل تغير في الجلسة أو القوائم.
 * يأخذ الهاتف أوقات الدراسة كلها بساعته هو، فيحجب فيها وحدها ويفتح في الاستراحات وإن أُغلق مدار.
 * والوضع الصارم يمنع الإعدادات وإزالة التطبيقات في أوقات الدراسة، فلا يُوقف الحجب قبل النهاية.
 */
export function syncGuard() {
  if (!native || !P.Madar?.guard) return;
  const l = S.live, on = !!(l && l.focus === 'deep' && l.startedAt);
  const sec = t => Math.round((t - clock.offset) / 1000) * 1000;
  const windows = on ? focusWindows(l).map(([a, b]) => [sec(a), sec(b)]) : [];
  const until = on ? (windows.at(-1)?.[1] || ms(l.startedAt)) + 60_000 : 0;
  const apps = on ? blockedPackages() : [];
  const key = JSON.stringify([on, windows, apps]);
  if (key === last) return;
  last = key;
  P.Madar.guard({ on, apps, until, windows, strict: on }).catch(e => { last = ''; console.warn('guard', e?.message); });
}

/** هل فعّل الطالب خدمة الحجب في إعدادات الهاتف؟ على الموقع: لا يوجد حجب. */
export async function guardOn() {
  if (!native || !P.Madar?.guardStatus) return false;
  return (await P.Madar.guardStatus().catch(() => ({ enabled: false }))).enabled;
}
export const openGuardSettings = () => P.Madar.guardSettings();
/** التطبيقات المثبتة على الهاتف: [{pkg, label}]. */
export const installedApps = async () => (await P.Madar.apps()).apps || [];
