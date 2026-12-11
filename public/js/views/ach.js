import { S, on, owns, setting, saveSetting } from '../store.js';
import { R, claimAch } from '../ops.js';
import { ACH, ACH_GROUPS, TIERS, SHOP, levelOf } from '../econ.js';
import { onSnapshot } from '../fb.js';
import { $, $$, html, raw, put, head, icon, hm, num, busy, stars, sheet, toast, download, dateStr } from '../ui.js';
import { avatar, name } from '../parts.js';
import { badgeSvg, badgeUrl } from '../badges.js';
import { shareFile } from '../pdf.js';

// تصميم البطاقة: [الخلفية، لون المدار، لون النص]. الافتراضي «مدار»، والبقية من المتجر
export const BASE = { id: '', name: 'مدار', v: ['#202833', '#3DFF8B', '#F2F5F8'] };
export const designs = () => [BASE, ...SHOP.filter(i => i.cat === 'shape')];
const current = () => designs().find(s => s.id === setting('shape') && (!s.id || owns(s.id))) || BASE;
const TOTAL = Object.keys(ACH).length;
const progress = (p, a) => Math.min(1, (p[a.f] || 0) / a.n);
const left = (p, a) => { const v = Math.max(0, a.n - (p[a.f] || 0)); return a.f === 'totalSec' ? `بقي ${hm(v)}` : `بقي ${num(v)}`; };

export default async function (root, _a, { off }) {
  let got = new Map(), ready = false;
  const draw = () => {
    if (!ready) return;
    const p = S.me, cur = current(), n = got.size, lv = levelOf(p.totalSec);
    const claimable = Object.entries(ACH).filter(([k, a]) => !got.has(k) && (p[a.f] || 0) >= a.n);
    const ring = 2 * Math.PI * 44, pct = n / TOTAL;
    put(root, html`${head('الإنجازات', 'أوسمتك في مدار. كل وسام تستلمه يضيف نجوماً إلى رصيدك.')}
      <div class="stack lg">
      <section class="ach-hero" style="--a:${cur.v[0]};--b:${cur.v[1]};--c:${cur.v[2]}">
        <div class="ah-top">${avatar(p, 'lg')}<div class="grow"><h2>${name(p)}</h2><small>المستوى ${lv.n}: ${lv.name}</small></div>
          <div class="ah-ring" aria-label="${n} من ${TOTAL}"><svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="44" class="t"/><circle cx="50" cy="50" r="44" class="v" stroke-dasharray="${ring.toFixed(1)}" stroke-dashoffset="${(ring * (1 - pct)).toFixed(1)}" transform="rotate(-90 50 50)"/></svg><b class="n">${n}<small>من ${TOTAL}</small></b></div></div>
        <div class="ah-stats"><div><b class="n">${hm(p.totalSec)}</b><span>مجموع الدراسة</span></div><div><b class="n">${num(p.bestStreak || 0)}</b><span>أطول سلسلة</span></div><div><b class="n">${num(p.sessions || 0)}</b><span>جلسات</span></div><div><b class="n">${num(p.exams || 0)}</b><span>اختبارات</span></div></div>
        <div class="row"><button class="btn ah-share" id="sh">${icon('share', 'sm')}مشاركة إنجازاتي صورة</button>${claimable.length ? html`<span class="ah-new">${claimable.length} جاهزة للاستلام</span>` : ''}</div>
      </section>
      <section class="stack"><h2 class="sm-h">تصميم البطاقة</h2><div class="chips dsg">${designs().map(s => html`<button class="chip" data-s="${s.id}" aria-pressed="${s === cur ? 'true' : 'false'}"><i class="dsw" style="--a:${s.v[0]};--b:${s.v[1]}"></i>${s.name}${s.id && !owns(s.id) ? html` <small class="n">${s.price}★</small>` : ''}</button>`)}</div></section>
      ${ACH_GROUPS.map(([g, t, ic]) => {
        const list = Object.entries(ACH).filter(([, a]) => a.g === g), mine = list.filter(([k]) => got.has(k)).length;
        return html`<section class="stack"><div class="row sb"><h2 class="row nw">${icon(ic, 'sm')}${t}</h2><small class="mut n">${mine}/${list.length}</small></div>
          <div class="bdg-grid">${list.map(([k, a]) => {
            const has = got.has(k), ok = !has && (p[a.f] || 0) >= a.n, st = has ? 'got' : ok ? 'ready' : 'lock';
            return html`<button class="bdg ${st}" data-k="${k}" aria-label="${a.name}: ${has ? 'مستلم' : ok ? 'جاهز للاستلام' : a.desc}">
              <span class="bdg-pic">${raw(badgeSvg(a, 84))}${st === 'lock' ? html`<i class="bdg-lock">${icon('lock', 'sm')}</i>` : ''}</span>
              <b>${a.name}</b>
              ${has ? html`<small class="ok">${TIERS[a.t]} · مستلم</small>` : ok ? html`<span class="bdg-claim">استلم +${a.s}★</span>` : html`<small>${a.desc}</small><span class="bdg-bar"><i style="width:${(progress(p, a) * 100).toFixed(1)}%"></i></span>`}
            </button>`;
          })}</div></section>`;
      })}
      </div>`);
    $$('[data-s]', root).forEach(b => { b.onclick = () => (!b.dataset.s || owns(b.dataset.s) ? saveSetting({ shape: b.dataset.s }) : (location.hash = '#/shop/shape')); });
    $$('[data-k]', root).forEach(b => { b.onclick = () => detail(b.dataset.k); });
    $('#sh', root).onclick = e => busy(e.currentTarget, async () => {
      const img = await shareImage(p, got, cur), file = `إنجازاتي في مدار.png`;
      if (!await shareFile(file, img, `${n} من ${TOTAL} إنجازاً في مدار للدراسة`)) { download(file, img); toast('جهازك لا يشارك الصور من هنا، فحفظناها لك.'); }
    });
  };
  function detail(k) {
    const a = ACH[k], p = S.me, has = got.has(k), ok = !has && (p[a.f] || 0) >= a.n;
    const d = sheet(a.name, html`<div class="bdg-detail"><span class="bdg-pic ${has || ok ? '' : 'lock'}">${raw(badgeSvg(a, 150))}</span>
      <p class="lead">${a.desc}</p><div class="row" style="justify-content:center"><span class="tag">${TIERS[a.t]}</span><span class="tag g">+${a.s}★</span></div>
      ${has ? html`<p class="ok">استلمته ${dateStr(got.get(k))}.</p>` : ok ? html`<button class="btn pri block" id="cl">استلم ${stars(a.s)}</button>` : html`<span class="bdg-bar lg"><i style="width:${(progress(p, a) * 100).toFixed(1)}%"></i></span><p class="mut">${left(p, a)}</p>`}</div>`);
    $('#cl', d)?.addEventListener('click', e => busy(e.currentTarget, () => claimAch(S.uid, k), `أُضيفت ${stars(a.s)}.`).then(r => { if (r) d.close(); }));
  }
  off(onSnapshot(R.subs(S.uid, 'ach'), s => { got = new Map(s.docs.filter(x => ACH[x.id]).map(x => [x.id, x.data({ serverTimestamps: 'estimate' }).at])); ready = true; draw(); }));
  off(on('me priv inv', draw));
}

// ---- صورة المشاركة: بطاقة 1080×1350 بهوية مدار ----
const img = src => new Promise((res, rej) => { const i = new Image(), t = setTimeout(() => rej(new Error('slow')), 5000); i.onload = () => { clearTimeout(t); res(i); }; i.onerror = e => { clearTimeout(t); rej(e); }; i.src = src; });
const light = hex => { const n = parseInt(hex.slice(1), 16); return ((n >> 16) * 299 + ((n >> 8) & 255) * 587 + (n & 255) * 114) / 1000 > 150; };

export async function shareImage(p, got, cur = BASE) {
  const W = 1080, H = 1350, [bg, acc, ink] = cur.v, c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d'), F = (w, s, f = 'IBM Plex Sans Arabic') => `${w} ${s}px "${f}", system-ui, sans-serif`;
  await Promise.all([F(700, 64, 'Alexandria'), F(500, 30, 'Alexandria'), F(400, 28)].map(f => document.fonts?.load(f, 'مدار').catch(() => null)));
  g.fillStyle = bg; g.fillRect(0, 0, W, H);
  // المدار المفتوح خلف البطاقة
  g.strokeStyle = acc; g.globalAlpha = .14; g.lineWidth = 34; g.lineCap = 'round';
  g.beginPath(); g.arc(W * .82, 250, 420, Math.PI * .62, Math.PI * 2.28); g.stroke();
  g.globalAlpha = 1; g.fillStyle = acc; const ma = Math.PI * 2.28; g.beginPath(); g.arc(W * .82 + 420 * Math.cos(ma), 250 + 420 * Math.sin(ma), 22, 0, 7); g.fill();
  const logo = await img(light(bg) ? '/icons/brand-h-color.svg' : '/icons/brand-h-reversed.svg').catch(() => null);
  if (logo) g.drawImage(logo, W - 80 - 276, 72, 276, 120);
  g.direction = 'rtl'; g.textAlign = 'right'; g.fillStyle = ink;
  g.font = F(700, 64, 'Alexandria'); g.fillText('إنجازاتي في مدار', W - 80, 300);
  g.font = F(500, 34, 'Alexandria'); g.globalAlpha = .85; g.fillText(`${p.name || ''}  ·  المستوى ${levelOf(p.totalSec).n}`, W - 80, 360); g.globalAlpha = 1;
  // الأرقام
  const stats = [[hm(p.totalSec), 'مجموع الدراسة'], [num(p.bestStreak || 0), 'أطول سلسلة'], [num(p.sessions || 0), 'جلسات'], [`${got.size}/${TOTAL}`, 'إنجازات']];
  const bw = (W - 160 - 3 * 20) / 4;
  stats.forEach(([v, l], i) => {
    const x = W - 80 - (i + 1) * bw - i * 20;
    g.fillStyle = ink; g.globalAlpha = .08; g.beginPath(); g.roundRect ? g.roundRect(x, 410, bw, 150, 28) : g.rect(x, 410, bw, 150); g.fill(); g.globalAlpha = 1;
    g.textAlign = 'center'; g.fillStyle = ink; g.font = F(700, 44, 'Alexandria'); g.fillText(v, x + bw / 2, 485);
    g.font = F(400, 24); g.globalAlpha = .75; g.fillText(l, x + bw / 2, 528); g.globalAlpha = 1;
  });
  // الأوسمة المستلمة، الأعلى درجة أولاً
  const mine = Object.entries(ACH).filter(([k]) => got.has(k)).sort((a, b) => b[1].t - a[1].t).slice(0, 12);
  g.textAlign = 'right'; g.font = F(500, 32, 'Alexandria'); g.fillStyle = ink; g.fillText(mine.length ? 'أوسمتي' : 'أول وسام في الطريق', W - 80, 640);
  if (mine.length) {
    const cols = 4, cw = (W - 160) / cols;
    const pics = await Promise.all(mine.map(([, a]) => img(badgeUrl(a, 180)).catch(() => null)));
    mine.forEach(([, a], i) => {
      const col = i % cols, row = Math.floor(i / cols), cx = W - 80 - cw * col - cw / 2, y = 680 + row * 205;
      if (pics[i]) g.drawImage(pics[i], cx - 70, y, 140, 140);
      g.textAlign = 'center'; g.font = F(500, 22); g.fillStyle = ink; g.globalAlpha = .9; g.fillText(a.name, cx, y + 170, cw - 16); g.globalAlpha = 1;
    });
  } else {
    g.font = F(400, 30); g.globalAlpha = .8; g.fillText('أدرس في مدار، وأجمع الأوسمة واحداً بعد آخر.', W - 80, 700); g.globalAlpha = 1;
  }
  // التذييل
  g.fillStyle = acc; g.fillRect(0, H - 120, W, 6);
  g.fillStyle = ink; g.font = F(400, 26); g.textAlign = 'right'; g.globalAlpha = .8; g.fillText('مدار للدراسة', W - 80, H - 55);
  g.textAlign = 'left'; g.fillText(dateStr(Date.now()), 80, H - 55); g.globalAlpha = 1;
  return new Promise(r => c.toBlob(r, 'image/png'));
}
