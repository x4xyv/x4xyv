// يعمل قبل رسم الصفحة، فلا يومض المظهر الداكن لمن اختار الفاتح. applyTheme يحدّث القيمة المحفوظة.
(function () {
  var t = 'dark';
  try { t = localStorage.getItem('theme') || t; } catch (e) { /* التخزين ممنوع */ }
  if (t === 'auto') t = matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
  document.documentElement.dataset.theme = t;
  var m = document.querySelector('meta[name=theme-color]');
  if (m) m.content = t === 'light' ? '#d1c8b9' : '#202833';
})();
