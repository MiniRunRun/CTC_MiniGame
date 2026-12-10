// Local environment 局部环境 (owner, 2026-12-09, docs/GROWTH_TOOL_RESEARCH.md idea 1): the Sun and Water brushes
// paint onto two 64 × 64 grids over the bed (12.5 cm a cell). Each value is added to the global Sun / Water where
// a plant stands (−50 … +50), so a sunny corner grows lush and a shaded, dry one sparse. 2 × 16 KB.
// Pure logic, no three.js.
import { GROUND_HALF } from "./gardenStore";

export const FIELD_N = 64;
const LIMIT = 50;

export interface EnvField {
  sun: Float32Array;
  water: Float32Array;
  /** Nutrients 养分 (Ecosystem design §3, 2026-12-10): the soil's richness, as an offset from 50 (−50 … +50, so a
   *  fresh bed is all 0). Plants use it up, rotting litter gives it back, the Fertilize brush adds it. */
  nutr: Float32Array;
  /** Wind Brush (owner, 2026-12-10): a painted wind as a vector per cell (x, z; 100 = a full Wind slider), added to
   *  the global wind where a plant stands. 2 × 16 KB more. */
  windX: Float32Array;
  windZ: Float32Array;
  /** Bumped on every change (the arrays are changed in place). */
  v: number;
}

const grid = () => new Float32Array(FIELD_N * FIELD_N);
export const emptyField = (): EnvField => ({ sun: grid(), water: grid(), nutr: grid(), windX: grid(), windZ: grid(), v: 0 });

/** Grid coordinate of a garden x or z (cell centres). */
const cell = (x: number) => ((x + GROUND_HALF) / (2 * GROUND_HALF)) * FIELD_N - 0.5;

/** Bilinear value at a garden point. */
export function sampleField(a: Float32Array, x: number, z: number): number {
  const gx = Math.max(0, Math.min(FIELD_N - 1.001, cell(x))), gz = Math.max(0, Math.min(FIELD_N - 1.001, cell(z)));
  const i = Math.floor(gx), j = Math.floor(gz), fx = gx - i, fz = gz - j;
  const at = (ii: number, jj: number) => a[jj * FIELD_N + ii];
  return (at(i, j) * (1 - fx) + at(i + 1, j) * fx) * (1 - fz) + (at(i, j + 1) * (1 - fx) + at(i + 1, j + 1) * fx) * fz;
}

/** One dab: a soft round bump (gaussian, `radius` in m) of `amount` (± per dab) added and clamped to ±LIMIT. */
export function paintField(a: Float32Array, x: number, z: number, radius: number, amount: number) {
  const cx = cell(x), cz = cell(z), rc = (radius / (2 * GROUND_HALF)) * FIELD_N;
  const i0 = Math.max(0, Math.floor(cx - rc * 1.5)), i1 = Math.min(FIELD_N - 1, Math.ceil(cx + rc * 1.5));
  const j0 = Math.max(0, Math.floor(cz - rc * 1.5)), j1 = Math.min(FIELD_N - 1, Math.ceil(cz + rc * 1.5));
  for (let j = j0; j <= j1; j++)
    for (let i = i0; i <= i1; i++) {
      const d2 = ((i - cx) ** 2 + (j - cz) ** 2) / Math.max(0.25, rc * rc);
      const w = Math.exp(-d2 * 2);
      if (w < 0.01) continue;
      const k = j * FIELD_N + i;
      a[k] = Math.max(-LIMIT, Math.min(LIMIT, a[k] + amount * w));
    }
}

/** Watered ground dries out (owner, 2026-12-10, "care as the picture" layer 1): the extra water a Water brush added
 *  halves every WATER_HALF_DAYS garden days, so care has to be repeated. Painted dryness (below 0) stays, like the
 *  soil itself. Returns whether anything changed. */
export const WATER_HALF_DAYS = 7;
export function dryWater(a: Float32Array, days: number): boolean {
  if (!(days > 0)) return false;
  const f = Math.pow(0.5, days / WATER_HALF_DAYS);
  let changed = false;
  for (let k = 0; k < a.length; k++) {
    if (a[k] <= 0) continue;
    a[k] = a[k] * f < 0.25 ? 0 : a[k] * f;
    changed = true;
  }
  return changed;
}

/** For saving: whole numbers, or null when the grid is empty. */
export function packField(a: Float32Array): number[] | null {
  return a.some((v) => Math.abs(v) >= 0.5) ? Array.from(a, (v) => Math.round(v)) : null;
}
export function unpackField(list: unknown): Float32Array {
  const out = new Float32Array(FIELD_N * FIELD_N);
  if (Array.isArray(list) && list.length === out.length) list.forEach((v, i) => (out[i] = Number(v) || 0));
  return out;
}

/**
 * One wind dab: combs the cells under a soft round brush toward the stroke's direction (dx, dz, normalised here) at
 * `amount` (0 – 100), as a comb lays hair: each pass pulls them part of the way, so crossing strokes blend and
 * curves stay smooth. `amount` 0 (Calm) combs the wind out.
 */
export function paintWind(f: EnvField, x: number, z: number, radius: number, dx: number, dz: number, amount: number) {
  const l = Math.hypot(dx, dz) || 1;
  const tx = (dx / l) * amount, tz = (dz / l) * amount;
  const cx = cell(x), cz = cell(z), rc = (radius / (2 * GROUND_HALF)) * FIELD_N;
  const i0 = Math.max(0, Math.floor(cx - rc * 1.5)), i1 = Math.min(FIELD_N - 1, Math.ceil(cx + rc * 1.5));
  const j0 = Math.max(0, Math.floor(cz - rc * 1.5)), j1 = Math.min(FIELD_N - 1, Math.ceil(cz + rc * 1.5));
  for (let j = j0; j <= j1; j++)
    for (let i = i0; i <= i1; i++) {
      const w = Math.exp((-((i - cx) ** 2 + (j - cz) ** 2) / Math.max(0.25, rc * rc)) * 2) * 0.45;
      if (w < 0.005) continue;
      const k = j * FIELD_N + i;
      f.windX[k] += (tx - f.windX[k]) * w;
      f.windZ[k] += (tz - f.windZ[k]) * w;
    }
}

/** The wind at a garden point: the global wind (slider + direction) with what was painted there. */
export function windAt(env: { wind: number; windDir: number }, f: EnvField, x: number, z: number): { wind: number; windDir: number } {
  const lx = sampleField(f.windX, x, z), lz = sampleField(f.windZ, x, z);
  if (Math.abs(lx) + Math.abs(lz) < 0.5) return { wind: env.wind, windDir: env.windDir };
  // Where it was painted the painted wind leads ("it blows the way you draw"): the global wind fades out as the
  // painted one reaches 50, instead of the two cancelling out when drawn against it.
  const a = (env.windDir * Math.PI) / 180, keep = Math.max(0, 1 - Math.hypot(lx, lz) / 50);
  const wx = Math.cos(a) * env.wind * keep + lx, wz = Math.sin(a) * env.wind * keep + lz;
  // whole numbers, so a stroke elsewhere doesn't re-render a plant
  return { wind: Math.round(Math.min(100, Math.hypot(wx, wz))), windDir: Math.round(((Math.atan2(wz, wx) * 180) / Math.PI + 360) % 360) };
}
