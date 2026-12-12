// Bud form 花苞形态 (owner, 2026-12-12): what a closed flower looks like, and how it opens. Pure data.
// A bud is a pedicel, a receptacle, sepals, folded petals and the floral center inside; its outline and folding
// follow the flower it will become. Forms (each a distinct 3D structure, reference plant in brackets):
//   orb (peony) · spindle (lily) · taper (rose) · spiral (morning glory) · pleated (datura) · balloon (balloon
//   flower) · scaled (artichoke) · droplet (fuchsia) · capped (eucalyptus) · sheath (calla) · crown (protea) ·
//   drawn (the player's own outline)
// Each has a way of folding its petals in the bud (aestivation) and a way of opening:
//   valvate → split · imbricate → unfold / peel · contorted (twisted) → untwist · plicate → unpleat ·
//   contortiplicate → untwist + unpleat · involute → unroll · operculum → uncap; reflex = petals flick back past flat.
// Auto (the default) picks the form from the plant's family and the petals the player designed: long petals make
// slender buds, many layers fuller ones, wavy petals pleated ones, a single spathe a sheath.
import type { CenterSpec, PetalSpec, SepalSpec } from "./spec";
import type { ClassId } from "./taxonomy";
import type { FlowerHabit, PetalOrder } from "./habit";

export type BudForm = "orb" | "spindle" | "taper" | "spiral" | "pleated" | "balloon" | "scaled" | "droplet" | "capped" | "sheath" | "crown" | "drawn";
/** What the spec may hold: a form, Auto, or the three shapes saved before 2026-12-12 (round / oval / pointed). */
export type BudChoice = BudForm | "auto" | "round" | "oval" | "pointed";
export type Aestivation = "valvate" | "imbricate" | "contorted" | "plicate" | "contortiplicate" | "involute" | "operculum";
export type Opening = "unfold" | "untwist" | "unpleat" | "split" | "peel" | "unroll" | "lift" | "uncap" | "reflex";

export const BUD_FORMS: BudForm[] = ["orb", "spindle", "taper", "spiral", "pleated", "balloon", "scaled", "droplet", "capped", "sheath", "crown", "drawn"];

/** The bud's numbers: 0 – 1 unless noted. Unset in the spec = from the form and the flower (Auto). */
export interface BudParams {
  /** × the bud's size from the petals (0.4 – 2). */
  size: number;
  /** How much of the bud the sepals cover and how tightly. */
  wrap: number;
  /** How much the buds on one plant differ (size, lean, turn, ripeness). */
  variation: number;
  /** × height to width (0.5 – 2). */
  elongation: number;
  /** Fullness: swollen between the seams. */
  inflation: number;
  /** Spiral turn of the folded petals. */
  twist: number;
  /** Depth of the folds (pleats, seams). */
  fold: number;
  /** Fine lengthwise ridges. */
  ribbing: number;
  /** Sepal length, as a share of the bud's height. */
  sepalLength: number;
  /** Sepal tips leaning out (0 hugging). */
  sepalSpread: number;
  /** How far the bud nods over. */
  droop: number;
  /** Small surface bumps and creases. */
  surface: number;
}
export const BUD_PARAM_KEYS: (keyof BudParams)[] = ["size", "wrap", "variation", "elongation", "inflation", "twist", "fold", "ribbing", "sepalLength", "sepalSpread", "droop", "surface"];

/** Everything the bud geometry and the flower's opening need. */
export interface BudSpec extends BudParams {
  form: BudForm;
  aestivation: Aestivation;
  opening: Opening;
  /** Folded petals (seams) round the bud: the petal count, 3 – 8. */
  lobes: number;
  /** Height ÷ widest radius before elongation. */
  ratio: number;
  /** Petal-coloured share at the top (0 all green – 1 all petal colour). */
  show: number;
}

const BASE: BudParams = { size: 1, wrap: 0.5, variation: 0.5, elongation: 1, inflation: 0.3, twist: 0, fold: 0.3, ribbing: 0.2, sepalLength: 0.45, sepalSpread: 0.15, droop: 0, surface: 0.2 };

/** Each form's own structure and defaults. */
const FORMS: Record<BudForm, { aest: Aestivation; open: Opening; ratio: number; show: number; p: Partial<BudParams> }> = {
  orb: { aest: "imbricate", open: "unfold", ratio: 2.0, show: 0.55, p: { inflation: 0.6, fold: 0.2, sepalLength: 0.4, wrap: 0.6 } },
  spindle: { aest: "valvate", open: "split", ratio: 3.4, show: 0.6, p: { inflation: 0.25, fold: 0.45, ribbing: 0.35, sepalLength: 0.2, wrap: 0.3 } },
  taper: { aest: "imbricate", open: "unfold", ratio: 2.8, show: 0.5, p: { twist: 0.15, fold: 0.25, sepalLength: 0.75, sepalSpread: 0.2, wrap: 0.75 } },
  spiral: { aest: "contorted", open: "untwist", ratio: 3.2, show: 0.7, p: { twist: 0.85, fold: 0.5, sepalLength: 0.25, wrap: 0.35 } },
  pleated: { aest: "contortiplicate", open: "unpleat", ratio: 3.8, show: 0.65, p: { twist: 0.4, fold: 0.85, ribbing: 0.3, sepalLength: 0.45, wrap: 0.55 } },
  balloon: { aest: "valvate", open: "lift", ratio: 1.6, show: 0.8, p: { inflation: 0.95, fold: 0.7, ribbing: 0.4, sepalLength: 0.25, sepalSpread: 0.35, wrap: 0.3 } },
  scaled: { aest: "imbricate", open: "peel", ratio: 1.7, show: 0.25, p: { inflation: 0.5, fold: 0.1, sepalLength: 0.9, wrap: 0.95 } },
  droplet: { aest: "valvate", open: "reflex", ratio: 2.6, show: 0.45, p: { inflation: 0.45, fold: 0.35, droop: 0.75, sepalLength: 0.15, wrap: 0.2 } },
  capped: { aest: "operculum", open: "uncap", ratio: 1.7, show: 0.0, p: { inflation: 0.3, fold: 0.15, ribbing: 0.5, sepalLength: 0, wrap: 0 } },
  sheath: { aest: "involute", open: "unroll", ratio: 3.4, show: 0.85, p: { twist: 0.25, fold: 0.1, sepalLength: 0, wrap: 0 } },
  crown: { aest: "imbricate", open: "peel", ratio: 1.9, show: 0.3, p: { inflation: 0.4, fold: 0.15, sepalLength: 1.0, sepalSpread: 0.55, wrap: 0.85 } },
  drawn: { aest: "imbricate", open: "unfold", ratio: 2.6, show: 0.55, p: {} },
};

/** Families' buds (botanical: how each family's buds look and open). */
const FAMILY: Partial<Record<ClassId, BudForm>> = {
  rosaceae: "taper", liliaceae: "spindle", asparagaceae: "spindle", solanaceae: "pleated", lamiaceae: "droplet",
  asteraceae: "scaled", cactaceae: "crown", araceae: "sheath", orchidaceae: "spiral", cucurbitaceae: "spiral",
  brassicaceae: "orb", crassulaceae: "taper", musaceae: "sheath", strelitziaceae: "sheath", arecaceae: "capped",
  lauraceae: "orb", moraceae: "orb", poaceae: "spindle",
};

/** Saved before 2026-12-12: the three old shapes map onto their nearest forms. */
// "oval" was everyone's default, not a choice: it becomes Auto, so the old plants get their own buds.
const LEGACY: Record<string, BudForm> = { round: "orb", pointed: "taper" };

/** The form a choice stands for (Auto: from the family and the petals). */
export function budFormFor(choice: BudChoice | undefined, petals: PetalSpec, classId: ClassId | undefined): BudForm {
  if (choice && choice !== "auto" && choice !== "oval") return LEGACY[choice] ?? (choice as BudForm);
  // the petals the player designed come first where they say something clear
  if (petals.count === 1) return "sheath";
  if (petals.shape === "wavy") return "pleated";
  if (petals.layers >= 4) return "orb";
  const fam = classId ? FAMILY[classId] : undefined;
  if (fam) return fam;
  if (petals.count === 5 && petals.curvature > 0.45 && petals.spread < 45) return "balloon";
  if (petals.size > 0.2 && petals.shape === "pointed") return "spindle";
  return petals.layers >= 2 ? "orb" : "taper";
}

/** The bud for a plant: its form, folding, opening and numbers, from the form's defaults, the flower the player
 *  designed (Auto) and anything they set themselves. */
export function budSpecOf(sepals: SepalSpec, petals: PetalSpec, center: CenterSpec, classId: ClassId | undefined): BudSpec {
  const form = budFormFor(sepals.budShape as BudChoice, petals, classId);
  const F = FORMS[form];
  const p: BudParams = { ...BASE, ...F.p };
  // Auto: the mature flower shapes its bud
  const longish = petals.size / Math.max(0.02, center.size * 0.6 + petals.size * 0.4); // long petals vs center
  p.elongation *= Math.min(1.6, Math.max(0.75, 0.75 + 0.3 * longish));
  p.inflation = Math.min(1, p.inflation + 0.12 * Math.max(0, petals.layers - 1));
  if (petals.shape === "wavy") p.fold = Math.max(p.fold, 0.7);
  if (petals.shape === "pointed") p.elongation *= 1.08;
  if (petals.shape === "round") p.inflation = Math.min(1, p.inflation + 0.1);
  p.twist = Math.min(1, p.twist + 0.25 * Math.abs(petals.curvature) * (F.aest === "contorted" ? 1 : 0.3));
  if (sepals.count === 0 && form !== "crown" && form !== "scaled") p.sepalLength = 0;
  // the player's own numbers win
  const own = sepals.bud ?? {};
  for (const k of BUD_PARAM_KEYS) if (typeof own[k] === "number") p[k] = own[k] as number;
  return { ...p, form, aestivation: F.aest, opening: F.open, lobes: Math.max(3, Math.min(8, petals.count > 8 ? 5 : petals.count || 5)), ratio: F.ratio, show: F.show };
}

/** The defaults a form gives before the flower adjusts them (for the Advanced sliders' starting values). */
export function budDefaults(form: BudForm): BudParams {
  return { ...BASE, ...FORMS[form].p };
}

/** How the flower's own closed petals fold (scene/bloom.ts): twist about their length, roll across the width,
 *  pleats across the width, and extra flick back as they open. */
export function openingMotion(b: BudSpec): { twist: number; roll: number; pleat: number; reflex: number } {
  const o = b.opening, a = b.aestivation;
  return {
    twist: a === "contorted" || a === "contortiplicate" ? 0.6 + 0.6 * b.twist : 0.25 * b.twist,
    roll: o === "unroll" ? 1 : 0,
    pleat: a === "plicate" || a === "contortiplicate" ? 0.4 + 0.6 * b.fold : 0,
    reflex: o === "reflex" ? 1.8 : o === "split" ? 1.3 : o === "peel" ? 1.15 : 1,
  };
}

/** The flower's opening, from its bud (owner, 2026-12-12: each bud opens its own way — unfold, untwist, unpleat,
 *  split, peel, unroll, lift, uncap, reflex). The family's habit stays the base; the bud adds its folding (twist,
 *  roll, pleat) and flick, and — unless the player edited the habit — its order and pace. */
export function withBudOpening(h: FlowerHabit, b: BudSpec, edited: boolean): FlowerHabit {
  const m = openingMotion(b);
  const out: FlowerHabit = { ...h, twist: Math.max(h.twist, m.twist), reflex: h.reflex * m.reflex, roll: m.roll, pleat: m.pleat };
  if (edited) return out;
  const pace: Partial<Record<Opening, [PetalOrder, number, number]>> = {
    // order, stagger, cup hold
    split: ["together", 0.1, 0.15],
    peel: ["outer", 0.7, 0.5],
    unroll: ["together", 0, 0.8],
    lift: ["together", 0.05, 0.75],
    uncap: ["together", 0.05, 0.6],
    untwist: ["spiral", 0.25, 0.3],
    unpleat: ["together", 0.1, 0.35],
  };
  const p = pace[b.opening];
  if (p) { out.order = p[0]; out.stagger = p[1]; out.cupHold = Math.max(h.cupHold, p[2]); }
  return out;
}
