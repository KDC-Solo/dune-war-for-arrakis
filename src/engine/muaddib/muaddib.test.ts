// The Muad'Dib bot against its own rules (playtest PDF 0.2): the worked examples on p7, the turn
// order, and whole games that must never corrupt the board.

import { describe, it, expect } from 'vitest';
import { newGameState } from '../newGame';
import { ATREIDES_PLANNING_CARDS } from '../atreidesCards';
import { setAtreidesRoll } from '../atreidesDice';
import { emptyLegion, type ActionResult, type GameState, type Legion, type UnitType } from '../state';
import { detonate, findAttack, muaddibTurn, passes, saveSietch } from './bot';
import { CARD_IDS, playFromHand } from './cards';
import { describeChange } from './describe';
import { at, mulberry32, sietchesAtRisk, sietchStrength, strength, Table, V02 } from './table';
import { playGame, problems } from './sim';

const legion = (faction: Legion['faction'], area: string, units: Partial<Record<UnitType, number>>, leaders = 0, tokens = 0): Legion => ({
  ...emptyLegion(faction, area),
  units: { regular: 0, elite: 0, special_elite: 0, ...units },
  deploymentTokens: tokens,
  leaders: Array.from({ length: leaders }, () => ({ kind: 'generic' as const, faction })),
});
/** An otherwise empty table, with the bot's dice and the Harkonnen's set by hand. */
function table(ls: Legion[], dice: Partial<Record<ActionResult, number>> = {}, hk = 0, more: Partial<GameState> = {}): Table {
  const s: GameState = { ...newGameState(), phase: 'action_resolution', atreidesObjective: [3, 5, 10], legions: ls, ...more };
  const t = new Table(setAtreidesRoll(s, dice), mulberry32(1));
  t.hkPool = Array.from({ length: hk }, () => 'mentat' as const);
  t.coins = { defense: V02.defenseCoins, press: V02.pressCoins };
  return t;
}
// Gara Kulon is a Sietch; s1_11 is next to it.
const START = legion('atreides', 'gara_kulon', {}, 1, 1);

describe('worked examples (p7)', () => {
  it('a Sietch it can save: strength 4 against 7, Deployment makes it 7', () => {
    const t = table([START, legion('harkonnen', 's1_11', { regular: 6 }, 1)], { deployment: 1 });
    expect(sietchStrength(t.s, 'gara_kulon')).toBe(4);
    expect(sietchesAtRisk(t.s)[0]).toMatchObject({ area: 'gara_kulon', def: 4, threat: 7 });
    expect(saveSietch(t)).toBe(true);
    expect(sietchStrength(t.s, 'gara_kulon')).toBe(7);
    expect(sietchesAtRisk(t.s)).toEqual([]);
    expect(t.coins.defense).toBe(1);
  });

  it('one it cannot: 8 is out of reach, so no die and no coin are spent', () => {
    const t = table([START, legion('harkonnen', 's1_11', { regular: 6 }, 2)], { deployment: 1 });
    expect(saveSietch(t)).toBe(false);
    expect(t.coins.defense).toBe(2);
    expect(t.atLeft).toBe(1);
  });

  it('no more than two paid defenses a round', () => {
    const t = table([START, legion('harkonnen', 's1_11', { regular: 6 }, 1)], { deployment: 1 });
    t.coins.defense = 0;
    expect(saveSietch(t)).toBe(false);
  });

  it('too many Leaders: Strength passes, Dice (2 against 4) does not', () => {
    const mine = legion('atreides', 'broken_land', { regular: 2 }, 3);
    const t = table([mine, legion('harkonnen', 'arsunt', { regular: 3 })]);
    expect(strength(mine)).toBe(5);
    expect(passes(t, mine, 'arsunt', {})).toBe(false);
    // ...unless taking it would win the game: then Strength is enough.
    t.s = { ...t.s, tracks: { ...t.s.tracks, prescience: [2, 4, 9] } };
    expect(passes(t, mine, 'arsunt', {})).toBe(true);
  });

  it('a tied assault: a Surprise Attack passes, a Strategy attack does not', () => {
    const mine = legion('atreides', 'broken_land', {}, 1, 1);
    const t = table([mine, legion('harkonnen', 'arsunt', { regular: 1 }, 1)]);
    expect(passes(t, mine, 'arsunt', { surprise: true, leader: true })).toBe(true);
    expect(passes(t, mine, 'arsunt', {})).toBe(false);
  });

  it('Pressing: gaps 0, 2 and 9 beat twice the 4 Supremacy still needed', () => {
    const t = table([], {}, 0, { tracks: { supremacy: 6, prescience: [4, 3, 1] } });
    expect(t.gaps).toEqual([0, 2, 9]);
    expect(t.totalGap).toBeGreaterThan(V02.pressFactor * (10 - t.s.tracks.supremacy));
  });
});

describe('turn order', () => {
  // A worm that can eat a Harvester, a Station within reach, and the bot Pressing.
  const busy = (worm: boolean) => {
    const t = table([START, legion('atreides', 's1_12', { regular: 3 }, 1), legion('harkonnen', 'arrakeen', { regular: 6 })], { strategy: 1 }, 4, {
      sandworms: worm ? [{ area: 's1_1' }] : [],
      vehicles: worm ? [{ type: 'harvester', location: 's1_2' }] : [],
      testingStations: [],
    });
    t.pressing = true;
    return t;
  };
  it('a Sandworm strike comes before Pressing', () => {
    const t = busy(true);
    expect(muaddibTurn(t)).toBe('4 worm');
    expect(t.coins.press).toBe(2);
  });
  it('Pressing comes before free Desert Power, and only while Pressing', () => {
    const t = busy(false);
    expect(muaddibTurn(t)).toBe('6 press');
    expect(t.coins.press).toBe(1);
    const calm = busy(false);
    calm.pressing = false;
    expect(muaddibTurn(calm)).toBe('7 route');
  });
  it('Desert Power needs fewer unused dice than the Harkonnen', () => {
    const t = busy(true);
    t.hkPool = ['mentat'];
    expect(t.desertPower).toBe(false);
    expect(muaddibTurn(t)).not.toBe('4 worm');
  });
  it('an undefended Settlement comes first, and falls without a roll', () => {
    const t = table([legion('atreides', 'broken_land', { regular: 1 })], { strategy: 1 }, 4, { testingStations: [] });
    expect(findAttack(t, 'exposed', {})).not.toBeNull();
    expect(muaddibTurn(t)).toBe('1 exposed');
    expect(t.s.settlements.filter((x) => x.destroyed)).toHaveLength(1);
  });
});

describe('cards', () => {
  it('every Atreides card has a rule', () => {
    expect([...CARD_IDS].sort()).toEqual(ATREIDES_PLANNING_CARDS.map((c) => c.id).sort());
  });
  it('only the two newest cards are considered', () => {
    const t = table([START], { mentat: 1 }, 1);
    t.hand = ['truthtrance', 'eyes_of_ibad', 'dust_chasms'];
    expect(playFromHand(t, 8)).toBe(false);
    t.hand = ['eyes_of_ibad', 'truthtrance', 'dust_chasms'];
    expect(playFromHand(t, 8)).toBe(true);
  });
  it('Truthtrance forces one of the Harkonnen\'s real unused dice (two-player text)', () => {
    const t = table([START], { mentat: 1 }, 0);
    t.hkPool = ['leadership', 'house'];
    t.house = ['war_plan', 'the_voice'];
    t.hand = ['truthtrance'];
    expect(playFromHand(t, 8)).toBe(true);
    expect(t.forcedHk).toBe('house'); // no Mentat or Deployment there to force
    expect(t.hand).toHaveLength(2); // nothing to play, so it draws 2
  });
});

describe('whole games', () => {
  it('stay legal after every turn, and are repeatable', () => {
    for (const brain of ['mahdi', 'baron'] as const) for (let seed = 1; seed <= 12; seed++) {
      const bad: string[] = [];
      const r = playGame(seed, { brain }, (t) => { if (bad.length === 0) bad.push(...problems(t)); });
      expect(bad, `${brain} seed ${seed}`).toEqual([]);
      expect(r.winner, `${brain} seed ${seed} must end`).not.toBeNull();
      if (r.winner === 'harkonnen') expect(r.supremacy).toBe(10);
      if (r.winner === 'atreides') expect(r.gaps).toEqual([0, 0, 0]);
    }
    expect(playGame(3).log).toEqual(playGame(3).log);
  }, 60000);
  it('a Sietch the bot moves out of keeps a Unit or token', () => {
    const t = table([legion('atreides', 'gara_kulon', { regular: 3 }, 1)], { strategy: 2 }, 1);
    muaddibTurn(t);
    expect(at(t.s, 'atreides', 'gara_kulon')).toBeDefined();
  });
});

describe('the bot and the Family Atomics (p29)', () => {
  const atEight: Partial<GameState> = { tracks: { ...newGameState().tracks, prescience: [8, 0, 0] }, wormsigns: [], sandworms: [] };

  it('detonates them on its first turn at step 8, pushing your legion out, and only once', () => {
    const t = table([START, legion('harkonnen', 'rimwall_west', { regular: 2 })], { mentat: 2 }, 0, atEight);
    const before = t.s;
    muaddibTurn(t);
    expect(t.s.atomicsArea).toBe('rimwall_west');
    expect(at(t.s, 'harkonnen', 'rimwall_west')).toBeUndefined();
    expect(legionsOf(t.s)).toBe(legionsOf(before));
    expect(describeChange(before, t.s).map((l) => l.text).join(' ')).toContain('The Family Atomics go off: cover Rimwall West');
    muaddibTurn(t);
    expect(t.s.atomicsArea).toBe('rimwall_west');
  });

  it('waits below step 8', () => {
    const t = table([START], { mentat: 1 }, 0, { ...atEight, tracks: { ...newGameState().tracks, prescience: [7, 7, 7] } });
    muaddibTurn(t);
    expect(t.s.atomicsArea ?? null).toBeNull();
  });

  it('your legion pushed onto a wormsign flips it at once', () => {
    // Splintered Rock is used only when the other two hold the bot's own legions.
    const t = table(
      [legion('atreides', 'rimwall_west', { regular: 1 }), legion('atreides', 'hole_in_the_rock', { regular: 1 }), legion('harkonnen', 'splintered_rock', { regular: 2 }), legion('harkonnen', 'hagga_basin', { regular: 6 })],
      {}, 0, { ...atEight, wormsigns: [{ area: 'wind_pass' }] },
    );
    detonate(t);
    expect(t.s.atomicsArea).toBe('splintered_rock');
    expect(t.s.wormsigns.some((w) => w.area === 'wind_pass')).toBe(false);
    expect(at(t.s, 'harkonnen', 'splintered_rock')).toBeUndefined();
  });
});
const legionsOf = (s: GameState) => s.legions.filter((l) => l.faction === 'harkonnen').reduce((n, l) => n + l.units.regular, 0);
