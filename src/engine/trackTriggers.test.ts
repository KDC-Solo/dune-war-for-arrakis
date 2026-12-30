import { describe, expect, it } from 'vitest';
import { newGameState } from './newGame';
import type { GameState } from './state';
import { trackTriggers, withTrackAlerts } from './trackTriggers';
import { syncLeaderEntries } from './leaderEntry';

const at = (s: GameState, supremacy: number, prescience: [number, number, number] = s.tracks.prescience): GameState =>
  syncLeaderEntries({ ...s, tracks: { ...s.tracks, supremacy, prescience } });

describe('trackTriggers', () => {
  const g = newGameState();
  it('supremacy 1 announces Thufir, 4 and 7 a Bene Gesserit token, 6 Feyd', () => {
    expect(trackTriggers(at(g, 0), at(g, 1)).map((t) => t.id)).toEqual(['sup-1']);
    expect(trackTriggers(at(g, 3), at(g, 4)).map((t) => t.id)).toEqual(['sup-4']);
    expect(trackTriggers(at(g, 5), at(g, 6))[0].text).toMatch(/Beast Rabban/);
    expect(trackTriggers(at(g, 6), at(g, 7)).map((t) => t.id)).toEqual(['sup-7']);
  });
  it('a multi-step jump reports every step crossed', () => {
    expect(trackTriggers(at(g, 3), at(g, 7)).map((t) => t.id)).toEqual(['sup-4', 'sup-7', 'sup-6']);
  });
  it('going down or staying put triggers nothing', () => {
    expect(trackTriggers(at(g, 5), at(g, 3))).toEqual([]);
    expect(trackTriggers(at(g, 4), at(g, 4))).toEqual([]);
  });
  it('prescience 3 per marker, 6 and 8 only for the first marker', () => {
    const ids = trackTriggers(at(g, 0, [2, 0, 2]), at(g, 0, [3, 0, 3])).map((t) => t.id);
    expect(ids).toEqual(['pre-3-kwisatz', 'pre-3-jihad']);
    expect(trackTriggers(at(g, 0, [5, 0, 0]), at(g, 0, [6, 0, 0])).map((t) => t.id)).toEqual(['pre-6']);
    expect(trackTriggers(at(g, 0, [6, 5, 0]), at(g, 0, [6, 6, 0]))).toEqual([]);
    expect(trackTriggers(at(g, 0, [7, 0, 0]), at(g, 0, [8, 0, 0])).map((t) => t.id)).toEqual(['pre-8']);
    // Already detonated by Our Family Atomics: no additional effect (p29).
    expect(trackTriggers(at(g, 0, [7, 0, 0]), { ...at(g, 0, [8, 0, 0]), atomicsArea: 'rimwall_west' })).toEqual([]);
  });
  it('withTrackAlerts queues alerts without duplicating ids', () => {
    const a = withTrackAlerts(at(g, 3), at(g, 4));
    expect(a.trackAlerts?.map((t) => t.id)).toEqual(['sup-4']);
    const b = withTrackAlerts(at(a, 3), { ...at(a, 4), trackAlerts: a.trackAlerts });
    expect(b.trackAlerts).toHaveLength(1);
  });
});
