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
  for (const s of ['4729136', '472 9136', ' (472) 91-36 ', '472.9136', '472\u00a09136', '472–9136', 'https://example.org/2p/#ring=4729136', 'It’s for you. https://example.org/2p/#ring=4729136 ']) assert.strictEqual(L.read(s), '4729136', s);
  for (const s of ['', '472913', '47291366', '1729136', '0729136', 'four', '#ring=472', null, undefined, {}]) assert.strictEqual(L.read(s), null, String(s)); assert.strictEqual(L.read(L.spell('4729136')), '4729136');
});

test('packets come in pieces, several at once, or as nonsense', () => {
  for (const n of [0, 1, 100, 127, 128, 5000, 16383, 16384, 60000]) {
    const p = M.leave('here', new Uint8Array(n).fill(7)), all = join(p, M.ping()); assert.strictEqual(M.first(p.subarray(0, p.length - 1)), null); const f = M.first(all); assert.strictEqual(f.type, 3); assert.strictEqual(f.body.length, n + 6); assert.strictEqual(M.first(f.rest).type, 12);
  }
  assert.strictEqual(M.first(Uint8Array.of(0x30, 0xff, 0xff, 0xff, 0xff, 1)), false); assert.strictEqual(M.first(Uint8Array.of(0x30, 0xff, 0xff, 0x7f)), false, 'longer than anything we want to read');
});

/* A line, and everything that it says to the page. It rings the exchange that is open at that moment, and no other. */
const NUMBERS = new Set();
const number = () => { let n; do n = L.number(); while (NUMBERS.has(n)); NUMBERS.add(n); return n; };
function phone(urls, o) { const p = { news: [], heard: [], starts: [], kept: 0 }; G.EXCHANGES = urls; p.line = new L(Object.assign({ rules: 'one', news: s => p.news.push(s), hear: (w, x) => p.heard.push([w, x]), start: x => p.starts.push(x), keep: () => p.kept++ }, o)); p.has = s => p.news.includes(s); OPEN.push({ close: () => p.line.shut() }); return p; }
/* EXCHANGES is read a little later than the line is made, so nobody else may change it in the meantime. */
let turn = Promise.resolve(); const ring = (urls, o) => (turn = turn.then(async () => { const p = phone(urls, o); await p.line.ready; return p; }));
const both = async (urls, a, b, ms) => { const n = number(), h = await ring(urls, Object.assign({ number: n, host: true }, a)), g = await ring(urls, Object.assign({ number: n }, b)); await until('both of them on the line', () => h.starts.length && g.line.state === 'up' && h.line.state === 'up', ms); return [h, g, n]; };
const over = async (x, ...l) => { for (const p of l) if (p) p.line.close(); await wait(300); for (const e of [].concat(x)) await e.close(); };

test('on the telephone', live, async t => {
  const all = [], say = (name, f) => all.push(t.test(name, f));                 // all of them at once, each at an exchange of its own

  say('two people meet, and hear each other', async () => {
    const x = await exchange(0, { slow: 10 }), [h, g] = await both([x.url]); assert.deepStrictEqual(h.starts.length, 1); assert.strictEqual(h.starts[0].again, false); assert.ok(h.starts[0].rtt >= 15 && h.starts[0].rtt < 1500, 'rtt ' + h.starts[0].rtt); assert.strictEqual(g.starts.length, 0);
    h.line.send('begin', { a: 1 }); g.line.send('keys', ['x', 2]); await until('something to be heard', () => h.heard.length && g.heard.length); assert.deepStrictEqual(h.heard[0], ['keys', ['x', 2]]); assert.deepStrictEqual(g.heard[0], ['begin', { a: 1 }]);
    assert.strictEqual(h.line.pass, g.line.pass); assert.ok(h.line.pass.length > 20); await over(x, h, g);
  });

  say('it is the newest news that travels, and not every bit of it', async () => {
    const x = await exchange(0, { slow: 5 }), [h, g] = await both([x.url]), n0 = x.told.notes; for (let i = 0; i < 60; i++) { h.line.send('keys', i); await wait(10); } await until('the last of it', () => g.heard.some(l => l[1] === 59)); assert.ok(x.told.notes - n0 < 30, x.told.notes - n0 + ' notes for 60 pieces of news'); await over(x, h, g);
  });

  say('a third person is told that the line is taken, and gets it when it is free', async () => {
    const x = await exchange(0, { slow: 5 }), [h, g, n] = await both([x.url]), c = await ring([x.url], { number: n }); await until('taken', () => c.has('taken')); assert.strictEqual(h.starts.length, 1); assert.strictEqual(h.line.state, 'up'); assert.ok(!g.has('moved'));
    g.line.close(); await until('the host hears it', () => h.has('bye')); await until('then the third one', () => h.starts.length === 2 && c.line.state === 'up', 9000); assert.strictEqual(h.starts[1].again, false); assert.notStrictEqual(h.line.pass, g.line.pass); await over(x, h, c);
  });

  say('somebody with another copy of the rules is not let in, and both of them are told', async () => {
    const x = await exchange(0, { slow: 5 }), n = number(), h = await ring([x.url], { number: n, host: true }), g = await ring([x.url], { number: n, rules: 'two' }); await until('copy, at both ends', () => h.has('copy') && g.has('copy')); assert.strictEqual(h.starts.length, 0); assert.strictEqual(h.line.state, 'copy'); await over(x, h, g);
  });

  say('a page that does not know which copy it has is let in: the stages will find out', async () => { const x = await exchange(0, {}), [h, g] = await both([x.url], { rules: '' }); assert.strictEqual(h.starts.length, 1); await over(x, h, g); });

  say('either of them reloads the page, and is known again', async () => {
    const x = await exchange(0, { slow: 5 }), [h, g, n] = await both([x.url]); await until('the guest has the password', () => g.line.pass); const pass = g.line.pass; g.line.shut(); const g2 = await ring([x.url], { number: n, pass, last: () => 77 });
    await until('the guest is back', () => h.starts.length === 2); assert.deepStrictEqual([h.starts[1].again, h.starts[1].after], [true, 77]); assert.strictEqual(h.line.pass, pass); assert.ok(!h.has('bye')); await until('and hears them', () => g2.line.state === 'up');
    h.line.shut(); const h2 = await ring([x.url], { number: n, host: true, pass }); await until('the host is back', () => h2.starts.length === 1, 12000); assert.deepStrictEqual([h2.starts[0].again, h2.starts[0].after], [true, 77]); h2.line.send('begin', 5); await until('and is heard', () => g2.heard.some(l => l[1] === 5)); await over(x, h2, g2);
  });

  say('the same person in a second window takes the call there, and the first window is told', async () => {
    const x = await exchange(0, { slow: 5 }), [h, g, n] = await both([x.url]); await until('the password', () => g.line.pass); const g2 = await ring([x.url], { number: n, pass: g.line.pass }); await until('moved', () => g.has('moved')); await until('up', () => g2.line.state === 'up' && h.starts.length === 2); assert.strictEqual(h.starts[1].again, true); await wait(1500); assert.strictEqual(h.starts.length, 2, 'they go on taking it from each other'); await over(x, h, g2);
  });

  say('whoever hangs up, the other one is told; the number stays good', async () => {
    const x = await exchange(0, { slow: 5 }), [h, g, n] = await both([x.url]); h.line.close(); await until('the guest hears it', () => g.has('bye')); assert.ok(g.line.over);
    const [h2, g2] = await both([x.url]); g2.line.close(); await until('the host hears it', () => h2.has('bye')); await until('and waits again', () => h2.line.state === 'waiting'); const g3 = await ring([x.url], { number: h2.line.number }); await until('and is rung again', () => h2.starts.length === 2 && g3.line.state === 'up'); assert.ok(n); await over(x, h2, g3);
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
    const b = h.line.ex.boards[0], later = ms => { b.seen -= ms; b.pinged -= ms; b.beat(); }; for (let i = 0; i < 3; i++) { later(61000); const seen = b.seen; assert.ok(b.up, 'it was dropped for having been silent for a minute'); await until('an answer', () => b.seen > seen); } assert.strictEqual(x.told.calls, 1);
    g = await ring([x.url], { number: n }); await until('they are through', () => h.starts.length && g.line.state === 'up', 3000); h.line.send('begin', 1); h.line.send('keys', 2); await until('both of the things it had to say', () => g.heard.length === 2, 1000);
    x.o.deaf = true; later(61000); assert.ok(b.up); later(21000); assert.ok(!b.up, 'it was asked, and has not answered');
  } finally { globalThis.document = was; await over(x, h, g); }
});

/* Whatever a test that failed has left open. */
test.after(() => { for (const x of OPEN.reverse()) x.close(); });
