// Global Rendering (owner, 2026-12-10, the professor's review: "Realistic, Illustration, Print, Digital are a way of
// drawing the whole picture, not an overlay on one plant"). One setting for every plant, in the Construct and the
// garden alike: each part drawn as Natural (any of the Surfaces) is drawn in this look instead. Parts with their own
// shader keep it (Pearl, the Effects), and so do parts given their own look in Advanced. Kept in this browser.
import { create } from "zustand";
import type { MaterialType, PlantSpec, PartName } from "../plant/spec";

export type RenderLook = "natural" | "paint" | "ink" | "toon" | "airbrush" | "halftone" | "dither" | "pixel" | "ps1";
export interface RenderStyle {
  look: RenderLook;
  /** halftone dot / dither grain / pixel size (screen px) */
  size: number;
  /** paint / ink / toon shading bands */
  levels: number;
  /** ink / toon outline */
  outline: number;
}
const KEY = "ctc-render";
const DEFAULT: RenderStyle = { look: "natural", size: 8, levels: 4, outline: 0.5 };

function read(): RenderStyle {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "null");
    return v && typeof v.look === "string" ? { ...DEFAULT, ...v } : DEFAULT;
  } catch {
    return DEFAULT;
  }
}
export const useRenderStyle = create<RenderStyle>(() => read());
export function setRenderStyle(patch: Partial<RenderStyle>) {
  useRenderStyle.setState(patch);
  try {
    localStorage.setItem(KEY, JSON.stringify(useRenderStyle.getState()));
  } catch {
    // blocked: this tab only
  }
}

/** The plant as the global Rendering draws it (the same object when Realistic: nothing changes). */
export function withRender(spec: PlantSpec, r: RenderStyle): PlantSpec {
  if (r.look === "natural") return spec;
  const parts = { ...spec.parts } as PlantSpec["parts"];
  for (const p of Object.keys(parts) as PartName[]) {
    const m = parts[p].material;
    if (m.type !== "natural") continue;
    const type: MaterialType = r.look;
    parts[p] = { ...parts[p], material: { ...m, type, look: { ...m.look, size: r.size, levels: r.levels, outline: r.outline } } } as never;
  }
  return { ...spec, parts };
}
