/* boards.js: do the message boards let us in, and do two devices find each other there?
   Not every network lets one through to all of them, so this is for a machine that can get out. It opens the public page in real browsers, as anybody would, and rings.

     node tools/boards.js each              every board by itself: first by hand, then two browsers ring each other up there, pick up and play
     node tools/boards.js all               as the players have it: all of them, and then directly
     node tools/boards.js host KEY          one end; and on another machine, at about the same time: node tools/boards.js guest KEY
     node tools/boards.js safari            Safari gets the number and Chrome rings it, on a Mac
     node tools/boards.js evening           and those two play the whole evening, with the hands of telephone.js

   PAGE, BOARDS (with commas) and PLAY in the environment: another copy of the page, other boards, and how many seconds they play. It needs playwright-core and Chrome. */
'use strict';
const crypto = require('crypto'), tls = require('tls'), http = require('http'), fs = require('fs'), path = require('path'), { spawn } = require('child_process'), load = require('../tests/load');
const PAGE = process.env.PAGE || 'https://rusheekb.github.io/call-me-a-taxi/', BOARDS = process.env.BOARDS ? process.env.BOARDS.split(',') : load('core/util', 'net/exchange').EXCHANGES;
const PLAY = +process.env.PLAY || 15, sleep = ms => new Promise(r => setTimeout(r, ms)), short = u => new URL(u).host, middle = l => (l.length ? Math.round([...l].sort((a, b) => a - b)[l.length >> 1]) : null);

/* What was found, for whoever is reading; and for GitHub, which shows it beside the run. */
const say = (title, good, x) => {
  const s = Object.entries(x).filter(e => e[1] !== undefined && e[1] !== '').map(([k, v]) => k + ': ' + (typeof v === 'object' ? JSON.stringify(v) : v)).join('; '); console.log(`${good ? 'YES' : 'NO '} ${title} | ${s}`);
  if (process.env.GITHUB_ACTIONS) console.log(`::${good ? 'notice' : 'warning'} title=${(good ? 'YES ' : 'NO ') + title.replace(/[:,%]/g, ' ')}::${s.replace(/%/g, '%25').replace(/[\r\n]+/g, ' ')}`);
};

/* ---- by hand, so that a board that does not want us can say why ---- */
const str = s => Buffer.concat([Buffer.from([s.length >> 8, s.length & 255]), Buffer.from(s)]), pack = (head, ...l) => { const b = Buffer.concat(l.map(x => Buffer.from(x))), size = []; let n = b.length; do { size.push(n & 127 | (n > 127 ? 128 : 0)); n >>= 7; } while (n); return Buffer.concat([Buffer.from([head]), Buffer.from(size), b]); };
const paper = url => new Promise(done => {          // whose certificate is it, for how much longer, and what do they say to somebody who asks for a socket?
  const u = new URL(url); if (u.protocol !== 'wss:') { done({}); return; } const r = {}, s = tls.connect({ host: u.hostname, port: +u.port || 443, servername: u.hostname, rejectUnauthorized: false, timeout: 9000 }), end = x => { if (x) r.answer = x; s.destroy(); done(r); };
  s.on('secureConnect', () => {
    const c = s.getPeerCertificate(); r.certificate = `${s.authorized ? 'good' : 'BAD, ' + s.authorizationError}, from ${(c.issuer && c.issuer.O) || '?'}, ${Math.round((new Date(c.valid_to) - Date.now()) / 864e5)} days left`;
    s.write(`GET ${u.pathname} HTTP/1.1\r\nHost: ${u.host}\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Key: ${crypto.randomBytes(16).toString('base64')}\r\nSec-WebSocket-Version: 13\r\nSec-WebSocket-Protocol: mqtt\r\n\r\n`);
  });
  s.once('data', d => end(d.toString('latin1').split('\r\n')[0].slice(0, 80))); s.on('timeout', () => end('nothing in nine seconds')); s.on('error', e => end(e.code || e.message)); s.on('close', () => end());
});
const knock = url => new Promise(done => {
  const t0 = performance.now(), ms = () => Math.round(performance.now() - t0), r = { opened: null, letIn: null, sent: 0, back: 0, took: null, worst: null, why: '' }, at = crypto.randomBytes(16).toString('hex') + '/a', went = [], took = []; let ws, timer, over = false, b = Buffer.alloc(0);
  const end = why => { if (over) return; over = true; clearInterval(timer); clearTimeout(late); try { ws.close(); } catch (e) { /* it never opened */ } Object.assign(r, { why: why || '', back: took.length, took: middle(took), worst: took.length ? Math.round(Math.max(...took)) : null }); done(r); }, late = setTimeout(() => end('it took longer than fifteen seconds'), 15000);
  try { ws = new WebSocket(url, 'mqtt'); } catch (e) { end(e.message); return; } ws.binaryType = 'arraybuffer';
  ws.onopen = () => { r.opened = ms(); ws.send(pack(0x10, str('MQTT'), [4, 2, 0, 60], str('m' + crypto.randomBytes(5).toString('hex')))); }; ws.onerror = e => end('error: ' + ((e.error && ((e.error.cause && e.error.cause.code) || e.error.message)) || e.message || '?')); ws.onclose = e => end(`it closed the line (${e.code}${e.reason ? ', ' + e.reason : ''}) after ${ms()} ms`);
  ws.onmessage = e => {
    b = Buffer.concat([b, Buffer.from(e.data)]);
    while (b.length > 1) {
      let n = 0, i = 1, k = 0; for (;;) { if (i >= b.length) return; const c = b[i++]; n |= (c & 127) << (7 * k++); if (!(c & 128)) break; } if (b.length < i + n) return; const type = b[0] >> 4, x = b.subarray(i, i + n); b = b.subarray(i + n);
      if (type === 2) { if (x[1]) { end('it said no: ' + x[1]); return; } ws.send(pack(0x82, [0, 1], str(at), [0])); }
      else if (type === 9) { if (x[2] > 2) { end('it does not let us listen: ' + x[2]); return; } r.letIn = ms(); const note = crypto.randomBytes(300); timer = setInterval(() => { if (r.sent >= 60) { clearInterval(timer); setTimeout(() => end(), 1500); return; } note.writeUInt32BE(r.sent, 0); went[r.sent++] = performance.now(); ws.send(pack(0x30, str(at), note)); }, 50); }          // twenty notes a second, for three seconds: somebody on the telephone leaves about fifteen there, and gets as many
      else if (type === 3) { const j = 2 + x.readUInt16BE(0), q = x.readUInt32BE(j); if (went[q]) { took.push(performance.now() - went[q]); went[q] = 0; } }
    }
  };
});

/* ---- a device: a browser with the page in it ---- */
const CODES = { Space: ' ', KeyA: 'a', KeyD: 'd', KeyW: 'w' };
const chrome = async o => {
  let pw; try { pw = require('playwright-core'); } catch (e) { pw = require('playwright'); } const b = await pw.chromium.launch(process.env.GITHUB_ACTIONS ? { channel: 'chrome' } : {}), p = await (await b.newContext({ viewport: { width: 640, height: 360 } })).newPage(), oops = []; p.on('pageerror', e => oops.push(e.message));
  if (o) await p.addInitScript(o => { globalThis.G = o; }, o); return { name: 'Chrome ' + b.version(), oops: async () => oops, go: u => p.goto(u, { timeout: 40000 }), again: () => p.reload({ timeout: 40000 }), run: (f, a) => p.evaluate(f, a), down: k => p.keyboard.down(k), up: k => p.keyboard.up(k), close: () => b.close() };
};
/* Safari, or anything else that has a driver of this kind: DRIVER is the command, and CAPS what it wants to be asked for. */
const driven = async () => {
  const port = 4500 + Math.floor(Math.random() * 400), kid = spawn(process.env.DRIVER || 'safaridriver', process.env.DRIVER ? ['--port=' + port] : ['-p', String(port)], { stdio: 'ignore' }); let base = ''; kid.on('error', () => {});
  const ask = (method, url, body) => new Promise((ok, no) => { const d = body === undefined ? '' : JSON.stringify(body), q = http.request({ host: '127.0.0.1', port, method, path: base + url, headers: d ? { 'content-type': 'application/json', 'content-length': Buffer.byteLength(d) } : {} }, r => { const l = []; r.on('data', c => l.push(c)); r.on('end', () => { try { const v = JSON.parse(Buffer.concat(l).toString()).value; if (v && v.error) no(new Error(v.error + ': ' + String(v.message).slice(0, 300))); else ok(v); } catch (e) { no(e); } }); }); q.on('error', no); q.end(d); });
  for (let i = 0; ; i++) try { await sleep(300); await ask('GET', '/status'); break; } catch (e) { if (i > 50) throw new Error('the driver does not answer'); }
  const s = await ask('POST', '/session', { capabilities: { alwaysMatch: process.env.CAPS ? JSON.parse(process.env.CAPS) : { browserName: 'safari' } } }); base = '/session/' + s.sessionId; const run = (f, a) => ask('POST', '/execute/sync', { script: `return (${f})(arguments[0])`, args: [a === undefined ? null : a] }), key = type => k => run(o => { window.dispatchEvent(new KeyboardEvent(o.type, { code: o.k, key: o.key, bubbles: true, cancelable: true })); return 1; }, { type, k, key: CODES[k] });
  return { name: s.capabilities.browserName + ' ' + s.capabilities.browserVersion + ' on ' + s.capabilities.platformName, oops: () => run(() => globalThis.OOPS || []), go: async u => { await ask('POST', '/url', { url: u }); await run(() => { if (!globalThis.OOPS) { globalThis.OOPS = []; addEventListener('error', e => OOPS.push(String(e.message))); addEventListener('unhandledrejection', e => OOPS.push('nobody caught: ' + e.reason)); } return 1; }); }, again: () => ask('POST', '/refresh', {}), run, down: key('keydown'), up: key('keyup'), close: async () => { try { await ask('DELETE', ''); } catch (e) { /* it has gone already */ } kid.kill(); } };
};

/* ---- what somebody does there ---- */
const until = async (d, f, a, ms, what) => { const t0 = Date.now(); for (;;) { let v; try { v = await d.run(f, a); } catch (e) { if (Date.now() - t0 > ms) throw e; } if (v) return v; if (Date.now() - t0 > ms) throw new Error(`${d.name}: never ${what}; ${await d.run(() => (globalThis.G && G.lobby && G.lobby.line ? 'the line is ' + G.lobby.line.state + ', boards ' + G.lobby.line.ex.boards.map(b => (b.up ? 1 : 0)).join('') : 'no line') + ', it says "' + document.body.innerText.slice(0, 160).replace(/\s+/g, ' ') + '"').catch(e => e.message)}`); await sleep(100); } };
const press = async (d, k, ms) => { await d.down(k); await sleep(ms || 90); await d.up(k); }, click = (d, t) => until(d, t => { const b = [...document.querySelectorAll('button')].find(b => b.offsetParent && b.textContent.includes(t)); if (b) b.click(); return !!b; }, t, 9000, `had a button "${t}"`), open = async (d, url) => { await d.go(url); await until(d, () => !!(globalThis.G && G.ready), 0, 40000, 'opened the page'); };
const met = (d, sec) => until(d, () => { const t = G.game.two; return !!(t && t.s && t.s.n > 5); }, 0, sec * 1000, 'met anybody'), boards = d => d.run(() => G.lobby.line.ex.boards.map(b => (b.up ? (b.rtt === null ? 'up' : Math.round(b.rtt)) : 'down')));
const pick = async d => { for (let i = 0; !(await d.run(() => { const t = G.game.two; return !!t && t.there(t.me); })); i++) { if (i > 40) throw new Error(d.name + ' cannot pick up'); await press(d, 'Space'); await sleep(200); } }, both = d => until(d, () => { const t = G.game.two; return !!t && t.there(0) && t.there(1); }, 0, 60000, 'heard the other one pick up');
const story = async d => { for (let i = 0; !(await d.run(() => G.game.d.def.id === '1.1' && G.game.d.world.tick > 60)); i++) { if (i > 90) throw new Error(d.name + ' never got to the first scene'); await press(d, 'Space'); await sleep(350); } };
/* Every hundredth tick, the stage in one number; and how long it ever stood still. */
const watch = d => d.run(() => { const g = G.game, play = Object.getPrototypeOf(g).play, w = globalThis.WATCH = { sums: {}, at: performance.now(), n: g.two.s.n, last: g.two.s.n, since: performance.now(), worst: 0, stops: 0, boards: G.lobby.line.ex.boards.map(b => b.since) }; g.play = function (...l) { const r = play.apply(this, l), n = this.two && this.two.s ? this.two.s.n : 0; if (n % 100 === 0) w.sums[n] = this.two.sum(); return r; }; w.timer = setInterval(() => { const t = performance.now(), n = g.two && g.two.s ? g.two.s.n : -1; if (n !== w.last) { if (t - w.since > 200) w.stops++; w.last = n; w.since = t; } else w.worst = Math.max(w.worst, t - w.since); }, 20); return 1; });
const seen = d => d.run(() => { const g = G.game, w = globalThis.WATCH, t = performance.now(), l = G.lobby.line; clearInterval(w.timer); delete g.play; return { speed: Math.round((g.two.s.n - w.n) / (t - w.at) * 1000), worst: Math.round(w.worst), stops: w.stops, dropped: l.ex.boards.filter((b, i) => w.boards[i] && b.since !== w.boards[i]).length, delay: g.two.s.delay, torn: g.two.torn.length, scene: g.d.def.id, direct: l.direct.good, sums: w.sums, line: l.state }; });
const fool = async (l, sec) => { const till = Date.now() + sec * 1000, keys = ['KeyD', 'KeyA', 'KeyD', 'KeyA', 'KeyW', 'Space']; for (let i = 0; Date.now() < till; i++) await Promise.all(l.map(async (d, j) => { await press(d, keys[(i * 5 + j * 3 + (i >> 2)) % keys.length], 120 + (i * 37 + j * 61) % 260); await sleep(60); })); };
/* Which way it goes, if it goes directly: only what kind of way, and nobody's address. */
const road = d => d.run(async () => { const pc = G.lobby.line.direct.pc; if (!G.lobby.line.direct.open || !pc) return ''; const l = []; (await pc.getStats()).forEach(x => l.push(x)); const p = l.find(x => x.type === 'candidate-pair' && x.state === 'succeeded' && (x.nominated || x.selected)); return p ? [p.localCandidateId, p.remoteCandidateId].map(i => (l.find(x => x.id === i) || {}).candidateType).join(' to ') : '?'; }).catch(() => '?');
/* What there is to touch, and whether all of it is on the screen. */
const fingers = d => d.run(() => { const l = [...document.querySelectorAll('#touch button')].filter(b => b.offsetParent).map(b => b.getBoundingClientRect()), w = innerWidth, h = innerHeight; return l.length ? { screen: w + 'x' + h, buttons: l.length, smallest: Math.round(Math.min(...l.map(r => Math.min(r.width, r.height)))), outside: l.filter(r => r.left < 0 || r.top < 0 || r.right > w || r.bottom > h).length, scrolls: document.documentElement.scrollHeight > h + 1 } : ''; });
const same = (a, b) => { const l = Object.keys(a).filter(n => n in b); return { compared: l.length, different: l.filter(n => a[n] !== b[n]).length }; }, sec = ms => (ms / 1000).toFixed(1) + ' s';

/* Two browsers on this machine, from the first page to the first scene. */
const pair = async (title, A, B, secs, direct) => {
  const r = {}; let good = false, t = 0; try {
    await open(A, PAGE); await click(A, 'on another device'); await click(A, 'Get a number'); t = Date.now(); const link = await until(A, () => { const f = document.querySelector('#panel .line input'), l = G.lobby.line; return f && l && l.state === 'waiting' ? f.value : ''; }, 0, 25000, 'got a line'); r.number = 'after ' + sec(Date.now() - t);
    await open(B, PAGE + new URL(link).hash); await click(B, 'Answer it'); t = Date.now(); await Promise.all([met(A, 45), met(B, 45)]); r.met = 'after ' + sec(Date.now() - t); await pick(A); await pick(B); await Promise.all([both(A), both(B)]); t = Date.now();
    if (direct) { let ok = false; while (!(ok = await A.run(() => G.lobby.line.direct.open)) && Date.now() - t < 20000) await sleep(100); r.direct = ok ? 'after ' + sec(Date.now() - t) : 'NOT in 20 s'; }
    await story(A); await until(B, () => G.game.d.def.id === '1.1', 0, 20000, 'got to the first scene'); await Promise.all([watch(A), watch(B)]); await fool([A, B], secs); const [a, b] = await Promise.all([seen(A), seen(B)]), s = same(a.sums, b.sums);
    Object.assign(r, { ticksPerSecond: a.speed + ' and ' + b.speed, played: secs + ' s', stoodStill: `${a.stops} and ${b.stops} times, at most ${Math.max(a.worst, b.worst)} ms`, keysCountAfter: Math.round(a.delay / 60 * 1000) + ' ms', stagesCompared: s.compared, different: s.different + a.torn + b.torn, boardsThatLetGo: a.dropped + b.dropped, road: await road(B), thereAndBack: await boards(A), toTouch: await fingers(A), errors: [...await A.oops(), ...await B.oops()].slice(0, 2).join(' | ') }); good = s.compared > 3 && !r.different && a.speed > 50 && b.speed > 50 && !r.errors;
  } catch (e) { r.why = e.message.slice(0, 500); } say(title, good, Object.assign({ who: A.name + ' and ' + B.name }, r)); return good;
};
/* The whole evening, much faster than people do, with the hands of telephone.js and the keys of an evening recorded here. At both ends it must be the evening that one device has, to the last digit. */
const whole = async (title, A, B, secs) => {
  const r = {}; let good = false; try {
    const S = require('../tests/same'), src = fs.readFileSync(path.join(__dirname, 'telephone.js'), 'utf8'), from = src.indexOf('function hands('), hands = new Function('a', 'return (' + src.slice(from, src.indexOf('\n}\n', from) + 2) + ')(a)'), tape = S.record(null, null, true), n = tape.keys.length / 2, G = S.all(), sums = []; load('net/stream', 'net/two'); let want = null, last = -1, since, e;
    S.replay(G, tape, { after(d, i) { if (i % 100 === 0) sums.push(G.Two.prototype.sum.call({ game: { d } })); if (i === n - 1) want = S.look(d); } });
    const ready = async (d, url) => { await open(d, PAGE); await d.run(() => { localStorage.clear(); sessionStorage.clear(); return 1; }); await d.go('about:blank'); await open(d, url); await d.run(hands, [tape.keys, String(S.look), sums, tape.scenes[1][1]]); };
    await ready(A, PAGE); await click(A, 'on another device'); await click(A, 'Get a number'); const link = await until(A, () => { const f = document.querySelector('#panel .line input'), l = G.lobby.line; return f && l && l.state === 'waiting' ? f.value : ''; }, 0, 25000, 'got a line'); await ready(B, PAGE + new URL(link).hash); await click(B, 'Answer it'); const t0 = since = Date.now();
    for (;;) { e = await Promise.all([A, B].map(d => d.run(() => Object.assign({ at: G.game.d.def.id, news: document.getElementById('news').textContent }, EVENING)))); if (e.every(q => q.over) || e.some(q => q.bad !== null) || Date.now() - t0 > secs * 1000) break; if (e[0].n + e[1].n !== last) { last = e[0].n + e[1].n; since = Date.now(); } if (Date.now() - since > 20000) break; await sleep(500); }
    const bad = e.map(q => q.bad).filter(v => v !== null); Object.assign(r, { played: `${e[0].n} and ${e[1].n} of ${n} ticks in ${sec(Date.now() - t0)}`, scenes: e[0].seen.length + ' of ' + tape.scenes.length, wentDirectly: Math.round(100 * e[0].direct / Math.max(1, e[0].runs)) + ' % of the time', different: bad.length ? 'FROM TICK ' + Math.min(...bad) + ' or a little before' : e.some(q => q.over && q.last !== want) ? 'AT THE END' : 0, torn: e[0].torn + e[1].torn, at: e.map(q => q.at + (q.news ? ' "' + q.news + '"' : '')).join(' and '), errors: [...await A.oops(), ...await B.oops()].slice(0, 2).join(' | ') }); good = !r.different && !r.torn && !r.errors && e.every(q => q.over);
  } catch (e) { r.why = e.message.slice(0, 500); } say(title, good, Object.assign({ who: A.name + ' and ' + B.name }, r));
};
/* The two servers that tell a device its own address. The address itself is nobody's business. */
const mirrors = async d => { await open(d, PAGE); return d.run(async () => { const out = {}; for (const urls of G.STUN) out[urls] = await new Promise(done => { const t = performance.now(), pc = new RTCPeerConnection({ iceServers: [{ urls }] }), end = x => { pc.close(); done(x); }; pc.createDataChannel('x'); pc.onicecandidate = e => { if (e.candidate && e.candidate.type === 'srflx') end(Math.round(performance.now() - t) + ' ms'); }; pc.createOffer().then(o => pc.setLocalDescription(o)); setTimeout(() => end('no answer'), 7000); }); return out; }); };

/* One end of a call between two machines. The number is not a secret, and is only good for this once. */
const end = async (host, key) => {
  const h = crypto.createHash('sha256').update('call me a taxi ' + key).digest(), abc = 'abcdefghijkmnpqrstuvwxyz23456789', number = String(2 + h[0] % 8) + [...h.subarray(1, 7)].map(x => x % 10).join(''), word = [...h.subarray(7, 23)].map(x => abc[x & 31]).join(''), d = await chrome(), r = {}; let good = false, t;
  try {
    if (host) { await open(d, PAGE); await d.run(o => { G.lobby.call(o.number, true, '', o.word); return 1; }, { number, word }); } else { await open(d, PAGE + '#ring=' + number + '-' + word); await click(d, 'Answer it'); } t = Date.now(); await met(d, 240); r.met = 'after ' + sec(Date.now() - t); await pick(d); await both(d); t = Date.now(); let ok = false; while (!(ok = await d.run(() => G.lobby.line.direct.open)) && Date.now() - t < 12000) await sleep(100); r.direct = ok ? 'after ' + sec(Date.now() - t) : 'not in 12 s';
    await (host ? story(d) : until(d, () => G.game.d.def.id === '1.1', 0, 60000, 'got to the first scene')); await watch(d); await fool([d], PLAY); const a = await seen(d), l = Object.entries(a.sums); Object.assign(r, { ticksPerSecond: a.speed, played: PLAY + ' s', stoodStill: `${a.stops} times, at most ${a.worst} ms`, keysCountAfter: Math.round(a.delay / 60 * 1000) + ' ms', torn: a.torn, wentDirectly: a.direct, road: await road(d), boardsThatLetGo: a.dropped, thereAndBack: await boards(d), stage: l.filter(x => x[0] % 500 === 0).slice(0, 5).map(x => x.join('=')).join(' ') });
    /* The guest reloads the page in the middle of it, and later hangs up. */
    if (!host) { await sleep(4000); t = Date.now(); await d.again(); await until(d, () => !!(globalThis.G && G.ready && G.game.two && G.game.two.s && G.game.two.s.n > 5 && G.game.d.index > 0), 0, 60000, 'came back'); r.backAfterReload = 'after ' + sec(Date.now() - t); await sleep(6000); await d.run(() => { G.lobby.hangUp(); return 1; }); await sleep(1500); } else { await until(d, () => document.body.innerText.includes('has hung up'), 0, 90000, 'heard them hang up'); r.heardThemHangUp = true; }
    good = !a.torn && a.speed > 50 && !(await d.oops()).length;
  } catch (e) { r.why = e.message.slice(0, 500); } say(host ? 'two machines, this one has the number' : 'two machines, this one rings it', good, Object.assign({ who: d.name, errors: (await d.oops()).slice(0, 2).join(' | ') }, r)); await d.close();
};

const TITLE = process.env.TITLE || 'Safari and Chrome on a Mac', late = setTimeout(() => { say('the check itself', false, { why: 'it took longer than nine minutes' }); process.exit(0); }, 540000); late.unref();
(async () => {
  const [what, key] = process.argv.slice(2);
  if (what === 'each') for (const url of BOARDS) {
    const p = await paper(url), k = []; for (let i = 0; i < 3; i++) { k.push(await knock(url)); await sleep(1500); } const each = f => k.map(f).join(', '), good = k.filter(x => !x.why && x.back > 57).length;
    say(short(url) + ' by hand', good === 3, Object.assign(p, { good: good + ' of 3', lineOpen: each(x => (x.opened === null ? 'never' : x.opened + ' ms')), letIn: each(x => (x.letIn === null ? 'never' : x.letIn + ' ms')), notesBack: each(x => x.back + ' of ' + x.sent), took: each(x => (x.took === null ? '-' : x.took + ' ms (at worst ' + x.worst + ')')), why: [...new Set(k.map(x => x.why).filter(Boolean))].join(' | ') }));
    const o = { EXCHANGES: [url], NODIRECT: true }, A = await chrome(o), B = await chrome(o); await pair(short(url) + ' alone, two browsers', A, B, PLAY); await A.close(); await B.close();
  } else if (what === 'all') {
    const o = process.env.BOARDS ? { EXCHANGES: BOARDS } : null, A = await chrome(o), B = await chrome(o); try { const m = await mirrors(A); say('the servers that tell a device its address', Object.values(m).some(v => /ms/.test(v)), m); } catch (e) { say('the servers that tell a device its address', false, { why: e.message }); } await pair('all boards, as the players have them', A, B, PLAY, true); await A.close(); await B.close();
  } else if (what === 'host' || what === 'guest') await end(what === 'host', key || 'nobody'); else if (what === 'safari' || what === 'evening') {
    let A = null, B = null; try { A = await (process.env.DRIVER === 'chrome' ? chrome() : driven()); B = await chrome(); } catch (e) { say(TITLE, false, { why: e.message }); } if (A && B) await (what === 'safari' ? pair(TITLE, A, B, PLAY, true) : whole(TITLE + ', the whole evening', A, B, +process.env.WHOLE || 330)); for (const d of [A, B]) if (d) await d.close();
  } else { console.log('each, all, host KEY, guest KEY, safari or evening'); process.exit(1); } process.exit(0);
})().catch(e => { say('the check itself', false, { why: String(e.stack || e).slice(0, 600) }); process.exit(process.env.GITHUB_ACTIONS ? 0 : 1); });
