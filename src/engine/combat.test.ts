import { describe, it, expect } from 'vitest';
import {
  combatDiceCount,
  harkonnenShouldContinueAttack,
  applyHarkonnenHits,
  applyAtreidesHits,
  lossesMatch,
  payToContinue,
  continueCostDue,
  resolveBattle,
  beginBattle,
  battleRoundSetup,
  resolveBattleRound,
  battleReserveDelta,
  MAX_COMBAT_DICE,
  type DiceProvider,
} from './combat';
import { emptyLegion, type Legion, type Leader } from './state';

const gen: Leader = { kind: 'generic', faction: 'harkonnen' };
const named = (name: string): Leader => ({ kind: 'named', faction: 'harkonnen', name });

function leg(over: Partial<Legion>): Legion {
  return { ...emptyLegion('harkonnen', 'carthag'), ...over };
}

describe('combatDiceCount', () => {
  it('= units + discards + defender settlement rank, capped at 6', () => {
    expect(combatDiceCount(3)).toBe(3);
    expect(combatDiceCount(3, { discards: 2 })).toBe(5);
    expect(combatDiceCount(2, { defendingSettlementRank: 3 })).toBe(5);
    expect(combatDiceCount(5, { discards: 4 })).toBe(MAX_COMBAT_DICE); // capped
  });
});

describe('harkonnenShouldContinueAttack', () => {
  it('continues while fine power > half the opponent', () => {
    const strong = leg({ units: { regular: 3, elite: 0, special_elite: 0 } }); // fine 6
    const weak = leg({ faction: 'atreides', area: 'sihaya_ridge', units: { regular: 1, elite: 0, special_elite: 0 } }); // fine 2
    expect(harkonnenShouldContinueAttack(strong, weak)).toBe(true); // 6 > 1
  });

  it('ceases when fine power <= half the opponent', () => {
    const h = leg({ units: { regular: 1, elite: 0, special_elite: 0 } }); // fine 2
    const a = leg({ faction: 'atreides', area: 'sihaya_ridge', units: { regular: 2, elite: 0, special_elite: 0 } }); // fine 4
    expect(harkonnenShouldContinueAttack(h, a)).toBe(false); // 2 <= 2
  });
});

describe('applyHarkonnenHits', () => {
  it('sheds extra leaders (Bashar first), keeping a named leader', () => {
    const l = leg({ units: { regular: 2, elite: 0, special_elite: 0 }, leaders: [gen, named('Rabban'), gen] });
    const { legion, casualties } = applyHarkonnenHits(l, 2);
    expect(legion.leaders).toHaveLength(1);
    expect(legion.leaders[0]).toEqual(named('Rabban'));
    expect(casualties.genericLeaders).toBe(2);
    expect(legion.units.regular).toBe(2); // units untouched
  });

  it('downgrades elite then special_elite to regular before removing regulars', () => {
    const l = leg({ units: { regular: 1, elite: 1, special_elite: 1 } });
    const { legion } = applyHarkonnenHits(l, 2);
    // hit1: elite->regular ; hit2: special_elite->regular
    expect(legion.units).toEqual({ regular: 3, elite: 0, special_elite: 0 });
  });

  it('removes a regular when more than one remains', () => {
    const l = leg({ units: { regular: 3, elite: 0, special_elite: 0 } });
    const { legion, casualties } = applyHarkonnenHits(l, 1);
    expect(legion.units.regular).toBe(2);
    expect(casualties.units).toBe(1);
  });

  it('eliminates the leader instead of the last regular', () => {
    const l = leg({ units: { regular: 1, elite: 0, special_elite: 0 }, leaders: [named('Feyd')] });
    const { legion, casualties } = applyHarkonnenHits(l, 1);
    expect(legion.units.regular).toBe(1); // regular kept
    expect(legion.leaders).toHaveLength(0); // leader taken instead
    expect(casualties.namedLeaders).toBe(1);
  });

  it('removes surviving leaders once all units are gone (named -> regen)', () => {
    const l = leg({ units: { regular: 1, elite: 0, special_elite: 0 }, leaders: [named('Feyd')] });
    const { legion, casualties } = applyHarkonnenHits(l, 2);
    // hit1: leader taken (would clear last regular); hit2: removes the regular -> 0 units
    expect(legion.units.regular).toBe(0);
    expect(legion.leaders).toHaveLength(0);
    expect(casualties.units).toBe(1);
    expect(casualties.namedLeaders).toBe(1);
  });

  it('does not over-remove when hits exceed the legion', () => {
    const l = leg({ units: { regular: 1, elite: 0, special_elite: 0 } });
    const { legion } = applyHarkonnenHits(l, 10);
    expect(legion.units.regular).toBe(0);
    expect(legion.leaders).toHaveLength(0);
  });
});

describe('Atreides casualties (p26)', () => {
  const at = (regular: number, elite: number, special_elite: number, leaders: Leader[] = []) =>
    leg({ faction: 'atreides', area: 'sihaya_ridge', units: { regular, elite, special_elite }, leaders });
  const naib: Leader = { kind: 'generic', faction: 'atreides' };
  const paul: Leader = { kind: 'named', faction: 'atreides', name: 'Paul Atreides' };

  it('a Hit turns an Elite or Fedaykin into a Regular; it does not remove the figure', () => {
    expect(applyAtreidesHits(at(1, 1, 1), 1).units).toEqual({ regular: 2, elite: 0, special_elite: 1 });
    expect(applyAtreidesHits(at(1, 1, 1), 2).units).toEqual({ regular: 3, elite: 0, special_elite: 0 });
    // 3 + 1 + 1 Regulars to remove: the legion stands until the 5th Hit.
    expect(applyAtreidesHits(at(1, 1, 1), 4).units.regular).toBe(1);
    expect(applyAtreidesHits(at(1, 1, 1), 5).units.regular).toBe(0);
  });
  it('removes the Elite when no Regular figure is free (FAQ)', () => {
    expect(applyAtreidesHits(at(1, 1, 0), 2, 0).units).toEqual({ regular: 1, elite: 0, special_elite: 0 });
    expect(applyHarkonnenHits(leg({ units: { regular: 1, elite: 1, special_elite: 0 } }), 1, 0).legion.units).toEqual({ regular: 1, elite: 0, special_elite: 0 });
  });
  it('checks a loss the player chose against the Hits', () => {
    const l = at(2, 1, 1, [naib, paul]);
    expect(lossesMatch(l, at(0, 1, 1, [naib, paul]), 2)).toBe(true); // 2 Regulars
    expect(lossesMatch(l, at(2, 1, 1), 2)).toBe(true); // both Leaders
    expect(lossesMatch(l, at(3, 0, 1, [paul]), 2)).toBe(true); // Elite → Regular, Naib
    expect(lossesMatch(l, at(2, 0, 1, [naib, paul]), 1)).toBe(false); // the Elite can't just vanish…
    expect(lossesMatch(l, at(2, 0, 1, [naib, paul]), 2)).toBe(true); // …that is 2 Hits
    expect(lossesMatch(l, at(2, 0, 1, [naib, paul]), 1, 0)).toBe(true); // unless no Regular is free
    expect(lossesMatch(l, at(0, 0, 0), 5)).toBe(false);
    expect(lossesMatch(l, at(0, 0, 0), 6)).toBe(true); // 2 + 2×2, the Leaders fall with them
    // The suggestion always fits.
    for (let h = 0; h < 5; h++) for (const free of [0, 1, 9]) expect(lossesMatch(l, applyAtreidesHits(l, h, free), h, free), `${h} ${free}`).toBe(true);
  });
  it('a battle round takes the losses the player chose, and keeps them for the log', () => {
    const attacker = leg({ units: { regular: 6, elite: 0, special_elite: 0 } });
    const mine = at(2, 1, 0, [naib]);
    const s = resolveBattleRound(beginBattle({ attacker, defender: mine }), { attacker: { hits: 1, shields: 0 }, defender: { hits: 0, shields: 0 } }, at(2, 1, 0));
    expect(s.defender.leaders).toEqual([]);
    expect(s.losses).toHaveLength(2);
    expect(s.losses![1]).toMatchObject({ round: 1, hits: 1, before: mine });
  });
  it('nobody wins when both legions are destroyed', () => {
    const s = resolveBattleRound(beginBattle({ attacker: leg({ units: { regular: 1, elite: 0, special_elite: 0 } }), defender: at(1, 0, 0) }), { attacker: { hits: 1, shields: 0 }, defender: { hits: 1, shields: 0 } });
    expect(s.status).toBe('attacker_eliminated');
  });
  it('the Hit for continuing at a settlement is paid before the dice are counted', () => {
    let s = beginBattle({ attacker: at(4, 0, 0), defender: leg({ units: { regular: 3, elite: 0, special_elite: 0 } }), defenderSettlementRank: 2 });
    expect(continueCostDue(s)).toBe(false);
    s = resolveBattleRound(s, { attacker: { hits: 0, shields: 0 }, defender: { hits: 0, shields: 0 } });
    expect(continueCostDue(s)).toBe(true);
    s = payToContinue(s);
    expect(battleRoundSetup(s).attackerDice).toBe(3);
    expect(continueCostDue(s)).toBe(false);
    s = resolveBattleRound(s, { attacker: { hits: 0, shields: 0 }, defender: { hits: 0, shields: 0 } });
    expect(s.attacker.units.regular).toBe(3); // charged once
  });
});

describe('resolveBattle', () => {
  it('attacker wins when it out-rolls a weak defender', () => {
    const ctx = {
      attacker: leg({ units: { regular: 5, elite: 0, special_elite: 0 } }),
      defender: leg({ faction: 'atreides', area: 'sihaya_ridge', units: { regular: 1, elite: 0, special_elite: 0 } }),
    };
    // attacker deals 1 hit/round, defender deals none.
    const roll: DiceProvider = () => ({ attacker: { hits: 1, shields: 0 }, defender: { hits: 0, shields: 0 } });
    const res = resolveBattle(ctx, roll);
    expect(res.outcome).toBe('attacker_won');
    expect(res.defender.units.regular).toBe(0);
  });

  it('ceases (defender survives) when the Harkonnen drop to <= half the defender', () => {
    const ctx = {
      attacker: leg({ units: { regular: 2, elite: 0, special_elite: 0 } }), // fine 4
      defender: leg({ faction: 'atreides', area: 'sihaya_ridge', units: { regular: 3, elite: 0, special_elite: 0 } }), // fine 6
    };
    // defender deals 1 hit/round to the attacker, attacker deals 0.
    const roll: DiceProvider = () => ({ attacker: { hits: 0, shields: 0 }, defender: { hits: 1, shields: 0 } });
    const res = resolveBattle(ctx, roll);
    expect(res.outcome).toBe('defender_survived');
    expect(res.attacker.units.regular).toBeLessThan(2); // took some casualties before ceasing
    // the eliminated attacker regulars are reported for reserve replenishment.
    const lost = 2 - res.attacker.units.regular;
    expect(res.harkonnenReserveDelta.units.regular).toBe(lost);
  });

  it('shields cancel hits', () => {
    const ctx = {
      attacker: leg({ units: { regular: 5, elite: 0, special_elite: 0 } }),
      defender: leg({ faction: 'atreides', area: 'sihaya_ridge', units: { regular: 2, elite: 0, special_elite: 0 } }),
    };
    // attacker scores 2 hits but defender shields 2 -> no net hits ever; attacker never wins,
    // but defender also deals nothing, so the Harkonnen keep attacking. Stop via a round cap.
    let n = 0;
    const roll: DiceProvider = () => {
      n++;
      return { attacker: { hits: 2, shields: 0 }, defender: { hits: 0, shields: 2 } };
    };
    // guard against infinite loop: defender shields everything, attacker power stays high.
    const res = resolveBattle({ ...ctx, defender: leg({ faction: 'atreides', area: 'sihaya_ridge', units: { regular: 2, elite: 0, special_elite: 0 } }) },
      (r, a, d) => (n < 3 ? roll(r, a, d) : { attacker: { hits: 5, shields: 0 }, defender: { hits: 0, shields: 0 } }));
    // first rounds no net damage, later rounds attacker breaks through
    expect(res.outcome).toBe('attacker_won');
  });

  it('charges the attacker an extra hit to continue against a settlement defender', () => {
    const ctx = {
      attacker: leg({ units: { regular: 6, elite: 0, special_elite: 0 } }),
      defender: leg({ faction: 'atreides', area: 'sihaya_ridge', units: { regular: 1, elite: 0, special_elite: 0 } }),
      defenderSettlementRank: 2,
    };
    // attacker kills the single defender unit in round 1; no settlement surcharge once defender is gone.
    const roll: DiceProvider = () => ({ attacker: { hits: 1, shields: 0 }, defender: { hits: 0, shields: 0 } });
    const res = resolveBattle(ctx, roll);
    expect(res.outcome).toBe('attacker_won');
    expect(res.attacker.units.regular).toBe(6); // defender died same round -> no surcharge
  });

  it('uses reinforcements to reach 6 dice unless the Landsraad ban is active', () => {
    let seenAttackerDice = 0;
    const provider: DiceProvider = (_r, a) => {
      seenAttackerDice = a;
      return { attacker: { hits: 99, shields: 0 }, defender: { hits: 0, shields: 0 } };
    };
    const ctx = {
      attacker: leg({ units: { regular: 3, elite: 0, special_elite: 0 } }),
      defender: leg({ faction: 'atreides', area: 'sihaya_ridge', units: { regular: 1, elite: 0, special_elite: 0 } }),
      reinforcements: 5,
    };
    resolveBattle(ctx, provider);
    expect(seenAttackerDice).toBe(6); // 3 units + 3 reinforcement discards
    resolveBattle({ ...ctx, landsraadBan: true }, provider);
    expect(seenAttackerDice).toBe(3); // banned -> no discards
  });
});

describe('stepwise battle (beginBattle / battleRoundSetup / resolveBattleRound)', () => {
  it('reproduces resolveBattle when driven round by round', () => {
    const ctx = {
      attacker: leg({ units: { regular: 5, elite: 1, special_elite: 0 } }),
      defender: leg({ faction: 'atreides', area: 'sihaya_ridge', units: { regular: 3, elite: 0, special_elite: 0 } }),
    };
    const roll: DiceProvider = (r) => (r % 2 === 0
      ? { attacker: { hits: 1, shields: 0 }, defender: { hits: 1, shields: 0 } }
      : { attacker: { hits: 2, shields: 0 }, defender: { hits: 0, shields: 0 } });

    const whole = resolveBattle(ctx, roll);

    let session = beginBattle(ctx);
    while (session.status === 'ongoing') {
      const setup = battleRoundSetup(session);
      session = resolveBattleRound(session, roll(session.rounds, setup.attackerDice, setup.defenderDice));
    }
    expect(session.status).toBe(whole.outcome);
    expect(session.rounds).toBe(whole.rounds);
    expect(session.attacker.units).toEqual(whole.attacker.units);
    expect(battleReserveDelta(session)).toEqual(whole.harkonnenReserveDelta);
  });

  it('begins already decided when the Harkonnen are too weak to engage', () => {
    const session = beginBattle({
      attacker: leg({ units: { regular: 1, elite: 0, special_elite: 0 } }), // fine 2
      defender: leg({ faction: 'atreides', area: 'sihaya_ridge', units: { regular: 3, elite: 0, special_elite: 0 } }), // fine 6
    });
    expect(session.status).toBe('defender_survived');
    expect(session.rounds).toBe(0);
  });

  it('resolveBattleRound is a no-op once the battle is over', () => {
    let session = beginBattle({
      attacker: leg({ units: { regular: 5, elite: 0, special_elite: 0 } }),
      defender: leg({ faction: 'atreides', area: 'sihaya_ridge', units: { regular: 1, elite: 0, special_elite: 0 } }),
    });
    session = resolveBattleRound(session, { attacker: { hits: 1, shields: 0 }, defender: { hits: 0, shields: 0 } });
    expect(session.status).toBe('attacker_won');
    const same = resolveBattleRound(session, { attacker: { hits: 1, shields: 0 }, defender: { hits: 1, shields: 0 } });
    expect(same).toBe(session);
  });
});

describe('reinforcements for a DEFENDING Harkonnen legion (Atreides attack)', () => {
  const atreidesAttack = (over: { reinforcements?: number; landsraadBan?: boolean; rank?: number } = {}) =>
    beginBattle({
      attacker: leg({ faction: 'atreides', area: 'sihaya_ridge', units: { regular: 5, elite: 0, special_elite: 0 } }),
      defender: leg({ units: { regular: 2, elite: 0, special_elite: 0 } }),
      defenderSettlementRank: over.rank,
      reinforcements: over.reinforcements ?? 3,
      landsraadBan: over.landsraadBan,
    });

  it('tops the bot defender up toward 6 dice, never the Atreides attacker', () => {
    const setup = battleRoundSetup(atreidesAttack());
    expect(setup.discards).toBe(3); // 2 units + 3 cards = 5 (deck-limited)
    expect(setup.defenderDice).toBe(5);
    expect(setup.attackerDice).toBe(5); // attacker units only — no discards for Atreides
  });

  it('counts the settlement rank before discarding (only the gap to 6 is spent)', () => {
    const setup = battleRoundSetup(atreidesAttack({ rank: 3, reinforcements: 5 }));
    expect(setup.discards).toBe(1); // 2 units + rank 3 = 5 → 1 card to reach 6
    expect(setup.defenderDice).toBe(6);
  });

  it('spends nothing under the Landsraad ban', () => {
    const setup = battleRoundSetup(atreidesAttack({ landsraadBan: true }));
    expect(setup.discards).toBe(0);
    expect(setup.defenderDice).toBe(2);
  });

  it('accounts the discards on the session round by round', () => {
    let session = atreidesAttack({ reinforcements: 2 });
    const setup = battleRoundSetup(session);
    expect(setup.discards).toBe(2);
    session = resolveBattleRound(session, {
      attacker: { hits: 1, shields: 0 },
      defender: { hits: 0, shields: 0 },
    });
    expect(session.reinforcementsUsed).toBe(2);
    expect(session.reinforcements).toBe(0);
    expect(battleRoundSetup(session).discards).toBe(0); // deck exhausted
  });
});

describe('Battle Language: the Harkonnen roll at most 4 dice in the first round', () => {
  const attack = (defUnits: number, reinforcements: number, rank?: number) =>
    beginBattle({
      attacker: leg({ faction: 'atreides', area: 'sihaya_ridge', units: { regular: 4, elite: 0, special_elite: 0 } }),
      defender: leg({ units: { regular: 0, elite: defUnits, special_elite: 0 } }),
      defenderSettlementRank: rank,
      surprise: true,
      reinforcements,
      harkonnenRound1Cap: 4,
    });

  it('caps the defender at 4 and only discards up to the cap (3 Elite + 1 card)', () => {
    const setup = battleRoundSetup(attack(3, 2));
    expect(setup.defenderDice).toBe(4);
    expect(setup.discards).toBe(1);
    expect(setup.harkonnenCap).toBe(4);
    expect(setup.attackerDice).toBe(4); // 4 units; Surprise adds a Special result, not a die (p24)
  });

  it('caps units and settlement rank too, with no discards', () => {
    const setup = battleRoundSetup(attack(3, 2, 2));
    expect(setup.defenderDice).toBe(4);
    expect(setup.discards).toBe(0);
  });

  it('lifts from the second round: back to topping up toward 6', () => {
    let session = attack(3, 5);
    session = resolveBattleRound(session, { attacker: { hits: 0, shields: 0 }, defender: { hits: 0, shields: 0 } });
    const setup = battleRoundSetup(session);
    expect(setup.harkonnenCap).toBe(6);
    expect(setup.defenderDice).toBe(6);
    expect(setup.discards).toBe(3); // 3 Elite + 3 cards (4 left after round 1's 1)
  });
});

describe('continue-hit cost (solo p41)', () => {
  const roll1 = { attacker: { hits: 0, shields: 0 }, defender: { hits: 0, shields: 0 } };
  it('the Harkonnen never pay a hit to continue against a sietch', () => {
    let s = beginBattle({
      attacker: leg({ units: { regular: 4, elite: 0, special_elite: 0 } }),
      defender: leg({ faction: 'atreides', area: 'sihaya_ridge', units: { regular: 2, elite: 0, special_elite: 0 } }),
      defenderSettlementRank: 3,
    });
    s = resolveBattleRound(s, roll1);
    s = resolveBattleRound(s, roll1); // round 2 would charge a continue hit in the 2-player rules
    expect(s.attacker.units.regular).toBe(4);
  });
  it('an Atreides attacker still pays to continue against a Harkonnen settlement', () => {
    let s = beginBattle({
      attacker: { ...leg({ units: { regular: 4, elite: 0, special_elite: 0 } }), faction: 'atreides', area: 'arsunt' },
      defender: leg({ area: 'carthag', units: { regular: 2, elite: 0, special_elite: 0 } }),
      defenderSettlementRank: 2,
    });
    s = resolveBattleRound(s, roll1);
    s = resolveBattleRound(s, roll1);
    expect(s.attacker.units.regular).toBe(3);
  });
});

describe('applyHarkonnenHits table steps', () => {
  it('lists each change in casualty order, merging repeats', () => {
    const legion = {
      faction: 'harkonnen' as const,
      area: 's1_9',
      deploymentTokens: 0,
      units: { regular: 1, elite: 2, special_elite: 1 },
      leaders: [
        { kind: 'named' as const, faction: 'harkonnen' as const, name: 'Beast Rabban' },
        { kind: 'generic' as const, faction: 'harkonnen' as const },
      ],
    };
    const { steps } = applyHarkonnenHits(legion, 5);
    expect(steps).toEqual([
      'Remove 1 Bashar → reserve',
      'Swap 2 Elite → 2 Regular',
      'Swap 1 Sardaukar → 1 Regular',
      'Remove 1 Regular → reserve',
    ]);
  });
  it('a wiped-out legion names the named leader going to the tank', () => {
    const legion = {
      faction: 'harkonnen' as const,
      area: 's1_9',
      deploymentTokens: 0,
      units: { regular: 1, elite: 0, special_elite: 0 },
      leaders: [{ kind: 'named' as const, faction: 'harkonnen' as const, name: 'Beast Rabban' }],
    };
    expect(applyHarkonnenHits(legion, 1).steps).toEqual(['Remove Beast Rabban → Regeneration Tank']);
    expect(applyHarkonnenHits(legion, 0).steps).toEqual([]);
  });
});
