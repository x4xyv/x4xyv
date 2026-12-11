// إعدادات التطبيق العامة. مفتاح apiKey هنا عام بطبيعته (يعرّف المشروع فقط)؛
// الحماية الفعلية في firestore.rules. لا تضع هنا أي توكن أو مفتاح خدمة.
export const FIREBASE = {
  apiKey: 'AIzaSyAc51j5i9UWaWjXxa_bIYKo1WSOhyew9As',
  authDomain: 'x4xyv-b2abb.firebaseapp.com',
  projectId: 'x4xyv-b2abb',
  storageBucket: 'x4xyv-b2abb.firebasestorage.app',
  messagingSenderId: '1036452466858',
  appId: '1:1036452466858:web:d824c8d399aedca76480d3',
};

export const APP = {
  name: 'مدار للدراسة',
  tagline: 'كل دقيقة دراسة تدفع كوكبك إلى الأمام',
  version: '2.4.1',
  bot: 'Heksjsjs_bot',
  channel: 'Manhajak_Darasy',
  // اختياري: مفتاح Web Push خاص بالمشروع (Console ← Cloud Messaging). فارغ = المفتاح الافتراضي لـ Firebase.
  vapidKey: '',
  // فعّلها بعد تشغيل مزوّد Google من Firebase Console ← Authentication.
  googleSignIn: false,
};
