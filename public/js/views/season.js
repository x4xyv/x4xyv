// صفحة موسم رسمي: الإعلان كاملاً كما كتبه المالك، ومن يحق له المشاركة، ومركز الطالب، والترتيبات الثلاثة، وحالة الجائزة.
import { S } from '../store.js';
import { clock } from '../ops.js';
import { PHASE, seasonPhase, SEASON_KINDS, PRIZE_STATUS } from '../econ.js';
import { db, collection, query, where, getDocs, onSnapshot, addDoc, serverTimestamp } from '../fb.js';
import { $, $$, html, raw, esc, put, empty, icon, hm, busy, num, count, dateStr, timeStr, dots, toast, ask, sheet, mmss, form } from '../ui.js';
import { back, avatar, crest } from '../parts.js';
import * as K from '../compete.js';

const ms = K.ms0;
const PLAYERS = ['متنافس واحد', 'متنافسان', 'متنافسين', 'متنافساً'];
const PH_CLS = { registration: 'g', active: 'k', paused: 'b', review: 'g', final: 'k' };

/** الإعلان بتنسيق بسيط وآمن: عناوين (#)، قوائم (- أو 1.)، خط غامق (**)، صور [صورة 1]. كل نص يُهرَّب أولاً */
export function renderAnn(text, imgs = []) {
  const inline = s => esc(s).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
  const out = []; let list = null, para = [];
  const flush = () => { if (para.length) { out.push(`<p>${para.map(inline).join('<br>')}</p>`); para = []; } if (list) { out.push(`<${list.t}>${list.i.map(x => `<li>${inline(x)}</li>`).join('')}</${list.t}>`); list = null; } };
  for (const raw0 of String(text || '').split('\n')) {
    const l = raw0.trim(), h = l.match(/^(#{1,3})\s+(.*)$/), b = l.match(/^[-•*]\s+(.*)$/), n = l.match(/^\d+[.)]\s+(.*)$/), im = l.match(/^\[صورة ([1-3])\]$/);
    if (!l) { flush(); continue; }
    if (h) { flush(); out.push(`<h${h[1].length + 2}>${inline(h[2])}</h${h[1].length + 2}>`); continue; }
    if (im) { flush(); const src = imgs[Number(im[1]) - 1]; if (src && /^data:image\/(jpeg|png|webp);base64,/.test(src)) out.push(`<img class="ann-img" src="${esc(src)}" alt="">`); continue; }
    if (b || n) { const t = b ? 'ul' : 'ol'; if (para.length || (list && list.t !== t)) flush(); list ||= { t, i: [] }; list.i.push((b || n)[1]); continue; }
    if (list) flush();
    para.push(l);
  }
  flush();
  return raw(out.join(''));
}
export const audienceText = s => [
  s.grades?.length ? s.grades.join('، ') : 'جميع المراحل',
  s.branches?.length ? `الفرع ${s.branches.join('، ')}` : '',
  s.school ? `طلاب ${s.schoolName}` : s.provinces?.length ? `محافظة ${s.provinces.join('، ')}` : 'العراق كاملاً',
].filter(Boolean).join(' · ');
const DAYS = ['يوم واحد', 'يومان', 'أيام', 'يوماً'], MONTHS = ['شهر واحد', 'شهران', 'أشهر', 'شهراً'];
const span = (a, b) => { const d = Math.round((ms(b) - ms(a)) / 86400000); return d >= 28 ? count(Math.round(d / 30), MONTHS) : count(Math.max(1, d), DAYS); };
const left = t => { const s = Math.max(0, (ms(t) - clock.now()) / 1000); return s >= 86400 ? count(Math.floor(s / 86400), DAYS) : s >= 3600 ? hm(s) : mmss(s); };
const when = t => `${dateStr(t)}، ${timeStr(t)}`;

export default async function (root, [sid, tab = 'solo'], { off, alive }) {
  put(root, html`${back('#/duels', 'التحديات')}<div id="c" class="stack lg"><div class="sk"></div><div class="sk"></div></div>`);
  const c = $('#c', root);
  if (!sid) { put(c, empty('trophy', 'اختر موسماً', 'المواسم الرسمية في أعلى قسم التحديات.')); return; }
  let s = null;
  off(onSnapshot(K.SREF(sid), async snap => {
    if (!snap.exists()) { put(c, empty('trophy', 'الموسم غير موجود', 'ربما حذفته الإدارة وهو مسودة.')); return; }
    s = { id: sid, ...snap.data() };
    if (s.status === 'live' || s.status === 'review') await K.syncSeasons(S.uid);
    if (!alive()) return;
    draw();
  }, () => put(c, empty('lock', 'هذا الموسم غير متاح', 'يظهر الموسم للطلاب بعد نشره.'))));

  async function draw() {
    const ph = seasonPhase(s, clock.now()), kinds = s.kinds?.length ? s.kinds : ['solo'], k = kinds.includes(tab) ? tab : kinds[0];
    const fixed = s.status === 'final' || s.status === 'archived';
    const [st, prizes, res] = await Promise.all([
      K.myStanding(sid, S.uid).catch(() => null),
      fixed ? K.myPrizes(sid, S.uid).catch(() => []) : [],
      fixed ? K.results(sid).catch(() => ({})) : {},
    ]);
    if (!alive()) return;
    const p = S.me, ok = K.eligible(s, p), why = ok ? '' : K.whyNot(s, p);
    put(c, html`<section class="shero card">${s.cover ? html`<img class="scov big" src="${s.cover}" alt="">` : html`<span class="scov art big"><svg viewBox="0 0 120 60" aria-hidden="true"><path d="M8 50A60 26 -12 0 1 112 14"/><circle cx="112" cy="14" r="5"/><circle cx="58" cy="34" r="12"/></svg></span>`}
        <div class="stack"><span class="tag ${PH_CLS[ph] || ''}">${PHASE[ph]}</span><h1>${s.name}</h1>${s.desc ? html`<p class="lead">${s.desc}</p>` : ''}
        <dl class="dmeta"><div><dt>البداية</dt><dd>${when(s.startAt)}</dd></div><div><dt>النهاية</dt><dd>${when(s.endAt)}</dd></div><div><dt>المدة</dt><dd>${span(s.startAt, s.endAt)}</dd></div></dl>
        ${ph === 'paused' ? html`<p class="note b">${icon('pause', 'sm')}<span><b>الموسم متوقف مؤقتاً.</b> ${s.note}</span></p>` : ''}
        ${ph === 'scheduled' ? html`<p class="note">${icon('clock', 'sm')}يُفتح التسجيل بعد ${left(s.regAt)}.</p>` : ph === 'registration' ? html`<p class="note">${icon('clock', 'sm')}ينطلق الموسم بعد ${left(s.startAt)}. ساعاتك قبل الانطلاق لا تُحتسب.</p>` : ph === 'active' ? html`<p class="note">${icon('clock', 'sm')}بقي على النهاية ${left(s.endAt)}.</p>` : ''}</div></section>
      ${meCard(s, ph, st, ok, why)}
      ${s.ann ? html`<section class="card ann"><h2>${icon('trophy', 'sm')}إعلان الجوائز وشروط الموسم</h2><div class="ann-body">${renderAnn(s.ann, s.imgs)}</div></section>` : ''}
      <section class="card"><h2>من يشارك؟</h2><ul class="facts"><li>${icon('users', 'sm')}<span><b>الفئة:</b> ${audienceText(s)}</span></li><li>${icon('list', 'sm')}<span><b>الترتيبات:</b> ${kinds.map(x => SEASON_KINDS[x]).join('، ')}، ولكل منها ترتيب مستقل</span></li><li>${icon('check', 'sm')}<span><b>الاشتراك:</b> ${s.join === 'auto' ? 'تلقائي لكل مؤهل' : 'بزر «انضم إلى الموسم»'}، من ${when(s.regAt)}</span></li><li>${icon('clock', 'sm')}<span><b>الترتيب:</b> ساعات ودقائق الدراسة الموثقة خلال الموسم فقط. لا تُحتسب الدراسة قبل البداية، ولا النجوم.</span></li></ul></section>
      ${prizes.length ? html`<section class="card"><h2>${icon('gift', 'sm')}جائزتك</h2>${prizes.map(z => html`<div class="li"><span class="grow"><b>المركز ${num(z.rank)}${z.prize ? `: ${z.prize}` : ''}</b><small>${dots(PRIZE_STATUS[z.status], z.deliveredAt ? `سُلّمت ${dateStr(z.deliveredAt)}` : '', z.confirmed ? 'أكدت الاستلام' : '')}</small></span>${z.status === 'done' && !z.confirmed ? html`<button class="btn pri s" data-cf="${z.id}">تأكيد الاستلام</button>` : ''}</div>`)}</section>` : ''}
      <section class="stack"><div class="row sb"><h2>${fixed ? 'النتائج النهائية' : 'الترتيب'}</h2>${s.status === 'review' ? html`<span class="tag g">قيد المراجعة</span>` : ''}</div>
        ${kinds.length > 1 ? html`<nav class="seg">${kinds.map(x => html`<a href="#/seasons/${sid}/${x}" ${x === k ? 'aria-current' : ''}>${SEASON_KINDS[x]}</a>`)}</nav>` : ''}
        <div id="rk"><div class="sk"></div></div></section>
      ${st?.joined || fixed ? html`<section class="card row sb"><span><b>لديك ملاحظة على الترتيب أو الساعات؟</b><small class="mut">يراجعها فريق الإدارة قبل تثبيت النتائج ويرد عليك.</small></span><button class="btn s" id="obj">${icon('flag', 'sm')}اعتراض</button></section>` : ''}`);
    $('#obj', c)?.addEventListener('click', () => form('اعتراض على الموسم', [{ k: 'text', label: 'ما الذي تعترض عليه؟', type: 'area', min: 10, max: 1200, hint: 'يصل إلى فريق الإدارة مع اسم الموسم، ويُرد عليك في صفحة الدعم.' }], 'إرسال الاعتراض',
      v => addDoc(collection(db, 'tickets'), { uid: S.uid, name: S.me.name, kind: 'اعتراض', text: `موسم ${sid}: ${v.text}`.slice(0, 1500), status: 'new', reply: '', at: serverTimestamp(), notified: false }).then(() => toast('وصل اعتراضك إلى فريق الإدارة.'))));
    $$('[data-cf]', c).forEach(b => { b.onclick = async () => { const z = prizes.find(x => x.id === b.dataset.cf); if (await ask('تأكيد استلام الجائزة؟', 'يُسجَّل أنك استلمت جائزتك كاملة.', 'استلمتها')) busy(b, () => K.confirmPrize(z.ref), 'شكراً. سُجل استلامك.').then(r => r && draw()); }; });
    $('#join', c)?.addEventListener('click', e => busy(e.currentTarget, () => K.joinSeason(S.uid, s), 'انضممت إلى الموسم.').then(r => r && draw()));
    board(s, k, fixed ? res[k] : null, st);
  }

  async function board(s, k, fixed, st) {
    const box = $('#rk', c);
    const row = (i, x, mine) => html`<div class="li rkrow ${mine ? 'mine' : ''} ${i < 3 ? `top${i + 1}` : ''}"><span class="rk n">${num(x.rank || i + 1)}</span>${k === 'solo' ? avatar(x) : crest({ id: x.id || x.gid, name: x.name })}<span class="grow"><b>${x.name}</b>${x.sub || x.schoolName || x.n ? html`<small>${k === 'solo' ? x.sub || x.schoolName || '' : dots(count(x.n || 0, k === 'inst' ? ['طالب واحد', 'طالبان', 'طلاب', 'طالباً'] : ['عضو واحد', 'عضوان', 'أعضاء', 'عضواً']), x.avg ? `متوسط ${hm(x.avg)}` : '')}</small>` : ''}</span><b class="n">${hm(x.sec)}</b></div>`;
    if (fixed) { put(box, fixed.rows?.length ? html`<div class="card">${fixed.rows.map((x, i) => row(i, x, x.id === S.uid))}</div><p class="mut">ثبّت فريق الإدارة هذه النتائج من ${num(fixed.n)} ${k === 'solo' ? 'متنافساً' : 'مشاركاً'}.</p>` : empty('list', 'لا نتائج في هذا الترتيب', 'لم يُنشر ترتيب نهائي لهذا النوع.')); return; }
    if (seasonPhase(s, clock.now()) === 'scheduled' || seasonPhase(s, clock.now()) === 'registration') { put(box, empty('clock', 'يظهر الترتيب عند الانطلاق', `ينطلق الموسم ${when(s.startAt)}.`)); return; }
    try {
      if (k === 'solo') {
        const top = await K.topPlayers(s.id, Math.min(s.top || 50, 100));
        if (!alive()) return;
        const inTop = top.some(x => x.uid === S.uid);
        put(box, top.length ? html`<div class="card">${top.map((x, i) => row(i, { ...x, rank: i + 1, sub: x.schoolName || x.province }, x.uid === S.uid))}${st?.joined && !inTop ? html`<div class="li gap">…</div>${row(st.rank - 1, { ...st.me, rank: st.rank, sub: 'أنت' }, true)}` : ''}</div>` : empty('users', 'لا متنافسين بعد', 'يظهر الترتيب بعد أول جلسة دراسة في الموسم.'));
      } else {
        const list = k === 'group' ? await K.groupBoard(s.id) : await K.instBoard(s.id);
        if (!alive()) return;
        const mine = k === 'group' ? x => x.members?.includes(S.uid) : x => x.id === S.me?.schoolId;
        put(box, html`${k === 'group' ? html`<p class="mut">يسجّل قائد المجموعة مجموعته، وتُجمع ساعات أعضائها المشتركين في الموسم.${s.status === 'live' && clock.now() < ms(s.endAt) ? html` <button class="btn s" id="team2">${icon('plus', 'sm')}تسجيل مجموعتي</button>` : ''}</p>` : html`<p class="mut">تُجمع ساعات طلاب كل مؤسسة المشتركين في الموسم، بحسب انتسابهم عند الانضمام.</p>`}
          ${list.length ? html`<div class="card">${list.slice(0, 100).map((x, i) => row(i, { ...x, id: x.id || x.gid }, mine(x)))}</div>` : empty(k === 'group' ? 'users' : 'school', k === 'group' ? 'لا مجموعات مسجلة' : 'لا مؤسسات بعد', k === 'group' ? 'أول مجموعة يسجلها قائدها تظهر هنا.' : 'تظهر المؤسسة حين ينضم أحد طلابها إلى الموسم.')}`);
        $('#team2', box)?.addEventListener('click', () => teamSheet(s, draw));
      }
    } catch (e) { console.warn('board', e.code || e.message); if (alive()) put(box, empty('refresh', 'تعذر تحميل الترتيب', 'تحقق من الاتصال ثم افتح الصفحة من جديد.')); }
  }
}

function meCard(s, ph, st, ok, why) {
  const open = K.canJoinNow(s), ended = ['ended', 'review', 'final', 'archived'].includes(ph);
  if (st?.joined) {
    const m = st.me, pending = m.base < 0;
    if (pending) return html`<section class="card mecard"><div class="row sb"><b>${icon('check', 'sm')}أنت مسجّل في الموسم</b><span class="tag g">بانتظار الانطلاق</span></div><p class="mut">يبدأ احتساب ساعاتك ${when(s.startAt)}. ما تدرسه قبلها لا يُحتسب.</p></section>`;
    const key = `srank:${s.id}`, prev = Number(localStorage.getItem(key) || 0), move = prev ? prev - st.rank : 0;
    try { localStorage.setItem(key, String(st.rank)); } catch { /* تخزين ممتلئ */ }
    const gap = st.above ? st.above.sec - m.sec : 0;
    return html`<section class="card mecard"><div class="me-rank"><span class="big n">${num(st.rank)}</span><span><small>مركزك</small><b>من أصل ${count(st.total, PLAYERS)}</b>${move ? html`<em class="mv ${move > 0 ? 'up' : 'down'}">${move > 0 ? `▲ تقدمت ${num(move)}` : `▼ تراجعت ${num(-move)}`}</em>` : ''}</span></div>
      <dl class="dmeta"><div><dt>ساعاتك في الموسم</dt><dd>${hm(m.sec)}</dd></div><div><dt>${st.rank === 1 ? 'أنت في الصدارة' : 'المركز الأعلى'}</dt><dd>${st.rank === 1 ? '🏆' : hm(st.above?.sec || 0)}</dd></div><div><dt>الفارق</dt><dd>${st.rank === 1 ? '—' : hm(gap)}</dd></div><div><dt>صاحب المركز الأول</dt><dd>${hm(st.first?.sec || 0)}</dd></div><div><dt>${ended ? 'الحالة' : 'المتبقي'}</dt><dd>${ended ? PHASE[ph] : left(s.endAt)}</dd></div></dl>
      ${ended ? '' : html`<p class="mut">يتحدث ترتيبك بعد كل جلسة دراسة مكتملة.</p>`}</section>`;
  }
  if (!ok) return html`<section class="card mecard"><b>${icon('lock', 'sm')}هذا الموسم ليس لفئتك</b><p class="mut">${why} الأهلية من بيانات حسابك الحالية.</p></section>`;
  if (ended) return '';
  if (!open) return html`<section class="card mecard"><b>${icon('clock', 'sm')}أنت مؤهل لهذا الموسم</b><p class="mut">يُفتح التسجيل ${when(s.regAt)}.</p></section>`;
  if (s.join === 'auto') return html`<section class="card mecard"><b>${icon('check', 'sm')}أنت مؤهل وتُسجَّل تلقائياً</b><p class="mut">يكتمل تسجيلك عند فتح التطبيق متصلاً بالإنترنت.</p></section>`;
  return html`<section class="card mecard row sb"><span><b>أنت مؤهل لهذا الموسم</b><small class="mut">انضم لتظهر في الترتيب. تُحتسب ساعاتك من الانطلاق فقط.</small></span><button class="btn pri" id="join">${icon('plus', 'sm')}انضم إلى الموسم</button></section>`;
}

async function teamSheet(s, done) {
  const g = await getDocs(query(collection(db, 'groups'), where('members', 'array-contains', S.uid))).catch(() => null);
  const mine = (g?.docs || []).map(d => ({ id: d.id, ...d.data() })).filter(x => x.owner === S.uid);
  if (!mine.length) { toast('تسجيل المجموعة لقائدها. أنشئ مجموعة من قسم المجتمع.', true); return; }
  const d = sheet('تسجيل مجموعتي في الموسم', html`<p class="lead">تُسجَّل المجموعة بأعضائها الحاليين، ويمكن تحديثهم حتى الانطلاق. تُجمع ساعات الأعضاء المشتركين في الموسم.</p><div class="stack">${mine.map(x => html`<button class="ctype" data-g="${x.id}">${crest(x)}<span class="grow"><b>${x.name}</b><small>${count(x.members.length, ['عضو واحد', 'عضوان', 'أعضاء', 'عضواً'])}</small></span>${icon('go', 'sm')}</button>`)}</div>`);
  $$('[data-g]', d).forEach(b => { b.onclick = async () => { if (await busy(b, () => K.registerTeam(S.uid, s, b.dataset.g), 'سُجلت مجموعتك في الموسم.')) { d.close(); done(); } }; });
}
