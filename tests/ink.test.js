'use strict';
/* The shelf with the pictures on it, without a screen: what if one will not come out, and what if somebody takes them all away? */
const test = require('node:test'), assert = require('node:assert'), load = require('./load');

/* A canvas that only knows where there is something on it. The browser it is in may lose everything (blank), may not say so (no isContextLost), may not let anybody look, and may be away for a while, when orders go nowhere (mood). */
let now = 1000, looks = 0, mood = ''; const every = [];
class Context {
  constructor() { this.on = new Set(); every.push(this); }
  fillRect(x, y, w, h) { if (mood !== 'away') for (let v = 0; v < h; v++) for (let u = 0; u < w; u++) this.on.add(`${x + u},${y + v}`); }
  getImageData(x, y) { looks++; if (mood === 'forbids' || mood === 'away') throw new Error('Nobody looks in here.'); return { data: [0, 0, 0, mood === 'blind' || !this.on.has(`${x},${y}`) ? 0 : 255] }; }
}
globalThis.OffscreenCanvas = class { constructor(w, h) { this.width = w; this.height = h; } getContext() { return this.c || (this.c = new Context()); } };
const blank = () => every.forEach(c => c.on.clear()), I = load('core/util', 'art/ink').ink;
const safari = () => { globalThis.CanvasRenderingContext2D = class { }; }, other = () => { globalThis.CanvasRenderingContext2D = class { isContextLost() { return false; } }; };
const pic = () => ({ img: I.mk(4, 4), x: 0, y: 0, w: 4, h: 4, S: 1 });
test.beforeEach(t => { I.clear(); mood = ''; t.mock.method(performance, 'now', () => now); t.mock.timers.enable({ apis: ['setTimeout'] }); });

test('a picture is made once, and then it is on the shelf', () => {
  let n = 0; const a = I.keep('a', () => { n++; return pic(); }); assert.strictEqual(I.keep('a', () => { n++; return pic(); }), a); assert.strictEqual(n, 1);
});

test('a picture that will not come out does not spoil the others, and is not tried again sixty times a second', t => {
  let n = 0; const bad = () => { n++; if (n < 3) throw new Error('It will not come out.'); return pic(); };
  const s = I.keep('bad', bad); assert.strictEqual(s.img.width, 1, 'there is nothing to put on the stage'); assert.throws(() => t.mock.timers.tick(1), /will not come out/, 'nobody heard of it');
  assert.strictEqual(I.keep('good', pic).img.width, 4); for (let i = 0; i < 100; i++) { now += 16; I.keep('bad', bad); } assert.strictEqual(n, 1);
  now += 3000; I.keep('bad', bad); assert.strictEqual(n, 2); assert.throws(() => t.mock.timers.tick(1), /will not come out/);
  now += 3001; assert.strictEqual(I.keep('bad', bad).img.width, 4); now += 9999; assert.strictEqual(I.keep('bad', bad).img.width, 4); assert.strictEqual(n, 3);
});

/* This one comes before anybody has ever seen anything. */
test('who may not look at the pictures does not take them for lost', () => {
  for (const m of ['blind', 'forbids']) { safari(); mood = m; I.look(); I.clear(); for (let i = 0; i < 5; i++) { I.look(); I.keep(m + i, pic); } assert.ok(!I.lost, m); }
});

test('Safari loses the pictures without a word, and it is noticed', () => {
  safari(); I.look(); I.look(); assert.ok(!I.lost); I.keep('a', pic); assert.ok(!I.lost);
  blank(); I.look(); assert.ok(I.lost); I.look(); assert.ok(I.lost, 'and it is not forgotten before somebody has cleared the shelf'); I.clear(); assert.ok(!I.lost); assert.deepStrictEqual(I.names(), []);
  I.look(); I.look(); assert.ok(!I.lost, 'the new dot is there'); blank(); I.keep('b', pic); assert.ok(I.lost, 'a new picture does not hide that the old ones are gone');
});

test('in Safari every new picture is waited for, and only the new ones', () => {
  safari(); looks = 0; for (let i = 0; i < 5; i++) for (let k = 0; k < 9; k++) I.keep('p' + i, pic); assert.strictEqual(looks, 5);
});

test('a browser that says so itself is not asked', () => { other(); looks = 0; I.keep('a', pic); blank(); I.look(); assert.ok(!I.lost); assert.strictEqual(looks, 0); });

test('it is noticed while Safari has nobody who could draw: they are not made again before it has', () => {
  safari(); I.look(); I.keep('a', pic); blank(); mood = 'away'; assert.ok(!I.look()); assert.ok(I.lost); for (let i = 0; i < 3; i++) assert.ok(!I.look(), 'nothing can be drawn yet'); assert.ok(I.lost);
  mood = ''; assert.ok(I.look()); assert.ok(I.lost, 'the pictures are still blank'); I.clear(); assert.ok(I.look()); assert.ok(!I.lost);
});

test('what is let go gives its room back at once, and the nothing that stands in for a picture stays what it is', t => {
  const a = I.keep('a', pic), no = I.keep('no', () => { throw new Error('no'); }); assert.throws(() => t.mock.timers.tick(1)); I.tidy(); I.keep('b', pic); assert.strictEqual(a.img.width, 4); I.tidy(); assert.strictEqual(a.img.width, 0); assert.deepStrictEqual(I.names(), ['b']);
  const b = I.keep('b', pic); I.clear(); assert.strictEqual(b.img.width, 0); assert.strictEqual(no.img.width, 1); I.wanted(() => assert.strictEqual(I.keep('c', pic), no));
});
