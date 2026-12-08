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
