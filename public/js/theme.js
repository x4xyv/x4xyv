// يعمل قبل رسم الصفحة، فلا يومض ثيم آخر. applyTheme يحفظ الثيم ونمطه ولونه هنا.
(function () {
  var r = document.documentElement, l = 'paper', d = 'light', b = '#f4efe6';
  try { l = localStorage.getItem('look') || l; d = localStorage.getItem('lookMode') || d; b = localStorage.getItem('lookBg') || b; } catch (e) { /* التخزين ممنوع */ }
  r.dataset.look = l; r.dataset.theme = d;
  var m = document.querySelector('meta[name=theme-color]');
  if (m) m.content = b;
})();
