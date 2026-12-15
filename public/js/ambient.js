// أصوات التركيز: تُولَّد بالكامل بـ Web Audio دون ملفات صوتية، فلا تزيد حجم التطبيق ولا تحتاج اتصالاً.
// «هدوء» مجاني للجميع، والبقية من المتجر. يتوقف الصوت مع انتهاء الجلسة أو عند تشغيل فيديو.
import { S, on, owns, setting } from './store.js';

export const AMBIENT = [
  { id: 'calm', name: 'هدوء', desc: 'هدير ناعم يحجب الأصوات المتقطعة من حولك.' },
  { id: 'snd_rain', name: 'مطر خفيف', desc: 'زخات مطر هادئة على النافذة.' },
  { id: 'snd_waves', name: 'موج البحر', desc: 'موج يأتي ويذهب ببطء، يساعد على تنظيم النفَس.' },
  { id: 'snd_fire', name: 'موقد دافئ', desc: 'طقطقة حطب وهدير نار منخفض.' },
];
export const canPlay = id => id === 'calm' || isMine(id) || owns(id);

// أصوات الطالب من هاتفه: كل ملف يُحفظ على الجهاز نفسه (IndexedDB) ولا يُرفع إلى أي مكان،
// وقائمتها (المعرّف والاسم) في localStorage. المعرّف يبدأ بـ u: ليتميز عن أصوات التطبيق.
const LKEY = 'madar.sounds';
export const isMine = id => typeof id === 'string' && id.startsWith('u:');
const idb = () => new Promise((ok, no) => { const r = indexedDB.open('madar-files', 1); r.onupgradeneeded = () => r.result.createObjectStore('f'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
const idbDo = async (mode, fn) => { const d = await idb(); return new Promise((ok, no) => { const q = fn(d.transaction('f', mode).objectStore('f')); q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error); }); };
/** أصوات الطالب المحفوظة: [{ id, name }] */
export function mySounds() {
  try {
    const l = JSON.parse(localStorage.getItem(LKEY) || '[]');
    // ملف واحد من النسخة 2.9.2 ينتقل إلى القائمة
    const old = localStorage.getItem('madar.ambMine');
    if (old) { localStorage.removeItem('madar.ambMine'); idbDo('readonly', st => st.get('ambient')).then(b => b && idbDo('readwrite', st => st.put(b, 'u:old'))).catch(() => {}); l.unshift({ id: 'u:old', name: old }); localStorage.setItem(LKEY, JSON.stringify(l)); }
    return Array.isArray(l) ? l : [];
  } catch { return []; }
}
const keep = l => localStorage.setItem(LKEY, JSON.stringify(l));
export const soundName = id => (isMine(id) ? mySounds().find(x => x.id === id)?.name || 'صوتي' : AMBIENT.find(a => a.id === id)?.name || '');
/** يفتح اختيار ملف صوتي ويضيفه للقائمة. يعيد المعرّف، أو 'big' للملف الكبير، أو 'bad' إن تعذر الحفظ، أو '' إن أُلغي. */
export function addSound() {
  return new Promise(res => {
    const i = document.createElement('input');
    i.type = 'file'; i.accept = 'audio/*';
    i.oncancel = () => res('');
    i.onchange = async () => {
      const f = i.files?.[0];
      if (!f) return res('');
      if (f.size > 40e6) return res('big');
      const id = `u:${Date.now().toString(36)}`;
      try {
        await idbDo('readwrite', st => st.put(f, id));
        keep([...mySounds(), { id, name: (f.name.replace(/\.[^.]+$/, '') || 'صوتي').slice(0, 40) }]);
        res(id);
      } catch { res('bad'); }
    };
    i.click();
  });
}
export async function delSound(id) {
  if (cur === id) stopAmbient();
  keep(mySounds().filter(x => x.id !== id));
  await idbDo('readwrite', st => st.delete(id)).catch(() => {});
}

let ctx = null, master = null, cur = '', stopFns = [], previewT = 0, isPreview = false, held = false, mineEl = null;

function audio() {
  ctx ??= new (window.AudioContext || window.webkitAudioContext)();
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}
/** ضجيج مخزَّن يتكرر: white أبيض، pink وردي، brown بني. */
function noise(kind, sec = 6) {
  const c = audio(), n = Math.floor(c.sampleRate * sec), b = c.createBuffer(2, n, c.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = b.getChannelData(ch);
    let last = 0, b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < n; i++) {
      const w = Math.random() * 2 - 1;
      if (kind === 'brown') { last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5; }
      else if (kind === 'pink') { b0 = 0.99765 * b0 + w * 0.099046; b1 = 0.963 * b1 + w * 0.2965164; b2 = 0.57 * b2 + w * 1.0526913; d[i] = (b0 + b1 + b2 + w * 0.1848) * 0.16; }
      else d[i] = w * 0.5;
    }
    // تلاشٍ قصير عند الطرفين حتى لا تُسمع نقرة عند التكرار
    const f = Math.min(2000, n >> 4);
    for (let i = 0; i < f; i++) { const k = i / f; d[i] *= k; d[n - 1 - i] *= k; }
  }
  return b;
}
function loop(buf, ...chain) {
  const s = ctx.createBufferSource();
  s.buffer = buf; s.loop = true;
  chain.reduce((a, n) => a.connect(n), s).connect(master);
  s.start();
  stopFns.push(() => { try { s.stop(); } catch {} });
  return s;
}
const filt = (type, f, q = 0.7) => { const n = ctx.createBiquadFilter(); n.type = type; n.frequency.value = f; n.Q.value = q; return n; };
const gain = v => { const g = ctx.createGain(); g.gain.value = v; return g; };
/** نقرات قصيرة متفرقة: قطرات المطر وطقطقة الحطب. */
function sprinkle(every, chance, make) {
  const t = setInterval(() => { if (!held && Math.random() < chance) make(); }, every);
  stopFns.push(() => clearInterval(t));
}
function burst(ms, band, q, vol) {
  const n = Math.floor(ctx.sampleRate * ms / 1000), b = ctx.createBuffer(1, n, ctx.sampleRate), d = b.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 3);
  const s = ctx.createBufferSource(), f = filt('bandpass', band, q), g = gain(vol), p = ctx.createStereoPanner?.();
  s.buffer = b;
  if (p) { p.pan.value = Math.random() * 1.6 - 0.8; s.connect(f).connect(g).connect(p).connect(master); } else s.connect(f).connect(g).connect(master);
  s.start();
}

/** يشغّل ملفاً من أصوات الطالب بتكرار، عبر نفس مستوى الصوت. */
function mine(id) {
  {  // كتلة واحدة
    const el = new Audio(), out = master;
    let url = '';
    el.loop = true; mineEl = el;
    stopFns.push(() => { el.pause(); el.removeAttribute('src'); if (url) URL.revokeObjectURL(url); if (mineEl === el) mineEl = null; });
    idbDo('readonly', st => st.get(id)).then(b => {
      if (!b || mineEl !== el) return;
      url = URL.createObjectURL(b); el.src = url;
      ctx.createMediaElementSource(el).connect(out);
      if (!held) el.play().catch(() => {});
    }).catch(() => {});
  }
}
const RECIPES = {
  calm() { loop(noise('brown'), filt('lowpass', 700), gain(0.55)); },
  snd_rain() {
    loop(noise('pink'), filt('highpass', 500), filt('lowpass', 7000), gain(0.42));
    loop(noise('brown'), filt('lowpass', 300), gain(0.2));
    sprinkle(35, 0.55, () => burst(14 + Math.random() * 20, 2500 + Math.random() * 4500, 3, 0.05 + Math.random() * 0.12));
  },
  snd_waves() {
    const lf = filt('lowpass', 600), g = gain(0.45), lfo = ctx.createOscillator(), d1 = gain(500), d2 = gain(0.32);
    lfo.frequency.value = 0.075; lfo.connect(d1).connect(lf.frequency); lfo.connect(d2).connect(g.gain); lfo.start();
    stopFns.push(() => { try { lfo.stop(); } catch {} });
    loop(noise('brown', 8), lf, g);
    loop(noise('pink'), filt('highpass', 2500), gain(0.035));
  },
  snd_fire() {
    loop(noise('brown'), filt('lowpass', 420), gain(0.6));
    sprinkle(45, 0.3, () => burst(3 + Math.random() * 6, 1800 + Math.random() * 3000, 1.2, 0.15 + Math.random() * 0.35));
    sprinkle(400, 0.18, () => burst(25, 900, 0.8, 0.35));
  },
};

export const ambientNow = () => cur;
/** إيقاف مؤقت للصوت مع الجلسة، ثم عودته من حيث توقف. */
export function holdAmbient(on) {
  if (!cur || isPreview || !master || held === on) return;
  held = on;
  if (on) {
    master.gain.setTargetAtTime(0, ctx.currentTime, 0.08);
    mineEl?.pause();
    setTimeout(() => { if (held && cur) ctx.suspend().catch(() => {}); }, 400);
  } else {
    ctx.resume().then(() => { if (held || !master) return; mineEl?.play().catch(() => {}); master.gain.setTargetAtTime((setting('ambVol') ?? 60) / 100, ctx.currentTime, 0.3); }).catch(() => {});
  }
}
export function stopAmbient() {
  clearTimeout(previewT); isPreview = false;
  if (held) { held = false; ctx?.resume().catch(() => {}); }
  stopFns.splice(0).forEach(f => f());
  if (master) { const m = master; m.gain.setTargetAtTime(0, ctx.currentTime, 0.15); setTimeout(() => m.disconnect(), 600); master = null; }
  cur = '';
}
export function ambientVolume(v) { if (master) master.gain.setTargetAtTime(v / 100, ctx.currentTime, 0.1); }
/** يشغّل صوتاً. preview: معاينة لثوانٍ في المتجر. */
export function playAmbient(id, { preview = false } = {}) {
  stopAmbient();
  if (!(RECIPES[id] || (isMine(id) && mySounds().some(x => x.id === id))) || (!preview && !canPlay(id)) || !(window.AudioContext || window.webkitAudioContext)) return false;
  try {
    audio();
    master = gain(0);
    master.connect(ctx.destination);
    master.gain.setTargetAtTime((setting('ambVol') ?? 60) / 100, ctx.currentTime, 0.4);
    if (isMine(id)) mine(id); else RECIPES[id]();
    cur = id;
    if (preview) { isPreview = true; previewT = setTimeout(stopAmbient, 9000); }
    return true;
  } catch (e) { console.info('ambient', e); stopAmbient(); return false; }
}

// الصوت مرتبط بالجلسة: إذا انتهت أو أُلغيت يتوقف.
// وإذا أُوقفت مؤقتاً يتوقف معها، ويعود حين تستأنف.
on('live', () => { if (!S.live) { if (cur && !isPreview) stopAmbient(); } else holdAmbient(!!S.live.pausedAt); });
