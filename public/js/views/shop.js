import { S, on, owns, setting, saveSetting } from '../store.js';
import { R, buy } from '../ops.js';
import { SHOP, CATS, COLOR_BONUS } from '../econ.js';
import { db, collection, onSnapshot, updateDoc } from '../fb.js';
import { $$, html, put, raw, head, num, busy, ask, stars, dateStr } from '../ui.js';

export default async function (root, [cat = 'theme'], { off }) {
  let over = {};
  const draw = () => {
    const using = i => (i.cat === 'theme' ? setting('skin') === i.id : i.cat === 'color' ? S.me.color === i.id : i.cat === 'sticker' ? S.me.sticker === i.id : i.cat === 'shape' ? setting('shape') === i.id : false);
    const items = SHOP.filter(i => i.cat === cat && (owns(i.id) || over[i.id]?.active !== false)).map(i => ({ ...i, price: over[i.id]?.price ?? i.price }));
    const sw = i => (i.cat === 'theme' ? html`<div class="swatch" style="background:${i.v[1]};color:${i.v[0]}">25:00</div>` : i.cat === 'color' ? html`<div class="swatch" style="font-size:1.2rem;background:var(--s2)"><span class="nm clr" style="--nc:${raw(i.v)}">${S.me.name}</span></div>` : i.cat === 'shape' ? html`<div class="swatch" style="background:linear-gradient(150deg,${i.v.join(',')})"></div>` : html`<div class="swatch" style="background:var(--s2)">${i.v}</div>`);
    put(root, html`${head('المتجر', '', html`<span class="tag g n" style="font-size:1rem">رصيدك ${num(S.me.stars)}</span>`)}<div class="seg">${Object.entries({ ...CATS, mine: 'مشترياتي' }).map(([k, t]) => html`<a href="#/shop/${k}" ${k === cat ? 'aria-current' : ''}>${t}</a>`)}</div>
      ${cat === 'mine' ? html`<div class="card">${[...S.inv].map(([id, x]) => html`<div class="li"><span class="grow">${SHOP.find(i => i.id === id)?.name || id}<small>${dateStr(x.at)}</small></span><b class="n">${num(x.price)}</b></div>`)}${S.inv.size ? '' : html`<p class="mut">لم تشترِ شيئاً بعد.</p>`}</div>`
        : html`<div class="g3">${items.map(i => html`<div class="card item">${sw(i)}<div><b>${i.name}</b>${i.cat === 'color' ? html`<small class="mut" style="display:block">+${COLOR_BONUS[i.id]} على أول جلسة يومية</small>` : i.desc ? html`<small class="mut" style="display:block">${i.desc}</small>` : ''}</div>${owns(i.id) ? (i.cat === 'tool' ? html`<span class="tag k">مملوك</span>` : html`<button class="btn s ${using(i) ? '' : 'pri'}" data-u="${i.id}">${using(i) ? 'إلغاء التفعيل' : 'تفعيل'}</button>`) : html`<button class="btn s" data-b="${i.id}" ${S.me.stars < i.price ? 'disabled' : ''}>${stars(i.price)}</button>`}</div>`)}</div>`}
      ${cat === 'theme' ? html`<p class="mut sm" style="margin-top:14px">ثيمات المؤقت تظهر في الوضع الداكن.</p>` : ''}`);
    const F = id => items.find(i => i.id === id);
    $$('[data-b]', root).forEach(b => { b.onclick = async () => { const i = F(b.dataset.b); if (await ask(`شراء ${i.name}؟`, `السعر ${stars(i.price)}، ويبقى لك ${num(S.me.stars - i.price)}.`, 'شراء')) busy(b, () => buy(S.uid, i.id), 'تم الشراء. تستطيع تفعيله الآن.'); }; });
    $$('[data-u]', root).forEach(b => { b.onclick = () => { const i = F(b.dataset.u), off2 = using(i); busy(b, () => (i.cat === 'theme' ? saveSetting({ skin: off2 ? '' : i.id }) : i.cat === 'shape' ? saveSetting({ shape: off2 ? '' : i.id }) : updateDoc(R.profile(S.uid), i.cat === 'color' ? { color: off2 ? 'default' : i.id } : { sticker: off2 ? '' : i.id }))); }; });
  };
  draw();
  off(onSnapshot(collection(db, 'catalog'), s => { over = Object.fromEntries(s.docs.map(d => [d.id, d.data()])); draw(); }));
  off(on('me inv priv', draw));
}
