// Recipe view of a material (docs/STYLE_PATTERN_REFACTOR_PLAN.md §2, Phase 1). A Style is read as
//   Material (the shading model)  +  Effects (final passes on Natural)  +  Layers (patterns on the surface)
// WITHOUT changing what is stored: this file only reads MaterialSpec and writes back the very same fields
// (`type`, `look`, `pattern`, `field`, `texture`, `edgeFade` …), so every saved flower draws exactly as before.
//   natural              → Material Natural, no look
//   halftone … airbrush  → Material Natural + Effect "look" (look.ts applyLook is a patch on the Natural material)
//   pearl                → Material Pearl (matcap)
//   dream frost heat aura glitch hydra → that Material alone: own shaders, kept whole; Effects are not offered on
//                          them (owner, 2026-12-15: no approximations)
import type { MaterialSpec, MaterialType } from "../plant/spec";
import { LOOKS, isLook, type LookType } from "../scene/look";

export const MATERIALS = ["natural", "pearl", "dream", "frost", "heat", "aura", "glitch", "hydra"] as const;
export type ShadingModel = (typeof MATERIALS)[number];
export const MATERIAL_LABEL: Record<ShadingModel, string> = {
  natural: "Natural 写实", pearl: "Pearl 珍珠", dream: "Dream 梦境", frost: "Frost 磨砂", heat: "Heat 热感", aura: "Aura 光晕", glitch: "Glitch 故障", hydra: "Hydra 故障纹理",
};
export const LOOK_LABEL: Record<LookType, string> = {
  halftone: "Halftone 网点", dither: "Dither 抖动", paint: "Paint 颜料", ink: "Ink 水墨", toon: "Toon 木刻卡通", pixel: "Pixel 像素", ps1: "PS1 复古3D", airbrush: "Airbrush 喷枪",
};
export { LOOKS };

/** The shading model a stored type draws with. */
export const materialOf = (type: MaterialType): ShadingModel => (isLook(type) ? "natural" : (type as ShadingModel));
/** The look Effect a stored type has (null = none). */
export const lookOf = (type: MaterialType): LookType | null => (isLook(type) ? type : null);
/** Effects (looks, Edge, Color, Light map, Wear) work on the Natural material only (partMaterial.ts Natural path). */
export const takesEffects = (m: ShadingModel) => m === "natural";
/** Pattern Layers today: Pattern on Natural; Field and Texture relief on Natural and Pearl. */
export const takesPattern = (m: ShadingModel) => m === "natural";
export const takesField = (m: ShadingModel) => m === "natural" || m === "pearl";
/** Pattern Layers: every material (on the six own algorithms they go over the finished color, Phase 4). */
export const takesLayers = (_m: ShadingModel) => true;

/** The stored type for a Material + look choice (a look only on Natural). */
export function typeFor(material: ShadingModel, look: LookType | null): MaterialType {
  return material === "natural" && look ? look : material;
}
/** Patch for choosing a Material: keeps the look when staying on Natural. */
export const chooseMaterial = (m: MaterialSpec, material: ShadingModel): Partial<MaterialSpec> => ({ type: typeFor(material, material === "natural" ? lookOf(m.type) : null) });
/** Patch for choosing a look Effect (null = none); only on Natural. */
export const chooseLook = (m: MaterialSpec, look: LookType | null): Partial<MaterialSpec> =>
  materialOf(m.type) === "natural" ? { type: typeFor("natural", look) } : {};
