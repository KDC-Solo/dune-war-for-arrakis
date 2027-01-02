# Changelog

All notable changes to this project are documented here. Format loosely follows
[Keep a Changelog](https://keepachangelog.com); versions follow [semver](https://semver.org).

## [1.50.3] — 2027-01-02

### Changed
- **The app's title says it is unofficial**, in the browser tab and in search results, with a short
  description: a free fan-made app, and you need the board game.

## [1.50.2] — 2026-12-31

### Added
- **Visit counts for the live app**, with Cloudflare Web Analytics: no cookies, and your games and settings
  stay on your device. More → "Copyright, credits and privacy" says what it sees.

## [1.50.1] — 2026-12-31

### Added
- **Copyright and credits.** More → bottom, in both modes: who owns the app, that the Dune names, text and
  art belong to their owners, and the libraries and fonts used. The opening screen has a short version.

## [1.50.0] — 2026-12-31

### Added
- **You choose for the Harkonnen when their options are equal.** The rulebook says: when several options
  meet the criteria, take the one that helps *you* most (p37, "If you can, you choose"). "You choose"
  on their turn lists the options: which legion moves or attacks and where to, where vehicles go, which
  leader deploys, and the "of your choice" on their cards and leader specials. Easy and the fan-made
  opponents still pick what an Action die does themselves.

### Fixed
- The app had this rule backwards: it picked for the Harkonnen, on cards usually what was best for them.
- Cards with "of your choice" now follow the criteria of the matching action (p40): new or better units
  go to the legion closest to a sietch, other effects as close as possible to the Target Sietch.
- Any legion strong enough may attack your legion, not only the strongest one next to it.
- A sietch whose rank the app can't see is no longer quietly treated as the lowest: it is offered as a
  choice, and you can look at the token.
- The Family Atomics on your own legion: you choose the area it goes to.

## [1.49.0] — 2026-12-31

### Added
- **A battle tells you what to change on the table.** After each round it lists the figures both sides
  lose, and at the end everything that moves: the winning legion, garrison tokens, a destroyed sietch or
  settlement, markers, leaders to the Regeneration Tank and the new Target Sietch. A retreat too.
- **Tap a battle in the log** ("What changed") to see both legions before it, the losses of each round
  and what was left. Battles fought before this version have no such list.
- **You choose your own losses** (p26). The app suggests some; "Choose others" changes them and checks
  that they match the Hits. "Change the dice" goes back when a result was mistyped.

### Fixed
- **Your Elites and Fedaykin died too easily.** One Hit removed the figure; by the rules it becomes a
  Regular (p26), or is removed only when no Regular figure is left (FAQ).
- Attacking a settlement, the Hit for another round is now taken before the dice are counted, and you
  see it and may cease instead.
- When both legions are destroyed nobody wins, so the sietch stands (p26–27).

## [1.48.0] — 2026-12-30

### Added
- **Difficulty: Easy, Normal or Hard** (opening screen, and More → Harkonnen difficulty). "What is the
  difference?" compares the levels line by line. **Hard is the official Mahdi rules to the letter** and
  the default, also for a game in progress. Normal is how the app's Mahdi played until now, Easy is the
  old Recruit. Bashar, Baron and Mentat are now under "Fan-made opponents".

### Changed (Hard follows the rulebook)
- A Strategy or Leadership die moves **2 different legions**, not 1 (p17–18, p39).
- A legion **flies 2 areas** when an ornithopter is available and that gets it closer to the target. At
  most 1 ornithopter a turn, counting cards and attacks too (p40–41).
- Only legions with more Combat Power than the target sietch's defenders march; if none has, they head
  for the nearest sietch they can beat (p40). Two legions next to the target merge there only when that
  makes a stronger one.
- The House die applies **both** effects: upgrade 2 units, then place a harvester and an ornithopter
  (p40). The instruction names the exact places.
- A tie in Combat Power is settled by the individual units (p39).
- The fan-made opponents also move 2 legions a die and take both House effects.

### Fixed
- On every level, a Leadership die moves only legions with a Leader (p39).

## [1.47.2] — 2026-12-30

### Fixed
- **An attack ordered by a Harkonnen card or leader special can't be missed any more.** It was only a
  line of text in the card's steps, and an attack from 2 areas away could not be opened at all. Now the
  panel says "Now fight it" with a To battle button (Surprise already ticked), and the next card waits.
- "Move and attack" first walks up to the sietch when that puts the legion next to it, instead of
  spending an Ornithopter ("only if necessary", p39).
- **Spies All Over Arrakis** looks as close to the Target Sietch as possible (p40), not at the biggest
  stack of tokens.

## [1.47.1] — 2026-12-30

### Fixed
- **Closing the battle screen cancels the attack.** The app spent your die and ended your turn as soon
  as you tapped the target. Now the die goes with the battle's result: close the screen before that and
  you are back to choosing an attack. If you already entered rounds, it asks first.
- Closing a Harkonnen battle keeps their attack to resolve, and their ornithopter. Before, both were lost.
- Opening a sandworm for a Desert Power attack no longer ends your turn until the attack is applied.
  Targets with facedown tokens glow too, so you can reveal them first (p42).

## [1.47.0] — 2026-12-30

### Added
- **Move in or stay after a won attack** (p26). The app always moved your legion in. Now you choose,
  and it warns you when moving in would leave a sietch undefended.

### Fixed
- **Your legions can attack by sandriding** (p23–24), not only move: across any number of consecutive
  wormsigns and sandworms, onto a legion or settlement next to the last one. This works from your turn,
  the area sheet and cards, and the advisor counts it too.

## [1.46.1] — 2026-12-30

### Fixed
- **The Family Atomics**, when a legion stands on the area that is hit (p8, p29):
  - it is no longer pushed into an enemy settlement or sietch, which is not a free area;
  - it may join a friendly legion if both fit the stacking limit. Before, a legion with only friendly
    legions around it was destroyed;
  - a destroyed Harkonnen legion returns to the reserve, and Named Leaders of both sides go to the
    Regeneration Tank. The app lost track of them;
  - pushed onto a wormsign, a Harkonnen legion flips it at once (p30).
- No "Prescience 8" alert once the Atomics have already gone off.

### Tests
- The Atomics are covered from the detonation to what follows: the three tokens, storms and sandworms
  on the settlements they open, undo, reload, and the Muad'Dib bot.

## [1.46.0] — 2026-12-30

### Added
- **A welcome back.** After more than 3 hours away, the app shows how each side wins with the current
  scores, what happened last and what to do now.
- **Step reminders.** Each step shows its 2 or 3 key rules the first time you reach it, then folds to
  one line. Turn them off in **More → Rule reminders**.
- **A How to play guide**, behind the **?** at the top of every screen: who wins, the round, the dice,
  moving, battles, the desert, and a search through every rule note. Both modes have their own.
- **The six markers look like the pieces on the table.** CHOAM (yellow arrow), Spacing Guild (black
  arrow), Landsraad (light blue arrow), Kwisatz Haderach (green eye), Sand Dwellers (orange diamond)
  and Jihad (red banner) are drawn wherever they are named.
- **Retreat in the Mahdi battle screen.** When the Harkonnen attack and go on after a round, you may
  retreat instead (p41). The app lists the legal areas.

### Changed
- Spice Harvesting says where each imperium marker goes in words, and the Harkonnen sheet says what
  each active Ban does. You can correct a Ban there by hand.

### Fixed
- **A Ban now starts for every imperium marker that moves down** (p21), not only on the bottom row.
  The Mahdi mode was missing Bans against the Harkonnen.
- **In the Muad'Dib mode you may retreat from a settlement** the bot attacks (p24, p26). The app
  said you could not.

## [1.45.0] — 2026-12-30

### Added
- **Experimental: play the Harkonnen against Muad'Dib.** A fan-made solo mode (not an official one):
  you play the Harkonnen and the app plays the Atreides, following playtest rules v0.2. Choose
  **Play the Harkonnen** on the opening screen, or **More → New game as the Harkonnen**. The balance
  is still being tested. The Mahdi mode plays by the same rules as before, and saved games carry over.

### Changed
- **One look in both modes.** Steps show whose turn or which round it is, then what to do. Cancel and
  Dismiss are quiet buttons, the main button comes last, and the three Prescience markers have the
  same colours everywhere.
- **Game terms are written one way**, such as legion, sietch and Planning card.
- Small buttons respond to a larger area around them, and a new step starts at its top.

### Fixed
- The button that hides the side panel no longer covers the step's heading.

## [1.44.0] — 2026-12-26

### Fixed
- **Harkonnen cards no longer place figures in a destroyed Settlement** (p27). Arsunt Legion,
  Polar Cap Factories, Carthag, Forced Recruitment, Hard Times and the Baron's Personal Guard kept
  placing units there, even on top of your own legion. The step now says the Settlement is
  destroyed and to skip it, with an ⓘ for the rule; the rest of the card still happens.
- **A Leader is no longer placed on his own** when the reserve has no Unit left to go with him; the
  step says to skip the Leader.

## [1.43.0] — 2026-12-17

### Fixed
- **Undo after your action gives the die back.** Finishing an action saved two undo steps: the
  action, then an invisible "Harkonnen turn" hand-off. The first Undo only took back the hand-off,
  so nothing seemed to change and the die stayed spent. One Undo now takes back both, and the same
  goes for the Regeneration Tank step after a Harkonnen action.

## [1.42.0] — 2026-12-17

### Fixed
- **Stacking limit after a token reveal** (p42): flipping Harkonnen deployment tokens could leave
  a legion above 6 units, because 1 token counts as 1 unit but can show 2–3 figures. The excess
  now comes off at once, lowest Combat Power first (Regulars, then Elites, then Sardaukar), back to
  the reserve. The reveal form warns before you confirm, and the log names what came off.
- **Cards that place units in a full settlement** (e.g. Polar-Cap Factories, p13) trim the same
  way, and the step text says which figures to take straight back off the board.

## [1.41.0] — 2026-12-17

### Changed
- **Playing a Planning card: "Pay with which die?"** is now a labelled radio list under the card
  text — each result you still hold, with how many (×2), the chosen one highlighted. It defaults
  to your most plentiful result and keeps House for last. Without your roll entered, a line says
  any die pays and how to enter the roll. (The old picker had no label and didn't show which die
  was chosen.)

## [1.40.0] — 2026-12-17

### Added
- **The Family Atomics** (rulebook p28–30). Once a Prescience marker reaches step 8, "Detonate the
  Family Atomics" is a free action in your turn menu (no die, your turn goes on); **Our Family
  Atomics** detonates them at step 4+, and once they're detonated the card offers its 2 Desert
  Power actions instead. Pick the token: its Mountain area becomes Desert for the rest of the game
  (wormsigns, sandworms, Harvesters, storms; a ☢ mark on the map), and Hagga Basin / Imperial Basin
  / Arrakeen become exposed to Coriolis storms and sandworm attacks as printed. A Harkonnen legion
  there goes where you tap; yours goes where the Mahdi pushes it — destroyed if no free area.
- **Kitab al-Ibar**: tap a Sietch, then an empty Desert area next to it — the Sietch and your
  legion move; the Target Sietch follows, and its Tactical card still finds it later.
- **The Voice** (solo house rule): the card shows that the discard becomes "discard the top
  Reinforcements card", with a button for it and an ⓘ explaining why.

## [1.39.0] — 2026-12-17

Harkonnen card audit (group 2): every House Harkonnen and Corrino Ally card and the named-leader
specials checked against their printed text. New tests (src/engine/harkonnenCardsText.test.ts)
set up a board for each card and check the result against the card.

### Fixed
- **"Place <named leader>" now relocates a leader who is already on the board** (rulebook p18,
  Deploy vs Place — only the Regeneration Tank is off-limits). Before, Baron's Personal Guard
  said to *skip* the Baron, and Mudir-Nahya, Rage Overcame Shaddam IV (A/B/C) and "I Decide What
  Best Serves His Majesty" left the move to you; the app now moves him and keeps the board in step.
- **Seek Out the 'Mahdi'** is enforced: on your next Action turn Paul's legion can't move or
  attack and Paul isn't offered for deployment (a note says why). It clears when that turn ends.

## [1.38.0] — 2026-12-17

Atreides card audit, batch 2: the cards that had no shortcut now do their part in the app.

### Added
- **Fremen Rockets**: tap one of your legions for the Sector, enter the hits from 3 Combat dice,
  and remove that many Harkonnen Vehicles in that Sector or a connected Air Zone.
- **Captured Ornithopter**: pick the Ornithopter (it leaves the board), tap a Harkonnen legion in
  a connected Sector, enter the hits — casualties follow the Harkonnen order and go to the reserve.
- **Grandmother of a Storm**: rolls Coriolis storms right away (same entry as Desert Hazards).
- **Tested with the Gom Jabbar**: enter the second Secret Objective — completing either wins.
- **Fear Is the Mind-Killer**: attach it to a revealed Prescience card; claiming that card reminds
  you to advance any marker 2 more steps; it's discarded at the End of the Round.
- **Eyes of Ibad**: attach it to a revealed Prescience card; that card stays revealed in its own
  slot, round after round, until you claim it.

### Not yet
- **Our Family Atomics** and **Kitab al-Ibar** change the board itself (terrain, a Sietch's
  position) — still resolved on the table.

## [1.37.0] — 2026-12-17

Atreides Planning cards checked against their printed text (batch 1 of the card audit). A new
test suite (e2e/atreides-cards.spec.ts) plays each card and checks the board against the card.

### Fixed
- **"Move OR attack" cards** (War Plan, Battle Language, Voice from the Outer World): using one
  option now closes the other.
- **Voice from the Outer World**: the move / Surprise Attack is limited to Paul's legion ("this
  Legion").
- **Smugglers (A/B/C)** and **Alia**: only the branch that applies is offered — "Gurney enters
  play" or "If Gurney is already in play", Alia entering or already in play. The branch is fixed
  when the card is played.
- **Wild Maker**: its Desert Power special is offered only once a Shai-Hulud card brought it into
  play.

### Added — tap-to-apply card shortcuts
- **Shai-Hulud**: places the Wild Maker (it enters play, spent); once in play, move / attack with it.
- **Wall of Sandworms**: only empty Desert areas next to another Sandworm glow.
- **Thumpers**: 2 Sandworms in empty Desert areas next to your legions.
- **Death Commandos**: tap legions to turn 2 Elites into 2 Fedaykin.
- **Crysknife** / **Alia** (in play): send an enemy Named Leader to the Regeneration Tank
  (Crysknife: only next to your Fedaykin legion).
- **Smugglers (C)** (Gurney in play): remove 2 Harvesters in Gurney's Sector.
- **Dust Chasms**: remove 2 Deep Desert Harvesters in one Sector.
- **Sandtides**: move an enemy legion in a Desert area to an empty adjacent area.
- **Bill of Particulars**: move 1 Imperium marker 1 step down (no Ban).
- **Stillsuits**: swap all Deployment tokens between 2 Sietches.
- **Cielago's Piping Message**: only Sietches within 2 areas of a Harkonnen legion glow.

## [1.36.0] — 2026-12-17

### Fixed
- **War Plan** now gives you +1 Combat die in every round of the battle it starts ("If a battle
  starts, gain 1 Combat die during each battle round"), still capped at 6. An attack from the
  card ticks it on the battle screen; the box can also be ticked by hand for an attack you started
  another way.

## [1.35.0] — 2026-12-17

### Fixed
- **Coriolis storms** say how many dice to roll: 2 Combat dice for each exposed Harkonnen legion
  (rulebook p20), with what swords and ✴ do there. Each legion now takes at most 2 results in
  total (it allowed 2 swords and 2 ✴).

## [1.34.0] — 2026-12-17

### Fixed
- **Harkonnen card and leader placements never fall short silently.** When a step asks for more
  units than the app's reserve holds (e.g. Baron's Personal Guard: 2 Elites with the Baron), the
  step now says how many the app counts and to place only those — before, it quietly placed fewer
  while the text still said 2, so the table could end up with figures the app never placed.

## [1.33.0] — 2026-12-17

### Changed
- **House upgrade directive** shows how many Elites the app counts in the Harkonnen reserve, and
  what to do if your box has fewer: upgrade only as many as you have, then fix the legion on the
  board that holds the Elites the app doesn't show.

## [1.32.0] — 2026-12-17

### Added
- **Enter your Atreides roll** at the start of the action phase (optional — "Skip" keeps the old
  dice count). The turn menu then opens only the actions your dice allow: Move/Attack need a
  Strategy die, Move with leaders/Surprise attack a Leadership die, Deploy a Deployment die, Draw
  2 cards a Mentat die, a leader special its card's result — a House die stands in for any of them
  (p17–18). Playing a card or "Other" asks which die you spent. Max 2 dice per result (p17).
- The **Bene Gesserit token** then goes on one of the results with the fewest dice (p33).
- The You sheet shows your unused dice by result, with **Edit roll** / **Stop tracking results**;
  the side menu shows "Dice left".
- **Reports of Traitors** (Harkonnen card) discards your unused House die by itself when your roll
  is entered, or says it has no effect when you hold none.

### Fixed
- **Hieregs** places 1 Regular in each of **2** different empty Desert areas: the place step now
  stays open for the second area instead of completing after the first.

## [1.31.0] — 2026-12-17

### Added
- **Keep screen awake** (More sheet): while the app is open the iPad / computer won't dim or
  lock. Uses the browser's Screen Wake Lock (iPadOS 16.4+; in a home-screen app iPadOS 18.4+);
  it's re-taken when you come back to the app. Remembered on the device; hidden where the
  browser can't do it.

## [1.30.0] — 2026-12-16

### Fixed
- **A Harkonnen victory that advances onto a wormsign** now opens that area at once so the token
  is revealed and resolved (rulebook p30, "even if it advances after a victorious battle"); a
  Sandworm then makes the legion retreat or attacks it. Before, the reveal was only mentioned.
- **Battle results show their notes** (and keep them in the log): who takes the area, Supremacy
  from a destroyed sietch, a new Target Sietch, garrison tokens, testing stations, leaders sent
  to the Regeneration Tank. The battle screen had been dropping them.

## [1.29.0] — 2026-12-16

### Fixed
- **Surprise Attack** adds 1 Special result to the attacker's first-round roll (rulebook p24), not
  an extra Combat die. The battle screen adds that Special for you (enter only the dice), a Leader
  turns it into hits/shields, and an opposing Sardaukar or Fedaykin can cancel it. The ⓘ explains it.

## [1.28.0] — 2026-12-16

### Changed
- **Lady Jessica / Reverend Mother Jessica special:** after the special is taken, the card picker
  opens straight away ("draw first, then pick the card you play"; no extra die). Before, it waited
  behind a "play 1 Planning card" button that was easy to miss.

## [1.27.0] — 2026-12-16

### Fixed
- **Harkonnen moves into a full legion.** A legion's next step could be an area whose Harkonnen
  legion was already at the stacking limit; the move was shown but moved nothing. Full areas are
  no longer a step, and when the legion closest to the target can't move, the next one in the
  movement order moves instead (p13, p40–41).
- **Sardaukar Disguised and Sardaukar Pogrom** pick the legions to move by the movement criteria
  (closest to the Target Sietch first), skipping any that can't move, instead of the first ones
  in the list. Before, Sardaukar Disguised could send the Arrakeen and Carthag legions into a
  full Broken Land and nothing happened.
- **Harkonnen figure counts match the box** (rulebook p4): 24 Regular, 12 Elite, 8 Sardaukar and
  6 Bashar Leaders, not 16 / 8 / 8 and 2. Saved games are topped up when they load (the reserve
  holds every figure not on the board). A revealed token no longer adds a Bashar the reserve
  doesn't have.

### Added
- **Exported games include the log**, and importing a file brings its log back.

## [1.26.0] — 2026-12-16

### Added
- **Text size** setting in the More sheet: Small, Normal, Large or Larger. It scales the text in
  the panels, sheets and rule popups, and is remembered on the device (an iPad home-screen app
  has no Safari text-size menu).

### Changed
- The ⓘ rule popups now follow the text size (their fixed pixel sizes became rem).

## [1.25.0] — 2026-12-16

### Added
- **Beating the Harkonnen** tips in the More sheet: seven collapsible tips for the Mahdi solo
  game (sietch defence, starving their spice, reveals, settlement raids, counter-attacks, the
  Supremacy clock, Named Leaders). Each tip names its rulebook pages and opens the ⓘ of its rules.
- Two new ⓘ rules: "When the Harkonnen attack" (p39) and "Where Harkonnen harvesters go" (p38).

## [1.24.0] — 2026-12-16

### Added
- **Regeneration Tanks for both factions** (rulebook p27, FAQ 3.1).
  - Sietch Tabr has 3 slots and Giedi Prime 5. A Named Leader removed from the board goes to the
    leftmost slot. If it is taken, that leader moves 1 step right and can push the next one.
  - The app moves each tank at the end of its owner's Action turn when that turn spent a die or a
    Bene Gesserit token. Desert Power turns don't move it, and neither do leaders who arrived
    during the turn. Arrivals during the opponent's turn count as already in.
  - A leader moved off the last slot is back. Harkonnen leaders return to the pool the AI deploys
    from, and your leaders show as "Back from the Regeneration Tank".
  - Leaders reach the tank automatically from battles (both sides), Hunter-Seeker, Shigawire,
    and Paul Drinks the Water of Life or Our New Sayyadina.
  - Paul-Muad'Dib and Reverend Mother Jessica replace Paul Atreides and Lady Jessica in the tank,
    keeping the same slot.
  - The tank shows in your turn step, the side menu (Atreides), the Atreides sheet and the
    Harkonnen sheet. Each slot shows its leader, and the Harkonnen leader list shows the slot. Both
    sheets can send a leader in or take one out to fix a mistake. ⓘ explains the rule.
  - The area editor won't put a leader on the board while they're in the tank, and a leader
    there has no special action.

### Fixed
- Harkonnen Named Leaders who went to the tank never came back. They now return to the pool when
  they leave the last slot.

## [1.23.0] — 2026-12-11

### Added
- **Prescience cards.** All 16 cards are in the app, read from your photos of the cards.
  - **Start of the round:** the vehicles step asks which 2 prescience cards you revealed. You can
    add a 3rd one kept in play by Eyes of Ibad. The Atreides sheet can change them at any time.
  - **Live checks:** the app checks each revealed card's requirements against the board, such as
    legions in 3 Mountain areas, Paul and Jessica in the same sietch, or Jessica in a sector with
    no Harkonnen legion. It says what is met or what is missing.
  - **Your turn:** Action Resolution cards are listed in your turn step. When one can be claimed,
    the step opens fully, even on phones. Cards that need an event (an attack, a sandride, 2
    destroyed Harvesters) are claimed when it happens.
  - **Claiming** applies the card: it spends the action die and passes the turn (Paul Drinks the
    Water of Life, The Tahaddi Challenge, Our New Sayyadina), moves Paul or Jessica off the board
    to the Regeneration Tank, removes a Naib or a deployment token, or reveals a sietch or 2 of
    your tokens. A voluntary reveal adds a Harkonnen reinforcements card, unless the Spacing Guild
    ban is active. Then it advances the markers.
  - **Limits:** 2 claims per round, from either phase. Each card is claimed only in its phase and,
    for cards that cost a die or act on the board, on your turn.
  - **Round end:** the reminder lists the revealed cards with their checks and Claim buttons. You
    tick which unclaimed cards leave the game; claimed and ticked cards are not offered again.
  - The Atreides row of the side menu shows how many cards are ready to claim.

## [1.22.0] — 2026-12-11

### Added
- **The round-end step reminds you to check your End of the Round prescience cards** before you
  start the next round: claim any whose requirements are met (max 2 claims per round, counting any
  from the action phase). Then advance your markers, since your Secret Objective is checked right
  after. A button opens the Atreides sheet with the prescience dials, and an ⓘ explains the claim
  timing (rulebook p28 and p16, FAQ 3.1). The same ⓘ sits next to the prescience dials. On phones
  the round-end step now opens in full so the reminder is not folded away.

## [1.21.0] — 2026-12-11

### Changed
- **On wide screens the Harkonnen, Atreides, Log and More buttons moved from the bottom bar into
  the side panel**, between the current step and Round at a glance. Each is a row that folds open
  in place, one at a time:
  - **Closed**, a row shows a summary: dice left on each side, the reinforcements deck, the latest
    log entry, and the app version under More.
  - **Harkonnen** opens to the dice spent this round, the reserve and each named leader's status.
  - **Atreides** opens to your dice counter, Desert Power and your Bene Gesserit tokens.
  - **Log** opens to the last 5 entries and Undo.
  - **More** opens to Undo, Save game, Export game and the version.

  Every row links to its full sheet. The current step always keeps its room: Round at a glance
  shrinks first. Tucking the panel away with › brings the bottom bar back. Phones keep the bottom
  bar.
- **Round at a glance no longer lists the last few events.** The Log row in the menu shows them.

## [1.20.0] — 2026-12-10

### Added
- **Your leaders' special actions (p18–19).** Take your action → **Leader special** lists each
  Atreides leader with its die result and the special printed on its card:
  - **Lady Jessica** (Mentat): draw 1, then play 1 card
  - **Reverend Mother Jessica** (Mentat): draw 2, then play 1 card
  - **Paul Atreides** (Leadership): place Paul, then move 2 legions with a Leader
  - **Paul-Muad'Dib** (Leadership): Desert Power, then move or surprise attack
  - **Stilgar** (Strategy): move 3 legions
  - **Chani** (Deployment): draw 2 tokens, deploy 1 with a Leader
  - **Alia** (House): discard 1 unused Harkonnen die if you have fewer, then play 1 card

  Choosing one spends the die, flips the card for the round and gives its board shortcuts (e.g.
  "Then, play 1 Planning card (no die)"). A leader not on the board, in the Regeneration Tank or
  already spent this round is shown but unavailable. The **Wild Maker**'s special (place 1
  Sandworm) is under Desert Power. Spent cards flip back at the start of the next round.
  ⓘ explains the rule.

### Fixed
- **The Your action menu was cut off** in the docked panel. A height limit left over from the
  old floating guide clipped long lists.

### Checked
- **The Harkonnen leader specials match their cards**, including the solo changes for Thufir
  Hawat and Gaius Helen Mohiam (p42) and the bot's "use the special whenever possible" (p40).
  No change needed.

## [1.19.1] — 2026-12-10

### Fixed
- **Battle Language caps the Harkonnen at 4 dice in the first round.** The card ("in the first
  round, your opponent cannot roll more than 4 Combat dice") wasn't applied, so the battle screen
  could ask for 5 or 6 Harkonnen dice.
  - **Applying it:** a Battle Language attack ticks the cap automatically. In round 1 of any
    attack you make, a **Battle Language played** checkbox can also set it by hand, even after
    the dice counts show.
  - **What it covers:** units, stronghold rank and reinforcement discards all count toward the
    4. The bot discards only enough cards to reach it (e.g. 3 Elite + 1 card, not 2).
  - **From round 2:** the usual top-up toward 6 applies again. ⓘ explains the rule.

## [1.19.0] — 2026-12-10

### Added
- **Bene Gesserit tokens are supported (p33).**
  - **Your tokens:** the app counts them. A new game starts you with 1 (setup step 16), and
    Supremacy 4 and 7 each add one from the reserve automatically.
  - **Placing one:** on your first turn of an action phase, the task panel offers **Place Bene
    Gesserit token** (also in the Atreides sheet). It reminds you which slot it goes on, the result
    with the fewest of your dice.
  - **The extra die:** the token counts as a 5th die for the round everywhere dice are counted:
    dice left, the round summary, and the Desert Power gate.
  - **Round end:** a token never used (a die left over at round end) comes back to you.
  - The Atreides sheet has a Held stepper for corrections. ⓘ cites p33, p14 and p10.

### Fixed
- **"Done on the table" no longer charges a die for Desert Power.** Desert Power takes your turn
  but spends no die. When it's available, the button now asks **Desert Power · no die** or **Used
  a die** instead of always spending one. Before this fix, a Desert Power done by hand left you a
  die short.
- **The log survives a reload.** It's saved with the game, up to 500 entries, and cleared by a
  new game or load. Undo history still starts fresh after a reload.

## [1.18.0] — 2026-12-10

### Added
- **The docked task panel uses its spare room.** On wide screens a short step used to leave the
  panel mostly empty. A **Round N at a glance** block now sits at the foot of the panel. It shows:
  - the target sietch (ⓘ) and the harvesting sector, both as map links
  - your action dice left and the Harkonnen dice left
  - the reinforcements deck size
  - the last 3 things that happened, with a **Full log →** link

  A long step scrolls above the block. Narrow screens leave it out so the map keeps the room.
  It's hidden during setup and once the game is won.

## [1.17.1] — 2026-12-10

### Fixed
- **Place names wrap like the sentence around them.** A long area name in an instruction (e.g.
  "Desert by Gara Kulon & Shield Wall") no longer breaks inside its own box and pushes the full
  stop onto a line of its own. Tapping a name still pans the map to it, and it can be reached
  with the keyboard.

### Security
- **All 17 dependency advisories cleared** (`npm audit`: 0 vulnerabilities). They were all in
  build-time tools (Vite, Vitest, the PWA plugin and their dependencies), not in the app itself.
  Vite is now 6.4.6 and Vitest 4.1.12. workbox-build's latest release still pins a vulnerable
  `glob`, so an npm override gives it the patched `glob` 15, whose `globSync` call is unchanged.
  The service worker's precache list is identical.

## [1.17.0] — 2026-12-10

### Added
- **The docked task panel can be tucked away.** On wide screens (900px and up) the › button in
  the panel's corner hides it to a slim rail on the right edge, and the map takes the room. The
  rail keeps the current step's title (in the turn's colour) and flashes when the step changes;
  tap it to bring the panel back. The choice is remembered. Narrow screens keep the fold-down
  turn strip.
- **The Vehicles step names the round's tactical cards.** Both cards are drawn faceup (p37), so
  the panel now says which sietch the Harkonnen are targeting and which sector they harvest, with
  map links and the ⓘ rule.

### Changed
- **The target sietch has its own map marker.** It's now a steady crimson crosshair around the
  sietch, not a gold dashed ring that looked like the (gold, animated) instruction marks.

## [1.16.0] — 2026-12-10

### Changed
- **The current turn owns the interface.** The action phase no longer shows "roll the Harkonnen
  die" in the headline while the fine print says you go first. It opens on **Your turn ·
  Atreides** with one primary action, **Take your action**. Once you've recorded your action (or
  tapped **Done on the table**, or **Pass** with no dice left), it switches to **Harkonnen turn ·
  Roll one action die** with the die faces. Resolving that die hands the turn back to you. Once
  the Harkonnen resolve their last die, it says **Action phase over** and "Actions done" becomes
  the primary step; until then it's a quiet side door. Turn order follows p17 and solo p38 (ⓘ).
  "← Back to my turn" undoes a mis-tapped hand-off.
- **Setup is one continuous flow.** The app opens on **Set up a new game** or **Try the Round 3
  demo**. The new-game flow runs in the task panel beside the map, one rulebook step at a time.
  The settlements step collects the six settlements' starting units, and the objective step
  collects its 3 scores; Next waits until they're entered. The last step's **Start Round 1**
  really starts round 1 (no separate "Begin round 1"). The old guided-setup wizard and the
  "Game setup" sheet are gone. More → **New game** and **Round 3 demo** start either path.
- **The map and the task get their own space.** On wide screens (900px and up) the task panel is
  docked beside the map; on narrow screens it sits under the map and folds to a one-line **turn
  strip** (whose turn + the one action: "Take your action", or the 5 die faces). The panel's
  colour says whose turn it is. It never covers the map, and it replaces the draggable floating
  guide.
- **Instructions point at the board.** Locations an instruction names are marked on the map (gold
  dashed outline) and kept in view while you act. Examples: a Harkonnen move or attack, a
  deployment, the harvesters to place, the wormsigns and storm targets, the sietches,
  settlements and stations in setup, and the settlement row you're entering. The piece to move is
  ringed in its faction's colour, with an arrow to where it goes. The same ring marks the legion
  you're moving, and your attacker once picked.
- Toasts show at the top, under the map controls, so they never cover the panel's buttons.

## [1.15.3] — 2026-12-06

### Fixed
- **No stray vertical scrollbar in the guide's panels either.** The ⓘ's enlarged tap area
  also reaches 11px below the button, so an ⓘ at the bottom of a panel (e.g. the Coriolis
  storms step) made the panel scroll a few pixels. Scrolling guide panels now keep hidden room
  for the tap area at their edges, without moving the layout.
- The storms step's ⓘ no longer stretches into an empty full-width bar under "Apply storms".

## [1.15.2] — 2026-12-06

### Fixed
- **No more sideways scrollbar in the guide's phase panels.** The ⓘ rule button's enlarged
  tap area poked a few pixels past the panel's right edge (e.g. on the Vehicles panel's
  start-of-round cards row), so the panel could scroll sideways. The guide panels now clip
  sideways overflow; the ⓘ is just as easy to tap.

## [1.15.1] — 2026-12-05

### Fixed
- **Worms, harvesters and other pieces stay inside their areas on the map.** Pieces used to sit
  at fixed offsets from each area's centre, so in narrow areas (passes, mountain strips, thin
  desert wedges) a worm or harvester landed on or past the border and looked like it belonged
  to the next area. Each piece now starts at its usual spot and, if that would cross the
  outline, overlap the area's name or another piece, moves to the nearest spot that fits.
  Only the pieces an area actually holds take up room.

## [1.15.0] — 2026-12-05

### Added
- **"Your action": Atreides turns are now tap-first.** During the action phase the guide has a
  **Your action** button (with your dice left). Pick what your die does and the board glows only
  the legal taps. The die is counted automatically when you record something: Cancel before
  then and nothing is spent.
  - **Move** (Strategy, 2 different legions) and **Move with leaders** (Leadership): tap a
    glowing legion, then its destination. The second move can't reuse the first legion.
  - **Attack** / **Surprise attack** (Leadership): tap your legion, then the glowing target.
    The battle screen opens, with Surprise already ticked for a surprise attack.
  - **Deploy**: pick Naib or a named leader, then tap a glowing sietch. 1 Deployment token and
    the leader are placed.
  - **Draw 2 cards** (Mentat) and **Other — just spend a die**, for anything you resolve by hand.
  - **Desert Power** (no die, offered when you have fewer unused dice): place 2 wormsigns on
    glowing desert areas, move 2 sandworms (up to 2 desert areas into an empty one, p31), or
    tap a sandworm to attack.
  - **Play a card**: pick the card and play it (1 die), and its shortcuts appear. For example
    War Plan offers Move a legion / Attack, Battle Language offers Move a legion with a Leader /
    Surprise attack, Usul offers Desert Power / Then play 1 Planning card (free, no die), Hieregs
    and Smugglers offer Place pieces (tap a glowing empty desert area and its Atreides editor
    opens), and Cielago's Piping Message places a Deployment token on a tapped sietch. Used
    shortcuts tick off. Cards with nothing to tap say so.
- **Move part of a legion.** While choosing a destination, steppers set how many Regulars,
  Elites, Fedaykin/Sardaukar, tokens and leaders go. The rest stay behind. Leaders can't go
  alone. This works for Harkonnen moves you make by hand too.

## [1.14.0] — 2026-12-05

### Changed
- **Game setup is now mandatory before round 1.** Starting a new game (from More or the
  victory screen) opens a **Game setup** sheet asking for both things setup requires: your
  Secret Objective's 3 target scores (setup step 14, p15) and the figures shown by each
  settlement's flipped Harkonnen Starting Deployment tokens (step 6, p14). "Begin round 1" stays
  locked until both are saved. Until then the guide reads "Finish the game setup", with a
  "Game setup →" button. Before this, only the guided setup asked for the starting units; a quick
  new game left all 6 garrisons as facedown tokens, so the bot planned with guesses instead of
  its real units. The objective box in the guide could also be skipped. The guided setup still
  asks for both, and anything skipped there is asked again in the Game setup sheet. ⓘ explains
  the rule.

## [1.13.0] — 2026-12-05

### Changed
- **New app icon and favicon.** A sandworm rises against the sun at dusk over the dunes, in
  the app's crimson, spice and sand colours. The home-screen icon is full bleed, the Android
  maskable icon keeps the worm inside the safe zone, and the favicon is a simplified close-up
  (including an SVG favicon) that stays readable at 16px. An opaque 180px
  `apple-touch-icon.png` is new; iOS used to scale the 192px icon. The artwork's source is
  `assets/icon/generate.py`.

## [1.12.0] — 2026-12-05

### Added
- **Full screen.** A full-screen button at the right end of the top bar (and a "Full screen"
  row in More) puts the app into true full screen through the Fullscreen API, hiding the iPad
  status bar. iPadOS ignores the manifest's `display: fullscreen`, so this is the only way to
  get it in a home-screen app. Leave with the same button or the system ✕. It also ends when
  you switch apps, so tap it again on return. The button only appears where the browser
  supports full screen; iPhone Safari doesn't.

## [1.11.0] — 2026-12-05

### Added
- **The bot now uses its named leaders' special actions** (solo p39: "always activate a Named
  Leader's Special Action instead of the regular ones, if possible"). When you tap a die face
  whose leader card is ready, the directive is that leader's special instead of the regular
  action:
  - **Leadership:** Feyd-Rautha moves and attacks, or Beast Rabban moves twice.
  - **Mentat:** Thufir Hawat or Gaius Helen Mohiam draws 3 cards and plays them.
  - **House:** Baron Harkonnen upgrades 3 Regulars to Elites.
  - **Deployment:** Captain Aramsham drops 2 Regulars, 1 Sardaukar and a leader.
  - **Strategy:** Emperor Shaddam IV upgrades 3 Elites to Sardaukar.

  The leader card is then spent until the next round. A leader in the Regeneration Tank, a
  spent card, or a special that would do nothing falls back to the regular action, and the
  directive says why. The Harkonnen sheet shows each leader's die face and whether their card is
  spent. New ⓘ "Harkonnen leader special actions" (p18–19, p39, p42).
- **"Then, play 1 Planning card" is now a real follow-up.** Beloved Feyd-Rautha, the three Rage
  Overcame Shaddam IV cards and Breeding Program open one more card pick, from the other deck
  (p40). This works inside Mentat, Thufir and Gaius draws and in the Harkonnen sheet.

### Changed
- **Moves on cards and leader specials apply automatically**, like the regular Move directive:
  Explosive Artillery, Baron's Personal Guard, Arsunt Legion, Troop Carriers, Shigawire, Sardaukar
  Pogrom, Sardaukar Disguised, Full Control of the Air, Seek Out the 'Mahdi', and the Sardaukar
  and Surprise-attack cards. Multi-legion moves are planned one after another on the updated
  board. Attacks still go through the battle screen.
- **Surprise attacks are always taken by the bot.** Cards that allow one now say "Make it a
  Surprise Attack" instead of "you may".
- **Placements on more cards now apply automatically:**
  - Rage Overcame Shaddam IV, when the Emperor is already in play and waiting in the pool.
  - Mudir-Nahya, once Rabban is out of the game (1 Leader and 2 Elites).

### Fixed
- **Breeding Program followed the 2-player rule.** In solo the Harkonnen take an Action die
  from The Spice Must Flow board instead of a Bene Gesserit token, or advance Supremacy if no die
  is set aside (p42). It now applies this automatically.
- **A Bene Gesserit die now counts.** The die taken from The Spice Must Flow board is added to
  this round's Harkonnen dice (the guide counter and Desert Power both see it). "Gain a Bene
  Gesserit token" in the Harkonnen sheet reads the board itself instead of asking.

## [1.10.1] — 2026-12-04

### Changed
- **The More sheet is tidier.**
  - Every row uses the app's line icons: sun or moon for the theme, compass for the guided
    setup, and download, upload and save icons.
  - "Import game" is a proper button.
  - The Harkonnen AI label sits on one line.
- **"Harkonnen gain a Bene Gesserit token" moved to the Harkonnen sheet** (as "Gain a Bene
  Gesserit token"), so the Atreides sheet holds only your side.
- **Bigger prescience labels and goal fields** in the Atreides sheet.
- **Larger tap targets.** The map's Terrain/Sectors and zoom buttons are now 36px. Every ⓘ
  keeps its small look but has a tap area of about 44px.
- **The Log sheet is called "Log"**, matching its dock button (it was "Chronicle").

### Fixed
- **The demo game shows its testing stations:** 5 on the map, 1 already taken. Its sheet no
  longer says "All stations taken".
- **A save with an unknown phase no longer blanks the app.** Loading, importing or opening a
  named save repairs it: it restarts the round's setup and fills in missing lists. The guide
  also has a safe fallback.

## [1.10.0] — 2026-12-04

### Changed
- **The battle screen matches the rest of the app.** It uses the sand palette by day and the
  night palette at night, and sits in a centred column on iPad.
- **The top bar is labelled:** "Supremacy 3/10 · Prescience 1·0·0" on wider screens, with
  spoken labels for screen readers.
- **The guide card has a clear drag handle** (a centred bar, like the sheets). The dice ⓘ now
  sits in the guide text instead of a stray pill under the dice.
- **On phones the map opens centred on the target sietch.**
- **Sheets behave like proper dialogs.** Escape closes the top one, keyboard focus moves into
  the sheet and back when it closes, and each sheet is announced by name.

### Added
- **In-app confirmations instead of browser pop-ups.** New game, Save as (name field), Delete
  save and an invalid import now use the app's own sheets and toasts.
- **Destroying a settlement asks first.** It shows how far the prescience markers will move,
  so a mis-tap can't advance all three.

## [1.9.1] — 2026-12-04

### Fixed
- **The battle screen no longer gives away a hidden sietch rank.** It shows "rank ?" until the
  attack reveals it.
- **The phase is always visible on phones.** Narrow screens show the current phase and its
  place in the round (e.g. "Spice 5/6") instead of a cut-off list.
- **One main button per step in Hazards and Spice.** "Hazards done" and the end-of-harvest
  button stay as outline buttons until you've applied storms or the harvest. The harvest's
  advance button is renamed "Continue to round end" so it no longer reads like "Apply
  harvest".
- **Desert Power is readable in both themes.** It's now a small card in plain text with the
  unused-dice count underneath.
- **Larger, bolder Harkonnen die-face labels.**
- Done and upcoming phases in the top bar have more contrast.

## [1.9.0] — 2026-12-03

### Added
- **Ecological testing stations on the map.** Each station still on the board shows as a
  hexagonal token with an atom mark on its printed spot. When an Atreides legion takes one, it
  leaves the map, as on the table (rulebook p31).

## [1.8.0] — 2026-12-03

### Changed
- **Redrawn board map.** Terrain is now textured and shaded: rocky mountains, cracked plateaus,
  rippled dunes (stronger ripples in the Deep Desert), the pale erg and the icy North Pole.
  The textures are generated by the app, so no board art is copied.
  - The gaps between areas are closed, and high ground casts a shadow.
  - Named areas carry their name, as on the board, and the per-area dots are gone.
  - Air zones are ringed circles with a wing mark instead of solid blue disks.
  - Pieces (legions, sietches, settlements, harvesters, worms) are larger at the overview zoom.

## [1.7.3] — 2026-12-01

### Fixed
- **Sandworm attack now tells you what to change.** After "Apply N hits" (or devouring a
  harvester) the area sheet shows a result card: each unit swap/removal, a wiped-out legion,
  the harvester and the sandworm to remove. Tap Done to close it.
- **"Desert Power not available" is readable on the day theme.**

## [1.7.2] — 2026-12-01

### Changed
- **Desert Power shows how many are left.** The Atreides sheet now reads e.g. "Desert Power
  available — 1 left this round (unused dice: you 4, Harkonnen 5)". Spending a die lowers both
  sides; Desert Power lowers only the Harkonnen, so the gap is what's left (rulebook p17–18,
  p42).

## [1.7.1] — 2026-12-01

### Fixed
- **The Spice Must Flow could be applied twice.** "Apply harvest" now removes the harvesters
  (rulebook p44) and replaces the form with what to change on the board: each Imperium marker's
  move, the spice reserve and any supremacy gained.
- **Coriolis storms now say what happened.** Instead of resetting to 0, the panel lists each
  legion's roll, hits and the exact table changes (remove a Bashar, swap an Elite for a
  Regular, send a named leader to the Regeneration Tank, legion wiped out). Sandworm attacks
  name the same changes.

## [1.7.0] — 2026-12-01

### Added
- **Track milestone alerts.** When a marker reaches a step that triggers something, a card
  says what to do on the table: Supremacy 1 Thufir Hawat enters play, 4 and 7 take a Bene
  Gesserit token, 6 Feyd-Rautha enters (Rabban leaves). Prescience 3 brings that marker's
  desert leader (Paul-Muad'Dib / Reverend Mother Jessica / Chani), the first marker at 6 brings
  Alia, and the first at 8 unlocks the Family Atomics. Alerts show one at a time; tap Done.
- **Secret Objective at game start.** Round 1's start panel and the guided setup ask for the
  card's 3 target scores, so the app can tell you when you've won.

## [1.6.0] — 2026-12-01

### Added
- **Sandworm attack (Desert Power, rulebook p18 / p31).** During Action Resolution, open a
  sandworm's area → "Sandworm attack" to see every target within 2 areas. A lone harvester is
  devoured on the spot (worm and harvester removed, no roll, no carryall). For a Harkonnen
  legion, enter the swords and specials you rolled; the app applies the hits by terrain and
  removes the harvester too if the legion is wiped out. Facedown tokens must be revealed first.

### Changed
- "Sandworm (devours harvester)" and "Sandworm (carryall saves harvester)" only appear in the
  Desert Hazards phase, where they apply.

## [1.5.3] — 2026-12-01

### Fixed
- **Rule ⓘ popups are readable in dark mode.** Their text was drawn in the same colour as the
  background; the popup now uses the sheet colours in both themes.

## [1.5.2] — 2026-12-01

### Fixed
- **Deployment and House are only blocked after 3 spent dice, like every other result
  (rulebook p38).** The app capped them at 2, misreading the solo Truthtrance note (p42), which
  only limits the result that card may choose. The Harkonnen sheet's Dashboard line now reads
  e.g. "Deployment 2/3". (Corrects the 1.5.1 note.)

## [1.5.1] — 2026-12-01

### Fixed
- **A redone Harkonnen die no longer blocks its face.** Deployment and House boxes hold only 2
  dice (p42), and the app greys out a full face. Lowering "Dice used" on the Harkonnen sheet
  only changed the counter, so a die you redid still filled its slot. It now frees the slot,
  and the sheet shows each face's slots (e.g. "Deployment 1/2") with the reroll ⓘ.

## [1.5.0] — 2026-12-01

### Fixed
- **Feyd-Rautha entering play now removes Beast Rabban (rulebook p32).** "Beloved Feyd-Rautha"
  only showed text, so Rabban stayed in the pool and later Deploy actions placed him. Feyd now
  joins the Harkonnen pool and Rabban is removed from the game — pool, regeneration tank and
  board.
- **Supremacy-track leaders enter on their own (p10):** Thufir Hawat at step 1, Feyd-Rautha at
  step 6.
- **Hawat's Scheming is tracked:** the first copy waits beside the board; the second removes
  Thufir Hawat and brings in Gaius Helen Mohiam (no effect if Thufir is not in play).
  "Rage Overcame Shaddam IV" brings Shaddam IV into play.

### Added
- **Named leaders on the Harkonnen sheet:** each leader's status (pool, board, regeneration
  tank, removed, not yet in play) with an ⓘ rule button and an "Enters play" button to catch
  up a game where a card was resolved by hand.

## [1.4.1] — 2026-12-01

### Fixed
- **Start-of-round card draws are prompted (rulebook p15, p37).** After "Begin round" the
  Vehicles panel reminds you to draw 1 House Atreides + 1 Fremen Ally planning card and to
  reveal 2 prescience cards, with an ⓘ explanation.
- **The Harkonnen reinforcements deck refills every round.** It gets 1 Corrino Ally + 1 House
  Harkonnen card at the start of each round (it used to get 2 cards once, at game creation).
  New games start with an empty deck; round 1's draw brings it to 2.
- **Garrison tokens are always placed when a Harkonnen legion leaves a settlement (p41).** The
  deployment-token pool is now always 12 minus the Harkonnen tokens on the board, so a pool
  counter that had drifted to 0 (games started before 1.3.1, or tokens edited away by hand) no
  longer silently skips the 2-token drop. The Harkonnen sheet shows the pool read-only.
- A new game's prescience deck holds 16 cards (was 18).

## [1.4.0] — 2026-12-01

### Added
- **Atreides moves destroy lone harvesters (rulebook p33).** An Atreides legion that ends a
  move — on foot or by sandriding along wormsigns/sandworms — in an area holding only a
  harvester now removes it automatically ("Legion moved — harvester destroyed"). Battle
  advances already did this.

### Fixed
- **Wormsigns under a Harkonnen legion can now be resolved.** Entering a wormsign (by a move
  or an AI directive) only left a note in the log, and the area sheet hid its worm tools
  whenever a legion was present — so the sign just sat there. Now the destination's sheet
  opens with "flip it — Sand / Sandworm / Burrowing worm" (a burrowing worm only surfaces in
  deep desert). A sandworm then lists the legal retreat areas for you to choose (adjacent,
  free, no wormsign); with none, "Worm attacks" removes the worm and you record casualties.
  The same panel covers signs flipped under Harkonnen legions in Desert Hazards.

## [1.3.1] — 2026-11-30

### Fixed
- **Harkonnen starting garrisons are now real figures (rulebook p14).** Setup flips the
  Starting Deployment tokens faceup and replaces them with the figures they show; the app kept
  them as facedown tokens, so cards needing a Sardaukar (e.g. "I Decide What Best Serves His
  Majesty") found none. The guided setup's Harkonnen settlements step now takes each
  settlement's Regular / Elite / Sardaukar / Bashar figures, and round 1 reminds you to flip
  any settlement still holding tokens (area sheet → Reveal tokens).
- Revealing Harkonnen tokens now takes the revealed figures out of the reserve, so the figure
  budget no longer drifts over the component count.
- **Unnamed areas no longer show internal ids.** Areas that share a description (e.g. two
  "Deep desert by Habbanya Ridge") were told apart with ids like "· s3_4"; they now read
  "(left)" / "(right)" or "(upper)" / "(lower)" by where they sit on the board.
- **Desert hazards panel reads cleanly.** Wormsigns to flip are a list, and the Sand / Sandworm /
  Burrowing worm outcomes are a short legend (full rule behind the ⓘ); the icon no longer
  wraps onto its own line.
- **Guided setup header and buttons.** No more pale band behind the title; Back and Next share
  one style and size, Back sits left, Next right, and Back is hidden on the first step.

## [1.3.0] — 2026-11-30

### Added
- **Mentat card picker in the directive.** Tapping Mentat now walks through both drawn cards
  in place: a dropdown of every House Harkonnen and Corrino Ally card for card 1, then card 2,
  each resolved like the Turn sheet picker (auto steps, or No effect → Reinforcements). The
  deck to draw from is named and listed first, following the p40 alternation; the top of the
  Harkonnen discard pile is now tracked to pick the starting deck.

## [1.2.0] — 2026-11-30

Full rules re-audit against the rulebook's Mahdi Solo Mode (pp37–42) and FAQ 3.1, plus in-app
rule explanations.

### Added
- **ⓘ rule buttons everywhere the app restricts or automates something.** Tap one for a
  plain-language explanation and the exact rulebook page (or FAQ entry) — 30 rules covered:
  the reroll rule, Harkonnen dice, Target Sietch / temporary targets, Imperium Bans, Mahdi's
  picks, card draws and no-effect cards, Mentat, battle dice, Reinforcements, hand discards,
  the continue-hit cost and its solo exemption, Harkonnen cease and casualty order, surprise
  attacks, undefended strongholds, troop transport, legal moves and stacking, garrison tokens,
  wormsign entry and flipping, carryall rescue, Coriolis storms, spice spending, Desert Power,
  voluntary reveals and the ornithopter block, testing stations, Bene Gesserit, victory, and
  Hawat's Scheming. A test keeps every entry wired to a button and cited to a page.

### Fixed
- **The Harkonnen no longer pay a hit to continue a battle against a sietch** (solo p41
  exemption); an Atreides attacker still pays against a Harkonnen settlement.
- **Card "draw" effects feed the Reinforcements deck**, alternating House Harkonnen / Corrino
  Ally (solo p40) — previously the cards just vanished from the piles. An exhausted Harkonnen
  pile reshuffles its discards (p42).
- **Played Harkonnen cards land in their deck's discard pile**, and a card that can't be resolved
  at all can be sent to the Reinforcements deck instead ("No effect → Reinforcements", p40).
  All-manual cards now get a "Done — card resolved" commit, so every play is logged and undoable.
- **A destroyed Target Sietch is replaced at once** with a new tactical draw (p37) instead of
  leaving the bot without a target.
- **Solo reroll rule**: a Harkonnen die face whose dashboard slots are full (3, or 2 for
  Deployment/House) is disabled with a "roll the die again" hint (p38).
- **Voluntary sietch reveals record the real rank** and are blocked in sectors covered by an
  ornithopter (p42 / FAQ); forced reveals are unaffected.
- **Solo card overrides**: Hawat's Scheming (first copy waits beside the board, p42); Truthtrance
  (choose the bot's next die result, p42); Thufir / Gaius specials draw 3 and play them.

### Changed
- **The bot resolves its leader specials** like its cards: Baron (regular→elite swaps by the
  House priority), Shaddam (elite→Sardaukar), Aramsham (settlement drop + leader), Feyd
  (move/attack pick), Rabban (move pick) — all with concrete areas.
- Mentat directive explains which deck to start from (top discard), per p40.

### Tests
- **Every card has an E2E test** (`e2e/cards.spec.ts`, 76 tests): all 34 Harkonnen planning cards
  played through the UI and checked against the engine, all 7 leader specials, and all 34
  Atreides cards' reference text.
- **Start-to-finish campaign** (`e2e/campaign.spec.ts`): both sides act every phase — Atreides
  moves, Harkonnen dice and Mentat card plays, battles, wormsign flips into a sandworm, storms,
  spice — until the Atreides win by prescience; plus the reroll rule, Target Sietch redraw, and
  the ⓘ explanations opening with their rulebook citations.

## [1.1.5] — 2026-07-15

### Changed
- Harkonnen action dice order matches the physical player board: Leadership · Strategy ·
  **Deployment · Mentat** · House (Deployment and Mentat were swapped).

## [1.1.4] — 2026-07-13

### Fixed
- **New games seed the reinforcements deck with 2 cards** (setup: 1 from the House Harkonnen
  pile + 1 from the Corrino Ally pile, facedown) — it wrongly started empty. The guided setup
  now walks through forming the deck too.

## [1.1.3] — 2026-07-13

### Added
- **Battle screen shows the cards.** A reinforcements line names the deck size and exactly how
  many cards the bot discards this round ("remove them from the physical deck") — or why not
  (Landsraad ban / empty / none needed). And a "Your planning cards" counter lets the Atreides
  discard hand cards for +1 combat die each (rulebook battle step 1), raising the shown dice
  count live (cap 6, reset every round).

## [1.1.2] — 2026-07-13

### Added
- **Testing-station pickup prompts.** Moving an Atreides legion onto an untaken ecological
  testing station now opens the Atreides sheet with that station's marker pick pre-armed
  (flip the physical token, tap the marker it advances). A battle advance into a station
  area surfaces the same reminder in the battle notes.

## [1.1.1] — 2026-07-13

### Fixed
- **A defending Harkonnen legion now spends reinforcement cards too.** The solo combat criteria
  apply to any battle the bot fights ("If a battle starts and there are cards in the
  reinforcements deck, during each round … discard as many cards as necessary to reach 6 combat
  dice") — previously only a Harkonnen *attacker* topped up, so Atreides-initiated battles were
  too easy. The settlement-rank bonus counts first (only the gap to 6 is spent), the Landsraad
  ban still blocks the discards, and the battle screen shows the discards on whichever row is
  the bot's.

## [1.1.0] — 2026-07-12

### Fixed
- **Troop transport now consumes the ornithopter** (rulebook: "Remove the ornithopter and either
  move or attack with the legion up to 1 additional area away") — both on manual 2‑area moves and
  when an AI sietch‑attack directive rides an ornithopter into battle.
- **Wormsigns now resolve every Desert Hazards phase** — new "Flip & resolve" step in the guide:
  flip all signs on the physical board, record sandworm appearances by tapping the area, then
  "Signs resolved" shuffles every token back into the pool (they no longer pile up round after
  round). Discarding a wormsign anywhere now returns it to the pool.

### Added
- **Sandworm resolution tools on the area sheet** — one‑tap "Sandworm appears (discard sign)",
  "Sandworm (devours harvester)", and "Sandworm (carryall saves harvester)" (spends a carryall
  from a connected air zone, per the Desert Hazards rescue rule); plus manual +/− Harvester for
  board fix‑ups.
- **The AI makes the card choices** — planning cards printed with "of your choice" address the
  Harkonnen side, so the Mahdi bot now decides them instead of the player (who would otherwise
  pick against themselves). Free placements are chosen and auto‑applied (Battle Group's mountain
  area, Patrols' desert areas, Evidence of Rebellion's settlement, Spotter Control's wormsign
  discards, Sardaukar Disguised's elite→Sardaukar swaps, leader drops from the deploy priority);
  move/attack choices come back as directives naming the exact legion, destination, and target
  ("Mahdi's pick") — including the Sardaukar cards, Troop Carriers, Shigawire's leader hunt,
  Hunter‑Seeker's victim, and Spies All Over Arrakis' reveal area (`cardChoices.ts`, 27 new tests).
- **Mentat difficulty** — a fifth Harkonnen brain above Baron: lowest temperature, the longest
  plans, and a one‑ply lookahead that avoids moves leaving a legion or settlement hanging to the
  best visible Atreides reply. Still honest: it reads only what a human opponent could see.
- **Brain plans** — the human‑like brains now hold a multi‑round intention (push a sietch /
  defend a settlement) that persists through saves and undo, and bias their dice decisions
  toward it instead of re‑deciding from zero on every die.
- **Deployment variants** — brains weigh three drop schemes (Mahdi's default, reinforce the
  push, shore up the threatened settlement) instead of always copying the Mahdi placement.

### Changed
- **The guide bar floats over the map** — the board now keeps the entire stage height. The
  guide hovers bottom‑center, drags anywhere by its grip strip (position remembered), and
  collapses to a small pill; it re‑expands on its own when the game moves to a new phase,
  directive, or map pick.
- Watchful brains no longer count Naib garrisons sitting in their sietches as threats to
  settlements, so Baron stops cowering in the early game.

## [1.0.0] — 2026-07-04

**The board‑first reimagining ships as the app.** The v2 interface (full‑viewport stage, guide
bar, sheets, battle takeover) replaces the v1 panel UI, after two days of autonomous + owner
playtesting. Saves from 0.x load unchanged.

### Added
- **Board‑first interface** — the map is the app: status ribbon, spice‑orange guide bar that
  always shows the one next action (die faces → directive cards → phase panels), 4‑dock bottom
  sheets (Turn / You / Log / More), tap‑any‑area sheets with in‑place editing, full‑screen
  night‑palette battle screen, victory scenes, first‑run welcome + reskinned setup wizard.
- **Atreides‑initiated battles** — attack adjacent Harkonnen legions from the area sheet; cease
  any round after the first; taking a settlement destroys it (+prescience by rank) and removes
  harvesters; faction‑aware casualty rules and reserve refunds.
- **Battle model per rulebook p26** — battles fight from adjacency (no attacker pre‑move), cease
  keeps both survivors in place, the victor advances (merging with friendlies; garrison drop on
  leaving a settlement); the settlement‑assault continue cost lands at the start of rounds 2+.
- **Named‑leader chips** — add/remove all 15 named leader cards (7 Harkonnen/Corrino +
  8 Atreides/Fremen) on any legion from the area sheet; combat strips verified in battle.
- **Atreides planning deck** — all 36 cards (18 House Atreides incl. the three Smugglers
  variants + 18 Fremen Ally incl. Shai‑Hulud ×3) modeled and browsable from the You sheet.
- **Dice accounting, both sides** — the Harkonnen pool is counted per round (die taps land in
  the chronicle, faces disable when spent), and your action dice drive a live **Desert Power
  availability** badge; both counters have correction steppers.
- **Battle‑screen clarity** — labeled unit rows (Reg/Elite/Fedaykin/Tokens/Naib…) and an inline
  dice‑math explainer (units roll; leaders convert ✴ Specials; rank and surprise bonuses).

### Changed
- Undo now checkpoints quiet tracker edits (markers, reserve, area edits) as coalesced chronicle
  entries, and phase advances are logged steps — nothing is silently swallowed.
- A partial Secret Objective (any goal still 0) never declares an Atreides victory.
- Starting/loading/importing a game clears every leftover sheet, move pick, and battle overlay.

### Removed
- The v1 panel UI (`?classic`), its state editor, and the v1 E2E suite. The engine, saves, and
  all shared modules (board map, wizard, persistence) are unchanged — 0.x saves load as‑is.

## [0.4.0] — 2026-07-03

The "everything in the plan" release: both victory paths, the Atreides turn panel, guided
onboarding, an original‑art map, dark theme, PWA install, and a CI‑run full‑game E2E suite.

### Added
- **Victory engine** — the Atreides Secret Objective (player‑entered targets) joins the Harkonnen
  supremacy track; prescience economy (cards, testing stations, settlement destruction) and a
  proper **end‑of‑game screen** for both winners (the `alert()` is gone).
- **"Your turn (Atreides)" panel** — prescience markers + objective, take testing stations,
  destroy settlements, reveal sietches (voluntary‑reveal reinforcement rule), and the solo
  Bene Gesserit rule — no more mid‑game editor digging.
- **Atreides named leaders** — all 8 House Atreides / Fremen Ally leaders with their real combat
  strips resolve in battles; editor picker for Atreides legions.
- **Attack → battle handoff** — attack directives move the attacker in and open the Battle panel
  focused on that fight.
- **Guided setup wizard** — 7 steps from an empty table to a running game, with tappable area
  chips and a "how a round flows" primer.
- **Map art pass (all original)** — hand‑drawn piece silhouettes (troopers with counts, sietch
  arches, settlement keeps, harvester crawlers, sandworm maw vs wormsign ripple, air‑zone wing
  marks), sand‑grain texture, deep‑desert ripples, and the board's double‑red impassable walls
  traced along full shared borders.
- **Night on Arrakis** dark theme (full contrast sweep; Harkonnen‑crimson accent) and subtle
  WebAudio **sound cues** (both toggleable in the header).
- **PWA** — installable, offline‑capable (manifest + auto‑updating service worker) — replaces the
  old Capacitor plan. Favicon + app icons (original art).
- **Full‑game E2E suite** — 5 Playwright journeys (full round, battle, rule‑filtered map move,
  wizard, both victories) running on every push/PR in CI.
- Sticky **status strip**; single **round driver** in the walkthrough; toasts + history entries
  for every applied action; tap‑friendly −/+ steppers for all dice entry; footer version + GitHub
  link.

### Changed
- **Map‑first everywhere:** every area selection opens the board map with only rule‑legal areas
  selectable (moves respect sandriding/troop‑transport/stacking room; deploys respect settlements
  and capacity). The last dropdowns (target sietch, deploy destination) are gone.
- Manual moves respect the stacking limit (destination‑capacity clamp, CHOAM‑aware) and drop the
  2‑token garrison when fully leaving a settlement; "This round" is info‑only; Games/editor
  collapse into a Setup group; the Reset‑to‑demo button was removed.

### Fixed
- Gaius Helen Mohiam's solo special is the p9 override (draw 3 Corrino cards).
- Battle token‑reveal labels are faction‑correct (Fedaykin, not Sardaukar, for Atreides).
- Impassable walls no longer render as short stubs/ticks.
- Pages deploys auto‑retry after GitHub's transient "try again later" error.

### Engine
- **275 unit tests** (victory, stacking, garrison, Atreides leaders, reserve‑deploy areas) plus
  the 5‑journey Playwright suite.

[0.4.0]: https://github.com/ianpogi5/dune-war-for-arrakis/releases/tag/v0.4.0

## [0.3.0] — 2026-07-01

A playtesting pass: the board map became a floating pop-over used for every area pick, deployment
and round-setup got the rules right, and the editor gained safety rails.

### Added
- **Floating board map** — the map now opens as a full-screen overlay from a 🗺 button (bottom-right)
  anywhere on the page, and automatically whenever you set an area. Picking an area closes it and
  returns you to your exact scroll position, with a confirmation toast.
- **Map-first area pickers** — legions, wormsigns and sandworms are set by tapping the board (a
  📍 field showing the current area) instead of a dropdown of (often unnamed) area names. Adding one
  opens the picker straight away.
- **Deploy from reserve** — a form that moves units + a leader onto the board while drawing them
  down from the reserve pool, so board and reserve totals stay in sync.
- **Figure-budget drift indicator** — the reserve section reconciles unit figures (board + reserve)
  against the game's component counts and flags a total that goes over budget.
- **Desert Power wormsigns** — an exposed action-phase panel to place wormsign tokens on the board.
- **Phase-gated panels** — only the current round phase's action panels show (with a "show all"
  toggle), and each sietch now displays its Atreides defender (1 token + Naib).

### Fixed
- **Carryall placement** — a carryall protects harvesters in *both* sectors its air zone borders
  (rulebook), not just the zone's member areas.
- **Round 1 setup** — a new game now has a "Begin round" step that draws the harvesting sector +
  target sietch without ending a round; the +1 supremacy (an end-of-round step) no longer fires
  before round 1 is played.
- **Target sietch pick** restricted to live sietches; **harvesting-sector** options limited to the
  values a tactical draw can produce (`central`, `s1`–`s4`).
- Numeric inputs no longer show a stray leading zero (`03`), and legion unit boxes stay on one row.

### Engine
- Test suite grown to **245 tests** (new `figureBudget` module; `setupRound` split out from
  `startNextRound`).

[0.3.0]: https://github.com/ianpogi5/dune-war-for-arrakis/releases/tag/v0.3.0

## [0.2.0] — 2026-06-30

A board‑map overhaul, a completed in‑app round, locating polish, and a battle‑rules fix.

### Added
- **Real board geometry** — the map now draws each of the 101 areas as its actual traced shape
  (replacing the earlier Voronoi cells), arranged in the board's radial sector structure, with
  impassable walls along shared edges and board‑accurate blue air‑zone circles.
- **Spice Must Flow harvesting panel** — previews the solo spice allocation as a before→after marker
  table and applies it (markers, reserve, bans, supremacy). This was the last round‑completing piece,
  so a full Mahdi‑solo round now runs end‑to‑end in the app.
- **Locate from anywhere** — every area name in the app is a clickable chip that jumps to the board
  map and pulses the area; air‑zone names (vehicle placement, area details) are now clickable too and
  pulse their circle. A "by sector" colour view and a full‑window map view were also added.

### Changed
- Locating an area no longer force‑zooms the map — it re‑centres at the current zoom and shows a
  larger, readable label that scales with the map.
- Map palette matched to the printed components; whole located/selected areas highlight (not just a
  dot).

### Fixed
- **Deployment tokens in battle** — tokens are now revealed to their units at the start of a battle
  (rulebook p24) before combat. Previously the casualty code never removed tokens, so a legion that
  carried tokens into a fight had immortal tokens (a tokens‑only attacker could never be eliminated).
  Harkonnen marker tokens return to the solo pool on reveal.

### Engine
- Test suite grown to **238 tests** (new `revealTokens` module covering the battle‑reveal fix).

[0.2.0]: https://github.com/ianpogi5/dune-war-for-arrakis/releases/tag/v0.2.0

## [0.1.0] — 2026-06-28

First tagged release. The Mahdi‑solo Harkonnen companion is feature‑complete.

### Added
- **Harkonnen decision engine** (pure TypeScript, fully tested): action‑die resolution cascade,
  shortest‑path movement, the "cease attack" rule, deployment, vehicle placement, planning‑card and
  named‑leader special abilities.
- **Battle resolver** — round‑by‑round dice entry with Harkonnen casualty priority, leader combat
  abilities, reinforcement spending, reserve replenishment, and sietch capture.
- **Desert Hazards** — official wormsign placement (terrain + occupancy rules) and Coriolis storms.
- **Spice Must Flow** — imperium markers driving action‑dice/vehicle availability and bans.
- **Interactive board map** — all 101 areas plotted and colored by terrain, game‑state overlays,
  hover/tap details card, "find an area", pinch‑zoom & pan, and an area picker for the editor.
- **Locating labels** for unnamed areas and air zones (named after nearby board landmarks).
- **Game management** — auto‑save, multiple named saves, JSON export/import.
- **Round walkthrough** guiding play phase‑by‑phase.

### Infrastructure
- Continuous deploy to GitHub Pages at https://dune-war-for-arrakis.kdc.sh (custom domain via
  `public/CNAME`).
- Tag‑driven release workflow (GitHub Release with notes + built `dist/` zip).

[0.1.0]: https://github.com/ianpogi5/dune-war-for-arrakis/releases/tag/v0.1.0
