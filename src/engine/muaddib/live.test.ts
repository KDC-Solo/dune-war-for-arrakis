// The table companion: whole games played through its questions, with every answer made up.

import { describe, expect, it } from 'vitest';
import { ATREIDES_FACES } from '../atreidesDice';
import { AREAS } from '../board';
import { applyHarkonnenHits } from '../combat';
import { unitCount, type ActionResult, type GameState, type Legion } from '../state';
import { LiveTable, answer, attackYours, beginActions, beginRound, endYourTurn, finishJob, moveYours, newMuadGame, runJob, spendSpice, spiceCost, spiceIncome, yourDiceAvailable, yourMoves, yourTargets, type SpicePlan } from './live';
import { describeChange } from './describe';
import { problems } from './sim';
import { COMPONENTS_V1, legions, mulberry32, type Ask } from './table';

const FACES: ActionResult[] = ['deployment', 'house', 'leadership', 'mentat', 'strategy'];
type R = () => number;
const pick = <T,>(r: R, xs: readonly T[]): T => xs[Math.floor(r() * xs.length)];
const rollOf = (r: R, n: number) => { const o = { hits: 0, shields: 0, specials: 0 }; for (let i = 0; i < n; i++) { const f = pick(r, COMPONENTS_V1.combatDie); if (f === 'hit') o.hits++; else if (f === 'shield') o.shields++; else o.specials++; } return o; };

function reply(q: Ask, r: R): unknown {
  switch (q.kind) {
    case 'token': return { ...pick(r, COMPONENTS_V1.atreidesTokens) };
    case 'hkTokens': return { units: { regular: q.n, elite: 0, special_elite: 0 }, bashars: 0 };
    case 'rank': return pick(r, [1, 2, 3]);
    case 'station': return pick(r, [0, 1, 2]);
    case 'wormsign': return pick(r, ['sand', 'sandworm', 'burrowing']);
    case 'objective': return [10, 5, 3];
    case 'roll': return rollOf(r, q.dice);
    case 'battle': return { bot: rollOf(r, q.botDice), you: rollOf(r, q.yourDice) };
    case 'losses': return q.suggested;
    case 'retreat': return pick(r, q.options);
    case 'yesno': return r() < 0.5;
  }
}
function resolve(s: GameState, r: R, seen: Set<string>): GameState {
  for (let i = 0; i < 400; i++) {
    const run = runJob(s);
    if (!run.question) {
      // Replaying a finished job must give the same result.
      expect(JSON.stringify(runJob(s).s)).toBe(JSON.stringify(run.s));
      for (const l of run.lines) { expect(l.text).not.toMatch(/undefined|NaN|null|\[object/); for (const a of l.areas) expect(AREAS[a], a).toBeTruthy(); }
      return finishJob(s);
    }
    seen.add(run.question.kind);
    s = JSON.parse(JSON.stringify(answer(s, reply(run.question, r)))); // as a reload would
  }
  throw new Error('a job that never ends');
}
const legal = (s: GameState) => problems(runJob({ ...s, muad: { ...s.muad!, job: null } }).table).filter((p) => !p.startsWith('tokens'));

function play(seed: number, seen: Set<string>) {
  const r = mulberry32(seed);
  let s: GameState = { ...newMuadGame(seed), atreidesObjective: [3, 5, 10] };
  s = beginRound(s, 1);
  for (let guard = 0; guard < 2000; guard++) {
    expect(legal(s), `seed ${seed} round ${s.round} ${s.muad!.stage}`).toEqual([]);
    const m = s.muad!;
    if (m.stage === 'over') return s;
    if (m.stage === 'round') {
      if (s.round > 12) return s;
      s = { ...s, vehicles: [{ type: 'harvester', location: 's1_11' }, { type: 'carryall', location: 'az1' }, { type: 'ornithopter', location: 'az2' }, { type: 'ornithopter', location: 'az3' }] as GameState['vehicles'] };
      s = beginActions(s, Array.from({ length: 4 }, () => pick(r, ATREIDES_FACES)), Array.from({ length: yourDiceAvailable(s) }, () => pick(r, FACES)));
    } else if (m.job) s = resolve(s, r, seen);
    else if (m.stage === 'you') {
      const mine = legions(s, 'harkonnen').filter((l) => unitCount(l) > 0);
      const from = mine.length ? pick(r, mine) : null;
      const targets = from ? yourTargets(s, from.area) : [];
      if (from && targets.length) s = resolve(attackYours(s, from.area, pick(r, targets), r() < 0.3), r, seen);
      else if (from) {
        const to = [...yourMoves(s, from)];
        if (to.length) s = moveYours(s, from.area, pick(r, to), { units: from.units, deploymentTokens: from.deploymentTokens, leaderIndices: from.leaders.map((_, i) => i) });
        if (s.muad!.job) s = resolve(s, r, seen);
      }
      if (s.muad!.stage === 'you') s = endYourTurn(s, pick(r, s.muad!.bot.hkPool));
    } else if (m.stage === 'spice') {
      const p: SpicePlan = { markers: { choam: 'keep', spacing_guild: 'keep', landsraad: 'keep' }, supremacy: false };
      for (const k of ['landsraad', 'choam', 'spacing_guild'] as const) if (spiceCost(p) > spiceIncome(s)) p.markers[k] = 'fall';
      s = spendSpice(s, p);
    } else throw new Error(`stuck at ${m.stage}`);
  }
  throw new Error('a game that never ends');
}

describe("Muad'Dib at the table", () => {
  it('plays whole games through its questions, never corrupting the board', () => {
    const seen = new Set<string>();
    const ends = Array.from({ length: 40 }, (_, i) => play(i + 1, seen).muad!.stage);
    expect(ends).toContain('over');
    expect([...seen].sort()).toEqual(expect.arrayContaining(['battle', 'hkTokens', 'losses', 'rank', 'roll', 'station', 'token', 'wormsign', 'yesno']));
  }, 120_000);

  it('stops at the first unknown and carries on from the answer', () => {
    const l: Legion = { faction: 'harkonnen', area: 's1_11', units: { regular: 6, elite: 0, special_elite: 0 }, deploymentTokens: 0, leaders: [] };
    let s: GameState = { ...newMuadGame(1), atreidesObjective: [3, 5, 10] };
    s = beginActions(beginRound({ ...s, legions: [...s.legions, l] }, 1), ['house', 'house', 'mentat', 'deployment'], ['leadership']);
    s = attackYours({ ...s, muad: { ...s.muad!, stage: 'you' } }, 's1_11', 'gara_kulon', false);
    expect(runJob(s).question).toEqual({ kind: 'rank', area: 'gara_kulon' });
    s = answer(s, 2);
    expect(runJob(s).question).toEqual({ kind: 'token', area: 'gara_kulon' });
    s = answer(s, { regular: 2, elite: 0, special_elite: 0 });
    expect(runJob(s).question).toMatchObject({ kind: 'battle', round: 1, yourDice: 6, rank: 2 });
    s = answer(s, { bot: { hits: 1, shields: 0, specials: 0 }, you: { hits: 6, shields: 0, specials: 0 } });
    const q = runJob(s).question as Extract<Ask, { kind: 'losses' }>;
    expect(q).toMatchObject({ kind: 'losses', hits: 1 });
    expect(q.suggested).toEqual(applyHarkonnenHits(l, 1).legion);
    s = answer(s, q.suggested);
    while (runJob(s).question) s = answer(s, true);
    const done = finishJob(s);
    expect(done.sietches.find((x) => x.area === 'gara_kulon')!.destroyed).toBe(true);
    expect(done.tracks.supremacy).toBe(2);
    expect(done.muad!.stage).toBe('you');
  });

  it('gives a player no solo garrison when a Legion leaves its Settlement', () => {
    const first = beginRound({ ...newMuadGame(3), atreidesObjective: [3, 5, 10] }, 1);
    const home = legions(first, 'harkonnen')[0].area;
    const facedown = legions(first, 'harkonnen')[0];
    const flipped: Legion = { ...facedown, deploymentTokens: 0, units: { regular: 3, elite: 0, special_elite: 0 } };
    for (const l of [facedown, flipped]) {
      const s = { ...first, legions: first.legions.map((x) => (x === facedown ? l : x)) };
      const to = [...yourMoves(s, l)].find((a) => !legions(s, 'harkonnen').some((x) => x.area === a))!;
      const go = (units: Legion['units']) => moveYours(s, home, to, { units, deploymentTokens: l.deploymentTokens, leaderIndices: [] });
      expect(legions(go(l.units), 'harkonnen').some((x) => x.area === home)).toBe(false);
      // Units left behind on purpose stay.
      if (l === flipped) expect(legions(go({ regular: 2, elite: 0, special_elite: 0 }), 'harkonnen').find((x) => x.area === home)?.units.regular).toBe(1);
    }
  });

  it('lets you retreat from a settlement, which then falls to the bot (p24, p26)', () => {
    let s = beginRound({ ...newMuadGame(5), atreidesObjective: [3, 5, 10] }, 1);
    const you: Legion = { faction: 'harkonnen', area: 'arrakeen', units: { regular: 3, elite: 0, special_elite: 0 }, deploymentTokens: 0, leaders: [] };
    const bot: Legion = { faction: 'atreides', area: 'broken_land', units: { regular: 0, elite: 6, special_elite: 0 }, deploymentTokens: 0, leaders: [] };
    s = { ...s, legions: [...s.legions.filter((x) => x.area !== 'arrakeen'), you, bot] };
    const none = { hits: 0, shields: 0, specials: 0 };
    const fight = (answers: unknown[]) => { const t = new LiveTable(s, answers); return { t, run: () => t.battle('atreides', 'broken_land', 'arrakeen') }; };
    // Round 1 changes nothing, the bot pays its Hit to go on, and only then are you asked.
    const asked = fight([{ bot: none, you: none }]);
    expect(asked.run).toThrow(/yesno/);
    const { t, run } = fight([{ bot: none, you: none }, true]);
    expect(run().won).toBe(true);
    expect(t.s.settlements.find((x) => x.area === 'arrakeen')!.destroyed).toBe(true);
    expect(t.s.tracks.prescience).toEqual(s.tracks.prescience.map((x) => x + 3));
    const fled = legions(t.s, 'harkonnen').find((l) => l.area !== 'arrakeen' && !legions(s, 'harkonnen').some((x) => x.area === l.area))!;
    expect(fled.units.regular).toBe(3);
    expect(legions(t.s, 'atreides').some((l) => l.area === 'arrakeen')).toBe(true);
  });

  it('nor when it advances out of one after a battle', () => {
    let s = beginRound({ ...newMuadGame(4), atreidesObjective: [3, 5, 10] }, 1);
    const l: Legion = { faction: 'harkonnen', area: 'arrakeen', units: { regular: 6, elite: 0, special_elite: 0 }, deploymentTokens: 0, leaders: [] };
    const foe: Legion = { faction: 'atreides', area: 'broken_land', units: { regular: 1, elite: 0, special_elite: 0 }, deploymentTokens: 0, leaders: [] };
    s = { ...s, legions: [...s.legions.filter((x) => x.area !== 'arrakeen'), l, foe] };
    expect(yourTargets(s, 'arrakeen')).toContain('broken_land');
    s = answer(attackYours(s, 'arrakeen', 'broken_land', false), { bot: { hits: 0, shields: 0, specials: 1 }, you: { hits: 6, shields: 0, specials: 0 } });
    while (runJob(s).question) s = answer(s, true);
    const after = legions(finishJob(s), 'harkonnen').map((x) => x.area);
    expect(after).toContain('broken_land');
    expect(after).not.toContain('arrakeen');
  });

  it('tells a move as a move, even when a Leader is replaced on the way', () => {
    const s = newMuadGame(1);
    const l = (area: string, name: string): Legion => ({ faction: 'atreides', area, units: { regular: 2, elite: 0, special_elite: 0 }, deploymentTokens: 0, leaders: [{ kind: 'named', faction: 'atreides', name }] });
    const lines = describeChange({ ...s, legions: [l('imperial_basin', 'Paul Atreides')] }, { ...s, legions: [l('arrakeen', "Paul-Muad'Dib")] }).map((x) => x.text);
    expect(lines).toEqual(["Replace Paul Atreides with Paul-Muad'Dib.", "Move 2 Regulars, Paul-Muad'Dib from Imperial Basin to Arrakeen."]);
  });
});
