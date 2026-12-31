// v2 game store: one hook owning GameState + the apply/undo/chronicle machinery every surface
// shares. Mirrors v1's commit semantics (snapshot → apply → log → toast → cue) so behavior and
// saves stay identical; only the presentation is new.

import { useEffect, useRef, useState } from 'react';
import type { GameState } from '../engine/state';
import type { ReportSection } from '../engine/battleReport';
import { newGameState } from '../engine/newGame';
import { loadState, saveState } from '../ui/persistence';
import { syncTokenPool } from '../engine/revealTokens';
import { syncLeaderEntries } from '../engine/leaderEntry';
import { withTrackAlerts } from '../engine/trackTriggers';
import { syncTankReplacements } from '../engine/regenTank';

/** Rule invariants re-derived after every change (token pool p42, leader entries p32). */
const normalize = (g: GameState) => syncTankReplacements(syncLeaderEntries(syncTokenPool(settled(g))));
/** What the player chose between equal options only matters while that action is decided (ties.ts). */
const settled = ({ prefer: _chosen, ...g }: GameState): GameState => g;
import { sampleState } from '../ui/sampleState';
import { play } from '../ui/sound';

export interface LogEntry {
  id: number;
  round: number;
  time: number;
  headline: string;
  text: string;
  note?: string;
  /** What changed on the table, opened by tapping the line (battles). */
  details?: ReportSection[];
}

export interface ApplyLog {
  headline: string;
  text?: string;
  note?: string;
  details?: ReportSection[];
  /** Skip the toast/cue (e.g. silent edits). */
  quiet?: boolean;
  /** Bookkeeping that follows an action at once (turn hand-off, tank step): Undo takes it back
   *  together with the step before it, so one tap undoes the action the player sees. */
  glue?: boolean;
}

interface PastStep {
  state: GameState;
  glued: boolean;
}

const UNDO_LIMIT = 30;
/** The chronicle outlives the undo history: a whole game's worth of entries. */
const LOG_LIMIT = 500;
export const LOG_KEY = 'dwfa.log.v1';

function isEntry(e: unknown): e is LogEntry {
  if (!e || typeof e !== 'object') return false;
  const o = e as Record<string, unknown>;
  return typeof o.id === 'number' && typeof o.round === 'number' && typeof o.time === 'number' && typeof o.headline === 'string' && typeof o.text === 'string';
}

const isSection = (x: unknown): x is ReportSection => {
  const o = x as { title?: unknown; lines?: unknown } | null;
  return !!o && typeof o === 'object' && typeof o.title === 'string' && Array.isArray(o.lines) && o.lines.every((l) => typeof l === 'string');
};
/** Usable entries of a saved or imported log; details that can't be read are left out. */
const readEntries = (list: readonly unknown[]): LogEntry[] =>
  list.filter(isEntry).slice(-LOG_LIMIT).map((e) => {
    if (e.details === undefined || (Array.isArray(e.details) && e.details.every(isSection))) return e;
    const { details: _bad, ...rest } = e;
    return rest;
  });

/** The saved chronicle (kept across reloads with the saved game); [] if missing or unreadable. */
export function loadLog(storage: Storage | undefined = typeof localStorage === 'undefined' ? undefined : localStorage): LogEntry[] {
  try {
    const raw = storage?.getItem(LOG_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? readEntries(parsed) : [];
  } catch {
    return [];
  }
}

function saveLog(log: LogEntry[]) {
  try {
    localStorage.setItem(LOG_KEY, JSON.stringify(log));
  } catch {
    /* private mode / quota: the log just won't survive a reload */
  }
}

/** Track milestones a change crossed. A Muad'Dib job (muaddib/live.ts) has already dealt with its own. */
const milestones = (a: GameState, b: GameState) => (a.muad?.job && a.muad.job !== b.muad?.job ? b : withTrackAlerts(a, b));

export function useGame() {
  const [s, setS] = useState<GameState>(() => normalize(loadState() ?? sampleState()));
  const [past, setPast] = useState<PastStep[]>([]);
  const [log, setLog] = useState<LogEntry[]>(loadLog);
  const [toast, setToast] = useState<string | null>(null);
  const nextId = useRef(log.reduce((m, e) => Math.max(m, e.id), 0) + 1);
  // Label of the edit burst currently being coalesced (null = last action was a commit/undo/load).
  const editBurst = useRef<string | null>(null);

  useEffect(() => saveState(s), [s]);
  useEffect(() => saveLog(log), [log]);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2600);
    return () => clearTimeout(t);
  }, [toast]);

  /** Apply a change with undo + chronicle + toast + cue. */
  const commit = (next: GameState, l: ApplyLog) => {
    editBurst.current = null;
    setPast((p) => [...p.slice(-(UNDO_LIMIT - 1)), { state: s, glued: !!l.glue }]);
    setLog((h) => [
      ...h.slice(-(LOG_LIMIT - 1)),
      {
        id: nextId.current++,
        round: s.round,
        time: Date.now(),
        headline: l.headline,
        text: l.text ?? '',
        note: l.note,
        ...(l.details ? { details: l.details } : {}),
      },
    ]);
    setS(milestones(s, normalize(next)));
    if (!l.quiet) {
      setToast(`${l.headline}`);
      play('apply');
    }
  };

  /**
   * Quiet state edit (steppers, typed fields). No toast/cue, but each burst of same-label edits
   * checkpoints ONE undo step + chronicle line, so Undo never silently swallows tracker changes.
   */
  const edit = (next: GameState, label = 'Manual adjustment') => {
    if (editBurst.current !== label) {
      editBurst.current = label;
      setPast((p) => [...p.slice(-(UNDO_LIMIT - 1)), { state: s, glued: false }]);
      setLog((h) => [
        ...h.slice(-(LOG_LIMIT - 1)),
        { id: nextId.current++, round: s.round, time: Date.now(), headline: label, text: '' },
      ]);
    }
    setS(milestones(s, normalize(next)));
  };

  const undo = () => {
    // After a reload the log outlives the undo history: nothing to undo, nothing to unlog.
    if (past.length === 0) return;
    editBurst.current = null;
    // Pop glued bookkeeping steps along with the step they follow (one entry per step in the log).
    let n = 1;
    while (past[past.length - n].glued && n < past.length) n++;
    setS(past[past.length - n].state);
    setPast(past.slice(0, -n));
    setLog((h) => h.slice(0, -n));
    setToast('Undone');
  };

  /** Load/import/new game: fresh undo history; an imported file may bring its log along. */
  const loadGame = (next: GameState, withLog: readonly unknown[] = []) => {
    editBurst.current = null;
    setPast([]);
    const entries = readEntries(withLog);
    nextId.current = entries.reduce((m, e) => Math.max(m, e.id), 0) + 1;
    setLog(entries);
    setS(normalize(next));
  };
  const startNew = () => {
    loadGame(newGameState());
    setToast('New game');
  };

  /** Acknowledge a track-milestone alert (no undo step — it only clears the notice). */
  const dismissAlert = (id: string) =>
    setS((g) => ({ ...g, trackAlerts: (g.trackAlerts ?? []).filter((a) => a.id !== id) }));

  return { s, commit, dismissAlert, edit, undo, canUndo: past.length > 0, log, toast, setToast, loadGame, startNew };
}

export type Game = ReturnType<typeof useGame>;
