/* Навигация */
function route() {
  if (cleanup) { cleanup(); cleanup = null; } runId++; keyHandler = null; dropBoards(); $$('.promo').forEach(x => x.remove());
  const [, a, id, tab, x] = (location.hash || '#/').split('/').map(decodeURIComponent);
  $('#topnav').innerHTML = [...OPEN.map(o => [`#/o/${o.id}`, o.title, a === 'o' && id === o.id]), ['#/progress', 'Прогресс', a === 'progress']].map(([h, t, on]) => `<a href="${h}" ${on ? 'aria-current="page"' : ''}>${t}</a>`).join('');
  const o = a === 'o' && opening(id);
  if (o) ({ lines: () => viewLines(o, x), train: () => viewTrain(o, x), tactics: () => viewTactics(o, x), games: () => viewGames(o, x), play: () => viewPlay(o, x) }[tab] || (() => viewOverview(o)))();
  else if (a === 'today') viewToday(id); else if (a === 'mix') viewTactics(null); else if (a === 'progress') viewProgress(); else viewHome();
  document.title = o ? `${o.title} — Дебютная тетрадь` : 'Дебютная тетрадь';
}
let lastTab = '';
addEventListener('hashchange', () => { route(); const p = location.hash.split('/').slice(0, 4).join('/'); if (p !== lastTab || innerWidth < 900) scrollTo(0, 0); lastTab = p; });
addEventListener('keydown', e => keyHandler && keyHandler(e));
route();
