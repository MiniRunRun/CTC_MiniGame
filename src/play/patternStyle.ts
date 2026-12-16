// The player's pattern (Construct → Styling; owner, 2026-12-13: sliders instead of ready-made Looks and eight patterns).
// Reads and writes scene/field.ts's one parametric pattern on the parts of the plant in the editor. A part's main color is
// always the first color of its pattern, so a plant that does not show its Styling yet, or a pattern taken off again, keeps it.
import * as THREE from "three";
import { usePlant } from "../state/store";
import { DEFAULT_SPEC, TEX_INPUT_DEFAULT, type MaterialSpec, type PartName, type PlantSpec } from "../plant/spec";
import { FIELD_DEFAULT, type FieldSpec } from "../scene/field";
import { lookFor } from "../pattern/wildLayer";
import { nudge, tones, type Level, type Style, type SurfaceSpec } from "../pattern/randomField";

/** The part's pattern, if it has the new kind and its material draws it. */
// Pearl draws it too (owner, 2026-12-15: the Jade Thistle preset's spotted pearl): its colors tint the pearl's own light.
export const fieldOf = (m: MaterialSpec): FieldSpec | undefined => (m.type === "natural" || m.type === "pearl" ? m.field : undefined);
/** Drawn by an older look (its own shader, one of the old patterns, or a second material)? */
export const isOlder = (p: PlantSpec["parts"][PartName]) =>
  (p.material.type !== "natural" && p.material.type !== "pearl") || (!p.material.field && (p.material.pattern.type !== "none" || p.mix.on || !["none", "along", "up"].includes((p.material.input ?? TEX_INPUT_DEFAULT).tex)));

/** A part's main color: its Form color when solid, else the first color of its ramp. */
export const mainOf = (spec: PlantSpec, p: PartName) => {
  const c = spec.parts[p].color;
  return c.by === "part" ? (spec.parts[p].shape as { color: string }).color : c.ramp[0];
};
export function setMain(p: PartName, color: string) {
  const { setPart } = usePlant.getState();
  const { color: c, material } = usePlant.getState().spec.parts[p];
  setPart(p, "shape", { color } as never);
  if (c.by !== "part") setPart(p, "color", { ramp: [color, ...c.ramp.slice(1)] });
  if (material.field) setPart(p, "material", { field: { ...material.field, ramp: [color, ...material.field.ramp.slice(1)] } });
}
/** Two more colors that go with a part's own: deeper on a light part, lighter on a dark one. */
export function rampFrom(main: string): string[] {
  const hsl = new THREE.Color(main).getHSL({ h: 0, s: 0, l: 0 }, THREE.SRGBColorSpace);
  const way = hsl.l > 0.5 ? -1 : 1;
  const at = (h: number, l: number) => "#" + new THREE.Color().setHSL((hsl.h + h + 1) % 1, Math.min(0.85, hsl.s + 0.1), THREE.MathUtils.clamp(hsl.l + way * l, 0.12, 0.92), THREE.SRGBColorSpace).getHexString();
  return [main, at(-0.04, 0.22), at(-0.1, 0.45)];
}
export const freshField = (spec: PlantSpec, p: PartName): FieldSpec => ({ ...FIELD_DEFAULT, ramp: rampFrom(mainOf(spec, p)) });

const surfaceOf = (m: MaterialSpec): SurfaceSpec => ({ gloss: m.gloss ?? 0.6, metal: m.metal ?? 0, glass: m.glass ?? 0, iridescence: m.iridescence, sheen: m.sheen });
/** Where a variation of this part starts: its own pattern, or a first one in its own colors. */
export function styleOf(spec: PlantSpec, p: PartName): Style {
  const m = spec.parts[p].material, f = fieldOf(m);
  return { field: f ? { ...f, ramp: [mainOf(spec, p), ...f.ramp.slice(1)] } : freshField(spec, p), surface: surfaceOf(m.type === "natural" ? m : DEFAULT_SPEC.parts[p].material) };
}
/** Everything a pattern replaces: the old pattern, an effect or drawn look, the texture input and the second material. */
const CLEAR = (m: MaterialSpec): Partial<MaterialSpec> => ({ type: m.type === "pearl" ? "pearl" : "natural", pattern: { ...m.pattern, type: "none" }, input: m.input && { ...m.input, tex: "none" }, simple: undefined });

/** Puts a pattern (undefined = none) on a part, and a surface with it if given. */
export function putField(p: PartName, field: FieldSpec | undefined, surface?: SurfaceSpec) {
  const { setPart, spec } = usePlant.getState();
  setPart(p, "material", { ...CLEAR(spec.parts[p].material), field, ...surface });
  if (spec.parts[p].mix.on) setPart(p, "mix", { on: false });
  if (field && field.ramp[0] !== mainOf(spec, p)) setMain(p, field.ramp[0]);
}
/** A variation on several parts. A new palette (Wild) goes on all of them; otherwise each stays in its own colors, and the
 *  part it was drawn for (`first`) gets exactly the ones its picture showed. */
const strayed = new Map<string, { wild: string; home: string }>(); // part → the color Wild gave it, and its color before
/** The color Mild and Medium start from: the part's own, not the one a Wild click gave it. */
export const homeColor = (spec: PlantSpec, p: PartName) => { const now = mainOf(spec, p), s = strayed.get(p); return s?.wild === now ? s.home : now; };
export const forgetColors = () => strayed.clear(); // another flower
export function putStyle(parts: PartName[], s: Style, level: Level, keepColor: boolean, first: PartName) {
  for (const p of parts) {
    const { spec } = usePlant.getState(), own = styleOf(spec, p).field.ramp, home = homeColor(spec, p);
    const ramp = parts.length === 1 || s.fresh || (p === first && !keepColor) ? s.field.ramp : keepColor ? own : level === "wild" ? nudge(own, 1) : tones(home, level);
    if (s.look) { // Wild: the Lab's Random look, style, colors, pattern and layer B (pattern/wildLayer.ts)
      const l = lookFor(s.look, keepColor ? home : undefined), { setPart } = usePlant.getState(), texture = usePlant.getState().spec.parts[p].material.texture;
      setPart(p, "material", { ...l.a.material, texture });
      setPart(p, "color", l.a.color);
      setPart(p, "mix", l.mix);
      continue;
    }
    putField(p, { ...s.field, ramp }, s.surface);
    if (level === "wild" && !keepColor) strayed.set(p, { wild: ramp[0], home });
  }
}

// One step back for the Variation buttons: only the Styling, so a shape changed in between stays.
export type Kept = PlantSpec["parts"];
export const keepStyling = (): Kept => usePlant.getState().spec.parts;
export function backTo(old: Kept) {
  usePlant.setState((st) => {
    const parts = { ...st.spec.parts };
    for (const p of Object.keys(parts) as PartName[])
      parts[p] = { ...parts[p], color: old[p].color, material: old[p].material, mix: old[p].mix, shape: { ...parts[p].shape, color: (old[p].shape as { color?: string }).color } } as never;
    return { spec: { ...st.spec, parts } };
  });
}
