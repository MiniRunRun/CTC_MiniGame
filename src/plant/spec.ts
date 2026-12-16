// Flower settings ("specs"): plain data the sliders edit and the 3D builders read.
// Units: meters and degrees. Keep this file free of three.js so specs stay small, saveable JSON.
// "drawn" shapes use a width profile (see profile.ts) the player drew on a drawing pad.
import type { FieldSpec } from "../scene/field";
import { sampleProfile } from "./profile";
import type { DeathStyle } from "./growth";
import type { FlowerHabit } from "./habit";
import type { LeafPose } from "./leafPose";

export type StemShape = "straight" | "curved" | "spiral";

export interface StemSpec {
  shape: StemShape;
  length: number; // 0.3 – 2
  thickness: number; // radius at the base, 0.005 – 0.05
  bend: number; // how strong the curve/spiral is, 0 – 1 (ignored for straight)
  lean: number; // growth direction: tilt away from vertical, 0 – 60°
  leanDirection: number; // compass direction of the tilt, 0 – 360°
  branches: number; // side branches, 1 – 6 (used by the "branched" architecture)
  color: string;
}

// succulent 肉质 = thick, puffed leaf (two bulging faces); compound 复叶 = pinnate frond, leaflets along a midrib.
// Big foliage (2026-12-10): frond 棕榈羽叶 = a palm / cycad leaf, a bare stalk then many long narrow leaflets in a
// V along the rachis; paddle 桨叶 = a banana / bird-of-paradise leaf, a long stalk then a broad oblong blade.
export type LeafShape = "heart" | "oval" | "slender" | "serrated" | "succulent" | "compound" | "frond" | "fern" | "paddle" | "drawn";
// rosette 莲座 = all leaves at the base of the stem, spiraling out in rings (succulents, ferns)
// crown 顶生叶冠 = all leaves at the top of the stem (palms)
export type LeafArrangement = "alternate" | "opposite" | "whorled" | "rosette" | "crown";

export interface LeafSpec {
  /** Garden only, never saved: mesh detail 0–1 for blades (plant/blade.ts). */
  detail?: number;
  shape: LeafShape;
  count: number; // total leaves, 0 – 60 (trees need many)
  size: number; // leaf length, 0.04 – 0.3
  arrangement: LeafArrangement; // 互生 1 per node / 对生 2 per node / 轮生 3 per node
  angle: number; // angle between leaf and stem, 15 – 90°
  color: string;
  drawn: number[]; // width profile used when shape = "drawn"
  pose?: LeafPose; // how the blade is bent (leafPose.ts); missing = the plant family's own
  damage?: number; // 0 – 1, holes and bitten edges as it dies (scene/leafDecay.ts); missing = 0.7
}

export type PetalShape = "round" | "pointed" | "wavy" | "drawn";
export interface PetalSpec {
  /** Garden only, never saved: mesh detail 0–1 for blades (plant/blade.ts). */
  detail?: number;
  shape: PetalShape;
  count: number; // per layer, 0 – 24 (0 = no petals, e.g. grasses; 1 = a single spathe that wraps the center)
  layers: number; // 1 = single, 2+ = multi-layer
  size: number; // petal length, 0.05 – 0.4
  curvature: number; // -1 (curls down/out) – 1 (curls up/in)
  spread: number; // opening angle from the stem axis: 10° closed – 120° drooping
  color: string;
  drawn: number[]; // width profile used when shape = "drawn"
  // Layering. stacked = every layer an identical ring moved up/down by layerGap (the user's Blender reference);
  // natural = inner layers smaller, more closed and turned.
  stack: boolean;
  layerGap: number; // vertical distance between stacked layers (negative stacks downward), -0.15 – 0.15
  // radial 辐射对称 = all petals alike; bilateral 两侧对称 = one big drooping lip petal, the rest smaller and raised
  // toward the opposite side (orchids)
  symmetry: "radial" | "bilateral";
}

export type CenterType = "disc" | "column" | "stamens";
import type { CenterForm } from "./centerForm";

export interface CenterSpec {
  type: CenterType;
  size: number; // diameter, 0.02 – 0.25
  height: number; // how far it sticks out, 0 – 0.15
  density: number; // number of florets / stamens, 0 – 400
  color: string;
  /** The center's own form (plant/centerForm.ts); unset = its family's, from `type`. */
  form?: CenterForm;
}

export type SepalShape = "pointed" | "round" | "narrow" | "drawn";
/** Bud form (plant/budForm.ts): "auto" (default) = from the family and the petals; round / oval / pointed = saved
 *  before 2026-12-12. */
export type BudShape = import("./budForm").BudChoice;

export interface SepalSpec {
  /** Garden only, never saved: mesh detail 0–1 for blades (plant/blade.ts). */
  detail?: number;
  count: number; // sepals under each flower, 0 – 10
  shape: SepalShape;
  budShape: BudShape;
  budCount: number; // unopened buds on the plant, 0 – 8
  color: string;
  drawnSepal: number[]; // width profile used when shape = "drawn"
  drawnBud: number[]; // radius profile (base → top) used when budShape = "drawn"
  /** Bud numbers the player set (Size, Wrap, Variation, Advanced); unset = from the form and the flower. */
  bud?: Partial<import("./budForm").BudParams>;
}

// none 无花 = flowerless (ferns): no flowers or buds at all
/**
 * Fruit 果实 (plant/fruit.ts): hangs on short stalks along the stem. A lathe along +Y (base at the stalk → tip).
 *   round 圆果 (berries, tomatoes) / pepper 辣椒形 (shoulder, tapering, can curve) / long 长条 (zucchini)
 * Husk 宿萼 = the calyx that stays on the fruit: small = a cap on top (pepper), 1 = a closed paper lantern
 * (golden berry 灯笼果).
 */
export type FruitShape = "round" | "pepper" | "long";
export interface FruitSpec {
  shape: FruitShape;
  count: number; // fruits on the plant, 0 – 20
  size: number; // fruit length, 0.01 – 0.3
  width: number; // 0.4 – 2.5, fatter or thinner than the shape's own proportions
  curve: number; // 0 – 1, the fruit bends sideways toward the tip (peppers)
  hang: number; // 0 (sticks out from the stem) – 1 (hangs straight down)
  color: string;
  husk: number; // 0 – 1, how far the calyx covers the fruit (0 = none)
  huskColor: string;
}

// tree 树 = the stem is a trunk with limbs that fork into twigs; leaves and fruits spread over the limbs
// crown 叶冠 = big foliage plants (palm, banana, bird of paradise, cycad): the stem is a trunk or pseudostem with every
// leaf in a crown at its top; flowers, buds and fruits sit on bunch stalks (inflorescences) leaving the crown
export type ArchitectureMode = "single" | "branched" | "spike" | "cluster" | "none" | "tree" | "crown";

export interface ArchitectureSpec {
  mode: ArchitectureMode; // 单茎单花 / 分枝多花 / 穗状花序 / 聚集式花序
  flowers: number; // flowers in a spike or cluster, 3 – 30 (crown: over all bunches, 1 – 30)
  /** Crown only: length of each bunch stalk in m (missing = from the plant's size). Number of bunches = stem branches. */
  bunchLength?: number;
  /** Crown only: 0 the bunch rises (bird of paradise) – 1 it hangs straight down (banana). Missing = 0.8. */
  bunchHang?: number;
}

/**
 * Build per part (构成, part of Form 形态), see build.ts. Same parts as materials.
 *   smooth = the normal surface
 *   pieces 拼块 = the part rebuilt from primitives scattered along its surface (copy-to-points). One system for
 *                 what used to be three: abstract petals (1 piece fitted to the part), Blocks 积木 (many small
 *                 cubes) and Cubes 立方体 (few big tilted gradient boxes) — those are now presets.
 *   fused 融合  = the same pieces as ellipsoids, melted together into one smooth blob (fused.ts). For petals,
 *                 `flower` melts the whole flower instead (all petals + stalks + a center ball).
 */
export type Primitive = "cube" | "sphere" | "gem" | "cone" | "torus" | "capsule";
export interface BuildSpec {
  mode: "smooth" | "pieces" | "fused";
  primitive: Primitive; // pieces only (fused always uses ellipsoids)
  count: number; // 1 – 120, pieces along the part's length (1 = one piece fitted to the whole part)
  scale: number; // 0.3 – 1.6, piece size vs its slot (< 1 leaves gaps, > 1 overlaps)
  width: number; // 0.1 – 2, piece width vs its length
  thickness: number; // 0.05 – 2, piece thickness vs its length
  variation: number; // 0 – 1, random size differences
  tilt: number; // 0 – 1, random turn away from the surface
  align: "follow" | "grid"; // 顺着走势: on the surface along the part / 网格: axis-aligned grid (pieces only)
  blend: number; // fused: 0 (sharp joins) – 1 (very melted)
  detail: number; // fused: mesh resolution 32 – 96
  flower: boolean; // fused petals: melt the whole flower (petals + stalks + center ball) into one shape
  stalk: number; // flower fusion: stalk length from the center to each petal, 0 – 0.3 m
  stalkWidth: number; // flower fusion: stalk radius at the center, 0.002 – 0.04 m
  /** Garden only, never saved: the most triangles a Pieces part may have; past it each primitive gets fewer
   *  segments (plant/build.ts template levels). */
  budget?: number;
  /** Flower row only, never saved: the size of one screen pixel there (m). Pieces get no more segments than can be seen. */
  sight?: number;
}

export type BuildPreset = "abstract" | "blocks" | "cubes";

/**
 * Presets for pieces (the three former separate features): build settings plus the coloring that goes with them.
 * `count` depends on the part's size.
 */
export function buildPreset(preset: BuildPreset, part: PartName): { build: Partial<BuildSpec>; color: Partial<ColorSpec> } {
  switch (preset) {
    case "abstract": // one squashed primitive per part, two-color top/underside stripes (Blender reference)
      return {
        build: { primitive: "sphere", count: 1, scale: 1, width: 0.6, thickness: 0.35, variation: 0, tilt: 0, align: "follow" },
        color: { by: "up", repeat: 2 },
      };
    case "blocks": // many small equal cubes, one gradient along the part
      return {
        build: { primitive: "cube", count: part === "stem" ? 80 : part === "sepals" ? 6 : 14, scale: 0.9, width: 1, thickness: 1, variation: 0, tilt: 0, align: "follow" },
        color: { by: "along", repeat: 1 },
      };
    case "cubes": // few big tilted boxes, each with its own gradient from the ramp
      return {
        build: { primitive: "cube", count: part === "stem" ? 14 : 2, scale: 1.15, width: 0.87, thickness: 0.65, variation: 0.6, tilt: 0.3, align: "follow" },
        color: { by: "piece", repeat: 1, spread: 0.8 },
      };
  }
}

/**
 * Color per part (颜色, shown in the Material category): ONE ramp + what picks the spot on it. Every material reads
 * it (scene/partColor.ts); geometry only stores where each point is (along the part, which piece).
 *   part   = the part's own Form colors, as built (no ramp) — the default, today's natural look
 *   along  = base → tip            up    = underside → top (object normal)
 *   facing = center → silhouette   noise = smooth 3D noise pattern
 *   piece  = each piece starts at its own random spot, with a gradient across it (Build = Pieces)
 *   image  = a small picture wrapped onto the part as visible pixels (scene/surface.ts); no picture yet → the ramp
 */
export type ColorBy = "part" | "along" | "up" | "facing" | "noise" | "piece" | "image" | "direction" | "texture";

export interface ColorSpec {
  by: ColorBy;
  ramp: string[]; // 2 – 5 colors, start → end
  repeat: number; // 1 – 6, the ramp repeats back and forth (stripes / contour rings)
  spread: number; // piece: 0 (one flat color per piece) – 1 (full gradient across each piece)
  image: string; // image: the picture as a small PNG data URL ("" = none yet); stored shrunk to ≤ 128 px
  pixels: number; // image: 4 – 128 pixels across the picture's longer side (fewer = chunkier pixels)
  mapping: "wrap" | "project"; // image: wrap 包裹 = across × along the part / project 三向投影 = triplanar from 3 sides
  // direction 光谱方向 (dragged on the Spectrum ball, ui/SpectrumBall.tsx): the ramp runs start → end along `dir`,
  // a unit vector in the part's own space (blades: x = toward the tip, y = front face, z = across).
  dir: [number, number, number];
  // shape 按形状 = straight across the part's shape (position); facing 按朝向 = by which way the surface faces (normal)
  dirBy: "shape" | "facing";
  // Shared color mapping (2026-12-10, every ramp: part color, Dream, Frost, Input, color by texture):
  shift?: number; // 0 – 1, slides the colors along the ramp (missing = 0)
  levels?: number; // 0 = smooth, 2 – 8 = that many flat bands (missing = 0)
  // by = "texture": the spot on the ramp comes from a texture (the shared texture engine, scene/texture.ts)
  texture?: { tex: MaskBy; scale: number; params?: Record<string, number[]>; map?: "solid" | "surface"; flow: number; sharp?: number; bleed?: number };
}

/** Ramp presets (from the user's references). */
export const RAMP_PRESETS: Record<string, string[]> = {
  "Cubes 立方体": ["#ff9a1f", "#f283c0", "#9fa3d6", "#8a7a2a", "#1f3a2a"],
  "Dream 梦境": ["#a9adc2", "#c9bfe6", "#b3a547", "#f0b3bd", "#f6f2f4"],
  "Blender 蓝粉": ["#e98bb0", "#5468e0"],
};

/**
 * Material per part (材质). Every part (stem, leaves, petals, center, sepals & buds) has its own:
 *   natural = lit by the scene lights (MeshStandardMaterial)
 *   pearl   = stylized "painted light" from a generated matcap (scene/matcap.ts)
 *   dream   = gradient-map shader with optional halo shell (scene/dreamMaterial.ts)
 *   glitch  = broken-video look: grey levels, stripes, neon accents, grain (scene/glitchMaterial.ts)
 * Materials are still images; all motion lives in AnimationSpec.
 * Materials are their own layer of the part (PartSpec.material), so changing a material never rebuilds geometry.
 */
/** natural / pearl / dream / glitch, or a drawn look (scene/look.ts): halftone 网点, dither 抖动, paint 颜料 (scene/paintFilm.ts),
 *  ink 水墨, toon 木刻卡通, pixel 像素, ps1. Drawn looks are Natural underneath, so Translucency / Pattern / Image still apply. */
export type MaterialType = "natural" | "pearl" | "dream" | "glitch" | "hydra" | "frost" | "heat" | "aura" | "halftone" | "dither" | "paint" | "ink" | "toon" | "pixel" | "ps1" | "airbrush";

/** Settings shared by the drawn looks (scene/look.ts). */
export interface LookSpec {
  size: number; // 2 – 24 screen px: halftone dot grid / dither cell / pixel size
  levels: number; // 2 – 16 steps: dither tones, paint / ink shading bands, pixel color steps
  paper: string; // halftone paper, dither light, paint / ink wash
  ink: string; // halftone black dots, dither dark, ink outline
  outline: number; // 0 – 1, ink outline width (airbrush: width of each contour line)
  // Airbrush 喷枪 (look.ts mode 8): soft sprayed shading Ink (dark) → part color → Paper (light), contour lines
  // following the edge in these colors (outermost first, 1 – 4), `gap` between them, `glow` = light at the edge.
  // Optional for older saves (missing = AIRBRUSH_DEFAULT).
  lines?: string[];
  gap?: number; // 0 – 1
  glow?: number; // 0 – 1
  metal?: number; // 0 – 1, Airbrush chrome reflection
}
/**
 * Paint 颜料 (owner, 2026-12-16: "the painting from the source-code analysis", justpainting.wtf; replaces the old posterized
 * Paint look): brushes lay wet paint on the part (paint/paintSim.ts), thick paint runs, then it dries and stays. The names
 * match the #paint page's settings (paint/paintStore.ts PaintSettings).
 */
export interface PaintFilmSpec {
  brushes: number; // 1 – 32 brushes at once
  speed: number; // 0.2 – 4 surface widths a second
  size: number; // 0.03 – 0.6 stroke width (share of a surface)
  length: number; // 0.1 – 3 stroke length (surface widths)
  thickness: number; // 5 – 120 µm laid by one pass (18 µm hides 63 %)
  curve: number; // 0 – 1 how much strokes bend
  bristles: number; // 0 – 1 streaks along a stroke
  colourMode: "tone" | "palette"; // tone: shades of the part's own color; palette: the colors below
  palette?: string[]; // missing = the part's own colors (its Color ramp)
  valueJitter: number; // 0 – 1 lighter / darker strokes
  hueJitter: number; // 0 – 0.5 warmer / cooler strokes
  dry: number; // 0.5 – 30 µm a second
  runs: number; // 0 – 4 how easily thick wet paint runs
  runDir: "tip" | "base";
  amount: number; // 0 – 1 paint shown over the part
  relief: number; // 0 – 3 how much thick paint stands up
  wetGloss: number; // 0 – 1 roughness while wet
  dryRough: number; // 0 – 1 roughness once dry
  time: number; // 1 – 60 s of painting; then the brushes stop and the paint dries and stays
  /** 0 – 1, how much of the paint's colour shows (missing = 1). 0 = strokes only 只留笔触: the relief and the gloss of
   *  the strokes on the part's own color (Natural's default brush, owner 2026-12-16). */
  color?: number;
  /** Which strokes (missing = from the settings): Random rolls a new one, so the strokes differ. */
  seed?: number;
}
export const PAINT_FILM_DEFAULT: PaintFilmSpec = {
  // the part's own colors as paint, a few seconds of painting: the strokes stay apart (long painting mixes them to one tone)
  brushes: 24, speed: 1.5, size: 0.2, length: 0.9, thickness: 40, curve: 0.35, bristles: 0.6, colourMode: "palette",
  valueJitter: 0.3, hueJitter: 0.08, dry: 6, runs: 1, runDir: "tip", amount: 1, relief: 1.2, wetGloss: 0.08, dryRough: 0.7, time: 4,
};
/** Brush 笔触 (owner, 2026-12-16: "Natural's default has the brush feel; keep the strokes, drop the colour, random"):
 *  the paint's strokes only, on the part's own color. Natural's default top layer (scene/paintFilm.ts). */
export const BRUSH_DEFAULT: PaintFilmSpec = { ...PAINT_FILM_DEFAULT, color: 0, relief: 2, seed: 1 };

/** Airbrush defaults, after the owner's reference: chrome over black-to-white spray. */
/** Colors offered when contour lines are switched on (outermost first): red, green, white, blue. */
export const AIRBRUSH_LINE_COLORS = ["#e8321e", "#1f8a3c", "#f2f2f2", "#2a4fd0"];
/** No contour lines by default (the owner asked to drop the strokes); add them with the Lines slider. */
export const AIRBRUSH_DEFAULT = { lines: [] as string[], gap: 0.35, glow: 0.45, metal: 0.85 };

/** Pearl (珍珠): ramp from the dark side of a ball to its highlight. */
export interface PearlSpec {
  shadow: string; // side away from the light
  body: string; // main body
  glow: string; // band around the highlight and the rim
  highlight: string; // the highlight spot (its center fades to white)
  highlightSize: number; // 0.05 – 0.7
  softness: number; // 0 (hard, toon-like edges) – 1 (smooth)
  rim: number; // how much the glow color shows on the edges, 0 – 1
  lightAngle: number; // where the highlight sits, 0 – 360° (90 = top)
  tint: boolean; // multiply by the part's own colors
}

/** Dream (梦境): the part's Color ramp drawn as a glowing, melting gradient (fringe, flow, edge fade, halo) —
 * unlike the screen effect (EffectSpec). Uses Color → By; "Part" falls back to facing (center → edge). */
/**
 * Frosted Dream 磨砂梦幻 (scene/frostMaterial.ts), after the owner's grainy glowing tubes: the Color ramp as a soft
 * unlit gradient, dithered by heavy grain, edges dissolving into a light color, and an optional second layer
 * (flecks / diagonal stripes) over part of the length.
 */
export interface FrostSpec {
  grain: number; // 0 – 1, how strong the grain dithers the gradient, edge and second layer
  grainSize: number; // 1 – 4 screen pixels per grain
  edge: number; // 0 – 1, how far the edges fade into edgeColor
  edgeColor: string;
  soft: number; // 0 – 1, edges also turn see-through (0 = solid)
  flow: number; // 0 – 1, soft noise wobble of the gradient (moves with Animation → Pattern)
  pattern: "none" | "flecks" | "stripes"; // second layer: 碎点 terrazzo flecks / 斜条纹 diagonal stripes
  patColor: string;
  patAmount: number; // 0 – 1
  patScale: number; // 1 – 30, size (flecks) / how many stripes around
  patWidth: number; // 0 – 1, fleck density / stripe width
  patTwist: number; // -1 – 1, stripes lean (0 = straight along the part)
  patFrom: number; // 0 – 1 along the part: where the layer starts…
  patTo: number; // …and ends
  patFade: number; // 0 – 0.5, soft fade at both ends
}

export const FROST_DEFAULT: FrostSpec = {
  grain: 0.6,
  grainSize: 1.5,
  edge: 0.6,
  edgeColor: "#ffffff",
  soft: 0,
  flow: 0.15,
  pattern: "none",
  patColor: "#7a4a9a",
  patAmount: 1,
  patScale: 8,
  patWidth: 0.4,
  patTwist: 0.5,
  patFrom: 0,
  patTo: 1,
  patFade: 0.15,
};

/**
 * Heat 热感 (scene/heatMaterial.ts): the owner's Heatfield artifact ("Photo heat") as a material. The part's own
 * light (facing + direct light, bent by liquid noise) is read through a looping heat palette in bands.
 */
export interface HeatSpec {
  palette: "solarize" | "thermal" | "solar" | "acid";
  bands: number; // 0.5 – 6, how many times the palette repeats over the heat range
  shift: number; // 0 – 1, palette offset
  warp: number; // 0 – 1, liquid noise bending the bands
  scale: number; // 0.5 – 8, size of that noise (repeats along the part)
  ripple: number; // 0 – 1, fine wobble on the bands
  rings: number; // 0 – 1, thin contour lines where heat changes fast
  core: number; // 0.3 – 1.2, heat above this burns to coreColor (1.2 = off)
  coreColor: string;
  light: number; // 0 (heat = facing the camera, halo round every outline) – 1 (heat = direct light)
  grain: number; // 0 – 0.25
  cycle: number; // 0 – 1, palette cycling speed (Animation → Pattern)
}

export const HEAT_DEFAULT: HeatSpec = {
  palette: "solarize",
  bands: 1.6,
  shift: 0,
  warp: 0.3,
  scale: 1.2,
  ripple: 0.1,
  rings: 0.4,
  core: 0.8,
  coreColor: "#ffffff",
  light: 0.35,
  grain: 0.06,
  cycle: 0.05,
};

export interface DreamSpec {
  fringe: number; // 0 – 1, rainbow edges (r/g/b read the ramp slightly apart)
  flow: number; // 0 – 1, noise wobble of the color bands (melted look)
  edge: number; // 0 – 1, edges fade out (makes the part transparent)
  halo: number; // 0 – 0.6, size of a soft glow shell around each copy of the part (0 = off; not on the stem)
  haloColor: string;
  haloOpacity: number; // 0 – 1
}

/** Glitch (故障): broken digital frame, from the user's grey/green glitch reference image. */
export interface GlitchSpec {
  dark: string; // grey levels, dark → light
  mid: string;
  light: string;
  accent: string; // neon accents on level edges and in random blocks
  accent2: string;
  levels: number; // 2 – 6 flat grey steps
  stripes: number; // 0 – 1, vertical line pattern on bright areas and random bands
  stripeWidth: number; // 2 – 12 screen pixels per stripe pair
  block: number; // 0 – 1, height of the horizontal glitch bands
  accents: number; // 0 – 1, how much green/cyan shows
  grain: number; // 0 – 1
}

/**
 * Pattern 图案 (Natural only, scene/surface.ts): a 3D pattern computed in the part's own space, so it runs through
 * the part like a solid material (no seams, also on fused shapes).
 */
export type PatternType =
  | "none" | "noise" | "cells" | "spots" | "scales" | "cracks" | "marble" | "wood"
  // after TSL Textures (scene/patterns.ts):
  | "brain" | "bricks" | "camouflage" | "caustics" | "circleDecor" | "circles" | "clouds" | "concrete" | "cork"
  | "crumpled" | "dalmatian" | "entangled" | "fordite" | "grid" | "halftone" | "isolayers" | "isolines" | "karst"
  | "neon" | "perlin" | "polka" | "processedWood" | "protozoa" | "veins" | "paving" | "clay" | "eggs" | "rust"
  | "satin" | "static" | "tiger" | "smoke" | "voronoi" | "drops" | "watermelon" | "waves" | "zebra" | "stars"
  | "gasGiant" | "photosphere"
  | "hammered" // Hammered 锤纹: smooth Voronoi F1 raised to a power (Blender's Voronoi Smooth F1 → Power → Bump)
  // Surface 沿表面 (scene/surface.ts): drawn in the part's own (across, along) coordinates, so they follow each
  // blade / wrap around each stem — stripes along a leaf, bands across a petal, dots on a ball, ikat zigzags.
  | "stripes" | "bands" | "dots" | "triangles" | "zigzag" | "checker";
export const LAYER_BLENDS = ["normal", "multiply", "screen", "add", "overlay"] as const;
export type LayerBlend = (typeof LAYER_BLENDS)[number];
export const MAX_LAYERS = 4;
/** One Pattern Layer: a texture of the shared engine (scene/texture.ts) laid over the part's color. */
export interface PatternLayer {
  on: boolean; // eye: off = kept but not drawn (and not compiled)
  /** "paint" = a Paint 颜料 layer (owner, 2026-12-16: wet paint as a layer, scene/paintFilm.ts): its brushes are in
   *  `paint`, Opacity scales its Amount; one a part, on Natural and the drawn looks; always over the textures. */
  type: PatternType | "paint";
  paint?: PaintFilmSpec;
  scale: number; // 1 – 40
  color: string; // the layer's color (a TSL Texture uses its own colors)
  opacity: number; // 0 – 1
  blend: LayerBlend;
  sharp: number; // 0 – 1
  bleed: number; // 0 – 1
  flow: number; // 0 – 1, drifts with time
  map: "solid" | "surface";
  params?: Record<string, number[]>; // TSL Texture sliders, per texture
  colors?: Record<string, string[]>;
}
export const LAYER_DEFAULT: PatternLayer = { on: true, type: "spots", scale: 6, color: "#3a2050", opacity: 0.8, blend: "normal", sharp: 0.4, bleed: 0, flow: 0, map: "solid" };
/** Natural's default layer: brush strokes only (BRUSH_DEFAULT). */
/** One of STROKE_SEEDS stroke sets, not `not`: a few only, so parts and plants share the films (scene/paintFilm.ts). */
export const STROKE_SEEDS = 8;
export const strokeSeed = (not?: number) => { let k; do k = 1 + Math.floor(Math.random() * STROKE_SEEDS); while (k === not); return k; };
export const brushLayer = (paint: Partial<PaintFilmSpec> = {}): PatternLayer => ({ ...LAYER_DEFAULT, type: "paint", opacity: 1, paint: { ...BRUSH_DEFAULT, ...paint } });

export interface PatternSpec {
  // none / noise 噪声 (fBm clouds) / cells 细胞 (Voronoi edges) / spots 斑点 / scales 鳞片 (each cell darkens to its
  // rim) / cracks 龟裂 (thin, wavy Voronoi lines at two sizes) / marble 大理石 (noise-bent veins) / wood 木纹 (rings)
  type: PatternType;
  scale: number; // 1 – 40, pattern repeats across the part's length
  color: string;
  amount: number; // 0 – 1, how strongly the pattern color shows
  bump: number; // 0 – 1, pattern raised as bumps (lighting only)
  holes: number; // 0 – 1, pattern cut out as holes (insect bites, lace)
  depth: number; // 0 – 1, volume: the pattern is also seen inside the part, glowing through (jelly / glass look)
  fade: number; // 0 – 1, pattern turns see-through (faded, worn petals)
  glow: number; // 0 – 1, pattern (and its Depth) gives off light in its color
  flow: number; // 0 – 1, pattern drifts through the part over time
  // TSL Textures (scene/tslTextures.ts): each one's own sliders and colors, kept per pattern so switching back
  // remembers them. Missing = that texture's defaults (optional so older flowers still load).
  params?: Record<string, number[]>;
  colors?: Record<string, string[]>;
  // Optional (older flowers load without them):
  map?: "solid" | "surface"; // solid 实体 (3D, through the part) or surface 沿表面 (follows each blade / wraps round)
  sharp?: number; // 0 – 1, soft gradient → hard two-tone edge
  bleed?: number; // 0 – 1, ikat 扎染: edges smeared in ragged threads along the part
  density?: number; // 0 – 1, Simple Styling's Density: how much of the part the pattern covers (missing = as drawn)
}

/**
 * Leaf 叶片质感 (Natural, thin blades only: scene/leafLook.ts), after Habel et al. 2007 "Physically Based Real-Time
 * Translucency for Leaves": a leaf's two sides look different (waxy glossy front, pale matte back), its veins show as
 * bumps and lighter lines, and light from behind passes through less where the leaf is thicker — so a backlit leaf
 * glows yellow-green with dark vein lines. The vein map is generated, not scanned.
 */
export interface LeafLookSpec {
  veins: number; // 0 – 1, how strongly the vein map shows (bumps, color, blocks light)
  veinCount: number; // 3 – 14 pairs of side veins
  gloss: number; // 0 (matte, hazel) – 1 (waxy, laurel): front side highlight
  back: number; // 0 – 1, back side paler and matte
  thickness: number; // 0 (thin, glows) – 1 (thick, little light gets through)
  vary: number; // 0 – 1, each copy a slightly different shade, yellowing toward the tip
  // Photo maps 照片贴图 (scene/leafPhoto.ts), optional so older flowers still load:
  photo?: LeafPhotoSpec | null; // front (upper side) photo
  backPhoto?: LeafPhotoSpec | null; // underside photo; without it the back uses the front photo, paler
  relief?: number; // −2 – 2, strength of the photo's normal map (negative = veins raised instead of sunk)
  displace?: number; // 0 – 1, the photo's height map moves the surface (broad bulges; the mesh is coarse)
}

/** A real leaf photo + marks; maps (UV, color, height, normal, thickness) are computed from it in the browser. */
export interface LeafPhotoSpec {
  src: string; // the photo, JPEG data URL ≤ 512 px
  base: [number, number]; // leaf base 叶柄 mark, fraction of the photo's width / height
  tip: [number, number]; // leaf tip 叶尖 mark
  cut: number; // 0.05 – 0.5, how different from the background a pixel must be to count as leaf
  darkVeins: boolean; // veins darker than the blade (most leaves: lighter)
  normalSrc: string; // optional uploaded normal map, same framing as the photo ("" = compute from the photo)
  heightSrc: string; // optional uploaded height / displacement map, same framing ("" = compute)
}

/** Texture 质感: how the surface is raised (scene/surfaceTexture.ts). */
export type TextureType = "none" | "fine" | "wrinkled" | "dimpled" | "pebbled" | "scaly" | "cracked";
export interface TextureSpec { type: TextureType; amount: number; scale: number } // amount 0 – 1, scale 2 – 16
export interface MaterialSpec {
  type: MaterialType;
  pearl: PearlSpec; // used when type = "pearl"
  dream: DreamSpec; // used when type = "dream"
  glitch: GlitchSpec; // used when type = "glitch"
  aura?: AuraSpec; // used when type = "aura" (Aura 光晕, scene/auraMaterial.ts); missing = AURA_DEFAULT
  heat?: HeatSpec; // used when type = "heat" (Heat 热感, scene/heatMaterial.ts); missing = HEAT_DEFAULT
  frost?: FrostSpec; // used when type = "frost" (Frosted Dream 磨砂梦幻, scene/frostMaterial.ts); missing = FROST_DEFAULT
  hydra?: GlitchFxSpec; // used when type = "hydra" (Hydra 故障纹理, scene/hydraMaterial.ts); missing = HYDRA_MATERIAL_DEFAULT
  /** Pattern Layers 图案图层 (scene/patternLayers.ts; docs/STYLE_PATTERN_REFACTOR_PLAN.md Phase 3): up to 4 more patterns
   *  drawn over the Pattern and the Field, bottom first, in the same shader. Natural, the drawn looks and Pearl.
   *  Missing / empty = none (every flower saved before: the shader is exactly as before). */
  layers?: PatternLayer[];
  // Natural only (scene/surface.ts, partMaterial.ts):
  translucency: number; // 0 – 1, light from behind shines through the thin part (透光)
  iridescence: number; // 0 – 1, thin-film rainbow that shifts with the view angle (虹彩, MeshPhysicalMaterial)
  sheen: number; // 0 – 1, soft velvet glow on the edges (绒面)
  sheenColor: string;
  // Wear 自然痕迹 (scene/wear.ts), Natural with no Pattern / Image only: procedural marks (cell grain, blemishes, dry
  // tips and edges, dew, fibres) that change color, roughness and relief together. 0 – 1; missing = WEAR_DEFAULT.
  wear?: number;
  /** Texture 质感 (scene/surfaceTexture.ts, 2026-12-15): a relief on top of colors and pattern. Missing = the part's light default. */
  texture?: TextureSpec;
  // Metal & Glass 金属与玻璃 (partMaterial.ts, after Blender's Glossy / Glass BSDF; docs/BLENDER_SHADERS_RESEARCH.md).
  // All optional (older flowers load): missing = the part's own roughness, no metal, no glass.
  gloss?: number; // 0 – 1 Roughness 粗糙度 override (0 = mirror, 1 = matte)
  metal?: number; // 0 – 1 metalness 金属
  glass?: number; // 0 – 1 transmission 玻璃 (see-through, bends what is behind); uses MeshPhysicalMaterial
  ior?: number; // 1 – 2.33 index of refraction 折射率; missing = GLASS_IOR_DEFAULT
  dispersion?: number; // 0 – 1 rainbow split 色散 at glass edges (three's dispersion × 5)
  /** 0 – 1 Glow 自发光 (Simple Styling's Light, 2026-12-10): the part gives off light in its own colors. Missing = 0. */
  glow?: number;
  // Color 颜色参数 (Simple Styling's Color, 2026-12-10). Missing = 1 / 1 / 0 (as before).
  saturation?: number; // 0 – 2: grey → as is → twice as vivid
  contrast?: number; // 0 – 2: flat → as is → hard
  /** 0 – 1 Light map 明暗映射: the lit result re-colored by its brightness through the part's colors (shadow →
   *  main → second), like a gradient map (Thermal's idea, in the part's own palette). */
  lightMap?: number;
  /** Light map colors: the part's own (shadow → main → second) or Heat (night blue → red → yellow → white, Thermal's
   *  palette). Missing = own. */
  mapColors?: "own" | "heat";
  // Edge 边缘 (Simple Styling's Edge, scene/edge.ts), 0 – 1 each; missing = 0
  edgeFade?: number; // see-through toward the edges
  outline?: number; // dark line along the edges (its width)
  grain?: number; // fine screen grain
  glitchFx?: number; // 0 – 1 Glitch 故障 (scene/edge.ts): screen bands shift sideways and break into grey, re-rolled ~8 times a second
  /** Drawing 画法 (scene/drawing.ts): the global Drawing, written in by scene/renderStyle.ts withRender when the
   *  plant is drawn; never saved with a flower. */
  drawing?: { steps: number; screen: "none" | "dots" | "grain" | "pixels"; size: number; outline: number; wobble: number };
  /** Garden only (bloomStyle.ts styledParts): the part hasn't come into its Styling yet, so the global Drawing leaves
   *  it plain too (2026-12-11: sunless plants came out all Pixel Art). */
  plain?: boolean;
  pattern: PatternSpec;
  /** Field 图案场 (scene/field.ts): the one parametric pattern, on trial on #pattern. Missing = off. */
  field?: FieldSpec;
  look: LookSpec; // used by the drawn looks (halftone … ps1)
  /** Paint 颜料 (type "paint", scene/paintFilm.ts): wet paint brushed on, running and drying. Missing = PAINT_FILM_DEFAULT. */
  paint?: PaintFilmSpec;
  leaf: LeafLookSpec; // Natural on thin blades (leaves, petals, sepals)
  petal?: number; // 0 – 1 petal look 花瓣质感 (Natural on petals, scene/petalLook.ts); missing = PETAL_LOOK_DEFAULT
  input?: TexInputSpec; // Input 输入 (scene/texInput.ts): a texture the style draws with; missing / tex "none" = off
  // The player's simple Styling choices (play/SimpleStyle.tsx), kept so a choice the current look can't draw (Pearl
  // under a drawn look, Bumps / Holes under an effect, the surface and rendering under an effect) comes back when
  // the look changes back. Never read by the renderer. Optional (missing = read from the fields above).
  simple?: SimpleChoice;
}

export interface SimpleChoice {
  surface?: "matte" | "glossy" | "metal" | "glass" | "velvet" | "iridescent" | "translucent" | "pearl";
  render?: MaterialType; // natural or a drawn look
  tex?: { tex: PatternType | "none"; apply: "color" | "relief" | "glow" | "cutout" | "lines"; amount: number; scale: number; density?: number };
}

/**
 * Input 输入 (scene/texInput.ts, docs/MASK_AS_INPUT_RESEARCH.md): any mask texture (same choices and settings as
 * Mix → Mask) fed into the style as a number 0–1 per pixel:
 *   color 颜色   the texture picks the color on the part's Color ramp (before lighting, so the style draws it)
 *   tone 明暗    the texture is the light / dark the style reads: Heat's heat, the drawn looks' tone (dot size…)
 *   lines 等高线 contour lines of the texture in the line color
 *   glow 发光    the texture gives off light, colored by the ramp
 */
export interface TexInputSpec {
  tex: MaskBy | "none";
  scale: number; // 1 – 40
  params?: Record<string, number[]>; // TSL texture sliders, per texture
  map?: "solid" | "surface";
  flow: number; // 0 – 1, the texture drifts through the part
  use: "color" | "tone" | "lines" | "glow";
  amount: number; // 0 – 1
  invert: boolean;
  lines: number; // 2 – 30 contour lines over 0–1
  color: string; // lines color
  sharp?: number; // 0 – 1, soft → hard edge (the shared texture engine, scene/texture.ts; missing = 0)
  bleed?: number; // 0 – 1, ikat-smeared edges (missing = 0)
}

export const TEX_INPUT_DEFAULT: TexInputSpec = {
  tex: "none",
  scale: 6,
  flow: 0,
  use: "color",
  amount: 1,
  invert: false,
  lines: 8,
  color: "#1c1830",
};

export const PETAL_LOOK_DEFAULT = 0.6;
export const GLASS_IOR_DEFAULT = 1.45;

/**
 * Animation per part (动画). Each part picks ONE motion; it moves only that part (see scene/animation.ts).
 * Works with every material.
 */
export type AnimationType = "none" | "sway" | "pulse" | "glitch" | "pattern";

export interface AnimationSpec {
  type: AnimationType; // none / 摇摆 sway / 呼吸 pulse / 故障 glitch tearing / 图案流动 pattern (Dream, Glitch only)
  amount: number; // 0 – 1, how strong
  glitchBlock: number; // 0 – 1, height of the tearing bands (glitch only)
  speed: number; // 0 – 1
  soft?: boolean; // the slight motion every flower of the player site has (scene/alive.ts): Natural's light band and waves are fainter
}

export const WIND_DEFAULT = { wind: 0.3, windSpeed: 0.5, windDir: 40 };

/** Whole-plant animation (整体动画): glitch tearing shared by every part, so the plant tears as one picture; and wind. */
export interface PlantAnimationSpec {
  glitch: number; // 0 – 1 (0 = off)
  glitchBlock: number; // 0 – 1, band height
  speed: number; // 0 – 1
  // Wind 风 (scene/animation.ts), always on top of everything else. Optional so older saves load (→ WIND_DEFAULT).
  wind?: number; // 0 – 1 strength (0 = still air)
  windSpeed?: number; // 0 – 1, how fast gusts and flutter run
  windDir?: number; // 0 – 360°, which way it blows
}

/**
 * The plant's parts (部件). Each has the same five layers (PartSpec). Sepals' settings also cover buds; the stem's
 * build / color / material / animation also cover receptacles (see scene/parts.ts for how each part is drawn).
 */
export type PartName = "stem" | "leaves" | "petals" | "center" | "sepals" | "fruit";
export const PART_NAMES: PartName[] = ["stem", "leaves", "petals", "center", "sepals", "fruit"];

/** Scene (场景): things that aren't part of the plant. */
export interface SceneSpec {
  background: string;
  ground: boolean; // show the ground disc and soft shadow
  // Photo look 照片感 (scene/PhotoPost.tsx): depth of field, ambient occlusion, haze, vignette, grain. Only while
  // every part is Natural / Pearl and no screen effect is on. Optional for older saves (missing = on, garden).
  photo?: boolean;
  backdrop?: "garden" | "plain"; // photo look: blurred garden behind the plant, or the Background color
  // Grass 草 (scene/grass.ts): tufts of grass on the soil, 0 – 1 (0 = none). Realistic materials + ground only.
  // Optional for older saves (missing = GRASS_DEFAULT).
  grass?: number;
  grassOn?: boolean; // show the grass 显示草坪 (missing = shown)
  grassLook?: GrassLookSpec; // grass shape and material (missing = GRASS_LOOK_DEFAULT)
  // World 世界: natural (soil, green grass, garden backdrop) or white 全白 — ground, grass, backdrop and haze all
  // white, like a white studio; only the plant keeps its colors. Missing = natural.
  world?: "natural" | "white";
  // Light 光影 (scene/Viewport.tsx SceneLights): soft 柔光 = light from all around, nothing goes dark (the old
  // default); cinema 电影光 = "stage 3" of the owner's VibeCoding video: no fill-everything light, a low warm key
  // with a cool fill, harder ambient occlusion, stronger vignette and grain. Missing = soft.
  light?: "soft" | "cinema";
  lightDark?: number; // cinema: 0 – 1, how dark the shadow side gets (missing = LIGHT_DARK_DEFAULT)
  lightWarm?: number; // cinema: 0 – 1, warm key / cool fill contrast (missing = LIGHT_WARM_DEFAULT)
  lightEnv?: number; // Environment 环境光: 0 – 2 × the room light from all around, both modes (missing = 1)
}
export const LIGHT_DARK_DEFAULT = 0.7;
/** Wear 自然痕迹 on plain Natural parts ("stage 2": the default flower is no longer one flat plastic color). */
export const WEAR_DEFAULT = 0.6;
export const LIGHT_WARM_DEFAULT = 0.6;
export const GRASS_DEFAULT = 0.6;

/** Grass blade shape 形态 and material 材质 (scene/grass.ts). Sizes are multipliers of the generated blades. */
export interface GrassLookSpec {
  height: number; // 0.3 – 2.5
  width: number; // 0.3 – 3
  curl: number; // 0 – 2, how far blades arc over
  tip: number; // 0 pointed 尖 – 1 round 圆
  base: string; // color at the root
  tipColor: string; // color at the tip
  dry: number; // 0 – 1, share of dry yellowed tufts
  gloss: number; // 0 – 1
  glow: number; // 0 – 1, sunlight through the blade
}
export const GRASS_LOOK_DEFAULT: GrassLookSpec = {
  height: 1, width: 1, curl: 1, tip: 0, base: "#2c3f1c", tipColor: "#658e34", dry: 0.12, gloss: 0.4, glow: 0.6,
};
/** Blade forms 形态 the panel offers as one-click starting points. */
export const GRASS_FORMS: Record<string, { label: string; look: Pick<GrassLookSpec, "height" | "width" | "curl" | "tip"> }> = {
  tufts: { label: "Tufts 草丛", look: { height: 1, width: 1, curl: 1, tip: 0 } },
  lawn: { label: "Lawn 草坪", look: { height: 0.55, width: 0.8, curl: 0.35, tip: 0 } },
  meadow: { label: "Meadow 野草", look: { height: 1.8, width: 0.85, curl: 1.5, tip: 0 } },
  broad: { label: "Broad 宽叶", look: { height: 0.8, width: 2.4, curl: 0.8, tip: 0.8 } },
};

/** Screen effect applied after the 3D is drawn (see scene/Effects.tsx). */
export type EffectMode = "none" | "dream" | "mono" | "glitch" | "aura";

/** Mono 黑白照片 (scene/Effects.tsx): black-and-white photo with glowing whites, after the user's reference. */
export interface MonoSpec {
  contrast: number; // 0.5 – 3
  brightness: number; // -0.5 – 0.5
  halation: number; // 0 – 1, whites glow and bleed into the dark around them
  soft: number; // 0 – 1, slight lens softness
  grain: number; // 0 – 1
}
export const MONO_DEFAULT: MonoSpec = { contrast: 1.5, brightness: 0, halation: 0.6, soft: 0.3, grain: 0.35 };

/**
 * Aura 光晕 (scene/auraFx.ts), after the owner's red-head reference: on a black background the subject is a soft
 * red glow that spills far past its outline (layer 1), with hard-edged flat patches of contrasting cool colors
 * inside (layer 2). Glow = the silhouette blurred a lot, colored by a 3-stop ramp; patches = the sharp picture,
 * slightly melted, cut into a few flat brightness levels and recolored by the palette.
 */
export interface AuraSpec {
  glow: number; // 0 – 1 how far the glow spreads
  strength: number; // 0.3 – 2 how bright the glow is (higher = more of the core color)
  glowRamp: string[]; // 3 sRGB colors: edge → body → core
  background: string;
  levels: number; // 2 – 6 flat brightness levels in the patches
  cut: number; // 0 – 1 how much of the bright parts become patches
  dark: number; // 0 – 1 how much of the dark parts become dark strokes (palette[0])
  melt: number; // 0 – 1 0 = patch shapes follow the picture exactly, 1 = soft blobby shapes
  palette: string[]; // 4 sRGB colors, dark → bright patch levels
  opacity: number; // 0 – 1 how solid the patches are
  flow: number; // 0 – 1 patches drift and change shape over time
  grain: number; // 0 – 1
  // Material only (Style Aura 光晕, scene/auraMaterial.ts); the screen effect ignores them. glow = halo shell size there.
  scale?: number; // 0.5 – 8 patch size (bigger = smaller patches); missing = 2.5
  light?: number; // 0 (glow = facing you) – 1 (glow = lit side); missing = 0.35
}
export const AURA_DEFAULT: AuraSpec = {
  glow: 0.6, strength: 1.1, glowRamp: ["#6a0a1c", "#e3213f", "#ff5c9e"], background: "#0b0b0b",
  levels: 4, cut: 0.42, dark: 0.3, melt: 0.5, palette: ["#4b5531", "#8fb27a", "#7fc9d1", "#dccbf2"], opacity: 0.9, flow: 0, grain: 0.25,
};

export interface EffectSpec {
  mode: EffectMode; // none / dream 梦境: blur + gradient map, like a blurred thermal photo
  blur: number; // 0 – 1, how soft/melted the image gets
  ramp: string[]; // 5 colors, dark → bright input brightness
  contrast: number; // 0.5 – 3, stretches the brightness before the ramp
  offset: number; // -0.5 – 0.5, slides the brightness along the ramp
  repeat: number; // 1 – 4, the ramp repeats → contour rings
  aberration: number; // 0 – 1, colored fringes at edges
  grain: number; // 0 – 1, film noise
  mono?: MonoSpec; // Mono 黑白照片 settings (missing = MONO_DEFAULT)
  glitch?: GlitchFxSpec; // Glitch 故障画面 settings (missing = GLITCH_FX_DEFAULT)
  aura?: AuraSpec; // Aura 光晕 settings (missing = AURA_DEFAULT)
}

/**
 * Glitch 故障画面 screen effect (scene/glitchFx.ts): a fixed Hydra-style chain, in this order —
 * source (the 3D picture and/or a generated noise / osc / voronoi) → warp → repeat → cut into rectangles and shift
 * some → bands step sideways → drag (pixelate into wide flat cells) → macroblocks → posterize into a small palette
 * → dither → 1 px stripes → grain → feedback trails. Built after the owner's Hydra references
 * (docs/GLITCH_RESEARCH.md). Every number is 0–1 unless noted.
 */
export interface GlitchFxSpec {
  // 1 Source 源
  source: "scene" | "noise" | "osc" | "voronoi"; // the generated source used by `mix`
  mix: number; // 0 = only the 3D picture, 1 = only the generated source
  genScale: number; // 1 – 40, size of the generated source
  warp: number; // bend the picture by noise (Hydra modulate)
  warpScale: number; // 1 – 20
  flow: number; // how fast the generated source and warp move
  // 2 Cut 切块
  repeatX: number; // 1 – 6 tiles across (Hydra repeat)
  repeatY: number; // 1 – 6 tiles down
  cols: number; // 1 – 6 rectangles across
  rows: number; // 1 – 16 rectangles down
  blocks: number; // chance a rectangle is shifted
  shift: number; // how far (fraction of the screen)
  // 3 Drag 拉伸
  drag: number; // chance a row of rectangles is dragged into flat cells
  cellsX: number; // 1 – 400 cells across (few = long horizontal bars)
  cellsY: number; // 1 – 400 cells down
  steps: number; // 1 – 60 thin bands that step sideways (Hydra modulateScrollX)
  step: number; // how far they step
  // 4 Blocks 宏块
  blockPx: number; // 4 – 64 px
  blocky: number; // chance a block is flattened
  // 5 Color 配色
  palette: string[]; // 2 – 6 sRGB colors: darkest input → first color
  levels: number; // 2 – 8 flat levels (posterize)
  contrast: number; // 0.5 – 3
  offset: number; // -0.5 – 0.5
  invert: boolean;
  dither: number; // ordered (Bayer) dots on the steps between levels
  // 6 Texture 纹理
  stripes: number; // 1 px-style vertical lines
  stripeWidth: number; // 1 – 8 px
  stripeFrom: number; // 0 – 7: lines only on levels ≥ this
  stripeColor: string;
  grain: number;
  // 7 Time 时间
  fps: number; // 0 – 30 how often cuts / blocks re-roll (0 = frozen)
  feedback: number; // 0 – 0.95 trails: keep part of the last frame (Hydra src(o0))
  drift: number; // -1 – 1 trails slide sideways
  seed: number; // picks a different random layout
}

export const GLITCH_FX_DEFAULT: GlitchFxSpec = {
  source: "noise", mix: 0.8, genScale: 4, warp: 0.15, warpScale: 3, flow: 0.2,
  repeatX: 1, repeatY: 1, cols: 2, rows: 6, blocks: 0.5, shift: 0.08,
  drag: 0.6, cellsX: 12, cellsY: 220, steps: 14, step: 0.15,
  blockPx: 16, blocky: 0.15,
  palette: ["#dcdcdc", "#3ee8a8", "#6a4fd8"], levels: 3, contrast: 1.4, offset: 0, invert: true, dither: 0.2,
  stripes: 0.6, stripeWidth: 1, stripeFrom: 1, stripeColor: "#e8e8e8", grain: 0.25,
  fps: 10, feedback: 0, drift: 0, seed: 1,
};

/**
 * Hydra 故障纹理 material default (scene/hydraMaterial.ts), after the owner's favorite texture: warped noise in three
 * flat colors (light grey, mint, indigo), cut into rows along the part that each slide sideways, pixel-sharp edges.
 */
export const HYDRA_MATERIAL_DEFAULT: GlitchFxSpec = {
  ...GLITCH_FX_DEFAULT,
  source: "noise", mix: 1, genScale: 7, warp: 0.6, warpScale: 3, flow: 0.3,
  cols: 1, rows: 9, blocks: 0.85, shift: 0.25,
  drag: 0, steps: 0, step: 0,
  blockPx: 4, blocky: 1,
  palette: ["#dcdcdc", "#78e6b0", "#6650d0"], levels: 3, contrast: 2.6, offset: 0, invert: false, dither: 0.15,
  stripes: 0, grain: 0.08, fps: 6,
};

/** Shape settings per part (外形, the Form category's first block). */
export interface PartShapes {
  stem: StemSpec;
  leaves: LeafSpec;
  petals: PetalSpec;
  center: CenterSpec;
  sepals: SepalSpec;
  fruit: FruitSpec;
}

/**
 * Everything about one part, in pipeline order:
 *   shape → build (smooth / pieces / fused) → color (ramp) → material (lighting style) → animation.
 * Growing State will be the next layer.
 */
/** What decides where material B shows (Mix 融合): a 3D pattern, or along the part / which way it faces up. */
export type MaskBy = Exclude<PatternType, "none"> | "along" | "up";
/**
 * Mix 融合 (scene/mix.ts, made in the Lab 实验室): a second material B, with its own Color, laid over the part's
 * material A where a mask says so. blend: cut 切分 (hard border, opaque) / mix 渐变 (soft see-through) /
 * add 叠光 (B adds light) / multiply 正片叠底 (B darkens / tints A).
 */
export interface MixSpec {
  on: boolean;
  material: MaterialSpec;
  color: ColorSpec;
  mask: MaskBy;
  scale: number; // 1 – 40, mask pattern size (along / up ignore it)
  balance: number; // 0 – 1, how much of the part becomes B
  softness: number; // 0 – 1, soft border between A and B
  invert: boolean;
  maskParams?: Record<string, number[]>; // TSL Texture masks: their own sliders (per pattern), see PatternSpec.params
  flow: number; // 0 – 1, the mask drifts through the part
  blend: "cut" | "mix" | "add" | "multiply";
  maskMap?: "solid" | "surface"; // pattern masks: solid 3D 实体 or along the surface 沿表面 (missing = solid)
  maskSharp?: number; // 0 – 1, soft → hard mask texture (scene/texture.ts; missing = 0)
  maskBleed?: number; // 0 – 1, ikat-smeared mask texture (missing = 0)
}

export interface PartSpec<S> {
  shape: S;
  build: BuildSpec;
  color: ColorSpec;
  material: MaterialSpec;
  animation: AnimationSpec;
  mix: MixSpec;
}
export type PartLayer = keyof PartSpec<unknown>;
export type PartsSpec = { [P in PartName]: PartSpec<PartShapes[P]> };

/** Growing State 生长状态 timing in days (docs/GROWTH_RESEARCH.md). Defaults come per plant class (plant/growth.ts). */
export interface GrowthTiming {
  germinate: number; // sowing → the hook breaks the soil (emergence)
  vegetative: number; // emergence → the first flower opens (nodes and leaves appear one after another)
  internode: number; // one internode takes this long to stretch
  leaf: number; // one leaf takes this long to grow and unfold
  bud: number; // a flower bud swells this long before it opens
  open: number; // a flower takes this long to open
  bloom: number; // a flower stays open this long, then wilts and drops its petals
  flowering: number; // the flowers open one after another over this many days
  fruit: number; // a fruit takes this long to grow
  life: number; // sowing → the whole plant starts to decline
  decline: number; // yellowing → dry → dead
  /** Garden, one growth cycle (2026-12-11): opened flowers stay open and old leaves stay green; the plant holds its
   *  final state instead of ageing. */
  hold?: boolean;
}

/** Growing State: the plant at one day of its life, from sowing to death. Off = the finished plant as designed. */
export interface GrowthSpec {
  on: boolean;
  day: number; // days since sowing
  auto: boolean; // timing from the plant class (true) or the edited `timing` (false)
  timing: GrowthTiming; // used when auto = false
  speed: number; // Play: seconds for the whole life (sowing → death), whatever the cycle length
  underground: boolean; // see-through ground, so the seed and roots show
  death?: DeathStyle; // how it dies (growth.ts); missing in older saves = "scatter" (the default since 2026-12-09)
  habit?: FlowerHabit; // flowering habit (habit.ts); missing = the plant class's own
}

import type { VineSkeleton } from "./vineLayout";
import type { EnvResponse } from "./response";
export interface PlantSpec {
  parts: PartsSpec;
  architecture: ArchitectureSpec;
  plantAnimation: PlantAnimationSpec;
  scene: SceneSpec;
  effect: EffectSpec;
  growth: GrowthSpec;
  /** How strongly it responds to the garden's sun, water and wind (plant/response.ts): only the values the player
   *  set in Construct; the rest follow its form. Saved with the plant. */
  response?: Partial<EnvResponse>;
  /** Garden only, never saved: how the garden's sun, water and wind shape this plant (plant/environment.ts). */
  look?: PlantLook;
  /** Garden only, never saved: grown as a vine along this skeleton (plant/vineLayout.ts) instead of standing. */
  vine?: VineSkeleton;
}

/** Environment shaping (garden): multipliers are 1 and angles 0 for the plant as designed. */
export interface PlantLook {
  flower: number; // × flower and bud size
  open: number; // × how open flowers are
  leaf: number; // × leaf size
  thick: number; // × stem thickness
  height: number; // × stem length
  leafDroop: number; // ° added to the leaf angle (leaves hang lower)
  lean: number; // ° stem lean from the sun and wind, added to the designed lean
  leanDir: number; // ° compass direction of that lean, in the plant's own space
  sunDir: number; // ° where the sun is, in the plant's own space
  face: number; // 0 – 1, how far flower heads turn to face the sun
  vigor: number; // × how many leaves, flowers and branches it grows (lush in the sun, sparse in the shade)
  wilt?: number; // 0 – 1 (garden stress, 2026-12-10): leaves, flowers and stem dry toward brown by this much
  tint?: number; // brightness of the whole plant (added to each part's own; individual variation, 2026-12-10)
  hue?: number; // −1 cool … 1 warm, the whole plant
  seed?: number; // its own stem nodes and turns (plant/stemAxis.ts); missing = the designed plant's own
}

/** What layout / assemble need: every part's shape plus the architecture. */
export type PlantShapes = PartShapes & { architecture: ArchitectureSpec };
export function shapesOf(spec: PlantSpec): PlantShapes {
  const p = spec.parts;
  return { stem: p.stem.shape, leaves: p.leaves.shape, petals: p.petals.shape, center: p.center.shape, sepals: p.sepals.shape, fruit: p.fruit.shape, architecture: spec.architecture };
}

/** Default material: natural, with pearl and dream settings ready for when the player switches. */
export const LEAF_OFF: LeafLookSpec = { veins: 0, veinCount: 7, gloss: 0, back: 0, thickness: 0.3, vary: 0 };
/** Leaves start with the realistic leaf look switched on. */
const LEAF_ON: LeafLookSpec = { veins: 0.6, veinCount: 7, gloss: 0.4, back: 0.5, thickness: 0.35, vary: 0.3 };

function material(halo: number, translucency = 0, leaf: LeafLookSpec = LEAF_OFF): MaterialSpec {
  return {
    type: "natural",
    translucency,
    leaf,
    iridescence: 0,
    sheen: 0,
    sheenColor: "#fff0f6",
    layers: [brushLayer()], // Brush 笔触: Natural's default (BRUSH_DEFAULT)
    pattern: { type: "none", scale: 8, color: "#3a2a4a", amount: 0.6, bump: 0, holes: 0, depth: 0, fade: 0, glow: 0, flow: 0 },
    look: { size: 6, levels: 4, paper: "#f4efe4", ink: "#1d1a24", outline: 0.5 },
    // Pearl defaults are picked from the user's reference image (lavender-pink highlight, olive glow, off-white body).
    pearl: {
      shadow: "#8f88a6",
      body: "#ece6dd",
      glow: "#b5a630",
      highlight: "#e3b6f2",
      highlightSize: 0.35,
      softness: 0.55,
      rim: 0.45,
      lightAngle: 100,
      tint: false,
    },
    // Dream defaults follow the user's blurred reference: lavender-grey center, olive, pink, white edge.
    dream: {
      fringe: 0.4,
      flow: 0.3,
      edge: 0,
      halo,
      haloColor: "#f0b3bd",
      haloOpacity: 0.55,
    },
    // Glitch defaults are measured from the user's reference image (pixel colors, ~4–7 px stripes).
    glitch: {
      dark: "#3e3e3e",
      mid: "#a4a4a4",
      light: "#f0f0f0",
      accent: "#07fe15",
      accent2: "#31ceb4",
      levels: 3,
      stripes: 0.5,
      stripeWidth: 5,
      block: 0.4,
      accents: 0.35,
      grain: 0.4,
    },
  };
}

/** Default build: smooth, with cube settings ready for when the player switches. */
// Default pieces settings = the Cubes preset.
function build(part: PartName): BuildSpec {
  return {
    mode: "smooth",
    primitive: "cube",
    count: 2,
    scale: 1,
    width: 1,
    thickness: 1,
    variation: 0,
    tilt: 0,
    align: "follow",
    blend: 0.5,
    detail: 64,
    flower: part === "petals",
    stalk: 0.12,
    stalkWidth: 0.012,
    ...buildPreset("cubes", part).build,
  };
}

/** Default color: the part's own colors; ramp ready for when the player picks a driver. */
function paint(ramp: string[]): ColorSpec {
  return { by: "part", ramp, repeat: 1, spread: 0.8, image: "", pixels: 24, mapping: "wrap", dir: [0.6, 0.8, 0], dirBy: "shape" };
}

/** Default Mix: off; B = Pearl with the part's own colors, split by cells. */
export function mixDefault(color: ColorSpec): MixSpec {
  return {
    on: false,
    material: { ...material(0), type: "pearl", layers: undefined },
    color,
    mask: "cells",
    scale: 6,
    balance: 0.5,
    softness: 0.15,
    invert: false,
    flow: 0,
    blend: "cut",
  };
}

/** Default animation: everything still. */
function animation(): AnimationSpec {
  return { type: "none", amount: 0.5, glitchBlock: 0.4, speed: 0.5 };
}

export const DEFAULT_SPEC: PlantSpec = {
  parts: {
    stem: {
      shape: {
        shape: "curved",
        length: 1,
        thickness: 0.018,
        bend: 0.35,
        lean: 10,
        leanDirection: 30,
        branches: 3,
        color: "#4f8a3c",
      },
      build: build("stem"),
      color: paint(["#2f5d2a", "#4f8a3c", "#b8e07a"]),
      material: material(0),
      animation: animation(),
      mix: mixDefault(paint(["#2f5d2a", "#4f8a3c", "#b8e07a"])),
    },
    leaves: {
      shape: {
        shape: "oval",
        count: 6,
        size: 0.16,
        arrangement: "alternate",
        angle: 50,
        color: "#4a8a3a",
        // Starter drawing: a lobed leaf (like oak), so "Drawn" looks different from the presets before the player draws.
        drawn: sampleProfile((v) => 0.2 * Math.pow(4 * v * (1 - v), 0.6) * (0.75 + 0.25 * Math.sin(v * Math.PI * 8))),
      },
      build: build("leaves"),
      color: paint(["#2f6b2a", "#4a8a3a", "#d9f2a6"]),
      material: material(0, 0.6, LEAF_ON),
      animation: animation(),
      mix: mixDefault(paint(["#2f6b2a", "#4a8a3a", "#d9f2a6"])),
    },
    petals: {
      shape: {
        shape: "round",
        count: 8,
        layers: 2,
        size: 0.17,
        curvature: 0.25,
        spread: 70,
        color: "#e98bb0",
        // Starter drawing: a spoon-shaped petal, narrow at the base and wide near the tip.
        drawn: sampleProfile((v) => 0.34 * Math.pow(Math.sin(Math.PI * v), 0.5) * (0.4 + 0.6 * v)),
        stack: false,
        layerGap: 0.05,
        symmetry: "radial",
      },
      build: build("petals"),
      color: paint(["#ff9a1f", "#f283c0", "#9fa3d6", "#8a7a2a", "#1f3a2a"]),
      material: material(0.25, 0.6), // petals get a halo by default when switched to Dream
      animation: animation(),
      mix: mixDefault(paint(["#ff9a1f", "#f283c0", "#9fa3d6", "#8a7a2a", "#1f3a2a"])),
    },
    center: {
      shape: {
        type: "disc",
        size: 0.07,
        height: 0.02,
        density: 120,
        color: "#e8b923",
      },
      build: build("center"),
      color: paint(["#7a4a12", "#e8b923", "#ff8a3d"]),
      material: material(0),
      animation: animation(),
      mix: mixDefault(paint(["#7a4a12", "#e8b923", "#ff8a3d"])),
    },
    sepals: {
      shape: {
        count: 5,
        shape: "pointed",
        budShape: "auto",
        budCount: 1,
        color: "#5d9a45",
        drawnSepal: sampleProfile((v) => 0.16 * Math.pow(1 - v, 0.8) * Math.pow(Math.min(1, v * 6), 0.5)),
        drawnBud: sampleProfile((v) => 0.35 * Math.sin(Math.PI * Math.pow(v, 0.6))),
      },
      build: build("sepals"),
      color: paint(["#3c6e2c", "#5d9a45", "#d9f2a6"]),
      material: material(0, 0.4),
      animation: animation(),
      mix: mixDefault(paint(["#3c6e2c", "#5d9a45", "#d9f2a6"])),
    },
    fruit: {
      shape: {
        shape: "round",
        count: 0, // no fruit by default
        size: 0.05,
        width: 1,
        curve: 0,
        hang: 0.7,
        color: "#d8322a",
        husk: 0.12,
        huskColor: "#4f8a3c",
      },
      build: build("fruit"),
      color: paint(["#3f7a2a", "#e8b923", "#d8322a"]), // unripe → ripe, for Color → Along
      material: material(0, 0.3),
      animation: animation(),
      mix: mixDefault(paint(["#3f7a2a", "#e8b923", "#d8322a"])),
    },
  },
  architecture: {
    mode: "single",
    flowers: 12,
  },
  plantAnimation: { glitch: 0, glitchBlock: 0.4, speed: 0.5, ...WIND_DEFAULT },
  growth: {
    on: false,
    day: 0,
    auto: true,
    timing: { germinate: 9, vegetative: 41, internode: 6, leaf: 10, bud: 6, open: 0.5, bloom: 1, flowering: 25, fruit: 20, life: 95, decline: 20 },
    speed: 20,
    underground: true,
    death: "scatter", // owner, 2026-12-09: plants blow away (飘散) by default
  },
  // Simple default (owner, 2026-12-08): just the flower on white — white world, no ground, no photo finish.
  // Ground, grass, Photo Look and Cinema light are all one click away in Scene 场景.
  scene: {
    background: "#ffffff",
    ground: false,
    photo: false,
    backdrop: "garden",
    world: "white",
  },
  // Dream defaults are picked from the user's reference image: white background, pink halos, olive, lavender-grey shapes.
  effect: {
    mode: "none",
    blur: 0.5,
    ramp: ["#f1f3f6", "#f0b3bd", "#b3a547", "#c9bfe6", "#a9adc2"],
    contrast: 1.4,
    offset: 0,
    repeat: 1,
    aberration: 0.35,
    grain: 0.15,
  },
};
