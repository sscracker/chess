/* Страницы для чтения: главная, обзор, варианты, партии, прогресс */
const App = $('#app');
let cleanup = null, keyHandler = null;
const TABS = [['', 'Обзор'], ['lines', 'Варианты'], ['train', 'Тренажёр'], ['tactics', 'Тактика'], ['games', 'Партии'], ['play', 'Игра с движком']];

function head(o, tab) {
  document.body.dataset.op = o.id;
  return `<div class="ophead ${tab ? 'slim' : ''}"><h1>${o.title}</h1><p>${o.side === 'black' ? 'Играем чёрными' : 'Играем белыми'}, ${o.eco}</p>
  <nav class="tabs" aria-label="${o.title}">${TABS.map(([k, t]) => `<a href="#/o/${o.id}${k ? '/' + k : ''}" ${k === tab ? 'aria-current="page"' : ''}>${t}</a>`).join('')}</nav></div>`;
}
const known = o => o.lines.filter(l => (SRS.get(lineKey(o, l)) || {}).box >= 3).length;
const solvedIn = o => PUZZLES[o.id].filter(p => (Store.d.puz[p[0]] || 0) > 0).length;

/* ── Главная ── */
function viewHome() {
  document.body.dataset.op = '';
  const q = queue(), n = q.due.length + q.neu.length, st = streak(), t = Store.d.days[dayKey()] || { l: 0, p: 0 };
  const pos = { french: { moves: 'e4 e6 d4 d5 e5 c5' }, london: { moves: 'd4 d5 Bf4 Nf6 e3 c5 c3' } };
  App.innerHTML = `<section class="doors">${OPEN.map(o => `<a class="door" data-op="${o.id}" href="#/o/${o.id}">
     ${mini(pos[o.id] || { moves: o.start }, o.side)}
     <div class="doortext"><h1>${o.title}</h1><p>${o.short}</p>
     <p class="stat">Знаю ${known(o)} из ${o.lines.length} вариантов<span class="bar"><span style="width:${100 * known(o) / o.lines.length}%"></span></span></p>
     <p class="stat">Решено задач: ${solvedIn(o)} из ${PUZZLES[o.id].length}</p></div></a>`).join('')}</section>
  <section class="today"><div><h2>Занятие на сегодня</h2>
    <p>${n ? `${q.due.length ? `Пора повторить ${q.due.length} ${plural(q.due.length, 'вариант', 'варианта', 'вариантов')}. ` : ''}${q.neu.length ? `Новых вариантов: ${q.neu.length}. ` : ''}Потом десять задач по обоим дебютам.` : 'Все варианты на сегодня повторены. Можно решать задачи или сыграть с движком.'}</p>
    <p class="mute">Сегодня пройдено вариантов: ${t.l}, решено задач: ${t.p}.${st > 1 ? ` Занимаетесь ${st} ${plural(st, 'день', 'дня', 'дней')} подряд.` : ''}</p></div>
    <div class="btns">${n ? '<a class="btn main" href="#/today">Начать занятие</a>' : ''}<a class="btn ${n ? '' : 'main'}" href="#/mix">Решать задачи</a></div></section>`;
  fillMinis(App);
}

/* ── Обзор ── */
function viewOverview(o) {
  App.innerHTML = head(o, '') + `<div class="book">
    <p class="lead">${o.short}</p>
    <section class="rep"><h2>Репертуар на одной странице</h2><div class="scroll"><table><thead><tr><th>${o.side === 'black' ? 'Ход белых' : 'План чёрных'}</th><th>Наш ответ</th><th>Смысл</th></tr></thead><tbody>${o.repertoire.map(r => `<tr>${r.map(c => `<td>${inline(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div></section>
    ${o.overview.map(s => `<section class="${s.board ? 'withfig' : ''}"><div><h2>${s.title}</h2>${rich(s.text)}</div>${s.board ? `<figure>${mini(s.board, o.side)}<figcaption>${inline(s.caption || '')}</figcaption></figure>` : ''}</section>`).join('')}
    <section><h2>Варианты по порядку</h2>${o.chapters.map(c => `<div class="chap"><h3><a href="#/o/${o.id}/lines/${o.lines.find(l => l.ch === c.id).id}">${inline(c.title)}</a> <small>${inline(c.moves)}</small></h3><p>${inline(c.intro)}</p></div>`).join('')}</section>
    <section><h2>Источники и что почитать</h2><p>Тексты курса написаны заново по общеизвестной теории. Варианты проверены движком Stockfish 19, партии взяты из открытых сборников.</p>
      <ul>${o.sources.map(([t, u]) => `<li><a href="${u}" target="_blank" rel="noopener">${esc(t)}</a></li>`).join('')}</ul>
      <p>Если захочется глубже, вот книги по теме:</p><ul>${o.books.map(b => `<li>${esc(b)}</li>`).join('')}</ul></section></div>`;
  fillMinis(App);
}

/* ── Просмотр хода за ходом (варианты, партии, разбор задач) ── */
class Viewer {
  constructor(root, { line, orientation, at = 0, startNum = 0 }) {
    Object.assign(this, { line, i: at, side: null, startNum, root });
    root.innerHTML = `<div class="boardcol"><div class="boardbox"><div class="board"></div></div>
      <div class="nav"><button data-a="first" aria-label="В начало">⏮</button><button data-a="prev" aria-label="Ход назад">◀</button><button data-a="next" aria-label="Ход вперёд">▶</button><button data-a="last" aria-label="В конец">⏭</button><button data-a="flip">Перевернуть</button><button data-a="eng" aria-pressed="false">Движок</button></div>
      <div class="engine" hidden aria-live="polite"></div><div class="branch" hidden></div></div>`;
    this.b = new Board($('.board', root), { orientation, onMove: u => this.user(u) });
    $('.nav', root).onclick = e => { const a = e.target.closest('button'); if (a) this.act(a.dataset.a, a); };
    keyHandler = e => { if (e.target.closest('input,select,textarea')) return; const k = { ArrowLeft: 'prev', ArrowRight: 'next', Home: 'first', End: 'last' }[e.key]; if (k) { e.preventDefault(); this.act(k); } };
    cleanup = () => Engine.stop();
  }
  act(a, btn) {
    const n = this.line.moves.length;
    if (a === 'flip') return this.b.flip();
    if (a === 'eng') { this.eng = !this.eng; btn.setAttribute('aria-pressed', this.eng); $('.engine', this.root).hidden = !this.eng; if (this.eng) this.think(); else Engine.stop(); return; }
    if (this.side) { if (a === 'prev') { this.side.pop(); if (!this.side.length) this.side = null; } else if (a !== 'next') { this.side = null; this.i = a === 'first' ? 0 : n; } return this.show(); }
    this.i = a === 'first' ? 0 : a === 'last' ? n : Math.max(0, Math.min(n, this.i + (a === 'next' ? 1 : -1))); this.show();
  }
  go(i) { this.side = null; this.i = i; this.show(); }
  fen() { return this.side ? this.side[this.side.length - 1].fen : this.i ? this.line.moves[this.i - 1].fen : this.line.start; }
  user(u) {
    const nx = this.line.moves[this.i];
    if (!this.side && nx && nx.uci === u) { this.i++; return this.show(); }
    const c = new Chess(this.fen()), m = uciMove(c, u); (this.side = this.side || []).push({ san: m.san, uci: u, fen: c.fen() }); this.show();
  }
  show() {
    const cur = this.side ? this.side[this.side.length - 1] : this.i ? this.line.moves[this.i - 1] : null;
    this.b.set(this.fen(), { last: cur && cur.uci, movable: 'both' });
    const br = $('.branch', this.root); br.hidden = !this.side;
    if (this.side) { br.innerHTML = `<span>Ваше отклонение: ${this.side.map((m, k) => { const p = this.startNum + this.i + k; return (p % 2 === 0 || k === 0 ? num(p) : '') + san(m.san); }).join(' ')}</span> <button class="link">Вернуться к тексту</button>`; $('button', br).onclick = () => { this.side = null; this.show(); }; }
    this.onshow && this.onshow(this.side ? -1 : this.i);
    if (this.eng) this.think();
  }
  think() {
    const el = $('.engine', this.root), fen = this.fen(), c = new Chess(fen);
    if (c.isGameOver()) { Engine.stop(); el.textContent = c.isCheckmate() ? 'Мат' : 'Ничья'; return; }
    if (!el.innerHTML) el.textContent = 'Движок загружается…';
    const draw = i => { if (this.fen() !== fen) return; el.innerHTML = `<span class="gauge"><span style="width:${evalPct(i)}%"></span></span><b>${evalText(i)}</b> <span>${pvText(fen, i.pv)}</span>`; };
    Engine.go({ fen, go: 'depth 18', tick: draw }).catch(e => { el.textContent = e.message; });
  }
}
/* Текст с ходами рядом с доской */
function moveText(line, extra = '') {
  let h = '', open = false, need = true;
  line.moves.forEach((m, i) => {
    if (!open) { h += '<p>'; open = true; }
    h += `<button class="mv" data-i="${i + 1}">${i % 2 === 0 || need ? num(i) : ''}${san(m.san)}</button> `; need = false;
    if (m.text) { h += `</p><p class="note">${inline(m.text)}</p>`; open = false; need = true; }
  });
  return `<div class="moves">${h}${open ? '</p>' : ''}${extra}</div>`;
}
function wire(v, panel) {
  const box = $('.moves', panel);
  box.onclick = e => { const b = e.target.closest('.mv'); if (b) v.go(+b.dataset.i); };
  v.onshow = i => { $$('.mv.on', box).forEach(x => x.classList.remove('on')); const a = i > 0 && $(`.mv[data-i="${i}"]`, box); if (a) { a.classList.add('on'); const r = a.getBoundingClientRect(), p = box.getBoundingClientRect(); if (r.top < p.top + 30 || r.bottom > p.bottom - 60) box.scrollTop += r.top - p.top - box.clientHeight / 3; } };
}

/* ── Варианты ── */
function viewLines(o, id) {
  const l = o.lines.find(x => x.id === id) || o.lines[0], ch = o.chapters.find(c => c.id === l.ch), line = parse(l.pgn);
  const k = o.lines.indexOf(l), nx = o.lines[k + 1], g = o.games.filter(x => x.ch === l.ch);
  App.innerHTML = head(o, 'lines') + `<div class="study"><details class="toc" ${innerWidth > 900 ? 'open' : ''}><summary>Все варианты</summary>${o.chapters.map(c => `<h3>${inline(c.title)}</h3><ul>${o.lines.filter(x => x.ch === c.id).map(x => { const s = SRS.label(lineKey(o, x)); return `<li><a href="#/o/${o.id}/lines/${x.id}" ${x === l ? 'aria-current="true"' : ''}><span class="dot ${s[0]}" title="${s[1]}"></span><span>${inline(x.title)}</span></a></li>`; }).join('')}</ul>`).join('')}</details>
    <div class="view"></div>
    <article class="panel"><p class="mute">${inline(ch.title)}</p><h2>${inline(l.title)}</h2><p class="goal">${inline(l.goal)}</p>${moveText(line)}
      <div class="btns"><a class="btn main" href="#/o/${o.id}/train/${l.id}">Отработать вариант</a>${nx ? `<a class="btn" href="#/o/${o.id}/lines/${nx.id}">Следующий вариант</a>` : ''}</div>
      ${g.length ? `<p class="mute">Партии на эту тему: ${g.map(x => `<a href="#/o/${o.id}/games/${x.id}">${x.white.split(' ').pop()} — ${x.black.split(' ').pop()}</a>`).join(', ')}</p>` : ''}</article></div>`;
  const v = new Viewer($('.view'), { line, orientation: o.side, at: ch.skip }); wire(v, $('.panel')); v.show();
}

/* ── Партии ── */
function viewGames(o, id) {
  const g = o.games.find(x => x.id === id);
  if (!g) {
    App.innerHTML = head(o, 'games') + `<p class="lead">Попробуйте угадывать ходы ${o.side === 'black' ? 'чёрных' : 'белых'}, прежде чем открыть следующий.</p><ul class="games">${o.games.map(x => `<li><a href="#/o/${o.id}/games/${x.id}">${mini({ fen: parse(x.pgn).moves.slice(-1)[0].fen }, o.side)}<div><h2>${x.white} — ${x.black}</h2><p class="mute">${x.event}, ${x.year}. ${inline(o.chapters.find(c => c.id === x.ch).title)}</p><p>${inline(x.intro)}</p></div></a></li>`).join('')}</ul>`;
    return fillMinis(App);
  }
  const line = parse(g.pgn), k = o.games.indexOf(g), nx = o.games[(k + 1) % o.games.length];
  App.innerHTML = head(o, 'games') + `<div class="study two"><div class="view"></div><article class="panel"><p class="mute">${g.event}, ${g.year}</p><h2>${g.white} — ${g.black}, ${g.result}</h2><p class="goal">${inline(g.intro)}</p>${moveText(line)}
    <p class="lesson"><b>Чему учит:</b> ${inline(g.lesson)}</p><div class="btns"><button class="btn main" id="guess">Угадывать ходы ${o.side === 'black' ? 'чёрных' : 'белых'}</button><a class="btn" href="#/o/${o.id}/games">Все партии</a><a class="btn" href="#/o/${o.id}/games/${nx.id}">Следующая партия</a></div></article></div>`;
  const v = new Viewer($('.view'), { line, orientation: o.side }); wire(v, $('.panel')); v.show();
  $('#guess').onclick = () => viewGuess(o, g);
}

/* ── Прогресс и настройки ── */
function viewProgress() {
  document.body.dataset.op = '';
  const days = [...Array(28)].map((_, i) => { const t = Date.now() - (27 - i) * DAY, d = Store.d.days[dayKey(t)] || { l: 0, p: 0 }; return [t, d.l, d.p]; });
  App.innerHTML = `<div class="book"><h1>Прогресс</h1>
   <section><h2>Последние четыре недели</h2><div class="cal">${days.map(([t, l, p]) => { const n = l * 2 + p, lv = !n ? 0 : n < 8 ? 1 : n < 20 ? 2 : 3; return `<span class="l${lv}" title="${new Date(t).toLocaleDateString('ru', { day: 'numeric', month: 'long' })}: вариантов ${l}, задач ${p}"></span>`; }).join('')}</div><p class="mute">Чем темнее клетка, тем больше сделано за день.</p></section>
   ${OPEN.map(o => `<section data-op="${o.id}"><h2>${o.title}</h2><p>Тактический рейтинг: ${Math.round(Store.d.rating[o.id] || 1300)}. Решено задач: ${solvedIn(o)} из ${PUZZLES[o.id].length}.</p><div class="scroll"><table><thead><tr><th>Раздел</th><th>Знаю</th><th>Учу</th><th>Не учил</th></tr></thead><tbody>${o.chapters.map(c => { const L = o.lines.filter(l => l.ch === c.id).map(l => SRS.get(lineKey(o, l))); const a = L.filter(s => s && s.box >= 3).length, b = L.filter(s => s && s.box < 3).length; return `<tr><td>${inline(c.title)}</td><td>${a}</td><td>${b}</td><td>${L.length - a - b}</td></tr>`; }).join('')}</tbody></table></div></section>`).join('')}
   <section><h2>Настройки</h2><div class="form"><label>Запись ходов <select id="nota"><option value="fig">Значки фигур</option><option value="ru">Русские буквы: Кf3</option><option value="en">Английские буквы: Nf3</option></select></label>
     <label>Оформление <select id="theme"><option value="">Как в системе</option><option value="light">Светлое</option><option value="dark">Тёмное</option></select></label></div></section>
   <section><h2>Перенос на другое устройство</h2><p>Прогресс хранится в этом браузере. Сохраните его в файл и загрузите на другом устройстве.</p><div class="btns"><button class="btn" id="exp">Сохранить в файл</button><button class="btn" id="imp">Загрузить из файла</button><input type="file" id="file" accept=".json" hidden><button class="btn" id="reset">Стереть прогресс</button></div><p id="msg" role="status"></p></section></div>`;
  $('#nota').value = Store.d.nota; $('#theme').value = Store.d.theme;
  $('#nota').onchange = e => { Store.d.nota = e.target.value; Store.save(); };
  $('#theme').onchange = e => { Store.d.theme = e.target.value; Store.save(); if (e.target.value) document.documentElement.dataset.theme = e.target.value; else delete document.documentElement.dataset.theme; };
  $('#exp').onclick = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(Store.d)], { type: 'application/json' })); a.download = `debut-progress-${dayKey()}.json`; a.click(); };
  $('#imp').onclick = () => $('#file').click();
  $('#file').onchange = async e => { try { const d = JSON.parse(await e.target.files[0].text()); if (!d.lines || !d.puz) throw 0; Object.assign(Store.d, d); Store.save(); viewProgress(); $('#msg').textContent = 'Прогресс загружен.'; } catch (x) { $('#msg').textContent = 'Это не файл прогресса. Выберите файл debut-progress-….json, сохранённый здесь.'; } };
  $('#reset').onclick = e => { const b = e.target; if (b.dataset.sure) { Object.assign(Store.d, { lines: {}, puz: {}, rating: {}, days: {} }); Store.save(); viewProgress(); $('#msg').textContent = 'Прогресс стёрт.'; } else { b.dataset.sure = 1; b.textContent = 'Точно стереть всё?'; } };
}
