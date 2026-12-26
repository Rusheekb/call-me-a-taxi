/* stream.js: what two devices on one telephone line tell each other while they play.
   Each of them works out the whole game for itself, and only the keys travel. A key pressed now counts a few ticks
   from now, by when the other device has heard of it as well, and neither goes past a tick until it has the keys of both.
   So the two stages are never different; at worst they both wait.
   No page and no network in here: something else carries the packets, and may lose, double or shuffle them. */
(function (G) {
  'use strict';
  const { clamp } = G.util;
  const ABC = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_', CODE = Object.fromEntries([...ABC].map((c, i) => [c, i]));      // one letter a tick: five keys, and one for `busy`
  const LEAST = 2, MOST = 30, FAR = 400;            // ticks of delay, at best and at worst; and further ahead than anybody honest can be

  class Stream {
    constructor(o) {
      this.n = 0;                                  // the next tick to be played
      this.delay = clamp(Math.round((o && o.delay) || 5), LEAST, MOST);
      this.mine = []; this.from = 0;               // my letters, beginning with this tick
      this.acked = 0;                              // they have all of mine before this one
      this.said = [];                              // what I want done, and when: [tick, name, x]
      this.theirs = []; this.heard = []; this.to = 0;                 // the same of theirs; to: the first tick I have not got
      this.low = null; this.least = 99; this.count = 0; this.wait = 0;          // how nearly their keys come too late: the closest shave of the last second
      this.their = this.theirDelay = null; this.easy = 0; this.calm = 99;
      this.checks = new Map(); this.told = new Map(); this.last = null; this.wrong = 0;
      this.flags = 0; this.theirFlags = 0; this.k = 0; this.seen = 0;             // k: packets are numbered, so that an old one brings no old news
      while (this.want > 0) this.fill(0);
    }
    get mineTo() { return this.from + this.mine.length; }
    /* How many ticks of mine are wanted: one, as a rule. None just after the delay has been made shorter, and two when it has grown. */
    get want() { return this.n + this.delay - this.mineTo; }
    fill(v) { this.mine.push(v & 63); }
    get ready() { return this.to > this.n && this.mineTo > this.n && this.n - this.acked < FAR; }          // somebody who never hears anything is not playing
    /* Something to be done to the game, and not in it: at the first tick whose keys have not been sent yet, on both devices.
       If that is a long time coming, somebody may open and close the menu fifty times. Only the last of each kind counts, or the packet would become too long for the other one to read. */
    say(name, x) { const at = this.mineTo; this.said = this.said.filter(c => c[0] !== at || c[1] !== name); this.said.push(x === undefined ? [at, name] : [at, name, x]); }

    /* The keys of both for the next tick, and what either of them wants done before it. */
    take() {
      const n = this.n++, r = { n, mine: this.mine[n - this.from], theirs: this.theirs.shift(), said: this.said.filter(c => c[0] === n), heard: this.heard.filter(c => c[0] === n) };
      this.heard = this.heard.filter(c => c[0] > n); this.least = Math.min(this.least, this.to - this.n); this.wait = 0;
      if (++this.count >= 60) this.second(); this.tidy(); return r;
    }
    /* Their keys are not here yet, and it is time for them. A short wait means that the delay is too short; a long one, that something is the matter. */
    late(ticks) { this.wait += ticks; if (this.wait < 45) this.least = Math.min(this.least, -this.wait); else { this.least = 99; this.count = 0; } }

    /* Once a second. Two numbers matter: how early their keys come here, and how early mine come there. Half the sum is
       what the two delays can change, and we want one tick of it, for luck; both of us work out the same new delay, so that
       nobody's keys are heavier than the other's. The difference only says who is ahead, and that one goes a little slower. */
    second() {
      this.low = this.least; this.least = 99; this.count = 0; if (this.their === null || this.low > 90) return;
      const spare = (this.low + this.their) / 2, both = (this.delay + (this.theirDelay || this.delay)) / 2, to = x => clamp(Math.ceil(both + 1 - x - 0.01), LEAST, MOST);
      if (spare < 0.5) { this.set(Math.max(this.delay, to(Math.max(-5, spare)))); return; }
      this.calm = Math.min(this.calm, spare); if (++this.easy < 5) return;                 // five good seconds before we come closer
      if (this.calm > 1.4) this.set(Math.min(this.delay, to(this.calm))); else if (this.delay > both + 0.6) this.set(this.delay - 1); else this.set(this.delay);
    }
    set(delay) { if (delay !== this.delay) this.low = this.their = null; this.delay = delay; this.easy = 0; this.calm = 99; }
    get rate() { if (this.low === null || this.their === null) return 1; const d = (this.low - this.their) / 2; return Math.abs(d) < 0.6 ? 1 : 1 + clamp(d * 0.01, -0.05, 0.05); }

    /* What the game looked like after tick n, in one number. If the two of us ever differ, there is no going on. */
    check(n, h) {
      this.checks.set(n, h); this.last = [n, h]; if (this.checks.size > 24) this.checks.delete(this.checks.keys().next().value);
      if (this.told.has(n)) { if (this.told.get(n) !== h) this.wrong++; this.told.delete(n); }
    }

    /* Everything they may not have yet. Losing one of these costs nothing: the next says it again. */
    packet() {
      const at = Math.max(this.acked, this.from), to = this.mineTo; let s = ''; for (let i = at; i < to; i++) s += ABC[this.mine[i - this.from]];
      return [++this.k, this.to, at, s, [this.delay, this.low], this.last, this.flags, this.said.filter(c => c[0] >= at && c[0] < to)];
    }
    /* Whatever comes in may be old, or nonsense. Answers whether it was worth anything. */
    hear(p) {
      const whole = v => Number.isInteger(v) && v >= 0;
      if (!Array.isArray(p) || p.length !== 8) return false; const [k, ack, at, s, pace, last, flags, list] = p;
      if (!whole(k) || !whole(ack) || !whole(at) || typeof s !== 'string' || s.length > FAR || !whole(flags) || !Array.isArray(list) || list.length > 40 || ack > this.mineTo) return false;
      if (ack > this.acked) { this.acked = ack; this.tidy(); }
      if (k > this.seen) { this.seen = k; this.theirFlags = flags; if (Array.isArray(pace)) { this.theirDelay = Number.isFinite(pace[0]) ? clamp(pace[0], LEAST, MOST) : null; this.their = Number.isFinite(pace[1]) ? pace[1] : null; } }
      const to = at + s.length;
      if (at <= this.to && to > this.to && to < this.n + FAR) {
        const fresh = []; for (let i = this.to - at; i < s.length; i++) { const v = CODE[s[i]]; if (v === undefined) return false; fresh.push(v); }
        for (const c of list) if (Array.isArray(c) && whole(c[0]) && typeof c[1] === 'string' && c[0] >= this.to && c[0] < to) this.heard.push(c);
        this.theirs.push(...fresh); this.to = to;
      }
      if (Array.isArray(last) && whole(last[0]) && whole(last[1])) {
        const [n, h] = last; if (this.checks.has(n)) { if (this.checks.get(n) !== h) this.wrong++; } else if (n >= this.n && n < this.n + FAR) { this.told.set(n, h); if (this.told.size > 24) this.told.delete(this.told.keys().next().value); }
      }
      return true;
    }
    /* Mine are kept until they have been played here and heard there. */
    tidy() { const k = Math.min(this.n, this.acked) - this.from; if (k > 0) { this.mine.splice(0, k); this.from += k; } this.said = this.said.filter(c => c[0] >= this.from); }
  }
  G.Stream = Stream;
})(globalThis.G = globalThis.G || {});
