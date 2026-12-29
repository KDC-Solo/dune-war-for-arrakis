// A "sitting": one evening at the table. After a break the player has forgotten the rules, so the
// app welcomes them back and lets each step explain itself once more. Remembers when the app was
// last used and which reminders this sitting has already shown.

export const SITTING_KEY = 'dwfa.sitting.v1';
export const REMINDERS_KEY = 'dwfa.reminders';
/** Longer away than this starts a new sitting: more than a dinner, less than a night. */
export const BREAK_MS = 3 * 60 * 60 * 1000;

export interface Sitting {
  /** When the app was last used (ms), or null if it never was. */
  last: number | null;
  /** Steps whose reminder was already shown. */
  seen: string[];
}

type Store = Pick<Storage, 'getItem' | 'setItem'>;
const store = (): Store | undefined => (typeof localStorage === 'undefined' ? undefined : localStorage);

export function readSitting(from = store()): Sitting {
  try {
    const x = JSON.parse(from?.getItem(SITTING_KEY) ?? 'null') as Partial<Sitting> | null;
    return {
      last: typeof x?.last === 'number' ? x.last : null,
      seen: Array.isArray(x?.seen) ? x.seen.filter((t): t is string => typeof t === 'string') : [],
    };
  } catch {
    return { last: null, seen: [] };
  }
}

export function saveSitting(x: Sitting, to = store()) {
  try {
    to?.setItem(SITTING_KEY, JSON.stringify(x));
  } catch {
    /* private mode: reminders just show again next time */
  }
}

export const isBreak = (last: number | null, now: number): boolean => last !== null && now - last > BREAK_MS;

/** "yesterday", "5 days ago": how long the game has waited. */
export function sinceText(last: number, now: number): string {
  const day = (t: number) => { const d = new Date(t); return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86_400_000; };
  const days = day(now) - day(last);
  if (days <= 0) return 'earlier today';
  if (days === 1) return 'yesterday';
  if (days < 14) return `${days} days ago`;
  if (days < 60) return `${Math.round(days / 7)} weeks ago`;
  return `${Math.round(days / 30)} months ago`;
}

export function remindersOn(from = store()): boolean {
  try {
    return from?.getItem(REMINDERS_KEY) !== 'off';
  } catch {
    return true;
  }
}
export function saveReminders(on: boolean, to = store()) {
  try {
    to?.setItem(REMINDERS_KEY, on ? 'on' : 'off');
  } catch {
    /* private mode: the switch works for this visit */
  }
}
