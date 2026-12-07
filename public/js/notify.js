// أصوات المنبّه، إشعارات الجهاز، وتسجيل FCM.
import { app, updateDoc, arrayUnion, arrayRemove } from './fb.js';
import { APP } from './config.js';
import { R } from './ops.js';
import { S, setting } from './store.js';

export const SOUNDS = {
  bell: ['جرس', [880, 1047, 1319, 1568], .17, 'triangle'], soft: ['هادئ', [523, 659, 784], .32, 'sine'],
  orbit: ['مدار', [392, 523, 392, 659], .22, 'triangle'], alert: ['إنذار', [988, 740, 988, 740, 988], .14, 'square'], none: ['دون صوت', [], 0, 'sine'],
};
let ctx, loop;
export function unlockAudio() {
  ctx ??= new (window.AudioContext || window.webkitAudioContext)();
  if (ctx.state === 'suspended') ctx.resume();
}
export function play(id) {
  const [, notes, gap, type] = SOUNDS[id] || SOUNDS.bell;
  if (!notes.length) return;
  try {
    unlockAudio();
    const vol = setting('volume') / 100 * (type === 'square' ? .18 : .5);
    notes.forEach((f, i) => {
      const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime + i * gap;
      o.type = type; o.frequency.value = f; o.connect(g).connect(ctx.destination);
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .03); g.gain.exponentialRampToValueAtTime(.001, t + gap * 1.5);
      o.start(t); o.stop(t + gap * 1.6);
    });
  } catch { /* المتصفح يمنع الصوت قبل أول لمسة */ }
}
export function playAlarm() {
  stopAlarm();
  const beat = () => { play(setting('sound')); if (setting('vibrate')) navigator.vibrate?.([400, 120, 400]); };
  let n = 0; beat();
  loop = setInterval(() => (++n > 40 ? stopAlarm() : beat()), 2600);
}
export function stopAlarm() { clearInterval(loop); navigator.vibrate?.(0); }

export async function notifyLocal(title, body, kind) {
  if (kind === 'break') play(setting('breakSound')); else if (kind === 'work') play(setting('sound'));
  if (!document.hidden || !('Notification' in window) || Notification.permission !== 'granted') return;
  const reg = await navigator.serviceWorker?.getRegistration();
  reg?.showNotification(title, { body, icon: '/icons/icon-192.png', badge: '/icons/icon-192.png', tag: 'session', renotify: true, dir: 'rtl', lang: 'ar', data: { url: '/#/timer' } });
}

// ---- الإشعارات البعيدة ----
let token = null;
export const pushState = () => !('Notification' in window) || !('serviceWorker' in navigator) ? 'none' : Notification.permission;
async function register() {
  const M = await import('https://www.gstatic.com/firebasejs/12.12.0/firebase-messaging.js');
  if (!(await M.isSupported())) return false;
  const reg = await navigator.serviceWorker.ready;
  const m = M.getMessaging(app);
  token = await M.getToken(m, { serviceWorkerRegistration: reg, ...(APP.vapidKey ? { vapidKey: APP.vapidKey } : {}) });
  const have = S.priv?.fcmTokens || [];
  if (token && !have.includes(token)) {
    // حتى 10 أجهزة: الأقدم يُستبدل
    await updateDoc(R.user(S.uid), { fcmTokens: have.length >= 10 ? [...have.slice(1), token] : arrayUnion(token) });
  }
  return !!token;
}
export async function enablePush() {
  if (pushState() === 'none') return 'none';
  if (await Notification.requestPermission() !== 'granted') return Notification.permission;
  return (await register()) ? 'granted' : 'failed';
}
export function initPush() {
  if (pushState() === 'granted' && location.protocol === 'https:') register().catch(e => console.warn('push', e.message));
}
export async function dropToken() {
  if (token && S.uid) await updateDoc(R.user(S.uid), { fcmTokens: arrayRemove(token) }).catch(() => {});
}
