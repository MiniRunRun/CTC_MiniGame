// The global Drawing control (scene/renderStyle.ts, scene/drawing.ts), by parameters: Steps, Screen (+ its size),
// Outline, Wobble, for every plant. The look names (Realistic, Flat Paint … Retro 3D) are a "Start from" row that
// sets them. In the Construct's Styling panel and the garden's Scene panel; both set the same thing.
import { Slider } from "../ui/controls";
import { DRAWING_PRESETS, setRenderStyle, useRenderStyle } from "../scene/renderStyle";
import type { Screen } from "../scene/drawing";

const SCREENS: [Screen, string][] = [["none", "None"], ["dots", "Dots"], ["grain", "Grain"], ["pixels", "Pixels"]];

export function RenderSwitch() {
  const d = useRenderStyle();
  return (
    <section className="ss-mod">
      <h4>Drawing <span className="ss-mixed">All plants</span></h4>
      <Slider label="Tone steps" value={d.steps} min={0} max={8} step={1} onChange={(steps) => setRenderStyle({ steps })} format={(v) => (v === 0 ? "Smooth" : String(v))} />
      <h5 className="ss-sub">Screen</h5>
      <div className="ss-chips" style={{ gridTemplateColumns: "repeat(4, 1fr)" }}>
        {SCREENS.map(([v, label]) => (
          <button key={v} type="button" className={d.screen === v ? "on" : ""} aria-pressed={d.screen === v} onClick={() => setRenderStyle({ screen: v })}>{label}</button>
        ))}
      </div>
      {d.screen !== "none" && <Slider label="Screen size" value={d.size} min={2} max={24} step={1} onChange={(size) => setRenderStyle({ size })} />}
      <Slider label="Outline" value={d.outline} min={0} max={1} step={0.01} onChange={(outline) => setRenderStyle({ outline })} />
      <Slider label="Wobble" value={d.wobble} min={0} max={1} step={0.01} onChange={(wobble) => setRenderStyle({ wobble })} />
      <div className="ss-start">
        <span>Start from</span>
        {DRAWING_PRESETS.map(([name, p]) => (
          <button key={name} type="button" onClick={() => setRenderStyle(p)}>{name}</button>
        ))}
      </div>
    </section>
  );
}
