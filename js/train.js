/* Тренажёр вариантов, угадывание ходов, тактика, игра с движком */
const pieceAt = (fen, sq) => { const p = new Chess(fen).get(sq); return p ? NAMES[p.type] : ''; };
const wait = ms => new Promise(r => setTimeout(r, ms));
let runId = 0;

/* Провести игрока по линии. on.* — колбэки. Возвращает число ошибок или null, если ушли со страницы */
function walk(board, line, { side, from = 0, to, say, alt, hintAfter = 1, onStep }) {
  const me = side === 'white' ? 0 : 1, id = ++runId, end = to ?? line.moves.length;
  return new Promise(res => {
    let i = from, errors = 0, tries = 0;
    const fen = () => i ? line.moves[i - 1].fen : line.start;
    const draw = (can, shapes) => board.set(fen(), { last: i ? line.moves[i - 1].uci : undefined, movable: can ? side : null, shapes });
    const step = async () => {
      if (id !== runId) return res(null);
      onStep && onStep(i);
      if (i >= end) { draw(false); return res(errors); }
      if (i % 2 !== me) { draw(false); await wait(i === from ? 500 : 650); if (id !== runId) return res(null); i++; return step(); }
      tries = 0; draw(true); say('ask', i);
    };
    board.onMove = u => {
      const m = line.moves[i]; if (!m || id !== runId) return;
      const c = new Chess(fen()); let mate = false; try { uciMove(c, u); mate = c.isCheckmate(); } catch (e) {}
      if (u === m.uci || (mate && m.san.endsWith('#'))) { i++; say('good', i - 1); draw(false); return step(); }
      const other = alt && alt(i, u);
      if (other) { draw(true); return say('alt', i, other); }
      errors++; tries++;
      const sh = tries > hintAfter ? shapesOf([m.uci.slice(0, 4)]) : [{ orig: m.from, brush: 'yellow' }];
      draw(true, sh); say(tries > hintAfter ? 'show' : 'bad', i);
    };
    board.hint = () => { const m = line.moves[i]; if (!m || i % 2 !== me) return; errors++; tries++; board.shapes(tries > hintAfter ? shapesOf([m.uci.slice(0, 4)]) : [{ orig: m.from, brush: 'yellow' }]); say(tries > hintAfter ? 'show' : 'bad', i, null, true); };
    step();
  });
}

/* Интерфейс отработки одного варианта. done(errors) */
function drill(root, o, l, done) {
  const line = parse(l.pgn), ch = o.chapters.find(c => c.id === l.ch), side = o.side, me = side === 'white' ? 0 : 1;
  let from = ch.skip; if (from % 2 !== me) from++; from = Math.min(from, line.moves.length - 1);
  const total = line.moves.slice(from).filter((_, k) => (from + k) % 2 === me).length;
  root.innerHTML = `<div class="study two"><div class="view boardcol"><div class="boardbox"><div class="board"></div></div><div class="nav"><button id="hint">Подсказка</button><a class="button" href="#/o/${o.id}/lines/${l.id}">Открыть теорию</a></div></div>
    <article class="panel"><p class="mute">${o.title}. ${inline(ch.title)}</p><h2>${inline(l.title)}</h2><p class="goal">${inline(l.goal)}</p><p class="status" role="status"></p><p class="steps">Ход <span id="stepn">1</span> из ${total}</p><div class="moves live"></div><div class="btns after"></div></article></div>`;
  const b = new Board($('.board', root), { orientation: side }), st = $('.status', root), mv = $('.moves', root);
  const alt = (i, u) => { const pre = line.moves.slice(0, i).map(m => m.uci).join(' '); const x = o.lines.find(q => { if (q === l) return false; const p = parse(q.pgn).moves; return p[i] && p[i].uci === u && p.slice(0, i).map(m => m.uci).join(' ') === pre; }); return x; };
  const say = (k, i, x, hint) => {
    const m = line.moves[i];
    st.className = 'status ' + (k === 'good' ? 'ok' : k === 'bad' || k === 'show' ? 'err' : '');
    if (k === 'ask' && !st.dataset.keep) st.textContent = 'Ваш ход.';
    if (k === 'good') st.innerHTML = 'Верно.';
    if (k === 'bad') st.innerHTML = `${hint ? 'Ходит' : 'Здесь играют иначе. Ходит'} ${pieceAt(i ? line.moves[i - 1].fen : line.start, m.from)} с ${m.from}.`;
    if (k === 'show') st.innerHTML = `Правильный ход: ${san(m.san)}. Сделайте его на доске.`;
    if (k === 'alt') st.innerHTML = `Этот ход есть в варианте «${inline(x.title)}». Сейчас отрабатываем другой.`;
    delete st.dataset.keep; if (k === 'good') st.dataset.keep = 1;
  };
  $('#hint', root).onclick = () => b.hint && b.hint();
  const onStep = i => {
    $('#stepn', root).textContent = Math.min(total, line.moves.slice(from, i + 1).filter((_, k) => (from + k) % 2 === me).length || 1);
    mv.innerHTML = moveText({ moves: line.moves.slice(0, i) }).replace(/^<div class="moves">|<\/div>$/g, ''); mv.scrollTop = 1e6;
  };
  b.set(from ? line.moves[from - 1].fen : line.start);
  walk(b, line, { side, from: Math.max(0, from - 1), say, alt, onStep }).then(err => {
    if (err === null) return;
    const s = SRS.grade(lineKey(o, l), err), d = STEPS[s.box];
    st.className = 'status ' + (err ? '' : 'ok'); st.innerHTML = (err ? `Готово. Ошибок и подсказок: ${err}.` : 'Без ошибок.') + ` Повторим через ${d} ${plural(d, 'день', 'дня', 'дней')}.`;
    $('#hint', root).hidden = true; done(err, $('.after', root), () => drill(root, o, l, done));
  });
}

function viewTrain(o, id) {
  const one = o.lines.find(l => l.id === id);
  if (one) {
    App.innerHTML = head(o, 'train') + '<div class="run"></div>';
    return drill($('.run'), o, one, (err, el, again) => { const nx = o.lines[o.lines.indexOf(one) + 1]; el.innerHTML = `<button class="btn ${err ? 'main' : ''}">Ещё раз</button>${nx ? `<a class="btn ${err ? '' : 'main'}" href="#/o/${o.id}/train/${nx.id}">Следующий вариант</a>` : ''}<a class="btn" href="#/o/${o.id}/train">Список вариантов</a>`; $('button', el).onclick = again; });
  }
  const q = queue([o.id], 5), n = q.due.length + q.neu.length;
  App.innerHTML = head(o, 'train') + `<div class="book wide"><p class="lead">Вы делаете ходы ${o.side === 'black' ? 'чёрных' : 'белых'}, соперник отвечает по теории. Вариант без ошибок возвращается всё реже: через 1, 3, 7, 16, 35 и 80 дней.</p>
    ${n ? `<div class="btns"><a class="btn main" href="#/today/${o.id}">Начать: ${n} ${plural(n, 'вариант', 'варианта', 'вариантов')}</a></div>` : ''}
    ${o.chapters.map(c => `<section class="chaplist"><h2>${inline(c.title)} <small>${inline(c.moves)}</small></h2><ul>${o.lines.filter(l => l.ch === c.id).map(l => { const s = SRS.label(lineKey(o, l)); return `<li><a href="#/o/${o.id}/train/${l.id}"><span class="dot ${s[0]}"></span><span>${inline(l.title)}</span><small>${s[1]}</small></a></li>`; }).join('')}</ul></section>`).join('')}</div>`;
}

/* Занятие: очередь вариантов, затем задачи */
function viewToday(id) {
  const q = queue(id ? [id] : null, id ? 5 : 3), list = [...q.due.slice(0, 10), ...q.neu]; let i = 0;
  const next = () => {
    if (i >= list.length) { document.body.dataset.op = id || ''; App.innerHTML = `<div class="book done"><h1>Варианты на сегодня готовы</h1><p class="lead">Теперь задачи: они закрепят типичные удары.</p><div class="btns"><a class="btn main" href="${id ? `#/o/${id}/tactics` : '#/mix'}">Решать задачи</a><a class="btn" href="#/">На главную</a></div></div>`; return; }
    const [o, l] = list[i]; document.body.dataset.op = o.id; dropBoards();
    App.innerHTML = `<p class="session">Занятие: вариант ${i + 1} из ${list.length}${SRS.get(lineKey(o, l)) ? '' : `. Новый, сначала можно <a href="#/o/${o.id}/lines/${l.id}">прочитать теорию</a>`}</p><div class="run"></div>`;
    drill($('.run'), o, l, (err, el, again) => { i++; el.innerHTML = `<button class="btn main">${i < list.length ? 'Дальше' : 'Закончить'}</button><button class="btn">Ещё раз</button>`; const [a, b] = $$('button', el); a.onclick = next; b.onclick = () => { i--; again(); }; a.focus(); });
  };
  next();
}

/* ── Угадывание ходов в партии ── */
function viewGuess(o, g) {
  const line = parse(g.pgn), side = o.side, me = side === 'white' ? 0 : 1, from = Math.min(16, line.moves.length - 6);
  dropBoards(); keyHandler = null;
  App.innerHTML = head(o, 'games') + `<div class="study two"><div class="boardcol"><div class="boardbox"><div class="board"></div></div><div class="nav"><button id="hint">Подсказка</button></div></div><article class="panel"><p class="mute">${g.event}, ${g.year}</p><h2>${g.white} — ${g.black}</h2><p class="goal">Найдите ходы ${side === 'black' ? 'чёрных' : 'белых'}. Начинаем с ${(from >> 1) + 1}-го хода. Ваш ход может быть не хуже, но мы идём за партией.</p><p class="status" role="status"></p><div class="moves live"></div><div class="btns after"></div></article></div>`;
  const b = new Board($('.board'), { orientation: side }), st = $('.status'), mv = $('.moves');
  $('#hint').onclick = () => b.hint();
  let right = 0, all = 0;
  const say = (k, i, x, hint) => { const m = line.moves[i]; if (k === 'good') { all++; if (!b.miss) right++; b.miss = 0; st.className = 'status ok'; st.textContent = 'Так и было в партии.'; } if (k === 'bad') { b.miss = 1; st.className = 'status err'; st.innerHTML = `${hint ? 'Ходит' : 'В партии было иначе. Ходит'} ${pieceAt(line.moves[i - 1].fen, m.from)} с ${m.from}.`; } if (k === 'show') { b.miss = 1; st.className = 'status err'; st.innerHTML = `В партии: ${san(m.san)}. Сделайте этот ход.`; } };
  walk(b, line, { side, from, say, onStep: i => { mv.innerHTML = moveText({ moves: line.moves.slice(0, i) }).replace(/^<div class="moves">|<\/div>$/g, ''); mv.scrollTop = 1e6; } }).then(e => { if (e === null) return; st.className = 'status ok'; st.textContent = `Партия окончена. С первой попытки угадано ${right} из ${all}.`; $('.after').innerHTML = `<button class="btn main">Вернуться к разбору</button>`; $('.after button').onclick = () => route(); });
}

/* ── Тактика ── */
const PZ = {}; for (const o of OPEN) PZ[o.id] = PUZZLES[o.id].map(p => ({ id: p[0], r: p[1], ch: p[2], pre: p[3], sol: p[4].split(' '), th: p[5].split(' '), url: p[6], o }));
const flt = { ch: '', th: '', lv: 'auto' };
function pickPuzzle(pool, last) {
  const d = Store.d, now = Date.now(), retry = pool.filter(p => { const s = d.puz[p.id]; return s < 0 && -s <= now && p.id !== last; });
  if (retry.length && Math.random() < .5) return retry[0];
  let free = pool.filter(p => !d.puz[p.id]); if (!free.length) free = pool.filter(p => p.id !== last);
  const near = free.map(p => { const t = (d.rating[p.o.id] || 1300) + { auto: 0, easy: -300, hard: 300 }[flt.lv]; return [Math.abs(p.r - t) + Math.random() * 120, p]; }).sort((a, b) => a[0] - b[0]);
  return near.length ? near[0][1] : null;
}
function puzzleLine(p) {
  const pre = parse(p.pre), c = new Chess(pre.moves[pre.moves.length - 1].fen), sol = p.sol.map(u => uciMove(c, u).san);
  return { line: parse(p.pre + ' ' + sol.join(' ')), n: pre.moves.length };
}
function runPuzzle(root, p, next) {
  const { line, n } = puzzleLine(p), side = p.o.side, first = line.moves[n], c = p.o.chapters.find(x => x.id === p.ch);
  document.body.dataset.op = p.o.id;
  root.innerHTML = `<div class="study two"><div class="view boardcol"><div class="boardbox"><div class="board"></div></div><div class="nav"><button id="hint">Подсказка</button><button id="give">Показать решение</button></div></div><article class="panel"><p class="mute">${p.o.title}. ${inline(c.title)}</p><h2>Ход ${side === 'black' ? 'чёрных' : 'белых'}</h2><p class="status" role="status">Соперник сыграл ${san(first.san)}. Найдите лучший ответ.</p><div class="after"></div></article></div>`;
  let b = new Board($('.board', root), { orientation: side }), st = $('.status', root), failed = false, over = false;
  b.set(line.moves[n - 1].fen, { last: line.moves[n - 1].uci });
  const grade = ok => {
    if (over) return; over = true;
    const d = Store.d, R = d.rating[p.o.id] || 1300, e = 1 / (1 + 10 ** ((p.r - R) / 400)), nr = R + 28 * ((ok ? 1 : 0) - e);
    const was = d.puz[p.id]; if (!(was > 0)) d.rating[p.o.id] = nr;
    d.puz[p.id] = ok ? Date.now() : -(Date.now() + (was < 0 ? 3 : 1) * DAY - 4 * 36e5); logDay('p');
    root.dispatchEvent(new CustomEvent('graded', { detail: ok })); return Math.round(nr - R);
  };
  const finish = ok => {
    const df = grade(ok); $('.nav', root).remove();
    st.className = 'status ' + (ok ? 'ok' : 'err'); st.textContent = ok ? 'Решено.' : 'Не с первого раза. Задача вернётся завтра.';
    $('.after', root).innerHTML = `<p>${p.th.map(t => THEMES[t]).filter(Boolean).filter((t, i, a) => !(t === 'Мат' && a.some(x => x.startsWith('Мат в')))).map(t => `<span class="tag">${t}</span>`).join(' ')}</p><p class="mute">Сложность ${p.r}. Ваш рейтинг ${Math.round(Store.d.rating[p.o.id] || 1300)}${df ? ` (${df > 0 ? '+' : '−'}${Math.abs(df)})` : ''}.</p>
      <div class="btns"><button class="btn main" id="nx">Следующая задача</button><button class="btn" id="how">Как возникла позиция</button><a class="btn" href="https://lichess.org/training/${p.id}" target="_blank" rel="noopener">Открыть на Lichess</a></div>`;
    $('#nx', root).onclick = next; $('#nx', root).focus({ preventScroll: true });
    $('#how', root).onclick = () => { dropBoards(); $('.panel', root).insertAdjacentHTML('beforeend', moveText({ moves: line.moves.map((m, i) => ({ ...m, text: i === n - 1 ? 'Отсюда начинается задача.' : '' })) })); $('#how', root).remove(); const v = new Viewer($('.view', root), { line, orientation: side, at: n + 1 }); wire(v, $('.panel', root)); v.show(); };
  };
  const say = (k, i, x, hint) => { const m = line.moves[i]; if (k === 'good') { st.className = 'status ok'; st.textContent = 'Верно, продолжайте.'; } if (k === 'bad' || k === 'show') { failed = true; st.className = 'status err'; st.innerHTML = k === 'show' ? `Решение: ${san(m.san)}. Сделайте этот ход.` : `${hint ? 'Ходит' : 'Есть ход сильнее. Ходит'} ${pieceAt(line.moves[i - 1].fen, m.from)} с ${m.from}.`; } };
  $('#hint', root).onclick = () => b.hint && b.hint();
  $('#give', root).onclick = async () => { failed = true; const id = ++runId; for (let i = n; i < line.moves.length; i++) { b.set(line.moves[i].fen, { last: line.moves[i].uci }); await wait(800); if (runId !== id) return; } finish(false); };
  walk(b, line, { side, from: n, say }).then(e => { if (e !== null) finish(!failed); });
}
function viewTactics(o, motif) {
  const all = o ? PZ[o.id] : [...OPEN.flatMap(x => PZ[x.id])];
  if (o && motif !== undefined) return viewMotif(o, +motif);
  if (!o) { flt.ch = ''; document.body.dataset.op = ''; }
  const cnt = {}; all.forEach(p => p.th.forEach(t => { cnt[t] = (cnt[t] || 0) + 1; }));
  if (flt.ch && !(o && o.chapters.some(c => c.id === flt.ch))) flt.ch = '';
  App.innerHTML = (o ? head(o, 'tactics') : '<div class="ophead slim"><h1>Задачи по обоим дебютам</h1></div>') + `<div class="filters">${o ? `<label>Вариант <select id="fch"><option value="">Все</option>${o.chapters.map(c => `<option value="${c.id}">${inline(c.title).replace(/<[^>]+>/g, '')} (${all.filter(p => p.ch === c.id).length})</option>`).join('')}</select></label>` : ''}
    <label>Приём <select id="fth"><option value="">Любой</option>${Object.keys(THEMES).filter(t => cnt[t] >= 3).map(t => `<option value="${t}">${THEMES[t]} (${cnt[t]})</option>`).join('')}</select></label>
    <label>Сложность <select id="flv"><option value="easy">Легче</option><option value="auto">По моему рейтингу</option><option value="hard">Сложнее</option></select></label><p id="ses" class="mute"></p></div><div class="run"></div>
    ${o ? `<section class="motifs"><h2>Удары из учебных партий</h2><ul>${o.motifs.map((m, i) => { const g = o.games.find(x => x.id === m.game), L = parse(g.pgn); return `<li><a href="#/o/${o.id}/tactics/${i}">${mini({ fen: L.moves[m.ply - 1].fen }, o.side)}<h3>${m.title}</h3><p class="mute">${g.white.split(' ').pop()} — ${g.black.split(' ').pop()}, ${g.year}</p></a></li>`; }).join('')}</ul></section>` : ''}`;
  const run = $('.run'); let ok = 0, n = 0, last;
  run.addEventListener('graded', e => { n++; if (e.detail) ok++; $('#ses').textContent = `В этом заходе: ${ok} из ${n}`; });
  const next = () => { boards = boards.filter(b => { if (run.contains(b.el)) { b.cg.destroy(); return false; } return true; });
    const pool = all.filter(p => (!flt.ch || p.ch === flt.ch) && (!flt.th || p.th.includes(flt.th))), p = pickPuzzle(pool, last);
    keyHandler = null; if (!p) { run.innerHTML = '<p class="lead">С такими фильтрами задач нет. Выберите другой вариант или приём.</p>'; return; } last = p.id; runPuzzle(run, p, next); };
  for (const [id, k] of [['fch', 'ch'], ['fth', 'th'], ['flv', 'lv']]) { const s = $('#' + id); if (!s) continue; if ([...s.options].some(x => x.value === flt[k])) s.value = flt[k]; else flt[k] = ''; s.onchange = () => { flt[k] = s.value; next(); }; }
  if (o) fillMinis($('.motifs')); next();
}
function viewMotif(o, i) {
  const m = o.motifs[i]; if (!m) return location.hash = `#/o/${o.id}/tactics`;
  const g = o.games.find(x => x.id === m.game), line = parse(g.pgn);
  App.innerHTML = head(o, 'tactics') + `<div class="study two"><div class="boardcol"><div class="boardbox"><div class="board"></div></div><div class="nav"><button id="hint">Подсказка</button></div></div><article class="panel"><p class="mute">${g.white} — ${g.black}, ${g.event}, ${g.year}</p><h2>Ход ${o.side === 'black' ? 'чёрных' : 'белых'}</h2><p class="status" role="status">Найдите удар, который решил партию.</p><div class="after"></div></article></div>`;
  const b = new Board($('.board'), { orientation: o.side }), st = $('.status'); $('#hint').onclick = () => b.hint();
  const say = (k, j, x, hint) => { const mv = line.moves[j]; if (k === 'good') { st.className = 'status ok'; st.textContent = 'Верно, продолжайте.'; } if (k === 'bad') { st.className = 'status err'; st.innerHTML = `${hint ? 'Ходит' : 'В партии сыграли сильнее. Ходит'} ${pieceAt(line.moves[j - 1].fen, mv.from)} с ${mv.from}.`; } if (k === 'show') { st.className = 'status err'; st.innerHTML = `Решение: ${san(mv.san)}.`; } };
  walk(b, line, { side: o.side, from: m.ply, to: m.ply + m.len, say }).then(e => { if (e === null) return; st.className = 'status ok'; st.textContent = m.title + '.'; $('.after').innerHTML = `<p>${inline(m.text)}</p><div class="btns">${o.motifs[i + 1] ? `<a class="btn main" href="#/o/${o.id}/tactics/${i + 1}">Следующий удар</a>` : ''}<a class="btn" href="#/o/${o.id}/games/${g.id}">Вся партия</a><a class="btn" href="#/o/${o.id}/tactics">К задачам</a></div>`; });
}

/* ── Игра с движком ── */
const LV = [['Новичок', 0, 60], ['Любитель', 3, 100], ['Клубный игрок', 7, 200], ['Разрядник', 11, 300], ['Мастер', 15, 500], ['Полная сила', 20, 1000]];
function viewPlay(o, idx) {
  const s = o.sparring[idx];
  if (!s) {
    App.innerHTML = head(o, 'play') + `<p class="lead">Выберите ключевую позицию и доиграйте её. Так видно, понятен ли план, когда теория закончилась.</p><ul class="motifgrid">${o.sparring.map((x, i) => `<li><a href="#/o/${o.id}/play/${i}">${mini({ moves: x.moves }, o.side)}<h2>${x.title}</h2></a></li>`).join('')}</ul>`;
    return fillMinis(App);
  }
  const start = parse(s.moves), me = o.side; let hist = [];
  App.innerHTML = head(o, 'play') + `<div class="study two"><div class="boardcol"><div class="boardbox"><div class="board"></div></div><div class="nav"><button id="undo">Взять ход назад</button><button id="again">Сначала</button><button id="ev">Оценить позицию</button></div></div><article class="panel"><h2>${s.title}</h2><div class="form"><label>Сила соперника <select id="lv">${LV.map((l, i) => `<option value="${i}">${l[0]}</option>`).join('')}</select></label></div><p class="status" role="status">Движок загружается…</p><div class="moves live"></div><div class="btns"><a class="btn" href="#/o/${o.id}/play">Другая позиция</a></div></article></div>`;
  const b = new Board($('.board'), { orientation: me }), st = $('.status'), all = () => [...start.moves, ...hist], fen = () => all().slice(-1)[0].fen;
  $('#lv').value = Store.d.lv ?? 2; $('#lv').onchange = e => { Store.d.lv = +e.target.value; Store.save(); };
  const say = (t, c = '') => { st.className = 'status ' + c; st.innerHTML = t; };
  const push = u => { const c = new Chess(fen()), m = uciMove(c, u); hist.push({ san: m.san, uci: u, fen: c.fen(), text: '' }); };
  let tk = 0;
  const turn = () => {
    const my = ++tk, f = fen(), c = new Chess(f), mine = (c.turn() === 'w' ? 'white' : 'black') === me;
    $('.moves').innerHTML = moveText({ moves: all() }).replace(/^<div class="moves">|<\/div>$/g, ''); $('.moves').scrollTop = 1e6;
    b.set(f, { last: all().slice(-1)[0].uci, movable: mine ? me : null });
    const reps = hist.filter(h => h.fen.split(' ').slice(0, 4).join() === f.split(' ').slice(0, 4).join()).length;
    if (c.isCheckmate()) { b.set(f, { last: all().slice(-1)[0].uci }); return mine ? say('Мат. Выиграл движок. Возьмите ход назад и поищите, где можно было иначе.', 'err') : say('Мат. Вы выиграли!', 'ok'); }
    if (c.isDraw() || c.isStalemate() || reps >= 3) return say('Ничья.');
    if (mine) return say('Ваш ход.');
    say('Соперник думает…'); const l = LV[$('#lv').value];
    Engine.go({ fen: f, skill: l[1], go: 'movetime ' + l[2], done: async u => { await wait(250); if (my !== tk) return; push(u); turn(); } }).catch(e => say(e.message, 'err'));
  };
  b.onMove = u => { push(u); turn(); };
  $('#undo').onclick = () => { if (!hist.length) return; Engine.stop(); do hist.pop(); while (hist.length && (new Chess(fen()).turn() === 'w' ? 'white' : 'black') !== me); turn(); };
  $('#again').onclick = () => { Engine.stop(); hist = []; turn(); };
  $('#ev').onclick = () => { const f = fen(); if ((new Chess(f).turn() === 'w' ? 'white' : 'black') !== me) return; say('Считаю…'); Engine.go({ fen: f, go: 'movetime 1500', done: (u, i) => { if (fen() === f && i) say(`Оценка ${evalText(i)} (плюс — лучше белым). Сильнейшее: ${pvText(f, i.pv, 5)}`); } }).catch(e => say(e.message, 'err')); };
  cleanup = () => { tk++; Engine.stop(); };
  turn(); Engine.start().catch(e => say(e.message, 'err'));
}
