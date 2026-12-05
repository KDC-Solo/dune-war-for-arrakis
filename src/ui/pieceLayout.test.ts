import { describe, it, expect } from 'vitest';
import { AREA_SHAPES } from '../engine/boardShapes';
import { AREA_POSITIONS } from '../engine/boardPositions';
import { layoutArea, LAYOUT_PS, type Slot } from './pieceLayout';

const W = 1000;
const H = Math.round(W * 0.6988);
const R: Record<Slot, number> = { top: 7.5, legion: 9, worm: 5.5, harvester: 7.5 };

function inside(p: number[], poly: number[][]) {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if (yi > p[1] !== yj > p[1] && p[0] < ((xj - xi) * (p[1] - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
}
function edgeDist(p: number[], poly: number[][]) {
  let m = Infinity;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length];
    const dx = b[0] - a[0], dy = b[1] - a[1];
    const L = dx * dx + dy * dy || 1;
    const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L));
    m = Math.min(m, Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy));
  }
  return m;
}
/** How far (piece units) each slot's footprint overhangs its area's outline (0 = fits). */
function overhang(id: string, used: Set<Slot>) {
  const poly = AREA_SHAPES[id].map(([x, y]) => [x * W, y * H]);
  const [ax, ay] = AREA_POSITIONS[id];
  const l = layoutArea(id, W, H, used);
  return [...used].map((slot) => {
    const p = [ax * W + l[slot][0] * LAYOUT_PS, ay * H + l[slot][1] * LAYOUT_PS];
    const d = (inside(p, poly) ? 1 : -1) * edgeDist(p, poly) / LAYOUT_PS;
    return { slot, centreInside: d > 0, over: Math.max(0, R[slot] - d) };
  });
}

const ids = Object.keys(AREA_POSITIONS).filter((id) => AREA_SHAPES[id]);

describe('board piece layout', () => {
  it('keeps every piece centred inside its own area, even with all four kinds present', () => {
    for (const id of ids) {
      for (const o of overhang(id, new Set<Slot>(['top', 'legion', 'worm', 'harvester']))) expect(o.centreInside, `${id} ${o.slot}`).toBe(true);
    }
  });

  it('a lone worm, harvester or legion fits wholly inside its area (the old fixed offsets did not)', () => {
    const misfits: string[] = [];
    for (const id of ids)
      for (const slot of ['worm', 'harvester', 'legion'] as Slot[])
        for (const o of overhang(id, new Set<Slot>([slot]))) if (o.over > 1) misfits.push(`${id} ${slot} ${o.over.toFixed(1)}`);
    expect(misfits).toEqual([]);
  });

  it('keeps the preferred spot when it already fits', () => {
    // A broad deep-desert area: nothing needs to move.
    expect(layoutArea('s1_9', W, H, new Set<Slot>(['legion']))).toMatchObject({ legion: [0, 13] });
  });
});
