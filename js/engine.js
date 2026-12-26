/* Stockfish 19 (lite, один поток) в Web Worker */
const Engine = {
  w: null, cb: null, ready: null, busy: false,
  start() {
    if (this.ready) return this.ready;
    this.ready = new Promise((res, rej) => {
      if (location.protocol === 'file:') return rej(new Error('Движок не запускается из файла на диске. Откройте сайт через GitHub Pages или локальный сервер.'));
      try { this.w = new Worker('vendor/stockfish/stockfish-19-lite-single.js'); } catch (e) { return rej(new Error('Браузер не смог запустить движок.')); }
      this.w.onerror = () => rej(new Error('Браузер не смог загрузить движок. Проверьте, что папка vendor/stockfish загружена на сайт.'));
      this.w.onmessage = e => { const l = String(e.data); if (l === 'uciok') res(); else this.line(l); };
      this.w.postMessage('uci');
    });
    this.ready.catch(() => { this.ready = null; });
    return this.ready;
  },
  line(l) {
    if (!this.job) return;
    if (l.startsWith('bestmove')) { const j = this.job; this.job = null; if (!j.dead) j.done && j.done(l.split(' ')[1], j.info); if (this.next) { const n = this.next; this.next = null; this.run(n); } return; }
    const m = l.match(/ depth (\d+).* score (cp|mate) (-?\d+).* pv (.+)/);
    if (m && !this.job.dead) { const s = this.job.turn === 'w' ? 1 : -1; this.job.info = { depth: +m[1], kind: m[2], v: s * m[3], pv: m[4].split(' ') }; this.job.tick && this.job.tick(this.job.info); }
  },
  run(j) { this.job = j; this.w.postMessage('setoption name Skill Level value ' + (j.skill ?? 20)); this.w.postMessage('position fen ' + j.fen); this.w.postMessage('go ' + j.go); },
  async go(j) { await this.start(); j.turn = j.fen.split(' ')[1]; if (this.job) { this.job.dead = true; this.next = j; this.w.postMessage('stop'); } else this.run(j); },
  stop() { if (this.job) { this.job.dead = true; this.next = null; this.w.postMessage('stop'); } },
};
const evalText = i => i.kind === 'mate' ? `мат в ${Math.abs(i.v)}` : (i.v > 0 ? '+' : i.v < 0 ? '−' : '') + (Math.abs(i.v) / 100).toFixed(1).replace('.', ',');
const evalPct = i => i.kind === 'mate' ? (i.v > 0 ? 100 : 0) : 50 + 50 * (2 / (1 + Math.exp(-0.00368 * i.v)) - 1);
function pvText(fen, pv, n = 6) { const c = new Chess(fen), o = []; let i = (+fen.split(' ')[5] - 1) * 2 + (fen.split(' ')[1] === 'b' ? 1 : 0); pv.slice(0, n).forEach((u, k) => { try { const m = uciMove(c, u); o.push((i % 2 === 0 || k === 0 ? num(i) : '') + san(m.san)); i++; } catch (e) {} }); return o.join(' '); }
