// ثوابت الاقتصاد والوقت. كل رقم هنا له نظير في firestore.rules — غيّرهما معاً.

export const DAY_SHIFT_MS = 10_800_000; // 3 ساعات: اليوم الدراسي ينتهي 11:59:59 ليلاً بتوقيت بغداد ويبدأ الجديد 12:00
export const dayNumOf = ms => Math.floor((ms + DAY_SHIFT_MS) / 86_400_000);
export const weekNumOf = day => Math.floor((day + 6) / 7); // الأسبوع يبدأ الجمعة
export const dayToDate = day => new Date(day * 86_400_000); // تُقرأ بحقول UTC
export const dayEndMs = day => (day + 1) * 86_400_000 - DAY_SHIFT_MS;

export const WELCOME_STARS = 20;
export const SEASON_DEFAULT = 's1';
export const OPEN_CAP = 21_600;
export const FINISH_GRACE = 10_800;
export const MAX_DAY_SEC = 72_000;
// حد المنافسة: ما فوق 15 ساعة في اليوم يبقى للطالب (إحصائياته ونجومه ومستواه) ولا يدخل الترتيب والمواجهات والمواسم.
export const RANK_DAY_CAP = 54_000;
const capped = v => Math.min(v, RANK_DAY_CAP);
/** ما يدخل المنافسة من ثوانٍ جديدة، إذا كان الطالب قد درس قبلها prevDay ثانية في اليوم نفسه */
export const rankAdd = (prevDay, sec) => capped(prevDay + sec) - capped(prevDay);
/** ساعات الطالب التنافسية في كل الوقت. الملفات الأقدم من 2.5 تبدأ من مجموعها */
// overSec: ما درسه الطالب فوق حد اليوم، مجموعاً. الساعات التنافسية = المجموع ناقصه. النسخ الأقدم لا تكتبه، ودون الحد لا يتغير
export const rankOf = p => (p?.totalSec || 0) - (p?.overSec || 0);
/** الدراسة الصافية في مدة كلية تشمل الاستراحات: ساعتان بنظام 50/10 = 100 دقيقة، وساعة بنظام 25/5 = 50 دقيقة */
export function netOf(total, work, rest) {
  if (!work || !rest) return total;
  const w = work * 60, cyc = w + rest * 60, k = Math.floor(total / cyc);
  return k * w + Math.min(total - k * cyc, w);
}

// لا يُخصم وقت دراسة أبداً. إلغاء التركيز العميق يخصم 150 نجمة (يشترط وجودها) ويحفظ الدقائق المدروسة بنجومها العادية.
export const DEEP_CANCEL = 150;
export const FOCUS = {
  normal: { name: 'عادي', pen: 2, desc: 'إيقاف مؤقت وإنهاء مبكر مسموحان، ويُحسب ما درسته فعلاً.' },
  deep: { name: 'تركيز عميق', pen: DEEP_CANCEL, desc: 'نجوم أكثر بنسبة 50%، دون إيقاف مؤقت ولا إنهاء مبكر. الإلغاء يخصم 150 نجمة من رصيدك وتُحفظ دقائقك المدروسة.' },
};
// جلسات «تركيز خفيف» بدأت قبل 2.4 تُنهى كالعادية
export const FOCUS_OLD = { light: { name: 'تركيز خفيف', pen: 50 } };

export const starsFor = (sec, focus) => {
  const base = Math.floor(sec / 300);
  return focus === 'deep' ? Math.floor((base * 15) / 10) : base;
};

// التطبيقات المحجوبة افتراضياً في التركيز العميق. إزالة واحد منها (حتى اثنين) تكلف 50 نجمة دون دين.
export const BLOCK_DEFAULT = [
  ['com.facebook.katana', 'فيسبوك'], ['com.facebook.orca', 'ماسنجر'], ['com.instagram.android', 'إنستغرام'],
  ['com.zhiliaoapp.musically', 'تيك توك'], ['com.snapchat.android', 'سناب شات'],
];
export const UNBLOCK_PRICE = 50, UNBLOCK_MAX = 2;

export const COLOR_BONUS = {
  default: 0, c_pink: 1, c_brown: 1, c_silver: 2, c_gold: 2,
  c_diamond: 3, c_storm: 4, c_galaxy: 5, c_galaxy2: 6,
};

export function nextStreak(p, today) {
  if (p.lastDay === today) return p.streak;
  return today - Math.max(p.lastDay, p.freezeDay) <= 2 ? p.streak + 1 : 1;
}
export const dayBonus = (p, today, streak) =>
  p.lastDay === today ? 0 : Math.min(streak, 7) + (COLOR_BONUS[p.color] ?? 0);

// الستريك المعروض: صفر إذا انقطع الطالب يومين كاملين
export const shownStreak = (p, today) =>
  !p.lastDay || today - Math.max(p.lastDay, p.freezeDay) > 2 ? 0 : p.streak;

// تعويض واحد في اليوم، بقسم يكتبه الطالب حرفاً بحرف. تُضاف الساعات ونجومها (نجمة لكل 5 دقائق).
export const COMP = {
  hour: { name: 'تعويض ساعة', sec: 3600, label: 'ساعة' },
  two: { name: 'تعويض ساعتين', sec: 7200, label: 'ساعتين' },
  three: { name: 'تعويض ثلاث ساعات', sec: 10800, label: 'ثلاث ساعات' },
};
export const COMP_OLD = { school: ['تعويض المدرسة', 7200], inst: ['تعويض المعهد', 7200], both: ['تعويض المدرسة والمعهد', 10800] };
export const compName = t => COMP[t]?.name || COMP_OLD[t]?.[0] || 'تعويض';
export const compSec = t => COMP[t]?.sec || COMP_OLD[t]?.[1] || 0;
/** نص القسم المطلوب لكل نوع. نظيره في firestore.rules. */
export const oathOf = t => `اقسم بالله انني درست ${COMP[t].label} لكنني لم احتسبها في التطبيق`;
// المسافات الزائدة والحركات والتطويل والعلامات الخفية ليست حروفاً، فلا تُحسب اختلافاً
export const oathClean = t => String(t || '')
  .replace(/[\u064B-\u0652\u0640\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/g, '')
  .replace(/\s+/g, ' ').trim();
/** أول اختلاف بين ما كُتب والقسم: ok، أو left (ما بقي)، أو موضع الحرف المختلف وكلمته. */
export function oathDiff(typed, want) {
  const t = oathClean(typed);
  if (t === want) return { ok: true, t };
  let i = 0;
  while (i < t.length && i < want.length && t[i] === want[i]) i++;
  if (i === t.length) return { ok: false, t, left: want.length - i };
  const k = want.slice(0, i).split(' ').length - 1;
  return { ok: false, t, i, k, got: t[i], need: want[i] ?? '', word: want.split(' ')[k] ?? '', mine: t.split(' ')[k] ?? '', extra: i >= want.length };
}

// كل مهمة تُشطب تحتاج ساعة دراسة في اليوم: الأولى بعد ساعة، والثانية بعد ساعتين، وهكذا
export const TASK_REWARD = 10, TASK_MIN = 3, TASK_HOUR = 3600, TASK_MIN_SEC = 3 * 3600, TASK_MAX = 15;

export const CROPS = {
  wheat: { name: 'قمح', cost: 5, min: 60, value: 9, hue: 42 },
  tomato: { name: 'طماطم', cost: 10, min: 120, value: 19, hue: 8 },
  rose: { name: 'ورد جوري', cost: 20, min: 240, value: 38, hue: 340 },
  palm: { name: 'نخلة', cost: 40, min: 480, value: 78, hue: 95 },
  pomegranate: { name: 'رمان', cost: 80, min: 900, value: 155, hue: 355 },
};
export const FARM_DAILY_CAP = 200;
export const FARM_FREE_PLOTS = 3, FARM_MAX_PLOTS = 8;

export const CERTS = {
  official: { name: 'رسمية', price: 1 },
  rosy: { name: 'وردية', price: 2 },
  space: { name: 'فضائية', price: 3 },
  fantasy: { name: 'خيالية', price: 3 },
  royal: { name: 'ملكية', price: 3 },
};

export const SCHOOL = { create: 500, join: 50, leave: 300, upgrade: 5000, cap: 30, capUp: 60 };

// الإنجازات (2.4): أربع مجموعات، ولكل إنجاز درجة (t) تحدد شكل وسامه ولونه.
// المعرّفات جديدة كلها: إنجازات «الانطلاقة» حتى «محترف الاختبارات» حُذفت، فلا تظهر ولا تُستلم. القواعد تحمل الجدول نفسه.
export const ACH_GROUPS = [['hours', 'ساعات المدار', 'clock'], ['streak', 'الثبات', 'flame'], ['sessions', 'الجلسات', 'orbit'], ['exams', 'الاختبارات', 'exam']];
export const TIERS = ['', 'برونزي', 'فضي', 'ذهبي', 'زمردي', 'ليلي', 'أسطوري'];
export const ACH = {
  o_h5: { g: 'hours', t: 1, f: 'totalSec', n: 18_000, s: 10, name: 'أول مدار', desc: 'ادرس 5 ساعات' },
  o_h25: { g: 'hours', t: 2, f: 'totalSec', n: 90_000, s: 25, name: 'مدار منتظم', desc: 'ادرس 25 ساعة' },
  o_h75: { g: 'hours', t: 3, f: 'totalSec', n: 270_000, s: 50, name: 'مدار مرتفع', desc: 'ادرس 75 ساعة' },
  o_h150: { g: 'hours', t: 4, f: 'totalSec', n: 540_000, s: 90, name: 'مدار بعيد', desc: 'ادرس 150 ساعة' },
  o_h300: { g: 'hours', t: 5, f: 'totalSec', n: 1_080_000, s: 150, name: 'حافة المجرّة', desc: 'ادرس 300 ساعة' },
  o_h600: { g: 'hours', t: 6, f: 'totalSec', n: 2_160_000, s: 250, name: 'المدار الأسطوري', desc: 'ادرس 600 ساعة' },
  o_s3: { g: 'streak', t: 1, f: 'bestStreak', n: 3, s: 8, name: 'نبض ثابت', desc: 'ادرس 3 أيام متتالية' },
  o_s7: { g: 'streak', t: 2, f: 'bestStreak', n: 7, s: 20, name: 'أسبوع كامل', desc: 'ادرس 7 أيام متتالية' },
  o_s14: { g: 'streak', t: 3, f: 'bestStreak', n: 14, s: 35, name: 'أسبوعان بلا انقطاع', desc: 'ادرس 14 يوماً متتالياً' },
  o_s30: { g: 'streak', t: 4, f: 'bestStreak', n: 30, s: 70, name: 'شهر في المدار', desc: 'ادرس 30 يوماً متتالياً' },
  o_s60: { g: 'streak', t: 5, f: 'bestStreak', n: 60, s: 120, name: 'ستون يوماً', desc: 'ادرس 60 يوماً متتالياً' },
  o_s100: { g: 'streak', t: 6, f: 'bestStreak', n: 100, s: 200, name: 'مئة يوم', desc: 'ادرس 100 يوم متتالٍ' },
  o_n5: { g: 'sessions', t: 1, f: 'sessions', n: 5, s: 8, name: 'خمس جلسات', desc: 'أكمل 5 جلسات' },
  o_n25: { g: 'sessions', t: 2, f: 'sessions', n: 25, s: 20, name: 'خمس وعشرون جلسة', desc: 'أكمل 25 جلسة' },
  o_n100: { g: 'sessions', t: 4, f: 'sessions', n: 100, s: 60, name: 'مئة جلسة', desc: 'أكمل 100 جلسة' },
  o_n300: { g: 'sessions', t: 5, f: 'sessions', n: 300, s: 140, name: 'ثلاثمئة جلسة', desc: 'أكمل 300 جلسة' },
  o_e3: { g: 'exams', t: 1, f: 'exams', n: 3, s: 10, name: 'ثلاثة اختبارات', desc: 'أكمل 3 اختبارات' },
  o_e15: { g: 'exams', t: 3, f: 'exams', n: 15, s: 40, name: 'خمسة عشر اختباراً', desc: 'أكمل 15 اختباراً' },
  o_e50: { g: 'exams', t: 5, f: 'exams', n: 50, s: 120, name: 'خمسون اختباراً', desc: 'أكمل 50 اختباراً' },
};

// فئات المتجر. v = قيمة العرض (ألوان CSS أو معرّف الرسم).
export const SHOP = [
  { id: 't_blue', cat: 'theme', name: 'أزرق', price: 50, v: ['#4f9dff', '#0b1a3a'] },
  { id: 't_red', cat: 'theme', name: 'أحمر', price: 100, v: ['#ff6b5e', '#2c0d10'] },
  { id: 't_pink', cat: 'theme', name: 'وردي', price: 150, v: ['#ff8fc0', '#2b0f22'] },
  { id: 't_green', cat: 'theme', name: 'أخضر', price: 200, v: ['#4fd69c', '#06251c'] },
  { id: 't_violet', cat: 'theme', name: 'بنفسجي', price: 250, v: ['#a78bfa', '#1a1038'] },
  { id: 't_dark', cat: 'theme', name: 'العتمة', price: 300, v: ['#e8ecf4', '#000000'] },
  { id: 't_matrix', cat: 'theme', name: 'العتمة الخضراء', price: 400, v: ['#39ff88', '#020a05'] },
  { id: 't_ember', cat: 'theme', name: 'الجمر', price: 500, v: ['#ff9a3c', '#210a02'] },
  { id: 'c_pink', cat: 'color', name: 'وردي', price: 150, v: 'linear-gradient(120deg,#ff9ac6,#ff6fae)' },
  { id: 'c_brown', cat: 'color', name: 'بني', price: 200, v: 'linear-gradient(120deg,#c08a5b,#8a5a34)' },
  { id: 'c_silver', cat: 'color', name: 'فضي ملكي', price: 400, v: 'linear-gradient(120deg,#f2f5fa,#9aa7bb)' },
  { id: 'c_gold', cat: 'color', name: 'ذهبي', price: 600, v: 'linear-gradient(120deg,#ffe08a,#e5a11f)' },
  { id: 'c_diamond', cat: 'color', name: 'ألماس', price: 1200, v: 'linear-gradient(120deg,#d8fbff,#5cc8e8)' },
  { id: 'c_storm', cat: 'color', name: 'العاصفة', price: 1800, v: 'linear-gradient(120deg,#8fb7ff,#3a4fd8,#1b1f5e)' },
  { id: 'c_galaxy', cat: 'color', name: 'المجرة', price: 3000, v: 'linear-gradient(120deg,#f7a8ff,#7a5cff,#2b7bff)' },
  { id: 'c_galaxy2', cat: 'color', name: 'المجرة البعيدة', price: 5000, v: 'linear-gradient(120deg,#ffd28a,#ff6fae,#6f5cff,#35d0ff)' },
  { id: 's_book', cat: 'sticker', name: 'كتاب', price: 40, v: '📖' },
  { id: 's_butterfly', cat: 'sticker', name: 'فراشة', price: 60, v: '🦋' },
  { id: 's_earth', cat: 'sticker', name: 'الأرض', price: 80, v: '🌍' },
  { id: 's_car', cat: 'sticker', name: 'سيارة', price: 120, v: '🏎️' },
  { id: 's_rocket', cat: 'sticker', name: 'صاروخ', price: 200, v: '🚀' },
  { id: 's_crown', cat: 'sticker', name: 'تاج', price: 300, v: '👑' },
  { id: 'a_aurora', cat: 'shape', name: 'مدار الليل', price: 50, v: ['#172029', '#3DFF8B', '#F4EFE6'] },
  { id: 'a_coral', cat: 'shape', name: 'رمل الصباح', price: 100, v: ['#F4EFE6', '#0B7A45', '#172029'] },
  { id: 'a_cloud', cat: 'shape', name: 'الشفق الأخضر', price: 150, v: ['#0B3D2A', '#3DFF8B', '#EAFFF2'] },
  { id: 'a_phoenix', cat: 'shape', name: 'المجرّة الذهبية', price: 200, v: ['#141A2E', '#F2C14E', '#FFF6DE'] },
  { id: 'open_timer', cat: 'tool', name: 'المؤقت المفتوح', price: 100, v: '∞', desc: 'ابدأ جلسة دون مدة محددة، حتى 6 ساعات.' },
  { id: 'snd_rain', cat: 'tool', kind: 'sound', name: 'صوت المطر', price: 120, v: 'rain', desc: 'زخات مطر هادئة ترافق جلستك.' },
  { id: 'snd_waves', cat: 'tool', kind: 'sound', name: 'صوت الموج', price: 150, v: 'waves', desc: 'موج يأتي ويذهب ببطء، يساعد على تنظيم النفَس.' },
  { id: 'snd_fire', cat: 'tool', kind: 'sound', name: 'صوت الموقد', price: 180, v: 'fire', desc: 'طقطقة حطب وهدير نار منخفض.' },
  { id: 'bp_tags', cat: 'tool', kind: 'board', name: 'وسوم المذاكرة', price: 120, v: ['مهم', 'راجع', 'احفظ', 'سؤال'], desc: 'ثمانية وسوم ملونة تضعها على ملخصاتك في لوحة الرسم.' },
  { id: 'bp_paper', cat: 'tool', kind: 'board', name: 'أوراق الدراسة', price: 100, v: ['كورنيل', 'هندسي', 'خريطة ذهنية'], desc: 'ورقة كورنيل للتلخيص، وورق هندسي دقيق، وخريطة ذهنية.' },
  { id: 'bp_sci', cat: 'tool', kind: 'board', name: 'ملصقات العلوم', price: 80, v: ['⚛️', '🧬', '🔭', '🧲'], desc: 'ستة عشر ملصقاً للفيزياء والكيمياء والأحياء.' },
  { id: 'bp_math', cat: 'tool', kind: 'board', name: 'رموز الرياضيات', price: 80, v: ['π', '∑', '√', '∫'], desc: 'ستة عشر رمزاً رياضياً بلون القلم الذي تختاره.' },
  { id: 'gold_post', cat: 'perk', name: 'قسيمة منشور ذهبي بالمجتمع', price: 200, v: 'gold', once: true, desc: 'تميّز منشوراً واحداً في المجتمع بإطلالة ذهبية. تُستخدم مرة واحدة، وتستطيع شراء غيرها بعد استخدامها.' },
  { id: 'farm_4', cat: 'farm', name: 'القطعة الرابعة', price: 100, v: 4 },
  { id: 'farm_5', cat: 'farm', name: 'القطعة الخامسة', price: 200, v: 5 },
  { id: 'farm_6', cat: 'farm', name: 'القطعة السادسة', price: 400, v: 6 },
  { id: 'farm_7', cat: 'farm', name: 'القطعة السابعة', price: 700, v: 7 },
  { id: 'farm_8', cat: 'farm', name: 'القطعة الثامنة', price: 1000, v: 8 },
];
export const ITEM = Object.fromEntries(SHOP.map(i => [i.id, i]));
// ترتيب أقسام المتجر كما تظهر. «ألوان المؤقت» ليست ثيمات التطبيق: الثيمات الأربعة عشر مجانية في صفحة «الثيمات».
export const CATS = { tool: ['أدوات الدراسة', 'note'], perk: ['امتيازات', 'star'], theme: ['ألوان المؤقت', 'clock'], color: ['ألوان الاسم', 'palette'], sticker: ['ملصق الاسم', 'smile'], shape: ['بطاقة الإنجازات', 'medal'] };

// مستويات مشتقة من مجموع الساعات؛ لا تُخزَّن.
export const LEVELS = [
  [0, 'غبار نجمي'], [5, 'شهاب'], [20, 'قمر'], [50, 'كوكب'], [100, 'نجم'],
  [200, 'عملاق أحمر'], [400, 'سديم'], [700, 'مستعر أعظم'], [1100, 'مجرة'], [1600, 'كون'],
];
export function levelOf(totalSec) {
  const h = totalSec / 3600;
  let i = 0;
  while (i + 1 < LEVELS.length && h >= LEVELS[i + 1][0]) i++;
  const next = LEVELS[i + 1];
  return { n: i + 1, name: LEVELS[i][1], next: next?.[1], pct: next ? (h - LEVELS[i][0]) / (next[0] - LEVELS[i][0]) : 1, left: next ? next[0] - h : 0 };
}

export const PLANET = [
  [0, 'الانطلاق'], [50, 'الدورة الأولى'], [200, 'المدار المنخفض'], [600, 'المدار المتوسط'],
  [1500, 'المدار العالي'], [4000, 'المحطة'], [10000, 'المجرّة'], [25000, 'المدار الكامل'],
];

// ---- المواجهات (2.4): ثلاثة أنواع فقط، والفوز بساعات الدراسة الموثقة في أيام المواجهة ----
// تبدأ المواجهة من اليوم التالي للقبول، فلا تُحسب دراسة قبلها. الأيام من مستندات days التي تكتبها الجلسات.
export const CONTEST = {
  types: { solo: ['فرد ضد فرد', 'user'], group: ['مجموعة ضد مجموعة', 'users'], inst: ['مؤسسة ضد مؤسسة', 'school'] },
  days: [1, 2, 3, 5, 7], // المدد التي يستطيع المالك إتاحتها (القواعد تفحص حتى 7 أيام)
  defDays: [1, 3, 7],
  crit: { total: 'إجمالي ساعات الدراسة', avg: 'متوسط ساعات العضو المؤهل' },
  prize: 15, // نجوم الفائز في فرد ضد فرد، كما كانت في تحدي الأصدقاء
  activeSec: 1800, // العضو النشط درس 30 دقيقة على الأقل خلال المواجهة
};
export const DAYS_LABEL = { 1: 'يوم واحد', 2: 'يومان', 3: 'ثلاثة أيام', 5: 'خمسة أيام', 7: 'أسبوع' };

// ---- المواسم الرسمية ----
export const SEASON_STATUS = { draft: 'مسودة', live: 'منشور', paused: 'متوقف مؤقتاً', review: 'مراجعة النتائج', final: 'النتائج النهائية', archived: 'مؤرشف' };
export const SEASON_KINDS = { solo: 'الطلاب', group: 'المجموعات', inst: 'المؤسسات' };
export const PRIZE_STATUS = { contact: 'بانتظار التواصل', pending: 'بانتظار التسليم', sending: 'قيد التسليم', done: 'تم التسليم', failed: 'تعذر التسليم' };
export const BRANCHES = ['العلمي', 'الأدبي', 'الأحيائي', 'التطبيقي', 'المهني'];
/** مرحلة الموسم كما يراها الطالب: من الحالة التي يحددها المالك ومن الوقت. */
export function seasonPhase(s, now = Date.now()) {
  if (s.status !== 'live') return s.status;
  const t = x => x?.toMillis?.() ?? +x;
  return now < t(s.regAt) ? 'scheduled' : now < t(s.startAt) ? 'registration' : now < t(s.endAt) ? 'active' : 'ended';
}
export const PHASE = { draft: 'مسودة', scheduled: 'مجدول', registration: 'التسجيل مفتوح', active: 'نشط', paused: 'متوقف مؤقتاً', ended: 'منتهٍ', review: 'مراجعة النتائج', final: 'النتائج النهائية', archived: 'مؤرشف' };

export const TEAM = {
  mid: { name: 'تحدي الوسط', min: 1, cap: 13, win: 30, pen: 15 },
  strong: { name: 'تحدي الأقوياء', min: 8, cap: 17, win: 60, pen: 100 },
};

export const PROVINCES = ['بغداد', 'البصرة', 'نينوى', 'أربيل', 'السليمانية', 'دهوك', 'كركوك', 'الأنبار', 'بابل', 'كربلاء', 'النجف', 'واسط', 'ذي قار', 'ميسان', 'المثنى', 'القادسية', 'ديالى', 'صلاح الدين', 'حلبجة', 'خارج العراق'];
export const GRADES = ['الأول المتوسط', 'الثاني المتوسط', 'الثالث المتوسط', 'الرابع الإعدادي', 'الخامس الإعدادي', 'السادس الإعدادي', 'معهد', 'جامعة', 'أخرى'];
export const SUBJECTS = ['الرياضيات', 'الفيزياء', 'الكيمياء', 'الأحياء', 'اللغة العربية', 'الإنكليزي', 'الإسلامية', 'التاريخ', 'الجغرافية', 'الاقتصاد', 'الحاسوب', 'الفرنسي', 'مراجعة عامة', 'نشاط آخر'];
