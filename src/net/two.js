/* two.js: one evening on two devices. Each has the whole theatre to itself, and this keeps the two from ever being different.
   Keys count on both stages at the same tick (that is stream.js). So does everything that is done to the evening from outside:
   the menu, a scene skipped, a word written on a card. It is said down the line, and both of them do it at once.
   One of the two is the host: whoever got the number. The host says how the evening begins, and again after any accident. */
(function (G) {
  'use strict';
  const TICK = 1000 / 60, WHO = ['edie', 'gus'], NAME = ['Edie', 'Gus'];
  const BUSY = 32;                                   // in with the keys: my scenery is not up yet
  const AWAY = 1, WRONG = 2;                         // on every packet: this page is out of sight; our stages differ
  const HINTS = [0, 1, 2.2], LINGER = [0, 18];
  const ONCE = ['go', 'again', 'skip', 'top', 'swap', 'ask', 'bring'], TAKES = ['go', 'top', 'bring'], REST = 30;          // one of these at a time: both of them pressing "skip" at once is one scene, and not two. But GO ON is only pressed once, and must not get lost because somebody has just asked for a hint
  const YEAR = 315360000;                            // in tenths of a second
  const whole = (v, most) => Number.isInteger(v) && v >= 0 && v <= most;

  /* What comes down the line is only somebody's word for it. So here is all that an evening can remember, and what each of those things can be.
     Whatever is not in here did not come from an evening, and is left out. */
  const kind = v => (Array.isArray(v) ? 'list' : v === null ? 'nothing' : typeof v), thing = v => (kind(v) === 'object' ? v : {});
  const one = (...of) => v => (of.includes(v) ? v : undefined), yes = one(true, false), who = one('edie', 'gus'), many = most => v => (whole(v, most) ? v : undefined), times = many(1e6), words = most => v => (typeof v === 'string' ? v.slice(0, most) : undefined);
  const each = (keys, is) => v => { const out = {}; v = thing(v); for (const k of keys) { const x = is(v[k]); if (x !== undefined) out[k] = x; } return out; };
  const MEMO = {
    word: v => one('', ...G.FLYING)(v), special: words(60), notes: v => (kind(v) === 'list' ? [0, 1].map(i => words(60)(v[i]) || '') : undefined),
    regulars: v => (kind(v) === 'list' ? ['hatman', 'landlady', 'mother', 'nine', 'teacher'].filter(k => v.includes(k)).sort((a, b) => v.indexOf(a) - v.indexOf(b)) : undefined),
    front: one('', 'edie', 'gus'), rang: who, looked: one('edie', 'gus', 'both'), half: one('big', 'small', 'fair'), told: yes, held: yes, meter: yes, signed: yes, bows: yes, peel: v => (typeof v === 'number' && v >= 0 && v <= 1 ? v : undefined), ducks: many(7),
    nights: times, towns: times, skipped: times, back: times, rent: each(['china', 'floors', 'caught'], times), tips: each(['quick', 'perfect', 'late'], one(true)), timed: v => each(Object.keys(G.GAGS), one('quick', 'perfect', 'late'))(v),
  };
  /* An evening somebody has kept, or nothing. */
  function evening(v) {
    if (kind(v) !== 'object' || typeof v.scene !== 'string' || G.sceneAt(v.scene) < 1) return null;
    const had = thing(v.memo), memo = {}; for (const k in MEMO) { const x = k in had ? MEMO[k](had[k]) : undefined; if (x !== undefined) memo[k] = x; }
    let stats = null; if (kind(v.stats) === 'object') { stats = {}; const w = new G.World({}).stats; for (const k in w) stats[k] = kind(w[k]) === 'object' ? Object.assign(w[k], each(WHO, times)(v.stats[k])) : times(v.stats[k]) || 0; }
    return { scene: v.scene, names: Object.assign({ edie: '', gus: '' }, each(WHO, words(14))(v.names)), memo, stats };
  }
  /* How it begins. Both of us read it here, and so does the one who wrote it: then there is only one way to read it. */
  function opening(m) {
    if (kind(m) !== 'object' || !whole(m.e, 1e11) || !whole(m.turn, 1)) return null; const l = Array.isArray(m.linger) ? m.linger : [];
    return { e: m.e, turn: m.turn, on: m.on === true, evening: evening(m.evening), far: whole(m.far, G.SCENES.length - 1) ? m.far : 0, hints: HINTS.includes(m.hints) ? m.hints : 1, linger: [0, 1].map(i => (LINGER.includes(l[i]) ? l[i] : 0)), delay: whole(m.delay, 30) ? m.delay : 6 };
  }

  class Two {
    /* game: the page's, or a pretend one. send(what, x): puts it on the line, which may lose it. */
    constructor(game, o) {
      this.game = game; this.send = o.send; this.me = o.host ? 0 : 1; this.now = o.now || (() => performance.now());          // nought is the host
      this.e = 0; this.s = null; this.met = false; this.dealt = null; this.torn = []; this.away = false; this.sent = 0; this.begun = -9999; this.before = !!o.before; this.anew = false;          // before: whoever is sitting here has picked up already, for the one who is there now, on this page or on the one before it
      this.evening = null; this.turn = 0; this.far = 0; this.kept = [0, 0]; this.help = { hints: 1, linger: [0, 0] }; this.parts = [0, 0]; this.clear();
    }
    clear() { this.door = [false, false]; this.hold = [false, false]; this.card = null; this.goes = 0; this.acc = 0; this.dry = 0; this.idle = 0; this.rest = 0; }
    /* Which part is mine, and what the other one is called tonight. */
    get seat() { return this.me ^ this.turn; }
    get them() { return NAME[1 - this.seat]; }

    /* ---- beginning, and beginning again ---- */
    /* The host. What is not said stays as it was. on: straight back to the scene, and not to the telephones. Only then does the evening go down the line with it:
       somebody who has only just rung is not told what two people have written on their cards. after: the last beginning the other one has seen.
       Beginnings are numbered by the clock, so that a page that has been reloaded, and has forgotten everything, does not begin before it began. */
    open(o) {
      o = o || {}; const or = (a, b) => (a === undefined ? b : a), t = Math.floor(Date.now() / 100), on = !!o.on;
      const m = { e: Math.max(this.e + 1, whole(o.after, t + YEAR) ? o.after + 1 : 0, t), on, turn: or(o.turn, this.turn), evening: on ? or(o.evening, this.evening) : null, far: Math.max(this.far, o.far || 0), hints: or(o.hints, this.help.hints), linger: this.help.linger, delay: o.delay || (this.s && this.s.delay) || 6 };
      this.dealt = JSON.parse(JSON.stringify(m)); this.send('begin', this.dealt); this.begin(opening(this.dealt));
    }
    begin(m) {
      this.e = m.e; this.met = false; this.turn = m.turn; this.evening = m.evening; this.kept = [0, 0]; this.far = m.far; this.help = { hints: m.hints, linger: m.linger };
      this.s = new G.Stream({ delay: m.delay }); this.s.flags = this.away ? AWAY : 0; this.clear();
      const g = this.game; g.two = this; this.say('me', [g.linger, g.far, g.place]); g.begun(m.on && !!m.evening); if (g.paused) this.say('door', true); if (this.away) this.post();          // or they would not know why nothing moves
    }
    /* Our stages are not the same any more. That ought to be impossible. If it happens, the scene starts again for both. */
    differ() {
      if (this.me) { this.s.flags |= WRONG; return; }
      const t = this.now(); this.torn = this.torn.filter(x => t - x < 90000); if (this.torn.length > 2) { this.hopeless = true; return; }
      this.torn.push(t); this.open({ on: this.game.d.index > 0 });
    }

    /* ---- the line ---- */
    hear(what, x) {
      /* One at a time: it will be said again. And straight into the middle of an evening only for somebody who has picked up. Whoever has not, says so, and then it begins with the telephones. */
      if (what === 'begin' && this.me) {
        const t = this.now(), m = t - this.begun > 800 && opening(x); if (!m || (this.anew ? m.e === this.e : m.e <= this.e)) return;
        if (m.on && !this.before) { this.send('shy', m.e); return; } this.begun = t; this.anew = false; this.begin(m); return;
      }
      if (what === 'shy') { if (!this.me && !this.met && x === this.e && this.dealt.on) this.open({ on: false }); return; }
      if (what !== 'keys' || !this.s || !Array.isArray(x) || x[0] !== this.e || !this.s.hear(x[1])) return;
      this.met = true; if (!this.me && this.s.theirFlags & WRONG) this.differ();
    }
    /* The guest's telephone has been answered: by the same one as before, or by somebody else, for whom nobody has picked up yet. Either way they may have begun to count from somewhere else. */
    meet(same) { this.anew = true; if (!same) this.before = false; }
    post() { this.sent = this.now(); this.send('keys', [this.e, this.s.packet()]); }
    /* Every so often, whether or not anything is being drawn. Nothing that matters is said only once. */
    pulse() { if (!this.s) return; const t = this.now(); if (!this.me && !this.met && t - (this.dealtAt || 0) > 300) { this.dealtAt = t; this.send('begin', this.dealt); } if (t - this.sent > 90) this.post(); }
    say(what, x) { this.s.say(what, x); }
    /* The page has gone out of sight, or come back. */
    hide(on) { this.away = on; if (this.s) { this.s.flags = this.s.flags & ~AWAY | (on ? AWAY : 0); this.post(); } }

    /* ---- the clock ---- */
    /* Once a frame. */
    run(gap) {
      const s = this.s; let n = 0, put = false; this.acc += gap * s.rate; this.idle = this.still ? this.idle + gap : 0;
      while (this.acc >= TICK && n < 4) {
        if (!s.ready) { s.late(gap / TICK); this.dry += gap; this.acc = TICK; break; }
        this.acc -= TICK; n++; this.dry = 0; this.tick(s.take()); while (s.want > 0) { s.fill(this.keys()); put = true; } if (this.game.two !== this) return;          // that key was "hang up", on a gamepad
      }
      if (n === 4) this.acc = 0; if (put || this.now() - this.sent > 60) this.post();
      if (s.wrong) { s.wrong = 0; this.differ(); }
    }
    get still() { return this.door[0] || this.door[1] || this.hold[0] || this.hold[1] || !!this.card; }
    /* My keys, for a few ticks from now. While nothing moves they are read all the same, so that none is left over. */
    keys() { const k = this.game.keys(this.seat) & 31; return (this.still ? 0 : k) | (this.game.busy ? BUSY : 0); }
    tick(t) {
      const h = this.me ? [t.theirs, t.mine] : [t.mine, t.theirs], c = this.me ? [t.heard, t.said] : [t.said, t.heard];          // the host first, on both devices
      for (const who of [0, 1]) for (const [, what, x] of c[who]) { if (ONCE.includes(what)) { if (t.n < this.rest && what !== 'bring') continue; this.rest = t.n + REST; } this.obey(who, what, x); }
      if (!this.still) this.game.play(h[this.turn] & 31, h[1 - this.turn] & 31, !!((h[0] | h[1]) & BUSY)); if (!this.before && !this.anew && this.there(this.me)) this.before = true;
      if (t.n % 32 === 0) this.s.check(t.n, this.sum());
    }
    /* Has this person picked up their telephone? Until then they are taken nowhere, whoever has rung and whatever they want. */
    there(who) { const d = this.game.d; return d.index > 0 || !!d.title && d.title.up[WHO[who ^ this.turn]] > 0; }
    /* What one of us wants done. `who` is the person, and not the part. */
    obey(who, what, x) {
      const g = this.game, theirs = who !== this.me; if (TAKES.includes(what) && !this.there(1 - who)) { g.told('first', theirs); return; }
      if (what === 'door') this.door[who] = x === true;
      else if (what === 'up') { if (x === this.goes) this.hold[who] = false; }
      else if (what === 'me') { if (Array.isArray(x)) { if (LINGER.includes(x[0])) this.help.linger[who] = x[0]; if (whole(x[1], G.SCENES.length - 1)) this.far = Math.max(this.far, x[1]); if (whole(x[2], G.SCENES.length - 1)) this.kept[who] = x[2]; g.apply(); } }
      else if (what === 'wrote') { const c = this.card; if (c && c.by === (who ^ this.turn) && typeof x === 'string' && x.trim()) { this.card = null; g.wrote(); c.done(x.trim().slice(0, c.max)); } }
      else if (what === 'hints') { if (HINTS.includes(x) && x !== this.help.hints) { this.help.hints = x; g.apply(); g.told(what, theirs, x); } }
      else if (what === 'swap') { if (whole(x, 1) && x !== this.turn) { this.turn = x; const c = this.card; if (g.d.index === 0 && g.d.title) g.d.title.turned(); g.apply(); if (c) { g.wrote(); this.write(c.o); } g.told(what, theirs); } }          // a card is for a part, and so is what is written on it: whoever has that part now gets the card
      else if (what === 'go') { if (whole(x, this.far) && x > 0) { g.obey(what, x); g.told(what, theirs); } }
      else if (what === 'ask') { if (g.d.index > 0) { g.obey(what); g.told(what, theirs); } }
      else if (what === 'again' || what === 'skip') { if (g.d.index > 0 && x === g.d.index) { g.obey(what); g.told(what, theirs); } }          // that scene, and not whichever comes after it
      else if (what === 'top') { g.obey(what); g.told(what, theirs); }
      else if (what === 'bring') { const v = g.d.index === 0 && this.kept[who] > 1 ? evening(x) : null; if (v) { this.evening = v; g.resume(); g.told(what, theirs); } }
    }
    /* A scene that somebody has jumped to begins with the scenery up at both ends, or it does not begin. */
    curtain(on) { this.goes++; this.hold = [on, on]; }
    /* Somebody is to write a few words. Only one of us gets the card. */
    write(o) { const by = o.shut ? 1 - WHO.indexOf(o.shut) : WHO.indexOf(o.by || 'gus'); this.card = { by, max: o.max || 24, done: o.done, o }; this.game.card(o, by === this.seat, v => this.say('wrote', v)); }
    /* By parts, and not by persons. */
    get linger() { const l = this.help.linger, by = this.parts; by[this.turn] = l[0]; by[1 - this.turn] = l[1]; return by; }
    /* Where each of them has kept an evening, if they have. That much is said at once; the rest only when it is brought. */
    get places() { return { edie: this.kept[this.turn], gus: this.kept[1 - this.turn] }; }

    /* The stage in one number: where everybody is, to the last digit, and how far the script has got. */
    sum() {
      const d = this.game.d, w = d.world, f = Two.f, u = Two.u; let h = 2166136261; const eat = v => { f[0] = v; h = Math.imul(h ^ u[0], 16777619); h = Math.imul(h ^ u[1], 16777619); };
      for (const v of [d.index, d.tick, w.tick, w.rng.s, w.solids.length, w.things.length, d.lines.length, d.jobs.length, d.curtain, d.light.dark, d.fade]) eat(v);
      for (const p of w.players) for (const v of [p.x, p.y, p.vx, p.vy, p.w, p.h, p.away || 0, p.lean || 0, G.util.hash((p.shape || '') + '/' + (p.card || ''))]) eat(v);
      return h >>> 0;
    }

    /* What to tell whoever is sitting here, if it is the other one we are waiting for. */
    get news() {
      const s = this.s, i = 1 - this.me; if (this.hopeless) return 'The two stages will not agree with each other. Reload the page at both ends, and ring again.';
      if (s.theirFlags & AWAY) return `${this.them} is looking at something else. The evening waits.`;
      if (this.door[i]) return `${this.them} is at the stage door. Back in a minute.`;
      if (this.hold[i] && this.idle > 900) return `${this.them}’s scenery isn’t up yet.`;
      return this.dry > 700 ? `Waiting for ${this.them}…` : '';
    }
    get out() { return !!this.s && !!(this.s.theirFlags & AWAY); }
    get quiet() { return this.door[0] || this.door[1] || this.dry > 1200; }
  }
  Two.f = new Float64Array(1); Two.u = new Uint32Array(Two.f.buffer);
  Two.opening = opening; Two.evening = evening; Two.memo = Object.keys(MEMO);
  G.Two = Two;
})(globalThis.G = globalThis.G || {});
