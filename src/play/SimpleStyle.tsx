import { useState } from "react";
// Consolidated (owner, 2026-12-10, the professor's review "merge Styling that works the same way"): Color (part
// colors, picked freely since 2026-12-13: no palettes, Color Distribution: Solid or Gradient with a direction; Tone: Saturation, Contrast, Light map),
// Surface (Light sliders; Edge: fade, outline, grain) and Surface (material, Pattern: Organic ·
// Linear · Noise with Scale · Density · Intensity, Effect). Rendering is no longer per plant: one setting for every
// plant (scene/renderStyle.ts, RenderSwitch). The rest stays in Advanced.
//
// Simple Styling for players (owner, 2026-12-10: "Styling is too complex; how can every player still make their
// own plant easily?"). Four questions instead of 16 materials and 54 patterns, after a design review that sorts
// styling by how it is drawn (docs/DECISIONS.md "Styling in four modules"):
//   Surface            how it takes light: Matte · Glossy · Metal · Glass · Velvet · Iridescent · Translucent · Pearl
//   Color              one free color per part, and how the colors spread (Solid · Base to tip · …)
//   Rendering          how it is drawn: Realistic · Illustration · Print · Digital
//   Texture & Effects  one of 8 patterns (Color · Bumps · Glow · Holes · Contours), and an Effect: a special shader
//                      that draws its own surface and shading (Soft Haze … Video Synth)
// Nothing new for the renderer: every control writes the MaterialSpec / ColorSpec / shape color the full editor
// (Advanced) writes. The player's choices are also kept in material.simple, so a choice the current look can't draw
// is switched off, not lost, and comes back with a look that can (second review, 2026-12-10).
// With Whole picked a control sets every part; a value the parts don't share shows as Mixed.
import { usePlant } from "../state/store";
import { PART_SECTIONS } from "../ui/Panel";
import { Slider } from "../ui/controls";
import { STYLE_NAME } from "../ui/styleNames";
import { isLook } from "../scene/look";
import { TEXTURE_START, textureOf } from "../scene/surfaceTexture";
import type { ColorBy, MaterialSpec, MaterialType, PartName, PatternType, PearlSpec, PlantSpec, SimpleChoice, TextureSpec, TextureType } from "../plant/spec";
import { TEX_INPUT_DEFAULT } from "../plant/spec";
import { FIELD_DEFAULT, FIELD_MAX, type FieldSpec, type FieldType } from "../scene/field";
import { fieldOf, freshField, isOlder, mainOf, putField, setMain } from "./patternStyle";

type Scope = PartName | "whole";
const ALL: PartName[] = PART_SECTIONS.map((s) => s.part);
const partsOf = (scope: Scope) => (scope === "whole" ? ALL : [scope]);
/** Parts the plant actually has (Mixed only counts these). */
const present = (spec: PlantSpec, p: PartName) => ((spec.parts[p].shape as { count?: number }).count ?? 1) > 0;
/** The part whose values the controls show. */
function shownPart(spec: PlantSpec, scope: Scope): PartName {
  if (scope !== "whole") return scope;
  return spec.parts.petals.shape.count > 0 && spec.architecture.mode !== "none" ? "petals" : "leaves";
}
const setMaterial = (scope: Scope, patch: (m: MaterialSpec) => Partial<MaterialSpec>) => {
  const { setPart } = usePlant.getState();
  for (const p of partsOf(scope)) setPart(p, "material", patch(usePlant.getState().spec.parts[p].material));
};
/** One value across the scope: the shown part's value, and whether the parts differ (Whole only). */
function across<T>(spec: PlantSpec, scope: Scope, f: (p: PartName) => T): { value: T; mixed: boolean } {
  const value = f(shownPart(spec, scope));
  if (scope !== "whole") return { value, mixed: false };
  const key = JSON.stringify(value);
  return { value, mixed: ALL.some((p) => present(spec, p) && JSON.stringify(f(p)) !== key) };
}

function Chips<T extends string>({ value, options, onPick, cols, disabled }: { value: T | null; options: [T, string][]; onPick: (v: T) => void; cols?: number; disabled?: boolean | ((v: T) => boolean) }) {
  return (
    <div className="ss-chips" style={cols ? { gridTemplateColumns: `repeat(${cols}, 1fr)` } : undefined}>
      {options.map(([v, label]) => {
        const off = typeof disabled === "function" ? disabled(v) : !!disabled;
        return <button key={v} type="button" className={v === value ? "on" : ""} aria-pressed={v === value} disabled={off} onClick={() => onPick(v)}>{label}</button>;
      })}
    </div>
  );
}

function Module({ title, mixed, children }: { title: string; mixed?: boolean; children: React.ReactNode }) {
  return (
    <section className="ss-mod">
      <h4>{title}{mixed && <span className="ss-mixed">Mixed</span>}</h4>
      {children}
    </section>
  );
}

// ── The player's choices ────────────────────────────────────────────────────────────────────────────────────
// One function reads them from a material and one writes them back, so Surface, Rendering, Texture and Effect
// stay independent: changing one never rewrites another's settings.
type Surface = NonNullable<SimpleChoice["surface"]>;
type Apply = NonNullable<SimpleChoice["tex"]>["apply"];
type Tex = NonNullable<SimpleChoice["tex"]>;
type Effect = "none" | "dream" | "frost" | "aura" | "heat" | "glitch" | "hydra";
const EFFECTS: Exclude<Effect, "none">[] = ["dream", "frost", "aura", "heat", "glitch", "hydra"];
interface Choice { surface: Surface; render: MaterialType; effect: Effect; tex: Tex }
const isEffect = (t: MaterialType): t is Exclude<Effect, "none"> => (EFFECTS as string[]).includes(t);
/** Realistic and the drawn looks are Natural underneath, so they draw the texture as a Pattern (with Bumps and
 *  Holes); Pearl and the effects read it as an Input (Color, Glow, Contours). */
const patternCapable = (t: MaterialType) => t === "natural" || isLook(t);
const canApply = (t: MaterialType, a: Apply) => patternCapable(t) || (a !== "relief" && a !== "cutout");

/** The surface the Natural settings describe. */
function surfaceOfParams(m: MaterialSpec): Exclude<Surface, "pearl"> {
  if ((m.glass ?? 0) > 0.3) return "glass";
  if ((m.metal ?? 0) > 0.3) return "metal";
  if (m.iridescence > 0.3) return "iridescent";
  if (m.sheen > 0.3) return "velvet";
  if (m.translucency > 0.45) return "translucent";
  if (m.gloss !== undefined && m.gloss < 0.4) return "glossy";
  return "matte";
}
/** The texture the material draws now (Pattern, else Input). */
function texOfFields(m: MaterialSpec): Tex {
  if (m.pattern.type !== "none") {
    const p = m.pattern;
    const apply: Apply = p.holes > 0.05 ? "cutout" : p.glow > 0.05 ? "glow" : p.bump > 0.05 && p.amount < 0.05 ? "relief" : "color";
    const amount = apply === "cutout" ? p.holes : apply === "glow" ? p.glow : apply === "relief" ? p.bump : p.amount;
    return { tex: p.type, apply, amount, scale: p.scale, density: p.density };
  }
  const i = m.input ?? TEX_INPUT_DEFAULT;
  if (i.tex === "none" || i.tex === "along" || i.tex === "up") return { tex: "none", apply: "color", amount: 0.8, scale: 6 };
  const apply: Apply = i.use === "glow" ? "glow" : i.use === "lines" ? "lines" : "color";
  return { tex: i.tex as PatternType, apply, amount: i.amount, scale: i.scale };
}
function readChoice(m: MaterialSpec): Choice {
  // The memory counts only while it still matches the material (Advanced, the Lab's Send and Looks write the fields
  // directly): its render must be what is drawn, unless an effect or Pearl is drawn instead.
  const raw = m.simple ?? {};
  const memo = raw.render && raw.render !== m.type && !isEffect(m.type) && m.type !== "pearl" ? {} : raw;
  const effect: Effect = isEffect(m.type) ? m.type : "none";
  const render: MaterialType = effect !== "none" || m.type === "pearl" ? memo.render ?? "natural" : m.type;
  const surface: Surface = m.type === "pearl" || (m.type !== "natural" && memo.surface === "pearl") ? "pearl" : surfaceOfParams(m);
  // a texture the current look can't draw is off in the fields, but still the player's choice
  const fields = texOfFields(m);
  const tex = memo.tex && memo.tex.tex !== "none" && !canApply(m.type, memo.tex.apply) && fields.tex === "none" ? memo.tex : fields;
  return { surface, render, effect, tex };
}
/** Each surface sets a few Natural settings to a preset and leaves the rest alone. */
function surfaceParams(s: Exclude<Surface, "pearl">, m: MaterialSpec): Partial<MaterialSpec> {
  const base = { metal: 0, glass: 0, iridescence: 0, sheen: 0, glow: 0, translucency: Math.min(m.translucency, 0.35) };
  switch (s) {
    case "matte": return { ...base, gloss: 0.85 };
    case "glossy": return { ...base, gloss: 0.15 };
    case "metal": return { ...base, metal: 1, gloss: 0.25 };
    case "glass": return { ...base, glass: 1, gloss: 0.05, ior: m.ior ?? 1.45 };
    case "velvet": return { ...base, sheen: 1, gloss: 0.8, sheenColor: "#ffffff" };
    case "iridescent": return { ...base, iridescence: 1, gloss: 0.25 };
    case "translucent": return { ...base, translucency: 0.85, gloss: 0.6 };
  }
}
/** Pearl is its own shader: it shows only with Realistic rendering and no effect. */
const typeOf = (c: Choice): MaterialType => (c.effect !== "none" ? c.effect : c.surface === "pearl" && c.render === "natural" ? "pearl" : c.render);
/** Writes the changed choices into one material. Only what changed is rewritten (a surface pick resets that
 *  surface's preset; a texture or look change re-places the texture). */
function writeChoice(m: MaterialSpec, change: Partial<Choice>): Partial<MaterialSpec> {
  const c = { ...readChoice(m), ...change };
  const type = typeOf(c);
  const out: Partial<MaterialSpec> = { type, simple: { surface: c.surface, render: c.render, tex: c.tex } };
  if (change.surface && change.surface !== "pearl") Object.assign(out, surfaceParams(change.surface, m));
  if (change.tex || type !== m.type) {
    const t = c.tex, input = m.input ?? TEX_INPUT_DEFAULT;
    const offPattern = { ...m.pattern, type: "none" as const };
    const offInput = input.tex === "none" ? m.input : { ...input, tex: "none" as const };
    if (t.tex === "none") {
      if (change.tex) Object.assign(out, { pattern: offPattern, input: offInput });
    } else if (!canApply(type, t.apply)) {
      Object.assign(out, { pattern: offPattern, input: offInput }); // kept in simple.tex, back with a look that draws it
    } else if (patternCapable(type) && t.apply !== "lines") {
      Object.assign(out, {
        input: offInput,
        pattern: {
          ...m.pattern, type: t.tex, scale: t.scale, density: t.density,
          amount: t.apply === "color" || t.apply === "glow" ? t.amount : 0,
          bump: t.apply === "relief" ? t.amount : t.apply === "color" ? Math.min(m.pattern.bump, 0.3) : 0,
          glow: t.apply === "glow" ? t.amount : 0,
          holes: t.apply === "cutout" ? t.amount : 0,
        },
      });
    } else {
      const use = t.apply === "glow" ? "glow" : t.apply === "lines" ? "lines" : "color";
      Object.assign(out, { pattern: offPattern, input: { ...input, tex: t.tex, use, amount: t.amount, scale: t.scale } });
    }
  }
  return out;
}
const choose = (scope: Scope, change: Partial<Choice>) => setMaterial(scope, (m) => writeChoice(m, change));
const choiceAcross = <K extends keyof Choice>(spec: PlantSpec, scope: Scope, k: K) => across(spec, scope, (p) => readChoice(spec.parts[p].material)[k]);

// ── Surface ─────────────────────────────────────────────────────────────────────────────────────────────────
const SURFACES: [Surface, string][] = [
  ["matte", "Matte"], ["glossy", "Glossy"], ["metal", "Metal"], ["glass", "Glass"],
  ["velvet", "Velvet"], ["iridescent", "Iridescent"], ["translucent", "Translucent"], ["pearl", "Pearl"],
];
// Light (owner, 2026-12-10: "parameters, not presets"): the surfaces were names for a few Natural settings, so the
// settings themselves are the controls now, and any mix of them is possible (glossy metal that glows, velvet glass).
// The names stay as starting points (Start from) that set the sliders; Pearl is its own shader, so it is one too,
// and moving a slider brings the part back to Natural.
const LIGHT: { key: string; label: string; get: (m: MaterialSpec) => number; set: (v: number, m: MaterialSpec) => Partial<MaterialSpec> }[] = [
  { key: "rough", label: "Roughness", get: (m) => m.gloss ?? 0.6, set: (v) => ({ gloss: v }) },
  { key: "metal", label: "Metal", get: (m) => m.metal ?? 0, set: (v) => ({ metal: v }) },
  { key: "clear", label: "Clarity", get: (m) => m.glass ?? 0, set: (v, m) => ({ glass: v, ior: m.ior ?? 1.45 }) },
  { key: "through", label: "Light through", get: (m) => m.translucency, set: (v) => ({ translucency: v }) },
  { key: "edge", label: "Edge glow", get: (m) => m.sheen, set: (v, m) => ({ sheen: v, sheenColor: m.sheenColor || "#ffffff" }) },
  { key: "shift", label: "Color shift", get: (m) => m.iridescence, set: (v) => ({ iridescence: v }) },
  { key: "glow", label: "Glow", get: (m) => m.glow ?? 0, set: (v) => ({ glow: v }) },
];
/** Always shown; the rest under More. */
const LIGHT_FIRST = ["rough", "metal", "clear"];
function SurfaceModule({ spec, scope }: { spec: PlantSpec; scope: Scope }) {
  const [more, setMore] = useState(false);
  const m = spec.parts[shownPart(spec, scope)].material;
  const effect = readChoice(m).effect;
  const render = readChoice(m).render;
  const light = across(spec, scope, (p) => { const x = spec.parts[p].material; return LIGHT.map((l) => Math.round(l.get(x) * 100)).join(); });
  const pearl = m.type === "pearl";
  const slide = (l: (typeof LIGHT)[number], v: number) => setMaterial(scope, (x) => ({ ...(x.type === "pearl" ? writeChoice(x, { surface: surfaceOfParams(x) }) : {}), ...l.set(v, x) }));
  return (
    <Module title="Surface" mixed={light.mixed}>
      {effect === "none" && !pearl && LIGHT.filter((l) => more || LIGHT_FIRST.includes(l.key)).map((l) => (
        <Slider key={l.key} label={l.label} value={l.get(m)} min={0} max={1} step={0.01} onChange={(v) => slide(l, v)} />
      ))}
      {effect === "none" && pearl && <PearlControls m={m} scope={scope} />}
      {effect === "none" && render !== "natural" && <p className="ss-note">This part uses {STYLE_NAME[render]}. Change it in Advanced.</p>}
      {effect !== "none" && <p className="ss-note">{STYLE_NAME[effect]} is on. Set Effect to None to use these.</p>}
      {more && patternCapable(m.type) && (
        <>
          <h5 className="ss-sub">Edge</h5>
          <Slider label="Edge fade" value={m.edgeFade ?? 0} min={0} max={1} step={0.01} onChange={(edgeFade) => setMaterial(scope, () => ({ edgeFade }))} />
          <Slider label="Outline" value={m.outline ?? 0} min={0} max={1} step={0.01} onChange={(outline) => setMaterial(scope, () => ({ outline }))} />
          <Slider label="Grain" value={m.grain ?? 0} min={0} max={1} step={0.01} onChange={(grain) => setMaterial(scope, () => ({ grain }))} />
          <Slider label="Glitch" value={m.glitchFx ?? 0} min={0} max={1} step={0.01} onChange={(glitchFx) => setMaterial(scope, () => ({ glitchFx }))} />
        </>
      )}
      {(more || pearl) && <div className="ss-start">
        <span>Start from</span>
        {SURFACES.map(([v, label]) => (
          <button key={v} type="button" disabled={effect !== "none"} onClick={() => choose(scope, { surface: v })}>{label}</button>
        ))}
      </div>}
      {more && <EffectControls spec={spec} scope={scope} />}
      <button type="button" className="ss-ghost" aria-expanded={more} onClick={() => setMore(!more)}>{more ? "Less" : "More"}</button>
    </Module>
  );
}

// Pearl's own light (owner, 2026-12-15: "add Pearl's four colors"): Pearl is a lit picture (matcap) of four colors, so it
// takes no Roughness, Metal or Clarity; these are its controls instead. A surface under Start from leaves it.
const PEARL_COLORS: [keyof Pick<PearlSpec, "shadow" | "body" | "glow" | "highlight">, string][] = [["body", "Body"], ["shadow", "Shadow"], ["glow", "Glow"], ["highlight", "Highlight"]];
const PEARL_SLIDERS: [keyof Pick<PearlSpec, "highlightSize" | "softness" | "rim" | "lightAngle">, string, number, number, number][] = [
  ["highlightSize", "Highlight size", 0.05, 0.7, 0.01], ["softness", "Softness", 0, 1, 0.01], ["rim", "Edge", 0, 1, 0.01], ["lightAngle", "Light from", 0, 360, 1],
];
function PearlControls({ m, scope }: { m: MaterialSpec; scope: Scope }) {
  const set = (patch: Partial<PearlSpec>) => setMaterial(scope, (x) => (x.type === "pearl" ? { pearl: { ...x.pearl, ...patch } } : {}));
  return (
    <>
      <div className="ss-colors">
        {PEARL_COLORS.map(([k, label]) => <ColorField key={k} label={label} value={m.pearl[k]} onChange={(c) => set({ [k]: c })} />)}
      </div>
      {PEARL_SLIDERS.map(([k, label, min, max, step]) => <Slider key={k} label={label} value={m.pearl[k]} min={min} max={max} step={step} onChange={(v) => set({ [k]: v })} />)}
      <Chips value={m.pearl.tint ? "own" : "pearl"} options={[["pearl", "Pearl colors"], ["own", "Times part colors"]]} cols={2} onPick={(v) => set({ tint: v === "own" })} />
      <p className="ss-note">Pearl draws its own light: pick another surface below to leave it.</p>
    </>
  );
}

// ── Color ───────────────────────────────────────────────────────────────────────────────────────────────────
const CHIP_PARTS: [PartName, string][] = [["petals", "Petals"], ["center", "Center"], ["leaves", "Leaves"], ["stem", "Stem"], ["sepals", "Buds"], ["fruit", "Fruit"]];
// Named by what the two colors do on the part. A pattern of the colors is Texture → Color (one place for patterns;
// Advanced still offers Color By Texture underneath).
type Spread = "part" | "along" | "up" | "facing" | "noise";
const SPREADS: [Spread, string][] = [["part", "Solid"], ["along", "Base to tip"], ["up", "Bottom to top"], ["facing", "Center to rim"], ["noise", "Blotchy"]];
/** Color Distribution: Solid, or a Gradient of the two colors in one direction. */
const DIRECTIONS = SPREADS.filter(([v]) => v !== "part") as [Exclude<Spread, "part">, string][];

function setSecond(p: PartName, color: string) {
  const c = usePlant.getState().spec.parts[p].color;
  usePlant.getState().setPart(p, "color", { ramp: c.ramp.length > 1 ? [...c.ramp.slice(0, -1), color] : [c.ramp[0], color] });
}
/** Lighter version of a color, for a gradient's second color when the part has none yet. */
function lighter(hex: string): string {
  const n = parseInt(hex.slice(1), 16), mix = (x: number) => Math.round(x + (255 - x) * 0.5);
  return "#" + [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((x) => mix(x).toString(16).padStart(2, "0")).join("");
}
/** One color to pick freely (owner, 2026-12-13: no color presets): the swatch opens the color picker, and the code
 *  beside it can be typed or pasted over. */
export function ColorField({ label, value, onChange }: { label: string; value: string; onChange: (hex: string) => void }) {
  const [typed, setTyped] = useState<string | null>(null);
  const put = (t: string) => {
    setTyped(t);
    const m = /^#?([0-9a-f]{6}|[0-9a-f]{3})$/i.exec(t.trim());
    if (m) onChange("#" + (m[1].length === 3 ? [...m[1]].map((c) => c + c).join("") : m[1]).toLowerCase());
  };
  return (
    <div className="ss-color">
      <input type="color" aria-label={label} value={value} onChange={(e) => { setTyped(null); onChange(e.target.value); }} />
      <span>{label}</span>
      <input type="text" aria-label={`${label} color code`} spellCheck={false} maxLength={7} value={typed ?? value} onChange={(e) => put(e.target.value)} onBlur={() => setTyped(null)} />
    </div>
  );
}

function ColorModule({ spec, scope }: { spec: PlantSpec; scope: Scope }) {
  const shown = shownPart(spec, scope);
  const m = spec.parts[shown].material;
  const spread = across(spec, scope, (p) => spec.parts[p].color.by);
  const by = spread.value;
  const covered = (fieldOf(m)?.color ?? 0) > 0.99; // the pattern brings all the colors
  const setSpread = (v: Spread) => {
    const { setPart } = usePlant.getState();
    for (const p of partsOf(scope)) {
      const s = usePlant.getState().spec.parts[p], main = mainOf(usePlant.getState().spec, p);
      // keep a second color the part already has; otherwise a lighter one
      const second = s.color.by !== "part" && s.color.ramp.length > 1 ? s.color.ramp[s.color.ramp.length - 1] : lighter(main);
      setPart(p, "color", v === "part" ? { by: v as ColorBy } : { by: v as ColorBy, ramp: [main, second] });
    }
  };
  const chips = scope === "whole" ? CHIP_PARTS.filter(([p]) => p !== "fruit" || spec.parts.fruit.shape.count > 0) : [[scope, "Main"] as [PartName, string]];
  return (
    <Module title="Color" mixed={spread.mixed}>
      <div className="ss-colors">
        {chips.map(([p, label]) => <ColorField key={p} label={label} value={mainOf(spec, p)} onChange={(c) => setMain(p, c)} />)}
        {scope !== "whole" && by !== "part" && (
          <ColorField label="Second" value={spec.parts[scope].color.ramp[spec.parts[scope].color.ramp.length - 1]} onChange={(c) => setSecond(scope, c)} />
        )}
      </div>
      <PatternColors spec={spec} scope={scope} />
      {!covered && <>
      <h5 className="ss-sub">Color Distribution</h5>
      <Chips value={spread.mixed || !SPREADS.some(([v]) => v === by) ? null : by === "part" ? "solid" : "gradient"}
        options={[["solid", "Solid"], ["gradient", "Gradient"]]} cols={2}
        onPick={(d) => setSpread(d === "solid" ? "part" : by !== "part" && SPREADS.some(([v]) => v === by) ? (by as Spread) : "along")} />
      {!spread.mixed && by !== "part" && SPREADS.some(([v]) => v === by) && (
        <Chips value={by as Spread} options={DIRECTIONS} onPick={setSpread} cols={2} />
      )}
      {!spread.mixed && !SPREADS.some(([v]) => v === by) && <p className="ss-note">This part's colors are set in Advanced.</p>}
      </>}
      <h5 className="ss-sub">Tone</h5>
      {patternCapable(m.type) ? (
        <>
          <Slider label="Saturation" value={m.saturation ?? 1} min={0} max={2} step={0.01} onChange={(saturation) => setMaterial(scope, () => ({ saturation }))} />
          <Slider label="Contrast" value={m.contrast ?? 1} min={0} max={2} step={0.01} onChange={(contrast) => setMaterial(scope, () => ({ contrast }))} />
          <Slider label="Light map" value={m.lightMap ?? 0} min={0} max={1} step={0.01} onChange={(lightMap) => setMaterial(scope, () => ({ lightMap }))} />
          {(m.lightMap ?? 0) > 0 && (
            <Chips value={m.mapColors ?? "own"} options={[["own", "Own colors"], ["heat", "Heat"]]} cols={2} onPick={(mapColors) => setMaterial(scope, () => ({ mapColors }))} />
          )}
        </>
      ) : (
        <p className="ss-note">{STYLE_NAME[m.type]} is on. Set Effect to None to use these.</p>
      )}
    </Module>
  );
}

// ── Pattern ─────────────────────────────────────────────────────────────────────────────────────────────────
// One parametric pattern (scene/field.ts; owner, 2026-12-13, tried on #pattern first): four generators with sliders, and
// what the pattern shows as, several at once. It replaced eight fixed patterns and the Looks.
type NumKey = { [K in keyof FieldSpec]: FieldSpec[K] extends number ? K : never }[keyof FieldSpec];
const TYPES: [FieldType | "none", string][] = [["none", "None"], ["noise", "Noise"], ["wave", "Wave"], ["cells", "Cells"], ["veins", "Veins"]];
const SHAPE: Record<FieldType, string> = { noise: "Ridges", wave: "Rings", cells: "Net", veins: "Net" };
const MAIN: [NumKey, string, number, number, number][] = [["scale", "Scale", 1, FIELD_MAX.scale, 0.1], ["distort", "Distortion", 0, 1, 0.01], ["detail", "Detail", 0, 1, 0.01]];
const MORE: typeof MAIN = [["coverage", "Coverage", 0, 1, 0.01], ["softness", "Softness", 0, 1, 0.01], ["stretch", "Stretch", 0, 1, 0.01], ["layers", "Layers", 1, FIELD_MAX.layers, 0.1], ["random", "Irregular", 0, 1, 0.01], ["direction", "Direction", -90, 90, 1], ["steps", "Color steps", 0, 8, 1], ["seed", "Seed", 0, 100, 1]];
const DRIVES: [NumKey, string][] = [["color", "Color"], ["relief", "Bumps"], ["gloss", "Shine"], ["metal", "Metal"], ["glow", "Glow"], ["holes", "Holes"]];
const tidy = (v: number) => `${Math.round(v * 100) / 100}`;
/** Changes the pattern of every part in the scope that has one. */
const setField = (scope: Scope, patch: (f: FieldSpec) => Partial<FieldSpec>) => {
  for (const p of partsOf(scope)) {
    const { spec, setPart } = usePlant.getState(), f = fieldOf(spec.parts[p].material);
    if (f) setPart(p, "material", { field: { ...f, ...patch(f) } });
  }
};
function PatternModule({ spec, scope }: { spec: PlantSpec; scope: Scope }) {
  const [more, setMore] = useState(false);
  const part = spec.parts[shownPart(spec, scope)], f = fieldOf(part.material);
  const kind = across(spec, scope, (p) => fieldOf(spec.parts[p].material)?.type ?? (isOlder(spec.parts[p]) ? "older" : "none"));
  const pick = (type: FieldType | "none") => {
    for (const p of partsOf(scope)) {
      const now = usePlant.getState().spec, m = now.parts[p].material;
      putField(p, type === "none" ? undefined : { ...(fieldOf(m) ?? freshField(now, p)), type });
    }
  };
  const row = ([k, label, min, max, step]: (typeof MAIN)[number]) => <Slider key={k} label={label} value={f![k]} min={min} max={max} step={step} format={tidy} onChange={(v) => setField(scope, () => ({ [k]: v }))} />;
  return (
    <Module title="Pattern" mixed={kind.mixed}>
      <Chips value={kind.mixed || kind.value === "older" ? null : kind.value} options={TYPES} onPick={pick} cols={5} />
      {!kind.mixed && kind.value === "older" && <p className="ss-note">Pick a pattern to replace the old one.</p>}
      {f && (
        <>
          <Slider label={SHAPE[f.type]} value={f.shape} min={0} max={1} step={0.01} format={tidy} onChange={(shape) => setField(scope, () => ({ shape }))} />
          {MAIN.map(row)}
          {more && MORE.filter(([k]) => k !== "stretch" || f.type !== "veins").map(row)}
          <button type="button" className="ss-ghost" aria-expanded={more} onClick={() => setMore(!more)}>{more ? "Less" : "More"}</button>
          <h5 className="ss-sub">Shows as</h5>
          <div className="ss-chips" style={{ gridTemplateColumns: "repeat(3, 1fr)" }}>
            {DRIVES.map(([k, label]) => <button key={k} type="button" className={f[k] > 0 ? "on" : ""} aria-pressed={f[k] > 0} onClick={() => setField(scope, () => ({ [k]: f[k] > 0 ? 0 : k === "color" ? 1 : 0.6 }))}>{label}</button>)}
          </div>
          {DRIVES.filter(([k]) => f[k] > 0).map(([k, label]) => row([k, label, 0.01, 1, 0.01]))}
        </>
      )}
    </Module>
  );
}
/** The pattern's colors after the part's main one (its ground): two to five in all. */
function PatternColors({ spec, scope }: { spec: PlantSpec; scope: Scope }) {
  const f = fieldOf(spec.parts[shownPart(spec, scope)].material);
  if (!f || f.color === 0) return null;
  const n = f.ramp.length;
  return (
    <>
      <h5 className="ss-sub">Pattern colors</h5>
      <div className="ss-ramp">
        {f.ramp.slice(1).map((c, i) => <input key={i} type="color" aria-label={`Pattern color ${i + 1}`} value={c} onChange={(e) => { const hex = e.target.value; setField(scope, (x) => ({ ramp: x.ramp.map((y, k) => (k === i + 1 ? hex : y)) })); }} />)}
        <button type="button" className="ss-ghost" aria-label="Add a color" disabled={n > 4} onClick={() => setField(scope, (x) => (x.ramp.length > 4 ? {} : { ramp: [...x.ramp, lighter(x.ramp[x.ramp.length - 1])] }))}>+</button>
        <button type="button" className="ss-ghost" aria-label="Remove the last color" disabled={n < 3} onClick={() => setField(scope, (x) => (x.ramp.length < 3 ? {} : { ramp: x.ramp.slice(0, -1) }))}>−</button>
      </div>
    </>
  );
}
// Effects by parameters (owner, 2026-12-10, "Styling by parameters", last step): the six effect shaders were
// mixes of things the panel now has as sliders. Their names are a Start from row that sets those sliders on a
// Natural part (the Light, Tone and Edge values they need, the rest back to neutral). A part still drawn by an
// effect shader (an older flower, or Advanced) says so; picking a start converts it.
const FX_RESET: Partial<MaterialSpec> = { edgeFade: 0, outline: 0, grain: 0, glitchFx: 0, glow: 0, sheen: 0, iridescence: 0, lightMap: 0, mapColors: "own", saturation: 1, contrast: 1 };
const FX_PRESETS: [string, (m: MaterialSpec) => Partial<MaterialSpec>][] = [
  ["Soft Haze", () => ({ edgeFade: 0.6, glow: 0.25, iridescence: 0.5, saturation: 0.8, contrast: 0.7, gloss: 0.9 })],
  ["Frosted Grain", () => ({ grain: 0.6, edgeFade: 0.45, saturation: 0.7, gloss: 1 })],
  ["Aura", () => ({ glow: 0.55, sheen: 0.8, sheenColor: "#ffffff", lightMap: 0.6, edgeFade: 0.3 })],
  ["Thermal", () => ({ lightMap: 1, mapColors: "heat", glow: 0.3 })],
  ["Glitch", () => ({ glitchFx: 0.7, saturation: 0.3, contrast: 1.5, grain: 0.3 })],
  ["Video Synth", (m) => ({ glitchFx: 0.35, glow: 0.6, lightMap: 0.6, mapColors: "heat", field: { ...(m.field ?? FIELD_DEFAULT), type: "wave", shape: 0, direction: 90, scale: 8 } })],
];
function EffectControls({ spec, scope }: { spec: PlantSpec; scope: Scope }) {
  const ef = choiceAcross(spec, scope, "effect");
  return (
    <>
      {!ef.mixed && ef.value !== "none" && <p className="ss-note">{STYLE_NAME[ef.value]} is on. Pick an effect below to change it with sliders.</p>}
      <div className="ss-start">
        <span>Effects</span>
        {FX_PRESETS.map(([name, p]) => (
          <button key={name} type="button" onClick={() => setMaterial(scope, (x) => ({ ...writeChoice(x, { effect: "none" }), ...FX_RESET, ...p(x) }))}>{name}</button>
        ))}
        <button type="button" onClick={() => setMaterial(scope, (x) => ({ ...writeChoice(x, { effect: "none" }), ...FX_RESET }))}>None</button>
      </div>
    </>
  );
}

// ── Texture ─────────────────────────────────────────────────────────────────────────────────────────────────
// Texture 质感 (owner, 2026-12-15: "every surface is smooth"): one click for a raised surface (scene/surfaceTexture.ts),
// on top of the colors and the Pattern. A part never set shows its light default.
const TEXTURES: [TextureType, string][] = [["none", "Smooth"], ["fine", "Fine"], ["wrinkled", "Wrinkled"], ["dimpled", "Dimpled"], ["pebbled", "Pebbled"], ["scaly", "Scaly"], ["cracked", "Cracked"]];
function TextureModule({ spec, scope }: { spec: PlantSpec; scope: Scope }) {
  const t = across(spec, scope, (p) => textureOf(spec.parts[p].material, p)?.type ?? "none");
  const shown = shownPart(spec, scope), cur = textureOf(spec.parts[shown].material, shown);
  const set = (patch: (t: TextureSpec, p: PartName) => TextureSpec) => {
    const { setPart } = usePlant.getState();
    for (const p of partsOf(scope)) {
      const m = usePlant.getState().spec.parts[p].material;
      setPart(p, "material", { texture: patch(textureOf(m, p) ?? { type: "none", amount: 0.5, scale: 6 }, p) });
    }
  };
  const pick = (type: TextureType) => set((x) => (type === "none" ? { ...x, type } : { type, ...TEXTURE_START[type] }));
  const natural = spec.parts[shown].material.type === "natural" || spec.parts[shown].material.type === "pearl";
  return (
    <Module title="Texture" mixed={t.mixed}>
      <Chips value={t.mixed ? null : t.value} options={TEXTURES} onPick={pick} cols={4} />
      {!natural && <p className="ss-note">This part uses {STYLE_NAME[spec.parts[shown].material.type]}: Texture shows with Natural or Pearl.</p>}
      {cur && cur.type !== "none" && (
        <>
          <Slider label="Depth" value={cur.amount} min={0} max={1} step={0.01} onChange={(amount) => set((x) => ({ ...x, amount }))} />
          <Slider label="Size" value={18 - cur.scale} min={2} max={16} step={0.1} onChange={(v) => set((x) => ({ ...x, scale: 18 - v }))} />
        </>
      )}
    </Module>
  );
}

/** Pattern, Color, then Surface (its rarer sliders, starts and effects under More), for the whole plant or one part. */
/** `show`: "color" = Color only (always shown); "advanced" = Pattern, Surface and Texture (under Advanced, a part picked;
 *  owner 2026-12-16: "every Styling slider but Color and the balls is Advanced, and not there at first"). */
export default function SimpleStyle({ scope, show }: { scope: Scope; show: "color" | "advanced" }) {
  const spec = usePlant((s) => s.spec);
  return (
    <div className="ss">
      {show === "color" ? <ColorModule spec={spec} scope={scope} /> : <>
        <PatternModule spec={spec} scope={scope} />
        <SurfaceModule spec={spec} scope={scope} />
        <TextureModule spec={spec} scope={scope} />
      </>}
    </div>
  );
}
