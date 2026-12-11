// يفتح الواجهة في Chromium على المحاكي المحلي ويصوّر الصفحات بكل ثيم، ويجمع أخطاء المتصفح.
// PUB مجلد الواجهة، OUT مجلد الصور. يعمل في GitHub Actions (لا يعمل Chromium داخل PRoot على الهاتف).
import http from 'node:http';
import { readFileSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { extname, join } from 'node:path';
import { chromium } from 'playwright-core';

const PUB = process.env.PUB, OUT = process.env.OUT || 'shots', ONLY = process.env.LOOKS?.split(',');
mkdirSync(OUT, { recursive: true });
const T = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.woff2': 'font/woff2' };
const srv = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  const f = join(PUB, p);
  if (!existsSync(f)) { s.writeHead(404); s.end(); return; }
  s.writeHead(200, { 'content-type': T[extname(f)] || 'application/octet-stream' }); s.end(readFileSync(f));
}).listen(5055);

const errs = new Set();
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'ar', reducedMotion: 'reduce' });
const page = await ctx.newPage();
let where = 'start';
page.on('pageerror', e => errs.add(`${where} EXC ${e.message}`.slice(0, 400)));
page.on('console', m => { if (m.type() === 'error' && !/GrpcConnection|youtube|ERR_NAME|net::/.test(m.text())) errs.add(`${where} ${m.text()}`.slice(0, 400)); });
const shot = (n, full = false) => page.screenshot({ path: `${OUT}/${n}.png`, fullPage: full });
const settle = () => page.waitForFunction(() => document.querySelector('nav.tabs') && !document.querySelector('#view .sk'), null, { timeout: 30000 }).then(() => page.waitForTimeout(500));

// حساب جديد بالبريد على المحاكي
where = 'sign-in';
await page.goto('http://localhost:5055/?emu=1');
await page.waitForSelector('.auth form', { timeout: 60000 });
await page.click('[data-m=up]');
await page.fill('.auth [name=email]', `s${Date.now()}@t.co`); await page.fill('.auth [name=pass]', 'secret12');
await page.locator('.auth form button:not([type=button])').first().click();
where = 'setup';
await page.waitForSelector('.auth [name=name]', { timeout: 30000 });
await page.fill('.auth [name=name]', 'زينب علي');
await page.selectOption('.auth [name=grade]', 'السادس الإعدادي'); await page.selectOption('.auth [name=province]', 'بغداد');
await page.locator('.auth form button.pri').first().click();
await settle();

const looks = (await page.evaluate(() => import('/js/looks.js').then(m => m.LOOKS.map(l => l.id)))).filter(id => !ONLY || ONLY.includes(id));
const go = async h => { where = h; await page.evaluate(x => { location.hash = x; }, h); await settle(); };
for (const id of looks) {
  where = `look ${id}`;
  await page.evaluate(x => import('/js/store.js').then(m => m.saveSetting({ look: x })), id);
  await page.waitForTimeout(400);
  await go('#/'); await shot(`${id}-home`);
  await go('#/timer'); await shot(`${id}-timer`);
}
await go('#/themes'); await shot('themes', true);
await go('#/me'); await shot('me', true);

console.log('looks:', looks.length, 'browser errors:', errs.size);
for (const e of errs) console.log(' -', e);
writeFileSync(`${OUT}/errors.txt`, [...errs].join('\n'));
await browser.close(); srv.close();
process.exit(errs.size ? 1 : 0);
