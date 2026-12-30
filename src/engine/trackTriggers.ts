// Track milestones — steps on the Supremacy and Prescience tracks that trigger something when a
// marker reaches them (read off the printed board, docs/images/board-full.jpg):
//  - Supremacy (rulebook p10, p33): 1 Thufir Hawat enters play · 4 and 7 the Atreides take
//    1 Bene Gesserit token · 6 Feyd-Rautha enters play (Beast Rabban leaves the game).
//  - Prescience (rulebook p29): step 3 brings in that marker's Desert Leader (Kwisatz Haderach →
//    Paul-Muad'Dib, Sand Dwellers → Reverend Mother Jessica, Jihad → Chani) · the first marker at
//    6 brings in Alia · the first marker at 8 lets the Atreides detonate the Family Atomics.
// `trackTriggers(before, after)` lists the milestones a change crossed going up, so the UI can
// tell the player what to do on the physical board. Harkonnen leader entry itself is automated
// by syncLeaderEntries; these alerts just announce it.

import type { GameState } from './state';
import { PRESCIENCE_MARKERS } from './victory';
import { FEYD, RABBAN, THUFIR, leaderStatus } from './leaderEntry';
import { gainBeneGesserit } from './beneGesserit';

export interface TrackTrigger {
  /** Stable id, e.g. "sup-4" or "pre-3-jihad". */
  id: string;
  track: 'supremacy' | 'prescience';
  step: number;
  title: string;
  text: string;
}

const crossed = (before: number, after: number, step: number) => before < step && after >= step;

const DESERT_LEADER: Record<(typeof PRESCIENCE_MARKERS)[number]['key'], string> = {
  kwisatz: "Paul-Muad'Dib enters play (replaces Paul Atreides).",
  sand_dwellers: 'Reverend Mother Jessica enters play (replaces Lady Jessica).',
  jihad: 'Chani enters play.',
};

const BG = 'Take 1 Bene Gesserit token from the reserve (the app added it to yours). Place it on your dashboard at the start of an Action Resolution phase for an extra die that round.';

export function trackTriggers(before: GameState, after: GameState): TrackTrigger[] {
  const out: TrackTrigger[] = [];
  const s0 = before.tracks.supremacy;
  const s1 = after.tracks.supremacy;
  if (crossed(s0, s1, 1)) {
    const st = leaderStatus(after, THUFIR);
    out.push({
      id: 'sup-1',
      track: 'supremacy',
      step: 1,
      title: 'Supremacy 1 — Thufir Hawat',
      text:
        st === 'removed'
          ? 'Thufir Hawat would enter play, but he is already out of the game.'
          : 'Thufir Hawat enters play — put his card and figure in the Harkonnen pool (the app added him).',
    });
  }
  for (const step of [4, 7]) {
    if (crossed(s0, s1, step))
      out.push({ id: `sup-${step}`, track: 'supremacy', step, title: `Supremacy ${step} — Bene Gesserit token`, text: BG });
  }
  if (crossed(s0, s1, 6)) {
    const wasIn = leaderStatus(before, FEYD) !== 'out';
    out.push({
      id: 'sup-6',
      track: 'supremacy',
      step: 6,
      title: 'Supremacy 6 — Feyd-Rautha',
      text: wasIn
        ? 'Feyd-Rautha would enter play here — he is already in play.'
        : `Feyd-Rautha enters play — put him in the Harkonnen pool and remove ${RABBAN} from the game, card and figure (the app did both).`,
    });
  }

  const p0 = before.tracks.prescience;
  const p1 = after.tracks.prescience;
  PRESCIENCE_MARKERS.forEach((m, i) => {
    if (crossed(p0[i], p1[i], 3))
      out.push({
        id: `pre-3-${m.key}`,
        track: 'prescience',
        step: 3,
        title: `${m.label} 3 — Desert Leader`,
        text: DESERT_LEADER[m.key],
      });
  });
  const max0 = Math.max(...p0);
  const max1 = Math.max(...p1);
  if (crossed(max0, max1, 6))
    out.push({ id: 'pre-6', track: 'prescience', step: 6, title: 'Prescience 6 — Alia', text: 'Alia (pre-born) enters play.' });
  // Already detonated (Our Family Atomics can do it from step 4): no additional effect (p29).
  if (crossed(max0, max1, 8) && !after.atomicsArea)
    out.push({
      id: 'pre-8',
      track: 'prescience',
      step: 8,
      title: 'Prescience 8 — Family Atomics',
      text: 'You may detonate the Family Atomics as a free action during any of your turns: place 1 Atomics token over its Mountain area (it becomes Desert).',
    });
  return out;
}

/** Append newly crossed milestones to the pending alerts (one per id). */
export function withTrackAlerts(before: GameState, after: GameState): GameState {
  const fresh = trackTriggers(before, after);
  if (fresh.length === 0) return after;
  const pending = (after.trackAlerts ?? []).filter((a) => !fresh.some((f) => f.id === a.id));
  // Supremacy 4 and 7: the Atreides take a Bene Gesserit token from the reserve (p33).
  const granted = fresh
    .filter((f) => f.id === 'sup-4' || f.id === 'sup-7')
    .reduce((g) => gainBeneGesserit(g), after);
  return { ...granted, trackAlerts: [...pending, ...fresh] };
}
