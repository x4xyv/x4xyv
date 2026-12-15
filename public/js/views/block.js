import { S, on, saveSetting } from '../store.js';
import { unblockApp } from '../ops.js';
import { $, $$, html, put, head, icon, busy, ask, sheet, stars, toast } from '../ui.js';
import { back } from '../parts.js';
import { native } from '../native.js';
import { BLOCK, FREE_MAX, FREE_PRICE, EXTRA_MAX, freeApps, extraApps, focusState, focusSetup, installedApps } from '../focus.js';

// حجب التطبيقات في التركيز العميق: القائمة الافتراضية، وإخراج تطبيقين منها بالنجوم، وتطبيقات يضيفها الطالب
let names = null; // أسماء التطبيقات المثبتة، تُقرأ من الهاتف مرة في كل فتح للصفحة

export default async function (root, _a, { off, alive }) {
  let on1 = false, left1 = 0;
  const draw = () => {
    const free = freeApps(), extra = extraApps(), left = FREE_MAX - free.length, deep = S.live?.focus === 'deep';
    const label = pkg => names?.get(pkg) || pkg;
    put(root, html`${back('#/me', 'حسابي')}${head('حجب التطبيقات', 'في جلسة التركيز العميق وحدها')}<div class="stack lg">
      <section class="card stack">${native ? (on1
        ? html`<div class="row nw">${icon('check', 'ok')}<div><h2>الحجب يعمل على هذا الهاتف</h2><p class="mut">${deep ? 'جلسة تركيز عميق جارية: التطبيقات أدناه مقفلة في وقت الدراسة، وتُفتح في الاستراحة وبعد نهاية الجلسة.' : 'في جلسة التركيز العميق تُقفل التطبيقات أدناه في وقت الدراسة فلا تعمل بأي طريقة، وتُفتح في الاستراحات وبعد نهاية الجلسة. وتُمنع معها الإعدادات وإزالة التطبيقات.'}</p></div></div>`
        : html`<div class="row nw">${icon('lock')}<div><h2>جهّز الحجب مرة واحدة</h2><p class="mut">${left1 ? `بقي ${left1 === 1 ? 'إعداد واحد' : `${left1} إعدادات`} يحتاجها الحجب ليعمل: إمكانية الوصول والبطارية والإشعارات وما تطلبه الشركة المصنعة. ` : ''}لا يبدأ التركيز العميق حتى تكتمل.</p></div></div>
          <button class="btn pri block" id="set">${icon('gear', 'sm')}فتح شاشة التجهيز</button>`)
        : html`<div class="row nw">${icon('lock')}<div><h2>الحجب في تطبيق أندرويد</h2><p class="mut">المتصفح لا يستطيع إغلاق تطبيقات الهاتف. ثبّت تطبيق مدار لأندرويد ليعمل الحجب، وتنتقل قوائمك معك.</p></div></div>`}</section>

      <section class="card stack"><div class="row sb"><h2>المحجوبة افتراضياً</h2><span class="mut sm">${left > 0 ? `تستطيع إخراج ${left === 2 ? 'تطبيقين' : 'تطبيق واحد'}` : 'أخرجت الحد الأعلى'}</span></div>
        <p class="mut sm">إخراج تطبيق منها بـ${stars(FREE_PRICE)} ولمرة واحدة، وتطبيقان على الأكثر. تُخصم النجوم من رصيدك المتوفر فقط.</p>
        <div>${BLOCK.map(a => { const out = free.includes(a.k); return html`<div class="li">${icon(out ? 'eye' : 'ban')}<span class="grow">${a.name}<small>${out ? 'أخرجته من الحجب' : 'محجوب في التركيز العميق'}</small></span>${out ? html`<span class="tag">غير محجوب</span>` : left > 0 ? html`<button class="btn s" data-free="${a.k}">إخراج، ${stars(FREE_PRICE)}</button>` : html`<span class="tag b">محجوب</span>`}</div>`; })}</div></section>

      <section class="card stack"><div class="row sb"><h2>تطبيقات أضفتها</h2><span class="mut sm n">${extra.length}/${EXTRA_MAX}</span></div>
        ${extra.length ? html`<div>${extra.map(p => html`<div class="li">${icon('ban')}<span class="grow">${label(p)}${label(p) !== p ? html`<small dir="ltr">${p}</small>` : ''}</span><button class="ib" data-rm="${p}" aria-label="إزالة ${label(p)} من الحجب">${icon('x', 'sm')}</button></div>`)}</div>`
          : html`<p class="mut">لم تضف تطبيقات. أضف ما يشغلك عن الدراسة، كالألعاب أو يوتيوب.</p>`}
        ${native ? html`<button class="btn" id="add" ${extra.length >= EXTRA_MAX ? 'disabled' : ''}>${icon('plus', 'sm')}إضافة تطبيقات</button>` : html`<p class="note b">تختار التطبيقات من تطبيق أندرويد، لأن المتصفح لا يرى تطبيقات الهاتف.</p>`}</section></div>`);

    $('#set', root)?.addEventListener('click', () => focusSetup({ go: 'تم' }).then(status));
    $$('[data-free]', root).forEach(b => { b.onclick = async () => {
      const a = BLOCK.find(x => x.k === b.dataset.free);
      if ((S.me?.stars || 0) < FREE_PRICE) return toast(`تحتاج ${stars(FREE_PRICE)} ورصيدك ${stars(S.me?.stars || 0)}.`, true);
      if (!(await ask(`إخراج ${a.name} من الحجب؟`, `يُخصم ${stars(FREE_PRICE)}، ولا يُحجب ${a.name} في جلسات التركيز العميق بعد الآن. لا يمكن التراجع، لكن تستطيع إضافته يدوياً إلى «تطبيقات أضفتها».`, `إخراج بـ${stars(FREE_PRICE)}`))) return;
      busy(b, () => unblockApp(S.uid, a.k), `لم يعد ${a.name} محجوباً.`);
    }; });
    $$('[data-rm]', root).forEach(b => { b.onclick = () => busy(b, () => saveSetting({ blockExtra: extraApps().filter(p => p !== b.dataset.rm) })); });
    $('#add', root)?.addEventListener('click', pick);
  };

  async function pick() {
    const list = await busy($('#add', root), installedApps);
    if (!list) return;
    names = new Map(list.map(a => [a.pkg, a.label]));
    const fixed = new Set(BLOCK.filter(a => !freeApps().includes(a.k)).flatMap(a => a.pk));
    const mine = new Set(extraApps());
    const rows = list.filter(a => !fixed.has(a.pkg) && a.pkg !== 'com.x4xyv.madar');
    const d = sheet('إضافة تطبيقات للحجب', html`<label class="fld"><span>بحث</span><input type="search" id="q" placeholder="اسم التطبيق"></label>
      <div class="apps">${rows.map(a => html`<label class="li" data-n="${a.label.toLowerCase()} ${a.pkg}"><input type="checkbox" value="${a.pkg}" ${mine.has(a.pkg) ? 'checked' : ''}><span class="grow">${a.label}<small dir="ltr">${a.pkg}</small></span></label>`)}</div>
      <p class="mut sm" id="cnt"></p><button class="btn pri block" id="ok">حفظ</button>`);
    const boxes = $$('input[type=checkbox]', d), cnt = $('#cnt', d);
    const sel = () => boxes.filter(c => c.checked).map(c => c.value);
    const tell = () => { const n = sel().length; cnt.textContent = `المختارة ${n} من ${EXTRA_MAX}.`; boxes.forEach(c => { c.disabled = !c.checked && n >= EXTRA_MAX; }); };
    boxes.forEach(c => { c.onchange = tell; }); tell();
    $('#q', d).oninput = e => { const q = e.target.value.trim().toLowerCase(); $$('[data-n]', d).forEach(r => { r.hidden = !!q && !r.dataset.n.includes(q); }); };
    $('#ok', d).onclick = e => busy(e.currentTarget, async () => { await saveSetting({ blockExtra: sel().slice(0, EXTRA_MAX) }); d.close(); draw(); }, 'حُفظت قائمة الحجب.');
  }

  const status = async () => { const st = await focusState(), n = st.items.filter(i => !i.ok).length; if ((st.ready !== on1 || n !== left1) && alive()) { on1 = st.ready; left1 = n; draw(); } };
  draw();
  if (native) {
    status();
    // يعود الطالب من إعدادات الهاتف بعد تفعيل الخدمة، فنعيد الفحص
    const vis = () => { if (!document.hidden) status(); };
    document.addEventListener('visibilitychange', vis);
    off(() => document.removeEventListener('visibilitychange', vis));
    if (!names) installedApps().then(l => { names = new Map(l.map(a => [a.pkg, a.label])); if (alive()) draw(); }).catch(() => {});
  }
  off(on('me priv live', () => { if (!document.querySelector('dialog[open]')) draw(); }));
}
