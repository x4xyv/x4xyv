// أصوات التركيز: تُولَّد بالكامل بـ Web Audio دون ملفات صوتية، فلا تزيد حجم التطبيق ولا تحتاج اتصالاً.
// «هدوء» مجاني للجميع، والبقية من المتجر. يتوقف الصوت مع انتهاء الجلسة أو عند تشغيل فيديو.
import { S, on, owns, setting } from './store.js';

export const AMBIENT = [
  { id: 'calm', name: 'هدوء', desc: 'هدير ناعم يحجب الأصوات المتقطعة من حولك.' },
  { id: 'snd_rain', name: 'مطر خفيف', desc: 'زخات مطر هادئة على النافذة.' },
  { id: 'snd_waves', name: 'موج البحر', desc: 'موج يأتي ويذهب ببطء، يساعد على تنظيم النفَس.' },
  { id: 'snd_fire', name: 'موقد دافئ', desc: 'طقطقة حطب وهدير نار منخفض.' },
];
export const canPlay = id => id === 'calm' || owns(id);

let ctx = null, master = null, cur = '', stopFns = [], previewT = 0, isPreview = false;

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
  const t = setInterval(() => { if (Math.random() < chance) make(); }, every);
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
export function stopAmbient() {
  clearTimeout(previewT); isPreview = false;
  stopFns.splice(0).forEach(f => f());
  if (master) { const m = master; m.gain.setTargetAtTime(0, ctx.currentTime, 0.15); setTimeout(() => m.disconnect(), 600); master = null; }
  cur = '';
}
export function ambientVolume(v) { if (master) master.gain.setTargetAtTime(v / 100, ctx.currentTime, 0.1); }
/** يشغّل صوتاً. preview: معاينة لثوانٍ في المتجر. */
export function playAmbient(id, { preview = false } = {}) {
  stopAmbient();
  if (!RECIPES[id] || (!preview && !canPlay(id)) || !(window.AudioContext || window.webkitAudioContext)) return false;
  try {
    audio();
    master = gain(0);
    master.connect(ctx.destination);
    master.gain.setTargetAtTime((setting('ambVol') ?? 60) / 100, ctx.currentTime, 0.4);
    RECIPES[id]();
    cur = id;
    if (preview) { isPreview = true; previewT = setTimeout(stopAmbient, 9000); }
    return true;
  } catch (e) { console.info('ambient', e); stopAmbient(); return false; }
}

// الصوت مرتبط بالجلسة: إذا انتهت أو أُلغيت يتوقف.
on('live', () => { if (!S.live && cur && !isPreview) stopAmbient(); });
