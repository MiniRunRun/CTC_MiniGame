// Styling → Variation (owner, 2026-12-13; replaces the Randomizer and the Looks): three strengths, what stays,
// and six results to pick from. Mild · Medium · Wild (owner, 2026-12-14, like the Form Randomizer; pattern/randomField.ts styleAt)
// replaced the "How different" slider: however far it was pulled, a plain texture almost never came up.
import { useEffect, useState } from "react";
import { create } from "zustand";
import { PART_SECTIONS } from "../ui/Panel";
import { usePlant } from "../state/store";
import { DEFAULT_SPEC, type PartName } from "../plant/spec";
import { styleAt, type Level, type Lock, type Style } from "../pattern/randomField";
import { madeLook, recipeOfLook, wildLook } from "../pattern/wildLayer";
import type { Recipe } from "../lab/labStore";
import { useLookPictures } from "./Thumbs";
import { backTo, forgetColors, homeColor, keepStyling, putStyle, styleOf, type Kept } from "./patternStyle";

type Keep = "pattern" | "color" | "surface";
const KEEP: [Keep, string][] = [["pattern", "Pattern"], ["color", "Color"], ["surface", "Surface"]];
const useVariation = create<{ level: Level; mixed: boolean; keep: Keep[]; past: Kept[] }>(() => ({ level: "mild", mixed: false, keep: [], past: [] }));
const LEVELS: [Level, string, string][] = [["mild", "Mild", "Plain: soft tones of its own colors"], ["medium", "Medium", "A clear pattern, colors that go together, or one of the looks made before"], ["wild", "Wild", "Anything"]];
const MADE_SHARE = 0.5; // Medium: share of the clicks that give a look made before (pattern/wildLayer.ts madeLook)
const locksOf = (keep: Keep[]): Lock[] => keep.flatMap((k): Lock[] => (k === "pattern" ? ["pattern", "drives"] : [k]));
const ALL = PART_SECTIONS.map((s) => s.part);
const NAME = { noise: "Noise", wave: "Wave", cells: "Cells", veins: "Veins" };

function put(parts: PartName[], s: Style) {
  const { level, keep } = useVariation.getState();
  putStyle(parts, s, level, keep.includes("color"), "petals");
}
/** Runs a change that Undo takes back as one step. */
function step(change: () => void) {
  const before = keepStyling();
  change();
  useVariation.setState((s) => ({ past: [...s.past.slice(-19), before] }));
}
const draw = (p: PartName) => {
  const { level, keep } = useVariation.getState(), spec = usePlant.getState().spec, s = styleAt(level, styleOf(spec, p), locksOf(keep), homeColor(spec, p));
  // Wild = the Lab's Random, as the Styling Randomizer was before the change (owner, 2026-12-15)
  if (level === "wild") s.look = wildLook(p);
  // Medium: half the time one of the looks made before (the Lab's starters and saved recipes), else a clear pattern
  else if (level === "medium" && Math.random() < MADE_SHARE) s.look = madeLook();
  return s;
};
/** One click: the picked part, or the whole plant in one pattern or a different one on every part. */
const roll = (part: PartName | undefined, level: Level) => {
  useVariation.setState({ level });
  step(() => { if (part) put([part], draw(part)); else if (useVariation.getState().mixed) ALL.forEach((p) => put([p], draw(p))); else put(ALL, draw("petals")); });
};

/** The part left out = the whole plant is picked. */
export function VariationHead({ part, name }: { part?: PartName; name?: string }) {
  const { level, mixed, keep, past } = useVariation();
  useEffect(() => { useVariation.setState({ past: [] }); forgetColors(); }, []); // another flower: nothing to go back to
  return (
    <div className="ed-style-rand">
      <h4>Variation</h4>
      <div className="ed-rand-row">
        {LEVELS.map(([k, label, title]) => (
          <button key={k} type="button" title={title} aria-pressed={level === k} className={`ed-rand${level === k ? " on" : ""}`} onClick={() => roll(part, k)}>{label}</button>
        ))}
      </div>
      <div className="ed-locks" role="group" aria-label="What it changes">
        <span>On</span>
        {part ? <button type="button" className="on" aria-pressed>{name}</button> : <>
          <button type="button" title="One pattern on the whole plant" aria-pressed={!mixed} className={mixed ? "" : "on"} onClick={() => useVariation.setState({ mixed: false })}>Whole plant</button>
          <button type="button" title="A different pattern on every part" aria-pressed={mixed} className={mixed ? "on" : ""} onClick={() => useVariation.setState({ mixed: true })}>Mix parts</button>
        </>}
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
  const d = DEFAULT_SPEC.parts.petals, a = { color: d.color, material: { ...d.material, ...s.surface, type: "natural" as const, field: s.field } };
  return s.look ? recipeOfLook(s.look) : { name: NAME[s.field.type], a, mix: d.mix };
};
export function VariationTiles({ part }: { part?: PartName }) {
  const { level, keep } = useVariation();
  const [again, setAgain] = useState(0);
  const [six, setSix] = useState<{ style: Style; recipe: Recipe }[]>([]);
  useEffect(() => { // once the clicks rest
    const t = setTimeout(() => setSix(Array.from({ length: 6 }, () => { const style = draw(part ?? "petals"); return { style, recipe: recipeOf(style) }; })), 250);
    return () => clearTimeout(t);
  }, [level, keep, part, again]);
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
      <button type="button" className="ss-ghost" onClick={() => setAgain((r) => r + 1)}>Six more</button>
    </section>
  );
}
