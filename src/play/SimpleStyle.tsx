// Simple Styling for players (owner, 2026-12-10: "Styling is too complex; how can every player still make their
// own plant easily?"). Four questions instead of 16 materials and 54 patterns, after a design review that sorts
// styling by how it is drawn (docs/DECISIONS.md "Styling in four modules"):
//   Surface   how it takes light: Matte · Glossy · Metal · Glass · Velvet · Iridescent · Translucent · Pearl
//   Color     a palette for the whole plant, one chip per part, and how color spreads (Solid · Gradient · …)
//   Rendering how it is drawn: Realistic · Illustration · Print · Digital · Effects
//   Texture   one of 8 patterns, applied as Color · Relief · Glow · Cutout (Lines on drawn looks)
// Nothing new underneath: every control writes the same MaterialSpec / ColorSpec / shape color the full editor
// (Advanced) writes, so old flowers, Lab recipes and the garden are unchanged. With Whole picked, a control sets
// every part; with a part picked, only that part. Values are read from the picked part (Whole: the petals, or the
// leaves on a plant without petals).
import { usePlant } from "../state/store";
import { PART_SECTIONS } from "../ui/Panel";
import { Slider } from "../ui/controls";
import { STYLE_NAME } from "../ui/styleNames";
import type { ColorBy, ColorSpec, MaterialSpec, MaterialType, PartName, PatternType, PlantSpec } from "../plant/spec";
import { TEX_INPUT_DEFAULT } from "../plant/spec";

type Scope = PartName | "whole";
const ALL: PartName[] = PART_SECTIONS.map((s) => s.part);
const partsOf = (scope: Scope) => (scope === "whole" ? ALL : [scope]);
/** The part whose values the controls show. */
function shownPart(spec: PlantSpec, scope: Scope): PartName {
  if (scope !== "whole") return scope;
  return spec.parts.petals.shape.count > 0 && spec.architecture.mode !== "none" ? "petals" : "leaves";
}
const setMaterial = (scope: Scope, patch: (m: MaterialSpec) => Partial<MaterialSpec>) => {
  const { setPart } = usePlant.getState();
  for (const p of partsOf(scope)) setPart(p, "material", patch(usePlant.getState().spec.parts[p].material));
};

function Chips<T extends string>({ value, options, onPick, cols }: { value: T | null; options: [T, string][]; onPick: (v: T) => void; cols?: number }) {
  return (
    <div className="ss-chips" style={cols ? { gridTemplateColumns: `repeat(${cols}, 1fr)` } : undefined}>
      {options.map(([v, label]) => (
        <button key={v} type="button" className={v === value ? "on" : ""} aria-pressed={v === value} onClick={() => onPick(v)}>{label}</button>
      ))}
    </div>
  );
}

function Module({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="ss-mod">
      <h4>{title}</h4>
      {children}
    </section>
  );
}

// ── Surface ─────────────────────────────────────────────────────────────────────────────────────────────────
type Surface = "matte" | "glossy" | "metal" | "glass" | "velvet" | "iridescent" | "translucent" | "pearl";
const SURFACES: [Surface, string][] = [
  ["matte", "Matte"], ["glossy", "Glossy"], ["metal", "Metal"], ["glass", "Glass"],
  ["velvet", "Velvet"], ["iridescent", "Iridescent"], ["translucent", "Translucent"], ["pearl", "Pearl"],
];
const SPECIAL: MaterialType[] = ["dream", "frost", "aura", "heat", "glitch", "hydra"];
function surfaceOf(m: MaterialSpec): Surface | null {
  if (m.type === "pearl") return "pearl";
  if (SPECIAL.includes(m.type)) return null;
  if ((m.glass ?? 0) > 0.3) return "glass";
  if ((m.metal ?? 0) > 0.3) return "metal";
  if (m.iridescence > 0.3) return "iridescent";
  if (m.sheen > 0.3) return "velvet";
  if (m.translucency > 0.45) return "translucent";
  if (m.gloss !== undefined && m.gloss < 0.4) return "glossy";
  return "matte";
}
/** Each surface sets a few settings to a preset and leaves the rest alone. */
function surfacePatch(s: Surface, m: MaterialSpec): Partial<MaterialSpec> {
  if (s === "pearl") return { type: "pearl" };
  // a drawn look keeps drawing; the surface is the Natural shading under it. Pearl and Special go back to Natural.
  const type: MaterialType = m.type === "pearl" || SPECIAL.includes(m.type) ? "natural" : m.type;
  const base = { type, metal: 0, glass: 0, iridescence: 0, sheen: 0, translucency: Math.min(m.translucency, 0.35) };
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
  const s = surfaceOf(m);
  const sl = s ? SURFACE_SLIDER[s] : undefined;
  return (
    <Module title="Surface">
      <Chips value={s} options={SURFACES} cols={4} onPick={(v) => setMaterial(scope, (x) => surfacePatch(v, x))} />
      {sl && <Slider label={sl.label} value={sl.get(m)} min={s === "glass" || s === "metal" || s === "glossy" ? 0.3 : 0.2} max={1} step={0.01} onChange={(v) => setMaterial(scope, () => sl.set(v))} />}
      {!s && <p className="ss-note">This special look has its own surface. Pick one to go back to Realistic.</p>}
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
type Spread = "part" | "along" | "up" | "facing" | "noise" | "texture";
// named by what the two colors do on the part
const SPREADS: [Spread, string][] = [["part", "Solid"], ["along", "Base to tip"], ["up", "Bottom to top"], ["facing", "Center to rim"], ["noise", "Blotchy"], ["texture", "Patterned"]];
// Color by texture (the shared texture engine): which texture spreads the two colors
type ColorTex = "spots" | "stripes" | "veins" | "marble" | "cells" | "camouflage";
const COLOR_TEXTURES: [ColorTex, string][] = [["spots", "Spots"], ["stripes", "Stripes"], ["veins", "Veins"], ["marble", "Marble"], ["cells", "Cells"], ["camouflage", "Camo"]];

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
  const by = spec.parts[shown].color.by;
  const setSpread = (v: Spread) => {
    const { setPart } = usePlant.getState();
    for (const p of partsOf(scope)) {
      const s = usePlant.getState().spec.parts[p], main = mainOf(usePlant.getState().spec, p);
      // keep a second color the part already has; otherwise a lighter one
      const second = s.color.by !== "part" && s.color.ramp.length > 1 ? s.color.ramp[s.color.ramp.length - 1] : lighter(main);
      const texture = v === "texture" && !s.color.texture ? { texture: { tex: "spots" as const, scale: 6, flow: 0 } } : {};
      setPart(p, "color", v === "part" ? { by: v as ColorBy } : { by: v as ColorBy, ramp: [main, second], ...texture });
    }
  };
  const colorTex = spec.parts[shown].color.texture;
  const setColorTex = (patch: Partial<NonNullable<ColorSpec["texture"]>>) => {
    for (const p of partsOf(scope)) {
      const c = usePlant.getState().spec.parts[p].color;
      if (c.by === "texture") usePlant.getState().setPart(p, "color", { texture: { ...(c.texture ?? { tex: "spots", scale: 6, flow: 0 }), ...patch } });
    }
  };
  const chips = scope === "whole" ? CHIP_PARTS.filter(([p]) => p !== "fruit" || spec.parts.fruit.shape.count > 0) : [[scope, "Main"] as [PartName, string]];
  return (
    <Module title="Color">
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
      <Chips value={SPREADS.some(([v]) => v === by) ? (by as Spread) : null} options={SPREADS} onPick={setSpread} cols={3} />
      {by === "texture" && (
        <>
          <Chips value={COLOR_TEXTURES.some(([v]) => v === colorTex?.tex) ? (colorTex!.tex as ColorTex) : null} options={COLOR_TEXTURES} onPick={(tex) => setColorTex({ tex })} cols={3} />
          <Slider label="Scale" value={colorTex?.scale ?? 6} min={1} max={20} step={0.5} onChange={(scale) => setColorTex({ scale })} />
        </>
      )}
      <button type="button" className="ss-ghost" onClick={() => shuffleColors(scope)}>Shuffle colors</button>
    </Module>
  );
}

// ── Rendering ───────────────────────────────────────────────────────────────────────────────────────────────
type Group = "realistic" | "illustration" | "print" | "digital" | "special";
const v = (types: MaterialType[]) => types.map((t) => [t, STYLE_NAME[t]] as [MaterialType, string]);
const GROUPS: [Group, string, [MaterialType, string][]][] = [
  ["realistic", "Realistic", []],
  ["illustration", "Illustration", v(["paint", "ink", "toon", "airbrush"])],
  ["print", "Print", v(["halftone", "dither"])],
  ["digital", "Digital", v(["pixel", "ps1"])],
  ["special", "Effects", v(["dream", "frost", "aura", "heat", "glitch", "hydra"])],
];
const groupOf = (t: MaterialType): Group => GROUPS.find(([, , v]) => v.some(([x]) => x === t))?.[0] ?? "realistic";
function RenderingModule({ spec, scope }: { spec: PlantSpec; scope: Scope }) {
  const m = spec.parts[shownPart(spec, scope)].material;
  const g = groupOf(m.type);
  const variants = GROUPS.find(([x]) => x === g)![2];
  // Realistic draws the texture as a Pattern, the other looks as an Input: the texture moves across with the look
  const setType = (type: MaterialType) => setMaterial(scope, (x) => {
    const was = usesPattern(x), now = type === "natural";
    if (was === now) return { type };
    const t = textureOf(x);
    if (t.tex === "none") return { type };
    if (now) {
      const a = t.apply === "lines" ? "color" : t.apply;
      return {
        type,
        input: { ...(x.input ?? TEX_INPUT_DEFAULT), tex: "none" },
        pattern: { ...x.pattern, type: t.tex, scale: t.scale, amount: a === "color" || a === "glow" ? t.amount : 0, glow: a === "glow" ? t.amount : 0, bump: 0, holes: 0 },
      };
    }
    const use = t.apply === "glow" ? "glow" : "color";
    return { type, input: { ...(x.input ?? TEX_INPUT_DEFAULT), tex: t.tex, use, amount: t.amount, scale: t.scale }, pattern: { ...x.pattern, type: "none" } };
  });
  const look = (patch: Partial<MaterialSpec["look"]>) => setMaterial(scope, (x) => ({ look: { ...x.look, ...patch } }));
  const t = m.type;
  return (
    <Module title="Rendering">
      <Chips value={g} options={GROUPS.map(([v, l]) => [v, l] as [Group, string])} cols={3}
        onPick={(v) => setType(v === "realistic" ? (t === "pearl" ? "pearl" : "natural") : GROUPS.find(([x]) => x === v)![2][0][0])} />
      {variants.length > 0 && <Chips value={t} options={variants} cols={variants.length > 4 ? 3 : variants.length === 4 ? 2 : variants.length} onPick={setType} />}
      {(t === "halftone" || t === "dither" || t === "pixel") && (
        <Slider label={t === "pixel" ? "Pixel size" : t === "halftone" ? "Dot size" : "Grain size"} value={m.look.size} min={2} max={24} step={1} onChange={(size) => look({ size })} />
      )}
      {(t === "paint" || t === "ink" || t === "toon") && (
        <Slider label="Bands" value={m.look.levels} min={2} max={t === "toon" ? 4 : 12} step={1} onChange={(levels) => look({ levels })} />
      )}
      {(t === "ink" || t === "toon") && <Slider label="Outline" value={m.look.outline} min={0} max={1} step={0.01} onChange={(outline) => look({ outline })} />}
    </Module>
  );
}

// ── Texture ─────────────────────────────────────────────────────────────────────────────────────────────────
const TEXTURES: [PatternType | "none", string][] = [
  ["none", "None"], ["spots", "Spots"], ["stripes", "Stripes"], ["veins", "Veins"], ["marble", "Marble"],
  ["cells", "Cells"], ["dots", "Dots"], ["wood", "Wood grain"], ["noise", "Blotches"],
];
type Apply = "color" | "relief" | "glow" | "cutout" | "lines";
/** Realistic surfaces draw the texture as a Pattern (color, relief, glow, cut out); other looks read it as an
 *  Input (color, glow, contour lines). */
const usesPattern = (m: MaterialSpec) => m.type === "natural";
function textureOf(m: MaterialSpec): { tex: PatternType | "none"; apply: Apply; amount: number; scale: number } {
  if (usesPattern(m)) {
    const p = m.pattern;
    const apply: Apply = p.holes > 0.05 ? "cutout" : p.glow > 0.05 ? "glow" : p.bump > 0.05 && p.amount < 0.05 ? "relief" : "color";
    const amount = apply === "cutout" ? p.holes : apply === "glow" ? p.glow : apply === "relief" ? p.bump : p.amount;
    return { tex: p.type, apply, amount, scale: p.scale };
  }
  const i = m.input ?? TEX_INPUT_DEFAULT;
  const apply: Apply = i.use === "glow" ? "glow" : i.use === "lines" ? "lines" : "color";
  return { tex: i.tex === "along" || i.tex === "up" ? "none" : i.tex, apply, amount: i.amount, scale: i.scale };
}
function setTexture(scope: Scope, next: { tex?: PatternType | "none"; apply?: Apply; amount?: number; scale?: number }) {
  setMaterial(scope, (m) => {
    const cur = textureOf(m);
    const tex = next.tex ?? cur.tex, apply = next.apply ?? cur.apply, amount = next.amount ?? (next.tex && cur.tex === "none" ? 0.8 : cur.amount), scale = next.scale ?? cur.scale;
    if (usesPattern(m)) {
      const a = apply === "lines" ? "color" : apply;
      return {
        pattern: {
          ...m.pattern, type: tex, scale,
          amount: a === "color" || a === "glow" ? amount : 0,
          bump: a === "relief" ? amount : a === "color" ? Math.min(m.pattern.bump, 0.3) : 0,
          glow: a === "glow" ? amount : 0,
          holes: a === "cutout" ? amount : 0,
        },
      };
    }
    const use = apply === "glow" ? "glow" : apply === "lines" ? "lines" : "color";
    return { input: { ...(m.input ?? TEX_INPUT_DEFAULT), tex: tex === "none" ? "none" : tex, use, amount, scale } };
  });
}
function TextureModule({ spec, scope }: { spec: PlantSpec; scope: Scope }) {
  const m = spec.parts[shownPart(spec, scope)].material;
  const t = textureOf(m);
  const applies: [Apply, string][] = usesPattern(m)
    ? [["color", "Color"], ["relief", "Bumps"], ["glow", "Glow"], ["cutout", "Holes"]]
    : [["color", "Color"], ["glow", "Glow"], ["lines", "Contours"]];
  const known = TEXTURES.some(([v]) => v === t.tex);
  return (
    <Module title="Texture">
      <Chips value={known ? t.tex : null} options={TEXTURES} cols={3} onPick={(tex) => setTexture(scope, { tex })} />
      {!known && <p className="ss-note">A pattern set in Advanced is on this part.</p>}
      {t.tex !== "none" && (
        <>
          <Chips value={t.apply} options={applies} cols={applies.length} onPick={(apply) => setTexture(scope, { apply })} />
          <Slider label="Amount" value={t.amount} min={0} max={1} step={0.01} onChange={(amount) => setTexture(scope, { amount })} />
          <Slider label="Scale" value={t.scale} min={1} max={40} step={0.5} onChange={(scale) => setTexture(scope, { scale })} />
        </>
      )}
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
