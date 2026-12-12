import { S, on, owns } from '../store.js';
import { R, plant, harvest, buy, today } from '../ops.js';
import { CROPS, FARM_DAILY_CAP, FARM_FREE_PLOTS, FARM_MAX_PLOTS, ITEM } from '../econ.js';
import { onSnapshot } from '../fb.js';
import { $, $$, html, put, raw, head, num, hm, bar, busy, sheet, stars, icon, toast } from '../ui.js';

// مراحل النمو بالترتيب، ونسبة الدراسة التي تبدأ عندها كل مرحلة
const STAGES = [['بذرة', 0], ['برعم', 0.15], ['شتلة', 0.4], ['إزهار', 0.75], ['ناضج', 1]];
const stageOf = g => (g >= 1 ? 4 : g >= 0.75 ? 3 : g >= 0.4 ? 2 : g >= 0.15 ? 1 : 0);
const growth = (f, p = S.me) => Math.max(0, Math.min(1, (p.totalSec - f.atSec) / (CROPS[f.crop].min * 60)));
const can3d = () => typeof window.WebGL2RenderingContext === 'function';

// نبتة ترسم نفسها بحسب مرحلة النمو 0..1 (للقائمة واختيار المحصول)
function art(k, g) {
  const c = CROPS[k], h = 14 + 52 * g, y = 92 - h, leaf = `hsl(${k === 'wheat' ? 48 : 130} 45% ${k === 'wheat' ? 52 : 42}%)`, fruit = `hsl(${c.hue} 75% 58%)`;
  let s = `<path d="M50 94V${y}" stroke="${k === 'palm' || k === 'pomegranate' ? '#8a5a34' : leaf}" stroke-width="${k === 'palm' || k === 'pomegranate' ? 4 + 4 * g : 3}" stroke-linecap="round"/>`;
  if (k === 'palm') for (const a of [-80, -45, -15, 15, 45, 80]) s += `<path d="M50 ${y}q${a / 4} ${-12 * g} ${a / 2.4 * g} ${8 * g}" stroke="${leaf}" stroke-width="4" fill="none" stroke-linecap="round"/>`;
  else if (k === 'pomegranate') s += `<circle cx="50" cy="${y}" r="${6 + 18 * g}" fill="${leaf}"/>`;
  else for (let i = 1; i <= 3; i++) if (g > i * .2) s += `<path d="M50 ${94 - h * i / 4}q-14-2-17-12q15 0 17 12m0 0q14-2 17-12q-15 0-17 12" fill="${leaf}"/>`;
  if (g >= .75) s += k === 'wheat' ? [0, 1, 2, 3].map(i => `<ellipse cx="${46 + (i % 2) * 8}" cy="${y + i * 6}" rx="4" ry="6" fill="${fruit}"/>`).join('') : k === 'rose' ? `<circle cx="50" cy="${y}" r="12" fill="${fruit}"/><path d="M44 ${y}q6-9 12 0q-6 7-12 0" fill="none" stroke="#fff6" stroke-width="2"/>` : [[-12, 4], [10, 0], [0, 14]].map(([dx, dy]) => `<circle cx="${50 + dx}" cy="${y + dy}" r="${k === 'palm' ? 4 : 6.500}" fill="${fruit}"/>`).join('');
  return raw(`<svg viewBox="0 0 100 96" aria-hidden="true">${s}</svg>`);
}

// خريطة صغيرة للمزرعة: الإحداثيات نفسها في farm3d.js (x و z مضروبة في 1.25 حول المركز)
const MAP = raw(`<svg viewBox="0 0 100 100" aria-hidden="true">
  <circle cx="50" cy="50" r="47" class="m-sea"/><circle cx="50" cy="50" r="45" class="m-land"/>
  <rect x="32" y="38" width="36" height="3" class="m-path"/><rect x="48.5" y="41" width="3" height="5" class="m-path"/>
  <g data-go="field"><rect x="37.7" y="45.7" width="24.6" height="13.5" rx="1.5" class="m-field"/><title>الحقل</title></g>
  <g data-go="barn"><rect x="26.5" y="30" width="9.5" height="7.5" rx="1" class="m-bld"/><title>الحظيرة</title></g>
  <g data-go="mill"><circle cx="68.7" cy="33.7" r="3" class="m-bld"/><title>الطاحونة</title></g>
  <g data-go="well"><circle cx="36.2" cy="63.7" r="2" class="m-bld"/><title>البئر</title></g>
  <g data-go="pond"><circle cx="65" cy="63.7" r="5.4" class="m-water"/><title>البركة</title></g>
  <g class="me"><path d="M0 9 L-5.5 -1 L5.5 -1 Z" class="m-view"/><circle r="2.2"/></g></svg>`);

export default async function (root, _a, { off }) {
  let plots = {}, farm = null, mode = can3d() && localStorage.getItem('farmView') !== 'list' ? '3d' : 'list', loading = false;
  const p0 = () => S.me, sold = () => (p0().farmDay === today() ? p0().farmSold : 0);
  const locked = n => !plots[n] && n > FARM_FREE_PLOTS && !owns(`farm_${n}`);

  put(root, html`${head('المزرعة', 'مزرعتك تنمو بساعات دراستك فقط. اضغط على أي قطعة لتزرعها أو تتابع نموها.')}
    <div class="stack lg">
      <div class="farm-top"><div class="fstat"><b class="n gold" id="fs1"></b><span>نجومك</span></div><div class="fstat"><b class="n" id="fs2"></b><span>مزروعة</span></div><div class="fstat"><b class="n" id="fs3"></b><span>بيع اليوم</span></div>
        ${can3d() ? html`<button class="btn s" id="fv"></button>` : ''}</div>
      <section class="farm3d hide" id="f3" aria-label="المزرعة ثلاثية الأبعاد"></section>
      <div class="plots hide" id="fl"></div>
      <section class="card stack"><h2>المحاصيل بالترتيب</h2><p class="mut">كل محصول يحتاج مقداراً من الدراسة لينضج، ويمر بخمس مراحل: ${STAGES.map(s => s[0]).join(' ← ')}. الجلسة التي تحفظها تسقي كل القطع المزروعة معاً.</p>
        <ol class="crop-ladder">${Object.entries(CROPS).map(([k, c], i) => html`<li><i class="n">${i + 1}</i><span class="cl-art">${art(k, 1)}</span><span class="grow"><b>${c.name}</b><small>ينضج بعد ${hm(c.min * 60)} دراسة</small></span><span class="cl-eco"><span class="tag">تزرعه بـ ${num(c.cost)}★</span><span class="tag g">تبيعه بـ ${num(c.value)}★</span></span></li>`)}</ol>
        <p class="mut sm">حد البيع ${num(FARM_DAILY_CAP)} نجمة في اليوم. ثلاث قطع مفتوحة من البداية، والبقية تفتحها بالنجوم.</p></section>
    </div>`);
  const box3 = $('#f3', root), list = $('#fl', root);

  function stats() {
    put($('#fs1', root), num(p0().stars)); put($('#fs2', root), `${Object.keys(plots).length} / ${FARM_MAX_PLOTS}`); put($('#fs3', root), `${num(sold())} / ${num(FARM_DAILY_CAP)}`);
    const fv = $('#fv', root);
    if (fv) put(fv, mode === '3d' ? html`${icon('list', 'sm')}عرض القائمة` : html`${icon('globe', 'sm')}العرض ثلاثي الأبعاد`);
  }
  const state = () => Array.from({ length: FARM_MAX_PLOTS }, (_, i) => {
    const n = i + 1, f = plots[n];
    if (locked(n)) return { lock: true, label: `مغلقة · ${num(ITEM[`farm_${n}`].price)}★`, cls: 'lock' };
    if (!f) return { label: 'ازرع هنا', cls: 'empty' };
    const c = CROPS[f.crop], g = growth(f);
    return { crop: f.crop, g, hue: c.hue, label: g >= 1 ? `${c.name} · احصد` : `${c.name} · ${Math.floor(g * 100)}%`, cls: g >= 1 ? 'ripe' : 'grow' };
  });

  // القائمة: للأجهزة التي لا تدعم العرض ثلاثي الأبعاد، ولمن يفضّلها
  function drawList() {
    const p = p0();
    put(list, html`${Array.from({ length: FARM_MAX_PLOTS }, (_, i) => {
      const n = i + 1, f = plots[n];
      if (locked(n)) { const it = ITEM[`farm_${n}`]; return html`<div class="plot lock"><span class="mut">قطعة ${n}</span>${icon('lock')}<footer><span>مغلقة</span><button class="btn s" data-b="${it.id}" ${p.stars < it.price ? 'disabled' : ''}>${stars(it.price)}</button></footer></div>`; }
      if (!f) return html`<div class="plot"><span class="mut">قطعة ${n} · أرض محروثة</span><footer><button class="btn s pri" data-p="${n}">ازرع</button></footer></div>`;
      const c = CROPS[f.crop], g = growth(f);
      return html`<button class="plot" data-o="${n}"><b class="nm">${c.name}</b>${art(f.crop, g)}<footer>${g >= 1 ? html`<span class="btn s pri" data-h="${n}">احصد وبع +${c.value}</span>` : html`${bar(g)}<span>${STAGES[stageOf(g)][0]} · بقي ${hm(c.min * 60 * (1 - g))}</span>`}</footer></button>`;
    })}`);
    $$('[data-b]', list).forEach(b => { b.onclick = () => openPlot(+b.dataset.b.split('_')[1]); });
    $$('[data-p]', list).forEach(b => { b.onclick = () => openPlot(+b.dataset.p); });
    $$('[data-o]', list).forEach(b => { b.onclick = () => openPlot(+b.dataset.o); });
  }

  function refresh() {
    if (!S.me) return;
    stats();
    if (mode === '3d' && farm) farm.update(state());
    if (mode === 'list') drawList();
  }

  // ورقة القطعة: فتحها أو زراعتها أو متابعة نموها أو حصادها
  function openPlot(n) {
    farm?.select(n); farm?.focusPlot(n);
    const p = p0(), f = plots[n];
    const done = () => { farm?.select(0); };
    if (locked(n)) {
      const it = ITEM[`farm_${n}`];
      const d = sheet(`القطعة ${n}`, html`<div class="stack"><p class="lead">قطعة مغلقة. افتحها مرة واحدة لتزرع فيها متى شئت.</p><p class="mut">رصيدك ${stars(p.stars)}.</p>
        <div class="row end"><button class="btn" data-close>رجوع</button><button class="btn pri" id="ob" ${p.stars < it.price ? 'disabled' : ''}>${icon('lock', 'sm')}افتحها بـ ${stars(it.price)}</button></div></div>`);
      d.addEventListener('close', done);
      $('#ob', d).onclick = async e => { if (await busy(e.currentTarget, () => buy(S.uid, it.id), 'فُتحت القطعة. ازرع فيها الآن.')) d.close(); };
      return;
    }
    if (!f) {
      const d = sheet(`ازرع القطعة ${n}`, html`<div class="stack"><p class="mut">اختر المحصول. يبدأ بذرةً وينمو مع كل جلسة دراسة تحفظها.</p>${Object.entries(CROPS).map(([k, c], i) => html`<button class="li crop-pick" data-c="${k}" ${p.stars < c.cost ? 'disabled' : ''}><span class="cp-art">${art(k, 1)}</span><span class="grow"><b>${i + 1}. ${c.name}</b><small>ينضج بعد ${hm(c.min * 60)} دراسة، ويباع بـ ${stars(c.value)}</small></span><span class="tag g">${stars(c.cost)}</span></button>`)}</div>`);
      d.addEventListener('close', done);
      $$('[data-c]', d).forEach(x => { x.onclick = async () => { if (await busy(x, () => plant(S.uid, String(n), x.dataset.c), 'زُرعت. ادرس لتنمو.')) d.close(); }; });
      return;
    }
    const c = CROPS[f.crop], g = growth(f), st = stageOf(g), left = Math.max(0, sold() >= FARM_DAILY_CAP ? 0 : FARM_DAILY_CAP - sold());
    const d = sheet(`${c.name} · القطعة ${n}`, html`<div class="stack"><div class="crop-now"><span class="cp-art lg">${art(f.crop, g)}</span><div class="grow"><b>${STAGES[st][0]}</b>${bar(g)}<small class="mut">${g >= 1 ? 'نضج المحصول، احصده وبعه.' : `بقي ${hm(c.min * 60 * (1 - g))} دراسة حتى ينضج.`}</small></div></div>
      <ol class="stages">${STAGES.map(([t], i) => html`<li class="${i < st ? 'done' : i === st ? 'now' : ''}"><i></i><span>${t}</span></li>`)}</ol>
      ${g >= 1 ? html`<p class="mut sm">بقي لك اليوم ${num(left)} نجمة من حد البيع.</p><div class="row end"><button class="btn" data-close>لاحقاً</button><button class="btn pri" id="hv">احصد وبع +${c.value}★</button></div>`
        : html`<p class="mut sm">كل جلسة دراسة تحفظها تقرّبه من النضج، ولا يذبل إن تأخرت.</p><div class="row end"><button class="btn" data-close>تم</button><a class="btn pri" href="#/timer">${icon('play', 'sm')}ابدأ جلسة</a></div>`}</div>`);
    d.addEventListener('close', done);
    $('#hv', d)?.addEventListener('click', async e => { if (await busy(e.currentTarget, () => harvest(S.uid, String(n)), r => `بعت المحصول مقابل ${stars(r)}.`)) d.close(); });
  }

  async function show3d() {
    if (farm || loading) return;
    loading = true;
    put(box3, html`<div class="f3-load"><span class="spin"></span>نجهّز المزرعة…</div>`);
    try {
      await Promise.race([document.fonts?.load?.('700 40px Alexandria'), new Promise(r => setTimeout(r, 1500))]).catch(() => {});
      const M3 = await import('../farm3d.js');
      if (mode !== '3d' || !root.isConnected) return;
      put(box3, html`<div class="f3-places" role="toolbar" aria-label="تنقّل إلى">${M3.PLACES.map(([id, t]) => html`<button class="chip" data-go="${id}">${t}</button>`)}</div>
        <div class="f3-tools" role="toolbar" aria-label="أدوات التنقل">
          <button class="ib" data-z="0.7" aria-label="تقريب">${icon('plus')}</button><button class="ib" data-z="1.4" aria-label="تبعيد">${icon('minus')}</button>
          <button class="ib" data-r="45" aria-label="تدوير يميناً">${icon('redo')}</button><button class="ib" data-r="-45" aria-label="تدوير يساراً">${icon('undo')}</button>
          <button class="ib" id="tour" aria-label="جولة تلقائية" aria-pressed="false">${icon('orbit')}</button><button class="ib" data-go="field" aria-label="العودة إلى الحقل">${icon('back')}</button></div>
        <div class="f3-map" title="الخريطة: اضغط على مكان للانتقال إليه">${MAP}</div>
        <div class="f3-sky" role="radiogroup" aria-label="مظهر السماء">${M3.SKIES.map(([k, t]) => html`<button class="chip" data-sky="${k}" role="radio" aria-checked="false">${t}</button>`)}</div>
        ${localStorage.getItem('farmHint') ? '' : html`<p class="f3-hint">اسحب لتدور حول المزرعة، وبإصبعين لتقرّب وتحرّك. اضغط على أي قطعة.</p>`}`);
      farm = M3.createFarm(box3, { onPlot: openPlot, reduce: matchMedia('(prefers-reduced-motion: reduce)').matches });
      $$('[data-go]', box3).forEach(b => { b.addEventListener('click', () => farm.go(b.dataset.go)); });
      // مظهر السماء يُحفظ على الجهاز
      const skyTo = k => { const v = farm.sky(k); localStorage.setItem('farmSky', v); $$('[data-sky]', box3).forEach(b => b.setAttribute('aria-checked', String(b.dataset.sky === v))); };
      $$('[data-sky]', box3).forEach(b => { b.onclick = () => skyTo(b.dataset.sky); });
      skyTo(localStorage.getItem('farmSky') || 'day');
      $$('[data-z]', box3).forEach(b => { b.onclick = () => farm.zoom(+b.dataset.z); });
      $$('[data-r]', box3).forEach(b => { b.onclick = () => farm.turn(+b.dataset.r); });
      const tb = $('#tour', box3);
      tb.onclick = () => tb.setAttribute('aria-pressed', String(farm.tour()));
      box3.addEventListener('tour', e => tb.setAttribute('aria-pressed', String(e.detail)));
      const hint = $('.f3-hint', box3);
      if (hint) { const bye = () => { hint.remove(); localStorage.setItem('farmHint', '1'); }; box3.addEventListener('pointerdown', bye, { once: true }); setTimeout(() => hint.classList.add('fade'), 7000); }
      refresh();
    } catch (e) {
      console.info('farm3d', e);
      farm?.dispose(); farm = null; mode = 'list'; box3.classList.add('hide'); list.classList.remove('hide');
      toast('تعذر تشغيل العرض ثلاثي الأبعاد على جهازك، فعرضنا القطع قائمة.', true);
      refresh();
    } finally { loading = false; }
  }
  function setMode(m) {
    mode = m; localStorage.setItem('farmView', m);
    box3.classList.toggle('hide', m !== '3d'); list.classList.toggle('hide', m !== 'list');
    if (m === '3d') show3d(); else { farm?.dispose(); farm = null; put(box3, ''); }
    refresh();
  }
  $('#fv', root)?.addEventListener('click', () => setMode(mode === '3d' ? 'list' : '3d'));
  off(() => { farm?.dispose(); farm = null; });

  setMode(mode);
  off(onSnapshot(R.subs(S.uid, 'farm'), s => { plots = Object.fromEntries(s.docs.map(d => [d.id, d.data()])); refresh(); }));
  off(on('me inv', refresh));
}
