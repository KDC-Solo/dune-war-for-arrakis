// Atreides named-leader special actions (rulebook p18–19, "Named Leader Special Actions"),
// read off the leader cards' special-action side (docs/images/attreides-card-*-back.jpg).
//  - Each card sits on the dashboard box of one die result. Spending a matching die (or a House
//    die, which counts as any result) lets you take the card's special action instead of a
//    standard one — unless the leader is in the Regeneration Tank.
//  - Once used the card is flipped facedown ("spent") until the start of the next round.
// Gurney Halleck and the Naibs have no special action. The Wild Maker's card sits on the Desert
// Power box: its special replaces a Desert Power action (no die).

import type { GameState } from './state';
import type { CardTool } from './atreidesTurn';
import { harkonnenDiceAvailable } from './spiceMustFlow';
import { atreidesDicePool } from './beneGesserit';
import { inTank } from './regenTank';

export type LeaderFace = 'leadership' | 'strategy' | 'deployment' | 'mentat' | 'house' | 'desert_power';

export interface LeaderSpecial {
  leader: string;
  face: LeaderFace;
  /** The special action, as printed. */
  text: string;
  /** Board shortcuts, in printed order (the rest is resolved on the table). */
  tools: CardTool[];
}

const PLAY: CardTool = { kind: 'play-card' };
export const WILD_MAKER = 'Wild Maker';

export const ATREIDES_LEADER_SPECIALS: readonly LeaderSpecial[] = [
  { leader: 'Lady Jessica', face: 'mentat', text: 'Draw 1 Planning card. Then, play 1 Planning card.', tools: [PLAY] },
  { leader: 'Reverend Mother Jessica', face: 'mentat', text: 'Draw 2 Planning cards. Then, play 1 Planning card.', tools: [PLAY] },
  {
    leader: 'Paul Atreides',
    face: 'leadership',
    text: 'Place Paul in any Legion. Then, move 2 different Legions with a Leader.',
    tools: [{ kind: 'place', where: 'legion', what: 'Paul Atreides' }, { kind: 'move', n: 2, filter: { leader: true } }],
  },
  {
    leader: "Paul-Muad'Dib",
    face: 'leadership',
    text: 'Take a Desert Power action. Then, move or make a Surprise Attack with a Legion with a Leader.',
    tools: [{ kind: 'desert-power' }, { kind: 'move', n: 1, filter: { leader: true } }, { kind: 'attack', surprise: true, filter: { leader: true } }],
  },
  { leader: 'Stilgar', face: 'strategy', text: 'Move 3 different Legions.', tools: [{ kind: 'move', n: 3 }] },
  {
    leader: 'Chani',
    face: 'deployment',
    text: 'Draw 2 Deployment tokens. Deploy 1 of them and 1 Leader (Naib or Named) in the same Sietch (shuffle the other back in the Deployment supply).',
    tools: [{ kind: 'deploy', draw2: true }],
  },
  {
    leader: 'Alia',
    face: 'house',
    text: 'If you have fewer unused Action dice than your opponent, discard 1 unused opponent Action die of your choice. Then, play 1 Planning card.',
    tools: [{ kind: 'hk-discard-die' }, PLAY],
  },
  { leader: WILD_MAKER, face: 'desert_power', text: 'Place 1 Sandworm in an empty Desert Area of your choice.', tools: [{ kind: 'place', where: 'empty-desert', what: '1 Sandworm (Wild Maker)' }] },
];

export const FACE_LABEL: Record<LeaderFace, string> = {
  leadership: 'Leadership',
  strategy: 'Strategy',
  deployment: 'Deployment',
  mentat: 'Mentat',
  house: 'House',
  desert_power: 'Desert Power',
};

export const leaderSpecial = (leader: string) => ATREIDES_LEADER_SPECIALS.find((l) => l.leader === leader);

/** Whether a leader's special can be taken now, and why not. The Wild Maker isn't a figure in a
 *  legion, so only "spent" is checked for it. */
export function leaderSpecialStatus(s: GameState, leader: string): { available: boolean; reason?: string } {
  if ((s.atreidesSpentLeaders ?? []).includes(leader)) return { available: false, reason: 'Spent this round' };
  if (leader === WILD_MAKER)
    return s.wildMakerInPlay ? { available: true } : { available: false, reason: 'Not in play — a Shai-Hulud card brings it in' };
  const figures = s.legions.filter((l) => l.faction === 'atreides').flatMap((l) => l.leaders).filter((x) => x.name === leader);
  if (figures.length === 0) return { available: false, reason: inTank(s, 'atreides', leader) ? 'In the Regeneration Tank' : 'Not on the board' };
  if (figures.every((x) => x.inRegenerationTank)) return { available: false, reason: 'In the Regeneration Tank' };
  return { available: true };
}

/** Flip the leader's card facedown until next round. */
export function spendLeaderSpecial(s: GameState, leader: string): GameState {
  const spent = s.atreidesSpentLeaders ?? [];
  return spent.includes(leader) ? s : { ...s, atreidesSpentLeaders: [...spent, leader] };
}

/** Alia: only when you have fewer unused action dice than the Harkonnen. */
export function aliaCanDiscard(s: GameState): boolean {
  const hkUnused = Math.max(0, harkonnenDiceAvailable(s) - (s.harkonnenDiceUsed ?? 0));
  const atUnused = Math.max(0, atreidesDicePool(s) - (s.atreidesDiceUsed ?? 0));
  return atUnused < hkUnused;
}

/** Alia: discard 1 unused Harkonnen die — they lose that turn this round. */
export function aliaDiscardHarkonnenDie(s: GameState): GameState {
  if (!aliaCanDiscard(s)) return s;
  return { ...s, harkonnenDiceUsed: (s.harkonnenDiceUsed ?? 0) + 1 };
}
