# Call Me a Taxi

A comedy for two people, on one keyboard or at two ends of a telephone line.

> "Call me a taxi!"
> "You're a taxi!"

And he is, for as long as she holds the word.

![A toy theatre street. Edie holds a string with the word TAXI on it, and at the other end Gus is a taxi, half way up a ramp](docs/pictures/taxi.jpg)

Edie Tuck and Gus Bolster were a double act. They have not spoken for thirteen years. Tonight they have one toy theatre, one evening, and a card each with a word on it.

**Hold your word and your partner turns into it, and steers.** Let go and they stop. You can never turn yourself into anything: whatever you need to be, somebody else has to say it. And only one of you can speak at a time. If you both start at once, nobody is anything, and you get three beeps.

There is no way to play it alone. It takes about an hour, in eight short acts with an interval.

## Playing it

**[Play it here](https://rusheekb.github.io/call-me-a-taxi/).** Or download or clone this folder and open `index.html` in a browser. There is nothing to install or build. You need two people, and either one device between you or one each.

### On one device

|  | Edie (left hand side) | Gus (right hand side) |
|---|---|---|
| Walk | `A` `D` | `←` `→` |
| Jump, or do what a feather or a taxi does | `W` | `↑` |
| Bow, which is more useful than it sounds | `S` | `↓` |
| **CALL: hold it to keep the word going** | `Space` (or `E`, `Q`, `F`) | `Enter` (or `,` `.` `M`) |

`Esc` opens the menu. On one device it never uses the network.

- **Gamepads.** One or two. Press any button on a pad to sit down with it: stick or cross to walk, A to jump, down to bow, any other button or trigger to CALL. With one pad, whoever is on the keyboard can use either half. The settings can put a pad down again.
- **Touch.** On a tablet, buttons appear in the bottom corners, one set each. It works on a phone, but you will be very close together.

### On two devices, anywhere

<img src="docs/pictures/edie.jpg" width="49%" alt="The stage as it is on Edie’s device: Gus is a taxi, half way up a ramp. It says “You call” over her word card, and “you” at her feet"> <img src="docs/pictures/gus.jpg" width="49%" alt="The same moment on Gus’s device: it says “Edie calls” over her card, and “you” under the taxi">

1. Both of you open the page.
2. One of you presses **Or ring one up, on another device** and then **Get a number**. Send the link under it, or read the number out. On a computer you can go and look at something else in the meantime: it rings.
3. The other one opens the link, or presses **Ring a number** and types it in.
4. Pick up, both of you. That is CALL, and nothing happens to anybody before they have done it.

Now you are in the same evening, each at your own end. Whoever got the number is Edie and whoever rang is Gus, until you choose "Change parts" in the menu. All the keys in the table are yours, or a gamepad, or the touch buttons. (Turn a phone on its side.)

- **It does not carry voices.** Ring each other up on a real telephone as well. Most of the game is saying "Now!" and "Let GO", and it is not much fun without hearing the other one laugh.
- **If the line goes, the evening waits,** and goes on when you are both back. Either of you can reload the page, or close it by mistake and ring the same number again. It also waits while either page is out of sight. (To try it by yourself, open your own link in a second window, put the two side by side, and choose "Ring it from here". Two tabs will not do.)
- **If one of you hangs up, the evening is kept** at both ends, apart from anything you play on one device, and the number stays the same. Next time, once you have both picked up, whoever has kept the place can choose GO ON.
- **On a long line, keys count a little late,** by the same amount at both ends. The menu tells you if it is worth knowing.
- **What travels.** The page has no server of its own. Your two devices meet at public message boards that belong to other people (EMQX, HiveMQ, Coreflux and Mosquitto), at an address made out of the number, and agree on a key there. After that, whoever runs a board can see that two devices are talking, and from which internet addresses, but not what they say. They say which keys you press, what you write on the cards, what you ask for in the menu, and whether the menu is open or the page out of sight; how far each of you has got, and your settings for hints and for how long a word lasts; and, if one of you chooses GO ON, the evening that was kept. That is all. Once you have both picked up, they try to reach each other directly, as in a video call, and from then on each device knows the other's internet address. (To find its own, each asks a server of Google's or Cloudflare's.) Where a network forbids that, everything goes round by the boards, which is slower.
- **The link is more private than the number.** A number that is short enough to say aloud is not much of a secret. Whoever has it can ring while you are waiting. And there are only eight million of them: somebody who knew how could have a good computer try them all, find out which are in use, and answer in the place of one of you. The link has a longer secret in it as well: whoever opens it will talk to nobody who has not got that, and goes before anybody who has only the number. Give either of them to one person only. If it has got about, choose "Another number" while you wait, or "Hang up, and take another number" in the middle of a call.
- **The boards are free and promise nothing.** The page uses several at once, and one that works is enough. When they were last tried, on 27 December 2026 and each by itself, all four of them worked, though Mosquitto's took its time to answer. You can [run one of your own](docs/BUILDING.md#on-two-devices).

### Either way
- **Stopping and starting.** It saves after every scene. The running order, in the menu, starts any act you have already reached.
- **Stuck?** The prompter puts up a card if you have been at it for a while: first a nudge, then a clue, then what to do. The menu has "Ask the prompter for a hint", and "Skip this scene. Nobody will mention it."

If two of you do not play games equally often, the menu can help either of you separately: words that last a moment longer after you let go, and a CALL key that is press-on, press-off instead of held. It can also do larger speech, no shaking or flashing, separate sound levels, and new keys for everything.

**Does the keyboard drop keys?** Many cheap ones cannot feel four keys at once. The menu has a test. If yours fails it, use press-on, press-off, or give one of you a gamepad.

## What is in here

> **The documents give the whole story away, and it is worth not knowing.** Play it first.

| | |
|---|---|
| [`docs/DESIGN.md`](docs/DESIGN.md) | What the game is, and why it is built this way |
| [`docs/RESEARCH.md`](docs/RESEARCH.md) | What makes the well-loved two-player games work, with sources, and what this one took from each. The fifteen reports behind it are in `docs/research` |
| [`docs/SCRIPT.md`](docs/SCRIPT.md) | The evening, scene by scene, with every line |
| [`docs/BUILDING.md`](docs/BUILDING.md) | How to write a scene: words, bodies, things, drawing, sound |
| `src/core` | The rules: movement, words, scenes, input, and the sound machine. It knows nothing about pictures |
| `src/acts` | The scenes. `act3.js` is what happens and `act3.art.js` is what it looks like |
| `src/render`, `src/art` | The pen: every picture is drawn by the program, on paper that it also draws |
| `src/net` | The telephone: how two devices find each other, and how they stay in the same evening |
| `tests`, `tools` | See below |

Plain scripts, no packages, no build step. The same keys always give the same evening, to the tick, in every browser. That is what makes it possible to test, and to play on two devices with nothing but the keys going from one to the other.

## Checking it

```bash
node --test tests/*.test.js tests/acts/*.test.js
```

The rules, and then every scene played through by two pretend players, and again with one of them missing: if a scene can be finished by one person, that is a failure. (All but the credits.) It needs Node 20 or later and nothing else. (Node 22, for the tests of the telephone.)

The tools want [Playwright](https://playwright.dev) and a Chromium for it.

```bash
node tools/evening.js
```

Plays the whole evening on the page itself, in a browser, by sending it key events, from the first ring to the last window.

```bash
node tools/telephone.js
```

Two browser windows ring each other up, through an exchange on this machine, and play the whole evening, one as Edie and the other as Gus. What each of them has at the end must be what one device has, to the last digit.

```bash
node tools/film.js 2.3 out.png auto:8
```

Makes a strip of eight pictures from a scene, as two sensible people would play it.

```bash
node tools/listen.js scene 2.3
```

Measures the sound of a scene: how loud, how crowded, and whether anybody can hear what is being said.

## What has not been done

- **No two people have played it yet.** Pretend players have played it thousands of times, but they do not laugh, argue or get lost. How long it takes, how hard it is and when the hints come are judgements, drawn from the research, not from watching anybody.
- **Nobody has listened to it.** The band, the voices and the noises are all made by the program, and have been measured but not heard.
- **It has not been on Windows or on a tablet, on a Mac only by machine, and on a phone only on a simulated one.** The whole evening has been played by machine in Chromium 159, Firefox 162 and WebKitGTK 2.52 (Safari's engine), on Linux, and in Safari 27.2 on a rented Mac with Chrome at the other end, and came out the same in all four. A simulated iPhone, on another such Mac, took a minute or two to get the scenery up for an act, so its first minute with Chrome was a slow one; once the scenery was up it went at its proper pace, but that has only been tried by itself. When Safari loses its pictures, which it can, they come back: that has been tried on two Macs and on that iPhone. All of them were slow, so how it feels on a good one nobody can say yet.
- **Nobody has rung anybody up on it.** The telephone has been tried by machine: between browsers on one computer, directly, round by an exchange, and over lines that were made to be bad; and between two rented computers, which found each other by way of the public boards. The first time they could not reach each other directly, and still kept up; since then they could, also with Safari on a Mac at one end. It has not been between two houses.

## Made with

The lettering is Vast Shadow, IM Fell English and League Gothic (SIL Open Font License) and Ultra (Apache License 2.0). The Fell Types are digitally reproduced by Igino Marini, www.iginomarini.com. The licences are in [`src/fonts.txt`](src/fonts.txt).

Everything else, the words, the pictures, the music and the program, was made for this by an AI. Nothing else was borrowed.
