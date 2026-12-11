// Environment 环境 (Digital Garden global settings): sun 阳光, irrigation 灌溉 and wind 风, each 0 – 100 on the same
// scales as a plant's needs (taxonomy.ts needsOf: sun / water min · optimum · max, wind tolerance). How well a plant
// fits the garden sets how long it lives: at its optimum it lives its family's full life (CLASS_TIMING), toward the
// ends of its range a little less, outside it much less, and far outside it dies young — before it can flower.
// So the same garden suits some families and starves others: a cactus thrives in strong sun with little water, a
// fern wilts there. Pure logic, no three.js.
import type { GrowthTiming, PlantLook } from "./spec";
import { suitOf, type EnvResponse } from "./response";
import type { PlantNeeds, Range3 } from "./taxonomy";

export interface Environment {
  sun: number; // 0 – 100
  water: number; // irrigation 0 – 100
  wind: number; // 0 – 100
  sunDir: number; // 0 – 360°, compass direction the sun shines from (world x = cos, z = sin)
  windDir: number; // 0 – 360°, compass direction the wind blows toward (world x = cos, z = sin)
}

/** 50 = the plant exactly as designed (owner, 2026-12-09: the environment shapes plants, docs/DECISIONS.md). */
export const ENV_DEFAULT: Environment = { sun: 50, water: 50, wind: 50, sunDir: 135, windDir: 40 };

// ── Environment as a drawing tool (owner, 2026-12-09) ──────────────────────────────────────────────────────────
// Sun, Water and Wind no longer decide how long a plant lives: they change how it looks. 50 = as designed; toward 0
// or 100 the plant moves away from the design. Every effect is a per-plant number (sizes, angles, the stem curve,
// a colour saturation), so plants of a kind keep sharing their geometry and materials.

/** −1 at 0, 0 at 50, +1 at 100. */
const k = (v: number) => Math.max(-1, Math.min(1, (v - 50) / 50));

/**
 * How far each effect goes: [at 0, at 100] (1 = as designed at 50). Tuned 2026-12-09 (owner: "tune the ranges"):
 * the first version reached 2× height with 1.8× as many organs, so a wet, sunny bed became a wall of foliage;
 * now the ends stay readable as the same plant, and the middle of the slider still changes it clearly.
 */
export const RANGES = {
  height: [0.6, 1.6], // water: stem length
  thick: [0.6, 1.5], // water: stem thickness
  leaf: [0.7, 1.35], // water (60 %) and sun (40 %): leaf size
  flower: [0.7, 1.4], // sun (75 %) and water (25 %): flower and bud size
  open: [0.55, 1], // sun: how open the flowers are
  vigor: [0.45, 1.6], // sun (80 %) and water (20 %): how many leaves, flowers, buds and branches
} as const;

/** How far a change in suitability moves the look (−1 … 1): from a plant's optimum to far out of its range is about
 *  1.8 × the suitability difference (tuned so 25 and 0 still differ), so far-off ends reach the RANGES. */
const SUIT_GAIN = 1.8;
/** Most the sun pulls a stem toward it (°, at sun 100) and the wind pushes it downwind (°, at wind 100). */
const SUN_LEAN = 22, WIND_LEAN = 32;
/** How much sway the wind gives (plant animation wind amount at wind 100). */
const WIND_SWAY = 0.7;

/** Sway amount for the plants' wind animation (0 – WIND_SWAY). */
export const swayOf = (env: Environment) => (Math.max(0, Math.min(100, env.wind)) / 100) * WIND_SWAY;
/** Colour saturation of the plants: 0.55 (no sun) – 1 (50) – 1.45 (full sun). */
export const saturationOf = (env: Environment) => 1 + 0.45 * k(env.sun);

/**
 * How the environment shapes one plant. `rot` = its turn about Y (radians), so world directions (sun, wind) are
 * turned into the plant's own space: an angle a in the world is a + rot in the plant (three's Y rotation).
 */
/** resp: how strongly this plant responds (plant/response.ts); missing = 1 for all, as before. */
export function lookOf(env: Environment, rot: number, local?: { sun: number; water: number }, resp?: EnvResponse): PlantLook {
  // Local brushes (garden/envField.ts) add to the global sun and water where they were painted.
  const sun = Math.max(0, Math.min(100, env.sun + (local?.sun ?? 0)));
  const water = Math.max(0, Math.min(100, env.water + (local?.water ?? 0)));
  const cl = (x: number) => Math.max(-1, Math.min(1, x));
  // Lushness from how well the level suits this plant (optimum-range curves, plant/response.ts, 2026-12-10): toward
  // its optimum it grows lusher, beyond its range smaller and sparser. Measured against 50, so at 50 every plant is
  // as designed. Without a response (Builder, Lab): the old straight line, more sun / water = lusher.
  const lush = (v: number, opt: number, range: number) => cl(SUIT_GAIN * (suitOf(v, opt, range) - suitOf(50, opt, range)));
  const ks = resp ? lush(sun, resp.sunOpt, resp.sunRange) : k(sun);
  const kw = resp ? lush(water, resp.waterOpt, resp.waterRange) : k(water);
  const turn = resp?.turn ?? 1, flex = resp?.flex ?? 1;
  // stem lean: pulled toward the sun, pushed downwind (a 2D sum of the two, in degrees)
  const sunA = (env.sunDir * Math.PI) / 180, windA = (env.windDir * Math.PI) / 180;
  const sunAmt = (sun / 100) * SUN_LEAN * turn, windAmt = (Math.max(0, env.wind) / 100) * WIND_LEAN * flex;
  const lx = Math.cos(sunA) * sunAmt + Math.cos(windA) * windAmt;
  const lz = Math.sin(sunA) * sunAmt + Math.sin(windA) * windAmt;
  const toLocal = (a: number) => (((a + rot) * 180) / Math.PI + 720) % 360;
  const r = (key: keyof typeof RANGES, x: number) => {
    const [lo, hi] = RANGES[key];
    return x < 0 ? 1 + (1 - lo) * x : 1 + (hi - 1) * x; // lo at 0, 1 at 50, hi at 100
  };
  // each effect mixes its main driver with a little of the other (weights add up to 1, so 0 / 100 hit lo / hi)
  const both = (main: number, other: number, w: number) => Math.max(-1, Math.min(1, main * (1 - w) + other * w));
  // Shade avoidance (2026-12-11, owner's research): too little sun for this plant makes it stretch, taller and
  // thinner (with fewer branches and flowers through vigor), rather than just smaller. Sun lovers stretch most,
  // shade plants hardly at all (by its sun optimum).
  const shade = Math.max(0, -ks) * Math.max(0.3, Math.min(1.2, (resp?.sunOpt ?? 60) / 70));
  // Wind over time (thigmomorphogenesis): steady wind keeps a plant lower with smaller leaves and a sturdier stem;
  // stiff plants thicken more, flexible ones (high flex) bend instead.
  const gust = Math.max(0, (env.wind - 50) / 50);
  const stiff = Math.max(0.6, Math.min(1.5, 1 / flex));
  return {
    flower: r("flower", both(ks, kw, 0.25)),
    open: Math.min(1, r("open", k(sun))), // how open the flowers are follows the light itself
    leaf: r("leaf", both(kw, ks, 0.4)) * (1 - 0.12 * gust),
    thick: r("thick", kw) * (1 - 0.2 * shade) * (1 + 0.2 * gust * stiff),
    height: r("height", kw) * (1 + 0.3 * shade) * (1 - 0.15 * gust),
    leafDroop: -kw * 25,
    lean: Math.min(60, Math.hypot(lx, lz)),
    leanDir: toLocal(Math.atan2(lz, lx)),
    sunDir: toLocal(sunA),
    face: Math.min(1, (sun / 100) * 0.6 * turn),
    // Phototropism in the branches: the stronger the light and the more it tracks the sun, the more new shoots aim at it
    toLight: Math.min(1, (sun / 100) * 0.8 * turn),
    vigor: r("vigor", both(ks, kw, 0.2)),
    // Bud drop (water stress): a dry plant sheds buds before they open, down to 30 % kept when far too dry
    buds: kw < 0 ? 1 + 0.7 * kw : 1,
  };
}

/**
 * Crowding (care as the picture, layer 2, 2026-12-10): a hemmed-in plant (crowd 1 = about one neighbour on top of it,
 * see garden/gardenStore.ts crowdMap) grows weak: smaller and fewer flowers, thinner, a little taller (reaching for
 * light), leaves smaller. Thinning its neighbours gives the look back. Capped at crowd 1.5.
 */
export function crowdLook(look: PlantLook, crowd: number): PlantLook {
  const c = Math.max(0, Math.min(1.5, crowd));
  if (!c) return look;
  return {
    ...look,
    flower: look.flower * (1 - 0.3 * c),
    vigor: look.vigor * (1 - 0.35 * c),
    thick: look.thick * (1 - 0.3 * c),
    leaf: look.leaf * (1 - 0.2 * c),
    height: look.height * (1 + 0.1 * c),
    leafDroop: look.leafDroop + 8 * c,
  };
}

/**
 * Nutrients (Ecosystem design §4, 2026-12-10): `nutr` = the soil where it stands, 0 – 100 (50 = a fresh bed). Poor
 * soil: smaller and fewer flowers, fewer leaves, a little shorter, paler leaves are left to the color system; rich
 * soil: a little more of each.
 */
export function nutrientLook(look: PlantLook, nutr: number): PlantLook {
  const k = Math.max(-1, Math.min(1, (nutr - 50) / 50));
  if (!k) return look;
  const f = (down: number, up: number) => 1 + (k < 0 ? down : up) * k;
  return { ...look, flower: look.flower * f(0.4, 0.2), vigor: look.vigor * f(0.45, 0.25), leaf: look.leaf * f(0.2, 0.1), height: look.height * f(0.15, 0.08) };
}

/** 1 at the optimum, 0.8 at the min / max, falling to 0 at 30 beyond them. */
export function rangeFit(r: Range3, v: number): number {
  const [lo, opt, hi] = r;
  if (v >= lo && v <= opt) return 1 - 0.2 * ((opt - v) / Math.max(1, opt - lo));
  if (v > opt && v <= hi) return 1 - 0.2 * ((v - opt) / Math.max(1, hi - opt));
  const out = v < lo ? lo - v : v - hi;
  return 0.8 * Math.max(0, 1 - out / 30);
}

/** 1 up to the plant's wind tolerance, falling to 0 at 50 beyond it. */
export function windFit(tolerance: number, v: number): number {
  return v <= tolerance ? 1 : Math.max(0, 1 - (v - tolerance) / 50);
}

export interface Fit {
  /** Lifespan multiplier, 0.1 – 1. */
  life: number;
  sun: number;
  water: number;
  wind: number;
  /** What holds it back, short Chinese / English notes (empty when it is happy). */
  notes: string[];
}

export function fitOf(needs: PlantNeeds, env: Environment): Fit {
  const sun = rangeFit(needs.sun, env.sun);
  const water = rangeFit(needs.water, env.water);
  const wind = windFit(needs.wind, env.wind);
  const notes: string[] = [];
  if (sun < 0.8) notes.push(env.sun < needs.sun[0] ? "阳光不足 too dark" : "阳光太强 too sunny");
  if (water < 0.8) notes.push(env.water < needs.water[0] ? "缺水 too dry" : "水太多 too wet");
  if (wind < 0.8) notes.push("风太大 too windy");
  return { life: Math.max(0.1, sun * water * wind), sun, water, wind, notes };
}

/**
 * The family timing in this garden. Garden plants live longer (owner, 2026-12-09: "let them live longer"):
 *   - each flower stays open GARDEN_BLOOM× as long, and the life is lengthened by the same number of days, so the
 *     plant spends the extra time in flower;
 *   - the fit shortens the life more gently than before: 40 % of the life is kept whatever the garden, the other
 *     60 % scales with the fit (it used to be all of it, so a stressed plant could die at a tenth of its life);
 *   - the decline lasts GARDEN_DECLINE× as long, so yellowing, blowing, withering and dissolving can be seen.
 */
const GARDEN_BLOOM = 1.6;
const GARDEN_DECLINE = 1.3;
export function timingIn(t: GrowthTiming, fit: Fit): GrowthTiming {
  const bloom = t.bloom * GARDEN_BLOOM;
  const keep = 0.4 + 0.6 * fit.life;
  return { ...t, bloom, life: (t.life + bloom - t.bloom) * keep, decline: t.decline * GARDEN_DECLINE * (0.5 + 0.5 * fit.life) };
}

// ── Variation 个体差异 (Ecosystem design §6 Chance, 2026-12-10) ────────────────────────────────────────────────────
// Plants of one kind differ a little, each in its own way: how tall, how big and how many flowers, leaf size, stem
// thickness, how its leaves hang, and when it flowers. The genes come from the plant's id, so a plant is the same
// every time the garden opens and nothing more is saved.
export interface Genes {
  height: number;
  flower: number;
  vigor: number;
  leaf: number;
  thick: number;
  droop: number; // ° added
  /** × the days before it flowers (germinate, vegetative, bud): < 1 flowers early, > 1 late. */
  pace: number;
  /** × its whole life and its decline: some plants live longer (2026-12-10). */
  life: number;
  open: number; // × how open its flowers are
  lean: number; // ° of lean of its own, toward leanDir
  leanDir: number; // °
  /** Colour (2026-12-10): brightness (−… +) and warm / cool shift (−1 cool … 1 warm) of the whole plant. */
  tint: number;
  hue: number;
  /** How well it blooms (2026-12-10: "not every plant reaches its most beautiful"), 0 – 1: most near 1, about a
   *  quarter clearly short of it, one in twenty poor (few, small, half-open, faded flowers). */
  bloom: number;
}
const unit = (id: number, k: number) => {
  // a small integer hash → 0 … 1
  let h = (id * 374761393 + k * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
/** −1 … 1, bunched toward 0 (most plants are near the norm, a few stand out). */
const spread = (id: number, k: number) => (unit(id, k) + unit(id, k + 50) - 1);
export function genesOf(id: number): Genes {
  // Wider since 2026-12-10 (owner: "more individual variation, every parameter random"); was height ±0.2,
  // flower ±0.16, vigor ±0.35, leaf / thick ±0.12, droop ±8°, pace ±0.18.
  return {
    height: 1 + 0.38 * spread(id, 1),
    flower: 1 + 0.3 * spread(id, 2),
    vigor: 1 + 0.5 * spread(id, 3),
    leaf: 1 + 0.28 * spread(id, 4),
    thick: 1 + 0.28 * spread(id, 5),
    droop: 16 * spread(id, 6),
    pace: 1 + 0.35 * spread(id, 7),
    life: 1 + 0.25 * spread(id, 8),
    open: 1 + 0.15 * spread(id, 9),
    lean: 9 * Math.abs(spread(id, 10)),
    leanDir: 360 * unit(id, 11),
    tint: 0.16 * spread(id, 12),
    hue: spread(id, 13),
    bloom: unit(id, 14) ** 0.4,
  };
}
export function variedLook(look: PlantLook, g: Genes): PlantLook {
  // its own lean added to the sun / wind lean (as vectors)
  const a = (look.leanDir * Math.PI) / 180, b = (g.leanDir * Math.PI) / 180;
  const lx = look.lean * Math.cos(a) + g.lean * Math.cos(b), lz = look.lean * Math.sin(a) + g.lean * Math.sin(b);
  return {
    ...look,
    height: look.height * g.height, flower: look.flower * g.flower, vigor: look.vigor * g.vigor, leaf: look.leaf * g.leaf,
    thick: look.thick * g.thick, leafDroop: look.leafDroop + g.droop, open: look.open * g.open,
    lean: Math.hypot(lx, lz), leanDir: (Math.atan2(lz, lx) * 180) / Math.PI,
    tint: (look.tint ?? 0) + g.tint, hue: (look.hue ?? 0) + g.hue,
  };
}
/** Short of its best bloom (genes.bloom): smaller, fewer, less open flowers, a little faded. 1 = its best. */
export function bloomLook(look: PlantLook, q: number): PlantLook {
  if (q >= 0.98) return look;
  const short = 1 - q;
  return {
    ...look,
    flower: look.flower * (1 - 0.45 * short),
    open: look.open * (1 - 0.4 * short),
    vigor: look.vigor * (1 - 0.35 * short),
    wilt: Math.max(look.wilt ?? 0, 0.3 * Math.max(0, short - 0.4)),
    tint: (look.tint ?? 0) - 0.08 * short,
  };
}
/** Pruned plants come back bushier and a little lower (Ecosystem design §7 Prune): per cut, +15 % vigor, −5 % height. */
export function prunedLook(look: PlantLook, cuts: number): PlantLook {
  if (!cuts) return look;
  return { ...look, vigor: look.vigor * (1 + 0.15 * cuts), height: look.height * (1 - 0.05 * cuts) };
}
/** Stress (garden survival, 2026-12-10): from `from` it wilts — leaves hang and shrink, colours dry toward brown,
 *  flowers get smaller — and from 0.6 it makes fewer flowers and buds. */
export function stressedLook(look: PlantLook, stress: number, from = 0.3): PlantLook {
  const w = Math.max(0, Math.min(1, (stress - from) / (1 - from)));
  if (!w) return look;
  const few = Math.max(0, Math.min(1, (stress - 0.6) / 0.4));
  return { ...look, wilt: Math.max(look.wilt ?? 0, w), leafDroop: look.leafDroop + 28 * w, leaf: look.leaf * (1 - 0.2 * w), flower: look.flower * (1 - 0.3 * w), vigor: look.vigor * (1 - 0.6 * few) };
}
/** Flowers earlier or later in the same life: only the days before flowering change (its life and end stay put). */
export function variedTiming(t: GrowthTiming, g: Genes): GrowthTiming {
  // its whole life stretches too (kept past flowering: a plant never dies before it has flowered)
  const F = (t.germinate + t.vegetative + t.bud) * g.pace;
  return { ...t, germinate: t.germinate * g.pace, vegetative: t.vegetative * g.pace, bud: t.bud * g.pace, life: Math.max(F + t.flowering, t.life * g.life), decline: t.decline * g.life };
}
