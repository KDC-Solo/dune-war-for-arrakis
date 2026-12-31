// Rules registry for the in-app ⓘ buttons: each tricky or restrictive rule the app enforces,
// explained in plain words, with where to find it in the printed rulebook (Dune_Rulebook_2_web,
// "p" = page) or the official FAQ 3.1. Keep entries short — the point is to spare a trip to
// the book at the table; the citation is there when you want the full text.

export interface RuleRef {
  title: string;
  /** Plain-language explanation (1–4 sentences). */
  body: string;
  /** Where it is printed. */
  source: string;
}

export const RULES = {
  'stacking-reveal': {
    title: 'Stacking limit after a reveal or placement',
    body:
      'An area holds at most 6 Units (5 for the Harkonnen under the CHOAM Ban); leaders don\'t count. A facedown token counts as 1 Unit, but flipped it can show 2–3 figures, so a full legion can end up over the limit. Remove the excess at once, starting from the lowest Combat Power (Regulars first); the figures go back to the reserve. The same applies when a card places units in a settlement that is already full.',
    source: 'Rulebook p13 — Units Stacking Limit; p42 — Harkonnen Deployment tokens',
  },
  'settlement-gone': {
    title: 'Cards that name a destroyed settlement',
    body:
      "Once a settlement is destroyed its token leaves the board, and the area is no longer considered to contain a settlement for any purposes. A Harkonnen card that places figures in that settlement (Carthag, Arrakeen, Arsunt, the North Pole, each Village) places nothing there; do whatever else the card says. If no part of the card can be resolved, it goes on the Reinforcements deck.",
    source: 'Rulebook p27 — Destroying Settlements; p40 — cards that cannot be resolved',
  },
  'mahdi-picks': {
    title: 'If you can, you choose',
    body:
      'The Harkonnen follow their criteria. When several options meet them equally well, you are free to choose, and you may take the one that gives you the greatest advantage. It covers which legion moves or attacks, where vehicles go, and "of your choice" on their cards. A card that places, moves or attacks follows the criteria of that action first; other effects happen as close as possible to the Target Sietch. Where the app lists options under "You choose", they are equal by the rules; the first is only a suggestion. On Easy and with the fan-made opponents, the app picks what an Action die does.',
    source: 'Rulebook p37 — Mahdi Solo Mode, "If you can, you choose"; p40 — card effects',
  },
  'harkonnen-dice': {
    title: 'Harkonnen Action dice',
    body:
      'The Harkonnen dice are not rolled together: after each of your action turns, roll 1 unused Harkonnen die and resolve it at once. How many dice they get comes from the lowest imperium marker on The Spice Must Flow board.',
    source: 'Rulebook p38 — Mahdi Solo Mode, 2. Action Resolution',
  },
  'action-turns': {
    title: 'Whose turn it is',
    body:
      'Players alternate turns of 1 action each, starting with you (the Atreides). In solo, the Harkonnen turn is 1 unused Harkonnen die rolled and resolved right after each of your turns. A Desert Power action is a turn too. Once the Harkonnen have resolved their last die, the Action Resolution phase ends — even if you still have dice.',
    source: 'Rulebook p17 — Action Turns; p38 — Mahdi Solo Mode, 2. Action Resolution',
  },
  reroll: {
    title: 'Reroll rule (full dashboard slots)',
    body:
      'Spent Harkonnen dice stay on the dashboard showing their face. If 3 spent dice already show a result and you roll it again, roll the die again until you get a different result — the same for every result. A disabled face means 3 dice already show it. (Only the Truthtrance card is stricter: it can\'t choose Deployment or House once 2 dice show them.)',
    source: 'Rulebook p38 — Mahdi Solo Mode, 2. Action Resolution; p42 — Truthtrance',
  },
  'target-sietch': {
    title: 'Target sietch & temporary targets',
    body:
      'Each round two tactical cards are drawn and placed faceup, so you always know them: the first sets the Harkonnen Harvesting Sector, the second names the target sietch the Harkonnen march on. If it is destroyed mid-round, a new card is drawn at once (different sector from the harvesting sector, sietch still in play). If no Harkonnen legion can beat its defenders, the legions temporarily head for the nearest beatable sietch instead.',
    source: 'Rulebook p37 — Start of the Round; p40 — Harkonnen Movement Criteria',
  },
  'imperium-bans': {
    title: 'Imperium Bans',
    body:
      'When spice is paid, a Ban starts for every imperium marker that moved down and every marker on the bottom row. It lasts until the next Spice Harvesting phase. CHOAM lowers the Harkonnen stacking limit to 5, the Spacing Guild stops voluntary reveals from feeding the Reinforcements deck, the Landsraad stops the Harkonnen discarding Reinforcements for Combat dice. When you play the Harkonnen yourself: at most 5 units in an area, no scouting, and no Planning cards discarded for Combat dice.',
    source: 'Rulebook p21 — Imperium Bans; p42 — Spacing Guild / Landsraad Ban (solo)',
  },
  'card-draws': {
    title: 'Harkonnen card draws go to Reinforcements',
    body:
      'When a Harkonnen card says "draw cards", draw them alternating House Harkonnen / Corrino Ally and put them facedown on the Reinforcements deck (they are not played). A card that says "play a card" draws AND plays the next one. An empty deck reshuffles its discards.',
    source: 'Rulebook p40 — Mentat Action; p42 — Harkonnen Planning Cards',
  },
  'no-effect-card': {
    title: 'A card that can\'t be resolved',
    body:
      'If no part of a Harkonnen card can be resolved for any reason, it has no effect and goes onto the Reinforcements deck instead of the discard pile.',
    source: 'Rulebook p40 — Mentat Action, "Important"',
  },
  mentat: {
    title: 'Mentat action',
    body:
      'Draw 2 cards and play them immediately, alternating decks. Start with Corrino Ally if the top of the discard pile is a Harkonnen card, with House Harkonnen if it is a Corrino card or the pile is empty.',
    source: 'Rulebook p40 — Mentat Action',
  },
  'battle-dice': {
    title: 'How many Combat dice',
    body:
      'Each side rolls 1 die per unit (deployment tokens count, after being revealed) plus 1 per Planning card discarded this round; a defender in a settlement or sietch adds its rank. Never more than 6. Leaders add no dice — each one turns a ✴ special into its combat ability.',
    source: 'Rulebook p24–26 — Battles, Battle Sequence & Leader Combat Abilities',
  },
  'round-start-draws': {
    title: 'Start-of-round card draws',
    body:
      'Every round begins with: you draw 2 Planning cards (1 House Atreides, 1 Fremen Ally) into your hand, and draw and reveal 2 Prescience cards (3 in the 2-player game) — you may claim up to 2 per round. The Harkonnen draw 1 Corrino Ally + 1 House Harkonnen card facedown onto their reinforcements deck; the app counts these for you. Exhausted Atreides decks are not reshuffled.',
    source: 'Rulebook p15 — Start of the Round; p37 — Mahdi Solo Mode, Start of the Round; p28 — Prescience Cards',
  },
  'leader-entry': {
    title: 'Harkonnen named leaders entering play',
    body:
      'A named leader that enters play joins the Harkonnen pool and is deployed by Deploy actions (Rabban / Feyd-Rautha first). Thufir Hawat enters at Supremacy 1 and Feyd-Rautha at Supremacy 6 or via Beloved Feyd-Rautha — the app does this automatically. When Feyd-Rautha enters, Beast Rabban is removed from the game for good (card and figure). Two Hawat\'s Scheming cards remove Thufir and bring in Gaius Helen Mohiam. Use “Enters play” only to catch up a card resolved by hand.',
    source: 'Rulebook p10 — Supremacy Track; p32 — Thufir Hawat and Gaius Helen Mohiam, Beast Rabban and Feyd-Rautha',
  },
  'regeneration-tank': {
    title: 'The Regeneration Tank',
    body:
      'A Named Leader removed from the board as a casualty or by a card goes to the leftmost slot of its tank: 3 slots on Sietch Tabr, 5 on Giedi Prime. If that slot is taken, the figure there moves 1 step right, and may push the next one. Each time a player spends 1 Action die (or a Bene Gesserit token) for their turn, every figure already in their tank moves 1 step right, at the end of that turn. A leader who arrived during the turn stays put (the app\'s reading of "already in"). Desert Power actions don\'t move the tank. A figure moved off the rightmost slot leaves the tank and can be placed or deployed again from the following turn. While in the tank a leader is inactive: no special action. The app moves both tanks for you; use the buttons only to fix a mistake or for a card you resolved by hand.',
    source: 'Rulebook p27 — The Regeneration Tank; p38 — Action Resolution (solo); FAQ 3.1 p3 — "When do Named Leaders in the Regeneration Tank advance, exactly?"',
  },
  'leader-special': {
    title: 'Harkonnen leader special actions',
    body:
      'Each named leader card sits on the action box of its die face (Feyd-Rautha / Rabban: Leadership, Thufir / Gaius: Mentat, Baron: House, Aramsham: Deployment, Shaddam: Strategy). When that face is rolled the Harkonnen always use the leader\'s special instead of the regular action, if it can do something. The card is then spent until the next round. A leader in the Regeneration Tank has no special. Solo: Thufir draws 3 House Harkonnen cards and Gaius 3 Corrino Ally cards, played at once.',
    source: 'Rulebook p18–19 — Named Leader Special Actions; p39 — Harkonnen Actions Criteria; p42 — Thufir Hawat, Gaius Helen Mohiam',
  },
  'track-triggers': {
    title: 'Track milestones',
    body:
      'Some track steps trigger an effect the moment a marker reaches them. Supremacy: 1 Thufir Hawat enters play; 4 and 7 the Atreides take 1 Bene Gesserit token each; 6 Feyd-Rautha enters play and Beast Rabban leaves the game. Prescience: at 3, Kwisatz Haderach brings Paul-Muad\'Dib, Sand Dwellers brings Reverend Mother Jessica, Jihad brings Chani; the first marker at 6 brings Alia; the first marker at 8 unlocks the Family Atomics.',
    source: 'Rulebook p10 — Supremacy & Prescience Tracks; p29 — Other Effects of Prescience; p33 — Bene Gesserit Tokens',
  },
  'sandworm-attack': {
    title: 'Sandworm attack (Desert Power)',
    body:
      'One Desert Power action lets you attack with 1 sandworm (or move 2 worms, or place 2 wormsigns). Remove the worm and target an area up to 2 away — at distance 2 the area in between must be Desert. A lone harvester is removed with the worm, no roll, and no carryall can save it outside Desert hazards. A Harkonnen legion takes 4 dice (6 for the Wild Maker): 1 hit per sword, per special 2 in Deep Desert, 1 in Desert, 0 on Plateau / Minor Erg; if it is wiped out its harvester goes too. Mountains and settlements are out of reach.',
    source: 'Rulebook p18 — Desert Power Action; p31 — Sandworm Attack',
  },
  reinforcements: {
    title: 'Harkonnen Reinforcements deck',
    body:
      'Gains 2 cards at the start of every round (1 Harkonnen + 1 Corrino). In every battle round — attacking or defending — the bot discards as many as needed to reach 6 dice. Blocked while the Landsraad Ban is active. Cards are never discarded from this deck otherwise.',
    source: 'Rulebook p37 — Start of the Round; p41 — Harkonnen Planning Cards in Combat; p42 — Landsraad Ban',
  },
  'hand-discards': {
    title: 'Discarding your Planning cards in battle',
    body:
      'At the start of each combat round, starting with the attacker, either player may discard Planning cards from hand for +1 Combat die each (still max 6 dice).',
    source: 'Rulebook p24 — Battle Sequence, step 1',
  },
  'continue-hit': {
    title: 'Paying 1 hit to continue',
    body:
      'Attacking a defended settlement, the attacker must take 1 hit after each round to keep fighting, or cease. A shield left over from the roll can\'t stop it (FAQ). Solo exception: the Harkonnen never pay this when attacking a sietch.',
    source: 'Rulebook p26 — Battle Sequence step 4; p41 — Harkonnen Combat Criteria, "Important"',
  },
  advance: {
    title: 'Advancing after a battle',
    body:
      'When your attack wins, your whole attacking legion may move into the area, or stay where it is. Moving in destroys a settlement (every prescience marker advances by its rank), removes a harvester and takes a testing station. If you stay, none of that happens. Leaving a sietch empty is a risk: the Harkonnen destroy an undefended sietch without a fight.',
    source: 'Rulebook p26 — Advancing After a Battle; p27 — Destroying Settlements',
  },
  'retreat-solo': {
    title: 'Retreating from a battle',
    body:
      'After a combat round, if the Harkonnen keep attacking, your defending legion may retreat, even from a sietch. You choose the area: an adjacent free one, and an empty one if there is any. The Harkonnen win the battle and move in, which destroys the sietch. Harkonnen legions never retreat from a battle in solo.',
    source: 'Rulebook p24 — Battle Rounds Sequence, step 4; p26 — Retreat; p41 — End of the Battle (solo)',
  },
  'harkonnen-cease': {
    title: 'When the Harkonnen stop fighting',
    body:
      'Harkonnen legions never retreat during a battle. They cease an attack only when, at the start of a round, their combat power is ≤ half the enemy\'s (counting individual units: Bashar 1, Regular/Named 2, Elite 3, Sardaukar 4). An attack also needs strictly more combat power to start.',
    source: 'Rulebook p39 — Combat Power; p41 — End of the Battle',
  },
  'taking-hits': {
    title: 'Taking hits',
    body:
      'For each hit on your legion you choose one: remove 1 Regular, replace 1 Elite or Special Elite (Fedaykin, Sardaukar) with 1 Regular, or remove 1 Leader. If no Regular figure is left off the board, the Elite is simply removed. When the last unit falls, its Leaders are removed too. Units and generic Leaders can be deployed again; Named Leaders go to the Regeneration Tank. The app suggests losses that keep the most dice; "Choose others" changes them.',
    source: 'Rulebook p26 — Remove Casualties; FAQ 3.1',
  },
  'harkonnen-hits': {
    title: 'Harkonnen casualties',
    body:
      'Hits on the bot: first remove extra leaders (Bashars first) down to 1, then turn Elites into Regulars, then Sardaukar into Regulars, then remove Regulars — but the last leader dies before the last Regular. The app applies this automatically.',
    source: 'Rulebook p41 — Applying Hits',
  },
  'leader-specials': {
    title: 'Leader special actions',
    body:
      'Each of your Named Leader cards sits on the dashboard box of one die result. When you spend a matching die (a House die counts as any result), you may take that leader\'s special action instead of a standard one — unless the leader is in the Regeneration Tank. Once it is fully executed, flip the card facedown: it is spent until the start of the next round. Gurney Halleck and the Naibs have none; the Wild Maker\'s sits on the Desert Power box.',
    source: 'Rulebook p18–19 — Named Leader Special Actions; Atreides Leader cards',
  },
  atomics: {
    title: 'The Family Atomics',
    body:
      'Once any prescience marker is on step 8+, you may detonate them as a free action on one of your turns — or Our Family Atomics detonates them at once if a marker is on step 4+. Choose 1 of the 3 tokens and place it over its Mountain area: Splintered Rock, Hole in the Rock or Rimwall West. That area becomes Desert for the rest of the game (wormsigns, sandworms, storms). Splintered Rock exposes Hagga Basin; Hole in the Rock exposes Imperial Basin; Rimwall West exposes Imperial Basin and Arrakeen — Harkonnen legions there can be hit by storms and sandworms (the settlement is not conquered). A legion in the area moves to an adjacent free area (no enemy units, settlement or sietch, no sandworm) chosen by its opponent, or is destroyed if there is none.',
    source: 'Rulebook p8 — Free Area; p28 — Step 8; p29–30 — The Family Atomics; House Atreides card "Our Family Atomics"',
  },
  'the-voice-solo': {
    title: 'The Voice in solo',
    body:
      'The Voice forces your opponent to discard 1 Planning card. The solo Harkonnen never hold a hand (they play cards as they draw them), and the rulebook\'s solo changes (p42) don\'t mention The Voice — so as a house rule you discard the top card of the Reinforcements deck instead. Then play 1 Planning card as usual.',
    source: 'House Atreides card "The Voice"; Rulebook p40 (Mentat), p42 (solo card changes) — house rule',
  },
  'war-plan': {
    title: 'War Plan',
    body:
      'House Atreides card: move or attack with any legion. If a battle starts, you gain 1 Combat die in every round of that battle — on top of your units and any Planning cards you discard, but never more than 6 dice in total.',
    source: 'House Atreides Planning card "War Plan"; Rulebook p24 — Battle Sequence ("not possible … to roll more than 6 Combat dice")',
  },
  'battle-language': {
    title: 'Battle Language',
    body:
      'House Atreides card: move or make a surprise attack with a legion with a Leader. If a battle starts, in its first round your opponent cannot roll more than 4 Combat dice — units, stronghold rank and Harkonnen reinforcement discards all count toward that 4, so the bot discards only enough cards to reach it. From the second round the normal limit of 6 applies again.',
    source: 'House Atreides Planning card "Battle Language"; Rulebook p24 — Battle Sequence; solo p40 — reinforcements',
  },
  surprise: {
    title: 'Surprise attack',
    body:
      'Some actions and cards allow a surprise attack: in the first battle round only, the attacker adds 1 Special result to their Combat roll. It is a result, not a die, so it counts even at 6 dice. Like any Special it needs a Leader in the legion to become hits or shields, and an opposing Sardaukar or Fedaykin can cancel it.',
    source: 'Rulebook p24 — Battle Sequence, "Surprise attack"',
  },
  undefended: {
    title: 'Undefended strongholds',
    body:
      'Attacking a sietch or settlement with no defending units wins automatically — no dice are rolled. A destroyed sietch scores its rank in Supremacy; a destroyed settlement advances all prescience markers by its rank.',
    source: 'Rulebook p27 — Destroying Settlements',
  },
  'mahdi-moves': {
    title: 'How the Harkonnen move (Hard)',
    body:
      "If they can't attack, a Strategy die moves 2 different legions and a Leadership die 2 legions with a Leader. They move one at a time toward the target sietch, closest first, then highest Combat Power. Only legions with more Combat Power than its defenders march; if none has, they head for the nearest sietch they could beat, for that turn. A legion flies 2 areas when an ornithopter is available and that gets it closer, at most 1 ornithopter a turn. Legions already next to the target stay, unless they can merge into a stronger one there. They ignore impassable borders.",
    source: 'Rulebook p17–18 — Strategy, Leadership; p39–41 — Move the Legions, Harkonnen Movement Criteria',
  },
  'mahdi-house': {
    title: 'The Harkonnen House die (Hard)',
    body:
      'In solo play both effects are applied, top one first: replace 2 Regular Units with 2 Elites (in the legions closest to a sietch, then the strongest against its defenders), then place 1 harvester and 1 ornithopter. In a two-player game it is one or the other.',
    source: 'Rulebook p40 — House Action (solo); p18 — House Action (Harkonnen version)',
  },
  'troop-transport': {
    title: 'Troop transport (ornithopter)',
    body:
      'A Harkonnen legion may use 1 ornithopter in an air zone connected to the sector it starts in to move or attack 1 extra area away, jumping over impassable borders, enemy legions or sandworms. The ornithopter is removed when used. Max 1 per turn; in solo, ornithopters can\'t be used to attack legions.',
    source: 'Rulebook p23 — Troop-Transport; p39 — Attack a Legion, "Important"',
  },
  sandriding: {
    title: 'Sandriding (Atreides)',
    body:
      'A legion next to a wormsign or sandworm can move or attack across any number of consecutive areas holding one, and end in, or attack, an area next to the last of them. It can\'t cross an area with a Harkonnen legion (a lone harvester doesn\'t stop it) or an impassable border, and it can\'t end in or attack an area with a sandworm. When it attacks, it stays where it is until it wins, then it may advance.',
    source: 'Rulebook p23 — Sandriding; p24 — Battles; p26 — Advancing After a Battle; p31 — Sandworms and Legions',
  },
  'move-rules': {
    title: 'Where a legion may move',
    body:
      'Move to an adjacent free area: no enemy units or settlement, no sandworm, and room under the stacking limit (6 units, 5 under the CHOAM Ban). Solo Harkonnen ignore impassable borders. Atreides may sandride along wormsign/sandworm chains.',
    source: 'Rulebook p22 — Movement & Stacking Limit; p23 — Sandriding; p41 (Harkonnen ignore impassable borders)',
  },
  garrison: {
    title: 'Settlement garrison tokens',
    body:
      'Whenever a Harkonnen legion leaves an area with a settlement, place 2 Harkonnen deployment tokens there (1 black, 1 silver) from the pool. If the pool is empty, first reveal 2 tokens of your choice on the board, then place those.',
    source: 'Rulebook p41 — Placing Harkonnen Deployment Tokens; p42 — Harkonnen Deployment Tokens',
  },
  'wormsign-entry': {
    title: 'A Harkonnen legion enters a wormsign',
    body:
      'When a Harkonnen legion enters (or advances into) an area with a wormsign token, flip and resolve it immediately. Atreides legions never trigger wormsigns.',
    source: 'Rulebook p30 — Wormsigns & Sandworms',
  },
  'wormsign-flip': {
    title: 'Resolving wormsigns (Desert hazards)',
    body:
      'Flip every sign: Sand = false alarm. Sandworm = place a sandworm. Burrowing worm = sandworm only in deep desert. At most 4 signs spawn worms per phase (you discard the excess). Then: a harvester alone is destroyed (unless a carryall saves it); a Harkonnen legion must retreat, and if it can\'t, the worm attacks it. All tokens then shuffle back into the pool.',
    source: 'Rulebook p20 — 3. Desert Hazards; FAQ 3.1 (Harkonnen do retreat from sandworms)',
  },
  'carryall-save': {
    title: 'Carryall rescue',
    body:
      'Only during Desert hazards: when a sandworm would destroy a harvester, remove a carryall from an air zone connected to that sector instead. The harvester stays and the sandworm is still placed.',
    source: 'Rulebook p20 — Carryalls; p30 (not during Action Resolution)',
  },
  storms: {
    title: 'Coriolis storms',
    body:
      'Every Harkonnen legion on plateau, minor erg or desert is exposed (except the 5 central plateaus ringed by mountains; mountains are always safe). Roll 2 Combat dice per legion: each sword is 1 hit, each ✴ is 2 hits in deep desert, 1 in desert, 0 on plateau/minor erg. Hits follow the Harkonnen casualty order.',
    source: 'Rulebook p20 — 2. Resolve Coriolis Storms; p38 (solo hit criteria)',
  },
  'spice-harvest': {
    title: 'Spending Harkonnen spice',
    body:
      'Collect 1 spice per desert harvester, 2 per deep desert. Spend it all to stop imperium markers dropping (3 raises, 2 keeps, 0 drops), lowest first; extra spice raises the lowest. With every marker at the top and 7+ spice, the Harkonnen score 1 Supremacy instead. Leftover goes to the Spice Reserve (max 1). No stockpiling in solo.',
    source: 'Rulebook p21 — 4. Spice Harvesting; p38 — solo spending criteria',
  },
  'desert-power': {
    title: 'Desert Power availability',
    body:
      'A Desert Power action costs no die, but you may only take it when you have fewer unused Action dice than the Harkonnen (or a card/special grants it). Harkonnen "unused" dice are those not yet rolled and not locked on The Spice Must Flow board. Spending a die lowers both sides by 1, while Desert Power lowers only the Harkonnen, so the gap between the two counts is how many Desert Power actions are left this round. Keep "Used" up to date with the dice you have spent.',
    source: 'Rulebook p18 — Desert Power; p42 — Harkonnen Unused Action Dice',
  },
  'voluntary-reveal': {
    title: 'Voluntary reveals feed the bot',
    body:
      'Each sietch or Atreides deployment token you reveal voluntarily (Guerrilla Training) adds 1 Harkonnen Planning card to the Reinforcements deck — unless the Spacing Guild Ban is active. Reveals forced by an attack don\'t count.',
    source: 'Rulebook p42 — Revealing a Sietch or a Deployment Token',
  },
  'reveal-ornithopter': {
    title: 'No voluntary reveal under ornithopter cover',
    body:
      'You can never voluntarily reveal a sietch or deployment token in a sector connected to an air zone holding an ornithopter. You still reveal it when attacked, and attacking with a legion that holds tokens is allowed.',
    source: 'Rulebook p42 — Ornithopters Special Rule; FAQ 3.1',
  },
  'testing-station': {
    title: 'Ecological testing stations',
    body:
      'When an Atreides legion ends its move in (or advances into) a station\'s area, remove the station, reveal its symbol and advance that prescience marker 1 step.',
    source: 'Rulebook p31 — Ecological Testing Stations',
  },
  'atreides-roll': {
    title: 'Your Action dice',
    body:
      'Roll your 4 Action dice and place them on your dashboard by result. It has 2 slots per result: a 3rd die of the same result must be changed to another result, choosing those with the most free slots first. Each action spends a die showing its result; a House die counts as any result. Playing a Planning card spends any die. If you enter your roll, the app offers only the actions your dice allow.',
    source: 'Rulebook p17 — Action Resolution, Action Turns; p18 — House Action (Atreides)',
  },
  'bene-gesserit-atreides': {
    title: 'Your Bene Gesserit tokens',
    body:
      'You start with 1 token and take 1 more from the reserve each time the Supremacy marker reaches a Bene Gesserit step (4 and 7). At the start of the Action Resolution phase, after rolling, you may place 1 token (only 1) on an empty dashboard slot — on the result with the fewest of your dice (tie: you choose). It is an extra Action die for this round: take that result\'s action, play 1 Planning card, or any other use of a die, and it counts as a die for every dice rule (e.g. Desert Power). Once used it is removed from play. The app counts it as a 5th die; if the round ends with a die unused, it gives the token back.',
    source: 'Rulebook p33 — Bene Gesserit Tokens; p14 — Setup step 16; p10 — Supremacy Track',
  },
  'bene-gesserit': {
    title: 'Harkonnen Bene Gesserit tokens',
    body:
      'When the Harkonnen would gain a Bene Gesserit token, they take 1 Action die from The Spice Must Flow board into their unused dice instead; if none is left there, Supremacy advances 1 step.',
    source: 'Rulebook p42 — Harkonnen Bene Gesserit Tokens',
  },
  'game-setup': {
    title: 'Game setup before round 1',
    body:
      'Two things must be known before the first round. Setup step 6: the Harkonnen Starting Deployment tokens in each of the 6 settlements are flipped faceup and replaced with the figures they show, so the bot plans with its real units. Setup step 14: you draw 1 of the 6 Secret Objective cards; its 3 prescience scores are your win condition.',
    source: 'Rulebook p14 — Setup step 6 (solo: flip the tokens faceup); p15 — Setup step 14',
  },
  'prescience-claims': {
    title: 'Claiming Prescience cards',
    body:
      'Each Prescience card names the phase it is claimed in. Action Resolution cards: claim one the moment its requirements are met, on your turn or a Harkonnen turn (a card that says "spend 1 Action die" takes your action for that turn). End of the Round cards: check them only at the start of the round end — if the requirements are not met right then, the card cannot be claimed. At most 2 claims per round, from either phase, and claiming is optional. Your Secret Objective is checked straight after. Then claimed cards leave the game; choose which unclaimed ones to remove too and shuffle the rest back into the deck.',
    source: 'Rulebook p28 — Prescience Cards (Claim Timing, Discard or Reshuffle); p16 — End of the Round; FAQ 3.1 p3',
  },
  victory: {
    title: 'How the game ends',
    body:
      'The Harkonnen win when Supremacy reaches 10 — it advances 1 step every round end in solo, plus destroyed sietches (their rank) and spice surplus. You win when all three prescience markers reach your Secret Objective\'s targets.',
    source: 'Rulebook p10 — Victory; p39 — End of the Round (solo)',
  },
  'hawats-scheming': {
    title: "Hawat's Scheming (solo)",
    body:
      'The first copy played waits beside the board with no effect. When a second is played, discard both and apply the effect: Thufir Hawat leaves the game and Gaius Helen Mohiam enters play.',
    source: 'Rulebook p42 — Hawat\'s Scheming',
  },
  'harkonnen-attacks': {
    title: 'When the Harkonnen attack',
    body:
      'A Leadership or Strategy result attacks a sietch first (any sietch, with the nearest legion), else an adjacent Atreides legion; otherwise the legions move. The attacker needs a Combat Power greater than the defender: 1 per unit, 2 per deployment token, 1 per leader. Among sietches it takes the highest rank, even unrevealed; among your legions, the one with the highest Combat Power, then one with a Named Leader. On a tie, individual units count instead: Generic Leader 1, Regular Unit or Named Leader 2, Elite 3, Sardaukar or Fedaykin 4.',
    source: 'Rulebook p39 — Leadership and Strategy Actions; Combat Power',
  },
  'harvester-placement': {
    title: 'Where Harkonnen harvesters go',
    body:
      'At the start of each round, harvesters go into the Harvesting Sector in this order: empty Deep Desert areas not adjacent to an Atreides legion or sietch, then such Desert areas, then any free Deep Desert, then any free Desert. Any left over go to an adjacent sector (never the target sietch\'s). Carryalls then guard the most harvesters.',
    source: 'Rulebook p38 — Mahdi Solo Mode, Place Vehicles',
  },
  'muad-mode': {
    title: "Muad'Dib: an experimental fan-made mode",
    body:
      "You play the Harkonnen by the normal two-player rules and the app plays the Atreides. The bot follows playtest rules v0.2: each turn it does the first thing it can on a list of eight, from taking an undefended settlement to saving a sietch, attacking and building up. The app deals its cards and works out Leaders' Specials. Losses from sandworms, storms and cards are taken in the cheapest order; to choose others, edit the legion on the map afterwards.",
    source: "Not an official mode: Muad'Dib playtest rules v0.2 (fan-made)",
  },
  'muad-setup': {
    title: 'Harkonnen starting units',
    body:
      'Each settlement gets 1 token from each of the two Harkonnen Starting Deployment sets, at random. Flip them, replace them with the figures they show and enter those here, so the bot can judge your legions.',
    source: 'Rulebook p14 — Setup step 6',
  },
  'muad-dice': {
    title: 'Too many dice with one result',
    body:
      'The Harkonnen dashboard holds 3 dice per result, the Atreides one 2. Change each die over the limit to another result, starting with the ones that have the most free slots, one at a time in turns, you first. Enter the bot\'s dice as rolled; the app changes its extra ones.',
    source: 'Rulebook p17 — Action Resolution',
  },
  'muad-harvester': {
    title: 'Placing harvesters',
    body: 'Harvesters go in free Desert areas, 1 per area. An area with an Atreides legion, a sietch or a sandworm is not free for you.',
    source: 'Rulebook p16 — Vehicle Placement; p22 — free Areas',
  },
  'muad-air': {
    title: 'Placing ornithopters and carryalls',
    body: 'Ornithopters and carryalls go in Air Zones, 1 vehicle per Zone. Ornithopters transport legions or scout; carryalls can save harvesters from sandworms during Desert hazards.',
    source: 'Rulebook p16 — Vehicle Placement; p19 — Scouting; p23 — Troop-Transport',
  },
  'muad-moves': {
    title: 'Where your legion can go',
    body:
      'A legion moves to an adjacent area, and attacks an adjacent one. Impassable borders stop it. One ornithopter in an Air Zone connected to its Sector lets it move or attack 1 area further, and across impassable borders; that ornithopter is then removed. You get no free garrison when a legion leaves a settlement: that is a rule of the Mahdi solo mode.',
    source: 'Rulebook p22–23 — Moving Legions, Troop-Transport; p24 — Battles',
  },
  'muad-surprise': {
    title: 'Surprise attack',
    body: 'A Leadership die can make a surprise attack with a legion that has a Leader: add 1 Special result to your first Combat roll. The app adds it, so do not count it in the dice you enter.',
    source: 'Rulebook p18 — Leadership Action; p24 — Surprise Attack',
  },
  'muad-forced': {
    title: 'A result you must use',
    body: 'The bot played Truthtrance, which names one of your unused dice. You must use that result on this turn, so the other results are blocked until your next one.',
    source: "Truthtrance (House Atreides card, two-player text); Muad'Dib playtest rules v0.2",
  },
  'muad-scout': {
    title: 'Scouting',
    body: 'As a Free Action, remove 1 ornithopter to choose an area in a connected Sector and reveal any sietch and all Deployment tokens there. The Spacing Guild Ban forbids it.',
    source: 'Rulebook p19 — Free Actions, Scouting',
  },
  'muad-retreat': {
    title: 'Retreats',
    body:
      'After a combat round the attacker may cease the attack. If they go on, the defender may retreat, even from a settlement; the opposing player chooses the adjacent free area. A Harkonnen legion cannot retreat onto a wormsign. The attacker may then move in, which destroys a settlement. When defending, the bot itself never leaves a sietch.',
    source: 'Rulebook p24 and p26 — Continue the Battle, Retreat',
  },
  'muad-spice': {
    title: 'Spending spice',
    body:
      'A harvester on Desert gives 1 spice, on Deep Desert 2. Keeping an imperium marker costs 2 and raising it 1 step costs 3; otherwise it drops 1 step and its Ban starts. While Supremacy is at 5 or lower you may also spend 3 for 1 Supremacy, once per round. You can save 1 spice for the next round; the rest is lost.',
    source: 'Rulebook p21 — Spice Harvesting, Stockpiling, Spice Reserve, Imperium Bans',
  },
} satisfies Record<string, RuleRef>;

export type RuleId = keyof typeof RULES;
