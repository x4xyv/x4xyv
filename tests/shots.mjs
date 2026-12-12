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
// WebGL دون بطاقة رسوميات في CI: SwiftShader
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--ignore-gpu-blocklist'] });
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'ar', reducedMotion: 'reduce' });
const page = await ctx.newPage();
let where = 'start';
page.on('pageerror', e => errs.add(`${where} EXC ${e.message}`.slice(0, 400)));
page.on('console', m => { if (m.type() === 'error' && !/GrpcConnection|youtube|ERR_NAME|net::|Permissions policy violation: compute-pressure/.test(m.text())) errs.add(`${where} ${m.text()}`.slice(0, 400)); });
const shot = (n, full = false) => page.screenshot({ path: `${OUT}/${n}.png`, fullPage: full });
const settle = () => page.waitForFunction(() => document.querySelector('nav.tabs') && !document.querySelector('#view .sk'), null, { timeout: 30000 }).then(() => page.waitForTimeout(500));

// الدخول برمز البوت فقط (2.4). على المحاكي: حساب بالبريد ومعه ربط تيليغرام كما يكتبه البوت، ثم الدخول من الصفحة نفسها
where = 'sign-in';
await page.goto('http://localhost:5055/?emu=1');
await page.waitForSelector('.auth form', { timeout: 60000 });
await page.waitForTimeout(600); await shot('signin', true);
const DB = 'http://127.0.0.1:8080/v1/projects/x4xyv-b2abb/databases/(default)/documents';
const tgUser = (uid, tg) => fetch(`${DB}/users/${uid}`, { method: 'PATCH', headers: { Authorization: 'Bearer owner', 'Content-Type': 'application/json' }, body: JSON.stringify({ fields: { settings: { mapValue: { fields: {} } }, fcmTokens: { arrayValue: {} }, ...(tg ? { telegram: { mapValue: { fields: { id: { integerValue: String(tg) }, username: { stringValue: 'zainab_t' }, name: { stringValue: 'زينب علي' } } } } } : {}) } }) });
const account = async (email, tg) => { const r = await (await fetch('http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signUp?key=fake', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password: 'secret12', returnSecureToken: true }) })).json(); await tgUser(r.localId, tg); return r.localId; };
const EMAIL = `s${Date.now()}@t.co`;
await account(EMAIL, 7001);
await page.evaluate(e => import('/js/fb.js').then(m => m.authApi.signInWithEmailAndPassword(m.auth, e, 'secret12')), EMAIL);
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
const enc = v => v === null ? { nullValue: null } : typeof v === 'number' ? { integerValue: String(v) } : typeof v === 'boolean' ? { booleanValue: v } : v instanceof Date ? { timestampValue: v.toISOString() } : Array.isArray(v) ? { arrayValue: { values: v.map(enc) } } : typeof v === 'object' ? { mapValue: { fields: Object.fromEntries(Object.entries(v).map(([k, x]) => [k, enc(x)])) } } : { stringValue: v };
const seed = (p, d, merge) => fetch(`${H}/v1/projects/${PR}/databases/(default)/documents/${p}${merge ? '?' + Object.keys(d).map(k => `updateMask.fieldPaths=${k}`).join('&') : ''}`, { method: 'PATCH', headers: { Authorization: 'Bearer owner', 'Content-Type': 'application/json' }, body: JSON.stringify({ fields: enc(d).mapValue.fields }) });
const [day, week, me] = await page.evaluate(() => Promise.all([import('/js/ops.js'), import('/js/econ.js'), import('/js/store.js')]).then(([o, e, s]) => [o.today(), e.weekNumOf(o.today()), s.S.uid]));
const P = [['u1', 'سارة أحمد', '🦊', 'K7M2QX', 7.2, 'c_gold', 's_crown'], ['u2', 'علي حسن', '🐼', 'P3T9ZA', 6.1, 'default', ''], ['u3', 'مريم كاظم', '🦉', 'B8N4WE', 5.4, 'c_pink', 's_book'], ['u4', 'حسين جبار', '🐯', 'H2R6YU', 3.9, 'default', ''], ['u5', 'نور الهدى', '🐬', 'D5C3VK', 2.5, 'default', ''], ['u6', 'يوسف عادل', '🦁', 'M9L2PS', 1.8, 'default', '']];
for (const [id, name, avatar, tag, h, color, sticker] of P) await seed(`profiles/${id}`, { name, avatar, tag, grade: 'السادس الإعدادي', branch: '', province: 'بغداد', bio: '', color, sticker, stars: Math.round(h * 140), totalSec: Math.round(h * 36000), daySec: Math.round(h * 3600), dayNum: day, weekSec: Math.round(h * 14000), weekNum: week, seasonSec: Math.round(h * 30000), seasonId: 's1', streak: 4, bestStreak: 9, lastDay: day, freezeDay: 0, sessions: 20, cancels: 0, exams: 0, farmDay: 0, farmSold: 0, schoolId: '', schoolName: '', banned: false, createdAt: new Date(), lastOp: { id: 'init', t: 'init', ref: '', d: 20, sec: 0, at: new Date() } });
const subj = ['الرياضيات', 'الفيزياء', 'الكيمياء', 'الأحياء'];
for (let i = 0; i < 4; i++) { const [id, name, avatar] = P[i]; await seed(`live/${id}`, { uid: id, name, avatar, subject: subj[i], mode: 'timer', focus: i === 1 ? 'deep' : 'normal', planSec: 14400, workMin: 0, breakMin: 0, startedAt: new Date(Date.now() - (5400 - i * 1500) * 1000), sid: 'demo' + id + 'abcdefgh', pub: true, pausedAt: null, pausedMs: 0 }); }
await seed(`profiles/${me}`, { stars: 260 }, true);

// المرحلة 7: تيليغرام والدخول، وحجب التطبيقات، وقناة التليجرام، وشاشة مغادرة القناة
where = 'phase 7';
await go('#/link'); await shot('link', true);
await go('#/block'); await shot('block', true);
await go('#/timer'); await page.locator('[data-f=deep]').click(); await page.waitForTimeout(400); await shot('timer-deep', true);
await seed('announcements/a7', { title: 'جدول المراجعة المركزة', body: 'تبدأ المراجعة المركزة للسادس الإعدادي يوم الأحد. تابع الجدول في قسم الدراسة.', kind: 'إعلان', pinned: true, toTelegram: false, sent: false, by: 'الإدارة', at: new Date() });
await go('#/news'); await page.waitForTimeout(1500); await shot('news-channel', true);
await seed(`users/${me}`, { telegram: { id: 7001, username: 'zainab_t', name: 'زينب علي', left: true } }, true);
await page.waitForSelector('#gate', { timeout: 15000 }).catch(() => errs.add('no channel gate'));
await page.waitForTimeout(500); await shot('channel-gate');
await seed(`users/${me}`, { telegram: { id: 7001, username: 'zainab_t', name: 'زينب علي', left: false } }, true);
await page.waitForSelector('#gate', { state: 'detached', timeout: 15000 }).catch(() => errs.add('channel gate stayed'));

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

// ---- المرحلة 3: الملاحظات والمجلدات وملفاتي والقارئ ولوحة الرسم ويوتيوب مدار ----
where = 'learn seed';
await page.evaluate(async () => {
  const [fb, o, s] = await Promise.all([import('/js/fb.js'), import('/js/ops.js'), import('/js/store.js')]);
  await s.saveSetting({ folders: [{ id: 'phy1', name: 'الفيزياء', tint: 'sea' }, { id: 'math1', name: 'الرياضيات', tint: 'green' }, { id: 'ar1', name: 'اللغة العربية', tint: 'coral' }] });
  const add = d => fb.addDoc(o.R.subs(s.S.uid, 'notes'), { video: '', at: fb.serverTimestamp(), ...d });
  await add({ title: 'قوانين نيوتن الثلاثة', subject: 'الفيزياء', folder: 'phy1', body: 'القانون الأول: يبقى الجسم ساكناً أو متحركاً بسرعة ثابتة ما لم تؤثر فيه قوة خارجية.\nالقانون الثاني: القوة = الكتلة × التعجيل (F = m·a).\nالقانون الثالث: لكل فعل رد فعل مساوٍ له في المقدار ومعاكس له في الاتجاه.' });
  await add({ title: 'المشتقة وقواعدها', subject: 'الرياضيات', folder: 'math1', body: 'مشتقة الثابت صفر.\nمشتقة xⁿ = n·xⁿ⁻¹\nمشتقة حاصل الضرب: u′v + uv′' });
  await add({ title: 'إعراب المفعول المطلق', subject: 'اللغة العربية', body: 'مصدر منصوب يُذكر بعد فعل من لفظه لتوكيده أو بيان نوعه أو عدده.' });
  await add({ title: 'أفكار للمراجعة', subject: '', body: 'حل أسئلة الوزاري للسنوات الخمس الأخيرة، ثم مراجعة الأخطاء.' });
});
await go('#/notes'); await page.waitForSelector('.nt-card', { timeout: 15000 }).catch(() => {}); await shot('notes');
await go('#/notes/f/phy1'); await page.waitForTimeout(600); await shot('notes-folder');
await page.locator('.nt-card').first().click(); await page.waitForSelector('.nt-ed', { timeout: 15000 }); await page.waitForTimeout(600); await shot('note-edit', true);

// ملف PDF بهوية مدار يُبنى في المتصفح، ثم يفتحه القارئ بـ pdf.js الحقيقي
where = 'pdf';
const long = Array.from({ length: 26 }, (_, i) => `${i + 1}. القانون الثاني لنيوتن: محصلة القوى المؤثرة في جسم تساوي حاصل ضرب كتلته في تعجيله، والتعجيل باتجاه المحصلة دائماً. مثال محلول رقم ${i + 1}.`).join('\n');
const pdf64 = await page.evaluate(async body => {
  const m = await import('/js/pdf.js');
  const b = await m.notePdf({ title: 'قوانين نيوتن الثلاثة', body, subject: 'الفيزياء', date: '11 كانون الأول 2026', by: 'زينب علي' });
  window.__pdf = b;
  const a = new Uint8Array(await b.arrayBuffer()); let s = ''; for (let i = 0; i < a.length; i += 8192) s += String.fromCharCode(...a.subarray(i, i + 8192));
  return btoa(s);
}, long);
writeFileSync(`${OUT}/note.pdf`, Buffer.from(pdf64, 'base64'));
await page.evaluate(async () => { const v = await import('/js/viewer.js'); v.view('قوانين نيوتن الثلاثة.pdf', window.__pdf, { sub: 'الفيزياء' }); });
await page.waitForSelector('dialog.viewer .vw-page canvas', { timeout: 30000 }).catch(() => errs.add('pdf: no page rendered'));
await page.waitForTimeout(800); await shot('pdf-viewer');
console.log('pdf pages shown:', await page.evaluate(() => document.querySelector('#pg')?.textContent));
await page.click('dialog.viewer [data-close]'); await page.waitForTimeout(300);

// ملفات على الجهاز: صورة، والـ PDF نفسه، ومقطع مسجّل هنا لتُفحص مدته وصورته المصغّرة
where = 'files seed';
const vid = await page.evaluate(async () => {
  const [L, F, s] = await Promise.all([import('/js/local.js'), import('/js/views/files.js'), import('/js/store.js')]);
  const c = document.createElement('canvas'); c.width = 640; c.height = 480; const g = c.getContext('2d');
  const paint = i => { g.fillStyle = `hsl(${150 + i * 6} 55% 45%)`; g.fillRect(0, 0, 640, 480); g.fillStyle = '#fff'; g.font = '700 64px sans-serif'; g.textAlign = 'center'; g.fillText(`${(i / 15).toFixed(1)}s`, 320, 260); };
  paint(0);
  const rec = new MediaRecorder(c.captureStream(15), { mimeType: 'video/webm' }), parts = [];
  rec.ondataavailable = e => parts.push(e.data); rec.start();
  for (let i = 1; i < 40; i++) { await new Promise(r => setTimeout(r, 66)); paint(i); }
  rec.stop(); await new Promise(r => { rec.onstop = r; });
  const video = new Blob(parts, { type: 'video/webm' }), p = await F.probe(video);
  const img = await new Promise(r => { g.fillStyle = '#f4efe6'; g.fillRect(0, 0, 640, 480); g.fillStyle = '#172029'; g.font = '600 40px sans-serif'; g.fillText('دفتر الفيزياء ص 12', 320, 250); c.toBlob(r, 'image/jpeg', .85); });
  const put = (blob, name, kind, extra) => L.files.put({ id: crypto.randomUUID(), uid: s.S.uid, blob, name, kind, subject: 'الفيزياء', folder: 'phy1', at: Date.now(), ...extra });
  await put(window.__pdf, 'ملزمة قوانين نيوتن', 'file');
  await put(img, 'صفحة الدفتر', 'file', { folder: '' });
  await put(video, 'توثيق بالفيديو', 'photo', { dur: Math.round(p.dur), thumb: p.thumb });
  await put(img, 'توثيق 11 كانون الأول', 'photo', {});
  return { dur: p.dur, thumb: !!p.thumb };
});
console.log('video probe:', JSON.stringify(vid));
if (!(vid.dur > 1.5 && vid.dur < 4) || !vid.thumb) errs.add(`video probe wrong: ${JSON.stringify(vid)}`);
await go('#/files/photo'); await go('#/files'); await page.waitForTimeout(800); await shot('files');
await go('#/files/photo'); await page.waitForTimeout(800); await shot('files-photo');
await go('#/files/folder/phy1'); await page.waitForTimeout(1000); await shot('files-folder', true);
await page.locator('.fl-o').filter({ hasText: 'توثيق' }).first().click().catch(() => page.locator('.fl-o').first().click());
await page.waitForTimeout(1200); await shot('viewer-video');
await page.keyboard.press('Escape'); await page.waitForTimeout(300);
await go('#/files'); await page.locator('.fl-o').filter({ hasText: 'صفحة الدفتر' }).first().click(); await page.waitForTimeout(800); await shot('viewer-image');
await page.keyboard.press('Escape'); await page.waitForTimeout(300);

// لوحة الرسم: خط، ثم سهم، ثم ملصق
where = 'board';
await go('#/files/draw');
await page.click('#dr'); await page.waitForSelector('dialog.board .bd-ink'); await page.waitForTimeout(400);
const box = await page.locator('dialog.board .bd-ink').boundingBox();
const line = async pts => { await page.mouse.move(box.x + pts[0][0] * box.width, box.y + pts[0][1] * box.height); await page.mouse.down(); for (const [x, y] of pts.slice(1)) await page.mouse.move(box.x + x * box.width, box.y + y * box.height, { steps: 6 }); await page.mouse.up(); };
await line([[.2, .2], [.35, .3], [.5, .22], [.7, .32], [.8, .25]]);
await page.click('dialog.board [data-c="#C23A48"]'); await line([[.2, .5], [.4, .45], [.6, .55]]);
await page.click('dialog.board [data-t=shape]'); await page.waitForTimeout(200); await shot('board-shapes');
await page.click('dialog.board [data-sh=arrow]'); await line([[.25, .75], [.7, .62]]);
await page.click('dialog.board [data-t=sticker]'); await page.waitForTimeout(200); await shot('board-stickers');
await page.click('dialog.board [data-e="⭐"]'); await page.mouse.click(box.x + box.width * .78, box.y + box.height * .78);
// 2.5: الملصق يُحدَّد بعد وضعه، ويُسحب ليتحرك، ومن زاويته يكبر، والتراجع يعيده
{
  const sb = () => page.locator('dialog.board .bd-sel').boundingBox(), a = await sb();
  if (!a) errs.add('board: no selection after a sticker');
  else {
    await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2); await page.mouse.down(); await page.mouse.move(a.x + a.width / 2 - 90, a.y + a.height / 2 - 120, { steps: 8 }); await page.mouse.up();
    const b = await sb(); if (!b || Math.abs(b.x - (a.x - 90)) > 6 || Math.abs(b.y - (a.y - 120)) > 6) errs.add(`board: sticker did not move ${JSON.stringify([a, b])}`);
    const h = await page.locator('dialog.board .bd-h').boundingBox();
    await page.mouse.move(h.x + h.width / 2, h.y + h.height / 2); await page.mouse.down(); await page.mouse.move(h.x + 60, h.y + 60, { steps: 8 }); await page.mouse.up();
    const c = await sb(); if (!c || c.width < b.width * 1.3) errs.add(`board: sticker did not grow ${JSON.stringify([b, c])}`);
    await page.click('dialog.board #un'); await page.click('dialog.board #un'); await page.waitForTimeout(100);
    await page.mouse.click(a.x + a.width / 2, a.y + a.height / 2); await page.waitForTimeout(100);
    const back = await sb(); if (!back || Math.abs(back.x - a.x) > 6) errs.add(`board: undo did not bring the sticker back ${JSON.stringify([a, back])}`);
  }
  await page.click('dialog.board [data-t=text]'); await page.waitForTimeout(400);
  if ((await page.locator('dialog.board .bd-font').count()) < 8) errs.add('board: fonts missing');
  await page.click('dialog.board [data-fn=ruqaa]');
  const seen = await page.evaluate(() => { const r = document.querySelector('dialog.board .bd-fonts').getBoundingClientRect(), c = document.querySelector('dialog.board .bd-font[aria-pressed=true]').getBoundingClientRect(); return c.left >= r.left - 1 && c.right <= r.right + 1; });
  if (!seen) errs.add('board: the chosen font scrolled out of view');
  await page.mouse.click(box.x + box.width * .5, box.y + box.height * .4); await page.waitForSelector('dialog.sheet textarea');
  await page.fill('dialog.sheet textarea', 'خلاصة الدرس'); await page.click('dialog.sheet button.pri'); await page.waitForTimeout(600); await shot('board-text');
}
await page.click('dialog.board [data-t=pen]'); await page.waitForTimeout(200); await shot('board');
await page.click('dialog.board #sv'); await page.waitForTimeout(1200); await shot('files-draw');

// يوتيوب مدار دون مفتاح بحث: الأقسام الثلاثة
where = 'tube';
await go('#/tube'); await shot('tube');
await go('#/tube/fav'); await page.waitForTimeout(600); await shot('tube-fav');
await go('#/tube/history'); await page.waitForTimeout(600); await shot('tube-history');
await go('#/tube/dQw4w9WgXcQ'); await page.waitForTimeout(2500); await shot('tube-player', true);

// المرحلة 4: الإنجازات والمدار والمتجر وصوت التركيز وحزم لوحة الرسم
where = 'ach';
await seed(`profiles/${me}`, { stars: 900, totalSec: 100000, bestStreak: 9, sessions: 30, exams: 4 }, true);
await page.waitForTimeout(800);
await go('#/ach'); await page.waitForSelector('.bdg', { timeout: 15000 }).catch(() => {}); await shot('ach', true);
await page.locator('.bdg.ready').first().click(); await page.waitForSelector('dialog.sheet #cl', { timeout: 10000 }); await page.waitForTimeout(300); await shot('ach-claim');
await page.click('dialog.sheet #cl'); await page.waitForTimeout(1500);
await go('#/ach'); await page.waitForTimeout(600); await shot('ach-after');
const png = await page.evaluate(async () => {
  const m = await import('/js/views/ach.js'), st = await import('/js/store.js');
  const got = new Map(['o_h5', 'o_h25', 'o_s3', 'o_s7', 'o_n5', 'o_n25', 'o_e3'].map(k => [k, new Date()]));
  const b = await m.shareImage(st.S.me, got);
  return await new Promise(ok => { const r = new FileReader(); r.onload = () => ok(r.result.split(',')[1]); r.readAsDataURL(b); });
});
writeFileSync(`${OUT}/ach-share.png`, Buffer.from(png, 'base64'));
where = 'orbit';
await go('#/planet'); await page.waitForTimeout(1500); await shot('orbit', true);

where = 'shop';
await go('#/shop'); await page.waitForTimeout(500); await shot('shop', true);
for (const id of ['bp_tags', 'bp_paper', 'bp_math', 'snd_rain', 'gold_post']) {
  await go(id === 'gold_post' ? '#/shop/perk' : '#/shop/tool');
  await page.click(`[data-b=${id}]`); await page.waitForSelector('dialog.sheet [data-yes]');
  if (id === 'gold_post') await shot('shop-buy');
  await page.click('dialog.sheet [data-yes]'); await page.waitForTimeout(1500);
}
await go('#/shop/tool'); await page.waitForTimeout(500); await shot('shop-owned', true);
await go('#/shop/perk'); await page.waitForTimeout(500); await shot('shop-perk');
await go('#/shop/shape'); await page.waitForTimeout(500); await shot('shop-shape');
await go('#/shop/mine'); await page.waitForTimeout(500); await shot('shop-mine');

where = 'sound';
await page.evaluate(id => import('/js/ops.js').then(m => m.startSession(id, { subject: 'الفيزياء', mode: 'timer', focus: 'normal', planSec: 3600, workMin: 0, breakMin: 0, pub: false })), me);
await go('#/timer'); await page.waitForSelector('#amb', { timeout: 15000 });
await page.click('#amb'); await page.waitForSelector('dialog.sheet .amb-list');
await page.click('dialog.sheet [data-a=snd_rain]'); await page.waitForTimeout(500); await shot('timer-sound');
await page.click('dialog.sheet [data-close]'); await page.waitForTimeout(300); await shot('timer-sound-on');
await page.evaluate(id => import('/js/ops.js').then(m => m.cancelSession(id)), me); await page.waitForTimeout(1200);

where = 'board packs';
await go('#/files/draw');
await page.click('#dr'); await page.waitForSelector('dialog.board .bd-ink'); await page.waitForTimeout(400);
await page.click('dialog.board #pp'); await page.waitForTimeout(200); await shot('board-papers');
await page.click('dialog.board [data-p=cornell]'); await page.waitForTimeout(300);
const bx = await page.locator('dialog.board .bd-ink').boundingBox();
await page.click('dialog.board [data-t=sticker]'); await page.waitForTimeout(200); await shot('board-packs');
await page.click('dialog.board [data-e="tag:مهم"]'); await page.mouse.click(bx.x + bx.width * .86, bx.y + bx.height * .2);
await page.click('dialog.board #pk'); await page.click('dialog.board [data-e="tag:راجع"]'); await page.mouse.click(bx.x + bx.width * .86, bx.y + bx.height * .3);
await page.click('dialog.board #pk'); await page.click('dialog.board [data-e="math:∫"]'); await page.click('dialog.board [data-c="#1769C2"]'); await page.mouse.click(bx.x + bx.width * .4, bx.y + bx.height * .3);
await page.waitForTimeout(300); await shot('board-cornell');
await page.click('dialog.board #sv'); await page.waitForTimeout(1200);

// المزرعة ثلاثية الأبعاد: أرض فارغة، ثم محاصيل بمراحل مختلفة، والتنقل بين الأماكن
where = 'farm';
await page.evaluate(() => localStorage.removeItem('farmView'));
await go('#/farm'); await page.waitForSelector('.farm3d .f3-gl', { timeout: 30000 }).catch(() => {}); await page.waitForTimeout(3500);
console.log('farm 3d:', await page.locator('.farm3d .f3-gl').count(), 'list:', await page.locator('#fl:not(.hide)').count());
await shot('farm-3d');
// 2.5: مظهر السماء
for (const k of ['sunset', 'night', 'dawn']) { await page.click(`.f3-sky [data-sky=${k}]`).catch(e => errs.add('farm sky ' + e.message.slice(0, 80))); await page.waitForTimeout(700); await shot(`farm-sky-${k}`); }
if ((await page.evaluate(() => localStorage.getItem('farmSky'))) !== 'dawn') errs.add('farm sky not saved');
await page.click('.f3-sky [data-sky=day]').catch(() => {}); await page.waitForTimeout(300);
// البطاقات تتحرك مع كل إطار، فالضغط عليها من الصفحة نفسها
const tag = n => page.evaluate(x => (document.querySelector(`.f3-tag[data-plot="${x}"]`) || document.querySelector(`[data-p="${x}"], [data-o="${x}"]`))?.click(), n);
await tag(1);
await page.waitForSelector('dialog.sheet [data-c=wheat]', { timeout: 10000 }); await page.waitForTimeout(900); await shot('farm-plant');
await page.click('dialog.sheet [data-c=wheat]'); await page.waitForTimeout(1500);
const tot = 100000;
await seed(`users/${me}/inventory/farm_4`, { price: 100, at: new Date() });
await seed(`users/${me}/inventory/farm_5`, { price: 200, at: new Date() });
for (const [n, crop, g] of [['2', 'tomato', 0.55], ['3', 'rose', 1], ['4', 'palm', 0.85], ['5', 'pomegranate', 1], ['6', 'wheat', 0.25]]) {
  const min = { wheat: 60, tomato: 120, rose: 240, palm: 480, pomegranate: 900 }[crop];
  await seed(`users/${me}/farm/${n}`, { crop, atSec: Math.round(tot - g * min * 60), at: new Date() });
}
await seed(`users/${me}/farm/1`, { crop: 'wheat', atSec: tot - 3600, at: new Date() });
await page.waitForTimeout(2500); await shot('farm-crops');
const has3d = await page.locator('.farm3d .f3-gl').count();
if (!has3d) errs.add('farm: 3D view did not start');
if (has3d) {
for (const id of ['sky', 'barn', 'mill', 'pond']) { await page.click(`.f3-places [data-go=${id}]`); await page.waitForTimeout(1600); await shot(`farm-${id}`); }
await page.click('.f3-places [data-go=field]'); await page.waitForTimeout(1500);
await tag(5); await page.waitForSelector('dialog.sheet #hv', { timeout: 10000 }); await page.waitForTimeout(1200); await shot('farm-ripe');
await page.click('dialog.sheet [data-close]'); await page.waitForTimeout(300);
await tag(2); await page.waitForSelector('dialog.sheet .stages', { timeout: 10000 }); await page.waitForTimeout(1200); await shot('farm-growing');
await page.click('dialog.sheet [data-close]'); await page.waitForTimeout(300);
await tag(7); await page.waitForSelector('dialog.sheet #ob', { timeout: 10000 }); await page.waitForTimeout(900); await shot('farm-locked');
await page.click('dialog.sheet [data-close]'); await page.waitForTimeout(300);
}
await page.click('#fv'); await page.waitForTimeout(800); await shot('farm-list', true);
await page.click('#fv'); await page.waitForTimeout(3000);

// المرحلة 5: المواجهات الثلاث، والمواسم الرسمية، ولوحة «إدارة التحديات والمواسم»
where = 'contests';
{
  const side = (id, name, members, x = {}) => ({ id, name, members, ...x });
  const [U1, U2, U3, U4, U5] = ['u1', 'u2', 'u3', 'u4', 'u5'];
  const pair = [me, U1].sort();
  await seed(`friendships/${pair.join('_')}`, { users: pair, by: U1, names: { [me]: 'زينب علي', [U1]: 'سارة أحمد' }, status: 'accepted', at: new Date() });
  await seed('groups/FAJR2026', { name: 'فريق الفجر', desc: 'مراجعة يومية', subject: 'الفيزياء', grade: 'السادس الإعدادي', pub: true, owner: me, members: [me, U2, U3], bot: false, last: '', lastAt: new Date(), lastBy: '', at: new Date() });
  await seed('groups/NJOM2026', { name: 'نجوم العلمي', desc: '', subject: '', grade: 'السادس الإعدادي', pub: true, owner: U1, members: [U1, U4, U5], bot: false, last: '', lastAt: new Date(), lastBy: '', at: new Date() });
  const sch = (name, kind, province, owner) => ({ name, kind, gov: 'حكومية', province, owner, ownerName: 'ممثل', members: 3, cap: 30, weekSec: 0, weekNum: week, prevSec: 0, prevWeek: 0, totalSec: 0, at: new Date() });
  await seed('schools/scA', sch('إعدادية الرافدين', 'إعدادية', 'بغداد', U2)); await seed('schools/scB', sch('ثانوية الكوثر', 'ثانوية', 'بابل', U4));
  for (const [u, sc, n] of [[me, 'scA', 'إعدادية الرافدين'], [U2, 'scA', 'إعدادية الرافدين'], [U3, 'scA', 'إعدادية الرافدين'], [U4, 'scB', 'ثانوية الكوثر'], [U5, 'scB', 'ثانوية الكوثر']]) await seed(`profiles/${u}`, { schoolId: sc, schoolName: n }, true);
  const H = [[me, [9000, 7400, 3600]], [U1, [6100, 8200, 1800]], [U2, [5400, 3000, 0]], [U3, [2400, 0, 1200]], [U4, [9800, 6600, 4000]], [U5, [1500, 900, 0]]];
  for (const [u, hs] of H) for (let i = 0; i < 3; i++) if (hs[i]) await seed(`days/${u}_${day - 2 + i}`, { uid: u, dayNum: day - 2 + i, sec: hs[i], sessions: 2, at: new Date() });
  const base = { winner: '', paid: false, reason: '', at: new Date() };
  await seed('contests/k1', { type: 'solo', from: me, to: U1, a: side(me, 'زينب علي', [me]), b: side(U1, 'سارة أحمد', [U1]), users: [me, U1, me, U1], days: 3, crit: 'total', status: 'active', startDay: day - 2, endDay: day, ...base });
  await seed('contests/k2', { type: 'group', from: me, to: U1, a: side('FAJR2026', 'فريق الفجر', [me, U2, U3]), b: side('NJOM2026', 'نجوم العلمي', [U1, U4, U5]), users: [me, U1, me, U2, U3, U1, U4, U5], days: 7, crit: 'avg', status: 'active', startDay: day - 2, endDay: day + 4, ...base });
  await seed('contests/k3', { type: 'inst', from: U2, to: U4, a: side('scA', 'إعدادية الرافدين', [U2, me, U3], { kind: 'إعدادية', province: 'بغداد' }), b: side('scB', 'ثانوية الكوثر', [U4, U5], { kind: 'ثانوية', province: 'بابل' }), users: [U2, U4, U2, me, U3, U4, U5], days: 5, crit: 'total', status: 'active', startDay: day - 2, endDay: day + 2, ...base });
  await seed('contests/k4', { type: 'solo', from: U2, to: me, a: side(U2, 'علي حسن', [U2]), b: side(me, 'زينب علي', []), users: [U2, me], days: 7, crit: 'total', status: 'pending', startDay: 0, endDay: 0, ...base });
  await seed('contests/k5', { type: 'solo', from: U1, to: me, a: side(U1, 'سارة أحمد', [U1]), b: side(me, 'زينب علي', [me]), users: [U1, me, U1, me], days: 1, crit: 'total', status: 'done', startDay: day - 9, endDay: day - 9, ...base, winner: me, at: new Date(Date.now() - 9 * 864e5) });
  const ANN = '## 🏆 جوائز موسم أبطال السادس\n- **المركز الأول:** هاتف ذكي حديث\n- **المركز الثاني:** 100 ألف دينار عراقي\n- **المركز الثالث:** 50 ألف دينار عراقي\n- المراكز من الرابع إلى العاشر: 500 نجمة مدار لكل فائز\n\n### شروط الاستحقاق\n1. ساعات الدراسة الموثقة في جلسات مدار فقط.\n2. حساب مرتبط ببيانات صحيحة.\n\nتُسلَّم الجوائز بعد اعتماد النتائج النهائية.';
  const SE = o => ({ name: 'موسم أبطال السادس', desc: 'منافسة شهرين لطلاب السادس الإعدادي في العراق كله على ساعات الدراسة الموثقة.', ann: ANN, cover: '', imgs: [], grades: ['السادس الإعدادي'], branches: [], provinces: [], school: '', schoolName: '', kinds: ['solo', 'group', 'inst'], join: 'opt', regAt: new Date(Date.now() - 20 * 864e5), startAt: new Date(Date.now() - 18 * 864e5), endAt: new Date(Date.now() + 42 * 864e5), status: 'live', note: '', top: 50, by: me, at: new Date(), log: 'seed', ...o });
  await seed('seasons/se1', SE({}));
  const sp = [[U4, 'حسين جبار', '🐯', 'scB', 'ثانوية الكوثر', 298000], [U1, 'سارة أحمد', '🦊', '', '', 254000], [U2, 'علي حسن', '🐼', 'scA', 'إعدادية الرافدين', 231000], [U3, 'مريم كاظم', '🦉', 'scA', 'إعدادية الرافدين', 176000], [U5, 'نور الهدى', '🐬', 'scB', 'ثانوية الكوثر', 98000]];
  for (const [u, name, avatar, school, schoolName, sec] of sp) await seed(`seasons/se1/players/${u}`, { uid: u, name, avatar, grade: 'السادس الإعدادي', branch: '', province: 'بغداد', school, schoolName, base: 0, sec, at: new Date() });
  await seed('seasons/se1/teams/FAJR2026', { gid: 'FAJR2026', name: 'فريق الفجر', lead: me, members: [me, U2, U3], at: new Date() });
  await seed('seasons/se1/teams/NJOM2026', { gid: 'NJOM2026', name: 'نجوم العلمي', lead: U1, members: [U1, U4, U5], at: new Date() });
  await seed('seasons/se2', SE({ name: 'موسم الخريف', status: 'final', join: 'auto', regAt: new Date(Date.now() - 80 * 864e5), startAt: new Date(Date.now() - 78 * 864e5), endAt: new Date(Date.now() - 18 * 864e5) }));
  await seed('seasons/se2/results/solo', { rows: [{ id: me, name: 'زينب علي', avatar: '🧑‍🚀', sec: 412000, rank: 1, sub: 'إعدادية الرافدين' }, { id: U4, name: 'حسين جبار', avatar: '🐯', sec: 398000, rank: 2, sub: 'ثانوية الكوثر' }, { id: U1, name: 'سارة أحمد', avatar: '🦊', sec: 301000, rank: 3, sub: 'بغداد' }], n: 214, by: me, at: new Date(), log: 'seed' });
  await seed('seasons/se2/results/group', { rows: [{ id: 'FAJR2026', name: 'فريق الفجر', sec: 820000, n: 3, avg: 273333, rank: 1, lead: me }], n: 1, by: me, at: new Date(), log: 'seed' });
  await seed('seasons/se2/results/inst', { rows: [{ id: 'scA', name: 'إعدادية الرافدين', sec: 990000, n: 3, avg: 330000, rank: 1 }], n: 1, by: me, at: new Date(), log: 'seed' });
  await seed('seasons/se2/prizes/p1', { kind: 'solo', target: me, uid: me, name: 'زينب علي', rank: 1, prize: 'هاتف ذكي حديث', status: 'done', deliveredAt: new Date(Date.now() - 3 * 864e5), confirmed: false, confirmedAt: null, notes: 'سُلّم في بغداد', stars: 0, starsPaid: false, by: me, at: new Date(), log: 'seed' });
  await seed('seasons/se2/prizes/p2', { kind: 'solo', target: U4, uid: U4, name: 'حسين جبار', rank: 2, prize: '100 ألف دينار عراقي', status: 'sending', deliveredAt: null, confirmed: false, confirmedAt: null, notes: '', stars: 500, starsPaid: false, by: me, at: new Date(), log: 'seed' });
  await seed('seasons/se3', SE({ name: 'موسم الربيع: السادس العلمي في الديوانية', provinces: ['القادسية'], branches: ['العلمي'], kinds: ['solo'], regAt: new Date(Date.now() + 2 * 864e5), startAt: new Date(Date.now() + 10 * 864e5), endAt: new Date(Date.now() + 70 * 864e5) }));
  await page.waitForTimeout(800);

  await go('#/duels'); await page.waitForSelector('[data-sc] .bar', { timeout: 15000 }).catch(() => {}); await shot('duels', true);
  await go('#/duels/in'); await shot('duels-in');
  await go('#/duels/archive'); await shot('duels-archive');
  await page.click('#new'); await page.waitForSelector('dialog .ctypes', { timeout: 15000 }); await page.waitForTimeout(300); await shot('duels-new');
  await page.click('dialog [data-t=group]'); await page.waitForSelector('dialog #cf', { timeout: 15000 }); await page.waitForTimeout(400); await shot('duels-new-group');
  await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  for (const [k, n] of [['k1', 'duel-solo'], ['k2', 'duel-group'], ['k3', 'duel-inst'], ['k4', 'duel-pending']]) { await go(`#/duels/c/${k}`); await page.waitForSelector('.duelhero', { timeout: 15000 }).catch(() => errs.add(`${k} no hero`)); await page.waitForTimeout(600); await shot(n, true); }
  where = 'seasons';
  await go('#/seasons/se1'); await page.waitForSelector('.rkrow', { timeout: 15000 }).catch(() => {}); await shot('season', true);
  await go('#/seasons/se1/group'); await page.waitForSelector('.rkrow', { timeout: 15000 }).catch(() => {}); await shot('season-group');
  await go('#/seasons/se1/inst'); await page.waitForSelector('.rkrow', { timeout: 15000 }).catch(() => {}); await shot('season-inst');
  await go('#/seasons/se2'); await page.waitForTimeout(800); await shot('season-final', true);
  await go('#/seasons/se3'); await page.waitForTimeout(600); await shot('season-scheduled');
  where = 'admin contests';
  await seed(`admins/${me}`, { role: 'owner', name: 'زينب علي', at: new Date() });
  await page.waitForTimeout(1200);
  await go('#/admin/contests'); await page.waitForTimeout(800); await shot('admin-contests', true);
  await go('#/admin/contests/s'); await page.waitForTimeout(1000); await shot('admin-seasons');
  await go('#/admin/contests/s/se1'); await page.waitForTimeout(1000); await shot('admin-season', true);
  await go('#/admin/contests/s/se1/edit'); await page.waitForTimeout(800); await page.click('#pv'); await page.waitForTimeout(400); await shot('admin-season-edit', true);
  await go('#/admin/contests/s/se2'); await page.waitForTimeout(1200); await shot('admin-season-final', true);
  await go('#/admin/contests/cfg'); await page.waitForTimeout(600); await shot('admin-contests-cfg');
}

// المرحلة 6: المجتمع بمنشورات وقصص وتعليقات ورسائل ومجموعات وإشراف
where = 'community';
{
  const [U1, U2, U3, U4, U5] = ['u1', 'u2', 'u3', 'u4', 'u5'];
  const mine = await page.evaluate(() => import('/js/store.js').then(m => ({ name: m.S.me.name, avatar: m.S.me.avatar, color: m.S.me.color || 'default' })));
  const who = { [U1]: ['سارة أحمد', '🦊', 'c_gold'], [U2]: ['علي حسن', '🐼', 'default'], [U3]: ['مريم كاظم', '🦉', 'c_pink'], [U4]: ['حسين جبار', '🐯', 'default'], [U5]: ['نور الهدى', '🐬', 'default'], [me]: [mine.name, mine.avatar, mine.color] };
  // صورة ملخص مرسومة على لوحة المتصفح نفسه
  const notes = await page.evaluate(() => { const c = document.createElement('canvas'); c.width = 900; c.height = 640; const x = c.getContext('2d');
    x.fillStyle = '#F4EFE6'; x.fillRect(0, 0, 900, 640); x.strokeStyle = '#d9cfbd'; x.lineWidth = 2; for (let y = 120; y < 640; y += 56) { x.beginPath(); x.moveTo(40, y); x.lineTo(860, y); x.stroke(); }
    x.fillStyle = '#0B7A45'; x.fillRect(0, 0, 900, 92); x.fillStyle = '#F4EFE6'; x.font = 'bold 44px sans-serif'; x.textAlign = 'right'; x.direction = 'rtl'; x.fillText('قوانين نيوتن للحركة', 850, 62);
    x.fillStyle = '#172029'; x.font = '36px sans-serif'; ['١. الجسم الساكن يبقى ساكناً ما لم تؤثر فيه قوة', '٢. محصلة القوى = الكتلة × التعجيل', '٣. لكل فعل رد فعل مساوٍ له في المقدار', 'ومعاكس له في الاتجاه'].forEach((t, i) => x.fillText(t, 850, 168 + i * 112));
    x.fillStyle = '#0B7A45'; x.font = 'bold 64px serif'; x.textAlign = 'left'; x.direction = 'ltr'; x.fillText('F = m · a', 60, 330); return c.toDataURL('image/jpeg', .82); });
  const mins = m => new Date(Date.now() - m * 60000);
  const PO = (id, u, o) => seed(`posts/${id}`, { uid: u, name: who[u][0], avatar: who[u][1], color: who[u][2], kind: 'note', text: '', img: '', desc: '', tags: [], words: [], qid: '', gold: false, hid: false, why: '', rx: { f: 0, c: 0, s: 0 }, nc: 0, lc: '', at: mins(5), ed: null, log: '', ...o });
  await PO('pstGold00001', U1, { kind: 'win', gold: true, text: 'أنهيت اليوم 6 ساعات دراسة 🎯\nالرياضيات صباحاً والفيزياء بعد العصر. الاستمرار أهم من الحماس.', tags: ['إنجاز', 'السادس'], words: ['#انجاز', '#السادس'], rx: { f: 14, c: 9, s: 0 }, nc: 3, at: mins(18) });
  await PO('pstNote00001', U3, { kind: 'note', text: 'ملخص قوانين الحركة للفصل الثاني. احفظوها قبل اختبار الأحد 📌 #فيزياء', img: notes, desc: 'ورقة ملخص قوانين نيوتن', tags: ['فيزياء', 'ملخص'], words: ['#فيزياء', '#ملخص'], rx: { f: 6, c: 12, s: 0 }, nc: 3, at: mins(55) });
  await PO('pstQuote0001', me, { kind: 'note', text: 'شكراً مريم، هذا الملخص رتّب الفصل في رأسي 🙏', qid: 'pstNote00001', at: mins(30) });
  await PO('pstVent00001', U2, { kind: 'vent', text: 'صار لي أسبوع أحس أني أدرس ولا يثبت شيء. أقعد ثلاث ساعات وأطلع بصفحتين.\nجربت أغيّر المكان وأطفي الهاتف، تحسن شوي بس ما زال التركيز يروح بعد نص ساعة.\nأحد مر بهذا؟ شنو اللي ساعدكم؟\nأنا بالسادس العلمي والوقت يضغط، وكل ما أشوف الجدول أتوتر أكثر. أحتاج نصيحة عملية مو كلام عام.', rx: { f: 3, c: 2, s: 8 }, nc: 4, at: mins(170) });
  await PO('pstMeme00001', U4, { kind: 'meme', text: 'أنا قبل الامتحان بأسبوع: عندي وقت كثير 😎\nأنا قبل الامتحان بليلة: شنو يعني «المتسعة»؟ 🫠', rx: { f: 2, c: 20, s: 1 }, nc: 0, at: mins(300) });
  await PO('pstHide00001', U5, { kind: 'meme', text: 'محتوى مخالف لقواعد المجتمع', hid: true, why: 'إساءة لطالب آخر', log: 'seed', at: mins(400) });
  await seed(`posts/pstGold00001/rx/${me}`, { r: 'f', name: mine.name, u: me, p: 'pstGold00001', at: mins(10) });
  for (const [id, u, t, re, m] of [['cmtA00000001', U1, 'ممتاز! هل عندك ملخص للفصل الثالث؟', '', 50], ['cmtA00000002', U3, 'قريباً إن شاء الله، أكمله هذا الأسبوع', 'cmtA00000001', 45], ['cmtA00000003', U2, 'أحسن ملخص شفته لهذا الفصل 👏', '', 40]]) await seed(`posts/pstNote00001/comments/${id}`, { uid: u, name: who[u][0], avatar: who[u][1], re, text: t, at: mins(m), ed: null });
  await seed(`users/${me}/saved/pstNote00001`, { at: mins(20) });
  for (const [id, u, kind, text, bg, m] of [['styA00000001', U1, 'win', 'أنهيت 50 ساعة هذا الأسبوع 🔥', 'c', 40], ['styA00000002', U3, 'text', 'جلسة الفجر أفضل جلسة. جرّبوها', 'a', 90], ['styA00000003', U2, 'done', 'خلصت الفصل الثاني كاملاً ✅', 'e', 200], ['styA00000004', U4, 'exp', 'تقنية بومودورو غيّرت يومي', 'b', 260]]) await seed(`stories/${id}`, { uid: u, name: who[u][0], avatar: who[u][1], kind, text, img: '', bg, at: mins(m) });
  const pr = (a, b) => [a, b].sort();
  for (const [u, st, by] of [[U3, 'accepted', U3], [U2, 'pending', U2], [U5, 'pending', me]]) { const p2 = pr(me, u); await seed(`friendships/${p2.join('_')}`, { users: p2, by, names: { [me]: mine.name, [u]: who[u][0] }, status: st, at: mins(600) }); }
  const c1 = pr(me, U1).join('_'), c3 = pr(me, U3).join('_');
  await seed(`chats/${c1}`, { users: pr(me, U1), names: { [me]: mine.name, [U1]: 'سارة أحمد' }, last: 'تمام، نلتقي بجلسة الفجر', lastAt: mins(4), lastBy: U1, un: { [me]: 2 }, seen: { [U1]: mins(4) } });
  for (const [k, by, t, m] of [['m1', me, 'سارة، خلصتي مسائل الفصل الثاني؟', 30], ['m2', U1, 'نص المسائل، الباقي الليلة', 25], ['m3', me, 'ندرس سوا بكرة الفجر؟', 20], ['m4', U1, 'أكيد! أرسلك الملخص قبلها', 6], ['m5', U1, 'تمام، نلتقي بجلسة الفجر', 4]]) await seed(`chats/${c1}/messages/${k}`, { by, name: who[by][0], text: t, at: mins(m), react: {} });
  await seed(`chats/${c3}`, { users: pr(me, U3), names: { [me]: mine.name, [U3]: 'مريم كاظم' }, last: 'شكراً على الملخص 🌷', lastAt: mins(80), lastBy: me, un: {}, seen: { [me]: mins(80), [U3]: mins(70) } });
  await seed(`chats/${c3}/messages/m1`, { by: me, name: mine.name, text: 'شكراً على الملخص 🌷', at: mins(80), react: {} });
  await seed('groups/SRRI2026', { name: 'غرفة مراجعة الكيمياء', desc: 'مجموعة خاصة لطلاب الصف للمراجعة اليومية قبل الامتحانات.', subject: 'الكيمياء', grade: 'السادس الإعدادي', pub: false, rot: true, ask: false, mods: [U3], owner: me, members: [me, U3, U2, U4], bot: false, last: 'من يراجع الفصل الرابع الليلة؟', lastAt: mins(12), lastBy: 'مريم كاظم', at: mins(9000) });
  await seed('groups/SRRI2026/secret/code', { code: 'QK7M2XPA', at: mins(9000) }); await seed('groupCodes/QK7M2XPA', { gid: 'SRRI2026', at: mins(9000) });
  await seed('groups/SRRI2026/requests/u5', { name: 'نور الهدى', avatar: '🐬', at: mins(30) });
  await seed('groups/NJOM2026', { ask: true }, true);
  await seed('groups/BIO2026A', { name: 'أبطال الأحياء', desc: 'أسئلة يومية ومراجعة سريعة', subject: 'الأحياء', grade: 'السادس الإعدادي', pub: true, rot: false, ask: false, mods: [], owner: U4, members: [U4, U5, U2, U1], bot: false, last: '', lastAt: mins(60), lastBy: '', at: mins(5000) });
  const IN = (id, title, body, type, url, read, m) => seed(`users/${me}/inbox/${id}`, { title, body, url, type, read, at: mins(m) });
  await IN('in1', 'رد الدعم: النجوم لم تصل', 'راجعنا جلستك وأضفنا 40 نجمة إلى رصيدك. شكراً لصبرك.', 'support', '#/support', false, 15);
  await IN('in2', 'نتيجة مواجهة', 'فزت على سارة أحمد في مواجهة اليوم الواحد، وأضيفت 15 نجمة.', 'result', '#/duels/archive', false, 200);
  await IN('in3', 'جائزة موسم الخريف', 'سُلّمت جائزتك: هاتف ذكي حديث. أكّد الاستلام من صفحة الموسم.', 'prize', '#/seasons/se2', true, 3000);
  await IN('in4', 'إعلان من الإدارة', 'يبدأ موسم أبطال السادس يوم الأحد. سجّل من صفحة التحديات.', 'info', '#/duels', true, 6000);
  await seed('tickets/tk1', { uid: me, name: mine.name, title: 'النجوم لم تصل بعد الجلسة', kind: 'نجوم', text: 'أنهيت جلسة ساعتين أمس ولم تُضف نجومها.', status: 'answered', reply: 'راجعنا جلستك وأضفنا 40 نجمة إلى رصيدك. شكراً لصبرك.', at: mins(400), notified: true });
  await seed('tickets/tk2', { uid: me, name: mine.name, title: 'اقتراح: وضع ليلي للمؤقت', kind: 'اقتراح', text: 'أتمنى إضافة إضاءة أخفت للمؤقت في الليل.', status: 'new', reply: '', at: mins(60), notified: false });
  await seed('reports/rp1', { by: U2, target: U5, targetName: 'نور الهدى', kind: 'إساءة', ref: 'posts/pstHide00001', text: 'سخرية من طالب\nالمحتوى: محتوى مخالف لقواعد المجتمع', status: 'new', at: mins(410), notified: false });
  await seed('reports/rp2', { by: U3, target: U4, targetName: 'حسين جبار', kind: 'رسائل مزعجة', ref: 'posts/pstMeme00001', text: 'ينشر الشيء نفسه أكثر من مرة', status: 'new', at: mins(100), notified: false });
  await seed('restrict/u5', { until: new Date(Date.now() + 3 * 864e5), why: 'إساءة لطالب آخر', by: me, at: mins(390), log: 'seed' });
  await page.waitForTimeout(1200);

  await go('#/people'); await page.waitForSelector('.post', { timeout: 15000 }).catch(() => errs.add('no posts')); await page.waitForTimeout(1500); await shot('community', true);
  await page.locator('.st[data-sg]').first().click(); await page.waitForSelector('dialog.story[open]', { timeout: 10000 }).catch(() => errs.add('no story viewer')); await page.waitForTimeout(700); await shot('community-story');
  await page.keyboard.press('Escape'); await page.waitForTimeout(400);
  await page.click('#sadd'); await page.waitForSelector('dialog.sheet form', { timeout: 10000 }); await page.fill('dialog.sheet textarea[name=text]', 'أنهيت 4 ساعات اليوم 🎯'); await page.locator('dialog.sheet .bgsw').nth(2).click(); await page.waitForTimeout(400); await shot('community-story-new');
  await page.keyboard.press('Escape'); await page.waitForTimeout(400);
  await page.click('#cmp'); await page.waitForSelector('dialog.sheet form.pform', { timeout: 10000 }); await page.fill('dialog.sheet textarea[name=text]', 'خطتي لهذا الأسبوع: فصلان من الفيزياء ومراجعة الكيمياء كل يوم #خطة'); await page.waitForTimeout(300); await shot('community-compose');
  await page.click('dialog.sheet #pvb'); await page.waitForTimeout(500); await shot('community-preview', true);
  await page.click('dialog.sheet #cx'); await page.waitForTimeout(300); await page.locator('dialog [data-yes]').click().catch(() => {}); await page.waitForTimeout(300);
  await page.locator('.post[data-p=pstVent00001] [data-menu]').click(); await page.waitForSelector('dialog.sheet .menu', { timeout: 10000 }); await page.waitForTimeout(300); await shot('community-menu');
  await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  await go('#/people/p/pstNote00001'); await page.waitForSelector('.cm', { timeout: 15000 }).catch(() => errs.add('no comments')); await page.waitForTimeout(800); await shot('community-post', true);
  await go('#/people/tag/فيزياء'); await page.waitForTimeout(1000); await shot('community-tag');
  await go('#/people/friends'); await page.waitForTimeout(1000); await shot('community-friends');
  await go('#/people/friends/in'); await page.waitForTimeout(800); await shot('community-friends-in');
  await go('#/people/chats'); await page.waitForTimeout(1000); await shot('community-chats');
  await go(`#/chat/${c1}`); await page.waitForTimeout(1500); await shot('community-chat');
  await go('#/people/groups'); await page.waitForTimeout(1200); await shot('community-groups', true);
  await go('#/people/g/SRRI2026'); await page.waitForTimeout(1500); await shot('community-group', true);
  await go('#/people/g/NJOM2026'); await page.waitForTimeout(1000); await shot('community-group-ask');
  await go('#/people/live'); await page.waitForTimeout(1200); await shot('community-live');
  await go('#/people/more'); await page.waitForTimeout(600); await shot('community-more');
  await go('#/people/saved'); await page.waitForTimeout(1200); await shot('community-saved');
  await go('#/news/inbox'); await page.waitForTimeout(1000); await shot('inbox');
  await go('#/support'); await page.waitForTimeout(1000); await shot('support', true);
  where = 'admin community';
  await go('#/admin/community'); await page.waitForTimeout(1200); await shot('admin-community');
  await page.locator('#view [data-rv]').first().click().catch(() => errs.add('no review button')); await page.waitForTimeout(1200); await shot('admin-community-review', true);
  await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  await go('#/admin/community/h'); await page.waitForTimeout(1000); await shot('admin-community-hidden');
  await go('#/admin/community/l'); await page.waitForTimeout(1000); await shot('admin-community-limits');
  await go('#/admin/community/cfg'); await page.waitForTimeout(600); await shot('admin-community-cfg');
}

await go('#/'); await page.waitForTimeout(500);

// حساب قديم غير مرتبط بتيليغرام: يتوقف ويُطلب الدخول برمز البوت
where = 'cutoff';
const OLD = `old${Date.now()}@t.co`;
await account(OLD, 0);
await page.evaluate(e => import('/js/fb.js').then(async m => { await m.authApi.signOut(m.auth); await m.authApi.signInWithEmailAndPassword(m.auth, e, 'secret12'); }), OLD);
await page.waitForFunction(() => document.body.textContent.includes('الدخول أصبح برمز البوت'), null, { timeout: 20000 }).catch(() => errs.add('no cutoff screen'));
await page.waitForTimeout(500); await shot('cutoff', true);

console.log('looks:', looks.length, 'browser errors:', errs.size);
for (const e of errs) console.log(' -', e);
writeFileSync(`${OUT}/errors.txt`, [...errs].join('\n'));
await browser.close(); srv.close();
process.exit(errs.size ? 1 : 0);
