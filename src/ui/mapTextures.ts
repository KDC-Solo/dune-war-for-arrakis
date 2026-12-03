// Procedural terrain textures for the board map — generated in the browser at first use (canvas
// value-noise + hillshading), so the map looks like terrain without shipping any board artwork.
// Every texture tiles seamlessly (periodic noise lattices, integer dune frequencies), and is used as
// an SVG <pattern> in board units, so neighbouring areas of the same terrain flow into each other.

export type TexKey = 'desert' | 'deep' | 'erg' | 'plateau' | 'mountain' | 'pole';

const N = 256; // tile size in px

function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/** Tileable fBm in 0..1. `base` = lattice cells across the tile at the first octave. */
function fbm(seed: number, base: number, octaves: number, gain = 0.5, ridged = false): Float32Array {
  const out = new Float32Array(N * N);
  const r = rng(seed);
  let amp = 1;
  let total = 0;
  for (let o = 0; o < octaves; o++) {
    const cells = base << o;
    const lat = new Float32Array(cells * cells);
    for (let i = 0; i < lat.length; i++) lat[i] = r();
    for (let y = 0; y < N; y++) {
      const v = (y / N) * cells;
      const y0 = Math.floor(v);
      const fy = v - y0;
      const sy = fy * fy * (3 - 2 * fy);
      const y1 = (y0 + 1) % cells;
      for (let x = 0; x < N; x++) {
        const u = (x / N) * cells;
        const x0 = Math.floor(u);
        const fx = u - x0;
        const sx = fx * fx * (3 - 2 * fx);
        const x1 = (x0 + 1) % cells;
        const a = lat[y0 * cells + x0], b = lat[y0 * cells + x1];
        const c = lat[y1 * cells + x0], d = lat[y1 * cells + x1];
        let n = a + (b - a) * sx + (c + (d - c) * sx - (a + (b - a) * sx)) * sy;
        if (ridged) n = 1 - Math.abs(n * 2 - 1);
        out[y * N + x] += n * amp;
      }
    }
    total += amp;
    amp *= gain;
  }
  for (let i = 0; i < out.length; i++) out[i] /= total;
  return out;
}

/** Dune ridges: a sine along an integer direction (so it tiles), warped by noise. */
function dunes(kx: number, ky: number, warp: Float32Array, warpAmt: number): Float32Array {
  const out = new Float32Array(N * N);
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      const ph = (2 * Math.PI * (kx * x + ky * y)) / N + warp[y * N + x] * warpAmt;
      // asymmetric profile — gentle windward slope, steeper lee face
      const s = Math.sin(ph);
      out[y * N + x] = 0.5 + 0.5 * Math.sign(s) * Math.pow(Math.abs(s), 0.7);
    }
  return out;
}

type RGB = [number, number, number];
const hex = (h: string): RGB => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const mix = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

interface Recipe {
  height: () => Float32Array;
  low: string; // colour at height 0
  high: string; // colour at height 1
  relief: number; // hillshade strength
  shade: number; // how much the hillshade darkens/brightens
  grain: number; // per-pixel speckle
}

const RECIPES: Record<TexKey, Recipe> = {
  desert: {
    height: () => {
      const w = fbm(11, 3, 4);
      const d = dunes(4, 2, w, 7);
      const n = fbm(12, 4, 5);
      return d.map((v, i) => v * 0.22 + n[i] * 0.78);
    },
    low: '#d6aa62', high: '#efcf90', relief: 4, shade: 0.16, grain: 9,
  },
  deep: {
    height: () => {
      const w = fbm(21, 2, 4);
      const d = dunes(6, 3, w, 6);
      const n = fbm(22, 4, 4);
      return d.map((v, i) => v * 0.55 + n[i] * 0.45);
    },
    low: '#c08a45', high: '#dcac62', relief: 6, shade: 0.22, grain: 8,
  },
  erg: {
    height: () => {
      const w = fbm(31, 2, 3);
      return dunes(3, 1, w, 3.5);
    },
    low: '#e6cf8e', high: '#f6e8b8', relief: 6, shade: 0.24, grain: 6,
  },
  plateau: {
    height: () => {
      const a = fbm(41, 3, 6, 0.55);
      const r = fbm(42, 5, 3, 0.5, true);
      return a.map((v, i) => v * 0.7 + r[i] * 0.3);
    },
    low: '#a8652e', high: '#d79a58', relief: 14, shade: 0.4, grain: 10,
  },
  mountain: {
    height: () => {
      const r = fbm(51, 3, 6, 0.55, true);
      const a = fbm(52, 2, 4);
      return r.map((v, i) => v * 0.75 + a[i] * 0.25);
    },
    low: '#4a3c2c', high: '#9c8a6c', relief: 22, shade: 0.55, grain: 10,
  },
  pole: {
    height: () => fbm(61, 3, 5),
    low: '#b9c3c9', high: '#f4f7f8', relief: 10, shade: 0.3, grain: 5,
  },
};

function render(rec: Recipe, seed: number): string | null {
  const cv = document.createElement('canvas');
  cv.width = cv.height = N;
  const ctx = cv.getContext('2d');
  if (!ctx) return null;
  const h = rec.height();
  const img = ctx.createImageData(N, N);
  const lo = hex(rec.low), hi = hex(rec.high);
  // light from the upper-left, like the printed board's relief
  const L = [-0.62, -0.55, 0.56];
  const r = rng(seed);
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      const i = y * N + x;
      const dx = h[y * N + ((x + 1) % N)] - h[y * N + ((x + N - 1) % N)];
      const dy = h[((y + 1) % N) * N + x] - h[((y + N - 1) % N) * N + x];
      const nx = -dx * rec.relief, ny = -dy * rec.relief, nz = 1;
      const len = Math.hypot(nx, ny, nz);
      const lit = (nx * L[0] + ny * L[1] + nz * L[2]) / len; // ~0.56 on flat ground
      const k = 1 + (lit - 0.56) * rec.shade * 2.2;
      const c = mix(lo, hi, h[i]);
      const g = (r() - 0.5) * rec.grain;
      img.data[i * 4] = Math.max(0, Math.min(255, c[0] * k + g));
      img.data[i * 4 + 1] = Math.max(0, Math.min(255, c[1] * k + g));
      img.data[i * 4 + 2] = Math.max(0, Math.min(255, c[2] * k + g));
      img.data[i * 4 + 3] = 255;
    }
  ctx.putImageData(img, 0, 0);
  return cv.toDataURL('image/png');
}

let cache: Record<TexKey, string> | null | undefined;

/** Data URLs for every terrain texture, or null where a canvas isn't available (tests / SSR). */
export function terrainTextures(): Record<TexKey, string> | null {
  if (cache !== undefined) return cache;
  try {
    if (typeof document === 'undefined') return (cache = null);
    const out = {} as Record<TexKey, string>;
    let seed = 7;
    for (const k of Object.keys(RECIPES) as TexKey[]) {
      const url = render(RECIPES[k], seed++);
      if (!url) return (cache = null);
      out[k] = url;
    }
    return (cache = out);
  } catch {
    return (cache = null);
  }
}

/** Board-unit size of one texture tile per terrain (rock reads better at a larger scale). */
export const TEX_SIZE: Record<TexKey, number> = {
  desert: 110,
  deep: 90,
  erg: 120,
  plateau: 120,
  mountain: 150,
  pole: 70,
};
