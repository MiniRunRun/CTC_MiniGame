// Leaf pose 叶子姿态 (docs/LEAF_POSE_RESEARCH.md): how a leaf blade is bent in 3D. Real leaves are never flat
// cards: the midrib arches up then droops, the tip curls, the halves fold into a V, the blade twists so its back
// shows, bends sideways into a crescent, the margins roll and wave — and no two leaves on a plant are alike.
// The flat blade (blade.ts) is posed per leaf in the vertex shader (scene/leafPose.ts), each copy varied by its
// own seed. A family has its own pose (CLASS_LEAF_POSE); the owner can pick a preset or edit (spec.leaves.pose).
// Pure data, no three.js.
import type { ClassId } from "./taxonomy";

export interface LeafPose {
  arch: number; // -1 – 1, midrib rises from the stalk then bows down (negative: sags then lifts)
  droop: number; // -1 – 1, gravity: the outer part bends down more and more (negative: lifts)
  tip: number; // -1 – 1, only the tip: + hooks up, − curls down / back
  side: number; // -1 – 1, midrib curves sideways in the blade's plane (crescent)
  fold: number; // 0 – 1, the two halves rise around the midrib into a V
  twist: number; // -1 – 1, the blade turns about its midrib toward the tip (back face shows)
  roll: number; // -1 – 1, margins roll under (+) or up (−)
  wave: number; // 0 – 1, margins ripple
  waves: number; // 1 – 8, ripples along the leaf
  asym: number; // 0 – 1, one half folds / ripples more than the other
  vary: number; // 0 – 1, how different each leaf is from the next (0 = all the same)
}

const P = (arch: number, droop: number, tip: number, side: number, fold: number, twist: number, roll: number, wave: number, waves: number, asym: number, vary: number): LeafPose =>
  ({ arch, droop, tip, side, fold, twist, roll, wave, waves, asym, vary });

export const POSE_FLAT = P(0, 0, 0, 0, 0, 0, 0, 0, 3, 0, 0);
export const POSE_NATURAL = P(0.3, 0.3, -0.1, 0, 0.15, 0.1, 0.05, 0, 3, 0.2, 0.6);

/** One-click poses (the owner's two reference sheets): pick one, then fine-tune. */
export const LEAF_POSE_PRESETS: { id: string; label: string; pose: LeafPose }[] = [
  { id: "flat", label: "Flat 平展", pose: POSE_FLAT },
  { id: "natural", label: "Natural 自然", pose: POSE_NATURAL },
  { id: "arch", label: "Arch 拱形", pose: P(0.7, 0.1, -0.2, 0, 0.1, 0.05, 0, 0, 3, 0.2, 0.5) },
  { id: "droop", label: "Droop 下垂", pose: P(0, 0.7, -0.4, 0, 0.15, 0.1, 0.05, 0, 3, 0.2, 0.5) },
  { id: "hook", label: "Hook 勾尖", pose: P(0.3, 0.1, 0.9, 0, 0.1, 0.05, 0, 0, 3, 0.2, 0.5) },
  { id: "folded", label: "Folded 对折", pose: P(0.2, 0.2, 0, 0, 0.8, 0.05, 0, 0, 3, 0.4, 0.5) },
  { id: "twisted", label: "Twisted 扭转", pose: P(0.3, 0.3, -0.2, 0.1, 0.2, 0.7, 0.05, 0, 3, 0.3, 0.7) },
  { id: "crescent", label: "Crescent 弯月", pose: P(0.1, 0.1, 0, 0.7, 0.2, 0.2, 0, 0, 3, 0.2, 0.6) },
  { id: "wavy", label: "Wavy 波浪", pose: P(0.2, 0.3, -0.1, 0, 0.1, 0.1, 0.1, 0.6, 5, 0.3, 0.5) },
];

/**
 * Per family (estimates from how these leaves usually sit): lily / grass long arching twisting straps, kale
 * ruffled, snake plant upright and twisted, palm fronds hanging, ferns arching with curled tips, succulents stiff.
 */
export const CLASS_LEAF_POSE: Record<ClassId, LeafPose> = {
  cucurbitaceae: P(0.2, 0.4, -0.1, 0, 0.1, 0.05, 0.05, 0.35, 3, 0.2, 0.5),
  solanaceae: P(0.3, 0.45, -0.2, 0, 0.25, 0.15, 0.05, 0.15, 3, 0.2, 0.6),
  asteraceae: P(0.3, 0.4, -0.15, 0, 0.2, 0.15, 0.05, 0.1, 3, 0.2, 0.6),
  lamiaceae: P(0.25, 0.2, -0.1, 0, 0.3, 0.1, 0.1, 0.1, 4, 0.2, 0.5),
  rosaceae: P(0.25, 0.3, -0.1, 0, 0.3, 0.2, 0.05, 0.05, 3, 0.3, 0.6),
  liliaceae: P(0.6, 0.5, -0.2, 0.3, 0.35, 0.4, 0, 0, 3, 0.2, 0.7),
  araceae: P(0.4, 0.5, -0.3, 0, 0.1, 0.05, 0, 0.1, 2, 0.1, 0.4),
  poaceae: P(0.7, 0.7, -0.2, 0.4, 0.4, 0.6, 0, 0, 3, 0.2, 0.8),
  orchidaceae: P(0.2, 0.3, 0, 0, 0.35, 0.1, 0, 0, 3, 0.1, 0.3),
  ferns: P(0.5, 0.6, 0.4, 0, 0.05, 0.1, 0, 0, 3, 0.1, 0.5),
  cactaceae: P(0, 0, 0, 0, 0, 0, 0, 0, 3, 0, 0.1),
  crassulaceae: P(0.15, 0, 0.1, 0, 0.1, 0, 0, 0, 3, 0, 0.2),
  brassicaceae: P(0.3, 0.3, -0.1, 0, 0.2, 0.2, 0.3, 0.6, 6, 0.3, 0.6),
  asparagaceae: P(0, 0, 0, 0.1, 0.4, 0.5, 0, 0.15, 3, 0.2, 0.5),
  lauraceae: P(0.3, 0.35, -0.15, 0, 0.25, 0.15, 0.05, 0, 3, 0.2, 0.6),
  moraceae: P(0.3, 0.4, -0.1, 0, 0.15, 0.1, 0.05, 0.1, 3, 0.2, 0.5),
  arecaceae: P(0.6, 0.8, -0.3, 0, 0.1, 0.2, 0, 0, 3, 0.1, 0.5),
  musaceae: P(0.5, 0.5, -0.2, 0, 0.15, 0.1, 0, 0.25, 4, 0.3, 0.5), // banana: arching paddles, a slight ripple
  strelitziaceae: P(0.3, 0.2, -0.1, 0, 0.3, 0.15, 0, 0.1, 3, 0.2, 0.4), // bird of paradise: stiff, folded a little
  cycadaceae: P(0.45, 0.25, 0, 0, 0.1, 0.05, 0, 0, 3, 0.1, 0.3), // cycad: stiff arching fronds
  cyatheaceae: P(0.5, 0.6, 0.5, 0, 0.05, 0.1, 0, 0, 3, 0.1, 0.5), // tree fern: arching, tips curled like a fiddlehead
};

/** The pose in use: the owner's edited one, or the family's own. */
/** Drought (2026-12-11, water stress, turgor lost): the margins roll in, the halves fold up into a V and the blade
 *  hangs. `c` 0 – 1 (garden: from how dry it stands). */
export function dryPose(p: LeafPose, c: number): LeafPose {
  if (!c) return p;
  return { ...p, roll: Math.min(1, p.roll + 0.7 * c), fold: Math.min(1, p.fold + 0.55 * c), droop: Math.min(1, p.droop + 0.35 * c), tip: p.tip + 0.3 * c };
}
export function leafPoseOf(edited: LeafPose | undefined, classId: ClassId): LeafPose {
  return edited ?? CLASS_LEAF_POSE[classId] ?? POSE_NATURAL;
}

/** Sliders for the panel. */
export const LEAF_POSE_FIELDS: { key: keyof LeafPose; en: string; zh: string; min: number; max: number; step: number }[] = [
  { key: "arch", en: "Arch", zh: "拱起", min: -1, max: 1, step: 0.05 },
  { key: "droop", en: "Droop", zh: "下垂", min: -1, max: 1, step: 0.05 },
  { key: "tip", en: "Tip curl", zh: "叶尖卷曲(+上勾 −下卷)", min: -1, max: 1, step: 0.05 },
  { key: "side", en: "Side bend", zh: "侧弯", min: -1, max: 1, step: 0.05 },
  { key: "fold", en: "Fold", zh: "对折", min: 0, max: 1, step: 0.05 },
  { key: "twist", en: "Twist", zh: "扭转", min: -1, max: 1, step: 0.05 },
  { key: "roll", en: "Edge roll", zh: "卷边(+下卷 −上卷)", min: -1, max: 1, step: 0.05 },
  { key: "wave", en: "Edge wave", zh: "波浪边", min: 0, max: 1, step: 0.05 },
  { key: "waves", en: "Waves", zh: "波浪数", min: 1, max: 8, step: 0.5 },
  { key: "asym", en: "Uneven halves", zh: "两侧不同", min: 0, max: 1, step: 0.05 },
  { key: "vary", en: "Each leaf different", zh: "每片差异", min: 0, max: 1, step: 0.05 },
];
