// يجهّز www لتطبيق أندرويد: نسخة من public لا تعتمد على ملفات واجهة من الإنترنت.
// حزمة Firebase والخطوط تُنسخ من node_modules، والموقع نفسه (public) لا يتغير.
import { cp, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..'), SRC = join(ROOT, 'public'), OUT = join(ROOT, 'www'), MOD = join(ROOT, 'node_modules');
const CDN = /https:\/\/www\.gstatic\.com\/firebasejs\/([\d.]+)\/(firebase-[\w-]+\.js)/g;
const text = f => readFile(f, 'utf8');
const stop = m => { console.error(`build-www: ${m}`); process.exit(1); };

await rm(OUT, { recursive: true, force: true });
// عامل الخدمة للمتصفح وحده. الملفات هنا داخل التطبيق أصلاً
await cp(SRC, OUT, { recursive: true, filter: f => !f.endsWith('firebase-messaging-sw.js') });

// ---- Firebase ----
const have = JSON.parse(await text(join(MOD, 'firebase/package.json'))).version, need = new Set();
for (const f of await readdir(join(OUT, 'js'), { recursive: true })) {
  if (!f.endsWith('.js')) continue;
  const p = join(OUT, 'js', f), s = await text(p);
  const n = s.replace(CDN, (_, v, file) => {
    if (v !== have) stop(`${f} يستعمل Firebase ${v} والمثبّت ${have}. وحّد الإصدارين في package.json`);
    need.add(file);
    return `/vendor/firebase/${file}`;
  });
  if (n !== s) await writeFile(p, n);
}
if (!need.size) stop('لم أجد أي استيراد لـ Firebase. هل تغيّر js/fb.js؟');
need.add('firebase-app.js');
await mkdir(join(OUT, 'vendor/firebase'), { recursive: true });
for (const f of need) await writeFile(join(OUT, 'vendor/firebase', f), (await text(join(MOD, 'firebase', f))).replace(CDN, './$2').replace(/\n\/\/# sourceMappingURL=.*\s*$/, '\n'));

// ---- الخطوط ----
const FONTS = [['alexandria', ['500', '700']], ['ibm-plex-sans-arabic', ['400', '500', '600']]];
await mkdir(join(OUT, 'vendor/fonts'), { recursive: true });
let css = '';
for (const [pkg, weights] of FONTS) {
  for (const w of weights) {
    for (const set of ['arabic', 'latin']) {
      const s = await text(join(MOD, '@fontsource', pkg, `${set}-${w}.css`)), file = s.match(/files\/([\w-]+\.woff2)/)?.[1];
      if (!file) stop(`لا ملف woff2 في ${pkg} ${set} ${w}`);
      await cp(join(MOD, '@fontsource', pkg, 'files', file), join(OUT, 'vendor/fonts', file));
      // نقتصر على woff2، ويحدد unicode-range أي ملف يُستعمل لكل حرف
      const range = (await text(join(MOD, '@fontsource', pkg, `${w}.css`))).split('@font-face').find(b => b.includes(file))?.match(/unicode-range:[^;}]+/)?.[0];
      css += `@font-face { font-family: '${s.match(/font-family:\s*'([^']+)'/)[1]}'; font-weight: ${w}; font-display: swap; src: url(/vendor/fonts/${file}) format('woff2'); ${range ? `${range};` : ''} }\n`;
    }
  }
}
await writeFile(join(OUT, 'vendor/fonts.css'), css);

// ---- الصفحات ----
// ترويسات الاستضافة لا تصل إلى التطبيق، فنكتب سياسة الأمان نفسها داخل الصفحة. Capacitor يحقن جسره كسطر برمجي في إصدارات WebView القديمة
const csp = JSON.parse(await text(join(ROOT, 'firebase.json'))).hosting.headers.flatMap(h => h.headers).find(h => h.key === 'Content-Security-Policy').value
  .replace("script-src 'self'", "script-src 'self' 'unsafe-inline'").replace('font-src', "font-src 'self'");
for (const f of ['index.html', 'policy.html']) {
  const p = join(OUT, f), s = (await text(p)).replace(/<link rel="preconnect"[^>]*>\n?/g, '').replace(/<link rel="stylesheet" href="https:\/\/fonts\.googleapis\.com[^>]*>/, '<link rel="stylesheet" href="/vendor/fonts.css">').replace(/(<meta charset="utf-8">)/, `$1\n<meta http-equiv="Content-Security-Policy" content="${csp}">`);
  if (!s.includes('/vendor/fonts.css') || !s.includes('Content-Security-Policy')) stop(`لم أجد في ${f} ما أستبدله`);
  await writeFile(p, s);
}

// ---- فحص: لا برمجة ولا تنسيق ولا خط يأتي من الإنترنت. صور المحاضرات ومشغّل يوتيوب محتوى وليست واجهة ----
for (const f of await readdir(OUT, { recursive: true })) {
  if (!/\.(js|html|css)$/.test(f)) continue;
  const s = await text(join(OUT, f)), m = s.match(/(?:\bfrom|\bimport\(?|@import|url\(|<script[^>]+src=|rel="stylesheet"[^>]*href=)\s*["']?(https?:\/\/[^"')\s]+)/);
  if (m) stop(`${f} يحمّل ${m[1]} من الإنترنت`);
}
console.log(`www جاهز: Firebase ${have} (${need.size} ملفات) و${css.split('@font-face').length - 1} خطوط داخل التطبيق.`);
