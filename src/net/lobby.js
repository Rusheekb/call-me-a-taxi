/* lobby.js: the telephone in the hall. How to get a number, how to ring one, and what is said when somebody hangs up.
   It holds the line (line.js) and the evening that goes on over it (two.js), and finds both again if the page is reloaded. */
(function (G) {
  'use strict';
  const KEY = 'call-me-a-taxi/line', { clamp } = G.util, NAME = ['Edie', 'Gus'], WAIT = 15 * 60e3, now = () => performance.now();
  /* Whatever decides what happens, and nothing that only draws it. The two of them need the same copy of these. */
  const RULES = /\/(core\/(util|physics|words|gags|player|world|things|director)|acts\/\w+|net\/(stream|two))\.js$/;

  /* Which copy this page has, in a few letters. Nothing, if there is no telling: then we shall find out later. */
  async function copy(cache) {
    try {
      const l = [...document.scripts].map(s => s.src).filter(u => u && RULES.test(new URL(u).pathname)), all = await Promise.all(l.map(async u => { const r = await fetch(u, { cache }); if (!r.ok) throw new Error(u); return r.text(); }));
      return btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(all.join('\n').replace(/\r/g, '')))).slice(0, 12)));
    } catch (e) { return ''; }
  }
  const framed = () => { try { return window.top !== window; } catch (e) { return true; } };
  /* Where anybody can find this play. The link for the other one goes there, unless this very page is a place they can come to. */
  const home = () => { const l = document.querySelector('link[rel=canonical]'); return l ? l.href : ''; }, short = u => u.replace(/^https?:\/\//, '').replace(/\/$/, '');
  const address = (n, word) => (/^https?:$/.test(location.protocol) && !framed() ? location.origin + location.pathname : home()) + '#ring=' + n + (word ? '-' + word : '');
  const linked = () => (/^#ring=/.test(location.hash) ? G.Line.read(location.hash) : null);

  class Lobby {
    constructor(game) {
      this.game = game; this.ui = game.ui; this.line = this.two = null; this.was = null;          // was: what we were doing before the page was reloaded
      this.kept = 'null'; this.page = ''; this.n = 0; this.tries = this.looks = 0; this.since = 0;
      document.addEventListener('visibilitychange', () => { this.remember(); if (this.two && this.two !== game.two) this.two.hide(document.hidden); if (document.hidden) return; if (this.title) this.bell(false); if (this.line) { this.line.wake(); this.awake(); } });
      /* The same person, in another window: whoever picks the telephone up there has put it down here. */
      try { this.wall = new BroadcastChannel(KEY); this.wall.onmessage = e => { const l = this.line, x = e.data; if (!l || l.over || !x || x.line !== l.number + l.host || x.at === this.at) return; const seen = !document.hidden; if (x.seen === seen ? x.at > this.at : x.seen) { l.shut(); this.heard('moved'); } else this.claim(); }; } catch (e) { this.wall = null; }
      window.addEventListener('online', () => { if (this.line) this.line.wake(); }); window.addEventListener('pagehide', () => this.remember()); window.addEventListener('hashchange', () => this.called());
      setInterval(() => this.beat(), 100);
    }
    /* The window they are looking at has it; or, if they are looking at both or at neither, the later one. A browser that opens all of last night's windows again opens most of them where nobody sees them. */
    claim() { if (this.wall && this.line) this.wall.postMessage({ line: this.line.number + this.line.host, at: this.at, seen: !document.hidden }); }
    /* Is there a telephone here at all? Not in a frame that lets nothing through. */
    get able() { return !globalThis.claude && G.Line.able(); }
    /* The page has just been opened. Perhaps we were in the middle of a call, or somebody has sent us here with a number. */
    enter() {
      let w = null; try { w = JSON.parse(sessionStorage.getItem(KEY)); } catch (e) { /* then not */ } const n = linked();
      if (this.able && w && typeof w.number === 'string' && G.Line.read(w.number) === w.number && (!n || n === w.number)) { this.was = w; this.tries = w.tries || 0; this.call(w.number, !!w.host, typeof w.pass === 'string' ? w.pass : '', G.Line.word(w.word)); } else this.called();
    }
    get phone() { const s = this.game.saved; return s.phone || (s.phone = {}); }
    remember() {
      const l = this.line, t = this.two, w = this.was || {}, on = !!t && t.e > 0; if (!l && this.calling) return;
      const s = JSON.stringify(l ? { number: l.number, word: l.word, host: l.host, pass: l.pass, e: on ? t.e : w.e || 0, turn: on ? t.turn : w.turn || 0, on: on ? this.game.d.index > 0 : !!w.on, hints: on ? t.help.hints : w.hints, tries: this.tries } : null);
      if (s === this.kept) return; this.kept = s; try { if (l) sessionStorage.setItem(KEY, s); else sessionStorage.removeItem(KEY); } catch (e) { /* no storage */ }
      if (l) this.last(l.host, Object.assign(JSON.parse(s), { when: Date.now() }));
    }
    /* The last call, for as long as nobody has hung up. This is the whole device's, and not the window's. */
    last(host, x) { const p = this.phone; (p.last || (p.last = {}))[host ? 'mine' : 'theirs'] = x; this.game.save(); }
    /* The page was closed in the middle of a call, by mistake or because of a battery, and not so long ago. If they ring again, or are rung, it is the same call. */
    cut(host, n) { const w = (this.phone.last || {})[host ? 'mine' : 'theirs']; return w && w.number === n && w.e > 0 && typeof w.pass === 'string' && Date.now() - w.when < 6 * 3600e3 ? w : null; }

    /* ---- what is said on the wall ---- */
    show(title, ...kids) { if (!this.ui.open) this.ui.toggle(true); this.ui.show(title, ...kids); this.page = this.ui.page; this.say(); }
    get shown() { return this.ui.open && this.ui.page === this.page; }
    stack(...l) { return G.el('div', { class: 'stack' }, l.map(([t, f]) => G.el('button', { type: 'button', onclick: f }, t))); }
    dim(...t) { return G.el('p', { class: 'dim' }, ...t); }
    back() { if (this.game.d.index > 0) this.ui.main(); else this.ui.toggle(false); }
    door() {
      if (!this.able) this.none(); else if (this.line) this.hall(); else this.show('The telephone',
        G.el('p', {}, 'For two people in two places, with a device each. One of you gets a number and the other one rings it. Then you are both in the same evening, each at your own end.'),
        this.stack(['Get a number', () => this.wait()], ['Ring a number', () => this.dial()], ['Back', () => this.back()]),
        this.dim('This line doesn’t carry voices. Ring each other up on a real one as well: you will want to talk, and to hear each other laugh.'));
    }
    none() { const u = home(); this.show('The telephone', G.el('p', {}, 'This copy of the play has no telephone. The one at ', u ? G.el('a', { href: u, target: '_blank', rel: 'noopener' }, short(u)) : 'its own address', ' has. Go there, both of you, and one of you gets a number.'), this.stack(['Back', () => this.back()])); }
    /* Whoever waits to be rung up has the same number every time, like anybody else. */
    wait() { const p = this.phone, n = p.mine = G.Line.read(p.mine || '') || G.Line.number(), w = this.was = this.cut(true, n); p.word = G.Line.word(p.word) || G.token(16); this.game.save(); G.audio.start(); this.call(n, true, w ? w.pass : '', p.word); }
    /* Until they want another one: a number that too many people know, for instance. */
    another() { const p = this.phone; p.mine = p.word = ''; this.last(true, null); this.changed = true; this.wait(); }
    dial(wrong) {
      const last = G.Line.read(this.phone.theirs || ''), input = G.el('input', { type: 'text', id: 'dial', inputmode: 'tel', autocomplete: 'off', spellcheck: 'false', maxlength: 200, enterkeyhint: 'go', placeholder: '472 9136' }); input.value = wrong || (last ? G.Line.spell(last) : '');
      const ring = () => { const n = G.Line.read(input.value); if (n) this.ring(n, input.value); else this.dial(input.value); }; input.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); ring(); } });
      this.show('Ring a number', G.el('label', { class: 'dial', for: 'dial' }, 'What’s the number?', input), G.el('p', { role: 'status' }, wrong !== undefined ? 'That isn’t one of ours. They have seven figures, and never begin with a nought or a one.' : last ? 'That’s the one from last time.' : ''), this.stack(['Ring it', ring], ['Back', () => this.door()])); input.focus(); input.select();
    }
    /* link: what the number came in, if it came in anything. A number from last time still has the word that was in the link then. */
    ring(n, link) { const p = this.phone, w = this.was = this.cut(false, n); p.key = G.Line.word(link) || (p.theirs === n ? G.Line.word(p.key) : ''); p.theirs = n; this.game.save(); G.audio.start(); this.call(n, false, w ? w.pass : '', p.key); }
    /* Somebody has sent them a link. */
    called() {
      const n = linked(), link = location.hash; if (!n || this.line && this.line.number === n) return; if (!this.able) { this.none(); return; }
      /* They have sent the link to somebody, and come back here by it. Or they have opened it in another window, to see what it is like at the other end. */
      if (n === G.Line.read(this.phone.mine || '')) { this.show('That’s your own number', G.el('p', {}, `You have given ${G.Line.spell(n)} to somebody, and they are going to ring it. You can wait for that here. Or, if you are trying out both ends by yourself, ring it from this window, with the other one beside it.`), this.stack(['Wait for it to ring', () => this.wait()], ['Ring it from here', () => this.ring(n, link)], ['Not now', () => { this.tidy(); this.ui.toggle(false); }])); return; }
      this.show('It’s for you', G.el('p', {}, `The telephone is ringing. Somebody at ${G.Line.spell(n)} would like you to be in a play with them. It takes two people, and about an hour.`), this.stack(['Answer it', () => this.ring(n, link)], ['Let it ring', () => { this.tidy(); this.ui.toggle(false); }]));
    }
    /* Waiting, at one end or the other. */
    hall() {
      const l = this.line, el = G.el, link = address(l.number, l.word), field = el('input', { type: 'text', readonly: true, value: link, 'aria-label': 'The link' }); field.addEventListener('focus', () => field.select());
      const put = async e => { const b = e.currentTarget; try { await navigator.clipboard.writeText(link); b.textContent = 'Copied'; } catch (x) { field.focus(); let ok = false; try { ok = document.execCommand('copy'); } catch (y) { /* by hand, then */ } b.textContent = ok ? 'Copied' : 'Copy it by hand'; } };
      const send = () => navigator.share({ title: 'Call me a taxi', text: 'It’s for you.', url: link }).catch(() => { /* they thought better of it */ });
      const fresh = this.changed; this.changed = false;
      this.show(G.Line.spell(l.number), l.host ? el('p', {}, fresh ? 'That’s your number from now on. Nobody answers the old one any more. Read it out to the other one, or send them this:' : 'That’s your number. Read it out to the other one, or send them this:') : null,
        l.host ? el('div', { class: 'line' }, field, el('button', { type: 'button', onclick: put }, 'Copy'), navigator.share && document.body.classList.contains('touching') ? el('button', { type: 'button', onclick: send }, 'Send') : null) : null,
        el('p', { id: 'linesay', class: 'say', role: 'status' }), this.stack(...(l.host && !this.was ? [['Another number', () => this.another()]] : []), ['Hang up', () => { this.hangUp(); this.back(); }]),
        this.was ? null : this.dim(l.host ? 'You will be Edie, and they will be Gus. You can change parts later, from the menu.' : 'You will be Gus, and they will be Edie. You can change parts later, from the menu.'));
    }
    say() { const p = document.getElementById('linesay'), t = this.words; if (p && p.textContent !== t) p.textContent = t; }
    get words() {
      const l = this.line; if (!l) return this.calling ? 'Asking the exchange for a line…' : ''; const away = navigator.onLine === false;
      return { boards: away ? 'This device isn’t connected to anything.' : 'Asking the exchange for a line…', waiting: this.was ? 'Waiting for them to come back…' : 'Waiting for it to ring.', up: 'Somebody is there…', quiet: 'The line has gone quiet.',
        ringing: this.was ? 'Ringing them back…' : now() - this.since < 12000 ? 'Ringing…' : 'Ringing. Nobody is picking up. Have they got the page open, with this number on it?',
        taken: 'Somebody else is on that line. If that’s you, in another window or on another device, close it there. Still trying.', copy: 'One of you has an older copy of this page. Fetching a new one. If that takes more than ten minutes, reload the page at both ends.',
        nobody: away ? 'This device isn’t connected to anything.' : `The exchange can’t be reached from here. Some offices and schools don’t let it through.${framed() || location.protocol === 'file:' ? ` The play is also at ${short(home())}.` : ''} Still trying.` }[l.state] || '';
    }
    /* The same in the middle of the evening, if there is anything to say. */
    get news() {
      const l = this.line, t = this.game.two; if (!l || !t) return ''; if (l.state === 'copy' || l.state === 'taken') return this.words; if (l.state !== 'quiet') return ''; if (navigator.onLine === false || !l.ex.up.length) return 'This device has lost its connection. The evening waits.';
      return now() - this.since < 15000 ? 'The line has gone quiet. The evening waits.' : l.host ? `${t.them} has gone. The number is still ${G.Line.spell(l.number)}.` : `${t.them} has gone. Ringing them back…`;
    }
    /* And how good the line is, for the menu. */
    get how() {
      const l = this.line, t = this.game.two; if (!l || !t || !t.s) return ''; const n = Math.min(5, Math.round(t.s.delay / 6)), round = l.direct.good || !l.direct.may ? '' : ' You couldn’t be connected directly, so it all goes round by the exchange.';
      return n < 2 ? '' : `It is a long line: keys count ${['', '', 'two tenths of a second', 'three tenths of a second', 'four tenths of a second', 'half a second'][n]} late, at both ends.${round}`;
    }

    /* ---- the line ---- */
    async call(number, host, pass, word) {
      this.putDown(); const mine = this.calling = {}; this.since = this.began = now(); this.at = Date.now() + Math.random(); if (this.rules === undefined) this.rules = await copy('force-cache'); if (this.calling !== mine) return;
      this.partner(host); let l = null; l = this.line = new G.Line({ number, word, host, pass, rules: this.rules, last: () => (this.two && this.two.e) || (this.was && this.was.e) || 0, hear: (what, x) => { if (this.two) this.two.hear(what, x); }, start: o => this.start(o), on: () => !!(this.was && this.was.on) || !!this.game.two && this.game.two === this.two && this.game.d.index > 0, out: () => !!this.two && this.two.out, both: () => !!this.two && this.two === this.game.two && !this.two.anew && this.two.there(0) && this.two.there(1), met: same => { if (this.two) this.two.meet(same); }, keep: () => this.remember(), news: s => { if (l && this.line === l) this.heard(s); } });
      this.calling = null; this.claim(); this.remember(); this.hall(); this.awake();
    }
    /* Whoever is going to be at the other end. */
    partner(host) { const t = this.two = new G.Two(this.game, { host, before: !!(this.was && this.was.on), send: (what, x) => { if (this.line && this.two === t) this.line.send(what, x); } }); t.away = document.hidden; this.met = false; this.bell(false); }
    /* For the host: they are both there. known: it is whoever was here before, and not somebody who has only heard the number. Then it is on from where they were.
       With anybody else it begins with the telephones, and what has been kept from another time stays here until somebody says so. */
    start(o) {
      const g = this.game, s = g.saved, t = this.two, w = this.was, delay = clamp(Math.ceil(o.rtt / 2 / (1000 / 60)) + 2, 3, 15);
      if (o.known && t.e) t.open({ on: g.two === t && g.d.index > 0, after: o.after, delay });
      else if (o.known && w && w.e) t.open({ on: !!w.on, turn: w.turn ? 1 : 0, evening: s.line, far: s.far, hints: w.hints === undefined ? s.set.hints : w.hints, after: Math.max(o.after, w.e), delay });          // the same, but this page has been reloaded
      else { this.was = null; this.met = false; t.open({ on: false, turn: 0, far: s.far, hints: s.set.hints, after: o.after, delay }); }
    }
    heard(state) {
      this.since = now(); if (state === 'copy') this.renew(); else if (state === 'up') this.tries = this.looks = 0; if (state !== 'bye' && state !== 'moved' && state !== 'late') { this.say(); return; }
      const g = this.game, l = this.line, on = g.two, them = on ? on.them : 'They', n = l.number, stay = l.host && state === 'bye'; this.was = null; if (state !== 'moved') this.last(l.host, null);
      if (stay) this.partner(true); else this.putDown(); if (on) g.alone(); else if (stay) { this.say(); return; }
      if (state === 'moved') this.show('You are on the other one', G.el('p', {}, 'This telephone has been picked up in another window, or on another device.'), this.stack(['Put this one down', () => this.back()]));
      else this.show(state === 'late' ? 'Nobody there' : on ? them + ' has hung up' : 'They have hung up', G.el('p', {}, state === 'late' ? `It has been ringing at ${G.Line.spell(n)} for three hours. ${this.keeps('The evening is kept, at both ends.', 'They may have gone out.')}` : this.keeps('The evening is kept, at both ends.', (l.host ? 'They' : 'You') + ' can always ring again.'), l.host ? ` Your number is still ${G.Line.spell(n)}.` : ''), this.stack(...(l.host ? [['Wait for it to ring', () => this.hall()], ['Another number', () => this.another()]] : [['Ring again', () => this.ring(n)]]), ['Hang up', () => { this.hangUp(); this.back(); }]));
    }
    /* It rings. Once, for whoever is sitting in front of it; if they are looking at something else, until they come, or for as long as anybody lets a telephone ring. */
    bell(on) {
      if (this.ringing) { clearTimeout(this.ringing); this.ringing = 0; G.audio.phone(false); if (this.title) document.title = this.title; this.title = ''; this.game.hush(); } if (!on) return;
      const ring = sec => { G.audio.phone(true); this.ringing = setTimeout(() => this.bell(false), sec * 1000); };
      if (document.hidden) { this.title = document.title; document.title = 'It’s for you'; G.audio.pause(false); ring(24); } else this.ringing = setTimeout(() => ring(1.1), 150);          // the title opens first, and wants silence
    }
    /* Nothing is kept of an evening that has not begun, or that is over, and then nobody should be told so. */
    keeps(yes, no) { const e = this.game.saved.line; return e && !e.over ? yes : no; }
    /* The evening begins, or begins again. */
    away() { const rung = !this.was && !this.met && this.line && this.line.host; this.was = null; if (this.shown) this.ui.toggle(false); if (!this.met) this.ui.note(`You are ${NAME[this.game.two.seat]}. ${this.game.two.them} is on the line.${document.body.classList.contains('touching') && innerHeight > innerWidth ? ' Turn this on its side: it’s a wide stage.' : ''}`); this.met = true; this.remember(); this.awake(); if (rung) this.bell(true); }
    /* That question stays there, even if the evening begins again behind it. And if it is somebody who rings again at once, there would be no time to ask for another number afterwards. */
    leave() {
      const l = this.line; this.show('Hang up?', G.el('p', {}, this.keeps('The evening is kept, at both ends, for the next time one of you rings.', 'You can always ring again.')),
        this.stack(['Hang up', () => { this.hangUp(); this.ui.toggle(false); }], ...(l && l.host ? [['Hang up, and take another number', () => { this.hangUp(); this.another(); }]] : []), ['Stay on the line', () => this.ui.main()])); this.page = '';
    }
    hangUp() { const l = this.line; this.was = null; if (l) this.last(l.host, null); this.putDown(); if (l) l.close(); if (this.game.two) this.game.alone(); }
    putDown() { this.bell(false); if (this.line && !this.line.over) this.line.close(); this.line = this.two = this.calling = null; this.ui.news(''); if (!this.was) { this.remember(); this.tidy(); } this.doze(); }
    /* The number goes from the address, or a reload would ring it again. */
    tidy() { if (linked()) history.replaceState(null, '', location.pathname + location.search); }

    /* Ten times a second, whether or not anything is being drawn. */
    beat() {
      const l = this.line, t = this.two; if (!l) return; if (t && t.s) t.pulse(); if (++this.n % 10) return; this.say(); this.remember(); if (!this.game.two && now() - this.began > WAIT) this.doze();
      if (!this.game.two) this.ui.news(this.ui.open ? '' : `${G.Line.spell(l.number)}. ${this.words}`);
    }
    /* A telephone that has gone dark has hung up, as far as the other one can tell. So it stays awake, on the line and while it waits for it to ring; but it does not lie on the table with its light on all night. */
    async awake() { try { if (this.line && (this.game.two || now() - this.began < WAIT) && !document.hidden && navigator.wakeLock && (!this.lock || this.lock.released)) this.lock = await navigator.wakeLock.request('screen'); } catch (e) { /* then they must keep touching it */ } }
    doze() { if (this.lock) { this.lock.release().catch(() => {}); this.lock = null; } }
    /* One of the two copies is old, and nobody can say which. So both look for a newer one, and whoever finds it starts again with that. It can happen in the middle of an evening too, if one of them has reloaded the page.
       They look less and less often, and only fetch what has changed: anybody who watches the boards can play an old ring back to us, from before the last change, and it looks just like that. */
    async renew() {
      if (this.renewing || this.tries > 2 || this.game.d.index > 0 && !this.shown && !this.game.two) return; this.renewing = true;
      const c = await copy('no-cache'); if (c && c !== this.rules && this.line) {
        try { await Promise.all([location.href.split('#')[0], ...[...document.querySelectorAll('script[src], link[rel=stylesheet]')].map(e => e.src || e.href)].map(u => fetch(u, { cache: 'reload' }))); } catch (e) { /* what there is, then */ }
        this.tries++; this.remember(); location.reload(); return;
      }
      setTimeout(() => { this.renewing = false; if (this.line && this.line.state === 'copy') this.renew(); }, Math.min(160000, 20000 * 2 ** this.looks++));
    }
  }
  G.Lobby = Lobby;
})(globalThis.G = globalThis.G || {});
