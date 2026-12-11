// The global Rendering control (scene/renderStyle.ts): Realistic · Illustration · Print · Digital, a variant, and
// the one setting each variant has. In the Construct's Styling panel and the garden's Scene panel; both set the
// same thing for every plant.
import { Slider } from "../ui/controls";
import { STYLE_NAME } from "../ui/styleNames";
import { setRenderStyle, useRenderStyle, type RenderLook } from "../scene/renderStyle";

type Group = "realistic" | "illustration" | "print" | "digital";
const GROUPS: [Group, string, RenderLook[]][] = [
  ["realistic", "Realistic", []],
  ["illustration", "Illustration", ["paint", "ink", "toon", "airbrush"]],
  ["print", "Print", ["halftone", "dither"]],
  ["digital", "Digital", ["pixel", "ps1"]],
];
const groupOf = (l: RenderLook): Group => GROUPS.find(([, , vs]) => vs.includes(l))?.[0] ?? "realistic";

export function RenderSwitch() {
  const r = useRenderStyle();
  const g = groupOf(r.look);
  const variants = GROUPS.find(([x]) => x === g)![2];
  const t = r.look;
  return (
    <section className="ss-mod">
      <h4>Rendering <span className="ss-mixed">All plants</span></h4>
      <div className="ss-chips" style={{ gridTemplateColumns: "repeat(4, 1fr)" }}>
        {GROUPS.map(([x, label, vs]) => (
          <button key={x} type="button" className={g === x ? "on" : ""} aria-pressed={g === x} onClick={() => setRenderStyle({ look: x === "realistic" ? "natural" : g === x ? t : vs[0] })}>{label}</button>
        ))}
      </div>
      {variants.length > 0 && (
        <div className="ss-chips" style={{ gridTemplateColumns: `repeat(${variants.length === 4 ? 2 : variants.length}, 1fr)` }}>
          {variants.map((v) => (
            <button key={v} type="button" className={t === v ? "on" : ""} aria-pressed={t === v} onClick={() => setRenderStyle({ look: v })}>{STYLE_NAME[v]}</button>
          ))}
        </div>
      )}
      {(t === "halftone" || t === "dither" || t === "pixel") && (
        <Slider label={t === "pixel" ? "Pixel size" : t === "halftone" ? "Dot size" : "Grain size"} value={r.size} min={2} max={24} step={1} onChange={(size) => setRenderStyle({ size })} />
      )}
      {(t === "paint" || t === "ink" || t === "toon") && <Slider label="Bands" value={r.levels} min={2} max={t === "toon" ? 4 : 12} step={1} onChange={(levels) => setRenderStyle({ levels })} />}
      {(t === "ink" || t === "toon") && <Slider label="Outline" value={r.outline} min={0} max={1} step={0.01} onChange={(outline) => setRenderStyle({ outline })} />}
    </section>
  );
}
