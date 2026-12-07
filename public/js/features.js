// أقسام التطبيق التي تستطيع الإدارة إيقافها من لوحة التحكم (config/ctl). الأسماء نفسها في firestore.rules.
import { S } from './store.js';

export const FEATURES = {
  timer: 'جلسات الدراسة', duels: 'التحديات', tube: 'المحاضرات ويوتيوب', exams: 'الاختبارات', people: 'الأصدقاء والدردشة والمجموعات',
  shop: 'المتجر', farm: 'المزرعة', schools: 'المدارس والكليات', comp: 'التعويض', certs: 'الشهادات', ach: 'الإنجازات', top: 'المتصدرون',
  live: 'يدرسون الآن', tasks: 'مهام اليوم', schedule: 'الجدول الدراسي', stats: 'الإحصائيات', notes: 'الملاحظات', files: 'ملفاتي',
  commit: 'الالتزام والإجازات', planet: 'الكوكب', parent: 'متابعة ولي الأمر',
};
// تبقى مفتوحة أثناء الصيانة: الحساب والربط والدعم والتبليغات
const ALWAYS = ['me', 'link', 'support', 'news', 'admin'];
const ALIAS = { chat: 'people' };

export const featureOn = k => !!S.role || !(S.ctl?.off || []).includes(k);
/** '' إذا كانت الصفحة متاحة، وإلا 'maint' أو 'off'. فريق الإدارة يدخل دائماً. */
export function blocked(path) {
  if (S.role || !S.ctl || ALWAYS.includes(path)) return '';
  if (path === 'timer' && S.live) return ''; // جلسة بدأت قبل الإيقاف تُنهى وتُحفظ
  if (S.ctl.maint) return 'maint';
  return (S.ctl.off || []).includes(ALIAS[path] || path) ? 'off' : '';
}
