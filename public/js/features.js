// أقسام التطبيق التي يتحكم بها المالك من لوحة التحكم (config/ctl). الأسماء نفسها في firestore.rules.
// off: يختفي الزر من كل مكان. soon: يبقى ظاهراً ويعرض «يضاف لاحقاً بالتحديثات القادمة» عند الضغط.
import { S } from './store.js';

export const SOON = 'يضاف لاحقاً بالتحديثات القادمة';
export const FEATURES = {
  timer: 'جلسات الدراسة', duels: 'التحديات', tube: 'يوتيوب مدار', exams: 'الاختبارات', people: 'الأصدقاء والدردشة والمجموعات',
  shop: 'المتجر', farm: 'المزرعة', schools: 'المدارس والكليات', comp: 'التعويض', certs: 'الشهادات', ach: 'الإنجازات', top: 'المتصدرين',
  live: 'يدرسون الآن', tasks: 'مهام اليوم', schedule: 'الجدول الدراسي', stats: 'الإحصائيات', notes: 'الملاحظات', files: 'ملفاتي',
  commit: 'الالتزام والإجازات', planet: 'المدار', parent: 'متابعة ولي الأمر',
};
// تبقى مفتوحة أثناء الصيانة: الحساب والربط والدعم والتبليغات
const ALWAYS = ['me', 'link', 'support', 'news', 'admin', 'themes'];
const ALIAS = { chat: 'people' };
const key = path => ALIAS[path] || path;

/** هل يظهر زر القسم؟ فريق الإدارة يرى كل شيء. */
export const featureOn = k => !!S.role || !(S.ctl?.off || []).includes(k);
/** زر ظاهر لكنه «يضاف لاحقاً». */
export const featureSoon = k => !S.role && (S.ctl?.soon || []).includes(key(k));
/** حالة القسم كما يختارها المالك: on أو off أو soon. */
export const featureState = k => ((S.ctl?.off || []).includes(k) ? 'off' : (S.ctl?.soon || []).includes(k) ? 'soon' : 'on');
/** '' إذا كانت الصفحة متاحة، وإلا 'maint' أو 'off' أو 'soon'. فريق الإدارة يدخل دائماً. */
export function blocked(path) {
  if (S.role || !S.ctl || ALWAYS.includes(path)) return '';
  if (path === 'timer' && S.live) return ''; // جلسة بدأت قبل الإيقاف تُنهى وتُحفظ
  if (S.ctl.maint) return 'maint';
  if ((S.ctl.off || []).includes(key(path))) return 'off';
  return (S.ctl.soon || []).includes(key(path)) ? 'soon' : '';
}
