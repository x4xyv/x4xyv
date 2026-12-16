// المجتمع (2.6): واجهة «مجتمع مدار 5» ببياناتها الحقيقية. أربعة تبويبات: المنشورات، المحادثات، المجموعات، المزيد.
// الروابط السابقة (#/people/friends، /saved، /mine، /stories، /blocked، /p/…، /g/…، /tag/…) تفتح مكانها الجديد.
import { S, on, other } from '../store.js';
import * as X from '../social.js';
import { html, put, $, $$ } from '../ui.js';
import { ic, layer, closeAll, fx } from '../cm/kit.js';
import { postsTab, toggleSearch } from '../cm/posts.js';
import { chatsTab, groupUnread, chatFilter } from '../cm/chats.js';
import { groupsTab, groupSheet, myGroups } from '../cm/groups.js';
import { moreTab, blockedSheet } from '../cm/more.js';
import { archiveSheet, storyEditor } from '../cm/story.js';
import { liveList } from './live.js';

const TB = [['posts', 'المنشورات', '#/people'], ['chats', 'المحادثات', '#/people/chats'], ['groups', 'المجموعات', '#/people/groups'], ['more', 'المزيد', '#/people/more']];
// الصفحات القديمة وتبويبها الجديد
const UNDER = { p: 'posts', tag: 'posts', q: 'posts', saved: 'posts', mine: 'posts', friends: 'chats', g: 'groups', stories: 'more', blocked: 'more', live: 'more' };
let wordsAt = 0;

export default async function (root, [tab = 'posts', a], ctx) {
  if (!TB.some(t => t[0] === tab) && !UNDER[tab]) tab = 'posts';
  const cur = UNDER[tab] || tab;
  layer();
  ctx.off(closeAll);
  X.presenceBeat();
  if (Date.now() - wordsAt > 10 * 60_000) { wordsAt = Date.now(); X.loadBadWords(); }
  put(root, html`<div class="cmx c-page"><div class="c-top"><header class="c-hdr"><div class="c-brand">
      <svg width="30" height="30" viewBox="0 0 100 100" aria-hidden="true"><path d="M50 12a38 38 0 1 1-33 19" fill="none" stroke="var(--cm-tx)" stroke-width="12"/><circle cx="50" cy="50" r="14" fill="var(--cm-tx)"/><circle cx="20" cy="24" r="9" fill="var(--cm-gl)"/></svg><h1>مجتمع مدار</h1></div>
    <div class="c-tools"><button class="c-x" id="c-ps" aria-label="بحث في المنشورات">${ic('search', 16)}</button><button class="c-x" id="c-mp" aria-label="منشوراتي">${ic('user', 16)}</button><button class="c-x" id="c-bm" aria-label="المحفوظات">${ic('mark', 16)}<i class="c-nb" id="c-bn"></i></button></div></header>
    <nav id="c-tabs" aria-label="أقسام المجتمع">${TB.map(([k, t, h]) => html`<button class="${k === cur ? 'c-on' : ''}" data-go="${h}" ${k === cur ? 'aria-current="page"' : ''}>${t}<i class="c-tn" data-tn="${k}" hidden></i></button>`)}</nav></div>
    <div id="c-body"></div></div>`);
  const page = $('.c-page', root), body = $('#c-body', root);
  const badges = () => {
    const req = S.friends.filter(f => f.status === 'pending' && f.by !== S.uid && !S.blocks.has(other(f))).length;
    const g = [...myGroups.list.values()].filter(groupUnread).length;
    const set = (k, n) => { const e = $(`[data-tn="${k}"]`, page); if (e) { e.hidden = !n; e.textContent = n > 99 ? '99+' : n; } };
    set('chats', S.dm + req + g); set('more', S.unread);
  };
  badges();
  ctx.off(on('dm unread friends blocks', badges));
  ctx.off(myGroups(badges));
  X.savedCount().then(n => { const e = $('#c-bn', page); if (e) e.textContent = n || ''; });
  page.querySelector('.c-top').onclick = e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.go) { fx('tap'); location.hash = b.dataset.go; return; }
    if (b.id === 'c-ps') { if (cur !== 'posts') { sessionStorage.setItem('cmSearch', '1'); location.hash = '#/people'; } else toggleSearch(); return; }
    if (b.id === 'c-mp') { fx('tap'); location.hash = tab === 'mine' ? '#/people' : '#/people/mine'; return; }
    if (b.id === 'c-bm') { fx('tap'); location.hash = tab === 'saved' ? '#/people' : '#/people/saved'; }
  };
  const dec = v => { try { return decodeURIComponent(v || ''); } catch { return v || ''; } };
  if (cur === 'posts') {
    const o = tab === 'tag' ? { tag: dec(a) } : tab === 'q' ? { q: dec(a) } : tab === 'saved' || tab === 'mine' ? { vm: tab } : { vm: 'feed' };
    if (tab === 'p') o.post = a;
    if (sessionStorage.getItem('cmSearch')) { sessionStorage.removeItem('cmSearch'); o.search = true; }
    // من نافذة حفظ الجلسة: محرر القصة بقالب «إنجازي»
    if (sessionStorage.getItem('cmStoryTpl')) { sessionStorage.removeItem('cmStoryTpl'); storyEditor(true); }
    return postsTab(body, ctx, o);
  }
  if (cur === 'chats') { if (tab === 'friends') chatFilter(a === 'in' || a === 'out' ? 'req' : 'friends'); return chatsTab(body, ctx); }
  if (cur === 'groups') { groupsTab(body, ctx); if (tab === 'g' && a) groupSheet(a); return; }
  if (tab === 'live') {
    put(body, html`<div class="c-mode"><b>يدرسون الآن</b><button class="c-sm" data-go="#/people/more">${ic('chev', 13)} المزيد</button></div><div id="c-live"></div>`);
    body.onclick = e => { const b = e.target.closest('[data-go]'); if (b) location.hash = b.dataset.go; };
    return liveList($('#c-live', body), ctx);
  }
  moreTab(body, ctx);
  if (tab === 'stories') archiveSheet();
  if (tab === 'blocked') blockedSheet();
}
