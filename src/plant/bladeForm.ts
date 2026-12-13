// Natural blade form 自然形态 (owner, 2026-12-12: "make the default plant forms as true to real plants as possible, no
// shortcuts"). A real petal or leaf is never a smooth sheet: it grows unevenly, and the shape comes from where it grew
// more. The parameters here say how each kind of blade deviates from flat; scene/bladeForm.ts does it in the vertex
// shader, every copy (petal, leaf, sepal) with its own seed, and adds the finest relief to the normals.
//
// What the research says, and what each parameter models:
//  · Margin ruffle (ruffle / waves / cascade). A sheet whose edge grows longer than its middle can't stay flat: it
//    buckles into waves along the edge that die away toward the middle within about a wavelength, and smaller waves
//    form on the edge of the larger ones (a buckling cascade). Marder, "The shape of the edge of a leaf" (2003);
//    Sharon, Roman & Swinney, "Geometrically driven wrinkling observed in free plastic sheets and leaves" (PRE 2007).
//    So: three scales of waves, each decaying from the margin at a rate set by its own wavelength, spacing and size
//    varied along the edge, the two edges different, nothing at the base.
//  · Opening by edge growth. In the lily the petals open because their edges grow, not the midrib; the margins ruffle
//    as the petal bends back (Liang & Mahadevan, "Growth, geometry, and mechanics of a blooming lily", PNAS 2011). So
//    the ruffle and the recurve grow with the petal's own openness and stay at full bloom.
//  · Pleats (plicate aestivation): many buds are folded like a fan (morning glory, tomato, squash, crocus tepals carry
//    soft longitudinal folds); the folds are deepest in the bud and relax but remain when open.
//  · Interveinal relief: the tissue between veins bulges while the veins hold it down (savoy cabbage, sage, rose
//    leaves); a monocot's parallel veins give fine ridges along the leaf; a banana's give corrugation across it.
//  · Twist, asymmetry, recurve, arch, undulation: no two blades grow the same; one half is a little wider, the blade
//    turns about its length, the tip rolls back.
// Values are judged from photographs and botanical descriptions of each family; calibrate against the clay check
// (?clay in the address: every part plain white, so only the form shows). Pure data, no three.js.
import type { ClassId } from "./taxonomy";
import type { LeafSpec, PetalSpec, SepalSpec } from "./spec";
import type { LeafPose } from "./leafPose";
import { petalWidth } from "./petal";
import { leafOutline } from "./leaf";
import { sepalWidth } from "./sepal";

export interface BladeForm {
  ruffle: number; // 0 – 1 margin buckling (amplitude of the largest waves, ≈ 7 % of the length at 1)
  waves: number; // 1 – 8 largest waves along one margin
  cascade: number; // 0 – 1 smaller waves riding on the large ones (2.6× and 6.3× as many)
  undulate: number; // 0 – 1 soft rolling of the whole surface
  pleats: number; // 0 – 1 radial folds from the base
  pleatCount: number; // folds across the blade
  recurve: number; // −1 – 1 the outer part rolls back (+) / in (−); petals: grows as it opens
  twist: number; // 0 – 1 turns about its length toward the tip
  asym: number; // 0 – 1 one half wider, the midline bowed
  arch: number; // −1 – 1 lengthwise: domed (+) / dished (−)
  micro: number; // 0 – 1 fine wrinkles and striations (normals only)
  veins: number; // 0 – 1 relief between the veins (leaves) / along the fan veins (petals)
  veinCount: number; // side veins (pinnate) or ribs (parallel)
  // 0 pinnate (net), 1 parallel along the blade (monocots), 2 parallel across (banana); whole-leaf shapes made of
  // parts: 3 leaflets of a frond (a midrib each), 4 succulent (hardly any veins). The leaf look draws the same plan.
  veinMode: 0 | 1 | 2 | 3 | 4;
  toothed?: boolean; // serrated margin: the relief follows the outline without its teeth
  vary: number; // 0 – 1 how much each copy differs
  relief: number; // 0 – 2 extra depth in the shading only (normal map): 1 = shades as if twice as deep
  roll: number; // −1 – 1 the margins roll under (+, revolute: rose, lily) / up and in (−, involute) across the width
}

const F = (ruffle: number, waves: number, cascade: number, undulate: number, pleats: number, pleatCount: number, recurve: number,
  twist: number, asym: number, arch: number, micro: number, veins: number, veinCount: number, veinMode: 0 | 1 | 2, vary: number): BladeForm =>
  ({ ruffle, waves, cascade, undulate, pleats, pleatCount, recurve, twist, asym, arch, micro, veins, veinCount, veinMode, vary, relief: RELIEF, roll: 0 });
// Shading depth on top of the mesh (owner, 2026-12-12: "emphasize the relief with a normal map"). Clay checks:
// 1.2 makes the ruffles and pleats read from across the garden without changing any outline.
const RELIEF = 1.2;

export const FORM_FLAT: BladeForm = { ...F(0, 3, 0, 0, 0, 4, 0, 0, 0, 0, 0, 0, 8, 0, 0), relief: 0 };
const PETAL_DEFAULT = F(0.18, 3, 0.4, 0.35, 0.15, 5, 0.15, 0.15, 0.3, 0, 0.5, 0.5, 22, 1, 0.6);

/** Petals (and tepals) by family. */
export const CLASS_PETAL_FORM: Record<ClassId, BladeForm> = {
  // ray florets: flat straps with 3 – 4 parallel grooves (the ray's veins), a slight twist, tips a little back
  asteraceae: F(0.06, 2, 0.2, 0.2, 0.32, 3, 0.18, 0.28, 0.25, -0.15, 0.45, 0.6, 14, 1, 0.65),
  // rose: cupped, wavy rim that rolls back at the edge, soft dents, uneven halves, velvet crinkle
  rosaceae: F(0.3, 2, 0.45, 0.5, 0.08, 4, 0.35, 0.1, 0.4, 0.15, 0.6, 0.4, 26, 1, 0.65),
  // lily: tips curl right back, ruffled margins (edge growth), a channel down the middle, a little twist
  liliaceae: F(0.36, 3, 0.4, 0.25, 0.22, 2, 0.7, 0.15, 0.25, -0.35, 0.4, 0.5, 18, 1, 0.5),
  // tomato / pepper: plicate star — fan folds between the lobes, tips reflexed
  solanaceae: F(0.12, 2, 0.3, 0.2, 0.6, 5, 0.45, 0.15, 0.25, 0, 0.45, 0.6, 16, 1, 0.5),
  // squash: big crinkly bell, strong veins, wavy rim
  cucurbitaceae: F(0.32, 3, 0.45, 0.35, 0.45, 5, 0.2, 0.1, 0.3, 0, 0.75, 0.7, 20, 1, 0.55),
  // mint / lavender: tiny lipped florets, soft
  lamiaceae: F(0.1, 2, 0.2, 0.25, 0.1, 3, 0.25, 0.1, 0.35, 0, 0.35, 0.35, 12, 1, 0.5),
  // rape / kale: four clawed petals, clear veins, faint wave
  brassicaceae: F(0.12, 2, 0.3, 0.3, 0.15, 4, 0.12, 0.1, 0.25, 0.1, 0.45, 0.6, 18, 1, 0.5),
  // orchid: waxy and smooth, a gentle wave on the rim
  orchidaceae: F(0.22, 4, 0.5, 0.25, 0.05, 2, 0.12, 0.08, 0.2, 0.1, 0.2, 0.25, 20, 1, 0.35),
  // cactus: many satin tepals, a central fold, slight twist
  cactaceae: F(0.12, 2, 0.3, 0.2, 0.25, 2, 0.2, 0.2, 0.3, -0.1, 0.4, 0.45, 16, 1, 0.55),
  // echeveria / sedum: small firm stars
  crassulaceae: F(0.03, 2, 0.1, 0.1, 0.1, 2, 0.15, 0.05, 0.15, 0.1, 0.2, 0.2, 10, 1, 0.4),
  // calla spathe: smooth, a long fold, the tip rolls back
  araceae: F(0.08, 2, 0.2, 0.2, 0.12, 1, 0.35, 0.2, 0.25, 0.1, 0.2, 0.3, 24, 1, 0.3),
  poaceae: F(0.02, 2, 0.1, 0.1, 0.1, 2, 0.05, 0.1, 0.2, 0, 0.2, 0.3, 8, 1, 0.4),
  ferns: PETAL_DEFAULT,
  // agave / asparagus: narrow tepals curling back at the tips
  asparagaceae: F(0.06, 2, 0.2, 0.15, 0.2, 2, 0.55, 0.15, 0.2, -0.1, 0.35, 0.45, 12, 1, 0.5),
  lauraceae: F(0.05, 2, 0.1, 0.15, 0.1, 2, 0.15, 0.05, 0.2, 0, 0.25, 0.3, 10, 1, 0.4),
  moraceae: F(0.05, 2, 0.1, 0.15, 0.1, 2, 0.1, 0.05, 0.2, 0, 0.25, 0.3, 10, 1, 0.4),
  arecaceae: F(0.05, 2, 0.1, 0.15, 0.15, 2, 0.15, 0.1, 0.2, 0, 0.25, 0.3, 10, 1, 0.4),
  // banana bracts: thick, smooth, boat-shaped
  musaceae: F(0.05, 2, 0.1, 0.15, 0.1, 1, 0.25, 0.05, 0.2, -0.2, 0.25, 0.35, 30, 1, 0.3),
  // bird of paradise: stiff narrow tepals
  strelitziaceae: F(0.04, 2, 0.1, 0.1, 0.15, 1, 0.1, 0.15, 0.2, -0.15, 0.25, 0.3, 14, 1, 0.3),
  cycadaceae: PETAL_DEFAULT,
  cyatheaceae: PETAL_DEFAULT,
};

// Margin roll 翻卷 by family: rose petals roll their rims back (the classic rolled rose edge), lily and agave tepals
// roll back along their sides as they recurve, orchids and spathes stay flat-edged.
const PETAL_ROLL: Partial<Record<ClassId, number>> = {
  rosaceae: 0.75, liliaceae: 0.55, asparagaceae: 0.5, solanaceae: 0.4, cucurbitaceae: 0.35, asteraceae: 0.3,
  cactaceae: 0.3, lamiaceae: 0.3, brassicaceae: 0.25, orchidaceae: 0.15, araceae: 0.2, musaceae: -0.25, strelitziaceae: -0.2,
};
const LEAF_ROLL: Partial<Record<ClassId, number>> = {
  lamiaceae: 0.35, rosaceae: 0.2, lauraceae: 0.3, solanaceae: 0.2, liliaceae: -0.3, poaceae: -0.35, asparagaceae: -0.3,
  orchidaceae: -0.2, arecaceae: -0.25,
};

/** A petal's form: its family's, adjusted by its shape (wavy petals ruffle more and finer; a single spathe stays
 *  smooth; round petals dome a little, pointed ones twist and recurve more). */
export function petalForm(classId: ClassId, p: PetalSpec): BladeForm {
  const f = { ...(CLASS_PETAL_FORM[classId] ?? PETAL_DEFAULT) };
  f.roll = PETAL_ROLL[classId] ?? 0.3;
  f.vary = Math.max(f.vary, 0.7); // no two petals alike (owner, 2026-12-12)
  if (p.shape === "wavy") { f.ruffle = Math.max(f.ruffle, 0.6); f.cascade = Math.max(f.cascade, 0.6); f.waves = Math.max(f.waves, 4); }
  if (p.shape === "round") f.arch += 0.1;
  if (p.shape === "pointed") { f.twist += 0.08; f.recurve += 0.1; }
  if (p.count === 1) { f.ruffle *= 0.4; f.pleats *= 0.5; f.asym *= 0.5; }
  return f;
}

/** Leaves by family (ruffle comes from the pose's wave; this adds what the pose doesn't do). */
const LEAF_DEFAULT = F(0, 3, 0.35, 0.3, 0, 4, 0, 0, 0, 0, 0.5, 0.4, 8, 0, 0);
export const CLASS_LEAF_FORM: Record<ClassId, BladeForm> = {
  // squash: big lobed leaf, puckered between strong veins
  cucurbitaceae: F(0, 3, 0.45, 0.4, 0, 4, 0, 0, 0, 0, 0.6, 0.55, 7, 0, 0),
  // tomato / potato: rugose leaflets
  solanaceae: F(0, 3, 0.35, 0.35, 0, 4, 0, 0, 0, 0, 0.6, 0.5, 8, 0, 0),
  asteraceae: F(0, 3, 0.35, 0.3, 0, 4, 0, 0, 0, 0, 0.5, 0.35, 9, 0, 0),
  // sage / mint: strongly quilted (rugose)
  lamiaceae: F(0, 4, 0.4, 0.3, 0, 4, 0, 0, 0, 0, 0.75, 0.75, 8, 0, 0),
  // rose: pleated between the side veins
  rosaceae: F(0, 3, 0.3, 0.25, 0, 4, 0, 0, 0, 0, 0.5, 0.55, 9, 0, 0),
  // lily / tulip: parallel veins, smooth
  liliaceae: F(0, 3, 0.2, 0.25, 0, 4, 0, 0, 0, 0, 0.3, 0.35, 16, 1, 0),
  araceae: F(0, 2, 0.25, 0.3, 0, 4, 0, 0, 0, 0, 0.3, 0.25, 9, 0, 0),
  poaceae: F(0, 3, 0.2, 0.15, 0, 4, 0, 0, 0, 0, 0.3, 0.45, 14, 1, 0),
  // orchid: thick, leathery, smooth
  orchidaceae: F(0, 3, 0.1, 0.15, 0, 4, 0, 0, 0, 0, 0.1, 0.15, 14, 1, 0),
  ferns: F(0, 3, 0.2, 0.2, 0, 4, 0, 0, 0, 0, 0.3, 0.2, 8, 0, 0),
  cactaceae: FORM_FLAT,
  crassulaceae: F(0, 3, 0, 0.05, 0, 4, 0, 0, 0, 0, 0.05, 0, 8, 0, 0),
  // kale: curly, the margin cascades
  brassicaceae: F(0, 6, 0.85, 0.4, 0, 4, 0, 0, 0, 0, 0.6, 0.6, 8, 0, 0),
  asparagaceae: F(0, 3, 0.15, 0.1, 0, 4, 0, 0, 0, 0, 0.2, 0.3, 12, 1, 0),
  // laurel / avocado: glossy, smooth
  lauraceae: F(0, 3, 0.2, 0.2, 0, 4, 0, 0, 0, 0, 0.2, 0.15, 9, 0, 0),
  moraceae: F(0, 3, 0.25, 0.25, 0, 4, 0, 0, 0, 0, 0.35, 0.3, 8, 0, 0),
  arecaceae: F(0, 3, 0.2, 0.15, 0, 4, 0, 0, 0, 0, 0.2, 0.3, 14, 1, 0),
  // banana: fine corrugation across the blade between parallel side veins
  musaceae: F(0, 4, 0.3, 0.3, 0, 4, 0, 0, 0, 0, 0.35, 0.55, 46, 2, 0),
  strelitziaceae: F(0, 3, 0.2, 0.2, 0, 4, 0, 0, 0, 0, 0.3, 0.45, 36, 2, 0),
  cycadaceae: F(0, 3, 0.1, 0.1, 0, 4, 0, 0, 0, 0, 0.2, 0.2, 10, 1, 0),
  cyatheaceae: F(0, 3, 0.2, 0.2, 0, 4, 0, 0, 0, 0, 0.3, 0.2, 8, 0, 0),
};

/** Leaf shapes the form can follow: a single blade (compound leaves, fronds and ferns are made of many little
 *  blades; a succulent is thick and smooth). */
export const formsLeaf = (shape: LeafSpec["shape"]) => !["compound", "frond", "fern", "succulent"].includes(shape);

/** A leaf's form: the family's, the margin ruffle taken from its pose (wave, waves, asym, vary) so the pose's single
 *  sine is replaced by the buckling cascade. `veinCount` from the leaf look when it has one. */
export function leafForm(classId: ClassId, leaf: LeafSpec, pose: LeafPose, lookVeins?: number): BladeForm {
  const f = { ...(CLASS_LEAF_FORM[classId] ?? LEAF_DEFAULT) };
  if (!formsLeaf(leaf.shape)) return { ...FORM_FLAT, veinMode: leaf.shape === "succulent" ? 4 : 3 };
  f.ruffle = pose.wave;
  f.waves = Math.max(1, pose.waves);
  f.asym = pose.asym * 0.6;
  f.vary = Math.max(pose.vary, 0.7);
  // every leaf its own: a little twist, roll and arch, varied per copy in the shader
  f.roll = LEAF_ROLL[classId] ?? 0.15;
  f.twist = Math.max(f.twist, 0.12);
  f.undulate = Math.max(f.undulate, 0.3);
  // teeth already break up the margin: the same ruffle on top of them bent every tooth into a hard, faceted spike
  if (leaf.shape === "serrated") { f.ruffle *= 0.55; f.cascade = 0.35; f.toothed = true; }
  if (leaf.shape === "slender") { f.veinMode = 1; f.veins *= 0.7; }
  if (leaf.shape === "paddle" && f.veinMode === 0) { f.veinMode = 2; f.veinCount = 40; }
  if (lookVeins && f.veinMode === 0) f.veinCount = lookVeins;
  return f;
}

/** Sepals: a little of the petal's character, no ruffle. */
export function sepalForm(classId: ClassId): BladeForm {
  const p = CLASS_PETAL_FORM[classId] ?? PETAL_DEFAULT;
  return { ...FORM_FLAT, relief: RELIEF, undulate: 0.25, twist: p.twist * 0.6 + 0.08, asym: 0.3, recurve: p.recurve * 0.4, micro: 0.3, veins: 0.3, veinCount: 8, veinMode: 1, vary: 0.75, arch: 0.1, roll: (PETAL_ROLL[classId] ?? 0.3) * 0.5 };
}

/** 33 samples of a blade's half-width (fraction of its length), base → tip: where its margin is. */
export const WIDTH_SAMPLES = 33;
export function widthProfile(kind: "petal" | "leaf" | "sepal", spec: PetalSpec | LeafSpec | SepalSpec): number[] {
  const out: number[] = [];
  for (let i = 0; i < WIDTH_SAMPLES; i++) {
    const v = i / (WIDTH_SAMPLES - 1);
    out.push(kind === "petal" ? petalWidth((spec as PetalSpec).shape, v, (spec as PetalSpec).drawn)
      : kind === "leaf" ? leafOutline((spec as LeafSpec).shape, v, (spec as LeafSpec).drawn)
        : sepalWidth((spec as SepalSpec).shape, v, (spec as SepalSpec).drawnSepal));
  }
  return out;
}
