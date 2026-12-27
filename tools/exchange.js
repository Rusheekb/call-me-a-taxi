/* exchange.js: a telephone exchange of one's own. As much of an MQTT board as this game needs, over plain web sockets, with nothing to install.
     node tools/exchange.js [port]
   The tests ring each other up through it. A page uses it if it is told so before its own scripts run:
     globalThis.G = { EXCHANGES: ['ws://localhost:9001'] } */
'use strict';
const http = require('http'), crypto = require('crypto');

/* o: slow(ms late), lose(0 to 1), deaf(true: takes calls and never answers), full(true: turns everybody away), key('name:password': turns everybody else away), rude(true: lets everybody in, and throws them out again at once), most(passes on only so many notes a second from each line, and lets the rest fall without a word) */
module.exports = function exchange(port, o) {
  o = o || {}; const lines = new Set(), kept = new Map(), told = { calls: 0, notes: 0, bytes: 0, fell: 0 };          // kept: what somebody has left there for whoever comes later
  const server = http.createServer((q, s) => { s.writeHead(404); s.end(); });
  server.on('upgrade', (q, socket) => {
    const key = q.headers['sec-websocket-key']; if (!key) { socket.destroy(); return; } told.calls++;
    socket.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${crypto.createHash('sha1').update(key + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64')}\r\nSec-WebSocket-Protocol: mqtt\r\n\r\n`);
    const line = { topics: new Set(), socket }; lines.add(line); let raw = Buffer.alloc(0), text = Buffer.alloc(0);
    const send = (data, op) => { if (socket.destroyed || line.dead) return; const n = data.length, head = n < 126 ? Buffer.from([0x80 | (op || 2), n]) : n < 65536 ? Buffer.from([0x82, 126, n >> 8, n & 255]) : Buffer.from([0x82, 127, 0, 0, 0, 0, n >>> 24, n >> 16 & 255, n >> 8 & 255, n & 255]); socket.write(Buffer.concat([head, data])); };
    line.send = send; const end = () => { lines.delete(line); socket.destroy(); }; socket.on('error', end); socket.on('close', end); socket.on('end', end); socket.setNoDelay(true);
    const packet = (type, flags, body) => {
      if (o.deaf || line.dead) return;
      if (type === 1) { const l = []; for (let i = 10, n; i + 2 <= body.length; i += 2 + n) { n = body.readUInt16BE(i); l.push(body.toString('latin1', i + 2, i + 2 + n)); } const no = o.full ? 3 : o.key && l.slice(1).join(':') !== o.key ? 5 : 0; send(Buffer.from([0x20, 2, 0, no])); if (no) end(); }
      else if (type === 8) { const n = body.readUInt16BE(2); const topic = body.toString('latin1', 4, 4 + n); line.topics.add(topic); send(Buffer.from([0x90, 3, body[0], body[1], 0])); if (o.rude) { end(); return; } if (kept.has(topic)) send(kept.get(topic)); }
      else if (type === 12) send(Buffer.from([0xD0, 0])); else if (type === 14) end();
      else if (type === 3) {
        const n = body.readUInt16BE(0), topic = body.toString('latin1', 2, 2 + n); told.notes++; told.bytes += body.length; if (o.see) o.see(topic, body.subarray(2 + n)); if (o.lose && Math.random() < o.lose) return;
        if (o.most) { const t = Date.now(); if (!(t - line.since < 1000)) { line.since = t; line.n = 0; } if (++line.n > o.most) { told.fell++; return; } }
        const size = []; let k = body.length; do { size.push(k & 127 | (k > 127 ? 128 : 0)); k >>= 7; } while (k); const out = Buffer.concat([Buffer.from([0x30]), Buffer.from(size), body]); if (flags & 1) kept.set(topic, out);
        setTimeout(() => { for (const l of lines) if (l.topics.has(topic)) l.send(out); }, (typeof o.slow === 'function' ? o.slow() : o.slow) || 0);
      }
    };
    socket.on('data', d => {
      raw = Buffer.concat([raw, d]);
      for (;;) {
        if (raw.length < 6) return; let n = raw[1] & 127, i = 2; if (n === 126) { if (raw.length < 8) return; n = raw.readUInt16BE(2); i = 4; } else if (n === 127) { if (raw.length < 14) return; n = raw.readUInt32BE(6); i = 10; }
        if (raw.length < i + 4 + n) return; const mask = raw.subarray(i, i + 4), data = Buffer.from(raw.subarray(i + 4, i + 4 + n)), op = raw[0] & 15; for (let k = 0; k < n; k++) data[k] ^= mask[k & 3]; raw = raw.subarray(i + 4 + n);
        if (op === 8) { end(); return; } if (op === 9) { send(data, 10); continue; } if (op > 2) continue; text = Buffer.concat([text, data]);
        for (;;) { let len = 0, k = 1, b = 128; for (let sh = 0; b & 128; sh += 7, k++) { if (k >= text.length || sh > 21) break; b = text[k]; len |= (b & 127) << sh; } if (b & 128 || text.length < k + len) break; packet(text[0] >> 4, text[0] & 15, text.subarray(k, k + len)); text = text.subarray(k + len); }
      }
    });
  });
  return new Promise(done => server.listen(port || 0, o.host, () => done({
    port: server.address().port, url: 'ws://localhost:' + server.address().port, told, o, lines,
    /* everybody is cut off, and may ring again */
    cut() { for (const l of [...lines]) l.socket.destroy(); },
    /* and here nobody is told: the line is simply dead. That is what it is like after a laptop has been asleep */
    hang(which) { for (const l of lines) if (!which || which(l)) l.dead = true; },
    close() { this.cut(); return new Promise(r => server.close(r)); },
  })));
};
if (require.main === module) module.exports(+process.argv[2] || 9001, { host: '0.0.0.0' }).then(x => console.log('The exchange is open, at port ' + x.port + '. Stop it with Ctrl+C.'));
