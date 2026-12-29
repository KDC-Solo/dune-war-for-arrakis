// What a player forgets between two evenings: the short reminders shown at each step, and the
// "How to play" guide. Plain words, from the rulebook; every point can carry the ⓘ of its rule.
// The app enforces none of this text. Keep reminders to 3 short points: they sit above the step.

import { SOLO_BANS } from './imperiumBans';
import { RULES, type RuleId } from './ruleRefs';
import type { GameState } from './state';

export type Mode = 'mahdi' | 'muad';
export const modeOf = (s: GameState): Mode => (s.muad ? 'muad' : 'mahdi');

export interface Point {
  /** Bold opening word(s). */
  lead?: string;
  text: string;
  rule?: RuleId;
}

// --- Reminders, one per step ---------------------------------------------------------------------

export type Topic =
  | 'vehicles' | 'turn' | 'harkonnen' | 'battle' | 'hazards' | 'spice' | 'end'
  | 'm-draw' | 'm-vehicles' | 'm-bot' | 'm-turn' | 'm-battle' | 'm-hazards' | 'm-spice' | 'm-end';

export interface Reminder {
  points: Point[];
  /** Where "How to play" opens from here. */
  chapter: string;
}

const WORM_RETREAT = 'A Harkonnen legion under a new sandworm must retreat. If it cannot, the worm attacks it.';

export const REMINDERS: Record<Topic, Reminder> = {
  vehicles: {
    chapter: 'round',
    points: [
      { lead: 'Harvesters', text: 'bring the Harkonnen spice.' },
      { lead: 'Ornithopters', text: 'let one of their legions go 1 area further.', rule: 'troop-transport' },
      { lead: 'Carryalls', text: 'save a harvester from a sandworm, only during Desert hazards.', rule: 'carryall-save' },
    ],
  },
  turn: {
    chapter: 'dice',
    points: [
      { text: 'Take 1 action, then the Harkonnen roll 1 die. The phase ends with their last die, even if you have dice left.', rule: 'action-turns' },
      { lead: 'Any die', text: 'can play a Planning card, whatever it shows.' },
      { lead: 'Desert Power', text: 'costs no die, but you need fewer unused dice than the Harkonnen.', rule: 'desert-power' },
    ],
  },
  harkonnen: {
    chapter: 'round',
    points: [
      { text: 'You roll for them; the app decides what they do. Make the change on the table, then confirm it here.', rule: 'mahdi-picks' },
      { text: 'They attack only with more Combat Power than you: 1 per unit, 2 per deployment token, 1 per leader.', rule: 'harkonnen-attacks' },
    ],
  },
  battle: {
    chapter: 'battle',
    points: [
      { lead: 'Dice:', text: '1 per unit, 1 per discarded Planning card, plus the rank when defending a sietch or settlement. Never more than 6.', rule: 'battle-dice' },
      { lead: 'Results:', text: 'a sword is 1 hit, a shield stops 1 hit, and a ✴ Special only works through a Leader (1 each).' },
      { lead: 'After each round', text: 'the attacker may stop. If the Harkonnen go on, you may retreat.', rule: 'retreat-solo' },
    ],
  },
  hazards: {
    chapter: 'desert',
    points: [
      { lead: 'Wormsigns:', text: 'every Desert area with a Harkonnen legion or harvester gets a token. Then flip them all.', rule: 'wormsign-flip' },
      { lead: 'Storms:', text: 'roll 2 Combat dice for each Harkonnen legion caught in the open.', rule: 'storms' },
      { text: 'Nothing in this phase hurts your own legions.' },
    ],
  },
  spice: {
    chapter: 'round',
    points: [
      { text: 'Each harvester still on the board gives them 1 spice, or 2 on Deep Desert.', rule: 'spice-harvest' },
      { text: 'Imperium markers they cannot pay for drop and start a Ban. The lowest marker sets their dice and vehicles next round.', rule: 'imperium-bans' },
    ],
  },
  end: {
    chapter: 'goal',
    points: [
      { text: 'Claim your cards first. Then you win if all 3 prescience markers have reached your Secret Objective.', rule: 'victory' },
      { text: 'If not, Supremacy goes up 1. The Harkonnen win at 10.' },
      { lead: 'Tidy up:', text: 'take the ornithopters and carryalls off the board, turn spent Leader cards faceup, and discard down to 6 Planning cards.' },
    ],
  },

  'm-draw': {
    chapter: 'goal',
    points: [
      { text: 'You win when Supremacy reaches 10. Destroy sietches to gain their rank; it does not rise by itself in this mode.' },
      { text: 'The bot wins at the end of a round when all 3 prescience markers have reached its Secret Objective.', rule: 'muad-mode' },
    ],
  },
  'm-vehicles': {
    chapter: 'round',
    points: [
      { lead: 'Harvesters:', text: 'Deep Desert gives 2 spice instead of 1, but more wormsigns turn into sandworms there.', rule: 'muad-harvester' },
      { lead: 'Ornithopters', text: 'carry a legion 1 area further, or scout.', rule: 'muad-air' },
      { lead: 'Carryalls', text: 'save a harvester from a sandworm, only during Desert hazards.', rule: 'carryall-save' },
    ],
  },
  'm-bot': {
    chapter: 'round',
    points: [
      { text: 'The app plays this turn for the Atreides. Do the listed changes on the table, answer what it asks, then tap Done.' },
      { text: 'A wrong answer is no problem: "Change last answer" takes it back.' },
    ],
  },
  'm-turn': {
    chapter: 'dice',
    points: [
      { text: 'Take 1 action. The phase ends when you have used your last die.' },
      { lead: 'Any die', text: 'can play a Planning card, whatever it shows.' },
      { lead: 'Leadership', text: 'only works with a legion that has a Leader.' },
    ],
  },
  'm-battle': {
    chapter: 'battle',
    points: [
      { lead: 'Dice:', text: '1 per unit, 1 per discarded Planning card, plus the rank when defending a sietch or settlement. Never more than 6.', rule: 'battle-dice' },
      { lead: 'Results:', text: 'a sword is 1 hit, a shield stops 1 hit, and a ✴ Special only works through a Leader (1 each).' },
      { lead: 'After each round', text: 'the attacker may stop. If they go on, the defender may retreat.', rule: 'muad-retreat' },
    ],
  },
  'm-hazards': {
    chapter: 'desert',
    points: [
      { lead: 'Wormsigns:', text: 'every Desert area with your legion or harvester gets a token. Then all are flipped.', rule: 'wormsign-flip' },
      { text: WORM_RETREAT.replace('A Harkonnen legion', 'Your legion') },
      { lead: 'Storms:', text: '2 Combat dice for each of your legions caught in the open. Mountains are safe.', rule: 'storms' },
    ],
  },
  'm-spice': {
    chapter: 'round',
    points: [
      { text: 'Keeping an imperium marker costs 2 spice, raising it costs 3. If you pay nothing it drops, and its Ban starts.', rule: 'muad-spice' },
      { text: 'Your lowest marker sets how many dice and vehicles you get next round.' },
    ],
  },
  'm-end': {
    chapter: 'goal',
    points: [
      { text: 'The bot wins now if all 3 prescience markers have reached its Secret Objective.', rule: 'muad-mode' },
    ],
  },
};

// --- The guide -------------------------------------------------------------------------------------

export interface Step extends Point {
  /** The phase this step is, so the guide can mark where the game stands. */
  phase?: GameState['phase'];
}
export interface Chapter {
  id: string;
  title: string;
  /** Numbered (done in this order) or bullets. */
  ordered?: boolean;
  points: Step[];
}

const MARKERS: Point = {
  lead: 'Prescience rises',
  text: 'by claiming Prescience cards (up to 2 a round), by taking an ecological testing station (1 step), and by destroying settlements: all 3 markers go up by its rank, which is 3 for Arrakeen, 2 for Carthag and 1 for a village.',
  rule: 'prescience-claims',
};
const BATTLE = (m: Mode): Step[] => [
  { lead: 'Attack', text: 'an area next to yours. Flip the sietch token and any deployment tokens in the fight. Your attacking legion stays where it is.' },
  { lead: 'Discard', text: 'Planning cards if you want: 1 more die each, the attacker first.', rule: 'hand-discards' },
  { lead: 'Roll', text: '1 Combat die per unit, 1 per discarded card, plus the rank for the defender of a sietch or settlement. Never more than 6. Leaders add no dice.', rule: 'battle-dice' },
  { lead: 'Read the dice:', text: 'a sword is 1 hit and a shield stops 1 hit. A ✴ Special works only through a Leader, 1 each: a Naib or Bashar makes it 1 hit, a Named Leader does what the card says. Each Fedaykin or Sardaukar cancels 1 enemy shield.' },
  { lead: 'Take the hits:', text: 'for each, remove a Regular, turn an Elite, Fedaykin or Sardaukar into a Regular, or remove a Leader.', ...(m === 'mahdi' ? { rule: 'harkonnen-hits' as const } : {}) },
  { lead: 'Go on or stop:', text: `the attacker may stop. Going on against a settlement or sietch costs the attacker 1 hit first${m === 'mahdi' ? ' (not the Harkonnen, in solo)' : ''}. Then the defender may retreat${m === 'mahdi' ? ', but the Harkonnen never do' : ''}.`, rule: m === 'mahdi' ? 'retreat-solo' : 'muad-retreat' },
  { lead: 'Won?', text: 'You may move the whole legion in. That is what destroys a settlement or sietch.', rule: 'undefended' },
];
const LEGION_WORDS = (m: Mode): Point[] => [
  { lead: 'Legion:', text: 'all figures of one side in one area.' },
  { lead: 'Unit:', text: 'a Regular, an Elite, or a Special Elite (Fedaykin for the Atreides, Sardaukar for the Harkonnen). A facedown deployment token counts as 1 unit.' },
  { lead: 'Leader:', text: 'a Naib (Atreides) or Bashar (Harkonnen), or a Named Leader such as Stilgar. Leaders are not units and never move alone.' },
  { lead: 'Stacking limit:', text: 'at most 6 units in an area. Leaders do not count.', rule: 'stacking-reveal' },
  { lead: 'Settlement:', text: 'the 6 Harkonnen towns: Arrakeen, Carthag and 4 villages. A sietch is an Atreides settlement.' },
  { lead: 'Rank:', text: 'the number on a sietch or settlement. It adds dice in defence and is what the winner scores.' },
  { lead: 'Free area:', text: 'one without enemy units, an enemy settlement or a sandworm.', rule: m === 'mahdi' ? 'move-rules' : 'muad-moves' },
  { lead: 'Regeneration Tank:', text: 'where a removed Named Leader waits. It moves 1 step each time that side spends a die, then the Leader can be deployed again.', rule: 'regeneration-tank' },
];

const CHAPTERS: Record<Mode, Chapter[]> = {
  mahdi: [
    {
      id: 'goal', title: 'Who wins, and how',
      points: [
        { lead: 'You (Atreides) win', text: 'when all 3 prescience markers reach the scores on your Secret Objective. Check at the end of every round, and at once if you destroy Arrakeen.', rule: 'victory' },
        { lead: 'The Harkonnen win', text: 'as soon as Supremacy reaches 10. It rises 1 every round by itself, and by the rank of each sietch they destroy. Waiting helps them, not you.', rule: 'victory' },
        MARKERS,
      ],
    },
    {
      id: 'round', title: 'A round, step by step', ordered: true,
      points: [
        { phase: 'start', lead: 'Start:', text: 'draw 1 House Atreides and 1 Fremen Ally card, and reveal 2 Prescience cards. The app draws the harvesting sector and the target sietch.', rule: 'round-start-draws' },
        { phase: 'vehicle_placement', lead: 'Vehicles:', text: 'put the Harkonnen vehicles where the app shows them.', rule: 'harvester-placement' },
        { phase: 'action_resolution', lead: 'Actions:', text: 'roll your 4 dice. You take 1 action, then the Harkonnen roll 1 die and do what it says. Go on until their last die is used.', rule: 'action-turns' },
        { phase: 'desert_hazards', lead: 'Hazards:', text: 'sandworms and storms hit the Harkonnen in the open.', rule: 'wormsign-flip' },
        { phase: 'spice_harvesting', lead: 'Spice:', text: 'the remaining harvesters pay for the 3 imperium markers. A marker they cannot pay for drops and starts a Ban.', rule: 'spice-harvest' },
        { phase: 'end', lead: 'End:', text: 'claim End of the Round Prescience cards and check whether you win. Then take the ornithopters and carryalls away, turn spent Leader cards faceup and keep at most 6 Planning cards. Supremacy goes up 1.', rule: 'prescience-claims' },
      ],
    },
    {
      id: 'dice', title: 'What your dice do',
      points: [
        { lead: 'Strategy:', text: 'move 2 different legions, or attack with 1.' },
        { lead: 'Leadership:', text: 'move 2 different legions that have a Leader, or make a surprise attack with one.', rule: 'surprise' },
        { lead: 'Deployment:', text: 'place 1 deployment token and 1 Leader on the same sietch.' },
        { lead: 'Mentat:', text: 'draw 2 Planning cards.' },
        { lead: 'House:', text: 'use it as any other result.' },
        { lead: 'Any die:', text: 'play 1 Planning card from your hand.' },
        { lead: 'Leader special:', text: "a Named Leader's own action instead of the normal one, with the matching die. Once a round for each Leader.", rule: 'leader-specials' },
        { lead: 'No die, Desert Power:', text: 'place 2 wormsigns, move 2 sandworms, or attack with 1. Only while you have fewer unused dice than the Harkonnen.', rule: 'desert-power' },
        { lead: 'Bene Gesserit token:', text: 'after rolling, place 1 as an extra die for this round.', rule: 'bene-gesserit-atreides' },
      ],
    },
    {
      id: 'move', title: 'Moving your legions',
      points: [
        { text: 'A legion moves to 1 adjacent free area, not across an impassable border. You may move only part of it.', rule: 'move-rules' },
        { lead: 'Sandriding:', text: 'next to a wormsign or sandworm, a legion can cross any chain of them in one move, and move or attack on the far side.' },
        { text: 'End your move on a harvester without a legion and it is destroyed.' },
        { text: 'End your move on a testing station and you take it.', rule: 'testing-station' },
        { text: 'You may flip your own deployment tokens at any time in your turn, but each one usually gives the Harkonnen a card.', rule: 'voluntary-reveal' },
      ],
    },
    { id: 'battle', title: 'A battle, step by step', ordered: true, points: BATTLE('mahdi') },
    {
      id: 'desert', title: 'Sandworms and storms',
      points: [
        { lead: 'Wormsign tokens:', text: 'sand is a false alarm. A sandworm appears. A burrowing worm appears only in Deep Desert.', rule: 'wormsign-flip' },
        { text: `${WORM_RETREAT} A harvester alone there is destroyed.`, rule: 'carryall-save' },
        { lead: 'Your sandworms', text: 'attack up to 2 areas away with Desert Power, then leave the board. Not into Mountains.', rule: 'sandworm-attack' },
        { lead: 'Storms', text: 'roll 2 dice against each Harkonnen legion on Plateau, Minor Erg or Desert. Mountains and the 5 central plateaus are safe.', rule: 'storms' },
        { lead: 'Family Atomics:', text: 'once a prescience marker reaches step 8, turn 1 of 3 Mountain areas into Desert, for good.', rule: 'atomics' },
      ],
    },
    {
      id: 'markers', title: 'The six markers',
      points: [
        { text: "The 3 arrows are the Harkonnen's spice payments. A Ban is what goes wrong for them when an arrow drops.", rule: 'imperium-bans' },
        { lead: 'CHOAM:', text: `the yellow arrow. Its Ban: ${SOLO_BANS.choam}` },
        { lead: 'Spacing Guild:', text: `the black arrow. Its Ban: ${SOLO_BANS.spacing_guild}` },
        { lead: 'Landsraad:', text: `the light blue arrow. Its Ban: ${SOLO_BANS.landsraad}` },
        { text: 'The 3 round tokens are your prescience. All 3 must reach your Secret Objective.', rule: 'victory' },
        { lead: 'Kwisatz Haderach:', text: 'the green eye.' },
        { lead: 'Sand Dwellers:', text: 'the orange diamond.' },
        { lead: 'Jihad:', text: 'the red banner.' },
      ],
    },
    {
      id: 'words', title: 'Words you will meet',
      points: [
        ...LEGION_WORDS('mahdi'),
        { lead: 'Combat Power:', text: 'how the Harkonnen decide to attack. 1 per unit, 2 per deployment token, 1 per leader.', rule: 'harkonnen-attacks' },
        { lead: 'Target sietch:', text: 'the one the Harkonnen march on this round.', rule: 'target-sietch' },
        { lead: 'Reinforcements deck:', text: 'facedown cards the Harkonnen discard in battle to reach 6 dice.', rule: 'reinforcements' },
        { lead: 'Ban:', text: 'a handicap for the Harkonnen when an imperium marker drops.', rule: 'imperium-bans' },
      ],
    },
  ],
  muad: [
    {
      id: 'goal', title: 'Who wins, and how',
      points: [
        { lead: 'You (Harkonnen) win', text: 'as soon as Supremacy reaches 10. Each sietch you destroy gives its rank. While it is at 5 or lower you can also buy 1 step a round for 3 spice. It does not rise by itself in this mode.', rule: 'muad-spice' },
        { lead: 'The bot (Atreides) wins', text: 'when all 3 prescience markers reach its Secret Objective, checked at the end of every round and at once if it destroys Arrakeen.', rule: 'muad-mode' },
        { ...MARKERS, rule: undefined },
      ],
    },
    {
      id: 'round', title: 'A round, step by step', ordered: true,
      points: [
        { phase: 'vehicle_placement', lead: 'Draw and place:', text: "draw 1 House Harkonnen and 1 Corrino Ally card. The app deals the bot's cards. Place your harvesters, ornithopters and carryalls.", rule: 'muad-harvester' },
        { phase: 'action_resolution', lead: 'Actions:', text: 'both sides roll. The bot goes first, then you, 1 action each, until your last die is used.', rule: 'muad-dice' },
        { phase: 'desert_hazards', lead: 'Hazards:', text: 'sandworms and storms hit your legions and harvesters in the open.', rule: 'wormsign-flip' },
        { phase: 'spice_harvesting', lead: 'Spice:', text: 'collect it and spend it on your 3 imperium markers. They set your dice and vehicles.', rule: 'muad-spice' },
        { phase: 'end', lead: 'End:', text: 'the bot may claim Prescience cards and win. Then take your ornithopters and carryalls off, turn spent Leader cards faceup and keep at most 6 Planning cards.' },
      ],
    },
    {
      id: 'dice', title: 'What your dice do',
      points: [
        { lead: 'Strategy:', text: 'move 2 different legions, or attack with 1.' },
        { lead: 'Leadership:', text: 'move 2 different legions that have a Leader, or make a surprise attack with one.', rule: 'muad-surprise' },
        { lead: 'Deployment:', text: 'deploy 3 Regulars and 1 Leader to your settlements.' },
        { lead: 'Mentat:', text: 'draw 2 Planning cards.' },
        { lead: 'House:', text: 'replace 2 Regulars with 2 Elites, or place 2 vehicles.' },
        { lead: 'Any die:', text: 'play 1 Planning card from your hand.' },
        { lead: 'Leader special:', text: "a Named Leader's own action instead of the normal one, with the matching die. Once a round for each Leader." },
        { lead: 'No die, scouting:', text: 'remove 1 ornithopter to reveal a sietch and its tokens.', rule: 'muad-scout' },
        { lead: 'Forced die:', text: "the bot's Truthtrance card can name the die you use next.", rule: 'muad-forced' },
      ],
    },
    {
      id: 'move', title: 'Moving your legions',
      points: [
        { text: 'A legion moves to 1 adjacent free area, not across an impassable border. You may move only part of it.', rule: 'muad-moves' },
        { lead: 'Troop-transport:', text: 'remove 1 connected ornithopter to move or attack 1 area further, over borders and enemies. Once a turn.', rule: 'muad-air' },
        { text: 'Entering a wormsign flips it at once.', rule: 'wormsign-entry' },
        { text: 'Settlements you leave empty fall without a fight.', rule: 'undefended' },
      ],
    },
    { id: 'battle', title: 'A battle, step by step', ordered: true, points: BATTLE('muad') },
    {
      id: 'desert', title: 'Sandworms and storms',
      points: [
        { lead: 'Wormsign tokens:', text: 'sand is a false alarm. A sandworm appears. A burrowing worm appears only in Deep Desert.', rule: 'wormsign-flip' },
        { text: `${WORM_RETREAT} A harvester alone there is destroyed, unless a carryall saves it.`, rule: 'carryall-save' },
        { lead: "The bot's sandworms", text: 'can attack your legions up to 2 areas away, except in Mountains.', rule: 'sandworm-attack' },
        { lead: 'Storms', text: 'roll 2 dice against each of your legions on Plateau, Minor Erg or Desert. Mountains and the 5 central plateaus are safe.', rule: 'storms' },
      ],
    },
    {
      id: 'markers', title: 'The six markers',
      points: [
        { text: 'The 3 arrows are your spice payments. A Ban is what goes wrong for you when an arrow drops.', rule: 'imperium-bans' },
        { lead: 'CHOAM:', text: 'the yellow arrow. Its Ban: at most 5 of your units in an area, not 6.' },
        { lead: 'Spacing Guild:', text: 'the black arrow. Its Ban: you cannot scout.' },
        { lead: 'Landsraad:', text: 'the light blue arrow. Its Ban: you cannot discard cards for Combat dice.' },
        { text: "The 3 round tokens are the bot's prescience. All 3 must reach its Secret Objective.", rule: 'muad-mode' },
        { lead: 'Kwisatz Haderach:', text: 'the green eye.' },
        { lead: 'Sand Dwellers:', text: 'the orange diamond.' },
        { lead: 'Jihad:', text: 'the red banner.' },
      ],
    },
    {
      id: 'words', title: 'Words you will meet',
      points: [
        ...LEGION_WORDS('muad'),
        { lead: 'Pressing:', text: 'the bot is behind and you are close to 10, so it goes for your settlements this round.', rule: 'muad-mode' },
        { lead: 'Ban:', text: 'a handicap for you when an imperium marker drops.', rule: 'imperium-bans' },
      ],
    },
  ],
};

export const guideFor = (m: Mode): Chapter[] => CHAPTERS[m];

/** Rules of the Mahdi solo mode only: they would mislead someone playing against Muad'Dib. */
const MAHDI_ONLY: readonly RuleId[] = [
  'mahdi-picks', 'harkonnen-dice', 'action-turns', 'reroll', 'target-sietch', 'card-draws', 'no-effect-card', 'mentat',
  'round-start-draws', 'leader-special', 'reinforcements', 'harkonnen-cease', 'harkonnen-hits', 'garrison', 'troop-transport',
  'spice-harvest', 'voluntary-reveal', 'reveal-ornithopter', 'bene-gesserit', 'game-setup', 'victory', 'hawats-scheming',
  'harkonnen-attacks', 'harvester-placement', 'the-voice-solo', 'retreat-solo', 'prescience-claims', 'leader-specials', 'bene-gesserit-atreides', 'move-rules', 'atreides-roll', 'desert-power', 'settlement-gone', 'continue-hit',
];

/** The rule notes of a mode, by title. */
export function rulesOf(m: Mode): RuleId[] {
  return (Object.keys(RULES) as RuleId[])
    .filter((id) => (m === 'mahdi' ? !id.startsWith('muad-') : !MAHDI_ONLY.includes(id)))
    .sort((a, b) => RULES[a].title.localeCompare(RULES[b].title));
}

/** Rule notes with every word typed, in the title first. */
export function searchRules(m: Mode, query: string): RuleId[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const all = rulesOf(m);
  if (words.length === 0) return all;
  const has = (t: string) => words.every((w) => t.toLowerCase().includes(w));
  const titled = all.filter((id) => has(RULES[id].title));
  return [...titled, ...all.filter((id) => !titled.includes(id) && has(`${RULES[id].title} ${RULES[id].body}`))];
}
