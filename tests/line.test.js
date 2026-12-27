'use strict';
/* One evening on two devices, over all sorts of line. Whatever happens, the two stages are never different. */
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path'), { G, S, Pair, own, TICK } = require('./pair'), { K } = require('./bots');
const { L, R, J, B, C } = K;

/* ---- the keys on the line, without a game ---- */
function talk(o) {
  o = Object.assign({ ms: 40000, lat: 30, jit: 5, loss: 0, dup: 0, hz: [60, 60], drift: 0 }, o); const rng = new G.util.Rng(3), r = () => rng.next(), wire = []; let now = 0;
  const [a, b] = [0, 1].map(i => ({ s: new G.Stream({ delay: 5 }), i, acc: 0, next: r() * 10, log: [], done: [], last: -99, gone: 0 }));
  const send = d => { d.last = now; const text = JSON.stringify(d.s.packet()), lat = typeof o.lat === 'function' ? o.lat(now) : o.lat; if (o.cut && now > o.cut[0] && now < o.cut[1] || r() < o.loss) return; for (let i = r() < o.dup ? 2 : 1; i > 0; i--) wire.push({ at: now + lat + r() * o.jit, to: d === a ? b : a, text }); };
  while (now < o.ms) {
    now++; for (let i = wire.length - 1; i >= 0; i--) if (wire[i].at <= now) { const w = wire.splice(i, 1)[0]; assert.ok(w.to.s.hear(JSON.parse(w.text)), 'refused ' + w.text); }
    for (const d of [a, b]) if (now >= d.next && !(o.away && d === b && now > o.away[0] && now < o.away[1])) {
      const gap = Math.min(100, now - (d.was || now)) * (d === b ? 1 + o.drift : 1), s = d.s; d.was = now; d.next = now + 1000 / o.hz[d.i] + (r() < 0.01 ? 14 : 0); d.acc += gap * s.rate; let n = 0, put = false;
      while (d.acc >= TICK && n < 4) {
        if (!s.ready) { s.late(gap / TICK); d.gone += gap; d.acc = TICK; break; } d.acc -= TICK; n++; const t = s.take(); d.log.push(d === a ? t.mine * 64 + t.theirs : t.theirs * 64 + t.mine);
        for (const c of t.said) d.done.push([d.i, ...c].join()); for (const c of t.heard) d.done.push([1 - d.i, ...c].join()); if (t.n % 32 === 0) s.check(t.n, t.n * 7 + (o.liar && d === b && t.n > 1000 ? 1 : 0));
        while (s.want > 0) { if (r() < 0.01) s.say('x', Math.floor(r() * 1000)); s.fill(Math.floor(r() * 64)); put = true; }
      }
      if (n === 4) d.acc = 0; if (put || now - d.last > 50) send(d);
    }
  }
  const n = Math.min(a.log.length, b.log.length), both = l => l.filter(c => +c.split(',')[1] < n).sort().join(' ');
  assert.deepStrictEqual(a.log.slice(0, n), b.log.slice(0, n)); assert.strictEqual(both(a.done), both(b.done)); assert.ok(a.done.length > 5); assert.strictEqual(new Set(a.done).size, a.done.length, 'something was done twice');
  return { ticks: n / (o.ms / TICK), a: a.s, b: b.s, gone: a.gone };
}
for (const [name, o, delay, much, apart] of [
  ['the same room', { lat: 4, jit: 4 }, 4, 0.98], ['the same country', { lat: 35, jit: 12, loss: 0.02 }, 7, 0.97], ['the other side of the world', { lat: 140, jit: 20, loss: 0.02 }, 13, 0.93], ['a telephone in a train', { lat: 60, jit: 70, loss: 0.08, dup: 0.05 }, 13, 0.9],
  ['one slow screen and one quick one', { lat: 20, jit: 8, hz: [30, 144] }, 7, 0.97], ['two clocks that disagree', { lat: 20, jit: 8, drift: 0.005 }, 6, 0.97], ['a line that is cut for three seconds', { lat: 20, jit: 8, cut: [15000, 18000] }, 6, 0.89], ['somebody who goes away for ten', { lat: 20, jit: 8, away: [15000, 25000] }, 6, 0.7],
  ['a line that gets worse, and then better', { lat: t => (t < 10000 ? 15 : t < 20000 ? 160 : 15), jit: 10 }, 12, 0.93, 3], ['the worst line there is', { lat: 150, jit: 200, loss: 0.3, dup: 0.1 }, 30, 0.75, 6],
]) test(`the same keys at both ends, and everything done once: ${name}`, () => {
  const r = talk(o); assert.ok(r.a.delay <= delay && r.b.delay <= delay, `the keys are ${r.a.delay} and ${r.b.delay} ticks late`); assert.ok(Math.abs(r.a.delay - r.b.delay) <= (apart || 1), 'one of them has heavier keys'); assert.ok(r.ticks > much, `only ${(r.ticks * 100).toFixed(0)} % of the time was played`); assert.strictEqual(r.a.wrong + r.b.wrong, 0);
});
test('two stages that are not the same are found out', () => { const r = talk({ liar: true, lat: 20 }); assert.ok(r.a.wrong > 0 && r.b.wrong > 0); });
test('nonsense on the line changes nothing', () => {
  const s = new G.Stream({ delay: 4 }), was = () => JSON.stringify([s.to, s.acked, s.theirs, s.heard, s.wrong]), w = was(), odd = [null, 7, 'x', [], [1], {}, [1, 0, 0, 'AAAA', [4, null], null, 0], [1, -1, 0, 'A', [4, 1], null, 0, []], [1, 99, 0, 'A', [4, 1], null, 0, []], [1, 0, 0, 'A'.repeat(500), [4, 1], null, 0, []], [1, 0, 0, '!!', [4, 1], null, 0, []], [1, 0, 1.5, 'A', [4, 1], null, 0, []], [1, 0, 0, 'A', [4, 1], null, 0, 'x'], [1, 0, 0, 5, [4, 1], null, 0, []], [1, 0, 0, 'A', [4, 1], null, -3, []], [NaN, 0, 0, 'A', [4, 1], null, 0, []]];
  for (const p of odd) { assert.strictEqual(s.hear(p), false, JSON.stringify(p)); assert.strictEqual(was(), w); }
  assert.strictEqual(s.hear([1, 0, 50, 'AAAA', [4, 1], null, 0, []]), true); assert.strictEqual(was(), w, 'keys with a gap before them'); assert.strictEqual(s.hear([2, 0, 0, 'AB', ['x', {}], ['a', 'b'], 0, [[0, 'x'], [0, 5], ['a', 'b'], null, [1e9, 'y'], [1, 'z', 3]]]), true); assert.deepStrictEqual([s.to, s.theirs, s.heard], [2, [0, 1], [[0, 'x'], [1, 'z', 3]]]);
});

/* ---- the whole evening ---- */
/* Keys from a tape: the one for the tick that will be the next but so many. */
const from = tape => (seat, me) => { const s = me.line.s; return parseInt(tape.keys[(me.plays + s.mineTo - s.n) * 2 + seat], 32) || 0; };
/* Whoever has the card takes the first thing that is suggested. */
const clerk = p => { for (const d of [p.a, p.b]) if (d.desk && d.desk.done) { const w = d.desk; d.desk = null; w.done(w.list[0]); } };

test('the whole evening on two devices, on a poor line, is the evening that one device has', () => {
  const tape = S.record(null, null, true), p = new Pair({ lat: 45, jit: 40, loss: 0.05, dup: 0.03, a: { keys: from(tape) }, b: { keys: from(tape), hz: 75 } });
  p.a.line.open({}); const done = p.run(60 * 60 * 1000, q => { clerk(q); return q.a.over && q.b.over; }), at = d => d.g.d.def.id + ' after ' + d.plays;
  assert.ok(done, `not finished: ${at(p.a)}, ${at(p.b)}`); assert.strictEqual(p.a.last, p.b.last); assert.strictEqual(p.a.plays, p.b.plays); assert.strictEqual(p.a.line.torn.length, 0);
  const end = S.replay(G, tape); assert.strictEqual(end, null); const o = []; S.replay(G, tape, { after(d, i) { if (i === tape.keys.length / 2 - 1) o.push(S.look(d)); } }); assert.strictEqual(p.a.plays, tape.keys.length / 2, 'not as long as on one device'); assert.strictEqual(p.a.last, o[0], 'not the evening that one device has');
  assert.strictEqual(p.a.saved.far, G.SCENES.length - 1); assert.strictEqual(p.b.saved.far, G.SCENES.length - 1); assert.strictEqual(p.a.saved.evening, null); assert.strictEqual(p.b.saved.evening, null);
});

/* ---- what is done to the evening from outside ---- */
const NONE = () => 0, still = p => assert.strictEqual(p.same(), ''), scene = d => d.g.d.def.id, in_ = (p, id) => assert.deepStrictEqual([scene(p.a), scene(p.b)], [id, id]);
/* A button in somebody's menu, as it is drawn at this moment. */
const press = (d, what) => d.g.tell(what, what === 'swap' ? d.g.two.turn ^ 1 : what === 'again' || what === 'skip' ? d.g.d.index : undefined);
/* An evening that has got as far as this scene, with everything before it seen. */
const kept = id => ({ scene: id, names: { edie: 'MATE', gus: 'LOVE' }, memo: { word: 'PUDDING', notes: ['a', 'b'], regulars: ['hatman'], special: 'KEITH', timed: { bird: 'perfect' }, tips: { quick: true }, bows: true }, stats: { falls: { edie: 3, gus: 4 }, beeps: 5 } });
const pair = (id, o) => { const p = new Pair(Object.assign({ lat: 40, jit: 25, loss: 0.04 }, o)); p.b.line.before = !!id; p.a.line.open({ on: !!id, evening: id ? kept(id) : null, far: 40 }); assert.ok(p.run(6000, q => q.b.g.two && q.a.plays > 30 && q.b.plays > 30), 'it never began'); return p; };

test('both begin with the telephones, or in the middle of the evening that the host has kept', () => {
  const p = pair(null); in_(p, '0'); still(p); const q = pair('2.3'); in_(q, '2.3'); still(q);
  for (const d of [q.a, q.b]) { assert.strictEqual(d.g.d.names.gus, 'LOVE'); assert.strictEqual(d.g.d.memo.special, 'KEITH'); assert.strictEqual(d.g.d.world.stats.falls.gus, 4); assert.strictEqual(d.g.d.memo.regulars.length, 1); }
});
/* Both of them have picked up, and the title is waiting for somebody to say where they go on. */
const titled = o => { const p = pair(null, o); for (const d of [p.a, p.b]) d.keys = () => (Math.floor(p.now / 200) % 2 && !d.shy ? C : 0); assert.ok(p.run(9000, q => q.a.g.d.title && q.a.g.d.title.up.edie === 1 && q.b.g.d.title.up.gus === 1)); for (const d of [p.a, p.b]) d.shy = true; p.run(6000); return p; };
test('what somebody has kept stays with them until they say so, and only they can', () => {
  for (const [who, other] of [['a', 'b'], ['b', 'a']]) for (const line of [true, false]) {
    const saved = own(), e = Object.assign(kept('5.2'), { when: 9 }); e.memo.notes = ['A SECRET', 'ANOTHER']; e.names.edie = 'BUNNY'; if (line) saved.line = e; else saved.evening = e; const told = [], p = titled({ [who]: { saved } }), post = p.post; p.post = function (from, what, x) { told.push(JSON.stringify([what, x])); post.call(this, from, what, x); };
    const at = G.sceneAt('5.2'), by = who === 'a' ? { edie: at, gus: 0 } : { edie: 0, gus: at }; for (const d of [p.a, p.b]) assert.deepStrictEqual(d.g.d.title.pick, { at: { edie: 0, gus: 0 }, by }); assert.strictEqual(JSON.stringify([p.a.line.dealt, p.b.saved]).includes('SECRET'), who === 'b');
    p[other].keys = () => (Math.floor(p.now / 200) % 2 ? C | K.R : 0); p.run(4000); for (const d of [p.a, p.b]) assert.deepStrictEqual(d.g.d.title.pick, { at: { edie: 0, gus: 0 }, by }, 'somebody without an evening has chosen'); assert.ok(!told.join().includes('SECRET')); p[other].keys = null; still(p);
    p[who].keys = () => (Math.floor(p.now / 200) % 2 ? C : 0); p.run(3000); in_(p, '5.2'); for (const d of [p.a, p.b]) { assert.deepStrictEqual(d.g.d.memo.notes, ['A SECRET', 'ANOTHER']); assert.strictEqual(d.g.d.names.edie, 'BUNNY'); assert.strictEqual(d.saved.line.scene, '5.2'); } assert.deepStrictEqual(p[other].seen, [['bring', true]]); still(p);
  }
});
test('somebody with an evening can also begin from the top, and nobody has to choose who has none', () => {
  const p = titled({ b: { saved: Object.assign(own(), { line: kept('5.2') }) } }); p.b.keys = () => (Math.floor(p.now / 200) % 2 ? K.R : 0); p.run(600); assert.strictEqual(p.a.g.d.title.pick.at.gus, 1); p.b.keys = () => (Math.floor(p.now / 200) % 2 ? C : 0); p.run(2500); in_(p, '1.1'); assert.strictEqual(p.b.saved.line.scene, '1.1'); still(p);
  const q = titled({}); assert.strictEqual(q.a.g.d.title.pick, null); assert.ok(q.a.g.d.title.line); still(q);
});
test('if both of them have an evening, whoever presses first has brought theirs', () => {
  const p = titled({ a: { saved: Object.assign(own(), { line: kept('3.1') }) }, b: { saved: Object.assign(own(), { line: kept('5.2') }) } }); assert.deepStrictEqual(p.a.g.d.title.pick.by, { edie: G.sceneAt('3.1'), gus: G.sceneAt('5.2') });
  p.b.keys = () => (Math.floor(p.now / 200) % 2 ? C : 0); p.run(3000); in_(p, '5.2'); still(p);
});
const tap = (p, d, k) => { d.keys = () => (Math.floor(p.now / 200) % 2 ? k : 0); }, line = id => Object.assign(own(), { far: 40, line: kept(id) });
test('each of them has a light of their own, and gets what was lit for them', () => {
  for (const [who, other] of [['a', 'b'], ['b', 'a']]) {
    const p = titled({ a: { saved: line('3.1') }, b: { saved: line('5.2') } }), part = d => ['edie', 'gus'][d.line.seat], me = p[who], them = p[other]; let brought = 0; const post = p.post; p.post = function (from, what, x) { if (JSON.stringify(x).includes('"bring"')) brought++; post.call(this, from, what, x); };
    tap(p, me, R); p.run(700); me.keys = null; for (const d of [p.a, p.b]) assert.deepStrictEqual([d.g.d.title.pick.at[part(me)], d.g.d.title.pick.at[part(them)]], [1, 0]);
    tap(p, them, L); p.run(900); tap(p, me, C); p.run(2500); in_(p, '1.1'); assert.strictEqual(brought, 0, 'somebody else has said for them that they go on'); still(p);
  }
});
test('they change parts before anything has begun: whatever each of them has done goes with them', () => {
  for (const [who, other] of [['a', 'b'], ['b', 'a']]) {
    /* only one of them has picked up. The other one has not, whatever they are called now */
    const mine = line('4.2'), p = pair(null, { [who]: { saved: mine, keys: NONE }, [other]: { keys: NONE } }); tap(p, p[other], C); p.run(900); p[other].keys = NONE; p.run(400); press(p[other], 'swap'); p.run(900); for (const d of [p.a, p.b]) assert.deepStrictEqual([d.g.d.title.up[['edie', 'gus'][p[who].line.seat]], d.g.d.title.up[['edie', 'gus'][p[other].line.seat]]], [0, 1]);
    p[other].g.tell('top'); p.run(900); in_(p, '0'); assert.strictEqual(mine.line.scene, '4.2', 'and what was kept is gone'); assert.deepStrictEqual(p[other].seen.map(s => s[0]), ['swap', 'first']); tap(p, p[who], C); p.run(900); p[who].keys = NONE; p.run(4500); assert.ok(p.a.g.d.title.pick && p.b.g.d.title.pick); still(p);
    /* and while one of them is choosing */
    const at = G.sceneAt('4.2'), part = () => ['edie', 'gus'][p[who].line.seat], asked = () => { for (const d of [p.a, p.b]) { assert.strictEqual(d.g.d.title.pick.by[part()], at); assert.strictEqual(Object.values(d.g.d.title.pick.by).reduce((x, y) => x + y), at); } }; asked(); tap(p, p[who], R); p.run(500); p[who].keys = NONE; press(p[who], 'swap'); p.run(900); asked(); assert.strictEqual(p.a.g.d.title.pick.at[part()], 1); tap(p, p[who], L); p.run(500); p[who].keys = NONE; p.run(300); tap(p, p[other], C); p.run(1500); in_(p, '0'); p[other].keys = NONE; tap(p, p[who], C); p.run(3000); in_(p, '4.2'); still(p);
  }
});
test('if nothing comes of GO ON, they are asked again', () => {
  const p = titled({ a: { saved: line('3.1') } }), goOn = p.a.g.goOn; let n = 0; p.a.g.goOn = function (who) { if (n++) goOn.call(this, who); }; tap(p, p.a, C); p.run(500); p.a.keys = null; assert.strictEqual(n, 1); p.run(1500); in_(p, '0'); assert.ok(p.a.g.d.title.pick && p.b.g.d.title.pick); tap(p, p.a, C); p.run(2500); in_(p, '3.1'); still(p);
  /* and an order just before it does not swallow it */
  const q = titled({ a: { saved: line('3.1') } }); let said = false; const go = q.a.g.goOn; q.a.g.goOn = function (who) { this.tell('ask'); said = true; go.call(this, who); }; tap(q, q.a, C); q.run(1200); assert.ok(said); in_(q, '3.1'); still(q);
});
test('when the last window is dark there is nothing to go on with, whatever they had kept when they began', () => {
  for (const mine of [Object.assign(line('8.3'), { evening: kept('2.1') }), own()]) {
    const p = pair('8.3', { a: { saved: mine }, b: { saved: line('8.3') } }); for (let i = 0; i < 9 && !(p.a.over && p.b.over); i++) { if (scene(p.a) !== '0') press(p.a, 'skip'); p.run(900); } assert.deepStrictEqual([p.a.over, p.b.over], [1, 1]); in_(p, '0'); assert.deepStrictEqual([p.a.saved.line, p.b.saved.line], [null, null]);
    tap(p, p.a, C); tap(p, p.b, C); assert.ok(p.run(30000, q => scene(q.a) === '1.1' && scene(q.b) === '1.1'), 'the title stands still'); assert.strictEqual(p.a.g.d.names.edie, ''); if (mine.evening) assert.strictEqual(mine.evening.scene, '2.1'); still(p);
  }
});
test('whoever loses the line while the bill is up comes back to the bill, and nobody goes on from there the next time', () => {
  for (const last of ['8.4', '8.5']) {
    const p = pair('8.3'); press(p.a, 'skip'); p.run(900); if (last === '8.5') { press(p.a, 'skip'); p.run(900); } in_(p, last); assert.strictEqual(p.a.g.d.names.gus, 'LOVE');
    p.a.line.open({ on: p.a.g.d.index > 0 }); p.run(1500); in_(p, last); assert.strictEqual(p.b.g.d.names.gus, 'LOVE'); assert.strictEqual(p.b.g.d.world.stats.falls.gus, 4); still(p);          // they have only found each other again
    const { Device } = require('./pair'); p.b = new Device({ name: 'guest', saved: p.b.saved }); p.ring(p.b, false, true); p.a.line.open({ on: true }); p.run(1500); in_(p, last); still(p);
    p.a = new Device({ name: 'host', saved: JSON.parse(JSON.stringify(p.a.saved)) }); p.ring(p.a, true, true); p.a.line.open({ on: true, evening: p.a.saved.line, far: 40, after: p.b.line.e }); p.run(1500); in_(p, last); assert.strictEqual(p.a.g.d.names.gus, 'LOVE'); still(p);
    const q = titled({ a: { saved: JSON.parse(JSON.stringify(p.a.saved)) }, b: { saved: JSON.parse(JSON.stringify(p.b.saved)) } }); assert.strictEqual(q.a.g.d.title.pick, null, 'they are to go on from the end'); assert.ok(q.a.g.d.title.line);
  }
});
test('whatever has been played on one device since the last call, the evening from that call is the one that goes on, and is not written over', () => {
  const at = (line, evening) => { const p = titled({ a: { saved: Object.assign(own(), { line: line && Object.assign(kept(line[0]), { when: line[1] }), evening: evening && Object.assign(kept(evening[0]), { when: evening[1] }) }) } }); return p.a.g.d.title.pick && G.SCENES[p.a.g.d.title.pick.by.edie].id; };
  assert.strictEqual(at(['5.1', 5], ['1.1', 9]), '5.1'); assert.strictEqual(at(['5.1', 5], ['2.2', 9]), '5.1'); assert.strictEqual(at(['2.2', 5], ['5.1', 9]), '2.2', 'she has got further with her mother'); assert.strictEqual(at(['2.2', 9], ['5.1', 5]), '2.2'); assert.strictEqual(at(null, ['5.1', 5]), '5.1'); assert.strictEqual(at(['5.1', 5], null), '5.1'); assert.strictEqual(at(null, ['1.1', 9]), null);
});
test('a thousand orders at once are one order', () => {
  const p = pair('2.3'); p.b.line.say('me', [0, 40]); p.run(300); let n = 0; const go = p.a.g.go; p.a.g.go = function (i) { n++; go.call(this, i); }; const s = () => p.b.line.s, all = () => { for (let i = 0; i < 9 && s().said.length < 38; i++) s().said.push([s().mineTo, 'go', 1 + i]); }; let sent = 0; for (let k = 0; k < 60; k++) { const was = s().said.length; all(); sent += s().said.length - was; p.run(50); } assert.ok(sent > 100 && n >= 2 && n <= 8, `${n} scenes in three seconds, out of ${sent}`); p.run(3000); still(p);
});
test('nobody is taken anywhere before they have picked up their telephone', () => {
  for (const [who, other] of [['a', 'b'], ['b', 'a']]) {
    const mine = Object.assign(own(), { far: 30, line: Object.assign(kept('4.2'), { when: 9 }) }), theirs = Object.assign(own(), { far: 30, line: kept('5.2') }), p = pair(null, { [who]: { saved: mine, keys: NONE }, [other]: { saved: theirs, keys: NONE } });
    for (const [what, x] of [['top'], ['go', 5], ['bring', kept('5.2')], ['skip', 0], ['again', 0], ['ask']]) { p[other].g.tell(what, x); p.run(700); } in_(p, '0'); assert.strictEqual(mine.line.scene, '4.2', 'and what was kept is gone'); assert.deepStrictEqual(p[other].seen.map(s => s[0]), ['first', 'first', 'first']);
    p[who].keys = () => (p.now % 400 < 100 ? C : 0); p.run(900); p[who].keys = NONE; p[other].seen.length = 0; p[other].g.tell('go', G.sceneAt('2.1')); p.run(1500); in_(p, '2.1'); assert.deepStrictEqual(p[other].seen, [['go', false]]); still(p);
  }
});
test('whoever has not picked up is not taken into the middle of a play, and nobody waits for them for ever', () => {
  const p = pair(null, { a: { saved: line('4.2') }, b: { keys: NONE } }); tap(p, p.a, C); p.run(900); assert.strictEqual(p.b.line.before, false); assert.strictEqual(p.a.line.before, true); p.a.line.open({ on: true, evening: kept('4.2') }); p.run(2500); in_(p, '0'); assert.strictEqual(p.b.g.d.names.gus, ''); assert.strictEqual(p.a.saved.line.scene, '4.2'); still(p);
  tap(p, p.b, C); p.run(900); assert.strictEqual(p.b.line.before, true); p.a.line.open({ on: true, evening: kept('4.2') }); p.run(2500); in_(p, '4.2'); still(p);
  const e = p.a.line.e; for (const x of [e, e - 1, e + 1, null, 'x']) p.a.line.hear('shy', x); p.b.line.hear('shy', e); p.run(500); assert.strictEqual(p.a.line.e, e, 'nobody can send them back to the telephones like that'); in_(p, '4.2');
});
test('they have picked up for the one who was there, and not for whoever answers in her place', () => {
  for (const at of [null, '4.2']) {
    const p = pair(at, { b: { saved: line('4.2') } }); if (!at) { tap(p, p.a, C); tap(p, p.b, C); p.run(900); p.a.keys = p.b.keys = NONE; } const was = scene(p.b), e = p.b.line.e; assert.strictEqual(p.b.line.before, true); p.b.line.meet(false); p.run(200);          // what is still on its way is played
    const said = []; p.b.line.send = (what, x) => said.push([what, x]); p.a.line.send = () => {}; const more = Object.assign({}, p.a.line.dealt, { e: e + 5, on: true, evening: kept('1.2') }); p.b.line.hear('begin', more); p.run(300); assert.deepStrictEqual(said.filter(s => s[0] !== 'keys'), [['shy', e + 5]]); assert.strictEqual(scene(p.b), was); assert.strictEqual(p.b.saved.line.scene, '4.2');
    p.b.line.hear('begin', Object.assign({}, more, { e: e + 6, on: false, evening: null })); assert.strictEqual(scene(p.b), '0'); p.run(1000); p.b.line.hear('begin', Object.assign({}, more, { e: e + 7 })); assert.strictEqual(scene(p.b), '0'); assert.strictEqual(p.b.saved.line.scene, '4.2');
    /* and if it is her, after all, nobody has to pick up again */
    p.b.line.before = true; p.b.line.meet(true); p.b.line.hear('begin', Object.assign({}, more, { e: 7, evening: kept('4.2') })); assert.strictEqual(scene(p.b), '4.2');
  }
});
test('somebody else has said how it begins, and has gone. Whoever comes after them is listened to', () => {
  const p = pair(null, { b: { keys: NONE } }); p.run(1000); p.b.line.hear('begin', { e: 1e11, turn: 1 }); assert.strictEqual(p.b.line.e, 1e11); p.a.line.open({ after: 1e11 }); p.run(2000); assert.strictEqual(p.b.line.e, 1e11); p.b.line.meet(false); p.run(2000); assert.strictEqual(p.b.line.e, p.a.line.e); in_(p, '0'); still(p); p.run(1000); const e = p.b.line.e; p.b.line.hear('begin', Object.assign({}, p.a.line.dealt, { e: e - 1 })); assert.strictEqual(p.b.line.e, e, 'something old was listened to');
});
test('three hundred beginnings are one', () => {
  const p = pair('1.2'); p.run(1000); let n = 0; const f = p.b.g.begun; p.b.g.begun = function (on) { n++; f.call(this, on); }; const e = p.a.line.e; for (let i = 1; i <= 300; i++) p.b.line.hear('begin', Object.assign({}, p.a.line.dealt, { e: e + i })); assert.strictEqual(n, 1); p.a.line.open({ on: true, after: e + 300 }); p.run(3000); assert.strictEqual(p.b.line.e, p.a.line.e); in_(p, '1.2'); still(p);
});
test('somebody who plays with the menu while the line is dead has not broken it', () => {
  let dead = false; const p = pair('2.3', { cut: () => dead }); dead = true; p.run(3000); for (let i = 0; i < 60; i++) { p.a.menu(i % 2 === 0); p.run(70); } p.a.menu(true); p.run(200); p.a.menu(false); dead = false; p.run(3000); assert.strictEqual(p.a.line.still, false); assert.strictEqual(p.b.line.still, false); const n = p.b.plays; p.run(1000); assert.ok(p.b.plays > n + 50); still(p);
});
test('somebody who plays, but never hears anything, is waited for', () => {
  const s = new G.Stream({ delay: 6 }); let to = 0, long = 0; for (let k = 1; k < 5000; k++) { s.hear([k, 0, to++, 'A', [6, 1], null, 0, []]); if (s.ready) s.take(); while (s.want > 0) s.fill(1); long = Math.max(long, JSON.stringify(s.packet()).length); } assert.ok(s.n <= 400 && long < 600, `${s.n} ticks, ${long} letters`);
});
test('a stranger cannot number the beginnings so high that there are no more', () => {
  const p = pair('1.2'), t = () => Math.floor(Date.now() / 100); for (const after of [99999999999, 1e15, -5, 'x', t() + 1e10]) { p.a.line.open({ on: true, after }); assert.ok(p.a.line.e < t() + 1e6, after + ' ' + p.a.line.e); } p.a.line.open({ on: true, after: t() + 5e6 }); assert.strictEqual(p.a.line.e > t() + 5e6 - 9, true); p.run(2000); in_(p, '1.2'); still(p);
});
test('nobody’s own evening is written over by one on two devices', () => {
  const saved = own(); saved.evening = kept('5.2'); saved.far = 30; const p = pair('2.3', { b: { saved } }); assert.strictEqual(p.b.saved.evening.scene, '5.2'); assert.strictEqual(p.b.saved.line.scene, '2.3'); assert.strictEqual(p.a.saved.line.scene, '2.3'); assert.strictEqual(p.a.saved.evening, null);
  p.b.g.tell('top'); p.run(1500); in_(p, '1.1'); assert.strictEqual(p.b.saved.evening.scene, '5.2'); assert.strictEqual(p.b.saved.line.scene, '1.1');
});
test('while either of them has the menu open nothing moves, for either', () => {
  const p = pair('1.1', { a: { keys: NONE }, b: { keys: NONE } }); p.a.menu(true); p.run(1000); const n = p.a.plays; still(p); p.run(3000); assert.strictEqual(p.a.plays, n); assert.strictEqual(p.b.plays, n); assert.match(p.b.said, /^Edie is at the stage door/); assert.strictEqual(p.a.said, '');
  p.b.menu(true); p.run(500); p.a.menu(false); p.run(2000); assert.strictEqual(p.a.plays, n, 'the other one still has it open'); assert.match(p.a.said, /^Gus is at the stage door/); p.b.menu(false); p.run(1000); assert.ok(p.a.plays > n + 40); still(p);
});
test('a key that was held when the menu opened is not still held when it closes', () => {
  let held = R; const p = pair('1.1', { a: { keys: () => held }, b: { keys: NONE } }); p.run(500); p.a.menu(true); held = 0; p.run(1000); const x = p.a.g.d.world.edie.x; p.a.menu(false); p.run(1000); assert.ok(Math.abs(p.a.g.d.world.edie.x - x) < 14, 'she walked on by herself'); still(p);
});
test('either of them can skip, start again, ask, turn to another scene, or begin again, and it happens to both', () => {
  const p = pair('2.3'); press(p.b, 'skip'); p.run(800); in_(p, '2.4'); assert.deepStrictEqual(p.a.seen, [['skip', true]]); assert.deepStrictEqual(p.b.seen, [['skip', false]]);
  press(p.a, 'skip'); press(p.b, 'skip'); p.run(1500); in_(p, '2.5');          // both of them at the same moment: one scene, and not two
  const n = p.a.g.d.world; press(p.a, 'again'); p.run(800); assert.notStrictEqual(p.a.g.d.world, n); in_(p, '2.5');
  p.b.g.tell('go', G.sceneAt('4.1')); p.run(1500); in_(p, '4.1'); p.a.g.tell('ask'); p.run(500); assert.ok(p.b.g.d.cueT >= 55 * 60); still(p);
  for (const [what, x] of [['go', 45], ['go', -1], ['go', 'x'], ['go'], ['dance', 3], ['constructor'], ['bring', kept('5.1')], ['bring', null], ['bring']]) { p.b.g.tell(what, x); p.run(800); in_(p, '4.1'); }          // further than either of them has been, and nonsense
  p.a.g.tell('top'); p.run(1500); in_(p, '1.1'); assert.strictEqual(p.b.g.d.memo.word, ''); still(p);
});
test('they agree to skip a scene, or to change parts, and one of them is slower: once is enough', () => {
  const p = pair('2.2'), i = p.b.g.d.index, turn = p.b.g.two.turn ^ 1; press(p.a, 'skip'); p.run(1700); in_(p, '2.3'); p.b.g.tell('skip', i); p.run(1500); in_(p, '2.3'); p.b.g.tell('again', i); const n = p.a.g.d.world; p.run(1500); assert.strictEqual(p.a.g.d.world, n, 'it began again'); assert.deepStrictEqual(p.a.seen, [['skip', false]]); assert.deepStrictEqual(p.b.seen, [['skip', true]]);
  p.a.g.tell('swap', turn); p.run(1700); assert.strictEqual(p.a.line.seat, 1); p.b.g.tell('swap', turn); p.run(1500); assert.deepStrictEqual([p.a.line.seat, p.b.line.seat], [1, 0], 'they changed back'); press(p.b, 'swap'); p.run(1500); assert.deepStrictEqual([p.a.line.seat, p.b.line.seat], [0, 1]);
  for (const x of [undefined, 2, -1, '1', null, {}]) { p.b.g.tell('swap', x); p.b.g.tell('skip', x); p.run(700); } in_(p, '2.3'); assert.deepStrictEqual([p.a.line.seat, p.b.line.seat], [0, 1]);
  p.b.seen.length = 0; p.a.g.tell('hints', 0); p.run(700); p.a.g.tell('hints', 0); p.run(700); assert.deepStrictEqual(p.b.seen, [['hints', true]], 'the other one is told, and once'); still(p);
});
test('a scene that somebody turns to waits for the scenery at both ends', () => {
  const p = pair('1.2', { b: { paint: 240 } }); p.a.g.tell('go', G.sceneAt('5.2')); p.run(1200); const n = p.a.plays; p.run(1500); assert.strictEqual(p.a.plays, n, 'it began without the other one’s scenery'); assert.match(p.a.said, /^Gus’s scenery/); assert.strictEqual(p.b.said, ''); p.run(3000); assert.ok(p.a.plays > n + 40); in_(p, '5.2'); still(p);
});
test('a card is not put away while the scenery behind it is still wet at one end', () => {
  const C1 = i => (i % 2 ? C : 0); let n = 0; const p = pair('1.1', { a: { keys: () => C1(n++) }, b: { keys: NONE, paint: 9999 } }); p.b.slow = 1e9; p.b.g.tell('go', G.sceneAt('2.1')); p.run(9000); assert.ok(p.a.g.d.sheet && p.b.g.d.sheet, 'the card has gone'); p.b.slow = 0; p.run(4000); assert.ok(!p.a.g.d.sheet && !p.b.g.d.sheet, 'the card is still there'); still(p);
});
test('the two of them can change parts, and their own help goes with them', () => {
  const saved = own(); saved.set.own.linger = 18; const p = pair('1.1', { b: { saved, keys: () => R }, a: { keys: NONE } }); p.run(1000); assert.deepStrictEqual([...p.a.g.d.world.help.linger], [0, 18]); assert.deepStrictEqual([p.a.line.seat, p.b.line.seat], [0, 1]);
  press(p.b, 'swap'); p.run(600); assert.deepStrictEqual([p.a.line.seat, p.b.line.seat], [1, 0]); assert.deepStrictEqual([...p.a.g.d.world.help.linger], [18, 0]); assert.strictEqual(p.a.g.d.pad[0], R); assert.strictEqual(p.a.g.d.pad[1], 0); assert.strictEqual(p.a.line.them, 'Edie'); still(p);
  p.a.g.two.say('hints', 0); p.run(500); assert.strictEqual(p.b.g.d.help.hints, 0); p.a.g.two.say('hints', 7); p.a.g.two.say('me', [5, 1e9]); p.run(500); assert.strictEqual(p.b.g.d.help.hints, 0); assert.deepStrictEqual([...p.b.g.d.world.help.linger], [18, 0]); still(p);
});
test('only one of them gets the card for writing, and the other one cannot write on it', () => {
  /* small steps at the end, because their keys count late */
  const p = pair('w2'), cross = who => () => { const w = p[who].g.d.world, q = who === 'a' ? w.edie : w.gus, m = p[who].g.d.marksAt; if (!m) return p[who].plays % 40 < 3 ? C : 0; const far = Math.abs(m[q.id].x - q.cx); return far > 70 || far > 12 && p[who].plays % 24 < 2 ? K.toward(q, m[q.id].x, 5) : 0; }; p.a.keys = cross('a'); p.b.keys = cross('b');
  assert.ok(p.run(90000, q => q.a.desk && q.b.desk), 'no card'); assert.ok(p.a.desk.done && p.b.desk.waiting, 'Edie writes first'); const n = p.a.plays; p.b.g.two.say('wrote', 'NOT YOURS'); p.run(1500); assert.strictEqual(p.a.plays, n); assert.ok(p.a.desk && p.b.desk);
  p.a.desk.done('  THE OTHER TWO, AND A GREAT DEAL MORE '); p.run(1000); assert.deepStrictEqual([p.a.g.d.names.edie, p.b.g.d.names.edie], ['THE OTHER TWO,', 'THE OTHER TWO,']); assert.ok(p.run(20000, q => q.a.desk && q.b.desk)); assert.ok(p.a.desk.waiting && p.b.desk.done, 'and then Gus'); still(p);
  press(p.a, 'skip'); p.run(1000); assert.strictEqual(p.a.desk, null); assert.strictEqual(p.b.desk, null); in_(p, '3.1'); const m = p.a.plays; p.run(500); assert.ok(p.a.plays > m); still(p);
});

test('they change parts while one of them is writing: the card goes to whoever has that part now, and each of them writes one', () => {
  for (const other of ['a', 'b']) {
    const p = pair('w2'), cross = d => () => { const w = d.g.d.world, q = w.players[d.line.seat], m = d.g.d.marksAt; if (!m) return d.plays % 40 < 3 ? C : 0; const far = Math.abs(m[q.id].x - q.cx); return far > 70 || far > 12 && d.plays % 24 < 2 ? K.toward(q, m[q.id].x, 5) : 0; }; p.a.keys = cross(p.a); p.b.keys = cross(p.b);
    const card = seat => { assert.ok(p.run(90000, q => q.a.desk && q.b.desk), 'no card'); const l = [p.a, p.b], w = l.find(d => d.desk.done), o = l.find(d => d.desk.waiting); assert.ok(w && o, 'one of them writes, and the other one waits'); assert.strictEqual(w.line.seat, seat); return [w, o]; }, names = who => [p.a, p.b].map(d => d.g.d.names[who]);
    const [first, second] = card(0), late = first.desk; press(p[other], 'swap'); p.run(1200); const [w, o] = card(0); assert.strictEqual(w, second); assert.strictEqual(o, first);
    late.done('TOO LATE'); p.run(600); assert.strictEqual(card(0)[0], second, 'somebody has written on it who has not got it'); const d = w.desk; w.desk = null; d.done('GRAVY'); p.run(600); assert.deepStrictEqual(names('edie'), ['GRAVY', 'GRAVY']);
    assert.strictEqual(card(1)[0], first, 'nobody writes both of them'); const n = p.a.plays, e = first.desk; first.desk = null; e.done('CHIEF'); p.run(1500); assert.ok(p.a.plays > n + 30, 'it stands still'); assert.deepStrictEqual(names('gus'), ['CHIEF', 'CHIEF']); still(p);
  }
});
test('somebody hangs up with a gamepad, in the middle of a tick, and that was the last tick', () => {
  const p = pair('2.3'), g = p.a.g, line = p.a.line; let n = 0, begun = 0; p.a.keys = () => { p.a.keys = null; g.two = null; n = p.a.plays; g.begun = () => { begun++; }; line.s.wrong = 1; return C; }; p.a.hz = 15; p.run(2000); assert.ok(n > 0); assert.strictEqual(p.a.plays, n); assert.strictEqual(begun, 0, 'it has begun again, with nobody'); assert.strictEqual(g.two, null);
});

/* ---- accidents ---- */
test('one of them reloads the page, and the scene begins again for both', () => {
  const p = pair('3.1'); p.run(3000); const e = p.a.line.e;
  p.b = Object.assign(new (require('./pair').Device)({ name: 'guest', saved: p.b.saved })); p.ring(p.b, false, true); p.a.line.open({ on: true }); assert.ok(p.run(4000, q => q.b.g.two)); p.run(1000); assert.ok(p.a.line.e > e); in_(p, '3.1'); still(p);
  const saved = p.a.saved, was = p.b.line.e; p.a = new (require('./pair').Device)({ name: 'host', saved }); p.ring(p.a, true); p.a.line.open({ on: true, evening: saved.line, far: saved.far, after: was }); p.run(3000); assert.ok(p.b.line.e > was); in_(p, '3.1'); assert.strictEqual(p.a.g.d.names.edie, 'MATE'); still(p);
});
test('if the stages ever were different, the scene would begin again, and if that did not help they would be told', () => {
  const p = pair('1.2'); const e = p.a.line.e; p.b.g.d.world.edie.x += 1e-9; assert.ok(p.run(5000, q => q.a.line.e > e && q.b.line.e === q.a.line.e), 'nobody noticed'); p.run(1000); in_(p, '1.2'); still(p);
  p.b.after = me => { me.g.d.world.edie.x += 1e-9; }; p.run(20000); assert.ok(p.a.line.torn.length <= 3); assert.match(p.a.said, /will not agree/);
});
test('chaos: menus, skips, changes of part, cuts in the line, all at random, and never two different stages', () => {
  for (const seed of [1, 2, 3, 4, 5, 6]) {
    const r = new G.util.Rng(seed), one = l => l[Math.floor(r.next() * l.length)], hand = () => { let k = 0; return () => { if (r.next() < 0.07) k = Math.floor(r.next() * 32); return k; }; }; let cut = 0;
    const p = pair(one(['1.1', '2.2', '3.1', '4.2', '5.2', '6.1', '7.1', '7.52', 'interval']), { seed, lat: 30 + 60 * r.next(), jit: 60, loss: 0.1, dup: 0.05, cut: t => t < cut, a: { keys: hand(), hz: one([30, 60, 75]) }, b: { keys: hand(), hz: one([48, 60, 144]), clock: 1 + (r.next() - 0.5) * 0.01 } });
    for (let i = 0; i < 40; i++) {
      p.run(200 + 900 * r.next()); clerk(p); const d = one([p.a, p.b]), what = one(['menu', 'menu', 'skip', 'again', 'swap', 'ask', 'go', 'cut', 'sleep', 'none', 'none', 'top']);
      if (what === 'menu') d.menu(!d.g.ui.open); else if (what === 'cut') cut = p.now + 1500 * r.next(); else if (what === 'sleep') { d.asleep = !d.asleep; d.line.hide(d.asleep); } else if (what === 'go') d.g.tell('go', 1 + Math.floor(r.next() * 40)); else if (what === 'top') { if (r.next() < 0.3) d.g.tell('top'); } else if (what !== 'none') press(d, what);
    }
    for (const d of [p.a, p.b]) { d.asleep = false; d.line.hide(false); if (d.g.ui.open) d.menu(false); } cut = 0; p.run(3000); clerk(p); p.run(1500); const n = p.a.plays; p.run(1500); clerk(p); assert.ok(p.a.plays > n, 'it stands still: ' + JSON.stringify([p.a.said, p.b.said, p.a.line.hold, p.a.line.door]));
    assert.strictEqual(p.a.line.torn.length, 0, 'the stages differed, with seed ' + seed); still(p);
  }
});

/* ---- what anybody may put on the line ---- */
test('an evening from the other end is read with care', () => {
  const e = G.Two.evening, good = kept('4.2'); assert.deepStrictEqual(e(good).memo, good.memo); assert.deepStrictEqual(e(good).names, good.names); assert.strictEqual(e(good).stats.falls.gus, 4); assert.strictEqual(e(good).stats.honks, 0);
  for (const bad of [null, 5, 'x', [], {}, { scene: 'nowhere' }, { scene: '0' }, { scene: 5 }, { scene: '__proto__' }]) assert.strictEqual(e(bad), null, JSON.stringify(bad));
  const odd = e({ scene: '4.2', names: 'x', memo: { regulars: 'all', notes: { 0: 'a' }, nights: 'many', word: 7, timed: [], x: { y: { z: { a: { b: { c: 1 } } } } }, 'a b': 1, constructor: 1, toString: 1 }, stats: { falls: 'often', beeps: null, calls: { edie: 'x' }, honks: Infinity } });
  assert.deepStrictEqual(odd.names, { edie: '', gus: '' }); assert.deepStrictEqual(odd.memo, { timed: {} }); assert.deepStrictEqual(odd.stats.falls, { edie: 0, gus: 0 }); assert.deepStrictEqual(odd.stats.calls, { edie: 0, gus: 0 }); assert.strictEqual(odd.stats.honks, 0); assert.strictEqual(odd.stats.beeps, 0);
  assert.strictEqual(e({ scene: '4.2', names: { edie: 'x'.repeat(5000) } }).names.edie.length, 14); assert.deepStrictEqual(e({ scene: '4.2', memo: { regulars: Array(9999).fill('mother').concat({}, 'nobody', 'hatman', '__proto__') } }).memo.regulars, ['mother', 'hatman']);
  assert.strictEqual(({}).polluted, undefined); e(JSON.parse('{"scene":"4.2","memo":{"__proto__":{"polluted":1}}}')); assert.strictEqual(({}).polluted, undefined);
});
test('nothing can be put into an evening that an evening would not have in it', () => {
  const e = (k, v) => G.Two.evening({ scene: '3.1', memo: { [k]: v } }).memo[k], had = (k, v) => assert.deepStrictEqual(e(k, v), v, k), no = (k, ...l) => l.forEach(v => assert.strictEqual(e(k, v), undefined, k + ' ' + JSON.stringify(v)));
  no('ducks', 1e15, 8, -1, 2.5, '3', null, [1]); had('ducks', 7); no('peel', 2, -1, NaN, Infinity, '1', null, [1], [], true); had('peel', 0.5); no('word', 'x', 'constructor', 7, null, ['PIANO']); had('word', 'PIANO'); no('looked', 'nobody', 1); had('looked', 'both'); no('rang', 'both', ''); had('rang', 'gus'); no('front', 'x'); no('told', 1, 'yes'); had('told', true); no('nights', -1, 1e9, 0.5); had('nights', 3);
  assert.deepStrictEqual(e('timed', { ships: 'late', dish: 'x', constructor: 'late', nothing: 'late' }), { ships: 'late' }); assert.deepStrictEqual(e('rent', { china: 4, floors: -1, ' ': 1 }), { china: 4 }); assert.deepStrictEqual(e('tips', { late: true, quick: 1 }), { late: true }); assert.strictEqual(e('special', 'x'.repeat(999)).length, 60);
  const f = G.Two.evening({ scene: '3.1', stats: { falls: { edie: -4, gus: 1.5 }, longest: 1e300, calls: { edie: 12 }, more: 1 } }).stats; assert.deepStrictEqual([f.falls, f.longest, f.calls, f.more], [{ edie: 0, gus: 0 }, 0, { edie: 12, gus: 0 }, undefined]);
});
test('everything that an evening remembers is known to the line', () => {
  const seen = new Set(), dir = path.join(__dirname, '..', 'src'); for (const f of fs.readdirSync(dir, { recursive: true })) if (f.endsWith('.js')) for (const m of fs.readFileSync(path.join(dir, f), 'utf8').matchAll(/\bmemo\.(\w+)/g)) seen.add(m[1]);
  const watch = o => new Proxy(o, { get(t, k) { if (typeof k === 'string' && k !== 'toJSON') seen.add(k); return t[k]; }, set(t, k, v) { seen.add(k); t[k] = v; return true; } }), tape = S.record(null, null, true); let mine = null;
  assert.strictEqual(S.replay(G, tape, { before(d) { if (d.memo !== mine) mine = d.memo = watch(d.memo); } }), null); assert.ok(seen.size > 20, 'only saw ' + [...seen]); assert.deepStrictEqual([...seen].filter(k => !G.Two.memo.includes(k)), []);
});
test('an evening goes down the line and comes out as it was, at every scene there is', () => {
  const tape = S.record(null, null, true); let n = 0, was = -1; S.replay(G, tape, { after(d) { if (d.index === was) return; was = d.index; if (was < 1) return; const e = JSON.parse(JSON.stringify(d.snapshot())); assert.deepStrictEqual(G.Two.evening(e), e, d.def.id); assert.ok(JSON.stringify(e).length < 3000); n++; } }); assert.ok(n > 40);
});
test('nonsense, and things that are not for us, do nothing', () => {
  const p = pair('1.2'); const e = p.a.line.e, now = () => [p.a.line.e, p.b.line.e, scene(p.a), scene(p.b)], was = now();
  for (const l of [p.a.line, p.b.line]) { for (const x of [null, 5, 'x', [], {}, [e], [e, null], [e, [1]], [e - 1, l.s.packet()], { e: 1e12 }, { e: 'x' }, { e: e + 5, turn: 9 }]) for (const what of ['keys', 'begin', 'constructor', '', null]) l.hear(what, x); }
  p.a.line.hear('begin', { e: e + 9, turn: 0, on: false }); assert.deepStrictEqual(now(), was, 'the host was told how to begin'); p.b.line.hear('begin', { e: e - 1, turn: 0 }); p.run(500); assert.deepStrictEqual(now(), was); still(p);
});
