// Flower center form 花心形态 (owner, 2026-12-12: "the stamens are too uniform, I want more forms"; research in
// docs/CENTER_RESEARCH.md). A center is a body (receptacle) plus a ring system of filament-like organs, each with a
// path and a tip, and an inner organ (the pistil). Four independent choices make the form:
//   body          what the middle is: none · disc · dome · cone · column · cup (corona) · tube (staminal column) ·
//                 spadix (a column covered in florets)
//   arrangement   where the filaments stand: ring · concentric · phyllotaxis · sphere · dome · helical · one-sided ·
//                 clusters · pendant · fountain
//   filament      how each runs: straight · curved · recurved · hooked · drooping · twisted · coiled · wispy
//   tip           what sits at the end: none · bead · oval · droplet · teardrop · capsule · needle · bilobed · bell ·
//                 disc · bud
// plus numbers (length, spread, thickness, tip size, curl, twist, irregularity, layers) and the pistil.
// Every plant family gets a form of its own automatically (no controls needed: the default plants should look
// right), chosen from its family and the center type the plant already has (disc / column / stamens). Presets
// recreate the owner's four reference photos (crown, droplet fountain, brush, pendant). Pure data.
import type { CenterSpec } from "./spec";
import type { ClassId } from "./taxonomy";

export type CenterBody = "none" | "disc" | "dome" | "cone" | "column" | "cup" | "tube" | "spadix";
export type CenterArrangement = "ring" | "concentric" | "phyllotaxis" | "sphere" | "dome" | "helical" | "unilateral" | "clusters" | "pendant" | "fountain";
export type FilamentPath = "straight" | "curved" | "recurved" | "hooked" | "drooping" | "twisted" | "coiled" | "wispy";
export type CenterTip = "none" | "bead" | "oval" | "droplet" | "teardrop" | "capsule" | "needle" | "bilobed" | "bell" | "disc" | "bud";
export type PistilKind = "none" | "bead" | "lobed" | "plumose" | "split";

export interface CenterForm {
  body: CenterBody;
  arrangement: CenterArrangement;
  filament: FilamentPath;
  tip: CenterTip;
  /** Filaments (the spec's density when unset). */
  count?: number;
  /** × the base length (the spec's height, at least half its size). */
  length: number;
  /** 0 upright – 1 flat out (and beyond for the outer rings of a crown). */
  spread: number;
  /** × the base filament thickness. */
  thickness: number;
  /** × the base tip size. */
  tipSize: number;
  /** Tip lies across the filament (a lily's swinging anther) instead of along it. */
  tipAcross?: boolean;
  /** 0 – 1 how strongly a curved / recurved / hooked / coiled / drooping filament bends (curved: < 0 turns back
   *  up and in). */
  curl: number;
  /** 0 – 1 turn about the center as it rises (twisted, helical, fountain). */
  twist: number;
  /** 0 – 1 how much each filament differs (length, lean, angle). */
  irregular: number;
  /** Rings for concentric / fountain (inner rings shorter and more upright). */
  layers: number;
  pistil: PistilKind;
  /** × the base length. */
  pistilLength: number;
  /** Stigma lobes (lobed / split). */
  lobes: number;
  /** × the base length: a hair-thin thread hanging on from each tip (0 = none). */
  trail?: number;
}

const C = (body: CenterBody, arrangement: CenterArrangement, filament: FilamentPath, tip: CenterTip, o: Partial<CenterForm> = {}): CenterForm => ({
  body, arrangement, filament, tip, length: 1, spread: 0.5, thickness: 1, tipSize: 1, curl: 0.5, twist: 0, irregular: 0.35, layers: 1,
  pistil: "bead", pistilLength: 1.15, lobes: 3, ...o,
});

/** The reference photos (docs/CENTER_RESEARCH.md §5) and a few more, for presets and the clay check. */
export const CENTER_PRESETS = {
  // clematis: two rings of slim filaments curving up and out around a dark dome, small pointed anthers
  // (curl < 0: they lean out from the dome, then turn back up and in at the tips)
  crown: C("dome", "concentric", "curved", "capsule", { count: 60, length: 1.4, spread: 0.75, thickness: 0.9, tipSize: 0.9, curl: -0.9, layers: 3, irregular: 0.35, pistil: "lobed", pistilLength: 0.7, lobes: 8 }),
  // glass droplets on long recurving stalks, rising in tiers from a central stalk
  dropletFountain: C("none", "fountain", "recurved", "droplet", { count: 26, length: 2.4, spread: 0.45, thickness: 1.6, tipSize: 4.4, curl: 0.75, layers: 3, irregular: 0.45, pistil: "none" }),
  // a dense velvet brush of hair-fine filaments in clusters, needle tips
  brush: C("cup", "clusters", "wispy", "needle", { count: 380, length: 1.8, spread: 0.35, thickness: 0.45, tipSize: 0.8, curl: 0.35, irregular: 0.7, pistil: "none" }),
  // a dome of hanging pearls with long trailing threads
  pendant: C("dome", "pendant", "drooping", "teardrop", { count: 48, length: 0.75, spread: 0.85, thickness: 1.1, tipSize: 4.6, curl: 0.9, irregular: 0.35, pistil: "none", trail: 2.4 }),
  // mimosa / acacia: a ball of fine filaments in every direction
  puff: C("none", "sphere", "straight", "bead", { count: 260, length: 1.3, thickness: 0.4, tipSize: 0.7, irregular: 0.3, pistil: "none" }),
  // passionflower: rings of wavy filaments flat out (corona), a stalk with three nail-like styles
  corona: C("disc", "concentric", "wispy", "none", { count: 140, length: 2.2, spread: 1.05, thickness: 0.7, curl: 0.5, layers: 2, irregular: 0.25, pistil: "split", pistilLength: 1.6, lobes: 3 }),
  // fern-crozier coils
  coils: C("dome", "ring", "coiled", "bead", { count: 12, length: 1.8, spread: 0.3, thickness: 1.4, tipSize: 1.4, curl: 0.8, irregular: 0.3, pistil: "none" }),
  // hibiscus: a long staminal tube, anthers spiralling up its top half, five stigma lobes on top
  tube: C("tube", "helical", "curved", "bead", { count: 50, length: 0.45, spread: 0.7, thickness: 0.8, tipSize: 1.2, curl: 0.4, twist: 0.6, pistil: "split", pistilLength: 1.25, lobes: 5 }),
} satisfies Record<string, CenterForm>;
export type CenterPreset = keyof typeof CENTER_PRESETS;

/** Stamen recipes by family (center type "stamens"), from botanical descriptions of each family's flowers. */
const STAMENS: Partial<Record<ClassId, CenterForm>> = {
  // lily: six long filaments arching out of the flower, a swinging capsule anther across each tip, a longer style
  // with a three-lobed stigma
  liliaceae: C("none", "ring", "curved", "capsule", { count: 6, length: 2.2, spread: 0.45, thickness: 1.3, tipSize: 2.2, tipAcross: true, curl: 0.55, irregular: 0.35, pistil: "lobed", pistilLength: 2.4, lobes: 3 }),
  asparagaceae: C("none", "ring", "curved", "oval", { count: 6, length: 2, spread: 0.35, thickness: 1.1, tipSize: 1.6, tipAcross: true, curl: 0.3, pistil: "bead", pistilLength: 2.1 }),
  // rose: many short stamens in rings round a cushion of styles, curving in a little
  rosaceae: C("disc", "concentric", "curved", "oval", { length: 0.9, spread: 0.55, thickness: 0.8, tipSize: 1.3, curl: 0.35, layers: 3, irregular: 0.45, pistil: "bead", pistilLength: 0.45 }),
  // tomato / potato: five big anthers leaning together in a cone round the style
  solanaceae: C("none", "ring", "straight", "capsule", { count: 5, length: 0.35, spread: 0.12, thickness: 1.6, tipSize: 3.6, curl: 0.1, irregular: 0.15, pistil: "bead", pistilLength: 1.25 }),
  // squash: stamens fused into one column with a wavy head
  cucurbitaceae: C("column", "ring", "straight", "bead", { count: 0, length: 1, spread: 0, pistil: "lobed", pistilLength: 1.1, lobes: 3 }),
  // mint / sage: four stamens arching to one side under the upper lip, a forked style
  lamiaceae: C("none", "unilateral", "hooked", "bilobed", { count: 4, length: 2.2, spread: 0.55, thickness: 1, tipSize: 1.5, curl: 0.55, irregular: 0.2, pistil: "split", pistilLength: 2.4, lobes: 2 }),
  // rape / kale: six stamens (four long, two short), upright
  brassicaceae: C("none", "ring", "straight", "oval", { count: 6, length: 1.3, spread: 0.18, thickness: 1, tipSize: 1.5, irregular: 0.45, pistil: "bead", pistilLength: 1.3 }),
  // orchid: stamens and style fused into one curved column with the anther cap at its tip
  orchidaceae: C("none", "unilateral", "curved", "bud", { count: 1, length: 2.4, spread: 0.35, thickness: 4.5, tipSize: 2.6, curl: 0.45, irregular: 0, pistil: "none" }),
  // cactus: masses of stamens in rings, a style rising above them with a star-shaped stigma
  cactaceae: C("dome", "concentric", "curved", "bead", { length: 1, spread: 0.45, thickness: 0.7, tipSize: 1, curl: 0.35, layers: 4, irregular: 0.5, pistil: "lobed", pistilLength: 1.6, lobes: 7 }),
  crassulaceae: C("none", "ring", "straight", "bead", { count: 10, length: 1, spread: 0.3, thickness: 0.9, tipSize: 1.3, pistil: "lobed", pistilLength: 0.9, lobes: 5 }),
  // grasses: anthers dangling on long thin filaments, feathery stigmas
  poaceae: C("none", "ring", "drooping", "capsule", { count: 3, length: 2.2, spread: 0.6, thickness: 0.5, tipSize: 2, curl: 0.8, irregular: 0.5, pistil: "plumose", pistilLength: 1.3 }),
  // banana / bird of paradise: long stamens, slightly curving
  musaceae: C("none", "unilateral", "curved", "capsule", { count: 5, length: 2.5, spread: 0.25, thickness: 1.2, tipSize: 2.4, curl: 0.3, pistil: "bead", pistilLength: 2.6 }),
  strelitziaceae: C("none", "unilateral", "straight", "needle", { count: 1, length: 2.8, spread: 0.25, thickness: 3, tipSize: 2, pistil: "none" }),
  lauraceae: C("none", "concentric", "straight", "bead", { count: 9, length: 0.8, spread: 0.35, layers: 2, pistil: "bead" }),
  moraceae: C("none", "ring", "straight", "bead", { count: 4, length: 0.8, spread: 0.3, pistil: "bead" }),
  arecaceae: C("none", "ring", "straight", "capsule", { count: 6, length: 0.9, spread: 0.3, tipSize: 1.4, pistil: "bead" }),
  // daisy family with a stamen center: a little tuft
  asteraceae: C("dome", "phyllotaxis", "straight", "bead", { length: 0.5, spread: 0.3, tipSize: 1, pistil: "none" }),
};

/** The center's form: its own (Construct, later), or its family's for its center type. */
export function centerFormOf(spec: CenterSpec, classId: ClassId | undefined): CenterForm {
  if (spec.form) return spec.form;
  if (spec.type === "disc") {
    // composite disc: tubular florets in the sunflower spiral, opening from the rim inward (a tuft of short tubes)
    return C("dome", "phyllotaxis", "straight", "bead", { length: 0.18, spread: 0.08, thickness: 1.6, tipSize: 1.1, irregular: 0.25, pistil: "none" });
  }
  if (spec.type === "column") {
    if (classId === "araceae" || classId === "poaceae") return C("spadix", "helical", "straight", "bead", { length: 0.15, spread: 0.9, tipSize: 1.1, irregular: 0.2, pistil: "none" });
    // coneflower and the like: a cone of stiff florets
    return C("cone", "helical", "straight", "needle", { length: 0.25, spread: 0.85, thickness: 1.2, tipSize: 1, irregular: 0.3, pistil: "none" });
  }
  return (classId && STAMENS[classId]) || C("none", "ring", "curved", "bead", { length: 1.1, spread: 0.45, curl: 0.3 });
}
