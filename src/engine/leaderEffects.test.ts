import { describe, it, expect } from 'vitest';
import { resolveLeaderSpecial, hasLeaderEncoding, NAMED_LEADER_NAMES } from './leaderEffects';
import { applyEffectSteps } from './effectSteps';
import { sampleState } from '../ui/sampleState';
import { NAMED_LEADERS } from './leaders';

describe('resolveLeaderSpecial', () => {
  it('returns null for an unknown leader', () => {
    expect(resolveLeaderSpecial('Duncan Idaho', sampleState())).toBeNull();
  });

  it('has a structured encoding for every named leader', () => {
    const s = sampleState();
    for (const l of NAMED_LEADERS) {
      expect(hasLeaderEncoding(l.name)).toBe(true);
      const r = resolveLeaderSpecial(l.name, s)!;
      expect(r.steps.length).toBeGreaterThan(0);
      expect(r.steps.every((st) => st.text.length > 0)).toBe(true);
      expect(() => applyEffectSteps(s, r.steps)).not.toThrow();
    }
  });

  it("Thufir's solo special draws 3 House Harkonnen cards to play immediately (via the card picker)", () => {
    const r = resolveLeaderSpecial('Thufir Hawat', sampleState())!;
    expect(r.steps[0].auto).toBe(false);
    expect(r.steps[0].text).toMatch(/3 House Harkonnen Planning cards and play each immediately/);
  });

  it("Baron's special upgrades regulars to elites in the AI-chosen legions", () => {
    const s = sampleState(); // regulars: s1_11 (3, front) and carthag (2)
    const next = applyEffectSteps(s, resolveLeaderSpecial('Baron Harkonnen', s)!.steps);
    const front = next.legions.find((l) => l.faction === 'harkonnen' && l.area === 's1_11')!;
    expect(front.units.elite).toBe(1 + 3); // nearest a sietch gets all 3
    expect(next.harkonnenReserve.units.elite).toBe(s.harkonnenReserve.units.elite - 3);
  });

  it("Shaddam's special upgrades elites to Sardaukar", () => {
    const s = sampleState();
    const next = applyEffectSteps(s, resolveLeaderSpecial('Emperor Shaddam IV', s)!.steps);
    expect(next.legions.find((l) => l.area === 's1_11' && l.faction === 'harkonnen')!.units.special_elite).toBe(1);
  });

  it("Aramsham's special deploys 2 regulars + 1 Sardaukar + a leader in a settlement", () => {
    const s = sampleState();
    const r = resolveLeaderSpecial('Captain Aramsham', s)!;
    const area = r.steps[0].groundLocations![0];
    const next = applyEffectSteps(s, r.steps);
    const leg = next.legions.find((l) => l.faction === 'harkonnen' && l.area === area)!;
    expect(s.settlements.some((st) => st.area === area)).toBe(true);
    expect(leg.units.special_elite).toBeGreaterThanOrEqual(1);
    expect(next.harkonnenReserve.units.regular).toBe(s.harkonnenReserve.units.regular - 2);
  });

  it('leaves move/attack specials player-resolved (no state change)', () => {
    const s = sampleState();
    // Move Rabban's legion back so the march has somewhere to go (adjacent-to-target legions hold).
    s.legions = s.legions.map((l) => (l.area === 's1_11' ? { ...l, area: 'imperial_basin' } : l));
    const r = resolveLeaderSpecial('Beast Rabban', s)!;
    expect(r.steps[0].text).toMatch(/Mahdi's pick/); // a concrete AI-chosen move
    expect(r.steps.every((st) => !st.auto)).toBe(true);
    expect(applyEffectSteps(s, r.steps)).toEqual(s);
  });

  it('exposes all named-leader names', () => {
    expect(NAMED_LEADER_NAMES).toContain('Beast Rabban');
    expect(NAMED_LEADER_NAMES.length).toBe(NAMED_LEADERS.length);
  });
});
