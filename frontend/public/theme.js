// Applies a chosen theme before the first paint, so a dark page never flashes white. A file rather
// than an inline script, so the Content-Security-Policy needs no exception for it.
try {
  var theme = localStorage.getItem('bidean.theme');
  if (theme === 'light' || theme === 'dark') {
    document.documentElement.dataset.theme = theme;
  }
} catch (e) {}
