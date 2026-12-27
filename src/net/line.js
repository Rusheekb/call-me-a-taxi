/* line.js: a telephone number, and the line between the two who know it.
   The number is short enough to be said aloud, so it is not much of a secret: it only brings the two of them to the same place.
   There each of them makes a fresh key, and from then on nobody else who looks at that board can read a word of it.
   There are eight million numbers, and a good computer can try them all: then somebody knows which number an address belongs to, and could answer in the place of one of them.
   So the link, which nobody has to say aloud, has a longer word in it as well; and whoever has that listens to nobody who has not.
   Then they try to reach each other directly (WebRTC). Where that is not allowed they go on through the exchange, which is slower. */
(function (G) {
  'use strict';
  const V = 1;                                       // the way we talk. Whoever has another number here talks in another way
  const LATE = 3 * 3600e3;                           // nobody lets it ring for longer than this. It is a page that somebody has forgotten
  G.STUN = G.STUN || ['stun:stun.l.google.com:19302', 'stun:stun.cloudflare.com:3478'];
  const S = globalThis.crypto && crypto.subtle, enc = new TextEncoder(), dec = new TextDecoder(), now = () => performance.now(), LONG = 16000;
  const b64 = b => btoa(String.fromCharCode(...new Uint8Array(b))), un64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0)), hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
  const text = (v, most) => typeof v === 'string' && v.length > 0 && v.length <= most, whole = v => (Number.isInteger(v) && v >= 0 && v < 1e12 ? v : 0);

  /* ---- numbers ---- */
  /* Seven figures, and never a nought or a one in front: there are eight million of them. */
  const number = () => { const r = crypto.getRandomValues(new Uint32Array(7)); return [...r].map((x, i) => (i ? x % 10 : 2 + x % 8)).join(''); };
  const spell = n => n.slice(0, 3) + '\u00a0' + n.slice(3);
  /* What somebody has typed, or pasted: a number however it is spaced, or the whole link. word: what else there is in the link. */
  const read = s => { const link = /ring=(\d{7})\b/.exec(s), n = link ? link[1] : String(s).replace(/[\s().–-]/g, ''); return /^[2-9]\d{6}$/.test(n) ? n : null; }, word = s => (/(?:ring=\d{7}-|^)([a-z2-9]{16})(?![\w-])/.exec(s) || [])[1] || '';

  /* ---- keys ---- */
  const lock = bits => S.importKey('raw', bits, 'AES-GCM', false, ['encrypt', 'decrypt']), digest = async s => b64(await S.digest('SHA-256', enc.encode(s)));
  const out = (root, salt, what, n) => S.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt: enc.encode(salt), info: enc.encode(what) }, root, n);
  /* From the number: where to meet, and the key to that door; and another key, if there is a word. It takes a tenth of a second, so that trying all of them at least takes a while. */
  async function place(n, word) {
    const base = await S.importKey('raw', enc.encode(n), 'PBKDF2', false, ['deriveBits']), root = await S.importKey('raw', await S.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode('two telephones, one line'), iterations: 200000 }, base, 256), 'HKDF', false, ['deriveBits']);
    return { at: hex(await out(root, 'number', 'where', 128)), key: await lock(await out(root, 'number', 'door', 256)), own: word ? await lock(await out(root, 'number', 'door ' + word, 256)) : null };
  }
  /* A sealed note: who it is from and which key it needs, and then nothing that anybody else can read. */
  async function seal(key, from, x) { const iv = crypto.getRandomValues(new Uint8Array(12)), head = Uint8Array.of(from); return G.Exchange.join(head, iv, new Uint8Array(await S.encrypt({ name: 'AES-GCM', iv, additionalData: head }, key, enc.encode(JSON.stringify(x))))); }
  async function open(key, b) { return JSON.parse(dec.decode(await S.decrypt({ name: 'AES-GCM', iv: b.subarray(1, 13), additionalData: b.subarray(0, 1) }, key, b.subarray(13)))); }

  /* ---- the direct way ----
     The host offers and the guest answers. If it comes to nothing it is tried again, less and less often; meanwhile they are talking anyway.
     Each of them tells the other one where they are, so to speak: the address of their device. So neither of them says a word about it before both have picked up; and if somebody else has sat down, not before it has begun again with them. */
  class Direct {
    constructor(line) { this.line = line; this.gen = 0; this.tries = 0; this.next = 0; this.drop(); }
    drop() { const pc = this.pc; this.pc = this.ch = null; this.open = this.answered = false; this.heard = 0; this.told = 0; this.more = false; this.ways = new Set(); if (pc) try { pc.close(); } catch (e) { /* it was closed */ } }
    fail() { this.drop(); this.next = now() + ([1500, 6000, 20000][this.tries++] || 60000); }
    make(gen) {
      this.drop(); this.gen = gen; this.since = now(); const pc = this.pc = new RTCPeerConnection({ iceServers: G.STUN.map(urls => ({ urls })) }), ch = this.ch = pc.createDataChannel('line', { negotiated: true, id: 0, ordered: false, maxRetransmits: 0 }), ours = f => e => { if (this.pc === pc) f(e); };
      ch.onopen = ours(() => { this.open = true; this.heard = now(); this.tries = 0; this.line.look(); }); ch.onclose = ours(() => { const p = this.line.peer; if (p && now() - this.heard < 3000) p.left = true; this.fail(); });          // so sudden, and so tidy: they have closed the page, or are reloading it
      pc.onconnectionstatechange = ours(() => { if (/failed|closed/.test(pc.connectionState)) this.fail(); }); pc.onicecandidate = ours(() => { this.more = true; });
      ch.onmessage = ours(e => { if (typeof e.data !== 'string' || e.data.length > LONG) return; let x; try { x = JSON.parse(e.data); } catch (q) { return; } if (Array.isArray(x)) { this.heard = now(); this.line.took(x, null); } }); return pc;
    }
    get may() { const { o, host, peer } = this.line; return !(o && o.both) || (!host || !!peer && peer.begun) && o.both(); }
    async offer() { const pc = this.make(this.gen + 1); await pc.setLocalDescription(await pc.createOffer()); this.tell(); }
    /* All the ways to this device that have been found so far. It is said again until they are through, with whatever has been found since. */
    tell() { const d = this.pc && this.pc.localDescription; if (d) { this.told = now(); this.more = false; this.line.tell('sdp', this.gen, d.sdp); } }
    async sdpFrom(gen, sdp) {
      if (!whole(gen) || !text(sdp, 12000) || this.open) return;
      if (!this.line.host && gen > this.gen) { if (!this.may || this.pc && now() - this.since < 400) return; const pc = this.make(gen); await pc.setRemoteDescription({ type: 'offer', sdp }); await pc.setLocalDescription(await pc.createAnswer()); if (this.pc === pc) this.tell(); return; }
      const pc = this.pc; if (gen !== this.gen || !pc) return; if (this.line.host && !this.answered) { this.answered = true; await pc.setRemoteDescription({ type: 'answer', sdp }); return; }          // two of them may come at once, and only one is wanted
      if (pc.remoteDescription) for (const l of sdp.split(/\r?\n/)) if (l.startsWith('a=candidate:') && !this.ways.has(l) && this.ways.size < 40) { this.ways.add(l); try { await pc.addIceCandidate({ candidate: l.slice(2), sdpMid: '0', sdpMLineIndex: 0 }); } catch (e) { /* not that way, then */ } }
    }
    put(x) { if (this.open && this.ch.readyState === 'open' && this.ch.bufferedAmount < LONG) try { this.ch.send(JSON.stringify(x)); } catch (e) { /* the exchange, then */ } }
    get good() { return this.open && now() - this.heard < 1200; }
    beat() {
      if (typeof RTCPeerConnection !== 'function' || G.NODIRECT) return; const t = now();
      if (this.open) { if (t - this.heard > 6000) this.fail(); return; }
      if (this.pc) { if (t - this.since > 16000) this.fail(); else if (t - this.told > (this.more ? 200 : 2000)) this.tell(); return; }
      if (this.line.host && t > this.next && this.may) this.offer().catch(() => this.fail());
    }
  }

  /* ---- the line ---- */
  class Line {
    /* number, word, host, rules: which copy of the rules this page has, if it knows; pass: what the two of them agreed on before one of them reloaded the page.
       last(): the last beginning this device has seen. start({ after, known, rtt }): for the host, when both are there; known: it is the one who was here before. met(same): for the guest, when somebody has answered; same: it is the host who was there before. hear(what, x): something about the evening.
       For the host, on(): is there a play going on, or was there one when the page was reloaded? Then a seat is kept in it. out(): is whoever has the other seat looking at something else? both(): have both of them picked up? news(state): boards, nobody (no exchange to be had), waiting, ringing, taken, copy, up, quiet, bye, late, moved. keep(): there is something new to remember. */
    constructor(o) {
      this.o = o; this.number = o.number; this.word = o.word || ''; this.host = !!o.host; this.me = G.token(12); this.pass = o.pass || (o.host ? G.token(24) : ''); this.old = ''; this.oldTill = 0; this.left = this.host && o.pass && o.last && o.last() > 0 ? now() : -Infinity; this.state = ''; this.no = ''; this.noAt = 0; this.peer = null; this.callers = new Map(); this.met = []; this.asks = new Map(); this.shy = 0; this.deaf = this.lame = -9999; this.awake = now(); this.here = -Infinity; this.over = false; this.busy = false; this.ex = null;
      this.n = Math.floor(Math.random() * 1e6); this.slot = new Map(); this.sent = -99; this.rang = -9999; this.hope = Date.now(); this.direct = new Direct(this); this.look();
      this.ready = this.begin().catch(e => { this.state = 'nobody'; o.news('nobody', e); });
    }
    get from() { return this.host ? 0 : 1; }
    get on() { return !!this.o.on && this.o.on(); }
    async begin() {
      const p = await place(this.number, this.word); this.pair = await S.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, false, ['deriveBits']); this.pub = b64(await S.exportKey('raw', this.pair.publicKey)); if (this.over) return;
      this.at = p.at; this.doors = this.host ? [p.own, p.key].filter(Boolean) : [p.own || p.key]; const [a, b] = this.host ? ['/a', '/b'] : ['/b', '/a'];
      this.ex = new G.Exchange({ speakAt: p.at + a, hearAt: p.at + b, hear: (x, board) => { this.note(x, board).catch(() => { /* not for us, or not from them */ }); }, news: () => this.look() }); this.timer = setInterval(() => this.beat(), 200); this.look();
    }
    look() {
      if (this.over) return; const p = this.peer, quiet = p && now() - p.heard > 5000; if (this.no && now() - this.noAt > 12000 + this.slow) this.no = '';
      const s = p && p.up && !(quiet && this.no) ? (quiet ? 'quiet' : 'up') : !this.ex || !this.ex.up.length ? (this.ex && this.ex.dead ? 'nobody' : 'boards') : this.no || (this.host ? 'waiting' : 'ringing'); if (s !== this.state) { this.state = s; this.o.news(s); }
    }

    /* ---- at the door ---- */
    async note(b, board) {
      if (b.length < 30 || b.length > LONG || this.over || (b[0] & 1) === this.from) return;
      if (!(b[0] & 2)) { for (const door of this.doors) { let m; try { m = await open(door, b); } catch (e) { continue; } if (m && typeof m === 'object') await (this.host ? this.knock(m, door) : this.answered(m)); return; } return; }
      for (const p of [this.peer, ...this.callers.values()]) {
        if (!p || !p.key) continue; let x; try { x = await open(p.key, b); } catch (e) { continue; } if (this.over || !Array.isArray(x) || p !== this.peer && this.callers.get(p.id) !== p) return;
        const n = x.shift(); if (!whole(n) || n <= p.top - 400 || p.had.has(n)) return; p.had.add(n); p.top = Math.max(p.top, n); for (const k of p.had) if (k <= p.top - 400) p.had.delete(k); else break;
        if (p !== this.peer) { if (!this.free(p)) { this.callers.delete(p.id); return; } this.take(p); } this.took(x, board); return;          // it may have begun with the other one while this one was on the way to the seat
      }
    }
    async atDoor(door, x) { const b = await seal(door, this.from, x); if (!this.over) this.ex.put(b); }
    /* The guest rings, and goes on ringing. In every ring there is something that nobody has said before (k), and it has to be in the answer, and is good for one answer only: anybody who watches the boards could play an old one back to us. */
    async ring() {
      const e = this.o.last ? this.o.last() : 0, k = G.token(8), t = now(); for (const [x, at] of this.asks) if (t - at > 20000) this.asks.delete(x); this.asks.set(k, t);
      await this.atDoor(this.doors[0], { v: V, rules: this.o.rules, me: this.me, pub: this.pub, k, e, out: G.unseen() ? 1 : 0, proof: this.pass ? await digest(this.pass + this.pub) : '' });
    }
    /* May this caller sit down, although there is somebody in the seat, or was a moment ago? In the middle of a play it belongs to whoever is playing: they can come back to it at any time (known: 1), and anybody else must wait until there has been nobody for a good while. It is the same if it was this page that has been away (left). Only if they have closed theirs (p.left), it is less for somebody who has the link as well (own): it will be another device of theirs.
       As long as nothing has begun, whoever has come by the link goes before anybody who has only the number; whoever was in the play before the other one came, for a minute or two (2), before anybody who has no more than they have; and whoever is looking before somebody who is not.
       But a page that nobody is looking at takes nobody's seat. It may have been forgotten, on another device, and its owner is the one who is sitting there. */
    free({ known, own, out }) {
      this.listen(); const p = this.peer, on = this.on, last = p ? p.heard : this.left, ago = now() - (last > -Infinity ? Math.max(last, this.here) : last); if (ago > (on && !(own && p && p.left) ? 45000 : 8000)) return true;
      if (known === 1) return !out || ago > 3000; if (on || out) return false;
      const link = !!p && p.own; return own && !link || known === 2 && own === link || !!p && !!this.o.out && this.o.out();
    }
    /* Nobody is late as long as we could not have heard them: this page has been asleep, or has had no board. */
    listen() { const t = now(); if (t - this.awake > 20000 || !this.direct.good && !this.ex.up.length) this.here = t; this.awake = t; }
    /* The host hears it.
       A caller is only a caller until they have said something with the new key. Anybody who watches the boards can play an old ring back to us, as often as they like:
       then there is one more name in the book, and it never says anything, because what it said last time was said with another key. */
    async knock(m, door) {
      if (!text(m.me, 40) || !text(m.pub, 120) || !text(m.k, 40)) return; const id = m.me + m.pub, p = this.peer, t = now(), q = p && p.id === id ? p : this.callers.get(id);
      if (q) { if (q.key && t - q.told > 150) { q.told = t; q.k = m.k; await this.pickUp(q); } return; } if (t < this.shy) return;
      if (m.v !== V || m.rules && this.o.rules && m.rules !== this.o.rules) { if (!(p && p.up && t - p.heard < 5000)) { this.no = 'copy'; this.noAt = t; this.look(); } await this.atDoor(door, { v: V, you: m.me, k: m.k, no: 'copy' }); return; }
      this.met = this.met.filter(x => t - x < 1000); if (this.met.length > 20) return; this.met.push(t); this.callers.set(id, {}); if (this.callers.size > 24) this.callers.delete(this.callers.keys().next().value);
      const known = !m.proof ? 0 : m.proof === await digest(this.pass + m.pub) ? 1 : this.old && t < this.oldTill && m.proof === await digest(this.old + m.pub) ? 2 : 0, own = this.doors.length > 1 && door === this.doors[0]; if (!this.free({ known, own, out: !!m.out })) { this.callers.delete(id); await this.atDoor(door, { v: V, you: m.me, k: m.k, no: 'taken' }); return; }
      const n = await this.meet(m.me, m.pub, G.token(16)).catch(() => null); if (!this.callers.has(id)) return; if (!n) { this.callers.delete(id); return; }
      n.k = m.k; n.after = whole(m.e); n.known = known; n.own = own; n.out = !!m.out; n.door = door; n.told = now(); this.callers.set(id, n); await this.pickUp(n);
    }
    /* It really is somebody. If it is the same person in another window, the first window is told, or the two would go on taking the line from each other.
       If it is somebody new, in the middle of a play, then whoever was in it may still come back for a minute or two (2). */
    take(q) {
      const p = this.peer; if (p && p.up && q.known) this.sealed(p, null, 'moved'); if (q.known !== 1) { if (this.on) { this.old = this.pass; this.oldTill = now() + 120000; } else if (q.known) this.old = ''; this.pass = G.token(24); }
      this.callers.clear(); this.peer = q; q.up = true; q.heard = now(); this.no = ''; this.direct.drop(); this.direct.next = this.direct.tries = 0; if (this.o.keep) this.o.keep(); this.beat();
    }
    async pickUp(p) { return this.atDoor(p.door, { v: V, rules: this.o.rules, you: p.me, k: p.k, me: this.me, pub: this.pub, salt: p.salt, proof: await digest(this.pass + p.pub + this.pub + p.salt + p.k) }); }
    /* In the middle of a call the guest listens at once only to the host who was there before. To anybody else who has the number, only when there has been nobody for a good while. (At the door that the link leads to, there is nobody else.) */
    async answered(m) {
      if (m.you !== this.me || !(now() - this.asks.get(m.k) < 20000)) return; if (m.no) { this.no = m.no === 'taken' ? 'taken' : 'copy'; this.noAt = now(); this.look(); return; }
      const p = this.peer; if (!text(m.me, 40) || !text(m.pub, 120) || !text(m.salt, 40) || p && (p.id === m.me + m.pub && p.salt === m.salt || p.up && now() - p.heard < 2500)) return;
      const same = m.proof === await digest(this.pass + this.pub + m.pub + m.salt + m.k); if (!same && !this.word && p && p.up && now() - p.heard < 15000) return;          // while we look at this one, the right one may be answering too, and must not find us busy
      if (this.busy || this.peer !== p) return; this.busy = true; this.asks.clear(); try { this.peer = await this.meet(m.me, m.pub, m.salt); if (this.o.met) this.o.met(same); this.no = ''; this.direct.drop(); this.direct.gen = 0; this.beat(); } finally { this.busy = false; }
    }
    /* Out of my key and theirs, and a pinch of salt that the host has just thought of, a key that only the two of us have, and only this once. */
    async meet(me, pub, salt) {
      const theirs = await S.importKey('raw', un64(pub), { name: 'ECDH', namedCurve: 'P-256' }, false, []), root = await S.importKey('raw', await S.deriveBits({ name: 'ECDH', public: theirs }, this.pair.privateKey, 256), 'HKDF', false, ['deriveBits']);
      return { id: me + pub, me, pub, salt, key: await lock(await out(root, salt, this.at + (this.host ? this.pub + pub : pub + this.pub), 256)), up: false, begun: false, heard: now(), pinged: -9999, rtt: null, had: new Set(), top: 0 };
    }

    /* ---- on the line ---- */
    /* By some of the boards, or by all of them. */
    async sealed(p, boards, ...x) { try { const b = await seal(p.key, this.from | 2, [++this.n, ...x]); if (!this.over) for (const at of boards || this.ex.boards) at.put(b); } catch (e) { /* the next one, then */ } }
    tell(...x) { return this.peer ? this.sealed(this.peer, null, ...x) : Promise.resolve(); }
    took(x, board) {
      const p = this.peer; if (!p || this.over) return; p.heard = now(); this.hope = Date.now(); p.left = false; if (!p.up || this.state !== 'up') { p.up = true; this.look(); }
      const [what, a, b] = x;
      if (what === 'ping') {
        const q = board || this.direct, t = now(); if (typeof a === 'number' && !(t - q.answeredAt < 100)) { q.answeredAt = t; if (board) this.sealed(p, [board], 'pong', a); else this.direct.put(['pong', a]); }          // after a minute's sleep there are a hundred of them, all at once
        if (!this.host && text(b, 40) && b !== this.pass) { this.pass = b; if (this.o.keep) this.o.keep(); }
      } else if (what === 'pong') { const ms = now() - a; if (ms >= 0 && ms < 20000) { if (board) { board.rtt = board.rtt === null ? ms : board.rtt * 0.6 + ms * 0.4; board.at = now(); } p.rtt = ms; if (this.host && !p.begun) { p.begun = true; this.o.start({ after: p.after, known: p.known === 1, rtt: ms }); } } }
      else if (what === 'sdp') this.direct.sdpFrom(a, b).catch(() => this.direct.fail());
      else if (what === 'two') { if (board && b & 1) this.deaf = now(); if (b & 2) this.lame = now(); if (Array.isArray(a)) for (const y of a.slice(0, 4)) if (Array.isArray(y)) this.o.hear(y[0], y[1]); }
      else if (what === 'bye') this.gone(); else if (what === 'moved' && !this.host) { this.shut(); this.state = 'moved'; this.o.news('moved'); }
    }
    /* Something about the evening. Whatever is said here is said again, so the newest of each kind is enough, and the exchange need not hear every frame of it.
       If they say so, although we hear them directly, then they do not hear us that way (1). And if they do not hear us at all (2), then not by the boards that we think best. */
    send(what, x) { if (this.direct.open) this.direct.put(['two', [[what, x]]]); if (this.direct.good && now() - this.deaf > 1500 || !this.peer) return; this.slot.set(what, x); this.flush(); }
    flush() {
      const t = now(), p = this.peer, still = p ? t - p.heard : 0; if (!this.slot.size || this.later || still > 5000 && t - this.sent < this.slow) return;
      const best = this.ex.best.slice(0, 2), to = best.length && still < 1500 && t - this.lame > 3000 ? best : this.ex.up, left = b => (b.pace || 64) - (t - (b.sent || -Infinity)), first = Math.min(...to.map(left));
      if (first > 1 && first < Infinity && !G.unseen()) { this.later = setTimeout(() => { this.later = 0; this.flush(); }, first); return; }
      const l = [...this.slot], due = to.filter(b => left(b) < 5 || G.unseen()); this.slot.clear(); this.sent = t; for (const b of due) b.sent = t; if (p) this.sealed(p, due, 'two', l, (this.direct.good ? 0 : 1) | (still > 700 ? 2 : 0));
    }
    /* How often to say something to somebody who does not answer. The boards belong to other people, and one of the two may have gone to bed. */
    get slow() { const long = Date.now() - this.hope; return long < 120000 ? 1000 : long < 1200000 ? 4000 : 15000; }
    /* Five times a second, whatever happens. */
    beat() {
      if (this.over) return; this.listen(); const t = now(), p = this.peer, lost = !p || !p.up || t - p.heard > 3000, slow = this.slow;
      if (!this.host && Date.now() - this.hope > LATE) { this.gone('late'); return; }
      if (!this.host && lost && t - this.rang > slow) { this.rang = t; this.ring().catch(() => {}); }
      if (p) {
        for (const b of this.ex.up) if (b.rtt !== null && t - b.at > 6000 && !this.direct.good) b.rtt = null;
        if (t - p.pinged > (p.rtt === null || lost ? (slow > 1000 ? slow : 500) : this.direct.good ? 15000 : 2500)) { p.pinged = t; for (const b of this.ex.up) this.sealed(p, [b], 'ping', t, ...(this.host ? [this.pass] : [])); }
        if (this.direct.open && t - (this.tick || 0) > 1000) { this.tick = t; this.direct.put(['ping', t]); } if (p.up && !lost) this.direct.beat();
        if (p.up && lost && t - (this.asked || -9999) > 10 * slow) { this.asked = t; this.ex.wake(); }          // is it them, or is it us?
      }
      this.look();
    }
    /* The page can be seen again. Nobody knows what has become of the line in the meantime. */
    wake() { this.hope = Date.now(); if (this.ex) this.ex.wake(true); this.direct.next = 0; this.direct.tries = 0; this.rang = -9999; if (this.peer) this.peer.pinged = -9999; }
    /* They have hung up, or nothing has been heard of them for hours (late). The host's number is still good, but not for the next few seconds: whoever is here may have had enough, and must have time to say so. The guest has nobody to talk to. */
    gone(why) { this.peer = null; this.callers.clear(); this.direct.drop(); if (this.host) { this.shy = now() + 4000; this.left = -Infinity; this.old = ''; this.pass = G.token(24); this.o.news('bye'); this.state = 'bye'; this.look(); } else { this.shut(); this.state = why || 'bye'; this.o.news(this.state); } }
    shut() { this.over = true; clearInterval(this.timer); clearTimeout(this.later); this.direct.drop(); if (this.ex) this.ex.close(); }
    close() { if (this.over) return; this.direct.put(['bye']); const p = this.tell('bye'), end = () => this.shut(); this.o = Object.assign({}, this.o, { news() {}, hear() {}, start() {} }); p.then(() => setTimeout(end, 200), end); }
  }
  Object.assign(Line, { number, spell, read, word, place, seal, open, Direct, able: () => !!S && typeof WebSocket === 'function' });
  G.Line = Line;
})(globalThis.G = globalThis.G || {});
