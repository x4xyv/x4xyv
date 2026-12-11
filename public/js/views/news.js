import { S } from '../store.js';
import { R } from '../ops.js';
import { APP } from '../config.js';
import { db, collection, query, orderBy, limit, onSnapshot, updateDoc, writeBatch } from '../fb.js';
import { $, $$, html, put, head, empty, icon, ago, busy, dateStr, timeStr } from '../ui.js';

// مصدر الإشعار كما يظهر للطالب
const SRC = { info: ['الإدارة', 'bell'], warn: ['تنبيه من الإدارة', 'shield'], star: ['النجوم', 'star'], support: ['الدعم', 'help'], prize: ['الجوائز', 'gift'], result: ['النتائج', 'trophy'], duel: ['التحديات', 'swords'] };

export default async function (root, [tab = 'all'], { off, go }) {
  put(root, html`${head('التبليغات', '', html`<a class="btn" href="https://t.me/${APP.channel}" target="_blank" rel="noopener">${icon('tg', 'sm')}القناة</a>`)}<div class="seg"><a href="#/news" ${tab === 'all' ? 'aria-current' : ''}>العامة</a><a href="#/news/inbox" ${tab === 'inbox' ? 'aria-current' : ''}>الخاصة بك</a></div><div id="c"><div class="sk"></div></div>`);
  const c = $('#c', root);
  if (tab !== 'inbox') {
    off(onSnapshot(query(collection(db, 'announcements'), orderBy('at', 'desc'), limit(50)), s => {
      const v = s.docs.map(d => d.data({ serverTimestamps: 'estimate' })).sort((a, b) => b.pinned - a.pinned);
      localStorage.setItem('newsSeen', String(Date.now()));
      put(c, v.length ? html`<div class="stack">${v.map(x => html`<article class="card"><div class="row sb"><h2>${x.title}</h2><span class="row">${x.pinned ? html`<span class="tag g">مثبت</span>` : ''}<span class="tag">${x.kind}</span></span></div><p style="white-space:pre-wrap;margin-block:8px">${x.body}</p><small class="mut">${x.by}، ${ago(x.at)}</small></article>`)}</div>` : empty('bell', 'لا تبليغات بعد', 'تظهر هنا إعلانات الإدارة ونتائج الفعاليات.'));
    }));
    return;
  }
  off(onSnapshot(query(R.subs(S.uid, 'inbox'), orderBy('at', 'desc'), limit(100)), s => {
    const un = s.docs.filter(d => !d.data().read);
    put(c, s.size ? html`<div class="stack">${un.length ? html`<div class="row end"><button class="btn s" id="ra">تعليم الكل كمقروء</button></div>` : ''}<div class="card">${s.docs.map(d => { const x = d.data(), [src, ic] = SRC[x.type] || SRC.info; return html`<button class="li nt ${x.read ? '' : 'unread'}" data-i="${d.id}">${icon(ic, x.read ? 'mut' : 'gold')}<span class="grow"><b>${x.title}</b><small class="nb">${x.body}</small><small>${src} · ${dateStr(x.at)} ${timeStr(x.at)}${x.url?.startsWith('#/') ? ' · اضغط للفتح' : ''}</small></span>${x.read ? html`<small>${ago(x.at)}</small>` : html`<span class="dot" aria-label="غير مقروء"></span>`}</button>`; })}</div></div>` : empty('bell', 'صندوقك فارغ', 'تصلك هنا إعلانات الإدارة الخاصة بك، ونتائج تحدياتك وجوائزك، وردود الدعم.'));
    $('#ra', c)?.addEventListener('click', e => busy(e.target, () => { const b = writeBatch(db); un.forEach(d => b.update(d.ref, { read: true })); return b.commit(); }));
    $$('[data-i]', c).forEach(b => { b.onclick = () => { const d = s.docs.find(x => x.id === b.dataset.i); if (!d.data().read) updateDoc(d.ref, { read: true }); if (d.data().url?.startsWith('#/')) go(d.data().url); }; });
  }));
}
