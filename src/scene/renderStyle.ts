// Global Drawing (owner, 2026-12-10). First "Rendering" (the professor's review: "Realistic, Illustration, Print,
// Digital are a way of drawing the whole picture, not an overlay on one plant"): one look for every plant. Then, by
// parameters ("Styling by parameters", step 4): the looks are a few shared settings (scene/drawing.ts: steps,
// screen, size, outline, wobble), and their names are presets that set them (DRAWING_PRESETS). One setting for every
// plant, in the Construct and the garden alike, on each part drawn as Natural; parts with their own shader (Pearl,
// the Effects) or their own look from Advanced keep it. Kept in this browser.
import { create } from "zustand";
import type { PartName, PlantSpec } from "../plant/spec";
import { DRAWING_NONE, drawingOn, type DrawingSpec } from "./drawing";

export const DRAWING_PRESETS: [string, DrawingSpec][] = [
  ["Realistic", DRAWING_NONE],
  ["Flat Paint", { steps: 4, screen: "none", size: 6, outline: 0, wobble: 0 }],
  ["Woodcut", { steps: 3, screen: "none", size: 6, outline: 0.6, wobble: 0 }],
  ["Ink", { steps: 2, screen: "none", size: 6, outline: 0.9, wobble: 0 }],
  ["Halftone", { steps: 0, screen: "dots", size: 8, outline: 0, wobble: 0 }],
  ["Grain Print", { steps: 0, screen: "grain", size: 4, outline: 0, wobble: 0 }],
  ["Pixel Art", { steps: 5, screen: "pixels", size: 6, outline: 0, wobble: 0 }],
  ["Retro 3D", { steps: 12, screen: "none", size: 3, outline: 0, wobble: 0.6 }],
];
/** The old one-look setting, for a browser that saved one. */
const OLD: Record<string, string> = { natural: "Realistic", paint: "Flat Paint", toon: "Woodcut", ink: "Ink", airbrush: "Flat Paint", halftone: "Halftone", dither: "Grain Print", pixel: "Pixel Art", ps1: "Retro 3D" };

const KEY = "ctc-render";
function read(): DrawingSpec {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "null");
    if (v && typeof v.steps === "number") return { ...DRAWING_NONE, ...v };
    if (v && typeof v.look === "string") return DRAWING_PRESETS.find(([n]) => n === OLD[v.look])?.[1] ?? DRAWING_NONE;
  } catch {
    // unreadable: the default
  }
  return DRAWING_NONE;
}
export const useRenderStyle = create<DrawingSpec>(() => read());
export function setRenderStyle(patch: Partial<DrawingSpec>) {
  useRenderStyle.setState(patch);
  try {
    localStorage.setItem(KEY, JSON.stringify(useRenderStyle.getState()));
  } catch {
    // blocked: this tab only
  }
}

/** The plant as the global Drawing draws it (the same object when it draws nothing: nothing changes). */
export function withRender(spec: PlantSpec, d: DrawingSpec): PlantSpec {
  if (!drawingOn(d)) return spec;
  const drawing = { steps: d.steps, screen: d.screen, size: d.size, outline: d.outline, wobble: d.wobble };
  const parts = { ...spec.parts } as PlantSpec["parts"];
  for (const p of Object.keys(parts) as PartName[]) {
    const m = parts[p].material;
    if (m.type !== "natural" || m.plain) continue; // own shader, or not yet styled (garden, bloomStyle.ts)
    parts[p] = { ...parts[p], material: { ...m, drawing } } as never;
  }
  return { ...spec, parts };
}
