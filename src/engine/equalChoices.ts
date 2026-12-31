// What the player may choose for the Harkonnen: the outcomes that meet the criteria equally well
// ("If you can, you choose", solo p37), for an Action die, a card or leader special, and the
// vehicles of the round. The first option is the one `prefer` gives now (see ties.ts).

import type { ActionResult, GameState, Vehicle } from './state';
import { resolveAction, type HarkonnenAction } from './harkonnenActions';
import { applyHarkonnenAction } from './applyAction';
import { resolveCardPlay } from './cardEffects';
import { resolveLeaderSpecial } from './leaderEffects';
import type { EffectResolution, EffectStep } from './effectSteps';
import { roundVehicles } from './vehiclePlacement';
import { airZoneLabel, areaLabel } from './describeArea';
import { actionText } from './cardChoices';
import { alternatives, type EqualOption } from './ties';

export interface Choice {
  prefer: string[];
  label: string;
}
export interface ActionChoice extends Choice {
  action: HarkonnenAction;
}

const list = (parts: string[]) => parts.join(', ');
const vehicleKey = (v: readonly Vehicle[]) => v.map((x) => `${x.type}@${x.location}`).sort().join('|');
const spots = (v: readonly Vehicle[], type: Vehicle['type']) => v.filter((x) => x.type === type).map((x) => (type === 'harvester' ? areaLabel(x.location) : airZoneLabel(x.location)));
const vehicleText = (v: readonly Vehicle[], types: readonly Vehicle['type'][] = ['harvester', 'carryall', 'ornithopter']) =>
  types
    .map((t) => ({ t, at: spots(v, t) }))
    .filter((x) => x.at.length > 0)
    .map((x) => `${x.t}${x.at.length > 1 ? 's' : ''} in ${list(x.at)}`)
    .join('; ');

// --- Action dice ---------------------------------------------------------------------------------

const isHouse = (a: HarkonnenAction) => a.kind === 'house_both' || a.kind === 'house_place_vehicles';
/** An action with the places its vehicles go to, which are only worked out when it is applied. */
const outcome = (s: GameState, action: HarkonnenAction) => ({
  action,
  vehicles: isHouse(action) ? applyHarkonnenAction(s, action).state.vehicles.slice(s.vehicles.length) : [],
});
type Outcome = ReturnType<typeof outcome>;
const outcomeKey = ({ action, vehicles }: Outcome) => JSON.stringify({ ...action, prefer: undefined }) + vehicleKey(vehicles);

/** The parts of an action, so the list can leave out what all its options share. */
function outcomeParts({ action: a, vehicles }: Outcome): string[] {
  switch (a.kind) {
    case 'move':
      return [a, ...(a.also ?? [])]
        .map((m, i) => `${i > 0 ? 'then ' : ''}${areaLabel(m.path[0])} → ${areaLabel(m.path[m.path.length - 1])}${m.ornithopter ? ' (ornithopter)' : ''}`);
    case 'deploy':
      return a.placements.map((p) => `${areaLabel(p.settlement)}${p.leader ? ` with ${p.leader}` : ''}`);
    case 'house_both':
    case 'house_place_vehicles': {
      const up = a.kind === 'house_both' ? a.swaps.map((x) => `${x.count} in ${areaLabel(x.area)}`).join(', ') : '';
      return [up && `upgrade ${up}`, vehicleText(vehicles, ['harvester']), vehicleText(vehicles, ['ornithopter'])];
    }
    case 'house_replace':
      return [`Upgrade ${a.count} in ${areaLabel(a.legion)}`];
    default:
      return [actionText(a) ?? ''];
  }
}

/** Every way to carry out `current` (the action shown for this die face) that the criteria rate the
 *  same. Empty when there is nothing to choose, or the board changed since the action was worked out. */
export function actionChoices(s: GameState, face: ActionResult, current: HarkonnenAction, prefer: string[]): ActionChoice[] {
  const all = alternatives(s, (st) => outcome(st, resolveAction(st, face)), outcomeKey, prefer);
  if (all.length < 2 || outcomeKey(all[0].value) !== outcomeKey(outcome(s, current))) return [];
  const parts = all.map((o) => outcomeParts(o.value));
  const differs = (i: number) => parts.some((p) => p[i] !== parts[0][i]);
  return all.map((o, n) => ({ prefer: o.prefer, action: o.value.action, label: parts[n].filter((x, i) => x && differs(i)).join('; ') || 'Nothing more' }));
}

/** The highest-ranked sietch goes first even while its token is facedown, and the app can't see those
 *  ranks: the sietches of these options that the player has to look at. */
export function unknownRanks(s: GameState, options: readonly Choice[]): string[] {
  const named = options.slice(1).map((o) => o.prefer[0]);
  return s.sietches.filter((x) => !x.destroyed && !x.rank && named.includes(x.area)).map((x) => x.area);
}

// --- Cards and leader specials ---------------------------------------------------------------------

const stepKey = (st: EffectStep) => [st.text, st.groundLocations, st.airLocations].join('|');
const stepText = (st: EffectStep) =>
  [st.text.replace(/ ⚠.*$/, '').replace(/[.:]\s*$/, ''), st.airLocations?.length || /on the board:$/.test(st.text) ? list([...(st.groundLocations ?? []).map(areaLabel), ...(st.airLocations ?? []).map(airZoneLabel)]) : '']
    .filter(Boolean)
    .join(': ');

function stepChoices(all: EqualOption<EffectResolution | null>[]): Choice[] {
  if (all.length < 2) return [];
  // Name only what differs: a card's other steps stay the same.
  const same = (i: number) => all.every((o) => o.value && all[0].value && o.value.steps[i] && all[0].value.steps[i] && stepKey(o.value.steps[i]) === stepKey(all[0].value.steps[i]));
  return all.map((o) => ({ prefer: o.prefer, label: (o.value?.steps ?? []).filter((_, i) => !same(i)).map(stepText).join('; ') || 'Nothing more' }));
}
const resolutionKey = (r: EffectResolution | null) => (r?.steps ?? []).map(stepKey).join('\n');

export const cardChoices = (s: GameState, id: string, prefer: string[]): Choice[] =>
  stepChoices(alternatives(s, (st) => resolveCardPlay(id, st), resolutionKey, prefer));
export const leaderChoices = (s: GameState, name: string, prefer: string[]): Choice[] =>
  stepChoices(alternatives(s, (st) => resolveLeaderSpecial(name, st), resolutionKey, prefer));

// --- The round's vehicles --------------------------------------------------------------------------

export interface VehicleChoice extends Choice {
  vehicles: Vehicle[];
}

/** Other places for this round's vehicles that serve equally well. Empty once the player has moved
 *  a vehicle on the map, so the list never overwrites that. */
export function vehicleChoices(s: GameState, prefer: string[]): VehicleChoice[] {
  const from = (p: string[]) => alternatives({ ...s, vehicles: [] }, roundVehicles, vehicleKey, p);
  const now = vehicleKey(s.vehicles);
  let all = from(prefer);
  if (vehicleKey(all[0].value) !== now) all = from([]); // undone
  if (all.length < 2 || vehicleKey(all[0].value) !== now) return [];
  const differs = (['harvester', 'carryall', 'ornithopter'] as const).filter((t) => all.some((o) => list(spots(o.value, t)) !== list(spots(all[0].value, t))));
  return all.map((o) => ({ prefer: o.prefer, vehicles: o.value, label: vehicleText(o.value, differs) }));
}
