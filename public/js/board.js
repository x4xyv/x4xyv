// لوحة الرسم: قلم وتظليل وممحاة وأشكال وملصقات ونص، بأزرار كبيرة أسفل الشاشة تناسب الإصبع.
// الرسم طبقة فوق الخلفية (ورقة أو صورة)، فالممحاة لا تمسح الصورة، وكل خطوة قابلة للتراجع والإعادة.
import { $, $$, html, raw, put, icon, toast, form } from './ui.js';
import { owns } from './store.js';

const COLORS = ['#1C2430', '#0B7A45', '#3DFF8B', '#1769C2', '#C23A48', '#F29F05', '#8E44AD', '#FFFFFF'];
const SIZES = [[3, 'رفيع'], [7, 'متوسط'], [14, 'عريض'], [26, 'عريض جداً']];
const SHAPES = [['line', 'خط'], ['arrow', 'سهم'], ['rect', 'مستطيل'], ['ellipse', 'دائرة'], ['tri', 'مثلث'], ['diamond', 'معيّن'], ['star', 'نجمة'], ['bubble', 'فقاعة كلام']];
const STICKERS = {
  'وجوه': ['😀', '😁', '😂', '🙂', '😉', '😍', '🤩', '😎', '🤔', '😮', '😴', '🥳', '😅', '😢', '😡', '🤯'],
  'دراسة': ['📚', '📝', '✏️', '📐', '📏', '🧪', '🧮', '🔬', '💡', '📌', '🎯', '⏰', '🗓️', '🏆', '🎓', '🧠'],
  'رموز': ['✅', '❌', '⭐', '🔥', '💯', '❤️', '👍', '👏', '🙏', '💪', '❓', '❗', '➡️', '⬅️', '⬆️', '⬇️'],
};
const PAPERS = [['plain', 'أبيض'], ['lines', 'مسطّر'], ['grid', 'مربعات'], ['dots', 'نقاط']];
// حزم المتجر: تظهر لمن اشتراها. الوسوم تُرسم كبطاقة ملونة، والرموز الرياضية بلون القلم.
const PACKS = {
  bp_tags: ['وسوم المذاكرة', ['مهم', 'راجع', 'احفظ', 'سؤال', 'قاعدة', 'مثال', 'ملاحظة', 'امتحان'].map(t => 'tag:' + t)],
  bp_sci: ['العلوم', ['⚛️', '🧬', '🔭', '🧲', '⚗️', '🧫', '🦠', '🌡️', '🔋', '⚡', '💧', '🌱', '🪐', '🌍', '🌋', '🧊']],
  bp_math: ['الرياضيات', ['π', '∑', '√', '∞', '∫', '≠', '≤', '≥', '±', '÷', '×', 'Δ', 'θ', 'α', 'β', '%'].map(t => 'math:' + t)],
};
const TAG_C = { 'مهم': '#C23A48', 'راجع': '#1769C2', 'احفظ': '#0B7A45', 'سؤال': '#F29F05', 'قاعدة': '#8E44AD', 'مثال': '#0E7C86', 'ملاحظة': '#172029', 'امتحان': '#B9851A' };
const PAPERS_PRO = [['cornell', 'كورنيل'], ['eng', 'هندسي'], ['mind', 'خريطة ذهنية']];
const label = ch => ch.replace(/^(tag|math):/, '');
const chip = (ch, attrs = '') => (ch.startsWith('tag:') ? html`<button class="bd-tag" ${raw(attrs)} style="--c:${TAG_C[label(ch)]}">${label(ch)}</button>` : ch.startsWith('math:') ? html`<button class="bd-math" ${raw(attrs)}>${label(ch)}</button>` : html`<button ${raw(attrs)}>${ch}</button>`);
const TOOLS = [['pen', 'pen', 'قلم'], ['marker', 'marker', 'تظليل'], ['eraser', 'eraser', 'ممحاة'], ['shape', 'shapes', 'أشكال'], ['sticker', 'smile', 'ملصقات'], ['text', 'text', 'نص']];

/** يفتح اللوحة. bg: صورة Blob للرسم عليها (اختياري). يعيد Blob الصورة النهائية أو null. */
export function board({ title = 'رسم جديد', bg = null } = {}) {
  return new Promise(async res => {
    let img = null;
    if (bg) { try { img = await createImageBitmap(bg); } catch { toast('تعذر فتح الصورة.', true); res(null); return; } }
    const k = img ? Math.min(1, 1600 / Math.max(img.width, img.height)) : 1;
    const W = img ? Math.round(img.width * k) : 1080, H = img ? Math.round(img.height * k) : 1440;
    const st = { tool: 'pen', color: COLORS[0], size: 7, shape: 'arrow', sticker: '⭐', fill: false, paper: img ? 'image' : 'plain' };
    const ops = [], undone = [];
    let done = false, cur = null;

    const d = document.createElement('dialog');
    d.className = 'board';
    put(d, html`<header class="bd-bar">
        <button class="ib" data-close aria-label="إغلاق">${icon('x')}</button><b class="grow">${title}</b>
        <button class="ib" id="un" aria-label="تراجع" disabled>${icon('undo')}</button><button class="ib" id="re" aria-label="إعادة" disabled>${icon('redo')}</button>
        ${img ? '' : html`<button class="ib" id="pp" aria-label="نوع الورقة">${icon('grid')}</button>`}
        <button class="btn pri s" id="sv">${icon('check', 'sm')}حفظ</button></header>
      <div class="bd-stage"><div class="bd-sheet"><canvas class="bd-bg"></canvas><canvas class="bd-ink"></canvas></div></div>
      <div class="bd-pop hide" id="pop"></div>
      <footer class="bd-tools"><div class="bd-ctx" id="ctx"></div>
        <div class="bd-main" role="toolbar" aria-label="أدوات الرسم">${TOOLS.map(([t, ic, l]) => html`<button data-t="${t}" aria-pressed="${t === st.tool ? 'true' : 'false'}">${icon(ic)}<span>${l}</span></button>`)}</div></footer>`);
    document.body.append(d);
    const bgc = $('.bd-bg', d), ink = $('.bd-ink', d), sheetEl = $('.bd-sheet', d), stage = $('.bd-stage', d);
    for (const c of [bgc, ink]) { c.width = W; c.height = H; }
    const g = ink.getContext('2d'), gb = bgc.getContext('2d');
    // ما اكتمل من الرسم في لوحة مخبّأة، فلا نعيد رسم كل شيء مع كل حركة إصبع
    const cache = document.createElement('canvas'); cache.width = W; cache.height = H;
    const gc = cache.getContext('2d');

    // ---- الخلفية ----
    function paper() {
      gb.fillStyle = '#FFFDF8'; gb.fillRect(0, 0, W, H);
      if (img) { gb.drawImage(img, 0, 0, W, H); return; }
      gb.strokeStyle = 'rgba(23,32,41,.13)'; gb.fillStyle = 'rgba(23,32,41,.22)'; gb.lineWidth = 2;
      const step = 54;
      if (st.paper === 'lines') { for (let y = step * 2; y < H; y += step) { gb.beginPath(); gb.moveTo(0, y); gb.lineTo(W, y); gb.stroke(); } gb.strokeStyle = 'rgba(194,58,72,.35)'; gb.beginPath(); gb.moveTo(W - 90, 0); gb.lineTo(W - 90, H); gb.stroke(); }
      if (st.paper === 'grid') { for (let y = step; y < H; y += step) { gb.beginPath(); gb.moveTo(0, y); gb.lineTo(W, y); gb.stroke(); } for (let x = step; x < W; x += step) { gb.beginPath(); gb.moveTo(x, 0); gb.lineTo(x, H); gb.stroke(); } }
      if (st.paper === 'dots') for (let y = step; y < H; y += step) for (let x = step; x < W; x += step) { gb.beginPath(); gb.arc(x, y, 2.6, 0, 7); gb.fill(); }
      const line = (x1, y1, x2, y2) => { gb.beginPath(); gb.moveTo(x1, y1); gb.lineTo(x2, y2); gb.stroke(); };
      const note = (t, x, y) => { gb.save(); gb.font = '600 26px "IBM Plex Sans Arabic", system-ui, sans-serif'; gb.direction = 'rtl'; gb.textAlign = 'right'; gb.fillStyle = 'rgba(11,122,69,.55)'; gb.fillText(t, x, y); gb.restore(); };
      if (st.paper === 'cornell') { // عمود الكلمات المفتاحية يميناً، والخلاصة أسفل
        const cx = W - 300, sy = H - 300;
        for (let y = 150; y < sy; y += step) line(0, y, W, y);
        gb.strokeStyle = 'rgba(11,122,69,.55)'; gb.lineWidth = 3;
        line(0, 110, W, 110); line(cx, 110, cx, sy); line(0, sy, W, sy);
        note('العنوان والتاريخ', W - 30, 70); note('الكلمات المفتاحية', W - 30, 150); note('الملاحظات', cx - 30, 150); note('الخلاصة', W - 30, sy + 46);
      }
      if (st.paper === 'eng') { // ورق هندسي: خطوط دقيقة كل 18 وأعرض كل 90
        for (let k = 18, i = 1; k < Math.max(W, H); k += 18, i++) { gb.lineWidth = i % 5 ? 1 : 2.4; gb.strokeStyle = i % 5 ? 'rgba(23,105,194,.14)' : 'rgba(23,105,194,.32)'; if (k < H) line(0, k, W, k); if (k < W) line(k, 0, k, H); }
      }
      if (st.paper === 'mind') { // فكرة رئيسية في الوسط وستة فروع
        const cx = W / 2, cy = H / 2;
        gb.setLineDash([14, 12]); gb.strokeStyle = 'rgba(11,122,69,.4)'; gb.lineWidth = 3;
        for (let i = 0; i < 6; i++) {
          const a = -Math.PI / 2 + i * Math.PI / 3, x = cx + Math.cos(a) * 380, y = cy + Math.sin(a) * 470;
          line(cx + Math.cos(a) * 170, cy + Math.sin(a) * 110, x - Math.cos(a) * 120, y - Math.sin(a) * 70);
          gb.beginPath(); gb.ellipse(x, y, 130, 74, 0, 0, 7); gb.stroke();
        }
        gb.setLineDash([]); gb.lineWidth = 4; gb.strokeStyle = 'rgba(11,122,69,.6)';
        gb.beginPath(); gb.ellipse(cx, cy, 190, 112, 0, 0, 7); gb.stroke();
        gb.save(); gb.font = '600 30px "IBM Plex Sans Arabic", system-ui, sans-serif'; gb.textAlign = 'center'; gb.fillStyle = 'rgba(11,122,69,.45)'; gb.fillText('الفكرة الرئيسية', cx, cy + 10); gb.restore();
      }
    }

    // ---- الرسم ----
    function stroke(c, o) {
      const p = o.pts;
      c.save();
      c.lineCap = c.lineJoin = 'round'; c.lineWidth = o.size; c.strokeStyle = o.color;
      if (o.tool === 'marker') { c.globalAlpha = .35; c.lineCap = 'butt'; c.lineWidth = o.size * 2.4; }
      if (o.tool === 'eraser') { c.globalCompositeOperation = 'destination-out'; c.strokeStyle = '#000'; c.lineWidth = o.size * 2.6; }
      c.beginPath(); c.moveTo(p[0][0], p[0][1]);
      if (p.length < 3) c.lineTo(p.at(-1)[0] + .01, p.at(-1)[1]);
      // منحنيات بين منتصفات النقاط حتى يبدو الخط ناعماً مهما كانت حركة الإصبع
      for (let i = 1; i < p.length - 1; i++) c.quadraticCurveTo(p[i][0], p[i][1], (p[i][0] + p[i + 1][0]) / 2, (p[i][1] + p[i + 1][1]) / 2);
      if (p.length >= 3) c.lineTo(p.at(-1)[0], p.at(-1)[1]);
      c.stroke(); c.restore();
    }
    function shape(c, o) {
      const [x1, y1] = o.a, [x2, y2] = o.b, x = Math.min(x1, x2), y = Math.min(y1, y2), w = Math.abs(x2 - x1), h = Math.abs(y2 - y1), cx = x + w / 2, cy = y + h / 2;
      c.save(); c.lineWidth = o.size; c.strokeStyle = o.color; c.fillStyle = o.color; c.lineCap = c.lineJoin = 'round';
      c.beginPath();
      if (o.kind === 'line' || o.kind === 'arrow') {
        c.moveTo(x1, y1); c.lineTo(x2, y2);
        if (o.kind === 'arrow') { const an = Math.atan2(y2 - y1, x2 - x1), L = Math.max(18, o.size * 4); c.moveTo(x2, y2); c.lineTo(x2 - L * Math.cos(an - .45), y2 - L * Math.sin(an - .45)); c.moveTo(x2, y2); c.lineTo(x2 - L * Math.cos(an + .45), y2 - L * Math.sin(an + .45)); }
        c.stroke(); c.restore(); return;
      }
      if (o.kind === 'rect') c.roundRect ? c.roundRect(x, y, w, h, Math.min(18, w / 4, h / 4)) : c.rect(x, y, w, h);
      if (o.kind === 'ellipse') c.ellipse(cx, cy, w / 2 || .1, h / 2 || .1, 0, 0, 7);
      if (o.kind === 'tri') { c.moveTo(cx, y); c.lineTo(x + w, y + h); c.lineTo(x, y + h); c.closePath(); }
      if (o.kind === 'diamond') { c.moveTo(cx, y); c.lineTo(x + w, cy); c.lineTo(cx, y + h); c.lineTo(x, cy); c.closePath(); }
      if (o.kind === 'star') for (let i = 0; i <= 10; i++) { const r = i % 2 ? .42 : 1, a = -Math.PI / 2 + (i * Math.PI) / 5; c[i ? 'lineTo' : 'moveTo'](cx + (w / 2) * r * Math.cos(a), cy + (h / 2) * r * Math.sin(a)); }
      if (o.kind === 'bubble') { const r = Math.min(24, w / 5, h / 5), bh = h * .78; c.moveTo(x + r, y); c.lineTo(x + w - r, y); c.quadraticCurveTo(x + w, y, x + w, y + r); c.lineTo(x + w, y + bh - r); c.quadraticCurveTo(x + w, y + bh, x + w - r, y + bh); c.lineTo(x + w * .38, y + bh); c.lineTo(x + w * .2, y + h); c.lineTo(x + w * .24, y + bh); c.lineTo(x + r, y + bh); c.quadraticCurveTo(x, y + bh, x, y + bh - r); c.lineTo(x, y + r); c.quadraticCurveTo(x, y, x + r, y); }
      if (o.fill) { c.globalAlpha = .9; c.fill(); } else c.stroke();
      c.restore();
    }
    const FONT = s => `${s}px "IBM Plex Sans Arabic", system-ui, "Noto Color Emoji", sans-serif`;
    function stamp(c, o) {
      c.save(); c.textAlign = 'center'; c.textBaseline = 'middle';
      if (o.ch.startsWith('tag:')) {
        const t = label(o.ch), s = o.s * 0.42, bg = TAG_C[t] || '#0B7A45';
        c.font = `700 ${FONT(s)}`; c.direction = 'rtl';
        const w = c.measureText(t).width + s * 1.6, h = s * 1.9;
        c.fillStyle = bg; c.beginPath();
        if (c.roundRect) c.roundRect(o.x - w / 2, o.y - h / 2, w, h, h / 2); else c.rect(o.x - w / 2, o.y - h / 2, w, h);
        c.fill();
        c.fillStyle = bg === '#F29F05' ? '#1C2430' : '#FFFFFF'; c.fillText(t, o.x, o.y + s * 0.06);
      } else if (o.ch.startsWith('math:')) {
        c.font = `700 ${o.s}px Alexandria, "IBM Plex Sans Arabic", serif`; c.fillStyle = o.color || '#1C2430'; c.fillText(label(o.ch), o.x, o.y);
      } else { c.font = FONT(o.s); c.fillText(o.ch, o.x, o.y); }
      c.restore();
    }
    function text(c, o) {
      c.save(); c.font = `600 ${FONT(o.s)}`; c.direction = 'rtl'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = o.color;
      const lines = o.text.split('\n');
      lines.forEach((l, i) => { const y = o.y + (i - (lines.length - 1) / 2) * o.s * 1.3; if (o.color === '#FFFFFF') { c.lineWidth = o.s / 6; c.strokeStyle = '#1C2430'; c.strokeText(l, o.x, y); } c.fillText(l, o.x, y); });
      c.restore();
    }
    const one = (c, o) => (o.t === 'stroke' ? stroke(c, o) : o.t === 'shape' ? shape(c, o) : o.t === 'stamp' ? stamp(c, o) : text(c, o));
    function rebuild() { gc.clearRect(0, 0, W, H); ops.forEach(o => one(gc, o)); show(); }
    function show() { g.clearRect(0, 0, W, H); g.drawImage(cache, 0, 0); if (cur) one(g, cur); }
    const sync = () => { $('#un', d).disabled = !ops.length; $('#re', d).disabled = !undone.length; };
    const commit = o => { ops.push(o); undone.length = 0; one(gc, o); show(); sync(); };

    // ---- اللمس ----
    const at = e => { const r = ink.getBoundingClientRect(); return [((e.clientX - r.left) * W) / r.width, ((e.clientY - r.top) * H) / r.height]; };
    let pid = null;
    ink.onpointerdown = e => {
      if (pid !== null) return; // إصبع ثانٍ لا يرسم
      const p = at(e);
      if (st.tool === 'sticker') { commit({ t: 'stamp', ch: st.sticker, color: st.color, x: p[0], y: p[1], s: st.size * 9 + 40 }); return; }
      if (st.tool === 'text') { write(p); return; }
      pid = e.pointerId; ink.setPointerCapture(pid);
      cur = st.tool === 'shape' ? { t: 'shape', kind: st.shape, color: st.color, size: Math.max(3, st.size), fill: st.fill, a: p, b: p } : { t: 'stroke', tool: st.tool, color: st.color, size: st.size, pts: [p] };
      show();
    };
    ink.onpointermove = e => {
      if (e.pointerId !== pid || !cur) return;
      for (const ev of e.getCoalescedEvents?.() || [e]) { const p = at(ev); if (cur.t === 'shape') cur.b = p; else cur.pts.push(p); }
      show();
    };
    ink.onpointerup = ink.onpointercancel = e => {
      if (e.pointerId !== pid) return;
      pid = null;
      const o = cur; cur = null;
      if (o && (o.t === 'stroke' || Math.hypot(o.b[0] - o.a[0], o.b[1] - o.a[1]) > 6)) commit(o); else show();
    };
    function write(p) {
      form('نص على الرسم', [{ k: 'text', label: 'النص', type: 'area', rows: 3, max: 200, ph: 'اكتب ما تريد إضافته' }], 'إضافة', async v => { if (v.text) commit({ t: 'text', text: v.text, x: p[0], y: p[1], s: st.size * 3 + 26, color: st.color }); });
    }

    // ---- الأدوات ----
    const pop = $('#pop', d);
    const closePop = () => pop.classList.add('hide');
    function ctx() {
      const t = st.tool, sizes = SIZES.map(([s, l]) => html`<button class="bd-size" data-s="${s}" aria-label="${l}" aria-pressed="${s === st.size ? 'true' : 'false'}"><i style="width:${Math.min(26, s + 4)}px;height:${Math.min(26, s + 4)}px"></i></button>`);
      const colors = COLORS.map(c => html`<button class="bd-sw" data-c="${c}" aria-label="لون" aria-pressed="${c === st.color ? 'true' : 'false'}" style="--c:${c}"></button>`);
      put($('#ctx', d), html`${t === 'shape' ? html`<button class="bd-pick" id="pk">${shapeIcon(st.shape)}<span>${SHAPES.find(s => s[0] === st.shape)[1]}</span></button><button class="bd-fill" id="fl" aria-pressed="${st.fill ? 'true' : 'false'}">${st.fill ? 'مصمت' : 'إطار'}</button>` : ''}
        ${t === 'sticker' ? html`<button class="bd-pick" id="pk"><span class="bd-emo">${label(st.sticker)}</span><span>اختر ملصقاً</span></button>` : ''}
        ${t === 'eraser' || (t === 'sticker' && !st.sticker.startsWith('math:')) ? '' : html`<div class="bd-row">${colors}</div>`}<div class="bd-row">${sizes}</div>`);
      $$('[data-c]', d).forEach(b => { b.onclick = () => { st.color = b.dataset.c; ctx(); }; });
      $$('[data-s]', d).forEach(b => { b.onclick = () => { st.size = +b.dataset.s; ctx(); }; });
      $('#fl', d)?.addEventListener('click', () => { st.fill = !st.fill; ctx(); });
      $('#pk', d)?.addEventListener('click', () => (pop.classList.contains('hide') ? (t === 'shape' ? shapes() : stickers()) : closePop()));
    }
    function shapes() {
      put(pop, html`<div class="bd-grid">${SHAPES.map(([k, l]) => html`<button data-sh="${k}" aria-pressed="${k === st.shape ? 'true' : 'false'}">${shapeIcon(k)}<span>${l}</span></button>`)}</div>`);
      pop.classList.remove('hide');
      $$('[data-sh]', pop).forEach(b => { b.onclick = () => { st.shape = b.dataset.sh; closePop(); ctx(); }; });
    }
    function stickers() {
      const mine = Object.entries(PACKS).filter(([id]) => owns(id)).map(([, g2]) => g2), more = Object.entries(PACKS).filter(([id]) => !owns(id)).map(([, [n]]) => n);
      put(pop, html`${[...mine, ...Object.entries(STICKERS)].map(([g2, list]) => html`<h4>${g2}</h4><div class="bd-emos">${list.map(e => chip(e, `data-e="${e}"`))}</div>`)}<p class="mut sm">اضغط على الرسم حيث تريد وضع الملصق. الحجم من الأزرار أسفل.</p>${more.length ? html`<p class="mut sm">${icon('lock', 'sm')} حزم إضافية في المتجر، قسم أدوات الدراسة: ${more.join('، ')}.</p>` : ''}`);
      pop.classList.remove('hide');
      $$('[data-e]', pop).forEach(b => { b.onclick = () => { st.sticker = b.dataset.e; closePop(); ctx(); }; });
    }
    $$('[data-t]', d).forEach(b => {
      b.onclick = () => {
        st.tool = b.dataset.t; closePop();
        $$('[data-t]', d).forEach(x => x.setAttribute('aria-pressed', x === b ? 'true' : 'false'));
        if (st.tool === 'shape') shapes(); else if (st.tool === 'sticker') stickers();
        if (st.tool === 'text') toast('اضغط على الرسم حيث تريد الكتابة.');
        ctx();
      };
    });
    $('#un', d).onclick = () => { if (ops.length) { undone.push(ops.pop()); rebuild(); sync(); } };
    $('#re', d).onclick = () => { if (undone.length) { ops.push(undone.pop()); rebuild(); sync(); } };
    $('#pp', d)?.addEventListener('click', () => {
      put(pop, html`<div class="bd-grid">${[...PAPERS, ...(owns('bp_paper') ? PAPERS_PRO : [])].map(([k, l]) => html`<button data-p="${k}" aria-pressed="${k === st.paper ? 'true' : 'false'}"><i class="bd-paper p-${k}"></i><span>${l}</span></button>`)}</div>${owns('bp_paper') ? '' : html`<p class="mut sm">${icon('lock', 'sm')} ورق كورنيل والهندسي والخريطة الذهنية في المتجر، حزمة «أوراق الدراسة».</p>`}`);
      pop.classList.toggle('hide');
      $$('[data-p]', pop).forEach(b => { b.onclick = () => { st.paper = b.dataset.p; paper(); closePop(); }; });
    });

    // ---- المقاس على الشاشة ----
    const fit = () => { const r = stage.getBoundingClientRect(), s = Math.min((r.width - 16) / W, (r.height - 16) / H); sheetEl.style.width = `${W * s}px`; sheetEl.style.height = `${H * s}px`; };
    const ro = new ResizeObserver(fit); ro.observe(stage);

    // ---- الحفظ والإغلاق ----
    const finish = async () => {
      const out = document.createElement('canvas'); out.width = W; out.height = H;
      const o = out.getContext('2d'); o.drawImage(bgc, 0, 0); o.drawImage(cache, 0, 0);
      done = true;
      res(await new Promise(r => out.toBlob(r, img ? 'image/jpeg' : 'image/png', .9)));
      d.close();
    };
    $('#sv', d).onclick = () => { if (!ops.length) { toast('ارسم شيئاً أولاً.', true); return; } finish(); };
    d.addEventListener('cancel', e => { if (ops.length && !done) { e.preventDefault(); leave(); } });
    d.addEventListener('click', e => { if (e.target.closest('[data-close]')) { if (ops.length) leave(); else d.close(); } });
    function leave() {
      put(pop, html`<div class="bd-leave"><b>الخروج دون حفظ؟</b><p>سيضيع ما رسمته.</p><div class="row"><button class="btn danger s" id="lv">خروج دون حفظ</button><button class="btn pri s" id="ls">حفظ</button><button class="btn s" id="lc">متابعة الرسم</button></div></div>`);
      pop.classList.remove('hide');
      $('#lv', pop).onclick = () => { done = true; d.close(); };
      $('#ls', pop).onclick = finish;
      $('#lc', pop).onclick = closePop;
    }
    // بعد الحفظ وصلت الصورة فعلاً، فلا أثر لهذا
    d.addEventListener('close', () => { ro.disconnect(); img?.close?.(); d.remove(); res(null); });
    d.showModal();
    paper(); ctx(); sync(); fit();
  });
}

function shapeIcon(k) {
  const P = {
    line: '<path d="M5 19L19 5"/>', arrow: '<path d="M5 19L19 5M10 5h9v9"/>', rect: '<rect x="4" y="6" width="16" height="12" rx="2"/>', ellipse: '<ellipse cx="12" cy="12" rx="8" ry="7"/>',
    tri: '<path d="M12 4l8 15H4z"/>', diamond: '<path d="M12 3l8 9-8 9-8-9z"/>', star: '<path d="M12 3l2.700 5.700 6.300.8-4.600 4.300 1.200 6.200L12 17l-5.600 3 1.200-6.200L3 9.500l6.300-.8z"/>',
    bubble: '<path d="M4 5h16v10H10l-4 4v-4H4z"/>',
  };
  return raw(`<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">${P[k]}</svg>`);
}
