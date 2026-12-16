// Random ranges 随机范围 (owner, 2026-12-15: "in the Lab I want to set the highest and lowest value of every pattern"). For each
// pattern: whether Random may pick it, and the low – high range of its Size, Amount, Sharpness and each of its own settings
// (scene/tslTextures.ts). The Lab's Random and Styling's Wild (labStore randomLook) roll inside them.
// Kept in this browser (localStorage); under `vite` (dev) also written to src/play/patternRanges.json (vite.config.ts
// /__ranges), the site's own ranges once committed. Missing = the Random's old ranges and the setting's whole span.
import { create } from "zustand";
import RANGES_FILE from "../play/patternRanges.json";
import { PATTERNS } from "../scene/patterns";
import { TSL, tslValues } from "../scene/tslTextures";
import { AIRBRUSH_DEFAULT, AURA_DEFAULT, FROST_DEFAULT, HEAT_DEFAULT, HYDRA_MATERIAL_DEFAULT, PAINT_FILM_DEFAULT, brushLayer, strokeSeed, LAYER_DEFAULT, MAX_LAYERS, type MaterialSpec, type MaterialType, type MixSpec, type PatternLayer, type PatternType } from "../plant/spec";
import { isSurfacePattern } from "../scene/patterns";

export type Span = [number, number];
export interface PatternRange { off?: boolean; size?: Span; amount?: Span; sharp?: Span; params?: Record<string, Span> }
export type Ranges = Record<string, PatternRange>;

const STORAGE = "lab-pattern-ranges";
/** Size: the pattern's repeats (1 – 40). Amount and Sharpness: 0 – 1. Defaults are the Random's ranges before. */
export const COMMON: { key: "size" | "amount" | "sharp"; label: string; min: number; max: number; base: Span }[] = [
  { key: "size", label: "Size 大小", min: 1, max: 40, base: [3, 14] },
  { key: "amount", label: "Amount 强度", min: 0, max: 1, base: [0.5, 1] },
  { key: "sharp", label: "Sharpness 锐利", min: 0, max: 1, base: [0, 0.9] },
];

const FILE = RANGES_FILE as unknown as Ranges; // the committed ranges (JSON reads [lo, hi] as number[])
function load(): Ranges {
  try { return { ...FILE, ...JSON.parse(localStorage.getItem(STORAGE) ?? "{}") }; } catch { return { ...FILE }; }
}
export const useRanges = create<{ ranges: Ranges; set: (type: string, r: PatternRange | undefined) => void }>((set, get) => ({
  ranges: load(),
  set: (type, r) => {
    const ranges = { ...get().ranges };
    if (r) ranges[type] = r; else delete ranges[type];
    set({ ranges });
    try { localStorage.setItem(STORAGE, JSON.stringify(ranges)); } catch { /* full */ }
    if (import.meta.env.DEV) fetch("/__ranges", { method: "POST", body: JSON.stringify(ranges) }).catch(() => {});
  },
}));

const roll = ([lo, hi]: Span) => lo + Math.random() * (hi - lo);
/** Patterns that look the same, joined into one (owner, 2026-12-15: drawn side by side, "if they look the same, merge the
 *  settings that change them, so one texture reaches different effects"). The first of each is the texture; the others are
 *  its variants: Random picks the texture once, then one of its checked variants, so a look-alike is not picked twice as
 *  often and the texture gets the variants' settings too (Perlin's Balance / Contrast, Voronoi's Facet, Zebra's direction …). */
export const FAMILIES: string[][] = [
  ["noise", "perlin", "static"], ["scales", "voronoi", "hammered"], ["cells", "paving"],
  ["dots", "polka", "halftone"], ["stripes", "zebra", "circles"], ["tiger", "processedWood"],
];
/** variant → its texture (the family's first). */
export const LOOK_ALIKE: Record<string, string> = Object.fromEntries(FAMILIES.flatMap((f) => f.slice(1).map((t) => [t, f[0]])));
export const familyOf = (type: string) => FAMILIES.find((f) => f[0] === type) ?? [type];
/** Settings whose lowest and highest look the same (drawn at both ends), or that look like another setting of the same
 *  pattern: marked "no visible effect" in their row; at their default unless given a range there. */
export const NO_EFFECT = new Set(["veins.reticulation", "veins.organelles", "rust.noise", "rust.noiseScale", "smoke.details", "circleDecor.grains", "bricks.jointSpan", "wood.fibersDensity", "cork.straight", "protozoa.amount"]);
export const inRandom = (type: string, r = useRanges.getState().ranges[type]) => !r?.off;
/** The textures Random may pick: one per family (all of them if every one is off). */
export function usable(): string[] {
  const on = PATTERNS.map((p) => p.value as string).filter((v) => !LOOK_ALIKE[v] && inRandom(v));
  return on.length ? on : PATTERNS.map((p) => p.value as string).filter((v) => !LOOK_ALIKE[v]);
}
/** A pattern for Random: a texture, then one of its checked variants (the texture itself counts as one). */
export function pickPattern(): string {
  const xs = usable(), head = xs[Math.floor(Math.random() * xs.length)];
  const vs = familyOf(head).filter((t) => t === head || inRandom(t));
  return vs[Math.floor(Math.random() * vs.length)];
}
/** A texture's Size / Amount / Sharpness range: its own (set in its row), else the default (COMMON). No range is shared
 *  between textures any more (owner, 2026-12-15: "remove the Every pattern global settings"). */
export const commonSpanOf = (type: string, key: "size" | "amount" | "sharp"): Span => useRanges.getState().ranges[type]?.[key] ?? COMMON.find((c) => c.key === key)!.base;
export const rollCommon = (type: string, key: "size" | "amount" | "sharp") => roll(commonSpanOf(type, key));
/** A texture setting's own range, set in its row. */
export const ownSpan = (type: string, key: string): Span | undefined => useRanges.getState().ranges[type]?.params?.[key];

/** The pattern's own settings: inside its own range where one is set, else at their default. */
export function rollParams(type: string): Record<string, number[]> | undefined {
  const def = TSL[type];
  if (!def) return undefined;
  const v = tslValues(type)!, own = useRanges.getState().ranges[type]?.params;
  return { [type]: def.params.map((q, i) => (own?.[q.key] ? roll(own[q.key]) : v.params[i])) };
}

/** Settings every random look has, whatever its pattern (stored under "__general"). Defaults = the Random's ranges before. */
export const GENERAL_KEY = "__general";
export const GENERAL: { key: string; label: string; min: number; max: number; base: Span; hint: string }[] = [
  { key: "gloss", label: "Gloss 光泽", min: 0, max: 1, base: [0.05, 0.95], hint: "Shine of every random look" },
  { key: "metal", label: "Metal 金属", min: 0, max: 1, base: [0.4, 1], hint: "When a look comes out metal (2 in 10)" },
  { key: "iridescence", label: "Iridescence 虹彩", min: 0, max: 1, base: [0.3, 1], hint: "When a look comes out rainbow (3 in 10)" },
  { key: "sheen", label: "Sheen 绒面", min: 0, max: 1, base: [0, 0.6], hint: "Velvet glow on the edges" },
  { key: "repeat", label: "Color repeat 颜色重复", min: 1, max: 4, base: [1.5, 3], hint: "When the colors repeat (3 in 10)" },
  { key: "balance", label: "Layer B share 叠加层占比", min: 0, max: 1, base: [0.3, 0.7], hint: "How much of the part layer B covers" },
  { key: "softness", label: "Layer B edge softness 叠加层边缘柔和", min: 0, max: 1, base: [0, 0.5], hint: "Soft or hard edge of layer B" },
];
/** A general setting inside its range. */
export const rollGeneral = (key: string) =>
  roll(useRanges.getState().ranges[GENERAL_KEY]?.params?.[key] ?? GENERAL.find((g) => g.key === key)!.base);

// ---------------------------------------------------------------------------------------------------------------
// Styles 风格 and Mask 遮罩 (owner, 2026-12-15: "the settings with a lowest / highest should also take the styles' and the
// mask's"). A style can be left out of the Random, and each of its own numbers given a range (stored under "style:<type>");
// missing = the style's own default, as before. The mask's numbers are under "__general" with the rest.
type StyleNum = { key: string; label: string; min: number; max: number; at?: string };
const N = (at: string | undefined, key: string, label: string, min: number, max: number): StyleNum => ({ at, key, label, min, max });
/** A setting with named options (Hydra's source, Frost's second layer, Heat's palette, on / off switches). Rolled only
 *  when "Roll" is on for it (stored as params["key?"]); then among the checked options (unchecked = params["key=value"]). */
export type StyleChoice = { key: string; label: string; at?: string; options: { value: string | boolean; label: string }[] };
const C = (at: string | undefined, key: string, label: string, options: [string | boolean, string][]): StyleChoice => ({ at, key, label, options: options.map(([value, label]) => ({ value, label })) });
const ONOFF: [boolean, string][] = [[false, "Off 关"], [true, "On 开"]];
const LOOK = (extra: StyleNum[] = []) => [N("look", "size", "Size 尺寸 (px)", 2, 24), N("look", "levels", "Levels 色阶", 2, 16), N("look", "outline", "Outline 描边", 0, 1), ...extra];
export const STYLE_LIST: { type: MaterialType; label: string; nums: StyleNum[]; choices?: StyleChoice[] }[] = [
  { type: "natural", label: "Natural 写实", nums: [N(undefined, "translucency", "Translucency 透光", 0, 1), N(undefined, "glow", "Glow 自发光", 0, 1)] },
  { type: "pearl", label: "Pearl 珍珠", nums: [N("pearl", "highlightSize", "Highlight size 高光大小", 0.05, 0.7), N("pearl", "softness", "Softness 柔和", 0, 1), N("pearl", "rim", "Edge 边缘", 0, 1), N("pearl", "lightAngle", "Light from 光的方向", 0, 360)], choices: [C("pearl", "tint", "Tint by part colors 叠加部件色", ONOFF)] },
  { type: "dream", label: "Dream 梦幻", nums: [N("dream", "fringe", "Fringe 彩边", 0, 1), N("dream", "flow", "Flow 流动", 0, 1), N("dream", "edge", "Edge fade 边缘透明", 0, 1), N("dream", "halo", "Halo 光晕", 0, 0.6), N("dream", "haloOpacity", "Halo opacity 光晕浓度", 0, 1)] },
  { type: "glitch", label: "Glitch 故障", nums: [N("glitch", "levels", "Levels 灰阶", 2, 6), N("glitch", "stripes", "Stripes 竖纹", 0, 1), N("glitch", "stripeWidth", "Stripe width 竖纹宽", 2, 12), N("glitch", "block", "Bands 色带", 0, 1), N("glitch", "accents", "Accents 亮色", 0, 1), N("glitch", "grain", "Grain 颗粒", 0, 1)] },
  { type: "hydra", label: "Hydra 故障纹理", nums: [N("hydra", "mix", "Source mix 源混合", 0, 1), N("hydra", "genScale", "Source size 源大小", 1, 40), N("hydra", "warp", "Warp 扭曲", 0, 1), N("hydra", "warpScale", "Warp size 扭曲大小", 1, 20), N("hydra", "flow", "Flow 流动", 0, 2), N("hydra", "repeatX", "Repeat X 横向重复", 1, 8), N("hydra", "repeatY", "Repeat Y 纵向重复", 1, 8), N("hydra", "cols", "Columns 列", 1, 12), N("hydra", "rows", "Rows 行", 1, 24), N("hydra", "blocks", "Shifted blocks 错位块", 0, 1), N("hydra", "shift", "Shift 错位距离", 0, 1), N("hydra", "steps", "Thin bands 细条数", 0, 80), N("hydra", "step", "Band step 细条错位", 0, 0.4), N("hydra", "drag", "Drag 拉伸", 0, 1), N("hydra", "cellsX", "Cells across 横向格数", 1, 240), N("hydra", "cellsY", "Cells down 纵向格数", 1, 400),
    N("hydra", "blocky", "Blocks 马赛克块", 0, 1), N("hydra", "blockPx", "Block size 块大小", 2, 96), N("hydra", "levels", "Levels 色阶", 2, 8), N("hydra", "contrast", "Contrast 对比", 0.3, 4), N("hydra", "offset", "Offset 偏移", -0.5, 0.5), N("hydra", "dither", "Dither 抖动点", 0, 1),
    N("hydra", "stripes", "Stripes 细竖线", 0, 1), N("hydra", "stripeWidth", "Stripe width 线宽", 1, 8), N("hydra", "stripeFrom", "Stripes from level 从第几阶起", 0, 7), N("hydra", "grain", "Grain 颗粒", 0, 1), N("hydra", "fps", "Jumps / sec 每秒跳变", 0, 30)],
    choices: [C("hydra", "source", "Source 来源", [["scene", "Light only 只用光影"], ["noise", "Noise 噪声"], ["osc", "Bands 条纹"], ["voronoi", "Cells 细胞"]]), C("hydra", "invert", "Invert 反相", ONOFF)] },
  { type: "frost", label: "Frost 磨砂", nums: [N("frost", "grain", "Grain 颗粒", 0, 1), N("frost", "grainSize", "Grain size 颗粒大小", 1, 4), N("frost", "edge", "Edge 边缘", 0, 1), N("frost", "soft", "See-through edge 边缘透明", 0, 1), N("frost", "flow", "Flow 流动", 0, 1), N("frost", "patAmount", "Second layer 第二层", 0, 1), N("frost", "patScale", "Layer size 第二层大小", 1, 30), N("frost", "patWidth", "Layer width 第二层宽", 0, 1), N("frost", "patTwist", "Layer twist 第二层倾斜", -1, 1), N("frost", "patFrom", "Layer from 第二层起点", 0, 1), N("frost", "patTo", "Layer to 第二层终点", 0, 1), N("frost", "patFade", "Layer end fade 第二层两端渐隐", 0, 0.5)],
    choices: [C("frost", "pattern", "Second layer 第二层", [["none", "None 无"], ["flecks", "Flecks 碎点"], ["stripes", "Stripes 斜条纹"]])] },
  { type: "heat", label: "Heat 热感", nums: [N("heat", "bands", "Bands 色带", 0.5, 6), N("heat", "shift", "Shift 偏移", 0, 1), N("heat", "warp", "Warp 扭曲", 0, 1), N("heat", "scale", "Warp size 扭曲大小", 0.5, 8), N("heat", "ripple", "Ripple 波纹", 0, 1), N("heat", "rings", "Rings 等温线", 0, 1), N("heat", "core", "Core 核心", 0.3, 1.2), N("heat", "light", "Light 光照", 0, 1), N("heat", "grain", "Grain 颗粒", 0, 0.25), N("heat", "cycle", "Palette cycling 调色循环", 0, 1)],
    choices: [C("heat", "palette", "Palette 调色板", [["solarize", "Solarize"], ["thermal", "Thermal 热像"], ["solar", "Solar 日冕"], ["acid", "Acid 酸性"]])] },
  { type: "aura", label: "Aura 光晕", nums: [N("aura", "glow", "Glow 光晕范围", 0, 1), N("aura", "strength", "Strength 亮度", 0.3, 2), N("aura", "levels", "Levels 色阶", 2, 6), N("aura", "cut", "Patches 色块", 0, 1), N("aura", "dark", "Dark strokes 暗笔触", 0, 1), N("aura", "melt", "Melt 融化", 0, 1), N("aura", "opacity", "Opacity 浓度", 0, 1), N("aura", "flow", "Flow 流动", 0, 1), N("aura", "grain", "Grain 颗粒", 0, 1), N("aura", "scale", "Patch size 色块大小", 0.5, 8), N("aura", "light", "Light 光照", 0, 1)] },
  { type: "halftone", label: "Halftone 网点", nums: LOOK() },
  { type: "dither", label: "Dither 抖动", nums: LOOK() },
  { type: "paint", label: "Paint 颜料", nums: [N("paint", "brushes", "Brushes 笔刷数", 1, 32), N("paint", "speed", "Speed 速度", 0.2, 4), N("paint", "size", "Width 笔宽", 0.03, 0.6), N("paint", "length", "Length 笔长", 0.1, 3), N("paint", "thickness", "Thickness 厚度 (µm)", 5, 120), N("paint", "curve", "Curve 弯曲", 0, 1), N("paint", "bristles", "Bristles 笔毛", 0, 1), N("paint", "time", "Painting time 作画时长 (s)", 1, 60),
    N("paint", "valueJitter", "Light / dark 明暗变化", 0, 1), N("paint", "hueJitter", "Warm / cool 冷暖变化", 0, 0.5), N("paint", "dry", "Drying 干燥速度", 0.5, 30), N("paint", "runs", "Runs 流挂", 0, 4), N("paint", "amount", "Paint shown 颜料显示", 0, 1), N("paint", "relief", "Relief 厚涂起伏", 0, 3), N("paint", "wetGloss", "Wet roughness 湿时粗糙", 0, 1), N("paint", "dryRough", "Dry roughness 干后粗糙", 0, 1)],
    choices: [C("paint", "colourMode", "Colors 颜色来源", [["tone", "Tone 本色深浅"], ["palette", "Palette 调色板 (the random colors)"]]), C("paint", "runDir", "Runs toward 流向", [["tip", "Tip 尖端"], ["base", "Base 根部"]])] },
  { type: "ink", label: "Ink 水墨", nums: LOOK() },
  { type: "toon", label: "Toon 平涂", nums: LOOK() },
  { type: "pixel", label: "Pixel 像素", nums: LOOK() },
  { type: "ps1", label: "Retro 3D 复古3D", nums: LOOK() },
  { type: "airbrush", label: "Airbrush 喷枪", nums: LOOK([N("look", "gap", "Line gap 线距", 0, 1), N("look", "glow", "Edge light 边缘光", 0, 1), N("look", "metal", "Chrome 铬", 0, 1)]) },
];
const SUB_DEFAULT: Record<string, object> = { aura: AURA_DEFAULT, heat: HEAT_DEFAULT, frost: FROST_DEFAULT, hydra: HYDRA_MATERIAL_DEFAULT, look: AIRBRUSH_DEFAULT, paint: PAINT_FILM_DEFAULT };
export const styleKey = (type: string) => `style:${type}`;
/** A style's number inside its range, or undefined when none is set. */
export const styleSpan = (type: string, key: string): Span | undefined => useRanges.getState().ranges[styleKey(type)]?.params?.[key];
/** A material with these values written in (a sub-spec like Aura's starts from its default when missing). */
const INT_KEYS = ["brushes", "levels", "cols", "rows", "stripeWidth", "repeatX", "repeatY", "steps", "cellsX", "cellsY", "blockPx", "stripeFrom", "fps"];
export function withStyleValues(m: MaterialSpec, at: Record<string, number | string | boolean>): MaterialSpec {
  const s = STYLE_LIST.find((x) => x.type === m.type);
  let out = m as unknown as Record<string, unknown>;
  for (const n of [...(s?.nums ?? []), ...(s?.choices ?? [])]) {
    if (!(n.key in at)) continue;
    const x = at[n.key], v = typeof x === "number" && "min" in n && n.max - n.min >= 2 && Number.isInteger(n.min) && INT_KEYS.includes(n.key) ? Math.round(x) : x;
    if (!n.at) out = { ...out, [n.key]: v };
    else out = { ...out, [n.at]: { ...(SUB_DEFAULT[n.at] ?? {}), ...((out[n.at] as object) ?? {}), [n.key]: v } };
  }
  return out as unknown as MaterialSpec;
}
/** Whether Random rolls this choice of the style, and whether an option is in it. */
export const choiceRolls = (type: string, key: string) => !!useRanges.getState().ranges[styleKey(type)]?.params?.[`${key}?`];
export const choiceOn = (type: string, key: string, value: string | boolean) => !useRanges.getState().ranges[styleKey(type)]?.params?.[`${key}=${value}`];
/** The material's own numbers rolled inside the ranges set for its style (the others untouched). */
export function rollStyle(m: MaterialSpec): MaterialSpec {
  const s = STYLE_LIST.find((x) => x.type === m.type);
  const at: Record<string, number | string | boolean> = {};
  for (const n of s?.nums ?? []) { const sp = styleSpan(m.type, n.key); if (sp) at[n.key] = roll(sp); }
  for (const c of s?.choices ?? []) {
    if (!choiceRolls(m.type, c.key)) continue;
    const on = c.options.filter((o) => choiceOn(m.type, c.key, o.value)), xs = on.length ? on : c.options;
    at[c.key] = xs[Math.floor(Math.random() * xs.length)].value;
  }
  return Object.keys(at).length ? withStyleValues(m, at) : m;
}

/** Layer B's mask: numbers the Random rolls (under "__general"; defaults = the Random's ranges before). */
export const MASK_NUMS: { key: string; label: string; min: number; max: number; base: Span; hint: string }[] = [
  { key: "maskOn", label: "Layer B chance 出现叠加层的概率", min: 0, max: 1, base: [0.6, 0.6], hint: "How often a random look gets a layer B" },
  { key: "maskSize", label: "Mask size 遮罩大小", min: 1, max: 40, base: [2, 14], hint: "How many times the mask pattern repeats" },
  { key: "maskSharp", label: "Mask sharpness 遮罩锐利", min: 0, max: 1, base: [0, 0.9], hint: "Soft or hard mask texture" },
  { key: "maskBleed", label: "Mask smear 遮罩晕染", min: 0, max: 1, base: [0, 0], hint: "Ikat-smeared mask edges" },
  { key: "maskFlow", label: "Mask drift 遮罩流动", min: 0, max: 1, base: [0, 0], hint: "The mask drifts through the part" },
  { key: "invert", label: "Invert chance 反转概率", min: 0, max: 1, base: [0.5, 0.5], hint: "How often A and B swap places" },
  { key: "lineMask", label: "Along / Up chance 渐变遮罩概率", min: 0, max: 1, base: [0.05, 0.05], hint: "How often the mask is a plain gradient along or up the part instead of a pattern" },
];
export const BLEND_LIST = [{ value: "cut", label: "Cut 切割" }, { value: "mix", label: "Mix 混合" }, { value: "add", label: "Add 叠加" }, { value: "multiply", label: "Multiply 正片叠底" }] as const;
export const rollMask = (key: string) => roll(useRanges.getState().ranges[GENERAL_KEY]?.params?.[key] ?? MASK_NUMS.find((g) => g.key === key)!.base);
/** The blends Random may pick (all if none is checked). */
export function pickBlend(): MixSpec["blend"] {
  const off = useRanges.getState().ranges.__blends?.params ?? {}, on = BLEND_LIST.filter((b) => !off[b.value]);
  const xs = on.length ? on : BLEND_LIST;
  return xs[Math.floor(Math.random() * xs.length)].value;
}

// Style colors (owner, 2026-12-15: "the colors should be randomized too"): styles with colors of their own (Glitch's greys
// and accents, Hydra's palette, Pearl's four, the drawn looks' paper and ink, Frost, Aura, Heat's palette) used to keep
// their defaults through every Random, so Glitch was always grey and green and Hydra always mint and violet. They now
// take the look's random palette, dark → light where the style maps light to color.
const lum = (hex: string) => { const n = parseInt(hex.slice(1), 16); return 0.2126 * (n >> 16) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255); };
const byLight = (xs: string[]) => [...xs].sort((a, b) => lum(a) - lum(b));
/** The material's own colors from these random colors (`ramp`, 2+, and `extra`, fresh ones for accents). */
export function recolorStyle(m: MaterialSpec, ramp: string[], extra: string[]): MaterialSpec {
  const r = byLight([...ramp, ...extra]), at = (t: number) => r[Math.round(t * (r.length - 1))];
  switch (m.type) {
    case "glitch": return { ...m, glitch: { ...m.glitch, dark: at(0), mid: at(0.5), light: at(1), accent: extra[0] ?? at(0.75), accent2: extra[1] ?? at(0.25) } };
    case "hydra": return { ...m, hydra: { ...(m.hydra ?? HYDRA_MATERIAL_DEFAULT), palette: byLight(ramp).slice(0, 6) } };
    case "pearl": return { ...m, pearl: { ...m.pearl, shadow: at(0), body: at(0.4), glow: at(0.7), highlight: at(1) } };
    case "frost": return { ...m, frost: { ...(m.frost ?? FROST_DEFAULT), edgeColor: at(1), patColor: extra[0] ?? at(0) } };
    case "aura": { const a = m.aura ?? AURA_DEFAULT; return { ...m, aura: { ...a, palette: [at(0), at(0.33), at(0.66), at(1)], glowRamp: [extra[0] ?? at(0.5), at(0.7), at(1)] } }; }
    case "heat": { const h = m.heat ?? HEAT_DEFAULT, ps = ["solarize", "thermal", "solar", "acid"] as const; return { ...m, heat: { ...h, palette: ps[Math.floor(Math.random() * ps.length)], coreColor: at(1) } }; }
    case "paint": return { ...m, paint: { ...PAINT_FILM_DEFAULT, ...m.paint, palette: [...ramp, ...extra].slice(0, 6) } };
    case "halftone": case "dither": case "ink": case "toon": case "pixel": case "ps1": case "airbrush":
      return { ...m, look: { ...m.look, paper: at(1), ink: at(0), ...(m.type === "airbrush" ? { lines: [extra[0] ?? at(0.8), at(0.6), at(0.3)] } : {}) } };
    default: return m;
  }
}

// ---------------------------------------------------------------------------------------------------------------
// Build 构成 (owner, 2026-12-15: "I don't want the style and the pattern apart: the texture Random should make the style").
// The Random no longer draws a Style and then a Pattern. It draws a BASE and textures on it, and that is the look:
//   base       Natural or Pearl (how it is lit), with 1 – 4 Pattern Layers (scene/patternLayers.ts), each a texture
//              from the Pattern groups inside its own ranges, with a color, blend, opacity (its Amount) and map;
//   or         one of the six own-algorithm textures (Dream, Frost, Heat, Aura, Glitch, Hydra), whole and exact, its
//              numbers rolled in their ranges — as the base, or as layer B over a mask (the masked layer);
//   and maybe  a drawn look (Toon, Halftone…) on a Natural base, as an Effect.
// Which bases, algorithms and looks may come = their checks under "Bases / Algorithm textures / Looks" (style:<type>).
export const BASES: MaterialType[] = ["natural", "pearl"];
export const ALGORITHMS: MaterialType[] = ["dream", "frost", "heat", "aura", "glitch", "hydra"];
export const LOOK_TYPES: MaterialType[] = ["halftone", "dither", "paint", "ink", "toon", "pixel", "ps1", "airbrush"];
export const BUILD_NUMS: { key: string; label: string; min: number; max: number; base: Span; hint: string }[] = [
  { key: "layerCount", label: "Texture layers 纹路层数", min: 1, max: MAX_LAYERS, base: [1, 3], hint: "How many textures are laid on a Natural / Pearl base" },
  { key: "algoLayers", label: "Texture layers on an algorithm 算法上的纹路层数", min: 0, max: MAX_LAYERS, base: [0, 2], hint: "How many textures are laid over an algorithm texture base (0 = the algorithm alone)" },
  { key: "algoChance", label: "Algorithm texture chance 算法纹理概率", min: 0, max: 1, base: [0.3, 0.3], hint: "How often the base is one of the six algorithm textures instead of layered textures" },
  { key: "lookChance", label: "Drawn look chance 画风概率", min: 0, max: 1, base: [0.25, 0.25], hint: "How often a Natural base is drawn with a look (Toon, Halftone…)" },
  { key: "paintLayerChance", label: "Brush strokes chance 笔触层概率", min: 0, max: 1, base: [1, 1], hint: "How often Natural or a drawn look gets brush strokes on top: the strokes only, no paint colour, new strokes each time (brushes from the Paint ranges under Drawn looks)" },
  { key: "bwChance", label: "Black & white chance 黑白图案概率", min: 0, max: 1, base: [0.2, 0.2], hint: "How often a random look is a pure black-and-white pattern at full contrast (owner, 2026-12-16)" },
  { key: "surfaceMap", label: "Along-surface chance 沿表面贴法概率", min: 0, max: 1, base: [0.3, 0.3], hint: "How often a texture layer follows the blade (Map: surface) instead of running through it" },
];
export const rollBuild = (key: string) => roll(useRanges.getState().ranges[GENERAL_KEY]?.params?.[key] ?? BUILD_NUMS.find((g) => g.key === key)!.base);
const allowed = (types: MaterialType[]) => { const r = useRanges.getState().ranges, on = types.filter((t) => !r[styleKey(t)]?.off); return on; };
const pickOf = <T,>(xs: readonly T[]) => xs[Math.floor(Math.random() * xs.length)];
/** A random texture layer. Always Normal blend (owner, 2026-12-16: Blend hidden in the Lab, "只用 Normal"). */
export function randomTextureLayer(colors: string[]): PatternLayer {
  const type = pickPattern() as PatternType;
  const surface = !isSurfacePattern(type) && Math.random() < rollBuild("surfaceMap");
  const params = rollParams(type);
  return { ...LAYER_DEFAULT, type, scale: rollCommon(type, "size"), opacity: rollCommon(type, "amount"), sharp: rollCommon(type, "sharp"), color: pickOf(colors), blend: "normal", map: surface ? "surface" : "solid", ...(params ? { params } : {}) };
}
/** Random brush strokes (owner, 2026-12-16: "keep the strokes, drop the colour, random"): strokes only, one of the
 *  STROKE_SEEDS stroke sets. The brushes stay the default ones, so every part and plant with the same set shares one
 *  small film (editing stays light; scene/paintFilm.ts). */
function paintLayer(): PatternLayer {
  return brushLayer({ seed: strokeSeed() });
}
/** Pure black and white 纯黑白: the colors a black-and-white look uses, and its texture layers in them. */
export const BW = ["#000000", "#ffffff"];
function bwLayer(l: PatternLayer): PatternLayer {
  const def = TSL[l.type], n = def?.colors.length ?? 0;
  return { ...l, color: pickOf(BW), sharp: 1, ...(def ? { colors: { [l.type]: def.colors.map((_, i) => (i === n - 1 && n > 1 ? BW[1] : BW[i % 2])) } } : {}) };
}
/** A material built by the texture Random (the look comes out of it): see Build above. `ramp` = the part's new colors.
 *  `bw`: a pure black-and-white pattern at full contrast (Natural or a drawn look, never an algorithm texture). */
export function buildMaterial(m: MaterialSpec, ramp: string[], extra: string[], bw = false): MaterialSpec {
  if (bw) {
    const out = build(m, BW, BW, true);
    return { ...out, layers: out.layers?.map(bwLayer), saturation: 0, contrast: 2 };
  }
  return build(m, ramp, extra);
}
function build(m: MaterialSpec, ramp: string[], extra: string[], noAlgo = false): MaterialSpec {
  const clean: MaterialSpec = { ...m, pattern: { ...m.pattern, type: "none" }, field: undefined, layers: undefined };
  const algos = allowed(ALGORITHMS), bases = allowed(BASES);
  const count = (key: string, least: number) => { // whole numbers, each as likely
    const [lo, hi] = (useRanges.getState().ranges[GENERAL_KEY]?.params?.[key] ?? BUILD_NUMS.find((g) => g.key === key)!.base).map(Math.round);
    return Math.max(least, Math.min(MAX_LAYERS, Math.floor(lo + Math.random() * (hi - lo + 1))));
  };
  const colors = [...ramp, ...extra];
  if (!noAlgo && algos.length && (!bases.length || Math.random() < rollBuild("algoChance"))) {
    const n = count("algoLayers", 0), layers = Array.from({ length: n }, () => randomTextureLayer(colors));
    return { ...recolorStyle(rollStyle({ ...clean, type: pickOf(algos) }), ramp, extra), ...(n ? { layers } : {}) };
  }
  const base = pickOf(bases.length ? bases : BASES), looks = allowed(LOOK_TYPES);
  const type = base === "natural" && looks.length && Math.random() < rollBuild("lookChance") ? pickOf(looks) : base;
  const n = count("layerCount", 1);
  const layers = Array.from({ length: n }, () => randomTextureLayer(colors));
  // a Paint layer on top (Natural and the drawn looks: the paint needs their lit material; not over the Paint look)
  if (type !== "pearl" && type !== "paint" && Math.random() < rollBuild("paintLayerChance")) layers.splice(Math.min(n, MAX_LAYERS - 1), 1, paintLayer());
  return { ...recolorStyle(rollStyle({ ...clean, type }), ramp, extra), layers };
}
