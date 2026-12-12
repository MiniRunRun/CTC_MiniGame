// Randomize 随机形态 (Plant Type section): a new plant of the SAME family (科) as the current one.
// Start from the family's preset (taxonomy.ts), jitter every number of every part's shape (sizes, counts, angles,
// bend, spread…) and the flower count, keep the family's kind-of-shape choices (leaf shape, arrangement, center
// type, architecture…), then check with classify(): the result must still be closest to that family, or it is
// thrown away and tried again with less jitter. Colors, materials, animation, scene and growth stay as they are.
import { shapesOf, type BuildSpec, type PlantSpec, type PartName } from "./spec";
import { sampleProfile } from "./profile";
import type { LeafPose } from "./leafPose";
import type { FlowerHabit } from "./habit";
import { classify, type ClassId } from "./taxonomy";
import { CLASSES } from "./taxonomy";

const PARTS: PartName[] = ["stem", "leaves", "petals", "center", "sepals", "fruit"];
/** Whole numbers. */
const INTS = new Set(["count", "layers", "branches", "density", "budCount", "flowers"]);
/** Angles in degrees: jittered by ± degrees instead of ± percent (0 stays possible). */
const DEGREES: Record<string, number> = { lean: 10, angle: 18, spread: 18 };
/** Signed / small values: jittered by ± this much. */
const ADD: Record<string, number> = { curvature: 0.2, bend: 0.15, curve: 0.2, hang: 0.2 };
/** Kept as they are (colors and drawn outlines come from the current plant). */
const KEEP_CURRENT = new Set(["color", "huskColor"]);

const rnd = (a: number) => (Math.random() * 2 - 1) * a;

function jitterShape(base: Record<string, unknown>, current: Record<string, unknown>, amp: number): Record<string, unknown> {
  const out: Record<string, unknown> = { ...base };
  for (const [k, v] of Object.entries(base)) {
    if (KEEP_CURRENT.has(k) || Array.isArray(v)) {
      out[k] = current[k] ?? v;
      continue;
    }
    if (typeof v !== "number") continue; // kind-of-shape choices stay the family's
    if (k === "leanDirection") out[k] = Math.random() * 360;
    else if (k in DEGREES) out[k] = Math.max(0, v + rnd(DEGREES[k] * amp * 3));
    else if (k in ADD) out[k] = v + rnd(ADD[k] * amp * 3);
    else if (v === 0) out[k] = 0; // "none" stays none: a leafless cactus keeps no leaves, no fruit stays no fruit
    else {
      const x = v * (1 + rnd(amp));
      out[k] = INTS.has(k) ? Math.max(1, Math.round(x)) : Math.max(v * 0.3, x);
    }
  }
  return out;
}

/** The family the plant is closest to now. */
export function familyOf(spec: PlantSpec): ClassId {
  return classify(shapesOf(spec))[0].cls.id;
}

/** A random plant of `family` (default: the current plant's family), with the current plant's looks. */
export function randomizeInFamily(spec: PlantSpec, family: ClassId = familyOf(spec)): PlantSpec {
  const cls = CLASSES.find((c) => c.id === family)!;
  const base = cls.preset;
  for (let tries = 0; tries < 40; tries++) {
    const amp = 0.35 * (1 - tries / 45); // less jitter after each miss
    const parts = { ...spec.parts };
    for (const part of PARTS) {
      const shape = jitterShape(base.parts[part].shape as never, spec.parts[part].shape as never, amp);
      parts[part] = { ...parts[part], shape } as never;
    }
    const flowers = base.architecture.flowers;
    const next: PlantSpec = {
      ...spec,
      parts,
      architecture: { ...base.architecture, flowers: Math.max(1, Math.round(flowers * (1 + rnd(amp)))) },
    };
    if (familyOf(next) === family) return next;
  }
  // Could not find one that still reads as this family: the family's own preset shapes, with the current looks.
  const parts = { ...spec.parts };
  for (const part of PARTS) parts[part] = { ...parts[part], shape: { ...base.parts[part].shape, color: spec.parts[part].shape.color } } as never;
  return { ...spec, parts, architecture: base.architecture };
}

// ---------------------------------------------------------------------------------------------------------------
// Bold randomize (player editor's Form "Randomizer", owner 2026-12-09: "bolder, every parameter random"): every shape
// setting of every part and the architecture is drawn fresh from its whole range (the ranges in spec.ts), not
// jittered around a family. Kind-of-shape choices (stem / leaf / petal / sepal / bud / fruit shape, arrangement,
// center type, symmetry, stacking, architecture) are random too; hand-drawn shapes are left out (they need a drawing).
// Owner, 2026-12-09 (later): "everything random, choices included: whatever can be randomized is". So also each
// part's Build (Smooth / Pieces / Fused with all its settings), the leaf pose and damage, random hand-drawn outlines
// (a "drawn" shape gets a fresh random drawing), and the flowering habit and way of dying. Colors, materials,
// animation and the scene stay: Styling has its own Randomizer.
const u = (a: number, b: number) => a + Math.random() * (b - a);
/** Skewed toward the low end (k > 1), so huge counts are possible but rarer. */
const lowish = (a: number, b: number, k = 1.8) => a + Math.random() ** k * (b - a);
const int = (a: number, b: number) => Math.floor(u(a, b + 1));
const one = <T,>(xs: readonly T[]): T => xs[Math.floor(Math.random() * xs.length)];
const chance = (p: number) => Math.random() < p;

/** A random hand-drawn outline: zero at base and tip, a smooth bulge with a few random ripples. */
function randomProfile(max = 0.5): number[] {
  const peak = u(0.25, 0.75), p = u(0.4, 1.4), w = u(0.12, max);
  const ripples = Array.from({ length: int(0, 3) }, () => ({ f: u(2, 12), a: u(0.05, 0.35), ph: u(0, 6.28) }));
  return sampleProfile((v) => {
    const env = v <= peak ? (v / peak) ** p : ((1 - v) / (1 - peak)) ** p;
    const rip = ripples.reduce((acc, r) => acc + r.a * Math.sin(v * r.f * Math.PI + r.ph), 0);
    return Math.max(0, Math.min(0.8, w * env * (1 + rip)));
  });
}
/** Any one shape choice, the hand-drawn one included (with a fresh random drawing). */
const shapeOf = <T extends string>(xs: readonly T[]) => one([...xs, "drawn" as T]);
/** `many` = how many copies of the part the plant has (leaves, petals…): pieces on many copies get fewer, smaller
 *  counts and fused is rarer, so a click stays quick to build. */
function randomBuild(cur: BuildSpec, part: PartName, many = 1): BuildSpec {
  const heavy = many > 12;
  const mode = heavy ? one(["smooth", "smooth", "pieces"] as const) : one(["smooth", "smooth", "pieces", "pieces", "fused"] as const);
  const maxCount = part === "stem" ? 60 : Math.max(2, Math.round(240 / Math.max(1, many)));
  return {
    ...cur,
    mode,
    primitive: one(["cube", "sphere", "gem", "cone", "torus", "capsule"] as const),
    count: chance(0.2) ? 1 : Math.round(lowish(2, Math.min(40, maxCount), 2)),
    scale: u(0.3, 1.4),
    width: u(0.1, 1.6),
    thickness: u(0.05, 1.4),
    variation: u(0, 1),
    tilt: u(0, 1),
    align: chance(0.75) ? "follow" : "grid",
    blend: u(0, 1),
    detail: Math.round(u(32, 48)), // kept low so the fused mesh stays quick to build
    flower: part === "petals" && mode === "fused" && chance(0.5),
    stalk: u(0, 0.3),
    stalkWidth: u(0.002, 0.04),
  };
}
const randomPose = (): LeafPose => ({
  arch: u(-1, 1), droop: u(-1, 1), tip: u(-1, 1), side: u(-1, 1), fold: u(0, 1), twist: u(-1, 1), roll: u(-1, 1),
  wave: lowish(0, 1), waves: int(1, 8), asym: u(0, 1), vary: u(0, 1),
});
const randomHabit = (): FlowerHabit => ({
  order: one(["together", "outer", "inner", "spiral", "random"] as const),
  stagger: u(0, 1), cup: u(0, 2), hook: u(0, 2), twist: u(0, 1), turn: chance(0.2) ? 180 : u(0, 90),
  cupHold: u(0, 1), reflex: u(0, 3), drop: u(0, 1),
});

export function randomizeWild(spec: PlantSpec): PlantSpec {
  const p = spec.parts;
  const mode = one(["single", "single", "branched", "branched", "spike", "cluster", "tree", "none", "crown"] as const);
  const flowerless = mode === "none";
  // Crown (big foliage, 2026-12-10): a trunk up to 3.5 m and leaves up to 1.8 m; every other plant stays flower-sized
  const big = mode === "crown";
  const stem = {
    ...p.stem.shape,
    shape: one(["straight", "curved", "spiral"] as const),
    length: big ? u(0.3, 3.5) : u(0.3, 2),
    thickness: big ? u(0.03, 0.16) : lowish(0.005, 0.05),
    bend: u(0, 1),
    lean: lowish(0, 60),
    leanDirection: u(0, 360),
    branches: int(1, 6),
  };
  const leaves = {
    ...p.leaves.shape,
    shape: big ? one(["frond", "paddle", "paddle", "frond", "slender", "oval"] as const) : shapeOf(["heart", "oval", "slender", "serrated", "succulent", "compound"] as const),
    drawn: randomProfile(0.5),
    pose: randomPose(),
    damage: u(0, 1),
    count: big ? int(5, 22) : chance(0.1) ? 0 : Math.round(lowish(2, 60)),
    size: big ? u(0.5, 1.8) : u(0.04, 0.3),
    arrangement: one(["alternate", "opposite", "whorled", "rosette", "crown"] as const),
    angle: u(15, 90),
  };
  const petals = {
    ...p.petals.shape,
    shape: shapeOf(["round", "pointed", "wavy"] as const),
    drawn: randomProfile(0.6),
    count: flowerless ? 0 : chance(0.08) ? 1 : int(3, 24),
    layers: Math.round(lowish(1, 6, 2.2)),
    size: u(0.05, 0.4),
    curvature: u(-1, 1),
    spread: u(10, 120),
    stack: chance(0.35),
    layerGap: u(-0.15, 0.15),
    symmetry: chance(0.2) ? ("bilateral" as const) : ("radial" as const),
  };
  const center = {
    ...p.center.shape,
    type: one(["disc", "column", "stamens"] as const),
    size: u(0.02, 0.25),
    height: lowish(0, 0.15),
    density: Math.round(lowish(5, 400)),
  };
  const sepals = {
    ...p.sepals.shape,
    count: flowerless ? 0 : int(0, 10),
    shape: shapeOf(["pointed", "round", "narrow"] as const),
    budShape: shapeOf(["auto", "orb", "spindle", "taper", "spiral", "pleated", "balloon", "scaled", "droplet", "capped", "sheath", "crown"] as const),
    bud: undefined,
    drawnSepal: randomProfile(0.4),
    drawnBud: randomProfile(0.6),
    budCount: flowerless ? 0 : int(0, 8),
  };
  const fruit = {
    ...p.fruit.shape,
    shape: one(["round", "pepper", "long"] as const),
    count: chance(0.45) ? 0 : int(1, 20),
    size: lowish(0.01, 0.3),
    width: u(0.4, 2.5),
    curve: u(0, 1),
    hang: u(0, 1),
    husk: chance(0.6) ? 0 : u(0.1, 1),
  };
  const flowers = big ? int(1, 14) : int(3, 30);
  // flower heads on the plant, for how heavy a build is
  const blooms = mode === "spike" || mode === "cluster" || mode === "crown" ? flowers : mode === "branched" || mode === "tree" ? stem.branches + 1 : 1;
  return {
    ...spec,
    parts: {
      ...p,
      stem: { ...p.stem, shape: stem, build: randomBuild(p.stem.build, "stem", mode === "tree" ? 8 : stem.branches) },
      leaves: { ...p.leaves, shape: leaves, build: randomBuild(p.leaves.build, "leaves", leaves.count) },
      petals: { ...p.petals, shape: petals, build: randomBuild(p.petals.build, "petals", petals.count * petals.layers * blooms) },
      center: { ...p.center, shape: center, build: randomBuild(p.center.build, "center", blooms) },
      sepals: { ...p.sepals, shape: sepals, build: randomBuild(p.sepals.build, "sepals", (sepals.count + sepals.budCount) * blooms) },
      fruit: { ...p.fruit, shape: fruit, build: randomBuild(p.fruit.build, "fruit", fruit.count) },
    },
    architecture: { ...spec.architecture, mode, flowers, ...(big ? { bunchLength: u(0.05, 1.4), bunchHang: u(0, 1) } : {}) },
    growth: { ...spec.growth, habit: randomHabit(), death: one(["wither", "scatter"] as const) },
  };
}

// ---------------------------------------------------------------------------------------------------------------
// Three strengths (owner, 2026-12-09: "one most conservative, one medium, one most destructive"):
//   mild   = randomizeInFamily: same family, numbers jittered, every choice kept (a cactus stays a cactus)
//   medium = a family's random plant pulled 40% of the way toward a wild one: numbers in between, each choice
//            (shape, arrangement, Build mode, architecture…) switches to the wild one 30% of the time
//   wild   = randomizeWild: everything from its whole range
export type RandomLevel = "mild" | "medium" | "wild";

/** Mix two values of the same shape: numbers lerp by t, other leaves take b with probability p. */
function blend(a: unknown, b: unknown, t: number, p: number): unknown {
  if (typeof a === "number" && typeof b === "number") return a + (b - a) * t;
  if (Array.isArray(a) || Array.isArray(b)) return chance(p) ? b : a;
  if (a && b && typeof a === "object" && typeof b === "object") {
    const out: Record<string, unknown> = { ...(a as Record<string, unknown>) };
    for (const k of Object.keys(b as Record<string, unknown>)) out[k] = k in out ? blend(out[k], (b as Record<string, unknown>)[k], t, p) : chance(p) ? (b as Record<string, unknown>)[k] : undefined;
    return out;
  }
  return chance(p) ? b : a;
}
const INT_KEYS = new Set([...INTS, "waves", "detail"]);
function roundInts(o: unknown): unknown {
  if (!o || typeof o !== "object" || Array.isArray(o)) return o;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(o)) out[k] = typeof v === "number" && INT_KEYS.has(k) ? Math.round(v) : roundInts(v);
  return out;
}

export function randomizeMedium(spec: PlantSpec): PlantSpec {
  const family = CLASSES[Math.floor(Math.random() * CLASSES.length)].id;
  const tame = randomizeInFamily(spec, family);
  const wild = randomizeWild(spec);
  const parts = { ...spec.parts };
  for (const part of PARTS) {
    parts[part] = {
      ...parts[part],
      shape: roundInts(blend(tame.parts[part].shape, wild.parts[part].shape, 0.4, 0.3)),
      build: roundInts(blend(tame.parts[part].build, wild.parts[part].build, 0.4, 0.3)),
    } as never; // colors stay the current plant's: both sides already carry them
  }
  return {
    ...spec,
    parts,
    architecture: roundInts(blend(tame.architecture, wild.architecture, 0.4, 0.3)) as PlantSpec["architecture"],
    growth: { ...spec.growth, habit: chance(0.3) ? wild.growth.habit : spec.growth.habit },
  };
}

export function randomizeLevel(spec: PlantSpec, level: RandomLevel): PlantSpec {
  return level === "mild" ? randomizeInFamily(spec) : level === "medium" ? randomizeMedium(spec) : randomizeWild(spec);
}
