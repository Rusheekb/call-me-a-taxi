/* The telephone: numbers, the exchange, and the line between the two who know the number.
   There is no direct way in Node, so everything here goes round by an exchange of our own (tools/exchange.js), and in real time.
   Two real windows with a direct line between them are the business of tools/telephone.js. */
'use strict';
const test = require('node:test'), assert = require('node:assert'), load = require('./load'), OPEN = [], exchange = async (...o) => { const x = await require('../tools/exchange')(...o); OPEN.push(x); return x; };
const G = load('core/util', 'net/exchange', 'net/line'), L = G.Line, M = G.Exchange.M, bytes = s => Uint8Array.from(Buffer.from(s)), join = G.Exchange.join;
const wait = ms => new Promise(r => setTimeout(r, ms)), live = { concurrency: true, skip: typeof WebSocket !== 'function' && 'this needs Node 22 or later, which has web sockets' };
const until = async (what, f, ms) => { const end = Date.now() + (ms || 6000); while (!f()) { if (Date.now() > end) assert.fail('never: ' + what); await wait(10); } };

test('a number can be read out, written down in any old way, or pasted as a link', () => {
  for (let i = 0; i < 500; i++) assert.match(L.number(), /^[2-9]\d{6}$/);
  for (const s of ['4729136', '472 9136', ' (472) 91-36 ', '472.9136', '472\u00a09136', '472–9136', 'https://example.org/2p/#ring=4729136', 'It’s for you. https://example.org/2p/#ring=4729136 ', 'https://example.org/2p/#ring=4729136-abcdefgh23456789']) assert.strictEqual(L.read(s), '4729136', s);
  for (const s of ['https://example.org/2p/#ring=4729136-abcdefgh23456789', 'It’s for you. https://example.org/#ring=4729136-abcdefgh23456789. Bye', 'abcdefgh23456789']) assert.strictEqual(L.word(s), 'abcdefgh23456789', s); for (const s of ['4729136', '#ring=4729136', '#ring=4729136-abcdefgh2345678', '#ring=4729136-abcdefgh234567899', '', undefined, null, {}]) assert.strictEqual(L.word(s), '', String(s));
  for (const s of ['', '472913', '47291366', '1729136', '0729136', 'four', '#ring=472', null, undefined, {}]) assert.strictEqual(L.read(s), null, String(s)); assert.strictEqual(L.read(L.spell('4729136')), '4729136');
});

test('a page that came over https can reach every board, none of them is there twice, and a strict one goes by the same name in both lists', () => {
  const l = G.EXCHANGES.map(u => new URL(u)); assert.deepStrictEqual([...new Set(l.map(u => u.protocol))], ['wss:']); assert.strictEqual(new Set(l.map(u => u.host)).size, l.length);
  for (const strict in G.PACE) for (const u of G.EXCHANGES) if (new URL(u).hostname === strict.split(':')[0]) assert.strictEqual(u.split('/')[2], strict);
});

test('packets come in pieces, several at once, or as nonsense', () => {
  for (const n of [0, 1, 100, 127, 128, 5000, 16383, 16384, 60000]) {
    const p = M.leave('here', new Uint8Array(n).fill(7)), all = join(p, M.ping()); assert.strictEqual(M.first(p.subarray(0, p.length - 1)), null); const f = M.first(all); assert.strictEqual(f.type, 3); assert.strictEqual(f.body.length, n + 6); assert.strictEqual(M.first(f.rest).type, 12);
  }
  assert.strictEqual(M.first(Uint8Array.of(0x30, 0xff, 0xff, 0xff, 0xff, 1)), false); const long = M.first(Uint8Array.of(0x30, 0xff, 0xff, 0x7f, 9, 9)); assert.deepStrictEqual([long.type, long.rest.length, long.skip], [0, 0, 2097151 - 2], 'longer than anything we want to read');
});

/* They say their answer again until they know that it has come, and on a bad line two of them come at once. A real connection takes one, and is offended by the second. */
test('two answers in one gulp do not spoil the direct way', async () => {
  let fed = 0; globalThis.RTCPeerConnection = class {
    constructor() { this.signalingState = 'stable'; this.connectionState = 'new'; this.localDescription = this.remoteDescription = null; this.last = Promise.resolve(); }
    createDataChannel() { return { readyState: 'connecting', bufferedAmount: 0 }; } close() { this.signalingState = 'closed'; } async createOffer() { return { type: 'offer', sdp: 'o' }; } async setLocalDescription(d) { this.localDescription = d; this.signalingState = 'have-local-offer'; } async addIceCandidate() {}
    setRemoteDescription(d) { return this.last = this.last.catch(() => {}).then(async () => { await wait(5); if (this.signalingState !== 'have-local-offer') throw new Error('not in ' + this.signalingState); this.signalingState = 'stable'; this.remoteDescription = d; fed++; }); }
  };
  try {
    const d = new L.Direct({ host: true, peer: null, look() {}, tell() {}, took() {} }), sdp = 'v=0\r\na=candidate:1 1 udp 1 10.0.0.1 9 typ host\r\n'; await d.offer(); const pc = d.pc; await Promise.all([1, 2, 3].map(() => d.sdpFrom(1, sdp).catch(() => d.fail()))); assert.strictEqual(d.pc, pc, 'it has begun again'); assert.strictEqual(fed, 1); assert.strictEqual(d.tries, 0);
    await d.sdpFrom(1, sdp); assert.strictEqual(d.ways.size, 1); d.fail(); await d.offer(); await d.sdpFrom(2, sdp); assert.strictEqual(fed, 2, 'the next time it wants one again'); d.drop();
  } finally { delete globalThis.RTCPeerConnection; }
});

/* A line, and everything that it says to the page. It rings the exchange that is open at that moment, and no other. */
const NUMBERS = new Set();
const number = () => { let n; do n = L.number(); while (NUMBERS.has(n)); NUMBERS.add(n); return n; };
function phone(urls, o) { const p = { news: [], heard: [], starts: [], kept: 0 }; G.EXCHANGES = urls; p.line = new L(Object.assign({ rules: 'one', news: s => p.news.push(s), hear: (w, x) => p.heard.push([w, x]), start: x => p.starts.push(x), keep: () => p.kept++ }, o)); p.has = s => p.news.includes(s); OPEN.push({ close: () => p.line.shut() }); return p; }
/* EXCHANGES is read a little later than the line is made, so nobody else may change it in the meantime. */
let turn = Promise.resolve(); const ring = (urls, o) => (turn = turn.then(async () => { const p = phone(urls, o); await p.line.ready; return p; }));
const both = async (urls, a, b, ms) => { const n = number(), h = await ring(urls, Object.assign({ number: n, host: true }, a)), g = await ring(urls, Object.assign({ number: n }, b)); await until('both of them on the line', () => h.starts.length && g.line.state === 'up' && h.line.state === 'up', ms); return [h, g, n]; };
/* On the direct way each of them learns where the other one lives. */
test('nobody says where they are before both of them have picked up, and then only to the one who is there now', async () => {
  const x = await exchange(0, { slow: 5 }), made = []; globalThis.RTCPeerConnection = class {
    constructor() { made.push(this); this.signalingState = 'stable'; this.connectionState = 'new'; this.localDescription = this.remoteDescription = null; }
    createDataChannel() { return { readyState: 'connecting', bufferedAmount: 0 }; } close() {} async createOffer() { return { type: 'offer', sdp: 'o' }; } async createAnswer() { return { type: 'answer', sdp: 'a' }; } async setLocalDescription(d) { this.localDescription = d; } async setRemoteDescription(d) { this.remoteDescription = d; } async addIceCandidate() {}
  };
  try {
    const up = [false, false], kinds = () => made.map(p => (p.localDescription || {}).type), [h, g, n] = await both([x.url], { both: () => up[0], on: () => up[0] }, { both: () => up[1] }); await wait(1200); assert.deepStrictEqual(kinds(), [], 'they have only just rung'); up[0] = true; await until('the host offers', () => made.length === 1, 1500); await wait(2300); assert.deepStrictEqual(kinds(), ['offer'], 'but the other one has not picked up'); up[1] = true; await until('and now they have', () => made.length === 2, 3000); await until('the answer', () => made[0].remoteDescription, 2000); assert.deepStrictEqual(kinds(), ['offer', 'answer']);
    /* he has been gone for so long that somebody else sits down. On her stage it is still the middle of the play, until it begins again */
    g.line.shut(); h.line.peer.heard -= 46000; h.line.o.start = () => { up[0] = false; h.starts.push(1); }; const c = await ring([x.url], { number: n, both: () => true }); await until('somebody else', () => h.starts.length === 2 && c.line.state === 'up'); await wait(700); assert.deepStrictEqual(kinds(), ['offer', 'answer'], 'and he is told where she lives'); await over(x, h, g, c);
  } finally { delete globalThis.RTCPeerConnection; }
});
const over = async (x, ...l) => { for (const p of l) if (p) p.line.close(); await wait(300); for (const e of [].concat(x)) await e.close(); };

test('on the telephone', live, async t => {
  const all = [], say = (name, f) => all.push(t.test(name, f));                 // all of them at once, each at an exchange of its own

  say('two people meet, and hear each other', async () => {
    const x = await exchange(0, { slow: 10 }), [h, g] = await both([x.url]); assert.deepStrictEqual(h.starts.length, 1); assert.strictEqual(h.starts[0].known, false); assert.ok(h.starts[0].rtt >= 15 && h.starts[0].rtt < 1500, 'rtt ' + h.starts[0].rtt); assert.strictEqual(g.starts.length, 0);
    h.line.send('begin', { a: 1 }); g.line.send('keys', ['x', 2]); await until('something to be heard', () => h.heard.length && g.heard.length); assert.deepStrictEqual(h.heard[0], ['keys', ['x', 2]]); assert.deepStrictEqual(g.heard[0], ['begin', { a: 1 }]);
    assert.strictEqual(h.line.pass, g.line.pass); assert.ok(h.line.pass.length > 20); await over(x, h, g);
  });

  say('it is the newest news that travels, and not every bit of it', async () => {
    const x = await exchange(0, { slow: 5 }), [h, g] = await both([x.url]), n0 = x.told.notes; for (let i = 0; i < 60; i++) { h.line.send('keys', i); await wait(10); } await until('the last of it', () => g.heard.some(l => l[1] === 59)); assert.ok(x.told.notes - n0 < 30, x.told.notes - n0 + ' notes for 60 pieces of news'); await over(x, h, g);
  });

  say('a third person is told that the line is taken, and gets it when it is free', async () => {
    const x = await exchange(0, { slow: 5 }), [h, g, n] = await both([x.url]), c = await ring([x.url], { number: n }); await until('taken', () => c.has('taken')); assert.strictEqual(h.starts.length, 1); assert.strictEqual(h.line.state, 'up'); assert.ok(!g.has('moved'));
    g.line.close(); await until('the host hears it', () => h.has('bye')); await until('then the third one', () => h.starts.length === 2 && c.line.state === 'up', 9000); assert.strictEqual(h.starts[1].known, false); assert.notStrictEqual(h.line.pass, g.line.pass); await over(x, h, c);
  });

  say('somebody with another copy of the rules is not let in, and both of them are told', async () => {
    const x = await exchange(0, { slow: 5 }), n = number(), h = await ring([x.url], { number: n, host: true }), g = await ring([x.url], { number: n, rules: 'two' }); await until('copy, at both ends', () => h.has('copy') && g.has('copy')); assert.strictEqual(h.starts.length, 0); assert.strictEqual(h.line.state, 'copy'); await over(x, h, g);
  });

  say('a page that does not know which copy it has is let in: the stages will find out', async () => { const x = await exchange(0, {}), [h, g] = await both([x.url], { rules: '' }); assert.strictEqual(h.starts.length, 1); await over(x, h, g); });

  say('either of them reloads the page, and is known again', async () => {
    const x = await exchange(0, { slow: 5 }), [h, g, n] = await both([x.url]); await until('the guest has the password', () => g.line.pass); const pass = g.line.pass; g.line.shut(); const g2 = await ring([x.url], { number: n, pass, last: () => 77 });
    await until('the guest is back', () => h.starts.length === 2); assert.deepStrictEqual([h.starts[1].known, h.starts[1].after], [true, 77]); assert.strictEqual(h.line.pass, pass); assert.ok(!h.has('bye')); await until('and hears them', () => g2.line.state === 'up');
    h.line.shut(); const h2 = await ring([x.url], { number: n, host: true, pass }); await until('the host is back', () => h2.starts.length === 1, 12000); assert.deepStrictEqual([h2.starts[0].known, h2.starts[0].after], [true, 77]); h2.line.send('begin', 5); await until('and is heard', () => g2.heard.some(l => l[1] === 5)); await over(x, h2, g2);
  });

  say('the same person in a second window takes the call there, and the first window is told', async () => {
    const x = await exchange(0, { slow: 5 }), [h, g, n] = await both([x.url]); await until('the password', () => g.line.pass); const g2 = await ring([x.url], { number: n, pass: g.line.pass }); await until('moved', () => g.has('moved')); await until('up', () => g2.line.state === 'up' && h.starts.length === 2); assert.strictEqual(h.starts[1].known, true); await wait(1500); assert.strictEqual(h.starts.length, 2, 'they go on taking it from each other'); await over(x, h, g2);
  });

  say('somebody who has only the number does not get the seat of somebody whose telephone has gone dark for half a minute', async () => {
    let play = true; const x = await exchange(0, { slow: 5 }), [h, g, n] = await both([x.url], { on: () => play }); await until('the password', () => g.line.pass); const pass = g.line.pass; g.line.shut(); h.line.peer.heard -= 30000; const c = await ring([x.url], { number: n }); await until('taken', () => c.has('taken')); assert.strictEqual(h.starts.length, 1);
    const g2 = await ring([x.url], { number: n, pass }); await until('back in their own seat', () => h.starts.length === 2 && g2.line.state === 'up'); assert.strictEqual(h.starts[1].known, true); g2.line.shut(); h.line.peer.heard -= 50000; await until('nobody has come back, and somebody else may try', () => h.starts.length === 3 && c.line.state === 'up', 9000); assert.strictEqual(h.starts[2].known, false);
    /* and if there is no play yet, it is not worth waiting for */
    play = false; c.line.shut(); h.line.peer.heard -= 9000; const d = await ring([x.url], { number: n }); await until('at once', () => h.starts.length === 4 && d.line.state === 'up', 3000); await over(x, h, d);
  });

  say('a page that nobody is looking at takes nobody’s seat, and does not keep one from somebody who is looking', async () => {
    let play = false, out = false; const x = await exchange(0, { slow: 5 }), hidden = p => { const say = p.line.atDoor.bind(p.line); p.line.atDoor = (door, m) => say(door, Object.assign(m, { out: 1 })); }, [h, g, n] = await both([x.url], { on: () => play, out: () => out }); await until('the password', () => g.line.pass); const pass = g.line.pass;
    const y = await ring([x.url], { number: n }); await until('taken', () => y.has('taken')); assert.strictEqual(h.starts.length, 1); out = true; await until('whoever is looking has it', () => h.starts.length === 2 && y.line.state === 'up', 3000); out = false; play = true;          // his telephone; and the first page lies about on another table
    hidden(g); g.line.peer.heard -= 20000; await wait(2600); assert.strictEqual(h.starts.length, 2, 'the old page has taken it back'); h.line.peer.heard -= 20000; await wait(1300); assert.strictEqual(h.starts.length, 2, 'as soon as he was away for a moment'); assert.strictEqual(y.line.state, 'up');
    /* and if he looks at the old page again, that is no reason to take her partner away from her in the middle of a scene. Or before it: they have never played together on that one */
    delete g.line.atDoor; g.line.peer.heard -= 20000; await until('taken', () => g.line.state === 'taken', 4000); play = false; await wait(1300); assert.strictEqual(h.starts.length, 2); assert.strictEqual(y.line.state, 'up'); assert.ok(!y.has('moved')); await over(x, h, g, y);
  });

  say('one of them comes back with another copy, in the middle of the evening, and both of them hear of it', async () => {
    const x = await exchange(0, { slow: 5 }); await Promise.all([false, true].map(async host => {
      const [h, g, n] = await both([x.url], { on: () => true }); await until('the password', () => g.line.pass); const pass = g.line.pass, gone = host ? h : g, stays = host ? g : h; gone.line.shut(); await wait(100); stays.line.peer.heard -= 9000;
      const back = await ring([x.url], { number: n, host, pass, rules: 'two' }); await until('whoever has come back is told', () => back.has('copy')); await until('and so is whoever has stayed', () => stays.line.state === 'copy'); back.line.shut(); await wait(100);
      const again = await ring([x.url], { number: n, host, pass, rules: 'one' }); await until('and with the same copy they go on', () => again.line.state === 'up' && stays.line.state === 'up', 9000); await over([], stays, again);
    })); await over(x);
  });

  say('nobody goes on shouting at somebody who has gone to bed', async () => {
    const x = await exchange(0, { slow: 5 }), [h, g, n] = await both([x.url], { on: () => true }); await until('the password', () => g.line.pass); const pass = g.line.pass, talk = setInterval(() => h.line.send('keys', 1), 50), count = async ms => { const was = x.told.notes; await wait(ms); return x.told.notes - was; };
    g.line.shut(); await wait(100); h.line.peer.heard -= 9000; let c = await count(3000); assert.ok(c > 2 && c < 16, c + ' notes in three seconds'); h.line.hope -= 1300e3; await wait(100); c = await count(3000); assert.ok(c < 4, c + ' notes in three seconds, after twenty minutes');
    const g2 = await ring([x.url], { number: n, pass }); await until('back again', () => h.starts.length === 2 && g2.line.state === 'up'); g2.heard.length = 0; await wait(500); assert.ok(g2.heard.length > 3, 'and there it is as quick as ever'); clearInterval(talk); await over(x, h, g2);
  });

  say('when the network is back, nobody waits for what was asked while it was away', async () => {
    const x = await exchange(0, { slow: 5 }), h = await ring([x.url], { number: number(), host: true }), b = h.line.ex.boards[0]; await until('up', () => b.up); x.o.deaf = true; x.cut(); await until('asking again, and hearing nothing', () => !b.up && b.ws && b.ws.readyState === 1, 6000); await wait(1600); x.o.deaf = false; await wait(200); assert.strictEqual(b.up, false);
    h.line.wake(); await until('at once', () => b.up, 1000); await over(x, h);
  });

  say('a board that lets us in and throws us out again is asked less and less often', async () => {
    const x = await exchange(0, { rude: true }), y = await exchange(0, { slow: 5 }), h = await ring([x.url, y.url], { number: number(), host: true }), b = h.line.ex.boards[0]; await until('thrown out four times', () => b.tries > 3, 12000); assert.ok(x.told.calls < 7); x.o.rude = false; b.tries = 0; await until('in, and it may stay', () => b.up && performance.now() - b.since > 200, 14000); await over([x, y], h);
  });

  say('a page that somebody has forgotten does not ring for ever', async () => {
    const x = await exchange(0, { slow: 5 }), [h, g, n] = await both([x.url]); await until('up at both ends', () => g.line.state === 'up'); h.line.shut(); await wait(100); g.line.peer.heard -= 9000; let rung = 0; const ring = g.line.ring.bind(g.line); g.line.ring = () => { rung++; return ring(); };
    await wait(2300); assert.ok(rung > 1, 'it does not ring at all'); g.line.hope -= 3600e3; g.line.rang = performance.now(); rung = 0; await wait(2300); assert.strictEqual(rung, 0); g.line.hope -= 2 * 3600e3; await until('it puts itself down', () => g.line.over, 2000); assert.strictEqual(g.news[g.news.length - 1], 'late'); await over(x, g);
  });

  say('after a laptop has been asleep its boards are dead, and it finds that out in seconds', async () => {
    const x = await exchange(0, { slow: 5 }), y = await exchange(0, { slow: 5 }), [h, g] = await both([x.url, y.url]); await until('both boards', () => g.line.ex.up.length === 2 && h.line.ex.up.length === 2); const guest = l => [...l.topics].some(t => t.endsWith('/a')); x.hang(guest); y.hang(guest); g.line.ex.clock -= 60000; const t = Date.now(); g.heard.length = 0;
    await until('it hears the host again', () => { h.line.send('keys', 1); return g.heard.length; }, 6500); assert.ok(Date.now() - t > 1000); assert.strictEqual(h.starts.length, 1); await over([x, y], h, g);
  });

  say('if the boards that one of them thinks best do not reach the other one, the rest are used before anybody has noticed', async () => {
    const x = await exchange(0, { slow: 5 }), y = await exchange(0, { slow: 10 }), z = await exchange(0, { slow: 60 }), [h, g] = await both([x.url, y.url, z.url]); await until('all the boards', () => h.line.ex.best.length === 3 && g.line.ex.best.length === 3); let last = Date.now(), gap = 0, n = 0; g.line.o.hear = () => { gap = Math.max(gap, Date.now() - last); last = Date.now(); n++; };
    const say = setInterval(() => { h.line.send('keys', 1); g.line.send('keys', 1); }, 50); await wait(800); assert.ok(gap < 400, 'before anything had happened: ' + gap); gap = 0; const guest = l => [...l.topics].some(t => t.endsWith('/a')); x.hang(guest); y.hang(guest); await wait(5000); clearInterval(say); gap = Math.max(gap, Date.now() - last); assert.ok(gap < 2400 && n > 20, `the guest heard nothing for ${gap} ms`); await over([x, y, z], h, g);
  });

  /* One of the public boards passes on ten notes a second from each of us, all in one go, and is silent about the rest: then nothing comes through until the next second. */
  say('a board that is strict about how much anybody may say hears less from us, and loses hardly any of it; the one beside it hears as much as ever', async () => {
    const x = await exchange(0, { slow: 40, most: 10 }), y = await exchange(0, { slow: 60 }), z = await exchange(0, { slow: 40, most: 10 }); G.PACE = Object.assign({}, G.PACE); for (const e of [x, z]) G.PACE[e.url.split('/')[2]] = 130;
    await Promise.all([[x], [z, y]].map(async l => {
      const [h, g] = await both(l.map(e => e.url)); await until('the boards have been measured', () => [h, g].every(p => p.line.ex.best.length === l.length)); await wait(1100); let long = 0; for (const p of [h, g]) { let last = Date.now(); p.line.o.hear = () => { if (Date.now() - last > 300) long++; last = Date.now(); }; }
      const b = l[0].told, fell = b.fell, n = y.told.notes, say = setInterval(() => { h.line.send('keys', 1); g.line.send('keys', 1); }, 16); await wait(4000); clearInterval(say); assert.ok(b.fell - fell < 10, `${b.fell - fell} notes fell`); assert.ok(long < 4, `silent for a third of a second, ${long} times`); if (l.length > 1) assert.ok(y.told.notes - n > 90, `the other board has had only ${y.told.notes - n} notes`); h.line.close(); g.line.close();
    }));
    await over([x, y, z]);
  });

  say('a board that wants a name and a password gets them, and nobody gets in there without', async () => {
    const x = await exchange(0, { slow: 5, key: 'edie:p@ss:word' }), at = who => x.url.replace('//', '//' + who), [h, g] = await both([at('edie:p%40ss:word@')]); g.line.send('keys', 1); await until('it was heard', () => h.heard.length); assert.strictEqual(h.line.ex.boards[0].url, x.url, 'no browser takes an address with a name in it');
    const l = await Promise.all(['', 'edie@', 'edie:else@'].map(who => ring([at(who)], { number: number(), host: true }))); await wait(500); for (const p of l) assert.ok(!p.line.ex.up.length, 'somebody got in'); await over(x, h, g, ...l);
  });

  say('what was said by an old page of theirs is worth nothing, even with the ring that went before it', async () => {
    const notes = [], x = await exchange(0, { slow: 5, see: (topic, data) => notes.push([topic, Buffer.from(data)]) }), [h, g, n] = await both([x.url]); await until('the password', () => g.line.pass); for (let i = 0; i < 8; i++) { g.line.send('keys', ['old', i]); await wait(70); } const old = notes.slice(), pass = g.line.pass; g.line.shut();
    const g2 = await ring([x.url], { number: n, pass }); await until('the new page has the line', () => h.starts.length === 2 && g2.line.state === 'up'); h.heard.length = 0;
    const ws = new WebSocket(x.url, 'mqtt'); ws.binaryType = 'arraybuffer'; await new Promise(r => { ws.onopen = r; }); ws.send(M.hello('mallory')); await wait(50); for (let k = 0; k < 2; k++) { for (const [topic, data] of old) ws.send(M.leave(topic, new Uint8Array(data))); await wait(500); }
    assert.strictEqual(h.starts.length, 2, 'an old page took the line'); assert.ok(!g2.has('moved')); assert.ok(!h.heard.length, 'something old was heard'); assert.strictEqual(g2.line.state, 'up'); g2.line.send('keys', 'new'); await until('the new page is still heard', () => h.heard.some(l => l[1] === 'new')); ws.close(); await over(x, h, g2);
  });

  say('a note that is far too long, left at the address for whoever comes, stops nobody', async () => {
    const at = new Set(), x = await exchange(0, { slow: 5, see: topic => at.add(topic) }), [h, g, n] = await both([x.url]); await until('both addresses', () => at.size === 2);
    const ws = new WebSocket(x.url, 'mqtt'); await new Promise(r => { ws.onopen = r; }); ws.send(M.hello('mallory')); await wait(50); for (const topic of at) for (const size of [66000, 300000]) { const p = M.leave(topic, new Uint8Array(size)); p[0] |= 1; ws.send(p); } await wait(400); ws.close();
    assert.deepStrictEqual([h.line.state, g.line.state, x.told.calls], ['up', 'up', 3]); h.line.send('keys', 'still here'); await until('still here', () => g.heard.length); h.line.shut(); g.line.shut();
    const h2 = await ring([x.url], { number: n, host: true }), g2 = await ring([x.url], { number: n }); await until('and the next day', () => h2.starts.length && g2.line.state === 'up'); assert.strictEqual(x.told.calls, 5, 'they had to come to the board more than once'); await over(x, h2, g2);
  });

  say('whoever has the link listens to nobody who has only the number; and the number by itself is still good', async () => {
    const x = await exchange(0, { slow: 5 }), n = number(), word = G.token(16), h = await ring([x.url], { number: n, host: true, word }), g = await ring([x.url], { number: n, word }); await until('with the link', () => h.starts.length === 1 && g.line.state === 'up'); h.line.send('begin', 'x'); await until('they hear each other', () => g.heard.length); g.line.close(); await until('the end of that', () => h.has('bye')); h.line.shy = 0;
    const g2 = await ring([x.url], { number: n }); await until('with the number', () => h.starts.length === 2 && g2.line.state === 'up'); h.line.close(); await until('the end of that', () => g2.has('bye'));
    const false_ = await ring([x.url], { number: n, host: true }), g3 = await ring([x.url], { number: n, word }); await wait(1500); assert.strictEqual(g3.line.state, 'ringing', 'somebody with only the number has answered'); assert.strictEqual(false_.starts.length, 0); const h2 = await ring([x.url], { number: n, host: true, word }); await until('the right one', () => h2.starts.length === 1 && g3.line.state === 'up'); assert.strictEqual(g3.line.peer.me, h2.line.me); await over(x, h, false_, g3, h2);
  });

  say('a host who has gone dark for a moment is not replaced by somebody else who answers', async () => {
    const x = await exchange(0, { slow: 5 }), [h, g, n] = await both([x.url]); await until('the password', () => g.line.pass); const pass = h.line.pass; h.line.shut(); const f = await ring([x.url], { number: n, host: true }); await wait(5000); assert.strictEqual(f.starts.length, 0, 'the guest talks to somebody else');
    /* they answer the same ring, and always the wrong one a moment before the right one */
    let wrong = null; const hear = g.line.answered; g.line.answered = function (m) { if (m.me === f.line.me) wrong = m; else { assert.ok(wrong); hear.call(this, wrong); } return hear.call(this, m); };
    const h2 = await ring([x.url], { number: n, host: true, pass }); await until('the right one is back', () => h2.starts.length === 1, 4000); assert.strictEqual(g.line.peer.me, h2.line.me); h2.line.shut(); g.line.peer.heard -= 16000; await until('nobody has come back, and somebody else has the number now', () => f.starts.length === 1, 9000); await over(x, f, g);
  });

  say('whoever was in the play can come back even if somebody else has sat down in the meantime, for a minute or two, and until something has begun with them', async () => {
    let play = true; const x = await exchange(0, { slow: 5 }), [h, g, n] = await both([x.url], { on: () => play }); await until('the password', () => g.line.pass); const pass = g.line.pass; g.line.shut(); h.line.peer.heard -= 50000; const c = await ring([x.url], { number: n }); await until('somebody else', () => h.starts.length === 2 && c.line.state === 'up' && c.line.pass); assert.strictEqual(h.starts[1].known, false);
    const g2 = await ring([x.url], { number: n, pass }); await until('she has picked up, and is playing with whoever is there', () => g2.line.state === 'taken'); assert.strictEqual(h.starts.length, 2); play = false; g2.line.rang = -9999;          // but no: they are both still at the telephones
    await until('the one who was here', () => h.starts.length === 3 && g2.line.state === 'up' && c.has('moved')); assert.strictEqual(h.starts[2].known, false, 'it begins with the telephones, and she is told who it is'); await until('a new password', () => g2.line.pass !== pass); assert.notStrictEqual(h.line.pass, c.line.pass); assert.strictEqual(h.line.pass, g2.line.pass);
    /* but not the next day */
    play = true; const late = h.line.pass; g2.line.shut(); h.line.peer.heard -= 50000; const d = await ring([x.url], { number: n }); await until('somebody else again', () => h.starts.length === 4 && d.line.state === 'up'); play = false; h.line.oldTill -= 130000; const g3 = await ring([x.url], { number: n, pass: late }); await until('taken', () => g3.has('taken')); assert.strictEqual(h.starts.length, 4); await over(x, h, d, g3);
  });

  say('she reloads the page in the middle of the play, and the seat is kept for whoever was in it', async () => {
    const met = [], x = await exchange(0, { slow: 5 }), [h, g, n] = await both([x.url], { on: () => true }, { met: same => met.push(same) }); await until('the password', () => g.line.pass); const pass = h.line.pass, c = await ring([x.url], { number: n }); await until('somebody else, who will not go away', () => c.has('taken')); const again = o => ring([x.url], Object.assign({ number: n, host: true, pass, on: () => true, last: () => 7 }, o));
    g.line.peer.heard = performance.now() + 2500; h.line.shut(); const h2 = await again(); await until('he is back', () => h2.starts.length > 0, 9000); assert.deepStrictEqual([h2.starts.length, h2.starts[0].known, h2.line.peer.me], [1, true, g.line.me], 'somebody else was quicker'); assert.strictEqual(c.starts.length, 0); assert.deepStrictEqual(met, [false, true], 'he does not know her again');
    /* he does not come back. Then it is as if she had been here all the time: after a good while somebody else may try, and for a minute or two he can still come */
    g.line.shut(); h2.line.shut(); const h3 = await again(); await wait(2300); assert.strictEqual(h3.starts.length, 0); assert.strictEqual(c.line.state, 'taken'); h3.line.left -= 46000; await until('somebody else', () => h3.starts.length === 1 && c.line.state === 'up', 3000); assert.strictEqual(h3.starts[0].known, false); h3.line.o.on = () => false; const g2 = await ring([x.url], { number: n, pass }); await until('and there he is', () => h3.starts.length === 2 && g2.line.state === 'up');
    /* and if there was nobody, or whoever was there has hung up, nobody has to wait */
    for (const o of [{ last: () => 0, on: () => false }, {}]) { h3.line.shut(); c.line.shut(); g2.line.shut(); const h4 = await again(o), k = o.last ? null : await ring([x.url], { number: n, pass }); if (k) { await until('he is back', () => h4.starts.length === 1); k.line.close(); await until('and has had enough', () => h4.has('bye')); h4.line.shy = 0; } const had = h4.starts.length, d = await ring([x.url], { number: n }); await until('at once', () => h4.starts.length === had + 1 && d.line.state === 'up', 2500); await over([], h4, d); }
    await over(x);
  });

  say('her laptop has been asleep, or without a board, and whoever was in the play is not late because of that', async () => {
    const x = await exchange(0, { slow: 5 }); await Promise.all(['asleep', 'cut off'].map(async why => {
      const y = why === 'asleep' ? x : await exchange(0, { slow: 5 }), [h, g, n] = await both([y.url], { on: () => true }); await until('the password', () => g.line.pass); const c = await ring([y.url], { number: n }); await until('somebody else, who will not go away', () => c.has('taken')); g.line.peer.heard = performance.now() + 1500;
      if (why === 'asleep') { h.line.awake -= 90000; h.line.peer.heard -= 90000; } else { y.o.deaf = true; y.cut(); await until('no board', () => !h.line.ex.up.length); await wait(300); h.line.peer.heard -= 90000; y.o.deaf = false; for (const p of [h, c, g]) p.line.wake(); await until('boards', () => h.line.ex.up.length && c.line.ex.up.length, 9000); }
      await wait(4500); assert.deepStrictEqual([h.starts.length, h.line.peer.me, h.line.state, g.line.state, c.line.state], [1, g.line.me, 'up', 'up', 'taken'], 'somebody else was quicker, when she had been ' + why); await over(y === x ? [] : y, h, g, c);
    })); await over(x);
  });

  say('whoever has the link comes before somebody who has only the number, as long as nothing has begun', async () => {
    let play = false; const x = await exchange(0, { slow: 5 }), n = number(), word = G.token(16), h = await ring([x.url], { number: n, host: true, word, on: () => play }), c = await ring([x.url], { number: n }); await until('with the number', () => h.starts.length === 1 && c.line.state === 'up'); play = true;
    const g = await ring([x.url], { number: n, word }); await until('taken', () => g.has('taken')); assert.strictEqual(h.starts.length, 1); play = false; await until('with the link', () => h.starts.length === 2 && g.line.state === 'up', 3000); await until('the other one is told', () => c.line.state === 'taken', 9000); await wait(1300); assert.strictEqual(h.starts.length, 2, 'they go on taking it from each other');
    const g2 = await ring([x.url], { number: n, word }); await until('taken', () => g2.has('taken')); assert.strictEqual(h.starts.length, 2);
    /* not even if somebody with only the number has been in the play before. The one with the link was away for a while, or came to it later */
    const was = h.line.pass; play = true; g2.line.shut(); g.line.shut(); await wait(100); h.line.peer.heard -= 46000; c.line.peer.heard -= 20000; await until('with the number, after a good while', () => h.starts.length === 3 && c.line.state === 'up', 6000); await until('the password', () => c.line.pass && c.line.pass !== was); c.line.sealed = async () => {}; c.line.peer.heard = performance.now() + 9000; await wait(100); h.line.peer.heard -= 46000;
    const g3 = await ring([x.url], { number: n, word }); await until('with the link, after a good while', () => h.starts.length === 4 && g3.line.state === 'up', 6000); play = false; delete c.line.sealed; c.line.peer.heard = c.line.rang = -9999; await until('taken', () => c.line.state === 'taken', 6000); await wait(1200); assert.strictEqual(h.starts.length, 4); assert.ok(!g3.has('moved')); await over(x, h, c, g3);
  });

  say('he has opened the link on one device, and typed the number into another', async () => {
    let play = false, out = false; const x = await exchange(0, { slow: 5 }), n = number(), word = G.token(16), h = await ring([x.url], { number: n, host: true, word, on: () => play, out: () => out }), g = await ring([x.url], { number: n, word }); await until('with the link', () => h.starts.length === 1 && g.line.state === 'up');
    const c = await ring([x.url], { number: n }); await until('taken', () => c.has('taken')); out = true; await until('he has put the first one away', () => h.starts.length === 2 && c.line.state === 'up', 4000); out = false; await until('and looks at it again', () => h.starts.length === 3 && g.line.state === 'up', 6000);
    /* in the middle of the play: the page with the link is closed */
    play = true; await until('taken', () => c.line.state === 'taken', 9000); g.line.shut(); await wait(100); h.line.peer.left = true; h.line.peer.heard -= 9000; await wait(2600); assert.strictEqual(h.starts.length, 3, 'somebody who has only the number was let in after a few seconds'); assert.strictEqual(c.line.state, 'taken');
    const g2 = await ring([x.url], { number: n, word }); await until('but not somebody who has the link', () => h.starts.length === 4 && g2.line.state === 'up', 4000); await over(x, h, c, g2);
  });

  say('it begins while somebody is still on their way to the seat', async () => {
    let play = false; const x = await exchange(0, { slow: 5 }), n = number(), word = G.token(16), h = await ring([x.url], { number: n, host: true, word, on: () => play }), c = await ring([x.url], { number: n }); await until('with the number', () => h.starts.length === 1 && c.line.state === 'up');
    const pickUp = h.line.pickUp; h.line.pickUp = function (p) { play = true; return pickUp.call(this, p); }; const g = await ring([x.url], { number: n, word }); await until('taken', () => g.has('taken'), 6000); await wait(900); assert.ok(play); assert.strictEqual(h.starts.length, 1, 'the seat was taken away in the middle of a play'); assert.strictEqual(c.line.state, 'up'); await over(x, h, c, g);
  });

  say('nobody can keep the line busy by playing old rings to it', async () => {
    const notes = [], x = await exchange(0, { slow: 20, see: (topic, data) => { if (data[0] === 1) notes.push([topic, Buffer.from(data)]); } }), [h0, g0, n] = await both([x.url]); g0.line.shut(); h0.line.shut(); for (let i = 0; i < 12; i++) { const g = await ring([x.url], { number: n }); await until('a ring', () => notes.length > i + 1); g.line.shut(); } const old = notes.slice(); assert.ok(old.length > 12);
    const ws = new WebSocket(x.url, 'mqtt'); ws.binaryType = 'arraybuffer'; await new Promise(r => { ws.onopen = r; }); ws.send(M.hello('mallory')); let k = 0; const play = setInterval(() => { const [topic, data] = old[k++ % old.length]; ws.send(M.leave(topic, new Uint8Array(data))); }, 25);
    const h = await ring([x.url], { number: n, host: true }); await wait(600); const g = await ring([x.url], { number: n }), t = Date.now(); await until('through, all the same', () => h.starts.length && g.line.state === 'up', 4000); assert.ok(k > 20 && Date.now() - t < 4000); await wait(400); clearInterval(play); assert.strictEqual(h.starts.length, 1); ws.close(); await over(x, h, g);
  });

  say('whoever hangs up, the other one is told; the number stays good', async () => {
    const x = await exchange(0, { slow: 5 }), [h, g, n] = await both([x.url]); h.line.close(); await until('the guest hears it', () => g.has('bye')); assert.ok(g.line.over);
    const [h2, g2] = await both([x.url]); g2.line.close(); await until('the host hears it', () => h2.has('bye')); await until('and waits again', () => h2.line.state === 'waiting'); const g3 = await ring([x.url], { number: h2.line.number }), t = Date.now(); await until('and is rung again', () => h2.starts.length === 2 && g3.line.state === 'up', 9000); assert.ok(Date.now() - t > 2500, 'there was no time to say that this was enough'); assert.ok(n); await over(x, h2, g3);
  });

  say('one exchange is deaf, one is full, one is not there at all, and one loses every third note: they meet all the same', async () => {
    const good = await exchange(0, { slow: 20, lose: 0.33 }), deaf = await exchange(0, { deaf: true }), full = await exchange(0, { full: true }), [h, g] = await both(['ws://localhost:1', deaf.url, full.url, good.url], {}, {}, 25000);          // it is a matter of luck how long that takes
    assert.deepStrictEqual(h.line.ex.up.map(b => b.url), [good.url]);
    for (let i = 0; i < 20; i++) { h.line.send('keys', i); g.line.send('keys', i); await wait(70); } assert.ok(g.heard.length > 6 && h.heard.length > 6); await over([good, deaf, full], h, g);
  });

  say('everybody is cut off, and the line comes back by itself', async () => {
    const x = await exchange(0, { slow: 5 }), y = await exchange(0, { slow: 40 }), [h, g] = await both([x.url, y.url]); await until('both boards', () => h.line.ex.best.length === 2 && g.line.ex.best.length === 2); assert.strictEqual(h.line.ex.best[0].url, x.url, 'the quicker one first');
    x.cut(); y.cut(); await until('nobody up', () => !h.line.ex.up.length); await until('up again', () => h.line.ex.best.length === 2 && g.line.ex.best.length === 2, 9000); g.heard.length = 0; h.line.send('keys', 'still here'); await until('still here', () => g.heard.length); assert.strictEqual(h.starts.length, 1, 'nobody had gone'); await over([x, y], h, g);
  });

  say('no exchange anywhere, and it says so', async () => { const g = await ring(['ws://localhost:1'], { number: number() }); await until('nobody', () => g.has('nobody'), 9000); g.line.close(); await until('over', () => g.line.over); });

  say('an old answer, played back, is no answer', async () => {
    const notes = [], x = await exchange(0, { slow: 5, see: (topic, data) => notes.push([topic, Buffer.from(data)]) }), [h, g, n] = await both([x.url]); await until('the password', () => g.line.pass); h.line.send('keys', 1); await until('something to be heard', () => g.heard.length); const pass = h.line.pass; h.line.shut(); const old = notes.filter(([, d]) => !(d[0] & 1));
    /* she has another page now, and that one is cut off as well. Somebody who has watched the board plays back everything that her first page ever said to him */
    const h2 = await ring([x.url], { number: n, host: true, pass }), him = () => g.line.peer.me === h2.line.me; await until('her second page', () => h2.starts.length && him() && g.line.state === 'up'); await wait(300); const heard = g.heard.length; h2.line.shut(); g.line.peer.heard -= 16000; await until('nobody', () => g.line.state !== 'up');
    const ws = new WebSocket(x.url, 'mqtt'); ws.binaryType = 'arraybuffer'; await new Promise(r => { ws.onopen = r; }); ws.send(M.hello('mallory')); await wait(50); for (let i = 0; i < 3; i++) { for (const [topic, data] of old) ws.send(M.leave(topic, new Uint8Array(data))); await wait(400); }
    assert.ok(old.length > 3 && old.some(([, d]) => !(d[0] & 2))); assert.ok(him(), 'he listens to a page that is long gone'); assert.notStrictEqual(g.line.state, 'up'); assert.strictEqual(g.heard.length, heard); const h3 = await ring([x.url], { number: n, host: true, pass }); await until('and then she is back', () => h3.starts.length === 1 && g.line.state === 'up'); assert.strictEqual(h3.starts[0].known, true); ws.close(); await over(x, h3, g);
  });

  say('whoever watches the board learns nothing, and can neither ring with an old ring nor say anything twice', async () => {
    const notes = [], x = await exchange(0, { slow: 5, see: (topic, data) => notes.push([topic, Buffer.from(data)]) }), [h, g, n] = await both([x.url]); h.line.send('begin', { word: 'PUDDING' }); await until('the word', () => g.heard.length); const seen = g.heard.length;
    for (const [topic, data] of notes) { assert.match(topic, /^[0-9a-f]{32}\/[ab]$/); const s = topic + data.toString('latin1'); for (const word of [n, 'PUDDING', 'begin', 'sdp', h.line.pass]) assert.ok(!s.includes(word), 'the board can read ' + word); }
    /* they play everything back that they have seen, to both of them */
    const ws = new WebSocket(x.url, 'mqtt'); ws.binaryType = 'arraybuffer'; await new Promise(r => { ws.onopen = r; }); ws.send(M.hello('mallory')); await wait(50); for (const [topic, data] of notes.slice()) ws.send(M.leave(topic, new Uint8Array(data))); await wait(700);
    assert.strictEqual(h.starts.length, 1, 'an old ring took the line'); assert.strictEqual(g.heard.length, seen, 'it was heard twice'); assert.deepStrictEqual([h.line.state, g.line.state], ['up', 'up']); assert.ok(!g.has('moved') && !h.has('bye'));
    /* and even with the number, they cannot read what the two of them say, or pass for one of them */
    const p = await L.place(n); let read = 0; for (const [, data] of notes) if (data[0] & 2) try { await L.open(p.key, new Uint8Array(data)); read++; } catch (e) { /* as it should be */ } assert.strictEqual(read, 0); assert.ok(notes.some(([, d]) => d[0] & 2));
    ws.send(M.leave(p.at + '/a', await L.seal(p.key, 0, { v: 1, you: g.line.me, no: 'taken' }))); ws.send(M.leave(p.at + '/a', bytes('nonsense, and a good deal more of it than thirty letters'))); await wait(300); assert.strictEqual(g.line.state, 'up'); ws.close(); await over(x, h, g);
  });

  await Promise.all(all);
});

/* The browser gives a page that nobody is looking at one tick of its clock a second, and later one a minute. Whoever waits for a call may well be reading something else. */
test('a page out of sight has hardly a clock, and can be rung up all the same', { skip: live.skip }, async () => {
  const x = await exchange(0, { slow: 5 }), n = number(), h = await ring([x.url], { number: n, host: true }); await until('waiting', () => h.line.state === 'waiting'); clearInterval(h.line.timer); clearInterval(h.line.ex.timer); const was = globalThis.document; let g; globalThis.document = { hidden: true };
  try {
    const b = h.line.ex.boards[0], later = ms => { b.seen -= ms; b.pinged -= ms; b.due -= ms; b.beat(); }; for (let i = 0; i < 3; i++) { later(61000); const seen = b.seen; assert.ok(b.up, 'it was dropped for having been silent for a minute'); await until('an answer', () => b.seen > seen); } assert.strictEqual(x.told.calls, 1);
    g = await ring([x.url], { number: n }); await until('they are through', () => h.starts.length && g.line.state === 'up', 3000); h.line.send('begin', 1); h.line.send('keys', 2); await until('both of the things it had to say', () => g.heard.length === 2, 1000);
    x.o.deaf = true; later(61000); assert.ok(b.up); later(9000); assert.ok(!b.up, 'it was asked, and has not answered'); x.o.deaf = false; await until('it is there again, and no timer was needed for that', () => b.up, 600);
  } finally { globalThis.document = was; await over(x, h, g); }
});

/* Whatever a test that failed has left open. */
test.after(() => { for (const x of OPEN.reverse()) x.close(); });
