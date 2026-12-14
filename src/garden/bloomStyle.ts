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

// ── Styling follows the life cycle (owner, 2026-12-10, "stage 4", the professor's Austerity & Bloom) ──────────────
// Construct designs the plant's full visual potential; in the garden it shows a share of it by life stage instead
// of all or nothing: Seed 0 %, Germinating 5 %, Seedling 10 %, Leafy growth 30 %, Budding 50 %, Flowering 100 %,
// Fruiting 70 %, Declining 20 %, Dead 5 %. The share scales the texture, gradient, saturation, effects and detail
// (styledParts). Each step is a look change, so it coats the plant from the flower down (GardenView fade).
const SHARE = { seed: 0, germinating: 0.05, seedling: 0.1, leafy: 0.3, budding: 0.5, flowering: 1, fruiting: 0.7, declining: 0.2, dead: 0.05 };
/** How much of its Styling the plant shows at this age (days since sowing), 0 – 1. */
export function styleShare(t: GrowthTiming, age: number): number {
  const E = t.germinate, F = E + t.vegetative;
  if (age < E * 0.3) return SHARE.seed;
  if (age < E) return SHARE.germinating;
  if (age < E + t.vegetative * 0.25) return SHARE.seedling;
  if (age < F - t.bud) return SHARE.leafy;
  if (age < F) return SHARE.budding;
  if (age < F + t.flowering + t.open + t.bloom && age < t.life) return SHARE.flowering;
  if (age < t.life) return SHARE.fruiting;
  if (age < t.life + t.decline) return SHARE.declining;
  return SHARE.dead;
}

const mixHex = (a: string, b: string, k: number) => {
  const p = (h: string) => { const n = parseInt(h.replace("#", "").slice(0, 6).padEnd(6, "0"), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
  const x = p(a), y = p(b);
  return "#" + x.map((v, i) => Math.round(v + (y[i] - v) * k).toString(16).padStart(2, "0")).join("");
};
const shares = new WeakMap<PlantSpec["parts"], Map<string, PlantSpec["parts"]>>();
/** Sun brings the Styling out part by part (owner, 2026-12-11: "有 sun 之后会让他从原来没有任何 style texture 的植物到
 *  这种非常美丽的 visual end states … 一半一半"): the flower first, then its heart and bud cups, the fruit, the leaves,
 *  last the stem. Each part's window of the sun share (0 – 1): below it plain, above it all of its Styling. So at
 *  half sun the flowers are fully styled over plain leaves and stem, a half-and-half plant. */
const SUN_ORDER: Record<PartName, [number, number]> = {
  petals: [0, 0.35], center: [0.1, 0.45], sepals: [0.2, 0.55], fruit: [0.3, 0.65], leaves: [0.45, 0.85], stem: [0.6, 1],
};
const partSun = (name: PartName, sun: number) => {
  const [a, b] = SUN_ORDER[name];
  const t = Math.max(0, Math.min(1, (sun - a) / (b - a)));
  return t * t * (3 - 2 * t); // slow in, slow out
};
/** The parts showing `k` (0 – 1) of their Styling: 1 = as designed, 0 = the quiet look (cached per parts, k and sun,
 *  so plants of a kind at the same stage share batches). Between: an effect or drawn look of its own shows from 50 %
 *  (below, the part is Natural with its own settings); pattern, glow, edge, light map, shine and the like are scaled
 *  by k; saturation drops to 55 % at 0; gradient colors move toward the main color; Mix B shows from 70 %.
 *  `sun` (0 – 1, optional): the sun it was given brings the Styling out part by part (SUN_ORDER), times `k`. */
export function styledParts(parts: PlantSpec["parts"], k: number, sun?: number): PlantSpec["parts"] {
  if (k >= 1 && (sun === undefined || sun >= 1)) return parts;
  // 0 too goes the general way (not quietParts), so a seed is as muted as a sprout at 5 %, with no jump between
  let byK = shares.get(parts);
  if (!byK) shares.set(parts, (byK = new Map()));
  const key = `${k}|${sun ?? "-"}`;
  let out = byK.get(key);
  if (out) return out;
  out = { ...parts };
  for (const name of Object.keys(parts) as PartName[]) {
    const p = parts[name], d = DEFAULT_SPEC.parts[name];
    const kp = sun === undefined ? k : k * partSun(name, sun);
    if (kp >= 1) continue; // as designed
    const m = p.material;
    const own = m.type === "natural" || kp >= 0.5;
    const base = own ? m : { ...d.material, ...pickNatural(m) };
    const s = (v: number | undefined) => (v ?? 0) * kp;
    const material = {
      ...base,
      type: own ? m.type : "natural",
      pattern: { ...base.pattern, amount: base.pattern.amount * kp, bump: base.pattern.bump * kp, holes: base.pattern.holes * kp, glow: base.pattern.glow * kp },
      // the pattern (scene/field.ts) comes in with the rest; at 0 it is not drawn at all
      field: base.field && kp > 0 ? { ...base.field, color: base.field.color * kp, relief: base.field.relief * kp, gloss: base.field.gloss * kp, metal: base.field.metal * kp, glow: base.field.glow * kp, holes: base.field.holes * kp } : undefined,
      glow: s(base.glow), edgeFade: s(base.edgeFade), outline: s(base.outline), grain: s(base.grain), glitchFx: s(base.glitchFx),
      lightMap: s(base.lightMap), sheen: base.sheen * kp, iridescence: base.iridescence * kp, metal: s(base.metal),
      // the player's own colors stay at full strength (owner, 2026-12-12: "not all yellow"): plain sets aside only the
      // special looks (effects, patterns, glow, sheen, the second material), never the colors chosen in Construct
      saturation: base.saturation ?? 1,
      contrast: 1 + ((base.contrast ?? 1) - 1) * kp,
      plain: kp < 0.5, // the global Drawing comes with the part's own looks, from 50 %
    } as typeof m;
    (out as Record<string, unknown>)[name] = { ...p, material, mix: { ...p.mix, on: p.mix.on && kp >= 0.7 } };
  }
  byK.set(key, out);
  return out;
}
/** The Natural settings a part keeps when its own effect / look is set aside (below 50 %). */
function pickNatural(m: PlantSpec["parts"][PartName]["material"]) {
  const { pattern, field, gloss, translucency, sheen, sheenColor, iridescence, glow, saturation, contrast, lightMap, mapColors, edgeFade, outline, grain, glitchFx, metal } = m;
  return { pattern, field, gloss, translucency, sheen, sheenColor, iridescence, glow, saturation, contrast, lightMap, mapColors, edgeFade, outline, grain, glitchFx, metal };
}
