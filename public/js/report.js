// تقرير الأسبوع بصورة (2.6): بأسلوب ملصق جدول الامتحانات وهوية مدار (الشعار، الخط، شكل المدار)،
// والطالب يختار القالب وثيم الألوان من ثيمات التطبيق والأرقام التي تظهر، ثم يحفظه أو يشاركه.
import { S } from './store.js';
import { today } from './ops.js';
import { LOOKS } from './looks.js';
import { html, put, $, $$, sheet, icon, toast } from './ui.js';
import { posterKit as K } from './views/schedule-maker.js';
import { recentSessions, heat, weekCompare, ymd } from './study.js';

const KEY = 'madar.report';
const prefs = () => { try { return JSON.parse(localStorage.getItem(KEY) || '{}'); } catch { return {}; } };
const keep = o => { try { localStorage.setItem(KEY, JSON.stringify(o)); } catch { /* */ } };
export const STATS = [['hours', 'ساعات الأسبوع'], ['top', 'أكثر مادة'], ['long', 'أطول جلسة'], ['streak', 'الأيام المتتالية'], ['cmp', 'المقارنة بالأسبوع الماضي'], ['heat', 'خريطة الساعات']];
const TPL = [['orbit', 'المدار'], ['cards', 'بطاقات'], ['bold', 'رقم كبير']];
const SIZE = { story: [1080, 1920, 'قصة'], post: [1080, 1350, 'منشور'] };
const WDS = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
const hm = s => { const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60); return h ? (m ? `${h}س ${m}د` : `${h}س`) : `${m}د`; };

/** ألوان ثيم من ثيمات التطبيق كما يرسمها CSS */
function lookColors(id) {
  const e = document.createElement('div');
  e.setAttribute('data-look', id); e.style.cssText = 'position:absolute;visibility:hidden;pointer-events:none';
  document.body.append(e);
  const cs = getComputedStyle(e), v = k => cs.getPropertyValue(k).trim();
  const c = { bg: v('--bg') || '#202833', card: v('--s1') || '#2d3540', ink: v('--ink') || '#f2f5f8', mut: v('--mut') || '#b3bbc5', acc: v('--acc') || '#3dff8b', acct: v('--acct') || v('--acc') || '#3dff8b', line: v('--line') || '#465160' };
  e.remove();
  return c;
}
const solid = c => /^#[0-9a-f]{6}$/i.test(c) ? c : '#3dff8b';

/** أرقام الأسبوع الجاري (الأسبوع يبدأ الجمعة) */
export async function weekNumbers() {
  const list = await recentSessions(true), d = today(), wk = x => Math.floor((x + 6) / 7), cur = wk(d);
  const mine = list.filter(x => wk(x.dayNum) === cur);
  const by = new Map(); mine.forEach(x => by.set(x.subject, (by.get(x.subject) || 0) + x.sec));
  const top = [...by].sort((a, b) => b[1] - a[1])[0];
  const long = mine.reduce((a, x) => (x.sec > (a?.sec || 0) ? x : a), null);
  const days = new Set(mine.map(x => x.dayNum)).size, start = cur * 7 - 6;
  const from = new Date(Date.now() - (d - start) * 864e5), to = new Date(from.getTime() + 6 * 864e5);
  return { hours: mine.reduce((a, x) => a + x.sec, 0), top, long, days, cmp: weekCompare(list, d), heat: heat(mine), streak: S.me?.streak || 0, from: ymd(from), to: ymd(to), n: mine.length };
}

/** يرسم التقرير على اللوحة */
export function drawReport(cv, N, o) {
  const [W, H] = SIZE[o.size] || SIZE.story, L = lookColors(o.look), u = W / 1080, acc = solid(L.acc);
  cv.width = W; cv.height = H;
  const g = cv.getContext('2d'), P = 72 * u, R = W - P;
  g.direction = 'rtl';
  g.fillStyle = L.bg; g.fillRect(0, 0, W, H);
  // شكل المدار في الخلفية: حلقة مفتوحة بلون التمييز الخافت
  g.save(); g.globalAlpha = .1; g.strokeStyle = acc; g.lineWidth = 46 * u; g.lineCap = 'round';
  g.beginPath(); g.arc(W * .86, H * .1, W * .42, Math.PI * .35, Math.PI * 1.75); g.stroke(); g.restore();

  K.mark(g, P + 26 * u, P + 30 * u, 52 * u, L.ink, acc);
  K.text(g, 'مدار', P + 64 * u, P + 42 * u, 0, `700 ${30 * u}px ${K.FD}`, L.ink, 'left');
  K.text(g, o.title || 'أسبوعي في مدار', R, P + 150 * u, W - 2 * P, `700 ${70 * u}px ${K.FD}`, L.ink);
  K.text(g, `${N.from} – ${N.to}`, R, P + 214 * u, W - 2 * P, `500 ${32 * u}px ${K.FB}`, L.mut);
  g.fillStyle = acc; K.rr(g, R - 90 * u, P + 244 * u, 90 * u, 8 * u, 4 * u); g.fill();

  const on = new Set(o.stats), top = P + 300 * u, foot = H - P - 40 * u;
  const cmpTxt = N.cmp.pct == null ? 'أول أسبوع للمقارنة' : `${N.cmp.pct > 0 ? '+' : ''}${N.cmp.pct}% عن الأسبوع الماضي`;
  const cmpCol = N.cmp.pct > 0 ? acc : L.mut;
  const cells = [
    ['hours', 'ساعات الأسبوع', hm(N.hours), `${N.days} ${N.days === 1 ? 'يوم' : N.days === 2 ? 'يومان' : N.days <= 10 ? 'أيام' : 'يوماً'} دراسة · ${N.n} جلسة`],
    ['top', 'أكثر مادة', N.top ? N.top[0] : '—', N.top ? hm(N.top[1]) : 'لا جلسات بعد'],
    ['long', 'أطول جلسة', N.long ? hm(N.long.sec) : '—', N.long ? N.long.subject : ''],
    ['streak', 'الأيام المتتالية', String(N.streak), N.streak === 1 ? 'يوم' : 'يوماً متتالياً'],
    ['cmp', 'المقارنة بالأسبوع الماضي', N.cmp.pct == null ? '—' : `${N.cmp.pct > 0 ? '+' : ''}${N.cmp.pct}%`, cmpTxt],
  ].filter(c => on.has(c[0]));
  const heatOn = on.has('heat');
  const heatH = heatOn ? 7 * 34 * u + 90 * u : 0, area = foot - top - heatH - (heatOn ? 40 * u : 0);

  if (o.tpl === 'bold' && cells.length) {
    // رقم كبير: أول رقم مختار ضخم، والبقية سطور تحته
    const [k0, t0, v0, s0] = cells[0];
    K.text(g, t0, R, top + 60 * u, W - 2 * P, `500 ${34 * u}px ${K.FB}`, L.mut);
    K.fit(g, v0, R, top + 230 * u, W - 2 * P, 200 * u, 700, K.FD, k0 === 'cmp' ? cmpCol : L.ink, 'right', .4);
    K.text(g, s0, R, top + 300 * u, W - 2 * P, `500 ${32 * u}px ${K.FB}`, L.mut);
    const rest = cells.slice(1), rh = Math.min(120 * u, (area - 360 * u) / Math.max(1, rest.length));
    rest.forEach(([k, t, v, s], i) => {
      const y = top + 380 * u + i * rh;
      g.fillStyle = L.line; g.fillRect(P, y, W - 2 * P, 2 * u);
      K.text(g, t, R, y + rh * .55, (W - 2 * P) * .5, `500 ${30 * u}px ${K.FB}`, L.mut);
      K.fit(g, v, P, y + rh * .58, (W - 2 * P) * .45, 46 * u, 700, K.FD, k === 'cmp' ? cmpCol : L.ink, 'left', .5);
    });
  } else if (o.tpl === 'cards') {
    // بطاقات: شبكة عمودين
    const gp = 22 * u, cw = (W - 2 * P - gp) / 2, rows = Math.ceil(cells.length / 2), ch = Math.min(260 * u, (area - (rows - 1) * gp) / Math.max(1, rows));
    cells.forEach(([k, t, v, s], i) => {
      const c = i % 2, r = Math.floor(i / 2), xr = R - c * (cw + gp), y = top + r * (ch + gp);
      g.fillStyle = L.card; K.rr(g, xr - cw, y, cw, ch, 28 * u); g.fill();
      g.save(); K.rr(g, xr - cw, y, cw, ch, 28 * u); g.clip(); g.fillStyle = k === 'cmp' ? cmpCol : acc; g.fillRect(xr - 10 * u, y, 10 * u, ch); g.restore();
      const pad = 34 * u;
      K.text(g, t, xr - pad, y + 62 * u, cw - 2 * pad, `500 ${28 * u}px ${K.FB}`, L.mut);
      K.fit(g, v, xr - pad, y + ch * .62, cw - 2 * pad, 74 * u, 700, K.FD, L.ink, 'right', .45);
      K.text(g, s, xr - pad, y + ch * .62 + 50 * u, cw - 2 * pad, `500 ${26 * u}px ${K.FB}`, L.mut);
    });
  } else {
    // المدار: حلقة بساعات الأسبوع حولها الأرقام
    const cx = W / 2, cy = top + 250 * u, rr0 = 190 * u;
    g.lineCap = 'round'; g.lineWidth = 30 * u;
    g.strokeStyle = L.line; g.beginPath(); g.arc(cx, cy, rr0, 0, Math.PI * 2); g.stroke();
    const goalW = (S.priv?.settings?.goalMin || 180) * 60 * 7, f = Math.min(1, N.hours / goalW);
    if (f > 0) { g.strokeStyle = acc; g.beginPath(); g.arc(cx, cy, rr0, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.max(.02, f)); g.stroke(); }
    K.fit(g, hm(N.hours), cx, cy + 20 * u, rr0 * 1.5, 92 * u, 700, K.FD, L.ink, 'center', .5);
    K.text(g, `${Math.round(f * 100)}% من هدف الأسبوع`, cx, cy + 74 * u, rr0 * 1.6, `500 ${28 * u}px ${K.FB}`, L.mut, 'center');
    const rest = cells.filter(c => c[0] !== 'hours'), y0 = cy + rr0 + 80 * u, rh = Math.min(118 * u, (top + area - y0) / Math.max(1, rest.length));
    rest.forEach(([k, t, v, s], i) => {
      const y = y0 + i * rh;
      g.fillStyle = k === 'cmp' ? cmpCol : acc; g.beginPath(); g.arc(R - 10 * u, y + rh * .42, 9 * u, 0, Math.PI * 2); g.fill();
      K.text(g, t, R - 34 * u, y + rh * .5, (W - 2 * P) * .5, `500 ${30 * u}px ${K.FB}`, L.mut);
      K.fit(g, v, P, y + rh * .52, (W - 2 * P) * .44, 44 * u, 700, K.FD, L.ink, 'left', .5);
    });
  }

  if (heatOn) {
    // خريطة الساعات: الأيام × 24 ساعة، والأغمق أكثر دراسة
    const y0 = foot - heatH, lw = 120 * u, cell = (W - 2 * P - lw) / 24, chh = 30 * u, mx = Math.max(1, ...N.heat.flat());
    K.text(g, 'خريطة الساعات', R, y0 + 30 * u, 0, `700 ${32 * u}px ${K.FD}`, L.ink);
    const order = [5, 6, 0, 1, 2, 3, 4]; // من الجمعة
    order.forEach((wd, r) => {
      const y = y0 + 60 * u + r * (chh + 4 * u);
      K.text(g, WDS[wd], R, y + chh * .78, lw - 10 * u, `500 ${22 * u}px ${K.FB}`, L.mut);
      for (let h = 0; h < 24; h++) {
        const v = N.heat[wd][h] / mx, x = R - lw - (h + 1) * cell;
        g.fillStyle = v ? acc : L.line; g.globalAlpha = v ? .18 + .82 * v : 1;
        K.rr(g, x + 1.5 * u, y, cell - 3 * u, chh, 5 * u); g.fill(); g.globalAlpha = 1;
      }
    });
    [0, 6, 12, 18].forEach(h => K.text(g, `${h % 12 || 12}${h < 12 ? 'ص' : 'م'}`, R - lw - h * cell, y0 + 60 * u + 7 * (chh + 4 * u) + 26 * u, 0, `500 ${20 * u}px ${K.FB}`, L.mut));
  }
  K.text(g, `${S.me?.name || ''} · صُمم في تطبيق مدار`, W / 2, H - P + 10 * u, W - 2 * P, `500 ${24 * u}px ${K.FB}`, L.mut, 'center');
  return cv;
}

/** نافذة التقرير: معاينة، القالب، الثيم، الأرقام، ومشاركة أو حفظ */
export async function openReport() {
  const N = await weekNumbers();
  const p = prefs(), o = { tpl: TPL.some(t => t[0] === p.tpl) ? p.tpl : 'orbit', size: SIZE[p.size] ? p.size : 'story', look: LOOKS.some(l => l.id === p.look) ? p.look : (S.priv?.settings?.look || 'darkcard'),
    stats: Array.isArray(p.stats) && p.stats.length ? p.stats.filter(k => STATS.some(s => s[0] === k)) : ['hours', 'top', 'long', 'streak', 'cmp', 'heat'], title: p.title || 'أسبوعي في مدار' };
  let allLooks = false;
  const d = sheet('تقرير الأسبوع', html`<div class="mk-poster">
    <div class="mk-prev"><canvas id="rp" role="img" aria-label="معاينة تقرير الأسبوع"></canvas></div>
    <div class="mk-share"><button class="btn pri" id="sh">${icon('share', 'sm')}مشاركة</button><button class="btn" id="dl">${icon('download', 'sm')}حفظ الصورة</button></div>
    <section class="mk-sec"><div class="mk-grid">
      <label class="mk-f"><span>القالب</span><select data-sel="tpl">${TPL.map(([v, t]) => html`<option value="${v}" ${v === o.tpl ? 'selected' : ''}>${t}</option>`)}</select></label>
      <label class="mk-f"><span>المقاس</span><select data-sel="size">${Object.entries(SIZE).map(([v, t]) => html`<option value="${v}" ${v === o.size ? 'selected' : ''}>${t[2]}</option>`)}</select></label>
      <label class="mk-f" style="grid-column:1/-1"><span>العنوان</span><input id="ttl" maxlength="40" value="${o.title}"></label></div></section>
    <section class="mk-sec"><div class="mk-h"><h3>الأرقام</h3></div><div class="chips">${STATS.map(([k, t]) => html`<button class="chip" data-st="${k}" aria-pressed="${o.stats.includes(k)}">${t}</button>`)}</div></section>
    <section class="mk-sec"><div class="mk-h"><h3>الألوان</h3><button class="mk-more" id="lka">الكل (${LOOKS.length})</button></div><div class="mk-looks" id="lk"></div></section></div>`, { wide: true });
  d.classList.add('mk-pd');
  const save = () => keep(o);
  let raf = 0;
  const paint = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(() => drawReport($('#rp', d), N, o)); };
  const lk = () => {
    const cur = LOOKS.find(l => l.id === o.look), list = allLooks ? LOOKS : [...LOOKS.slice(0, 3).filter(l => l.id !== o.look), cur].filter(Boolean).slice(-3);
    put($('#lk', d), html`${list.map(l => { const c = lookColors(l.id); return html`<button data-o="${l.id}" aria-pressed="${o.look === l.id}" style="--a:${c.bg};--b:${solid(c.acc)};--k:${c.card}"><i></i><span>${l.name}</span></button>`; })}`);
    $$('[data-o]', d).forEach(b => { b.onclick = () => { o.look = b.dataset.o; save(); lk(); paint(); }; });
  };
  $('#lka', d).onclick = e => { allLooks = !allLooks; put(e.currentTarget, allLooks ? 'عرض أقل' : `الكل (${LOOKS.length})`); lk(); };
  $$('[data-sel]', d).forEach(e => { e.onchange = () => { o[e.dataset.sel] = e.value; save(); paint(); }; });
  $$('[data-st]', d).forEach(b => { b.onclick = () => {
    const k = b.dataset.st, on = !o.stats.includes(k);
    if (!on && o.stats.length === 1) return toast('اترك رقماً واحداً على الأقل.', true);
    o.stats = on ? STATS.map(s => s[0]).filter(x => x === k || o.stats.includes(x)) : o.stats.filter(x => x !== k);
    b.setAttribute('aria-pressed', on); save(); paint();
  }; });
  $('#ttl', d).oninput = e => { o.title = e.target.value.trim() || 'أسبوعي في مدار'; paint(); };
  $('#ttl', d).onchange = save;
  const out = async (btn, saveOnly) => {
    btn.disabled = true;
    try {
      await K.fonts();
      const cv = drawReport(document.createElement('canvas'), N, o), b = await new Promise(r => cv.toBlob(r, 'image/png'));
      await K.shareImage(`تقرير الأسبوع ${N.from.replaceAll('/', '-')}.png`, b, saveOnly);
    } catch (e) { console.warn(e); toast('تعذر تجهيز الصورة.', true); } finally { btn.disabled = false; }
  };
  $('#sh', d).onclick = e => out(e.currentTarget, false);
  $('#dl', d).onclick = e => out(e.currentTarget, true);
  lk(); paint(); K.fonts().then(paint);
  return d;
}
