import { S } from '../store.js';
import { R, compensate, today } from '../ops.js';
import { COMP, compName, compSec, oathOf, oathDiff, starsFor, dayToDate } from '../econ.js';
import { onSnapshot } from '../fb.js';
import { $, $$, html, put, head, busy, hm, dateUTC, sheet, toast, icon, stars, num } from '../ui.js';

const BIG = { hour: '1', two: '2', three: '3' };
const UNIT = { hour: 'ساعة', two: 'ساعتان', three: 'ساعات' };

export default async function (root, _a, { off }) {
  off(onSnapshot(R.subs(S.uid, 'comps'), s => {
    const all = s.docs.map(d => ({ day: Number(d.id), ...d.data() })).sort((a, b) => b.day - a.day);
    const cur = all.find(x => x.day === today());
    put(root, html`${head('التعويض', 'لدراسة حقيقية جرت خارج التطبيق. تعويض واحد في اليوم بقسم تكتبه بنفسك، ويتجدد الساعة 12 منتصف الليل.')}
    <div class="stack lg">
      <section class="tiers">${Object.entries(COMP).map(([k, c]) => {
        const mine = cur?.type === k;
        return html`<button class="tier" data-k="${k}" ${cur ? 'disabled' : ''} aria-label="${c.name}">
          <span class="tier-n n">${BIG[k]}</span><span class="tier-u">${UNIT[k]}</span>
          <span class="tier-s gold n">+${num(starsFor(c.sec, 'normal'))} ${icon('star', 'sm')}</span>
          <span class="tier-b">${mine ? 'استُخدم اليوم' : cur ? 'متاح غداً' : 'تعويض'}</span></button>`;
      })}</section>
      ${cur ? html`<p class="note">${icon('check', 'sm')} عوّضت اليوم ${compName(cur.type).replace('تعويض ', '')}. التعويض التالي بعد 12 منتصف الليل.</p>` : ''}
      ${all.length ? html`<section class="card"><h2>السجل</h2>${all.slice(0, 30).map(x => html`<div class="li"><span class="grow">${compName(x.type)}<small>${dateUTC(dayToDate(x.day))}${x.oath ? '، بقسم' : ''}</small></span><b class="n">${hm(compSec(x.type) * (x.n || 1))}</b></div>`)}</section>` : ''}
    </div>`);
    $$('[data-k]', root).forEach(b => { b.onclick = () => oath(b.dataset.k); });
  }));
}

function oath(k) {
  const c = COMP[k], want = oathOf(k), gain = starsFor(c.sec, 'normal');
  const d = sheet(c.name, html`<div class="stack oath">
    <p class="mut">تُضاف ${hm(c.sec)} إلى ساعاتك و${stars(gain)} إلى رصيدك بعد أن تكتب القسم التالي كما هو.</p>
    <blockquote class="oq">${want}</blockquote>
    <label class="fld"><span>اكتب القسم بنفسك</span>
      <textarea id="ot" rows="3" dir="rtl" lang="ar" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" placeholder="اقسم بالله…"></textarea></label>
    <div id="od" class="od" aria-live="polite"></div>
    <button class="btn pri big block" id="og" hidden>${icon('check')}لقد قسمت، عوضني</button>
  </div>`);
  const t = $('#ot', d), out = $('#od', d), go = $('#og', d);
  const block = e => { e.preventDefault(); toast('اكتب القسم بنفسك، اللصق غير متاح.', true); };
  t.addEventListener('paste', block); t.addEventListener('drop', block);
  const show = () => {
    const r = oathDiff(t.value, want);
    go.hidden = !r.ok;
    t.classList.toggle('bad', !r.ok && r.left == null);
    t.classList.toggle('good', r.ok);
    if (r.ok) return put(out, html`<p class="okc">${icon('check', 'sm')} القسم مطابق.</p>`);
    if (r.left != null) {
      const pct = Math.round((r.t.length / want.length) * 100);
      return put(out, r.t ? html`<div class="bar"><i style="width:${pct}%"></i></div><p class="mut sm">أكمل القسم، بقي ${num(r.left)} حرفاً.</p>` : html`<p class="mut sm">اكتبه حرفاً بحرف كما يظهر أعلاه.</p>`);
    }
    if (r.extra) return put(out, html`<p class="badc">يوجد نص زائد بعد كلمة «${r.word}». احذفه ليطابق القسم.</p>`);
    const words = r.t.split(' ');
    const ch = x => (x === ' ' ? 'مسافة' : x ? `«${x}»` : 'لا شيء');
    put(out, html`<div class="odiff" dir="rtl">${words.map((w, j) => (j === r.k ? html`<mark>${w}</mark> ` : j < r.k ? html`<span>${w}</span> ` : html`<span class="mut">${w}</span> `))}</div>
      <p class="badc">يوجد حرف يجب تعديله في الكلمة ${num(r.k + 1)}: كتبت «${r.mine}» والصحيح «${r.word}».</p>
      <p class="mut sm">الحرف رقم ${num(r.i - want.lastIndexOf(' ', r.i - 1))} في الكلمة: ${ch(r.got)} يجب أن يكون ${ch(r.need)}.</p>`);
  };
  t.addEventListener('input', show);
  show();
  go.onclick = () => busy(go, () => compensate(S.uid, k, oathDiff(t.value, want).t), v => `أُضيفت ${hm(v.sec)} إلى ساعاتك و${stars(v.stars)} إلى رصيدك.`).then(r => { if (r) d.close(); });
  setTimeout(() => t.focus(), 60);
}
