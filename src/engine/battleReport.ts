// What a finished battle changes on the table, in the words the battle screen and the log use.

import type { BattleLoss, BattleSession } from './combat';
import { areaLabel } from './describeArea';
import { describeChange, legionChange, legionText } from './muaddib/describe';
import type { GameState, Legion } from './state';
import { unitCount } from './state';

export interface ReportSection {
  title: string;
  lines: string[];
}

const NAME = { harkonnen: 'Harkonnen', atreides: 'Atreides' } as const;
const hitsText = (n: number) => `${n} Hit${n === 1 ? '' : 's'}`;

/** One side's losses, e.g. "Harkonnen, 2 Hits: replace 1 Elite with 1 Regular in Arsunt. …" */
export function lossText(l: BattleLoss): string {
  const lines = legionChange(l.before, l.after, 'none').map((x) => x.text);
  const what = lines.length > 0 ? lines.map((x, i) => (i === 0 ? x[0].toLowerCase() + x.slice(1) : x)).join(' ') : 'no losses.';
  return `${NAME[l.before.faction]}, ${hitsText(l.hits)}${l.why === 'continue' ? ' to keep attacking' : ''}: ${what}`;
}

/** The losses, round by round. */
export function lossSections(session: BattleSession): ReportSection[] {
  const out: ReportSection[] = [];
  for (const l of session.losses ?? []) {
    const title = `Round ${l.round}`;
    const last = out.at(-1);
    if (last?.title === title) last.lines.push(lossText(l));
    else out.push({ title, lines: [lossText(l)] });
  }
  return out;
}

/** What is left to do once the losses are off the board: moves, tokens, markers. `s` = before the battle. */
export function aftermath(s: GameState, session: BattleSession, after: GameState): string[] {
  const swap = (l: Legion): Legion[] => {
    const now = [session.attacker, session.defender].find((x) => x.faction === l.faction && x.area === l.area);
    return now ? (unitCount(now) > 0 ? [now] : []) : [l];
  };
  const lines = describeChange({ ...s, legions: s.legions.flatMap(swap) }, after, 'mahdi').map((l) => l.text);
  if (session.reinforcementsUsed > 0) {
    lines.push(`The Harkonnen used ${session.reinforcementsUsed} card${session.reinforcementsUsed === 1 ? '' : 's'} of the Reinforcements deck: put ${session.reinforcementsUsed === 1 ? 'it' : 'them'} in the discard piles.`);
  }
  if (after.targetSietchId !== s.targetSietchId) {
    lines.push(after.targetSietchId ? `New Target Sietch: ${areaLabel(after.targetSietchId)}.` : 'There is no Target Sietch now.');
  }
  const { area } = session.ctx.defender;
  const arrived = (f: Legion['faction']) => after.legions.some((l) => l.faction === f && l.area === area) && !s.legions.some((l) => l.faction === f && l.area === area);
  if (arrived('harkonnen') && after.wormsigns.some((w) => w.area === area)) lines.push(`Flip the wormsign in ${areaLabel(area)} now.`);
  for (const st of after.testingStations) {
    const here = (g: GameState) => g.legions.some((l) => l.faction === 'atreides' && l.area === st.area);
    if (!st.revealed && here(after) && !here(s)) lines.push(`You reached the testing station in ${areaLabel(st.area)}: flip its token and pick the marker it advances (Atreides sheet).`);
  }
  return lines;
}

/** The whole battle, for the log. */
export function battleReport(s: GameState, session: BattleSession, after: GameState, extra?: string): ReportSection[] {
  const { attacker, defender } = session.ctx;
  const who = (l: Legion) => `${NAME[l.faction]} in ${areaLabel(l.area)}: ${unitCount(l) > 0 ? legionText(l) : 'nobody'}.`;
  const then = [...aftermath(s, session, after), ...(extra ? [extra] : [])];
  const left = after.legions
    .filter((l) => [attacker, defender].some((x) => x.area === l.area) || (l.faction === defender.faction && !s.legions.some((x) => x.faction === l.faction && x.area === l.area)))
    .map(who);
  return [
    { title: 'Before the battle', lines: [who(attacker), who(defender)] },
    ...lossSections(session),
    { title: 'After the battle', lines: then.length > 0 ? then : ['Nothing else changes.'] },
    { title: 'On the board now', lines: left.length > 0 ? left : ['Nobody is left.'] },
  ];
}
