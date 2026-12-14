// Styling → Variation (owner, 2026-12-13; replaces the Randomizer and the Looks): how far from the plant as it is, what stays,
// and six results to pick from. Below one half only numbers move; above it the pattern, the palette and the surface may change too.
import { useEffect, useState } from "react";
import { create } from "zustand";
import { Slider } from "../ui/controls";
import { PART_SECTIONS } from "../ui/Panel";
import { usePlant } from "../state/store";
import { DEFAULT_SPEC, type PartName } from "../plant/spec";
import { vary, type Lock, type Style } from "../pattern/randomField";
import type { Recipe } from "../lab/labStore";
import { useLookPictures } from "./Thumbs";
import { backTo, keepStyling, putStyle, styleOf, type Kept } from "./patternStyle";

type Keep = "pattern" | "color" | "surface";
const KEEP: [Keep, string][] = [["pattern", "Pattern"], ["color", "Color"], ["surface", "Surface"]];
const useVariation = create<{ amount: number; keep: Keep[]; past: Kept[] }>(() => ({ amount: 0.7, keep: [], past: [] }));
const locksOf = (keep: Keep[]): Lock[] => keep.flatMap((k): Lock[] => (k === "pattern" ? ["pattern", "drives"] : [k]));
const ALL = PART_SECTIONS.map((s) => s.part);
const NAME = { noise: "Noise", wave: "Wave", cells: "Cells", veins: "Veins" };

function put(parts: PartName[], s: Style) {
  const { amount, keep } = useVariation.getState();
  putStyle(parts, s, amount, keep.includes("color"));
}
/** Runs a change that Undo takes back as one step. */
function step(change: () => void) {
  const before = keepStyling();
  change();
  useVariation.setState((s) => ({ past: [...s.past.slice(-19), before] }));
}
const draw = (p: PartName) => { const { amount, keep } = useVariation.getState(); return vary(styleOf(usePlant.getState().spec, p), amount, locksOf(keep)); };

/** The part left out = the whole plant is picked. */
export function VariationHead({ part, name }: { part?: PartName; name?: string }) {
  const { amount, keep, past } = useVariation();
  useEffect(() => useVariation.setState({ past: [] }), []); // another flower: nothing to go back to
  return (
    <div className="ed-style-rand">
      <h4>Variation</h4>
      <Slider label="How different" value={amount} min={0.05} max={1} step={0.01} format={(v) => `${Math.round(v * 100)}%`} onChange={(v) => useVariation.setState({ amount: v })} />
      <div className="ed-rand-row">
        <button type="button" className="ed-rand" title="A different pattern on every part" onClick={() => step(() => ALL.forEach((p) => put([p], draw(p))))}>Mix parts</button>
        <button type="button" className="ed-rand" title="One pattern on the whole plant" onClick={() => step(() => put(ALL, draw("petals")))}>Whole plant</button>
        {part && <button type="button" className="ed-rand" title="Only the picked part" onClick={() => step(() => put([part], draw(part)))}>{name}</button>}
      </div>
      <div className="ed-locks" role="group" aria-label="Keep when varying">
        <span>Keep</span>
        {KEEP.map(([k, label]) => (
          <button key={k} type="button" aria-pressed={keep.includes(k)} className={keep.includes(k) ? "on" : ""}
            onClick={() => useVariation.setState((s) => ({ keep: s.keep.includes(k) ? s.keep.filter((x) => x !== k) : [...s.keep, k] }))}>{label}</button>
        ))}
        <button type="button" disabled={!past.length} onClick={() => { backTo(past[past.length - 1]); useVariation.setState({ past: past.slice(0, -1) }); }}>Undo</button>
      </div>
    </div>
  );
}

const recipeOf = (s: Style): Recipe => {
  const d = DEFAULT_SPEC.parts.petals;
  return { name: NAME[s.field.type], a: { color: d.color, material: { ...d.material, ...s.surface, type: "natural", field: s.field } }, mix: d.mix };
};
export function VariationTiles({ part }: { part?: PartName }) {
  const { amount, keep } = useVariation();
  const [roll, setRoll] = useState(0);
  const [six, setSix] = useState<{ style: Style; recipe: Recipe }[]>([]);
  useEffect(() => { // once the slider rests
    const t = setTimeout(() => setSix(Array.from({ length: 6 }, () => { const style = draw(part ?? "petals"); return { style, recipe: recipeOf(style) }; })), 250);
    return () => clearTimeout(t);
  }, [amount, keep, part, roll]);
  const { pictures, baker } = useLookPictures(six.map((x) => x.recipe));
  return (
    <section className="ss-mod">
      <div className="ed-recipes">
        {six.map(({ style, recipe }, k) => (
          <button key={k} type="button" className="pl-recipe" title={recipe.name} aria-label={`${recipe.name} pattern`} onClick={() => step(() => put(part ? [part] : ALL, style))}>
            {pictures[k] ? <img src={pictures[k]} alt="" /> : <i />}
          </button>
        ))}
        {baker}
      </div>
      <button type="button" className="ss-ghost" onClick={() => setRoll((r) => r + 1)}>Six more</button>
    </section>
  );
}
