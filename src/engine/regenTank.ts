// The Regeneration Tanks (rulebook p27, FAQ 3.1): where Named Leaders wait after leaving the board
// as casualties or by a card's effect.
//  - Sietch Tabr (Atreides) has 3 slots, Giedi Prime (Harkonnen) 5.
//  - A leader enters on the leftmost slot. If it is taken, that figure is bumped 1 step right,
//    and it may bump the next one in turn.
//  - Each time a player spends 1 Action die (or a Bene Gesserit token) for their Action turn,
//    every figure ALREADY in that player's tank moves 1 step right, at the end of the turn
//    (FAQ). Desert Power actions don't move it.
//  - A figure moved off the rightmost slot leaves the tank and can be placed or deployed again
//    from the following turn.
//
// Storage: the names in each tank, in the order they arrived, plus a name → slot map. A name with
// no slot arrived since the tank was last settled and still has to take the leftmost slot (with
// bumps). Each tank is settled at turn boundaries, so arrivals during a turn don't move at that
// turn's end ("already in", p27).
// Harkonnen names live in harkonnenReserve.regenerationTank (the AI's pool reads it).

import type { GameState, Legion } from './state';

export type TankFaction = 'atreides' | 'harkonnen';
export const TANK_SIZE: Record<TankFaction, number> = { atreides: 3, harkonnen: 5 };

interface Tank {
  names: string[];
  slots: Record<string, number>;
}

function readTank(s: GameState, f: TankFaction): Tank {
  const t =
    f === 'atreides'
      ? { names: s.atreidesTank ?? [], slots: s.atreidesTankSlots ?? {} }
      : { names: s.harkonnenReserve.regenerationTank ?? [], slots: s.harkonnenReserve.regenerationSlots ?? {} };
  // Older saves could list a leader twice.
  return { names: [...new Set(t.names)], slots: t.slots };
}

function writeTank(s: GameState, f: TankFaction, t: Tank): GameState {
  return f === 'atreides'
    ? { ...s, atreidesTank: t.names, atreidesTankSlots: t.slots }
    : { ...s, harkonnenReserve: { ...s.harkonnenReserve, regenerationTank: t.names, regenerationSlots: t.slots } };
}

/**
 * Put the waiting arrivals on the leftmost slot, in arrival order, bumping figures to the right
 * (a figure bumped off the rightmost slot leaves the tank). Returns the arrivals and who left.
 */
function placeArrivals(t: Tank, size: number): { tank: Tank; fresh: Set<string>; left: string[] } {
  const occ: (string | null)[] = Array.from({ length: size }, () => null);
  const fresh = new Set<string>();
  const left: string[] = [];
  for (const n of t.names) {
    const slot = t.slots[n];
    if (slot === undefined || slot < 0 || slot >= size || occ[slot] !== null) fresh.add(n);
    else occ[slot] = n;
  }
  for (const n of t.names) {
    if (!fresh.has(n)) continue;
    // Shift the occupied run that starts at slot 0 one step right.
    let end = 0;
    while (end < size && occ[end] !== null) end++;
    if (end === size) {
      left.push(occ[size - 1]!);
      end = size - 1;
    }
    for (let i = end; i > 0; i--) occ[i] = occ[i - 1];
    occ[0] = n;
  }
  const slots: Record<string, number> = {};
  occ.forEach((n, i) => {
    if (n) slots[n] = i;
  });
  return { tank: { names: t.names.filter((n) => !left.includes(n)), slots }, fresh, left };
}

/** Move every figure not in `fresh` 1 step right; the one on the rightmost slot leaves. */
function advance(t: Tank, size: number, fresh: Set<string>): { tank: Tank; left: string[] } {
  const left: string[] = [];
  const slots = { ...t.slots };
  for (const n of [...t.names].sort((a, b) => (slots[b] ?? 0) - (slots[a] ?? 0))) {
    if (fresh.has(n)) continue;
    if (slots[n] >= size - 1) {
      left.push(n);
      delete slots[n];
    } else slots[n] += 1;
  }
  return { tank: { names: t.names.filter((n) => !left.includes(n)), slots }, left };
}

/** A leader who left the tank: Harkonnen ones go back to the pool the AI deploys from. */
function release(s: GameState, f: TankFaction, left: string[]): GameState {
  if (f === 'atreides' || left.length === 0) return s;
  const r = s.harkonnenReserve;
  const back = left.filter((n) => !r.namedLeaders.includes(n) && !(r.removedLeaders ?? []).includes(n));
  return { ...s, harkonnenReserve: { ...r, namedLeaders: [...r.namedLeaders, ...back] } };
}

/** The tank's slots, left to right (arrivals not yet settled are shown on the leftmost slot). */
export function tankSlots(s: GameState, f: TankFaction): (string | null)[] {
  const size = TANK_SIZE[f];
  const { tank } = placeArrivals(readTank(s, f), size);
  const out: (string | null)[] = Array.from({ length: size }, () => null);
  for (const n of tank.names) out[tank.slots[n]] = n;
  return out;
}

export const inTank = (s: GameState, f: TankFaction, name: string) => readTank(s, f).names.includes(name);

/** Leaders that came out of the tank when it last moved (shown until it moves again). */
export const tankReturned = (s: GameState, f: TankFaction): string[] => s.tankReturned?.[f] ?? [];

const hasPieces = (l: Legion) =>
  l.units.regular + l.units.elite + l.units.special_elite + l.deploymentTokens + l.leaders.length > 0;

/**
 * Send a Named Leader to the leftmost slot of its tank: the figure leaves the board (and, for the
 * Harkonnen, the pool of leaders waiting to deploy). An empty legion is cleared.
 */
export function sendToTank(s: GameState, f: TankFaction, name: string): GameState {
  const t = readTank(s, f);
  if (t.names.includes(name)) return s;
  const legions = s.legions
    .map((l) =>
      l.faction === f && l.leaders.some((ld) => ld.kind === 'named' && ld.name === name)
        ? { ...l, leaders: l.leaders.filter((ld) => !(ld.kind === 'named' && ld.name === name)) }
        : l,
    )
    .filter((l) => l.faction !== f || hasPieces(l));
  let next: GameState = { ...s, legions };
  if (f === 'harkonnen') {
    next = { ...next, harkonnenReserve: { ...next.harkonnenReserve, namedLeaders: next.harkonnenReserve.namedLeaders.filter((n) => n !== name) } };
  }
  const cur = readTank(next, f);
  return writeTank(next, f, { names: [...cur.names, name], slots: cur.slots });
}

/**
 * Take a leader out of the tank by hand (a correction, or a card that frees them). A Harkonnen
 * leader goes back to the pool.
 */
export function releaseFromTank(s: GameState, f: TankFaction, name: string): GameState {
  const t = readTank(s, f);
  if (!t.names.includes(name)) return s;
  const slots = { ...t.slots };
  delete slots[name];
  return release(writeTank(s, f, { names: t.names.filter((n) => n !== name), slots }), f, [name]);
}

/** Settle one tank: place arrivals and, when `move`, move everyone already in it 1 step. */
function settle(s: GameState, f: TankFaction, move: boolean): { state: GameState; left: string[] } {
  const size = TANK_SIZE[f];
  const placed = placeArrivals(readTank(s, f), size);
  let tank = placed.tank;
  const left = [...placed.left];
  if (move) {
    const moved = advance(tank, size, placed.fresh);
    tank = moved.tank;
    left.push(...moved.left);
  }
  return { state: release(writeTank(s, f, tank), f, left), left };
}

/**
 * The end of `owner`'s Action turn. Their tank moves 1 step if they spent an Action die (or a Bene
 * Gesserit token) this turn; leaders who arrived during the turn stay put. Arrivals in the other
 * tank take their slot now, so they count as "already in" by that player's next turn.
 * Idempotent per die: `tankTicks` remembers how many dice have moved the tank this round.
 */
export function endTurnTanks(s: GameState, owner: TankFaction): GameState {
  const used = (owner === 'atreides' ? s.atreidesDiceUsed : s.harkonnenDiceUsed) ?? 0;
  const ticks = s.tankTicks ?? { atreides: 0, harkonnen: 0 };
  const move = used > ticks[owner];
  const otherF: TankFaction = owner === 'atreides' ? 'harkonnen' : 'atreides';
  const mine = settle(s, owner, move);
  const other = settle(mine.state, otherF, false);
  const returned = { atreides: tankReturned(s, 'atreides'), harkonnen: tankReturned(s, 'harkonnen') };
  // The owner's list is replaced each time their tank moves; bumps out of a full tank add to it.
  returned[owner] = move ? mine.left : [...returned[owner], ...mine.left];
  returned[otherF] = [...returned[otherF], ...other.left];
  return { ...other.state, tankTicks: { ...ticks, [owner]: Math.max(used, ticks[owner]) }, tankReturned: returned };
}

/** True while the Harkonnen have spent a die whose tank step hasn't been taken yet. */
export const harkonnenTankOwed = (s: GameState): boolean => (s.harkonnenDiceUsed ?? 0) > (s.tankTicks?.harkonnen ?? 0);

/** Between turns (a new phase or round): place every arrival without moving anyone. */
export function placeTankArrivals(s: GameState): GameState {
  return settle(settle(s, 'atreides', false).state, 'harkonnen', false).state;
}

/**
 * Paul-Muad'Dib and Reverend Mother Jessica take the place of Paul Atreides and Lady Jessica
 * wherever those are, the Regeneration Tank included (p31). Runs after every change.
 */
export function syncTankReplacements(s: GameState): GameState {
  const t = readTank(s, 'atreides');
  if (t.names.length === 0) return s;
  const swaps: [string, string, number][] = [
    ['Paul Atreides', "Paul-Muad'Dib", 0],
    ['Lady Jessica', 'Reverend Mother Jessica', 1],
  ];
  let names = t.names;
  let slots = t.slots;
  for (const [from, to, marker] of swaps) {
    if (!names.includes(from) || s.tracks.prescience[marker] < 3) continue;
    names = names.includes(to) ? names.filter((n) => n !== from) : names.map((n) => (n === from ? to : n));
    slots = { ...slots };
    if (slots[from] !== undefined && slots[to] === undefined) slots[to] = slots[from];
    delete slots[from];
  }
  return names === t.names ? s : writeTank(s, 'atreides', { names, slots });
}

/** Named leaders of `f` on the board in `before` and gone from it in `after` (battle casualties). */
export function lostNamedLeaders(before: Legion[], after: Legion[], f: TankFaction): string[] {
  const names = (ls: Legion[]) =>
    new Set(ls.filter((l) => l.faction === f).flatMap((l) => l.leaders.filter((ld) => ld.kind === 'named' && ld.name).map((ld) => ld.name!)));
  const now = names(after);
  return [...names(before)].filter((n) => !now.has(n));
}

/** "Paul Atreides (slot 2 of 3)" for each leader in the tank, left to right. */
export function tankSummary(s: GameState, f: TankFaction): string[] {
  const size = TANK_SIZE[f];
  return tankSlots(s, f).flatMap((n, i) => (n ? [`${n} (slot ${i + 1} of ${size})`] : []));
}
