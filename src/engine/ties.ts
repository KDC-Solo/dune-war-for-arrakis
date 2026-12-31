// "If you can, you choose" (solo p37): "When presented with multiple options to meet the criteria
// for the actions of the Harkonnens, you are free to choose any option that gives you the greatest
// advantage in defeating the hated invaders!"
//
// The engine follows the criteria and only settles what they leave equal here. `state.prefer` holds
// what the player chose among equals (areas, air zones, leaders; first wins). `alternatives` lists
// the outcomes the criteria allow by trying each of the things that tied.

import type { GameState } from './state';

/** Things that tied while `alternatives` runs a decision. */
let tied: Set<string> | null = null;
const rankIn = (s: GameState, id: string) => {
  const i = s.prefer?.indexOf(id) ?? -1;
  return i < 0 ? Number.MAX_SAFE_INTEGER : i;
};

export const isPreferred = (s: GameState, id: string) => !!s.prefer?.includes(id);
/** The criteria can't tell this apart from the others: the player may name it. */
export const noteTie = (...ids: string[]) => ids.forEach((id) => tied?.add(id));

/** Last comparison of a sort: the player's choice first, then by name so the result is stable. */
export function tie(s: GameState, a: string, b: string): number {
  if (a === b) return 0;
  noteTie(a, b);
  return rankIn(s, a) - rankIn(s, b) || a.localeCompare(b);
}

/** `n` of these equal things: all of them when they fit, else the player's choice first. In name order. */
export function pickEqual(s: GameState, ids: readonly string[], n: number, idOf: (id: string) => string = (id) => id): string[] {
  if (n <= 0) return [];
  if (ids.length <= n) return [...ids].sort();
  return [...ids].sort((a, b) => tie(s, idOf(a), idOf(b))).slice(0, n).sort();
}

/** What ties when `run` decides on `s`. */
export function tiesIn<T>(s: GameState, run: (s: GameState) => T): { value: T; ids: string[] } {
  const outer = tied;
  tied = new Set();
  try {
    const value = run(s);
    return { value, ids: [...tied] };
  } finally {
    tied = outer;
  }
}

export interface EqualOption<T> {
  /** Set as `state.prefer` to get this outcome. */
  prefer: string[];
  value: T;
}

/**
 * The outcome `prefer` gives, then every other one a single further choice leads to: all of them meet
 * the criteria equally well. `key` tells outcomes apart. Choosing again from there reaches the rest,
 * so three free picks out of ten don't make a list of 120.
 */
export function alternatives<T>(s: GameState, run: (s: GameState) => T, key: (t: T) => string, prefer: string[] = []): EqualOption<T>[] {
  const now = tiesIn({ ...s, prefer }, run);
  const out: EqualOption<T>[] = [{ prefer, value: now.value }];
  const seen = new Set([key(now.value)]);
  const next = now.ids.map((id) => [id, ...prefer.filter((x) => x !== id)]);
  // The app's own pick stays in the list, to go back to.
  for (const p of prefer.length > 0 ? [...next, []] : next) {
    const value = run({ ...s, prefer: p });
    if (seen.has(key(value))) continue;
    seen.add(key(value));
    out.push({ prefer: p, value });
  }
  return out;
}
