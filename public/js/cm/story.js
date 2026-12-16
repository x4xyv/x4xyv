// القصص في المجتمع (2.6) كما في «مجتمع مدار 5»: شريط الأقمار، العارض بمقاطعه وتفاعلاته والرد الخاص للأصدقاء،
// قائمة المشاهدين لصاحب القصة وحده، المحرر بطبقاته (نص، صورة، إنجازي، ملصق، خلفية)، وأرشيف قصصي.
import { S, setting } from '../store.js';
import { sendDM, today, pairId } from '../ops.js';
import { shownStreak } from '../econ.js';
import * as X from '../social.js';
import { html, raw, put, $, $$, esc } from '../ui.js';
import { ic, av, open, shut, sh, toast, fx, bump, reportSheet, run, ago, dnum, layer, $L, fullLayer, hd } from './kit.js';
import { relation } from './profile.js';

// خلفيات القوالب الأربع ولون النص المناسب لكل منها
const T = [
  { bg: '#172029', c: 0, s: '<circle cx="88" cy="22" r="40" fill="none" stroke="#3DFF8B" stroke-opacity=".28" stroke-width="3"/><circle cx="10" cy="150" r="48" fill="none" stroke="#F4EFE6" stroke-opacity=".14" stroke-width="3"/><circle cx="60" cy="10" r="5" fill="#3DFF8B"/><circle cx="6" cy="110" r="4" fill="#FF8F3A"/><path d="M82 150l3 8 8 1-6 5 2 8-7-5-7 5 2-8-6-5 8-1z" fill="#FF8F3A"/>' },
  { bg: '#FF8F3A', c: 1, s: '<circle cx="90" cy="150" r="34" fill="#F4EFE6"/><circle cx="8" cy="20" r="22" fill="#172029"/><path d="M0 120q12-14 25 0t25 0 25 0 25 0" fill="none" stroke="#172029" stroke-width="3"/><circle cx="76" cy="14" r="6" fill="#3DFF8B"/>' },
  { bg: '#F4EFE6', c: 1, s: '<path d="M-5 150q30-30 55-5t60-20V190H-5z" fill="#0B7A45"/><circle cx="85" cy="25" r="18" fill="#FF8F3A"/><circle cx="12" cy="35" r="30" fill="none" stroke="#172029" stroke-width="3"/><circle cx="40" cy="12" r="4" fill="#3DFF8B" stroke="#172029" stroke-width="1.5"/>' },
  { bg: '#0B7A45', c: 0, s: '<circle cx="15" cy="25" r="26" fill="#3DFF8B"/><circle cx="92" cy="95" r="30" fill="none" stroke="#F4EFE6" stroke-width="3" stroke-dasharray="3 6"/><path d="M60 160l4 9 9 1-7 6 2 9-8-5-8 5 2-9-7-6 9-1z" fill="#FF8F3A"/><circle cx="30" cy="140" r="6" fill="#F4EFE6"/>' },
];
const TC = ['#F4EFE6', '#172029', '#3DFF8B', '#FF8F3A'];
const EMS = ['👑', '🔥', '🚀', '📚', '✏️', '💡', '🎯', '🏆', '🌙', '🪐', '💪', '✅', '😎', '🎉', '❤️'];
// خلفيات القصص القديمة (نص وصورة بحرف)
const OLD = { a: 0, b: 1, c: 2, d: 3, e: 0 };

// ---- الأرقام الحقيقية لبطاقة «إنجازي» ----
export function myAch() {
  const p = S.me || {}, d = today();
  return { h: Math.round((p.dayNum === d ? (p.daySec || 0) : 0) / 360) / 10, g: Math.max(1, Math.round((setting('goalMin') || 240) / 6) / 10), d: shownStreak(p, d) || 0 };
}
function ring(f) {
  const c = 2 * Math.PI * 100, a = -Math.PI / 2 + f * 2 * Math.PI;
  return `<svg width="100%" height="100%" viewBox="0 0 230 230"><circle cx="115" cy="115" r="100" fill="none" stroke="#DDD5C6" stroke-width="16"/><circle cx="115" cy="115" r="100" fill="none" stroke="#172029" stroke-width="16" stroke-dasharray="${c * f} ${c}" transform="rotate(-90 115 115)"/><circle cx="${115 + 100 * Math.cos(a)}" cy="${115 + 100 * Math.sin(a)}" r="15" fill="#3DFF8B" stroke="#172029" stroke-width="5"/></svg>`;
}
function ach(m) {
  const h = Math.max(0, +m?.h || 0), g = Math.max(1, +m?.g || 8), hh = Math.floor(h), mm = Math.round((h - hh) * 60), f = Math.min(h / g, 1);
  return `<div class="c-ach"><span class="c-pl">🪐 مدار اليوم</span><div class="c-rg">${ring(f)}<div class="c-rt"><b>${hh} س ${mm} د</b><small>من هدف ${g % 1 ? g.toFixed(1) : g} ساعات</small></div></div><div class="c-ps"><span style="background:#3DFF8B">🎯 ${Math.round(f * 100)}% من الهدف</span><span style="background:#FF8F3A">🔥 ${+m?.d || 0} ${(+m?.d || 0) === 1 ? 'يوم' : (+m?.d || 0) === 2 ? 'يومان' : 'أيام'}</span></div></div>`;
}
function lay(l, i, st, sel) {
  const s = `left:${+l.x || 50}%;top:${+l.y || 50}%;transform:translate(-50%,-50%) rotate(${+l.r || 0}deg) scale(${+l.s || 1})`;
  const img = l.v || st.img || '';
  const h = l.t === 'text' ? `<div class="c-lt" style="color:${TC[l.c | 0] || TC[0]}">${esc(l.v) || '&nbsp;'}</div>`
    : l.t === 'img' ? (/^data:image\//.test(img) ? `<img class="c-li${l.f ? ` c-f${l.f}` : ''}" src="${img}" alt="">` : '')
      : l.t === 'emo' ? `<div class="c-le">${esc(l.v)}</div>` : ach(st.ach || myAch());
  return `<div class="c-L${sel ? ' c-sel' : ''}" data-i="${i}" style="${s}">${h}</div>`;
}
/** مشهد القصة: الطبقات الجديدة، أو القصة القديمة بنصها وصورتها */
function scene(st, edit = false, sel = null) {
  const L = st.L || [];
  if (!st.L) {
    const k = OLD[st.bg] ?? 0;
    if (st.img) L.push({ t: 'img', x: 50, y: st.text ? 40 : 50, s: 1, r: 0 });
    if (st.text) L.push({ t: 'text', v: st.text, x: 50, y: st.img ? 80 : 50, s: 0.8, r: 0, c: T[k].c });
    st = { ...st, bg: k };
  }
  const t = T[st.bg | 0] || T[0];
  return raw(`<div class="c-cv" id="${edit ? 'c-ecv' : 'c-vcv'}" style="background:${t.bg}"><svg class="c-bgs" viewBox="0 0 100 178" preserveAspectRatio="xMidYMid slice">${t.s}</svg>${L.map((l, i) => lay(l, i, st, i === sel)).join('')}</div>`);
}

// ---- شريط الأقمار ----
let SG = [];
export const storyOf = uid => SG.find(g => g.uid === uid);
let rowEl = null;
export async function storyRow(el, ctx) {
  rowEl = el;
  SG = await X.storiesNow().catch(() => []);
  if (!ctx.alive() || !el.isConnected) return;
  await X.profiles(SG.map(g => g.uid));
  if (!ctx.alive()) return;
  drawRow();
  el.onclick = e => {
    const b = e.target.closest('button'); if (!b) return;
    if ('add' in b.dataset) storyEditor();
    else if (b.dataset.m) openStoriesOf(b.dataset.m, false);
  };
}
function drawRow() {
  if (!rowEl?.isConnected) return;
  put(rowEl, html`<button class="c-moon" data-add>${av(S.me, { add: true, size: 56 })}<span class="c-nm">قصتي</span></button>${SG.map(g => html`<button class="c-moon" data-m="${g.uid}">${av({ ...(X.profileOf(g.uid) || g), uid: g.uid }, { size: 56, ring: g.seen ? 'seen' : 'new' })}<span class="c-nm">${g.uid === S.uid ? 'أنت' : g.name}</span></button>`)}`);
}
const refreshRow = async () => { SG = await X.storiesNow().catch(() => SG); drawRow(); };

// ---- العارض ----
let V = null; // { gi, j, solo, t, paused }
const vEl = () => $L('#c-story');
function closeViewer() {
  if (!V) return;
  clearTimeout(V.t); V = null;
  vEl().classList.remove('c-on'); put(vEl(), '');
  SG.forEach(g => { g.seen = g.items.every(i => X.seenStory(i.id)); });
  drawRow();
}
/** يفتح قصص طالب. solo: قصصه وحده ثم يغلق */
export async function openStoriesOf(uid, solo = false) {
  layer();
  fullLayer('#c-story', closeViewer);
  if (!storyOf(uid)) await refreshRow();
  const gi = SG.findIndex(g => g.uid === uid);
  if (gi < 0) return toast('لا توجد قصة الآن.');
  const g = SG[gi], j = Math.max(0, g.items.findIndex(i => !X.seenStory(i.id)));
  V = { gi, j: uid === S.uid ? 0 : j, solo, t: 0 };
  show();
}
/** قصة واحدة من الأرشيف */
function openOne(st) {
  layer(); fullLayer('#c-story', closeViewer);
  SG = SG.filter(g => g.uid !== '#one');
  SG.push({ uid: '#one', name: S.me.name, items: [st], seen: true });
  V = { gi: SG.length - 1, j: 0, solo: true, t: 0, one: true };
  show();
}
function nav(d) {
  if (!V) return;
  const g = SG[V.gi];
  if (d > 0) {
    if (V.j + 1 < g.items.length) { V.j++; return show(); }
    if (V.solo || V.gi + 1 >= SG.length || SG[V.gi + 1].uid === '#one') return closeViewer();
    V.gi++; V.j = 0; return show();
  }
  if (V.j > 0) { V.j--; return show(); }
  if (!V.solo && V.gi > 0) { V.gi--; V.j = 0; }
  show();
}
function show() {
  clearTimeout(V.t);
  const g = SG[V.gi], st = g.items[V.j], mine = st.uid === S.uid, pr = X.profileOf(st.uid) || st, fr = !mine && relation(st.uid) === 'friend', el = vEl();
  X.viewStory(st);
  put(el, html`<div class="c-segs">${g.items.map((_, k) => html`<i class="${k < V.j ? 'c-d' : k === V.j ? 'c-c' : ''}"><u></u></i>`)}</div>
    <div style="display:flex;align-items:center;gap:10px;margin-bottom:10px"><button class="c-sph" data-sp>${av({ ...pr, uid: st.uid }, { size: 40 })}<span style="flex:1;line-height:1.3"><b>${st.name}</b><br><small style="color:var(--cm-mu)"><span class="c-hd">${hd(pr)}</span> · ${ago(st.at)}${st.aud === 'friends' ? ' · للأصدقاء فقط' : ''}</small></span></button>
      ${mine ? html`<button class="c-sm" data-svw>${ic('eye', 14)} المشاهدون</button><button class="c-x" data-sdel aria-label="حذف القصة">${ic('trash', 15)}</button>` : html`<button class="c-x" data-srp aria-label="إبلاغ عن القصة">${ic('flag', 15)}</button>`}<button class="c-x" data-sx aria-label="إغلاق">${ic('x', 16)}</button></div>
    <div class="c-stc">${scene(st)}<button class="c-hit c-hl" data-sn="1" aria-label="التالي"></button><button class="c-hit c-hr" data-sn="-1" aria-label="السابق"></button></div>
    ${mine ? '' : html`<div class="c-sr" style="margin-top:10px">${X.STORY_RX.map(r => html`<button data-sr="${r}">${r}</button>`)}</div>`}
    ${mine ? '' : fr ? html`<div class="c-srp2"><input class="c-in" id="c-sri" maxlength="200" placeholder="ردّ على ${st.name} برسالة خاصة…" autocomplete="off"><button id="c-srs" aria-label="إرسال" disabled>${ic('send', 17)}</button></div><p class="c-bw" id="c-srw"></p>` : html`<p class="c-hint" style="margin-top:8px">الرد على القصص للأصدقاء فقط</p>`}`);
  el.classList.add('c-on');
  el.onclick = e => vclick(e, st);
  el.oninput = e => { if (e.target.id !== 'c-sri') return; const bw = X.badWord(e.target.value); $('#c-srs', el).disabled = !e.target.value.trim() || !!bw; $('#c-srw', el).textContent = bw ? `فيها كلمة مسيئة «${bw}»، عدّلها لترسل` : ''; };
  el.onkeydown = e => { if (e.key === 'Enter' && e.target.id === 'c-sri') { e.preventDefault(); reply(st); } };
  $('#c-sri', el)?.addEventListener('focus', pause);
  V.t = setTimeout(() => nav(1), 5000);
}
function pause() { if (!V) return; clearTimeout(V.t); $$('.c-segs i.c-c u', vEl()).forEach(u => { u.style.animationPlayState = 'paused'; }); }
async function reply(st) {
  const el = vEl(), t = $('#c-sri', el), v = t?.value.trim();
  if (!v || X.badWord(v)) return;
  const f = S.friends.find(x => x.id === pairId(S.uid, st.uid) && x.status === 'accepted');
  if (!f) return toast('الرد على القصص للأصدقاء فقط.');
  $('#c-srs', el).disabled = true;
  const ok = await run(() => sendDM(S.uid, S.me.name, f, v, { story: { id: st.id, text: (st.text || 'قصة').slice(0, 80) } }));
  if (ok === undefined) { $('#c-srs', el).disabled = false; return; }
  t.value = ''; fx('ok'); toast(`أُرسل ردك إلى ${st.name} في المحادثة`);
  if (V) V.t = setTimeout(() => nav(1), 1600);
}
async function vclick(e, st) {
  const b = e.target.closest('button'); if (!b) return;
  const d = b.dataset;
  if ('sx' in d) return closeViewer();
  if (d.sn) return nav(+d.sn);
  if ('sp' in d) { pause(); const { profileSheet } = await import('./profile.js'); return profileSheet(st.uid); }
  if (d.sr) {
    const on = !b.classList.contains('c-on');
    $$('[data-sr]', vEl()).forEach(x => x.classList.remove('c-on'));
    if (on) { b.classList.add('c-on'); fx('ok'); bump(b); }
    run(() => X.reactStory(st, on ? d.sr : ''));
    return;
  }
  if (b.id === 'c-srs') return reply(st);
  if ('srp' in d) { pause(); return reportSheet('قصة', { type: 'story', ref: `stories/${st.id}`, uid: st.uid, name: st.name, content: (st.text || '').slice(0, 600) }); }
  if ('svw' in d) { pause(); return viewers(st); }
  if ('sdel' in d) {
    pause();
    if (await run(() => X.deleteStory(st.id), 'حُذفت القصة') === undefined) return;
    closeViewer(); refreshRow();
  }
}
async function viewers(st) {
  const s = open(html`${sh('المشاهدون')}<div class="c-sk"></div>`, 'up');
  const v = await X.storyViews(st.id).catch(() => []);
  await X.profiles(v.map(x => x.uid));
  if (!s.classList.contains('c-on')) return;
  put(s, html`<div class="c-grab"></div>${sh(`شاهدها · ${v.length}`)}${v.length ? html`<div class="c-lst">${v.map(x => html`<div class="c-li2"><span class="c-aw">${av({ ...(X.profileOf(x.uid) || {}), uid: x.uid }, { size: 46 })}</span><div class="c-mid"><div class="c-t1"><b>${x.name}</b><small>${ago(x.at)}</small></div><div class="c-t2"><span class="c-hd">${hd(X.profileOf(x.uid))}</span></div></div>${x.r ? html`<span class="c-vr">${x.r}</span>` : ''}</div>`)}</div>` : html`<div class="c-empty">لم يشاهدها أحد بعد</div>`}<div class="c-pm" style="text-align:center">قائمة من شاهد قصتك تظهر لك وحدك</div>`);
}

// ---- المحرر ----
let ed = null;
const edEl = () => $L('#c-ed');
const TPL = () => [{ t: 'text', v: 'أنهيت جلسة اليوم 💪', x: 50, y: 15, s: 1, r: -3, c: T[1].c }, { t: 'ach', x: 50, y: 52, s: 0.95, r: 2 }, { t: 'emo', v: '🔥', x: 84, y: 85, s: 1, r: 12 }, { t: 'emo', v: '✨', x: 15, y: 82, s: 0.8, r: -10 }];
function closeEditor() { ed = null; edEl().classList.remove('c-on'); put(edEl(), ''); }
/** tpl: قالب «إنجازي» بأرقام اليوم (من نافذة حفظ الجلسة) */
export async function storyEditor(tpl = false) {
  layer(); fullLayer('#c-ed', closeEditor); shut();
  const { storyHours } = await X.communityCfg();
  ed = { id: X.newId(), bg: tpl ? 1 : 0, aud: 'all', L: tpl ? TPL() : [{ t: 'text', v: 'قصتي اليوم ✨', x: 50, y: 22, s: 1, r: -3, c: 0 }], sel: tpl ? null : 0, ach: myAch() };
  const el = edEl();
  put(el, html`<div class="c-etop"><button class="c-x" data-ed="close" aria-label="إغلاق">${ic('x', 16)}</button><b>قصة جديدة</b><button class="c-btn" style="width:auto;margin:0;padding:8px 22px" data-ed="pub">نشر</button></div>
    <p class="c-hint">تظهر قصتك ${storyHours} ساعة، ثم تنتقل إلى أرشيف قصصي.</p>
    <div class="c-stopt c-aud"><div class="c-seg" style="flex:1"><button class="c-on" data-aud="all">${ic('globe', 13)} الجميع</button><button data-aud="friends">${ic('users', 13)} الأصدقاء فقط</button></div><button class="c-sm" data-tpl>${ic('trophy', 14)}قالب إنجازي</button></div>
    <div class="c-ecv" id="c-cvw"></div><div id="c-etl" style="width:100%;max-width:480px"></div>
    <div class="c-tray" id="c-tray" hidden>${EMS.map(x => html`<button data-em="${x}">${x}</button>`)}</div>
    <div class="c-etl"><button class="c-tb" data-ed="text">${ic('text', 20)}نص</button><label class="c-tb">${ic('image', 20)}صورة<input type="file" accept="image/*" id="c-sfi" hidden></label><button class="c-tb" data-ed="ach">${ic('trophy', 20)}إنجازي</button><button class="c-tb" data-ed="tray">${ic('smile', 20)}ملصق</button><button class="c-tb" data-ed="bg">${ic('palette', 20)}خلفية</button></div>`);
  el.classList.add('c-on');
  draw(); tools();
  el.onclick = e => {
    const b = e.target.closest('button'); if (!b) return;
    const d = b.dataset;
    if (d.ed) edAct(d.ed);
    else if (d.em) { ed.L.push({ t: 'emo', v: d.em, x: 50, y: 50, s: 1, r: 0 }); ed.sel = ed.L.length - 1; draw(); tools(); }
    else if (d.aud) { ed.aud = d.aud; $$('[data-aud]', el).forEach(x => x.classList.toggle('c-on', x === b)); fx('tap'); }
    else if ('tpl' in d) { ed.L = TPL(); ed.bg = 1; ed.sel = null; ed.ach = myAch(); draw(); tools(); fx('ok'); }
  };
  el.oninput = e => { if (e.target.id === 'c-tin' && ed?.L[ed.sel]) { ed.L[ed.sel].v = e.target.value; draw(); } };
  $('#c-sfi', el).onchange = async e => {
    const f = e.target.files[0]; e.target.value = ''; if (!f) return;
    const u = await run(() => X.imageData(f, 1080, 230000)); if (!u || !ed) return;
    // صورة واحدة في القصة: الجديدة تحل محل السابقة
    const i = ed.L.findIndex(l => l.t === 'img');
    if (i >= 0) ed.L[i].v = u; else ed.L.push({ t: 'img', v: u, x: 50, y: 48, s: 1, r: Math.round(Math.random() * 8 - 4), f: 0 });
    ed.sel = i >= 0 ? i : ed.L.length - 1; draw(); tools();
  };
  drag(el);
}
const draw = () => put($('#c-cvw', edEl()), scene({ ...ed, ach: ed.ach }, true, ed.sel));
function tools() {
  const l = ed.L[ed.sel];
  put($('#c-etl', edEl()), l ? html`${l.t === 'text' ? html`<input class="c-in" id="c-tin" value="${l.v}" maxlength="80" placeholder="اكتب النص">` : ''}<div class="c-etl"><button class="c-sm" data-ed="minus" aria-label="تصغير">${ic('minus', 15)}</button><button class="c-sm" data-ed="plus" aria-label="تكبير">${ic('plus', 15)}</button><button class="c-sm" data-ed="rot">${ic('rotate', 15)}تدوير</button><button class="c-sm" data-ed="front">${ic('layers', 15)}للأمام</button>${l.t === 'text' ? html`<button class="c-sm" data-ed="col">${ic('palette', 15)}اللون</button>` : ''}${l.t === 'img' ? html`<button class="c-sm" data-ed="fr">${ic('frame', 15)}الإطار</button>` : ''}<button class="c-sm" data-ed="del">${ic('trash', 15)}حذف</button></div>`
    : html`<div class="c-pm" style="text-align:center;margin:10px 0 0">اضغط على أي عنصر لتحريكه وتعديله</div>`);
}
async function edAct(a) {
  const l = ed.L[ed.sel], last = () => { ed.sel = ed.L.length - 1; };
  if (a === 'close') return closeEditor();
  if (a === 'pub') {
    if (!ed.L.length) return toast('أضف نصاً أو صورة أو ملصقاً.');
    if (ed.L.length > 12) return toast('حتى 12 عنصراً في القصة.');
    const txt = ed.L.filter(x => x.t === 'text').map(x => x.v).join(' '), bw = X.badWord(txt);
    if (bw) return toast(`فيها كلمة مسيئة «${bw}»، عدّلها لتنشر`);
    const btn = $('[data-ed=pub]', edEl()); btn.disabled = true;
    const L = ed.L.map(x => { const o = { t: x.t, x: Math.round(x.x * 10) / 10, y: Math.round(x.y * 10) / 10, s: Math.round(x.s * 100) / 100, r: x.r | 0 }; if (x.t === 'text' || x.t === 'emo' || x.t === 'img') o.v = x.v; if (x.t === 'text') o.c = x.c | 0; if (x.t === 'img') o.f = x.f | 0; return o; });
    const ok = await run(() => X.addStory(ed.id, { bg: ed.bg, L, aud: ed.aud, ach: L.some(x => x.t === 'ach') ? ed.ach : null }), 'نُشرت قصتك');
    if (ok === undefined) { btn.disabled = false; return; }
    closeEditor(); fx('ok');
    await refreshRow();
    return openStoriesOf(S.uid, true);
  }
  if (a === 'tray') { $('#c-tray', edEl()).hidden = !$('#c-tray', edEl()).hidden; return; }
  if (a === 'text') { ed.L.push({ t: 'text', v: 'نص جديد', x: 50, y: 50, s: 1, r: 0, c: T[ed.bg].c }); last(); }
  else if (a === 'ach') { ed.ach = myAch(); ed.L.push({ t: 'ach', x: 50, y: 55, s: 0.9, r: 0 }); last(); }
  else if (a === 'bg') { const o = ed.bg; ed.bg = (o + 1) % T.length; ed.L.forEach(x => { if (x.t === 'text' && x.c === T[o].c) x.c = T[ed.bg].c; }); }
  else if (l) {
    if (a === 'plus') l.s = Math.min(3, l.s * 1.12);
    else if (a === 'minus') l.s = Math.max(0.3, l.s / 1.12);
    else if (a === 'rot') l.r = (l.r + 15) % 360;
    else if (a === 'front') { ed.L.push(ed.L.splice(ed.sel, 1)[0]); last(); }
    else if (a === 'col') l.c = ((l.c | 0) + 1) % 4;
    else if (a === 'fr') l.f = ((l.f | 0) + 1) % 3;
    else if (a === 'del') { ed.L.splice(ed.sel, 1); ed.sel = null; }
  }
  draw(); tools();
  if (a === 'text') { const t = $('#c-tin', edEl()); t?.focus(); t?.select(); }
}
function drag(el) {
  let dg = null;
  el.onpointerdown = e => {
    const c = e.target.closest('#c-ecv'); if (!c || !ed) return;
    const L = e.target.closest('.c-L');
    if (!L) { ed.sel = null; draw(); tools(); return; }
    const i = +L.dataset.i, r = c.getBoundingClientRect();
    ed.sel = i; $$('#c-ecv .c-L.c-sel', el).forEach(x => x.classList.remove('c-sel')); L.classList.add('c-sel'); tools();
    dg = { i, el: L, x: e.clientX, y: e.clientY, ox: ed.L[i].x, oy: ed.L[i].y, w: r.width, h: r.height };
  };
  el.onpointermove = e => {
    if (!dg || !ed) return;
    const l = ed.L[dg.i];
    l.x = Math.max(0, Math.min(100, dg.ox + (e.clientX - dg.x) / dg.w * 100));
    l.y = Math.max(0, Math.min(100, dg.oy + (e.clientY - dg.y) / dg.h * 100));
    dg.el.style.left = `${l.x}%`; dg.el.style.top = `${l.y}%`;
  };
  el.onpointerup = el.onpointercancel = () => { dg = null; };
}

// ---- أرشيف قصصي ----
export async function archiveSheet() {
  const s = open(html`${sh('أرشيف قصصي')}<div class="c-sk"></div>`, 'up');
  const [v, { storyHours }] = await Promise.all([X.myStoryArchive().catch(() => []), X.communityCfg()]);
  if (!s.classList.contains('c-on')) return;
  const live = x => X.ms(x.at) > Date.now() - storyHours * 3600_000;
  put(s, html`<div class="c-grab"></div>${sh('أرشيف قصصي')}<p class="c-pm" style="margin:0 0 8px">قصصك بعد انتهاء ظهورها تُحفظ هنا لك وحدك</p>
    ${v.length ? html`<div class="c-lst">${v.map(x => html`<button class="c-li2" data-st="${x.id}"><span class="c-mi" style="background:var(--cm-s2)">${ic(live(x) ? 'eye' : 'clock', 17)}</span><div class="c-mid"><div class="c-t1"><b>${x.text || (x.img ? 'صورة' : 'قصة')}</b></div><div class="c-t2"><span>${dnum(x.at)}${live(x) ? ' · ظاهرة الآن' : ''}${x.aud === 'friends' ? ' · للأصدقاء' : ''}</span></div></div>${ic('chev', 16)}</button>`)}</div>` : html`<div class="c-empty">لم تنشر قصة بعد</div>`}`);
  s.onclick = e => { const b = e.target.closest('[data-st]'); if (!b) return; shut(); openOne(v.find(x => x.id === b.dataset.st)); };
}
