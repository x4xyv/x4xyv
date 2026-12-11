// الثيمات المجانية. ألوانها في css/themes.css، وهنا الاسم والنمط ولون شريط الحالة.
export const LOOKS = [
  { id: 'paper', name: 'الورق الناعم', en: 'Skeuomorphism Soft · Paper', dark: false, bg: '#f4efe6', desc: 'ورق دافئ بنقاط دفتر وظلال ناعمة. ثيم مدار الأساسي.' },
  { id: 'darkcard', name: 'البطاقات الداكنة', en: 'Dark Card', dark: true, bg: '#202833', desc: 'كحلي هادئ وبطاقات واضحة بأخضر مدار.' },
  { id: 'neu', name: 'النقش الناعم', en: 'Neumorphism', dark: false, bg: '#e4e9f0', desc: 'عناصر بارزة من السطح نفسه بظل وضوء.' },
  { id: 'clay', name: 'الصلصال', en: 'Claymorphism', dark: false, bg: '#f1eeff', desc: 'أشكال منتفخة بزوايا دائرية وألوان باستيل.' },
  { id: 'aurora', name: 'الشفق', en: 'Aurora', dark: true, bg: '#08111c', desc: 'ليل عميق تضيئه موجات خضراء وبنفسجية.' },
  { id: 'liquid', name: 'الزجاج السائل', en: 'Liquid Glass', dark: false, bg: '#dcebf5', desc: 'طبقات زجاجية شفافة تلمع حوافها.' },
  { id: 'spatial', name: 'المكاني', en: 'Spatial', dark: true, bg: '#1b2230', desc: 'لوحات عائمة بعمق ومسافات واسعة.' },
  { id: 'luxury', name: 'الفخامة الداكنة', en: 'Dark Luxury', dark: true, bg: '#0d0c0a', desc: 'أسود دافئ وخطوط ذهبية رفيعة.' },
  { id: 'cutout', name: 'قصاصات الورق', en: 'Paper Cut-out', dark: false, bg: '#f7e8d0', desc: 'طبقات ورق ملوّن بظلال مقصوصة.' },
  { id: 'holo', name: 'الهولوغرام', en: 'Holographic', dark: false, bg: '#f2f0fa', desc: 'ألوان قزحية تتبدل على الحواف.' },
  { id: 'kawaii', name: 'اللطيف', en: 'Kawaii', dark: false, bg: '#fff1f6', desc: 'وردي ناعم ونقاط صغيرة وحواف مستديرة.' },
  { id: 'organic', name: 'الطبيعة', en: 'Organic', dark: false, bg: '#efede1', desc: 'أخضر الزيتون وألوان التراب الهادئة.' },
  { id: 'calm', name: 'الهدوء', en: 'Calm', dark: false, bg: '#eaf0f1', desc: 'ألوان خافتة وتباين مريح لساعات طويلة.' },
  { id: 'glass', name: 'الزجاج المصنفر', en: 'Glassmorphism', dark: true, bg: '#151032', desc: 'زجاج مضبب فوق بقع ألوان متوهجة.' },
];
export const LOOK = Object.fromEntries(LOOKS.map(l => [l.id, l]));
export const DEFAULT_LOOK = 'paper';
/** الثيم المحفوظ. من اختار «داكن» صراحة قبل 2.4 يبدأ بالبطاقات الداكنة. */
export const lookOf = settings => {
  const id = settings?.look;
  if (LOOK[id]) return id;
  return settings?.theme === 'dark' ? 'darkcard' : DEFAULT_LOOK;
};
