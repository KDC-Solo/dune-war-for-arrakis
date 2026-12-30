// What to do with the physical pieces, worked out by comparing the board before and after a change.
// Every card and rule goes through this, so nothing the bot does can go unannounced.

import { AREAS } from '../board';
import { areaLabel, airZoneLabel } from '../describeArea';
import { PRESCIENCE_MARKERS } from '../victory';
import { FACE_NAME, rollCount, ATREIDES_FACES } from '../atreidesDice';
import { unitCount, type Faction, type GameState, type Legion } from '../state';

export interface Line { text: string; areas: string[] }
/** Who the lines talk to: you play the Harkonnen (Muad'Dib), the Atreides (Mahdi), or say it neutrally. */
export type Voice = 'muad' | 'mahdi' | 'none';
type Bag = Record<string, number>;

const ORDER = ['regular', 'elite', 'special_elite', 'token', 'generic'];
const word = (f: Faction, k: string, n: number) => {
  const s = n === 1 ? '' : 's';
  if (k === 'regular') return `${n} Regular${s}`;
  if (k === 'elite') return `${n} Elite${s}`;
  if (k === 'special_elite') return `${n} ${f === 'harkonnen' ? 'Sardaukar' : 'Fedaykin'}`;
  if (k === 'token') return `${n} facedown token${s}`;
  if (k === 'generic') return `${n} ${f === 'harkonnen' ? 'Bashar' : 'Naib'}${s}`;
  return k; // a Named Leader
};
const listOf = (f: Faction, b: Bag) =>
  Object.keys(b).sort((x, y) => (ORDER.indexOf(x) + 99) % 99 - ((ORDER.indexOf(y) + 99) % 99)).map((k) => word(f, k, b[k])).join(', ');
const bagOf = (l: Legion | undefined): Bag => {
  const b: Bag = {};
  if (!l) return b;
  for (const k of ['regular', 'elite', 'special_elite'] as const) if (l.units[k] > 0) b[k] = l.units[k];
  if (l.deploymentTokens > 0) b.token = l.deploymentTokens;
  for (const x of l.leaders) { const k = x.kind === 'generic' ? 'generic' : (x.name ?? '?'); b[k] = (b[k] ?? 0) + 1; }
  return b;
};
export const legionText = (l: Legion) => listOf(l.faction, bagOf(l)) || 'nobody';

const minus = (a: Bag, b: Bag): Bag => {
  const out: Bag = {};
  for (const k of Object.keys(a)) if (a[k] > (b[k] ?? 0)) out[k] = a[k] - (b[k] ?? 0);
  return out;
};
const same = (a: Bag, b: Bag) => Object.keys(minus(a, b)).length === 0 && Object.keys(minus(b, a)).length === 0;
const some = (b: Bag) => Object.keys(b).length > 0;
const REPLACED: Record<string, string> = { 'Paul Atreides': "Paul-Muad'Dib", 'Lady Jessica': 'Reverend Mother Jessica' };

function legionLines(f: Faction, a: GameState, b: GameState, voice: Voice): Line[] {
  const areas = [...new Set([...a.legions, ...b.legions].filter((l) => l.faction === f).map((l) => l.area))];
  const at = (s: GameState, area: string) => bagOf(s.legions.find((l) => l.faction === f && l.area === area));
  const out: Line[] = [];
  // Leaders replaced by their better selves in this change: compare the board as if they already were.
  const onBoard = (s2: GameState, name: string) => areas.find((x) => at(s2, x)[name]);
  const swaps = Object.entries(REPLACED).filter(([from, to]) => onBoard(a, from) && !onBoard(b, from) && onBoard(b, to));
  const old = (area: string): Bag => Object.fromEntries(Object.entries(at(a, area)).map(([k, n]) => [swaps.find(([from]) => from === k)?.[1] ?? k, n]));
  const diff = areas.map((area) => ({ area, lost: minus(old(area), at(b, area)), got: minus(at(b, area), old(area)) })).filter((d) => some(d.lost) || some(d.got));
  for (const [from, to] of swaps) out.push({ text: `Replace ${from} with ${to}.`, areas: [onBoard(a, from)!] });
  // Units swapped where they stand.
  for (const d of diff) {
    for (const [from, to] of [['elite', 'regular'], ['special_elite', 'regular'], ['elite', 'special_elite'], ['regular', 'elite']]) {
      const n = Math.min(d.lost[from] ?? 0, d.got[to] ?? 0);
      if (n === 0) continue;
      out.push({ text: `Replace ${word(f, from, n)} with ${word(f, to, n)} in ${areaLabel(d.area)}.`, areas: [d.area] });
      for (const [bag, k] of [[d.lost, from], [d.got, to]] as const) { bag[k] -= n; if (bag[k] === 0) delete bag[k]; }
    }
  }
  const whose = voice === 'muad' && f === 'harkonnen' ? 'your ' : '';
  for (const from of diff) {
    if (!some(from.lost)) continue;
    const to = diff.find((d) => d !== from && some(d.got) && same(d.got, from.lost));
    if (to) {
      out.push({ text: `Move ${whose}${listOf(f, from.lost)} from ${areaLabel(from.area)} to ${areaLabel(to.area)}.`, areas: [from.area, to.area] });
      from.lost = {}; to.got = {};
    }
  }
  for (const d of diff) {
    if (some(d.lost)) out.push({ text: `Remove ${whose}${listOf(f, d.lost)} from ${areaLabel(d.area)}.`, areas: [d.area] });
    if (some(d.got)) out.push({ text: `Place ${whose}${listOf(f, d.got)} in ${areaLabel(d.area)}.`, areas: [d.area] });
  }
  // Playing the Mahdi, both sides are moved by the same person: say whose pieces these are.
  if (voice !== 'mahdi') return out;
  return out.map((l) => ({ ...l, text: `${f === 'harkonnen' ? 'Harkonnen' : 'You'}: ${l.text[0].toLowerCase()}${l.text.slice(1)}` }));
}

/** The list of places that lost and gained one of something. */
function tokens(a: readonly string[], b: readonly string[]) {
  const left = [...b];
  const gone = a.filter((x) => { const i = left.indexOf(x); if (i < 0) return true; left.splice(i, 1); return false; });
  return { gone, come: left };
}

export function describeChange(a: GameState, b: GameState, voice: Voice = 'muad'): Line[] {
  const out: Line[] = [];
  const muad = voice === 'muad';
  const yours = muad ? 'your' : 'the';
  const add = (text: string, areas: string[] = []) => out.push({ text, areas });

  for (const f of ATREIDES_FACES) {
    const n = rollCount(a.atreidesRoll, f) - rollCount(b.atreidesRoll, f);
    if (a.atreidesRoll && b.atreidesRoll && n > 0) add(`Spend ${n === 1 ? 'a' : n} bot ${FACE_NAME[f]} ${n === 1 ? 'die' : 'dice'}${a.atreidesBgSlotted ? ' (or its Bene Gesserit token showing that result)' : ''}.`);
  }
  // Kitab al-Ibar picks a whole Sietch up; its legion is moved by the legion lines.
  a.sietches.forEach((x, i) => {
    const y = b.sietches[i];
    if (!y) return;
    if (x.area !== y.area) add(`Move the sietch token from ${areaLabel(x.area)} to ${areaLabel(y.area)}.`, [x.area, y.area]);
    if (!x.revealed && y.revealed && !y.destroyed) add(`Leave the sietch in ${areaLabel(y.area)} faceup (rank ${y.rank}).`, [y.area]);
    if (!x.destroyed && y.destroyed) add(`Remove the destroyed sietch from ${areaLabel(y.area)}.`, [y.area]);
  });
  out.push(...legionLines('atreides', a, b, voice), ...legionLines('harkonnen', a, b, voice));

  const w = tokens(a.wormsigns.map((x) => x.area), b.wormsigns.map((x) => x.area));
  for (const x of w.come) add(`Place a facedown wormsign in ${areaLabel(x)}.`, [x]);
  for (const x of w.gone) add(`Return the wormsign in ${areaLabel(x)} to the pool.`, [x]);
  for (const wild of [true, false]) {
    const who = wild ? 'the Wild Maker' : 'a sandworm';
    const s = tokens(a.sandworms.filter((x) => !!x.wild === wild).map((x) => x.area), b.sandworms.filter((x) => !!x.wild === wild).map((x) => x.area));
    if (s.gone.length === 1 && s.come.length === 1) add(`Move ${who} from ${areaLabel(s.gone[0])} to ${areaLabel(s.come[0])}.`, [s.gone[0], s.come[0]]);
    else {
      for (const x of s.gone) add(`Remove ${who} from ${areaLabel(x)}.`, [x]);
      for (const x of s.come) add(`Place ${who} in ${areaLabel(x)}.`, [x]);
    }
  }
  const v = tokens(a.vehicles.map((x) => `${x.type}|${x.location}`), b.vehicles.map((x) => `${x.type}|${x.location}`));
  const vehicle = (x: string) => { const [t, at] = x.split('|'); return { name: t[0].toUpperCase() + t.slice(1), where: AREAS[at] ? areaLabel(at) : airZoneLabel(at), at }; };
  for (const x of v.gone) { const k = vehicle(x); add(`Remove ${yours} ${k.name} from ${k.where}.`, AREAS[k.at] ? [k.at] : []); }
  for (const x of v.come) { const k = vehicle(x); add(`Return ${yours} ${k.name} to ${k.where}.`, AREAS[k.at] ? [k.at] : []); }

  for (const x of b.settlements) if (x.destroyed && !a.settlements.find((y) => y.area === x.area)?.destroyed) add(`Remove the destroyed settlement from ${areaLabel(x.area)}.`, [x.area]);
  for (const x of b.testingStations) if (x.revealed && !a.testingStations.find((y) => y.area === x.area)?.revealed) add(`Remove the Station token from ${areaLabel(x.area)}.`, [x.area]);
  if (b.atomicsArea && b.atomicsArea !== a.atomicsArea) add(`The Family Atomics go off: cover ${areaLabel(b.atomicsArea)} with its Atomics token. It is a Desert area now.`, [b.atomicsArea]);

  PRESCIENCE_MARKERS.forEach((m, i) => { const [x, y] = [a.tracks.prescience[i], b.tracks.prescience[i]]; if (x !== y) add(`${m.label} (${m.color}) marker: ${x} → ${y}.`); });
  if (a.tracks.supremacy !== b.tracks.supremacy) add(`${muad ? 'Your ' : ''}Supremacy: ${a.tracks.supremacy} → ${b.tracks.supremacy}.`);
  const NAMES = { choam: 'CHOAM', spacing_guild: 'Spacing Guild', landsraad: 'Landsraad' } as const;
  for (const k of ['choam', 'spacing_guild', 'landsraad'] as const) {
    const [x, y] = [a.spice.markers[k], b.spice.markers[k]];
    if (x !== y) add(`${NAMES[k]} marker: ${Math.abs(y - x)} step ${y > x ? 'down' : 'up'}.`);
  }
  const tank = (s: GameState, f: Faction) => (f === 'atreides' ? s.atreidesTank : s.harkonnenReserve.regenerationTank) ?? [];
  for (const f of ['atreides', 'harkonnen'] as const) {
    const was = tank(a, f).filter((x): x is string => !!x);
    for (const n of tank(b, f)) if (n && !was.includes(n) && !was.some((x) => REPLACED[x] === n)) add(`${n} goes to the leftmost slot of ${f === 'atreides' ? (muad ? "the bot's" : 'your') : muad ? 'your' : 'the Harkonnen'} Regeneration Tank.`);
  }
  return out;
}

/**
 * One legion's casualties, told the way the rules take them (p26): an Elite is replaced by a Regular
 * first, even if that Regular falls to another Hit. `freeRegulars`: figures left to swap in.
 */
export const legionChange = (before: Legion, after: Legion, voice: Voice = 'muad', freeRegulars = Infinity): Line[] => {
  const f = before.faction;
  const whose = voice === 'muad' && f === 'harkonnen' ? 'your ' : '';
  const where = areaLabel(before.area);
  const line = (text: string): Line => ({ text, areas: [before.area] });
  if (same(bagOf(before), bagOf(after))) return [];
  if (unitCount(after) === 0) return [line(`Remove the whole legion from ${where}: ${whose}${legionText(before)}.`)];
  const out: Line[] = [];
  const gone: Bag = minus(bagOf(before), bagOf(after));
  let free = Math.max(freeRegulars, after.units.regular - before.units.regular);
  let regulars = before.units.regular;
  for (const k of ['elite', 'special_elite'] as const) {
    const n = Math.min(gone[k] ?? 0, free);
    if (n === 0) continue;
    out.push(line(`Replace ${word(f, k, n)} with ${word(f, 'regular', n)} in ${where}.`));
    free -= n;
    regulars += n;
    gone[k] -= n;
  }
  gone.regular = regulars - after.units.regular;
  const left = Object.fromEntries(Object.entries(gone).filter(([, n]) => n > 0));
  if (some(left)) out.push(line(`Remove ${whose}${listOf(f, left)} from ${where}.`));
  return out;
};
