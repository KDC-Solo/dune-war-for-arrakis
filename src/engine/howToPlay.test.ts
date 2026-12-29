import { describe, expect, it } from 'vitest';
import { guideFor, REMINDERS, rulesOf, searchRules, type Mode, type Point } from './howToPlay';
import { RULES } from './ruleRefs';

const MODES: Mode[] = ['mahdi', 'muad'];
const cites = (ps: Point[]) => ps.flatMap((p) => (p.rule ? [p.rule] : []));

describe('how to play', () => {
  it('points only at rule notes of its own mode', () => {
    for (const m of MODES) {
      const mine = rulesOf(m);
      const used = [
        ...guideFor(m).flatMap((c) => cites(c.points)),
        ...Object.entries(REMINDERS).filter(([t]) => t.startsWith('m-') === (m === 'muad')).flatMap(([, r]) => cites(r.points)),
      ];
      expect(used.filter((id) => !mine.includes(id)), m).toEqual([]);
    }
  });

  it('keeps reminders short, and opens the guide at a chapter that exists', () => {
    for (const [t, r] of Object.entries(REMINDERS)) {
      expect(r.points.length, t).toBeLessThanOrEqual(3);
      for (const p of r.points) expect(`${p.lead ?? ''} ${p.text}`.length, `${t}: ${p.text}`).toBeLessThanOrEqual(150);
      expect(guideFor(t.startsWith('m-') ? 'muad' : 'mahdi').map((c) => c.id), t).toContain(r.chapter);
    }
  });

  it('every rule note can be found in at least one mode', () => {
    const all = new Set(MODES.flatMap(rulesOf));
    expect(Object.keys(RULES).filter((id) => !all.has(id as never))).toEqual([]);
  });

  it('finds a rule by any word, titles first', () => {
    expect(searchRules('mahdi', 'desert power')[0]).toBe('desert-power');
    expect(searchRules('mahdi', 'CARRYALL')).toContain('carryall-save');
    expect(searchRules('mahdi', 'xyzzy')).toEqual([]);
    expect(searchRules('mahdi', ' ')).toEqual(rulesOf('mahdi'));
    expect(searchRules('muad', 'target sietch')).not.toContain('target-sietch');
  });
});
