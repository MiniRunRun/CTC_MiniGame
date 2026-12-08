// Pattern catalog 图案库: every 3D pattern (Natural → Pattern, Lab / Mix mask), with its GLSL id and menu group.
// The list follows TSL Textures by Pavel Boytchev (https://boytchev.github.io/tsl-textures/, MIT), rewritten as plain
// WebGL GLSL from their look (not ported code): each returns one 0–1 value, so it works with Pattern color / bump /
// holes / depth / glow and as a Mix mask. Left out on purpose: whole-object textures (planet, dyson-sphere,
// darth-maul, scream, scepter-head, cave-art) and the shape deformers (rotator, scaler, supersphere, translator).
import type { PatternType } from "../plant/spec";

export interface PatternInfo {
  value: Exclude<PatternType, "none">;
  label: string;
  group: string;
}

export const PATTERN_GROUPS = ["Surface 沿表面", "Basic 基础", "Nature 自然", "Animal 动物", "Stone & Material 材质", "Geometric 几何", "Light 光"];

/** Order = GLSL id (patternAt(type, p) in glsl.ts); never reorder, only append (ids are in saved flowers by name, not number, but keep it tidy). */
export const PATTERNS: PatternInfo[] = [
  { value: "noise", label: "Noise 噪声", group: "Basic 基础" }, // 1
  { value: "cells", label: "Cells 细胞", group: "Basic 基础" },
  { value: "spots", label: "Spots 斑点", group: "Basic 基础" },
  { value: "scales", label: "Scales 鳞片", group: "Animal 动物" },
  { value: "cracks", label: "Cracks 龟裂", group: "Stone & Material 材质" },
  { value: "marble", label: "Marble 大理石", group: "Stone & Material 材质" },
  { value: "wood", label: "Wood 木纹", group: "Stone & Material 材质" },
  { value: "brain", label: "Brain 脑纹", group: "Nature 自然" }, // 8
  { value: "bricks", label: "Bricks 砖墙", group: "Geometric 几何" },
  { value: "camouflage", label: "Camouflage 迷彩", group: "Nature 自然" },
  { value: "caustics", label: "Caustics 水光", group: "Light 光" },
  { value: "circleDecor", label: "Circle Decor 圆环饰", group: "Geometric 几何" },
  { value: "circles", label: "Circles 同心圆", group: "Geometric 几何" },
  { value: "clouds", label: "Clouds 云", group: "Nature 自然" },
  { value: "concrete", label: "Concrete 混凝土", group: "Stone & Material 材质" },
  { value: "cork", label: "Cork 软木", group: "Stone & Material 材质" },
  { value: "crumpled", label: "Crumpled Fabric 皱布", group: "Stone & Material 材质" },
  { value: "dalmatian", label: "Dalmatian 斑点狗", group: "Animal 动物" },
  { value: "entangled", label: "Entangled 缠绕", group: "Geometric 几何" },
  { value: "fordite", label: "Fordite 层叠彩", group: "Stone & Material 材质" },
  { value: "grid", label: "Grid 网格", group: "Geometric 几何" },
  { value: "halftone", label: "Halftone 网点", group: "Geometric 几何" },
  { value: "isolayers", label: "Isolayers 等高层", group: "Nature 自然" },
  { value: "isolines", label: "Isolines 等高线", group: "Nature 自然" },
  { value: "karst", label: "Karst Rock 喀斯特岩", group: "Stone & Material 材质" },
  { value: "neon", label: "Neon Lights 霓虹", group: "Light 光" },
  { value: "perlin", label: "Perlin Noise 柔噪声", group: "Basic 基础" },
  { value: "polka", label: "Polka Dots 波点", group: "Geometric 几何" },
  { value: "processedWood", label: "Processed Wood 板材", group: "Stone & Material 材质" },
  { value: "protozoa", label: "Protozoa 原生虫", group: "Nature 自然" },
  { value: "veins", label: "Reticular Veins 网状脉", group: "Nature 自然" },
  { value: "paving", label: "Roman Paving 石板路", group: "Stone & Material 材质" },
  { value: "clay", label: "Rough Clay 粗陶", group: "Stone & Material 材质" },
  { value: "eggs", label: "Runny Eggs 荷包蛋", group: "Nature 自然" },
  { value: "rust", label: "Rust 锈", group: "Stone & Material 材质" },
  { value: "satin", label: "Satin 缎面", group: "Stone & Material 材质" },
  { value: "static", label: "Static Noise 雪花屏", group: "Basic 基础" },
  { value: "tiger", label: "Tiger Fur 虎纹", group: "Animal 动物" },
  { value: "smoke", label: "Turbulent Smoke 烟", group: "Nature 自然" },
  { value: "voronoi", label: "Voronoi Cells 色块", group: "Geometric 几何" },
  { value: "drops", label: "Water Drops 水珠", group: "Nature 自然" },
  { value: "watermelon", label: "Watermelon 西瓜纹", group: "Nature 自然" },
  { value: "waves", label: "Waves 波浪", group: "Nature 自然" },
  { value: "zebra", label: "Zebra Lines 斑马纹", group: "Animal 动物" },
  { value: "stars", label: "Stars 星点", group: "Light 光" },
  { value: "gasGiant", label: "Gas Giant 气态行星带", group: "Light 光" },
  { value: "photosphere", label: "Photosphere 太阳米粒", group: "Light 光" },
  { value: "hammered", label: "Hammered 锤纹", group: "Stone & Material 材质" }, // glsl.ts patternAt (not a TSL texture)
  // Surface 沿表面: drawn in (across, along), so they follow each blade (surface.ts). Keep these last (SURFACE_FIRST).
  { value: "stripes", label: "Stripes 纵条纹", group: "Surface 沿表面" },
  { value: "bands", label: "Bands 横带", group: "Surface 沿表面" },
  { value: "dots", label: "Dots 波点", group: "Surface 沿表面" },
  { value: "triangles", label: "Triangles 三角格", group: "Surface 沿表面" },
  { value: "zigzag", label: "Ikat Zigzag 伊卡特锯齿", group: "Surface 沿表面" },
  { value: "checker", label: "Checker 棋盘", group: "Surface 沿表面" },
];

/** Pattern name → GLSL id (0 = none). */
export const PATTERN_ID: Record<PatternType, number> = Object.fromEntries([
  ["none", 0],
  ...PATTERNS.map((p, i) => [p.value, i + 1]),
]) as Record<PatternType, number>;

/** First surface pattern id: ids from here on are drawn in (across, along) (glsl.ts surfPattern). */
export const SURFACE_FIRST = PATTERN_ID.stripes;
/** Hammered 锤纹 id (glsl.ts patternAt). */
export const HAMMERED_ID = PATTERN_ID.hammered;
export const isSurfacePattern = (t: PatternType) => t !== "none" && PATTERN_ID[t] >= SURFACE_FIRST;
