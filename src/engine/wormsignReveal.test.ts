import { describe, it, expect } from 'vitest';
import { AREAS, ADJACENCY } from './board';
import { newGameState } from './newGame';
import { emptyLegion, type GameState } from './state';
import {
  revealWormsign,
  legionUnderWorm,
  wormRetreatOptions,
  retreatFromWorm,
  wormAttacksLegion,
} from './wormsignReveal';

const deep = Object.keys(AREAS).find((id) => AREAS[id].deep && AREAS[id].terrain === 'desert')!;
const shallow = Object.keys(AREAS).find((id) => !AREAS[id].deep && AREAS[id].terrain === 'desert' && !AREAS[id].name)!;

function withLegionOnSign(area: string): GameState {
  const s = newGameState();
  s.legions = [
    ...s.legions.filter((l) => l.area !== area),
    { ...emptyLegion('harkonnen', area), units: { regular: 3, elite: 1, special_elite: 0 } },
  ];
  s.wormsigns = [{ area }];
  return s;
}

describe('wormsign under a Harkonnen legion (p20, p30)', () => {
  it('Sand: false alarm, token back to the pool, no worm', () => {
    const s = withLegionOnSign(deep);
    const r = revealWormsign(s, deep, 'sand');
    expect(r.worm).toBe(false);
    expect(r.state.wormsigns).toEqual([]);
    expect(r.state.decks.wormsignPool).toBe(s.decks.wormsignPool + 1);
    expect(legionUnderWorm(r.state, deep)).toBeUndefined();
  });

  it('Sandworm: a worm appears with the legion', () => {
    const r = revealWormsign(withLegionOnSign(shallow), shallow, 'sandworm');
    expect(r.worm).toBe(true);
    expect(legionUnderWorm(r.state, shallow)).toBeDefined();
  });

  it('Burrowing worm: a worm only in deep desert', () => {
    expect(revealWormsign(withLegionOnSign(deep), deep, 'burrowing').worm).toBe(true);
    expect(revealWormsign(withLegionOnSign(shallow), shallow, 'burrowing').worm).toBe(false);
  });

  it('retreat options exclude wormsign areas; retreating moves the whole legion and leaves the worm', () => {
    let s = revealWormsign(withLegionOnSign(deep), deep, 'sandworm').state;
    const opts = wormRetreatOptions(s, deep);
    expect(opts.length).toBeGreaterThan(0);
    // A wormsign on an option removes it.
    const blocked = opts[0];
    const withSign = { ...s, wormsigns: [{ area: blocked }] };
    expect(wormRetreatOptions(withSign, deep)).not.toContain(blocked);
    s = { ...s, vehicles: [{ type: 'harvester', location: deep }] as GameState['vehicles'] };
    const next = retreatFromWorm(s, deep, opts[0]);
    expect(next.legions.some((l) => l.faction === 'harkonnen' && l.area === deep)).toBe(false);
    expect(next.legions.find((l) => l.faction === 'harkonnen' && l.area === opts[0])?.units.regular).toBe(3);
    expect(next.sandworms).toEqual([{ area: deep }]);
    expect(next.vehicles.some((v) => v.location === deep)).toBe(false);
  });

  it('an illegal retreat target is a no-op', () => {
    const s = revealWormsign(withLegionOnSign(deep), deep, 'sandworm').state;
    const far = Object.keys(AREAS).find((id) => id !== deep && !(ADJACENCY[deep] ?? []).includes(id))!;
    expect(retreatFromWorm(s, deep, far)).toBe(s);
  });

  it('the worm attacking removes it from the board; the legion stays for casualties', () => {
    const s = revealWormsign(withLegionOnSign(deep), deep, 'sandworm').state;
    const next = wormAttacksLegion(s, deep);
    expect(next.sandworms).toEqual([]);
    expect(next.legions.some((l) => l.faction === 'harkonnen' && l.area === deep)).toBe(true);
  });
});
