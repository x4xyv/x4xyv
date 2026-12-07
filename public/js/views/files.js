import { S } from '../store.js';
import { files, shrink } from '../local.js';
import { OpError } from '../ops.js';
import { $, $$, html, put, head, empty, icon, busy, ask, sheet, dateStr, timeStr, form } from '../ui.js';
import { native, openFile } from '../native.js';

const KIND = { file: 'ملفات', photo: 'توثيق الدراسة', draw: 'رسومات' };
export default async function (root, [tab = 'file'], { off, alive }) {
  let urls = [];
  const free = () => { urls.forEach(u => URL.revokeObjectURL(u)); urls = []; };
  off(free);
  put(root, html`${head('ملفاتي', `تُحفظ على هذا الجهاز فقط ولا تُرفع إلى الإنترنت. ${native ? 'حذف التطبيق يحذفها.' : 'مسح بيانات المتصفح يحذفها.'}`)}<div class="seg">${Object.entries(KIND).map(([k, t]) => html`<a href="#/files/${k}" ${k === tab ? 'aria-current' : ''}>${t}</a>`)}</div>
    <div class="stack"><div class="row">${tab === 'draw' ? html`<button class="btn pri" id="dr">${icon('edit', 'sm')}رسم جديد</button>` : html`<label class="btn pri">${icon(tab === 'photo' ? 'camera' : 'plus', 'sm')}${tab === 'photo' ? 'التقط صورة' : 'إضافة PDF أو صورة'}<input type="file" hidden id="fi" accept="${tab === 'photo' ? 'image/*' : 'application/pdf,image/*'}" ${tab === 'photo' ? 'capture=environment' : 'multiple'}></label>`}</div><div id="c"></div></div>`);
  const show = f => {
    if (native && f.blob.type === 'application/pdf') { busy(null, () => openFile(/\.pdf$/i.test(f.name) ? f.name : `${f.name}.pdf`, f.blob).catch(e => { throw new OpError(e.code ? e.message : 'تعذر فتح الملف.'); })); return; }
    const u = URL.createObjectURL(f.blob);
    if (f.blob.type === 'application/pdf') { window.open(u, '_blank'); setTimeout(() => URL.revokeObjectURL(u), 60_000); return; }
    sheet(f.name, html`<img src="${u}" alt="${f.name}" style="width:100%;border-radius:12px">`, { wide: true }).addEventListener('close', () => URL.revokeObjectURL(u));
  };
  async function draw() {
    const all = (await files.all()).filter(f => f.uid === S.uid && f.kind === tab).sort((a, b) => b.at - a.at);
    if (!alive()) return;
    free();
    const thumb = f => { if (!f.blob.type.startsWith('image/')) return html`<span class="thumb">${icon('file')}</span>`; const u = URL.createObjectURL(f.blob); urls.push(u); return html`<img class="thumb" src="${u}" alt="">`; };
    put($('#c', root), all.length ? html`<div class="card">${all.map(f => html`<div class="li"><button class="row nw grow" data-o="${f.id}" style="text-align:start">${thumb(f)}<span class="grow"><b>${f.name}</b><small>${[f.subject, dateStr(f.at), timeStr(f.at)].filter(Boolean).join('، ')}</small></span></button><button class="ib" data-r="${f.id}" aria-label="تعديل الاسم">${icon('edit', 'sm')}</button><button class="ib" data-x="${f.id}" aria-label="حذف">${icon('trash', 'sm')}</button></div>`)}</div>`
      : empty(tab === 'photo' ? 'camera' : 'file', 'لا شيء هنا بعد', { file: 'أضف ملازمك وملخصاتك لتفتحها دون إنترنت.', photo: 'التقط صورة لدفترك أو مكتبك بعد كل جلسة، وراقب سجلك يكبر.', draw: 'ارسم مخططاً أو حل مسألة بإصبعك.' }[tab]));
    const F = id => all.find(f => f.id === id);
    $$('[data-o]', root).forEach(b => { b.onclick = () => show(F(b.dataset.o)); });
    $$('[data-r]', root).forEach(b => { b.onclick = () => { const f = F(b.dataset.r); form('تعديل الملف', [{ k: 'name', label: 'الاسم', max: 80, val: f.name }, { k: 'subject', label: 'المادة', max: 40, req: false, val: f.subject }], 'حفظ', async v => { await files.put({ ...f, ...v }); draw(); }); }; });
    $$('[data-x]', root).forEach(b => { b.onclick = async () => { if (await ask('حذف الملف؟', F(b.dataset.x).name, 'حذف', true)) { await files.del(b.dataset.x); draw(); } }; });
  }
  $('#fi', root)?.addEventListener('change', e => {
    const list = [...e.target.files]; e.target.value = '';
    busy(null, async () => {
      for (const f of list) {
        if (f.size > 60e6) throw new OpError('الملف أكبر من 60 ميغابايت.');
        await files.add(S.uid, tab === 'photo' ? await shrink(f) : f, tab === 'photo' ? `توثيق ${dateStr(Date.now())}` : f.name.slice(0, 80), tab, S.live?.subject || '');
      }
      draw();
    }, 'حُفظ على جهازك.');
  });
  $('#dr', root)?.addEventListener('click', () => board(draw));
  await draw();
}

function board(done) {
  const d = sheet('رسم جديد', html`<div class="stack"><canvas class="draw"></canvas><div class="row">${['#202833', '#c2362a', '#1769c2', '#157a4c'].map((c, i) => html`<button class="chip" data-c="${c}" aria-pressed="${!i}" aria-label="لون" style="background:${c};width:44px;padding:0"></button>`)}<button class="chip" data-c="erase" aria-pressed="false">ممحاة</button><button class="btn s" id="u">تراجع</button><button class="btn s" id="cl">مسح الكل</button><button class="btn pri s" id="sv">حفظ</button></div></div>`, { wide: true });
  const c = $('canvas', d), g = c.getContext('2d'), k = Math.min(2, devicePixelRatio || 1), lines = [];
  c.width = c.clientWidth * k; c.height = c.clientHeight * k;
  let color = '#202833', cur = null;
  const paint = () => {
    g.globalCompositeOperation = 'source-over'; g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.lineCap = g.lineJoin = 'round';
    for (const l of lines) { g.strokeStyle = l.c === 'erase' ? '#fff' : l.c; g.lineWidth = (l.c === 'erase' ? 26 : 3) * k; g.beginPath(); l.p.forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](x, y)); g.stroke(); }
  };
  const at = e => { const r = c.getBoundingClientRect(); return [(e.clientX - r.left) * k, (e.clientY - r.top) * k]; };
  c.onpointerdown = e => { c.setPointerCapture(e.pointerId); cur = { c: color, p: [at(e), at(e)] }; lines.push(cur); paint(); };
  c.onpointermove = e => { if (cur) { cur.p.push(at(e)); paint(); } };
  c.onpointerup = c.onpointercancel = () => { cur = null; };
  $$('[data-c]', d).forEach(b => { b.onclick = () => { color = b.dataset.c; $$('[data-c]', d).forEach(x => x.setAttribute('aria-pressed', x === b)); }; });
  $('#u', d).onclick = () => { lines.pop(); paint(); };
  $('#cl', d).onclick = () => { lines.length = 0; paint(); };
  $('#sv', d).onclick = e => busy(e.target, async () => { const b = await new Promise(r => c.toBlob(r, 'image/png')); await files.add(S.uid, b, `رسم ${dateStr(Date.now())}`, 'draw'); d.close(); done(); }, 'حُفظ الرسم.');
  paint();
}
