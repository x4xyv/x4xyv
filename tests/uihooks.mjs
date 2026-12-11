import { readFileSync } from 'node:fs'; import { fileURLToPath } from 'node:url';
const M = { 'firebase-app.js': 'firebase/app', 'firebase-firestore.js': 'firebase/firestore', 'firebase-auth.js': 'firebase/auth', 'firebase-messaging.js': 'firebase/messaging' };
export async function resolve(s, c, next) {
  // pdf.js الحقيقي يُختبر في المتصفح (shots.mjs). هنا بديل صغير بالواجهة نفسها
  if (s === '/vendor/pdfjs/pdf.min.js') return { url: new URL('./fakepdf.mjs', import.meta.url).href, shortCircuit: true };
  const m = s.match(/firebasejs\/[\d.]+\/(.+)$/); return m ? next(M[m[1]], { ...c, parentURL: import.meta.url }) : next(s, c);
}
export async function load(u, c, next) {
  if (!u.includes('/public/js/')) return next(u, c);
  let s = readFileSync(fileURLToPath(u), 'utf8');
  if (u.endsWith('/fb.js')) s = s.replace("{ localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) }", '{}').replaceAll("'localhost', 8080", "'127.0.0.1', 8080").replace('http://localhost:9099', 'http://127.0.0.1:9099');
  return { format: 'module', source: s, shortCircuit: true };
}
