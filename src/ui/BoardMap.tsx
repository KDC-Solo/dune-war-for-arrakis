// Clickable board map. Each area is its real outline traced from the board (boardShapes.ts, our own
// generated geometry — no copyrighted art is shipped), coloured by terrain. Optional game state
// overlays legions / sietches / settlements / target so the player can see where things are.
//
// Pan & zoom (dependency-free, Pointer Events): one-finger drag pans, two-finger pinch zooms,
// wheel zooms on desktop, and +/−/reset buttons work everywhere — so dots are tappable on phones.

import { useEffect, useRef, useState } from 'react';
import { AREAS, AIR_ZONES, IMPASSABLE } from '../engine/board';
import { unitCount } from '../engine/state';
import type { Terrain } from '../engine/board';
import { AREA_POSITIONS } from '../engine/boardPositions';
import { AREA_SHAPES, AIR_ZONE_DOTS } from '../engine/boardShapes';
import { areaLabel, airZoneLabel } from '../engine/describeArea';
import { terrainTextures, TEX_SIZE, type TexKey } from './mapTextures';
import { pieceSlots, type Slot } from './pieceLayout';
import type { GameState } from '../engine/state';

const W = 1000;
// Render aspect (height/width). Matches the squarer DuneMapTool framing (1680×1174) rather than the
// wide source photo, which reads better and keeps the radial sectors balanced.
const MAP_ASPECT = 0.6988;
const H = Math.round(W * MAP_ASPECT);
const MAX_K = 8;
const DRAG_THRESHOLD = 6; // px of movement before a press counts as a pan (not a tap)

const TERRAIN_FILL: Record<Terrain, string> = {
  desert: '#e3c281',
  minor_erg: '#efdca2',
  plateau: '#bd7b3f',
  mountain: '#6f5a40',
};

function fillFor(id: string): string {
  const a = AREAS[id];
  if (!a?.terrain) return '#999';
  if (a.deep) return '#c08a3a'; // deep desert — darker sand
  return TERRAIN_FILL[a.terrain];
}

// Marker/centroid position of an area (captured from the board, normalized 0..1). The area SHAPES
// come from boardShapes.ts; this is just where pieces/labels sit (always inside the traced polygon).
const xy = (id: string): [number, number] => {
  const p = AREA_POSITIONS[id];
  return p ? [p[0] * W, p[1] * H] : [0, 0];
};

const sectorOf = (id: string): string => AREAS[id]?.sector ?? 'np';

// A distinct, desert-toned hue per sector for the "by sector" view (radial-wedge clarity).
const SECTOR_FILL: Record<string, string> = {
  s1: '#cf6a4a', s2: '#d9913f', s3: '#c9b13b', s4: '#7fa64e',
  s5: '#4f9e86', s6: '#4e86b0', s7: '#7a6fb0', s8: '#b05f97', np: '#9c8550',
};
const POLAR_FILL = '#b8b1a4'; // the North Pole cap (grey, like the board's polar sink)
const AIR_ZONE_RIM = '#2f5f9e'; // ornithopter / carryall air-zone rings (blue — distinct from red walls)
const AIR_ZONE_INK = '#1d3c66';

function texKeyFor(id: string): TexKey | null {
  if (id === 'north_pole') return 'pole';
  const a = AREAS[id];
  if (!a?.terrain) return null;
  if (a.terrain === 'desert') return a.deep ? 'deep' : 'desert';
  if (a.terrain === 'minor_erg') return 'erg';
  return a.terrain;
}
const AIR_ZONE_R = 16; // board units, matching the printed board's circles

// Board geometry from the traced area outlines (boardShapes.ts, derived from docs/images/dune-map.png).
// Each area renders as its real polygon; impassable walls are the polygons' shared borders; air zones
// sit at the centroid of their member areas. Static → computed once at module load.
const GEO = (() => {
  const px = (poly: readonly (readonly [number, number])[]): [number, number][] => poly.map(([x, y]) => [x * W, y * H]);
  const toPath = (poly: [number, number][]) => 'M' + poly.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' L') + ' Z';
  const polyOf: Record<string, [number, number][]> = {};
  const cells = Object.keys(AREA_SHAPES).map((id) => {
    const poly = px(AREA_SHAPES[id]);
    polyOf[id] = poly;
    const tex = texKeyFor(id);
    return {
      id,
      d: toPath(poly),
      terrainFill: id === 'north_pole' ? POLAR_FILL : fillFor(id),
      sector: sectorOf(id),
      tex,
      // Mountains, plateaus and the pole stand proud of the sand — they get a cast shadow.
      high: tex === 'mountain' || tex === 'plateau' || tex === 'pole',
    };
  });

  // min distance from point p to a closed polygon's outline
  const distToPoly = (p: [number, number], poly: [number, number][]) => {
    let m = Infinity;
    for (let i = 0; i < poly.length - 1; i++) {
      const a = poly[i], b = poly[i + 1];
      const dx = b[0] - a[0], dy = b[1] - a[1];
      const L2 = dx * dx + dy * dy || 1;
      const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L2));
      const d = Math.hypot(p[0] - (a[0] + t * dx), p[1] - (a[1] + t * dy));
      if (d < m) m = d;
    }
    return m;
  };
  // Subdivide a closed outline so every segment is ≤ step px (denser vertices → smoother,
  // fuller shared-border traces than the raw polygon corners give).
  const densify = (poly: [number, number][], step = 9): [number, number][] => {
    const out: [number, number][] = [];
    for (let i = 0; i < poly.length - 1; i++) {
      const a = poly[i], b = poly[i + 1];
      const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const k = Math.max(1, Math.ceil(L / step));
      for (let j = 0; j < k; j++) out.push([a[0] + ((b[0] - a[0]) * j) / k, a[1] + ((b[1] - a[1]) * j) / k]);
    }
    out.push(poly[poly.length - 1]);
    return out;
  };
  // shared border of two areas: the longest run of a's (densified) outline points on b's outline
  const sharedBorder = (a: string, b: string): string | null => {
    const A = polyOf[a], B = polyOf[b];
    if (!A || !B) return null;
    const U = densify(A).slice(0, -1); // unique vertices (outline is closed: last == first)
    const n = U.length;
    if (n < 2) return null;
    const near = U.map((p) => distToPoly(p, B) < 12);
    let bestStart = -1, bestLen = 0;
    for (let s = 0; s < n; s++) {
      if (!near[s] || (near[(s - 1 + n) % n] && bestStart !== -1)) continue;
      let len = 0;
      while (len < n && near[(s + len) % n]) len++;
      if (len > bestLen) { bestLen = len; bestStart = s; }
    }
    if (bestLen < 3) return null;
    const pts: [number, number][] = [];
    for (let i = 0; i < bestLen; i++) pts.push(U[(bestStart + i) % n]);
    return 'M' + pts.map((p) => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' L');
  };
  // very short shared borders trace to <2 vertices → a small mark at the polygons' closest approach
  const closestMark = (a: string, b: string): string | null => {
    const A = polyOf[a], B = polyOf[b];
    if (!A || !B) return null;
    let best: [[number, number], [number, number]] | null = null, bd = Infinity;
    for (const p of A) for (const q of B) { const d = Math.hypot(p[0] - q[0], p[1] - q[1]); if (d < bd) { bd = d; best = [p, q]; } }
    if (!best || bd > 26) return null;
    const mx = (best[0][0] + best[1][0]) / 2, my = (best[0][1] + best[1][1]) / 2;
    const dx = best[1][0] - best[0][0], dy = best[1][1] - best[0][1], L = Math.hypot(dx, dy) || 1;
    const ux = (-dy / L) * 9, uy = (dx / L) * 9; // perpendicular, ±9px
    return `M${(mx + ux).toFixed(1)},${(my + uy).toFixed(1)} L${(mx - ux).toFixed(1)},${(my - uy).toFixed(1)}`;
  };
  const impassable = IMPASSABLE
    .map(([a, b]) => ({ d: sharedBorder(a, b) ?? sharedBorder(b, a) ?? closestMark(a, b) }))
    .filter((x): x is { d: string } => !!x.d);

  // Air-zone circles at the spots traced from the board (boardShapes.ts), same size as on the board.
  const airZones = AIR_ZONES.map((z) => {
    const dot = AIR_ZONE_DOTS[z.id];
    return dot ? { id: z.id, x: dot[0] * W, y: dot[1] * H } : null;
  }).filter((z): z is { id: string; x: number; y: number } => !!z);
  return { cells, impassable, airZones };
})();

const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n));

interface View {
  k: number;
  tx: number;
  ty: number;
}

/** Keep the scaled content covering the viewport (no dragging it fully off-screen). */
function clampView(v: View, ox = 0, oy = 0): View {
  // ox/oy: viewBox units cropped by a `slice` fit (half on each side) — the pan range widens by
  // that much so cropped edges stay reachable at any zoom.
  const k = clamp(v.k, 1, MAX_K);
  return {
    k,
    tx: clamp(v.tx, W * (1 - k) - ox / 2, ox / 2),
    ty: clamp(v.ty, H * (1 - k) - oy / 2, oy / 2),
  };
}

/** What the current instruction points at: areas it names, the piece to move, and where it goes.
 *  Drawn above the pieces and kept in view while the player acts. */
export interface BoardMarks {
  areas?: readonly string[];
  pieces?: readonly { area: string; faction: 'harkonnen' | 'atreides' }[];
  arrows?: readonly { from: string; to: string; faction?: 'harkonnen' | 'atreides' }[];
}

export interface BoardMapProps {
  /** Area to emphasize (gold pulse + label). */
  highlight?: string | null;
  /** One-shot request to zoom/pan the view to an area (nonce makes repeat locates re-fire). */
  focus?: { id: string; nonce: number } | null;
  /** Called when an area dot is clicked (tap, not drag). */
  onSelect?: (id: string) => void;
  /** Called as the pointer enters/leaves a dot (id or null). Drives the info card. */
  onHover?: (id: string | null) => void;
  /** Optional game state to overlay pieces. */
  state?: GameState;
  /** When true, dots show a "pick" cursor (map is acting as an area picker). */
  picking?: boolean;
  /** v2 stage mode: svg covers its container (crop + pan instead of letterbox). */
  fill?: boolean;
  /** v2: areas to outline in spice (directive targets / legal picks). */
  glow?: readonly string[];
  /** When picking, which areas are valid targets (others are dimmed and not clickable). */
  selectable?: (id: string) => boolean;
  /** v2 fill mode: area to centre horizontally when the board first opens cropped (phones). */
  center?: string | null;
  /** v2: the current instruction's areas / piece / move, marked and kept in view. */
  marks?: BoardMarks | null;
}

export function BoardMap({ highlight, focus, onSelect, onHover, state, picking, selectable, fill, glow, center, marks }: BoardMapProps) {
  const [hover, setHover] = useState<string | null>(null);
  const [view, setView] = useState<View>({ k: 1, tx: 0, ty: 0 });
  // Area to emphasize STRONGLY (veil + label) right after a locate/find — cleared on first
  // interaction so it doesn't get in the way while the player then explores the map.
  const [emphasis, setEmphasis] = useState<string | null>(null);
  // Fill cells by terrain (default) or by sector (radial-wedge clarity).
  const [colorBy, setColorBy] = useState<'terrain' | 'sector'>('terrain');
  // Blow the map up to a full-window overlay so it's easy to read (Esc / button to restore).
  const [maximized, setMaximized] = useState(false);
  const svgRef = useRef<SVGSVGElement>(null);
  const [tex] = useState(terrainTextures);
  // fill mode: container aspect decides meet (wide screens — whole board visible) vs slice
  // (tall screens — cover, with the horizontal crop pannable via the clamp overflow).
  const [fit, setFit] = useState<{ mode: 'meet' | 'slice'; ox: number; oy: number }>({ mode: 'slice', ox: 0, oy: 0 });
  // On a cropped (portrait) stage, open centred on `center` once — after that the player's own
  // panning wins.
  const centered = useRef(false);
  useEffect(() => {
    if (!fill || centered.current || fit.mode !== 'slice' || fit.ox <= 0 || !center) return;
    const p = AREA_POSITIONS[center];
    if (!p) return;
    centered.current = true;
    setView((v) => clampView({ ...v, tx: W / 2 - v.k * p[0] * W }, fit.ox, fit.oy));
  }, [fill, fit, center]);
  useEffect(() => {
    if (!fill) return;
    const el = svgRef.current;
    if (!el) return;
    const measure = () => {
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) return;
      const a = r.width / r.height;
      const A = W / H;
      if (a >= A) setFit({ mode: 'meet', ox: 0, oy: 0 });
      else setFit({ mode: 'slice', ox: W - H * a, oy: 0 });
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [fill]);
  const ox = fill ? fit.ox : 0;
  const oy = fill ? fit.oy : 0;
  // The stage resized (e.g. the task panel opened or folded): keep the view inside the new bounds.
  useEffect(() => {
    setView((v) => clampView(v, ox, oy));
  }, [ox, oy]);

  // While maximized, lock page scroll and let Escape restore the inline size.
  useEffect(() => {
    if (!maximized) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setMaximized(false);
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, [maximized]);

  // Pan the located area to the centre of the viewport so it's unmistakable. We keep the current
  // zoom level (the player asked not to zoom in on locate) and just re-centre + emphasize.
  useEffect(() => {
    if (!focus) return;
    const p = AREA_POSITIONS[focus.id] ?? AIR_ZONE_DOTS[focus.id];
    if (!p) return;
    setView((v) => clampView({ k: v.k, tx: W / 2 - v.k * (p[0] * W), ty: H / 2 - v.k * (p[1] * H) }, ox, oy));
    setEmphasis(focus.id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focus?.nonce]);

  // Keep what the current instruction names on screen: when the marked areas change and any of
  // them is outside the visible part of the board, pan (and zoom out only if needed) to show them.
  const markIds = [...new Set([...(marks?.areas ?? []), ...(marks?.pieces ?? []).map((p) => p.area), ...(marks?.arrows ?? []).flatMap((a) => [a.from, a.to])])];
  const markKey = markIds.sort().join('|');
  useEffect(() => {
    if (markIds.length === 0) return;
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const id of markIds) {
      const pts = AREA_SHAPES[id] ?? (AREA_POSITIONS[id] ? [AREA_POSITIONS[id]] : []);
      for (const [x, y] of pts) {
        x0 = Math.min(x0, x * W); x1 = Math.max(x1, x * W);
        y0 = Math.min(y0, y * H); y1 = Math.max(y1, y * H);
      }
    }
    if (!Number.isFinite(x0)) return;
    const pad = 24;
    x0 -= pad; y0 -= pad; x1 += pad; y1 += pad;
    setView((v) => {
      // Visible board rect at the current view (slice fits crop ox/oy off the edges).
      const vis = (k: number, tx: number, ty: number) => ({
        l: (ox / 2 - tx) / k, r: (W - ox / 2 - tx) / k, t: (oy / 2 - ty) / k, b: (H - oy / 2 - ty) / k,
      });
      const cur = vis(v.k, v.tx, v.ty);
      if (x0 >= cur.l && x1 <= cur.r && y0 >= cur.t && y1 <= cur.b) return v;
      const k = Math.max(1, Math.min(v.k, (W - ox) / (x1 - x0), (H - oy) / (y1 - y0)));
      const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
      return clampView({ k, tx: W / 2 - k * cx, ty: H / 2 - k * cy }, ox, oy);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [markKey, ox, oy]);

  // Active pointers and gesture bookkeeping (refs — no re-render during a drag).
  const pointers = useRef<Map<number, { x: number; y: number }>>(new Map());
  const pinch = useRef<{ dist: number; mid: [number, number] } | null>(null);
  const moved = useRef(0); // total movement of a single-pointer press (to tell tap from pan)

  const enter = (id: string) => { setHover(id); onHover?.(id); };
  const leave = (id: string) => setHover((h) => { if (h === id) { onHover?.(null); return null; } return h; });

  // Screen px → viewBox coords.
  const toSvg = (clientX: number, clientY: number): [number, number] => {
    const r = svgRef.current?.getBoundingClientRect();
    if (!r) return [0, 0];
    return [((clientX - r.left) / r.width) * W, ((clientY - r.top) / r.height) * H];
  };
  const pxToView = (dpx: number) => {
    const r = svgRef.current?.getBoundingClientRect();
    return r ? (dpx / r.width) * W : dpx;
  };

  const zoomAbout = (focalX: number, focalY: number, nextK: number) =>
    setView((v) => {
      const k = clamp(nextK, 1, MAX_K);
      return clampView({ k, tx: focalX - (focalX - v.tx) * (k / v.k), ty: focalY - (focalY - v.ty) * (k / v.k) }, ox, oy);
    });

  const onPointerDown = (e: React.PointerEvent) => {
    setEmphasis(null); // the player is interacting now — drop the strong locate overlay
    (e.target as Element).setPointerCapture?.(e.pointerId);
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    moved.current = 0;
    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      pinch.current = { dist: Math.hypot(a.x - b.x, a.y - b.y), mid: [(a.x + b.x) / 2, (a.y + b.y) / 2] };
    }
  };

  const onPointerMove = (e: React.PointerEvent) => {
    const p = pointers.current.get(e.pointerId);
    if (!p) return;
    const prev = { ...p };
    p.x = e.clientX;
    p.y = e.clientY;

    if (pointers.current.size === 2 && pinch.current) {
      const [a, b] = [...pointers.current.values()];
      const dist = Math.hypot(a.x - b.x, a.y - b.y);
      const mid: [number, number] = [(a.x + b.x) / 2, (a.y + b.y) / 2];
      const [fx, fy] = toSvg(mid[0], mid[1]);
      if (pinch.current.dist > 0) zoomAbout(fx, fy, view.k * (dist / pinch.current.dist));
      // pan by the midpoint shift
      const dmx = pxToView(mid[0] - pinch.current.mid[0]);
      const dmy = pxToView(mid[1] - pinch.current.mid[1]);
      setView((v) => clampView({ ...v, tx: v.tx + dmx, ty: v.ty + dmy }, ox, oy));
      pinch.current = { dist, mid };
      return;
    }

    if (pointers.current.size === 1) {
      const dx = e.clientX - prev.x;
      const dy = e.clientY - prev.y;
      moved.current += Math.hypot(dx, dy);
      if (moved.current > DRAG_THRESHOLD) {
        setView((v) => clampView({ ...v, tx: v.tx + pxToView(dx), ty: v.ty + pxToView(dy) }, ox, oy));
      }
    }
  };

  const onPointerUp = (e: React.PointerEvent) => {
    pointers.current.delete(e.pointerId);
    if (pointers.current.size < 2) pinch.current = null;
  };

  const onWheel = (e: React.WheelEvent) => {
    const [fx, fy] = toSvg(e.clientX, e.clientY);
    zoomAbout(fx, fy, view.k * (e.deltaY < 0 ? 1.2 : 1 / 1.2));
  };

  const zoomBtn = (factor: number) => zoomAbout(W / 2, H / 2, view.k * factor);
  const reset = () => setView({ k: 1, tx: 0, ty: 0 });

  // Dots only fire onSelect for taps, not at the end of a pan.
  const tap = (id: string) => { if (moved.current <= DRAG_THRESHOLD) onSelect?.(id); };

  const legionByArea = new Map<string, { h: number; a: number }>();
  for (const l of state?.legions ?? []) {
    const en = legionByArea.get(l.area) ?? { h: 0, a: 0 };
    const n = Math.max(1, unitCount(l) + l.leaders.length);
    if (l.faction === 'harkonnen') en.h += n;
    else en.a += n;
    legionByArea.set(l.area, en);
  }
  const sietchByArea = new Map(state?.sietches.map((s) => [s.area, s]) ?? []);
  const settlementByArea = new Map(state?.settlements.map((s) => [s.area, s]) ?? []);
  const harvesterByArea = new Map<string, number>();
  const zoneVehicles = new Map<string, { o: number; c: number }>();
  for (const v of state?.vehicles ?? []) {
    if (v.type === 'harvester') harvesterByArea.set(v.location, (harvesterByArea.get(v.location) ?? 0) + 1);
    else {
      const zv = zoneVehicles.get(v.location) ?? { o: 0, c: 0 };
      if (v.type === 'ornithopter') zv.o += 1;
      else zv.c += 1;
      zoneVehicles.set(v.location, zv);
    }
  }
  const sandwormAreas = new Set((state?.sandworms ?? []).map((w) => w.area));
  const wormAreas = new Set([
    ...(state?.wormsigns ?? []).map((w) => w.area),
    ...(state?.sandworms ?? []).map((w) => w.area),
  ]);
  const target = state?.targetSietchId ?? null;
  const stationAreas = state
    ? (state.testingStations ?? []).filter((t) => !t.revealed).map((t) => t.area)
    : Object.keys(AREAS).filter((id) => AREAS[id].testingStation);
  const ids = Object.keys(AREA_POSITIONS);
  // Piece/label scale: larger than board units at the overview, growing more slowly than the
  // map as you zoom in (so pieces stay legible without swallowing their areas).
  const ps = 1.45 / Math.sqrt(view.k);
  // Where each piece sits in its area: preferred offsets, nudged inside narrow outlines
  // (pieceLayout.ts). Only the slots an area actually uses take up room.
  const slotsOf = (id: string): Record<Slot, [number, number]> => {
    const used = new Set<Slot>();
    if (sietchByArea.has(id) || settlementByArea.has(id) || stationAreas.includes(id) || id === target) used.add('top');
    if (legionByArea.has(id)) used.add('legion');
    if (wormAreas.has(id)) used.add('worm');
    if (harvesterByArea.has(id)) used.add('harvester');
    return pieceSlots(id, used, W, H);
  };
  const at = (id: string, slot: Slot): [number, number] => {
    const [cx, cy] = xy(id);
    const [dx, dy] = slotsOf(id)[slot];
    return [cx + dx * ps, cy + dy * ps];
  };
  // Area to name in the maximized header (no separate detail card is visible there).
  const active = hover ?? highlight ?? emphasis;

  return (
    <div className={`map-wrap${maximized ? ' maximized' : ''}`}>
      <div className="map-toolbar">
        {maximized && (
          <div className="map-active" aria-live="polite">
            {active ? (
              <>
                <strong>{areaLabel(active)}</strong>
                <span className="map-active-id">{active}</span>
              </>
            ) : (
              <span className="map-active-hint">Hover or tap an area</span>
            )}
          </div>
        )}
        <div className="map-colorby" role="group" aria-label="Colour cells by">
          <button type="button" className={colorBy === 'terrain' ? 'on' : ''} onClick={() => setColorBy('terrain')}>
            Terrain
          </button>
          <button type="button" className={colorBy === 'sector' ? 'on' : ''} onClick={() => setColorBy('sector')}>
            Sectors
          </button>
        </div>
        <div className="map-zoom">
          <button type="button" onClick={() => zoomBtn(1.4)} aria-label="Zoom in">+</button>
          <button type="button" onClick={() => zoomBtn(1 / 1.4)} aria-label="Zoom out">−</button>
          <button type="button" onClick={reset} aria-label="Reset zoom">⟲</button>
          <button
            type="button"
            className="map-max"
            onClick={() => setMaximized((m) => !m)}
            aria-label={maximized ? 'Restore map size' : 'Maximize map'}
            title={maximized ? 'Restore (Esc)' : 'Maximize'}
          >
            {maximized ? '🗗' : '⛶'}
          </button>
        </div>
      </div>
      <svg
        ref={svgRef}
        className={`board-map${picking ? ' picking' : ''}${fill ? ' fill' : ''}`}
        preserveAspectRatio={fill ? `xMidYMid ${fit.mode}` : 'xMidYMid meet'}
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label="Board map"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onWheel={onWheel}
      >
        <defs>
          {tex &&
            (Object.keys(tex) as TexKey[]).map((k) => (
              <pattern key={k} id={`tex-${k}`} patternUnits="userSpaceOnUse" width={TEX_SIZE[k]} height={TEX_SIZE[k]}>
                <image href={tex[k]} width={TEX_SIZE[k]} height={TEX_SIZE[k]} preserveAspectRatio="none" />
              </pattern>
            ))}
        </defs>
        <rect className="map-frame" x={0} y={0} width={W} height={H} rx={10} fill="#d8ae66" stroke="#c49a55" />
        <g transform={`translate(${view.tx} ${view.ty}) scale(${view.k})`}>
          {/* Each area is its traced outline from the board (boardShapes.ts), filled with a
              procedurally generated terrain texture (mapTextures.ts) — or by sector colour in
              Sectors view. These are the click/hover targets. The .map-ground wrapper lets dark
              mode dim the terrain without dulling pieces or highlights. */}
          <g className="map-ground">
          {(() => {
            const paint = (c: (typeof GEO.cells)[number]) =>
              colorBy === 'sector' ? SECTOR_FILL[c.sector] : tex && c.tex ? `url(#tex-${c.tex})` : c.terrainFill;
            const low = GEO.cells.filter((c) => !c.high);
            const high = GEO.cells.filter((c) => c.high);
            // Bleed: the traced outlines leave hairline gaps between neighbours — a fat stroke in
            // each cell's own paint (drawn underneath) closes them so the ground reads as one sheet.
            const bleed = (cs: typeof GEO.cells) =>
              cs.map((c) => (
                <path key={`b-${c.id}`} d={c.d} fill="none" stroke={paint(c)} strokeWidth={6} strokeLinejoin="round" pointerEvents="none" />
              ));
            const cell = (c: (typeof GEO.cells)[number]) => {
              const { id, d } = c;
              const on = hover === id || highlight === id;
              const ok = !selectable || selectable(id);
              return (
                <path
                  key={`c-${id}`}
                  data-area={id}
                  className="map-cell"
                  d={d}
                  fill={paint(c)}
                  stroke={on ? '#7a1d12' : c.high && colorBy === 'terrain' ? 'rgba(255, 240, 214, 0.42)' : 'rgba(255, 249, 235, 0.7)'}
                  strokeWidth={on ? 2.4 : 0.9}
                  strokeLinejoin="round"
                  vectorEffect="non-scaling-stroke"
                  opacity={ok ? 1 : 0.2}
                  style={ok ? undefined : { pointerEvents: 'none' }}
                  onClick={() => ok && tap(id)}
                  onMouseEnter={() => ok && enter(id)}
                  onMouseLeave={() => leave(id)}
                />
              );
            };
            return (
              <>
                {bleed(low)}
                {low.map(cell)}
                {/* High ground casts a soft shadow to the lower right (light from the upper left). */}
                {colorBy === 'terrain' && (
                  <g pointerEvents="none" fill="#3b2408">
                    {high.map((c) => <path key={`s1-${c.id}`} d={c.d} transform="translate(5 6)" opacity={0.14} />)}
                    {high.map((c) => <path key={`s2-${c.id}`} d={c.d} transform="translate(2.5 3)" opacity={0.2} />)}
                  </g>
                )}
                {bleed(high)}
                {high.map(cell)}
              </>
            );
          })()}
          </g>

          {/* Selected / located area — highlight the whole polygon (gold), not just a dot. An air
              zone (no polygon) pulses a gold ring around its circle instead. */}
          {(() => {
            const sel = emphasis ?? highlight;
            if (!sel) return null;
            const azDot = AIR_ZONE_DOTS[sel];
            if (azDot) {
              return (
                <circle cx={azDot[0] * W} cy={azDot[1] * H} r={AIR_ZONE_R + 5} fill="#f4c842" stroke="#d4a017" strokeWidth={4} vectorEffect="non-scaling-stroke" pointerEvents="none">
                  <animate attributeName="fill-opacity" values="0.5;0.15;0.5" dur="1.4s" repeatCount="indefinite" />
                </circle>
              );
            }
            const cell = GEO.cells.find((c) => c.id === sel);
            if (!cell) return null;
            return (
              <path d={cell.d} fill="#f4c842" stroke="#d4a017" strokeWidth={4} strokeLinejoin="round" vectorEffect="non-scaling-stroke" pointerEvents="none">
                <animate attributeName="fill-opacity" values="0.5;0.15;0.5" dur="1.4s" repeatCount="indefinite" />
              </path>
            );
          })()}

          {/* Impassable borders — a bold red mark (white-cased) along the two areas' shared edge. */}
          <g className="map-ground">
          {GEO.impassable.map((b, i) => (
            <g key={`imp-${i}`} pointerEvents="none" fill="none" strokeLinecap="round" strokeLinejoin="round">
              <path d={b.d} stroke="#fff" strokeWidth={7} vectorEffect="non-scaling-stroke" />
              <path d={b.d} stroke="#c0182a" strokeWidth={5} vectorEffect="non-scaling-stroke" />
              <path d={b.d} stroke="#fbf1df" strokeWidth={1.6} vectorEffect="non-scaling-stroke" />
            </g>
          ))}
          </g>

          {/* The Family Atomics (p29): their Mountain area is Desert now — sand over it, and a mark. */}
          {state?.atomicsArea && (() => {
            const cell = GEO.cells.find((c) => c.id === state.atomicsArea);
            const [x, y] = xy(state.atomicsArea);
            return cell ? (
              <g data-testid="atomics-mark" pointerEvents="none">
                <path d={cell.d} fill={TERRAIN_FILL.desert} fillOpacity={0.85} stroke="#7a2e12" strokeWidth={1.6} strokeDasharray="4 3" vectorEffect="non-scaling-stroke" />
                <text x={x} y={y} textAnchor="middle" dominantBaseline="central" fontSize={14}>☢</text>
              </g>
            ) : null;
          })()}

          {/* v2 glow: spice outline on directive-target / legal-pick areas. */}
          {glow?.map((id) => {
            const cell = GEO.cells.find((c) => c.id === id);
            return cell ? (
              <path
                key={`glow-${id}`}
                data-glow={id}
                d={cell.d}
                fill="rgba(224, 115, 29, 0.18)"
                stroke="#e0731d"
                strokeWidth={2.6}
                vectorEffect="non-scaling-stroke"
                pointerEvents="none"
              >
                <animate attributeName="stroke-opacity" values="1;0.45;1" dur="1.6s" repeatCount="indefinite" />
              </path>
            ) : null;
          })}

          {/* Air zones (ornithopter / carryall) — glassy rings with a wing glyph, like the board's. */}
          {GEO.airZones.map((z) => {
            const zv = zoneVehicles.get(z.id);
            const busy = !!zv && (zv.o > 0 || zv.c > 0);
            return (
              <g key={z.id} transform={`translate(${z.x} ${z.y})`} pointerEvents="none">
                <title>Air zone {z.id}</title>
                <circle r={AIR_ZONE_R + 1.5} fill="#1b2433" opacity={0.18} transform="translate(1.5 2)" />
                <circle r={AIR_ZONE_R} fill="#eef3f8" fillOpacity={0.72} stroke={AIR_ZONE_RIM} strokeWidth={2.4} vectorEffect="non-scaling-stroke" />
                <circle r={AIR_ZONE_R - 3.2} fill="none" stroke={AIR_ZONE_RIM} strokeOpacity={0.45} strokeWidth={0.9} strokeDasharray="2 2" vectorEffect="non-scaling-stroke" />
                {!busy && (
                  <path
                    d="M-7,-5 L-1,5 M-3,-7 L2,4 M2,-6 L5,2"
                    fill="none"
                    stroke={AIR_ZONE_INK}
                    strokeOpacity={0.55}
                    strokeWidth={1.8}
                    strokeLinecap="round"
                  />
                )}
                {zv && zv.o > 0 && (
                  <g transform={zv.c > 0 ? 'translate(0 -4.5) scale(1.6)' : 'scale(2)'}>
                    <path d="M-4,1.6 L0,-2.2 L4,1.6 M0,-2.2 V2.6" fill="none" stroke={AIR_ZONE_INK} strokeWidth={1.4} strokeLinecap="round" strokeLinejoin="round" />
                    {zv.o > 1 && <text x={4.6} y={3} fontSize={5} fontWeight={700} fill={AIR_ZONE_INK}>{zv.o}</text>}
                  </g>
                )}
                {zv && zv.c > 0 && (
                  <g transform={zv.o > 0 ? 'translate(0 6) scale(1.6)' : 'scale(2)'}>
                    <path d="M-3.6,0 h7.2 M-2.4,-1.8 h4.8" fill="none" stroke="#8a5a12" strokeWidth={1.4} strokeLinecap="round" />
                    {zv.c > 1 && <text x={4.6} y={2.2} fontSize={5} fontWeight={700} fill="#8a5a12">{zv.c}</text>}
                  </g>
                )}
              </g>
            );
          })}

          {/* Harkonnen target sietch: a steady crimson crosshair around its sietch marker — its own
              look, so it never reads as one of the (gold, animated) instruction marks. */}
          {target && AREA_POSITIONS[target] && (() => {
            const [cx, cy] = at(target, 'top');
            const r = 11 * ps, i = 7.5 * ps, o = 15 * ps;
            const ticks = [[0, -1], [1, 0], [0, 1], [-1, 0]].map(([dx, dy]) => `M${(cx + dx * i).toFixed(1)},${(cy + dy * i).toFixed(1)} L${(cx + dx * o).toFixed(1)},${(cy + dy * o).toFixed(1)}`).join(' ');
            return (
              <g className="map-target" data-testid="target-reticle" data-target={target} pointerEvents="none">
                <title>Harkonnen target sietch</title>
                <circle cx={cx} cy={cy} r={r} fill="none" stroke="#fff" strokeWidth={4.6} strokeOpacity={0.85} vectorEffect="non-scaling-stroke" />
                <path d={ticks} stroke="#fff" strokeWidth={4.6} strokeOpacity={0.85} strokeLinecap="round" vectorEffect="non-scaling-stroke" />
                <circle cx={cx} cy={cy} r={r} fill="none" stroke="#9e2436" strokeWidth={2.4} vectorEffect="non-scaling-stroke" />
                <path d={ticks} stroke="#9e2436" strokeWidth={2.4} strokeLinecap="round" vectorEffect="non-scaling-stroke" />
              </g>
            );
          })()}

          {/* Area names (named areas only), board-style: small caps on a dark halo. Unnamed
              areas stay clean — the hover/sheet names them. */}
          {ids.map((id) => {
            const name = AREAS[id]?.name;
            if (!name) return null;
            const [cx, cy] = xy(id);
            const on = hover === id || highlight === id;
            const ok = !selectable || selectable(id);
            return (
              <text
                key={`lb-${id}`}
                className="map-label"
                x={cx}
                y={cy + 2.2 * ps}
                fontSize={6.2 * ps}
                fontWeight={700}
                letterSpacing={0.4 * ps}
                textAnchor="middle"
                fill={on ? '#ffe6a8' : '#fff8ea'}
                stroke="#2a1d0c"
                strokeOpacity={0.78}
                strokeWidth={2.2 * ps}
                strokeLinejoin="round"
                paintOrder="stroke"
                opacity={ok ? 0.95 : 0.2}
                pointerEvents="none"
              >
                {name.toUpperCase()}
              </text>
            );
          })}

          {/* Ecological testing stations — a facedown token with an atom mark, like the board's
              printed symbol. Taken stations leave the board (rulebook p31), so only the ones
              still standing are drawn; without a game state, every station spot shows. */}
          {stationAreas.map((id) => {
            const [cx, cy] = at(id, 'top');
            return (
              <g key={`ts-${id}`} className="map-station" data-station={id} transform={`translate(${cx} ${cy}) scale(${ps})`} pointerEvents="none">
                <title>Ecological testing station</title>
                <path d="M0,-7.2 L6.2,-3.6 V3.6 L0,7.2 L-6.2,3.6 V-3.6 Z" fill="#e9eef0" stroke="#2c4a57" strokeWidth={1.1} strokeLinejoin="round" />
                <g fill="none" stroke="#2c4a57" strokeWidth={0.75}>
                  <ellipse rx={4.4} ry={1.6} />
                  <ellipse rx={4.4} ry={1.6} transform="rotate(60)" />
                  <ellipse rx={4.4} ry={1.6} transform="rotate(-60)" />
                </g>
                <circle r={0.9} fill="#2c4a57" />
              </g>
            );
          })}

          {/* Sietch (rock arch) & settlement (crenellated keep) — own-drawn silhouettes. */}
          {ids.map((id) => {
            const si = sietchByArea.get(id);
            const st = settlementByArea.get(id);
            if (!si && !st) return null;
            const [cx, cy] = at(id, 'top');
            return (
              <g key={`m-${id}`} pointerEvents="none">
                {si && (
                  <g transform={`translate(${cx} ${cy}) scale(${ps})`} opacity={si.destroyed ? 0.4 : 1}>
                    <path d="M-7,4 V0 Q-7,-5.5 0,-6.5 Q7,-5.5 7,0 V4 Z" fill={si.destroyed ? '#888' : '#2f5d50'} stroke="#1a2e29" strokeWidth={0.8} />
                    <path d="M-1.8,4 v-2.6 a1.8,2 0 0 1 3.6,0 V4 Z" fill="#12211d" />
                    {si.destroyed && <line x1={-8} y1={-6} x2={8} y2={4} stroke="#7a1d12" strokeWidth={1.8} />}
                  </g>
                )}
                {st && (
                  <g transform={`translate(${cx} ${cy}) scale(${ps})`} opacity={st.destroyed ? 0.4 : 1}>
                    <path d="M-6,5 V-3 h2.2 v-2 h2.2 v2 h3.2 v-2 h2.2 v2 h2.2 V5 Z" fill={st.destroyed ? '#888' : '#8b1f30'} stroke="#3a120c" strokeWidth={0.8} />
                    <text x={0} y={3.6} fontSize={7} fill="#fff" textAnchor="middle" fontWeight={700}>{st.rank}</text>
                    {st.destroyed && <line x1={-7} y1={-5} x2={7} y2={5} stroke="#2b2117" strokeWidth={1.8} />}
                  </g>
                )}
              </g>
            );
          })}

          {/* Legions — own-drawn trooper silhouettes (maroon = Harkonnen, green = Atreides),
              with the stack's figure count beside the helmet. */}
          {[...legionByArea.entries()].map(([id, e]) => {
            const [cx, cy] = at(id, 'legion');
            const trooper = (dx: number, fill: string, n: number, key: string) => (
              <g key={key} transform={`translate(${cx + dx * ps} ${cy}) scale(${ps})`}>
                <circle cy={-4.4} r={2.3} fill={fill} stroke="#fff" strokeWidth={1} />
                <path d="M-3.4,4.6 V0.8 Q-3.4,-1.8 -1.4,-2.4 h2.8 Q3.4,-1.8 3.4,0.8 V4.6 Z" fill={fill} stroke="#fff" strokeWidth={1} />
                {n > 1 && (
                  <text x={4.6} y={4.4} fontSize={7} fontWeight={700} fill={fill} stroke="#fff" strokeWidth={2.2} paintOrder="stroke">{n}</text>
                )}
              </g>
            );
            return (
              <g key={`lg-${id}`} pointerEvents="none">
                {e.h > 0 && trooper(e.a > 0 ? -7 : 0, '#9e2436', e.h, 'h')}
                {e.a > 0 && trooper(e.h > 0 ? 7 : 0, '#2f7d3a', e.a, 'a')}
              </g>
            );
          })}

          {/* Harvesters — own-drawn tracked-crawler silhouette with its spice chute. */}
          {[...harvesterByArea.entries()].map(([id, n]) => {
            const [cx, cy] = at(id, 'harvester');
            return (
              <g key={`hv-${id}`} transform={`translate(${cx} ${cy}) scale(${ps})`} pointerEvents="none">
                <rect x={-5} y={-3.4} width={10} height={5} rx={1} fill="#a67c2e" stroke="#5c4415" strokeWidth={0.9} />
                <path d="M5,-2.2 l3.2,-1.8 v3 L5,0 Z" fill="#5c4415" />
                <line x1={-5} y1={2.6} x2={5} y2={2.6} stroke="#3c2c0e" strokeWidth={2.2} strokeLinecap="round" />
                {n > 1 && (
                  <text x={0} y={-5} fontSize={6.5} fontWeight={700} fill="#5c4415" stroke="#fff" strokeWidth={2} paintOrder="stroke" textAnchor="middle">{n}</text>
                )}
              </g>
            );
          })}

          {/* Wormsigns (sand ripple) & sandworms (open-maw coil) — own-drawn. */}
          {[...wormAreas].map((id) => {
            const [cx, cy] = at(id, 'worm');
            if (sandwormAreas.has(id)) {
              return (
                <g key={`w-${id}`} transform={`translate(${cx} ${cy}) scale(${ps})`} pointerEvents="none">
                  <path d="M4.5,-2.6 A5,5 0 1 0 4.5,2.6 L0.8,0 Z" fill="#6b4a23" stroke="#3c2a12" strokeWidth={1} strokeLinejoin="round" />
                  <circle cx={-1.4} cy={-1.8} r={0.8} fill="#f4e3c2" />
                </g>
              );
            }
            return (
              <g key={`w-${id}`} transform={`translate(${cx} ${cy}) scale(${ps})`} pointerEvents="none">
                <path d="M-4.5,1.6 Q-2.2,-2.6 0,0 T4.5,-1.6" fill="none" stroke="#6b4a23" strokeWidth={2} strokeLinecap="round" />
              </g>
            );
          })}

          {/* Instruction marks: the areas the current step names (gold), the piece it moves
              (ringed in its faction's colour) and where it goes (arrow). */}
          {marks && (
            <g className="map-marks" pointerEvents="none" data-testid="map-marks">
              {(marks.areas ?? []).map((id) => {
                const cell = GEO.cells.find((c) => c.id === id);
                return cell ? (
                  <g key={`mk-${id}`} className="map-mark-area" data-mark={id}>
                    <path d={cell.d} fill="rgba(242, 178, 30, 0.2)" stroke="#fff" strokeWidth={5} strokeOpacity={0.7} vectorEffect="non-scaling-stroke" />
                    <path d={cell.d} fill="none" stroke="#d99000" strokeWidth={3.2} strokeDasharray="7 4" vectorEffect="non-scaling-stroke">
                      <animate attributeName="stroke-dashoffset" values="0;-22" dur="1.4s" repeatCount="indefinite" />
                    </path>
                  </g>
                ) : null;
              })}
              {(marks.arrows ?? []).map((a, i) => {
                const fromLeg = legionByArea.get(a.from);
                const [x0, y0] = fromLeg ? at(a.from, 'legion') : xy(a.from);
                const [x1, y1] = xy(a.to);
                const dx = x1 - x0, dy = y1 - y0, L = Math.hypot(dx, dy) || 1;
                const trim = 11 * ps;
                const sx = x0 + (dx / L) * trim, sy = y0 + (dy / L) * trim;
                const ex = x1 - (dx / L) * 3 * ps, ey = y1 - (dy / L) * 3 * ps;
                // A gentle bend so the arrow doesn't sit on top of labels along a straight line.
                const mx = (sx + ex) / 2 - (dy / L) * L * 0.12, my = (sy + ey) / 2 + (dx / L) * L * 0.12;
                const col = a.faction === 'atreides' ? '#2f7d3a' : '#9e2436';
                const d = `M${sx.toFixed(1)},${sy.toFixed(1)} Q${mx.toFixed(1)},${my.toFixed(1)} ${ex.toFixed(1)},${ey.toFixed(1)}`;
                // Arrowhead along the curve's end tangent.
                const tx = ex - mx, ty = ey - my, tl = Math.hypot(tx, ty) || 1;
                const ux = tx / tl, uy = ty / tl, hs = 7 * ps;
                const head = `M${ex.toFixed(1)},${ey.toFixed(1)} L${(ex - ux * hs - uy * hs * 0.6).toFixed(1)},${(ey - uy * hs + ux * hs * 0.6).toFixed(1)} L${(ex - ux * hs + uy * hs * 0.6).toFixed(1)},${(ey - uy * hs - ux * hs * 0.6).toFixed(1)} Z`;
                return (
                  <g key={`ar-${i}`} className="map-mark-arrow" data-mark-arrow={`${a.from}>${a.to}`}>
                    <path d={d} fill="none" stroke="#fff" strokeWidth={5.5 * ps} strokeLinecap="round" opacity={0.85} />
                    <path d={d} fill="none" stroke={col} strokeWidth={2.6 * ps} strokeLinecap="round" strokeDasharray={`${6 * ps} ${4 * ps}`}>
                      <animate attributeName="stroke-dashoffset" values={`0;${-10 * ps}`} dur="0.9s" repeatCount="indefinite" />
                    </path>
                    <path d={head} fill={col} stroke="#fff" strokeWidth={1.2 * ps} strokeLinejoin="round" />
                  </g>
                );
              })}
              {(marks.pieces ?? []).map((p) => {
                const e = legionByArea.get(p.area);
                const [cx, cy] = legionByArea.has(p.area) ? at(p.area, 'legion') : xy(p.area);
                const both = !!e && e.h > 0 && e.a > 0;
                const dx = both ? (p.faction === 'harkonnen' ? -7 : 7) * ps : 0;
                const col = p.faction === 'atreides' ? '#2f7d3a' : '#9e2436';
                return (
                  <g key={`pc-${p.area}-${p.faction}`} className="map-mark-piece" data-mark-piece={`${p.area}:${p.faction}`} transform={`translate(${cx + dx} ${cy - 1 * ps})`}>
                    <circle r={10.5 * ps} fill="none" stroke="#fff" strokeWidth={4 * ps} opacity={0.9} />
                    <circle r={10.5 * ps} fill="none" stroke={col} strokeWidth={2.2 * ps}>
                      <animate attributeName="r" values={`${10.5 * ps};${13 * ps};${10.5 * ps}`} dur="1.3s" repeatCount="indefinite" />
                    </circle>
                  </g>
                );
              })}
            </g>
          )}

          {/* Strong locate emphasis: dim the rest of the board and label the located area (the gold
              whole-area highlight above marks it). Cleared on first interaction. */}
          {emphasis && (() => {
            const azDot = AIR_ZONE_DOTS[emphasis];
            const cell = azDot ? null : GEO.cells.find((c) => c.id === emphasis);
            if (!azDot && !cell) return null;
            const [cx, cy] = azDot ? [azDot[0] * W, azDot[1] * H] : xy(emphasis);
            // The label is drawn in board units (no 1/k compensation), so it zooms in and out with
            // the map — readable at default zoom and larger as you zoom in.
            return (
              <g pointerEvents="none">
                <defs>
                  <mask id="focus-mask">
                    <rect x={0} y={0} width={W} height={H} fill="#fff" />
                    {cell ? <path d={cell.d} fill="#000" /> : <circle cx={cx} cy={cy} r={AIR_ZONE_R + 5} fill="#000" />}
                  </mask>
                </defs>
                <rect x={0} y={0} width={W} height={H} fill="#1c160d" opacity={0.42} mask="url(#focus-mask)" />
                <text
                  x={cx}
                  y={azDot ? cy + (AIR_ZONE_R + 16) : cy}
                  fontSize={24}
                  fontWeight={700}
                  fill="#3a2a12"
                  stroke="#fff"
                  strokeWidth={5}
                  paintOrder="stroke"
                  textAnchor="middle"
                >
                  {azDot ? airZoneLabel(emphasis) : areaLabel(emphasis)}
                </text>
              </g>
            );
          })()}
        </g>
      </svg>
    </div>
  );
}
