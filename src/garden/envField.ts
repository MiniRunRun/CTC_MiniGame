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
  /** Irrigation channels 灌溉 (Ecosystem design §7 Irrigate, 2026-12-10): 0 – 1 per cell, drawn with the Water brush's
   *  Channel mode. Water runs along them far faster than it seeps through soil. */
  chan: Float32Array;
  /** Paths 小路 (owner, 2026-12-11): 0 – 1 per cell, drawn with the Path tool. Nothing is sown or grows there; the
   *  ground stays white, so a path is the gap between the plants. */
  path: Float32Array;
  /** Ground cover 地被 (owner, 2026-12-12): grass painted with the Plant tool's Grass brush. `grass` is how dense
   *  (0 – 1), `grassH` how tall (m) where it was painted. Drawn by garden/Grass.tsx. */
  grass: Float32Array;
  grassH: Float32Array;
  /** The grass's color where it was painted (owner, 2026-12-13): its hex number + 1, 0 where no grass is (colorCode). */
  grassC: Float32Array;
  /** Pebbles 碎石 (Shape tool, 2026-12-12): a gravel bed, 0 – 1, painted with the Pebble brush (garden/Pebbles.tsx).
   *  Nothing is sown or grows where it is thick (onPath). */
  pebble: Float32Array;
  /** The pebbles' color where they were painted (owner, 2026-12-14), as `grassC`. */
  pebbleC: Float32Array;
  /** Mound 隆起 (Shape tool phase 3, 2026-12-12): ground height in metres (0 = the flat bed, up to MOUND_MAX),
   *  raised and lowered with the Mound brush. Plants, shapes, grass and pebbles stand on it (groundAt). */
  height: Float32Array;
  /** How often the Sun, Water and Feed brushes went over a spot (owner, 2026-12-13): −50 … +50, only for the color on the
   *  ground. Unlike the values above it doesn't dry out and isn't used up; Clear takes it away. */
  sunMark: Float32Array;
  waterMark: Float32Array;
  nutrMark: Float32Array;
  /** Bumped on every change (the arrays are changed in place). */
  v: number;
}

const grid = () => new Float32Array(FIELD_N * FIELD_N);
export const emptyField = (): EnvField => ({ sun: grid(), water: grid(), nutr: grid(), windX: grid(), windZ: grid(), chan: grid(), path: grid(), grass: grid(), grassH: grid(), grassC: grid(), pebble: grid(), pebbleC: grid(), height: grid(), sunMark: grid(), waterMark: grid(), nutrMark: grid(), v: 0 });
export const MARK = { sun: "sunMark", water: "waterMark", nutr: "nutrMark" } as const;

/** Grid coordinate of a garden x or z (cell centres). */
const cell = (x: number) => ((x + GROUND_HALF) / (2 * GROUND_HALF)) * FIELD_N - 0.5;

/** Bilinear value at a garden point. */
export function sampleField(a: Float32Array, x: number, z: number): number {
  const gx = Math.max(0, Math.min(FIELD_N - 1.001, cell(x))), gz = Math.max(0, Math.min(FIELD_N - 1.001, cell(z)));
  const i = Math.floor(gx), j = Math.floor(gz), fx = gx - i, fz = gz - j;
  const n = j * FIELD_N + i, m = n + FIELD_N;
  return (a[n] * (1 - fx) + a[n + 1] * fx) * (1 - fz) + (a[m] * (1 - fx) + a[m + 1] * fx) * fz;
}

/** What a plant's roots find (root range, 2026-12-10): the best of its foot and 8 points round it at 0.7 × `roots`
 *  (those a little less), so wide roots reach a watered or fed patch nearby. */
const ROUND = Array.from({ length: 8 }, (_, k) => { const t = (k / 8) * Math.PI * 2; return [Math.cos(t), Math.sin(t)]; });
export function sampleRoots(a: Float32Array, x: number, z: number, roots: number): number {
  let best = sampleField(a, x, z);
  const r = roots * 0.7;
  for (const [cos, sin] of ROUND) best = Math.max(best, sampleField(a, x + cos * r, z + sin * r) * 0.85);
  return best;
}

// A plant feeds from the same cells with the same weights every step of its life: kept, or the same exponentials were
// worked out again and again (the largest part of Grow's simulation, 2026-12-14). Same numbers as before.
interface Dab { at: Uint16Array; weight: Float64Array }
const dabs = new Map<string, Dab>(), DABS = 600;
function dab(cx: number, cz: number, rc: number, i0: number, i1: number, j0: number, j1: number): Dab {
  const key = `${cx} ${cz} ${rc}`;
  let d = dabs.get(key);
  if (!d) {
    const at: number[] = [], weight: number[] = [];
    for (let j = j0; j <= j1; j++)
      for (let i = i0; i <= i1; i++) {
        const d2 = ((i - cx) ** 2 + (j - cz) ** 2) / Math.max(0.25, rc * rc);
        const w = Math.exp(-d2 * 2);
        if (w >= 0.01) { at.push(j * FIELD_N + i); weight.push(w); }
      }
    if (dabs.size >= DABS) dabs.clear(); // a brush makes a new one with every move
    dabs.set(key, d = { at: Uint16Array.from(at), weight: Float64Array.from(weight) });
  }
  return d;
}

/** One dab: a soft round bump (gaussian, `radius` in m) of `amount` (± per dab) added and clamped to ±LIMIT. */
export function paintField(a: Float32Array, x: number, z: number, radius: number, amount: number) {
  const cx = cell(x), cz = cell(z), rc = (radius / (2 * GROUND_HALF)) * FIELD_N;
  const i0 = Math.max(0, Math.floor(cx - rc * 1.5)), i1 = Math.min(FIELD_N - 1, Math.ceil(cx + rc * 1.5));
  const j0 = Math.max(0, Math.floor(cz - rc * 1.5)), j1 = Math.min(FIELD_N - 1, Math.ceil(cz + rc * 1.5));
  const { at, weight } = dab(cx, cz, rc, i0, i1, j0, j1);
  for (let n = 0; n < at.length; n++) a[at[n]] = Math.max(-LIMIT, Math.min(LIMIT, a[at[n]] + amount * weight[n]));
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

/**
 * Water spreads 水的扩散 (Ecosystem design §3, 2026-12-10): the watered part (above 0) seeps to the cells around it,
 * slowly through soil and fast along channels (`chan`), and into dry ground too. Painted dryness (below 0) is the soil
 * itself and doesn't move. Conserves the water. Changes `water` in place; true if anything moved.
 */
const SEEP_PER_DAY = 0.6; // soil: share exchanged with the neighbours per day (spreads ~0.5 m in a week)
const CHAN_STEPS = 40;
const CHAN_K = 0.24; // along a channel, per step (40 steps a quarter day: about a metre a day, the length of a bed in a week)
const tmp = new Float32Array(FIELD_N * FIELD_N);
export function spreadWater(water: Float32Array, chan: Float32Array, days: number, seep = true): boolean {
  if (!(days > 0) || !water.some((v) => v > 0.05)) return false;
  if (!seep && !chan.some((v) => v > 0.05)) return false;
  const base = seep ? Math.min(0.24, days * SEEP_PER_DAY) / CHAN_STEPS : 0;
  const N = FIELD_N;
  for (let step = 0; step < CHAN_STEPS; step++) {
    tmp.fill(0);
    for (let j = 0; j < N; j++)
      for (let i = 0; i < N; i++) {
        const k = j * N + i, a = Math.max(0, water[k]);
        // right and down neighbours; each pair once, flux from the wetter to the drier
        if (i + 1 < N) { const m = k + 1, b = Math.max(0, water[m]); const f = (a - b) * (base + CHAN_K * Math.min(chan[k], chan[m])); tmp[k] -= f; tmp[m] += f; }
        if (j + 1 < N) { const m = k + N, b = Math.max(0, water[m]); const f = (a - b) * (base + CHAN_K * Math.min(chan[k], chan[m])); tmp[k] -= f; tmp[m] += f; }
      }
    for (let k = 0; k < water.length; k++) if (tmp[k]) water[k] = Math.min(LIMIT, water[k] + tmp[k]);
  }
  return true;
}

/** Plants drinking 吸收: takes up to `amount` × the soft brush weight from the watered part only (never below 0). */
export function drinkField(a: Float32Array, x: number, z: number, radius: number, amount: number) {
  const cx = cell(x), cz = cell(z), rc = (radius / (2 * GROUND_HALF)) * FIELD_N;
  const i0 = Math.max(0, Math.floor(cx - rc * 1.5)), i1 = Math.min(FIELD_N - 1, Math.ceil(cx + rc * 1.5));
  const j0 = Math.max(0, Math.floor(cz - rc * 1.5)), j1 = Math.min(FIELD_N - 1, Math.ceil(cz + rc * 1.5));
  for (let j = j0; j <= j1; j++)
    for (let i = i0; i <= i1; i++) {
      const k = j * FIELD_N + i;
      if (a[k] <= 0) continue;
      const w = Math.exp((-((i - cx) ** 2 + (j - cz) ** 2) / Math.max(0.25, rc * rc)) * 2);
      a[k] = Math.max(0, a[k] - amount * w);
    }
}

/** Path dab: a disc of `radius` (m) set to 1, with a soft edge one cell wide; `erase` clears it instead. */
export function paintPath(a: Float32Array, x: number, z: number, radius: number, erase = false) {
  const cx = cell(x), cz = cell(z), rc = Math.max(0.5, (radius / (2 * GROUND_HALF)) * FIELD_N);
  for (let j = Math.max(0, Math.floor(cz - rc - 1)); j <= Math.min(FIELD_N - 1, Math.ceil(cz + rc + 1)); j++)
    for (let i = Math.max(0, Math.floor(cx - rc - 1)); i <= Math.min(FIELD_N - 1, Math.ceil(cx + rc + 1)); i++) {
      const w = Math.max(0, Math.min(1, rc - Math.hypot(i - cx, j - cz) + 0.5));
      if (w <= 0) continue;
      const k = j * FIELD_N + i;
      a[k] = erase ? Math.min(a[k], 1 - w) : Math.max(a[k], w);
    }
}
/** A color as one number for `grassC` and `pebbleC` (fits a Float32 exactly). */
export const colorCode = (hex: string) => parseInt(hex.slice(1), 16) + 1;
/** Grass dab: grass already there takes the new color (a color replaces, it never mixes); eases the grass under a soft disc toward `density` (0 rubs it out) and `height` (m). */
export function paintGrass(f: EnvField, x: number, z: number, radius: number, density: number, height: number, color: string) {
  const code = colorCode(color);
  const cx = cell(x), cz = cell(z), rc = Math.max(0.6, (radius / (2 * GROUND_HALF)) * FIELD_N);
  for (let j = Math.max(0, Math.floor(cz - rc)); j <= Math.min(FIELD_N - 1, Math.ceil(cz + rc)); j++)
    for (let i = Math.max(0, Math.floor(cx - rc)); i <= Math.min(FIELD_N - 1, Math.ceil(cx + rc)); i++) {
      const d = Math.hypot(i - cx, j - cz) / rc;
      if (d >= 1) continue;
      const k = j * FIELD_N + i, w = 0.6 * (1 - d * d);
      f.grass[k] += (density - f.grass[k]) * w;
      if (density > 0) f.grassH[k] = f.grassH[k] > 0 ? f.grassH[k] + (height - f.grassH[k]) * w : height;
      if (density > 0 && (d < 0.85 || !f.grassC[k])) f.grassC[k] = code;
      if (f.grass[k] < 0.02) { f.grass[k] = 0; f.grassH[k] = 0; f.grassC[k] = 0; }
    }
}

/** Highest a mound can rise (m). */
export const MOUND_MAX = 1.2;
/** Mound dab: a soft dome `height` tall at its middle, as wide as the brush. Raising eases the ground up toward the
 *  dome (never down); lowering eases it down toward 0 under the brush. */
export function paintMound(a: Float32Array, x: number, z: number, radius: number, height: number, raise: boolean) {
  const cx = cell(x), cz = cell(z), rc = Math.max(1, (radius / (2 * GROUND_HALF)) * FIELD_N);
  for (let j = Math.max(0, Math.floor(cz - rc)); j <= Math.min(FIELD_N - 1, Math.ceil(cz + rc)); j++)
    for (let i = Math.max(0, Math.floor(cx - rc)); i <= Math.min(FIELD_N - 1, Math.ceil(cx + rc)); i++) {
      const d = Math.hypot(i - cx, j - cz) / rc;
      if (d >= 1) continue;
      const k = j * FIELD_N + i, prof = (Math.cos(d * Math.PI) + 1) / 2; // smooth dome, flat at the rim
      if (raise) { const t = Math.min(MOUND_MAX, height * prof); if (t > a[k]) a[k] += (t - a[k]) * 0.35; }
      else { a[k] -= a[k] * 0.35 * prof; if (a[k] < 0.005) a[k] = 0; }
    }
}
export { ground, groundAt } from "./ground";

/** Pebble dab: eases the gravel under a soft disc toward `density` (0 rubs it out). Pebbles already there take the new color. */
export function paintPebble(f: EnvField, x: number, z: number, radius: number, density: number, color: string) {
  const a = f.pebble, code = colorCode(color);
  const cx = cell(x), cz = cell(z), rc = Math.max(0.6, (radius / (2 * GROUND_HALF)) * FIELD_N);
  for (let j = Math.max(0, Math.floor(cz - rc)); j <= Math.min(FIELD_N - 1, Math.ceil(cz + rc)); j++)
    for (let i = Math.max(0, Math.floor(cx - rc)); i <= Math.min(FIELD_N - 1, Math.ceil(cx + rc)); i++) {
      const d = Math.hypot(i - cx, j - cz) / rc;
      if (d >= 1) continue;
      const k = j * FIELD_N + i;
      a[k] += (density - a[k]) * 0.6 * (1 - d * d);
      if (density > 0 && (d < 0.85 || !f.pebbleC[k])) f.pebbleC[k] = code;
      if (a[k] < 0.02) { a[k] = 0; f.pebbleC[k] = 0; }
    }
}
/** On a path (or a thick bed of pebbles) at this point: sowing is refused there and plants are cleared. */
export const onPath = (f: EnvField, x: number, z: number) => (!!f.path && sampleField(f.path, x, z) > 0.5) || (!!f.pebble && sampleField(f.pebble, x, z) > 0.5);

/** Channel dab: a narrow soft line piece (0 – 1), or rubbed out with a negative amount. */
export function paintChannel(a: Float32Array, x: number, z: number, radius: number, amount: number) {
  const cx = cell(x), cz = cell(z), rc = Math.max(0.6, (radius / (2 * GROUND_HALF)) * FIELD_N);
  for (let j = Math.max(0, Math.floor(cz - rc)); j <= Math.min(FIELD_N - 1, Math.ceil(cz + rc)); j++)
    for (let i = Math.max(0, Math.floor(cx - rc)); i <= Math.min(FIELD_N - 1, Math.ceil(cx + rc)); i++) {
      const d = Math.hypot(i - cx, j - cz) / rc;
      if (d >= 1) continue;
      const k = j * FIELD_N + i;
      a[k] = Math.max(0, Math.min(1, a[k] + amount * (1 - d * d)));
    }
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
/** What the garden's shapes do to the ground around them (Shape tool phase 2, 2026-12-12; garden/shapeEffects.ts
 *  fills it whenever the shapes, the pebbles, the sun or the wind move): sun added or taken (shade, a rock's warm
 *  side), water added (under and beside stones and pebbles), and how much of the wind gets through (1 = all; less in
 *  the lee of a wall or rock). Not saved: it is worked out again from the shapes. */
export const shapeFx = { sun: new Float32Array(FIELD_N * FIELD_N), water: new Float32Array(FIELD_N * FIELD_N), shelter: new Float32Array(FIELD_N * FIELD_N).fill(1), any: false };
/** Sun here: painted plus what the shapes do. */
export const sunAt = (f: EnvField, x: number, z: number) => sampleField(f.sun, x, z) + (shapeFx.any ? sampleField(shapeFx.sun, x, z) : 0);
/** Water here: painted plus what the stones and pebbles keep. */
export const waterAt = (f: EnvField, x: number, z: number) => sampleField(f.water, x, z) + (shapeFx.any ? sampleField(shapeFx.water, x, z) : 0);

export function windAt(env: { wind: number; windDir: number }, f: EnvField, x: number, z: number): { wind: number; windDir: number } {
  const w = windRaw(env, f, x, z);
  if (!shapeFx.any) return w;
  const k = sampleField(shapeFx.shelter, x, z);
  return Math.abs(k - 1) < 0.005 ? w : { wind: Math.round(Math.min(100, w.wind * k)), windDir: w.windDir };
}
function windRaw(env: { wind: number; windDir: number }, f: EnvField, x: number, z: number): { wind: number; windDir: number } {
  const lx = sampleField(f.windX, x, z), lz = sampleField(f.windZ, x, z);
  if (Math.abs(lx) + Math.abs(lz) < 0.5) return { wind: env.wind, windDir: env.windDir };
  // Where it was painted the painted wind leads ("it blows the way you draw"): the global wind fades out as the
  // painted one reaches 50, instead of the two cancelling out when drawn against it.
  const a = (env.windDir * Math.PI) / 180, keep = Math.max(0, 1 - Math.hypot(lx, lz) / 50);
  const wx = Math.cos(a) * env.wind * keep + lx, wz = Math.sin(a) * env.wind * keep + lz;
  // whole numbers, so a stroke elsewhere doesn't re-render a plant
  return { wind: Math.round(Math.min(100, Math.hypot(wx, wz))), windDir: Math.round(((Math.atan2(wz, wx) * 180) / Math.PI + 360) % 360) };
}
