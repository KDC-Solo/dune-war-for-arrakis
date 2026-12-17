import { describe, it, expect } from 'vitest';
import { revealDeploymentTokens, revealDeploymentTokensNoted } from './revealTokens';
import { trimHarkonnenStack, harkonnenExcess } from './stacking';
import { placeUnits, flagReserveShortages } from './effectSteps';
import { emptyLegion, unitCount, type GameState, type Legion } from './state';
import { sampleState } from '../ui/sampleState';

const hk = (area: string, u: [number, number, number], tokens = 0, leaders: Legion['leaders'] = []): Legion => ({
  ...emptyLegion('harkonnen', area),
  units: { regular: u[0], elite: u[1], special_elite: u[2] },
  deploymentTokens: tokens,
  leaders,
});
const at = (s: GameState, area: string) => s.legions.find((l) => l.faction === 'harkonnen' && l.area === area)!;

function withLegion(l: Legion, reserve = { regular: 10, elite: 1, special_elite: 3 }): GameState {
  const s = sampleState();
  return {
    ...s,
    legions: [...s.legions.filter((x) => x.area !== l.area), l],
    spice: { ...s.spice, activeBans: [] },
    harkonnenReserve: { ...s.harkonnenReserve, units: reserve },
  };
}

describe('stacking limit (p13, p42)', () => {
  it('excess goes lowest Combat Power first: Regular, token, Elite, Sardaukar', () => {
    expect(harkonnenExcess(hk('x', [2, 1, 1], 0), 6).regular).toBe(0);
    expect(harkonnenExcess(hk('x', [6, 1, 1]), 6)).toEqual({ regular: 2, tokens: 0, elite: 0, special_elite: 0 });
    expect(harkonnenExcess(hk('x', [1, 3, 2], 2), 6)).toEqual({ regular: 1, tokens: 1, elite: 0, special_elite: 0 });
    expect(harkonnenExcess(hk('x', [0, 4, 3]), 6)).toEqual({ regular: 0, tokens: 0, elite: 1, special_elite: 0 });
  });

  it('a revealed token that overstacks the legion sheds Regulars back to the reserve (Plateau case)', () => {
    const thufir = { kind: 'named' as const, faction: 'harkonnen' as const, name: 'Thufir Hawat' };
    const s = withLegion(hk('s7_2', [4, 0, 1], 1, [thufir]));
    const r = revealDeploymentTokensNoted(s, 's7_2', 'harkonnen', { regular: 2, elite: 1, special_elite: 0 });
    const l = at(r.state, 's7_2');
    expect(l.units).toEqual({ regular: 4, elite: 1, special_elite: 1 });
    expect(unitCount(l)).toBe(6);
    expect(l.leaders).toHaveLength(1);
    // 2 regulars came out of the reserve and 2 went back; the elite came out.
    expect(r.state.harkonnenReserve.units).toEqual({ regular: 10, elite: 0, special_elite: 3 });
    expect(r.note).toMatch(/remove 2 Regular/);
  });

  it('no trim and no note when the reveal fits', () => {
    const s = withLegion(hk('s7_2', [2, 0, 0], 1));
    const r = revealDeploymentTokensNoted(s, 's7_2', 'harkonnen', { regular: 1, elite: 1, special_elite: 0 });
    expect(at(r.state, 's7_2').units).toEqual({ regular: 3, elite: 1, special_elite: 0 });
    expect(r.note).toBe('');
  });

  it('CHOAM Ban lowers the limit to 5', () => {
    const s0 = withLegion(hk('s7_2', [4, 0, 1], 1));
    const s = { ...s0, spice: { ...s0.spice, activeBans: ['choam' as const] } };
    const out = revealDeploymentTokens(s, 's7_2', 'harkonnen', { regular: 2, elite: 0, special_elite: 0 });
    expect(unitCount(at(out, 's7_2'))).toBe(5);
  });

  it('Atreides reveals are left to the player (their choice)', () => {
    const s0 = sampleState();
    const a: Legion = { ...emptyLegion('atreides', 's3_3'), units: { regular: 5, elite: 0, special_elite: 0 }, deploymentTokens: 1 };
    const s = { ...s0, legions: [...s0.legions, a] };
    const out = revealDeploymentTokens(s, 's3_3', 'atreides', { regular: 2, elite: 0, special_elite: 0 });
    expect(out.legions.find((l) => l.faction === 'atreides' && l.area === 's3_3')!.units.regular).toBe(7);
  });

  it('a card placing units in a full settlement trims and says so (Polar-Cap Factories)', () => {
    const s = withLegion(hk('north_pole', [2, 3, 1]), { regular: 10, elite: 2, special_elite: 3 });
    const step = placeUnits({ regular: 2, elite: 1 }, 'north_pole');
    const [flagged] = flagReserveShortages(s, [step]);
    expect(flagged.text).toMatch(/Over the stacking limit \(6\): remove 3 Regular → reserve/);
    const out = step.apply!(s);
    expect(at(out, 'north_pole').units).toEqual({ regular: 1, elite: 4, special_elite: 1 });
    expect(out.harkonnenReserve.units).toEqual({ regular: 11, elite: 1, special_elite: 3 });
  });

  it('trimHarkonnenStack is a no-op under the limit', () => {
    const s = withLegion(hk('north_pole', [3, 2, 1]));
    expect(trimHarkonnenStack(s, 'north_pole').state).toBe(s);
  });
});
