// ثوابت الاقتصاد والوقت. كل رقم هنا له نظير في firestore.rules — غيّرهما معاً.

export const DAY_SHIFT_MS = 12_600_000; // 3.5 ساعة: اليوم الدراسي يبدأ 11:30 ليلاً بتوقيت بغداد
export const dayNumOf = ms => Math.floor((ms + DAY_SHIFT_MS) / 86_400_000);
export const weekNumOf = day => Math.floor((day + 6) / 7); // الأسبوع يبدأ الجمعة
export const dayToDate = day => new Date(day * 86_400_000); // تُقرأ بحقول UTC
export const dayEndMs = day => (day + 1) * 86_400_000 - DAY_SHIFT_MS;

export const WELCOME_STARS = 20;
export const SEASON_DEFAULT = 's1';
export const OPEN_CAP = 21_600;
export const FINISH_GRACE = 10_800;
export const MAX_DAY_SEC = 72_000;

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

export const TASK_REWARD = 10, TASK_MIN = 3, TASK_MIN_SEC = 1800, TASK_MAX = 15;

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

export const ACH = {
  first_session: { f: 'sessions', n: 1, s: 5, name: 'الانطلاقة', desc: 'أكمل أول جلسة' },
  ten_sessions: { f: 'sessions', n: 10, s: 15, name: 'مدار ثابت', desc: 'أكمل 10 جلسات' },
  hundred_sessions: { f: 'sessions', n: 100, s: 80, name: 'رائد فضاء', desc: 'أكمل 100 جلسة' },
  h10: { f: 'totalSec', n: 36_000, s: 10, name: 'عشر ساعات', desc: 'ادرس 10 ساعات' },
  h50: { f: 'totalSec', n: 180_000, s: 40, name: 'خمسون ساعة', desc: 'ادرس 50 ساعة' },
  h100: { f: 'totalSec', n: 360_000, s: 80, name: 'مئة ساعة', desc: 'ادرس 100 ساعة' },
  h500: { f: 'totalSec', n: 1_800_000, s: 300, name: 'خمسمئة ساعة', desc: 'ادرس 500 ساعة' },
  streak3: { f: 'bestStreak', n: 3, s: 5, name: 'شرارة', desc: '3 أيام متتالية' },
  streak7: { f: 'bestStreak', n: 7, s: 20, name: 'أسبوع مشتعل', desc: '7 أيام متتالية' },
  streak30: { f: 'bestStreak', n: 30, s: 100, name: 'شهر لا ينطفئ', desc: '30 يوماً متتالياً' },
  exam1: { f: 'exams', n: 1, s: 10, name: 'أول اختبار', desc: 'أكمل اختباراً واحداً' },
  exam10: { f: 'exams', n: 10, s: 40, name: 'محترف الاختبارات', desc: 'أكمل 10 اختبارات' },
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
  { id: 'a_aurora', cat: 'shape', name: 'الشفق القطبي', price: 50, v: ['#0c2b3a', '#1c7f78', '#8df0c8'] },
  { id: 'a_coral', cat: 'shape', name: 'مدينة المرجان', price: 100, v: ['#3a0f2a', '#c8476b', '#ffc2a1'] },
  { id: 'a_cloud', cat: 'shape', name: 'قلعة السحاب', price: 150, v: ['#2a3f7a', '#7fa6e8', '#f3f7ff'] },
  { id: 'a_phoenix', cat: 'shape', name: 'عرش العنقاء', price: 200, v: ['#2a0703', '#c23a0e', '#ffd166'] },
  { id: 'open_timer', cat: 'tool', name: 'المؤقت المفتوح', price: 100, v: '∞', desc: 'ابدأ جلسة دون مدة محددة، حتى 6 ساعات.' },
  { id: 'farm_4', cat: 'farm', name: 'القطعة الرابعة', price: 100, v: 4 },
  { id: 'farm_5', cat: 'farm', name: 'القطعة الخامسة', price: 200, v: 5 },
  { id: 'farm_6', cat: 'farm', name: 'القطعة السادسة', price: 400, v: 6 },
  { id: 'farm_7', cat: 'farm', name: 'القطعة السابعة', price: 700, v: 7 },
  { id: 'farm_8', cat: 'farm', name: 'القطعة الثامنة', price: 1000, v: 8 },
];
export const ITEM = Object.fromEntries(SHOP.map(i => [i.id, i]));
export const CATS = { theme: 'ثيمات المؤقت', color: 'ألوان الاسم', sticker: 'الملصقات', shape: 'أشكال الإنجازات', tool: 'أدوات' };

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
  [0, 'النواة'], [50, 'التكوين'], [200, 'التضاريس'], [600, 'المياه'],
  [1500, 'الغطاء النباتي'], [4000, 'البناء'], [10000, 'الحضارة'], [25000, 'المجرة'],
];

export const TEAM = {
  mid: { name: 'تحدي الوسط', min: 1, cap: 13, win: 30, pen: 15 },
  strong: { name: 'تحدي الأقوياء', min: 8, cap: 17, win: 60, pen: 100 },
};

export const PROVINCES = ['بغداد', 'البصرة', 'نينوى', 'أربيل', 'السليمانية', 'دهوك', 'كركوك', 'الأنبار', 'بابل', 'كربلاء', 'النجف', 'واسط', 'ذي قار', 'ميسان', 'المثنى', 'القادسية', 'ديالى', 'صلاح الدين', 'حلبجة', 'خارج العراق'];
export const GRADES = ['الأول المتوسط', 'الثاني المتوسط', 'الثالث المتوسط', 'الرابع الإعدادي', 'الخامس الإعدادي', 'السادس الإعدادي', 'معهد', 'جامعة', 'أخرى'];
export const SUBJECTS = ['الرياضيات', 'الفيزياء', 'الكيمياء', 'الأحياء', 'اللغة العربية', 'الإنكليزي', 'الإسلامية', 'التاريخ', 'الجغرافية', 'الاقتصاد', 'الحاسوب', 'الفرنسي', 'مراجعة عامة', 'نشاط آخر'];
