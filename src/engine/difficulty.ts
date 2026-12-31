// The difficulty setting (Mahdi mode): what each level is, and what differs between them, as shown
// in the app. Hard is the rulebook's Mahdi to the letter. The rules themselves live in
// harkonnenActions.ts (`byBook`) and harkonnenBrain.ts.

import type { HarkonnenLevel } from './state';

export interface LevelInfo {
  id: HarkonnenLevel;
  name: string;
  about: string;
}

export const LEVELS: readonly LevelInfo[] = [
  { id: 'recruit', name: 'Easy', about: 'A careless commander: 1 legion a die, and often not the best action.' },
  { id: 'normal', name: 'Normal', about: "The rulebook's priorities, but slower: 1 legion a die, and never by ornithopter." },
  { id: 'mahdi', name: 'Hard', about: "The official Mahdi solo rules to the letter: 2 legions a die, by ornithopter when that gets them closer." },
];

/** Fan-made opponents that score every option instead of following the rulebook's priority lists. */
export const FAN_MADE: readonly LevelInfo[] = [
  { id: 'bashar', name: 'Bashar', about: 'A steady planner. Sometimes takes the second-best action.' },
  { id: 'baron', name: 'Baron', about: 'Keeps to a plan and guards his settlements.' },
  { id: 'mentat', name: 'Mentat', about: 'Plans furthest ahead and weighs your best reply.' },
];

const ALL = [...LEVELS, ...FAN_MADE];
export const levelInfo = (id: HarkonnenLevel): LevelInfo => ALL.find((l) => l.id === id)!;
export const isLevel = (v: unknown): v is HarkonnenLevel => ALL.some((l) => l.id === v);

/** The comparison table: one row per thing that differs, in the order of LEVELS. */
export const LEVEL_DIFFERENCES: readonly { what: string; levels: readonly [string, string, string] }[] = [
  { what: 'Legions moved by a Strategy or Leadership die', levels: ['1', '1', '2'] },
  { what: 'Moves a legion 2 areas by ornithopter', levels: ['No', 'No', 'Yes, once a turn'] },
  { what: 'Which legions march', levels: ['Any', 'Any', "Only those stronger than the target sietch's defenders"] },
  { what: 'House die', levels: ['Upgrades units or places vehicles', 'Upgrades units, else places vehicles', 'Does both'] },
  { what: 'Attack at equal Combat Power', levels: ['Sometimes', 'Never', 'If its units are better, one by one'] },
  { what: 'Choice of action', levels: ['Often careless', "The rulebook's priorities", "The rulebook's priorities"] },
  { what: 'Options for a die that the priorities rate the same', levels: ['The app picks', 'You choose', 'You choose'] },
];
