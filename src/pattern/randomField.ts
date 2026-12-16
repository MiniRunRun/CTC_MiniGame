// #pattern: variations of a field at a chosen distance. 0 = the same, 1 = anything. Below one half only numbers move; above
// it the generator, the palette and what the pattern drives may change too (owner's plan: one Variation slider, locks).
import { FIELD_TYPES, calm, type FieldSpec } from "../scene/field";
import { randomRamp } from "../plant/randomRamp";
import * as THREE from "three";
import type { WildLook } from "./wildLayer";

export interface SurfaceSpec { gloss: number; metal: number; glass: number; iridescence: number; sheen: number }
export interface Style { field: FieldSpec; surface: SurfaceSpec; /** vary() gave it a new palette */ fresh?: boolean; /** Wild: the Lab's Random look in place of the pattern (wildLayer.ts) */ look?: WildLook }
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

// ---------------------------------------------------------------------------------------------------------------
// Three strengths for the player's Styling (owner, 2026-12-14: "add mild, medium and wild; it is hard to get a plain texture
// now"). Unlike vary(), Mild and Medium do not start from the pattern that is there: a click on Mild is quiet whatever came before.
//   mild    soft, large and pale: two or three close tones of the part's own color, seldom a little relief; never shiny
//   medium  a clear pattern in colors that go together, at most one thing besides color, a calm surface
//   wild    anything (vary at 1)
export type Level = "mild" | "medium" | "wild";
const pick = <T,>(xs: readonly T[]) => xs[Math.floor(Math.random() * xs.length)];
const part = (hi: number) => (Math.random() < 0.5 ? 0 : rnd(0.1, hi)); // half the time none

/** Colors for a part, from its main one. */
export function tones(main: string, level: "mild" | "medium"): string[] {
  const hsl = new THREE.Color(main).getHSL({ h: 0, s: 0, l: 0 }, THREE.SRGBColorSpace), mild = level === "mild";
  const s = mild ? Math.min(0.55, hsl.s) : hsl.s, way = hsl.l > 0.5 ? -1 : 1, turn = mild ? rnd(-0.025, 0.025) : rnd(-0.14, 0.14), step = mild ? rnd(0.05, 0.1) : rnd(0.16, 0.28);
  const at = (k: number) => "#" + new THREE.Color().setHSL((hsl.h + turn * k + 1) % 1, s, THREE.MathUtils.clamp(hsl.l + way * step * k, 0.1, 0.94), THREE.SRGBColorSpace).getHexString();
  return mild ? [at(0), at(1)] : [at(0), at(1), at(2)].slice(0, Math.random() < 0.4 ? 2 : 3);
}

/** `home` = the part's own color, which Mild and Medium keep to. */
export function styleAt(level: Level, style: Style, locks: Lock[], home = style.field.ramp[0]): Style {
  if (level === "wild") return vary(style, 1, locks);
  const mild = level === "mild", f: FieldSpec = { ...style.field }, s = { ...style.surface };
  if (!locks.includes("pattern")) Object.assign(f, mild
    ? { type: pick(["noise", "noise", "noise", "veins", "wave"] as const), scale: rnd(1.2, 3), shape: part(0.4), random: rnd(0.4, 1), distort: part(0.35), detail: part(0.3), stretch: part(0.8), direction: rnd(-30, 30), layers: 1, coverage: rnd(0.35, 0.65), softness: rnd(0.75, 1), steps: 0 }
    : { type: pick(FIELD_TYPES), scale: rnd(2, 6), shape: rnd(0, 1), random: rnd(0.2, 1), distort: part(0.5), detail: part(0.45), stretch: part(0.8), direction: rnd(-60, 60), layers: Math.random() < 0.7 ? 1 : rnd(1.5, 2.2), coverage: rnd(0.3, 0.65), softness: rnd(0.3, 0.8), steps: 0 }, { seed: Math.round(rnd(0, 100)) });
  if (!locks.includes("drives")) {
    f.color = 1;
    for (const k of DRIVES) f[k] = 0;
    if (mild) { if (Math.random() < 0.3) f.relief = rnd(0.1, 0.25); } else if (Math.random() < 0.6) f[pick(["relief", "relief", "gloss"] as const)] = rnd(0.25, 0.6);
  }
  if (!locks.includes("color")) f.ramp = tones(home, level);
  if (!locks.includes("surface")) Object.assign(s, { metal: 0, glass: 0, gloss: mild ? rnd(0.1, 0.4) : rnd(0.2, 0.75), iridescence: !mild && Math.random() < 0.15 ? rnd(0.2, 0.5) : 0, sheen: Math.random() < 0.25 ? rnd(0.2, 0.5) : 0 });
  return { field: calm(f), surface: s };
}
