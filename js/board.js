/* Обёртка над chessground: показ позиции, стрелки, ввод хода, выбор фигуры при превращении */
const REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches;
let boards = [];
function dropBoards() { boards.forEach(b => b.cg.destroy()); boards = []; }
const shapesOf = (arrows = [], marks = [], brush = 'green') => [...arrows.map(a => ({ orig: a.slice(0, 2), dest: a.slice(2, 4), brush })), ...marks.map(m => ({ orig: m, brush: 'yellow' }))];

class Board {
  constructor(el, { orientation = 'white', view = false, onMove } = {}) {
    this.el = el; this.onMove = onMove; this.orientation = orientation;
    this.cg = Chessground(el, { orientation, viewOnly: view, coordinates: !view, addPieceZIndex: false,
      animation: { enabled: !REDUCED, duration: 180 }, highlight: { lastMove: true, check: true },
      movable: { free: false, color: undefined, showDests: true, events: { after: (f, t) => this.moved(f, t) } },
      premovable: { enabled: false }, drawable: { enabled: !view, brushes: { green: { key: 'g', color: '#2f7d4f', opacity: .85, lineWidth: 10 }, yellow: { key: 'y', color: '#d79a1c', opacity: .95, lineWidth: 10 }, red: { key: 'r', color: '#b3363c', opacity: .85, lineWidth: 10 }, blue: { key: 'b', color: '#2c62b5', opacity: .85, lineWidth: 10 } } } });
    boards.push(this);
  }
  /* turnOnly: 'white' | 'black' | 'both' | null — кто может ходить */
  set(fen, { last, movable = null, shapes = [] } = {}) {
    this.fen = fen; this.chess = new Chess(fen);
    const turn = this.chess.turn() === 'w' ? 'white' : 'black';
    const can = movable === 'both' || movable === turn, dests = new Map();
    if (can) for (const m of this.chess.moves({ verbose: true })) { if (!dests.has(m.from)) dests.set(m.from, []); dests.get(m.from).push(m.to); }
    this.cg.set({ fen, turnColor: turn, lastMove: last ? [last.slice(0, 2), last.slice(2, 4)] : undefined, check: this.chess.inCheck() ? turn : false, movable: { color: can ? turn : undefined, dests } });
    this.cg.setAutoShapes(shapes);
  }
  shapes(s) { this.cg.setAutoShapes(s); }
  flip() { this.cg.toggleOrientation(); }
  async moved(from, to) {
    const p = this.chess.get(from);
    let promo = '';
    if (p && p.type === 'p' && (to[1] === '8' || to[1] === '1')) promo = await this.ask(p.color);
    this.onMove && this.onMove(from + to + promo);
  }
  ask(color) {
    return new Promise(res => {
      const d = document.createElement('div'); d.className = 'promo'; d.setAttribute('role', 'dialog'); d.setAttribute('aria-label', 'Превращение пешки');
      const c = color === 'w' ? 'white' : 'black';
      d.innerHTML = [['q', 'queen', 'Ферзь'], ['n', 'knight', 'Конь'], ['r', 'rook', 'Ладья'], ['b', 'bishop', 'Слон']].map(([k, n, t]) => `<button data-k="${k}" aria-label="${t}"><span class="cg-wrap"><piece class="${n} ${c}"></piece></span></button>`).join('');
      d.onclick = e => { const b = e.target.closest('button'); if (b) { d.remove(); res(b.dataset.k); } };
      this.el.parentElement.appendChild(d); $('button', d).focus();
    });
  }
}
function uciMove(chess, uci) { return chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] || undefined }); }

/* Маленькие диаграммы: <div class="mini" data-pos='{"moves":...,"arrows":[...],"marks":[...]}' data-side="black"> */
function fillMinis(root) {
  $$('.mini', root).forEach(el => {
    const p = JSON.parse(el.dataset.pos); let fen = p.fen, last;
    if (!fen) { const q = parse(p.moves), m = q.moves[q.moves.length - 1]; fen = m.fen; last = m.uci; }
    const b = new Board(el, { orientation: el.dataset.side || 'white', view: true });
    b.set(fen, { last, shapes: shapesOf(p.arrows, p.marks) });
  });
}
const mini = (pos, side) => `<div class="boardbox"><div class="mini" data-side="${side}" data-pos="${esc(JSON.stringify(pos))}"></div></div>`;
