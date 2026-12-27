/* telephone.js: two real browser windows ring each other up and play the whole evening, one of them as Edie and the other as Gus.
   The keys come from an evening recorded in Node; the exchange is our own (tools/exchange.js), and the line between the two windows is a real one.
   All the way through, both of them must have the evening that one device has: the stage in one number, and at the end everything there is, to the last digit. It goes about thirty times as fast as people do.

     node tools/telephone.js              directly, if this machine lets them: the whole evening, in a minute
     node tools/telephone.js --round      round by the exchange, as when a network forbids anything else. That is slower, so only the first two acts

   For other browsers, give Playwright their names, if they are installed: node tools/telephone.js chromium firefox */
'use strict';
const http = require('http'), fs = require('fs'), path = require('path'), playwright = require('playwright'), S = require('../tests/same'), load = require('../tests/load'), exchange = require('./exchange');
const root = path.join(__dirname, '..'), args = process.argv.slice(2), round = args.includes('--round'), kinds = args.filter(a => a[0] !== '-'), TYPE = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html; charset=utf-8', '.woff2': 'font/woff2' };

/* The page has to come from somewhere: this folder, and nothing outside it. */
const shop = () => new Promise(done => { const s = http.createServer((q, r) => { const p = path.join(root, path.normalize(decodeURIComponent(new URL(q.url, 'http://x').pathname)).replace(/\/$/, '/index.html')); fs.readFile(p.startsWith(root + path.sep) ? p : root, (e, b) => { r.writeHead(e ? 404 : 200, { 'content-type': TYPE[path.extname(p)] || 'application/octet-stream', 'cache-control': 'max-age=600' }); r.end(e ? '' : b); }); }); s.listen(0, () => done({ url: `http://localhost:${s.address().port}/`, close: () => { s.closeAllConnections(); s.close(); } })); });

/* Runs in each window: the keys from the tape, the first of whatever a card suggests, and as many ticks in every frame as the line allows.
   Nobody waits for the scenery, or the tape would run ahead; and one picture in eight is enough, because tools/same.js looks after those. */
function hands([keys, look, sums, since]) {
  const g = G.game, T = G.Two.prototype, run = T.run, open = T.open, play = g.play, over = g.over, begun = g.begun; look = (0, eval)('(' + look + ')'); let n = 0; const E = globalThis.EVENING = { over: false, last: null, n: 0, torn: 0, runs: 0, direct: 0, seen: [], bad: null };
  T.run = function (gap) { for (let i = 0; i < 28; i++) run.call(this, Math.max(17, gap)); const l = document.querySelector('#write .picks button'); if (l && g.ui.writing) l.click(); if (g.two.torn.length) E.torn++; E.runs++; if (G.lobby.line.direct.open) E.direct++; };
  T.open = function (o) { open.call(this, Object.assign({}, o, { delay: 30 })); }; G.Stream.prototype.set = () => {};
  const v = g.view, draw = v.draw; let pics = 0; v.draw = function (...l) { if (pics++ % 8 === 0) draw.apply(this, l); }; Object.defineProperty(g, 'busy', { value: false });
  g.begun = function (on) { n = 0; begun.call(this, on); };                 // from here on the tape counts, and not from when the page was opened
  g.keys = seat => { const s = g.two.s; return parseInt(keys[(n + s.mineTo - s.n) * 2 + seat], 32) || 0; };
  g.play = function (a, b, busy) { n++; E.n = n; if (!E.over) play.call(this, a, b, busy); if (n % 100 === 1 && n > since && !E.over && E.bad === null && g.two.sum() !== sums[(n - 1) / 100]) E.bad = n - 1; const id = g.d.def.id; if (E.seen[E.seen.length - 1] !== id) E.seen.push(id); }; g.over = function () { E.over = true; E.last = look(this.d); over.call(this); };
}

(async () => {
  const t0 = Date.now(), tape = S.record(null, null, true), n = tape.keys.length / 2, G = S.all(), sums = []; load('net/stream', 'net/two'); let want = null;
  const odd = S.replay(G, tape, { after(d, i) { if (i % 100 === 0) sums.push(G.Two.prototype.sum.call({ game: { d } })); if (i === n - 1) want = S.look(d); } }); if (odd) throw new Error('the tape does not even agree with itself, at tick ' + odd.at);
  const far = round ? tape.scenes.find(l => l[0] === 'w2')[1] : n; console.log('recorded', Math.round(n / 3600), 'minutes of keys'); const x = await exchange(0, { slow: 15 }), s = await shop(), errs = [], browsers = [], pages = [];
  for (const [i, who] of ['Edie', 'Gus'].entries()) {
    const b = await playwright[kinds[i] || kinds[0] || 'chromium'].launch(); browsers.push(b); const p = await (await b.newContext({ viewport: { width: 640, height: 360 } })).newPage(); pages.push(p); p.setDefaultTimeout(30000);
    p.on('pageerror', e => errs.push(who + ': ' + e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(who + ' says: ' + m.text()); }); await p.addInitScript(o => { globalThis.G = { EXCHANGES: o.ex, STUN: [], NODIRECT: o.round }; }, { ex: [x.url], round });
  }
  const [a, b] = pages, press = (p, name) => p.getByRole('button', { name }).first().click(), ready = async p => { await p.waitForFunction(() => globalThis.G && G.ready); await p.evaluate(hands, [tape.keys, String(S.look), sums, tape.scenes[1][1]]); };
  await a.goto(s.url); await ready(a); await press(a, 'on another device'); await press(a, 'Get a number'); const link = await a.locator('#panel .line input').inputValue(); console.log('the number is', await a.locator('#panel h2').textContent());
  await b.goto(link); await ready(b); await press(b, 'Answer it'); let last = -1, since = Date.now(), e = null, tell = since + 10000;
  for (;;) {
    e = await Promise.all(pages.map(p => p.evaluate(() => Object.assign({ at: G.game.d.def.id, news: document.getElementById('news').textContent, line: G.lobby.line && G.lobby.line.state }, EVENING)))); if (e.every(q => q.over || q.n >= far) || e.some(q => q.bad !== null)) break;
    if (e[0].n + e[1].n !== last) { last = e[0].n + e[1].n; since = Date.now(); } if (Date.now() - since > 15000 || errs.length) break; if (Date.now() > tell) { tell += 10000; console.log(`  ${e[0].at} and ${e[1].at}, ${Math.round(100 * e[0].n / n)} % of the evening`); } await new Promise(r => setTimeout(r, 400));
  }
  const bad = e.map(q => q.bad).filter(v => v !== null).sort((x, y) => x - y)[0], why = bad !== undefined ? `NOT THE SAME as on one device, from tick ${bad} or a little before, in ${tape.scenes.filter(l => l[1] <= bad).pop()[0]}` : !e.every(q => q.over || q.n >= far) ? 'NOT FINISHED: ' + e.map(q => `${q.at} after ${q.n} of ${n} ticks, the line is ${q.line}, "${q.news}"`).join('; ') : !round && e.some(q => q.last !== want) ? 'NOT THE SAME: ' + JSON.stringify([want, e[0].last, e[1].last]) : e.some(q => q.torn) ? 'the stages differed on the way' : '';
  console.log(why || `the same evening at both ends and on one device, to the last digit: ${e[0].seen.length} scenes in ${Math.round((Date.now() - t0) / 1000)}s, ${round ? 'round by the exchange' : `directly for ${Math.round(100 * e[0].direct / e[0].runs)} % of the time`}, ${x.told.notes} notes left at the exchange`);
  if (errs.length) console.log('WENT WRONG:', [...new Set(errs)].slice(0, 5).join('\n')); for (const q of browsers) await q.close(); await x.close(); s.close(); process.exit(why || errs.length ? 1 : 0);
})().catch(e => { console.error(String(e.stack).split('\n').slice(0, 6).join('\n')); process.exit(1); });
