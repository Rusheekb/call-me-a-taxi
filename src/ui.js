/* ui.js: the stage door. Pause, settings, the running order, and touch buttons. Ordinary page elements,
   so that they can be read aloud, tabbed through and made bigger. */
(function (G) {
  'use strict';
  const el = (tag, attrs, ...kids) => { const n = document.createElement(tag); for (const k in attrs || {}) { if (k === 'class') n.className = attrs[k]; else if (k.startsWith('on')) n.addEventListener(k.slice(2), attrs[k]); else if (attrs[k] !== undefined && attrs[k] !== false) n.setAttribute(k, attrs[k] === true ? '' : attrs[k]); } for (const c of kids.flat()) if (c !== null && c !== undefined && c !== false) n.append(c); return n; };

  const NAME = ['Edie', 'Gus'];

  class UI {
    constructor(game) {
      this.game = game; this.open = false; this.deaf = 0; this.moved = -9999; this.held = new Set();
      window.addEventListener('blur', () => { this.held.clear(); this.undo = null; });          // whatever is let go elsewhere, nobody tells us
      this.root = document.getElementById('door'); this.panel = document.getElementById('panel');
      document.getElementById('menu').addEventListener('click', () => this.toggle()); document.getElementById('ring').addEventListener('click', () => { G.audio.start(); if (G.lobby) G.lobby.door(); });
      /* The second half of a double click is not an answer to whatever has come up under it. (Whoever wants to hang up is always heard. They are asked again anyway.) */
      this.panel.addEventListener('click', e => { if ((e.detail > 1 || performance.now() < this.deaf && !e.target.closest('[data-always]')) && e.target.closest('button')) { e.preventDefault(); e.stopPropagation(); } }, true);
      /* On the card for writing, the arrows go to the words that lie ready. */
      document.getElementById('write').addEventListener('keydown', e => { const by = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.code]; if (!by || e.target === this.writing && /Left|Right/.test(e.code)) return; e.preventDefault(); this.walk(by, e.currentTarget); });
      this.touch(); this.rest();
    }
    /* Nobody has moved the mouse for a while: the arrow and the menu button get out of the way of the picture. */
    rest() {
      let t = 0; const wake = () => { document.body.classList.remove('resting'); clearTimeout(t); t = setTimeout(() => { if (!this.open && !this.writing && this.game.d.index > 0) document.body.classList.add('resting'); }, 3500); };
      for (const k of ['pointermove', 'pointerdown', 'focusin']) window.addEventListener(k, wake, { passive: true }); wake();
    }
    toggle(on) { G.input.capture = null; this.page = null; this.open = on === undefined ? !this.open : on; this.root.hidden = !this.open; for (const id of ['house', 'touch']) document.getElementById(id).inert = this.open; document.getElementById('menu').setAttribute('aria-expanded', this.open); this.game.pause(this.open); if (this.open) this.main(); else { G.input.letGo(); (this.writing || document.getElementById('stage')).focus(); } }
    /* The same page again, with something changed on it, stays where it was. */
    show(title, ...kids) {
      const same = this.page === title, top = same ? this.root.scrollTop : 0, i = same ? this.list().indexOf(document.activeElement) : 0; this.page = title; this.root.setAttribute('aria-label', title); G.input.capture = null;
      this.panel.replaceChildren(el('h2', {}, title), ...kids.flat().filter(Boolean)); const l = this.list(), f = l[i] || l[0]; if (f) f.focus({ preventScroll: same }); this.root.scrollTop = top;
    }
    list(home) { return [...(home || this.panel).querySelectorAll('button:not([disabled]), input, select')]; }
    /* On to the next button, or back to the one before; round and round. */
    walk(by, home) { const l = this.list(home), i = l.indexOf(document.activeElement), n = l[i < 0 ? (by > 0 ? 0 : l.length - 1) : (i + by + l.length) % l.length]; if (n) n.focus(); }
    /* Left and right on something that has a value change it. */
    turn(by) {
      const a = document.activeElement; if (!a) return false;
      if (a.type === 'range') { a.value = +a.value + by * 10; a.dispatchEvent(new Event('input')); return true; }
      if (a.tagName === 'SELECT') { a.selectedIndex = (a.selectedIndex + by + a.options.length) % a.options.length; a.dispatchEvent(new Event('change')); return true; }
      return false;
    }
    /* Every button here means what it said when it was drawn: this scene, these parts. On two devices the other one may be at the same page, and may have been quicker.
       done, text: what they have just done, if that is why it is drawn again. */
    main(done, text) {
      const g = this.game, d = g.d, def = d.def || {}, two = g.two, i = d.index, turn = two ? two.turn ^ 1 : 0;
      this.show('The stage door',
        el('p', { class: 'dim' }, def.act ? `You are in ${g.actName(def.act) ? '“' + g.actName(def.act) + '”' : def.title.toLowerCase()}.` : 'The house is not open yet.', two ? el('span', { id: 'others' }, this.others) : ''), text ? el('p', { class: 'say', role: 'status' }, text) : null,
        el('div', { class: 'stack' },
          el('button', { onclick: () => this.toggle(false) }, 'Go on'),
          d.cue ? el('button', { onclick: () => { g.tell('ask'); this.toggle(false); } }, 'Ask the prompter for a hint') : null,
          def.act ? el('button', { disabled: done === 'again', onclick: () => { this.toggle(false); g.tell('again', i); } }, 'Start this scene again') : null,
          def.act ? el('button', { disabled: done === 'skip', onclick: () => { this.toggle(false); g.tell('skip', i); } }, 'Skip this scene. Nobody will mention it.') : null,
          el('button', { onclick: () => this.order() }, 'The running order'),
          el('button', { onclick: () => this.settings() }, 'Settings and keys'),
          two ? el('button', { disabled: done === 'swap', onclick: () => { this.toggle(false); g.tell('swap', turn); } }, `Change parts. ${two.them} for you, ${NAME[two.seat]} for them.`) : null,
          G.lobby ? el('button', { 'data-always': !!two, onclick: () => (two ? G.lobby.leave() : G.lobby.door()) }, two ? 'Hang up' : G.lobby.line ? 'The telephone' : 'Play on two devices') : null,
          document.fullscreenEnabled ? el('button', { onclick: () => { if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen().catch(() => {}); } }, document.fullscreenElement ? 'Leave full screen' : 'Full screen') : null));
    }
    /* Who is here, and who is at the other end, as far as anybody can tell. */
    get others() { const t = this.game.two, l = G.lobby, off = l && l.news || t.news; return ` You are ${NAME[t.seat]}${off ? '. ' + off : `, and ${t.them} is on the line. ${l ? l.how : ''}`}`; }
    order() {
      const g = this.game, far = g.two ? g.two.far : g.far;
      this.show('The running order',
        el('p', { class: 'dim' }, 'Start any item you have already reached.'),
        el('ol', { class: 'bill' }, g.acts().map(a => { const ok = a.first <= far; return el('li', {}, el('button', { disabled: !ok, onclick: () => { this.toggle(false); g.tell('go', a.first); } }, el('span', {}, ok ? a.title : '. . . . . .'), el('small', {}, ok ? a.sub : 'not yet'))); })),
        el('div', { class: 'stack' },
          el('button', { onclick: () => this.sure('Start the evening again from the top?', () => { g.tell('top'); this.toggle(false); }) }, 'From the top'),
          el('button', { onclick: () => this.main() }, 'Back')));
    }
    sure(q, yes) { this.show(q, el('div', { class: 'stack' }, el('button', { onclick: yes }, 'Yes'), el('button', { onclick: () => this.order() }, 'No'))); }
    settings() {
      const g = this.game, s = g.saved.set, A = G.audio, two = g.two;
      const slider = (label, key) => { const id = 'v-' + key; return el('label', { class: 'row', for: id }, el('span', {}, label), el('input', { id, type: 'range', min: 0, max: 100, value: Math.round(s.vol[key] * 100), oninput: e => { s.vol[key] = e.target.value / 100; A.setVolume(key, s.vol[key]); g.save(); } })); };
      const tick = (label, get, set, note) => { const i = el('input', { type: 'checkbox', onchange: e => { set(e.target.checked); g.apply(); g.save(); } }); i.checked = !!get(); return el('label', { class: 'row tick' }, i, el('span', {}, label, note ? el('small', {}, note) : null)); };
      const pick = (label, opts, get, set) => el('label', { class: 'row' }, el('span', {}, label), (() => { const n = el('select', { onchange: e => { set(+e.target.value); g.apply(); g.save(); } }, opts.map(([v, t]) => el('option', { value: v }, t))); n.value = String(get()); return n; })());
      const keys = i => el('div', { class: 'keys' }, G.ACTIONS.map(([a, name]) => el('button', { onclick: e => { const b = e.currentTarget; b.textContent = 'press a key'; G.input.capture = code => { if (code) G.input.bind(i, a, code); g.save(); this.settings(); }; }, title: name }, el('small', {}, name), ' ', G.keyName(G.input.keys[i][a][0]))));
      const seat = i => el('fieldset', {}, el('legend', {}, NAME[i]),
        tick('Words last a moment longer', () => s.linger[i], v => { s.linger[i] = v ? 18 : 0; }, 'When this player lets go of CALL.'),
        tick('CALL is press-on, press-off', () => G.input.latch[i], v => { G.input.latch[i] = v; }, 'No holding. Also helps if a keyboard drops keys.'),
        G.input.pads[i] === null ? null : el('div', { class: 'stack' }, el('button', { onclick: () => { G.input.putDown(i); this.settings(); } }, 'Put the gamepad down')),
        keys(i));
      /* One person, with everything at this device. */
      const own = () => el('fieldset', {}, el('legend', {}, 'You'),
        tick('Words last a moment longer', () => s.own.linger, v => { s.own.linger = v ? 18 : 0; two.say('me', [g.linger, g.far]); }, 'When you let go of CALL.'),
        tick('CALL is press-on, press-off', () => s.own.latch, v => { s.own.latch = v; }, 'No holding.'),
        el('p', {}, 'Use whichever keys you like. They are all yours:'), keys(0), keys(1));
      this.show('Settings and keys',
        el('fieldset', {}, el('legend', {}, 'Sound'), slider('Everything', 'all'), slider('The band', 'music'), slider('Effects', 'sfx'), slider('Voices', 'voice')),
        el('fieldset', {}, el('legend', {}, 'Picture and words'), pick('Size of speech', [[1, 'usual'], [1.18, 'large'], [1.36, 'larger']], () => s.text, v => { s.text = v; }), tick('No shaking or flashing', () => s.calm, v => { s.calm = v; }), pick('Hints', [[1, 'when you need them'], [2.2, 'early'], [0, 'only if asked']], () => (two ? two.help.hints : s.hints), v => { s.hints = v; if (two) two.say('hints', v); })),
        ...(two ? [own()] : [seat(0), seat(1)]),
        two ? null : el('fieldset', {}, el('legend', {}, 'Does your keyboard keep up?'), el('p', {}, 'Cheap keyboards lose keys when several are held. Hold these four at once:'), el('div', { class: 'check', id: 'check' }), el('p', { id: 'checksay', class: 'dim', 'aria-live': 'polite' }, 'If they do not all light, turn on press-on, press-off.')),
        el('div', { class: 'stack' }, two ? null : el('button', { onclick: () => { G.input.swapSeats(); s.linger.reverse(); g.save(); this.settings(); } }, 'Swap sides'), el('button', { onclick: () => { G.input.resetKeys(); g.save(); this.settings(); } }, 'Put the usual keys back'), el('button', { onclick: () => this.main() }, 'Back')));
      this.check();
    }
    check() {
      const box = document.getElementById('check'); if (!box) return;
      const want = [[0, 'R'], [0, 'C'], [1, 'R'], [1, 'C']], codes = want.map(([s, a]) => G.input.keys[s][a][0]); let best = 0;
      box.replaceChildren(...codes.map(c => el('kbd', { 'data-code': c }, G.keyName(c))));
      const run = () => { if (!box.isConnected) return; let n = 0; for (const k of box.children) { const on = this.held.has(k.dataset.code); k.classList.toggle('on', on); if (on) n++; } if (n > best) { best = n; if (n === 4) document.getElementById('checksay').textContent = 'All four. You are ready.'; } requestAnimationFrame(run); }; run();
    }
    /* While the door is open the arrow keys and WASD walk the buttons. */
    key(e, down) {
      if (down) this.held.add(e.code); else { this.held.delete(e.code); this.undo = null; }
      if (!down || !this.open || G.input.capture || e.defaultPrevented) return;          // a key that has just been given a new job does not walk about as well
      const four = document.getElementById('check'); if (four && [...four.children].filter(k => this.held.has(k.dataset.code)).length > 1) { e.preventDefault(); if (this.undo) this.undo(); this.undo = null; document.activeElement.blur(); return; }          // trying the four keys presses nothing else, and changes nothing
      if (e.target.type === 'text' && e.code !== 'Tab' && !/Arrow(Up|Down)/.test(e.code)) return;          // somebody is writing
      const list = this.list(), i = list.indexOf(document.activeElement), by = { ArrowDown: 1, KeyS: 1, ArrowUp: -1, KeyW: -1 }[e.code], side = { ArrowRight: 1, KeyD: 1, ArrowLeft: -1, KeyA: -1 }[e.code];
      if (e.code === 'Tab') { if (e.shiftKey ? i <= 0 : i === list.length - 1) { e.preventDefault(); list[e.shiftKey ? list.length - 1 : 0].focus(); } return; }          // round and round, not out of the door
      const a = document.activeElement, was = a.value;
      if (by) { e.preventDefault(); this.walk(by); }
      else if (side && this.turn(side)) { e.preventDefault(); if (!e.repeat) this.undo = () => { a.value = was; a.dispatchEvent(new Event(a.tagName === 'SELECT' ? 'change' : 'input')); }; }
      else if (e.target.tagName === 'SELECT') this.held.delete(e.code);          // its list comes down, and keeps the letting go to itself
    }
    /* And a gamepad can do the same. */
    pad(m, up) {
      const B = G.BTN, home = this.open ? this.panel : document.getElementById('write'), a = document.activeElement;
      if (up) this.walk(-1, home); else if (m & (B.L | B.R)) { const by = m & B.R ? 1 : -1; if (!this.turn(by)) this.walk(by, home); } else if (m & B.B) this.walk(1, home); else if (m & (B.C | B.J) && home.contains(a) && a.type !== 'text') a.click();
    }
    touch() {
      const box = document.getElementById('touch'); let on = false;
      const show = () => { if (on) return; on = true; box.hidden = false; document.body.classList.add('touching'); G.input.used = ['touch', 'touch']; G.input.last = 'touch'; this.game.size(); };
      /* With nothing but fingers to point with, they are there from the start. Otherwise at the first touch, but not under the finger: the picture moves up, and that touch would land on something else. */
      if (globalThis.matchMedia && matchMedia('(hover: none) and (pointer: coarse)').matches) show();
      window.addEventListener('touchstart', e => { if (!on && !e.target.closest('button, a, input, select')) show(); }, { passive: true }); window.addEventListener('touchend', () => { if (!on) setTimeout(show, 350); }, { passive: true });
      const press = (b, v) => { if (v) G.audio.start(); G.input.thumb(+b.dataset.seat, b.dataset.act, v); b.classList.toggle('on', v); };
      for (const b of box.querySelectorAll('button')) {
        const set = v => e => { e.preventDefault(); press(b, v); };
        b.addEventListener('pointerdown', e => { set(true)(e); try { b.setPointerCapture(e.pointerId); } catch (x) { /* fine */ } });
        /* Nobody lifts a thumb to turn round. If it slides on to another button of the same person, that one is pressed and this one is not. */
        b.addEventListener('pointermove', e => {
          if (!b.hasPointerCapture(e.pointerId)) return; const at = document.elementFromPoint(e.clientX, e.clientY), n = at && at.closest('#touch button'); if (!n || n === b || n.dataset.seat !== b.dataset.seat && G.input.solo === null) return;
          try { n.setPointerCapture(e.pointerId); } catch (x) { return; } press(b, false); press(n, true);
        });
        for (const k of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(k, set(false)); b.addEventListener('contextmenu', e => e.preventDefault());
      }
    }
    /* Whose buttons they are. For one person alone at this device there are fewer of them, and none has a name on it. */
    seats(solo) {
      document.body.classList.toggle('solo', solo !== null); if (solo === null) delete document.body.dataset.seat; else document.body.dataset.seat = solo; const c = document.getElementById('stage');
      for (const b of document.querySelectorAll('#touch button')) { const n = b.dataset.name || (b.dataset.name = b.getAttribute('aria-label')), t = solo === null ? n : n.replace(/^\w+ /, ''); if (b.getAttribute('aria-label') !== t) b.setAttribute('aria-label', t); }
      const n = c.dataset.name || (c.dataset.name = c.getAttribute('aria-label')), t = solo === null ? n : `A toy theatre stage. You are ${NAME[solo]}. Walk with A and D or the arrow keys, jump with W or up, bow with S or down, and call with Space or Enter. Press Escape for the menu.`; if (c.getAttribute('aria-label') !== t) c.setAttribute('aria-label', t);
    }

    /* ---- the other one, at the other end ---- */
    /* Under the two telephones, before anything has begun: there may be only one person here. */
    foot(on) { const f = document.getElementById('foot'); if (f.hidden === on) f.hidden = !on; document.body.classList.toggle('front', this.game.d.index === 0); }          // front: still in front of the curtain
    /* There is something to choose on the title, and it is for whoever is sitting here to choose it. */
    choice(on) { if (on !== this.choosing) { this.choosing = on; document.body.classList.toggle('choice', on); } }
    /* A strip at the top of the picture. news: for as long as it is true. note: for a few seconds. */
    news(text) { if (text === this.fresh) return; this.fresh = text; this.strip(); const p = document.getElementById('others'); if (p && this.game.two) p.textContent = this.others; }
    note(text) { this.noted = text; clearTimeout(this.noteT); this.noteT = setTimeout(() => { this.noted = ''; this.strip(); }, 4500); this.strip(); }
    strip() { document.getElementById('news').textContent = this.fresh || this.noted || ''; }
    /* They have done something to the evening, and here it happens as well. It would be odd not to say so. */
    told(what, theirs, x) {
      const t = this.game.two, text = what === 'first' ? (theirs ? '' : `${t.them} hasn’t picked up yet.`) : what === 'swap' ? `${theirs ? 'The other one would like to change parts. ' : ''}You are ${NAME[t.seat]} now.` : theirs && { hints: `${t.them} would like hints ${{ 0: 'only if asked', 1: 'when you need them', 2.2: 'early' }[x]}.`, again: `${t.them} would like that scene again.`, skip: `${t.them} has skipped the scene. Nobody will mention it.`, go: `${t.them} has turned to another page of the bill.`, top: `${t.them} would like to begin again.`, ask: `${t.them} has asked the prompter.`, bring: `${t.them} had kept the place. On you go.` }[what]; if (!text) return; this.note(text);
      /* Perhaps the two of them have agreed on it, and this one is at the same page with a finger on the same button. Once is enough. */
      if (theirs) { clearTimeout(this.later); const wait = this.moved + 2500 - performance.now(), move = () => this.move(what, text); if (wait > 0) this.later = setTimeout(move, wait); else move(); }
    }
    /* The page is drawn again under somebody's finger, and does not listen for a moment. But not more often than every few seconds, whatever comes down the line: nobody can press a button that will not stand still, and one of these is "Hang up". */
    move(what, text) {
      if (!this.open || this.page !== 'The stage door' || !this.game.two) return; const on = document.activeElement.textContent; this.moved = performance.now(); this.deaf = this.moved + 600; this.main(what, text); const l = this.list(); (l.find(b => b.textContent === on) || l[0]).focus({ preventScroll: true });
    }
    /* The evening begins, on both devices, and the telephone is put away. */
    joined() { if (G.lobby) G.lobby.away(); }
    /* On a card that somebody else is writing on. */
    wait(o) {
      const box = document.getElementById('write'), them = this.game.two.them; this.waiting = true;
      box.replaceChildren(el('p', { class: 'ask' }, o.shut ? `${them} is writing something down.` : o.ask), el('p', { class: 'dim' }, o.shut ? 'It isn’t for you. Not yet.' : `${them} has the pencil. If you have a better idea, say so.`)); box.hidden = false;
    }
    /* A line of writing, for the cards that ask for one. Returns nothing: calls back with the text. */
    write(o) {
      const box = document.getElementById('write'), input = el('input', { type: 'text', maxlength: o.max || 24, 'aria-label': o.label || 'Write here', autocomplete: 'off', spellcheck: 'false', enterkeyhint: 'done' }); input.value = o.value || '';
      const done = v => { this.unwrite(); document.getElementById('stage').focus(); o.done(String(v || '').trim().slice(0, o.max || 24)); };
      const send = () => { if (this.writing === input && input.value.trim()) done(input.value); };          // no <form>: a page inside a frame may not be allowed to send one
      this.writing = input; this.pen = false; this.still = 0; this.kept = ''; this.shut = o.shut; this.typed = false;
      input.addEventListener('input', () => { this.typed = !!input.value.trim(); });
      /* Somebody is still leaning on a key when the card comes up. That is not writing. */
      input.addEventListener('keydown', e => { if (e.repeat && (e.code === 'Enter' || e.key.length === 1) || e.code === 'Space' && !input.value.trim()) e.preventDefault(); else if (e.key === 'Enter' && !e.isComposing && e.keyCode !== 229) { e.preventDefault(); send(); } });
      box.replaceChildren(el('p', { class: 'ask' }, this.game.two ? o.ask.replace('next to you', 'at the other end') : o.ask), ...(o.note ? [el('p', { class: 'dim' }, o.note)] : []), el('div', { class: 'line' }, input, el('button', { type: 'button', onclick: send }, 'That’s it')), el('div', { class: 'picks' }, (o.list || []).map(t => el('button', { type: 'button', onclick: () => done(t) }, t))));
      box.hidden = false;
      /* They are running about when the card comes up, and that is not writing either. The pen comes out when their hands have been quiet for half a second. */
      const wait = n => { if (this.writing !== input || this.pen) return; this.still = G.input.down.size && n < 30 ? 0 : this.still + 1; if (this.still > 3) this.kept = ''; if (this.still > 5 || n > 40) input.focus(); else setTimeout(() => wait(n + 1), 100); };
      input.addEventListener('focus', () => { this.pen = true; }); wait(0);
    }
    /* A key before the pen is out. Nobody runs about with a G, so that is somebody writing already, and the keys just before it began the word. */
    early(e) {
      const c = e.key.length === 1 && e.key.trim(); this.still = 0; if (e.code === 'Tab') { this.writing.focus(); return true; }
      if (c && e.seat < 0) { this.writing.value = /(.)\1/.test(this.kept) ? '' : this.kept; this.writing.focus(); return 'page'; }
      if (c) this.kept += c; return true;
    }
    /* The card goes away with nothing written on it: they have gone to another scene. */
    unwrite() { if (!this.writing && !this.waiting) return; const box = document.getElementById('write'); box.hidden = true; box.replaceChildren(); this.waiting = false; if (this.writing) G.input.letGo(); this.writing = null; }
  }
  G.UI = UI; G.el = el;
})(globalThis.G = globalThis.G || {});
