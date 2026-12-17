// Every Prescience card checked against its PRINTED text (photos: docs/images/prescience-*.jpg):
// the condition is met exactly when the card says, and claiming does what the card says plus
// its printed marker advance (Kwisatz Haderach / Sand Dwellers / Jihad).

import { describe, expect, it } from 'vitest';
import { newGameState } from './newGame';
import type { GameState, Legion } from './state';
import { AREAS } from './board';
import { PRESCIENCE_CARDS, claimPrescience, prescienceRequirement, type PrescienceId } from './prescienceCards';

const at = (area: string, units: Partial<Legion['units']> = { regular: 1 }, leaders: string[] = [], tokens = 0): Legion => ({
  faction: 'atreides',
  area,
  units: { regular: 0, elite: 0, special_elite: 0, ...units },
  deploymentTokens: tokens,
  leaders: leaders.map((n) => (n === 'naib' ? { kind: 'generic', faction: 'atreides' } : { kind: 'named', faction: 'atreides', name: n })),
});
const hk = (area: string): Legion => ({ faction: 'harkonnen', area, units: { regular: 1, elite: 0, special_elite: 0 }, deploymentTokens: 0, leaders: [] });

/** Action phase, no legions at all, then `legions`. */
function board(legions: Legion[], edit: (s: GameState) => void = () => {}): GameState {
  const s = newGameState();
  s.phase = 'action_resolution';
  s.legions = legions;
  s.tracks = { ...s.tracks, prescience: [0, 0, 0] };
  edit(s);
  return s;
}
const req = (s: GameState, id: PrescienceId) => prescienceRequirement(s, id).state;
const areasOf = (ok: (id: string) => boolean) => Object.keys(AREAS).filter(ok);
const sietch = (a: string) => AREAS[a].sietch;
const MINOR = areasOf((a) => AREAS[a].terrain === 'minor_erg');
const MOUNTAIN = areasOf((a) => AREAS[a].terrain === 'mountain' && !AREAS[a].settlement);
const PLATEAU = areasOf((a) => AREAS[a].terrain === 'plateau' && !AREAS[a].settlement);
const DESERT = areasOf((a) => AREAS[a].terrain === 'desert' && !sietch(a));
const DEEP = areasOf((a) => AREAS[a].terrain === 'desert' && !!AREAS[a].deep && !sietch(a));
const SIETCHES = areasOf(sietch);
const sectorFree = (sector: string) => areasOf((a) => AREAS[a].sector !== sector && AREAS[a].terrain === 'desert' && !sietch(a))[0];

it('the 16 cards carry their printed marker values', () => {
  const printed: Record<PrescienceId, [number, number, number]> = {
    fremen_call_mahdi: [1, 0, 1], paul_drinks_water: [3, 0, 0], tahaddi_challenge: [2, 0, 1], stunted_worms: [1, 2, 0],
    ya_hya_chouhada: [0, 0, 3], mudir_sandride: [1, 1, 0], lisan_al_gaib: [1, 1, 1], jessica_trains_paul: [2, 0, 0],
    young_men_razzia: [0, 0, 2], hidden_wind_traps: [0, 1, 1], desert_war: [0, 1, 2], families_flee: [0, 1, 1],
    dew_collectors: [0, 2, 0], bloody_swords: [1, 0, 1], water_discipline: [1, 1, 0], new_sayyadina: [0, 3, 0],
  };
  for (const c of PRESCIENCE_CARDS) expect([c.id, c.advance]).toEqual([c.id, printed[c.id]]);
});

describe('"There are Atreides Legions in N … Areas"', () => {
  const cases: [PrescienceId, string[], number][] = [
    ['stunted_worms', MINOR, 2],
    ['hidden_wind_traps', MOUNTAIN, 3],
    ['dew_collectors', PLATEAU, 3],
    ['desert_war', DESERT, 4],
  ];
  for (const [id, areas, n] of cases)
    it(`${id}: ${n} areas met, ${n - 1} not`, () => {
      expect(req(board(areas.slice(0, n - 1).map((a) => at(a))), id)).toBe('unmet');
      expect(req(board(areas.slice(0, n).map((a) => at(a))), id)).toBe('met');
    });

  it('desert_war: a Desert area with a Sietch does not count', () => {
    const withSietch = SIETCHES.filter((a) => AREAS[a].terrain === 'desert').slice(0, 1);
    expect(req(board([...DESERT.slice(0, 3), ...withSietch].map((a) => at(a))), 'desert_war')).toBe('unmet');
  });
});

describe('Paul and Jessica', () => {
  it('Jessica Trains Paul: same Sietch met; same non-Sietch area not', () => {
    expect(req(board([at(SIETCHES[0], { regular: 1 }, ['Paul Atreides', 'Lady Jessica'])]), 'jessica_trains_paul')).toBe('met');
    expect(req(board([at(DESERT[0], { regular: 1 }, ['Paul Atreides', 'Lady Jessica'])]), 'jessica_trains_paul')).toBe('unmet');
    // Either version counts (p31).
    expect(req(board([at(SIETCHES[0], { regular: 1 }, ["Paul-Muad'Dib", 'Reverend Mother Jessica'])]), 'jessica_trains_paul')).toBe('met');
  });

  it('The Water Discipline: both in Deep Desert without a Sietch', () => {
    expect(req(board([at(DEEP[0], { regular: 1 }, ['Paul Atreides']), at(DEEP[1], { regular: 1 }, ['Lady Jessica'])]), 'water_discipline')).toBe('met');
    const shallow = DESERT.find((a) => !AREAS[a].deep)!;
    expect(req(board([at(DEEP[0], { regular: 1 }, ['Paul Atreides']), at(shallow, { regular: 1 }, ['Lady Jessica'])]), 'water_discipline')).toBe('unmet');
  });

  it('Paul Drinks the Water of Life: no Harkonnen in his Sector → Paul to the Regeneration Tank, KH +3', () => {
    const paulAt = DESERT[0];
    const s = board([at(paulAt, { regular: 1 }, ['Paul Atreides']), hk(sectorFree(AREAS[paulAt].sector))]);
    expect(req(s, 'paul_drinks_water')).toBe('met');
    const n = claimPrescience(s, 'paul_drinks_water').state;
    expect(n.atreidesTank).toContain('Paul Atreides');
    expect(n.tracks.prescience).toEqual([3, 0, 0]);
    const sameSector = areasOf((a) => AREAS[a].sector === AREAS[paulAt].sector && a !== paulAt)[0];
    expect(req(board([at(paulAt, { regular: 1 }, ['Paul Atreides']), hk(sameSector)]), 'paul_drinks_water')).toBe('unmet');
  });

  it('Our New Sayyadina: no Harkonnen in her Sector → Jessica to the Regeneration Tank, SD +3', () => {
    const s = board([at(DESERT[0], { regular: 1 }, ['Lady Jessica'])]);
    const n = claimPrescience(s, 'new_sayyadina').state;
    expect(n.atreidesTank).toContain('Lady Jessica');
    expect(n.tracks.prescience).toEqual([0, 3, 0]);
  });

  it("The Fremen Call Paul the 'Mahdi!': Paul on an unrevealed Sietch → revealed, KH +1, Jihad +1", () => {
    const s = board([at(SIETCHES[0], { regular: 1 }, ['Paul Atreides'])]);
    expect(req(s, 'fremen_call_mahdi')).toBe('met');
    const n = claimPrescience(s, 'fremen_call_mahdi', { rank: 2 }).state;
    expect(n.sietches.find((x) => x.area === SIETCHES[0])).toMatchObject({ revealed: true, rank: 2 });
    expect(n.tracks.prescience).toEqual([1, 0, 1]);
  });

  it('The Lisan al-Gaib: 2 Deployment tokens with Paul → revealed into units, +1 each marker', () => {
    const s = board([at(SIETCHES[0], { regular: 0 }, ['Paul Atreides'], 2)]);
    expect(req(s, 'lisan_al_gaib')).toBe('met');
    const n = claimPrescience(s, 'lisan_al_gaib', { units: { regular: 1, elite: 1, special_elite: 0 } }).state;
    const l = n.legions.find((x) => x.area === SIETCHES[0])!;
    expect(l.deploymentTokens).toBe(0);
    expect(l.units).toEqual({ regular: 1, elite: 1, special_elite: 0 });
    expect(n.tracks.prescience).toEqual([1, 1, 1]);
    expect(req(board([at(SIETCHES[0], { regular: 0 }, ['Paul Atreides'], 1)]), 'lisan_al_gaib')).toBe('unmet');
  });
});

describe('Spend and remove cards', () => {
  it('The Tahaddi Challenge: a Naib leaves a legion with a Named Leader, Harkonnen-free Sector', () => {
    const a = DESERT[0];
    const s = board([at(a, { regular: 2 }, ['Stilgar', 'naib'])]);
    expect(req(s, 'tahaddi_challenge')).toBe('met');
    const n = claimPrescience(s, 'tahaddi_challenge').state;
    expect(n.legions.find((l) => l.area === a)!.leaders.map((x) => x.kind)).toEqual(['named']);
    expect(n.tracks.prescience).toEqual([2, 0, 1]);
    expect(req(board([at(a, { regular: 2 }, ['naib'])]), 'tahaddi_challenge')).toBe('unmet'); // no Named Leader
  });

  it('Families Flee: a token leaves a Sietch in a Sector with a Harkonnen legion', () => {
    const si = SIETCHES[0];
    const near = areasOf((a) => AREAS[a].sector === AREAS[si].sector && a !== si)[0];
    const s = board([at(si, { regular: 0 }, [], 2), hk(near)]);
    expect(req(s, 'families_flee')).toBe('met');
    const n = claimPrescience(s, 'families_flee').state;
    expect(n.legions.find((l) => l.area === si)!.deploymentTokens).toBe(1);
    expect(n.tracks.prescience).toEqual([0, 1, 1]);
    expect(req(board([at(si, { regular: 0 }, [], 2)]), 'families_flee')).toBe('unmet'); // no Harkonnen in the Sector
  });
});

it('event cards (things that happen during play) wait for you to claim them', () => {
  for (const id of ['ya_hya_chouhada', 'mudir_sandride', 'young_men_razzia', 'bloody_swords'] as const) expect(req(board([]), id)).toBe('watch');
});
