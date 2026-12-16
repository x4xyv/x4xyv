import { S, on, friendsOk, other, setting, saveSetting } from '../store.js';
import { sessionState, R } from '../ops.js';
import { db, doc, collection, query, where, orderBy, limit, onSnapshot, updateDoc } from '../fb.js';
import { $, $$, html, put, head, empty, hm, busy, icon, toast } from '../ui.js';
import { clap, clapped, canClap } from '../claps.js';
import { avatar } from '../parts.js';
import { profiles } from '../social.js';

export default async function (root, _a, ctx) {
  put(root, html`${head('يدرسون الآن', 'طلاب فتحوا جلسة ولم ينهوها بعد.')}<div id="c"></div>`);
  liveList($('#c', root), ctx);
}

/**
 * من يدرس الآن: من الجلسات الجارية نفسها، لا من زر يضغطه الطالب. الجلسة المنتهية أو المنتهية صلاحيتها لا تظهر،
 * ومن أخفى نفسه تبقى جلسته محسوبة كاملة.
 */
export function liveList(c, { off, alive }) {
  let all = [], f = 'all', subj = '', ps = new Map();
  const draw = () => {
    if (!alive()) return;
    const fr = new Set(friendsOk().map(other));
    const ok = all.map(l => ({ l, st: sessionState(l) })).filter(x => !x.st.done && !x.st.expired && !S.blocks.has(x.l.uid));
    const subs = [...new Set(ok.map(x => x.l.subject))];
    const v = ok.filter(x => (f === 'all' || fr.has(x.l.uid)) && (!subj || x.l.subject === subj));
    const mine = S.live && !sessionState(S.live).done;
    put(c, html`${mine ? html`<div class="note row sb lv-me"><span class="grow">${S.live.pub ? 'تظهر الآن في القائمة.' : 'أنت مخفي من القائمة، وجلستك تُحسب كاملة كالمعتاد.'}</span><button class="btn s" id="vis">${S.live.pub ? 'إخفائي' : 'إظهاري'}</button></div>` : ''}
      <div class="seg"><button data-f="all" aria-selected="${f === 'all'}">الكل (${ok.length})</button><button data-f="fr" aria-selected="${f === 'fr'}">الأصدقاء</button></div>
      ${subs.length > 1 ? html`<div class="chips" style="margin-bottom:16px"><button class="chip" data-s="" aria-pressed="${!subj}">كل المواد</button>${subs.map(s => html`<button class="chip" data-s="${s}" aria-pressed="${s === subj}">${s}</button>`)}</div>` : ''}
      ${v.length ? html`<div class="card">${v.map(({ l, st }) => html`<div class="lv-row"><a class="li" href="${l.uid === S.uid ? '#/me' : `#/u/${l.uid}`}"><span class="avw">${avatar({ ...l, ...(ps.get(l.uid) || {}) }, '', l.uid)}<span class="on-dot"></span></span><span class="grow"><b>${l.name}</b><small>${[ps.get(l.uid)?.grade, l.subject, st.paused ? 'متوقف مؤقتاً' : st.phase === 'break' ? 'في استراحة' : l.focus === 'deep' ? 'تركيز عميق' : 'يدرس'].filter(Boolean).join(' · ')}</small></span><b class="n">${hm(st.focus)}</b></a>${canClap(l) ? html`<button class="lv-clap" data-cl="${l.sid}" aria-pressed="${clapped(l.sid)}" aria-label="${clapped(l.sid) ? 'شجّعته' : `شجّع ${l.name}`}" title="${clapped(l.sid) ? 'شجّعته' : 'شجّعه'}">${icon('heart', 'sm')}</button>` : ''}</div>`)}</div>`
        : empty('users', f === 'fr' ? 'لا أحد من أصدقائك يدرس الآن' : 'كن أول من يدرس الآن', 'ابدأ جلسة ليظهر اسمك هنا.', html`<a class="btn pri" href="#/timer">ابدأ جلسة</a>`)}
      <p class="mut sm" style="margin-top:12px">الظهور في القائمة يُضبط لكل جلسة، والافتراضي من «حسابي». <button class="lnk" id="def">${setting('pub') ? 'اجعلني مخفياً دائماً' : 'اجعلني ظاهراً دائماً'}</button></p>`);
    $$('[data-f]', c).forEach(b => { b.onclick = () => { f = b.dataset.f; draw(); }; });
    // التشجيع: لمسة واحدة لكل جلسة، ويرى صاحبها العدد بعد الحفظ
    $$('[data-cl]', c).forEach(b => { b.onclick = () => {
      const l = all.find(x => x.sid === b.dataset.cl);
      if (!l || clapped(l.sid)) return;
      busy(b, () => clap(l)).then(ok => { if (ok) { b.setAttribute('aria-pressed', 'true'); b.setAttribute('aria-label', 'شجّعته'); toast(`شجّعت ${l.name}.`); } });
    }; });
    $$('[data-s]', c).forEach(b => { b.onclick = () => { subj = b.dataset.s; draw(); }; });
    $('#vis', c)?.addEventListener('click', e => busy(e.currentTarget, () => updateDoc(R.live(S.uid), { pub: !S.live.pub }), S.live.pub ? 'أُخفيت من القائمة.' : 'تظهر الآن في القائمة.'));
    $('#def', c).onclick = e => busy(e.currentTarget, () => saveSetting({ pub: !setting('pub') }), 'حُفظ الاختيار للجلسات القادمة.').then(draw);
  };
  // جلسات «للأصدقاء فقط» (2.6) لا تظهر في القائمة العامة: تُقرأ من مستند كل صديق وحده
  let pubs = [], fr = new Map();
  const merge = async () => {
    all = [...pubs, ...[...fr.values()].filter(l => l && !pubs.some(x => x.uid === l.uid))].sort((a, b) => (b.startedAt?.toMillis?.() || 0) - (a.startedAt?.toMillis?.() || 0));
    draw();
    ps = await profiles(all.map(l => l.uid));
    draw();
  };
  off(onSnapshot(query(collection(db, 'live'), where('pub', '==', true), orderBy('startedAt', 'desc'), limit(100)), s => {
    pubs = s.docs.map(d => d.data({ serverTimestamps: 'estimate' }));
    merge();
  }));
  const watchFriends = () => (S.friends || []).filter(x => x.status === 'accepted').slice(0, 30).map(x => other(x)).forEach(u => {
    if (!u || fr.has(u)) return;
    fr.set(u, null);
    off(onSnapshot(doc(db, 'live', u), s => { const d = s.data({ serverTimestamps: 'estimate' }); fr.set(u, d?.aud === 'friends' ? d : null); merge(); }, () => {}));
  });
  watchFriends(); off(on('friends', watchFriends));
  // العداد يتقدم كل نصف دقيقة، فلا تبقى حالة قديمة
  const t = setInterval(draw, 30000); off(() => clearInterval(t));
  off(on('live blocks', draw));
}
