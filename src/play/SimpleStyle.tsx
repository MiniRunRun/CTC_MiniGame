// Consolidated (owner, 2026-12-10, the professor's review "merge Styling that works the same way"): Color (palette,
// part colors, Color Distribution: Solid or Gradient with a direction; Tone: Saturation, Contrast, Light map),
// Surface (Light sliders; Edge: fade, outline, grain) and Surface (material, Pattern: Organic ·
// Linear · Noise with Scale · Density · Intensity, Effect). Rendering is no longer per plant: one setting for every
// plant (scene/renderStyle.ts, RenderSwitch). The rest stays in Advanced.
//
// Simple Styling for players (owner, 2026-12-10: "Styling is too complex; how can every player still make their
// own plant easily?"). Four questions instead of 16 materials and 54 patterns, after a design review that sorts
// styling by how it is drawn (docs/DECISIONS.md "Styling in four modules"):
//   Surface            how it takes light: Matte · Glossy · Metal · Glass · Velvet · Iridescent · Translucent · Pearl
//   Color              a palette, one chip per part, and how the colors spread (Solid · Base to tip · …)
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
import type { ColorBy, MaterialSpec, MaterialType, PartName, PatternType, PlantSpec, SimpleChoice } from "../plant/spec";
import { TEX_INPUT_DEFAULT } from "../plant/spec";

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
function SurfaceModule({ spec, scope, children }: { spec: PlantSpec; scope: Scope; children?: React.ReactNode }) {
  const m = spec.parts[shownPart(spec, scope)].material;
  const effect = readChoice(m).effect;
  const render = readChoice(m).render;
  const tx = across(spec, scope, (p) => readChoice(spec.parts[p].material).tex.tex);
  const light = across(spec, scope, (p) => { const x = spec.parts[p].material; return LIGHT.map((l) => Math.round(l.get(x) * 100)).join(); });
  const pearl = m.type === "pearl";
  const slide = (l: (typeof LIGHT)[number], v: number) => setMaterial(scope, (x) => ({ ...(x.type === "pearl" ? writeChoice(x, { surface: surfaceOfParams(x) }) : {}), ...l.set(v, x) }));
  return (
    <Module title="Surface" mixed={light.mixed || tx.mixed}>
      <h5 className="ss-sub">Light</h5>
      {effect === "none" && LIGHT.map((l) => (
        <Slider key={l.key} label={l.label} value={l.get(m)} min={0} max={1} step={0.01} onChange={(v) => slide(l, v)} />
      ))}
      {effect === "none" && pearl && <p className="ss-note">Pearl draws its own light. Move a slider to go back to these.</p>}
      {effect === "none" && render !== "natural" && <p className="ss-note">This part has its own rendering ({STYLE_NAME[render]}, set in Advanced).</p>}
      {effect !== "none" && <p className="ss-note">{STYLE_NAME[effect]} draws its own light. Set Effect to None to use these; your settings come back.</p>}
      {patternCapable(m.type) && (
        <>
          <h5 className="ss-sub">Edge</h5>
          <Slider label="Edge fade" value={m.edgeFade ?? 0} min={0} max={1} step={0.01} onChange={(edgeFade) => setMaterial(scope, () => ({ edgeFade }))} />
          <Slider label="Outline" value={m.outline ?? 0} min={0} max={1} step={0.01} onChange={(outline) => setMaterial(scope, () => ({ outline }))} />
          <Slider label="Grain" value={m.grain ?? 0} min={0} max={1} step={0.01} onChange={(grain) => setMaterial(scope, () => ({ grain }))} />
          <Slider label="Glitch" value={m.glitchFx ?? 0} min={0} max={1} step={0.01} onChange={(glitchFx) => setMaterial(scope, () => ({ glitchFx }))} />
        </>
      )}
      <div className="ss-start">
        <span>Start from</span>
        {SURFACES.map(([v, label]) => (
          <button key={v} type="button" disabled={effect !== "none"} onClick={() => choose(scope, { surface: v })}>{label}</button>
        ))}
      </div>
      {children}
    </Module>
  );
}

// ── Color ───────────────────────────────────────────────────────────────────────────────────────────────────
/** Palettes: for each part, its main color and a second one (used when the color spreads as a gradient). */
type Pal = Record<"petals" | "center" | "leaves" | "stem" | "sepals" | "fruit", [string, string]>;
const PALETTES: [string, Pal][] = [
  ["Garden", { petals: ["#e85d8a", "#ffd0dc"], center: ["#f2c14e", "#8a5a12"], leaves: ["#4f8a3a", "#a8d18a"], stem: ["#3f6b2e", "#7aa35a"], sepals: ["#5c8f3f", "#b6d69a"], fruit: ["#d8322a", "#f2b134"] }],
  ["Sunset", { petals: ["#ff7a45", "#ffd36e"], center: ["#7a2e4a", "#ff9a5a"], leaves: ["#6b7a3a", "#d9a441"], stem: ["#5a4a2a", "#a0703a"], sepals: ["#8a6a3a", "#e0a060"], fruit: ["#e04a2a", "#ffc04a"] }],
  ["Pastel", { petals: ["#f6c6d8", "#c9c3f2"], center: ["#fbe7a1", "#f6c6a0"], leaves: ["#b8e0c2", "#e6f4d8"], stem: ["#a6cfb0", "#d6ecd0"], sepals: ["#c4e3c8", "#eef7e6"], fruit: ["#f4b6b6", "#fbe0c0"] }],
  ["Forest", { petals: ["#e8e2c8", "#9fb88a"], center: ["#6a4a2a", "#c8a060"], leaves: ["#1f4a2a", "#5a8a4a"], stem: ["#3a2e1e", "#6a5a3a"], sepals: ["#2e5a32", "#7aa060"], fruit: ["#5a1e2e", "#a04a4a"] }],
  ["Ocean", { petals: ["#3a7bd5", "#9ee6f0"], center: ["#f0e6c8", "#3a7bd5"], leaves: ["#1e6a6a", "#7ad0c0"], stem: ["#1e4a5a", "#4a8a9a"], sepals: ["#2a7a8a", "#a0e0e0"], fruit: ["#f08a6a", "#ffd0a0"] }],
  ["Autumn", { petals: ["#c8501e", "#f0b040"], center: ["#4a2a1a", "#a0602a"], leaves: ["#a04a1e", "#e8a030"], stem: ["#5a3a1e", "#8a5a2e"], sepals: ["#8a5a1e", "#d0903a"], fruit: ["#8a1e1e", "#e06a2a"] }],
  ["Neon", { petals: ["#ff2ea6", "#ffe600"], center: ["#00f0ff", "#7a00ff"], leaves: ["#3cff6a", "#00c0ff"], stem: ["#00ff9c", "#00a0ff"], sepals: ["#a0ff3c", "#00ffd0"], fruit: ["#ff6a00", "#ff00c8"] }],
  ["Mono", { petals: ["#f2f2f2", "#9a9a9a"], center: ["#2a2a2a", "#6a6a6a"], leaves: ["#5a5a5a", "#b0b0b0"], stem: ["#3a3a3a", "#7a7a7a"], sepals: ["#6a6a6a", "#c0c0c0"], fruit: ["#1a1a1a", "#8a8a8a"] }],
];
const CHIP_PARTS: [PartName, string][] = [["petals", "Petals"], ["center", "Center"], ["leaves", "Leaves"], ["stem", "Stem"], ["sepals", "Buds"], ["fruit", "Fruit"]];
// Named by what the two colors do on the part. A pattern of the colors is Texture → Color (one place for patterns;
// Advanced still offers Color By Texture underneath).
type Spread = "part" | "along" | "up" | "facing" | "noise";
const SPREADS: [Spread, string][] = [["part", "Solid"], ["along", "Base to tip"], ["up", "Bottom to top"], ["facing", "Center to rim"], ["noise", "Blotchy"]];
/** Color Distribution: Solid, or a Gradient of the two colors in one direction. */
const DIRECTIONS = SPREADS.filter(([v]) => v !== "part") as [Exclude<Spread, "part">, string][];

/** A part's main color: its Form color when solid, else the first color of its ramp. */
const mainOf = (spec: PlantSpec, p: PartName) => {
  const c = spec.parts[p].color;
  return c.by === "part" ? (spec.parts[p].shape as { color: string }).color : c.ramp[0];
};
function setMain(p: PartName, color: string) {
  const { setPart } = usePlant.getState();
  const c = usePlant.getState().spec.parts[p].color;
  setPart(p, "shape", { color } as never);
  if (c.by !== "part") setPart(p, "color", { ramp: [color, ...c.ramp.slice(1)] });
}
function setSecond(p: PartName, color: string) {
  const c = usePlant.getState().spec.parts[p].color;
  usePlant.getState().setPart(p, "color", { ramp: c.ramp.length > 1 ? [...c.ramp.slice(0, -1), color] : [c.ramp[0], color] });
}
/** Lighter version of a color, for a gradient's second color when the part has none yet. */
function lighter(hex: string): string {
  const n = parseInt(hex.slice(1), 16), mix = (x: number) => Math.round(x + (255 - x) * 0.5);
  return "#" + [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((x) => mix(x).toString(16).padStart(2, "0")).join("");
}
export function applyPalette(pal: Pal, scope: Scope) {
  const { setPart } = usePlant.getState();
  for (const p of partsOf(scope)) {
    const [a, b] = pal[p as keyof Pal] ?? pal.leaves;
    setPart(p, "shape", { color: a } as never);
    if (usePlant.getState().spec.parts[p].color.by !== "part") setPart(p, "color", { ramp: [a, b] });
  }
}
export const shuffleColors = (scope: Scope) => applyPalette(PALETTES[Math.floor(Math.random() * PALETTES.length)][1], scope);

function ColorModule({ spec, scope }: { spec: PlantSpec; scope: Scope }) {
  const shown = shownPart(spec, scope);
  const m = spec.parts[shown].material;
  const spread = across(spec, scope, (p) => spec.parts[p].color.by);
  const by = spread.value;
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
      <div className="ss-palettes">
        {PALETTES.map(([name, pal]) => (
          <button key={name} type="button" title={name} onClick={() => applyPalette(pal, scope)}>
            <i style={{ background: `linear-gradient(90deg, ${pal.petals[0]} 0 25%, ${pal.center[0]} 25% 50%, ${pal.leaves[0]} 50% 75%, ${pal.stem[0]} 75%)` }} />
            <span>{name}</span>
          </button>
        ))}
      </div>
      <div className="ss-swatches">
        {chips.map(([p, label]) => (
          <label key={p} className="ss-swatch">
            <input type="color" value={mainOf(spec, p)} onChange={(e) => setMain(p, e.target.value)} />
            <span>{label}</span>
          </label>
        ))}
        {scope !== "whole" && by !== "part" && (
          <label className="ss-swatch">
            <input type="color" value={spec.parts[scope].color.ramp[spec.parts[scope].color.ramp.length - 1]} onChange={(e) => setSecond(scope, e.target.value)} />
            <span>Second</span>
          </label>
        )}
      </div>
      <h5 className="ss-sub">Color Distribution</h5>
      <Chips value={spread.mixed || !SPREADS.some(([v]) => v === by) ? null : by === "part" ? "solid" : "gradient"}
        options={[["solid", "Solid"], ["gradient", "Gradient"]]} cols={2}
        onPick={(d) => setSpread(d === "solid" ? "part" : by !== "part" && SPREADS.some(([v]) => v === by) ? (by as Spread) : "along")} />
      {!spread.mixed && by !== "part" && SPREADS.some(([v]) => v === by) && (
        <Chips value={by as Spread} options={DIRECTIONS} onPick={setSpread} cols={2} />
      )}
      {!spread.mixed && !SPREADS.some(([v]) => v === by) && <p className="ss-note">This part's colors are set in Advanced.</p>}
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
        <p className="ss-note">{STYLE_NAME[m.type]} draws its own tones. Set Effect to None (or move a Light slider) to use these.</p>
      )}
      <button type="button" className="ss-ghost" onClick={() => shuffleColors(scope)}>Shuffle colors</button>
    </Module>
  );
}

// ── Pattern (in Surface) ────────────────────────────────────────────────────────────────────────────────────
// Eight patterns in three families that work the same way (the professor's review): Organic (Spots, Dots, Cells),
// Linear (Stripes, Veins, Wood grain), Noise (Marble, Blotches). Each has three controls: Scale (how big),
// Density (how much of the part it covers), Intensity (how strongly it shows). How it is applied (Bumps, Glow,
// Holes, Contours) stays in Advanced; a new pattern is applied as color.
type Family = "none" | "organic" | "linear" | "noise";
const FAMILIES: [Family, string, [PatternType, string][]][] = [
  ["none", "None", []],
  ["organic", "Organic", [["spots", "Spots"], ["dots", "Dots"], ["cells", "Cells"]]],
  ["linear", "Linear", [["stripes", "Stripes"], ["veins", "Veins"], ["wood", "Wood"]]],
  ["noise", "Noise", [["marble", "Marble"], ["noise", "Blotches"]]],
];
const familyOf = (t: PatternType | "none"): Family | null => (t === "none" ? "none" : FAMILIES.find(([, , vs]) => vs.some(([x]) => x === t))?.[0] ?? null);
const EFFECT_CHIPS: [Effect, string][] = [["none", "None"], ...EFFECTS.map((e) => [e, STYLE_NAME[e]] as [Effect, string])];
function PatternControls({ spec, scope }: { spec: PlantSpec; scope: Scope }) {
  const m = spec.parts[shownPart(spec, scope)].material;
  const tx = { value: readChoice(m).tex, mixed: across(spec, scope, (p) => readChoice(spec.parts[p].material).tex.tex).mixed };
  const t = tx.value;
  const fam = familyOf(t.tex);
  const variants = FAMILIES.find(([f]) => f === fam)?.[2] ?? [];
  const put = (patch: Partial<Tex>) => setMaterial(scope, (x) => {
    const cur = readChoice(x).tex;
    const next = { ...cur, ...patch };
    if (patch.tex && cur.tex === "none") Object.assign(next, { amount: 0.6, apply: "color" as Apply, density: 0.5 });
    return writeChoice(x, { tex: next });
  });
  const off = t.tex !== "none" && !canApply(m.type, t.apply);
  return (
    <>
      <h5 className="ss-sub">Pattern</h5>
      <Chips value={tx.mixed || fam === null ? null : fam} options={FAMILIES.map(([f, l]) => [f, l] as [Family, string])} cols={4}
        onPick={(f) => put({ tex: f === "none" ? "none" : f === fam ? t.tex : FAMILIES.find(([x]) => x === f)![2][0][0] })} />
      {!tx.mixed && fam === null && <p className="ss-note">A pattern set in Advanced is on this part.</p>}
      {!tx.mixed && variants.length > 0 && <Chips value={t.tex as PatternType} options={variants} cols={variants.length} onPick={(tex) => put({ tex })} />}
      {t.tex !== "none" && (
        <>
          {off && !tx.mixed && <p className="ss-note">This pattern's {t.apply === "relief" ? "bumps" : "holes"} don't show with {STYLE_NAME[m.type]}. They come back when the effect is off.</p>}
          <Slider label="Scale" value={t.scale} min={1} max={40} step={0.5} onChange={(scale) => put({ scale })} />
          {patternCapable(m.type) && <Slider label="Density" value={t.density ?? 0.5} min={0.05} max={1} step={0.01} onChange={(density) => put({ density })} />}
          <Slider label="Intensity" value={t.amount} min={0} max={1} step={0.01} onChange={(amount) => put({ amount })} />
        </>
      )}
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
  ["Video Synth", (m) => ({ glitchFx: 0.35, glow: 0.6, lightMap: 0.6, mapColors: "heat", pattern: { ...m.pattern, type: "stripes", amount: 0.7, scale: 8, flow: 0.6 } })],
];
function EffectControls({ spec, scope }: { spec: PlantSpec; scope: Scope }) {
  const ef = choiceAcross(spec, scope, "effect");
  return (
    <>
      {!ef.mixed && ef.value !== "none" && <p className="ss-note">This part is drawn by the {STYLE_NAME[ef.value]} shader. Pick an effect below to turn it into sliders.</p>}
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

/** Color, then Surface (material, pattern, effect), for the whole plant or one part. */
export default function SimpleStyle({ scope }: { scope: Scope }) {
  const spec = usePlant((s) => s.spec);
  return (
    <div className="ss">
      <ColorModule spec={spec} scope={scope} />
      <SurfaceModule spec={spec} scope={scope}>
        <PatternControls spec={spec} scope={scope} />
        <EffectControls spec={spec} scope={scope} />
      </SurfaceModule>
    </div>
  );
}
