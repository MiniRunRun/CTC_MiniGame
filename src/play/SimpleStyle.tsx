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
    return { tex: p.type, apply, amount, scale: p.scale };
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
  const base = { metal: 0, glass: 0, iridescence: 0, sheen: 0, translucency: Math.min(m.translucency, 0.35) };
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
          ...m.pattern, type: t.tex, scale: t.scale,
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
/** The one slider each surface shows. */
const SURFACE_SLIDER: Partial<Record<Surface, { label: string; get: (m: MaterialSpec) => number; set: (v: number) => Partial<MaterialSpec> }>> = {
  glossy: { label: "Shine", get: (m) => 1 - (m.gloss ?? 0.5), set: (v) => ({ gloss: 1 - v }) },
  metal: { label: "Shine", get: (m) => 1 - (m.gloss ?? 0.5), set: (v) => ({ gloss: 1 - v }) },
  glass: { label: "Clearness", get: (m) => m.glass ?? 0, set: (v) => ({ glass: v }) },
  velvet: { label: "Fuzz", get: (m) => m.sheen, set: (v) => ({ sheen: v }) },
  iridescent: { label: "Rainbow", get: (m) => m.iridescence, set: (v) => ({ iridescence: v }) },
  translucent: { label: "Light through", get: (m) => m.translucency, set: (v) => ({ translucency: v }) },
};
function SurfaceModule({ spec, scope }: { spec: PlantSpec; scope: Scope }) {
  const m = spec.parts[shownPart(spec, scope)].material;
  const s = choiceAcross(spec, scope, "surface");
  const effect = readChoice(m).effect;
  const render = readChoice(m).render;
  const sl = SURFACE_SLIDER[s.value];
  return (
    <Module title="Surface" mixed={s.mixed}>
      <Chips value={s.mixed ? null : s.value} options={SURFACES} cols={4} disabled={effect !== "none"} onPick={(surface) => choose(scope, { surface })} />
      {effect === "none" && sl && !s.mixed && <Slider label={sl.label} value={sl.get(m)} min={s.value === "glass" || s.value === "metal" || s.value === "glossy" ? 0.3 : 0.2} max={1} step={0.01} onChange={(v) => setMaterial(scope, () => sl.set(v))} />}
      {effect !== "none" && <p className="ss-note">{STYLE_NAME[effect]} draws its own surface. Set Effect to None to use these; your surface comes back.</p>}
      {effect === "none" && s.value === "pearl" && render !== "natural" && <p className="ss-note">Pearl shows only with Realistic rendering. It comes back when you pick Realistic.</p>}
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
      <Chips value={!spread.mixed && SPREADS.some(([v]) => v === by) ? (by as Spread) : null} options={SPREADS} onPick={setSpread} cols={3} />
      {!spread.mixed && !SPREADS.some(([v]) => v === by) && <p className="ss-note">This part's colors are set in Advanced.</p>}
      <button type="button" className="ss-ghost" onClick={() => shuffleColors(scope)}>Shuffle colors</button>
    </Module>
  );
}

// ── Rendering ───────────────────────────────────────────────────────────────────────────────────────────────
type Group = "realistic" | "illustration" | "print" | "digital";
const v = (types: MaterialType[]) => types.map((t) => [t, STYLE_NAME[t]] as [MaterialType, string]);
const GROUPS: [Group, string, [MaterialType, string][]][] = [
  ["realistic", "Realistic", []],
  ["illustration", "Illustration", v(["paint", "ink", "toon", "airbrush"])],
  ["print", "Print", v(["halftone", "dither"])],
  ["digital", "Digital", v(["pixel", "ps1"])],
];
const groupOf = (t: MaterialType): Group => GROUPS.find(([, , vs]) => vs.some(([x]) => x === t))?.[0] ?? "realistic";
function RenderingModule({ spec, scope }: { spec: PlantSpec; scope: Scope }) {
  const m = spec.parts[shownPart(spec, scope)].material;
  const r = choiceAcross(spec, scope, "render");
  const effect = readChoice(m).effect;
  const g = groupOf(r.value);
  const variants = GROUPS.find(([x]) => x === g)![2];
  const look = (patch: Partial<MaterialSpec["look"]>) => setMaterial(scope, (x) => ({ look: { ...x.look, ...patch } }));
  const t = r.value, on = effect === "none" && !r.mixed;
  return (
    <Module title="Rendering" mixed={r.mixed}>
      <Chips value={r.mixed ? null : g} options={GROUPS.map(([x, l]) => [x, l] as [Group, string])} cols={4} disabled={effect !== "none"}
        onPick={(x) => choose(scope, { render: x === "realistic" ? "natural" : GROUPS.find(([y]) => y === x)![2][0][0] })} />
      {variants.length > 0 && <Chips value={r.mixed ? null : t} options={variants} cols={variants.length === 4 ? 2 : variants.length} disabled={effect !== "none"} onPick={(render) => choose(scope, { render })} />}
      {on && (t === "halftone" || t === "dither" || t === "pixel") && (
        <Slider label={t === "pixel" ? "Pixel size" : t === "halftone" ? "Dot size" : "Grain size"} value={m.look.size} min={2} max={24} step={1} onChange={(size) => look({ size })} />
      )}
      {on && (t === "paint" || t === "ink" || t === "toon") && (
        <Slider label="Bands" value={m.look.levels} min={2} max={t === "toon" ? 4 : 12} step={1} onChange={(levels) => look({ levels })} />
      )}
      {on && (t === "ink" || t === "toon") && <Slider label="Outline" value={m.look.outline} min={0} max={1} step={0.01} onChange={(outline) => look({ outline })} />}
      {effect !== "none" && <p className="ss-note">{STYLE_NAME[effect]} draws its own shading. Set Effect to None to use these; your rendering comes back.</p>}
    </Module>
  );
}

// ── Texture & Effects ───────────────────────────────────────────────────────────────────────────────────────
const TEXTURES: [PatternType | "none", string][] = [
  ["none", "None"], ["spots", "Spots"], ["stripes", "Stripes"], ["veins", "Veins"], ["marble", "Marble"],
  ["cells", "Cells"], ["dots", "Dots"], ["wood", "Wood grain"], ["noise", "Blotches"],
];
const APPLIES: [Apply, string][] = [["color", "Color"], ["relief", "Bumps"], ["glow", "Glow"], ["cutout", "Holes"], ["lines", "Contours"]];
const EFFECT_CHIPS: [Effect, string][] = [["none", "None"], ...EFFECTS.map((e) => [e, STYLE_NAME[e]] as [Effect, string])];
function TextureModule({ spec, scope }: { spec: PlantSpec; scope: Scope }) {
  const m = spec.parts[shownPart(spec, scope)].material;
  // Mixed = the parts use different textures or uses; their amounts and scales may differ (the sliders show the shown
  // part's and set all)
  const tx = { value: readChoice(m).tex, mixed: across(spec, scope, (p) => { const x = readChoice(spec.parts[p].material).tex; return x.tex === "none" ? "none" : `${x.tex}:${x.apply}`; }).mixed };
  const ef = choiceAcross(spec, scope, "effect");
  const t = tx.value;
  const known = TEXTURES.some(([x]) => x === t.tex);
  const put = (patch: Partial<Tex>) => setMaterial(scope, (x) => {
    const cur = readChoice(x).tex;
    const next = { ...cur, ...patch };
    if (patch.tex && cur.tex === "none") next.amount = 0.8;
    return writeChoice(x, { tex: next });
  });
  const off = t.tex !== "none" && !canApply(m.type, t.apply);
  return (
    <Module title="Texture & Effects" mixed={tx.mixed || ef.mixed}>
      <Chips value={tx.mixed || !known ? null : t.tex} options={TEXTURES} cols={3} onPick={(tex) => put({ tex })} />
      {!tx.mixed && !known && <p className="ss-note">A pattern set in Advanced is on this part.</p>}
      {t.tex !== "none" && (
        <>
          <Chips value={tx.mixed ? null : t.apply} options={APPLIES} cols={3} disabled={(a) => !canApply(m.type, a)} onPick={(apply) => put({ apply })} />
          {off && !tx.mixed && <p className="ss-note">{t.apply === "relief" ? "Bumps" : "Holes"} don't show with {STYLE_NAME[m.type]}. They are kept and come back when the effect is off.</p>}
          <Slider label="Amount" value={t.amount} min={0} max={1} step={0.01} onChange={(amount) => put({ amount })} />
          <Slider label="Scale" value={t.scale} min={1} max={40} step={0.5} onChange={(scale) => put({ scale })} />
        </>
      )}
      <h5 className="ss-sub">Effect</h5>
      <Chips value={ef.mixed ? null : ef.value} options={EFFECT_CHIPS} cols={3} onPick={(effect) => choose(scope, { effect })} />
    </Module>
  );
}

/** The four modules, for the whole plant or one part. */
export default function SimpleStyle({ scope }: { scope: Scope }) {
  const spec = usePlant((s) => s.spec);
  return (
    <div className="ss">
      <SurfaceModule spec={spec} scope={scope} />
      <ColorModule spec={spec} scope={scope} />
      <RenderingModule spec={spec} scope={scope} />
      <TextureModule spec={spec} scope={scope} />
    </div>
  );
}
