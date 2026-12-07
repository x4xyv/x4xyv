// نقطة الاستيراد الوحيدة لحزمة Firebase.
import { initializeApp } from 'https://www.gstatic.com/firebasejs/12.12.0/firebase-app.js';
import {
  initializeFirestore, persistentLocalCache, persistentMultipleTabManager, connectFirestoreEmulator,
} from 'https://www.gstatic.com/firebasejs/12.12.0/firebase-firestore.js';
import { getAuth, initializeAuth, indexedDBLocalPersistence, browserLocalPersistence, connectAuthEmulator } from 'https://www.gstatic.com/firebasejs/12.12.0/firebase-auth.js';
import { FIREBASE } from './config.js';
import { native } from './native.js';

export * from 'https://www.gstatic.com/firebasejs/12.12.0/firebase-firestore.js';
export * as authApi from 'https://www.gstatic.com/firebasejs/12.12.0/firebase-auth.js';

export const app = initializeApp(FIREBASE);
const inBrowser = typeof window !== 'undefined';
export const db = initializeFirestore(app, inBrowser
  ? { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) }
  : {});
// getAuth يحمّل من الإنترنت نافذة دخول Google. تطبيق أندرويد لا يستعملها، فيبدأ دونها ودون شبكة
export const auth = native ? initializeAuth(app, { persistence: [indexedDBLocalPersistence, browserLocalPersistence] }) : getAuth(app);

// للتطوير المحلي فقط: localhost/?emu=1
if (inBrowser && location.hostname === 'localhost' && new URLSearchParams(location.search).has('emu')) {
  connectFirestoreEmulator(db, 'localhost', 8080);
  connectAuthEmulator(auth, 'http://localhost:9099', { disableWarnings: true });
}
