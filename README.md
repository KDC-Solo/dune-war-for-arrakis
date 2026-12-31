# Dune: War for Arrakis — Mahdi Solo Companion

A web app that plays the **Harkonnen "AI"** for you in the **Mahdi solo mode** of the board game
*Dune: War for Arrakis*.

In Mahdi solo you run the Atreides on the physical board and must manually execute the Harkonnen
side — nested priority lists for action‑die resolution, shortest‑path movement, combat, deployment,
desert hazards and the economy. This app automates all of that: keep it in sync with your table and,
on the Harkonnen's turn, it tells you exactly what they do. **The physical board stays the source of
truth; the app is the co‑processor.**

🎲 **Live app:** https://solo.kdc.sh/dune-war-for-arrakis

> Fan‑made companion for solo play. Not affiliated with or endorsed by the publisher; contains no
> game art or rules text — just the state the AI needs to make its decisions.

---

## Screenshots

### The board is the app
The map shows all 101 areas as their real traced shapes, with every legion, sietch, settlement,
harvester, wormsign and sandworm in your game drawn on it. The task panel beside it shows the one
next thing to do, and the round at a glance: target sietch, harvesting sector, dice left on both
sides, reinforcements. The crimson crosshair marks the Harkonnen target. On a phone the panel sits
under the map and folds to one line.

![The stage](screenshots/stage.jpg)

### Run the Harkonnen turn
Roll the physical action die and tap the face. The AI's directive appears as a card, the areas it
touches are marked on the map, one tap applies it, and attacks hand off to the battle screen. The
app counts the dice for you.

![A directive](screenshots/directive.jpg)

### Take your own turn
Pick an action and tap the board. Enter your roll at the start of the round, if you like, and only
the actions your dice allow are offered. Moves light up the legal destinations, and you can split a
legion before it leaves.

![Your actions](screenshots/your-turn.jpg)
![Choosing a destination](screenshots/move.jpg)

### Battles, both directions
Each fight gets its own screen, whether the Harkonnen attack you or you attack them. The app says
how many dice to roll and why; you enter the results. It then applies casualty priorities, leader
abilities, reinforcements, sietch and settlement assault rules, and the victor's advance. Every figure
to remove or move is listed, you choose your own losses, and the log keeps each battle's details.

![Battle screen](screenshots/battle.jpg)

### Tap any area
The area sheet shows what's there and edits it in place: unit steppers, deployment tokens,
**named‑leader chips for both factions**, wormsign/sandworm tools, rule‑filtered legion moves
(legal destinations glow on the stage), and one‑tap battles against adjacent enemies.

![Area sheet](screenshots/area-sheet.jpg)

### Both sides, tracked
The Atreides sheet holds your action dice, the live **Desert Power** check, Bene Gesserit tokens,
prescience and Secret Objective, prescience cards, the Regeneration Tank and a reference for all 36
of your planning cards. The Harkonnen sheet mirrors it: imperium markers, the reserve, named
leaders, and every House Harkonnen and Corrino card, with the steps the app can apply for you.

![Atreides sheet](screenshots/you-sheet.jpg)
![Harkonnen sheet](screenshots/turn-sheet.jpg)

### New-game setup
The app opens on two choices: **Set up a new game** or **Try the Round 3 demo**. Each setup step
gives the instruction, marks its areas on the map and collects what it needs. The last step starts
round 1.

![New-game setup](screenshots/guided-setup.jpg)

### Settings
The More sheet has the Harkonnen difficulty, an optional Advisor that suggests your move, text
size, a keep-awake switch for the table, sound, saves, and tips for beating the Harkonnen.

![More sheet](screenshots/more-sheet.jpg)

### Night on Arrakis
A dark theme for evening play (in the More sheet), swept for contrast across every surface.

![Dark mode](screenshots/dark-mode.jpg)

### Works on a phone — and installs as an app
The stage adapts its camera to the viewport; sheets and steppers are tap‑friendly. It's a **PWA**:
install it to your phone/tablet home screen and it works offline at the table.

![Mobile](screenshots/mobile.jpg)

---

## Features

- **Full Harkonnen decision engine** — action‑die resolution (Leadership/Strategy/Mentat/Deployment/
  House) via the solo priority cascade, shortest‑path movement with all tie‑breakers, stacking
  limits (CHOAM ban aware), the "cease attack" rule, deployment, vehicle placement, and
  planning‑card / named‑leader special abilities.
- **Three difficulty levels** — Easy, Normal and Hard, with an in‑app comparison. Hard is the official
  Mahdi solo rules to the letter: 2 legions a die, ornithopter moves, both House effects. Three
  fan‑made opponents (Bashar, Baron, Mentat) choose for themselves.
- **You choose between equals** — when several options meet the Harkonnen criteria equally well, the
  app lists them and you take the one that suits you ("If you can, you choose", p37).
- **ⓘ rule buttons** — wherever the app blocks or limits something, a button explains the rule and
  gives its rulebook page.
- **Both victory paths** — the Harkonnen supremacy track *and* the Atreides Secret Objective:
  track your 3 prescience markers, take testing stations, destroy settlements, and the app
  announces the winner with a proper end‑of‑game screen.
- **Your‑turn tracking (Atreides)** — action dice with the live **Desert Power gate**, prescience &
  objective, sietch reveals (with the voluntary‑reveal reinforcement rule), testing stations,
  settlement destruction, the solo Bene Gesserit rule, and a full **36‑card planning‑deck
  reference**.
- **Prescience cards** — all 16 cards. Enter the 2 you reveal at the start of the round; the app
  checks each card's requirements against the board, shows when one can be claimed (your turn for
  Action Resolution cards, the round end for End of the Round cards), enforces 2 claims a round,
  and carries out the claim: the action die, Paul or Jessica to the Regeneration Tank, the
  sietch or token reveal, the markers. At the round end you choose which unclaimed cards leave the
  game.
- **Regeneration Tanks** — both tanks are tracked: 3 slots for the Atreides, 5 for the Harkonnen.
  Named Leaders killed in battle, hit by Hunter-Seeker or Shigawire, or sent by a prescience card
  go to the leftmost slot, pushing others right. Each tank moves 1 step at the end of its owner's
  turn when that turn spent a die. Leaders who arrived during the turn and Desert Power don't move.
  Off the last slot a leader is back: Harkonnen leaders return to the AI's pool. Your turn step,
  the side menu and both sheets show the tank; the sheets can also send a leader in or take one
  out by hand.
- **Coming back after a break** — a welcome card with the scores and the next step, short rule reminders at each step (off switch in the More sheet), and a searchable **How to play** guide behind the **?**.
- **Beating the Harkonnen** — strategy tips in the More sheet, each grounded in the rules the AI follows, with the ⓘ for those rules.
- **Text size** — Small, Normal, Large or Larger in the More sheet, remembered on the device.
- **Your roll by result** — optionally enter your Atreides dice at the start of the action phase; the turn menu then offers only what they allow.
- **Keep screen awake** — More sheet toggle that stops the screen sleeping while the app is open (Screen Wake Lock).
- **Round‑by‑round battle resolver, both directions** — the AI's attacks hand off straight into the
  battle screen, and you can attack adjacent Harkonnen legions yourself (cease any round; taking a
  settlement destroys it and advances your prescience). Deployment tokens flip to units, then each
  round applies casualty priorities, **named‑leader combat strips for both sides** (all 15 leader
  cards modeled), reinforcement spending, reserve replenishment, assault costs, and the victor's
  advance per the rulebook.
- **Desert Hazards & Spice Must Flow** — official wormsign placement, Coriolis storms, and a
  harvesting panel that previews and applies the solo spice allocation, completing the round in‑app.
- **Board‑first everywhere** — the stage is the interface: tap an area to inspect or edit it, and
  every "where" is picked on the board with **only rule‑legal areas selectable** (moves respect
  sandriding, troop‑transport, and stacking room). All artwork is original: traced area shapes,
  hand‑drawn piece silhouettes, sand texture, the double‑red impassable walls.
- **One continuous setup** — a step‑by‑step flow lays out the physical board, collects the starting
  units and objective in the steps that ask for them, and ends by starting round 1; the task panel
  then drives every round, one turn and one primary action at a time.
- **Quality of life** — sticky status strip (round · phase · supremacy · dice · target ·
  prescience), undo with a full action history, toasts + sound cues for every applied action,
  dark theme, tap‑friendly steppers.
- **Persistence & install** — auto‑save, multiple named saves, JSON export/import, and a PWA
  service worker so it installs and runs offline.
- **Built to be trustworthy** — a headless, pure-TypeScript engine with more than 550 unit tests,
  plus a Playwright suite, run in CI, that plays through the real UI: every planning card and
  leader special, complete campaigns, and a phone layout.

## Experimental: the Muad'Dib bot

> **Experimental.** The mode is in the live app, but its balance is still being tested. Changes to it
> may appear first on the [beta site](https://solo.kdc.sh/dune-war-for-arrakis-beta/), which keeps its
> saved games apart from the live app's.

*Muad'Dib* is a fan-made solo mode that turns the table around: **you play the Harkonnen and a bot
plays the Atreides**. It is not an official mode. The bot follows playtest rules v0.2: each turn it
works down an eight-step priority list, from undefended settlements to saving a sietch, sandworm
strikes, pressing for the win and building up.

Choose **Play the Harkonnen (Muad'Dib, experimental)** on the opening screen, or **More → New game
as the Harkonnen**. The app deals the bot's cards, takes its turns and tells you which pieces to
move. When it needs something from the table, such as what a flipped token shows or a combat roll, it
asks and then carries on. You play your own turns by the two-player rules: move and attack on the map,
then tap the die you used.

`src/engine/muaddib/` holds the bot, its rules for all 36 Atreides planning cards, and a simulator
that plays whole games against a stand-in Harkonnen. To compare win rates across rule variants:

```bash
npm run sim:muaddib -- 100 4   # 100 games per variant, on 4 threads
```

Read the results with care:

- The stand-in Harkonnen is simplified and is not a human player, so its win rates only compare
  variants with each other.
- Some component details are **assumptions**, not taken from the rulebook: the combat die faces, the
  sietch ranks, the wormsign mix and the Atreides deployment tokens. The simulator includes variants
  that show how much each one matters.

## How it works

You play **Atreides** on the table. The app models the board state the AI rules need, then on the
Harkonnen turn it reads that state and decides their action. You keep the app and the board in sync
by tapping areas on the stage (the area sheet edits everything in place), and the **task panel**
walks you through each phase and turn — it always shows the one next thing to do.

## Getting started

```bash
npm install
npm run dev        # local dev server (http://localhost:5173)
```

Other scripts:

```bash
npm run build      # type-check + production build to dist/
npm run preview    # serve the production build
npm test           # run the engine test suite (vitest)
npm run test:e2e   # full-game Playwright suite (needs a build; CI installs its own chromium)
npm run typecheck  # tsc --noEmit
npm run screenshots # retake the README screenshots (needs a build)
```

## Tech & layout

- **React 18 + TypeScript + Vite.** No UI framework dependencies beyond React.
- `src/engine/` — the **headless, pure‑TS rules engine** (no React import); every rule is unit‑tested.
- `src/engine/muaddib/` — the experimental Atreides bot, its simulator, and `live.ts`, which plays it at a real table.
- `src/ui2/` — the board‑first UI shell (stage, task panel, setup flow, sheets, battle screen).
- `src/ui/` — shared React modules (board map, setup wizard, persistence, sound).
- `src/engine/board.ts` & `boardPositions.ts` — the 101‑area board graph and map coordinates
  (generated; see `scripts/`).

## Deployment & releases

- **Continuous deploy:** every push to `main` runs `.github/workflows/deploy.yml` (tests → build →
  publish `dist/` to Cloudflare Pages), live at **https://solo.kdc.sh/dune-war-for-arrakis**.
- **Versioned releases:** pushing a `vX.Y.Z` tag runs `.github/workflows/release.yml`, which builds,
  tests, and publishes a GitHub Release with auto‑generated notes and a zipped `dist/`. See
  [RELEASING.md](RELEASING.md) for the one‑command flow, and [CHANGELOG.md](CHANGELOG.md) for history.

## Privacy

The live app counts visits with [Cloudflare Web Analytics](https://www.cloudflare.com/web-analytics/),
which uses no cookies. Games and settings stay on your device. The beta and your own builds count
nothing: only the deploy workflow sets `CF_BEACON_TOKEN`.

## Contributing

Bug reports, rule questions and ideas are welcome: open an issue. **Please don't send code without
asking first.** The app is [all rights reserved](#copyright), so a code contribution needs an
agreement before it can be merged. [CONTRIBUTING.md](CONTRIBUTING.md) explains this, the project
layout and the dev setup.

## Status

The Mahdi companion is complete and in regular use; [CHANGELOG.md](CHANGELOG.md) lists what each
release changed. Still being tested: the experimental [Muad'Dib bot](#experimental-the-muaddib-bot).

## Disclaimer

This is an **unofficial fan companion** for solo play of *Dune: War for Arrakis*. It is not
affiliated with or endorsed by CMON, Gale Force Nine, or Herbert Properties LLC. No game art,
card scans, or components are reproduced — the board map is an original schematic and all rules
references are paraphrased for personal play. You need your own copy of the physical game.

*Dune*, *Dune: War for Arrakis*, and their characters, names, text and artwork belong to their
respective owners. Nothing in this repository claims or grants any rights to them.

## Copyright

© 2026 Ian Dela Cruz. All rights reserved.

This covers the original work in this repository: the code, the app's own text and design, and the
schematic board map. The repository is public so you can read the code and play the app, but no
license is granted to copy, modify, redistribute or sell it without written permission. Third-party
libraries and fonts keep their own licenses.
