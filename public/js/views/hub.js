// واجهة قسم من أقسام الشريط السفلي: التعلم، المنافسة، كوكبك. كل قسم يعرض أقسامه الفرعية
import { S } from '../store.js';
import { today } from '../ops.js';
import { RANK_DAY_CAP } from '../econ.js';
import { db, collection, query, where, orderBy, limit, getDocs } from '../fb.js';
import { html, put, head, icon, hm } from '../ui.js';
import { avatar, name } from '../parts.js';
import { featureOn, featureSoon, SOON } from '../features.js';
import { helpBtn } from '../help.js';
import { HUBS } from '../hubs.js';

const SUB = { learn: 'مصادر دراستك في مكان واحد.', compete: 'نافس بساعات دراستك الموثقة.', world: 'ما تبنيه بدراستك: مزرعتك وكوكبك ومتجرك ومجتمعك.' };

export default async function (root, _a, { alive }) {
  const k = location.hash.replace(/^#\/?/, '').split('/')[0], [title, help, all] = HUBS[k] || HUBS.learn, n = Object.keys(HUBS).indexOf(k) + 1;
  const items = all.filter(i => featureOn(i[0]));
  put(root, html`${head(title, SUB[k], helpBtn(help))}<div class="stack lg">${k === 'compete' && featureOn('top') ? html`<section class="card stack" id="pod"><div class="sk"></div></section>` : ''}
    <div class="tiles hubt c${n}">${items.map(([h, i, l, m]) => html`<a class="tile" href="#/${h}">${icon(i)}<span><b>${l}</b><small>${featureSoon(h) ? SOON : m}</small></span></a>`)}</div></div>`);
  if (k !== 'compete' || !featureOn('top')) return;
  // متصدرو اليوم بلمحة، والترتيب الكامل في «المتصدرين»
  const d = today(), s = await getDocs(query(collection(db, 'profiles'), where('dayNum', '==', d), orderBy('daySec', 'desc'), limit(3))).catch(() => null);
  if (!alive()) return;
  const top = s?.docs.map(x => ({ id: x.id, ...x.data() })).filter(p => p.daySec > 0) || [], box = root.querySelector('#pod');
  put(box, html`<div class="row sb"><h2>متصدرو اليوم</h2><a class="btn s" href="#/top">الترتيب كاملاً</a></div>
    ${top.length ? html`<ol class="hub-pod">${top.map((p, i) => html`<li><a href="${p.id === S.uid ? '#/me' : `#/u/${p.id}`}"><span class="n k">${i + 1}</span>${avatar(p, '', p.id)}<span class="grow">${name(p)}</span><b class="n">${hm(Math.min(p.daySec, RANK_DAY_CAP))}</b></a></li>`)}</ol>`
    : html`<p class="mut">لم يدرس أحد اليوم بعد. ابدأ جلسة لتكون الأول.</p>`}`);
}
