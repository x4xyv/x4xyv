// يوجّه روابط gstatic إلى حزمة npm نفسها، ويعدّ ملفات التطبيق وحدات ES
import { readFileSync } from 'node:fs'; import { fileURLToPath } from 'node:url';
const M = { 'firebase-app.js': 'firebase/app', 'firebase-firestore.js': 'firebase/firestore', 'firebase-auth.js': 'firebase/auth' };
export async function resolve(s, c, next) { const m = s.match(/firebasejs\/[\d.]+\/(.+)$/); return m ? next(M[m[1]], { ...c, parentURL: import.meta.url }) : next(s, c); }
export async function load(u, c, next) { return u.includes('/public/js/') ? { format: 'module', source: readFileSync(fileURLToPath(u), 'utf8'), shortCircuit: true } : next(u, c); }
