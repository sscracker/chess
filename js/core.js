/* Общие вещи: хранилище, разбор вариантов, запись ходов, интервальное повторение */
const { Chess, Chessground } = Lib;
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const plural = (n, a, b, c) => { const m = n % 100, k = n % 10; return m > 10 && m < 20 ? c : k === 1 ? a : k > 1 && k < 5 ? b : c; };

/* ── Хранилище ── */
const KEY = 'debut-v1';
const Store = {
  d: { lines: {}, puz: {}, rating: {}, days: {}, nota: 'fig', theme: '' },
  load() { try { Object.assign(this.d, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) {} },
  save() { try { localStorage.setItem(KEY, JSON.stringify(this.d)); } catch (e) {} },
};
Store.load();
const DAY = 864e5;
const dayKey = (t = Date.now()) => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
function logDay(what) { const k = dayKey(), o = Store.d.days[k] = Store.d.days[k] || { l: 0, p: 0 }; o[what]++; Store.save(); }
function streak() { let n = 0, t = Date.now(); if (!Store.d.days[dayKey(t)]) t -= DAY; while (Store.d.days[dayKey(t)]) { n++; t -= DAY; } return n; }

/* ── Дебюты ── */
const OPEN = window.OPENINGS;
const opening = id => OPEN.find(o => o.id === id);
const parsed = new Map();
/* 'e4 {текст} e5' → [{san, uci, from, to, fen, text}] */
function parse(pgn, startFen) {
  const k = pgn + (startFen || '');
  if (parsed.has(k)) return parsed.get(k);
  const c = startFen ? new Chess(startFen) : new Chess(), out = [];
  for (const t of pgn.match(/\{[^}]*\}|\S+/g) || []) {
    if (t[0] === '{') { if (out.length) out[out.length - 1].text = t.slice(1, -1); continue; }
    if (/^\d+\.+$/.test(t)) continue;
    const m = c.move(t.replace(/^\d+\.+/, ''));
    out.push({ san: m.san, uci: m.from + m.to + (m.promotion || ''), from: m.from, to: m.to, fen: c.fen(), text: '' });
  }
  const r = { start: startFen || new Chess().fen(), moves: out };
  parsed.set(k, r); return r;
}

/* ── Запись ходов ── */
const FIG = { K: '♚', Q: '♛', R: '♜', B: '♝', N: '♞' }, RU = { K: 'Кр', Q: 'Ф', R: 'Л', B: 'С', N: 'К' };
const NAMES = { p: 'пешка', n: 'конь', b: 'слон', r: 'ладья', q: 'ферзь', k: 'король' };
const pieceSym = l => Store.d.nota === 'en' ? l : Store.d.nota === 'ru' ? RU[l] : `<i class="fig" aria-label="${NAMES[l.toLowerCase()]}">${FIG[l]}</i>`;
const fmtMoves = s => s.replace(/(^|[^A-Za-z])([KQRBN])(?=[a-h]?[1-8]?x?[a-h][1-8])/g, (_, p, l) => p + pieceSym(l)).replace(/=([QRBN])/g, (_, l) => '=' + pieceSym(l));
const san = s => fmtMoves(esc(s));
const rich = t => esc(t).split(/\n\s*\n/).map(p => `<p>${fmtMoves(p.trim()).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/\n/g, '<br>')}</p>`).join('');
const inline = t => fmtMoves(esc(t)).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');
const num = i => i % 2 ? `${(i >> 1) + 1}…` : `${(i >> 1) + 1}.`;

/* ── Повторение: 1, 3, 7, 16, 35, 80 дней ── */
const STEPS = [0, 1, 3, 7, 16, 35, 80];
const lineKey = (o, l) => o.id + '/' + l.id;
const SRS = {
  get: k => Store.d.lines[k],
  grade(k, errors) {
    const s = Store.d.lines[k] || { box: 0, n: 0 };
    s.box = errors === 0 ? Math.min(s.box + 1, 6) : errors <= 2 ? Math.max(1, s.box - 1) : 1;
    s.n++; s.due = Date.now() + STEPS[s.box] * DAY - 4 * 36e5; s.err = errors;
    Store.d.lines[k] = s; logDay('l'); return s;
  },
  due: k => { const s = Store.d.lines[k]; return s && s.due <= Date.now(); },
  label(k) { const s = Store.d.lines[k]; if (!s) return ['new', 'не учили']; if (s.due <= Date.now()) return ['due', 'пора повторить']; if (s.box >= 4) return ['ok', 'знаю']; const d = Math.max(1, Math.ceil((s.due - Date.now()) / DAY)); return ['go', `через ${d} ${plural(d, 'день', 'дня', 'дней')}`]; },
};
/* Очередь занятия: сначала просроченные, затем не больше трёх новых */
function queue(ids, fresh = 3) {
  const due = [], neu = [];
  for (const o of OPEN) if (!ids || ids.includes(o.id)) for (const l of o.lines) { const k = lineKey(o, l); if (SRS.due(k)) due.push([o, l]); else if (!SRS.get(k)) neu.push([o, l]); }
  due.sort((a, b) => SRS.get(lineKey(...a)).due - SRS.get(lineKey(...b)).due);
  const pick = []; for (let i = 0; pick.length < fresh && i < 60; i++) for (const o of OPEN) { const x = neu.filter(q => q[0] === o)[i]; if (x && pick.length < fresh) pick.push(x); }
  const today = (Store.d.days[dayKey()] || {}).l || 0;
  return { due, neu: today >= 8 ? [] : pick };
}

const THEMES = { fork: 'Вилка', pin: 'Связка', skewer: 'Линейный удар', discoveredAttack: 'Вскрытое нападение', doubleCheck: 'Двойной шах', sacrifice: 'Жертва', greekGift: 'Жертва слона на h7 (h2)', kingsideAttack: 'Атака на короля', queensideAttack: 'Атака на ферзевом фланге', mate: 'Мат', mateIn1: 'Мат в 1 ход', mateIn2: 'Мат в 2 хода', mateIn3: 'Мат в 3 хода', mateIn4: 'Мат в 4 хода', attraction: 'Завлечение', deflection: 'Отвлечение', hangingPiece: 'Незащищённая фигура', trappedPiece: 'Пойманная фигура', intermezzo: 'Промежуточный ход', defensiveMove: 'Защита', quietMove: 'Тихий ход', backRankMate: 'Слабость последней горизонтали', advancedPawn: 'Проходная пешка', capturingDefender: 'Уничтожение защитника', clearance: 'Освобождение поля', exposedKing: 'Открытый король', interference: 'Перекрытие', smotheredMate: 'Спёртый мат', xRayAttack: 'Рентген', promotion: 'Превращение', attackingF2F7: 'Удар на f7 (f2)' };
