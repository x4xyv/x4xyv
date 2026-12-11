import { S, on, saveSetting } from '../store.js';
import { LOOKS, LOOK, lookOf, DEFAULT_LOOK } from '../looks.js';
import { $, $$, html, put, head, icon, busy, sheet } from '../ui.js';
import { back } from '../parts.js';
import { applyTheme } from '../app.js';

// معاينة تُرسم بمتغيرات الثيم نفسه: البطاقة الرئيسية، أزرار الأقسام، بطاقة بزر، شريط التنقل
const preview = (id, big) => html`<span class="pv ${big ? 'big' : ''}" data-look="${id}" aria-hidden="true"><span class="pv-h"><i></i><span><u></u><u></u></span></span><span class="stack" style="gap:6px;align-content:start"><span class="pv-t"><i></i><i></i><i></i><i></i></span><span class="pv-c"><span><u></u><u></u></span><b>ابدأ</b></span>${big ? html`<span class="pv-c"><span><u></u><u></u></span></span><span class="pv-t"><i></i><i></i><i></i><i></i></span>` : ''}</span><span class="pv-n"><i></i><i></i><i></i><i></i><i></i></span></span>`;

const apply = id => busy(null, async () => { endTrial(); await saveSetting({ look: id }); }, `فُعّل ثيم ${LOOK[id].name}.`);

// التجربة تطبّق الثيم على التطبيق كله دون حفظ، مع شريط للاعتماد أو التراجع
function endTrial() {
  if (!S.trialLook) return;
  S.trialLook = null; $('#trial')?.remove(); applyTheme();
}
export function tryLook(id) {
  S.trialLook = id; applyTheme();
  $('#trial')?.remove();
  const bar = document.createElement('div');
  bar.id = 'trial'; bar.setAttribute('role', 'status');
  put(bar, html`<span class="grow">تجربة ثيم <b>${LOOK[id].name}</b>. تنقّل في التطبيق لتراه.</span><button class="btn s pri" data-ok>اعتماد</button><button class="btn s" data-no>إنهاء</button>`);
  document.body.append(bar);
  $('[data-ok]', bar).onclick = () => apply(id);
  $('[data-no]', bar).onclick = () => { endTrial(); location.hash = '#/themes'; };
  location.hash = '#/';
}

export default async function (root, _a, { off }) {
  const draw = () => {
    const cur = lookOf(S.priv?.settings);
    put(root, html`${back('#/me', 'حسابي')}${head('الثيمات', 'كل الثيمات مجانية. جرّب أي ثيم على التطبيق كله قبل اعتماده.', cur !== DEFAULT_LOOK ? html`<button class="btn s" id="def">العودة إلى الافتراضي</button>` : '')}
      <div class="looks">${LOOKS.map(l => html`<button class="lk" data-id="${l.id}" aria-pressed="${l.id === cur}" aria-label="${l.name}">${l.id === cur ? html`<span class="tag g">${icon('check', 'sm')}مفعّل</span>` : ''}${preview(l.id)}<b>${l.name}</b><small class="ltr">${l.en}</small><small>${l.desc} ${l.dark ? 'داكن.' : 'فاتح.'}</small></button>`)}</div>`);
    $('#def', root)?.addEventListener('click', () => apply(DEFAULT_LOOK));
    $$('.lk', root).forEach(b => {
      b.onclick = () => {
        const l = LOOK[b.dataset.id], on = l.id === cur;
        const d = sheet(l.name, html`<div class="stack">${preview(l.id, true)}<p class="mut">${l.desc} <bdi class="ltr">${l.en}</bdi></p>
          <div class="row end"><button class="btn" data-try>${icon('eye', 'sm')}تجربة على التطبيق</button><button class="btn pri" data-apply ${on ? 'disabled' : ''}>${on ? 'مفعّل' : 'تطبيق الثيم'}</button></div></div>`);
        $('[data-try]', d).onclick = () => { d.close(); tryLook(l.id); };
        $('[data-apply]', d).onclick = () => { d.close(); apply(l.id); };
      };
    });
  };
  draw();
  off(on('priv', draw));
}
