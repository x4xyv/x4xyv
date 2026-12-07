import { friendsOk, other } from '../store.js';
import { sessionState } from '../ops.js';
import { db, collection, query, where, orderBy, limit, onSnapshot } from '../fb.js';
import { $, $$, html, put, head, empty, hm } from '../ui.js';
import { avatar } from '../parts.js';

export default async function (root, _a, { off }) {
  let all = [], f = 'all', subj = '';
  put(root, html`${head('يدرسون الآن', 'طلاب فتحوا جلسة ولم ينهوها بعد.')}<div id="c"></div>`);
  const draw = () => {
    const fr = new Set(friendsOk().map(other));
    const ok = all.map(l => ({ l, st: sessionState(l) })).filter(x => !x.st.done && !x.st.expired);
    const subs = [...new Set(ok.map(x => x.l.subject))];
    const v = ok.filter(x => (f === 'all' || fr.has(x.l.uid)) && (!subj || x.l.subject === subj));
    put($('#c', root), html`<div class="seg"><button data-f="all" aria-selected="${f === 'all'}">الكل (${ok.length})</button><button data-f="fr" aria-selected="${f === 'fr'}">الأصدقاء</button></div>
      ${subs.length > 1 ? html`<div class="chips" style="margin-bottom:16px"><button class="chip" data-s="" aria-pressed="${!subj}">كل المواد</button>${subs.map(s => html`<button class="chip" data-s="${s}" aria-pressed="${s === subj}">${s}</button>`)}</div>` : ''}
      ${v.length ? html`<div class="card">${v.map(({ l, st }) => html`<a class="li" href="#/u/${l.uid}">${avatar(l)}<span class="grow"><b>${l.name}</b><small>${l.subject} · ${st.paused ? 'متوقف مؤقتاً' : st.phase === 'break' ? 'في استراحة' : 'يدرس'}</small></span><b class="n">${hm(st.focus)}</b></a>`)}</div>`
        : empty('users', f === 'fr' ? 'لا أحد من أصدقائك يدرس الآن' : 'كن أول من يدرس الآن', 'ابدأ جلسة ليظهر اسمك هنا.', html`<a class="btn pri" href="#/timer">ابدأ جلسة</a>`)}`);
    $$('[data-f]', root).forEach(b => { b.onclick = () => { f = b.dataset.f; draw(); }; });
    $$('[data-s]', root).forEach(b => { b.onclick = () => { subj = b.dataset.s; draw(); }; });
  };
  off(onSnapshot(query(collection(db, 'live'), where('pub', '==', true), orderBy('startedAt', 'desc'), limit(100)), s => { all = s.docs.map(d => d.data({ serverTimestamps: 'estimate' })); draw(); }));
}
