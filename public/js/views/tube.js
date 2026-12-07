import { S, on, setting, saveSetting } from '../store.js';
import { R, sessionState, OpError, today } from '../ops.js';
import { SUBJECTS } from '../econ.js';
import { db, collection, getDocs, query, orderBy, limit, setDoc, deleteDoc, addDoc, serverTimestamp } from '../fb.js';
import { $, $$, html, put, head, empty, icon, form, busy, ask, mmss, hm, bar, toast } from '../ui.js';
import { back } from '../parts.js';

/** يستخرج معرّف الفيديو أو قائمة التشغيل من أي رابط يوتيوب. */
export function parseYT(s) {
  const v = s.match(/(?:youtu\.be\/|[?&]v=|\/(?:embed|shorts|live)\/)([\w-]{11})/), l = s.match(/[?&]list=([\w-]{10,60})/);
  const yt = v?.[1] || (/^[\w-]{11}$/.test(s.trim()) ? s.trim() : '');
  if (!yt && !l) throw new OpError('لم أتعرف على الرابط. انسخه من زر المشاركة في يوتيوب.');
  return { yt, list: yt ? '' : l[1] };
}
const idOf = x => x.yt || x.list, watched = () => { const w = JSON.parse(localStorage.getItem('watched') || '{}'); return w.d === today() ? w.s : 0; };
const addWatched = s => localStorage.setItem('watched', JSON.stringify({ d: today(), s: watched() + s }));
const thumb = x => (x.yt ? html`<img class="thumb" loading="lazy" src="https://i.ytimg.com/vi/${x.yt}/mqdefault.jpg" alt="">` : html`<span class="thumb">${icon('list')}</span>`);

export default async function (root, [id], ctx) {
  const [a, b] = await Promise.all([getDocs(query(collection(db, 'library'), orderBy('at', 'desc'), limit(300))), getDocs(query(R.subs(S.uid, 'videos'), orderBy('at', 'desc'), limit(200)))]);
  if (!ctx.alive()) return;
  const lib = a.docs.map(d => ({ docId: d.id, ...d.data() })), mine = new Map(b.docs.map(d => [d.id, d.data()]));
  if (id) return player(root, id, mine.get(id) || lib.find(x => idOf(x) === id), mine.get(id), ctx);
  let q = '', sub = '', tab = mine.size ? 'mine' : 'lib';
  const goal = () => (setting('vidGoal') || 60) * 60;
  const draw = () => {
    const list = (tab === 'mine' ? [...mine.values()] : lib).filter(x => (!q || (x.title + x.teacher).includes(q)) && (!sub || x.subject === sub));
    put($('#c', root), list.length ? html`<div class="card">${list.map(x => { const m = mine.get(idOf(x)); return html`<div class="li"><a class="row nw grow" href="#/tube/${idOf(x)}" style="color:inherit;text-decoration:none">${thumb(x)}<span class="grow"><b>${x.title}</b><small>${[x.teacher, x.subject, x.chapter].filter(Boolean).join('، ')}</small>${m?.dur ? bar(m.done ? 1 : m.pos / m.dur, 't') : ''}</span></a>${tab === 'mine' ? html`<button class="ib" data-x="${idOf(x)}" aria-label="إزالة">${icon('trash', 'sm')}</button>` : ''}</div>`; })}</div>`
      : empty('video', tab === 'mine' ? 'لم تضف محاضرات بعد' : 'المكتبة العامة فارغة', tab === 'mine' ? 'الصق رابط محاضرة أو قائمة تشغيل من يوتيوب، وسنحفظ موضعك فيها.' : 'يضيف فريق الإدارة المحاضرات هنا. يمكنك الآن إضافة روابطك الخاصة.'));
    $$('[data-x]', root).forEach(b => { b.onclick = async () => { if (await ask('إزالة المحاضرة؟', mine.get(b.dataset.x).title, 'إزالة', true)) { await deleteDoc(R.sub(S.uid, 'videos', b.dataset.x)); mine.delete(b.dataset.x); draw(); } }; });
    $$('[data-t]', root).forEach(b => b.setAttribute('aria-selected', b.dataset.t === tab));
  };
  put(root, html`${head('المحاضرات', '', html`<button class="btn pri" id="add">${icon('plus', 'sm')}إضافة رابط</button>`)}<div class="stack"><div class="card"><div class="row sb"><span>مشاهدة اليوم <b class="n">${hm(watched())}</b> من ${hm(goal())}</span><button class="btn s" id="g">تغيير الهدف</button></div>${bar(watched() / goal(), 't')}</div>
    <div class="seg" style="margin:0"><button data-t="mine">محاضراتي</button><button data-t="lib">المكتبة العامة</button></div><div class="row nw"><input id="q" placeholder="ابحث بالعنوان أو المدرس" aria-label="بحث"><select id="s" aria-label="المادة"><option value="">كل المواد</option>${SUBJECTS.map(s => html`<option>${s}</option>`)}</select></div><div id="c"></div></div>`);
  $$('[data-t]', root).forEach(b => { b.onclick = () => { tab = b.dataset.t; draw(); }; });
  $('#q', root).oninput = e => { q = e.target.value.trim(); draw(); };
  $('#s', root).onchange = e => { sub = e.target.value; draw(); };
  $('#g', root).onclick = () => form('هدف المشاهدة اليومي', [{ k: 'm', label: 'بالدقائق', type: 'number', min: 10, max: 600, val: goal() / 60 }], 'حفظ', async v => { await saveSetting({ vidGoal: v.m }); ctx.go('#/tube'); });
  $('#add', root).onclick = () => form('إضافة محاضرة', [
    { k: 'url', label: 'رابط يوتيوب', ltr: true, ph: 'https://youtu.be/…' }, { k: 'title', label: 'العنوان', max: 160 }, { k: 'teacher', label: 'المدرس', max: 80, req: false }, { k: 'subject', label: 'المادة', type: 'select', opts: SUBJECTS },
  ], 'إضافة', async ({ url, ...v }) => { const p = parseYT(url); await setDoc(R.sub(S.uid, 'videos', idOf(p)), { ...p, ...v, pos: 0, dur: 0, done: false, at: serverTimestamp() }); ctx.go('#/tube/' + idOf(p)); });
  draw();
}

let api;
const loadApi = () => api ??= new Promise((res, rej) => {
  if (window.YT?.Player) { res(window.YT); return; }
  window.onYouTubeIframeAPIReady = () => res(window.YT);
  const s = document.createElement('script');
  s.src = 'https://www.youtube.com/iframe_api'; s.onerror = () => { api = null; rej(new OpError('تعذر الوصول إلى يوتيوب. تحقق من الاتصال.')); };
  document.head.append(s);
});

async function player(root, id, v, mine, { off, alive }) {
  if (!v) { put(root, html`${back('#/tube', 'المحاضرات')}${empty('video', 'المحاضرة غير موجودة', 'أضفها من جديد برابطها.')}`); return; }
  put(root, html`${back('#/tube', 'المحاضرات')}<div class="stack"><div class="yt"><div id="yt"></div></div><div><h1>${v.title}</h1><p class="mut">${[v.teacher, v.subject].filter(Boolean).join('، ')}</p></div><div id="ses"></div>
    <div class="row"><button class="btn s" data-j="-10">−10 ثوانٍ</button><button class="btn s" id="pl">${icon('play', 'sm')}تشغيل / إيقاف</button><button class="btn s" data-j="10">+10 ثوانٍ</button><select id="sp" aria-label="السرعة" style="width:auto">${[.75, 1, 1.25, 1.5, 1.75, 2].map(x => html`<option value="${x}" ${x === 1 ? 'selected' : ''}>${x}×</option>`)}</select><button class="btn s" id="fs">ملء الشاشة</button><a class="btn s" href="#/exams/new/${v.subject}">${icon('exam', 'sm')}اختبرني</a></div>
    <form class="card form" id="nf"><h2>ملاحظة أثناء المشاهدة</h2><textarea name="t" rows="3" required maxlength="4000" placeholder="تُحفظ مع وقت المحاضرة"></textarea><button class="btn pri">حفظ الملاحظة</button></form></div>`);
  const ses = () => {
    const l = S.live, st = l && sessionState(l), box = $('#ses', root);
    const k = l ? (st.done ? 'اكتملت الجلسة' : `${l.subject}: ${mmss(l.mode === 'open' ? st.focus : st.left)}`) : '';
    if (!box || box.dataset.k === k) return; box.dataset.k = k;
    put(box, l ? html`<a class="note row sb" href="#/timer"><span>الجلسة جارية</span><b class="n">${k}</b></a>` : html`<p class="note b row sb"><span>لا توجد جلسة جارية، فلن يُحسب هذا الوقت في ساعاتك.</span><a class="btn s" href="#/timer">ابدأ جلسة</a></p>`);
  };
  box0(); function box0() { $('#ses', root).dataset.k = 'x'; ses(); } off(on('live tick', ses));

  let p, YT, last = 0, acc = 0;
  const ref = R.sub(S.uid, 'videos', id), start = mine?.done ? 0 : mine?.pos || 0;
  const save = async () => {
    if (!p?.getCurrentTime) return;
    const pos = Math.floor(p.getCurrentTime() || 0), dur = Math.floor(p.getDuration() || 0);
    if (!dur || Math.abs(pos - last) < 5) return;
    last = pos;
    await setDoc(ref, { yt: v.yt, list: v.list, title: v.title, teacher: v.teacher || '', subject: v.subject || '', pos: Math.min(pos, 100000), dur: Math.min(dur, 100000), done: pos >= dur * .95, at: serverTimestamp() }).catch(() => {});
  };
  // الملاحظة والأزرار
  $('#nf', root).onsubmit = e => { e.preventDefault(); const pos = Math.floor(p?.getCurrentTime?.() || 0); busy(e.submitter, () => addDoc(R.subs(S.uid, 'notes'), { title: `${v.title} – ${mmss(pos)}`.slice(0, 120), body: e.target.elements.t.value, subject: v.subject || '', video: id.slice(0, 40), at: serverTimestamp() }).then(() => e.target.reset()), 'حُفظت في الملاحظات.'); };
  $$('[data-j]', root).forEach(b => { b.onclick = () => p?.seekTo?.(Math.max(0, p.getCurrentTime() + Number(b.dataset.j)), true); });
  $('#pl', root).onclick = () => (p?.getPlayerState?.() === 1 ? p.pauseVideo() : p?.playVideo?.());
  $('#sp', root).onchange = e => p?.setPlaybackRate?.(Number(e.target.value));
  $('#fs', root).onclick = () => $('.yt', root).requestFullscreen?.().catch(() => toast('جهازك لا يدعم ملء الشاشة من هنا. استخدم زر يوتيوب.', true));

  try { YT = await loadApi(); } catch (e) { put($('.yt', root), html`<p style="padding:24px;color:#fff">${e.message}</p>`); return; }
  if (!alive()) return;
  p = new YT.Player($('#yt', root), {
    host: 'https://www.youtube-nocookie.com', ...(v.yt ? { videoId: v.yt } : {}),
    playerVars: { start, rel: 0, modestbranding: 1, playsinline: 1, hl: 'ar', origin: location.origin, ...(v.list ? { listType: 'playlist', list: v.list } : {}) },
    events: { onStateChange: e => { if (e.data !== 1) save(); }, onError: () => toast('يوتيوب لا يسمح بتشغيل هذا الفيديو هنا.', true) },
  });
  const t = setInterval(() => { if (p.getPlayerState?.() === 1) { acc++; if (acc % 10 === 0) addWatched(10); if (acc % 30 === 0) save(); } }, 1000);
  off(() => { clearInterval(t); save(); try { p.destroy(); } catch { /* لم يكتمل التحميل */ } });
}
