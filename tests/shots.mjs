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

// بيانات عرض على المحاكي فقط: طلاب وجلسات جارية، لتظهر «يدرسون الآن» ومنصة المتصدرين
where = 'seed';
const H = 'http://127.0.0.1:8080', PR = 'x4xyv-b2abb';
const enc = v => v === null ? { nullValue: null } : typeof v === 'number' ? { integerValue: String(v) } : typeof v === 'boolean' ? { booleanValue: v } : v instanceof Date ? { timestampValue: v.toISOString() } : typeof v === 'object' ? { mapValue: { fields: Object.fromEntries(Object.entries(v).map(([k, x]) => [k, enc(x)])) } } : { stringValue: v };
const seed = (p, d, merge) => fetch(`${H}/v1/projects/${PR}/databases/(default)/documents/${p}${merge ? '?' + Object.keys(d).map(k => `updateMask.fieldPaths=${k}`).join('&') : ''}`, { method: 'PATCH', headers: { Authorization: 'Bearer owner', 'Content-Type': 'application/json' }, body: JSON.stringify({ fields: enc(d).mapValue.fields }) });
const [day, week, me] = await page.evaluate(() => Promise.all([import('/js/ops.js'), import('/js/econ.js'), import('/js/store.js')]).then(([o, e, s]) => [o.today(), e.weekNumOf(o.today()), s.S.uid]));
const P = [['u1', 'سارة أحمد', '🦊', 'K7M2QX', 7.2, 'c_gold', 's_crown'], ['u2', 'علي حسن', '🐼', 'P3T9ZA', 6.1, 'default', ''], ['u3', 'مريم كاظم', '🦉', 'B8N4WE', 5.4, 'c_pink', 's_book'], ['u4', 'حسين جبار', '🐯', 'H2R6YU', 3.9, 'default', ''], ['u5', 'نور الهدى', '🐬', 'D5C3VK', 2.5, 'default', ''], ['u6', 'يوسف عادل', '🦁', 'M9L2PS', 1.8, 'default', '']];
for (const [id, name, avatar, tag, h, color, sticker] of P) await seed(`profiles/${id}`, { name, avatar, tag, grade: 'السادس الإعدادي', branch: '', province: 'بغداد', bio: '', color, sticker, stars: Math.round(h * 140), totalSec: Math.round(h * 36000), daySec: Math.round(h * 3600), dayNum: day, weekSec: Math.round(h * 14000), weekNum: week, seasonSec: Math.round(h * 30000), seasonId: 's1', streak: 4, bestStreak: 9, lastDay: day, freezeDay: 0, sessions: 20, cancels: 0, exams: 0, farmDay: 0, farmSold: 0, schoolId: '', schoolName: '', banned: false, createdAt: new Date(), lastOp: { id: 'init', t: 'init', ref: '', d: 20, sec: 0, at: new Date() } });
const subj = ['الرياضيات', 'الفيزياء', 'الكيمياء', 'الأحياء'];
for (let i = 0; i < 4; i++) { const [id, name, avatar] = P[i]; await seed(`live/${id}`, { uid: id, name, avatar, subject: subj[i], mode: 'timer', focus: i === 1 ? 'deep' : 'normal', planSec: 14400, workMin: 0, breakMin: 0, startedAt: new Date(Date.now() - (5400 - i * 1500) * 1000), sid: 'demo' + id + 'abcdefgh', pub: true, pausedAt: null, pausedMs: 0 }); }
await seed(`profiles/${me}`, { stars: 260 }, true);

for (const id of ['paper', 'darkcard']) {
  where = `pages ${id}`;
  await page.evaluate(x => import('/js/store.js').then(m => m.saveSetting({ look: x })), id);
  await page.waitForTimeout(400);
  await go('#/'); await page.waitForSelector('.now-r', { timeout: 15000 }).catch(() => {}); await page.locator('#now').scrollIntoViewIfNeeded().catch(() => {}); await page.waitForTimeout(1200); await shot(`${id}-now`);
  await go('#/top/hours/day'); await shot(`${id}-top-hours`, true);
  await go('#/top/stars'); await shot(`${id}-top-stars`);
}
await page.evaluate(() => import('/js/store.js').then(m => m.saveSetting({ look: 'paper' })));

// دفتر اليوم: التخطيط ثم الاعتماد ثم الشطب مع زر التراجع
where = 'tasks';
await go('#/tasks'); await shot('tasks-empty', true);
await page.fill('#nt', 'حل أسئلة الفصل الثاني'); await page.press('#nt', 'Enter'); await page.waitForTimeout(800);
await page.locator('[data-i]').first().click(); await page.waitForTimeout(800);
await page.fill('#nt', 'مراجعة'); await shot('tasks-plan', true);
await page.fill('#nt', ''); await page.locator('[data-i]').first().click(); await page.waitForTimeout(800);
await page.click('#ok'); await page.waitForSelector('.nb-ck', { timeout: 15000 }); await page.waitForTimeout(600);
await page.locator('.nb-ck').first().click(); await page.waitForTimeout(700); await shot('tasks-done');
await go('#/tasks/log'); await shot('tasks-log');

// التعويض بالقسم: خطأ في حرف ثم قسم مطابق
where = 'comp';
await go('#/comp'); await shot('comp');
await page.click('[data-k=two]'); await page.waitForSelector('#ot');
await page.fill('#ot', 'اقسم بالله أنني درست'); await page.waitForTimeout(300); await shot('comp-oath-wrong');
const oath = await page.evaluate(() => import('/js/econ.js').then(e => e.oathOf('two')));
await page.fill('#ot', oath); await page.waitForTimeout(300); await shot('comp-oath-ok');
await page.click('#og'); await page.waitForTimeout(1500); await shot('comp-done');
await go('#/timer'); await shot('timer-new', true);

console.log('looks:', looks.length, 'browser errors:', errs.size);
for (const e of errs) console.log(' -', e);
writeFileSync(`${OUT}/errors.txt`, [...errs].join('\n'));
await browser.close(); srv.close();
process.exit(errs.size ? 1 : 0);
