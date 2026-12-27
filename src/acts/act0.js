/* act0.js: two telephones in the dark, and the first mistake of the evening. */
(function (G) {
  'use strict';
  const { L, R, C } = G.BTN, { approach } = G.util;
  const WHO = ['edie', 'gus'];
  const STORY = [
    'Gus Bolster was ringing the theatre to say no.',
    'Edie Tuck was ringing the theatre to ask if he’d said yes.',
    'Neither of them got through.',
    'So they both turned up.',
  ];
  /* Where the telephones stand. The end of the evening comes back to them. */
  G.PHONES = { edie: { x: 232, y: 366 }, gus: { x: 728, y: 366 } };

  G.scene({
    id: '0', act: 0, title: 'Engaged', bare: true, cards: false, save: false, music: null,
    build(w) {
      w.floor(424, [[96, 864]]);
      w.edie.place(232, 424, 1); w.gus.place(728, 424, -1);
      for (const p of w.players) { p.still = true; p.unseen = true; }
    },
    *play(d) {
      const g = d.game, places = () => (g && g.places) || {}, off = { edie: false, gus: false }, s = d.title = {
        up: { edie: 0, gus: 0 }, ask: 1, cross: -1, line: '', lineT: 0, pick: null, t: 0,
        /* They have changed parts. Whatever each of them has done so far goes with them. */
        turned() { for (const o of [off, this.up, this.pick && this.pick.at]) if (o) [o.edie, o.gus] = [o.gus, o.edie]; if (this.pick) this.pick.by = places(); },
      };
      d.fork(function* () { for (;;) { s.t++; s.lineT++; for (const who of WHO) s.up[who] = approach(s.up[who], off[who] ? 1 : 0, 0.07); s.ask = approach(s.ask, s.cross >= 0 ? 0 : 1, 0.05); yield 1; } });

      /* Which of you is the funny one? */
      yield () => {
        for (const who of WHO) if (d.hit(who, C)) {
          if (!off[who]) { off[who] = true; d.sfx('receiver', { who }); }
          const q = G.PHONES[who]; d.speak(who, 'Me.', { at: { x: q.x + (who === 'edie' ? 34 : -34), y: q.y - 84 }, life: 80, big: true });
        }
        return off.edie && off.gus;
      };
      yield 40;
      d.sfx('dialling');
      for (s.cross = 0; s.cross < 1; s.cross += 1 / 64) yield 1;
      s.cross = 1; d.emit('beeps', { x: 480, y: 320 }); yield 116;
      d.sfx('engaged', { on: true });

      /* Somebody has been here before. On two devices it may be only one of them, and then it is for that one to say. If it is both, each has a light of their own: nobody moves it for them just as they press.
         What comes of GO ON comes down the line. If they are still here after a second, nothing has come of it, and they are asked again. */
      const has = () => WHO.filter(who => places()[who] > 1);
      while (has().length) {
        s.pick = { at: { edie: 0, gus: 0 }, by: places() }; let n = 0, who = null;
        yield () => {
          who = has().find(k => d.hit(k, C)); if (++n > 20 && who) return true;
          for (const k of has()) for (const [key, at] of [[L, 0], [R, 1]]) if (d.hit(k, key)) { for (const q of g.two ? [k] : WHO) s.pick.at[q] = at; d.emit('flick', {}); }
          return false;
        };
        d.sfx('engaged', { on: false }); if (s.pick.at[who]) { s.pick = null; g.fresh(); yield () => false; }
        g.goOn(who); yield 60; s.pick = null; d.sfx('engaged', { on: true });
      }

      for (const text of STORY) {
        s.line = text; s.lineT = 0; let n = 0; const life = 84 + text.length * 2.7;
        yield () => ++n > life || (n > 40 && WHO.some(who => d.hit(who, C)));
        s.line = ''; yield 12;
      }
      d.sfx('engaged', { on: false }); off.edie = off.gus = false; d.sfx('hangup');
      yield* d.black(34);
    },
    draw(view, d, dt) { if (G.art0) G.art0.title(view, d, dt); },
  });
})(globalThis.G = globalThis.G || {});
