// Harkonnen figure-budget reconciliation.
//
// The game has a fixed number of each Harkonnen unit figure, split between the board and the
// off-board reserve. The raw legion editor lets you set a legion's unit counts freely (to match
// the physical board) without touching the reserve, so board + reserve can drift past what the game
// actually contains. This tallies both sides so the UI can flag a total that exceeds the component
// count. Deployment tokens are a separate pool (their unit composition is hidden until revealed) and
// are intentionally not counted here.

import type { GameState, UnitType } from './state';

/** Total Harkonnen unit figures in the game (component list, rulebook p4: 24 Regular, 12 Elite, 8 Sardaukar). */
export const HARKONNEN_UNIT_TOTALS: Record<UnitType, number> = { regular: 24, elite: 12, special_elite: 8 };
/** Bashar Leader figures in the game (rulebook p4: x6). */
export const HARKONNEN_BASHARS = 6;

const UNIT_TYPES: readonly UnitType[] = ['regular', 'elite', 'special_elite'];

export interface FigureTally {
  /** Unit figures on Harkonnen legions. */
  board: Record<UnitType, number>;
  /** Unit figures in the off-board reserve. */
  reserve: Record<UnitType, number>;
  /** board + reserve. */
  total: Record<UnitType, number>;
  /** The component limit per type. */
  max: Record<UnitType, number>;
  /** Types whose total exceeds the game's figure count (impossible — a data-entry drift). */
  over: UnitType[];
}

/** Tally Harkonnen unit figures across the board and reserve, and note any type that's over budget. */
export function harkonnenFigureTally(s: GameState): FigureTally {
  const board: Record<UnitType, number> = { regular: 0, elite: 0, special_elite: 0 };
  for (const l of s.legions) {
    if (l.faction !== 'harkonnen') continue;
    board.regular += l.units.regular;
    board.elite += l.units.elite;
    board.special_elite += l.units.special_elite;
  }
  const reserve = s.harkonnenReserve.units;
  const total: Record<UnitType, number> = {
    regular: board.regular + reserve.regular,
    elite: board.elite + reserve.elite,
    special_elite: board.special_elite + reserve.special_elite,
  };
  const over = UNIT_TYPES.filter((t) => total[t] > HARKONNEN_UNIT_TOTALS[t]);
  return { board, reserve, total, max: HARKONNEN_UNIT_TOTALS, over };
}

/** Total Atreides unit figures in the game (regular/elite/Fedaykin component counts). */
export const ATREIDES_UNIT_TOTALS: Record<UnitType, number> = { regular: 16, elite: 8, special_elite: 6 };

/**
 * Tally Atreides unit figures on the board. The player's off-board pool is physical (the app
 * doesn't model an Atreides reserve), so drift here means MORE figures on the board than the
 * box contains — always a data-entry error.
 */
export function atreidesFigureTally(s: GameState): { board: Record<UnitType, number>; max: Record<UnitType, number>; over: UnitType[] } {
  const board: Record<UnitType, number> = { regular: 0, elite: 0, special_elite: 0 };
  for (const l of s.legions) {
    if (l.faction !== 'atreides') continue;
    board.regular += l.units.regular;
    board.elite += l.units.elite;
    board.special_elite += l.units.special_elite;
  }
  const over = UNIT_TYPES.filter((t) => board[t] > ATREIDES_UNIT_TOTALS[t]);
  return { board, max: ATREIDES_UNIT_TOTALS, over };
}

/**
 * Older saves started the Harkonnen with too few figures (16/8/8 units, 2 Bashars). Every
 * Harkonnen unit or Bashar is either on the board or in the reserve (casualties go back to it), so
 * top the reserve up to the box count minus what is on the board. Never lowers a count.
 */
export function fillHarkonnenPool(s: GameState): GameState {
  const { board } = harkonnenFigureTally(s);
  const r = s.harkonnenReserve;
  const units = { ...r.units };
  for (const t of UNIT_TYPES) units[t] = Math.max(units[t], HARKONNEN_UNIT_TOTALS[t] - board[t]);
  const basharsOnBoard = s.legions
    .filter((l) => l.faction === 'harkonnen')
    .reduce((n, l) => n + l.leaders.filter((ld) => ld.kind === 'generic').length, 0);
  const bashars = Math.max(r.bashars, HARKONNEN_BASHARS - basharsOnBoard);
  if (bashars === r.bashars && UNIT_TYPES.every((t) => units[t] === r.units[t])) return s;
  return { ...s, harkonnenReserve: { ...r, units, bashars } };
}
