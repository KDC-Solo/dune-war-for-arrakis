// "Beating the Harkonnen": strategy tips for the Mahdi solo game, each grounded in a rule the
// AI follows. Advice only: the app enforces none of it. Shown in the More sheet, each tip with
// the ⓘ buttons of its rules.

import type { RuleId } from './ruleRefs';

export interface Tip {
  title: string;
  points: string[];
  rules: RuleId[];
}

export const HARKONNEN_TIPS: Tip[] = [
  {
    title: 'Make your sietches too strong to attack',
    rules: ['harkonnen-attacks', 'mahdi-moves', 'target-sietch'],
    points: [
      'The AI attacks a sietch or legion only with a greater Combat Power: 1 per unit, 2 per deployment token, 1 per leader (p39).',
      'Facedown deployment tokens are the cheapest defence: 2 each.',
      "Don't count on a tie. The rulebook then compares individual units (Regular or Named Leader 2, Elite 3, Fedaykin 4), so stay ahead.",
      'It goes for the highest-rank sietch it can beat, even unrevealed, and each sietch lost scores Supremacy equal to its rank (p27, p39). Guard your rank 3s first.',
      'On Hard, a Strategy or Leadership die moves 2 legions and one may fly 2 areas (p40–41), so a legion 3 areas away can be next to your sietch after 1 die.',
      "If no Harkonnen legion can beat the target sietch's defenders, the legions head for the nearest sietch they can beat (p40). A strong defence pushes the AI around.",
    ],
  },
  {
    title: 'Starve their spice',
    rules: ['harvester-placement', 'desert-power', 'imperium-bans', 'spice-harvest'],
    points: [
      'The Harvesting Sector is face up at the start of the round, before vehicles are placed (p37).',
      'Harvesters take empty Deep Desert areas not next to an Atreides legion or sietch first (p38). Legions near the deep deserts of that sector push them into 1-spice Desert areas.',
      'Sandworms destroy harvesters. Desert Power costs no die but needs fewer unused dice than the Harkonnen (p18): spend your dice early, then call the worms.',
      'Less spice drops the imperium markers: fewer Harkonnen dice next round and Bans (p21). Landsraad stops reinforcement dice in battle, Spacing Guild makes your reveals free, CHOAM lowers their stacking limit to 5.',
      'With every marker at the top and 7+ spice, they score 1 Supremacy (p38).',
    ],
  },
  {
    title: "Don't feed their Reinforcements deck",
    rules: ['voluntary-reveal', 'reinforcements'],
    points: [
      'Each sietch or deployment token you reveal voluntarily adds a Harkonnen card to the deck, unless the Spacing Guild Ban is active (p42).',
      'In every battle round they discard those cards to roll up to 6 dice (p41), and the deck already gains 2 cards each round (p37).',
      'Reveal only when it wins you something, ideally under the Spacing Guild Ban.',
    ],
  },
  {
    title: 'Raid their settlements',
    rules: ['undefended', 'victory'],
    points: [
      'Destroying a settlement advances all three prescience markers: Arrakeen 3, Carthag 2, a Pyon Village 1 (p27).',
      'Only a legion that wins the battle destroys it. Sandworms, storms and cards cannot (p27).',
      'When a Harkonnen legion marches out of a settlement, only 2 facedown deployment tokens stay behind (Combat Power 4, p41). Strike then.',
      'If destroying Arrakeen brings your markers to your Secret Objective, you win at once (FAQ 3.1).',
    ],
  },
  {
    title: 'Punish their attacks',
    rules: ['harkonnen-cease'],
    points: [
      'Harkonnen legions never retreat. They stop only when, at the start of a combat round, they are at half your Combat Power or less (p41), so attackers often end the battle badly hurt.',
      'A weakened Harkonnen legion next to yours is a good counter-attack target.',
    ],
  },
  {
    title: 'Race the Supremacy clock',
    rules: ['victory', 'prescience-claims'],
    points: [
      'Supremacy rises 1 step every round end even if the Harkonnen do nothing (p39). Every round counts.',
      'Push the prescience marker that lags furthest behind your Secret Objective.',
      'Claim up to 2 Prescience cards each round. End of the Round cards are checked only at the round end, so be in position before the last die (p28).',
    ],
  },
  {
    title: 'Keep your Named Leaders alive',
    rules: ['regeneration-tank'],
    points: [
      'A Named Leader who dies goes to your Regeneration Tank and usually comes back only after 3 of your turns that spend a die (p27).',
      'After your strongest legion, the AI prefers to attack a legion with a Named Leader in it (p39).',
    ],
  },
];
