// #pattern: variations of a field at a chosen distance. 0 = the same, 1 = anything. Below one half only numbers move; above
// it the generator, the palette and what the pattern drives may change too (owner's plan: one Variation slider, locks).
import { FIELD_TYPES, calm, type FieldSpec } from "../scene/field";
import { randomRamp } from "../plant/randomRamp";
import * as THREE from "three";

export interface SurfaceSpec { gloss: number; metal: number; glass: number; iridescence: number; sheen: number }
export interface Style { field: FieldSpec; surface: SurfaceSpec; /** vary() gave it a new palette */ fresh?: boolean }
export type Lock = "pattern" | "color" | "drives" | "surface";

const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const RANGE: Partial<Record<keyof FieldSpec, [number, number, number]>> = { // low, high, and how much the low end is favoured
  scale: [1.5, 12, 1.5], shape: [0, 1, 1], random: [0, 1, 0.7], distort: [0, 1, 1.4], detail: [0, 0.8, 1.8], stretch: [0, 1, 2], direction: [-90, 90, 1], layers: [1, 4.5, 2.5], coverage: [0.2, 0.8, 1], softness: [0, 1, 1.3],
};
const DRIVES = ["relief", "gloss", "metal", "glow", "holes"] as const;

/** The same colors, turned and shaded a little. */
export function nudge(ramp: string[], amount: number) {
  const turn = rnd(-0.5, 0.5) * amount;
  return ramp.map((c) => "#" + new THREE.Color(c).offsetHSL(turn, rnd(-0.3, 0.3) * amount, rnd(-0.25, 0.25) * amount).getHexString());
}

export function vary({ field, surface }: Style, amount: number, locks: Lock[]): Style {
  const f = { ...field }, s = { ...surface }, jump = Math.random() < Math.max(0, amount - 0.5) * 2;
  if (!locks.includes("pattern")) {
    for (const [k, [lo, hi, low]] of Object.entries(RANGE) as [keyof typeof RANGE, [number, number, number]][]) {
      const to = lo + Math.random() ** low * (hi - lo);
      (f as Record<string, unknown>)[k] = (field[k] as number) + (to - (field[k] as number)) * amount;
    }
    if (f.layers < 1.3) f.layers = 1;
    if (jump) { f.type = FIELD_TYPES[Math.floor(Math.random() * 4)]; f.steps = Math.random() < 0.25 ? Math.floor(rnd(2, 6)) : 0; }
    if (amount > 0) f.seed = Math.round(rnd(0, 100));
  }
  if (!locks.includes("color")) f.ramp = jump ? randomRamp(Math.floor(rnd(2, 5.99))) : nudge(field.ramp, amount);
  if (!locks.includes("drives")) {
    if (jump) {
      f.color = Math.random() < 0.85 ? 1 : rnd(0.2, 0.7);
      for (const k of DRIVES) f[k] = 0;
      for (let i = Math.floor(rnd(0, 3)); i > 0; i--) { const k = DRIVES[Math.floor(Math.random() ** 1.3 * 5)]; f[k] = k === "holes" ? rnd(0.3, 0.6) : rnd(0.4, 1); }
    } else for (const k of [...DRIVES, "color"] as const) if (field[k] > 0) f[k] = THREE.MathUtils.clamp(field[k] + rnd(-0.5, 0.5) * amount, 0.05, 1);
  }
  if (!locks.includes("surface")) {
    s.gloss = surface.gloss + (rnd(0.05, 1) - surface.gloss) * amount;
    if (jump) { const r = Math.random(); s.metal = r < 0.15 ? rnd(0.5, 1) : 0; s.glass = 0; s.iridescence = r > 0.7 ? rnd(0.4, 1) : 0; s.sheen = r > 0.45 && r < 0.6 ? rnd(0.4, 1) : 0; }
  }
  return { field: calm(f), surface: s, fresh: jump && !locks.includes("color") };
}
