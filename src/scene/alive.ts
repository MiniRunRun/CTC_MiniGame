// Every flower of the player site moves a little (owner, 2026-12-14: "I like the flowers with a slight animation; can all of
// them have their own?"). Until then only flowers saved with Animation → Pattern did. A part without a motion of its own gets
// the pattern motion of its material, slow: Dream's bands drift, Pearl's light turns, a pattern shifts, plain petals breathe.
// Each flower has its own pace, and each part a slightly different one. Worked out when drawn, never saved.
import type { AnimationSpec, PartName, PlantSpec } from "../plant/spec";

/** Switched on by the player site; the Builder and the Lab show exactly what is set there. */
export const alive = { on: false };

const PACES = [0.2, 0.25, 0.3, 0.35, 0.4], OWN: Record<PartName, number> = { stem: 0.8, leaves: 0.9, petals: 1, center: 1.15, sepals: 0.9, fruit: 1 };
const motions = new Map<number, AnimationSpec>(); // the same object for the same speed: plants share materials by it
const motion = (speed: number) => {
  let a = motions.get(speed);
  if (!a) motions.set(speed, (a = { type: "pattern", amount: 1, glitchBlock: 0.4, speed, soft: true }));
  return a;
};
type Part = PlantSpec["parts"][PartName];
const moved = new WeakMap<Part, Map<number, Part>>();

export function withLife(spec: PlantSpec): PlantSpec {
  if (!alive.on) return spec;
  const { petals, leaves, stem } = spec.parts;
  const own = Math.abs(Math.sin(petals.shape.count * 12.9898 + leaves.shape.count * 7.233 + stem.shape.length * 37.719) * 43758.5453) % 1;
  const pace = PACES[Math.floor(own * PACES.length)];
  const parts = { ...spec.parts } as Record<PartName, Part>;
  for (const p of Object.keys(parts) as PartName[]) {
    const part = parts[p];
    if (part.animation.type !== "none") continue;
    const speed = Math.round(pace * OWN[p] * (part.material.type === "glitch" ? 0.4 : 1) * 1000) / 1000; // Glitch jumps, so it jumps seldom
    let known = moved.get(part);
    if (!known) moved.set(part, (known = new Map()));
    let out = known.get(speed);
    if (!out) known.set(speed, (out = { ...part, animation: motion(speed) } as Part));
    parts[p] = out;
  }
  return { ...spec, parts: parts as PlantSpec["parts"] };
}
