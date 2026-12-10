// Bloom-only styling (owner's Ecosystem design §8, 2026-12-10; the professor: "very mundane until all of a sudden
// it's this beautiful burst of color"). In the garden a plant wears its quiet look most of its life: every part in
// the plain Realistic material, colored by its own Form colors, no Mix B. Only while it flowers does it put on the
// Styling the player gave it in Construct (Looks, effects, ramps, textures). So the strong looks are a moment, and
// the garden moves between austerity and bloom.
import { DEFAULT_SPEC, type GrowthTiming, type PartName, type PlantSpec } from "../plant/spec";

/** Bloom window, in days since sowing: from a little before the first flower opens (the buds swelling) to the last
 *  flower's end. The same boundaries as the Flowering stage (growth.ts stageOf), started during budding. */
export function inBloom(t: GrowthTiming, age: number): boolean {
  const F = t.germinate + t.vegetative;
  return age >= F - t.bud * 0.5 && age < Math.min(t.life, F + t.flowering + t.open + t.bloom);
}

/** A day inside the bloom window (for warming up the shaders). */
export const bloomDay = (t: GrowthTiming) => t.germinate + t.vegetative + t.open;

const quiet = new WeakMap<PlantSpec["parts"], PlantSpec["parts"]>();
/** The parts in their quiet look: natural material, Form colors, no Mix (cached, so batches are shared). */
export function quietParts(parts: PlantSpec["parts"]): PlantSpec["parts"] {
  let out = quiet.get(parts);
  if (out) return out;
  out = { ...parts };
  for (const k of Object.keys(parts) as PartName[]) {
    const p = parts[k], d = DEFAULT_SPEC.parts[k];
    (out as Record<string, unknown>)[k] = { ...p, material: d.material, color: { ...p.color, by: "part" }, mix: { ...p.mix, on: false } };
  }
  quiet.set(parts, out);
  return out;
}
