// Plant taxonomy 植物分类 (docs/PLANT_TAXONOMY.md): 10 plant classes, each with
//   - a feature signature (what its parts look like), used to classify any plant the player builds,
//   - its needs (sun / water min–opt–max on 0–100, wind tolerance 0–100) and abilities,
//   - a preset (a full PlantSpec that looks like the class).
// classify(): similarity % to every class. needsOf(): the needs of the two closest classes, blended in proportion
// to their similarity above the third-closest class (owner decision 2026-12-06), then nudged by continuous traits (leaf area, thickness,
// slenderness) compared with the presets of those classes. Pure logic, no three.js.
import { DEFAULT_SPEC, type PlantSpec, type PlantShapes, type PartShapes, type ArchitectureSpec, type PatternSpec, type LeafSpec, shapesOf } from "./spec";

export type ClassId =
  | "cactaceae" | "crassulaceae" | "asteraceae" | "lamiaceae" | "rosaceae"
  | "liliaceae" | "araceae" | "poaceae" | "orchidaceae" | "ferns"
  | "solanaceae" | "cucurbitaceae" | "brassicaceae" | "asparagaceae"
  | "lauraceae" | "moraceae" | "arecaceae"
  // big foliage (2026-12-10): banana, bird of paradise, cycad, tree fern
  | "musaceae" | "strelitziaceae" | "cycadaceae" | "cyatheaceae";

export type Range3 = [number, number, number]; // min / optimum / max, 0 – 100

export interface Needs {
  sun: Range3;
  water: Range3;
  wind: number; // wind tolerance 抗风, 0 – 100
}

/** One feature of a class signature: weight + how well the plant matches it (0 – 1). */
type Feature = [weight: number, label: string, score: (s: PlantShapes) => number];

export interface PlantClass {
  id: ClassId;
  en: string;
  zh: string;
  example: string;
  needs: Needs;
  abilities: string[];
  features: Feature[];
  preset: PlantSpec;
  /** What needsOf compares a plant's traits with, when not the preset (the palm, whose preset grew in 2026-12-10:
   *  the old small palm stays the reference so plants made before keep their needs). */
  traitRef?: PlantSpec;
}

/** A big crown plant (palm, banana, bird of paradise, cycad, tree fern; 2026-12-10): the Crown structure, or a crown
 *  of frond / paddle leaves. Its leaves sit in the crown at the top and droop with age, it may be much bigger than a
 *  flower, and its spacing and roots follow its crown's width. Plants saved before can't be one. */
export function bigCrown(s: { architecture: ArchitectureSpec; parts?: { leaves: { shape: LeafSpec } }; leaves?: LeafSpec }): boolean {
  if (s.architecture.mode === "crown") return true;
  const l = s.leaves ?? s.parts?.leaves.shape;
  return !!l && l.arrangement === "crown" && (l.shape === "frond" || l.shape === "fern" || l.shape === "paddle");
}

// ---- feature helpers ----
/** 1 inside [lo, hi], falling linearly to 0 at `soft` outside. */
function near(x: number, lo: number, hi: number, soft: number): number {
  if (x < lo) return Math.max(0, 1 - (lo - x) / soft);
  if (x > hi) return Math.max(0, 1 - (x - hi) / soft);
  return 1;
}
const is = (b: boolean) => (b ? 1 : 0);
const flowering = (s: PlantShapes) => s.architecture.mode !== "none";
const tree = (s: PlantShapes) => s.architecture.mode === "tree";
const fruitSize = (s: PlantShapes) => (flowering(s) && s.fruit.count > 0 ? s.fruit.size : 0);
const BARK: Partial<PatternSpec> = { type: "cracks", scale: 14, color: "#2e2218", amount: 0.7, bump: 0.6 };
const petalCount = (s: PlantShapes) => (flowering(s) ? s.petals.count : -10); // flowerless never matches a count
const leafy = (s: PlantShapes) => s.leaves.count > 0;
const leafIs = (s: PlantShapes, ...shapes: string[]) => is(leafy(s) && shapes.includes(s.leaves.shape));
const arranged = (s: PlantShapes, a: string) => is(leafy(s) && s.leaves.arrangement === a);
const bilateral = (s: PlantShapes) => flowering(s) && s.petals.symmetry === "bilateral" && s.petals.count > 1;
/** Big foliage (2026-12-10). Every feature of the new families needs the Crown structure or a frond / paddle leaf,
 *  which no plant had before, so plants saved before score 0 there and keep their family, timing and needs. */
const crownMode = (s: PlantShapes) => s.architecture.mode === "crown";
const frondLeaf = (s: PlantShapes) => leafIs(s, "frond", "fern");
const paddleLeaf = (s: PlantShapes) => leafIs(s, "paddle");

// ---- presets ----
type ShapePatch = { [P in keyof PartShapes]?: Partial<PartShapes[P]> } & {
  architecture?: Partial<ArchitectureSpec>;
  /** Surface pattern per part (bark on a trunk, scales on a fruit). */
  patterns?: { [P in keyof PartShapes]?: Partial<PatternSpec> };
};

/** A full plant: the default plant with these shapes (other materials, colors by part etc. stay default). */
function preset(patch: ShapePatch): PlantSpec {
  const parts = { ...DEFAULT_SPEC.parts };
  for (const k of ["stem", "leaves", "petals", "center", "sepals", "fruit"] as const) {
    const p = patch[k];
    if (p) parts[k] = { ...parts[k], shape: { ...parts[k].shape, ...p } } as never;
    const pat = patch.patterns?.[k];
    if (pat) {
      const m = parts[k].material;
      parts[k] = { ...parts[k], material: { ...m, pattern: { ...m.pattern, ...pat } } } as never;
    }
  }
  return { ...DEFAULT_SPEC, parts, architecture: { ...DEFAULT_SPEC.architecture, ...patch.architecture } };
}

// Presets used by more than one place, or long enough to keep out of the table.
// Solanaceae 茄科 (peppers, tomatoes, golden berries): branched, small white star flowers, hanging fruit with a cap.
const SOLANACEAE = preset({
  stem: { shape: "curved", length: 0.6, thickness: 0.009, bend: 0.15, lean: 5, branches: 4, color: "#4f7f3a" },
  leaves: { shape: "oval", count: 9, size: 0.1, arrangement: "alternate", angle: 55, color: "#3f7a32" },
  petals: { shape: "pointed", count: 5, layers: 1, size: 0.035, curvature: -0.2, spread: 95, color: "#f6f4ee", symmetry: "radial" },
  center: { type: "column", size: 0.012, height: 0.012, density: 40, color: "#d9c34a" },
  sepals: { count: 5, shape: "round", budCount: 2 },
  fruit: { shape: "pepper", count: 7, size: 0.085, width: 1.15, curve: 0.25, hang: 0.9, color: "#3f9a35", husk: 0.07, huskColor: "#2f5a22" },
  architecture: { mode: "branched" },
});

// ---- big foliage plants (2026-12-10) ----
// Crown structure (layout.ts): a trunk or pseudostem with every leaf at its top, flowers and fruits on bunch stalks.
// Sizes in meters: a palm is ~3 m with 1.5 m fronds (the garden bed is 8 × 8 m).
const SCARS: Partial<PatternSpec> = { type: "scales", scale: 10, color: "#4a3e2e", amount: 0.6, bump: 0.7 };
/** Palm 棕榈 (Arecaceae): a tall ringed trunk, a crown of pinnate fronds, dates / small coconuts on arching bunches. */
const PALM = preset({
  stem: { shape: "curved", length: 2.6, thickness: 0.11, bend: 0.25, lean: 7, branches: 2, color: "#8a7a62" },
  leaves: { shape: "frond", count: 14, size: 1.5, arrangement: "crown", angle: 62, color: "#3f7a32" },
  petals: { shape: "pointed", count: 3, layers: 1, size: 0.03, curvature: 0, spread: 60, color: "#e8e0b0", symmetry: "radial" },
  center: { type: "stamens", size: 0.01, height: 0.006, density: 6, color: "#d8c060" },
  sepals: { count: 0, budCount: 0 },
  fruit: { shape: "round", count: 16, size: 0.07, width: 0.95, curve: 0, hang: 0.9, color: "#c27a2a", husk: 0.06, huskColor: "#5a4a30" },
  architecture: { mode: "crown", flowers: 10, bunchLength: 0.6, bunchHang: 0.75 },
  patterns: { stem: SCARS, fruit: { type: "scales", scale: 22, color: "#5a2a08", amount: 0.5, bump: 0.6 } },
});
/** Banana 香蕉 (Musaceae): a soft green pseudostem, broad paddle leaves, one bunch hanging down with fruit pointing up
 *  and the big purple bud at its end. */
const BANANA = preset({
  stem: { shape: "straight", length: 1.9, thickness: 0.1, bend: 0, lean: 3, branches: 1, color: "#6f8f4a" },
  leaves: { shape: "paddle", count: 9, size: 1.7, arrangement: "crown", angle: 55, color: "#4c8f3a" },
  petals: { shape: "pointed", count: 5, layers: 1, size: 0.05, curvature: -0.2, spread: 50, color: "#8a3a5a", symmetry: "radial" },
  center: { type: "stamens", size: 0.015, height: 0.02, density: 8, color: "#f2e2a0" },
  sepals: { count: 0, shape: "round", budShape: "pointed", budCount: 1, color: "#5e2440" },
  fruit: { shape: "long", count: 24, size: 0.2, width: 0.8, curve: 0.45, hang: 0.12, color: "#a8c23a", husk: 0.04, huskColor: "#4a5a2a" },
  architecture: { mode: "crown", flowers: 6, bunchLength: 0.75, bunchHang: 1 },
});
/** Bird of paradise 天堂鸟 (Strelitziaceae): no trunk to speak of, paddle leaves in a flat fan, two-sided orange and
 *  blue flowers held sideways on stalks above the leaves. */
const STRELITZIA = preset({
  stem: { shape: "straight", length: 0.35, thickness: 0.04, bend: 0, lean: 2, branches: 2, color: "#5a7a4a" },
  leaves: { shape: "paddle", count: 12, size: 1.0, arrangement: "alternate", angle: 28, color: "#3f6f45" },
  petals: { shape: "pointed", count: 6, layers: 1, size: 0.14, curvature: 0.1, spread: 55, color: "#ff8a1f", symmetry: "bilateral" },
  center: { type: "column", size: 0.015, height: 0.08, density: 20, color: "#3a4ad8" },
  sepals: { count: 2, shape: "narrow", budCount: 0, color: "#4a6a5a" },
  fruit: { count: 0 },
  architecture: { mode: "crown", flowers: 2, bunchLength: 1.0, bunchHang: 0 },
});
/** Cycad 苏铁 (Cycadaceae): a short, very thick scaly trunk, a ring of stiff dark fronds and a golden cone in the middle. */
const CYCAD = preset({
  stem: { shape: "straight", length: 0.55, thickness: 0.15, bend: 0, lean: 3, branches: 1, color: "#6a5a42" },
  leaves: { shape: "frond", count: 20, size: 1.0, arrangement: "crown", angle: 45, color: "#2f5f2a" },
  petals: { count: 0, symmetry: "radial" },
  center: { type: "column", size: 0.12, height: 0.28, density: 120, color: "#c9a24a" },
  sepals: { count: 0, budCount: 0 },
  fruit: { count: 0 },
  // the cone on a short upright stalk, so it stands clear of the frond bases (2026-12-11: it sat hidden inside them)
  architecture: { mode: "crown", flowers: 1, bunchLength: 0.24, bunchHang: 0 },
  patterns: { stem: { type: "scales", scale: 14, color: "#3a2e22", amount: 0.7, bump: 0.8 } },
});
/** Tree fern 树蕨 (Cyatheaceae): a slender dark trunk and a crown of big arching fronds; no flowers (spores). */
const TREE_FERN = preset({
  stem: { shape: "curved", length: 2.0, thickness: 0.08, bend: 0.2, lean: 5, branches: 1, color: "#4a3a2a" },
  leaves: { shape: "fern", count: 14, size: 1.4, arrangement: "crown", angle: 50, color: "#4f9a3a" },
  sepals: { budCount: 0 },
  fruit: { count: 0 },
  architecture: { mode: "none" },
  patterns: { stem: { type: "scales", scale: 18, color: "#2a2018", amount: 0.7, bump: 0.7 } },
});
/** Agave 龙舌兰 (Asparagaceae): a big rosette of thick sword leaves and, at the end of its life, a tall flower spike. */
const AGAVE = preset({
  stem: { shape: "straight", length: 3, thickness: 0.06, bend: 0, lean: 3, color: "#8a9a5a" },
  leaves: { shape: "succulent", count: 28, size: 0.7, arrangement: "rosette", angle: 36, color: "#6f9a8a" },
  petals: { shape: "pointed", count: 6, layers: 1, size: 0.04, curvature: -0.4, spread: 70, color: "#f2d24a", symmetry: "radial" },
  center: { type: "stamens", size: 0.01, height: 0.03, density: 6, color: "#e8c040" },
  sepals: { count: 0, budCount: 3 },
  architecture: { mode: "spike", flowers: 26 },
});
/** The big plants a player can start from (Construct's Classification drawer), each with its English name. */
export const BIG_PLANTS: { name: string; spec: PlantSpec }[] = [
  { name: "Palm", spec: PALM },
  { name: "Banana", spec: BANANA },
  { name: "Bird of Paradise", spec: STRELITZIA },
  { name: "Cycad", spec: CYCAD },
  { name: "Tree Fern", spec: TREE_FERN },
  { name: "Agave", spec: AGAVE },
];

export const CLASSES: PlantClass[] = [
  {
    id: "cactaceae", en: "Cactaceae", zh: "仙人掌科", example: "仙人掌、仙人球",
    needs: { sun: [60, 85, 100], water: [5, 20, 45], wind: 75 },
    abilities: ["储水极强", "怕涝"],
    features: [
      [3, "no leaves 无叶", (s) => (s.leaves.count === 0 ? 1 : s.leaves.count <= 2 ? 0.4 : 0)],
      [3, "very thick stem 茎极粗", (s) => near(s.stem.thickness, 0.035, 0.08, 0.015)],
      [1, "short stem 茎短", (s) => near(s.stem.length, 0.1, 0.8, 0.4)],
      [1, "one flower 单花", (s) => is(s.architecture.mode === "single")],
      [2, "many petals 花瓣多", (s) => near(petalCount(s) * Math.max(1, s.petals.layers * 0.6), 12, 80, 6)],
    ],
    preset: preset({
      stem: { shape: "straight", length: 0.45, thickness: 0.06, bend: 0, lean: 0, color: "#4f7f3a" },
      leaves: { count: 0 },
      petals: { shape: "pointed", count: 16, layers: 3, size: 0.09, curvature: 0.3, spread: 55, color: "#ff5d8f", symmetry: "radial" },
      center: { type: "stamens", size: 0.04, height: 0.02, density: 80, color: "#ffe066" },
      sepals: { count: 0, budCount: 1 },
      architecture: { mode: "single" },
    }),
  },
  {
    id: "crassulaceae", en: "Crassulaceae", zh: "景天科", example: "多肉、石莲花",
    needs: { sun: [50, 75, 95], water: [10, 25, 50], wind: 65 },
    abilities: ["储水强", "怕涝"],
    features: [
      [3, "rosette 莲座叶", (s) => arranged(s, "rosette")],
      [3, "thick leaves 肉质叶", (s) => leafIs(s, "succulent")],
      [1, "small spreading leaves 小叶平展", (s) => is(leafy(s)) * near(s.leaves.size, 0.04, 0.15, 0.05) * near(s.leaves.angle, 45, 90, 20)],
      [2, "flower cluster 聚集花序", (s) => is(flowering(s) && s.architecture.mode === "cluster")],
      [1, "5 petals 五瓣", (s) => near(petalCount(s), 5, 5, 1.5)],
      [1, "small flowers 小花", (s) => is(flowering(s)) * near(s.petals.size, 0.04, 0.09, 0.04)],
    ],
    preset: preset({
      stem: { shape: "straight", length: 0.3, thickness: 0.006, bend: 0, lean: 5, color: "#9a6a7a" },
      leaves: { shape: "succulent", count: 14, size: 0.11, arrangement: "rosette", angle: 70, color: "#8fb9a8" },
      petals: { shape: "pointed", count: 5, layers: 1, size: 0.06, curvature: 0.2, spread: 60, color: "#ff9a5a", symmetry: "radial" },
      center: { type: "stamens", size: 0.02, height: 0.01, density: 20, color: "#ffd27a" },
      sepals: { count: 5, budCount: 2 },
      architecture: { mode: "cluster", flowers: 7 },
    }),
  },
  {
    id: "asteraceae", en: "Asteraceae", zh: "菊科", example: "向日葵、雏菊",
    needs: { sun: [50, 75, 95], water: [30, 50, 75], wind: 50 },
    abilities: ["生长快"],
    features: [
      [3, "disc center 圆盘花心", (s) => is(flowering(s) && s.center.type === "disc")],
      [2, "big center 大花心", (s) => is(flowering(s)) * near(s.center.size, 0.06, 0.25, 0.03)],
      [2, "many ray petals 多片舌状花瓣", (s) => near(petalCount(s), 10, 24, 4)],
      [1, "alternate leaves 互生叶", (s) => arranged(s, "alternate")],
      [1, "single / branched 单花或分枝", (s) => is(s.architecture.mode === "single" || s.architecture.mode === "branched")],
    ],
    preset: preset({
      stem: { shape: "straight", length: 0.9, thickness: 0.016, bend: 0, lean: 6, color: "#4f8a3c" },
      leaves: { shape: "heart", count: 6, size: 0.15, arrangement: "alternate", angle: 50, color: "#4a8a3a" },
      petals: { shape: "pointed", count: 20, layers: 1, size: 0.14, curvature: 0.1, spread: 85, color: "#ffc83d", symmetry: "radial" },
      center: { type: "disc", size: 0.12, height: 0.025, density: 300, color: "#5a3a1a" },
      sepals: { count: 12, shape: "pointed", budCount: 1 },
      architecture: { mode: "single" },
    }),
  },
  {
    id: "lamiaceae", en: "Lamiaceae", zh: "唇形科", example: "薰衣草、薄荷",
    needs: { sun: [50, 75, 95], water: [20, 40, 65], wind: 65 },
    abilities: ["较耐旱", "芳香"],
    features: [
      [3, "flower spike 穗状花序", (s) => is(flowering(s) && s.architecture.mode === "spike")],
      [3, "opposite leaves 对生叶", (s) => arranged(s, "opposite")],
      [1, "small flowers 小花", (s) => is(flowering(s)) * near(s.petals.size, 0.03, 0.08, 0.05)],
      [1, "4–6 petals 4–6 瓣", (s) => near(petalCount(s), 4, 6, 2)],
    ],
    preset: preset({
      stem: { shape: "straight", length: 0.7, thickness: 0.007, bend: 0, lean: 4, color: "#6a8a5a" },
      leaves: { shape: "slender", count: 10, size: 0.08, arrangement: "opposite", angle: 40, color: "#8aa58a" },
      petals: { shape: "round", count: 5, layers: 1, size: 0.05, curvature: 0.2, spread: 45, color: "#9b7fd4", symmetry: "radial" },
      center: { type: "stamens", size: 0.015, height: 0.01, density: 10, color: "#e9e0ff" },
      sepals: { count: 4, shape: "narrow", budCount: 4, color: "#6f6a8a" },
      architecture: { mode: "spike", flowers: 24 },
    }),
  },
  {
    id: "rosaceae", en: "Rosaceae", zh: "蔷薇科", example: "玫瑰、樱花",
    needs: { sun: [45, 70, 90], water: [35, 55, 75], wind: 50 },
    abilities: ["茎较坚韧"],
    features: [
      [3, "5 petals 五瓣", (s) => near(petalCount(s), 5, 5, 1.5)],
      [3, "many stamens 多雄蕊", (s) => is(flowering(s) && s.center.type === "stamens") * near(s.center.density, 40, 400, 30)],
      [2, "serrated leaves 锯齿叶", (s) => leafIs(s, "serrated")],
      [1, "alternate leaves 互生叶", (s) => arranged(s, "alternate")],
      [1, "branched 分枝", (s) => is(s.architecture.mode === "branched" || s.architecture.mode === "cluster")],
    ],
    preset: preset({
      stem: { shape: "curved", length: 0.8, thickness: 0.012, bend: 0.2, lean: 8, color: "#4f6a2c" },
      leaves: { shape: "serrated", count: 8, size: 0.09, arrangement: "alternate", angle: 55, color: "#3f7a32" },
      petals: { shape: "round", count: 5, layers: 1, size: 0.12, curvature: 0.3, spread: 80, color: "#ffb3c6", symmetry: "radial" },
      center: { type: "stamens", size: 0.05, height: 0.015, density: 120, color: "#ffd24a" },
      sepals: { count: 5, shape: "pointed", budCount: 2 },
      architecture: { mode: "branched" },
    }),
  },
  {
    id: "liliaceae", en: "Liliaceae", zh: "百合科", example: "百合、郁金香",
    needs: { sun: [40, 65, 90], water: [30, 50, 70], wind: 35 },
    abilities: ["球茎储养分"],
    features: [
      [3, "6 tepals 六片花被", (s) => near(petalCount(s), 6, 6, 1.5)],
      [2, "strap leaves 带状叶", (s) => leafIs(s, "slender")],
      [1, "big flower 大花", (s) => is(flowering(s)) * near(s.petals.size, 0.15, 0.4, 0.05)],
      [1, "trumpet 喇叭形", (s) => is(flowering(s)) * near(s.petals.spread, 20, 55, 20)],
      [1, "one stem 不分枝", (s) => is(s.architecture.mode === "single")],
    ],
    preset: preset({
      stem: { shape: "straight", length: 0.9, thickness: 0.012, bend: 0, lean: 5, color: "#4f8a3c" },
      leaves: { shape: "slender", count: 10, size: 0.2, arrangement: "alternate", angle: 30, color: "#4a8a3a" },
      petals: { shape: "pointed", count: 6, layers: 1, size: 0.2, curvature: -0.4, spread: 40, color: "#ff8a3d", symmetry: "radial" },
      center: { type: "stamens", size: 0.03, height: 0.08, density: 6, color: "#7a3a1a" },
      sepals: { count: 0, budCount: 1 },
      architecture: { mode: "single" },
    }),
  },
  {
    id: "araceae", en: "Araceae", zh: "天南星科", example: "龟背竹、马蹄莲、海芋",
    needs: { sun: [10, 35, 60], water: [50, 70, 90], wind: 20 },
    abilities: ["耐阴", "怕晒"],
    features: [
      [4, "one spathe 一片佛焰苞", (s) => is(petalCount(s) === 1)],
      [3, "column center 柱状花心", (s) => is(flowering(s) && s.center.type === "column")],
      [2, "heart leaves 心形叶", (s) => leafIs(s, "heart")],
      [2, "huge leaves 巨大叶", (s) => is(leafy(s)) * near(s.leaves.size, 0.22, 0.3, 0.08)],
      [1, "thick stem 粗茎", (s) => near(s.stem.thickness, 0.025, 0.08, 0.012)],
    ],
    preset: preset({
      stem: { shape: "straight", length: 0.5, thickness: 0.03, bend: 0, lean: 4, color: "#4a7a3a" },
      leaves: { shape: "heart", count: 4, size: 0.3, arrangement: "alternate", angle: 72, color: "#2f6b2a" },
      petals: { shape: "round", count: 1, layers: 1, size: 0.2, curvature: -0.15, spread: 38, color: "#f6f2e8", symmetry: "radial" },
      center: { type: "column", size: 0.035, height: 0.15, density: 120, color: "#f2c94c" },
      sepals: { count: 0, budCount: 0 },
      architecture: { mode: "single" },
    }),
  },
  {
    id: "poaceae", en: "Poaceae", zh: "禾本科", example: "草、小麦、芦苇",
    needs: { sun: [50, 80, 100], water: [20, 45, 70], wind: 90 },
    abilities: ["柔韧", "随风弯曲"],
    features: [
      [4, "no petals 无花瓣", (s) => is(petalCount(s) === 0)],
      [2, "linear leaves 线形叶", (s) => leafIs(s, "slender")],
      [2, "thin stem 细茎", (s) => near(s.stem.thickness, 0.003, 0.01, 0.006)],
      [2, "spikelets 小穗", (s) => is(flowering(s) && s.architecture.mode === "spike")],
    ],
    preset: preset({
      stem: { shape: "curved", length: 1, thickness: 0.005, bend: 0.3, lean: 10, color: "#a5b45a" },
      leaves: { shape: "slender", count: 8, size: 0.25, arrangement: "alternate", angle: 25, color: "#7a9a3a" },
      petals: { count: 0, symmetry: "radial" },
      center: { type: "column", size: 0.035, height: 0.05, density: 60, color: "#c9b46a" }, // grain heads 小穗
      sepals: { count: 2, shape: "narrow", budCount: 0, color: "#c2b66a" },
      architecture: { mode: "spike", flowers: 26 },
    }),
  },
  {
    id: "orchidaceae", en: "Orchidaceae", zh: "兰科", example: "蝴蝶兰",
    needs: { sun: [20, 45, 70], water: [30, 50, 70], wind: 20 },
    abilities: ["喜湿润空气"],
    features: [
      [5, "two-sided flower 两侧对称花", (s) => is(bilateral(s))],
      [1, "few leaves 叶少", (s) => near(s.leaves.count, 1, 4, 2)],
      [1, "thick / oval leaves 厚叶", (s) => leafIs(s, "succulent", "oval")],
      [1, "flowers 有花", (s) => is(flowering(s))],
    ],
    preset: preset({
      stem: { shape: "curved", length: 0.6, thickness: 0.006, bend: 0.4, lean: 15, color: "#6a7a4a" },
      leaves: { shape: "oval", count: 3, size: 0.2, arrangement: "rosette", angle: 78, color: "#3f6f3a" },
      petals: { shape: "round", count: 6, layers: 1, size: 0.1, curvature: 0.1, spread: 85, color: "#f3a6d8", symmetry: "bilateral" },
      center: { type: "column", size: 0.02, height: 0.02, density: 40, color: "#ffef9a" },
      sepals: { count: 0, budCount: 2 },
      architecture: { mode: "spike", flowers: 7 },
    }),
  },
  {
    id: "ferns", en: "Ferns", zh: "蕨类", example: "肾蕨",
    needs: { sun: [5, 30, 55], water: [55, 75, 95], wind: 20 },
    abilities: ["耐阴", "孢子繁殖"],
    features: [
      [5, "no flowers 无花", (s) => is(!flowering(s))],
      [4, "compound fronds 羽状复叶", (s) => leafIs(s, "compound")],
      [1, "crown of fronds 莲座状", (s) => arranged(s, "rosette")],
      [1, "short stem 茎很短", (s) => near(s.stem.length, 0.05, 0.4, 0.3)],
    ],
    preset: preset({
      stem: { shape: "straight", length: 0.12, thickness: 0.008, bend: 0, lean: 0, color: "#5a4a2a" },
      leaves: { shape: "compound", count: 12, size: 0.3, arrangement: "rosette", angle: 55, color: "#3f8a3a" },
      sepals: { budCount: 0 },
      architecture: { mode: "none" },
    }),
  },
  {
    id: "solanaceae", en: "Solanaceae", zh: "茄科", example: "辣椒、灯笼果、番茄",
    needs: { sun: [55, 80, 100], water: [35, 55, 75], wind: 45 },
    abilities: ["结果实", "喜温"],
    features: [
      [3, "berries / peppers 浆果或辣椒形果", (s) => is(flowering(s) && s.fruit.count > 0 && s.fruit.shape !== "long")],
      [2, "5 star petals 五瓣星形花", (s) => near(petalCount(s), 5, 5, 1.5)],
      [1, "anther cone 花药锥", (s) => is(flowering(s) && s.center.type === "column")],
      [1, "oval leaves 椭圆叶", (s) => leafIs(s, "oval")],
      [1, "branched 分枝", (s) => is(s.architecture.mode === "branched")],
    ],
    preset: SOLANACEAE,
  },
  {
    id: "cucurbitaceae", en: "Cucurbitaceae", zh: "葫芦科", example: "西葫芦、黄瓜、南瓜",
    needs: { sun: [60, 85, 100], water: [45, 65, 85], wind: 40 },
    abilities: ["结大果", "需水多", "生长快"],
    features: [
      [3, "long fruit 长瓜", (s) => is(flowering(s) && s.fruit.count > 0 && s.fruit.shape === "long")],
      [2, "big heart leaves 大心形叶", (s) => leafIs(s, "heart") * near(s.leaves.size, 0.18, 0.3, 0.06)],
      [1, "5-lobed trumpet 五裂喇叭花", (s) => near(petalCount(s), 5, 5, 1.5) * near(s.petals.spread, 25, 60, 20)],
      [1, "sprawling stem 匍匐蔓生", (s) => near(s.stem.lean, 30, 60, 20)],
    ],
    preset: preset({
      stem: { shape: "curved", length: 0.7, thickness: 0.016, bend: 0.4, lean: 45, color: "#5a8a3a" },
      leaves: { shape: "heart", count: 6, size: 0.26, arrangement: "alternate", angle: 70, color: "#3f7a32" },
      petals: { shape: "pointed", count: 5, layers: 1, size: 0.1, curvature: -0.3, spread: 45, color: "#ffb21f", symmetry: "radial" },
      center: { type: "column", size: 0.02, height: 0.03, density: 40, color: "#f2d04a" },
      sepals: { count: 5, shape: "narrow", budCount: 1 },
      fruit: { shape: "long", count: 2, size: 0.22, width: 1, curve: 0.05, hang: 0.85, color: "#2f6a2a", husk: 0.05, huskColor: "#5a8a3a" },
      architecture: { mode: "single" },
    }),
  },
  {
    id: "brassicaceae", en: "Brassicaceae", zh: "十字花科", example: "羽衣甘蓝、油菜、白菜",
    needs: { sun: [40, 70, 90], water: [40, 60, 80], wind: 55 },
    abilities: ["耐寒", "叶可食"],
    features: [
      [4, "4 petals in a cross 十字形四瓣", (s) => near(petalCount(s), 4, 4, 1.2)],
      [2, "leafy rosette 叶丛", (s) => arranged(s, "rosette") * is(s.leaves.shape !== "succulent" && s.leaves.shape !== "compound")],
      [1, "big leaves 大叶", (s) => is(leafy(s)) * near(s.leaves.size, 0.18, 0.3, 0.06)],
      [1, "flower raceme 总状花序", (s) => is(flowering(s) && s.architecture.mode === "spike")],
    ],
    preset: preset({
      stem: { shape: "straight", length: 0.6, thickness: 0.014, bend: 0, lean: 3, color: "#6a8a6a" },
      leaves: { shape: "serrated", count: 12, size: 0.25, arrangement: "rosette", angle: 50, color: "#4f7f6a" },
      petals: { shape: "round", count: 4, layers: 1, size: 0.045, curvature: 0.1, spread: 80, color: "#f6dc3a", symmetry: "radial" },
      center: { type: "stamens", size: 0.012, height: 0.01, density: 6, color: "#e8b923" },
      sepals: { count: 4, shape: "narrow", budCount: 3 },
      architecture: { mode: "spike", flowers: 14 },
    }),
  },
  {
    id: "asparagaceae", en: "Asparagaceae", zh: "天门冬科", example: "虎尾兰、龙舌兰、芦笋",
    needs: { sun: [15, 50, 90], water: [10, 30, 55], wind: 60 },
    abilities: ["耐阴", "耐旱", "叶厚硬"],
    features: [
      [3, "upright sword leaves 直立剑叶", (s) => is(leafy(s)) * near(s.leaves.angle, 5, 25, 15)],
      [2, "leaves from the base 基生叶", (s) => arranged(s, "rosette")],
      [2, "long leaves 长叶", (s) => is(leafy(s)) * near(s.leaves.size, 0.2, 2, 0.08)], // 0.3 → 2 (agave): past the old slider end only
      [1, "thick or strap leaves 厚叶或带状叶", (s) => leafIs(s, "succulent", "slender")],
      [1, "6 small tepals 六片小花被", (s) => near(petalCount(s), 6, 6, 1.5) * near(s.petals.size, 0.03, 0.08, 0.04)],
    ],
    preset: preset({
      stem: { shape: "straight", length: 0.35, thickness: 0.006, bend: 0, lean: 3, color: "#8a9a6a" },
      leaves: { shape: "succulent", count: 8, size: 0.3, arrangement: "rosette", angle: 12, color: "#3f6a3a" },
      petals: { shape: "pointed", count: 6, layers: 1, size: 0.05, curvature: -0.5, spread: 70, color: "#f1ecd2", symmetry: "radial" },
      center: { type: "stamens", size: 0.01, height: 0.02, density: 6, color: "#e8e0b0" },
      sepals: { count: 0, budCount: 3 },
      architecture: { mode: "spike", flowers: 12 },
    }),
  },
  {
    id: "lauraceae", en: "Lauraceae", zh: "樟科", example: "牛油果、樟树、月桂",
    needs: { sun: [50, 75, 95], water: [40, 55, 75], wind: 50 },
    abilities: ["木本", "常绿", "结大果"],
    features: [
      [3, "tree 乔木", (s) => is(tree(s))],
      [2, "glossy oval leaves 椭圆革质叶", (s) => leafIs(s, "oval")],
      [2, "big one-seed fruit 大核果", (s) => near(fruitSize(s), 0.06, 0.16, 0.04) * is(s.fruit.shape === "round")],
      [1, "tiny flowers 小花", (s) => is(flowering(s)) * near(s.petals.size, 0.02, 0.06, 0.03)],
    ],
    preset: preset({
      stem: { shape: "curved", length: 1.4, thickness: 0.035, bend: 0.15, lean: 4, branches: 5, color: "#6a5040" },
      leaves: { shape: "oval", count: 60, size: 0.15, arrangement: "alternate", angle: 55, color: "#3a6a30" },
      petals: { shape: "pointed", count: 6, layers: 1, size: 0.03, curvature: 0.1, spread: 80, color: "#d8e0a0", symmetry: "radial" },
      center: { type: "stamens", size: 0.01, height: 0.008, density: 9, color: "#e8d060" },
      sepals: { count: 0, budCount: 0 },
      fruit: { shape: "round", count: 6, size: 0.1, width: 0.75, curve: 0.05, hang: 1, color: "#3a5a22", husk: 0.04, huskColor: "#5a4a30" },
      architecture: { mode: "tree" },
      patterns: { stem: BARK },
    }),
  },
  {
    id: "moraceae", en: "Moraceae", zh: "桑科", example: "菠萝蜜、无花果、桑树",
    needs: { sun: [60, 85, 100], water: [50, 70, 90], wind: 40 },
    abilities: ["木本", "结巨大果", "喜热"],
    features: [
      [3, "tree 乔木", (s) => is(tree(s))],
      [3, "huge fruit 巨大果", (s) => near(fruitSize(s), 0.2, 0.3, 0.06)],
      [1, "big leaves 大叶", (s) => is(leafy(s)) * near(s.leaves.size, 0.15, 0.3, 0.05)],
      [1, "fruit on the tree 结果", (s) => is(flowering(s) && s.fruit.count > 0)],
    ],
    preset: preset({
      stem: { shape: "straight", length: 1.6, thickness: 0.045, bend: 0, lean: 2, branches: 4, color: "#5a4a3a" },
      leaves: { shape: "oval", count: 56, size: 0.19, arrangement: "alternate", angle: 60, color: "#356a30" },
      petals: { count: 0, symmetry: "radial" },
      center: { type: "column", size: 0.02, height: 0.03, density: 40, color: "#a8b04a" },
      sepals: { count: 0, budCount: 0 },
      fruit: { shape: "long", count: 4, size: 0.24, width: 2.2, curve: 0, hang: 1, color: "#8a9a3a", husk: 0.03, huskColor: "#5a4a30" },
      architecture: { mode: "tree" },
      patterns: { stem: BARK, fruit: { type: "scales", scale: 30, color: "#4a5a1a", amount: 0.5, bump: 0.8 } },
    }),
  },
  {
    id: "arecaceae", en: "Arecaceae", zh: "棕榈科", example: "椰子、蛇皮果、棕榈",
    needs: { sun: [55, 80, 100], water: [40, 60, 80], wind: 75 },
    abilities: ["木本", "柔韧抗风", "喜热"],
    features: [
      // (2026-12-10: the Crown structure and frond leaves count too; a flowerless frond plant is a tree fern instead.
      // The size / thickness / height ranges reach past the old slider ends only, so older plants score as before.)
      [4, "crown of leaves 顶生叶冠", (s) => is(arranged(s, "crown") === 1 || crownMode(s))],
      [2, "big fronds 大羽状叶", (s) => leafIs(s, "compound", "slender", "frond", "fern") * near(s.leaves.size, 0.2, 2, 0.08) * (frondLeaf(s) && !flowering(s) ? 0 : 1)],
      [2, "unbranched trunk 不分枝树干", (s) => is(s.architecture.mode !== "branched" && s.architecture.mode !== "tree") * near(s.stem.thickness, 0.02, 0.2, 0.012)],
      [1, "tall 高", (s) => near(s.stem.length, 0.9, 5, 0.4)],
    ],
    preset: PALM,
    traitRef: preset({
      stem: { shape: "curved", length: 1.3, thickness: 0.03, bend: 0.2, lean: 8, color: "#7a6a52" },
      leaves: { shape: "compound", count: 11, size: 0.3, arrangement: "crown", angle: 70, color: "#3f7a32" },
      architecture: { mode: "single" },
    }),
  },
  {
    id: "musaceae", en: "Musaceae", zh: "芭蕉科", example: "香蕉、芭蕉",
    needs: { sun: [50, 75, 95], water: [55, 75, 95], wind: 25 },
    abilities: ["生长快", "需水多", "叶大易撕裂"],
    features: [
      [4, "paddle leaves 桨状大叶", paddleLeaf],
      [3, "crown on a pseudostem 假茎顶生叶冠", (s) => is(crownMode(s))],
      [1, "thick soft stem 粗假茎", (s) => is(crownMode(s)) * near(s.stem.thickness, 0.06, 0.2, 0.04)],
      [2, "hanging bunch 下垂果串", (s) => is(crownMode(s) && s.fruit.count > 0 && s.fruit.shape === "long") * near(s.architecture.bunchHang ?? 0.8, 0.6, 1, 0.3)],
    ],
    preset: BANANA,
  },
  {
    id: "strelitziaceae", en: "Strelitziaceae", zh: "鹤望兰科", example: "天堂鸟、旅人蕉",
    needs: { sun: [45, 70, 95], water: [35, 55, 75], wind: 45 },
    abilities: ["叶革质", "花期长"],
    features: [
      [4, "paddle leaves 桨状大叶", paddleLeaf],
      [3, "bird-like flower 鸟头状两侧对称花", (s) => is(crownMode(s) && bilateral(s))],
      [2, "short stem 茎短", (s) => is(crownMode(s)) * near(s.stem.length, 0, 0.6, 0.3)],
      [2, "leaves in a fan 扇形二列", (s) => is(crownMode(s)) * arranged(s, "alternate")],
    ],
    preset: STRELITZIA,
  },
  {
    id: "cycadaceae", en: "Cycadaceae", zh: "苏铁科", example: "苏铁、铁树",
    needs: { sun: [40, 70, 95], water: [20, 40, 65], wind: 70 },
    abilities: ["木本", "耐旱", "生长极慢"],
    features: [
      [4, "stiff fronds 坚硬羽叶", frondLeaf],
      [3, "short thick trunk 粗短树干", (s) => frondLeaf(s) * near(s.stem.length, 0.15, 1, 0.3) * near(s.stem.thickness, 0.08, 0.3, 0.04)],
      [3, "a cone, no petals 球果无花瓣", (s) => is(crownMode(s) && s.petals.count === 0 && s.center.type === "column")],
      [2, "crown 叶冠", (s) => is(crownMode(s))],
    ],
    preset: CYCAD,
  },
  {
    id: "cyatheaceae", en: "Cyatheaceae", zh: "桫椤科", example: "桫椤、树蕨",
    needs: { sun: [15, 40, 65], water: [60, 80, 98], wind: 25 },
    abilities: ["耐阴", "孢子繁殖", "喜湿"],
    features: [
      [5, "no flowers 无花", (s) => frondLeaf(s) * is(!flowering(s))],
      [3, "fern trunk 树干", (s) => frondLeaf(s) * near(s.stem.length, 0.8, 5, 0.4)],
      [2, "crown of fronds 顶生叶冠", (s) => frondLeaf(s) * is(arranged(s, "crown") === 1 || crownMode(s))],
    ],
    preset: TREE_FERN,
  },
];

export const CLASS_BY_ID = Object.fromEntries(CLASSES.map((c) => [c.id, c])) as Record<ClassId, PlantClass>;

// ---- classify ----
export interface Match {
  cls: PlantClass;
  score: number; // 0 – 1 similarity
  hits: { label: string; score: number }[]; // per feature
}

export function classify(s: PlantShapes): Match[] {
  return CLASSES.map((cls) => {
    let sum = 0, total = 0;
    const hits = cls.features.map(([w, label, f]) => {
      const v = f(s);
      sum += w * v;
      total += w;
      return { label, score: v };
    });
    return { cls, score: sum / total, hits };
  }).sort((a, b) => b.score - a.score);
}

// ---- continuous traits (结构决定功能) ----
const LEAF_WIDTH: Record<string, number> = { heart: 0.55, oval: 0.3, slender: 0.09, serrated: 0.28, succulent: 0.25, compound: 0.3, frond: 0.3, paddle: 0.26, drawn: 0.3 };

export interface Traits {
  leafArea: number; // m², rough total
  stemRadius: number;
  succulent: number; // 1 = thick leaves
  slender: number; // stem length / radius
}

export function traitsOf(s: PlantShapes): Traits {
  const l = s.leaves;
  return {
    leafArea: l.count * l.size * l.size * (LEAF_WIDTH[l.shape] ?? 0.3),
    stemRadius: s.stem.thickness,
    succulent: is(l.count > 0 && l.shape === "succulent"),
    slender: s.stem.length / s.stem.thickness,
  };
}

export interface Adjustment {
  text: string;
  water: number;
  wind: number;
}

export interface PlantNeeds extends Needs {
  /** The two closest classes and their share of the blend (sums to 1). */
  blend: { cls: PlantClass; score: number; share: number }[];
  abilities: string[];
  adjustments: Adjustment[];
}

const clamp = (x: number, lo = 0, hi = 100) => Math.min(hi, Math.max(lo, x));
const round = (x: number) => Math.round(x);

/** Needs of a plant: the two closest classes blended by similarity, then nudged by its traits. */
export function needsOf(spec: PlantSpec, matches = classify(shapesOf(spec))): PlantNeeds {
  // Shares are measured above the background: every class picks up some similarity from generic features (has
  // flowers, alternate leaves …), so the third-closest score is subtracted first. A preset (100 %) then gets almost
  // only its own class's needs, and a plant halfway between two classes gets about half of each.
  const [m1, m2, m3] = matches;
  const floor = m3 ? m3.score : 0;
  const w1 = m1.score - floor + 1e-6;
  const w2 = m2 ? m2.score - floor : 0;
  const top = w2 > 0.005 ? [[m1, w1], [m2, w2]] as const : [[m1, w1]] as const;
  const total = top.reduce((a, [, w]) => a + w, 0);
  const blend = top.map(([m, w]) => ({ cls: m.cls, score: m.score, share: w / total }));
  const mix = (get: (n: Needs) => number) => blend.reduce((a, b) => a + b.share * get(b.cls.needs), 0);
  const sun: Range3 = [0, 1, 2].map((i) => mix((n) => n.sun[i])) as Range3;
  const water: Range3 = [0, 1, 2].map((i) => mix((n) => n.water[i])) as Range3;
  let wind = mix((n) => n.wind);

  // Compare the plant with the presets of the same classes (blended the same way).
  const t = traitsOf(shapesOf(spec));
  const refs = blend.map((b) => ({ share: b.share, t: traitsOf(shapesOf(b.cls.traitRef ?? b.cls.preset)) }));
  const ref = (k: keyof Traits) => refs.reduce((a, r) => a + r.share * r.t[k], 0);
  const adjustments: Adjustment[] = [];
  const add = (text: string, water: number, wind: number) => {
    if (Math.abs(water) >= 1 || Math.abs(wind) >= 1) adjustments.push({ text, water: round(water), wind: round(wind) });
  };
  const dArea = Math.log2((t.leafArea + 0.004) / (ref("leafArea") + 0.004));
  add(dArea > 0 ? "叶面积更大 → 需水更多、更兜风" : "叶面积更小 → 需水更少", clamp(6 * dArea, -12, 12), clamp(-4 * dArea, -8, 8));
  const dThick = (t.stemRadius - ref("stemRadius")) / 0.02;
  add(dThick > 0 ? "茎更粗 → 更耐旱、更抗风" : "茎更细 → 不耐旱", clamp(-5 * dThick, -10, 10), clamp(6 * dThick, -10, 10));
  const dSucc = t.succulent - ref("succulent");
  add(dSucc > 0 ? "肉质厚叶 → 储水、耐旱" : "叶不够厚 → 储水少", -10 * dSucc, 0);
  const dSlender = Math.log2(t.slender / ref("slender"));
  add(dSlender > 0 ? "茎更高更细 → 抗风更差" : "茎更矮更粗 → 抗风更好", 0, clamp(-12 * dSlender, -20, 20));
  const dw = adjustments.reduce((a, x) => a + x.water, 0);
  wind += adjustments.reduce((a, x) => a + x.wind, 0);

  const shifted = water.map((v) => clamp(v + dw)) as Range3;
  return {
    sun: sun.map(round) as Range3,
    water: shifted.map(round) as Range3,
    wind: round(clamp(wind)),
    blend,
    abilities: [...new Set(blend.filter((b) => b.share >= 0.25).flatMap((b) => b.cls.abilities))], // the second class only if it has a real share
    adjustments,
  };
}
