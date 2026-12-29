// Muad'Dib: the parts of a round outside the action turns (playtest PDF p1 "Each round", p4
// "Hazards"). Shared by the simulator and the table companion.

import { AREAS } from '../board';
import { atreidesBgHeld, canPlaceBeneGesserit, placeBeneGesserit } from '../beneGesserit';
import { bgFaces, rollCount, setAtreidesRoll, ATREIDES_SLOTS_PER_RESULT, type AtreidesRoll } from '../atreidesDice';
import { endRoundPrescience, prescienceDeck } from '../prescienceCards';
import { placeTankArrivals } from '../regenTank';
import { setupRound, shuffle, SUPREMACY_WIN, TACTICAL_CARDS } from '../round';
import { sandwormAttack } from '../sandwormAttack';
import { resolveCoriolisStorms } from '../storms';
import { hasCarryallForSector, removeCarryallForSector } from '../vehiclePlacement';
import { legionUnderWorm, retreatFromWorm, revealWormsign, wormRetreatOptions } from '../wormsignReveal';
import { placeWormsigns } from '../wormsigns';
import type { ActionResult, GameState } from '../state';
import { at, harvesterIn, sietchAt, type Table } from './table';

/** Steps 1 and 2: draw cards, reveal Prescience and Tactical cards, take back the coins, set the mood. */
export function startRound(t: Table, round: number) {
  // setupRound is the solo one: it also gives the Harkonnen their 2 cards and places Vehicles.
  t.s = { ...setupRound(t.s, t.rng), round, phase: 'action_resolution' };
  if (t.house[0]) t.hand.push(t.house.shift()!);
  if (t.fremen[0]) t.hand.push(t.fremen.shift()!);
  const row = [...(t.s.prescienceRow ?? [])];
  const fresh = shuffle(prescienceDeck(t.s).map((c) => c.id as string), t.rng).slice(0, t.tuning.prescienceReveal);
  t.s = { ...t.s, prescienceRow: [...row, ...fresh] };
  t.tactical = t.pick(TACTICAL_CARDS).sietchId;
  t.pressing = t.totalGap > t.tuning.pressFactor * (SUPREMACY_WIN - t.s.tracks.supremacy);
  t.pressTarget = null;
  t.coins = { defense: t.tuning.defenseCoins, press: t.tuning.pressCoins };
}

/** Step 3, the bot's side: at most 2 dice per result; extras and its Bene Gesserit token fill the emptiest one. */
export function assignRoll(t: Table, faces: readonly ActionResult[]) {
  const r: AtreidesRoll = {};
  let extra = 0;
  for (const f of faces) { if (rollCount(r, f) < ATREIDES_SLOTS_PER_RESULT) r[f] = rollCount(r, f) + 1; else extra++; }
  const TIE: ActionResult[] = ['house', 'leadership', 'strategy', 'deployment', 'mentat'];
  const freest = () => [...TIE].sort((a, b) => rollCount(r, a) - rollCount(r, b))[0];
  for (; extra > 0; extra--) { const f = freest(); r[f] = rollCount(r, f) + 1; }
  t.set(setAtreidesRoll(t.s, r));
  if (atreidesBgHeld(t.s) > 0 && canPlaceBeneGesserit(t.s)) {
    const f = TIE.find((x) => bgFaces(t.s).includes(x));
    if (f) t.set(placeBeneGesserit(t.s, f));
  }
}

/** Step 6: hand down to six, used Prescience cards out, Vehicles off. */
export function endRound(t: Table) {
  t.hand = t.hand.slice(-6);
  t.set({ ...endRoundPrescience(placeTankArrivals(t.s)), vehicles: [] });
}

// --- Desert Hazards ---------------------------------------------------------------------------

/** Flip a Wormsign, bringing a worm from off the board or, if none is left, the one with no target. */
export function flip(t: Table, area: string): boolean {
  const shows = t.ask({ kind: 'wormsign', area }, () => {
    if (t.wormBag.length === 0) {
      const w = t.parts.wormsigns;
      t.wormBag = shuffle([...Array(w.sand).fill('sand'), ...Array(w.sandworm).fill('sandworm'), ...Array(w.burrowing).fill('burrowing')], t.rng);
    }
    return t.wormBag.pop()!;
  });
  const max = 4 + (t.s.wildMakerInPlay ? 1 : 0);
  const full = t.s.sandworms.length >= max;
  const r = revealWormsign(t.s, area, shows);
  let s = r.state;
  if (r.worm) {
    if (full) s = { ...s, sandworms: s.sandworms.slice(1) };
    else if (s.sandworms.filter((w) => !w.wild).length > 4) s = { ...s, sandworms: s.sandworms.map((w) => (w.area === area ? { ...w, wild: true } : w)) };
  }
  t.set(s);
  return r.worm;
}
/** The bot sends a Legion under a worm somewhere storm-exposed, far from any Sietch; else the worm attacks it. */
export function wormMeetsLegion(t: Table, area: string) {
  const outs = wormRetreatOptions(t.s, area).filter((a) => !at(t.s, 'harkonnen', a) && !sietchAt(t.s, a));
  if (outs.length > 0) {
    const to = t.sendsYouTo(outs);
    t.say('Your legion under the sandworm must retreat. The bot picks where.', [area, to]);
    t.set(retreatFromWorm(t.s, area, to));
    return;
  }
  const w = t.s.sandworms.find((x) => x.area === area)!;
  t.say('Your legion cannot retreat, so the sandworm attacks it.', [area]);
  const r = t.rollCombat(w.wild ? 6 : 4, 'Sandworm attack', area);
  t.set(sandwormAttack(t.s, area, area, { swords: r.hits, specials: r.specials }).state);
}

export function hazards(t: Table) {
  t.set(placeWormsigns(t.s).state);
  let worms = 0;
  const max = 4 + (t.s.wildMakerInPlay ? 1 : 0);
  // Legions and Harvesters first: those are the ones a worm hurts, if more than the limit turn up.
  const order = [...t.s.wormsigns].map((w) => w.area).sort((a, b) => Number(!!at(t.s, 'harkonnen', b)) + Number(harvesterIn(t.s, b)) - Number(!!at(t.s, 'harkonnen', a)) - Number(harvesterIn(t.s, a)));
  const saved: GameState['vehicles'] = [];
  for (const area of order) {
    if (!t.s.wormsigns.some((w) => w.area === area)) continue;
    if (worms >= max) { t.set({ ...t.s, wormsigns: t.s.wormsigns.filter((w) => w.area !== area), decks: { ...t.s.decks, wormsignPool: t.s.decks.wormsignPool + 1 } }); continue; }
    if (!flip(t, area)) continue;
    worms++;
    if (harvesterIn(t.s, area)) {
      const sector = AREAS[area].sector;
      if (hasCarryallForSector(t.s, sector) && t.ask({ kind: 'yesno', area, text: 'A sandworm takes your harvester. Spend a carryall to save it?', yes: 'Save it', no: 'Let it go' }, () => true)) { t.set(removeCarryallForSector(t.s, sector)!); saved.push({ type: 'harvester', location: area }); }
      t.set({ ...t.s, vehicles: t.s.vehicles.filter((v) => !(v.type === 'harvester' && v.location === area)) });
    }
    if (legionUnderWorm(t.s, area)) wormMeetsLegion(t, area);
  }
  t.set({ ...t.s, vehicles: [...t.s.vehicles, ...saved] });
  t.set(resolveCoriolisStorms(t.s, (x) => { const r = t.rollCombat(2, 'Coriolis Storm', x.area); return { swords: r.hits, specials: r.specials }; }).state);
}

/** A Wormsign under a Harkonnen Legion that just moved in is flipped at once (rulebook p30). */
export function enterWormsign(t: Table, area: string) {
  if (!t.s.wormsigns.some((w) => w.area === area) || !at(t.s, 'harkonnen', area)) return;
  flip(t, area);
  if (legionUnderWorm(t.s, area)) wormMeetsLegion(t, area);
}
