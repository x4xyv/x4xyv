// تبويب «المزيد» في المجتمع (2.6) كما في «مجتمع مدار 5»: بطاقتي، أرقامي، حسابي، الأمان والدعم، الخصوصية
// (حالة الاتصال وعلامة القراءة، والإخفاء متبادل)، والتفضيلات (الصوت، الاهتزاز، تأجيل إشعارات المجتمع أثناء الدراسة).
import { S, on, friendsOk } from '../store.js';
import * as X from '../social.js';
import { db, collection, getDocs, deleteDoc, doc } from '../fb.js';
import { html, put, $ } from '../ui.js';
import { ic, av, open, sh, toast, fx, run, hd, prefs, savePref, layer } from './kit.js';
import { profileSheet } from './profile.js';
import { archiveSheet } from './story.js';
import { myGroups } from './groups.js';

const R = (i, c, t, s, k, b = '') => html`<button class="c-li2" data-mr="${k}"><span class="c-mi" style="background:color-mix(in srgb,${c} 16%,transparent);color:${c}">${ic(i, 17)}</span><div class="c-mid"><div class="c-t1"><b>${t}</b></div><div class="c-t2"><span>${s}</span></div></div>${b ? html`<i class="c-ub">${b}</i>` : ''}${ic('chev', 16)}</button>`;
const SW = (i, t, k, v) => html`<div class="c-li2"><span class="c-mi" style="background:var(--cm-s2)">${ic(i, 17)}</span><div class="c-mid"><div class="c-t1"><b>${t}</b></div></div><button class="c-sw${v ? ' c-on' : ''}" data-pr="${k}" aria-label="${t}" aria-pressed="${v}"></button></div>`;
const hdr = t => html`<div class="c-sec-h">${t}</div>`;
const LINK = { nt: '#/news/inbox', mine: '#/people/mine', saved: '#/people/saved', par: '#/parent', sup: '#/support', ann: '#/news', live: '#/people/live', th: '#/themes' };

export function moreTab(box, ctx) {
  layer();
  let posts = '…', saved = 0, blocks = S.blocks.size;
  const draw = () => {
    const p = prefs(), mu = Object.keys(X.mutedNames()).length;
    put(box, html`<button class="c-mecard" data-pf>${av(S.me, { size: 50 })}<div class="c-mid"><b>${S.me.name}</b><span class="c-hd">${hd(S.me)}</span><small>${S.me.grade ? ` · ${S.me.grade}` : ''}</small></div>${ic('chev', 16)}</button>
      <div class="c-pst"><div><b>${friendsOk().length}</b><small>أصدقاء</small></div><div><b>${myGroups.list.size}</b><small>مجموعات</small></div><div><b>${posts}</b><small>منشورات</small></div></div>
      ${hdr('حسابي')}<div class="c-lst">${[R('bell', '#E5484D', 'الإشعارات', 'إعلانات الإدارة والنتائج والجوائز وردود الدعم', 'nt', S.unread || ''), R('doc', '#2B7DE9', 'منشوراتي', 'كل ما نشرته وتفاعلاته', 'mine'), R('mark', '#B06BFF', 'منشوراتي المحفوظة', 'خاصة بك وحدك', 'saved', saved || ''), R('clock', '#18B26B', 'أرشيف قصصي', 'قصصك بعد انتهاء ظهورها', 'arc'), R('live', '#E8741C', 'يدرسون الآن', 'من يدرس الآن من طلاب مدار', 'live')]}</div>
      ${hdr('الأمان والدعم')}<div class="c-lst">${[R('shield', '#E8741C', 'ولي الأمر', 'الربط والمتابعة وما يراه', 'par'), R('ban', '#6B7580', 'المحظورون', 'من حظرتهم ولا يظهرون لك', 'blk', blocks || ''), R('mute', '#6B7580', 'المكتومون', 'لا ترى منشوراتهم وقصصهم، ولا يعرفون', 'mut', mu || ''), R('help', '#18B26B', 'الدعم والتواصل مع الإدارة', 'الأسئلة الشائعة ومراسلة الإدارة', 'sup'), R('mega', '#2B7DE9', 'التبليغات العامة', 'إعلانات تخص جميع الطلاب', 'ann')]}</div>
      ${hdr('الخصوصية')}<div class="c-lst">${[SW('eye', 'إظهار حالة الاتصال وآخر ظهور', 'onl', p.onl), SW('check', 'علامة قراءة الرسائل', 'rcpt', p.rcpt)]}</div><div class="c-pm" style="margin:-4px 4px 4px">إذا أخفيت حالتك أو علامة القراءة لا ترى مثلها عند غيرك.</div>
      ${hdr('التفضيلات')}<div class="c-lst">${[R('moon', '#6B7580', 'المظهر', 'الثيمات والوضع الداكن', 'th'), SW('volume', 'الصوت', 'snd', p.snd), SW('vibrate', 'الاهتزاز', 'vib', p.vib), SW('clock', 'تأجيل إشعارات المجتمع أثناء الدراسة', 'defer', p.defer)]}</div><div class="c-pm" style="margin:-4px 4px 4px">تصلك تعليقات المجتمع ورسائله مجمّعة بعد انتهاء جلستك، حتى لا تقطع تركيزك.</div>`);
  };
  draw();
  ctx.off(on('unread friends priv blocks', () => { blocks = S.blocks.size; draw(); }));
  ctx.off(myGroups(draw));
  Promise.all([X.postsOf(S.uid).catch(() => ({ v: [], more: false })), X.savedCount(), X.mutes()]).then(([r, n]) => { posts = `${r.v.length}${r.more ? '+' : ''}`; saved = n; if (ctx.alive()) draw(); });
  box.onclick = async e => {
    const b = e.target.closest('button'); if (!b) return;
    const d = b.dataset;
    if ('pf' in d) return profileSheet(S.uid);
    if (d.mr) { if (LINK[d.mr]) { location.hash = LINK[d.mr]; return; } if (d.mr === 'arc') return archiveSheet(); if (d.mr === 'blk') return blockedSheet(); if (d.mr === 'mut') return mutedSheet(draw); }
    if (d.pr) {
      const k = d.pr, v = !prefs()[k];
      b.classList.toggle('c-on', v); b.setAttribute('aria-pressed', v);
      if (await run(() => savePref({ [k]: v })) === undefined) { b.classList.toggle('c-on', !v); return; }
      fx(v ? 'ok' : 'off');
      if (k === 'onl' || k === 'rcpt') X.presenceBeat(true);
    }
  };
}
const lmb = (uid, name) => html`<button class="c-lm" data-pf="${uid}"><span class="c-aw">${av({ ...(X.profileOf(uid) || {}), uid }, { size: 46 })}</span><div class="c-mid"><div class="c-t1"><b>${name}</b></div><div class="c-t2"><span class="c-hd">${hd(X.profileOf(uid))}</span></div></div></button>`;
export async function blockedSheet() {
  const s = open(html`${sh('المحظورون')}<div class="c-sk"></div>`, 'up');
  const v = (await getDocs(collection(db, 'users', S.uid, 'blocks')).catch(() => null))?.docs.map(d => ({ uid: d.id, ...d.data() })) || [];
  await X.profiles(v.map(x => x.uid));
  if (!s.classList.contains('c-on')) return;
  const draw = () => put(s, html`<div class="c-grab"></div>${sh('المحظورون')}<p class="c-pm" style="margin:0 0 8px">لا يستطيعون مراسلتك أو إرسال طلب صداقة أو التعليق على منشوراتك، ولا تظهر لك منشوراتهم وقصصهم.</p>${v.length ? html`<div class="c-lst">${v.map(x => html`<div class="c-li2">${lmb(x.uid, x.name || X.profileOf(x.uid)?.name || '')}<button class="c-sb c-g" data-ubl="${x.uid}">إلغاء الحظر</button></div>`)}</div>` : html`<div class="c-empty">لا يوجد مستخدمون محظورون</div>`}`);
  draw();
  s.onclick = async e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.pf) return profileSheet(b.dataset.pf, blockedSheet);
    if (b.dataset.ubl && await run(() => deleteDoc(doc(db, 'users', S.uid, 'blocks', b.dataset.ubl)), 'أُلغي الحظر') !== undefined) { v.splice(v.findIndex(x => x.uid === b.dataset.ubl), 1); draw(); }
  };
}
async function mutedSheet(after) {
  await X.mutes();
  const names = X.mutedNames(), v = Object.keys(names);
  await X.profiles(v);
  const s = open(html`${sh('المكتومون')}${v.length ? html`<div class="c-lst">${v.map(u => html`<div class="c-li2">${lmb(u, names[u])}<button class="c-sb c-g" data-umt="${u}">إلغاء الكتم</button></div>`)}</div><div class="c-pm" style="text-align:center">لا يعرف المكتوم أنك كتمته، وتبقى صداقتكما كما هي</div>` : html`<div class="c-empty">لا يوجد مستخدمون مكتومون</div>`}`, 'up');
  s.onclick = async e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.pf) return profileSheet(b.dataset.pf, () => mutedSheet(after));
    if (b.dataset.umt && await run(() => X.toggleMute(b.dataset.umt, names[b.dataset.umt])) !== undefined) { toast('أُلغي الكتم'); fx('off'); mutedSheet(after); after?.(); }
  };
}
