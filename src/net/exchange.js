/* exchange.js: the telephone exchange. Two devices that have never heard of each other have to meet somewhere.
   They meet at a public message board, under an address that comes out of the number they both know, and leave sealed notes.
   The boards (MQTT, over a web socket) belong to other people, who let anybody use them and promise nothing. So we use several at once,
   and once the two devices have found each other they hardly need them any more. */
(function (G) {
  'use strict';
  /* Anybody with a board of their own can put it here. All of them must be the same for both players. */
  G.EXCHANGES = G.EXCHANGES || ['wss://broker.emqx.io:8084/mqtt', 'wss://broker.hivemq.com:8884/mqtt', 'wss://mqtt.eclipseprojects.io:443/mqtt', 'wss://test.mosquitto.org:8081/mqtt'];
  /* How long to wait before the same board gets another note, in ms: 64, but this one passes on no more than ten a second from each of us, and is silent about the rest. A few of the ten are for other things. */
  G.PACE = Object.assign({ 'broker.emqx.io:8084': 130 }, G.PACE);
  G.unseen = () => !!globalThis.document && document.hidden;          // then a timer may take a minute
  const LONG = 65536, now = () => performance.now(), ascii = s => Uint8Array.from(s, c => c.charCodeAt(0) & 127);

  /* ---- as much of MQTT 3.1.1 as two people on the telephone need ---- */
  const join = (...l) => { const out = new Uint8Array(l.reduce((n, a) => n + a.length, 0)); let i = 0; for (const a of l) { out.set(a, i); i += a.length; } return out; };
  const word = s => { const b = ascii(s); return join([b.length >> 8, b.length & 255], b); };
  const pack = (head, ...body) => { const b = join(...body), size = []; let n = b.length; do { size.push(n & 127 | (n > 127 ? 128 : 0)); n >>= 7; } while (n); return join([head], size, b); };
  const M = {
    hello: (id, who = []) => pack(0x10, word('MQTT'), [4, 2 | (who.length > 0 && 128) | (who.length > 1 && 64), 0, 60], word(id), ...who.map(word)), listen: topic => pack(0x82, [0, 1], word(topic), [0]), leave: (topic, data) => pack(0x30, word(topic), data), ping: () => pack(0xC0), bye: () => pack(0xE0),
    /* The first whole packet in here: { type, flags, body, rest }. Nothing, if it has not all come yet; false, if it is no good.
       One that is longer than anything we want to read is so many bytes to let go by. Anybody can leave such a thing at an address, and the board would give it to us again every time we come. */
    first(b) {
      let n = 0, i = 1; for (let k = 0; ; k++, i++) { if (k > 3) return false; if (i >= b.length) return null; n |= (b[i] & 127) << (7 * k); if (!(b[i] & 128)) { i++; break; } }
      if (n > LONG) return { type: 0, flags: 0, body: b.subarray(0, 0), rest: b.subarray(Math.min(b.length, i + n)), skip: Math.max(0, i + n - b.length) }; return b.length < i + n ? null : { type: b[0] >> 4, flags: b[0] & 15, body: b.subarray(i, i + n), rest: b.subarray(i + n) };
    },
  };

  /* One board. It is tried again for as long as anybody wants it, a little more slowly each time; also if it lets us in, and throws us out again at once. */
  class Board {
    /* If it wants a name and a password, they are in front of the address, wss://name:password@..., where no browser would take them. */
    constructor(url, o) { const m = /^(\w+:\/\/)([^:@/]*)(?::([^@/]*))?@(.*)/.exec(url); this.url = m ? m[1] + m[4] : url; this.who = m ? [m[2], m[3]].filter(x => x !== undefined).map(decodeURIComponent) : []; this.pace = G.PACE[this.url.split('/')[2]] || 64; this.sent = -Infinity; this.o = o; this.up = false; this.tries = 0; this.rtt = null; this.over = false; this.ws = null; this.open(); }
    open() {
      const was = this.ws; this.ws = null; if (was) try { was.close(); } catch (e) { /* it never opened */ }
      clearTimeout(this.timer); this.up = false; this.rest = new Uint8Array(0); this.skip = 0; this.seen = now(); this.pinged = -Infinity; let ws;
      try { ws = this.ws = new WebSocket(this.url, 'mqtt'); } catch (e) { this.lost(); return; }
      ws.binaryType = 'arraybuffer'; const ours = f => e => { if (this.ws === ws) f(e); };
      this.timer = setTimeout(ours(() => this.lost()), 9000);
      ws.onopen = ours(() => ws.send(M.hello('m' + G.token(10), this.who))); ws.onclose = ours(() => this.lost()); ws.onerror = () => {}; ws.onmessage = ours(e => { if (e.data instanceof ArrayBuffer) this.feed(new Uint8Array(e.data)); });
    }
    feed(b) {
      this.seen = now(); if (this.skip) { const n = Math.min(this.skip, b.length); this.skip -= n; b = b.subarray(n); } b = this.rest.length ? join(this.rest, b) : b;
      for (let p; b.length > 1; b = p.rest) {
        p = M.first(b); if (p === false) { this.lost(); return; } if (!p) break; const x = p.body; if (p.skip) this.skip = p.skip;
        if (p.type === 2) { if (x[1]) { this.tries = Math.max(this.tries, 4); this.lost(); return; } this.ws.send(M.listen(this.o.hearAt)); }
        else if (p.type === 9) { if (x[2] > 2) { this.lost(); return; } clearTimeout(this.timer); this.up = true; this.since = now(); this.o.news(); }
        else if (p.type === 3 && x.length > 2) { let i = 2 + (x[0] << 8 | x[1]); if (p.flags & 6) i += 2; if (i <= x.length) this.o.hear(x.slice(i), this); }
      }
      this.rest = b.slice();
    }
    lost() {
      const ws = this.ws, wait = Math.min(15000, 700 * 2 ** this.tries++) * (0.7 + 0.6 * Math.random()); this.ws = null; this.up = false; this.rtt = null; clearTimeout(this.timer);
      if (ws) try { ws.close(); } catch (e) { /* it never opened */ } if (this.over) return; if (G.unseen() && this.tries < 4) this.open(); else this.timer = setTimeout(() => this.open(), wait); this.o.news();
    }
    put(data) { if (this.up && this.ws.readyState === 1 && this.ws.bufferedAmount < LONG) this.ws.send(M.leave(this.o.speakAt, data)); }
    /* Every second or so; but only once a minute, if the page is out of sight and the browser is saving its strength. So it is not the silence that counts, but a question without an answer. */
    beat() { if (!this.up) return; const t = now(); if (t - this.since > 3000) this.tries = t - this.since > 10000 ? 0 : Math.min(this.tries, 2); if (this.pinged > this.seen) { if (t > this.due) this.lost(); } else if (t - this.seen > 20000) this.ask(8000); }
    /* Are you still there? They have this long to say so. */
    ask(ms) { const t = now(); if (!(this.pinged > this.seen)) { this.pinged = t; this.due = t + ms; this.ws.send(M.ping()); } else this.due = Math.min(this.due, t + ms); }
    close() { this.over = true; if (this.up) try { this.ws.send(M.bye()); } catch (e) { /* then not */ } this.lost(); }
  }

  /* All of them together. o: hearAt, speakAt: the two addresses; hear(bytes, board); news(): one has come or gone. */
  class Exchange {
    constructor(o) { this.boards = []; const b = Object.assign({}, o, { news: () => { if (this.boards.length) o.news(); } }); this.boards = G.EXCHANGES.map(url => new Board(url, b)); this.last = now(); this.clock = Date.now(); this.timer = setInterval(() => this.beat(), 1000); }
    /* If the last second took five, this device has been asleep. */
    beat() { const c = Date.now(), slept = c - this.clock > 5000; this.clock = c; if (slept) this.wake(true); for (const x of this.boards) x.beat(); if (this.up.length) this.last = now(); }
    get up() { return this.boards.filter(b => b.up); }
    /* Nobody at all, and all of them have been tried. */
    get dead() { return !this.up.length && (this.boards.every(b => b.tries > 1) || now() - this.last > 9000); }
    /* Those that go all the way to the other one and back, the quickest first. */
    get best() { return this.up.filter(b => b.rtt !== null).sort((a, b) => a.rtt - b.rtt); }
    put(data) { for (const b of this.boards) b.put(data); }
    /* The device has been asleep, and does not know yet that nobody is holding the other end. Or it has gone quiet, and we would like to know whether that is them or us.
       fresh: something has just changed for the better, so whoever is still waiting for an answer from before had better ask again. */
    wake(fresh) { for (const b of this.boards) if (b.over) continue; else if (b.up) b.ask(2500); else if (b.ws === null || fresh && now() - b.seen > 1500) { b.tries = 0; b.open(); } }
    close() { clearInterval(this.timer); for (const b of this.boards) b.close(); }
  }

  /* Letters nobody has thought of before. */
  G.token = n => [...crypto.getRandomValues(new Uint8Array(n))].map(x => 'abcdefghijkmnpqrstuvwxyz23456789'[x & 31]).join('');
  G.Exchange = Exchange; G.Exchange.M = M; G.Exchange.join = join;
})(globalThis.G = globalThis.G || {});
