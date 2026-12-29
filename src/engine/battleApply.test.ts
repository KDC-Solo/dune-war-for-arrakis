import { describe, it, expect } from 'vitest';
import { atreidesRetreatOptions, commitBattle, commitRetreat } from './battleApply';
import { beginBattle, resolveBattleRound, battleRoundSetup, ceaseAttack } from './combat';
import { emptyLegion, type GameState, type Legion } from './state';
import { sampleState } from '../ui/sampleState';

function leg(faction: Legion['faction'], area: string, units: Partial<Legion['units']>): Legion {
  return { ...emptyLegion(faction, area), units: { regular: 0, elite: 0, special_elite: 0, ...units } };
}

function stateWith(over: Partial<GameState>): GameState {
  return { ...sampleState(), ...over };
}

describe('commitBattle', () => {
  it('removes a wiped-out defender, destroys its sietch, clears the target, replenishes the reserve', () => {
    const area = 'sihaya_ridge';
    const attacker = leg('harkonnen', area, { regular: 5 });
    const defender = leg('atreides', area, { regular: 1 });
    const s = stateWith({
      legions: [attacker, defender],
      sietches: [{ area, rank: 2, revealed: false, destroyed: false }],
      targetSietchId: area,
    });

    let session = beginBattle({ attacker, defender });
    session = resolveBattleRound(session, { attacker: { hits: 1, shields: 0 }, defender: { hits: 0, shields: 0 } });
    expect(session.status).toBe('attacker_won');

    const { state, note } = commitBattle(s, session);
    expect(state.legions.find((l) => l.faction === 'atreides')).toBeUndefined();
    expect(state.legions.find((l) => l.faction === 'harkonnen')!.units.regular).toBe(5);
    expect(state.sietches[0].destroyed).toBe(true);
    expect(state.sietches[0].revealed).toBe(true);
    // The destroyed target is replaced at once by a live sietch outside the harvesting sector.
    expect(state.targetSietchId).not.toBe(area);
    expect(state.targetSietchId).not.toBeNull();
    // "the Harkonnen player immediately gains Supremacy points equal to the Sietch rank" (p27)
    expect(state.tracks.supremacy).toBe(s.tracks.supremacy + 2);
    expect(note).toMatch(/sietch destroyed, supremacy \+2/);
  });

  it('an undefended sietch falls automatically — no roll, destroyed, supremacy scored', () => {
    // gara_kulon (sietch, no defenders) attacked from adjacent s1_11.
    const attacker = leg('harkonnen', 's1_11', { regular: 3 });
    const s = stateWith({
      legions: [attacker],
      sietches: [{ area: 'gara_kulon', rank: 3, revealed: true, destroyed: false }],
      targetSietchId: 'gara_kulon',
    });

    const session = beginBattle({ attacker, defender: emptyLegion('atreides', 'gara_kulon') });
    expect(session.status).toBe('attacker_won'); // immediate — no combat rounds

    const { state } = commitBattle(s, session);
    expect(state.sietches[0].destroyed).toBe(true);
    expect(state.tracks.supremacy).toBe(s.tracks.supremacy + 3);
    // The victor advances into the taken area.
    expect(state.legions.find((l) => l.faction === 'harkonnen')!.area).toBe('gara_kulon');
  });

  it('an undefended settlement falls automatically to an Atreides attack — prescience advances', () => {
    // carthag (settlement rank 2, no garrison) attacked from adjacent broken_land.
    const attacker = leg('atreides', 'broken_land', { regular: 3 });
    const s = stateWith({ legions: [attacker], sietches: [] });

    const session = beginBattle({ attacker, defender: emptyLegion('harkonnen', 'carthag') });
    expect(session.status).toBe('attacker_won');

    const { state } = commitBattle(s, session);
    expect(state.settlements.find((st) => st.area === 'carthag')!.destroyed).toBe(true);
    expect(state.tracks.prescience).toEqual(s.tracks.prescience.map((v) => v + 2));
    expect(state.legions.find((l) => l.faction === 'atreides')!.area).toBe('carthag');
  });

  it('drops a wiped-out attacker and replenishes its casualties into the reserve', () => {
    const area = 'sihaya_ridge';
    // even strength so the Harkonnen engage (not ≤ half), then get wiped in one round.
    const attacker = leg('harkonnen', area, { regular: 5 });
    const defender = leg('atreides', area, { regular: 5 });
    const s = stateWith({ legions: [attacker, defender], sietches: [] });

    let session = beginBattle({ attacker, defender });
    session = resolveBattleRound(session, { attacker: { hits: 0, shields: 0 }, defender: { hits: 6, shields: 0 } });
    expect(session.status).toBe('attacker_eliminated');

    const { state } = commitBattle(s, session);
    expect(state.legions.find((l) => l.faction === 'harkonnen')).toBeUndefined();
    expect(state.harkonnenReserve.units.regular).toBe(s.harkonnenReserve.units.regular + 5);
  });

  it('spends reinforcement cards used from the deck', () => {
    const area = 'sihaya_ridge';
    const attacker = leg('harkonnen', area, { regular: 3 });
    const defender = leg('atreides', area, { regular: 1 });
    const s = stateWith({ legions: [attacker, defender], decks: { ...sampleState().decks, reinforcements: 5 } });

    let session = beginBattle({ attacker, defender, reinforcements: 5 });
    session = resolveBattleRound(session, { attacker: { hits: 1, shields: 0 }, defender: { hits: 0, shields: 0 } });
    const { state } = commitBattle(s, session);
    expect(state.decks.reinforcements).toBe(5 - session.reinforcementsUsed);
  });
});

describe('commitBattle — adjacent battles (rulebook positions)', () => {
  // gara_kulon and s1_11 are adjacent; carthag is a settlement.
  it('a cease leaves both survivors exactly where they started', () => {
    const attacker = leg('harkonnen', 's1_11', { regular: 3 });
    const defender = leg('atreides', 'gara_kulon', { regular: 3 });
    const s = stateWith({ legions: [attacker, defender], sietches: [] });

    let session = beginBattle({ attacker, defender });
    // Bleed the attacker below half the defender's power → they cease at the next round start.
    session = resolveBattleRound(session, { attacker: { hits: 0, shields: 0 }, defender: { hits: 2, shields: 0 } });
    expect(session.status).toBe('defender_survived');

    const { state } = commitBattle(s, session);
    expect(state.legions.find((l) => l.faction === 'harkonnen')!.area).toBe('s1_11');
    expect(state.legions.find((l) => l.faction === 'atreides')!.area).toBe('gara_kulon');
  });

  it('a victory advances the attacker into the taken area', () => {
    const attacker = leg('harkonnen', 's1_11', { regular: 4 });
    const defender = leg('atreides', 'gara_kulon', { regular: 1 });
    const s = stateWith({
      legions: [attacker, defender],
      sietches: [{ area: 'gara_kulon', rank: 2, revealed: true, destroyed: false }],
      targetSietchId: 'gara_kulon',
    });

    let session = beginBattle({ attacker, defender });
    session = resolveBattleRound(session, { attacker: { hits: 1, shields: 0 }, defender: { hits: 0, shields: 0 } });
    expect(session.status).toBe('attacker_won');

    const { state } = commitBattle(s, session);
    const hk = state.legions.find((l) => l.faction === 'harkonnen')!;
    expect(hk.area).toBe('gara_kulon');
    expect(state.sietches[0].destroyed).toBe(true);
  });

  it('advancing out of a live settlement drops the 2-token garrison from the pool', () => {
    const attacker = leg('harkonnen', 'carthag', { regular: 4 });
    const defender = leg('atreides', 'arsunt', { regular: 1 }); // carthag ↔ arsunt are adjacent
    const s = stateWith({
      legions: [attacker, defender],
      settlements: [{ area: 'carthag', rank: 2, destroyed: false }],
      sietches: [],
      harkonnenReserve: { ...sampleState().harkonnenReserve, deploymentTokens: 5 },
    });

    let session = beginBattle({ attacker, defender });
    session = resolveBattleRound(session, { attacker: { hits: 1, shields: 0 }, defender: { hits: 0, shields: 0 } });
    const { state, note } = commitBattle(s, session);
    expect(state.legions.find((l) => l.faction === 'harkonnen' && l.area === 'arsunt')).toBeTruthy();
    const garrison = state.legions.find((l) => l.faction === 'harkonnen' && l.area === 'carthag');
    expect(garrison?.deploymentTokens).toBe(2);
    // Pool = 12 − Harkonnen tokens on the board (the 2-token garrison is now one of them).
    const onBoard = state.legions.filter((l) => l.faction === 'harkonnen').reduce((n, l) => n + l.deploymentTokens, 0);
    expect(state.harkonnenReserve.deploymentTokens).toBe(12 - onBoard);
    expect(note).toMatch(/garrison/);
  });

  it('an outnumbered ATREIDES attacker does not auto-cease (that rule is Harkonnen-AI only)', () => {
    const attacker = leg('atreides', 's1_11', { regular: 1 });
    const defender = leg('harkonnen', 'gara_kulon', { regular: 4 });
    const session = beginBattle({ attacker, defender });
    expect(session.status).toBe('ongoing'); // a Harkonnen attacker this weak would cease instantly
  });

  it('the Atreides attacker can cease; survivors keep their starting positions', () => {
    const attacker = leg('atreides', 's1_11', { regular: 2 });
    const defender = leg('harkonnen', 'gara_kulon', { regular: 3 });
    const s = stateWith({ legions: [attacker, defender], sietches: [] });

    let session = beginBattle({ attacker, defender });
    session = resolveBattleRound(session, { attacker: { hits: 1, shields: 0 }, defender: { hits: 1, shields: 0 } });
    session = ceaseAttack(session);
    expect(session.status).toBe('defender_survived');

    const { state, note } = commitBattle(s, session);
    expect(state.legions.find((l) => l.faction === 'atreides')!.area).toBe('s1_11');
    expect(state.legions.find((l) => l.faction === 'harkonnen')!.area).toBe('gara_kulon');
    expect(note).toMatch(/Atreides ceased/);
  });

  it('reinforcement discards go to the DEFENDING Harkonnen when the Atreides attack', () => {
    const attacker = leg('atreides', 's1_11', { regular: 2 });
    const defender = leg('harkonnen', 'gara_kulon', { regular: 3 });
    const session = beginBattle({ attacker, defender, reinforcements: 4 });
    const setup = battleRoundSetup(session);
    expect(setup.discards).toBe(3); // bot defender tops up from 3 units to 6 dice
    expect(setup.defenderDice).toBe(6);
    expect(setup.attackerDice).toBe(2); // the Atreides never get the cards
  });

  it('a winning Atreides advance destroys the settlement (+prescience), removes the harvester, and refunds Harkonnen casualties', () => {
    const attacker = leg('atreides', 'arsunt', { regular: 4 });
    const defender = leg('harkonnen', 'carthag', { regular: 2 });
    const s = stateWith({
      legions: [attacker, defender],
      settlements: [{ area: 'carthag', rank: 2, destroyed: false }],
      sietches: [],
      vehicles: [{ type: 'harvester', location: 'carthag' }],
      tracks: { ...sampleState().tracks, prescience: [1, 0, 0] },
    });

    let session = beginBattle({ attacker, defender, defenderSettlementRank: 2 });
    session = resolveBattleRound(session, { attacker: { hits: 2, shields: 0 }, defender: { hits: 0, shields: 0 } });
    expect(session.status).toBe('attacker_won');

    const { state, note } = commitBattle(s, session);
    expect(state.legions.find((l) => l.faction === 'atreides')!.area).toBe('carthag');
    expect(state.settlements[0].destroyed).toBe(true);
    expect(state.tracks.prescience).toEqual([3, 2, 2]); // +rank 2 on every marker
    expect(state.vehicles).toHaveLength(0);
    // The 2 Harkonnen regular casualties return to the reserve pool.
    expect(state.harkonnenReserve.units.regular).toBe(sampleState().harkonnenReserve.units.regular + 2);
    expect(note).toMatch(/settlement destroyed/i);
  });

  it('the settlement-assault continue cost lands at the START of rounds 2+, so ceasing costs nothing', () => {
    const attacker = leg('atreides', 'arsunt', { regular: 4 });
    const defender = leg('harkonnen', 'carthag', { regular: 4 });
    let session = beginBattle({ attacker, defender, defenderSettlementRank: 2 });
    // Round 1: no rolls land — attacker still at full strength (no assault hit yet).
    session = resolveBattleRound(session, { attacker: { hits: 0, shields: 0 }, defender: { hits: 0, shields: 0 } });
    expect(session.attacker.units.regular).toBe(4);
    // Round 2: the continue cost is charged before the round resolves.
    session = resolveBattleRound(session, { attacker: { hits: 0, shields: 0 }, defender: { hits: 0, shields: 0 } });
    expect(session.attacker.units.regular).toBe(3);
  });

  it('a victory advance MERGES with a friendly legion already in the taken area', () => {
    const attacker = leg('harkonnen', 's1_11', { regular: 4 });
    const occupant = { ...leg('harkonnen', 'gara_kulon', { regular: 2, elite: 1 }), deploymentTokens: 1 };
    const defender = leg('atreides', 'gara_kulon', { regular: 1 });
    const s = stateWith({ legions: [attacker, occupant, defender], sietches: [] });

    let session = beginBattle({ attacker, defender });
    session = resolveBattleRound(session, { attacker: { hits: 1, shields: 0 }, defender: { hits: 0, shields: 0 } });
    expect(session.status).toBe('attacker_won');

    const { state } = commitBattle(s, session);
    const hkAtDef = state.legions.filter((l) => l.faction === 'harkonnen' && l.area === 'gara_kulon');
    expect(hkAtDef).toHaveLength(1); // one legion per faction per area — never two
    expect(hkAtDef[0].units.regular).toBe(6);
    expect(hkAtDef[0].units.elite).toBe(1);
    expect(hkAtDef[0].deploymentTokens).toBe(1);
    expect(state.legions.some((l) => l.faction === 'harkonnen' && l.area === 's1_11')).toBe(false);
  });
});

  it('an Atreides advance onto an untaken testing station surfaces the take-it note', () => {
    const attacker = leg('atreides', 's1_5', { regular: 4 });
    const defender = leg('harkonnen', 's1_4', { regular: 1 }); // s1_4 holds a testing station
    let session = beginBattle({ attacker, defender });
    while (session.status === 'ongoing')
      session = resolveBattleRound(session, { attacker: { hits: 3, shields: 0 }, defender: { hits: 0, shields: 0 } });
    const s = sampleState();
    s.testingStations = [{ area: 's1_4', revealed: false }];
    s.legions = [attacker, defender];
    const { note } = commitBattle(s, session);
    expect(note).toMatch(/testing station — flip its token/);
  });

describe('an Atreides retreat (p26, p41)', () => {
  const setup = (more: Legion[] = []) => {
    const attacker = leg('harkonnen', 's1_11', { regular: 5 });
    const defender = { ...leg('atreides', 'gara_kulon', { regular: 4 }), leaders: [{ kind: 'named' as const, faction: 'atreides' as const, name: 'Stilgar' }] };
    const s = stateWith({
      legions: [attacker, defender, ...more],
      sietches: [{ area: 'gara_kulon', revealed: true, destroyed: false, rank: 2 }],
      sandworms: [], wormsigns: [], tracks: { supremacy: 3, prescience: [0, 0, 0] },
    });
    // One round fought: 1 Hit on each side.
    const session = resolveBattleRound(beginBattle({ attacker, defender, defenderSettlementRank: 2 }), { attacker: { hits: 1, shields: 0 }, defender: { hits: 1, shields: 0 } });
    return { s, session };
  };

  it('saves the legion, and the Harkonnen take the sietch', () => {
    const { s, session } = setup();
    expect(session.status).toBe('ongoing');
    const to = atreidesRetreatOptions(s, session.defender)[0];
    const { state, note } = commitRetreat(s, session, to);
    const mine = state.legions.filter((l) => l.faction === 'atreides');
    expect(mine).toHaveLength(1);
    expect(mine[0]).toMatchObject({ area: to, units: session.defender.units });
    expect(mine[0].leaders.map((l) => l.name)).toEqual(['Stilgar']);
    expect(state.sietches[0].destroyed).toBe(true);
    expect(state.tracks.supremacy).toBe(5);
    expect(state.legions.find((l) => l.faction === 'harkonnen')).toMatchObject({ area: 'gara_kulon', units: session.attacker.units });
    expect(note).toMatch(/Your legion retreats to .+ Harkonnen take/);
  });

  it('must go to an empty area when there is one', () => {
    const free = atreidesRetreatOptions(setup().s, setup().session.defender);
    expect(free).not.toContain('s1_11');
    const { s, session } = setup([leg('atreides', free[0], { regular: 1 })]);
    expect(atreidesRetreatOptions(s, session.defender)).toEqual(free.slice(1));
    const all = setup(free.map((a) => leg('atreides', a, { regular: 1 })));
    expect(atreidesRetreatOptions(all.s, all.session.defender).sort()).toEqual([...free].sort());
  });
});
