import { describe, it, expect } from 'vitest';
import { newGameState } from './newGame';
import { enterPlay, removeFromGame, leaderStatus, syncLeaderEntries, FEYD, RABBAN, THUFIR, GAIUS } from './leaderEntry';
import { resolveCardPlay, commitCardPlay } from './cardEffects';
import { chooseDeployLeader } from './harkonnenActions';
import type { GameState } from './state';

const fresh = (): GameState => newGameState();

describe('named leaders entering play (p32)', () => {
  it('Feyd-Rautha entering removes Beast Rabban from the pool for good', () => {
    const s = enterPlay(fresh(), FEYD);
    expect(s.harkonnenReserve.namedLeaders).toContain(FEYD);
    expect(s.harkonnenReserve.namedLeaders).not.toContain(RABBAN);
    expect(leaderStatus(s, RABBAN)).toBe('removed');
    expect(enterPlay(s, RABBAN)).toBe(s); // removed leaders never come back
  });

  it('removes Rabban from the board and the regeneration tank too', () => {
    let s = fresh();
    s = {
      ...s,
      harkonnenReserve: { ...s.harkonnenReserve, namedLeaders: [], regenerationTank: [RABBAN] },
      legions: [...s.legions, { faction: 'harkonnen', area: 'carthag', units: { regular: 1, elite: 0, special_elite: 0 }, deploymentTokens: 0, leaders: [{ kind: 'named', faction: 'harkonnen', name: RABBAN }] }],
    };
    s = removeFromGame(s, RABBAN);
    expect(s.harkonnenReserve.regenerationTank).not.toContain(RABBAN);
    expect(s.legions.some((l) => l.leaders.some((ld) => ld.name === RABBAN))).toBe(false);
  });

  it('Beloved Feyd-Rautha card: Feyd enters, Rabban out, and Deploy no longer offers Rabban', () => {
    const s0 = fresh();
    const card = resolveCardPlay('beloved_feyd_rautha', s0)!;
    expect(card.steps.some((st) => st.auto)).toBe(true);
    const s = commitCardPlay(s0, 'beloved_feyd_rautha');
    expect(leaderStatus(s, RABBAN)).toBe('removed');
    expect(leaderStatus(s, FEYD)).toBe('pool');
    expect(chooseDeployLeader(s)).toBe(FEYD); // was "Beast Rabban" before the fix
  });

  it('supremacy entries: Thufir at 1, Feyd (and Rabban out) at 6', () => {
    let s = syncLeaderEntries({ ...fresh(), tracks: { supremacy: 1, prescience: [0, 0, 0] } });
    expect(leaderStatus(s, THUFIR)).toBe('pool');
    expect(leaderStatus(s, FEYD)).toBe('out');
    s = syncLeaderEntries({ ...s, tracks: { ...s.tracks, supremacy: 6 } });
    expect(leaderStatus(s, FEYD)).toBe('pool');
    expect(leaderStatus(s, RABBAN)).toBe('removed');
  });

  it("two Hawat's Scheming remove Thufir and bring in Gaius; Thufir never re-enters", () => {
    let s = syncLeaderEntries({ ...fresh(), tracks: { supremacy: 1, prescience: [0, 0, 0] } });
    s = commitCardPlay(s, 'hawats_scheming');
    expect(s.hawatSchemingWaiting).toBe(1);
    expect(leaderStatus(s, THUFIR)).toBe('pool');
    s = commitCardPlay(s, 'hawats_scheming');
    expect(leaderStatus(s, THUFIR)).toBe('removed');
    expect(leaderStatus(s, GAIUS)).toBe('pool');
    expect(leaderStatus(syncLeaderEntries(s), THUFIR)).toBe('removed');
  });

  it('heals a save where Feyd was added by hand but Rabban is still around', () => {
    const s0 = fresh();
    const s = syncLeaderEntries({ ...s0, harkonnenReserve: { ...s0.harkonnenReserve, namedLeaders: [...s0.harkonnenReserve.namedLeaders, FEYD] } });
    expect(leaderStatus(s, RABBAN)).toBe('removed');
  });
});
