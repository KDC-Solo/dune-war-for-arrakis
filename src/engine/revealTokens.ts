// Revealing deployment tokens at the start of a battle.
//
// Rulebook (Battle Rounds Sequence, p24): "flip any Deployment tokens involved in the battle,
// replacing them with the corresponding Units." A token is facedown until it fights — its hidden
// side shows the units it stands for, which only the player can read off the physical token, so the
// caller supplies the revealed composition.
//
// This closes a correctness gap: combat.ts only ever removes units/leaders as casualties (never
// deployment tokens), so a legion that entered a battle with tokens still on it could never be
// ground down. Tokens must therefore become units before `beginBattle`.
//
// Harkonnen marker tokens return to the solo pool when revealed (p42: "Revealed Deployment tokens
// are shuffled back in the pool"). Atreides tokens are removed from the game (p18), so no pool is
// credited for them.

import type { GameState, Legion, UnitType } from './state';
import { excessNote, trimHarkonnenStack } from './stacking';
import { stackingLimit } from './imperiumBans';

export const HARKONNEN_TOKEN_POOL = 12; // the two sets of Harkonnen Starting Deployment tokens

/**
 * Solo p42: the 12 Harkonnen Starting Deployment tokens form ONE pool — every token not facedown
 * on the board is available. Derive the pool from the board so it can't drift (manual legion
 * edits, saves from before the in-app garrison reveal): pool = 12 − Harkonnen tokens on board.
 * The garrison drop (p41) reads this pool, so keeping it exact is what makes the drop automatic.
 */
export function syncTokenPool(s: GameState): GameState {
  const onBoard = s.legions
    .filter((l) => l.faction === 'harkonnen')
    .reduce((n, l) => n + l.deploymentTokens, 0);
  const pool = Math.max(0, HARKONNEN_TOKEN_POOL - onBoard);
  if (s.harkonnenReserve.deploymentTokens === pool) return s;
  return { ...s, harkonnenReserve: { ...s.harkonnenReserve, deploymentTokens: pool } };
}

/**
 * Reveal a legion's deployment tokens, replacing them with `revealed` units. Returns a new state
 * with that legion's `deploymentTokens` cleared and its units increased; for the Harkonnen, the
 * freed token markers return to the reserve pool (capped at the pool size). A no-op if the legion
 * has no tokens (or isn't found).
 *
 * Harkonnen tokens can also show a Bashar Leader on their hidden side (rulebook p15 token
 * symbols) — pass `bashars` to add that many generic leaders; they come out of the reserve's
 * Bashar figures (no more than the reserve holds).
 */
export function revealDeploymentTokens(
  s: GameState,
  area: string,
  faction: Legion['faction'],
  revealed: Record<UnitType, number>,
  bashars = 0,
): GameState {
  const target = s.legions.find((l) => l.faction === faction && l.area === area);
  if (!target || target.deploymentTokens === 0) return s;

  // A Bashar comes out of the reserve's figures, so never more than are there.
  const basharCount = faction === 'harkonnen' ? Math.min(bashars, s.harkonnenReserve.bashars) : 0;
  const newLeaders = Array.from({ length: basharCount }, () => ({ kind: 'generic' as const, faction }));
  const legions = s.legions.map((l) =>
    l === target
      ? {
          ...l,
          deploymentTokens: 0,
          units: {
            regular: l.units.regular + revealed.regular,
            elite: l.units.elite + revealed.elite,
            special_elite: l.units.special_elite + revealed.special_elite,
          },
          leaders: [...l.leaders, ...newLeaders],
        }
      : l,
  );

  let harkonnenReserve = s.harkonnenReserve;
  if (faction === 'harkonnen') {
    harkonnenReserve = {
      ...harkonnenReserve,
      deploymentTokens: Math.min(
        HARKONNEN_TOKEN_POOL,
        harkonnenReserve.deploymentTokens + target.deploymentTokens,
      ),
      bashars: harkonnenReserve.bashars - newLeaders.length,
      // The figures that replace the tokens come out of the off-board supply.
      units: {
        regular: Math.max(0, harkonnenReserve.units.regular - revealed.regular),
        elite: Math.max(0, harkonnenReserve.units.elite - revealed.elite),
        special_elite: Math.max(0, harkonnenReserve.units.special_elite - revealed.special_elite),
      },
    };
  }

  const revealed1 = { ...s, legions, harkonnenReserve };
  // Solo p42: over the stacking limit after the flip → remove the excess, lowest Combat Power first.
  return faction === 'harkonnen' ? trimHarkonnenStack(revealed1, area).state : revealed1;
}

/** revealDeploymentTokens plus a note naming any units the stacking limit removed ('' if none). */
export function revealDeploymentTokensNoted(
  s: GameState,
  area: string,
  faction: Legion['faction'],
  revealed: Record<UnitType, number>,
  bashars = 0,
): { state: GameState; note: string } {
  const state = revealDeploymentTokens(s, area, faction, revealed, bashars);
  if (faction !== 'harkonnen') return { state, note: '' };
  const before = s.legions.find((l) => l.faction === 'harkonnen' && l.area === area);
  if (!before || before.deploymentTokens === 0) return { state, note: '' };
  const after = state.legions.find((l) => l.faction === 'harkonnen' && l.area === area)!;
  const want = (t: UnitType) => before.units[t] + revealed[t];
  const e = {
    regular: Math.max(0, want('regular') - after.units.regular),
    tokens: 0,
    elite: Math.max(0, want('elite') - after.units.elite),
    special_elite: Math.max(0, want('special_elite') - after.units.special_elite),
  };
  return { state, note: excessNote(e, stackingLimit(s.spice.activeBans)) };
}

/** Figures one settlement's two Starting Deployment tokens show once flipped faceup. */
export interface GarrisonReveal {
  regular: number;
  elite: number;
  special_elite: number;
  bashars: number;
}

export const emptyGarrisonReveal = (): GarrisonReveal => ({ regular: 0, elite: 0, special_elite: 0, bashars: 0 });

/** Whether a reveal names at least one figure. */
export const garrisonRevealed = (r: GarrisonReveal | undefined): boolean =>
  !!r && r.regular + r.elite + r.special_elite + r.bashars > 0;

/**
 * Setup step 6 (rulebook p14): the Harkonnen Starting Deployment tokens in each Settlement are
 * flipped faceup and replaced with the corresponding figures. Applies each entered reveal to that
 * settlement's legion; settlements left blank keep their facedown tokens.
 */
export function revealStartingGarrisons(
  s: GameState,
  reveals: Record<string, GarrisonReveal>,
): GameState {
  let next = s;
  for (const [area, r] of Object.entries(reveals)) {
    if (!garrisonRevealed(r)) continue;
    next = revealDeploymentTokens(
      next,
      area,
      'harkonnen',
      { regular: r.regular, elite: r.elite, special_elite: r.special_elite },
      r.bashars,
    );
  }
  return next;
}

/** Harkonnen settlement areas whose legion still holds facedown tokens. */
export function unrevealedGarrisons(s: GameState): string[] {
  return s.settlements
    .filter((st) => !st.destroyed)
    .map((st) => s.legions.find((l) => l.faction === 'harkonnen' && l.area === st.area))
    .filter((l): l is Legion => !!l && l.deploymentTokens > 0)
    .map((l) => l.area);
}
