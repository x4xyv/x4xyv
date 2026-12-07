import { S, on, friendsOk, other, botOnline } from '../store.js';
import { R, today, joinTeam, joinChallenge, leaveChallenge, clock } from '../ops.js';
import { askBotChallenge, myBotChallenge } from '../guard.js';
import { TEAM, dayToDate, dayEndMs } from '../econ.js';
import { APP } from '../config.js';
import { db, doc, collection, query, where, onSnapshot, getDoc, getDocs, addDoc, updateDoc, deleteDoc, serverTimestamp } from '../fb.js';
import { $, $$, html, put, head, empty, icon, hm, form, busy, ask, stars, dateUTC, mmss, bar, count, DAY } from '../ui.js';

const daySum = async (uid, a, b) => { const r = await getDocs(query(collection(db, 'days'), where('uid', '==', uid), where('dayNum', '>=', a), where('dayNum', '<=', b))); return r.docs.reduce((x, d) => x + d.data().sec, 0); };

export default async function (root, [tab = 'friends'], { off, alive }) {
  put(root, html`${head('التحديات')}<div class="seg">${[['friends', 'الأصدقاء'], ['team', '10 ضد 10'], ['bot', 'تحدي البوت']].map(([k, t]) => html`<a href="#/duels/${k}" ${k === tab ? 'aria-current' : ''}>${t}</a>`)}</div><div id="c"><div class="sk"></div></div>`);
  const c = $('#c', root);
  if (tab === 'bot') return botTab(c, off);
  if (tab === 'team') return teamTab(c, off, alive);

  const create = () => form('تحدي صديق', [
    { k: 'to', label: 'الصديق', type: 'select', opts: friendsOk().map(f => [other(f), f.names[other(f)]]) },
    { k: 'days', label: 'المدة', type: 'select', opts: [[1, 'يوم واحد'], [3, '3 أيام'], [7, 'أسبوع']], hint: 'يبدأ العد من اليوم التالي لقبول الدعوة. الفائز هو الأكثر ساعات ويحصل على 15 نجمة.' },
  ], 'إرسال الدعوة', v => { const f = friendsOk().find(x => other(x) === v.to); return addDoc(collection(db, 'duels'), { users: [S.uid, v.to], from: S.uid, to: v.to, names: f.names, days: Number(v.days), status: 'pending', startDay: 0, endDay: 0, at: serverTimestamp(), notified: false }); });

  off(onSnapshot(query(collection(db, 'duels'), where('users', 'array-contains', S.uid)), async s => {
    const d = today(), all = s.docs.map(x => ({ id: x.id, ref: x.ref, ...x.data({ serverTimestamps: 'estimate' }) })).sort((a, b) => b.at - a.at).slice(0, 40);
    await Promise.all(all.filter(x => x.status === 'active').map(async x => { x.sc = Object.fromEntries(await Promise.all(x.users.map(async u => [u, await daySum(u, x.startDay, x.endDay)]))); }));
    if (!alive()) return;
    const row = x => {
      const o = x.users.find(u => u !== S.uid), n = x.names[o], sc = x.sc || x.scores;
      const st = x.status === 'pending' ? (x.to === S.uid ? html`<div class="row nw"><button class="btn pri s" data-y="${x.id}">قبول</button><button class="btn s" data-n="${x.id}">رفض</button></div>` : html`<button class="btn s" data-x="${x.id}">سحب الدعوة</button>`)
        : x.status === 'declined' ? html`<span class="tag">مرفوض</span>` : x.status === 'done' ? html`<span class="tag ${x.winner === S.uid ? 'k' : x.winner ? 'b' : ''}">${x.winner === S.uid ? 'فزت' : x.winner ? 'خسرت' : 'تعادل'}</span>` : html`<span class="tag g">${x.startDay > d ? 'يبدأ غداً' : x.endDay < d ? 'بانتظار النتيجة' : `ينتهي ${dateUTC(dayToDate(x.endDay))}`}</span>`;
      return html`<div class="card stack"><div class="row sb"><div><h3>${n}</h3><small class="mut">${count(x.days, DAY)}</small></div>${st}</div>${sc && x.startDay <= d ? html`<div class="row sb"><span>أنت <b class="n">${hm(sc[S.uid])}</b></span><span>${n} <b class="n">${hm(sc[o])}</b></span></div>${bar(sc[S.uid] + sc[o] ? sc[S.uid] / (sc[S.uid] + sc[o]) : .5)}` : ''}</div>`;
    };
    put(c, html`<div class="stack"><button class="btn pri" id="new" ${friendsOk().length ? '' : 'disabled'}>${icon('swords', 'sm')}تحدٍّ جديد</button>${all.length ? all.map(row) : empty('swords', 'لا تحديات بعد', friendsOk().length ? 'ادعُ صديقاً وتنافسا على ساعات الدراسة.' : 'أضف صديقاً أولاً ثم ادعه إلى تحدٍّ.', friendsOk().length ? '' : html`<a class="btn" href="#/people">إضافة صديق</a>`)}</div>`);
    const F = i => all.find(x => x.id === i);
    $('#new', c).onclick = async () => { if (await askBotChallenge('تحدي صديق') === 'ok') create(); };
    $$('[data-y]', c).forEach(b => { b.onclick = async () => { if (await askBotChallenge('تحدي صديقك') === 'ok') busy(b, () => updateDoc(F(b.dataset.y).ref, { status: 'active', startDay: today() + 1, endDay: today() + F(b.dataset.y).days }), 'قبلت التحدي. يبدأ العد 11:30 الليلة.'); }; });
    $$('[data-n]', c).forEach(b => { b.onclick = () => busy(b, () => updateDoc(F(b.dataset.n).ref, { status: 'declined', startDay: 0, endDay: 0 })); });
    $$('[data-x]', c).forEach(b => { b.onclick = () => busy(b, () => deleteDoc(F(b.dataset.x).ref)); });
  }));
}

async function teamTab(c, off, alive) {
  const d = today(), slot = await getDoc(R.sub(S.uid, 'team', d)), prev = await getDoc(R.sub(S.uid, 'team', d - 1));
  if (!alive()) return;
  const card = async (room, box) => off(onSnapshot(doc(db, 'teams', room), async s => {
    const t = s.data(); if (!t) return;
    const T = TEAM[t.tier], sec = Object.fromEntries(await Promise.all(t.members.map(async u => [u, (await getDoc(doc(db, 'days', `${u}_${t.dayNum}`))).data()?.sec || 0])));
    if (!alive()) return;
    const cut = u => Math.min(sec[u], T.cap * 3600), sum = k => t[k].reduce((a, u) => a + cut(u), 0), A = sum('a'), B = sum('b'), my = t.a.includes(S.uid) ? 'a' : 'b';
    const side = (k, n, v) => html`<div class="card"><div class="row sb"><h2>${n}${k === my ? ' (فريقك)' : ''}</h2><b class="n gold">${hm(v)}</b></div>${[...t[k]].sort((x, y) => sec[y] - sec[x]).map(u => html`<a class="li ${u === S.uid ? 'mine' : ''}" href="#/u/${u}"><span class="grow">${t.names[u]}</span><span class="n ${sec[u] < T.min * 3600 ? 'badc' : ''}">${hm(sec[u])}</span></a>`)}${Array.from({ length: 10 - t[k].length }, () => html`<div class="li mut">مقعد شاغر</div>`)}</div>`;
    put(box, html`<div class="stack"><div class="row sb"><div><h2>${T.name}</h2><span class="mut">${t.dayNum === d ? html`ينتهي بعد ${hm((dayEndMs(d) - clock.now()) / 1000)}` : 'تحدي أمس'}</span></div>${t.status === 'done' ? html`<span class="tag ${t.winner === my ? 'k' : ''}">${t.winner === my ? 'فاز فريقك' : t.winner ? 'خسر فريقك' : 'تعادل'}</span>` : t.dayNum < d ? html`<span class="tag g">بانتظار النتيجة من البوت</span>` : ''}</div>${bar(A + B ? A / (A + B) : .5)}<div class="g2">${side('a', 'الفريق الأول', A)}${side('b', 'الفريق الثاني', B)}</div></div>`);
  }));
  put(c, html`<div class="stack lg"><div id="now">${slot.exists() ? '' : html`<div class="g2">${Object.entries(TEAM).map(([k, t]) => html`<div class="card stack"><h2>${t.name}</h2><p class="mut">ادرس اليوم بين ${t.min} و${t.cap} ساعة. ما فوق السقف لا يُحسب للفريق.</p><div class="row"><span class="tag k">الفوز +${t.win}</span><span class="tag b">دون الحد الأدنى −${t.pen}</span></div><button class="btn pri" data-t="${k}">انضم</button></div>`)}</div>`}</div><div id="old"></div></div>`);
  $$('[data-t]', c).forEach(b => { b.onclick = async () => { const t = TEAM[b.dataset.t]; if (await askBotChallenge(t.name) === 'ok' && await ask(t.name, `نمط واحد في اليوم ولا يمكن تغييره. إن درست أقل من ${t.min} ساعة تُخصم ${stars(t.pen)}.`, 'انضم')) { const r = await busy(b, () => joinTeam(S.uid, b.dataset.t), 'دخلت الفريق. بالتوفيق.'); if (r) card(r, $('#now', c)); } }; });
  if (slot.exists()) card(slot.data().room, $('#now', c));
  if (prev.exists()) card(prev.data().room, $('#old', c));
}

function botTab(c, off) {
  let shown = '';
  const draw = () => {
    const x = S.challenge, now = clock.now() / 1000, act = x?.status === 'active' && x.endAtUnix > now, can = act && !S.join && x.joinUntilUnix > now, off2 = !botOnline() && !myBotChallenge();
    // العدّاد يتحرك كل ثانية، وبقية الصفحة تُرسم عند تغير الحالة فقط حتى لا تضيع الضغطة على الزر
    const k = JSON.stringify([x?.challengeId, x?.status, x?.count, act, can, !!S.join, off2, !!S.priv?.telegram, x?.nextAtUnix > now]), left = act ? x.endAtUnix - now : (x?.nextAtUnix || 0) - now;
    if (k === shown) { const e = $('#lf', c); if (e) e.textContent = mmss(left); if (act && !off2) put($('#br', c), bar(1 - left / x.durationSeconds, 't')); return; }
    shown = k;
    put(c, html`<div class="stack"><p class="mut">تحديات البوت جماعية: ${Math.round((x?.durationSeconds || 3000) / 60)} دقيقة دراسة ثم استراحة، على مدار اليوم. انضم من هنا أو من تيليغرام، وسيرن هاتفك عند الانتهاء.</p>
      ${off2 ? html`<p class="note b">البوت غير متصل الآن. تعود التحديات عند تشغيله.</p>` : act ? html`<div class="card stack"><div class="row sb"><h2>التحدي الجاري</h2><b class="n ltr gold" id="lf">${mmss(left)}</b></div><div id="br">${bar(1 - left / x.durationSeconds, 't')}</div><div class="row sb"><span class="mut">${count(x.count || 0, ['مشارك واحد', 'مشاركان', 'مشاركين', 'مشاركاً'])}</span>${S.join ? html`<span class="row"><span class="tag k">أنت مشترك</span><button class="btn s" id="lv">إلغاء الاشتراك</button></span>` : can ? html`<button class="btn pri" id="j">انضم</button>` : html`<span class="tag">أُغلق الانضمام</span>`}</div></div>` : html`<div class="card row sb"><span>${x?.status === 'completed' ? 'انتهى التحدي. استراحة الآن.' : 'لا يوجد تحدٍّ جارٍ.'}</span>${x?.nextAtUnix > now ? html`<span>القادم بعد <b class="n ltr" id="lf">${mmss(left)}</b></span>` : ''}</div>`}
      ${act && !S.join && !S.priv?.telegram ? html`<p class="note">انضممت من تيليغرام ولا يظهر اشتراكك هنا؟ اربط حسابك أولاً ليتعرف عليك التطبيق.</p>` : ''}
      <div class="row"><a class="btn" href="https://t.me/${APP.bot}" target="_blank" rel="noopener">${icon('tg', 'sm')}فتح البوت</a><a class="btn" href="https://t.me/${APP.channel}" target="_blank" rel="noopener">القناة</a>${S.priv?.telegram ? '' : html`<a class="btn" href="#/link">ربط حسابي</a>`}</div></div>`);
    $('#j', c)?.addEventListener('click', e => busy(e.target, () => joinChallenge(S.uid, x.challengeId), 'انضممت إلى التحدي.'));
  };
  c.onclick = async e => {
    if (!e.target.closest('#lv')) return;
    const x = myBotChallenge();
    if (x && await ask('إلغاء اشتراكك؟', 'لن يسألك البوت عند نهايته ولن تُحسب لك نقطته. يُلغى من تيليغرام أيضاً.', 'إلغاء الاشتراك', true)) busy(null, () => leaveChallenge(S.uid, x.challengeId), 'أُلغي اشتراكك.');
  };
  draw(); off(on('challenge bot priv tick', draw));
}
