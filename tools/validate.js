// Проверка курса: node tools/validate.js
// Находит невозможные ходы в вариантах, партиях, диаграммах и задачах.
const fs = require('fs'), path = require('path'), vm = require('vm');
const root = path.join(__dirname, '..'), ctx = { window: {}, console }; vm.createContext(ctx);
const run = f => vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), ctx, { filename: f });
run('vendor/lib.js'); vm.runInContext('window.Chess = Lib.Chess', ctx);
fs.readdirSync(path.join(root, 'data')).filter(f => f.endsWith('.js')).forEach(f => run('data/' + f));
const { OPENINGS, PUZZLES, Chess } = ctx.window; let bad = 0, n = 0;
const play = (where, s, c = new Chess()) => { for (const t of s.replace(/\{[^}]*\}/g, ' ').trim().split(/\s+/)) { try { c.move(t); } catch (e) { bad++; console.log('ОШИБКА', where, 'ход', t, c.fen()); return null; } } n++; return c; };
for (const o of OPENINGS) {
  const ch = new Set(o.chapters.map(c => c.id)), ids = new Set();
  for (const l of [...o.lines, ...o.games]) { play(`${o.id}/${l.id}`, l.pgn); if (!ch.has(l.ch)) { bad++; console.log('ОШИБКА', l.id, 'нет раздела', l.ch); } if (ids.has(l.id)) { bad++; console.log('ОШИБКА повтор id', l.id); } ids.add(l.id); }
  for (const s of o.overview) if (s.board && s.board.moves) play(`${o.id}: ${s.title}`, s.board.moves);
  for (const s of o.sparring) play(`${o.id}: ${s.title}`, s.moves);
  for (const p of PUZZLES[o.id] || []) { const c = play('задача ' + p[0], p[3]); if (c) for (const u of p[4].split(' ')) try { c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }); } catch (e) { bad++; console.log('ОШИБКА задача', p[0], u); } }
}
console.log(`Проверено: ${n}. Ошибок: ${bad}.`); process.exit(bad ? 1 : 0);
