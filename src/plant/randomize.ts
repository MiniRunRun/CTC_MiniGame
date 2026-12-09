// Randomize 随机形态 (Plant Type section): a new plant of the SAME family (科) as the current one.
// Start from the family's preset (taxonomy.ts), jitter every number of every part's shape (sizes, counts, angles,
// bend, spread…) and the flower count, keep the family's kind-of-shape choices (leaf shape, arrangement, center
// type, architecture…), then check with classify(): the result must still be closest to that family, or it is
// thrown away and tried again with less jitter. Colors, materials, animation, scene and growth stay as they are.
import { shapesOf, type PlantSpec, type PartName } from "./spec";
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
// Colors, materials, animation, scene and growth stay as they are.
const u = (a: number, b: number) => a + Math.random() * (b - a);
/** Skewed toward the low end (k > 1), so huge counts are possible but rarer. */
const lowish = (a: number, b: number, k = 1.8) => a + Math.random() ** k * (b - a);
const int = (a: number, b: number) => Math.floor(u(a, b + 1));
const one = <T,>(xs: readonly T[]): T => xs[Math.floor(Math.random() * xs.length)];
const chance = (p: number) => Math.random() < p;

export function randomizeWild(spec: PlantSpec): PlantSpec {
  const p = spec.parts;
  const mode = one(["single", "single", "branched", "branched", "spike", "cluster", "tree", "none"] as const);
  const flowerless = mode === "none";
  const stem = {
    ...p.stem.shape,
    shape: one(["straight", "curved", "spiral"] as const),
    length: u(0.3, 2),
    thickness: lowish(0.005, 0.05),
    bend: u(0, 1),
    lean: lowish(0, 60),
    leanDirection: u(0, 360),
    branches: int(1, 6),
  };
  const leaves = {
    ...p.leaves.shape,
    shape: one(["heart", "oval", "slender", "serrated", "succulent", "compound"] as const),
    count: chance(0.1) ? 0 : Math.round(lowish(2, 60)),
    size: u(0.04, 0.3),
    arrangement: one(["alternate", "opposite", "whorled", "rosette", "crown"] as const),
    angle: u(15, 90),
  };
  const petals = {
    ...p.petals.shape,
    shape: one(["round", "pointed", "wavy"] as const),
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
    shape: one(["pointed", "round", "narrow"] as const),
    budShape: one(["round", "oval", "pointed"] as const),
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
  return {
    ...spec,
    parts: {
      ...p,
      stem: { ...p.stem, shape: stem },
      leaves: { ...p.leaves, shape: leaves },
      petals: { ...p.petals, shape: petals },
      center: { ...p.center, shape: center },
      sepals: { ...p.sepals, shape: sepals },
      fruit: { ...p.fruit, shape: fruit },
    },
    architecture: { ...spec.architecture, mode, flowers: int(3, 30) },
  };
}
