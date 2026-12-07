// نقطة الاستيراد الوحيدة لحزمة Firebase.
import { initializeApp } from 'https://www.gstatic.com/firebasejs/12.12.0/firebase-app.js';
import {
  initializeFirestore, persistentLocalCache, persistentMultipleTabManager, connectFirestoreEmulator,
} from 'https://www.gstatic.com/firebasejs/12.12.0/firebase-firestore.js';
import { getAuth, connectAuthEmulator } from 'https://www.gstatic.com/firebasejs/12.12.0/firebase-auth.js';
import { FIREBASE } from './config.js';

export * from 'https://www.gstatic.com/firebasejs/12.12.0/firebase-firestore.js';
export * as authApi from 'https://www.gstatic.com/firebasejs/12.12.0/firebase-auth.js';

export const app = initializeApp(FIREBASE);
const inBrowser = typeof window !== 'undefined';
export const db = initializeFirestore(app, inBrowser
  ? { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) }
  : {});
export const auth = getAuth(app);

// للتطوير المحلي فقط: localhost/?emu=1
if (inBrowser && location.hostname === 'localhost' && new URLSearchParams(location.search).has('emu')) {
  connectFirestoreEmulator(db, 'localhost', 8080);
  connectAuthEmulator(auth, 'http://localhost:9099', { disableWarnings: true });
}
