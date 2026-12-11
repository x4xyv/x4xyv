import { S, on, owns, setting, saveSetting } from '../store.js';
import { R, buy } from '../ops.js';
import { SHOP, CATS, COLOR_BONUS } from '../econ.js';
import { db, collection, onSnapshot, updateDoc } from '../fb.js';
import { $$, html, put, raw, head, num, busy, ask, stars, dateStr, icon, toast } from '../ui.js';
import { playAmbient, stopAmbient, ambientNow } from '../ambient.js';

const SND = { rain: 'snd_rain', waves: 'snd_waves', fire: 'snd_fire' };
// قوس المدار المفتوح، بالألوان التي يمررها كل تصميم
const arc = (c1, c2) => raw(`<svg viewBox="-50 -50 100 100" aria-hidden="true"><path d="M -37.5 18 A 41.5 41.5 0 1 1 18 37.5" fill="none" stroke="${c1}" stroke-width="6" stroke-linecap="round"/><circle cx="18" cy="37.5" r="7" fill="${c2}"/></svg>`);

export default async function (root, [cat = 'tool'], { off }) {
  if (cat !== 'mine' && !CATS[cat]) cat = 'tool';
  let over = {};
  off(() => { if (!S.live) stopAmbient(); });
  const using = i => (i.cat === 'theme' ? setting('skin') === i.id : i.cat === 'color' ? S.me.color === i.id : i.cat === 'sticker' ? S.me.sticker === i.id : i.cat === 'shape' ? setting('shape') === i.id : false);
  const priced = i => ({ ...i, price: over[i.id]?.price ?? i.price });
  const shown = i => owns(i.id) || over[i.id]?.active !== false;

  const view = i => {
    switch (i.cat) {
      case 'theme': return html`<div class="sv" style="background:${i.v[1]};color:${i.v[0]}"><span class="sv-time n">25:00</span></div>`;
      case 'color': return html`<div class="sv"><span class="nm clr" style="--nc:${raw(i.v)}">${S.me.name}</span></div>`;
      case 'sticker': return html`<div class="sv"><span class="sv-emo">${i.v}</span></div>`;
      case 'shape': return html`<div class="sv sv-shape" style="background:${i.v[0]};color:${i.v[2]}">${arc(i.v[1], i.v[1])}<b>إنجازاتي</b></div>`;
      case 'perk': return html`<div class="sv sv-gold"><span class="gp-tk">${icon('star')}<b>منشور ذهبي</b></span></div>`;
    }
    if (i.kind === 'sound') {
      const on2 = ambientNow() === i.id;
      return html`<div class="sv sv-snd s-${i.v}"><span class="eq ${on2 ? 'on' : ''}" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></span><button class="btn s" data-pv="${i.v}" aria-pressed="${on2}">${icon(on2 ? 'stop' : 'play', 'sm')}${on2 ? 'إيقاف' : 'استمع'}</button></div>`;
    }
    if (i.kind === 'board') return html`<div class="sv sv-bd ${i.id}">${i.v.map(x => html`<span>${x}</span>`)}</div>`;
    return html`<div class="sv"><span class="sv-big">${i.v}</span></div>`;
  };
  const action = i => {
    if (!owns(i.id)) return html`<button class="btn s pri" data-b="${i.id}" ${S.me.stars < i.price ? 'disabled' : ''}>${icon('star', 'sm')}${num(i.price)}</button>`;
    if (i.cat === 'perk') return html`<span class="tag gold">لديك قسيمة جاهزة</span>`;
    if (i.kind === 'sound') return html`<span class="tag k">مملوك، تختاره أثناء الجلسة</span>`;
    if (i.kind === 'board') return html`<span class="tag k">مملوك، تجده في لوحة الرسم</span>`;
    if (i.cat === 'tool') return html`<span class="tag k">مملوك</span>`;
    return html`<button class="btn s ${using(i) ? '' : 'pri'}" data-u="${i.id}">${using(i) ? 'إلغاء التفعيل' : 'تفعيل'}</button>`;
  };
  const card = i => html`<article class="sitem ${owns(i.id) ? 'own' : ''} ${i.cat === 'perk' ? 'perk' : ''}">${view(i)}
    <div class="si-b"><b>${i.name}</b>${i.cat === 'color' ? html`<small>+${COLOR_BONUS[i.id]} نجمة على أول جلسة يومية</small>` : i.desc ? html`<small>${i.desc}</small>` : ''}</div>
    <div class="si-f">${action(i)}</div></article>`;

  const draw = () => {
    const items = SHOP.filter(i => i.cat === cat && shown(i)).map(priced);
    const mine = [...S.inv].sort((a, b) => (b[1].at?.toMillis?.() || 0) - (a[1].at?.toMillis?.() || 0));
    put(root, html`${head('المتجر', 'كل ما هنا يعمل داخل مدار، وتشتريه بالنجوم التي تجمعها من الدراسة.')}
      <section class="shop-hero">${arc('var(--acc)', 'var(--acc)')}<div><small>رصيدك</small><b class="n">${num(S.me.stars)}</b><span>نجمة</span></div><p>تكسب النجوم من جلسات الدراسة، والإنجازات، والمزرعة.</p></section>
      <nav class="seg shop-seg" aria-label="أقسام المتجر">${Object.entries({ ...CATS, mine: ['مشترياتي', 'bag'] }).map(([k, [t, ic]]) => html`<a href="#/shop/${k}" ${k === cat ? 'aria-current="page"' : ''}>${icon(ic, 'sm')}${t}</a>`)}</nav>
      ${cat === 'mine' ? html`<div class="card">${mine.map(([id, x]) => html`<div class="li"><span class="grow">${SHOP.find(i => i.id === id)?.name || id}<small>${dateStr(x.at)}</small></span><b class="n">${num(x.price)}</b></div>`)}${mine.length ? '' : html`<div class="empty">${icon('bag')}<p>لم تشترِ شيئاً بعد.</p><a class="btn s" href="#/shop/tool">تصفح أدوات الدراسة</a></div>`}</div>`
        : html`${cat === 'perk' ? html`<p class="note">القسيمة تُستخدم من المجتمع عند نشر منشور، وتُسحب من مشترياتك بعد استخدامها.</p>` : ''}
          <div class="shop-grid">${items.map(card)}</div>${items.length ? '' : html`<div class="empty"><p>لا عناصر معروضة في هذا القسم الآن.</p></div>`}
          ${cat === 'theme' ? html`<p class="mut sm" style="margin-top:14px">ألوان المؤقت تظهر أثناء الجلسة في الوضع الداكن. ثيمات التطبيق الأربعة عشر مجانية في <a href="#/themes">الثيمات</a>.</p>` : ''}`}`);
    const F = id => items.find(i => i.id === id);
    $$('[data-b]', root).forEach(b => {
      b.onclick = async () => {
        const i = F(b.dataset.b);
        if (await ask(`شراء ${i.name}؟`, `السعر ${stars(i.price)}، ويبقى لك ${num(S.me.stars - i.price)}.`, 'شراء'))
          busy(b, () => buy(S.uid, i.id), i.cat === 'perk' ? 'تم الشراء. استخدمها عند نشر منشور في المجتمع.' : i.kind === 'sound' ? 'تم الشراء. اختره من زر «صوت التركيز» أثناء الجلسة.' : i.kind === 'board' ? 'تم الشراء. تجده في لوحة الرسم.' : i.cat === 'tool' ? 'تم الشراء.' : 'تم الشراء. تستطيع تفعيله الآن.');
      };
    });
    $$('[data-u]', root).forEach(b => { b.onclick = () => { const i = F(b.dataset.u), off2 = using(i); busy(b, () => (i.cat === 'theme' ? saveSetting({ skin: off2 ? '' : i.id }) : i.cat === 'shape' ? saveSetting({ shape: off2 ? '' : i.id }) : updateDoc(R.profile(S.uid), i.cat === 'color' ? { color: off2 ? 'default' : i.id } : { sticker: off2 ? '' : i.id }))); }; });
    $$('[data-pv]', root).forEach(b => {
      b.onclick = () => {
        const id = SND[b.dataset.pv];
        if (ambientNow() === id) stopAmbient();
        else if (S.live && ambientNow()) { toast('صوت التركيز يعمل في جلستك الآن. أوقفه من الجلسة أولاً.', true); return; }
        else if (!playAmbient(id, { preview: true })) { toast('تعذر تشغيل الصوت على هذا الجهاز.', true); return; }
        draw();
        if (ambientNow() === id) setTimeout(() => { if (!ambientNow()) draw(); }, 9300);
      };
    });
  };
  draw();
  off(onSnapshot(collection(db, 'catalog'), s => { over = Object.fromEntries(s.docs.map(d => [d.id, d.data()])); draw(); }));
  off(on('me inv priv', draw));
}
