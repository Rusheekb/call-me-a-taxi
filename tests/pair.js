/* pair.js: two pretend devices with a bad telephone line between them. Each runs the page's own evening (src/main.js), without a page. */
'use strict';
const load = require('./load'), S = require('./same'), G = S.all(), TICK = 1000 / 60;
/* the least of a page that src/main.js can be read with */
if (!globalThis.document) globalThis.document = { readyState: 'loading', hidden: false, addEventListener() {}, body: { classList: { toggle() {}, contains: () => false } } };
load('core/input', 'net/stream', 'net/two', 'main');
const own = () => ({ v: 1, far: 0, evening: null, line: null, keys: null, set: { vol: {}, text: 1, calm: false, hints: 1, linger: [0, 0], own: { linger: 0, latch: false } } });

/* The page's Game, with nobody to draw it. What it would have shown is kept in `seen`. */
class Device {
  constructor(o) {
    const me = this; Object.assign(this, { hz: 60, next: 0, was: null, clock: 1, name: '', asleep: false, desk: null, seen: [], plays: 0, over: 0, last: null, slow: 0 }, o);
    const g = this.g = Object.create(G.Game.prototype); g.saved = this.saved || (this.saved = own()); g.two = null; g.paused = false; g.acc = g.then = 0; g.warm = () => { me.slow = me.paint || 0; }; g.save = () => {}; g.hush = () => {};
    g.view = { busy: false, reset() {}, before() {}, after() {} }; g.ui = { open: false, seats() {}, joined() {}, foot() {}, note() {}, news() {}, told(what, theirs) { me.seen.push([what, theirs]); }, unwrite() { me.desk = null; this.waiting = null; }, write(w) { me.desk = w; }, wait(w) { this.waiting = w; me.desk = { waiting: true, ask: w.ask }; } };
    g.keys = seat => (me.keys ? me.keys(seat, me) : 0); const play = g.play; g.play = function (a, b, busy) { me.plays++; play.call(this, a, b, busy); if (me.after) me.after(me); };
    const over = g.over; g.over = function () { me.over++; me.last = S.look(this.d); over.call(this); };
    g.d = new G.Director({ help: {} }); g.d.game = g;
  }
  menu(on) { this.g.ui.open = on; this.g.pause(on); }
  frame(now) {
    if (this.was === null) this.was = now; const gap = Math.min(100, now - this.was) * this.clock, g = this.g; this.was = now; if (this.asleep || !g.two) return;
    g.view.busy = this.slow > 0; if (this.slow > 0) this.slow--; if (g.hold && !g.view.busy) { g.hold = false; g.two.say('up', g.two.goes); }
    const t = g.two; t.run(gap); if (g.two === t) this.said = t.news;
  }
}

/* o: lat, jit, loss, dup, cut(now): what the line is like. A is the host. */
class Pair {
  constructor(o) {
    this.o = Object.assign({ lat: 30, jit: 10, loss: 0, dup: 0, seed: 5 }, o); this.rng = new G.util.Rng(this.o.seed); this.now = 0; this.wire = []; this.bytes = 0; this.sent = 0; this.biggest = 0;
    this.a = new Device(Object.assign({ name: 'host' }, this.o.a)); this.b = new Device(Object.assign({ name: 'guest' }, this.o.b)); this.ring(this.a, true); this.ring(this.b, false);
  }
  /* A device with a line: at the beginning, and again after the page has been reloaded. */
  ring(d, host, before) { d.line = new G.Two(d.g, { host, before, now: () => this.now, send: (what, x) => this.post(d, what, x) }); }
  post(from, what, x) {
    const o = this.o, text = JSON.stringify([what, x]), R = () => this.rng.next(); this.sent++; this.bytes += text.length; this.biggest = Math.max(this.biggest, text.length);
    if (o.cut && o.cut(this.now) || R() < o.loss) return; const lat = typeof o.lat === 'function' ? o.lat(this.now) : o.lat;
    for (let i = R() < o.dup ? 2 : 1; i > 0; i--) this.wire.push({ at: this.now + lat + R() * o.jit, to: from === this.a ? 'b' : 'a', text });
  }
  /* until something is true, or for so many milliseconds */
  run(ms, done) {
    const end = this.now + ms;
    while (this.now < end) {
      this.now++; const due = this.wire.filter(w => w.at <= this.now); if (due.length) { this.wire = this.wire.filter(w => w.at > this.now); for (const w of due) { const [what, x] = JSON.parse(w.text); this[w.to].line.hear(what, x); } }
      for (const d of [this.a, this.b]) if (this.now >= d.next) { d.next = this.now + 1000 / d.hz; d.frame(this.now); if (Math.floor(this.now / 100) !== d.beat) { d.beat = Math.floor(this.now / 100); d.line.pulse(); } }
      if (done && done(this)) return true;
    }
    return !done;
  }
  /* Both of them at the same tick, and nothing different between the two evenings. */
  same() {
    const A = this.a.line, B = this.b.line, at = {}; if (A.e !== B.e) return 'not the same beginning: ' + A.e + ' / ' + B.e;
    for (const [k, t] of [['a', A], ['b', B]]) { const f = t.tick; at[k] = new Map(); t.tick = function (x) { f.call(this, x); at[k].set(x.n, [S.look(this.game.d), this.game.d.def && this.game.d.def.id]); }; }
    let n = null; this.run(4000, () => { for (const k of at.a.keys()) if (at.b.has(k)) { n = k; return true; } return false; }); delete A.tick; delete B.tick;
    if (n === null) return 'they never came to the same tick'; const x = at.a.get(n), y = at.b.get(n); return x[0] === y[0] && x[1] === y[1] ? '' : `not the same after tick ${n}: ${x} / ${y}`;
  }
}
module.exports = { G, S, Pair, Device, own, TICK };
