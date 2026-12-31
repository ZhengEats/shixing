# Shixing · Starlight Gathering

__A link-match puzzle game about turning scattered starlight into constellations: four star-shaped pieces, one-finger tracing, shape-based power-ups, one star chart to light up.__

**English** · [简体中文](README_ZH.md)

---

> Shixing is a portrait, offline, single-player link puzzle for phones. Hold a star and trace through orthogonally adjacent stars of the same color; release on 3 or more to clear them. A straight trace of 5+ forges a **Star Shuttle** (clears its whole row and column when swept later), while a cornered trace of 5+ or a 2×2 loop forges a **Star Burst** (blasts the surrounding 3×3) — and specials chain-detonate when swept by another line. Stardust you collect is color-matched to nodes on a constellation above the board; light every node to clear the level. The art is a gouache-style hilltop observatory under a deep night sky, with glowing star pieces in four shapes instead of plain orbs.

**Play online: <https://wenpingan.online:37821/>** — add to home screen for a full-screen icon.

## ✨ Highlights

- __⭐ Pieces are stars, not circles__ — cyan 4-point, gold 5-point, rose 6-point, violet 8-point: color plus shape double-encoding, readable even with color-vision deficiency. Each star has gradient, highlight, glow and drop shadow.
- __👆 One-finger tracing__ — hold a star and slide through orthogonally adjacent same-color stars to draw a non-repeating line; release at ≥3 to clear, release below 3 to cancel for free, slide back along the path to undo.
- __💥 Shapes make power-ups__ — a straight line of ≥5 makes a Star Shuttle (clears row + column when swept); a cornered line of ≥5 or a 2×2 loop makes a Star Burst (3×3 blast). Specials detonate in chains when hit by later lines.
- __🌈 Colored star charts__ — every constellation node demands a specific color: only stardust of that color lights it. Steps must be budgeted per color, not dumped into one big pile.
- __🌫️ Stardust blockers__ — from level 3 on, some stars are veiled in stardust: unselectable until an adjacent clear shakes it loose, pushing you from "clear the biggest blob" to "plan detonations".
- __🖼️ Storybook illustration backdrop__ — a hand-painted-style observatory scene fills the screen; levels shift its hue slightly. Glass HUD, gold accents, brush-style title, WebAudio-synthesized sound effects (mutable).
- __📴 Zero-dependency single file__ — the whole game is one `index.html`: vanilla JS + Canvas 2D, no build, no framework, no backend, no network; progress autosaves to `localStorage`.
- __⚖️ Numbers are simulated, not guessed__ — targets, steps and stardust counts were tuned with offline Monte Carlo simulations (4-way adjacency, per-color quota win checks); data below.

## 🎬 Demo

<img width="300" alt="Tracing and clearing" src="docs/demo-move.gif"> <img width="300" alt="Constellation lit" src="docs/demo-win.gif">

Left: press, trace through same-color stars, release to clear, stardust credited by color. Right: constellation lights up and the level is rated. Recorded with headless Chrome driving real mouse events (`tools/capture.mjs`).

## 🖼️ Screenshots

| Star map | Tracing | Special star |
| --- | --- | --- |
| ![Star map](docs/screenshots/01-home.webp) | ![Tracing](docs/screenshots/02-chain.webp) | ![Special star](docs/screenshots/03-special.webp) |

| Stardust level | Constellation cleared |
| --- | --- |
| ![Stardust level](docs/screenshots/04-dust.webp) | ![Constellation cleared](docs/screenshots/05-win.webp) |

## 🎮 How to play

| Item | Rule |
| --- | --- |
| Trace | Hold a star and slide through **orthogonally adjacent same-color stars** (4 directions); no repeats; release at ≥3 to clear, below 3 cancels for free; slide back along the path to undo |
| Pieces | Four shapes: cyan 4-point, gold 5-point, rose 6-point, violet 8-point |
| Stardust | Each cleared star = 1 stardust of its color; bonus = trace length − 3 |
| Power-ups | Straight ≥5 → Star Shuttle (clears row + column); cornered ≥5 or 2×2 loop → Star Burst (3×3); swept specials chain-detonate |
| Star chart | Each node has a color; every `cost` stardust of that color lights the next node of that color; light all nodes to win |
| Stardust blockers | Veiled stars can't be selected; a clear next to them shakes the dust off (dust itself yields nothing) |
| Steps | Each successful clear costs 1 step; running out before all nodes are lit fails the level (retry in place) |
| Rating | Steps left ≥ ⌈20% of total⌉ → 3 stars; ≥1 → 2 stars; exactly 0 → 1 star |
| Deadlock | No legal ≥3 trace → auto reshuffle ("star drift"), free |

## 🧩 Core loop

```
pick a constellation → read the board → plan shapes (shuttle / burst / color quota)
   → trace with one finger → release to clear → stardust credited per color → nodes light up
   → all lit: rating + next constellation unlocked / out of steps: told how much dust is missing, retry
```

Hooks: **0–30 s** a star lights, trail and particles burst; **2–4 min** a constellation completes with a rating; **long term** six constellations collected, boards getting tighter. No timers, energy or online play; failure only tells you what is missing.

## 🧰 Tech stack

| Layer | Choice |
| --- | --- |
| Frontend | Single-file `index.html`, vanilla JS + Canvas 2D, __no build step, no third-party runtime libraries__ |
| Rendering | 390×844 logical canvas, scaled to fit; illustration backdrop (WebP) + procedural stars, glowing trace, particles, rings, floating text |
| Audio | WebAudio synthesis at runtime, no audio files, mutable |
| Save | `localStorage` (`shixing_save_v1`: unlock progress, stars per level, mute) |
| Deployment | Tencent Cloud Lighthouse VPS + systemd + stdlib-only Python HTTPS static server (`deploy/serve.py`) |
| Tooling | Node scripts: balance simulation, level stress test, headless-Chrome E2E, screenshot/GIF capture |

## 🚀 Quick start

```bash
git clone https://github.com/ZhengEats/shixing.git
cd shixing
# open index.html directly (Chrome / Edge), or serve it for phones:
python -m http.server 8000
```

Live: <https://wenpingan.online:37821/>

Tools (Node 18+ and local Chrome):

```bash
node tools/level-check.js          # replay win rates for all six levels
node tools/level-check.js scan     # scan how `cost` affects win rate
node tools/e2e.mjs                 # real mouse drags through a full run
node tools/capture.mjs             # re-shoot screenshots and GIFs
node tools/make-assets.mjs         # regenerate compressed backdrop and icon
```

## 📖 Level table (tuned by `tools/level-check.js`; [PLACEHOLDER · not yet human-tested])

| # | Constellation | Stardust needed | Steps | Dust | Casual win rate | Long-chain win rate |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | Ursa Major | 28 | 14 | 0 | 85% | 94% |
| 2 | Cassiopeia | 30 | 14 | 0 | 75% | 90% |
| 3 | Orion | 35 | 15 | 2 | 72% | 91% |
| 4 | Cygnus | 42 | 15 | 2 | 55% | 82% |
| 5 | Lyra | 35 | 13 | 3 | 47% | 74% |
| 6 | Scorpius | 45 | 14 | 4 | 35% | 70% |

- "Casual" picks short 3–4 star traces; "long-chain" always hunts the longest trace. Simulation ignores extra clears from shuttles/bursts, so real win rates are a bit higher.
- To retune: edit `cost / steps / dust / colors` in `LEVELS` inside `index.html`, mirror the change in `tools/level-check.js`, rerun.

## 🏗️ Architecture

```
shixing/
├─ index.html            the whole game: UI + rules + rendering + audio
├─ assets/
│  ├─ stargazer.webp     storybook backdrop (1242px wide, ~200KB; source PNG not in repo)
│  └─ icon-180.png       home-screen icon / favicon
├─ docs/                 screenshots and demo GIFs used by the READMEs
├─ deploy/
│  ├─ serve.py           HTTPS static server (Python stdlib only)
│  ├─ shixing.service    systemd unit (autostart, restart on failure)
│  └─ deploy.sh          one-command release: tar → scp → extract → restart → verify
└─ tools/
   ├─ balance-sim.js     stardust distribution simulation
   ├─ level-check.js     per-color quota win-rate check
   ├─ e2e.mjs            E2E with real mouse events
   ├─ capture.mjs        screenshot + GIF capture (gifenc)
   ├─ make-assets.mjs    PNG → WebP and icon generation
   └─ compact-shots.mjs  screenshots to WebP
```

### Design decisions worth noting

- __4-way adjacency instead of 8.__ With 8-way connectivity same-color blobs were huge — a single move often cleared 10+ stars and a long-chain player finished in 8 moves. Switching to 4-way brought per-move yield back to a sane range before any numbers were set.
- __Total stardust understates difficulty.__ Winning needs every color quota met. Simulating per-color quotas showed level 1 was only 17% for casual play; scanning `cost` and retuning produced a ladder: casual 85%→35%, long-chain 94%→70%, with 3-star thresholds tightening alongside.
- __Shapes create decisions.__ The best move is no longer "clear the biggest blob": take 5 now, or spend a step shaping an L for a Star Burst that also eats adjacent dust and chains into other specials?
- __Readable cause and effect.__ Straight = Shuttle, corner/loop = Burst, adjacent clear breaks dust — with floating labels and rings so every point scored has a visible reason.
- __No anxiety, sliceable.__ One level is 2–4 minutes, six levels 10–20; quit anytime, progress is saved; failing costs nothing.

## 🧪 Verification

- Headless Chrome with real mouse events (`node tools/e2e.mjs`): star map → several traced clears → stardust credited per color → constellation fully lit → rating overlay → next constellation; zero JS exceptions or console errors. Also passes against the live URL (`SHIXING_URL=https://wenpingan.online:37821/ node tools/e2e.mjs`).
- Balance simulation (`node tools/level-check.js`): 3000 runs × two policies per level.
- Not yet verified: real-device touch feel and pacing, phone screen fonts.
- Known trade-offs: all six levels share one backdrop (hue-shifted per level); sound effects only, no music.

## 🌐 Deployment

- Tencent Cloud Lighthouse `159.75.133.71` / Ubuntu 22.04; code at `~/shixing`, systemd unit `shixing`, listening on `0.0.0.0:37821`.
- HTTPS reuses the `wenpingan.online` certificate already issued on the same host (certs are port-independent); after the certificate is renewed, run `sudo systemctl restart shixing` to reload it.
- Switching to a dedicated subdomain (e.g. `xing.wenpingan.online`) needs a DNS A record, a certificate for that subdomain, and updated `TLS_CERT` / `TLS_KEY` in the unit.
- Update: `bash deploy/deploy.sh`; logs: `sudo journalctl -u shixing -f`.

## 📄 License

Personal project, published for study and reference. Backdrop illustration was AI-generated and then tuned; free to use for learning and non-commercial purposes.
