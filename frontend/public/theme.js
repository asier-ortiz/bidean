// What only this browser knows and the first paint needs. A file rather than an inline script, so
// the Content-Security-Policy needs no exception for it.

// The chosen theme, so a dark page never flashes white.
try {
  var theme = localStorage.getItem('bidean.theme');
  if (theme === 'light' || theme === 'dark') {
    document.documentElement.dataset.theme = theme;
  }
} catch (e) {}

// The roads the visitor follows, so the home page keeps their room: the server cannot know them, and
// drawn late they pushed everything under them down. A heading and a row a road, five at most before
// the rest fold away, and then the line that unfolds them. While their notifications are off, the
// heading stands alone, shorter, over the line that offers them: three more in all.
try {
  var followed = JSON.parse(localStorage.getItem('bidean.roads') || 'null');
  var roads = followed && Array.isArray(followed.roads) ? followed.roads.length : 0;
  if (roads > 0) {
    var room = 3 + Math.min(roads, 5) * 3.75 + (roads > 5 ? 3.25 : 0) + (followed.alert ? 0 : 3);
    document.documentElement.dataset.follows = '';
    document.documentElement.style.setProperty('--bd-followed-room', room + 'rem');
  }
} catch (e) {}
