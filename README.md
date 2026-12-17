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
The full‑viewport stage shows all 101 areas as their real traced shapes, colored by terrain with
sand‑grain texture, deep‑desert ripples, the double‑red impassable walls, air zones — and your whole
game state as **original hand‑drawn silhouettes** (troopers with stack counts, sietch arches,
settlement keeps, harvesters, sandworm maws vs wormsign ripples). The map and the task each get
their own space: a **task panel** docked beside the map (under it on narrow screens, where it folds
to a one‑line turn strip; on wide screens it tucks away to a slim rail with ›) shows the one next
thing to do; on wide screens its foot shows the round at a glance (target, harvesting sector, dice
left on both sides, reinforcements). The Harkonnen target sietch carries a crimson crosshair on the map, and the Vehicles
step names it with the round's harvesting sector. In the action phase the current turn owns
it — "Your turn · Atreides" with one primary action, then "Harkonnen turn · Roll one action die" with
the die faces. Locations an instruction names are marked on the map and kept in view, with the
piece to move ringed and an arrow to where it goes. The status ribbon tracks round · phase ·
supremacy · prescience. Harkonnen, Atreides, Log and More open everything else: on phones from the
bottom dock as bottom sheets; on wide screens as a fold‑out menu in the docked panel, between the step
and the glance. Each row shows a summary when closed (dice left, the latest log entry, the app
version) and opens to the essentials, with a link to the full sheet.

![The stage](screenshots/stage.png)

### Run the Harkonnen turn
Roll the physical action die and tap the face: the AI's directive appears as a card — the areas it
touches glow on the stage, mechanical effects apply with one tap, and attacks hand off to the battle
screen. The app counts the dice for you (they disable when the round's pool is spent).

![A directive](screenshots/directive.png)

### Battles, both directions
A full‑screen night‑palette takeover for each fight — the Harkonnen AI attacking you, or **you
attacking an adjacent Harkonnen legion**. Facedown tokens flip first, each side's units are labeled,
the dice math is explained inline (units roll; leaders convert ✴ Specials via their combat strips —
all 15 named leader cards from both sides are modeled), and the engine applies casualty priorities,
reinforcements, the sietch/settlement assault rules, and the victor's advance.

![Battle screen](screenshots/battle.png)

### Tap any area
The area sheet shows what's there and edits it in place: unit steppers, deployment tokens,
**named‑leader chips for both factions**, wormsign/sandworm tools, rule‑filtered legion moves
(legal destinations glow on the stage), and one‑tap battles against adjacent enemies.

![Area sheet](screenshots/area-sheet.png)

### Your side of the table
The You sheet tracks the Atreides: action dice (with the **Desert Power gate** computed live),
prescience dials and your Secret Objective, testing stations, sietch reveals, settlement
destruction, your **Bene Gesserit tokens** (you start with 1; Supremacy 4 and 7 add one; place one
at the start of an action phase for a 5th die that round) — and a reference for **all 36 of your
planning cards**. Take your action offers each leader's **special action** from its card
(Lady Jessica, Paul, Stilgar, Chani, Alia, …), spent for the round once used. The log is saved
with the game, so it survives a reload.
The Turn sheet mirrors it for the Harkonnen: imperium markers, the reserve, and every House
Harkonnen / Corrino card and named‑leader special, with auto‑applicable steps.

![You sheet](screenshots/you-sheet.png)
![Turn sheet](screenshots/turn-sheet.png)

### New‑game setup
The app opens on two choices: **Set up a new game** or **Try the Round 3 demo**. Setup is one
continuous flow in the task panel, beside the map: each step gives the rulebook instruction and
marks its areas on the map, and the steps that need data collect it right there — the six
settlements' starting units and your Secret Objective's three scores. Its last step, **Start
Round 1**, really starts round 1.


### Night on Arrakis
A dark theme for evening play (in the More sheet), swept for contrast across every surface.

![Dark mode](screenshots/dark-mode.png)

### Works on a phone — and installs as an app
The stage adapts its camera to the viewport; sheets and steppers are tap‑friendly. It's a **PWA**:
install it to your phone/tablet home screen and it works offline at the table.

![Mobile](screenshots/mobile.png)

---

## Features

- **Full Harkonnen decision engine** — action‑die resolution (Leadership/Strategy/Mentat/Deployment/
  House) via the solo priority cascade, shortest‑path movement with all tie‑breakers, stacking
  limits (CHOAM ban aware), the "cease attack" rule, deployment, vehicle placement, and
  planning‑card / named‑leader special abilities.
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
- **Built to be trustworthy** — a headless, pure‑TypeScript engine covered by **290 unit tests**,
  plus a **full‑game Playwright E2E suite** (desktop + phone‑portrait projects, thirteen player
  journeys, including a complete campaign
  from round 1 to victory, run on every push in CI).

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
```

## Tech & layout

- **React 18 + TypeScript + Vite.** No UI framework dependencies beyond React.
- `src/engine/` — the **headless, pure‑TS rules engine** (no React import); every rule is unit‑tested.
- `src/ui2/` — the board‑first UI shell (stage, task panel, setup flow, sheets, battle screen).
- `src/ui/` — shared React modules (board map, setup wizard, persistence, sound).
- `src/engine/board.ts` & `boardPositions.ts` — the 101‑area board graph and map coordinates
  (generated; see `scripts/`).

## Deployment & releases

- **Continuous deploy:** every push to `main` runs `.github/workflows/deploy.yml` (type‑check →
  tests → build → publish `dist/` to GitHub Pages at **https://solo.kdc.sh/dune-war-for-arrakis**). The
  custom domain is pinned by `public/CNAME`, which Vite copies into every build.
- **Versioned releases:** pushing a `vX.Y.Z` tag runs `.github/workflows/release.yml`, which builds,
  tests, and publishes a GitHub Release with auto‑generated notes and a zipped `dist/`. See
  [RELEASING.md](RELEASING.md) for the one‑command flow, and [CHANGELOG.md](CHANGELOG.md) for history.

## Contributing

Contributions welcome — see [CONTRIBUTING.md](CONTRIBUTING.md) for the project layout, dev setup,
and conventions (game rules live in the tested pure‑TS engine; the UI stays rules‑free).

## Status

**v1.0.0** — the board‑first interface is the app: the full Harkonnen AI, battles in both
directions, both victory paths, all 4 planning decks and 15 named‑leader cards modeled, dice
accounting for both sides, guided onboarding, and a CI‑run end‑to‑end suite that plays complete
campaigns through the UI. Next up: a configurable human‑like Harkonnen AI with difficulty levels
(see `PLAN.md`).

## Disclaimer

This is an **unofficial fan companion** for solo play of *Dune: War for Arrakis*. It is not
affiliated with or endorsed by CMON, Gale Force Nine, or Herbert Properties LLC. No game art,
card scans, or components are reproduced — the board map is an original schematic and all rules
references are paraphrased for personal play. You need your own copy of the physical game.
