// Lab state (材质实验室, zustand): one experiment = base layer A (Color + Material) + a Mix (material B with its
// own Color, a mask and a blend). The same MixSpec a flower part stores, so an experiment can be sent to any part
// and read back. Saved experiments ("recipes") live in localStorage on this browser.
import PUSHED_RECIPES from "../play/recipes.json";
import { buildMaterial, BW, pickBlend, pickPattern, recolorStyle, rollBuild, rollGeneral, rollMask, rollParams } from "./patternRanges";
import { create } from "zustand";
import { AURA_DEFAULT, type AuraSpec, DEFAULT_SPEC, FROST_DEFAULT, TEX_INPUT_DEFAULT, HEAT_DEFAULT, GLITCH_FX_DEFAULT, MONO_DEFAULT, PART_NAMES, RAMP_PRESETS, type AnimationSpec, type FrostSpec, type GlitchFxSpec, type HeatSpec, type MonoSpec, type ColorSpec, type MaskBy, type MaterialSpec, type MaterialType, type MixSpec, type PartName } from "../plant/spec";
import { usePlant } from "../state/store";
import { captureLab } from "./capture";
import { randomRamp } from "../plant/randomRamp";

export interface LabLayer {
  color: ColorSpec;
  material: MaterialSpec;
}

export interface Recipe {
  name: string;
  a: LabLayer;
  mix: MixSpec;
  /** Small JPEG of the tray when it was saved (capture.ts). Older recipes have none: a color swatch shows instead. */
  thumb?: string;
  /** Motion 动画 of the experiment (older recipes have none = keep the current one). */
  animation?: AnimationSpec;
  /** Tray background the starter is meant for (missing = the default dark tray). */
  background?: string;
}

const STORAGE = "flower-lab-recipes";
const loadRecipes = (): Recipe[] => {
  try {
    return JSON.parse(localStorage.getItem(STORAGE) ?? "[]");
  } catch {
    return [];
  }
};
const saveRecipes = (r: Recipe[]) => {
  try {
    localStorage.setItem(STORAGE, JSON.stringify(r));
  } catch {
    // full (big images) or blocked: keep them for this visit only
  }
  // Dev only (owner, 2026-12-09): every save / delete also writes the recipes to src/play/recipes.json
  // (vite.config.ts /__recipes), which the player's Styling shows. Commit the file to put them live.
  if (import.meta.env.DEV) fetch("/__recipes", { method: "POST", body: JSON.stringify(r) }).catch(() => {});
};

/** Starting experiment: natural petals split by cells into pearl. */
function start(): { a: LabLayer; mix: MixSpec } {
  const p = DEFAULT_SPEC.parts.petals;
  // layer B starts off (owner, 2026-12-15: its default Pearl-through-Cells looked like cracks on every new experiment)
  return { a: { color: p.color, material: p.material }, mix: { ...p.mix, on: false } };
}

/** What a part had before the last Send, so Send can be undone. */
export interface LastSent {
  /** What was done, for the footer note: one part's name, "all parts", or "random textures". */
  what: string;
  /** Each changed part's Color, Material, Mix and Animation from before, so one Undo puts all of them back. */
  prev: Partial<Record<PartName, { color: ColorSpec; material: MaterialSpec; mix: MixSpec; animation: AnimationSpec }>>;
}

const BACKGROUND = "#1d1f24";

/** Make a starter from the starting experiment: A and B get a new style / colors, B a new mask and blend. */
function starter(
  name: string,
  a: { type: MaterialType; color?: Partial<ColorSpec> },
  b: { type: MaterialType; color?: Partial<ColorSpec> },
  mix: Partial<MixSpec>,
): Recipe {
  const s = start();
  return {
    name,
    a: { color: { ...s.a.color, ...a.color }, material: { ...s.a.material, type: a.type } },
    mix: { ...s.mix, ...mix, on: true, color: { ...s.mix.color, ...b.color }, material: { ...s.mix.material, type: b.type } },
  };
}

/** A one-material starter (B off): Natural with a solid color and some Material fields set (Metal & Glass ones). */
function solo(name: string, colors: string[], material: Partial<MaterialSpec>, pattern?: Partial<MaterialSpec["pattern"]>): Recipe {
  const s = start();
  const m = s.a.material;
  return {
    name,
    a: { color: { ...s.a.color, by: "along", ramp: colors, repeat: 1 }, material: { ...m, type: "natural", ...material, pattern: { ...m.pattern, ...pattern } } },
    mix: { ...s.mix, on: false },
  };
}

/** A Frosted Dream starter: Color along the part with these colors, B off, white tray. */
function frost(name: string, colors: string[], f: Partial<FrostSpec>): Recipe {
  const s = start();
  return {
    name,
    a: { color: { ...s.a.color, by: "along", ramp: colors, repeat: 1 }, material: { ...s.a.material, type: "frost", frost: { ...FROST_DEFAULT, ...f } } },
    mix: { ...s.mix, on: false },
    background: "#ffffff",
  };
}

/** A Heat starter: B off, black tray. */
function heat(name: string, h: Partial<HeatSpec>): Recipe {
  const s = start();
  return { name, a: { color: s.a.color, material: { ...s.a.material, type: "heat", heat: { ...HEAT_DEFAULT, ...h } } }, mix: { ...s.mix, on: false }, background: "#000000" };
}

/**
 * Built-in starters 起步配方 (Recipes section, before the saved ones). They set the material only and turn the
 * View back to plain (no Mono, default background). B&W print is separate: it also changes the View (monoPrint).
 */
export const STARTERS: Recipe[] = [
  { name: "Pearl Cells 默认", a: start().a, mix: { ...start().mix, on: true } }, // the old start: B (Pearl) through Cells
  starter("Pearl Spots 珍珠斑点", { type: "natural", color: { by: "along", ramp: ["#f6d6e4", "#e98bb0"], repeat: 1 } }, { type: "pearl" }, { mask: "spots", blend: "cut", scale: 8, balance: 0.45, softness: 0, invert: false }),
  starter("Hazy Clouds 梦境云", { type: "dream", color: { by: "facing", ramp: RAMP_PRESETS["Dream 梦境"], repeat: 1 } }, { type: "natural", color: { by: "up", ramp: ["#ffffff", "#f0b3bd"], repeat: 1 } }, { mask: "clouds", blend: "add", scale: 4, balance: 0.5, softness: 0.4, invert: false }),
  starter("Glitch Cells 故障细胞", { type: "natural" }, { type: "glitch" }, { mask: "cells", blend: "mix", scale: 6, balance: 0.5, softness: 0.2, invert: false }),
  { ...starter("Mint Video Synth 故障纹理", { type: "hydra" }, { type: "natural" }, {}), mix: { ...start().mix, on: false } },
  // After the owner's Blender examples (docs/BLENDER_SHADERS_RESEARCH.md): Glossy, Voronoi → Power → Bump → Glossy,
  // Glass Dispersion, Noise → Bump → Glass.
  // Input 输入 (texInput.ts): a mask texture the style draws with.
  solo("In · Thermal Clouds 热度云", ["#ffffff", "#ffffff"], { type: "heat", input: { ...TEX_INPUT_DEFAULT, tex: "noise", scale: 2.5, use: "tone", amount: 0.85 } }),
  solo("In · Halftone Clouds 网点噪声", ["#ffe0ec", "#c8d4ff"], { type: "halftone", input: { ...TEX_INPUT_DEFAULT, tex: "noise", scale: 3, use: "tone", amount: 1 } }),
  solo("In · Zebra 斑马色", ["#ffd36e", "#5468e0"], { input: { ...TEX_INPUT_DEFAULT, tex: "zebra", use: "color", amount: 1 } }),
  solo("In · Contour Lines 等高线", ["#f6d6e4", "#e98bb0"], { input: { ...TEX_INPUT_DEFAULT, tex: "noise", scale: 1.2, use: "lines", lines: 20, amount: 1 } }),
  solo("In · Cartoon Spots 卡通斑点", ["#ffd36e", "#e0546e"], { type: "toon", input: { ...TEX_INPUT_DEFAULT, tex: "spots", scale: 5, use: "color", amount: 1 } }),
  solo("In · Glowing Cells 发光细胞", ["#3a2a7a", "#4ff0d0"], { input: { ...TEX_INPUT_DEFAULT, tex: "cells", scale: 5, use: "glow", amount: 0.9 } }),
  solo("Glossy 光滑球", ["#9a9a9a", "#b4b4b4"], { gloss: 0.08, wear: 0, translucency: 0 }),
  solo("Hammered Metal 锤纹金属", ["#d9d9d9", "#f0f0f0"], { gloss: 0.4, metal: 1, translucency: 0 }, { type: "hammered", scale: 5, amount: 0, bump: 1 }),
  solo("Glass 玻璃", ["#ffffff", "#f4f8ff"], { gloss: 0.1, glass: 1, ior: 1.45, dispersion: 0.4, translucency: 0 }),
  solo("Wavy Glass 波纹玻璃", ["#ffffff", "#f4f8ff"], { gloss: 0, glass: 1, ior: 1.45, translucency: 0 }, { type: "noise", scale: 3, amount: 0, bump: 0.35 }),
  // Frosted Dream 磨砂梦幻, after the owner's four grainy tubes; meant for a white tray.
  frost("Frosted Pink Teal 粉青磨砂", ["#f3a6c8", "#f4ecec", "#c9d3d0", "#163c44"], {}),
  frost("Frosted Blue Flecks 碎点蓝", ["#f4f2f6", "#d9dcf2", "#4b4fd8", "#1a1a3a"], { pattern: "flecks", patColor: "#b04a7a", patScale: 10, patWidth: 0.35, patFrom: 0.15, patTo: 1, patFade: 0.1 }),
  frost("Frosted Sunset 日落橙", ["#2a1410", "#e8632a", "#f08a6a", "#e4f6f0"], { edge: 0.7 }),
  frost("Frosted Stripes 条纹磨砂", ["#10282e", "#1a3a40", "#e83a8a", "#f2a03a"], { pattern: "stripes", patColor: "#8a8f98", patScale: 9, patWidth: 0.35, patTwist: 0.6, patFrom: 0.45, patTo: 1, patFade: 0.12 }),
  // Heat 热感, after the owner's Heatfield tool (Photo heat look); meant for a black tray.
  heat("Solarized Heat 热感曝光", { bands: 2.2 }),
  heat("Thermal Camera 热像仪", { palette: "thermal", bands: 2.6, light: 0.6, warp: 0.25, rings: 0.3 }),
  // Airbrush 喷枪, after the owner's airbrush poster (chrome: grey, and red bands).
  { ...solo("Grey Chrome 喷枪灰", ["#d8d8d8", "#8a8a8a"], { type: "airbrush" }), background: "#000000" },
  { ...solo("Red Band Chrome 喷枪红框", ["#d9d9d6", "#c8231c", "#e8e8e4", "#c8231c", "#d9d9d6"], { type: "airbrush" }), background: "#000000" },
  starter("Woodcut Stripes 木刻条纹", { type: "toon", color: { by: "along", ramp: ["#e98bb0", "#5468e0"], repeat: 1 } }, { type: "ink" }, { mask: "stripes", blend: "cut", scale: 6, balance: 0.5, softness: 0, invert: false }),
];

/** No motion: the tray starts still (pick a Motion in the panel). */
const STILL_ANIM: AnimationSpec = { ...DEFAULT_SPEC.parts.petals.animation, type: "none" };

interface LabState {
  a: LabLayer;
  /** Motion 动画 of both layers, like a flower part's Animation; sent to the part with the rest. */
  animation: AnimationSpec;
  setAnimation: (patch: Partial<AnimationSpec>) => void;
  lastSent: LastSent | null;
  mix: MixSpec;
  recipes: Recipe[];
  spin: boolean;
  background: string;
  env: number; // Environment 环境光 of the tray: 0 – 2 × the room light (1 = default, as in the Garden)
  effect: "none" | "mono" | "glitch" | "aura"; // screen effect on the tray (Mono 黑白照片 / Glitch 故障画面 / Aura 光晕, scene/Effects.tsx)
  mono: MonoSpec;
  aura: AuraSpec;
  glitchFx: GlitchFxSpec;
  setA: <K extends keyof LabLayer>(key: K, patch: Partial<LabLayer[K]>) => void;
  setB: <K extends keyof LabLayer>(key: K, patch: Partial<LabLayer[K]>) => void;
  setMix: (patch: Partial<MixSpec>) => void;
  set: (patch: Partial<Pick<LabState, "spin" | "background" | "env" | "effect" | "mono" | "glitchFx" | "aura">>) => void;
  /** One-click black-and-white print: dark base with a crisp white surface pattern, black tray, Mono effect. */
  monoPrint: () => void;
  swap: () => void;
  randomize: (what: "all" | "mask" | "styles" | "colors") => void;
  save: (name: string) => void;
  load: (i: number) => void;
  /** Start from a built-in starter (STARTERS[i]); also sets the View back to plain. */
  applyStarter: (i: number) => void;
  remove: (i: number) => void;
  /** Copy the experiment onto a flower part (its Color, Material, Mix and Animation). */
  sendTo: (part: PartName) => void;
  /** Send the experiment to every part of the flower at once (one Undo). */
  sendToAll: () => void;
  /** Every part of the flower gets its own random texture: style, colors, pattern, layer B and mask (one Undo). */
  randomizeParts: () => void;
  /** Every part of the flower (and its Mix layer) gets a new random color palette; nothing else changes. */
  randomizePartColors: () => void;
  /** Put back what the part had before the last Send. */
  undoSend: () => void;
  /** Start from what a flower part has now. */
  loadFrom: (part: PartName) => void;
  reset: () => void;
}

const COLOR_BYS: ColorSpec["by"][] = ["part", "along", "up", "facing", "noise"];
const pick = <T,>(xs: readonly T[]) => xs[Math.floor(Math.random() * xs.length)];

/** `bw`: pure black and white at full contrast (Black & white chance, rolled once for A and B together). */
function randomLayer(l: LabLayer, bw = false): LabLayer {
  const ramps = Object.values(RAMP_PRESETS);
  const ramp = bw ? (Math.random() < 0.5 ? BW : [...BW].reverse()) : pick(ramps);
  const material = buildMaterial(l.material, ramp, bw ? BW : randomRamp(2), bw); // base + textures, or an algorithm texture (patternRanges.ts Build)
  return {
    color: { ...l.color, by: pick(bw ? COLOR_BYS.filter((x) => x !== "part") : COLOR_BYS), ramp, repeat: Math.random() < 0.3 ? rollGeneral("repeat") : 1 },
    material: bw ? { ...material, iridescence: 0 } : material,
  };
}

/** The listed parts' Color, Material, Mix and Animation right now (for Undo). */
function snapshot(parts: readonly PartName[]): LastSent["prev"] {
  const all = usePlant.getState().spec.parts;
  const prev: LastSent["prev"] = {};
  for (const part of parts) {
    const p = all[part];
    prev[part] = { color: p.color, material: p.material, mix: p.mix, animation: p.animation };
  }
  return prev;
}

/** Copy the experiment (A, layer B as it is — off stays off — and Motion) onto these parts; one Undo for all. */
function sendParts(what: string, parts: readonly PartName[], lab: () => LabState) {
  const { a, mix, animation } = lab();
  const prev = snapshot(parts);
  const setPart = usePlant.getState().setPart;
  for (const part of parts) {
    setPart(part, "color", a.color);
    setPart(part, "material", a.material);
    setPart(part, "mix", mix);
    setPart(part, "animation", animation);
  }
  useLab.setState({ lastSent: { what, prev } });
}

/** A random mask for layer B. */
function randomMask(): Partial<MixSpec> {
  // a pattern mask inside its Random ranges (patternRanges.ts); Along / Up as before
  const mask = Math.random() < rollMask("lineMask") ? pick(["along", "up"] as MaskBy[]) : (pickPattern() as MaskBy);
  return { mask, scale: rollMask("maskSize"), maskParams: rollParams(mask), maskSharp: rollMask("maskSharp"), maskBleed: rollMask("maskBleed"), flow: rollMask("maskFlow"), balance: rollGeneral("balance"), softness: rollGeneral("softness"), blend: pickBlend(), invert: Math.random() < rollMask("invert") };
}

/** A texture made up on the spot (Construct's Styling Randomizer; owner, 2026-12-13: "really random, like the Texture Lab,
 *  not one of the presets"): the Lab's Random for a style, pattern, layer B and mask, with fresh palettes and a fresh
 *  surface. It starts from the part's untouched default, so nothing of the look before is left in it. */
export function randomLook(part: PartName): LabLayer & { mix: MixSpec } {
  const base = DEFAULT_SPEC.parts[part];
  // Black & white 黑白 (owner, 2026-12-16): the whole look (A and B) a pure black-and-white pattern at full contrast
  const bw = Math.random() < rollBuild("bwChance");
  const layer = (l: LabLayer): LabLayer => {
    const ramp = bw ? (Math.random() < 0.5 ? BW : [...BW].reverse()) : randomRamp(2 + Math.floor(Math.random() * 3)), by = pick(COLOR_BYS.filter((x) => x !== "part"));
    const shiny = Math.random();
    return {
      color: { ...l.color, by, ramp, repeat: Math.random() < 0.3 ? rollGeneral("repeat") : 1 },
      material: { ...buildMaterial(l.material, ramp, bw ? BW : randomRamp(2), bw), gloss: rollGeneral("gloss"), metal: shiny < 0.2 ? rollGeneral("metal") : 0, iridescence: !bw && shiny > 0.7 ? rollGeneral("iridescence") : 0, sheen: rollGeneral("sheen") },
    };
  };
  const b = layer({ color: base.mix.color, material: base.mix.material });
  return { ...layer({ color: base.color, material: base.material }), mix: { ...base.mix, ...randomMask(), on: Math.random() < rollMask("maskOn"), color: b.color, material: b.material } };
}

const firstRecipes = loadRecipes();
// Recipes saved before the auto-push existed: send them once if the file is still empty.
if (import.meta.env.DEV && firstRecipes.length && (PUSHED_RECIPES as unknown[]).length === 0) saveRecipes(firstRecipes);

export const useLab = create<LabState>((set, get) => ({
  ...start(),
  recipes: firstRecipes,
  lastSent: null,
  animation: STILL_ANIM,
  setAnimation: (patch) => set((s) => ({ animation: { ...s.animation, ...patch } })),
  spin: true,
  background: BACKGROUND,
  env: 1,
  effect: "none",
  mono: MONO_DEFAULT,
  glitchFx: GLITCH_FX_DEFAULT,
  aura: AURA_DEFAULT,
  monoPrint: () =>
    set((s) => ({
      a: {
        color: { ...s.a.color, by: "along", ramp: ["#262626", "#3a3a3a"], repeat: 1 },
        material: {
          ...s.a.material,
          type: "natural",
          pattern: { ...s.a.material.pattern, type: "stripes", scale: 6, color: "#ffffff", amount: 1, sharp: 0.85, bleed: 0, map: "surface", holes: 0, fade: 0, depth: 0, glow: 0.15 },
        },
      },
      mix: { ...s.mix, on: false },
      background: "#000000",
      effect: "mono",
    })),
  setA: (key, patch) => set((s) => ({ a: { ...s.a, [key]: { ...s.a[key], ...patch } } })),
  setB: (key, patch) => set((s) => ({ mix: { ...s.mix, [key]: { ...s.mix[key], ...patch } } })),
  setMix: (patch) => set((s) => ({ mix: { ...s.mix, ...patch } })),
  set: (patch) => set(patch),
  swap: () => set((s) => ({ a: { color: s.mix.color, material: s.mix.material }, mix: { ...s.mix, color: s.a.color, material: s.a.material } })),
  randomize: (what) =>
    set((s) => {
      const mask = randomMask();
      if (what === "mask") return { mix: { ...s.mix, ...mask } };
      if (what === "colors") {
        // new palettes for A and B, nothing else; a layer on its own colors ("part") switches to Along so they show
        const recolor = (c: ColorSpec): ColorSpec => ({ ...c, by: c.by === "part" ? "along" : c.by, ramp: randomRamp(Math.max(2, c.ramp.length)) });
        // the styles' own colors too (Glitch, Hydra, Pearl …), from the new palettes
        const ca = recolor(s.a.color), cb = recolor(s.mix.color);
        return { a: { color: ca, material: recolorStyle(s.a.material, ca.ramp, randomRamp(2)) }, mix: { ...s.mix, color: cb, material: recolorStyle(s.mix.material, cb.ramp, randomRamp(2)) } };
      }
      const bw = Math.random() < rollBuild("bwChance");
      const a = randomLayer(s.a, bw);
      const b = randomLayer({ color: s.mix.color, material: s.mix.material }, bw);
      if (what === "styles") return { a, mix: { ...s.mix, color: b.color, material: b.material } };
      return { a, mix: { ...s.mix, ...mask, color: b.color, material: b.material } };
    }),
  save: (name) => {
    const s = get();
    const recipes = [...s.recipes, { name, a: s.a, mix: s.mix, animation: s.animation, thumb: captureLab() }];
    saveRecipes(recipes);
    set({ recipes });
  },
  load: (i) => {
    const r = get().recipes[i];
    if (r) set({ a: r.a, mix: { ...r.mix, on: true }, ...(r.animation ? { animation: r.animation } : {}) });
  },
  applyStarter: (i) => {
    const r = STARTERS[i];
    if (r) set({ a: r.a, mix: r.mix, effect: "none", background: r.background ?? BACKGROUND }); // a starter may leave B off
  },
  remove: (i) => {
    const recipes = get().recipes.filter((_, k) => k !== i);
    saveRecipes(recipes);
    set({ recipes });
  },
  sendTo: (part) => sendParts(`one:${part}`, [part], () => get()),
  sendToAll: () => sendParts("all", PART_NAMES, () => get()),
  randomizeParts: () => {
    const prev = snapshot(PART_NAMES);
    const setPart = usePlant.getState().setPart;
    for (const part of PART_NAMES) {
      const cur = usePlant.getState().spec.parts[part];
      const bw = Math.random() < rollBuild("bwChance");
      const a = randomLayer({ color: cur.color, material: cur.material }, bw);
      const b = randomLayer({ color: cur.mix.color, material: cur.mix.material }, bw);
      setPart(part, "color", a.color);
      setPart(part, "material", a.material);
      setPart(part, "mix", { ...cur.mix, ...randomMask(), on: Math.random() < rollMask("maskOn"), color: b.color, material: b.material });
    }
    set({ lastSent: { what: "random", prev } });
  },
  randomizePartColors: () => {
    // owner, 2026-12-09: one click for the colors of the whole flower, instead of one part at a time
    const prev = snapshot(PART_NAMES);
    const setPart = usePlant.getState().setPart;
    const recolor = (c: ColorSpec): ColorSpec => ({ ...c, by: c.by === "part" ? "along" : c.by, ramp: randomRamp(Math.max(2, c.ramp.length)) });
    for (const part of PART_NAMES) {
      const cur = usePlant.getState().spec.parts[part];
      setPart(part, "color", recolor(cur.color));
      setPart(part, "mix", { ...cur.mix, color: recolor(cur.mix.color) });
    }
    set({ lastSent: { what: "colors", prev } });
  },
  undoSend: () => {
    const l = get().lastSent;
    if (!l) return;
    const setPart = usePlant.getState().setPart;
    for (const [part, p] of Object.entries(l.prev) as [PartName, NonNullable<LastSent["prev"][PartName]>][]) {
      setPart(part, "color", p.color);
      setPart(part, "material", p.material);
      setPart(part, "mix", p.mix);
      setPart(part, "animation", p.animation);
    }
    set({ lastSent: null });
  },
  loadFrom: (part) => {
    const p = usePlant.getState().spec.parts[part];
    set({ a: { color: p.color, material: p.material }, mix: { ...p.mix, on: true }, animation: p.animation });
  },
  reset: () => set({ ...start(), animation: STILL_ANIM }),
}));
