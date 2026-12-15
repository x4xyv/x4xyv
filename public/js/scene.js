// مشاهد الجلسة: خلفيات هادئة متحركة تُرسم على canvas، خفيفة على البطارية.
// تتوقف حين تُخفى الصفحة، وتصير صورة ثابتة لمن يفضّل تقليل الحركة.

/** المشاهد: المعرّف، الاسم، الوصف، داكن؟، فيها شخصية؟ */
export const SCENES = [
  ['orbit', 'مدار', 'نجوم ومدارات تدور ببطء', true],
  ['desk', 'مكتب', 'طالب يدرس معك على مكتبه', true, true],
  ['walk', 'مسير', 'طالب يمشي على حلقة الوقت حتى تكتمل', true, true],
  ['city', 'مدينة', 'نوافذ مضيئة في ليل المدينة', true],
  ['dunes', 'صحراء', 'كثبان تحت القمر ورمل يتطاير', true],
  ['rain', 'مطر', 'مطر على نافذة في الليل', true],
  ['aurora', 'شفق', 'أضواء شمالية تتموج', true],
  ['dawn', 'فجر', 'ضوء صباحي دافئ', false],
  ['plain', 'هدوء', 'لون التطبيق دون حركة', false],
];
export const sceneOf = id => SCENES.find(s => s[0] === id) || SCENES[0];
/** المشاهد التي فيها شخصية يختار الطالب أن تكون ولداً أو بنتاً */
export const hasWho = id => !!sceneOf(id)[4];

/**
 * جلسات «ادرس حتى…»: تنتهي في لحظة عشوائية ضمن مدى يختاره الطالب، ولا يعرف موعدها.
 * لكل واحدة مشهدها الخاص الذي لا يتغير. tiers: [الاسم، أقل مدة، أكثر مدة] بالثواني.
 */
export const MYST = {
  candle: { name: 'الشمعة', title: 'ادرس حتى تنطفئ', go: 'أشعل الشمعة', done: 'انطفأت الشمعة', desc: 'تحترق ببطء، ولا تعرف اللحظة التي تنطفئ فيها.', tiers: [['شمعة صغيرة', 1800, 3600], ['شمعة متوسطة', 7200, 10800], ['شمعة طويلة', 14400, 21600]] },
  seed: { name: 'البذرة', title: 'ادرس حتى تُزهر', go: 'ازرع البذرة', done: 'أزهرت', desc: 'تنمو مع كل دقيقة، وتتفتح حين يحين وقتها.', tiers: [['نبتة سريعة', 2700, 4500], ['شجيرة', 5400, 9000], ['شجرة معمّرة', 10800, 18000]] },
  cloud: { name: 'الغيمة', title: 'ادرس حتى تمطر', go: 'ابدأ', done: 'أمطرت', desc: 'تتجمع الغيوم وأنت تدرس، ولا ينزل المطر إلا في وقته.', tiers: [['غيمة عابرة', 1800, 3600], ['غيمة ركامية', 5400, 9000], ['عاصفة مطرية', 10800, 14400]] },
  rocket: { name: 'الرحلة', title: 'ادرس حتى تصل', go: 'انطلق', done: 'وصلت', desc: 'الرياح الشمسية تغيّر الرحلة، فلا تعرف موعد الهبوط حتى تهبط.', tiers: [['رحلة للقمر', 2700, 5400], ['رحلة للمريخ', 7200, 10800], ['رحلة لزحل', 14400, 21600]] },
  lock: { name: 'القفل', title: 'ادرس حتى يُفتح', go: 'ابدأ فك الشفرة', done: 'فُتح القفل', desc: 'عدّاد خفي يفك الشفرة رقماً رقماً. إن تركت الدراسة قبل فتحه يُغلق من جديد.', tiers: [['قفل برونزي', 1800, 3600], ['قفل فضي', 5400, 9000], ['قفل ذهبي', 10800, 18000]] },
};

const FPS = 30;
const rnd = (a, b) => a + Math.random() * (b - a);
/** عشوائية ثابتة من نص، حتى يبقى شكل الشجرة والشفرة نفسه طوال الجلسة. */
function rng(str = 'madar') {
  let h = 1779033703 ^ str.length;
  for (let i = 0; i < str.length; i++) { h = Math.imul(h ^ str.charCodeAt(i), 3432918353); h = (h << 13) | (h >>> 19); }
  return () => { h = Math.imul(h ^ (h >>> 16), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); return ((h ^= h >>> 16) >>> 0) / 4294967296; };
}
const hex = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16));
const mix = (a, b, k) => { const x = hex(a), y = hex(b); return `rgb(${x.map((v, i) => Math.round(v + (y[i] - v) * k)).join(',')})`; };

// ألوان الهوية: الكحلي، والأخضر، والكريمي، والبرتقالي للاستراحة
const C = { ink: '#f4efe6', navy: '#172029', deep: '#0d1620', green: '#3dff8b', moss: '#1f8f5a', slate: '#3a4a5a', slate2: '#2a3744', warm: '#ffcf8a', rest: '#ff8f3a' };
const line = (g, w, c, pts) => { g.lineWidth = w; g.strokeStyle = c; g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke(); };
const disc = (g, x, y, r, c) => { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill(); };
/** يرسم المشهد داخل مستطيل، بمقياس يناسبه، وأسفله على الأرض. */
function fit(g, box, w, h, max = 1.7) {
  const k = Math.min(box.w / w, box.h / h, max);
  g.translate(box.x + box.w / 2, box.y + box.h); g.scale(k, k);
  return k;
}

// ---- الشخصية: هيكل مفاصل تُرسم عليه أطراف مستدقة بظلال، بنسب إنسان حقيقي (طوله 170 وحدة) ----
const SKIN = ['#d7a27c', '#b47d5c', '#e8bb97'], HAIR = ['#211a16', '#3b2d25'];
const WEAR = {
  boy: { top: ['#23845b', '#165b3e', '#2fa771'], low: ['#46607a', '#33485d'], shoe: ['#efe7d8', '#c9bfae'] },
  girl: { top: ['#2c6b5a', '#1c4a3e', '#3a8670'], low: ['#2c6b5a', '#1c4a3e'], shoe: ['#3c2e28', '#2a201c'], scarf: ['#ece3d1', '#cdc2ab', '#fbf6ec'] },
};
const P2 = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
const add = (a, v, k = 1) => [a[0] + v[0] * k, a[1] + v[1] * k];
/** طرف مستدق بين نقطتين: كبسولة بنصف قطر يتغير. */
function limb(g, a, b, r1, r2, c) {
  const dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy) || 1, nx = -dy / L, ny = dx / L;
  g.fillStyle = c; g.beginPath();
  g.moveTo(a[0] + nx * r1, a[1] + ny * r1); g.lineTo(b[0] + nx * r2, b[1] + ny * r2); g.lineTo(b[0] - nx * r2, b[1] - ny * r2); g.lineTo(a[0] - nx * r1, a[1] - ny * r1);
  g.closePath(); g.fill(); disc(g, a[0], a[1], r1, c); disc(g, b[0], b[1], r2, c);
}
/** ذراع: عضد وساعد بكمّ، ويد بإبهام. far: الذراع البعيدة بلون أغمق. */
function arm(g, sh, el, wr, w, far) {
  const c = w.top[far ? 1 : 0], sk = SKIN[far ? 1 : 0];
  limb(g, sh, el, 5.6, 4.6, c); limb(g, el, add(P2(el, wr, .86), [0, 0]), 4.6, 3.8, c);
  const dx = wr[0] - el[0], dy = wr[1] - el[1], L = Math.hypot(dx, dy) || 1, ux = dx / L, uy = dy / L;
  g.fillStyle = sk; g.beginPath(); g.ellipse(wr[0] + ux * 3, wr[1] + uy * 3, 4.6, 3.3, Math.atan2(uy, ux), 0, Math.PI * 2); g.fill();
  disc(g, wr[0] + ux * 2 - uy * 3, wr[1] + uy * 2 + ux * 3, 1.6, sk);
  if (!far) { g.fillStyle = w.top[1]; g.beginPath(); g.ellipse(...P2(el, wr, .84), 4.2, 2, Math.atan2(uy, ux) + Math.PI / 2, 0, Math.PI * 2); g.fill(); }
}
/** رِجل: فخذ وساق وحذاء ينظر إلى +x. */
function leg(g, hip, kn, an, w, far, skirt) {
  const c = w.low[far ? 1 : 0];
  if (!skirt) { limb(g, hip, kn, 7.6, 6, c); limb(g, kn, an, 5.8, 4.2, c); }
  const s = w.shoe[far ? 1 : 0];
  g.fillStyle = s; g.beginPath(); g.moveTo(an[0] - 5, an[1] - 3); g.quadraticCurveTo(an[0] + 6, an[1] - 5, an[0] + 13, an[1] + 2); g.quadraticCurveTo(an[0] + 13, an[1] + 5.5, an[0] + 8, an[1] + 5.5); g.lineTo(an[0] - 5, an[1] + 5.5); g.closePath(); g.fill();
  g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(an[0] - 5, an[1] + 4, 18, 1.6);
}
/** رأس من الجانب، ينظر إلى +x: جمجمة وأنف وشفتان وذقن وأذن وعين وحاجب. الولد بشعر، والبنت بحجاب. */
function headSide(g, who, blink, light) {
  const w = WEAR[who];
  if (who === 'girl') {
    const sc = w.scarf;
    const gr = g.createLinearGradient(-14, 0, 12, 0); gr.addColorStop(0, sc[1]); gr.addColorStop(.7, sc[0]); gr.addColorStop(1, sc[2]);
    g.fillStyle = gr; g.beginPath(); g.ellipse(-1.5, -1, 12.8, 13.6, 0, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.moveTo(-13, 2); g.quadraticCurveTo(-17, 18, -9, 25); g.lineTo(9, 24); g.quadraticCurveTo(10, 14, 7, 9); g.closePath(); g.fill();
    g.strokeStyle = sc[1]; g.lineWidth = .9; g.beginPath(); g.moveTo(-8, 14); g.quadraticCurveTo(-2, 19, 6, 17); g.stroke();
    g.save(); g.beginPath(); g.ellipse(4.2, 1.6, 7.6, 9.6, -.08, 0, Math.PI * 2); g.clip();
    g.fillStyle = SKIN[0]; g.fillRect(-4, -10, 20, 24);
    g.restore();
    g.fillStyle = SKIN[0]; g.beginPath(); g.moveTo(9.5, -2); g.quadraticCurveTo(13.2, 2.2, 10.6, 3.4); g.lineTo(10, 5.4); g.quadraticCurveTo(11, 6.4, 9.8, 7.6); g.quadraticCurveTo(9, 10.6, 5, 11); g.lineTo(5, -2); g.closePath(); g.fill();
    g.strokeStyle = sc[1]; g.lineWidth = 1.1; g.beginPath(); g.ellipse(4.2, 1.6, 7.6, 9.6, -.08, Math.PI * .62, Math.PI * 1.5); g.stroke();
  } else {
    const gr = g.createLinearGradient(-10, 0, 12, 0); gr.addColorStop(0, SKIN[1]); gr.addColorStop(.55, SKIN[0]); gr.addColorStop(1, SKIN[2]);
    g.fillStyle = gr; g.beginPath(); g.ellipse(-.5, -1, 10.4, 11.6, 0, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.moveTo(8, -3); g.quadraticCurveTo(12.6, 1.8, 10.4, 3.2); g.lineTo(9.8, 5.2); g.quadraticCurveTo(10.8, 6.2, 9.6, 7.4); g.quadraticCurveTo(8.6, 10.8, 3.5, 11.2); g.quadraticCurveTo(-2, 11.6, -5, 8); g.closePath(); g.fill();
    g.fillStyle = SKIN[1]; g.beginPath(); g.ellipse(-3, 1.5, 2.4, 3.4, .1, 0, Math.PI * 2); g.fill();
    g.fillStyle = HAIR[0]; g.beginPath(); g.moveTo(9.5, -5.5); g.quadraticCurveTo(7, -13.5, -2, -13); g.quadraticCurveTo(-11.5, -12, -11.6, -2); g.quadraticCurveTo(-11.5, 5, -8, 8); g.lineTo(-6, 4); g.quadraticCurveTo(-6.5, -2, -3, -3.5); g.quadraticCurveTo(3, -6.5, 9.5, -5.5); g.fill();
    g.strokeStyle = HAIR[1]; g.lineWidth = 1.2; g.beginPath(); g.moveTo(-6, -10); g.quadraticCurveTo(1, -12.5, 6, -9); g.stroke();
  }
  g.strokeStyle = HAIR[0]; g.lineWidth = 1.1; g.beginPath(); g.moveTo(4.2, -4.4); g.quadraticCurveTo(6.6, -5.4, 8.8, -4.4); g.stroke();
  if (blink) { g.beginPath(); g.moveTo(5.4, -1); g.lineTo(8, -1); g.stroke(); } else { g.fillStyle = '#1a1412'; g.beginPath(); g.ellipse(6.8, -1.1, 1.5, 1.05, 0, 0, Math.PI * 2); g.fill(); disc(g, 7.2, -1.4, .4, '#ffffff'); }
  g.strokeStyle = '#9c5f4a'; g.lineWidth = .9; g.beginPath(); g.moveTo(8.6, 6.4); g.lineTo(9.8, 6.3); g.stroke();
  if (light) { g.fillStyle = light; g.beginPath(); g.ellipse(9, 0, 3, 8, 0, -Math.PI / 2, Math.PI / 2); g.fill(); }
}
/** الشخصية كاملة من مفاصلها. pose: hip, sh, head, tilt, n/f: {kn, an}, an/af: {el, wr}. */
function person(g, p, who, o = {}) {
  const w = WEAR[who], girl = who === 'girl';
  const u0 = [p.sh[0] - p.hip[0], p.sh[1] - p.hip[1]], L = Math.hypot(...u0) || 1, u = [u0[0] / L, u0[1] / L], f = [-u[1], u[0]];
  // الأبعد أولاً: الذراع والرجل
  arm(g, add(p.sh, f, -2), p.af.el, p.af.wr, w, true);
  if (!girl || o.seated) leg(g, p.hip, p.f.kn, p.f.an, w, true, girl && !o.seated);
  if (o.pack) { g.save(); g.translate(...add(add(p.sh, f, -12), u, -14)); g.rotate(Math.atan2(u[1], u[0]) + Math.PI / 2); const bg = g.createLinearGradient(-8, 0, 8, 0); bg.addColorStop(0, '#14513a'); bg.addColorStop(1, '#2a9a68'); g.fillStyle = bg; g.beginPath(); g.roundRect ? g.roundRect(-8, -15, 15, 32, 5) : g.rect(-8, -15, 15, 32); g.fill(); g.fillStyle = 'rgba(255,255,255,.12)'; g.fillRect(-6, 4, 11, 7); g.restore(); }
  // تنورة طويلة للبنت حين تمشي أو تقف
  if (girl && !o.seated) {
    const lo = Math.max(p.n.an[1], p.f.an[1]) - 5, xs = [p.n.an[0], p.f.an[0]], a = Math.min(...xs) - 9, b = Math.max(...xs) + 9;
    const sg = g.createLinearGradient(a, 0, b, 0); sg.addColorStop(0, w.low[1]); sg.addColorStop(1, w.low[0]);
    g.fillStyle = sg; g.beginPath(); g.moveTo(...add(p.hip, f, -10)); g.lineTo(...add(p.hip, f, 10)); g.quadraticCurveTo(b + 2, (p.hip[1] + lo) / 2, b, lo); g.lineTo(a, lo); g.quadraticCurveTo(a - 2, (p.hip[1] + lo) / 2, ...add(p.hip, f, -10)); g.fill();
    leg(g, p.hip, p.f.kn, p.f.an, w, true, true);
  }
  // الجذع: ظهر ومنكبان وصدر، بتدرج من الظهر المظلم إلى الأمام المضاء
  const pts = [add(p.hip, f, -9.5), add(add(p.hip, u, 26), f, -11), add(add(p.sh, f, -8), u, -3), add(add(p.sh, u, 4), f, -3), add(add(p.sh, u, 4), f, 4), add(add(p.sh, f, 8), u, -4), add(add(p.sh, u, -16), f, 10.5), add(add(p.hip, u, 16), f, 9), add(p.hip, f, 8.5)];
  const tg = g.createLinearGradient(...add(p.hip, f, -12), ...add(p.hip, f, 12)); tg.addColorStop(0, w.top[1]); tg.addColorStop(.6, w.top[0]); tg.addColorStop(1, w.top[2]);
  g.fillStyle = tg; g.beginPath(); g.moveTo(...pts[0]);
  for (let i = 1; i < pts.length; i++) { const m = P2(pts[i - 1], pts[i], .5); g.quadraticCurveTo(...pts[i - 1], ...m); }
  g.lineTo(...pts[pts.length - 1]); g.closePath(); g.fill();
  if (!girl) { g.fillStyle = w.top[1]; g.beginPath(); g.ellipse(...add(add(p.sh, f, -6), u, 3), 7, 4.4, Math.atan2(u[1], u[0]), 0, Math.PI * 2); g.fill(); }
  if (girl && o.seated) { limb(g, p.hip, p.n.kn, 9.5, 8, w.low[0]); limb(g, p.n.kn, add(p.n.an, [0, -3]), 7.8, 7, w.low[0]); }
  leg(g, p.hip, p.n.kn, p.n.an, w, false, girl);
  if (!girl) limb(g, add(p.sh, u, 2), add(p.head, [-3, 8]), 4.4, 4, SKIN[1]);
  g.save(); g.translate(...p.head); g.rotate(p.tilt || 0); headSide(g, who, o.blink, o.light); g.restore();
  arm(g, add(p.sh, f, 1), p.an.el, p.an.wr, w, false);
}

/** يشغّل المشهد على canvas. يعيد دالة الإيقاف. rest: الاستراحة تخفّف الألوان. */
export function playScene(cv, id, { rest = () => false, prog = () => 0, walking = () => true, who = 'boy', layout = () => null, vis = () => 0, done = () => false, tier = 0, seed: seedStr = 'madar', frozen = false } = {}) {
  const g = cv.getContext('2d'), still = frozen || matchMedia('(prefers-reduced-motion: reduce)').matches;
  let W = 0, H = 0, dpr = 1, raf = 0, last = 0, t = 0, parts = [], city = [], sand = [], drops = [], splash = [], t0 = -1, flashT = -9, nextFlash = 3, boltX = 0;
  const size = () => {
    dpr = Math.min(2, devicePixelRatio || 1);
    W = cv.clientWidth; H = cv.clientHeight;
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    seed();
  };
  const seed = () => {
    const n = id === 'rain' ? Math.round(W * H / 5200) : ['orbit', 'walk', 'rocket'].includes(id) ? Math.round(W * H / 2600) : id === 'dawn' ? 46 : ['aurora', 'city', 'desk', 'seed', 'candle'].includes(id) ? Math.round(W * H / 6000) : id === 'dunes' ? Math.round(W * H / 4000) : 0;
    parts = Array.from({ length: n }, () => ({ x: rnd(0, W), y: rnd(0, H), z: rnd(.3, 1), p: rnd(0, 6.28), s: rnd(.4, 1.6) }));
    if (id === 'city') { // مبانٍ بطبقتين، ونوافذ تضيء وتنطفئ ببطء
      city = [];
      [[.24, .5, 'rgba(36,52,68,1)'], [.15, .9, 'rgba(20,29,38,1)']].forEach(([hk, far, col], layer) => {
        for (let x = -10; x < W + 10;) {
          const w = rnd(34, 70), h = H * hk * rnd(.55, 1.15), wins = [];
          for (let yy = 12; yy < h - 12; yy += 14) for (let xx = 8; xx < w - 10; xx += 12) wins.push({ x: xx, y: yy, on: Math.random() < .2, g: Math.random() < .06, nt: rnd(2, 30) });
          city.push({ x, w, h, col, layer, wins, ant: Math.random() < .2 });
          x += w + rnd(2, 8);
        }
      });
    }
    if (id === 'dunes') sand = Array.from({ length: 70 }, () => ({ x: rnd(0, W), y: rnd(H * .6, H), v: rnd(.4, 1.4), z: rnd(.3, 1) }));
    if (id === 'cloud') drops = Array.from({ length: 220 }, () => ({ x: rnd(0, W), y: rnd(0, H), v: rnd(.6, 1.3) }));
  };
  const twinkle = (k = 1, top = 1) => parts.forEach(s => { if (s.y > H * top) return; const a = (.18 + .5 * (0.5 + 0.5 * Math.sin(t * s.s + s.p)) * s.z) * k; g.fillStyle = `rgba(244,239,230,${a})`; g.fillRect(s.x, s.y, s.z * 1.5, s.z * 1.5); });
  const fv = () => layout() || { ring: { x: W / 2, y: H * .42, r: Math.min(W, H) * .3 }, acts: { y: H * .82 } };
  const stg = () => fv().stage || { x: 0, y: 0, w: W, h: H, pad: 2 };
  /** ثوانٍ منذ اكتمال الجلسة، لحركة النهاية. */
  const since = dn => { if (!dn) { t0 = -1; return 0; } if (t0 < 0) t0 = t; return t - t0; };
  const sky = (a, b, c) => { const gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, a); gr.addColorStop(.6, b); gr.addColorStop(1, c); g.fillStyle = gr; g.fillRect(0, 0, W, H); };

  const draw = {
    orbit() {
      sky('#0d1620', '#142330', '#172029');
      parts.forEach(s => { const a = .25 + .55 * (0.5 + 0.5 * Math.sin(t * s.s + s.p)) * s.z; g.fillStyle = `rgba(244,239,230,${a})`; g.fillRect(s.x, s.y, s.z * 1.6, s.z * 1.6); });
      const cx = W * .5, cy = H * .42, R = Math.min(W, H) * .62;
      g.lineWidth = 1;
      [[1, .08, 1], [.72, .11, -1.4], [.46, .14, 2]].forEach(([k, al, sp], i) => {
        g.strokeStyle = `rgba(244,239,230,${al})`; g.setLineDash([2, 7]);
        g.beginPath(); g.ellipse(cx, cy, R * k, R * k * .36, -.32, 0, Math.PI * 2); g.stroke(); g.setLineDash([]);
        const a = t * .05 * sp + i * 2, x = cx + Math.cos(a) * R * k * Math.cos(-.32) - Math.sin(a) * R * k * .36 * Math.sin(-.32), y = cy + Math.cos(a) * R * k * Math.sin(-.32) + Math.sin(a) * R * k * .36 * Math.cos(-.32);
        g.fillStyle = i === 1 ? (rest() ? '#ff8f3a' : '#3dff8b') : 'rgba(244,239,230,.75)';
        g.beginPath(); g.arc(x, y, i === 1 ? 4 : 2.4, 0, Math.PI * 2); g.fill();
      });
    },
    rain() {
      sky('#0b1424', '#13223a', '#1b2a3f');
      // أضواء مدينة بعيدة خلف الزجاج
      for (let i = 0; i < 14; i++) {
        const x = (i * 97.3) % W, y = H * .62 + ((i * 53) % 90), r = 16 + (i * 7) % 26;
        const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, i % 3 ? 'rgba(255,190,110,.18)' : 'rgba(120,180,255,.16)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
        g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2);
      }
      g.strokeStyle = 'rgba(190,215,255,.32)'; g.lineCap = 'round';
      parts.forEach(d => {
        d.y += d.z * 9; d.x -= d.z * 1.2;
        if (d.y > H + 20) { d.y = rnd(-40, -5); d.x = rnd(0, W + 40); }
        g.lineWidth = d.z * 1.1; g.beginPath(); g.moveTo(d.x, d.y); g.lineTo(d.x + d.z * 2.4, d.y - d.z * 16); g.stroke();
      });
    },
    aurora() {
      sky('#071018', '#0c1a24', '#10202a');
      parts.forEach(s => { g.fillStyle = `rgba(230,245,255,${.18 + .3 * s.z * (0.5 + 0.5 * Math.sin(t * s.s + s.p))})`; g.fillRect(s.x, s.y * .7, 1.3, 1.3); });
      g.globalCompositeOperation = 'lighter';
      [['61,255,139', .16, 0], ['80,200,255', .12, 1.7], ['170,120,255', .09, 3.1]].forEach(([c, al, ph]) => {
        g.beginPath();
        for (let x = 0; x <= W; x += 8) { const y = H * .3 + Math.sin(x * .007 + t * .35 + ph) * H * .06 + Math.sin(x * .016 - t * .22 + ph) * H * .03; x ? g.lineTo(x, y) : g.moveTo(x, y); }
        g.lineTo(W, 0); g.lineTo(0, 0); g.closePath();
        const gr = g.createLinearGradient(0, 0, 0, H * .42); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, `rgba(${c},${rest() ? al * .5 : al})`);
        g.fillStyle = gr; g.fill();
      });
      g.globalCompositeOperation = 'source-over';
    },
    dawn() {
      sky('#f6d9b8', '#f3e6d4', '#f4efe6');
      const sx = W * .78, sy = H * .2, gr = g.createRadialGradient(sx, sy, 0, sx, sy, Math.max(W, H) * .7);
      gr.addColorStop(0, 'rgba(255,170,90,.45)'); gr.addColorStop(1, 'rgba(255,170,90,0)'); g.fillStyle = gr; g.fillRect(0, 0, W, H);
      parts.forEach(p => { p.y -= p.z * .25; p.x += Math.sin(t * .4 + p.p) * .2; if (p.y < -10) { p.y = H + 10; p.x = rnd(0, W); } g.fillStyle = `rgba(255,255,255,${.35 * p.z})`; g.beginPath(); g.arc(p.x, p.y, p.z * 2.2, 0, Math.PI * 2); g.fill(); });
    },
    plain() { g.clearRect(0, 0, W, H); },
    /** طالب على مكتبه تحت ضوء المصباح، يكتب ويتنفس، وتُقلب صفحة كل عشرين ثانية. في الاستراحة يتمطّى. */
    desk() {
      sky('#0b121a', '#121c26', '#172029');
      twinkle(.55, .5);
      // يُرسم داخل المكان المحجوز له في الصفحة، فلا يقع عليه الوقت ولا الأزرار
      const st0 = fv().stage, box = st0 ? { x: st0.x + 6, y: st0.y + 4, w: st0.w - 12, h: st0.h - 8 } : { x: 10, y: H * .55, w: W - 20, h: H * .25 };
      const resting = rest(), br = Math.sin(t * 1.3) * .7;
      g.save(); fit(g, box, 262, 205, 3); g.translate(-38, 0);
      g.lineCap = 'round'; g.lineJoin = 'round';
      // نافذة خلف المكتب: ليل وقمر
      g.fillStyle = '#0a1520'; g.fillRect(24, -196, 104, 78);
      const sg = g.createLinearGradient(0, -196, 0, -118); sg.addColorStop(0, '#0f2235'); sg.addColorStop(1, '#1c3346'); g.fillStyle = sg; g.fillRect(28, -192, 96, 70);
      disc(g, 104, -176, 7, 'rgba(244,239,230,.9)'); disc(g, 101, -178, 6.4, '#122739');
      [[40, -182], [60, -170], [82, -186], [48, -140], [114, -150]].forEach(([x, y], i) => disc(g, x, y, .9, `rgba(244,239,230,${.4 + .4 * Math.sin(t * 1.5 + i)})`));
      g.strokeStyle = '#2a3744'; g.lineWidth = 4; g.strokeRect(26, -194, 100, 74); line(g, 2.5, '#2a3744', [[76, -194], [76, -120]]);
      // ضوء المصباح
      const lg = g.createRadialGradient(100, -118, 0, 100, -118, 170); lg.addColorStop(0, `rgba(255,207,138,${resting ? .22 : .3})`); lg.addColorStop(1, 'rgba(255,207,138,0)');
      g.fillStyle = lg; g.fillRect(-90, -300, 360, 360);
      g.fillStyle = 'rgba(255,207,138,.08)'; g.beginPath(); g.moveTo(92, -126); g.lineTo(108, -126); g.lineTo(140, -77); g.lineTo(10, -77); g.closePath(); g.fill();
      g.fillStyle = 'rgba(0,0,0,.3)'; g.beginPath(); g.ellipse(40, 0, 130, 6, 0, 0, Math.PI * 2); g.fill();
      // الكرسي: مسند وقاعدة بإسفنجة
      line(g, 5, '#33424f', [[-66, -44], [-71, -112]]); g.fillStyle = '#3d4d5c'; g.beginPath(); g.roundRect ? g.roundRect(-78, -112, 12, 44, 5) : g.rect(-78, -112, 12, 44); g.fill();
      g.fillStyle = '#3d4d5c'; g.beginPath(); g.roundRect ? g.roundRect(-70, -50, 54, 7, 3) : g.rect(-70, -50, 54, 7); g.fill();
      line(g, 4, '#26323d', [[-64, -44], [-68, 0]]); line(g, 4, '#26323d', [[-22, -44], [-18, 0]]);
      // المكتب
      line(g, 5, '#26323d', [[4, -73], [4, 0]]); line(g, 5, '#26323d', [[150, -73], [150, 0]]);
      const dg = g.createLinearGradient(0, -80, 0, -72); dg.addColorStop(0, '#5a4636'); dg.addColorStop(1, '#3e3026'); g.fillStyle = dg; g.fillRect(-6, -80, 162, 7);
      g.fillStyle = 'rgba(255,220,170,.18)'; g.fillRect(-6, -80, 162, 1.4);
      // الكتب والمصباح والكوب
      [[112, 30, 6, '#1f8f5a'], [114, 26, 5, '#e9e1d1'], [110, 32, 7, '#3a4a5a'], [116, 22, 3.5, C.green]].reduce((y, [x, w2, h, c]) => { g.fillStyle = c; g.fillRect(x, y - h, w2, h); return y - h; }, -80);
      g.fillStyle = '#26323d'; g.beginPath(); g.ellipse(146, -81, 10, 2.6, 0, 0, Math.PI * 2); g.fill();
      line(g, 3, '#33424f', [[146, -81], [136, -124], [112, -134]]);
      g.fillStyle = '#1f8f5a'; g.beginPath(); g.moveTo(118, -142); g.lineTo(90, -128); g.lineTo(110, -120); g.closePath(); g.fill(); disc(g, 101, -125, 3.2, C.warm);
      const mug = g.createLinearGradient(80, 0, 94, 0); mug.addColorStop(0, '#cfc6b6'); mug.addColorStop(1, '#f4efe6'); g.fillStyle = mug; g.fillRect(80, -95, 13, 15); g.fillStyle = C.moss; g.fillRect(80, -90, 13, 3);
      line(g, 2, '#e9e1d1', [[93, -92], [97, -89], [93, -85]]);
      for (let i = 0; i < 2; i++) { const ph = (t * .4 + i * .5) % 1; g.strokeStyle = `rgba(244,239,230,${.3 * (1 - ph)})`; g.lineWidth = 1.3; g.beginPath(); for (let k = 0; k <= 10; k++) { const yy = -99 - ph * 24 - k * 2.2, xx = 85 + i * 4 + Math.sin(k * .7 + t * 2 + i) * 2; k ? g.lineTo(xx, yy) : g.moveTo(xx, yy); } g.stroke(); }
      // الكتاب المفتوح
      g.fillStyle = '#e8dfcd'; g.beginPath(); g.moveTo(18, -81); g.lineTo(40, -85); g.lineTo(40, -81); g.closePath(); g.fill();
      g.fillStyle = '#f7f1e4'; g.beginPath(); g.moveTo(40, -85); g.lineTo(64, -81); g.lineTo(40, -81); g.closePath(); g.fill();
      const flip = (t % 20) / 1.2;
      if (flip < 1 && !resting) { g.fillStyle = '#ffffff'; g.beginPath(); g.moveTo(40, -85); g.lineTo(40 + 24 * Math.cos(flip * Math.PI), -85 - 11 * Math.sin(flip * Math.PI)); g.lineTo(40 + 24 * Math.cos(flip * Math.PI), -81); g.lineTo(40, -81); g.closePath(); g.fill(); }
      // الطالب
      const hip = [-40, -50 + br * .2];
      let p;
      if (resting) {
        const up = Math.sin(t * 1.1) * 3;
        p = { hip, sh: [-47, -99.5 + br], head: [-49, -121.5 + br], tilt: -.15, n: { kn: [2, -53], an: [6, -6] }, f: { kn: [-3, -55], an: [0, -7] },
          an: { el: [-37, -129 + up], wr: [-28, -150 + up] }, af: { el: [-45, -128 + up], wr: [-37, -149 + up] } };
      } else {
        const wx = Math.sin(t * 9) * 1.4 + Math.sin(t * 2.1) * 3.5, wy = Math.cos(t * 13) * .6;
        p = { hip, sh: [-25, -97.5 + br], head: [-12.5, -117 + br], tilt: .26 + Math.sin(t * .6) * .03, n: { kn: [2, -53], an: [6, -6] }, f: { kn: [-3, -55], an: [0, -7] },
          an: { el: [2, -83], wr: [34 + wx, -83 + wy] }, af: { el: [-4, -86], wr: [20, -85] } };
      }
      person(g, p, who, { seated: true, blink: (t % 5) < .12, light: 'rgba(255,207,138,.14)' });
      if (!resting) line(g, 1.6, C.green, [[p.an.wr[0] + 3, p.an.wr[1] + 1], [p.an.wr[0] + 8, p.an.wr[1] - 7]]);
      g.restore();
    },
    /** طالب يمشي على حلقة الوقت: يقف حيث وصل تقدم الجلسة، ويمشي ما دامت جارية. */
    walk() {
      sky('#0d1620', '#142330', '#172029');
      twinkle();
      const R = fv().ring, p0 = Math.max(0, Math.min(1, prog())), a = p0 * Math.PI * 2 - Math.PI / 2;
      const mv = walking() && !rest(), ph = mv ? t * 5.4 : 0, k = Math.max(R.r * .44, 50) / 170;
      g.save();
      g.translate(R.x + Math.cos(a) * (R.r + 2), R.y + Math.sin(a) * (R.r + 2)); g.rotate(a + Math.PI / 2); g.scale(k, k);
      const gl = g.createRadialGradient(0, 0, 0, 0, 0, 60); gl.addColorStop(0, rest() ? 'rgba(255,143,58,.35)' : 'rgba(61,255,139,.3)'); gl.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gl; g.fillRect(-60, -60, 120, 120);
      g.fillStyle = 'rgba(0,0,0,.35)'; g.beginPath(); g.ellipse(2, 0, 20, 3, 0, 0, Math.PI * 2); g.fill();
      g.lineCap = 'round'; g.lineJoin = 'round';
      const hip = [0, -92];
      const legAt = sh => { const th = Math.sin(ph + sh) * (mv ? .42 : 0), bd = mv ? Math.max(0, Math.sin(ph + sh - 1.5)) * .8 : 0, kn = add(hip, [Math.sin(th) * 44, Math.cos(th) * 44]); return { kn, an: add(kn, [Math.sin(th - bd) * 42, Math.cos(th - bd) * 42]) }; };
      const n = legAt(0), f = legAt(Math.PI), low = Math.max(n.an[1], f.an[1]), dy = -6 - low;
      const sh = add(hip, [Math.sin(.08) * 50, -Math.cos(.08) * 50]), sw = mv ? Math.sin(ph) * .45 : .05;
      const armAt = s => { const el = add(sh, [Math.sin(s) * 28, Math.cos(s) * 28]); return { el, wr: add(el, [Math.sin(s + .4) * 26, Math.cos(s + .4) * 26]) }; };
      const p = { hip, sh, head: add(sh, [4, -22]), tilt: .04, n, f, an: armAt(-sw), af: armAt(sw) };
      g.translate(0, dy);
      person(g, p, who, { pack: true, blink: (t % 4.5) < .12 });
      g.restore();
    },
    /** ليل مدينة: نوافذ تضيء وتنطفئ ببطء، وقليل منها بلون مدار، وطائرة بعيدة. */
    city() {
      sky('#0a121b', '#111c28', '#18232f');
      twinkle(.8, .6);
      const mx = W * .8, my = H * .14; disc(g, mx, my, 22, 'rgba(244,239,230,.9)'); disc(g, mx - 8, my - 5, 20, '#0c1520');
      const px = ((t * 14) % (W + 200)) - 100, py = H * .22 + Math.sin(t * .2) * 6;
      if (Math.sin(t * 6) > .6) disc(g, px, py, 1.8, '#ff6b6b'); disc(g, px + 6, py, 1, 'rgba(244,239,230,.7)');
      const glow = g.createLinearGradient(0, H * .55, 0, H); glow.addColorStop(0, 'rgba(255,207,138,0)'); glow.addColorStop(1, 'rgba(255,207,138,.08)'); g.fillStyle = glow; g.fillRect(0, H * .55, W, H * .45);
      city.forEach(b => {
        const top = H - b.h;
        g.fillStyle = b.col; g.fillRect(b.x, top, b.w, b.h);
        if (b.ant) { line(g, 1.2, b.col, [[b.x + b.w / 2, top], [b.x + b.w / 2, top - 18]]); if (Math.sin(t * 2 + b.x) > .3) disc(g, b.x + b.w / 2, top - 18, 1.6, '#ff6b6b'); }
        b.wins.forEach(w => {
          if (t > w.nt) { w.on = Math.random() < .3; w.nt = t + rnd(4, 40); }
          if (!w.on) return;
          g.fillStyle = w.g ? (rest() ? 'rgba(255,143,58,.75)' : 'rgba(61,255,139,.7)') : `rgba(255,207,138,${b.layer ? .55 : .3})`;
          g.fillRect(b.x + w.x, top + w.y, 5, 7);
        });
      });
    },
    /** كثبان تحت القمر، ورمل خفيف تحمله الريح. */
    dunes() {
      sky('#0b1320', '#1a2233', '#2a2a3a');
      twinkle(.9, .55);
      const mx = W * .2, my = H * .1, gl = g.createRadialGradient(mx, my, 0, mx, my, 120);
      gl.addColorStop(0, 'rgba(244,239,230,.22)'); gl.addColorStop(1, 'rgba(244,239,230,0)'); g.fillStyle = gl; g.fillRect(mx - 120, my - 120, 240, 240);
      disc(g, mx, my, 18, '#efe7d7'); disc(g, mx + 7, my - 4, 16, '#0e1622');
      [[.62, '#3a3446', .004, 0], [.72, '#2c2a3a', .006, 2], [.84, '#201f2c', .005, 4]].forEach(([y0, c, f, ph]) => {
        g.fillStyle = c; g.beginPath(); g.moveTo(0, H);
        for (let x = 0; x <= W; x += 6) g.lineTo(x, H * y0 + Math.sin(x * f + ph) * H * .05 + Math.sin(x * f * 2.3 + ph) * H * .015);
        g.lineTo(W, H); g.closePath(); g.fill();
      });
      sand.forEach(q => { q.x += q.v * (1 + Math.sin(t * .5) * .5); q.y += Math.sin(t + q.x * .02) * .15; if (q.x > W + 5) { q.x = -5; q.y = rnd(H * .6, H); } g.fillStyle = `rgba(239,215,170,${.35 * q.z})`; g.fillRect(q.x, q.y, 1.4, 1.4); });
    },
    /** الشمعة: تقصر ببطء ويتراقص لهبها، وتضيء الغرفة. حين يحين وقتها ينطفئ اللهب ويصعد الدخان. */
    candle() {
      const S2 = stg(), dn = done(), v = Math.min(1, vis()), dt = since(dn);
      g.fillStyle = '#0d0a09'; g.fillRect(0, 0, W, H);
      const u = Math.min(S2.w, S2.h - S2.pad) / 250, cx = S2.x + S2.w / 2, base = S2.y + S2.h - S2.pad - 16 * u;
      const fullH = [110, 160, 205][tier] * u, cw = [30, 40, 48][tier] * u, ch = Math.max(16 * u, fullH * (1 - .86 * v)), top = base - ch;
      const fl = 1 + .07 * Math.sin(t * 11) + .05 * Math.sin(t * 6.7) + .03 * Math.sin(t * 17.3), lit = dn ? Math.max(0, 1 - dt / 2.2) : 1;
      // ضوء الغرفة
      if (lit > 0) { const r = Math.max(W, H) * .8 * fl, gr = g.createRadialGradient(cx, top - 24 * u, 0, cx, top - 24 * u, r); gr.addColorStop(0, `rgba(255,170,85,${.32 * lit})`); gr.addColorStop(.3, `rgba(255,130,55,${.1 * lit})`); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, W, H); }
      // سطح الطاولة وانعكاس الضوء
      const tg = g.createLinearGradient(0, base, 0, H); tg.addColorStop(0, `rgba(74,52,36,${.25 + .35 * lit})`); tg.addColorStop(1, 'rgba(14,10,8,0)'); g.fillStyle = tg; g.fillRect(0, base + 4 * u, W, H - base);
      g.fillStyle = `rgba(255,190,110,${.12 * lit})`; g.beginPath(); g.ellipse(cx, base + 10 * u, cw * 3.2, 10 * u, 0, 0, Math.PI * 2); g.fill();
      // صحن نحاسي
      const br = g.createLinearGradient(cx - cw * 1.6, 0, cx + cw * 1.6, 0); br.addColorStop(0, '#6b4a22'); br.addColorStop(.45, '#e6c27a'); br.addColorStop(.6, '#fff0c0'); br.addColorStop(1, '#7a5526');
      g.fillStyle = br; g.beginPath(); g.ellipse(cx, base + 4 * u, cw * 1.6, 8 * u, 0, 0, Math.PI * 2); g.fill();
      g.fillStyle = 'rgba(0,0,0,.35)'; g.beginPath(); g.ellipse(cx, base + 1 * u, cw * .75, 3.5 * u, 0, 0, Math.PI * 2); g.fill();
      // جسم الشمعة
      const wg = g.createLinearGradient(cx - cw / 2, 0, cx + cw / 2, 0); wg.addColorStop(0, '#cbbd9f'); wg.addColorStop(.42, '#fbf3e2'); wg.addColorStop(.7, '#ece0c8'); wg.addColorStop(1, '#b3a485');
      g.fillStyle = wg; g.fillRect(cx - cw / 2, top, cw, ch);
      if (lit > 0) { const sss = g.createLinearGradient(0, top, 0, top + 30 * u); sss.addColorStop(0, `rgba(255,200,120,${.45 * lit})`); sss.addColorStop(1, 'rgba(255,200,120,0)'); g.fillStyle = sss; g.fillRect(cx - cw / 2, top, cw, 30 * u); }
      // قطرات الشمع
      const rr = rng('drip' + tier);
      for (let i = 0; i < 4; i++) { const x = cx - cw / 2 + rr() * cw, len = (6 + rr() * 22) * u * Math.min(1, v * 3 + .2), w2 = (2.5 + rr() * 2.5) * u; g.fillStyle = '#f3e8d2'; g.beginPath(); g.moveTo(x - w2, top); g.lineTo(x - w2 * .7, top + len); g.arc(x, top + len, w2 * .75, Math.PI, 0, true); g.lineTo(x + w2, top); g.fill(); }
      g.fillStyle = '#fffaf0'; g.beginPath(); g.ellipse(cx, top, cw / 2, 4 * u, 0, 0, Math.PI * 2); g.fill();
      g.fillStyle = 'rgba(230,214,186,.9)'; g.beginPath(); g.ellipse(cx, top + .5 * u, cw / 2 - 4 * u, 2.4 * u, 0, 0, Math.PI * 2); g.fill();
      // الفتيل واللهب
      g.strokeStyle = '#2a1d16'; g.lineWidth = 1.6 * u; g.lineCap = 'round'; g.beginPath(); g.moveTo(cx, top); g.quadraticCurveTo(cx + 1 * u, top - 5 * u, cx + 2 * u, top - 9 * u); g.stroke();
      if (!dn || lit > 0) {
        const fx = cx + Math.sin(t * 2.3) * 1.3 * u + Math.sin(t * 7) * .5 * u, fy = top - 8 * u, fh = 36 * u * fl * (dn ? lit : 1), fw = 9.5 * u * (dn ? lit : 1);
        g.globalCompositeOperation = 'lighter';
        const og = g.createRadialGradient(fx, fy - fh * .4, 0, fx, fy - fh * .4, fh * 1.6); og.addColorStop(0, 'rgba(255,190,100,.45)'); og.addColorStop(1, 'rgba(255,120,40,0)'); g.fillStyle = og; g.fillRect(fx - fh * 2, fy - fh * 2.2, fh * 4, fh * 4);
        g.globalCompositeOperation = 'source-over';
        const fg = g.createRadialGradient(fx, fy - fh * .22, 0, fx, fy - fh * .3, fh * .75); fg.addColorStop(0, '#fffef5'); fg.addColorStop(.28, '#fff2b8'); fg.addColorStop(.6, '#ffb547'); fg.addColorStop(.88, 'rgba(255,110,40,.55)'); fg.addColorStop(1, 'rgba(255,90,30,0)');
        g.fillStyle = fg; g.beginPath(); g.moveTo(fx + Math.sin(t * 3) * 2 * u, fy - fh); g.bezierCurveTo(fx + fw * 1.15, fy - fh * .45, fx + fw, fy, fx, fy + fw * .35); g.bezierCurveTo(fx - fw, fy, fx - fw * 1.15, fy - fh * .45, fx + Math.sin(t * 3) * 2 * u, fy - fh); g.fill();
        g.fillStyle = 'rgba(110,150,255,.35)'; g.beginPath(); g.ellipse(fx, fy + 1 * u, fw * .45, fw * .3, 0, 0, Math.PI * 2); g.fill();
      }
      if (dn) for (let i = 0; i < 3; i++) { // الدخان بعد الانطفاء
        const a = Math.max(0, .5 - dt / 14) * (1 - i * .25);
        if (a <= 0) break;
        g.strokeStyle = `rgba(210,205,200,${a})`; g.lineWidth = (2.2 - i * .4) * u; g.beginPath();
        for (let k = 0; k <= 30; k++) { const yy = top - 9 * u - k * 4 * u, xx = cx + 2 * u + Math.sin(k * .35 + dt * 1.6 + i * 2) * (2 + k * .35) * u; k ? g.lineTo(xx, yy) : g.moveTo(xx, yy); }
        g.stroke();
      }
      // غبار يطفو في الضوء
      parts.forEach(q => { q.y -= q.z * .12; q.x += Math.sin(t * .5 + q.p) * .1; if (q.y < 0) { q.y = H; q.x = rnd(0, W); } const d = Math.hypot(q.x - cx, q.y - top) / (Math.max(W, H) * .5); const al = Math.max(0, .5 - d) * lit * q.z; if (al > .02) { g.fillStyle = `rgba(255,220,170,${al})`; g.fillRect(q.x, q.y, 1.4, 1.4); } });
    },
    /** البذرة: نبتة أو شجيرة أو شجرة تنمو مع الدراسة، والسماء تفتح نحو الصباح، وتُزهر حين يحين وقتها. */
    seed() {
      const S2 = stg(), dn = done(), v = Math.min(1, vis()), dt = since(dn), gr0 = dn ? 1 : v;
      sky(mix('#0c1520', '#22405a', v), mix('#152230', '#4b6a6a', v), mix('#172029', '#6b7a5c', v));
      twinkle(Math.max(0, 1 - v * 1.4), .6);
      if (dn) { const sg = g.createRadialGradient(W / 2, S2.y + S2.h, 0, W / 2, S2.y + S2.h, Math.max(W, H) * .8); sg.addColorStop(0, `rgba(255,200,120,${Math.min(.35, dt / 6)})`); sg.addColorStop(1, 'rgba(255,200,120,0)'); g.fillStyle = sg; g.fillRect(0, 0, W, H); }
      const u = Math.min(S2.w, S2.h - S2.pad) / 250, cx = S2.x + S2.w / 2, soil = S2.y + S2.h - S2.pad - 54 * u, r = rng('seed' + tier + seedStr);
      g.lineCap = 'round'; g.lineJoin = 'round';
      const leaf = (x, y, ang, s, c1, c2) => { if (s <= .5) return; g.save(); g.translate(x, y); g.rotate(ang); const lg = g.createLinearGradient(0, 0, s, 0); lg.addColorStop(0, c2); lg.addColorStop(1, c1); g.fillStyle = lg; g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(s * .5, -s * .42, s, 0); g.quadraticCurveTo(s * .5, s * .42, 0, 0); g.fill(); g.strokeStyle = 'rgba(255,255,255,.18)'; g.lineWidth = Math.max(.6, s * .04); g.beginPath(); g.moveTo(0, 0); g.lineTo(s * .9, 0); g.stroke(); g.restore(); };
      const flower = (x, y, s, open, c) => {
        if (open <= 0) { g.fillStyle = '#3d8f4f'; g.beginPath(); g.ellipse(x, y, s * .3, s * .45, 0, 0, Math.PI * 2); g.fill(); return; }
        for (let i = 0; i < 7; i++) { const a = i / 7 * Math.PI * 2 + t * .05; g.save(); g.translate(x, y); g.rotate(a); const pg = g.createLinearGradient(0, 0, 0, -s); pg.addColorStop(0, c[1]); pg.addColorStop(1, c[0]); g.fillStyle = pg; g.beginPath(); g.ellipse(0, -s * .5 * open, s * .3, s * .55 * open, 0, 0, Math.PI * 2); g.fill(); g.restore(); }
        disc(g, x, y, s * .22, '#f2b84b'); disc(g, x - s * .05, y - s * .05, s * .1, '#ffe08a');
      };
      const bloom = dn ? Math.min(1, dt / 2.5) : 0, sway = Math.sin(t * .8) * .04;
      if (tier === 2) { // شجرة: جذع وأغصان تتفرع مع النمو
        const depth = 1 + gr0 * 5.2, tips = [];
        const br = (x, y, ang, len, d) => {
          const k = Math.min(1, depth - d); if (k <= 0) return;
          const l2 = len * k, x2 = x + Math.cos(ang) * l2, y2 = y + Math.sin(ang) * l2;
          line(g, Math.max(1.2 * u, (6.2 - d) * 2.4 * u * Math.max(.35, gr0)), d < 2 ? '#5a3f2c' : '#6b4b35', [[x, y], [x2, y2]]);
          if (k < 1 || d >= 5) { tips.push([x2, y2]); return; }
          const n = d < 1 ? 2 : 2 + (r() < .4 ? 1 : 0);
          for (let i = 0; i < n; i++) br(x2, y2, ang + (i - (n - 1) / 2) * (.5 + r() * .25) + sway, len * (.72 + r() * .1), d + 1);
        };
        br(cx, soil, -Math.PI / 2 + sway * .5, (S2.h - S2.pad - 36) * .24, 0);
        if (gr0 > .3) tips.forEach(([x, y], i) => { const s = (10 + (i % 3) * 4) * u * Math.min(1, (gr0 - .3) * 2.4); disc(g, x, y, s, i % 2 ? '#2c8c58' : '#3aa56a'); disc(g, x - s * .3, y - s * .3, s * .55, '#53c07f'); });
        if (dn) { tips.forEach(([x, y], i) => { if (i % 2) disc(g, x + 3 * u, y - 2 * u, 3 * u * bloom, i % 4 ? '#ffd6e0' : '#fff4e6'); }); parts.slice(0, 18).forEach(q => { q.y += q.z * .6; q.x += Math.sin(t + q.p) * .5; if (q.y > H) { q.y = S2.y; q.x = rnd(S2.x, S2.x + S2.w); } disc(g, q.x, q.y, 1.6 * q.z + .6, `rgba(255,214,224,${.8 * bloom})`); }); }
      } else { // نبتة أو شجيرة: سيقان بأوراق وبراعم
        const stems = tier === 0 ? [[0, 1]] : [[-.32, .7], [0, .95], [.3, .78], [-.12, .55], [.16, .6]];
        stems.forEach(([ang0, lk], si) => {
          const Hs = (S2.h - S2.pad - 46) * (tier === 0 ? .78 : .7) * lk * gr0, ang = ang0 + sway * (1 + si * .2) - Math.PI / 2;
          const tip = [cx + Math.cos(ang) * Hs, soil + Math.sin(ang) * Hs], mid = [cx + Math.cos(ang + .12) * Hs * .5, soil + Math.sin(ang + .12) * Hs * .5];
          g.strokeStyle = '#3f9a58'; g.lineWidth = (tier === 0 ? 3.4 : 2.6) * u; g.beginPath(); g.moveTo(cx, soil); g.quadraticCurveTo(...mid, ...tip); g.stroke();
          [.25, .45, .62, .78].forEach((fr, i) => { const s = Math.max(0, Math.min(1, (gr0 - fr * .9) / .18)) * (tier === 0 ? 26 : 18) * u, p0 = P2([cx, soil], tip, fr); leaf(p0[0], p0[1], ang + (i % 2 ? .9 : -.9) + Math.sin(t * .9 + i) * .05, s, '#58c784', '#2b7a46'); });
          if (gr0 > .55) flower(tip[0], tip[1], (tier === 0 ? 22 : 13) * u * Math.min(1, (gr0 - .55) * 3), bloom, si % 2 ? ['#ffd2c2', '#ff9f8a'] : ['#fff6ea', '#f6d7b8']);
        });
      }
      // الأصيص والتربة
      const pw = 64 * u, ph = 46 * u, pg = g.createLinearGradient(cx - pw, 0, cx + pw, 0); pg.addColorStop(0, '#26323d'); pg.addColorStop(.5, '#4a5c6d'); pg.addColorStop(1, '#2a3744');
      g.fillStyle = pg; g.beginPath(); g.moveTo(cx - pw, soil); g.lineTo(cx + pw, soil); g.lineTo(cx + pw * .78, soil + ph); g.lineTo(cx - pw * .78, soil + ph); g.closePath(); g.fill();
      g.fillStyle = '#56697b'; g.fillRect(cx - pw * 1.06, soil - 4 * u, pw * 2.12, 10 * u);
      g.fillStyle = '#3b2a20'; g.beginPath(); g.ellipse(cx, soil - 4 * u, pw, 5 * u, 0, 0, Math.PI * 2); g.fill();
      g.fillStyle = C.green; g.fillRect(cx - pw * .9, soil + ph * .45, pw * 1.8, 2 * u);
      if (gr0 < .06) { g.fillStyle = '#8a6a48'; g.beginPath(); g.ellipse(cx, soil - 6 * u, 5 * u, 3.4 * u, .3, 0, Math.PI * 2); g.fill(); }
    },
    /** الغيمة: غيوم تتجمع وتثقل مع الدراسة، والعاصفة ببرق بعيد. حين يحين وقتها ينزل المطر. */
    cloud() {
      const S2 = stg(), dn = done(), v = Math.min(1, vis()), dt = since(dn), dark = v * (.45 + tier * .22) + (dn ? .15 : 0);
      sky(mix('#1d3044', '#0c121a', dark), mix('#2e475c', '#161e27', dark), mix('#3b5468', '#1c2630', dark));
      const u = Math.min(S2.w, S2.h - S2.pad) / 250, cx = S2.x + S2.w / 2, ground = S2.y + S2.h - S2.pad + 4, r = rng('cloud' + tier + seedStr);
      // برق بعيد في العاصفة
      if (tier === 2 && v > .4 && !dn) { if (t > nextFlash) { flashT = t; nextFlash = t + rnd(5, 14); boltX = rnd(W * .2, W * .8); } const fk = t - flashT; if (fk < .18) { g.fillStyle = `rgba(220,230,255,${.18 * (1 - fk / .18)})`; g.fillRect(0, 0, W, H); line(g, 2, `rgba(235,240,255,${.9 * (1 - fk / .18)})`, [[boltX, S2.y + 70 * u], [boltX - 12, S2.y + 110 * u], [boltX + 6, S2.y + 130 * u], [boltX - 8, ground - 30 * u]]); } }
      // تلال وأرض
      g.fillStyle = mix('#22313f', '#121920', dark); g.beginPath(); g.moveTo(0, H); for (let x = 0; x <= W; x += 8) g.lineTo(x, ground + Math.sin(x * .011 + 1) * 10 * u + Math.sin(x * .03) * 4 * u); g.lineTo(W, H); g.fill();
      if (dn) { g.fillStyle = `rgba(160,190,220,${Math.min(.18, dt / 10)})`; g.fillRect(0, ground + 8 * u, W, H); }
      // الغيوم: تظهر وتقترب من الوسط وتثقل
      const N = [4, 6, 8][tier], shown = dn ? N : Math.max(1, Math.ceil(N * (.2 + .8 * v)));
      const cl = Array.from({ length: N }, (_, i) => ({ x0: S2.x + r() * S2.w, y: S2.y + (62 + r() * 60) * u, s: (.7 + r() * .6) * (1 + tier * .25) * (.7 + .5 * v), b: Array.from({ length: 6 }, () => [r() * 2 - 1, r() * .6 - .5, .5 + r() * .5]) }));
      let base = 0;
      cl.forEach((c, i) => {
        if (i >= shown) return;
        const al = Math.min(1, (v * N - i * .6 + 1) / 1.5), x = c.x0 + (cx - c.x0) * v * .55 + Math.sin(t * .06 + i) * 18 * u, s = 34 * u * c.s;
        base = Math.max(base, c.y + s * .5);
        const top = mix('#e9eef2', '#59636e', dark), bot = mix('#b7c3cd', '#2a333c', dark);
        const cg = g.createLinearGradient(0, c.y - s, 0, c.y + s * .6); cg.addColorStop(0, top); cg.addColorStop(1, bot);
        g.globalAlpha = (dn ? 1 : al) * .95; g.fillStyle = cg;
        c.b.forEach(([bx, by, bs]) => { g.beginPath(); g.arc(x + bx * s * 1.3, c.y + by * s, s * bs, 0, Math.PI * 2); g.fill(); });
        g.beginPath(); g.ellipse(x, c.y + s * .2, s * 1.6, s * .42, 0, 0, Math.PI * 2); g.fill();
        g.globalAlpha = 1;
      });
      // المطر
      if (dn) {
        const amt = Math.min(1, dt / 1.5) * [.6, .85, 1][tier];
        g.strokeStyle = 'rgba(190,215,240,.55)'; g.lineCap = 'round';
        drops.forEach((d, i) => {
          if (i > drops.length * amt) return;
          d.y += d.v * 12; d.x -= d.v * 1.5;
          if (d.y > ground + 6 * u) { splash.push({ x: d.x, y: ground + 6 * u + rnd(0, 20) * u, a: 1 }); d.y = base - rnd(0, 40); d.x = rnd(S2.x - 20, S2.x + S2.w + 40); }
          g.lineWidth = d.v; g.beginPath(); g.moveTo(d.x, d.y); g.lineTo(d.x + 2, d.y - 12 * d.v); g.stroke();
        });
        splash = splash.filter(sp => (sp.a -= .06) > 0);
        splash.forEach(sp => { g.strokeStyle = `rgba(190,215,240,${sp.a * .6})`; g.lineWidth = 1; g.beginPath(); g.ellipse(sp.x, sp.y, (1 - sp.a) * 8 + 2, (1 - sp.a) * 2 + .6, 0, 0, Math.PI * 2); g.stroke(); });
      }
    },
    /** الرحلة: صاروخ يشق الفضاء، والأرض تبتعد، والهدف يكبر. يتمايل مع الرياح الشمسية، ويهبط حين يحين وقته. */
    rocket() {
      const S2 = stg(), dn = done(), v = Math.min(1, vis()), dt = since(dn), land = dn ? Math.min(1, dt / 2.2) : 0;
      sky('#04070d', '#0a1220', '#101a28');
      const u = Math.min(S2.w, S2.h - S2.pad) / 250, cx = S2.x + S2.w / 2, foot = S2.y + S2.h - S2.pad;
      const spd = dn ? 0 : 26 + v * 18;
      parts.forEach(q => { q.y += q.z * spd / FPS; if (q.y > H) { q.y = 0; q.x = rnd(0, W); } g.fillStyle = `rgba(244,239,230,${.25 + .5 * q.z})`; g.fillRect(q.x, q.y, q.z * 1.4, q.z * (1.4 + (dn ? 0 : spd / 40))); });
      const T = [['#e4e7ea', '#8d949b', '#5f666d'], ['#f08a5a', '#c4532e', '#7e2f17'], ['#f1d9a4', '#c9a66a', '#8a6c3e']][tier];
      const planet = (x, y, rad) => {
        if (tier === 2) { g.strokeStyle = 'rgba(214,190,140,.55)'; g.lineWidth = rad * .12; g.beginPath(); g.ellipse(x, y, rad * 2, rad * .5, -.25, Math.PI, Math.PI * 2); g.stroke(); }
        const pg = g.createRadialGradient(x - rad * .35, y - rad * .35, rad * .1, x, y, rad); pg.addColorStop(0, T[0]); pg.addColorStop(.6, T[1]); pg.addColorStop(1, T[2]);
        g.fillStyle = pg; g.beginPath(); g.arc(x, y, rad, 0, Math.PI * 2); g.fill();
        g.save(); g.beginPath(); g.arc(x, y, rad, 0, Math.PI * 2); g.clip();
        if (tier === 0) [[-.3, -.2, .18], [.25, .1, .12], [-.05, .4, .1], [.4, -.35, .08]].forEach(([a, b, s]) => { disc(g, x + a * rad, y + b * rad, s * rad, 'rgba(90,96,102,.35)'); });
        if (tier === 1) [[-.4, .1, .3], [.3, -.3, .2]].forEach(([a, b, s]) => { disc(g, x + a * rad, y + b * rad, s * rad, 'rgba(110,40,20,.35)'); });
        if (tier === 2) for (let i = -3; i <= 3; i++) { g.fillStyle = i % 2 ? 'rgba(150,110,60,.25)' : 'rgba(255,240,200,.15)'; g.fillRect(x - rad, y + i * rad * .22, rad * 2, rad * .1); }
        g.restore();
        if (tier === 2) { g.strokeStyle = 'rgba(230,205,150,.75)'; g.lineWidth = rad * .12; g.beginPath(); g.ellipse(x, y, rad * 2, rad * .5, -.25, 0, Math.PI); g.stroke(); }
      };
      if (!dn) {
        // الأرض تبتعد في البداية
        if (v < .3) { const er = 90 * u, ey = foot + 40 * u + v * 900 * u; const eg = g.createRadialGradient(cx - er * .3, ey - er * .4, er * .1, cx, ey, er); eg.addColorStop(0, '#6fc3ff'); eg.addColorStop(.6, '#1f6fb0'); eg.addColorStop(1, '#0b3358'); g.fillStyle = eg; g.beginPath(); g.arc(cx, ey, er, 0, Math.PI * 2); g.fill(); g.fillStyle = 'rgba(60,170,90,.55)'; g.beginPath(); g.ellipse(cx - er * .2, ey - er * .5, er * .3, er * .15, .3, 0, Math.PI * 2); g.fill(); }
        planet(cx + 40 * u, S2.y + 36 * u + 20 * u * v, (8 + 52 * Math.pow(v, 1.5)) * u);
      } else {
        // الهبوط: سطح الهدف يملأ الأسفل
        const R2 = S2.w * 1.4, sy = foot - 10 * u + (1 - land) * 140 * u;
        if (tier === 2) planet(cx + S2.w * .3, S2.y + 40 * u, 34 * u);
        const sg = g.createLinearGradient(0, sy, 0, sy + 120 * u); sg.addColorStop(0, tier === 2 ? '#b8a27a' : T[1]); sg.addColorStop(1, T[2]);
        g.fillStyle = sg; g.beginPath(); g.arc(cx, sy + R2, R2, 0, Math.PI * 2); g.fill();
        if (tier === 0) [[-60, 14, 9], [50, 22, 6], [10, 30, 12]].forEach(([a, b, s]) => { g.fillStyle = 'rgba(80,86,92,.35)'; g.beginPath(); g.ellipse(cx + a * u, sy + b * u, s * u, s * .35 * u, 0, 0, Math.PI * 2); g.fill(); });
      }
      // الصاروخ
      const wob = dn ? 0 : Math.sin(t * 1.1) * .05 + Math.sin(t * .37) * .04, rx = cx + (dn ? 0 : Math.sin(t * .45) * 12 * u), sy0 = foot - 10 * u + (1 - land) * 140 * u, ry = dn ? sy0 - 50 * u - (1 - land) * 60 * u : S2.y + S2.h * .6;
      g.save(); g.translate(rx, ry); g.rotate(wob); g.scale(u, u);
      if (!dn || land < 1) { // اللهب
        const fl = 1 + .18 * Math.sin(t * 23) + .1 * Math.sin(t * 13), len = (dn ? (1 - land) * 30 : 46) * fl;
        g.globalCompositeOperation = 'lighter';
        const fg = g.createLinearGradient(0, 40, 0, 40 + len); fg.addColorStop(0, 'rgba(255,255,240,.95)'); fg.addColorStop(.3, 'rgba(255,210,110,.9)'); fg.addColorStop(.7, 'rgba(255,120,50,.6)'); fg.addColorStop(1, 'rgba(255,80,30,0)');
        g.fillStyle = fg; g.beginPath(); g.moveTo(-9, 38); g.quadraticCurveTo(0, 40 + len * 1.1, 9, 38); g.closePath(); g.fill();
        g.globalCompositeOperation = 'source-over';
      }
      // الزعانف
      g.fillStyle = '#2a3744'; [-1, 1].forEach(s => { g.beginPath(); g.moveTo(s * 12, 10); g.lineTo(s * 26, 40); g.lineTo(s * 12, 34); g.closePath(); g.fill(); g.fillStyle = C.green; g.beginPath(); g.moveTo(s * 22, 32); g.lineTo(s * 26, 40); g.lineTo(s * 18, 37); g.closePath(); g.fill(); g.fillStyle = '#2a3744'; });
      // الجسم
      const bg = g.createLinearGradient(-14, 0, 14, 0); bg.addColorStop(0, '#bfb6a6'); bg.addColorStop(.45, '#fbf7ee'); bg.addColorStop(1, '#a89f90');
      g.fillStyle = bg; g.beginPath(); g.moveTo(0, -48); g.bezierCurveTo(16, -30, 15, 10, 12, 38); g.lineTo(-12, 38); g.bezierCurveTo(-15, 10, -16, -30, 0, -48); g.fill();
      g.fillStyle = '#e5484d'; g.beginPath(); g.moveTo(0, -48); g.bezierCurveTo(8, -40, 11, -32, 12, -27); g.lineTo(-12, -27); g.bezierCurveTo(-11, -32, -8, -40, 0, -48); g.fill();
      g.fillStyle = C.green; g.fillRect(-13.6, 18, 27.2, 4);
      disc(g, 0, -10, 7.5, '#2a3744'); const wg = g.createRadialGradient(-2, -12, 1, 0, -10, 6); wg.addColorStop(0, '#9fd6ff'); wg.addColorStop(1, '#1d4f78'); disc(g, 0, -10, 5.6, wg); disc(g, -2, -12, 1.4, 'rgba(255,255,255,.8)');
      g.fillStyle = '#3a4a5a'; g.fillRect(-9, 38, 18, 4);
      if (dn) { line(g, 2, '#3a4a5a', [[-10, 36], [-16, 50]]); line(g, 2, '#3a4a5a', [[10, 36], [16, 50]]); }
      g.restore();
      if (dn && land >= 1) { const a = Math.max(0, .45 - (dt - 2.2) / 4); if (a > 0) for (let i = 0; i < 8; i++) disc(g, rx + (i - 3.5) * 9 * u, foot - 8 * u - Math.sin(i) * 3 * u, (5 + (dt - 2.2) * 6) * u, `rgba(200,190,170,${a * .4})`); }
    },
    /** القفل: عدّاد خفي يفك الشفرة رقماً بعد رقم، والقرص خلفه يدور. حين يحين وقته ينفتح القفل. */
    lock() {
      const S2 = stg(), dn = done(), v = Math.min(1, vis()), dt = since(dn), open = dn ? Math.min(1, dt / .9) : 0;
      const bgc = g.createRadialGradient(W / 2, H * .42, 0, W / 2, H * .42, Math.max(W, H) * .75); bgc.addColorStop(0, '#1d2733'); bgc.addColorStop(1, '#090c10'); g.fillStyle = bgc; g.fillRect(0, 0, W, H);
      const u = Math.min(S2.w, S2.h - S2.pad) / 250, cx = S2.x + S2.w / 2, cy = S2.y + (S2.h - S2.pad) * .58;
      const M = [['#7a4a1f', '#d49a5a', '#f6cf9c'], ['#6f7983', '#d3d9df', '#ffffff'], ['#9a6f12', '#f0c552', '#fff3bf']][tier];
      // قرص الخزنة خلف القفل
      g.save(); g.translate(cx, cy); g.rotate(dn ? 0 : t * .08);
      for (let i = 0; i < 60; i++) { g.rotate(Math.PI / 30); g.fillStyle = `rgba(244,239,230,${i % 5 ? .08 : .2})`; g.fillRect(-1, -118 * u, 2, (i % 5 ? 7 : 12) * u); }
      g.restore();
      g.strokeStyle = 'rgba(244,239,230,.07)'; g.lineWidth = 1; [96, 124].forEach(rr2 => { g.beginPath(); g.arc(cx, cy, rr2 * u, 0, Math.PI * 2); g.stroke(); });
      if (dn) { const gg = g.createRadialGradient(cx, cy, 0, cx, cy, 160 * u); gg.addColorStop(0, `rgba(61,255,139,${.3 * open})`); gg.addColorStop(1, 'rgba(61,255,139,0)'); g.fillStyle = gg; g.fillRect(0, 0, W, H); }
      g.save(); g.translate(cx, cy); g.scale(u, u);
      // الحلقة: ترتفع حين ينفتح
      const lift = open * 26;
      const sg = g.createLinearGradient(-40, 0, 40, 0); sg.addColorStop(0, M[0]); sg.addColorStop(.35, M[2]); sg.addColorStop(.6, M[1]); sg.addColorStop(1, M[0]);
      g.strokeStyle = sg; g.lineWidth = 15; g.lineCap = 'butt'; g.beginPath(); g.moveTo(-38, -36 - lift); g.lineTo(-38, -70 - lift); g.arc(0, -70 - lift, 38, Math.PI, 0); g.lineTo(38, -36 - lift * (1 - open * .0)); g.stroke();
      // الجسم
      const bgr = g.createLinearGradient(-75, -40, 75, 70); bgr.addColorStop(0, M[2]); bgr.addColorStop(.3, M[1]); bgr.addColorStop(.75, M[0]); bgr.addColorStop(1, M[1]);
      g.fillStyle = bgr; g.beginPath(); g.roundRect ? g.roundRect(-75, -42, 150, 118, 18) : g.rect(-75, -42, 150, 118); g.fill();
      g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = 1.5; g.beginPath(); g.roundRect ? g.roundRect(-68, -35, 136, 104, 13) : g.rect(-68, -35, 136, 104); g.stroke();
      g.fillStyle = 'rgba(255,255,255,.12)'; g.fillRect(-68, -35, 136, 18);
      // نافذة الأرقام
      g.fillStyle = '#0b1015'; g.beginPath(); g.roundRect ? g.roundRect(-58, -14, 116, 48, 9) : g.rect(-58, -14, 116, 48); g.fill();
      const code = rng('lock' + seedStr), digits = [0, 1, 2, 3].map(() => Math.floor(code() * 10)), solved = dn ? 4 : Math.min(3, Math.floor(v * 4.05));
      g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '700 26px "Alexandria", "IBM Plex Sans Arabic", system-ui, sans-serif';
      for (let i = 0; i < 4; i++) {
        const x = -40.5 + i * 27, ok = i < solved, act = i === solved && !dn;
        g.fillStyle = ok ? 'rgba(61,255,139,.12)' : '#141b22'; g.beginPath(); g.roundRect ? g.roundRect(x - 11.5, -9, 23, 38, 5) : g.rect(x - 11.5, -9, 23, 38); g.fill();
        if (act) { g.strokeStyle = `rgba(61,255,139,${.4 + .3 * Math.sin(t * 6)})`; g.lineWidth = 1.5; g.stroke(); }
        g.save(); g.beginPath(); g.rect(x - 11.5, -9, 23, 38); g.clip();
        if (ok) { g.shadowColor = '#3dff8b'; g.shadowBlur = 10; g.fillStyle = '#3dff8b'; g.fillText(String(digits[i]), x, 10); }
        else { const sp = act ? 9 : 4 + i, val = t * sp + i * 3.7, d0 = Math.floor(val) % 10, fr = val % 1; g.fillStyle = 'rgba(244,239,230,.75)'; g.fillText(String(d0), x, 10 - fr * 30); g.fillText(String((d0 + 1) % 10), x, 40 - fr * 30); }
        g.restore();
      }
      const lg = g.createLinearGradient(0, -9, 0, 29); lg.addColorStop(0, 'rgba(0,0,0,.6)'); lg.addColorStop(.25, 'rgba(0,0,0,0)'); lg.addColorStop(.75, 'rgba(0,0,0,0)'); lg.addColorStop(1, 'rgba(0,0,0,.6)'); g.fillStyle = lg; g.fillRect(-58, -9, 116, 38);
      // ثقب المفتاح
      disc(g, 0, 52, 6, 'rgba(0,0,0,.55)'); g.fillStyle = 'rgba(0,0,0,.55)'; g.fillRect(-2.5, 52, 5, 12);
      g.restore();
    },
  }[id] || (() => {});

  const loop = ts => {
    raf = requestAnimationFrame(loop);
    if (ts - last < 1000 / FPS) return;
    t += Math.min(.1, (ts - (last || ts)) / 1000); last = ts;
    draw();
  };
  const shown = () => { cancelAnimationFrame(raf); if (!document.hidden && !still && id !== 'plain') { last = 0; raf = requestAnimationFrame(loop); } else draw(); };
  const ro = new ResizeObserver(() => { size(); draw(); });
  ro.observe(cv); size(); draw(); shown();
  document.addEventListener('visibilitychange', shown);
  return () => { cancelAnimationFrame(raf); ro.disconnect(); document.removeEventListener('visibilitychange', shown); };
}
