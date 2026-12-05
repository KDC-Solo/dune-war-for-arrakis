// Where each kind of piece sits inside an area on the board map. Pieces used to sit at fixed
// offsets from the area's anchor, which pushed harvesters and worms over the border of narrow areas.
// Each slot now starts at its preferred offset and, if that would cross the area's outline (or
// overlap the name label or an earlier slot), moves to the nearest spot that fits. Computed lazily
// per area at the overview piece scale; offsets are in "piece units" (multiply by ps), so they
// shrink with the pieces as you zoom in and stay inside the outline.

import { AREAS } from '../engine/board';
import { AREA_POSITIONS } from '../engine/boardPositions';
import { AREA_SHAPES } from '../engine/boardShapes';

export type Slot = 'top' | 'legion' | 'harvester' | 'worm';

/** Preferred offset (piece units) and footprint radius of each slot, in placement order. */
const SLOTS: readonly { slot: Slot; at: [number, number]; r: number }[] = [
  { slot: 'top', at: [0, -12], r: 7.5 }, // sietch / settlement / testing station
  { slot: 'legion', at: [0, 13], r: 9 }, // one or two troopers (±7) with their counts
  { slot: 'worm', at: [19, 12], r: 5.5 },
  { slot: 'harvester', at: [-19, 12], r: 7.5 },
];

/** The overview piece scale (BoardMap's ps at zoom 1) the layout is fitted at. */
export const LAYOUT_PS = 1.45;
const STEP = 1; // candidate grid step, piece units
const REACH = 34; // how far from the anchor a slot may move, piece units

type Pt = [number, number];

function inside(p: Pt, poly: Pt[]): boolean {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if (yi > p[1] !== yj > p[1] && p[0] < ((xj - xi) * (p[1] - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
}

/** Signed distance to the outline: positive inside, negative outside. */
function clearance(p: Pt, poly: Pt[]): number {
  let m = Infinity;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length];
    const dx = b[0] - a[0], dy = b[1] - a[1];
    const L = dx * dx + dy * dy || 1;
    const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L));
    m = Math.min(m, Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy));
  }
  return inside(p, poly) ? m : -m;
}

/** Distance from p to an axis-aligned box (0 inside). */
function boxDist(p: Pt, [x0, y0, x1, y1]: [number, number, number, number]): number {
  const dx = Math.max(x0 - p[0], 0, p[0] - x1);
  const dy = Math.max(y0 - p[1], 0, p[1] - y1);
  return Math.hypot(dx, dy);
}

interface AreaGeo {
  cand: { p: Pt; c: number }[];
  label: [number, number, number, number] | null;
}
const geoCache = new Map<string, AreaGeo | null>();

/** Candidate spots inside the outline (with their clearance), in piece units around the anchor. */
function areaGeo(id: string, w: number, h: number): AreaGeo | null {
  const k = `${id}|${w}|${h}`;
  if (geoCache.has(k)) return geoCache.get(k)!;
  const shape = AREA_SHAPES[id];
  const anchor = AREA_POSITIONS[id];
  let geo: AreaGeo | null = null;
  if (shape && anchor) {
    const ps = LAYOUT_PS;
    const poly: Pt[] = shape.map(([x, y]) => [((x - anchor[0]) * w) / ps, ((y - anchor[1]) * h) / ps]);
    // The name label (named areas only): centred just below the anchor, ~6.2 units tall.
    const name = AREAS[id]?.name;
    const half = name ? (name.length * 6.2 * 0.62 + name.length * 0.4) / 2 : 0;
    const cand: { p: Pt; c: number }[] = [];
    for (let y = -REACH; y <= REACH; y += STEP)
      for (let x = -REACH; x <= REACH; x += STEP) {
        const p: Pt = [x, y];
        const c = clearance(p, poly);
        if (c > 0) cand.push({ p, c });
      }
    geo = { cand, label: name ? [-half, -3.4, half, 3.4] : null };
  }
  geoCache.set(k, geo);
  return geo;
}

/**
 * Lay out one area. `w`/`h` are the board's render size; the outline is in normalized 0..1 coords.
 * Only the slots in `used` take up room (all of them by default). Returns each slot's offset from
 * the anchor in piece units.
 */
export function layoutArea(id: string, w: number, h: number, used: ReadonlySet<Slot> = new Set(SLOTS.map((s) => s.slot))): Record<Slot, Pt> {
  const out = Object.fromEntries(SLOTS.map((s) => [s.slot, s.at])) as Record<Slot, Pt>;
  const geo = areaGeo(id, w, h);
  if (!geo) return out;
  const { cand, label } = geo;
  const placed: { p: Pt; r: number }[] = [];
  for (const { slot, at, r } of SLOTS) {
    if (!used.has(slot)) continue;
    // How badly a spot breaks the rules (0 = fits): outline, label and earlier slots.
    const slack = (p: Pt, c: number) =>
      Math.min(
        c - r,
        label ? boxDist(p, label) - r : Infinity,
        ...placed.map((q) => Math.hypot(p[0] - q.p[0], p[1] - q.p[1]) - r - q.r),
      );
    let best: Pt = at;
    let bestFit = -Infinity;
    let bestNear = -Infinity;
    for (const { p, c } of cand) {
      const fit = Math.min(0, slack(p, c));
      const near = -Math.hypot(p[0] - at[0], p[1] - at[1]); // fit first, then closeness
      if (fit > bestFit || (fit === bestFit && near > bestNear)) {
        bestFit = fit;
        bestNear = near;
        best = p;
      }
    }
    out[slot] = best;
    placed.push({ p: best, r });
  }
  return out;
}

const cache = new Map<string, Record<Slot, Pt>>();

/** Memoized layout of an area for the board's render size and the slots it currently uses. */
export function pieceSlots(id: string, used: ReadonlySet<Slot>, w: number, h: number): Record<Slot, Pt> {
  const k = `${id}|${w}|${h}|${SLOTS.filter((s) => used.has(s.slot)).map((s) => s.slot).join(',')}`;
  let l = cache.get(k);
  if (!l) {
    l = layoutArea(id, w, h, used);
    cache.set(k, l);
  }
  return l;
}
