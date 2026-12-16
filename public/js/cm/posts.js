// المنشورات في المجتمع (2.6) كما في «مجتمع مدار 5»: شريط القصص، فلاتر الأنواع والمادة، البحث والرائج،
// البطاقة بتفاعلاتها الخمسة، الاستفتاء، الاقتباس، نافذة التعليقات بشجرتها، والنشر بالمسودة.
import { S, owns } from '../store.js';
import * as X from '../social.js';
import { SUBJECTS } from '../econ.js';
import { html, raw, put, $, $$, esc, copy } from '../ui.js';
import { ic, av, open, shut, sh, showMenu, toast, fx, bump, reportSheet, run, ago, left, layer, $L, longPress, withTags, hd, plural } from './kit.js';
import { storyRow, storyOf, openStoriesOf, storyEditor } from './story.js';
import { profileSheet } from './profile.js';

const RE = X.RXK.map(k => [k, ...X.RX[k]]); // [key, emoji, label]
const EMO = Object.fromEntries(RE.map(([k, e]) => [k, e]));
const kindOf = k => X.KINDS[k] || ['منشور', 'var(--cm-mu)'];
const CMT = ['تعليق واحد', 'تعليقان', 'تعليقات', 'تعليقاً'];

// حالة القائمة تبقى بين الزيارات في الجلسة
const F = { kind: sessionStorage.getItem('feedKind') || 'all', subject: '', tag: '', q: '', hf: 0, vm: 'feed', search: false };
const M = { rx: new Map(), votes: new Map(), saved: new Set(), quotes: new Map() }; // ما يخصني
let list = [], last = null, more = false, page = null, busy = false, PC = null;
const xpo = new Set(); // الاستفتاءات المفتوحة بكل خياراتها

// ---- أجزاء البطاقة ----
const sum = (o, key) => {
  const t = X.rxTotal(o.rx); if (!t) return '';
  const top = RE.filter(([k]) => o.rx?.[k] > 0).sort((a, b) => o.rx[b[0]] - o.rx[a[0]]).slice(0, 3);
  return html`<button class="c-rs" data-who="${key}"><span class="c-stk">${top.map(x => x[1])}</span><b>${t}</b></button>`;
};
const rbtn = (mine, key) => html`<button class="c-rb${mine ? ' c-on' : ''}" data-rxm="${key}"><span>${mine ? EMO[mine] : '👍'}</span>${mine ? X.RX[mine][1] : 'إعجاب'}</button>`;
function poll(p, all = false) {
  const o = p.opts || [], my = M.votes.has(p.id) ? M.votes.get(p.id) : -1, ended = X.pollEnded(p), full = all || xpo.has(p.id) || o.length <= 3;
  const v = o.map((_, i) => Math.max(0, p.pv?.[i] || 0)), tot = v.reduce((a, b) => a + b, 0), shown = my >= 0 || ended, mx = Math.max(...v);
  return html`${o.map((t, i) => (!full && i > 2 ? '' : html`<button class="c-opt${my === i ? ' c-me' : ''}${ended && v[i] === mx && mx > 0 ? ' c-win' : ''}" ${ended ? 'disabled' : ''} data-vote="${p.id}|${i}">${shown ? html`<i class="c-f" style="width:${tot ? Math.round(v[i] / tot * 100) : 0}%"></i>` : ''}<span><em style="font-style:normal">${t}</em>${shown ? html`<b>${tot ? Math.round(v[i] / tot * 100) : 0}%</b>` : ''}</span></button>`))}
    ${o.length > 3 && !all ? html`<button class="c-mo2" data-xo="${p.id}">${full ? 'إخفاء الخيارات ▴' : `عرض كل الخيارات (${o.length}) ▾`}</button>` : ''}
    <div class="c-pm">${tot} صوت · ${ended ? 'انتهى الاستفتاء، وهذه النتيجة النهائية' : `ينتهي ${left(p.endsAt)} · ${my >= 0 ? 'اضغط على اختيارك لإلغائه أو على خيار آخر لتغييره' : 'اضغط على خيار'}`}</div>`;
}
function qcard(qid, flat = false) {
  const q = M.quotes.get(qid);
  if (!q) return html`<div class="c-qt">المنشور الأصلي محذوف</div>`;
  const inner = html`<b>${q.name}</b> <span class="c-hd">${hd(X.profileOf(q.uid))}</span><span class="c-qx">${q.text ? q.text.slice(0, 140) : 'صورة'}</span>`;
  return flat ? html`<div class="c-qt" style="--k:${kindOf(q.kind)[1]}">${inner}</div>` : html`<button class="c-qt" style="--k:${kindOf(q.kind)[1]}" data-pq="${qid}">${inner}</button>`;
}
export function card(p) {
  const [kn, col] = kindOf(p.kind), pr = X.profileOf(p.uid) || p, sg = storyOf(p.uid), key = `p|${p.id}`, n = p.nc || 0, sv = M.saved.has(p.id);
  return html`<article class="c-post${p.gold ? ' c-gold' : ''}" id="c-post-${p.id}" data-p="${p.id}" style="--k:${col}"><div class="c-ph">
    <button data-au="${p.uid}" aria-label="${p.name}">${av({ ...pr, uid: p.uid }, { size: 40, ring: sg ? (sg.seen ? 'seen' : 'new') : '' })}</button>
    <button class="c-who" data-pf="${p.uid}"><b>${p.name}</b><small><span class="c-hd">${hd(pr)}</span>${pr.grade ? ` · ${pr.grade}` : ''} · ${ago(p.at)}${p.ed ? ' · معدّل' : ''}</small></button>
    ${p.gold ? html`<span class="c-gtag">${ic('gold', 12)}مميز</span>` : ''}<span class="c-tag"><i></i>${kn}</span><button class="c-mo" data-pmn="${p.id}" aria-label="خيارات المنشور">${ic('dots', 18)}</button></div>
    ${p.subject ? html`<span class="c-sjc">${ic('doc', 12)}${p.subject}</span>` : ''}
    ${p.text ? (p.kind === 'meme' ? html`<div class="c-meme">${p.text}</div>` : html`<p class="c-txt">${withTags(p.text)}</p>`) : ''}
    ${/^data:image\//.test(p.img || '') ? html`<img class="c-pi" src="${p.img}" alt="${p.desc || ''}">` : ''}
    ${p.kind === 'poll' ? poll(p) : ''}${p.qid ? qcard(p.qid) : ''}
    ${p.hid ? html`<p class="c-hidnote">مخفي عن غيرك بانتظار المراجعة${p.why ? `: ${p.why}` : ''}</p>` : ''}
    <div class="c-pbar">${sum(p, key)}${p.kind === 'help' && !n ? html`<span class="c-ans">بلا إجابة</span>` : ''}<span class="c-sp"></span><button class="c-gh" data-cm="${p.id}">${n ? plural(n, CMT) : '0 تعليق'}</button></div>
    <div class="c-acts">${rbtn(M.rx.get(p.id), key)}<button class="c-pkb" data-pk="${key}" aria-label="كل التفاعلات">▾</button><button class="c-ab" data-cm="${p.id}">${ic('chat', 17)}تعليق</button><button class="c-ab${sv ? ' c-on' : ''}" data-sv="${p.id}">${ic('mark', 17)}${sv ? 'محفوظ' : 'حفظ'}</button></div></article>`;
}
const find = id => list.find(p => p.id === id) || (cur?.p.id === id ? cur.p : null);
/** يعيد رسم بطاقة واحدة مكانها */
function redraw(p) {
  const e = page?.querySelector(`#c-post-${p.id}`);
  if (e) e.outerHTML = String(card(p));
}

// ---- الصفحة ----
/** زر البحث في الرأس: يظهر حقل البحث أو يخفيه ويمسح البحث */
export function toggleSearch() {
  F.search = !F.search;
  if (!F.search && (F.q || F.tag)) { F.q = ''; F.tag = ''; const i = page && $('#c-pqi', page); if (i) i.value = ''; if (PC?.alive()) load(PC, true); }
  heads(); fx('tap');
  if (F.search) setTimeout(() => $('#c-pqi', page)?.focus(), 50);
}
/** box: مكان القائمة. o: { tag, q, vm, post } من الرابط */
export async function postsTab(box, ctx, o = {}) {
  layer();
  if (o.tag != null) Object.assign(F, { tag: o.tag, q: '', vm: 'feed', kind: 'all', subject: '' });
  if (o.q != null) Object.assign(F, { q: o.q, tag: '', vm: 'feed', search: true });
  if (o.vm) F.vm = o.vm;
  if (o.search) F.search = true;
  put(box, html`<div class="c-moons" id="c-moons"></div><div class="c-orbits" id="c-orbits"></div>
    <div id="c-psr" ${F.search ? '' : 'hidden'}><div class="c-srch">${ic('search', 16)}<input id="c-pqi" value="${F.q}" placeholder="ابحث في المنشورات بكلمة أو #وسم" autocomplete="off" enterkeyhint="search"></div></div>
    <div id="c-view"><div class="c-sk"></div><div class="c-sk"></div></div>
    <button class="c-fab" id="c-fab" aria-label="نشر">${ic('plus', 26)}</button>`);
  page = box; PC = ctx;
  heads();
  storyRow($('#c-moons', box), ctx).then(() => { if (ctx.alive()) list.forEach(redraw); });
  bind(box, ctx);
  await load(ctx, true);
  if (o.post) openPost(o.post);
}
function heads() {
  const b = page; if (!b) return;
  const all = [['all', 'الكل', 'var(--cm-mu)'], ...Object.entries(X.KINDS).map(([k, [n, c]]) => [k, n, c])];
  put($('#c-orbits', b), html`<button class="c-orb${F.subject ? ' c-on' : ''}" data-sjf style="--k:var(--cm-acc)">${ic('doc', 13)}${F.subject || 'المادة'} ▾</button>${all.map(([k, n, c]) => html`<button class="c-orb${F.kind === k && F.vm === 'feed' ? ' c-on' : ''}" data-f="${k}" style="--k:${c}"><i></i>${n}</button>`)}`);
  $('#c-psr', b).hidden = !F.search;
  document.getElementById('c-ps')?.classList.toggle('c-on', F.search);
  document.getElementById('c-bm')?.classList.toggle('c-on', F.vm === 'saved');
  document.getElementById('c-mp')?.classList.toggle('c-on', F.vm === 'mine');
}
const visible = (p, hid) => p && !S.blocks.has(p.uid) && !(hid.has(p.id)) && (!p.hid || p.uid === S.uid) && (F.vm !== 'feed' || p.uid === S.uid || !muted.has(p.uid));
let muted = new Set();
async function load(ctx, reset = false) {
  if (busy) return; busy = true;
  try {
    if (reset) { list = []; last = null; more = false; }
    let r;
    if (F.vm === 'saved') {
      const s = await X.savedList(last);
      const ps = await Promise.all(s.v.map(x => X.getPost(x.id, true)));
      r = { v: ps.filter(Boolean), last: s.last, more: s.more };
    } else if (F.vm === 'mine') r = await X.postsOf(S.uid, last);
    else r = await X.feed({ kind: F.kind === 'all' ? '' : F.kind, subject: F.subject, unanswered: F.kind === 'help' && !!F.hf, tag: F.tag, word: F.tag ? '' : F.q.trim().length >= 2 ? F.q.trim() : '', after: last });
    if (!ctx.alive()) return;
    const [hid, mu] = await Promise.all([X.hidden(), X.mutes()]);
    muted = mu;
    const fresh = r.v.filter(p => visible(p, hid) && !list.some(x => x.id === p.id));
    const ids = fresh.map(p => p.id), qids = [...new Set(fresh.map(p => p.qid).filter(q => q && !M.quotes.has(q)))];
    const [rx, vs, sv, qs] = await Promise.all([X.myReactions(ids), X.myVotes(fresh.filter(p => p.kind === 'poll').map(p => p.id)), X.savedOf(ids), Promise.all(qids.map(q => X.getPost(q)))]);
    rx.forEach((v, k) => M.rx.set(k, v)); vs.forEach((v, k) => M.votes.set(k, v)); sv.forEach(k => M.saved.add(k));
    qids.forEach((q, i) => M.quotes.set(q, qs[i]));
    await X.profiles([...fresh.map(p => p.uid), ...qs.filter(Boolean).map(q => q.uid)]);
    if (!ctx.alive()) return;
    list = [...list, ...fresh]; last = r.last; more = r.more;
    view();
  } catch (e) {
    if (ctx.alive()) put($('#c-view', page), html`<div class="c-empty"><div class="c-ei">${ic('globe', 24)}</div><b>تعذر تحميل المنشورات</b><div class="c-pm">${e?.code === 'unavailable' ? 'تحقق من الاتصال ثم أعد المحاولة.' : 'حاول مرة أخرى بعد قليل.'}</div><button class="c-loadmore" data-retry>إعادة المحاولة</button></div>`);
  } finally { busy = false; }
}
let trend = null;
async function pre() {
  if (F.vm !== 'feed') return '';
  let h = '';
  if (F.kind === 'help') {
    const un = list.filter(p => p.kind === 'help' && !p.nc).length;
    h += String(html`<div class="c-chips"><button class="${F.hf ? '' : 'c-on'}" data-hf="0">كل المساعدات</button><button class="${F.hf ? 'c-on' : ''}" data-hf="1">بلا إجابة${!F.hf && un ? html`<i class="c-al">${un}</i>` : ''}</button></div>`);
  }
  if (!F.tag && !F.subject && !F.q && F.kind === 'all') {
    trend = trend || await X.trending().catch(() => []);
    if (trend.length) h += String(html`<div class="c-trend"><span>${ic('fire', 13)}رائج</span>${trend.slice(0, 3).map(t => html`<button data-tag="${t.t.replace(/^#/, '')}">#${t.t.replace(/^#/, '')}</button>`)}${trend.length > 3 ? html`<button data-trall>الكل (${trend.length})</button>` : ''}</div>`);
  }
  return h;
}
async function view() {
  const v = $('#c-view', page); if (!v) return;
  heads();
  const a = [F.tag && `#${F.tag}`, F.subject, F.q.trim().length >= 2 && `«${F.q.trim()}»`].filter(Boolean);
  const bar = F.vm !== 'feed' ? html`<div class="c-mode"><b>${F.vm === 'saved' ? 'المحفوظات' : 'منشوراتي'} · ${list.length}${more ? '+' : ''}</b><button class="c-sm" data-vm="feed">عودة للمجتمع</button></div>`
    : a.length ? html`<div class="c-mode"><b>${a.join(' · ')} · ${list.length}</b><button class="c-sm" data-fclr>${ic('x', 13)} مسح</button></div>` : '';
  const empty = F.vm === 'saved' ? 'لا توجد منشورات محفوظة بعد' : F.vm === 'mine' ? 'لم تنشر شيئاً بعد' : a.length ? 'لا نتائج مطابقة' : 'لا توجد منشورات في هذا المدار بعد';
  put(v, html`${bar}${raw(await pre())}${list.length ? list.map(card) : html`<div class="c-empty">${empty}</div>`}${more ? html`<button class="c-loadmore" data-more>عرض المزيد</button>` : ''}`);
}

// ---- الأحداث ----
function bind(box, ctx) {
  const L = layer();
  let qt = 0;
  box.addEventListener('input', e => {
    if (e.target.id !== 'c-pqi') return;
    clearTimeout(qt);
    qt = setTimeout(() => { const v = e.target.value.trim(); if (v.startsWith('#')) { F.tag = v.slice(1); F.q = ''; } else { F.q = v; F.tag = ''; } if (!v || v.replace('#', '').length >= 2) load(ctx, true); }, 450);
  });
  longPress(box, '[data-rxm]', b => showPk(b.dataset.rxm, b));
  box.addEventListener('click', e => click(e, ctx));
  if (!L.dataset.posts) { L.dataset.posts = 1; longPress($('.c-sheet', L), '[data-rxm]', b => showPk(b.dataset.rxm, b)); }
}
async function click(e, ctx) {
  const t = e.target.closest('button'); if (!t) return;
  const d = t.dataset;
  if (t.id === 'c-fab') return pick('', ctx);
  if ('retry' in d) return load(ctx, true);
  if ('more' in d) { t.disabled = true; return load(ctx); }
  if (d.f) { F.kind = d.f; F.hf = 0; F.vm = 'feed'; sessionStorage.setItem('feedKind', F.kind); fx('tap'); return load(ctx, true); }
  if ('sjf' in d) {
    const s = open(html`${sh('تصفية بالمادة')}<div class="c-sjl">${['', ...SUBJECTS].map(x => html`<button class="${F.subject === x ? 'c-on' : ''}" data-sjv="${x}">${x || 'كل المواد'}</button>`)}</div>`);
    s.onclick = ev => { const b = ev.target.closest('[data-sjv]'); if (!b) return; F.subject = b.dataset.sjv; F.vm = 'feed'; shut(); load(ctx, true); scrollTo({ top: 0, behavior: 'smooth' }); };
    return;
  }
  if (d.hf != null) { F.hf = +d.hf; fx('tap'); return load(ctx, true); }
  if (d.tag != null) { F.tag = d.tag; F.q = ''; F.vm = 'feed'; F.kind = 'all'; shut(); load(ctx, true); return scrollTo({ top: 0, behavior: 'smooth' }); }
  if ('trall' in d) return trendSheet(ctx);
  if ('fclr' in d) { Object.assign(F, { tag: '', subject: '', q: '' }); const i = $('#c-pqi', page); if (i) i.value = ''; return load(ctx, true); }
  if (d.vm) { F.vm = d.vm; return load(ctx, true); }
  if (d.au) { const g = storyOf(d.au); return g ? openStoriesOf(d.au, true) : profileSheet(d.au); }
  if (d.pf) return profileSheet(d.pf);
  if (d.pmn) return postMenu(find(d.pmn), t, ctx);
  if (d.pq) { const el = document.getElementById(`c-post-${d.pq}`); if (el) { el.scrollIntoView({ block: 'center', behavior: 'smooth' }); bump(el); } else openPost(d.pq); return; }
  if (d.xo) { xpo.has(d.xo) ? xpo.delete(d.xo) : xpo.add(d.xo); fx('tap'); const p = find(d.xo); if (p) redraw(p); return; }
  if (d.vote) return doVote(...d.vote.split('|'));
  if (d.rxm) return tapReact(d.rxm);
  if (d.pk) return showPk(d.pk, t);
  if (d.who) return whoSheet(d.who);
  if (d.cm) return comments(find(d.cm));
  if (d.sv) return doSave(d.sv);
}
function trendSheet(ctx) {
  const s = open(html`${sh('الوسوم الرائجة')}<div class="c-lst">${(trend || []).map(t => html`<button class="c-li2" data-tag="${t.t.replace(/^#/, '')}"><span class="c-mi" style="background:var(--cm-s2);color:var(--cm-acc)">#</span><div class="c-mid"><div class="c-t1"><b>#${t.t.replace(/^#/, '')}</b></div><div class="c-t2"><span>${t.n} ${t.n === 1 ? 'منشور' : t.n === 2 ? 'منشوران' : 'منشورات'} في آخر يومين</span></div></div>${ic('chev', 16)}</button>`)}</div>`);
  s.onclick = ev => { const b = ev.target.closest('[data-tag]'); if (!b) return; F.tag = b.dataset.tag; F.q = ''; F.kind = 'all'; F.vm = 'feed'; shut(); load(ctx, true); };
}

// ---- التفاعل ----
function showPk(key, a) {
  const pk = $L('#c-pk'), cur0 = mineOf(key), r = a.getBoundingClientRect();
  put(pk, html`${RE.map(([k, e, t]) => html`<button class="${cur0 === k ? 'c-on' : ''}" data-pe="${k}" aria-label="${t}">${e}</button>`)}`);
  pk.classList.add('c-on');
  const w = pk.offsetWidth;
  pk.style.left = `${Math.max(8, Math.min(innerWidth - w - 8, r.left + r.width / 2 - w / 2))}px`;
  pk.style.top = `${Math.max(8, r.top - 60)}px`;
  pk.onclick = ev => { const b = ev.target.closest('[data-pe]'); if (!b) return; ev.stopPropagation(); pk.classList.remove('c-on'); setReact(key, b.dataset.pe); };
}
const mineOf = key => { const [w, id] = key.split('|'); return w === 'p' ? M.rx.get(id) || '' : cur?.crx.get(id) || ''; };
const tapReact = key => { const m = mineOf(key); setReact(key, m || 'c'); };
/** r: النوع المختار. نفس تفاعلي = سحبه */
async function setReact(key, r) {
  const [w, id] = key.split('|'), old = mineOf(key), now = old === r ? '' : r;
  const o = w === 'p' ? find(id) : cur?.all.find(c => c.id === id);
  if (!o) return;
  const apply = (from, to) => { o.rx = { ...(o.rx || {}) }; if (from) o.rx[from] = Math.max(0, (o.rx[from] || 0) - 1); if (to) o.rx[to] = (o.rx[to] || 0) + 1; if (w === 'p') { to ? M.rx.set(id, to) : M.rx.delete(id); redraw(o); } else { to ? cur.crx.set(id, to) : cur.crx.delete(id); drawComments(); } };
  apply(old, now); fx(now ? 'ok' : 'off');
  if (now) setTimeout(() => $$(`[data-rxm="${key}"] span, [data-who="${key}"] .c-stk`).forEach(bump), 0);
  try { await (w === 'p' ? X.react(id, r, old || undefined) : X.reactComment(cur.p.id, id, r, old || undefined)); } catch (e) { apply(now, old); toast(e?.message || 'تعذر حفظ التفاعل.'); }
}
async function whoSheet(key, tab = '', back = false) {
  const [w, id] = key.split('|'), o = w === 'p' ? find(id) : cur?.all.find(c => c.id === id);
  if (!o) return;
  const s = open(html`${sh('التفاعلات', back)}<div class="c-sk"></div>`, back ? 'tall' : '');
  const v = await X.reactors(w === 'p' ? id : cur.p.id, w === 'p' ? '' : id).catch(() => []);
  await X.profiles(v.map(x => x.uid));
  if (!s.classList.contains('c-on')) return;
  const draw = tb => {
    const L = v.filter(x => !tb || x.r === tb), tot = X.rxTotal(o.rx), rest = (tb ? o.rx?.[tb] || 0 : tot) - L.length;
    put(s, html`<div class="c-grab"></div>${sh('التفاعلات', back)}<div class="c-wt"><button class="${tb ? '' : 'c-on'}" data-wt="">الكل ${tot}</button>${RE.map(([k, e]) => (o.rx?.[k] > 0 ? html`<button class="${tb === k ? 'c-on' : ''}" data-wt="${k}"><span>${e}</span>${o.rx[k]}</button>` : ''))}</div>
      ${L.map(x => html`<button class="c-row" data-pf="${x.uid}">${av({ ...(X.profileOf(x.uid) || {}), uid: x.uid }, { size: 36 })}<div class="c-who"><b>${x.name}</b><small class="c-hd">${hd(X.profileOf(x.uid))}</small></div><span style="font-size:22px">${EMO[x.r] || ''}</span></button>`)}
      ${rest > 0 ? html`<div class="c-pm" style="text-align:center">و ${rest} آخرين</div>` : ''}`);
  };
  draw(tab);
  s.onclick = ev => {
    const b = ev.target.closest('button'); if (!b) return;
    if (b.dataset.wt != null) draw(b.dataset.wt);
    else if (b.dataset.pf) profileSheet(b.dataset.pf, () => whoSheet(key, '', back));
    else if ('bk' in b.dataset) comments(cur.p, true);
  };
}
async function doVote(pid, i) {
  const p = find(pid); if (!p || X.pollEnded(p)) return;
  i = +i;
  const cur0 = M.votes.has(pid) ? M.votes.get(pid) : -1, now = cur0 === i ? -1 : i;
  const apply = (from, to) => { p.pv = { ...(p.pv || {}) }; if (from >= 0) p.pv[from] = Math.max(0, (p.pv[from] || 0) - 1); if (to >= 0) p.pv[to] = (p.pv[to] || 0) + 1; to >= 0 ? M.votes.set(pid, to) : M.votes.delete(pid); redraw(p); if (cur?.p.id === pid) drawComments(); };
  apply(cur0, now); fx(now < 0 ? 'off' : 'ok');
  if (now >= 0) setTimeout(() => bump($(`[data-vote="${pid}|${i}"]`)), 0);
  try { await X.vote(p, i, cur0); } catch (e) { apply(now, cur0); toast(e?.message || 'تعذر حفظ صوتك.'); }
}
async function doSave(pid) {
  const on = !M.saved.has(pid), p = find(pid);
  on ? M.saved.add(pid) : M.saved.delete(pid); if (p) redraw(p); fx(on ? 'ok' : 'off');
  if (on) setTimeout(() => bump($(`[data-sv="${pid}"] svg`)), 0);
  try { await X.save(pid, on); toast(on ? 'تم الحفظ في المحفوظات' : 'أُزيل من المحفوظات'); } catch (e) { on ? M.saved.delete(pid) : M.saved.add(pid); if (p) redraw(p); toast('تعذر الحفظ.'); }
}

// ---- قائمة المنشور ----
function postMenu(p, b, ctx) {
  if (!p) return;
  const own = p.uid === S.uid, mu = muted.has(p.uid);
  showMenu(b, [own && ['edit', 'edit', 'تعديل'], ['quote', 'quote', 'اقتباس'], p.text && ['copy', 'copy', 'نسخ النص'],
    own && !p.gold && owns('gold_post') && ['gold', 'gold', 'تمييزه بالقسيمة الذهبية'],
    !own && ['mute', 'mute', mu ? `إلغاء كتم ${p.name}` : `كتم ${p.name}`], !own && ['hide', 'eye', 'إخفاء المنشور عندي'],
    !own && ['rep', 'flag', 'إبلاغ', 1], own && ['del', 'trash', 'حذف المنشور', 1]], async a => {
    if (a === 'edit') return composer(p.kind, p, ctx);
    if (a === 'quote') return pick(p.id, ctx);
    if (a === 'copy') { copy(p.text); return; }
    if (a === 'gold') { if (await run(() => X.makeGold(p.id), 'أصبح منشورك مميزاً')) { p.gold = true; redraw(p); } return; }
    if (a === 'mute') return muteUser(p.uid, p.name, ctx);
    if (a === 'hide') { if (await run(() => X.hide(p.id, true))) { removeLocal(p.id); toast('أُخفي المنشور عندك', 'تراجع', async () => { await X.hide(p.id, false); load(ctx, true); }); } return; }
    if (a === 'rep') return reportSheet('منشور', { type: 'post', ref: `posts/${p.id}`, uid: p.uid, name: p.name, content: (p.text || '').slice(0, 600) });
    if (a === 'del') {
      // الحذف بعد مهلة التراجع: لا شيء يُحذف إن ضغط «تراجع»
      removeLocal(p.id); fx('off');
      let undo = false;
      toast('حُذف المنشور', 'تراجع', () => { undo = true; list.splice(0, 0, p); view(); });
      setTimeout(() => { if (!undo) X.deletePost(p.id).catch(er => { toast(er?.message || 'تعذر حذف المنشور.'); load(ctx, true); }); }, 4300);
    }
  });
}
const removeLocal = id => { list = list.filter(x => x.id !== id); page?.querySelector(`#c-post-${id}`)?.remove(); };
export async function muteUser(uid, name, ctx) {
  const on = await run(() => X.toggleMute(uid, name));
  if (on === undefined) return;
  fx(on ? 'ok' : 'off');
  toast(on ? `كتمت ${name}: لن ترى منشوراته وقصصه، ولن يعرف` : `أُلغي كتم ${name}`);
  const c = ctx || PC;
  if (page?.isConnected && c?.alive()) load(c, true);
}

// ---- النشر ----
/** يختار نوع المنشور. qid: اقتباس منشور */
export function pick(qid = '', ctx = null) {
  const q = qid && (find(qid) || M.quotes.get(qid));
  if (q) M.quotes.set(qid, q);
  const s = open(html`${sh(q ? 'اقتباس منشور' : 'شنو تريد تنشر؟')}${q ? html`${qcard(qid, true)}<p class="c-pm" style="margin:6px 0 10px">اختر نوع منشورك الذي يقتبس هذا المنشور</p>` : ''}
    <div class="c-grid">${Object.entries(X.KINDS).filter(([k]) => !q || k !== 'poll').map(([k, [n, c]]) => html`<button class="c-kind" style="--k:${c}" data-k="${k}"><i></i>${n}</button>`)}</div>
    ${q ? '' : html`<button class="c-btn c-ghost" data-k="story">${ic('image', 16)} قصة · صمّم قصتك بصورك ونصوصك</button>`}`);
  s.onclick = e => { const b = e.target.closest('[data-k]'); if (!b) return; if (b.dataset.k === 'story') { shut(); storyEditor(); } else composer(b.dataset.k, null, ctx, qid); };
}
/** المحرر: نوع k، أو تعديل ep */
export function composer(k, ep = null, ctx = null, qid = ep?.qid || '') {
  const poll = k === 'poll', dr = ep ? '' : X.getDraft(k), id = ep?.id || X.newId();
  const st = { img: ep?.img || '', opts: ['', ''], days: 3, gold: false };
  const s = open(html`${sh(ep ? 'تعديل المنشور' : `نشر · ${kindOf(k)[0]}`)}
    ${dr ? html`<div class="c-drf" id="c-drf">${ic('clock', 13)} استُرجعت مسودتك <button class="c-tm" data-drc>مسح</button></div>` : ''}
    <textarea class="c-ta" id="c-tx" maxlength="1000" placeholder="${poll ? 'اكتب سؤال الاستفتاء هنا' : 'اكتب هنا… ويمكنك إضافة وسوم مثل #الفيزياء'}">${ep ? ep.text : dr}</textarea><p class="c-bw" id="c-bw"></p>
    ${qid ? qcard(qid, true) : ''}
    <label class="c-fl" for="c-psj">المادة (اختياري)</label><select class="c-in" id="c-psj" style="margin-top:0"><option value="">بلا مادة</option>${SUBJECTS.map(x => html`<option ${ep?.subject === x ? 'selected' : ''}>${x}</option>`)}</select>
    ${ep && poll ? '' : html`<div id="c-pv"></div><label class="c-btn c-ghost" id="c-ai">${ic('image', 16)} <span>إضافة صورة</span><input type="file" accept="image/*" id="c-fi" hidden></label>`}
    ${poll && !ep ? html`<label class="c-fl">مدة الاستفتاء</label><div class="c-seg">${X.POLL_DAYS.map(([d, t]) => html`<button class="${d === 3 ? 'c-on' : ''}" data-pdur="${d}">${t}</button>`)}</div><div id="c-ops"></div><button class="c-btn c-ghost" id="c-ao">${ic('plus', 16)} إضافة خيار</button><p class="c-hint" style="margin-top:6px">حتى 12 خياراً</p>` : ''}
    ${!ep && owns('gold_post') ? html`<label class="c-ck"><input type="checkbox" id="c-gold"> تمييزه بإطلالة ذهبية (تُستعمل قسيمة المنشور الذهبي)</label>` : ''}
    <button class="c-btn" id="c-go" disabled>${ic(ep ? 'check' : 'send', 16)} ${ep ? 'حفظ التعديل' : 'نشر'}</button>`);
  const tx = $('#c-tx', s);
  const ops = () => { put($('#c-ops', s), html`${st.opts.map((v, i) => html`<input class="c-in" data-o="${i}" maxlength="60" value="${v}" placeholder="الخيار ${i + 1}">`)}`); $('#c-ao', s).hidden = st.opts.length >= 12; };
  const pv = () => { const e = $('#c-pv', s); if (!e) return; put(e, st.img ? html`<div style="position:relative;margin-top:10px"><img class="c-pi" src="${st.img}" alt=""><button class="c-x" id="c-rmi" style="position:absolute;top:8px;inset-inline-end:8px;background:var(--cm-bg)" aria-label="إزالة الصورة">${ic('x', 14)}</button></div>` : ''); $('#c-ai span', s).textContent = st.img ? 'تغيير الصورة' : 'إضافة صورة'; chk(); };
  const chk = () => {
    const v = tx.value, bw = X.badWord(v + ' ' + st.opts.join(' '));
    const ok = (v.trim() || (!poll && (st.img || qid))) && (ep || !poll || st.opts.filter(x => x.trim()).length >= 2);
    $('#c-bw', s).textContent = bw ? `فيها كلمة مسيئة «${bw}»، عدّلها لتنشر` : '';
    $('#c-go', s).disabled = !ok || !!bw;
  };
  if (poll && !ep) ops();
  pv(); chk();
  s.oninput = e => {
    if (e.target === tx) { if (!ep) X.setDraft(k, tx.value); chk(); }
    else if (e.target.dataset.o != null) { st.opts[+e.target.dataset.o] = e.target.value; chk(); }
  };
  $('#c-fi', s)?.addEventListener('change', async e => {
    const f = e.target.files[0]; e.target.value = ''; if (!f) return;
    const u = await run(() => X.imageData(f, 1080, 230000)); if (u) { st.img = u; pv(); }
  });
  s.onclick = async e => {
    const b = e.target.closest('button'); if (!b) return;
    if ('drc' in b.dataset) { X.setDraft(k, ''); tx.value = ''; $('#c-drf', s)?.remove(); chk(); }
    else if (b.id === 'c-rmi') { st.img = ''; pv(); }
    else if (b.id === 'c-ao') { st.opts.push(''); ops(); chk(); }
    else if (b.dataset.pdur) { st.days = +b.dataset.pdur; $$('[data-pdur]', s).forEach(x => x.classList.toggle('c-on', x === b)); fx('tap'); }
    else if (b.id === 'c-go') {
      b.disabled = true;
      const v = { kind: k, text: tx.value, img: st.img, subject: $('#c-psj', s).value, qid, opts: st.opts, days: st.days, gold: !!$('#c-gold', s)?.checked };
      const ok = await run(() => (ep ? X.editPost(ep.id, v, ep) : X.createPost(id, v)), ep ? 'تم حفظ التعديل' : v.gold ? 'نُشر منشورك المميز' : 'نُشر منشورك');
      if (ok === undefined) { b.disabled = false; return; }
      if (!ep) X.setDraft(k, '');
      shut(); fx('ok');
      const c = ctx || PC;
      if (page?.isConnected && c?.alive()) { if (!ep) Object.assign(F, { tag: '', subject: '', q: '', kind: 'all', vm: 'feed' }); load(c, true); }
      else location.hash = '#/people';
    }
  };
}

// ---- التعليقات ----
let cur = null; // { p, all, crx, so, ex:Set, rpl, edt, fl }
/** يفتح منشوراً برابطه: نافذة تعليقاته */
export async function openPost(id) {
  const p = find(id) || await X.getPost(id, true);
  if (!p) return toast('المنشور غير متاح: ربما حذفه صاحبه.');
  if (p.qid && !M.quotes.has(p.qid)) M.quotes.set(p.qid, await X.getPost(p.qid));
  if (p.kind === 'poll' && !M.votes.has(p.id)) (await X.myVotes([p.id])).forEach((v, k) => M.votes.set(k, v));
  await X.profiles([p.uid]);
  comments(p);
}
export async function comments(p, keep = false) {
  if (!p) return;
  if (!keep || cur?.p.id !== p.id) cur = { p, all: [], crx: new Map(), so: 'top', ex: new Set(), rpl: null, edt: null, fl: '', loaded: false };
  const s = open(html`${sh('التعليقات')}<div id="c-pp"></div><div class="c-sot" id="c-sot"></div><div id="c-cl"><div class="c-sk"></div></div>
    <div class="c-cin2"><div id="c-mg"></div><div class="c-rt" id="c-rt"></div><div class="c-cin"><textarea class="c-in" id="c-ci" rows="1" maxlength="1000" placeholder="اكتب تعليقاً…"></textarea><button id="c-cs" aria-label="إرسال" disabled>${ic('send', 18)}</button></div><div class="c-cc"><small id="c-cc"></small></div></div>`, 'tall');
  s.onclick = e => cclick(e);
  s.oninput = e => { if (e.target.id === 'c-ci') { ui(); mg(); } };
  s.onkeydown = e => { if (e.key === 'Enter' && !e.shiftKey && e.target.id === 'c-ci') { e.preventDefault(); sendC(); } };
  drawComments();
  if (!cur.loaded) {
    const me = cur;
    const [all, crx] = await Promise.all([X.comments(p.id).catch(() => null), X.myCommentReactions(p.id)]);
    if (cur !== me) return;
    if (!all) { put($('#c-cl', s), html`<div class="c-empty">تعذر تحميل التعليقات</div>`); return; }
    await X.profiles(all.map(c => c.uid));
    if (cur !== me) return;
    Object.assign(cur, { all, crx, loaded: true });
    drawComments();
  }
  ui();
}
const kidsOf = id => cur.all.filter(c => c.re === id);
// العمق: التعليقات القديمة بلا d، والرد فيها له re
const dep = c => c.d ?? (c.re ? 1 : 0);
const cnt = c => kidsOf(c.id).reduce((n, k) => n + (k.del ? 0 : 1) + cnt(k), 0);
const score = c => X.rxTotal(c.rx) + 2 * cnt(c);
function srt(a, root) {
  const pins = cur.p.pins || [];
  return a.filter(c => !c.hid || c.uid === S.uid).sort((x, y) => {
    if (root) { const px = pins.indexOf(x.id), py = pins.indexOf(y.id); if (px >= 0 || py >= 0) return (px < 0 ? 99 : px) - (py < 0 ? 99 : py); }
    return cur.so === 'top' ? score(y) - score(x) || X.ms(x.at) - X.ms(y.at) : cur.so === 'new' ? X.ms(y.at) - X.ms(x.at) : X.ms(x.at) - X.ms(y.at);
  });
}
const handles = () => { const m = new Map(); for (const u of new Set([cur.p.uid, ...cur.all.map(c => c.uid)])) { const h = hd(X.profileOf(u)); if (h.startsWith('@')) m.set(h.slice(1).toLowerCase(), u); } return m; };
const mentions = (t, hm) => raw(String(t).split(/(@[\w.]{2,})/).map((x, i) => (i % 2 && hm.has(x.slice(1).toLowerCase()) ? `<button class="c-mn" data-pf="${esc(hm.get(x.slice(1).toLowerCase()))}">${esc(x)}</button>` : esc(x))).join(''));
function cnode(c, d, hot, hm, rep) {
  const n = cnt(c), key = `c|${c.id}`, xo = cur.ex.has(c.id), pin = (cur.p.pins || []).includes(c.id) && !c.re, pr = X.profileOf(c.uid) || c;
  if (rep.has(c.id) && !cur.ex.has(`h${c.id}`)) return html`<div class="c-cm"><div class="c-cb"><div class="c-bub" style="color:var(--cm-mu);font-size:13px">أُخفي هذا التعليق بعد الإبلاغ · <button class="c-tm" data-cshow="${c.id}">عرض</button></div></div></div>`;
  const lg = c.text.length > 180 && !cur.ex.has(`t${c.id}`), tx = lg ? `${c.text.slice(0, 180).trimEnd()}… ` : c.text;
  return html`<div class="c-cm" id="c-cm-${c.id}"><button data-pf="${c.uid}" aria-label="${c.name}">${av({ ...pr, uid: c.uid }, { size: d ? 28 : 34 })}</button><div class="c-cb">
    <div class="c-bub${hot || pin ? ' c-hot' : ''}${cur.fl === c.id ? ' c-flash' : ''}">${pin ? html`<span class="c-hb">${ic('pin', 12)}مثبّت</span>` : hot ? html`<span class="c-hb">${ic('fire', 12)}الأكثر تفاعلاً</span>` : ''}
      <div class="c-cn"><button class="c-cnm" data-pf="${c.uid}"><b>${c.name}</b><span class="c-hd">${hd(pr)}</span></button>${c.uid === cur.p.uid ? html`<span class="c-ob">صاحب المنشور</span>` : ''}<small>${ago(c.at)}${c.ed ? ' · معدّل' : ''}</small>${c.del ? '' : html`<button class="c-mo" data-mn="${c.id}" aria-label="خيارات">⋯</button>`}</div>
      ${c.del ? html`<p class="c-del">حُذف هذا التعليق</p>` : html`<p>${mentions(tx, hm)}${lg ? html`<button class="c-tm" data-tx="${c.id}">عرض المزيد</button>` : ''}</p>`}
      ${c.hid ? html`<p class="c-hidnote">مخفي عن غيرك بانتظار المراجعة</p>` : ''}</div>
    ${c.del ? '' : html`<div class="c-ca">${rbtn(cur.crx.get(c.id), key)}<button data-rp="${c.id}">ردّ</button>${n ? html`<button data-ex="${c.id}">${xo ? 'إخفاء الردود' : `عرض ${n === 1 ? 'رد واحد' : n === 2 ? 'ردّين' : `${n} ردود`}`}</button>` : ''}${sum(c, key)}</div>`}
    ${n && (xo || c.del) ? html`<div class="c-rps">${srt(kidsOf(c.id), false).map(r => cnode(r, Math.min(d + 1, 2), false, hm, rep))}</div>` : ''}</div></div>`;
}
function drawComments() {
  const s = $L('.c-sheet'); if (!cur || !$('#c-cl', s)) return;
  const p = cur.p, roots = srt(cur.all.filter(c => !c.re), true), hm = handles(), rep = X.reportedComments();
  const total = cur.loaded ? cur.all.filter(c => !c.del).length : p.nc || 0;
  $('h2', s).textContent = `التعليقات · ${total}`;
  put($('#c-pp', s), p.kind === 'poll' ? html`<div class="c-lst" style="padding:8px 12px 10px;margin-bottom:8px;max-height:38vh;overflow-y:auto"><b style="font-size:13.5px">${p.text}</b>${poll(p, true)}</div>` : '');
  put($('#c-sot', s), html`${[['top', 'الأكثر تفاعلاً'], ['new', 'الأحدث'], ['old', 'الأقدم']].map(([k, t]) => html`<button class="${cur.so === k ? 'c-on' : ''}" data-so="${k}">${t}</button>`)}<small class="c-pm">اضغط مطولاً على «إعجاب» لاختيار تفاعل آخر</small>`);
  if (!cur.loaded) return;
  const hot = cur.so === 'top' ? roots.find(c => !(p.pins || []).includes(c.id)) : null;
  put($('#c-cl', s), roots.length ? html`${roots.map(c => cnode(c, 0, c === hot && score(c) >= 8, hm, rep))}` : html`<div class="c-empty">كن أول من يعلّق على المنشور</div>`);
  const rt = $('#c-rt', s);
  put(rt, cur.rpl ? html`<span>ردّ على <b>${cur.rpl.name}</b> <span class="c-hd">${cur.rpl.h}</span></span><button data-cx aria-label="إلغاء">${ic('x', 14)}</button>` : cur.edt ? html`<span style="display:inline-flex;gap:6px;align-items:center">${ic('edit', 14)}تعديل التعليق</span><button data-cx aria-label="إلغاء">${ic('x', 14)}</button>` : '');
  rt.style.display = cur.rpl || cur.edt ? 'flex' : 'none';
}
function ui() {
  const s = $L('.c-sheet'), t = $('#c-ci', s); if (!t || !cur) return;
  t.style.height = 'auto'; t.style.height = `${Math.min(t.scrollHeight, 110)}px`;
  const body = t.value.replace(cur.rpl ? /^\s*@[\w.]+\s*/ : /$^/, '').trim(), n = t.value.length, bw = X.badWord(t.value);
  $('#c-cs', s).disabled = !body || !!bw || !cur.loaded;
  $('#c-cc', s).textContent = bw ? `فيها كلمة مسيئة «${bw}»، عدّلها لتنشر` : n > 850 ? `${n}/1000` : '';
}
function mg() {
  const s = $L('.c-sheet'), t = $('#c-ci', s), b = $('#c-mg', s); if (!t || !cur) return;
  const m = t.value.slice(0, t.selectionStart).match(/(^|\s)@([\w.]*)$/);
  if (!m) { b.style.display = 'none'; return; }
  const q = m[2].toLowerCase(), us = [...new Set([cur.p.uid, ...cur.all.map(c => c.uid)])].filter(u => u !== S.uid);
  const l = us.map(u => ({ u, p: X.profileOf(u), n: cur.all.find(c => c.uid === u)?.name || cur.p.name })).filter(x => hd(x.p).startsWith('@') && (hd(x.p).toLowerCase().includes(q) || x.n.includes(q))).slice(0, 5);
  put(b, html`${l.map(x => html`<button class="c-mgi" data-mg="${hd(x.p).slice(1)}">${av({ ...(x.p || {}), uid: x.u }, { size: 28 })}<b style="font-size:13px">${x.n}</b><small class="c-hd">${hd(x.p)}</small></button>`)}`);
  b.style.display = l.length ? 'block' : 'none';
}
async function sendC() {
  const s = $L('.c-sheet'), t = $('#c-ci', s), v = t.value.trim();
  if (!v || $('#c-cs', s).disabled || !cur) return;
  const me = cur, p = cur.p;
  $('#c-cs', s).disabled = true;
  if (cur.edt) {
    const c = cur.all.find(x => x.id === cur.edt);
    if (await run(() => X.editComment(p.id, c.id, v), 'تم حفظ التعديل') !== undefined) { c.text = v; c.ed = new Date(); cur.edt = null; t.value = ''; }
    ui(); drawComments(); return;
  }
  const cid = X.newId(), par = cur.rpl ? cur.all.find(x => x.id === cur.rpl.id) : null;
  const ok = await run(() => X.addComment(p.id, cid, v, par ? { id: par.id, d: dep(par), re: par.re || '' } : null));
  if (ok === undefined || cur !== me) { ui(); return; }
  const d = !par ? 0 : dep(par) >= 2 ? 2 : dep(par) + 1;
  cur.all.push({ id: cid, uid: S.uid, name: S.me.name, avatar: S.me.avatar, re: !par ? '' : dep(par) >= 2 ? par.re : par.id, d, text: v, at: new Date(), rx: {} });
  for (let x = par; x; x = cur.all.find(y => y.id === x.re)) cur.ex.add(x.id); // تظهر الشجرة حتى الرد الجديد
  p.nc = (p.nc || 0) + 1; redraw(p);
  t.value = ''; cur.rpl = null; cur.fl = cid; fx('ok');
  ui(); mg(); drawComments();
  $(`#c-cm-${cid}`, s)?.scrollIntoView({ block: 'center', behavior: 'smooth' });
  setTimeout(() => { if (cur === me) cur.fl = ''; }, 1600);
}
function cclick(e) {
  const t = e.target.closest('button'); if (!t || !cur) return;
  const d = t.dataset, s = $L('.c-sheet'), ci = $('#c-ci', s);
  if (d.so) { cur.so = d.so; drawComments(); }
  else if (d.ex) { cur.ex.has(d.ex) ? cur.ex.delete(d.ex) : cur.ex.add(d.ex); drawComments(); }
  else if (d.tx) { cur.ex.add(`t${d.tx}`); drawComments(); }
  else if (d.cshow) { cur.ex.add(`h${d.cshow}`); drawComments(); }
  else if (d.rp) {
    const c = cur.all.find(x => x.id === d.rp), h = hd(X.profileOf(c.uid));
    cur.edt = null; cur.rpl = { id: c.id, name: c.name, h };
    drawComments();
    ci.value = (h.startsWith('@') ? `${h} ` : '') + ci.value.replace(/^\s*@[\w.]+\s*/, '');
    ci.focus(); ci.setSelectionRange(ci.value.length, ci.value.length); ui();
  } else if ('cx' in d) { if (cur.edt) { cur.edt = null; ci.value = ''; } else if (cur.rpl) ci.value = ci.value.replace(/^\s*@[\w.]+\s*/, ''); cur.rpl = null; drawComments(); ui(); }
  else if (d.mg) { const i = ci.selectionStart, v = ci.value.slice(0, i).replace(/@[\w.]*$/, `@${d.mg} `); ci.value = v + ci.value.slice(i); ci.focus(); ci.setSelectionRange(v.length, v.length); mg(); ui(); }
  else if (d.mn) cmenu(cur.all.find(x => x.id === d.mn), t);
  else if (d.rxm) tapReact(d.rxm);
  else if (d.pk) showPk(d.pk, t);
  else if (d.who) whoSheet(d.who, '', true);
  else if (d.pf) { const p = cur.p; profileSheet(d.pf, () => comments(p, true)); }
  else if (d.vote) doVote(...d.vote.split('|'));
  else if (t.id === 'c-cs') sendC();
}
function cmenu(c, b) {
  if (!c) return;
  const p = cur.p, own = c.uid === S.uid, po = p.uid === S.uid, pinned = (p.pins || []).includes(c.id);
  showMenu(b, [['copy', 'copy', 'نسخ النص'], own && ['edit', 'edit', 'تعديل'], po && !c.re && ['pin', 'pin', pinned ? 'إلغاء التثبيت' : 'تثبيت التعليق'],
    !own && ['rep', 'flag', 'إبلاغ', 1], (own || po) && ['del', 'trash', 'حذف', 1]], async a => {
    const me = cur;
    if (a === 'copy') { copy(c.text); return; }
    if (a === 'edit') { cur.edt = c.id; cur.rpl = null; drawComments(); const t = $('#c-ci', $L('.c-sheet')); t.value = c.text; t.focus(); ui(); return; }
    if (a === 'pin') {
      const r = await run(() => X.pinComment(p, c.id, !pinned));
      if (r === undefined || cur !== me) return;
      p.pins = r; fx(pinned ? 'off' : 'ok'); drawComments(); toast(pinned ? 'أُلغي التثبيت' : 'تم تثبيت التعليق في الأعلى');
      return;
    }
    if (a === 'rep') return reportSheet('تعليق', { type: 'comment', ref: `posts/${p.id}/comments/${c.id}`, uid: c.uid, name: c.name, content: c.text.slice(0, 600) }, () => { X.hideReportedComment(c.id); comments(p, true); });
    if (a === 'del') {
      const has = cnt(c) > 0, keep = { ...c };
      if (has) Object.assign(c, { del: true, text: '' }); else cur.all = cur.all.filter(x => x.id !== c.id);
      if (!has) { p.nc = Math.max(0, (p.nc || 0) - 1); redraw(p); }
      fx('off'); drawComments();
      let undo = false;
      toast('تم حذف التعليق', 'تراجع', () => { undo = true; if (cur !== me) return; if (has) Object.assign(c, keep); else { cur.all.push(keep); p.nc = (p.nc || 0) + 1; redraw(p); } drawComments(); });
      setTimeout(() => { if (!undo) X.deleteComment(p.id, c, has).then(() => { if (!has) p.pins = (p.pins || []).filter(x => x !== c.id); }).catch(er => toast(er?.message || 'تعذر حذف التعليق.')); }, 4300);
    }
  });
}
