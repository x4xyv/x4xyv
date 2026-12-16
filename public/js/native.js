// جسر تطبيق أندرويد. على الموقع native = false ولا يُستدعى شيء مما هنا.
import { APP } from './config.js';

const C = globalThis.Capacitor;
export const native = !!C?.isNativePlatform?.();
/** إضافات الهاتف. Madar إضافتنا في android/app، والبقية من Capacitor. */
export const P = native ? C.Plugins : {};
const quiet = p => p?.catch?.(e => console.warn('native', e?.message));

// ---- التحديث ----
/** ملف APK يرسله البوت لمن يفتح هذا الرابط. */
export const APK = `https://t.me/${APP.bot}?start=apk`;
const ver = v => String(v || '').split('.').map(n => parseInt(n, 10) || 0);
/** يعيد رقم النسخة إن كانت أحدث من هذا التطبيق. البوت يعلن آخر نسخة في config/bot.apk. */
export function newerApk(v) {
  if (!native || !v) return '';
  const a = ver(v), b = ver(APP.version);
  for (let i = 0; i < 3; i++) if ((a[i] || 0) !== (b[i] || 0)) return (a[i] || 0) > (b[i] || 0) ? String(v) : '';
  return '';
}

// ---- الشاشة ----
/** يبقي الشاشة مضاءة حتى release()، بصيغة navigator.wakeLock نفسها. */
export async function keepAwake() {
  await P.Madar.awake({ on: true });
  return { release: () => quiet(P.Madar.awake({ on: false })) };
}
/** لون أيقونات شريط الحالة ولون ما خلف الواجهة. */
export function paintBars(theme, color) {
  if (!native) return;
  quiet(P.SystemBars.setStyle({ style: theme === 'light' ? 'LIGHT' : 'DARK' }));
  quiet(P.Madar.paint({ color })); // بعد setStyle لأنه يعيد لون النافذة الأصلي
}

// ---- الملفات ----
const b64 = blob => new Promise((res, rej) => {
  const r = new FileReader();
  r.onload = () => res(r.result.split(',')[1] || '');
  r.onerror = () => rej(r.error);
  r.readAsDataURL(blob);
});
const STEP = 768 * 1024; // نمرر الملف أجزاء، فملف 60 ميغابايت دفعة واحدة يملأ الذاكرة
export async function stash(name, blob) {
  const path = `out/${name.replace(/[\\/:*?"<>|\s]+/g, ' ').trim().slice(0, 80) || 'file'}`, at = { path, directory: 'CACHE' };
  const { uri } = await P.Filesystem.writeFile({ ...at, data: await b64(blob.slice(0, STEP)), recursive: true });
  for (let i = STEP; i < blob.size; i += STEP) await P.Filesystem.appendFile({ ...at, data: await b64(blob.slice(i, i + STEP)) });
  return uri;
}
export const openFile = async (name, blob) => P.Madar.open({ uri: await stash(name, blob), type: blob.type });
/** يعيد false إن أغلق الطالب نافذة «حفظ باسم». */
export const saveFile = async (name, blob) => (await P.Madar.save({ uri: await stash(name, blob), name, type: blob.type.split(';')[0] })).saved;
/** يحفظ في «التنزيلات/مدار» مباشرة. يعيد مكان الحفظ، أو '' إن أغلق الطالب نافذة الحفظ (الهواتف الأقدم). */
export async function saveDownload(name, blob) {
  if (!P.Madar.download) return (await saveFile(name, blob)) ? 'المكان الذي اخترته' : '';
  const r = await P.Madar.download({ uri: await stash(name, blob), name, type: blob.type.split(';')[0] || 'application/octet-stream' });
  return r.saved ? r.where || 'التنزيلات' : '';
}

/** يطبع النافذة المفتوحة وحدها (الصنف pc). wide للورقة العرضية. */
export async function printSheet(name, wide = false) {
  document.body.classList.add('pc');
  try { if (native) await P.Madar.print({ name, wide }); else print(); } finally { document.body.classList.remove('pc'); }
}

// ---- الرجوع والروابط ----
/** دوال تغلق ما فوق الصفحة عند زر الرجوع، وتعيد true إن أغلقت شيئاً */
export const backHooks = [];
/** home: هل نحن في الرئيسية؟ open(hash): رابط من البوت أو من إشعار. */
export function wire({ home, open }) {
  if (!native) return;
  P.App.addListener('backButton', ({ canGoBack }) => {
    if (document.fullscreenElement) { document.exitFullscreen(); return; }
    const d = [...document.querySelectorAll('dialog[open]')].at(-1);
    if (d) { if (d.dispatchEvent(new Event('cancel', { cancelable: true })) && d.open) d.close(); return; }
    if (backHooks.some(f => f())) return; // نوافذ المجتمع فوق الصفحة
    if (home()) P.App.minimizeApp(); else if (canGoBack) history.back(); else location.hash = '#/';
  });
  const from = u => { try { const x = new URL(u, location.origin); if (x.origin === location.origin && x.hash.startsWith('#/')) open(x.hash); } catch { /* رابط غير صالح */ } };
  P.App.addListener('appUrlOpen', e => from(e.url));
  P.LocalNotifications.addListener('localNotificationActionPerformed', e => from(e.notification?.extra?.url || ''));
  // المحاضرة المكبّرة تدور مع الشاشة، من زرنا أو من زر يوتيوب
  document.addEventListener('fullscreenchange', () => quiet(P.Madar.landscape({ on: !!document.fullscreenElement?.closest('.yt') || document.body.classList.contains('fvland') })));
}
