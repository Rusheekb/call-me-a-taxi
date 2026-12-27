/* main.js: opens the house, keeps time, and remembers where you had got to. */
(function (G) {
  'use strict';
  const KEY = 'call-me-a-taxi/1', TICK = 1000 / 60;
  if (!G.audio) G.audio = new Proxy({}, { get: () => () => {} });      // the band has not turned up
  const quiet = globalThis.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const copy = o => JSON.parse(JSON.stringify(o));
  const usual = () => ({ v: 1, far: 0, evening: null, line: null, keys: null, set: { vol: { all: 0.9, music: 0.7, sfx: 0.85, voice: 0.85 }, text: 1, calm: !!quiet, hints: 1, linger: [0, 0], own: { linger: 0, latch: false } } });          // line: the evening on two devices. own: what is set for one person alone at this one

  class Game {
    constructor() {
      this.canvas = document.getElementById('stage'); this.view = new G.View(this.canvas);
      this.saved = this.load(); this.d = new G.Director({ help: {} }); this.d.game = this; this.two = null; this.paused = false; this.acc = 0; this.then = 0; this.look = 0; this.lull = 100;
      G.input.load(this.saved.keys); G.input.attach(window); window.addEventListener('storage', e => this.also(e));
      this.ui = new G.UI(this); this.apply();
      G.input.listeners.push((kind, e) => this.heard(kind, e));
      window.addEventListener('keydown', e => { if (!this.ui.writing || this.ui.open) this.ui.key(e, true); }); window.addEventListener('keyup', e => this.ui.key(e, false));
      this.canvas.addEventListener('pointerdown', () => { G.audio.start(); this.canvas.focus(); });
      this.wide = innerWidth; window.addEventListener('resize', () => { if (Math.abs(innerWidth - this.wide) > 80) { this.wide = innerWidth; this.pace = null; this.view.fine = 1; } this.size(); }); this.canvas.addEventListener('contextrestored', () => this.repaint()); document.addEventListener('visibilitychange', () => { this.then = this.look = 0; this.lull = 100; if (this.two) this.two.hide(document.hidden); this.hush(); });
      if (globalThis.ResizeObserver) new ResizeObserver(() => this.size()).observe(document.getElementById('house'));        // the touch buttons take some of the room
      this.size();
    }
    load() { let s = null; try { s = JSON.parse(localStorage.getItem(KEY)); } catch (e) { /* no storage: play on without */ } return this.whole(s); }
    /* What an older copy of the play has kept, and whatever it did not know about yet. */
    whole(s) { const u = usual(), t = usual().set; if (!s || s.v !== 1) return u; const set = s.set || {}; return Object.assign(u, s, { set: Object.assign(u.set, set, { vol: Object.assign(t.vol, set.vol), own: Object.assign(t.own, set.own) }) }); }
    /* The same play in another window: what is kept there is kept here, or the last one to write would write the other one's evening away. */
    also(e) { if (e.key !== KEY || !e.newValue) return; try { const s = JSON.parse(e.newValue); if (s.v === 1) for (const k of ['far', 'evening', 'line', 'phone']) this.saved[k] = s[k]; } catch (x) { /* nothing to read */ } }
    save() { this.saved.keys = G.input.save(); try { localStorage.setItem(KEY, JSON.stringify(this.saved)); } catch (e) { /* no storage */ } }
    apply() { const s = this.saved.set, two = this.two, linger = two ? two.linger : s.linger; G.input.solo = two ? two.seat : null; G.input.easy = s.own.latch; this.ui.seats(G.input.solo); this.view.textScale = s.text; this.view.calm = s.calm; this.d.help.hints = two ? two.help.hints : s.hints; this.d.help.linger = linger; if (this.d.world) this.d.world.help.linger = linger; for (const k in s.vol) G.audio.setVolume(k, s.vol[k]); document.body.classList.toggle('calm', s.calm); }
    size() { const box = document.getElementById('house'), r = box.getBoundingClientRect(); this.view.size(r.width, r.height, window.devicePixelRatio || 1); }

    /* The bill, as the menus show it. */
    acts() { const out = []; G.SCENES.forEach((s, i) => { if (s.act !== undefined && s.act !== null && s.bill && !out.some(a => a.act === s.act)) out.push({ act: s.act, first: i, title: s.bill.title, sub: s.bill.sub }); }); return out; }
    actName(n) { const a = this.acts().find(x => x.act === n); return a ? a.title : ''; }
    /* Where a scene is, in words: "from “Rooms to Let”". */
    whereabouts(i) { const def = G.SCENES[i], a = def && (this.actName(def.act) || def.title); return a ? 'from “' + a + '”' : 'from where you were'; }
    /* What there is of an evening. The one on two devices is kept apart, on both of them: nobody's own is written over by somebody else's. */
    get evening() { return this.two ? this.two.evening : this.saved.evening; }
    set evening(e) { if (e) e = Object.assign(copy(e), { when: Date.now() }); if (this.two) this.two.evening = this.saved.line = e; else this.saved.evening = e; }
    /* What this device has to go on with, and where that is. On two devices either of them may have something, and only they can bring it: see `bring` in net/two.js. */
    get book() { const { line, evening } = this.saved; return this.two && line && !line.over ? line : evening; }          // on two devices, the one from the last call, unless that one is over. Whatever has been played on this one since then may have been with somebody else, and must not be written over that
    get place() { const e = this.book; return e ? Math.max(0, G.sceneAt(e.scene)) : 0; }
    get places() { const n = this.place; return this.two ? this.two.places : { edie: n, gus: n }; }
    goOn(who) { const t = this.two; if (!t) this.resume(); else if (t.seat === (who === 'gus' ? 1 : 0)) t.say('bring', copy(this.book)); }
    resume() { const e = this.evening, i = e ? G.sceneAt(e.scene) : -1; if (i < 1) { this.fresh(); return; } this.d.reset(); this.d.restore(copy(e)); this.d.keep = this.d.world; this.go(i); }

    begin(i) { this.unwrite(); this.view.reset(); this.d.done = false; this.d.world = this.d.keep || null; this.d.def = null; this.d.open(i, true); this.lastAct = null; this.arrived(); }
    /* Start at any scene. An act begins with its card; anywhere else, the curtain goes up when the scenery is ready. */
    go(i) { const def = G.SCENES[i], d = this.d, own = !!(def.bill || def.bare); d.curtain = 0; d.curtainTo = own ? 0 : 1; d.sheet = null; d.fade = 0; this.begin(i); this.hold = !def.bill && i > 0; if (this.two) this.two.curtain(this.hold); }
    retry() { this.unwrite(); this.view.reset(); this.d.retry(); this.apply(); }
    skip() { const d = this.d; this.unwrite(); d.memo.skipped = (d.memo.skipped || 0) + 1; d.curtain = 1; d.curtainTo = 1; d.sheet = null; d.next(); if (d.done) this.over(); else this.arrived(); }
    /* The house is dark. The next pair starts with nothing remembered but the settings. */
    over() { this.evening = null; if (this.two) this.two.kept = [0, 0]; this.d = new G.Director({ help: this.d.help }); this.d.game = this; this.save(); this.go(0); }
    fresh() { this.evening = null; this.d = new G.Director({ help: this.d.help }); this.d.game = this; this.save(); this.go(1); }
    unwrite() { this.ui.unwrite(); if (this.two) this.two.card = null; }

    /* What can be done to the evening from outside it. On two devices it is said down the line, and happens on both of them at once. */
    tell(what, x) { if (this.two) this.two.say(what, x); else this.obey(what, x); }
    obey(what, x) { if (what === 'go') this.go(x); else if (what === 'again') this.retry(); else if (what === 'skip') this.skip(); else if (what === 'top') this.fresh(); else if (what === 'ask') this.d.ask(); }
    /* For net/two.js, which plays one evening on two devices. */
    get far() { return this.saved.far || 0; }
    get linger() { return this.saved.set.own.linger; }
    get busy() { return !!this.view.busy; }
    keys(seat) { return this.two ? G.input.alone(this.d.world, seat, this.two.s.delay) : 0; }
    begun(on) { const t = this.two; this.d = new G.Director({ help: {} }); this.d.game = this; this.ui.joined(); this.paused = this.ui.open; if (t.evening) this.d.restore(copy(t.evening)); this.d.keep = this.d.world; this.apply(); if (on) this.resume(); else this.go(0); }
    card(o, mine, done) { if (mine) this.ui.write(Object.assign({}, o, { done })); else this.ui.wait(o); }
    wrote() { this.ui.unwrite(); }
    told(what, theirs, x) { this.ui.told(what, theirs, x); }
    /* Hung up. Whatever this device had of its own is still there. */
    alone() { this.unwrite(); this.two = null; this.ui.news(''); this.d = new G.Director({ help: {} }); this.d.game = this; if (this.saved.evening) this.d.restore(copy(this.saved.evening)); this.d.keep = this.d.world; this.apply(); this.save(); this.go(0); }

    heard(kind, e) {
      if (kind === 'key') {
        G.audio.start(); const ui = this.ui, free = !ui.open && !ui.writing && e.seat < 0; if (e.code === 'Escape' || e.code === 'KeyP' && free) { ui.toggle(); return true; } if (e.code === 'KeyH' && free) { this.tell('ask'); return true; }
        if (ui.writing && !ui.open && !ui.pen) return ui.early(e);
        if (ui.writing && !ui.open && (e.key.trim().length === 1 || !document.getElementById('write').contains(document.activeElement))) ui.writing.focus(); return ui.open || ui.writing ? 'page' : false; }          // a letter is for the box, wherever the light is
      if (kind === 'start') { this.ui.toggle(); return true; }
      /* On the card for writing: not the pad of whoever has their eyes shut, and nobody's once there is something on it. */
      if (kind === 'pad') { const ui = this.ui; G.audio.start(); if (ui.open || ui.writing && !ui.typed && !(ui.shut && !this.two && ui.shut === ['edie', 'gus'][e.seat])) ui.pad(e.m, e.up); }
      if (kind === 'padjoin' && this.two) this.ui.note('The gamepad is yours. So are the keys.'); else if (kind === 'padjoin' && this.d.index > 0) this.d.pop(G.input.pads.includes(null) ? `${e.seat ? 'Gus' : 'Edie'} has the gamepad. All the keys are ${e.seat ? 'Edie' : 'Gus'}’s now.` : 'One each. Mind the wires.', 240);
      if (kind === 'padlost' && !this.ui.open) this.ui.toggle(true);
      return false;
    }
    pause(on) { this.paused = on; if (this.two) this.two.say('door', on); this.hush(); if (!on) this.then = 0; }
    /* The band stops when nobody is looking, when the menu is open, and when the other end of the line keeps us waiting. */
    hush() { G.audio.pause(document.hidden || (this.two ? this.two.quiet : this.paused)); }

    /* While a card is up, draw what the act will need, a picture at a time. */
    warm() {
      const d = this.d, act = d.def && d.def.act; this.todo = []; if (act === undefined || this.warmed === act + '/' + G.ink.scale) return; this.warmed = act + '/' + G.ink.scale; G.ink.tidy();
      const spare = document.createElement('canvas'); spare.width = spare.height = 4; const names = new Map();
      G.SCENES.forEach(def => {
        if (def.act !== act) return;
        const l = G.ink.wanted(() => {
          const v = Object.create(this.view); v.c = spare.getContext('2d'); v.fx = []; v.K = 0.001; v.pup = { edie: new G.people.Puppet('edie'), gus: new G.people.Puppet('gus') };
          const w = new G.World({ seed: 3 }), k = Object.assign(Object.create(Object.getPrototypeOf(d)), d, { world: w, events: [], emit() {}, def, set: def.set || d.set, change: null, lines: [], jobs: [], cued: new Set(), memo: copy(d.memo), house: copy(d.house), tele: null, sheet: null, lit: { edie: null, gus: null }, curtain: 1 });          // copies: a rehearsal changes nothing in the real evening
          w.director = k; if (def.young) w.young7(true); def.build(w, k); for (const s of w.solids) if (s.glow) s.lit = 9; w.step(0, 0);
          v.d = k; v.world = w; try { v.draw(k, 1, 1); if (G.rehearse) for (const m of String(def.play).matchAll(/closing\('(\w+)'/g)) G.rehearse(v.c, m[1]); } catch (e) { /* made on the night instead */ }
          const said = String(def.play); for (const word in G.WORDS) if (w.edie.card === word || w.gus.card === word || (def.words || []).includes(word) || said.includes(`'${word}'`)) for (const p of w.players) G.portrait(v.c, word, p.id, 0, 0, 1, 0);
        });
        for (const [n, m] of l) names.set(n, m);
      });
      this.todo = [...names];
    }
    bake() { const t0 = performance.now(); while (this.todo && this.todo.length && performance.now() - t0 < 9) { const [n, m] = this.todo.shift(); G.ink.keep(n, m); } }

    /* The picture of this moment. If something goes wrong in the middle of it, the play goes on, and the canvas is put straight before the next one. */
    show(d, a, dt) { if (this.torn) { this.torn = false; this.canvas.width += 0; } try { this.view.draw(d, a, dt); } catch (e) { this.torn = true; setTimeout(() => { throw e; }); } }
    /* All the pictures are gone (ink.js knows how that can be). They are made again as they are wanted. */
    repaint() { G.ink.clear(); this.warmed = null; this.canvas.width = 0; this.size(); }

    /* Inside a frame on another page, no key arrives until somebody has clicked. */
    heed() {
      const deaf = !document.hasFocus() && !this.paused && !document.body.classList.contains('touching') && G.input.pads.some(p => p === null);
      this.deaf = deaf ? (this.deaf || 0) + 1 : 0; const p = document.getElementById('knock'), hide = this.deaf < 30; if (p.hidden !== hide) p.hidden = hide;
    }

    /* If this machine cannot keep up, draw fewer dots. If that does not help, it was not the dots, and they come back. */
    keepUp(gap) {
      const p = this.pace || (this.pace = { n: 0, sum: 0, wait: 90, was: 0 }), v = this.view; if (p.done) return;
      if (p.wait > 0) { p.wait--; return; }
      p.sum += gap; if (++p.n < 90) return;
      const mean = p.sum / p.n; p.n = p.sum = 0;
      if (p.was && mean > p.was * 0.88) { v.fine = p.fine; p.done = true; this.size(); return; }
      p.was = 0; if (mean < 25 || v.fine < 0.5) return;
      p.was = mean; p.fine = v.fine; v.fine *= 0.75; p.wait = 20; this.size();
    }

    frame(now) {
      requestAnimationFrame(t => this.frame(t));
      if (!this.then) this.then = now; const gap = Math.min(now - this.then, 100); this.then = now;
      G.audio.pump(); if (document.hidden) return; this.heed(); if (now > this.look && G.ink.look) { this.look = now + (this.lull = Math.min(this.lull * 2, 10000)); G.ink.look(); } if (G.ink.lost && G.ink.look()) this.repaint();
      const d = this.d, v = this.view; v.busy = !!(this.todo && this.todo.length);
      if (v.busy) this.bake();
      if (this.hold && !v.busy) { this.hold = false; if (this.two) this.two.say('up', this.two.goes); }
      if (this.two) { this.double(gap); return; }
      if (!this.paused && !this.ui.writing && !this.hold) {
        this.acc += gap; let n = 0;
        while (this.acc >= TICK && n < 5) { this.acc -= TICK; n++; this.tick(); }
        if (n === 5) this.acc = 0;
      } else { this.acc = 0; G.input.readPads(false); }
      if (!v.busy && !this.hold) this.keepUp(gap);
      if (this.hold && d.def.bare) v.blank(); else this.show(d, this.paused ? 1 : this.acc / TICK, this.paused ? 0 : gap / TICK);
    }
    /* The same, on two devices. */
    double(gap) {          // in the middle of it somebody may hang up, with a gamepad
      const t = this.two, v = this.view, p = this.d.title && this.d.title.pick; t.run(gap); if (t.dry > 0) G.input.readPads(false); if (this.two !== t) return; this.hush(); this.ui.choice(!!p && p.by[['edie', 'gus'][t.seat]] > 1); const stop = t.still || t.dry > 200; if (!v.busy && !stop) this.keepUp(gap); this.ui.news(G.lobby && G.lobby.news || t.news);
      if (this.hold && this.d.def.bare) v.blank(); else this.show(this.d, stop ? 1 : t.acc / TICK, stop ? 0 : gap / TICK);
    }
    tick() { const [a, b] = G.input.read(this.d.world); this.play(a, b, this.view.busy); }
    /* One tick of the evening, and what it looks and sounds like. */
    play(a, b, busy) {
      const d = this.d, was = d.index; this.view.before(d);
      const hold = busy && d.sheet ? G.BTN.C | G.BTN.J : 0;          // not until the scenery is up
      d.step(a & ~hold, b & ~hold); this.view.after(d); if (G.foley) G.foley(d.events, d.world, d);
      if (d.index !== was) this.arrived();
      if (d.done) this.over();
    }
    arrived() {
      const d = this.d, i = d.index; this.apply(); if (!(this.view.d && this.view.d.def && d.def.act === this.lastAct)) { this.lastAct = d.def.act; this.warm(); }
      if (this.two) this.two.far = Math.max(this.two.far, i); this.ui.foot(i === 0 && !this.two && !!G.lobby);
      /* It is over: next time, from the top. But two people on the telephone may lose the line while the bill is up, and then they come back to the bill. */
      if (d.def.last) { this.saved.far = Math.max(this.saved.far || 0, i); this.evening = this.two ? Object.assign(d.snapshot(), { over: true }) : null; this.save(); }
      if (d.def.save === false) return;
      this.saved.far = Math.max(this.saved.far || 0, i); this.evening = d.snapshot(); this.save();
    }
  }

  async function open() {
    const fonts = ['20px "Vast Shadow"', '20px "Ultra"', '20px "IM Fell English"', 'italic 20px "IM Fell English"', '20px "League Gothic"'];
    try { await Promise.race([Promise.all(fonts.map(f => document.fonts.load(f, 'CALL me a taxi'))), new Promise(r => setTimeout(r, 4000))]); } catch (e) { /* the fallback faces will do */ }
    const g = G.game = new Game(), q = new URLSearchParams(location.search), hot = globalThis.claude && globalThis.claude.hot;
    /* If a new version of this page arrives while they are playing, it opens at the scene they were in. */
    let begun = false; const start = kept => {
      if (begun) return; begun = true; if (kept && kept.saved && kept.saved.v === 1) { g.saved = g.whole(kept.saved); G.input.load(g.saved.keys); g.apply(); }
      if (g.saved.evening) g.d.restore(copy(g.saved.evening));
      g.d.keep = g.d.world; const at = q.get('scene') ? G.sceneAt(q.get('scene')) : 0;
      if (q.get('open')) g.d.curtain = g.d.curtainTo = 1;
      if (kept && kept.on && g.saved.evening) g.resume(); else g.begin(Math.max(0, at)); if (q.get('open')) g.d.curtain = g.d.curtainTo = 1;
      document.body.classList.add('ready'); requestAnimationFrame(t => g.frame(t)); G.ready = true;
      if (G.Lobby) { G.lobby = new G.Lobby(g); g.ui.foot(g.d.index === 0); G.lobby.enter(); }
      if (hot && hot.snapshot) hot.snapshot(() => { g.saved.keys = G.input.save(); return { saved: g.saved, on: g.d.index > 0 && !g.d.def.last }; });
    };
    if (hot && hot.ready) { try { hot.ready(start); } catch (e) { start(); } setTimeout(start, 2500); } else start(hot && hot.data);
  }
  G.Game = Game;
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', open); else open();
})(globalThis.G = globalThis.G || {});
